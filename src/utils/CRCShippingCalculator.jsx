import React, { useMemo } from 'react';
import {
  SHIPPING_TIERS,
  FREE_SHIPPING_COL_THRESHOLD,
  FREE_SHIPPING_INT_THRESHOLD,
  calculateMarketShippingCost,
  calculateCartShippingCOP,
} from './shippingCalculator';
import { formatCOP } from './formatCOP';

export {
  SHIPPING_TIERS,
  FREE_SHIPPING_COL_THRESHOLD,
  FREE_SHIPPING_INT_THRESHOLD,
  calculateMarketShippingCost,
  calculateCartShippingCOP,
};

export function ProfileCartSummary({
  items = [],
  shippingType = 'Envío Col',
  shippingTier = 'Estándar',
}) {
  const quote = useMemo(
    () => calculateCartShippingCOP(items, shippingType, shippingTier),
    [items, shippingType, shippingTier]
  );

  return (
    <div className="bg-gradient-to-r from-[#0C2942] to-[#123B5D] text-white rounded-2xl p-4 space-y-2 text-xs shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold uppercase tracking-wide text-[#F2C14E]">
          {shippingType} · {quote.scope}
        </span>
        {quote.isFree ? (
          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
            Envío GRATIS
          </span>
        ) : (
          <span className="text-[11px] font-bold text-slate-200">
            {quote.tier} · {quote.eta}
          </span>
        )}
      </div>

      <div className="flex justify-between text-slate-200">
        <span>Subtotal productos:</span>
        <strong className="text-white">{formatCOP(quote.subtotal)}</strong>
      </div>

      <div className="flex justify-between text-slate-200">
        <span>Envío ({quote.tier}):</span>
        <strong className={quote.isFree ? 'text-emerald-300' : 'text-white'}>
          {quote.isFree ? 'GRATIS (Apartado Gratis)' : formatCOP(quote.cost)}
        </strong>
      </div>

      <div className="flex justify-between items-center pt-2 border-t border-white/15 text-sm">
        <span className="font-bold text-slate-100">Total estimado:</span>
        <strong className="text-[#F2C14E] font-black text-lg">
          {formatCOP(quote.total)}
        </strong>
      </div>

      {quote.freeBucket && (
        <p className="text-[11px] text-emerald-200 font-semibold">{quote.freeBucket}</p>
      )}
    </div>
  );
}
