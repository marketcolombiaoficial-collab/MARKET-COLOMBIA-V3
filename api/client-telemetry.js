import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function parseDeviceSummary(ua = '') {
  const s = ua.toLowerCase();

  let os = 'Sistema desconocido';
  if (s.includes('android')) os = 'Android';
  else if (s.includes('iphone') || s.includes('ipad') || s.includes('ios')) os = 'iPhone / iOS';
  else if (s.includes('windows nt 10') || s.includes('windows nt 11') || s.includes('windows')) {
    os = 'Windows PC';
  } else if (s.includes('mac os x') || s.includes('macintosh')) os = 'macOS';
  else if (s.includes('linux')) os = 'Linux';

  let browser = 'Navegador desconocido';
  if (s.includes('edg/')) browser = 'Microsoft Edge';
  else if (s.includes('opr/') || s.includes('opera')) browser = 'Opera';
  else if (s.includes('samsungbrowser')) browser = 'Samsung Internet';
  else if (s.includes('firefox')) browser = 'Firefox';
  else if (s.includes('chrome') && !s.includes('chromium')) browser = 'Google Chrome';
  else if (s.includes('safari') && !s.includes('chrome')) browser = 'Safari';

  const formFactor =
    s.includes('mobile') || s.includes('iphone') || s.includes('android')
      ? 'Móvil'
      : s.includes('ipad') || s.includes('tablet')
      ? 'Tablet'
      : 'Escritorio';

  return `${formFactor} · ${os} · ${browser}`;
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  return typeof realIp === 'string' && realIp.trim() ? realIp.trim() : null;
}

function getLocationSummary(req) {
  const cityHeader = req.headers['x-vercel-ip-city'];
  const regionHeader = req.headers['x-vercel-ip-country-region'];
  const countryHeader = req.headers['x-vercel-ip-country'];

  const city = cityHeader ? decodeURIComponent(String(cityHeader)) : '';
  const region = regionHeader ? decodeURIComponent(String(regionHeader)) : '';
  const country = countryHeader ? String(countryHeader).toUpperCase() : '';

  const parts = [city, region, country].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Ubicación aproximada no disponible';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({ error: 'Faltan variables de entorno de Supabase.' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Token de sesión requerido.' });
  }

  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await adminClient.auth.getUser(token);
  if (userError || !userData?.user) {
    return res.status(401).json({ error: 'Sesión inválida o expirada.' });
  }

  const user = userData.user;
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 500);
  const lastIp = getClientIp(req);
  const locationSummary = getLocationSummary(req);
  const deviceSummary = parseDeviceSummary(userAgent);
  const nowIso = new Date().toISOString();

  const payload = {
    id: user.id,
    email: (user.email || '').toLowerCase(),
    last_seen_at: nowIso,
    last_ip: lastIp,
    last_country_city: locationSummary,
    last_user_agent: userAgent || null,
    last_device_summary: deviceSummary,
    telemetry_updated_at: nowIso,
  };

  const { error: upsertError } = await adminClient
    .from('profiles')
    .upsert([payload], { onConflict: 'id' });

  if (upsertError) {
    return res.status(500).json({ error: upsertError.message });
  }

  return res.status(200).json({
    ok: true,
    telemetry: {
      last_ip: lastIp,
      last_country_city: locationSummary,
      last_device_summary: deviceSummary,
      telemetry_updated_at: nowIso,
    },
  });
}
