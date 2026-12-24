import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attachRoutePathToCorridor,
  createInitialRegionalTrains,
  haversineDistanceM,
  organizeStationsIntoFourCorridors,
  samplePointAlongPath,
  stepRegionalTrain,
  type DiscoveredStation,
} from './tashkentNetwork.ts';

// Synthetic test coordinates centered around Tashkent bounding box (unit test fixture only)
const SYNTHETIC_STATIONS: DiscoveredStation[] = [
  { id: 'hub', name: 'Central Hub', address: 'Center', location: { lat: 41.292, lng: 69.285 } },
  { id: 'ne1', name: 'NE Stop 1', address: 'NE1', location: { lat: 41.36, lng: 69.37 } },
  { id: 'ne2', name: 'NE Terminus', address: 'NE2', location: { lat: 41.48, lng: 69.59 } },
  { id: 'se1', name: 'SE Stop 1', address: 'SE1', location: { lat: 41.18, lng: 69.36 } },
  { id: 'se2', name: 'SE Terminus', address: 'SE2', location: { lat: 40.98, lng: 69.62 } },
  { id: 'sw1', name: 'SW Stop 1', address: 'SW1', location: { lat: 41.22, lng: 69.18 } },
  { id: 'sw2', name: 'SW Terminus', address: 'SW2', location: { lat: 41.06, lng: 68.95 } },
  { id: 'nw1', name: 'NW Stop 1', address: 'NW1', location: { lat: 41.38, lng: 69.19 } },
  { id: 'nw2', name: 'NW Terminus', address: 'NW2', location: { lat: 41.45, lng: 69.12 } },
];

test('organizeStationsIntoFourCorridors creates 4 balanced corridors radiating from central hub', () => {
  const corridors = organizeStationsIntoFourCorridors(SYNTHETIC_STATIONS);
  assert.equal(corridors.length, 4);

  const trainCodes = corridors.map((c) => c.trainCode);
  assert.deepEqual(trainCodes, ['EP3D-0137', 'EP3D-0152', 'EP3D-0153', 'EP3D-0164']);

  for (const corridor of corridors) {
    assert.ok(corridor.stations.length >= 2, `Corridor ${corridor.id} must have >= 2 stations`);
    assert.equal(corridor.stations[0].id, 'hub');
    assert.ok(corridor.totalLengthM > 5000);
    // Station distances must be strictly non-decreasing along the corridor
    for (let i = 1; i < corridor.stationDistM.length; i++) {
      assert.ok(corridor.stationDistM[i] >= corridor.stationDistM[i - 1]);
    }
  }
});

test('samplePointAlongPath interpolates lat/lng and reverses heading cleanly', () => {
  const corridors = organizeStationsIntoFourCorridors(SYNTHETIC_STATIONS);
  const ne = corridors[0];
  const mid = samplePointAlongPath(ne.path, ne.cumulativeDistM, ne.totalLengthM * 0.5, 1);
  const rev = samplePointAlongPath(ne.path, ne.cumulativeDistM, ne.totalLengthM * 0.5, -1);

  assert.ok(mid.lat > 41.29 && mid.lat < 41.49);
  assert.ok(mid.lng > 69.28 && mid.lng < 69.6);
  const headingDelta = (rev.headingDeg - mid.headingDeg + 360) % 360;
  assert.ok(
    Math.abs(headingDelta - 180) < 0.01,
    `Reverse heading must differ by 180 deg, got ${headingDelta}`,
  );
});

test('4 regional EP3D trains advance, dwell at stations, and reverse at termini', () => {
  const corridors = organizeStationsIntoFourCorridors(SYNTHETIC_STATIONS);
  const attached = corridors.map((c) => attachRoutePathToCorridor(c, c.path, 'transit'));
  let trains = createInitialRegionalTrains(attached);

  assert.equal(trains.length, 4);
  const initialDist0 = trains[0].distM;

  let sawBoarding = false;
  let sawReversal = false;
  const startDir0 = trains[0].direction;

  // Simulate enough steps for train 0 to travel to a station, board, and reach a terminus
  for (let i = 0; i < 600; i++) {
    trains = trains.map((t, idx) => stepRegionalTrain(t, attached[idx], 0.2, 25));
    if (trains[0].status === 'boarding') sawBoarding = true;
    if (trains[0].direction !== startDir0) sawReversal = true;
  }

  assert.notEqual(trains[0].distM, initialDist0);
  assert.equal(sawBoarding, true, 'Train must stop and dwell at stations');
  assert.equal(sawReversal, true, 'Train must reverse at corridor terminus');
  assert.ok(haversineDistanceM(trains[0].position, trains[1].position) > 100);
});
