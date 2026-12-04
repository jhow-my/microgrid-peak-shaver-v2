import * as XLSX from 'xlsx';
import {
  AutoSizeScope,
  ChargingStrategy,
  DEFAULT_PARAMS,
  DEFAULT_SLIDER_LOCKS,
  DaySimulationResult,
  INTERVALS_PER_DAY,
  LoadedDayProfile,
  MeterDatasetMetadata,
  SimulationParams,
  SliderLocks,
  SolarProfileId,
  TimeConvention,
  formatIntervalLabel,
  getSolarProfile,
} from './bessEngine';
import {
  CapexPresetId,
  CustomTariffRates,
  DEFAULT_CUSTOM_TARIFF,
  DEFAULT_FINANCIAL_CONFIG,
  DEFAULT_GITA_SCHEDULE_PCT,
  FinancialConfig,
  OmMode,
  SavingsBasis,
  TariffChargeUnit,
  TnbTariffId,
} from './financialEngine';

export const DEFAULT_CRITICAL_DAYS_JSON_URL =
  `${import.meta.env.BASE_URL}assets/aistudio/816701093-30min-peak-shaving_29fcbc07.json`;

export interface ProjectExportOptions {
  financialConfig?: FinancialConfig;
  sliderLocks?: SliderLocks;
  autoSizeScope?: AutoSizeScope;
  selectedDayIndex?: number;
}

export interface ParsedMeterImport {
  metadata: MeterDatasetMetadata;
  days: LoadedDayProfile[];
  parameters?: Partial<SimulationParams>;
  sliderLocks?: Partial<SliderLocks>;
  financialConfig?: Partial<FinancialConfig>;
  autoSizeScope?: AutoSizeScope;
  selectedDayIndex?: number;
  hasFullProjectState?: boolean;
}

interface RawParsedRecord {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..24
  minute: number; // 0..59
  kwImport: number;
  kwExport: number;
  kvarExport: number;
  kvarImport: number;
}

function toNum(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const cleaned = val.replace(/,/g, '').trim();
    if (!cleaned) return 0;
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function normalizeYear(y: number): number {
  if (y < 100) return y >= 70 ? 1900 + y : 2000 + y;
  return y;
}

function roundToNearest30Min(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number
): { year: number; month: number; day: number; hour: number; minute: number } {
  // Handle Excel serial float rounding (e.g. 0:29:59 -> 0:30:00, 23:59:59 -> next day 0:00)
  const totalSec = hour * 3600 + minute * 60 + second;
  const roundedSlots = Math.round(totalSec / 1800);
  const roundedMinutes = roundedSlots * 30;

  if (roundedMinutes >= 1440) {
    // 24:00 exact
    if (hour === 24 && minute === 0 && second === 0) {
      return { year, month, day, hour: 24, minute: 0 };
    }
    const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
    return {
      year: nextDay.getUTCFullYear(),
      month: nextDay.getUTCMonth() + 1,
      day: nextDay.getUTCDate(),
      hour: 0,
      minute: 0,
    };
  }

  return {
    year,
    month,
    day,
    hour: Math.floor(roundedMinutes / 60),
    minute: roundedMinutes % 60,
  };
}

function parseDateTimeCell(
  val: unknown
): { year: number; month: number; day: number; hour: number; minute: number } | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 20000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return roundToNearest30Min(
        parsed.y,
        parsed.m,
        parsed.d,
        parsed.H ?? 0,
        parsed.M ?? 0,
        parsed.S ?? 0
      );
    }
  }

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return roundToNearest30Min(
      val.getFullYear(),
      val.getMonth() + 1,
      val.getDate(),
      val.getHours(),
      val.getMinutes(),
      val.getSeconds()
    );
  }

  const str = String(val ?? '').trim();
  if (!str) return null;

  // Match DD-MM-YY H:MM or DD/MM/YYYY HH:MM(:SS)
  const dmyMatch = str.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?$/i
  );
  if (dmyMatch) {
    const p1 = parseInt(dmyMatch[1], 10);
    const p2 = parseInt(dmyMatch[2], 10);
    const p3 = normalizeYear(parseInt(dmyMatch[3], 10));
    let hour = dmyMatch[4] !== undefined ? parseInt(dmyMatch[4], 10) : 0;
    const minute = dmyMatch[5] !== undefined ? parseInt(dmyMatch[5], 10) : 0;
    const second = dmyMatch[6] !== undefined ? parseInt(dmyMatch[6], 10) : 0;
    const ampm = dmyMatch[7]?.toUpperCase();

    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;

    let day = p1;
    let month = p2;
    if (p2 > 12 && p1 <= 12) {
      month = p1;
      day = p2;
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return roundToNearest30Min(p3, month, day, hour, minute, second);
    }
  }

  // Match YYYY-MM-DD HH:MM(:SS)
  const isoMatch = str.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (isoMatch) {
    return roundToNearest30Min(
      parseInt(isoMatch[1], 10),
      parseInt(isoMatch[2], 10),
      parseInt(isoMatch[3], 10),
      isoMatch[4] !== undefined ? parseInt(isoMatch[4], 10) : 0,
      isoMatch[5] !== undefined ? parseInt(isoMatch[5], 10) : 0,
      isoMatch[6] !== undefined ? parseInt(isoMatch[6], 10) : 0
    );
  }

  const native = new Date(str);
  if (!Number.isNaN(native.getTime())) {
    return roundToNearest30Min(
      native.getFullYear(),
      native.getMonth() + 1,
      native.getDate(),
      native.getHours(),
      native.getMinutes(),
      native.getSeconds()
    );
  }

  return null;
}

function makeDateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function makeDisplayDate(year: number, month: number, day: number): string {
  return `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${String(year).slice(-2)}`;
}

