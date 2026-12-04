import { ChevronDown, Download, FileCode2, LayoutTemplate, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ExportDatasetFormat } from './DispatchLedgerTable';

export type ProjectTemplateId = 'blank' | 'case_study_1' | 'custom';

interface TemplatesModalProps {
  isOpen: boolean;
  activeTemplate: ProjectTemplateId;
  importError: string | null;
  onSelectTemplate: (templateId: 'blank' | 'case_study_1') => void | Promise<void>;
  onImportFile: (file: File) => void | Promise<void>;
  onExportDataset: (format: ExportDatasetFormat) => void;
  onExportDeliverableHtml: () => void | Promise<void>;
  onClose: () => void;
}

interface TemplateOption {
  id: ProjectTemplateId;
  title: string;
  subtitle: string;
  selectable: boolean;
}

const TEMPLATE_OPTIONS: TemplateOption[] = [
  {
    id: 'blank',
    title: 'Blank Project (Clean Slate)',
    subtitle: 'Empty load profile · Configure parameters or import load data to begin',
    selectable: true,
  },
  {
    id: 'case_study_1',
    title: 'Case Study 1',
    subtitle:
      '61-Day Commercial Load · 720 kW Cap · 1,150 kWp PV · 175 kW / 1,010 kWh BESS · MV ToU',
    selectable: true,
  },
  {
    id: 'custom',
    title: 'Custom',
    subtitle:
      'Automatically activates when changes are made to any template or an external file is imported.',
    selectable: false,
  },
];

