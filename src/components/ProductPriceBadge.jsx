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
    <div className="flex flex-wrap items-baseline gap-2">
      {formattedCurrent && (
        <span className="text-sm font-extrabold text-[#123B5D]">
          {formattedCurrent}
        </span>
      )}

      {offer.hasDiscount && offer.formattedCompare && (
        <span className="text-sm font-semibold text-slate-400 line-through">
          {offer.formattedCompare}
        </span>
      )}
    </div>
  );
}
