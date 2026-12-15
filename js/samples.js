// Fertige Yacht-Vorlagen nach Kabinen: selbst gezeichnete, schematische Pläne
// (keine Werftzeichnungen) für Deck und Unterdeck, mit typischen Stauplätzen.
// Bug oben, Hochformat. Eine Vorlage ergibt zwei Ebenen samt Stauplätzen.

const SCALE = 2; // Bild doppelt so groß zeichnen, damit es beim Zoomen scharf bleibt
const INK = '#0b1220';
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const T = (x, y, s, size = 14, rot = 0, w = 700) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" fill="${INK}" text-anchor="middle" dominant-baseline="central"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const R = (x, y, w, h, fill, rx = 6, sw = 2.5, dash = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const L = (x1, y1, x2, y2, sw = 4, c = INK) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`;
const C = (cx, cy, r, fill = 'none', sw = 2) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"/>`;
const berth = (x, y, w, h) => R(x, y, w, h, '#cfe0f5', 10, 2);
const wood = '#efe1c4', wet = '#d5eef0', BERTH = '#cfe0f5';
function wheel(cx, cy, r) {
  let s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${INK}" stroke-width="4"/>`;
  for (const a of [0, 60, 120]) { const d = (a * Math.PI) / 180; s += L(cx - Math.cos(d) * r, cy - Math.sin(d) * r, cx + Math.cos(d) * r, cy + Math.sin(d) * r, 2.5); }
  return s + `<circle cx="${cx}" cy="${cy}" r="5" fill="${INK}"/>`;
}
const stairs = (x, y, w, h, rot = -90) => R(x, y, w, h, '#e6d8b9', 4, 2) + [1, 2, 3, 4].map((i) => L(x + 4, y + (h * i) / 5, x + w - 4, y + (h * i) / 5, 2, '#8c7b58')).join('') + T(x + w / 2, y + h / 2, 'Niedergang', 10, rot);
const galley = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wood}" stroke="${INK}" stroke-width="2"/>` + C(x + 22, y + h - 24, 10) + C(x + 46, y + h - 24, 10);

