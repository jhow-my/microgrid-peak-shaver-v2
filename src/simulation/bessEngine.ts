export type ChargingStrategy = 'cap_aware' | 'offpeak_solar' | 'excess_solar';
export type TimeConvention = 'start_time' | 'end_time';

export const INTERVALS_PER_DAY = 48;
export const DT_HOURS = 0.5;

export type IntervalOperatingState =
  | 'shaving_cap_met'
  | 'shaving_soc_floor'
  | 'shaving_power_limited'
  | 'cap_exceeded_depleted'
  | 'charging_grid_solar'
  | 'charging_solar_excess'
  | 'idle_full'
  | 'idle_standby'
  | 'exporting_solar';

export interface LoadedDayProfile {
  dateKey: string; // YYYY-MM-DD (sortable)
  displayDate: string; // DD-MM-YY or readable label
  loadKw: number[]; // 48 half-hourly kW Import values
  kwExport: number[]; // 48 half-hourly kW Export values
  kvarExport: number[]; // 48 half-hourly kVAR Export values
  kvarImport: number[]; // 48 half-hourly kVAR Import values
}

export interface MeterDatasetMetadata {
  device: string;
  meterType: string;
  fileName: string;
  totalRecords: number;
  isImported: boolean;
  timeConvention: TimeConvention;
}

export interface SimulationParams {
  /** Target grid import peak cap P_cap (kW) */
  targetCapKw: number;
  /** Maximum transformer / grid import limit (kW) */
  transformerLimitKw: number;
  /** BESS maximum charge/discharge power rating P_BESS,max (kW) */
  bessPowerKw: number;
  /** BESS nameplate energy capacity E_nom (kWh) */
  bessCapacityKwh: number;
  /** Round-trip efficiency eta_RT (%), split symmetrically eta_c = eta_d = sqrt(eta_RT) */
  roundTripEfficiencyPct: number;
  /** Minimum allowable SOC (%) */
  socMinPct: number;
  /** Maximum allowable SOC (%) */
  socMaxPct: number;
  /** Initial SOC at day 0 interval 00:00 (%) */
  initialSocPct: number;
  /** Peak solar PV array rating (kW) */
  solarPeakKw: number;
  /** Selected regional 12-month solar reference profile ID (default 'johor') */
  solarProfileId: SolarProfileId;
  /** Target daily net solar specific yield Y_target (kWh/kWp/day, default 3.25) */
  solarSpecificYieldKwhPerKwp: number;
  /** Commercial load scale multiplier (%) */
  loadScalePct: number;
  /** Charging dispatch rule */
  chargingStrategy: ChargingStrategy;
  /** Selected peak shaving period start in minutes from 00:00 (0..1410) */
  peakStartMinutes: number;
  /** Selected peak shaving period end in minutes from 00:00 (30..1440) */
  peakEndMinutes: number;
  /** When a sub-24h peak period is active, allow off-peak charging up to transformerLimitKw */
  offPeakChargeToTransformer: boolean;
  /** Base 48-interval (30-min) commercial load curve (kW) */
  baseLoadProfileKw: number[];
  /** Base normalized 48-interval (30-min) solar PV profile (0..1 fraction of peak) */
  basePvNormalized: number[];
}

export interface IntervalResult {
  interval: number; // 0..47
  hour: number; // 0..24
  minute: number; // 0 | 30
  label: string; // HH:MM
  inPeakPeriod: boolean;
  loadKw: number;
  pvKw: number;
  netBeforeKw: number;
  bessKw: number; // > 0 charging, < 0 discharging
  netAfterKw: number;
  peakShavedKw: number; // max(0, netBefore - netAfter) when discharging
  socStartPct: number;
  socEndPct: number;
  energyStartKwh: number;
  energyEndKwh: number;
  lossesKwh: number;
  state: IntervalOperatingState;
  stateLabel: string;
  stateGlyph: string;
  aboveCap: boolean;
  socFloorHit: boolean;
  powerLimited: boolean;
}

export interface SimulationSummary {
  isPeakWindowActive: boolean;
  peakWindowIntervals: number;
  peakBeforeKw: number;
  peakBeforeInterval: number;
  peakAfterKw: number;
  peakAfterInterval: number;
  peakReductionKw: number;
  peakReductionPct: number;
  peakWindowBeforeKw: number;
  peakWindowBeforeInterval: number;
  peakWindowAfterKw: number;
  peakWindowAfterInterval: number;
  peakWindowReductionKw: number;
  peakWindowReductionPct: number;
  rawLoadPeakKw: number;
  rawLoadPeakInterval: number;
  rawLoadPeakWindowKw: number;
  rawLoadPeakWindowInterval: number;
  intervalsAboveCapBefore: number;
  intervalsAboveCapAfter: number;
  hoursAboveCapBefore: number;
  hoursAboveCapAfter: number;
  intervalsAboveCapBeforeInWindow: number;
  intervalsAboveCapInWindow: number;
  hoursAboveCapBeforeInWindow: number;
  hoursAboveCapInWindow: number;
  minSocPct: number;
  minSocKwh: number;
  minSocInterval: number | null;
  maxSocPct: number;
  maxSocKwh: number;
  socFloorHitInterval: number | null;
  socFloorHitInWindowInterval: number | null;
  totalLoadKwh: number;
  totalPvKwh: number;
  totalGridImportBeforeKwh: number;
  totalGridImportAfterKwh: number;
  totalExportedSolarKwh: number;
  totalBessDischargedKwh: number;
  totalBessChargedKwh: number;
  totalConversionLossesKwh: number;
  effectiveRoundTripPct: number;
  etaC: number;
  etaD: number;
  eMinKwh: number;
  eMaxKwh: number;
  startEnergyKwh: number;
  endEnergyKwh: number;
  solarProfileId: SolarProfileId;
  month: number | null;
  pvSeasonalFactor: number;
  pvEffectivePeakKw: number;
}

export interface SimulationOutput {
  intervals: IntervalResult[];
  summary: SimulationSummary;
}

export interface DaySimulationResult {
  dateKey: string;
  displayDate: string;
  output: SimulationOutput;
  originalMaxLoadKw: number;
  originalPeakInterval: number;
}

const HOURLY_BASE_LOAD_KW: number[] = [
  295, 285, 290, 300, 320, 380, 490, 630, 760, 870, 940, 990,
  1020, 1005, 970, 930, 900, 970, 1000, 1000, 840, 690, 510, 370,
];

/**
 * Extensible registry of regional 12-month hourly Solar PV reference profiles.
 * Add new Malaysian or regional location entries here to make them selectable
 * in CONFIGURATION -> SETTING -> SOLAR PROFILES.
 */
export type SolarProfileId = 'johor' | 'kuala_lumpur' | 'perak' | 'penang';

export const DEFAULT_SOLAR_PROFILE_ID: SolarProfileId = 'johor';

export interface SolarProfileDefinition {
  id: SolarProfileId;
  name: string;
  regionLabel: string;
  coordinates: string;
  sourceLabel: string;
  subtitle: string;
  modalHeader: string;
  /** 12 months (0=Jan..11=Dec) x 24 hours (0..23) reference Wh */
  hourlyByMonthWh: readonly (readonly number[])[];
  monthlyDailySumWh: readonly number[];
  sumRefAvgWh: number;
  annualMeanHourlyFactors: readonly number[];
  monthlyHourlyFactors: readonly (readonly number[])[];
  /** Smooth bell-shaped 30-min (48-slot) normalized factors conserving hourly energy sums */
  annualMeanHalfHourlyFactors: readonly number[];
  monthlyHalfHourlyFactors: readonly (readonly number[])[];
}

/**
 * Disaggregates 24 hourly average values into 48 smooth 30-minute interval averages
 * via an area-preserving cubic histospline (C1 smooth cumulative energy curve):
 *   - Conserves exact hourly energy: 0.5 * (out[2*h] + out[2*h + 1]) === hourlyValues[h]
 *   - Produces a smooth bell-shaped progression across sunrise, solar noon, and sunset
 *   - Enforces non-negativity and strict zero at night hours where hourlyValues[h] === 0
 */
export function disaggregateHourlyTo30MinBell(hourlyValues: readonly number[]): number[] {
  const n = 24;
  const out = new Array<number>(INTERVALS_PER_DAY).fill(0);
  const first = hourlyValues.findIndex((v) => v > 0);
  if (first === -1) return out;

  let last = first;
  for (let i = n - 1; i >= 0; i--) {
    if ((hourlyValues[i] ?? 0) > 0) {
      last = i;
      break;
    }
  }

  // Solve tridiagonal system for instantaneous knot power p[h] at hour boundaries h = 0..24
  // with clamped zero endpoints p[first] = 0, p[last + 1] = 0:
  //   p[h - 1] + 4 * p[h] + p[h + 1] = 3 * (E[h - 1] + E[h])
  const p = new Array<number>(n + 1).fill(0);
  const len = last - first;
  if (len > 0) {
    const a = new Array<number>(len).fill(1);
    const b = new Array<number>(len).fill(4);
    const c = new Array<number>(len).fill(1);
    const d = new Array<number>(len).fill(0);
    for (let k = 0; k < len; k++) {
      const h = first + 1 + k;
      d[k] = 3 * (Math.max(0, hourlyValues[h - 1] ?? 0) + Math.max(0, hourlyValues[h] ?? 0));
    }
    for (let k = 1; k < len; k++) {
      const w = a[k] / b[k - 1];
      b[k] -= w * c[k - 1];
      d[k] -= w * d[k - 1];
    }
    const sol = new Array<number>(len).fill(0);
    sol[len - 1] = d[len - 1] / b[len - 1];
    for (let k = len - 2; k >= 0; k--) {
      sol[k] = (d[k] - c[k] * sol[k + 1]) / b[k];
    }
    for (let k = 0; k < len; k++) {
      p[first + 1 + k] = Math.max(0, sol[k]);
    }
  }

  for (let h = 0; h < n; h++) {
    const energyHour = Math.max(0, hourlyValues[h] ?? 0);
    if (energyHour <= 0) {
      out[2 * h] = 0;
      out[2 * h + 1] = 0;
      continue;
    }
    // Exact half-hour split from cubic Hermite cumulative curve: delta = 0.25 * (p[h + 1] - p[h])
    // Clamped to [-energyHour, +energyHour] so both half-hour values stay >= 0 while preserving mean
    const rawDelta = 0.25 * (p[h + 1] - p[h]);
    const delta = Math.max(-energyHour, Math.min(energyHour, rawDelta));
    out[2 * h] = energyHour - delta;
    out[2 * h + 1] = energyHour + delta;
  }

  return out;
}

function buildSolarProfileDefinition(
  config: {
    id: SolarProfileId;
    name: string;
    regionLabel: string;
    coordinates: string;
    sourceLabel: string;
    subtitle: string;
    modalHeader: string;
  },
  hourlyByHourMonthWh: readonly (readonly number[])[]
): SolarProfileDefinition {
  const hourlyByMonthWh = Array.from({ length: 12 }, (_, mIdx) =>
    hourlyByHourMonthWh.map((row) => row[mIdx] ?? 0)
  );
  const monthlyDailySumWh = hourlyByMonthWh.map((hours) =>
    hours.reduce((acc, v) => acc + v, 0)
  );
  const sumRefAvgWh = monthlyDailySumWh.reduce((acc, v) => acc + v, 0) / 12;
  const annualMeanHourlyFactors = Array.from({ length: 24 }, (_, h) => {
    const meanWh =
      hourlyByMonthWh.reduce((acc, monthHours) => acc + (monthHours[h] ?? 0), 0) / 12;
    return sumRefAvgWh > 0 ? meanWh / sumRefAvgWh : 0;
  });
  const monthlyHourlyFactors = hourlyByMonthWh.map((monthHours) =>
    monthHours.map((wh) => (sumRefAvgWh > 0 ? wh / sumRefAvgWh : 0))
  );
  const annualMeanHalfHourlyFactors = disaggregateHourlyTo30MinBell(annualMeanHourlyFactors);
  const monthlyHalfHourlyFactors = monthlyHourlyFactors.map((monthFactors) =>
    disaggregateHourlyTo30MinBell(monthFactors)
  );

  return {
    ...config,
    hourlyByMonthWh,
    monthlyDailySumWh,
    sumRefAvgWh,
    annualMeanHourlyFactors,
    monthlyHourlyFactors,
    annualMeanHalfHourlyFactors,
    monthlyHalfHourlyFactors,
  };
}

/**
 * 12-month (Jan–Dec) average hourly Solar PV reference profile E_ref(m, h) in Wh
 * for Johor (2.022882°, 103.311456°) from Global Solar Atlas across 1-hour intervals (00:00–24:00).
 */
