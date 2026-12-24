import { put } from '@vercel/blob';

function sanitizeSegment(value, fallback) {
  const clean = String(value || '')
    .replace(/[^a-zA-Z0-9/_-]/g, '-')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '');
  return clean || fallback;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
  }

  const token = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
  if (!token) {
    return res.status(500).json({
      error: 'Falta BLOB_READ_WRITE_TOKEN en las variables de entorno de Vercel.',
    });
  }

  try {
    const rawFilename = req.headers['x-filename'] || `archivo-${Date.now()}.bin`;
    const safeFilename = sanitizeSegment(decodeURIComponent(String(rawFilename)), `archivo-${Date.now()}.bin`)
      .replace(/\//g, '-');
    const folder = sanitizeSegment(req.headers['x-folder'] || 'market-colombia/docs', 'market-colombia/docs');
    const contentType = String(req.headers['content-type'] || 'application/octet-stream').trim();

    const bodyBuffer =
      req.body && Buffer.isBuffer(req.body) ? req.body : await readRawBody(req);

    if (!bodyBuffer || bodyBuffer.length === 0) {
      return res.status(400).json({ error: 'El cuerpo del archivo está vacío.' });
    }

    const pathname = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeFilename}`;

    const blob = await put(pathname, bodyBuffer, {
      access: 'public',
      contentType,
      token,
      addRandomSuffix: false,
    });

    return res.status(200).json({
      provider: 'vercel-blob',
      resourceType: contentType.startsWith('video/') ? 'video' : 'document',
      url: blob.url,
      pathname: blob.pathname,
      bytes: bodyBuffer.length,
      deferred: contentType.startsWith('video/'),
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || 'Error al subir el archivo a Vercel Blob.',
    });
  }
}
