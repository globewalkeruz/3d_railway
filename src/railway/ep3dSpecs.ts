export type CarModelType = 'head' | 'motor' | 'trailer';

export interface CarModelSpec {
  id: CarModelType;
  code: string;
  name: string;
  uzbekName: string;
  drawingRef: string;
  lengthM: number;
  widthM: number;
  roofHeightM: number;
  pantographMaxM?: number;
  seatsLabel: string;
  seatCount: number;
  foldingSeats: number;
  vestibuleDoors: string[];
  svnCabinetLocation: string;
  cameras: { position: string; code: string; role: string }[];
  highlights: string[];
}

export interface SvnCabinetItem {
  equipment: string;
  uzbekEquipment: string;
  factoryCode: string;
  notes: string;
}

export interface IntegrationStage {
  stage: number;
  title: string;
  action: string;
  procurement: string;
}

export interface StationSpec {
  id: 'central' | 'suburban';
  name: string;
  subtitle: string;
  trackProgress: number; // Normalized 0..1 position along main track loop
  platformLengthM: number;
  platformHeightM: number;
  platformSide: 'left' | 'right'; // Which side of the train opens at this station
  interiorFeatures: string[];
  architectureSummary: string;
}

export interface TourStop {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  description: string;
  pdfReference: string;
  mode: 'world' | 'station' | 'train';
  targetId?: string;
  /** Camera position in world coordinates (or offset relative to focused train car if followTrain is true) */
  cameraPos: [number, number, number];
  /** Look-at target in world coordinates (or offset relative to focused train car if followTrain is true) */
  lookAt: [number, number, number];
  followCarIndex?: number;
  openDoors?: 'none' | 'left' | 'right' | 'both';
  cutaway?: boolean;
  showSvnCones?: boolean;
  pauseTrain?: boolean;
  snapTrainToStation?: 'central' | 'suburban';
  durationSec: number;
}

export const PDF_ASSET_PATH = '/assets/aistudio/EP3D_SVN_uzbekcha_texnik_qollanma_8fad8d37.pdf';

export const TRACK_SPEC = {
  gaugeM: 1.52, // 1520 mm broad gauge (Uzbekistan / CIS standard)
  railHeadHeightM: 0.18,
  ballastHeightM: 0.34,
  sleeperSpacingM: 0.72,
  catenaryContactHeightM: 6.15, // Within 5.072m - 7.105m EP3D pantograph envelope (Page 6)
  catenaryMessengerHeightM: 7.25,
  doubleTrackCenterOffsetM: 4.6, // Standard double-track center-to-center spacing
  consistOrder: ['head', 'motor', 'trailer', 'head'] as CarModelType[],
  consistNumbers: ['0137-01', '0137-02', '0137-03', '0137-09'],
  couplerGapM: 0.36,
};