function getPreviousCalendarDay(
  year: number,
  month: number,
  day: number
): { year: number; month: number; day: number } {
  const dt = new Date(Date.UTC(year, month - 1, day - 1));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function toFiniteNumberStrict(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

const VALID_CHARGING_STRATEGIES: readonly ChargingStrategy[] = [
  'cap_aware',
  'offpeak_solar',
  'excess_solar',
];

function sanitizeJsonParameters(rawParams: unknown): Partial<SimulationParams> | undefined {
  if (!isPlainObject(rawParams)) return undefined;

  const patch: Partial<SimulationParams> = {};
  const numericBounds: Array<{
    key: keyof Omit<
      SimulationParams,
      | 'chargingStrategy'
      | 'solarProfileId'
      | 'offPeakChargeToTransformer'
      | 'baseLoadProfileKw'
      | 'basePvNormalized'
    >;
    min: number;
    max: number;
  }> = [
    { key: 'targetCapKw', min: 0, max: 100000 },
    { key: 'transformerLimitKw', min: 1, max: 200000 },
    { key: 'bessPowerKw', min: 0, max: 100000 },
    { key: 'bessCapacityKwh', min: 0, max: 500000 },
    { key: 'roundTripEfficiencyPct', min: 50, max: 99.9 },
    { key: 'socMinPct', min: 0, max: 95 },
    { key: 'socMaxPct', min: 5, max: 100 },
    { key: 'initialSocPct', min: 0, max: 100 },
    { key: 'solarPeakKw', min: 0, max: 100000 },
    { key: 'solarSpecificYieldKwhPerKwp', min: 0, max: 12 },
    { key: 'loadScalePct', min: 1, max: 500 },
    { key: 'peakStartMinutes', min: 0, max: 1410 },
    { key: 'peakEndMinutes', min: 30, max: 1440 },
  ];

  for (const { key, min, max } of numericBounds) {
    const num = toFiniteNumberStrict(rawParams[key]);
    if (num !== null) {
      patch[key] = Math.min(max, Math.max(min, num));
    }
  }

  if (typeof rawParams.offPeakChargeToTransformer === 'boolean') {
    patch.offPeakChargeToTransformer = rawParams.offPeakChargeToTransformer;
  }

  const strat = rawParams.chargingStrategy;
  if (
    typeof strat === 'string' &&
    VALID_CHARGING_STRATEGIES.includes(strat as ChargingStrategy)
  ) {
    patch.chargingStrategy = strat as ChargingStrategy;
  }

  const rawProfile = rawParams.solarProfileId;
  if (typeof rawProfile === 'string' && rawProfile.trim()) {
    patch.solarProfileId = getSolarProfile(rawProfile).id as SolarProfileId;
  }

  // Keep SOC bounds coherent if partially provided
  const effMin = patch.socMinPct ?? DEFAULT_PARAMS.socMinPct;
  const effMax = patch.socMaxPct ?? DEFAULT_PARAMS.socMaxPct;
  if (effMin >= effMax) {
    delete patch.socMinPct;
    delete patch.socMaxPct;
  }

  return Object.keys(patch).length > 0 ? patch : undefined;
}

const VALID_CAPEX_PRESETS: readonly CapexPresetId[] = ['bess', 'hybrid', 'turnkey', 'custom'];
const VALID_OM_MODES: readonly OmMode[] = ['pct_capex', 'fixed_rm'];
const VALID_SAVINGS_BASIS: readonly SavingsBasis[] = ['pv_bess', 'bess_only'];
const VALID_TARIFF_IDS: readonly TnbTariffId[] = [
  'tnb_lv_general',
  'tnb_lv_tou',
  'tnb_mv_general',
  'tnb_mv_tou',
  'tnb_hv_general',
  'tnb_hv_tou',
  'custom',
];
const VALID_CHARGE_UNITS: readonly TariffChargeUnit[] = ['rm_per_kw', 'sen_per_kwh'];

function sanitizeSliderLocks(rawLocks: unknown): Partial<SliderLocks> | undefined {
  if (!isPlainObject(rawLocks)) return undefined;
  const patch: Partial<SliderLocks> = {};
  const keys: Array<keyof SliderLocks> = [
    'targetCapKw',
    'transformerLimitKw',
    'solarPeakKw',
    'bessCapacityKwh',
    'bessPowerKw',
  ];
  for (const key of keys) {
    if (typeof rawLocks[key] === 'boolean') {
      patch[key] = rawLocks[key];
    }
  }
  return Object.keys(patch).length > 0 ? patch : undefined;
}

function sanitizeCustomTariff(rawCustom: unknown): CustomTariffRates | undefined {
  if (!isPlainObject(rawCustom)) return undefined;
  const base: CustomTariffRates = { ...DEFAULT_CUSTOM_TARIFF };
  const peak = toFiniteNumberStrict(rawCustom.peakEnergySenPerKwh);
  if (peak !== null) base.peakEnergySenPerKwh = Math.max(0, Math.min(5000, peak));
  const offPeak = toFiniteNumberStrict(rawCustom.offPeakEnergySenPerKwh);
  if (offPeak !== null) base.offPeakEnergySenPerKwh = Math.max(0, Math.min(5000, offPeak));
  const capVal = toFiniteNumberStrict(rawCustom.capacityValue);
  if (capVal !== null) base.capacityValue = Math.max(0, Math.min(5000, capVal));
  if (
    typeof rawCustom.capacityUnit === 'string' &&
    VALID_CHARGE_UNITS.includes(rawCustom.capacityUnit as TariffChargeUnit)
  ) {
    base.capacityUnit = rawCustom.capacityUnit as TariffChargeUnit;
  }
  const netVal = toFiniteNumberStrict(rawCustom.networkValue);
  if (netVal !== null) base.networkValue = Math.max(0, Math.min(5000, netVal));
  if (
    typeof rawCustom.networkUnit === 'string' &&
    VALID_CHARGE_UNITS.includes(rawCustom.networkUnit as TariffChargeUnit)
  ) {
    base.networkUnit = rawCustom.networkUnit as TariffChargeUnit;
  }
  const retail = toFiniteNumberStrict(rawCustom.retailRmPerMonth);
  if (retail !== null) base.retailRmPerMonth = Math.max(0, Math.min(1000000, retail));
  if (rawCustom.mdScope === 'peak_only' || rawCustom.mdScope === 'all_hours') {
    base.mdScope = rawCustom.mdScope;
  }
  return base;
}

function sanitizeFinancialConfig(rawFin: unknown): Partial<FinancialConfig> | undefined {
  if (!isPlainObject(rawFin)) return undefined;
  const patch: Partial<FinancialConfig> = {};

  if (
    typeof rawFin.capexPreset === 'string' &&
    VALID_CAPEX_PRESETS.includes(rawFin.capexPreset as CapexPresetId)
  ) {
    patch.capexPreset = rawFin.capexPreset as CapexPresetId;
  }
  const manualCapex = toFiniteNumberStrict(rawFin.manualCapexRm);
  if (manualCapex !== null) patch.manualCapexRm = Math.max(0, manualCapex);

  if (typeof rawFin.autoScalePresetCapex === 'boolean') {
    patch.autoScalePresetCapex = rawFin.autoScalePresetCapex;
  }

  if (typeof rawFin.materialCostAutoScale === 'boolean') {
    patch.materialCostAutoScale = rawFin.materialCostAutoScale;
  }

  const matCostPct = toFiniteNumberStrict(rawFin.materialCostPctOfCapex);
  if (matCostPct !== null) {
    patch.materialCostPctOfCapex = Math.max(0, Math.min(100, matCostPct));
  }

  const manualMatCost = toFiniteNumberStrict(rawFin.manualMaterialCostRm);
  if (manualMatCost !== null) {
    patch.manualMaterialCostRm = Math.max(0, manualMatCost);
  }

  const bessUnitKwh = toFiniteNumberStrict(rawFin.bessUnitKwhRm);
  if (bessUnitKwh !== null) patch.bessUnitKwhRm = Math.max(0, bessUnitKwh);

  const bessUnitKw = toFiniteNumberStrict(rawFin.bessUnitKwRm);
  if (bessUnitKw !== null) patch.bessUnitKwRm = Math.max(0, bessUnitKw);

  const pvUnitKw = toFiniteNumberStrict(rawFin.pvUnitKwRm);
  if (pvUnitKw !== null) patch.pvUnitKwRm = Math.max(0, pvUnitKw);

  const turnkeyMult = toFiniteNumberStrict(rawFin.turnkeyMultiplier);
  if (turnkeyMult !== null) patch.turnkeyMultiplier = Math.max(1, Math.min(10, turnkeyMult));

  if (
    typeof rawFin.omMode === 'string' &&
    VALID_OM_MODES.includes(rawFin.omMode as OmMode)
  ) {
    patch.omMode = rawFin.omMode as OmMode;
  }

  const omPct = toFiniteNumberStrict(rawFin.omPctOfCapex);
  if (omPct !== null) patch.omPctOfCapex = Math.max(0, Math.min(100, omPct));

  const omFixed = toFiniteNumberStrict(rawFin.omFixedRmPerYear);
  if (omFixed !== null) patch.omFixedRmPerYear = Math.max(0, omFixed);

  const opDays = toFiniteNumberStrict(rawFin.operatingDaysPerYear);
  if (opDays !== null) patch.operatingDaysPerYear = Math.max(1, Math.min(366, Math.round(opDays)));

  const horizon = toFiniteNumberStrict(rawFin.horizonYears);
  if (horizon !== null) patch.horizonYears = Math.max(1, Math.min(99, Math.round(horizon)));

  if (
    typeof rawFin.tariffId === 'string' &&
    VALID_TARIFF_IDS.includes(rawFin.tariffId as TnbTariffId)
  ) {
    patch.tariffId = rawFin.tariffId as TnbTariffId;
  }

  if (typeof rawFin.lvEeiEnabled === 'boolean') {
    patch.lvEeiEnabled = rawFin.lvEeiEnabled;
  }

  if (
    typeof rawFin.savingsBasis === 'string' &&
    VALID_SAVINGS_BASIS.includes(rawFin.savingsBasis as SavingsBasis)
  ) {
    patch.savingsBasis = rawFin.savingsBasis as SavingsBasis;
  }

  if (typeof rawFin.tariffEscalationEnabled === 'boolean') {
    patch.tariffEscalationEnabled = rawFin.tariffEscalationEnabled;
  }

  const escInterval = toFiniteNumberStrict(rawFin.tariffEscalationIntervalYears);
  if (escInterval !== null) {
    patch.tariffEscalationIntervalYears = Math.max(1, Math.min(30, Math.round(escInterval)));
  }

  const escRate = toFiniteNumberStrict(rawFin.tariffEscalationRatePct);
  if (escRate !== null) {
    patch.tariffEscalationRatePct = Math.max(0, Math.min(100, escRate));
  }

  if (typeof rawFin.caRebateEnabled === 'boolean') {
    patch.caRebateEnabled = rawFin.caRebateEnabled;
  }

  const caPct = toFiniteNumberStrict(rawFin.caYear1Pct);
  if (caPct !== null) {
    patch.caYear1Pct = Math.max(0, Math.min(100, caPct));
  }

  if (typeof rawFin.gitaRebateEnabled === 'boolean') {
    patch.gitaRebateEnabled = rawFin.gitaRebateEnabled;
  }

  const gitaBasePct = toFiniteNumberStrict(rawFin.gitaBaseRatePct);
  if (gitaBasePct !== null) {
    patch.gitaBaseRatePct = Math.max(0, Math.min(100, gitaBasePct));
  }

  if (Array.isArray(rawFin.gitaSchedulePct)) {
    const nextSchedule: [number, number, number, number, number, number] = [
      ...DEFAULT_GITA_SCHEDULE_PCT,
    ];
    let hasValidItem = false;
    for (let i = 0; i < 6; i++) {
      const val = toFiniteNumberStrict(rawFin.gitaSchedulePct[i]);
      if (val !== null) {
        nextSchedule[i] = Math.max(0, Math.min(100, val));
        hasValidItem = true;
      }
    }
    if (hasValidItem) {
      patch.gitaSchedulePct = nextSchedule;
    }
  }

  if (typeof rawFin.pvAttenuationEnabled === 'boolean') {
    patch.pvAttenuationEnabled = rawFin.pvAttenuationEnabled;
  }

  const pvFirstYearAtten = toFiniteNumberStrict(rawFin.pvFirstYearAttenuationPct);
  if (pvFirstYearAtten !== null) {
    patch.pvFirstYearAttenuationPct = Math.max(0, Math.min(50, pvFirstYearAtten));
  }

  const pvAnnualAtten = toFiniteNumberStrict(rawFin.pvAnnualAttenuationPct);
  if (pvAnnualAtten !== null) {
    patch.pvAnnualAttenuationPct = Math.max(0, Math.min(20, pvAnnualAtten));
  }

  const afaRate = toFiniteNumberStrict(rawFin.afaRateRmPerKwh);
  if (afaRate !== null) {
    patch.afaRateRmPerKwh = Math.max(-5, Math.min(5, afaRate));
  }

  const smpRate = toFiniteNumberStrict(rawFin.smpRateRmPerKwh);
  if (smpRate !== null) {
    patch.smpRateRmPerKwh = Math.max(0, Math.min(5, smpRate));
  }

  const kwtbbRate = toFiniteNumberStrict(rawFin.kwtbbRatePct);
  if (kwtbbRate !== null) {
    patch.kwtbbRatePct = Math.max(0, Math.min(20, kwtbbRate));
  }

  const customTariff = sanitizeCustomTariff(rawFin.customTariff);
  if (customTariff) {
    patch.customTariff = customTariff;
  }

  return Object.keys(patch).length > 0 ? patch : undefined;
}

function parseBoolCell(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    if (s === 'true' || s === '1' || s === 'yes') return true;
    if (s === 'false' || s === '0' || s === 'no') return false;
  }
  return undefined;
}

interface ParsedProjectConfigBlock {
  parameters?: Partial<SimulationParams>;
  sliderLocks?: Partial<SliderLocks>;
  financialConfig?: Partial<FinancialConfig>;
  autoSizeScope?: AutoSizeScope;
  selectedDayIndex?: number;
  timeConvention?: TimeConvention;
  device?: string;
  meterType?: string;
  fileName?: string;
  dayMetaList?: Array<{ dateKey: string; displayDate: string }>;
}

function parseConfigEntriesMap(entries: Map<string, unknown>): ParsedProjectConfigBlock {
  if (entries.size === 0) return {};

  const rawParams: Record<string, unknown> = {};
  const rawLocks: Record<string, unknown> = {};
  const rawFin: Record<string, unknown> = {};
  const rawCustom: Record<string, unknown> = {};

  const paramKeys = [
    'targetCapKw',
    'transformerLimitKw',
    'bessPowerKw',
    'bessCapacityKwh',
    'roundTripEfficiencyPct',
    'socMinPct',
    'socMaxPct',
    'initialSocPct',
    'solarPeakKw',
    'solarProfileId',
    'solarSpecificYieldKwhPerKwp',
    'loadScalePct',
    'chargingStrategy',
    'peakStartMinutes',
    'peakEndMinutes',
    'offPeakChargeToTransformer',
  ];
  for (const k of paramKeys) {
    if (!entries.has(k)) continue;
    const v = entries.get(k);
    rawParams[k] = k === 'offPeakChargeToTransformer' ? parseBoolCell(v) : v;
  }

  const lockKeys: Array<keyof SliderLocks> = [
    'targetCapKw',
    'transformerLimitKw',
    'solarPeakKw',
    'bessCapacityKwh',
    'bessPowerKw',
  ];
  for (const lk of lockKeys) {
    const key = `lock_${lk}`;
    if (entries.has(key)) {
      const b = parseBoolCell(entries.get(key));
      if (b !== undefined) rawLocks[lk] = b;
    }
  }

  const finKeys = [
    'capexPreset',
    'manualCapexRm',
    'autoScalePresetCapex',
    'materialCostAutoScale',
    'materialCostPctOfCapex',
    'manualMaterialCostRm',
    'bessUnitKwhRm',
    'bessUnitKwRm',
    'pvUnitKwRm',
    'turnkeyMultiplier',
    'omMode',
    'omPctOfCapex',
    'omFixedRmPerYear',
    'operatingDaysPerYear',
    'horizonYears',
    'tariffId',
    'lvEeiEnabled',
    'savingsBasis',
    'tariffEscalationEnabled',
    'tariffEscalationIntervalYears',
    'tariffEscalationRatePct',
    'caRebateEnabled',
    'caYear1Pct',
    'gitaRebateEnabled',
    'gitaBaseRatePct',
    'pvAttenuationEnabled',
    'pvFirstYearAttenuationPct',
    'pvAnnualAttenuationPct',
    'afaRateRmPerKwh',
    'smpRateRmPerKwh',
    'kwtbbRatePct',
  ];
  for (const fk of finKeys) {
    if (!entries.has(fk)) continue;
    const v = entries.get(fk);
    rawFin[fk] =
      fk === 'autoScalePresetCapex' ||
      fk === 'materialCostAutoScale' ||
      fk === 'lvEeiEnabled' ||
      fk === 'tariffEscalationEnabled' ||
      fk === 'caRebateEnabled' ||
      fk === 'gitaRebateEnabled' ||
      fk === 'pvAttenuationEnabled'
        ? parseBoolCell(v)
        : v;
  }

  const gitaKeys = [
    'gitaY1Pct',
    'gitaY2Pct',
    'gitaY3Pct',
    'gitaY4Pct',
    'gitaY5Pct',
    'gitaY6Pct',
  ];
  if (gitaKeys.some((gk) => entries.has(gk))) {
    rawFin.gitaSchedulePct = gitaKeys.map((gk, idx) =>
      entries.has(gk) ? entries.get(gk) : DEFAULT_GITA_SCHEDULE_PCT[idx]
    );
  }

  const customKeys = [
    'peakEnergySenPerKwh',
    'offPeakEnergySenPerKwh',
    'capacityValue',
    'capacityUnit',
    'networkValue',
    'networkUnit',
    'retailRmPerMonth',
    'mdScope',
  ];
  for (const ck of customKeys) {
    const prefixed = `custom_${ck}`;
    if (entries.has(prefixed)) {
      rawCustom[ck] = entries.get(prefixed);
    }
  }
  if (Object.keys(rawCustom).length > 0) {
    rawFin.customTariff = rawCustom;
  }

  const autoSizeRaw = entries.get('autoSizeScope');
  const autoSizeScope: AutoSizeScope | undefined =
    autoSizeRaw === 'all_days' || autoSizeRaw === 'active_day' ? autoSizeRaw : undefined;

  const selDayRaw = toFiniteNumberStrict(entries.get('selectedDayIndex'));
  const selectedDayIndex = selDayRaw !== null ? Math.max(0, Math.round(selDayRaw)) : undefined;

  const tcRaw = entries.get('timeConvention');
  const timeConvention: TimeConvention | undefined =
    tcRaw === 'start_time' || tcRaw === 'end_time' ? tcRaw : undefined;

  const deviceRaw = entries.get('device');
  const meterTypeRaw = entries.get('meterType');
  const fileNameRaw = entries.get('fileName');

  let dayMetaList: Array<{ dateKey: string; displayDate: string }> | undefined;
  const dayMetaRaw = entries.get('dayDateKeysJson');
  if (typeof dayMetaRaw === 'string' && dayMetaRaw.trim()) {
    try {
      const parsed = JSON.parse(dayMetaRaw);
      if (Array.isArray(parsed)) {
        dayMetaList = parsed.filter(
          (item): item is { dateKey: string; displayDate: string } =>
            isPlainObject(item) &&
            typeof item.dateKey === 'string' &&
            typeof item.displayDate === 'string'
        );
      }
    } catch {
      // Ignore malformed dayDateKeysJson
    }
  }

  return {
    parameters: sanitizeJsonParameters(rawParams),
    sliderLocks: sanitizeSliderLocks(rawLocks),
    financialConfig: sanitizeFinancialConfig(rawFin),
    autoSizeScope,
    selectedDayIndex,
    timeConvention,
    device: typeof deviceRaw === 'string' && deviceRaw.trim() ? deviceRaw.trim() : undefined,
    meterType:
      typeof meterTypeRaw === 'string' && meterTypeRaw.trim() ? meterTypeRaw.trim() : undefined,
    fileName:
      typeof fileNameRaw === 'string' && fileNameRaw.trim() ? fileNameRaw.trim() : undefined,
    dayMetaList,
  };
}

function parseTimeLabelSlot(
  timeLabel: unknown,
  convention: TimeConvention
): number | null {
  if (typeof timeLabel !== 'string') return null;
  const m = timeLabel.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh < 0 || hh > 24 || (mm !== 0 && mm !== 30)) return null;
  const mins = hh * 60 + mm;

  if (convention === 'end_time') {
    if (hh === 0 && mm === 0) return 47;
    const slot = Math.round(mins / 30) - 1;
    return slot >= 0 && slot < INTERVALS_PER_DAY ? slot : null;
  }

  const slot = Math.round(mins / 30);
  return slot >= 0 && slot < INTERVALS_PER_DAY ? slot : null;
}

