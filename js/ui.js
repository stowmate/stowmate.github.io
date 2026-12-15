// UI-Bausteine: DOM-Helfer, Icons, Bottom-Sheets/Dialoge, Toasts, Dateiauswahl.
import { t } from './i18n/index.js';

// ---------------------------------------------------------------- DOM

/** h('button', { class: 'btn', onclick }, 'Text', kind, [kinder]) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : String(c));
  }
}

// ---------------------------------------------------------------- Icons (eigene, 24×24, Strich)

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  menu: '<circle cx="12" cy="5" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.6-4.6"/>',
  camera: '<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.8l1.7-2.5h6L16.7 7h2.8A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 6.5l3 3"/>',
  move: '<path d="M12 3v18M3 12h18M12 3L9 6M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  cart: '<path d="M3 4h2.2l2.3 11h10.8L21 7.5H6.4"/><circle cx="9.5" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
  share: '<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M5 12v8h14v-8"/>',
  print: '<path d="M7 9V3h10v6M7 18H4v-8h16v8h-3"/><path d="M7 14h10v7H7z"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 8"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
  upload: '<path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 20h14"/>',
  home: '<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10v10h13V10"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 20h1M20 14v1"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
};

export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.className = `icon ${cls}`.trim();
  span.setAttribute('aria-hidden', 'true');
  // statische, eigene SVG-Strings – keine Nutzerdaten
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return span;
}

// ---------------------------------------------------------------- Sichtbarer Bereich (Tastatur!)

/** Hält --app-h / --vv-top auf dem sichtbaren Bereich, damit die Tastatur nichts verdeckt. */
export function initViewport() {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const update = () => {
    if (vv && vv.scale > 1.01) return; // Seite gezoomt: Layout nicht anfassen
    root.style.setProperty('--app-h', `${vv ? vv.height : window.innerHeight}px`);
    root.style.setProperty('--vv-top', `${vv ? vv.offsetTop : 0}px`);
  };
  update();
  vv?.addEventListener('resize', update);
  vv?.addEventListener('scroll', update);
  window.addEventListener('resize', update);
  // iOS: Seite nach dem Schließen der Tastatur zurück an den Anfang
  window.addEventListener('focusout', () => setTimeout(() => window.scrollTo(0, 0), 50));
}

// ---------------------------------------------------------------- Modale Sheets
// Jedes offene Sheet bekommt einen History-Eintrag: Die Zurück-Taste (Android)
// schließt so das Sheet statt die Seite zu verlassen.

const stack = [];

window.addEventListener('popstate', () => {
  const top = stack.pop();
  if (top) top._destroy();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close();
});

/**
 * Öffnet ein Bottom-Sheet.
 * @returns {{panel, body, close: () => Promise<void>, closed: Promise<void>}}
 */
export function openModal({ title, head, content, className = '', label }) {
  const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('common.close') }, icon('close'));
  const headEl = head || (title != null ? h('div', { class: 'panel-head' }, h('h2', null, title), closeBtn) : null);
  const body = h('div', { class: 'panel-body' }, content);
  const panel = h(
    'div',
    { class: `panel ${className}`.trim(), role: 'dialog', 'aria-modal': 'true', 'aria-label': label || title || '' },
    headEl,
    body,
  );
  const overlay = h('div', { class: 'overlay' }, panel);
  const prevFocus = document.activeElement;

  let resolveClosed;
  const closed = new Promise((r) => (resolveClosed = r));
  const m = {
    panel,
    body,
    overlay,
    closed,
    open: true,
    close() {
      if (!m.open) return closed;
      if (stack[stack.length - 1] === m) history.back();
      else {
        const i = stack.indexOf(m);
        if (i >= 0) stack.splice(i, 1);
        m._destroy();
      }
      return closed;
    },
    _destroy() {
      if (!m.open) return;
      m.open = false;
      overlay.remove();
      // Fokus zurückgeben (Tastaturbedienung), aber nie in ein Textfeld – sonst springt die Handy-Tastatur auf
      if (prevFocus && document.contains(prevFocus) && !stack.length && !prevFocus.matches('input, textarea')) {
        prevFocus.focus?.({ preventScroll: true });
      }
      resolveClosed();
    },
  };

  closeBtn.addEventListener('click', () => m.close());
  // Schließen beim Tippen neben das Sheet (nur wenn auch dort begonnen)
  let downOnOverlay = false;
  overlay.addEventListener('pointerdown', (e) => (downOnOverlay = e.target === overlay));
  overlay.addEventListener('click', (e) => {
    if (downOnOverlay && e.target === overlay) m.close();
  });

  document.body.append(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  stack.push(m);
  history.pushState({ ...(history.state || {}), modal: true }, '');
  return m;
}

/** Beim Seitenwechsel: alles schließen, ohne die History anzufassen. */
export function closeAllModals() {
  while (stack.length) stack.pop()._destroy();
}