export const CAR_SPECS: Record<CarModelType, CarModelSpec> = {
  head: {
    id: 'head',
    code: '62-382-01',
    name: 'Head Car',
    uzbekName: 'Бош вагон',
    drawingRef: 'Drawings 1.3.1 & 2.5.2.7 (pp. 3, 5)',
    lengthM: 22.798,
    widthM: 3.48,
    roofHeightM: 4.264,
    seatsLabel: '61 + 6 folding',
    seatCount: 61,
    foldingSeats: 6,
    vestibuleDoors: ['НПСД1', 'НПСД2', 'НПСД3', 'НПСД4'],
    svnCabinetLocation: 'Vestibule 2 (Тамбур 2)',
    cameras: [
      { position: 'Pos 1', code: 'ТТСК.465000.082', role: 'Vestibule 1 & 2 door-zone monitoring' },
      { position: 'Pos 2', code: 'ТТСК.465000.083', role: 'Passenger saloon wide overview' },
      { position: 'Pos 3', code: 'ТТСК.465000.085', role: 'Saloon / vestibule threshold' },
      { position: 'Pos 4', code: 'ТТСК.465000.081', role: 'Forward track & cab exterior' },
      { position: 'Pos 7', code: 'ТТСК.465000.086', role: 'Driver cab interior' },
      { position: 'Roof', code: 'ТТСК.465000.000-69; -71', role: 'Exterior side/roof platform view' },
    ],
    highlights: [
      'Aerodynamic sloped cab with panoramic glazing & ДС-1 display (КЖИС.469535.035-06)',
      'Wheelchair lift (подъемник), folding ramp (аппарель) & accessible lavatory near Vestibule 1',
      'Roof KLUВ-U radio antennas (АЛМ/2.130, АЛ2/160, АЛ3/800) & climate HVAC module',
      'Factory SVN equipment rack installed in Vestibule 2 (Source: 382.00.00.000 РЭ, p. 29)',
    ],
  },
  motor: {
    id: 'motor',
    code: '62-382-02',
    name: 'Motor Car',
    uzbekName: 'Моторли вагон',
    drawingRef: 'Drawings 1.3.1а & 2.5.2.6 (pp. 4, 6)',
    lengthM: 22.056,
    widthM: 3.48,
    roofHeightM: 4.264,
    pantographMaxM: 7.105,
    seatsLabel: '116 seats',
    seatCount: 116,
    foldingSeats: 0,
    vestibuleDoors: ['НПСД1', 'НПСД2', 'НПСД3', 'НПСД4'],
    svnCabinetLocation: 'Vestibule 2 (Тамбур 2)',
    cameras: [
      { position: 'Vestibule', code: 'ТТСК.465000.082', role: 'Entry/exit door counting zone' },
      { position: 'Saloon', code: 'ТТСК.465000.084', role: 'Central 3+3 seating bay corridor' },
      { position: 'Threshold', code: 'ТТСК.465000.085', role: 'Vestibule-to-saloon portal' },
    ],
    highlights: [
      '25 kV AC asymmetric roof pantograph (5,072 mm lowered / 7,105 mm max working height)',
      'Roofline brake resistor banks, ceramic insulators & high-voltage busbar',
      'High-capacity 116-seat commuter saloon in symmetric 3+3 facing bays',
      'Fire/smoke detectors (ДТГА.425238.008) separately mapped from SVN optical cameras',
    ],
  },
  trailer: {
    id: 'trailer',
    code: '62-382-03',
    name: 'Trailer Car',
    uzbekName: 'Моторсиз вагон',
    drawingRef: 'Drawing 1.3.1б (p. 7)',
    lengthM: 22.056,
    widthM: 3.48,
    roofHeightM: 4.264,
    seatsLabel: '116 seats',
    seatCount: 116,
    foldingSeats: 0,
    vestibuleDoors: ['НПСД1', 'НПСД2', 'НПСД3', 'НПСД4'],
    svnCabinetLocation: 'Vestibule 2 (Тамбур 2)',
    cameras: [
      { position: 'Vestibule', code: 'ТТСК.465000.082 (ref)', role: 'Standard vestibule mounting envelope' },
      { position: 'Saloon', code: 'ТТСК.465000.084 (ref)', role: 'Full-length commuter cabin coverage' },
    ],
    highlights: [
      'Unpowered intermediate passenger coach with clean streamlined roof & dual HVAC pods',
      '116-seat ergonomic layout identical to Motor Car passenger zone',
      'Underframe auxiliary compressor, brake reservoirs & battery bank assemblies',
      'Factory-designated Vestibule 2 SVN cabinet bay (p. 29)',
    ],
  },
};

export const SVN_CABINET_COMPONENTS: SvnCabinetItem[] = [
  {
    equipment: 'Network Video Recorder (NVR)',
    uzbekEquipment: 'Видеорегистратор',
    factoryCode: 'ТТСК.465000.047',
    notes: 'Primary archive unit for onboard camera streams (pp. 200–201)',
  },
  {
    equipment: 'Ethernet Network Switch',
    uzbekEquipment: 'Тармоқ коммутатори',
    factoryCode: 'ТТСК.465000.019',
    notes: 'Inter-car backbone & SVN cabinet Ethernet routing',
  },
  {
    equipment: 'PoE Camera Switch',
    uzbekEquipment: 'PoE коммутатор',
    factoryCode: 'ТТСК.465000.053',
    notes: 'Power-over-Ethernet supply to door & saloon cameras',
  },
  {
    equipment: 'Power Supply Unit',
    uzbekEquipment: 'Электр таъминоти манбаи',
    factoryCode: 'ТТСК.560000.016',
    notes: 'Regulated onboard DC supply for SVN hardware',
  },
  {
    equipment: 'Voltage Converter',
    uzbekEquipment: 'Кучланиш ўзгартиргич',
    factoryCode: 'ТТСК.560000.015',
    notes: 'Isolated traction-to-electronics voltage conversion',
  },
  {
    equipment: 'Circuit Breaker',
    uzbekEquipment: 'Автоматик ўчиргич',
    factoryCode: 'ABB S201M-B6UC',
    notes: 'DIN-rail B6UC overcurrent protection',
  },
  {
    equipment: 'Onboard LTE Router',
    uzbekEquipment: 'LTE роутер',
    factoryCode: 'Icomera (in drawing)',
    notes: 'Wireless telemetry / dispatch server uplink (verified per consist)',
  },
];

