export async function requestAppNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';

  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function getNotificationPermissionStatus() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function triggerAppNotification({
  title,
  body,
  tag = 'market-colombia',
  url = '/',
}) {
  if (typeof window === 'undefined') return false;

  // Si hay Service Worker activo, preferimos mostrarla desde ahí (mejor en móvil)
  if ('serviceWorker' in navigator && Notification.permission === 'granted') {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          tag,
          renotify: true,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          data: { url },
        });
        return true;
      }
    } catch {
      // Si falla el SW, caemos al Notification normal de abajo
    }
  }

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  try {
    const n = new Notification(title, {
      body,
      tag,
      renotify: true,
      icon: '/favicon.ico',
      data: { url },
    });

    n.onclick = () => {
      window.focus();
      if (url && window.location.pathname !== url) {
        window.location.assign(url);
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
