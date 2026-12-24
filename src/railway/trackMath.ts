import { CAR_SPECS, TRACK_SPEC, type CarModelType } from './ep3dSpecs';

export interface TrackPose {
  x: number;
  y: number;
  z: number;
  /** Unit forward tangent (direction of increasing arc length s) */
  tx: number;
  tz: number;
  /** Unit outward normal (points to the right of forward direction) */
  rx: number;
  rz: number;
  /** Yaw rotation around +Y so local +X faces tangent (tx, tz) */
  yaw: number;
  /** Signed curvature (0 on straights, 1/R on curves) */
  curvature: number;
}

export interface OvalTrackConfig {
  straightLengthM: number;
  curveRadiusM: number;
  railTopY: number;
}

export const MAIN_TRACK_CONFIG: OvalTrackConfig = {
  straightLengthM: 128,
  curveRadiusM: 44,
  railTopY: TRACK_SPEC.ballastHeightM + TRACK_SPEC.railHeadHeightM, // 0.52m above ground
};

export const INNER_TRACK_CONFIG: OvalTrackConfig = {
  straightLengthM: 128,
  curveRadiusM: 44 - TRACK_SPEC.doubleTrackCenterOffsetM, // 39.4m exact parallel double track
  railTopY: TRACK_SPEC.ballastHeightM + TRACK_SPEC.railHeadHeightM,
};

export function getOvalTrackLength(cfg: OvalTrackConfig): number {
  return 2 * cfg.straightLengthM + 2 * Math.PI * cfg.curveRadiusM;
}

export function wrapDistance(s: number, totalLength: number): number {
  const m = s % totalLength;
  return m < 0 ? m + totalLength : m;
}

/**
 * Evaluates exact position, tangent, outward right-normal, and yaw along an analytical
 * straight-and-semicircle oval loop.
 *
 * s = 0 is at the exact center of the South Straight (x = 0, z = +R), heading +X (East).
 * Right-hand side of the train at s = 0 is +Z (Central Station platform side).
 * s = L/2 is at the exact center of the North Straight (x = 0, z = -R), heading -X (West).
 * Right-hand side of the train at s = L/2 is -Z (Suburban Terminal platform side).
 */
export function sampleOvalTrack(sRaw: number, cfg: OvalTrackConfig): TrackPose {
  const L = getOvalTrackLength(cfg);
  const s = wrapDistance(sRaw, L);
  const halfStraight = cfg.straightLengthM * 0.5;
  const R = cfg.curveRadiusM;
  const semiArc = Math.PI * R;

  // Segment 1: South Straight second half [0, halfStraight] -> x: 0 -> +halfStraight, z = +R, dir (+1, 0)
  if (s <= halfStraight) {
    return {
      x: s,
      y: cfg.railTopY,
      z: R,
      tx: 1,
      tz: 0,
      rx: 0,
      rz: 1,
      yaw: 0,
      curvature: 0,
    };
  }

  // Segment 2: East Semicircle [halfStraight, halfStraight + semiArc]
  // Center at (+halfStraight, 0). Angle theta goes from +PI/2 (south) to -PI/2 (north) via 0 (east)
  const s2 = s - halfStraight;
  if (s2 <= semiArc) {
    const angle = Math.PI * 0.5 - s2 / R;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const x = halfStraight + R * cosA;
    const z = R * sinA;
    // Derivative w.r.t. s: d(angle)/ds = -1/R
    const tx = sinA;
    const tz = -cosA;
    // Right normal = (-tz, tx) = (cosA, sinA) -> points outward from oval center
    const rx = cosA;
    const rz = sinA;
    return {
      x,
      y: cfg.railTopY,
      z,
      tx,
      tz,
      rx,
      rz,
      yaw: Math.atan2(-tz, tx),
      curvature: 1 / R,
    };
  }

  // Segment 3: North Straight [halfStraight + semiArc, halfStraight + semiArc + straightLengthM]
  // x: +halfStraight -> -halfStraight, z = -R, dir (-1, 0)
  const s3 = s2 - semiArc;
  if (s3 <= cfg.straightLengthM) {
    return {
      x: halfStraight - s3,
      y: cfg.railTopY,
      z: -R,
      tx: -1,
      tz: 0,
      rx: 0,
      rz: -1,
      yaw: Math.PI,
      curvature: 0,
    };
  }

  // Segment 4: West Semicircle
  // Center at (-halfStraight, 0). Angle goes from -PI/2 (north) to -3*PI/2 (south) via -PI (west)
  const s4 = s3 - cfg.straightLengthM;
  if (s4 <= semiArc) {
    const angle = -Math.PI * 0.5 - s4 / R;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const x = -halfStraight + R * cosA;
    const z = R * sinA;
    const tx = sinA;
    const tz = -cosA;
    const rx = cosA;
    const rz = sinA;
    return {
      x,
      y: cfg.railTopY,
      z,
      tx,
      tz,
      rx,
      rz,
      yaw: Math.atan2(-tz, tx),
      curvature: 1 / R,
    };
  }

  // Segment 5: South Straight first half -> x: -halfStraight -> 0, z = +R, dir (+1, 0)
  const s5 = s4 - semiArc;
  return {
    x: -halfStraight + s5,
    y: cfg.railTopY,
    z: R,
    tx: 1,
    tz: 0,
    rx: 0,
    rz: 1,
    yaw: 0,
    curvature: 0,
  };
}

