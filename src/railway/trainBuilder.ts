import * as THREE from 'three';
import { CAR_SPECS, type CarModelType } from './ep3dSpecs';
import type { RailwayMaterialLibrary } from './materials';
import { evaluatePlugSlidingDoor } from './doorKinematics';

export interface DoorPairRig {
  doorCode: string; // НПСД1, НПСД2, НПСД3, НПСД4
  side: 'left' | 'right'; // left = -Z in car local space, right = +Z in car local space
  baseX: number;
  baseZ: number;
  leftLeaf: THREE.Group;
  rightLeaf: THREE.Group;
  stepMesh: THREE.Mesh;
  warningLamp: THREE.Mesh;
}

export interface HardwareHotspotInfo {
  id: string;
  title: string;
  factoryCode: string;
  pdfRef: string;
  summary: string;
  carType: CarModelType;
  carIndex: number;
  localCamOffset: [number, number, number];
  localLookOffset: [number, number, number];
}

export interface Ep3dCarRig {
  group: THREE.Group;
  modelType: CarModelType;
  roofGroup: THREE.Group;
  svnConesGroup: THREE.Group;
  hotspotsGroup: THREE.Group;
  hotspotMeshes: THREE.Mesh[];
  doors: DoorPairRig[];
  wheelMeshes: THREE.Mesh[];
  pantographArm?: THREE.Group;
  cabLever?: THREE.Group;
  headlightBeams?: THREE.Group;
  setDoorOpenings: (leftProgress: number, rightProgress: number) => void;
  setCutaway: (enabled: boolean) => void;
  setSvnConesVisible: (visible: boolean) => void;
  setHotspotsVisible: (visible: boolean) => void;
  setNightMode: (isNight: boolean) => void;
  setThrottleNotchVisual: (notch: number) => void;
  setCabInteriorView: (inCab: boolean) => void;
  setSeatedOccupancy: (ratio: number) => void;
  spinWheels: (distanceDeltaM: number) => void;
}

const WHEEL_RADIUS = 0.48;
const FLOOR_Y = 1.15; // Height above rail head (matches 1.12m high-level station platform!)
const BODY_BOTTOM_Y = 0.92;
const ROOF_Y = 3.92;
const HALF_W = 1.74; // 3.48 m factory car width

/**
 * Builds a high-detail composite procedural EP3D car (Head / Motor / Trailer)
 * strictly conforming to the factory blueprints in the attached PDF manual:
 * - Head Car: 22.798 m, aerodynamic cab, ДС-1 display, wheelchair bay, 61+6 seats, Vestibule 2 SVN rack
 * - Motor Car: 22.056 m, 25 kV AC pantograph, resistor grids, 116 seats (3+3 bays), Vestibule 2 SVN rack
 * - Trailer Car: 22.056 m, streamlined dual-HVAC roof, 116 seats (3+3 bays), Vestibule 2 SVN rack
 * - True 2-phase plug-sliding exterior doors (НПСД1–НПСД4) + interior cutaway + SVN camera FOV cones
 */
