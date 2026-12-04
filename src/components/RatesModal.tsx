import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SimulationParams } from '../simulation/bessEngine';
import {
  DEFAULT_FINANCIAL_CONFIG,
  DEFAULT_GITA_SCHEDULE_PCT,
  FinancialConfig,
  computeMaterialCostRm,
  computePresetCapexRm,
  computePvEfficiencyFactor,
  computeTariffEscalationMultiplier,
  formatRm,
} from '../simulation/financialEngine';

interface RatesModalProps {
  isOpen: boolean;
  params: SimulationParams;
  financialConfig: FinancialConfig;
  onChangeFinancialConfig: (patch: Partial<FinancialConfig>) => void;
  onClose: () => void;
}

interface RateNumericRowProps {
  id: string;
  label: string;
  sublabel?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  precision?: number;
  onChange: (val: number) => void;
}

function RateNumericRow({
  id,
  label,
  sublabel,
  value,
  min,
  max,
  step,
  unit,
  precision = 0,
  onChange,
}: RateNumericRowProps) {
  const [draft, setDraft] = useState<string>(() => value.toFixed(precision));
  const [isFocused, setIsFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(value.toFixed(precision));
    }
  }, [value, precision, isFocused]);

  const clampValue = (n: number) => Math.min(max, Math.max(min, n));

  const handleChange = (raw: string) => {
    setDraft(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      if (parsed >= min && parsed <= max) {
        onChange(parsed);
      }
    }
  };

  const commitDraft = () => {
    const parsed = parseFloat(draft);
    if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
      setDraft(value.toFixed(precision));
      return;
    }
    const clamped = clampValue(parsed);
    onChange(clamped);
    setDraft(clamped.toFixed(precision));
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_154px] items-center gap-x-3 py-2.5 border-b border-[rgba(17,17,19,0.08)] dark:border-[rgba(242,239,235,0.08)] last:border-b-0">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block font-mono text-[11px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.88)] dark:text-[rgba(242,239,235,0.85)] leading-snug"
        >
          {label}
        </label>
        {sublabel && (
          <div className="font-mono tabular-nums text-[10px] leading-snug text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.55)] mt-0.5">
            {sublabel}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-1.5 px-2.5 py-1.5 bg-white dark:bg-[#0c0c0e] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.18)] focus-within:border-[#ff4d00] transition-colors">
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          step={step}
          value={draft}
          onFocus={(e) => {
            setIsFocused(true);
            e.currentTarget.select();
          }}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={() => {
            setIsFocused(false);
            commitDraft();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft();
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setDraft(value.toFixed(precision));
              e.currentTarget.blur();
            }
          }}
          className="tech-num-input w-full min-w-0 bg-transparent text-right font-mono tabular-nums text-[12px] font-bold text-[#111113] dark:text-[#f2efeb] focus:outline-none"
        />
        <span className="font-mono text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)] shrink-0 select-none">
          {unit}
        </span>
      </div>
    </div>
  );
}

interface GitaYearCellProps {
  year: number;
  value: number;
  onChange: (val: number) => void;
}

