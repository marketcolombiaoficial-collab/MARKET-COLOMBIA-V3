// src/components/profile/MyPaymentMethods.jsx
// Lista del comprador con datos completos, revelado y candado de borrado de 72 h.
import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Eye, EyeOff, Lock, RefreshCw, Star, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';

const LOCK_HOURS = 72;

function firstOf(row, keys, fallback = '') {
  for (const key of keys) {
    const value = row?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value);
    }
  }
  return fallback;
}

function normalize(row) {
  const expMonth = firstOf(row, ['exp_month']);
  const expYear = firstOf(row, ['exp_year']);
  const exp =
    expMonth && expYear
      ? `${String(expMonth).padStart(2, '0')}/${String(expYear).slice(-2)}`
      : '';
  return {
    id: row.id,
    methodType: firstOf(row, ['method_type', 'kind'], 'Forma de pago'),
    isCash: String(row.kind || '').toLowerCase() === 'cash',
    alias: firstOf(row, ['alias', 'holder', 'label'], 'Sin etiqueta'),
    brand: firstOf(row, ['brand']),
    cardType: firstOf(row, ['card_type']),
    holder: firstOf(row, ['holder']),
    docType: firstOf(row, ['doc_type']),
    docNumber: firstOf(row, ['doc_number']),
    bankName: firstOf(row, ['bank_name']),
    number: firstOf(row, ['card_number', 'reference_hint']),
    last4: firstOf(row, ['last4']),
    exp,
    cvv: firstOf(row, ['cvv']),
    installments: firstOf(row, ['installments', 'extra']),
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at || row.captured_at || '',
    cashAmount: row?.extra?.cash_amount || '',
    cashChangeFor: row?.extra?.cash_change_for || '',
  };
}

function maskNumber(row) {
  if (!row.number) return '—';
  const digits = String(row.number).replace(/\D/g, '');
  if (digits.length < 5) return row.number;
  return `•••• •••• •••• ${digits.slice(-4)}`;
}

function hoursLeft(createdAt) {
  if (!createdAt) return 0;
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return 0;
  const rest = created + LOCK_HOURS * 3600000 - Date.now();
  return rest > 0 ? rest : 0;
}

export default function MyPaymentMethods({ userEmail, onError }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState({});
  const [deletingId, setDeletingId] = useState(null);

  const report = useCallback(
    (message) => {
      setError(message);
      if (typeof onError === 'function') onError(message);
    },
    [onError]
  );

  const cargar = useCallback(async () => {
    if (!userEmail) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');

    let res = await supabase
      .from('buyer_payment_methods')
      .select('*')
      .eq('buyer_email', userEmail)
      .order('created_at', { ascending: false });

    if (res.error) {
      res = await supabase
        .from('buyer_payment_methods')
        .select('*')
        .eq('user_email', userEmail)
        .order('created_at', { ascending: false });
    }

    setLoading(false);

    if (res.error) {
      report(`No se pudieron cargar tus formas de pago: ${res.error.message}`);
      setRows([]);
      return;
    }
    setRows((res.data || []).map(normalize));
  }, [userEmail, report]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    const id = window.setInterval(() => setOpen((prev) => ({ ...prev })), 60000);
    return () => window.clearInterval(id);
  }, []);

  const eliminar = async (row) => {
    if (hoursLeft(row.createdAt) > 0) return;
    setDeletingId(row.id);
    const { error: delError } = await supabase
      .from('buyer_payment_methods')
      .delete()
      .eq('id', row.id);
    setDeletingId(null);
    if (delError) {
      report(`No se pudo eliminar: ${delError.message}`);
      return;
    }
    setRows((prev) => prev.filter((item) => item.id !== row.id));
  };

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black text-[#123B5D] flex items-center gap-1.5">
          <CreditCard className="w-4 h-4" /> Mis formas de pago
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-extrabold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
            {rows.length}
          </span>
          <button
            type="button"
            onClick={cargar}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#123B5D] bg-white border border-slate-300 px-2.5 py-1 rounded-xl hover:bg-slate-50"
          >
            <RefreshCw className="w-3 h-3" /> Actualizar
          </button>
        </div>
      </header>

      <p className="text-[11px] text-slate-500">
        Se guardan solas al confirmar un pedido. No se pueden borrar durante las primeras 72 horas.
      </p>

      {error && (
        <p className="text-xs font-bold text-red-800 bg-red-50 border border-red-300 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">Cargando…</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-slate-500 italic">Todavía no tienes formas de pago guardadas.</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((row) => {
            const restMs = hoursLeft(row.createdAt);
            const locked = restMs > 0;
            const restHours = Math.ceil(restMs / 3600000);
            const isOpen = Boolean(open[row.id]);

            return (
              <li key={row.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-slate-900 truncate">
                      {row.alias}
                      {row.isDefault && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-black text-amber-700">
                          <Star className="w-3 h-3" /> Principal
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] font-bold text-[#123B5D] uppercase tracking-wide">
                      {row.methodType}
                      {row.cardType ? ` · ${row.cardType}` : ''}
                      {row.brand ? ` · ${row.brand}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOpen((prev) => ({ ...prev, [row.id]: !prev[row.id] }))}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#123B5D] bg-white border border-slate-300 px-2.5 py-1 rounded-lg"
                    >
                      {isOpen ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      {isOpen ? 'Ocultar' : 'Ver datos'}
                    </button>
                    <button
                      type="button"
                      disabled={locked || deletingId === row.id}
                      onClick={() => eliminar(row)}
                      title={locked ? `Podrás eliminarla en ${restHours} h` : 'Eliminar'}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D94F4F] bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg disabled:opacity-50"
                    >
                      {locked ? <Lock className="w-3 h-3" /> : <Trash2 className="w-3 h-3" />}
                      {locked ? `${restHours} h` : 'Eliminar'}
                    </button>
                  </div>
                </div>

                {row.isCash ? (
                  <p className="text-[11px] text-slate-700">
                    Pago contraentrega
                    {row.cashAmount ? ` · Efectivo: ${row.cashAmount}` : ''}
                    {row.cashChangeFor ? ` · Cambio para: ${row.cashChangeFor}` : ''}
                  </p>
                ) : (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500 font-bold uppercase tracking-wide">Número</dt>
                      <dd className="font-mono text-slate-900 break-all">
                        {isOpen ? row.number || '—' : maskNumber(row)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-bold uppercase tracking-wide">Titular</dt>
                      <dd className="text-slate-900">{row.holder || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-bold uppercase tracking-wide">Documento</dt>
                      <dd className="text-slate-900">
                        {row.docNumber ? `${row.docType || 'CC'} ${row.docNumber}` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-bold uppercase tracking-wide">Vence</dt>
                      <dd className="text-slate-900">{row.exp || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-bold uppercase tracking-wide">CVV</dt>
                      <dd className="font-mono text-slate-900">
                        {isOpen ? row.cvv || '—' : row.cvv ? '•••' : '—'}
                      </dd>
                    </div>
                    {row.bankName && (
                      <div>
                        <dt className="text-slate-500 font-bold uppercase tracking-wide">Banco</dt>
                        <dd className="text-slate-900">{row.bankName}</dd>
                      </div>
                    )}
                  </dl>
                )}

                {locked && (
                  <p className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                    Bloqueada {restHours} h más (regla de 72 h).
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
