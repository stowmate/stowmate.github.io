// Selbst gezeichnete Beispielpläne einer ca. 12-m-Segelyacht (Bug oben, Hochformat).
// Beschriftungen kommen aus den Sprachdateien (Schlüssel "sample").

const W = 400;
const H = 1000;
const SCALE = 2; // Bildgröße 800 × 2000, damit es beim Zoomen scharf bleibt
const INK = '#0b1220';
const HULL =
  'M200,40 C262,120 352,300 362,520 C370,700 352,860 334,962 L66,962 C48,860 30,700 38,520 C48,300 138,120 200,40 Z';

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function label(x, y, s, { size = 15, rotate = 0, weight = 700 } = {}) {
  const tr = rotate ? ` transform="rotate(${rotate} ${x} ${y})"` : '';
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${INK}" text-anchor="middle" dominant-baseline="central"${tr}>${esc(s)}</text>`;
}

function rect(x, y, w, h, fill, { rx = 6, sw = 2.5, dash = '' } = {}) {
  const d = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"${d}/>`;
}

const line = (x1, y1, x2, y2, sw = 4, color = INK) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`;

function wheel(cx, cy, r) {
  const spokes = [0, 60, 120]
    .map((a) => {
      const rad = (a * Math.PI) / 180;
      const dx = Math.round(Math.cos(rad) * r * 10) / 10;
      const dy = Math.round(Math.sin(rad) * r * 10) / 10;
      return line(cx - dx, cy - dy, cx + dx, cy + dy, 2.5);
    })
    .join('');
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${INK}" stroke-width="4"/>${spokes}<circle cx="${cx}" cy="${cy}" r="5" fill="${INK}"/>`;
}