export function findHighestPeakLocation(days: LoadedDayProfile[]): {
  dayIndex: number;
  intervalIndex: number;
} {
  let dayIndex = 0;
  let intervalIndex = 38;
  let maxKw = -Infinity;

  for (let d = 0; d < days.length; d++) {
    const loads = days[d].loadKw;
    for (let s = 0; s < loads.length; s++) {
      const val = loads[s] ?? 0;
      if (val > maxKw) {
        maxKw = val;
        dayIndex = d;
        intervalIndex = s;
      }
    }
  }

  return { dayIndex, intervalIndex };
}

export function parseExportedDispatchJson(
  rawInput: string | unknown,
  options?: { isImported?: boolean; fallbackFileName?: string }
): ParsedMeterImport {
  let parsedJson: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      throw new Error('Critical Days JSON file is empty.');
    }
    try {
      parsedJson = JSON.parse(trimmed);
    } catch {
      throw new Error('Critical Days JSON file contains malformed JSON syntax.');
    }
  }

  if (!isPlainObject(parsedJson)) {
    throw new Error('Critical Days JSON root must be a JSON object.');
  }

  const rawDays = parsedJson.days;
  if (!Array.isArray(rawDays) || rawDays.length === 0) {
    throw new Error('Critical Days JSON must contain a non-empty "days" array.');
  }

  const rawMeta = isPlainObject(parsedJson.metadata) ? parsedJson.metadata : {};
  let timeConvention: TimeConvention =
    rawMeta.timeConvention === 'end_time' || rawMeta.timeConvention === 'start_time'
      ? rawMeta.timeConvention
      : 'end_time';

  // Infer convention if metadata omitted it
  if (rawMeta.timeConvention !== 'end_time' && rawMeta.timeConvention !== 'start_time') {
    const firstDay = rawDays[0];
    const firstIntervals = isPlainObject(firstDay) && Array.isArray(firstDay.intervals)
      ? firstDay.intervals
      : [];
    const firstLabel =
      isPlainObject(firstIntervals[0]) && typeof firstIntervals[0].timeLabel === 'string'
        ? firstIntervals[0].timeLabel.trim()
        : '';
    const has24 = firstIntervals.some(
      (iv) => isPlainObject(iv) && typeof iv.timeLabel === 'string' && iv.timeLabel.trim() === '24:00'
    );
    timeConvention = has24 || firstLabel === '00:30' ? 'end_time' : 'start_time';
  }

  const days: LoadedDayProfile[] = [];
  let totalValidRecords = 0;

  for (let dIdx = 0; dIdx < rawDays.length; dIdx++) {
    const rawDay = rawDays[dIdx];
    if (!isPlainObject(rawDay) || !Array.isArray(rawDay.intervals) || rawDay.intervals.length === 0) {
      throw new Error(`Day entry at index ${dIdx} is missing half-hourly "intervals".`);
    }

    const loadKw = new Array(INTERVALS_PER_DAY).fill(0);
    const kwExport = new Array(INTERVALS_PER_DAY).fill(0);
    const kvarExport = new Array(INTERVALS_PER_DAY).fill(0);
    const kvarImport = new Array(INTERVALS_PER_DAY).fill(0);

    let derivedYear: number | null = null;
    let derivedMonth: number | null = null;
    let derivedDay: number | null = null;
    let dayRecordCount = 0;

    for (let i = 0; i < rawDay.intervals.length; i++) {
      const iv = rawDay.intervals[i];
      if (!isPlainObject(iv)) continue;

      const kwImportVal = toFiniteNumberStrict(iv.kwImport);
      if (kwImportVal === null) continue;

      let slot = parseTimeLabelSlot(iv.timeLabel, timeConvention);

      if (iv.dateEndTime !== undefined) {
        const dt = parseDateTimeCell(iv.dateEndTime);
        if (dt) {
          if (derivedYear === null && !(dt.hour === 0 && dt.minute === 0)) {
            derivedYear = dt.year;
            derivedMonth = dt.month;
            derivedDay = dt.day;
          }
          if (slot === null) {
            if (timeConvention === 'end_time') {
              if (dt.hour === 24 && dt.minute === 0) slot = 47;
              else if (dt.hour === 0 && dt.minute === 0) slot = 47;
              else {
                const mins = dt.hour * 60 + dt.minute;
                slot = Math.min(47, Math.max(0, Math.round(mins / 30) - 1));
              }
            } else {
              const mins = dt.hour * 60 + dt.minute;
              slot = Math.min(47, Math.max(0, Math.round(mins / 30)));
            }
          }
        }
      }

      if (slot === null && rawDay.intervals.length === INTERVALS_PER_DAY) {
        slot = i;
      }

      if (slot === null || slot < 0 || slot >= INTERVALS_PER_DAY) continue;

      const kwExportVal = toFiniteNumberStrict(iv.kwExport);
      const kvarExportVal = toFiniteNumberStrict(iv.kvarExport);
      const kvarImportVal = toFiniteNumberStrict(iv.kvarImport);

      loadKw[slot] = Math.max(0, kwImportVal);
      kwExport[slot] = kwExportVal !== null ? Math.max(0, kwExportVal) : 0;
      kvarExport[slot] = kvarExportVal ?? 0;
      kvarImport[slot] = kvarImportVal ?? 0;
      dayRecordCount++;
    }

    if (dayRecordCount === 0) {
      throw new Error(`Day entry at index ${dIdx} contains no valid kW Import interval values.`);
    }

    const rawDateKey = typeof rawDay.dateKey === 'string' ? rawDay.dateKey.trim() : '';
    const rawDisplayDate =
      typeof rawDay.displayDate === 'string' ? rawDay.displayDate.trim() : '';

    const dateKey =
      rawDateKey ||
      (derivedYear !== null && derivedMonth !== null && derivedDay !== null
        ? makeDateKey(derivedYear, derivedMonth, derivedDay)
        : '');
    const displayDate =
      rawDisplayDate ||
      (derivedYear !== null && derivedMonth !== null && derivedDay !== null
        ? makeDisplayDate(derivedYear, derivedMonth, derivedDay)
        : dateKey);

    if (!dateKey || !displayDate) {
      throw new Error(`Day entry at index ${dIdx} is missing valid date identifiers.`);
    }

    days.push({
      dateKey,
      displayDate,
      loadKw,
      kwExport,
      kvarExport,
      kvarImport,
    });
    totalValidRecords += dayRecordCount;
  }

  days.sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const device =
    typeof rawMeta.device === 'string' && rawMeta.device.trim()
      ? rawMeta.device.trim()
      : 'Utility Meter';
  const meterType =
    typeof rawMeta.meterType === 'string' && rawMeta.meterType.trim()
      ? rawMeta.meterType.trim()
      : 'Half-Hourly Interval';
  const sourceFile =
    typeof rawMeta.sourceFile === 'string' && rawMeta.sourceFile.trim()
      ? rawMeta.sourceFile.trim()
      : options?.fallbackFileName ?? 'Default Critical Days JSON';

  const parameters = sanitizeJsonParameters(parsedJson.parameters);
  const sliderLocks = sanitizeSliderLocks(parsedJson.sliderLocks);
  const financialConfig = sanitizeFinancialConfig(parsedJson.financialConfig);
  const autoSizeScope: AutoSizeScope | undefined =
    rawMeta.autoSizeScope === 'all_days' || rawMeta.autoSizeScope === 'active_day'
      ? rawMeta.autoSizeScope
      : undefined;
  const rawSelDay = toFiniteNumberStrict(rawMeta.selectedDayIndex);
  const selectedDayIndex = rawSelDay !== null ? Math.max(0, Math.round(rawSelDay)) : undefined;

  return {
    metadata: {
      device,
      meterType,
      fileName: sourceFile,
      totalRecords: totalValidRecords,
      isImported: options?.isImported ?? false,
      timeConvention,
    },
    days,
    parameters,
    sliderLocks,
    financialConfig,
    autoSizeScope,
    selectedDayIndex,
    hasFullProjectState: Boolean(
      (options?.isImported ?? false) && (parameters || financialConfig || sliderLocks)
    ),
  };
}