// ---------- Einrumpfer ----------
const HULL = 'M200,40 C262,120 352,300 362,520 C370,700 352,860 334,962 L66,962 C48,860 30,700 38,520 C48,300 138,120 200,40 Z';
function monoFrame(inner, W = 400) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 1000" font-family="system-ui, Roboto, Arial, sans-serif">
<defs><clipPath id="hull"><path d="${HULL}"/></clipPath></defs>
<rect width="${W}" height="1000" fill="#e8f1fa"/>${inner}
${T(200, 18, '▲ Bug', 14)}${T(200, 993, 'Heck', 13)}${T(14, 520, 'Bb', 15, -90)}${T(386, 520, 'Stb', 15, 90)}</svg>`;
}
function monoDeck(o) {
  // o.big: zwei Steuerräder, o.lockers: Backskisten
  let s = `<path d="${HULL}" fill="#f2ead8" stroke="${INK}" stroke-width="4"/>`;
  s += R(172, 92, 56, 60, '#fff', 10) + T(200, 170, 'Ankerkasten', 13);
  s += R(170, 205, 60, 52, '#cfe3f5', 8) + T(200, 231, 'Luk', 12);
  s += R(118, 322, 164, 390, '#fff', 36, 3) + `<circle cx="200" cy="350" r="11" fill="${INK}"/>` + T(200, 376, 'Mast', 13);
  s += R(172, 410, 56, 56, '#cfe3f5', 8) + T(200, 438, 'Luk', 12);
  if (o.big) s += R(130, 480, 40, 40, '#cfe3f5', 8) + R(230, 480, 40, 40, '#cfe3f5', 8);
  s += T(200, 560, 'Aufbau', 18);
  s += R(168, 632, 64, 74, '#e6d8b9', 6) + T(200, 669, 'Niedergang', 11, -90);
  s += T(78, 520, 'Seitendeck Bb', 14, -90) + T(322, 520, 'Seitendeck Stb', 14, 90);
  s += R(92, 722, 216, 228, '#e0e6ee', 18, 3);
  s += R(98, 732, 50, 150, '#f6eedc', 10, 2) + T(123, 790, 'Backskiste Bb', 11, -90);
  s += R(252, 732, 50, 150, '#f6eedc', 10, 2) + T(277, 790, 'Backskiste Stb', 11, 90);
  s += R(178, 748, 44, 92, '#c9a878', 8, 2) + T(200, 794, 'Tisch', 12, -90);
  if (o.big) { s += wheel(140, 912, 26) + wheel(260, 912, 26) + R(176, 896, 48, 34, '#fff', 6, 2) + T(200, 913, 'Gas', 11); }
  else { s += wheel(200, 912, 30) + R(242, 894, 60, 38, '#fff', 6, 2) + T(272, 913, 'Gas', 11); }
  s += R(70, 962, 260, 22, '#c9a878', 6) + T(200, 973, 'Badeplattform', 12);
  return monoFrame(s);
}
function monoBelow(parts) {
  return monoFrame(`<path d="${HULL}" fill="#fbf8f0"/><g clip-path="url(#hull)">${parts}</g><path d="${HULL}" fill="none" stroke="${INK}" stroke-width="4"/>`);
}
const vberth = (y1 = 98, y2 = 292, label = 'Vorschiffskabine') =>
  `<path d="M200,${y1} L272,${y1 + 117} L292,${y2} L108,${y2} L128,${y1 + 117} Z" fill="${BERTH}" stroke="${INK}" stroke-width="2"/>` + T(200, (y1 + y2) / 2 + 45, label, 14);
const saloon = (y = 448, h = 232) =>
  berth(0, y, 120, h) + berth(280, y, 120, h) + T(84, y + h / 2, 'Salonbank Bb', 14, -90) + T(316, y + h / 2, 'Salonbank Stb', 14, 90) +
  R(158, y + 40, 84, h - 92, '#c9a878', 12, 2) + T(200, y + h / 2 - 6, 'Salontisch', 13, -90) + R(170, y + h - 40, 60, 34, 'none', 4, 2, '5 4') + T(200, y + h - 23, 'Bilge', 12);
const midRow = (y, h, left, right) =>
  `<rect x="0" y="${y}" width="170" height="${h}" fill="${left[1]}"/><rect x="230" y="${y}" width="170" height="${h}" fill="${right[1]}"/>` +
  L(0, y, 170, y) + L(230, y, 400, y) + L(170, y, 170, y + h) + L(230, y, 230, y + h) + L(0, y + h, 170, y + h) + L(230, y + h, 400, y + h) +
  T(112, y + h / 2, left[0], 13) + T(288, y + h / 2, right[0], 13);
const galleyNav = (y = 700) =>
  galley(0, y, 152, 110) + R(106, y + 6, 42, 44, '#fff', 4, 2) + T(127, y + 28, 'Kühlbox', 9.5) + T(120, y + 90, 'Pantry', 13) +
  `<rect x="262" y="${y + 4}" width="138" height="88" fill="${wood}" stroke="${INK}" stroke-width="2"/>` + T(318, y + 48, 'Navi-Tisch', 13) + stairs(172, y + 28, 56, 92);
function aft(y, cabins) {
  // cabins: ['Achterkabine Bb', 'Achterkabine Stb'] oder [Kabine, 'Stauraum']
  let s = L(0, y, 180, y) + L(220, y, 400, y) + L(200, y + 18, 200, 962);
  cabins.forEach((c, i) => {
    const x = i ? 210 : 30;
    if (c.startsWith('Stauraum')) s += R(x, y + 24, 160, 100, '#f6eedc', 8, 2, '6 4') + T(x + 80, y + 70, c, 12);
    else s += berth(x, y + 24, 160, 100) + T(x + 80, y + 70, c, 12);
  });
  return s;
}

const mono = {
  2: {
    title: 'Einrumpfer · 2 Kabinen', sub: 'typisch ca. 30–35 Fuß',
    deck: monoDeck({}),
    below: monoBelow(vberth() + midRow(310, 120, ['Nasszelle', wet], ['Schrank', wood]) + saloon() + galleyNav() + aft(832, ['Achterkabine', 'Stauraum Stb'])),
    deckSpots: [[200, 122, 'Ankerkasten'], [123, 862, 'Backskiste Bb'], [277, 862, 'Backskiste Stb'], [272, 945, 'Gaskasten']],
    belowSpots: [[200, 200, 'Vorschiffskabine (unter der Koje)'], [300, 345, 'Schrank'], [60, 500, 'Salonbank Bb'], [340, 500, 'Salonbank Stb'], [200, 660, 'Bilge'], [127, 728, 'Kühlbox'], [45, 778, 'Pantry-Schrank'], [330, 780, 'Navi-Tisch'], [110, 940, 'Achterkabine (unter der Koje)'], [290, 940, 'Stauraum Stb']],
  },
  3: {
    title: 'Einrumpfer · 3 Kabinen', sub: 'typisch ca. 34–40 Fuß',
    deck: monoDeck({}),
    below: monoBelow(vberth() + midRow(310, 120, ['Nasszelle', wet], ['Schrank', wood]) + saloon() + galleyNav() + aft(832, ['Achterkabine Bb', 'Achterkabine Stb'])),
    deckSpots: [[200, 122, 'Ankerkasten'], [123, 862, 'Backskiste Bb'], [277, 862, 'Backskiste Stb'], [272, 945, 'Gaskasten']],
    belowSpots: [[200, 200, 'Vorschiffskabine (unter der Koje)'], [300, 345, 'Schrank'], [60, 500, 'Salonbank Bb'], [340, 500, 'Salonbank Stb'], [200, 660, 'Bilge'], [127, 728, 'Kühlbox'], [45, 778, 'Pantry-Schrank'], [330, 780, 'Navi-Tisch'], [110, 940, 'Achterkabine Bb'], [290, 940, 'Achterkabine Stb']],
  },
  4: {
    title: 'Einrumpfer · 4 Kabinen', sub: 'typisch ca. 40–46 Fuß',
    deck: monoDeck({ big: true }),
    below: monoBelow(
      `<path d="M200,98 L272,215 L292,300 L108,300 L128,215 Z" fill="${BERTH}" stroke="${INK}" stroke-width="2"/>` + L(200, 120, 200, 300, 4) +
      T(165, 255, 'Vorkabine', 11) + T(165, 270, 'Bb', 11) + T(235, 255, 'Vorkabine', 11) + T(235, 270, 'Stb', 11) +
      midRow(310, 120, ['Nasszelle Bb', wet], ['Nasszelle Stb', wet]) + saloon() + galleyNav() + aft(832, ['Achterkabine Bb', 'Achterkabine Stb'])),
    deckSpots: [[200, 122, 'Ankerkasten'], [123, 862, 'Backskiste Bb'], [277, 862, 'Backskiste Stb'], [200, 878, 'Gaskasten']],
    belowSpots: [[160, 200, 'Vorkabine Bb (unter der Koje)'], [240, 200, 'Vorkabine Stb (unter der Koje)'], [60, 500, 'Salonbank Bb'], [340, 500, 'Salonbank Stb'], [200, 660, 'Bilge'], [127, 728, 'Kühlbox'], [45, 778, 'Pantry-Schrank'], [330, 780, 'Navi-Tisch'], [110, 940, 'Achterkabine Bb'], [290, 940, 'Achterkabine Stb']],
  },
  5: {
    title: 'Einrumpfer · 5–6 Kabinen', sub: 'große Charteryacht, ca. 46–52 Fuß',
    deck: monoDeck({ big: true }),
    below: monoBelow(
      `<path d="M200,60 L238,120 L162,120 Z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-dasharray="5 4"/>` + T(200, 140, 'Skipperkoje (6.)', 11) +
      `<path d="M200,155 L266,205 L292,290 L108,290 L134,205 Z" fill="${BERTH}" stroke="${INK}" stroke-width="2"/>` + T(200, 255, 'Vorschiffskabine', 13) +
      midRow(300, 140, ['Kabine Bb', BERTH], ['Kabine Stb', BERTH]) +
      saloon(458, 222) + galleyNav() + aft(832, ['Achterkabine Bb', 'Achterkabine Stb'])),
    deckSpots: [[200, 122, 'Ankerkasten'], [123, 862, 'Backskiste Bb'], [277, 862, 'Backskiste Stb'], [200, 878, 'Gaskasten']],
    belowSpots: [[200, 205, 'Vorschiffskabine'], [80, 335, 'Kabine Bb'], [320, 335, 'Kabine Stb'], [60, 500, 'Salonbank Bb'], [340, 500, 'Salonbank Stb'], [200, 660, 'Bilge'], [127, 728, 'Kühlbox'], [45, 778, 'Pantry-Schrank'], [330, 780, 'Navi-Tisch'], [110, 940, 'Achterkabine Bb'], [290, 940, 'Achterkabine Stb']],
  },
};

