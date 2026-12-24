import { supabase } from '../lib/supabaseClient';

export function buildOrderEventKey({
  scope = 'order_created',
  orderCode = '',
  orderId = '',
  buyerEmail = '',
  extra = '',
}) {
  const cleanScope = String(scope || 'order_event').trim().toLowerCase();
  const cleanCode = String(orderCode || '').trim().toUpperCase();
  const cleanId = String(orderId || '').trim();
  const cleanEmail = String(buyerEmail || '').trim().toLowerCase();
  const cleanExtra = String(extra || '').trim().toLowerCase();

  return [cleanScope, cleanCode || 'no_code', cleanId || 'group', cleanEmail, cleanExtra]
    .filter(Boolean)
    .join(':');
}

export async function insertNotificationSafe(payload = {}) {
  const eventKey =
    payload.event_key ||
    buildOrderEventKey({
      scope: payload.event_scope || 'order_created',
      orderCode: payload.order_code,
      orderId: payload.order_id,
      buyerEmail: payload.buyer_email || payload.recipient_email,
      extra: payload.event_extra || '',
    });

  const row = {
    ...payload,
    event_key: eventKey,
  };
  delete row.event_scope;
  delete row.event_extra;

  try {
    const { data, error } = await supabase
      .from('notifications')
      .upsert([row], {
        onConflict: 'event_key',
        ignoreDuplicates: true,
      })
      .select();

    if (error) {
      if (error.code === '23505' || String(error.message || '').includes('notifications_event_key_key')) {
        return { ok: true, duplicateIgnored: true, data: null, error: null };
      }
      return { ok: false, duplicateIgnored: false, data: null, error };
    }

    return { ok: true, duplicateIgnored: false, data: data || [], error: null };
  } catch (err) {
    const msg = String(err?.message || '');
    if (err?.code === '23505' || msg.includes('notifications_event_key_key')) {
      return { ok: true, duplicateIgnored: true, data: null, error: null };
    }
    return { ok: false, duplicateIgnored: false, data: null, error: err };
  }
}
