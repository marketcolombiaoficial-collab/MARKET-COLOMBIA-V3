export async function uploadNotificationMedia(supabase, file, folder = 'uploads') {
  if (!file) return null;

  const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const path = `${folder}/${safeName}`;

  const { error } = await supabase.storage
    .from('notifications-media')
    .upload(path, file, { cacheControl: '3600', upsert: false });

  if (error) throw error;

  const { data } = supabase.storage
    .from('notifications-media')
    .getPublicUrl(path);

  return data?.publicUrl || null;
}
