import { supabase } from '../lib/supabaseClient';

const CLOUD_NAME = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const UPLOAD_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
const EXTRA_UPLOAD_URL = (import.meta.env.VITE_EXTRA_MEDIA_UPLOAD_URL || '').trim();
const FALLBACK_BUCKET = 'market-images';

export function getStorageCapabilities() {
  return {
    cloudinary: Boolean(CLOUD_NAME && UPLOAD_PRESET),
    extraEndpoint: Boolean(EXTRA_UPLOAD_URL),
    supabase: true,
  };
}

function isDocumentFile(file) {
  const type = String(file?.type || '').toLowerCase();
  const name = String(file?.name || '').toLowerCase();
  return (
    type.includes('pdf') ||
    type.includes('word') ||
    type.includes('document') ||
    type.includes('text/plain') ||
    /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|csv)$/i.test(name)
  );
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
  const safeName = String(file.name || `archivo-${Date.now()}`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const res = await fetch(EXTRA_UPLOAD_URL, {
    method: 'POST',
    headers: {
      'x-filename': safeName,
      'x-folder': folder,
      'content-type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  if (!res.ok) {
    throw new Error(`Vercel Blob / proveedor externo respondió ${res.status}`);
  }
  const data = await res.json();
  const isVideo = String(file.type || '').startsWith('video/');
  return {
    provider: data.provider || 'vercel-blob',
    resourceType: data.resourceType || (isVideo ? 'video' : 'document'),
    url: data.url || data.secure_url || '',
    publicId: data.publicId || data.pathname || '',
    bytes: data.bytes || file.size || 0,
    deferred: Boolean(data.deferred ?? isVideo),
  };
}

async function uploadToSupabaseBucket(file, folder, bucket = FALLBACK_BUCKET) {
  const ext = (file.name || 'bin').split('.').pop() || 'bin';
  const filePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(filePath, file, {
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw error;

  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(filePath);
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
  {
    folder = 'market-colombia',
    preferCloudinary = false,
    preferExtra = false,
    fallbackBucket = FALLBACK_BUCKET,
  } = {}
) {
  if (!file) throw new Error('Archivo no válido');
  const isVideo = String(file.type || '').startsWith('video/');
  const isDoc = isDocumentFile(file);
  const caps = getStorageCapabilities();

  if ((preferExtra || isDoc) && caps.extraEndpoint) {
    try {
      return await uploadToExtraProvider(file, folder);
    } catch {
      // Continuar a respaldo
    }
  }

  if ((isVideo || preferCloudinary || !isDoc) && caps.cloudinary) {
    try {
      return await uploadToCloudinary(file, folder);
    } catch {
      // Continuar a respaldo
    }
  }

  if (caps.extraEndpoint) {
    try {
      return await uploadToExtraProvider(file, folder);
    } catch {
      // Continuar a respaldo
    }
  }

  return uploadToSupabaseBucket(file, folder, fallbackBucket);
}
