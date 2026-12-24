export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface DiscoveredStation {
  id: string;
  name: string;
  address: string;
  location: LatLngPoint;
}

export type CorridorId = 'ne' | 'se' | 'sw' | 'nw';

export interface RailCorridor {
  id: CorridorId;
  trainCode: string;
  color: string;
  lineNameEn: string;
  lineNameUz: string;
  stations: DiscoveredStation[];
  path: LatLngPoint[];
  cumulativeDistM: number[];
  totalLengthM: number;
  stationDistM: number[];
  routeSource: 'transit' | 'corridor';
}

export interface RegionalTrainState {
  id: string;
  trainCode: string;
  corridorId: CorridorId;
  color: string;
  distM: number;
  direction: 1 | -1;
  speedKmh: number;
  dwellRemainingSec: number;
  lastStopIndex: number;
  status: 'running' | 'boarding';
  currentStationName: string;
  nextStationName: string;
  etaSec: number;
  position: LatLngPoint;
  headingDeg: number;
  onboardPassengers: number;
}

// Tashkent metropolitan geographic viewport center (not a station record)
export const TASHKENT_MAP_CENTER: LatLngPoint = {
  lat: 41.2995,
  lng: 69.2401,
};

const CORRIDOR_META: Record<
  CorridorId,
  { trainCode: string; color: string; lineNameEn: string; lineNameUz: string; startFrac: number }
> = {
  ne: {
    trainCode: 'EP3D-0137',
    color: '#ef4444',
    lineNameEn: 'Line 1 · North-East Regional',
    lineNameUz: '1-йўналиш · Шимоли-Шарқ',
    startFrac: 0.18,
  },
  se: {
    trainCode: 'EP3D-0152',
    color: '#0ea5e9',
    lineNameEn: 'Line 2 · South-East Regional',
    lineNameUz: '2-йўналиш · Жануби-Шарқ',
    startFrac: 0.44,
  },
  sw: {
    trainCode: 'EP3D-0153',
    color: '#10b981',
    lineNameEn: 'Line 3 · South-West Regional',
    lineNameUz: '3-йўналиш · Жануби-Ғарб',
    startFrac: 0.66,
  },
  nw: {
    trainCode: 'EP3D-0164',
    color: '#f59e0b',
    lineNameEn: 'Line 4 · North-West / Ring',
    lineNameUz: '4-йўналиш · Шимоли-Ғарб',
    startFrac: 0.31,
  },
};

const EARTH_RADIUS_M = 6371000;

