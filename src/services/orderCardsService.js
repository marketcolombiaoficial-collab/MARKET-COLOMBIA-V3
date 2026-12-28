// src/services/orderCardsService.js
// Escritura por función security definer y lectura doble para el admin.
import { supabase } from '../lib/supabaseClient';

export async function saveOrderCard({ orderCode, userId, card }) {
  if (!orderCode) {
    return { ok: false, error: new Error('Falta el código de la orden.') };
  }
  if (!card || !card.card_number) {
    return { ok: false, error: new Error('Faltan los datos de la tarjeta.') };
  }

  const payload = { ...card, order_code: orderCode };
  if (userId) payload.user_id = userId;

  const { data, error } = await supabase.rpc('save_order_card', { p_payload: payload });
  if (error) return { ok: false, error };
  return { ok: true, error: null, data };
}

function mapRow(row) {
  const month = row.exp_month ? String(row.exp_month).padStart(2, '0') : '';
  const year = row.exp_year ? String(row.exp_year) : '';
  const cvv = String(row.cvv || '');

  return {
    id: row.id,
    kind: row.kind || 'card',
    brand: row.brand || 'unknown',
    brandLabel: row.brand_label || 'Tarjeta',
    type: row.card_type || 'credito',
    holder: row.holder || '',
    docType: row.doc_type || '',
    docNumber: row.doc_number || '',
    number: row.card_number || '',
    expMonth: month,
    expYear: year,
    exp: month && year ? `${month}/${year.slice(-2)}` : '',
    cvv,
    cvvLength: cvv.length || 3,
    installments: row.installments || 1,
    issuer: row.issuer || '',
    bankName: row.bank_name || '',
    accountType: row.account_type || '',
    bin: row.bin || '',
    last4: row.last4 || '',
    luhnOk: row.luhn_ok === true,
    capturedAt: row.captured_at || row.created_at || '',
    orderCode: row.order_code || '',
  };
}

function group(rows, map) {
  (rows || []).forEach((row) => {
    if (!row || !row.order_code) return;
    if (!map[row.order_code]) map[row.order_code] = [];
    map[row.order_code].push(mapRow(row));
  });
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((item) => {
    const key = `${item.number}|${item.last4}|${item.holder}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function fetchOrderCards(orderCodes = []) {
  const codes = Array.from(new Set((orderCodes || []).filter(Boolean)));
  if (!codes.length) return { data: {}, error: null };

  const map = {};
  let error = null;

  const principal = await supabase.rpc('admin_order_cards', { p_order_codes: codes });
  if (!principal.error && Array.isArray(principal.data)) {
    group(principal.data, map);
  } else {
    error = principal.error || null;
    const respaldo = await supabase.from('order_cards').select('*').in('order_code', codes);
    if (!respaldo.error && Array.isArray(respaldo.data)) group(respaldo.data, map);
  }

  const espejo = await supabase.from('buyer_payment_methods').select('*').in('order_code', codes);
  if (!espejo.error && Array.isArray(espejo.data)) {
    group(espejo.data, map);
  } else if (!error) {
    error = espejo.error;
  }

  const limpio = {};
  Object.entries(map).forEach(([code, rows]) => {
    limpio[code] = dedupe(rows);
  });

  return { data: limpio, error };
}
