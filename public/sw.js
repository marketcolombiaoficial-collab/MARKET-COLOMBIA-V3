/* Service Worker - Market Colombia */
const DEFAULT_BRAND_ICON =
  'https://uzsjuaifsbfgqdvanrtt.supabase.co/storage/v1/object/public/VIDEOS/Untitled%20folder/market-colombia-icon.png.jpg';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      title: 'Market Colombia',
      body: event.data ? event.data.text() : 'Tienes una nueva actualización.',
    };
  }

  const title = payload.title || 'Market Colombia';
  const targetUrl = payload.target_url || payload.url || '/perfil?tab=notifications';
  const options = {
    body: payload.body || 'Nueva notificación en tu cuenta.',
    tag: payload.tag || 'mc-push',
    renotify: true,
    icon: payload.icon || DEFAULT_BRAND_ICON,
    badge: payload.badge || DEFAULT_BRAND_ICON,
    image: payload.image_url || undefined,
    data: { url: targetUrl },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) ||
    '/perfil?tab=notifications';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl) {
            client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
