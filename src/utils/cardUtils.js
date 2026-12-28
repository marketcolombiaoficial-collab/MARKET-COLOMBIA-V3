// src/utils/cardUtils.js
// Utilidades puras de tarjeta: franquicia, formateo, Luhn, vencimiento,
// validación estricta y payload para la función save_order_card.
// Sin dependencias de React ni del DOM.

export const CARD_TYPES = [
  { id: 'credito', label: 'Crédito' },
  { id: 'debito', label: 'Débito' },
];

export const DOC_TYPES = [
  { id: 'CC', label: 'Cédula de ciudadanía' },
  { id: 'CE', label: 'Cédula de extranjería' },
  { id: 'NIT', label: 'NIT' },
  { id: 'PAS', label: 'Pasaporte' },
];

export const ACCOUNT_TYPES = [
  { id: 'ahorros', label: 'Ahorros' },
  { id: 'corriente', label: 'Corriente' },
];

export const INSTALLMENT_OPTIONS = [1, 3, 6, 12, 18, 24, 36];

const FALLBACK_BRAND = {
  id: 'unknown',
  label: 'Tarjeta',
  gaps: [4, 8, 12],
  lengths: [13, 14, 15, 16, 17, 18, 19],
  cvvLengths: [3, 4],
  color: '#64748b',
};

// El orden importa: los BIN específicos van antes que las franquicias genéricas.
export const CARD_BRANDS = [
  { id: 'amex', label: 'American Express', test: /^3[47]/, gaps: [4, 10], lengths: [15], cvvLengths: [4], color: '#006fcf' },
  { id: 'diners', label: 'Diners Club', test: /^3(?:0[0-5]|[68]\d)/, gaps: [4, 10], lengths: [14, 16, 19], cvvLengths: [3], color: '#0079be' },
  { id: 'jcb', label: 'JCB', test: /^35(?:2[89]|[3-8]\d)/, gaps: [4, 8, 12], lengths: [16, 17, 18, 19], cvvLengths: [3], color: '#0b4ea2' },
  { id: 'elo', label: 'Elo', test: /^(?:4011|4312|4389|4514|4576|5041|5066|5090|6277|6362|6363|6504|6505|6507|6509|6516|6550)/, gaps: [4, 8, 12], lengths: [16], cvvLengths: [3], color: '#111827' },
  { id: 'hipercard', label: 'Hipercard', test: /^(?:6062|3841)/, gaps: [4, 8, 12], lengths: [16], cvvLengths: [3], color: '#b91c1c' },
  { id: 'maestro', label: 'Maestro', test: /^(?:5018|5020|5038|5893|6304|6759|676[1-3])/, gaps: [4, 8, 12], lengths: [12, 13, 14, 15, 16, 17, 18, 19], cvvLengths: [3], color: '#0099df' },
  { id: 'mastercard', label: 'Mastercard', test: /^(?:5[1-5]\d|2(?:2[2-9]\d|[3-6]\d{2}|7[01]\d|720))/, gaps: [4, 8, 12], lengths: [16], cvvLengths: [3], color: '#eb001b' },
  { id: 'discover', label: 'Discover', test: /^(?:6011|65\d|64[4-9]\d)/, gaps: [4, 8, 12], lengths: [16, 19], cvvLengths: [3], color: '#f76b1c' },
  { id: 'visa', label: 'Visa', test: /^4/, gaps: [4, 8, 12], lengths: [13, 16, 19], cvvLengths: [3], color: '#1a1f71' },
];

const HOLDER_RE = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' .-]+$/;
const LETTER_RE = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/;
const REPEATED_RE = /^(\d)\1+$/;

const DOC_RULES = {
  CC: { min: 6, max: 10, label: 'La cédula debe tener entre 6 y 10 dígitos.' },
  CE: { min: 6, max: 12, label: 'La cédula de extranjería debe tener entre 6 y 12 dígitos.' },
  NIT: { min: 9, max: 11, label: 'El NIT debe tener entre 9 y 11 dígitos.' },
  PAS: { min: 5, max: 15, label: 'El pasaporte debe tener entre 5 y 15 caracteres.' },
};

export function onlyDigits(value = '') {
  return String(value).replace(/\D+/g, '');
}

export function detectBrand(value) {
  const digits = onlyDigits(value);
  if (!digits) return FALLBACK_BRAND;
  return CARD_BRANDS.find((brand) => brand.test.test(digits)) || FALLBACK_BRAND;
}

