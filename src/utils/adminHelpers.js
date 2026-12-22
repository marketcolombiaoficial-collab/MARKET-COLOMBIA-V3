export const RETURN_STATUS_OPTIONS = [
  'Solicitada',
  'En revisión',
  'Aprobada',
  'Rechazada',
  'Devolución solicitada',
  'Reembolso solicitado',
];

export const LEAD_ADMIN_EMAIL = 'marketcolombia.oficial@gmail.com';
export const HIGH_VALUE_THRESHOLD_COP = 500000;
export const SLA_PROCESSING_HOURS = 24;

export const SHIPMENT_STATUS_OPTIONS = [
  'Procesando',
  'Enviado',
  'En ciudad o localidad de entrega',
  'Primer intento fallido',
  'Segundo intento fallido',
  'Tercer intento fallido',
  'Entregado',
  'Retornado / Cancelado',
];

export const DELIVERY_FAIL_REASONS = [
  'No atendieron en el domicilio (nadie abrió)',
  'Dirección incompleta o difícil de ubicar',
  'Cliente no contestó llamada / coordinación',
  'Zona cerrada o novedad de transporte',
];

export const CONFIRMATION_TEMPLATES = [
  'Hola, confirmamos tu pedido de alto valor en Market Colombia. ¿Nos confirmas por favor si deseas continuar con el despacho?',
  'Por seguridad en pedidos superiores a $500.000 COP, ¿confirmas tu dirección, teléfono y despacho de este pedido?',
  'Tu pedido está listo para alistar. Por favor confírmanos si recibiremos el paquete en la dirección registrada.',
];

export const DEFAULT_ADMIN_PIN = '2580';
export const STORAGE_EXTRA_ADMINS_KEY = 'mc_extra_admin_emails_v1';
export const STORAGE_2FA_ENABLED_KEY = 'mc_admin_2fa_enabled_v1';
export const STORAGE_2FA_PIN_KEY = 'mc_admin_2fa_pin_v1';
export const STORAGE_GUIDES_LIBRARY_KEY = 'mc_custom_guides_library_v1';
export const MAILBOX_STORAGE_KEY = 'mc_store_mailbox_v1';
export const BLOCKED_USERS_LOCAL_KEY = 'mc_blocked_users_fallback_v1';

export function normalizeEmail(val) {
  return (val || '').trim().toLowerCase();
}