export async function parseUtilityMeterFile(file: File): Promise<ParsedMeterImport> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.json') || file.type === 'application/json') {
    const text = await file.text();
    return parseExportedDispatchJson(text, {
      isImported: true,
      fallbackFileName: file.name,
    });
  }

  const isCsv = lowerName.endsWith('.csv') || file.type === 'text/csv';
  const workbook = isCsv
    ? XLSX.read(await file.text(), { type: 'string', raw: true })
    : XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The selected file contains no readable worksheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  if (rows.length < 4) {
    throw new Error('File must include utility metadata headers and half-hourly interval rows.');
  }

  // Locate column header row (Row 3 in standard utility format, or search first 10 rows)
  let headerRowIdx = -1;
  let dateCol = -1;
  let kwImportCol = -1;
  let kwExportCol = -1;
  let kvarExportCol = -1;
  let kvarImportCol = -1;
  let dateHeaderText = '';

  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const row = rows[r] ?? [];
    const normalized = row.map((c) => String(c ?? '').trim().toLowerCase());
    const foundDate = normalized.findIndex(
      (h) => h.includes('date') || h.includes('end time') || h === 'time'
    );
    const foundImport = normalized.findIndex(
      (h) => h.includes('kw import') || h === 'kw_import' || h === 'import kw'
    );

    if (foundDate !== -1 && foundImport !== -1) {
      headerRowIdx = r;
      dateCol = foundDate;
      dateHeaderText = normalized[foundDate] ?? '';
      kwImportCol = foundImport;
      kwExportCol = normalized.findIndex(
        (h) => h.includes('kw export') || h === 'kw_export'
      );
      kvarExportCol = normalized.findIndex(
        (h) => h.includes('kvar export') || h === 'kvar_export'
      );
      kvarImportCol = normalized.findIndex(
        (h) => h.includes('kvar import') || h === 'kvar_import'
      );
      break;
    }
  }

  if (headerRowIdx === -1 || dateCol === -1 || kwImportCol === -1) {
    throw new Error(
      'Could not find required columns ("Date / End Time" and "kW Import") in the header row.'
    );
  }

  // Extract metadata from rows before headerRowIdx (e.g. Rows 1-2: Device, Meter Type)
  let device = 'Utility Meter';
  let meterType = 'Half-Hourly Interval';

  for (let r = 0; r < headerRowIdx; r++) {
    const row = (rows[r] ?? []).map((c) => String(c ?? '').trim()).filter(Boolean);
    if (row.length === 0) continue;

    for (let c = 0; c < row.length; c++) {
      const cell = row[c];
      const lower = cell.toLowerCase();
      if (lower.startsWith('device')) {
        const inline = cell.split(/[:=]/).slice(1).join(':').trim();
        const nextVal = row[c + 1] ?? '';
        if (inline) device = inline;
        else if (nextVal) device = nextVal;
      } else if (lower.startsWith('meter type') || lower === 'type') {
        const inline = cell.split(/[:=]/).slice(1).join(':').trim();
        const nextVal = row[c + 1] ?? '';
        if (inline) meterType = inline;
        else if (nextVal) meterType = nextVal;
      }
    }
  }

  // Parse all half-hourly records strictly by Date / End Time timestamp
  const records: RawParsedRecord[] = [];
  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;
    const dt = parseDateTimeCell(row[dateCol]);
    if (!dt) continue;

    records.push({
      year: dt.year,
      month: dt.month,
      day: dt.day,
      hour: dt.hour,
      minute: dt.minute,
      kwImport: Math.max(0, toNum(row[kwImportCol])),
      kwExport: kwExportCol !== -1 ? Math.max(0, toNum(row[kwExportCol])) : 0,
      kvarExport: kvarExportCol !== -1 ? toNum(row[kvarExportCol]) : 0,
      kvarImport: kvarImportCol !== -1 ? toNum(row[kvarImportCol]) : 0,
    });
  }

  if (records.length === 0) {
    throw new Error('No valid half-hourly load records were found below the column header row.');
  }

  // Sort chronologically to guard against out-of-order rows
  records.sort((a, b) => {
    const ka =
      a.year * 100000000 + a.month * 1000000 + a.day * 10000 + a.hour * 100 + a.minute;
    const kb =
      b.year * 100000000 + b.month * 1000000 + b.day * 10000 + b.hour * 100 + b.minute;
    return ka - kb;
  });

  // Read optional Project Config block (from XLSX 'Project Config' sheet or CSV '#PROJECT_CONFIG' rows)
  const configEntries = new Map<string, unknown>();
  if (workbook.SheetNames.includes('Project Config')) {
    const cfgSheet = workbook.Sheets['Project Config'];
    const cfgRows = XLSX.utils.sheet_to_json<unknown[]>(cfgSheet, {
      header: 1,
      raw: true,
      defval: '',
    });
    for (let r = 1; r < cfgRows.length; r++) {
      const cfgRow = cfgRows[r];
      if (!cfgRow) continue;
      const key = String(cfgRow[1] ?? '').trim();
      if (key) {
        configEntries.set(key, cfgRow[2]);
      }
    }
  }
  for (const row of rows) {
    if (!row || row.length < 4) continue;
    if (String(row[0] ?? '').trim() === '#PROJECT_CONFIG') {
      const section = String(row[1] ?? '').trim();
      const key = String(row[2] ?? '').trim();
      if (section === 'Section' && key === 'Key') continue;
      if (key) {
        configEntries.set(key, row[3]);
      }
    }
  }
  const projectConfig = parseConfigEntriesMap(configEntries);
  if (projectConfig.device) device = projectConfig.device;
  if (projectConfig.meterType) meterType = projectConfig.meterType;

  // Detect End-Time convention (00:30 .. 24:00 / next-day 00:00) vs Start-Time (00:00 .. 23:30)
  const first = records[0];
  const firstDateKey = makeDateKey(first.year, first.month, first.day);
  const has24Hour = records.some((r) => r.hour === 24);
  const firstIsMidnight = first.hour === 0 && first.minute === 0;
  const hasSubsequentMidnight = records.some(
    (r) =>
      r.hour === 0 &&
      r.minute === 0 &&
      makeDateKey(r.year, r.month, r.day) !== firstDateKey
  );
  const headerSaysEndTime = dateHeaderText.includes('end time') || dateHeaderText.includes('end_time');
  const inferredEndTime: boolean =
    has24Hour ||
    (first.hour === 0 && first.minute === 30) ||
    (!firstIsMidnight && hasSubsequentMidnight) ||
    (headerSaysEndTime && !firstIsMidnight);

  const timeConvention: TimeConvention =
    projectConfig.timeConvention ?? (inferredEndTime ? 'end_time' : 'start_time');
  const dayMap = new Map<string, LoadedDayProfile>();

  for (const rec of records) {
    let targetYear = rec.year;
    let targetMonth = rec.month;
    let targetDay = rec.day;
    let slot: number;

    if (timeConvention === 'end_time') {
      // End-Time intervals run 00:30 (slot 0) through 23:30 (slot 46) and 24:00 / next-day 00:00 (slot 47).
      // Timestamp label matches the source file's exact HH:MM (no 30-min backward shift!).
      if (rec.hour === 24 && rec.minute === 0) {
        slot = 47;
      } else if (rec.hour === 0 && rec.minute === 0) {
        const prev = getPreviousCalendarDay(rec.year, rec.month, rec.day);
        targetYear = prev.year;
        targetMonth = prev.month;
        targetDay = prev.day;
        slot = 47;
      } else {
        const mins = rec.hour * 60 + rec.minute;
        slot = Math.min(47, Math.max(0, Math.round(mins / 30) - 1));
      }
    } else {
      const mins = rec.hour * 60 + rec.minute;
      slot = Math.min(47, Math.max(0, Math.round(mins / 30)));
    }

    const dateKey = makeDateKey(targetYear, targetMonth, targetDay);
    let dayProfile = dayMap.get(dateKey);
    if (!dayProfile) {
      dayProfile = {
        dateKey,
        displayDate: makeDisplayDate(targetYear, targetMonth, targetDay),
        loadKw: new Array(INTERVALS_PER_DAY).fill(0),
        kwExport: new Array(INTERVALS_PER_DAY).fill(0),
        kvarExport: new Array(INTERVALS_PER_DAY).fill(0),
        kvarImport: new Array(INTERVALS_PER_DAY).fill(0),
      };
      dayMap.set(dateKey, dayProfile);
    }

    dayProfile.loadKw[slot] = rec.kwImport;
    dayProfile.kwExport[slot] = rec.kwExport;
    dayProfile.kvarExport[slot] = rec.kvarExport;
    dayProfile.kvarImport[slot] = rec.kvarImport;
  }

  const days = Array.from(dayMap.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  if (projectConfig.dayMetaList && projectConfig.dayMetaList.length === days.length) {
    for (let i = 0; i < days.length; i++) {
      days[i].dateKey = projectConfig.dayMetaList[i].dateKey;
      days[i].displayDate = projectConfig.dayMetaList[i].displayDate;
    }
  }

  return {
    metadata: {
      device,
      meterType,
      fileName: projectConfig.fileName ?? file.name,
      totalRecords: records.length,
      isImported: true,
      timeConvention,
    },
    days,
    parameters: projectConfig.parameters,
    sliderLocks: projectConfig.sliderLocks,
    financialConfig: projectConfig.financialConfig,
    autoSizeScope: projectConfig.autoSizeScope,
    selectedDayIndex: projectConfig.selectedDayIndex,
    hasFullProjectState: Boolean(
      projectConfig.parameters || projectConfig.financialConfig || projectConfig.sliderLocks
    ),
  };
}

