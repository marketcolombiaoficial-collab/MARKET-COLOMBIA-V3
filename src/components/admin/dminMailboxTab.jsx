import React from 'react';
import { Trash2, Reply } from 'lucide-react';

export default function AdminMailboxTab({
  mailboxItems = [],
  filteredMailboxItems = [],
  mailboxSearch = '',
  setMailboxSearch,
  mailboxReplyDrafts = {},
  setMailboxReplyDrafts,
  onRefreshMailbox,
  onUpdateMailboxStatus,
  onDeleteMailboxItem,
}) {
  return (
    <div className="space-y-4">
      <div className="mc-holo-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold text-white">
          Buzón de sugerencias y avisos ({filteredMailboxItems.length}/{mailboxItems.length})
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={mailboxSearch}
            onChange={(e) => setMailboxSearch(e.target.value)}
            placeholder="Buscar por asunto, correo, tipo o mensaje..."
            className="w-60 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={onRefreshMailbox}
            className="text-xs font-bold bg-slate-800 border border-slate-700 text-white px-3 py-1.5 rounded-xl hover:bg-slate-700"
          >
            Actualizar buzón
          </button>
        </div>
      </div>

      {filteredMailboxItems.length === 0 ? (
        <div className="mc-holo-panel rounded-3xl p-10 text-center text-sm text-slate-300">
          {mailboxItems.length === 0
            ? 'Aún no hay sugerencias ni avisos en el buzón.'
            : 'No hay avisos que coincidan con la búsqueda.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMailboxItems.map((m) => {
            const subjectText = m?.subject || m?.title || m?.topic || 'Sin asunto';
            const senderLabel = m?.sender_name || m?.buyer_name || 'Visitante';
            const emailLabel = m?.sender_email || m?.buyer_email || '';
            return (
              <div
                key={m.id}
                className="mc-holo-panel mc-holo-3d-card rounded-2xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-800 text-sky-200 border border-slate-700">
                        {m.kind || 'Sugerencia'}
                      </span>
                      <span className="text-xs font-bold text-white">{senderLabel}</span>
                      {emailLabel && (
                        <span className="text-xs text-slate-400">({emailLabel})</span>
                      )}
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          m.status === 'Resuelto'
                            ? 'bg-emerald-500/15 text-emerald-200'
                            : 'bg-amber-400/15 text-amber-200'
                        }`}
                      >
                        {m.status || 'Nuevo'}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-[#F2C14E] pt-1">
                      Asunto: {subjectText}
                    </p>
                    <p className="text-sm text-slate-200">{m.message}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMailboxStatus(
                          m.id,
                          m.status === 'Resuelto' ? 'Nuevo' : 'Resuelto'
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
                    >
                      {m.status === 'Resuelto' ? 'Marcar nuevo' : 'Marcar resuelto'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMailboxItem(m.id)}
                      className="p-2 rounded-lg bg-rose-500/15 text-rose-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={mailboxReplyDrafts[m.id] ?? m.admin_reply ?? ''}
                    onChange={(e) =>
                      setMailboxReplyDrafts((prev) => ({
                        ...prev,
                        [m.id]: e.target.value,
                      }))
                    }
                    placeholder="Respuesta oficial para el comprador..."
                    className="flex-1 rounded-xl border border-slate-700 px-3 py-2 text-xs bg-slate-900 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateMailboxStatus(m.id, 'Resuelto')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2C14E] text-slate-950 text-xs font-extrabold"
                  >
                    <Reply className="w-3.5 h-3.5" /> Responder y resolver
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
