import { ChevronDown, Lock, Settings, SlidersHorizontal, Unlock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StageView } from './TopBar';
import {
  AutoSizeResult,
  AutoSizeScope,
  ChargingStrategy,
  DatasetSimulationSummary,
  PrimaryParamKey,
  SimulationParams,
  SliderBoundsMap,
  SliderLocks,
  TimeConvention,
  formatIntervalLabel,
} from '../simulation/bessEngine';
import {
  CapexPresetId,
  CustomTariffRates,
  DEFAULT_FINANCIAL_CONFIG,
  FinancialAnalysisResult,
  FinancialConfig,
  SavingsBasis,
  TNB_TARIFF_SCHEDULES,
  TariffChargeUnit,
  TnbTariffId,
  computePresetCapexRm,
  formatRm,
} from '../simulation/financialEngine';

interface ControlDeckProps {
  params: SimulationParams;
  sliderBounds: SliderBoundsMap;
  sliderLocks: SliderLocks;
  daysCount: number;
  activeDateLabel: string;
  timeConvention: TimeConvention;
  autoSizeScope: AutoSizeScope;
  autoSizePreview: AutoSizeResult;
  datasetSummary: DatasetSimulationSummary;
  activeView: StageView;
  readOnly?: boolean;
  financialConfig: FinancialConfig;
  financialAnalysis: FinancialAnalysisResult;
  onChangeFinancialConfig: (patch: Partial<FinancialConfig>) => void;
  onChangeCustomTariff: (patch: Partial<CustomTariffRates>) => void;
  onApplyTnbPeakWindow: () => void;
  onChangeScope: (scope: AutoSizeScope) => void;
  onJumpToDayInterval: (dayIndex: number, intervalIndex: number) => void;
  onChangePrimaryParam: (key: PrimaryParamKey, val: number) => void;
  onToggleLock: (key: PrimaryParamKey) => void;
  onChangeStrategy: (strategy: ChargingStrategy) => void;
  onOpenSettings: () => void;
  onOpenRates: () => void;
}

interface SliderParamRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  baseSliderMax: number;
  inputMin?: number;
  inputMax: number;
  step: number;
  unit: string;
  isLocked: boolean;
  readOnly?: boolean;
  onToggleLock: () => void;
  onChange: (val: number) => void;
}

function SliderParamRow({
  id,
  label,
  value,
  min,
  baseSliderMax,
  inputMin,
  inputMax,
  step,
  unit,
  isLocked,
  readOnly = false,
  onToggleLock,
  onChange,
}: SliderParamRowProps) {
  const [draft, setDraft] = useState<string>(() => value.toFixed(0));
  const [isFocused, setIsFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(value.toFixed(0));
    }
  }, [value, isFocused]);

  const effectiveInputMin = inputMin ?? min;
  const clampValue = (n: number) => Math.min(inputMax, Math.max(effectiveInputMin, n));

  const effectiveSliderMin = Math.min(min, value);
  const effectiveSliderMax =
    value > baseSliderMax
      ? Math.min(inputMax, Math.ceil(value / 500) * 500)
      : baseSliderMax;

  const isInputDisabled = readOnly || isLocked;

  const handleInputChange = (raw: string) => {
    if (isInputDisabled) return;
    setDraft(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      if (parsed >= effectiveInputMin && parsed <= inputMax) {
        onChange(parsed);
      }
    }
  };

  const commitDraft = () => {
    if (isInputDisabled) {
      setDraft(value.toFixed(0));
      return;
    }
    const parsed = parseFloat(draft);
    if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
      setDraft(value.toFixed(0));
      return;
    }
    const clamped = clampValue(parsed);
    onChange(clamped);
    setDraft(clamped.toFixed(0));
  };

  const sliderValue = Math.min(effectiveSliderMax, Math.max(effectiveSliderMin, value));
  const sliderDisabled = isInputDisabled || effectiveSliderMax <= effectiveSliderMin;

  return (
    <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)]">
      {/* Top Line: Label (left) + Editable Numeric Input + Lock/Unlock Button (right) */}
      <div
        className={`grid items-center gap-x-1.5 ${
          readOnly ? 'grid-cols-[minmax(0,1fr)_86px]' : 'grid-cols-[minmax(0,1fr)_86px_26px]'
        }`}
      >
        <label
          htmlFor={id}
          title={label}
          className="font-mono text-[10.5px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
        >
          {label}
        </label>

        <div
          className={`flex items-center justify-end gap-1 px-1.5 py-1 border transition-colors ${
            isInputDisabled
              ? 'bg-black/[0.03] dark:bg-white/[0.03] border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] opacity-85 cursor-not-allowed'
              : 'bg-white dark:bg-[#111113] border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] focus-within:border-[#ff4d00]'
          }`}
        >
          {readOnly && (
            <Lock
              className="w-2.5 h-2.5 text-[rgba(17,17,19,0.48)] dark:text-[rgba(242,239,235,0.48)] shrink-0"
              aria-hidden="true"
            />
          )}
          <input
            id={id}
            type="number"
            min={effectiveInputMin}
            max={inputMax}
            step={step}
            disabled={isInputDisabled}
            readOnly={isInputDisabled}
            value={draft}
            onFocus={(e) => {
              if (isInputDisabled) return;
              setIsFocused(true);
              e.currentTarget.select();
            }}
            onChange={(e) => handleInputChange(e.target.value)}
            onBlur={() => {
              setIsFocused(false);
              commitDraft();
            }}
            onKeyDown={(e) => {
              if (isInputDisabled) return;
              if (e.key === 'Enter') {
                commitDraft();
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setDraft(value.toFixed(0));
                e.currentTarget.blur();
              }
            }}
            className="tech-num-input w-full min-w-0 bg-transparent text-right font-mono tabular-nums text-[11.5px] font-bold text-[#111113] dark:text-[#f2efeb] focus:outline-none disabled:cursor-not-allowed"
          />
          <span className="font-mono text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)] shrink-0 select-none">
            {unit}
          </span>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={onToggleLock}
            aria-pressed={isLocked}
            aria-label={isLocked ? `Unlock ${label}` : `Lock ${label}`}
            title={
              isLocked
                ? `${label} locked — fixed value & slider position. Click to unlock.`
                : `${label} unlocked — auto-updates dynamically. Click to lock.`
            }
            className={`w-[26px] h-[26px] flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
              isLocked
                ? 'bg-[#ff4d00] border-[#ff4d00] text-[#f2efeb] hover:bg-[#e04400]'
                : 'bg-white dark:bg-[#111113] border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] text-[rgba(17,17,19,0.52)] dark:text-[rgba(242,239,235,0.5)] hover:border-[#ff4d00] hover:text-[#ff4d00]'
            }`}
          >
            {isLocked ? (
              <Lock className="w-3 h-3" aria-hidden="true" />
            ) : (
              <Unlock className="w-3 h-3" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Horizontal Range Slider + Min/Max Track Labels */}
      <div className="mt-1.5 space-y-1">
        <input
          type="range"
          min={effectiveSliderMin}
          max={effectiveSliderMax}
          step={step}
          disabled={sliderDisabled}
          value={sliderValue}
          aria-label={`${label} slider`}
          onChange={(e) => {
            if (isInputDisabled) return;
            const next = parseFloat(e.target.value);
            if (!Number.isNaN(next) && Number.isFinite(next)) {
              onChange(next);
            }
          }}
          className={`sim-slider block w-full ${
            isInputDisabled ? 'opacity-55 pointer-events-none' : ''
          }`}
        />
        <div className="flex items-center justify-between font-mono tabular-nums text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.54)]">
          <span>
            {effectiveSliderMin.toLocaleString()} {unit}
          </span>
          <span>
            {effectiveSliderMax.toLocaleString()} {unit}
          </span>
        </div>
      </div>
    </div>
  );
}

