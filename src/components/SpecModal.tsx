import { useEffect, useState } from 'react';
import { X, FileText, ExternalLink, Download, Eye } from 'lucide-react';
import {
  CAR_SPECS,
  SVN_CABINET_COMPONENTS,
  INTEGRATION_WORKFLOW,
  TRACK_SPEC,
  PDF_ASSET_PATH,
  type CarModelType,
} from '../railway/ep3dSpecs';
import {
  formatRidershipCsv,
  type RidershipStopRecord,
  type VestibuleCoverageDiagnostic,
} from '../railway/dispatchSystem';
import type { AppLang, UiStrings } from '../i18n/translations';

export type SpecTab = 'cars' | 'svn' | 'workflow' | 'ridership' | 'coverage';

interface SpecModalProps {
  open: boolean;
  initialTab?: SpecTab;
  onClose: () => void;
  onInspectCar: (car: CarModelType) => void;
  onInspectVestibuleCamera: (car: CarModelType) => void;
  ridershipHistory: RidershipStopRecord[];
  cameraDiagnostics: VestibuleCoverageDiagnostic[];
  lang: AppLang;
  strings: UiStrings;
}

export function SpecModal({
  open,
  initialTab = 'cars',
  onClose,
  onInspectCar,
  onInspectVestibuleCamera,
  ridershipHistory,
  cameraDiagnostics,
  lang,
  strings,
}: SpecModalProps) {
  const [tab, setTab] = useState<SpecTab>(initialTab);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const carList = [CAR_SPECS.head, CAR_SPECS.motor, CAR_SPECS.trailer];

  const handleExportCsv = () => {
    const csv = formatRidershipCsv(ridershipHistory);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ep3d-0137-svn-ridership.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spec-modal-title"
      data-testid="spec-modal"
    >
      <div className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-xl bg-[#111822] border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-800">
          <div className="min-w-0">
            <h2 id="spec-modal-title" className="font-display text-base sm:text-lg font-semibold text-white truncate">
              {strings.specTitle}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              382.00.00.000 РЭ (2017) · 1520 mm · 25 kV AC · 0137 / 0152 / 0153
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <a
              href={PDF_ASSET_PATH}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{strings.specOriginalPdf}</span>
              <span className="sm:hidden">PDF</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close technical specifications"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex items-center gap-1 px-4 sm:px-6 pt-3 border-b border-slate-800 bg-[#0d131b] overflow-x-auto">
          {(
            [
              { id: 'ridership', label: strings.specTabRidership },
              { id: 'coverage', label: strings.specTabCoverage },
              { id: 'cars', label: strings.specTabCars },
              { id: 'svn', label: strings.specTabSvn },
              { id: 'workflow', label: strings.specTabWorkflow },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'border-red-500 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto rail-scroll p-5 sm:p-6 space-y-5">
          {tab === 'ridership' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                  {strings.ridershipIntro}
                </p>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  data-testid="export-csv-btn"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{strings.exportCsv}</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#161f2c] text-slate-300 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">{strings.tripLabel}</th>
                      <th className="py-2.5 px-3 font-semibold">{strings.tabStationsShort}</th>
                      <th className="py-2.5 px-3 font-semibold">Time</th>
                      <th className="py-2.5 px-3 font-semibold text-right">+IN</th>
                      <th className="py-2.5 px-3 font-semibold text-right">-OUT</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{strings.onboardLabel}</th>
                      <th className="py-2.5 px-3 font-semibold">Doors</th>
                      <th className="py-2.5 px-3 font-semibold">NVR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200 font-mono-tech">
                    {ridershipHistory.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-800/40">
                        <td className="py-2 px-3 text-slate-400">#{row.tripNumber}</td>
                        <td className="py-2 px-3 font-sans font-medium text-white">{row.stationName}</td>
                        <td className="py-2 px-3 text-slate-300">{row.timeLabel}</td>
                        <td className="py-2 px-3 text-right text-emerald-400">+{row.boarded}</td>
                        <td className="py-2 px-3 text-right text-amber-300">-{row.alighted}</td>
                        <td className="py-2 px-3 text-right text-white font-semibold">{row.onboardAfter}</td>
                        <td className="py-2 px-3 text-sky-300">{row.activeDoors}</td>
                        <td className="py-2 px-3 text-slate-400">{row.nvrCode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'coverage' && (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {strings.coverageIntro}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {cameraDiagnostics.map((diag) => {
                  const statusLabel =
                    diag.status === 'optimal'
                      ? strings.statusOptimal
                      : diag.status === 'check-angle'
                        ? strings.statusCheckAngle
                        : strings.statusLowLight;
                  const statusTone =
                    diag.status === 'optimal'
                      ? 'text-emerald-400'
                      : diag.status === 'check-angle'
                        ? 'text-amber-300'
                        : 'text-sky-300';
                  return (
                    <div
                      key={diag.id}
                      className="rounded-lg bg-[#161f2c] border border-slate-800 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-white">
                              {lang === 'uz' ? diag.carLabelUz : diag.carLabelEn}
                            </div>
                            <div className="text-xs text-slate-400">
                              {lang === 'uz' ? diag.zoneLabelUz : diag.zoneLabelEn}
                            </div>
                          </div>
                          <span className={`font-mono-tech text-xs font-semibold ${statusTone}`}>
                            {statusLabel}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 font-mono-tech text-[11px]">
                          <div>
                            <div className="text-slate-400">Camera</div>
                            <div className="text-sky-300">{diag.cameraCode.replace('ТТСК.465000.', '')}</div>
                          </div>
                          <div>
                            <div className="text-slate-400">Angle / FOV</div>
                            <div className="text-white">{diag.mountAngleDeg}° · {diag.coveragePct}%</div>
                          </div>
                          <div>
                            <div className="text-slate-400">Blind Spot</div>
                            <div className="text-slate-200">{diag.blindSpotCm} cm</div>
                          </div>
                        </div>

                        {/* Optical Clarity Progress Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono-tech">
                            <span className="text-slate-400">{diag.doorsCovered}</span>
                            <span className="text-white">Clarity {diag.clarityScore}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                diag.clarityScore >= 85
                                  ? 'bg-emerald-500'
                                  : diag.clarityScore >= 75
                                    ? 'bg-sky-500'
                                    : 'bg-amber-400'
                              }`}
                              style={{ width: `${diag.clarityScore}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                        <span className="text-slate-400">{diag.pdfRef}</span>
                        <button
                          type="button"
                          onClick={() => {
                            onInspectVestibuleCamera(diag.carType);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-sky-300 font-medium transition-colors"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{strings.inspectIn3d}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'cars' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-slate-800 text-xs">
                <div>
                  <div className="text-slate-400">Track Gauge</div>
                  <div className="font-mono-tech text-sm font-semibold text-white mt-0.5">
                    {Math.round(TRACK_SPEC.gaugeM * 1000)} mm
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Contact Wire Height</div>
                  <div className="font-mono-tech text-sm font-semibold text-white mt-0.5">
                    {TRACK_SPEC.catenaryContactHeightM.toFixed(2)} m
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Exterior Doors</div>
                  <div className="font-mono-tech text-sm font-semibold text-white mt-0.5">
                    НПСД1 – НПСД4
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">SVN Rack Location</div>
                  <div className="text-sm font-semibold text-white mt-0.5">
                    {lang === 'uz' ? '2-сонли тамбур (Барча вагон)' : 'Vestibule 2 (All Cars)'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {carList.map((car) => (
                  <div
                    key={car.id}
                    className="rounded-lg bg-[#161f2c] border border-slate-800 p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div>
                        <div className="text-xs text-slate-400 font-mono-tech">
                          {car.code} · {car.uzbekName}
                        </div>
                        <h3 className="font-display text-base font-semibold text-white mt-0.5">
                          {lang === 'uz' ? car.uzbekName : car.name}
                        </h3>
                        <div className="text-xs text-slate-400 mt-0.5">{car.drawingRef}</div>
                      </div>

                      <dl className="grid grid-cols-2 gap-y-2 text-xs pt-2 border-t border-slate-800">
                        <div>
                          <dt className="text-slate-400">Length</dt>
                          <dd className="font-mono-tech text-slate-100 font-medium">
                            {car.lengthM.toFixed(3)} m
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">Width</dt>
                          <dd className="font-mono-tech text-slate-100 font-medium">
                            {car.widthM.toFixed(2)} m
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">Seating</dt>
                          <dd className="font-mono-tech text-slate-100 font-medium">
                            {car.seatsLabel}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">Roof Height</dt>
                          <dd className="font-mono-tech text-slate-100 font-medium">
                            {car.roofHeightM.toFixed(3)} m
                          </dd>
                        </div>
                      </dl>

                      <ul className="space-y-1.5 text-xs text-slate-300 pt-2 border-t border-slate-800">
                        {car.highlights.map((h) => (
                          <li key={h} className="leading-relaxed">
                            • {h}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onInspectCar(car.id);
                        onClose();
                      }}
                      className="w-full py-2 px-3 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors"
                    >
                      {strings.inspectIn3d}: {lang === 'uz' ? car.uzbekName : car.name}
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'svn' && (
            <div className="space-y-5">
              <div className="text-sm text-slate-300 leading-relaxed">
                Factory Drawing <span className="font-mono-tech text-white">1.3.2.13</span> (Page 2)
                specifies <strong className="text-white">Шкаф «СВН»</strong> installed inside{' '}
                <strong className="text-white">Vestibule 2 (2-сонли тамбур)</strong> across all EP3D cars.
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#161f2c] text-slate-300 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Equipment</th>
                      <th className="py-2.5 px-4 font-semibold">Ускуна (UZ)</th>
                      <th className="py-2.5 px-4 font-semibold">Завод белгиси</th>
                      <th className="py-2.5 px-4 font-semibold">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200">
                    {SVN_CABINET_COMPONENTS.map((row) => (
                      <tr key={row.factoryCode} className="hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-medium text-white">{row.equipment}</td>
                        <td className="py-2.5 px-4 text-slate-300">{row.uzbekEquipment}</td>
                        <td className="py-2.5 px-4 font-mono-tech text-sky-300">
                          {row.factoryCode}
                        </td>
                        <td className="py-2.5 px-4 text-slate-400">{row.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'workflow' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                {[
                  ['1. Штат СВН', 'Existing door & saloon cameras + NVR archive'],
                  ['2. Рухсат этилган экспорт', 'Read-only video archive or native count output'],
                  ['3. AI таҳлил', 'Automated boarding / alighting detection per door'],
                  ['4. МЧЖ сервери', 'Per-station & per-trip ridership reporting'],
                ].map(([title, desc]) => (
                  <div
                    key={title}
                    className="rounded-lg bg-[#161f2c] border border-slate-800 p-3.5"
                  >
                    <div className="font-semibold text-white">{title}</div>
                    <p className="text-slate-400 mt-1 leading-relaxed">{desc}</p>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#161f2c] text-slate-300 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Stage</th>
                      <th className="py-2.5 px-4 font-semibold">Engineering Activity</th>
                      <th className="py-2.5 px-4 font-semibold">Hardware Procurement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200">
                    {INTEGRATION_WORKFLOW.map((item) => (
                      <tr key={item.stage}>
                        <td className="py-2.5 px-4 font-semibold text-white whitespace-nowrap">
                          {item.stage}. {item.title}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">{item.action}</td>
                        <td className="py-2.5 px-4 font-mono-tech text-slate-300 whitespace-nowrap">
                          {item.procurement}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
