// Stauplatz-Sheet: Inhalt ansehen, leer markieren, Sachen per Kachel oder Freitext
// hinzufügen (mehrere nacheinander, das Sheet bleibt offen), Foto, umbenennen, löschen.
import { h, icon, openModal, confirmDialog, promptDialog, toast, pickFile, busy, imageUrl } from '../ui.js';
import { t } from '../i18n/index.js';
import { categories, lookupItem, emojiFor, catalogNames, isSafety, safetyCat } from '../catalog.js';
import { resizeImage, PHOTO_MAX, PHOTO_QUALITY } from '../images.js';
import { norm } from '../util.js';

const CAT_KEY = 'stowmate.cat';

export function openSpotSheet({ model, spotId, onChange, onMove }) {
  const spot = model.spot(spotId);
  if (!spot) return;
  const cats = categories();
  let catId = sessionStorage.getItem(CAT_KEY);
  if (!cats.some((c) => c.id === catId)) catId = cats[0].id;
  const adding = new Set(); // gegen doppeltes Antippen

  // ------------------------------------------------------------ Aufbau

  const nameEl = h('h2', null, spot.name);
  const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('common.close') }, icon('close'));
  const head = h('div', { class: 'panel-head' }, h('span', { class: 'dot big' }, String(spot.no)), nameEl, closeBtn);

  const action = (ic, label, fn, cls = '') =>
    h('button', { type: 'button', class: `spot-action ${cls}`.trim(), onclick: fn }, icon(ic), h('span', null, label));
  const actions = h(
    'div',
    { class: 'spot-actions' },
    action('edit', t('common.rename'), rename),
    action('camera', t('spot.photo'), photo),
    action('move', t('spot.move'), move),
    action('trash', t('common.delete'), remove, 'danger'),
  );

  const photoBox = h('div', { class: 'spot-photo' });
  const countEl = h('span', { class: 'count' });
  const list = h('ul', { class: 'items' });

  const input = h('input', {
    type: 'text',
    class: 'text-input add-input',
    placeholder: t('spot.addPlaceholder'),
    'aria-label': t('spot.addPlaceholder'),
    list: 'stowmate-names',
    autocomplete: 'off',
    enterkeyhint: 'done',
    maxlength: '60',
  });
  const known = [...new Set([...catalogNames(), ...model.items.map((i) => i.name)])];
  const addForm = h(
    'form',
    {
      class: 'add-form',
      onsubmit: (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (!v) return;
        input.value = '';
        add(v, lookupItem(v)?.cat ?? null); // Tastatur bleibt offen für die nächste Sache
      },
    },
    input,
    h('button', { type: 'submit', class: 'btn primary add-btn', 'aria-label': t('common.add') }, icon('plus')),
    h('datalist', { id: 'stowmate-names' }, known.map((n) => h('option', { value: n }))),
  );
  const chips = h('div', { class: 'chips', role: 'tablist' });
  const tiles = h('div', { class: 'tiles' });

  const content = h(
    'div',
    { class: 'spot-sheet' },
    actions,
    photoBox,
    h('h3', { class: 'section-title' }, t('spot.contents'), ' ', countEl),
    list,
    h('h3', { class: 'section-title' }, t('spot.addTitle')),
    addForm,
    chips,
    tiles,
  );

  const m = openModal({ head, content, className: 'tall', label: t('plan.spotLabel', { no: spot.no, name: spot.name }) });
  closeBtn.addEventListener('click', () => m.close());

  // ------------------------------------------------------------ Darstellung

  function renderPhoto() {
    photoBox.hidden = !spot.photo;
    photoBox.replaceChildren(
      spot.photo
        ? h('button', { type: 'button', class: 'photo-thumb', 'aria-label': t('spot.photoTitle', { no: spot.no }), onclick: openPhoto },
            h('img', { src: imageUrl(spot.photo), alt: '' }))
        : '',
    );
  }

  function renderList() {
    const items = model.itemsAt(spot.id);
    countEl.textContent = items.length ? `(${items.length})` : '';
    list.replaceChildren(...(items.length ? items.map(itemRow) : [h('li', { class: 'items-empty' }, t('spot.nothing'))]));
  }

  function itemRow(item) {
    const safe = isSafety(item);
    return h(
      'li',
      { class: `item-row${item.empty ? ' is-empty' : ''}${safe ? ' is-safety' : ''}`, dataset: { id: item.id } },
      h('span', { class: 'emoji', 'aria-hidden': 'true' }, emojiFor(item)),
      h('span', { class: 'name' }, item.name),
      h(
        'button',
        {
          type: 'button',
          class: 'safe-toggle',
          'aria-pressed': String(safe),
          'aria-label': t('spot.safetyLabel', { name: item.name }),
          title: t('spot.safetyLabel', { name: item.name }),
          onclick: async () => {
            await model.updateItem(item, { cat: safetyCat(item, !safe) });
            renderList();
            onChange();
            toast(t(safe ? 'spot.safetyOff' : 'spot.safetyOn', { name: item.name }));
          },
        },
        '🛟',
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'pill',
          'aria-pressed': String(!!item.empty),
          'aria-label': t('spot.emptyLabel', { name: item.name }),
          onclick: async () => {
            await model.updateItem(item, { empty: !item.empty });
            renderList();
            onChange();
          },
        },
        t('spot.empty'),
      ),
      h('button', { type: 'button', class: 'icon-btn del', 'aria-label': t('spot.removeItem', { name: item.name }), onclick: () => removeItem(item) }, icon('close')),
    );
  }

  function renderChips() {
    chips.replaceChildren(
      ...cats.map((c) =>
        h(
          'button',
          {
            type: 'button',
            class: 'chip',
            role: 'tab',
            'aria-selected': String(c.id === catId),
            onclick: () => {
              catId = c.id;
              sessionStorage.setItem(CAT_KEY, catId);
              renderChips();
              renderTiles();
            },
          },
          `${c.icon} ${c.name}`,
        ),
      ),
    );
  }

  function renderTiles() {
    const cat = cats.find((c) => c.id === catId);
    const present = new Map(model.itemsAt(spot.id).map((i) => [norm(i.name), i]));
    tiles.replaceChildren(
      ...cat.items.map(([name, emoji]) => {
        const item = present.get(norm(name));
        const cls = item ? (item.empty ? ' present is-empty' : ' present') : '';
        return h(
          'button',
          { type: 'button', class: `tile${cls}`, 'aria-pressed': String(!!item), onclick: () => add(name, cat.id) },
          h('span', { class: 'emoji', 'aria-hidden': 'true' }, emoji),
          h('span', { class: 'tile-name' }, name),
        );
      }),
    );
  }

  /** Liste wächst oben – Kacheln sollen unter dem Daumen bleiben. */
  function keepTilesInPlace(listHeightBefore) {
    const delta = list.offsetHeight - listHeightBefore;
    if (delta) m.body.scrollTop += delta;
  }

  function flashRow(itemId) {
    const row = list.querySelector(`[data-id="${CSS.escape(itemId)}"]`);
    if (!row) return;
    row.classList.remove('flash');
    void row.offsetWidth; // Animation neu starten
    row.classList.add('flash');
  }

  // ------------------------------------------------------------ Aktionen

  async function add(name, cat) {
    const key = norm(name);
    if (adding.has(key)) return;
    const existing = model.itemsAt(spot.id).find((i) => norm(i.name) === key);
    if (existing) {
      if (existing.empty) {
        // Leer markiert und wieder eingeräumt
        await model.updateItem(existing, { empty: false });
        renderList();
        renderTiles();
        onChange();
        toast(t('spot.backOnBoard', { name: existing.name }));
      } else {
        toast(t('spot.already', { name: existing.name }));
      }
      flashRow(existing.id);
      return;
    }
    adding.add(key);
    try {
      const before = list.offsetHeight;
      const item = await model.addItem(spot.id, name, cat);
      renderList();
      keepTilesInPlace(before);
      renderTiles();
      flashRow(item.id);
      onChange();
    } finally {
      adding.delete(key);
    }
  }

  async function removeItem(item) {
    const before = list.offsetHeight;
    await model.deleteItem(item);
    renderList();
    keepTilesInPlace(before);
    renderTiles();
    onChange();
    toast(t('spot.removed', { name: item.name }), {
      actionLabel: t('common.undo'),
      onAction: async () => {
        await model.restoreItem(item);
        renderList();
        renderTiles();
        onChange();
      },
    });
  }

  async function rename() {
    const name = await promptDialog({
      title: t('spot.renameTitle'),
      label: t('spot.name'),
      value: spot.name,
      suggestions: t('spot.suggestions'),
      okLabel: t('common.save'),
    });
    if (!name) return;
    await model.updateSpot(spot, { name });
    nameEl.textContent = name;
    onChange();
  }

  function photo() {
    if (spot.photo) openPhoto();
    else choosePhoto();
  }

  /** Direkt aus dem Klick aufrufen (Dateiauswahl). */
  function choosePhoto(after) {
    pickFile({ accept: 'image/*' }).then(async (file) => {
      if (!file) return;
      try {
        const res = await busy(t('level.processing'), () => resizeImage(file, PHOTO_MAX, PHOTO_QUALITY));
        await model.updateSpot(spot, { photo: res.image });
        renderPhoto();
        onChange();
        after?.();
      } catch (e) {
        console.error(e);
        toast(t('level.imageError'));
      }
    });
  }

  function openPhoto() {
    const lb = openModal({
      title: t('spot.photoTitle', { no: spot.no }),
      className: 'lightbox',
      content: [
        h('img', { class: 'lightbox-img', src: imageUrl(spot.photo), alt: spot.name }),
        h(
          'div',
          { class: 'dialog-actions row' },
          h('button', { type: 'button', class: 'btn', onclick: () => choosePhoto(() => lb.close()) }, icon('camera'), t('spot.replacePhoto')),
          h(
            'button',
            {
              type: 'button',
              class: 'btn danger',
              onclick: async () => {
                await model.updateSpot(spot, { photo: null });
                renderPhoto();
                onChange();
                lb.close();
              },
            },
            icon('trash'),
            t('spot.deletePhoto'),
          ),
        ),
      ],
    });
  }

  async function move() {
    await m.close();
    onMove(spot);
  }

  async function remove() {
    const n = model.itemsAt(spot.id).length;
    const choice = await confirmDialog({
      title: t('spot.deleteTitle'),
      message: t('spot.deleteConfirm', { no: spot.no, name: spot.name, items: t('count.items', { n }) }),
      buttons: [
        { id: 'delete', label: t('common.delete'), kind: 'danger solid' },
        { id: 'cancel', label: t('common.cancel') },
      ],
    });
    if (choice !== 'delete') return;
    await model.deleteSpot(spot);
    await m.close();
    onChange();
    toast(t('spot.deleted', { no: spot.no }));
  }

  // ------------------------------------------------------------ Start

  renderPhoto();
  renderList();
  renderChips();
  renderTiles();
  const sel = chips.querySelector('[aria-selected="true"]');
  if (sel) chips.scrollLeft = Math.max(0, sel.offsetLeft - 16);
}
