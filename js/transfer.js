// Export/Import eines ganzen Törns als eine Datei (JSON, Bilder eingebettet als Base64).
// Teilen über die Web Share API (z. B. WhatsApp), sonst Download.
import { h, icon, openModal, confirmDialog, toast, busy } from './ui.js';
import { t } from './i18n/index.js';
import * as db from './db.js';
import { uid, clamp, fileSafe, todayISO, formatBytes } from './util.js';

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
    model.levels.map(async (l) => ({ id: l.id, name: l.name, order: l.order, w: l.w, h: l.h, image: await toData(l.image) })),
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
      photo: await toData(s.photo),
    })),
  );
  const items = model.items.map((i) => ({ id: i.id, spotId: i.spotId, name: i.name, cat: i.cat, empty: !!i.empty, createdAt: i.createdAt }));
  const { id, name, createdAt, updatedAt, nextNo } = model.trip;
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    trip: { id, name, createdAt, updatedAt, nextNo },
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

/** Prüft die Datei und baut saubere Datensätze. Kind-IDs werden immer neu vergeben. */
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
  };

  const levelMap = new Map();
  const levels = [];
  for (const l of Array.isArray(data.levels) ? data.levels : []) {
    const image = dataUrlToImage(l?.image);
    if (!l || typeof l.id !== 'string' || !image || !(num(l.w) > 0) || !(num(l.h) > 0)) continue;
    const id = uid();
    levelMap.set(l.id, id);
    levels.push({ id, tripId: trip.id, name: str(l.name) || '–', order: num(l.order, levels.length), image, w: l.w, h: l.h });
  }

  const spotMap = new Map();
  const spots = [];
  for (const s of Array.isArray(data.spots) ? data.spots : []) {
    if (!s || typeof s.id !== 'string' || !levelMap.has(s.levelId)) continue;
    const id = uid();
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
    });
  }

  const items = [];
  for (const i of Array.isArray(data.items) ? data.items : []) {
    if (!i || !spotMap.has(i.spotId) || !str(i.name)) continue;
    items.push({
      id: uid(),
      tripId: trip.id,
      spotId: spotMap.get(i.spotId),
      name: str(i.name, 60),
      cat: typeof i.cat === 'string' ? i.cat.slice(0, 40) : null,
      empty: !!i.empty,
      createdAt: num(i.createdAt, Date.now()),
    });
  }

  trip.nextNo = spots.reduce((m, s) => Math.max(m, s.no + 1), trip.nextNo);
  return { trip, levels, spots, items };
}

function asCopy(rec) {
  const id = uid();
  rec.trip = { ...rec.trip, id, name: `${rec.trip.name} ${t('transfer.copySuffix')}` };
  for (const list of [rec.levels, rec.spots, rec.items]) for (const r of list) r.tripId = id;
  return rec;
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
        { id: 'overwrite', label: t('transfer.overwrite'), kind: 'danger solid' },
        { id: 'copy', label: t('transfer.asCopy') },
        { id: 'cancel', label: t('common.cancel') },
      ],
    });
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
