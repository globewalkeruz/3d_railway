import { CAR_SPECS, type CarModelType } from './ep3dSpecs';

/**
 * 8-notch EP3D Master Controller:
 * -3 = Emergency Brake
 * -2 = Heavy Service Brake
 * -1 = Light Service Brake
 *  0 = Coast / Neutral
 * +1..+4 = Traction Power Notches 1 to 4
 */
export type ThrottleNotch = -3 | -2 | -1 | 0 | 1 | 2 | 3 | 4;

export interface CabDriveResult {
  nextSpeedMs: number;
  accelerationMs2: number;
  interlockBlocked: boolean;
  notchLabel: string;
}

export const MAX_EP3D_SPEED_MS = 120 / 3.6; // 120 km/h design maximum (EP3D spec)

export function getNotchLabel(notch: ThrottleNotch): string {
  switch (notch) {
    case -3:
      return 'EMERG';
    case -2:
      return 'BRK 2';
    case -1:
      return 'BRK 1';
    case 0:
      return 'COAST';
    case 1:
      return 'PWR 1';
    case 2:
      return 'PWR 2';
    case 3:
      return 'PWR 3';
    case 4:
      return 'PWR 4';
  }
}

/**
 * Steps realistic EP3D longitudinal traction and pneumatic/regenerative braking physics.
 * Enforces mandatory safety door-interlock: traction power is cut to zero whenever any
 * exterior plug-sliding door (НПСД1–НПСД4) is not fully closed.
 */
export function stepManualCabPhysics(
  currentSpeedMs: number,
  notch: ThrottleNotch,
  doorsClosed: boolean,
  dt: number,
): CabDriveResult {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  const interlockBlocked = notch > 0 && !doorsClosed;

  let accel = 0;
  if (interlockBlocked) {
    // Safety interlock prevents traction and gently holds train if rolling
    accel = currentSpeedMs > 0 ? -0.95 : 0;
  } else if (notch > 0) {
    // Realistic EP3D AC EMU traction curve (strong low-speed torque tapering at high speed)
    const speedRatio = Math.min(1, currentSpeedMs / MAX_EP3D_SPEED_MS);
    const maxAccel = 0.88 * (1 - 0.35 * speedRatio);
    accel = maxAccel * (notch / 4);
  } else if (notch < 0) {
    const brakeRate = notch === -3 ? -2.1 : notch === -2 ? -1.25 : -0.65;
    accel = currentSpeedMs > 0 ? brakeRate : 0;
  } else {
    // Coasting: rolling + aerodynamic drag
    accel = currentSpeedMs > 0 ? -(0.06 + 0.00045 * currentSpeedMs * currentSpeedMs) : 0;
  }

  let nextSpeedMs = currentSpeedMs + accel * safeDt;
  if (nextSpeedMs < 0.02 && notch <= 0) nextSpeedMs = 0;
  if (nextSpeedMs > MAX_EP3D_SPEED_MS) nextSpeedMs = MAX_EP3D_SPEED_MS;

  return {
    nextSpeedMs,
    accelerationMs2: accel,
    interlockBlocked,
    notchLabel: getNotchLabel(notch),
  };
}

export interface AisleWalkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  eyeY: number;
}

/**
 * Returns safe interior walkable passenger aisle coordinates (in local car space)
 * matching Drawings 1.3.1 / 1.3.1а / 1.3.1б so the camera glides cleanly between
 * Vestibule 2 (Шкаф СВН), the 3+3 seating corridor, and Vestibule 1 / Cab bulkhead.
 */
export function getCarAisleBounds(carType: CarModelType): AisleWalkBounds {
  const halfL = CAR_SPECS[carType].lengthM * 0.5;
  return {
    minX: -halfL + 1.35, // Vestibule 2 right in front of Шкаф СВН
    maxX: carType === 'head' ? halfL - 3.6 : halfL - 1.35, // Up to cab doorway or Vestibule 1
    minZ: -0.44, // Safe central aisle width between 3+3 commuter seats
    maxZ: 0.44,
    eyeY: 2.74, // FLOOR_Y (1.15) + 1.59m human eye height
  };
}

export function clampAislePosition(
  x: number,
  z: number,
  carType: CarModelType,
): { x: number; z: number } {
  const b = getCarAisleBounds(carType);
  return {
    x: Math.max(b.minX, Math.min(b.maxX, x)),
    z: Math.max(b.minZ, Math.min(b.maxZ, z)),
  };
}

export interface PerDoorCount {
  doorCode: 'НПСД1' | 'НПСД2' | 'НПСД3' | 'НПСД4';
  vestibule: 1 | 2;
  side: 'right' | 'left';
  cameraCode: string;
  boarded: number;
  alighted: number;
}

/**
 * Splits a station stop's boarding/alighting totals realistically across the
 * active exterior doors (НПСД1 & НПСД4 on platform side, or НПСД2 & НПСД3 on left)
 * for the live ДС-1 SVN monitor breakdown.
 */
export function distributePerDoorCounts(
  totalBoarded: number,
  totalAlighted: number,
  activeSide: 'right' | 'left' | 'both',
): PerDoorCount[] {
  const v1Share = 0.54;
  const v2Share = 0.46;

  const rightActive = activeSide === 'right' || activeSide === 'both';
  const leftActive = activeSide === 'left' || activeSide === 'both';
  const sideDiv = activeSide === 'both' ? 2 : 1;

  const b1 = rightActive ? Math.round((totalBoarded * v1Share) / sideDiv) : 0;
  const a1 = rightActive ? Math.round((totalAlighted * v1Share) / sideDiv) : 0;
  const b4 = rightActive ? Math.max(0, Math.round(totalBoarded / sideDiv) - b1) : 0;
  const a4 = rightActive ? Math.max(0, Math.round(totalAlighted / sideDiv) - a1) : 0;

  const b2 = leftActive ? Math.round((totalBoarded * v2Share) / sideDiv) : 0;
  const a2 = leftActive ? Math.round((totalAlighted * v2Share) / sideDiv) : 0;
  const b3 = leftActive ? Math.max(0, Math.round(totalBoarded / sideDiv) - b2) : 0;
  const a3 = leftActive ? Math.max(0, Math.round(totalAlighted / sideDiv) - a2) : 0;

  return [
    { doorCode: 'НПСД1', vestibule: 1, side: 'right', cameraCode: 'ТТСК.465000.082', boarded: b1, alighted: a1 },
    { doorCode: 'НПСД2', vestibule: 1, side: 'left', cameraCode: 'ТТСК.465000.082', boarded: b2, alighted: a2 },
    { doorCode: 'НПСД3', vestibule: 2, side: 'left', cameraCode: 'ТТСК.465000.082', boarded: b3, alighted: a3 },
    { doorCode: 'НПСД4', vestibule: 2, side: 'right', cameraCode: 'ТТСК.465000.082', boarded: b4, alighted: a4 },
  ];
}
