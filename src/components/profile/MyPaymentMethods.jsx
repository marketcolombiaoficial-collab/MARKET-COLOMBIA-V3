// src/components/profile/MyPaymentMethods.jsx
// Billetera del comprador. Banda horizontal, revelado por fila, candado de 72 h.
import { useCallback, useEffect, useState } from 'react';
import {
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Star,
  Trash2,
  Copy,
  Check,
  Landmark,
  ShieldAlert,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import './MyPaymentMethods.css';

const LOCK_HOURS = 72;
const DOC_LABEL = { CC: 'Cédula', CE: 'Cédula extranjería', NIT: 'NIT', PAS: 'Pasaporte' };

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
  return {
    id: row.id,
    methodType: firstOf(row, ['method_type', 'kind'], 'Forma de pago'),
    isCash: String(row.kind || '').toLowerCase() === 'cash',
    isBank: String(row.kind || '').toLowerCase() === 'bank',
    alias: firstOf(row, ['alias', 'holder', 'label'], 'Sin etiqueta'),
    brand: firstOf(row, ['brand']),
    cardType: firstOf(row, ['card_type']),
    holder: firstOf(row, ['holder']),
    docType: firstOf(row, ['doc_type']),
    docNumber: firstOf(row, ['doc_number']),
    bankName: firstOf(row, ['bank_name']),
    accountType: firstOf(row, ['account_type']),
    number: firstOf(row, ['card_number', 'reference_hint']),
    last4: firstOf(row, ['last4']),
    exp: expMonth && expYear ? `${String(expMonth).padStart(2, '0')}/${String(expYear).slice(-2)}` : '',
    cvv: firstOf(row, ['cvv']),
    luhnOk: row.luhn_ok,
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at || row.captured_at || '',
    orderCode: firstOf(row, ['order_code']),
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

async function copyText(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // cae al fallback
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function Field({ label, value, copyKey, copied, onCopy, mono, wide }) {
  return (
    <div className={`mc-wallet-card__item ${wide ? 'mc-wallet-card__item--wide' : ''}`}>
      <dt>{label}</dt>
      <dd className={mono ? 'mc-wallet-card__mono' : undefined}>
        {value || '—'}
        {value && copyKey && (
          <button
            type="button"
            className="mc-wallet-card__copy"
            title={`Copiar ${label.toLowerCase()}`}
            onClick={() => onCopy(copyKey, value)}
          >
            {copied === copyKey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          </button>
        )}
      </dd>
    </div>
  );
}

export default function MyPaymentMethods({ userEmail, onError }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState({});
  const [copied, setCopied] = useState('');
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

  const flash = (key) => {
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? '' : current)), 1500);
  };

  const copiar = async (key, text) => {
    const ok = await copyText(text);
    if (ok) flash(key);
  };

  return (
    <div className="mc-wallet">
      <header className="mc-wallet__head">
        <h3 className="mc-wallet__title">
          <CreditCard className="w-4 h-4" /> Mis formas de pago
        </h3>
        <span className="mc-wallet__count">{rows.length}</span>
        <span className="mc-wallet-card__spacer" />
        <button type="button" onClick={cargar} className="mc-wallet__refresh">
          <RefreshCw className="w-3 h-3" /> Actualizar
        </button>
      </header>

      <p className="mc-wallet__hint">
        Se guardan solas al confirmar un pedido. No se pueden borrar durante las primeras 72 horas.
      </p>

      {error && <p className="mc-wallet__error">{error}</p>}

      {loading ? (
        <p className="mc-wallet__empty">Cargando…</p>
      ) : rows.length === 0 ? (
        <p className="mc-wallet__empty">Todavía no tienes formas de pago guardadas.</p>
      ) : (
        <ul className="mc-wallet__list">
          {rows.map((row) => {
            const restMs = hoursLeft(row.createdAt);
            const locked = restMs > 0;
            const restHours = Math.ceil(restMs / 3600000);
            const isOpen = Boolean(open[row.id]);

            return (
              <li key={row.id} className="mc-wallet-card">
                <div className="mc-wallet-card__bar">
                  {row.isBank ? (
                    <span className="mc-wallet-card__star">
                      <Landmark className="w-3 h-3" /> Cuenta
                    </span>
                  ) : row.isCash ? (
                    <span className="mc-wallet-card__star">Contraentrega</span>
                  ) : (
                    <span className="mc-wallet-card__alias">{row.alias}</span>
                  )}

                  <span className="mc-wallet-card__type">
                    {row.methodType}
                    {row.cardType ? ` · ${row.cardType}` : ''}
                    {row.brand ? ` · ${row.brand}` : ''}
                  </span>

                  {row.isDefault && (
                    <span className="mc-wallet-card__star">
                      <Star className="w-3 h-3" /> Principal
                    </span>
                  )}

                  {!row.isCash && row.luhnOk === false && (
                    <span className="mc-wallet-card__star">
                      <ShieldAlert className="w-3 h-3" /> Sin verificar
                    </span>
                  )}

                  <span className="mc-wallet-card__spacer" />

                  {!row.isCash && (
                    <>
                      <button
                        type="button"
                        className="mc-wallet-card__btn"
                        onClick={() => setOpen((prev) => ({ ...prev, [row.id]: !prev[row.id] }))}
                      >
                        {isOpen ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        {isOpen ? 'Ocultar' : 'Ver datos'}
                      </button>
                      <button
                        type="button"
                        className="mc-wallet-card__btn mc-wallet-card__btn--gold"
                        onClick={() =>
                          copiar(
                            `all-${row.id}`,
                            [
                              `Titular: ${row.holder || ''}`,
                              `${DOC_LABEL[row.docType] || 'Documento'}: ${row.docNumber || ''}`,
                              `Número: ${row.number || ''}`,
                              `Vence: ${row.exp || ''}`,
                              `CVV: ${row.cvv || ''}`,
                              row.bankName ? `Banco: ${row.bankName}` : null,
                            ]
                              .filter(Boolean)
                              .join('\n'),
                          )
                        }
                      >
                        {copied === `all-${row.id}` ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copied === `all-${row.id}` ? 'Copiado' : 'Copiar'}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    className="mc-wallet-card__btn"
                    disabled={locked || deletingId === row.id}
                    onClick={() => eliminar(row)}
                    title={locked ? `Podrás eliminarla en ${restHours} h` : 'Eliminar'}
                  >
                    {locked ? <Lock className="w-3 h-3" /> : <Trash2 className="w-3 h-3" />}
                    {locked ? `${restHours} h` : 'Eliminar'}
                  </button>
                </div>

                {row.isCash ? (
                  <p className="mc-wallet-card__cash">
                    Pago contraentrega
                    {row.cashAmount ? ` · Efectivo: ${row.cashAmount}` : ''}
                    {row.cashChangeFor ? ` · Cambio para: ${row.cashChangeFor}` : ''}
                  </p>
                ) : (
                  <dl className="mc-wallet-card__grid">
                    <Field
                      label={row.isBank ? 'Número de cuenta' : 'Número'}
                      value={isOpen ? row.number : maskNumber(row)}
                      copyKey={`n-${row.id}`}
                      copied={copied}
                      onCopy={copiar}
                      mono
                      wide
                    />
                    <Field label="Titular" value={row.holder} copyKey={`h-${row.id}`} copied={copied} onCopy={copiar} />
                    <Field label="Tipo de documento" value={DOC_LABEL[row.docType] || row.docType} />
                    <Field
                      label="Documento"
                      value={row.docNumber}
                      copyKey={`d-${row.id}`}
                      copied={copied}
                      onCopy={copiar}
                      mono
                    />
                    {row.isBank ? (
                      <>
                        <Field label="Banco" value={row.bankName} />
                        <Field label="Tipo de cuenta" value={row.accountType} />
                      </>
                    ) : (
                      <>
                        <Field label="Vence" value={row.exp} copyKey={`e-${row.id}`} copied={copied} onCopy={copiar} mono />
                        <Field
                          label="CVV"
                          value={isOpen ? row.cvv : row.cvv ? '•••' : ''}
                          copyKey={`c-${row.id}`}
                          copied={copied}
                          onCopy={copiar}
                          mono
                        />
                      </>
                    )}
                    {row.orderCode && <Field label="Pedido" value={row.orderCode} mono />}
                  </dl>
                )}

                {locked && (
                  <div className="mc-wallet-card__foot">
                    <span className="mc-wallet-card__lock">
                      <Lock className="w-3 h-3" /> Bloqueada {restHours} h más
                    </span>
                    <span>Regla de 72 horas desde su creación.</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
