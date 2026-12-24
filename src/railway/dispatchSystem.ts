import {
  MAIN_TRACK_CONFIG,
  INNER_TRACK_CONFIG,
  getOvalTrackLength,
  sampleOvalTrack,
  signedLoopDelta,
} from './trackMath';
import type { CarModelType } from './ep3dSpecs';

export interface MinimapTrainDot {
  id: 'EP3D-0137' | 'EP3D-0152';
  x: number;
  z: number;
  tx: number;
  tz: number;
  speedKmh: number;
}

export interface MinimapSignalDot {
  id: string;
  x: number;
  z: number;
  occupied: boolean; // true = Red aspect, false = Green aspect
}

export interface TimetableRow {
  stationId: 'central' | 'suburban';
  stationName: string;
  platform: string;
  etaSec: number;
  status: 'at-station' | 'approaching' | 'scheduled';
}

export interface DispatchSnapshot {
  tripNumber: number;
  hero: MinimapTrainDot;
  passing: MinimapTrainDot;
  signals: MinimapSignalDot[];
  crossingClosed: boolean;
  timetable: TimetableRow[];
}

export interface RidershipStopRecord {
  id: number;
  tripNumber: number;
  stationId: 'central' | 'suburban';
  stationName: string;
  timeLabel: string;
  boarded: number;
  alighted: number;
  onboardAfter: number;
  activeDoors: string;
  nvrCode: string;
}

export interface VestibuleCoverageDiagnostic {
  id: string;
  carIndex: number;
  carType: CarModelType;
  carLabelEn: string;
  carLabelUz: string;
  zoneLabelEn: string;
  zoneLabelUz: string;
  cameraCode: string;
  doorsCovered: string;
  mountAngleDeg: number;
  coveragePct: number;
  blindSpotCm: number;
  clarityScore: number; // 0..100 reacting to lighting & crowd density
  status: 'optimal' | 'check-angle' | 'low-light';
  pdfRef: string;
}

const SIGNAL_FRACTIONS = [0.08, 0.33, 0.58, 0.83];

/**
 * Evaluates live 2D dispatch minimap positions for both EP3D consists,
 * all 4 automatic block signals, crossing barrier status, and next-station ETAs.
 */
