import {
  AutoSizeScope,
  DT_HOURS,
  DaySimulationResult,
  SimulationParams,
  isFullDayPeakWindow,
} from './bessEngine';

export type TnbTariffId =
  | 'tnb_lv_general'
  | 'tnb_lv_tou'
  | 'tnb_mv_general'
  | 'tnb_mv_tou'
  | 'tnb_hv_general'
  | 'tnb_hv_tou'
  | 'custom';

export type TariffVoltageLevel = 'LV' | 'MV' | 'HV' | 'CUSTOM';
export type TariffChargeUnit = 'rm_per_kw' | 'sen_per_kwh';
export type CapexPresetId = 'bess' | 'hybrid' | 'turnkey' | 'custom';
export type OmMode = 'pct_capex' | 'fixed_rm';
export type SavingsBasis = 'pv_bess' | 'bess_only';

export interface TnbTariffSchedule {
  id: TnbTariffId;
  shortLabel: string;
  label: string;
  voltageLevel: TariffVoltageLevel;
  isTou: boolean;
  peakEnergySenPerKwh: number;
  offPeakEnergySenPerKwh: number;
  capacityValue: number;
  capacityUnit: TariffChargeUnit;
  networkValue: number;
  networkUnit: TariffChargeUnit;
  retailRmPerMonth: number;
  mdScope: 'peak_only' | 'all_hours';
  supportsEei: boolean;
  effectiveNote: string;
}

export interface CustomTariffRates {
  peakEnergySenPerKwh: number;
  offPeakEnergySenPerKwh: number;
  capacityValue: number;
  capacityUnit: TariffChargeUnit;
  networkValue: number;
  networkUnit: TariffChargeUnit;
  retailRmPerMonth: number;
  mdScope: 'peak_only' | 'all_hours';
}

export interface FinancialConfig {
  capexPreset: CapexPresetId;
  manualCapexRm: number;
  autoScalePresetCapex: boolean;
  materialCostAutoScale: boolean;
  materialCostPctOfCapex: number;
  manualMaterialCostRm: number;
  bessUnitKwhRm: number;
  bessUnitKwRm: number;
  pvUnitKwRm: number;
  turnkeyMultiplier: number;
  omMode: OmMode;
  omPctOfCapex: number;
  omFixedRmPerYear: number;
  operatingDaysPerYear: number;
  horizonYears: number;
  tariffId: TnbTariffId;
  lvEeiEnabled: boolean;
  savingsBasis: SavingsBasis;
  tariffEscalationEnabled: boolean;
  tariffEscalationIntervalYears: number;
  tariffEscalationRatePct: number;
  caRebateEnabled: boolean;
  caYear1Pct: number;
  gitaRebateEnabled: boolean;
  gitaBaseRatePct: number;
  gitaSchedulePct: [number, number, number, number, number, number];
  pvAttenuationEnabled: boolean;
  pvFirstYearAttenuationPct: number;
  pvAnnualAttenuationPct: number;
  afaRateRmPerKwh: number;
  smpRateRmPerKwh: number;
  kwtbbRatePct: number;
  customTariff: CustomTariffRates;
}

export interface TariffBillBreakdown {
  peakEnergyKwh: number;
  offPeakEnergyKwh: number;
  totalEnergyKwh: number;
  billingMdKw: number;
  peakEnergyRm: number;
  offPeakEnergyRm: number;
  afaRateRmPerKwh: number;
  afaChargeRm: number;
  capacityChargeRm: number;
  networkChargeRm: number;
  retailChargeRm: number;
  eeiDiscountRm: number;
  currentMonthUsageChargeRm: number;
  kwtbbRatePct: number;
  kwtbbChargeRm: number;
  excessPeakEnergyKwh: number;
  excessOffPeakEnergyKwh: number;
  totalExcessEnergyKwh: number;
  excessPeakCreditRm: number;
  excessOffPeakCreditRm: number;
  smpRateRmPerKwh: number;
  smpCreditRm: number;
  totalBillRm: number;
}

export interface CashFlowYearRow {
  year: number;
  tariffMultiplier: number;
  pvEfficiencyFactor: number;
  annualPvGenerationKwh: number;
  grossSavingsRm: number;
  omCostRm: number;
  caRebateRm: number;
  gitaRebateRm: number;
  totalTaxRebateRm: number;
  netCashFlowRm: number;
  cumulativeCashFlowRm: number;
  roiPct: number;
}

export interface YearlyBillDecomposition {
  year: number;
  tariffMultiplier: number;
  pvEfficiencyFactor: number;
  annualPvGenerationKwh: number;
  effectiveTariff: TnbTariffSchedule;
  baselineMonthlyBill: TariffBillBreakdown;
  postMonthlyBill: TariffBillBreakdown;
  monthlyDemandSavingsRm: number;
  monthlyEnergySavingsRm: number;
  monthlyPvOffsetSavingsRm: number;
  monthlyBessArbitrageSavingsRm: number;
  monthlyNetBillSavingsRm: number;
  billReductionPct: number;
  annualDemandSavingsRm: number;
  annualEnergySavingsRm: number;
  grossAnnualSavingsRm: number;
}

