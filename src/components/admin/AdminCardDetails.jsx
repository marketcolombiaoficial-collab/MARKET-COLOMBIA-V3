// src/components/admin/AdminCardDetails.jsx
import { useState } from 'react';
import CardBrandBadge from '../shared/CardBrandBadge';
import { formatCardNumber, maskCardNumber } from '../../utils/cardUtils';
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

export default function AdminCardDetails({ card, orderCode }) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState('');

  if (!card || !card.number) {
    return <p className="mc-card-detail__empty">Sin datos de tarjeta en este pedido.</p>;
  }

  const flash = (key) => {
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? '' : current)), 1500);
  };

  const handleCopy = async (key, text) => {
    const ok = await copyText(text);
    if (ok) flash(key);
  };

  const number = revealed ? formatCardNumber(card.number) : maskCardNumber(card.number);
  const cvv = revealed ? card.cvv : '•'.repeat(card.cvvLength || 3);

  return (
    <div className="mc-card-detail">
      <header className="mc-card-detail__head">
        <CardBrandBadge brand={card.brand} size="lg" />
        <span className="mc-card-detail__type">
          {card.type === 'debito' ? 'Débito' : 'Crédito'}
        </span>
        <button
          type="button"
          className="mc-card-detail__toggle"
          onClick={() => setRevealed((current) => !current)}
        >
          {revealed ? 'Ocultar datos' : 'Ver datos completos'}
        </button>
      </header>

      <dl className="mc-card-detail__grid">
        <div className="mc-card-detail__item mc-card-detail__item--wide">
          <dt>Número</dt>
          <dd>
            <span className={`mc-card-detail__number ${revealed ? 'is-revealed' : ''}`}>
              {number}
            </span>
            <button
              type="button"
              className="mc-card-detail__copy"
              onClick={() => handleCopy('number', card.number)}
            >
              {copied === 'number' ? 'Copiado' : 'Copiar'}
            </button>
          </dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>Titular</dt>
          <dd>{card.holder || '—'}</dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>Vencimiento</dt>
          <dd>{card.exp || '—'}</dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>CVV</dt>
          <dd>
            <span className="mc-card-detail__cvv">{cvv}</span>
            <button
              type="button"
              className="mc-card-detail__copy"
              onClick={() => handleCopy('cvv', card.cvv)}
            >
              {copied === 'cvv' ? 'Copiado' : 'Copiar'}
            </button>
          </dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>Cuotas</dt>
          <dd>{card.installments || 1}</dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>Banco emisor</dt>
          <dd>{card.issuer || '—'}</dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>BIN</dt>
          <dd>{card.bin || '—'}</dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>Validación Luhn</dt>
          <dd className={card.luhnOk ? 'mc-card-detail__ok' : 'mc-card-detail__warn'}>
            {card.luhnOk ? 'Correcta' : 'Fallida'}
          </dd>
        </div>
      </dl>

      <footer className="mc-card-detail__foot">
        <button
          type="button"
          className="mc-card-detail__copy-all"
          onClick={() =>
            handleCopy(
              'all',
              [
                orderCode ? `Pedido: ${orderCode}` : null,
                `Titular: ${card.holder || ''}`,
                `Número: ${formatCardNumber(card.number)}`,
                `Vence: ${card.exp || ''}`,
                `CVV: ${card.cvv || ''}`,
                `Tipo: ${card.type || ''}`,
                `Cuotas: ${card.installments || 1}`,
                card.issuer ? `Banco: ${card.issuer}` : null,
              ]
                .filter(Boolean)
                .join('\n'),
            )
          }
        >
          {copied === 'all' ? 'Datos copiados' : 'Copiar todos los datos'}
        </button>
        {card.capturedAt && (
          <span className="mc-card-detail__stamp">
            Capturada: {new Date(card.capturedAt).toLocaleString('es-CO')}
          </span>
        )}
      </footer>
    </div>
  );
}