export const INTEGRATION_WORKFLOW: IntegrationStage[] = [
  {
    stage: 1,
    title: 'Native Counting Audit',
    action: 'Verify factory passenger-counting module & active license on consists 0137, 0152, 0153.',
    procurement: 'None initially',
  },
  {
    stage: 2,
    title: 'Archive AI Trial',
    action: 'Run entry/exit counting tests on authorized DAV / exported door-zone video samples.',
    procurement: 'Existing workstation',
  },
  {
    stage: 3,
    title: 'Authorized Video Stream',
    action: 'Use manufacturer-approved read-only interface (RTSP / ONVIF / API / SDK check).',
    procurement: 'Post-trial only',
  },
  {
    stage: 4,
    title: 'Onboard Rail Integration',
    action: 'Deploy rail-certified AI edge module with approved electrical & network schematics.',
    procurement: 'Approved hardware only',
  },
];

export const STATIONS: StationSpec[] = [
  {
    id: 'central',
    name: 'Toshkent Markaziy',
    subtitle: 'Central Hub Terminal · High-Level Platform',
    trackProgress: 0.0,
    platformLengthM: 108,
    platformHeightM: 1.12,
    platformSide: 'right',
    architectureSummary:
      'Grand steel-and-glass vaulted concourse hall with travertine colonnades, elevated skylight ribs, dual-sided high-level platforms aligned to EP3D plug-sliding doors, and full passenger amenities.',
    interiorFeatures: [
      'Vaulted skylight concourse hall with acoustic steel trusses',
      'Ticket office pavilion, automated fare turnstiles & live LED timetable wall',
      'Timber & brushed-steel waiting benches with platform yellow tactile edges',
      'Direct level boarding aligned with EP3D НПСД1 / НПСД4 exterior doors',
    ],
  },
  {
    id: 'suburban',
    name: 'Chilonzor Depot',
    subtitle: 'Suburban Terminal & SVN Dispatch Relay',
    trackProgress: 0.5,
    platformLengthM: 102,
    platformHeightM: 1.12,
    platformSide: 'right',
    architectureSummary:
      'Contemporary cantilevered steel-and-timber commuter station paired with an enclosed glass passenger pavilion, rolling-stock inspection siding, and LTE dispatch relay mast.',
    interiorFeatures: [
      'Glazed commuter waiting lounge with route map & real-time passenger counter board',
      'Cantilevered architectural canopy with warm cedar soffit and linear LED strips',
      'Adjacent EP3D rolling-stock inspection spur & catenary switch portal',
      'Trackside LTE dispatch tower illustrating the Page 8 station-count uplink',
    ],
  },
];

