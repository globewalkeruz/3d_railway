import { useEffect, useRef, useState } from 'react';
import { Box, FileText, Languages, Map as MapIcon, Radio, Video } from 'lucide-react';
import type { CarModelType } from './railway/ep3dSpecs';
import { distributePerDoorCounts } from './railway/cabPhysics';
import {
  computeDispatchSnapshot,
  evaluateVestibuleCameraDiagnostics,
} from './railway/dispatchSystem';
import {
  RailwayEngine,
  type LightingPreset,
  type RailwayTelemetrySnapshot,
  type StationFocusView,
  type WeatherMode,
} from './railway/RailwayEngine';
import { TRANSLATIONS, type AppLang } from './i18n/translations';
import { ControlDock, type DockTab } from './components/ControlDock';
import { DispatchMinimapOverlay } from './components/DispatchMinimapOverlay';
import { Ds1MonitorOverlay } from './components/Ds1MonitorOverlay';
import { SpecModal, type SpecTab } from './components/SpecModal';
import { TashkentRailMap } from './components/TashkentRailMap';

type AppViewMode = 'map' | '3d';

function readInitialLang(): AppLang {
  try {
    const saved = window.localStorage.getItem('ep3d-lang');
    return saved === 'uz' ? 'uz' : 'en';
  } catch {
    return 'en';
  }
}

