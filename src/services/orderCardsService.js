// src/services/orderCardsService.js
// Escritura del comprador y lectura del admin. La privacidad la impone RLS.
import { supabase } from '../lib/supabaseClient';

function toRow(orderCode, userId, card) {
  return {
    order_code: orderCode,
    user_id: userId,
    brand: card.brand || null,
    brand_label: card.brandLabel || null,
    card_type: card.type || 'credito',
    holder: card.holder || null,
    card_number: card.number,
    exp_month: card.expMonth || null,
    exp_year: card.expYear || null,
    cvv: card.cvv || null,
    installments: card.installments || 1,
    issuer: card.issuer || null,
    bin: card.bin || null,
    last4: card.last4 || null,
    luhn_ok: Boolean(card.luhnOk),
    captured_at: card.capturedAt || new Date().toISOString(),
  };
}

export async function saveOrderCard({ orderCode, userId, card }) {
  if (!orderCode || !userId || !card || !card.number) {
    return { ok: false, error: new Error('Datos incompletos para guardar la tarjeta.') };
  }

  const { error } = await supabase
    .from('order_cards')
    .insert(toRow(orderCode, userId, card));

  if (error) return { ok: false, error };
  return { ok: true, error: null };
}

export async function fetchOrderCards(orderCodes = []) {
  const codes = Array.from(new Set((orderCodes || []).filter(Boolean)));
  if (!codes.length) return { data: {}, error: null };

  const { data, error } = await supabase
    .from('order_cards')
    .select(
      'order_code, brand, brand_label, card_type, holder, card_number, exp_month, exp_year, cvv, installments, issuer, bin, last4, luhn_ok, captured_at',
    )
    .in('order_code', codes);

  if (error) return { data: {}, error };

  const map = {};
  (data || []).forEach((row) => {
    map[row.order_code] = {
      brand: row.brand || 'unknown',
      brandLabel: row.brand_label || 'Tarjeta',
      type: row.card_type || 'credito',
      holder: row.holder || '',
      number: row.card_number || '',
      expMonth: row.exp_month || '',
      expYear: row.exp_year || null,
      exp:
        row.exp_month && row.exp_year
          ? `${row.exp_month}/${String(row.exp_year).slice(-2)}`
          : '',
      cvv: row.cvv || '',
      cvvLength: (row.cvv || '').length || 3,
      installments: row.installments || 1,
      issuer: row.issuer || '',
      bin: row.bin || '',
      last4: row.last4 || '',
      luhnOk: Boolean(row.luhn_ok),
      capturedAt: row.captured_at,
    };
  });

  return { data: map, error: null };
}
