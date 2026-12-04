import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StageView } from './TopBar';
import {
  DaySimulationResult,
  IntervalResult,
  MeterDatasetMetadata,
  SimulationParams,
  TimeConvention,
  formatIntervalWindow,
  formatPeakWindowRange,
  isFullDayPeakWindow,
} from '../simulation/bessEngine';
import {
  DEFAULT_FINANCIAL_CONFIG,
  DEFAULT_GITA_SCHEDULE_PCT,
  FinancialAnalysisResult,
  FinancialConfig,
  formatRm,
} from '../simulation/financialEngine';

export type ExportDatasetFormat = 'xlsx' | 'csv' | 'json';

interface DispatchLedgerTableProps {
  intervals: IntervalResult[];
  params: SimulationParams;
  selectedInterval: number;
  activeDateLabel: string;
  timeConvention: TimeConvention;
  dayResults: DaySimulationResult[];
  selectedDayIndex: number;
  metadata: MeterDatasetMetadata;
  importError: string | null;
  financialConfig: FinancialConfig;
  financialAnalysis: FinancialAnalysisResult;
  selectedYear: number;
  activeView: StageView;
  readOnly?: boolean;
  isCashFlowExpanded: boolean;
  onToggleCashFlowExpanded: () => void;
  onChangeFinancialConfig: (patch: Partial<FinancialConfig>) => void;
  onSelectYear: (year: number) => void;
  onSelectInterval: (interval: number) => void;
  onSelectDay: (dayIndex: number) => void;
  onImportFile: (file: File) => void;
  onExportDataset: (format: ExportDatasetFormat) => void;
}

