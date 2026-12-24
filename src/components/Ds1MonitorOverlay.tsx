import { X, Video, Users, BarChart3 } from 'lucide-react';
import type { RailwayTelemetrySnapshot } from '../railway/RailwayEngine';
import type { UiStrings } from '../i18n/translations';

interface Ds1MonitorOverlayProps {
  open: boolean;
  onClose: () => void;
  telemetry: RailwayTelemetrySnapshot;
  strings: UiStrings;
  onOpenSvnAnalytics: () => void;
}

export function Ds1MonitorOverlay({
  open,
  onClose,
  telemetry,
  strings,
  onOpenSvnAnalytics,
}: Ds1MonitorOverlayProps) {
  if (!open) return null;

  const npsd1 = telemetry.perDoorCounts.find((d) => d.doorCode === 'НПСД1');
  const npsd2 = telemetry.perDoorCounts.find((d) => d.doorCode === 'НПСД2');
  const npsd3 = telemetry.perDoorCounts.find((d) => d.doorCode === 'НПСД3');
  const npsd4 = telemetry.perDoorCounts.find((d) => d.doorCode === 'НПСД4');

  const rOpen = telemetry.rightDoorsProgress;
  const lOpen = telemetry.leftDoorsProgress;
  const occupancyPct = Math.min(100, Math.round((telemetry.onboardPassengers / 409) * 100));

  return (
    <aside
      className="fixed top-16 right-3 sm:top-4 sm:right-4 z-30 w-[min(372px,calc(100vw-1.5rem))] rounded-xl bg-[#0a1019]/95 border border-slate-700/85 shadow-2xl overflow-hidden text-slate-100"
      aria-label="DS-1 live 4-camera CCTV surveillance monitor"
      data-testid="ds1-monitor-overlay"
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#070b12] border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Video className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-xs font-semibold text-white truncate">
              {strings.ds1Title}
            </h2>
            <p className="font-mono-tech text-[10px] text-slate-400 truncate">
              КЖИС.469535.035-06 · NVR ТТСК.465000.047
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close DS-1 CCTV monitor"
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 2x2 Live Camera Quad Grid */}
      <div className="grid grid-cols-2 gap-1.5 p-2 bg-[#06090f]">
        {/* CAM 1: Vestibule 1 Door Counting (082) */}
        <div className="rounded-lg bg-[#0d1624] border border-slate-800 p-2 flex flex-col justify-between min-h-[104px]">
          <div className="flex items-center justify-between text-[10px] font-mono-tech">
            <span className="text-sky-300 font-semibold">CAM 1 · VEST 1</span>
            <span className="text-slate-400">082</span>
          </div>

          <svg viewBox="0 0 120 44" className="w-full h-11 my-1" aria-hidden="true">
            <rect x="2" y="4" width="116" height="36" rx="2" fill="#09111d" stroke="#1e293b" />
            <rect x="10" y="10" width={Math.max(4, 22 - rOpen * 16)} height="24" fill="#38bdf8" fillOpacity="0.35" stroke="#38bdf8" strokeWidth="1" />
            <rect x={36 + rOpen * 16} y="10" width={Math.max(4, 22 - rOpen * 16)} height="24" fill="#38bdf8" fillOpacity="0.35" stroke="#38bdf8" strokeWidth="1" />
            <line x1="8" y1="22" x2="60" y2="22" stroke="#10b981" strokeDasharray="3 2" strokeWidth="1.2" />
            <rect x="68" y="10" width={Math.max(4, 20 - lOpen * 14)} height="24" fill="#64748b" fillOpacity="0.35" stroke="#94a3b8" strokeWidth="1" />
            <rect x={92 + lOpen * 14} y="10" width={Math.max(4, 20 - lOpen * 14)} height="24" fill="#64748b" fillOpacity="0.35" stroke="#94a3b8" strokeWidth="1" />
          </svg>

          <div className="flex items-center justify-between text-[10px] font-mono-tech">
            <span className="text-slate-300">НПСД1/2</span>
            <span className="text-emerald-400">
              +{(npsd1?.boarded ?? 0) + (npsd2?.boarded ?? 0)} / -
              {(npsd1?.alighted ?? 0) + (npsd2?.alighted ?? 0)}
            </span>
          </div>
        </div>

        {/* CAM 2: Passenger Saloon (083 / 084) */}
        <div className="rounded-lg bg-[#0d1624] border border-slate-800 p-2 flex flex-col justify-between min-h-[104px]">
          <div className="flex items-center justify-between text-[10px] font-mono-tech">
            <span className="text-sky-300 font-semibold">CAM 2 · SALOON</span>
            <span className="text-slate-400">083/084</span>
          </div>

          <svg viewBox="0 0 120 44" className="w-full h-11 my-1" aria-hidden="true">
            <rect x="2" y="4" width="116" height="36" rx="2" fill="#09111d" stroke="#1e293b" />
            <line x1="48" y1="39" x2="56" y2="8" stroke="#334155" strokeWidth="1" />
            <line x1="72" y1="39" x2="64" y2="8" stroke="#334155" strokeWidth="1" />
            <rect x="12" y="14" width="28" height="20" rx="2" fill="#1d4ed8" fillOpacity="0.28" stroke="#3b82f6" strokeWidth="0.8" />
            <rect x="80" y="14" width="28" height="20" rx="2" fill="#1d4ed8" fillOpacity="0.28" stroke="#3b82f6" strokeWidth="0.8" />
            <rect x="14" y="34" width={Math.max(8, (occupancyPct / 100) * 92)} height="3" rx="1.5" fill="#10b981" />
          </svg>

          <div className="flex items-center justify-between text-[10px] font-mono-tech">
            <span className="text-slate-300">LOAD {occupancyPct}%</span>
            <span className="text-white">{telemetry.onboardPassengers} pax</span>
          </div>
        </div>

        {/* CAM 3: Vestibule 2 & SVN Rack (082) */}
        <div className="rounded-lg bg-[#0d1624] border border-slate-800 p-2 flex flex-col justify-between min-h-[104px]">
          <div className="flex items-center justify-between text-[10px] font-mono-tech">
            <span className="text-sky-300 font-semibold">CAM 3 · VEST 2</span>
            <span className="text-slate-400">ШКАФ СВН</span>
          </div>

          <svg viewBox="0 0 120 44" className="w-full h-11 my-1" aria-hidden="true">
            <rect x="2" y="4" width="116" height="36" rx="2" fill="#09111d" stroke="#1e293b" />
            <rect x="10" y="10" width={Math.max(4, 22 - rOpen * 16)} height="24" fill="#38bdf8" fillOpacity="0.35" stroke="#38bdf8" strokeWidth="1" />
            <rect x={36 + rOpen * 16} y="10" width={Math.max(4, 22 - rOpen * 16)} height="24" fill="#38bdf8" fillOpacity="0.35" stroke="#38bdf8" strokeWidth="1" />
            <line x1="8" y1="22" x2="60" y2="22" stroke="#10b981" strokeDasharray="3 2" strokeWidth="1.2" />
            <rect x="74" y="8" width="36" height="28" rx="1.5" fill="#1e293b" stroke="#38bdf8" strokeWidth="0.9" />
            <rect x="79" y="13" width="26" height="5" fill="#0f172a" stroke="#10b981" strokeWidth="0.7" />
            <rect x="79" y="21" width="26" height="4" fill="#0f172a" stroke="#38bdf8" strokeWidth="0.7" />
            <rect x="79" y="28" width="26" height="4" fill="#0f172a" stroke="#f59e0b" strokeWidth="0.7" />
          </svg>

          <div className="flex items-center justify-between text-[10px] font-mono-tech">
            <span className="text-slate-300">НПСД3/4</span>
            <span className="text-emerald-400">
              +{(npsd3?.boarded ?? 0) + (npsd4?.boarded ?? 0)} / -
              {(npsd3?.alighted ?? 0) + (npsd4?.alighted ?? 0)}
            </span>
          </div>
        </div>

        {/* CAM 4: Forward Track View (081) */}
        <div className="rounded-lg bg-[#0d1624] border border-slate-800 p-2 flex flex-col justify-between min-h-[104px]">
          <div className="flex items-center justify-between text-[10px] font-mono-tech">
            <span className="text-sky-300 font-semibold">CAM 4 · TRACK</span>
            <span className="text-slate-400">081</span>
          </div>

          <svg viewBox="0 0 120 44" className="w-full h-11 my-1" aria-hidden="true">
            <rect x="2" y="4" width="116" height="36" rx="2" fill="#09111d" stroke="#1e293b" />
            <line x1="2" y1="16" x2="118" y2="16" stroke="#334155" strokeWidth="0.8" />
            <line x1="22" y1="40" x2="56" y2="16" stroke="#cbd5e1" strokeWidth="1.5" />
            <line x1="98" y1="40" x2="64" y2="16" stroke="#cbd5e1" strokeWidth="1.5" />
            <line x1="36" y1="30" x2="84" y2="30" stroke="#475569" strokeWidth="1" />
            <line x1="46" y1="23" x2="74" y2="23" stroke="#475569" strokeWidth="0.9" />
            <text x="8" y="13" fill="#94a3b8" fontSize="6.5" fontFamily="monospace">
              {telemetry.notchLabel}
            </text>
            <text x="74" y="13" fill="#38bdf8" fontSize="6.5" fontFamily="monospace">
              {telemetry.speedKmh} KM/H
            </text>
          </svg>

          <div className="flex items-center justify-between text-[10px] font-mono-tech">
            <span className="text-slate-300 truncate">{telemetry.nextStationName}</span>
            <span className="text-slate-200 shrink-0">{telemetry.distanceToNextM} m</span>
          </div>
        </div>
      </div>

      {/* Live Per-Door SVN Counting Strip + Quick Analytics Link */}
      <div className="px-3 py-2 border-t border-slate-800 bg-[#0b121e] space-y-2">
        <div className="grid grid-cols-4 gap-1.5 text-center font-mono-tech text-[10px]">
          {telemetry.perDoorCounts.map((door) => (
            <div key={door.doorCode} className="rounded bg-[#0f1928] border border-slate-800/90 py-1 px-1">
              <div className="text-slate-400 font-semibold">{door.doorCode}</div>
              <div className="text-emerald-400">+{door.boarded}</div>
              <div className="text-amber-300">-{door.alighted}</div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-[11px] font-mono-tech text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {strings.onboardLabel}: <strong className="text-white">{telemetry.onboardPassengers}</strong>
            </span>
          </span>
          <span>
            {strings.shiftSvnLabel}: <strong className="text-sky-300">{telemetry.totalSvnCounted}</strong>
          </span>
        </div>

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