export interface FinancialAnalysisResult {
  activeTariff: TnbTariffSchedule;
  capexRm: number;
  capexPerKwhRm: number;
  materialCostRm: number;
  evaluatedDaysCount: number;
  avgMonthlyDays: number;
  unattenuatedAnnualPvKwh: number;
  year1PvEfficiencyFactor: number;
  horizonEndPvEfficiencyFactor: number;
  mdBeforeKw: number;
  mdAfterKw: number;
  mdReductionKw: number;
  baselineMonthlyBill: TariffBillBreakdown;
  postMonthlyBill: TariffBillBreakdown;
  monthlyDemandSavingsRm: number;
  monthlyEnergySavingsRm: number;
  monthlyPvOffsetSavingsRm: number;
  monthlyBessArbitrageSavingsRm: number;
  monthlyNetBillSavingsRm: number;
  billReductionPct: number;
  annualDemandSavingsRm: number;
  annualEnergySavingsRm: number;
  grossAnnualSavingsRm: number;
  annualOmCostRm: number;
  netAnnualSavingsRm: number;
  avgAnnualGrossSavingsRm: number;
  avgAnnualNetCashFlowRm: number;
  totalHorizonGrossSavingsRm: number;
  totalHorizonOmCostRm: number;
  totalCaRebateRm: number;
  totalGitaRebateRm: number;
  totalTaxRebatesRm: number;
  gitaTotalPct: number;
  simplePaybackYears: number | null;
  breakEvenYearNumber: number | null;
  cumulativeNetProfitRm: number;
  cumulativeRoiPct: number;
  annualizedRoiPct: number;
  irrPct: number | null;
  cashFlowTimeline: CashFlowYearRow[];
  yearlyBillDecompositions: YearlyBillDecomposition[];
  isFullDayWindowForTou: boolean;
}

export const TNB_TARIFF_SCHEDULES: TnbTariffSchedule[] = [
  {
    id: 'tnb_lv_general',
    shortLabel: 'LV General',
    label: 'Non-Domestic LV · General Tariff',
    voltageLevel: 'LV',
    isTou: false,
    peakEnergySenPerKwh: 27.03,
    offPeakEnergySenPerKwh: 27.03,
    capacityValue: 8.83,
    capacityUnit: 'sen_per_kwh',
    networkValue: 14.82,
    networkUnit: 'sen_per_kwh',
    retailRmPerMonth: 20.0,
    mdScope: 'all_hours',
    supportsEei: true,
    effectiveNote: 'Effective 1 Jul 2025 · Flat energy + volumetric capacity/network',
  },
  {
    id: 'tnb_lv_tou',
    shortLabel: 'LV ToU',
    label: 'Non-Domestic LV · Time-of-Use (ToU)',
    voltageLevel: 'LV',
    isTou: true,
    peakEnergySenPerKwh: 28.52,
    offPeakEnergySenPerKwh: 24.43,
    capacityValue: 8.83,
    capacityUnit: 'sen_per_kwh',
    networkValue: 14.82,
    networkUnit: 'sen_per_kwh',
    retailRmPerMonth: 20.0,
    mdScope: 'peak_only',
    supportsEei: false,
    effectiveNote: 'Effective 1 Jul 2025 · ToU energy + volumetric capacity/network',
  },
  {
    id: 'tnb_mv_general',
    shortLabel: 'MV General',
    label: 'Non-Domestic MV · General Tariff',
    voltageLevel: 'MV',
    isTou: false,
    peakEnergySenPerKwh: 29.83,
    offPeakEnergySenPerKwh: 29.83,
    capacityValue: 29.43,
    capacityUnit: 'rm_per_kw',
    networkValue: 59.84,
    networkUnit: 'rm_per_kw',
    retailRmPerMonth: 200.0,
    mdScope: 'all_hours',
    supportsEei: false,
    effectiveNote: 'Effective 1 Jul 2025 · 24h MD RM 89.27/kW-mo',
  },
  {
    id: 'tnb_mv_tou',
    shortLabel: 'MV ToU',
    label: 'Non-Domestic MV · Time-of-Use (ToU)',
    voltageLevel: 'MV',
    isTou: true,
    peakEnergySenPerKwh: 31.32,
    offPeakEnergySenPerKwh: 27.23,
    capacityValue: 30.19,
    capacityUnit: 'rm_per_kw',
    networkValue: 66.87,
    networkUnit: 'rm_per_kw',
    retailRmPerMonth: 200.0,
    mdScope: 'peak_only',
    supportsEei: false,
    effectiveNote: 'Effective 1 Jul 2025 · Peak MD RM 97.06/kW-mo',
  },
  {
    id: 'tnb_hv_general',
    shortLabel: 'HV General',
    label: 'Non-Domestic HV · General Tariff',
    voltageLevel: 'HV',
    isTou: false,
    peakEnergySenPerKwh: 43.03,
    offPeakEnergySenPerKwh: 43.03,
    capacityValue: 16.68,
    capacityUnit: 'rm_per_kw',
    networkValue: 14.53,
    networkUnit: 'rm_per_kw',
    retailRmPerMonth: 250.0,
    mdScope: 'all_hours',
    supportsEei: false,
    effectiveNote: 'Effective 1 Jul 2025 · 24h MD RM 31.21/kW-mo',
  },
  {
    id: 'tnb_hv_tou',
    shortLabel: 'HV ToU',
    label: 'Non-Domestic HV · Time-of-Use (ToU)',
    voltageLevel: 'HV',
    isTou: true,
    peakEnergySenPerKwh: 44.52,
    offPeakEnergySenPerKwh: 40.43,
    capacityValue: 21.76,
    capacityUnit: 'rm_per_kw',
    networkValue: 23.06,
    networkUnit: 'rm_per_kw',
    retailRmPerMonth: 250.0,
    mdScope: 'peak_only',
    supportsEei: false,
    effectiveNote: 'Effective 1 Jul 2025 · Peak MD RM 44.82/kW-mo',
  },
];

