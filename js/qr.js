// QR-Codes erzeugen und mit der Kamera lesen – ohne Bibliothek.
// Erzeugen: Alphanumerik-Modus (0-9 A-Z Leerzeichen $%*+-./:), Fehlerkorrektur M.
// Lesen: Kamerabild → Schwarz/Weiß → Suchmuster → Raster → Reed-Solomon → Text.
// Aufbau des Encoders nach der QR-Norm (ISO/IEC 18004), angelehnt an Project Nayuki.

// ------------------------------------------------------------ Galois-Feld GF(256)

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const div = (a, b) => (a ? EXP[LOG[a] + 255 - LOG[b]] : 0);

// ------------------------------------------------------------ Tabellen

const ECL = { L: 0, M: 1, Q: 2, H: 3 };
const ECL_FORMAT_BITS = [1, 0, 3, 2];

// prettier-ignore
const ECC_PER_BLOCK = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];
// prettier-ignore
const NUM_BLOCKS = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

function rawDataModules(ver) {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}

const dataCodewords = (ver, ecl) =>
  Math.floor(rawDataModules(ver) / 8) - ECC_PER_BLOCK[ecl][ver] * NUM_BLOCKS[ecl][ver];

function alignmentPositions(ver) {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2;
  const size = ver * 4 + 17;
  const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const res = [6];
  for (let pos = size - 7; res.length < n; pos -= step) res.splice(1, 0, pos);
  return res;
}

const getBit = (x, i) => ((x >>> i) & 1) !== 0;

