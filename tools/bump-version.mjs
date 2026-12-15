// Setzt VERSION in sw.js auf Datum und Uhrzeit jetzt (deutsche Zeit).
//   node tools/bump-version.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'sw.js');
const parts = Object.fromEntries(
  new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((p) => [p.type, p.value]),
);
const version = `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
const src = readFileSync(file, 'utf8');
if (!/const VERSION = '[^']*';/.test(src)) throw new Error('VERSION in sw.js nicht gefunden');
writeFileSync(file, src.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`));
console.log(`VERSION = '${version}'`);
