export const DEFAULT_NOTIFICATIONS_BUCKET = 'notifications-media';

export async function uploadNotificationMedia(
  supabase,
  file,
  folder = 'uploads',
  bucket = DEFAULT_NOTIFICATIONS_BUCKET
) {
  if (!file) return null;

  const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const cleanFolder = String(folder || 'uploads').replace(/^\/+|\/+$/g, '');
  const path = `${cleanFolder}/${safeName}`;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { cacheControl: '31536000', upsert: false });

  if (error) throw error;

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  const url = data?.publicUrl || null;

  return {
    url,
    bucket,
    path,
  };
}

export async function deleteNotificationMedia(supabase, { bucket, path }) {
  if (!bucket || !path) {
    throw new Error('Falta el bucket o la ruta del archivo a eliminar.');
  }

  const sessionRes = await supabase.auth.getSession();
  const token = sessionRes?.data?.session?.access_token || '';
  if (!token) {
    throw new Error('Sesión de administrador requerida para borrar archivos.');
  }

  const res = await fetch('/api/media/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ bucket, path }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'No se pudo eliminar el archivo en el servidor.');
  }

  return data;
}
