import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDispatchSnapshot,
  formatRidershipCsv,
  evaluateVestibuleCameraDiagnostics,
  type RidershipStopRecord,
} from './dispatchSystem';

test('Dispatch snapshot computes live train coordinates, 4 block signals, and station ETAs', () => {
  const snap = computeDispatchSnapshot({
    heroS: 60,
    heroSpeedMs: 15,
    passingS: 240,
    passingSpeedMs: 12.2,
    activeStationId: null,
    tripNumber: 3,
  });

  assert.equal(snap.tripNumber, 3);
  assert.equal(snap.signals.length, 4);
  assert.equal(snap.hero.speedKmh, 54);
  // Signal 1 sits at 0.08 * 532.46 ≈ 42.6m -> hero at 60m is 17.4m past Signal 1 -> occupied (Red)
  assert.equal(snap.signals[0].occupied, true);
  assert.equal(snap.signals[2].occupied, false);
  assert.equal(snap.timetable.length, 2);
  assert.ok(snap.timetable[1].etaSec > 0);
});

test('Ridership CSV export includes exact headers and escapes commas safely', () => {
  const rows: RidershipStopRecord[] = [
    {
      id: 1,
      tripNumber: 1,
      stationId: 'central',
      stationName: 'Toshkent Markaziy, Plat 1',
      timeLabel: '08:15',
      boarded: 46,
      alighted: 32,
      onboardAfter: 148,
      activeDoors: 'НПСД1 / НПСД4',
      nvrCode: 'ТТСК.465000.047',
    },
  ];

  const csv = formatRidershipCsv(rows);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Trip_Reys,Station,Time,Boarded_IN'));
  assert.ok(lines[1].includes('"Toshkent Markaziy, Plat 1"'));
  assert.ok(lines[1].includes('46,32,148'));
});

test('Vestibule camera diagnostics flag Trailer car for field verification and reflect Night lighting', () => {
  const day = evaluateVestibuleCameraDiagnostics({
    lightingPreset: 'daylight',
    onboardPassengers: 148,
    doorsOpen: true,
  });
  const night = evaluateVestibuleCameraDiagnostics({
    lightingPreset: 'night',
    onboardPassengers: 320,
    doorsOpen: false,
  });

  assert.equal(day.length, 6);
  assert.equal(day.find((d) => d.id === 'head-v1')?.status, 'optimal');
  assert.equal(day.find((d) => d.id === 'trailer-v1')?.status, 'check-angle');

  const dayScore = day.find((d) => d.id === 'head-v1')!.clarityScore;
  const nightScore = night.find((d) => d.id === 'head-v1')!.clarityScore;
  assert.ok(nightScore < dayScore, 'Night mode + high passenger load should reduce optical clarity score');
});