export function computeDispatchSnapshot(params: {
  heroS: number;
  heroSpeedMs: number;
  passingS: number;
  passingSpeedMs: number;
  activeStationId: 'central' | 'suburban' | null;
  tripNumber: number;
}): DispatchSnapshot {
  const mainL = getOvalTrackLength(MAIN_TRACK_CONFIG);
  const innerL = getOvalTrackLength(INNER_TRACK_CONFIG);

  const heroPose = sampleOvalTrack(params.heroS, MAIN_TRACK_CONFIG);
  const passPose = sampleOvalTrack(params.passingS, INNER_TRACK_CONFIG);

  const signals: MinimapSignalDot[] = SIGNAL_FRACTIONS.map((frac, idx) => {
    const sPos = frac * mainL;
    const pose = sampleOvalTrack(sPos, MAIN_TRACK_CONFIG);
    let ahead = (params.heroS - sPos) % mainL;
    if (ahead < 0) ahead += mainL;
    const occupied = ahead > 0 && ahead < 105;
    return {
      id: `SIG-${idx + 1}`,
      x: pose.x + pose.rx * 2.5,
      z: pose.z + pose.rz * 2.5,
      occupied,
    };
  });

  const dHeroCrossing = Math.hypot(heroPose.x - -58, heroPose.z - 41.7);
  const dPassCrossing = Math.hypot(passPose.x - -58, passPose.z - 41.7);
  const crossingClosed = dHeroCrossing < 68 || dPassCrossing < 64;

  const distCentral = Math.max(0, signedLoopDelta(params.heroS, 0, mainL));
  const distSuburban = Math.max(0, signedLoopDelta(params.heroS, mainL * 0.5, mainL));
  const refSpeed = Math.max(params.heroSpeedMs, 11.5); // Use nominal cruise for ETA while stopped

  const etaCentral =
    params.activeStationId === 'central' ? 0 : Math.round(distCentral / refSpeed);
  const etaSuburban =
    params.activeStationId === 'suburban' ? 0 : Math.round(distSuburban / refSpeed);

  const timetable: TimetableRow[] = [
    {
      stationId: 'central',
      stationName: 'Toshkent Markaziy',
      platform: 'Plat 1',
      etaSec: etaCentral,
      status:
        params.activeStationId === 'central'
          ? 'at-station'
          : distCentral > 0 && distCentral < 95
            ? 'approaching'
            : 'scheduled',
    },
    {
      stationId: 'suburban',
      stationName: 'Chilonzor Depot',
      platform: 'Plat 1',
      etaSec: etaSuburban,
      status:
        params.activeStationId === 'suburban'
          ? 'at-station'
          : distSuburban > 0 && distSuburban < 95
            ? 'approaching'
            : 'scheduled',
    },
  ];

  return {
    tripNumber: params.tripNumber,
    hero: {
      id: 'EP3D-0137',
      x: heroPose.x,
      z: heroPose.z,
      tx: heroPose.tx,
      tz: heroPose.tz,
      speedKmh: Math.round(params.heroSpeedMs * 3.6),
    },
    passing: {
      id: 'EP3D-0152',
      x: passPose.x,
      z: passPose.z,
      tx: -passPose.tx,
      tz: -passPose.tz,
      speedKmh: Math.round(params.passingSpeedMs * 3.6),
    },
    signals,
    crossingClosed,
    timetable,
  };
}

