import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stepManualCabPhysics,
  getCarAisleBounds,
  clampAislePosition,
  distributePerDoorCounts,
  MAX_EP3D_SPEED_MS,
} from './cabPhysics';

test('EP3D manual cab physics accelerates smoothly when doors are closed', () => {
  let speed = 0;
  for (let i = 0; i < 40; i++) {
    const res = stepManualCabPhysics(speed, 4, true, 0.2);
    assert.equal(res.interlockBlocked, false);
    assert.equal(res.notchLabel, 'PWR 4');
    speed = res.nextSpeedMs;
  }
  assert.ok(speed > 5 && speed <= MAX_EP3D_SPEED_MS);
});

test('Door safety interlock blocks traction when doors are open', () => {
  const res = stepManualCabPhysics(0, 3, false, 0.2);
  assert.equal(res.interlockBlocked, true);
  assert.equal(res.nextSpeedMs, 0);
});

test('Emergency brake stops train faster than light service brake', () => {
  const light = stepManualCabPhysics(20, -1, true, 0.5);
  const emerg = stepManualCabPhysics(20, -3, true, 0.5);
  assert.ok(emerg.nextSpeedMs < light.nextSpeedMs);
  assert.equal(emerg.notchLabel, 'EMERG');
});

test('Walkable interior aisle bounds stay safely inside car hull', () => {
  const headBounds = getCarAisleBounds('head');
  const motorBounds = getCarAisleBounds('motor');
  assert.ok(headBounds.maxX < motorBounds.maxX, 'Head car stops before sloped cab nose');
  const clamped = clampAislePosition(99, -5, 'head');
  assert.equal(clamped.x, headBounds.maxX);
  assert.equal(clamped.z, headBounds.minZ);
});

test('Per-door SVN passenger count distributes totals accurately across active doors', () => {
  const rightOnly = distributePerDoorCounts(50, 30, 'right');
  const rightBoarded = rightOnly.filter((d) => d.side === 'right').reduce((a, d) => a + d.boarded, 0);
  const leftBoarded = rightOnly.filter((d) => d.side === 'left').reduce((a, d) => a + d.boarded, 0);
  assert.equal(rightBoarded, 50);
  assert.equal(leftBoarded, 0);
});
