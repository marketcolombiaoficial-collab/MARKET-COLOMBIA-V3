import { supabase } from '../lib/supabaseClient';

const TELEMETRY_SESSION_KEY = 'mc_telemetry_sent_session_v1';

export async function syncClientTelemetry({ force = false } = {}) {
  try {
    const { data } = await supabase.auth.getSession();
    const session = data?.session;
    const token = session?.access_token;
    const userId = session?.user?.id;

    if (!token || !userId) return null;

    const marker = `${userId}:${session?.expires_at || 'active'}`;
    if (!force) {
      try {
        if (sessionStorage.getItem(TELEMETRY_SESSION_KEY) === marker) {
          return null;
        }
      } catch {
        // Ignorar si sessionStorage no está disponible
      }
    }

    const res = await fetch('/api/client-telemetry', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    if (!res.ok) return null;

    const payload = await res.json();
    try {
      sessionStorage.setItem(TELEMETRY_SESSION_KEY, marker);
    } catch {
      // Ignorar
    }

    return payload?.telemetry || null;
  } catch {
    return null;
  }
}
