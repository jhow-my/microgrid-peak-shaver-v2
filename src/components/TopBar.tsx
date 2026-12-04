import { FileText, HelpCircle, LayoutTemplate } from 'lucide-react';

export type StageView = 'overview' | 'financial';

interface TopBarProps {
  activeView: StageView;
  readOnly?: boolean;
  onSelectView: (view: StageView) => void;
  onOpenTemplates: () => void;
  onPreviewReport: () => void;
  onOpenModelRules: () => void;
}

const NAV_ITEMS: { id: StageView; label: string }[] = [
  { id: 'overview', label: 'System Overview' },
  { id: 'financial', label: 'Financial Projection' },
];

export function TopBar({
  activeView,
  readOnly = false,
  onSelectView,
  onOpenTemplates,
  onPreviewReport,
  onOpenModelRules,
}: TopBarProps) {
  return (
    <header className="bg-[#f6f5f2] dark:bg-[#111113] border-b border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 shrink-0">
      {/* Zone 1: Single-element Brand Wordmark */}
      <a
        href="#overview"
        onClick={(e) => {
          e.preventDefault();
          onSelectView('overview');
        }}
        className="font-display text-base sm:text-lg font-extrabold tracking-[-0.03em] text-[#111113] dark:text-[#f2efeb] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#ff4d00]"
      >
        MICROGRID PEAK SHAVER
      </a>

      {/* Zone 2: Concise single-line navigation controls */}
      <nav
        aria-label="Primary workspace views"
        className={`${
          readOnly ? 'flex' : 'hidden md:flex'
        } items-center gap-4 sm:gap-6 font-mono text-[11px] tracking-[0.08em] uppercase`}
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b ${
                isActive
                  ? 'text-[#111113] dark:text-[#f2efeb] border-[#ff4d00]'
                  : 'text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.6)] border-transparent hover:text-[#111113] dark:hover:text-[#f2efeb]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Top-Right Actions (TEMPLATES + PREVIEW REPORT + ? in live mode, READ-ONLY + ? in deliverable mode) */}
      <div className="flex items-center gap-2.5 shrink-0">
        {readOnly ? (
          <span className="inline-flex items-center px-2.5 py-1 border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.22)] font-mono text-[10px] font-bold uppercase tracking-[0.07em] text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.68)] whitespace-nowrap shrink-0 select-none">
            READ-ONLY DELIVERABLE
          </span>
        ) : (
          <>
            <button
              type="button"
              onClick={onOpenTemplates}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-[#f2efeb] bg-[#ff4d00] hover:bg-[#e04400] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111113] dark:focus-visible:ring-[#f2efeb]"
            >
              <LayoutTemplate className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>TEMPLATES</span>
            </button>

            <button
              type="button"
              onClick={onPreviewReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-[#f2efeb] bg-[#111113] dark:bg-[#f2efeb] dark:text-[#111113] hover:bg-[#ff4d00] dark:hover:bg-[#ff4d00] dark:hover:text-[#f2efeb] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff4d00]"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>PREVIEW REPORT</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onOpenModelRules}
          aria-label="Open Model Rules"
          title="Model Rules & Governing Equations"
          className="inline-flex items-center justify-center w-[30px] self-stretch border border-[rgba(17,17,19,0.22)] dark:border-[rgba(242,239,235,0.22)] bg-white dark:bg-[#18181b] text-[#111113] dark:text-[#f2efeb] hover:border-[#ff4d00] hover:bg-[#ff4d00] hover:text-[#f2efeb] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff4d00]"
        >
          <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
