import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MP_ACCESS_TOKEN = process.env.MERCADOPAGO_ACCESS_TOKEN;

function getOriginUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_SITE_URL || 'https://market-colombia-v3.vercel.app';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({ error: 'Faltan variables de Supabase en el servidor.' });
  }

  if (!MP_ACCESS_TOKEN) {
    return res.status(500).json({ error: 'Falta MERCADOPAGO_ACCESS_TOKEN en Vercel.' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Debes iniciar sesión para pagar.' });
  }

  const { orderId } = req.body || {};
  if (!orderId) {
    return res.status(400).json({ error: 'Falta el ID del pedido (orderId).' });
  }

  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await adminClient.auth.getUser(token);
  if (userError || !userData?.user) {
    return res.status(401).json({ error: 'Sesión inválida o expirada.' });
  }

  const user = userData.user;

  const { data: order, error: orderError } = await adminClient
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (orderError || !order) {
    return res.status(404).json({ error: 'Pedido no encontrado.' });
  }

  const buyerEmail = (order.buyer_email || '').toLowerCase();
  const authEmail = (user.email || '').toLowerCase();
  if (buyerEmail && authEmail && buyerEmail !== authEmail) {
    return res.status(403).json({ error: 'No tienes permiso para pagar este pedido.' });
  }

  const unitPrice = Number(order.product_price) || 0;
  const quantity = Math.max(1, Number(order.quantity) || 1);

  if (unitPrice <= 0) {
    return res.status(400).json({ error: 'El monto del pedido no es válido.' });
  }

  const origin = getOriginUrl(req);
  const webhookUrl = `${origin}/api/payments/mercadopago/webhook`;

  const preferenceBody = {
    items: [
      {
        id: String(order.id),
        title: String(order.product_name || 'Producto Market Colombia').slice(0, 120),
        quantity,
        currency_id: 'COP',
        unit_price: unitPrice,
      },
    ],
    payer: {
      email: user.email || order.buyer_email,
    },
    external_reference: String(order.id),
    notification_url: webhookUrl,
    back_urls: {
      success: `${origin}/perfil?payment=success&order=${order.order_code || order.id}`,
      pending: `${origin}/perfil?payment=pending&order=${order.order_code || order.id}`,
      failure: `${origin}/perfil?payment=failure&order=${order.order_code || order.id}`,
    },
    auto_return: 'approved',
    statement_descriptor: 'MARKET COLOMBIA',
  };

  let mpData;
  try {
    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
      },
      body: JSON.stringify(preferenceBody),
    });

    mpData = await mpRes.json();
    if (!mpRes.ok || !mpData?.id) {
      return res.status(502).json({
        error: mpData?.message || 'Mercado Pago rechazó la creación de la preferencia.',
      });
    }
  } catch (err) {
    return res.status(502).json({
      error: 'Error al conectar con Mercado Pago: ' + (err?.message || 'red'),
    });
  }

  const nowIso = new Date().toISOString();
  const { error: updateError } = await adminClient
    .from('orders')
    .update({
      payment_provider: 'mercadopago',
      payment_status: 'pending',
      mp_preference_id: mpData.id,
      payment_updated_at: nowIso,
    })
    .eq('id', order.id);

  if (updateError) {
    return res.status(500).json({ error: updateError.message });
  }

  return res.status(200).json({
    ok: true,
    preferenceId: mpData.id,
    initPoint: mpData.init_point,
    sandboxInitPoint: mpData.sandbox_init_point,
  });
}
