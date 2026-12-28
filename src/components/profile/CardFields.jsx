// src/components/profile/CardFields.jsx
// Formulario completo de tarjeta y de cuenta bancaria, con validación estricta.
import { useMemo } from 'react';
import CardBrandBadge from '../shared/CardBrandBadge';
import {
  ACCOUNT_TYPES,
  CARD_KINDS_SAFE,
  DOC_TYPES,
  detectBrand,
  formatCardNumber,
  formatExpiry,
  maxDigitsFor,
  onlyDigits,
} from '../../utils/cardUtils';
import './CardFields.css';

const KINDS = ['Débito', 'Crédito'];
const INSTALLMENT_OPTIONS = ['1', '3', '6', '12', '18', '24', '36'];

export default function CardFields({ value = {}, onChange, errors = {}, disabled = false }) {
  const brand = useMemo(() => detectBrand(value.number || ''), [value.number]);
  const cvvMax = brand.cvvLengths[brand.cvvLengths.length - 1];
  const isCredit = value.cardKind === 'Crédito';

  const patch = (part, raw) => {
    if (typeof onChange === 'function') onChange({ ...value, [part]: raw });
  };

  return (
    <div className="mc-card-fields">
      <p className="mc-card-fields__hint">
        Todos los campos son obligatorios. El número se valida con la longitud de la marca y el
        algoritmo de Luhn, así que un número inventado no pasa.
      </p>

      <div className="mc-card-fields__kinds">
        {KINDS.map((kind) => {
          const active = (value.cardKind || 'Crédito') === kind;
          return (
            <button
              key={kind}
              type="button"
              disabled={disabled}
              onClick={() => patch('cardKind', kind)}
              className={`mc-card-fields__kind ${active ? 'is-active' : ''}`}
            >
              Tarjeta de {kind.toLowerCase()}
            </button>
          );
        })}
      </div>

      <div className="mc-field">
        <label htmlFor="mc-card-holder">Nombre del titular</label>
        <input
          id="mc-card-holder"
          type="text"
          autoComplete="cc-name"
          placeholder="Nombres y apellidos como figuran en la tarjeta"
          value={value.holder || ''}
          disabled={disabled}
          onChange={(event) => patch('holder', event.target.value.toUpperCase())}
        />
        {errors.holder && <small className="mc-field__error">{errors.holder}</small>}
      </div>

      <div className="mc-card-fields__row">
        <div className="mc-field">
          <label htmlFor="mc-card-doctype">Tipo de documento</label>
          <select
            id="mc-card-doctype"
            value={value.docType || 'CC'}
            disabled={disabled}
            onChange={(event) => patch('docType', event.target.value)}
          >
            {DOC_TYPES.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.label}
              </option>
            ))}
          </select>
        </div>
        <div className="mc-field">
          <label htmlFor="mc-card-docnumber">Número de documento</label>
          <input
            id="mc-card-docnumber"
            type="text"
            inputMode="numeric"
            placeholder="Documento del titular"
            value={value.docNumber || ''}
            disabled={disabled}
            onChange={(event) => patch('docNumber', onlyDigits(event.target.value).slice(0, 15))}
          />
          {errors.docNumber && <small className="mc-field__error">{errors.docNumber}</small>}
        </div>
      </div>

      <div className="mc-field">
        <label htmlFor="mc-card-number">
          Número de tarjeta
          {String(value.number || '').length >= 4 && (
            <span className="mc-field__badge">
              <CardBrandBadge brand={brand.id} size="sm" />
            </span>
          )}
        </label>
        <input
          id="mc-card-number"
          type="text"
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder="0000 0000 0000 0000"
          value={formatCardNumber(value.number || '')}
          disabled={disabled}
          onChange={(event) =>
            patch('number', onlyDigits(event.target.value).slice(0, maxDigitsFor(brand)))
          }
        />
        {errors.number && <small className="mc-field__error">{errors.number}</small>}
      </div>

      <div className="mc-card-fields__row">
        <div className="mc-field">
          <label htmlFor="mc-card-exp">Vencimiento</label>
          <input
            id="mc-card-exp"
            type="text"
            inputMode="numeric"
            autoComplete="cc-exp"
            placeholder="MM/AA"
            value={formatExpiry(value.expiry || '')}
            disabled={disabled}
            onChange={(event) => patch('expiry', onlyDigits(event.target.value).slice(0, 4))}
          />
          {errors.expiry && <small className="mc-field__error">{errors.expiry}</small>}
        </div>

        <div className="mc-field">
          <label htmlFor="mc-card-cvv">
            CVV / CVC{' '}
            {brand.id !== 'unknown' && <span className="mc-field__soft">({cvvMax} dígitos)</span>}
          </label>
          <input
            id="mc-card-cvv"
            type="text"
            inputMode="numeric"
            autoComplete="cc-csc"
            placeholder={brand.id === 'amex' ? '0000' : '000'}
            value={value.cvv || ''}
            maxLength={cvvMax}
            disabled={disabled}
            onChange={(event) => patch('cvv', onlyDigits(event.target.value).slice(0, cvvMax))}
          />
          {errors.cvv && <small className="mc-field__error">{errors.cvv}</small>}
        </div>
      </div>

      <div className="mc-card-fields__row">
        {isCredit && (
          <div className="mc-field">
            <label htmlFor="mc-card-installments">Cuotas</label>
            <select
              id="mc-card-installments"
              value={value.installments || '1'}
              disabled={disabled}
              onChange={(event) => patch('installments', event.target.value)}
            >
              {INSTALLMENT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === '1' ? '1 cuota (sin diferir)' : `${option} cuotas`}
                </option>
              ))}
            </select>
            {errors.installments && <small className="mc-field__error">{errors.installments}</small>}
          </div>
        )}

        <div className="mc-field">
          <label htmlFor="mc-card-issuer">
            Banco emisor <span className="mc-field__soft">(opcional)</span>
          </label>
          <input
            id="mc-card-issuer"
            type="text"
            placeholder="Bancolombia, Davivienda, Nequi…"
            value={value.issuer || ''}
            disabled={disabled}
            onChange={(event) => patch('issuer', event.target.value)}
          />
          {errors.issuer && <small className="mc-field__error">{errors.issuer}</small>}
        </div>
      </div>

      <div className="mc-field">
        <label htmlFor="mc-card-postal">
          Código postal de facturación <span className="mc-field__soft">(opcional)</span>
        </label>
        <input
          id="mc-card-postal"
          type="text"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="Ej: 110111"
          value={value.billingPostalCode || ''}
          disabled={disabled}
          onChange={(event) => patch('billingPostalCode', event.target.value)}
        />
      </div>

      <label className="mc-card-fields__check">
        <input
          type="checkbox"
          checked={Boolean(value.saveToProfile ?? true)}
          disabled={disabled}
          onChange={(event) => patch('saveToProfile', event.target.checked)}
        />
        Guardar en la ficha del pedido para el administrador
      </label>
    </div>
  );
}