function formatBits(ecl, mask) {
  const data = (ECL_FORMAT_BITS[ecl] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

function versionBits(ver) {
  let rem = ver;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (ver << 12) | rem;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// ------------------------------------------------------------ Reed-Solomon

function rsDivisor(degree) {
  const res = new Uint8Array(degree);
  res[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      res[j] = mul(res[j], root);
      if (j + 1 < degree) res[j] ^= res[j + 1];
    }
    root = mul(root, 2);
  }
  return res;
}

function rsRemainder(data, divisor) {
  const res = new Uint8Array(divisor.length);
  for (const b of data) {
    const factor = b ^ res[0];
    res.copyWithin(0, 1);
    res[res.length - 1] = 0;
    for (let i = 0; i < res.length; i++) res[i] ^= mul(divisor[i], factor);
  }
  return res;
}

/** Korrigiert einen Block (Daten + ecc Prüfbytes) in place. → false, wenn nicht reparierbar. */
function rsCorrect(block, ecc) {
  const n = block.length;
  const S = new Uint8Array(ecc);
  let clean = true;
  for (let j = 0; j < ecc; j++) {
    const a = EXP[j];
    let v = 0;
    for (let i = 0; i < n; i++) v = mul(v, a) ^ block[i];
    S[j] = v;
    if (v) clean = false;
  }
  if (clean) return true;

  // Berlekamp-Massey → Fehlerort-Polynom C (aufsteigende Potenzen)
  let C = [1];
  let B = [1];
  let L = 0;
  let m = 1;
  let b = 1;
  for (let k = 0; k < ecc; k++) {
    let d = S[k];
    for (let i = 1; i <= L; i++) d ^= mul(C[i] || 0, S[k - i]);
    if (d === 0) {
      m++;
      continue;
    }
    const coef = div(d, b);
    const next = C.slice();
    for (let i = 0; i < B.length; i++) {
      while (next.length <= i + m) next.push(0);
      next[i + m] ^= mul(coef, B[i]);
    }
    if (2 * L <= k) {
      B = C;
      L = k + 1 - L;
      b = d;
      m = 1;
    } else {
      m++;
    }
    C = next;
  }
  if (L * 2 > ecc) return false;

  const evalPoly = (p, x) => {
    let v = 0;
    for (let i = p.length - 1; i >= 0; i--) v = mul(v, x) ^ p[i];
    return v;
  };
  // Ω = S·C mod x^ecc
  const omega = new Array(ecc).fill(0);
  for (let i = 0; i < ecc; i++) for (let j = 0; j <= i && j < C.length; j++) omega[i] ^= mul(C[j], S[i - j]);
  const deriv = C.map((c, i) => (i % 2 === 1 ? c : 0)).slice(1);

  let found = 0;
  for (let pos = 0; pos < n; pos++) {
    const X = EXP[(n - 1 - pos) % 255];
    const Xinv = div(1, X);
    if (evalPoly(C, Xinv) !== 0) continue;
    const den = evalPoly(deriv, Xinv);
    if (!den) return false;
    block[pos] ^= mul(X, div(evalPoly(omega, Xinv), den));
    found++;
  }
  return found === L;
}

// ------------------------------------------------------------ Gerüst (Funktionsmuster)

class Skeleton {
  constructor(ver) {
    this.ver = ver;
    this.size = ver * 4 + 17;
    this.mod = new Uint8Array(this.size * this.size);
    this.fn = new Uint8Array(this.size * this.size);
    this.drawFunctionPatterns();
  }

  set(x, y, dark) {
    const i = y * this.size + x;
    this.mod[i] = dark ? 1 : 0;
    this.fn[i] = 1;
  }

  drawFunctionPatterns() {
    const s = this.size;
    for (let i = 0; i < s; i++) {
      this.set(6, i, i % 2 === 0);
      this.set(i, 6, i % 2 === 0);
    }
    for (const [cx, cy] of [[3, 3], [s - 4, 3], [3, s - 4]]) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          if (x >= 0 && x < s && y >= 0 && y < s) this.set(x, y, d !== 2 && d !== 4);
        }
      }
    }
    const pos = alignmentPositions(this.ver);
    const n = pos.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) this.set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
    this.drawFormat(0, 0); // reserviert die Felder
    if (this.ver >= 7) {
      const bits = versionBits(this.ver);
      for (let i = 0; i < 18; i++) {
        const a = s - 11 + (i % 3);
        const b = Math.floor(i / 3);
        this.set(a, b, getBit(bits, i));
        this.set(b, a, getBit(bits, i));
      }
    }
  }

  drawFormat(ecl, mask) {
    const bits = formatBits(ecl, mask);
    const s = this.size;
    for (let i = 0; i <= 5; i++) this.set(8, i, getBit(bits, i));
    this.set(8, 7, getBit(bits, 6));
    this.set(8, 8, getBit(bits, 7));
    this.set(7, 8, getBit(bits, 8));
    for (let i = 9; i < 15; i++) this.set(14 - i, 8, getBit(bits, i));
    for (let i = 0; i < 8; i++) this.set(s - 1 - i, 8, getBit(bits, i));
    for (let i = 8; i < 15; i++) this.set(8, s - 15 + i, getBit(bits, i));
    this.set(8, s - 8, true);
  }

  /** Reihenfolge der Daten-Module (Zickzack von rechts unten). */
  *dataCells() {
    const s = this.size;
    for (let right = s - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < s; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const up = ((right + 1) & 2) === 0;
          const y = up ? s - 1 - vert : vert;
          if (!this.fn[y * s + x]) yield [x, y];
        }
      }
    }
  }
}

/** Reihenfolge, in der die Bytes der Blöcke verschachtelt im Code stehen. → [[block, index], …] */
function blockLayout(ver, ecl) {
  const numBlocks = NUM_BLOCKS[ecl][ver];
  const ecc = ECC_PER_BLOCK[ecl][ver];
  const raw = Math.floor(rawDataModules(ver) / 8);
  const numShort = numBlocks - (raw % numBlocks);
  const shortLen = Math.floor(raw / numBlocks);
  const order = [];
  for (let i = 0; i <= shortLen; i++) {
    for (let j = 0; j < numBlocks; j++) {
      if (i === shortLen - ecc && j < numShort) continue; // kurze Blöcke haben ein Datenbyte weniger
      const idx = j < numShort && i > shortLen - ecc ? i - 1 : i;
      if (j < numShort && i === shortLen) continue;
      order.push([j, idx]);
    }
  }
  const lens = Array.from({ length: numBlocks }, (_, j) => shortLen + (j < numShort ? 0 : 1));
  return { order, lens, ecc, numBlocks };
}

// ------------------------------------------------------------ Erzeugen

