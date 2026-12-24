import React from 'react';
import { Bell, CheckCheck } from 'lucide-react';

export default function ProfileNotificationsTab({
  notifications = [],
  filteredNotifications = [],
  unreadNotificationsCount = 0,
  notifFilter = 'all',
  setNotifFilter,
  onMarkAllNotificationsRead,
  onOpenNotification,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-extrabold text-slate-900">
            Notificaciones ({filteredNotifications.length})
          </h2>
          {unreadNotificationsCount > 0 && (
            <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
              {unreadNotificationsCount} sin leer
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNotifFilter('all')}
            className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${
              notifFilter === 'all'
                ? 'bg-[#123B5D] text-white border-[#123B5D]'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            Todas ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setNotifFilter('unread')}
            className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${
              notifFilter === 'unread'
                ? 'bg-[#123B5D] text-white border-[#123B5D]'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            Sin leer ({unreadNotificationsCount})
          </button>
          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllNotificationsRead}
              className="inline-flex items-center gap-1 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Marcar todas leídas
            </button>
          )}
        </div>
      </div>

      {filteredNotifications.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-2">
          <Bell className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-slate-600 font-semibold">
            {notifFilter === 'unread'
              ? 'No tienes notificaciones sin leer.'
              : 'Aún no tienes notificaciones en tu cuenta.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onOpenNotification && onOpenNotification(n)}
              className={`w-full text-left rounded-2xl border p-4 transition shadow-sm flex items-start justify-between gap-3 ${
                n.is_read
                  ? 'bg-white border-slate-200 hover:bg-slate-50'
                  : 'bg-amber-50/70 border-amber-300 hover:bg-amber-50'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.is_read && (
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D94F4F] shrink-0" />
                  )}
                  <p className="font-extrabold text-sm text-[#123B5D]">
                    {n.title || 'Aviso de Market Colombia'}
                  </p>
                  {n.order_code && (
                    <span className="text-[11px] font-black bg-[#123B5D] text-[#F2C14E] px-2 py-0.5 rounded-full">
                      {n.order_code}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-700">{n.message}</p>
                <p className="text-[11px] text-slate-400">
                  {n.created_at ? new Date(n.created_at).toLocaleString('es-CO') : ''}
                </p>
              </div>
              <span className="text-xs font-extrabold text-[#123B5D] shrink-0">
                {n.order_code || n.order_id ? 'Ver pedido →' : n.is_read ? 'Leída' : 'Marcar leída'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
