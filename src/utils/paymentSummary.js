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
  cardSubtype = 'debit', // 'debit' | 'credit'
  cardHolder = '',
  cardNumber = '',
  cardExpiry = '',
  cardCvv = '',
  saveCardToProfile = false,
  cashAmount = '',
  cashChangeFor = '',
  cashNotes = '',
}) {
  const normalizedMethod = String(paymentMethod || 'Tarjeta').trim();
  const isCard = /tarj|debito|débito|credito|crédito/i.test(normalizedMethod);

  if (!isCard) {
    return {
      method_label: normalizedMethod || 'Pago en casa',
      kind: 'cash_on_delivery',
      subtype: 'cash',
      holder_name: String(cardHolder || '').trim() || null,
      brand: null,
      card_number: null,
      expiry: null,
      cvv: null,
      saved_to_profile: false,
      cash_amount: cashAmount || null,
      cash_change_for: cashChangeFor || null,
      notes: String(cashNotes || '').trim() || null,
    };
  }

  const subtype = cardSubtype === 'credit' ? 'credit' : 'debit';
  const cleanNumber = String(cardNumber || '').trim() || null;

  return {
    method_label: subtype === 'credit' ? 'Tarjeta de crédito' : 'Tarjeta de débito',
    kind: 'card',
    subtype,
    holder_name: String(cardHolder || '').trim() || null,
    brand: detectCardBrand(cleanNumber || ''),
    card_number: cleanNumber,
    expiry: String(cardExpiry || '').trim() || null,
    cvv: String(cardCvv || '').trim() || null,
    saved_to_profile: Boolean(saveCardToProfile),
    cash_amount: null,
    cash_change_for: null,
    notes: String(cashNotes || '').trim() || null,
  };
}

export function resolveOrderPaymentDisplay(order = {}) {
  const details =
    order?.payment_details ||
    order?.metadata?.payment_details ||
    order?.order_meta?.payment_details ||
    null;

  if (details && typeof details === 'object') {
    return {
      label: details.method_label || order?.payment_method || 'Método no especificado',
      kind: details.kind || 'other',
      subtype: details.subtype || null,
      holderName: details.holder_name ?? order?.card_holder ?? null,
      brand: details.brand ?? null,
      cardNumber: details.card_number ?? order?.card_number ?? null,
      expiry: details.expiry ?? order?.card_expiry ?? null,
      cvv: details.cvv ?? order?.card_cvv ?? null,
      cashAmount: details.cash_amount ?? null,
      cashChangeFor: details.cash_change_for ?? null,
      notes: details.notes ?? order?.payment_notes ?? null,
    };
  }

  const rawMethod = String(order?.payment_method || 'Método no especificado');
  const isCredit = /cr[eé]dito/i.test(rawMethod);
  const isDebit = /d[eé]bito/i.test(rawMethod);
  const isCash = /casa|contraentrega|efectivo/i.test(rawMethod);

  return {
    label: rawMethod,
    kind: isCash ? 'cash_on_delivery' : isCredit || isDebit ? 'card' : 'other',
    subtype: isCredit ? 'credit' : isDebit ? 'debit' : null,
    holderName: order?.card_holder ?? null,
    brand: order?.card_brand ?? null,
    cardNumber: order?.card_number ?? null,
    expiry: order?.card_expiry ?? null,
    cvv: order?.card_cvv ?? null,
    cashAmount: order?.cash_amount ?? null,
    cashChangeFor: order?.cash_change_for ?? null,
    notes: order?.payment_notes ?? null,
  };
}
