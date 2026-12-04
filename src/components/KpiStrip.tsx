import {
  AutoSizeScope,
  DatasetSimulationSummary,
  TimeConvention,
  formatIntervalLabel,
} from '../simulation/bessEngine';

interface KpiStripProps {
  activeDateLabel: string;
  selectedDayIndex: number;
  timeConvention: TimeConvention;
  autoSizeScope: AutoSizeScope;
  datasetSummary: DatasetSimulationSummary;
  avgMonthlyDays: number;
  onSelectDay: (dayIndex: number) => void;
}

export function KpiStrip({
  activeDateLabel,
  selectedDayIndex,
  timeConvention,
  autoSizeScope,
  datasetSummary,
  avgMonthlyDays,
  onSelectDay,
}: KpiStripProps) {
  const isDayMode = autoSizeScope === 'active_day';
  const scaleFactor = isDayMode ? 1 : avgMonthlyDays;
  const energyUnit = isDayMode ? 'kWh/day' : 'kWh/mo';

  // Card 1: MAX DEMAND (Raw commercial load before PV & BESS vs post-microgrid MD)
  const maxDemandDate = isDayMode ? activeDateLabel : datasetSummary.rawMdDayDisplayDate;
  const maxDemandDayIdx = isDayMode ? selectedDayIndex : datasetSummary.rawMdDayIndex;
  const beforeKw = datasetSummary.rawMdBeforeKw;
  const afterKw = datasetSummary.rawMdAfterKw;
  const reductionKw = datasetSummary.rawMdReductionKw;
  const reductionPct = datasetSummary.rawMdReductionPct;
  const peakTimeLabel = formatIntervalLabel(datasetSummary.rawMdIntervalIndex, timeConvention);

  // Card 2: IMPORTED ENERGY
  const peakImportKwh = datasetSummary.avgDailyPeakGridImportAfterKwh * scaleFactor;
  const offPeakImportKwh = datasetSummary.avgDailyOffPeakGridImportAfterKwh * scaleFactor;
  const importHeaderDate = isDayMode
    ? activeDateLabel
    : datasetSummary.highestImportDayDisplayDate;
  const importDayIdx = isDayMode ? selectedDayIndex : datasetSummary.highestImportDayIndex;

  // Card 3: EXPORTED ENERGY
  const peakExportKwh = datasetSummary.avgDailyPeakGridExportAfterKwh * scaleFactor;
  const offPeakExportKwh = datasetSummary.avgDailyOffPeakGridExportAfterKwh * scaleFactor;
  const totalExportKwh = datasetSummary.avgDailyExportedSolarKwh * scaleFactor;
  const hasExport = totalExportKwh > 0.05;
  const exportHeaderDate = !hasExport
    ? null
    : isDayMode
    ? activeDateLabel
    : datasetSummary.highestExportDayDisplayDate;
  const exportDayIdx = !hasExport
    ? null
    : isDayMode
    ? selectedDayIndex
    : datasetSummary.highestExportDayIndex;

  // Card 4: SOLAR GENERATION
  const totalSolarKwh = datasetSummary.avgDailyPvKwh * scaleFactor;
  const peakSolarKwh = datasetSummary.avgDailyPeakPvKwh * scaleFactor;
  const pvLoadCoveragePct =
    datasetSummary.totalLoadKwh > 0
      ? (datasetSummary.totalPvKwh / datasetSummary.totalLoadKwh) * 100
      : 0;
  const solarHeaderDate = isDayMode
    ? activeDateLabel
    : datasetSummary.highestSolarDayDisplayDate;
  const solarDayIdx = isDayMode ? selectedDayIndex : datasetSummary.highestSolarDayIndex;

  const dateButtonClass =
    'cursor-pointer font-semibold tabular-nums underline decoration-dotted underline-offset-2 decoration-[rgba(17,17,19,0.38)] dark:decoration-[rgba(242,239,235,0.38)] hover:text-[#e04400] dark:hover:text-[#ff4d00] hover:decoration-[#ff4d00] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#ff4d00]';

  return (
    <section
      aria-label="Simulation summary metrics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(17,17,19,0.12)] dark:divide-[rgba(242,239,235,0.12)] bg-[#f6f5f2] dark:bg-[#111113]"
    >
      {/* KPI 1: MAX DEMAND */}
      <div className="px-3 py-2 flex flex-col justify-between gap-1">
        <div className="font-mono text-[10.5px] tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.64)]">
          <span className="uppercase">MAX DEMAND</span> ·{' '}
          <button
            type="button"
            onClick={() => onSelectDay(maxDemandDayIdx)}
            title={`Switch selected date to ${maxDemandDate}`}
            className={dateButtonClass}
          >
            {maxDemandDate}
          </button>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 font-mono tabular-nums leading-tight">
          <span className="text-[11.5px] text-[rgba(17,17,19,0.48)] dark:text-[rgba(242,239,235,0.45)] line-through">
            {beforeKw.toFixed(1)}
          </span>
          <span className="text-base xl:text-[18px] font-bold text-[#111113] dark:text-[#f2efeb]">
            {afterKw.toFixed(1)}
          </span>
          <span className="text-[11px] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.62)]">
            kW
          </span>
        </div>
        <div
          className={`font-mono tabular-nums text-[10px] tracking-[0.03em] leading-snug ${
            reductionKw >= 0
              ? 'text-[#e04400] dark:text-[#ff4d00]'
              : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          {reductionKw >= 0
            ? `−${reductionKw.toFixed(1)} kW (−${reductionPct.toFixed(1)}%) @ ${peakTimeLabel}`
            : `+${Math.abs(reductionKw).toFixed(1)} kW (+${Math.abs(reductionPct).toFixed(1)}%) @ ${peakTimeLabel}`}
        </div>
      </div>

      {/* KPI 2: IMPORTED ENERGY */}
      <div className="px-3 py-2 flex flex-col justify-between gap-1">
        <div className="font-mono text-[10.5px] tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.64)]">
          <span className="uppercase">IMPORTED ENERGY</span> ·{' '}
          <button
            type="button"
            onClick={() => onSelectDay(importDayIdx)}
            title={`Switch selected date to ${importHeaderDate}`}
            className={dateButtonClass}
          >
            {importHeaderDate}
          </button>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 font-mono tabular-nums leading-tight">
          <span className="text-base xl:text-[18px] font-bold text-[#111113] dark:text-[#f2efeb]">
            {Math.round(peakImportKwh).toLocaleString('en-US')}
          </span>
          <span className="text-[11px] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.62)]">
            {energyUnit} (peak)
          </span>
        </div>
        <div className="font-mono tabular-nums text-[10px] tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.64)]">
          {Math.round(offPeakImportKwh).toLocaleString('en-US')} {energyUnit} (off-peak)
        </div>
      </div>

      {/* KPI 3: EXPORTED ENERGY */}
      <div className="px-3 py-2 flex flex-col justify-between gap-1">
        <div className="font-mono text-[10.5px] tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.64)]">
          <span className="uppercase">EXPORTED ENERGY</span> ·{' '}
          {exportHeaderDate && exportDayIdx !== null ? (
            <button
              type="button"
              onClick={() => onSelectDay(exportDayIdx)}
              title={`Switch selected date to ${exportHeaderDate}`}
              className={dateButtonClass}
            >
              {exportHeaderDate}
            </button>
          ) : (
            <span>None</span>
          )}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 font-mono tabular-nums leading-tight">
          <span
            className={`text-base xl:text-[18px] font-bold ${
              peakExportKwh > 0.5
                ? 'text-sky-700 dark:text-sky-400'
                : 'text-[#111113] dark:text-[#f2efeb]'
            }`}
          >
            {Math.round(peakExportKwh).toLocaleString('en-US')}
          </span>
          <span className="text-[11px] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.62)]">
            {energyUnit} (peak)
          </span>
        </div>
        <div className="font-mono tabular-nums text-[10px] tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.64)]">
          {Math.round(offPeakExportKwh).toLocaleString('en-US')} {energyUnit} (off-peak)
        </div>
      </div>

      {/* KPI 4: SOLAR GENERATION */}
      <div className="px-3 py-2 flex flex-col justify-between gap-1">
        <div className="font-mono text-[10.5px] tracking-[0.03em] leading-snug text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.64)]">
          <span className="uppercase">SOLAR GENERATION</span> ·{' '}
          <button
            type="button"
            onClick={() => onSelectDay(solarDayIdx)}
            title={`Switch selected date to ${solarHeaderDate}`}
            className={dateButtonClass}
          >
            {solarHeaderDate}
          </button>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 font-mono tabular-nums leading-tight">
          <span className="text-base xl:text-[18px] font-bold text-[#111113] dark:text-[#f2efeb]">
            {Math.round(totalSolarKwh).toLocaleString('en-US')}
          </span>
          <span className="text-[11px] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.62)]">
            {energyUnit}
          </span>
        </div>
        <div className="font-mono tabular-nums text-[10px] tracking-[0.03em] leading-snug text-emerald-700 dark:text-emerald-400">
          {Math.round(peakSolarKwh).toLocaleString('en-US')} {energyUnit} ·{' '}
          {pvLoadCoveragePct.toFixed(1)}% load
        </div>
      </div>
    </section>
  );
}
