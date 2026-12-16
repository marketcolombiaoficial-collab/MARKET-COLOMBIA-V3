import React from 'react';
import { getPriceOfferDetails } from '../utils/priceFormatting';

export default function ProductPriceBadge({ product = {} }) {
  const offer = getPriceOfferDetails(product) || {};
  const formattedCurrent =
    offer.formattedCurrent ||
    (Number(product?.price) > 0
      ? `$${Number(product.price).toLocaleString('es-CO')} COP`
      : '');

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline gap-2">
        {formattedCurrent && (
          <span className="text-base font-extrabold text-[#123B5D]">
            {formattedCurrent}
          </span>
        )}

        {offer.hasDiscount && (
          <>
            {offer.formattedCompare && (
              <span className="text-xs text-slate-400 line-through">
                {offer.formattedCompare}
              </span>
            )}
            {Number(offer.discountPercent) > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                -{offer.discountPercent}%
              </span>
            )}
          </>
        )}
      </div>

      {offer.hasDiscount && offer.formattedSavings && (
        <p className="text-[11px] font-semibold text-emerald-700">
          Ahorras {offer.formattedSavings}
        </p>
      )}
    </div>
  );
}
