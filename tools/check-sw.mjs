// Prüft, ob jede App-Datei im Offline-Cache des Service Workers steht.
//   node tools/check-sw.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sw = readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const listed = new Set([...sw.matchAll(/^\s*'([^']+)',?$/gm)].map((m) => m[1]));

const files = ['index.html', 'manifest.webmanifest'];
const walk = (dir) => {
  for (const f of readdirSync(path.join(ROOT, dir))) {
    const rel = `${dir}/${f}`;
    if (statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
    else files.push(rel);
  }
};
['css', 'js', 'icons'].forEach(walk);

const version = sw.match(/const VERSION = '([^']*)';/)?.[1];
const badVersion = !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(version ?? '');
if (badVersion) console.log(`VERSION in sw.js hat nicht das Format JJJJ-MM-TT HH:MM: ${version}\n  (node tools/bump-version.mjs setzt sie)`);

const missing = files.filter((f) => !listed.has(f));
const extra = [...listed].filter((f) => f !== './' && !files.includes(f));
if (missing.length) console.log('Fehlt in sw.js ASSETS:\n  ' + missing.join('\n  '));
if (extra.length) console.log('In ASSETS, aber Datei fehlt:\n  ' + extra.join('\n  '));
if (!missing.length && !extra.length && !badVersion) console.log(`OK – Version ${version}, alle ${files.length} Dateien stehen im Offline-Cache.`);
process.exitCode = missing.length || extra.length || badVersion ? 1 : 0;
