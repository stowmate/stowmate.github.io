// Einträge ohne Netz per QR-Code übertragen: Ein Handy zeigt die Codes nacheinander,
// das andere liest sie mit der Kamera und führt sie mit dem vorhandenen Törn zusammen.
// Übertragen werden Pläne (nur Name), Stauplätze und Sachen – keine Bilder.
//
// Ein Code: "SM" + Z|P (gepackt/ungepackt) + Sitzung (4) + Nr. (2) + Anzahl (2) + Daten (Base45)
import { h, openModal, toast, busy } from './ui.js';
import { t } from './i18n/index.js';
import * as db from './db.js';
import { encodeQR, drawQR, scanImage } from './qr.js';
import { mergeWithDialog, mergeMessage, parseDeleted } from './transfer.js';
import { uid, clamp } from './util.js';
import { navigate, refresh } from './router.js';

const CHUNK = 294; // Base45-Zeichen je Code (Vielfaches von 3) → Version 10, gut lesbar
const SHOW_MS = 1400;
const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

// ------------------------------------------------------------ Base45 (RFC 9285)

function toBase45(bytes) {
  let out = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    let n = bytes[i] * 256 + bytes[i + 1];
    out += B45[n % 45];
    n = Math.floor(n / 45);
    out += B45[n % 45] + B45[Math.floor(n / 45)];
  }
  if (bytes.length % 2) {
    const n = bytes[bytes.length - 1];
    out += B45[n % 45] + B45[Math.floor(n / 45)];
  }
  return out;
}

function fromBase45(str) {
  const out = [];
  for (let i = 0; i < str.length; i += 3) {
    const c = [...str.slice(i, i + 3)].map((ch) => B45.indexOf(ch));
    if (c.includes(-1)) throw new Error('base45');
    if (c.length === 3) {
      const n = c[0] + c[1] * 45 + c[2] * 2025;
      if (n > 0xffff) throw new Error('base45');
      out.push(n >> 8, n & 0xff);
    } else {
      const n = c[0] + c[1] * 45;
      if (n > 0xff) throw new Error('base45');
      out.push(n);
    }
  }
  return new Uint8Array(out);
}

// ------------------------------------------------------------ Packen

async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

const canPack = () => typeof CompressionStream === 'function';

/** Törn ohne Bilder, so knapp wie möglich. */
function compact(model) {
  const levelIdx = new Map(model.levels.map((l, i) => [l.id, i]));
  const spots = model.spots.filter((s) => levelIdx.has(s.levelId));
  const spotIdx = new Map(spots.map((s, i) => [s.id, i]));
  return {
    v: 1,
    t: model.trip.id,
    n: model.trip.name,
    l: model.levels.map((l) => [l.id, l.name, l.updatedAt || 0]),
    s: spots.map((s) => [
      levelIdx.get(s.levelId),
      s.id,
      s.no,
      s.name,
      Math.round(s.x * 1000),
      Math.round(s.y * 1000),
      s.createdAt,
      s.updatedAt || 0,
    ]),
    i: model.items
      .filter((i) => spotIdx.has(i.spotId))
      .map((i) => [spotIdx.get(i.spotId), i.name, i.cat || 0, i.empty ? 1 : 0, i.createdAt, i.updatedAt || 0]),
    d: (model.trip.deleted || []).map((d) => [d.k, d.id, d.n, d.c, d.at]),
  };
}

export async function buildCodes(model) {
  const json = new TextEncoder().encode(JSON.stringify(compact(model)));
  const packed = canPack();
  const bytes = packed ? await pipe(json, new CompressionStream('deflate-raw')) : json;
  const body = toBase45(bytes);
  const total = Math.max(1, Math.ceil(body.length / CHUNK));
  if (total > 1295) throw new Error('zu groß');
  const session = Math.floor(Math.random() * 36 ** 4).toString(36).toUpperCase().padStart(4, '0');
  const num = (n) => n.toString(36).toUpperCase().padStart(2, '0');
  const codes = [];
  for (let k = 0; k < total; k++) {
    codes.push(`SM${packed ? 'Z' : 'P'}${session}${num(k)}${num(total)}${body.slice(k * CHUNK, (k + 1) * CHUNK)}`);
  }
  return codes;
}

