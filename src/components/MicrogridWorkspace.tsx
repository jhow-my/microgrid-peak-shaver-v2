import type { ReactNode } from 'react';
import { Info, Moon, Sun } from 'lucide-react';
import { TopBar, StageView } from './TopBar';
import { KpiStrip } from './KpiStrip';
import { ControlDeck } from './ControlDeck';
import { DisclaimerModal } from './DisclaimerModal';
import { MicrogridSchematic } from './MicrogridSchematic';
import { DispatchCharts } from './DispatchCharts';
import { ModelRulesModal } from './ModelRulesModal';
import { DispatchLedgerTable, ExportDatasetFormat } from './DispatchLedgerTable';
import { FinancialAnalysisView } from './FinancialAnalysisView';
import type {
  AutoSizeResult,
  AutoSizeScope,
  ChargingStrategy,
  DatasetSimulationSummary,
  DaySimulationResult,
  MeterDatasetMetadata,
  PrimaryParamKey,
  SimulationParams,
  SliderBoundsMap,
  SliderLocks,
} from '../simulation/bessEngine';
import type {
  CustomTariffRates,
  FinancialAnalysisResult,
  FinancialConfig,
} from '../simulation/financialEngine';

export type ThemeMode = 'dark' | 'light';

interface MicrogridWorkspaceProps {
  readOnly?: boolean;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  activeView: StageView;
  onSelectView: (view: StageView) => void;
  params: SimulationParams;
  sliderBounds: SliderBoundsMap;
  sliderLocks: SliderLocks;
  days: { length: number };
  metadata: MeterDatasetMetadata;
  dayResults: DaySimulationResult[];
  selectedDayIndex: number;
  selectedInterval: number;
  isPlaying: boolean;
  autoSizeScope: AutoSizeScope;
  autoSizePreview: AutoSizeResult;
  datasetSummary: DatasetSimulationSummary;
  financialConfig: FinancialConfig;
  financialAnalysis: FinancialAnalysisResult;
  selectedCashFlowYear: number;
  isCashFlowExpanded: boolean;
  isPowerFlowCollapsed: boolean;
  disclaimerOpen: boolean;
  modelRulesOpen: boolean;
  importError?: string | null;
  hideRootWhenPrinting?: boolean;
  onSelectDay: (dayIndex: number) => void;
  onSelectInterval: (interval: number) => void;
  onTogglePlay: () => void;
  onTogglePowerFlowCollapsed: () => void;
  onToggleCashFlowExpanded: () => void;
  onSelectCashFlowYear: (year: number) => void;
  onJumpToDayInterval: (dayIndex: number, intervalIndex: number) => void;
  onSetDisclaimerOpen: (open: boolean) => void;
  onSetModelRulesOpen: (open: boolean) => void;
  onOpenTemplates?: () => void;
  onPreviewReport?: () => void;
  onOpenSettings?: () => void;
  onOpenRates?: () => void;
  onChangeFinancialConfig?: (patch: Partial<FinancialConfig>) => void;
  onChangeCustomTariff?: (patch: Partial<CustomTariffRates>) => void;
  onApplyTnbPeakWindow?: () => void;
  onChangeScope?: (scope: AutoSizeScope) => void;
  onChangePrimaryParam?: (key: PrimaryParamKey, val: number) => void;
  onToggleLock?: (key: PrimaryParamKey) => void;
  onChangeStrategy?: (strategy: ChargingStrategy) => void;
  onImportFile?: (file: File) => void;
  onExportDataset?: (format: ExportDatasetFormat) => void;
  children?: ReactNode;
}

const NOOP = () => {};