export function dedupeOrdersList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const ord of list) {
    if (!ord || typeof ord !== 'object') continue;
    const key = ord.id
      ? `id:${String(ord.id)}`
      : ord.order_code
      ? `code:${String(ord.order_code).trim().toLowerCase()}`
      : `fp:${normalizeEmail(ord.buyer_email)}|${String(ord.product_name || '')}|${String(
          ord.created_at || ''
        )}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(ord);
  }
  return result;
}

export function sanitizeAdminList(list) {
  if (!Array.isArray(list)) return [];
  return Array.from(
    new Set(
      list
        .map(normalizeEmail)
        .filter((em) => em && em.includes('@') && em !== LEAD_ADMIN_EMAIL)
    )
  );
}

export function loadExtraAdminsFromLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_EXTRA_ADMINS_KEY);
    return sanitizeAdminList(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

export function loadTwoFactorEnabled() {
  try {
    const raw = localStorage.getItem(STORAGE_2FA_ENABLED_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function loadTwoFactorPin() {
  try {
    const raw = localStorage.getItem(STORAGE_2FA_PIN_KEY);
    const clean = (raw || '').trim();
    return /^\d{4,6}$/.test(clean) ? clean : DEFAULT_ADMIN_PIN;
  } catch {
    return DEFAULT_ADMIN_PIN;
  }
}

export function loadBlockedUsersLocal() {
  try {
    const raw = localStorage.getItem(BLOCKED_USERS_LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveBlockedUsersLocal(mapObj) {
  try {
    localStorage.setItem(BLOCKED_USERS_LOCAL_KEY, JSON.stringify(mapObj));
  } catch {}
}

export function sanitizeGuidesLibrary(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const title = String(item.title || item.name || item.label || '').trim();
      const content = String(item.content || item.description || item.note || '').trim();
      if (!title && !content) return null;
      return {
        id: String(item.id || `guide-${idx}-${title.toLowerCase().replace(/\s+/g, '-')}`),
        title: title || `Guía ${idx + 1}`,
        content,
      };
    })
    .filter(Boolean);
}

export function loadGuidesLibraryFromLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_GUIDES_LIBRARY_KEY);
    return sanitizeGuidesLibrary(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

export function saveGuidesLibraryToLocal(list) {
  try {
    localStorage.setItem(STORAGE_GUIDES_LIBRARY_KEY, JSON.stringify(list));
  } catch {}
}

export function loadMailboxLocal() {
  try {
    const raw = localStorage.getItem(MAILBOX_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveMailboxLocal(list) {
  try {
    localStorage.setItem(MAILBOX_STORAGE_KEY, JSON.stringify(list));
  } catch {}
}

export function parseUrlLines(rawText) {
  return (rawText || '')
    .split(/[\n,]+/)
    .map((u) => u.trim())
    .filter(Boolean);
}

export function sanitizeCustomSpecs(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => ({
      label: (item?.label || '').trim(),
      value: (item?.value || '').trim(),
    }))
    .filter((item) => item.label || item.value);
}

export function parseVariantLabels(variantsText) {
  return (variantsText || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

export function normalizeModelImagesMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean = {};
  Object.entries(raw).forEach(([k, v]) => {
    const key = String(k || '').trim();
    const val = String(v || '').trim();
    if (key && val) clean[key] = val;
  });
  return clean;
}

export function extractSubmodelsText(prod) {
  const raw = prod?.submodels ?? prod?.sizes ?? prod?.secondary_variants ?? [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) =>
        typeof item === 'string'
          ? item.trim()
          : String(item?.label || item?.name || item?.value || '').trim()
      )
      .filter(Boolean)
      .join(', ');
  }
  return typeof raw === 'string' ? raw : '';
}

export function extractProductGuides(prod) {
  const raw = prod?.enabled_guides ?? prod?.guides;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((g, idx) => {
      if (typeof g === 'string') {
        const title = g.trim();
        return title ? { id: `g-${idx}-${title}`, title, content: '' } : null;
      }
      if (g && typeof g === 'object') {
        const title = String(g.title || g.name || g.label || '').trim();
        const content = String(g.content || g.description || g.note || '').trim();
        if (!title && !content) return null;
        return {
          id: String(g.id || `g-${idx}-${title}`),
          title: title || `Guía ${idx + 1}`,
          content,
        };
      }
      return null;
    })
    .filter(Boolean);
}

export function parseReviewAttachments(rev) {
  const raw = rev?.attachments;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === 'string') {
        const url = item.trim();
        if (!url) return null;
        const isImg = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url);
        return {
          type: isImg ? 'image' : 'link',
          name: isImg ? 'Foto' : 'Enlace',
          url,
        };
      }
      if (item && typeof item === 'object' && item.url) {
        return {
          type: item.type || 'file',
          name: item.name || 'Adjunto',
          url: item.url,
        };
      }
      return null;
    })
    .filter(Boolean);
}

export function extractUrlList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item : item?.url || ''))
      .map((s) => String(s || '').trim())
      .filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return extractUrlList(parsed);
    } catch {}
    return trimmed
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function parseOrderEvidences(ord, extraRequestsByOrder = {}) {
  const reqExtra =
    extraRequestsByOrder[ord?.id] || extraRequestsByOrder[ord?.order_code] || [];
  const candidates = [
    ord?.return_evidence_urls,
    ord?.evidence_urls,
    ord?.evidence_images,
    ord?.return_images,
    ord?.attachments,
    ord?.proof_urls,
    ...reqExtra.flatMap((r) => [
      r?.evidence_urls,
      r?.attachments,
      r?.images,
      r?.image_url,
    ]),
  ];
  const urls = [];
  candidates.forEach((c) => {
    extractUrlList(c).forEach((u) => {
      if (!urls.includes(u)) urls.push(u);
    });
  });
  return urls;
}

export function resolveOrderProductThumbnail(ord, products = []) {
  if (ord?.product_image) return ord.product_image;
  const direct = products.find(
    (p) =>
      (ord?.product_id && p.id === ord.product_id) ||
      (ord?.product_name &&
        String(p.title || '').trim().toLowerCase() ===
          String(ord.product_name || '').trim().toLowerCase())
  );
  if (direct) {
    const variantKey = String(ord?.selected_variant || '').trim();
    if (variantKey && direct.model_images?.[variantKey]) {
      return direct.model_images[variantKey];
    }
    if (direct.images?.[0]) return direct.images[0];
  }
  return 'https://placehold.co/120x120/071929/F2C14E?text=MC';
}

export function getOrderTotalCop(ord) {
  const explicit = Number(ord?.order_total_cop || 0);
  if (explicit > 0) return explicit;
  return (Number(ord?.product_price) || 0) * (Number(ord?.quantity) || 1);
}

export function getProcessingElapsedHours(startIso) {
  if (!startIso) return 0;
  const ts = new Date(startIso).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, (Date.now() - ts) / (1000 * 60 * 60));
}
