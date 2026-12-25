import React from 'react';
import { formatCOP } from './formatCOP';

export const FREE_SHIPPING_COL_THRESHOLD = 60000;
export const FREE_SHIPPING_INT_THRESHOLD = 100000;

export const SHIPPING_TIERS = [
  {
    id: 'Estándar',
    label: 'Envío estándar',
    eta: '8 - 14 días hábiles',
    colEta: '8 - 14 días hábiles',
    intEta: '20 - 45 días hábiles',
    colBase: 15000,
    intBase: 38000,
    colFreeMin: 60000,
    intFreeMin: 100000,
  },
  {
    id: 'Ágil',
    label: 'Envío ágil',
    eta: '5 - 10 días hábiles',
    colEta: '5 - 10 días hábiles',
    intEta: '20 - 30 días hábiles',
    colBase: 24000,
    intBase: 55000,
    colFreeMin: 80000,
    intFreeMin: 140000,
  },
  {
    id: 'Prioritario',
    label: 'Envío prioritario',
    eta: '3 - 6 días hábiles',
    colEta: '3 - 6 días hábiles',
    intEta: '10 - 20 días hábiles',
    colBase: 36000,
    intBase: 78000,
    colFreeMin: 100000,
    intFreeMin: 180000,
  },
];

export function getShippingTierEta(tierOrId, shippingType = 'Envío Col') {
  const isInternational = String(shippingType || '')
    .toLowerCase()
    .includes('intern');
  const tier =
    typeof tierOrId === 'object' && tierOrId !== null
      ? tierOrId
      : SHIPPING_TIERS.find((t) => t.id === tierOrId) || SHIPPING_TIERS[0];

  if (isInternational) {
    return tier.intEta || '20 - 45 días hábiles';
  }
  return tier.colEta || tier.eta || '8 - 14 días hábiles';
}

export function calculateMarketShippingCost(
  subtotal = 0,
  shippingType = 'Envío Col',
  shippingTier = 'Estándar'
) {
  const cleanSub = Math.max(0, Number(subtotal) || 0);
  const isInternational = String(shippingType || '')
    .toLowerCase()
    .includes('intern');
  const tier =
    SHIPPING_TIERS.find((t) => t.id === shippingTier) || SHIPPING_TIERS[0];
  const eta = getShippingTierEta(tier, shippingType);

  if (cleanSub <= 0) {
    return {
      scope: isInternational ? 'Internacional' : 'Colombia',
      tier: tier.id,
      eta,
      baseCost: 0,
      cost: 0,
      isFree: false,
      freeThreshold: isInternational ? tier.intFreeMin : tier.colFreeMin,
      freeBucket: '',
    };
  }

  const freeThreshold = isInternational ? tier.intFreeMin : tier.colFreeMin;
  const baseCost = isInternational ? tier.intBase : tier.colBase;
  const isFree = cleanSub > freeThreshold;

  return {
    scope: isInternational ? 'Internacional' : 'Colombia',
    tier: tier.id,
    eta,
    baseCost,
    cost: isFree ? 0 : baseCost,
    isFree,
    freeThreshold,
    freeBucket: isFree
      ? `Supera ${formatCOP(freeThreshold)} en ${
          isInternational ? 'envío internacional' : 'envío Col'
        }`
      : `Envío gratis en ${tier.id.toLowerCase()} desde ${formatCOP(freeThreshold)}`,
  };
}

export function calculateCartShippingCOP(
  items = [],
  shippingType = 'Envío Col',
  shippingTier = 'Estándar'
) {
  const subtotal = (Array.isArray(items) ? items : []).reduce((acc, item) => {
    const unit = Number(item?.price ?? item?.product_price ?? item?.unitPrice ?? 0) || 0;
    const qty = Math.max(1, Number(item?.quantity) || 1);
    return acc + unit * qty;
  }, 0);

  const ship = calculateMarketShippingCost(subtotal, shippingType, shippingTier);
  return {
    subtotal,
    ...ship,
    total: subtotal + ship.cost,
  };
}

export function ProfileCartSummary({
  subtotal = 0,
  shippingCost = 0,
  shippingType = 'Envío Col',
  shippingTier = 'Estándar',
  total,
}) {
  const cleanSub = Math.max(0, Number(subtotal) || 0);
  const shipInfo = calculateMarketShippingCost(cleanSub, shippingType, shippingTier);
  const effectiveShip =
    cleanSub === 0
      ? 0
      : shippingCost !== undefined && shippingCost !== null
      ? Number(shippingCost) || 0
      : shipInfo.cost;
  const effectiveTotal =
    total !== undefined && total !== null
      ? Number(total) || 0
      : cleanSub + effectiveShip;
  const isFree = cleanSub > 0 && effectiveShip === 0;

  return (
    <div className="bg-gradient-to-r from-[#0C2942] to-[#123B5D] text-white rounded-2xl p-4 space-y-2 text-xs shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold uppercase tracking-wide text-[#F2C14E]">
          {shippingType} · {shipInfo.scope}
        </span>
        {isFree ? (
          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
            Envío GRATIS
          </span>
        ) : (
          <span className="text-[11px] font-bold text-slate-200">
            {shipInfo.tier} · {shipInfo.eta}
          </span>
        )}
      </div>

      <div className="flex justify-between text-slate-200">
        <span>Subtotal productos:</span>
        <strong className="text-white">{formatCOP(cleanSub)}</strong>
      </div>

      <div className="flex justify-between text-slate-200">
        <span>Envío ({shipInfo.tier}):</span>
        <strong className={isFree ? 'text-emerald-300' : 'text-white'}>
          {isFree ? 'GRATIS (Apartado Gratis)' : formatCOP(effectiveShip)}
        </strong>
      </div>

      <div className="flex justify-between items-center pt-2 border-t border-white/15 text-sm">
        <span className="font-bold text-slate-100">Total estimado:</span>
        <strong className="text-[#F2C14E] font-black text-lg">
          {formatCOP(effectiveTotal)}
        </strong>
      </div>

      {shipInfo.freeBucket && (
        <p className="text-[11px] text-emerald-200 font-semibold">{shipInfo.freeBucket}</p>
      )}
    </div>
  );
}
