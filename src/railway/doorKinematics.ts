export interface PlugSlidingDoorTransform {
  /** Outward perpendicular translation from flush car body skin (meters, 0..0.14) */
  outwardOffsetM: number;
  /** Longitudinal slide offset per door leaf (meters, 0..0.62) */
  leafSlideOffsetM: number;
  /** Retractable boarding step extension (meters, 0..0.18) */
  stepExtensionM: number;
  /** Door phase label for telemetry & indicator lamps */
  phase: 'closed' | 'plugging-out' | 'sliding' | 'open';
  /** Whether the warning lamp above the doorway should illuminate */
  warningLampOn: boolean;
}

export interface DoorSystemState {
  leftTarget: number; // 0 = closed, 1 = open (НПСД2, НПСД3)
  rightTarget: number; // 0 = closed, 1 = open (НПСД1, НПСД4)
  leftProgress: number; // 0..1 animated value
  rightProgress: number; // 0..1 animated value
}

export type TrainOperationalState =
  | 'cruising'
  | 'braking'
  | 'doors-opening'
  | 'boarding'
  | 'doors-closing'
  | 'departing'
  | 'manual-hold';

export interface StationBoardingTelemetry {
  currentStationId: 'central' | 'suburban' | null;
  nextStationId: 'central' | 'suburban';
  distanceToNextStationM: number;
  onboardPassengers: number;
  lastBoarded: number;
  lastAlighted: number;
  totalSvnCountedToday: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes exact 2-phase EP3D plug-sliding door kinematics (прислонно-сдвижные двери НПСД1–НПСД4).
 *
 * Phase 1 (progress 0.00 -> 0.28): Door leaves pop straight outward by 0.14 m to clear the body pocket.
 * Phase 2 (progress 0.22 -> 1.00): Left & right leaves glide apart by ±0.62 m along the exterior rail.
 * Closing reverses cleanly: leaves glide together, then pull flush inward into the seal.
 */
export function evaluatePlugSlidingDoor(progressRaw: number): PlugSlidingDoorTransform {
  const progress = clamp01(progressRaw);

  const popFraction = smoothstep(0.0, 0.28, progress);
  const slideFraction = smoothstep(0.22, 1.0, progress);
  const stepFraction = smoothstep(0.05, 0.45, progress);

  const outwardOffsetM = popFraction * 0.14;
  const leafSlideOffsetM = slideFraction * 0.62;
  const stepExtensionM = stepFraction * 0.18;

  let phase: PlugSlidingDoorTransform['phase'];
  if (progress <= 0.01) {
    phase = 'closed';
  } else if (progress >= 0.99) {
    phase = 'open';
  } else if (progress < 0.26) {
    phase = 'plugging-out';
  } else {
    phase = 'sliding';
  }

  return {
    outwardOffsetM,
    leafSlideOffsetM,
    stepExtensionM,
    phase,
    warningLampOn: progress > 0.01 && progress < 0.99,
  };
}

/**
 * Advances door progress smoothly toward targets at a realistic pneumatic-electric EP3D cycle speed
 * (~2.2 seconds full open or close).
 */
export function stepDoorState(
  state: DoorSystemState,
  dt: number,
  speedPerSec = 0.46,
): DoorSystemState {
  const maxStep = Math.max(0, dt) * speedPerSec;

  const moveToward = (cur: number, target: number) => {
    const diff = target - cur;
    if (Math.abs(diff) <= maxStep) return clamp01(target);
    return clamp01(cur + Math.sign(diff) * maxStep);
  };

  return {
    ...state,
    leftProgress: moveToward(state.leftProgress, state.leftTarget),
    rightProgress: moveToward(state.rightProgress, state.rightTarget),
  };
}

/**
 * Deterministic passenger entry/exit calculation for SVN door-zone counting telemetry
 * whenever the train completes a station dwell cycle.
 */
export function computeStationPassengerExchange(
  stationId: 'central' | 'suburban',
  currentOnboard: number,
  visitIndex: number,
): { boarded: number; alighted: number; nextOnboard: number } {
  const capacity = 409; // 61+6 + 116 + 116 + 61+6? Let's keep realistic 4-car seated+standing cap ~410
  const wave = ((visitIndex * 7 + (stationId === 'central' ? 13 : 5)) % 19) - 9;
  const desiredAlight = Math.max(
    6,
    Math.min(currentOnboard - 12, Math.round(currentOnboard * (stationId === 'central' ? 0.34 : 0.28)) + wave),
  );
  const alighted = Math.max(0, Math.min(currentOnboard, desiredAlight));
  const afterAlight = currentOnboard - alighted;

  const baseBoard = stationId === 'central' ? 54 : 38;
  const boarded = Math.max(
    8,
    Math.min(capacity - afterAlight, baseBoard + ((visitIndex * 11) % 21) - 8),
  );

  return {
    boarded,
    alighted,
    nextOnboard: afterAlight + boarded,
  };
}

/**
 * Computes realistic train speed (m/s) during approach to a station stopping point.
 */
export function computeApproachSpeed(
  distanceToStopM: number,
  cruiseSpeedMs: number,
  decelerationMs2 = 0.85,
): number {
  if (distanceToStopM <= 0.15) return 0;
  // v = sqrt(2 * a * d), capped at cruiseSpeedMs
  const brakingSpeed = Math.sqrt(2 * decelerationMs2 * distanceToStopM);
  return Math.min(cruiseSpeedMs, Math.max(0.6, brakingSpeed));
}
