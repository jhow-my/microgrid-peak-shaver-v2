import { HelpCircle, X } from 'lucide-react';
import { useEffect } from 'react';
import {
  AutoSizeScope,
  DT_HOURS,
  IntervalResult,
  SimulationParams,
  SimulationSummary,
} from '../simulation/bessEngine';
import { FinancialAnalysisResult, FinancialConfig } from '../simulation/financialEngine';
import { ProfileTunerAndEquations } from './ProfileTunerAndEquations';

interface ModelRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  params: SimulationParams;
  activeDateLabel: string;
  intervalData: IntervalResult;
  summary: SimulationSummary;
  financialConfig: FinancialConfig;
  financialAnalysis: FinancialAnalysisResult;
  autoSizeScope: AutoSizeScope;
}

export function ModelRulesModal({
  isOpen,
  onClose,
  params,
  activeDateLabel,
  intervalData,
  summary,
  financialConfig,
  financialAnalysis,
  autoSizeScope,
}: ModelRulesModalProps) {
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-rules-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/75 p-4"
    >
      <div className="w-full max-w-[840px] bg-[#f6f5f2] dark:bg-[#111113] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.22)] shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] flex items-start justify-between gap-3 bg-black/[0.025] dark:bg-white/[0.02] shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <HelpCircle className="w-4 h-4 text-[#ff4d00] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="model-rules-modal-title"
                className="font-mono text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb] leading-snug"
              >
                MODEL RULES · GOVERNING EQUATIONS &amp; ROI FORMULAS
              </h2>
              <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)] mt-0.5">
                Physical Dispatch Constraints, Solar Yield Scaling &amp; Financial Cash Flow Rules
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Model Rules"
            className="p-1 text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.6)] hover:text-[#111113] dark:hover:text-[#f2efeb] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto tech-scroll">
          <ProfileTunerAndEquations
            params={params}
            activeDateLabel={activeDateLabel}
            intervalData={intervalData}
            summary={summary}
            financialConfig={financialConfig}
            financialAnalysis={financialAnalysis}
            autoSizeScope={autoSizeScope}
          />
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-2.5 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] bg-black/[0.025] dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
          <span className="font-mono text-[10px] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)] leading-snug tabular-nums">
            Δt = {DT_HOURS} h · Evaluated live at {activeDateLabel} · {intervalData.label}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 bg-[#ff4d00] hover:bg-[#e04400] text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] transition-colors cursor-pointer shrink-0"
          >
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
}
