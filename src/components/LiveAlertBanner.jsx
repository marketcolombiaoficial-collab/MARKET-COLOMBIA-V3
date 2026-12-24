import React from 'react';
import {
  PackageCheck,
  Bell,
  ShieldAlert,
  Sparkles,
  MessageSquare,
  Star,
  FileText,
} from 'lucide-react';
import { playCustomNotificationSound } from '../utils/appNotifications';

const DEFAULT_BRAND_ICON =
  'https://uzsjuaifsbfgqdvanrtt.supabase.co/storage/v1/object/public/VIDEOS/Untitled%20folder/market-colombia-icon.png.jpg';

const KIND_ACCENTS = {
  order: 'border-[#F2C14E] ring-1 ring-[#F2C14E]/50',
  orders: 'border-[#F2C14E] ring-1 ring-[#F2C14E]/50',
  shipments: 'border-amber-400 ring-1 ring-amber-400/40',
  refund: 'border-amber-300 ring-1 ring-amber-300/40',
  returns: 'border-amber-300 ring-1 ring-amber-300/40',
  review: 'border-sky-400 ring-1 ring-sky-400/40',
  reviews: 'border-sky-400 ring-1 ring-sky-400/40',
  mailbox: 'border-emerald-400 ring-1 ring-emerald-400/40',
  security: 'border-rose-400 ring-1 ring-rose-400/40',
  promo: 'border-[#F2C14E] ring-1 ring-[#F2C14E]/60',
};

function KindBadgeIcon({ kind }) {
  const cls = 'w-5 h-5 text-[#F2C14E]';
  switch (kind) {
    case 'security':
      return <ShieldAlert className={cls} />;
    case 'mailbox':
      return <MessageSquare className={cls} />;
    case 'review':
    case 'reviews':
      return <Star className={cls} />;
    case 'promo':
      return <Sparkles className={cls} />;
    case 'order':
    case 'orders':
    case 'shipments':
    case 'refund':
    case 'returns':
      return <PackageCheck className={cls} />;
    default:
      return <Bell className={cls} />;
  }
}

export default function LiveAlertBanner({ alert, onClose, onOpen }) {
  if (!alert) return null;

  const kind = alert.kind || alert.category || 'order';
  const accent = KIND_ACCENTS[kind] || KIND_ACCENTS.order;
  const brandIcon = alert.brandIcon || DEFAULT_BRAND_ICON;
  const meta = alert.metadata && typeof alert.metadata === 'object' ? alert.metadata : {};
  const attachmentUrl = alert.attachment_url || meta.attachment_url || '';
  const attachmentName = alert.attachment_name || meta.attachment_name || 'Archivo adjunto';
  const imageUrl = alert.image_url || meta.image_url || '';
  const audioUrl = alert.audio_url || meta.audio_url || '';
  const rightThumb = imageUrl || alert.icon || '';
  const timeLabel = alert.timeLabel || 'ahora';

  const triggerSoundIfConfigured = () => {
    if (audioUrl) {
      playCustomNotificationSound({
        soundUrl: audioUrl,
        category: kind,
        audience: alert.audience || 'user',
      }).catch(() => {});
    }
  };

  const handleOpen = () => {
    triggerSoundIfConfigured();
    if (attachmentUrl) {
      window.open(attachmentUrl, '_blank', 'noopener,noreferrer');
    } else if (imageUrl) {
      window.open(imageUrl, '_blank', 'noopener,noreferrer');
    }
    if (typeof onOpen === 'function') {
      onOpen(alert.url || alert.target_url || '/perfil?tab=notifications', alert);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-20 right-4 z-50 w-[min(430px,calc(100vw-2rem))] rounded-2xl border-2 bg-gradient-to-r from-[#0b1324] via-[#12203a] to-[#0b1324] text-white shadow-2xl overflow-hidden ${accent}`}
    >
      <div className="h-1 w-full bg-gradient-to-r from-[#F2C14E] via-amber-300 to-[#F2C14E]" />
      <div className="flex items-center gap-3 p-2.5">
        <button
          type="button"
          onClick={handleOpen}
          className="relative h-12 w-12 shrink-0 rounded-xl border border-[#F2C14E]/70 bg-[#F2C14E]/15 overflow-hidden flex items-center justify-center"
          title="Abrir notificación"
        >
          <img
            src={brandIcon}
            alt="Market Colombia"
            className="h-full w-full object-cover"
          />
        </button>

        <button
          type="button"
          onClick={handleOpen}
          className="min-w-0 flex-1 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold tracking-tight text-white">
              {alert.appTitle || 'Market Colombia'}
            </span>
            <span className="shrink-0 text-[11px] font-semibold text-slate-300">
              {timeLabel}
            </span>
          </div>
          <p className="truncate text-xs font-bold text-[#F2C14E]">
            {alert.title}
          </p>
          {alert.body && (
            <p className="line-clamp-2 text-[11px] text-slate-200 leading-snug">
              {alert.body}
            </p>
          )}
          {attachmentUrl && (
            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-200 underline">
              <FileText className="w-3 h-3" />
              Abrir {attachmentName}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {rightThumb ? (
            <button
              type="button"
              onClick={handleOpen}
              className="h-11 w-11 rounded-xl border border-[#F2C14E]/50 bg-slate-900 overflow-hidden"
              title="Ver detalle"
            >
              <img
                src={rightThumb}
                alt={alert.title || 'Vista previa'}
                className="h-full w-full object-cover"
              />
            </button>
          ) : (
            <div className="h-11 w-11 rounded-xl border border-[#F2C14E]/40 bg-slate-900/90 flex items-center justify-center">
              <KindBadgeIcon kind={kind} />
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar aviso"
            className="rounded-lg px-2 py-1 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