export const CAPEX_PRESET_META: Array<{
  id: CapexPresetId;
  label: string;
  desc: string;
}> = [
  {
    id: 'bess',
    label: 'BESS',
    desc: 'BESS + PCS only (RM 1,000/kWh + RM 200/kW)',
  },
  {
    id: 'hybrid',
    label: 'Hybrid',
    desc: 'BESS + Solar PV array (+RM 2,800/kWp)',
  },
  {
    id: 'turnkey',
    label: 'Turnkey',
    desc: 'Hybrid + 18% EPC, switchgear & EMS commissioning',
  },
  {
    id: 'custom',
    label: 'Custom',
    desc: 'Manual user-defined CAPEX investment (RM)',
  },
];

export const DEFAULT_CUSTOM_TARIFF: CustomTariffRates = {
  peakEnergySenPerKwh: 31.32,
  offPeakEnergySenPerKwh: 27.23,
  capacityValue: 30.19,
  capacityUnit: 'rm_per_kw',
  networkValue: 66.87,
  networkUnit: 'rm_per_kw',
  retailRmPerMonth: 200.0,
  mdScope: 'peak_only',
};

export const DEFAULT_GITA_SCHEDULE_PCT: [number, number, number, number, number, number] = [
  34, 14, 14, 14, 14, 10,
];

export const DEFAULT_FINANCIAL_CONFIG: FinancialConfig = {
  capexPreset: 'hybrid',
  manualCapexRm: 4056000,
  autoScalePresetCapex: true,
  materialCostAutoScale: true,
  materialCostPctOfCapex: 70,
  manualMaterialCostRm: 2839200,
  bessUnitKwhRm: 1000,
  bessUnitKwRm: 200,
  pvUnitKwRm: 2800,
  turnkeyMultiplier: 1.18,
  omMode: 'pct_capex',
  omPctOfCapex: 1.5,
  omFixedRmPerYear: 45000,
  operatingDaysPerYear: 365,
  horizonYears: 30,
  tariffId: 'tnb_mv_tou',
  lvEeiEnabled: false,
  savingsBasis: 'pv_bess',
  tariffEscalationEnabled: true,
  tariffEscalationIntervalYears: 3,
  tariffEscalationRatePct: 9,
  caRebateEnabled: true,
  caYear1Pct: 24,
  gitaRebateEnabled: true,
  gitaBaseRatePct: 24,
  gitaSchedulePct: [...DEFAULT_GITA_SCHEDULE_PCT],
  pvAttenuationEnabled: true,
  pvFirstYearAttenuationPct: 2.0,
  pvAnnualAttenuationPct: 0.4,
  afaRateRmPerKwh: 0.0,
  smpRateRmPerKwh: 0.2,
  kwtbbRatePct: 1.6,
  customTariff: { ...DEFAULT_CUSTOM_TARIFF },
};

export function computeMaterialCostRm(capexRm: number, config: FinancialConfig): number {
  if (config.materialCostAutoScale) {
    const pct = Math.max(0, Math.min(100, config.materialCostPctOfCapex));
    return Math.round(capexRm * (pct / 100));
  }
  return Math.max(0, config.manualMaterialCostRm);
}

export function computeTariffEscalationMultiplier(
  year: number,
  intervalYears: number,
  ratePct: number
): number {
  if (year <= 1) return 1;
  const safeInterval = Math.max(1, Math.round(intervalYears));
  const safeRate = Math.max(0, ratePct) / 100;
  const steps = Math.floor((year - 1) / safeInterval);
  return Math.pow(1 + safeRate, steps);
}

export function computePvEfficiencyFactor(
  year: number,
  firstYearAttenuationPct: number,
  annualAttenuationPct: number
): number {
  if (year <= 0) return 1;
  const d1 = Math.max(0, Math.min(100, firstYearAttenuationPct)) / 100;
  const d2 = Math.max(0, Math.min(100, annualAttenuationPct)) / 100;
  return Math.max(0, (1 - d1) * Math.pow(1 - d2, year - 1));
}

