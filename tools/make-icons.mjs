// Erzeugt die App-Icons als PNG – ohne Abhängigkeiten (eigener Rasterizer + PNG-Encoder).
// Motiv: weißer Bootsrumpf (Draufsicht) auf Marineblau mit gelbem Stauplatz-Punkt „1“.
//
//   node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(OUT, { recursive: true });

const NAVY = [11, 61, 145, 255];
const WHITE = [255, 255, 255, 255];
const YELLOW = [255, 210, 0, 255];
const INK = [11, 18, 32, 255];

// Rumpf wie im Beispielplan (Bug oben), als Polygon aus Bézierkurven
function cubic(p0, p1, p2, p3, n = 40) {
  const pts = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}
const HULL = [
  [200, 40],
  ...cubic([200, 40], [262, 120], [352, 300], [362, 520]),
  ...cubic([362, 520], [370, 700], [352, 860], [334, 962]),
  [66, 962],
  ...cubic([66, 962], [48, 860], [30, 700], [38, 520]),
  ...cubic([38, 520], [48, 300], [138, 120], [200, 40]),
];

function inPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inRoundRect(x, y, w, h, r) {
  if (x < 0 || y < 0 || x > w || y > h) return false;
  const cx = Math.min(Math.max(x, r), w - r);
  const cy = Math.min(Math.max(y, r), h - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function render(size, { rounded, hullFrac }) {
  const k = (size * hullFrac) / 922; // Rumpfhöhe 922 Einheiten
  const ox = size / 2 - 200 * k;
  const oy = size / 2 - 501 * k;
  const hull = HULL.map(([x, y]) => [ox + x * k, oy + y * k]);
  const hb = { x0: ox + 30 * k, x1: ox + 370 * k, y0: oy + 40 * k, y1: oy + 962 * k };
  const mx = ox + 200 * k;
  const my = oy + 590 * k;
  const R = size * hullFrac * 0.19;
  // Ziffer „1“ als Polygon (relativ zum Kreismittelpunkt, in Einheiten von R)
  const one = [
    [-0.1, -0.58], [0.2, -0.58], [0.2, 0.58], [-0.1, 0.58], [-0.1, -0.22], [-0.38, -0.08], [-0.38, -0.34],
  ].map(([x, y]) => [mx + x * R, my + y * R]);

  const SS = 4; // 4×4 Unterabtastung für glatte Kanten
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const X = x + (sx + 0.5) / SS;
          const Y = y + (sy + 0.5) / SS;
          let c = rounded ? (inRoundRect(X, Y, size, size, size * 0.22) ? NAVY : null) : NAVY;
          if (c) {
            if (X >= hb.x0 && X <= hb.x1 && Y >= hb.y0 && Y <= hb.y1 && inPolygon(X, Y, hull)) c = WHITE;
            const d = Math.hypot(X - mx, Y - my);
            if (d <= R * 1.18) c = WHITE;
            if (d <= R * 1.06) c = INK;
            if (d <= R * 0.86) c = YELLOW;
            if (d <= R * 0.86 && inPolygon(X, Y, one)) c = INK;
          }
          if (c) {
            acc[0] += c[0];
            acc[1] += c[1];
            acc[2] += c[2];
            acc[3] += c[3];
          }
        }
      }
      const n = SS * SS;
      const a = acc[3] / n;
      const i = (y * size + x) * 4;
      // Farbe nicht mit Transparenz verdunkeln (nicht vormultipliziert)
      const cov = acc[3] / 255 || 1;
      px[i] = Math.round(acc[0] / cov);
      px[i + 1] = Math.round(acc[1] / cov);
      px[i + 2] = Math.round(acc[2] / cov);
      px[i + 3] = Math.round(a);
    }
  }
  return px;
}

// ---- PNG-Encoder
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // Bittiefe
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const jobs = [
  ['icon-192.png', 192, { rounded: true, hullFrac: 0.74 }],
  ['icon-512.png', 512, { rounded: true, hullFrac: 0.74 }],
  ['maskable-512.png', 512, { rounded: false, hullFrac: 0.58 }], // sichere Zone für runde/eckige Masken
  ['apple-touch-icon.png', 180, { rounded: false, hullFrac: 0.7 }], // iOS rundet selbst ab
  ['favicon-32.png', 32, { rounded: true, hullFrac: 0.8 }],
];
for (const [name, size, opts] of jobs) {
  const file = path.join(OUT, name);
  writeFileSync(file, png(size, render(size, opts)));
  console.log('geschrieben:', path.relative(process.cwd(), file));
}
