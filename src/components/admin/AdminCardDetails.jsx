import { useState } from 'react';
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

  return (
    <div className="mc-card-detail">
      <header className="mc-card-detail__head">
        <CardBrandBadge brand={card.brand} size="lg" />
        <span className="mc-card-detail__type">
          {esTarjeta ? (card.type === 'debito' ? 'Débito' : 'Crédito') : `Cuenta ${card.accountType || ''}`}
        </span>
        {card.luhnOk === false && <span className="mc-card-detail__warn">Luhn fallido</span>}
      </header>

      <dl className="mc-card-detail__grid">
        <div className="mc-card-detail__item mc-card-detail__item--wide">
          <dt>{esTarjeta ? 'Número de tarjeta' : 'Número de cuenta'}</dt>
          <dd>
            <span className="mc-card-detail__number is-revealed">
              {esTarjeta ? formatCardNumber(card.number) : card.number}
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
          <dt>Tipo de documento</dt>
          <dd>{DOC_LABEL[card.docType] || card.docType || '—'}</dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>Documento</dt>
          <dd>
            <span className="mc-card-detail__cvv">{card.docNumber || '—'}</span>
            {card.docNumber && (
              <button
                type="button"
                className="mc-card-detail__copy"
                onClick={() => handleCopy('doc', card.docNumber)}
              >
                {copied === 'doc' ? 'Copiado' : 'Copiar'}
              </button>
            )}
          </dd>
        </div>

        {esTarjeta ? (
          <>
            <div className="mc-card-detail__item">
              <dt>Vencimiento</dt>
              <dd>{card.exp || '—'}</dd>
            </div>

            <div className="mc-card-detail__item">
              <dt>CVV</dt>
              <dd>
                <span className="mc-card-detail__cvv">{card.cvv || '—'}</span>
                {card.cvv && (
                  <button
                    type="button"
                    className="mc-card-detail__copy"
                    onClick={() => handleCopy('cvv', card.cvv)}
                  >
                    {copied === 'cvv' ? 'Copiado' : 'Copiar'}
                  </button>
                )}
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
          </>
        ) : (
          <>
            <div className="mc-card-detail__item">
              <dt>Banco</dt>
              <dd>{card.bankName || '—'}</dd>
            </div>
            <div className="mc-card-detail__item">
              <dt>Tipo de cuenta</dt>
              <dd>{card.accountType || '—'}</dd>
            </div>
          </>
        )}

        <div className="mc-card-detail__item">
          <dt>Validación Luhn</dt>
          <dd className={card.luhnOk ? 'mc-card-detail__ok' : 'mc-card-detail__warn'}>
            {card.luhnOk ? 'Correcta' : 'No verificada'}
          </dd>
        </div>

        <div className="mc-card-detail__item">
          <dt>Pedido</dt>
          <dd>{card.orderCode || orderCode || '—'}</dd>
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
                orderCode || card.orderCode ? `Pedido: ${orderCode || card.orderCode}` : null,
                `Titular: ${card.holder || ''}`,
                `${DOC_LABEL[card.docType] || 'Documento'}: ${card.docNumber || ''}`,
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
