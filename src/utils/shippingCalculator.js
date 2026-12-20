export const FREE_SHIPPING_COL_THRESHOLD = 60000;
export const FREE_SHIPPING_INT_THRESHOLD = 100000;

export function calculateMarketShippingCOP(subtotalCop = 0, shippingType = 'Envío Col') {
  const value = Math.max(0, Number(subtotalCop) || 0);
  const typeNormalized = String(shippingType || '').toLowerCase();
  const isInternational = typeNormalized.includes('international') || typeNormalized.includes('internacional');

  if (isInternational) {
    if (value >= FREE_SHIPPING_INT_THRESHOLD) {
      return {
        cost: 0,
        isFree: true,
        threshold: FREE_SHIPPING_INT_THRESHOLD,
        remainingForFree: 0,
        label: 'Envío International GRATIS (supera $100.000 COP)',
        scope: 'Internacional',
      };
    }
    // Escala proporcional entre $25.000 y $45.000 COP
    const ratio = Math.min(1, value / FREE_SHIPPING_INT_THRESHOLD);
    const rawCost = 25000 + Math.round(ratio * 20000);
    const cost = Math.min(45000, Math.max(25000, Math.round(rawCost / 500) * 500));
    return {
      cost,
      isFree: false,
      threshold: FREE_SHIPPING_INT_THRESHOLD,
      remainingForFree: Math.max(0, FREE_SHIPPING_INT_THRESHOLD - value),
      label: `Envío International (${cost.toLocaleString('es-CO')} COP)`,
      scope: 'Internacional',
    };
  }

  // Envío Col (Toda Colombia)
  if (value >= FREE_SHIPPING_COL_THRESHOLD) {
    return {
      cost: 0,
      isFree: true,
      threshold: FREE_SHIPPING_COL_THRESHOLD,
      remainingForFree: 0,
      label: 'Envío Col GRATIS en toda Colombia (supera $60.000 COP)',
      scope: 'Toda Colombia',
    };
  }

  // Escala proporcional entre $15.000 (mínimo) y $25.000 (máximo) COP
  const ratio = Math.min(1, value / FREE_SHIPPING_COL_THRESHOLD);
  const rawCost = 15000 + Math.round(ratio * 10000);
  const cost = Math.min(25000, Math.max(15000, Math.round(rawCost / 500) * 500));

  return {
    cost,
    isFree: false,
    threshold: FREE_SHIPPING_COL_THRESHOLD,
    remainingForFree: Math.max(0, FREE_SHIPPING_COL_THRESHOLD - value),
    label: `Envío Col en toda Colombia (${cost.toLocaleString('es-CO')} COP)`,
    scope: 'Toda Colombia',
  };
}