function GitaYearCell({ year, value, onChange }: GitaYearCellProps) {
  const [draft, setDraft] = useState<string>(() => value.toFixed(0));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1));
    }
  }, [value, isFocused]);

  const commitDraft = () => {
    const parsed = parseFloat(draft);
    if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
      setDraft(Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1));
      return;
    }
    const clamped = Math.min(100, Math.max(0, parsed));
    onChange(clamped);
    setDraft(Number.isInteger(clamped) ? clamped.toFixed(0) : clamped.toFixed(1));
  };

  return (
    <div className="bg-white dark:bg-[#0c0c0e] border border-[rgba(17,17,19,0.18)] dark:border-[rgba(242,239,235,0.18)] focus-within:border-[#ff4d00] px-1.5 py-1 transition-colors">
      <label
        htmlFor={`rate-gita-y${year}`}
        className="block font-mono text-[10px] uppercase tracking-[0.04em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)] text-center"
      >
        Year {year}
      </label>
      <div className="flex items-center justify-center gap-0.5 mt-0.5">
        <input
          id={`rate-gita-y${year}`}
          type="number"
          min={0}
          max={100}
          step={1}
          value={draft}
          onFocus={(e) => {
            setIsFocused(true);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const parsed = parseFloat(raw);
            if (!Number.isNaN(parsed) && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
              onChange(parsed);
            }
          }}
          onBlur={() => {
            setIsFocused(false);
            commitDraft();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft();
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setDraft(Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1));
              e.currentTarget.blur();
            }
          }}
          className="tech-num-input w-full min-w-0 bg-transparent text-right font-mono tabular-nums text-[11.5px] font-bold text-[#111113] dark:text-[#f2efeb] focus:outline-none"
        />
        <span className="font-mono text-[10px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.55)] shrink-0">
          %
        </span>
      </div>
    </div>
  );
}

