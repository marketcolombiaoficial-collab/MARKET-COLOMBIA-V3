import React from 'react';
import { getPriceOfferDetails } from '../utils/priceFormatting';

function safeFormatCOP(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '';
  try {
    return `$${Math.round(num).toLocaleString('es-CO')} COP`;
  } catch {
    return `$${Math.round(num)} COP`;
  }
}

export default function ProductPriceBadge({ product = {} }) {
  const safeProduct = product && typeof product === 'object' ? product : {};

  let offer = {};
  try {
    offer = getPriceOfferDetails(safeProduct) || {};
  } catch {
    offer = {};
  }

  const formattedCurrent =
    offer.formattedCurrent || safeFormatCOP(safeProduct.price);

  const formattedCompare =
    offer.hasDiscount && offer.formattedCompare
      ? offer.formattedCompare
      : '';

  return (
    <div className="flex flex-wrap items-baseline gap-2">
      {formattedCurrent && (
        <span className="text-sm font-extrabold text-[#123B5D]">
          {formattedCurrent}
        </span>
      )}

      {formattedCompare && (
        <span className="text-sm font-semibold text-slate-400 line-through">
          {formattedCompare}
        </span>
      )}
    </div>
  );
}