export const TOUR_STOPS: TourStop[] = [
  {
    id: 'overview',
    stepNumber: 1,
    title: '1520 mm Electrified Railway Network',
    subtitle: 'System Overview · Double-Track Broad Gauge',
    description:
      'Explore the complete 1520 mm broad-gauge double-track loop powered by 25 kV AC overhead catenary. The 4-car EP3D-0137 consist (Head + Motor + Trailer + Head) runs smoothly between Toshkent Markaziy and Chilonzor Depot.',
    pdfReference: 'EP3D / 62-382 Technical Manual · pp. 1, 5–7',
    mode: 'world',
    cameraPos: [58, 22, 14],
    lookAt: [4, 3.5, 44],
    openDoors: 'none',
    cutaway: false,
    showSvnCones: false,
    pauseTrain: false,
    durationSec: 11,
  },
  {
    id: 'central-interior',
    stepNumber: 2,
    title: 'Toshkent Markaziy — Concourse Interior',
    subtitle: 'Station Architecture & Passenger Hall',
    description:
      'Step inside the Central Station concourse beneath the arched steel-and-glass skylight trusses. Inspect the ticket office pavilion, glowing departure timetable board, fare turnstiles, and oak waiting benches.',
    pdfReference: 'Station Interior Walkthrough · Central Hub',
    mode: 'station',
    targetId: 'central',
    cameraPos: [-18, 4.3, 61.5],
    lookAt: [14, 3.8, 56.8],
    openDoors: 'none',
    cutaway: false,
    showSvnCones: false,
    pauseTrain: false,
    durationSec: 11,
  },
  {
    id: 'platform-doors',
    stepNumber: 3,
    title: 'Plug-Sliding Doors (НПСД1–НПСД4) in Action',
    subtitle: 'Central Platform · Automated Boarding Cycle',
    description:
      'Watch the EP3D-0137 arrive flush with the 1,120 mm high-level platform. Exterior plug-sliding doors pop outward first, then glide open along the body rail while passengers board through Vestibules 1 and 2.',
    pdfReference: 'Drawings 1.3.1 / 1.3.1а · Exterior Doors НПСД1–НПСД4',
    mode: 'train',
    followCarIndex: 0,
    cameraPos: [1.5, 2.9, 5.4],
    lookAt: [-7.5, 2.3, 1.4],
    openDoors: 'right',
    cutaway: false,
    showSvnCones: true,
    pauseTrain: true,
    snapTrainToStation: 'central',
    durationSec: 12,
  },
  {
    id: 'head-car-cab',
    stepNumber: 4,
    title: 'Head Car (Бош вагон) & ДС-1 Monitor',
    subtitle: '22,798 mm Length · 61 + 6 Folding Seats',
    description:
      'Inspect the aerodynamic Head Car nose, panoramic driver cab with the assistant driver’s ДС-1 CCTV monitor (КЖИС.469535.035-06), forward camera ТТСК.465000.081, and accessible wheelchair lift zone in Vestibule 1.',
    pdfReference: 'Drawing 2.5.2.7 (p. 3) & Drawing 1.3.1 (p. 5)',
    mode: 'train',
    followCarIndex: 0,
    cameraPos: [16.5, 4.2, -9.8],
    lookAt: [5.5, 2.2, 0],
    openDoors: 'both',
    cutaway: true,
    showSvnCones: true,
    pauseTrain: true,
    snapTrainToStation: 'central',
    durationSec: 11,
  },
  {
    id: 'svn-cabinet',
    stepNumber: 5,
    title: 'Vestibule 2 — SVN Equipment Cabinet',
    subtitle: 'Шкаф СВН · Factory Passenger Counting Core',
    description:
      'Per 382.00.00.000 РЭ (p. 29), every Head, Motor, and Trailer car houses its SVN rack in Vestibule 2: NVR ТТСК.465000.047, PoE switch 053, ABB breaker, and Icomera LTE router feeding door-zone optical cameras.',
    pdfReference: 'Drawing 1.3.2.13 — Шкаф «СВН» (p. 2)',
    mode: 'train',
    followCarIndex: 0,
    cameraPos: [-5.5, 6.2, -7.8],
    lookAt: [-9.2, 2.2, -0.4],
    openDoors: 'both',
    cutaway: true,
    showSvnCones: true,
    pauseTrain: true,
    snapTrainToStation: 'central',
    durationSec: 12,
  },
  {
    id: 'motor-car',
    stepNumber: 6,
    title: 'Motor Car (Моторли вагон) & 25 kV Pantograph',
    subtitle: '22,056 mm Length · 116 Seats (3+3 Bays)',
    description:
      'Examine the asymmetric 25 kV AC pantograph contacting the overhead wire, rooftop resistor grids, and the high-capacity 116-seat commuter interior covered by saloon cameras ТТСК.465000.084 and door cameras 082.',
    pdfReference: 'Drawing 2.5.2.6 (p. 4) & Drawing 1.3.1а (p. 6)',
    mode: 'train',
    followCarIndex: 1,
    cameraPos: [8.5, 6.5, -13.2],
    lookAt: [0, 3.0, 0],
    openDoors: 'both',
    cutaway: false,
    showSvnCones: true,
    pauseTrain: true,
    snapTrainToStation: 'central',
    durationSec: 11,
  },
  {
    id: 'suburban-terminal',
    stepNumber: 7,
    title: 'Chilonzor Depot & Dispatch Pipeline',
    subtitle: 'Suburban Interior Lounge · Station-to-Server Telemetry',
    description:
      'Conclude at the Chilonzor Suburban Terminal pavilion. Step past the glazed commuter waiting hall and trackside LTE dispatch relay tower that aggregates per-station boarding counts without disturbing native train systems.',
    pdfReference: 'Page 8 — Low-Cost SVN Integration Architecture',
    mode: 'station',
    targetId: 'suburban',
    cameraPos: [15.5, 4.4, -56.2],
    lookAt: [-5, 3.5, -59.5],
    openDoors: 'none',
    cutaway: false,
    showSvnCones: false,
    pauseTrain: false,
    durationSec: 11,
  },
];
