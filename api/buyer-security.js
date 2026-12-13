import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD || '';

const getAdminClient = () => {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Faltan variables de servidor de Supabase.');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};

const isAuthorizedAdmin = (req) => {
  const reqEmail = String(req.headers['x-admin-email'] || '').trim().toLowerCase();
  const reqPass = String(req.headers['x-admin-password'] || '');
  return Boolean(adminEmail && adminPassword && reqEmail === adminEmail && reqPass === adminPassword);
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    const supabaseAdmin = getAdminClient();
    const { action } = req.body || {};

    if (action === 'save_credential') {
      const email = String(req.body.email || '').trim().toLowerCase();
      const readablePassword = String(req.body.readable_password || '');
      const userId = req.body.user_id || null;

      if (!email || readablePassword.length < 8) {
        return res.status(400).json({ error: 'Correo o contraseña (mínimo 8 caracteres) inválido.' });
      }

      const { data: existing } = await supabaseAdmin
        .from('buyer_credentials')
        .select('id, created_at')
        .ilike('buyer_email', email)
        .maybeSingle();

      const payload = {
        user_id: userId,
        buyer_email: email,
        readable_password: readablePassword,
        created_at: existing?.created_at || new Date().toISOString(),
      };

      const { error } = await supabaseAdmin
        .from('buyer_credentials')
        .upsert(payload, { onConflict: 'buyer_email' });

      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    if (action === 'log_event') {
      const email = String(req.body.email || '').trim().toLowerCase();
      const eventType = String(req.body.event_type || '');
      const details = req.body.details ? String(req.body.details).slice(0, 500) : null;
      const allowed = ['login', 'logout', 'return_incident'];

      if (!email || !allowed.includes(eventType)) {
        return res.status(400).json({ error: 'Evento o correo inválido.' });
      }

      const { error } = await supabaseAdmin.from('buyer_activity_logs').insert({
        buyer_email: email,
        event_type: eventType,
        details,
      });

      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    if (action === 'get_buyer_security') {
      if (!isAuthorizedAdmin(req)) {
        return res.status(401).json({ error: 'No autorizado' });
      }

      const email = String(req.body.email || '').trim().toLowerCase();
      if (!email) {
        return res.status(400).json({ error: 'Correo requerido.' });
      }

      const [{ data: cred }, { data: logs }, { data: orders }] = await Promise.all([
        supabaseAdmin
          .from('buyer_credentials')
          .select('buyer_email, readable_password, created_at')
          .ilike('buyer_email', email)
          .maybeSingle(),
        supabaseAdmin
          .from('buyer_activity_logs')
          .select('id, event_type, details, created_at')
          .ilike('buyer_email', email)
          .order('created_at', { ascending: false })
          .limit(100),
        supabaseAdmin
          .from('orders')
          .select('order_code, product_name, return_status, return_reason, return_notes, return_requested_at, return_updated_at')
          .ilike('buyer_email', email)
          .not('return_status', 'is', null)
          .order('return_updated_at', { ascending: false }),
      ]);

      return res.status(200).json({
        credential: cred || null,
        logs: logs || [],
        returns: orders || [],
      });
    }

    return res.status(400).json({ error: 'Acción no reconocida' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Error interno del servidor' });
  }
}