const JOHOR_HOURLY_PV_BY_HOUR_MONTH_WH: readonly (readonly number[])[] = [
  /* 0 - 1   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 1 - 2   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 2 - 3   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 3 - 4   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 4 - 5   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 5 - 6   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 6 - 7   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 7 - 8   */ [722, 560, 962, 2460, 2939, 2155, 1235, 1330, 2335, 3641, 3360, 1781],
  /* 8 - 9   */ [11599, 12228, 13721, 16119, 15625, 13562, 12691, 13305, 16003, 17517, 16539, 13289],
  /* 9 - 10  */ [24855, 28185, 32291, 33022, 30100, 27269, 26170, 27641, 33385, 31672, 30359, 25754],
  /* 10 - 11 */ [36300, 41656, 45175, 45237, 42137, 38584, 37755, 39279, 42509, 43652, 41827, 36330],
  /* 11 - 12 */ [44688, 52320, 53008, 53594, 50333, 46233, 45813, 47182, 49907, 51904, 49210, 44160],
  /* 12 - 13 */ [48951, 57227, 57577, 57152, 53063, 48922, 48234, 49822, 52631, 54061, 51226, 47687],
  /* 13 - 14 */ [48924, 57056, 56642, 54943, 50696, 46896, 47038, 47437, 49566, 50789, 47623, 45854],
  /* 14 - 15 */ [44391, 52341, 50516, 46067, 43751, 41196, 41213, 41297, 41825, 42432, 39108, 39539],
  /* 15 - 16 */ [37875, 44807, 42209, 35337, 33025, 32449, 32598, 33367, 33778, 32011, 28722, 31715],
  /* 16 - 17 */ [27884, 34345, 33450, 24039, 21245, 22188, 23161, 23640, 25637, 21542, 18597, 22421],
  /* 17 - 18 */ [16333, 21276, 17809, 12453, 11167, 12099, 13844, 13749, 12042, 9830, 9530, 12145],
  /* 18 - 19 */ [4787, 7151, 5525, 3194, 2885, 3362, 4397, 4045, 2837, 1588, 1612, 2822],
  /* 19 - 20 */ [0, 148, 32, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 20 - 21 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 21 - 22 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 22 - 23 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 23 - 24 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

/**
 * 12-month (Jan–Dec) average hourly Solar PV reference profile E_ref(m, h) in Wh
 * for Kuala Lumpur (3.151696°, 101.694237°) from Global Solar Atlas across 1-hour intervals (00:00–24:00).
 */
const KUALA_LUMPUR_HOURLY_PV_BY_HOUR_MONTH_WH: readonly (readonly number[])[] = [
  /* 0 - 1   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 1 - 2   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 2 - 3   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 3 - 4   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 4 - 5   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 5 - 6   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 6 - 7   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 7 - 8   */ [331, 296, 554, 1483, 2230, 1660, 1303, 1293, 1789, 2845, 2633, 1132],
  /* 8 - 9   */ [10247, 10722, 12011, 13713, 13639, 12081, 10998, 11544, 13668, 15535, 15264, 12030],
  /* 9 - 10  */ [24782, 27383, 29880, 30317, 27816, 25525, 23749, 25552, 30417, 29658, 29161, 25483],
  /* 10 - 11 */ [38490, 42445, 45307, 43958, 40859, 37603, 36189, 37898, 42325, 42549, 41612, 37545],
  /* 11 - 12 */ [48139, 53395, 54132, 52228, 49523, 46118, 44334, 46705, 49197, 51489, 49242, 46085],
  /* 12 - 13 */ [51602, 57535, 58142, 56482, 52949, 50226, 48017, 50490, 52176, 53863, 50784, 47708],
  /* 13 - 14 */ [49549, 55620, 56229, 53959, 51280, 48681, 47066, 48505, 49719, 50292, 46436, 45497],
  /* 14 - 15 */ [42508, 48457, 49370, 45973, 43907, 42951, 42616, 43158, 42891, 41892, 38185, 38254],
  /* 15 - 16 */ [33950, 38863, 39771, 34684, 34213, 33959, 35343, 35515, 35493, 33253, 28650, 29913],
  /* 16 - 17 */ [23628, 27634, 31111, 23444, 23038, 23337, 25821, 25539, 27336, 23427, 18812, 20792],
  /* 17 - 18 */ [13874, 16728, 15927, 12489, 12890, 13187, 15540, 14963, 13127, 11198, 9313, 11586],
  /* 18 - 19 */ [4770, 6258, 5512, 3850, 3932, 4324, 5596, 4965, 3258, 2267, 1944, 2909],
  /* 19 - 20 */ [27, 252, 174, 0, 0, 66, 192, 80, 0, 0, 0, 0],
  /* 20 - 21 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 21 - 22 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 22 - 23 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 23 - 24 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

/**
 * 12-month (Jan–Dec) average hourly Solar PV reference profile E_ref(m, h) in Wh
 * for Perak (4.812181°, 100.979791°) from Global Solar Atlas across 1-hour intervals (00:00–24:00).
 */
const PERAK_HOURLY_PV_BY_HOUR_MONTH_WH: readonly (readonly number[])[] = [
  /* 0 - 1   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 1 - 2   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 2 - 3   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 3 - 4   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 4 - 5   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 5 - 6   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 6 - 7   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 7 - 8   */ [196, 104, 262, 1106, 1991, 1360, 1131, 1071, 1532, 2338, 1728, 702],
  /* 8 - 9   */ [9511, 9710, 10932, 12630, 12551, 11674, 10252, 10970, 12366, 14113, 13159, 11249],
  /* 9 - 10  */ [24796, 27562, 28710, 30155, 26445, 25123, 23111, 25533, 28020, 28065, 27010, 24798],
  /* 10 - 11 */ [39660, 44845, 45593, 46261, 40699, 38409, 36709, 39585, 41393, 42629, 41288, 38455],
  /* 11 - 12 */ [51278, 57235, 57482, 55767, 50786, 48652, 46917, 48588, 50601, 52434, 50985, 48691],
  /* 12 - 13 */ [57400, 64019, 63975, 61642, 55446, 53165, 52205, 53458, 55023, 55416, 54665, 53066],
  /* 13 - 14 */ [57772, 64776, 63969, 60744, 54357, 52617, 51855, 52917, 52691, 52365, 51820, 52347],
  /* 14 - 15 */ [52195, 59341, 57967, 53196, 47798, 46768, 46283, 47271, 45056, 45355, 43550, 45952],
  /* 15 - 16 */ [42362, 49172, 46572, 40371, 36747, 37210, 37793, 37760, 36605, 35123, 31933, 35632],
  /* 16 - 17 */ [29974, 35027, 35276, 26401, 24542, 25872, 25809, 25850, 27776, 23421, 20620, 23605],
  /* 17 - 18 */ [16889, 20608, 18502, 13848, 13026, 14550, 15085, 14799, 12512, 10563, 10130, 12600],
  /* 18 - 19 */ [5093, 7235, 6157, 4441, 4225, 4983, 5455, 5171, 3078, 2050, 1928, 2767],
  /* 19 - 20 */ [32, 204, 226, 112, 96, 174, 265, 203, 0, 0, 0, 0],
  /* 20 - 21 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 21 - 22 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 22 - 23 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 23 - 24 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

/**
 * 12-month (Jan–Dec) average hourly Solar PV reference profile E_ref(m, h) in Wh
 * for Penang (5.370188°, 100.253300°) from Global Solar Atlas across 1-hour intervals (00:00–24:00).
 */
const PENANG_HOURLY_PV_BY_HOUR_MONTH_WH: readonly (readonly number[])[] = [
  /* 0 - 1   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 1 - 2   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 2 - 3   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 3 - 4   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 4 - 5   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 5 - 6   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 6 - 7   */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 7 - 8   */ [58, 34, 209, 666, 1297, 1205, 632, 544, 1087, 1493, 1066, 412],
  /* 8 - 9   */ [4495, 4627, 5335, 8609, 9864, 9535, 8509, 7830, 8830, 6975, 6819, 5570],
  /* 9 - 10  */ [18500, 19982, 24213, 28486, 23853, 23221, 21506, 23632, 25694, 26402, 27858, 22417],
  /* 10 - 11 */ [39960, 43657, 42339, 41839, 35639, 34751, 33628, 37353, 37676, 37838, 39950, 38881],
  /* 11 - 12 */ [51386, 55726, 51537, 47141, 44635, 43447, 43140, 44240, 44082, 46005, 47310, 48599],
  /* 12 - 13 */ [56901, 61004, 56272, 51768, 49914, 48952, 49349, 49704, 49199, 50279, 50473, 52835],
  /* 13 - 14 */ [56587, 61577, 58702, 54753, 52316, 51239, 51633, 51874, 50775, 50865, 50028, 52294],
  /* 14 - 15 */ [51577, 58862, 57918, 53129, 49471, 47858, 48779, 49512, 48209, 47686, 44720, 46725],
  /* 15 - 16 */ [44776, 52553, 51886, 45199, 41631, 40111, 41777, 42474, 41917, 39951, 35114, 37762],
  /* 16 - 17 */ [33000, 40463, 40352, 31423, 29185, 28957, 30954, 30787, 32072, 27728, 22963, 26075],
  /* 17 - 18 */ [19215, 24449, 22235, 16567, 15985, 16816, 18381, 17597, 15415, 12894, 10891, 13872],
  /* 18 - 19 */ [6439, 8743, 7562, 5182, 5021, 5812, 6803, 6251, 4162, 2691, 2250, 3415],
  /* 19 - 20 */ [123, 314, 346, 165, 162, 275, 375, 273, 0, 0, 0, 0],
  /* 20 - 21 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 21 - 22 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 22 - 23 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* 23 - 24 */ [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

export const SOLAR_PROFILES: Record<SolarProfileId, SolarProfileDefinition> = {
  johor: buildSolarProfileDefinition(
    {
      id: 'johor',
      name: 'Johor',
      regionLabel: 'Johor',
      coordinates: '2.022882°, 103.311456°',
      sourceLabel: 'Global Solar Atlas',
      subtitle: '12-month hourly baseline · 2.022882°, 103.311456°',
      modalHeader: 'SOLAR PROFILE · JOHOR (12-MONTH HOURLY REFERENCE)',
    },
    JOHOR_HOURLY_PV_BY_HOUR_MONTH_WH
  ),
  kuala_lumpur: buildSolarProfileDefinition(
    {
      id: 'kuala_lumpur',
      name: 'Kuala Lumpur',
      regionLabel: 'Kuala Lumpur',
      coordinates: '3.151696°, 101.694237°',
      sourceLabel: 'Global Solar Atlas',
      subtitle: '12-month hourly baseline · 3.151696°, 101.694237°',
      modalHeader: 'SOLAR PROFILE · KUALA LUMPUR (12-MONTH HOURLY REFERENCE)',
    },
    KUALA_LUMPUR_HOURLY_PV_BY_HOUR_MONTH_WH
  ),
  perak: buildSolarProfileDefinition(
    {
      id: 'perak',
      name: 'Perak',
      regionLabel: 'Perak',
      coordinates: '4.812181°, 100.979791°',
      sourceLabel: 'Global Solar Atlas',
      subtitle: '12-month hourly baseline · 4.812181°, 100.979791°',
      modalHeader: 'SOLAR PROFILE · PERAK (12-MONTH HOURLY REFERENCE)',
    },
    PERAK_HOURLY_PV_BY_HOUR_MONTH_WH
  ),
  penang: buildSolarProfileDefinition(
    {
      id: 'penang',
      name: 'Penang',
      regionLabel: 'Penang',
      coordinates: '5.370188°, 100.253300°',
      sourceLabel: 'Global Solar Atlas',
      subtitle: '12-month hourly baseline · 5.370188°, 100.253300°',
      modalHeader: 'SOLAR PROFILE · PENANG (12-MONTH HOURLY REFERENCE)',
    },
    PENANG_HOURLY_PV_BY_HOUR_MONTH_WH
  ),
};

export const SOLAR_PROFILE_LIST: readonly SolarProfileDefinition[] = Object.values(SOLAR_PROFILES);

export function getSolarProfile(
  profileId?: SolarProfileId | string | null
): SolarProfileDefinition {
  if (profileId && typeof profileId === 'string') {
    const normalized = profileId.trim().toLowerCase() as SolarProfileId;
    if (normalized in SOLAR_PROFILES) {
      return SOLAR_PROFILES[normalized];
    }
    const slugNormalized = normalized.replace(/[\s-]+/g, '_') as SolarProfileId;
    if (slugNormalized in SOLAR_PROFILES) {
      return SOLAR_PROFILES[slugNormalized];
    }
    const matchedByName = SOLAR_PROFILE_LIST.find(
      (p) => p.name.toLowerCase() === normalized || p.regionLabel.toLowerCase() === normalized
    );
    if (matchedByName) return matchedByName;
  }
  return SOLAR_PROFILES[DEFAULT_SOLAR_PROFILE_ID];
}

export const MONTH_SHORT_NAMES: readonly string[] = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const MONTHLY_HOURLY_PV_WH: readonly (readonly number[])[] =
  SOLAR_PROFILES[DEFAULT_SOLAR_PROFILE_ID].hourlyByMonthWh;

export const MONTHLY_PV_DAILY_SUM_WH: readonly number[] =
  SOLAR_PROFILES[DEFAULT_SOLAR_PROFILE_ID].monthlyDailySumWh;

/** Annual mean daily PV reference sum across all 12 months (Johor default: 358,464.25 Wh) */
export const PV_REF_SUM_AVG_WH: number = SOLAR_PROFILES[DEFAULT_SOLAR_PROFILE_ID].sumRefAvgWh;

/** Annual mean 24-hour normalized factor f_avg(h) = mean_m(E_ref(m, h)) / Sum_ref_avg */
export const ANNUAL_MEAN_HOURLY_PV_FACTORS: readonly number[] =
  SOLAR_PROFILES[DEFAULT_SOLAR_PROFILE_ID].annualMeanHourlyFactors;

/** Precomputed 24-hour normalized factors f(m, h) = E_ref(m, h) / Sum_ref_avg for months 1..12 */
export const MONTHLY_HOURLY_PV_FACTORS: readonly (readonly number[])[] =
  SOLAR_PROFILES[DEFAULT_SOLAR_PROFILE_ID].monthlyHourlyFactors;

function interpolate24To48(hourly: number[], wrapLastToFirst = false): number[] {
  const result: number[] = [];
  for (let h = 0; h < 24; h++) {
    const curr = hourly[h] ?? 0;
    const next = h < 23 ? (hourly[h + 1] ?? curr) : wrapLastToFirst ? (hourly[0] ?? curr) : curr;
    result.push(Math.round(curr * 1000) / 1000);
    result.push(Math.round(((curr + next) / 2) * 1000) / 1000);
  }
  return result;
}

/**
 * 48-interval (30-min) commercial benchmark load profile (kW).
 */
export const DEFAULT_BASE_LOAD_48_KW: number[] = interpolate24To48(HOURLY_BASE_LOAD_KW, true);

/**
 * 48-interval (30-min) annual-mean bell-interpolated normalized PV factors f_30,avg(t) (1/h).
 */
export const DEFAULT_PV_NORMALIZED_48: number[] = [
  ...SOLAR_PROFILES[DEFAULT_SOLAR_PROFILE_ID].annualMeanHalfHourlyFactors,
];

export const DEFAULT_SOLAR_SPECIFIC_YIELD_KWH_PER_KWP = 3.25;

/**
 * Parses calendar month m (1..12) from a YYYY-MM-DD (or DD-MM-YY) date string, or numeric month.
 * Returns null when no calendar month is present (e.g., 'BENCHMARK', 'BLANK').
 */
export function extractCalendarMonth(dateKeyOrMonth?: string | number | null): number | null {
  if (typeof dateKeyOrMonth === 'number') {
    if (Number.isFinite(dateKeyOrMonth)) {
      const m = Math.floor(dateKeyOrMonth);
      return m >= 1 && m <= 12 ? m : null;
    }
    return null;
  }
  if (!dateKeyOrMonth || typeof dateKeyOrMonth !== 'string') return null;
  const trimmed = dateKeyOrMonth.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const m = parseInt(isoMatch[2], 10);
    return m >= 1 && m <= 12 ? m : null;
  }
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmyMatch) {
    const m = parseInt(dmyMatch[2], 10);
    return m >= 1 && m <= 12 ? m : null;
  }
  return null;
}

/**
 * Returns the 24-element hourly normalized factor array f(m, h) = E_ref(m, h) / Sum_ref_avg
 * for calendar month m (1..12), or the 12-month annual mean profile if m is null.
 */
export function getMonthlyHourlyPvFactors(
  month: number | null,
  profileId?: SolarProfileId | string | null
): readonly number[] {
  const profile = getSolarProfile(profileId);
  if (month !== null && month >= 1 && month <= 12) {
    return profile.monthlyHourlyFactors[month - 1];
  }
  return profile.annualMeanHourlyFactors;
}

/**
 * Returns the 48-element 30-min bell-interpolated normalized factor array f_30(m, idx)
 * for calendar month m (1..12), or the 12-month annual mean profile if m is null.
 * Conserves exact hourly reference energy: 0.5 * (f_30[2*h] + f_30[2*h + 1]) === f(m, h).
 */
export function getMonthlyHalfHourlyPvFactors(
  month: number | null,
  profileId?: SolarProfileId | string | null
): readonly number[] {
  const profile = getSolarProfile(profileId);
  if (month !== null && month >= 1 && month <= 12) {
    return profile.monthlyHalfHourlyFactors[month - 1];
  }
  return profile.annualMeanHalfHourlyFactors;
}

/**
 * Returns the seasonal multiplier Sum(m) / Sum_ref_avg for calendar month m (1..12), or 1.0 for annual mean.
 */
export function getMonthlySeasonalMultiplier(
  month: number | null,
  profileId?: SolarProfileId | string | null
): number {
  const profile = getSolarProfile(profileId);
  if (month !== null && month >= 1 && month <= 12 && profile.sumRefAvgWh > 0) {
    return (profile.monthlyDailySumWh[month - 1] ?? profile.sumRefAvgWh) / profile.sumRefAvgWh;
  }
  return 1;
}

/**
 * Computes the 48-interval bell-interpolated PV generation profile (kW) for a given day/month:
 * P_PV(t) = PV_ARRAY_PEAK * f_30(m, idx) * Y_target.
 */
export function computeDayPvKw48(
  solarPeakKw: number,
  targetSpecificYieldKwhPerKwp: number,
  dateKeyOrMonth?: string | number | null,
  profileId?: SolarProfileId | string | null
): number[] {
  const month = extractCalendarMonth(dateKeyOrMonth);
  const factors = getMonthlyHalfHourlyPvFactors(month, profileId);
  const safeYield = Math.max(0, targetSpecificYieldKwhPerKwp);
  const safePeak = Math.max(0, solarPeakKw);
  return Array.from({ length: INTERVALS_PER_DAY }, (_, idx) => safePeak * (factors[idx] ?? 0) * safeYield);
}

export function formatMonthShortLabel(month: number | null): string {
  if (month !== null && month >= 1 && month <= 12) {
    return MONTH_SHORT_NAMES[month - 1];
  }
  return '12-Mo Mean';
}

export const DEFAULT_BENCHMARK_DAY: LoadedDayProfile = {
  dateKey: 'BENCHMARK',
  displayDate: 'Benchmark Day',
  loadKw: [...DEFAULT_BASE_LOAD_48_KW],
  kwExport: new Array(INTERVALS_PER_DAY).fill(0),
  kvarExport: new Array(INTERVALS_PER_DAY).fill(0),
  kvarImport: new Array(INTERVALS_PER_DAY).fill(0),
};

export const BLANK_DAY: LoadedDayProfile = {
  dateKey: 'BLANK',
  displayDate: 'Blank Day',
  loadKw: new Array(INTERVALS_PER_DAY).fill(0),
  kwExport: new Array(INTERVALS_PER_DAY).fill(0),
  kvarExport: new Array(INTERVALS_PER_DAY).fill(0),
  kvarImport: new Array(INTERVALS_PER_DAY).fill(0),
};

export const DEFAULT_METADATA: MeterDatasetMetadata = {
  device: 'Commercial Reference',
  meterType: '30-Min Interval Model',
  fileName: 'Built-in Benchmark',
  totalRecords: 48,
  isImported: false,
  timeConvention: 'start_time',
};

export const BLANK_METADATA: MeterDatasetMetadata = {
  device: 'Blank Project',
  meterType: '30-Min Interval Model',
  fileName: 'Blank Project (Clean Slate)',
  totalRecords: INTERVALS_PER_DAY,
  isImported: false,
  timeConvention: 'start_time',
};

export const DEFAULT_PARAMS: SimulationParams = {
  targetCapKw: 650,
  transformerLimitKw: 1200,
  bessPowerKw: 400,
  bessCapacityKwh: 1200,
  roundTripEfficiencyPct: 92,
  socMinPct: 15,
  socMaxPct: 90,
  initialSocPct: 50,
  solarPeakKw: 820,
  solarProfileId: DEFAULT_SOLAR_PROFILE_ID,
  solarSpecificYieldKwhPerKwp: DEFAULT_SOLAR_SPECIFIC_YIELD_KWH_PER_KWP,
  loadScalePct: 100,
  chargingStrategy: 'offpeak_solar',
  peakStartMinutes: 840,
  peakEndMinutes: 1320,
  offPeakChargeToTransformer: true,
  baseLoadProfileKw: [...DEFAULT_BASE_LOAD_48_KW],
  basePvNormalized: [...DEFAULT_PV_NORMALIZED_48],
};

export const BLANK_PARAMS: SimulationParams = {
  ...DEFAULT_PARAMS,
  targetCapKw: 0,
  transformerLimitKw: 0,
  bessPowerKw: 0,
  bessCapacityKwh: 0,
  solarPeakKw: 0,
  baseLoadProfileKw: new Array(INTERVALS_PER_DAY).fill(0),
  basePvNormalized: [...DEFAULT_PV_NORMALIZED_48],
};

export interface SimulationPreset {
  id: string;
  label: string;
  summary: string;
  overrides: Partial<SimulationParams>;
}

export const SIMULATION_PRESETS: SimulationPreset[] = [
  {
    id: 'benchmark',
    label: 'Commercial Benchmark',
    summary: '400 kW / 1,200 kWh · 820 kW PV · 650 kW Cap',
    overrides: {
      targetCapKw: 650,
      transformerLimitKw: 1200,
      bessPowerKw: 400,
      bessCapacityKwh: 1200,
      roundTripEfficiencyPct: 92,
      socMinPct: 15,
      socMaxPct: 90,
      initialSocPct: 50,
      solarPeakKw: 820,
      solarSpecificYieldKwhPerKwp: DEFAULT_SOLAR_SPECIFIC_YIELD_KWH_PER_KWP,
      loadScalePct: 100,
      chargingStrategy: 'cap_aware',
      peakStartMinutes: 840,
      peakEndMinutes: 1320,
      offPeakChargeToTransformer: true,
    },
  },
  {
    id: 'aggressive_cap',
    label: 'Aggressive 550 kW Cap',
    summary: '600 kW / 1,800 kWh BESS sized for 550 kW target',
    overrides: {
      targetCapKw: 550,
      transformerLimitKw: 1200,
      bessPowerKw: 600,
      bessCapacityKwh: 1800,
      roundTripEfficiencyPct: 92,
      socMinPct: 15,
      socMaxPct: 90,
      initialSocPct: 50,
      solarPeakKw: 820,
      solarSpecificYieldKwhPerKwp: DEFAULT_SOLAR_SPECIFIC_YIELD_KWH_PER_KWP,
      loadScalePct: 100,
      chargingStrategy: 'cap_aware',
      peakStartMinutes: 840,
      peakEndMinutes: 1320,
      offPeakChargeToTransformer: true,
    },
  },
  {
    id: 'high_solar',
    label: 'Solar-Only Charging',
    summary: '1,250 kW PV · Excess solar capture without grid import',
    overrides: {
      targetCapKw: 650,
      transformerLimitKw: 1200,
      bessPowerKw: 400,
      bessCapacityKwh: 1200,
      roundTripEfficiencyPct: 94,
      socMinPct: 10,
      socMaxPct: 90,
      initialSocPct: 30,
      solarPeakKw: 1250,
      solarSpecificYieldKwhPerKwp: DEFAULT_SOLAR_SPECIFIC_YIELD_KWH_PER_KWP,
      loadScalePct: 100,
      chargingStrategy: 'excess_solar',
      peakStartMinutes: 840,
      peakEndMinutes: 1320,
      offPeakChargeToTransformer: true,
    },
  },
  {
    id: 'cloudy_stress',
    label: 'Cloudy Day Stress Test',
    summary: '1.50 kWh/kWp/d Yield · Midday & evening demand pressure',
    overrides: {
      targetCapKw: 650,
      transformerLimitKw: 1200,
      bessPowerKw: 400,
      bessCapacityKwh: 1200,
      roundTripEfficiencyPct: 92,
      socMinPct: 15,
      socMaxPct: 90,
      initialSocPct: 50,
      solarPeakKw: 820,
      solarSpecificYieldKwhPerKwp: 1.5,
      loadScalePct: 100,
      chargingStrategy: 'cap_aware',
      peakStartMinutes: 840,
      peakEndMinutes: 1320,
      offPeakChargeToTransformer: true,
    },
  },
];

const EPS = 1e-6;

export function formatMinutesHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  const hour = Math.floor(clamped / 60);
  const minute = clamped % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function isFullDayPeakWindow(startMinutes: number, endMinutes: number): boolean {
  return (startMinutes <= 0 && endMinutes >= 1440) || startMinutes === endMinutes;
}

export function isIntervalInPeakWindow(
  interval: number,
  startMinutes: number,
  endMinutes: number
): boolean {
  if (isFullDayPeakWindow(startMinutes, endMinutes)) return true;
  const slotStart = interval * 30;
  const slotEnd = (interval + 1) * 30;
  if (startMinutes < endMinutes) {
    return slotStart >= startMinutes && slotEnd <= endMinutes;
  }
  // Overnight wrap-around window (e.g., 20:00 to 06:00)
  return slotStart >= startMinutes || slotEnd <= endMinutes;
}

export function countIntervalsInPeakWindow(startMinutes: number, endMinutes: number): number {
  let count = 0;
  for (let i = 0; i < INTERVALS_PER_DAY; i++) {
    if (isIntervalInPeakWindow(i, startMinutes, endMinutes)) count++;
  }
  return count;
}

export function formatPeakWindowRange(startMinutes: number, endMinutes: number): string {
  if (isFullDayPeakWindow(startMinutes, endMinutes)) {
    return '00:00–24:00';
  }
  return `${formatMinutesHHMM(startMinutes)}–${formatMinutesHHMM(endMinutes)}`;
}

export function formatIntervalLabel(
  interval: number,
  convention: TimeConvention = 'start_time'
): string {
  const safe = ((interval % INTERVALS_PER_DAY) + INTERVALS_PER_DAY) % INTERVALS_PER_DAY;
  const totalMinutes = convention === 'end_time' ? (safe + 1) * 30 : safe * 30;
  return formatMinutesHHMM(totalMinutes);
}

export function formatIntervalWindow(
  interval: number,
  convention: TimeConvention = 'start_time'
): string {
  const safe = ((interval % INTERVALS_PER_DAY) + INTERVALS_PER_DAY) % INTERVALS_PER_DAY;
  if (convention === 'end_time') {
    const start = formatMinutesHHMM(safe * 30);
    const end = formatMinutesHHMM((safe + 1) * 30);
    return `${start} – ${end}`;
  }
  const start = formatMinutesHHMM(safe * 30);
  const end = formatMinutesHHMM(((safe + 1) % INTERVALS_PER_DAY) * 30);
  return `${start} – ${end}`;
}

export function runSimulation(
  params: SimulationParams,
  loadOverride48?: number[],
  initialEnergyOverrideKwh?: number,
  timeConvention: TimeConvention = 'start_time',
  dateKeyOrMonth?: string | number | null
): SimulationOutput {
  const etaRt = Math.min(0.999, Math.max(0.5, params.roundTripEfficiencyPct / 100));
  const etaC = Math.sqrt(etaRt);
  const etaD = Math.sqrt(etaRt);

  const safeSocMin = Math.min(params.socMinPct, params.socMaxPct - 1);
  const safeSocMax = Math.max(params.socMaxPct, safeSocMin + 1);
  const capacity = Math.max(0, params.bessCapacityKwh);
  const eMin = capacity * (safeSocMin / 100);
  const eMax = capacity * (safeSocMax / 100);

  const clampedInitSoc = Math.min(safeSocMax, Math.max(safeSocMin, params.initialSocPct));
  const startEnergyKwh =
    initialEnergyOverrideKwh !== undefined
      ? Math.min(eMax, Math.max(eMin, initialEnergyOverrideKwh))
      : capacity * (clampedInitSoc / 100);
  let energy = startEnergyKwh;

  const loadScale = params.loadScalePct / 100;
  const solarProfile = getSolarProfile(params.solarProfileId);
  const month = extractCalendarMonth(dateKeyOrMonth);
  const halfHourlyPvFactors = getMonthlyHalfHourlyPvFactors(month, solarProfile.id);
  const pvSeasonalFactor = getMonthlySeasonalMultiplier(month, solarProfile.id);
  const targetSpecificYield = Math.max(
    0,
    params.solarSpecificYieldKwhPerKwp ?? DEFAULT_SOLAR_SPECIFIC_YIELD_KWH_PER_KWP
  );
  const pvScale = Math.max(0, params.solarPeakKw) * targetSpecificYield;
  const maxMonthlyFactor = Math.max(0, ...halfHourlyPvFactors);
  const pvEffectivePeakKw = pvScale * maxMonthlyFactor;
  const effectiveCap = Math.min(params.targetCapKw, params.transformerLimitKw);

  const peakStartMin = params.peakStartMinutes ?? 0;
  const peakEndMin = params.peakEndMinutes ?? 1440;
  const isPeakWindowActive = !isFullDayPeakWindow(peakStartMin, peakEndMin);

  const activeLoad = loadOverride48 ?? params.baseLoadProfileKw;
  const intervals: IntervalResult[] = [];
  let socFloorHitInterval: number | null = null;
  let socFloorHitInWindowInterval: number | null = null;

  for (let idx = 0; idx < INTERVALS_PER_DAY; idx++) {
    const totalMinutes = timeConvention === 'end_time' ? (idx + 1) * 30 : idx * 30;
    const hour = Math.floor(totalMinutes / 60);
    const minute = totalMinutes % 60;
    const inPeakPeriod = isIntervalInPeakWindow(idx, peakStartMin, peakEndMin);

    // Smooth bell-shaped 30-min factor conserving the hour's reference energy
    const pvFactor = halfHourlyPvFactors[idx] ?? 0;

    const loadKw = Math.max(0, (activeLoad[idx] ?? 0) * loadScale);
    const pvKw = Math.max(0, pvFactor * pvScale);
    const netBeforeKw = loadKw - pvKw;

    const energyStartKwh = energy;
    const socStartPct = capacity > 0 ? (energyStartKwh / capacity) * 100 : 0;

    let bessKw = 0;
    let lossesKwh = 0;
    let socFloorHit = false;
    let powerLimited = false;

    if (inPeakPeriod && netBeforeKw > params.targetCapKw + EPS) {
      const desiredDischargeKw = netBeforeKw - params.targetCapKw;
      const powerCappedDischargeKw = Math.min(params.bessPowerKw, desiredDischargeKw);
      if (desiredDischargeKw > params.bessPowerKw + EPS) {
        powerLimited = true;
      }

      const availableEnergyKwh = Math.max(0, energyStartKwh - eMin);
      const maxDeliverableAcKw = (availableEnergyKwh * etaD) / DT_HOURS;

      const actualDischargeKw = Math.min(powerCappedDischargeKw, maxDeliverableAcKw);
      bessKw = -actualDischargeKw;

      const energyDrawnFromBessKwh = (actualDischargeKw * DT_HOURS) / etaD;
      energy = Math.max(eMin, energyStartKwh - energyDrawnFromBessKwh);
      lossesKwh = energyDrawnFromBessKwh - actualDischargeKw * DT_HOURS;

      if (energy <= eMin + 1e-4 && desiredDischargeKw > actualDischargeKw + 1e-3) {
        socFloorHit = true;
        if (socFloorHitInterval === null) {
          socFloorHitInterval = idx;
        }
        if (inPeakPeriod && socFloorHitInWindowInterval === null) {
          socFloorHitInWindowInterval = idx;
        }
      } else if (
        actualDischargeKw > EPS &&
        Math.abs(energy - eMin) <= 1e-3 &&
        socFloorHitInterval === null
      ) {
        socFloorHit = true;
        socFloorHitInterval = idx;
        if (inPeakPeriod && socFloorHitInWindowInterval === null) {
          socFloorHitInWindowInterval = idx;
        }
      }
    } else if (energyStartKwh < eMax - 1e-4) {
      const slotStartMin = idx * 30;
      const slotEndMin = (idx + 1) * 30;
      const isOffPeakWindow = slotStartMin >= 1320 || slotEndMin <= 360; // 22:00–06:00 overnight
      const isSolarWindow = pvKw > EPS;
      const isExcessSolar = netBeforeKw < -EPS;

      const chargeCeilingKw =
        !inPeakPeriod && params.offPeakChargeToTransformer
          ? params.transformerLimitKw
          : effectiveCap;

      let canCharge = false;
      if (params.chargingStrategy === 'cap_aware') {
        canCharge = netBeforeKw < chargeCeilingKw - EPS;
      } else if (params.chargingStrategy === 'offpeak_solar') {
        canCharge = (isOffPeakWindow || isSolarWindow) && netBeforeKw < chargeCeilingKw - EPS;
      } else if (params.chargingStrategy === 'excess_solar') {
        canCharge = isExcessSolar;
      }

      if (canCharge) {
        const gridHeadroomKw =
          params.chargingStrategy === 'excess_solar'
            ? Math.max(0, -netBeforeKw)
            : Math.max(0, chargeCeilingKw - netBeforeKw);

        const maxChargeBySocKw = (eMax - energyStartKwh) / (etaC * DT_HOURS);
        const actualChargeKw = Math.min(params.bessPowerKw, gridHeadroomKw, maxChargeBySocKw);

        if (actualChargeKw > EPS) {
          bessKw = actualChargeKw;
          const storedEnergyKwh = actualChargeKw * DT_HOURS * etaC;
          energy = Math.min(eMax, energyStartKwh + storedEnergyKwh);
          lossesKwh = actualChargeKw * DT_HOURS - storedEnergyKwh;
        }
      }
    }

    const netAfterKw = netBeforeKw + bessKw;
    const peakShavedKw = bessKw < -EPS ? -bessKw : 0;
    const socEndPct = capacity > 0 ? (energy / capacity) * 100 : 0;
    const aboveCap = inPeakPeriod && netAfterKw > params.targetCapKw + 0.05;

    let state: IntervalOperatingState = 'idle_standby';
    let stateLabel = inPeakPeriod ? 'Standby' : 'Off-Peak Standby';
    let stateGlyph = '○';

    if (bessKw < -EPS) {
      if (socFloorHit) {
        state = 'shaving_soc_floor';
        stateLabel = 'SOC Floor Hit';
        stateGlyph = '▼';
      } else if (powerLimited && aboveCap) {
        state = 'shaving_power_limited';
        stateLabel = 'Power Limited';
        stateGlyph = '▲';
      } else {
        state = 'shaving_cap_met';
        stateLabel = 'Peak Shaving';
        stateGlyph = '●';
      }
    } else if (aboveCap) {
      state = 'cap_exceeded_depleted';
      stateLabel = 'Depleted · Over Cap';
      stateGlyph = '✖';
    } else if (bessKw > EPS) {
      if (netBeforeKw < -EPS) {
        state = 'charging_solar_excess';
        stateLabel = 'Solar Charging';
        stateGlyph = '◈';
      } else {
        state = 'charging_grid_solar';
        stateLabel = 'Charging';
        stateGlyph = '◈';
      }
    } else if (netAfterKw < -EPS) {
      state = 'exporting_solar';
      stateLabel = 'Solar Export';
      stateGlyph = '↗';
    } else if (energy >= eMax - 0.1) {
      state = 'idle_full';
      stateLabel = inPeakPeriod ? 'Charged Reserve' : 'Off-Peak Full';
      stateGlyph = '●';
    }

    intervals.push({
      interval: idx,
      hour,
      minute,
      label: formatIntervalLabel(idx, timeConvention),
      inPeakPeriod,
      loadKw,
      pvKw,
      netBeforeKw,
      bessKw,
      netAfterKw,
      peakShavedKw,
      socStartPct,
      socEndPct,
      energyStartKwh,
      energyEndKwh: energy,
      lossesKwh,
      state,
      stateLabel,
      stateGlyph,
      aboveCap,
      socFloorHit,
      powerLimited,
    });
  }

  let peakBeforeKw = -Infinity;
  let peakBeforeInterval = 0;
  let peakAfterKw = -Infinity;
  let peakAfterTieBeforeKw = -Infinity;
  let peakAfterInterval = 0;
  let peakWindowBeforeKw = -Infinity;
  let peakWindowBeforeInterval = 0;
  let peakWindowAfterKw = -Infinity;
  let peakWindowAfterTieBeforeKw = -Infinity;
  let peakWindowAfterInterval = 0;
  let rawLoadPeakKw = -Infinity;
  let rawLoadPeakTieNetBeforeKw = -Infinity;
  let rawLoadPeakInterval = 0;
  let rawLoadPeakWindowKw = -Infinity;
  let rawLoadPeakWindowTieNetBeforeKw = -Infinity;
  let rawLoadPeakWindowInterval = 0;
  let peakWindowIntervals = 0;

  let minSocPct = Infinity;
  let minSocKwh = Infinity;
  let minSocInterval: number | null = null;
  let maxSocPct = -Infinity;
  let maxSocKwh = -Infinity;

  let intervalsAboveCapBefore = 0;
  let intervalsAboveCapAfter = 0;
  let intervalsAboveCapBeforeInWindow = 0;
  let intervalsAboveCapInWindow = 0;
  let totalLoadKwh = 0;
  let totalPvKwh = 0;
  let totalGridImportBeforeKwh = 0;
  let totalGridImportAfterKwh = 0;
  let totalExportedSolarKwh = 0;
  let totalBessDischargedKwh = 0;
  let totalBessChargedKwh = 0;
  let totalConversionLossesKwh = 0;

  for (const row of intervals) {
    if (
      row.loadKw > rawLoadPeakKw + 1e-4 ||
      (Math.abs(row.loadKw - rawLoadPeakKw) <= 1e-4 &&
        row.netBeforeKw > rawLoadPeakTieNetBeforeKw)
    ) {
      rawLoadPeakKw = row.loadKw;
      rawLoadPeakTieNetBeforeKw = row.netBeforeKw;
      rawLoadPeakInterval = row.interval;
    }
    if (row.netBeforeKw > peakBeforeKw) {
      peakBeforeKw = row.netBeforeKw;
      peakBeforeInterval = row.interval;
    }
    if (
      row.netAfterKw > peakAfterKw + 1e-4 ||
      (Math.abs(row.netAfterKw - peakAfterKw) <= 1e-4 && row.netBeforeKw > peakAfterTieBeforeKw)
    ) {
      peakAfterKw = row.netAfterKw;
      peakAfterTieBeforeKw = row.netBeforeKw;
      peakAfterInterval = row.interval;
    }
    if (row.inPeakPeriod) {
      peakWindowIntervals++;
      if (
        row.loadKw > rawLoadPeakWindowKw + 1e-4 ||
        (Math.abs(row.loadKw - rawLoadPeakWindowKw) <= 1e-4 &&
          row.netBeforeKw > rawLoadPeakWindowTieNetBeforeKw)
      ) {
        rawLoadPeakWindowKw = row.loadKw;
        rawLoadPeakWindowTieNetBeforeKw = row.netBeforeKw;
        rawLoadPeakWindowInterval = row.interval;
      }
      if (row.netBeforeKw > peakWindowBeforeKw) {
        peakWindowBeforeKw = row.netBeforeKw;
        peakWindowBeforeInterval = row.interval;
      }
      if (
        row.netAfterKw > peakWindowAfterKw + 1e-4 ||
        (Math.abs(row.netAfterKw - peakWindowAfterKw) <= 1e-4 &&
          row.netBeforeKw > peakWindowAfterTieBeforeKw)
      ) {
        peakWindowAfterKw = row.netAfterKw;
        peakWindowAfterTieBeforeKw = row.netBeforeKw;
        peakWindowAfterInterval = row.interval;
      }
      if (row.netBeforeKw > params.targetCapKw + 0.05) intervalsAboveCapBeforeInWindow++;
      if (row.netAfterKw > params.targetCapKw + 0.05) intervalsAboveCapInWindow++;
    }
    if (row.socEndPct < minSocPct) {
      minSocPct = row.socEndPct;
      minSocKwh = row.energyEndKwh;
      minSocInterval = row.interval;
    }
    if (row.socEndPct > maxSocPct) {
      maxSocPct = row.socEndPct;
      maxSocKwh = row.energyEndKwh;
    }
    if (row.netBeforeKw > params.targetCapKw + 0.05) intervalsAboveCapBefore++;
    if (row.netAfterKw > params.targetCapKw + 0.05) intervalsAboveCapAfter++;

    totalLoadKwh += row.loadKw * DT_HOURS;
    totalPvKwh += row.pvKw * DT_HOURS;
    totalGridImportBeforeKwh += Math.max(0, row.netBeforeKw) * DT_HOURS;
    totalGridImportAfterKwh += Math.max(0, row.netAfterKw) * DT_HOURS;
    totalExportedSolarKwh += Math.max(0, -row.netAfterKw) * DT_HOURS;

    if (row.bessKw < 0) totalBessDischargedKwh += -row.bessKw * DT_HOURS;
    if (row.bessKw > 0) totalBessChargedKwh += row.bessKw * DT_HOURS;
    totalConversionLossesKwh += row.lossesKwh;
  }

  if (rawLoadPeakKw === -Infinity) {
    rawLoadPeakKw = 0;
  }

  if (peakWindowIntervals === 0) {
    peakWindowBeforeKw = peakBeforeKw;
    peakWindowBeforeInterval = peakBeforeInterval;
    peakWindowAfterKw = peakAfterKw;
    peakWindowAfterInterval = peakAfterInterval;
    rawLoadPeakWindowKw = rawLoadPeakKw;
    rawLoadPeakWindowInterval = rawLoadPeakInterval;
  } else if (rawLoadPeakWindowKw === -Infinity) {
    rawLoadPeakWindowKw = 0;
  }

  const peakReductionKw = Math.max(0, peakBeforeKw - peakAfterKw);
  const peakReductionPct = peakBeforeKw > 0 ? (peakReductionKw / peakBeforeKw) * 100 : 0;

  const peakWindowReductionKw = Math.max(0, peakWindowBeforeKw - peakWindowAfterKw);
  const peakWindowReductionPct =
    peakWindowBeforeKw > 0 ? (peakWindowReductionKw / peakWindowBeforeKw) * 100 : 0;

  return {
    intervals,
    summary: {
      isPeakWindowActive,
      peakWindowIntervals,
      peakBeforeKw,
      peakBeforeInterval,
      peakAfterKw,
      peakAfterInterval,
      peakReductionKw,
      peakReductionPct,
      peakWindowBeforeKw,
      peakWindowBeforeInterval,
      peakWindowAfterKw,
      peakWindowAfterInterval,
      peakWindowReductionKw,
      peakWindowReductionPct,
      rawLoadPeakKw,
      rawLoadPeakInterval,
      rawLoadPeakWindowKw,
      rawLoadPeakWindowInterval,
      intervalsAboveCapBefore,
      intervalsAboveCapAfter,
      hoursAboveCapBefore: intervalsAboveCapBefore * DT_HOURS,
      hoursAboveCapAfter: intervalsAboveCapAfter * DT_HOURS,
      intervalsAboveCapBeforeInWindow,
      intervalsAboveCapInWindow,
      hoursAboveCapBeforeInWindow: intervalsAboveCapBeforeInWindow * DT_HOURS,
      hoursAboveCapInWindow: intervalsAboveCapInWindow * DT_HOURS,
      minSocPct,
      minSocKwh,
      minSocInterval,
      maxSocPct,
      maxSocKwh,
      socFloorHitInterval,
      socFloorHitInWindowInterval,
      totalLoadKwh,
      totalPvKwh,
      totalGridImportBeforeKwh,
      totalGridImportAfterKwh,
      totalExportedSolarKwh,
      totalBessDischargedKwh,
      totalBessChargedKwh,
      totalConversionLossesKwh,
      effectiveRoundTripPct: etaRt * 100,
      etaC,
      etaD,
      eMinKwh: eMin,
      eMaxKwh: eMax,
      startEnergyKwh,
      endEnergyKwh: energy,
      solarProfileId: solarProfile.id,
      month,
      pvSeasonalFactor,
      pvEffectivePeakKw,
    },
  };
}

export function runMultiDaySimulation(
  days: LoadedDayProfile[],
  params: SimulationParams,
  timeConvention: TimeConvention = 'start_time'
): DaySimulationResult[] {
  const results: DaySimulationResult[] = [];
  let carryEnergyKwh: number | undefined = undefined;

  for (const day of days) {
    const output = runSimulation(
      params,
      day.loadKw,
      carryEnergyKwh,
      timeConvention,
      day.dateKey
    );
    carryEnergyKwh = output.summary.endEnergyKwh;

    let originalMaxLoadKw = -Infinity;
    let originalPeakInterval = 0;
    for (let i = 0; i < day.loadKw.length; i++) {
      const val = day.loadKw[i] ?? 0;
      if (val > originalMaxLoadKw) {
        originalMaxLoadKw = val;
        originalPeakInterval = i;
      }
    }

    results.push({
      dateKey: day.dateKey,
      displayDate: day.displayDate,
      output,
      originalMaxLoadKw: originalMaxLoadKw === -Infinity ? 0 : originalMaxLoadKw,
      originalPeakInterval,
    });
  }

  return results;
}

export type AutoSizeScope = 'all_days' | 'active_day';

export interface AutoSizeRequest {
  days: LoadedDayProfile[];
  baseParams: SimulationParams;
  desiredMaxDemandKw: number;
  peakStartMinutes: number;
  peakEndMinutes: number;
  scope: AutoSizeScope;
  activeDayIndex: number;
  offPeakChargeToTransformer: boolean;
  timeConvention: TimeConvention;
}

export interface AutoSizeResult {
  recommendedPowerKw: number;
  recommendedCapacityKwh: number;
  usableCapacityKwh: number;
  rawRequiredPowerKw: number;
  rawRequiredUsableKwh: number;
  singleDayEnergyCapacityKwh: number;
  evaluatedDaysCount: number;
  peakPeriodIntervalsPerDay: number;
  feasible: boolean;
  alreadyCompliant: boolean;
  issueReason: string | null;
  suggestOffPeakRecharge: boolean;
  driverDayIndex: number;
  driverDisplayDate: string;
  driverIntervalIndex: number;
  driverPeakBeforeKw: number;
  driverPeakEnergyDayIndex: number;
  driverPeakEnergyDisplayDate: string;
  bessDriverDayIndex: number;
  bessDriverDisplayDate: string;
  bessDriverIntervalIndex: number;
  bessDriverMinSocPct: number;
  bessDriverMaxSocPct: number;
  maxPeakAfterInWindowKw: number;
  totalBreachIntervalsInWindow: number;
  socFloorHitsInWindow: number;
  minSocObservedPct: number;
}

function evaluateAutoSizeCandidate(
  evalDays: LoadedDayProfile[],
  testParams: SimulationParams,
  desiredMaxDemandKw: number,
  timeConvention: TimeConvention
): {
  passes: boolean;
  maxPeakAfterInWindowKw: number;
  totalBreachIntervalsInWindow: number;
  socFloorHitsInWindow: number;
  minSocObservedPct: number;
  bessDriverLocalIdx: number;
  bessDriverIntervalIndex: number;
  bessDriverMinSocPct: number;
  bessDriverMaxSocPct: number;
} {
  const results = runMultiDaySimulation(evalDays, testParams, timeConvention);
  const safeSocMin = Math.min(testParams.socMinPct, testParams.socMaxPct - 1);
  const eMin = Math.max(0, testParams.bessCapacityKwh) * (safeSocMin / 100);

  let maxPeakAfterInWindowKw = -Infinity;
  let totalBreachIntervalsInWindow = 0;
  let socFloorHitsInWindow = 0;
  let minSocObservedPct = Infinity;
  let floorViolation = false;

  let bessDriverLocalIdx = 0;
  let bessDriverIntervalIndex = 0;
  let bessDriverMinSocPct = results[0]?.output.summary.minSocPct ?? testParams.initialSocPct;
  let bessDriverMaxSocPct = results[0]?.output.summary.maxSocPct ?? testParams.initialSocPct;
  let bessDriverScoreDischarged = -1;
  let bessDriverNearFloor = false;

  for (let d = 0; d < results.length; d++) {
    const res = results[d];
    const s = res.output.summary;
    if (s.minSocPct < minSocObservedPct) {
      minSocObservedPct = s.minSocPct;
    }

    const isNearFloor = testParams.bessCapacityKwh > 0 && s.minSocPct <= safeSocMin + 0.5;
    if (isNearFloor && !bessDriverNearFloor) {
      bessDriverNearFloor = true;
      bessDriverLocalIdx = d;
      bessDriverIntervalIndex = s.minSocInterval ?? 0;
      bessDriverMinSocPct = s.minSocPct;
      bessDriverMaxSocPct = s.maxSocPct;
      bessDriverScoreDischarged = s.totalBessDischargedKwh;
    } else if (isNearFloor === bessDriverNearFloor) {
      const moreDischarged = s.totalBessDischargedKwh > bessDriverScoreDischarged + 0.05;
      const tieMoreSwing =
        Math.abs(s.totalBessDischargedKwh - bessDriverScoreDischarged) <= 0.05 &&
        s.maxSocPct - s.minSocPct > bessDriverMaxSocPct - bessDriverMinSocPct + 0.05;
      if (moreDischarged || tieMoreSwing) {
        bessDriverLocalIdx = d;
        bessDriverIntervalIndex = s.minSocInterval ?? 0;
        bessDriverMinSocPct = s.minSocPct;
        bessDriverMaxSocPct = s.maxSocPct;
        bessDriverScoreDischarged = s.totalBessDischargedKwh;
      }
    }

    for (const row of res.output.intervals) {
      if (!row.inPeakPeriod) continue;
      if (row.netAfterKw > maxPeakAfterInWindowKw) {
        maxPeakAfterInWindowKw = row.netAfterKw;
      }
      if (row.netAfterKw > desiredMaxDemandKw + 0.05) {
        totalBreachIntervalsInWindow++;
      }
      if (row.socFloorHit) {
        socFloorHitsInWindow++;
      }
      if (testParams.bessCapacityKwh > 0 && row.energyEndKwh <= eMin + 0.02 && row.bessKw < -EPS) {
        floorViolation = true;
      }
    }
  }

  const passes =
    totalBreachIntervalsInWindow === 0 && socFloorHitsInWindow === 0 && !floorViolation;

  return {
    passes,
    maxPeakAfterInWindowKw: maxPeakAfterInWindowKw === -Infinity ? 0 : maxPeakAfterInWindowKw,
    totalBreachIntervalsInWindow,
    socFloorHitsInWindow,
    minSocObservedPct: minSocObservedPct === Infinity ? testParams.initialSocPct : minSocObservedPct,
    bessDriverLocalIdx,
    bessDriverIntervalIndex,
    bessDriverMinSocPct,
    bessDriverMaxSocPct,
  };
}

export function autoSizeBessSystem(req: AutoSizeRequest): AutoSizeResult {
  const safeDays = req.days.length > 0 ? req.days : [DEFAULT_BENCHMARK_DAY];
  const safeActiveIdx = Math.max(0, Math.min(safeDays.length - 1, req.activeDayIndex));
  const evalDays = req.scope === 'active_day' ? [safeDays[safeActiveIdx]] : safeDays;
  const indexOffset = req.scope === 'active_day' ? safeActiveIdx : 0;

  const etaRt = Math.min(0.999, Math.max(0.5, req.baseParams.roundTripEfficiencyPct / 100));
  const etaD = Math.sqrt(etaRt);
  const safeSocMin = Math.min(req.baseParams.socMinPct, req.baseParams.socMaxPct - 1);
  const safeSocMax = Math.max(req.baseParams.socMaxPct, safeSocMin + 1);
  const usableSocFraction = Math.max(0.01, (safeSocMax - safeSocMin) / 100);

  const loadScale = req.baseParams.loadScalePct / 100;
  const targetSpecificYield = Math.max(
    0,
    req.baseParams.solarSpecificYieldKwhPerKwp ?? DEFAULT_SOLAR_SPECIFIC_YIELD_KWH_PER_KWP
  );
  const pvScale = Math.max(0, req.baseParams.solarPeakKw) * targetSpecificYield;
  const peakPeriodIntervalsPerDay = countIntervalsInPeakWindow(
    req.peakStartMinutes,
    req.peakEndMinutes
  );

  let rawRequiredPowerKw = 0;
  let driverDayLocalIdx = 0;
  let driverIntervalIndex = 0;
  let driverPeakBeforeKw = -Infinity;

  let maxSingleDayAcShaveKwh = 0;
  let driverPeakEnergyLocalIdx = 0;

  for (let d = 0; d < evalDays.length; d++) {
    const day = evalDays[d];
    const dayMonth = extractCalendarMonth(day.dateKey);
    const dayHalfHourlyFactors = getMonthlyHalfHourlyPvFactors(
      dayMonth,
      req.baseParams.solarProfileId
    );
    let dayAcShaveKwh = 0;

    for (let idx = 0; idx < INTERVALS_PER_DAY; idx++) {
      if (!isIntervalInPeakWindow(idx, req.peakStartMinutes, req.peakEndMinutes)) continue;

      const pvFactor = dayHalfHourlyFactors[idx] ?? 0;
      const loadKw = Math.max(0, (day.loadKw[idx] ?? 0) * loadScale);
      const pvKw = Math.max(0, pvFactor * pvScale);
      const netBeforeKw = loadKw - pvKw;

      if (netBeforeKw > driverPeakBeforeKw) {
        driverPeakBeforeKw = netBeforeKw;
      }

      const shaveKw = Math.max(0, netBeforeKw - req.desiredMaxDemandKw);
      if (shaveKw > rawRequiredPowerKw) {
        rawRequiredPowerKw = shaveKw;
        driverDayLocalIdx = d;
        driverIntervalIndex = idx;
      }
      dayAcShaveKwh += shaveKw * DT_HOURS;
    }

    if (dayAcShaveKwh > maxSingleDayAcShaveKwh) {
      maxSingleDayAcShaveKwh = dayAcShaveKwh;
      driverPeakEnergyLocalIdx = d;
    }
  }

  const singleDayEnergyCapacityKwh =
    maxSingleDayAcShaveKwh > 0 ? maxSingleDayAcShaveKwh / (etaD * usableSocFraction) : 0;

  const driverDayIndex = indexOffset + driverDayLocalIdx;
  const driverPeakEnergyDayIndex = indexOffset + driverPeakEnergyLocalIdx;
  const driverDisplayDate = safeDays[driverDayIndex]?.displayDate ?? safeDays[0].displayDate;
  const driverPeakEnergyDisplayDate =
    safeDays[driverPeakEnergyDayIndex]?.displayDate ?? safeDays[0].displayDate;

  if (rawRequiredPowerKw <= 1e-3 || peakPeriodIntervalsPerDay === 0) {
    const baselineEval = evaluateAutoSizeCandidate(
      evalDays,
      {
        ...req.baseParams,
        targetCapKw: req.desiredMaxDemandKw,
        bessPowerKw: 0,
        bessCapacityKwh: 0,
        peakStartMinutes: req.peakStartMinutes,
        peakEndMinutes: req.peakEndMinutes,
        offPeakChargeToTransformer: req.offPeakChargeToTransformer,
      },
      req.desiredMaxDemandKw,
      req.timeConvention
    );

    return {
      recommendedPowerKw: 0,
      recommendedCapacityKwh: 0,
      usableCapacityKwh: 0,
      rawRequiredPowerKw: 0,
      rawRequiredUsableKwh: 0,
      singleDayEnergyCapacityKwh: 0,
      evaluatedDaysCount: evalDays.length,
      peakPeriodIntervalsPerDay,
      feasible: true,
      alreadyCompliant: true,
      issueReason: null,
      suggestOffPeakRecharge: false,
      driverDayIndex,
      driverDisplayDate,
      driverIntervalIndex,
      driverPeakBeforeKw: driverPeakBeforeKw === -Infinity ? 0 : driverPeakBeforeKw,
      driverPeakEnergyDayIndex,
      driverPeakEnergyDisplayDate,
      bessDriverDayIndex: driverPeakEnergyDayIndex,
      bessDriverDisplayDate: driverPeakEnergyDisplayDate,
      bessDriverIntervalIndex: 0,
      bessDriverMinSocPct: 0,
      bessDriverMaxSocPct: 0,
      maxPeakAfterInWindowKw: baselineEval.maxPeakAfterInWindowKw,
      totalBreachIntervalsInWindow: baselineEval.totalBreachIntervalsInWindow,
      socFloorHitsInWindow: baselineEval.socFloorHitsInWindow,
      minSocObservedPct: baselineEval.minSocObservedPct,
    };
  }

  const recommendedPowerKw = Math.max(5, Math.ceil(rawRequiredPowerKw / 5) * 5);

  const baseTestParams: SimulationParams = {
    ...req.baseParams,
    targetCapKw: req.desiredMaxDemandKw,
    bessPowerKw: recommendedPowerKw,
    peakStartMinutes: req.peakStartMinutes,
    peakEndMinutes: req.peakEndMinutes,
    offPeakChargeToTransformer: req.offPeakChargeToTransformer,
  };

  const upperBoundKwh = Math.max(
    500,
    Math.ceil((singleDayEnergyCapacityKwh * 6) / 10) * 10
  );
  const highEval = evaluateAutoSizeCandidate(
    evalDays,
    { ...baseTestParams, bessCapacityKwh: upperBoundKwh },
    req.desiredMaxDemandKw,
    req.timeConvention
  );

  if (highEval.passes) {
    let lo = Math.min(upperBoundKwh, Math.max(10, singleDayEnergyCapacityKwh * 0.5));
    let hi = upperBoundKwh;

    for (let iter = 0; iter < 36; iter++) {
      const mid = (lo + hi) / 2;
      const midEval = evaluateAutoSizeCandidate(
        evalDays,
        { ...baseTestParams, bessCapacityKwh: mid },
        req.desiredMaxDemandKw,
        req.timeConvention
      );
      if (midEval.passes) {
        hi = mid;
      } else {
        lo = mid;
      }
    }

    let recommendedCapacityKwh = Math.max(10, Math.ceil(hi / 10) * 10);
    let finalEval = evaluateAutoSizeCandidate(
      evalDays,
      { ...baseTestParams, bessCapacityKwh: recommendedCapacityKwh },
      req.desiredMaxDemandKw,
      req.timeConvention
    );

    if (!finalEval.passes) {
      recommendedCapacityKwh += 10;
      finalEval = evaluateAutoSizeCandidate(
        evalDays,
        { ...baseTestParams, bessCapacityKwh: recommendedCapacityKwh },
        req.desiredMaxDemandKw,
        req.timeConvention
      );
    }

    return {
      recommendedPowerKw,
      recommendedCapacityKwh,
      usableCapacityKwh: recommendedCapacityKwh * usableSocFraction,
      rawRequiredPowerKw,
      rawRequiredUsableKwh: singleDayEnergyCapacityKwh * usableSocFraction,
      singleDayEnergyCapacityKwh,
      evaluatedDaysCount: evalDays.length,
      peakPeriodIntervalsPerDay,
      feasible: finalEval.passes,
      alreadyCompliant: false,
      issueReason: null,
      suggestOffPeakRecharge: false,
      driverDayIndex,
      driverDisplayDate,
      driverIntervalIndex,
      driverPeakBeforeKw: driverPeakBeforeKw === -Infinity ? 0 : driverPeakBeforeKw,
      driverPeakEnergyDayIndex,
      driverPeakEnergyDisplayDate,
      bessDriverDayIndex: indexOffset + finalEval.bessDriverLocalIdx,
      bessDriverDisplayDate:
        safeDays[indexOffset + finalEval.bessDriverLocalIdx]?.displayDate ?? safeDays[0].displayDate,
      bessDriverIntervalIndex: finalEval.bessDriverIntervalIndex,
      bessDriverMinSocPct: finalEval.bessDriverMinSocPct,
      bessDriverMaxSocPct: finalEval.bessDriverMaxSocPct,
      maxPeakAfterInWindowKw: finalEval.maxPeakAfterInWindowKw,
      totalBreachIntervalsInWindow: finalEval.totalBreachIntervalsInWindow,
      socFloorHitsInWindow: finalEval.socFloorHitsInWindow,
      minSocObservedPct: finalEval.minSocObservedPct,
    };
  }

  // Multi-day feasibility failed even at upperBoundKwh: diagnose why and return single-day baseline
  const fallbackCapacityKwh = Math.max(50, Math.ceil(singleDayEnergyCapacityKwh / 10) * 10);
  const fallbackEval = evaluateAutoSizeCandidate(
    evalDays,
    { ...baseTestParams, bessCapacityKwh: fallbackCapacityKwh },
    req.desiredMaxDemandKw,
    req.timeConvention
  );

  let suggestOffPeakRecharge = false;
  if (
    !req.offPeakChargeToTransformer &&
    !isFullDayPeakWindow(req.peakStartMinutes, req.peakEndMinutes)
  ) {
    const withOffPeakRecharge = evaluateAutoSizeCandidate(
      evalDays,
      {
        ...baseTestParams,
        bessCapacityKwh: upperBoundKwh,
        offPeakChargeToTransformer: true,
      },
      req.desiredMaxDemandKw,
      req.timeConvention
    );
    if (withOffPeakRecharge.passes) {
      suggestOffPeakRecharge = true;
    }
  }

  let issueReason =
    'Insufficient recharge headroom between consecutive peak periods under current dispatch settings.';
  if (req.baseParams.initialSocPct <= safeSocMin + 0.5) {
    issueReason =
      'Initial SOC (00:00) is at SOC Floor; increase Initial SOC or allow recharge prior to peak.';
  } else if (suggestOffPeakRecharge) {
    issueReason =
      'Off-peak recharge below Desired Max Demand is insufficient across days. Enable TX Limit off-peak charging in Settings, or raise Cap / PV Peak.';
  } else if (req.baseParams.chargingStrategy === 'excess_solar') {
    issueReason =
      'Excess PV alone cannot recharge daily peak discharge across days. Switch Dispatch Mode to Cap-Aware.';
  }

  return {
    recommendedPowerKw,
    recommendedCapacityKwh: fallbackCapacityKwh,
    usableCapacityKwh: fallbackCapacityKwh * usableSocFraction,
    rawRequiredPowerKw,
    rawRequiredUsableKwh: singleDayEnergyCapacityKwh * usableSocFraction,
    singleDayEnergyCapacityKwh,
    evaluatedDaysCount: evalDays.length,
    peakPeriodIntervalsPerDay,
    feasible: false,
    alreadyCompliant: false,
    issueReason,
    suggestOffPeakRecharge,
    driverDayIndex,
    driverDisplayDate,
    driverIntervalIndex,
    driverPeakBeforeKw: driverPeakBeforeKw === -Infinity ? 0 : driverPeakBeforeKw,
    driverPeakEnergyDayIndex,
    driverPeakEnergyDisplayDate,
    bessDriverDayIndex: indexOffset + fallbackEval.bessDriverLocalIdx,
    bessDriverDisplayDate:
      safeDays[indexOffset + fallbackEval.bessDriverLocalIdx]?.displayDate ?? safeDays[0].displayDate,
    bessDriverIntervalIndex: fallbackEval.bessDriverIntervalIndex,
    bessDriverMinSocPct: fallbackEval.bessDriverMinSocPct,
    bessDriverMaxSocPct: fallbackEval.bessDriverMaxSocPct,
    maxPeakAfterInWindowKw: fallbackEval.maxPeakAfterInWindowKw,
    totalBreachIntervalsInWindow: fallbackEval.totalBreachIntervalsInWindow,
    socFloorHitsInWindow: fallbackEval.socFloorHitsInWindow,
    minSocObservedPct: fallbackEval.minSocObservedPct,
  };
}

export type PrimaryParamKey =
  | 'targetCapKw'
  | 'transformerLimitKw'
  | 'solarPeakKw'
  | 'bessCapacityKwh'
  | 'bessPowerKw';

export type SliderLocks = Record<PrimaryParamKey, boolean>;

export interface SliderRange {
  min: number;
  max: number;
}

export type SliderBoundsMap = Record<PrimaryParamKey, SliderRange>;

export const DEFAULT_SLIDER_LOCKS: SliderLocks = {
  targetCapKw: false,
  transformerLimitKw: false,
  solarPeakKw: false,
  bessCapacityKwh: false,
  bessPowerKw: false,
};

export type DynamicRecalcTrigger =
  | 'dataset_or_scope'
  | 'mode_or_secondary'
  | PrimaryParamKey
  | `unlock_${PrimaryParamKey}`;

export interface RequiredPvRequest {
  days: LoadedDayProfile[];
  baseParams: SimulationParams;
  desiredMaxDemandKw: number;
  peakStartMinutes: number;
  peakEndMinutes: number;
  scope: AutoSizeScope;
  activeDayIndex: number;
  timeConvention: TimeConvention;
}

export interface RequiredPvResult {
  rawRequiredPvKw: number;
  roundedPvKw: number;
}

/**
 * Maximum facility load (kW) across the active dataset (all days or active day),
 * scaled by loadScalePct and rounded up to the nearest multiple of 100 kW.
 */
export function computeMaxFacilityLoadCeilingKw(
  days: LoadedDayProfile[],
  scope: AutoSizeScope,
  activeDayIndex: number,
  loadScalePct: number
): number {
  const safeDays = days.length > 0 ? days : [DEFAULT_BENCHMARK_DAY];
  const safeActiveIdx = Math.max(0, Math.min(safeDays.length - 1, activeDayIndex));
  const evalDays = scope === 'active_day' ? [safeDays[safeActiveIdx]] : safeDays;
  const loadScale = Math.max(0.01, loadScalePct / 100);

  let maxLoadKw = 0;
  for (const day of evalDays) {
    for (let i = 0; i < INTERVALS_PER_DAY; i++) {
      const val = Math.max(0, (day.loadKw[i] ?? 0) * loadScale);
      if (val > maxLoadKw) maxLoadKw = val;
    }
  }

  return Math.max(100, Math.ceil(maxLoadKw / 100) * 100);
}

/**
 * Calculates P_PV,req (kW) needed to achieve desiredMaxDemandKw solely from
 * surplus PV generation (when PV > facility load) charging the BESS,
 * assuming BESS charging is sourced strictly from surplus PV (no grid charging).
 * Rounds P_PV,req to the nearest multiple of 100 kW (P_PV,round).
 */
export function calculateRequiredPvPeakKw(req: RequiredPvRequest): RequiredPvResult {
  const safeDays = req.days.length > 0 ? req.days : [DEFAULT_BENCHMARK_DAY];
  const safeActiveIdx = Math.max(0, Math.min(safeDays.length - 1, req.activeDayIndex));
  const evalDays = req.scope === 'active_day' ? [safeDays[safeActiveIdx]] : safeDays;

  const etaRt = Math.min(0.999, Math.max(0.5, req.baseParams.roundTripEfficiencyPct / 100));
  const etaC = Math.sqrt(etaRt);
  const etaD = Math.sqrt(etaRt);
  const loadScale = Math.max(0.01, req.baseParams.loadScalePct / 100);
  const targetSpecificYield = Math.max(
    0,
    req.baseParams.solarSpecificYieldKwhPerKwp ?? DEFAULT_SOLAR_SPECIFIC_YIELD_KWH_PER_KWP
  );

  if (targetSpecificYield <= 1e-6) {
    return { rawRequiredPvKw: 0, roundedPvKw: 0 };
  }

  const evalDayFactors = evalDays.map((day) =>
    getMonthlyHalfHourlyPvFactors(
      extractCalendarMonth(day.dateKey),
      req.baseParams.solarProfileId
    )
  );

  let maxLoadKw = 0;
  for (const day of evalDays) {
    for (let idx = 0; idx < INTERVALS_PER_DAY; idx++) {
      const loadKw = Math.max(0, (day.loadKw[idx] ?? 0) * loadScale);
      if (loadKw > maxLoadKw) maxLoadKw = loadKw;
    }
  }

  const checkPvFeasible = (pvPeakKw: number): boolean => {
    const pvScale = Math.max(0, pvPeakKw) * targetSpecificYield;
    for (let d = 0; d < evalDays.length; d++) {
      const day = evalDays[d];
      const dayHalfHourlyFactors = evalDayFactors[d];
      let surplusDcKwh = 0;
      let needDcKwh = 0;
      for (let idx = 0; idx < INTERVALS_PER_DAY; idx++) {
        const pvFactor = dayHalfHourlyFactors[idx] ?? 0;
        const loadKw = Math.max(0, (day.loadKw[idx] ?? 0) * loadScale);
        const pvKw = Math.max(0, pvFactor * pvScale);

        if (pvKw > loadKw + EPS) {
          surplusDcKwh += (pvKw - loadKw) * DT_HOURS * etaC;
        }
        if (isIntervalInPeakWindow(idx, req.peakStartMinutes, req.peakEndMinutes)) {
          const netBeforeKw = loadKw - pvKw;
          if (netBeforeKw > req.desiredMaxDemandKw + EPS) {
            needDcKwh += ((netBeforeKw - req.desiredMaxDemandKw) * DT_HOURS) / etaD;
          }
        }
      }
      if (surplusDcKwh + 1e-6 < needDcKwh) {
        return false;
      }
    }
    return true;
  };

  // Already compliant with 0 kW PV
  if (checkPvFeasible(0)) {
    return { rawRequiredPvKw: 0, roundedPvKw: 0 };
  }

  let lo = 0;
  let hi = Math.max(1000, maxLoadKw * 5);
  while (!checkPvFeasible(hi) && hi < 1e7) {
    hi *= 2;
  }

  for (let iter = 0; iter < 42; iter++) {
    const mid = (lo + hi) / 2;
    if (checkPvFeasible(mid)) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  const rawRequiredPvKw = hi;
  const roundedPvKw =
    rawRequiredPvKw <= 1e-3 ? 0 : Math.max(100, Math.round(rawRequiredPvKw / 100) * 100);

  return { rawRequiredPvKw, roundedPvKw };
}

export function getDefaultPvForStrategy(
  roundedPvKw: number,
  strategy: ChargingStrategy
): number {
  if (roundedPvKw <= 0) return 0;
  return strategy === 'excess_solar'
    ? roundedPvKw
    : Math.round(0.5 * roundedPvKw);
}

export interface ReconcileDynamicStateInput {
  days: LoadedDayProfile[];
  params: SimulationParams;
  locks: SliderLocks;
  previousBounds?: SliderBoundsMap;
  previousMCeilKw?: number;
  scope: AutoSizeScope;
  activeDayIndex: number;
  timeConvention: TimeConvention;
  trigger: DynamicRecalcTrigger;
}

export interface ReconcileDynamicStateResult {
  params: SimulationParams;
  bounds: SliderBoundsMap;
  mCeilKw: number;
  requiredPv: RequiredPvResult;
  autoSize: AutoSizeResult;
}

export const BLANK_SLIDER_BOUNDS: SliderBoundsMap = {
  targetCapKw: { min: 0, max: 1000 },
  transformerLimitKw: { min: 0, max: 2000 },
  solarPeakKw: { min: 0, max: 1000 },
  bessCapacityKwh: { min: 0, max: 2000 },
  bessPowerKw: { min: 0, max: 1000 },
};

function hasZeroFacilityLoad(
  days: LoadedDayProfile[],
  scope: AutoSizeScope,
  activeDayIndex: number
): boolean {
  const safeDays = days.length > 0 ? days : [DEFAULT_BENCHMARK_DAY];
  const safeActiveIdx = Math.max(0, Math.min(safeDays.length - 1, activeDayIndex));
  const evalDays = scope === 'active_day' ? [safeDays[safeActiveIdx]] : safeDays;
  for (const day of evalDays) {
    for (let i = 0; i < INTERVALS_PER_DAY; i++) {
      if ((day.loadKw[i] ?? 0) > 1e-6) return false;
    }
  }
  return true;
}

export function computeSliderBoundsForRestoredParams(input: {
  days: LoadedDayProfile[];
  params: SimulationParams;
  scope: AutoSizeScope;
  activeDayIndex: number;
  timeConvention: TimeConvention;
}): { bounds: SliderBoundsMap; mCeilKw: number } {
  const { days, params, scope, activeDayIndex, timeConvention } = input;
  const mCeilKw = computeMaxFacilityLoadCeilingKw(
    days,
    scope,
    activeDayIndex,
    params.loadScalePct
  );

  if (hasZeroFacilityLoad(days, scope, activeDayIndex)) {
    return {
      bounds: {
        targetCapKw: { ...BLANK_SLIDER_BOUNDS.targetCapKw },
        transformerLimitKw: { ...BLANK_SLIDER_BOUNDS.transformerLimitKw },
        solarPeakKw: { ...BLANK_SLIDER_BOUNDS.solarPeakKw },
        bessCapacityKwh: { ...BLANK_SLIDER_BOUNDS.bessCapacityKwh },
        bessPowerKw: { ...BLANK_SLIDER_BOUNDS.bessPowerKw },
      },
      mCeilKw,
    };
  }

  const requiredPv = calculateRequiredPvPeakKw({
    days,
    baseParams: params,
    desiredMaxDemandKw: params.targetCapKw,
    peakStartMinutes: params.peakStartMinutes,
    peakEndMinutes: params.peakEndMinutes,
    scope,
    activeDayIndex,
    timeConvention,
  });

  const autoSize = autoSizeBessSystem({
    days,
    baseParams: params,
    desiredMaxDemandKw: params.targetCapKw,
    peakStartMinutes: params.peakStartMinutes,
    peakEndMinutes: params.peakEndMinutes,
    scope,
    activeDayIndex,
    offPeakChargeToTransformer: params.offPeakChargeToTransformer,
    timeConvention,
  });

  return {
    bounds: {
      targetCapKw: { min: Math.round(0.1 * mCeilKw), max: mCeilKw },
      transformerLimitKw: { min: Math.round(0.1 * mCeilKw), max: 2 * mCeilKw },
      solarPeakKw: {
        min: 0,
        max: Math.max(Math.round(1.5 * requiredPv.roundedPvKw), Math.round(params.solarPeakKw)),
      },
      bessCapacityKwh: {
        min: 0,
        max: Math.max(Math.round(1.5 * autoSize.recommendedCapacityKwh), Math.round(params.bessCapacityKwh)),
      },
      bessPowerKw: {
        min: Math.round(0.1 * autoSize.recommendedPowerKw),
        max: Math.max(Math.round(1.5 * autoSize.recommendedPowerKw), Math.round(params.bessPowerKw)),
      },
    },
    mCeilKw,
  };
}

export function reconcileDynamicSimulationState(
  input: ReconcileDynamicStateInput
): ReconcileDynamicStateResult {
  const {
    days,
    params,
    locks,
    previousBounds,
    previousMCeilKw,
    scope,
    activeDayIndex,
    timeConvention,
    trigger,
  } = input;

  const mCeilKw = computeMaxFacilityLoadCeilingKw(
    days,
    scope,
    activeDayIndex,
    params.loadScalePct
  );

  if (hasZeroFacilityLoad(days, scope, activeDayIndex)) {
    const nextParams: SimulationParams = { ...params };
    if (trigger === 'dataset_or_scope') {
      if (!locks.targetCapKw) nextParams.targetCapKw = 0;
      if (!locks.transformerLimitKw) nextParams.transformerLimitKw = 0;
      if (!locks.solarPeakKw) nextParams.solarPeakKw = 0;
      if (!locks.bessCapacityKwh) nextParams.bessCapacityKwh = 0;
      if (!locks.bessPowerKw) nextParams.bessPowerKw = 0;
    }
    const zeroBounds: SliderBoundsMap = {
      targetCapKw: locks.targetCapKw && previousBounds ? previousBounds.targetCapKw : { ...BLANK_SLIDER_BOUNDS.targetCapKw },
      transformerLimitKw: locks.transformerLimitKw && previousBounds ? previousBounds.transformerLimitKw : { ...BLANK_SLIDER_BOUNDS.transformerLimitKw },
      solarPeakKw: locks.solarPeakKw && previousBounds ? previousBounds.solarPeakKw : { ...BLANK_SLIDER_BOUNDS.solarPeakKw },
      bessCapacityKwh: locks.bessCapacityKwh && previousBounds ? previousBounds.bessCapacityKwh : { ...BLANK_SLIDER_BOUNDS.bessCapacityKwh },
      bessPowerKw: locks.bessPowerKw && previousBounds ? previousBounds.bessPowerKw : { ...BLANK_SLIDER_BOUNDS.bessPowerKw },
    };
    const autoSize = autoSizeBessSystem({
      days,
      baseParams: nextParams,
      desiredMaxDemandKw: nextParams.targetCapKw,
      peakStartMinutes: nextParams.peakStartMinutes,
      peakEndMinutes: nextParams.peakEndMinutes,
      scope,
      activeDayIndex,
      offPeakChargeToTransformer: nextParams.offPeakChargeToTransformer,
      timeConvention,
    });
    return {
      params: nextParams,
      bounds: zeroBounds,
      mCeilKw,
      requiredPv: { rawRequiredPvKw: 0, roundedPvKw: 0 },
      autoSize,
    };
  }

  const mCeilChanged = previousMCeilKw === undefined || previousMCeilKw !== mCeilKw;

  const nextParams: SimulationParams = { ...params };
  const targetDefault = Math.round(0.8 * mCeilKw);
  const targetBounds: SliderRange = {
    min: Math.round(0.1 * mCeilKw),
    max: mCeilKw,
  };
  const txDefault = Math.round(1.5 * mCeilKw);
  const txBounds: SliderRange = {
    min: Math.round(0.1 * mCeilKw),
    max: 2 * mCeilKw,
  };

  // 1. Desired Max Demand
  const shouldSetTargetDefault =
    trigger === 'dataset_or_scope' ||
    trigger === 'unlock_targetCapKw' ||
    (trigger === 'mode_or_secondary' && mCeilChanged);
  if (!locks.targetCapKw && shouldSetTargetDefault) {
    nextParams.targetCapKw = targetDefault;
  }

  // 2. Transformer Limit
  const shouldSetTxDefault =
    trigger === 'dataset_or_scope' ||
    trigger === 'unlock_transformerLimitKw' ||
    (trigger === 'mode_or_secondary' && mCeilChanged);
  if (!locks.transformerLimitKw && shouldSetTxDefault) {
    nextParams.transformerLimitKw = txDefault;
  }

  // 3. Required PV Peak (P_PV,req -> P_PV,round) & PV Array Peak
  const requiredPv = calculateRequiredPvPeakKw({
    days,
    baseParams: nextParams,
    desiredMaxDemandKw: nextParams.targetCapKw,
    peakStartMinutes: nextParams.peakStartMinutes,
    peakEndMinutes: nextParams.peakEndMinutes,
    scope,
    activeDayIndex,
    timeConvention,
  });

  const pvBounds: SliderRange = {
    min: 0,
    max: Math.round(1.5 * requiredPv.roundedPvKw),
  };

  const shouldSetPvDefault =
    trigger === 'dataset_or_scope' ||
    trigger === 'mode_or_secondary' ||
    trigger === 'targetCapKw' ||
    trigger === 'unlock_targetCapKw' ||
    trigger === 'unlock_solarPeakKw';

  if (!locks.solarPeakKw && shouldSetPvDefault) {
    nextParams.solarPeakKw = getDefaultPvForStrategy(
      requiredPv.roundedPvKw,
      nextParams.chargingStrategy
    );
  }

  // 4 & 5. Auto-Size BESS Capacity & PCS Rating
  const autoSize = autoSizeBessSystem({
    days,
    baseParams: nextParams,
    desiredMaxDemandKw: nextParams.targetCapKw,
    peakStartMinutes: nextParams.peakStartMinutes,
    peakEndMinutes: nextParams.peakEndMinutes,
    scope,
    activeDayIndex,
    offPeakChargeToTransformer: nextParams.offPeakChargeToTransformer,
    timeConvention,
  });

  const capBounds: SliderRange = {
    min: 0,
    max: Math.round(1.5 * autoSize.recommendedCapacityKwh),
  };
  const pwrBounds: SliderRange = {
    min: Math.round(0.1 * autoSize.recommendedPowerKw),
    max: Math.round(1.5 * autoSize.recommendedPowerKw),
  };

  const isEditingCapacityOnly = trigger === 'bessCapacityKwh';
  const isEditingPowerOnly = trigger === 'bessPowerKw';

  if (
    !locks.bessCapacityKwh &&
    !isEditingCapacityOnly &&
    !isEditingPowerOnly
  ) {
    nextParams.bessCapacityKwh = autoSize.recommendedCapacityKwh;
  } else if (!locks.bessCapacityKwh && trigger === 'unlock_bessCapacityKwh') {
    nextParams.bessCapacityKwh = autoSize.recommendedCapacityKwh;
  }

  if (
    !locks.bessPowerKw &&
    !isEditingPowerOnly &&
    !isEditingCapacityOnly
  ) {
    nextParams.bessPowerKw = autoSize.recommendedPowerKw;
  } else if (!locks.bessPowerKw && trigger === 'unlock_bessPowerKw') {
    nextParams.bessPowerKw = autoSize.recommendedPowerKw;
  }

  // Preserve exact slider bounds for locked parameters so their slider thumb position never shifts
  const bounds: SliderBoundsMap = {
    targetCapKw:
      locks.targetCapKw && previousBounds
        ? previousBounds.targetCapKw
        : targetBounds,
    transformerLimitKw:
      locks.transformerLimitKw && previousBounds
        ? previousBounds.transformerLimitKw
        : txBounds,
    solarPeakKw:
      locks.solarPeakKw && previousBounds
        ? previousBounds.solarPeakKw
        : pvBounds,
    bessCapacityKwh:
      locks.bessCapacityKwh && previousBounds
        ? previousBounds.bessCapacityKwh
        : capBounds,
    bessPowerKw:
      locks.bessPowerKw && previousBounds
        ? previousBounds.bessPowerKw
        : pwrBounds,
  };

  return {
    params: nextParams,
    bounds,
    mCeilKw,
    requiredPv,
    autoSize,
  };
}

export interface DatasetSimulationSummary {
  evaluatedDaysCount: number;
  totalBreachIntervals: number;
  totalBreachHours: number;
  breachDaysCount: number;
  minSocObservedPct: number;
  maxPeakBeforeKw: number;
  maxPeakBeforeDayDisplayDate: string;
  maxPeakBeforeInterval: number;
  maxPeakAfterKw: number;
  maxPeakReductionKw: number;
  maxPeakReductionPct: number;
  worstDayIndex: number;
  worstDayDisplayDate: string;
  worstIntervalIndex: number;
  worstIntervalBeforeKw: number;
  worstIntervalAfterKw: number;
  worstIntervalReductionKw: number;
  worstIntervalReductionPct: number;
  rawMdDayIndex: number;
  rawMdDayDisplayDate: string;
  rawMdIntervalIndex: number;
  rawMdBeforeKw: number;
  rawMdAfterKw: number;
  rawMdReductionKw: number;
  rawMdReductionPct: number;
  socFloorHitsInWindow: number;
  totalBessDischargedKwh: number;
  avgDailyBessDischargedKwh: number;
  totalPvKwh: number;
  avgDailyPvKwh: number;
  totalPeakPvKwh: number;
  avgDailyPeakPvKwh: number;
  highestSolarDayIndex: number;
  highestSolarDayDisplayDate: string;
  highestSolarDailyKwh: number;
  totalLoadKwh: number;
  avgDailyLoadKwh: number;
  totalGridImportBeforeKwh: number;
  totalGridImportAfterKwh: number;
  avgDailyGridImportAfterKwh: number;
  totalPeakGridImportAfterKwh: number;
  totalOffPeakGridImportAfterKwh: number;
  avgDailyPeakGridImportAfterKwh: number;
  avgDailyOffPeakGridImportAfterKwh: number;
  highestImportDayIndex: number;
  highestImportDayDisplayDate: string;
  highestImportDailyKwh: number;
  totalExportedSolarKwh: number;
  avgDailyExportedSolarKwh: number;
  totalPeakGridExportAfterKwh: number;
  totalOffPeakGridExportAfterKwh: number;
  avgDailyPeakGridExportAfterKwh: number;
  avgDailyOffPeakGridExportAfterKwh: number;
  highestExportDayIndex: number | null;
  highestExportDayDisplayDate: string | null;
  highestExportDailyKwh: number;
  bessPeakDayIndex: number;
  bessPeakDisplayDate: string;
  bessPeakIntervalIndex: number;
  bessPeakMinSocPct: number;
  bessPeakMaxSocPct: number;
}

export function summarizeDatasetSimulation(
  dayResults: DaySimulationResult[],
  params: SimulationParams,
  scope: AutoSizeScope,
  activeDayIndex: number
): DatasetSimulationSummary {
  if (dayResults.length === 0) {
    return {
      evaluatedDaysCount: 0,
      totalBreachIntervals: 0,
      totalBreachHours: 0,
      breachDaysCount: 0,
      minSocObservedPct: params.bessCapacityKwh > 0 ? params.initialSocPct : 0,
      maxPeakBeforeKw: 0,
      maxPeakBeforeDayDisplayDate: DEFAULT_BENCHMARK_DAY.displayDate,
      maxPeakBeforeInterval: 0,
      maxPeakAfterKw: 0,
      maxPeakReductionKw: 0,
      maxPeakReductionPct: 0,
      worstDayIndex: 0,
      worstDayDisplayDate: DEFAULT_BENCHMARK_DAY.displayDate,
      worstIntervalIndex: 0,
      worstIntervalBeforeKw: 0,
      worstIntervalAfterKw: 0,
      worstIntervalReductionKw: 0,
      worstIntervalReductionPct: 0,
      rawMdDayIndex: 0,
      rawMdDayDisplayDate: DEFAULT_BENCHMARK_DAY.displayDate,
      rawMdIntervalIndex: 0,
      rawMdBeforeKw: 0,
      rawMdAfterKw: 0,
      rawMdReductionKw: 0,
      rawMdReductionPct: 0,
      socFloorHitsInWindow: 0,
      totalBessDischargedKwh: 0,
      avgDailyBessDischargedKwh: 0,
      totalPvKwh: 0,
      avgDailyPvKwh: 0,
      totalPeakPvKwh: 0,
      avgDailyPeakPvKwh: 0,
      highestSolarDayIndex: 0,
      highestSolarDayDisplayDate: DEFAULT_BENCHMARK_DAY.displayDate,
      highestSolarDailyKwh: 0,
      totalLoadKwh: 0,
      avgDailyLoadKwh: 0,
      totalGridImportBeforeKwh: 0,
      totalGridImportAfterKwh: 0,
      avgDailyGridImportAfterKwh: 0,
      totalPeakGridImportAfterKwh: 0,
      totalOffPeakGridImportAfterKwh: 0,
      avgDailyPeakGridImportAfterKwh: 0,
      avgDailyOffPeakGridImportAfterKwh: 0,
      highestImportDayIndex: 0,
      highestImportDayDisplayDate: DEFAULT_BENCHMARK_DAY.displayDate,
      highestImportDailyKwh: 0,
      totalExportedSolarKwh: 0,
      avgDailyExportedSolarKwh: 0,
      totalPeakGridExportAfterKwh: 0,
      totalOffPeakGridExportAfterKwh: 0,
      avgDailyPeakGridExportAfterKwh: 0,
      avgDailyOffPeakGridExportAfterKwh: 0,
      highestExportDayIndex: null,
      highestExportDayDisplayDate: null,
      highestExportDailyKwh: 0,
      bessPeakDayIndex: 0,
      bessPeakDisplayDate: DEFAULT_BENCHMARK_DAY.displayDate,
      bessPeakIntervalIndex: 0,
      bessPeakMinSocPct: params.bessCapacityKwh > 0 ? params.initialSocPct : 0,
      bessPeakMaxSocPct: params.bessCapacityKwh > 0 ? params.initialSocPct : 0,
    };
  }

  const safeActiveIdx = Math.max(0, Math.min(dayResults.length - 1, activeDayIndex));
  const evalIndices =
    scope === 'active_day' ? [safeActiveIdx] : dayResults.map((_, idx) => idx);

  const firstDayDate = dayResults[evalIndices[0]].displayDate;

  let totalBreachIntervals = 0;
  let breachDaysCount = 0;
  let minSocObservedPct = Infinity;
  let maxPeakBeforeKw = -Infinity;
  let maxPeakBeforeDayDisplayDate = firstDayDate;
  let maxPeakBeforeInterval = 0;
  let maxPeakAfterKw = -Infinity;
  let worstDayPeakBeforeKw = -Infinity;
  let worstDayIndex = evalIndices[0];
  let worstDayDisplayDate = firstDayDate;
  let worstIntervalIndex = 0;
  let rawMdBeforeKw = -Infinity;
  let rawMdTieNetBeforeKw = -Infinity;
  let rawMdDayIndex = evalIndices[0];
  let rawMdDayDisplayDate = firstDayDate;
  let rawMdIntervalIndex = 0;
  let socFloorHitsInWindow = 0;
  let totalBessDischargedKwh = 0;
  let totalPvKwh = 0;
  let totalPeakPvKwh = 0;
  let highestSolarDayIndex = evalIndices[0];
  let highestSolarDayDisplayDate = firstDayDate;
  let highestSolarDailyKwh = -1;
  let totalLoadKwh = 0;
  let totalGridImportBeforeKwh = 0;
  let totalGridImportAfterKwh = 0;
  let totalPeakGridImportAfterKwh = 0;
  let totalOffPeakGridImportAfterKwh = 0;
  let highestImportDayIndex = evalIndices[0];
  let highestImportDayDisplayDate = firstDayDate;
  let highestImportDailyKwh = -1;
  let totalExportedSolarKwh = 0;
  let totalPeakGridExportAfterKwh = 0;
  let totalOffPeakGridExportAfterKwh = 0;
  let highestExportDayIndex: number | null = null;
  let highestExportDayDisplayDate: string | null = null;
  let highestExportDailyKwh = 0;

  const firstSummary = dayResults[evalIndices[0]].output.summary;
  const safeSocMin = Math.min(params.socMinPct, params.socMaxPct - 1);
  let bessPeakDayIndex = evalIndices[0];
  let bessPeakDisplayDate = firstDayDate;
  let bessPeakIntervalIndex = firstSummary.minSocInterval ?? 0;
  let bessPeakMinSocPct = firstSummary.minSocPct;
  let bessPeakMaxSocPct = firstSummary.maxSocPct;
  let bessPeakScoreDischarged = -1;
  let bessPeakNearFloor = false;

  for (const idx of evalIndices) {
    const res = dayResults[idx];
    const s = res.output.summary;
    const dayBreachIntervals = s.isPeakWindowActive
      ? s.intervalsAboveCapInWindow
      : s.intervalsAboveCapAfter;

    totalBreachIntervals += dayBreachIntervals;
    if (dayBreachIntervals > 0) {
      breachDaysCount++;
    }
    if (s.minSocPct < minSocObservedPct) {
      minSocObservedPct = s.minSocPct;
    }

    const isNearFloor = params.bessCapacityKwh > 0 && s.minSocPct <= safeSocMin + 0.5;
    if (isNearFloor && !bessPeakNearFloor) {
      bessPeakNearFloor = true;
      bessPeakDayIndex = idx;
      bessPeakDisplayDate = res.displayDate;
      bessPeakIntervalIndex = s.minSocInterval ?? 0;
      bessPeakMinSocPct = s.minSocPct;
      bessPeakMaxSocPct = s.maxSocPct;
      bessPeakScoreDischarged = s.totalBessDischargedKwh;
    } else if (isNearFloor === bessPeakNearFloor) {
      const moreDischarged = s.totalBessDischargedKwh > bessPeakScoreDischarged + 0.05;
      const tieMoreSwing =
        Math.abs(s.totalBessDischargedKwh - bessPeakScoreDischarged) <= 0.05 &&
        s.maxSocPct - s.minSocPct > bessPeakMaxSocPct - bessPeakMinSocPct + 0.05;
      if (moreDischarged || tieMoreSwing) {
        bessPeakDayIndex = idx;
        bessPeakDisplayDate = res.displayDate;
        bessPeakIntervalIndex = s.minSocInterval ?? 0;
        bessPeakMinSocPct = s.minSocPct;
        bessPeakMaxSocPct = s.maxSocPct;
        bessPeakScoreDischarged = s.totalBessDischargedKwh;
      }
    }

    totalBessDischargedKwh += s.totalBessDischargedKwh;
    totalPvKwh += s.totalPvKwh;
    totalLoadKwh += s.totalLoadKwh;
    totalGridImportBeforeKwh += s.totalGridImportBeforeKwh;
    totalGridImportAfterKwh += s.totalGridImportAfterKwh;
    totalExportedSolarKwh += s.totalExportedSolarKwh;

    if (s.totalPvKwh > highestSolarDailyKwh) {
      highestSolarDailyKwh = s.totalPvKwh;
      highestSolarDayIndex = idx;
      highestSolarDayDisplayDate = res.displayDate;
    }
    if (s.totalGridImportAfterKwh > highestImportDailyKwh) {
      highestImportDailyKwh = s.totalGridImportAfterKwh;
      highestImportDayIndex = idx;
      highestImportDayDisplayDate = res.displayDate;
    }
    if (s.totalExportedSolarKwh > highestExportDailyKwh && s.totalExportedSolarKwh > 0.05) {
      highestExportDailyKwh = s.totalExportedSolarKwh;
      highestExportDayIndex = idx;
      highestExportDayDisplayDate = res.displayDate;
    }

    const peakBefore = s.isPeakWindowActive ? s.peakWindowBeforeKw : s.peakBeforeKw;
    const peakBeforeInterval = s.isPeakWindowActive
      ? s.peakWindowBeforeInterval
      : s.peakBeforeInterval;
    if (peakBefore > maxPeakBeforeKw) {
      maxPeakBeforeKw = peakBefore;
      maxPeakBeforeDayDisplayDate = res.displayDate;
      maxPeakBeforeInterval = peakBeforeInterval;
    }

    const peakAfter = s.isPeakWindowActive ? s.peakWindowAfterKw : s.peakAfterKw;
    const peakAfterInterval = s.isPeakWindowActive
      ? s.peakWindowAfterInterval
      : s.peakAfterInterval;
    if (
      peakAfter > maxPeakAfterKw + 1e-4 ||
      (Math.abs(peakAfter - maxPeakAfterKw) <= 1e-4 && peakBefore > worstDayPeakBeforeKw)
    ) {
      maxPeakAfterKw = peakAfter;
      worstDayPeakBeforeKw = peakBefore;
      worstDayIndex = idx;
      worstDayDisplayDate = res.displayDate;
      worstIntervalIndex = peakAfterInterval;
    }

    const dayRawLoadPeakKw = s.isPeakWindowActive
      ? s.rawLoadPeakWindowKw
      : s.rawLoadPeakKw;
    const dayRawLoadPeakInterval = s.isPeakWindowActive
      ? s.rawLoadPeakWindowInterval
      : s.rawLoadPeakInterval;
    const dayRawLoadRow = res.output.intervals[dayRawLoadPeakInterval];
    const dayRawLoadNetBeforeKw = dayRawLoadRow ? dayRawLoadRow.netBeforeKw : 0;
    if (
      dayRawLoadPeakKw > rawMdBeforeKw + 1e-4 ||
      (Math.abs(dayRawLoadPeakKw - rawMdBeforeKw) <= 1e-4 &&
        dayRawLoadNetBeforeKw > rawMdTieNetBeforeKw)
    ) {
      rawMdBeforeKw = dayRawLoadPeakKw;
      rawMdTieNetBeforeKw = dayRawLoadNetBeforeKw;
      rawMdDayIndex = idx;
      rawMdDayDisplayDate = res.displayDate;
      rawMdIntervalIndex = dayRawLoadPeakInterval;
    }

    for (const row of res.output.intervals) {
      const importKwh = Math.max(0, row.netAfterKw) * DT_HOURS;
      const exportKwh = Math.max(0, -row.netAfterKw) * DT_HOURS;
      const pvKwh = Math.max(0, row.pvKw) * DT_HOURS;

      if (row.inPeakPeriod) {
        totalPeakGridImportAfterKwh += importKwh;
        totalPeakGridExportAfterKwh += exportKwh;
        totalPeakPvKwh += pvKwh;
        if (row.socFloorHit) {
          socFloorHitsInWindow++;
        }
      } else {
        totalOffPeakGridImportAfterKwh += importKwh;
        totalOffPeakGridExportAfterKwh += exportKwh;
      }
    }
  }

  const daysCount = Math.max(1, evalIndices.length);
  const safeMaxPeakBeforeKw = maxPeakBeforeKw === -Infinity ? 0 : maxPeakBeforeKw;
  const safeMaxPeakAfterKw = maxPeakAfterKw === -Infinity ? 0 : maxPeakAfterKw;
  const maxPeakReductionKw = safeMaxPeakBeforeKw - safeMaxPeakAfterKw;
  const maxPeakReductionPct =
    safeMaxPeakBeforeKw > 0 ? (maxPeakReductionKw / safeMaxPeakBeforeKw) * 100 : 0;

  const worstIntervalRow = dayResults[worstDayIndex]?.output.intervals[worstIntervalIndex];
  const worstIntervalBeforeKw = worstIntervalRow
    ? worstIntervalRow.netBeforeKw
    : safeMaxPeakBeforeKw;
  const worstIntervalAfterKw = worstIntervalRow
    ? worstIntervalRow.netAfterKw
    : safeMaxPeakAfterKw;
  const worstIntervalReductionKw = worstIntervalBeforeKw - worstIntervalAfterKw;
  const worstIntervalReductionPct =
    worstIntervalBeforeKw > 0
      ? (worstIntervalReductionKw / worstIntervalBeforeKw) * 100
      : 0;

  const safeRawMdBeforeKw = rawMdBeforeKw === -Infinity ? 0 : rawMdBeforeKw;
  const rawMdAfterKw = Math.max(0, safeMaxPeakAfterKw);
  const rawMdReductionKw = safeRawMdBeforeKw - rawMdAfterKw;
  const rawMdReductionPct =
    safeRawMdBeforeKw > 0 ? (rawMdReductionKw / safeRawMdBeforeKw) * 100 : 0;

  return {
    evaluatedDaysCount: evalIndices.length,
    totalBreachIntervals,
    totalBreachHours: totalBreachIntervals * DT_HOURS,
    breachDaysCount,
    minSocObservedPct:
      minSocObservedPct === Infinity
        ? params.bessCapacityKwh > 0
          ? params.initialSocPct
          : 0
        : minSocObservedPct,
    maxPeakBeforeKw: safeMaxPeakBeforeKw,
    maxPeakBeforeDayDisplayDate,
    maxPeakBeforeInterval,
    maxPeakAfterKw: safeMaxPeakAfterKw,
    maxPeakReductionKw,
    maxPeakReductionPct,
    worstDayIndex,
    worstDayDisplayDate,
    worstIntervalIndex,
    worstIntervalBeforeKw,
    worstIntervalAfterKw,
    worstIntervalReductionKw,
    worstIntervalReductionPct,
    rawMdDayIndex,
    rawMdDayDisplayDate,
    rawMdIntervalIndex,
    rawMdBeforeKw: safeRawMdBeforeKw,
    rawMdAfterKw,
    rawMdReductionKw,
    rawMdReductionPct,
    socFloorHitsInWindow,
    totalBessDischargedKwh,
    avgDailyBessDischargedKwh: totalBessDischargedKwh / daysCount,
    totalPvKwh,
    avgDailyPvKwh: totalPvKwh / daysCount,
    totalPeakPvKwh,
    avgDailyPeakPvKwh: totalPeakPvKwh / daysCount,
    highestSolarDayIndex,
    highestSolarDayDisplayDate,
    highestSolarDailyKwh: Math.max(0, highestSolarDailyKwh),
    totalLoadKwh,
    avgDailyLoadKwh: totalLoadKwh / daysCount,
    totalGridImportBeforeKwh,
    totalGridImportAfterKwh,
    avgDailyGridImportAfterKwh: totalGridImportAfterKwh / daysCount,
    totalPeakGridImportAfterKwh,
    totalOffPeakGridImportAfterKwh,
    avgDailyPeakGridImportAfterKwh: totalPeakGridImportAfterKwh / daysCount,
    avgDailyOffPeakGridImportAfterKwh: totalOffPeakGridImportAfterKwh / daysCount,
    highestImportDayIndex,
    highestImportDayDisplayDate,
    highestImportDailyKwh: Math.max(0, highestImportDailyKwh),
    totalExportedSolarKwh,
    avgDailyExportedSolarKwh: totalExportedSolarKwh / daysCount,
    totalPeakGridExportAfterKwh,
    totalOffPeakGridExportAfterKwh,
    avgDailyPeakGridExportAfterKwh: totalPeakGridExportAfterKwh / daysCount,
    avgDailyOffPeakGridExportAfterKwh: totalOffPeakGridExportAfterKwh / daysCount,
    highestExportDayIndex,
    highestExportDayDisplayDate,
    highestExportDailyKwh,
    bessPeakDayIndex,
    bessPeakDisplayDate,
    bessPeakIntervalIndex,
    bessPeakMinSocPct,
    bessPeakMaxSocPct,
  };
}