/** Text (nur ALNUM-Zeichen) → { size, modules: Uint8Array (1 = dunkel), version } */
export function encodeQR(text, { ecl: eclName = 'M', maxVersion = 40 } = {}) {
  const ecl = ECL[eclName];
  for (const ch of text) if (!ALNUM.includes(ch)) throw new Error(`QR: Zeichen nicht erlaubt: ${ch}`);

  let ver;
  const bitsFor = (v) => 4 + (v <= 9 ? 9 : v <= 26 ? 11 : 13) + Math.floor(text.length / 2) * 11 + (text.length % 2) * 6;
  for (ver = 1; ver <= maxVersion; ver++) if (bitsFor(ver) <= dataCodewords(ver, ecl) * 8) break;
  if (ver > maxVersion) throw new Error('QR: Text zu lang');

  const bits = [];
  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  push(2, 4);
  push(text.length, ver <= 9 ? 9 : ver <= 26 ? 11 : 13);
  for (let i = 0; i + 1 < text.length; i += 2) push(ALNUM.indexOf(text[i]) * 45 + ALNUM.indexOf(text[i + 1]), 11);
  if (text.length % 2) push(ALNUM.indexOf(text[text.length - 1]), 6);
  const cap = dataCodewords(ver, ecl) * 8;
  push(0, Math.min(4, cap - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data = new Uint8Array(cap / 8);
  for (let i = 0; i < bits.length; i++) data[i >>> 3] |= bits[i] << (7 - (i & 7));

  // Blöcke + Prüfbytes, dann verschachteln
  const { order, lens, ecc, numBlocks } = blockLayout(ver, ecl);
  const divisor = rsDivisor(ecc);
  const blocks = [];
  let k = 0;
  for (let j = 0; j < numBlocks; j++) {
    const d = data.slice(k, k + lens[j] - ecc);
    k += d.length;
    const b = new Uint8Array(lens[j]);
    b.set(d);
    b.set(rsRemainder(d, divisor), d.length);
    blocks.push(b);
  }
  const all = order.map(([j, i]) => blocks[j][i]);

  const sk = new Skeleton(ver);
  const cells = [...sk.dataCells()];
  cells.forEach(([x, y], i) => {
    if (i < all.length * 8) sk.mod[y * sk.size + x] = getBit(all[i >>> 3], 7 - (i & 7)) ? 1 : 0;
  });

  // Maske mit der geringsten Strafpunktzahl wählen
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const m = sk.mod.slice();
    for (const [x, y] of cells) if (MASKS[mask](x, y)) m[y * sk.size + x] ^= 1;
    const tmp = Object.assign(Object.create(Skeleton.prototype), { size: sk.size, mod: m, fn: sk.fn });
    tmp.drawFormat(ecl, mask);
    const p = penalty(m, sk.size);
    if (!best || p < best.p) best = { p, m };
  }
  return { size: sk.size, modules: best.m, version: ver };
}

function penalty(m, s) {
  let result = 0;
  const at = (x, y) => m[y * s + x];
  const lines = (get) => {
    for (let a = 0; a < s; a++) {
      let run = 1;
      for (let b = 1; b <= s; b++) {
        if (b < s && get(a, b) === get(a, b - 1)) run++;
        else {
          if (run >= 5) result += run - 2;
          run = 1;
        }
      }
      // Finder-ähnliche Muster 1:1:3:1:1 mit 4 hellen Modulen daneben
      for (let b = 0; b + 10 < s + 1; b++) {
        const seq = [1, 0, 1, 1, 1, 0, 1];
        let ok = true;
        for (let i = 0; i < 7 && ok; i++) if (get(a, b + i) !== seq[i]) ok = false;
        if (!ok) continue;
        const lightBefore = [1, 2, 3, 4].every((i) => b - i < 0 || get(a, b - i) === 0);
        const lightAfter = [7, 8, 9, 10].every((i) => b + i >= s || get(a, b + i) === 0);
        if (lightBefore || lightAfter) result += 40;
      }
    }
  };
  lines((a, b) => at(b, a));
  lines((a, b) => at(a, b));
  for (let y = 0; y < s - 1; y++) {
    for (let x = 0; x < s - 1; x++) {
      const c = at(x, y);
      if (c === at(x + 1, y) && c === at(x, y + 1) && c === at(x + 1, y + 1)) result += 3;
    }
  }
  let dark = 0;
  for (const v of m) dark += v;
  const total = s * s;
  result += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return result;
}

/** Zeichnet den Code in ein Canvas (mit 4 Modulen Ruhezone). */
export function drawQR(canvas, qr, px) {
  const quiet = 4;
  const n = qr.size + quiet * 2;
  const scale = Math.max(1, Math.floor(px / n));
  canvas.width = canvas.height = n * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.modules[y * qr.size + x]) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    }
  }
}

