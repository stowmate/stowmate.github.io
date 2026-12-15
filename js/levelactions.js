// Ebenen hinzufügen: eigenes Foto/Bild oder fertige Yacht-Vorlage (Deck + Unterdeck mit Stauplätzen).
import { h, icon, pickFile, busy, toast, promptDialog, openModal } from './ui.js';
import { t } from './i18n/index.js';
import { resizeImage, svgImage, PLAN_MAX, PLAN_QUALITY } from './images.js';
import { yachtTemplates } from './samples.js';

/** Zwei große Knöpfe; onAdded(levels[]) wird nach dem Speichern aufgerufen. */
export function levelAddButtons(model, { onAdded }) {
  return h(
    'div',
    { class: 'add-level' },
    h('button', { type: 'button', class: 'btn primary block', onclick: () => addFromFile(model, onAdded) }, icon('camera'), t('level.addPhoto')),
    h(
      'button',
      {
        type: 'button',
        class: 'btn block',
        onclick: () => chooseTemplate(model, onAdded),
      },
      icon('image'),
      t('level.addTemplate'),
    ),
    h('p', { class: 'muted small' }, t('level.templateHint')),
  );
}

const defaultName = (model) => t('level.defaultName', { n: model.levels.length + 1 });

/** Muss direkt aus einem Klick aufgerufen werden (Dateiauswahl). */
export function addFromFile(model, onAdded) {
  pickFile({ accept: 'image/*' }).then(async (file) => {
    if (!file) return;
    let res;
    try {
      res = await busy(t('level.processing'), () => resizeImage(file, PLAN_MAX, PLAN_QUALITY));
    } catch (e) {
      console.error(e);
      toast(t('level.imageError'));
      return;
    }
    const name = await promptDialog({
      title: t('level.nameTitle'),
      value: defaultName(model),
      placeholder: t('level.namePlaceholder'),
      suggestions: t('level.suggestions'),
      okLabel: t('common.save'),
    });
    if (name === null) return;
    const level = await model.addLevel({ name: name || defaultName(model), image: res.image, w: res.w, h: res.h });
    onAdded?.([level]);
  });
}

/** Auswahl der fertigen Yacht-Vorlagen als Kacheln; legt Deck + Unterdeck samt Stauplätzen an. */
export function chooseTemplate(model, onAdded) {
  const templates = yachtTemplates();
  const tile = (tpl) =>
    h(
      'button',
      {
        type: 'button',
        class: 'tpl-tile',
        onclick: async () => {
          await m.close();
          const added = await addTemplate(model, tpl);
          toast(t('level.templateAdded', { name: tpl.title }));
          onAdded?.(added);
        },
      },
      h('img', { class: 'tpl-thumb', src: svgUrl(tpl.levels[1].svg), alt: '' }),
      h('strong', null, tpl.title),
      h('span', { class: 'muted small' }, tpl.sub),
    );
  const m = openModal({
    title: t('level.templateTitle'),
    className: 'tpl-panel',
    content: [h('p', { class: 'muted' }, t('level.templateText')), h('div', { class: 'tpl-grid' }, templates.map(tile))],
  });
}

const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

export async function addTemplate(model, tpl) {
  const added = [];
  for (const p of tpl.levels) {
    const level = await model.addLevel({ name: p.name, image: svgImage(p.svg), w: p.w, h: p.h });
    await model.addSpots(level.id, p.spots);
    added.push(level);
  }
  return added;
}

/** Bild einer bestehenden Ebene ersetzen (Stauplätze bleiben an ihrer relativen Position). */
export function replaceLevelImage(model, level, onDone) {
  pickFile({ accept: 'image/*' }).then(async (file) => {
    if (!file) return;
    try {
      const res = await busy(t('level.processing'), () => resizeImage(file, PLAN_MAX, PLAN_QUALITY));
      await model.updateLevel(level, { image: res.image, w: res.w, h: res.h });
      toast(t('level.replaced'));
      onDone?.();
    } catch (e) {
      console.error(e);
      toast(t('level.imageError'));
    }
  });
}
