import type {
  AutoSizeScope,
  LoadedDayProfile,
  MeterDatasetMetadata,
  SimulationParams,
  SliderBoundsMap,
  SliderLocks,
} from './bessEngine';
import type { FinancialConfig } from './financialEngine';

export const DELIVERABLE_DATA_ELEMENT_ID = 'microgrid-deliverable-data';
export const DELIVERABLE_JSON_PLACEHOLDER = '__MICROGRID_DELIVERABLE_JSON__';

export interface DeliverableSnapshot {
  version: 1;
  exportedAt: string;
  theme: 'dark' | 'light';
  days: LoadedDayProfile[];
  metadata: MeterDatasetMetadata;
  params: SimulationParams;
  sliderBounds: SliderBoundsMap;
  mCeilKw: number;
  sliderLocks: SliderLocks;
  autoSizeScope: AutoSizeScope;
  financialConfig: FinancialConfig;
  selectedDayIndex: number;
  selectedInterval: number;
  selectedCashFlowYear: number;
}

export function readEmbeddedDeliverableSnapshot(): DeliverableSnapshot | null {
  if (typeof document === 'undefined') return null;
  const el = document.getElementById(DELIVERABLE_DATA_ELEMENT_ID);
  if (!el) return null;
  const raw = el.textContent?.trim();
  if (!raw || raw === DELIVERABLE_JSON_PLACEHOLDER) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DeliverableSnapshot>;
    if (!parsed || !Array.isArray(parsed.days) || !parsed.params || !parsed.financialConfig) {
      return null;
    }
    return parsed as DeliverableSnapshot;
  } catch {
    return null;
  }
}

function escapeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildDeliverableHtmlDocument(
  shellTemplateHtml: string,
  snapshot: DeliverableSnapshot
): string {
  const dataTagPlaceholder = `<script id="${DELIVERABLE_DATA_ELEMENT_ID}" type="application/json">${DELIVERABLE_JSON_PLACEHOLDER}</script>`;
  if (!shellTemplateHtml.includes(dataTagPlaceholder)) {
    throw new Error('Deliverable HTML template shell is missing the data placeholder.');
  }

  const safeJson = escapeJsonForHtmlScript(snapshot);
  const titleLabel =
    snapshot.metadata.fileName && snapshot.metadata.fileName.trim()
      ? `Microgrid Peak Shaver — ${snapshot.metadata.fileName.trim()}`
      : 'Microgrid Peak Shaver — Client Deliverable';

  let html = shellTemplateHtml.replace(
    dataTagPlaceholder,
    () => `<script id="${DELIVERABLE_DATA_ELEMENT_ID}" type="application/json">${safeJson}</script>`
  );
  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    () => `<title>${escapeHtmlText(titleLabel)}</title>`
  );

  if (snapshot.theme === 'dark') {
    html = html.replace(
      /<html([^>]*)>/i,
      (_match, attrs: string) =>
        attrs.includes('class=')
          ? `<html${attrs}>`
          : `<html${attrs} class="dark" style="color-scheme: dark;">`
    );
  }

  return html;
}

export async function exportDeliverableHtmlFile(snapshot: DeliverableSnapshot): Promise<void> {
  const shellUrl = `${import.meta.env.BASE_URL}deliverable-shell.html`;
  const res = await fetch(shellUrl, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Unable to load deliverable template (${res.status}).`);
  }
  const shellHtml = await res.text();
  const finalHtml = buildDeliverableHtmlDocument(shellHtml, snapshot);

  const blob = new Blob([finalHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const baseName = (snapshot.metadata.fileName || 'microgrid-project')
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();

  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName || 'microgrid'}-deliverable-${dateStamp}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
