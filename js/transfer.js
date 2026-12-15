// Export/Import eines ganzen Törns als eine Datei (JSON, Bilder eingebettet als Base64).
// Teilen über die Web Share API (z. B. WhatsApp), sonst Download.
import { h, icon, openModal, confirmDialog, toast, busy } from './ui.js';
import { t } from './i18n/index.js';
import * as db from './db.js';
import { uid, clamp, norm, fileSafe, todayISO, formatBytes } from './util.js';

const FORMAT = 'stowmate';
const VERSION = 1;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];

// ------------------------------------------------------------ Export

function bufferToDataUrl(img) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(new Blob([img.data], { type: img.type }));
  });
}

const toData = (img) => (img ? bufferToDataUrl(img) : Promise.resolve(null));

export async function buildExport(model) {
  const levels = await Promise.all(
    model.levels.map(async (l) => ({ id: l.id, name: l.name, order: l.order, w: l.w, h: l.h, updatedAt: l.updatedAt || 0, image: await toData(l.image) })),
  );
  const spots = await Promise.all(
    model.spots.map(async (s) => ({
      id: s.id,
      levelId: s.levelId,
      no: s.no,
      name: s.name,
      x: s.x,
      y: s.y,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt || 0,
      photo: await toData(s.photo),
    })),
  );
  const items = model.items.map((i) => ({
    id: i.id,
    spotId: i.spotId,
    name: i.name,
    cat: i.cat,
    empty: !!i.empty,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt || 0,
  }));
  const { id, name, createdAt, updatedAt, nextNo } = model.trip;
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    trip: { id, name, createdAt, updatedAt, nextNo, deleted: model.trip.deleted || [] },
    levels,
    spots,
    items,
  });
}

/** Chrome (Android) teilt nur bestimmte Dateitypen – daher notfalls als .txt. */
function shareableFile(files) {
  if (!navigator.canShare) return null;
  return (
    files.find((f) => {
      try {
        return navigator.canShare({ files: [f] });
      } catch {
        return false;
      }
    }) || null
  );
}