// ------------------------------------------------------------ Raster lesen

const hamming = (a, b) => {
  let x = a ^ b;
  let c = 0;
  while (x) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
};

/** get(x, y) → 1 dunkel / 0 hell. → { text } | { version } (anderes Raster nötig) | null */
export function decodeGrid(get, size) {
  const ver = (size - 17) / 4;
  if (!Number.isInteger(ver) || ver < 1 || ver > 40) return null;

  if (ver >= 7) {
    let r1 = 0;
    let r2 = 0;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      r1 |= get(a, b) << i;
      r2 |= get(b, a) << i;
    }
    let bestV = 0;
    let bestD = 4;
    for (let v = 7; v <= 40; v++) {
      const d = Math.min(hamming(r1, versionBits(v)), hamming(r2, versionBits(v)));
      if (d < bestD) {
        bestD = d;
        bestV = v;
      }
    }
    if (bestV && bestV !== ver) return { version: bestV };
  }

  let f1 = 0;
  let f2 = 0;
  for (let i = 0; i <= 5; i++) f1 |= get(8, i) << i;
  f1 |= get(8, 7) << 6;
  f1 |= get(8, 8) << 7;
  f1 |= get(7, 8) << 8;
  for (let i = 9; i < 15; i++) f1 |= get(14 - i, 8) << i;
  for (let i = 0; i < 8; i++) f2 |= get(size - 1 - i, 8) << i;
  for (let i = 8; i < 15; i++) f2 |= get(8, size - 15 + i) << i;
  let ecl = -1;
  let mask = -1;
  let bestD = 4;
  for (let e = 0; e < 4; e++) {
    for (let mk = 0; mk < 8; mk++) {
      const fb = formatBits(e, mk);
      const d = Math.min(hamming(f1, fb), hamming(f2, fb));
      if (d < bestD) {
        bestD = d;
        ecl = e;
        mask = mk;
      }
    }
  }
  if (ecl < 0) return null;

  const sk = new Skeleton(ver);
  const raw = Math.floor(rawDataModules(ver) / 8);
  const bytes = new Uint8Array(raw);
  let i = 0;
  for (const [x, y] of sk.dataCells()) {
    if (i >= raw * 8) break;
    const bit = get(x, y) ^ (MASKS[mask](x, y) ? 1 : 0);
    bytes[i >>> 3] |= bit << (7 - (i & 7));
    i++;
  }

  const { order, lens, ecc, numBlocks } = blockLayout(ver, ecl);
  const blocks = lens.map((l) => new Uint8Array(l));
  order.forEach(([j, idx], k) => {
    blocks[j][idx] = bytes[k];
  });
  const data = [];
  for (let j = 0; j < numBlocks; j++) {
    if (!rsCorrect(blocks[j], ecc)) return null;
    data.push(...blocks[j].subarray(0, lens[j] - ecc));
  }
  const text = parseSegments(data, ver);
  return text == null ? null : { text };
}

function parseSegments(data, ver) {
  let pos = 0;
  const total = data.length * 8;
  const read = (n) => {
    if (pos + n > total) throw new Error('eod');
    let v = 0;
    for (let i = 0; i < n; i++, pos++) v = (v << 1) | ((data[pos >>> 3] >>> (7 - (pos & 7))) & 1);
    return v;
  };
  const sizeClass = ver <= 9 ? 0 : ver <= 26 ? 1 : 2;
  let out = '';
  try {
    while (pos + 4 <= total) {
      const mode = read(4);
      if (mode === 0) break;
      if (mode === 2) {
        let n = read([9, 11, 13][sizeClass]);
        for (; n >= 2; n -= 2) {
          const v = read(11);
          out += ALNUM[Math.floor(v / 45)] + ALNUM[v % 45];
        }
        if (n === 1) out += ALNUM[read(6)];
      } else if (mode === 4) {
        const n = read([8, 16, 16][sizeClass]);
        const b = new Uint8Array(n);
        for (let k = 0; k < n; k++) b[k] = read(8);
        out += new TextDecoder().decode(b);
      } else if (mode === 1) {
        let n = read([10, 12, 14][sizeClass]);
        for (; n >= 3; n -= 3) out += String(read(10)).padStart(3, '0');
        if (n === 2) out += String(read(7)).padStart(2, '0');
        if (n === 1) out += String(read(4));
      } else if (mode === 7) {
        read(8);
      } else {
        return null;
      }
    }
  } catch {
    return out || null;
  }
  return out;
}

