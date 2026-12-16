import React from 'react';
import { getPriceOfferDetails } from '../utils/priceFormatting';

export default function ProductPriceBadge({ product = {}, freeShippingThreshold = 60000 }) {
  const offer = getPriceOfferDetails(product);
  const qualifiesFreeShipping =
    Boolean(product.free_shipping) || offer.currentPrice >= Number(freeShippingThreshold || 60000);

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-base font-extrabold text-[#123B5D]">
          {offer.formattedCurrent}
        </span>

        {offer.hasDiscount && (
          <>
            <span className="text-xs text-slate-400 line-through">
              {offer.formattedCompare}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
              -{offer.discountPercent}%
            </span>
          </>
        )}
      </div>

      {offer.hasDiscount && (
        <p className="text-[11px] font-semibold text-emerald-700">
          Ahorras {offer.formattedSavings}
        </p>
      )}

      {qualifiesFreeShipping && (
        <span className="inline-block text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
          Envío gratis disponible
        </span>
      )}
    </div>
  );
}