const CODE_RE = /^SM([ZP])([0-9A-Z]{4})([0-9A-Z]{2})([0-9A-Z]{2})([0-9A-Z $%*+\-./:]*)$/;

export function parseCode(text) {
  const m = CODE_RE.exec(text || '');
  if (!m) return null;
  const index = parseInt(m[3], 36);
  const total = parseInt(m[4], 36);
  if (!(total >= 1) || index >= total) return null;
  return { packed: m[1] === 'Z', session: m[2], index, total, data: m[5] };
}

/** Alle Teile → Datensätze im Format von transfer.parse (für mergeInto). */
export async function unpack(parts) {
  const first = parts[0];
  let bytes = fromBase45(parts.map((p) => p.data).join(''));
  if (first.packed) {
    if (typeof DecompressionStream !== 'function') throw new Error(t('qr.tooOld'));
    bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  }
  const d = JSON.parse(new TextDecoder().decode(bytes));
  if (!d || d.v !== 1 || typeof d.t !== 'string') throw new Error(t('qr.invalid'));
  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const num = (v, f = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
  const levels = (Array.isArray(d.l) ? d.l : []).map((l) => ({ id: str(l?.[0], 64), name: str(l?.[1], 120) || '–', updatedAt: num(l?.[2], 0) }));
  const spots = [];
  for (const s of Array.isArray(d.s) ? d.s : []) {
    const level = levels[s?.[0]];
    if (!level || !str(s[1], 64)) continue;
    spots.push({
      id: str(s[1], 64),
      levelId: level.id,
      no: Math.max(1, Math.floor(num(s[2], 1))),
      name: str(s[3], 120) || '–',
      x: clamp(num(s[4], 500) / 1000, 0, 1),
      y: clamp(num(s[5], 500) / 1000, 0, 1),
      photo: null,
      createdAt: num(s[6], Date.now()),
      updatedAt: num(s[7], 0),
    });
  }
  const spotIds = Array.isArray(d.s) ? d.s.map((s) => str(s?.[1], 64)) : [];
  const items = [];
  for (const i of Array.isArray(d.i) ? d.i : []) {
    const spotId = spotIds[i?.[0]];
    if (!spotId || !str(i[1], 60)) continue;
    items.push({
      id: uid(),
      spotId,
      name: str(i[1], 60),
      cat: typeof i[2] === 'string' ? i[2].slice(0, 40) : null,
      empty: i[3] === 1,
      createdAt: num(i[4], Date.now()),
      updatedAt: num(i[5], 0),
    });
  }
  const deleted = parseDeleted((Array.isArray(d.d) ? d.d : []).map((x) => ({ k: x?.[0], id: x?.[1], n: x?.[2], c: x?.[3], at: x?.[4] })));
  return { tripId: d.t, tripName: str(d.n, 120), rec: { levels, spots, items, deleted } };
}

// ------------------------------------------------------------ Senden

export async function openQrSend(model) {
  let codes;
  try {
    codes = await busy(t('qr.preparing'), () => buildCodes(model));
  } catch (e) {
    console.error(e);
    toast(t('common.error'));
    return;
  }
  const size = Math.min(window.innerWidth, window.innerHeight * 0.62, 520) - 40;
  const qrs = codes.map((c) => encodeQR(c, { ecl: 'M' }));
  const canvas = h('canvas', { class: 'qr-canvas' });
  canvas.style.width = canvas.style.height = `${size}px`;
  const counter = h('p', { class: 'qr-counter' });
  const pauseBtn = h('button', { type: 'button', class: 'btn block' });
  let k = 0;
  let paused = false;
  let timer = null;

  const show = () => {
    drawQR(canvas, qrs[k], size * (window.devicePixelRatio || 1));
    counter.textContent = t('qr.codeOf', { n: k + 1, total: qrs.length });
  };
  const tick = () => {
    timer = setTimeout(() => {
      if (!paused) {
        k = (k + 1) % qrs.length;
        show();
      }
      tick();
    }, SHOW_MS);
  };
  const setPaused = (p) => {
    paused = p;
    pauseBtn.textContent = paused ? t('qr.resume') : t('qr.pause');
  };
  pauseBtn.addEventListener('click', () => setPaused(!paused));
  setPaused(false);
  show();
  if (qrs.length > 1) tick();

  // Bildschirm anlassen, solange die Codes gezeigt werden
  let lock = null;
  navigator.wakeLock
    ?.request('screen')
    .then((l) => (lock = l))
    .catch(() => {});

  const m = openModal({
    title: t('qr.sendTitle'),
    className: 'tall qr-panel',
    content: [
      h('div', { class: 'qr-stage' }, canvas),
      counter,
      h('p', { class: 'muted small' }, t('qr.sendHint')),
      qrs.length > 1 ? h('div', { class: 'dialog-actions' }, pauseBtn) : null,
    ],
  });
  m.closed.then(() => {
    clearTimeout(timer);
    lock?.release().catch(() => {});
  });
}

// ------------------------------------------------------------ Empfangen

export async function openQrReceive() {
  const video = h('video', { class: 'qr-video', playsinline: '', muted: '', autoplay: '' });
  video.muted = true;
  video.playsInline = true;
  const status = h('p', { class: 'qr-counter' }, t('qr.starting'));
  const boxes = h('div', { class: 'qr-boxes' });

  const m = openModal({
    title: t('qr.receiveTitle'),
    className: 'tall qr-panel',
    content: [h('div', { class: 'qr-stage' }, video, h('div', { class: 'qr-frame' })), status, boxes, h('p', { class: 'muted small' }, t('qr.receiveHint'))],
  });

  let stream = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    stream?.getTracks().forEach((tr) => tr.stop());
  };
  m.closed.then(stop);

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (e) {
    console.error(e);
    status.textContent = t('qr.noCamera');
    return;
  }
  if (stopped) {
    stop();
    return;
  }
  video.srcObject = stream;
  await video.play().catch(() => {});

  const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let session = null;
  let parts = [];
  let round = 0;

  const showProgress = () => {
    const got = parts.filter(Boolean).length;
    status.textContent = t('qr.progress', { n: got, total: parts.length });
    boxes.replaceChildren(...parts.map((p) => h('span', { class: `qr-box ${p ? 'done' : ''}` })));
  };

  const read = async () => {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;
    const scale = Math.min(1, 800 / Math.max(vw, vh));
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const text = scanImage(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (text || !detector || ++round % 2) return text;
    try {
      const found = await detector.detect(video);
      return found.find((f) => parseCode(f.rawValue))?.rawValue || null;
    } catch {
      return null;
    }
  };

  while (!stopped) {
    const code = parseCode(await read().catch(() => null));
    if (code) {
      if (code.session !== session || code.total !== parts.length) {
        session = code.session;
        parts = new Array(code.total).fill(null);
      }
      if (!parts[code.index]) {
        parts[code.index] = code;
        navigator.vibrate?.(30);
        showProgress();
      }
      if (parts.every(Boolean)) break;
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  if (stopped) return;
  stop();
  await m.close();
  await receiveParts(parts);
}

async function receiveParts(parts) {
  let data;
  try {
    data = await unpack(parts);
  } catch (e) {
    console.error(e);
    toast(e.message && !/base45|JSON|Unexpected/i.test(e.message) ? e.message : t('qr.invalid'), { duration: 5000 });
    return;
  }
  const existing = await db.get('trips', data.tripId);
  if (!existing) {
    toast(t('qr.unknownTrip', { name: data.tripName }), { duration: 7000 });
    return;
  }
  const n = await mergeWithDialog(existing.id, data.rec, { addLevels: false, photos: false });
  if (!n) return;
  let msg = mergeMessage(n);
  if (n.skipped) msg += ` ${t('qr.skipped', { n: n.skipped })}`;
  toast(msg, { duration: 6000 });
  const target = `#/t/${existing.id}`;
  if (location.hash === target) refresh();
  else navigate(target);
}
