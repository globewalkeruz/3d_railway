export type AppLang = 'en' | 'uz';

export interface UiStrings {
  appTitle: string;
  dispatchBtn: string;
  ds1Btn: string;
  specBtn: string;
  specBtnShort: string;
  hideControls: string;
  showControls: string;
  tabTrack: string;
  tabTrackShort: string;
  tabModels: string;
  tabModelsShort: string;
  tabStations: string;
  tabStationsShort: string;
  tabTour: string;
  tabTourShort: string;
  autoLoop: string;
  manualCab: string;
  run: string;
  hold: string;
  cruise: string;
  stopsOn: string;
  stopsOff: string;
  openDoors: string;
  closeDoors: string;
  horn: string;
  overview: string;
  chase: string;
  cabView: string;
  walkAisle: string;
  day: string;
  golden: string;
  night: string;
  clear: string;
  mist: string;
  rain: string;
  soundOn: string;
  soundOff: string;
  headCar: string;
  motorCar: string;
  trailerCar: string;
  walkInside: string;
  openRight: string;
  closeRight: string;
  openLeft: string;
  closeLeft: string;
  cutaway: string;
  svnCones: string;
  hotspots: string;
  hotspotsHint: string;
  centralInterior: string;
  centralPlatform: string;
  suburbanInterior: string;
  suburbanPlatform: string;
  openPlatDoors: string;
  closePlatDoors: string;
  stationsHint: string;
  startTour: string;
  pauseTour: string;
  resumeTour: string;
  exit: string;
  exitView: string;
  tourDesc: string;
  cabTitle: string;
  cabHint: string;
  interlockWarn: string;
  aisleTitle: string;
  aisleHint: string;
  doorsOpen: string;
  doorsMoving: string;
  doorsClosed: string;
  dispatchTitle: string;
  dispatchSub: string;
  tripLabel: string;
  crossingClosed: string;
  crossingClear: string;
  atStation: string;
  approaching: string;
  scheduled: string;
  openSvnAnalytics: string;
  ds1Title: string;
  onboardLabel: string;
  shiftSvnLabel: string;
  specTitle: string;
  specOriginalPdf: string;
  specTabCars: string;
  specTabSvn: string;
  specTabWorkflow: string;
  specTabRidership: string;
  specTabCoverage: string;
  exportCsv: string;
  ridershipIntro: string;
  coverageIntro: string;
  inspectIn3d: string;
  statusOptimal: string;
  statusCheckAngle: string;
  statusLowLight: string;
  mapModeBtn: string;
  view3dBtn: string;
  mapTitle: string;
  mapLoadingStations: string;
  mapStationsLabel: string;
  mapFitAll: string;
  mapRoadmap: string;
  mapSatellite: string;
  mapTerrain: string;
  mapTransitLayer: string;
  mapFollowTrain: string;
  mapFollowingTrain: string;
  mapLoadError: string;
  mapNoStationsError: string;
}