function frame(inner, L) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif">
<defs><clipPath id="hull"><path d="${HULL}"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="#e8f1fa"/>
${inner}
${label(200, 18, '▲ ' + L.bow, { size: 14 })}
${label(200, 993, L.stern, { size: 13 })}
${label(14, 520, L.port, { size: 15, rotate: -90 })}
${label(386, 520, L.stb, { size: 15, rotate: 90 })}
</svg>`;
}

function deck(L) {
  return frame(
    [
      `<path d="${HULL}" fill="#f2ead8" stroke="${INK}" stroke-width="4"/>`,
      `<path d="${HULL}" fill="none" stroke="#8c7b58" stroke-width="1.5" stroke-dasharray="6 5" transform="translate(12 30) scale(.94)"/>`,
      // Vorschiff
      rect(172, 92, 56, 60, '#ffffff', { rx: 10 }),
      label(200, 170, L.anchor, { size: 14 }),
      rect(170, 212, 60, 60, '#cfe3f5', { rx: 8 }),
      label(200, 242, L.hatch, { size: 13 }),
      // Aufbau mit Mast
      rect(118, 322, 164, 390, '#ffffff', { rx: 36, sw: 3 }),
      `<circle cx="200" cy="350" r="11" fill="${INK}"/>`,
      label(200, 376, L.mast, { size: 13 }),
      rect(172, 410, 56, 56, '#cfe3f5', { rx: 8 }),
      label(200, 438, L.hatch, { size: 13 }),
      label(200, 540, L.coachroof, { size: 18 }),
      rect(168, 632, 64, 74, '#e6d8b9', { rx: 6 }),
      label(200, 669, L.companionway, { size: 11, rotate: -90 }),
      label(78, 520, L.sidedeckPort, { size: 14, rotate: -90 }),
      label(322, 520, L.sidedeckStb, { size: 14, rotate: 90 }),
      // Cockpit
      rect(92, 722, 216, 228, '#e0e6ee', { rx: 18, sw: 3 }),
      rect(98, 732, 50, 150, '#f6eedc', { rx: 10, sw: 2 }),
      label(123, 807, L.lockerPort, { size: 13, rotate: -90 }),
      rect(252, 732, 50, 150, '#f6eedc', { rx: 10, sw: 2 }),
      label(277, 807, L.lockerStb, { size: 13, rotate: 90 }),
      rect(178, 748, 44, 92, '#c9a878', { rx: 8, sw: 2 }),
      label(200, 794, L.table, { size: 12, rotate: -90 }),
      label(200, 862, L.cockpit, { size: 16 }),
      wheel(200, 912, 30),
      label(131, 912, L.helm, { size: 12 }),
      rect(242, 894, 60, 38, '#ffffff', { rx: 6, sw: 2 }),
      label(272, 913, L.gas, { size: 11 }),
      rect(70, 962, 260, 22, '#c9a878', { rx: 6 }),
      label(200, 973, L.platform, { size: 12 }),
    ].join('\n'),
    L,
  );
}

function below(L) {
  const berth = (x, y, w, h) => rect(x, y, w, h, '#cfe0f5', { rx: 10, sw: 2 });
  return frame(
    [
      `<path d="${HULL}" fill="#fbf8f0"/>`,
      `<g clip-path="url(#hull)">`,
      // Vorschiffskabine
      `<path d="M200,98 L272,215 L292,292 L108,292 L128,215 Z" fill="#cfe0f5" stroke="${INK}" stroke-width="2"/>`,
      label(200, 240, L.vberth, { size: 15 }),
      // Nasszelle / Schrank
      `<rect x="0" y="310" width="170" height="120" fill="#d5eef0"/>`,
      `<rect x="230" y="310" width="170" height="120" fill="#efe1c4"/>`,
      line(0, 310, 170, 310),
      line(230, 310, 400, 310),
      line(170, 310, 170, 430),
      line(230, 310, 230, 430),
      line(0, 430, 170, 430),
      line(230, 430, 400, 430),
      label(118, 370, L.head, { size: 14 }),
      label(283, 370, L.wardrobe, { size: 14 }),
      // Salon
      berth(0, 448, 120, 232),
      berth(280, 448, 120, 232),
      label(84, 564, `${L.settee} ${L.port}`, { size: 15, rotate: -90 }),
      label(316, 564, `${L.settee} ${L.stb}`, { size: 15, rotate: 90 }),
      rect(158, 492, 84, 138, '#c9a878', { rx: 12, sw: 2 }),
      label(200, 561, L.saloonTable, { size: 14, rotate: -90 }),
      rect(170, 640, 60, 38, 'none', { rx: 4, sw: 2, dash: '5 4' }),
      label(200, 659, L.bilge, { size: 12 }),
      // Pantry mit Kühlbox
      `<rect x="0" y="700" width="152" height="110" fill="#efe1c4" stroke="${INK}" stroke-width="2"/>`,
      rect(54, 712, 46, 30, '#ffffff', { rx: 6, sw: 2 }),
      rect(106, 706, 42, 44, '#ffffff', { rx: 4, sw: 2 }),
      label(127, 728, L.fridge, { size: 9.5 }),
      `<circle cx="64" cy="782" r="11" fill="none" stroke="${INK}" stroke-width="2"/>`,
      `<circle cx="92" cy="782" r="11" fill="none" stroke="${INK}" stroke-width="2"/>`,
      label(128, 790, L.galley, { size: 13 }),
      // Navi
      `<rect x="262" y="704" width="138" height="88" fill="#efe1c4" stroke="${INK}" stroke-width="2"/>`,
      label(318, 748, L.nav, { size: 14 }),
      // Niedergang
      rect(172, 728, 56, 92, '#e6d8b9', { rx: 4, sw: 2 }),
      ...[746, 764, 782, 800].map((y) => line(176, y, 224, y, 2, '#8c7b58')),
      label(200, 774, L.companionway, { size: 11, rotate: -90 }),
      // Achterkabinen
      line(0, 832, 180, 832),
      line(220, 832, 400, 832),
      line(200, 850, 200, 962),
      berth(30, 856, 160, 100),
      berth(210, 856, 160, 100),
      label(120, 902, L.aftPort, { size: 12.5 }),
      label(280, 902, L.aftStb, { size: 12.5 }),
      `</g>`,
      `<path d="${HULL}" fill="none" stroke="${INK}" stroke-width="4"/>`,
    ].join('\n'),
    L,
  );
}

/** Liefert [{ name, svg, w, h }] für Deck und Unterdeck. */
export function samplePlans(t) {
  const L = t('sample');
  return [
    { name: t('level.sampleDeck'), svg: deck(L) },
    { name: t('level.sampleBelow'), svg: below(L) },
  ].map((p) => ({ ...p, w: W * SCALE, h: H * SCALE }));
}
