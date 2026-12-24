import { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  Play,
  Pause,
  TrainFront,
  Layers,
  Crosshair,
  Box,
  ChevronDown,
  ChevronUp,
  Navigation,
  MapPin,
  AlertCircle,
} from 'lucide-react';
import {
  TASHKENT_MAP_CENTER,
  attachRoutePathToCorridor,
  createInitialRegionalTrains,
  organizeStationsIntoFourCorridors,
  stepRegionalTrain,
  type CorridorId,
  type DiscoveredStation,
  type LatLngPoint,
  type RailCorridor,
  type RegionalTrainState,
} from '../railway/tashkentNetwork';
import type { AppLang, UiStrings } from '../i18n/translations';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
const MAP_LIBRARIES: string[] = ['maps', 'marker', 'places', 'routes'];

interface TashkentNetworkCache {
  key: string;
  stations: DiscoveredStation[];
  corridors: RailCorridor[];
}

// Module-level session cache & in-flight promise prevent duplicate API calls across StrictMode & view switches
let sessionNetworkCache: TashkentNetworkCache | null = null;
let sessionInFlight: { key: string; promise: Promise<TashkentNetworkCache> } | null = null;

function isQuotaError(err: unknown): boolean {
  const msg = String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceeded') ||
    msg.includes('429')
  );
}

function latLngToPoint(loc: google.maps.LatLng | google.maps.LatLngLiteral): LatLngPoint {
  if (typeof (loc as google.maps.LatLng).lat === 'function') {
    const ll = loc as google.maps.LatLng;
    return { lat: ll.lat(), lng: ll.lng() };
  }
  const lit = loc as google.maps.LatLngLiteral;
  return { lat: Number(lit.lat), lng: Number(lit.lng) };
}

