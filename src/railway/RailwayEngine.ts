import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAR_SPECS,
  TRACK_SPEC,
  TOUR_STOPS,
  type CarModelType,
  type TourStop,
} from './ep3dSpecs';
import {
  MAIN_TRACK_CONFIG,
  INNER_TRACK_CONFIG,
  getOvalTrackLength,
  computeConsistPlacements,
  signedLoopDelta,
  wrapDistance,
} from './trackMath';
import {
  stepDoorState,
  computeApproachSpeed,
  computeStationPassengerExchange,
  type DoorSystemState,
  type TrainOperationalState,
} from './doorKinematics';
import {
  stepManualCabPhysics,
  getCarAisleBounds,
  clampAislePosition,
  distributePerDoorCounts,
  getNotchLabel,
  type ThrottleNotch,
  type PerDoorCount,
} from './cabPhysics';
import {
  computeDispatchSnapshot,
  evaluateVestibuleCameraDiagnostics,
  type DispatchSnapshot,
  type RidershipStopRecord,
  type VestibuleCoverageDiagnostic,
} from './dispatchSystem';
import { RailwaySoundEngine } from './soundEngine';
import { createProceduralTextures } from './textures';
import { createMaterialLibrary } from './materials';
import {
  buildEp3dCar,
  type Ep3dCarRig,
  type HardwareHotspotInfo,
} from './trainBuilder';
import { buildCentralStation, buildSuburbanStation } from './stationBuilder';
import { buildRailwayWorld } from './worldBuilder';

export type LightingPreset = 'daylight' | 'golden' | 'night';
export type WeatherMode = 'clear' | 'mist' | 'rain';
export type CameraViewMode = 'orbit' | 'chase' | 'cab' | 'aisle';
export type DriveMode = 'auto' | 'manual';

export type StationFocusView =
  | 'central-interior'
  | 'central-platform'
  | 'suburban-interior'
  | 'suburban-platform';

export interface RailwayTelemetrySnapshot {
  speedKmh: number;
  operationalState: TrainOperationalState;
  driveMode: DriveMode;
  throttleNotch: ThrottleNotch;
  notchLabel: string;
  interlockBlocked: boolean;
  cameraViewMode: CameraViewMode;
  aisleCarIndex: number;
  currentStationName: string;
  nextStationName: string;
  distanceToNextM: number;
  leftDoorsProgress: number;
  rightDoorsProgress: number;
  onboardPassengers: number;
  lastBoarded: number;
  lastAlighted: number;
  totalSvnCounted: number;
  perDoorCounts: PerDoorCount[];
  tourActive: boolean;
  tourPlaying: boolean;
  tourIndex: number;
  cutawayEnabled: boolean;
  svnConesVisible: boolean;
  hotspotsVisible: boolean;
  selectedHotspot: HardwareHotspotInfo | null;
  trainPaused: boolean;
  autoStationStops: boolean;
  lightingPreset: LightingPreset;
  weatherMode: WeatherMode;
  audioEnabled: boolean;
  focusedCarIndex: number | null;
  dispatch: DispatchSnapshot;
  ridershipHistory: RidershipStopRecord[];
  cameraDiagnostics: VestibuleCoverageDiagnostic[];
}