/** buttons: [{ id, label, kind: 'primary' | 'danger' | ... }] → Promise<id | null> */
export function confirmDialog({ title, message, buttons }) {
  let result = null;
  const btns = buttons.map((b) =>
    h(
      'button',
      {
        type: 'button',
        class: `btn block ${b.kind || ''}`,
        onclick: () => {
          result = b.id;
          m.close();
        },
      },
      b.label,
    ),
  );
  const m = openModal({
    title,
    className: 'dialog',
    content: [message ? h('p', { class: 'dialog-msg' }, message) : null, h('div', { class: 'dialog-actions' }, btns)],
  });
  btns[0]?.focus({ preventScroll: true });
  return m.closed.then(() => result);
}

/** Eingabe mit optionalen Vorschlägen → Promise<string | null> (null = abgebrochen) */
export function promptDialog({ title, label, value = '', placeholder = '', suggestions = [], okLabel, maxLength = 60 }) {
  let result = null;
  const input = h('input', {
    type: 'text',
    class: 'text-input',
    value,
    placeholder,
    maxlength: String(maxLength),
    autocomplete: 'off',
    enterkeyhint: 'done',
    'aria-label': label || title,
  });
  const form = h(
    'form',
    {
      class: 'prompt-form',
      onsubmit: (e) => {
        e.preventDefault();
        result = input.value.trim();
        m.close();
      },
    },
    label ? h('label', { class: 'field-label' }, label) : null,
    input,
    suggestions.length
      ? h(
          'div',
          { class: 'chips' }, // eine wischbare Zeile – hält das Sheet niedrig
          suggestions.map((s) =>
            h(
              'button',
              {
                type: 'button',
                class: 'chip',
                onclick: () => {
                  input.value = s;
                  input.focus();
                },
              },
              s,
            ),
          ),
        )
      : null,
    h(
      'div',
      { class: 'dialog-actions' },
      h('button', { type: 'submit', class: 'btn primary block' }, okLabel || t('common.ok')),
      h('button', { type: 'button', class: 'btn block', onclick: () => m.close() }, t('common.cancel')),
    ),
  );
  const m = openModal({ title, content: form, className: 'dialog' });
  input.focus({ preventScroll: true });
  if (value) input.select();
  return m.closed.then(() => result);
}

/** Text zum Kopieren anzeigen, falls Teilen/Zwischenablage fehlt. */
export function showText(title, text) {
  const area = h('textarea', { class: 'text-area', rows: '10', readonly: true });
  area.value = text;
  openModal({ title, className: 'dialog', content: [h('p', { class: 'muted' }, t('common.copyHint')), area] });
  area.select();
}

// ---------------------------------------------------------------- Toast & Warten

let toastEl = null;
let toastTimer = null;

export function toast(message, { actionLabel, onAction, duration } = {}) {
  toastEl?.remove();
  clearTimeout(toastTimer);
  const el = h(
    'div',
    { class: 'toast', role: 'status' },
    h('span', null, message),
    actionLabel
      ? h(
          'button',
          {
            type: 'button',
            class: 'toast-btn',
            onclick: () => {
              el.remove();
              onAction?.();
            },
          },
          actionLabel,
        )
      : null,
  );
  document.body.append(el);
  toastEl = el;
  toastTimer = setTimeout(() => el.remove(), duration || (actionLabel ? 5000 : 2600));
}

/** Zeigt einen Warte-Hinweis, solange fn läuft (erst nach 150 ms, sonst flackert es). */
export async function busy(label, fn) {
  const el = h('div', { class: 'busy', role: 'alert' }, h('div', { class: 'busy-box' }, h('div', { class: 'spinner' }), label));
  const timer = setTimeout(() => document.body.append(el), 150);
  try {
    return await fn();
  } finally {
    clearTimeout(timer);
    el.remove();
  }
}

// ---------------------------------------------------------------- Dateien & Bilder

/** Muss direkt aus einem Klick aufgerufen werden (Browser-Vorgabe). → Promise<File | null> */
export function pickFile({ accept } = {}) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, class: 'hidden-input', tabindex: '-1' });
    let finished = false;
    const finish = (file) => {
      if (finished) return;
      finished = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => finish(input.files?.[0] || null));
    input.addEventListener('cancel', () => finish(null));
    document.body.append(input);
    input.click();
  });
}

// Objekt-URLs für gespeicherte Bilder; werden beim Seitenwechsel freigegeben.
let urls = new Map();

export function imageUrl(img) {
  if (!img) return '';
  let u = urls.get(img);
  if (!u) {
    u = URL.createObjectURL(new Blob([img.data], { type: img.type }));
    urls.set(img, u);
  }
  return u;
}

/** Übernimmt die bisherigen URLs (zum späteren Freigeben) und beginnt neu. */
export function takeImageUrls() {
  const old = urls;
  urls = new Map();
  return () => old.forEach((u) => URL.revokeObjectURL(u));
}