export function MicrogridWorkspace({
  readOnly = false,
  theme,
  onChangeTheme,
  activeView,
  onSelectView,
  params,
  sliderBounds,
  sliderLocks,
  days,
  metadata,
  dayResults,
  selectedDayIndex,
  selectedInterval,
  isPlaying,
  autoSizeScope,
  autoSizePreview,
  datasetSummary,
  financialConfig,
  financialAnalysis,
  selectedCashFlowYear,
  isCashFlowExpanded,
  isPowerFlowCollapsed,
  disclaimerOpen,
  modelRulesOpen,
  importError = null,
  hideRootWhenPrinting = false,
  onSelectDay,
  onSelectInterval,
  onTogglePlay,
  onTogglePowerFlowCollapsed,
  onToggleCashFlowExpanded,
  onSelectCashFlowYear,
  onJumpToDayInterval,
  onSetDisclaimerOpen,
  onSetModelRulesOpen,
  onOpenTemplates = NOOP,
  onPreviewReport = NOOP,
  onOpenSettings = NOOP,
  onOpenRates = NOOP,
  onChangeFinancialConfig = NOOP,
  onChangeCustomTariff = NOOP,
  onApplyTnbPeakWindow = NOOP,
  onChangeScope = NOOP,
  onChangePrimaryParam = NOOP,
  onToggleLock = NOOP,
  onChangeStrategy = NOOP,
  onImportFile = NOOP,
  onExportDataset = NOOP,
  children,
}: MicrogridWorkspaceProps) {
  const safeDayIndex = Math.min(selectedDayIndex, Math.max(0, dayResults.length - 1));
  const activeDayResult = dayResults[safeDayIndex];
  const activeOutput = activeDayResult.output;
  const selectedIntervalData =
    activeOutput.intervals[selectedInterval] ?? activeOutput.intervals[0];
  const cashFlowExpandedView = activeView === 'financial' && isCashFlowExpanded;

  return (
    <>
      <div
        id="overview"
        className={`${
          hideRootWhenPrinting ? 'print:hidden ' : ''
        }min-h-screen lg:h-screen lg:overflow-hidden bg-[#f6f5f2] dark:bg-[#111113] text-[#111113] dark:text-[#f2efeb] flex flex-col max-w-[1600px] mx-auto border-x border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]`}
      >
        <TopBar
          activeView={activeView}
          readOnly={readOnly}
          onSelectView={onSelectView}
          onOpenTemplates={onOpenTemplates}
          onPreviewReport={onPreviewReport}
          onOpenModelRules={() => onSetModelRulesOpen(true)}
        />

        {/* 3-Column Compact Technical Console (or 2-Column when Cash Flow expanded leftward) */}
        <div
          className={`flex-1 min-h-0 grid grid-cols-1 ${
            cashFlowExpandedView
              ? 'lg:grid-cols-[288px_minmax(0,1fr)] xl:grid-cols-[296px_minmax(0,1fr)]'
              : 'lg:grid-cols-[288px_minmax(0,1fr)_364px] xl:grid-cols-[296px_minmax(0,1fr)_376px]'
          }`}
        >
          {/* Left Sidebar: CONFIGURATION (Overview) / FINANCIAL (Financial Projection) */}
          <ControlDeck
            params={params}
            sliderBounds={sliderBounds}
            sliderLocks={sliderLocks}
            daysCount={days.length}
            activeDateLabel={activeDayResult.displayDate}
            timeConvention={metadata.timeConvention}
            autoSizeScope={autoSizeScope}
            autoSizePreview={autoSizePreview}
            datasetSummary={datasetSummary}
            activeView={activeView}
            readOnly={readOnly}
            financialConfig={financialConfig}
            financialAnalysis={financialAnalysis}
            onChangeFinancialConfig={onChangeFinancialConfig}
            onChangeCustomTariff={onChangeCustomTariff}
            onApplyTnbPeakWindow={onApplyTnbPeakWindow}
            onChangeScope={onChangeScope}
            onJumpToDayInterval={onJumpToDayInterval}
            onChangePrimaryParam={onChangePrimaryParam}
            onToggleLock={onToggleLock}
            onChangeStrategy={onChangeStrategy}
            onOpenSettings={onOpenSettings}
            onOpenRates={onOpenRates}
          />

          {/* Center Main Stage: Overview (KPI Strip + Power Flow + Dispatch Charts) or Dedicated Page */}
          <main
            className={
              cashFlowExpandedView
                ? 'hidden'
                : 'min-w-0 lg:h-full flex flex-col lg:overflow-hidden border-b lg:border-b-0 lg:border-r border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]'
            }
          >
            {activeView === 'overview' && (
              <>
                <KpiStrip
                  activeDateLabel={activeDayResult.displayDate}
                  selectedDayIndex={safeDayIndex}
                  timeConvention={metadata.timeConvention}
                  autoSizeScope={autoSizeScope}
                  datasetSummary={datasetSummary}
                  avgMonthlyDays={financialAnalysis.avgMonthlyDays}
                  onSelectDay={onSelectDay}
                />

                <div className="shrink-0 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]">
                  <MicrogridSchematic
                    intervalData={selectedIntervalData}
                    params={params}
                    selectedInterval={selectedInterval}
                    activeDateLabel={activeDayResult.displayDate}
                    timeConvention={metadata.timeConvention}
                    isPlaying={isPlaying}
                    isCollapsed={isPowerFlowCollapsed}
                    theme={theme}
                    onSelectInterval={onSelectInterval}
                    onTogglePlay={onTogglePlay}
                    onToggleCollapse={onTogglePowerFlowCollapsed}
                  />
                </div>
              </>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto tech-scroll">
              {activeView === 'overview' && (
                <DispatchCharts
                  intervals={activeOutput.intervals}
                  summary={activeOutput.summary}
                  params={params}
                  selectedInterval={selectedInterval}
                  timeConvention={metadata.timeConvention}
                  theme={theme}
                  onSelectInterval={onSelectInterval}
                />
              )}

              {activeView === 'financial' && (
                <FinancialAnalysisView
                  params={params}
                  config={financialConfig}
                  analysis={financialAnalysis}
                  autoSizeScope={autoSizeScope}
                  activeDateLabel={activeDayResult.displayDate}
                  selectedYear={selectedCashFlowYear}
                  onSelectYear={onSelectCashFlowYear}
                  theme={theme}
                />
              )}
            </div>
          </main>

          {/* Right Panel: CRITICAL DAYS (Overview) / CASH FLOW (Financial Projection) */}
          <DispatchLedgerTable
            intervals={activeOutput.intervals}
            params={params}
            selectedInterval={selectedInterval}
            activeDateLabel={activeDayResult.displayDate}
            timeConvention={metadata.timeConvention}
            dayResults={dayResults}
            selectedDayIndex={safeDayIndex}
            metadata={metadata}
            importError={importError}
            financialConfig={financialConfig}
            financialAnalysis={financialAnalysis}
            selectedYear={selectedCashFlowYear}
            activeView={activeView}
            readOnly={readOnly}
            isCashFlowExpanded={cashFlowExpandedView}
            onToggleCashFlowExpanded={onToggleCashFlowExpanded}
            onChangeFinancialConfig={onChangeFinancialConfig}
            onSelectYear={onSelectCashFlowYear}
            onSelectInterval={onSelectInterval}
            onSelectDay={onSelectDay}
            onImportFile={onImportFile}
            onExportDataset={onExportDataset}
          />
        </div>

        {/* Compact Technical Footer */}
        <footer className="border-t border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] bg-[#f6f5f2] dark:bg-[#111113] px-6 py-1.5 grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] items-center gap-x-4 gap-y-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)] shrink-0">
          <div className="flex flex-wrap items-center gap-3 justify-self-start">
            <button
              type="button"
              onClick={() => onSetDisclaimerOpen(true)}
              className="inline-flex items-center gap-1 text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.68)] hover:text-[#e04400] dark:hover:text-[#ff4d00] transition-colors cursor-pointer group"
            >
              <Info className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="underline underline-offset-2 decoration-[rgba(17,17,19,0.35)] dark:decoration-[rgba(242,239,235,0.35)] group-hover:decoration-[#ff4d00]">
                Disclaimer &amp; Terms
              </span>
            </button>
          </div>
          <span className="col-span-2 sm:col-span-1 order-last sm:order-none text-center justify-self-center">
            Commercial BESS &amp; Solar PV Dispatch Model
          </span>
          <div className="flex items-center justify-self-end">
            <div
              role="group"
              aria-label="Color theme"
              className="inline-flex items-center border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.2)] bg-[rgba(17,17,19,0.04)] dark:bg-[rgba(242,239,235,0.05)]"
            >
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-[#f2efeb] text-[#111113] font-bold'
                    : 'text-[rgba(17,17,19,0.65)] hover:text-[#111113] dark:text-[rgba(242,239,235,0.55)] dark:hover:text-[#f2efeb]'
                }`}
              >
                <Moon className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                <span>Dark</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[#111113] text-[#f6f5f2] font-bold'
                    : 'text-[rgba(17,17,19,0.65)] hover:text-[#111113] dark:text-[rgba(242,239,235,0.55)] dark:hover:text-[#f2efeb]'
                }`}
              >
                <Sun className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                <span>Light</span>
              </button>
            </div>
          </div>
        </footer>

        {/* Engineering Notice & Disclaimer Modal */}
        <DisclaimerModal
          isOpen={disclaimerOpen}
          onClose={() => onSetDisclaimerOpen(false)}
        />

        {/* Model Rules & Governing Equations Popout Modal */}
        <ModelRulesModal
          isOpen={modelRulesOpen}
          onClose={() => onSetModelRulesOpen(false)}
          params={params}
          activeDateLabel={activeDayResult.displayDate}
          intervalData={selectedIntervalData}
          summary={activeOutput.summary}
          financialConfig={financialConfig}
          financialAnalysis={financialAnalysis}
          autoSizeScope={autoSizeScope}
        />

        {children}
      </div>
    </>
  );
}