export function RatesModal({
  isOpen,
  params,
  financialConfig,
  onChangeFinancialConfig,
  onClose,
}: RatesModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeCapexRm =
    financialConfig.capexPreset !== 'custom'
      ? computePresetCapexRm(financialConfig.capexPreset, params, financialConfig)
      : Math.max(0, financialConfig.manualCapexRm);
  const activeMaterialCostRm = computeMaterialCostRm(activeCapexRm, financialConfig);

  const escInterval = Math.max(1, Math.round(financialConfig.tariffEscalationIntervalYears));
  const escRate = financialConfig.tariffEscalationRatePct;
  const multStep1 = computeTariffEscalationMultiplier(1 + escInterval, escInterval, escRate);
  const multStep2 = computeTariffEscalationMultiplier(1 + escInterval * 2, escInterval, escRate);

  const gitaBaseRatePct = Math.max(
    0,
    financialConfig.gitaBaseRatePct ?? DEFAULT_FINANCIAL_CONFIG.gitaBaseRatePct
  );
  const gitaSchedule = financialConfig.gitaSchedulePct ?? DEFAULT_GITA_SCHEDULE_PCT;
  const gitaScheduleSumPct = gitaSchedule.reduce((acc, v) => acc + Math.max(0, v), 0);
  const gitaEffectiveTotalPct = (gitaBaseRatePct * gitaScheduleSumPct) / 100;
  const gitaTotalRebateRm = (activeMaterialCostRm * gitaEffectiveTotalPct) / 100;

  const handleGitaYearChange = (index: number, nextVal: number) => {
    const nextSchedule: [number, number, number, number, number, number] = [
      gitaSchedule[0] ?? 0,
      gitaSchedule[1] ?? 0,
      gitaSchedule[2] ?? 0,
      gitaSchedule[3] ?? 0,
      gitaSchedule[4] ?? 0,
      gitaSchedule[5] ?? 0,
    ];
    nextSchedule[index] = nextVal;
    onChangeFinancialConfig({ gitaSchedulePct: nextSchedule });
  };

  const pvFirstYearAttenPct =
    financialConfig.pvFirstYearAttenuationPct ??
    DEFAULT_FINANCIAL_CONFIG.pvFirstYearAttenuationPct;
  const pvAnnualAttenPct =
    financialConfig.pvAnnualAttenuationPct ??
    DEFAULT_FINANCIAL_CONFIG.pvAnnualAttenuationPct;
  const horizonYears = Math.max(1, Math.round(financialConfig.horizonYears));
  const pvYear1Eff = computePvEfficiencyFactor(1, pvFirstYearAttenPct, pvAnnualAttenPct);
  const pvHorizonEff = computePvEfficiencyFactor(
    horizonYears,
    pvFirstYearAttenPct,
    pvAnnualAttenPct
  );

  const afaRateRmPerKwh =
    financialConfig.afaRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.afaRateRmPerKwh;
  const smpRateRmPerKwh =
    financialConfig.smpRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.smpRateRmPerKwh;
  const kwtbbRatePct =
    financialConfig.kwtbbRatePct ?? DEFAULT_FINANCIAL_CONFIG.kwtbbRatePct;

  const handleResetDefaults = () => {
    onChangeFinancialConfig({
      bessUnitKwhRm: DEFAULT_FINANCIAL_CONFIG.bessUnitKwhRm,
      bessUnitKwRm: DEFAULT_FINANCIAL_CONFIG.bessUnitKwRm,
      pvUnitKwRm: DEFAULT_FINANCIAL_CONFIG.pvUnitKwRm,
      autoScalePresetCapex: true,
      tariffEscalationIntervalYears: DEFAULT_FINANCIAL_CONFIG.tariffEscalationIntervalYears,
      tariffEscalationRatePct: DEFAULT_FINANCIAL_CONFIG.tariffEscalationRatePct,
      caYear1Pct: DEFAULT_FINANCIAL_CONFIG.caYear1Pct,
      gitaBaseRatePct: DEFAULT_FINANCIAL_CONFIG.gitaBaseRatePct,
      gitaSchedulePct: [...DEFAULT_GITA_SCHEDULE_PCT],
      pvAttenuationEnabled: DEFAULT_FINANCIAL_CONFIG.pvAttenuationEnabled,
      pvFirstYearAttenuationPct: DEFAULT_FINANCIAL_CONFIG.pvFirstYearAttenuationPct,
      pvAnnualAttenuationPct: DEFAULT_FINANCIAL_CONFIG.pvAnnualAttenuationPct,
      afaRateRmPerKwh: DEFAULT_FINANCIAL_CONFIG.afaRateRmPerKwh,
      smpRateRmPerKwh: DEFAULT_FINANCIAL_CONFIG.smpRateRmPerKwh,
      kwtbbRatePct: DEFAULT_FINANCIAL_CONFIG.kwtbbRatePct,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rates-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/75 p-4"
    >
      <div className="w-full max-w-[560px] bg-[#f6f5f2] dark:bg-[#111113] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.22)] shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] flex items-center justify-between bg-black/[0.025] dark:bg-white/[0.02] shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#ff4d00]" aria-hidden="true" />
            <h2
              id="rates-modal-title"
              className="font-mono text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb]"
            >
              Rates · CAPEX, Escalation, Rebates, PV &amp; Utility Adjustments
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close unit cost rates"
            className="p-1 text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.6)] hover:text-[#111113] dark:hover:text-[#f2efeb] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="px-4 py-3 overflow-y-auto tech-scroll space-y-4">
          {/* Section 1: CAPEX Unit Cost Assumptions */}
          <div className="space-y-2">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#e04400] dark:text-[#ff4d00]">
              01. CAPEX Unit Cost Assumptions
            </div>
            <div>
              <RateNumericRow
                id="rate-bess-kwh"
                label="BESS Unit Rate"
                sublabel={`Default RM 1,000/kWh · ${params.bessCapacityKwh.toLocaleString()} kWh`}
                value={financialConfig.bessUnitKwhRm}
                min={0}
                max={20000}
                step={50}
                unit="RM/kWh"
                onChange={(v) => onChangeFinancialConfig({ bessUnitKwhRm: v })}
              />
              <RateNumericRow
                id="rate-pcs-kw"
                label="PCS Unit Rate"
                sublabel={`Default RM 200/kW · Power Conversion System · ${params.bessPowerKw.toLocaleString()} kW`}
                value={financialConfig.bessUnitKwRm}
                min={0}
                max={10000}
                step={25}
                unit="RM/kW"
                onChange={(v) => onChangeFinancialConfig({ bessUnitKwRm: v })}
              />
              <RateNumericRow
                id="rate-pv-kwp"
                label="BESS + Solar PV Rate"
                sublabel={`Default RM 2,800/kWp · ${params.solarPeakKw.toLocaleString()} kWp array`}
                value={financialConfig.pvUnitKwRm}
                min={0}
                max={20000}
                step={100}
                unit="RM/kWp"
                onChange={(v) => onChangeFinancialConfig({ pvUnitKwRm: v })}
              />
            </div>
          </div>

          {/* Section 2: Periodic TNB Tariff Escalation */}
          <div className="pt-3 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#e04400] dark:text-[#ff4d00]">
                02. Periodic TNB Tariff Escalation
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                Y1–{escInterval}: 1.00× · Y{escInterval + 1}–{escInterval * 2}: {multStep1.toFixed(2)}× · Y{escInterval * 2 + 1}+: {multStep2.toFixed(2)}×
              </span>
            </div>
            <div>
              <RateNumericRow
                id="rate-tariff-esc-interval"
                label="Tariff Adjustment Interval (Years)"
                sublabel="Compounded every N years: (1 + r)^floor((t−1)/N)"
                value={financialConfig.tariffEscalationIntervalYears}
                min={1}
                max={30}
                step={1}
                unit="yrs"
                onChange={(v) =>
                  onChangeFinancialConfig({
                    tariffEscalationIntervalYears: Math.max(1, Math.round(v)),
                  })
                }
              />
              <RateNumericRow
                id="rate-tariff-esc-rate"
                label="Tariff Adjustment Rate (%)"
                sublabel="Default 9% step-up per regulatory period"
                value={financialConfig.tariffEscalationRatePct}
                min={0}
                max={100}
                step={0.5}
                precision={1}
                unit="%"
                onChange={(v) => onChangeFinancialConfig({ tariffEscalationRatePct: v })}
              />
            </div>
          </div>

          {/* Section 3: Government Tax Rebates (CA & GITA) */}
          <div className="pt-3 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#e04400] dark:text-[#ff4d00]">
                03. Government Tax Rebates · CA &amp; GITA
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                Yr 7+: 0%
              </span>
            </div>

            <RateNumericRow
              id="rate-ca-y1"
              label="Capital Allowance (CA · Year 1)"
              sublabel={`% of Total CAPEX (${formatRm(activeCapexRm, 0)}) · Yr 2+: 0%`}
              value={financialConfig.caYear1Pct}
              min={0}
              max={100}
              step={1}
              precision={1}
              unit="% CAPEX"
              onChange={(v) => onChangeFinancialConfig({ caYear1Pct: v })}
            />

            <RateNumericRow
              id="rate-gita-base"
              label="Green Investment Tax Allowance (GITA Rate)"
              sublabel={`% of Material Cost (${formatRm(activeMaterialCostRm, 0)}) · Multiplied by Yr 1–6 share`}
              value={gitaBaseRatePct}
              min={0}
              max={100}
              step={1}
              precision={1}
              unit="% MAT"
              onChange={(v) => onChangeFinancialConfig({ gitaBaseRatePct: v })}
            />

            <div className="space-y-1.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <span className="text-[11px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.88)] dark:text-[rgba(242,239,235,0.85)]">
                  GITA Schedule (% Share · Yr 1–6)
                </span>
                <span className="text-[10px] tabular-nums text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.6)]">
                  Share: <strong>{gitaScheduleSumPct.toFixed(0)}%</strong> · Eff.{' '}
                  <strong>
                    {Number.isInteger(gitaEffectiveTotalPct)
                      ? gitaEffectiveTotalPct.toFixed(0)
                      : gitaEffectiveTotalPct.toFixed(1)}
                    %
                  </strong>{' '}
                  ({formatRm(gitaTotalRebateRm, 0)})
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <GitaYearCell
                    key={idx}
                    year={idx + 1}
                    value={gitaSchedule[idx] ?? 0}
                    onChange={(val) => handleGitaYearChange(idx, val)}
                  />
                ))}
              </div>
              <p className="font-mono text-[10px] leading-snug text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.55)]">
                GITA_t = Material Cost ({formatRm(activeMaterialCostRm, 0)}) ×{' '}
                {gitaBaseRatePct.toFixed(1)}% × Schedule_t · Default: 24.0% × (Y1 34%, Y2–Y5 14%,
                Y6 10%, Y7+ 0%).
              </p>
            </div>
          </div>

          {/* Section 4: PV Panel Attenuation */}
          <div className="pt-3 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#e04400] dark:text-[#ff4d00]">
                04. PV Panel Attenuation
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                {(financialConfig.pvAttenuationEnabled ?? true)
                  ? `Y1: ${pvYear1Eff.toFixed(4)}× (${(pvYear1Eff * 100).toFixed(2)}%) · Y${horizonYears}: ${pvHorizonEff.toFixed(4)}× (${(pvHorizonEff * 100).toFixed(2)}%)`
                  : 'Off in Cash Flow (100.00% all years)'}
              </span>
            </div>
            <div>
              <RateNumericRow
                id="rate-pv-atten-y1"
                label="PV 1st Year Attenuation (%)"
                sublabel={`Default 2.0% · Year 1 efficiency = (1 − d₁) = ${pvYear1Eff.toFixed(4)}`}
                value={pvFirstYearAttenPct}
                min={0}
                max={50}
                step={0.1}
                precision={1}
                unit="%"
                onChange={(v) => onChangeFinancialConfig({ pvFirstYearAttenuationPct: v })}
              />
              <RateNumericRow
                id="rate-pv-atten-y2plus"
                label="PV Annual Attenuation Year 2+ (%)"
                sublabel="Default 0.4%/yr · η_t = (1 − d₁) · (1 − d₂+)^(t−1)"
                value={pvAnnualAttenPct}
                min={0}
                max={20}
                step={0.1}
                precision={1}
                unit="%/yr"
                onChange={(v) => onChangeFinancialConfig({ pvAnnualAttenuationPct: v })}
              />
            </div>
          </div>

          {/* Section 5: Utility Bill Adjustments (AFA, SMP & KWTBB) */}
          <div className="pt-3 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#e04400] dark:text-[#ff4d00]">
                05. Utility Bill Adjustments · AFA, SMP &amp; KWTBB
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)]">
                AFA RM {afaRateRmPerKwh.toFixed(3)} · KWTBB {kwtbbRatePct.toFixed(1)}% · SMP RM{' '}
                {smpRateRmPerKwh.toFixed(3)}
              </span>
            </div>
            <div>
              <RateNumericRow
                id="rate-afa-rm-kwh"
                label="AFA (Automatic Fuel Adjustment)"
                sublabel="Default RM 0.000/kWh · Applied across all imported kWh"
                value={afaRateRmPerKwh}
                min={-1}
                max={5}
                step={0.005}
                precision={3}
                unit="RM/kWh"
                onChange={(v) => onChangeFinancialConfig({ afaRateRmPerKwh: v })}
              />
              <RateNumericRow
                id="rate-smp-rm-kwh"
                label="SMP (System Marginal Price)"
                sublabel="Default RM 0.200/kWh · Credited on excess exported energy kWh"
                value={smpRateRmPerKwh}
                min={0}
                max={5}
                step={0.01}
                precision={3}
                unit="RM/kWh"
                onChange={(v) => onChangeFinancialConfig({ smpRateRmPerKwh: v })}
              />
              <RateNumericRow
                id="rate-kwtbb-pct"
                label="KWTBB Rate (%)"
                sublabel="Default 1.6% · Applied to Current Month Usage Charge"
                value={kwtbbRatePct}
                min={0}
                max={20}
                step={0.1}
                precision={1}
                unit="%"
                onChange={(v) => onChangeFinancialConfig({ kwtbbRatePct: v })}
              />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-2.5 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] bg-black/[0.025] dark:bg-white/[0.02] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.1)] hover:bg-[rgba(17,17,19,0.16)] dark:hover:bg-[rgba(242,239,235,0.18)] text-[#111113] dark:text-[#f2efeb] font-mono text-[10.5px] uppercase tracking-[0.06em] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 bg-[#ff4d00] hover:bg-[#e04400] text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
