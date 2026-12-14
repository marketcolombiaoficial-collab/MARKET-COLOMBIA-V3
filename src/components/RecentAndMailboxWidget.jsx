import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Send, Trash2, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { formatCOP } from '../utils/formatCOP';
import { playSoftSound } from '../utils/uiSounds';

const RECENT_PRODUCTS_KEY = 'mc_recently_visited_v1';
const MAILBOX_STORAGE_KEY = 'mc_store_mailbox_v1';

export default function RecentAndMailboxWidget({ user }) {
  const [recentItems, setRecentItems] = useState([]);
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [messageType, setMessageType] = useState('Sugerencia');
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_PRODUCTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      setRecentItems(Array.isArray(parsed) ? parsed : []);
    } catch {
      setRecentItems([]);
    }
  }, []);

  useEffect(() => {
    if (user?.email) {
      setSenderEmail(user.email);
      setSenderName(
        user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email.split('@')[0]
      );
    }
  }, [user]);

  const handleClearRecent = () => {
    try {
      localStorage.removeItem(RECENT_PRODUCTS_KEY);
    } catch {
      // Ignorar
    }
    setRecentItems([]);
    playSoftSound('tap');
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageText.trim()) return;
    setSending(true);
    setStatusMsg('');

    const item = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender_name: (senderName || 'Visitante').trim(),
      sender_email: (senderEmail || '').trim().toLowerCase(),
      kind: messageType,
      message: messageText.trim(),
      status: 'Nuevo',
      created_at: new Date().toISOString(),
    };

    try {
      const raw = localStorage.getItem(MAILBOX_STORAGE_KEY);
      const list = Array.isArray(raw ? JSON.parse(raw) : []) ? JSON.parse(raw) : [];
      localStorage.setItem(MAILBOX_STORAGE_KEY, JSON.stringify([item, ...list]));
    } catch {
      // Ignorar
    }

    try {
      await supabase.from('store_feedback').insert([
        {
          sender_name: item.sender_name,
          sender_email: item.sender_email || null,
          kind: item.kind,
          message: item.message,
          status: item.status,
        },
      ]);
    } catch {
      // Si aún no existe la tabla en Supabase, queda guardado localmente para revisión
    }

    setSending(false);
    setMessageText('');
    setStatusMsg('Gracias, tu mensaje/sugerencia fue enviado.');
    playSoftSound('success');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {recentItems.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#123B5D] flex items-center gap-2">
              <Clock className="w-5 h-5" /> Visitados recientemente
            </h2>
            <button
              type="button"
              onClick={handleClearRecent}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#D94F4F]"
            >
              <Trash2 className="w-3.5 h-3.5" /> Limpiar historial
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {recentItems.map((item) => (
              <Link
                key={item.id || item.slug}
                to={`/producto/${item.slug}`}
                className="group rounded-2xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#123B5D] p-2.5 transition flex flex-col justify-between"
              >
                <img
                  src={item.image}
                  alt={item.title}
                  className="w-full h-24 object-contain rounded-xl bg-white"
                />
                <p className="text-xs font-bold text-slate-800 line-clamp-2 mt-2">
                  {item.title}
                </p>
                <p className="text-xs font-extrabold text-[#123B5D] mt-1">
                  {formatCOP(item.price)}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#123B5D]">
            Buzón de sugerencias y avisos
          </h2>
          <p className="text-xs text-slate-500">
            Cuéntanos qué producto te gustaría ver o déjanos un aviso para el equipo.
          </p>
        </div>

        <form onSubmit={handleSendMessage} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Tu nombre"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
          />
          <input
            type="email"
            placeholder="Tu correo (opcional)"
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
          />
          <select
            value={messageType}
            onChange={(e) => setMessageType(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white font-semibold"
          >
            <option value="Sugerencia">Sugerencia</option>
            <option value="Aviso">Aviso</option>
            <option value="Pregunta">Pregunta</option>
          </select>

          <textarea
            rows="2"
            required
            placeholder="Escribe tu sugerencia o aviso..."
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            className="sm:col-span-3 rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
          />

          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
            {statusMsg ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> {statusMsg}
              </span>
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-extrabold"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Enviando...' : 'Enviar al buzón'}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
