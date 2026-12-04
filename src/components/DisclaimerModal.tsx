import { Info, X } from 'lucide-react';
import { useEffect } from 'react';

interface DisclaimerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DISCLAIMER_SECTIONS = [
  {
    number: '01',
    title: 'Engineering & Calculation Tool Only (No Professional Advice)',
    body: 'This application is provided as a general preliminary calculation and reference tool for commercial/industrial microgrid peak shaving, energy storage dispatch, and tariff savings estimation. It does not constitute professional engineering or financial advice and does not replace independent engineering judgment, detailed site-specific load/electrical design, or review and verification by a qualified / licensed professional engineer.',
  },
  {
    number: '02',
    title: 'Compliance With Local Codes & Utility Standards',
    body: 'Users are solely responsible for verifying all simulation assumptions, load profiles, solar yield inputs, BESS dispatch parameters, utility tariff rates (including TNB tariff schedules), protection requirements, and resulting system sizes against applicable local electrical codes, national standards, utility interconnection requirements, equipment manufacturer data, and actual site conditions.',
  },
  {
    number: '03',
    title: 'No Warranty & Limitation of Liability',
    body: "Because Microgrid Peak Shaver is offered free of charge on an 'as-is' and 'as-available' basis, there is no warranty (express or implied) of accuracy, completeness, reliability, or fitness for a particular purpose. Neither the author/developer (J.H.WONG) nor the application providers shall be liable for any errors, omissions, financial losses, damages, or misuse arising from reliance on this tool or any of its calculations, charts, or exported reports.",
  },
];

export function DisclaimerModal({ isOpen, onClose }: DisclaimerModalProps) {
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
      aria-labelledby="disclaimer-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/75 p-4"
    >
      <div className="w-full max-w-[600px] bg-[#f6f5f2] dark:bg-[#111113] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.22)] shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] flex items-start justify-between gap-3 bg-black/[0.025] dark:bg-white/[0.02] shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <Info className="w-4 h-4 text-[#ff4d00] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="disclaimer-modal-title"
                className="font-mono text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb] leading-snug"
              >
                MICROGRID PEAK SHAVER · ENGINEERING NOTICE &amp; DISCLAIMER
              </h2>
              <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.58)] mt-0.5">
                Free Public Web Edition · Developed by J.H.WONG
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close engineering notice and disclaimer"
            className="p-1 text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.6)] hover:text-[#111113] dark:hover:text-[#f2efeb] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="px-4 py-3.5 overflow-y-auto tech-scroll space-y-3">
          {/* Introductory Notice Box */}
          <div className="p-3 bg-white dark:bg-[#0c0c0e] border border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] border-l-2 border-l-[#ff4d00] text-xs leading-relaxed text-[#111113] dark:text-[#f2efeb]">
            Microgrid Peak Shaver is provided free of charge for public use as a preliminary BESS
            peak-shaving, solar PV sizing, and financial ROI estimation aid. By using this
            application or exporting its outputs, you acknowledge and agree to the following terms:
          </div>

          {/* Numbered Sections */}
          <div className="space-y-2.5">
            {DISCLAIMER_SECTIONS.map((sec) => (
              <div
                key={sec.number}
                className="p-3 bg-white dark:bg-white/[0.02] border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] space-y-1"
              >
                <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#e04400] dark:text-[#ff4d00]">
                  {sec.number} {sec.title}
                </div>
                <p className="text-[12.5px] leading-relaxed text-[rgba(17,17,19,0.84)] dark:text-[rgba(242,239,235,0.8)]">
                  {sec.body}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-2.5 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] bg-black/[0.025] dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
          <span className="font-mono text-[10px] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)] leading-snug">
            Provided &apos;as-is&apos; for preliminary reference only · Always verify outputs
            independently.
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
