// src/components/profile/MyPaymentMethods.jsx
import React from 'react';
import { CreditCard, Trash2, Star } from 'lucide-react';

const METHOD_TYPES = [
  'Pago en casa',
  'Tarjeta',
  'Nequi',
  'Bancolombia',
  'Transferencia',
];

export default function MyPaymentMethods({
  paymentMethods = [],
  methods,
  payType,
  setPayType,
  payAlias,
  setPayAlias,
  alias,
  payHint,
  setPayHint,
  hint,
  payDefault,
  setPayDefault,
  defaultFlag,
  onAddPaymentPref,
  onDeletePaymentPref,
  onAdd,
  onDelete,
}) {
  const list = Array.isArray(paymentMethods)
    ? paymentMethods
    : Array.isArray(methods)
    ? methods
    : [];

  const aliasValue = payAlias ?? alias ?? '';
  const hintValue = payHint ?? hint ?? '';
  const isDefault = payDefault ?? defaultFlag ?? true;
  const typeValue = payType ?? 'Pago en casa';

  const handleAdd = onAddPaymentPref || onAdd;
  const handleDelete = onDeletePaymentPref || onDelete;

  const setAlias = (val) => {
    if (typeof setPayAlias === 'function') setPayAlias(val);
  };
  const setHint = (val) => {
    if (typeof setPayHint === 'function') setPayHint(val);
  };
  const setDefault = (val) => {
    if (typeof setPayDefault === 'function') setPayDefault(val);
  };

  const submit = (event) => {
    event.preventDefault();
    if (typeof handleAdd === 'function') handleAdd(event);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-extrabold text-[#123B5D] flex items-center gap-1.5">
          <CreditCard className="w-4 h-4" /> Formas de pago guardadas
        </h3>
        <p className="text-[11px] text-slate-500">
          Son referencias, no cobros automáticos. La tarjeta completa queda en cada pedido y solo la ve el
          administrador.
        </p>

        {list.length === 0 ? (
          <p className="text-xs text-slate-500 italic">
            Aún no tienes referencias guardadas.
          </p>
        ) : (
          <ul className="space-y-2">
            {list.map((pm) => (
              <li
                key={pm.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {pm.alias || 'Sin alias'}
                    {pm.is_default && (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-black text-amber-700">
                        <Star className="w-3 h-3" /> Principal
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-600 truncate">
                    {pm.method_type || 'Método'}
                    {pm.reference_hint ? ` · ${pm.reference_hint}` : ''}
                  </p>
                </div>
                {typeof handleDelete === 'function' && (
                  <button
                    type="button"
                    onClick={() => handleDelete(pm.id)}
                    title="Eliminar referencia"
                    className="text-slate-400 hover:text-[#D94F4F] p-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <form
        onSubmit={submit}
        className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3"
      >
        <h3 className="text-sm font-extrabold text-[#123B5D]">Agregar referencia</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tipo</label>
            <select
              value={typeValue}
              onChange={(e) => typeof setPayType === 'function' && setPayType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
            >
              {METHOD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Alias *</label>
            <input
              type="text"
              required
              value={aliasValue}
              onChange={(e) => setAlias(e.target.value)}
              placeholder="Ej: Mi tarjeta principal"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Referencia o pista <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <input
            type="text"
            value={hintValue}
            onChange={(e) => setHint(e.target.value)}
            placeholder="Ej: Visa •••• 1234"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>

        <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(isDefault)}
            onChange={(e) => setDefault(e.target.checked)}
          />
          Marcar como principal
        </label>

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] text-xs font-extrabold"
        >
          Guardar referencia
        </button>
      </form>
    </div>
  );
}
