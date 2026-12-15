// Versionsanzeige der App. Einzige Quelle ist VERSION in sw.js
// (Datum und Uhrzeit, z. B. '2026-12-15 10:27'): Der laufende Service Worker
// meldet sie auf Nachfrage. Ohne Service Worker (z. B. lokal über http) wird
// sw.js gelesen. Ergebnis: z. B. '15.12.2026, 10:27 Uhr' oder null.
export async function appVersion() {
  const raw = await readVersion();
  const m = raw?.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}, ${m[4]} Uhr` : raw;
}

async function readVersion() {
  const ctrl = navigator.serviceWorker?.controller;
  if (ctrl) {
    const v = await new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => resolve(e.data);
      ctrl.postMessage('version', [ch.port2]);
      setTimeout(() => resolve(null), 2000);
    });
    if (v) return v;
  }
  try {
    const src = await (await fetch('sw.js', { cache: 'no-store' })).text();
    return src.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  } catch {
    return null;
  }
}
