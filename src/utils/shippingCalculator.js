import React from 'react';
import { formatCOP } from './formatCOP';

export const FREE_SHIPPING_COL_THRESHOLD = 60000;
export const FREE_SHIPPING_INT_THRESHOLD = 100000;

export const SHIPPING_TIERS = [
  { id: 'estandar', label: 'Estándar', multiplier: 1.0, eta: '3 - 6 días hábiles' },
  { id: 'agil', label: 'Ágil', multiplier: 1.25, eta: '2 - 4 días hábiles' },
  { id: 'prioritario', label: 'Prioritario', multiplier: 1.55, eta: '1 - 2 días hábiles' },
];

export function normalizeShippingTier(tier) {
  const raw = String(tier || '').toLowerCase();
  if (raw.includes('prior')) return 'Prioritario';
  if (raw.includes('agil') || raw.includes('ágil')) return 'Ágil';
  return 'Estándar';
}

export function isInternationalShippingType(shippingType) {
  const t = String(shippingType || '').toLowerCase();
  return t.includes('international') || t.includes('internacional');
}

export function isProductFreeShippingForType(productOrOrder, shippingType) {
  const isIntl = isInternationalShippingType(shippingType);
  const scope = String(productOrOrder?.free_shipping_scope || 'none').toLowerCase();
  const legacyFlag = Boolean(productOrOrder?.free_shipping_enabled);

  if (scope === 'both' || scope === 'all') return true;
  if (scope === 'col' && !isIntl) return true;
  if (scope === 'international' && isIntl) return true;
  if (legacyFlag && scope === 'none') return true;
  return false;
}

export function calculateMarketShippingCost(
  subtotalCop = 0,
  shippingType = 'Envío Col',
  tier = 'Estándar',
  productOrOrder = null
) {
  const value = Math.max(0, Number(subtotalCop) || 0);
  const isIntl = isInternationalShippingType(shippingType);
  const normalizedTier = normalizeShippingTier(tier);
  const tierObj =
    SHIPPING_TIERS.find((t) => t.label === normalizedTier) || SHIPPING_TIERS[0];

  if (isProductFreeShippingForType(productOrOrder, shippingType)) {
    return {
      cost: 0,
      isFree: true,
      freeBucket: 'Apartado Gratis (no cobrado al encargado)',
      tier: normalizedTier,
      eta: tierObj.eta,
      threshold: isIntl ? FREE_SHIPPING_INT_THRESHOLD : FREE_SHIPPING_COL_THRESHOLD,
      label: `Envío GRATIS (${shippingType} · ${normalizedTier}) — Apartado Gratis`,
      scope: isIntl ? 'Internacional' : 'Toda Colombia',
    };
  }

  if (isIntl) {
    if (value >= FREE_SHIPPING_INT_THRESHOLD) {
      return {
        cost: 0,
        isFree: true,
        freeBucket: 'Apartado Gratis (umbral internacional)',
        tier: normalizedTier,
        eta: tierObj.eta,
        threshold: FREE_SHIPPING_INT_THRESHOLD,
        label: `Envío International GRATIS (≥ $100.000 COP · ${normalizedTier})`,
        scope: 'Internacional',
      };
    }
    const ratio = Math.min(1, value / FREE_SHIPPING_INT_THRESHOLD);
    const baseCost = 25000 + Math.round(ratio * 20000);
    const scaled = Math.round((baseCost * tierObj.multiplier) / 500) * 500;
    const cost = Math.min(75000, Math.max(25000, scaled));
    return {
      cost,
      isFree: false,
      freeBucket: null,
      tier: normalizedTier,
      eta: tierObj.eta,
      threshold: FREE_SHIPPING_INT_THRESHOLD,
      label: `Envío International · ${normalizedTier} (${cost.toLocaleString('es-CO')} COP)`,
      scope: 'Internacional',
    };
  }

  if (value >= FREE_SHIPPING_COL_THRESHOLD) {
    return {
      cost: 0,
      isFree: true,
      freeBucket: 'Apartado Gratis (umbral Colombia)',
      tier: normalizedTier,
      eta: tierObj.eta,
      threshold: FREE_SHIPPING_COL_THRESHOLD,
      label: `Envío Col GRATIS (≥ $60.000 COP · ${normalizedTier})`,
      scope: 'Toda Colombia',
    };
  }

  const ratio = Math.min(1, value / FREE_SHIPPING_COL_THRESHOLD);
  const baseCost = 15000 + Math.round(ratio * 10000);
  const scaled = Math.round((baseCost * tierObj.multiplier) / 500) * 500;
  const cost = Math.min(42000, Math.max(15000, scaled));

  return {
    cost,
    isFree: false,
    freeBucket: null,
    tier: normalizedTier,
    eta: tierObj.eta,
    threshold: FREE_SHIPPING_COL_THRESHOLD,
    label: `Envío Col · ${normalizedTier} (${cost.toLocaleString('es-CO')} COP)`,
    scope: 'Toda Colombia',
  };
}

