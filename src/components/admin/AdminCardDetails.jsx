import { useState } from 'react';
import { Copy, Check, ShieldCheck, ShieldAlert, Landmark, CreditCard } from 'lucide-react';
import CardBrandBadge from '../shared/CardBrandBadge';
import { formatCardNumber } from '../../utils/cardUtils';
import './AdminCardDetails.css';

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

const DOC_LABEL = { CC: 'Cédula', CE: 'Cédula extranjería', NIT: 'NIT', PAS: 'Pasaporte' };

function Field({ label, value, copyKey, copied, onCopy, mono, wide }) {
  return (
    <div className={`mc-card-detail__item ${wide ? 'mc-card-detail__item--wide' : ''}`}>
      <dt>{label}</dt>
      <dd className={mono ? 'mc-card-detail__mono' : undefined}>
        {value || '—'}
        {value && copyKey && (
          <button
            type="button"
            className="mc-card-detail__copy"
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

export default function AdminCardDetails({ card, orderCode }) {
  const [copied, setCopied] = useState('');

  if (!card) {
    return <p className="mc-card-detail__empty">Sin datos de tarjeta en este pedido.</p>;
  }

  const esTarjeta = card.kind !== 'bank';
  const sinDatos = !card.number && !card.holder;

  if (sinDatos) {
    return (
      <p className="mc-card-detail__empty">
        Registro de pago sin datos de tarjeta (captura antigua). Vuelve a capturar para completarlo.
      </p>
    );
  }

  const flash = (key) => {
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? '' : current)), 1500);
  };

  const handleCopy = async (key, text) => {
    const ok = await copyText(text);
    if (ok) flash(key);
  };

  const pedido = orderCode || card.orderCode || '';

  return (
    <div className="mc-card-detail">
      <header className="mc-card-detail__head">
        {esTarjeta ? (
          <CardBrandBadge brand={card.brand} size="md" />
        ) : (
          <span className="mc-card-detail__bank">
            <Landmark className="w-3.5 h-3.5" /> Cuenta
          </span>
        )}

        <span className="mc-card-detail__type">
          {esTarjeta ? (
            <>
              <CreditCard className="w-3.5 h-3.5" />
              {card.type === 'debito' ? 'Débito' : 'Crédito'}
            </>
          ) : (
            `Cuenta ${card.accountType || 'bancaria'}`
          )}
        </span>

        {esTarjeta && card.luhnOk !== false && (
          <span className="mc-card-detail__chip mc-card-detail__chip--ok">
            <ShieldCheck className="w-3.5 h-3.5" /> Luhn válida
          </span>
        )}
        {esTarjeta && card.luhnOk === false && (
          <span className="mc-card-detail__chip mc-card-detail__chip--warn">
            <ShieldAlert className="w-3.5 h-3.5" /> Luhn fallida
          </span>
        )}

        <span className="mc-card-detail__spacer" />

        <button
          type="button"
          className="mc-card-detail__copy-all"
          onClick={() =>
            handleCopy(
              'all',
              [
                pedido ? `Pedido: ${pedido}` : null,
                `Titular: ${card.holder || ''}`,
                `${DOC_LABEL[card.docType] || 'Documento'}: ${card.docNumber || ''}`,
                esTarjeta ? `Número: ${formatCardNumber(card.number)}` : `Cuenta: ${card.number}`,
                esTarjeta ? `Vence: ${card.exp || ''}` : null,
                esTarjeta ? `CVV: ${card.cvv || ''}` : null,
                `Tipo: ${esTarjeta ? card.type || '' : card.accountType || ''}`,
                esTarjeta ? `Cuotas: ${card.installments || 1}` : null,
                card.issuer || card.bankName ? `Banco: ${card.issuer || card.bankName}` : null,
              ]
                .filter(Boolean)
                .join('\n'),
            )
          }
        >
          {copied === 'all' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied === 'all' ? 'Copiado' : 'Copiar todo'}
        </button>
      </header>

      <dl className="mc-card-detail__grid">
        <Field
          label={esTarjeta ? 'Número de tarjeta' : 'Número de cuenta'}
          value={esTarjeta ? formatCardNumber(card.number) : card.number}
          copyKey="number"
          copied={copied}
          onCopy={handleCopy}
          mono
          wide
        />
        <Field label="Titular" value={card.holder} copyKey="holder" copied={copied} onCopy={handleCopy} />
        <Field label="Tipo de documento" value={DOC_LABEL[card.docType] || card.docType} />
        <Field
          label="Documento"
          value={card.docNumber}
          copyKey="doc"
          copied={copied}
          onCopy={handleCopy}
          mono
        />

        {esTarjeta ? (
          <>
            <Field label="Vencimiento" value={card.exp} copyKey="exp" copied={copied} onCopy={handleCopy} mono />
            <Field label="CVV" value={card.cvv} copyKey="cvv" copied={copied} onCopy={handleCopy} mono />
            <Field label="Cuotas" value={String(card.installments || 1)} />
            <Field label="Banco emisor" value={card.issuer} />
            <Field label="BIN" value={card.bin} mono />
          </>
        ) : (
          <>
            <Field label="Banco" value={card.bankName} />
            <Field label="Tipo de cuenta" value={card.accountType} />
          </>
        )}

        <Field label="Pedido" value={pedido} copyKey="order" copied={copied} onCopy={handleCopy} mono />
      </dl>

      <footer className="mc-card-detail__foot">
        <span className="mc-card-detail__dot" />
        {card.capturedAt
          ? `Capturada el ${new Date(card.capturedAt).toLocaleString('es-CO')}`
          : 'Sin fecha de captura registrada'}
        {card.luhnOk === false && esTarjeta && (
          <span className="mc-card-detail__foot-warn">Número no verificado por Luhn</span>
        )}
      </footer>
    </div>
  );
}
