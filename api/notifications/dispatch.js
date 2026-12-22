import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

const LEAD_ADMIN_EMAIL = 'marketcolombia.oficial@gmail.com';
const DEFAULT_BRAND_ICON =
  'https://uzsjuaifsbfgqdvanrtt.supabase.co/storage/v1/object/public/VIDEOS/Untitled%20folder/market-colombia-icon.png.jpg';

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function configureVapid() {
  const pubKey = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY;
  const privKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || `mailto:${LEAD_ADMIN_EMAIL}`;
  if (!pubKey || !privKey) return false;
  webpush.setVapidDetails(subject, pubKey, privKey);
  return true;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return res.status(500).json({ ok: false, error: 'Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY' });
  }

  const vapidReady = configureVapid();
  if (!vapidReady) {
    return res.status(500).json({ ok: false, error: 'Faltan llaves VAPID en el servidor' });
  }

  const payload = req.body || {};
  const audience = payload.audience || 'user';
  const recipientEmail = payload.recipient_email
    ? String(payload.recipient_email).trim().toLowerCase()
    : null;

  let query = supabaseAdmin.from('push_subscriptions').select('*');
  if (audience === 'admin') {
    query = query.or(`audience.eq.admin,email.ilike.${LEAD_ADMIN_EMAIL}`);
  } else if (recipientEmail) {
    query = query.ilike('email', recipientEmail);
  }

  const { data: subs, error } = await query;
  if (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }

  const pushBody = JSON.stringify({
    title: payload.title || 'Market Colombia',
    body: payload.body || 'Tienes una actualización.',
    tag: payload.event_key || `mc_${Date.now()}`,
    icon: payload.icon || DEFAULT_BRAND_ICON,
    badge: payload.badge || DEFAULT_BRAND_ICON,
    image_url: payload.image_url || '',
    target_url: payload.target_url || (audience === 'admin' ? '/admin' : '/perfil?tab=notifications'),
  });

  let sent = 0;
  const expiredEndpoints = [];

  for (const sub of subs || []) {
    const subscription = {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.p256dh, auth: sub.auth },
    };
    try {
      await webpush.sendNotification(subscription, pushBody);
      sent += 1;
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        expiredEndpoints.push(sub.endpoint);
      }
    }
  }

  if (expiredEndpoints.length > 0) {
    await supabaseAdmin.from('push_subscriptions').delete().in('endpoint', expiredEndpoints);
  }

  return res.status(200).json({ ok: true, sent, cleaned: expiredEndpoints.length });
}
