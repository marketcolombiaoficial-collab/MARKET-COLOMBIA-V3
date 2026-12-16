import { supabase } from '../lib/supabaseClient';

function cleanEmail(email) {
  return (email || '').trim().toLowerCase();
}

/**
 * Sincroniza actividad del usuario, guarda clave si viene del formulario de tu app
 * y devuelve su estado actual de bloqueo.
 */
export async function syncUserSessionAndCheckBlock({
  email,
  userId = null,
  enteredPassword = null,
  isNewLogin = false,
}) {
  const normalizedEmail = cleanEmail(email);
  if (!normalizedEmail) {
    return { blocked: false, reason: '', blockedAt: null, profile: null };
  }

  const nowIso = new Date().toISOString();

  // 1. Buscar perfil existente por email o id
  let existingProfile = null;
  try {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .ilike('email', normalizedEmail)
      .maybeSingle();
    existingProfile = data || null;
  } catch {
    existingProfile = null;
  }

  // 2. Preparar datos a actualizar en profiles
  const payload = {
    email: normalizedEmail,
    last_seen_at: nowIso,
  };

  if (userId && !existingProfile?.id) {
    payload.id = userId;
  }

  if (isNewLogin) {
    payload.last_login_at = nowIso;
  }

  if (!existingProfile?.created_at) {
    payload.created_at = nowIso;
  }

  // Si el usuario escribió su clave en el formulario de tu app, la guardamos para que la veas en /admin
  if (typeof enteredPassword === 'string' && enteredPassword.trim().length > 0) {
    payload.client_access_key = enteredPassword.trim();
    payload.password_updated_at = nowIso;
  }

  try {
    if (existingProfile?.id) {
      await supabase
        .from('profiles')
        .update(payload)
        .eq('id', existingProfile.id);
    } else {
      await supabase
        .from('profiles')
        .upsert([payload], { onConflict: 'email' });
    }
  } catch {
    // Si falta alguna columna en DB, no rompe la consulta siguiente
  }

  // 3. Leer el estado más reciente de bloqueo
  let latestProfile = existingProfile ? { ...existingProfile, ...payload } : { ...payload };
  try {
    const { data: fresh } = await supabase
      .from('profiles')
      .select('*')
      .ilike('email', normalizedEmail)
      .maybeSingle();
    if (fresh) {
      latestProfile = fresh;
    }
  } catch {
    // Usar latestProfile
  }

  return {
    blocked: Boolean(latestProfile?.is_blocked),
    reason: latestProfile?.blocked_reason || 'Cuenta bloqueada por administración.',
    blockedAt: latestProfile?.blocked_at || null,
    profile: latestProfile,
  };
}

/**
 * Revisa cada 5 segundos si el usuario está bloqueado o si ya fue desbloqueado.
 * Llama a onStatusChange({ blocked, reason, blockedAt, profile }) cada vez que hay cambio.
 */
export function startBlockWatcher({
  email,
  intervalMs = 5000,
  onStatusChange,
}) {
  const normalizedEmail = cleanEmail(email);
  if (!normalizedEmail || typeof onStatusChange !== 'function') {
    return () => {};
  }

  let active = true;
  let lastKnownBlocked = null;

  const checkNow = async () => {
    if (!active) return;
    const nowIso = new Date().toISOString();

    try {
      const { data } = await supabase
        .from('profiles')
        .select('is_blocked, blocked_reason, blocked_at, last_login_at, last_seen_at, created_at')
        .ilike('email', normalizedEmail)
        .maybeSingle();

      if (!active || !data) return;

      const blocked = Boolean(data.is_blocked);

      // Si no está bloqueado, actualizamos su última conexión
      if (!blocked) {
        await supabase
          .from('profiles')
          .update({ last_seen_at: nowIso })
          .ilike('email', normalizedEmail);
      }

      if (lastKnownBlocked !== blocked) {
        lastKnownBlocked = blocked;
        onStatusChange({
          blocked,
          reason: data.blocked_reason || 'Cuenta bloqueada por administración.',
          blockedAt: data.blocked_at || null,
          profile: data,
        });
      }
    } catch {
      // Ignorar error de red temporal
    }
  };

  checkNow();
  const timerId = setInterval(checkNow, intervalMs);

  return () => {
    active = false;
    clearInterval(timerId);
  };
}