export function haversineDistanceM(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeBearingDeg(from: LatLngPoint, to: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export function buildCumulativeDistances(path: LatLngPoint[]): number[] {
  if (path.length === 0) return [];
  const cum = [0];
  for (let i = 1; i < path.length; i++) {
    cum.push(cum[i - 1] + haversineDistanceM(path[i - 1], path[i]));
  }
  return cum;
}

export function samplePointAlongPath(
  path: LatLngPoint[],
  cumulativeDistM: number[],
  distM: number,
  direction: 1 | -1 = 1,
): { lat: number; lng: number; headingDeg: number } {
  if (path.length === 0) {
    return { lat: TASHKENT_MAP_CENTER.lat, lng: TASHKENT_MAP_CENTER.lng, headingDeg: 0 };
  }
  if (path.length === 1) {
    return { lat: path[0].lat, lng: path[0].lng, headingDeg: 0 };
  }

  const total = cumulativeDistM[cumulativeDistM.length - 1] || 0;
  const clamped = Math.max(0, Math.min(total, distM));

  // Binary search for segment containing clamped distance
  let lo = 0;
  let hi = cumulativeDistM.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumulativeDistM[mid] <= clamped) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const segStart = cumulativeDistM[lo];
  const segEnd = cumulativeDistM[hi];
  const segLen = Math.max(1e-6, segEnd - segStart);
  const t = Math.max(0, Math.min(1, (clamped - segStart) / segLen));

  const p0 = path[lo];
  const p1 = path[hi];
  const lat = p0.lat + (p1.lat - p0.lat) * t;
  const lng = p0.lng + (p1.lng - p0.lng) * t;
  const rawHeading = computeBearingDeg(p0, p1);
  const headingDeg = direction === 1 ? rawHeading : (rawHeading + 180) % 360;

  return { lat, lng, headingDeg };
}

/**
 * Deduplicates Google Places railway station results by ID and spatial proximity (>= 350m).
 */
export function deduplicateStations(stations: DiscoveredStation[]): DiscoveredStation[] {
  const unique: DiscoveredStation[] = [];
  const seenIds = new Set<string>();

  for (const st of stations) {
    if (!st.id || seenIds.has(st.id)) continue;
    const tooClose = unique.some((u) => haversineDistanceM(u.location, st.location) < 350);
    if (tooClose) continue;
    seenIds.add(st.id);
    unique.push(st);
  }
  return unique;
}

function sectorForBearing(bearingDeg: number): CorridorId {
  if (bearingDeg >= 0 && bearingDeg < 100) return 'ne';
  if (bearingDeg >= 100 && bearingDeg < 195) return 'se';
  if (bearingDeg >= 195 && bearingDeg < 285) return 'sw';
  return 'nw';
}

/**
 * Dynamically organizes live Google Places railway stations in Tashkent & Tashkent Region
 * into 4 coherent regional corridors radiating from the central Tashkent hub.
 */
export function organizeStationsIntoFourCorridors(
  rawStations: DiscoveredStation[],
  hubRef: LatLngPoint = TASHKENT_MAP_CENTER,
): RailCorridor[] {
  const stations = deduplicateStations(rawStations);
  if (stations.length < 2) return [];

  // Choose central Tashkent hub closest to viewport center
  let hubIndex = 0;
  let bestHubDist = Infinity;
  for (let i = 0; i < stations.length; i++) {
    const d = haversineDistanceM(stations[i].location, hubRef);
    if (d < bestHubDist) {
      bestHubDist = d;
      hubIndex = i;
    }
  }
  const hub = stations[hubIndex];
  const others = stations.filter((_, idx) => idx !== hubIndex);

  const buckets: Record<CorridorId, DiscoveredStation[]> = {
    ne: [],
    se: [],
    sw: [],
    nw: [],
  };

  for (const st of others) {
    const b = computeBearingDeg(hub.location, st.location);
    buckets[sectorForBearing(b)].push(st);
  }

  const ids: CorridorId[] = ['ne', 'se', 'sw', 'nw'];

  // Sort each bucket outward from hub and cap at 5 regional stops (+ hub = 6 stops)
  for (const id of ids) {
    buckets[id].sort(
      (a, b) =>
        haversineDistanceM(hub.location, a.location) -
        haversineDistanceM(hub.location, b.location),
    );
    if (buckets[id].length > 5) {
      // Keep evenly distributed stops including farthest regional terminus
      const picked: DiscoveredStation[] = [];
      const arr = buckets[id];
      for (let k = 0; k < 5; k++) {
        const idx = Math.round((k * (arr.length - 1)) / 4);
        if (!picked.includes(arr[idx])) picked.push(arr[idx]);
      }
      buckets[id] = picked;
    }
  }

  // Ensure all 4 corridors have at least 1 non-hub destination by sharing from largest sector if needed
  for (const id of ids) {
    if (buckets[id].length === 0) {
      const donorId = ids
        .slice()
        .sort((a, b) => buckets[b].length - buckets[a].length)[0];
      const donor = buckets[donorId];
      if (donor.length >= 2) {
        const moved = donor.pop();
        if (moved) buckets[id].push(moved);
      } else if (donor.length === 1) {
        buckets[id].push(donor[0]);
      }
    }
  }

  return ids.map((id) => {
    const meta = CORRIDOR_META[id];
    const lineStations = [hub, ...buckets[id]];
    const directPath = lineStations.map((s) => s.location);
    return attachRoutePathToCorridor(
      {
        id,
        trainCode: meta.trainCode,
        color: meta.color,
        lineNameEn: meta.lineNameEn,
        lineNameUz: meta.lineNameUz,
        stations: lineStations,
        path: directPath,
        cumulativeDistM: [],
        totalLengthM: 0,
        stationDistM: [],
        routeSource: 'corridor',
      },
      directPath,
      'corridor',
    );
  });
}

/**
 * Attaches a computed Google Maps Routes API polyline path to a corridor and projects
 * every station cleanly onto monotonic cumulative distances along that path.
 */
export function attachRoutePathToCorridor(
  corridor: RailCorridor,
  routePath: LatLngPoint[],
  routeSource: 'transit' | 'corridor',
): RailCorridor {
  const safePath = routePath.length >= 2 ? routePath : corridor.stations.map((s) => s.location);
  const cumulativeDistM = buildCumulativeDistances(safePath);
  const totalLengthM = cumulativeDistM[cumulativeDistM.length - 1] || 1;

  // Map each station onto its closest monotonically increasing vertex along the route path
  const stationDistM: number[] = [];
  let minVertexIdx = 0;
  for (let sIdx = 0; sIdx < corridor.stations.length; sIdx++) {
    if (sIdx === 0) {
      stationDistM.push(0);
      continue;
    }
    if (sIdx === corridor.stations.length - 1) {
      stationDistM.push(totalLengthM);
      continue;
    }

    const stLoc = corridor.stations[sIdx].location;
    let bestIdx = minVertexIdx;
    let bestDist = Infinity;
    for (let v = minVertexIdx; v < safePath.length; v++) {
      const d = haversineDistanceM(safePath[v], stLoc);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = v;
      }
    }
    minVertexIdx = bestIdx;
    stationDistM.push(cumulativeDistM[bestIdx]);
  }

  return {
    ...corridor,
    path: safePath,
    cumulativeDistM,
    totalLengthM,
    stationDistM,
    routeSource,
  };
}