function download(file) {
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name, class: 'hidden-input' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function openExport(model) {
  let json;
  try {
    json = await busy(t('transfer.preparing'), () => buildExport(model));
  } catch (e) {
    console.error(e);
    toast(t('common.error'));
    return;
  }
  const base = `StowMate-${fileSafe(model.trip.name)}-${todayISO()}.stowmate`;
  const jsonFile = new File([json], `${base}.json`, { type: 'application/json' });
  const txtFile = new File([json], `${base}.txt`, { type: 'text/plain' });
  const shareFile = shareableFile([jsonFile, txtFile]);

  // Zweiter Klick für Teilen/Download: Die Datei vorzubereiten dauert, und Browser
  // erlauben navigator.share() nur direkt nach einer Nutzeraktion.
  const buttons = [];
  if (shareFile) {
    buttons.push(
      h(
        'button',
        {
          type: 'button',
          class: 'btn primary block',
          onclick: async () => {
            try {
              await navigator.share({ files: [shareFile], title: `StowMate – ${model.trip.name}` });
            } catch (e) {
              if (e.name !== 'AbortError') {
                console.error(e);
                toast(t('transfer.shareFailed'));
              }
            }
          },
        },
        icon('share'),
        t('transfer.share'),
      ),
    );
  }
  buttons.push(
    h('button', { type: 'button', class: `btn block ${shareFile ? '' : 'primary'}`, onclick: () => download(jsonFile) }, icon('download'), t('transfer.download')),
  );

  openModal({
    title: t('transfer.title'),
    className: 'dialog',
    content: [
      h('p', { class: 'dialog-msg' }, t('transfer.ready', { size: formatBytes(jsonFile.size) })),
      h('p', { class: 'muted small' }, t('transfer.hint')),
      h('div', { class: 'dialog-actions' }, buttons),
    ],
  });
}

// ------------------------------------------------------------ Import

class ImportError extends Error {}

function dataUrlToImage(s) {
  if (typeof s !== 'string') return null;
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(s);
  if (!m || !IMAGE_TYPES.includes(m[1])) return null;
  const bin = atob(m[2].replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { type: m[1], data: bytes.buffer };
}

const str = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Liste gelöschter Einträge: [{ k: 'l'|'s'|'i', id, n: Name, c: angelegt, at: gelöscht }] */
export function parseDeleted(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((d) => d && ['l', 's', 'i'].includes(d.k) && typeof d.id === 'string')
    .slice(-300)
    .map((d) => ({ k: d.k, id: d.id.slice(0, 64), n: str(d.n), c: num(d.c, 0), at: num(d.at, 0) }));
}

/** IDs aus der Datei bleiben erhalten, damit sich derselbe Törn später zusammenführen lässt. */
const keepId = (v) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : uid());

/** Prüft die Datei und baut saubere Datensätze. */
function parse(data) {
  if (!data || data.format !== FORMAT || typeof data.version !== 'number') throw new ImportError(t('transfer.invalid'));
  if (data.version > VERSION) throw new ImportError(t('transfer.newer'));
  const tr = data.trip;
  if (!tr || typeof tr.id !== 'string' || !tr.id) throw new ImportError(t('transfer.invalid'));

  const trip = {
    id: tr.id.slice(0, 64),
    name: str(tr.name) || 'StowMate',
    createdAt: num(tr.createdAt, Date.now()),
    updatedAt: Date.now(),
    nextNo: Math.max(1, Math.floor(num(tr.nextNo, 1))),
    deleted: parseDeleted(tr.deleted),
  };

  const levelMap = new Map();
  const levels = [];
  for (const l of Array.isArray(data.levels) ? data.levels : []) {
    const image = dataUrlToImage(l?.image);
    if (!l || typeof l.id !== 'string' || !image || !(num(l.w) > 0) || !(num(l.h) > 0)) continue;
    const id = keepId(l.id);
    levelMap.set(l.id, id);
    levels.push({
      id,
      tripId: trip.id,
      name: str(l.name) || '–',
      order: num(l.order, levels.length),
      image,
      w: l.w,
      h: l.h,
      updatedAt: num(l.updatedAt, 0),
    });
  }

  const spotMap = new Map();
  const spots = [];
  for (const s of Array.isArray(data.spots) ? data.spots : []) {
    if (!s || typeof s.id !== 'string' || !levelMap.has(s.levelId)) continue;
    const id = keepId(s.id);
    spotMap.set(s.id, id);
    spots.push({
      id,
      tripId: trip.id,
      levelId: levelMap.get(s.levelId),
      no: Math.max(1, Math.floor(num(s.no, spots.length + 1))),
      name: str(s.name) || '–',
      x: clamp(num(s.x, 0.5), 0, 1),
      y: clamp(num(s.y, 0.5), 0, 1),
      photo: dataUrlToImage(s.photo),
      createdAt: num(s.createdAt, Date.now()),
      updatedAt: num(s.updatedAt, 0),
    });
  }

  const items = [];
  for (const i of Array.isArray(data.items) ? data.items : []) {
    if (!i || !spotMap.has(i.spotId) || !str(i.name)) continue;
    items.push({
      id: keepId(i.id),
      tripId: trip.id,
      spotId: spotMap.get(i.spotId),
      name: str(i.name, 60),
      cat: typeof i.cat === 'string' ? i.cat.slice(0, 40) : null,
      empty: !!i.empty,
      createdAt: num(i.createdAt, Date.now()),
      updatedAt: num(i.updatedAt, 0),
    });
  }

  trip.nextNo = spots.reduce((m, s) => Math.max(m, s.no + 1), trip.nextNo);
  return { trip, levels, spots, items };
}

/** Als Kopie bekommen alle Datensätze neue IDs, damit sie das Original nicht berühren. */
function asCopy(rec) {
  const id = uid();
  rec.trip = { ...rec.trip, id, name: `${rec.trip.name} ${t('transfer.copySuffix')}`, deleted: [] };
  const newIds = new Map();
  const fresh = (old) => {
    if (!newIds.has(old)) newIds.set(old, uid());
    return newIds.get(old);
  };
  for (const l of rec.levels) Object.assign(l, { id: fresh(l.id), tripId: id });
  for (const s of rec.spots) Object.assign(s, { id: fresh(s.id), tripId: id, levelId: fresh(s.levelId) });
  for (const i of rec.items) Object.assign(i, { id: fresh(i.id), tripId: id, spotId: fresh(i.spotId) });
  return rec;
}

// ------------------------------------------------------------ Zusammenführen

const changedAt = (r) => r.updatedAt || 0;

/**
 * Führt einen Törn von einem anderen Handy in den vorhandenen ein:
 * - Neues kommt dazu (außer es wurde hier gelöscht und dort seitdem nicht mehr geändert).
 * - Gibt es einen Eintrag auf beiden Handys, gewinnt die zuletzt geänderte Fassung.
 * - Was dort gelöscht wurde, wird nur vorgemerkt (pending) – löschen erst nach Rückfrage.
 * Erkannt wird ein Eintrag an seiner ID; zur Sicherheit auch an Name/Ort bzw. Anlegezeit
 * (ältere Importe und QR-Codes haben andere IDs).
 * options.addLevels: neue Pläne anlegen (QR: nein, es fehlt das Bild)
 * options.photos: die Daten enthalten Fotos und Planbilder (QR: nein)
 */
export async function mergeInto(tripId, rec, { addLevels = true, photos: withPhotos = true } = {}) {
  const [levels, spots, items] = await Promise.all(['levels', 'spots', 'items'].map((s) => db.getAllByTrip(s, tripId)));
  const trip = await db.get('trips', tripId);
  const key = (...parts) => parts.join('\u0000');
  const added = { levels: [], spots: [], items: [] };
  const changed = new Map(); // id → geänderter Datensatz
  let skipped = 0;

  // Hier Gelöschtes nicht wieder auferstehen lassen – außer es wurde dort danach noch geändert
  let deleted = (trip.deleted || []).slice();
  const tombById = new Map(deleted.map((d) => [d.id, d]));
  const tombItemByCreated = new Map(deleted.filter((d) => d.k === 'i' && d.c).map((d) => [d.c, d]));
  const deletedHere = (k, r) => {
    let d = tombById.get(r.id);
    if (!d && k === 'i') {
      const c = tombItemByCreated.get(r.createdAt);
      if (c && c.n === r.name) d = c; // QR-Sachen haben neue IDs
    }
    if (!d || d.k !== k) return false;
    if (changedAt(r) <= d.at) return true;
    deleted = deleted.filter((x) => x !== d); // dort später geändert → wieder da
    return false;
  };
  const touch = (own, patch) => {
    const r = changed.get(own.id) || own;
    changed.set(own.id, Object.assign(r, patch));
  };

  // Pläne: gleiche ID oder gleicher Name
  const levelById = new Map(levels.map((l) => [l.id, l]));
  const levelIds = new Map(levels.map((l) => [l.id, l.id]));
  const levelByName = new Map(levels.map((l) => [norm(l.name), l.id]));
  let order = levels.reduce((m, l) => Math.max(m, l.order), -1);
  for (const l of rec.levels) {
    const match = levelIds.get(l.id) || levelByName.get(norm(l.name));
    if (match) {
      levelIds.set(l.id, match);
      const own = levelById.get(match);
      if (changedAt(l) > changedAt(own)) {
        const patch = { name: l.name, updatedAt: l.updatedAt };
        if (withPhotos && l.image) Object.assign(patch, { image: l.image, w: l.w, h: l.h });
        touch(own, patch);
      }
      continue;
    }
    if (!addLevels || deletedHere('l', l)) continue; // ohne Bild (QR-Code) kann kein Plan entstehen
    const level = { ...l, tripId, order: ++order };
    levelIds.set(l.id, level.id);
    added.levels.push(level);
  }

  // Stauplätze: gleiche ID oder gleicher Plan + Nummer + Name. Neue Plätze bekommen
  // eine freie Nummer, falls ihre schon vergeben ist.
  const spotById = new Map(spots.map((s) => [s.id, s]));
  const spotIds = new Map(spots.map((s) => [s.id, s.id]));
  const spotByKey = new Map(spots.map((s) => [key(s.levelId, s.no, norm(s.name)), s.id]));
  const usedNo = new Set(spots.map((s) => s.no));
  const goneSpots = new Set();
  let nextNo = Math.max(trip?.nextNo || 1, ...spots.map((s) => s.no + 1));
  for (const s of rec.spots) {
    const levelId = levelIds.get(s.levelId);
    if (!levelId) {
      skipped++;
      continue;
    }
    const match = spotIds.get(s.id) || spotByKey.get(key(levelId, s.no, norm(s.name)));
    if (match) {
      spotIds.set(s.id, match);
      const own = spotById.get(match);
      if (changedAt(s) > changedAt(own)) {
        const patch = { name: s.name, x: s.x, y: s.y, levelId, updatedAt: s.updatedAt };
        if (withPhotos) patch.photo = s.photo;
        touch(own, patch);
      } else if (withPhotos && !own.photo && s.photo) {
        touch(own, { photo: s.photo }); // Foto kam dort dazu
      }
      continue;
    }
    if (deletedHere('s', s)) {
      goneSpots.add(s.id);
      continue;
    }
    const no = usedNo.has(s.no) ? nextNo : s.no;
    usedNo.add(no);
    nextNo = Math.max(nextNo, no + 1);
    const spot = { ...s, tripId, levelId, no };
    spotIds.set(s.id, spot.id);
    added.spots.push(spot);
  }

  // Sachen: gleiche ID, sonst gleiche Anlegezeit (eindeutig), sonst Platz + Name + Zeit
  const itemById = new Map(items.map((i) => [i.id, i]));
  // Anlegezeit nur nutzen, wenn sie auf beiden Seiten eindeutig ist (Beispieldaten entstehen in derselben ms)
  const byCreated = new Map();
  for (const i of items) byCreated.set(i.createdAt, byCreated.has(i.createdAt) ? null : i);
  const incomingCreated = new Map();
  for (const i of rec.items) incomingCreated.set(i.createdAt, (incomingCreated.get(i.createdAt) || 0) + 1);
  const itemByKey = new Map(items.map((i) => [key(i.spotId, norm(i.name), i.createdAt), i]));
  for (const i of rec.items) {
    if (goneSpots.has(i.spotId)) continue;
    const spotId = spotIds.get(i.spotId);
    if (!spotId) {
      skipped++;
      continue;
    }
    const own =
      itemById.get(i.id) ||
      (incomingCreated.get(i.createdAt) === 1 ? byCreated.get(i.createdAt) : null) ||
      itemByKey.get(key(spotId, norm(i.name), i.createdAt));
    if (own) {
      if (changedAt(i) > changedAt(own)) {
        touch(own, { name: i.name, cat: i.cat, empty: i.empty, spotId, updatedAt: i.updatedAt });
      }
      continue;
    }
    if (deletedHere('i', i)) continue;
    const item = { ...i, tripId, spotId };
    itemById.set(item.id, item);
    itemByKey.set(key(spotId, norm(item.name), item.createdAt), item);
    added.items.push(item);
  }

  // Dort gelöscht → zur Rückfrage vormerken (nur, wenn hier seitdem nicht mehr geändert)
  const pending = [];
  const seen = new Set();
  for (const d of rec.deleted || rec.trip?.deleted || []) {
    let own = null;
    if (d.k === 'l') own = levelById.get(d.id);
    else if (d.k === 's') own = spotById.get(d.id);
    else own = itemById.get(d.id) || (d.c ? byCreated.get(d.c) : null);
    if (!own || seen.has(own.id) || changedAt(own) > d.at) continue;
    if (added.items.includes(own)) continue;
    seen.add(own.id);
    pending.push({ k: d.k, id: own.id, name: own.name, spotId: own.spotId, levelId: own.levelId, tomb: { ...d, id: own.id } });
  }

  const upd = { levels: [], spots: [], items: [] };
  for (const r of changed.values()) {
    if (levelById.has(r.id)) upd.levels.push(r);
    else if (spotById.has(r.id)) upd.spots.push(r);
    else upd.items.push(r);
  }
  const count = added.levels.length + added.spots.length + added.items.length + changed.size;
  if (count || deleted.length !== (trip.deleted || []).length) {
    const tripRec = { ...trip, nextNo, deleted, updatedAt: Date.now() };
    await db.write({
      put: {
        trips: [tripRec],
        levels: [...added.levels, ...upd.levels],
        spots: [...added.spots, ...upd.spots],
        items: [...added.items, ...upd.items],
      },
    });
  }
  return { levels: added.levels.length, spots: added.spots.length, items: added.items.length, changed: changed.size, skipped, pending };
}

/** Vorgemerkte Löschungen ausführen (mit allem, was daran hängt) und selbst merken. */
export async function applyDeletes(tripId, pending) {
  const [spots, items] = await Promise.all(['spots', 'items'].map((s) => db.getAllByTrip(s, tripId)));
  const trip = await db.get('trips', tripId);
  const del = { levels: new Set(), spots: new Set(), items: new Set() };
  for (const p of pending) {
    if (p.k === 'l') del.levels.add(p.id);
    if (p.k === 's') del.spots.add(p.id);
    if (p.k === 'i') del.items.add(p.id);
  }
  for (const s of spots) if (del.levels.has(s.levelId)) del.spots.add(s.id);
  for (const i of items) if (del.spots.has(i.spotId)) del.items.add(i.id);
  const ids = new Set(pending.map((p) => p.id));
  const deleted = [...(trip.deleted || []).filter((d) => !ids.has(d.id)), ...pending.map((p) => p.tomb)].slice(-300);
  await db.write({
    put: { trips: [{ ...trip, deleted, updatedAt: Date.now() }] },
    del: { levels: [...del.levels], spots: [...del.spots], items: [...del.items] },
  });
  return pending.length;
}

/** Rückfrage mit der Liste der dort gelöschten Einträge. → true = hier auch löschen */
async function confirmDeletes(tripId, pending) {
  const [spots, items] = await Promise.all(['spots', 'items'].map((s) => db.getAllByTrip(s, tripId)));
  const spotById = new Map(spots.map((s) => [s.id, s]));
  const lines = pending.slice(0, 12).map((p) => {
    if (p.k === 'i') {
      const s = spotById.get(p.spotId);
      return `• ${p.name}${s ? ` (${t('transfer.delAt', { no: s.no, spot: s.name })})` : ''}`;
    }
    if (p.k === 's') {
      const s = spotById.get(p.id);
      const n = items.filter((i) => i.spotId === p.id).length;
      return `• ${t('transfer.delSpot', { no: s?.no ?? '', spot: p.name })}${n ? ` ${t('transfer.delWithItems', { n })}` : ''}`;
    }
    return `• ${t('transfer.delLevel', { name: p.name })}`;
  });
  if (pending.length > 12) lines.push(t('transfer.delMore', { n: pending.length - 12 }));
  const choice = await confirmDialog({
    title: t('transfer.delTitle', { n: pending.length }),
    message: `${t('transfer.delText')}\n${lines.join('\n')}`,
    buttons: [
      { id: 'delete', label: t('transfer.delYes'), kind: 'danger solid' },
      { id: 'keep', label: t('transfer.delNo') },
    ],
  });
  return choice === 'delete';
}

/** Zusammenführen mit Warte-Hinweis und Rückfrage zu Löschungen. → Zahlen oder null bei Fehler */
export async function mergeWithDialog(tripId, rec, options) {
  let n;
  try {
    n = await busy(t('transfer.merging'), () => mergeInto(tripId, rec, options));
    n.deleted = n.pending.length && (await confirmDeletes(tripId, n.pending)) ? await applyDeletes(tripId, n.pending) : 0;
  } catch (e) {
    console.error(e);
    toast(t('common.error'));
    return null;
  }
  return n;
}

/** Kurze Meldung, was das Zusammenführen bewirkt hat. */
export function mergeMessage(n) {
  const fresh = [
    [n.items, 'transfer.kindItems'],
    [n.spots, 'transfer.kindSpots'],
    [n.levels, 'transfer.kindLevels'],
  ].filter(([v]) => v > 0);
  const parts = [];
  if (fresh.length) parts.push(`${t('transfer.newLabel')}: ${fresh.map(([v, k]) => `${t(k)} ${v}`).join(', ')}`);
  if (n.changed) parts.push(`${t('transfer.changedLabel')}: ${n.changed}`);
  if (n.deleted) parts.push(`${t('transfer.deletedLabel')}: ${n.deleted}`);
  return parts.length ? `${t('transfer.mergedPrefix')} ${parts.join('. ')}.` : t('transfer.mergedNothing');
}

/** Liest eine Datei ein; fragt vor dem Überschreiben. → ID des Törns oder null */
export async function importFile(file) {
  let rec;
  try {
    const data = JSON.parse(await file.text());
    rec = parse(data);
  } catch (e) {
    console.error(e);
    toast(e instanceof ImportError ? e.message : t('transfer.invalid'), { duration: 4000 });
    return null;
  }

  let replaceId = null;
  const existing = await db.get('trips', rec.trip.id);
  if (existing) {
    const choice = await confirmDialog({
      title: t('transfer.existsTitle'),
      message: t('transfer.existsText', { name: existing.name }),
      buttons: [
        { id: 'merge', label: t('transfer.merge'), kind: 'primary' },
        { id: 'overwrite', label: t('transfer.overwrite'), kind: 'danger' },
        { id: 'copy', label: t('transfer.asCopy') },
        { id: 'cancel', label: t('common.cancel') },
      ],
    });
    if (choice === 'merge') {
      const n = await mergeWithDialog(existing.id, rec);
      if (!n) return null;
      toast(mergeMessage(n), { duration: 6000 });
      return existing.id;
    }
    if (choice === 'overwrite') replaceId = existing.id;
    else if (choice === 'copy') rec = asCopy(rec);
    else return null;
  }

  try {
    await busy(t('transfer.importing'), () => db.saveWholeTrip(rec, replaceId));
  } catch (e) {
    console.error(e);
    toast(t('common.error'));
    return null;
  }
  toast(t('transfer.imported', { name: rec.trip.name }));
  return rec.trip.id;
}