export const TRANSLATIONS: Record<AppLang, UiStrings> = {
  en: {
    appTitle: 'EP3D Railway 3D',
    dispatchBtn: 'Dispatch',
    ds1Btn: 'ДС-1 CCTV',
    specBtn: 'EP3D Spec',
    specBtnShort: 'Spec',
    hideControls: 'Hide Controls',
    showControls: 'Show Controls',
    tabTrack: 'Track & Cab',
    tabTrackShort: 'Cab',
    tabModels: 'Train Models',
    tabModelsShort: 'Models',
    tabStations: 'Stations',
    tabStationsShort: 'Stations',
    tabTour: 'Guided Tour',
    tabTourShort: 'Tour',
    autoLoop: 'Auto Loop',
    manualCab: 'Manual Cab',
    run: 'Run',
    hold: 'Hold',
    cruise: 'Cruise',
    stopsOn: 'Stops: On',
    stopsOff: 'Stops: Off',
    openDoors: 'Open Doors',
    closeDoors: 'Close Doors',
    horn: 'Horn',
    overview: 'Overview',
    chase: 'Chase',
    cabView: 'Cab View',
    walkAisle: 'Walk Aisle',
    day: 'Day',
    golden: 'Golden',
    night: 'Night',
    clear: 'Clear',
    mist: 'Mist',
    rain: 'Rain',
    soundOn: 'Sound On',
    soundOff: 'Sound Off',
    headCar: 'Head Car (Бош)',
    motorCar: 'Motor Car (Моторли)',
    trailerCar: 'Trailer Car (Моторсиз)',
    walkInside: 'Walk Inside',
    openRight: 'Open Right',
    closeRight: 'Close Right',
    openLeft: 'Open Left',
    closeLeft: 'Close Left',
    cutaway: 'Cutaway',
    svnCones: 'SVN Cones',
    hotspots: 'Hotspots',
    hotspotsHint: 'Click glowing cyan markers to inspect cameras, ДС-1 & Шкаф СВН',
    centralInterior: 'Toshkent Concourse Interior',
    centralPlatform: 'Toshkent Platform & Doors',
    suburbanInterior: 'Chilonzor Lounge Interior',
    suburbanPlatform: 'Chilonzor Platform & LTE',
    openPlatDoors: 'Open Platform Doors',
    closePlatDoors: 'Close Platform Doors',
    stationsHint:
      'Drag to look around inside the station halls, scroll to zoom, or use WASD / Arrow keys to walk across the concourse floor and platform.',
    startTour: 'Start Guided Tour',
    pauseTour: 'Pause Tour',
    resumeTour: 'Resume Tour',
    exit: 'Exit',
    exitView: 'Exit View',
    tourDesc: '7-stop narrated tour through tracks, station interiors, doors & SVN cabinets',
    cabTitle: 'EP3D Driver Cab',
    cabHint: 'Drag to look · E / Q notch · Space emerg brake · B horn',
    interlockWarn: 'Close doors to apply traction',
    aisleTitle: 'Inside-Car Walk',
    aisleHint: 'WASD / Arrows walk aisle · Drag to look 360°',
    doorsOpen: 'Open',
    doorsMoving: 'Moving',
    doorsClosed: 'Closed',
    dispatchTitle: 'Live Dispatch & Route Map',
    dispatchSub: '1520 mm Twin Track · Block Signals & Timetable',
    tripLabel: 'Trip',
    crossingClosed: 'Crossing Barriers Down',
    crossingClear: 'Road Crossing Clear',
    atStation: 'Boarding',
    approaching: 'Approaching',
    scheduled: 'En Route',
    openSvnAnalytics: 'SVN Log & Coverage',
    ds1Title: 'ДС-1 CCTV Monitor',
    onboardLabel: 'Onboard',
    shiftSvnLabel: 'Shift SVN',
    specTitle: 'EP3D / 62-382 Technical Manual & SVN Analytics',
    specOriginalPdf: 'Original PDF',
    specTabCars: 'Rolling Stock',
    specTabSvn: 'SVN Cabinet',
    specTabWorkflow: 'Counting Pipeline',
    specTabRidership: 'Ridership Log (CSV)',
    specTabCoverage: 'Camera Coverage',
    exportCsv: 'Export CSV',
    ridershipIntro:
      'Live station-by-station boarding and alighting log captured from onboard NVR (ТТСК.465000.047) per PDF Page 8 dispatch export workflow.',
    coverageIntro:
      'Real-time vestibule doorway camera angle and optical clarity diagnostics per PDF Pages 3–4 & Page 9 commissioning checklist (Item #1).',
    inspectIn3d: 'Inspect 3D',
    statusOptimal: 'Optimal',
    statusCheckAngle: 'Verify Angle',
    statusLowLight: 'Low Light',
    mapModeBtn: 'Tashkent Map',
    view3dBtn: '3D Railway',
    mapTitle: 'Tashkent & Region Rail Fleet',
    mapLoadingStations: 'Discovering Google Maps stations...',
    mapStationsLabel: 'stations',
    mapFitAll: 'Fit All',
    mapRoadmap: 'Map',
    mapSatellite: 'Satellite',
    mapTerrain: 'Terrain',
    mapTransitLayer: 'Rail Layer',
    mapFollowTrain: 'Follow Selected Train',
    mapFollowingTrain: 'Following Train (Click Map to Free)',
    mapLoadError: 'Unable to load Google Maps railway data. Please check your connection or API quota.',
    mapNoStationsError: 'No railway stations returned for this area. Try zooming or reloading.',
  },
  uz: {
    appTitle: 'ЭП3Д Темир йўл 3D',
    dispatchBtn: 'Диспетчер',
    ds1Btn: 'ДС-1 СВН',
    specBtn: 'ЭП3Д Режа',
    specBtnShort: 'Режа',
    hideControls: 'Панелни яшириш',
    showControls: 'Бошқарув панели',
    tabTrack: 'Йўл ва Кабина',
    tabTrackShort: 'Кабина',
    tabModels: 'Вагон турлари',
    tabModelsShort: 'Вагон',
    tabStations: 'Бекатлар',
    tabStationsShort: 'Бекат',
    tabTour: 'Виртуал тур',
    tabTourShort: 'Тур',
    autoLoop: 'Авто-рейс',
    manualCab: 'Қўлда бошқариш',
    run: 'Юриш',
    hold: 'Тўхтатиш',
    cruise: 'Тезлик',
    stopsOn: 'Бекатлар: Ёниқ',
    stopsOff: 'Бекатлар: Ўчиқ',
    openDoors: 'Эшикларни очиш',
    closeDoors: 'Эшикларни ёпиш',
    horn: 'Тифон',
    overview: 'Умумий',
    chase: 'Кузатиш',
    cabView: 'Кабина',
    walkAisle: 'Салонда юриш',
    day: 'Кундуз',
    golden: 'Қуёш ботиши',
    night: 'Тун',
    clear: 'Очиқ',
    mist: 'Туман',
    rain: 'Ёмғир',
    soundOn: 'Овоз ёниқ',
    soundOff: 'Овоз ўчиқ',
    headCar: 'Бош вагон (61+6)',
    motorCar: 'Моторли вагон (116)',
    trailerCar: 'Моторсиз вагон (116)',
    walkInside: 'Ичкарига кириш',
    openRight: 'Ўнг эшик',
    closeRight: 'Ўнгни ёпиш',
    openLeft: 'Чап эшик',
    closeLeft: 'Чапни ёпиш',
    cutaway: 'Кесим',
    svnCones: 'СВН ракурс',
    hotspots: 'Нуқталар',
    hotspotsHint: 'Камералар, ДС-1 ва 2-тамбур Шкаф СВН ни кўриш учун кўк белгиларга босинг',
    centralInterior: 'Тошкент Марказий Зали',
    centralPlatform: 'Тошкент Платформа ва Эшиклар',
    suburbanInterior: 'Чилонзор Кутиш Зали',
    suburbanPlatform: 'Чилонзор Платформа ва LTE',
    openPlatDoors: 'Платформа эшигини очиш',
    closePlatDoors: 'Платформа эшигини ёпиш',
    stationsHint:
      'Бекат ичида айланиш учун сичқонча билан буринг ёки WASD / стрелка тугмалари билан юринг.',
    startTour: 'Турни бошлаш',
    pauseTour: 'Пауза',
    resumeTour: 'Давом этиш',
    exit: 'Чиқиш',
    exitView: 'Кўринишдан чиқиш',
    tourDesc: 'Йўллар, бекат ичи, НПСД эшиклари ва СВН шкафлари бўйича 7 бекатлик тур',
    cabTitle: 'ЭП3Д Машинист кабинаси',
    cabHint: 'Қараш: буриш · E / Q контроллер · Space шошилинч тормоз · B тифон',
    interlockWarn: 'Юриш учун эшикларни ёпинг',
    aisleTitle: 'Вагон салонида юриш',
    aisleHint: 'Юриш: WASD / Стрелка · 360° қараш: сичқонча билан буриш',
    doorsOpen: 'Очиқ',
    doorsMoving: 'Ҳаракатда',
    doorsClosed: 'Ёпиқ',
    dispatchTitle: 'Диспетчер харитаси ва жадвал',
    dispatchSub: '1520 мм икки изли йўл · Светофорлар ва Рейс',
    tripLabel: 'Рейс',
    crossingClosed: 'Шлагбаум туширилган',
    crossingClear: 'Кесишма очиқ',
    atStation: 'Бекатда',
    approaching: 'Яқинлашмоқда',
    scheduled: 'Йўлда',
    openSvnAnalytics: 'СВН ҳисоб ва ракурс',
    ds1Title: 'ДС-1 Видеокузатув дисплейи',
    onboardLabel: 'Салонда',
    shiftSvnLabel: 'Смена СВН',
    specTitle: 'ЭП3Д / 62-382 Техник маълумотнома ва СВН таҳлили',
    specOriginalPdf: 'Асл PDF ҳужжат',
    specTabCars: 'Вагон режалари',
    specTabSvn: 'Шкаф «СВН»',
    specTabWorkflow: 'Ҳисоблаш тизими',
    specTabRidership: 'Бекат ҳисоби (CSV)',
    specTabCoverage: 'Камера ракурси',
    exportCsv: 'CSV юклаб олиш',
    ridershipIntro:
      'Борт видеорегистратори (ТТСК.465000.047) орқали бекат ва рейслар бўйича йўловчиларнинг кириш-чиқиш журнали (8-бет).',
    coverageIntro:
      'Ҳар бир тамбур эшик зонасидаги камера ракурси ва ёритилиш диагностикаси (3–4 ва 9-бет, 1-банд).',
    inspectIn3d: '3D кўриш',
    statusOptimal: 'Соз',
    statusCheckAngle: 'Ракурсни текшириш',
    statusLowLight: 'Ёруғлик паст',
    mapModeBtn: 'Тошкент Харита',
    view3dBtn: '3D Темир йўл',
    mapTitle: 'Тошкент ва вилоят 4 та поезд',
    mapLoadingStations: 'Google Maps бекатлари юкланмоқда...',
    mapStationsLabel: 'бекат',
    mapFitAll: 'Барчаси',
    mapRoadmap: 'Харита',
    mapSatellite: 'Спутник',
    mapTerrain: 'Рельеф',
    mapTransitLayer: 'Темир йўл',
    mapFollowTrain: 'Поездни кузатиш',
    mapFollowingTrain: 'Кузатилмоқда (Эркин қилиш)',
    mapLoadError: 'Google Maps темир йўл маълумотларини юклаб бўлмади.',
    mapNoStationsError: 'Ушбу ҳудуд учун темир йўл бекатлари топилмади.',
  },
};
