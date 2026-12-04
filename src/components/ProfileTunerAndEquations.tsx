import {
  AutoSizeScope,
  DT_HOURS,
  IntervalResult,
  SimulationParams,
  SimulationSummary,
  formatMonthShortLabel,
  formatPeakWindowRange,
  getMonthlyHalfHourlyPvFactors,
  getSolarProfile,
} from '../simulation/bessEngine';
import {
  FinancialAnalysisResult,
  FinancialConfig,
  formatRm,
} from '../simulation/financialEngine';

interface ProfileTunerAndEquationsProps {
  params: SimulationParams;
  activeDateLabel: string;
  intervalData: IntervalResult;
  summary: SimulationSummary;
  financialConfig: FinancialConfig;
  financialAnalysis: FinancialAnalysisResult;
  autoSizeScope: AutoSizeScope;
}

export function ProfileTunerAndEquations({
  params,
  activeDateLabel,
  intervalData,
  summary,
  financialConfig,
  financialAnalysis,
  autoSizeScope,
}: ProfileTunerAndEquationsProps) {
  const capexPresetLabel =
    financialConfig.capexPreset === 'hybrid' || financialConfig.capexPreset === 'turnkey'
      ? 'BESS + PV'
      : financialConfig.capexPreset.toUpperCase();

  const capexModeLabel =
    financialConfig.capexPreset === 'custom'
      ? 'CUSTOM'
      : `${capexPresetLabel} (Auto-Scale)`;

  const savingsBasisLabel =
    financialConfig.savingsBasis === 'pv_bess' ? 'BESS + PV' : 'BESS ONLY';

  const omRateLabel =
    financialConfig.omMode === 'pct_capex'
      ? `${financialConfig.omPctOfCapex.toFixed(1)}% of CAPEX`
      : `Fixed ${formatRm(financialConfig.omFixedRmPerYear, 0)}/yr`;

  const paybackText =
    financialAnalysis.simplePaybackYears === null
      ? 'N/A (Net CF ≤ RM 0)'
      : `${financialAnalysis.simplePaybackYears.toFixed(1)} yrs${
          financialAnalysis.breakEvenYearNumber !== null
            ? ` (Break-even Yr ${financialAnalysis.breakEvenYearNumber})`
            : ` (> ${financialConfig.horizonYears}Y horizon)`
        }`;

  const roiSign = financialAnalysis.cumulativeRoiPct >= 0 ? '+' : '';
  const irrText =
    financialAnalysis.irrPct === null ? 'N/A' : `${financialAnalysis.irrPct.toFixed(1)}%`;
  const solarProfile = getSolarProfile(summary.solarProfileId);
  const activePvFactor =
    getMonthlyHalfHourlyPvFactors(summary.month, solarProfile.id)[intervalData.interval] ?? 0;
  const activeMonthLabel = formatMonthShortLabel(summary.month);

  return (
    <section
      aria-label="Core simulation model, governing equations, and financial ROI rules"
      className="w-full"
    >
      {/* Governing Equations & Dispatch Rules */}
      <div id="model-equations" className="p-5 space-y-5">
        <div className="space-y-4">
          <div>
            <h2 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb] font-bold">
              Core Simulation Model &amp; Dispatch Rules (Δt = {DT_HOURS} h)
            </h2>
            <p className="text-[13px] text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)] mt-0.5">
              Live 30-minute physical constraints evaluated at {activeDateLabel} · {intervalData.label}
            </p>
          </div>

          <div className="space-y-3 text-[12.5px] leading-relaxed">
            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                01. Net Load Balance · Solar Profile: {solarProfile.name}
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                P_net(t) = P_load(t) − P_PV(t) + P_BESS(t) · P_PV(t) = P_PV,peak · f_30(m, t) · Y_target (conserves E_ref(m, h) / Sum_ref_avg)
              </div>
              <div className="font-mono tabular-nums text-[#e04400] dark:text-[#ff4d00]">
                {intervalData.netAfterKw.toFixed(1)} = {intervalData.loadKw.toFixed(1)} −{' '}
                {intervalData.pvKw.toFixed(1)} + ({intervalData.bessKw >= 0 ? '+' : ''}
                {intervalData.bessKw.toFixed(1)}) kW · {solarProfile.name} ({activeMonthLabel} {intervalData.label} f_30=
                {activePvFactor.toFixed(4)}) · Y_target = {params.solarSpecificYieldKwhPerKwp.toFixed(2)} kWh/kWp/d
              </div>
            </div>

            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                02. 30-Min SOC Energy Accounting (Δt = 0.5 h)
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                ΔE(t) = P_BESS(t) · 0.5 h · η · (η_c = η_d = {(summary.etaC * 100).toFixed(2)}%)
              </div>
              <div className="font-mono tabular-nums text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                {summary.eMinKwh.toFixed(0)} kWh ({params.socMinPct}%) ≤ E(t) ={' '}
                {intervalData.energyEndKwh.toFixed(1)} kWh ({intervalData.socEndPct.toFixed(1)}%) ≤{' '}
                {summary.eMaxKwh.toFixed(0)} kWh ({params.socMaxPct}%)
              </div>
            </div>

            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                03. Peak Shaving Dispatch &amp; Max Demand Rule (Window: {formatPeakWindowRange(params.peakStartMinutes, params.peakEndMinutes)})
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                P_disch(t) ≤ min(P_BESS,max, P_net,0(t) − P_cap, (ΔE_avail · η_d) / 0.5 h) ∀ t ∈ T_peak · MD_base = max_(t∈T_peak) P_load(t) vs MD_post = max_(t∈T_peak) max(0, P_net(t))
              </div>
              <div className="font-mono tabular-nums text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                P_cap = {params.targetCapKw} kW · P_BESS,max = {params.bessPowerKw} kW · Losses ={' '}
                {summary.totalConversionLossesKwh.toFixed(1)} kWh/day (BESS acts on Net_0 = P_load − P_PV; KPI MD tracks raw P_load → P_net)
              </div>
            </div>

            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                04. Auto-Sizing Formulation (Multi-Day Critical Evaluation)
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                P_PCS ≥ max_(d, t∈T_peak)(P_net,0 − P_cap) · E_nom ≥ E_shave,AC / (η_d · (SOC_max − SOC_min))
              </div>
              <div className="font-mono tabular-nums text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                P_PCS = Power Conversion System · T_peak = {formatPeakWindowRange(params.peakStartMinutes, params.peakEndMinutes)} ({summary.peakWindowIntervals} int/day) · Usable DoD ={' '}
                {(params.socMaxPct - params.socMinPct).toFixed(0)}% · η_d = {(summary.etaD * 100).toFixed(2)}%
              </div>
            </div>
          </div>
        </div>

        {/* Financial Projection Formulas and CAPEX Sizing Rules */}
        <div className="pt-4 border-t border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-4">
          <div>
            <h3 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb] font-bold">
              Financial Projection Equations &amp; CAPEX Sizing Rules
            </h3>
            <p className="text-[13px] text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)] mt-0.5">
              Live TNB tariff billing, CAPEX auto-scaling, and {financialConfig.horizonYears}-year cash flow evaluation (
              {autoSizeScope === 'all_days'
                ? `All ${financialAnalysis.evaluatedDaysCount}D avg`
                : activeDateLabel}
              )
            </p>
          </div>

          <div className="space-y-3 text-[12.5px] leading-relaxed">
            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                05. CAPEX Auto-Sizing Formulation
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                CAPEX_BESS = E_nom · Rate_bess + P_PCS · Rate_pcs · CAPEX_Hybrid = CAPEX_BESS + P_PV,peak · Rate_pv
                {financialConfig.capexPreset === 'turnkey' ? ' · CAPEX_Turnkey = CAPEX_Hybrid · M_EPC' : ''}
              </div>
              <div className="font-mono tabular-nums text-[#e04400] dark:text-[#ff4d00]">
                Mode = {capexModeLabel} · Rates: RM {financialConfig.bessUnitKwhRm.toLocaleString('en-MY')}/kWh (BESS), RM{' '}
                {financialConfig.bessUnitKwRm.toLocaleString('en-MY')}/kW (PCS), RM{' '}
                {financialConfig.pvUnitKwRm.toLocaleString('en-MY')}/kWp (PV)
                {financialConfig.capexPreset === 'turnkey'
                  ? ` · M_EPC = ${financialConfig.turnkeyMultiplier.toFixed(2)}×`
                  : ''}{' '}
                · Total CAPEX = {formatRm(financialAnalysis.capexRm, 0)}
              </div>
            </div>

            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                06. TNB Bill Structure (AFA, KWTBB, SMP), Escalation &amp; PV Attenuation
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                Usage_Charge = Peak + OffPeak + AFA·kWh_imp + Cap + Net + Retail · KWTBB = Usage_Charge · r_KWTBB · Bill_total = max(0, Usage_Charge + KWTBB − kWh_exp,pk · r_pk − kWh_exp,opk · r_opk − kWh_exp · r_SMP)
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                Tariff_t = Tariff_base · (1 + r_esc)^floor((t − 1) / N_esc) · η_PV(t) = (1 − d_1) · (1 − d_2+)^(t − 1) · P_PV,t = η_PV(t) · P_PV(0)
              </div>
              <div className="font-mono tabular-nums text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                Tariff = {financialAnalysis.activeTariff.shortLabel} · MD ={' '}
                {financialAnalysis.mdBeforeKw.toFixed(1)} → {financialAnalysis.mdAfterKw.toFixed(1)} kW (−
                {financialAnalysis.mdReductionKw.toFixed(1)} kW) · AFA = RM{' '}
                {(financialConfig.afaRateRmPerKwh ?? 0).toFixed(3)}/kWh · KWTBB ={' '}
                {(financialConfig.kwtbbRatePct ?? 1.6).toFixed(1)}% · SMP = RM{' '}
                {(financialConfig.smpRateRmPerKwh ?? 0.2).toFixed(3)}/kWh · Basis ={' '}
                {savingsBasisLabel} ·{' '}
                {(financialConfig.pvAttenuationEnabled ?? true)
                  ? `d_1 = ${financialConfig.pvFirstYearAttenuationPct.toFixed(1)}% (Y1 η_PV = ${(
                      financialAnalysis.year1PvEfficiencyFactor * 100
                    ).toFixed(2)}%) · d_2+ = ${financialConfig.pvAnnualAttenuationPct.toFixed(
                      1
                    )}%/yr (Y${financialConfig.horizonYears} η_PV = ${(
                      financialAnalysis.horizonEndPvEfficiencyFactor * 100
                    ).toFixed(2)}%)`
                  : `PV Attenuation = Off (η_PV = 100.00% all years)`}{' '}
                · Yr 1 Gross = {formatRm(financialAnalysis.grossAnnualSavingsRm, 0)}/yr ·{' '}
                {financialConfig.tariffEscalationEnabled
                  ? `Esc = +${financialConfig.tariffEscalationRatePct}% every ${financialConfig.tariffEscalationIntervalYears} yrs`
                  : 'Esc = Off (Flat Tariff)'}{' '}
                · {financialConfig.horizonYears}Y Total Gross ={' '}
                {formatRm(financialAnalysis.totalHorizonGrossSavingsRm, 0)} (BESS MD reduction
                unaffected by PV degradation)
              </div>
            </div>

            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                07. Material Cost, CA / GITA Tax Rebates &amp; Net Cash Flow
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                CA_1 = CAPEX · r_CA · GITA_t = Material_Cost · r_GITA · s_t (t = 1..6) · Net_CF_t = Gross_Savings_t − O&amp;M_t + CA_Rebate_t + GITA_Rebate_t
              </div>
              <div className="font-mono tabular-nums text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                Material Cost = {formatRm(financialAnalysis.materialCostRm, 0)} (
                {financialConfig.materialCostAutoScale
                  ? `${financialConfig.materialCostPctOfCapex.toFixed(0)}% CAPEX`
                  : 'Manual'}
                ) ·{' '}
                {financialConfig.caRebateEnabled
                  ? `CA (Yr 1 ${financialConfig.caYear1Pct.toFixed(0)}%)`
                  : 'CA (Off)'}{' '}
                = {formatRm(financialAnalysis.totalCaRebateRm, 0)} ·{' '}
                {financialConfig.gitaRebateEnabled
                  ? `GITA (${(financialConfig.gitaBaseRatePct ?? 24).toFixed(1)}% · Yr 1–6 = ${financialAnalysis.gitaTotalPct.toFixed(1)}%)`
                  : 'GITA (Off)'}{' '}
                = {formatRm(financialAnalysis.totalGitaRebateRm, 0)} · O&amp;M ({omRateLabel}) ={' '}
                {formatRm(financialAnalysis.annualOmCostRm, 0)}/yr · Avg Net_CF ={' '}
                {formatRm(financialAnalysis.avgAnnualNetCashFlowRm, 0)}/yr
              </div>
            </div>

            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                08. Simple Payback Period (Cash Flow Crossover)
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                Payback (yrs) = (y* − 1) + (−Cumul_CF_(y*−1) / Net_CF_y*) at first year y* where Cumul_CF_y* ≥ 0
              </div>
              <div className="font-mono tabular-nums text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                CAPEX = {formatRm(financialAnalysis.capexRm, 0)} · CA ={' '}
                {formatRm(financialAnalysis.totalCaRebateRm, 0)} · GITA ={' '}
                {formatRm(financialAnalysis.totalGitaRebateRm, 0)} · Avg Net_CF ={' '}
                {formatRm(financialAnalysis.avgAnnualNetCashFlowRm, 0)}/yr · Payback = {paybackText}
              </div>
            </div>

            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                09. Cumulative Cash Flow &amp; Cumulative ROI
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                Cumul_CF_N = −CAPEX + Σ_(t=1..N) (Gross_Savings_t − O&amp;M_t + CA_t + GITA_t) · Cumulative_ROI (%) = (Cumul_CF_N / CAPEX) × 100%
              </div>
              <div className="font-mono tabular-nums text-[#e04400] dark:text-[#ff4d00]">
                Horizon N = {financialConfig.horizonYears} yrs · Total O&amp;M ={' '}
                {formatRm(financialAnalysis.totalHorizonOmCostRm, 0)} · Cumul_CF_{financialConfig.horizonYears} ={' '}
                {formatRm(financialAnalysis.cumulativeNetProfitRm, 0)} · Cumulative_ROI = {roiSign}
                {financialAnalysis.cumulativeRoiPct.toFixed(1)}%
              </div>
            </div>

            <div className="p-3.5 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.65)]">
                10. Internal Rate of Return (IRR)
              </div>
              <div className="font-mono text-[#111113] dark:text-[#f2efeb]">
                NPV(r) = CF_0 + Σ_(t=1..N) Net_CF_t / (1 + r)^t = 0 · CF_0 = −CAPEX · Solve for r = IRR
              </div>
              <div className="font-mono tabular-nums text-[#e04400] dark:text-[#ff4d00]">
                Horizon N = {financialConfig.horizonYears} yrs · CF_0 = −
                {formatRm(financialAnalysis.capexRm, 0)} · Cumul_CF_{financialConfig.horizonYears} ={' '}
                {formatRm(financialAnalysis.cumulativeNetProfitRm, 0)} · Basis = {savingsBasisLabel} · IRR ={' '}
                {irrText}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