export function buildEp3dCar(
  modelType: CarModelType,
  mats: RailwayMaterialLibrary,
  options: { detailedInterior?: boolean; reversedCar?: boolean; carIndex?: number } = {},
): Ep3dCarRig {
  const detailed = options.detailedInterior !== false;
  const carIndex = options.carIndex ?? 0;
  const spec = CAR_SPECS[modelType];
  const length = spec.lengthM;
  const halfL = length * 0.5;
  const isHead = modelType === 'head';
  const isMotor = modelType === 'motor';

  const group = new THREE.Group();
  const roofGroup = new THREE.Group();
  const svnConesGroup = new THREE.Group();
  const hotspotsGroup = new THREE.Group();
  svnConesGroup.visible = false;
  group.add(roofGroup);
  group.add(svnConesGroup);
  group.add(hotspotsGroup);

  const doors: DoorPairRig[] = [];
  const wheelMeshes: THREE.Mesh[] = [];
  const hotspotMeshes: THREE.Mesh[] = [];
  const seatedPassengers: THREE.Group[] = [];
  let cabLever: THREE.Group | undefined;
  let headlightBeams: THREE.Group | undefined;
  let exteriorNoseMeshes: THREE.Object3D[] = [];
  let cabInteriorFrame: THREE.Group | undefined;

  const hotspotRingGeo = new THREE.TorusGeometry(0.22, 0.032, 8, 20);
  const hotspotCoreGeo = new THREE.SphereGeometry(0.18, 10, 8);
  const hotspotRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const hotspotHitMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const addHotspot = (
    x: number,
    y: number,
    z: number,
    info: Omit<HardwareHotspotInfo, 'carType' | 'carIndex'>,
  ) => {
    const marker = new THREE.Mesh(hotspotCoreGeo, hotspotHitMat);
    marker.position.set(x, y, z);
    const fullInfo: HardwareHotspotInfo = { ...info, carType: modelType, carIndex };
    marker.userData.hotspot = fullInfo;

    const ring = new THREE.Mesh(hotspotRingGeo, hotspotRingMat);
    ring.rotation.y = Math.PI / 2;
    marker.add(ring);

    hotspotsGroup.add(marker);
    hotspotMeshes.push(marker);
  };

  // Body envelope spans from rearEndX to frontStraightX (Head car adds sloped nose past frontStraightX)
  const rearEndX = -halfL + 0.18;
  const frontStraightX = isHead ? halfL - 3.35 : halfL - 0.18;
  const bodySpan = frontStraightX - rearEndX;
  const bodyMidX = (rearEndX + frontStraightX) * 0.5;

  // Vestibule door X centers matching Drawings 1.3.1, 1.3.1a, 1.3.1b
  const vest1X = isHead ? frontStraightX - 2.3 : halfL - 2.55;
  const vest2X = rearEndX + 2.35;

  // 1. Soft Contact Shadow directly above rail level
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(length * 1.04, 4.3),
    mats.contactShadow,
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  group.add(shadowPlane);

  // 2. Underframe chassis & equipment boxes
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(length - 0.8, 0.34, 3.16),
    mats.trainUnderframe,
  );
  chassis.position.set(0, BODY_BOTTOM_Y + 0.1, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Side aerodynamic lower skirt panels
  const skirtGeo = new THREE.BoxGeometry(bodySpan - 0.4, 0.44, 0.09);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, mats.trainGraphite);
    skirt.position.set(bodyMidX, BODY_BOTTOM_Y + 0.08, side * (HALF_W - 0.05));
    group.add(skirt);
  }

  // Underframe electrical / compressor / battery equipment bays between bogies
  const equipBoxOffsets = isMotor ? [-3.4, 0, 3.4] : [-2.8, 2.4];
  equipBoxOffsets.forEach((ex, idx) => {
    const boxW = idx === 1 && isMotor ? 2.8 : 2.1;
    const eq = new THREE.Mesh(
      new THREE.BoxGeometry(boxW, 0.56, 2.35),
      mats.trainGraphite,
    );
    eq.position.set(ex, BODY_BOTTOM_Y - 0.2, 0);
    group.add(eq);
  });

  // 3. Twin 2-axle Broad-Gauge Bogies (1520 mm gauge!)
  const bogiePositions = [-7.5, 7.5];
  const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.14, 18);
  wheelGeo.rotateX(Math.PI / 2);
  const flangeGeo = new THREE.CylinderGeometry(WHEEL_RADIUS + 0.04, WHEEL_RADIUS + 0.04, 0.03, 18);
  flangeGeo.rotateX(Math.PI / 2);
  const axleGeo = new THREE.CylinderGeometry(0.085, 0.085, 1.72, 10);
  axleGeo.rotateX(Math.PI / 2);

  for (const bx of bogiePositions) {
    const bogie = new THREE.Group();
    bogie.position.set(bx, 0, 0);

    // Side frames
    const frameGeo = new THREE.BoxGeometry(3.2, 0.32, 0.18);
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(frameGeo, mats.trainUnderframe);
      frame.position.set(0, WHEEL_RADIUS + 0.05, side * 1.02);
      bogie.add(frame);

      // Coil suspension springs (4 per bogie)
      for (const sx of [-0.42, 0.42]) {
        const spring = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.34, 10),
          mats.trainSteelBrushed,
        );
        spring.position.set(sx, WHEEL_RADIUS + 0.25, side * 1.02);
        bogie.add(spring);
      }
    }

    // Center bolster
    const bolster = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.28, 2.18),
      mats.trainUnderframe,
    );
    bolster.position.set(0, WHEEL_RADIUS + 0.22, 0);
    bogie.add(bolster);

    // Two broad-gauge wheelsets (1.52 m between rails)
    for (const ax of [-1.25, 1.25]) {
      const axle = new THREE.Mesh(axleGeo, mats.trainUnderframe);
      axle.position.set(ax, WHEEL_RADIUS, 0);
      bogie.add(axle);

      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(wheelGeo, mats.trainSteelBrushed);
        wheel.position.set(ax, WHEEL_RADIUS, side * 0.78);
        bogie.add(wheel);
        wheelMeshes.push(wheel);

        const flange = new THREE.Mesh(flangeGeo, mats.trainGraphite);
        flange.position.set(ax, WHEEL_RADIUS, side * 0.71);
        bogie.add(flange);
      }
    }

    group.add(bogie);
  }

  // 4. Car Cabin Floor
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(bodySpan, 0.1, HALF_W * 2 - 0.16),
    mats.cabinFloor,
  );
  floorMesh.position.set(bodyMidX, FLOOR_Y, 0);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // 5. Left & Right Exterior Car Walls with Real Doorways (НПСД1–НПСД4) & Panoramic Windows
  const doorClearWidth = 1.38;
  const doorTopY = 3.24;
  const wallBottomY = BODY_BOTTOM_Y + 0.24;
  const windowBottomY = 2.08;
  const windowTopY = 3.16;

  // Build longitudinal wall segments skipping the two vestibule doorways [vest2X, vest1X]
  const wallIntervals: [number, number][] = [
    [rearEndX, vest2X - doorClearWidth * 0.5],
    [vest2X + doorClearWidth * 0.5, vest1X - doorClearWidth * 0.5],
    [vest1X + doorClearWidth * 0.5, frontStraightX],
  ];

  for (const side of [-1, 1]) {
    const zOuter = side * (HALF_W - 0.055);

    for (const [x0, x1] of wallIntervals) {
      const segLen = x1 - x0;
      if (segLen <= 0.1) continue;
      const cx = (x0 + x1) * 0.5;

      // Lower pearl-white body panel
      const lowerH = windowBottomY - wallBottomY;
      const lowerPanel = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, lowerH, 0.11),
        mats.trainBodyWhite,
      );
      lowerPanel.position.set(cx, wallBottomY + lowerH * 0.5, zOuter);
      lowerPanel.castShadow = true;
      lowerPanel.receiveShadow = true;
      group.add(lowerPanel);

      // Iconic EP3D Crimson Red lower livery stripe
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(segLen + 0.01, 0.26, 0.02),
        mats.trainStripeRed,
      );
      stripe.position.set(cx, wallBottomY + 0.34, side * (HALF_W + 0.004));
      group.add(stripe);

      // Upper header panel above windows
      const upperH = ROOF_Y - windowTopY;
      const upperPanel = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, upperH, 0.11),
        mats.trainBodyWhite,
      );
      upperPanel.position.set(cx, windowTopY + upperH * 0.5, zOuter);
      upperPanel.castShadow = true;
      group.add(upperPanel);

      // Roofline red accent trim
      const topRedTrim = new THREE.Mesh(
        new THREE.BoxGeometry(segLen + 0.01, 0.14, 0.025),
        mats.trainStripeRed,
      );
      topRedTrim.position.set(cx, ROOF_Y - 0.12, side * (HALF_W + 0.005));
      group.add(topRedTrim);

      // Window band: dark graphite pillars + flush tinted glass panes
      const winH = windowTopY - windowBottomY;
      const winY = windowBottomY + winH * 0.5;
      if (segLen > 3.0) {
        // Main saloon bay with rhythmic window mullions matching factory 7–8 bay layout
        const bayCount = isHead ? 6 : 8;
        const pillarW = 0.28;
        const step = segLen / bayCount;
        for (let b = 0; b <= bayCount; b++) {
          const px = x0 + b * step;
          const pw = b === 0 || b === bayCount ? 0.22 : pillarW;
          const pillar = new THREE.Mesh(
            new THREE.BoxGeometry(pw, winH, 0.11),
            mats.trainGraphite,
          );
          pillar.position.set(
            b === 0 ? px + pw * 0.5 : b === bayCount ? px - pw * 0.5 : px,
            winY,
            zOuter,
          );
          group.add(pillar);
        }

        // Single continuous recessed panoramic glazing pane behind mullions
        const glassPane = new THREE.Mesh(
          new THREE.PlaneGeometry(segLen - 0.2, winH - 0.06),
          mats.trainGlass,
        );
        glassPane.position.set(cx, winY, side * (HALF_W - 0.02));
        if (side === -1) glassPane.rotation.y = Math.PI;
        glassPane.renderOrder = 4;
        group.add(glassPane);
      } else {
        // End vestibule side wall solid with small graphite trim
        const endSolid = new THREE.Mesh(
          new THREE.BoxGeometry(segLen, winH, 0.11),
          mats.trainBodyWhite,
        );
        endSolid.position.set(cx, winY, zOuter);
        group.add(endSolid);
      }
    }

    // Header lintel above both doorways + overhead door indicator lamp
    for (const [dIdx, dx] of [vest1X, vest2X].entries()) {
      const lintelH = ROOF_Y - doorTopY;
      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(doorClearWidth, lintelH, 0.11),
        mats.trainBodyWhite,
      );
      lintel.position.set(dx, doorTopY + lintelH * 0.5, zOuter);
      group.add(lintel);

      const lintelRed = new THREE.Mesh(
        new THREE.BoxGeometry(doorClearWidth + 0.02, 0.14, 0.025),
        mats.trainStripeRed,
      );
      lintelRed.position.set(dx, ROOF_Y - 0.12, side * (HALF_W + 0.005));
      group.add(lintelRed);

      // Door status warning LED bar above doorway
      const warningLamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.07, 0.04),
        mats.trainDoorWarningIdle,
      );
      warningLamp.position.set(dx, doorTopY + 0.12, side * (HALF_W + 0.01));
      group.add(warningLamp);

      // Yellow safety sill at vestibule floor
      const sill = new THREE.Mesh(
        new THREE.BoxGeometry(doorClearWidth, 0.04, 0.22),
        mats.handrailYellow,
      );
      sill.position.set(dx, FLOOR_Y + 0.04, side * (HALF_W - 0.12));
      group.add(sill);

      // Retractable lower boarding step (extends during door open!)
      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(doorClearWidth - 0.08, 0.06, 0.26),
        mats.trainSteelBrushed,
      );
      stepMesh.position.set(dx, BODY_BOTTOM_Y + 0.16, side * (HALF_W - 0.14));
      group.add(stepMesh);

      // 6. Plug-Sliding Double Door Leaves (НПСД1–НПСД4)
      // Factory numbering (Pages 5–7):
      // Vestibule 1: right (+Z) = НПСД1, left (-Z) = НПСД2
      // Vestibule 2: left (-Z) = НПСД3, right (+Z) = НПСД4
      const doorCode =
        dIdx === 0
          ? side === 1
            ? 'НПСД1'
            : 'НПСД2'
          : side === -1
            ? 'НПСД3'
            : 'НПСД4';

      const leafW = doorClearWidth * 0.5 - 0.015;
      const leafH = doorTopY - (FLOOR_Y - 0.02);
      const leafCenterY = FLOOR_Y - 0.02 + leafH * 0.5;
      const baseZ = side * (HALF_W - 0.04);

      const makeLeaf = (leafSign: -1 | 1) => {
        const leafGroup = new THREE.Group();
        leafGroup.position.set(dx + leafSign * (leafW * 0.5 + 0.008), leafCenterY, baseZ);

        // Lower solid door leaf
        const lowerLeaf = new THREE.Mesh(
          new THREE.BoxGeometry(leafW, leafH * 0.44, 0.07),
          mats.trainBodyWhite,
        );
        lowerLeaf.position.y = -leafH * 0.28;
        leafGroup.add(lowerLeaf);

        // Crimson red stripe across door leaf
        const doorStripe = new THREE.Mesh(
          new THREE.BoxGeometry(leafW + 0.005, 0.26, 0.082),
          mats.trainStripeRed,
        );
        doorStripe.position.y = -leafH * 0.34;
        leafGroup.add(doorStripe);

        // Upper door frame surround (left/right/top stiles)
        const frameTop = new THREE.Mesh(
          new THREE.BoxGeometry(leafW, 0.16, 0.07),
          mats.trainGraphite,
        );
        frameTop.position.y = leafH * 0.5 - 0.08;
        leafGroup.add(frameTop);

        for (const fs of [-1, 1]) {
          const stile = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, leafH * 0.56, 0.07),
            mats.trainGraphite,
          );
          stile.position.set(fs * (leafW * 0.5 - 0.055), leafH * 0.22, 0);
          leafGroup.add(stile);
        }

        // Tinted door window glass
        const doorWin = new THREE.Mesh(
          new THREE.PlaneGeometry(leafW - 0.2, leafH * 0.46),
          mats.trainGlass,
        );
        doorWin.position.set(0, leafH * 0.21, side * 0.036);
        if (side === -1) doorWin.rotation.y = Math.PI;
        doorWin.renderOrder = 5;
        leafGroup.add(doorWin);

        // Illuminated door push button & vertical grab handle
        const btn = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10),
          mats.trainDoorWarningIdle,
        );
        btn.rotation.x = Math.PI / 2;
        btn.position.set(-leafSign * (leafW * 0.3), -0.15, side * 0.04);
        leafGroup.add(btn);

        group.add(leafGroup);
        return leafGroup;
      };

      const leftLeaf = makeLeaf(-1);
      const rightLeaf = makeLeaf(1);

      doors.push({
        doorCode,
        side: side === 1 ? 'right' : 'left',
        baseX: dx,
        baseZ,
        leftLeaf,
        rightLeaf,
        stepMesh,
        warningLamp,
      });
    }
  }

  // 7. End Bulkheads & Inter-Car Gangway Bellows
  const buildGangwayEnd = (endX: number, outwardDir: -1 | 1) => {
    const bulkhead = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, ROOF_Y - BODY_BOTTOM_Y - 0.1, HALF_W * 2 - 0.12),
      mats.trainGraphite,
    );
    bulkhead.position.set(endX, (ROOF_Y + BODY_BOTTOM_Y) * 0.5, 0);
    group.add(bulkhead);

    // Flexible rubber inter-car accordion gangway
    const bellows = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 2.35, 1.38),
      mats.trainUnderframe,
    );
    bellows.position.set(endX + outwardDir * 0.18, FLOOR_Y + 1.2, 0);
    group.add(bellows);
  };

  buildGangwayEnd(rearEndX, -1);
  if (!isHead) {
    buildGangwayEnd(frontStraightX, 1);
  } else {
    // 8. HEAD CAR AERODYNAMIC NOSE & DRIVER'S CAB (Drawing 1.3.1, Page 5)
    const noseShape = new THREE.Shape();
    noseShape.moveTo(0, BODY_BOTTOM_Y);
    noseShape.lineTo(3.25, BODY_BOTTOM_Y + 0.06);
    noseShape.quadraticCurveTo(3.55, BODY_BOTTOM_Y + 0.55, 3.2, 2.15);
    noseShape.lineTo(2.05, 3.52);
    noseShape.quadraticCurveTo(1.45, ROOF_Y + 0.08, 0, ROOF_Y + 0.08);
    noseShape.closePath();

    const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
      depth: HALF_W * 2 - 0.24,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.12,
      bevelSegments: 3,
    });
    noseGeo.translate(frontStraightX, 0, -(HALF_W - 0.12));

    const noseMesh = new THREE.Mesh(noseGeo, mats.trainBodyWhite);
    noseMesh.castShadow = true;
    noseMesh.receiveShadow = true;
    group.add(noseMesh);

    // Aerodynamic Crimson Red nose mask chevron (clear of bevel)
    const maskMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.78, 3.06),
      mats.trainStripeRed,
    );
    maskMesh.position.set(frontStraightX + 3.44, BODY_BOTTOM_Y + 0.66, 0);
    maskMesh.rotation.z = 0.22;
    group.add(maskMesh);

    // Panoramic Sloped Cab Windshield + dark recessed backing (clear of bevel)
    const windshieldBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 1.54, 2.86),
      mats.trainGraphite,
    );
    windshieldBack.position.set(frontStraightX + 2.74, 2.88, 0);
    windshieldBack.rotation.z = 0.69;
    group.add(windshieldBack);

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.38, 2.66),
      mats.trainGlass,
    );
    windshield.position.set(frontStraightX + 2.81, 2.91, 0);
    windshield.rotation.z = 0.69;
    windshield.renderOrder = 6;
    group.add(windshield);

    // Windshield graphite header surround frame
    const frameTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.26, 2.92),
      mats.trainGraphite,
    );
    frameTop.position.set(frontStraightX + 2.18, 3.5, 0);
    frameTop.rotation.z = 0.69;
    group.add(frameTop);

    // Track solid nose meshes that swap to an open-windshield cab frame in First-Person Cab View
    exteriorNoseMeshes = [noseMesh, windshieldBack, windshield];

    if (detailed && !options.reversedCar) {
      cabInteriorFrame = new THREE.Group();
      cabInteriorFrame.visible = false;

      // Lower front nose hood cowling below windshield sill (unobstructed view above y = 2.08)
      const lowerHood = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.92, 3.1),
        mats.trainGraphite,
      );
      lowerHood.position.set(frontStraightX + 2.45, FLOOR_Y + 0.44, 0);
      cabInteriorFrame.add(lowerHood);

      // Sloped windshield side A-pillars framing the panoramic track view
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 1.85, 0.14),
          mats.trainUnderframe,
        );
        pillar.position.set(frontStraightX + 2.55, 2.95, side * 1.46);
        pillar.rotation.z = 0.65;
        cabInteriorFrame.add(pillar);

        const cabSideWall = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 1.05, 0.1),
          mats.cabinWall,
        );
        cabSideWall.position.set(frontStraightX + 1.05, FLOOR_Y + 0.52, side * 1.62);
        cabInteriorFrame.add(cabSideWall);
      }

      // Upper cab roof & sun-visor header above windshield
      const cabCeiling = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.16, 3.24),
        mats.trainGraphite,
      );
      cabCeiling.position.set(frontStraightX + 1.05, ROOF_Y + 0.02, 0);
      cabInteriorFrame.add(cabCeiling);

      const sunVisor = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.14, 2.86),
        mats.trainUnderframe,
      );
      sunVisor.position.set(frontStraightX + 2.02, 3.68, 0);
      cabInteriorFrame.add(sunVisor);

      // Glowing KLUB-U speedometer & instrument console panel on right desk
      const klubGauge = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.24, 0.52),
        mats.ds1MonitorMat,
      );
      klubGauge.position.set(frontStraightX + 1.98, FLOOR_Y + 1.02, 0.52);
      klubGauge.rotation.z = 0.45;
      cabInteriorFrame.add(klubGauge);

      group.add(cabInteriorFrame);
    }

    // LED Destination Matrix Display above windshield (ЭП3Д-0137)
    const ledSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.56, 0.36),
      mats.trainLedSign,
    );
    ledSign.position.set(frontStraightX + 2.34, 3.54, 0);
    ledSign.rotation.order = 'YXZ';
    ledSign.rotation.y = Math.PI / 2;
    ledSign.rotation.x = -0.68;
    group.add(ledSign);

    // Twin Headlights & Red Tail Marker Cluster (mounted proud of nose skirt)
    for (const side of [-1, 1]) {
      const headlightHousing = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.28, 0.58),
        mats.trainGraphite,
      );
      headlightHousing.position.set(frontStraightX + 3.46, BODY_BOTTOM_Y + 0.78, side * 1.02);
      group.add(headlightHousing);

      const headlightLens = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.2, 0.38),
        options.reversedCar ? mats.trainTaillightEmissive : mats.trainHeadlightEmissive,
      );
      headlightLens.position.set(frontStraightX + 3.59, BODY_BOTTOM_Y + 0.78, side * 1.0);
      group.add(headlightLens);
    }

    // Upper central cyclops searchlight
    const upperLamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.14, 12),
      options.reversedCar ? mats.trainTaillightEmissive : mats.trainHeadlightEmissive,
    );
    upperLamp.rotation.z = Math.PI / 2;
    upperLamp.position.set(frontStraightX + 2.12, 3.82, 0);
    group.add(upperLamp);

    // Snowplow / Cowcatcher Skirt & SA-3 Automatic Coupler
    const cowcatcher = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.55, 2.8),
      mats.trainGraphite,
    );
    cowcatcher.position.set(frontStraightX + 2.95, BODY_BOTTOM_Y - 0.18, 0);
    cowcatcher.rotation.z = 0.25;
    group.add(cowcatcher);

    const couplerShaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.22, 0.32),
      mats.trainUnderframe,
    );
    couplerShaft.position.set(frontStraightX + 3.48, BODY_BOTTOM_Y + 0.12, 0);
    group.add(couplerShaft);

    const couplerHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.38, 0.44),
      mats.trainSteelBrushed,
    );
    couplerHead.position.set(frontStraightX + 3.82, BODY_BOTTOM_Y + 0.12, 0);
    group.add(couplerHead);

    // Driver's Cab Interior Console & ДС-1 CCTV Display (КЖИС.469535.035-06, Page 3!)
    if (detailed) {
      const cabDesk = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.85, 2.75),
        mats.trainGraphite,
      );
      cabDesk.position.set(frontStraightX + 1.65, FLOOR_Y + 0.5, 0);
      group.add(cabDesk);

      // Assistant driver's ДС-1 video surveillance display
      const ds1Frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.42, 0.56),
        mats.trainUnderframe,
      );
      ds1Frame.position.set(frontStraightX + 1.5, FLOOR_Y + 1.15, -0.78);
      ds1Frame.rotation.y = 0.35;
      group.add(ds1Frame);

      const ds1Screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.48, 0.35),
        mats.ds1MonitorMat,
      );
      ds1Screen.position.set(frontStraightX + 1.43, FLOOR_Y + 1.15, -0.78);
      ds1Screen.rotation.y = -Math.PI / 2 + 0.35;
      group.add(ds1Screen);

      // Driver & Assistant seats
      for (const cz of [-0.72, 0.72]) {
        const cSeat = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.95, 0.54),
          mats.seatFabricBlue,
        );
        cSeat.position.set(frontStraightX + 0.78, FLOOR_Y + 0.56, cz);
        group.add(cSeat);
      }

      // Interactive Master Controller Throttle / Brake Lever on Driver's Right Console
      cabLever = new THREE.Group();
      cabLever.position.set(frontStraightX + 1.88, FLOOR_Y + 0.94, 0.72);
      const leverStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.028, 0.32, 8),
        mats.trainSteelBrushed,
      );
      leverStem.position.y = 0.16;
      cabLever.add(leverStem);
      const leverGrip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10),
        mats.trainStripeRed,
      );
      leverGrip.rotation.x = Math.PI / 2;
      leverGrip.position.y = 0.32;
      cabLever.add(leverGrip);
      group.add(cabLever);

      // Clickable 3D Hotspot on Assistant Driver ДС-1 Monitor
      if (!options.reversedCar) {
        addHotspot(frontStraightX + 1.45, FLOOR_Y + 1.38, -0.78, {
          id: `ds1-${carIndex}`,
          title: 'Assistant Driver ДС-1 CCTV Display',
          factoryCode: 'КЖИС.469535.035-06',
          pdfRef: 'Drawing 2.5.2.7 (p. 3)',
          summary:
            'Cab-mounted video surveillance display monitoring door zones (НПСД1–4), passenger saloon, and forward track cameras.',
          localCamOffset: [frontStraightX + 0.35, FLOOR_Y + 1.55, -0.35],
          localLookOffset: [frontStraightX + 1.5, FLOOR_Y + 1.15, -0.78],
        });
      }
    }

    // Night-mode Forward Headlight Light Cones (only visible on lead Head Car at night)
    if (!options.reversedCar) {
      headlightBeams = new THREE.Group();
      headlightBeams.visible = false;
      const beamGeo = new THREE.ConeGeometry(2.6, 26, 16, 1, true);
      beamGeo.rotateZ(-Math.PI / 2);
      beamGeo.translate(13, 0, 0);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      for (const side of [-1, 1]) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(frontStraightX + 3.6, BODY_BOTTOM_Y + 0.72, side * 0.95);
        beam.rotation.z = -0.05;
        headlightBeams.add(beam);
      }
      group.add(headlightBeams);
    }
  }

  // 9. REMOVABLE / CUTAWAY ROOF ASSEMBLY & ROOFTOP EQUIPMENT
  const roofCurve = new THREE.Mesh(
    new THREE.BoxGeometry(bodySpan + 0.1, 0.24, HALF_W * 2 - 0.18),
    mats.trainRoofGrey,
  );
  roofCurve.position.set(bodyMidX, ROOF_Y + 0.12, 0);
  roofCurve.castShadow = true;
  roofGroup.add(roofCurve);

  // Tapered aerodynamic crown fairing along roof center
  const roofCrown = new THREE.Mesh(
    new THREE.BoxGeometry(bodySpan - 0.5, 0.16, HALF_W * 1.45),
    mats.trainRoofGrey,
  );
  roofCrown.position.set(bodyMidX, ROOF_Y + 0.3, 0);
  roofGroup.add(roofCrown);

  // Roof HVAC climate control modules (all EP3D cars)
  const hvacXs = isHead ? [bodyMidX - 1.5, bodyMidX + 4.8] : [-5.6, 5.6];
  for (const hx of hvacXs) {
    const hvac = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.34, 1.95),
      mats.trainBodyWhite,
    );
    hvac.position.set(hx, ROOF_Y + 0.48, 0);
    roofGroup.add(hvac);

    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.04, 1.45),
      mats.trainGraphite,
    );
    grille.position.set(hx, ROOF_Y + 0.66, 0);
    roofGroup.add(grille);
  }

  // Head Car Roof KLUВ-U Radio Antennas (Page 2: АЛМ/2.130, АЛ2/160, АЛ3/800)
  if (isHead) {
    const antMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.04, 0.65, 8),
      mats.trainSteelBrushed,
    );
    antMast.position.set(frontStraightX - 0.6, ROOF_Y + 0.62, 0.55);
    roofGroup.add(antMast);

    const antPod = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.16, 0.42),
      mats.trainGraphite,
    );
    antPod.position.set(frontStraightX - 1.8, ROOF_Y + 0.44, 0);
    roofGroup.add(antPod);
  }

  // Motor Car Roof: 25 kV AC Asymmetric Pantograph + Brake Resistor Grids + Insulators (Page 6!)
  let pantographArm: THREE.Group | undefined;
  if (isMotor) {
    // 4 Ceramic Insulator Standoffs
    for (const ix of [-1.2, 1.2]) {
      for (const iz of [-0.65, 0.65]) {
        const ins = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.11, 0.34, 10),
          mats.insulatorCeramic,
        );
        ins.position.set(ix, ROOF_Y + 0.5, iz);
        roofGroup.add(ins);
      }
    }

    // Pantograph Base Frame
    const pantoBase = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.12, 1.45),
      mats.trainGraphite,
    );
    pantoBase.position.set(0, ROOF_Y + 0.68, 0);
    roofGroup.add(pantoBase);

    // Articulated Asymmetric Pantograph Reaching Contact Wire (y = 5.63m above rail head -> 6.15m world!)
    pantographArm = new THREE.Group();
    pantographArm.position.set(-0.65, ROOF_Y + 0.74, 0);

    const lowerArm = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.08, 0.12),
      mats.pantographRed,
    );
    lowerArm.position.set(0.62, 0.46, 0);
    lowerArm.rotation.z = 0.64;
    pantographArm.add(lowerArm);

    const upperArm = new THREE.Mesh(
      new THREE.BoxGeometry(1.58, 0.07, 0.1),
      mats.pantographRed,
    );
    upperArm.position.set(0.58, 1.18, 0);
    upperArm.rotation.z = -0.44;
    pantographArm.add(upperArm);

    // Twin Carbon Collector Bow Strips contacting the 25 kV wire
    for (const cx of [-0.14, 0.14]) {
      const bow = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.05, 1.72),
        mats.trainSteelBrushed,
      );
      bow.position.set(cx, 1.52, 0);
      pantographArm.add(bow);
    }
    roofGroup.add(pantographArm);

    // Rooftop Brake Resistor Grids (Page 6 drawing silhouette!)
    for (const rx of [-3.4, 3.4]) {
      const resistor = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.32, 1.55),
        mats.trainUnderframe,
      );
      resistor.position.set(rx, ROOF_Y + 0.48, 0);
      roofGroup.add(resistor);
    }

    if (detailed) {
      addHotspot(0, ROOF_Y + 1.85, 0, {
        id: `panto-${carIndex}`,
        title: '25 kV AC Asymmetric Pantograph',
        factoryCode: 'EP3D / 62-382-02 Roof Assembly',
        pdfRef: 'Drawing 1.3.1а (p. 6)',
        summary:
          'Single-arm 25 kV AC current collector operating between 5,072 mm lowered and 7,105 mm working contact-wire height.',
        localCamOffset: [7.5, 6.2, -9.5],
        localLookOffset: [0, 5.2, 0],
      });
    }
  }

  // 10. FULL INTERIORS: Seats (61+6 vs 116), Vestibule Partitions, Wheelchair Zone, SVN Cabinet & Cameras
  if (detailed) {
    // Vestibule-to-saloon glazed bulkheads with central sliding doorway
    const partPositions = [vest1X - 1.32, vest2X + 1.32];
    for (const px of partPositions) {
      for (const side of [-1, 1]) {
        const pWall = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 2.52, 1.05),
          mats.cabinWall,
        );
        pWall.position.set(px, FLOOR_Y + 1.3, side * 1.12);
        group.add(pWall);

        const pGlass = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 1.55, 0.72),
          mats.trainGlassInterior,
        );
        pGlass.position.set(px, FLOOR_Y + 1.65, side * 0.92);
        group.add(pGlass);
      }

      // Vestibule vertical yellow grab pole
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 2.55, 8),
        mats.handrailYellow,
      );
      pole.position.set(px + (px > 0 ? 1.32 : -1.32), FLOOR_Y + 1.3, 0);
      group.add(pole);
    }

    // Accessible Lavatory & Wheelchair Zone in Head Car (Drawing 1.3.1, Page 5)
    if (isHead) {
      const wcEnclosure = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 2.45, 1.38),
        mats.cabinWall,
      );
      wcEnclosure.position.set(vest1X - 2.35, FLOOR_Y + 1.26, 0.92);
      group.add(wcEnclosure);
    }

    // Commuter 3+3 Facing Seat Bays (Head Car: 5 bays + accessible zone; Motor/Trailer: 8 bays = 116 seats)
    const seatStartX = vest2X + 2.2;
    const seatEndX = isHead ? vest1X - 3.6 : vest1X - 2.2;
    const bayCount = isHead ? 5 : 7;
    const bayStep = (seatEndX - seatStartX) / bayCount;

    const cushionGeo = new THREE.BoxGeometry(0.46, 0.14, 1.18);
    const backrestGeo = new THREE.BoxGeometry(0.12, 0.62, 1.18);
    const seatBaseGeo = new THREE.BoxGeometry(0.4, 0.38, 1.12);

    // Shared seated commuter avatar geometries & commuter coat palette
    const seatedTorsoGeo = new THREE.BoxGeometry(0.22, 0.5, 0.34);
    const seatedThighGeo = new THREE.BoxGeometry(0.36, 0.13, 0.28);
    const seatedShinGeo = new THREE.BoxGeometry(0.12, 0.42, 0.26);
    const seatedHeadGeo = new THREE.SphereGeometry(0.13, 9, 8);
    const seatedHairGeo = new THREE.SphereGeometry(0.136, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const seatedCoatPalette = [0x1e3a5f, 0x2a9d8f, 0x8c2f2f, 0xc47d2b, 0x475569, 0x3f6212];
    const seatedCoatMats = seatedCoatPalette.map(
      (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78 }),
    );
    const seatedPantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.86 });
    const seatedSkinMat = new THREE.MeshStandardMaterial({ color: 0xe4bf9e, roughness: 0.72 });
    const seatedHairMat = new THREE.MeshStandardMaterial({ color: 0x241d18, roughness: 0.88 });

    let seatSlotIdx = 0;
    for (let b = 0; b < bayCount; b++) {
      const bx = seatStartX + (b + 0.5) * bayStep;
      for (const side of [-1, 1]) {
        const sz = side * 1.04;
        // Back-to-back pair per bay
        for (const face of [-1, 1]) {
          const sx = bx + face * 0.34;
          const base = new THREE.Mesh(seatBaseGeo, mats.seatFrameDark);
          base.position.set(sx, FLOOR_Y + 0.24, sz);
          group.add(base);

          const cushion = new THREE.Mesh(cushionGeo, mats.seatFabricBlue);
          cushion.position.set(sx, FLOOR_Y + 0.46, sz);
          group.add(cushion);

          const back = new THREE.Mesh(backrestGeo, mats.seatFabricBlue);
          back.position.set(sx - face * 0.18, FLOOR_Y + 0.82, sz);
          group.add(back);

          // Place up to 1 seated commuter per bench facing along the bay (window or mid-bench seat)
          const pSeatGroup = new THREE.Group();
          const zSeatOffset = seatSlotIdx % 2 === 0 ? side * 0.22 : -side * 0.16;
          pSeatGroup.position.set(sx, FLOOR_Y + 0.52, sz + zSeatOffset);
          const coatMat = seatedCoatMats[(seatSlotIdx + carIndex * 2) % seatedCoatMats.length];

          const thighs = new THREE.Mesh(seatedThighGeo, seatedPantsMat);
          thighs.position.set(face * 0.08, 0.05, 0);
          pSeatGroup.add(thighs);

          const shins = new THREE.Mesh(seatedShinGeo, seatedPantsMat);
          shins.position.set(face * 0.22, -0.18, 0);
          pSeatGroup.add(shins);

          const torso = new THREE.Mesh(seatedTorsoGeo, coatMat);
          torso.position.set(-face * 0.03, 0.34, 0);
          pSeatGroup.add(torso);

          const head = new THREE.Mesh(seatedHeadGeo, seatedSkinMat);
          head.position.set(-face * 0.01, 0.72, 0);
          pSeatGroup.add(head);

          const hair = new THREE.Mesh(seatedHairGeo, seatedHairMat);
          hair.position.set(-face * 0.01, 0.73, 0);
          pSeatGroup.add(hair);

          pSeatGroup.visible = false;
          group.add(pSeatGroup);
          seatedPassengers.push(pSeatGroup);
          seatSlotIdx++;
        }
      }
    }

    // FACTORY SVN EQUIPMENT CABINET (Шкаф СВН, Drawing 1.3.2.13, Page 2)
    // Explicitly located in Vestibule 2 (Тамбур 2) of EVERY Head, Motor, and Trailer car!
    const svnGroup = new THREE.Group();
    svnGroup.position.set(vest2X - 1.55, FLOOR_Y + 1.12, -1.08);
    const svnChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 2.12, 0.84),
      mats.svnCabinetBody,
    );
    svnGroup.add(svnChassis);

    const svnFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 1.92),
      mats.svnCabinetFace,
    );
    svnFace.position.set(0.285, 0, 0);
    svnFace.rotation.y = Math.PI / 2;
    svnGroup.add(svnFace);
    group.add(svnGroup);

    // SVN Optical Dome Cameras & Toggleable Counting FOV Cones (Pages 3 & 4)
    const camPositions: { x: number; y: number; z: number; targetX: number; targetZ: number }[] = [
      // Vestibule 1 door-zone counting camera (ТТСК.465000.082)
      { x: vest1X, y: ROOF_Y - 0.15, z: 0, targetX: vest1X, targetZ: 1.4 },
      // Vestibule 2 door-zone counting camera (ТТСК.465000.082)
      { x: vest2X, y: ROOF_Y - 0.15, z: 0, targetX: vest2X, targetZ: 1.4 },
      // Saloon wide-angle camera (083 on Head, 084 on Motor/Trailer)
      { x: bodyMidX - 1.2, y: ROOF_Y - 0.15, z: 0, targetX: bodyMidX + 2.5, targetZ: 0 },
    ];

    const domeGeo = new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const coneGeo = new THREE.ConeGeometry(1.55, 2.65, 16, 1, true);
    coneGeo.translate(0, -1.325, 0);

    for (const cp of camPositions) {
      const dome = new THREE.Mesh(domeGeo, mats.trainGraphite);
      dome.position.set(cp.x, cp.y, cp.z);
      dome.rotation.x = Math.PI;
      group.add(dome);

      const cone = new THREE.Mesh(coneGeo, mats.svnCameraCone);
      cone.position.set(cp.x, cp.y - 0.05, cp.z);
      if (cp.targetZ !== cp.z) {
        cone.rotation.x = -0.35;
      } else {
        cone.rotation.z = 0.55;
      }
      svnConesGroup.add(cone);
    }
    // Overhead interior warm cabin light strip (illuminates walkable aisle!)
    const cabinLed = new THREE.Mesh(
      new THREE.BoxGeometry(bodySpan - 2.6, 0.05, 0.28),
      mats.stationLightStrip,
    );
    cabinLed.position.set(bodyMidX, ROOF_Y - 0.06, 0);
    group.add(cabinLed);

    // Clickable 3D Hotspots for Vestibule 2 Шкаф СВН, Door Camera 082, and Saloon Camera 083/084
    addHotspot(vest2X - 1.15, FLOOR_Y + 1.55, -0.78, {
      id: `svn-rack-${carIndex}`,
      title: 'Vestibule 2 SVN Equipment Cabinet (Шкаф СВН)',
      factoryCode: 'ТТСК.465000.047 · PoE 053 · ABB S201M · Icomera LTE',
      pdfRef: 'Drawing 1.3.2.13 (p. 2) & 382.00.00.000 РЭ (p. 29)',
      summary:
        'Standard video surveillance rack installed in Vestibule 2 of every car, housing the NVR, Ethernet/PoE switches, voltage converter, ABB breaker, and LTE uplink.',
      localCamOffset: [vest2X + 1.4, FLOOR_Y + 1.55, 0.15],
      localLookOffset: [vest2X - 1.5, FLOOR_Y + 1.2, -1.0],
    });

    addHotspot(vest1X, ROOF_Y - 0.25, 0.45, {
      id: `cam-v1-${carIndex}`,
      title: 'Vestibule 1 Door-Zone Camera',
      factoryCode: 'ТТСК.465000.082',
      pdfRef: isHead ? 'Drawing 2.5.2.7 (p. 3)' : 'Drawing 2.5.2.6 (p. 4)',
      summary:
        'Overhead optical camera positioned above doors НПСД1 / НПСД2 for automated boarding & alighting passenger counting.',
      localCamOffset: [vest1X - 2.2, FLOOR_Y + 1.65, -0.2],
      localLookOffset: [vest1X, ROOF_Y - 0.4, 0.8],
    });

    addHotspot(bodyMidX - 1.2, ROOF_Y - 0.25, 0, {
      id: `cam-saloon-${carIndex}`,
      title: 'Passenger Saloon Overview Camera',
      factoryCode: isHead ? 'ТТСК.465000.083' : 'ТТСК.465000.084',
      pdfRef: isHead ? 'Drawing 2.5.2.7 (p. 3)' : 'Drawing 2.5.2.6 (p. 4)',
      summary:
        'Wide-angle interior ceiling camera monitoring seating bay occupancy and central passenger corridor safety.',
      localCamOffset: [bodyMidX + 2.6, FLOOR_Y + 1.65, 0],
      localLookOffset: [bodyMidX - 1.2, ROOF_Y - 0.4, 0],
    });
  }

  // Plug-sliding door animator wired to our unit-tested kinematics!
  const setDoorOpenings = (leftProgress: number, rightProgress: number) => {
    const leftKin = evaluatePlugSlidingDoor(leftProgress);
    const rightKin = evaluatePlugSlidingDoor(rightProgress);

    for (const d of doors) {
      const kin = d.side === 'left' ? leftKin : rightKin;
      const sideSign = d.side === 'right' ? 1 : -1;
      const leafHalfSpan = 0.345; // 1.38/4 + slight seam

      d.leftLeaf.position.z = d.baseZ + sideSign * kin.outwardOffsetM;
      d.rightLeaf.position.z = d.baseZ + sideSign * kin.outwardOffsetM;

      d.leftLeaf.position.x = d.baseX - leafHalfSpan - kin.leafSlideOffsetM;
      d.rightLeaf.position.x = d.baseX + leafHalfSpan + kin.leafSlideOffsetM;

      d.stepMesh.position.z = sideSign * (HALF_W - 0.14 + kin.stepExtensionM);
      d.warningLamp.material = kin.warningLampOn
        ? mats.trainDoorWarningAmber
        : mats.trainDoorWarningIdle;
    }
  };

  const setCutaway = (enabled: boolean) => {
    roofGroup.visible = !enabled;
  };

  const setSvnConesVisible = (visible: boolean) => {
    svnConesGroup.visible = visible;
  };

  const setHotspotsVisible = (visible: boolean) => {
    hotspotsGroup.visible = visible;
  };

  const setNightMode = (isNight: boolean) => {
    if (headlightBeams) {
      headlightBeams.visible = isNight;
    }
  };

  const setThrottleNotchVisual = (notch: number) => {
    if (cabLever) {
      // Negative notch (brake) tilts lever backward (+Z rot), positive (power) tilts forward (-Z rot)
      cabLever.rotation.z = -notch * 0.16;
    }
  };

  const setCabInteriorView = (inCab: boolean) => {
    for (const m of exteriorNoseMeshes) {
      m.visible = !inCab;
    }
    if (cabInteriorFrame) {
      cabInteriorFrame.visible = inCab;
    }
  };

  const setSeatedOccupancy = (ratio: number) => {
    const total = seatedPassengers.length;
    if (total === 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const activeCount = Math.round(total * clamped);
    // Deterministic scattered seating pattern so seats fill naturally instead of strictly front-to-back
    for (let i = 0; i < total; i++) {
      const scatterOrder = (i * 7 + carIndex * 3) % total;
      seatedPassengers[i].visible = scatterOrder < activeCount;
    }
  };

  const spinWheels = (distanceDeltaM: number) => {
    const angleDelta = distanceDeltaM / WHEEL_RADIUS;
    for (let i = 0; i < wheelMeshes.length; i++) {
      wheelMeshes[i].rotation.z -= angleDelta;
    }
  };

  // Initialize closed flush & baseline seated passenger occupancy
  setDoorOpenings(0, 0);
  setSeatedOccupancy(0.45);

  return {
    group,
    modelType,
    roofGroup,
    svnConesGroup,
    hotspotsGroup,
    hotspotMeshes,
    doors,
    wheelMeshes,
    pantographArm,
    cabLever,
    headlightBeams,
    setDoorOpenings,
    setCutaway,
    setSvnConesVisible,
    setHotspotsVisible,
    setNightMode,
    setThrottleNotchVisual,
    setCabInteriorView,
    setSeatedOccupancy,
    spinWheels,
  };
}