function escapeCsvCell(value: string | number): string {
  const s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Formats station-by-station SVN passenger counting records as a clean RFC-4180 CSV file
 * matching the PDF Page 8 dispatch server export format.
 */
export function formatRidershipCsv(records: RidershipStopRecord[]): string {
  const header = [
    'Trip_Reys',
    'Station',
    'Time',
    'Boarded_IN',
    'Alighted_OUT',
    'Onboard_Total',
    'Active_Doors',
    'NVR_Code',
  ].join(',');

  const rows = records.map((r) =>
    [
      r.tripNumber,
      r.stationName,
      r.timeLabel,
      r.boarded,
      r.alighted,
      r.onboardAfter,
      r.activeDoors,
      r.nvrCode,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [header, ...rows].join('\n');
}

/**
 * Computes real-time vestibule camera angle coverage diagnostics per PDF Pages 3, 4 & 9
 * ("Ҳисоблаш учун камеранинг амалдаги ракурси текширилади").
 */
export function evaluateVestibuleCameraDiagnostics(params: {
  lightingPreset: 'daylight' | 'golden' | 'night';
  onboardPassengers: number;
  doorsOpen: boolean;
}): VestibuleCoverageDiagnostic[] {
  const lightPenalty = params.lightingPreset === 'night' ? 14 : params.lightingPreset === 'golden' ? 4 : 0;
  const loadRatio = Math.min(1, params.onboardPassengers / 409);
  const crowdOcclusion = Math.round(loadRatio * 8);
  const doorBonus = params.doorsOpen ? 2 : 0;

  const entries: Array<Omit<VestibuleCoverageDiagnostic, 'clarityScore' | 'status'>> = [
    {
      id: 'head-v1',
      carIndex: 0,
      carType: 'head',
      carLabelEn: 'Head Car 0137-01',
      carLabelUz: 'Бош вагон 0137-01',
      zoneLabelEn: 'Vestibule 1 (Cab Side)',
      zoneLabelUz: '1-сонли тамбур (Кабина томон)',
      cameraCode: 'ТТСК.465000.082',
      doorsCovered: 'НПСД1 / НПСД2',
      mountAngleDeg: 52,
      coveragePct: 96,
      blindSpotCm: 14,
      pdfRef: 'Drawing 2.5.2.7 (p. 3)',
    },
    {
      id: 'head-v2',
      carIndex: 0,
      carType: 'head',
      carLabelEn: 'Head Car 0137-01',
      carLabelUz: 'Бош вагон 0137-01',
      zoneLabelEn: 'Vestibule 2 (SVN Rack)',
      zoneLabelUz: '2-сонли тамбур (Шкаф СВН)',
      cameraCode: 'ТТСК.465000.082',
      doorsCovered: 'НПСД3 / НПСД4',
      mountAngleDeg: 48,
      coveragePct: 94,
      blindSpotCm: 18,
      pdfRef: 'Drawing 2.5.2.7 (p. 3)',
    },
    {
      id: 'motor-v1',
      carIndex: 1,
      carType: 'motor',
      carLabelEn: 'Motor Car 0137-02',
      carLabelUz: 'Моторли вагон 0137-02',
      zoneLabelEn: 'Vestibule 1 (Door Zone)',
      zoneLabelUz: '1-сонли тамбур (Эшик зонаси)',
      cameraCode: 'ТТСК.465000.082',
      doorsCovered: 'НПСД1 / НПСД2',
      mountAngleDeg: 50,
      coveragePct: 95,
      blindSpotCm: 16,
      pdfRef: 'Drawing 2.5.2.6 (p. 4)',
    },
    {
      id: 'motor-v2',
      carIndex: 1,
      carType: 'motor',
      carLabelEn: 'Motor Car 0137-02',
      carLabelUz: 'Моторли вагон 0137-02',
      zoneLabelEn: 'Vestibule 2 (SVN + Cab 4)',
      zoneLabelUz: '2-сонли тамбур (СВН + 4-шкаф)',
      cameraCode: 'ТТСК.465000.082',
      doorsCovered: 'НПСД3 / НПСД4',
      mountAngleDeg: 46,
      coveragePct: 91,
      blindSpotCm: 22,
      pdfRef: 'Drawing 2.5.2.6 (p. 4)',
    },
    {
      id: 'trailer-v1',
      carIndex: 2,
      carType: 'trailer',
      carLabelEn: 'Trailer Car 0137-03',
      carLabelUz: 'Моторсиз вагон 0137-03',
      zoneLabelEn: 'Vestibule 1 (Field Verify)',
      zoneLabelUz: '1-сонли тамбур (Амалда текширув)',
      cameraCode: 'ТТСК.465000.082*',
      doorsCovered: 'НПСД1 / НПСД2',
      mountAngleDeg: 44,
      coveragePct: 87,
      blindSpotCm: 28,
      pdfRef: 'Page 7 & Page 9 (#1)',
    },
    {
      id: 'trailer-v2',
      carIndex: 2,
      carType: 'trailer',
      carLabelEn: 'Trailer Car 0137-03',
      carLabelUz: 'Моторсиз вагон 0137-03',
      zoneLabelEn: 'Vestibule 2 (SVN Rack)',
      zoneLabelUz: '2-сонли тамбур (Шкаф СВН)',
      cameraCode: 'ТТСК.465000.082*',
      doorsCovered: 'НПСД3 / НПСД4',
      mountAngleDeg: 45,
      coveragePct: 88,
      blindSpotCm: 26,
      pdfRef: 'Page 7 & Page 9 (#1)',
    },
  ];

  return entries.map((e) => {
    const clarityScore = Math.max(
      62,
      Math.min(99, e.coveragePct - lightPenalty - crowdOcclusion + doorBonus),
    );
    const status: VestibuleCoverageDiagnostic['status'] =
      e.carType === 'trailer'
        ? 'check-angle'
        : clarityScore < 80
          ? 'low-light'
          : 'optimal';
    return {
      ...e,
      clarityScore,
      status,
    };
  });
}