function formatCompactCashFlowValue(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 999_500) {
    const millions = parseFloat((abs / 1_000_000).toFixed(3));
    return `${sign}${millions}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}K`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function DispatchLedgerTable({
  intervals,
  params,
  selectedInterval,
  activeDateLabel,
  timeConvention,
  dayResults,
  selectedDayIndex,
  metadata,
  importError,
  financialConfig,
  financialAnalysis,
  selectedYear,
  activeView,
  readOnly = false,
  isCashFlowExpanded,
  onToggleCashFlowExpanded,
  onChangeFinancialConfig,
  onSelectYear,
  onSelectInterval,
  onSelectDay,
  onImportFile,
  onExportDataset,
}: DispatchLedgerTableProps) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const ledgerScrollRef = useRef<HTMLDivElement | null>(null);
  const ledgerTheadRef = useRef<HTMLTableSectionElement | null>(null);
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());
  const isFirstScrollRef = useRef<boolean>(true);
  const clickedFromLedgerRef = useRef<boolean>(false);
  const yearlyLedgerScrollRef = useRef<HTMLDivElement | null>(null);
  const yearlyLedgerTheadRef = useRef<HTMLTableSectionElement | null>(null);
  const yearRowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());
  const isFirstYearlyScrollRef = useRef<boolean>(true);
  const clickedFromYearlyLedgerRef = useRef<boolean>(false);

  useEffect(() => {
    if (activeView !== 'overview') {
      isFirstScrollRef.current = true;
      return;
    }

    const container = ledgerScrollRef.current;
    const rowEl = rowRefs.current.get(selectedInterval);
    if (!container || !rowEl) return;

    const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
    if (maxScrollTop <= 0) {
      clickedFromLedgerRef.current = false;
      isFirstScrollRef.current = false;
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const headerHeight = ledgerTheadRef.current
      ? ledgerTheadRef.current.getBoundingClientRect().height
      : 0;

    const visibleTop = containerRect.top + headerHeight;
    const visibleBottom = containerRect.bottom;
    const visibleHeight = Math.max(1, visibleBottom - visibleTop);

    let targetScrollTop: number | null = null;

    if (clickedFromLedgerRef.current) {
      clickedFromLedgerRef.current = false;
      if (rowRect.top < visibleTop + 2) {
        targetScrollTop = container.scrollTop - (visibleTop - rowRect.top) - 2;
      } else if (rowRect.bottom > visibleBottom - 2) {
        targetScrollTop = container.scrollTop + (rowRect.bottom - visibleBottom) + 2;
      }
    } else {
      const rowTopInScroll = container.scrollTop + (rowRect.top - containerRect.top);
      const rowHeight = rowRect.height;
      targetScrollTop =
        rowTopInScroll - headerHeight - Math.max(0, (visibleHeight - rowHeight) / 2);
    }

    if (targetScrollTop !== null) {
      const clampedTarget = Math.max(0, Math.min(maxScrollTop, targetScrollTop));
      if (Math.abs(container.scrollTop - clampedTarget) > 1) {
        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const behavior: ScrollBehavior =
          isFirstScrollRef.current || prefersReducedMotion ? 'auto' : 'smooth';
        container.scrollTo({ top: clampedTarget, behavior });
      }
    }

    isFirstScrollRef.current = false;
  }, [selectedInterval, selectedDayIndex, activeView]);

  useEffect(() => {
    if (activeView !== 'financial') {
      isFirstYearlyScrollRef.current = true;
      return;
    }

    const container = yearlyLedgerScrollRef.current;
    const rowEl = yearRowRefs.current.get(selectedYear);
    if (!container || !rowEl) return;

    const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
    if (maxScrollTop <= 0) {
      clickedFromYearlyLedgerRef.current = false;
      isFirstYearlyScrollRef.current = false;
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const headerHeight = yearlyLedgerTheadRef.current
      ? yearlyLedgerTheadRef.current.getBoundingClientRect().height
      : 0;

    const visibleTop = containerRect.top + headerHeight;
    const visibleBottom = containerRect.bottom;
    const visibleHeight = Math.max(1, visibleBottom - visibleTop);

    let targetScrollTop: number | null = null;

    if (clickedFromYearlyLedgerRef.current) {
      clickedFromYearlyLedgerRef.current = false;
      if (rowRect.top < visibleTop + 2) {
        targetScrollTop = container.scrollTop - (visibleTop - rowRect.top) - 2;
      } else if (rowRect.bottom > visibleBottom - 2) {
        targetScrollTop = container.scrollTop + (rowRect.bottom - visibleBottom) + 2;
      }
    } else {
      const rowTopInScroll = container.scrollTop + (rowRect.top - containerRect.top);
      const rowHeight = rowRect.height;
      targetScrollTop =
        rowTopInScroll - headerHeight - Math.max(0, (visibleHeight - rowHeight) / 2);
    }

    if (targetScrollTop !== null) {
      const clampedTarget = Math.max(0, Math.min(maxScrollTop, targetScrollTop));
      if (Math.abs(container.scrollTop - clampedTarget) > 1) {
        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const behavior: ScrollBehavior =
          isFirstYearlyScrollRef.current || prefersReducedMotion ? 'auto' : 'smooth';
        container.scrollTo({ top: clampedTarget, behavior });
      }
    }

    isFirstYearlyScrollRef.current = false;
  }, [selectedYear, activeView, isCashFlowExpanded, financialAnalysis.cashFlowTimeline.length]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenuOpen]);

  const activeRow = intervals[selectedInterval] ?? intervals[0];

  const stateColorClass =
    activeRow.state === 'shaving_soc_floor' || activeRow.state === 'cap_exceeded_depleted'
      ? 'text-[#e04400] dark:text-[#ff4d00]'
      : activeRow.state === 'shaving_power_limited'
      ? 'text-amber-700 dark:text-amber-400'
      : activeRow.bessKw < -0.05
      ? 'text-emerald-700 dark:text-emerald-400'
      : activeRow.bessKw > 0.05
      ? 'text-sky-700 dark:text-sky-400'
      : 'text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.6)]';

  const gitaConfiguredTotalPct = useMemo(() => {
    const scheduleSum = (financialConfig.gitaSchedulePct ?? DEFAULT_GITA_SCHEDULE_PCT).reduce(
      (sum, pct) => sum + Math.max(0, pct),
      0
    );
    const baseRate = Math.max(0, financialConfig.gitaBaseRatePct ?? 24);
    return (baseRate * scheduleSum) / 100;
  }, [financialConfig.gitaBaseRatePct, financialConfig.gitaSchedulePct]);

  return (
    <aside
      id="time-ledger"
      aria-label={
        activeView === 'overview'
          ? 'Critical days selector and 30-minute time ledger'
          : 'Multi-year cash flow ledger'
      }
      className="flex flex-col lg:h-full lg:overflow-hidden bg-[#f6f5f2] dark:bg-[#111113]"
    >
      {/* SECTION 1: CRITICAL DAYS (System Overview only) */}
      {activeView === 'overview' && (
        <section
          aria-label="Critical days and 30-minute time ledger"
          className="px-4 py-2.5 flex-1 min-h-0 flex flex-col"
        >
          <div className="flex items-center justify-between shrink-0 pb-2 mb-2 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb] font-bold">
              CRITICAL DAYS
            </h2>
            <span className="font-mono text-[10.5px] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)] tabular-nums">
              {dayResults.length} {dayResults.length === 1 ? 'day' : 'days'} · {metadata.totalRecords} int
            </span>
          </div>

          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            {/* Import Load / Split Export (.XLSX | CSV | JSON) — omitted in read-only deliverable */}
            {!readOnly && (
              <div className="space-y-1.5 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportFile(file);
                    e.currentTarget.value = '';
                  }
                }}
              />

              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 bg-[#ff4d00] hover:bg-[#e04400] text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.04em] transition-colors whitespace-nowrap cursor-pointer"
                  title="Import utility 30-min CSV, Excel (.xlsx), or Critical Days (.json) profile"
                >
                  <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Import Load</span>
                </button>

                <div ref={exportMenuRef} className="relative flex">
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportDataset('xlsx');
                    }}
                    className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.12)] hover:bg-[rgba(17,17,19,0.16)] dark:hover:bg-[rgba(242,239,235,0.2)] text-[#111113] dark:text-[#f2efeb] font-mono text-[10.5px] uppercase tracking-[0.04em] transition-colors whitespace-nowrap cursor-pointer"
                    title="Export 30-min load profile & simulated dispatch (.xlsx)"
                  >
                    <Download className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Export .XLSX</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={exportMenuOpen}
                    aria-label="Choose export format"
                    className={`px-1.5 py-1.5 border-l border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.16)] font-mono text-[10.5px] transition-colors cursor-pointer flex items-center justify-center shrink-0 ${
                      exportMenuOpen
                        ? 'bg-[#ff4d00] text-[#f2efeb]'
                        : 'bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.12)] hover:bg-[rgba(17,17,19,0.16)] dark:hover:bg-[rgba(242,239,235,0.2)] text-[#111113] dark:text-[#f2efeb]'
                    }`}
                  >
                    <ChevronDown className="w-3 h-3" aria-hidden="true" />
                  </button>

                  {exportMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Export format options"
                      className="absolute right-0 top-full mt-1 w-40 bg-white dark:bg-[#18181b] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.22)] shadow-lg z-30 divide-y divide-[rgba(17,17,19,0.08)] dark:divide-[rgba(242,239,235,0.08)]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setExportMenuOpen(false);
                          onExportDataset('xlsx');
                        }}
                        className="w-full px-2.5 py-2 text-left font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#111113] dark:text-[#f2efeb] hover:bg-[#ff4d00] hover:text-[#f2efeb] transition-colors flex items-center justify-between cursor-pointer group"
                      >
                        <span>Excel</span>
                        <span className="text-[rgba(17,17,19,0.55)] dark:text-[rgba(242,239,235,0.65)] group-hover:text-[#f2efeb]">
                          .XLSX
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setExportMenuOpen(false);
                          onExportDataset('csv');
                        }}
                        className="w-full px-2.5 py-2 text-left font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#111113] dark:text-[#f2efeb] hover:bg-[#ff4d00] hover:text-[#f2efeb] transition-colors flex items-center justify-between cursor-pointer group"
                      >
                        <span>CSV</span>
                        <span className="text-[rgba(17,17,19,0.55)] dark:text-[rgba(242,239,235,0.65)] group-hover:text-[#f2efeb]">
                          .CSV
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setExportMenuOpen(false);
                          onExportDataset('json');
                        }}
                        className="w-full px-2.5 py-2 text-left font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#111113] dark:text-[#f2efeb] hover:bg-[#ff4d00] hover:text-[#f2efeb] transition-colors flex items-center justify-between cursor-pointer group"
                      >
                        <span>JSON</span>
                        <span className="text-[rgba(17,17,19,0.55)] dark:text-[rgba(242,239,235,0.65)] group-hover:text-[#f2efeb]">
                          .JSON
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {importError && (
                <div
                  role="alert"
                  className="p-2 border border-[#ff4d00] bg-[rgba(255,77,0,0.1)] dark:bg-[rgba(255,77,0,0.12)] font-mono text-[10px] text-[#111113] dark:text-[#f2efeb] leading-snug"
                >
                  {importError}
                </div>
              )}
              </div>
            )}

            {/* Day Selector */}
            <div className="space-y-2 shrink-0">
              {/* Inspect Date Selector */}
              <div className="grid grid-cols-[26px_minmax(0,1fr)_26px] gap-1 items-center">
                <button
                  type="button"
                  disabled={selectedDayIndex <= 0}
                  onClick={() => onSelectDay(Math.max(0, selectedDayIndex - 1))}
                  aria-label="Previous day"
                  className="h-[28px] flex items-center justify-center bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.12)] hover:bg-[rgba(17,17,19,0.16)] dark:hover:bg-[rgba(242,239,235,0.2)] disabled:opacity-30 text-[#111113] dark:text-[#f2efeb] cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <select
                  aria-label="Select inspection date"
                  value={selectedDayIndex}
                  onChange={(e) => onSelectDay(parseInt(e.target.value, 10))}
                  className="h-[28px] w-full min-w-0 px-2 bg-white dark:bg-[#111113] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.16)] focus:border-[#ff4d00] focus:outline-none font-mono text-[11px] text-[#111113] dark:text-[#f2efeb] tabular-nums cursor-pointer"
                >
                  {dayResults.map((d, idx) => (
                    <option
                      key={d.dateKey}
                      value={idx}
                      className="bg-white dark:bg-[#111113] text-[#111113] dark:text-[#f2efeb]"
                    >
                      {d.displayDate} · Peak {d.originalMaxLoadKw.toFixed(0)} kW
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={selectedDayIndex >= dayResults.length - 1}
                  onClick={() =>
                    onSelectDay(Math.min(dayResults.length - 1, selectedDayIndex + 1))
                  }
                  aria-label="Next day"
                  className="h-[28px] flex items-center justify-center bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.12)] hover:bg-[rgba(17,17,19,0.16)] dark:hover:bg-[rgba(242,239,235,0.2)] disabled:opacity-30 text-[#111113] dark:text-[#f2efeb] cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 30-Min Time Ledger + Selected Interval Detail */}
            <div className="pt-2 border-t border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] flex flex-col min-h-[220px] lg:min-h-0 flex-1">
              <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] shrink-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.07em] text-[#111113] dark:text-[#f2efeb] font-bold">
                    30-Min Time Ledger
                  </span>
                  {!isFullDayPeakWindow(params.peakStartMinutes, params.peakEndMinutes) && (
                    <span className="font-mono text-[10px] px-1 py-0.5 bg-[rgba(255,77,0,0.12)] dark:bg-[rgba(255,77,0,0.16)] text-[#e04400] dark:text-[#ff4d00] tabular-nums">
                      {formatPeakWindowRange(params.peakStartMinutes, params.peakEndMinutes)}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.52)] tabular-nums">
                  {activeDateLabel} · Δt=0.5h
                </span>
              </div>

              <div
                ref={ledgerScrollRef}
                className="overflow-y-auto tech-scroll flex-1 min-h-[160px] lg:min-h-0"
              >
                <table className="w-full text-left border-collapse font-mono text-[11px] tabular-nums">
                  <thead
                    ref={ledgerTheadRef}
                    className="sticky top-0 bg-[#f6f5f2] dark:bg-[#111113] z-10"
                  >
                    <tr className="border-b border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] text-[10.5px] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                      <th className="py-1.5 px-1 font-normal">Time</th>
                      <th className="py-1.5 px-1 text-right font-normal">Load</th>
                      <th className="py-1.5 px-1 text-right font-normal">Solar</th>
                      <th className="py-1.5 px-1 text-right font-normal">Net</th>
                      <th className="py-1.5 px-1 text-right font-normal">BESS</th>
                      <th className="py-1.5 px-1 text-right font-normal">SOC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {intervals.map((row) => {
                      const isSelected = row.interval === selectedInterval;
                      const highlightWindow =
                        !isFullDayPeakWindow(params.peakStartMinutes, params.peakEndMinutes) &&
                        row.inPeakPeriod;
                      return (
                        <tr
                          key={row.interval}
                          ref={(el) => {
                            if (el) {
                              rowRefs.current.set(row.interval, el);
                            } else {
                              rowRefs.current.delete(row.interval);
                            }
                          }}
                          aria-selected={isSelected}
                          onClick={() => {
                            clickedFromLedgerRef.current = true;
                            onSelectInterval(row.interval);
                          }}
                          className={`cursor-pointer border-b border-[rgba(17,17,19,0.06)] dark:border-[rgba(242,239,235,0.04)] transition-colors ${
                            isSelected
                              ? 'bg-[rgba(255,77,0,0.15)] dark:bg-[rgba(255,77,0,0.18)] text-[#111113] dark:text-[#f2efeb]'
                              : highlightWindow
                              ? 'bg-[rgba(255,77,0,0.04)] dark:bg-[rgba(255,77,0,0.03)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[rgba(17,17,19,0.9)] dark:text-[rgba(242,239,235,0.9)]'
                              : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03] text-[rgba(17,17,19,0.82)] dark:text-[rgba(242,239,235,0.82)]'
                          }`}
                        >
                          <td
                            className={`py-1 px-1 font-bold whitespace-nowrap ${
                              highlightWindow ? 'border-l-2 border-l-[#ff4d00]' : ''
                            }`}
                          >
                            {row.label}
                          </td>
                          <td className="py-1 px-1 text-right">{row.loadKw.toFixed(1)}</td>
                          <td className="py-1 px-1 text-right text-amber-700 dark:text-amber-400/90">
                            {row.pvKw.toFixed(1)}
                          </td>
                          <td
                            className={`py-1 px-1 text-right font-bold ${
                              row.aboveCap
                                ? 'text-[#e04400] dark:text-[#ff4d00]'
                                : 'text-[#111113] dark:text-[#f2efeb]'
                            }`}
                          >
                            {row.netAfterKw.toFixed(1)}
                          </td>
                          <td
                            className={`py-1 px-1 text-right font-bold ${
                              row.socFloorHit
                                ? 'text-[#e04400] dark:text-[#ff4d00]'
                                : row.bessKw < -0.05
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : row.bessKw > 0.05
                                ? 'text-sky-700 dark:text-sky-400'
                                : 'text-[rgba(17,17,19,0.4)] dark:text-[rgba(242,239,235,0.4)]'
                            }`}
                          >
                            {row.bessKw > 0.05
                              ? `+${row.bessKw.toFixed(0)}`
                              : row.bessKw < -0.05
                              ? row.bessKw.toFixed(1)
                              : '0.0'}
                          </td>
                          <td className="py-1 px-1 text-right">{row.socEndPct.toFixed(0)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Selected 30-Min Interval Telemetry Detail */}
              <div className="mt-2 pt-2 border-t border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1 shrink-0">
                <div className="flex items-center justify-between font-mono text-[10.5px]">
                  <span className="uppercase tracking-[0.06em] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]">
                    {formatIntervalWindow(activeRow.interval, timeConvention)}
                  </span>
                  <span className={`font-bold uppercase ${stateColorClass}`}>
                    {activeRow.stateGlyph} {activeRow.stateLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.7)]">
                  <div>
                    <div className="text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.52)]">
                      SHAVED
                    </div>
                    <div className="text-[#111113] dark:text-[#f2efeb] font-bold">
                      {activeRow.peakShavedKw > 0.05
                        ? `${activeRow.peakShavedKw.toFixed(1)} kW`
                        : '0.0 kW'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.52)]">
                      BESS
                    </div>
                    <div className="text-[#111113] dark:text-[#f2efeb] font-bold">
                      {activeRow.energyEndKwh.toFixed(1)} kWh
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.52)]">
                      LOSSES
                    </div>
                    <div className="text-[#111113] dark:text-[#f2efeb] font-bold">
                      {activeRow.lossesKwh.toFixed(2)} kWh
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 2: CASH FLOW (Financial Projection only) */}
      {activeView === 'financial' && (
        <section
          aria-label="Multi-year cash flow table"
          className="px-4 py-2.5 flex-1 min-h-0 flex flex-col"
        >
          <div className="flex items-center justify-between gap-2 shrink-0 pb-2 mb-2 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb] font-bold">
              CASH FLOW
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleCashFlowExpanded}
                aria-expanded={isCashFlowExpanded}
                aria-label={
                  isCashFlowExpanded ? 'Collapse Cash Flow panel' : 'Expand Cash Flow panel'
                }
                title={
                  isCashFlowExpanded
                    ? 'Collapse Cash Flow panel to default width'
                    : 'Expand Cash Flow panel with full unrounded numbers'
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#f2efeb] bg-[#ff4d00] hover:bg-[#e04400] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111113] dark:focus-visible:ring-[#f2efeb]"
              >
                {isCashFlowExpanded ? (
                  <>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>COLLAPSE</span>
                  </>
                ) : (
                  <>
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>EXPAND</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            {/* Incentive & Escalation Toggles (read-only status rows in deliverable mode) */}
            <div
              className={`pb-2 mb-2 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] shrink-0 ${
                isCashFlowExpanded
                  ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-x-6 gap-y-1.5'
                  : 'space-y-1'
              }`}
            >
              {readOnly ? (
                <>
                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb]">
                    <span className="inline-flex items-center gap-1.5 min-w-0 leading-snug">
                      <span
                        className={`inline-block w-2 h-2 shrink-0 ${
                          financialConfig.tariffEscalationEnabled
                            ? 'bg-[#ff4d00]'
                            : 'border border-[rgba(17,17,19,0.3)] dark:border-[rgba(242,239,235,0.3)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>Periodic TNB Tariff Escalation</span>
                    </span>
                    <span className="text-[10px] tabular-nums text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)] shrink-0">
                      {financialConfig.tariffEscalationEnabled
                        ? `+${financialConfig.tariffEscalationRatePct}%/${financialConfig.tariffEscalationIntervalYears}Y`
                        : 'Off'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb]">
                    <span className="inline-flex items-center gap-1.5 min-w-0 leading-snug">
                      <span
                        className={`inline-block w-2 h-2 shrink-0 ${
                          financialConfig.caRebateEnabled
                            ? 'bg-[#ff4d00]'
                            : 'border border-[rgba(17,17,19,0.3)] dark:border-[rgba(242,239,235,0.3)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>Capital Allowance (CA)</span>
                    </span>
                    <span
                      className={`text-[10px] tabular-nums shrink-0 ${
                        financialConfig.caRebateEnabled
                          ? 'text-sky-700 dark:text-sky-400'
                          : 'text-[rgba(17,17,19,0.45)] dark:text-[rgba(242,239,235,0.4)]'
                      }`}
                    >
                      {financialConfig.caRebateEnabled
                        ? `${financialConfig.caYear1Pct.toFixed(0)}%`
                        : 'Off'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb]">
                    <span className="inline-flex items-center gap-1.5 min-w-0 leading-snug">
                      <span
                        className={`inline-block w-2 h-2 shrink-0 ${
                          financialConfig.gitaRebateEnabled
                            ? 'bg-[#ff4d00]'
                            : 'border border-[rgba(17,17,19,0.3)] dark:border-[rgba(242,239,235,0.3)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>Green Incentive Tax Allowance (GITA)</span>
                    </span>
                    <span
                      className={`text-[10px] tabular-nums shrink-0 ${
                        financialConfig.gitaRebateEnabled
                          ? 'text-violet-700 dark:text-violet-400'
                          : 'text-[rgba(17,17,19,0.45)] dark:text-[rgba(242,239,235,0.4)]'
                      }`}
                    >
                      {financialConfig.gitaRebateEnabled
                        ? `${
                            Number.isInteger(gitaConfiguredTotalPct)
                              ? gitaConfiguredTotalPct.toFixed(0)
                              : gitaConfiguredTotalPct.toFixed(1)
                          }%`
                        : 'Off'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb]">
                    <span className="inline-flex items-center gap-1.5 min-w-0 leading-snug">
                      <span
                        className={`inline-block w-2 h-2 shrink-0 ${
                          (financialConfig.pvAttenuationEnabled ?? true)
                            ? 'bg-[#ff4d00]'
                            : 'border border-[rgba(17,17,19,0.3)] dark:border-[rgba(242,239,235,0.3)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>PV Panel Attenuation</span>
                    </span>
                    <span
                      className={`text-[10px] tabular-nums shrink-0 ${
                        (financialConfig.pvAttenuationEnabled ?? true)
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-[rgba(17,17,19,0.45)] dark:text-[rgba(242,239,235,0.4)]'
                      }`}
                    >
                      {(financialConfig.pvAttenuationEnabled ?? true)
                        ? `−${(
                            financialConfig.pvFirstYearAttenuationPct ??
                            DEFAULT_FINANCIAL_CONFIG.pvFirstYearAttenuationPct
                          ).toFixed(1)}% / −${(
                            financialConfig.pvAnnualAttenuationPct ??
                            DEFAULT_FINANCIAL_CONFIG.pvAnnualAttenuationPct
                          ).toFixed(1)}%`
                        : 'Off'}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <label className="flex items-center justify-between gap-2 cursor-pointer font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb] hover:text-[#e04400] dark:hover:text-[#ff4d00] transition-colors">
                    <span className="inline-flex items-center gap-1.5 min-w-0 leading-snug">
                      <input
                        type="checkbox"
                        checked={financialConfig.tariffEscalationEnabled}
                        onChange={(e) =>
                          onChangeFinancialConfig({ tariffEscalationEnabled: e.target.checked })
                        }
                        className="accent-[#ff4d00] cursor-pointer shrink-0"
                      />
                      <span>Periodic TNB Tariff Escalation</span>
                    </span>
                    <span className="text-[10px] tabular-nums text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)] shrink-0">
                      {financialConfig.tariffEscalationEnabled
                        ? `+${financialConfig.tariffEscalationRatePct}%/${financialConfig.tariffEscalationIntervalYears}Y`
                        : 'Off'}
                    </span>
                  </label>

                  <label className="flex items-center justify-between gap-2 cursor-pointer font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb] hover:text-[#e04400] dark:hover:text-[#ff4d00] transition-colors">
                    <span className="inline-flex items-center gap-1.5 min-w-0 leading-snug">
                      <input
                        type="checkbox"
                        checked={financialConfig.caRebateEnabled}
                        onChange={(e) =>
                          onChangeFinancialConfig({ caRebateEnabled: e.target.checked })
                        }
                        className="accent-[#ff4d00] cursor-pointer shrink-0"
                      />
                      <span>Capital Allowance (CA)</span>
                    </span>
                    <span
                      className={`text-[10px] tabular-nums shrink-0 ${
                        financialConfig.caRebateEnabled
                          ? 'text-sky-700 dark:text-sky-400'
                          : 'text-[rgba(17,17,19,0.45)] dark:text-[rgba(242,239,235,0.4)]'
                      }`}
                    >
                      {financialConfig.caRebateEnabled
                        ? `${financialConfig.caYear1Pct.toFixed(0)}%`
                        : 'Off'}
                    </span>
                  </label>

                  <label className="flex items-center justify-between gap-2 cursor-pointer font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb] hover:text-[#e04400] dark:hover:text-[#ff4d00] transition-colors">
                    <span className="inline-flex items-center gap-1.5 min-w-0 leading-snug">
                      <input
                        type="checkbox"
                        checked={financialConfig.gitaRebateEnabled}
                        onChange={(e) =>
                          onChangeFinancialConfig({ gitaRebateEnabled: e.target.checked })
                        }
                        className="accent-[#ff4d00] cursor-pointer shrink-0"
                      />
                      <span>Green Incentive Tax Allowance (GITA)</span>
                    </span>
                    <span
                      className={`text-[10px] tabular-nums shrink-0 ${
                        financialConfig.gitaRebateEnabled
                          ? 'text-violet-700 dark:text-violet-400'
                          : 'text-[rgba(17,17,19,0.45)] dark:text-[rgba(242,239,235,0.4)]'
                      }`}
                    >
                      {financialConfig.gitaRebateEnabled
                        ? `${
                            Number.isInteger(gitaConfiguredTotalPct)
                              ? gitaConfiguredTotalPct.toFixed(0)
                              : gitaConfiguredTotalPct.toFixed(1)
                          }%`
                        : 'Off'}
                    </span>
                  </label>

                  <label className="flex items-center justify-between gap-2 cursor-pointer font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb] hover:text-[#e04400] dark:hover:text-[#ff4d00] transition-colors">
                    <span className="inline-flex items-center gap-1.5 min-w-0 leading-snug">
                      <input
                        type="checkbox"
                        checked={financialConfig.pvAttenuationEnabled ?? true}
                        onChange={(e) =>
                          onChangeFinancialConfig({ pvAttenuationEnabled: e.target.checked })
                        }
                        className="accent-[#ff4d00] cursor-pointer shrink-0"
                      />
                      <span>PV Panel Attenuation</span>
                    </span>
                    <span
                      className={`text-[10px] tabular-nums shrink-0 ${
                        (financialConfig.pvAttenuationEnabled ?? true)
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-[rgba(17,17,19,0.45)] dark:text-[rgba(242,239,235,0.4)]'
                      }`}
                    >
                      {(financialConfig.pvAttenuationEnabled ?? true)
                        ? `−${(
                            financialConfig.pvFirstYearAttenuationPct ??
                            DEFAULT_FINANCIAL_CONFIG.pvFirstYearAttenuationPct
                          ).toFixed(1)}% / −${(
                            financialConfig.pvAnnualAttenuationPct ??
                            DEFAULT_FINANCIAL_CONFIG.pvAnnualAttenuationPct
                          ).toFixed(1)}%`
                        : 'Off'}
                    </span>
                  </label>
                </>
              )}
            </div>

            <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] shrink-0">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.07em] text-[#111113] dark:text-[#f2efeb] font-bold">
                Yearly Ledger (RM)
              </span>
            </div>

            <div
              ref={yearlyLedgerScrollRef}
              className="overflow-y-auto overflow-x-auto tech-scroll flex-1 min-h-0"
            >
              {isCashFlowExpanded ? (
                <table className="w-full text-left border-collapse font-mono text-[11.5px] tabular-nums">
                  <thead
                    ref={yearlyLedgerTheadRef}
                    className="sticky top-0 bg-[#f6f5f2] dark:bg-[#111113] z-10"
                  >
                    <tr className="border-b border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] text-[10.5px] uppercase tracking-[0.04em] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]">
                      <th className="py-2 px-2 font-semibold whitespace-nowrap">Year</th>
                      <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                        PV Eff
                      </th>
                      <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                        Gross Savings
                      </th>
                      <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                        O&amp;M Cost
                      </th>
                      <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                        CA Rebate
                      </th>
                      <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                        GITA Rebate
                      </th>
                      <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                        Net Cash Flow
                      </th>
                      <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                        Cumulative
                      </th>
                      <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                        ROI %
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {financialAnalysis.cashFlowTimeline.map((r) => {
                      const isBreakEven = financialAnalysis.breakEvenYearNumber === r.year;
                      const isSelected = r.year === selectedYear;

                      return (
                        <tr
                          key={r.year}
                          ref={(el) => {
                            if (el) {
                              yearRowRefs.current.set(r.year, el);
                            } else {
                              yearRowRefs.current.delete(r.year);
                            }
                          }}
                          aria-selected={isSelected}
                          onClick={() => {
                            clickedFromYearlyLedgerRef.current = true;
                            onSelectYear(r.year);
                          }}
                          className={`cursor-pointer border-b border-[rgba(17,17,19,0.06)] dark:border-[rgba(242,239,235,0.04)] transition-colors ${
                            isSelected
                              ? 'bg-[rgba(255,77,0,0.15)] dark:bg-[rgba(255,77,0,0.18)] text-[#111113] dark:text-[#f2efeb]'
                              : r.year === 0
                              ? 'bg-[rgba(255,77,0,0.06)] dark:bg-[rgba(255,77,0,0.08)] hover:bg-[rgba(255,77,0,0.1)] dark:hover:bg-[rgba(255,77,0,0.12)] text-[#111113] dark:text-[#f2efeb]'
                              : isBreakEven
                              ? 'bg-emerald-500/12 hover:bg-emerald-500/18 text-[#111113] dark:text-[#f2efeb] font-bold'
                              : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.85)]'
                          }`}
                        >
                          <td
                            className={`py-1.5 px-2 font-bold whitespace-nowrap ${
                              isSelected
                                ? 'border-l-2 border-l-[#ff4d00]'
                                : isBreakEven
                                ? 'border-l-2 border-l-emerald-600 dark:border-l-emerald-400'
                                : ''
                            }`}
                          >
                            <span>Year {r.year}</span>
                            {r.year === 0 && (
                              <span className="ml-1.5 text-[10px] font-normal text-[#e04400] dark:text-[#ff4d00]">
                                CAPEX
                              </span>
                            )}
                            {isBreakEven && (
                              <span className="ml-1.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Break-even
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-right whitespace-nowrap text-amber-700 dark:text-amber-400/90">
                            {r.year === 0 ? '—' : `${(r.pvEfficiencyFactor * 100).toFixed(1)}%`}
                          </td>
                          <td className="py-1.5 px-2 text-right whitespace-nowrap">
                            {r.year === 0 ? '—' : formatRm(r.grossSavingsRm, 0)}
                          </td>
                          <td className="py-1.5 px-2 text-right whitespace-nowrap text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.64)]">
                            {r.year === 0 ? '—' : `−${formatRm(r.omCostRm, 0)}`}
                          </td>
                          <td className="py-1.5 px-2 text-right whitespace-nowrap text-sky-700 dark:text-sky-400">
                            {r.year === 0 || r.caRebateRm <= 0
                              ? '—'
                              : `+${formatRm(r.caRebateRm, 0)}`}
                          </td>
                          <td className="py-1.5 px-2 text-right whitespace-nowrap text-violet-700 dark:text-violet-400">
                            {r.year === 0 || r.gitaRebateRm <= 0
                              ? '—'
                              : `+${formatRm(r.gitaRebateRm, 0)}`}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right font-bold whitespace-nowrap ${
                              r.netCashFlowRm >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#e04400] dark:text-[#ff4d00]'
                            }`}
                          >
                            {formatRm(r.netCashFlowRm, 0)}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right font-bold whitespace-nowrap ${
                              r.cumulativeCashFlowRm >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#e04400] dark:text-[#ff4d00]'
                            }`}
                          >
                            {formatRm(r.cumulativeCashFlowRm, 0)}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right font-bold whitespace-nowrap ${
                              r.roiPct >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#e04400] dark:text-[#ff4d00]'
                            }`}
                          >
                            {r.roiPct >= 0 ? '+' : ''}
                            {r.roiPct.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse font-mono text-[10px] tabular-nums">
                  <thead
                    ref={yearlyLedgerTheadRef}
                    className="sticky top-0 bg-[#f6f5f2] dark:bg-[#111113] z-10"
                  >
                    <tr className="border-b border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                      <th className="py-1.5 px-0.5 font-normal">Yr</th>
                      <th className="py-1.5 px-0.5 text-right font-normal">Gross</th>
                      <th className="py-1.5 px-0.5 text-right font-normal">O&amp;M</th>
                      <th className="py-1.5 px-0.5 text-right font-normal">CA</th>
                      <th className="py-1.5 px-0.5 text-right font-normal">GITA</th>
                      <th className="py-1.5 px-0.5 text-right font-normal">Net</th>
                      <th className="py-1.5 px-0.5 text-right font-normal">Cumul</th>
                    </tr>
                  </thead>
                  <tbody>
                    {financialAnalysis.cashFlowTimeline.map((r) => {
                      const isBreakEven = financialAnalysis.breakEvenYearNumber === r.year;
                      const isSelected = r.year === selectedYear;
                      const tooltip =
                        r.year === 0
                          ? `Year 0 (CAPEX): Net ${formatRm(r.netCashFlowRm, 0)} · ROI ${r.roiPct.toFixed(1)}%`
                          : `Year ${r.year}${isBreakEven ? ' (Break-even)' : ''} (Esc ${r.tariffMultiplier.toFixed(
                              2
                            )}× · PV ${(r.pvEfficiencyFactor * 100).toFixed(1)}%): Gross ${formatRm(
                              r.grossSavingsRm,
                              0
                            )} · O&M −${formatRm(r.omCostRm, 0)} · CA +${formatRm(
                              r.caRebateRm,
                              0
                            )} · GITA +${formatRm(r.gitaRebateRm, 0)} · Net ${formatRm(
                              r.netCashFlowRm,
                              0
                            )} · Cumul ${formatRm(r.cumulativeCashFlowRm, 0)} · ROI ${
                              r.roiPct >= 0 ? '+' : ''
                            }${r.roiPct.toFixed(1)}%`;

                      return (
                        <tr
                          key={r.year}
                          ref={(el) => {
                            if (el) {
                              yearRowRefs.current.set(r.year, el);
                            } else {
                              yearRowRefs.current.delete(r.year);
                            }
                          }}
                          aria-selected={isSelected}
                          title={tooltip}
                          onClick={() => {
                            clickedFromYearlyLedgerRef.current = true;
                            onSelectYear(r.year);
                          }}
                          className={`cursor-pointer border-b border-[rgba(17,17,19,0.06)] dark:border-[rgba(242,239,235,0.04)] transition-colors ${
                            isSelected
                              ? 'bg-[rgba(255,77,0,0.15)] dark:bg-[rgba(255,77,0,0.18)] text-[#111113] dark:text-[#f2efeb]'
                              : r.year === 0
                              ? 'bg-[rgba(255,77,0,0.06)] dark:bg-[rgba(255,77,0,0.08)] hover:bg-[rgba(255,77,0,0.1)] dark:hover:bg-[rgba(255,77,0,0.12)] text-[#111113] dark:text-[#f2efeb]'
                              : isBreakEven
                              ? 'bg-emerald-500/12 hover:bg-emerald-500/18 text-[#111113] dark:text-[#f2efeb] font-bold'
                              : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03] text-[rgba(17,17,19,0.82)] dark:text-[rgba(242,239,235,0.82)]'
                          }`}
                        >
                          <td
                            className={`py-1 px-0.5 font-bold whitespace-nowrap ${
                              isSelected
                                ? 'border-l-2 border-l-[#ff4d00]'
                                : isBreakEven
                                ? 'border-l-2 border-l-emerald-600 dark:border-l-emerald-400'
                                : ''
                            }`}
                          >
                            Y{r.year}
                          </td>
                          <td className="py-1 px-0.5 text-right whitespace-nowrap">
                            {r.year === 0 ? '—' : formatCompactCashFlowValue(r.grossSavingsRm)}
                          </td>
                          <td className="py-1 px-0.5 text-right whitespace-nowrap text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]">
                            {r.year === 0 ? '—' : formatCompactCashFlowValue(-r.omCostRm)}
                          </td>
                          <td className="py-1 px-0.5 text-right whitespace-nowrap text-sky-700 dark:text-sky-400">
                            {r.year === 0 || r.caRebateRm <= 0
                              ? '—'
                              : `+${formatCompactCashFlowValue(r.caRebateRm)}`}
                          </td>
                          <td className="py-1 px-0.5 text-right whitespace-nowrap text-violet-700 dark:text-violet-400">
                            {r.year === 0 || r.gitaRebateRm <= 0
                              ? '—'
                              : `+${formatCompactCashFlowValue(r.gitaRebateRm)}`}
                          </td>
                          <td
                            className={`py-1 px-0.5 text-right font-bold whitespace-nowrap ${
                              r.netCashFlowRm >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#e04400] dark:text-[#ff4d00]'
                            }`}
                          >
                            {formatCompactCashFlowValue(r.netCashFlowRm)}
                          </td>
                          <td
                            className={`py-1 px-0.5 text-right font-bold whitespace-nowrap ${
                              r.cumulativeCashFlowRm >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#e04400] dark:text-[#ff4d00]'
                            }`}
                          >
                            {formatCompactCashFlowValue(r.cumulativeCashFlowRm)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Cash Flow Summary Footer */}
            <div className="mt-2 pt-2 border-t border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] grid grid-cols-2 gap-1.5 font-mono text-[11px] tabular-nums text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.7)] shrink-0">
              <div className="min-w-0">
                <div className="text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.52)]">
                  {isCashFlowExpanded ? 'CA REBATE' : 'CA'}
                </div>
                <div className="text-sky-700 dark:text-sky-400 font-bold whitespace-nowrap">
                  {isCashFlowExpanded
                    ? formatRm(financialAnalysis.totalCaRebateRm, 0)
                    : `RM ${formatCompactCashFlowValue(financialAnalysis.totalCaRebateRm)}`}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.52)]">
                  {isCashFlowExpanded ? 'GITA REBATE' : 'GITA'}
                </div>
                <div className="text-violet-700 dark:text-violet-400 font-bold whitespace-nowrap">
                  {isCashFlowExpanded
                    ? formatRm(financialAnalysis.totalGitaRebateRm, 0)
                    : `RM ${formatCompactCashFlowValue(financialAnalysis.totalGitaRebateRm)}`}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </aside>
  );
}
