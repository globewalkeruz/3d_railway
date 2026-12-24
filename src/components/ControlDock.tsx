import {
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  DoorOpen,
  DoorClosed,
  Eye,
  Video,
  Sun,
  Sunset,
  Moon,
  CloudRain,
  CloudFog,
  Compass,
  TrainFront,
  Building2,
  Map,
  Gauge,
  Footprints,
  Volume2,
  VolumeX,
  Crosshair,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  CAR_SPECS,
  TOUR_STOPS,
  type CarModelType,
} from '../railway/ep3dSpecs';
import type { ThrottleNotch } from '../railway/cabPhysics';
import type {
  DriveMode,
  LightingPreset,
  RailwayTelemetrySnapshot,
  StationFocusView,
  WeatherMode,
} from '../railway/RailwayEngine';
import type { UiStrings } from '../i18n/translations';

export type DockTab = 'operations' | 'models' | 'stations' | 'tour';

const NOTCH_OPTIONS: { notch: ThrottleNotch; short: string; kind: 'emerg' | 'brake' | 'coast' | 'power' }[] = [
  { notch: -3, short: 'EM', kind: 'emerg' },
  { notch: -2, short: 'B2', kind: 'brake' },
  { notch: -1, short: 'B1', kind: 'brake' },
  { notch: 0, short: '0', kind: 'coast' },
  { notch: 1, short: 'P1', kind: 'power' },
  { notch: 2, short: 'P2', kind: 'power' },
  { notch: 3, short: 'P3', kind: 'power' },
  { notch: 4, short: 'P4', kind: 'power' },
];

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  selectedCar: CarModelType;
  onSelectCar: (car: CarModelType) => void;
  selectedStationView: StationFocusView;
  onSelectStationView: (view: StationFocusView) => void;
  telemetry: RailwayTelemetrySnapshot;
  strings: UiStrings;
  cruiseKmh: number;
  onCruiseKmhChange: (kmh: number) => void;
  onSetDriveMode: (mode: DriveMode) => void;
  onSetThrottleNotch: (notch: ThrottleNotch) => void;
  onSoundHorn: () => void;
  onToggleAudio: () => void;
  onTogglePause: () => void;
  onToggleAutoStop: () => void;
  onFocusOverview: () => void;
  onFocusChase: () => void;
  onEnterCabView: () => void;
  onEnterAisleWalk: (carIndex?: number) => void;
  onSetDoors: (side: 'left' | 'right' | 'both', open: boolean) => void;
  onToggleCutaway: () => void;
  onToggleSvnCones: () => void;
  onToggleHotspots: () => void;
  onClearHotspot: () => void;
  onSetLighting: (preset: LightingPreset) => void;
  onSetWeather: (mode: WeatherMode) => void;
  onStartTour: () => void;
  onToggleTourPlay: () => void;
  onTourStep: (index: number) => void;
  onExitTour: () => void;
}