export function TemplatesModal({
  isOpen,
  activeTemplate,
  importError,
  onSelectTemplate,
  onImportFile,
  onExportDataset,
  onExportDeliverableHtml,
  onClose,
}: TemplatesModalProps) {
  const [pendingTemplate, setPendingTemplate] = useState<ProjectTemplateId>(activeTemplate);
  const [isApplying, setIsApplying] = useState(false);
  const [isExportingHtml, setIsExportingHtml] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [selectedExportFormat, setSelectedExportFormat] = useState<ExportDatasetFormat>('xlsx');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPendingTemplate(activeTemplate);
      setIsApplying(false);
      setIsExportingHtml(false);
    } else {
      setExportMenuOpen(false);
    }
  }, [isOpen, activeTemplate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exportMenuOpen) {
          setExportMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, exportMenuOpen, onClose]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [exportMenuOpen]);

  if (!isOpen) return null;

  const hasPendingChange =
    pendingTemplate !== activeTemplate &&
    (pendingTemplate === 'blank' || pendingTemplate === 'case_study_1');

  const handlePrimaryAction = async () => {
    if (!hasPendingChange) {
      onClose();
      return;
    }
    setIsApplying(true);
    try {
      await onSelectTemplate(pendingTemplate);
      onClose();
    } finally {
      setIsApplying(false);
    }
  };

  const handleExportFormat = (format: ExportDatasetFormat) => {
    setSelectedExportFormat(format);
    setExportMenuOpen(false);
    onExportDataset(format);
  };

  const handleExportDeliverable = async () => {
    if (isExportingHtml) return;
    setExportMenuOpen(false);
    setIsExportingHtml(true);
    try {
      await onExportDeliverableHtml();
    } finally {
      setIsExportingHtml(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="templates-modal-title"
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
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <LayoutTemplate className="w-3.5 h-3.5 text-[#ff4d00] shrink-0" aria-hidden="true" />
              <h2
                id="templates-modal-title"
                className="font-mono text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#111113] dark:text-[#f2efeb]"
              >
                PROJECT TEMPLATES
              </h2>
            </div>
            <p className="mt-1 font-sans text-[12.5px] text-[rgba(17,17,19,0.7)] dark:text-[rgba(242,239,235,0.68)] leading-snug">
              Select a template, import an existing file (.xlsx / .csv / .json), or export your
              current project.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates"
            className="p-1 text-[rgba(17,17,19,0.6)] dark:text-[rgba(242,239,235,0.6)] hover:text-[#111113] dark:hover:text-[#f2efeb] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body: 3 Preset / State Cards in Exact Order */}
        <div className="px-4 py-4 overflow-y-auto tech-scroll space-y-2.5">
          {TEMPLATE_OPTIONS.map((tpl) => {
            const isActive = activeTemplate === tpl.id;
            const isSelected = pendingTemplate === tpl.id;

            if (!tpl.selectable) {
              return (
                <div
                  key={tpl.id}
                  aria-disabled="true"
                  className="w-full text-left p-3.5 border border-[rgba(17,17,19,0.12)] dark:border-[rgba(242,239,235,0.12)] bg-black/[0.04] dark:bg-white/[0.03] opacity-60 cursor-not-allowed select-none"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-sans text-[13.5px] font-bold text-[rgba(17,17,19,0.65)] dark:text-[rgba(242,239,235,0.62)] leading-tight">
                      {tpl.title}
                    </span>
                    {isActive && (
                      <span className="px-1.5 py-0.5 bg-[#ff4d00] text-[#f2efeb] font-mono text-[10px] font-bold uppercase tracking-[0.07em] whitespace-nowrap shrink-0">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-[rgba(17,17,19,0.58)] dark:text-[rgba(242,239,235,0.54)] leading-relaxed">
                    {tpl.subtitle}
                  </p>
                </div>
              );
            }

            const isStaged = isSelected && !isActive;

            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setPendingTemplate(tpl.id)}
                aria-pressed={isSelected}
                className={`w-full text-left p-3.5 border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff4d00] ${
                  isSelected
                    ? 'border-[#ff4d00] bg-[rgba(255,77,0,0.08)] dark:bg-[rgba(255,77,0,0.12)]'
                    : isActive
                    ? 'border-[rgba(255,77,0,0.45)] bg-white dark:bg-[#0c0c0e] hover:border-[#ff4d00] hover:bg-[rgba(255,77,0,0.04)] dark:hover:bg-[rgba(255,77,0,0.06)]'
                    : 'border-[rgba(17,17,19,0.16)] dark:border-[rgba(242,239,235,0.16)] bg-white dark:bg-[#0c0c0e] hover:border-[#111113] dark:hover:border-[rgba(242,239,235,0.42)] hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-sans text-[13.5px] font-bold text-[#111113] dark:text-[#f2efeb] leading-tight">
                    {tpl.title}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isStaged && (
                      <span className="px-1.5 py-0.5 border border-[#ff4d00] text-[#e04400] dark:text-[#ff4d00] font-mono text-[10px] font-bold uppercase tracking-[0.07em] whitespace-nowrap shrink-0">
                        SELECTED
                      </span>
                    )}
                    {isActive && (
                      <span className="px-1.5 py-0.5 bg-[#ff4d00] text-[#f2efeb] font-mono text-[10px] font-bold uppercase tracking-[0.07em] whitespace-nowrap shrink-0">
                        ACTIVE
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-[rgba(17,17,19,0.68)] dark:text-[rgba(242,239,235,0.64)] leading-relaxed">
                  {tpl.subtitle}
                </p>
              </button>
            );
          })}

          {importError && (
            <div
              role="alert"
              className="p-2.5 border border-[#ff4d00] bg-[rgba(255,77,0,0.1)] dark:bg-[rgba(255,77,0,0.14)] font-mono text-[10.5px] text-[#111113] dark:text-[#f2efeb] leading-snug"
            >
              {importError}
            </div>
          )}
        </div>

        {/* Modal Footer: Bottom-Left Import/Split-Export + Helper Note, Bottom-Right DONE / APPLY */}
        <div className="px-4 py-3 border-t border-[rgba(17,17,19,0.14)] dark:border-[rgba(242,239,235,0.14)] bg-black/[0.025] dark:bg-white/[0.02] flex flex-col sm:flex-row sm:items-end justify-between gap-3 shrink-0">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void onImportFile(file);
                    e.currentTarget.value = '';
                  }
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.12)] hover:bg-[rgba(17,17,19,0.16)] dark:hover:bg-[rgba(242,239,235,0.2)] text-[#111113] dark:text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff4d00]"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>IMPORT</span>
              </button>

              <div ref={exportMenuRef} className="relative inline-flex shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportFormat(selectedExportFormat)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.12)] hover:bg-[rgba(17,17,19,0.16)] dark:hover:bg-[rgba(242,239,235,0.2)] text-[#111113] dark:text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff4d00]"
                  title={`Export full project (.${selectedExportFormat})`}
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>EXPORT (.{selectedExportFormat.toUpperCase()})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={exportMenuOpen}
                  aria-label="Choose project export format"
                  className={`px-2 py-1.5 border-l border-[rgba(17,17,19,0.16)] dark:border-[rgba(242,239,235,0.18)] font-mono text-[10.5px] transition-colors cursor-pointer flex items-center justify-center shrink-0 ${
                    exportMenuOpen
                      ? 'bg-[#ff4d00] text-[#f2efeb]'
                      : 'bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.12)] hover:bg-[rgba(17,17,19,0.16)] dark:hover:bg-[rgba(242,239,235,0.2)] text-[#111113] dark:text-[#f2efeb]'
                  }`}
                >
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                {exportMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Project export format options"
                    className="absolute left-0 bottom-full mb-1 w-44 bg-white dark:bg-[#18181b] border border-[rgba(17,17,19,0.2)] dark:border-[rgba(242,239,235,0.22)] shadow-lg z-30 divide-y divide-[rgba(17,17,19,0.08)] dark:divide-[rgba(242,239,235,0.08)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleExportFormat('xlsx')}
                      className="w-full px-3 py-2 text-left font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#111113] dark:text-[#f2efeb] hover:bg-[#ff4d00] hover:text-[#f2efeb] transition-colors flex items-center justify-between cursor-pointer group"
                    >
                      <span>Excel Workbook</span>
                      <span className="text-[rgba(17,17,19,0.55)] dark:text-[rgba(242,239,235,0.65)] group-hover:text-[#f2efeb]">
                        .xlsx
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleExportFormat('json')}
                      className="w-full px-3 py-2 text-left font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#111113] dark:text-[#f2efeb] hover:bg-[#ff4d00] hover:text-[#f2efeb] transition-colors flex items-center justify-between cursor-pointer group"
                    >
                      <span>Project JSON</span>
                      <span className="text-[rgba(17,17,19,0.55)] dark:text-[rgba(242,239,235,0.65)] group-hover:text-[#f2efeb]">
                        .json
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleExportFormat('csv')}
                      className="w-full px-3 py-2 text-left font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#111113] dark:text-[#f2efeb] hover:bg-[#ff4d00] hover:text-[#f2efeb] transition-colors flex items-center justify-between cursor-pointer group"
                    >
                      <span>CSV Table</span>
                      <span className="text-[rgba(17,17,19,0.55)] dark:text-[rgba(242,239,235,0.65)] group-hover:text-[#f2efeb]">
                        .csv
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={isExportingHtml}
                      onClick={() => void handleExportDeliverable()}
                      className="w-full px-3 py-2 text-left font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#111113] dark:text-[#f2efeb] hover:bg-[#ff4d00] hover:text-[#f2efeb] disabled:opacity-50 transition-colors flex items-center justify-between cursor-pointer group"
                    >
                      <span>Client Deliverable</span>
                      <span className="text-[rgba(17,17,19,0.55)] dark:text-[rgba(242,239,235,0.65)] group-hover:text-[#f2efeb]">
                        .html
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={isExportingHtml}
                onClick={() => void handleExportDeliverable()}
                title="Export a self-contained, read-only offline HTML deliverable for customers"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[rgba(17,17,19,0.08)] dark:bg-[rgba(242,239,235,0.12)] hover:bg-[#ff4d00] hover:text-[#f2efeb] dark:hover:bg-[#ff4d00] disabled:opacity-60 text-[#111113] dark:text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff4d00]"
              >
                <FileCode2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isExportingHtml ? 'EXPORTING...' : 'CLIENT HTML'}</span>
              </button>
            </div>

            <p className="font-mono text-[10px] text-[rgba(17,17,19,0.62)] dark:text-[rgba(242,239,235,0.56)] leading-snug max-w-[460px]">
              Export captures full project state (.xlsx/.json/.csv) or packages a self-contained,
              read-only offline .html deliverable for customers.
            </p>
          </div>

          <button
            type="button"
            disabled={isApplying}
            onClick={() => void handlePrimaryAction()}
            className="px-4 py-1.5 bg-[#ff4d00] hover:bg-[#e04400] disabled:opacity-60 text-[#f2efeb] font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-end focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111113] dark:focus-visible:ring-[#f2efeb]"
          >
            {hasPendingChange ? 'APPLY' : 'DONE'}
          </button>
        </div>
      </div>
    </div>
  );
}
