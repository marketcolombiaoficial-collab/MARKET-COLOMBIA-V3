// src/utils/paymentSummary.js
// El snapshot de pago viaja dentro de `orders` y el comprador lo lee con select('*').
// Por eso aquí NO se guardan número, CVV, vencimiento ni titular: solo método y tipo.
// Los datos sensibles viven en `order_cards` (ver utils/cardUtils.js + services/orderCardsService.js).

export function normalizeDigits(raw = '') {
  return String(raw || '').replace(/\D+/g, '');
}

export function detectCardBrand(rawNumber = '') {
  const digits = normalizeDigits(rawNumber);
  if (digits.startsWith('4')) return 'Visa';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Tarjeta';
}

export function buildPaymentSnapshot({
  paymentMethod = 'Tarjeta',
  cardSubtype = 'debit', // 'debit' | 'credit' | 'cash'
  installments = '1',
  billingPostalCode = '',
  saveCardToProfile = false,
  cashAmount = '',
  cashChangeFor = '',
  cashNotes = '',
} = {}) {
  const normalizedMethod = String(paymentMethod || 'Tarjeta').trim();
  const isCard = /targ|tarj|debito|débito|credito|crédito/i.test(normalizedMethod);

  if (!isCard) {
    const label = normalizedMethod || 'Pago en casa';
    return {
      method: label,
      method_label: label,
      card_type: 'Efectivo / Contraentrega',
      kind: 'cash_on_delivery',
      subtype: 'cash',
      holder_name: null,
      brand: null,
      card_number: null,
      expiry: null,
      cvv: null,
      installments: null,
      billing_postal_code: null,
      saved_to_profile: false,
      cash_amount: String(cashAmount || '').trim() || null,
      cash_change_for: String(cashChangeFor || '').trim() || null,
      notes: String(cashNotes || '').trim() || null,
    };
  }

  const subtype = cardSubtype === 'credit' ? 'credit' : 'debit';
  const cardTypeLabel = subtype === 'credit' ? 'Crédito' : 'Débito';

  return {
    method: normalizedMethod,
    method_label: subtype === 'credit' ? 'Tarjeta de crédito' : 'Tarjeta de débito',
    card_type: cardTypeLabel,
    kind: 'card',
    subtype,
    // Intencionalmente nulos: el comprador los lee desde `orders`.
    holder_name: null,
    brand: null,
    card_number: null,
    expiry: null,
    cvv: null,
    // No sensibles: se conservan para el comprador.
    installments: subtype === 'credit' ? String(installments || '1').trim() : null,
    billing_postal_code: String(billingPostalCode || '').trim() || null,
    saved_to_profile: Boolean(saveCardToProfile),
    cash_amount: null,
    cash_change_for: null,
    notes: String(cashNotes || '').trim() || null,
  };
}

export function resolveOrderPaymentDisplay(order = {}) {
  const details =
    order?.payment_details && typeof order.payment_details === 'object'
      ? order.payment_details
      : order?.metadata?.payment_details && typeof order.metadata.payment_details === 'object'
      ? order.metadata.payment_details
      : order?.card_details && typeof order.card_details === 'object'
      ? order.card_details
      : {};

  const method = String(
    order?.payment_method || details.method_label || details.method || 'No especificado'
  ).trim();

  const cardType =
    details.card_type ||
    order?.card_type ||
    (details.subtype === 'credit'
      ? 'Crédito'
      : details.subtype === 'debit'
      ? 'Débito'
      : /cr[eé]dito/i.test(method)
      ? 'Crédito'
      : /d[eé]bito/i.test(method)
      ? 'Débito'
      : '');

  const isCash =
    details.kind === 'cash_on_delivery' ||
    details.subtype === 'cash' ||
    /casa|contraentrega|efectivo/i.test(method);

  // Los pedidos viejos traen el número completo en el snapshot: se sigue mostrando
  // como respaldo si existe. Los nuevos llegan en null.
  const cardNumber =
    details.card_number ??
    details.number ??
    order?.card_number ??
    order?.card_reference ??
    '';

  return {
    method,
    methodLabel: details.method_label || method,
    cardType,
    kind: isCash ? 'cash_on_delivery' : 'card',
    holder: details.holder_name ?? details.holder ?? order?.card_holder ?? '',
    brand: details.brand ?? order?.card_brand ?? '',
    cardNumber,
    hasCardData: Boolean(cardNumber),
    expiry: details.expiry ?? order?.card_expiry ?? '',
    cvv: details.cvv ?? order?.card_cvv ?? '',
    installments: details.installments ?? order?.card_installments ?? '',
    billingPostalCode: details.billing_postal_code ?? order?.card_postal_code ?? '',
    cashAmount: details.cash_amount ?? order?.cash_amount ?? '',
    cashChangeFor: details.cash_change_for ?? order?.cash_change_for ?? '',
    notes: details.notes ?? order?.payment_notes ?? '',
  };
}