// ------------------------------------------------------------ Bild lesen

/** Graustufen + lokale Schwelle → Uint8Array (1 = dunkel). */
function binarize(img) {
  const { width: w, height: h, data } = img;
  const lum = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
  const integ = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += lum[y * w + x];
      integ[(y + 1) * (w + 1) + x + 1] = integ[y * (w + 1) + x + 1] + row;
    }
  }
  const r = Math.max(8, Math.floor(Math.min(w, h) / 16));
  const bin = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const sum = integ[y1 * (w + 1) + x1] - integ[y0 * (w + 1) + x1] - integ[y1 * (w + 1) + x0] + integ[y0 * (w + 1) + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      bin[y * w + x] = lum[y * w + x] < mean * 0.92 ? 1 : 0;
    }
  }
  return { bin, w, h };
}

function ratioOk(c) {
  const total = c[0] + c[1] + c[2] + c[3] + c[4];
  if (total < 7) return false;
  const m = total / 7;
  const v = m / 1.6;
  return Math.abs(m - c[0]) < v && Math.abs(m - c[1]) < v && Math.abs(3 * m - c[2]) < 3 * v && Math.abs(m - c[3]) < v && Math.abs(m - c[4]) < v;
}

/** Zählt die Läufe 1:1:3:1:1 entlang einer Richtung um (cx, cy). → Mittelpunkt-Versatz oder NaN */
function crossCheck(img, cx, cy, dx, dy, maxCount) {
  const { bin, w, h } = img;
  const at = (k) => {
    const x = Math.round(cx + dx * k);
    const y = Math.round(cy + dy * k);
    return x >= 0 && y >= 0 && x < w && y < h ? bin[y * w + x] : -1;
  };
  const c = [0, 0, 0, 0, 0];
  let k = 0;
  while (at(k) === 1) {
    c[2]++;
    k--;
  }
  const lo = k + 1;
  if (at(k) < 0) return null;
  while (at(k) === 0 && c[1] <= maxCount) {
    c[1]++;
    k--;
  }
  if (at(k) < 0 || c[1] > maxCount) return null;
  while (at(k) === 1 && c[0] <= maxCount) {
    c[0]++;
    k--;
  }
  if (c[0] > maxCount) return null;
  k = 1;
  while (at(k) === 1) {
    c[2]++;
    k++;
  }
  const hi = k - 1;
  if (at(k) < 0) return null;
  while (at(k) === 0 && c[3] <= maxCount) {
    c[3]++;
    k++;
  }
  if (at(k) < 0 || c[3] > maxCount) return null;
  while (at(k) === 1 && c[4] <= maxCount) {
    c[4]++;
    k++;
  }
  if (c[4] > maxCount) return null;
  if (!ratioOk(c)) return null;
  return { offset: (lo + hi) / 2, module: (c[0] + c[1] + c[2] + c[3] + c[4]) / 7 };
}

function findFinders(img) {
  const { bin, w, h } = img;
  const found = [];
  const add = (x, y, m) => {
    for (const f of found) {
      if (Math.abs(f.x - x) <= m * 2 && Math.abs(f.y - y) <= m * 2 && Math.abs(f.m - m) <= Math.max(1, f.m * 0.6)) {
        f.x = (f.x * f.n + x) / (f.n + 1);
        f.y = (f.y * f.n + y) / (f.n + 1);
        f.m = (f.m * f.n + m) / (f.n + 1);
        f.n++;
        return;
      }
    }
    found.push({ x, y, m, n: 1 });
  };
  for (let y = 0; y < h; y++) {
    const c = [0, 0, 0, 0, 0];
    let state = 0;
    for (let x = 0; x <= w; x++) {
      const dark = x < w && bin[y * w + x] === 1;
      if (dark) {
        if (state & 1) state++;
        c[state]++;
      } else if (state & 1) {
        c[state]++;
      } else if (state < 4) {
        state++;
        c[state]++;
      } else {
        // Ende eines dunklen Laufs nach dunkel-hell-dunkel-hell: 1:1:3:1:1?
        if (ratioOk(c)) {
          const cx = x - c[4] - c[3] - c[2] / 2;
          const v = crossCheck(img, cx, y, 0, 1, c[2] * 1.5);
          if (v) {
            const cy = y + v.offset;
            const hz = crossCheck(img, cx, cy, 1, 0, c[2] * 1.5);
            if (hz) add(cx + hz.offset, cy, (v.module + hz.module) / 2);
          }
        }
        c[0] = c[2];
        c[1] = c[3];
        c[2] = c[4];
        c[3] = 1;
        c[4] = 0;
        state = 3;
      }
    }
  }
  return found.filter((f) => f.n >= 2).sort((a, b) => b.n - a.n);
}

