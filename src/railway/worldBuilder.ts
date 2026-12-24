import * as THREE from 'three';
import { TRACK_SPEC } from './ep3dSpecs';
import type { RailwayMaterialLibrary } from './materials';
import {
  MAIN_TRACK_CONFIG,
  INNER_TRACK_CONFIG,
  getOvalTrackLength,
  sampleOvalTrack,
  type OvalTrackConfig,
} from './trackMath';

import {
  createInitialPassengerAgents,
  stepPassengerAgents,
  type PassengerAgentState,
  type StationId,
} from './passengerSystem';

export interface TrackSignalRig {
  sPosition: number;
  greenLamp: THREE.Mesh;
  redLamp: THREE.Mesh;
}

export interface PlatformPassengerRig {
  group: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  agent: PassengerAgentState;
}

export interface RailwayWorldRig {
  group: THREE.Group;
  signals: TrackSignalRig[];
  passengers: PlatformPassengerRig[];
  updateSignals: (heroTrainS: number, trackLength: number) => void;
  updatePassengers: (
    stationId: StationId | null,
    doorOpenProgress: number,
    dt: number,
  ) => void;
  triggerStationWave: (stationId: StationId) => void;
  updateCrossingAndWeather: (
    heroX: number,
    heroZ: number,
    passingX: number,
    passingZ: number,
    dt: number,
    elapsedSec: number,
    rainEnabled: boolean,
  ) => void;
  setNightLamps: (isNight: boolean) => void;
}

/**
 * Generates a continuous closed ribbon mesh following an oval track centerline
 * (used for crushed granite ballast embankment and brushed steel 1520 mm rails).
 */
