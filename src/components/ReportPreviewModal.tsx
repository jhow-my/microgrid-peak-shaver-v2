import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  Maximize2,
  Printer,
  Ruler,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AutoSizeResult,
  AutoSizeScope,
  DT_HOURS,
  DatasetSimulationSummary,
  DaySimulationResult,
  INTERVALS_PER_DAY,
  IntervalResult,
  LoadedDayProfile,
  MeterDatasetMetadata,
  SimulationParams,
  TimeConvention,
  autoSizeBessSystem,
  formatIntervalLabel,
  formatIntervalWindow,
  formatMonthShortLabel,
  formatPeakWindowRange,
  getSolarProfile,
  isFullDayPeakWindow,
  summarizeDatasetSimulation,
} from '../simulation/bessEngine';
import {
  CashFlowYearRow,
  FinancialAnalysisResult,
  FinancialConfig,
  TNB_TARIFF_SCHEDULES,
  YearlyBillDecomposition,
  calculateFinancialAnalysis,
} from '../simulation/financialEngine';

interface ReportPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  params: SimulationParams;
  metadata: MeterDatasetMetadata;
  days: LoadedDayProfile[];
  dayResults: DaySimulationResult[];
  selectedDayIndex: number;
  selectedInterval: number;
  autoSizeScope: AutoSizeScope;
  autoSizePreview: AutoSizeResult;
  datasetSummary: DatasetSimulationSummary;
  financialConfig: FinancialConfig;
  financialAnalysis: FinancialAnalysisResult;
  onSelectDay: (dayIndex: number) => void;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MM_TO_PX = 96 / 25.4;
const A4_WIDTH_PX = A4_WIDTH_MM * MM_TO_PX;
const A4_HEIGHT_PX = A4_HEIGHT_MM * MM_TO_PX;
const BASE_REPORT_PAGES = 4;
const FIRST_LEDGER_PAGE_ROWS = 41;
const CONTINUATION_LEDGER_PAGE_ROWS = 59;
const AXIS_TICKS = [0, 6, 12, 18, 24, 30, 36, 42, 47];
const ZOOM_STEPS = [0.5, 0.65, 0.75, 0.85, 1.0, 1.15];

const REPORT_FONT_SANS = '"DM Sans", ui-sans-serif, system-ui, -apple-system, sans-serif';

function fmtInt(value: number): string {
  const clean = Math.abs(value) < 1e-9 ? 0 : value;
  return Math.round(clean).toLocaleString('en-US');
}

