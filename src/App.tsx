/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Info, Moon, Sun } from 'lucide-react';
import { TopBar, StageView } from './components/TopBar';
import { KpiStrip } from './components/KpiStrip';
import { ControlDeck } from './components/ControlDeck';
import { SettingsModal } from './components/SettingsModal';
import { RatesModal } from './components/RatesModal';
import { DisclaimerModal } from './components/DisclaimerModal';
import { ReportPreviewModal } from './components/ReportPreviewModal';
import { ProjectTemplateId, TemplatesModal } from './components/TemplatesModal';
import { MicrogridSchematic } from './components/MicrogridSchematic';
import { DispatchCharts } from './components/DispatchCharts';
import { ModelRulesModal } from './components/ModelRulesModal';
import { DispatchLedgerTable } from './components/DispatchLedgerTable';
import { FinancialAnalysisView } from './components/FinancialAnalysisView';
import {
  AutoSizeScope,
  BLANK_DAY,
  BLANK_METADATA,
  BLANK_PARAMS,
  BLANK_SLIDER_BOUNDS,
  ChargingStrategy,
  DEFAULT_BASE_LOAD_48_KW,
  DEFAULT_BENCHMARK_DAY,
  DEFAULT_METADATA,
  DEFAULT_PARAMS,
  DEFAULT_SLIDER_LOCKS,
  DynamicRecalcTrigger,
  INTERVALS_PER_DAY,
  LoadedDayProfile,
  MeterDatasetMetadata,
  PrimaryParamKey,
  SimulationParams,
  SliderBoundsMap,
  SliderLocks,
  autoSizeBessSystem,
  computeSliderBoundsForRestoredParams,
  reconcileDynamicSimulationState,
  runMultiDaySimulation,
  summarizeDatasetSimulation,
} from './simulation/bessEngine';
import {
  CustomTariffRates,
  DEFAULT_CUSTOM_TARIFF,
  DEFAULT_FINANCIAL_CONFIG,
  DEFAULT_GITA_SCHEDULE_PCT,
  FinancialConfig,
  calculateFinancialAnalysis,
} from './simulation/financialEngine';
import {
  DEFAULT_CRITICAL_DAYS_JSON_URL,
  ProjectExportOptions,
  exportDispatchCsvFile,
  exportDispatchJsonFile,
  exportMeterAndDispatchWorkbook,
  findHighestPeakLocation,
  parseExportedDispatchJson,
  parseUtilityMeterFile,
} from './simulation/meterImportExport';

interface DefaultBaselineSnapshot {
  days: LoadedDayProfile[];
  metadata: MeterDatasetMetadata;
  params: SimulationParams;
  bounds: SliderBoundsMap;
  mCeilKw: number;
  selectedDayIndex: number;
  selectedInterval: number;
}

interface DynamicControlState {
  params: SimulationParams;
  bounds: SliderBoundsMap;
  mCeilKw: number;
  locks: SliderLocks;
}

const SECONDARY_SIZING_KEYS: ReadonlySet<keyof SimulationParams> = new Set([
  'chargingStrategy',
  'roundTripEfficiencyPct',
  'socMinPct',
  'socMaxPct',
  'initialSocPct',
  'solarProfileId',
  'solarSpecificYieldKwhPerKwp',
  'loadScalePct',
  'peakStartMinutes',
  'peakEndMinutes',
  'offPeakChargeToTransformer',
]);

type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'microgrid-theme';

function readInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [dynamicState, setDynamicState] = useState<DynamicControlState>(() => {
    const init = reconcileDynamicSimulationState({
      days: [DEFAULT_BENCHMARK_DAY],
      params: DEFAULT_PARAMS,
      locks: DEFAULT_SLIDER_LOCKS,
      scope: 'all_days',
      activeDayIndex: 0,
      timeConvention: DEFAULT_METADATA.timeConvention,
      trigger: 'dataset_or_scope',
    });
    return {
      params: init.params,
      bounds: init.bounds,
      mCeilKw: init.mCeilKw,
      locks: { ...DEFAULT_SLIDER_LOCKS },
    };
  });
  const params = dynamicState.params;
  const sliderBounds = dynamicState.bounds;
  const sliderLocks = dynamicState.locks;

  const [days, setDays] = useState<LoadedDayProfile[]>([DEFAULT_BENCHMARK_DAY]);
  const [metadata, setMetadata] = useState<MeterDatasetMetadata>(DEFAULT_METADATA);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);
  const [selectedInterval, setSelectedInterval] = useState<number>(38); // 19:00
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<StageView>('overview');
  const [importError, setImportError] = useState<string | null>(null);
  const [autoSizeScope, setAutoSizeScope] = useState<AutoSizeScope>('all_days');
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [ratesOpen, setRatesOpen] = useState<boolean>(false);
  const [disclaimerOpen, setDisclaimerOpen] = useState<boolean>(false);
  const [modelRulesOpen, setModelRulesOpen] = useState<boolean>(false);
  const [isCashFlowExpanded, setIsCashFlowExpanded] = useState<boolean>(false);
  const [isPowerFlowCollapsed, setIsPowerFlowCollapsed] = useState<boolean>(true);
  const [reportPreviewOpen, setReportPreviewOpen] = useState<boolean>(false);
  const [templatesOpen, setTemplatesOpen] = useState<boolean>(false);
  const [activeTemplate, setActiveTemplate] = useState<ProjectTemplateId>('case_study_1');
  const [financialConfig, setFinancialConfig] = useState<FinancialConfig>(() => ({
    ...DEFAULT_FINANCIAL_CONFIG,
    gitaSchedulePct: [...DEFAULT_GITA_SCHEDULE_PCT],
    customTariff: { ...DEFAULT_CUSTOM_TARIFF },
  }));
  const [selectedCashFlowYear, setSelectedCashFlowYear] = useState<number>(
    DEFAULT_FINANCIAL_CONFIG.horizonYears
  );

  const userModifiedRef = useRef<boolean>(false);
  const defaultBaselineRef = useRef<DefaultBaselineSnapshot | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [theme]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDefaultCriticalDaysJson() {
      try {
        const res = await fetch(DEFAULT_CRITICAL_DAYS_JSON_URL, {
          signal: controller.signal,
          cache: 'no-cache',
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const rawText = await res.text();
        if (!rawText.trim()) {
          throw new Error('JSON file is empty');
        }

        const parsed = parseExportedDispatchJson(rawText, {
          isImported: false,
          fallbackFileName: '816701093-30min-peak-shaving.json',
        });

        const baseMergedParams: SimulationParams = {
          ...DEFAULT_PARAMS,
          ...(parsed.parameters ?? {}),
          chargingStrategy: DEFAULT_PARAMS.chargingStrategy,
          baseLoadProfileKw: [...DEFAULT_BASE_LOAD_48_KW],
          basePvNormalized: [...DEFAULT_PARAMS.basePvNormalized],
        };
        const { dayIndex, intervalIndex } = findHighestPeakLocation(parsed.days);
        const reconciled = reconcileDynamicSimulationState({
          days: parsed.days,
          params: baseMergedParams,
          locks: DEFAULT_SLIDER_LOCKS,
          scope: 'all_days',
          activeDayIndex: dayIndex,
          timeConvention: parsed.metadata.timeConvention,
          trigger: 'dataset_or_scope',
        });
        defaultBaselineRef.current = {
          days: parsed.days.map((d) => ({ ...d, loadKw: [...d.loadKw] })),
          metadata: parsed.metadata,
          params: reconciled.params,
          bounds: reconciled.bounds,
          mCeilKw: reconciled.mCeilKw,
          selectedDayIndex: dayIndex,
          selectedInterval: intervalIndex,
        };

        if (userModifiedRef.current || controller.signal.aborted) {
          return;
        }

        setDays(parsed.days);
        setMetadata(parsed.metadata);
        setDynamicState({
          params: reconciled.params,
          bounds: reconciled.bounds,
          mCeilKw: reconciled.mCeilKw,
          locks: { ...DEFAULT_SLIDER_LOCKS },
        });
        setSelectedDayIndex(dayIndex);
        setSelectedInterval(intervalIndex);
        setImportError(null);
      } catch (err) {
        if (controller.signal.aborted || userModifiedRef.current) {
          return;
        }
        const detail = err instanceof Error ? err.message : 'Unable to load default JSON.';
        setImportError(
          `Default Critical Days JSON fallback (${detail}). Using built-in Benchmark Day.`
        );
      }
    }

    void loadDefaultCriticalDaysJson();

    return () => {
      controller.abort();
    };
  }, []);

  const dayResults = useMemo(
    () => runMultiDaySimulation(days, params, metadata.timeConvention),
    [days, params, metadata.timeConvention]
  );

  const safeDayIndex = Math.min(selectedDayIndex, Math.max(0, dayResults.length - 1));
  const activeDayResult = dayResults[safeDayIndex];
  const activeOutput = activeDayResult.output;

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

  const handleFinancialConfigChange = (patch: Partial<FinancialConfig>) => {
    userModifiedRef.current = true;
    setActiveTemplate('custom');
    if (patch.horizonYears !== undefined) {
      const nextHorizon = patch.horizonYears;
      setSelectedCashFlowYear((cur) =>
        cur === financialConfig.horizonYears || cur > nextHorizon ? nextHorizon : cur
      );
    }
    setFinancialConfig((prev) => ({ ...prev, ...patch }));
  };

  const safeCashFlowYear = Math.max(
    0,
    Math.min(financialConfig.horizonYears, selectedCashFlowYear)
  );

  const handleCustomTariffChange = (patch: Partial<CustomTariffRates>) => {
    userModifiedRef.current = true;
    setActiveTemplate('custom');
    setFinancialConfig((prev) => ({
      ...prev,
      customTariff: { ...prev.customTariff, ...patch },
    }));
  };

  const handleSelectView = (view: StageView) => {
    setActiveView(view);
    setIsCashFlowExpanded(false);
  };

  const cashFlowExpandedView = activeView === 'financial' && isCashFlowExpanded;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setSelectedInterval((prev) => (prev + 1) % INTERVALS_PER_DAY);
    }, 420);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const handlePrimaryParamChange = (key: PrimaryParamKey, val: number) => {
    userModifiedRef.current = true;
    setActiveTemplate('custom');
    setDynamicState((prev) => {
      if (prev.locks[key]) return prev;
      const nextBase: SimulationParams = { ...prev.params, [key]: val };
      const reconciled = reconcileDynamicSimulationState({
        days,
        params: nextBase,
        locks: prev.locks,
        previousBounds: prev.bounds,
        previousMCeilKw: prev.mCeilKw,
        scope: autoSizeScope,
        activeDayIndex: safeDayIndex,
        timeConvention: metadata.timeConvention,
        trigger: key,
      });
      return {
        params: reconciled.params,
        bounds: reconciled.bounds,
        mCeilKw: reconciled.mCeilKw,
        locks: prev.locks,
      };
    });
  };

  const handleToggleLock = (key: PrimaryParamKey) => {
    userModifiedRef.current = true;
    setActiveTemplate('custom');
    setDynamicState((prev) => {
      const nextLocked = !prev.locks[key];
      const nextLocks: SliderLocks = { ...prev.locks, [key]: nextLocked };
      if (nextLocked) {
        return { ...prev, locks: nextLocks };
      }
      const trigger: DynamicRecalcTrigger = `unlock_${key}`;
      const reconciled = reconcileDynamicSimulationState({
        days,
        params: prev.params,
        locks: nextLocks,
        previousBounds: prev.bounds,
        previousMCeilKw: prev.mCeilKw,
        scope: autoSizeScope,
        activeDayIndex: safeDayIndex,
        timeConvention: metadata.timeConvention,
        trigger,
      });
      return {
        params: reconciled.params,
        bounds: reconciled.bounds,
        mCeilKw: reconciled.mCeilKw,
        locks: nextLocks,
      };
    });
  };

  const handleStrategyChange = (strategy: ChargingStrategy) => {
    userModifiedRef.current = true;
    setActiveTemplate('custom');
    setDynamicState((prev) => {
      const nextBase: SimulationParams = { ...prev.params, chargingStrategy: strategy };
      const reconciled = reconcileDynamicSimulationState({
        days,
        params: nextBase,
        locks: prev.locks,
        previousBounds: prev.bounds,
        previousMCeilKw: prev.mCeilKw,
        scope: autoSizeScope,
        activeDayIndex: safeDayIndex,
        timeConvention: metadata.timeConvention,
        trigger: 'mode_or_secondary',
      });
      return {
        params: reconciled.params,
        bounds: reconciled.bounds,
        mCeilKw: reconciled.mCeilKw,
        locks: prev.locks,
      };
    });
  };

  const handleParamChange = (patch: Partial<SimulationParams>) => {
    userModifiedRef.current = true;
    setActiveTemplate('custom');
    setDynamicState((prev) => {
      const nextBase: SimulationParams = { ...prev.params, ...patch };
      const keys = Object.keys(patch) as Array<keyof SimulationParams>;
      const affectsLoadScale = keys.includes('loadScalePct');
      const affectsSizing = keys.some((k) => SECONDARY_SIZING_KEYS.has(k));

      if (!affectsSizing) {
        return { ...prev, params: nextBase };
      }

      const reconciled = reconcileDynamicSimulationState({
        days,
        params: nextBase,
        locks: prev.locks,
        previousBounds: prev.bounds,
        previousMCeilKw: prev.mCeilKw,
        scope: autoSizeScope,
        activeDayIndex: safeDayIndex,
        timeConvention: metadata.timeConvention,
        trigger: affectsLoadScale ? 'dataset_or_scope' : 'mode_or_secondary',
      });
      return {
        params: reconciled.params,
        bounds: reconciled.bounds,
        mCeilKw: reconciled.mCeilKw,
        locks: prev.locks,
      };
    });
  };

  const handleJumpToDayInterval = (dayIndex: number, intervalIndex: number) => {
    setIsPlaying(false);
    const nextIdx = Math.max(0, Math.min(days.length - 1, dayIndex));
    setSelectedDayIndex(nextIdx);
    setSelectedInterval(Math.max(0, Math.min(INTERVALS_PER_DAY - 1, intervalIndex)));
    if (autoSizeScope === 'active_day' && nextIdx !== safeDayIndex) {
      setDynamicState((prev) => {
        const reconciled = reconcileDynamicSimulationState({
          days,
          params: prev.params,
          locks: prev.locks,
          previousBounds: prev.bounds,
          previousMCeilKw: prev.mCeilKw,
          scope: 'active_day',
          activeDayIndex: nextIdx,
          timeConvention: metadata.timeConvention,
          trigger: 'dataset_or_scope',
        });
        return {
          params: reconciled.params,
          bounds: reconciled.bounds,
          mCeilKw: reconciled.mCeilKw,
          locks: prev.locks,
        };
      });
    }
  };

  const applyCaseStudy1Baseline = (baseline: DefaultBaselineSnapshot) => {
    setDynamicState({
      params: {
        ...baseline.params,
        baseLoadProfileKw: [...baseline.params.baseLoadProfileKw],
        basePvNormalized: [...baseline.params.basePvNormalized],
      },
      bounds: {
        targetCapKw: { ...baseline.bounds.targetCapKw },
        transformerLimitKw: { ...baseline.bounds.transformerLimitKw },
        solarPeakKw: { ...baseline.bounds.solarPeakKw },
        bessCapacityKwh: { ...baseline.bounds.bessCapacityKwh },
        bessPowerKw: { ...baseline.bounds.bessPowerKw },
      },
      mCeilKw: baseline.mCeilKw,
      locks: { ...DEFAULT_SLIDER_LOCKS },
    });
    setFinancialConfig({
      ...DEFAULT_FINANCIAL_CONFIG,
      gitaSchedulePct: [...DEFAULT_GITA_SCHEDULE_PCT],
      customTariff: { ...DEFAULT_CUSTOM_TARIFF },
    });
    setSelectedCashFlowYear(DEFAULT_FINANCIAL_CONFIG.horizonYears);
    setAutoSizeScope('all_days');
    setDays(
      baseline.days.map((d) => ({
        ...d,
        loadKw: [...d.loadKw],
        kwExport: [...d.kwExport],
        kvarExport: [...d.kvarExport],
        kvarImport: [...d.kvarImport],
      }))
    );
    setMetadata({ ...baseline.metadata });
    setSelectedDayIndex(baseline.selectedDayIndex);
    setSelectedInterval(baseline.selectedInterval);
    setActiveTemplate('case_study_1');
    setImportError(null);
  };

  const handleSelectTemplate = async (templateId: 'blank' | 'case_study_1') => {
    userModifiedRef.current = true;
    setIsPlaying(false);
    setImportError(null);

    if (templateId === 'blank') {
      setDynamicState({
        params: {
          ...BLANK_PARAMS,
          baseLoadProfileKw: [...BLANK_PARAMS.baseLoadProfileKw],
          basePvNormalized: [...BLANK_PARAMS.basePvNormalized],
        },
        bounds: {
          targetCapKw: { ...BLANK_SLIDER_BOUNDS.targetCapKw },
          transformerLimitKw: { ...BLANK_SLIDER_BOUNDS.transformerLimitKw },
          solarPeakKw: { ...BLANK_SLIDER_BOUNDS.solarPeakKw },
          bessCapacityKwh: { ...BLANK_SLIDER_BOUNDS.bessCapacityKwh },
          bessPowerKw: { ...BLANK_SLIDER_BOUNDS.bessPowerKw },
        },
        mCeilKw: 0,
        locks: { ...DEFAULT_SLIDER_LOCKS },
      });
      setFinancialConfig({
        ...DEFAULT_FINANCIAL_CONFIG,
        gitaSchedulePct: [...DEFAULT_GITA_SCHEDULE_PCT],
        customTariff: { ...DEFAULT_CUSTOM_TARIFF },
      });
      setSelectedCashFlowYear(DEFAULT_FINANCIAL_CONFIG.horizonYears);
      setAutoSizeScope('all_days');
      setDays([
        {
          ...BLANK_DAY,
          loadKw: [...BLANK_DAY.loadKw],
          kwExport: [...BLANK_DAY.kwExport],
          kvarExport: [...BLANK_DAY.kvarExport],
          kvarImport: [...BLANK_DAY.kvarImport],
        },
      ]);
      setMetadata({ ...BLANK_METADATA });
      setSelectedDayIndex(0);
      setSelectedInterval(0);
      setActiveTemplate('blank');
      return;
    }

    const baseline = defaultBaselineRef.current;
    if (baseline) {
      applyCaseStudy1Baseline(baseline);
      return;
    }

    try {
      const res = await fetch(DEFAULT_CRITICAL_DAYS_JSON_URL, { cache: 'no-cache' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const rawText = await res.text();
      const parsed = parseExportedDispatchJson(rawText, {
        isImported: false,
        fallbackFileName: '816701093-30min-peak-shaving.json',
      });
      const baseMergedParams: SimulationParams = {
        ...DEFAULT_PARAMS,
        ...(parsed.parameters ?? {}),
        chargingStrategy: DEFAULT_PARAMS.chargingStrategy,
        baseLoadProfileKw: [...DEFAULT_BASE_LOAD_48_KW],
        basePvNormalized: [...DEFAULT_PARAMS.basePvNormalized],
      };
      const { dayIndex, intervalIndex } = findHighestPeakLocation(parsed.days);
      const reconciled = reconcileDynamicSimulationState({
        days: parsed.days,
        params: baseMergedParams,
        locks: DEFAULT_SLIDER_LOCKS,
        scope: 'all_days',
        activeDayIndex: dayIndex,
        timeConvention: parsed.metadata.timeConvention,
        trigger: 'dataset_or_scope',
      });
      const loadedBaseline: DefaultBaselineSnapshot = {
        days: parsed.days.map((d) => ({
          ...d,
          loadKw: [...d.loadKw],
          kwExport: [...d.kwExport],
          kvarExport: [...d.kvarExport],
          kvarImport: [...d.kvarImport],
        })),
        metadata: parsed.metadata,
        params: reconciled.params,
        bounds: reconciled.bounds,
        mCeilKw: reconciled.mCeilKw,
        selectedDayIndex: dayIndex,
        selectedInterval: intervalIndex,
      };
      defaultBaselineRef.current = loadedBaseline;
      applyCaseStudy1Baseline(loadedBaseline);
    } catch {
      const baseResetParams: SimulationParams = {
        ...DEFAULT_PARAMS,
        baseLoadProfileKw: [...DEFAULT_BASE_LOAD_48_KW],
        basePvNormalized: [...DEFAULT_PARAMS.basePvNormalized],
      };
      const reconciled = reconcileDynamicSimulationState({
        days: [DEFAULT_BENCHMARK_DAY],
        params: baseResetParams,
        locks: DEFAULT_SLIDER_LOCKS,
        scope: 'all_days',
        activeDayIndex: 0,
        timeConvention: DEFAULT_METADATA.timeConvention,
        trigger: 'dataset_or_scope',
      });
      applyCaseStudy1Baseline({
        days: [DEFAULT_BENCHMARK_DAY],
        metadata: DEFAULT_METADATA,
        params: reconciled.params,
        bounds: reconciled.bounds,
        mCeilKw: reconciled.mCeilKw,
        selectedDayIndex: 0,
        selectedInterval: 38,
      });
    }
  };

  const handleResetSecondarySettings = () => {
    handleParamChange({
      roundTripEfficiencyPct: DEFAULT_PARAMS.roundTripEfficiencyPct,
      socMinPct: DEFAULT_PARAMS.socMinPct,
      socMaxPct: DEFAULT_PARAMS.socMaxPct,
      initialSocPct: DEFAULT_PARAMS.initialSocPct,
      solarProfileId: DEFAULT_PARAMS.solarProfileId,
      solarSpecificYieldKwhPerKwp: DEFAULT_PARAMS.solarSpecificYieldKwhPerKwp,
      loadScalePct: DEFAULT_PARAMS.loadScalePct,
      peakStartMinutes: DEFAULT_PARAMS.peakStartMinutes,
      peakEndMinutes: DEFAULT_PARAMS.peakEndMinutes,
      offPeakChargeToTransformer: DEFAULT_PARAMS.offPeakChargeToTransformer,
    });
  };

  const handleImportFile = async (file: File) => {
    userModifiedRef.current = true;
    setImportError(null);
    setIsPlaying(false);
    try {
      const parsed = await parseUtilityMeterFile(file);
      setDays(parsed.days);
      setMetadata(parsed.metadata);
      setActiveTemplate('custom');

      if (parsed.financialConfig) {
        setFinancialConfig((prev) => {
          const nextConfig: FinancialConfig = {
            ...DEFAULT_FINANCIAL_CONFIG,
            ...parsed.financialConfig,
            gitaSchedulePct: parsed.financialConfig?.gitaSchedulePct
              ? [...parsed.financialConfig.gitaSchedulePct]
              : [...DEFAULT_GITA_SCHEDULE_PCT],
            customTariff: {
              ...DEFAULT_CUSTOM_TARIFF,
              ...(parsed.financialConfig?.customTariff ?? {}),
            },
          };
          setSelectedCashFlowYear((cur) =>
            cur === prev.horizonYears || cur > nextConfig.horizonYears
              ? nextConfig.horizonYears
              : cur
          );
          return nextConfig;
        });
      }

      const nextScope: AutoSizeScope = parsed.autoSizeScope ?? autoSizeScope;
      if (parsed.autoSizeScope) {
        setAutoSizeScope(parsed.autoSizeScope);
      }

      const highestPeak = findHighestPeakLocation(parsed.days);
      const targetDayIndex =
        parsed.hasFullProjectState && parsed.selectedDayIndex !== undefined
          ? Math.max(0, Math.min(parsed.days.length - 1, parsed.selectedDayIndex))
          : highestPeak.dayIndex;

      let targetInterval = highestPeak.intervalIndex;
      if (targetDayIndex !== highestPeak.dayIndex) {
        const dayLoad = parsed.days[targetDayIndex]?.loadKw ?? [];
        let maxKw = -Infinity;
        targetInterval = 0;
        for (let i = 0; i < dayLoad.length; i++) {
          if ((dayLoad[i] ?? 0) > maxKw) {
            maxKw = dayLoad[i] ?? 0;
            targetInterval = i;
          }
        }
      }

      setSelectedDayIndex(targetDayIndex);
      setSelectedInterval(targetInterval);

      if (parsed.hasFullProjectState) {
        const restoredParams: SimulationParams = {
          ...DEFAULT_PARAMS,
          ...(parsed.parameters ?? {}),
          baseLoadProfileKw: [...DEFAULT_BASE_LOAD_48_KW],
          basePvNormalized: [...DEFAULT_PARAMS.basePvNormalized],
        };
        const restoredLocks: SliderLocks = {
          ...DEFAULT_SLIDER_LOCKS,
          ...(parsed.sliderLocks ?? {}),
        };
        const { bounds, mCeilKw } = computeSliderBoundsForRestoredParams({
          days: parsed.days,
          params: restoredParams,
          scope: nextScope,
          activeDayIndex: targetDayIndex,
          timeConvention: parsed.metadata.timeConvention,
        });
        setDynamicState({
          params: restoredParams,
          bounds,
          mCeilKw,
          locks: restoredLocks,
        });
      } else {
        setDynamicState((prev) => {
          const baseParams: SimulationParams = parsed.parameters
            ? {
                ...prev.params,
                ...parsed.parameters,
                baseLoadProfileKw: [...DEFAULT_BASE_LOAD_48_KW],
                basePvNormalized: [...DEFAULT_PARAMS.basePvNormalized],
              }
            : prev.params;
          if (prev.locks.targetCapKw) baseParams.targetCapKw = prev.params.targetCapKw;
          if (prev.locks.transformerLimitKw) {
            baseParams.transformerLimitKw = prev.params.transformerLimitKw;
          }
          if (prev.locks.solarPeakKw) baseParams.solarPeakKw = prev.params.solarPeakKw;
          if (prev.locks.bessCapacityKwh) baseParams.bessCapacityKwh = prev.params.bessCapacityKwh;
          if (prev.locks.bessPowerKw) baseParams.bessPowerKw = prev.params.bessPowerKw;

          const reconciled = reconcileDynamicSimulationState({
            days: parsed.days,
            params: baseParams,
            locks: prev.locks,
            previousBounds: prev.bounds,
            previousMCeilKw: prev.mCeilKw,
            scope: nextScope,
            activeDayIndex: targetDayIndex,
            timeConvention: parsed.metadata.timeConvention,
            trigger: 'dataset_or_scope',
          });
          return {
            params: reconciled.params,
            bounds: reconciled.bounds,
            mCeilKw: reconciled.mCeilKw,
            locks: prev.locks,
          };
        });
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Unable to parse utility meter file.'
      );
    }
  };

  const handleExportDataset = (format: 'xlsx' | 'csv' | 'json') => {
    const exportOptions: ProjectExportOptions = {
      financialConfig,
      sliderLocks,
      autoSizeScope,
      selectedDayIndex: safeDayIndex,
    };
    if (format === 'xlsx') {
      exportMeterAndDispatchWorkbook(days, dayResults, metadata, params, exportOptions);
    } else if (format === 'csv') {
      exportDispatchCsvFile(days, dayResults, metadata, params, exportOptions);
    } else {
      exportDispatchJsonFile(days, dayResults, metadata, params, exportOptions);
    }
  };

  const selectedIntervalData =
    activeOutput.intervals[selectedInterval] ?? activeOutput.intervals[0];

  const handleSelectDay = (idx: number) => {
    setIsPlaying(false);
    const nextIdx = Math.max(0, Math.min(days.length - 1, idx));
    setSelectedDayIndex(nextIdx);
    if (autoSizeScope === 'active_day' && nextIdx !== safeDayIndex) {
      setDynamicState((prev) => {
        const reconciled = reconcileDynamicSimulationState({
          days,
          params: prev.params,
          locks: prev.locks,
          previousBounds: prev.bounds,
          previousMCeilKw: prev.mCeilKw,
          scope: 'active_day',
          activeDayIndex: nextIdx,
          timeConvention: metadata.timeConvention,
          trigger: 'dataset_or_scope',
        });
        return {
          params: reconciled.params,
          bounds: reconciled.bounds,
          mCeilKw: reconciled.mCeilKw,
          locks: prev.locks,
        };
      });
    }
  };

  return (
    <>
    <div
      id="overview"
      className={`${
        reportPreviewOpen ? 'print:hidden ' : ''
      }min-h-screen lg:h-screen lg:overflow-hidden bg-[#f6f5f2] dark:bg-[#111113] text-[#111113] dark:text-[#f2efeb] flex flex-col max-w-[1600px] mx-auto border-x border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]`}
    >
      <TopBar
        activeView={activeView}
        onSelectView={handleSelectView}
        onOpenTemplates={() => setTemplatesOpen(true)}
        onPreviewReport={() => {
          setIsPlaying(false);
          setReportPreviewOpen(true);
        }}
        onOpenModelRules={() => setModelRulesOpen(true)}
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
          financialConfig={financialConfig}
          financialAnalysis={financialAnalysis}
          onChangeFinancialConfig={handleFinancialConfigChange}
          onChangeCustomTariff={handleCustomTariffChange}
          onApplyTnbPeakWindow={() =>
            handleParamChange({ peakStartMinutes: 840, peakEndMinutes: 1320 })
          }
          onChangeScope={(scope) => {
            userModifiedRef.current = true;
            setActiveTemplate('custom');
            setAutoSizeScope(scope);
            setDynamicState((prev) => {
              const reconciled = reconcileDynamicSimulationState({
                days,
                params: prev.params,
                locks: prev.locks,
                previousBounds: prev.bounds,
                previousMCeilKw: prev.mCeilKw,
                scope,
                activeDayIndex: safeDayIndex,
                timeConvention: metadata.timeConvention,
                trigger: 'dataset_or_scope',
              });
              return {
                params: reconciled.params,
                bounds: reconciled.bounds,
                mCeilKw: reconciled.mCeilKw,
                locks: prev.locks,
              };
            });
          }}
          onJumpToDayInterval={handleJumpToDayInterval}
          onChangePrimaryParam={handlePrimaryParamChange}
          onToggleLock={handleToggleLock}
          onChangeStrategy={handleStrategyChange}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenRates={() => setRatesOpen(true)}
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
                onSelectDay={handleSelectDay}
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
                  onSelectInterval={(idx) => {
                    setIsPlaying(false);
                    setSelectedInterval(idx);
                  }}
                  onTogglePlay={() => setIsPlaying((p) => !p)}
                  onToggleCollapse={() => setIsPowerFlowCollapsed((prev) => !prev)}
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
                onSelectInterval={(idx) => {
                  setIsPlaying(false);
                  setSelectedInterval(idx);
                }}
              />
            )}

            {activeView === 'financial' && (
              <FinancialAnalysisView
                params={params}
                config={financialConfig}
                analysis={financialAnalysis}
                autoSizeScope={autoSizeScope}
                activeDateLabel={activeDayResult.displayDate}
                selectedYear={safeCashFlowYear}
                onSelectYear={setSelectedCashFlowYear}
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
          selectedYear={safeCashFlowYear}
          activeView={activeView}
          isCashFlowExpanded={cashFlowExpandedView}
          onToggleCashFlowExpanded={() => setIsCashFlowExpanded((prev) => !prev)}
          onChangeFinancialConfig={handleFinancialConfigChange}
          onSelectYear={setSelectedCashFlowYear}
          onSelectInterval={(idx) => {
            setIsPlaying(false);
            setSelectedInterval(idx);
          }}
          onSelectDay={handleSelectDay}
          onImportFile={handleImportFile}
          onExportDataset={handleExportDataset}
        />
      </div>

      {/* Compact Technical Footer */}
      <footer className="border-t border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] bg-[#f6f5f2] dark:bg-[#111113] px-6 py-1.5 grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] items-center gap-x-4 gap-y-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)] shrink-0">
        <div className="flex flex-wrap items-center gap-3 justify-self-start">
          <button
            type="button"
            onClick={() => setDisclaimerOpen(true)}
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
              onClick={() => setTheme('dark')}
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
              onClick={() => setTheme('light')}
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

      {/* Secondary Parameters Settings Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        params={params}
        onChange={handleParamChange}
        onReset={handleResetSecondarySettings}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Financial Unit Cost Rates & CAPEX Auto-Scale Modal */}
      <RatesModal
        isOpen={ratesOpen}
        params={params}
        financialConfig={financialConfig}
        onChangeFinancialConfig={handleFinancialConfigChange}
        onClose={() => setRatesOpen(false)}
      />

      {/* Project Templates & Full State Import/Export Modal */}
      <TemplatesModal
        isOpen={templatesOpen}
        activeTemplate={activeTemplate}
        importError={importError}
        onSelectTemplate={handleSelectTemplate}
        onImportFile={handleImportFile}
        onExportDataset={handleExportDataset}
        onClose={() => setTemplatesOpen(false)}
      />

      {/* Engineering Notice & Disclaimer Modal */}
      <DisclaimerModal
        isOpen={disclaimerOpen}
        onClose={() => setDisclaimerOpen(false)}
      />

      {/* Model Rules & Governing Equations Popout Modal */}
      <ModelRulesModal
        isOpen={modelRulesOpen}
        onClose={() => setModelRulesOpen(false)}
        params={params}
        activeDateLabel={activeDayResult.displayDate}
        intervalData={selectedIntervalData}
        summary={activeOutput.summary}
        financialConfig={financialConfig}
        financialAnalysis={financialAnalysis}
        autoSizeScope={autoSizeScope}
      />
    </div>

      {/* A4 Report Print Preview Modal */}
      <ReportPreviewModal
        isOpen={reportPreviewOpen}
        onClose={() => setReportPreviewOpen(false)}
        params={params}
        metadata={metadata}
        days={days}
        dayResults={dayResults}
        selectedDayIndex={safeDayIndex}
        selectedInterval={selectedInterval}
        autoSizeScope={autoSizeScope}
        autoSizePreview={autoSizePreview}
        datasetSummary={datasetSummary}
        financialConfig={financialConfig}
        financialAnalysis={financialAnalysis}
        onSelectDay={handleSelectDay}
      />
    </>
  );
}