export function createInitialRegionalTrains(corridors: RailCorridor[]): RegionalTrainState[] {
  return corridors.map((corridor, idx) => {
    const meta = CORRIDOR_META[corridor.id];
    const startDist = corridor.totalLengthM * meta.startFrac;
    const direction: 1 | -1 = idx % 2 === 0 ? 1 : -1;
    const pose = samplePointAlongPath(corridor.path, corridor.cumulativeDistM, startDist, direction);
    const stations = corridor.stations;
    const currentStationName = stations[0]?.name ?? corridor.lineNameEn;
    const nextStationName = stations[stations.length - 1]?.name ?? corridor.lineNameEn;

    return {
      id: `train-${corridor.id}`,
      trainCode: corridor.trainCode,
      corridorId: corridor.id,
      color: corridor.color,
      distM: startDist,
      direction,
      speedKmh: 76,
      dwellRemainingSec: 0,
      lastStopIndex: -1,
      status: 'running',
      currentStationName,
      nextStationName,
      etaSec: 45,
      position: { lat: pose.lat, lng: pose.lng },
      headingDeg: pose.headingDeg,
      onboardPassengers: 112 + idx * 34,
    };
  });
}

/**
 * Advances one regional EP3D train smoothly along its corridor path, stopping briefly
 * at each discovered Google Maps station and updating live speed, heading, and ETA.
 */
