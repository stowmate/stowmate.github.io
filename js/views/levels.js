// Ebenen verwalten: Reihenfolge, Namen, Bild ersetzen, löschen, neue hinzufügen.
import { h, icon, confirmDialog, promptDialog, imageUrl } from '../ui.js';
import { t } from '../i18n/index.js';
import { TripModel } from '../model.js';
import { levelAddButtons, replaceLevelImage } from '../levelactions.js';
import { navigate, goBack } from '../router.js';

export async function levelsView({ id }) {
  const model = await TripModel.load(id);
  if (!model) {
    navigate('#/', { replace: true });
    return null;
  }

  const list = h('div', { class: 'level-list' });
  const el = h(
    'div',
    { class: 'screen' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('common.back'), onclick: () => goBack(`#/t/${id}`) }, icon('back')),
      h('div', { class: 'titles' }, h('h1', null, t('level.title')), h('div', { class: 'sub' }, model.trip.name)),
    ),
    h(
      'main',
      { class: 'body' },
      list,
      h('h2', { class: 'section-title' }, t('level.addTitle')),
      levelAddButtons(model, { onAdded: render }),
    ),
  );

  function render() {
    list.replaceChildren(...(model.levels.length ? model.levels.map(card) : [h('p', { class: 'muted' }, t('level.none'))]));
  }

  const iconBtn = (ic, label, fn, { disabled = false, cls = '' } = {}) =>
    h('button', { type: 'button', class: `icon-btn outline ${cls}`.trim(), 'aria-label': label, title: label, disabled, onclick: fn }, icon(ic));

  function card(level, i) {
    const spots = model.spotsOn(level.id).length;
    return h(
      'div',
      { class: 'level-card' },
      h('img', { class: 'level-thumb', src: imageUrl(level.image), alt: '' }),
      h('div', { class: 'level-info' }, h('strong', null, level.name), h('span', { class: 'muted small' }, t('count.spots', { n: spots }))),
      h(
        'div',
        { class: 'level-actions' },
        iconBtn('up', t('level.moveUp'), () => move(level, -1), { disabled: i === 0 }),
        iconBtn('down', t('level.moveDown'), () => move(level, 1), { disabled: i === model.levels.length - 1 }),
        iconBtn('edit', t('common.rename'), () => rename(level)),
        iconBtn('image', t('level.replaceImage'), () => replaceLevelImage(model, level, render)),
        iconBtn('trash', t('common.delete'), () => remove(level), { cls: 'danger' }),
      ),
    );
  }

  async function move(level, dir) {
    await model.moveLevel(level, dir);
    render();
  }

  async function rename(level) {
    const name = await promptDialog({
      title: t('level.nameTitle'),
      value: level.name,
      suggestions: t('level.suggestions'),
      okLabel: t('common.save'),
    });
    if (!name) return;
    await model.updateLevel(level, { name });
    render();
  }

  async function remove(level) {
    const spots = model.spotsOn(level.id);
    const ids = new Set(spots.map((s) => s.id));
    const items = model.items.filter((i) => ids.has(i.spotId)).length;
    const choice = await confirmDialog({
      title: t('level.deleteTitle'),
      message: t('level.deleteConfirm', {
        name: level.name,
        spots: t('count.spots', { n: spots.length }),
        items: t('count.items', { n: items }),
      }),
      buttons: [
        { id: 'delete', label: t('common.delete'), kind: 'danger solid' },
        { id: 'cancel', label: t('common.cancel') },
      ],
    });
    if (choice !== 'delete') return;
    await model.deleteLevel(level);
    render();
  }

  render();
  return { el };
}
