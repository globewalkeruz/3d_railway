import { X, Radio, BarChart3 } from 'lucide-react';
import type { RailwayTelemetrySnapshot, StationFocusView } from '../railway/RailwayEngine';
import type { UiStrings } from '../i18n/translations';

interface DispatchMinimapOverlayProps {
  open: boolean;
  onClose: () => void;
  telemetry: RailwayTelemetrySnapshot;
  strings: UiStrings;
  onFocusStation: (view: StationFocusView) => void;
  onOpenSvnAnalytics: () => void;
}

// Maps world oval coordinates (x in [-116..+116], z in [-58..+58]) to SVG viewBox (340 x 154)
function toSvgX(worldX: number): number {
  return 170 + worldX * 1.3;
}

function toSvgY(worldZ: number): number {
  return 77 + worldZ * 1.15;
}

export function DispatchMinimapOverlay({
  open,
  onClose,
  telemetry,
  strings,
  onFocusStation,
  onOpenSvnAnalytics,
}: DispatchMinimapOverlayProps) {
  if (!open) return null;

  const { dispatch } = telemetry;

  // Build stadium SVG path for a track of straight half-length 64m and radius R
  const buildOvalPath = (rWorld: number) => {
    const rx = rWorld * 1.3;
    const ry = rWorld * 1.15;
    const xL = toSvgX(-64);
    const xR = toSvgX(64);
    const yTop = toSvgY(-rWorld);
    const yBot = toSvgY(rWorld);
    return `M ${xL} ${yBot} L ${xR} ${yBot} A ${rx} ${ry} 0 0 0 ${xR} ${yTop} L ${xL} ${yTop} A ${rx} ${ry} 0 0 0 ${xL} ${yBot} Z`;
  };

  const heroX = toSvgX(dispatch.hero.x);
  const heroY = toSvgY(dispatch.hero.z);
  const passX = toSvgX(dispatch.passing.x);
  const passY = toSvgY(dispatch.passing.z);

  return (
    <aside
      className="fixed top-16 right-3 sm:top-4 sm:right-4 z-30 w-[min(376px,calc(100vw-1.5rem))] rounded-xl bg-[#0a1019]/95 border border-slate-700/85 shadow-2xl overflow-hidden text-slate-100"
      aria-label="Live railway dispatch and 2D route minimap"
      data-testid="dispatch-minimap-overlay"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#070b12] border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-xs font-semibold text-white truncate">
              {strings.dispatchTitle}
            </h2>
            <p className="font-mono-tech text-[10px] text-slate-400 truncate">
              {strings.dispatchSub}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dispatch minimap"
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live 2D SVG Route Minimap */}
      <div className="p-2.5 bg-[#06090f]">
        <svg
          viewBox="0 0 340 154"
          className="w-full h-auto rounded-lg bg-[#0b1320] border border-slate-800/90"
          role="img"
          aria-label="2D twin-track oval railway map with live train positions and signals"
        >
          {/* Subtle dispatch coordinate grid */}
          <line x1="170" y1="6" x2="170" y2="148" stroke="#162235" strokeDasharray="3 3" strokeWidth="0.8" />
          <line x1="8" y1="77" x2="332" y2="77" stroke="#162235" strokeDasharray="3 3" strokeWidth="0.8" />

          {/* Road crossing vertical strip (x = -58) */}
          <line
            x1={toSvgX(-58)}
            y1={toSvgY(26)}
            x2={toSvgX(-58)}
            y2={toSvgY(56)}
            stroke={dispatch.crossingClosed ? '#f59e0b' : '#334155'}
            strokeWidth="4"
          />

          {/* Pedestrian overpass bridge (x = +58) */}
          <line
            x1={toSvgX(58)}
            y1={toSvgY(33)}
            x2={toSvgX(58)}
            y2={toSvgY(50)}
            stroke="#64748b"
            strokeWidth="3.5"
          />

          {/* Outer Main Track 1 (EP3D-0137) & Inner Track 2 (EP3D-0152) */}
          <path d={buildOvalPath(44)} fill="none" stroke="#475569" strokeWidth="2.4" />
          <path d={buildOvalPath(39.4)} fill="none" stroke="#334155" strokeWidth="1.6" strokeDasharray="4 2" />

          {/* Clickable Station 2: Chilonzor Depot (North Straight, z = -44) */}
          <g
            className="cursor-pointer"
            onClick={() => onFocusStation('suburban-platform')}
          >
            <rect
              x={toSvgX(-44)}
              y={toSvgY(-52)}
              width={88 * 1.3}
              height="9"
              rx="2"
              fill="#1e293b"
              stroke="#38bdf8"
              strokeWidth="0.9"
            />
            <text
              x="170"
              y={toSvgY(-54.5)}
              textAnchor="middle"
              fill="#bae6fd"
              fontSize="7.5"
              fontFamily="monospace"
            >
              CHILONZOR DEPOT
            </text>
          </g>

          {/* Clickable Station 1: Toshkent Markaziy (South Straight, z = +44) */}
          <g
            className="cursor-pointer"
            onClick={() => onFocusStation('central-platform')}
          >
            <rect
              x={toSvgX(-50)}
              y={toSvgY(47.5)}
              width={100 * 1.3}
              height="10"
              rx="2"
              fill="#1e293b"
              stroke="#ef4444"
              strokeWidth="0.9"
            />
            <text
              x="170"
              y={toSvgY(62.5)}
              textAnchor="middle"
              fill="#fecaca"
              fontSize="7.5"
              fontFamily="monospace"
            >
              TOSHKENT MARKAZIY
            </text>
          </g>

          {/* 4 Live Automatic Block Signals */}
          {dispatch.signals.map((sig) => (
            <g key={sig.id}>
              <circle
                cx={toSvgX(sig.x)}
                cy={toSvgY(sig.z)}
                r="3.2"
                fill={sig.occupied ? '#ef4444' : '#10b981'}
                stroke="#070b12"
                strokeWidth="1"
              />
            </g>
          ))}

          {/* Passing Express Consist EP3D-0152 (Track 2) */}
          <g>
            <circle cx={passX} cy={passY} r="4.8" fill="#38bdf8" stroke="#070b12" strokeWidth="1.2" />
            <text
              x={passX}
              y={passY - 7}
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="6.5"
              fontFamily="monospace"
              fontWeight="bold"
            >
              0152
            </text>
          </g>

          {/* Hero Consist EP3D-0137 (Track 1) */}
          <g>
            <circle cx={heroX} cy={heroY} r="5.8" fill="#ef4444" stroke="#ffffff" strokeWidth="1.4" />
            <text
              x={heroX}
              y={heroY - 8}
              textAnchor="middle"
              fill="#ffffff"
              fontSize="7"
              fontFamily="monospace"
              fontWeight="bold"
            >
              0137 · {dispatch.hero.speedKmh}
            </text>
          </g>
        </svg>

        {/* Legend & Crossing Status Row */}
        <div className="flex items-center justify-between gap-2 mt-2 px-1 text-[10px] font-mono-tech text-slate-400">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1 text-slate-200">
              <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
              0137
            </span>
            <span className="inline-flex items-center gap-1 text-sky-300">
              <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
              0152
            </span>
            <span className="text-slate-300">
              {strings.tripLabel} #{dispatch.tripNumber}
            </span>
          </div>
          <span className={dispatch.crossingClosed ? 'text-amber-300' : 'text-emerald-400'}>
            {dispatch.crossingClosed ? strings.crossingClosed : strings.crossingClear}
          </span>
        </div>
      </div>

      {/* Live Station Timetable & Quick Analytics Action */}
      <div className="px-3 py-2 border-t border-slate-800 bg-[#0b121e] space-y-1.5">
        {dispatch.timetable.map((row) => {
          const statusText =
            row.status === 'at-station'
              ? strings.atStation
              : row.status === 'approaching'
                ? strings.approaching
                : strings.scheduled;
          const statusColor =
            row.status === 'at-station'
              ? 'text-emerald-400'
              : row.status === 'approaching'
                ? 'text-amber-300'
                : 'text-slate-300';
          return (
            <button
              key={row.stationId}
              type="button"
              onClick={() =>
                onFocusStation(
                  row.stationId === 'central' ? 'central-platform' : 'suburban-platform',
                )
              }
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#101a2a] hover:bg-[#162338] border border-slate-800 text-left transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">{row.stationName}</div>
                <div className={`text-[10px] font-mono-tech ${statusColor}`}>{statusText}</div>
              </div>
              <div className="font-mono-tech text-xs text-sky-300 shrink-0">
                {row.etaSec === 0 ? '00:00' : `ETA ${row.etaSec}s`}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenSvnAnalytics}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors"
        >
          <BarChart3 className="w-3.5 h-3.5 text-sky-400" />
          <span>{strings.openSvnAnalytics}</span>
        </button>
      </div>
    </aside>
  );
}
