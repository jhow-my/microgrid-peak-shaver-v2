import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { MicrogridWorkspace, ThemeMode } from './components/MicrogridWorkspace';
import type { StageView } from './components/TopBar';
import {
  INTERVALS_PER_DAY,
  autoSizeBessSystem,
  runMultiDaySimulation,
  summarizeDatasetSimulation,
} from './simulation/bessEngine';
import { calculateFinancialAnalysis } from './simulation/financialEngine';
import {
  DeliverableSnapshot,
  readEmbeddedDeliverableSnapshot,
} from './simulation/deliverableSnapshot';

function DeliverableApp({ snapshot }: { snapshot: DeliverableSnapshot }) {
  const [theme, setTheme] = useState<ThemeMode>(snapshot.theme === 'dark' ? 'dark' : 'light');
  const [activeView, setActiveView] = useState<StageView>('overview');
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(() =>
    Math.max(0, Math.min(snapshot.days.length - 1, snapshot.selectedDayIndex ?? 0))
  );
  const [selectedInterval, setSelectedInterval] = useState<number>(() =>
    Math.max(0, Math.min(INTERVALS_PER_DAY - 1, snapshot.selectedInterval ?? 38))
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isCashFlowExpanded, setIsCashFlowExpanded] = useState<boolean>(false);
  const [isPowerFlowCollapsed, setIsPowerFlowCollapsed] = useState<boolean>(true);
  const [disclaimerOpen, setDisclaimerOpen] = useState<boolean>(false);
  const [modelRulesOpen, setModelRulesOpen] = useState<boolean>(false);
  const [selectedCashFlowYear, setSelectedCashFlowYear] = useState<number>(() =>
    Math.max(
      0,
      Math.min(
        snapshot.financialConfig.horizonYears,
        snapshot.selectedCashFlowYear ?? snapshot.financialConfig.horizonYears
      )
    )
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [theme]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setSelectedInterval((prev) => (prev + 1) % INTERVALS_PER_DAY);
    }, 420);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const { days, metadata, params, sliderBounds, sliderLocks, autoSizeScope, financialConfig } =
    snapshot;

  const dayResults = useMemo(
    () => runMultiDaySimulation(days, params, metadata.timeConvention),
    [days, params, metadata.timeConvention]
  );

  const safeDayIndex = Math.min(selectedDayIndex, Math.max(0, dayResults.length - 1));

  const autoSizePreview = useMemo(
    () =>
      autoSizeBessSystem({
        days,
        baseParams: params,
        desiredMaxDemandKw: params.targetCapKw,
        peakStartMinutes: params.peakStartMinutes,
        peakEndMinutes: params.peakEndMinutes,
        scope: autoSizeScope,
        activeDayIndex: safeDayIndex,
        offPeakChargeToTransformer: params.offPeakChargeToTransformer,
        timeConvention: metadata.timeConvention,
      }),
    [days, params, autoSizeScope, safeDayIndex, metadata.timeConvention]
  );

  const datasetSummary = useMemo(
    () => summarizeDatasetSimulation(dayResults, params, autoSizeScope, safeDayIndex),
    [dayResults, params, autoSizeScope, safeDayIndex]
  );

  const financialAnalysis = useMemo(
    () =>
      calculateFinancialAnalysis(
        dayResults,
        params,
        autoSizeScope,
        safeDayIndex,
        financialConfig
      ),
    [dayResults, params, autoSizeScope, safeDayIndex, financialConfig]
  );

  const safeCashFlowYear = Math.max(
    0,
    Math.min(financialConfig.horizonYears, selectedCashFlowYear)
  );

  const handleSelectDay = (idx: number) => {
    setIsPlaying(false);
    setSelectedDayIndex(Math.max(0, Math.min(days.length - 1, idx)));
  };

  const handleSelectInterval = (idx: number) => {
    setIsPlaying(false);
    setSelectedInterval(Math.max(0, Math.min(INTERVALS_PER_DAY - 1, idx)));
  };

  const handleJumpToDayInterval = (dayIndex: number, intervalIndex: number) => {
    setIsPlaying(false);
    setSelectedDayIndex(Math.max(0, Math.min(days.length - 1, dayIndex)));
    setSelectedInterval(Math.max(0, Math.min(INTERVALS_PER_DAY - 1, intervalIndex)));
  };

  const handleSelectView = (view: StageView) => {
    setActiveView(view);
    setIsCashFlowExpanded(false);
  };

  return (
    <MicrogridWorkspace
      readOnly
      theme={theme}
      onChangeTheme={setTheme}
      activeView={activeView}
      onSelectView={handleSelectView}
      params={params}
      sliderBounds={sliderBounds}
      sliderLocks={sliderLocks}
      days={days}
      metadata={metadata}
      dayResults={dayResults}
      selectedDayIndex={safeDayIndex}
      selectedInterval={selectedInterval}
      isPlaying={isPlaying}
      autoSizeScope={autoSizeScope}
      autoSizePreview={autoSizePreview}
      datasetSummary={datasetSummary}
      financialConfig={financialConfig}
      financialAnalysis={financialAnalysis}
      selectedCashFlowYear={safeCashFlowYear}
      isCashFlowExpanded={isCashFlowExpanded}
      isPowerFlowCollapsed={isPowerFlowCollapsed}
      disclaimerOpen={disclaimerOpen}
      modelRulesOpen={modelRulesOpen}
      onSelectDay={handleSelectDay}
      onSelectInterval={handleSelectInterval}
      onTogglePlay={() => setIsPlaying((prev) => !prev)}
      onTogglePowerFlowCollapsed={() => setIsPowerFlowCollapsed((prev) => !prev)}
      onToggleCashFlowExpanded={() => setIsCashFlowExpanded((prev) => !prev)}
      onSelectCashFlowYear={setSelectedCashFlowYear}
      onJumpToDayInterval={handleJumpToDayInterval}
      onSetDisclaimerOpen={setDisclaimerOpen}
      onSetModelRulesOpen={setModelRulesOpen}
    />
  );
}

const snapshot = readEmbeddedDeliverableSnapshot();
const rootEl = document.getElementById('root');

if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      {snapshot ? (
        <DeliverableApp snapshot={snapshot} />
      ) : (
        <div className="min-h-screen bg-[#f6f5f2] text-[#111113] flex items-center justify-center p-6 font-mono text-xs">
          No embedded simulation deliverable snapshot found in this document.
        </div>
      )}
    </StrictMode>
  );
}
