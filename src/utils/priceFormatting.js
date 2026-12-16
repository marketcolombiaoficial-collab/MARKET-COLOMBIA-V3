export function formatCOP(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(num);
}

export function getPriceOfferDetails(product = {}) {
  const currentPrice = Number(product.price ?? product.sale_price ?? 0) || 0;
  const rawComparePrice =
    Number(
      product.compare_at_price ??
        product.original_price ??
        product.old_price ??
        product.list_price ??
        0
    ) || 0;

  const hasDiscount = rawComparePrice > currentPrice && currentPrice > 0;
  const savingsAmount = hasDiscount ? rawComparePrice - currentPrice : 0;
  const discountPercent = hasDiscount
    ? Math.round(((rawComparePrice - currentPrice) / rawComparePrice) * 100)
    : 0;

  return {
    currentPrice,
    comparePrice: hasDiscount ? rawComparePrice : 0,
    hasDiscount,
    savingsAmount,
    discountPercent,
    formattedCurrent: formatCOP(currentPrice),
    formattedCompare: hasDiscount ? formatCOP(rawComparePrice) : '',
    formattedSavings: hasDiscount ? formatCOP(savingsAmount) : '',
  };
}