export function ControlDock({
  collapsed,
  onToggleCollapse,
  activeTab,
  onTabChange,
  selectedCar,
  onSelectCar,
  selectedStationView,
  onSelectStationView,
  telemetry,
  strings,
  cruiseKmh,
  onCruiseKmhChange,
  onSetDriveMode,
  onSetThrottleNotch,
  onSoundHorn,
  onToggleAudio,
  onTogglePause,
  onToggleAutoStop,
  onFocusOverview,
  onFocusChase,
  onEnterCabView,
  onEnterAisleWalk,
  onSetDoors,
  onToggleCutaway,
  onToggleSvnCones,
  onToggleHotspots,
  onClearHotspot,
  onSetLighting,
  onSetWeather,
  onStartTour,
  onToggleTourPlay,
  onTourStep,
  onExitTour,
}: ControlDockProps) {
  const currentTourStop = TOUR_STOPS[telemetry.tourIndex] ?? TOUR_STOPS[0];
  const carSpec = CAR_SPECS[selectedCar];
  const doorsOpen = telemetry.rightDoorsProgress > 0.45 || telemetry.leftDoorsProgress > 0.45;
  const rightOpen = telemetry.rightDoorsProgress > 0.45;
  const leftOpen = telemetry.leftDoorsProgress > 0.45;
  const selectedCarIndex = selectedCar === 'head' ? 0 : selectedCar === 'motor' ? 1 : 2;

  const doorStatusLabel =
    telemetry.rightDoorsProgress > 0.9 || telemetry.leftDoorsProgress > 0.9
      ? strings.doorsOpen
      : telemetry.rightDoorsProgress > 0.03 || telemetry.leftDoorsProgress > 0.03
        ? strings.doorsMoving
        : strings.doorsClosed;

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[min(960px,95vw)] flex flex-col items-center pointer-events-none">
      {/* Clicked 3D Hardware Hotspot Inspector Strip */}
      {telemetry.selectedHotspot && !collapsed && (
        <div
          className="pointer-events-auto w-full mb-2 rounded-xl bg-[#0e151f]/95 border border-sky-700/80 px-4 py-3 shadow-xl"
          data-testid="hotspot-inspector-bar"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-mono-tech font-semibold text-sky-400">
                  {telemetry.selectedHotspot.factoryCode}
                </span>
                <span aria-hidden="true">·</span>
                <span>{telemetry.selectedHotspot.pdfRef}</span>
              </div>
              <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                {telemetry.selectedHotspot.title}
              </h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {telemetry.selectedHotspot.summary}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onEnterAisleWalk(telemetry.selectedHotspot?.carIndex ?? 0)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
              >
                {strings.walkInside}
              </button>
              <button
                type="button"
                onClick={onClearHotspot}
                aria-label="Close hotspot details"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* First-Person Cab / Aisle Contextual Strip */}
      {(telemetry.cameraViewMode === 'cab' || telemetry.cameraViewMode === 'aisle') &&
        !telemetry.selectedHotspot &&
        !collapsed && (
          <div
            className="pointer-events-auto w-full mb-2 rounded-xl bg-[#0e151f]/95 border border-slate-700/80 px-3.5 py-2 shadow-xl flex flex-wrap items-center justify-between gap-2"
            data-testid="first-person-bar"
          >
            {telemetry.cameraViewMode === 'cab' ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="font-display font-semibold text-white">{strings.cabTitle}</span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="font-mono-tech text-sky-300">{telemetry.notchLabel}</span>
                <span className="hidden sm:inline text-slate-400">
                  {strings.cabHint}
                </span>
                {telemetry.interlockBlocked && (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {strings.interlockWarn}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="font-display font-semibold text-white">{strings.aisleTitle}</span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <div className="flex items-center gap-1">
                  {[
                    { idx: 0, label: '0137-01' },
                    { idx: 1, label: '0137-02' },
                    { idx: 2, label: '0137-03' },
                  ].map((c) => (
                    <button
                      key={c.idx}
                      type="button"
                      onClick={() => onEnterAisleWalk(c.idx)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono-tech font-medium transition-colors ${
                        telemetry.aisleCarIndex === c.idx
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <span className="hidden md:inline text-slate-400">
                  {strings.aisleHint}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onFocusOverview}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
            >
              {strings.exitView}
            </button>
          </div>
        )}

      {/* Guided Tour Narration Caption */}
      {telemetry.tourActive && !collapsed && (
        <div
          className="pointer-events-auto w-full mb-2 rounded-xl bg-[#0e151f]/95 border border-slate-700/80 px-4 py-3 shadow-xl"
          data-testid="tour-caption-bar"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-mono-tech font-semibold text-red-400">
                  {currentTourStop.stepNumber} / {TOUR_STOPS.length}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{currentTourStop.pdfReference}</span>
              </div>
              <h2 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                {currentTourStop.title}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onTourStep(telemetry.tourIndex - 1)}
                aria-label="Previous tour stop"
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleTourPlay}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {telemetry.tourPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>{strings.pauseTour}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>{strings.resumeTour}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onTourStep(telemetry.tourIndex + 1)}
                aria-label="Next tour stop"
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onExitTour}
                className="px-2.5 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors whitespace-nowrap"
              >
                {strings.exit}
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
            {currentTourStop.description}
          </p>
        </div>
      )}

      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? strings.showControls : strings.hideControls}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1 rounded-t-lg bg-[#0e151f]/95 border border-b-0 border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white transition-colors"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>{strings.showControls}</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>{strings.hideControls}</span>
          </>
        )}
      </button>

      {/* Main Unified Bottom Control Dock */}
      {!collapsed && (
        <div
          className="pointer-events-auto w-full rounded-xl bg-[#0e151f]/95 border border-slate-700/80 shadow-2xl overflow-hidden"
          data-testid="control-dock"
        >
          {/* Top Row: Mode Switcher Tabs + Compact Tabular Telemetry */}
          <div className="flex items-center justify-between gap-2 px-2 sm:px-3 py-2 border-b border-slate-800 bg-[#0b1018]">
            <div
              className="flex items-center gap-1 overflow-x-auto max-w-full"
              role="tablist"
              aria-label="Railway explorer modes"
            >
              {(
                [
                  { id: 'operations', label: strings.tabTrack, shortLabel: strings.tabTrackShort, icon: Compass },
                  { id: 'models', label: strings.tabModels, shortLabel: strings.tabModelsShort, icon: TrainFront },
                  { id: 'stations', label: strings.tabStations, shortLabel: strings.tabStationsShort, icon: Building2 },
                  { id: 'tour', label: strings.tabTour, shortLabel: strings.tabTourShort, icon: Map },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={t.label}
                    onClick={() => onTabChange(t.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-red-600 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="sm:hidden">{t.shortLabel}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Clean unboxed tabular telemetry */}
            <div className="hidden sm:flex items-center gap-3 text-xs text-slate-300 font-mono-tech">
              <span>
                <span className="text-slate-400">SPD </span>
                <strong className="text-white">{telemetry.speedKmh} km/h</strong>
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>
                <span className="text-slate-400">НПСД </span>
                <strong className={doorsOpen ? 'text-emerald-400' : 'text-slate-100'}>
                  {doorStatusLabel}
                </strong>
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>
                <span className="text-slate-400">СВН </span>
                <strong className="text-white">{telemetry.onboardPassengers}</strong>
                <span className="text-slate-400"> pax</span>
              </span>
            </div>
          </div>

          {/* Active Tab Controls Row */}
          <div className="px-3 sm:px-4 py-2.5 sm:py-3">
            {activeTab === 'operations' && (
              <div className="space-y-2.5">
                {/* Row 1: Auto vs Manual Cab Drive + Throttle Notches / Auto Cruise */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex rounded-lg bg-[#080d14] p-0.5 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => onSetDriveMode('auto')}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          telemetry.driveMode === 'auto'
                            ? 'bg-slate-100 text-slate-900 font-semibold'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {strings.autoLoop}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetDriveMode('manual')}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          telemetry.driveMode === 'manual'
                            ? 'bg-red-600 text-white font-semibold'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {strings.manualCab}
                      </button>
                    </div>

                    {telemetry.driveMode === 'auto' ? (
                      <>
                        <button
                          type="button"
                          onClick={onTogglePause}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          {telemetry.trainPaused ? (
                            <>
                              <Play className="w-3.5 h-3.5 text-emerald-400" />
                              <span>{strings.run}</span>
                            </>
                          ) : (
                            <>
                              <Pause className="w-3.5 h-3.5 text-amber-400" />
                              <span>{strings.hold}</span>
                            </>
                          )}
                        </button>

                        <label className="flex items-center gap-2 px-1.5 text-xs text-slate-300">
                          <span className="whitespace-nowrap">{strings.cruise}</span>
                          <input
                            type="range"
                            min={18}
                            max={110}
                            step={2}
                            value={cruiseKmh}
                            onChange={(e) => onCruiseKmhChange(Number(e.target.value))}
                            aria-label="Train cruise speed in kilometers per hour"
                            className="rail-slider w-20 sm:w-24"
                          />
                          <span className="font-mono-tech text-white w-14">{cruiseKmh} km/h</span>
                        </label>

                        <button
                          type="button"
                          onClick={onToggleAutoStop}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                            telemetry.autoStationStops
                              ? 'bg-emerald-950/70 border-emerald-700 text-emerald-200'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300'
                          }`}
                        >
                          {telemetry.autoStationStops ? strings.stopsOn : strings.stopsOff}
                        </button>
                      </>
                    ) : (
                      /* Interactive 8-Notch EP3D Master Controller */
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div
                          className="inline-flex items-center gap-0.5 rounded-lg bg-[#080d14] p-0.5 border border-slate-800"
                          role="group"
                          aria-label="EP3D 8-notch throttle and brake controller"
                        >
                          {NOTCH_OPTIONS.map((opt) => {
                            const active = telemetry.throttleNotch === opt.notch;
                            const activeStyle =
                              opt.kind === 'emerg'
                                ? 'bg-red-600 text-white'
                                : opt.kind === 'brake'
                                  ? 'bg-amber-600 text-white'
                                  : opt.kind === 'power'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-200 text-slate-900';
                            return (
                              <button
                                key={opt.notch}
                                type="button"
                                onClick={() => onSetThrottleNotch(opt.notch)}
                                className={`px-2 py-1 rounded text-[11px] font-mono-tech font-semibold transition-colors whitespace-nowrap ${
                                  active
                                    ? activeStyle
                                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                                }`}
                              >
                                {opt.short}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => onSetDoors('right', !rightOpen)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            rightOpen
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                          }`}
                        >
                          {rightOpen ? <DoorClosed className="w-3.5 h-3.5" /> : <DoorOpen className="w-3.5 h-3.5" />}
                          <span>{rightOpen ? strings.closeDoors : strings.openDoors}</span>
                        </button>

                        <button
                          type="button"
                          onClick={onSoundHorn}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          {strings.horn}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Camera Views: Overview / Chase / Cab View / Walk Aisle */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onFocusOverview}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        telemetry.cameraViewMode === 'orbit'
                          ? 'bg-slate-200 text-slate-900 font-semibold'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {strings.overview}
                    </button>
                    <button
                      type="button"
                      onClick={onFocusChase}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        telemetry.cameraViewMode === 'chase'
                          ? 'bg-slate-200 text-slate-900 font-semibold'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {strings.chase}
                    </button>
                    <button
                      type="button"
                      onClick={onEnterCabView}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        telemetry.cameraViewMode === 'cab'
                          ? 'bg-red-600 text-white font-semibold'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      <Gauge className="w-3.5 h-3.5" />
                      <span>{strings.cabView}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEnterAisleWalk(selectedCarIndex)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        telemetry.cameraViewMode === 'aisle'
                          ? 'bg-sky-600 text-white font-semibold'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      <Footprints className="w-3.5 h-3.5" />
                      <span>{strings.walkAisle}</span>
                    </button>
                  </div>
                </div>

                {/* Row 2: Lighting (Day/Golden/Night), Weather (Clear/Mist/Rain) & Audio */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'daylight', label: strings.day, icon: Sun },
                          { id: 'golden', label: strings.golden, icon: Sunset },
                          { id: 'night', label: strings.night, icon: Moon },
                        ] as const
                      ).map((l) => {
                        const Icon = l.icon;
                        const active = telemetry.lightingPreset === l.id;
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => onSetLighting(l.id)}
                            aria-label={`Set lighting to ${l.label}`}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-slate-100 text-slate-900 font-semibold'
                                : 'bg-slate-800/90 text-slate-300 hover:text-white'
                            }`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{l.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1 pl-2 border-l border-slate-800">
                      {(
                        [
                          { id: 'clear', label: strings.clear, icon: Sun },
                          { id: 'mist', label: strings.mist, icon: CloudFog },
                          { id: 'rain', label: strings.rain, icon: CloudRain },
                        ] as const
                      ).map((w) => {
                        const Icon = w.icon;
                        const active = telemetry.weatherMode === w.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => onSetWeather(w.id)}
                            aria-label={`Set weather to ${w.label}`}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-sky-600 text-white font-semibold'
                                : 'bg-slate-800/90 text-slate-300 hover:text-white'
                            }`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{w.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleAudio}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      telemetry.audioEnabled
                        ? 'bg-emerald-800/80 text-emerald-100'
                        : 'bg-slate-800/90 text-slate-300 hover:text-white'
                    }`}
                  >
                    {telemetry.audioEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span>{telemetry.audioEnabled ? strings.soundOn : strings.soundOff}</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'models' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Car Model Selector */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'head', label: strings.headCar },
                        { id: 'motor', label: strings.motorCar },
                        { id: 'trailer', label: strings.trailerCar },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectCar(m.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          selectedCar === m.id
                            ? 'bg-slate-100 text-slate-900 font-semibold'
                            : 'bg-slate-800 text-slate-300 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Door, Interior Walk, Cutaway, SVN & 3D Hotspots */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEnterAisleWalk(selectedCarIndex)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <Footprints className="w-3.5 h-3.5" />
                      <span>{strings.walkInside}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSetDoors('right', !rightOpen)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        rightOpen
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {rightOpen ? <DoorClosed className="w-3.5 h-3.5" /> : <DoorOpen className="w-3.5 h-3.5" />}
                      <span>{rightOpen ? strings.closeRight : strings.openRight}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSetDoors('left', !leftOpen)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        leftOpen
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {leftOpen ? <DoorClosed className="w-3.5 h-3.5" /> : <DoorOpen className="w-3.5 h-3.5" />}
                      <span>{leftOpen ? strings.closeLeft : strings.openLeft}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleCutaway}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        telemetry.cutawayEnabled
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{strings.cutaway}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleSvnCones}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        telemetry.svnConesVisible
                          ? 'bg-sky-700 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{strings.svnCones}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleHotspots}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        telemetry.hotspotsVisible
                          ? 'bg-emerald-800/80 text-emerald-100'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>{strings.hotspots}</span>
                    </button>
                  </div>
                </div>

                {/* Single-line crisp factory specification readout */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                  <span className="text-slate-200 font-medium">{carSpec.code}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tech">{carSpec.lengthM.toFixed(3)} m × {carSpec.widthM.toFixed(2)} m</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tech">{carSpec.seatsLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{strings.hotspotsHint}</span>
                </div>
              </div>
            )}

            {activeTab === 'stations' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'central-interior', label: strings.centralInterior },
                        { id: 'central-platform', label: strings.centralPlatform },
                        { id: 'suburban-interior', label: strings.suburbanInterior },
                        { id: 'suburban-platform', label: strings.suburbanPlatform },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onSelectStationView(st.id)}
                        className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          selectedStationView === st.id
                            ? 'bg-slate-100 text-slate-900 font-semibold'
                            : 'bg-slate-800 text-slate-300 hover:text-white'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSetDoors('right', !rightOpen)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <DoorOpen className="w-3.5 h-3.5" />
                    <span>{rightOpen ? strings.closePlatDoors : strings.openPlatDoors}</span>
                  </button>
                </div>

                <div className="text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                  {strings.stationsHint}
                </div>
              </div>
            )}

            {activeTab === 'tour' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={telemetry.tourActive ? onToggleTourPlay : onStartTour}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      {telemetry.tourActive && telemetry.tourPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>{strings.pauseTour}</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>{telemetry.tourActive ? strings.resumeTour : strings.startTour}</span>
                        </>
                      )}
                    </button>
                    <span className="text-xs text-slate-400">
                      {strings.tourDesc}
                    </span>
                  </div>
                </div>

                <div className="hidden sm:flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
                  {TOUR_STOPS.map((stop, idx) => {
                    const isCurrent = telemetry.tourActive && telemetry.tourIndex === idx;
                    return (
                      <button
                        key={stop.id}
                        type="button"
                        onClick={() => onTourStep(idx)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          isCurrent
                            ? 'bg-slate-100 text-slate-900 font-semibold'
                            : 'bg-slate-800/90 text-slate-300 hover:text-white hover:bg-slate-700'
                        }`}
                      >
                        {stop.stepNumber}. {stop.title.split('—')[0].split('(')[0].trim()}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
