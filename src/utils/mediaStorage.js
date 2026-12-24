import { supabase } from '../lib/supabaseClient';

const CLOUD_NAME = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const UPLOAD_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
const EXTRA_UPLOAD_URL = (import.meta.env.VITE_EXTRA_MEDIA_UPLOAD_URL || '').trim();

export function getStorageCapabilities() {
  return {
    cloudinary: Boolean(CLOUD_NAME && UPLOAD_PRESET),
    extraEndpoint: Boolean(EXTRA_UPLOAD_URL),
    supabase: true,
  };
}

async function uploadToCloudinary(file, folder) {
  const isVideo = String(file.type || '').startsWith('video/');
  const resourceType = isVideo ? 'video' : 'image';
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', UPLOAD_PRESET);
  formData.append('folder', folder);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/${resourceType}/upload`,
    { method: 'POST', body: formData }
  );
  if (!res.ok) {
    throw new Error(`Cloudinary respondió ${res.status}`);
  }
  const data = await res.json();
  return {
    provider: 'cloudinary',
    resourceType,
    url: data.secure_url || data.url || '',
    publicId: data.public_id || '',
    bytes: data.bytes || file.size || 0,
    deferred: isVideo,
  };
}

async function uploadToExtraProvider(file, folder) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);

  const res = await fetch(EXTRA_UPLOAD_URL, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    throw new Error(`Proveedor externo respondió ${res.status}`);
  }
  const data = await res.json();
  const isVideo = String(file.type || '').startsWith('video/');
  return {
    provider: data.provider || 'external',
    resourceType: isVideo ? 'video' : 'file',
    url: data.url || data.secure_url || '',
    publicId: data.publicId || data.key || '',
    bytes: data.bytes || file.size || 0,
    deferred: isVideo,
  };
}

async function uploadToSupabaseBucket(file, folder) {
  const ext = (file.name || 'bin').split('.').pop() || 'bin';
  const filePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from('market-images').upload(filePath, file, {
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw error;

  const { data: pub } = supabase.storage.from('market-images').getPublicUrl(filePath);
  const isVideo = String(file.type || '').startsWith('video/');
  return {
    provider: 'supabase',
    resourceType: isVideo ? 'video' : 'image',
    url: pub?.publicUrl || '',
    publicId: filePath,
    bytes: file.size || 0,
    deferred: false,
  };
}

export async function uploadMediaHybrid(
  file,
  { folder = 'market-colombia', preferCloudinary = false, preferExtra = false } = {}
) {
  if (!file) throw new Error('Archivo no válido');
  const isVideo = String(file.type || '').startsWith('video/');
  const caps = getStorageCapabilities();

  if (preferExtra && caps.extraEndpoint) {
    return uploadToExtraProvider(file, folder);
  }

  if ((isVideo || preferCloudinary) && caps.cloudinary) {
    return uploadToCloudinary(file, folder);
  }

  if (caps.extraEndpoint && !caps.supabase) {
    return uploadToExtraProvider(file, folder);
  }

  return uploadToSupabaseBucket(file, folder);
}
