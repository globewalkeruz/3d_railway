import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';

export interface RailwayMaterialLibrary {
  // Train exterior & livery (EP3D Pearl White + Crimson Red + Graphite + Brushed Steel)
  trainBodyWhite: THREE.MeshPhysicalMaterial;
  trainStripeRed: THREE.MeshPhysicalMaterial;
  trainRoofGrey: THREE.MeshStandardMaterial;
  trainGraphite: THREE.MeshStandardMaterial;
  trainUnderframe: THREE.MeshStandardMaterial;
  trainSteelBrushed: THREE.MeshStandardMaterial;
  trainGlass: THREE.MeshPhysicalMaterial;
  trainGlassInterior: THREE.MeshStandardMaterial;
  trainHeadlightEmissive: THREE.MeshStandardMaterial;
  trainTaillightEmissive: THREE.MeshStandardMaterial;
  trainDoorWarningAmber: THREE.MeshStandardMaterial;
  trainDoorWarningIdle: THREE.MeshStandardMaterial;
  trainLedSign: THREE.MeshStandardMaterial;
  // Train interior & SVN hardware
  cabinFloor: THREE.MeshStandardMaterial;
  cabinWall: THREE.MeshStandardMaterial;
  seatFabricBlue: THREE.MeshStandardMaterial;
  seatFrameDark: THREE.MeshStandardMaterial;
  handrailYellow: THREE.MeshStandardMaterial;
  svnCabinetBody: THREE.MeshStandardMaterial;
  svnCabinetFace: THREE.MeshStandardMaterial;
  svnCameraCone: THREE.MeshBasicMaterial;
  ds1MonitorMat: THREE.MeshStandardMaterial;
  pantographRed: THREE.MeshStandardMaterial;
  insulatorCeramic: THREE.MeshStandardMaterial;
  // Track & catenary
  railSteel: THREE.MeshStandardMaterial;
  sleeperConcrete: THREE.MeshStandardMaterial;
  ballast: THREE.MeshStandardMaterial;
  catenaryPole: THREE.MeshStandardMaterial;
  catenaryWire: THREE.MeshStandardMaterial;
  // Stations & architecture
  travertineStone: THREE.MeshStandardMaterial;
  stationSteelDark: THREE.MeshStandardMaterial;
  stationGlass: THREE.MeshPhysicalMaterial;
  cedarWood: THREE.MeshStandardMaterial;
  platformDeck: THREE.MeshStandardMaterial;
  concourseFloor: THREE.MeshStandardMaterial;
  tactileYellow: THREE.MeshStandardMaterial;
  stationLightStrip: THREE.MeshStandardMaterial;
  centralSign: THREE.MeshStandardMaterial;
  suburbanSign: THREE.MeshStandardMaterial;
  timetableBoard: THREE.MeshStandardMaterial;
  suburbanRouteBoard: THREE.MeshStandardMaterial;
  // Environment
  terrain: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createMaterialLibrary(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
): RailwayMaterialLibrary {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const trainBodyWhite = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xeef2f6,
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
    }),
  );

  const trainStripeRed = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xc81d25,
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.7,
      clearcoatRoughness: 0.2,
    }),
  );

  const trainRoofGrey = reg(
    new THREE.MeshStandardMaterial({
      color: 0x8d96a0,
      roughness: 0.56,
      metalness: 0.28,
    }),
  );

  const trainGraphite = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.68,
      metalness: 0.22,
    }),
  );

  const trainUnderframe = reg(
    new THREE.MeshStandardMaterial({
      color: 0x252b33,
      roughness: 0.78,
      metalness: 0.42,
    }),
  );

  const trainSteelBrushed = reg(
    new THREE.MeshStandardMaterial({
      color: 0xd0d7df,
      roughness: 0.25,
      metalness: 0.88,
    }),
  );

  const trainGlass = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e3448,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: isSoftwareGl ? 0.36 : 0.42,
      depthWrite: false,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );

  const trainGlassInterior = reg(
    new THREE.MeshStandardMaterial({
      color: 0xa5c4d8,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );

  const trainHeadlightEmissive = reg(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffe4a0,
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.1,
    }),
  );

  const trainTaillightEmissive = reg(
    new THREE.MeshStandardMaterial({
      color: 0xff2a2a,
      emissive: 0xdc2626,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const trainDoorWarningAmber = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    }),
  );

  const trainDoorWarningIdle = reg(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    }),
  );

  const trainLedSign = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.trainLedSignMap,
      emissive: 0xffffff,
      emissiveMap: textures.trainLedSignMap,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    }),
  );

  const cabinFloor = reg(
    new THREE.MeshStandardMaterial({
      color: 0x5c646d,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );

  const cabinWall = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe6e4dc,
      roughness: 0.62,
      metalness: 0.05,
    }),
  );

  const seatFabricBlue = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1f4b7a,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  const seatFrameDark = reg(
    new THREE.MeshStandardMaterial({
      color: 0x2e3640,
      roughness: 0.55,
      metalness: 0.45,
    }),
  );

  const handrailYellow = reg(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.35,
      metalness: 0.45,
    }),
  );

  const svnCabinetBody = reg(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.52,
      metalness: 0.48,
    }),
  );

  const svnCabinetFace = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.svnCabinetFaceMap,
      emissive: 0x1e293b,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.3,
    }),
  );

  const svnCameraCone = reg(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const ds1MonitorMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ds1MonitorMap,
      emissive: 0xffffff,
      emissiveMap: textures.ds1MonitorMap,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    }),
  );

  const pantographRed = reg(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.36,
      metalness: 0.65,
    }),
  );

  const insulatorCeramic = reg(
    new THREE.MeshStandardMaterial({
      color: 0x6b3f2b,
      roughness: 0.22,
      metalness: 0.12,
    }),
  );

  const railSteel = reg(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b0,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );

  const sleeperConcrete = reg(
    new THREE.MeshStandardMaterial({
      color: 0x8b8a84,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );

  const ballast = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ballastMap,
      bumpMap: textures.ballastBump,
      bumpScale: 0.05,
      roughness: 0.95,
      metalness: 0.02,
    }),
  );

  const catenaryPole = reg(
    new THREE.MeshStandardMaterial({
      color: 0x76828e,
      roughness: 0.55,
      metalness: 0.65,
    }),
  );

  const catenaryWire = reg(
    new THREE.MeshStandardMaterial({
      color: 0x262c34,
      roughness: 0.4,
      metalness: 0.78,
    }),
  );

  const travertineStone = reg(
    new THREE.MeshStandardMaterial({
      color: 0xcabca6,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );

  const stationSteelDark = reg(
    new THREE.MeshStandardMaterial({
      color: 0x28323e,
      roughness: 0.42,
      metalness: 0.72,
    }),
  );

  const stationGlass = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xcbe4f5,
      roughness: 0.1,
      metalness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.28 : 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const cedarWood = reg(
    new THREE.MeshStandardMaterial({
      color: 0xa1693b,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );

  const platformDeck = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.platformDeckMap,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );

  const concourseFloor = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.concourseFloorMap,
      roughness: 0.34,
      metalness: 0.08,
    }),
  );

  const tactileYellow = reg(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );

  const stationLightStrip = reg(
    new THREE.MeshStandardMaterial({
      color: 0xfff9eb,
      emissive: 0xfff2cc,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );

  const centralSign = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.centralSignMap,
      emissive: 0xffffff,
      emissiveMap: textures.centralSignMap,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    }),
  );

  const suburbanSign = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.suburbanSignMap,
      emissive: 0xffffff,
      emissiveMap: textures.suburbanSignMap,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    }),
  );

  const timetableBoard = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.timetableBoardMap,
      emissive: 0xffffff,
      emissiveMap: textures.timetableBoardMap,
      emissiveIntensity: 0.78,
      roughness: 0.2,
    }),
  );

  const suburbanRouteBoard = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.suburbanRouteBoardMap,
      emissive: 0xffffff,
      emissiveMap: textures.suburbanRouteBoardMap,
      emissiveIntensity: 0.72,
      roughness: 0.25,
    }),
  );

  const terrain = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.terrainMap,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  const contactShadow = reg(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );

  return {
    trainBodyWhite,
    trainStripeRed,
    trainRoofGrey,
    trainGraphite,
    trainUnderframe,
    trainSteelBrushed,
    trainGlass,
    trainGlassInterior,
    trainHeadlightEmissive,
    trainTaillightEmissive,
    trainDoorWarningAmber,
    trainDoorWarningIdle,
    trainLedSign,
    cabinFloor,
    cabinWall,
    seatFabricBlue,
    seatFrameDark,
    handrailYellow,
    svnCabinetBody,
    svnCabinetFace,
    svnCameraCone,
    ds1MonitorMat,
    pantographRed,
    insulatorCeramic,
    railSteel,
    sleeperConcrete,
    ballast,
    catenaryPole,
    catenaryWire,
    travertineStone,
    stationSteelDark,
    stationGlass,
    cedarWood,
    platformDeck,
    concourseFloor,
    tactileYellow,
    stationLightStrip,
    centralSign,
    suburbanSign,
    timetableBoard,
    suburbanRouteBoard,
    terrain,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