// Alias por compatibilidad con imports anteriores
export const calculateMarketShippingCOP = calculateMarketShippingCost;

export function calculateCartShippingCOP(
  items = [],
  shippingType = 'Envío Col',
  tier = 'Estándar'
) {
  const list = Array.isArray(items) ? items : [];
  const subtotal = list.reduce(
    (sum, item) =>
      sum + (Number(item?.price) || 0) * Math.max(1, Number(item?.quantity) || 1),
    0
  );

  const freeItem = list.find((item) =>
    calculateMarketShippingCost(
      (Number(item?.price) || 0) * Math.max(1, Number(item?.quantity) || 1),
      shippingType,
      tier,
      item
    ).isFree
  );

  const quote = calculateMarketShippingCost(
    subtotal,
    shippingType,
    tier,
    freeItem || null
  );

  return {
    subtotal,
    ...quote,
    total: subtotal + quote.cost,
  };
}

export function ProductShippingBox({
  product,
  quantity = 1,
  shippingType = 'Envío Col',
  shippingTier = 'Estándar',
  onChangeTier,
}) {
  const subtotal =
    (Number(product?.price) || 0) * Math.max(1, Number(quantity) || 1);
  const quote = calculateMarketShippingCost(
    subtotal,
    shippingType,
    shippingTier,
    product
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase text-[#123B5D]">
          {shippingType} · {quote.scope}
        </span>
        {quote.isFree ? (
          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
            Envío gratis · Apartado Gratis
          </span>
        ) : (
          <span className="text-xs font-black text-[#123B5D]">
            {formatCOP(quote.cost)}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {SHIPPING_TIERS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeTier?.(t.label)}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
              quote.tier === t.label
                ? 'bg-[#123B5D] text-white border-[#123B5D]'
                : 'bg-white text-slate-700 border-slate-300 hover:border-[#123B5D]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p className="text-[11px] text-slate-600">
        Entrega estimada: <strong>{quote.eta}</strong>
        {!quote.isFree && ` · Gratis desde ${formatCOP(quote.threshold)}`}
      </p>
    </div>
  );
}

export function ProfileCartSummary({
  items = [],
  shippingType = 'Envío Col',
  shippingTier = 'Estándar',
}) {
  const summary = calculateCartShippingCOP(items, shippingType, shippingTier);

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3 text-sm">
      <div className="flex items-center justify-between text-slate-700">
        <span>Subtotal productos</span>
        <span className="font-bold text-slate-900">{formatCOP(summary.subtotal)}</span>
      </div>

      <div className="flex items-center justify-between text-slate-700">
        <span>
          Envío ({shippingType} · {summary.tier})
        </span>
        {summary.isFree ? (
          <span className="font-extrabold text-emerald-700">GRATIS</span>
        ) : (
          <span className="font-bold text-slate-900">{formatCOP(summary.cost)}</span>
        )}
      </div>

      {summary.isFree && (
        <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
          {summary.freeBucket}
        </p>
      )}

      <div className="border-t pt-3 flex items-center justify-between text-base font-black text-[#123B5D]">
        <span>Total estimado</span>
        <span>{formatCOP(summary.total)}</span>
      </div>
    </div>
  );
}
