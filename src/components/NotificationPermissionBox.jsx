import React, { useEffect, useState } from 'react';
import {
  getNotificationPermissionStatus,
  requestAppNotificationPermission,
  triggerAppNotification,
} from '../utils/appNotifications';

function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalonePwa() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

export default function NotificationPermissionBox({
  roleLabel = 'tu cuenta',
  targetUrl = '/',
  testTitle = 'Market Colombia',
  testBody = 'Notificaciones activas en este equipo.',
}) {
  const [status, setStatus] = useState(() => getNotificationPermissionStatus());
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStatus(getNotificationPermissionStatus());
    setIosNeedsInstall(isIosDevice() && !isStandalonePwa());
  }, []);

  async function handleActivate() {
    setBusy(true);
    try {
      const nextStatus = await requestAppNotificationPermission();
      setStatus(nextStatus);
      if (nextStatus === 'granted') {
        await triggerAppNotification({
          title: testTitle,
          body: testBody,
          tag: `mc-test-${roleLabel}`,
          url: targetUrl,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-extrabold text-[#123B5D]">
            Notificaciones tipo app ({roleLabel})
          </p>
          <p className="text-xs text-slate-600">
            Estado actual: <strong>{status}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={handleActivate}
          disabled={busy || status === 'unsupported'}
          className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-[#123B5D] text-white disabled:opacity-50"
        >
          {status === 'granted' ? 'Probar notificación' : 'Activar notificaciones'}
        </button>
      </div>

      {iosNeedsInstall && (
        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          En iPhone o iPad: abre este enlace en Safari, toca <strong>Compartir</strong> y luego{' '}
          <strong>Agregar a pantalla de inicio</strong>. Abre la app desde ese ícono para activar avisos.
        </p>
      )}

      {status === 'denied' && (
        <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
          Están bloqueadas en el navegador. Entra a los ajustes del sitio en tu PC o celular y cámbialas a Permitir.
        </p>
      )}
    </div>
  );
}
