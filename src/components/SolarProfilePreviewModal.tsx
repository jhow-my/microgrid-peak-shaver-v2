import { Sun, Table2, X } from 'lucide-react';
import { useEffect } from 'react';
import {
  MONTH_SHORT_NAMES,
  SolarProfileDefinition,
} from '../simulation/bessEngine';

interface SolarProfilePreviewModalProps {
  isOpen: boolean;
  profile: SolarProfileDefinition;
  solarPeakKw: number;
  solarSpecificYieldKwhPerKwp: number;
  onClose: () => void;
}

export function SolarProfilePreviewModal({
  isOpen,
  profile,
  solarPeakKw,
  solarSpecificYieldKwhPerKwp,
  onClose,
}: SolarProfilePreviewModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="solar-profile-preview-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 dark:bg-black/80 p-4"
    >
      <div className="w-full max-w-[920px] bg-[#f6f5f2] dark:bg-[#111113] border border-[rgba(17,17,19,0.22)] dark:border-[rgba(242,239,235,0.24)] shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] flex items-start justify-between gap-3 bg-black/[0.025] dark:bg-white/[0.02] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sun className="w-3.5 h-3.5 text-[#ff4d00] shrink-0" aria-hidden="true" />
              <h3
                id="solar-profile-preview-title"
                className="font-mono text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb]"
              >
                {profile.modalHeader}
              </h3>
            </div>
            <p className="mt-1 font-sans text-[12.5px] text-[rgba(17,17,19,0.7)] dark:text-[rgba(242,239,235,0.68)] leading-snug">
              {profile.sourceLabel} baseline hourly PV output profile (Wh) for{' '}
              <span className="font-medium text-[#111113] dark:text-[#f2efeb]">
                {profile.name}
              </span>{' '}
              (<span className="font-mono">{profile.coordinates}</span>) across Jan–Dec (12-month
              mean daily total{' '}
              <span className="font-mono font-semibold text-[#111113] dark:text-[#f2efeb]">
                {Math.round(profile.sumRefAvgWh).toLocaleString('en-US')} Wh
              </span>
              ), normalized and scaled dynamically by your Solar Specific Yield input (
              <span className="font-mono font-semibold text-[#e04400] dark:text-[#ff4d00]">
                {solarSpecificYieldKwhPerKwp.toFixed(2)} kWh/kWp/day
              </span>
              ) and PV Array Peak (
              <span className="font-mono font-semibold text-[#111113] dark:text-[#f2efeb]">
                {solarPeakKw.toFixed(0)} kWp
              </span>
              ).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close solar profile preview"
            className="p-1 text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.6)] hover:text-[#111113] dark:hover:text-[#f2efeb] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body: Full 24h x 12m Reference Table */}
        <div className="p-4 overflow-auto tech-scroll flex-1 min-h-0">
          <div className="border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] bg-white dark:bg-[#0c0c0e] overflow-x-auto">
            <table className="w-full border-collapse font-mono tabular-nums text-[11px]">
              <thead>
                <tr className="bg-black/[0.04] dark:bg-white/[0.04] border-b border-[rgba(17,17,19,0.16)] dark:border-[rgba(242,239,235,0.16)]">
                  <th className="px-2.5 py-2 text-left font-bold uppercase tracking-[0.06em] text-[#111113] dark:text-[#f2efeb] whitespace-nowrap border-r border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] sticky left-0 bg-[#f0efec] dark:bg-[#17171a]">
                    Interval
                  </th>
                  {MONTH_SHORT_NAMES.map((monthName) => (
                    <th
                      key={monthName}
                      className="px-2 py-2 text-right font-bold uppercase tracking-[0.06em] text-[#111113] dark:text-[#f2efeb] whitespace-nowrap"
                    >
                      {monthName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 24 }, (_, h) => {
                  const rowHasYield = profile.hourlyByMonthWh.some(
                    (monthHours) => (monthHours[h] ?? 0) > 0
                  );
                  return (
                    <tr
                      key={h}
                      className={`border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] ${
                        h % 2 === 1 ? 'bg-black/[0.015] dark:bg-white/[0.015]' : ''
                      }`}
                    >
                      <td className="px-2.5 py-1 text-left font-semibold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap border-r border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] sticky left-0 bg-white dark:bg-[#0c0c0e]">
                        {h} - {h + 1}
                      </td>
                      {MONTH_SHORT_NAMES.map((monthName, mIdx) => {
                        const wh = profile.hourlyByMonthWh[mIdx]?.[h] ?? 0;
                        return (
                          <td
                            key={monthName}
                            className={`px-2 py-1 text-right whitespace-nowrap ${
                              wh > 0
                                ? 'text-[#111113] dark:text-[#f2efeb]'
                                : rowHasYield
                                ? 'text-[rgba(17,17,19,0.45)] dark:text-[rgba(242,239,235,0.4)]'
                                : 'text-[rgba(17,17,19,0.3)] dark:text-[rgba(242,239,235,0.28)]'
                            }`}
                          >
                            {wh.toLocaleString('en-US')}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[rgba(17,17,19,0.22)] dark:border-[rgba(242,239,235,0.22)] bg-black/[0.045] dark:bg-white/[0.05] font-bold">
                  <td className="px-2.5 py-2 text-left uppercase tracking-[0.06em] text-[#e04400] dark:text-[#ff4d00] whitespace-nowrap border-r border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] sticky left-0 bg-[#eceae6] dark:bg-[#19191d]">
                    Sum
                  </td>
                  {MONTH_SHORT_NAMES.map((monthName, mIdx) => {
                    const sumWh = profile.monthlyDailySumWh[mIdx] ?? 0;
                    return (
                      <td
                        key={monthName}
                        className="px-2 py-2 text-right text-[#111113] dark:text-[#f2efeb] whitespace-nowrap"
                      >
                        {sumWh.toLocaleString('en-US')}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-2.5 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] bg-black/[0.025] dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.58)]">
            <Table2 className="w-3 h-3 text-[#ff4d00] shrink-0" aria-hidden="true" />
            <span>
              Units: Wh / hour · f(m, h) = E_ref(m, h) / Sum_ref_avg · P_PV(t) = P_PV,peak · f(m, h) · Y_target
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 bg-[#ff4d00] hover:bg-[#e04400] text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] transition-colors cursor-pointer ml-auto"
          >
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
}