export function computeIrrPct(
  cashFlows: number[],
  capexRm: number,
  cumulativeNetProfitRm: number
): number | null {
  if (cashFlows.length < 2 || capexRm <= 0) return null;
  const hasPositiveInflow = cashFlows.slice(1).some((cf) => cf > 0);
  if (!hasPositiveInflow) return null;

  let running = cashFlows[0] ?? 0;
  let maxCumulative = -Infinity;
  for (let t = 1; t < cashFlows.length; t++) {
    running += cashFlows[t] ?? 0;
    if (running > maxCumulative) maxCumulative = running;
  }
  if (maxCumulative <= 0 || cumulativeNetProfitRm <= 0) {
    return null;
  }

  const npv = (rate: number): number => {
    let total = 0;
    for (let t = 0; t < cashFlows.length; t++) {
      total += (cashFlows[t] ?? 0) / Math.pow(1 + rate, t);
    }
    return total;
  };

  let low = 0;
  let high = 0.5;
  while (npv(high) > 0 && high < 100) {
    low = high;
    high *= 2;
  }
  if (npv(high) > 0) {
    return null;
  }

  for (let iter = 0; iter < 90; iter++) {
    const mid = (low + high) / 2;
    const val = npv(mid);
    if (Math.abs(val) < 1e-7) {
      return mid * 100;
    }
    if (val > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return ((low + high) / 2) * 100;
}

export function computePresetCapexRm(
  preset: CapexPresetId,
  params: SimulationParams,
  config: Pick<
    FinancialConfig,
    'bessUnitKwhRm' | 'bessUnitKwRm' | 'pvUnitKwRm' | 'turnkeyMultiplier' | 'manualCapexRm'
  >
): number {
  const bessCost =
    params.bessCapacityKwh * config.bessUnitKwhRm + params.bessPowerKw * config.bessUnitKwRm;
  const pvCost = params.solarPeakKw * config.pvUnitKwRm;

  if (preset === 'bess') {
    return Math.round(bessCost / 1000) * 1000;
  }
  if (preset === 'hybrid') {
    return Math.round((bessCost + pvCost) / 1000) * 1000;
  }
  if (preset === 'turnkey') {
    return Math.round(((bessCost + pvCost) * config.turnkeyMultiplier) / 1000) * 1000;
  }
  return Math.max(0, config.manualCapexRm);
}

export function resolveActiveTariff(config: FinancialConfig): TnbTariffSchedule {
  if (config.tariffId === 'custom') {
    const c = config.customTariff;
    const isTou =
      Math.abs(c.peakEnergySenPerKwh - c.offPeakEnergySenPerKwh) > 0.001 ||
      c.mdScope === 'peak_only';
    return {
      id: 'custom',
      shortLabel: 'Custom',
      label: 'Custom Utility Tariff',
      voltageLevel: 'CUSTOM',
      isTou,
      peakEnergySenPerKwh: Math.max(0, c.peakEnergySenPerKwh),
      offPeakEnergySenPerKwh: Math.max(0, c.offPeakEnergySenPerKwh),
      capacityValue: Math.max(0, c.capacityValue),
      capacityUnit: c.capacityUnit,
      networkValue: Math.max(0, c.networkValue),
      networkUnit: c.networkUnit,
      retailRmPerMonth: Math.max(0, c.retailRmPerMonth),
      mdScope: c.mdScope,
      supportsEei: false,
      effectiveNote: 'User-defined energy, capacity, network & retail rates',
    };
  }

  return (
    TNB_TARIFF_SCHEDULES.find((t) => t.id === config.tariffId) ?? TNB_TARIFF_SCHEDULES[3]
  );
}

function computeBillFromMonthlyQuantities(
  peakEnergyKwh: number,
  offPeakEnergyKwh: number,
  excessPeakEnergyKwh: number,
  excessOffPeakEnergyKwh: number,
  billingMdKw: number,
  tariff: TnbTariffSchedule,
  eeiEnabled: boolean,
  afaRateRmPerKwh: number,
  smpRateRmPerKwh: number,
  kwtbbRatePct: number
): TariffBillBreakdown {
  const totalEnergyKwh = peakEnergyKwh + offPeakEnergyKwh;
  const peakEnergyRm = peakEnergyKwh * (tariff.peakEnergySenPerKwh / 100);
  const offPeakEnergyRm = offPeakEnergyKwh * (tariff.offPeakEnergySenPerKwh / 100);
  const afaChargeRm = totalEnergyKwh * afaRateRmPerKwh;

  const capacityChargeRm =
    tariff.capacityUnit === 'rm_per_kw'
      ? billingMdKw * tariff.capacityValue
      : totalEnergyKwh * (tariff.capacityValue / 100);

  const networkChargeRm =
    tariff.networkUnit === 'rm_per_kw'
      ? billingMdKw * tariff.networkValue
      : totalEnergyKwh * (tariff.networkValue / 100);

  const retailChargeRm = tariff.retailRmPerMonth;

  // TNB LV General Energy Efficiency Incentive: -11.00 sen/kWh for 1–200 kWh/month
  const eeiDiscountRm =
    tariff.supportsEei && eeiEnabled
      ? Math.min(200, Math.max(0, totalEnergyKwh)) * 0.11
      : 0;

  const currentMonthUsageChargeRm = Math.max(
    0,
    peakEnergyRm +
      offPeakEnergyRm +
      afaChargeRm +
      capacityChargeRm +
      networkChargeRm +
      retailChargeRm -
      eeiDiscountRm
  );

  const safeKwtbbRatePct = Math.max(0, kwtbbRatePct);
  const kwtbbChargeRm = currentMonthUsageChargeRm * (safeKwtbbRatePct / 100);

  const safeSmpRate = Math.max(0, smpRateRmPerKwh);
  const totalExcessEnergyKwh = excessPeakEnergyKwh + excessOffPeakEnergyKwh;
  const excessPeakCreditRm = excessPeakEnergyKwh * (tariff.peakEnergySenPerKwh / 100);
  const excessOffPeakCreditRm = excessOffPeakEnergyKwh * (tariff.offPeakEnergySenPerKwh / 100);
  const smpCreditRm = totalExcessEnergyKwh * safeSmpRate;

  const totalBillRm = Math.max(
    0,
    currentMonthUsageChargeRm +
      kwtbbChargeRm -
      excessPeakCreditRm -
      excessOffPeakCreditRm -
      smpCreditRm
  );

  return {
    peakEnergyKwh,
    offPeakEnergyKwh,
    totalEnergyKwh,
    billingMdKw,
    peakEnergyRm,
    offPeakEnergyRm,
    afaRateRmPerKwh,
    afaChargeRm,
    capacityChargeRm,
    networkChargeRm,
    retailChargeRm,
    eeiDiscountRm,
    currentMonthUsageChargeRm,
    kwtbbRatePct: safeKwtbbRatePct,
    kwtbbChargeRm,
    excessPeakEnergyKwh,
    excessOffPeakEnergyKwh,
    totalExcessEnergyKwh,
    excessPeakCreditRm,
    excessOffPeakCreditRm,
    smpRateRmPerKwh: safeSmpRate,
    smpCreditRm,
    totalBillRm,
  };
}

export function calculateFinancialAnalysis(
  dayResults: DaySimulationResult[],
  params: SimulationParams,
  autoSizeScope: AutoSizeScope,
  activeDayIndex: number,
  config: FinancialConfig
): FinancialAnalysisResult {
  const activeTariff = resolveActiveTariff(config);
  const safeDays = dayResults.length > 0 ? dayResults : [];
  const safeActiveIdx = Math.max(0, Math.min(safeDays.length - 1, activeDayIndex));
  const evalDays =
    autoSizeScope === 'active_day' && safeDays.length > 0
      ? [safeDays[safeActiveIdx]]
      : safeDays;

  const evaluatedDaysCount = Math.max(1, evalDays.length);
  const operatingDays = Math.max(1, Math.min(366, Math.round(config.operatingDaysPerYear)));
  const avgMonthlyDays = operatingDays / 12;
  const horizonYears = Math.max(1, Math.min(99, Math.round(config.horizonYears)));

  const capexRm =
    config.capexPreset !== 'custom'
      ? computePresetCapexRm(config.capexPreset, params, config)
      : Math.max(0, config.manualCapexRm);

  const capexPerKwhRm = params.bessCapacityKwh > 0 ? capexRm / params.bessCapacityKwh : 0;
  const materialCostRm = computeMaterialCostRm(capexRm, config);

  let mdBeforeKw = 0;
  let mdAfterKw = 0;
  let sumUnattenuatedPvKwh = 0;

  const usePeakMdOnly = activeTariff.mdScope === 'peak_only';

  for (const day of evalDays) {
    for (const row of day.output.intervals) {
      const baseKw =
        config.savingsBasis === 'bess_only'
          ? Math.max(0, row.netBeforeKw)
          : Math.max(0, row.loadKw);
      const afterKw = Math.max(0, row.netAfterKw);

      sumUnattenuatedPvKwh += Math.max(0, row.pvKw) * DT_HOURS;

      const mdEligible = !usePeakMdOnly || row.inPeakPeriod;
      if (mdEligible) {
        if (baseKw > mdBeforeKw) mdBeforeKw = baseKw;
        if (afterKw > mdAfterKw) mdAfterKw = afterKw;
      }
    }
  }

  const unattenuatedAnnualPvKwh =
    (sumUnattenuatedPvKwh / evaluatedDaysCount) * operatingDays;

  const mdReductionKw = mdBeforeKw - mdAfterKw;

  const computeMonthlyEnergiesForPvEfficiency = (pvEff: number) => {
    let sumBasePeakKwh = 0;
    let sumBaseOffPeakKwh = 0;
    let sumBaseExcessPeakKwh = 0;
    let sumBaseExcessOffPeakKwh = 0;
    let sumMidPeakKwh = 0;
    let sumMidOffPeakKwh = 0;
    let sumMidExcessPeakKwh = 0;
    let sumMidExcessOffPeakKwh = 0;
    let sumAfterPeakKwh = 0;
    let sumAfterOffPeakKwh = 0;
    let sumAfterExcessPeakKwh = 0;
    let sumAfterExcessOffPeakKwh = 0;

    for (const day of evalDays) {
      for (const row of day.output.intervals) {
        const effPvKw = Math.max(0, row.pvKw) * pvEff;
        const netBeforeEffKw = row.loadKw - effPvKw;
        const netAfterEffKw = netBeforeEffKw + row.bessKw;

        const baseKw =
          config.savingsBasis === 'bess_only'
            ? Math.max(0, netBeforeEffKw)
            : Math.max(0, row.loadKw);
        const baseExportKw =
          config.savingsBasis === 'bess_only' ? Math.max(0, -netBeforeEffKw) : 0;

        const midKw = Math.max(0, netBeforeEffKw);
        const midExportKw = Math.max(0, -netBeforeEffKw);

        const afterKw = Math.max(0, netAfterEffKw);
        const afterExportKw = Math.max(0, -netAfterEffKw);

        const isPeakSlot = activeTariff.isTou ? row.inPeakPeriod : false;

        if (isPeakSlot) {
          sumBasePeakKwh += baseKw * DT_HOURS;
          sumBaseExcessPeakKwh += baseExportKw * DT_HOURS;
          sumMidPeakKwh += midKw * DT_HOURS;
          sumMidExcessPeakKwh += midExportKw * DT_HOURS;
          sumAfterPeakKwh += afterKw * DT_HOURS;
          sumAfterExcessPeakKwh += afterExportKw * DT_HOURS;
        } else {
          sumBaseOffPeakKwh += baseKw * DT_HOURS;
          sumBaseExcessOffPeakKwh += baseExportKw * DT_HOURS;
          sumMidOffPeakKwh += midKw * DT_HOURS;
          sumMidExcessOffPeakKwh += midExportKw * DT_HOURS;
          sumAfterOffPeakKwh += afterKw * DT_HOURS;
          sumAfterExcessOffPeakKwh += afterExportKw * DT_HOURS;
        }
      }
    }

    return {
      monthlyBasePeakKwh: (sumBasePeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyBaseOffPeakKwh: (sumBaseOffPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyBaseExcessPeakKwh: (sumBaseExcessPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyBaseExcessOffPeakKwh:
        (sumBaseExcessOffPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyMidPeakKwh: (sumMidPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyMidOffPeakKwh: (sumMidOffPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyMidExcessPeakKwh: (sumMidExcessPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyMidExcessOffPeakKwh:
        (sumMidExcessOffPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyAfterPeakKwh: (sumAfterPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyAfterOffPeakKwh: (sumAfterOffPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyAfterExcessPeakKwh: (sumAfterExcessPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
      monthlyAfterExcessOffPeakKwh:
        (sumAfterExcessOffPeakKwh / evaluatedDaysCount) * avgMonthlyDays,
    };
  };

  const annualOmCostRm =
    config.omMode === 'pct_capex'
      ? capexRm * (Math.max(0, config.omPctOfCapex) / 100)
      : Math.max(0, config.omFixedRmPerYear);

  const escalationEnabled = config.tariffEscalationEnabled ?? true;
  const caEnabled = config.caRebateEnabled ?? true;
  const gitaEnabled = config.gitaRebateEnabled ?? true;

  const escalationInterval = Math.max(1, Math.round(config.tariffEscalationIntervalYears || 3));
  const escalationRatePct = escalationEnabled
    ? Math.max(0, config.tariffEscalationRatePct ?? 0)
    : 0;
  const caYear1Pct = caEnabled ? Math.max(0, config.caYear1Pct ?? 0) : 0;
  const gitaBaseRatePct = gitaEnabled
    ? Math.max(0, config.gitaBaseRatePct ?? DEFAULT_FINANCIAL_CONFIG.gitaBaseRatePct)
    : 0;
  const rawGitaSchedule = config.gitaSchedulePct ?? DEFAULT_GITA_SCHEDULE_PCT;
  const gitaSchedule: [number, number, number, number, number, number] = gitaEnabled
    ? [
        rawGitaSchedule[0] ?? 0,
        rawGitaSchedule[1] ?? 0,
        rawGitaSchedule[2] ?? 0,
        rawGitaSchedule[3] ?? 0,
        rawGitaSchedule[4] ?? 0,
        rawGitaSchedule[5] ?? 0,
      ]
    : [0, 0, 0, 0, 0, 0];
  const gitaScheduleTotalPct = gitaSchedule.reduce((sum, p) => sum + Math.max(0, p), 0);
  const gitaTotalPct = (gitaBaseRatePct * gitaScheduleTotalPct) / 100;

  const pvAttenuationEnabled = config.pvAttenuationEnabled ?? true;
  const pvFirstYearAttenuationPct = pvAttenuationEnabled
    ? config.pvFirstYearAttenuationPct ?? DEFAULT_FINANCIAL_CONFIG.pvFirstYearAttenuationPct
    : 0;
  const pvAnnualAttenuationPct = pvAttenuationEnabled
    ? config.pvAnnualAttenuationPct ?? DEFAULT_FINANCIAL_CONFIG.pvAnnualAttenuationPct
    : 0;

  const afaRateRmPerKwh =
    config.afaRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.afaRateRmPerKwh;
  const smpRateRmPerKwh = Math.max(
    0,
    config.smpRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.smpRateRmPerKwh
  );
  const kwtbbRatePct = Math.max(
    0,
    config.kwtbbRatePct ?? DEFAULT_FINANCIAL_CONFIG.kwtbbRatePct
  );

  const buildDecompositionForYear = (year: number): YearlyBillDecomposition => {
    const multiplier = computeTariffEscalationMultiplier(
      year,
      escalationInterval,
      escalationRatePct
    );
    const pvEfficiencyFactor = computePvEfficiencyFactor(
      year,
      pvFirstYearAttenuationPct,
      pvAnnualAttenuationPct
    );
    const annualPvGenerationKwh = unattenuatedAnnualPvKwh * pvEfficiencyFactor;

    const isBase = Math.abs(multiplier - 1) < 1e-9;
    const effectiveTariff: TnbTariffSchedule = isBase
      ? activeTariff
      : {
          ...activeTariff,
          peakEnergySenPerKwh: activeTariff.peakEnergySenPerKwh * multiplier,
          offPeakEnergySenPerKwh: activeTariff.offPeakEnergySenPerKwh * multiplier,
          capacityValue: activeTariff.capacityValue * multiplier,
          networkValue: activeTariff.networkValue * multiplier,
        };

    const {
      monthlyBasePeakKwh,
      monthlyBaseOffPeakKwh,
      monthlyBaseExcessPeakKwh,
      monthlyBaseExcessOffPeakKwh,
      monthlyMidPeakKwh,
      monthlyMidOffPeakKwh,
      monthlyMidExcessPeakKwh,
      monthlyMidExcessOffPeakKwh,
      monthlyAfterPeakKwh,
      monthlyAfterOffPeakKwh,
      monthlyAfterExcessPeakKwh,
      monthlyAfterExcessOffPeakKwh,
    } = computeMonthlyEnergiesForPvEfficiency(pvEfficiencyFactor);

    const escBase = computeBillFromMonthlyQuantities(
      monthlyBasePeakKwh,
      monthlyBaseOffPeakKwh,
      monthlyBaseExcessPeakKwh,
      monthlyBaseExcessOffPeakKwh,
      mdBeforeKw,
      effectiveTariff,
      config.lvEeiEnabled,
      afaRateRmPerKwh,
      smpRateRmPerKwh,
      kwtbbRatePct
    );
    const escMid = computeBillFromMonthlyQuantities(
      monthlyMidPeakKwh,
      monthlyMidOffPeakKwh,
      monthlyMidExcessPeakKwh,
      monthlyMidExcessOffPeakKwh,
      mdAfterKw,
      effectiveTariff,
      config.lvEeiEnabled,
      afaRateRmPerKwh,
      smpRateRmPerKwh,
      kwtbbRatePct
    );
    const escPost = computeBillFromMonthlyQuantities(
      monthlyAfterPeakKwh,
      monthlyAfterOffPeakKwh,
      monthlyAfterExcessPeakKwh,
      monthlyAfterExcessOffPeakKwh,
      mdAfterKw,
      effectiveTariff,
      config.lvEeiEnabled,
      afaRateRmPerKwh,
      smpRateRmPerKwh,
      kwtbbRatePct
    );

    const escDemandRateRmPerKw =
      (effectiveTariff.capacityUnit === 'rm_per_kw' ? effectiveTariff.capacityValue : 0) +
      (effectiveTariff.networkUnit === 'rm_per_kw' ? effectiveTariff.networkValue : 0);

    const kwtbbMultiplier = 1 + kwtbbRatePct / 100;
    const yrMonthlyDemandSavingsRm = mdReductionKw * escDemandRateRmPerKw * kwtbbMultiplier;

    const escBaseEnergySub =
      escBase.totalBillRm -
      (escBase.billingMdKw * escDemandRateRmPerKw + escBase.retailChargeRm) * kwtbbMultiplier;
    const escMidEnergySub =
      escMid.totalBillRm -
      (escMid.billingMdKw * escDemandRateRmPerKw + escMid.retailChargeRm) * kwtbbMultiplier;

    const yrMonthlyNetBillSavingsRm = escBase.totalBillRm - escPost.totalBillRm;
    const yrMonthlyPvOffsetSavingsRm =
      config.savingsBasis === 'bess_only' ? 0 : escBaseEnergySub - escMidEnergySub;
    const yrMonthlyBessArbitrageSavingsRm =
      yrMonthlyNetBillSavingsRm - yrMonthlyDemandSavingsRm - yrMonthlyPvOffsetSavingsRm;
    const yrMonthlyEnergySavingsRm = yrMonthlyPvOffsetSavingsRm + yrMonthlyBessArbitrageSavingsRm;

    const yrBillReductionPct =
      escBase.totalBillRm > 0 ? (yrMonthlyNetBillSavingsRm / escBase.totalBillRm) * 100 : 0;

    const yrAnnualDemandSavingsRm = yrMonthlyDemandSavingsRm * 12;
    const yrAnnualEnergySavingsRm = yrMonthlyEnergySavingsRm * 12;
    const yrGrossAnnualSavingsRm = yrMonthlyNetBillSavingsRm * 12;

    return {
      year,
      tariffMultiplier: multiplier,
      pvEfficiencyFactor,
      annualPvGenerationKwh,
      effectiveTariff,
      baselineMonthlyBill: escBase,
      postMonthlyBill: escPost,
      monthlyDemandSavingsRm: yrMonthlyDemandSavingsRm,
      monthlyEnergySavingsRm: yrMonthlyEnergySavingsRm,
      monthlyPvOffsetSavingsRm: yrMonthlyPvOffsetSavingsRm,
      monthlyBessArbitrageSavingsRm: yrMonthlyBessArbitrageSavingsRm,
      monthlyNetBillSavingsRm: yrMonthlyNetBillSavingsRm,
      billReductionPct: yrBillReductionPct,
      annualDemandSavingsRm: yrAnnualDemandSavingsRm,
      annualEnergySavingsRm: yrAnnualEnergySavingsRm,
      grossAnnualSavingsRm: yrGrossAnnualSavingsRm,
    };
  };

  const cashFlowTimeline: CashFlowYearRow[] = [];
  let cumulative = -capexRm;
  cashFlowTimeline.push({
    year: 0,
    tariffMultiplier: 1,
    pvEfficiencyFactor: 1,
    annualPvGenerationKwh: unattenuatedAnnualPvKwh,
    grossSavingsRm: 0,
    omCostRm: 0,
    caRebateRm: 0,
    gitaRebateRm: 0,
    totalTaxRebateRm: 0,
    netCashFlowRm: -capexRm,
    cumulativeCashFlowRm: cumulative,
    roiPct: capexRm > 0 ? -100 : 0,
  });

  let totalHorizonGrossSavingsRm = 0;
  let totalHorizonOmCostRm = 0;
  let totalCaRebateRm = 0;
  let totalGitaRebateRm = 0;
  let simplePaybackYears: number | null = capexRm <= 0 ? 0 : null;
  let breakEvenYearNumber: number | null = capexRm <= 0 ? 0 : null;

  const yearlyBillDecompositions: YearlyBillDecomposition[] = [];
  const maxPaybackScanYears = Math.max(horizonYears, 50);
  let cumulativeNetProfitRm = -capexRm;

  for (let y = 1; y <= maxPaybackScanYears; y++) {
    const decomp = buildDecompositionForYear(y);
    const multiplier = decomp.tariffMultiplier;
    const grossRm = decomp.grossAnnualSavingsRm;
    const caRebateRm = y === 1 ? capexRm * (caYear1Pct / 100) : 0;
    const gitaSharePct = y >= 1 && y <= 6 ? Math.max(0, gitaSchedule[y - 1] ?? 0) : 0;
    const gitaRebateRm = materialCostRm * (gitaBaseRatePct / 100) * (gitaSharePct / 100);
    const totalTaxRebateRm = caRebateRm + gitaRebateRm;
    const netCashFlowRm = grossRm - annualOmCostRm + totalTaxRebateRm;

    const prevCumulative = cumulative;
    cumulative += netCashFlowRm;

    if (
      capexRm > 0 &&
      simplePaybackYears === null &&
      cumulative >= 0 &&
      netCashFlowRm > 1e-6
    ) {
      simplePaybackYears = y - 1 + Math.max(0, -prevCumulative) / netCashFlowRm;
      if (y <= horizonYears) {
        breakEvenYearNumber = y;
      }
    }

    if (y <= horizonYears) {
      yearlyBillDecompositions.push(decomp);
      totalHorizonGrossSavingsRm += grossRm;
      totalHorizonOmCostRm += annualOmCostRm;
      totalCaRebateRm += caRebateRm;
      totalGitaRebateRm += gitaRebateRm;
      cumulativeNetProfitRm = cumulative;
      cashFlowTimeline.push({
        year: y,
        tariffMultiplier: multiplier,
        pvEfficiencyFactor: decomp.pvEfficiencyFactor,
        annualPvGenerationKwh: decomp.annualPvGenerationKwh,
        grossSavingsRm: grossRm,
        omCostRm: annualOmCostRm,
        caRebateRm,
        gitaRebateRm,
        totalTaxRebateRm,
        netCashFlowRm,
        cumulativeCashFlowRm: cumulative,
        roiPct: capexRm > 0 ? (cumulative / capexRm) * 100 : 0,
      });
    } else if (simplePaybackYears !== null) {
      break;
    }
  }

  const year1Decomp = yearlyBillDecompositions[0] ?? buildDecompositionForYear(1);
  const horizonEndDecomp =
    yearlyBillDecompositions[yearlyBillDecompositions.length - 1] ?? year1Decomp;

  const baselineMonthlyBill = year1Decomp.baselineMonthlyBill;
  const postMonthlyBill = year1Decomp.postMonthlyBill;
  const monthlyDemandSavingsRm = year1Decomp.monthlyDemandSavingsRm;
  const monthlyEnergySavingsRm = year1Decomp.monthlyEnergySavingsRm;
  const monthlyPvOffsetSavingsRm = year1Decomp.monthlyPvOffsetSavingsRm;
  const monthlyBessArbitrageSavingsRm = year1Decomp.monthlyBessArbitrageSavingsRm;
  const monthlyNetBillSavingsRm = year1Decomp.monthlyNetBillSavingsRm;
  const billReductionPct = year1Decomp.billReductionPct;
  const annualDemandSavingsRm = year1Decomp.annualDemandSavingsRm;
  const annualEnergySavingsRm = year1Decomp.annualEnergySavingsRm;
  const grossAnnualSavingsRm = year1Decomp.grossAnnualSavingsRm;
  const netAnnualSavingsRm = grossAnnualSavingsRm - annualOmCostRm;

  const totalTaxRebatesRm = totalCaRebateRm + totalGitaRebateRm;
  const totalHorizonNetCashFlowRm =
    totalHorizonGrossSavingsRm - totalHorizonOmCostRm + totalTaxRebatesRm;
  const avgAnnualGrossSavingsRm = totalHorizonGrossSavingsRm / horizonYears;
  const avgAnnualNetCashFlowRm = totalHorizonNetCashFlowRm / horizonYears;

  const cumulativeRoiPct = capexRm > 0 ? (cumulativeNetProfitRm / capexRm) * 100 : 0;
  const annualizedRoiPct = horizonYears > 0 ? cumulativeRoiPct / horizonYears : 0;

  const irrPct = computeIrrPct(
    cashFlowTimeline.map((r) => r.netCashFlowRm),
    capexRm,
    cumulativeNetProfitRm
  );

  const isFullDayWindowForTou =
    activeTariff.isTou && isFullDayPeakWindow(params.peakStartMinutes, params.peakEndMinutes);

  return {
    activeTariff,
    capexRm,
    capexPerKwhRm,
    materialCostRm,
    evaluatedDaysCount,
    avgMonthlyDays,
    unattenuatedAnnualPvKwh,
    year1PvEfficiencyFactor: year1Decomp.pvEfficiencyFactor,
    horizonEndPvEfficiencyFactor: horizonEndDecomp.pvEfficiencyFactor,
    mdBeforeKw,
    mdAfterKw,
    mdReductionKw,
    baselineMonthlyBill,
    postMonthlyBill,
    monthlyDemandSavingsRm,
    monthlyEnergySavingsRm,
    monthlyPvOffsetSavingsRm,
    monthlyBessArbitrageSavingsRm,
    monthlyNetBillSavingsRm,
    billReductionPct,
    annualDemandSavingsRm,
    annualEnergySavingsRm,
    grossAnnualSavingsRm,
    annualOmCostRm,
    netAnnualSavingsRm,
    avgAnnualGrossSavingsRm,
    avgAnnualNetCashFlowRm,
    totalHorizonGrossSavingsRm,
    totalHorizonOmCostRm,
    totalCaRebateRm,
    totalGitaRebateRm,
    totalTaxRebatesRm,
    gitaTotalPct,
    simplePaybackYears,
    breakEvenYearNumber,
    cumulativeNetProfitRm,
    cumulativeRoiPct,
    annualizedRoiPct,
    irrPct,
    cashFlowTimeline,
    yearlyBillDecompositions,
    isFullDayWindowForTou,
  };
}

export function formatRm(value: number, decimals = 0): string {
  const absFormatted = Math.abs(value).toLocaleString('en-MY', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return value < 0 ? `-RM ${absFormatted}` : `RM ${absFormatted}`;
}

export function formatRmCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}RM ${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 10_000) {
    return `${sign}RM ${(abs / 1_000).toFixed(1)}k`;
  }
  return `${sign}RM ${abs.toLocaleString('en-MY', { maximumFractionDigits: 0 })}`;
}