function fmtKw(value: number, decimals = 1): string {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  const clean = Math.abs(rounded) < 1e-9 ? 0 : rounded;
  return clean.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtPct(value: number, decimals = 1): string {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  const clean = Math.abs(rounded) < 1e-9 ? 0 : rounded;
  return `${clean.toFixed(decimals)}%`;
}

function fmtRm(value: number, decimals = 0): string {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  const clean = Math.abs(rounded) < 1e-9 ? 0 : rounded;
  const absFormatted = Math.abs(clean).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return clean < 0 ? `−RM ${absFormatted}` : `RM ${absFormatted}`;
}

function fmtRmCompact(value: number): string {
  const clean = Math.abs(value) < 0.5 ? 0 : value;
  const abs = Math.abs(clean);
  const sign = clean < 0 ? '−' : '';
  if (abs >= 1_000_000) {
    return `${sign}RM ${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 10_000) {
    return `${sign}RM ${(abs / 1_000).toFixed(0)}k`;
  }
  return `${sign}RM ${Math.round(abs).toLocaleString('en-US')}`;
}

function getContiguousPeakSegments(intervals: IntervalResult[]): Array<[number, number]> {
  const segments: Array<[number, number]> = [];
  let start: number | null = null;
  for (const r of intervals) {
    if (r.inPeakPeriod && start === null) {
      start = r.interval;
    } else if (!r.inPeakPeriod && start !== null) {
      segments.push([start, r.interval - 1]);
      start = null;
    }
  }
  if (start !== null) {
    segments.push([start, intervals.length - 1]);
  }
  return segments;
}

function strategyDisplayName(strategy: SimulationParams['chargingStrategy']): string {
  if (strategy === 'cap_aware') return 'Cap-Aware';
  if (strategy === 'offpeak_solar') return 'Solar + Off-Peak';
  return 'Excess PV Only';
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const checks: Array<[number, number]> = [
    [-dx, x1 - rx],
    [dx, rx + rw - x1],
    [-dy, y1 - ry],
    [dy, ry + rh - y1],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function MarginGuides({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-[13mm] border border-dashed border-sky-500/45 print:hidden z-20"
    >
      <span className="absolute -top-4 left-0 text-[9px] uppercase tracking-[0.04em] text-sky-500">
        13 mm margin · Printable area 184 × 271 mm
      </span>
    </div>
  );
}

function ReportSectionHeading({
  number,
  title,
  rightNote,
}: {
  number: string;
  title: string;
  rightNote?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-[#D4D4D8] pb-1 mb-2">
      <h2 className="text-[9.5pt] font-bold tracking-[-0.01em] text-[#18181B] leading-tight">
        <span className="text-[#C2410C] mr-1.5">{number}</span>
        {title}
      </h2>
      {rightNote && (
        <span className="text-[7.2pt] text-[#52525B] tabular-nums whitespace-nowrap">
          {rightNote}
        </span>
      )}
    </div>
  );
}

function ReportRunningHeader({
  scopeLabel,
  displayDate,
}: {
  scopeLabel: string;
  displayDate: string;
}) {
  return (
    <header className="pb-1.5 mb-2.5 border-b border-[#D4D4D8] flex items-baseline justify-between gap-4 shrink-0 text-[7.2pt] text-[#52525B] tabular-nums">
      <div className="truncate">
        <span className="font-bold text-[#18181B]">Microgrid Peak Shaving &amp; Financial Report</span>
      </div>
      <div className="whitespace-nowrap shrink-0">
        <span>Scope: {scopeLabel}</span>
        <span className="mx-1.5 text-[#A1A1AA]">·</span>
        <span>Profile: {displayDate}</span>
      </div>
    </header>
  );
}

function A4PageFooter({
  pageNumber,
  totalPages,
}: {
  pageNumber: number;
  totalPages: number;
}) {
  return (
    <footer className="mt-auto pt-1.5 border-t border-[#E4E4E7] flex items-center justify-between text-[7pt] text-[#71717A] tabular-nums shrink-0">
      <span>Commercial BESS &amp; Solar PV Dispatch Simulation · TNB Non-Domestic Tariff Model</span>
      <span className="font-semibold text-[#18181B] whitespace-nowrap">
        Page {pageNumber} of {totalPages}
      </span>
    </footer>
  );
}

function ReportDispatchChartsSvg({
  intervals,
  summary,
  params,
  timeConvention,
}: {
  intervals: IntervalResult[];
  summary: DaySimulationResult['output']['summary'];
  params: SimulationParams;
  timeConvention: TimeConvention;
}) {
  const lastIndex = INTERVALS_PER_DAY - 1;
  const peakSegments = summary.isPeakWindowActive ? getContiguousPeakSegments(intervals) : [];
  const peakWindowLabel = formatPeakWindowRange(params.peakStartMinutes, params.peakEndMinutes);

  // Fig 1: 24-Hour Load, Solar PV & Net Demand (860 x 286)
  const w1 = 860;
  const h1 = 286;
  const pad1 = { top: 22, right: 24, bottom: 24, left: 54 };
  const plotW1 = w1 - pad1.left - pad1.right;
  const plotH1 = h1 - pad1.top - pad1.bottom;

  const allValues = intervals.flatMap((r) => [
    r.loadKw,
    r.pvKw,
    r.netBeforeKw,
    r.netAfterKw,
    params.targetCapKw,
  ]);
  const rawMax = Math.max(1000, ...allValues);
  const rawMin = Math.min(0, ...allValues);
  const yMax1 = Math.ceil(rawMax / 200) * 200;
  const yMin1 = rawMin < 0 ? Math.floor(rawMin / 200) * 200 : 0;

  const xFor1 = (idx: number) => pad1.left + (idx / lastIndex) * plotW1;
  const halfStep1 = plotW1 / lastIndex / 2;
  const yForKw1 = (kw: number) =>
    pad1.top + ((yMax1 - kw) / Math.max(1, yMax1 - yMin1)) * plotH1;

  const poly1 = (getter: (r: IntervalResult) => number) =>
    intervals.map((r) => `${xFor1(r.interval).toFixed(1)},${yForKw1(getter(r)).toFixed(1)}`).join(' ');

  const pvAreaPath =
    `M ${xFor1(0).toFixed(1)},${yForKw1(0).toFixed(1)} ` +
    intervals.map((r) => `L ${xFor1(r.interval).toFixed(1)},${yForKw1(r.pvKw).toFixed(1)}`).join(' ') +
    ` L ${xFor1(lastIndex).toFixed(1)},${yForKw1(0).toFixed(1)} Z`;

  const shavedAreaPath =
    `M ${intervals
      .map(
        (r) =>
          `${xFor1(r.interval).toFixed(1)},${yForKw1(
            Math.max(r.netBeforeKw, r.netAfterKw)
          ).toFixed(1)}`
      )
      .join(' L ')} ` +
    `L ${[...intervals]
      .reverse()
      .map((r) => `${xFor1(r.interval).toFixed(1)},${yForKw1(r.netAfterKw).toFixed(1)}`)
      .join(' L ')} Z`;

  const yTicks1: number[] = [];
  const step1 = yMax1 - yMin1 > 1400 ? 400 : 200;
  for (let v = yMin1; v <= yMax1; v += step1) yTicks1.push(v);

  const capLineY = yForKw1(params.targetCapKw);
  const capLabelText = `Target Cap: ${fmtInt(params.targetCapKw)} kW`;
  const capPlaceBelow = capLineY - pad1.top < 18;
  const capTextY = capPlaceBelow ? capLineY + 12 : capLineY - 5;

  // Fig 2: BESS Power & SOC (860 x 224)
  const w2 = 860;
  const h2 = 224;
  const pad2 = { top: 16, right: 44, bottom: 24, left: 54 };
  const plotW2 = w2 - pad2.left - pad2.right;
  const plotH2 = h2 - pad2.top - pad2.bottom;
  const pBound = Math.max(100, Math.ceil(params.bessPowerKw / 100) * 100);
  const yForPower2 = (kw: number) => pad2.top + ((pBound - kw) / (2 * pBound)) * plotH2;
  const yForSoc2 = (pct: number) => pad2.top + ((100 - pct) / 100) * plotH2;
  const xFor2 = (idx: number) => pad2.left + (idx / lastIndex) * plotW2;
  const halfStep2 = plotW2 / lastIndex / 2;
  const barWidth2 = Math.max(5, plotW2 / INTERVALS_PER_DAY - 3);
  const socLinePoints = intervals
    .map((r) => `${xFor2(r.interval).toFixed(1)},${yForSoc2(r.socEndPct).toFixed(1)}`)
    .join(' ');

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
      {/* Fig 1 */}
      <div
        className="min-h-0 flex flex-col border border-[#E4E4E7] bg-white px-2.5 py-2"
        style={{ flexGrow: h1, flexBasis: 0 }}
      >
        <div className="flex items-center justify-between gap-2 mb-1 shrink-0">
          <span className="text-[7.4pt] font-bold text-[#18181B]">
            Fig 1. 24-Hour Commercial Load, Solar PV &amp; Grid Net Demand (kW)
          </span>
          <div className="flex items-center gap-3 text-[6.7pt] text-[#52525B]">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="w-3 h-0 border-t-[1.5px] border-dotted border-[#52525B] inline-block" />
              Facility Load
            </span>
            <span className="inline-flex items-center gap-1 text-[#B45309] whitespace-nowrap">
              <span className="w-2 h-2 bg-amber-500/35 border border-[#B45309] inline-block" />
              Solar PV
            </span>
            <span className="inline-flex items-center gap-1 text-[#18181B] whitespace-nowrap">
              <span className="w-3 h-0 border-t-[1.5px] border-dashed border-[#3F3F46] inline-block" />
              Net Pre-BESS
            </span>
            <span className="inline-flex items-center gap-1 text-[#C2410C] font-semibold whitespace-nowrap">
              <span className="w-3 h-0.5 bg-[#C2410C] inline-block" />
              Net Post-BESS
            </span>
            <span className="inline-flex items-center gap-1 text-[#047857] whitespace-nowrap">
              <span className="w-2 h-2 bg-emerald-600/20 border border-[#047857] inline-block" />
              Peak Shaved
            </span>
          </div>
        </div>

        <svg viewBox={`0 0 ${w1} ${h1}`} className="w-full flex-1 min-h-0 block">
          <rect x={pad1.left} y={pad1.top} width={plotW1} height={plotH1} fill="#FAFAFA" />

          {peakSegments.map(([segStart, segEnd], segIdx) => {
            const x1 = Math.max(pad1.left, xFor1(segStart) - halfStep1);
            const x2 = Math.min(pad1.left + plotW1, xFor1(segEnd) + halfStep1);
            return (
              <g key={`${segStart}-${segEnd}`}>
                <rect
                  x={x1}
                  y={pad1.top}
                  width={Math.max(1, x2 - x1)}
                  height={plotH1}
                  fill="rgba(234, 88, 12, 0.05)"
                />
                <line
                  x1={x1}
                  y1={pad1.top}
                  x2={x1}
                  y2={pad1.top + plotH1}
                  stroke="rgba(194, 65, 12, 0.35)"
                  strokeWidth="0.9"
                  strokeDasharray="3 3"
                />
                <line
                  x1={x2}
                  y1={pad1.top}
                  x2={x2}
                  y2={pad1.top + plotH1}
                  stroke="rgba(194, 65, 12, 0.35)"
                  strokeWidth="0.9"
                  strokeDasharray="3 3"
                />
                {segIdx === 0 && (
                  <text
                    x={x1 + 5}
                    y={pad1.top - 5}
                    fill="#C2410C"
                    fontSize="8.5"
                    fontWeight="600"
                    fontFamily={REPORT_FONT_SANS}
                  >
                    Peak Window {peakWindowLabel}
                  </text>
                )}
              </g>
            );
          })}

          {yTicks1.map((tick) => {
            const y = yForKw1(tick);
            return (
              <g key={tick}>
                <line
                  x1={pad1.left}
                  y1={y}
                  x2={w1 - pad1.right}
                  y2={y}
                  stroke={tick === 0 ? '#A1A1AA' : '#E4E4E7'}
                  strokeWidth="0.9"
                />
                <text
                  x={pad1.left - 7}
                  y={y + 3}
                  textAnchor="end"
                  fill="#52525B"
                  fontSize="9"
                  fontFamily={REPORT_FONT_SANS}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {fmtInt(tick)}
                </text>
              </g>
            );
          })}

          <text
            x={13}
            y={pad1.top + plotH1 / 2}
            transform={`rotate(-90 13 ${pad1.top + plotH1 / 2})`}
            textAnchor="middle"
            fill="#71717A"
            fontSize="8.5"
            fontWeight="600"
            fontFamily={REPORT_FONT_SANS}
          >
            Power (kW)
          </text>

          {AXIS_TICKS.map((idx) => {
            const x = xFor1(idx);
            return (
              <g key={idx}>
                <line
                  x1={x}
                  y1={pad1.top}
                  x2={x}
                  y2={pad1.top + plotH1}
                  stroke="#F4F4F5"
                  strokeWidth="0.9"
                />
                <text
                  x={x}
                  y={h1 - 6}
                  textAnchor="middle"
                  fill="#52525B"
                  fontSize="8.8"
                  fontFamily={REPORT_FONT_SANS}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatIntervalLabel(idx, timeConvention)}
                </text>
              </g>
            );
          })}

          <path d={shavedAreaPath} fill="#047857" fillOpacity="0.14" />
          <path d={pvAreaPath} fill="#D97706" fillOpacity="0.14" />
          <polyline fill="none" stroke="#B45309" strokeWidth="1.4" points={poly1((r) => r.pvKw)} />
          <polyline
            fill="none"
            stroke="#71717A"
            strokeWidth="1.2"
            strokeDasharray="2 3"
            points={poly1((r) => r.loadKw)}
          />
          <polyline
            fill="none"
            stroke="#3F3F46"
            strokeWidth="1.35"
            strokeDasharray="5 3"
            points={poly1((r) => r.netBeforeKw)}
          />

          <line
            x1={pad1.left}
            y1={capLineY}
            x2={w1 - pad1.right}
            y2={capLineY}
            stroke="#DC2626"
            strokeWidth="1.2"
            strokeDasharray="6 3"
          />
          <rect
            x={w1 - pad1.right - 110}
            y={capTextY - 9}
            width={106}
            height={12}
            fill="rgba(255,255,255,0.9)"
          />
          <text
            x={w1 - pad1.right - 6}
            y={capTextY}
            textAnchor="end"
            fill="#DC2626"
            fontSize="8.5"
            fontWeight="700"
            fontFamily={REPORT_FONT_SANS}
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {capLabelText}
          </text>

          <polyline
            fill="none"
            stroke="#C2410C"
            strokeWidth="2.1"
            strokeLinejoin="round"
            points={poly1((r) => r.netAfterKw)}
          />
          <circle
            cx={xFor1(summary.peakAfterInterval)}
            cy={yForKw1(summary.peakAfterKw)}
            r="3.8"
            fill="#C2410C"
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* Fig 2 */}
      <div
        className="min-h-0 flex flex-col border border-[#E4E4E7] bg-white px-2.5 py-2"
        style={{ flexGrow: h2, flexBasis: 0 }}
      >
        <div className="flex items-center justify-between gap-2 mb-1 shrink-0">
          <span className="text-[7.4pt] font-bold text-[#18181B]">
            Fig 2. BESS Charge / Discharge Power (kW) &amp; State of Charge (%)
          </span>
          <div className="flex items-center gap-3 text-[6.7pt]">
            <span className="inline-flex items-center gap-1 text-[#0369A1] whitespace-nowrap">
              <span className="w-2 h-2 bg-[#0284C7] inline-block" />
              Charge (+kW)
            </span>
            <span className="inline-flex items-center gap-1 text-[#047857] whitespace-nowrap">
              <span className="w-2 h-2 bg-[#059669] inline-block" />
              Discharge (−kW)
            </span>
            <span className="inline-flex items-center gap-1 text-[#6D28D9] font-semibold whitespace-nowrap">
              <span className="w-3 h-0.5 bg-[#6D28D9] inline-block" />
              SOC (%)
            </span>
          </div>
        </div>

        <svg viewBox={`0 0 ${w2} ${h2}`} className="w-full flex-1 min-h-0 block">
          <rect
            x={pad2.left}
            y={pad2.top}
            width={plotW2}
            height={Math.max(0, yForSoc2(params.socMaxPct) - pad2.top)}
            fill="rgba(24,24,27,0.03)"
          />
          <rect
            x={pad2.left}
            y={yForSoc2(params.socMinPct)}
            width={plotW2}
            height={Math.max(0, pad2.top + plotH2 - yForSoc2(params.socMinPct))}
            fill="rgba(220,38,38,0.04)"
          />

          {peakSegments.map(([segStart, segEnd]) => {
            const x1 = Math.max(pad2.left, xFor2(segStart) - halfStep2);
            const x2 = Math.min(pad2.left + plotW2, xFor2(segEnd) + halfStep2);
            return (
              <rect
                key={`p2-${segStart}-${segEnd}`}
                x={x1}
                y={pad2.top}
                width={Math.max(1, x2 - x1)}
                height={plotH2}
                fill="rgba(234, 88, 12, 0.04)"
              />
            );
          })}

          {[-pBound, -pBound / 2, 0, pBound / 2, pBound].map((val) => {
            const y = yForPower2(val);
            return (
              <g key={val}>
                <line
                  x1={pad2.left}
                  y1={y}
                  x2={w2 - pad2.right}
                  y2={y}
                  stroke={val === 0 ? '#A1A1AA' : '#E4E4E7'}
                  strokeWidth="0.8"
                />
                <text
                  x={pad2.left - 7}
                  y={y + 3}
                  textAnchor="end"
                  fill="#52525B"
                  fontSize="8.5"
                  fontFamily={REPORT_FONT_SANS}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {val > 0 ? `+${fmtInt(val)}` : fmtInt(val)}
                </text>
              </g>
            );
          })}

          {[0, 25, 50, 75, 100].map((pct) => (
            <text
              key={pct}
              x={w2 - pad2.right + 7}
              y={yForSoc2(pct) + 3}
              textAnchor="start"
              fill="#6D28D9"
              fontSize="8.5"
              fontFamily={REPORT_FONT_SANS}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {pct}%
            </text>
          ))}

          <text
            x={13}
            y={pad2.top + plotH2 / 2}
            transform={`rotate(-90 13 ${pad2.top + plotH2 / 2})`}
            textAnchor="middle"
            fill="#71717A"
            fontSize="8.2"
            fontWeight="600"
            fontFamily={REPORT_FONT_SANS}
          >
            BESS (kW)
          </text>

          <line
            x1={pad2.left}
            y1={yForSoc2(params.socMaxPct)}
            x2={w2 - pad2.right}
            y2={yForSoc2(params.socMaxPct)}
            stroke="#7C3AED"
            strokeOpacity="0.45"
            strokeDasharray="4 3"
          />
          <line
            x1={pad2.left}
            y1={yForSoc2(params.socMinPct)}
            x2={w2 - pad2.right}
            y2={yForSoc2(params.socMinPct)}
            stroke="#DC2626"
            strokeOpacity="0.45"
            strokeDasharray="4 3"
          />

          {intervals.map((r) => {
            const x = xFor2(r.interval) - barWidth2 / 2;
            const yZero = yForPower2(0);
            const yVal = yForPower2(r.bessKw);
            return (
              <rect
                key={r.interval}
                x={x}
                y={Math.min(yZero, yVal)}
                width={barWidth2}
                height={Math.max(1, Math.abs(yVal - yZero))}
                fill={
                  r.bessKw > 0.05
                    ? '#0284C7'
                    : r.bessKw < -0.05
                    ? '#059669'
                    : '#D4D4D8'
                }
                fillOpacity="0.82"
              />
            );
          })}

          {AXIS_TICKS.map((idx) => (
            <text
              key={idx}
              x={xFor2(idx)}
              y={h2 - 6}
              textAnchor="middle"
              fill="#52525B"
              fontSize="8.5"
              fontFamily={REPORT_FONT_SANS}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {formatIntervalLabel(idx, timeConvention)}
            </text>
          ))}

          <polyline
            fill="none"
            stroke="#6D28D9"
            strokeWidth="1.9"
            strokeLinejoin="round"
            points={socLinePoints}
          />
        </svg>
      </div>

    </div>
  );
}

function ReportCashFlowSvg({
  analysis,
}: {
  analysis: FinancialAnalysisResult;
}) {
  const rows = analysis.cashFlowTimeline;
  const nYears = Math.max(1, rows.length - 1);
  const w = 840;
  const h = 270;
  const pad = { top: 24, right: 24, bottom: 24, left: 66 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const allY = rows.flatMap((r) => [r.cumulativeCashFlowRm, r.netCashFlowRm, 0]);
  const rawMin = Math.min(...allY, -1000);
  const rawMax = Math.max(...allY, 1000);
  const range = Math.max(1, rawMax - rawMin);
  const yMin = rawMin - range * 0.1;
  const yMax = rawMax + range * 0.14;

  const xForYear = (yr: number) => pad.left + (yr / nYears) * plotW;
  const yForRm = (rm: number) => pad.top + ((yMax - rm) / Math.max(1, yMax - yMin)) * plotH;
  const yZero = yForRm(0);
  const barWidth = Math.max(
    3,
    Math.min(26, plotW / Math.max(1, rows.length) - (rows.length > 40 ? 1.8 : 5))
  );

  const cumPolyline = rows
    .map((r) => `${xForYear(r.year).toFixed(1)},${yForRm(r.cumulativeCashFlowRm).toFixed(1)}`)
    .join(' ');

  const yTicks: number[] = [];
  for (let i = 0; i <= 4; i++) {
    yTicks.push(yMin + (i / 4) * (yMax - yMin));
  }

  const labelStep = nYears > 75 ? 10 : nYears > 40 ? 5 : nYears > 20 ? 2 : 1;

  // Smart collision-free Payback Callout offset from trend line & bars
  const paybackCallout = (() => {
    if (analysis.breakEvenYearNumber === null) return null;
    const beIdx = analysis.breakEvenYearNumber;
    const beRow = rows[beIdx];
    if (!beRow) return null;

    const beNodeX = xForYear(beIdx);
    const beNodeY = yForRm(beRow.cumulativeCashFlowRm);
    const labelText = `Payback: Year ${
      analysis.simplePaybackYears !== null ? analysis.simplePaybackYears.toFixed(1) : beIdx
    }`;
    const badgeW = Math.max(106, Math.round(labelText.length * 5.8 + 16));
    const badgeH = 17;

    const cumPoints = rows.map((r) => ({
      x: xForYear(r.year),
      y: yForRm(r.cumulativeCashFlowRm),
    }));
    const barRects = rows.map((r) => {
      const cx = xForYear(r.year);
      const yVal = yForRm(r.netCashFlowRm);
      return {
        x: cx - barWidth / 2,
        y: Math.min(yZero, yVal),
        w: barWidth,
        h: Math.max(1.5, Math.abs(yVal - yZero)),
      };
    });

    const candidates = [
      { x: beNodeX - badgeW - 18, y: beNodeY - badgeH - 22 },
      { x: beNodeX - badgeW - 22, y: pad.top + 4 },
      { x: beNodeX + 18, y: yZero + 14 },
      { x: beNodeX - badgeW / 2, y: yZero + 14 },
      { x: beNodeX - badgeW - 16, y: yZero + 14 },
      { x: beNodeX + 16, y: Math.max(pad.top + 4, beNodeY - badgeH - 26) },
      { x: beNodeX - badgeW / 2, y: Math.max(pad.top + 4, beNodeY - badgeH - 30) },
      { x: pad.left + 8, y: pad.top + 4 },
    ];

    const minX = pad.left + 4;
    const maxX = Math.max(minX, w - pad.right - badgeW - 4);
    const minY = pad.top + 3;
    const maxY = Math.max(minY, pad.top + plotH - badgeH - 3);

    let best = { x: minX, y: minY, score: Infinity };
    for (const cand of candidates) {
      const rx = Math.max(minX, Math.min(maxX, cand.x));
      const ry = Math.max(minY, Math.min(maxY, cand.y));
      const padBox = 5;
      let score = 0;

      for (let i = 0; i < cumPoints.length - 1; i++) {
        const p1 = cumPoints[i];
        const p2 = cumPoints[i + 1];
        if (
          segmentIntersectsRect(
            p1.x,
            p1.y,
            p2.x,
            p2.y,
            rx - padBox,
            ry - padBox,
            badgeW + padBox * 2,
            badgeH + padBox * 2
          )
        ) {
          score += 1200;
        }
      }

      for (const pt of cumPoints) {
        if (
          pt.x >= rx - 8 &&
          pt.x <= rx + badgeW + 8 &&
          pt.y >= ry - 8 &&
          pt.y <= ry + badgeH + 8
        ) {
          score += 900;
        }
      }

      for (const bar of barRects) {
        if (
          rectsOverlap(
            rx - 4,
            ry - 4,
            badgeW + 8,
            badgeH + 8,
            bar.x,
            bar.y,
            bar.w,
            bar.h
          )
        ) {
          score += 400;
        }
      }

      if (yZero >= ry - 3 && yZero <= ry + badgeH + 3) {
        score += 150;
      }

      const dist = Math.hypot(rx + badgeW / 2 - beNodeX, ry + badgeH / 2 - beNodeY);
      score += dist * 0.22;

      if (score < best.score) {
        best = { x: rx, y: ry, score };
      }
    }

    const anchorX = Math.max(best.x, Math.min(best.x + badgeW, beNodeX));
    const anchorY = beNodeY < best.y ? best.y : beNodeY > best.y + badgeH ? best.y + badgeH : best.y + badgeH / 2;

    return {
      x: best.x,
      y: best.y,
      w: badgeW,
      h: badgeH,
      anchorX,
      anchorY,
      beNodeX,
      beNodeY,
      labelText,
    };
  })();

  return (
    <div className="border border-[#E4E4E7] bg-white px-2.5 py-2 shrink-0 break-inside-avoid">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[7.4pt] font-bold text-[#18181B]">
          Fig 3. Cumulative Cash Flow &amp; Annual Net Inflows (Year 0 – Year {nYears})
        </span>
        <div className="flex items-center gap-3 text-[6.7pt]">
          <span className="inline-flex items-center gap-1 text-[#C2410C] whitespace-nowrap">
            <span className="w-2 h-2 bg-[#C2410C] inline-block" />
            CAPEX (Yr 0)
          </span>
          <span className="inline-flex items-center gap-1 text-[#047857] whitespace-nowrap">
            <span className="w-2 h-2 bg-[#059669] inline-block" />
            Net Op Savings
          </span>
          <span className="inline-flex items-center gap-1 text-[#0369A1] whitespace-nowrap">
            <span className="w-2 h-2 bg-[#0284C7] inline-block" />
            CA Rebate
          </span>
          <span className="inline-flex items-center gap-1 text-[#6D28D9] whitespace-nowrap">
            <span className="w-2 h-2 bg-[#7C3AED] inline-block" />
            GITA Rebate
          </span>
          <span className="inline-flex items-center gap-1 text-[#18181B] font-semibold whitespace-nowrap">
            <span className="w-3 h-0.5 bg-[#18181B] inline-block" />
            Cumulative CF
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block">
        <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="#FAFAFA" />

        {yTicks.map((tick, idx) => {
          const y = yForRm(tick);
          return (
            <g key={idx}>
              <line
                x1={pad.left}
                y1={y}
                x2={w - pad.right}
                y2={y}
                stroke="#E4E4E7"
                strokeWidth="0.9"
              />
              <text
                x={pad.left - 7}
                y={y + 3}
                textAnchor="end"
                fill="#52525B"
                fontSize="8.5"
                fontFamily={REPORT_FONT_SANS}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {fmtRmCompact(tick)}
              </text>
            </g>
          );
        })}

        <line
          x1={pad.left}
          y1={yZero}
          x2={w - pad.right}
          y2={yZero}
          stroke="#71717A"
          strokeWidth="1"
          strokeDasharray="4 3"
        />

        {rows.map((r) => {
          const cx = xForYear(r.year);
          const yVal = yForRm(r.netCashFlowRm);
          const barH = Math.max(1.5, Math.abs(yVal - yZero));
          const yTop = Math.min(yZero, yVal);
          const opNetRm = r.grossSavingsRm - r.omCostRm;
          const caRm = Math.max(0, r.caRebateRm);
          const isPositiveYear = r.year > 0 && r.netCashFlowRm > 0;
          const opTopRm = Math.max(0, opNetRm);
          const caTopRm = Math.min(r.netCashFlowRm, Math.max(0, opNetRm + caRm));
          const yOpTop = yForRm(opTopRm);
          const yCaTop = yForRm(caTopRm);
          const opBarH = Math.max(0, yZero - yOpTop);
          const caBarH = Math.max(0, yOpTop - yCaTop);
          const gitaBarH = Math.max(0, yCaTop - yVal);
          const showLabel =
            r.year === 0 ||
            r.year === nYears ||
            (r.year % labelStep === 0 &&
              (nYears === 0 || (nYears - r.year) * (plotW / nYears) >= 24));
          return (
            <g key={r.year}>
              {isPositiveYear ? (
                <>
                  {opBarH > 0.5 && (
                    <rect
                      x={cx - barWidth / 2}
                      y={yOpTop}
                      width={barWidth}
                      height={opBarH}
                      fill="#059669"
                      fillOpacity="0.72"
                    />
                  )}
                  {caBarH > 0.5 && (
                    <rect
                      x={cx - barWidth / 2}
                      y={yCaTop}
                      width={barWidth}
                      height={caBarH}
                      fill="#0284C7"
                      fillOpacity="0.82"
                    />
                  )}
                  {gitaBarH > 0.5 && (
                    <rect
                      x={cx - barWidth / 2}
                      y={yVal}
                      width={barWidth}
                      height={gitaBarH}
                      fill="#7C3AED"
                      fillOpacity="0.78"
                    />
                  )}
                </>
              ) : (
                <rect
                  x={cx - barWidth / 2}
                  y={yTop}
                  width={barWidth}
                  height={barH}
                  fill={
                    r.year === 0
                      ? '#C2410C'
                      : r.netCashFlowRm >= 0
                      ? '#059669'
                      : '#D97706'
                  }
                  fillOpacity="0.76"
                />
              )}
              {showLabel && (
                <text
                  x={cx}
                  y={h - 6}
                  textAnchor="middle"
                  fill="#52525B"
                  fontSize="8.2"
                  fontFamily={REPORT_FONT_SANS}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  Y{r.year}
                </text>
              )}
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="#18181B"
          strokeWidth="2"
          strokeLinejoin="round"
          points={cumPolyline}
        />

        {rows.map((r) => {
          const cx = xForYear(r.year);
          const cy = yForRm(r.cumulativeCashFlowRm);
          const isBreakEven = analysis.breakEvenYearNumber === r.year;
          return (
            <circle
              key={`cf-pt-${r.year}`}
              cx={cx}
              cy={cy}
              r={isBreakEven ? (rows.length > 45 ? 3.2 : 4) : rows.length > 45 ? 1.5 : 2.6}
              fill={r.cumulativeCashFlowRm >= 0 ? '#047857' : '#C2410C'}
              stroke="#FFFFFF"
              strokeWidth="1.2"
            />
          );
        })}

        {paybackCallout && (
          <g>
            <line
              x1={paybackCallout.beNodeX}
              y1={paybackCallout.beNodeY}
              x2={paybackCallout.anchorX}
              y2={paybackCallout.anchorY}
              stroke="#047857"
              strokeWidth="1"
              strokeDasharray="2.5 2"
            />
            <rect
              x={paybackCallout.x}
              y={paybackCallout.y}
              width={paybackCallout.w}
              height={paybackCallout.h}
              rx="2"
              fill="#FFFFFF"
              stroke="#047857"
              strokeWidth="0.9"
            />
            <text
              x={paybackCallout.x + paybackCallout.w / 2}
              y={paybackCallout.y + 11.5}
              textAnchor="middle"
              fill="#047857"
              fontSize="8.5"
              fontWeight="700"
              fontFamily={REPORT_FONT_SANS}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {paybackCallout.labelText}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

function CashFlowLedgerTableBlock({
  rows,
  breakEvenYearNumber,
  compact,
  fillHeight = false,
}: {
  rows: CashFlowYearRow[];
  breakEvenYearNumber: number | null;
  compact: boolean;
  fillHeight?: boolean;
}) {
  const headerPad = compact ? 'py-[2.5px] px-[5px]' : 'py-1 px-2';
  const cellPad = compact ? 'py-[2px] px-[5px]' : 'py-[4.5px] px-2';

  return (
    <table
      className={`w-full ${fillHeight ? 'flex-1 h-full' : ''} border-collapse border border-[#D4D4D8] ${
        compact ? 'text-[6.5pt] leading-[1.18]' : 'text-[7.1pt]'
      } tabular-nums`}
    >
      <thead className={fillHeight ? 'h-[17px]' : undefined}>
        <tr
          className={`bg-[#F4F4F5] border-b border-[#D4D4D8] text-[#18181B] font-bold ${
            compact ? 'text-[6.3pt]' : 'text-[7pt]'
          } ${fillHeight ? 'h-[17px]' : ''}`}
        >
          <th className={`${headerPad} text-left whitespace-nowrap`}>Year</th>
          <th className={`${headerPad} text-right whitespace-nowrap`}>PV Eff.</th>
          <th className={`${headerPad} text-right whitespace-nowrap`}>Gross Sav.</th>
          <th className={`${headerPad} text-right whitespace-nowrap`}>O&amp;M Cost</th>
          <th className={`${headerPad} text-right whitespace-nowrap`}>CA Rebate</th>
          <th className={`${headerPad} text-right whitespace-nowrap`}>GITA Rebate</th>
          <th className={`${headerPad} text-right whitespace-nowrap`}>Net CF</th>
          <th className={`${headerPad} text-right whitespace-nowrap`}>Cumul. CF</th>
          <th className={`${headerPad} text-right whitespace-nowrap`}>ROI</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const isBreakEven = breakEvenYearNumber === r.year;
          return (
            <tr
              key={r.year}
              className={`border-b border-[#E4E4E7] ${
                r.year === 0
                  ? 'bg-orange-50/70'
                  : isBreakEven
                  ? 'bg-emerald-50/80 font-semibold'
                  : r.year % 2 === 1
                  ? 'bg-[#FAFAFA]'
                  : 'bg-white'
              }`}
            >
              <td className={`${cellPad} font-semibold text-[#18181B] whitespace-nowrap`}>
                {r.year === 0
                  ? 'Year 0 (CAPEX)'
                  : isBreakEven
                  ? `Year ${r.year} (Break-Even)`
                  : `Year ${r.year}`}
                {r.year > 0 && r.tariffMultiplier > 1.0001
                  ? ` (×${r.tariffMultiplier.toFixed(2)})`
                  : ''}
              </td>
              <td className={`${cellPad} text-right text-[#B45309] whitespace-nowrap`}>
                {r.year === 0 ? '—' : fmtPct(r.pvEfficiencyFactor * 100)}
              </td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                {r.year === 0 ? '—' : fmtRm(r.grossSavingsRm, 0)}
              </td>
              <td className={`${cellPad} text-right text-[#52525B] whitespace-nowrap`}>
                {r.year === 0 ? '—' : `−${fmtRm(r.omCostRm, 0)}`}
              </td>
              <td className={`${cellPad} text-right text-[#0369A1] whitespace-nowrap`}>
                {r.year === 0 || r.caRebateRm <= 0 ? '—' : `+${fmtRm(r.caRebateRm, 0)}`}
              </td>
              <td className={`${cellPad} text-right text-[#6D28D9] whitespace-nowrap`}>
                {r.year === 0 || r.gitaRebateRm <= 0 ? '—' : `+${fmtRm(r.gitaRebateRm, 0)}`}
              </td>
              <td
                className={`${cellPad} text-right font-semibold whitespace-nowrap ${
                  r.netCashFlowRm >= 0 ? 'text-[#047857]' : 'text-[#C2410C]'
                }`}
              >
                {fmtRm(r.netCashFlowRm, 0)}
              </td>
              <td
                className={`${cellPad} text-right font-semibold whitespace-nowrap ${
                  r.cumulativeCashFlowRm >= 0 ? 'text-[#047857]' : 'text-[#C2410C]'
                }`}
              >
                {fmtRm(r.cumulativeCashFlowRm, 0)}
              </td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                {r.roiPct >= 0 ? '+' : '−'}
                {fmtPct(Math.abs(r.roiPct))}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ReportBillComparisonTable({
  subsectionNumber,
  decomp,
  isMultiDayReport,
  evaluatedDaysCount,
  activeDayDisplayDate,
  mdBeforeKw,
  mdAfterKw,
  mdReductionKw,
  lvEeiEnabled,
}: {
  subsectionNumber: string;
  decomp: YearlyBillDecomposition;
  isMultiDayReport: boolean;
  evaluatedDaysCount: number;
  activeDayDisplayDate: string;
  mdBeforeKw: number;
  mdAfterKw: number;
  mdReductionKw: number;
  lvEeiEnabled: boolean;
}) {
  const tariff = decomp.effectiveTariff;
  const base = decomp.baselineMonthlyBill;
  const post = decomp.postMonthlyBill;
  const headerPad = 'py-1 px-2';
  const cellPad = 'py-[3.5px] px-2';
  const scopeTitle = isMultiDayReport ? `${evaluatedDaysCount}-Day Average` : activeDayDisplayDate;

  return (
    <div className="flex-1 min-h-0 flex flex-col break-inside-avoid">
      <div className="flex items-baseline justify-between gap-3 mb-1.5 text-[7.1pt] shrink-0">
        <span className="font-semibold text-[#18181B] whitespace-nowrap">
          {subsectionNumber} Year {decomp.year} Monthly &amp; Annual Bill Comparison ({scopeTitle})
        </span>
        <span className="text-[#52525B] tabular-nums whitespace-nowrap">
          PV Eff. {fmtPct(decomp.pvEfficiencyFactor * 100)} · Tariff ×
          {decomp.tariffMultiplier.toFixed(2)} · MD: {fmtKw(mdBeforeKw)} → {fmtKw(mdAfterKw)} kW
          (−{fmtKw(mdReductionKw)} kW)
        </span>
      </div>
      <table className="w-full flex-1 h-full border-collapse border border-[#D4D4D8] text-[7.1pt] tabular-nums">
        <thead className="h-[23px]">
          <tr className="h-[23px] bg-[#F4F4F5] border-b border-[#D4D4D8] text-[#18181B] text-[7pt] font-bold">
            <th className={`${headerPad} text-left whitespace-nowrap`}>Bill Component</th>
            <th className={`${headerPad} text-right whitespace-nowrap`}>Baseline Grid</th>
            <th className={`${headerPad} text-right whitespace-nowrap`}>Post-Microgrid</th>
            <th className={`${headerPad} text-right whitespace-nowrap`}>Monthly Savings</th>
            <th className={`${headerPad} text-right whitespace-nowrap`}>Annual Savings</th>
          </tr>
        </thead>
        <tbody>
          {tariff.isTou ? (
            <>
              <tr className="border-b border-[#E4E4E7]">
                <td className={cellPad}>
                  Peak Energy ({tariff.peakEnergySenPerKwh.toFixed(2)} sen/kWh ·{' '}
                  {fmtInt(base.peakEnergyKwh)} → {fmtInt(post.peakEnergyKwh)} kWh)
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {fmtRm(base.peakEnergyRm, 0)}
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {fmtRm(post.peakEnergyRm, 0)}
                </td>
                <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
                  {fmtRm(base.peakEnergyRm - post.peakEnergyRm, 0)}
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {fmtRm((base.peakEnergyRm - post.peakEnergyRm) * 12, 0)}
                </td>
              </tr>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                <td className={cellPad}>
                  Off-Peak Energy ({tariff.offPeakEnergySenPerKwh.toFixed(2)} sen/kWh ·{' '}
                  {fmtInt(base.offPeakEnergyKwh)} → {fmtInt(post.offPeakEnergyKwh)} kWh)
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {fmtRm(base.offPeakEnergyRm, 0)}
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {fmtRm(post.offPeakEnergyRm, 0)}
                </td>
                <td
                  className={`${cellPad} text-right font-semibold whitespace-nowrap ${
                    base.offPeakEnergyRm - post.offPeakEnergyRm >= 0
                      ? 'text-[#047857]'
                      : 'text-[#B45309]'
                  }`}
                >
                  {fmtRm(base.offPeakEnergyRm - post.offPeakEnergyRm, 0)}
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {fmtRm((base.offPeakEnergyRm - post.offPeakEnergyRm) * 12, 0)}
                </td>
              </tr>
            </>
          ) : (
            <tr className="border-b border-[#E4E4E7]">
              <td className={cellPad}>
                Energy Charge ({tariff.peakEnergySenPerKwh.toFixed(2)} sen/kWh ·{' '}
                {fmtInt(base.totalEnergyKwh)} → {fmtInt(post.totalEnergyKwh)} kWh)
              </td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                {fmtRm(base.peakEnergyRm + base.offPeakEnergyRm, 0)}
              </td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                {fmtRm(post.peakEnergyRm + post.offPeakEnergyRm, 0)}
              </td>
              <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
                {fmtRm(
                  base.peakEnergyRm +
                    base.offPeakEnergyRm -
                    (post.peakEnergyRm + post.offPeakEnergyRm),
                  0
                )}
              </td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                {fmtRm(
                  (base.peakEnergyRm +
                    base.offPeakEnergyRm -
                    (post.peakEnergyRm + post.offPeakEnergyRm)) *
                    12,
                  0
                )}
              </td>
            </tr>
          )}

          <tr className="border-b border-[#E4E4E7]">
            <td className={cellPad}>
              AFA ({fmtRm(base.afaRateRmPerKwh, 3)}/kWh · {fmtInt(base.totalEnergyKwh)} →{' '}
              {fmtInt(post.totalEnergyKwh)} kWh)
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(base.afaChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(post.afaChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
              {fmtRm(base.afaChargeRm - post.afaChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm((base.afaChargeRm - post.afaChargeRm) * 12, 0)}
            </td>
          </tr>

          <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
            <td className={cellPad}>
              Capacity Charge (
              {tariff.capacityUnit === 'rm_per_kw'
                ? `RM ${tariff.capacityValue.toFixed(2)}/kW · ${fmtKw(mdBeforeKw, 0)} → ${fmtKw(mdAfterKw, 0)} kW`
                : `${tariff.capacityValue.toFixed(2)} sen/kWh`}
              )
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(base.capacityChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(post.capacityChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
              {fmtRm(base.capacityChargeRm - post.capacityChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm((base.capacityChargeRm - post.capacityChargeRm) * 12, 0)}
            </td>
          </tr>

          <tr className="border-b border-[#E4E4E7]">
            <td className={cellPad}>
              Network Charge (
              {tariff.networkUnit === 'rm_per_kw'
                ? `RM ${tariff.networkValue.toFixed(2)}/kW · ${fmtKw(mdBeforeKw, 0)} → ${fmtKw(mdAfterKw, 0)} kW`
                : `${tariff.networkValue.toFixed(2)} sen/kWh`}
              )
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(base.networkChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(post.networkChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
              {fmtRm(base.networkChargeRm - post.networkChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm((base.networkChargeRm - post.networkChargeRm) * 12, 0)}
            </td>
          </tr>

          <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
            <td className={cellPad}>Retail Charge</td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(base.retailChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(post.retailChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#71717A] whitespace-nowrap`}>
              {fmtRm(0, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#71717A] whitespace-nowrap`}>
              {fmtRm(0, 0)}
            </td>
          </tr>

          {tariff.supportsEei && lvEeiEnabled && (
            <tr className="border-b border-[#E4E4E7]">
              <td className={cellPad}>EEI Incentive (−11.00 sen/kWh · 1–200 kWh)</td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                −{fmtRm(base.eeiDiscountRm, 0)}
              </td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                −{fmtRm(post.eeiDiscountRm, 0)}
              </td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                {fmtRm(post.eeiDiscountRm - base.eeiDiscountRm, 0)}
              </td>
              <td className={`${cellPad} text-right whitespace-nowrap`}>
                {fmtRm((post.eeiDiscountRm - base.eeiDiscountRm) * 12, 0)}
              </td>
            </tr>
          )}

          <tr className="border-b border-[#D4D4D8] bg-[#F4F4F5] font-semibold">
            <td className={cellPad}>Current Month Usage Charge (Subtotal)</td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(base.currentMonthUsageChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(post.currentMonthUsageChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#047857] whitespace-nowrap`}>
              {fmtRm(base.currentMonthUsageChargeRm - post.currentMonthUsageChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm((base.currentMonthUsageChargeRm - post.currentMonthUsageChargeRm) * 12, 0)}
            </td>
          </tr>

          <tr className="border-b border-[#E4E4E7]">
            <td className={cellPad}>
              KWTBB ({base.kwtbbRatePct.toFixed(1)}% of Usage Charge)
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(base.kwtbbChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(post.kwtbbChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
              {fmtRm(base.kwtbbChargeRm - post.kwtbbChargeRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm((base.kwtbbChargeRm - post.kwtbbChargeRm) * 12, 0)}
            </td>
          </tr>

          {tariff.isTou ? (
            <>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                <td className={cellPad}>
                  Excess Energy Peak Credit ({fmtInt(base.excessPeakEnergyKwh)} →{' '}
                  {fmtInt(post.excessPeakEnergyKwh)} kWh)
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {base.excessPeakCreditRm > 0 ? `−${fmtRm(base.excessPeakCreditRm, 0)}` : fmtRm(0, 0)}
                </td>
                <td className={`${cellPad} text-right text-[#0369A1] whitespace-nowrap`}>
                  {post.excessPeakCreditRm > 0 ? `−${fmtRm(post.excessPeakCreditRm, 0)}` : fmtRm(0, 0)}
                </td>
                <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
                  {fmtRm(post.excessPeakCreditRm - base.excessPeakCreditRm, 0)}
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {fmtRm((post.excessPeakCreditRm - base.excessPeakCreditRm) * 12, 0)}
                </td>
              </tr>
              <tr className="border-b border-[#E4E4E7]">
                <td className={cellPad}>
                  Excess Energy Off-Peak Credit ({fmtInt(base.excessOffPeakEnergyKwh)} →{' '}
                  {fmtInt(post.excessOffPeakEnergyKwh)} kWh)
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {base.excessOffPeakCreditRm > 0
                    ? `−${fmtRm(base.excessOffPeakCreditRm, 0)}`
                    : fmtRm(0, 0)}
                </td>
                <td className={`${cellPad} text-right text-[#0369A1] whitespace-nowrap`}>
                  {post.excessOffPeakCreditRm > 0
                    ? `−${fmtRm(post.excessOffPeakCreditRm, 0)}`
                    : fmtRm(0, 0)}
                </td>
                <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
                  {fmtRm(post.excessOffPeakCreditRm - base.excessOffPeakCreditRm, 0)}
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  {fmtRm((post.excessOffPeakCreditRm - base.excessOffPeakCreditRm) * 12, 0)}
                </td>
              </tr>
            </>
          ) : (
            (() => {
              const baseExcessCreditRm = base.excessPeakCreditRm + base.excessOffPeakCreditRm;
              const postExcessCreditRm = post.excessPeakCreditRm + post.excessOffPeakCreditRm;
              const excessSavingsRm = postExcessCreditRm - baseExcessCreditRm;
              return (
                <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                  <td className={cellPad}>
                    Excess Energy Export Credit ({fmtInt(base.totalExcessEnergyKwh)} →{' '}
                    {fmtInt(post.totalExcessEnergyKwh)} kWh)
                  </td>
                  <td className={`${cellPad} text-right whitespace-nowrap`}>
                    {baseExcessCreditRm > 0 ? `−${fmtRm(baseExcessCreditRm, 0)}` : fmtRm(0, 0)}
                  </td>
                  <td className={`${cellPad} text-right text-[#0369A1] whitespace-nowrap`}>
                    {postExcessCreditRm > 0 ? `−${fmtRm(postExcessCreditRm, 0)}` : fmtRm(0, 0)}
                  </td>
                  <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
                    {fmtRm(excessSavingsRm, 0)}
                  </td>
                  <td className={`${cellPad} text-right whitespace-nowrap`}>
                    {fmtRm(excessSavingsRm * 12, 0)}
                  </td>
                </tr>
              );
            })()
          )}

          <tr className="border-b border-[#D4D4D8] bg-[#FAFAFA]">
            <td className={cellPad}>
              SMP Credit ({fmtRm(base.smpRateRmPerKwh, 3)}/kWh ·{' '}
              {fmtInt(base.totalExcessEnergyKwh)} → {fmtInt(post.totalExcessEnergyKwh)} kWh)
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {base.smpCreditRm > 0 ? `−${fmtRm(base.smpCreditRm, 0)}` : fmtRm(0, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#0369A1] whitespace-nowrap`}>
              {post.smpCreditRm > 0 ? `−${fmtRm(post.smpCreditRm, 0)}` : fmtRm(0, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#047857] font-semibold whitespace-nowrap`}>
              {fmtRm(post.smpCreditRm - base.smpCreditRm, 0)}
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm((post.smpCreditRm - base.smpCreditRm) * 12, 0)}
            </td>
          </tr>

          <tr className="bg-[#F4F4F5] font-bold text-[#18181B]">
            <td className={cellPad}>
              Total Monthly / Annual Bill (PV {fmtRm(decomp.monthlyPvOffsetSavingsRm)} · BESS Arb{' '}
              {fmtRm(decomp.monthlyBessArbitrageSavingsRm)} · MD{' '}
              {fmtRm(decomp.monthlyDemandSavingsRm)})
            </td>
            <td className={`${cellPad} text-right whitespace-nowrap`}>
              {fmtRm(base.totalBillRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#C2410C] whitespace-nowrap`}>
              {fmtRm(post.totalBillRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#047857] whitespace-nowrap`}>
              {fmtRm(decomp.monthlyNetBillSavingsRm, 0)}
            </td>
            <td className={`${cellPad} text-right text-[#047857] whitespace-nowrap`}>
              {fmtRm(decomp.grossAnnualSavingsRm, 0)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function ReportPreviewModal({
  isOpen,
  onClose,
  params,
  metadata,
  days,
  dayResults,
  selectedDayIndex,
  selectedInterval,
  financialConfig,
  onSelectDay,
}: ReportPreviewModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const fontEmbedCssRef = useRef<string | null>(null);
  const [zoom, setZoom] = useState<number>(0.78);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [showMarginGuides, setShowMarginGuides] = useState<boolean>(false);
  const [reportScope, setReportScope] = useState<AutoSizeScope>('all_days');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [pdfProgress, setPdfProgress] = useState<number>(0);

  const computeFitZoom = useCallback(() => {
    const containerW = scrollRef.current?.clientWidth ?? window.innerWidth;
    const availableW = Math.max(320, containerW - 64);
    const fit = Math.min(1.0, Math.max(0.42, availableW / A4_WIDTH_PX));
    return Math.round(fit * 100) / 100;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setReportScope(dayResults.length > 1 ? 'all_days' : 'active_day');
    setCurrentPage(1);
    const timer = window.setTimeout(() => {
      setZoom(computeFitZoom());
      if (scrollRef.current) {
        scrollRef.current.scrollTop = 0;
      }
    }, 20);
    return () => window.clearTimeout(timer);
  }, [isOpen, computeFitZoom, dayResults.length]);

  const safeDayIndex = Math.min(selectedDayIndex, Math.max(0, dayResults.length - 1));
  const activeDay = dayResults[safeDayIndex] ?? dayResults[0];
  const summary = activeDay.output.summary;
  const intervals = activeDay.output.intervals;
  const timeConvention = metadata.timeConvention;

  const effectiveScope: AutoSizeScope = dayResults.length > 1 ? reportScope : 'active_day';
  const isMultiDayReport = effectiveScope === 'all_days' && dayResults.length > 1;

  const reportDatasetSummary = useMemo(
    () => summarizeDatasetSimulation(dayResults, params, effectiveScope, safeDayIndex),
    [dayResults, params, effectiveScope, safeDayIndex]
  );

  const reportAutoSize = useMemo(
    () =>
      autoSizeBessSystem({
        days,
        baseParams: params,
        desiredMaxDemandKw: params.targetCapKw,
        peakStartMinutes: params.peakStartMinutes,
        peakEndMinutes: params.peakEndMinutes,
        scope: effectiveScope,
        activeDayIndex: safeDayIndex,
        offPeakChargeToTransformer: params.offPeakChargeToTransformer,
        timeConvention,
      }),
    [days, params, effectiveScope, safeDayIndex, timeConvention]
  );

  const reportFinancialAnalysis = useMemo(
    () =>
      calculateFinancialAnalysis(
        dayResults,
        params,
        effectiveScope,
        safeDayIndex,
        financialConfig
      ),
    [dayResults, params, effectiveScope, safeDayIndex, financialConfig]
  );

  const activeSolarProfile = getSolarProfile(params.solarProfileId);
  const activeMonth = summary.month;
  const activeMonthLabel = formatMonthShortLabel(activeMonth);
  const pvSeasonalFactor = summary.pvSeasonalFactor;
  const effectivePvPeakKw = summary.pvEffectivePeakKw;

  const evaluatedDayResults = useMemo(
    () => (isMultiDayReport ? dayResults : [activeDay]),
    [isMultiDayReport, dayResults, activeDay]
  );

  const scopeAggregates = useMemo(() => {
    let minSocPct = Infinity;
    let maxSocPct = -Infinity;
    let totalLoadKwh = 0;
    let totalPvKwh = 0;
    let totalBreachHours = 0;

    for (const d of evaluatedDayResults) {
      const s = d.output.summary;
      if (s.minSocPct < minSocPct) minSocPct = s.minSocPct;
      if (s.maxSocPct > maxSocPct) maxSocPct = s.maxSocPct;
      totalLoadKwh += s.totalLoadKwh;
      totalPvKwh += s.totalPvKwh;
      totalBreachHours += s.isPeakWindowActive ? s.hoursAboveCapInWindow : s.hoursAboveCapAfter;
    }

    return {
      minSocPct: minSocPct === Infinity ? 0 : minSocPct,
      maxSocPct: maxSocPct === -Infinity ? 0 : maxSocPct,
      totalLoadKwh,
      totalPvKwh,
      totalBreachHours,
      pvCoveragePct: totalLoadKwh > 0 ? (totalPvKwh / totalLoadKwh) * 100 : 0,
    };
  }, [evaluatedDayResults]);

  const isWindowed = summary.isPeakWindowActive;
  const windowLabel = formatPeakWindowRange(params.peakStartMinutes, params.peakEndMinutes);
  const intervalsCheckedPerDay = isWindowed ? summary.peakWindowIntervals : INTERVALS_PER_DAY;
  const capMetInScope = reportDatasetSummary.totalBreachIntervals === 0;

  const cashFlowRows = reportFinancialAnalysis.cashFlowTimeline;
  const year1Decomp = reportFinancialAnalysis.yearlyBillDecompositions[0];
  const finalYearDecomp =
    reportFinancialAnalysis.yearlyBillDecompositions[
      reportFinancialAnalysis.yearlyBillDecompositions.length - 1
    ] ?? year1Decomp;
  const isDenseCashFlowTable = cashFlowRows.length > 16;
  const firstPageLedgerRows = cashFlowRows.slice(0, FIRST_LEDGER_PAGE_ROWS);
  const extraLedgerPages = useMemo(() => {
    const pages: CashFlowYearRow[][] = [];
    for (
      let i = FIRST_LEDGER_PAGE_ROWS;
      i < cashFlowRows.length;
      i += CONTINUATION_LEDGER_PAGE_ROWS
    ) {
      pages.push(cashFlowRows.slice(i, i + CONTINUATION_LEDGER_PAGE_ROWS));
    }
    return pages;
  }, [cashFlowRows]);
  const totalPages = BASE_REPORT_PAGES + extraLedgerPages.length;

  useEffect(() => {
    setCurrentPage((prev) => Math.min(prev, totalPages));
  }, [totalPages]);

  const scrollToPage = (pageNum: number) => {
    const target = Math.max(1, Math.min(totalPages, pageNum));
    setCurrentPage(target);
    const el = pageRefs.current[target - 1];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleScroll = () => {
    const container = scrollRef.current;
    if (!container) return;
    const midY = container.scrollTop + container.clientHeight * 0.35;
    let bestPage = 1;
    for (let i = 0; i < totalPages; i++) {
      const el = pageRefs.current[i];
      if (!el) continue;
      if (el.offsetTop <= midY) {
        bestPage = i + 1;
      }
    }
    setCurrentPage(bestPage);
  };

  const handleStepZoom = (direction: -1 | 1) => {
    if (direction < 0) {
      const lower = [...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.02);
      setZoom(lower ?? Math.max(0.4, Math.round((zoom - 0.1) * 100) / 100));
    } else {
      const higher = ZOOM_STEPS.find((z) => z > zoom + 0.02);
      setZoom(higher ?? Math.min(1.4, Math.round((zoom + 0.1) * 100) / 100));
    }
  };

  const resolveFontEmbedCss = useCallback(async (): Promise<string> => {
    if (fontEmbedCssRef.current !== null) {
      return fontEmbedCssRef.current;
    }
    const fontLinks = Array.from(
      document.querySelectorAll<HTMLLinkElement>(
        'link[rel="stylesheet"][href*="fonts.googleapis.com"]'
      )
    );
    if (fontLinks.length === 0) {
      fontEmbedCssRef.current = '';
      return '';
    }

    const chunks: string[] = [];
    for (const link of fontLinks) {
      try {
        const res = await fetch(link.href);
        if (!res.ok) continue;
        let cssText = await res.text();
        const urlMatches = Array.from(cssText.matchAll(/url\(([^)]+)\)/g));
        for (const match of urlMatches) {
          const rawRef = match[1].trim().replace(/^["']|["']$/g, '');
          if (!rawRef || rawRef.startsWith('data:')) continue;
          try {
            const absUrl = new URL(rawRef, link.href).href;
            const fontRes = await fetch(absUrl);
            if (!fontRes.ok) continue;
            const blob = await fontRes.blob();
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(String(reader.result ?? ''));
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            });
            if (dataUrl) {
              cssText = cssText.split(match[0]).join(`url("${dataUrl}")`);
            }
          } catch {
            // Ignore individual font file fetch error
          }
        }
        chunks.push(cssText);
      } catch {
        // Ignore remote stylesheet fetch error
      }
    }

    const joined = chunks.join('\n');
    fontEmbedCssRef.current = joined;
    return joined;
  }, []);

  const downloadReportPdf = useCallback(async () => {
    if (isGeneratingPdf) return;
    const pageArticles = pageRefs.current
      .slice(0, totalPages)
      .map((slot) => slot?.querySelector('.a4-page') as HTMLElement | null)
      .filter((el): el is HTMLElement => el !== null);

    if (pageArticles.length === 0) return;

    setIsGeneratingPdf(true);
    setPdfProgress(0);
    try {
      const fontEmbedCSS = await resolveFontEmbedCss();
      const targetWidth = Math.round(A4_WIDTH_PX);
      const targetHeight = Math.round(A4_HEIGHT_PX);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      for (let i = 0; i < pageArticles.length; i++) {
        setPdfProgress(i + 1);
        const article = pageArticles[i];
        const canvas = await toCanvas(article, {
          width: targetWidth,
          height: targetHeight,
          pixelRatio: 2,
          backgroundColor: '#ffffff',
          fontEmbedCSS,
          style: {
            transform: 'none',
            transformOrigin: 'top left',
            boxShadow: 'none',
            margin: '0',
          },
          filter: (node) => {
            if (node instanceof HTMLElement && node.classList.contains('print:hidden')) {
              return false;
            }
            return true;
          },
        });

        const imgData = canvas.toDataURL('image/png');
        if (i > 0) {
          pdf.addPage('a4', 'portrait');
        }
        pdf.addImage(imgData, 'PNG', 0, 0, A4_WIDTH_MM, A4_HEIGHT_MM, undefined, 'FAST');
      }

      const baseStem =
        metadata.fileName
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'Microgrid_Peak_Shaver';
      const pdfFileName = `${baseStem}_A4_Report_${activeDay.dateKey}.pdf`;

      const pdfBlob = pdf.output('blob');
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = pdfFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('Failed to generate A4 PDF report:', err);
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgress(0);
    }
  }, [activeDay.dateKey, isGeneratingPdf, metadata.fileName, resolveFontEmbedCss, totalPages]);

  const handlePrintOrDownloadPdf = useCallback(() => {
    if (isGeneratingPdf) return;
    const isInIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    if (!isInIframe) {
      let printTriggered = false;
      const onBeforePrint = () => {
        printTriggered = true;
      };
      window.addEventListener('beforeprint', onBeforePrint, { once: true });
      try {
        window.print();
      } finally {
        window.removeEventListener('beforeprint', onBeforePrint);
      }
      if (printTriggered) {
        return;
      }
    }

    void downloadReportPdf();
  }, [downloadReportPdf, isGeneratingPdf]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrintOrDownloadPdf();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, handlePrintOrDownloadPdf]);

  const generatedTimestamp = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
  }, [isOpen]);

  const scopeLabel = isMultiDayReport
    ? `All Days (${dayResults.length} Days)`
    : `Single Day (${activeDay.displayDate})`;

  const driverEnergyDayShaveKwh = useMemo(() => {
    const energyDay = dayResults[reportAutoSize.driverPeakEnergyDayIndex];
    if (!energyDay) return 0;
    return energyDay.output.intervals.reduce((sum, r) => {
      if (!r.inPeakPeriod) return sum;
      return sum + Math.max(0, r.netBeforeKw - params.targetCapKw) * DT_HOURS;
    }, 0);
  }, [dayResults, reportAutoSize.driverPeakEnergyDayIndex, params.targetCapKw]);

  const capexPresetLabel =
    financialConfig.capexPreset === 'hybrid' || financialConfig.capexPreset === 'turnkey'
      ? 'BESS + PV'
      : financialConfig.capexPreset.toUpperCase();

  const capexModeLabel =
    financialConfig.capexPreset === 'custom'
      ? 'Custom CAPEX'
      : `${capexPresetLabel} Auto-Scale`;

  const savingsBasisLabel =
    financialConfig.savingsBasis === 'pv_bess' ? 'BESS + PV' : 'BESS Only';

  const omRateLabel =
    financialConfig.omMode === 'pct_capex'
      ? `${financialConfig.omPctOfCapex.toFixed(1)}% of CAPEX`
      : `Fixed ${fmtRm(financialConfig.omFixedRmPerYear, 0)}/yr`;

  const roiSign = reportFinancialAnalysis.cumulativeRoiPct >= 0 ? '+' : '−';
  const irrText =
    reportFinancialAnalysis.irrPct !== null
      ? `${reportFinancialAnalysis.irrPct.toFixed(1)}%`
      : 'N/A';

  const escalationNote = financialConfig.tariffEscalationEnabled
    ? `+${financialConfig.tariffEscalationRatePct}% every ${financialConfig.tariffEscalationIntervalYears}Y`
    : 'Flat Tariff (0% Escalation)';

  if (!isOpen) return null;

  const scaleFactor = isMultiDayReport ? reportFinancialAnalysis.avgMonthlyDays : 1;
  const energyUnit = isMultiDayReport ? 'kWh/mo' : 'kWh/d';
  const peakImp = reportDatasetSummary.avgDailyPeakGridImportAfterKwh * scaleFactor;
  const offPeakImp = reportDatasetSummary.avgDailyOffPeakGridImportAfterKwh * scaleFactor;
  const peakExp = reportDatasetSummary.avgDailyPeakGridExportAfterKwh * scaleFactor;
  const offPeakExp = reportDatasetSummary.avgDailyOffPeakGridExportAfterKwh * scaleFactor;
  const totalSolar = reportDatasetSummary.avgDailyPvKwh * scaleFactor;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-preview-title"
      className="a4-preview-overlay fixed inset-0 z-50 flex flex-col bg-[#222226] text-[#f2efeb]"
    >
      {/* Top Print Preview Toolbar — hidden when printing */}
      <div className="print:hidden shrink-0 bg-[#161619] border-b border-white/15 px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 bg-[#ff4d00] text-[#f2efeb] flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="report-preview-title"
              className="font-mono text-[11.5px] font-bold uppercase tracking-[0.07em] text-[#f2efeb] truncate"
            >
              Print Preview
            </h2>
            <div className="font-mono text-[10px] text-white/65 tabular-nums truncate">
              A4 · Portrait
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dayResults.length > 1 && (
            <div
              role="group"
              aria-label="Report scope"
              className="inline-flex items-center border border-white/20 bg-[#232328] h-7"
            >
              <button
                type="button"
                onClick={() => setReportScope('all_days')}
                aria-pressed={reportScope === 'all_days'}
                className={`px-2 h-full font-mono text-[10px] uppercase tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                  reportScope === 'all_days'
                    ? 'bg-[#ff4d00] text-[#f2efeb] font-bold'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                All Days ({dayResults.length}D)
              </button>
              <button
                type="button"
                onClick={() => setReportScope('active_day')}
                aria-pressed={reportScope === 'active_day'}
                className={`px-2 h-full border-l border-white/20 font-mono text-[10px] uppercase tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                  reportScope === 'active_day'
                    ? 'bg-[#ff4d00] text-[#f2efeb] font-bold'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                Single Day
              </button>
            </div>
          )}

          {dayResults.length > 1 && (
            <select
              aria-label="Select day for detailed charts and ledger"
              title={
                isMultiDayReport
                  ? 'Select day shown in 24h dispatch charts & 48-interval ledger'
                  : 'Select single day for full single-day report'
              }
              value={safeDayIndex}
              onChange={(e) => onSelectDay(parseInt(e.target.value, 10))}
              className="h-7 px-2 bg-[#232328] border border-white/20 font-mono text-[10px] text-[#f2efeb] tabular-nums focus:border-[#ff4d00] focus:outline-none cursor-pointer"
            >
              {dayResults.map((d, idx) => (
                <option key={d.dateKey} value={idx} className="bg-[#161619] text-[#f2efeb]">
                  {isMultiDayReport ? `24h Detail: ${d.displayDate}` : d.displayDate} (Peak{' '}
                  {d.originalMaxLoadKw.toFixed(0)} kW)
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex items-center border border-white/20 bg-[#232328] h-7">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => scrollToPage(currentPage - 1)}
              aria-label="Previous report page"
              className="px-1.5 h-full hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="px-2 font-mono text-[10px] tabular-nums whitespace-nowrap">
              Page {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => scrollToPage(currentPage + 1)}
              aria-label="Next report page"
              className="px-1.5 h-full hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="inline-flex items-center border border-white/20 bg-[#232328] h-7">
            <button
              type="button"
              onClick={() => handleStepZoom(-1)}
              aria-label="Zoom out preview"
              title="Zoom out"
              className="px-1.5 h-full hover:bg-white/10 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="px-2 font-mono text-[10px] tabular-nums min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => handleStepZoom(1)}
              aria-label="Zoom in preview"
              title="Zoom in"
              className="px-1.5 h-full hover:bg-white/10 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(computeFitZoom())}
              title="Fit A4 page width to window"
              className="px-2 h-full border-l border-white/15 hover:bg-white/10 font-mono text-[10px] uppercase tracking-[0.05em] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3 h-3" aria-hidden="true" />
              <span>Fit</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowMarginGuides((v) => !v)}
            aria-pressed={showMarginGuides}
            title="Show or hide printable 13mm A4 margin boundaries"
            className={`h-7 px-2.5 border font-mono text-[10px] uppercase tracking-[0.05em] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              showMarginGuides
                ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                : 'bg-[#232328] border-white/20 text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            <Ruler className="w-3 h-3" aria-hidden="true" />
            <span>Margins</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrintOrDownloadPdf}
            disabled={isGeneratingPdf}
            className="h-8 inline-flex items-center gap-2 px-3.5 bg-[#ff4d00] hover:bg-[#e04400] disabled:opacity-70 disabled:cursor-wait text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isGeneratingPdf ? (
              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isGeneratingPdf
                ? `Generating PDF (${pdfProgress}/${totalPages})...`
                : 'PDF'}
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="h-8 px-2.5 bg-[#232328] hover:bg-white/15 border border-white/20 text-[#f2efeb] font-mono text-[10px] uppercase tracking-[0.06em] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Scrollable A4 Print Preview Desk */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="a4-preview-scroll flex-1 min-h-0 overflow-auto tech-scroll bg-[#2b2b30] py-8 px-4 flex flex-col items-center gap-7"
      >
        {/* ==================== PAGE 1: EXECUTIVE SUMMARY, SYSTEM DESIGN & TECHNICAL OPERATION ==================== */}
        <div
          ref={(el) => {
            pageRefs.current[0] = el;
          }}
          className="a4-page-slot shrink-0"
          style={{
            width: `${A4_WIDTH_MM * zoom}mm`,
            height: `${A4_HEIGHT_MM * zoom}mm`,
          }}
        >
          <article
            className="a4-page relative bg-white text-[#18181B] shadow-[0_14px_40px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden font-sans"
            style={{
              width: `${A4_WIDTH_MM}mm`,
              height: `${A4_HEIGHT_MM}mm`,
              padding: '13mm',
              boxSizing: 'border-box',
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
            }}
          >
            <MarginGuides visible={showMarginGuides} />

            {/* Clean Document Title Block */}
            <header className="pb-2.5 mb-3 border-b-2 border-[#18181B] flex items-end justify-between gap-6 shrink-0">
              <div className="min-w-0">
                <div className="text-[7pt] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                  BESS &amp; Solar Microgrid Engineering Deliverable
                </div>
                <h1 className="text-[15.5pt] font-bold tracking-[-0.015em] text-[#18181B] leading-tight mt-0.5">
                  Microgrid Peak Shaving &amp; Financial Report
                </h1>
                <div className="text-[7.4pt] text-[#52525B] mt-1 tabular-nums">
                  Dataset: <strong className="text-[#18181B]">{metadata.fileName}</strong>
                  <span className="mx-1.5 text-[#A1A1AA]">·</span>
                  Meter: {metadata.device} ({metadata.meterType})
                  <span className="mx-1.5 text-[#A1A1AA]">·</span>
                  {dayResults.length} {dayResults.length === 1 ? 'Day' : 'Days'} ({fmtInt(metadata.totalRecords)} Intervals)
                </div>
              </div>

              <table className="text-[7pt] tabular-nums shrink-0 border-collapse">
                <tbody>
                  <tr>
                    <td className="pr-2.5 py-[1px] text-right text-[#71717A]">Simulation Scope:</td>
                    <td className="py-[1px] text-right font-semibold text-[#C2410C] whitespace-nowrap">
                      {scopeLabel}
                    </td>
                  </tr>
                  <tr>
                    <td className="pr-2.5 py-[1px] text-right text-[#71717A]">Selected Profile:</td>
                    <td className="py-[1px] text-right font-semibold text-[#18181B] whitespace-nowrap">
                      {activeDay.displayDate}
                    </td>
                  </tr>
                  <tr>
                    <td className="pr-2.5 py-[1px] text-right text-[#71717A]">Generated:</td>
                    <td className="py-[1px] text-right font-medium text-[#18181B] whitespace-nowrap">
                      {generatedTimestamp}
                    </td>
                  </tr>
                </tbody>
              </table>
            </header>

            {/* Section 1: Executive Summary */}
            <section className="mb-3 break-inside-avoid shrink-0">
              <ReportSectionHeading
                number="1."
                title="Executive Summary"
                rightNote={`${reportFinancialAnalysis.activeTariff.shortLabel} · ${savingsBasisLabel} · ${financialConfig.horizonYears}-Year Projection`}
              />

              <div className="grid grid-cols-2 gap-3.5">
                {/* 1A. Technical Performance Summary */}
                <table className="w-full border-collapse border border-[#D4D4D8] text-[7.1pt] tabular-nums">
                  <thead>
                    <tr className="bg-[#F4F4F5] border-b border-[#D4D4D8] text-[#18181B]">
                      <th colSpan={2} className="py-1 px-2 text-left text-[7pt] font-bold">
                        Technical Performance Summary
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">
                        {isWindowed ? `Peak Demand (${windowLabel})` : 'Peak Demand (24h)'}
                      </td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#18181B] whitespace-nowrap">
                        {fmtKw(reportDatasetSummary.rawMdBeforeKw)} → {fmtKw(reportDatasetSummary.rawMdAfterKw)} kW
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Peak Demand Reduction</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#C2410C] whitespace-nowrap">
                        −{fmtKw(reportDatasetSummary.rawMdReductionKw)} kW (−{fmtPct(reportDatasetSummary.rawMdReductionPct)})
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Target Cap Compliance</td>
                      <td
                        className={`px-2 py-[3.5px] text-right font-semibold whitespace-nowrap ${
                          capMetInScope ? 'text-[#047857]' : 'text-[#C2410C]'
                        }`}
                      >
                        {capMetInScope
                          ? isMultiDayReport
                            ? `Compliant · ${reportDatasetSummary.evaluatedDaysCount} Days (0 breaches)`
                            : `Compliant · ${intervalsCheckedPerDay} intervals (0 breaches)`
                          : `${reportDatasetSummary.totalBreachIntervals} breaches (${reportDatasetSummary.totalBreachHours.toFixed(1)}h over ${fmtInt(params.targetCapKw)} kW)`}
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Critical Peak PCS</td>
                      <td className="px-2 py-[3.5px] text-right font-medium text-[#18181B] whitespace-nowrap">
                        {reportAutoSize.alreadyCompliant
                          ? `All intervals <= ${fmtInt(params.targetCapKw)} kW`
                          : `${reportAutoSize.driverDisplayDate} @ ${formatIntervalLabel(
                              reportAutoSize.driverIntervalIndex,
                              timeConvention
                            )} (${fmtKw(reportAutoSize.rawRequiredPowerKw)} kW)`}
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Critical Peak BESS</td>
                      <td className="px-2 py-[3.5px] text-right font-medium text-[#18181B] whitespace-nowrap">
                        {reportAutoSize.alreadyCompliant
                          ? `All intervals <= ${fmtInt(params.targetCapKw)} kW`
                          : `${reportAutoSize.driverPeakEnergyDisplayDate} (${fmtKw(reportAutoSize.rawRequiredUsableKwh)} kWh)`}
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Solar PV Yield ({energyUnit})</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#B45309] whitespace-nowrap">
                        {fmtInt(totalSolar)} {energyUnit} ({fmtPct(scopeAggregates.pvCoveragePct)} of load)
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Grid Import (Peak / Off-Peak)</td>
                      <td className="px-2 py-[3.5px] text-right font-medium text-[#18181B] whitespace-nowrap">
                        {fmtInt(peakImp)} / {fmtInt(offPeakImp)} {energyUnit}
                      </td>
                    </tr>
                    <tr className="bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Grid Export (Peak / Off-Peak)</td>
                      <td className="px-2 py-[3.5px] text-right font-medium text-[#18181B] whitespace-nowrap">
                        {fmtInt(peakExp)} / {fmtInt(offPeakExp)} {energyUnit}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* 1B. Financial Highlights Summary */}
                <table className="w-full border-collapse border border-[#D4D4D8] text-[7.1pt] tabular-nums">
                  <thead>
                    <tr className="bg-[#F4F4F5] border-b border-[#D4D4D8] text-[#18181B]">
                      <th colSpan={2} className="py-1 px-2 text-left text-[7pt] font-bold">
                        Financial &amp; Investment Highlights
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Active Tariff &amp; Billing MD</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#18181B] whitespace-nowrap">
                        {reportFinancialAnalysis.activeTariff.shortLabel} ({fmtKw(reportFinancialAnalysis.mdBeforeKw)} → {fmtKw(reportFinancialAnalysis.mdAfterKw)} kW)
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">
                        Monthly Utility Bill ({reportFinancialAnalysis.avgMonthlyDays.toFixed(1)} d/mo)
                      </td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#18181B] whitespace-nowrap">
                        {fmtRm(reportFinancialAnalysis.baselineMonthlyBill.totalBillRm)} →{' '}
                        <span className="text-[#C2410C]">
                          {fmtRm(reportFinancialAnalysis.postMonthlyBill.totalBillRm)}
                        </span>
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Year 1 Net Bill Savings</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#047857] whitespace-nowrap">
                        {fmtRm(reportFinancialAnalysis.monthlyNetBillSavingsRm)} / mo (−{fmtPct(reportFinancialAnalysis.billReductionPct)})
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">CAPEX &amp; Material Cost</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#18181B] whitespace-nowrap">
                        {fmtRm(reportFinancialAnalysis.capexRm)} (Mat: {fmtRm(reportFinancialAnalysis.materialCostRm)})
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Tax Rebates CA</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#0369A1] whitespace-nowrap">
                        {fmtRm(reportFinancialAnalysis.totalCaRebateRm)}
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Tax Rebates GITA</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#0369A1] whitespace-nowrap">
                        {fmtRm(reportFinancialAnalysis.totalGitaRebateRm)}
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Simple Payback &amp; Project IRR</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold text-[#18181B] whitespace-nowrap">
                        {reportFinancialAnalysis.simplePaybackYears !== null
                          ? `${reportFinancialAnalysis.simplePaybackYears.toFixed(1)} yrs`
                          : 'N/A'}{' '}
                        · IRR{' '}
                        <span
                          className={
                            reportFinancialAnalysis.irrPct !== null && reportFinancialAnalysis.irrPct > 0
                              ? 'text-[#047857]'
                              : 'text-[#18181B]'
                          }
                        >
                          {irrText}
                        </span>
                      </td>
                    </tr>
                    <tr className="bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">
                        {financialConfig.horizonYears}-Year Net Profit &amp; ROI
                      </td>
                      <td
                        className={`px-2 py-[3.5px] text-right font-semibold whitespace-nowrap ${
                          reportFinancialAnalysis.cumulativeNetProfitRm >= 0
                            ? 'text-[#047857]'
                            : 'text-[#C2410C]'
                        }`}
                      >
                        {fmtRm(reportFinancialAnalysis.cumulativeNetProfitRm)} ({roiSign}
                        {fmtPct(Math.abs(reportFinancialAnalysis.cumulativeRoiPct))})
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 2: System Parameters & Sizing Verification */}
            <section className="mb-3 break-inside-avoid shrink-0">
              <ReportSectionHeading
                number="2."
                title="System Parameters & Sizing Verification"
                rightNote={`Solar Profile: ${activeSolarProfile.name} (${activeMonthLabel} ${pvSeasonalFactor.toFixed(3)}x)`}
              />

              <div className="grid grid-cols-2 gap-3.5">
                <table className="w-full border-collapse border border-[#D4D4D8] text-[7pt] tabular-nums">
                  <tbody>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Desired Demand Cap</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {fmtInt(params.targetCapKw)} kW
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Transformer Import Limit</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {fmtInt(params.transformerLimitKw)} kW
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Solar PV Array Capacity</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {fmtInt(params.solarPeakKw)} kWp (Eff. {fmtInt(effectivePvPeakKw)} kW)
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Solar Specific Yield Target</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {params.solarSpecificYieldKwhPerKwp.toFixed(2)} kWh/kWp/day
                      </td>
                    </tr>
                    <tr className="bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">BESS Energy / PCS Power</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {fmtInt(params.bessCapacityKwh)} kWh / {fmtInt(params.bessPowerKw)} kW
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table className="w-full border-collapse border border-[#D4D4D8] text-[7pt] tabular-nums">
                  <tbody>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Dispatch Strategy &amp; Window</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {strategyDisplayName(params.chargingStrategy)}
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">SOC Bounds (Min–Max / Init)</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {fmtPct(params.socMinPct)}–{fmtPct(params.socMaxPct)} (Init {fmtPct(params.initialSocPct)})
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Round-Trip Efficiency (RTE)</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {fmtPct(params.roundTripEfficiencyPct)} (1-way {(summary.etaC * 100).toFixed(2)}%)
                      </td>
                    </tr>
                    <tr className="border-b border-[#E4E4E7]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Sized PCS / BESS</td>
                      <td className="px-2 py-[3.5px] text-right font-semibold whitespace-nowrap">
                        {fmtInt(reportAutoSize.recommendedPowerKw)} kW / {fmtInt(reportAutoSize.recommendedCapacityKwh)} kWh
                      </td>
                    </tr>
                    <tr className="bg-[#FAFAFA]">
                      <td className="px-2 py-[3.5px] text-[#52525B]">Sizing Verification Status</td>
                      <td
                        className={`px-2 py-[3.5px] text-right font-semibold whitespace-nowrap ${
                          reportDatasetSummary.totalBreachIntervals === 0
                            ? 'text-[#047857]'
                            : 'text-[#C2410C]'
                        }`}
                      >
                        {reportDatasetSummary.totalBreachIntervals === 0
                          ? reportAutoSize.alreadyCompliant
                            ? 'Compliant (0 kW BESS required)'
                            : `Verified ${reportDatasetSummary.evaluatedDaysCount}D · Min SOC ${fmtPct(reportDatasetSummary.minSocObservedPct)}`
                          : !reportAutoSize.feasible
                          ? `${reportDatasetSummary.totalBreachIntervals} Breaches · Recharge Constrained`
                          : `${reportDatasetSummary.breachDaysCount}/${reportDatasetSummary.evaluatedDaysCount}D · ${reportDatasetSummary.totalBreachIntervals} Breaches`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 3: 24-Hour Dispatch & Power Flow */}
            <section className="flex-1 min-h-0 flex flex-col break-inside-avoid">
              <ReportSectionHeading
                number="3."
                title={`24-Hour Dispatch & Power Flow — ${activeDay.displayDate}`}
                rightNote={`Peak ${fmtKw(summary.peakBeforeKw)} → ${fmtKw(summary.peakAfterKw)} kW · PV ${fmtInt(summary.totalPvKwh)} kWh · Peak Shaved ${fmtInt(driverEnergyDayShaveKwh)} kWh`}
              />
              <ReportDispatchChartsSvg
                intervals={intervals}
                summary={summary}
                params={params}
                timeConvention={timeConvention}
              />
            </section>

            <A4PageFooter pageNumber={1} totalPages={totalPages} />
          </article>
        </div>

        {/* ==================== PAGE 2: 30-MINUTE DISPATCH LEDGER ==================== */}
        <div
          ref={(el) => {
            pageRefs.current[1] = el;
          }}
          className="a4-page-slot shrink-0"
          style={{
            width: `${A4_WIDTH_MM * zoom}mm`,
            height: `${A4_HEIGHT_MM * zoom}mm`,
          }}
        >
          <article
            className="a4-page relative bg-white text-[#18181B] shadow-[0_14px_40px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden font-sans"
            style={{
              width: `${A4_WIDTH_MM}mm`,
              height: `${A4_HEIGHT_MM}mm`,
              padding: '13mm',
              boxSizing: 'border-box',
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
            }}
          >
            <MarginGuides visible={showMarginGuides} />

            <ReportRunningHeader
              scopeLabel={scopeLabel}
              displayDate={activeDay.displayDate}
            />

            <ReportSectionHeading
              number="4."
              title={`30-Minute Dispatch Ledger (${activeDay.displayDate} · 48 Intervals)`}
              rightNote={`Peak ${fmtKw(summary.peakBeforeKw)} → ${fmtKw(summary.peakAfterKw)} kW · Target Cap ${fmtInt(params.targetCapKw)} kW`}
            />

            {/* Daily Energy Balance Summary Table */}
            <div className="mb-2.5 break-inside-avoid shrink-0">
              <table className="w-full border-collapse border border-[#D4D4D8] text-[7.1pt] tabular-nums">
                <thead>
                  <tr className="bg-[#F4F4F5] border-b border-[#D4D4D8] text-[#52525B] text-[6.5pt] font-semibold">
                    <th className="py-1 px-2 text-left">{activeDay.displayDate} Load</th>
                    <th className="py-1 px-2 text-right">Solar PV Gen.</th>
                    <th className="py-1 px-2 text-right">Baseline Import</th>
                    <th className="py-1 px-2 text-right">Post-BESS Import</th>
                    <th className="py-1 px-2 text-right">BESS Charge / Discharge</th>
                    <th className="py-1 px-2 text-right">Conversion Losses</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white font-bold text-[#18181B]">
                    <td className="py-1.5 px-2 text-left whitespace-nowrap">
                      {fmtInt(summary.totalLoadKwh)} kWh
                    </td>
                    <td className="py-1.5 px-2 text-right text-[#B45309] whitespace-nowrap">
                      {fmtInt(summary.totalPvKwh)} kWh
                    </td>
                    <td className="py-1.5 px-2 text-right whitespace-nowrap">
                      {fmtInt(summary.totalGridImportBeforeKwh)} kWh
                    </td>
                    <td className="py-1.5 px-2 text-right text-[#C2410C] whitespace-nowrap">
                      {fmtInt(summary.totalGridImportAfterKwh)} kWh
                    </td>
                    <td className="py-1.5 px-2 text-right whitespace-nowrap">
                      +{fmtInt(summary.totalBessChargedKwh)} / −{fmtInt(summary.totalBessDischargedKwh)} kWh
                    </td>
                    <td className="py-1.5 px-2 text-right whitespace-nowrap">
                      {summary.totalConversionLossesKwh.toFixed(1)} kWh
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Full 48-Interval Table with Explicit Column Widths & Units in Headers */}
            <div className="flex-1 min-h-0 flex flex-col">
              <table className="w-full flex-1 h-full table-fixed border-collapse border border-[#D4D4D8] text-[6.8pt] tabular-nums">
                <colgroup>
                  <col style={{ width: '3.5%' }} />
                  <col style={{ width: '12.0%' }} />
                  <col style={{ width: '5.5%' }} />
                  <col style={{ width: '7.8%' }} />
                  <col style={{ width: '7.2%' }} />
                  <col style={{ width: '8.2%' }} />
                  <col style={{ width: '8.2%' }} />
                  <col style={{ width: '8.2%' }} />
                  <col style={{ width: '8.0%' }} />
                  <col style={{ width: '7.4%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '15.5%' }} />
                </colgroup>
                <thead className="h-[21px]">
                  <tr className="h-[21px] bg-[#F4F4F5] border-b border-[#D4D4D8] text-[#18181B] text-[6.1pt] font-bold">
                    <th className="py-1 px-1 text-left whitespace-nowrap">#</th>
                    <th className="py-1 px-1 text-left whitespace-nowrap">Interval</th>
                    <th className="py-1 px-1 text-center whitespace-nowrap">Win</th>
                    <th className="py-1 px-1 text-right whitespace-nowrap">Load (kW)</th>
                    <th className="py-1 px-1 text-right whitespace-nowrap">PV (kW)</th>
                    <th className="py-1 px-1 text-right whitespace-nowrap">Net₀ (kW)</th>
                    <th className="py-1 px-1 text-right whitespace-nowrap">BESS (kW)</th>
                    <th className="py-1 px-1 text-right whitespace-nowrap">Net (kW)</th>
                    <th className="py-1 px-1 text-right whitespace-nowrap">Shaved (kW)</th>
                    <th className="py-1 px-1 text-right whitespace-nowrap">SOC (%)</th>
                    <th className="py-1 px-1 text-right whitespace-nowrap">Energy (kWh)</th>
                    <th className="py-1 px-1.5 text-left whitespace-nowrap">State</th>
                  </tr>
                </thead>
                <tbody>
                  {intervals.map((row) => {
                    const highlightPeak =
                      !isFullDayPeakWindow(params.peakStartMinutes, params.peakEndMinutes) &&
                      row.inPeakPeriod;
                    return (
                      <tr
                        key={row.interval}
                        className={`border-b border-[#E4E4E7] leading-[1.2] ${
                          row.aboveCap
                            ? 'bg-orange-50'
                            : highlightPeak
                            ? 'bg-orange-50/40'
                            : row.interval % 2 === 1
                            ? 'bg-[#FAFAFA]'
                            : 'bg-white'
                        }`}
                      >
                        <td className="py-[2.1px] px-1 text-[#71717A] whitespace-nowrap">
                          {String(row.interval + 1).padStart(2, '0')}
                        </td>
                        <td className="py-[2.1px] px-1 font-semibold text-[#18181B] whitespace-nowrap">
                          {formatIntervalWindow(row.interval, timeConvention)}
                        </td>
                        <td className="py-[2.1px] px-1 text-center whitespace-nowrap">
                          {row.inPeakPeriod ? (
                            <span className="font-semibold text-[#C2410C]">Peak</span>
                          ) : (
                            <span className="text-[#A1A1AA]">Off</span>
                          )}
                        </td>
                        <td className="py-[2.1px] px-1 text-right whitespace-nowrap">
                          {fmtKw(row.loadKw)}
                        </td>
                        <td className="py-[2.1px] px-1 text-right text-[#B45309] whitespace-nowrap">
                          {fmtKw(row.pvKw)}
                        </td>
                        <td className="py-[2.1px] px-1 text-right text-[#52525B] whitespace-nowrap">
                          {fmtKw(row.netBeforeKw)}
                        </td>
                        <td
                          className={`py-[2.1px] px-1 text-right font-semibold whitespace-nowrap ${
                            row.bessKw < -0.05
                              ? 'text-[#047857]'
                              : row.bessKw > 0.05
                              ? 'text-[#0369A1]'
                              : 'text-[#A1A1AA]'
                          }`}
                        >
                          {row.bessKw > 0.05
                            ? `+${fmtKw(row.bessKw)}`
                            : row.bessKw < -0.05
                            ? `−${fmtKw(Math.abs(row.bessKw))}`
                            : '0.0'}
                        </td>
                        <td
                          className={`py-[2.1px] px-1 text-right font-semibold whitespace-nowrap ${
                            row.aboveCap ? 'text-[#C2410C]' : 'text-[#18181B]'
                          }`}
                        >
                          {fmtKw(row.netAfterKw)}
                        </td>
                        <td className="py-[2.1px] px-1 text-right text-[#047857] whitespace-nowrap">
                          {row.peakShavedKw > 0.05 ? fmtKw(row.peakShavedKw) : '—'}
                        </td>
                        <td className="py-[2.1px] px-1 text-right font-semibold whitespace-nowrap">
                          {fmtPct(row.socEndPct)}
                        </td>
                        <td className="py-[2.1px] px-1 text-right text-[#52525B] whitespace-nowrap">
                          {fmtInt(row.energyEndKwh)}
                        </td>
                        <td
                          className={`py-[2.1px] px-1.5 whitespace-nowrap overflow-hidden text-ellipsis ${
                            row.aboveCap || row.socFloorHit
                              ? 'text-[#C2410C] font-semibold'
                              : 'text-[#52525B]'
                          }`}
                        >
                          {row.stateLabel}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <A4PageFooter pageNumber={2} totalPages={totalPages} />
          </article>
        </div>

        {/* ==================== PAGE 3: TNB TARIFF SCHEDULE & YEAR 1 MONTHLY BILL DECOMPOSITION ==================== */}
        <div
          ref={(el) => {
            pageRefs.current[2] = el;
          }}
          className="a4-page-slot shrink-0"
          style={{
            width: `${A4_WIDTH_MM * zoom}mm`,
            height: `${A4_HEIGHT_MM * zoom}mm`,
          }}
        >
          <article
            className="a4-page relative bg-white text-[#18181B] shadow-[0_14px_40px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden font-sans"
            style={{
              width: `${A4_WIDTH_MM}mm`,
              height: `${A4_HEIGHT_MM}mm`,
              padding: '13mm',
              boxSizing: 'border-box',
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
            }}
          >
            <MarginGuides visible={showMarginGuides} />

            <ReportRunningHeader
              scopeLabel={scopeLabel}
              displayDate={activeDay.displayDate}
            />

            {/* Section 5: TNB Tariff Schedule & Year 1 vs Final Horizon Year Monthly Bill Decomposition */}
            <section className="flex-1 min-h-0 flex flex-col gap-2.5 break-inside-avoid">
              <div className="shrink-0">
                <ReportSectionHeading
                  number="5."
                  title={
                    financialConfig.horizonYears > 1
                      ? `TNB Tariff Schedule & Monthly Bill Decomposition (Year 1 vs Year ${financialConfig.horizonYears})`
                      : 'TNB Tariff Schedule & Year 1 Monthly Bill Decomposition'
                  }
                  rightNote={`${reportFinancialAnalysis.activeTariff.label} · ${escalationNote}`}
                />
              </div>

              {/* 5.1 TNB Tariff Schedule Reference */}
              <div className="shrink-0">
                <div className="flex items-baseline justify-between mb-1.5 text-[7.1pt]">
                  <span className="font-semibold text-[#18181B]">
                    5.1 Active TNB Non-Domestic Tariff Schedule (Effective 1 Jul 2025)
                  </span>
                  <span className="text-[#52525B] tabular-nums">
                    AFA {fmtRm(reportFinancialAnalysis.baselineMonthlyBill.afaRateRmPerKwh, 3)}/kWh · KWTBB{' '}
                    {reportFinancialAnalysis.baselineMonthlyBill.kwtbbRatePct.toFixed(1)}% · SMP{' '}
                    {fmtRm(reportFinancialAnalysis.baselineMonthlyBill.smpRateRmPerKwh, 3)}/kWh
                  </span>
                </div>
                <table className="w-full border-collapse border border-[#D4D4D8] text-[7.1pt] tabular-nums">
                  <thead>
                    <tr className="bg-[#F4F4F5] border-b border-[#D4D4D8] text-[#18181B] text-[7pt] font-bold">
                      <th className="py-1 px-2 text-left whitespace-nowrap">Tariff Schedule</th>
                      <th className="py-1 px-2 text-right whitespace-nowrap">Peak / Flat (sen/kWh)</th>
                      <th className="py-1 px-2 text-right whitespace-nowrap">Off-Peak (sen/kWh)</th>
                      <th className="py-1 px-2 text-right whitespace-nowrap">Capacity Charge</th>
                      <th className="py-1 px-2 text-right whitespace-nowrap">Network Charge</th>
                      <th className="py-1 px-2 text-right whitespace-nowrap">Retail / mo</th>
                      <th className="py-1 px-2 text-right whitespace-nowrap">MD Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TNB_TARIFF_SCHEDULES.map((t, idx) => {
                      const isActive = financialConfig.tariffId === t.id;
                      return (
                        <tr
                          key={t.id}
                          className={`border-b border-[#E4E4E7] ${
                            isActive
                              ? 'bg-orange-50/75 font-semibold text-[#18181B]'
                              : idx % 2 === 1
                              ? 'bg-[#FAFAFA] text-[#52525B]'
                              : 'text-[#52525B]'
                          }`}
                        >
                          <td className="py-[3.5px] px-2 whitespace-nowrap">
                            {isActive ? 'Active · ' : ''}
                            {t.shortLabel}
                          </td>
                          <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                            {t.peakEnergySenPerKwh.toFixed(2)}
                          </td>
                          <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                            {t.isTou ? t.offPeakEnergySenPerKwh.toFixed(2) : '—'}
                          </td>
                          <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                            {t.capacityUnit === 'rm_per_kw'
                              ? `RM ${t.capacityValue.toFixed(2)}/kW`
                              : `${t.capacityValue.toFixed(2)} sen/kWh`}
                          </td>
                          <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                            {t.networkUnit === 'rm_per_kw'
                              ? `RM ${t.networkValue.toFixed(2)}/kW`
                              : `${t.networkValue.toFixed(2)} sen/kWh`}
                          </td>
                          <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                            {fmtRm(t.retailRmPerMonth, 0)}
                          </td>
                          <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                            {t.mdScope === 'peak_only' ? 'Peak Window' : 'All Hours'}
                          </td>
                        </tr>
                      );
                    })}
                    {financialConfig.tariffId === 'custom' && (
                      <tr className="bg-orange-50/75 font-semibold text-[#18181B]">
                        <td className="py-[3.5px] px-2 whitespace-nowrap">Active · Custom Tariff</td>
                        <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                          {reportFinancialAnalysis.activeTariff.peakEnergySenPerKwh.toFixed(2)}
                        </td>
                        <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                          {reportFinancialAnalysis.activeTariff.isTou
                            ? reportFinancialAnalysis.activeTariff.offPeakEnergySenPerKwh.toFixed(2)
                            : '—'}
                        </td>
                        <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                          {reportFinancialAnalysis.activeTariff.capacityUnit === 'rm_per_kw'
                            ? `RM ${reportFinancialAnalysis.activeTariff.capacityValue.toFixed(2)}/kW`
                            : `${reportFinancialAnalysis.activeTariff.capacityValue.toFixed(2)} sen/kWh`}
                        </td>
                        <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                          {reportFinancialAnalysis.activeTariff.networkUnit === 'rm_per_kw'
                            ? `RM ${reportFinancialAnalysis.activeTariff.networkValue.toFixed(2)}/kW`
                            : `${reportFinancialAnalysis.activeTariff.networkValue.toFixed(2)} sen/kWh`}
                        </td>
                        <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                          {fmtRm(reportFinancialAnalysis.activeTariff.retailRmPerMonth, 0)}
                        </td>
                        <td className="py-[3.5px] px-2 text-right whitespace-nowrap">
                          {reportFinancialAnalysis.activeTariff.mdScope === 'peak_only'
                            ? 'Peak Window'
                            : 'All Hours'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* 5.2 Year 1 Monthly Utility Bill Decomposition */}
              {year1Decomp && (
                <ReportBillComparisonTable
                  subsectionNumber="5.2"
                  decomp={year1Decomp}
                  isMultiDayReport={isMultiDayReport}
                  evaluatedDaysCount={reportFinancialAnalysis.evaluatedDaysCount}
                  activeDayDisplayDate={activeDay.displayDate}
                  mdBeforeKw={reportFinancialAnalysis.mdBeforeKw}
                  mdAfterKw={reportFinancialAnalysis.mdAfterKw}
                  mdReductionKw={reportFinancialAnalysis.mdReductionKw}
                  lvEeiEnabled={financialConfig.lvEeiEnabled}
                />
              )}

              {/* 5.3 Final Horizon Year Monthly Utility Bill Decomposition */}
              {finalYearDecomp && (
                <ReportBillComparisonTable
                  subsectionNumber="5.3"
                  decomp={finalYearDecomp}
                  isMultiDayReport={isMultiDayReport}
                  evaluatedDaysCount={reportFinancialAnalysis.evaluatedDaysCount}
                  activeDayDisplayDate={activeDay.displayDate}
                  mdBeforeKw={reportFinancialAnalysis.mdBeforeKw}
                  mdAfterKw={reportFinancialAnalysis.mdAfterKw}
                  mdReductionKw={reportFinancialAnalysis.mdReductionKw}
                  lvEeiEnabled={financialConfig.lvEeiEnabled}
                />
              )}
            </section>

            <A4PageFooter pageNumber={3} totalPages={totalPages} />
          </article>
        </div>

        {/* ==================== PAGE 4: MULTI-YEAR CASH FLOW & ROI PROJECTION ==================== */}
        <div
          ref={(el) => {
            pageRefs.current[3] = el;
          }}
          className="a4-page-slot shrink-0"
          style={{
            width: `${A4_WIDTH_MM * zoom}mm`,
            height: `${A4_HEIGHT_MM * zoom}mm`,
          }}
        >
          <article
            className="a4-page relative bg-white text-[#18181B] shadow-[0_14px_40px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden font-sans"
            style={{
              width: `${A4_WIDTH_MM}mm`,
              height: `${A4_HEIGHT_MM}mm`,
              padding: '13mm',
              boxSizing: 'border-box',
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
            }}
          >
            <MarginGuides visible={showMarginGuides} />

            <ReportRunningHeader
              scopeLabel={scopeLabel}
              displayDate={activeDay.displayDate}
            />

            {/* Section 6: Multi-Year Cash Flow & ROI Projection */}
            <section
              className={`flex-1 min-h-0 flex flex-col ${
                isDenseCashFlowTable ? 'gap-1.5' : 'gap-2.5'
              } break-inside-avoid`}
            >
              <ReportSectionHeading
                number="6."
                title={`${financialConfig.horizonYears}-Year Cash Flow & Financial Projection`}
                rightNote={`${capexModeLabel} · O&M ${omRateLabel} · ${financialConfig.operatingDaysPerYear} d/yr`}
              />

              <ReportCashFlowSvg analysis={reportFinancialAnalysis} />

              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex items-baseline justify-between mb-1 text-[7.1pt] shrink-0">
                  <span className="font-semibold text-[#18181B]">
                    6.1 Annual Cash Flow Ledger (Year 0 – Year{' '}
                    {extraLedgerPages.length > 0
                      ? `${firstPageLedgerRows[firstPageLedgerRows.length - 1]?.year ?? 0} · Cont. on p. 5`
                      : financialConfig.horizonYears}
                    )
                  </span>
                  <span className="text-[#52525B] tabular-nums">
                    {financialConfig.caRebateEnabled
                      ? `CA ${financialConfig.caYear1Pct.toFixed(0)}%`
                      : 'CA Off'}{' '}
                    ·{' '}
                    {financialConfig.gitaRebateEnabled
                      ? `GITA ${
                          Number.isInteger(reportFinancialAnalysis.gitaTotalPct)
                            ? reportFinancialAnalysis.gitaTotalPct.toFixed(0)
                            : reportFinancialAnalysis.gitaTotalPct.toFixed(1)
                        }%`
                      : 'GITA Off'}{' '}
                    ·{' '}
                    {(financialConfig.pvAttenuationEnabled ?? true)
                      ? `PV Atten −${financialConfig.pvFirstYearAttenuationPct.toFixed(1)}% Y1 / −${financialConfig.pvAnnualAttenuationPct.toFixed(1)}%/yr Y2+`
                      : 'PV Atten Off'}
                  </span>
                </div>

                <div className="flex-1 min-h-0 flex flex-col">
                  <CashFlowLedgerTableBlock
                    rows={firstPageLedgerRows}
                    breakEvenYearNumber={reportFinancialAnalysis.breakEvenYearNumber}
                    compact={isDenseCashFlowTable}
                    fillHeight={isDenseCashFlowTable}
                  />
                </div>
              </div>
            </section>

            <A4PageFooter pageNumber={4} totalPages={totalPages} />
          </article>
        </div>

        {/* ==================== PAGES 5+: ANNUAL CASH FLOW LEDGER CONTINUATION (FOR 31–99 YEAR PROJECTIONS) ==================== */}
        {extraLedgerPages.map((chunk, extraIdx) => {
          const pageNum = 5 + extraIdx;
          const startYr = chunk[0]?.year ?? 0;
          const endYr = chunk[chunk.length - 1]?.year ?? 0;
          return (
            <div
              key={`ledger-cont-${pageNum}`}
              ref={(el) => {
                pageRefs.current[pageNum - 1] = el;
              }}
              className="a4-page-slot shrink-0"
              style={{
                width: `${A4_WIDTH_MM * zoom}mm`,
                height: `${A4_HEIGHT_MM * zoom}mm`,
              }}
            >
              <article
                className="a4-page relative bg-white text-[#18181B] shadow-[0_14px_40px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden font-sans"
                style={{
                  width: `${A4_WIDTH_MM}mm`,
                  height: `${A4_HEIGHT_MM}mm`,
                  padding: '13mm',
                  boxSizing: 'border-box',
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                }}
              >
                <MarginGuides visible={showMarginGuides} />

                <ReportRunningHeader
                  scopeLabel={scopeLabel}
                  displayDate={activeDay.displayDate}
                />

                <section className="flex-1 min-h-0 flex flex-col gap-2 break-inside-avoid">
                  <ReportSectionHeading
                    number="6.1"
                    title={`Annual Cash Flow Ledger (Continued · Year ${startYr} – Year ${endYr})`}
                    rightNote={`${financialConfig.horizonYears}-Year Projection · ${capexModeLabel}`}
                  />

                  <CashFlowLedgerTableBlock
                    rows={chunk}
                    breakEvenYearNumber={reportFinancialAnalysis.breakEvenYearNumber}
                    compact
                  />
                </section>

                <A4PageFooter pageNumber={pageNum} totalPages={totalPages} />
              </article>
            </div>
          );
        })}
      </div>
    </div>
  );
}
