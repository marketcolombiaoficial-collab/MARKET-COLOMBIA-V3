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

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerServiceWorkerAndSubscribePush({
  supabase,
  userEmail = null,
  audience = 'user',
  vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY || '',
}) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return { ok: false, reason: 'sw_unsupported' };
  }

  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  if (!vapidPublicKey || !('pushManager' in reg)) {
    return { ok: true, registeredOnly: true, registration: reg };
  }

  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    }));

  const json = sub.toJSON();
  const keys = json.keys || {};

  if (supabase && json.endpoint && keys.p256dh && keys.auth) {
    await supabase.from('push_subscriptions').upsert(
      [
        {
          email: userEmail ? String(userEmail).trim().toLowerCase() : null,
          audience,
          endpoint: json.endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
          user_agent: navigator.userAgent || '',
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'endpoint' }
    );
  }

  return { ok: true, subscription: sub, registration: reg };
}

export async function dispatchExternalNotification(payload = {}) {
  if (typeof fetch === 'undefined') return { ok: false };
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (import.meta.env.VITE_NOTIFICATIONS_DISPATCH_SECRET) {
      headers['x-dispatch-secret'] = import.meta.env.VITE_NOTIFICATIONS_DISPATCH_SECRET;
    }
    const res = await fetch('/api/notifications/dispatch', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return await res.json().catch(() => ({ ok: res.ok }));
  } catch {
    return { ok: false };
  }
}

export async function triggerAppNotification({
  title,
  body,
  tag = 'market-colombia',
  url = '/admin',
  icon = '/favicon.ico',
  badge = '/favicon.ico',
}) {
  if (typeof window === 'undefined') return false;
  const resolvedIcon = icon || '/favicon.ico';
  const resolvedBadge = badge || resolvedIcon;

  if ('serviceWorker' in navigator && Notification.permission === 'granted') {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          tag,
          renotify: true,
          icon: resolvedIcon,
          badge: resolvedBadge,
          data: { url },
        });
        return true;
      }
    } catch {
      // Fallback a Notification estándar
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
      icon: resolvedIcon,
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
