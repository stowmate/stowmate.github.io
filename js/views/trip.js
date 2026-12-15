// Hauptansicht eines Törns: Ebenen-Reiter, Plan, Suche unten (Daumenbereich).
import { h, icon, openModal, confirmDialog, promptDialog, toast, imageUrl } from '../ui.js';
import { t } from '../i18n/index.js';
import { TripModel, deleteTrip } from '../model.js';
import { PlanView } from '../planview.js';
import { openSpotSheet } from './spotsheet.js';
import { searchTrip } from '../search.js';
import { levelAddButtons } from '../levelactions.js';
import { navigate, goBack } from '../router.js';
import { debounce, norm } from '../util.js';
import { emojiFor, isSafety, safetyRank } from '../catalog.js';
import { openExport } from '../transfer.js';
import { openQrSend, openQrReceive } from '../qrtransfer.js';

const LAST_TRIP = 'stowmate.lastTrip';
const LABELS = 'stowmate.labels';
const levelKey = (id) => `stowmate.level.${id}`;
const MAX_RESULTS = 60;

export async function tripView({ id }) {
  const model = await TripModel.load(id);
  if (!model) {
    localStorage.removeItem(LAST_TRIP);
    toast(t('trip.notFound'));
    navigate('#/', { replace: true });
    return null;
  }
  localStorage.setItem(LAST_TRIP, id);

  const state = {
    levelId: null,
    query: '',
    results: [],
    showResults: false,
    picked: null,
    moving: null,
    safety: null, // Name (normalisiert) der Sicherheitssache, deren Plätze gerade blinken
    labels: localStorage.getItem(LABELS) !== 'off',
  };

  // ------------------------------------------------------------ Gerüst

  const titleEl = h('h1', null, model.trip.name);
  const subEl = h('div', { class: 'sub' });
  const header = h(
    'header',
    { class: 'topbar' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('trip.menu.home'), onclick: () => goBack('#/') }, icon('home')),
    h('div', { class: 'titles' }, titleEl, subEl),
    h(
      'button',
      { type: 'button', class: 'icon-btn safety-btn', 'aria-label': t('safety.button'), title: t('safety.button'), onclick: openSafety },
      h('span', { 'aria-hidden': 'true' }, '🛟'),
    ),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('trip.menu.title'), onclick: openMenu }, icon('menu')),
  );
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const planWrap = h('div', { class: 'plan-wrap' });
  const results = h('div', { class: 'results', hidden: true, role: 'listbox', 'aria-label': t('search.label') });

  const input = h('input', {
    type: 'search',
    class: 'search-input',
    placeholder: t('search.placeholder'),
    'aria-label': t('search.label'),
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'search',
  });
  const clearBtn = h('button', { type: 'button', class: 'icon-btn clear-btn', 'aria-label': t('search.clear'), hidden: true, onclick: clearSearch }, icon('close'));
  const cartBadge = h('span', { class: 'badge', hidden: true });
  const cartBtn = h(
    'button',
    { type: 'button', class: 'icon-btn cart-btn', 'aria-label': t('shop.title'), onclick: () => navigate(`#/t/${id}/shop`) },
    icon('cart'),
    cartBadge,
  );
  const searchForm = h(
    'form',
    {
      class: 'search',
      role: 'search',
      onsubmit: (e) => {
        e.preventDefault();
        if (state.results[0]) pick(state.results[0]);
        else input.blur();
      },
    },
    icon('search'),
    input,
    clearBtn,
  );
  const bottom = h('div', { class: 'bottombar' }, searchForm, cartBtn);
  const el = h('div', { class: 'screen trip' }, header, tabs, planWrap, results, bottom);

  // ------------------------------------------------------------ Plan

  const plan = new PlanView({
    spotLabel: (s) => `${t('plan.spotLabel', { no: s.no, name: s.name })}${safetySpotIds().has(s.id) ? ` (${t('safety.title')})` : ''}`,
    spotClass: (s) => (safetySpotIds().has(s.id) ? 'safety' : ''),
    onTapEmpty: (x, y) => {
      if (!results.hidden) return hideResults(); // erst die Trefferliste schließen
      if (state.safety && !state.query) return endSafety(); // erst das Blinken beenden
      if (state.moving) finishMove(x, y);
      else createSpot(x, y);
    },
    onTapSpot: (spotId) => {
      if (state.moving) return;
      if (model.spot(spotId)) openSpot(spotId);
    },
    onDragSpot: async (spotId, x, y) => {
      const spot = model.spot(spotId);
      if (!spot) return;
      await model.updateSpot(spot, { x, y });
      toast(t('plan.moveDone'));
    },
  });
  plan.setLabels(state.labels);

  const hint = h('div', { class: 'plan-hint', hidden: true }, t('plan.tapHint'));
  const moveBar = h('div', { class: 'move-bar', hidden: true });
  const safetyText = h('span');
  const safetyBar = h(
    'div',
    { class: 'move-bar safety-bar', hidden: true },
    safetyText,
    h('button', { type: 'button', class: 'btn small', onclick: () => endSafety() }, t('safety.done')),
  );
  const ctrl = (labelKey, ic, fn, extra = {}) =>
    h('button', { type: 'button', class: 'icon-btn ctrl', 'aria-label': t(labelKey), title: t(labelKey), onclick: fn, ...extra }, icon(ic));
  const labelsBtn = ctrl('plan.labels', 'tag', () => {
    state.labels = !state.labels;
    localStorage.setItem(LABELS, state.labels ? 'on' : 'off');
    plan.setLabels(state.labels);
    labelsBtn.setAttribute('aria-pressed', String(state.labels));
  }, { 'aria-pressed': String(state.labels) });
  const controls = h(
    'div',
    { class: 'plan-controls' },
    ctrl('plan.zoomIn', 'plus', () => plan.zoomStep(1.6)),
    ctrl('plan.zoomOut', 'minus', () => plan.zoomStep(1 / 1.6)),
    ctrl('plan.fit', 'fit', () => plan.fit(true)),
    labelsBtn,
  );

  // ------------------------------------------------------------ Ebenen

  function renderAll() {
    const levels = model.levels;
    if (!levels.length) {
      tabs.hidden = true;
      subEl.textContent = '';
      planWrap.replaceChildren(emptyLevels());
      return;
    }
    if (!model.level(state.levelId)) {
      const saved = localStorage.getItem(levelKey(id));
      state.levelId = model.level(saved) ? saved : levels[0].id;
    }
    if (!planWrap.contains(plan.el)) planWrap.replaceChildren(plan.el, hint, moveBar, safetyBar, controls);
    renderTabs();
    showLevel();
  }

  function emptyLevels() {
    return h(
      'div',
      { class: 'plan-empty' },
      h('div', { class: 'big-emoji', 'aria-hidden': 'true' }, '🗺️'),
      h('h2', null, t('level.emptyTitle')),
      h('p', { class: 'muted' }, t('level.emptyText')),
      levelAddButtons(model, {
        onAdded: (added) => {
          state.levelId = added[added.length - 1].id;
          localStorage.setItem(levelKey(id), state.levelId);
          renderAll();
        },
      }),
    );
  }

  function renderTabs() {
    tabs.hidden = false;
    const counts = new Map();
    if (state.query) for (const r of state.results) counts.set(r.spot.levelId, (counts.get(r.spot.levelId) || 0) + 1);
    else if (state.safety) for (const sp of safetyGroupSpots(state.safety)) counts.set(sp.levelId, (counts.get(sp.levelId) || 0) + 1);
    tabs.replaceChildren(
      ...model.levels.map((l) =>
        h(
          'button',
          {
            type: 'button',
            class: 'tab',
            role: 'tab',
            'aria-selected': String(l.id === state.levelId),
            onclick: () => selectLevel(l.id),
          },
          h('span', { class: 'tab-name' }, l.name),
          counts.get(l.id) ? h('span', { class: 'badge' }, String(counts.get(l.id))) : null,
        ),
      ),
      h(
        'button',
        { type: 'button', class: 'tab tab-add', 'aria-label': t('level.manage'), title: t('level.manage'), onclick: () => navigate(`#/t/${id}/levels`) },
        icon('layers'),
      ),
    );
  }

  function showLevel() {
    const level = model.level(state.levelId);
    plan.show(level, imageUrl(level.image), model.spotsOn(level.id));
    subEl.textContent = level.name;
    if (state.moving) plan.setMoving(state.moving.id);
    updateHint();
    applyHits(false);
  }

  function selectLevel(levelId) {
    if (levelId === state.levelId) return;
    state.levelId = levelId;
    localStorage.setItem(levelKey(id), levelId);
    renderTabs();
    showLevel();
  }

  function updateHint() {
    hint.hidden = !!state.moving || model.spotsOn(state.levelId).length > 0;
  }

  function updateCart() {
    const n = model.emptyCount();
    cartBadge.textContent = String(n);
    cartBadge.hidden = !n;
  }

  /** Nach jeder Änderung an Stauplätzen oder Sachen. */
  function refresh() {
    if (!model.level(state.levelId)) return renderAll();
    plan.setSpots(model.spotsOn(state.levelId));
    updateHint();
    updateCart();
    if (state.query) runSearch({ auto: false });
    else if (state.safety) applyHits(false);
  }

  // ------------------------------------------------------------ Stauplätze

  async function createSpot(x, y) {
    const no = model.nextNo();
    plan.showGhost(x, y, no);
    plan.revealTop(x, y); // Punkt bleibt über dem Eingabe-Sheet sichtbar
    const name = await promptDialog({
      title: t('spot.newTitle', { no }),
      label: t('spot.name'),
      placeholder: t('spot.namePlaceholder'),
      suggestions: t('spot.suggestions'),
      okLabel: t('common.save'),
    });
    plan.hideGhost();
    if (name === null) return;
    const spot = await model.addSpot(state.levelId, x, y, name || t('spot.defaultName', { no }));
    refresh();
    openSpot(spot.id); // gleich Sachen zuordnen
  }

  function openSpot(spotId) {
    openSpotSheet({ model, spotId, onChange: refresh, onMove: startMove });
  }

  function startMove(spot) {
    if (state.safety) endSafety();
    state.moving = spot;
    moveBar.replaceChildren(
      h('span', null, t('plan.moveHint', { no: spot.no })),
      h('button', { type: 'button', class: 'btn small', onclick: endMove }, t('common.cancel')),
    );
    moveBar.hidden = false;
    plan.setMoving(spot.id);
    updateHint();
  }

  function endMove() {
    state.moving = null;
    moveBar.hidden = true;
    plan.setMoving(null);
    updateHint();
  }

  async function finishMove(x, y) {
    const spot = state.moving;
    endMove();
    // Auch auf eine andere Ebene möglich: vorher Reiter wechseln
    await model.updateSpot(spot, { x, y, levelId: state.levelId });
    refresh();
    toast(`${t('plan.moveDone')} ${t('plan.moveTip')}`, { duration: 4000 });
  }

  // ------------------------------------------------------------ Suche

  function runSearch({ auto = true } = {}) {
    const q = input.value.trim();
    state.query = q;
    clearBtn.hidden = !input.value;
    if (!q) {
      state.results = [];
      state.picked = null;
      results.hidden = true;
      plan.setHits(null);
      renderTabs();
      return;
    }
    state.results = searchTrip(model, q);
    renderResults();
    results.hidden = !state.showResults;
    renderTabs();
    // Richtige Ebene automatisch zeigen
    if (auto && state.results.length && !state.results.some((r) => r.spot.levelId === state.levelId)) {
      selectLevel(state.results[0].spot.levelId);
    }
    applyHits(auto);
  }
  const runSearchSoon = debounce(() => runSearch(), 120);

  function applyHits(ensureVisible) {
    if (!state.query && state.safety) {
      const ids = new Set(safetyGroupSpots(state.safety).map((sp) => sp.id));
      plan.setHits(ids, ids.has(state.picked) ? state.picked : null);
      return;
    }
    if (!state.query) return plan.setHits(null);
    const ids = new Set(state.results.map((r) => r.spot.id));
    const first = state.results.find((r) => r.spot.levelId === state.levelId);
    const primary = state.picked && ids.has(state.picked) ? state.picked : first?.spot.id;
    plan.setHits(ids, primary);
    if (ensureVisible && primary) requestAnimationFrame(() => plan.ensureVisible(primary));
  }

  function renderResults() {
    if (!state.results.length) {
      results.replaceChildren(h('div', { class: 'result-none' }, t('search.none')));
      return;
    }
    const rows = state.results.slice(0, MAX_RESULTS).map(resultRow);
    if (state.results.length > MAX_RESULTS) {
      rows.push(h('div', { class: 'result-none' }, t('search.more', { n: state.results.length - MAX_RESULTS })));
    }
    results.replaceChildren(...rows);
  }

  function resultRow(r) {
    const level = model.level(r.spot.levelId);
    const name = r.item ? r.item.name : r.spot.name;
    const sub = r.item ? `${r.spot.name} · ${level?.name ?? ''}` : `${t('search.spot')} · ${level?.name ?? ''}`;
    return h(
      'div',
      {
        class: `result${r.item?.empty ? ' is-empty' : ''}`,
        role: 'option',
        tabindex: '0',
        onclick: () => pick(r),
        onkeydown: (e) => {
          if (e.key === 'Enter') pick(r);
        },
      },
      h('span', { class: 'dot' }, String(r.spot.no)),
      h(
        'div',
        { class: 'r-text' },
        h('div', { class: 'r-name' }, r.item ? `${emojiFor(r.item)} ` : '', highlight(name, state.query)),
        h('div', { class: 'r-sub' }, sub),
      ),
      r.item ? emptyPill(r.item) : null,
    );
  }

  function emptyPill(item) {
    return h(
      'button',
      {
        type: 'button',
        class: 'pill',
        'aria-pressed': String(!!item.empty),
        'aria-label': t('spot.emptyLabel', { name: item.name }),
        onclick: async (e) => {
          e.stopPropagation();
          await model.updateItem(item, { empty: !item.empty });
          updateCart();
          renderResults();
        },
      },
      t('spot.empty'),
    );
  }

  function highlight(text, q) {
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (!q || i < 0) return text;
    return [text.slice(0, i), h('mark', null, text.slice(i, i + q.length)), text.slice(i + q.length)];
  }

  function pick(r) {
    hideResults();
    state.picked = r.spot.id;
    if (r.spot.levelId !== state.levelId) selectLevel(r.spot.levelId);
    applyHits(false);
    requestAnimationFrame(() => plan.focusSpot(r.spot.id));
  }

  function hideResults() {
    state.showResults = false;
    results.hidden = true;
    input.blur();
  }

  function clearSearch() {
    input.value = '';
    state.showResults = true;
    runSearch();
    input.focus();
  }

  input.addEventListener('input', () => {
    if (state.safety) endSafety({ quiet: true });
    state.showResults = true;
    state.picked = null;
    clearBtn.hidden = !input.value;
    runSearchSoon();
  });
  input.addEventListener('focus', () => {
    state.showResults = true;
    if (state.query) results.hidden = false;
  });

  // ------------------------------------------------------------ Sicherheitsausrüstung

  /** Sicherheitssachen gleichen Namens zusammengefasst: [{ key, name, items }] in Kachel-Reihenfolge. */
  function safetyGroups() {
    const groups = new Map();
    for (const i of model.items) {
      if (!isSafety(i) || !model.spot(i.spotId)) continue;
      const key = norm(i.name);
      if (!groups.has(key)) groups.set(key, { key, name: i.name, items: [] });
      groups.get(key).items.push(i);
    }
    const no = (i) => model.spot(i.spotId).no;
    return [...groups.values()]
      .map((g) => ({ ...g, items: g.items.sort((a, b) => no(a) - no(b)) }))
      .sort((a, b) => safetyRank(a) - safetyRank(b) || a.name.localeCompare(b.name, 'de'));
  }

  /** Plätze, an denen die Sicherheitssache „key“ liegt (nach Nummer). */
  function safetyGroupSpots(key) {
    const g = safetyGroups().find((x) => x.key === key);
    return g ? [...new Set(g.items.map((i) => model.spot(i.spotId)))] : [];
  }

  function safetySpotIds() {
    return new Set(model.items.filter(isSafety).map((i) => i.spotId));
  }

  function openSafety() {
    const groups = safetyGroups();
    const row = (g) => {
      const spots = g.items.map((i) => model.spot(i.spotId));
      const allEmpty = g.items.every((i) => i.empty);
      let sub;
      if (spots.length === 1) {
        const level = model.level(spots[0].levelId);
        sub = t('safety.at', { no: spots[0].no, spot: spots[0].name, level: level?.name ?? '' });
      } else {
        sub = t('safety.atMany', { nos: spots.map((sp) => sp.no).join(', '), n: spots.length });
      }
      const emptyNos = g.items.filter((i) => i.empty).map((i) => model.spot(i.spotId).no);
      if (emptyNos.length && !allEmpty) sub += ` · ${t('safety.emptyAt', { nos: emptyNos.join(', ') })}`;
      return h(
        'button',
        {
          type: 'button',
          class: `result safety-row${allEmpty ? ' is-empty' : ''}`,
          onclick: async () => {
            await m.close();
            showSafety(g.key);
          },
        },
        h('span', { class: 'dots' }, spots.slice(0, 3).map((sp) => h('span', { class: 'dot' }, String(sp.no))), spots.length > 3 ? h('span', { class: 'dot more' }, `+${spots.length - 3}`) : null),
        h(
          'span',
          { class: 'r-text' },
          h('span', { class: 'r-name' }, `${emojiFor(g.items[0])} ${g.name}`),
          h('span', { class: 'r-sub' }, sub),
        ),
        allEmpty ? h('span', { class: 'tag-missing' }, t('safety.missing')) : null,
      );
    };
    const m = openModal({
      title: `🛟 ${t('safety.title')}`,
      className: 'safety-panel',
      content: groups.length
        ? [h('p', { class: 'muted' }, t('safety.hint')), h('div', { class: 'safety-list' }, groups.map(row))]
        : h(
            'div',
            { class: 'empty-state' },
            h('div', { class: 'big-emoji', 'aria-hidden': 'true' }, '🛟'),
            h('h2', null, t('safety.none')),
            h('p', { class: 'muted' }, t('safety.noneHint')),
          ),
    });
  }

  function showSafety(key) {
    const spots = safetyGroupSpots(key);
    if (!spots.length) return;
    if (state.query) {
      input.value = '';
      runSearch();
    }
    hideResults();
    state.safety = key;
    const g = safetyGroups().find((x) => x.key === key);
    safetyText.textContent = spots.length === 1 ? t('safety.showing', { name: g.name }) : t('safety.showingMany', { name: g.name, n: spots.length });
    safetyBar.hidden = false;
    // Ebene mit den meisten Plätzen zeigen (bei Gleichstand die aktuelle)
    const onLevel = (lid) => spots.filter((sp) => sp.levelId === lid).length;
    const best = model.levels.reduce((a, l) => (onLevel(l.id) > onLevel(a.id) ? l : a), model.level(state.levelId) || model.levels[0]);
    const here = spots.filter((sp) => sp.levelId === best.id);
    state.picked = here.length === 1 ? here[0].id : null;
    if (best.id !== state.levelId) selectLevel(best.id);
    renderTabs();
    applyHits(false);
    requestAnimationFrame(() => (here.length === 1 ? plan.focusSpot(here[0].id) : plan.fit(true)));
  }

  function endSafety({ quiet = false } = {}) {
    state.safety = null;
    state.picked = null;
    safetyBar.hidden = true;
    if (!quiet) {
      renderTabs();
      applyHits(false);
    }
  }

  // ------------------------------------------------------------ Menü

  function openMenu() {
    const entry = (ic, label, action, cls = '') =>
      h(
        'button',
        {
          type: 'button',
          class: `menu-item ${cls}`.trim(),
          onclick: async () => {
            await m.close();
            action();
          },
        },
        icon(ic),
        h('span', null, label),
      );
    const m = openModal({
      title: model.trip.name,
      content: h(
        'nav',
        { class: 'menu' },
        entry('layers', t('trip.menu.levels'), () => navigate(`#/t/${id}/levels`)),
        entry('cart', t('trip.menu.shop'), () => navigate(`#/t/${id}/shop`)),
        entry('share', t('trip.menu.export'), () => openExport(model)),
        entry('qr', t('trip.menu.qrSend'), () => openQrSend(model)),
        entry('camera', t('trip.menu.qrReceive'), () => openQrReceive()),
        entry('print', t('trip.menu.print'), () => navigate(`#/t/${id}/print`)),
        entry('edit', t('trip.menu.rename'), renameTrip),
        entry('trash', t('trip.menu.delete'), removeTrip, 'danger'),
        entry('home', t('trip.menu.home'), () => goBack('#/')),
      ),
    });
  }

  async function renameTrip() {
    const name = await promptDialog({
      title: t('trip.renameTitle'),
      label: t('trip.boatName'),
      value: model.trip.name,
      okLabel: t('common.save'),
    });
    if (!name) return;
    await model.rename(name);
    titleEl.textContent = name;
  }

  async function removeTrip() {
    const choice = await confirmDialog({
      title: t('trip.deleteTitle'),
      message: t('trip.deleteConfirm', { name: model.trip.name }),
      buttons: [
        { id: 'delete', label: t('common.delete'), kind: 'danger solid' },
        { id: 'cancel', label: t('common.cancel') },
      ],
    });
    if (choice !== 'delete') return;
    await deleteTrip(id);
    localStorage.removeItem(LAST_TRIP);
    localStorage.removeItem(levelKey(id));
    toast(t('trip.deleted'));
    navigate('#/', { replace: true });
  }

  // ------------------------------------------------------------ Start

  renderAll();
  updateCart();

  return {
    el,
    destroy: () => plan.destroy(),
  };
}
