// src/components/shared/CardBrandBadge.jsx
import { detectBrand } from '../../utils/cardUtils';
import './CardBrandBadge.css';

const BRAND_LABELS = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'Amex',
  diners: 'Diners',
  discover: 'Discover',
  jcb: 'JCB',
  elo: 'Elo',
  hipercard: 'Hipercard',
  maestro: 'Maestro',
};

export default function CardBrandBadge({ brand, number, size = 'md' }) {
  const resolved = brand && brand !== 'unknown' ? brand : detectBrand(number || '').id;
  const id = resolved || 'unknown';
  const label = BRAND_LABELS[id] || 'Tarjeta';

  return (
    <span className={`mc-brand-badge mc-brand-badge--${size} mc-brand--${id}`} title={label}>
      {label}
    </span>
  );
}