async function discoverTashkentRailNetwork(
  placesLib: google.maps.PlacesLibrary,
  routesLib: google.maps.RoutesLibrary,
  initialLang: AppLang,
): Promise<TashkentNetworkCache> {
  const language = initialLang === 'uz' ? 'uz' : 'en';
  const cacheKey = 'tashkent-rail-v1';

  if (sessionNetworkCache && sessionNetworkCache.key === cacheKey) {
    return sessionNetworkCache;
  }
  if (sessionInFlight && sessionInFlight.key === cacheKey) {
    return sessionInFlight.promise;
  }

  const runPromise = (async (): Promise<TashkentNetworkCache> => {
    const collected: DiscoveredStation[] = [];

    const runPlaceQuery = async (
      textQuery: string,
      center: LatLngPoint,
      radius: number,
      includedType?: string,
    ) => {
      try {
        const req: google.maps.places.SearchByTextRequest = {
          textQuery,
          fields: ['id', 'displayName', 'formattedAddress', 'location'],
          locationBias: { center, radius },
          maxResultCount: 16,
          language,
          region: 'UZ',
          ...(includedType ? { includedType } : {}),
        };
        const { places } = await placesLib.Place.searchByText(req);
        if (places && places.length > 0) {
          for (const p of places) {
            if (!p.id || !p.location) continue;
            collected.push({
              id: p.id,
              name: p.displayName ?? 'Railway Station',
              address: p.formattedAddress ?? '',
              location: latLngToPoint(p.location),
            });
          }
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.warn('Places searchByText warning:', err);
      }
    };

    // 2 targeted Places API (New) queries covering Tashkent City + Tashkent Region rail stations
    await runPlaceQuery(
      'railway station Tashkent Uzbekistan',
      { lat: 41.2995, lng: 69.2401 },
      24000,
      'train_station',
    );
    await runPlaceQuery(
      'railway station Tashkent Region Uzbekistan',
      { lat: 41.22, lng: 69.36 },
      50000,
      'train_station',
    );

    // Fallback broader railway text query only if strict type returned < 6 stations
    if (collected.length < 6) {
      await runPlaceQuery(
        'temir yol vokzal Tashkent Uzbekistan',
        { lat: 41.2995, lng: 69.2401 },
        45000,
      );
    }

    const baseCorridors = organizeStationsIntoFourCorridors(collected, TASHKENT_MAP_CENTER);

    // Compute real corridor polylines via modern Routes API (Route.computeRoutes)
    const enrichedCorridors: RailCorridor[] = [];
    for (const corridor of baseCorridors) {
      if (corridor.stations.length < 2) {
        enrichedCorridors.push(corridor);
        continue;
      }

      const origin = corridor.stations[0].location;
      const destination = corridor.stations[corridor.stations.length - 1].location;
      const middleStations = corridor.stations.slice(1, -1);

      let resolvedPath: LatLngPoint[] | null = null;
      let resolvedSource: 'transit' | 'corridor' = 'corridor';

      // Attempt 1: Transit rail route between origin and terminus
      try {
        const transitRes = await routesLib.Route.computeRoutes({
          origin,
          destination,
          travelMode: 'TRANSIT',
          fields: ['path', 'distanceMeters', 'durationMillis'],
        });
        const firstTransit = transitRes.routes?.[0];
        if (firstTransit?.path && firstTransit.path.length >= 2) {
          resolvedPath = firstTransit.path.map((pt) => latLngToPoint(pt));
          resolvedSource = 'transit';
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        // Gracefully continue to corridor fallback if transit timetable unavailable
      }

      // Attempt 2: Corridor route through intermediate discovered stations if transit unavailable
      if (!resolvedPath) {
        try {
          const corridorReq: google.maps.routes.ComputeRoutesRequest = {
            origin,
            destination,
            travelMode: 'DRIVING',
            fields: ['path', 'distanceMeters', 'durationMillis'],
            ...(middleStations.length > 0
              ? {
                  intermediates: middleStations.map((st) => ({
                    location: st.location,
                  })),
                }
              : {}),
          };
          const driveRes = await routesLib.Route.computeRoutes(corridorReq);
          const firstRoute = driveRes.routes?.[0];
          if (firstRoute?.path && firstRoute.path.length >= 2) {
            resolvedPath = firstRoute.path.map((pt) => latLngToPoint(pt));
            resolvedSource = 'corridor';
          }
        } catch (err) {
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          console.warn('Routes computeRoutes fallback warning:', err);
        }
      }

      if (resolvedPath) {
        enrichedCorridors.push(attachRoutePathToCorridor(corridor, resolvedPath, resolvedSource));
      } else {
        enrichedCorridors.push(corridor);
      }
    }

    // Collect deduplicated stations actually placed on the 4 corridors
    const stationMap: Record<string, DiscoveredStation> = {};
    for (const c of enrichedCorridors) {
      for (const s of c.stations) {
        stationMap[s.id] = s;
      }
    }

    const result: TashkentNetworkCache = {
      key: cacheKey,
      stations: Object.values(stationMap),
      corridors: enrichedCorridors,
    };
    sessionNetworkCache = result;
    return result;
  })();

  sessionInFlight = { key: cacheKey, promise: runPromise };
  try {
    return await runPromise;
  } finally {
    if (sessionInFlight?.key === cacheKey) {
      sessionInFlight = null;
    }
  }
}

interface TashkentRailMapProps {
  lang: AppLang;
  strings: UiStrings;
  onSwitchTo3D: () => void;
}

interface InnerMapContentProps {
  lang: AppLang;
  strings: UiStrings;
  showTransitLayer: boolean;
  simPlaying: boolean;
  simSpeed: number;
  selectedTrainId: string | null;
  followSelectedTrain: boolean;
  fitBoundsTrigger: number;
  onSelectTrain: (trainId: string | null, follow?: boolean) => void;
  onCorridorsLoaded: (corridors: RailCorridor[], stations: DiscoveredStation[]) => void;
  onTrainsUpdated: (trains: RegionalTrainState[]) => void;
  onError: (msg: string | null) => void;
  onLoadingChange: (loading: boolean) => void;
}

function TashkentNetworkLayer({
  lang,
  strings,
  showTransitLayer,
  simPlaying,
  simSpeed,
  selectedTrainId,
  followSelectedTrain,
  fitBoundsTrigger,
  onSelectTrain,
  onCorridorsLoaded,
  onTrainsUpdated,
  onError,
  onLoadingChange,
}: InnerMapContentProps) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [corridors, setCorridors] = useState<RailCorridor[]>([]);
  const [stations, setStations] = useState<DiscoveredStation[]>([]);
  const [trains, setTrains] = useState<RegionalTrainState[]>([]);
  const [selectedStation, setSelectedStation] = useState<DiscoveredStation | null>(null);

  // Imperative overlays stored strictly in useRef (never useState)
  const transitLayerRef = useRef<google.maps.TransitLayer | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const hasFetchedRef = useRef(false);
  const corridorsRef = useRef<RailCorridor[]>([]);
  const trainsRef = useRef<RegionalTrainState[]>([]);

  // Store callback props and localized error strings in refs to avoid unstable useEffect dependencies
  const callbacksRef = useRef({
    onCorridorsLoaded,
    onTrainsUpdated,
    onError,
    onLoadingChange,
    mapLoadError: strings.mapLoadError,
    mapNoStationsError: strings.mapNoStationsError,
  });
  callbacksRef.current = {
    onCorridorsLoaded,
    onTrainsUpdated,
    onError,
    onLoadingChange,
    mapLoadError: strings.mapLoadError,
    mapNoStationsError: strings.mapNoStationsError,
  };

  // 1. Toggle official Google Maps TransitLayer (renders existing rail & transit lines)
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!transitLayerRef.current) {
      transitLayerRef.current = new mapsLib.TransitLayer();
    }
    transitLayerRef.current.setMap(showTransitLayer ? map : null);
    return () => {
      transitLayerRef.current?.setMap(null);
    };
  }, [map, mapsLib, showTransitLayer]);

  // 2. Discover real Tashkent & Tashkent Region stations + compute 4 rail corridors once per session
  useEffect(() => {
    if (!map || !placesLib || !routesLib) return;
    if (hasFetchedRef.current) return;

    let cancelled = false;
    callbacksRef.current.onLoadingChange(true);
    callbacksRef.current.onError(null);

    discoverTashkentRailNetwork(placesLib, routesLib, lang)
      .then((network) => {
        if (cancelled) return;
        hasFetchedRef.current = true;
        corridorsRef.current = network.corridors;
        setCorridors(network.corridors);
        setStations(network.stations);

        const initialTrains = createInitialRegionalTrains(network.corridors);
        trainsRef.current = initialTrains;
        setTrains(initialTrains);
        callbacksRef.current.onCorridorsLoaded(network.corridors, network.stations);
        callbacksRef.current.onTrainsUpdated(initialTrains);
        callbacksRef.current.onLoadingChange(false);

        if (network.stations.length === 0) {
          callbacksRef.current.onError(callbacksRef.current.mapNoStationsError);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        // Latch hasFetchedRef so failed requests NEVER auto-retry
        hasFetchedRef.current = true;
        callbacksRef.current.onLoadingChange(false);
        callbacksRef.current.onError(
          err instanceof Error ? err.message : callbacksRef.current.mapLoadError,
        );
      });

    return () => {
      cancelled = true;
    };
  }, [map, placesLib, routesLib]);

  // 3. Render imperative rail corridor Polylines into map (stored in useRef)
  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!map || !mapsLib || corridors.length === 0) return;

    const created: google.maps.Polyline[] = [];
    for (const corridor of corridors) {
      if (corridor.path.length < 2) continue;

      // Dark outer track casing for high contrast over both roadmap and satellite imagery
      const casing = new mapsLib.Polyline({
        path: corridor.path,
        strokeColor: '#0f172a',
        strokeOpacity: 0.85,
        strokeWeight: 7,
        zIndex: 10,
        map,
      });

      // Colored corridor track line
      const inner = new mapsLib.Polyline({
        path: corridor.path,
        strokeColor: corridor.color,
        strokeOpacity: 0.95,
        strokeWeight: 3.5,
        zIndex: 11,
        map,
      });

      created.push(casing, inner);
    }

    polylinesRef.current = created;

    return () => {
      created.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, mapsLib, corridors]);

  // 4. Fit bounds to all discovered Tashkent & Tashkent Region stations on initial load or trigger
  useEffect(() => {
    if (!map || stations.length < 2) return;
    const bounds = new google.maps.LatLngBounds();
    for (const st of stations) {
      bounds.extend(st.location);
    }
    const isCompact = typeof window !== 'undefined' && window.innerWidth < 640;
    map.fitBounds(
      bounds,
      isCompact
        ? { top: 112, right: 24, bottom: 32, left: 24 }
        : { top: 88, right: 380, bottom: 88, left: 48 },
    );
  }, [map, stations, fitBoundsTrigger]);

  // 5. Smooth animation loop advancing all 4 EP3D regional trains along their corridors
  useEffect(() => {
    if (!simPlaying || corridorsRef.current.length === 0) return;

    let rafId = 0;
    let lastTime = performance.now();
    let emitAccum = 0;

    const tick = (now: number) => {
      const dtSec = Math.min((now - lastTime) / 1000, 0.2);
      lastTime = now;

      const activeCorridors = corridorsRef.current;
      const updated = trainsRef.current.map((train) => {
        const corridor = activeCorridors.find((c) => c.id === train.corridorId);
        return corridor ? stepRegionalTrain(train, corridor, dtSec, simSpeed) : train;
      });
      trainsRef.current = updated;

      emitAccum += dtSec;
      if (emitAccum >= 0.085) {
        emitAccum = 0;
        setTrains(updated);
        callbacksRef.current.onTrainsUpdated(updated);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [simPlaying, simSpeed, corridors.length]);

  // 6. Optional camera follow when user tracks a specific train
  useEffect(() => {
    if (!map || !selectedTrainId || !followSelectedTrain) return;
    const train = trains.find((t) => t.id === selectedTrainId);
    if (train) {
      map.panTo(train.position);
    }
  }, [map, selectedTrainId, followSelectedTrain, trains]);

  // Build station-to-corridor lookup dictionary (using Record, never shadowed Map)
  const stationLinesLookup: Record<string, RailCorridor[]> = {};
  for (const corridor of corridors) {
    for (const st of corridor.stations) {
      if (!stationLinesLookup[st.id]) stationLinesLookup[st.id] = [];
      if (!stationLinesLookup[st.id].some((c) => c.id === corridor.id)) {
        stationLinesLookup[st.id].push(corridor);
      }
    }
  }

  return (
    <>
      {/* Real Google Maps Railway Station Markers */}
      {stations.map((station) => {
        const serving = stationLinesLookup[station.id] ?? [];
        const isHub = serving.length >= 2;
        const ringColor = isHub ? '#f8fafc' : serving[0]?.color ?? '#38bdf8';

        return (
          <AdvancedMarker
            key={station.id}
            position={station.location}
            title={station.name}
            zIndex={isHub ? 25 : 20}
            onClick={() => {
              setSelectedStation(station);
              map?.panTo(station.location);
            }}
          >
            <div className="flex flex-col items-center cursor-pointer group">
              <div
                className="flex items-center justify-center rounded-full shadow-md transition-transform group-hover:scale-110"
                style={{
                  width: isHub ? 22 : 14,
                  height: isHub ? 22 : 14,
                  backgroundColor: isHub ? '#dc2626' : '#0f172a',
                  border: `2.5px solid ${ringColor}`,
                }}
              >
                {isHub && <span className="w-2 h-2 rounded-full bg-white" />}
              </div>
              <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#0a1019]/90 border border-slate-700/90 text-[10px] font-medium text-slate-100 whitespace-nowrap shadow">
                {station.name}
              </span>
            </div>
          </AdvancedMarker>
        );
      })}

      {/* 4 Live Moving EP3D Regional Trains */}
      {trains.map((train) => {
        const isSelected = selectedTrainId === train.id;
        return (
          <AdvancedMarker
            key={train.id}
            position={train.position}
            title={`${train.trainCode} · ${train.speedKmh} km/h`}
            zIndex={isSelected ? 50 : 40}
            onClick={() => {
              onSelectTrain(train.id, true);
              map?.panTo(train.position);
              if ((map?.getZoom() ?? 11) < 12) map?.setZoom(12);
            }}
          >
            <div className="flex flex-col items-center cursor-pointer">
              <div
                className={`flex items-center gap-1 px-2 py-1 rounded-lg shadow-xl border text-[11px] font-mono-tech font-bold text-white whitespace-nowrap transition-transform ${
                  isSelected ? 'scale-110 ring-2 ring-white' : 'hover:scale-105'
                }`}
                style={{
                  backgroundColor: train.color,
                  borderColor: '#0a1019',
                }}
              >
                <span
                  className="inline-block"
                  style={{
                    transform: `rotate(${Math.round(train.headingDeg)}deg)`,
                  }}
                  aria-hidden="true"
                >
                  ▲
                </span>
                <span>{train.trainCode.replace('EP3D-', '')}</span>
                <span className="opacity-90 text-[10px]">
                  {train.status === 'boarding' ? 'STOP' : `${train.speedKmh}`}
                </span>
              </div>
            </div>
          </AdvancedMarker>
        );
      })}

      {/* Station Details InfoWindow */}
      {selectedStation && (
        <InfoWindow
          position={selectedStation.location}
          onCloseClick={() => setSelectedStation(null)}
          maxWidth={270}
        >
          <div className="text-slate-900 p-0.5 space-y-1.5 font-sans">
            <div className="font-semibold text-sm leading-tight">{selectedStation.name}</div>
            {selectedStation.address && (
              <div className="text-xs text-slate-600 leading-snug">{selectedStation.address}</div>
            )}
            <div className="flex flex-wrap gap-1 pt-1">
              {(stationLinesLookup[selectedStation.id] ?? []).map((line) => (
                <span
                  key={line.id}
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold text-white"
                  style={{ backgroundColor: line.color }}
                >
                  {line.trainCode}
                </span>
              ))}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapsApiStatusBanner({ strings }: { strings: UiStrings }) {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 max-w-md rounded-xl bg-[#161f2c] border border-amber-600/70 px-4 py-3 text-xs text-amber-100 shadow-2xl flex items-center gap-2">
        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
        <span>{strings.mapLoadError}</span>
      </div>
    );
  }
  return null;
}

export function TashkentRailMap({ lang, strings, onSwitchTo3D }: TashkentRailMapProps) {
  const [providerLang] = useState<'en' | 'uz'>(() => (lang === 'uz' ? 'uz' : 'en'));
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid' | 'terrain'>('roadmap');
  const [showTransitLayer, setShowTransitLayer] = useState(true);
  const [simPlaying, setSimPlaying] = useState(true);
  const [simSpeed, setSimSpeed] = useState(8);
  const [selectedTrainId, setSelectedTrainId] = useState<string | null>(null);
  const [followSelectedTrain, setFollowSelectedTrain] = useState(false);
  const [fitBoundsTrigger, setFitBoundsTrigger] = useState(0);
  const [panelCollapsed, setPanelCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  const [corridors, setCorridors] = useState<RailCorridor[]>([]);
  const [stationCount, setStationCount] = useState(0);
  const [trains, setTrains] = useState<RegionalTrainState[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#0e141b] p-6">
        <div className="max-w-md rounded-xl bg-[#161f2c] border border-slate-700 p-6 text-center space-y-2">
          <h2 className="font-display text-lg font-semibold text-white">
            {strings.mapTitle}
          </h2>
          <p className="text-sm text-slate-300">{strings.mapLoadError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 w-screen h-screen bg-[#0c131d]"
      data-testid="tashkent-google-map-view"
      data-train-count={trains.length}
      data-station-count={stationCount}
    >
      <APIProvider
        apiKey={GOOGLE_MAPS_API_KEY}
        language={providerLang}
        region="UZ"
        libraries={MAP_LIBRARIES}
      >
        <MapsApiStatusBanner strings={strings} />

        {/* Explicit 100% height Google Map with mandatory mapId & attribution override */}
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={TASHKENT_MAP_CENTER}
          defaultZoom={11}
          mapTypeId={mapTypeId}
          gestureHandling="greedy"
          streetViewControl={false}
          fullscreenControl={false}
          mapTypeControl={false}
          style={{ width: '100%', height: '100%' }}
          onClick={() => setFollowSelectedTrain(false)}
        >
          <TashkentNetworkLayer
            lang={lang}
            strings={strings}
            showTransitLayer={showTransitLayer}
            simPlaying={simPlaying}
            simSpeed={simSpeed}
            selectedTrainId={selectedTrainId}
            followSelectedTrain={followSelectedTrain}
            fitBoundsTrigger={fitBoundsTrigger}
            onSelectTrain={(id, follow) => {
              setSelectedTrainId(id);
              setFollowSelectedTrain(Boolean(follow));
            }}
            onCorridorsLoaded={(loadedCorridors, loadedStations) => {
              setCorridors(loadedCorridors);
              setStationCount(loadedStations.length);
            }}
            onTrainsUpdated={setTrains}
            onError={setErrorMsg}
            onLoadingChange={setLoading}
          />
        </GoogleMap>
      </APIProvider>

      {/* Floating Right-Side 4-Train Regional Dispatch Panel */}
      <aside
        className="fixed top-16 right-3 sm:top-4 sm:right-4 z-30 w-[min(340px,calc(100vw-1.5rem))] rounded-xl bg-[#0a1019]/95 border border-slate-700/85 shadow-2xl overflow-hidden text-slate-100"
        aria-label="Tashkent and Tashkent Region 4-train live fleet panel"
        data-testid="tashkent-fleet-panel"
      >
        {/* Panel Header */}
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[#070b12] border-b border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <TrainFront className="w-4 h-4 text-red-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xs font-semibold text-white truncate">
                {strings.mapTitle}
              </h2>
              <p className="font-mono-tech text-[10px] text-slate-400 truncate">
                {loading
                  ? strings.mapLoadingStations
                  : `${trains.length} EP3D · ${stationCount} ${strings.mapStationsLabel}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPanelCollapsed((v) => !v)}
            aria-label={panelCollapsed ? 'Expand fleet panel' : 'Collapse fleet panel'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0"
          >
            {panelCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>

        {!panelCollapsed && (
          <div className="p-2.5 space-y-2.5">
            {errorMsg && (
              <div className="rounded-lg bg-amber-950/70 border border-amber-700/80 px-2.5 py-2 text-[11px] text-amber-200 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 4 Active EP3D Train Cards */}
            <div className="space-y-1.5 max-h-[38vh] sm:max-h-[46vh] overflow-y-auto rail-scroll pr-0.5">
              {trains.map((train) => {
                const corridor = corridors.find((c) => c.id === train.corridorId);
                const isSelected = selectedTrainId === train.id;
                const lineTitle =
                  lang === 'uz' ? corridor?.lineNameUz : corridor?.lineNameEn;

                return (
                  <div
                    key={train.id}
                    className={`rounded-lg border p-2 transition-colors ${
                      isSelected
                        ? 'bg-[#152236] border-sky-500/80'
                        : 'bg-[#0f1726] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTrainId(train.id);
                          setFollowSelectedTrain(true);
                        }}
                        className="flex items-center gap-2 min-w-0 text-left flex-1"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: train.color }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-tech text-xs font-bold text-white">
                              {train.trainCode}
                            </span>
                            <span
                              className={`text-[10px] font-mono-tech ${
                                train.status === 'boarding'
                                  ? 'text-emerald-400'
                                  : 'text-sky-300'
                              }`}
                            >
                              {train.status === 'boarding'
                                ? strings.atStation
                                : `${train.speedKmh} km/h`}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {lineTitle}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={onSwitchTo3D}
                        title={strings.inspectIn3d}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-slate-200 whitespace-nowrap shrink-0"
                      >
                        <Box className="w-3 h-3 text-red-400" />
                        <span>3D</span>
                      </button>
                    </div>

                    <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px] font-mono-tech text-slate-300">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{train.nextStationName}</span>
                      </span>
                      <span className="text-slate-400 shrink-0">
                        {train.onboardPassengers} pax · {train.etaSec}s
                      </span>
                    </div>
                  </div>
                );
              })}

              {!loading && trains.length === 0 && (
                <div className="text-xs text-slate-400 py-3 text-center">
                  {strings.mapNoStationsError}
                </div>
              )}
            </div>

            {/* Fleet Playback & Map Layer Controls */}
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => setSimPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {simPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>{strings.hold}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>{strings.run}</span>
                    </>
                  )}
                </button>

                <div className="inline-flex rounded-lg bg-[#070b12] p-0.5 border border-slate-800">
                  {[
                    { val: 2, label: '2×' },
                    { val: 8, label: '8×' },
                    { val: 20, label: '20×' },
                  ].map((s) => (
                    <button
                      key={s.val}
                      type="button"
                      onClick={() => setSimSpeed(s.val)}
                      className={`px-2 py-1 rounded text-[11px] font-mono-tech font-semibold transition-colors ${
                        simSpeed === s.val
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFollowSelectedTrain(false);
                    setSelectedTrainId(null);
                    setFitBoundsTrigger((n) => n + 1);
                  }}
                  title={strings.mapFitAll}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{strings.mapFitAll}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-1.5">
                <div className="inline-flex rounded-lg bg-[#070b12] p-0.5 border border-slate-800">
                  {(
                    [
                      { id: 'roadmap', label: strings.mapRoadmap },
                      { id: 'hybrid', label: strings.mapSatellite },
                      { id: 'terrain', label: strings.mapTerrain },
                    ] as const
                  ).map((mt) => (
                    <button
                      key={mt.id}
                      type="button"
                      onClick={() => setMapTypeId(mt.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                        mapTypeId === mt.id
                          ? 'bg-sky-600 text-white font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {mt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowTransitLayer((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    showTransitLayer
                      ? 'bg-emerald-950/70 border-emerald-700 text-emerald-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{strings.mapTransitLayer}</span>
                </button>
              </div>

              {selectedTrainId && (
                <button
                  type="button"
                  onClick={() => setFollowSelectedTrain((v) => !v)}
                  className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors ${
                    followSelectedTrain
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>
                    {followSelectedTrain ? strings.mapFollowingTrain : strings.mapFollowTrain}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
