import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const {
      title = 'Aviso Market Colombia',
      message = '',
      audience = 'broadcast',
      recipient_email = null,
      audio_url = null,
      image_url = null,
      attachment_url = null,
      attachment_name = null,
      attachment_type = null,
      target_url = '/perfil?tab=notifications',
      metadata = {},
    } = body;

    const cleanMetadata = {
      ...(metadata && typeof metadata === 'object' ? metadata : {}),
      image_url: image_url || metadata?.image_url || null,
      attachment_url: attachment_url || metadata?.attachment_url || null,
      attachment_name: attachment_name || metadata?.attachment_name || null,
      attachment_type: attachment_type || metadata?.attachment_type || null,
      target_url: target_url || metadata?.target_url || '/perfil?tab=notifications',
      audio_url: audio_url || metadata?.audio_url || null,
    };

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(200).json({
        ok: true,
        push_disabled: true,
        saved: false,
        reason: 'missing_supabase_server_env',
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    const baseRow = {
      title: String(title || 'Aviso Market Colombia'),
      message: String(message || ''),
      audience: audience || 'broadcast',
      recipient_email: recipient_email ? String(recipient_email).trim().toLowerCase() : null,
      metadata: cleanMetadata,
    };

    // Intento principal con audio_url; si la columna no existe en schema cache, reintenta sin ella
    let insertRes = await supabase
      .from('notifications')
      .insert([{ ...baseRow, audio_url: audio_url || null }])
      .select()
      .single();

    if (insertRes.error && String(insertRes.error.message || '').includes('audio_url')) {
      insertRes = await supabase
        .from('notifications')
        .insert([baseRow])
        .select()
        .single();
    }

    if (insertRes.error) {
      return res.status(400).json({
        ok: false,
        code: insertRes.error.code || null,
        error: insertRes.error.message,
      });
    }

    return res.status(200).json({
      ok: true,
      push_disabled: true,
      saved: true,
      notification: insertRes.data,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'dispatch_error',
    });
  }
}
