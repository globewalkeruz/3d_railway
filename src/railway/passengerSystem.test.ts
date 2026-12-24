import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStationDoorWaypoints,
  createInitialPassengerAgents,
  stepPassengerAgents,
  CONSIST_DOOR_COUNT,
} from './passengerSystem';

test('Station door waypoints align exactly with all 8 EP3D-0137 platform-side doors', () => {
  const central = computeStationDoorWaypoints('central');
  const suburban = computeStationDoorWaypoints('suburban');

  assert.equal(central.length, CONSIST_DOOR_COUNT);
  assert.equal(suburban.length, CONSIST_DOOR_COUNT);

  for (const d of central) {
    assert.ok(d.concourseZ > d.queueZ && d.queueZ > d.thresholdZ && d.thresholdZ > d.vestibuleZ);
    assert.ok(Math.abs(d.doorX) < 46, `Central doorX ${d.doorX} must lie within platform length`);
  }

  for (const d of suburban) {
    assert.ok(d.concourseZ < d.queueZ && d.queueZ < d.thresholdZ && d.thresholdZ < d.vestibuleZ);
    assert.ok(Math.abs(d.doorX) < 46, `Suburban doorX ${d.doorX} must lie within platform length`);
  }
});

test('Boarding commuters walk onto platform, wait while doors are closed, then step through open doors into vestibule', () => {
  const agents = createInitialPassengerAgents();
  const centralBoarders = agents.filter((a) => a.stationId === 'central' && a.role === 'boarding');
  assert.ok(centralBoarders.length >= 16);

  // Step 10s with doors closed: entering commuters reach platform queue and wait safely without boarding
  for (let i = 0; i < 200; i++) {
    stepPassengerAgents(agents, 'central', 0, 0.05);
  }
  assert.ok(
    centralBoarders.every((a) => a.phase === 'waiting'),
    'All central boarding commuters should reach the platform queue and wait while doors are closed',
  );

  // Now open plug-sliding doors to 1.0 -> commuters walk through doorway and board inside vestibule!
  let sawWalkingLimbSwing = false;
  for (let i = 0; i < 160; i++) {
    stepPassengerAgents(agents, 'central', 1.0, 0.05);
    if (centralBoarders.some((a) => a.phase === 'boarding-walk' && Math.abs(a.leftLegRotX) > 0.25)) {
      sawWalkingLimbSwing = true;
    }
  }

  assert.ok(sawWalkingLimbSwing, 'Boarding commuters should animate articulated leg swing while walking');
  assert.ok(
    centralBoarders.every((a) => a.phase === 'boarded' && !a.visible),
    'All central boarding commuters should step cleanly through open doors into the train vestibule',
  );
});

test('Alighting commuters emerge from open train doors and walk into station concourse', () => {
  const agents = createInitialPassengerAgents();
  const centralAlighters = agents.filter((a) => a.stationId === 'central' && a.role === 'alighting');
  assert.ok(centralAlighters.length >= 8);
  assert.ok(centralAlighters.every((a) => !a.visible && a.phase === 'inside-train'));

  // Open doors at Toshkent Markaziy -> alighting passengers step out onto platform and walk to concourse
  let sawVisibleOnPlatform = false;
  for (let i = 0; i < 240; i++) {
    stepPassengerAgents(agents, 'central', 1.0, 0.05);
    if (centralAlighters.some((a) => a.phase === 'alighting-walk' && a.visible && a.z > 46.5)) {
      sawVisibleOnPlatform = true;
    }
  }

  assert.ok(sawVisibleOnPlatform, 'Alighting passengers should appear on the platform after exiting open doors');
  assert.ok(
    centralAlighters.every((a) => a.phase === 'exited'),
    'Alighting passengers should complete walk into the station concourse',
  );

  // Closing doors resets cycle for the next station stop
  stepPassengerAgents(agents, null, 0, 0.05);
  assert.ok(centralAlighters.every((a) => a.phase === 'inside-train'));
});
