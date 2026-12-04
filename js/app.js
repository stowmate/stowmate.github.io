// Einstieg: Sprache, Routen, Service Worker.
import { setLanguage, t } from './i18n/index.js';
import { route, start } from './router.js';
import { initViewport, toast } from './ui.js';
import { homeView } from './views/home.js';
import { tripView } from './views/trip.js';
import { levelsView } from './views/levels.js';
import { shopView } from './views/shop.js';
import { printView } from './views/print.js';

setLanguage(localStorage.getItem('stowmate.lang') || 'de');
document.title = `${t('app.name')} – ${t('app.tagline')}`;
initViewport();

route('/', homeView);
route('/t/:id', tripView);
route('/t/:id/levels', levelsView);
route('/t/:id/shop', shopView);
route('/t/:id/print', printView);
start();

// Offline-Fähigkeit: Service Worker liegt neben index.html (relativer Pfad → Unterverzeichnis ok)
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        reg.addEventListener('updatefound', () => {
          const sw = reg.installing;
          sw?.addEventListener('statechange', () => {
            if (sw.state === 'activated' && !hadController) toast(t('update.offlineReady'));
          });
        });
      })
      .catch((e) => console.warn('Service Worker nicht registriert:', e));
    // Neue Version übernommen → anbieten, neu zu laden (nichts geht verloren, alles ist gespeichert)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) toast(t('update.ready'), { actionLabel: t('update.reload'), onAction: () => location.reload(), duration: 10000 });
    });
  });
}