export function stepRegionalTrain(
  train: RegionalTrainState,
  corridor: RailCorridor,
  dtSec: number,
  simSpeedMultiplier = 8,
): RegionalTrainState {
  if (corridor.totalLengthM <= 1 || corridor.stations.length < 2) {
    return train;
  }

  const dt = Math.min(Math.max(dtSec, 0), 0.25);
  const maxSpeedMs = 26.5; // ~95 km/h EP3D regional commuter cruise

  // Handle station dwell pause
  if (train.dwellRemainingSec > 0) {
    const nextDwell = Math.max(0, train.dwellRemainingSec - dt);
    const isDeparting = nextDwell <= 0;
    const nextIdx = Math.max(
      0,
      Math.min(corridor.stations.length - 1, train.lastStopIndex + train.direction),
    );
    const nextName = corridor.stations[nextIdx]?.name ?? train.nextStationName;

    return {
      ...train,
      dwellRemainingSec: nextDwell,
      status: isDeparting ? 'running' : 'boarding',
      speedKmh: 0,
      nextStationName: nextName,
      etaSec: isDeparting ? 15 : Math.ceil(nextDwell),
    };
  }

  // Find next station ahead along current travel direction
  let nextStopIdx = train.direction === 1 ? corridor.stations.length - 1 : 0;
  let distToNext = Infinity;
  for (let i = 0; i < corridor.stationDistM.length; i++) {
    if (i === train.lastStopIndex) continue;
    const sd = corridor.stationDistM[i];
    const delta = train.direction === 1 ? sd - train.distM : train.distM - sd;
    if (delta >= 0 && delta < distToNext) {
      distToNext = delta;
      nextStopIdx = i;
    }
  }

  // Realistic smooth braking profile when approaching station
  const approachFactor = distToNext < 900 ? Math.max(0.28, distToNext / 900) : 1;
  const speedMs = maxSpeedMs * approachFactor;
  const stepM = speedMs * dt * simSpeedMultiplier;

  let nextDist = train.distM + train.direction * stepM;
  let nextDirection = train.direction;
  let dwellRemainingSec = 0;
  let lastStopIndex = train.lastStopIndex;
  let status: 'running' | 'boarding' = 'running';
  let speedKmh = Math.round(speedMs * 3.6);
  let onboardPassengers = train.onboardPassengers;
  let currentStationName = train.currentStationName;
  let nextStationName = corridor.stations[nextStopIdx]?.name ?? train.nextStationName;

  // Check if we reached the upcoming station
  if (stepM >= distToNext && distToNext < Infinity) {
    nextDist = corridor.stationDistM[nextStopIdx];
    lastStopIndex = nextStopIdx;
    dwellRemainingSec = 3.2; // Crisp station boarding dwell in real time
    status = 'boarding';
    speedKmh = 0;
    currentStationName = corridor.stations[nextStopIdx]?.name ?? currentStationName;

    // Reverse cleanly at corridor termini
    if (nextStopIdx === corridor.stations.length - 1) {
      nextDirection = -1;
    } else if (nextStopIdx === 0) {
      nextDirection = 1;
    }

    const followingIdx = Math.max(
      0,
      Math.min(corridor.stations.length - 1, nextStopIdx + nextDirection),
    );
    nextStationName = corridor.stations[followingIdx]?.name ?? currentStationName;

    // Deterministic boarding/alighting occupancy adjustment
    const deltaPax = ((nextStopIdx * 17 + corridor.id.charCodeAt(0)) % 29) - 12;
    onboardPassengers = Math.max(48, Math.min(360, train.onboardPassengers + deltaPax));
  } else {
    // Clamp safety at ends
    if (nextDist >= corridor.totalLengthM) {
      nextDist = corridor.totalLengthM;
      nextDirection = -1;
    } else if (nextDist <= 0) {
      nextDist = 0;
      nextDirection = 1;
    }
  }

  const pose = samplePointAlongPath(
    corridor.path,
    corridor.cumulativeDistM,
    nextDist,
    nextDirection,
  );
  const etaSec =
    status === 'boarding'
      ? Math.ceil(dwellRemainingSec)
      : Math.max(1, Math.round(Math.max(0, distToNext - stepM) / Math.max(1, maxSpeedMs * simSpeedMultiplier)));

  return {
    ...train,
    distM: nextDist,
    direction: nextDirection,
    speedKmh,
    dwellRemainingSec,
    lastStopIndex,
    status,
    currentStationName,
    nextStationName,
    etaSec,
    position: { lat: pose.lat, lng: pose.lng },
    headingDeg: pose.headingDeg,
    onboardPassengers,
  };
}