// ---------- Katamaran ----------
const HB = (x) => `M${x + 80},40 C${x + 130},120 ${x + 150},260 ${x + 150},520 L${x + 150},930 L${x + 10},930 L${x + 10},520 C${x + 10},260 ${x + 30},120 ${x + 80},40 Z`;
const HP = HB(30), HS = HB(410);
function catFrame(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 1000" font-family="system-ui, Roboto, Arial, sans-serif">
<defs><clipPath id="hp"><path d="${HP}"/></clipPath><clipPath id="hs"><path d="${HS}"/></clipPath></defs>
<rect width="600" height="1000" fill="#e8f1fa"/>${inner}
${T(300, 18, '▲ Bug', 14)}${T(300, 990, 'Heck', 13)}${T(14, 520, 'Bb', 15, -90)}${T(586, 520, 'Stb', 15, 90)}</svg>`;
}
function catDeck() {
  let s = `<rect x="150" y="300" width="300" height="630" fill="#f2ead8" stroke="${INK}" stroke-width="4"/>`;
  s += `<path d="${HP}" fill="#f2ead8" stroke="${INK}" stroke-width="4"/><path d="${HS}" fill="#f2ead8" stroke="${INK}" stroke-width="4"/>`;
  s += `<rect x="180" y="130" width="240" height="160" fill="url(#net)" stroke="${INK}" stroke-width="2" stroke-dasharray="6 4"/>`;
  s += T(300, 210, 'Netz (Trampolin)', 14);
  s += R(255, 290, 90, 34, '#fff', 6, 2) + T(300, 307, 'Ankerkasten', 11);
  s += R(80, 140, 60, 70, '#f6eedc', 8, 2) + T(110, 175, 'Bugstau', 11) + R(460, 140, 60, 70, '#f6eedc', 8, 2) + T(490, 175, 'Bugstau', 11);
  s += R(170, 340, 260, 330, '#fff', 24, 3) + `<circle cx="300" cy="360" r="11" fill="${INK}"/>` + T(300, 385, 'Mast', 13) + T(300, 500, 'Salondach', 18);
  s += R(330, 600, 90, 60, '#e0e6ee', 6, 2) + wheel(375, 630, 22);
  s += T(375, 588, 'Steuerstand', 11);
  s += R(170, 690, 260, 220, '#e0e6ee', 18, 3) + R(200, 720, 120, 70, '#c9a878', 8, 2) + T(260, 755, 'Cockpittisch', 12);
  s += R(180, 830, 240, 60, '#f6eedc', 10, 2) + T(285, 860, 'Cockpitbank / Stauraum', 12);
  s += R(350, 720, 60, 40, '#fff', 6, 2) + T(380, 740, 'Gas', 11);
  s += R(55, 780, 100, 110, '#f6eedc', 10, 2) + T(105, 815, 'Backskiste', 11) + T(105, 830, 'Bb', 11) + R(445, 780, 100, 110, '#f6eedc', 10, 2) + T(495, 815, 'Backskiste', 11) + T(495, 830, 'Stb', 11);
  s += R(40, 930, 140, 24, '#c9a878', 6, 2) + R(420, 930, 140, 24, '#c9a878', 6, 2) + T(110, 942, 'Stufen', 11) + T(490, 942, 'Stufen', 11);
  return catFrame(`<defs><pattern id="net" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0,0 L12,12 M12,0 L0,12" stroke="#8c7b58" stroke-width="1"/></pattern></defs>` + s);
}
function catBelow(six) {
  let s = `<rect x="150" y="320" width="300" height="420" fill="#fbf8f0" stroke="${INK}" stroke-width="4"/>`;
  s += `<path d="${HP}" fill="#fbf8f0"/><path d="${HS}" fill="#fbf8f0"/>`;
  const hull = (x0, id, side) => {
    let g = `<g clip-path="url(#${id})">`;
    const cab = (y, h, name) => `<rect x="${x0}" y="${y}" width="160" height="${h}" fill="${BERTH}" stroke="${INK}" stroke-width="2"/>` + T(x0 + 80, y === 40 ? y + h * 0.72 : y + h / 2, name, 12);
    const head = (y, h) => `<rect x="${x0}" y="${y}" width="160" height="${h}" fill="${wet}" stroke="${INK}" stroke-width="2"/>` + T(x0 + 80, y + h / 2, 'Nasszelle', 11);
    if (six) {
      g += cab(40, 220, `Bugkabine ${side}`) + head(260, 70) + cab(330, 190, `Mittelkabine ${side}`) + head(520, 70) + cab(590, 210, `Achterkabine ${side}`);
    } else {
      g += cab(40, 260, `Vorkabine ${side}`) + head(300, 90) + `<rect x="${x0}" y="390" width="160" height="160" fill="#f6eedc" stroke="${INK}" stroke-width="2"/>` + T(x0 + 80, 470, 'Gang / Schrank', 11) + cab(550, 240, `Achterkabine ${side}`);
    }
    g += `<rect x="${x0 + 30}" y="800" width="100" height="120" fill="#e3dccb" stroke="${INK}" stroke-width="2" stroke-dasharray="6 4"/>` + T(x0 + 80, 860, 'Motorraum', 11);
    return g + '</g>';
  };
  s += hull(30, 'hp', 'Bb') + hull(410, 'hs', 'Stb');
  s += `<path d="${HP}" fill="none" stroke="${INK}" stroke-width="4"/><path d="${HS}" fill="none" stroke="${INK}" stroke-width="4"/>`;
  s += T(300, 345, 'Salon (Brückendeck)', 14);
  s += berth(180, 370, 140, 60) + T(250, 400, 'Salonbank', 12) + R(200, 440, 100, 80, '#c9a878', 10, 2) + T(250, 480, 'Salontisch', 12);
  s += `<rect x="350" y="370" width="90" height="80" fill="${wood}" stroke="${INK}" stroke-width="2"/>` + T(395, 410, 'Navi-Tisch', 11);
  s += `<path d="M160,560 L330,560 L330,600 L200,600 L200,730 L160,730 Z" fill="${wood}" stroke="${INK}" stroke-width="2"/>` + C(185, 640, 10) + C(185, 670, 10) + T(265, 580, 'Pantry', 12);
  s += R(350, 600, 60, 70, '#fff', 4, 2) + T(380, 635, 'Kühl-', 10) + T(380, 648, 'schrank', 10);
  s += R(230, 630, 90, 30, 'none', 4, 2, '5 4') + T(275, 645, 'Bodenfach', 10);
  s += R(250, 740, 100, 22, '#e6d8b9', 4, 2) + T(300, 751, 'Tür zum Cockpit', 10);
  return catFrame(s);
}
const cat = {
  c4: {
    title: 'Katamaran · 4 Kabinen', sub: 'typisch ca. 38–42 Fuß',
    deck: catDeck(), below: catBelow(false),
    deckSpots: [[300, 270, 'Ankerkasten'], [110, 150, 'Bugstauraum Bb'], [490, 150, 'Bugstauraum Stb'], [105, 865, 'Backskiste Bb'], [495, 865, 'Backskiste Stb'], [400, 860, 'Cockpitbank'], [380, 712, 'Gaskasten']],
    belowSpots: [[110, 200, 'Vorkabine Bb'], [490, 200, 'Vorkabine Stb'], [110, 640, 'Achterkabine Bb'], [490, 640, 'Achterkabine Stb'], [215, 395, 'Salonbank'], [380, 600, 'Kühlschrank'], [180, 710, 'Pantry-Schrank'], [275, 640, 'Bodenfach'], [395, 410, 'Navi-Tisch']],
  },
  c6: {
    title: 'Katamaran · 6 Kabinen', sub: 'typisch ca. 44–50 Fuß',
    deck: catDeck(), below: catBelow(true),
    deckSpots: [[300, 270, 'Ankerkasten'], [110, 150, 'Bugstauraum Bb'], [490, 150, 'Bugstauraum Stb'], [105, 865, 'Backskiste Bb'], [495, 865, 'Backskiste Stb'], [400, 860, 'Cockpitbank'], [380, 712, 'Gaskasten']],
    belowSpots: [[110, 150, 'Bugkabine Bb'], [490, 150, 'Bugkabine Stb'], [110, 390, 'Mittelkabine Bb'], [490, 390, 'Mittelkabine Stb'], [110, 660, 'Achterkabine Bb'], [490, 660, 'Achterkabine Stb'], [215, 395, 'Salonbank'], [380, 600, 'Kühlschrank'], [180, 710, 'Pantry-Schrank'], [275, 640, 'Bodenfach']],
  },
};