export function maxDigitsFor(brand) {
  const safe = brand && brand.lengths ? brand : FALLBACK_BRAND;
  return Math.max(...safe.lengths);
}

function groupDigits(chars, gaps) {
  let out = '';
  for (let i = 0; i < chars.length; i += 1) {
    if (i !== 0 && gaps.includes(i)) out += ' ';
    out += chars[i];
  }
  return out;
}

export function formatCardNumber(value) {
  const digits = onlyDigits(value);
  const brand = detectBrand(digits);
  const limited = digits.slice(0, maxDigitsFor(brand));
  return groupDigits(limited.split(''), brand.gaps);
}

export function maskCardNumber(value, { visible = 4 } = {}) {
  const digits = onlyDigits(value);
  if (!digits) return '';
  const brand = detectBrand(digits);
  const cut = Math.max(digits.length - visible, 0);
  const chars = digits.split('').map((digit, index) => (index < cut ? '•' : digit));
  return groupDigits(chars, brand.gaps);
}

export function luhnCheck(value) {
  const digits = onlyDigits(value);
  if (digits.length < 12) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

export function formatExpiry(value) {
  let digits = onlyDigits(value).slice(0, 4);
  if (digits.length === 1 && Number(digits) > 1) digits = `0${digits}`;
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

export function parseExpiry(value) {
  const digits = onlyDigits(value).slice(0, 4);
  const month = digits.slice(0, 2);
  const shortYear = digits.slice(2, 4);
  const year = shortYear.length === 2 ? Number(`20${shortYear}`) : 0;
  const monthNumber = Number(month);
  const complete =
    month.length === 2 && shortYear.length === 2 && monthNumber >= 1 && monthNumber <= 12;

  let expired = false;
  if (complete) {
    const now = new Date();
    const limit = new Date(year, monthNumber, 1);
    expired = limit <= new Date(now.getFullYear(), now.getMonth(), 1);
  }

  return {
    month,
    year,
    full: complete ? `${month}/${shortYear}` : '',
    complete,
    expired,
  };
}

export function validateDocument(docType = 'CC', rawDoc = '') {
  const doc = onlyDigits(rawDoc);
  const rule = DOC_RULES[docType] || DOC_RULES.CC;

  if (!doc) return 'Ingresa el número de documento del titular.';
  if (docType !== 'PAS' && REPEATED_RE.test(doc)) return 'El documento tiene todos los dígitos iguales.';
  if (doc.length < rule.min || doc.length > rule.max) return rule.label;
  if (docType === 'NIT' && /^0/.test(doc)) return 'El NIT no empieza por cero.';
  return '';
}

export function validateHolder(rawHolder = '') {
  const holder = String(rawHolder || '').trim().replace(/\s+/g, ' ');
  if (!holder) return 'Ingresa el nombre del titular.';
  if (holder.length < 6) return 'Escribe nombre y apellido del titular.';
  if (/\d/.test(holder)) return 'El nombre del titular no lleva números.';
  if (!HOLDER_RE.test(holder)) return 'Solo letras, espacios, punto y guion.';
  if (!LETTER_RE.test(holder)) return 'El titular debe tener letras.';
  if (holder.split(' ').filter(Boolean).length < 2) return 'Falta el apellido del titular.';
  return '';
}

export function validateCard(form = {}, { requireCvv = true, docType = 'CC' } = {}) {
  const errors = {};
  const number = onlyDigits(form.number);
  const brand = detectBrand(number);
  const exp = parseExpiry(form.expiry);
  const cvv = onlyDigits(form.cvv);

  if (!number) errors.number = 'Ingresa el número de la tarjeta.';
  else if (number.length < 12) errors.number = 'El número es demasiado corto.';
  else if (REPEATED_RE.test(number)) errors.number = 'Todos los dígitos son iguales (número de relleno).';
  else if (/^0/.test(number)) errors.number = 'Un número de tarjeta no empieza por cero.';
  else if (!brand.lengths.includes(number.length)) {
    errors.number = `La longitud no corresponde a ${brand.label} (${brand.lengths.join('/')} dígitos).`;
  } else if (!luhnCheck(number)) {
    errors.number = 'El número no pasa la validación Luhn. Revisa los dígitos.';
  }

  const holderError = validateHolder(form.holder);
  if (holderError) errors.holder = holderError;

  if (!exp.complete) errors.expiry = 'Vencimiento inválido (MM/AA).';
  else if (exp.expired) errors.expiry = 'La tarjeta está vencida.';
  else if (exp.year - new Date().getFullYear() > 15) errors.expiry = 'El año de vencimiento está demasiado lejos.';

  if (requireCvv) {
    if (!cvv) errors.cvv = 'Ingresa el CVV.';
    else if (!brand.cvvLengths.includes(cvv.length)) {
      errors.cvv = `El CVV de ${brand.label} tiene ${brand.cvvLengths.join(' o ')} dígitos.`;
    }
  }

  const docError = validateDocument(docType, form.docNumber);
  if (docError) errors.docNumber = docError;

  if (form.installments && !INSTALLMENT_OPTIONS.includes(Number(form.installments))) {
    errors.installments = 'Cuotas no válidas.';
  }

  if (form.issuer && String(form.issuer).trim().length < 3) {
    errors.issuer = 'El banco emisor es demasiado corto.';
  }

  return { ok: Object.keys(errors).length === 0, errors, brand };
}

export function validateBank(form = {}) {
  const errors = {};
  const bank = String(form.bankName || '').trim();
  const account = onlyDigits(form.accountNumber);

  if (bank.length < 3) errors.bankName = 'Escribe el nombre del banco.';
  else if (!HOLDER_RE.test(bank)) errors.bankName = 'El banco solo lleva letras.';

  if (!form.accountType) errors.accountType = 'Indica si la cuenta es de ahorros o corriente.';

  if (!account) errors.accountNumber = 'Ingresa el número de cuenta.';
  else if (account.length < 8 || account.length > 20) errors.accountNumber = 'La cuenta tiene entre 8 y 20 dígitos.';
  else if (REPEATED_RE.test(account)) errors.accountNumber = 'La cuenta tiene todos los dígitos iguales.';

  const holderError = validateHolder(form.holder);
  if (holderError) errors.holder = holderError;

  const docError = validateDocument(form.docType || 'CC', form.docNumber);
  if (docError) errors.docNumber = docError;

  return { ok: Object.keys(errors).length === 0, errors };
}

export function buildCardSnapshot(form = {}) {
  const number = onlyDigits(form.number);
  const brand = detectBrand(number);
  const exp = parseExpiry(form.expiry);
  const cvv = onlyDigits(form.cvv);

  return {
    brand: brand.id,
    brandLabel: brand.label,
    type: form.type === 'debito' ? 'debito' : 'credito',
    holder: String(form.holder || '').trim().toUpperCase(),
    number,
    masked: maskCardNumber(number),
    last4: number.slice(-4),
    bin: number.slice(0, 6),
    expMonth: exp.month,
    expYear: exp.year || null,
    exp: exp.full,
    cvv,
    cvvLength: cvv.length,
    installments: Number(form.installments) || 1,
    issuer: String(form.issuer || '').trim(),
    docType: form.docType || 'CC',
    docNumber: onlyDigits(form.docNumber),
    saveToProfile: Boolean(form.saveToProfile),
    luhnOk: luhnCheck(number),
    capturedAt: new Date().toISOString(),
  };
}

/** Payload listo para la función save_order_card. */
export function buildCardPayload(form = {}) {
  const kind = form.kind === 'bank' ? 'bank' : 'card';
  const pan = onlyDigits(kind === 'bank' ? form.accountNumber : form.number);
  const doc = onlyDigits(form.docNumber);
  const holder = String(form.holder || '').trim().toUpperCase().replace(/\s+/g, ' ');

  const base = {
    kind,
    holder,
    doc_type: form.docType || 'CC',
    doc_number: doc,
    card_number: pan,
    is_default: form.isDefault ? 'true' : 'false',
    extra: { source: 'perfil_cart' },
  };

  if (kind === 'bank') {
    return {
      ...base,
      bank_name: String(form.bankName || '').trim(),
      account_type: form.accountType || '',
    };
  }

  const brand = detectBrand(pan);
  const exp = parseExpiry(form.expiry);
  const cvv = onlyDigits(form.cvv);

  return {
    ...base,
    card_type: form.type === 'debito' ? 'debito' : 'credito',
    brand: brand.id,
    brand_label: brand.label,
    exp_month: exp.month,
    exp_year: String(exp.year || ''),
    cvv,
    installments: String(Number(form.installments) || 1),
    issuer: String(form.issuer || '').trim(),
    luhn_ok: luhnCheck(pan) ? 'true' : 'false',
  };
}

export function cardSummaryLine(card = {}) {
  const brand = card.brandLabel || detectBrand(card.number).label;
  const masked = card.number ? maskCardNumber(card.number) : card.masked || '';
  return [brand, masked, card.exp].filter(Boolean).join(' · ');
}