function getNextDisplayDate(dateKey: string): string | null {
  const m = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const dt = new Date(
    Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10) + 1)
  );
  return makeDisplayDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function formatDateTimeForExport(
  dateKey: string,
  displayDate: string,
  intervalIdx: number,
  timeConvention: TimeConvention
): string {
  const label = formatIntervalLabel(intervalIdx, timeConvention);
  if (timeConvention === 'end_time' && label === '24:00') {
    const nextDate = getNextDisplayDate(dateKey);
    if (nextDate) return `${nextDate} 0:00`;
    return `${displayDate} 24:00`;
  }
  const [hh, mm] = label.split(':');
  return `${displayDate} ${parseInt(hh, 10)}:${mm}`;
}

function csvEscapeCell(val: string | number | boolean): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function getExportDayIdentifiers(day: { dateKey: string; displayDate: string }): {
  dateKey: string;
  dateLabel: string;
} {
  if (day.dateKey === 'BENCHMARK') {
    return { dateKey: '2026-08-01', dateLabel: '01-08-26' };
  }
  if (day.dateKey === 'BLANK') {
    return { dateKey: '2026-01-01', dateLabel: '01-01-26' };
  }
  return { dateKey: day.dateKey, dateLabel: day.displayDate };
}

function buildProjectConfigRows(
  days: LoadedDayProfile[],
  metadata: MeterDatasetMetadata,
  params: SimulationParams,
  options?: ProjectExportOptions
): Array<[string, string, string | number | boolean, string]> {
  const locks = options?.sliderLocks ?? DEFAULT_SLIDER_LOCKS;
  const fin = options?.financialConfig ?? DEFAULT_FINANCIAL_CONFIG;
  const custom = fin.customTariff ?? DEFAULT_CUSTOM_TARIFF;
  const scope = options?.autoSizeScope ?? 'all_days';
  const selectedDayIndex = options?.selectedDayIndex ?? 0;

  const hasSpecialDayKeys = days.some(
    (d) => d.dateKey === 'BENCHMARK' || d.dateKey === 'BLANK'
  );
  const dayDateKeysJson = hasSpecialDayKeys
    ? JSON.stringify(days.map((d) => ({ dateKey: d.dateKey, displayDate: d.displayDate })))
    : '';

  return [
    ['Metadata', 'device', metadata.device, 'Meter or facility identifier'],
    ['Metadata', 'meterType', metadata.meterType, 'Interval profile type'],
    ['Metadata', 'fileName', metadata.fileName, 'Source dataset name'],
    ['Metadata', 'timeConvention', metadata.timeConvention, 'start_time | end_time'],
    ['Metadata', 'autoSizeScope', scope, 'all_days | active_day'],
    ['Metadata', 'selectedDayIndex', selectedDayIndex, 'Selected day index'],
    ...(dayDateKeysJson
      ? [
          [
            'Metadata',
            'dayDateKeysJson',
            dayDateKeysJson,
            'Preserved non-calendar template day identifiers',
          ] as [string, string, string | number | boolean, string],
        ]
      : []),

    ['Configuration', 'targetCapKw', params.targetCapKw, 'kW'],
    ['Configuration', 'transformerLimitKw', params.transformerLimitKw, 'kW'],
    ['Configuration', 'solarPeakKw', params.solarPeakKw, 'kWp'],
    ['Configuration', 'bessCapacityKwh', params.bessCapacityKwh, 'kWh'],
    ['Configuration', 'bessPowerKw', params.bessPowerKw, 'kW'],
    ['Configuration', 'chargingStrategy', params.chargingStrategy, 'cap_aware | offpeak_solar | excess_solar'],

    ['Slider Locks', 'lock_targetCapKw', locks.targetCapKw, 'boolean'],
    ['Slider Locks', 'lock_transformerLimitKw', locks.transformerLimitKw, 'boolean'],
    ['Slider Locks', 'lock_solarPeakKw', locks.solarPeakKw, 'boolean'],
    ['Slider Locks', 'lock_bessCapacityKwh', locks.bessCapacityKwh, 'boolean'],
    ['Slider Locks', 'lock_bessPowerKw', locks.bessPowerKw, 'boolean'],

    ['Settings', 'roundTripEfficiencyPct', params.roundTripEfficiencyPct, '%'],
    ['Settings', 'socMinPct', params.socMinPct, '%'],
    ['Settings', 'socMaxPct', params.socMaxPct, '%'],
    ['Settings', 'initialSocPct', params.initialSocPct, '%'],
    ['Settings', 'solarProfileId', params.solarProfileId, 'Regional 12-mo PVSyst reference profile'],
    ['Settings', 'solarSpecificYieldKwhPerKwp', params.solarSpecificYieldKwhPerKwp, 'kWh/kWp/day'],
    ['Settings', 'loadScalePct', params.loadScalePct, '%'],
    ['Settings', 'peakStartMinutes', params.peakStartMinutes, 'minutes from 00:00'],
    ['Settings', 'peakEndMinutes', params.peakEndMinutes, 'minutes from 00:00'],
    ['Settings', 'offPeakChargeToTransformer', params.offPeakChargeToTransformer, 'boolean'],

    ['Financial & Rates', 'capexPreset', fin.capexPreset, 'bess | hybrid | turnkey | custom'],
    ['Financial & Rates', 'manualCapexRm', fin.manualCapexRm, 'RM'],
    ['Financial & Rates', 'autoScalePresetCapex', fin.autoScalePresetCapex, 'boolean'],
    ['Financial & Rates', 'materialCostAutoScale', fin.materialCostAutoScale, 'boolean'],
    ['Financial & Rates', 'materialCostPctOfCapex', fin.materialCostPctOfCapex, '% CAPEX'],
    ['Financial & Rates', 'manualMaterialCostRm', fin.manualMaterialCostRm, 'RM'],
    ['Financial & Rates', 'bessUnitKwhRm', fin.bessUnitKwhRm, 'RM/kWh'],
    ['Financial & Rates', 'bessUnitKwRm', fin.bessUnitKwRm, 'RM/kW'],
    ['Financial & Rates', 'pvUnitKwRm', fin.pvUnitKwRm, 'RM/kWp'],
    ['Financial & Rates', 'turnkeyMultiplier', fin.turnkeyMultiplier, 'factor'],
    ['Financial & Rates', 'omMode', fin.omMode, 'pct_capex | fixed_rm'],
    ['Financial & Rates', 'omPctOfCapex', fin.omPctOfCapex, '%/yr'],
    ['Financial & Rates', 'omFixedRmPerYear', fin.omFixedRmPerYear, 'RM/yr'],
    ['Financial & Rates', 'operatingDaysPerYear', fin.operatingDaysPerYear, 'days/yr'],
    ['Financial & Rates', 'horizonYears', fin.horizonYears, 'years'],
    ['Financial & Rates', 'tariffId', fin.tariffId, 'TNB tariff ID or custom'],
    ['Financial & Rates', 'lvEeiEnabled', fin.lvEeiEnabled, 'boolean'],
    ['Financial & Rates', 'savingsBasis', fin.savingsBasis, 'pv_bess | bess_only'],
    ['Financial & Rates', 'tariffEscalationEnabled', fin.tariffEscalationEnabled, 'boolean'],
    ['Financial & Rates', 'tariffEscalationIntervalYears', fin.tariffEscalationIntervalYears, 'years'],
    ['Financial & Rates', 'tariffEscalationRatePct', fin.tariffEscalationRatePct, '% per interval'],
    ['Financial & Rates', 'caRebateEnabled', fin.caRebateEnabled, 'boolean'],
    ['Financial & Rates', 'caYear1Pct', fin.caYear1Pct, '% of CAPEX (Year 1)'],
    ['Financial & Rates', 'gitaRebateEnabled', fin.gitaRebateEnabled, 'boolean'],
    ['Financial & Rates', 'gitaBaseRatePct', fin.gitaBaseRatePct ?? DEFAULT_FINANCIAL_CONFIG.gitaBaseRatePct, '% of Material Cost (Base Rate)'],
    ['Financial & Rates', 'gitaY1Pct', fin.gitaSchedulePct?.[0] ?? DEFAULT_GITA_SCHEDULE_PCT[0], 'Share of GITA % (Year 1)'],
    ['Financial & Rates', 'gitaY2Pct', fin.gitaSchedulePct?.[1] ?? DEFAULT_GITA_SCHEDULE_PCT[1], 'Share of GITA % (Year 2)'],
    ['Financial & Rates', 'gitaY3Pct', fin.gitaSchedulePct?.[2] ?? DEFAULT_GITA_SCHEDULE_PCT[2], 'Share of GITA % (Year 3)'],
    ['Financial & Rates', 'gitaY4Pct', fin.gitaSchedulePct?.[3] ?? DEFAULT_GITA_SCHEDULE_PCT[3], 'Share of GITA % (Year 4)'],
    ['Financial & Rates', 'gitaY5Pct', fin.gitaSchedulePct?.[4] ?? DEFAULT_GITA_SCHEDULE_PCT[4], 'Share of GITA % (Year 5)'],
    ['Financial & Rates', 'gitaY6Pct', fin.gitaSchedulePct?.[5] ?? DEFAULT_GITA_SCHEDULE_PCT[5], 'Share of GITA % (Year 6)'],
    ['Financial & Rates', 'pvAttenuationEnabled', fin.pvAttenuationEnabled ?? DEFAULT_FINANCIAL_CONFIG.pvAttenuationEnabled, 'boolean'],
    ['Financial & Rates', 'pvFirstYearAttenuationPct', fin.pvFirstYearAttenuationPct ?? DEFAULT_FINANCIAL_CONFIG.pvFirstYearAttenuationPct, '% PV Year 1 attenuation'],
    ['Financial & Rates', 'pvAnnualAttenuationPct', fin.pvAnnualAttenuationPct ?? DEFAULT_FINANCIAL_CONFIG.pvAnnualAttenuationPct, '% PV annual attenuation Year 2+'],
    ['Financial & Rates', 'afaRateRmPerKwh', fin.afaRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.afaRateRmPerKwh, 'RM/kWh AFA (Automatic Fuel Adjustment)'],
    ['Financial & Rates', 'smpRateRmPerKwh', fin.smpRateRmPerKwh ?? DEFAULT_FINANCIAL_CONFIG.smpRateRmPerKwh, 'RM/kWh SMP (Excess Export Credit)'],
    ['Financial & Rates', 'kwtbbRatePct', fin.kwtbbRatePct ?? DEFAULT_FINANCIAL_CONFIG.kwtbbRatePct, '% KWTBB of Current Month Usage Charge'],
    ['Financial & Rates', 'custom_peakEnergySenPerKwh', custom.peakEnergySenPerKwh, 'sen/kWh'],
    ['Financial & Rates', 'custom_offPeakEnergySenPerKwh', custom.offPeakEnergySenPerKwh, 'sen/kWh'],
    ['Financial & Rates', 'custom_capacityValue', custom.capacityValue, 'RM/kW or sen/kWh'],
    ['Financial & Rates', 'custom_capacityUnit', custom.capacityUnit, 'rm_per_kw | sen_per_kwh'],
    ['Financial & Rates', 'custom_networkValue', custom.networkValue, 'RM/kW or sen/kWh'],
    ['Financial & Rates', 'custom_networkUnit', custom.networkUnit, 'rm_per_kw | sen_per_kwh'],
    ['Financial & Rates', 'custom_retailRmPerMonth', custom.retailRmPerMonth, 'RM/mo'],
    ['Financial & Rates', 'custom_mdScope', custom.mdScope, 'peak_only | all_hours'],
  ];
}

