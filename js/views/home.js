// Startseite: Liste der Törns, neuer Törn, Import.
import { h, icon, promptDialog, pickFile } from '../ui.js';
import { t } from '../i18n/index.js';
import { listTrips, tripStats, createTrip } from '../model.js';
import { navigate } from '../router.js';
import { formatDate } from '../util.js';
import { importFile } from '../transfer.js';
import { appVersion } from '../version.js';

export async function homeView() {
  const trips = await listTrips();
  const stats = await Promise.all(trips.map((tr) => tripStats(tr.id)));

  const content = trips.length
    ? [
        h('h2', { class: 'section-title' }, t('home.title')),
        h(
          'ul',
          { class: 'trip-list' },
          trips.map((tr, i) =>
            h(
              'li',
              null,
              h(
                'a',
                { class: 'trip-card', href: `#/t/${tr.id}` },
                h(
                  'span',
                  { class: 'trip-text' },
                  h('span', { class: 'trip-name' }, tr.name),
                  h('span', { class: 'trip-meta' }, t('home.stats', stats[i])),
                  h('span', { class: 'trip-meta' }, t('home.changed', { date: formatDate(tr.updatedAt) })),
                ),
                icon('chevron'),
              ),
            ),
          ),
        ),
      ]
    : h(
        'div',
        { class: 'empty-state' },
        h('div', { class: 'big-emoji', 'aria-hidden': 'true' }, '⛵'),
        h('h2', null, t('home.empty')),
        h('p', { class: 'muted' }, t('home.emptyHint')),
      );

  const newTrip = () => {
    promptDialog({
      title: t('trip.newTitle'),
      label: t('trip.boatName'),
      placeholder: t('trip.boatPlaceholder'),
      okLabel: t('trip.create'),
    }).then(async (name) => {
      if (!name) return;
      const trip = await createTrip(name);
      // Browser bitten, die Daten nicht automatisch zu löschen
      navigator.storage?.persist?.().catch(() => {});
      navigate(`#/t/${trip.id}`);
    });
  };

  const importTrip = () => {
    pickFile().then(async (file) => {
      if (!file) return;
      const id = await importFile(file);
      if (id) navigate(`#/t/${id}`);
    });
  };

  // Versionsnummer kommt aus sw.js; erscheint, sobald sie bekannt ist
  const versionLine = h('p', { class: 'app-version muted small', hidden: true });
  appVersion().then((v) => {
    if (!v) return;
    versionLine.textContent = t('home.version', { version: v });
    versionLine.hidden = false;
  });

  const el = h(
    'div',
    { class: 'screen home' },
    h(
      'header',
      { class: 'topbar home-top' },
      h('span', { class: 'logo-dot', 'aria-hidden': 'true' }, '1'),
      h('div', { class: 'titles' }, h('h1', null, t('app.name')), h('div', { class: 'sub' }, t('app.tagline'))),
    ),
    h('main', { class: 'body' }, content, h('p', { class: 'privacy muted small' }, t('home.privacy')), versionLine),
    h(
      'div',
      { class: 'actions-bottom' },
      h('button', { type: 'button', class: 'btn primary block', onclick: newTrip }, icon('plus'), t('home.newTrip')),
      h('button', { type: 'button', class: 'btn block', onclick: importTrip }, icon('upload'), t('home.importTrip')),
    ),
  );
  return { el };
}
