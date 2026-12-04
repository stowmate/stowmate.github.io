// Bilder vor dem Speichern verkleinern (Canvas, kein Fremdcode).
// Ergebnis: { image: { type, data: ArrayBuffer }, w, h }

export const PLAN_MAX = 2000; // längste Kante eines Plans in Pixeln
export const PLAN_QUALITY = 0.82;
export const PHOTO_MAX = 1000; // Fotos von Stauplätzen
export const PHOTO_QUALITY = 0.75;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild nicht lesbar'));
    img.src = url;
  });
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const free = (c) => {
  // iOS gibt Canvas-Speicher sonst spät frei
  c.width = 0;
  c.height = 0;
};

export async function resizeImage(file, maxSide, quality) {
  const url = URL.createObjectURL(file);
  try {
    // Moderne Browser berücksichtigen die EXIF-Drehung beim Zeichnen automatisch.
    const img = await loadImage(url);
    const sw = img.naturalWidth;
    const sh = img.naturalHeight;
    if (!sw || !sh) throw new Error('Bild nicht lesbar');
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));

    // Schrittweise halbieren: deutlich schärfer, weil Safari die Glättung sonst grob macht.
    let source = img;
    let cw = sw;
    let ch = sh;
    const temps = [];
    while (cw > tw * 2) {
      cw = Math.round(cw / 2);
      ch = Math.round(ch / 2);
      const c = canvas(cw, ch);
      c.getContext('2d').drawImage(source, 0, 0, cw, ch);
      temps.push(c);
      source = c;
    }

    const out = canvas(tw, th);
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff'; // transparente PNGs auf Weiß
    ctx.fillRect(0, 0, tw, th);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, tw, th);
    temps.forEach(free);

    const blob = await new Promise((resolve, reject) =>
      out.toBlob((b) => (b ? resolve(b) : reject(new Error('Kodieren fehlgeschlagen'))), 'image/jpeg', quality),
    );
    free(out);
    const data = await blob.arrayBuffer();
    return { image: { type: 'image/jpeg', data }, w: tw, h: th };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function svgImage(svg) {
  return { type: 'image/svg+xml', data: new TextEncoder().encode(svg).buffer };
}