const INITIAL_TELEMETRY: RailwayTelemetrySnapshot = {
  speedKmh: 0,
  operationalState: 'boarding',
  driveMode: 'auto',
  throttleNotch: 0,
  notchLabel: 'COAST',
  interlockBlocked: false,
  cameraViewMode: 'orbit',
  aisleCarIndex: 0,
  currentStationName: 'Toshkent Markaziy',
  nextStationName: 'Chilonzor Depot',
  distanceToNextM: 266,
  leftDoorsProgress: 0,
  rightDoorsProgress: 0,
  onboardPassengers: 148,
  lastBoarded: 46,
  lastAlighted: 32,
  totalSvnCounted: 1284,
  perDoorCounts: distributePerDoorCounts(46, 32, 'right'),
  tourActive: false,
  tourPlaying: false,
  tourIndex: 0,
  cutawayEnabled: false,
  svnConesVisible: false,
  hotspotsVisible: true,
  selectedHotspot: null,
  trainPaused: false,
  autoStationStops: true,
  lightingPreset: 'daylight',
  weatherMode: 'clear',
  audioEnabled: false,
  focusedCarIndex: null,
  dispatch: computeDispatchSnapshot({
    heroS: 0,
    heroSpeedMs: 0,
    passingS: 230,
    passingSpeedMs: 11.8,
    activeStationId: 'central',
    tripNumber: 1,
  }),
  ridershipHistory: [
    {
      id: 2,
      tripNumber: 1,
      stationId: 'central',
      stationName: 'Toshkent Markaziy',
      timeLabel: '08:12:00',
      boarded: 46,
      alighted: 32,
      onboardAfter: 148,
      activeDoors: 'НПСД1/НПСД3',
      nvrCode: 'ТТСК.465000.047',
    },
    {
      id: 1,
      tripNumber: 1,
      stationId: 'suburban',
      stationName: 'Chilonzor Depot',
      timeLabel: '08:04:00',
      boarded: 38,
      alighted: 24,
      onboardAfter: 134,
      activeDoors: 'НПСД1/НПСД3',
      nvrCode: 'ТТСК.465000.047',
    },
  ],
  cameraDiagnostics: evaluateVestibuleCameraDiagnostics({
    lightingPreset: 'daylight',
    onboardPassengers: 148,
    doorsOpen: false,
  }),
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RailwayEngine | null>(null);

  const [viewMode, setViewMode] = useState<AppViewMode>('map');
  const [lang, setLang] = useState<AppLang>(readInitialLang);
  const [telemetry, setTelemetry] = useState<RailwayTelemetrySnapshot>(INITIAL_TELEMETRY);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('operations');
  const [selectedCar, setSelectedCar] = useState<CarModelType>('head');
  const [selectedStationView, setSelectedStationView] =
    useState<StationFocusView>('central-interior');
  const [cruiseKmh, setCruiseKmh] = useState(56);
  const [specOpen, setSpecOpen] = useState(false);
  const [specInitialTab, setSpecInitialTab] = useState<SpecTab>('cars');
  const [ds1Open, setDs1Open] = useState(false);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const strings = TRANSLATIONS[lang];

  // Top-level listener for Google Maps Platform Demo Key quota events (persists across child unmounts)
  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const handleToggleLang = () => {
    setLang((prev) => {
      const next: AppLang = prev === 'en' ? 'uz' : 'en';
      try {
        window.localStorage.setItem('ep3d-lang', next);
      } catch {
        // Ignore storage restrictions in private contexts
      }
      return next;
    });
  };

  const handleToggleDispatch = () => {
    setDispatchOpen((prev) => {
      const next = !prev;
      if (next) setDs1Open(false);
      return next;
    });
  };

  const handleToggleDs1 = () => {
    setDs1Open((prev) => {
      const next = !prev;
      if (next) setDispatchOpen(false);
      return next;
    });
  };

  const handleOpenSpecModal = (tab: SpecTab) => {
    setSpecInitialTab(tab);
    setSpecOpen(true);
  };

  // Mount Three.js WebGL engine only while in 3D view mode so Google Maps runs at full speed
  useEffect(() => {
    if (viewMode !== '3d') {
      engineRef.current?.dispose();
      engineRef.current = null;
      return;
    }

    const container = canvasMountRef.current;
    if (!container) return;

    try {
      setWebglError(null);
      const engine = new RailwayEngine(container, (snap) => {
        setTelemetry(snap);
      });
      engineRef.current = engine;
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to initialize 3D WebGL railway renderer.',
      );
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [viewMode]);

  // Global keyboard shortcuts: H collapse dock, D toggle Dispatch, M toggle DS-1 CCTV, C Cab View, Escape close overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (specOpen) {
          setSpecOpen(false);
        } else if (dispatchOpen) {
          setDispatchOpen(false);
        } else if (ds1Open) {
          setDs1Open(false);
        } else {
          engineRef.current?.clearSelectedHotspot();
        }
        return;
      }

      if (viewMode !== '3d') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'd' || e.key === 'D') {
        setDispatchOpen((prev) => {
          const next = !prev;
          if (next) setDs1Open(false);
          return next;
        });
      } else if (e.key === 'm' || e.key === 'M') {
        setDs1Open((prev) => {
          const next = !prev;
          if (next) setDispatchOpen(false);
          return next;
        });
      } else if (e.key === 'c' || e.key === 'C') {
        setActiveTab('operations');
        engineRef.current?.enterCabView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, specOpen, dispatchOpen, ds1Open]);

  const handleSelectCar = (car: CarModelType) => {
    setViewMode('3d');
    setSelectedCar(car);
    setActiveTab('models');
    engineRef.current?.focusCarModel(car);
  };

  const handleInspectVestibuleCamera = (car: CarModelType) => {
    setViewMode('3d');
    setSelectedCar(car);
    setActiveTab('models');
    engineRef.current?.inspectVestibuleCamera(car);
  };

  const handleSelectStationView = (view: StationFocusView) => {
    setSelectedStationView(view);
    setActiveTab('stations');
    engineRef.current?.focusStationView(view);
  };

  const handleTabChange = (tab: DockTab) => {
    setActiveTab(tab);
    if (tab === 'models') {
      engineRef.current?.focusCarModel(selectedCar);
    } else if (tab === 'stations') {
      engineRef.current?.focusStationView(selectedStationView);
    }
  };

  const handleCruiseKmh = (kmh: number) => {
    setCruiseKmh(kmh);
    engineRef.current?.setTargetSpeedKmh(kmh);
  };

  const handleLighting = (preset: LightingPreset) => {
    engineRef.current?.setLightingPreset(preset);
  };

  const handleWeather = (mode: WeatherMode) => {
    engineRef.current?.setWeatherMode(mode);
  };

  const handleTourStep = (index: number) => {
    setActiveTab('tour');
    if (!telemetry.tourActive) {
      engineRef.current?.startTour(index);
    } else {
      engineRef.current?.goToTourStep(index);
    }
  };

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#0e141b] select-none"
      data-testid="railway-app-root"
      data-view-mode={viewMode}
      data-lang={lang}
      data-mode={activeTab}
      data-camera-mode={telemetry.cameraViewMode}
      data-drive-mode={telemetry.driveMode}
      data-lighting={telemetry.lightingPreset}
      data-weather={telemetry.weatherMode}
      data-dispatch-open={dispatchOpen ? 'true' : 'false'}
      data-tour-active={telemetry.tourActive ? 'true' : 'false'}
      data-tour-step={telemetry.tourIndex + 1}
      data-doors-right={telemetry.rightDoorsProgress > 0.45 ? 'open' : 'closed'}
      data-cutaway={telemetry.cutawayEnabled ? 'true' : 'false'}
    >
      {/* Non-intrusive Google Maps Platform Demo Key Quota Banner */}
      {gmpQuotaExceeded && (
        <div
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
          role="alert"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Mode 1: Real-World Tashkent & Tashkent Region 4-Train Google Map */}
      {viewMode === 'map' && (
        <TashkentRailMap
          lang={lang}
          strings={strings}
          onSwitchTo3D={() => setViewMode('3d')}
        />
      )}

      {/* Mode 2: Interactive 3D EP3D Broad-Gauge Railway & Station Explorer */}
      {viewMode === '3d' && (
        <>
          <div
            ref={canvasMountRef}
            className="fixed inset-0 w-full h-full"
            data-testid="railway-canvas-container"
          />

          {webglError && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e141b] p-6">
              <div className="max-w-md rounded-xl bg-[#161f2c] border border-slate-700 p-6 text-center">
                <h1 className="font-display text-lg font-semibold text-white">
                  3D Renderer Unavailable
                </h1>
                <p className="text-sm text-slate-300 mt-2">{webglError}</p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Minimal Top-Left Architectural Header Strip (no backdrop-filter, compact for 390px mobile) */}
      <header
        className={`fixed ${
          gmpQuotaExceeded ? 'top-12' : 'top-3 sm:top-4'
        } left-3 right-3 sm:right-auto sm:left-4 z-30 flex items-center justify-between sm:justify-start gap-1.5 sm:gap-3 px-2.5 sm:px-3.5 py-2 rounded-xl bg-[#0e151f]/95 border border-slate-700/80 shadow-lg max-w-[calc(100vw-1.5rem)]`}
      >
        <div className="min-w-0">
          <h1 className="font-display text-xs sm:text-base font-semibold tracking-tight text-white truncate leading-tight">
            {strings.appTitle}
          </h1>
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-400 font-mono-tech truncate">
            <span>1520 mm</span>
            <span aria-hidden="true">·</span>
            <span>25 kV</span>
            {viewMode === '3d' && (
              <>
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <span className="hidden sm:inline truncate">{telemetry.currentStationName}</span>
              </>
            )}
          </div>
        </div>

        <div className="h-6 w-px bg-slate-700/80 shrink-0 hidden sm:block" aria-hidden="true" />

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Primary View Mode Switcher: Tashkent Google Map <-> 3D Railway */}
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'map' ? '3d' : 'map'))}
            aria-label={viewMode === 'map' ? strings.view3dBtn : strings.mapModeBtn}
            data-testid="view-mode-toggle"
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {viewMode === 'map' ? (
              <>
                <Box className="w-3.5 h-3.5" />
                <span>{strings.view3dBtn}</span>
              </>
            ) : (
              <>
                <MapIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{strings.mapModeBtn}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleLang}
            aria-label="Switch language between English and Uzbek"
            data-testid="lang-toggle-btn"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-mono-tech font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Languages className="w-3.5 h-3.5 text-amber-300" />
            <span>{lang === 'en' ? 'UZ' : 'EN'}</span>
          </button>

          {viewMode === '3d' && (
            <>
              <button
                type="button"
                onClick={handleToggleDispatch}
                aria-label={strings.dispatchBtn}
                data-testid="dispatch-toggle-btn"
                className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  dispatchOpen
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                }`}
              >
                <Radio className="w-3.5 h-3.5 text-emerald-300" />
                <span className="hidden sm:inline">{strings.dispatchBtn}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleDs1}
                aria-label={strings.ds1Btn}
                data-testid="ds1-toggle-btn"
                className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  ds1Open
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                }`}
              >
                <Video className="w-3.5 h-3.5 text-sky-300" />
                <span className="hidden sm:inline">{strings.ds1Btn}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => handleOpenSpecModal('cars')}
            data-testid="spec-open-btn"
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-red-400" />
            <span className="hidden sm:inline">{strings.specBtn}</span>
            <span className="sm:hidden">{strings.specBtnShort}</span>
          </button>
        </div>
      </header>

      {/* 3D-Mode Overlays & Unified Control Dock */}
      {viewMode === '3d' && (
        <>
          <DispatchMinimapOverlay
            open={dispatchOpen}
            onClose={() => setDispatchOpen(false)}
            telemetry={telemetry}
            strings={strings}
            onFocusStation={handleSelectStationView}
            onOpenSvnAnalytics={() => handleOpenSpecModal('ridership')}
          />

          <Ds1MonitorOverlay
            open={ds1Open}
            onClose={() => setDs1Open(false)}
            telemetry={telemetry}
            strings={strings}
            onOpenSvnAnalytics={() => handleOpenSpecModal('ridership')}
          />

          <ControlDock
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((v) => !v)}
            activeTab={activeTab}
            onTabChange={handleTabChange}
            selectedCar={selectedCar}
            onSelectCar={handleSelectCar}
            selectedStationView={selectedStationView}
            onSelectStationView={handleSelectStationView}
            telemetry={telemetry}
            strings={strings}
            cruiseKmh={cruiseKmh}
            onCruiseKmhChange={handleCruiseKmh}
            onSetDriveMode={(mode) => engineRef.current?.setDriveMode(mode)}
            onSetThrottleNotch={(notch) => engineRef.current?.setThrottleNotch(notch)}
            onSoundHorn={() => engineRef.current?.soundHorn()}
            onToggleAudio={() => engineRef.current?.toggleAudio()}
            onTogglePause={() => engineRef.current?.togglePauseTrain()}
            onToggleAutoStop={() => engineRef.current?.toggleAutoStationStops()}
            onFocusOverview={() => engineRef.current?.focusOverview()}
            onFocusChase={() => engineRef.current?.focusChaseTrain()}
            onEnterCabView={() => {
              setActiveTab('operations');
              engineRef.current?.enterCabView();
            }}
            onEnterAisleWalk={(carIdx) => engineRef.current?.enterAisleWalk(carIdx)}
            onSetDoors={(side, open) => engineRef.current?.setDoors(side, open)}
            onToggleCutaway={() => engineRef.current?.setCutaway(!telemetry.cutawayEnabled)}
            onToggleSvnCones={() =>
              engineRef.current?.setSvnConesVisible(!telemetry.svnConesVisible)
            }
            onToggleHotspots={() =>
              engineRef.current?.setHotspotsVisible(!telemetry.hotspotsVisible)
            }
            onClearHotspot={() => engineRef.current?.clearSelectedHotspot()}
            onSetLighting={handleLighting}
            onSetWeather={handleWeather}
            onStartTour={() => {
              setActiveTab('tour');
              engineRef.current?.startTour(0);
            }}
            onToggleTourPlay={() => engineRef.current?.toggleTourPlayPause()}
            onTourStep={handleTourStep}
            onExitTour={() => engineRef.current?.stopTour()}
          />
        </>
      )}

      {/* EP3D / 62-382 Technical Manual, Ridership CSV & Camera Coverage Modal */}
      <SpecModal
        open={specOpen}
        initialTab={specInitialTab}
        onClose={() => setSpecOpen(false)}
        onInspectCar={handleSelectCar}
        onInspectVestibuleCamera={handleInspectVestibuleCamera}
        ridershipHistory={telemetry.ridershipHistory}
        cameraDiagnostics={telemetry.cameraDiagnostics}
        lang={lang}
        strings={strings}
      />
    </main>
  );
}
