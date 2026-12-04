// Ebenen hinzufügen: eigenes Foto/Bild oder gezeichneter Beispielplan.
import { h, icon, pickFile, busy, toast, promptDialog } from './ui.js';
import { t } from './i18n/index.js';
import { resizeImage, svgImage, PLAN_MAX, PLAN_QUALITY } from './images.js';
import { samplePlans } from './samples.js';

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
        onclick: async () => onAdded?.(await addSamples(model)),
      },
      icon('image'),
      t('level.addSample'),
    ),
    h('p', { class: 'muted small' }, t('level.sampleHint')),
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

export async function addSamples(model) {
  const added = [];
  for (const p of samplePlans(t)) {
    added.push(await model.addLevel({ name: p.name, image: svgImage(p.svg), w: p.w, h: p.h }));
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
