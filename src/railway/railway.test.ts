import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAIN_TRACK_CONFIG,
  INNER_TRACK_CONFIG,
  getOvalTrackLength,
  sampleOvalTrack,
  computeConsistOffsets,
  computeConsistPlacements,
  signedLoopDelta,
} from './trackMath';
import {
  evaluatePlugSlidingDoor,
  stepDoorState,
  computeStationPassengerExchange,
  computeApproachSpeed,
} from './doorKinematics';
import { CAR_SPECS, SVN_CABINET_COMPONENTS, TOUR_STOPS, TRACK_SPEC } from './ep3dSpecs';

test('EP3D factory dimensions and SVN specs match PDF manual', () => {
  assert.equal(TRACK_SPEC.gaugeM, 1.52);
  assert.equal(CAR_SPECS.head.lengthM, 22.798);
  assert.equal(CAR_SPECS.motor.lengthM, 22.056);
  assert.equal(CAR_SPECS.trailer.lengthM, 22.056);
  assert.equal(CAR_SPECS.head.seatCount, 61);
  assert.equal(CAR_SPECS.head.foldingSeats, 6);
  assert.equal(CAR_SPECS.motor.seatCount, 116);
  assert.equal(CAR_SPECS.trailer.seatCount, 116);
  assert.equal(SVN_CABINET_COMPONENTS.length, 7);
  assert.equal(TOUR_STOPS.length, 7);
});

test('Oval track stations sit on perfectly straight, parallel outer segments', () => {
  const L = getOvalTrackLength(MAIN_TRACK_CONFIG);
  assert.ok(L > 500 && L < 560, `Expected ~532m track length, got ${L}`);

  // Central station at s = 0
  const central = sampleOvalTrack(0, MAIN_TRACK_CONFIG);
  assert.equal(central.x, 0);
  assert.equal(central.z, MAIN_TRACK_CONFIG.curveRadiusM);
  assert.equal(central.tx, 1);
  assert.equal(central.tz, 0);
  assert.equal(central.rx, 0);
  assert.equal(central.rz, 1);
  assert.equal(central.curvature, 0);

  // Suburban station at s = L / 2
  const suburban = sampleOvalTrack(L * 0.5, MAIN_TRACK_CONFIG);
  assert.ok(Math.abs(suburban.x) < 1e-6);
  assert.equal(suburban.z, -MAIN_TRACK_CONFIG.curveRadiusM);
  assert.equal(suburban.tx, -1);
  assert.equal(suburban.tz, 0);
  assert.equal(suburban.rx, 0);
  assert.equal(suburban.rz, -1);
  assert.equal(suburban.curvature, 0);

  // Inner track is strictly 4.6m parallel on straights
  const innerCentral = sampleOvalTrack(0, INNER_TRACK_CONFIG);
  assert.ok(
    Math.abs(central.z - innerCentral.z - TRACK_SPEC.doubleTrackCenterOffsetM) < 1e-6,
  );
});

test('4-car EP3D consist maintains exact non-overlapping spacing on straights and curves', () => {
  const { totalLengthM, offsetsFromCenterM } = computeConsistOffsets();
  assert.ok(Math.abs(totalLengthM - 90.788) < 1e-3);
  assert.equal(offsetsFromCenterM.length, 4);

  // Check car-to-car center spacing equals half-lengths + coupler gap
  const placements = computeConsistPlacements(0, MAIN_TRACK_CONFIG, 1);
  assert.equal(placements.length, 4);
  assert.equal(placements[0].reversed, false);
  assert.equal(placements[3].reversed, true);

  for (let i = 0; i < 3; i++) {
    const a = placements[i];
    const b = placements[i + 1];
    const dist = Math.hypot(a.x - b.x, a.z - b.z);
    const expected =
      CAR_SPECS[a.modelType].lengthM * 0.5 +
      CAR_SPECS[b.modelType].lengthM * 0.5 +
      TRACK_SPEC.couplerGapM;
    assert.ok(
      Math.abs(dist - expected) < 0.05,
      `Car ${i} to ${i + 1} spacing ${dist} differed from ${expected}`,
    );
  }
});

test('signedLoopDelta wraps cleanly around loop seam', () => {
  const L = 500;
  assert.equal(signedLoopDelta(490, 10, L), 20);
  assert.equal(signedLoopDelta(10, 490, L), -20);
});

test('Plug-sliding doors pop outward before sliding longitudinally and close flush', () => {
  const closed = evaluatePlugSlidingDoor(0);
  assert.equal(closed.outwardOffsetM, 0);
  assert.equal(closed.leafSlideOffsetM, 0);
  assert.equal(closed.phase, 'closed');
  assert.equal(closed.warningLampOn, false);

  // Mid phase 1: should pop out while slide is still 0
  const popping = evaluatePlugSlidingDoor(0.18);
  assert.ok(popping.outwardOffsetM > 0.05);
  assert.equal(popping.leafSlideOffsetM, 0);
  assert.equal(popping.phase, 'plugging-out');
  assert.equal(popping.warningLampOn, true);

  // Mid phase 2: fully popped out and actively sliding
  const sliding = evaluatePlugSlidingDoor(0.6);
  assert.ok(Math.abs(sliding.outwardOffsetM - 0.14) < 1e-6);
  assert.ok(sliding.leafSlideOffsetM > 0.2 && sliding.leafSlideOffsetM < 0.62);
  assert.equal(sliding.phase, 'sliding');
  assert.equal(sliding.warningLampOn, true);

  // Fully open
  const open = evaluatePlugSlidingDoor(1);
  assert.ok(Math.abs(open.outwardOffsetM - 0.14) < 1e-6);
  assert.ok(Math.abs(open.leafSlideOffsetM - 0.62) < 1e-6);
  assert.equal(open.phase, 'open');
  assert.equal(open.warningLampOn, false);
});

test('Door stepper and station passenger exchange operate deterministically', () => {
  let state = { leftTarget: 0, rightTarget: 1, leftProgress: 0, rightProgress: 0 };
  for (let i = 0; i < 30; i++) {
    state = stepDoorState(state, 0.1);
  }
  assert.equal(state.leftProgress, 0);
  assert.equal(state.rightProgress, 1);

  const exchange = computeStationPassengerExchange('central', 140, 1);
  assert.ok(exchange.alighted > 0);
  assert.ok(exchange.boarded > 0);
  assert.equal(exchange.nextOnboard, 140 - exchange.alighted + exchange.boarded);

  assert.equal(computeApproachSpeed(0.1, 14), 0);
  assert.ok(computeApproachSpeed(20, 14) < 14);
  assert.equal(computeApproachSpeed(200, 14), 14);
});