export interface CarPlacement {
  carIndex: number;
  modelType: CarModelType;
  carNumber: string;
  reversed: boolean;
  centerS: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  frontBogiePose: TrackPose;
  rearBogiePose: TrackPose;
}

/**
 * Computes longitudinal center offsets (in meters relative to the consist midpoint)
 * for any ordered list of EP3D cars, guaranteeing exact factory lengths and coupler gaps.
 */
export function computeConsistOffsets(
  order: CarModelType[] = TRACK_SPEC.consistOrder,
  couplerGapM: number = TRACK_SPEC.couplerGapM,
): { totalLengthM: number; offsetsFromCenterM: number[] } {
  const lengths = order.map((type) => CAR_SPECS[type].lengthM);
  const totalLengthM =
    lengths.reduce((acc, len) => acc + len, 0) + Math.max(0, order.length - 1) * couplerGapM;

  // Front car (index 0) sits at positive offset along travel direction
  let cursor = totalLengthM * 0.5;
  const offsetsFromCenterM: number[] = [];
  for (let i = 0; i < lengths.length; i++) {
    const center = cursor - lengths[i] * 0.5;
    offsetsFromCenterM.push(center);
    cursor -= lengths[i] + couplerGapM;
  }

  return { totalLengthM, offsetsFromCenterM };
}

/**
 * Evaluates realistic two-bogie chord kinematics for every car in the consist along the oval track.
 */
export function computeConsistPlacements(
  consistCenterS: number,
  cfg: OvalTrackConfig,
  direction: 1 | -1 = 1,
  order: CarModelType[] = TRACK_SPEC.consistOrder,
  numbers: string[] = TRACK_SPEC.consistNumbers,
): CarPlacement[] {
  const { offsetsFromCenterM } = computeConsistOffsets(order);
  const halfBogieSpan = 7.5; // 15.0m EP3D bogie pivot spacing

  return order.map((modelType, idx) => {
    const centerS = consistCenterS + offsetsFromCenterM[idx] * direction;
    const frontBogiePose = sampleOvalTrack(centerS + halfBogieSpan * direction, cfg);
    const rearBogiePose = sampleOvalTrack(centerS - halfBogieSpan * direction, cfg);

    // Car body bridges the two bogie pivots cleanly
    const x = (frontBogiePose.x + rearBogiePose.x) * 0.5;
    const z = (frontBogiePose.z + rearBogiePose.z) * 0.5;
    const dx = frontBogiePose.x - rearBogiePose.x;
    const dz = frontBogiePose.z - rearBogiePose.z;
    const baseYaw = Math.atan2(-dz, dx);

    const reversed = idx === order.length - 1 && modelType === 'head';
    const yaw = reversed ? baseYaw + Math.PI : baseYaw;

    return {
      carIndex: idx,
      modelType,
      carNumber: numbers[idx] ?? `0137-0${idx + 1}`,
      reversed,
      centerS,
      x,
      y: cfg.railTopY,
      z,
      yaw,
      frontBogiePose,
      rearBogiePose,
    };
  });
}

/**
 * Returns shortest signed distance along the closed loop from `fromS` to `targetS` in [-L/2, L/2].
 */
export function signedLoopDelta(fromS: number, targetS: number, totalLength: number): number {
  const a = wrapDistance(fromS, totalLength);
  const b = wrapDistance(targetS, totalLength);
  let delta = b - a;
  if (delta > totalLength * 0.5) delta -= totalLength;
  if (delta < -totalLength * 0.5) delta += totalLength;
  return delta;
}
