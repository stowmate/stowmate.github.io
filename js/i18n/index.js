// Zentrale Texte. Neue Sprache: de.js kopieren (z. B. en.js), übersetzen
// und unten in DICTS eintragen. Fehlende Schlüssel fallen auf Deutsch zurück.
import de from './de.js';

const DICTS = { de };
const FALLBACK = 'de';
let current = FALLBACK;

export function setLanguage(lang) {
  current = DICTS[lang] ? lang : FALLBACK;
  document.documentElement.lang = current;
}

export const language = () => current;
export const languages = () => Object.keys(DICTS);

function lookup(dict, key) {
  let v = dict;
  for (const part of key.split('.')) {
    if (v == null) return undefined;
    v = v[part];
  }
  return v;
}

/**
 * Text holen. Platzhalter: t('spot.added', { name: 'Wasser' }) → „Wasser“ hinzugefügt.
 * Einträge können auch Funktionen (Mehrzahl) oder Listen/Objekte sein.
 */
export function t(key, params) {
  let v = lookup(DICTS[current], key);
  if (v === undefined) v = lookup(DICTS[FALLBACK], key);
  if (v === undefined) {
    console.warn('Fehlender Text:', key);
    return key;
  }
  if (typeof v === 'function') return v(params || {});
  if (typeof v === 'string' && params) {
    return v.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  }
  return v;
}

export const catalog = () => lookup(DICTS[current], 'catalog') || DICTS[FALLBACK].catalog;