function buildClosedTrackRibbon(
  cfg: OvalTrackConfig,
  lateralOffset: number,
  topY: number,
  bottomY: number,
  topHalfWidth: number,
  bottomHalfWidth: number,
  segments: number,
): THREE.BufferGeometry {
  const L = getOvalTrackLength(cfg);
  const ringVerts = 4; // 0: outer-bottom, 1: outer-top, 2: inner-top, 3: inner-bottom
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const s = frac * L;
    const pose = sampleOvalTrack(s, cfg);
    const cx = pose.x + pose.rx * lateralOffset;
    const cz = pose.z + pose.rz * lateralOffset;

    const pts: [number, number, number, number][] = [
      [cx + pose.rx * bottomHalfWidth, bottomY, cz + pose.rz * bottomHalfWidth, 0],
      [cx + pose.rx * topHalfWidth, topY, cz + pose.rz * topHalfWidth, 0.3],
      [cx - pose.rx * topHalfWidth, topY, cz - pose.rz * topHalfWidth, 0.7],
      [cx - pose.rx * bottomHalfWidth, bottomY, cz - pose.rz * bottomHalfWidth, 1],
    ];

    for (let k = 0; k < ringVerts; k++) {
      positions.push(pts[k][0], pts[k][1], pts[k][2]);
      uvs.push(frac * 1.0, pts[k][3]);
    }
  }

  for (let i = 0; i < segments; i++) {
    const base = i * ringVerts;
    const next = (i + 1) * ringVerts;
    // Outer slope (0-1), Top deck (1-2), Inner slope (2-3)
    for (let side = 0; side < 3; side++) {
      const a = base + side;
      const b = base + side + 1;
      const c = next + side + 1;
      const d = next + side;
      indices.push(a, d, c, a, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a thin overhead catenary wire loop following the track centerline.
 */
function buildOverheadWire(
  cfg: OvalTrackConfig,
  heightY: number,
  radius: number,
  segments: number,
): THREE.BufferGeometry {
  const L = getOvalTrackLength(cfg);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const p = sampleOvalTrack((i / segments) * L, cfg);
    pts.push(new THREE.Vector3(p.x, heightY, p.z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.25);
  return new THREE.TubeGeometry(curve, segments * 2, radius, 5, true);
}

/**
 * Builds the complete 1520 mm double-track electrified railway infrastructure,
 * natural rolling terrain, instanced sleepers/masts/trees, central park plaza,
 * block signals, and animated platform commuters.
 */
export function buildRailwayWorld(mats: RailwayMaterialLibrary): RailwayWorldRig {
  const group = new THREE.Group();
  const mainL = getOvalTrackLength(MAIN_TRACK_CONFIG);
  const innerL = getOvalTrackLength(INNER_TRACK_CONFIG);
  const halfGauge = TRACK_SPEC.gaugeM * 0.5; // 0.76 m -> 1.520 m exact gauge!

  // 1. Sculpted Natural Terrain with Distant Perimeter Foothills (No Floating Void Box!)
  const terrainGeo = new THREE.PlaneGeometry(540, 540, 48, 48);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    // Keep inner railway & station basin strictly flat at y = 0
    const dx = Math.max(0, Math.abs(vx) - 122);
    const dz = Math.max(0, Math.abs(vz) - 82);
    const distOut = Math.hypot(dx, dz);
    if (distOut > 2) {
      const hill =
        Math.min(26, Math.pow(distOut * 0.085, 1.48)) *
        (0.65 + 0.35 * Math.sin(vx * 0.032) * Math.cos(vz * 0.028));
      posAttr.setY(i, hill);
    }
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, mats.terrain);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Central Landscaped Park Plaza & Reflecting Pond Inside the Railway Oval
  const parkPlaza = new THREE.Mesh(
    new THREE.PlaneGeometry(118, 60),
    new THREE.MeshStandardMaterial({ color: 0x627c4d, roughness: 0.92 }),
  );
  parkPlaza.rotation.x = -Math.PI / 2;
  parkPlaza.position.y = 0.025;
  parkPlaza.receiveShadow = true;
  group.add(parkPlaza);

  // Cross-park stone promenade walkways
  const walkMat = new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness: 0.85 });
  const walkX = new THREE.Mesh(new THREE.BoxGeometry(108, 0.06, 4.4), walkMat);
  walkX.position.set(0, 0.05, 0);
  walkX.receiveShadow = true;
  group.add(walkX);

  const walkZ = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 54), walkMat);
  walkZ.position.set(0, 0.05, 0);
  walkZ.receiveShadow = true;
  group.add(walkZ);

  // Architectural Reflecting Pond in Center of Park
  const pondRim = new THREE.Mesh(
    new THREE.CylinderGeometry(11.6, 12.2, 0.45, 32),
    mats.travertineStone,
  );
  pondRim.position.set(0, 0.22, 0);
  group.add(pondRim);

  const pondWater = new THREE.Mesh(
    new THREE.CircleGeometry(10.8, 32),
    new THREE.MeshPhysicalMaterial({
      color: 0x2a6f8f,
      roughness: 0.12,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set(0, 0.46, 0);
  group.add(pondWater);

  // 3. Wide Double-Track Crushed Granite Ballast Bed
  const ballastTopY = TRACK_SPEC.ballastHeightM; // 0.34m
  const doubleTrackMidConfig: OvalTrackConfig = {
    straightLengthM: MAIN_TRACK_CONFIG.straightLengthM,
    curveRadiusM: MAIN_TRACK_CONFIG.curveRadiusM - TRACK_SPEC.doubleTrackCenterOffsetM * 0.5,
    railTopY: MAIN_TRACK_CONFIG.railTopY,
  };
  const ballastGeo = buildClosedTrackRibbon(
    doubleTrackMidConfig,
    0,
    ballastTopY,
    0.0,
    4.65,
    5.85,
    180,
  );
  const ballastMesh = new THREE.Mesh(ballastGeo, mats.ballast);
  ballastMesh.receiveShadow = true;
  group.add(ballastMesh);

  // 4. Broad-Gauge 1520 mm Twin Steel Rails for Both Track 1 (Main) and Track 2 (Passing)
  const railBottomY = ballastTopY + 0.06;
  const railTopY = MAIN_TRACK_CONFIG.railTopY; // 0.52m
  for (const cfg of [MAIN_TRACK_CONFIG, INNER_TRACK_CONFIG]) {
    for (const side of [-1, 1]) {
      const railGeo = buildClosedTrackRibbon(
        cfg,
        side * halfGauge,
        railTopY,
        railBottomY,
        0.048,
        0.072,
        180,
      );
      const railMesh = new THREE.Mesh(railGeo, mats.railSteel);
      railMesh.receiveShadow = true;
      group.add(railMesh);
    }
  }

  // 5. Instanced Concrete Sleepers across Both Tracks (Single Draw Call!)
  const mainSleeperCount = Math.floor(mainL / TRACK_SPEC.sleeperSpacingM);
  const innerSleeperCount = Math.floor(innerL / TRACK_SPEC.sleeperSpacingM);
  const totalSleepers = mainSleeperCount + innerSleeperCount;

  const sleeperGeo = new THREE.BoxGeometry(0.24, 0.14, 2.55);
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, mats.sleeperConcrete, totalSleepers);
  sleeperInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let sIdx = 0;

  const populateSleepers = (cfg: OvalTrackConfig, count: number, L: number) => {
    for (let i = 0; i < count; i++) {
      const p = sampleOvalTrack((i / count) * L, cfg);
      dummy.position.set(p.x, ballastTopY + 0.04, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sleeperInst.setMatrixAt(sIdx++, dummy.matrix);
    }
  };
  populateSleepers(MAIN_TRACK_CONFIG, mainSleeperCount, mainL);
  populateSleepers(INNER_TRACK_CONFIG, innerSleeperCount, innerL);
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  group.add(sleeperInst);

  // 6. 25 kV AC Overhead Catenary Masts, Cantilever Arms & Wires (Instanced!)
  const catContactY = TRACK_SPEC.catenaryContactHeightM; // 6.15m
  const catMessengerY = TRACK_SPEC.catenaryMessengerHeightM; // 7.25m

  for (const cfg of [MAIN_TRACK_CONFIG, INNER_TRACK_CONFIG]) {
    const contactMesh = new THREE.Mesh(
      buildOverheadWire(cfg, catContactY, 0.024, 140),
      mats.catenaryWire,
    );
    group.add(contactMesh);

    const messengerMesh = new THREE.Mesh(
      buildOverheadWire(cfg, catMessengerY, 0.018, 140),
      mats.catenaryWire,
    );
    group.add(messengerMesh);
  }

  // Place sleek center-median T-cantilever masts between Track 1 and Track 2 (zero station platform obstruction!)
  const mastCount = 34;
  const mastPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.9, 8);
  const mastArmGeo = new THREE.BoxGeometry(0.12, 0.14, 5.2);
  const mastPoleInst = new THREE.InstancedMesh(mastPoleGeo, mats.catenaryPole, mastCount);
  const mastArmInst = new THREE.InstancedMesh(mastArmGeo, mats.catenaryPole, mastCount);
  const midL = getOvalTrackLength(doubleTrackMidConfig);

  for (let i = 0; i < mastCount; i++) {
    const p = sampleOvalTrack((i / mastCount) * midL, doubleTrackMidConfig);
    dummy.position.set(p.x, 4.05, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mastPoleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, catMessengerY - 0.15, p.z);
    dummy.updateMatrix();
    mastArmInst.setMatrixAt(i, dummy.matrix);
  }
  mastPoleInst.instanceMatrix.needsUpdate = true;
  mastArmInst.instanceMatrix.needsUpdate = true;
  mastPoleInst.computeBoundingSphere();
  mastArmInst.computeBoundingSphere();
  group.add(mastPoleInst, mastArmInst);

  // 7. Dynamic Trackside Railway Block Signals (4 stations approaches & departures)
  const signalPositions = [58, 210, 325, 475];
  const signals: TrackSignalRig[] = [];
  const lampGeo = new THREE.SphereGeometry(0.11, 10, 10);

  for (const sPos of signalPositions) {
    const p = sampleOvalTrack(sPos, MAIN_TRACK_CONFIG);
    const sigGroup = new THREE.Group();
    // Place signal outside main track (+2.75m outward)
    sigGroup.position.set(p.x + p.rx * 2.75, 0.15, p.z + p.rz * 2.75);
    sigGroup.rotation.y = p.yaw;

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 4.6, 8),
      mats.stationSteelDark,
    );
    pole.position.y = 2.3;
    sigGroup.add(pole);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.05, 0.42),
      mats.trainGraphite,
    );
    head.position.set(0, 4.45, 0);
    sigGroup.add(head);

    const greenLamp = new THREE.Mesh(lampGeo, mats.trainDoorWarningIdle);
    greenLamp.position.set(-0.18, 4.68, 0);
    sigGroup.add(greenLamp);

    const redLamp = new THREE.Mesh(lampGeo, mats.trainTaillightEmissive);
    redLamp.position.set(-0.18, 4.24, 0);
    sigGroup.add(redLamp);

    group.add(sigGroup);
    signals.push({ sPosition: sPos, greenLamp, redLamp });
  }

  // 8. Instanced Natural Cypress & Shade Trees (Composite Trunk + Layered Crown with Scale & Color Variation!)
  const treeCoords: [number, number, number][] = [];
  // Central park groves
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const radX = 24 + (i % 3) * 14;
    const radZ = 15 + ((i + 1) % 3) * 5.2;
    const tx = Math.cos(angle) * radX;
    const tz = Math.sin(angle) * radZ;
    if (Math.hypot(tx, tz) > 15 && Math.abs(tx) > 4 && Math.abs(tz) > 4) {
      treeCoords.push([tx, 0, tz]);
    }
  }
  // Outer landscape boulevard & foothill groves (never colliding with stations or tracks)
  for (let i = 0; i < 95; i++) {
    const angle = (i / 95) * Math.PI * 2 + 0.13;
    const tier = i % 4;
    const rx = 122 + tier * 16 + ((i * 7) % 13);
    const rz = 78 + tier * 14 + ((i * 11) % 11);
    const tx = Math.cos(angle) * rx;
    const tz = Math.sin(angle) * rz;
    // Keep Central & Suburban station front approaches clear
    if (Math.abs(tx) < 38 && Math.abs(tz) < 76) continue;
    treeCoords.push([tx, 0, tz]);
  }

  const treeCount = treeCoords.length;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.4, 7);
  trunkGeo.translate(0, 1.2, 0);
  const crownLowerGeo = new THREE.ConeGeometry(1.95, 4.6, 8);
  crownLowerGeo.translate(0, 4.1, 0);
  const crownUpperGeo = new THREE.ConeGeometry(1.32, 3.6, 8);
  crownUpperGeo.translate(0, 6.2, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4330, roughness: 0.92 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownLowerInst = new THREE.InstancedMesh(crownLowerGeo, foliageMat, treeCount);
  const crownUpperInst = new THREE.InstancedMesh(crownUpperGeo, foliageMat, treeCount);
  crownLowerInst.castShadow = true;

  const foliagePalette = [
    new THREE.Color(0x3a6438),
    new THREE.Color(0x477341),
    new THREE.Color(0x2f5432),
    new THREE.Color(0x557d46),
  ];

  treeCoords.forEach(([tx, ty, tz], idx) => {
    const s = 0.84 + ((idx * 37) % 32) / 100; // ±15% natural scale variation
    const rot = (idx * 1.618) % (Math.PI * 2);
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(s, s * (0.95 + (idx % 3) * 0.1), s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    crownLowerInst.setMatrixAt(idx, dummy.matrix);
    crownUpperInst.setMatrixAt(idx, dummy.matrix);

    const col = foliagePalette[idx % foliagePalette.length];
    crownLowerInst.setColorAt(idx, col);
    crownUpperInst.setColorAt(idx, col.clone().offsetHSL(0, 0, 0.04));
  });

  trunkInst.instanceMatrix.needsUpdate = true;
  crownLowerInst.instanceMatrix.needsUpdate = true;
  crownUpperInst.instanceMatrix.needsUpdate = true;
  if (crownLowerInst.instanceColor) crownLowerInst.instanceColor.needsUpdate = true;
  if (crownUpperInst.instanceColor) crownUpperInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownLowerInst.computeBoundingSphere();
  crownUpperInst.computeBoundingSphere();
  group.add(trunkInst, crownLowerInst, crownUpperInst);

  // 9. Articulated Animated Commuter Avatars (Walking from Concourse -> Platform -> Open Plug-Sliding Doors!)
  const passengers: PlatformPassengerRig[] = [];
  const passengerAgents = createInitialPassengerAgents();
  const platY = MAIN_TRACK_CONFIG.railTopY + 1.15;

  // Shared geometries & clothing palette materials for low draw-call overhead
  const legGeo = new THREE.BoxGeometry(0.11, 0.72, 0.12);
  legGeo.translate(0, -0.36, 0);
  const shoeGeo = new THREE.BoxGeometry(0.12, 0.08, 0.19);
  shoeGeo.translate(0, -0.73, 0.03);
  const armGeo = new THREE.BoxGeometry(0.09, 0.56, 0.1);
  armGeo.translate(0, -0.26, 0);
  const torsoGeo = new THREE.BoxGeometry(0.36, 0.6, 0.21);
  const headGeo = new THREE.SphereGeometry(0.135, 10, 8);
  const hairGeo = new THREE.SphereGeometry(0.142, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const backpackGeo = new THREE.BoxGeometry(0.24, 0.34, 0.12);

  const coatPalette = [
    0x1e3a5f, // Deep commuter navy
    0x2a9d8f, // Tashkent teal jacket
    0x8c2f2f, // Warm burgundy coat
    0x3b4d6b, // Slate blue blazer
    0xc47d2b, // Ochre autumn jacket
    0x475569, // Charcoal overcoat
    0x3f6212, // Olive parka
    0xb45309, // Terracotta coat
  ];
  const coatMats = coatPalette.map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.76 }),
  );
  const pantsMats = [
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.88 }),
  ];
  const skinMats = [
    new THREE.MeshStandardMaterial({ color: 0xe6c2a2, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0xd8ae8a, roughness: 0.72 }),
  ];
  const hairMats = [
    new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.88 }),
  ];
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.82 });

  for (const agent of passengerAgents) {
    const pGroup = new THREE.Group();
    const coatMat = coatMats[agent.id % coatMats.length];
    const pantsMat = pantsMats[agent.id % pantsMats.length];
    const skinMat = skinMats[agent.id % skinMats.length];
    const hairMat = hairMats[agent.id % hairMats.length];

    // Hip-pivoted left & right articulated legs + shoes
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.095, 0.78, 0);
    const lLeg = new THREE.Mesh(legGeo, pantsMat);
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    leftLegPivot.add(lLeg, lShoe);
    pGroup.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.095, 0.78, 0);
    const rLeg = new THREE.Mesh(legGeo, pantsMat);
    const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rightLegPivot.add(rLeg, rShoe);
    pGroup.add(rightLegPivot);

    // Torso coat
    const torso = new THREE.Mesh(torsoGeo, coatMat);
    torso.position.y = 1.08;
    torso.castShadow = true;
    pGroup.add(torso);

    // Optional commuter backpack on ~50% of passengers
    if (agent.id % 2 === 0) {
      const pack = new THREE.Mesh(backpackGeo, bagMat);
      pack.position.set(0, 1.12, -0.15);
      pGroup.add(pack);
    }

    // Shoulder-pivoted articulated left & right arms
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.23, 1.34, 0);
    leftArmPivot.add(new THREE.Mesh(armGeo, coatMat));
    pGroup.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.23, 1.34, 0);
    rightArmPivot.add(new THREE.Mesh(armGeo, coatMat));
    pGroup.add(rightArmPivot);

    // Head & hair cap
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.54;
    pGroup.add(head);

    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.position.y = 1.55;
    pGroup.add(hair);

    // Subtle natural height variation across passengers (0.94x - 1.06x)
    const baseHeightScale = 0.94 + (agent.id % 5) * 0.03;
    pGroup.userData.baseHeightScale = baseHeightScale;
    pGroup.position.set(agent.x, platY, agent.z);
    pGroup.rotation.y = agent.yaw;
    pGroup.visible = agent.visible;
    group.add(pGroup);

    passengers.push({
      group: pGroup,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      agent,
    });
  }

  // 10. Architectural Pedestrian Arch Overpass Bridge (East Track Approach, x = +58, clearance > 8.6m!)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(58, 0, 41.7); // Spans cleanly across both Track 1 (z=44) and Track 2 (z=39.4)
  const bridgeSpanZ = 16.5;
  const bridgeDeckY = 8.65;

  const bridgeDeck = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.36, bridgeSpanZ),
    mats.travertineStone,
  );
  bridgeDeck.position.y = bridgeDeckY;
  bridgeDeck.castShadow = true;
  bridgeGroup.add(bridgeDeck);

  // Glass pedestrian balustrades along bridge sides
  for (const bx of [-1.75, 1.75]) {
    const railGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 1.25, bridgeSpanZ - 0.6),
      mats.stationGlass,
    );
    railGlass.position.set(bx, bridgeDeckY + 0.8, 0);
    bridgeGroup.add(railGlass);

    // Sweeping steel arch ribs over bridge deck
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bx, bridgeDeckY + 0.1, -bridgeSpanZ * 0.5),
      new THREE.Vector3(bx, bridgeDeckY + 3.4, 0),
      new THREE.Vector3(bx, bridgeDeckY + 0.1, bridgeSpanZ * 0.5),
    ]);
    const bArch = new THREE.Mesh(
      new THREE.TubeGeometry(bCurve, 18, 0.14, 7, false),
      mats.stationSteelDark,
    );
    bridgeGroup.add(bArch);
  }

  // Bridge support piers + stair access towers outside the tracks
  for (const bz of [-bridgeSpanZ * 0.5 - 0.6, bridgeSpanZ * 0.5 + 0.6]) {
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, bridgeDeckY + 0.2, 1.4),
      mats.travertineStone,
    );
    pier.position.set(0, (bridgeDeckY + 0.2) * 0.5, bz);
    pier.castShadow = true;
    bridgeGroup.add(pier);
  }
  group.add(bridgeGroup);

  // 11. Automated Level Road Crossing with Lowering Barriers (West Approach, x = -58)
  const crossingGroup = new THREE.Group();
  crossingGroup.position.set(-58, 0, 41.7);
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x2c323a, roughness: 0.88 });
  const roadStrip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.36, 36), asphaltMat);
  roadStrip.position.y = 0.18;
  roadStrip.receiveShadow = true;
  crossingGroup.add(roadStrip);

  // White dashed road lane markings
  const laneMarkMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  for (let m = -14; m <= 14; m += 4) {
    if (Math.abs(m) < 5.5) continue;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 1.8), laneMarkMat);
    dash.position.set(0, 0.37, m);
    crossingGroup.add(dash);
  }

  // Two Automated Crossing Barrier Arms + Red Warning Beacons
  const barrierArms: THREE.Group[] = [];
  const crossingLamps: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const postZ = side * 6.8;
    const postX = side * -3.9;
    const postBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.35, 0.42),
      mats.stationSteelDark,
    );
    postBase.position.set(postX, 0.68, postZ);
    crossingGroup.add(postBase);

    const warnPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8),
      mats.stationSteelDark,
    );
    warnPole.position.set(postX, 1.6, postZ);
    crossingGroup.add(warnPole);

    const warnLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      mats.trainTaillightEmissive,
    );
    warnLamp.position.set(postX, 2.95, postZ);
    crossingGroup.add(warnLamp);
    crossingLamps.push(warnLamp);

    const armPivot = new THREE.Group();
    armPivot.position.set(postX, 1.15, postZ);
    const armBeam = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.12, 0.1),
      mats.trainStripeRed,
    );
    armBeam.position.set(side * 3.4, 0, 0);
    armPivot.add(armBeam);
    // White reflective crossing stripes along arm
    for (let st = 0; st < 4; st++) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.13, 0.11),
        mats.trainBodyWhite,
      );
      band.position.set(side * (1.2 + st * 1.5), 0, 0);
      armPivot.add(band);
    }
    crossingGroup.add(armPivot);
    barrierArms.push(armPivot);
  }
  group.add(crossingGroup);

  // 12. Distant Tashkent-Inspired City Skyline + TV Tower Landmark (Instanced — 3 Draw Calls!)
  const towerCount = 46;
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  bldgGeo.translate(0, 0.5, 0);
  const skylineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.25,
  });
  const skylineInst = new THREE.InstancedMesh(bldgGeo, skylineMat, towerCount);
  const cityColors = [
    new THREE.Color(0x6b7c90),
    new THREE.Color(0x8a95a2),
    new THREE.Color(0x9b9284),
    new THREE.Color(0x556478),
  ];

  for (let i = 0; i < towerCount; i++) {
    const spread = (i / (towerCount - 1)) * 2 - 1; // -1 .. +1 along northern horizon
    const bx = spread * 210 + Math.sin(i * 3.7) * 12;
    const bz = -168 - (i % 3) * 18 - Math.cos(i * 2.1) * 10;
    const bw = 7 + (i % 4) * 3.5;
    const bd = 7 + ((i + 2) % 3) * 3.2;
    const bh = 16 + ((i * 19) % 38);
    dummy.position.set(bx, 2, bz);
    dummy.rotation.set(0, ((i % 4) - 1.5) * 0.12, 0);
    dummy.scale.set(bw, bh, bd);
    dummy.updateMatrix();
    skylineInst.setMatrixAt(i, dummy.matrix);
    skylineInst.setColorAt(i, cityColors[i % cityColors.length]);
  }
  skylineInst.instanceMatrix.needsUpdate = true;
  if (skylineInst.instanceColor) skylineInst.instanceColor.needsUpdate = true;
  skylineInst.computeBoundingSphere();
  group.add(skylineInst);

  // Iconic Tashkent TV Tower Silhouette on the Northeast Horizon
  const tvTower = new THREE.Group();
  tvTower.position.set(92, 4, -172);
  const tvShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 2.8, 72, 10),
    mats.trainBodyWhite,
  );
  tvShaft.position.y = 36;
  tvTower.add(tvShaft);
  const tvPod = new THREE.Mesh(
    new THREE.CylinderGeometry(4.8, 3.6, 8, 12),
    mats.stationSteelDark,
  );
  tvPod.position.y = 42;
  tvTower.add(tvPod);
  const tvSpire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.9, 26, 8),
    mats.trainStripeRed,
  );
  tvSpire.position.y = 84;
  tvTower.add(tvSpire);
  group.add(tvTower);

  // 13. Glowing Night Station & Plaza Lamp Posts (Instanced!)
  const lampCoords: [number, number][] = [
    [-42, 49.5], [-26, 49.5], [26, 49.5], [42, 49.5],
    [-38, -49.2], [-18, -49.2], [18, -49.2], [38, -49.2],
    [-18, 16], [18, 16], [-18, -16], [18, -16],
  ];
  const lampPostGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8);
  lampPostGeo.translate(0, 2.6, 0);
  const lampGlobeGeo = new THREE.SphereGeometry(0.28, 10, 8);
  const lampGlobeMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    emissive: 0xffd27a,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });

  const lampPostInst = new THREE.InstancedMesh(lampPostGeo, mats.stationSteelDark, lampCoords.length);
  const lampGlobeInst = new THREE.InstancedMesh(lampGlobeGeo, lampGlobeMat, lampCoords.length);
  lampCoords.forEach(([lx, lz], idx) => {
    const baseY = Math.abs(lz) > 40 ? MAIN_TRACK_CONFIG.railTopY + 1.12 : 0;
    dummy.position.set(lx, baseY, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPostInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, baseY + 5.3, lz);
    dummy.updateMatrix();
    lampGlobeInst.setMatrixAt(idx, dummy.matrix);
  });
  lampPostInst.instanceMatrix.needsUpdate = true;
  lampGlobeInst.instanceMatrix.needsUpdate = true;
  lampPostInst.computeBoundingSphere();
  lampGlobeInst.computeBoundingSphere();
  group.add(lampPostInst, lampGlobeInst);

  // 14. Lightweight Dynamic Rain Particle System (Single Draw Call, Zero GC!)
  const rainCount = 850;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 190;
    rainPositions[i * 3 + 1] = Math.random() * 48;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 150;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xcbe3ff,
    size: 0.28,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  rainPoints.frustumCulled = false;
  group.add(rainPoints);

  // Dynamic signal update: turns Red when hero train recently passed a block
  const updateSignals = (heroTrainS: number, trackLength: number) => {
    for (const sig of signals) {
      let ahead = (heroTrainS - sig.sPosition) % trackLength;
      if (ahead < 0) ahead += trackLength;
      const occupied = ahead > 0 && ahead < 105;
      sig.redLamp.visible = occupied;
      sig.greenLamp.visible = !occupied;
    }
  };

  // Smooth articulated commuter walk onto platforms and boarding/alighting through open doors
  const updatePassengers = (
    stationId: StationId | null,
    doorOpenProgress: number,
    dt: number,
  ) => {
    stepPassengerAgents(passengerAgents, stationId, doorOpenProgress, dt);
    for (let i = 0; i < passengers.length; i++) {
      const rig = passengers[i];
      const a = rig.agent;
      rig.group.visible = a.visible;
      if (!a.visible) continue;

      rig.group.position.set(a.x, platY + a.bobY, a.z);
      rig.group.rotation.y = a.yaw;
      const baseH = (rig.group.userData.baseHeightScale as number) || 1;
      const s = a.scale;
      rig.group.scale.set(s, s * baseH, s);

      rig.leftLegPivot.rotation.x = a.leftLegRotX;
      rig.rightLegPivot.rotation.x = a.rightLegRotX;
      rig.leftArmPivot.rotation.x = a.leftArmRotX;
      rig.rightArmPivot.rotation.x = a.rightArmRotX;
    }
  };

  // Resets a fresh wave of boarding & alighting commuters at a station when jumping to platform view
  const triggerStationWave = (stationId: StationId) => {
    for (const a of passengerAgents) {
      if (a.stationId !== stationId) continue;
      if (a.role === 'boarding') {
        const startMidWalk = a.queueOrder >= 1;
        a.phase = startMidWalk ? 'entering-platform' : 'waiting';
        a.x = startMidWalk ? a.concourseX + (a.queueX - a.concourseX) * 0.55 : a.queueX;
        a.z = startMidWalk ? a.concourseZ + (a.queueZ - a.concourseZ) * 0.55 : a.queueZ;
        a.delayTimer = a.queueOrder * 0.45 + (a.doorIndex % 3) * 0.14;
        a.visible = true;
        a.scale = 1;
      } else {
        a.phase = 'inside-train';
        a.x = a.doorX;
        a.z = a.vestibuleZ;
        a.delayTimer = 0.2 + a.queueOrder * 0.5 + (a.doorIndex % 2) * 0.18;
        a.visible = false;
        a.scale = 0.01;
      }
    }
  };

  let barrierClosedFraction = 0;
  const updateCrossingAndWeather = (
    heroX: number,
    heroZ: number,
    passingX: number,
    passingZ: number,
    dt: number,
    elapsedSec: number,
    rainEnabled: boolean,
  ) => {
    // Lower crossing barriers whenever either EP3D consist is near x = -58, z = +41.7
    const dHero = Math.hypot(heroX - -58, heroZ - 41.7);
    const dPass = Math.hypot(passingX - -58, passingZ - 41.7);
    const trainNear = dHero < 68 || dPass < 64;
    const target = trainNear ? 1 : 0;
    barrierClosedFraction = THREE.MathUtils.damp(barrierClosedFraction, target, 4.5, dt);

    // 0 = raised (1.35 rad), 1 = lowered horizontal (0 rad)
    const raiseAngle = (1 - barrierClosedFraction) * 1.32;
    barrierArms[0].rotation.z = -raiseAngle;
    barrierArms[1].rotation.z = raiseAngle;

    const blink = trainNear && Math.floor(elapsedSec * 3.5) % 2 === 0;
    crossingLamps.forEach((lamp) => {
      lamp.visible = trainNear ? blink : false;
    });

    // Update rain streaks in-place when Rain weather is active
    rainPoints.visible = rainEnabled;
    if (rainEnabled) {
      const attr = rainGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const fall = 32 * dt;
      for (let i = 0; i < rainCount; i++) {
        let y = arr[i * 3 + 1] - fall;
        if (y < 0.2) y = 46 + (i % 5);
        arr[i * 3 + 1] = y;
      }
      attr.needsUpdate = true;
    }
  };

  const setNightLamps = (isNight: boolean) => {
    lampGlobeMat.emissiveIntensity = isNight ? 2.8 : 0.35;
  };

  return {
    group,
    signals,
    passengers,
    updateSignals,
    updatePassengers,
    triggerStationWave,
    updateCrossingAndWeather,
    setNightLamps,
  };
}