// Pre-allocated scratch math helpers (zero GC inside render loop!)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _localOffset = new THREE.Vector3();
const _carWorldPos = new THREE.Vector3();
const _carQuat = new THREE.Quaternion();
const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class RailwayEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private disposed = false;
  private frameId = 0;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private interiorLights: THREE.PointLight[] = [];

  private heroCars: Ep3dCarRig[] = [];
  private passingCars: Ep3dCarRig[] = [];
  private hotspotInteractables: THREE.Mesh[] = [];
  private worldRig: ReturnType<typeof buildRailwayWorld>;
  private soundEngine = new RailwaySoundEngine();
  private disposeTextures: () => void;
  private disposeMaterials: () => void;

  // Simulation State
  private mainTrackL = getOvalTrackLength(MAIN_TRACK_CONFIG);
  private innerTrackL = getOvalTrackLength(INNER_TRACK_CONFIG);
  private heroS = 0; // Starts right at Toshkent Markaziy platform for immediate hero framing!
  private passingS = 240; // Opposing consist EP3D-0152 gliding on Track 2
  private targetCruiseSpeedMs = 15.5; // ~56 km/h scenic suburban commuter speed
  private currentSpeedMs = 0;
  private trainPaused = false;
  private autoStationStops = true;
  private driveMode: DriveMode = 'auto';
  private throttleNotch: ThrottleNotch = 0;
  private interlockBlocked = false;
  private operationalState: TrainOperationalState = 'boarding';
  private dwellTimer = 6.5;
  private activeStationId: 'central' | 'suburban' | null = 'central';
  private lastServedStation: 'central' | 'suburban' | null = 'central';
  private visitCounter = 1;

  private doorState: DoorSystemState = {
    leftTarget: 0,
    rightTarget: 1,
    leftProgress: 0.1,
    rightProgress: 0.2,
  };

  private onboardPassengers = 148;
  private lastBoarded = 46;
  private lastAlighted = 32;
  private totalSvnCounted = 1284;
  private tripNumber = 1;
  private perDoorCounts: PerDoorCount[] = distributePerDoorCounts(46, 32, 'right');
  private ridershipHistory: RidershipStopRecord[] = [
    {
      id: 1,
      tripNumber: 1,
      stationId: 'suburban',
      stationName: 'Chilonzor Depot',
      timeLabel: '08:04',
      boarded: 38,
      alighted: 24,
      onboardAfter: 134,
      activeDoors: 'НПСД1 / НПСД4',
      nvrCode: 'ТТСК.465000.047',
    },
    {
      id: 2,
      tripNumber: 1,
      stationId: 'central',
      stationName: 'Toshkent Markaziy',
      timeLabel: '08:12',
      boarded: 46,
      alighted: 32,
      onboardAfter: 148,
      activeDoors: 'НПСД1 / НПСД4',
      nvrCode: 'ТТСК.465000.047',
    },
  ];

  // Inspection, Environment & Interior Walk State
  private cutawayEnabled = false;
  private svnConesVisible = false;
  private hotspotsVisible = true;
  private selectedHotspot: HardwareHotspotInfo | null = null;
  private lightingPreset: LightingPreset = 'daylight';
  private weatherMode: WeatherMode = 'clear';
  private cameraViewMode: CameraViewMode = 'orbit';
  private focusedCarIndex: number | null = null;
  private followCarLocalOffset = new THREE.Vector3(14, 5.2, 13);
  private followCarLookOffset = new THREE.Vector3(0, 2.2, 0);
  private cameraTransitionActive = false;
  private followModeActive = false;

  // First-person Aisle Walk & Cab Look state (local car coordinates)
  private aisleCarIndex = 0;
  private aisleLocalX = 0;
  private aisleLocalZ = 0;
  private fpLookYaw = 0; // 0 = looking +X (forward down the car/track)
  private fpLookPitch = -0.05;
  private fpDragging = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private lastHoverCheck = 0;

  private tourActive = false;
  private tourPlaying = false;
  private tourIndex = 0;
  private tourStepTimer = 0;

  private keysPressed = new Set<string>();
  private lastFrameTime = performance.now();
  private elapsedSec = 0;
  private lastTelemetryEmit = 0;
  private onTelemetry: (snap: RailwayTelemetrySnapshot) => void;

  constructor(
    container: HTMLElement,
    onTelemetry: (snap: RailwayTelemetrySnapshot) => void,
  ) {
    this.container = container;
    this.onTelemetry = onTelemetry;
    this.isSoftwareGl = detectSoftwareGl();

    // 1. Renderer Setup (Studio PBR + Software-WebGL Guard)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);

    // 2. Scene & Studio Reflection Environment
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.15, 680);
    this.camera.position.set(56, 17, 16);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(6, 3.6, 44);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 220;
    this.controls.addEventListener('start', this.handleUserOrbitStart);
    this.controls.update();

    // 4. Studio Warm/Cool Lighting Rig (<= 1 Shadow Caster + 4 Unshadowed Interior Lights)
    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 1.75);
    this.sunLight.position.set(72, 86, 58);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 260;
    const d = 105;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0xbadbff, 0x524c42, 0.78);
    this.scene.add(this.hemiLight);

    const interiorCoords: [number, number, number][] = [
      [-12, 6.8, 58],
      [14, 6.8, 58],
      [0, 6.2, 48],
      [0, 5.8, -56],
    ];
    for (const [lx, ly, lz] of interiorCoords) {
      const pt = new THREE.PointLight(0xffe8c2, 12, 34, 1.8);
      pt.position.set(lx, ly, lz);
      this.scene.add(pt);
      this.interiorLights.push(pt);
    }

    // 5. Procedural Textures & Shared PBR Materials
    const textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    const mats = createMaterialLibrary(textures, this.isSoftwareGl);
    this.disposeTextures = textures.dispose;
    this.disposeMaterials = mats.dispose;

    // 6. Build 1520mm Broad-Gauge Railway World + Both Stations
    this.worldRig = buildRailwayWorld(mats);
    this.scene.add(this.worldRig.group);
    this.scene.add(buildCentralStation(mats));
    this.scene.add(buildSuburbanStation(mats));

    // 7. Build Hero Consist EP3D-0137 (4 Cars: Head + Motor + Trailer + Reversed Head)
    TRACK_SPEC.consistOrder.forEach((carType, idx) => {
      const reversedCar = idx === TRACK_SPEC.consistOrder.length - 1 && carType === 'head';
      const carRig = buildEp3dCar(carType, mats, {
        detailedInterior: true,
        reversedCar,
        carIndex: idx,
      });
      this.heroCars.push(carRig);
      this.hotspotInteractables.push(...carRig.hotspotMeshes);
      this.scene.add(carRig.group);
    });

    // 8. Build Opposing Passing Express Consist EP3D-0152 (3 Cars on Inner Track 2)
    (['head', 'motor', 'head'] as CarModelType[]).forEach((carType, idx) => {
      const reversedCar = idx === 2;
      const carRig = buildEp3dCar(carType, mats, {
        detailedInterior: false,
        reversedCar,
        carIndex: 10 + idx,
      });
      carRig.setHotspotsVisible(false);
      this.passingCars.push(carRig);
      this.scene.add(carRig.group);
    });

    this.applyAtmosphere();
    this.syncTrainTransforms(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Pointer listeners for 3D hotspot raycasting & first-person Cab/Aisle look-around
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.emitTelemetry(true);
    this.startLoop();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleUserOrbitStart = () => {
    if (this.cameraViewMode === 'cab' || this.cameraViewMode === 'aisle') return;
    this.cameraTransitionActive = false;
    this.followModeActive = false;
    this.cameraViewMode = 'orbit';
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.cameraViewMode === 'cab' || this.cameraViewMode === 'aisle') {
      this.fpDragging = true;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.fpDragging && (this.cameraViewMode === 'cab' || this.cameraViewMode === 'aisle')) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.fpLookYaw -= dx * 0.0045;
      this.fpLookPitch = THREE.MathUtils.clamp(this.fpLookPitch - dy * 0.0038, -0.55, 0.45);
      // In Cab View keep look yaw comfortably within panoramic windshield arc
      if (this.cameraViewMode === 'cab') {
        this.fpLookYaw = THREE.MathUtils.clamp(this.fpLookYaw, -1.15, 1.15);
      }
      return;
    }

    // Throttled hover cursor feedback over clickable 3D hardware hotspots
    if (!this.hotspotsVisible || this.hotspotInteractables.length === 0) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 75) return;
    this.lastHoverCheck = now;

    const hit = this.raycastHotspots(e.clientX, e.clientY);
    this.renderer.domElement.style.cursor = hit ? 'pointer' : '';
  };

  private handlePointerUp = (e: PointerEvent) => {
    const movedSq =
      (e.clientX - this.pointerDownX) * (e.clientX - this.pointerDownX) +
      (e.clientY - this.pointerDownY) * (e.clientY - this.pointerDownY);
    this.fpDragging = false;

    // Only treat as a deliberate click (not an orbit/look drag) if cursor moved < 6 px
    if (movedSq < 36 && this.hotspotsVisible) {
      const hit = this.raycastHotspots(e.clientX, e.clientY);
      if (hit) {
        this.selectHotspot(hit);
      }
    }
  };

  private raycastHotspots(clientX: number, clientY: number): HardwareHotspotInfo | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = _raycaster.intersectObjects(this.hotspotInteractables, false);
    for (const h of hits) {
      const info = h.object.userData?.hotspot as HardwareHotspotInfo | undefined;
      if (info && h.object.visible) {
        return info;
      }
    }
    return null;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keysPressed.add(e.code);

    // Direct cab operations shortcuts
    if (e.code === 'KeyB') {
      this.soundHorn();
    } else if (e.code === 'KeyE' && (this.driveMode === 'manual' || this.cameraViewMode === 'cab')) {
      this.setDriveMode('manual');
      this.stepThrottleNotch(1);
    } else if (e.code === 'KeyQ' && (this.driveMode === 'manual' || this.cameraViewMode === 'cab')) {
      this.setDriveMode('manual');
      this.stepThrottleNotch(-1);
    } else if (e.code === 'Space' && (this.driveMode === 'manual' || this.cameraViewMode === 'cab')) {
      e.preventDefault();
      this.setDriveMode('manual');
      this.setThrottleNotch(-3);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
  };

  // --- ENVIRONMENT, WEATHER & AUDIO API ---

  public setLightingPreset(preset: LightingPreset) {
    this.lightingPreset = preset;
    this.applyAtmosphere();
    this.emitTelemetry(true);
  }

  public setWeatherMode(mode: WeatherMode) {
    this.weatherMode = mode;
    this.applyAtmosphere();
    this.emitTelemetry(true);
  }

  private applyAtmosphere() {
    const isNight = this.lightingPreset === 'night';
    const isRain = this.weatherMode === 'rain';
    const isMist = this.weatherMode === 'mist';

    let skyHex = 0xc2d8ee;
    let fogDensity = 0.0028;

    if (this.lightingPreset === 'daylight') {
      skyHex = isRain ? 0x8ea2b8 : isMist ? 0xcad6e2 : 0xc2d8ee;
      fogDensity = isMist ? 0.0076 : isRain ? 0.0052 : 0.0028;
      this.sunLight.color.setHex(isRain ? 0xdbe7f5 : 0xfff0d4);
      this.sunLight.intensity = isRain ? 1.1 : 1.75;
      this.sunLight.position.set(72, 86, 58);
      this.hemiLight.color.setHex(isRain ? 0x9ab0c7 : 0xbadbff);
      this.hemiLight.groundColor.setHex(0x524c42);
      this.hemiLight.intensity = isRain ? 0.72 : 0.78;
      this.renderer.toneMappingExposure = 1.02;
      this.interiorLights.forEach((l) => (l.intensity = 12));
    } else if (this.lightingPreset === 'golden') {
      skyHex = isRain ? 0x9b8a82 : isMist ? 0xdfbfa0 : 0xe8c096;
      fogDensity = isMist ? 0.0078 : isRain ? 0.0056 : 0.0034;
      this.sunLight.color.setHex(0xffb86c);
      this.sunLight.intensity = isRain ? 1.45 : 2.5;
      this.sunLight.position.set(110, 32, 65);
      this.hemiLight.color.setHex(0xffd6a5);
      this.hemiLight.groundColor.setHex(0x4d3c34);
      this.hemiLight.intensity = 0.8;
      this.renderer.toneMappingExposure = 1.08;
      this.interiorLights.forEach((l) => (l.intensity = 24));
    } else {
      // Rich Atmospheric Night Mode with glowing station lamps & train headlights!
      skyHex = isMist ? 0x162235 : 0x0d1626;
      fogDensity = isMist ? 0.0072 : isRain ? 0.0058 : 0.0038;
      this.sunLight.color.setHex(0x7caae0);
      this.sunLight.intensity = 0.62;
      this.sunLight.position.set(-60, 58, -45);
      this.hemiLight.color.setHex(0x2d4870);
      this.hemiLight.groundColor.setHex(0x111722);
      this.hemiLight.intensity = 0.58;
      this.renderer.toneMappingExposure = 1.16;
      this.interiorLights.forEach((l) => (l.intensity = 52));
    }

    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.FogExp2(skyHex, fogDensity);
    this.scene.environmentIntensity = isNight ? 0.22 : isRain ? 0.65 : 0.92;
    this.worldRig.setNightLamps(isNight);
    this.heroCars.forEach((c) => c.setNightMode(isNight));
    this.passingCars.forEach((c) => c.setNightMode(isNight));
  }

  public toggleAudio(): boolean {
    const on = this.soundEngine.toggle();
    this.emitTelemetry(true);
    return on;
  }

  public soundHorn() {
    this.soundEngine.playHorn();
    this.emitTelemetry(true);
  }

  // --- DRIVING, THROTTLE & OPERATIONS API ---

  public setDriveMode(mode: DriveMode) {
    this.driveMode = mode;
    if (mode === 'manual') {
      this.trainPaused = false;
      this.interlockBlocked = false;
      if (this.operationalState === 'manual-hold') {
        this.operationalState = this.currentSpeedMs > 0.2 ? 'cruising' : 'boarding';
      }
    } else {
      this.throttleNotch = 0;
      this.interlockBlocked = false;
      this.heroCars[0]?.setThrottleNotchVisual(0);
    }
    this.emitTelemetry(true);
  }

  public setThrottleNotch(notch: ThrottleNotch) {
    const clamped = Math.max(-3, Math.min(4, Math.round(notch))) as ThrottleNotch;
    this.driveMode = 'manual';
    this.trainPaused = false;
    this.throttleNotch = clamped;
    this.heroCars[0]?.setThrottleNotchVisual(clamped);
    this.emitTelemetry(true);
  }

  public stepThrottleNotch(delta: -1 | 1) {
    const next = Math.max(-3, Math.min(4, this.throttleNotch + delta)) as ThrottleNotch;
    this.setThrottleNotch(next);
  }

  public setTargetSpeedKmh(kmh: number) {
    this.targetCruiseSpeedMs = THREE.MathUtils.clamp(kmh / 3.6, 4, 34);
    this.emitTelemetry(true);
  }

  public togglePauseTrain() {
    this.trainPaused = !this.trainPaused;
    if (this.trainPaused) {
      this.currentSpeedMs = 0;
      this.throttleNotch = 0;
      this.heroCars[0]?.setThrottleNotchVisual(0);
      this.operationalState = 'manual-hold';
    } else if (this.operationalState === 'manual-hold') {
      this.operationalState = 'cruising';
    }
    this.emitTelemetry(true);
  }

  public toggleAutoStationStops() {
    this.autoStationStops = !this.autoStationStops;
    this.emitTelemetry(true);
  }

  public setDoors(side: 'left' | 'right' | 'both', open: boolean) {
    const val = open ? 1 : 0;
    if (side === 'left' || side === 'both') this.doorState.leftTarget = val;
    if (side === 'right' || side === 'both') this.doorState.rightTarget = val;

    if (open && this.currentSpeedMs > 0.5) {
      if (this.driveMode === 'manual') {
        this.throttleNotch = -2;
        this.heroCars[0]?.setThrottleNotchVisual(-2);
      } else {
        this.trainPaused = true;
        this.currentSpeedMs = 0;
        this.operationalState = 'manual-hold';
      }
    }

    // When manually opening doors while stopped at a station, record a fresh realistic SVN passenger exchange
    if (open && this.currentSpeedMs < 0.25) {
      const station: 'central' | 'suburban' = this.activeStationId ?? 'central';
      this.recordStationPassengerExchange(station, side);
      if (side === 'right' || side === 'both') {
        this.worldRig.triggerStationWave(station);
      }
    }
    this.emitTelemetry(true);
  }

  // --- CAMERA, CAB VIEW, AISLE WALK & HOTSPOTS API ---

  private exitFirstPersonModes() {
    this.heroCars[0]?.setCabInteriorView(false);
    this.controls.enabled = true;
    this.fpDragging = false;
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
  }

  public setCutaway(enabled: boolean) {
    this.cutawayEnabled = enabled;
    this.heroCars.forEach((c) => c.setCutaway(enabled));
    this.emitTelemetry(true);
  }

  public setSvnConesVisible(visible: boolean) {
    this.svnConesVisible = visible;
    this.heroCars.forEach((c) => c.setSvnConesVisible(visible));
    this.emitTelemetry(true);
  }

  public setHotspotsVisible(visible: boolean) {
    this.hotspotsVisible = visible;
    this.heroCars.forEach((c) => c.setHotspotsVisible(visible));
    if (!visible) this.selectedHotspot = null;
    this.emitTelemetry(true);
  }

  public selectHotspot(info: HardwareHotspotInfo) {
    this.stopTourInternal();
    this.exitFirstPersonModes();
    this.selectedHotspot = info;
    this.cameraViewMode = 'orbit';
    this.focusedCarIndex = info.carIndex;
    this.trainPaused = true;
    this.currentSpeedMs = 0;
    this.operationalState = 'manual-hold';

    // Enable interior cutaway automatically when inspecting an interior camera or Vestibule 2 rack
    const needsCutaway =
      info.id.startsWith('svn-rack') ||
      info.id.startsWith('cam-082') ||
      info.id.startsWith('cam-saloon') ||
      info.id.startsWith('ds1');
    if (needsCutaway && !this.cutawayEnabled) {
      this.cutawayEnabled = true;
      this.heroCars.forEach((c) => c.setCutaway(true));
    }

    this.followCarLocalOffset.set(...info.localCamOffset);
    this.followCarLookOffset.set(...info.localLookOffset);
    this.followModeActive = true;
    this.cameraTransitionActive = true;
    this.emitTelemetry(true);
  }

  public clearSelectedHotspot() {
    this.selectedHotspot = null;
    this.emitTelemetry(true);
  }

  public enterCabView() {
    this.stopTourInternal();
    this.selectedHotspot = null;
    this.cutawayEnabled = false;
    this.heroCars.forEach((c) => c.setCutaway(false));
    this.heroCars[0]?.setCabInteriorView(true);

    this.cameraViewMode = 'cab';
    this.focusedCarIndex = 0;
    this.followModeActive = false;
    this.cameraTransitionActive = false;
    this.controls.enabled = false;
    this.fpLookYaw = 0;
    this.fpLookPitch = -0.05;
    this.camera.fov = 58;
    this.camera.updateProjectionMatrix();

    // Activate manual cab drive & release hold so user can immediately notch throttle!
    this.driveMode = 'manual';
    this.trainPaused = false;
    this.emitTelemetry(true);
  }

  public enterAisleWalk(carIndex = 0) {
    this.stopTourInternal();
    this.selectedHotspot = null;
    this.heroCars[0]?.setCabInteriorView(false);
    // Keep roof closed so the passenger aisle ceiling LEDs & mounted SVN cameras look realistic!
    this.cutawayEnabled = false;
    this.heroCars.forEach((c) => c.setCutaway(false));

    const safeIdx = Math.max(0, Math.min(this.heroCars.length - 1, carIndex));
    this.aisleCarIndex = safeIdx;
    this.focusedCarIndex = safeIdx;
    this.cameraViewMode = 'aisle';
    this.followModeActive = false;
    this.cameraTransitionActive = false;
    this.controls.enabled = false;

    const carType = this.heroCars[safeIdx]?.modelType ?? 'head';
    const bounds = getCarAisleBounds(carType);
    // Start in the rear vestibule / aisle looking forward down the 3+3 commuter seats
    this.aisleLocalX = bounds.minX + 2.4;
    this.aisleLocalZ = 0;
    this.fpLookYaw = 0;
    this.fpLookPitch = -0.04;
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    this.emitTelemetry(true);
  }

  public focusOverview() {
    this.stopTourInternal();
    this.exitFirstPersonModes();
    this.selectedHotspot = null;
    this.cameraViewMode = 'orbit';
    this.focusedCarIndex = null;
    this.followModeActive = false;
    _camGoalPos.set(56, 17, 16);
    _camGoalTarget.set(6, 3.6, 44);
    this.cameraTransitionActive = true;
    this.emitTelemetry(true);
  }

  public focusCarModel(carType: CarModelType) {
    this.stopTourInternal();
    this.exitFirstPersonModes();
    this.selectedHotspot = null;
    this.cameraViewMode = 'orbit';
    const indexMap: Record<CarModelType, number> = { head: 0, motor: 1, trailer: 2 };
    const idx = indexMap[carType];
    this.focusedCarIndex = idx;
    this.snapHeroToStation('central');
    this.trainPaused = true;
    this.currentSpeedMs = 0;
    this.operationalState = 'manual-hold';

    if (carType === 'head') {
      this.followCarLocalOffset.set(17.5, 4.4, -10.8);
      this.followCarLookOffset.set(3.2, 2.3, 0);
    } else if (carType === 'motor') {
      this.followCarLocalOffset.set(10.5, 6.2, -13.2);
      this.followCarLookOffset.set(0, 3.0, 0);
    } else {
      this.followCarLocalOffset.set(-9.5, 5.2, -13.0);
      this.followCarLookOffset.set(-1.5, 2.4, 0);
    }
    this.followModeActive = true;
    this.cameraTransitionActive = true;
    this.emitTelemetry(true);
  }

  public inspectVestibuleCamera(carType: CarModelType) {
    this.focusCarModel(carType);
    this.setCutaway(true);
    this.setSvnConesVisible(true);
    this.setDoors('right', true);
  }

  public focusChaseTrain() {
    this.stopTourInternal();
    this.exitFirstPersonModes();
    this.selectedHotspot = null;
    this.cameraViewMode = 'chase';
    this.focusedCarIndex = 0;
    this.trainPaused = false;
    if (this.operationalState === 'manual-hold') {
      this.doorState.leftTarget = 0;
      this.doorState.rightTarget = 0;
      this.operationalState = 'cruising';
    }
    this.followCarLocalOffset.set(19, 6.4, -15);
    this.followCarLookOffset.set(-5, 2.5, 0);
    this.followModeActive = true;
    this.cameraTransitionActive = true;
    this.emitTelemetry(true);
  }

  public focusStationView(view: StationFocusView) {
    this.stopTourInternal();
    this.exitFirstPersonModes();
    this.selectedHotspot = null;
    this.cameraViewMode = 'orbit';
    this.focusedCarIndex = null;
    this.followModeActive = false;

    if (view === 'central-interior') {
      _camGoalPos.set(-18, 4.3, 61.5);
      _camGoalTarget.set(14, 3.8, 56.8);
    } else if (view === 'central-platform') {
      this.snapHeroToStation('central');
      this.trainPaused = true;
      this.currentSpeedMs = 0;
      this.operationalState = 'manual-hold';
      this.doorState.rightTarget = 1;
      this.doorState.rightProgress = Math.max(this.doorState.rightProgress, 0.52);
      this.worldRig.triggerStationWave('central');
      _camGoalPos.set(20, 3.2, 49.4);
      _camGoalTarget.set(4, 2.1, 45.0);
    } else if (view === 'suburban-interior') {
      _camGoalPos.set(15.5, 4.4, -56.2);
      _camGoalTarget.set(-5, 3.5, -59.5);
    } else {
      this.snapHeroToStation('suburban');
      this.trainPaused = true;
      this.currentSpeedMs = 0;
      this.operationalState = 'manual-hold';
      this.doorState.rightTarget = 1;
      this.doorState.rightProgress = Math.max(this.doorState.rightProgress, 0.52);
      this.worldRig.triggerStationWave('suburban');
      _camGoalPos.set(-18, 3.3, -49.4);
      _camGoalTarget.set(4, 2.1, -45.0);
    }
    this.cameraTransitionActive = true;
    this.emitTelemetry(true);
  }

  // --- INTERACTIVE GUIDED TOUR MODE ---

  public startTour(stepIndex = 0) {
    this.exitFirstPersonModes();
    this.selectedHotspot = null;
    this.driveMode = 'auto';
    this.tourActive = true;
    this.tourPlaying = true;
    this.goToTourStep(stepIndex);
  }

  public stopTour() {
    this.stopTourInternal();
    this.emitTelemetry(true);
  }

  private stopTourInternal() {
    this.tourActive = false;
    this.tourPlaying = false;
  }

  public toggleTourPlayPause() {
    if (!this.tourActive) {
      this.startTour(0);
      return;
    }
    this.tourPlaying = !this.tourPlaying;
    this.emitTelemetry(true);
  }

  public goToTourStep(index: number) {
    this.exitFirstPersonModes();
    this.cameraViewMode = 'orbit';
    const safeIdx = ((index % TOUR_STOPS.length) + TOUR_STOPS.length) % TOUR_STOPS.length;
    this.tourIndex = safeIdx;
    this.tourStepTimer = 0;
    const stop: TourStop = TOUR_STOPS[safeIdx];

    if (stop.snapTrainToStation) {
      this.snapHeroToStation(stop.snapTrainToStation);
    }

    this.trainPaused = Boolean(stop.pauseTrain);
    if (this.trainPaused) {
      this.currentSpeedMs = 0;
      this.operationalState = 'manual-hold';
    } else if (this.operationalState === 'manual-hold') {
      this.operationalState = 'cruising';
    }

    this.setCutaway(Boolean(stop.cutaway));
    this.setSvnConesVisible(Boolean(stop.showSvnCones));

    if (stop.openDoors === 'left') {
      this.doorState.leftTarget = 1;
      this.doorState.rightTarget = 0;
    } else if (stop.openDoors === 'right') {
      this.doorState.leftTarget = 0;
      this.doorState.rightTarget = 1;
    } else if (stop.openDoors === 'both') {
      this.doorState.leftTarget = 1;
      this.doorState.rightTarget = 1;
    } else {
      this.doorState.leftTarget = 0;
      this.doorState.rightTarget = 0;
    }

    if (stop.followCarIndex !== undefined) {
      this.focusedCarIndex = stop.followCarIndex;
      this.followCarLocalOffset.set(...stop.cameraPos);
      this.followCarLookOffset.set(...stop.lookAt);
      this.followModeActive = true;
    } else {
      this.focusedCarIndex = null;
      this.followModeActive = false;
      _camGoalPos.set(...stop.cameraPos);
      _camGoalTarget.set(...stop.lookAt);
    }
    this.cameraTransitionActive = true;
    this.emitTelemetry(true);
  }

  private snapHeroToStation(stationId: 'central' | 'suburban') {
    this.heroS = stationId === 'central' ? 0 : this.mainTrackL * 0.5;
    this.activeStationId = stationId;
    this.lastServedStation = stationId;
    this.syncTrainTransforms(0);
  }

  // --- CORE RENDER & PHYSICS LOOP ---

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const dt = Math.min((now - this.lastFrameTime) / 1000, 0.08);
      this.lastFrameTime = now;
      this.elapsedSec += dt;

      this.stepSimulation(dt);
      this.stepCamera(dt);
      if (this.controls.enabled) {
        this.controls.update();
      }
      this.renderer.render(this.scene, this.camera);

      if (now - this.lastTelemetryEmit >= 160) {
        this.emitTelemetry(false);
        this.lastTelemetryEmit = now;
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number) {
    // 1. Advance guided tour timer when playing
    if (this.tourActive && this.tourPlaying) {
      this.tourStepTimer += dt;
      const curStop = TOUR_STOPS[this.tourIndex];
      if (this.tourStepTimer >= curStop.durationSec) {
        this.goToTourStep(this.tourIndex + 1);
      }
    }

    // 2. Smoothly advance plug-sliding doors (НПСД1–НПСД4)
    const prevRight = this.doorState.rightProgress;
    const prevLeft = this.doorState.leftProgress;
    this.doorState = stepDoorState(this.doorState, dt, 0.48);
    const doorsMoving =
      Math.abs(this.doorState.rightProgress - prevRight) > 0.0005 ||
      Math.abs(this.doorState.leftProgress - prevLeft) > 0.0005;
    const doorsClosed =
      this.doorState.leftProgress <= 0.02 && this.doorState.rightProgress <= 0.02;

    for (const car of this.heroCars) {
      car.setDoorOpenings(this.doorState.leftProgress, this.doorState.rightProgress);
    }

    // 3. Advance opposing Express Consist EP3D-0152 continuously on Track 2
    const passingDelta = 12.2 * dt;
    this.passingS = wrapDistance(this.passingS - passingDelta, this.innerTrackL);

    // 4. Advance Hero Consist EP3D-0137 (Manual Cab Physics OR Automatic Station Loop)
    let heroDelta = 0;
    const centralS = 0;
    const suburbanS = this.mainTrackL * 0.5;
    const distCentral = signedLoopDelta(this.heroS, centralS, this.mainTrackL);
    const distSuburban = signedLoopDelta(this.heroS, suburbanS, this.mainTrackL);

    const upcomingStation: 'central' | 'suburban' =
      distCentral >= 0 && (distSuburban < 0 || distCentral < distSuburban)
        ? 'central'
        : 'suburban';
    const distToUpcoming = upcomingStation === 'central' ? distCentral : distSuburban;

    if (this.driveMode === 'manual') {
      if (!this.trainPaused) {
        const res = stepManualCabPhysics(this.currentSpeedMs, this.throttleNotch, doorsClosed, dt);
        this.currentSpeedMs = res.nextSpeedMs;
        this.interlockBlocked = res.interlockBlocked;
        heroDelta = this.currentSpeedMs * dt;
        this.heroS = wrapDistance(this.heroS + heroDelta, this.mainTrackL);

        // Update station proximity in manual mode
        if (Math.abs(distCentral) < 16) {
          this.activeStationId = 'central';
        } else if (Math.abs(distSuburban) < 16) {
          this.activeStationId = 'suburban';
        } else {
          this.activeStationId = null;
        }

        if (this.currentSpeedMs < 0.15) {
          this.operationalState = doorsClosed ? 'manual-hold' : 'boarding';
        } else if (this.throttleNotch < 0) {
          this.operationalState = 'braking';
        } else {
          this.operationalState = this.currentSpeedMs < 8 ? 'departing' : 'cruising';
        }
      }
    } else if (!this.trainPaused) {
      this.interlockBlocked = false;
      if (
        this.operationalState === 'doors-opening' ||
        this.operationalState === 'boarding' ||
        this.operationalState === 'doors-closing'
      ) {
        this.currentSpeedMs = 0;
        if (this.operationalState === 'doors-opening') {
          this.doorState.rightTarget = 1;
          if (this.doorState.rightProgress >= 0.98) {
            this.operationalState = 'boarding';
            this.dwellTimer = 6.5;
          }
        } else if (this.operationalState === 'boarding') {
          this.dwellTimer -= dt;
          if (this.dwellTimer <= 0) {
            const st = this.activeStationId ?? 'central';
            this.recordStationPassengerExchange(st, 'right');
            if (st === 'central') {
              this.tripNumber += 1;
            }
            this.doorState.rightTarget = 0;
            this.doorState.leftTarget = 0;
            this.operationalState = 'doors-closing';
          }
        } else if (this.operationalState === 'doors-closing') {
          if (doorsClosed) {
            this.operationalState = 'departing';
            this.activeStationId = null;
          }
        }
      } else {
        if (!doorsClosed) {
          this.doorState.leftTarget = 0;
          this.doorState.rightTarget = 0;
          this.currentSpeedMs = 0;
        } else {
          const approaching =
            this.autoStationStops &&
            upcomingStation !== this.lastServedStation &&
            distToUpcoming > 0 &&
            distToUpcoming < 85;

          if (approaching) {
            this.operationalState = 'braking';
            const desired = computeApproachSpeed(distToUpcoming, this.targetCruiseSpeedMs, 0.9);
            this.currentSpeedMs = THREE.MathUtils.damp(this.currentSpeedMs, desired, 3.8, dt);
            if (distToUpcoming <= 0.45) {
              this.heroS = upcomingStation === 'central' ? centralS : suburbanS;
              this.currentSpeedMs = 0;
              this.activeStationId = upcomingStation;
              this.lastServedStation = upcomingStation;
              this.operationalState = 'doors-opening';
              this.doorState.rightTarget = 1;
              this.soundEngine.playStationChime();
            }
          } else {
            if (Math.abs(distCentral) > 35 && Math.abs(distSuburban) > 35) {
              this.lastServedStation = null;
            }
            this.operationalState =
              this.currentSpeedMs < this.targetCruiseSpeedMs * 0.85 ? 'departing' : 'cruising';
            this.currentSpeedMs = THREE.MathUtils.damp(
              this.currentSpeedMs,
              this.targetCruiseSpeedMs,
              1.4,
              dt,
            );
          }

          heroDelta = this.currentSpeedMs * dt;
          this.heroS = wrapDistance(this.heroS + heroDelta, this.mainTrackL);
        }
      }
    }

    this.syncTrainTransforms(heroDelta, passingDelta);
    this.worldRig.updateSignals(this.heroS, this.mainTrackL);
    this.worldRig.updatePassengers(
      this.activeStationId,
      this.doorState.rightProgress,
      dt,
    );

    const leadPos = this.heroCars[0]?.group.position;
    const passPos = this.passingCars[0]?.group.position;
    if (leadPos && passPos) {
      this.worldRig.updateCrossingAndWeather(
        leadPos.x,
        leadPos.z,
        passPos.x,
        passPos.z,
        dt,
        this.elapsedSec,
        this.weatherMode === 'rain',
      );
    }

    // Update Web Audio synthesizer
    this.soundEngine.updateTelemetry(
      this.currentSpeedMs * 3.6,
      doorsMoving,
      !doorsClosed,
    );
  }

  private syncTrainTransforms(heroDelta: number, passingDelta = 0) {
    const heroPlacements = computeConsistPlacements(this.heroS, MAIN_TRACK_CONFIG, 1);
    heroPlacements.forEach((p, idx) => {
      const car = this.heroCars[idx];
      car.group.position.set(p.x, p.y, p.z);
      car.group.rotation.set(0, p.yaw, 0);
      if (heroDelta !== 0) car.spinWheels(heroDelta);
    });

    const passPlacements = computeConsistPlacements(
      this.passingS,
      INNER_TRACK_CONFIG,
      -1,
      ['head', 'motor', 'head'],
      ['0152-01', '0152-02', '0152-09'],
    );
    passPlacements.forEach((p, idx) => {
      const car = this.passingCars[idx];
      car.group.position.set(p.x, p.y, p.z);
      car.group.rotation.set(0, p.yaw, 0);
      if (passingDelta !== 0) car.spinWheels(passingDelta);
    });
  }

  private stepCamera(dt: number) {
    // A. Interactive First-Person Driver's Cab View (mounted inside Lead Head Car)
    if (this.cameraViewMode === 'cab') {
      const leadCar = this.heroCars[0];
      if (leadCar) {
        const halfL = CAR_SPECS.head.lengthM * 0.5;
        const frontStraightX = halfL - 3.35;
        _carWorldPos.copy(leadCar.group.position);
        _carQuat.copy(leadCar.group.quaternion);

        // Driver seat eye height positioned behind dashboard, throttle lever & DS-1 monitor
        _localOffset.set(frontStraightX + 0.85, 2.74, 0.36).applyQuaternion(_carQuat);
        this.camera.position.copy(_carWorldPos).add(_localOffset);

        const lookDist = 18;
        const cosP = Math.cos(this.fpLookPitch);
        _localOffset
          .set(
            frontStraightX + 0.85 + Math.cos(this.fpLookYaw) * cosP * lookDist,
            2.74 + Math.sin(this.fpLookPitch) * lookDist,
            0.36 - Math.sin(this.fpLookYaw) * cosP * lookDist,
          )
          .applyQuaternion(_carQuat);
        _camGoalTarget.copy(_carWorldPos).add(_localOffset);
        this.camera.lookAt(_camGoalTarget);
      }
      return;
    }

    // B. Walkable Inside-Car Passenger Aisle (moves seamlessly WITH the train!)
    if (this.cameraViewMode === 'aisle') {
      const car = this.heroCars[this.aisleCarIndex];
      if (car) {
        const carType = car.modelType;
        const bounds = getCarAisleBounds(carType);
        const walkSpeed = 4.2 * dt;

        let forwardInput = 0;
        let strafeInput = 0;
        if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) forwardInput += 1;
        if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) forwardInput -= 1;
        if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) strafeInput += 1;
        if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) strafeInput -= 1;

        if (forwardInput !== 0 || strafeInput !== 0) {
          const cosY = Math.cos(this.fpLookYaw);
          const sinY = Math.sin(this.fpLookYaw);
          // Forward along local (+cosY, -sinY), Right along local (+sinY, +cosY)
          const nextX = this.aisleLocalX + (forwardInput * cosY + strafeInput * sinY) * walkSpeed;
          const nextZ = this.aisleLocalZ + (forwardInput * -sinY + strafeInput * cosY) * walkSpeed;
          const clamped = clampAislePosition(nextX, nextZ, carType);
          this.aisleLocalX = clamped.x;
          this.aisleLocalZ = clamped.z;
        }

        _carWorldPos.copy(car.group.position);
        _carQuat.copy(car.group.quaternion);
        _localOffset.set(this.aisleLocalX, bounds.eyeY, this.aisleLocalZ).applyQuaternion(_carQuat);
        this.camera.position.copy(_carWorldPos).add(_localOffset);

        const lookDist = 10;
        const cosP = Math.cos(this.fpLookPitch);
        _localOffset
          .set(
            this.aisleLocalX + Math.cos(this.fpLookYaw) * cosP * lookDist,
            bounds.eyeY + Math.sin(this.fpLookPitch) * lookDist,
            this.aisleLocalZ - Math.sin(this.fpLookYaw) * cosP * lookDist,
          )
          .applyQuaternion(_carQuat);
        _camGoalTarget.copy(_carWorldPos).add(_localOffset);
        this.camera.lookAt(_camGoalTarget);
      }
      return;
    }

    // C. Standard Free-Walk / Station Concourse Navigation (WASD / Arrows)
    if (this.keysPressed.size > 0) {
      const moveSpeed = 16 * dt;
      this.camera.getWorldDirection(_forwardVec);
      _forwardVec.y = 0;
      if (_forwardVec.lengthSq() > 0.001) _forwardVec.normalize();
      _rightVec.crossVectors(_forwardVec, _upVec).normalize();

      let moved = false;
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) {
        this.camera.position.addScaledVector(_forwardVec, moveSpeed);
        this.controls.target.addScaledVector(_forwardVec, moveSpeed);
        moved = true;
      }
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) {
        this.camera.position.addScaledVector(_forwardVec, -moveSpeed);
        this.controls.target.addScaledVector(_forwardVec, -moveSpeed);
        moved = true;
      }
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) {
        this.camera.position.addScaledVector(_rightVec, moveSpeed);
        this.controls.target.addScaledVector(_rightVec, moveSpeed);
        moved = true;
      }
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) {
        this.camera.position.addScaledVector(_rightVec, -moveSpeed);
        this.controls.target.addScaledVector(_rightVec, -moveSpeed);
        moved = true;
      }
      if (moved) {
        this.cameraTransitionActive = false;
        this.followModeActive = false;
      }
    }

    // D. Follow Car / Smooth Damped Camera Transition
    if (this.followModeActive && this.focusedCarIndex !== null) {
      const car = this.heroCars[this.focusedCarIndex];
      if (car) {
        _carWorldPos.copy(car.group.position);
        _carQuat.copy(car.group.quaternion);
        _localOffset.copy(this.followCarLocalOffset).applyQuaternion(_carQuat);
        _camGoalPos.copy(_carWorldPos).add(_localOffset);

        _localOffset.copy(this.followCarLookOffset).applyQuaternion(_carQuat);
        _camGoalTarget.copy(_carWorldPos).add(_localOffset);
      }
    }

    if (this.cameraTransitionActive || this.followModeActive) {
      const dampingLambda = this.isSoftwareGl ? 12.0 : 6.2;
      const alpha = 1 - Math.exp(-dampingLambda * dt);
      this.camera.position.lerp(_camGoalPos, alpha);
      this.controls.target.lerp(_camGoalTarget, alpha);

      if (
        !this.followModeActive &&
        this.camera.position.distanceToSquared(_camGoalPos) < 0.04 &&
        this.controls.target.distanceToSquared(_camGoalTarget) < 0.04
      ) {
        this.cameraTransitionActive = false;
      }
    }
  }

  private recordStationPassengerExchange(
    station: 'central' | 'suburban',
    side: 'left' | 'right' | 'both',
  ) {
    const ex = computeStationPassengerExchange(station, this.onboardPassengers, this.visitCounter++);
    this.lastBoarded = ex.boarded;
    this.lastAlighted = ex.alighted;
    this.onboardPassengers = ex.nextOnboard;
    this.totalSvnCounted += ex.boarded + ex.alighted;
    this.perDoorCounts = distributePerDoorCounts(ex.boarded, ex.alighted, side);

    // Update seated 3D passengers inside all 4 EP3D-0137 cars!
    const occupancyRatio = Math.max(0.18, Math.min(0.95, this.onboardPassengers / 300));
    this.heroCars.forEach((c) => c.setSeatedOccupancy(occupancyRatio));

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const nextRec: RidershipStopRecord = {
      id: this.ridershipHistory.length + 1,
      tripNumber: this.tripNumber,
      stationId: station,
      stationName: station === 'central' ? 'Toshkent Markaziy' : 'Chilonzor Depot',
      timeLabel: `${hh}:${mm}:${ss}`,
      boarded: ex.boarded,
      alighted: ex.alighted,
      onboardAfter: ex.nextOnboard,
      activeDoors:
        side === 'left' ? 'НПСД2 / НПСД3' : side === 'both' ? 'НПСД1–НПСД4' : 'НПСД1 / НПСД4',
      nvrCode: 'ТТСК.465000.047',
    };
    this.ridershipHistory = [nextRec, ...this.ridershipHistory].slice(0, 24);
  }

  private emitTelemetry(force: boolean) {
    if (!force && this.disposed) return;
    const distCentral = signedLoopDelta(this.heroS, 0, this.mainTrackL);
    const distSuburban = signedLoopDelta(this.heroS, this.mainTrackL * 0.5, this.mainTrackL);
    const nextIsCentral =
      distCentral >= 0 && (distSuburban < 0 || distCentral < distSuburban);
    const doorsOpen = this.doorState.rightProgress > 0.45 || this.doorState.leftProgress > 0.45;

    const dispatch = computeDispatchSnapshot({
      heroS: this.heroS,
      heroSpeedMs: this.currentSpeedMs,
      passingS: this.passingS,
      passingSpeedMs: 12.2,
      activeStationId: this.activeStationId,
      tripNumber: this.tripNumber,
    });

    const cameraDiagnostics = evaluateVestibuleCameraDiagnostics({
      lightingPreset: this.lightingPreset,
      onboardPassengers: this.onboardPassengers,
      doorsOpen,
    });

    this.onTelemetry({
      speedKmh: Math.round(this.currentSpeedMs * 3.6),
      operationalState: this.operationalState,
      driveMode: this.driveMode,
      throttleNotch: this.throttleNotch,
      notchLabel: getNotchLabel(this.throttleNotch),
      interlockBlocked: this.interlockBlocked,
      cameraViewMode: this.cameraViewMode,
      aisleCarIndex: this.aisleCarIndex,
      currentStationName:
        this.activeStationId === 'central'
          ? 'Toshkent Markaziy'
          : this.activeStationId === 'suburban'
            ? 'Chilonzor Depot'
            : 'In Transit',
      nextStationName: nextIsCentral ? 'Toshkent Markaziy' : 'Chilonzor Depot',
      distanceToNextM: Math.max(0, Math.round(nextIsCentral ? distCentral : distSuburban)),
      leftDoorsProgress: this.doorState.leftProgress,
      rightDoorsProgress: this.doorState.rightProgress,
      onboardPassengers: this.onboardPassengers,
      lastBoarded: this.lastBoarded,
      lastAlighted: this.lastAlighted,
      totalSvnCounted: this.totalSvnCounted,
      perDoorCounts: this.perDoorCounts,
      tourActive: this.tourActive,
      tourPlaying: this.tourPlaying,
      tourIndex: this.tourIndex,
      cutawayEnabled: this.cutawayEnabled,
      svnConesVisible: this.svnConesVisible,
      hotspotsVisible: this.hotspotsVisible,
      selectedHotspot: this.selectedHotspot,
      trainPaused: this.trainPaused,
      autoStationStops: this.autoStationStops,
      lightingPreset: this.lightingPreset,
      weatherMode: this.weatherMode,
      audioEnabled: this.soundEngine.isEnabled(),
      focusedCarIndex: this.focusedCarIndex,
      dispatch,
      ridershipHistory: this.ridershipHistory,
      cameraDiagnostics,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.controls.removeEventListener('start', this.handleUserOrbitStart);
    this.controls.dispose();
    this.soundEngine.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
      }
    });
    this.disposeMaterials();
    this.disposeTextures();
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
