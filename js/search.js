// Suche über Sachen und Stauplätze eines Törns.
import { norm, compareText } from './util.js';

function score(text, q) {
  const n = norm(text);
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.split(/[\s\-/]+/).some((w) => w.startsWith(q))) return 2;
  if (n.includes(q)) return 3;
  return -1;
}

/** → [{ item|null, spot, score }] – beste Treffer zuerst, leere Sachen hinten. */
export function searchTrip(model, query) {
  const q = norm(query);
  if (!q) return [];
  const out = [];
  for (const item of model.items) {
    const s = score(item.name, q);
    if (s < 0) continue;
    const spot = model.spot(item.spotId);
    if (spot) out.push({ item, spot, score: s + (item.empty ? 0.25 : 0) });
  }
  const asNumber = /^\d+$/.test(q) ? Number(q) : null;
  for (const spot of model.spots) {
    const s = spot.no === asNumber ? 0 : score(spot.name, q);
    if (s >= 0) out.push({ item: null, spot, score: s + 0.5 });
  }
  const nameOf = (r) => (r.item ? r.item.name : r.spot.name);
  return out.sort((a, b) => a.score - b.score || compareText(nameOf(a), nameOf(b)) || a.spot.no - b.spot.no);
}
