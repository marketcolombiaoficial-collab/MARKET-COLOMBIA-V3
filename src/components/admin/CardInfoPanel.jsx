import { useCallback, useEffect, useState } from 'react';
import { fetchCardsForOrders, formatPan } from '../../lib/orderCards';

const TIPO = { credito: 'Crédito', debito: 'Débito' };

function Dato({ label, valor, mono, copiable }) {
  const [ok, setOk] = useState(false);
  const copiar = () => {
    navigator.clipboard.writeText(String(valor || ''));
    setOk(true);
    setTimeout(() => setOk(false), 1200);
  };
  return (
    <div className="flex flex-col">
      <span className="text-xs uppercase tracking-wide text-gray-500">{label}</span>
      <span className={`text-sm text-gray-900 ${mono ? 'font-mono break-all' : ''}`}>
        {valor || '—'}
        {copiable && valor && (
          <button type="button" onClick={copiar} className="ml-2 text-xs text-blue-600 underline">
            {ok ? 'copiado' : 'copiar'}
          </button>
        )}
      </span>
    </div>
  );
}

function Ficha({ c }) {
  const esTarjeta = c.kind !== 'bank';
  return (
    <div className="rounded-lg border border-gray-300 bg-white p-4">
      <strong className="mb-3 block text-sm uppercase tracking-wide text-gray-800">
        {esTarjeta
          ? `Tarjeta ${c.brand || ''} — ${TIPO[c.card_type] || c.card_type || 'sin tipo'}`
          : `Cuenta ${c.account_type || ''} — ${c.bank_name || ''}`}
      </strong>
      <div className="grid grid-cols-2 gap-3">
        <Dato label={esTarjeta ? 'Número' : 'Cuenta'} valor={esTarjeta ? formatPan(c.card_number) : c.card_number} mono copiable />
        {esTarjeta ? (
          <>
            <Dato label="Tipo" valor={TIPO[c.card_type] || c.card_type} />
            <Dato label="Marca" valor={c.brand} />
            <Dato label="Vence" valor={c.exp_month && c.exp_year ? `${String(c.exp_month).padStart(2, '0')}/${c.exp_year}` : ''} mono />
            <Dato label="CVV" valor={c.cvv} mono copiable />
            <Dato label="Bin" valor={c.bin} mono />
          </>
        ) : (
          <>
            <Dato label="Banco" valor={c.bank_name} />
            <Dato label="Tipo de cuenta" valor={c.account_type} />
          </>
        )}
        <Dato label="Titular" valor={c.holder} />
        <Dato label="Tipo de documento" valor={c.doc_type} />
        <Dato label="Documento" valor={c.doc_number} mono copiable />
        <Dato label="Orden" valor={c.order_code} mono />
        <Dato label="Registrado" valor={c.created_at ? new Date(c.created_at).toLocaleString('es-CO') : ''} />
      </div>
    </div>
  );
}

export default function CardInfoPanel({ orderCodes = [] }) {
  const [items, setItems] = useState([]);
  const [estado, setEstado] = useState('cargando');
  const [err, setErr] = useState('');

  const cargar = useCallback(async () => {
    setEstado('cargando');
    setErr('');
    const { data, error } = await fetchCardsForOrders(orderCodes);
    if (error) { setErr(`${error.code || ''} ${error.message}`.trim()); setItems([]); setEstado('error'); return; }
    setItems(data);
    setEstado(data.length ? 'ok' : 'vacio');
  }, [JSON.stringify(orderCodes)]);

  useEffect(() => { cargar(); }, [cargar]);

  return (
    <section className="space-y-3">
      <header className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-gray-800">
          Tarjetas {items.length > 0 && <span className="text-gray-400">({items.length})</span>}
        </h3>
        <button type="button" onClick={cargar} className="rounded border border-gray-300 px-3 py-1 text-xs hover:bg-gray-50">
          Recargar
        </button>
      </header>
      {estado === 'cargando' && <p className="text-sm text-gray-500">Cargando…</p>}
      {estado === 'error' && (
        <div className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">No se pudieron leer las tarjetas</p>
          <p className="font-mono text-xs">{err}</p>
        </div>
      )}
      {estado === 'vacio' && (
        <p className="rounded border border-dashed border-gray-300 p-3 text-sm text-gray-500">Sin tarjetas para estas órdenes.</p>
      )}
      {estado === 'ok' && items.map((c) => <Ficha key={c.id} c={c} />)}
    </section>
  );
}