export function buildDispatchCsv(
  days: LoadedDayProfile[],
  dayResults: DaySimulationResult[],
  metadata: MeterDatasetMetadata,
  params: SimulationParams,
  options?: ProjectExportOptions
): string {
  const metaRows = [
    `Device,${csvEscapeCell(metadata.device)}`,
    `Meter Type,${csvEscapeCell(metadata.meterType)}`,
    [
      'Date / End Time',
      'kW Import (Base Load)',
      'kW Export',
      'kVAR Export',
      'kVAR Import',
      'Solar PV (kW)',
      'Net Before BESS (kW)',
      'BESS Power (kW)',
      'Net After BESS (kW)',
      'Peak Shaved (kW)',
      'Target Cap (kW)',
      'SOC Start (%)',
      'SOC End (%)',
      'Stored Energy (kWh)',
      'Conversion Loss (kWh)',
      'Operating State',
    ].join(','),
  ];

  const dataRows: string[] = [];
  for (let d = 0; d < dayResults.length; d++) {
    const dayRes = dayResults[d];
    const daySource = days[d];
    const { dateKey, dateLabel } = getExportDayIdentifiers(dayRes);
    for (const r of dayRes.output.intervals) {
      const ts = formatDateTimeForExport(
        dateKey,
        dateLabel,
        r.interval,
        metadata.timeConvention
      );
      const baseLoadKw = daySource?.loadKw[r.interval] ?? r.loadKw;
      const kwExport = daySource?.kwExport[r.interval] ?? 0;
      const kvarExport = daySource?.kvarExport[r.interval] ?? 0;
      const kvarImport = daySource?.kvarImport[r.interval] ?? 0;

      dataRows.push(
        [
          ts,
          baseLoadKw.toFixed(4),
          kwExport.toFixed(4),
          kvarExport.toFixed(4),
          kvarImport.toFixed(4),
          r.pvKw.toFixed(2),
          r.netBeforeKw.toFixed(2),
          r.bessKw.toFixed(2),
          r.netAfterKw.toFixed(2),
          r.peakShavedKw.toFixed(2),
          params.targetCapKw.toFixed(2),
          r.socStartPct.toFixed(2),
          r.socEndPct.toFixed(2),
          r.energyEndKwh.toFixed(2),
          r.lossesKwh.toFixed(3),
          csvEscapeCell(r.stateLabel),
        ].join(',')
      );
    }
  }

  const configRows = buildProjectConfigRows(days, metadata, params, options).map(
    ([section, key, val, unit]) =>
      ['#PROJECT_CONFIG', csvEscapeCell(section), csvEscapeCell(key), csvEscapeCell(val), csvEscapeCell(unit)].join(',')
  );

  return [
    ...metaRows,
    ...dataRows,
    '',
    '#PROJECT_CONFIG,Section,Key,Value,Notes',
    ...configRows,
  ].join('\n');
}

