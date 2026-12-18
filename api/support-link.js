import { createClient } from '@supabase/supabase-js';

const LEAD_ADMIN_EMAIL = 'marketcolombia.oficial@gmail.com';

function normalizeEmail(val) {
  return String(val || '').trim().toLowerCase();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({
      error: 'Faltan variables de entorno en Vercel (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).',
    });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Falta el token de sesión del administrador.' });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userError } = await adminClient.auth.getUser(token);
  if (userError || !userData?.user?.email) {
    return res.status(401).json({ error: 'Sesión de administrador inválida o expirada.' });
  }

  const adminEmail = normalizeEmail(userData.user.email);
  const adminUserId = userData.user.id;

  let isAuthorized = adminEmail === LEAD_ADMIN_EMAIL;
  if (!isAuthorized) {
    const { data: adminRow } = await adminClient
      .from('admin_access_list')
      .select('email')
      .ilike('email', adminEmail)
      .maybeSingle();

    isAuthorized = Boolean(adminRow?.email);
  }

  if (!isAuthorized) {
    return res.status(403).json({ error: 'No tienes permisos de administrador.' });
  }

  const targetEmail = normalizeEmail(req.body?.targetEmail);
  const targetUserId = req.body?.targetUserId || null;

  if (!targetEmail || !targetEmail.includes('@')) {
    return res.status(400).json({ error: 'Debes indicar un correo de comprador válido.' });
  }

  const originHeader = req.headers.origin;
  const redirectTo =
    originHeader && originHeader.startsWith('http')
      ? `${originHeader}/perfil`
      : supabaseUrl.replace('.supabase.co', '');

  const { data: linkData, error: linkError } = await adminClient.auth.admin.generateLink({
    type: 'magiclink',
    email: targetEmail,
    options: { redirectTo },
  });

  if (linkError || !linkData?.properties?.action_link) {
    return res.status(400).json({
      error:
        linkError?.message ||
        'No se pudo generar el enlace temporal (verifica que el comprador tenga cuenta en Auth).',
    });
  }

  await adminClient.from('support_access_logs').insert([
    {
      admin_user_id: adminUserId,
      admin_email: adminEmail,
      target_user_id: targetUserId,
      target_email: targetEmail,
      action: 'generate_magic_link',
    },
  ]);

  return res.status(200).json({
    actionLink: linkData.properties.action_link,
    targetEmail,
  });
}