const CHARGING_MODES: { value: ChargingStrategy; label: string; desc: string }[] = [
  {
    value: 'cap_aware',
    label: 'CAP-AWARE',
    desc: 'Charges across 24h whenever net load stays under active cap & transformer limit.',
  },
  {
    value: 'offpeak_solar',
    label: 'SOLAR+OFF',
    desc: 'Charges during PV hours or overnight off-peak (22:00–06:00).',
  },
  {
    value: 'excess_solar',
    label: 'EXCESS PV',
    desc: 'Charges strictly from surplus PV when PV exceeds load.',
  },
];

const CAPEX_PRESET_OPTIONS: { value: 'bess' | 'hybrid' | 'custom'; label: string }[] = [
  { value: 'bess', label: 'BESS' },
  { value: 'hybrid', label: 'BESS + PV' },
  { value: 'custom', label: 'CUSTOM' },
];

interface CompactNumberInputProps {
  id: string;
  ariaLabel?: string;
  title?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  precision?: number;
  unit?: string;
  prefix?: string;
  disabled?: boolean;
  onChange: (val: number) => void;
}

function CompactNumberInput({
  id,
  ariaLabel,
  title,
  value,
  min,
  max,
  step,
  precision = 0,
  unit,
  prefix,
  disabled = false,
  onChange,
}: CompactNumberInputProps) {
  const [draft, setDraft] = useState<string>(() => value.toFixed(precision));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(value.toFixed(precision));
    }
  }, [value, precision, focused]);

  const commit = () => {
    if (disabled) {
      setDraft(value.toFixed(precision));
      return;
    }
    const parsed = parseFloat(draft);
    if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
      setDraft(value.toFixed(precision));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    onChange(clamped);
    setDraft(clamped.toFixed(precision));
  };

  return (
    <div
      title={title}
      className={`flex items-center gap-1 px-1.5 py-1 border transition-colors ${
        disabled
          ? 'bg-black/[0.03] dark:bg-white/[0.03] border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] opacity-80 cursor-not-allowed'
          : 'bg-white dark:bg-[#0c0c0e] border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] focus-within:border-[#ff4d00]'
      }`}
    >
      {disabled && (
        <Lock
          className="w-2.5 h-2.5 text-[rgba(17,17,19,0.48)] dark:text-[rgba(242,239,235,0.48)] shrink-0"
          aria-hidden="true"
        />
      )}
      {prefix && (
        <span className="font-mono text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.54)] shrink-0 select-none">
          {prefix}
        </span>
      )}
      <input
        id={id}
        aria-label={ariaLabel}
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        readOnly={disabled}
        value={draft}
        onFocus={(e) => {
          if (disabled) return;
          setFocused(true);
          e.currentTarget.select();
        }}
        onChange={(e) => {
          if (disabled) return;
          const raw = e.target.value;
          setDraft(raw);
          const parsed = parseFloat(raw);
          if (!Number.isNaN(parsed) && Number.isFinite(parsed) && parsed >= min && parsed <= max) {
            onChange(parsed);
          }
        }}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Enter') {
            commit();
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraft(value.toFixed(precision));
            e.currentTarget.blur();
          }
        }}
        className={`tech-num-input w-full min-w-0 bg-transparent text-right font-mono tabular-nums text-[11.5px] font-bold focus:outline-none ${
          disabled
            ? 'text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.72)] cursor-not-allowed'
            : 'text-[#111113] dark:text-[#f2efeb]'
        }`}
      />
      {unit && (
        <span className="font-mono text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.54)] shrink-0 select-none">
          {unit}
        </span>
      )}
    </div>
  );
}

function TariffUnitToggle({
  unit,
  onChange,
}: {
  unit: TariffChargeUnit;
  onChange: (unit: TariffChargeUnit) => void;
}) {
  return (
    <div className="inline-flex border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)]">
      <button
        type="button"
        onClick={() => onChange('rm_per_kw')}
        className={`px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
          unit === 'rm_per_kw'
            ? 'bg-[#ff4d00] text-[#f2efeb] font-bold'
            : 'text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]'
        }`}
      >
        RM/kW
      </button>
      <button
        type="button"
        onClick={() => onChange('sen_per_kwh')}
        className={`px-1.5 py-0.5 font-mono text-[10px] border-l border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] cursor-pointer ${
          unit === 'sen_per_kwh'
            ? 'bg-[#ff4d00] text-[#f2efeb] font-bold'
            : 'text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]'
        }`}
      >
        sen/kWh
      </button>
    </div>
  );
}