export function exportMeterAndDispatchWorkbook(
  days: LoadedDayProfile[],
  dayResults: DaySimulationResult[],
  metadata: MeterDatasetMetadata,
  params: SimulationParams,
  options?: ProjectExportOptions
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Standard Utility Meter Format (30-min intervals)
  const loadRows: (string | number)[][] = [
    ['Device', metadata.device],
    ['Meter Type', metadata.meterType],
    ['Date / End Time', 'kW Export', 'kW Import', 'kVAR Export', 'kVAR Import'],
  ];

  // Sheet 2: Simulated 30-Min BESS Dispatch Ledger
  const dispatchRows: (string | number)[][] = [
    ['Device', metadata.device, 'Target Cap (kW)', params.targetCapKw],
    ['BESS Rating', `${params.bessPowerKw} kW / ${params.bessCapacityKwh} kWh`, 'Δt (h)', 0.5],
    [
      'Date / End Time',
      'Time Label',
      'kW Import (kW)',
      'Solar PV (kW)',
      'Net Before BESS (kW)',
      'BESS Power (kW)',
      'Net After BESS (kW)',
      'Peak Shaved (kW)',
      'Target Cap (kW)',
      'SOC End (%)',
      'Stored Energy (kWh)',
      'Conversion Loss (kWh)',
      'Operating State',
    ],
  ];

  for (let d = 0; d < days.length; d++) {
    const day = days[d];
    const res = dayResults[d];
    const { dateKey, dateLabel } = getExportDayIdentifiers(day);

    for (let i = 0; i < INTERVALS_PER_DAY; i++) {
      const ts = formatDateTimeForExport(
        dateKey,
        dateLabel,
        i,
        metadata.timeConvention
      );
      loadRows.push([
        ts,
        Number((day.kwExport[i] ?? 0).toFixed(4)),
        Number((day.loadKw[i] ?? 0).toFixed(4)),
        Number((day.kvarExport[i] ?? 0).toFixed(4)),
        Number((day.kvarImport[i] ?? 0).toFixed(4)),
      ]);

      const r = res?.output.intervals[i];
      if (r) {
        dispatchRows.push([
          ts,
          formatIntervalLabel(i, metadata.timeConvention),
          Number(r.loadKw.toFixed(2)),
          Number(r.pvKw.toFixed(2)),
          Number(r.netBeforeKw.toFixed(2)),
          Number(r.bessKw.toFixed(2)),
          Number(r.netAfterKw.toFixed(2)),
          Number(r.peakShavedKw.toFixed(2)),
          Number(params.targetCapKw.toFixed(2)),
          Number(r.socEndPct.toFixed(2)),
          Number(r.energyEndKwh.toFixed(2)),
          Number(r.lossesKwh.toFixed(3)),
          r.stateLabel,
        ]);
      }
    }
  }

  // Sheet 3: Full Project Config (Configuration, Slider Locks, Settings, Financial & Rates)
  const configSheetRows: (string | number | boolean)[][] = [
    ['Section', 'Key', 'Value', 'Notes'],
    ...buildProjectConfigRows(days, metadata, params, options),
  ];

  const wsLoad = XLSX.utils.aoa_to_sheet(loadRows);
  const wsDispatch = XLSX.utils.aoa_to_sheet(dispatchRows);
  const wsConfig = XLSX.utils.aoa_to_sheet(configSheetRows);
  XLSX.utils.book_append_sheet(wb, wsLoad, 'Load Profile');
  XLSX.utils.book_append_sheet(wb, wsDispatch, 'Simulated Dispatch');
  XLSX.utils.book_append_sheet(wb, wsConfig, 'Project Config');

  const safeSlug = getSafeFileSlug(metadata);
  XLSX.writeFile(wb, `${safeSlug}-30min-peak-shaving.xlsx`);
}

