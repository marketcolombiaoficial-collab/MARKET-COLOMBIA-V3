import { supabase } from './supabaseClient'; // ajusta si el cliente está en otra ruta

const BRANDS = [
  { re: /^4/, name: 'visa' },
  { re: /^5[1-5]/, name: 'mastercard' },
  { re: /^2(2[2-9]|[3-6]|7[01]|720)/, name: 'mastercard' },
  { re: /^3[47]/, name: 'amex' },
  { re: /^6(011|5)/, name: 'discover' },
  { re: /^3(0[0-5]|[68])/, name: 'diners' },
  { re: /^35/, name: 'jcb' },
];

export const onlyDigits = (v = '') => String(v).replace(/\D/g, '');

export function detectBrand(digits) {
  const hit = BRANDS.find((b) => b.re.test(digits));
  return hit ? hit.name : 'desconocida';
}

export function luhnOk(digits) {
  const d = onlyDigits(digits);
  if (d.length < 12) return false;
  let sum = 0;
  let alt = false;
  for (let i = d.length - 1; i >= 0; i -= 1) {
    let n = Number(d[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function formatPan(digits) {
  return onlyDigits(digits).replace(/(.{4})/g, '$1 ').trim();
}

export function buildCard(input) {
  const kind = input.kind === 'bank' ? 'bank' : 'card';
  const pan = onlyDigits(input.cardNumber);
  const doc = onlyDigits(input.docNumber);

  if (!pan) throw new Error('Falta el número de tarjeta o de cuenta.');
  if (!(input.holder || '').trim()) throw new Error('Falta el nombre del titular.');
  if (!doc) throw new Error('Falta el número de documento.');

  const base = {
    kind,
    holder: input.holder.trim(),
    doc_type: input.docType || 'CC',
    doc_number: doc,
    card_number: pan,
    is_default: input.isDefault ? 'true' : 'false',
    extra: { source: 'perfil_cart' },
  };

  if (kind === 'card') {
    if (!input.cardType) throw new Error('Indica si la tarjeta es de crédito o de débito.');
    if (!input.expMonth) throw new Error('Falta el mes de vencimiento.');
    if (!input.expYear) throw new Error('Falta el año de vencimiento.');
    if (!onlyDigits(input.cvv)) throw new Error('Falta el CVV.');
    return {
      ...base,
      card_type: input.cardType,
      brand: detectBrand(pan),
      brand_label: detectBrand(pan),
      exp_month: String(input.expMonth),
      exp_year: String(input.expYear),
      cvv: onlyDigits(input.cvv),
      installments: input.installments ? String(input.installments) : '',
      issuer: input.issuer || '',
      luhn_ok: luhnOk(pan) ? 'true' : 'false',
    };
  }

  if (!(input.bankName || '').trim()) throw new Error('Falta el banco.');
  if (!input.accountType) throw new Error('Falta el tipo de cuenta.');
  return { ...base, bank_name: input.bankName.trim(), account_type: input.accountType };
}

export async function saveOrderCard(payload, orderCode) {
  if (!orderCode) throw new Error('Falta el código de la orden.');
  const { data, error } = await supabase.rpc('save_order_card', {
    p_payload: { ...payload, order_code: orderCode },
  });
  if (error) throw new Error(`No se pudo guardar (${error.code || 'sin código'}): ${error.message}`);
  return data;
}

export async function fetchCardsForOrders(codes) {
  const list = (codes || []).filter(Boolean);
  if (!list.length) return { data: [], error: null };
  const { data, error } = await supabase.rpc('admin_order_cards', { p_order_codes: list });
  return { data: data || [], error };
}

export async function fetchCardsForEmails(emails) {
  const list = (emails || []).filter(Boolean);
  if (!list.length) return { data: [], error: null };
  const { data, error } = await supabase.rpc('admin_buyer_cards', { p_emails: list });
  return { data: data || [], error };
}
