const KIND_STYLES = {
  order: 'border-emerald-400 bg-slate-950/95 text-white',
  refund: 'border-amber-400 bg-slate-950/95 text-white',
  review: 'border-sky-400 bg-slate-950/95 text-white',
  promo: 'border-fuchsia-400 bg-slate-950/95 text-white',
};

export default function LiveAlertBanner({ alert, onClose, onOpen }) {
  if (!alert) return null;
  const style = KIND_STYLES[alert.kind] || KIND_STYLES.order;

  return (
    <div className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-3 rounded-2xl border-2 p-3 shadow-2xl ${style}`}>
      <img
        src={alert.icon}
        alt="Market Colombia"
        className="h-12 w-12 shrink-0 rounded-xl object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{alert.title}</p>
        <p className="line-clamp-2 text-xs text-slate-200">{alert.body}</p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => onOpen(alert.url)}
            className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-950"
          >
            Abrir
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-200"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
