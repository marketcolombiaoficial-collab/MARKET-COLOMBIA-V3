import { createClient } from '@supabase/supabase-js';

const LEAD_ADMIN_EMAIL = 'marketcolombia.oficial@gmail.com';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return res.status(500).json({ ok: false, error: 'Falta configuración de Supabase en servidor' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Sesión requerida' });
  }

  const supabaseAdmin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: userData, error: authErr } = await supabaseAdmin.auth.getUser(token);
  const callerEmail = String(userData?.user?.email || '').trim().toLowerCase();

  if (authErr || !callerEmail) {
    return res.status(401).json({ ok: false, error: 'Token inválido' });
  }

  const { data: settingsRow } = await supabaseAdmin
    .from('store_settings')
    .select('extra_admin_emails')
    .eq('id', 1)
    .maybeSingle();

  const extraAdmins = Array.isArray(settingsRow?.extra_admin_emails)
    ? settingsRow.extra_admin_emails.map((e) => String(e).trim().toLowerCase())
    : [];

  const isAuthorized = callerEmail === LEAD_ADMIN_EMAIL || extraAdmins.includes(callerEmail);
  if (!isAuthorized) {
    return res.status(403).json({ ok: false, error: 'No autorizado para borrar archivos' });
  }

  const { bucket, path } = req.body || {};
  if (!bucket || !path) {
    return res.status(400).json({ ok: false, error: 'Falta bucket o path' });
  }

  const { error: removeErr } = await supabaseAdmin.storage.from(bucket).remove([path]);
  if (removeErr) {
    return res.status(500).json({ ok: false, error: removeErr.message });
  }

  return res.status(200).json({ ok: true, deleted: path });
}
