// Kleine Hilfsfunktionen ohne Abhängigkeiten.

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const x = [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/** Für Vergleiche und Suche: klein, ohne Akzente/Umlaut-Punkte, ß → ss. */
export function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

const lang = () => document.documentElement.lang || 'de';

export function compareText(a, b) {
  return String(a).localeCompare(String(b), lang(), { sensitivity: 'base', numeric: true });
}

export function formatBytes(n) {
  const nf = new Intl.NumberFormat(lang(), { maximumFractionDigits: 1 });
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${nf.format(n / 1024)} KB`;
  return `${nf.format(n / 1024 / 1024)} MB`;
}

export function formatDate(ts) {
  return new Intl.DateTimeFormat(lang(), { dateStyle: 'medium' }).format(ts);
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Bootsname → sicherer Dateiname. */
export function fileSafe(s) {
  return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'toern';
}