// SVG-Größe festlegen (für das <img> im Plan) und die Vorlagen-Liste bauen
const sized = (svg) => {
  const w = Number(svg.match(/viewBox="0 0 (\d+) /)[1]);
  return { svg: svg.replace('<svg ', `<svg width="${w * SCALE}" height="${1000 * SCALE}" `), w: w * SCALE, h: 1000 * SCALE, vw: w };
};
const clean = (name) => name.replace(/ \(unter der Koje\)$/, '');
const spotsOf = (list, vw) => list.map(([x, y, name]) => ({ x: x / vw, y: y / 1000, name: clean(name) }));

const ALL = [['m2', mono[2]], ['m3', mono[3]], ['m4', mono[4]], ['m5', mono[5]], ['c4', cat.c4], ['c6', cat.c6]];

/** [{ id, title, sub, levels: [{ name, svg, w, h, spots: [{x, y, name}] }] }] – Bilder werden erst beim Aufruf gebaut. */
export function yachtTemplates() {
  return ALL.map(([id, v]) => {
    const deck = sized(v.deck);
    const below = sized(v.below);
    return {
      id,
      title: v.title,
      sub: v.sub,
      levels: [
        { name: 'Deck', svg: deck.svg, w: deck.w, h: deck.h, spots: spotsOf(v.deckSpots, deck.vw) },
        { name: 'Unterdeck', svg: below.svg, w: below.w, h: below.h, spots: spotsOf(v.belowSpots, below.vw) },
      ],
    };
  });
}
