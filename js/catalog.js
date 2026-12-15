// Proviant-Kacheln (Inhalt steht in der Sprachdatei unter "catalog").
import { catalog, language, t } from './i18n/index.js';
import { norm } from './util.js';

let index = null;
let indexLang = null;

export const categories = () => catalog();

function buildIndex() {
  if (index && indexLang === language()) return index;
  index = new Map();
  for (const c of catalog()) {
    for (const [name, emoji] of c.items) index.set(norm(name), { name, emoji, cat: c.id });
  }
  indexLang = language();
  return index;
}

/** Bekannte Sache aus dem Katalog (für Freitext: Kategorie und Emoji). */
export const lookupItem = (name) => buildIndex().get(norm(name)) || null;

export function emojiFor(item) {
  const hit = lookupItem(item.name);
  if (hit) return hit.emoji;
  const cat = catalog().find((c) => c.id === item.cat);
  return cat ? cat.icon : '📦';
}

export function categoryOf(item) {
  const id = item.cat || lookupItem(item.name)?.cat;
  return catalog().find((c) => c.id === id) || null;
}

export const otherCategory = () => ({ id: 'other', name: t('shop.other'), icon: '📦' });

export const catalogNames = () => catalog().flatMap((c) => c.items.map(([name]) => name));

// ---- Sicherheitsausrüstung: Sachen der Kategorie „safety“ (Kachel oder von Hand markiert)

export const SAFETY = 'safety';

export const isSafety = (item) => categoryOf(item)?.id === SAFETY;

/** Kategorie, die eine Sache beim Ein- oder Ausschalten von „Sicherheit“ bekommt. */
export function safetyCat(item, on) {
  if (on) return SAFETY;
  const known = lookupItem(item.name)?.cat;
  // Katalog-Sicherheitssache bewusst abgewählt: „other“ verhindert, dass der Name sie wieder zuordnet
  return known === SAFETY ? 'other' : known || null;
}

/** Reihenfolge wie die Kacheln, eigene Sachen danach. */
export function safetyRank(item) {
  const cat = catalog().find((c) => c.id === SAFETY);
  const i = cat ? cat.items.findIndex(([name]) => norm(name) === norm(item.name)) : -1;
  return i < 0 ? 1000 : i;
}