/** Drei Suchmuster, die gut ein rechtwinkliges Dreieck bilden. → [[TL, TR, BL], …] beste zuerst */
function pickTriples(f) {
  const cand = f.slice(0, 8);
  const out = [];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let i = 0; i < cand.length; i++) {
    for (let j = i + 1; j < cand.length; j++) {
      for (let k = j + 1; k < cand.length; k++) {
        const p = [cand[i], cand[j], cand[k]];
        const ms = p.map((q) => q.m);
        if (Math.max(...ms) > Math.min(...ms) * 1.6) continue;
        const sides = [
          [dist(p[1], p[2]), 0],
          [dist(p[0], p[2]), 1],
          [dist(p[0], p[1]), 2],
        ].sort((a, b) => b[0] - a[0]);
        const tl = p[sides[0][1]];
        const others = p.filter((q) => q !== tl);
        let [tr, bl] = others;
        const cross = (tr.x - tl.x) * (bl.y - tl.y) - (tr.y - tl.y) * (bl.x - tl.x);
        if (cross < 0) [tr, bl] = [bl, tr];
        const a = dist(tl, tr);
        const b = dist(tl, bl);
        const hyp = sides[0][0];
        const avgM = (ms[0] + ms[1] + ms[2]) / 3;
        if (Math.min(a, b) < avgM * 10) continue;
        const score = Math.abs(a - b) / Math.max(a, b) + Math.abs(hyp - Math.hypot(a, b)) / hyp;
        if (score > 0.5) continue;
        out.push({ score, tl, tr, bl, m: avgM });
      }
    }
  }
  return out.sort((x, y) => x.score - y.score).slice(0, 3);
}

// Projektive Abbildung (Homographie), als 3×3-Matrix [a b c; d e f; g h i]
function squareToQuad(p) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = p;
  const dx3 = x0 - x1 + x2 - x3;
  const dy3 = y0 - y1 + y2 - y3;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    return [x1 - x0, x2 - x1, x0, y1 - y0, y2 - y1, y0, 0, 0, 1];
  }
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const hh = (dx1 * dy3 - dx3 * dy1) / den;
  return [x1 - x0 + g * x1, x3 - x0 + hh * x3, x0, y1 - y0 + g * y1, y3 - y0 + hh * y3, y0, g, hh, 1];
}

function adjugate(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
}

function matMul(m, n) {
  const r = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += m[i * 3 + k] * n[k * 3 + j];
  return r;
}

function quadToQuad(src, dst) {
  return matMul(squareToQuad(dst), adjugate(squareToQuad(src)));
}

function findAlignment(img, ex, ey, m) {
  const { bin, w, h } = img;
  const px = (x, y) => {
    const xi = Math.round(x);
    const yi = Math.round(y);
    return xi >= 0 && yi >= 0 && xi < w && yi < h ? bin[yi * w + xi] : -1;
  };
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const R = Math.ceil(m * 8);
  let best = null;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const x = ex + dx;
      const y = ey + dy;
      if (px(x, y) !== 1) continue;
      let s = 1;
      for (const [ux, uy] of dirs) {
        if (px(x + ux * m, y + uy * m) === 0) s++;
        if (px(x + ux * m * 2, y + uy * m * 2) === 1) s++;
      }
      const d = dx * dx + dy * dy;
      if (!best || s > best.s || (s === best.s && d < best.d)) best = { s, d, x, y };
    }
  }
  if (!best || best.s < 15) return null;
  // Mittelpunkt des dunklen Kerns genauer bestimmen
  let { x, y } = best;
  for (let pass = 0; pass < 2; pass++) {
    let l = 0;
    let r = 0;
    while (l < m * 1.5 && px(x - l - 1, y) === 1) l++;
    while (r < m * 1.5 && px(x + r + 1, y) === 1) r++;
    x += (r - l) / 2;
    let u = 0;
    let d = 0;
    while (u < m * 1.5 && px(x, y - u - 1) === 1) u++;
    while (d < m * 1.5 && px(x, y + d + 1) === 1) d++;
    y += (d - u) / 2;
  }
  return { x, y };
}

