// Einkaufsliste: alle als „leer“ markierten Sachen, nach Kategorie.
import { h, icon, toast, showText } from '../ui.js';
import { t } from '../i18n/index.js';
import { TripModel } from '../model.js';
import { categories, categoryOf, otherCategory, emojiFor } from '../catalog.js';
import { navigate, goBack } from '../router.js';
import { compareText, norm } from '../util.js';

export async function shopView({ id }) {
  const model = await TripModel.load(id);
  if (!model) {
    navigate('#/', { replace: true });
    return null;
  }

  const body = h('main', { class: 'body' });
  const shareBtn = h('button', { type: 'button', class: 'btn primary block', onclick: share }, icon('share'), t('shop.share'));
  const el = h(
    'div',
    { class: 'screen' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('common.back'), onclick: () => goBack(`#/t/${id}`) }, icon('back')),
      h('div', { class: 'titles' }, h('h1', null, t('shop.title')), h('div', { class: 'sub' }, model.trip.name)),
    ),
    body,
    h('div', { class: 'actions-bottom' }, shareBtn),
  );

  function groups() {
    const order = [...categories(), otherCategory()];
    const map = new Map(order.map((c) => [c.id, { cat: c, items: [] }]));
    for (const item of model.items) {
      if (!item.empty) continue;
      map.get((categoryOf(item) || otherCategory()).id).items.push(item);
    }
    return [...map.values()]
      .filter((g) => g.items.length)
      .map((g) => ({ ...g, items: g.items.sort((a, b) => compareText(a.name, b.name)) }));
  }

  function render() {
    const gs = groups();
    shareBtn.hidden = !gs.length;
    if (!gs.length) {
      body.replaceChildren(
        h(
          'div',
          { class: 'empty-state' },
          h('div', { class: 'big-emoji', 'aria-hidden': 'true' }, '⛵'),
          h('h2', null, t('shop.empty')),
          h('p', { class: 'muted' }, t('shop.emptyHint')),
        ),
      );
      return;
    }
    body.replaceChildren(
      h('p', { class: 'muted' }, t('shop.hint')),
      ...gs.map((g) =>
        h(
          'section',
          { class: 'shop-group' },
          h('h2', { class: 'section-title' }, `${g.cat.icon} ${g.cat.name}`),
          h('ul', { class: 'shop-list' }, g.items.map(row)),
        ),
      ),
    );
  }

  function row(item) {
    const spot = model.spot(item.spotId);
    return h(
      'li',
      { class: 'shop-row' },
      h(
        'div',
        { class: 'r-text' },
        h('div', { class: 'r-name' }, `${emojiFor(item)} ${item.name}`),
        spot ? h('div', { class: 'r-sub' }, t('shop.where', { no: spot.no, spot: spot.name })) : null,
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'btn ok small',
          onclick: async () => {
            await model.updateItem(item, { empty: false });
            render();
            toast(t('shop.refilledToast', { name: item.name }), {
              actionLabel: t('common.undo'),
              onAction: async () => {
                await model.updateItem(item, { empty: true });
                render();
              },
            });
          },
        },
        icon('check'),
        t('shop.refilled'),
      ),
    );
  }

  function shareText() {
    const lines = [t('shop.textTitle', { boat: model.trip.name }), ''];
    for (const g of groups()) {
      lines.push(`${g.cat.icon} ${g.cat.name}`);
      const seen = new Set();
      for (const item of g.items) {
        const k = norm(item.name);
        if (seen.has(k)) continue;
        seen.add(k);
        lines.push(`☐ ${item.name}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  }

  async function share() {
    const text = shareText();
    if (navigator.share) {
      try {
        await navigator.share({ title: t('shop.title'), text });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(t('shop.copied'));
    } catch {
      showText(t('shop.title'), text);
    }
  }

  render();
  return { el };
}
