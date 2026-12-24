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

export function getNotificationDesign(category = 'orders', audience = 'user') {
  const isAdmin = audience === 'admin';
  switch (category) {
    case 'security':
      return {
        accent: '#D94F4F',
        badge: isAdmin ? 'ALERTA ADMIN' : 'SEGURIDAD',
        soundKind: 'alert',
      };
    case 'shipments':
      return {
        accent: '#0EA5E9',
        badge: isAdmin ? 'LOGÍSTICA ADMIN' : 'ENVÍO',
        soundKind: 'success',
      };
    case 'returns':
      return {
        accent: '#F59E0B',
        badge: isAdmin ? 'CASO ADMIN' : 'DEVOLUCIÓN',
        soundKind: 'alert',
      };
    case 'mailbox':
      return {
        accent: '#10B981',
        badge: isAdmin ? 'BUZÓN ADMIN' : 'MENSAJE',
        soundKind: 'success',
      };
    default:
      return {
        accent: '#F2C14E',
        badge: isAdmin ? 'NUEVO PEDIDO' : 'PEDIDO MC',
        soundKind: 'success',
      };
  }
}

let audioUnlocked = false;
let activeAudioEl = null;

export function unlockNotificationAudio() {
  if (typeof window === 'undefined') return;
  audioUnlocked = true;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    }
  } catch {}
}

function playSynthTone(kind = 'success') {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = kind === 'alert' ? [523.25, 392.0, 523.25] : [587.33, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'alert' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.26);
    });
  } catch {}
}

export async function playCustomNotificationSound({
  soundUrl = '',
  category = 'orders',
  audience = 'user',
  volume = 0.85,
} = {}) {
  if (typeof window === 'undefined') return;
  const design = getNotificationDesign(category, audience);
  const candidateUrl =
    soundUrl ||
    (audience === 'admin'
      ? '/sounds/admin-order.mp3'
      : '/sounds/buyer-notify.mp3');

  if (candidateUrl) {
    try {
      if (activeAudioEl) {
        activeAudioEl.pause();
        activeAudioEl.currentTime = 0;
      }
      const audio = new Audio(candidateUrl);
      audio.volume = Math.max(0, Math.min(1, volume));
      activeAudioEl = audio;
      await audio.play();
      return;
    } catch {
      if (audioUnlocked) {
        playSynthTone(design.soundKind);
      }
      return;
    }
  }
  playSynthTone(design.soundKind);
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
    const data = await res.json().catch(() => ({}));
    return { ...data, ok: Boolean(res.ok && data?.ok !== false), status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

export function openNotificationAttachment(url = '') {
  if (typeof window === 'undefined' || !url) return false;
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  } catch {
    return false;
  }
}

export async function triggerAppNotification({
  title,
  body,
  tag = 'market-colombia',
  url = '/admin',
  icon = '/favicon.ico',
  badge = '/favicon.ico',
  image_url = '',
  attachment_url = '',
  attachment_name = '',
  attachment_type = '',
  audio_url = '',
  category = 'orders',
  audience = 'user',
}) {
  if (typeof window === 'undefined') return false;
  const resolvedIcon = image_url || icon || '/favicon.ico';
  const resolvedBadge = badge || resolvedIcon;
  const payloadData = {
    url,
    image_url: image_url || '',
    attachment_url: attachment_url || '',
    attachment_name: attachment_name || '',
    attachment_type: attachment_type || '',
    audio_url: audio_url || '',
    category,
    audience,
  };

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
          data: payloadData,
        });
        return true;
      }
    } catch {}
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
      data: payloadData,
    });

    n.onclick = () => {
      window.focus();
      if (audio_url) {
        playCustomNotificationSound({ soundUrl: audio_url, category, audience }).catch(() => {});
      }
      const targetFile = attachment_url || image_url;
      if (targetFile) {
        openNotificationAttachment(targetFile);
      }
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
