// Druckansicht: je Ebene eine Seite mit nummeriertem Plan, dann eine Seite
// mit der alphabetischen Liste „Sache → Platz Nr.“
import { h, icon, imageUrl } from '../ui.js';
import { t } from '../i18n/index.js';
import { TripModel } from '../model.js';
import { navigate, goBack } from '../router.js';
import { compareText, formatDate, norm } from '../util.js';

// Platz für den Plan auf einer A4-Seite (Hochformat, 12 mm Rand, Platz für Titel und Legende)
const PAGE_W_MM = 186;
const PLAN_H_MM = 205;

export async function printView({ id }) {
  const model = await TripModel.load(id);
  if (!model) {
    navigate('#/', { replace: true });
    return null;
  }
  const boat = model.trip.name;
  const asOf = t('print.asOf', { date: formatDate(Date.now()) });

  const planPages = model.levels.map((level) => {
    const spots = model.spotsOn(level.id);
    const k = Math.min(PAGE_W_MM / level.w, PLAN_H_MM / level.h);
    const plan = h(
      'div',
      { class: 'print-plan', style: { aspectRatio: `${level.w} / ${level.h}` } },
      h('img', { src: imageUrl(level.image), alt: level.name }),
      spots.map((s) => h('span', { class: 'pmark', style: { left: `${s.x * 100}%`, top: `${s.y * 100}%` } }, String(s.no))),
    );
    plan.style.setProperty('--pw', `${(level.w * k).toFixed(1)}mm`);
    plan.style.setProperty('--ph', `${(level.h * k).toFixed(1)}mm`);
    return h(
      'section',
      { class: 'print-page' },
      h('h1', null, `${boat} – ${level.name}`),
      plan,
      spots.length
        ? h('ol', { class: 'print-legend', 'aria-label': t('print.legend') }, spots.map((s) => h('li', null, h('b', null, `${s.no}`), ` ${s.name}`)))
        : null,
      h('p', { class: 'print-foot' }, asOf),
    );
  });

  // Gleiche Sache an mehreren Plätzen → eine Zeile mit allen Nummern
  const byName = new Map();
  for (const item of model.items) {
    const spot = model.spot(item.spotId);
    if (!spot) continue;
    const key = norm(item.name);
    if (!byName.has(key)) byName.set(key, { name: item.name, places: [] });
    byName.get(key).places.push({ no: spot.no, empty: item.empty });
  }
  const rows = [...byName.values()].sort((a, b) => compareText(a.name, b.name));
  const listPage = h(
    'section',
    { class: 'print-page print-list' },
    h('h1', null, `${boat} – ${t('print.list')}`),
    rows.length
      ? h(
          'ul',
          { class: 'print-index' },
          rows.map((r) =>
            h(
              'li',
              null,
              h('span', { class: 'pi-name' }, r.name),
              h('span', { class: 'pi-lead', 'aria-hidden': 'true' }),
              h(
                'span',
                { class: 'pi-no' },
                r.places
                  .sort((a, b) => a.no - b.no)
                  .flatMap((p, i) => [i ? ', ' : '', String(p.no), p.empty ? h('small', null, ` (${t('print.emptyTag')})`) : '']),
              ),
            ),
          ),
        )
      : h('p', null, t('print.noItems')),
    h('p', { class: 'print-foot' }, asOf),
  );

  const el = h(
    'div',
    { class: 'screen print-screen' },
    h(
      'header',
      { class: 'topbar no-print' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('common.back'), onclick: () => goBack(`#/t/${id}`) }, icon('back')),
      h('div', { class: 'titles' }, h('h1', null, t('print.title')), h('div', { class: 'sub' }, boat)),
      h('button', { type: 'button', class: 'btn on-dark small', onclick: () => window.print() }, icon('print'), t('print.print')),
    ),
    h(
      'div',
      { class: 'print-root' },
      model.levels.length ? h('p', { class: 'muted small no-print' }, t('print.hint', { n: model.levels.length })) : h('p', null, t('print.noLevels')),
      planPages,
      listPage,
    ),
  );
  return { el };
}