export function ControlDeck({
  params,
  sliderBounds,
  sliderLocks,
  daysCount,
  activeDateLabel,
  timeConvention,
  autoSizeScope,
  autoSizePreview,
  datasetSummary,
  activeView,
  readOnly = false,
  financialConfig,
  financialAnalysis,
  onChangeFinancialConfig,
  onChangeCustomTariff,
  onApplyTnbPeakWindow,
  onChangeScope,
  onJumpToDayInterval,
  onChangePrimaryParam,
  onToggleLock,
  onChangeStrategy,
  onOpenSettings,
  onOpenRates,
}: ControlDeckProps) {
  const activeMode =
    CHARGING_MODES.find((m) => m.value === params.chargingStrategy) ?? CHARGING_MODES[0];

  const handleSelectCapexPreset = (presetId: CapexPresetId) => {
    if (readOnly) return;
    if (presetId === 'custom') {
      onChangeFinancialConfig({
        capexPreset: 'custom',
        manualCapexRm: financialAnalysis.capexRm,
      });
      return;
    }
    const nextCapex = computePresetCapexRm(presetId, params, financialConfig);
    onChangeFinancialConfig({
      capexPreset: presetId,
      manualCapexRm: nextCapex,
      autoScalePresetCapex: true,
      savingsBasis: presetId === 'bess' ? 'bess_only' : 'pv_bess',
    });
  };

  const handleManualCapexChange = (val: number) => {
    if (readOnly || financialConfig.capexPreset !== 'custom') return;
    onChangeFinancialConfig({
      capexPreset: 'custom',
      manualCapexRm: val,
    });
  };

  const handleSelectTariff = (tariffId: TnbTariffId) => {
    if (readOnly) return;
    onChangeFinancialConfig({ tariffId });
  };

  const selectedCapexDropdownValue: 'bess' | 'hybrid' | 'custom' =
    financialConfig.capexPreset === 'turnkey' ? 'hybrid' : financialConfig.capexPreset;
  const isCapexAutoScaled = selectedCapexDropdownValue !== 'custom';
  const selectedCapexLabel =
    CAPEX_PRESET_OPTIONS.find((opt) => opt.value === selectedCapexDropdownValue)?.label ?? 'CUSTOM';
  const selectedTariffLabel =
    financialConfig.tariffId === 'custom'
      ? 'CUSTOM TARIFF'
      : TNB_TARIFF_SCHEDULES.find((s) => s.id === financialConfig.tariffId)?.shortLabel.toUpperCase() ??
        financialConfig.tariffId.toUpperCase();

  return (
    <aside
      aria-label="Simulation and financial configuration"
      className="bg-black/[0.02] dark:bg-white/[0.02] border-b lg:border-b-0 lg:border-r border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] lg:h-full lg:overflow-y-auto tech-scroll flex flex-col px-3.5 py-2.5"
    >
      {/* SECTION 1: CONFIGURATION (System Overview only) */}
      {activeView === 'overview' && (
        <section aria-label="System configuration">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.09em] text-[#111113] dark:text-[#f2efeb]">
              CONFIGURATION
            </h2>
            {!readOnly && (
              <button
                type="button"
                onClick={onOpenSettings}
                title="Open secondary simulation parameters"
                className="w-[84px] inline-flex items-center justify-center gap-1 px-2 py-1 bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.1)] hover:bg-[#ff4d00] text-[#111113] dark:text-[#f2efeb] hover:text-[#f2efeb] font-mono text-[10px] font-bold uppercase tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>SETTING</span>
              </button>
            )}
          </div>

          <div>

      {/* Row 2: Scope toggle buttons — ALL DAYS (ND) and DAY: activeDateLabel */}
      <div className="grid grid-cols-2 gap-1 mb-2.5">
        <button
          type="button"
          disabled={readOnly}
          onClick={() => {
            if (!readOnly) onChangeScope('all_days');
          }}
          className={`py-1.5 px-1.5 font-mono text-[10px] uppercase tracking-[0.03em] transition-colors truncate ${
            readOnly ? 'cursor-default' : 'cursor-pointer'
          } ${
            autoSizeScope === 'all_days'
              ? 'bg-[rgba(17,17,19,0.12)] dark:bg-[rgba(242,239,235,0.18)] text-[#111113] dark:text-[#f2efeb] font-bold border border-[rgba(17,17,19,0.3)] dark:border-[rgba(242,239,235,0.3)]'
              : `bg-white dark:bg-[#111113] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)] border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] ${
                  readOnly ? 'opacity-50' : 'hover:text-[#111113] dark:hover:text-[#f2efeb]'
                }`
          }`}
        >
          ALL DAYS ({daysCount}D)
        </button>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => {
            if (!readOnly) onChangeScope('active_day');
          }}
          className={`py-1.5 px-1.5 font-mono text-[10px] uppercase tracking-[0.03em] transition-colors truncate ${
            readOnly ? 'cursor-default' : 'cursor-pointer'
          } ${
            autoSizeScope === 'active_day'
              ? 'bg-[rgba(17,17,19,0.12)] dark:bg-[rgba(242,239,235,0.18)] text-[#111113] dark:text-[#f2efeb] font-bold border border-[rgba(17,17,19,0.3)] dark:border-[rgba(242,239,235,0.3)]'
              : `bg-white dark:bg-[#111113] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)] border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] ${
                  readOnly ? 'opacity-50' : 'hover:text-[#111113] dark:hover:text-[#f2efeb]'
                }`
          }`}
        >
          DAY: {activeDateLabel}
        </button>
      </div>

      {/* Row 3: Dispatch Mode */}
      <div className="pb-2.5 mb-2.5 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
        <div className="grid grid-cols-[minmax(0,1fr)_108px] items-center gap-x-2">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)]">
            Dispatch Mode
          </span>
          {readOnly ? (
            <div className="flex items-center justify-between gap-1 px-2 py-1 bg-black/[0.03] dark:bg-white/[0.03] border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] font-mono text-[10.5px] font-bold uppercase tracking-[0.03em] text-[rgba(17,17,19,0.78)] dark:text-[rgba(242,239,235,0.78)]">
              <Lock
                className="w-2.5 h-2.5 text-[rgba(17,17,19,0.48)] dark:text-[rgba(242,239,235,0.48)] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{activeMode.label}</span>
            </div>
          ) : (
            <div className="relative w-full">
              <select
                aria-label="Dispatch Mode"
                value={activeMode.value}
                onChange={(e) => onChangeStrategy(e.target.value as ChargingStrategy)}
                title="Select dispatch charging mode"
                className="w-full appearance-none pl-2 pr-6 py-1 bg-white dark:bg-[#0c0c0e] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] focus:border-[#ff4d00] focus:outline-none font-mono text-[10.5px] font-bold uppercase tracking-[0.03em] text-[#111113] dark:text-[#f2efeb] cursor-pointer transition-colors"
              >
                {CHARGING_MODES.map((mode) => (
                  <option
                    key={mode.value}
                    value={mode.value}
                    className="bg-white text-[#111113] dark:bg-[#111113] dark:text-[#f2efeb]"
                  >
                    {mode.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3 h-3 shrink-0 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.65)]"
                aria-hidden="true"
              />
            </div>
          )}
        </div>
        <p className="text-[11px] text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.58)] leading-snug">
          {activeMode.desc}
        </p>
      </div>

      {/* Primary Real-Time Sliders with Dynamic Bounds & Per-Row Locks */}
      <div className="flex flex-col">
        {/* Desired Max Demand */}
        <SliderParamRow
          id="desired-max-demand"
          label="Desired Max Demand"
          value={params.targetCapKw}
          min={sliderBounds.targetCapKw.min}
          baseSliderMax={sliderBounds.targetCapKw.max}
          inputMax={Math.max(5000, sliderBounds.targetCapKw.max * 2)}
          step={10}
          unit="kW"
          isLocked={sliderLocks.targetCapKw}
          readOnly={readOnly}
          onToggleLock={() => onToggleLock('targetCapKw')}
          onChange={(v) => onChangePrimaryParam('targetCapKw', v)}
        />

        {/* Transformer Limit */}
        <SliderParamRow
          id="transformer-limit"
          label="Transformer Limit"
          value={params.transformerLimitKw}
          min={sliderBounds.transformerLimitKw.min}
          baseSliderMax={sliderBounds.transformerLimitKw.max}
          inputMax={Math.max(10000, sliderBounds.transformerLimitKw.max * 2)}
          step={10}
          unit="kW"
          isLocked={sliderLocks.transformerLimitKw}
          readOnly={readOnly}
          onToggleLock={() => onToggleLock('transformerLimitKw')}
          onChange={(v) => onChangePrimaryParam('transformerLimitKw', v)}
        />

        {/* PV Array Peak */}
        <SliderParamRow
          id="solar-peak"
          label="PV Array Peak"
          value={params.solarPeakKw}
          min={sliderBounds.solarPeakKw.min}
          baseSliderMax={sliderBounds.solarPeakKw.max}
          inputMin={0}
          inputMax={Math.max(10000, sliderBounds.solarPeakKw.max * 2)}
          step={10}
          unit="kW"
          isLocked={sliderLocks.solarPeakKw}
          readOnly={readOnly}
          onToggleLock={() => onToggleLock('solarPeakKw')}
          onChange={(v) => onChangePrimaryParam('solarPeakKw', v)}
        />

        {/* BESS Capacity */}
        <SliderParamRow
          id="bess-capacity"
          label="BESS Capacity"
          value={params.bessCapacityKwh}
          min={sliderBounds.bessCapacityKwh.min}
          baseSliderMax={sliderBounds.bessCapacityKwh.max}
          inputMin={0}
          inputMax={Math.max(50000, sliderBounds.bessCapacityKwh.max * 2)}
          step={1}
          unit="kWh"
          isLocked={sliderLocks.bessCapacityKwh}
          readOnly={readOnly}
          onToggleLock={() => onToggleLock('bessCapacityKwh')}
          onChange={(v) => onChangePrimaryParam('bessCapacityKwh', v)}
        />

        {/* PCS Rating */}
        <SliderParamRow
          id="bess-power"
          label="PCS Rating"
          value={params.bessPowerKw}
          min={sliderBounds.bessPowerKw.min}
          baseSliderMax={sliderBounds.bessPowerKw.max}
          inputMin={0}
          inputMax={Math.max(10000, sliderBounds.bessPowerKw.max * 2)}
          step={1}
          unit="kW"
          isLocked={sliderLocks.bessPowerKw}
          readOnly={readOnly}
          onToggleLock={() => onToggleLock('bessPowerKw')}
          onChange={(v) => onChangePrimaryParam('bessPowerKw', v)}
        />
      </div>

      {/* Auto-Sizing & Live Simulation Summary Card (bottom of left panel) */}
      <div className="bg-white dark:bg-[#111113] border border-[rgba(17,17,19,0.16)] dark:border-[rgba(242,239,235,0.16)] p-2.5 space-y-2 mt-2.5">
        <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
          <div>
            <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
              REQ PCS
            </div>
            <div className="text-[14px] font-bold text-[#111113] dark:text-[#f2efeb]">
              {autoSizePreview.recommendedPowerKw.toLocaleString()}{' '}
              <span className="text-[10.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">kW</span>
            </div>
            {params.bessPowerKw < autoSizePreview.recommendedPowerKw ? (
              <div className="text-[10px] leading-snug text-[#e04400] dark:text-[#ff4d00]">
                short {(autoSizePreview.recommendedPowerKw - params.bessPowerKw).toLocaleString()} kW
              </div>
            ) : (
              <div className="text-[10px] leading-snug text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.52)]">
                exact {autoSizePreview.rawRequiredPowerKw.toFixed(1)} kW
              </div>
            )}
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
              REQ BESS
            </div>
            <div className="text-[14px] font-bold text-[#111113] dark:text-[#f2efeb]">
              {autoSizePreview.recommendedCapacityKwh.toLocaleString()}{' '}
              <span className="text-[10.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">kWh</span>
            </div>
            {params.bessCapacityKwh < autoSizePreview.recommendedCapacityKwh ? (
              <div className="text-[10px] leading-snug text-[#e04400] dark:text-[#ff4d00]">
                short {(autoSizePreview.recommendedCapacityKwh - params.bessCapacityKwh).toLocaleString()} kWh
              </div>
            ) : (
              <div className="text-[10px] leading-snug text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.52)]">
                exact {autoSizePreview.rawRequiredUsableKwh.toFixed(1)} kWh
              </div>
            )}
          </div>
        </div>

        <div className="pt-1.5 border-t border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] space-y-1 font-mono text-[10px]">
          {datasetSummary.totalBreachIntervals === 0 ? (
            autoSizePreview.alreadyCompliant ? (
              <div className="text-emerald-700 dark:text-emerald-400 leading-snug">
                ● Window already ≤ {params.targetCapKw} kW (0 kW BESS needed)
              </div>
            ) : (
              <div className="text-emerald-700 dark:text-emerald-400 tabular-nums leading-snug">
                ● Verified {datasetSummary.evaluatedDaysCount}{' '}
                {datasetSummary.evaluatedDaysCount === 1 ? 'day' : 'days'} · 0 breaches
              </div>
            )
          ) : (
            <>
              <div className="text-[#e04400] dark:text-[#ff4d00] tabular-nums leading-snug font-semibold">
                ▲ {datasetSummary.breachDaysCount}/{datasetSummary.evaluatedDaysCount}{' '}
                {datasetSummary.evaluatedDaysCount === 1 ? 'day' : 'days'} ·{' '}
                {datasetSummary.totalBreachIntervals}{' '}
                {datasetSummary.totalBreachIntervals === 1 ? 'breach' : 'breaches'} (
                {datasetSummary.totalBreachHours.toFixed(1)}h)
              </div>
              {!autoSizePreview.feasible && autoSizePreview.issueReason && (
                <div className="text-amber-700 dark:text-amber-400 leading-snug">
                  ▲ {autoSizePreview.issueReason}
                </div>
              )}
            </>
          )}

          {datasetSummary.totalBreachIntervals > 0 && (
            <button
              type="button"
              onClick={() =>
                onJumpToDayInterval(
                  datasetSummary.worstDayIndex,
                  datasetSummary.worstIntervalIndex
                )
              }
              className="w-full text-left text-[10px] leading-snug text-[#e04400] dark:text-[#ff4d00] hover:text-[#ff4d00] transition-colors tabular-nums cursor-pointer"
              title="Jump to highest breaching day and interval"
            >
              Peak Breach: {datasetSummary.worstDayDisplayDate} @{' '}
              {formatIntervalLabel(datasetSummary.worstIntervalIndex, timeConvention)}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onJumpToDayInterval(
                autoSizePreview.driverDayIndex,
                autoSizePreview.driverIntervalIndex
              )
            }
            className="w-full text-left text-[10px] leading-snug text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.62)] hover:text-[#ff4d00] transition-colors tabular-nums cursor-pointer"
            title="Jump to governing PCS peak shaving day and interval"
          >
            PCS Peak: {autoSizePreview.driverDisplayDate} @{' '}
            {formatIntervalLabel(autoSizePreview.driverIntervalIndex, timeConvention)}
          </button>

          {(() => {
            const useLiveBessPeak = params.bessCapacityKwh > 0;
            const bessDayIdx = useLiveBessPeak
              ? datasetSummary.bessPeakDayIndex
              : autoSizePreview.bessDriverDayIndex;
            const bessIntervalIdx = useLiveBessPeak
              ? datasetSummary.bessPeakIntervalIndex
              : autoSizePreview.bessDriverIntervalIndex;
            const bessDate = useLiveBessPeak
              ? datasetSummary.bessPeakDisplayDate
              : autoSizePreview.bessDriverDisplayDate;
            const bessMinSoc = Math.round(
              useLiveBessPeak
                ? datasetSummary.bessPeakMinSocPct
                : autoSizePreview.bessDriverMinSocPct
            );
            const bessMaxSoc = Math.round(
              useLiveBessPeak
                ? datasetSummary.bessPeakMaxSocPct
                : autoSizePreview.bessDriverMaxSocPct
            );
            const hasActiveBessSizing =
              useLiveBessPeak || autoSizePreview.recommendedCapacityKwh > 0;

            return (
              <button
                type="button"
                onClick={() => onJumpToDayInterval(bessDayIdx, bessIntervalIdx)}
                className="w-full text-left text-[10px] leading-snug text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.62)] hover:text-[#ff4d00] transition-colors tabular-nums cursor-pointer"
                title="Jump to governing BESS sizing day and SOC excursion"
              >
                {hasActiveBessSizing
                  ? `BESS Peak: ${bessDate} @ SOC ${bessMinSoc}% - ${bessMaxSoc}%`
                  : `BESS Peak: ${bessDate} @ 0 kWh needed`}
              </button>
            );
          })()}
        </div>
      </div>
          </div>
        </section>
      )}

      {/* SECTION 2: FINANCIAL (Financial Projection only) */}
      {activeView === 'financial' && (
        <section aria-label="Financial configuration">
          <div className="flex items-center justify-between pb-2 mb-1 border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)]">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.09em] text-[#111113] dark:text-[#f2efeb]">
              FINANCIAL
            </h2>
            {!readOnly && (
              <button
                type="button"
                onClick={onOpenRates}
                title="Open unit cost rates & CAPEX auto-scale settings"
                className="w-[84px] inline-flex items-center justify-center gap-1 px-2 py-1 bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.1)] hover:bg-[#ff4d00] text-[#111113] dark:text-[#f2efeb] hover:text-[#f2efeb] font-mono text-[10px] font-bold uppercase tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>RATES</span>
              </button>
            )}
          </div>

          <div className="flex flex-col">
            {/* Row 1: CAPEX & OPERATING */}
            <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] grid grid-cols-[minmax(0,1fr)_122px] items-center gap-x-2">
              <label
                htmlFor="ctrl-capex-preset"
                className="font-mono text-[10px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
              >
                CAPEX &amp; OPERATING
              </label>
              {readOnly ? (
                <div className="flex items-center justify-between gap-1 px-2 py-1 bg-black/[0.03] dark:bg-white/[0.03] border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] font-mono text-[10.5px] font-bold uppercase tracking-[0.03em] text-[rgba(17,17,19,0.78)] dark:text-[rgba(242,239,235,0.78)]">
                  <Lock
                    className="w-2.5 h-2.5 text-[rgba(17,17,19,0.48)] dark:text-[rgba(242,239,235,0.48)] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{selectedCapexLabel}</span>
                </div>
              ) : (
                <div className="relative w-full">
                  <select
                    id="ctrl-capex-preset"
                    aria-label="CAPEX and Operating preset"
                    value={selectedCapexDropdownValue}
                    onChange={(e) => handleSelectCapexPreset(e.target.value as CapexPresetId)}
                    className="w-full appearance-none pl-2 pr-6 py-1 bg-white dark:bg-[#0c0c0e] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] focus:border-[#ff4d00] focus:outline-none font-mono text-[10.5px] font-bold uppercase tracking-[0.03em] text-[#111113] dark:text-[#f2efeb] cursor-pointer transition-colors"
                  >
                    {CAPEX_PRESET_OPTIONS.map((opt) => (
                      <option
                        key={opt.value}
                        value={opt.value}
                        className="bg-white text-[#111113] dark:bg-[#111113] dark:text-[#f2efeb]"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-3 h-3 shrink-0 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.65)]"
                    aria-hidden="true"
                  />
                </div>
              )}
            </div>

            {/* Row 2: TOTAL CAPEX */}
            <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] grid grid-cols-[minmax(0,1fr)_122px] items-center gap-x-2">
              <label
                htmlFor="ctrl-capex-rm"
                title={
                  readOnly
                    ? 'Fixed Total CAPEX (RM)'
                    : isCapexAutoScaled
                    ? 'Auto-calculated from 01. CAPEX Unit Cost Assumptions & live sliders. Select CUSTOM under CAPEX & OPERATING to edit manually.'
                    : 'Enter custom Total CAPEX (RM)'
                }
                className="font-mono text-[10px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
              >
                TOTAL CAPEX
              </label>
              <CompactNumberInput
                id="ctrl-capex-rm"
                ariaLabel="Total CAPEX in RM"
                title={
                  readOnly
                    ? 'Fixed Total CAPEX (RM)'
                    : isCapexAutoScaled
                    ? 'Auto-calculated from 01. CAPEX Unit Cost Assumptions & live sliders. Select CUSTOM under CAPEX & OPERATING to edit manually.'
                    : 'Enter custom Total CAPEX (RM)'
                }
                prefix="RM"
                value={financialAnalysis.capexRm}
                min={0}
                max={500000000}
                step={10000}
                disabled={readOnly || isCapexAutoScaled}
                onChange={handleManualCapexChange}
              />
            </div>

            {/* Row 3: MATERIAL COST */}
            <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] grid grid-cols-[minmax(0,1fr)_122px] items-center gap-x-2">
              <label
                htmlFor="ctrl-material-cost-input"
                title={
                  financialConfig.materialCostAutoScale
                    ? `Material Cost: ${financialConfig.materialCostPctOfCapex}% of Total CAPEX (${formatRm(financialAnalysis.materialCostRm, 0)})`
                    : `Manual Material Cost: ${formatRm(financialAnalysis.materialCostRm, 0)}`
                }
                className="font-mono text-[10px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
              >
                MATERIAL COST
              </label>
              <div
                className={
                  readOnly
                    ? 'w-full'
                    : 'grid grid-cols-[minmax(0,1fr)_26px] items-center gap-x-1'
                }
              >
                {financialConfig.materialCostAutoScale ? (
                  <CompactNumberInput
                    id="ctrl-material-cost-input"
                    ariaLabel="Material Cost percentage of Total CAPEX"
                    value={financialConfig.materialCostPctOfCapex}
                    min={0}
                    max={100}
                    step={1}
                    precision={Number.isInteger(financialConfig.materialCostPctOfCapex) ? 0 : 1}
                    unit="%"
                    disabled={readOnly}
                    onChange={(v) =>
                      onChangeFinancialConfig({ materialCostPctOfCapex: v })
                    }
                  />
                ) : (
                  <CompactNumberInput
                    id="ctrl-material-cost-input"
                    ariaLabel="Material Cost RM"
                    prefix="RM"
                    value={financialConfig.manualMaterialCostRm}
                    min={0}
                    max={500000000}
                    step={10000}
                    disabled={readOnly}
                    onChange={(v) =>
                      onChangeFinancialConfig({ manualMaterialCostRm: v })
                    }
                  />
                )}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeFinancialConfig(
                        financialConfig.materialCostAutoScale
                          ? {
                              materialCostAutoScale: false,
                              manualMaterialCostRm: financialAnalysis.materialCostRm,
                            }
                          : {
                              materialCostAutoScale: true,
                            }
                      )
                    }
                    aria-label={
                      financialConfig.materialCostAutoScale
                        ? 'Switch Material Cost unit to fixed RM amount'
                        : 'Switch Material Cost unit to percentage of Total CAPEX'
                    }
                    title={
                      financialConfig.materialCostAutoScale
                        ? `Material Cost mode: % of CAPEX (${formatRm(financialAnalysis.materialCostRm, 0)}) — click to switch to RM`
                        : 'Material Cost mode: Fixed RM — click to switch to % of CAPEX'
                    }
                    className="w-[26px] h-[26px] flex items-center justify-center border bg-white dark:bg-[#111113] border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] text-[#111113] dark:text-[#f2efeb] hover:border-[#ff4d00] hover:text-[#ff4d00] font-mono text-[10px] font-bold transition-colors cursor-pointer shrink-0"
                  >
                    {financialConfig.materialCostAutoScale ? '%' : 'RM'}
                  </button>
                )}
              </div>
            </div>

            {/* Row 3: SAVINGS ATTRIBUTION */}
            <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] grid grid-cols-[minmax(0,1fr)_122px] items-center gap-x-2">
              <label
                htmlFor="ctrl-savings-basis"
                className="font-mono text-[10px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
              >
                SAVINGS ATTRIBUTION
              </label>
              {readOnly ? (
                <div className="flex items-center justify-between gap-1 px-2 py-1 bg-black/[0.03] dark:bg-white/[0.03] border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] font-mono text-[10.5px] font-bold uppercase tracking-[0.03em] text-[rgba(17,17,19,0.78)] dark:text-[rgba(242,239,235,0.78)]">
                  <Lock
                    className="w-2.5 h-2.5 text-[rgba(17,17,19,0.48)] dark:text-[rgba(242,239,235,0.48)] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {financialConfig.savingsBasis === 'bess_only' ? 'BESS ONLY' : 'BESS + PV'}
                  </span>
                </div>
              ) : (
                <div className="relative w-full">
                  <select
                    id="ctrl-savings-basis"
                    aria-label="Savings Attribution"
                    value={financialConfig.savingsBasis}
                    onChange={(e) =>
                      onChangeFinancialConfig({ savingsBasis: e.target.value as SavingsBasis })
                    }
                    className="w-full appearance-none pl-2 pr-6 py-1 bg-white dark:bg-[#0c0c0e] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] focus:border-[#ff4d00] focus:outline-none font-mono text-[10.5px] font-bold uppercase tracking-[0.03em] text-[#111113] dark:text-[#f2efeb] cursor-pointer transition-colors"
                  >
                    <option
                      value="pv_bess"
                      className="bg-white text-[#111113] dark:bg-[#111113] dark:text-[#f2efeb]"
                    >
                      BESS + PV
                    </option>
                    <option
                      value="bess_only"
                      className="bg-white text-[#111113] dark:bg-[#111113] dark:text-[#f2efeb]"
                    >
                      BESS ONLY
                    </option>
                  </select>
                  <ChevronDown
                    className="w-3 h-3 shrink-0 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.65)]"
                    aria-hidden="true"
                  />
                </div>
              )}
            </div>

            {/* Row 4: O&M */}
            <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] grid grid-cols-[minmax(0,1fr)_122px] items-center gap-x-2">
              <label
                htmlFor="ctrl-om-input"
                className="font-mono text-[10px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
              >
                O&amp;M
              </label>
              <div
                className={
                  readOnly
                    ? 'w-full'
                    : 'grid grid-cols-[minmax(0,1fr)_26px] items-center gap-x-1'
                }
              >
                {financialConfig.omMode === 'pct_capex' ? (
                  <CompactNumberInput
                    id="ctrl-om-input"
                    value={financialConfig.omPctOfCapex}
                    min={0}
                    max={20}
                    step={0.1}
                    precision={1}
                    unit="%/yr"
                    disabled={readOnly}
                    onChange={(v) => onChangeFinancialConfig({ omPctOfCapex: v })}
                  />
                ) : (
                  <CompactNumberInput
                    id="ctrl-om-input"
                    prefix="RM"
                    value={financialConfig.omFixedRmPerYear}
                    min={0}
                    max={50000000}
                    step={1000}
                    disabled={readOnly}
                    onChange={(v) => onChangeFinancialConfig({ omFixedRmPerYear: v })}
                  />
                )}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeFinancialConfig({
                        omMode:
                          financialConfig.omMode === 'pct_capex' ? 'fixed_rm' : 'pct_capex',
                      })
                    }
                    aria-label={
                      financialConfig.omMode === 'pct_capex'
                        ? 'Switch O&M unit to fixed RM per year'
                        : 'Switch O&M unit to percentage of CAPEX'
                    }
                    title={
                      financialConfig.omMode === 'pct_capex'
                        ? 'O&M mode: % of CAPEX — click to switch to RM/yr'
                        : 'O&M mode: Fixed RM/yr — click to switch to % of CAPEX'
                    }
                    className="w-[26px] h-[26px] flex items-center justify-center border bg-white dark:bg-[#111113] border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] text-[#111113] dark:text-[#f2efeb] hover:border-[#ff4d00] hover:text-[#ff4d00] font-mono text-[10px] font-bold transition-colors cursor-pointer shrink-0"
                  >
                    {financialConfig.omMode === 'pct_capex' ? '%' : 'RM'}
                  </button>
                )}
              </div>
            </div>

            {/* Row 5: OP DAYS / YR */}
            <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] grid grid-cols-[minmax(0,1fr)_122px] items-center gap-x-2">
              <label
                htmlFor="ctrl-op-days"
                className="font-mono text-[10px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
              >
                OPERATING DAYS / YR
              </label>
              <CompactNumberInput
                id="ctrl-op-days"
                value={financialConfig.operatingDaysPerYear}
                min={1}
                max={366}
                step={5}
                unit="d/yr"
                disabled={readOnly}
                onChange={(v) =>
                  onChangeFinancialConfig({ operatingDaysPerYear: Math.round(v) })
                }
              />
            </div>

            {/* Row 6: PROJECTION */}
            <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] grid grid-cols-[minmax(0,1fr)_122px] items-center gap-x-2">
              <label
                htmlFor="ctrl-horizon-years"
                className="font-mono text-[10px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
              >
                PROJECTION
              </label>
              <CompactNumberInput
                id="ctrl-horizon-years"
                ariaLabel="Projection years"
                value={financialConfig.horizonYears}
                min={1}
                max={99}
                step={1}
                unit="yr"
                disabled={readOnly}
                onChange={(v) => onChangeFinancialConfig({ horizonYears: Math.round(v) })}
              />
            </div>

            {/* Row 7: TNB TARIFF */}
            <div className="py-2 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] grid grid-cols-[minmax(0,1fr)_122px] items-center gap-x-2">
              <label
                htmlFor="ctrl-tnb-tariff"
                className="font-mono text-[10px] uppercase tracking-[0.03em] text-[rgba(17,17,19,0.85)] dark:text-[rgba(242,239,235,0.82)] leading-snug"
              >
                TNB TARIFF
              </label>
              {readOnly ? (
                <div className="flex items-center justify-between gap-1 px-2 py-1 bg-black/[0.03] dark:bg-white/[0.03] border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.12)] font-mono text-[10.5px] font-bold uppercase tracking-[0.02em] text-[rgba(17,17,19,0.78)] dark:text-[rgba(242,239,235,0.78)]">
                  <Lock
                    className="w-2.5 h-2.5 text-[rgba(17,17,19,0.48)] dark:text-[rgba(242,239,235,0.48)] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{selectedTariffLabel}</span>
                </div>
              ) : (
                <div className="relative w-full">
                  <select
                    id="ctrl-tnb-tariff"
                    aria-label="TNB Tariff"
                    value={financialConfig.tariffId}
                    onChange={(e) => handleSelectTariff(e.target.value as TnbTariffId)}
                    className="w-full appearance-none pl-2 pr-6 py-1 bg-white dark:bg-[#0c0c0e] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] focus:border-[#ff4d00] focus:outline-none font-mono text-[10.5px] font-bold uppercase tracking-[0.02em] text-[#111113] dark:text-[#f2efeb] cursor-pointer transition-colors"
                  >
                    {TNB_TARIFF_SCHEDULES.map((schedule) => (
                      <option
                        key={schedule.id}
                        value={schedule.id}
                        className="bg-white text-[#111113] dark:bg-[#111113] dark:text-[#f2efeb]"
                      >
                        {schedule.shortLabel.toUpperCase()}
                      </option>
                    ))}
                    <option
                      value="custom"
                      className="bg-white text-[#111113] dark:bg-[#111113] dark:text-[#f2efeb]"
                    >
                      CUSTOM TARIFF
                    </option>
                  </select>
                  <ChevronDown
                    className="w-3 h-3 shrink-0 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.65)]"
                    aria-hidden="true"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2">

              {!readOnly && financialAnalysis.isFullDayWindowForTou && (
                <div className="p-2 border border-amber-600/40 bg-amber-500/10 space-y-1.5 font-mono text-[10px]">
                  <div className="text-amber-800 dark:text-amber-300 leading-snug">
                    Peak window is 00:00–24:00. TNB ToU peak is 14:00–22:00.
                  </div>
                  <button
                    type="button"
                    onClick={onApplyTnbPeakWindow}
                    className="w-full py-1 bg-[#ff4d00] text-[#f2efeb] font-bold uppercase cursor-pointer"
                  >
                    Set 14:00–22:00 Peak
                  </button>
                </div>
              )}

              {financialConfig.tariffId !== 'custom' ? (
                (() => {
                  const afaRate =
                    financialConfig.afaRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.afaRateRmPerKwh;
                  const kwtbbRate =
                    financialConfig.kwtbbRatePct ?? DEFAULT_FINANCIAL_CONFIG.kwtbbRatePct;
                  const smpRate =
                    financialConfig.smpRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.smpRateRmPerKwh;
                  const afaText =
                    afaRate < 0
                      ? `-RM ${Math.abs(afaRate).toFixed(3)}`
                      : `RM ${afaRate.toFixed(3)}`;

                  return (
                    <div className="bg-white dark:bg-[#111113] border border-[rgba(17,17,19,0.16)] dark:border-[rgba(242,239,235,0.16)] p-2.5 space-y-2 font-mono tabular-nums">
                      <div className="text-[10.5px] font-bold text-[#111113] dark:text-[#f2efeb] leading-snug">
                        {financialAnalysis.activeTariff.label}
                      </div>

                      <div className="grid grid-cols-2 gap-x-2 gap-y-2 pt-1.5 border-t border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)]">
                        {/* Row 1: PEAK | OFF-PEAK (or ENERGY for flat tariff) */}
                        {financialAnalysis.activeTariff.isTou ? (
                          <>
                            <div className="min-w-0">
                              <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                                PEAK
                              </div>
                              <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                                {financialAnalysis.activeTariff.peakEnergySenPerKwh.toFixed(2)}{' '}
                                <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                                  sen
                                </span>
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                                OFF-PEAK
                              </div>
                              <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                                {financialAnalysis.activeTariff.offPeakEnergySenPerKwh.toFixed(2)}{' '}
                                <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                                  sen
                                </span>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="col-span-2 min-w-0">
                            <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                              ENERGY
                            </div>
                            <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                              {financialAnalysis.activeTariff.peakEnergySenPerKwh.toFixed(2)}{' '}
                              <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                                sen/kWh
                              </span>
                            </div>
                          </div>
                        )}

                        {/* Row 2: AFA | CAPACITY */}
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                            AFA
                          </div>
                          <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                            {afaText}{' '}
                            <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                              /kWh
                            </span>
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                            CAPACITY
                          </div>
                          <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                            {financialAnalysis.activeTariff.capacityUnit === 'rm_per_kw' ? (
                              <>
                                RM {financialAnalysis.activeTariff.capacityValue.toFixed(2)}{' '}
                                <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                                  /kW
                                </span>
                              </>
                            ) : (
                              <>
                                {financialAnalysis.activeTariff.capacityValue.toFixed(2)}{' '}
                                <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                                  sen
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Row 3: NETWORK | RETAIL */}
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                            NETWORK
                          </div>
                          <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                            {financialAnalysis.activeTariff.networkUnit === 'rm_per_kw' ? (
                              <>
                                RM {financialAnalysis.activeTariff.networkValue.toFixed(2)}{' '}
                                <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                                  /kW
                                </span>
                              </>
                            ) : (
                              <>
                                {financialAnalysis.activeTariff.networkValue.toFixed(2)}{' '}
                                <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                                  sen
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                            RETAIL
                          </div>
                          <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                            RM {financialAnalysis.activeTariff.retailRmPerMonth.toFixed(2)}{' '}
                            <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                              /mo
                            </span>
                          </div>
                        </div>

                        {/* Row 4: KWTBB | SMP */}
                        <div className="min-w-0 pt-1.5 border-t border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)]">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                            KWTBB
                          </div>
                          <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                            {kwtbbRate.toFixed(1)}%
                          </div>
                        </div>
                        <div className="min-w-0 pt-1.5 border-t border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)]">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)]">
                            SMP
                          </div>
                          <div className="text-[12.5px] font-bold text-[#111113] dark:text-[#f2efeb] whitespace-nowrap leading-tight mt-0.5">
                            RM {smpRate.toFixed(3)}{' '}
                            <span className="text-[9.5px] font-normal text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                              /kWh
                            </span>
                          </div>
                        </div>
                      </div>

                      {financialAnalysis.activeTariff.supportsEei && (
                        readOnly ? (
                          <div className="pt-1.5 border-t border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] flex items-center justify-between gap-1.5 text-[10px] text-[rgba(17,17,19,0.78)] dark:text-[rgba(242,239,235,0.74)]">
                            <span>EEI (−11 sen, 1–200 kWh)</span>
                            <span className="font-bold">
                              {financialConfig.lvEeiEnabled ? 'On' : 'Off'}
                            </span>
                          </div>
                        ) : (
                          <label className="pt-1.5 border-t border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] flex items-center justify-between gap-1.5 text-[10px] text-[rgba(17,17,19,0.78)] dark:text-[rgba(242,239,235,0.74)] cursor-pointer">
                            <span>EEI (−11 sen, 1–200 kWh)</span>
                            <input
                              type="checkbox"
                              checked={financialConfig.lvEeiEnabled}
                              onChange={(e) =>
                                onChangeFinancialConfig({ lvEeiEnabled: e.target.checked })
                              }
                              className="accent-[#ff4d00] cursor-pointer"
                            />
                          </label>
                        )
                      )}

                      <div className="pt-1.5 border-t border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] flex flex-wrap items-center justify-between gap-1 text-[10px] leading-snug text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.62)]">
                        <span>
                          {financialConfig.tariffEscalationEnabled
                            ? `Esc +${financialConfig.tariffEscalationRatePct.toFixed(0)}%/${financialConfig.tariffEscalationIntervalYears}Y`
                            : 'Esc Off'}
                        </span>
                        <span>
                          {financialConfig.caRebateEnabled
                            ? `CA ${financialConfig.caYear1Pct.toFixed(0)}%`
                            : 'CA Off'}{' '}
                          ·{' '}
                          {financialConfig.gitaRebateEnabled
                            ? `GITA ${
                                Number.isInteger(financialAnalysis.gitaTotalPct)
                                  ? financialAnalysis.gitaTotalPct.toFixed(0)
                                  : financialAnalysis.gitaTotalPct.toFixed(1)
                              }%`
                            : 'GITA Off'}
                        </span>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="border border-[#ff4d00]/50 bg-white dark:bg-[#0c0c0e] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10.5px] font-bold uppercase text-[#e04400] dark:text-[#ff4d00]">
                      Custom Rates
                    </span>
                    {readOnly ? (
                      <span className="px-1.5 py-0.5 font-mono text-[10px] uppercase bg-black/[0.05] dark:bg-white/[0.08] text-[#111113] dark:text-[#f2efeb] font-bold">
                        {financialConfig.customTariff.mdScope === 'peak_only'
                          ? 'Peak MD'
                          : '24h MD'}
                      </span>
                    ) : (
                      <div className="inline-flex border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)]">
                        <button
                          type="button"
                          onClick={() => onChangeCustomTariff({ mdScope: 'peak_only' })}
                          className={`px-1.5 py-0.5 font-mono text-[10px] uppercase cursor-pointer ${
                            financialConfig.customTariff.mdScope === 'peak_only'
                              ? 'bg-[#111113] text-[#f6f5f2] dark:bg-[#f2efeb] dark:text-[#111113] font-bold'
                              : 'text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]'
                          }`}
                        >
                          Peak MD
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeCustomTariff({ mdScope: 'all_hours' })}
                          className={`px-1.5 py-0.5 font-mono text-[10px] uppercase border-l border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] cursor-pointer ${
                            financialConfig.customTariff.mdScope === 'all_hours'
                              ? 'bg-[#111113] text-[#f6f5f2] dark:bg-[#f2efeb] dark:text-[#111113] font-bold'
                              : 'text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]'
                          }`}
                        >
                          24h MD
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="space-y-0.5">
                      <label
                        htmlFor="ctrl-custom-peak"
                        className="block font-mono text-[10px] uppercase text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.68)]"
                      >
                        Peak (sen)
                      </label>
                      <CompactNumberInput
                        id="ctrl-custom-peak"
                        value={financialConfig.customTariff.peakEnergySenPerKwh}
                        min={0}
                        max={500}
                        step={0.1}
                        precision={2}
                        disabled={readOnly}
                        onChange={(v) => onChangeCustomTariff({ peakEnergySenPerKwh: v })}
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label
                        htmlFor="ctrl-custom-offpeak"
                        className="block font-mono text-[10px] uppercase text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.68)]"
                      >
                        Off-Peak (sen)
                      </label>
                      <CompactNumberInput
                        id="ctrl-custom-offpeak"
                        value={financialConfig.customTariff.offPeakEnergySenPerKwh}
                        min={0}
                        max={500}
                        step={0.1}
                        precision={2}
                        disabled={readOnly}
                        onChange={(v) => onChangeCustomTariff({ offPeakEnergySenPerKwh: v })}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="ctrl-custom-cap"
                        className="font-mono text-[10px] uppercase text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.68)]"
                      >
                        Capacity
                      </label>
                      {!readOnly && (
                        <TariffUnitToggle
                          unit={financialConfig.customTariff.capacityUnit}
                          onChange={(u) => onChangeCustomTariff({ capacityUnit: u })}
                        />
                      )}
                    </div>
                    <CompactNumberInput
                      id="ctrl-custom-cap"
                      value={financialConfig.customTariff.capacityValue}
                      min={0}
                      max={500}
                      step={0.5}
                      precision={2}
                      disabled={readOnly}
                      unit={
                        financialConfig.customTariff.capacityUnit === 'rm_per_kw'
                          ? 'RM/kW'
                          : 'sen/kWh'
                      }
                      onChange={(v) => onChangeCustomTariff({ capacityValue: v })}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="ctrl-custom-net"
                        className="font-mono text-[10px] uppercase text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.68)]"
                      >
                        Network
                      </label>
                      {!readOnly && (
                        <TariffUnitToggle
                          unit={financialConfig.customTariff.networkUnit}
                          onChange={(u) => onChangeCustomTariff({ networkUnit: u })}
                        />
                      )}
                    </div>
                    <CompactNumberInput
                      id="ctrl-custom-net"
                      value={financialConfig.customTariff.networkValue}
                      min={0}
                      max={500}
                      step={0.5}
                      precision={2}
                      disabled={readOnly}
                      unit={
                        financialConfig.customTariff.networkUnit === 'rm_per_kw'
                          ? 'RM/kW'
                          : 'sen/kWh'
                      }
                      onChange={(v) => onChangeCustomTariff({ networkValue: v })}
                    />
                  </div>

                  <div className="space-y-0.5">
                    <label
                      htmlFor="ctrl-custom-retail"
                      className="block font-mono text-[10px] uppercase text-[rgba(17,17,19,0.72)] dark:text-[rgba(242,239,235,0.68)]"
                    >
                      Retail Charge
                    </label>
                    <CompactNumberInput
                      id="ctrl-custom-retail"
                      prefix="RM"
                      value={financialConfig.customTariff.retailRmPerMonth}
                      min={0}
                      max={50000}
                      step={10}
                      precision={2}
                      disabled={readOnly}
                      unit="/mo"
                      onChange={(v) => onChangeCustomTariff({ retailRmPerMonth: v })}
                    />
                  </div>

                  <div className="pt-1.5 border-t border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] font-mono tabular-nums text-[9.5px] leading-snug text-[rgba(17,17,19,0.66)] dark:text-[rgba(242,239,235,0.62)] flex flex-wrap items-center justify-between gap-1">
                    <span>
                      AFA RM{' '}
                      {(
                        financialConfig.afaRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.afaRateRmPerKwh
                      ).toFixed(3)}
                      /kWh
                    </span>
                    <span>
                      KWTBB{' '}
                      {(
                        financialConfig.kwtbbRatePct ?? DEFAULT_FINANCIAL_CONFIG.kwtbbRatePct
                      ).toFixed(1)}
                      % · SMP RM{' '}
                      {(
                        financialConfig.smpRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.smpRateRmPerKwh
                      ).toFixed(3)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </aside>
  );
}