function getSafeFileSlug(metadata: MeterDatasetMetadata): string {
  return (
    metadata.device
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'microgrid'
  );
}

function triggerBlobDownload(content: string, mimeType: string, fileName: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportDispatchCsvFile(
  days: LoadedDayProfile[],
  dayResults: DaySimulationResult[],
  metadata: MeterDatasetMetadata,
  params: SimulationParams,
  options?: ProjectExportOptions
): void {
  const csv = buildDispatchCsv(days, dayResults, metadata, params, options);
  const safeSlug = getSafeFileSlug(metadata);
  triggerBlobDownload(
    csv,
    'text/csv;charset=utf-8;',
    `${safeSlug}-30min-peak-shaving.csv`
  );
}

export function buildDispatchJson(
  days: LoadedDayProfile[],
  dayResults: DaySimulationResult[],
  metadata: MeterDatasetMetadata,
  params: SimulationParams,
  options?: ProjectExportOptions
): string {
  const criticalDaysSummary = dayResults
    .map((res) => ({
      dateKey: res.dateKey,
      displayDate: res.displayDate,
      originalMaxLoadKw: Number(res.originalMaxLoadKw.toFixed(2)),
      originalPeakTime: formatIntervalLabel(res.originalPeakInterval, metadata.timeConvention),
      peakBeforeKw: Number(res.output.summary.peakBeforeKw.toFixed(2)),
      peakAfterKw: Number(res.output.summary.peakAfterKw.toFixed(2)),
      peakReductionKw: Number(res.output.summary.peakReductionKw.toFixed(2)),
      peakReductionPct: Number(res.output.summary.peakReductionPct.toFixed(2)),
      hoursAboveCapBefore: Number(res.output.summary.hoursAboveCapBefore.toFixed(1)),
      hoursAboveCapAfter: Number(res.output.summary.hoursAboveCapAfter.toFixed(1)),
      minSocPct: Number(res.output.summary.minSocPct.toFixed(2)),
      maxSocPct: Number(res.output.summary.maxSocPct.toFixed(2)),
      totalLoadKwh: Number(res.output.summary.totalLoadKwh.toFixed(2)),
      totalPvKwh: Number(res.output.summary.totalPvKwh.toFixed(2)),
      totalBessDischargedKwh: Number(res.output.summary.totalBessDischargedKwh.toFixed(2)),
      totalBessChargedKwh: Number(res.output.summary.totalBessChargedKwh.toFixed(2)),
    }))
    .sort((a, b) => b.originalMaxLoadKw - a.originalMaxLoadKw);

  const sliderLocks = options?.sliderLocks ?? DEFAULT_SLIDER_LOCKS;
  const financialConfig = options?.financialConfig ?? DEFAULT_FINANCIAL_CONFIG;

  const payload = {
    metadata: {
      schemaVersion: 2,
      device: metadata.device,
      meterType: metadata.meterType,
      sourceFile: metadata.fileName,
      timeConvention: metadata.timeConvention,
      autoSizeScope: options?.autoSizeScope ?? 'all_days',
      selectedDayIndex: options?.selectedDayIndex ?? 0,
      dtHours: 0.5,
      totalDays: days.length,
      totalRecords: metadata.totalRecords,
      exportedAt: new Date().toISOString(),
    },
    parameters: {
      targetCapKw: params.targetCapKw,
      transformerLimitKw: params.transformerLimitKw,
      bessPowerKw: params.bessPowerKw,
      bessCapacityKwh: params.bessCapacityKwh,
      roundTripEfficiencyPct: params.roundTripEfficiencyPct,
      socMinPct: params.socMinPct,
      socMaxPct: params.socMaxPct,
      initialSocPct: params.initialSocPct,
      solarPeakKw: params.solarPeakKw,
      solarProfileId: params.solarProfileId,
      solarSpecificYieldKwhPerKwp: params.solarSpecificYieldKwhPerKwp,
      loadScalePct: params.loadScalePct,
      chargingStrategy: params.chargingStrategy,
      peakStartMinutes: params.peakStartMinutes,
      peakEndMinutes: params.peakEndMinutes,
      offPeakChargeToTransformer: params.offPeakChargeToTransformer,
    },
    sliderLocks: { ...sliderLocks },
    financialConfig: {
      ...financialConfig,
      gitaSchedulePct: [...(financialConfig.gitaSchedulePct ?? DEFAULT_GITA_SCHEDULE_PCT)],
      customTariff: { ...financialConfig.customTariff },
    },
    criticalDaysSummary,
    days: dayResults.map((res, dIdx) => {
      const sourceDay = days[dIdx];
      const { dateKey, dateLabel } = getExportDayIdentifiers(res);
      return {
        dateKey: res.dateKey,
        displayDate: res.displayDate,
        intervals: res.output.intervals.map((r) => ({
          dateEndTime: formatDateTimeForExport(
            dateKey,
            dateLabel,
            r.interval,
            metadata.timeConvention
          ),
          timeLabel: r.label,
          kwImport: Number((sourceDay?.loadKw[r.interval] ?? r.loadKw).toFixed(4)),
          kwExport: Number((sourceDay?.kwExport[r.interval] ?? 0).toFixed(4)),
          kvarExport: Number((sourceDay?.kvarExport[r.interval] ?? 0).toFixed(4)),
          kvarImport: Number((sourceDay?.kvarImport[r.interval] ?? 0).toFixed(4)),
          solarPvKw: Number(r.pvKw.toFixed(2)),
          netBeforeBessKw: Number(r.netBeforeKw.toFixed(2)),
          bessPowerKw: Number(r.bessKw.toFixed(2)),
          netAfterBessKw: Number(r.netAfterKw.toFixed(2)),
          peakShavedKw: Number(r.peakShavedKw.toFixed(2)),
          targetCapKw: params.targetCapKw,
          socStartPct: Number(r.socStartPct.toFixed(2)),
          socEndPct: Number(r.socEndPct.toFixed(2)),
          storedEnergyKwh: Number(r.energyEndKwh.toFixed(2)),
          conversionLossKwh: Number(r.lossesKwh.toFixed(3)),
          operatingState: r.stateLabel,
        })),
      };
    }),
  };

  return JSON.stringify(payload, null, 2);
}

export function exportDispatchJsonFile(
  days: LoadedDayProfile[],
  dayResults: DaySimulationResult[],
  metadata: MeterDatasetMetadata,
  params: SimulationParams,
  options?: ProjectExportOptions
): void {
  const json = buildDispatchJson(days, dayResults, metadata, params, options);
  const safeSlug = getSafeFileSlug(metadata);
  triggerBlobDownload(
    json,
    'application/json;charset=utf-8;',
    `${safeSlug}-30min-peak-shaving.json`
  );
}
