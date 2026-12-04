import { useEffect, useRef, useState } from 'react';
import { AutoSizeScope, SimulationParams } from '../simulation/bessEngine';
import {
  FinancialAnalysisResult,
  FinancialConfig,
  formatRm,
  formatRmCompact,
} from '../simulation/financialEngine';

interface FinancialAnalysisViewProps {
  params: SimulationParams;
  config: FinancialConfig;
  analysis: FinancialAnalysisResult;
  autoSizeScope: AutoSizeScope;
  activeDateLabel: string;
  selectedYear: number;
  onSelectYear: (year: number) => void;
  theme: 'dark' | 'light';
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

export function FinancialAnalysisView({
  params,
  config,
  analysis,
  autoSizeScope,
  activeDateLabel,
  selectedYear,
  onSelectYear,
  theme,
}: FinancialAnalysisViewProps) {
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const [chartSize, setChartSize] = useState<{ width: number; height: number }>({
    width: 860,
    height: 240,
  });
  const isDark = theme === 'dark';

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.max(480, Math.round(rect.width));
      const nextH = Math.max(200, Math.round(rect.height));
      if (rect.width > 0 && rect.height > 0) {
        setChartSize((prev) =>
          prev.width === nextW && prev.height === nextH
            ? prev
            : { width: nextW, height: nextH }
        );
      }
    };

    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => updateSize());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Cash flow SVG chart geometry
  const rows = analysis.cashFlowTimeline;
  const nYears = rows.length - 1;
  const w = chartSize.width;
  const h = chartSize.height;
  const pad = { top: 20, right: 24, bottom: 28, left: 76 };
  const plotW = Math.max(100, w - pad.left - pad.right);
  const plotH = Math.max(80, h - pad.top - pad.bottom);

  const allYValues = rows.flatMap((r) => [r.cumulativeCashFlowRm, r.netCashFlowRm, 0]);
  const rawMin = Math.min(...allYValues, -1000);
  const rawMax = Math.max(...allYValues, 1000);
  const yRangeRaw = Math.max(1, rawMax - rawMin);
  const yMin = rawMin - yRangeRaw * 0.08;
  const yMax = rawMax + yRangeRaw * 0.1;

  const xForYear = (yr: number) =>
    nYears > 0 ? pad.left + (yr / nYears) * plotW : pad.left + plotW / 2;
  const yForRm = (rm: number) =>
    pad.top + ((yMax - rm) / Math.max(1, yMax - yMin)) * plotH;

  const barWidth = Math.max(
    3,
    Math.min(30, plotW / Math.max(1, rows.length) - (rows.length > 40 ? 1.5 : 6))
  );
  const maxXLabels = Math.max(6, Math.floor(plotW / 32));
  const xLabelStep =
    [1, 2, 5, 10, 15, 20].find((s) => Math.ceil(Math.max(1, nYears) / s) <= maxXLabels) ?? 20;
  const yZero = yForRm(0);

  const cumPolyline = rows
    .map((r) => `${xForYear(r.year).toFixed(1)},${yForRm(r.cumulativeCashFlowRm).toFixed(1)}`)
    .join(' ');

  const yTickCount = h >= 300 ? 5 : 4;
  const yTicks: number[] = [];
  for (let i = 0; i <= yTickCount; i++) {
    yTicks.push(yMin + (i / yTickCount) * (yMax - yMin));
  }

  const safeSelectedYear = Math.max(0, Math.min(nYears, selectedYear));
  const activeYearIdx =
    hoveredYear !== null ? Math.max(0, Math.min(nYears, hoveredYear)) : safeSelectedYear;

  const chartColors = {
    plotBg: isDark ? 'rgba(255,255,255,0.015)' : 'rgba(255,255,255,0.72)',
    grid: isDark ? 'rgba(242,239,235,0.08)' : 'rgba(17,17,19,0.08)',
    zeroLine: isDark ? 'rgba(242,239,235,0.34)' : 'rgba(17,17,19,0.34)',
    selectedHairline: isDark ? 'rgba(242,239,235,0.35)' : 'rgba(17,17,19,0.35)',
    tickText: isDark ? 'rgba(242,239,235,0.58)' : 'rgba(17,17,19,0.62)',
    capexBar: isDark ? '#ff4d00' : '#e04400',
    inflowBar: isDark ? '#10b981' : '#059669',
    caBar: isDark ? '#38bdf8' : '#0284c7',
    gitaBar: isDark ? '#a78bfa' : '#7c3aed',
    negBar: isDark ? '#f59e0b' : '#d97706',
    cumLine: isDark ? '#f2efeb' : '#111113',
    accent: isDark ? '#ff4d00' : '#e04400',
    markerBg: isDark ? '#111113' : '#ffffff',
    badgeBg: isDark ? 'rgba(17, 17, 19, 0.94)' : 'rgba(255, 255, 255, 0.94)',
  };

  const activeBillYear = Math.max(1, Math.min(Math.max(1, nYears), safeSelectedYear));
  const activeDecomp = analysis.yearlyBillDecompositions[activeBillYear - 1];
  const billTariff = activeDecomp?.effectiveTariff ?? analysis.activeTariff;
  const billBase = activeDecomp?.baselineMonthlyBill ?? analysis.baselineMonthlyBill;
  const billPost = activeDecomp?.postMonthlyBill ?? analysis.postMonthlyBill;
  const billMonthlyDemandSavingsRm =
    activeDecomp?.monthlyDemandSavingsRm ?? analysis.monthlyDemandSavingsRm;
  const billMonthlyPvOffsetSavingsRm =
    activeDecomp?.monthlyPvOffsetSavingsRm ?? analysis.monthlyPvOffsetSavingsRm;
  const billMonthlyBessArbitrageSavingsRm =
    activeDecomp?.monthlyBessArbitrageSavingsRm ?? analysis.monthlyBessArbitrageSavingsRm;
  const billMonthlyNetSavingsRm =
    activeDecomp?.monthlyNetBillSavingsRm ?? analysis.monthlyNetBillSavingsRm;
  const billGrossAnnualSavingsRm =
    activeDecomp?.grossAnnualSavingsRm ?? analysis.grossAnnualSavingsRm;
  const irrText = analysis.irrPct === null ? 'N/A' : `${analysis.irrPct.toFixed(1)}%`;

  return (
    <section
      id="financial-roi"
      aria-label="Financial summary, bill decomposition, and ROI cash flow projection"
      className="divide-y divide-[rgba(17,17,19,0.12)] dark:divide-[rgba(242,239,235,0.12)] lg:min-h-full lg:flex lg:flex-col"
    >
      {/* 1. Financial Summary KPI Strip */}
      <div className="shrink-0 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[rgba(17,17,19,0.12)] dark:divide-[rgba(242,239,235,0.12)] bg-[#f6f5f2] dark:bg-[#111113]">
        <div className="px-3 py-2 flex flex-col justify-between gap-1">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.68)]">
            Net Profit
          </div>
          <div
            className={`flex items-baseline gap-1 font-mono tabular-nums leading-tight ${
              analysis.cumulativeNetProfitRm >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-[#e04400] dark:text-[#ff4d00]'
            }`}
          >
            <span className="text-base xl:text-[18px] font-bold">
              {formatRm(analysis.cumulativeNetProfitRm, 0)}
            </span>
          </div>
        </div>

        <div className="px-3 py-2 flex flex-col justify-between gap-1">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.68)]">
            Simple Payback
          </div>
          <div className="flex items-baseline gap-1 font-mono tabular-nums leading-tight">
            <span className="text-base xl:text-[18px] font-bold text-[#111113] dark:text-[#f2efeb]">
              {analysis.simplePaybackYears === null
                ? 'N/A'
                : `${analysis.simplePaybackYears.toFixed(1)} yrs`}
            </span>
          </div>
        </div>

        <div className="px-3 py-2 flex flex-col justify-between gap-1">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.68)]">
            Cumulative ROI
          </div>
          <div
            className={`flex items-baseline gap-1 font-mono tabular-nums leading-tight ${
              analysis.cumulativeRoiPct >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-[#e04400] dark:text-[#ff4d00]'
            }`}
          >
            <span className="text-base xl:text-[18px] font-bold">
              {analysis.cumulativeRoiPct >= 0 ? '+' : ''}
              {analysis.cumulativeRoiPct.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="px-3 py-2 flex flex-col justify-between gap-1">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.68)]">
            Internal Rate of Return
          </div>
          <div
            className={`flex items-baseline gap-1 font-mono tabular-nums leading-tight ${
              analysis.irrPct === null
                ? 'text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.55)]'
                : analysis.irrPct > 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-[#e04400] dark:text-[#ff4d00]'
            }`}
          >
            <span className="text-base xl:text-[18px] font-bold">{irrText}</span>
          </div>
        </div>
      </div>

      {/* 2. Cumulative Cash Flow Timeline Chart */}
      <div className="px-4 py-3 flex flex-col gap-2 lg:flex-1 lg:min-h-0">
        <div className="space-y-1.5 shrink-0">
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb]">
            Cumulative Cash Flow Timeline ({config.horizonYears} Years)
          </h2>

          <div className="flex flex-col items-start gap-1.5">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[10.5px]">
              <span className="inline-flex items-center gap-1.5 text-[#e04400] dark:text-[#ff4d00]">
                <span className="w-2 h-2 bg-[#ff4d00] inline-block" aria-hidden="true" />
                CAPEX (Yr 0)
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <span className="w-2 h-2 bg-emerald-600 inline-block" aria-hidden="true" />
                Net Op Savings
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-400">
                <span className="w-2 h-2 bg-sky-600 dark:bg-sky-400 inline-block" aria-hidden="true" />
                CA Rebate
              </span>
              <span className="inline-flex items-center gap-1.5 text-violet-700 dark:text-violet-400">
                <span className="w-2 h-2 bg-violet-600 dark:bg-violet-400 inline-block" aria-hidden="true" />
                GITA Rebate
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#111113] dark:text-[#f2efeb]">
                <span className="w-3 h-0.5 bg-[#111113] dark:bg-[#f2efeb] inline-block" aria-hidden="true" />
                Cumulative Cash Flow
              </span>
            </div>
          </div>
        </div>

        <div
          ref={chartContainerRef}
          className="relative w-full h-[210px] lg:h-auto lg:flex-1 lg:min-h-[180px]"
        >
          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="w-full h-full lg:absolute lg:inset-0 select-none border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]"
            onMouseLeave={() => setHoveredYear(null)}
            role="img"
            aria-label="Year 0 to Year N annual and cumulative net cash flow projection"
          >
            <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill={chartColors.plotBg} />

            {yTicks.map((tick, idx) => {
              const y = yForRm(tick);
              return (
                <g key={idx}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={w - pad.right}
                    y2={y}
                    stroke={chartColors.grid}
                    strokeWidth="1"
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill={chartColors.tickText}
                    fontSize="11"
                    fontFamily='"Chivo Mono", ui-monospace, monospace'
                  >
                    {formatRmCompact(tick)}
                  </text>
                </g>
              );
            })}

            <line
              x1={pad.left}
              y1={yZero}
              x2={w - pad.right}
              y2={yZero}
              stroke={chartColors.zeroLine}
              strokeWidth="1.25"
              strokeDasharray="4 3"
            />

            {/* Selected Year Persistent Vertical Indicator */}
            <line
              x1={xForYear(safeSelectedYear)}
              y1={pad.top}
              x2={xForYear(safeSelectedYear)}
              y2={pad.top + plotH}
              stroke={chartColors.selectedHairline}
              strokeWidth="1"
            />

            {/* Active / Hovered Year Crosshair */}
            {hoveredYear !== null && hoveredYear !== safeSelectedYear && (
              <line
                x1={xForYear(activeYearIdx)}
                y1={pad.top}
                x2={xForYear(activeYearIdx)}
                y2={pad.top + plotH}
                stroke={chartColors.accent}
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}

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
              const isSelected = safeSelectedYear === r.year;
              const isHovered = hoveredYear === r.year;
              const isActive = activeYearIdx === r.year;
              const fillOpacity = isActive ? 0.95 : isSelected ? 0.88 : 0.65;
              const colHitW = Math.max(barWidth, plotW / Math.max(1, rows.length));
              return (
                <g
                  key={r.year}
                  onMouseDown={(e) => {
                    if (e.button === 0) onSelectYear(r.year);
                  }}
                  onMouseEnter={(e) => {
                    setHoveredYear(r.year);
                    if ((e.buttons & 1) === 1) onSelectYear(r.year);
                  }}
                  onClick={() => onSelectYear(r.year)}
                  className="cursor-pointer"
                >
                  {isPositiveYear ? (
                    <>
                      {opBarH > 0.5 && (
                        <rect
                          x={cx - barWidth / 2}
                          y={yOpTop}
                          width={barWidth}
                          height={opBarH}
                          fill={chartColors.inflowBar}
                          fillOpacity={fillOpacity}
                        />
                      )}
                      {caBarH > 0.5 && (
                        <rect
                          x={cx - barWidth / 2}
                          y={yCaTop}
                          width={barWidth}
                          height={caBarH}
                          fill={chartColors.caBar}
                          fillOpacity={fillOpacity}
                        />
                      )}
                      {gitaBarH > 0.5 && (
                        <rect
                          x={cx - barWidth / 2}
                          y={yVal}
                          width={barWidth}
                          height={gitaBarH}
                          fill={chartColors.gitaBar}
                          fillOpacity={fillOpacity}
                        />
                      )}
                      {isSelected && (
                        <rect
                          x={cx - barWidth / 2}
                          y={yTop}
                          width={barWidth}
                          height={barH}
                          fill="none"
                          stroke={chartColors.cumLine}
                          strokeWidth={1.5}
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
                          ? chartColors.capexBar
                          : r.netCashFlowRm >= 0
                          ? chartColors.inflowBar
                          : chartColors.negBar
                      }
                      fillOpacity={fillOpacity}
                      stroke={isSelected ? chartColors.cumLine : undefined}
                      strokeWidth={isSelected ? 1.5 : 0}
                    />
                  )}
                  <rect
                    x={cx - colHitW / 2}
                    y={pad.top}
                    width={colHitW}
                    height={h - pad.top}
                    fill="transparent"
                  />
                  {(r.year === 0 ||
                    r.year === nYears ||
                    (r.year % xLabelStep === 0 &&
                      (nYears === 0 || (nYears - r.year) * (plotW / nYears) >= 28))) && (
                    <text
                      x={cx}
                      y={h - 8}
                      textAnchor="middle"
                      fill={isSelected || isHovered ? chartColors.accent : chartColors.tickText}
                      fontWeight={isSelected || isHovered ? '700' : '400'}
                      fontSize="10.5"
                      fontFamily='"Chivo Mono", ui-monospace, monospace'
                    >
                      Y{r.year}
                    </text>
                  )}
                </g>
              );
            })}

            <polyline
              fill="none"
              stroke={chartColors.cumLine}
              strokeWidth="2.2"
              strokeLinejoin="round"
              points={cumPolyline}
              className="pointer-events-none"
            />

            {(() => {
              const paybackCallout = (() => {
                if (analysis.breakEvenYearNumber === null) return null;
                const beIdx = analysis.breakEvenYearNumber;
                const beRow = rows[beIdx];
                if (!beRow) return null;

                const beNodeX = xForYear(beIdx);
                const beNodeY = yForRm(beRow.cumulativeCashFlowRm);
                const labelText = `PAYBACK Y${
                  analysis.simplePaybackYears !== null
                    ? analysis.simplePaybackYears.toFixed(1)
                    : beIdx
                }`;
                const badgeW = Math.max(88, Math.round(labelText.length * 6.8 + 16));
                const badgeH = 18;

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
                  { x: beNodeX - badgeW - 12, y: beNodeY - badgeH - 14 },
                  { x: beNodeX - badgeW - 14, y: beNodeY - badgeH - 36 },
                  { x: beNodeX + 10, y: yZero + 12 },
                  { x: beNodeX - badgeW / 2, y: yZero + 12 },
                  { x: beNodeX - badgeW - 10, y: yZero + 12 },
                  { x: beNodeX - badgeW / 2, y: beNodeY - badgeH - 28 },
                  { x: beNodeX - badgeW - 16, y: pad.top + 6 },
                  { x: beNodeX + 12, y: Math.max(pad.top + 6, beNodeY - badgeH - 42) },
                ];

                const minX = pad.left + 4;
                const maxX = Math.max(minX, w - pad.right - badgeW - 4);
                const minY = pad.top + 4;
                const maxY = Math.max(minY, pad.top + plotH - badgeH - 4);

                let best = { x: minX, y: minY, score: Infinity };
                for (const cand of candidates) {
                  const rx = Math.max(minX, Math.min(maxX, cand.x));
                  const ry = Math.max(minY, Math.min(maxY, cand.y));
                  const padBox = 4;
                  let score = 0;

                  // Penalize crossing any cumulative cash flow line segment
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
                      score += 1000;
                    }
                  }

                  // Penalize overlapping any cumulative data marker
                  for (const pt of cumPoints) {
                    if (
                      pt.x >= rx - 7 &&
                      pt.x <= rx + badgeW + 7 &&
                      pt.y >= ry - 7 &&
                      pt.y <= ry + badgeH + 7
                    ) {
                      score += 800;
                    }
                  }

                  // Penalize overlapping any annual cash flow bar
                  for (const bar of barRects) {
                    if (
                      rectsOverlap(
                        rx - 3,
                        ry - 3,
                        badgeW + 6,
                        badgeH + 6,
                        bar.x,
                        bar.y,
                        bar.w,
                        bar.h
                      )
                    ) {
                      score += 320;
                    }
                  }

                  // Penalize sitting across the dashed zero line
                  if (yZero >= ry - 3 && yZero <= ry + badgeH + 3) {
                    score += 240;
                  }

                  // Gentle tie-breaker preferring proximity to the break-even node
                  const centerX = rx + badgeW / 2;
                  const centerY = ry + badgeH / 2;
                  const dist = Math.hypot(centerX - beNodeX, centerY - beNodeY);
                  score += dist * 0.1;

                  if (score < best.score) {
                    best = { x: rx, y: ry, score };
                  }
                }

                const anchorX = Math.max(best.x, Math.min(best.x + badgeW, beNodeX));
                const anchorY = Math.max(best.y, Math.min(best.y + badgeH, beNodeY));

                return {
                  beNodeX,
                  beNodeY,
                  anchorX,
                  anchorY,
                  rx: best.x,
                  ry: best.y,
                  rw: badgeW,
                  rh: badgeH,
                  labelText,
                };
              })();

              return (
                <>
                  {paybackCallout && (
                    <line
                      x1={paybackCallout.beNodeX}
                      y1={paybackCallout.beNodeY}
                      x2={paybackCallout.anchorX}
                      y2={paybackCallout.anchorY}
                      stroke={chartColors.inflowBar}
                      strokeOpacity="0.85"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                      className="pointer-events-none"
                    />
                  )}

                  {rows.map((r) => {
                    const cx = xForYear(r.year);
                    const cy = yForRm(r.cumulativeCashFlowRm);
                    const isBreakEven = analysis.breakEvenYearNumber === r.year;
                    const isSelected = safeSelectedYear === r.year;
                    const isHovered = hoveredYear === r.year;
                    return (
                      <circle
                        key={`node-${r.year}`}
                        cx={cx}
                        cy={cy}
                        r={
                          isSelected || isHovered
                            ? 5
                            : isBreakEven
                            ? rows.length > 45
                              ? 3.4
                              : 4.2
                            : rows.length > 45
                            ? 1.6
                            : 2.8
                        }
                        fill={
                          isBreakEven
                            ? chartColors.inflowBar
                            : r.cumulativeCashFlowRm >= 0
                            ? chartColors.inflowBar
                            : chartColors.capexBar
                        }
                        stroke={isSelected ? chartColors.cumLine : chartColors.markerBg}
                        strokeWidth={isSelected ? 2 : 1.5}
                        className="pointer-events-none"
                      />
                    );
                  })}

                  {paybackCallout && (
                    <g className="pointer-events-none">
                      <rect
                        x={paybackCallout.rx}
                        y={paybackCallout.ry}
                        width={paybackCallout.rw}
                        height={paybackCallout.rh}
                        fill={chartColors.badgeBg}
                        stroke={chartColors.inflowBar}
                        strokeWidth="1"
                      />
                      <text
                        x={paybackCallout.rx + paybackCallout.rw / 2}
                        y={paybackCallout.ry + paybackCallout.rh / 2 + 3.5}
                        textAnchor="middle"
                        fill={chartColors.inflowBar}
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily='"Chivo Mono", ui-monospace, monospace'
                      >
                        {paybackCallout.labelText}
                      </text>
                    </g>
                  )}
                </>
              );
            })()}
          </svg>
        </div>
      </div>

      {/* 3. Monthly Utility Bill & Real-Time Savings Breakdown */}
      <div className="px-4 py-2.5 space-y-1.5 shrink-0">
        <div className="space-y-0.5">
          <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb]">
            Monthly Utility Bill &amp; Savings Decomposition
          </h3>
          <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 font-mono tabular-nums text-[10.5px] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]">
            <span>
              Savings: PV{' '}
              <strong className="text-[#111113] dark:text-[#f2efeb]">
                {formatRm(billMonthlyPvOffsetSavingsRm, 0)}
              </strong>{' '}
              · BESS Arb{' '}
              <strong className="text-[#111113] dark:text-[#f2efeb]">
                {formatRm(billMonthlyBessArbitrageSavingsRm, 0)}
              </strong>{' '}
              · MD{' '}
              <strong className="text-[#111113] dark:text-[#f2efeb]">
                {formatRm(billMonthlyDemandSavingsRm, 0)}
              </strong>
            </span>
            <span className="ml-auto text-right">
              {analysis.avgMonthlyDays.toFixed(1)} avg operating days/mo
            </span>
          </p>
        </div>

        <div className="overflow-x-auto border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)]">
          <table className="w-full text-left border-collapse font-mono text-[10.5px] leading-tight tabular-nums">
            <thead>
              <tr className="bg-black/[0.03] dark:bg-white/[0.03] border-b border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] text-[10px] uppercase tracking-[0.04em] text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.62)]">
                <th className="py-1 px-2 font-normal">Bill Component</th>
                <th className="py-1 px-2 text-right font-normal">Baseline Grid</th>
                <th className="py-1 px-2 text-right font-normal">Post-Microgrid</th>
                <th className="py-1 px-2 text-right font-normal">Monthly Savings</th>
                <th className="py-1 px-2 text-right font-normal">Annual Savings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(17,17,19,0.08)] dark:divide-[rgba(242,239,235,0.08)]">
              {billTariff.isTou ? (
                <>
                  <tr>
                    <td className="py-[3px] px-2">
                      Energy Peak ({billTariff.peakEnergySenPerKwh.toFixed(2)} sen/kWh)
                      <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                        {billBase.peakEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        →{' '}
                        {billPost.peakEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        kWh
                      </span>
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {formatRm(billBase.peakEnergyRm, 0)}
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {formatRm(billPost.peakEnergyRm, 0)}
                    </td>
                    <td className="py-[3px] px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                      {formatRm(billBase.peakEnergyRm - billPost.peakEnergyRm, 0)}
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {formatRm((billBase.peakEnergyRm - billPost.peakEnergyRm) * 12, 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-[3px] px-2">
                      Energy Off-Peak ({billTariff.offPeakEnergySenPerKwh.toFixed(2)} sen/kWh)
                      <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                        {billBase.offPeakEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        →{' '}
                        {billPost.offPeakEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        kWh
                      </span>
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {formatRm(billBase.offPeakEnergyRm, 0)}
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {formatRm(billPost.offPeakEnergyRm, 0)}
                    </td>
                    <td
                      className={`py-[3px] px-2 text-right font-bold ${
                        billBase.offPeakEnergyRm - billPost.offPeakEnergyRm >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {formatRm(billBase.offPeakEnergyRm - billPost.offPeakEnergyRm, 0)}
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {formatRm((billBase.offPeakEnergyRm - billPost.offPeakEnergyRm) * 12, 0)}
                    </td>
                  </tr>
                </>
              ) : (
                <tr>
                  <td className="py-[3px] px-2">
                    Energy Charge ({billTariff.peakEnergySenPerKwh.toFixed(2)} sen/kWh)
                    <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                      {billBase.totalEnergyKwh.toLocaleString('en-US', {
                        maximumFractionDigits: 0,
                      })}{' '}
                      →{' '}
                      {billPost.totalEnergyKwh.toLocaleString('en-US', {
                        maximumFractionDigits: 0,
                      })}{' '}
                      kWh
                    </span>
                  </td>
                  <td className="py-[3px] px-2 text-right">
                    {formatRm(billBase.peakEnergyRm + billBase.offPeakEnergyRm, 0)}
                  </td>
                  <td className="py-[3px] px-2 text-right">
                    {formatRm(billPost.peakEnergyRm + billPost.offPeakEnergyRm, 0)}
                  </td>
                  <td className="py-[3px] px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                    {formatRm(
                      billBase.peakEnergyRm +
                        billBase.offPeakEnergyRm -
                        (billPost.peakEnergyRm + billPost.offPeakEnergyRm),
                      0
                    )}
                  </td>
                  <td className="py-[3px] px-2 text-right">
                    {formatRm(
                      (billBase.peakEnergyRm +
                        billBase.offPeakEnergyRm -
                        (billPost.peakEnergyRm + billPost.offPeakEnergyRm)) *
                        12,
                      0
                    )}
                  </td>
                </tr>
              )}

              <tr>
                <td className="py-[3px] px-2">
                  AFA (
                  {billBase.afaRateRmPerKwh < 0
                    ? `-RM ${Math.abs(billBase.afaRateRmPerKwh).toFixed(3)}`
                    : `RM ${billBase.afaRateRmPerKwh.toFixed(3)}`}
                  /kWh)
                  <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                    {billBase.totalEnergyKwh.toLocaleString('en-US', {
                      maximumFractionDigits: 0,
                    })}{' '}
                    →{' '}
                    {billPost.totalEnergyKwh.toLocaleString('en-US', {
                      maximumFractionDigits: 0,
                    })}{' '}
                    kWh
                  </span>
                </td>
                <td className="py-[3px] px-2 text-right">{formatRm(billBase.afaChargeRm, 0)}</td>
                <td className="py-[3px] px-2 text-right">{formatRm(billPost.afaChargeRm, 0)}</td>
                <td
                  className={`py-[3px] px-2 text-right font-bold ${
                    billBase.afaChargeRm - billPost.afaChargeRm > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : billBase.afaChargeRm - billPost.afaChargeRm < 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-[rgba(17,17,19,0.5)] dark:text-[rgba(242,239,235,0.45)] font-normal'
                  }`}
                >
                  {formatRm(billBase.afaChargeRm - billPost.afaChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm((billBase.afaChargeRm - billPost.afaChargeRm) * 12, 0)}
                </td>
              </tr>

              <tr>
                <td className="py-[3px] px-2">
                  Capacity Charge (
                  {billTariff.capacityUnit === 'rm_per_kw'
                    ? `RM ${billTariff.capacityValue.toFixed(2)}/kW`
                    : `${billTariff.capacityValue.toFixed(2)} sen/kWh`}
                  )
                  <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                    {billTariff.capacityUnit === 'rm_per_kw'
                      ? `${billBase.billingMdKw.toLocaleString('en-US', {
                          maximumFractionDigits: 1,
                        })} → ${billPost.billingMdKw.toLocaleString('en-US', {
                          maximumFractionDigits: 1,
                        })} kW`
                      : `${billBase.totalEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })} → ${billPost.totalEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })} kWh`}
                  </span>
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billBase.capacityChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billPost.capacityChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                  {formatRm(billBase.capacityChargeRm - billPost.capacityChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm((billBase.capacityChargeRm - billPost.capacityChargeRm) * 12, 0)}
                </td>
              </tr>

              <tr>
                <td className="py-[3px] px-2">
                  Network Charge (
                  {billTariff.networkUnit === 'rm_per_kw'
                    ? `RM ${billTariff.networkValue.toFixed(2)}/kW`
                    : `${billTariff.networkValue.toFixed(2)} sen/kWh`}
                  )
                  <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                    {billTariff.networkUnit === 'rm_per_kw'
                      ? `${billBase.billingMdKw.toLocaleString('en-US', {
                          maximumFractionDigits: 1,
                        })} → ${billPost.billingMdKw.toLocaleString('en-US', {
                          maximumFractionDigits: 1,
                        })} kW`
                      : `${billBase.totalEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })} → ${billPost.totalEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })} kWh`}
                  </span>
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billBase.networkChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billPost.networkChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                  {formatRm(billBase.networkChargeRm - billPost.networkChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm((billBase.networkChargeRm - billPost.networkChargeRm) * 12, 0)}
                </td>
              </tr>

              <tr>
                <td className="py-[3px] px-2">Retail Charge</td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billBase.retailChargeRm, 2)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billPost.retailChargeRm, 2)}
                </td>
                <td className="py-[3px] px-2 text-right text-[rgba(17,17,19,0.5)] dark:text-[rgba(242,239,235,0.45)]">
                  RM 0
                </td>
                <td className="py-[3px] px-2 text-right text-[rgba(17,17,19,0.5)] dark:text-[rgba(242,239,235,0.45)]">
                  RM 0
                </td>
              </tr>

              {billTariff.supportsEei && config.lvEeiEnabled && (
                <tr>
                  <td className="py-[3px] px-2">EEI Incentive (−11.00 sen/kWh · 1–200 kWh)</td>
                  <td className="py-[3px] px-2 text-right">
                    −{formatRm(billBase.eeiDiscountRm, 2)}
                  </td>
                  <td className="py-[3px] px-2 text-right">
                    −{formatRm(billPost.eeiDiscountRm, 2)}
                  </td>
                  <td className="py-[3px] px-2 text-right">
                    {formatRm(billPost.eeiDiscountRm - billBase.eeiDiscountRm, 2)}
                  </td>
                  <td className="py-[3px] px-2 text-right">
                    {formatRm((billPost.eeiDiscountRm - billBase.eeiDiscountRm) * 12, 0)}
                  </td>
                </tr>
              )}

              <tr className="bg-black/[0.025] dark:bg-white/[0.025] font-semibold">
                <td className="py-[3px] px-2">Current Month Usage Charge (Subtotal)</td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billBase.currentMonthUsageChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billPost.currentMonthUsageChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right text-emerald-700 dark:text-emerald-400">
                  {formatRm(
                    billBase.currentMonthUsageChargeRm - billPost.currentMonthUsageChargeRm,
                    0
                  )}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(
                    (billBase.currentMonthUsageChargeRm - billPost.currentMonthUsageChargeRm) * 12,
                    0
                  )}
                </td>
              </tr>

              <tr>
                <td className="py-[3px] px-2">
                  KWTBB ({billBase.kwtbbRatePct.toFixed(1)}% of Usage Charge)
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billBase.kwtbbChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm(billPost.kwtbbChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                  {formatRm(billBase.kwtbbChargeRm - billPost.kwtbbChargeRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm((billBase.kwtbbChargeRm - billPost.kwtbbChargeRm) * 12, 0)}
                </td>
              </tr>

              {billTariff.isTou ? (
                <>
                  <tr>
                    <td className="py-[3px] px-2">
                      Excess Energy Peak ({billTariff.peakEnergySenPerKwh.toFixed(2)} sen/kWh)
                      <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                        {billBase.excessPeakEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        →{' '}
                        {billPost.excessPeakEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        kWh
                      </span>
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {billBase.excessPeakCreditRm > 0
                        ? `−${formatRm(billBase.excessPeakCreditRm, 0)}`
                        : 'RM 0'}
                    </td>
                    <td className="py-[3px] px-2 text-right text-sky-700 dark:text-sky-400">
                      {billPost.excessPeakCreditRm > 0
                        ? `−${formatRm(billPost.excessPeakCreditRm, 0)}`
                        : 'RM 0'}
                    </td>
                    <td
                      className={`py-[3px] px-2 text-right font-bold ${
                        billPost.excessPeakCreditRm - billBase.excessPeakCreditRm >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {formatRm(billPost.excessPeakCreditRm - billBase.excessPeakCreditRm, 0)}
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {formatRm(
                        (billPost.excessPeakCreditRm - billBase.excessPeakCreditRm) * 12,
                        0
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-[3px] px-2">
                      Excess Energy Off-Peak ({billTariff.offPeakEnergySenPerKwh.toFixed(2)}{' '}
                      sen/kWh)
                      <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                        {billBase.excessOffPeakEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        →{' '}
                        {billPost.excessOffPeakEnergyKwh.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        kWh
                      </span>
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {billBase.excessOffPeakCreditRm > 0
                        ? `−${formatRm(billBase.excessOffPeakCreditRm, 0)}`
                        : 'RM 0'}
                    </td>
                    <td className="py-[3px] px-2 text-right text-sky-700 dark:text-sky-400">
                      {billPost.excessOffPeakCreditRm > 0
                        ? `−${formatRm(billPost.excessOffPeakCreditRm, 0)}`
                        : 'RM 0'}
                    </td>
                    <td
                      className={`py-[3px] px-2 text-right font-bold ${
                        billPost.excessOffPeakCreditRm - billBase.excessOffPeakCreditRm >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {formatRm(
                        billPost.excessOffPeakCreditRm - billBase.excessOffPeakCreditRm,
                        0
                      )}
                    </td>
                    <td className="py-[3px] px-2 text-right">
                      {formatRm(
                        (billPost.excessOffPeakCreditRm - billBase.excessOffPeakCreditRm) * 12,
                        0
                      )}
                    </td>
                  </tr>
                </>
              ) : (
                (() => {
                  const baseExcessCreditRm =
                    billBase.excessPeakCreditRm + billBase.excessOffPeakCreditRm;
                  const postExcessCreditRm =
                    billPost.excessPeakCreditRm + billPost.excessOffPeakCreditRm;
                  const excessSavingsRm = postExcessCreditRm - baseExcessCreditRm;
                  return (
                    <tr>
                      <td className="py-[3px] px-2">
                        Excess Energy Export ({billTariff.peakEnergySenPerKwh.toFixed(2)} sen/kWh)
                        <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                          {billBase.totalExcessEnergyKwh.toLocaleString('en-US', {
                            maximumFractionDigits: 0,
                          })}{' '}
                          →{' '}
                          {billPost.totalExcessEnergyKwh.toLocaleString('en-US', {
                            maximumFractionDigits: 0,
                          })}{' '}
                          kWh
                        </span>
                      </td>
                      <td className="py-[3px] px-2 text-right">
                        {baseExcessCreditRm > 0 ? `−${formatRm(baseExcessCreditRm, 0)}` : 'RM 0'}
                      </td>
                      <td className="py-[3px] px-2 text-right text-sky-700 dark:text-sky-400">
                        {postExcessCreditRm > 0 ? `−${formatRm(postExcessCreditRm, 0)}` : 'RM 0'}
                      </td>
                      <td
                        className={`py-[3px] px-2 text-right font-bold ${
                          excessSavingsRm >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {formatRm(excessSavingsRm, 0)}
                      </td>
                      <td className="py-[3px] px-2 text-right">
                        {formatRm(excessSavingsRm * 12, 0)}
                      </td>
                    </tr>
                  );
                })()
              )}

              <tr>
                <td className="py-[3px] px-2">
                  SMP Credit (Energy@SMP · RM {billBase.smpRateRmPerKwh.toFixed(3)}/kWh)
                  <span className="ml-1.5 text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)]">
                    {billBase.totalExcessEnergyKwh.toLocaleString('en-US', {
                      maximumFractionDigits: 0,
                    })}{' '}
                    →{' '}
                    {billPost.totalExcessEnergyKwh.toLocaleString('en-US', {
                      maximumFractionDigits: 0,
                    })}{' '}
                    kWh
                  </span>
                </td>
                <td className="py-[3px] px-2 text-right">
                  {billBase.smpCreditRm > 0 ? `−${formatRm(billBase.smpCreditRm, 0)}` : 'RM 0'}
                </td>
                <td className="py-[3px] px-2 text-right text-sky-700 dark:text-sky-400">
                  {billPost.smpCreditRm > 0 ? `−${formatRm(billPost.smpCreditRm, 0)}` : 'RM 0'}
                </td>
                <td
                  className={`py-[3px] px-2 text-right font-bold ${
                    billPost.smpCreditRm - billBase.smpCreditRm > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[rgba(17,17,19,0.5)] dark:text-[rgba(242,239,235,0.45)] font-normal'
                  }`}
                >
                  {formatRm(billPost.smpCreditRm - billBase.smpCreditRm, 0)}
                </td>
                <td className="py-[3px] px-2 text-right">
                  {formatRm((billPost.smpCreditRm - billBase.smpCreditRm) * 12, 0)}
                </td>
              </tr>

              <tr className="bg-black/[0.03] dark:bg-white/[0.03] font-bold">
                <td className="py-1 px-2">Total Gross Bill</td>
                <td className="py-1 px-2 text-right">
                  {formatRm(billBase.totalBillRm, 0)}
                </td>
                <td className="py-1 px-2 text-right text-[#e04400] dark:text-[#ff4d00]">
                  {formatRm(billPost.totalBillRm, 0)}
                </td>
                <td className="py-1 px-2 text-right text-emerald-700 dark:text-emerald-400">
                  {formatRm(billMonthlyNetSavingsRm, 0)}
                </td>
                <td className="py-1 px-2 text-right text-emerald-700 dark:text-emerald-400">
                  {formatRm(billGrossAnnualSavingsRm, 0)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
