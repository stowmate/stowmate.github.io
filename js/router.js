// Hash-Router (#/t/<id>/shop …) – funktioniert in jedem Unterverzeichnis.
import { closeAllModals, takeImageUrls, h } from './ui.js';
import { t } from './i18n/index.js';

const LAST_TRIP = 'stowmate.lastTrip';
const routes = [];
let current = null;
let seq = 0;
let lastDepth = -1;

export function route(pattern, view) {
  const keys = [];
  const re = new RegExp(
    '^' +
      pattern.replace(/:(\w+)/g, (_, k) => {
        keys.push(k);
        return '([^/]+)';
      }) +
      '/?$',
  );
  routes.push({ re, keys, view });
}

export function navigate(hash, { replace = false } = {}) {
  if (replace) location.replace(hash);
  else location.hash = hash;
}

/** „Hoch“-Navigation: zurück, wenn wir aus der App kamen, sonst zur Elternseite springen. */
export function goBack(fallback) {
  if ((history.state?.depth ?? 0) > 0) history.back();
  else navigate(fallback, { replace: true });
}

/** Aktuelle Seite neu aufbauen (z. B. nach dem Zusammenführen). */
export const refresh = () => render();

export function start() {
  window.addEventListener('hashchange', render);
  render();
}

async function render() {
  const path = location.hash.slice(1);
  if (!path) {
    const last = localStorage.getItem(LAST_TRIP);
    navigate(last ? `#/t/${last}` : '#/', { replace: true });
    return;
  }
  // Tiefe im Verlauf merken, damit "Zurück" weiß, ob es eine Seite davor gibt
  if (history.state?.depth == null) {
    history.replaceState({ ...(history.state || {}), depth: lastDepth + 1 }, '');
  }
  lastDepth = history.state.depth;

  const my = ++seq;
  closeAllModals();
  const release = takeImageUrls();

  const r = routes.find((x) => x.re.test(path));
  if (!r) {
    navigate('#/', { replace: true });
    return;
  }
  const m = r.re.exec(path);
  const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));

  let view;
  try {
    view = await r.view(params);
  } catch (e) {
    console.error(e);
    view = { el: h('div', { class: 'screen error-screen' }, h('p', null, t('common.error')), h('pre', null, String(e))) };
  }
  if (my !== seq) {
    view?.destroy?.();
    return;
  }
  if (!view) return; // View hat selbst umgeleitet

  current?.destroy?.();
  current = view;
  document.getElementById('app').replaceChildren(view.el);
  release();
  view.mounted?.();
}