/** Länge des Laufs dunkel-hell-dunkel vom Mittelpunkt eines Suchmusters aus (= 3,5 Module). */
function runToEdge(img, from, dirX, dirY) {
  const { bin, w, h } = img;
  const len = Math.hypot(dirX, dirY);
  const ux = dirX / len;
  const uy = dirY / len;
  let state = 0;
  for (let k = 0; k < len; k += 0.5) {
    const x = Math.round(from.x + ux * k);
    const y = Math.round(from.y + uy * k);
    if (x < 0 || y < 0 || x >= w || y >= h) return k;
    const dark = bin[y * w + x] === 1;
    if ((state % 2 === 0) !== dark) {
      state++;
      if (state === 3) return k;
    }
  }
  return NaN;
}

/** Modulgröße entlang der Linie zwischen zwei Suchmustern (berücksichtigt Drehung/Neigung). */
function moduleAlong(img, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const runs = [runToEdge(img, a, dx, dy), runToEdge(img, a, -dx, -dy), runToEdge(img, b, -dx, -dy), runToEdge(img, b, dx, dy)];
  const ok = runs.filter((r) => r > 0);
  if (ok.length < 2) return NaN;
  return (ok.reduce((x, y) => x + y, 0) / ok.length) * 2 / 7;
}

function tryTriple(img, t, dim) {
  const { tl, tr, bl } = t;
  const ver = (dim - 17) / 4;
  let br = { x: tr.x + bl.x - tl.x, y: tr.y + bl.y - tl.y };
  let srcBR = dim - 3.5;
  if (ver >= 2) {
    const c = 1 - 3 / (dim - 7);
    const ex = tl.x + c * (br.x - tl.x);
    const ey = tl.y + c * (br.y - tl.y);
    const a = findAlignment(img, ex, ey, t.m);
    br = a ? { x: a.x, y: a.y } : { x: ex, y: ey };
    srcBR = dim - 6.5;
  }
  const H = quadToQuad([3.5, 3.5, dim - 3.5, 3.5, srcBR, srcBR, 3.5, dim - 3.5], [tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y]);
  const { bin, w, h } = img;
  const grid = new Uint8Array(dim * dim);
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      const u = x + 0.5;
      const v = y + 0.5;
      const z = H[6] * u + H[7] * v + H[8];
      const X = Math.round((H[0] * u + H[1] * v + H[2]) / z);
      const Y = Math.round((H[3] * u + H[4] * v + H[5]) / z);
      if (X < 0 || Y < 0 || X >= w || Y >= h) return null;
      grid[y * dim + x] = bin[Y * w + X];
    }
  }
  return decodeGrid((x, y) => grid[y * dim + x], dim);
}

/** ImageData → Text des QR-Codes oder null */
export function scanImage(imageData) {
  const img = binarize(imageData);
  const finders = findFinders(img);
  if (finders.length < 3) return null;
  for (const t of pickTriples(finders)) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const mH = moduleAlong(img, t.tl, t.tr) || t.m;
    const mV = moduleAlong(img, t.tl, t.bl) || t.m;
    t.m = (mH + mV) / 2;
    const modules = (dist(t.tl, t.tr) / mH + dist(t.tl, t.bl) / mV) / 2 + 7;
    const v0 = Math.round((modules - 17) / 4);
    const tried = new Set();
    const queue = [v0, v0 + 1, v0 - 1];
    while (queue.length) {
      const v = queue.shift();
      if (v < 1 || v > 40 || tried.has(v)) continue;
      tried.add(v);
      const r = tryTriple(img, t, v * 4 + 17);
      if (r?.text != null) return r.text;
      if (r?.version) queue.unshift(r.version);
    }
  }
  return null;
}

export const QR_CHARS = ALNUM;
