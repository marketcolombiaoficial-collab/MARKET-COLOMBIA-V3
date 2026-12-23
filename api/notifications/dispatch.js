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
      metadata = {},
    } = body;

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

    const { data, error } = await supabase
      .from('notifications')
      .insert([
        {
          title,
          message,
          audience,
          recipient_email,
          audio_url,
          metadata,
        },
      ])
      .select()
      .single();

    if (error) {
      return res.status(400).json({ ok: false, error: error.message });
    }

    return res.status(200).json({
      ok: true,
      push_disabled: true,
      notification: data,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'dispatch_error',
    });
  }
}
