import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Bell,
  Package,
  FolderTree,
  MessageSquarePlus,
  Settings,
  Plus,
  Trash2,
  Edit3,
  Upload,
  CheckCircle2,
  LogOut,
  Copy,
  Store,
  Users,
  RotateCcw,
  MapPin,
  Heart,
  CreditCard,
  KeyRound,
  ShieldCheck,
  Video,
  Layers,
  BookOpen,
  Camera,
  Paperclip,
  Link2,
  FileText,
  ExternalLink,
  Inbox,
  Volume2,
  Sparkles,
  Ban,
  Unlock,
  Globe,
  Monitor,
  AlertTriangle,
  Send,
  Truck,
  Clock,
  Lock,
  Image as ImageIcon,
  Reply,
  X,
  ChevronUp,
  ChevronDown,
  Search,
  Star,
  Cpu,
  Activity,
  ShieldAlert,
  Radar,
  BarChart3,
  PieChart,
  Calculator,
  TrendingUp,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { formatCOP, slugify } from '../utils/formatCOP';
import { ORDER_STATUSES, SHIPPING_MODES } from '../config/storeDefaults';
import {
  isSoundEnabled,
  setSoundEnabled,
  playSoftSound,
  setGlobalCustomSounds,
} from '../utils/uiSounds';
import {
  calculateMarketShippingCOP,
  SHIPPING_TIERS,
} from '../utils/shippingCalculator';
import LeaderControlPanel from '../components/LeaderControlPanel';
import SellerProfilePanel from '../components/SellerProfilePanel';
import SoundSettingsPanel from '../components/SoundSettingsPanel';
import ProductEditorPreview from '../components/ProductEditorPreview';

const RETURN_STATUS_OPTIONS = [
  'Solicitada',
  'En revisión',
  'Aprobada',
  'Rechazada',
  'Devolución solicitada',
  'Reembolso solicitado',
];
const LEAD_ADMIN_EMAIL = 'marketcolombia.oficial@gmail.com';
const HIGH_VALUE_THRESHOLD_COP = 500000;
const SLA_PROCESSING_HOURS = 24;
const SHIPMENT_STATUS_OPTIONS = [
  'Procesando',
  'Enviado',
  'En ciudad o localidad de entrega',
  'Primer intento fallido',
  'Segundo intento fallido',
  'Tercer intento fallido',
  'Entregado',
  'Retornado / Cancelado',
];
const DELIVERY_FAIL_REASONS = [
  'No atendieron en el domicilio (nadie abrió)',
  'Dirección incompleta o difícil de ubicar',
  'Cliente no contestó llamada / coordinación',
  'Zona cerrada o novedad de transporte',
];
const CONFIRMATION_TEMPLATES = [
  'Hola, confirmamos tu pedido de alto valor en Market Colombia. ¿Nos confirmas por favor si deseas continuar con el despacho?',
  'Por seguridad en pedidos superiores a $500.000 COP, ¿confirmas tu dirección, teléfono y despacho de este pedido?',
  'Tu pedido está listo para alistar. Por favor confírmanos si recibiremos el paquete en la dirección registrada.',
];
const DEFAULT_ADMIN_PIN = '2580';
const STORAGE_EXTRA_ADMINS_KEY = 'mc_extra_admin_emails_v1';
const STORAGE_2FA_ENABLED_KEY = 'mc_admin_2fa_enabled_v1';
const STORAGE_2FA_PIN_KEY = 'mc_admin_2fa_pin_v1';
const STORAGE_GUIDES_LIBRARY_KEY = 'mc_custom_guides_library_v1';
const MAILBOX_STORAGE_KEY = 'mc_store_mailbox_v1';
const BLOCKED_USERS_LOCAL_KEY = 'mc_blocked_users_fallback_v1';

function normalizeEmail(val) {
  return (val || '').trim().toLowerCase();
}

function dedupeOrdersList(list) {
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

function sanitizeAdminList(list) {
  if (!Array.isArray(list)) return [];
  return Array.from(
    new Set(
      list
        .map(normalizeEmail)
        .filter((em) => em && em.includes('@') && em !== LEAD_ADMIN_EMAIL)
    )
  );
}

function loadExtraAdminsFromLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_EXTRA_ADMINS_KEY);
    return sanitizeAdminList(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

function loadTwoFactorEnabled() {
  try {
    const raw = localStorage.getItem(STORAGE_2FA_ENABLED_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

function loadTwoFactorPin() {
  try {
    const raw = localStorage.getItem(STORAGE_2FA_PIN_KEY);
    const clean = (raw || '').trim();
    return /^\d{4,6}$/.test(clean) ? clean : DEFAULT_ADMIN_PIN;
  } catch {
    return DEFAULT_ADMIN_PIN;
  }
}

function loadBlockedUsersLocal() {
  try {
    const raw = localStorage.getItem(BLOCKED_USERS_LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBlockedUsersLocal(mapObj) {
  try {
    localStorage.setItem(BLOCKED_USERS_LOCAL_KEY, JSON.stringify(mapObj));
  } catch {
    // Ignorar
  }
}

function sanitizeGuidesLibrary(raw) {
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

function loadGuidesLibraryFromLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_GUIDES_LIBRARY_KEY);
    return sanitizeGuidesLibrary(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

function saveGuidesLibraryToLocal(list) {
  try {
    localStorage.setItem(STORAGE_GUIDES_LIBRARY_KEY, JSON.stringify(list));
  } catch {
    // Ignorar
  }
}

function loadMailboxLocal() {
  try {
    const raw = localStorage.getItem(MAILBOX_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveMailboxLocal(list) {
  try {
    localStorage.setItem(MAILBOX_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignorar
  }
}

function parseUrlLines(rawText) {
  return (rawText || '')
    .split(/[\n,]+/)
    .map((u) => u.trim())
    .filter(Boolean);
}

function sanitizeCustomSpecs(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => ({
      label: (item?.label || '').trim(),
      value: (item?.value || '').trim(),
    }))
    .filter((item) => item.label || item.value);
}

function parseVariantLabels(variantsText) {
  return (variantsText || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

function normalizeModelImagesMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean = {};
  Object.entries(raw).forEach(([k, v]) => {
    const key = String(k || '').trim();
    const val = String(v || '').trim();
    if (key && val) clean[key] = val;
  });
  return clean;
}

function extractSubmodelsText(prod) {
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

function extractProductGuides(prod) {
  const raw = prod?.enabled_guides ?? prod?.guides;
  if (!raw) return [];
  if (Array.isArray(raw)) {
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
  return [];
}

function parseReviewAttachments(rev) {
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

function extractUrlList(raw) {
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
    } catch {
      // No es JSON
    }
    return trimmed
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function parseOrderEvidences(ord, extraRequestsByOrder = {}) {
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

function resolveOrderProductThumbnail(ord, products = []) {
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

function getOrderTotalCop(ord) {
  const explicit = Number(ord?.order_total_cop || 0);
  if (explicit > 0) return explicit;
  return (Number(ord?.product_price) || 0) * (Number(ord?.quantity) || 1);
}

function getProcessingElapsedHours(startIso) {
  if (!startIso) return 0;
  const ts = new Date(startIso).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, (Date.now() - ts) / (1000 * 60 * 60));
}

function MarketBox3D() {
  return (
    <div className="relative flex flex-col items-center justify-center py-5 select-none">
      <style>{`
        @keyframes mcBoxSpin3d {
          0% { transform: rotateX(-18deg) rotateY(0deg); }
          50% { transform: rotateX(-14deg) rotateY(180deg); }
          100% { transform: rotateX(-18deg) rotateY(360deg); }
        }
        @keyframes mcBoxFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-7px); }
        }
        .mc-box-stage {
          perspective: 900px;
          width: 124px;
          height: 124px;
          display: flex;
          align-items: center;
          justify-content: center;
          animation: mcBoxFloat 4s ease-in-out infinite;
        }
        .mc-box-cube {
          position: relative;
          width: 86px;
          height: 86px;
          transform-style: preserve-3d;
          animation: mcBoxSpin3d 9s linear infinite;
        }
        .mc-box-face {
          position: absolute;
          width: 86px;
          height: 86px;
          border: 1.5px solid rgba(242, 193, 78, 0.78);
          border-radius: 14px;
          background: linear-gradient(145deg, #0f253a 0%, #071320 100%);
          box-shadow: inset 0 0 18px rgba(56, 189, 248, 0.14);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          backface-visibility: visible;
        }
        .mc-box-tape {
          position: absolute;
          top: 0;
          bottom: 0;
          width: 14px;
          background: linear-gradient(180deg, #f5cf6e 0%, #c99220 100%);
          opacity: 0.9;
        }
        .mc-box-front  { transform: translateZ(43px); }
        .mc-box-back   { transform: rotateY(180deg) translateZ(43px); }
        .mc-box-right  { transform: rotateY(90deg) translateZ(43px); }
        .mc-box-left   { transform: rotateY(-90deg) translateZ(43px); }
        .mc-box-top    { transform: rotateX(90deg) translateZ(43px); }
        .mc-box-bottom { transform: rotateX(-90deg) translateZ(43px); }
      `}</style>

      <div className="pointer-events-none absolute w-40 h-40 rounded-full bg-sky-400/12 blur-3xl" />

      <div className="mc-box-stage relative z-10">
        <div className="mc-box-cube">
          <div className="mc-box-face mc-box-front">
            <span className="text-2xl font-black tracking-tight text-[#F2C14E]">MC</span>
            <span className="text-[8px] font-bold uppercase tracking-widest text-slate-300 mt-0.5">
              Market Col
            </span>
          </div>
          <div className="mc-box-face mc-box-back">
            <span className="text-2xl font-black tracking-tight text-[#F2C14E]">MC</span>
            <span className="text-[8px] font-bold uppercase tracking-widest text-slate-300 mt-0.5">
              Oficial
            </span>
          </div>
          <div className="mc-box-face mc-box-right">
            <div className="mc-box-tape" />
            <span className="relative z-10 text-[9px] font-black text-slate-950 bg-[#F2C14E] px-1.5 py-0.5 rounded">
              3D
            </span>
          </div>
          <div className="mc-box-face mc-box-left">
            <div className="mc-box-tape" />
            <span className="relative z-10 text-[9px] font-black text-slate-950 bg-[#F2C14E] px-1.5 py-0.5 rounded">
              COL
            </span>
          </div>
          <div className="mc-box-face mc-box-top">
            <div className="mc-box-tape" />
          </div>
          <div className="mc-box-face mc-box-bottom" />
        </div>
      </div>

      <div className="w-20 h-2.5 rounded-full bg-black/45 blur-md mt-2" />
      <p className="mt-2.5 text-sm font-black tracking-wide text-[#F2C14E]">
        MARKET COLOMBIA
      </p>
      <p className="text-[11px] text-slate-300">
        Zona de seguridad · Verificación en dos pasos
      </p>
    </div>
  );
}

function ProductReviewHoloPicker({
  products = [],
  selectedId,
  onSelect,
  reviewsCountByProduct = {},
  onPreviewImage,
  label = 'Selector visual 3D de producto para reseña',
  badgeSuffix = 'res.',
  showEmptyOption = false,
  emptyLabel = 'Ningún producto seleccionado',
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const selectedProduct = useMemo(() => {
    if (!selectedId && showEmptyOption) return null;
    return products.find((p) => p.id === selectedId) || (showEmptyOption ? null : products[0]) || null;
  }, [products, selectedId, showEmptyOption]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.title, p.seller_name, p.brand, p.shipping_type]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [products, query]);

  return (
    <div className="relative space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-extrabold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#F2C14E]" />
          {label}
        </label>
        <span className="text-[11px] font-semibold text-slate-400">
          {products.length} disponibles
        </span>
      </div>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full mc-holo-3d-card rounded-2xl p-3 flex items-center justify-between gap-3 text-left border border-slate-700/80 bg-slate-900/90 text-white hover:border-[#F2C14E]/70 transition"
      >
        {selectedProduct ? (
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-600/80 bg-slate-950 shrink-0">
              <img
                src={
                  selectedProduct.images?.[0] ||
                  'https://placehold.co/120x120/071929/F2C14E?text=MC'
                }
                alt={selectedProduct.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate text-white">
                {selectedProduct.title}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-[#F2C14E] text-slate-950 font-extrabold">
                  {formatCOP(selectedProduct.price)}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 font-medium truncate max-w-[170px]">
                  {selectedProduct.seller_name || 'Market Colombia Oficial'}
                </span>
                {reviewsCountByProduct[selectedProduct.id] !== undefined && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-200 font-semibold border border-sky-400/20">
                    {reviewsCountByProduct[selectedProduct.id]} {badgeSuffix}
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-300 font-medium">{emptyLabel}</span>
        )}
        <ChevronDown
          className={`w-4 h-4 text-[#F2C14E] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="rounded-2xl border border-slate-700 p-3 shadow-2xl space-y-2.5 bg-slate-950/95 text-white z-20">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar producto por nombre, vendedor o marca..."
              className="w-full rounded-xl bg-slate-900 border border-slate-700 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#F2C14E]"
            />
          </div>

          <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
            {showEmptyOption && (
              <div
                onClick={() => {
                  onSelect('');
                  setOpen(false);
                  playSoftSound('tap');
                }}
                className="cursor-pointer rounded-xl px-3 py-2 text-xs text-slate-300 hover:bg-slate-900 border border-transparent hover:border-slate-700"
              >
                {emptyLabel}
              </div>
            )}
            {filtered.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">
                No hay productos que coincidan con &ldquo;{query}&rdquo;.
              </p>
            ) : (
              filtered.map((p) => {
                const isSelected = p.id === selectedProduct?.id;
                const imgSrc =
                  p.images?.[0] ||
                  'https://placehold.co/120x120/071929/F2C14E?text=MC';
                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      onSelect(p.id);
                      setOpen(false);
                      playSoftSound('tap');
                    }}
                    className={`cursor-pointer rounded-xl p-2 flex items-center justify-between gap-2.5 border transition ${
                      isSelected
                        ? 'bg-slate-800 border-[#F2C14E]/80'
                        : 'bg-slate-900/60 border-slate-800 hover:bg-slate-800/80 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviewImage?.(imgSrc);
                        }}
                        className="w-10 h-10 rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-slate-950"
                      >
                        <img
                          src={imgSrc}
                          alt={p.title}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {p.title}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {p.seller_name} · {formatCOP(p.price)}
                        </p>
                      </div>
                    </div>
                    {reviewsCountByProduct[p.id] !== undefined && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-sky-200 border border-slate-700 shrink-0">
                        {reviewsCountByProduct[p.id]} {badgeSuffix}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MetricsAndCalculatorTab({
  orders = [],
  products = [],
  sellers = [],
  reviewsCountByProduct = {},
  onPreviewImage,
}) {
  const [range, setRange] = useState('30d');
  const [selectedSeller, setSelectedSeller] = useState('ALL');

  const [calcProductId, setCalcProductId] = useState('');
  const [salePrice, setSalePrice] = useState('85000');
  const [supplierCost, setSupplierCost] = useState('42000');
  const [shippingAssumed, setShippingAssumed] = useState('0');
  const [feePercent, setFeePercent] = useState('8');
  const [adsOrPack, setAdsOrPack] = useState('5000');
  const [fixedMonthlyCost, setFixedMonthlyCost] = useState('0');
  const [unitsToCalc, setUnitsToCalc] = useState('10');

  // Cubicaje / peso volumétrico
  const [lengthCm, setLengthCm] = useState('30');
  const [widthCm, setWidthCm] = useState('20');
  const [heightCm, setHeightCm] = useState('15');
  const [realWeightKg, setRealWeightKg] = useState('1.2');
  const [volFactor, setVolFactor] = useState('5000');

  const rangeDaysMap = { '7d': 7, '15d': 15, '30d': 30, '6m': 180, '1y': 365 };
  const rangeLabelMap = {
    '7d': '7 días',
    '15d': '15 días',
    '30d': '30 días',
    '6m': '6 meses',
    '1y': '1 año',
  };

  const filteredOrders = useMemo(() => {
    const days = rangeDaysMap[range] || 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return orders.filter((o) => {
      const ts = new Date(o?.created_at || 0).getTime();
      if (!Number.isNaN(ts) && ts < cutoff) return false;
      if (selectedSeller !== 'ALL') {
        const sName = String(o?.seller_name || 'Market Colombia Oficial').trim();
        if (sName !== selectedSeller) return false;
      }
      return true;
    });
  }, [orders, range, selectedSeller]);

  const sellerNames = useMemo(() => {
    const set = new Set();
    sellers.forEach((s) => s?.name && set.add(String(s.name).trim()));
    orders.forEach((o) => set.add(String(o?.seller_name || 'Market Colombia Oficial').trim()));
    return Array.from(set);
  }, [sellers, orders]);

  const salesBySeller = useMemo(() => {
    const map = {};
    const days = rangeDaysMap[range] || 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    orders.forEach((o) => {
      const ts = new Date(o?.created_at || 0).getTime();
      if (!Number.isNaN(ts) && ts < cutoff) return;
      const sName = String(o?.seller_name || 'Market Colombia Oficial').trim();
      const total = getOrderTotalCop(o);
      if (!map[sName]) map[sName] = { name: sName, total: 0, count: 0 };
      map[sName].total += total;
      map[sName].count += 1;
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [orders, range]);

  const totals = useMemo(() => {
    const gross = filteredOrders.reduce((acc, o) => acc + getOrderTotalCop(o), 0);
    const shippingCalcList = filteredOrders.map((o) =>
      calculateMarketShippingCOP(
        getOrderTotalCop(o),
        o?.shipping_type,
        o?.shipping_tier || 'Estándar',
        o
      )
    );
    const shippingCollected = shippingCalcList.reduce((acc, s) => acc + s.cost, 0);
    const freeBucketCount = shippingCalcList.filter((s) => s.isFree).length;
    const colCount = filteredOrders.filter(
      (o) => !String(o?.shipping_type || '').toLowerCase().includes('international')
    ).length;
    const intCount = filteredOrders.length - colCount;
    return {
      gross,
      shippingCollected,
      avgTicket: filteredOrders.length > 0 ? gross / filteredOrders.length : 0,
      freeBucketCount,
      colCount,
      intCount,
    };
  }, [filteredOrders]);

  const maxSellerSales = Math.max(1, ...salesBySeller.map((s) => s.total));
  const totalAllSellers = Math.max(
    1,
    salesBySeller.reduce((acc, s) => acc + s.total, 0)
  );
  const donutColors = ['#F2C14E', '#38BDF8', '#34D399', '#A78BFA', '#FB7185', '#60A5FA'];

  const donutGradient = useMemo(() => {
    if (salesBySeller.length === 0) return 'conic-gradient(#1e293b 0% 100%)';
    let acc = 0;
    const stops = salesBySeller.map((s, idx) => {
      const pct = (s.total / totalAllSellers) * 100;
      const start = acc;
      acc += pct;
      const color = donutColors[idx % donutColors.length];
      return `${color} ${start.toFixed(1)}% ${acc.toFixed(1)}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }, [salesBySeller, totalAllSellers]);

  const handleLoadProductIntoCalc = (id) => {
    setCalcProductId(id);
    if (!id) return;
    const p = products.find((item) => item.id === id);
    if (!p) return;
    const price = Number(p.price) || 0;
    setSalePrice(String(price));
    setSupplierCost(String(Math.round(price * 0.55)));
    const ship = calculateMarketShippingCOP(
      price,
      p.shipping_type,
      p.shipping_tier || 'Estándar',
      p
    );
    setShippingAssumed(ship.isFree ? '16000' : '0');
    setUnitsToCalc(String(Math.max(1, Number(p.stock_quantity) || 1)));
  };

  const priceNum = Number(salePrice) || 0;
  const costNum = Number(supplierCost) || 0;
  const shipNum = Number(shippingAssumed) || 0;
  const feeNum = Number(feePercent) || 0;
  const adsNum = Number(adsOrPack) || 0;
  const fixedNum = Number(fixedMonthlyCost) || 0;
  const unitsNum = Math.max(1, Number(unitsToCalc) || 1);

  const feeValue = priceNum * (feeNum / 100);
  const totalCostPerUnit = costNum + shipNum + feeValue + adsNum;
  const profitPerUnit = priceNum - totalCostPerUnit;
  const marginPercent = priceNum > 0 ? (profitPerUnit / priceNum) * 100 : 0;
  const roiPercent = totalCostPerUnit > 0 ? (profitPerUnit / totalCostPerUnit) * 100 : 0;
  const breakEvenUnits =
    fixedNum > 0 && profitPerUnit > 0 ? Math.ceil(fixedNum / profitPerUnit) : null;

  const l = Number(lengthCm) || 0;
  const w = Number(widthCm) || 0;
  const h = Number(heightCm) || 0;
  const factor = Math.max(1, Number(volFactor) || 5000);
  const realKg = Number(realWeightKg) || 0;
  const volumeM3 = (l * w * h) / 1_000_000;
  const volumetricKg = (l * w * h) / factor;
  const billableKg = Math.max(realKg, volumetricKg);

  return (
    <div className="space-y-6">
      <div className="mc-holo-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#F2C14E]" />
            Métricas, Fórmulas y Cubicaje
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Analiza la tienda completa, proyecta márgenes reales sin cero bloqueado y calcula peso volumétrico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Object.keys(rangeDaysMap).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                range === key
                  ? 'bg-[#F2C14E] text-slate-950 border-[#F2C14E]'
                  : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
              }`}
            >
              {rangeLabelMap[key]}
            </button>
          ))}

          <select
            value={selectedSeller}
            onChange={(e) => setSelectedSeller(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
          >
            <option value="ALL">Toda la tienda</option>
            {sellerNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase text-slate-400">
            Ventas ({rangeLabelMap[range]})
          </span>
          <p className="text-xl font-black text-[#F2C14E] mt-1">{formatCOP(totals.gross)}</p>
          <p className="text-[11px] text-slate-400">{filteredOrders.length} pedidos</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase text-slate-400">Ticket promedio</span>
          <p className="text-xl font-black text-white mt-1">{formatCOP(totals.avgTicket)}</p>
          <p className="text-[11px] text-slate-400">Por pedido en el periodo</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase text-emerald-400">
            Apartado Gratis
          </span>
          <p className="text-xl font-black text-white mt-1">{totals.freeBucketCount}</p>
          <p className="text-[11px] text-slate-400">No cobrados al encargado</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase text-sky-400">
            Envío estimado cobrado
          </span>
          <p className="text-xl font-black text-white mt-1">
            {formatCOP(totals.shippingCollected)}
          </p>
          <p className="text-[11px] text-slate-400">
            {totals.colCount} Col · {totals.intCount} Int
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 mc-holo-panel rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold uppercase text-[#F2C14E] flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> Diagrama de Barras — Ventas por Vendedor
          </h3>
          {salesBySeller.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Sin pedidos registrados en este periodo.
            </p>
          ) : (
            <div className="space-y-3">
              {salesBySeller.map((s, idx) => {
                const widthPct = Math.max(4, Math.round((s.total / maxSellerSales) * 100));
                const sharePct = ((s.total / totalAllSellers) * 100).toFixed(1);
                return (
                  <div key={s.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white truncate max-w-[60%]">{s.name}</span>
                      <span className="font-extrabold text-[#F2C14E]">
                        {formatCOP(s.total)} ({sharePct}%)
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: donutColors[idx % donutColors.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 mc-holo-panel rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold uppercase text-[#F2C14E] flex items-center gap-2">
            <PieChart className="w-4 h-4" /> Diagrama Circular — Participación %
          </h3>
          <div className="flex flex-col sm:flex-row lg:flex-col items-center gap-5">
            <div
              className="w-44 h-44 rounded-full relative flex items-center justify-center shrink-0 border border-slate-700 shadow-lg"
              style={{ background: donutGradient }}
            >
              <div className="w-24 h-24 rounded-full bg-slate-950 flex flex-col items-center justify-center text-center p-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Total</span>
                <span className="text-xs font-black text-[#F2C14E]">
                  {formatCOP(
                    totalAllSellers === 1 && salesBySeller.length === 0 ? 0 : totalAllSellers
                  )}
                </span>
              </div>
            </div>
            <div className="w-full space-y-1.5 text-xs">
              {salesBySeller.map((s, idx) => (
                <div key={s.name} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 truncate text-slate-200">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: donutColors[idx % donutColors.length] }}
                    />
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="font-bold text-white shrink-0">
                    {((s.total / totalAllSellers) * 100).toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mc-holo-panel rounded-3xl p-6 space-y-5">
        <div className="border-b border-slate-800 pb-4 space-y-4">
          <h3 className="text-lg font-extrabold text-[#F2C14E] flex items-center gap-2">
            <Calculator className="w-5 h-5" /> Calculadora de Ganancia y Fórmulas
          </h3>

          <ProductReviewHoloPicker
            products={products}
            selectedId={calcProductId}
            onSelect={handleLoadProductIntoCalc}
            reviewsCountByProduct={reviewsCountByProduct}
            onPreviewImage={onPreviewImage}
            label="Cargar datos desde un producto (selector visual)"
            showEmptyOption
            emptyLabel="Cálculo manual (selecciona un producto si deseas precargar)"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            ['Precio de venta (COP)', salePrice, setSalePrice],
            ['Costo del producto (COP)', supplierCost, setSupplierCost],
            ['Envío asumido (COP)', shippingAssumed, setShippingAssumed],
            ['Comisión plataforma (%)', feePercent, setFeePercent],
            ['Empaque / pauta (COP)', adsOrPack, setAdsOrPack],
            ['Costos fijos mes (COP)', fixedMonthlyCost, setFixedMonthlyCost],
            ['Unidades a proyectar', unitsToCalc, setUnitsToCalc],
          ].map(([label, val, setter]) => (
            <div key={label}>
              <label className="block font-bold text-slate-300 mb-1">{label}</label>
              <input
                type="text"
                inputMode="decimal"
                value={val}
                onChange={(e) => setter(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:outline-none focus:border-[#F2C14E]"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Ganancia neta / unidad
            </span>
            <p
              className={`text-2xl font-black mt-1 ${
                profitPerUnit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatCOP(profitPerUnit)}
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Margen / ROI
            </span>
            <p className="text-xl font-black text-[#F2C14E] mt-1">
              {marginPercent.toFixed(1)}% · ROI {roiPercent.toFixed(1)}%
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Ganancia ({unitsNum} ud.)
            </span>
            <p
              className={`text-2xl font-black mt-1 ${
                profitPerUnit >= 0 ? 'text-sky-300' : 'text-rose-400'
              }`}
            >
              {formatCOP(profitPerUnit * unitsNum)}
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Punto de equilibrio
            </span>
            <p className="text-xl font-black text-white mt-1">
              {breakEvenUnits ? `${breakEvenUnits} ud.` : '—'}
            </p>
          </div>
        </div>
      </div>

      <div className="mc-holo-panel rounded-3xl p-6 space-y-4">
        <h3 className="text-lg font-extrabold text-[#F2C14E] flex items-center gap-2">
          <Calculator className="w-5 h-5" /> Calculadora de Cubicaje y Peso Volumétrico
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          {[
            ['Largo (cm)', lengthCm, setLengthCm],
            ['Ancho (cm)', widthCm, setWidthCm],
            ['Alto (cm)', heightCm, setHeightCm],
            ['Peso real (kg)', realWeightKg, setRealWeightKg],
          ].map(([label, val, setter]) => (
            <div key={label}>
              <label className="block font-bold text-slate-300 mb-1">{label}</label>
              <input
                type="text"
                inputMode="decimal"
                value={val}
                onChange={(e) => setter(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:outline-none focus:border-[#F2C14E]"
              />
            </div>
          ))}
          <div>
            <label className="block font-bold text-slate-300 mb-1">Factor divisor</label>
            <select
              value={volFactor}
              onChange={(e) => setVolFactor(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:outline-none focus:border-[#F2C14E]"
            >
              <option value="5000">5000 (Aéreo / Courier)</option>
              <option value="6000">6000 (Estándar)</option>
              <option value="400">400 (Carga especial)</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-3.5">
            <span className="text-slate-400 uppercase font-bold block">Volumen</span>
            <span className="text-lg font-black text-white">{volumeM3.toFixed(4)} m³</span>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-3.5">
            <span className="text-slate-400 uppercase font-bold block">Peso volumétrico</span>
            <span className="text-lg font-black text-[#F2C14E]">
              {volumetricKg.toFixed(2)} kg
            </span>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-3.5">
            <span className="text-slate-400 uppercase font-bold block">Peso facturable</span>
            <span className="text-lg font-black text-emerald-400">
              {billableKg.toFixed(2)} kg
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderProductThumb({ ord, products = [], onPreview, size = 'md' }) {
  const thumbUrl = resolveOrderProductThumbnail(ord, products);
  const sizeCls = size === 'sm' ? 'w-11 h-11' : 'w-14 h-14';
  return (
    <button
      type="button"
      onClick={() => onPreview?.(thumbUrl)}
      title="Ampliar miniatura del producto"
      className={`${sizeCls} relative rounded-2xl overflow-hidden border border-slate-600/80 bg-slate-950 shrink-0 hover:scale-105 hover:border-[#F2C14E] transition group`}
    >
      <img
        src={thumbUrl}
        alt={ord?.product_name || 'Producto Market Colombia'}
        className="w-full h-full object-cover"
      />
      <span className="pointer-events-none absolute inset-0 bg-slate-950/20 opacity-0 group-hover:opacity-100 transition" />
    </button>
  );
}

function ClientPasswordCell({ passwordValue, updatedAt, activePin }) {
  const [askingPin, setAskingPin] = useState(false);
  const [pin, setPin] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');

  const handleOpenPin = () => {
    setPin('');
    setError('');
    setAskingPin(true);
  };

  const handleCheckPin = (e) => {
    e.preventDefault();
    if (pin.trim() === activePin) {
      setVisible(true);
      setAskingPin(false);
      setPin('');
      setError('');
    } else {
      setError('PIN incorrecto');
    }
  };

  const handleHide = () => {
    setVisible(false);
    setPin('');
    setError('');
  };

  return (
    <div className="space-y-1.5">
      {visible ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs sm:text-sm font-bold text-[#F2C14E] bg-slate-950/90 border border-amber-300/35 px-2.5 py-1 rounded-lg">
            {passwordValue || 'Sin clave registrada'}
          </span>
          <button
            type="button"
            onClick={handleHide}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
          >
            Ocultar
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-slate-400">••••••••</span>
          {!askingPin ? (
            <button
              type="button"
              onClick={handleOpenPin}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold"
            >
              Ver
            </button>
          ) : (
            <form onSubmit={handleCheckPin} className="flex flex-wrap items-center gap-1.5">
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN extra"
                className="w-24 px-2.5 py-1 text-xs border border-slate-600 rounded-lg bg-slate-950 text-white"
                autoFocus
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => {
                  setAskingPin(false);
                  setPin('');
                  setError('');
                }}
                className="px-2.5 py-1 rounded-lg text-slate-400 hover:text-white text-xs"
              >
                Cancelar
              </button>
              {error && <span className="text-xs font-bold text-rose-300">{error}</span>}
            </form>
          )}
        </div>
      )}

      {updatedAt && (
        <p className="text-[11px] text-slate-400">
          Última actualización de clave: {new Date(updatedAt).toLocaleString('es-CO')}
        </p>
      )}
    </div>
  );
}

export default function AdminPage({
  products = [],
  categories = [],
  storeSettings,
  onRefreshData,
}) {
  const safeRefresh = useCallback(() => {
    if (typeof onRefreshData === 'function') onRefreshData();
  }, [onRefreshData]);

  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [extraAdmins, setExtraAdmins] = useState(() => loadExtraAdminsFromLocal());
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(() => loadTwoFactorEnabled());
  const [adminPin, setAdminPin] = useState(() => loadTwoFactorPin());
  const [newPinInput, setNewPinInput] = useState(() => loadTwoFactorPin());
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [secondFactorPassed, setSecondFactorPassed] = useState(false);

  const [soundEffectsActive, setSoundEffectsActive] = useState(() => isSoundEnabled());
  const [customSoundsMap, setCustomSoundsMap] = useState(
    storeSettings?.custom_sounds && typeof storeSettings.custom_sounds === 'object'
      ? storeSettings.custom_sounds
      : {}
  );

  const [activeTab, setActiveTab] = useState('orders');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [orders, setOrders] = useState([]);
  const [shipmentsByOrder, setShipmentsByOrder] = useState({});
  const [extraReturnRequestsByOrder, setExtraReturnRequestsByOrder] = useState({});
  const [confirmationDrafts, setConfirmationDrafts] = useState({});
  const [attemptReasonDrafts, setAttemptReasonDrafts] = useState({});
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [deletingOrderId, setDeletingOrderId] = useState(null);
  const [sellersList, setSellersList] = useState([]);

  const [mailboxItems, setMailboxItems] = useState(() => loadMailboxLocal());
  const [mailboxSearch, setMailboxSearch] = useState('');
  const [mailboxReplyDrafts, setMailboxReplyDrafts] = useState({});

  const [guidesLibrary, setGuidesLibrary] = useState(() => loadGuidesLibraryFromLocal());
  const [guideDraftId, setGuideDraftId] = useState(null);
  const [guideDraftTitle, setGuideDraftTitle] = useState('');
  const [guideDraftContent, setGuideDraftContent] = useState('');

  const [buyerProfiles, setBuyerProfiles] = useState([]);
  const [buyerAddresses, setBuyerAddresses] = useState([]);
  const [buyerPayments, setBuyerPayments] = useState([]);
  const [buyerFavorites, setBuyerFavorites] = useState([]);
  const [selectedBuyerEmail, setSelectedBuyerEmail] = useState('');
  const [blockedUsersFallback, setBlockedUsersFallback] = useState(() => loadBlockedUsersLocal());
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [savingUserBlock, setSavingUserBlock] = useState(false);
  const [generatingSupportLink, setGeneratingSupportLink] = useState(false);
  const [lastSupportLink, setLastSupportLink] = useState('');

  const [returnDrafts, setReturnDrafts] = useState({});
  const [returnFilter, setReturnFilter] = useState('all');
  const [lightboxUrl, setLightboxUrl] = useState('');

  const emptyProduct = {
    id: null,
    title: '',
    price: '',
    compare_at_price: '',
    category_id: '',
    status: 'published',
    is_available: true,
    stock_quantity: 10,
    seller_id: '',
    seller_name: 'Market Colombia Oficial',
    shipping_type: 'Envío Col',
    shipping_tier: 'Estándar',
    free_shipping_scope: 'none',
    rating_override: 5.0,
    custom_badge_text: '',
    custom_badge_bg: '#123B5D',
    custom_badge_color: '#FFFFFF',
    custom_badge_glow: 'soft',
    imageMode: 'upload',
    images: [],
    imageUrlsText: '',
    video_url: '',
    variantsText: '',
    modelImages: {},
    submodelsText: '',
    selectedGuides: [],
    short_description: '',
    description: '',
    brand: '',
    specifications: '',
    dimensions: '',
    customSpecs: [],
    monthly_sales_label: 'Ventas este mes',
    monthly_sales_count: 0,
    show_public_stats: true,
  };

  const [productForm, setProductForm] = useState(emptyProduct);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');

  const [reviewProductId, setReviewProductId] = useState('');
  const [productReviewsList, setProductReviewsList] = useState([]);
  const [reviewsCountByProduct, setReviewsCountByProduct] = useState({});
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBadge, setReviewBadge] = useState('Compra verificada');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewDate, setReviewDate] = useState(new Date().toISOString().split('T')[0]);
  const [reviewAttachments, setReviewAttachments] = useState([]);
  const [reviewExtraLink, setReviewExtraLink] = useState('');
  const [uploadingReviewFiles, setUploadingReviewFiles] = useState(false);
  const [savingReview, setSavingReview] = useState(false);

  const [settingsForm, setSettingsForm] = useState({
    store_name: 'Market Colombia',
    slogan: 'De Colombia para todo el mundo.',
    sub_slogan: 'Buenos precios, productos reales.',
    hero_title: '',
    hero_subtitle: '',
    contact_email: LEAD_ADMIN_EMAIL,
  });

  const currentUserEmail = normalizeEmail(session?.user?.email);
  const isLeadAdmin = currentUserEmail === LEAD_ADMIN_EMAIL;
  const isAuthorizedAdmin =
    Boolean(session) && (isLeadAdmin || extraAdmins.includes(currentUserEmail));
  const isPanelUnlocked = isAuthorizedAdmin && (!twoFactorEnabled || secondFactorPassed);

  const uniqueOrders = useMemo(() => dedupeOrdersList(orders), [orders]);

  const orderMetrics = useMemo(() => {
    const totalCop = uniqueOrders.reduce((acc, o) => acc + getOrderTotalCop(o), 0);
    const highValueCount = uniqueOrders.filter(
      (o) => Boolean(o.high_value_risk) || getOrderTotalCop(o) > HIGH_VALUE_THRESHOLD_COP
    ).length;
    const slaAlertsCount = uniqueOrders.filter(
      (o) =>
        o.status === 'Procesando' &&
        getProcessingElapsedHours(o.processing_started_at || o.created_at) >=
          SLA_PROCESSING_HOURS
    ).length;
    const pendingReturnsCount = uniqueOrders.filter((o) => Boolean(o.return_status)).length;
    return { totalCop, highValueCount, slaAlertsCount, pendingReturnsCount };
  }, [uniqueOrders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return uniqueOrders.filter((ord) => {
      if (orderStatusFilter !== 'all' && ord.status !== orderStatusFilter) {
        return false;
      }
      if (!q) return true;
      return [
        ord.order_code,
        ord.buyer_email,
        ord.buyer_name,
        ord.product_name,
        ord.selected_variant,
        ord.delivery_address,
        ord.status,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [uniqueOrders, orderStatusFilter, orderSearch]);

  const logShipmentEvent = useCallback(
    async ({
      orderId,
      shipmentId = null,
      eventType,
      attemptNumber = null,
      reasonCode = null,
      note = null,
    }) => {
      try {
        await supabase.from('shipment_events').insert([
          {
            order_id: orderId,
            shipment_id: shipmentId,
            event_type: eventType,
            attempt_number: attemptNumber,
            reason_code: reasonCode,
            note,
            actor_email: currentUserEmail || LEAD_ADMIN_EMAIL,
          },
        ]);
      } catch {
        // Ignorar si no existe
      }
    },
    [currentUserEmail]
  );

  const persistGuidesLibrary = useCallback(async (nextList) => {
    const clean = sanitizeGuidesLibrary(nextList);
    setGuidesLibrary(clean);
    saveGuidesLibraryToLocal(clean);
    try {
      await supabase
        .from('store_settings')
        .update({ custom_guides: clean, updated_at: new Date().toISOString() })
        .eq('id', 1);
    } catch {
      // Queda en localStorage
    }
  }, []);

  const fetchMailbox = useCallback(async () => {
    const localList = loadMailboxLocal();
    try {
      const { data, error } = await supabase
        .from('store_feedback')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        setMailboxItems(data);
        saveMailboxLocal(data);
        return;
      }
    } catch {
      // Ignorar
    }
    setMailboxItems(localList);
  }, []);

  const fetchReviewsSummary = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('product_reviews')
        .select('product_id');
      if (!error && Array.isArray(data)) {
        const counts = {};
        data.forEach((row) => {
          if (row?.product_id) {
            counts[row.product_id] = (counts[row.product_id] || 0) + 1;
          }
        });
        setReviewsCountByProduct(counts);
      }
    } catch {
      // Ignorar
    }
  }, []);

  const fetchSellers = useCallback(async () => {
    const { data, error } = await supabase
      .from('sellers')
      .select('*')
      .order('created_at', { ascending: true });

    if (!error && Array.isArray(data)) {
      setSellersList(data);
      const defaultSeller =
        data.find((s) => s.name === 'Market Colombia Oficial') || data[0];
      if (defaultSeller) {
        setProductForm((prev) => ({
          ...prev,
          seller_id: prev.seller_id || defaultSeller.id,
          seller_name: prev.seller_id ? prev.seller_name : defaultSeller.name,
        }));
      }
    }
  }, []);

  const saveLocalAdmins = useCallback((list) => {
    try {
      localStorage.setItem(STORAGE_EXTRA_ADMINS_KEY, JSON.stringify(list));
    } catch {
      // Ignorar
    }
  }, []);

  const fetchAuthorizedAdmins = useCallback(async () => {
    const { data, error } = await supabase
      .from('admin_access_list')
      .select('email');

    if (error) {
      const localList = loadExtraAdminsFromLocal();
      setExtraAdmins(localList);
      return localList;
    }

    const list = sanitizeAdminList((data || []).map((row) => row.email));
    setExtraAdmins(list);
    saveLocalAdmins(list);
    return list;
  }, [saveLocalAdmins]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_2FA_ENABLED_KEY, String(twoFactorEnabled));
    } catch {
      // Ignorar
    }
  }, [twoFactorEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_2FA_PIN_KEY, adminPin);
    } catch {
      // Ignorar
    }
  }, [adminPin]);

  useEffect(() => {
    if (storeSettings) {
      setSettingsForm({
        store_name: storeSettings.store_name || 'Market Colombia',
        slogan: storeSettings.slogan || 'De Colombia para todo el mundo.',
        sub_slogan: storeSettings.sub_slogan || 'Buenos precios, productos reales.',
        hero_title: storeSettings.hero_title || '',
        hero_subtitle: storeSettings.hero_subtitle || '',
        contact_email: storeSettings.contact_email || LEAD_ADMIN_EMAIL,
      });

      const dbGuides = sanitizeGuidesLibrary(storeSettings.custom_guides);
      if (dbGuides.length > 0) {
        setGuidesLibrary(dbGuides);
        saveGuidesLibraryToLocal(dbGuides);
      }

      if (storeSettings.custom_sounds && typeof storeSettings.custom_sounds === 'object') {
        setCustomSoundsMap(storeSettings.custom_sounds);
        setGlobalCustomSounds(storeSettings.custom_sounds);
      }
    }
  }, [storeSettings]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      setSecondFactorPassed(false);
      if (data.session) {
        await fetchAuthorizedAdmins();
      }
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      async (_event, newSession) => {
        setSession(newSession);
        setSecondFactorPassed(false);
        setPinInput('');
        setPinError('');
        if (newSession) {
          await fetchAuthorizedAdmins();
        }
      }
    );

    return () => listener.subscription.unsubscribe();
  }, [fetchAuthorizedAdmins]);

  const fetchOrdersAndProfiles = useCallback(async () => {
    setLoadingOrders(true);
    const [ordRes, addrRes, payRes, favRes, profRes, shipRes, retReqRes] =
      await Promise.all([
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('buyer_addresses').select('*').order('created_at', { ascending: false }),
        supabase.from('buyer_payment_methods').select('*').order('created_at', { ascending: false }),
        supabase.from('buyer_favorites').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('*'),
        supabase.from('order_shipments').select('*').order('created_at', { ascending: true }),
        supabase.from('return_requests').select('*').order('created_at', { ascending: false }),
      ]);

    const loadedOrders = dedupeOrdersList(ordRes.data || []);
    setOrders(loadedOrders);
    setBuyerAddresses(addrRes.data || []);
    setBuyerPayments(payRes.data || []);
    setBuyerFavorites(favRes.data || []);
    setBuyerProfiles(profRes.data || []);

    const groupedShipments = {};
    (shipRes.data || []).forEach((sh) => {
      if (!groupedShipments[sh.order_id]) groupedShipments[sh.order_id] = [];
      groupedShipments[sh.order_id].push(sh);
    });
    setShipmentsByOrder(groupedShipments);

    const groupedRetReq = {};
    if (!retReqRes?.error && Array.isArray(retReqRes?.data)) {
      retReqRes.data.forEach((req) => {
        if (req.order_id) {
          groupedRetReq[req.order_id] = [...(groupedRetReq[req.order_id] || []), req];
        }
        if (req.order_code) {
          groupedRetReq[req.order_code] = [...(groupedRetReq[req.order_code] || []), req];
        }
      });
    }
    setExtraReturnRequestsByOrder(groupedRetReq);

    const initialDrafts = {};
    const initialConfirmDrafts = {};
    loadedOrders.forEach((o) => {
      initialDrafts[o.id] = {
        return_status: o.return_status || 'Solicitada',
        return_admin_note: o.return_admin_note || '',
      };
      initialConfirmDrafts[o.id] =
        o.confirmation_request_message || CONFIRMATION_TEMPLATES[0];
    });
    setReturnDrafts(initialDrafts);
    setConfirmationDrafts(initialConfirmDrafts);
    setLoadingOrders(false);
  }, []);

  useEffect(() => {
    if (isPanelUnlocked) {
      fetchOrdersAndProfiles();
      fetchSellers();
      fetchMailbox();
      fetchReviewsSummary();
    }
  }, [
    isPanelUnlocked,
    fetchOrdersAndProfiles,
    fetchSellers,
    fetchMailbox,
    fetchReviewsSummary,
  ]);

  useEffect(() => {
    if (products.length > 0 && !reviewProductId) {
      setReviewProductId(products[0].id);
    }
  }, [products, reviewProductId]);

  const loadReviewsForProduct = useCallback(async (targetProductId) => {
    if (!targetProductId) return;
    const { data } = await supabase
      .from('product_reviews')
      .select('*')
      .eq('product_id', targetProductId)
      .order('review_date', { ascending: false });
    setProductReviewsList(data || []);
    setReviewsCountByProduct((prev) => ({
      ...prev,
      [targetProductId]: (data || []).length,
    }));
  }, []);

  useEffect(() => {
    if (!reviewProductId || !isPanelUnlocked) return;
    setEditingReviewId(null);
    loadReviewsForProduct(reviewProductId);
  }, [reviewProductId, isPanelUnlocked, loadReviewsForProduct]);

  const uniqueEmails = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...uniqueOrders.map((o) => o.buyer_email),
            ...buyerAddresses.map((a) => a.buyer_email),
            ...buyerPayments.map((p) => p.buyer_email),
            ...buyerFavorites.map((f) => f.buyer_email),
            ...buyerProfiles.map((pr) => pr.email),
          ]
            .filter(Boolean)
            .map((e) => normalizeEmail(e))
        )
      ),
    [uniqueOrders, buyerAddresses, buyerPayments, buyerFavorites, buyerProfiles]
  );

  const activeBuyerFilter = selectedBuyerEmail || uniqueEmails[0] || '';
  const activeBuyerProfile = buyerProfiles.find(
    (pr) => normalizeEmail(pr.email) === activeBuyerFilter
  );
  const localFallbackRecord = activeBuyerFilter
    ? blockedUsersFallback[activeBuyerFilter]
    : null;

  const isActiveBuyerBlocked = Boolean(
    activeBuyerProfile?.is_blocked ?? localFallbackRecord?.is_blocked
  );
  const activeBlockedReason =
    activeBuyerProfile?.blocked_reason || localFallbackRecord?.blocked_reason || '';
  const activeBlockedAt =
    activeBuyerProfile?.blocked_at || localFallbackRecord?.blocked_at || '';

  useEffect(() => {
    setBlockReasonInput(activeBlockedReason || '');
    setLastSupportLink('');
  }, [activeBuyerFilter, activeBlockedReason]);

  const handleDeleteOrder = async (ord) => {
    if (!ord?.id) return;
    const confirmed = window.confirm(
      `¿Eliminar permanentemente el pedido ${ord.order_code || ord.id} (incluidos sus paquetes/envíos)? Úsalo solo para pedidos de prueba o registros inválidos.`
    );
    if (!confirmed) return;

    setDeletingOrderId(ord.id);
    setFeedbackMsg('');

    try {
      await supabase.from('order_shipments').delete().eq('order_id', ord.id);
      const { error } = await supabase.from('orders').delete().eq('id', ord.id);

      if (error) {
        setFeedbackMsg('No se pudo eliminar el pedido en Supabase: ' + error.message);
        setDeletingOrderId(null);
        return;
      }

      setOrders((prev) => prev.filter((o) => o.id !== ord.id));
      setShipmentsByOrder((prev) => {
        const next = { ...prev };
        delete next[ord.id];
        return next;
      });
      setReturnDrafts((prev) => {
        const next = { ...prev };
        delete next[ord.id];
        return next;
      });

      playSoftSound('tap');
      setFeedbackMsg(
        `Pedido ${ord.order_code || ord.id} eliminado del panel y de la base de datos.`
      );
    } catch (err) {
      setFeedbackMsg('Error al eliminar el pedido: ' + (err?.message || 'red'));
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleRequestHighValueConfirmation = async (ord) => {
    const msg = (confirmationDrafts[ord.id] || CONFIRMATION_TEMPLATES[0]).trim();
    if (!msg) {
      setFeedbackMsg('Escribe o elige un mensaje antes de solicitar confirmación.');
      return;
    }

    const nowIso = new Date().toISOString();
    const totalCop = getOrderTotalCop(ord);
    const { error } = await supabase
      .from('orders')
      .update({
        order_total_cop: totalCop,
        high_value_risk: totalCop > HIGH_VALUE_THRESHOLD_COP,
        risk_reason:
          totalCop > HIGH_VALUE_THRESHOLD_COP ? 'supera_500000_cop' : ord.risk_reason,
        confirmation_requested: true,
        confirmation_request_message: msg,
        confirmation_requested_at: nowIso,
        buyer_confirmation_status: 'pending',
        last_status_seen_by_buyer: false,
      })
      .eq('id', ord.id);

    if (error) {
      setFeedbackMsg('Error al enviar solicitud de confirmación: ' + error.message);
      return;
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === ord.id
          ? {
              ...o,
              order_total_cop: totalCop,
              high_value_risk: totalCop > HIGH_VALUE_THRESHOLD_COP,
              risk_reason:
                totalCop > HIGH_VALUE_THRESHOLD_COP ? 'supera_500000_cop' : o.risk_reason,
              confirmation_requested: true,
              confirmation_request_message: msg,
              confirmation_requested_at: nowIso,
              buyer_confirmation_status: 'pending',
            }
          : o
      )
    );

    await logShipmentEvent({
      orderId: ord.id,
      eventType: 'high_value_confirmation_requested',
      reasonCode: totalCop > HIGH_VALUE_THRESHOLD_COP ? 'supera_500000_cop' : 'manual',
      note: msg,
    });

    playSoftSound('success');
    setFeedbackMsg(
      `Solicitud de confirmación enviada al cliente para ${ord.order_code} (motivo interno: > $500.000 COP).`
    );
  };

  const handleCreateShipmentForOrder = async (ord, shippingType = 'Envío Col') => {
    const existing = shipmentsByOrder[ord.id] || [];
    const nextIndex = existing.length + 1;
    const nowIso = new Date().toISOString();
    const code = `${ord.order_code || 'PED'}-P${nextIndex}`;
    const subtotal = getOrderTotalCop(ord);
    const shipCalc = calculateMarketShippingCOP(
      subtotal,
      shippingType,
      ord?.shipping_tier || 'Estándar',
      ord
    );

    const { data, error } = await supabase
      .from('order_shipments')
      .insert([
        {
          order_id: ord.id,
          shipment_code: code,
          shipping_type: shippingType || ord.shipping_type || 'Envío Col',
          seller_name: ord.seller_name || 'Market Colombia Oficial',
          items_summary: [
            {
              product_id: ord.product_id || null,
              product_name: ord.product_name,
              variant: ord.selected_variant || 'Único',
              quantity: Number(ord.quantity) || 1,
            },
          ],
          subtotal_cop: subtotal,
          status: 'Procesando',
          processing_started_at: nowIso,
        },
      ])
      .select()
      .single();

    if (error) {
      setFeedbackMsg('No se pudo crear el paquete: ' + error.message);
      return;
    }

    setShipmentsByOrder((prev) => ({
      ...prev,
      [ord.id]: [...(prev[ord.id] || []), data],
    }));

    await logShipmentEvent({
      orderId: ord.id,
      shipmentId: data.id,
      eventType: 'shipment_created',
      note: `Paquete ${code} (${shippingType}) · ${shipCalc.label}.`,
    });

    playSoftSound('success');
    setFeedbackMsg(`Paquete ${code} creado para el pedido ${ord.order_code}.`);
  };

  const handleUpdateShipmentStatus = async (ord, shipment, nextStatus) => {
    const isLockedForSecondary = Boolean(shipment.shipped_at) && !isLeadAdmin;
    if (isLockedForSecondary) {
      setFeedbackMsg(
        'Este paquete ya fue marcado como Enviado; solo la Cuenta Líder puede editarlo.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const updatePayload = {
      status: nextStatus,
      updated_at: nowIso,
    };

    if (nextStatus === 'Enviado' && !shipment.shipped_at) {
      updatePayload.shipped_at = nowIso;
    }

    if (!shipment.processing_started_at && nextStatus === 'Procesando') {
      updatePayload.processing_started_at = nowIso;
    }

    let stockDeductedNow = false;
    if (nextStatus === 'Enviado' && !shipment.stock_deducted_at) {
      updatePayload.stock_deducted_at = nowIso;
      const items = Array.isArray(shipment.items_summary) ? shipment.items_summary : [];
      for (const item of items) {
        const qty = Number(item?.quantity) || 1;
        const prod = products.find(
          (p) =>
            (item?.product_id && p.id === item.product_id) ||
            (item?.product_name && p.title === item.product_name)
        );
        if (prod) {
          const nextStock = Math.max(0, (Number(prod.stock_quantity) || 0) - qty);
          await supabase
            .from('products')
            .update({ stock_quantity: nextStock })
            .eq('id', prod.id);
        }
      }
      stockDeductedNow = true;
    }

    const { error } = await supabase
      .from('order_shipments')
      .update(updatePayload)
      .eq('id', shipment.id);

    if (error) {
      setFeedbackMsg('No se pudo actualizar el paquete: ' + error.message);
      return;
    }

    setShipmentsByOrder((prev) => ({
      ...prev,
      [ord.id]: (prev[ord.id] || []).map((s) =>
        s.id === shipment.id ? { ...s, ...updatePayload } : s
      ),
    }));

    await logShipmentEvent({
      orderId: ord.id,
      shipmentId: shipment.id,
      eventType: stockDeductedNow ? 'shipped_stock_deducted_once' : 'shipment_status_changed',
      note: `Estado: ${nextStatus}${stockDeductedNow ? ' (stock descontado una sola vez)' : ''}`,
    });

    playSoftSound('success');
    setFeedbackMsg(`Paquete ${shipment.shipment_code} actualizado a "${nextStatus}".`);
    if (stockDeductedNow) safeRefresh();
  };

  const handleRegisterDeliveryAttempt = async (ord, shipment) => {
    const isLockedForSecondary = Boolean(shipment.shipped_at) && !isLeadAdmin;
    if (isLockedForSecondary) {
      setFeedbackMsg(
        'Este paquete ya está enviado y bloqueado para admins secundarios; solo la Cuenta Líder puede registrar cambios sensibles.'
      );
      return;
    }

    const currentAttempts = Number(shipment.delivery_attempts_count) || 0;
    if (currentAttempts >= 3 || shipment.auto_returned_at) {
      setFeedbackMsg('Este paquete ya completó los 3 intentos y fue retornado.');
      return;
    }

    const nextAttempt = currentAttempts + 1;
    const reason = attemptReasonDrafts[shipment.id] || DELIVERY_FAIL_REASONS[0];
    const nowIso = new Date().toISOString();

    const updatePayload = {
      delivery_attempts_count: nextAttempt,
      last_attempt_reason: reason,
      updated_at: nowIso,
      status:
        nextAttempt === 1
          ? 'Primer intento fallido'
          : nextAttempt === 2
          ? 'Segundo intento fallido'
          : 'Retornado / Cancelado',
    };

    let restoredStock = false;
    if (nextAttempt === 2 && !shipment.second_fail_notified_at) {
      updatePayload.second_fail_notified_at = nowIso;
    }

    if (nextAttempt >= 3 && !shipment.stock_restored_at) {
      updatePayload.auto_returned_at = nowIso;
      updatePayload.stock_restored_at = nowIso;
      const items = Array.isArray(shipment.items_summary) ? shipment.items_summary : [];
      for (const item of items) {
        const qty = Number(item?.quantity) || 1;
        const prod = products.find(
          (p) =>
            (item?.product_id && p.id === item.product_id) ||
            (item?.product_name && p.title === item.product_name)
        );
        if (prod) {
          const nextStock = (Number(prod.stock_quantity) || 0) + qty;
          await supabase
            .from('products')
            .update({ stock_quantity: nextStock })
            .eq('id', prod.id);
        }
      }
      restoredStock = true;
    }

    const { error } = await supabase
      .from('order_shipments')
      .update(updatePayload)
      .eq('id', shipment.id);

    if (error) {
      setFeedbackMsg('Error al registrar intento: ' + error.message);
      return;
    }

    setShipmentsByOrder((prev) => ({
      ...prev,
      [ord.id]: (prev[ord.id] || []).map((s) =>
        s.id === shipment.id ? { ...s, ...updatePayload } : s
      ),
    }));

    await logShipmentEvent({
      orderId: ord.id,
      shipmentId: shipment.id,
      eventType:
        nextAttempt === 2
          ? 'second_fail_auto_notice'
          : nextAttempt >= 3
          ? 'third_fail_auto_return_restored_stock'
          : 'delivery_attempt_failed',
      attemptNumber: nextAttempt,
      reasonCode: reason,
      note: `Intento ${nextAttempt} fallido (${reason}). Sin descuento extra de stock.${
        restoredStock ? ' Stock reintegrado.' : ''
      }`,
    });

    playSoftSound(nextAttempt >= 3 ? 'tap' : 'success');
    setFeedbackMsg(
      nextAttempt === 2
        ? `2.º intento fallido en ${shipment.shipment_code}: aviso automático activado para coordinar el último intento.`
        : nextAttempt >= 3
        ? `3.er intento fallido en ${shipment.shipment_code}: paquete retornado/cancelado y stock reintegrado.`
        : `1.er intento fallido registrado en ${shipment.shipment_code} (${reason}).`
    );
    if (restoredStock) safeRefresh();
  };

  const handleGenerateSupportLink = async () => {
    if (!activeBuyerFilter || !session?.access_token) return;
    setGeneratingSupportLink(true);
    setFeedbackMsg('');
    setLastSupportLink('');

    try {
      const res = await fetch('/api/support-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          targetEmail: activeBuyerFilter,
          targetUserId: activeBuyerProfile?.id || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.actionLink) {
        setFeedbackMsg(data?.error || 'No se pudo generar el enlace temporal.');
        return;
      }

      setLastSupportLink(data.actionLink);
      playSoftSound('success');
      setFeedbackMsg(
        `Enlace temporal generado para ${activeBuyerFilter} (registrado en auditoría).`
      );
      window.open(data.actionLink, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setFeedbackMsg(
        'Error al contactar /api/support-link: ' + (err?.message || 'red')
      );
    } finally {
      setGeneratingSupportLink(false);
    }
  };

  const handleToggleUserBlock = async (shouldBlock) => {
    if (!activeBuyerFilter) return;
    if (activeBuyerFilter === LEAD_ADMIN_EMAIL) {
      setFeedbackMsg('La cuenta líder principal de Market Colombia no puede bloquearse.');
      return;
    }

    const cleanReason = blockReasonInput.trim();
    if (shouldBlock && !cleanReason) {
      setFeedbackMsg('Escribe el motivo de la infracción antes de bloquear al usuario.');
      return;
    }

    setSavingUserBlock(true);
    const nowIso = new Date().toISOString();
    const nextBlockPayload = shouldBlock
      ? {
          is_blocked: true,
          blocked_reason: cleanReason,
          blocked_at: nowIso,
        }
      : {
          is_blocked: false,
          blocked_reason: null,
          blocked_at: null,
        };

    let dbUpdated = false;
    let dbErrorMsg = '';

    try {
      if (activeBuyerProfile?.id) {
        const { error } = await supabase
          .from('profiles')
          .update(nextBlockPayload)
          .eq('id', activeBuyerProfile.id);
        if (!error) dbUpdated = true;
        else dbErrorMsg = error.message;
      } else {
        const { error } = await supabase
          .from('profiles')
          .upsert([{ email: activeBuyerFilter, ...nextBlockPayload }], {
            onConflict: 'email',
          });
        if (!error) dbUpdated = true;
        else dbErrorMsg = error.message;
      }
    } catch (err) {
      dbErrorMsg = err?.message || 'Error de conexión';
    }

    setBuyerProfiles((prev) => {
      const exists = prev.some(
        (pr) => normalizeEmail(pr.email) === activeBuyerFilter
      );
      if (exists) {
        return prev.map((pr) =>
          normalizeEmail(pr.email) === activeBuyerFilter
            ? { ...pr, ...nextBlockPayload }
            : pr
        );
      }
      return [
        ...prev,
        {
          id: `local-${activeBuyerFilter}`,
          email: activeBuyerFilter,
          ...nextBlockPayload,
        },
      ];
    });

    setBlockedUsersFallback((prev) => {
      const nextMap = { ...prev };
      if (shouldBlock) {
        nextMap[activeBuyerFilter] = {
          ...nextBlockPayload,
          email: activeBuyerFilter,
        };
      } else {
        delete nextMap[activeBuyerFilter];
      }
      saveBlockedUsersLocal(nextMap);
      return nextMap;
    });

    if (!shouldBlock) setBlockReasonInput('');
    setSavingUserBlock(false);
    playSoftSound(shouldBlock ? 'tap' : 'success');

    setFeedbackMsg(
      dbUpdated
        ? shouldBlock
          ? `Usuario ${activeBuyerFilter} bloqueado.`
          : `Bloqueo retirado para ${activeBuyerFilter}.`
        : `Estado actualizado en este navegador${
            dbErrorMsg ? ` (${dbErrorMsg})` : ''
          }.`
    );
  };

  const handleToggleSoundPreference = (checked) => {
    setSoundEnabled(checked);
    setSoundEffectsActive(checked);
    if (checked) playSoftSound('success');
    setFeedbackMsg(
      checked
        ? 'Sonidos interactivos suaves activados.'
        : 'Sonidos interactivos suaves silenciados.'
    );
  };

  const handleUpdateMailboxStatus = async (itemId, nextStatus) => {
    const replyText = (mailboxReplyDrafts[itemId] || '').trim();
    const nextList = mailboxItems.map((m) =>
      m.id === itemId
        ? {
            ...m,
            status: nextStatus,
            admin_reply: replyText || m.admin_reply || null,
          }
        : m
    );
    setMailboxItems(nextList);
    saveMailboxLocal(nextList);
    try {
      await supabase
        .from('store_feedback')
        .update({ status: nextStatus, admin_reply: replyText || null })
        .eq('id', itemId);
    } catch {
      // Ignorar
    }
    playSoftSound('tap');
    setFeedbackMsg(`Aviso marcado como "${nextStatus}".`);
  };

  const handleDeleteMailboxItem = async (itemId) => {
    const nextList = mailboxItems.filter((m) => m.id !== itemId);
    setMailboxItems(nextList);
    saveMailboxLocal(nextList);
    try {
      await supabase.from('store_feedback').delete().eq('id', itemId);
    } catch {
      // Ignorar
    }
    playSoftSound('tap');
    setFeedbackMsg('Aviso eliminado del buzón.');
  };

  const handleSaveGuideToLibrary = async (e) => {
    e.preventDefault();
    const cleanTitle = (guideDraftTitle || '').trim();
    const cleanContent = (guideDraftContent || '').trim();
    if (!cleanTitle && !cleanContent) {
      setFeedbackMsg('Escribe el nombre de la guía y su información antes de guardarla.');
      return;
    }

    const finalTitle = cleanTitle || 'Guía sin título';
    let nextLibrary;

    if (guideDraftId) {
      nextLibrary = guidesLibrary.map((g) =>
        g.id === guideDraftId ? { ...g, title: finalTitle, content: cleanContent } : g
      );
      setProductForm((prev) => ({
        ...prev,
        selectedGuides: (prev.selectedGuides || []).map((sg) =>
          sg.id === guideDraftId || sg.title === finalTitle
            ? { ...sg, title: finalTitle, content: cleanContent }
            : sg
        ),
      }));
      setFeedbackMsg(`Guía "${finalTitle}" actualizada.`);
    } else {
      const newGuide = {
        id: `guide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: finalTitle,
        content: cleanContent,
      };
      nextLibrary = [...guidesLibrary, newGuide];
      setProductForm((prev) => ({
        ...prev,
        selectedGuides: [...(prev.selectedGuides || []), newGuide],
      }));
      setFeedbackMsg(`Guía "${finalTitle}" creada y seleccionada para este producto.`);
    }

    await persistGuidesLibrary(nextLibrary);
    playSoftSound('success');
    setGuideDraftId(null);
    setGuideDraftTitle('');
    setGuideDraftContent('');
  };

  const handleEditGuideInLibrary = (guide) => {
    setGuideDraftId(guide.id);
    setGuideDraftTitle(guide.title);
    setGuideDraftContent(guide.content || '');
    playSoftSound('edit');
  };

  const handleDeleteGuideFromLibrary = async (guideId) => {
    const target = guidesLibrary.find((g) => g.id === guideId);
    const nextLibrary = guidesLibrary.filter((g) => g.id !== guideId);
    await persistGuidesLibrary(nextLibrary);
    if (guideDraftId === guideId) {
      setGuideDraftId(null);
      setGuideDraftTitle('');
      setGuideDraftContent('');
    }
    setProductForm((prev) => ({
      ...prev,
      selectedGuides: (prev.selectedGuides || []).filter(
        (sg) => sg.id !== guideId && (!target || sg.title !== target.title)
      ),
    }));
    setFeedbackMsg('Guía eliminada de la biblioteca.');
    playSoftSound('tap');
  };

  const handleToggleGuideOnProduct = (guide) => {
    playSoftSound('tap');
    setProductForm((prev) => {
      const current = prev.selectedGuides || [];
      const exists = current.some(
        (sg) =>
          sg.id === guide.id ||
          (sg.title || '').trim().toLowerCase() === (guide.title || '').trim().toLowerCase()
      );
      if (exists) {
        return {
          ...prev,
          selectedGuides: current.filter(
            (sg) =>
              sg.id !== guide.id &&
              (sg.title || '').trim().toLowerCase() !== (guide.title || '').trim().toLowerCase()
          ),
        };
      }
      return {
        ...prev,
        selectedGuides: [
          ...current,
          { id: guide.id, title: guide.title, content: guide.content },
        ],
      };
    });
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setSecondFactorPassed(false);
    const cleanEmail = normalizeEmail(loginEmail);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: loginPassword,
    });

    if (error) {
      setLoginError('Credenciales incorrectas: ' + error.message);
      return;
    }

    const signedEmail = normalizeEmail(data?.user?.email);
    const { data: rows, error: listErr } = await supabase
      .from('admin_access_list')
      .select('email');

    const dbList = !listErr
      ? sanitizeAdminList((rows || []).map((r) => r.email))
      : loadExtraAdminsFromLocal();

    setExtraAdmins(dbList);
    saveLocalAdmins(dbList);

    const allowedNow = signedEmail === LEAD_ADMIN_EMAIL || dbList.includes(signedEmail);

    if (!allowedNow) {
      await supabase.auth.signOut();
      setLoginError(
        listErr
          ? `Acceso denegado o tabla admin_access_list no creada: ${listErr.message}`
          : 'Acceso denegado: este correo no está autorizado como administrador en Market Colombia.'
      );
    }
  };

  const handleVerifySecondFactor = (e) => {
    e.preventDefault();
    setPinError('');
    if (pinInput.trim() === adminPin) {
      setSecondFactorPassed(true);
      setPinInput('');
      playSoftSound('success');
    } else {
      setPinError('Código o PIN incorrecto.');
    }
  };

  const handleAdminLogout = async () => {
    setSecondFactorPassed(false);
    setPinInput('');
    setPinError('');
    await supabase.auth.signOut();
  };

  const handleAddExtraAdmin = async (e) => {
    e.preventDefault();
    if (!isLeadAdmin) {
      setFeedbackMsg('Solo la cuenta líder principal puede agregar o quitar administradores.');
      return;
    }
    const candidate = normalizeEmail(newAdminEmail);
    if (!candidate || !candidate.includes('@')) {
      setFeedbackMsg('Ingresa un correo válido para agregar como administrador.');
      return;
    }
    if (candidate === LEAD_ADMIN_EMAIL) {
      setFeedbackMsg('Ese correo ya es la cuenta líder principal de Market Colombia.');
      setNewAdminEmail('');
      return;
    }

    const { error } = await supabase
      .from('admin_access_list')
      .insert([{ email: candidate, added_by: LEAD_ADMIN_EMAIL }]);

    if (error) {
      setFeedbackMsg('No se pudo guardar en Supabase: ' + error.message);
      return;
    }

    setNewAdminEmail('');
    await fetchAuthorizedAdmins();
    playSoftSound('success');
    setFeedbackMsg(`Correo ${candidate} guardado y habilitado en todos los dispositivos.`);
  };

  const handleRemoveExtraAdmin = async (emailToRemove) => {
    if (!isLeadAdmin) {
      setFeedbackMsg('Solo la cuenta líder principal puede quitar administradores.');
      return;
    }

    const { error } = await supabase
      .from('admin_access_list')
      .delete()
      .eq('email', normalizeEmail(emailToRemove));

    if (error) {
      setFeedbackMsg('No se pudo eliminar en Supabase: ' + error.message);
      return;
    }

    await fetchAuthorizedAdmins();
    playSoftSound('tap');
    setFeedbackMsg(`Correo ${emailToRemove} eliminado de administradores autorizados.`);
  };

  const handleUpdatePinAnd2FA = (e) => {
    e.preventDefault();
    if (!isLeadAdmin) {
      setFeedbackMsg('Solo la cuenta líder principal puede cambiar el PIN o la doble barrera.');
      return;
    }
    const cleaned = newPinInput.trim();
    if (twoFactorEnabled && !/^\d{4,6}$/.test(cleaned)) {
      setFeedbackMsg('El PIN debe tener entre 4 y 6 dígitos numéricos.');
      return;
    }
    if (/^\d{4,6}$/.test(cleaned)) setAdminPin(cleaned);
    playSoftSound('success');
    setFeedbackMsg(
      twoFactorEnabled
        ? 'Doble barrera activada y PIN actualizado correctamente.'
        : 'Doble barrera desactivada para el acceso al panel.'
    );
  };

  const uploadImageFileList = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    setUploadingImages(true);
    const uploadedUrls = [];

    for (const file of files) {
      const ext = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage
        .from('market-images')
        .upload(fileName, file);

      if (!error) {
        const { data: publicUrlData } = supabase.storage
          .from('market-images')
          .getPublicUrl(fileName);
        if (publicUrlData?.publicUrl) uploadedUrls.push(publicUrlData.publicUrl);
      }
    }

    setProductForm((prev) => ({
      ...prev,
      images: [...prev.images, ...uploadedUrls],
    }));
    setUploadingImages(false);
    if (uploadedUrls.length > 0) playSoftSound('success');
  };

  const handleImageUpload = async (e) => {
    await uploadImageFileList(e.target.files);
    e.target.value = '';
  };

  const handleDropImages = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImages(false);
    if (e.dataTransfer?.files?.length) await uploadImageFileList(e.dataTransfer.files);
  };

  const handleMoveProductImage = (idx, direction) => {
    playSoftSound('tap');
    setProductForm((prev) => {
      const next = [...prev.images];
      const target = idx + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, images: next };
    });
  };

  const handleAddCustomSpecRow = () => {
    playSoftSound('tap');
    setProductForm((prev) => ({
      ...prev,
      customSpecs: [...prev.customSpecs, { label: '', value: '' }],
    }));
  };

  const handleUpdateCustomSpecRow = (index, field, val) => {
    setProductForm((prev) => ({
      ...prev,
      customSpecs: prev.customSpecs.map((row, i) =>
        i === index ? { ...row, [field]: val } : row
      ),
    }));
  };

  const handleRemoveCustomSpecRow = (index) => {
    playSoftSound('tap');
    setProductForm((prev) => ({
      ...prev,
      customSpecs: prev.customSpecs.filter((_, i) => i !== index),
    }));
  };

  const handleSetModelImage = (variantLabel, imageUrl) => {
    playSoftSound('tap');
    setProductForm((prev) => {
      const next = { ...(prev.modelImages || {}) };
      if (imageUrl) next[variantLabel] = imageUrl;
      else delete next[variantLabel];
      return { ...prev, modelImages: next };
    });
  };

  const getDefaultSeller = () =>
    sellersList.find((s) => s.name === 'Market Colombia Oficial') || sellersList[0] || null;

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setFeedbackMsg('');

    const finalImages =
      productForm.imageMode === 'url'
        ? parseUrlLines(productForm.imageUrlsText)
        : productForm.images;

    if (finalImages.length === 0) {
      setFeedbackMsg(
        'Debes agregar al menos una imagen (subiendo archivo o pegando una URL directa de imagen).'
      );
      return;
    }

    setSavingProduct(true);

    const variantsArray = parseVariantLabels(productForm.variantsText);
    const submodelsArray = parseVariantLabels(productForm.submodelsText);
    const cleanedModelImages = {};
    variantsArray.forEach((vLabel) => {
      const img = (productForm.modelImages?.[vLabel] || '').trim();
      if (img) cleanedModelImages[vLabel] = img;
    });

    const enabledGuidesArray = (productForm.selectedGuides || [])
      .map((g) => ({
        id: g.id,
        title: String(g.title || '').trim(),
        content: String(g.content || '').trim(),
      }))
      .filter((g) => g.title || g.content);

    const cleanedCustomSpecs = sanitizeCustomSpecs(productForm.customSpecs);
    const cleanVideoUrl = (productForm.video_url || '').trim();
    const fallbackSeller = getDefaultSeller();
    const chosenSeller =
      sellersList.find((s) => s.id === productForm.seller_id) ||
      sellersList.find(
        (s) =>
          (s.name || '').trim().toLowerCase() ===
          (productForm.seller_name || '').trim().toLowerCase()
      ) ||
      fallbackSeller;

    const uniqueSlug =
      slugify(productForm.title || 'producto-market-colombia') +
      '-' +
      Math.floor(1000 + Math.random() * 9000);

    const cleanBadgeText = (productForm.custom_badge_text || '').trim();
    const freeScope = productForm.free_shipping_scope || 'none';

    const payload = {
      title: (productForm.title || '').trim() || 'Producto Market Colombia',
      price: Number(productForm.price) || 0,
      compare_at_price:
        Number(productForm.compare_at_price) > 0
          ? Number(productForm.compare_at_price)
          : null,
      category_id: productForm.category_id || null,
      status: productForm.status,
      is_available: Boolean(productForm.is_available),
      stock_quantity: Number(productForm.stock_quantity) || 0,
      seller_id: chosenSeller?.id || productForm.seller_id || null,
      seller_name:
        chosenSeller?.name ||
        (productForm.seller_name || '').trim() ||
        'Market Colombia Oficial',
      shipping_type: productForm.shipping_type,
      shipping_tier: productForm.shipping_tier || 'Estándar',
      free_shipping_scope: freeScope,
      free_shipping_enabled: freeScope !== 'none',
      rating_override: Number(productForm.rating_override) || 5.0,
      custom_badge_text: cleanBadgeText || null,
      custom_badge_bg: productForm.custom_badge_bg || '#123B5D',
      custom_badge_color: productForm.custom_badge_color || '#FFFFFF',
      custom_badge_glow: productForm.custom_badge_glow || 'soft',
      images: finalImages,
      video_url: cleanVideoUrl || null,
      variants: variantsArray,
      model_images: Object.keys(cleanedModelImages).length > 0 ? cleanedModelImages : null,
      submodels: submodelsArray.length > 0 ? submodelsArray : null,
      enabled_guides: enabledGuidesArray.length > 0 ? enabledGuidesArray : null,
      short_description: (productForm.short_description || '').trim(),
      description: (productForm.description || '').trim(),
      brand: (productForm.brand || '').trim(),
      specifications: (productForm.specifications || '').trim(),
      dimensions: (productForm.dimensions || '').trim(),
      custom_specs: cleanedCustomSpecs,
      monthly_sales_label: (productForm.monthly_sales_label || '').trim() || 'Ventas este mes',
      monthly_sales_count: Number(productForm.monthly_sales_count) || 0,
      show_public_stats: Boolean(productForm.show_public_stats),
      updated_at: new Date().toISOString(),
    };

    let error;
    if (productForm.id) {
      const res = await supabase.from('products').update(payload).eq('id', productForm.id);
      error = res.error;
    } else {
      const res = await supabase
        .from('products')
        .insert([{ ...payload, slug: uniqueSlug }]);
      error = res.error;
    }

    setSavingProduct(false);
    if (error) {
      setFeedbackMsg('Error al guardar producto: ' + error.message);
      return;
    }

    playSoftSound('success');
    setFeedbackMsg(
      productForm.id ? 'Producto actualizado correctamente.' : 'Producto publicado con éxito.'
    );
    const def = getDefaultSeller();
    setProductForm({
      ...emptyProduct,
      seller_id: def?.id || '',
      seller_name: def?.name || 'Market Colombia Oficial',
    });
    safeRefresh();
  };

  const handleEditProduct = (prod) => {
    const imgs = prod.images || [];
    const hasUploadedInStorage = imgs.some((u) => u.includes('/storage/v1/object/public/'));
    setProductForm({
      id: prod.id,
      title: prod.title || '',
      price: prod.price ?? '',
      compare_at_price: prod.compare_at_price ?? '',
      category_id: prod.category_id || '',
      status: prod.status || 'published',
      is_available: prod.is_available ?? true,
      stock_quantity: prod.stock_quantity ?? 10,
      seller_id: prod.seller_id || '',
      seller_name: prod.seller_name || 'Market Colombia Oficial',
      shipping_type: prod.shipping_type || 'Envío Col',
      shipping_tier: prod.shipping_tier || 'Estándar',
      free_shipping_scope:
        prod.free_shipping_scope || (prod.free_shipping_enabled ? 'both' : 'none'),
      rating_override: prod.rating_override ?? 5.0,
      custom_badge_text: prod.custom_badge_text || '',
      custom_badge_bg: prod.custom_badge_bg || '#123B5D',
      custom_badge_color: prod.custom_badge_color || '#FFFFFF',
      custom_badge_glow: prod.custom_badge_glow || 'soft',
      imageMode: hasUploadedInStorage || imgs.length === 0 ? 'upload' : 'url',
      images: imgs,
      imageUrlsText: imgs.join('\n'),
      video_url: prod.video_url || '',
      variantsText: (prod.variants || []).join(', '),
      modelImages: normalizeModelImagesMap(prod.model_images),
      submodelsText: extractSubmodelsText(prod),
      selectedGuides: extractProductGuides(prod),
      short_description: prod.short_description || '',
      description: prod.description || '',
      brand: prod.brand || '',
      specifications: prod.specifications || '',
      dimensions: prod.dimensions || '',
      customSpecs: sanitizeCustomSpecs(prod.custom_specs),
      monthly_sales_label: prod.monthly_sales_label || 'Ventas este mes',
      monthly_sales_count: prod.monthly_sales_count ?? 0,
      show_public_stats: prod.show_public_stats ?? true,
    });
    playSoftSound('edit');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateAsOtherSeller = (prod) => {
    const imgs = prod.images || [];
    const hasUploadedInStorage = imgs.some((u) => u.includes('/storage/v1/object/public/'));
    const def = getDefaultSeller();
    setProductForm({
      id: null,
      title: prod.title || '',
      price: prod.price ?? '',
      compare_at_price: prod.compare_at_price ?? '',
      category_id: prod.category_id || '',
      status: 'published',
      is_available: prod.is_available ?? true,
      stock_quantity: prod.stock_quantity ?? 10,
      seller_id: def?.id || '',
      seller_name: def?.name || 'Market Colombia Oficial',
      shipping_type: prod.shipping_type || 'Envío Col',
      shipping_tier: prod.shipping_tier || 'Estándar',
      free_shipping_scope:
        prod.free_shipping_scope || (prod.free_shipping_enabled ? 'both' : 'none'),
      rating_override: prod.rating_override ?? 5.0,
      custom_badge_text: prod.custom_badge_text || '',
      custom_badge_bg: prod.custom_badge_bg || '#123B5D',
      custom_badge_color: prod.custom_badge_color || '#FFFFFF',
      custom_badge_glow: prod.custom_badge_glow || 'soft',
      imageMode: hasUploadedInStorage || imgs.length === 0 ? 'upload' : 'url',
      images: imgs,
      imageUrlsText: imgs.join('\n'),
      video_url: prod.video_url || '',
      variantsText: (prod.variants || []).join(', '),
      modelImages: normalizeModelImagesMap(prod.model_images),
      submodelsText: extractSubmodelsText(prod),
      selectedGuides: extractProductGuides(prod),
      short_description: prod.short_description || '',
      description: prod.description || '',
      brand: prod.brand || '',
      specifications: prod.specifications || '',
      dimensions: prod.dimensions || '',
      customSpecs: sanitizeCustomSpecs(prod.custom_specs),
      monthly_sales_label: prod.monthly_sales_label || 'Ventas este mes',
      monthly_sales_count: prod.monthly_sales_count ?? 0,
      show_public_stats: prod.show_public_stats ?? true,
    });
    setFeedbackMsg(
      'Producto duplicado en el formulario: selecciona el vendedor y el precio, y guarda.'
    );
    playSoftSound('edit');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('¿Eliminar este producto permanentemente?')) return;
    await supabase.from('products').delete().eq('id', id);
    playSoftSound('tap');
    safeRefresh();
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    await supabase.from('categories').insert([
      { name: newCategoryName.trim(), slug: slugify(newCategoryName.trim()) },
    ]);
    setNewCategoryName('');
    playSoftSound('success');
    safeRefresh();
  };

  const handleDeleteCategory = async (id) => {
    await supabase.from('categories').delete().eq('id', id);
    playSoftSound('tap');
    safeRefresh();
  };

  const resetReviewForm = () => {
    setEditingReviewId(null);
    setReviewAuthor('');
    setReviewRating(5);
    setReviewComment('');
    setReviewDate(new Date().toISOString().split('T')[0]);
    setReviewAttachments([]);
    setReviewExtraLink('');
    setReviewBadge('Compra verificada');
  };

  const handleStartEditReview = (rev) => {
    setEditingReviewId(rev.id);
    if (rev.product_id && rev.product_id !== reviewProductId) setReviewProductId(rev.product_id);
    setReviewAuthor(rev.author_name || '');
    setReviewRating(Number(rev.rating) || 5);
    setReviewBadge(rev.badge_label || 'Compra verificada');
    setReviewComment(rev.comment || '');
    setReviewDate(
      rev.review_date
        ? String(rev.review_date).slice(0, 10)
        : new Date().toISOString().split('T')[0]
    );
    setReviewAttachments(parseReviewAttachments(rev));
    setReviewExtraLink('');
    setFeedbackMsg(`Editando reseña de ${rev.author_name || 'comprador'}.`);
    playSoftSound('edit');
  };

  const handleAdminReviewUpload = async (e, onlyPhotos = false) => {
    const files = Array.from(e.target.files || []).filter((f) =>
      onlyPhotos ? f.type.startsWith('image/') : true
    );
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingReviewFiles(true);
    const uploaded = [];
    for (const file of files) {
      const ext = file.name.split('.').pop();
      const path = `reviews/admin-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage.from('market-images').upload(path, file);
      if (!error) {
        const { data: pub } = supabase.storage.from('market-images').getPublicUrl(path);
        if (pub?.publicUrl) {
          uploaded.push({
            type: file.type.startsWith('image/') ? 'image' : 'file',
            name: file.name,
            url: pub.publicUrl,
          });
        }
      }
    }
    setReviewAttachments((prev) => [...prev, ...uploaded]);
    setUploadingReviewFiles(false);
    if (uploaded.length > 0) playSoftSound('success');
  };

  const handleAddAdminReviewLink = () => {
    const cleanUrl = (reviewExtraLink || '').trim();
    if (!cleanUrl) return;
    setReviewAttachments((prev) => [
      ...prev,
      { type: 'link', name: cleanUrl, url: cleanUrl },
    ]);
    setReviewExtraLink('');
    playSoftSound('tap');
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!reviewProductId || !reviewAuthor.trim() || !reviewComment.trim()) return;

    setSavingReview(true);
    setFeedbackMsg('');

    const baseRow = {
      product_id: reviewProductId,
      author_name: reviewAuthor.trim(),
      rating: Number(reviewRating),
      comment: reviewComment.trim(),
      review_date: reviewDate,
    };

    const extendedRow = {
      ...baseRow,
      badge_label: reviewBadge,
      attachments: reviewAttachments,
    };

    let saveError = null;
    if (editingReviewId) {
      const { error } = await supabase
        .from('product_reviews')
        .update(extendedRow)
        .eq('id', editingReviewId);

      if (error) {
        const fallbackRes = await supabase
          .from('product_reviews')
          .update(baseRow)
          .eq('id', editingReviewId);
        saveError = fallbackRes.error;
      }
    } else {
      const { error } = await supabase.from('product_reviews').insert([extendedRow]);
      if (error) {
        const fallbackRes = await supabase.from('product_reviews').insert([baseRow]);
        saveError = fallbackRes.error;
      }
    }

    setSavingReview(false);
    if (saveError) {
      setFeedbackMsg('No se pudo guardar la reseña: ' + saveError.message);
      return;
    }

    const wasEditing = Boolean(editingReviewId);
    resetReviewForm();
    playSoftSound('success');
    setFeedbackMsg(
      wasEditing ? 'Reseña actualizada correctamente.' : 'Reseña publicada con éxito.'
    );
    await loadReviewsForProduct(reviewProductId);
  };

  const handleDeleteReview = async (id) => {
    await supabase.from('product_reviews').delete().eq('id', id);
    if (editingReviewId === id) resetReviewForm();
    setProductReviewsList((prev) => prev.filter((r) => r.id !== id));
    setReviewsCountByProduct((prev) => ({
      ...prev,
      [reviewProductId]: Math.max(0, (prev[reviewProductId] || 1) - 1),
    }));
    playSoftSound('tap');
    setFeedbackMsg('Reseña eliminada.');
  };

  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    const updatePayload = {
      status: newStatus,
      last_status_seen_by_buyer: false,
    };
    if (newStatus === 'Procesando') {
      updatePayload.processing_started_at = new Date().toISOString();
    }
    await supabase.from('orders').update(updatePayload).eq('id', orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, ...updatePayload } : o))
    );
    playSoftSound('success');
    setFeedbackMsg(`Estado del pedido actualizado a "${newStatus}" y notificado al comprador.`);
  };

  const handleSaveReturnDecision = async (orderId) => {
    const draft = returnDrafts[orderId];
    if (!draft) return;
    const nowIso = new Date().toISOString();

    const { error } = await supabase
      .from('orders')
      .update({
        return_status: draft.return_status,
        return_admin_note: draft.return_admin_note.trim() || null,
        return_updated_at: nowIso,
        last_status_seen_by_buyer: false,
      })
      .eq('id', orderId);

    if (!error) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                return_status: draft.return_status,
                return_admin_note: draft.return_admin_note.trim() || null,
                return_updated_at: nowIso,
                last_status_seen_by_buyer: false,
              }
            : o
        )
      );
      playSoftSound('success');
      setFeedbackMsg('Respuesta de devolución / reembolso guardada y enviada al comprador.');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    await supabase
      .from('store_settings')
      .update({ ...settingsForm, updated_at: new Date().toISOString() })
      .eq('id', 1);
    playSoftSound('success');
    setFeedbackMsg('Configuración general actualizada.');
    safeRefresh();
  };

  if (authLoading) {
    return <div className="p-12 text-center text-slate-600">Verificando acceso...</div>;
  }

  if (!session || !isAuthorizedAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-slate-950 text-white rounded-3xl border border-slate-700/80 shadow-2xl p-8">
          <h1 className="text-2xl font-extrabold text-[#F2C14E]">
            Panel Privado · Market Colombia
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Acceso exclusivo para la cuenta líder y administradores autorizados.
          </p>

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Correo administrador
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#F2C14E]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">Contraseña</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#F2C14E]"
              />
            </div>

            {loginError && (
              <p className="text-xs font-semibold text-rose-200 bg-rose-950/80 border border-rose-500/40 p-2.5 rounded-xl">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-300 text-slate-950 font-extrabold text-sm"
            >
              Entrar al panel
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (twoFactorEnabled && !secondFactorPassed) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="relative overflow-hidden bg-slate-950 text-white rounded-3xl border border-slate-700/80 shadow-2xl p-8 space-y-4">
          <MarketBox3D />

          <div className="flex items-center justify-center gap-2 text-[#F2C14E]">
            <ShieldCheck className="w-5 h-5" />
            <h1 className="text-xl font-extrabold">Verificación en dos pasos</h1>
          </div>
          <p className="text-xs text-slate-300 text-center">
            Sesión iniciada como <strong>{session.user?.email}</strong>. Ingresa tu PIN de
            seguridad para abrir el panel.
          </p>

          <form onSubmit={handleVerifySecondFactor} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                PIN de acceso (4 a 6 dígitos)
              </label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Ingresa tu PIN"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white text-center tracking-widest focus:outline-none focus:border-[#F2C14E]"
                autoFocus
              />
            </div>

            {pinError && (
              <p className="text-xs font-semibold text-rose-200 bg-rose-950/80 border border-rose-500/40 p-2.5 rounded-xl text-center">
                {pinError}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-300 text-slate-950 font-extrabold text-sm"
              >
                Verificar y entrar
              </button>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
              >
                Salir
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const buyerFilteredOrders = uniqueOrders.filter(
    (o) => normalizeEmail(o.buyer_email) === activeBuyerFilter
  );
  const buyerFilteredAddresses = buyerAddresses.filter(
    (a) => normalizeEmail(a.buyer_email) === activeBuyerFilter
  );
  const buyerFilteredPayments = buyerPayments.filter(
    (p) => normalizeEmail(p.buyer_email) === activeBuyerFilter
  );
  const buyerFilteredFavorites = buyerFavorites
    .filter((f) => normalizeEmail(f.buyer_email) === activeBuyerFilter)
    .map((f) => ({
      ...f,
      product: products.find((prod) => prod.id === f.product_id),
    }));

  const returnOrders = uniqueOrders.filter((o) => Boolean(o.return_status));
  const filteredReturnOrders = returnOrders.filter((o) => {
    const st = String(o.return_status || '').toLowerCase();
    if (returnFilter === 'refund') return st.includes('reembolso');
    if (returnFilter === 'return') return !st.includes('reembolso');
    if (returnFilter === 'evidence') {
      return parseOrderEvidences(o, extraReturnRequestsByOrder).length > 0;
    }
    return true;
  });

  const openMailboxCount = mailboxItems.filter((m) => m.status !== 'Resuelto').length;
  const filteredMailboxItems = mailboxItems.filter((m) => {
    const q = mailboxSearch.trim().toLowerCase();
    if (!q) return true;
    return [
      m.kind,
      m.subject,
      m.title,
      m.topic,
      m.sender_name,
      m.buyer_name,
      m.sender_email,
      m.buyer_email,
      m.status,
      m.message,
      m.admin_reply,
    ]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(q));
  });

  const previewUrlList = parseUrlLines(productForm.imageUrlsText);
  const activeFormImages =
    productForm.imageMode === 'url' ? previewUrlList : productForm.images;
  const activeVariantLabels = parseVariantLabels(productForm.variantsText);
  const selectedCategoryObj = categories.find((c) => c.id === productForm.category_id);
  const activeReviewProduct = products.find((p) => p.id === reviewProductId);

  const previewDraftProduct = {
    ...productForm,
    images: activeFormImages,
  };

  const formShippingQuote = calculateMarketShippingCOP(
    Number(productForm.price) || 0,
    productForm.shipping_type,
    productForm.shipping_tier,
    productForm
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <style>{`
        @keyframes mcTabReveal3d {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .mc-holo-shell {
          position: relative;
          background: linear-gradient(135deg, #0b1220 0%, #111c30 60%, #142238 100%);
        }
        .mc-holo-grid {
          background-image:
            linear-gradient(rgba(148, 163, 184, 0.05) 1px, transparent 1px),
            linear-gradient(90deg, rgba(148, 163, 184, 0.05) 1px, transparent 1px);
          background-size: 32px 32px;
        }
        .mc-holo-scanline {
          display: none;
        }
        .mc-holo-border {
          border: 1px solid rgba(148, 163, 184, 0.22);
          box-shadow: 0 18px 40px -24px rgba(2, 6, 23, 0.75);
        }
        .mc-holo-panel {
          position: relative;
          overflow: hidden;
          background: rgba(11, 18, 32, 0.96);
          border: 1px solid rgba(148, 163, 184, 0.2);
          box-shadow: 0 14px 32px -22px rgba(2, 6, 23, 0.7);
          color: #f8fafc;
        }
        .mc-holo-3d-card {
          position: relative;
          transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
        }
        .mc-holo-3d-card:hover {
          transform: translateY(-2px);
          border-color: rgba(242, 193, 78, 0.45);
          box-shadow: 0 16px 32px -20px rgba(2, 6, 23, 0.85);
        }
        .mc-tab-reveal {
          animation: mcTabReveal3d 0.22s ease both;
        }
      `}</style>

      {/* Cabecera Oscura de Alto Contraste y Limpia */}
      <div className="relative overflow-hidden mc-holo-shell mc-holo-grid mc-holo-border text-white rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="relative z-10 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#F2C14E] font-extrabold bg-slate-950/90 border border-[#F2C14E]/45 px-3 py-1 rounded-full">
              <Cpu className="w-3.5 h-3.5" />
              Market Colombia Admin{' '}
              {isLeadAdmin ? '· Cuenta Líder' : '· Admin Autorizado'}
            </span>
            <span className="text-[11px] font-semibold text-slate-300 bg-slate-900/90 border border-slate-700 px-2.5 py-0.5 rounded-full">
              Pedidos deduplicados · Eliminación activa
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Panel de Control · Market Colombia
          </h1>
          <p className="text-xs font-medium text-slate-300">
            Sesión: {session.user?.email}
          </p>
        </div>

        <button
          onClick={handleAdminLogout}
          className="relative z-10 inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold text-white transition"
        >
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </div>

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2 mt-6 mb-6">
        {[
          { id: 'orders', label: `Novedades y Pedidos (${uniqueOrders.length})`, icon: Bell },
          { id: 'metrics', label: 'Métricas', icon: BarChart3 },
          {
            id: 'returns',
            label: `Devoluciones / Reembolsos (${returnOrders.length})`,
            icon: RotateCcw,
          },
          {
            id: 'buyers',
            label: `Compradores y Perfiles (${uniqueEmails.length})`,
            icon: Users,
          },
          { id: 'products', label: `Productos (${products.length})`, icon: Package },
          { id: 'sellers', label: `Vendedores (${sellersList.length})`, icon: Store },
          { id: 'reviews', label: 'Reseñas', icon: MessageSquarePlus },
          { id: 'mailbox', label: `Buzón / Avisos (${openMailboxCount})`, icon: Inbox },
          { id: 'categories', label: 'Categorías', icon: FolderTree },
          { id: 'settings', label: 'Tienda y Acceso', icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setFeedbackMsg('');
                playSoftSound('tap');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                active
                  ? 'bg-[#F2C14E] text-slate-950 border border-[#F2C14E]'
                  : 'bg-slate-900 text-slate-200 border border-slate-700/80 hover:border-slate-500 hover:bg-slate-800'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-slate-950' : 'text-[#F2C14E]'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {feedbackMsg && (
        <div className="mc-tab-reveal mb-6 bg-emerald-950/90 border border-emerald-500/40 text-emerald-100 px-4 py-3 rounded-2xl text-sm font-semibold flex items-center gap-2 shadow-lg">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      <div key={activeTab} className="mc-tab-reveal">
        {activeTab === 'metrics' && (
          <MetricsAndCalculatorTab
            orders={uniqueOrders}
            products={products}
            sellers={sellersList}
            reviewsCountByProduct={reviewsCountByProduct}
            onPreviewImage={setLightboxUrl}
          />
        )}

        {activeTab === 'orders' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Radar className="w-3.5 h-3.5 text-sky-400" /> Pedidos reales
                </span>
                <p className="text-2xl font-black text-white mt-1">{uniqueOrders.length}</p>
                <p className="text-[11px] text-slate-400">Sin duplicados en vista</p>
              </div>
              <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F2C14E] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" /> Volumen COP
                </span>
                <p className="text-xl font-black text-[#F2C14E] mt-1">
                  {formatCOP(orderMetrics.totalCop)}
                </p>
                <p className="text-[11px] text-slate-400">Suma de pedidos activos</p>
              </div>
              <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" /> Alto valor
                </span>
                <p className="text-2xl font-black text-white mt-1">
                  {orderMetrics.highValueCount}
                </p>
                <p className="text-[11px] text-slate-400">Superan $500.000 COP</p>
              </div>
              <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Alertas SLA
                </span>
                <p className="text-2xl font-black text-white mt-1">
                  {orderMetrics.slaAlertsCount}
                </p>
                <p className="text-[11px] text-slate-400">
                  {orderMetrics.pendingReturnsCount} devoluciones/reembolsos
                </p>
              </div>
            </div>

            <div className="mc-holo-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-white">
                  Centro de Novedades — Pedidos recibidos
                </h2>
                <p className="text-xs text-slate-300">
                  Filtra por estado, busca por ID/correo y elimina pedidos de prueba con un clic.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Buscar ID, correo o producto..."
                    className="rounded-xl bg-slate-900 border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-400"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-100"
                >
                  <option value="all">Todos los estados</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <button
                  onClick={fetchOrdersAndProfiles}
                  className="text-xs font-bold bg-slate-800 border border-slate-700 text-white px-3 py-1.5 rounded-xl hover:bg-slate-700"
                >
                  Actualizar lista
                </button>
              </div>
            </div>

            {loadingOrders ? (
              <p className="text-sm text-slate-300">Cargando pedidos...</p>
            ) : filteredOrders.length === 0 ? (
              <div className="mc-holo-panel p-10 rounded-3xl text-center text-slate-300">
                No hay pedidos que coincidan con el filtro actual.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((ord) => {
                  const totalCop = getOrderTotalCop(ord);
                  const isHighValue =
                    Boolean(ord.high_value_risk) || totalCop > HIGH_VALUE_THRESHOLD_COP;
                  const orderShipments = shipmentsByOrder[ord.id] || [];
                  const evidences = parseOrderEvidences(ord, extraReturnRequestsByOrder);
                  const orderElapsedHours = getProcessingElapsedHours(
                    ord.processing_started_at || ord.created_at
                  );
                  const isOrderSlaAlert =
                    ord.status === 'Procesando' && orderElapsedHours >= SLA_PROCESSING_HOURS;

                  const matchedProd = products.find(
                    (p) =>
                      (ord?.product_id && p.id === ord.product_id) ||
                      (ord?.product_name &&
                        String(p.title || '').trim().toLowerCase() ===
                          String(ord.product_name || '').trim().toLowerCase())
                  );
                  const shipCalc = calculateMarketShippingCOP(
                    totalCop,
                    ord.shipping_type,
                    ord.shipping_tier || 'Estándar',
                    matchedProd || ord
                  );

                  return (
                    <div
                      key={ord.id}
                      className="mc-holo-panel mc-holo-3d-card rounded-3xl p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="bg-[#F2C14E] text-slate-950 text-xs font-black px-3 py-1 rounded-full">
                            ID: {ord.order_code}
                          </span>
                          <span className="text-xs text-slate-400">
                            {new Date(ord.created_at).toLocaleString('es-CO')}
                          </span>
                          {shipCalc.isFree && (
                            <span className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                              Apartado Gratis · No cobrado al encargado
                            </span>
                          )}
                          {isHighValue && (
                            <span className="inline-flex items-center gap-1 bg-amber-400/15 text-amber-200 border border-amber-300/35 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Interno: &gt; $500.000 COP
                            </span>
                          )}
                          {evidences.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('returns')}
                              className="inline-flex items-center gap-1 bg-sky-500/15 text-sky-200 border border-sky-400/35 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full"
                            >
                              <ImageIcon className="w-3 h-3" /> {evidences.length} imagen(es)
                            </button>
                          )}
                          {isOrderSlaAlert && (
                            <span className="inline-flex items-center gap-1 bg-rose-500/15 text-rose-200 border border-rose-400/35 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                              <Clock className="w-3.5 h-3.5" />
                              SLA ({Math.floor(orderElapsedHours)} h)
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="text-xs font-bold text-slate-300">Estado:</label>
                          <select
                            value={ord.status}
                            onChange={(e) => handleUpdateOrderStatus(ord.id, e.target.value)}
                            className="rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-bold bg-slate-900 text-white"
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={deletingOrderId === ord.id}
                            onClick={() => handleDeleteOrder(ord)}
                            title="Eliminar pedido (ideal para pedidos de prueba)"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-extrabold disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {deletingOrderId === ord.id ? 'Eliminando...' : 'Eliminar pedido'}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
                        <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                          <span className="text-[11px] font-bold uppercase text-slate-400 block">
                            Cuenta Google / Gmail
                          </span>
                          <p className="font-bold text-white break-all">{ord.buyer_email}</p>
                          {ord.buyer_name && (
                            <p className="text-xs text-slate-300">{ord.buyer_name}</p>
                          )}
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center gap-3">
                          <OrderProductThumb
                            ord={ord}
                            products={products}
                            onPreview={setLightboxUrl}
                          />
                          <div className="min-w-0">
                            <span className="text-[11px] font-bold uppercase text-slate-400 block">
                              Producto y Modelo
                            </span>
                            <p className="font-bold text-white truncate">{ord.product_name}</p>
                            <p className="text-xs text-slate-300">
                              Modelo: <strong>{ord.selected_variant || 'Único'}</strong> · Cant:{' '}
                              {ord.quantity} · {ord.seller_name}
                            </p>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                          <span className="text-[11px] font-bold uppercase text-slate-400 block">
                            Envío y Pago
                          </span>
                          <p className="font-bold text-[#F2C14E]">
                            {ord.shipping_type} · {shipCalc.tier} · {formatCOP(totalCop)}
                          </p>
                          <p className="text-xs text-slate-300 mt-0.5">
                            {shipCalc.isFree ? (
                              <span className="text-emerald-300 font-bold">
                                {shipCalc.freeBucket}
                              </span>
                            ) : (
                              <>Envío estimado: {formatCOP(shipCalc.cost)}</>
                            )}
                          </p>
                          <p className="text-xs text-slate-300 mt-0.5">
                            Pago: <strong>{ord.payment_method}</strong>
                            {ord.card_reference ? ` · Ref/Tarjeta: ${ord.card_reference}` : ''}
                          </p>
                        </div>

                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25 md:col-span-2 lg:col-span-3">
                          <span className="text-[11px] font-bold uppercase text-amber-300 block">
                            Dirección de entrega completa
                          </span>
                          <p className="font-bold text-white">{ord.delivery_address}</p>
                          {ord.delivery_notes && (
                            <p className="text-xs text-amber-100/85 mt-1">
                              <strong>Notas del comprador:</strong> {ord.delivery_notes}
                            </p>
                          )}
                        </div>
                      </div>

                      {isHighValue && (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/25 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-amber-200">
                              Solicitud de confirmación al cliente (uso interno: supera $500.000 COP)
                            </span>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-950 border border-amber-300/35 text-amber-200">
                              Respuesta cliente: {ord.buyer_confirmation_status || 'not_needed'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {CONFIRMATION_TEMPLATES.map((tpl, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() =>
                                  setConfirmationDrafts((prev) => ({ ...prev, [ord.id]: tpl }))
                                }
                                className="text-[11px] font-bold bg-slate-900 hover:bg-amber-400/20 text-amber-200 border border-amber-300/30 px-2.5 py-1 rounded-lg"
                              >
                                Plantilla {i + 1}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={confirmationDrafts[ord.id] || ''}
                              onChange={(e) =>
                                setConfirmationDrafts((prev) => ({
                                  ...prev,
                                  [ord.id]: e.target.value,
                                }))
                              }
                              placeholder="Mensaje editable para pedir confirmación al cliente..."
                              className="flex-1 rounded-xl border border-amber-300/30 px-3 py-2 text-xs bg-slate-950 text-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleRequestHighValueConfirmation(ord)}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2C14E] hover:bg-amber-300 text-slate-950 text-xs font-extrabold shrink-0"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Solicitar confirmación
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-extrabold uppercase text-slate-200 flex items-center gap-1.5">
                            <Truck className="w-4 h-4 text-[#F2C14E]" /> Paquetes / sub-envíos (
                            {orderShipments.length})
                          </h3>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCreateShipmentForOrder(ord, 'Envío Col')}
                              className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-[11px] font-bold text-white"
                            >
                              + Paquete Envío Col
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCreateShipmentForOrder(ord, 'Envío International')
                              }
                              className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-[11px] font-bold text-white"
                            >
                              + Paquete International
                            </button>
                          </div>
                        </div>

                        {orderShipments.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            Aún no se han creado paquetes independientes para este pedido.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {orderShipments.map((sh) => {
                              const hours = getProcessingElapsedHours(sh.processing_started_at);
                              const slaAlert =
                                sh.status === 'Procesando' && hours >= SLA_PROCESSING_HOURS;
                              const lockedForSecondary = Boolean(sh.shipped_at) && !isLeadAdmin;
                              const attempts = Number(sh.delivery_attempts_count) || 0;
                              const shCalc = calculateMarketShippingCOP(
                                Number(sh.subtotal_cop) || totalCop,
                                sh.shipping_type,
                                ord?.shipping_tier || 'Estándar',
                                matchedProd || ord
                              );

                              return (
                                <div
                                  key={sh.id}
                                  className="bg-slate-950/90 rounded-2xl border border-slate-800 p-3.5 space-y-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-extrabold text-[#F2C14E]">
                                        {sh.shipment_code}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 font-bold text-[11px]">
                                        {sh.shipping_type}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                          shCalc.isFree
                                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                            : 'bg-slate-800 text-slate-200'
                                        }`}
                                      >
                                        {shCalc.isFree
                                          ? 'Apartado Gratis'
                                          : formatCOP(shCalc.cost)}
                                      </span>
                                      {sh.stock_deducted_at && (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200 font-bold text-[11px]">
                                          Stock descontado (1x)
                                        </span>
                                      )}
                                      {slaAlert && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-200 font-bold text-[11px]">
                                          SLA {Math.floor(hours)} h en Procesando
                                        </span>
                                      )}
                                      {lockedForSecondary && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 font-bold text-[11px]">
                                          <Lock className="w-3 h-3" /> Bloqueado tras Enviado
                                        </span>
                                      )}
                                    </div>

                                    <select
                                      value={sh.status}
                                      disabled={lockedForSecondary}
                                      onChange={(e) =>
                                        handleUpdateShipmentStatus(ord, sh, e.target.value)
                                      }
                                      className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-bold bg-slate-900 text-white disabled:opacity-60"
                                    >
                                      {SHIPMENT_STATUS_OPTIONS.map((st) => (
                                        <option key={st} value={st}>
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
                                    <div className="text-[11px] text-slate-300">
                                      Intentos fallidos: <strong>{attempts}/3</strong>
                                      {sh.last_attempt_reason
                                        ? ` · Último: ${sh.last_attempt_reason}`
                                        : ''}
                                      {sh.second_fail_notified_at
                                        ? ' · Aviso 2.º fallo enviado'
                                        : ''}
                                      {sh.auto_returned_at
                                        ? ' · Retornado y stock reintegrado'
                                        : ''}
                                    </div>

                                    {attempts < 3 && !sh.auto_returned_at && (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <select
                                          value={
                                            attemptReasonDrafts[sh.id] || DELIVERY_FAIL_REASONS[0]
                                          }
                                          disabled={lockedForSecondary}
                                          onChange={(e) =>
                                            setAttemptReasonDrafts((prev) => ({
                                              ...prev,
                                              [sh.id]: e.target.value,
                                            }))
                                          }
                                          className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] bg-slate-900 text-white disabled:opacity-60"
                                        >
                                          {DELIVERY_FAIL_REASONS.map((r) => (
                                            <option key={r} value={r}>
                                              {r}
                                            </option>
                                          ))}
                                        </select>
                                        <button
                                          type="button"
                                          disabled={lockedForSecondary}
                                          onClick={() => handleRegisterDeliveryAttempt(ord, sh)}
                                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-[11px] font-extrabold"
                                        >
                                          Registrar fallo #{attempts + 1}
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'returns' && (
          <div className="space-y-4">
            <div className="mc-holo-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold text-white mr-2">
                  Solicitudes de Devoluciones y Reembolsos
                </h2>
                {[
                  { id: 'all', label: `Todas (${returnOrders.length})` },
                  { id: 'return', label: 'Devoluciones' },
                  { id: 'refund', label: 'Reembolsos' },
                  { id: 'evidence', label: 'Con imagen adjunta' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReturnFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                      returnFilter === f.id
                        ? 'bg-[#F2C14E] text-slate-950 border-[#F2C14E]'
                        : 'bg-slate-900 text-slate-200 border-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                onClick={fetchOrdersAndProfiles}
                className="text-xs font-bold bg-slate-800 border border-slate-700 text-white px-3 py-1.5 rounded-xl hover:bg-slate-700"
              >
                Actualizar solicitudes
              </button>
            </div>

            {filteredReturnOrders.length === 0 ? (
              <div className="mc-holo-panel rounded-3xl p-10 text-center text-sm text-slate-300">
                No hay solicitudes de devolución o reembolso en este filtro.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredReturnOrders.map((ord) => {
                  const draft = returnDrafts[ord.id] || {
                    return_status: ord.return_status,
                    return_admin_note: ord.return_admin_note || '',
                  };
                  const evidences = parseOrderEvidences(ord, extraReturnRequestsByOrder);
                  return (
                    <div
                      key={ord.id}
                      className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-3">
                          <OrderProductThumb
                            ord={ord}
                            products={products}
                            onPreview={setLightboxUrl}
                          />
                          <div>
                            <span className="bg-[#F2C14E] text-slate-950 text-xs font-black px-3 py-1 rounded-full">
                              {ord.order_code}
                            </span>
                            <span className="ml-2 font-bold text-sm text-white">
                              {ord.product_name} ({formatCOP(ord.product_price)})
                            </span>
                          </div>
                        </div>
                        <span className="text-xs text-slate-300">
                          Comprador: <strong>{ord.buyer_email}</strong>
                        </span>
                      </div>

                      <div className="text-xs sm:text-sm space-y-1 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                        <p>
                          <strong>Motivo del comprador:</strong>{' '}
                          {ord.return_reason || 'No indicado'}
                        </p>
                        {ord.return_notes && (
                          <p>
                            <strong>Detalle adicional:</strong> {ord.return_notes}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-extrabold text-slate-200 flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4 text-[#F2C14E]" /> Imágenes adjuntas (
                          {evidences.length})
                        </p>
                        {evidences.length === 0 ? (
                          <p className="text-xs text-slate-400 italic">
                            Sin imágenes adjuntas en esta solicitud.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-2.5">
                            {evidences.map((url, i) => (
                              <button
                                key={`${ord.id}_ev_${i}`}
                                type="button"
                                onClick={() => setLightboxUrl(url)}
                                className="w-24 h-24 rounded-2xl overflow-hidden border border-slate-700 bg-slate-950 hover:scale-105 transition"
                              >
                                <img
                                  src={url}
                                  alt={`Evidencia ${i + 1}`}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-bold text-slate-200 mb-1">
                            Estado de la solicitud
                          </label>
                          <select
                            value={draft.return_status}
                            onChange={(e) =>
                              setReturnDrafts((prev) => ({
                                ...prev,
                                [ord.id]: { ...draft, return_status: e.target.value },
                              }))
                            }
                            className="w-full rounded-xl border border-slate-700 px-3 py-2 text-xs font-bold bg-slate-900 text-white"
                          >
                            {RETURN_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-200 mb-1">
                            Nota / respuesta para el comprador
                          </label>
                          <input
                            type="text"
                            value={draft.return_admin_note}
                            onChange={(e) =>
                              setReturnDrafts((prev) => ({
                                ...prev,
                                [ord.id]: { ...draft, return_admin_note: e.target.value },
                              }))
                            }
                            placeholder="Ej: Aprobada, revisaremos entrega..."
                            className="w-full rounded-xl border border-slate-700 px-3 py-2 text-xs bg-slate-900 text-white"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSaveReturnDecision(ord.id)}
                          className="py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs"
                        >
                          Guardar resolución y notificar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'buyers' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 mc-holo-panel rounded-3xl p-5 space-y-3 h-fit">
              <h2 className="text-base font-extrabold text-[#F2C14E]">
                Compradores registrados ({uniqueEmails.length})
              </h2>
              {uniqueEmails.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Aún no hay actividad de compradores en pedidos, direcciones o favoritos.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {uniqueEmails.map((em) => {
                    const prof = buyerProfiles.find(
                      (pr) => normalizeEmail(pr.email) === em
                    );
                    const fb = blockedUsersFallback[em];
                    const blockedRow = Boolean(prof?.is_blocked ?? fb?.is_blocked);
                    return (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setSelectedBuyerEmail(em)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-between gap-2 ${
                          activeBuyerFilter === em
                            ? 'bg-slate-800 border border-[#F2C14E]/80 text-white'
                            : 'bg-slate-900/70 text-slate-200 border border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <span className="truncate">{em}</span>
                        {blockedRow && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full shrink-0 font-extrabold bg-rose-500 text-white">
                            Bloqueado
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-8 space-y-5">
              {!activeBuyerFilter ? (
                <div className="mc-holo-panel rounded-3xl p-8 text-center text-sm text-slate-300">
                  Selecciona un comprador para ver toda su información.
                </div>
              ) : (
                <>
                  <div className="mc-holo-panel mc-holo-3d-card rounded-3xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-slate-400">
                          Perfil inspeccionado
                        </span>
                        <h3 className="text-lg font-extrabold text-white break-all">
                          {activeBuyerFilter}
                        </h3>
                        {activeBuyerProfile?.full_name && (
                          <p className="text-xs font-semibold text-slate-200 mt-0.5">
                            Nombre: {activeBuyerProfile.full_name}
                          </p>
                        )}
                        <p className="text-xs text-slate-400 mt-1">
                          {buyerFilteredOrders.length} pedidos · {buyerFilteredAddresses.length}{' '}
                          direcciones · {buyerFilteredPayments.length} preferencias de pago ·{' '}
                          {buyerFilteredFavorites.length} favoritos
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2.5 text-[11px]">
                          <div className="bg-slate-900 px-3 py-2 rounded-xl border border-slate-800">
                            <span className="font-bold text-slate-400 uppercase block">
                              Cuenta creada
                            </span>
                            <span className="font-semibold text-white">
                              {activeBuyerProfile?.created_at
                                ? new Date(activeBuyerProfile.created_at).toLocaleString('es-CO')
                                : 'Sin registro'}
                            </span>
                          </div>
                          <div className="bg-slate-900 px-3 py-2 rounded-xl border border-slate-800">
                            <span className="font-bold text-slate-400 uppercase block">
                              Último inicio de sesión
                            </span>
                            <span className="font-semibold text-white">
                              {activeBuyerProfile?.last_login_at
                                ? new Date(activeBuyerProfile.last_login_at).toLocaleString('es-CO')
                                : 'Sin registro'}
                            </span>
                          </div>
                          <div className="bg-slate-900 px-3 py-2 rounded-xl border border-slate-800">
                            <span className="font-bold text-slate-400 uppercase block">
                              Última conexión
                            </span>
                            <span className="font-semibold text-white">
                              {activeBuyerProfile?.last_seen_at
                                ? new Date(activeBuyerProfile.last_seen_at).toLocaleString('es-CO')
                                : 'Sin registro'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={generatingSupportLink}
                          onClick={handleGenerateSupportLink}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 disabled:opacity-50 text-white text-xs font-extrabold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {generatingSupportLink
                            ? 'Generando enlace...'
                            : 'Abrir cuenta (enlace temporal)'}
                        </button>

                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full border ${
                            isActiveBuyerBlocked
                              ? 'bg-rose-500/15 text-rose-200 border-rose-400/35'
                              : 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35'
                          }`}
                        >
                          {isActiveBuyerBlocked ? 'Cuenta bloqueada' : 'Cuenta activa'}
                        </span>
                      </div>
                    </div>

                    {lastSupportLink && (
                      <div className="p-3 rounded-2xl bg-slate-900 border border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-200 font-semibold">
                          Enlace de un solo uso listo:
                        </span>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(lastSupportLink)}
                          className="px-3 py-1 rounded-lg bg-[#F2C14E] font-extrabold text-slate-950"
                        >
                          Copiar enlace
                        </button>
                      </div>
                    )}

                    <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-extrabold text-xs uppercase text-slate-200 flex items-center gap-1.5">
                          <Monitor className="w-4 h-4 text-[#F2C14E]" /> Telemetría y dispositivo
                        </h4>
                        <span className="text-[11px] text-slate-400">
                          {activeBuyerProfile?.telemetry_updated_at
                            ? `Actualizado: ${new Date(
                                activeBuyerProfile.telemetry_updated_at
                              ).toLocaleString('es-CO')}`
                            : 'Sin telemetría registrada aún'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Dispositivo / Navegador
                          </span>
                          <span className="font-bold text-white">
                            {activeBuyerProfile?.last_device_summary || 'No registrado'}
                          </span>
                        </div>
                        <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
                          <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                            <Globe className="w-3 h-3" /> Ubicación aproximada
                          </span>
                          <span className="font-bold text-white">
                            {activeBuyerProfile?.last_country_city || 'No registrada'}
                          </span>
                        </div>
                        <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            IP de red
                          </span>
                          <span className="font-mono font-bold text-[#F2C14E]">
                            {activeBuyerProfile?.last_ip || 'No registrada'}
                          </span>
                        </div>
                      </div>

                      {activeBuyerProfile?.last_user_agent && (
                        <p className="text-[11px] text-slate-300 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 break-all">
                          <strong>User-Agent:</strong> {activeBuyerProfile.last_user_agent}
                        </p>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-500/30 space-y-3">
                      <h4 className="font-extrabold text-xs uppercase text-rose-200 flex items-center gap-1.5">
                        <Ban className="w-4 h-4" /> Bloqueo por infracción (motivo y fecha)
                      </h4>

                      {isActiveBuyerBlocked && (
                        <div className="bg-slate-950 p-3 rounded-xl border border-rose-400/30 text-xs space-y-1">
                          <p className="font-extrabold text-rose-300">
                            Bloqueado desde:{' '}
                            {activeBlockedAt
                              ? new Date(activeBlockedAt).toLocaleString('es-CO')
                              : 'Fecha registrada'}
                          </p>
                          <p className="text-slate-200">
                            <strong>Motivo:</strong>{' '}
                            {activeBlockedReason || 'Infracción registrada'}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Motivo de infracción o fraude (obligatorio para bloquear)..."
                          value={blockReasonInput}
                          onChange={(e) => setBlockReasonInput(e.target.value)}
                          className="flex-1 rounded-xl border border-rose-400/30 px-3 py-2 text-xs bg-slate-950 text-white"
                        />
                        {!isActiveBuyerBlocked ? (
                          <button
                            type="button"
                            disabled={savingUserBlock}
                            onClick={() => handleToggleUserBlock(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-xs font-extrabold shrink-0"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            {savingUserBlock ? 'Bloqueando...' : 'Bloquear usuario'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={savingUserBlock}
                            onClick={() => handleToggleUserBlock(false)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold shrink-0"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            {savingUserBlock ? 'Desbloqueando...' : 'Desbloquear usuario'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800">
                      <h4 className="font-extrabold text-xs uppercase text-slate-200 mb-2 flex items-center gap-1.5">
                        <KeyRound className="w-4 h-4 text-[#F2C14E]" /> Clave de acceso del cliente
                      </h4>
                      <ClientPasswordCell
                        passwordValue={activeBuyerProfile?.client_access_key}
                        updatedAt={activeBuyerProfile?.password_updated_at}
                        activePin={adminPin}
                      />
                    </div>
                  </div>

                  <div className="mc-holo-panel rounded-3xl p-5 space-y-3">
                    <h4 className="font-extrabold text-sm text-white flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#F2C14E]" /> Direcciones guardadas
                    </h4>
                    {buyerFilteredAddresses.length === 0 ? (
                      <p className="text-xs text-slate-400">Sin direcciones guardadas.</p>
                    ) : (
                      buyerFilteredAddresses.map((a) => (
                        <div
                          key={a.id}
                          className="bg-slate-900 border border-slate-800 p-3 rounded-2xl text-xs"
                        >
                          <p className="font-bold text-white">
                            {a.label} {a.is_default ? '(Predeterminada)' : ''} — {a.address_line}
                          </p>
                          {a.city_department && (
                            <p className="text-slate-300">{a.city_department}</p>
                          )}
                          {a.phone && <p className="text-slate-400">Tel: {a.phone}</p>}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="mc-holo-panel rounded-3xl p-5 space-y-3">
                    <h4 className="font-extrabold text-sm text-white flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#F2C14E]" /> Preferencias de pago
                    </h4>
                    {buyerFilteredPayments.length === 0 ? (
                      <p className="text-xs text-slate-400">Sin preferencias de pago guardadas.</p>
                    ) : (
                      buyerFilteredPayments.map((pm) => (
                        <div
                          key={pm.id}
                          className="bg-slate-900 border border-slate-800 p-3 rounded-2xl text-xs"
                        >
                          <p className="font-bold text-white">
                            {pm.method_type} · {pm.alias}
                          </p>
                          {pm.reference_hint && (
                            <p className="text-slate-300">{pm.reference_hint}</p>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="mc-holo-panel rounded-3xl p-5 space-y-3">
                    <h4 className="font-extrabold text-sm text-white flex items-center gap-2">
                      <Heart className="w-4 h-4 text-rose-400" /> Favoritos guardados
                    </h4>
                    {buyerFilteredFavorites.length === 0 ? (
                      <p className="text-xs text-slate-400">Sin productos favoritos.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {buyerFilteredFavorites.map((f) => (
                          <span
                            key={f.id}
                            className="inline-flex items-center gap-2 text-xs font-bold bg-rose-500/15 text-white border border-rose-400/30 px-3 py-1.5 rounded-xl"
                          >
                            {f.product?.images?.[0] && (
                              <button
                                type="button"
                                onClick={() => setLightboxUrl(f.product.images[0])}
                                className="w-6 h-6 rounded-md overflow-hidden border border-rose-300/35 shrink-0"
                              >
                                <img
                                  src={f.product.images[0]}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            )}
                            <span>{f.product?.title || f.product_id}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mc-holo-panel rounded-3xl p-5 space-y-3">
                    <h4 className="font-extrabold text-sm text-white flex items-center gap-2">
                      <Package className="w-4 h-4 text-[#F2C14E]" /> Historial de pedidos
                    </h4>
                    {buyerFilteredOrders.length === 0 ? (
                      <p className="text-xs text-slate-400">Sin pedidos registrados.</p>
                    ) : (
                      buyerFilteredOrders.map((o) => (
                        <div
                          key={o.id}
                          className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl text-xs flex flex-wrap items-center gap-3"
                        >
                          <OrderProductThumb
                            ord={o}
                            products={products}
                            onPreview={setLightboxUrl}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-extrabold text-white">
                              {o.order_code} · {o.product_name} ({formatCOP(o.product_price)})
                            </p>
                            <p className="text-slate-300">
                              Estado: <strong>{o.status}</strong> · Entrega: {o.delivery_address}
                            </p>
                            {o.return_status && (
                              <p className="text-amber-300 font-semibold mt-0.5">
                                Devolución/Reembolso: {o.return_status}
                              </p>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'products' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-6">
              <form
                onSubmit={handleSaveProduct}
                className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5"
              >
                <div className="flex items-center justify-between border-b pb-3">
                  <h2 className="text-lg font-extrabold text-[#123B5D]">
                    {productForm.id ? 'Editar producto' : 'Publicar nuevo producto'}
                  </h2>
                  {productForm.id && (
                    <button
                      type="button"
                      onClick={() => setProductForm(emptyProduct)}
                      className="text-xs text-[#D94F4F] font-bold hover:underline"
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre del producto (opcional)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: Audífonos inalámbricos o Parrilla eléctrica"
                      value={productForm.title}
                      onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Vendedor asignado *
                    </label>
                    <select
                      value={productForm.seller_id}
                      onChange={(e) => {
                        const chosen = sellersList.find((s) => s.id === e.target.value);
                        setProductForm({
                          ...productForm,
                          seller_id: e.target.value,
                          seller_name: chosen?.name || productForm.seller_name,
                        });
                      }}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {sellersList.length === 0 ? (
                        <option value="">Market Colombia Oficial</option>
                      ) : (
                        sellersList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({Number(s.rating_stars ?? 5).toFixed(1)} ★)
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Precio fijo en COP *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={productForm.price}
                      onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Precio anterior / oferta (opcional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={productForm.compare_at_price}
                      onChange={(e) =>
                        setProductForm({ ...productForm, compare_at_price: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Categoría (opcional)
                    </label>
                    <select
                      value={productForm.category_id}
                      onChange={(e) =>
                        setProductForm({ ...productForm, category_id: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="">Sin categoría</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Modalidad de envío
                    </label>
                    <select
                      value={productForm.shipping_type}
                      onChange={(e) =>
                        setProductForm({ ...productForm, shipping_type: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {SHIPPING_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Calidad del envío
                    </label>
                    <select
                      value={productForm.shipping_tier}
                      onChange={(e) =>
                        setProductForm({ ...productForm, shipping_tier: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {SHIPPING_TIERS.map((tier) => (
                        <option key={tier.id} value={tier.label}>
                          {tier.label} ({tier.eta})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-2">
                    <label className="block text-xs font-extrabold text-emerald-950">
                      Etiqueta de Envío Gratis (va a Apartado Gratis, no se cobra al encargado)
                    </label>
                    <select
                      value={productForm.free_shipping_scope}
                      onChange={(e) =>
                        setProductForm({
                          ...productForm,
                          free_shipping_scope: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-emerald-300 px-3 py-2 text-sm bg-white font-bold text-slate-800"
                    >
                      <option value="none">Sin etiqueta de envío gratis (regla normal)</option>
                      <option value="col">Envío gratis — Solo Envío Col</option>
                      <option value="international">Envío gratis — Solo Envío International</option>
                      <option value="both">Envío gratis — Envío Col e International</option>
                    </select>
                    <p className="text-[11px] font-semibold text-emerald-900">
                      Simulación actual: {formShippingQuote.label}
                    </p>
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4" />
                        Etiqueta personalizada para este producto (opcional)
                      </label>
                      {productForm.custom_badge_text && (
                        <button
                          type="button"
                          onClick={() =>
                            setProductForm((prev) => ({ ...prev, custom_badge_text: '' }))
                          }
                          className="text-xs font-bold text-[#D94F4F] hover:underline"
                        >
                          Quitar etiqueta
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      placeholder="Ej: N.º 10 de los más vendidos o N.º 1 en carros RC"
                      value={productForm.custom_badge_text}
                      onChange={(e) =>
                        setProductForm({ ...productForm, custom_badge_text: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Color de fondo
                        </label>
                        <input
                          type="color"
                          value={productForm.custom_badge_bg}
                          onChange={(e) =>
                            setProductForm({ ...productForm, custom_badge_bg: e.target.value })
                          }
                          className="w-full h-9 rounded-lg border border-slate-300 bg-white cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Color de texto
                        </label>
                        <input
                          type="color"
                          value={productForm.custom_badge_color}
                          onChange={(e) =>
                            setProductForm({ ...productForm, custom_badge_color: e.target.value })
                          }
                          className="w-full h-9 rounded-lg border border-slate-300 bg-white cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Brillo de etiqueta
                        </label>
                        <select
                          value={productForm.custom_badge_glow}
                          onChange={(e) =>
                            setProductForm({ ...productForm, custom_badge_glow: e.target.value })
                          }
                          className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-bold bg-white"
                        >
                          <option value="none">Sin brillo</option>
                          <option value="soft">Brillo suave</option>
                          <option value="high">Brillo alto</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Unidades disponibles (Stock) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={productForm.stock_quantity}
                      onChange={(e) =>
                        setProductForm({ ...productForm, stock_quantity: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Estado de publicación
                    </label>
                    <select
                      value={productForm.status}
                      onChange={(e) => setProductForm({ ...productForm, status: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="published">Publicado (Visible)</option>
                      <option value="draft">Borrador (Oculto)</option>
                      <option value="archived">Archivado</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Estrellas mostradas (1.0 a 5.0)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="5"
                      value={productForm.rating_override}
                      onChange={(e) =>
                        setProductForm({ ...productForm, rating_override: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ventas este mes (número) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={productForm.monthly_sales_count}
                      onChange={(e) =>
                        setProductForm({ ...productForm, monthly_sales_count: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2 flex flex-wrap items-center gap-6">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={productForm.is_available}
                        onChange={(e) =>
                          setProductForm({ ...productForm, is_available: e.target.checked })
                        }
                      />
                      Disponible para compra
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={productForm.show_public_stats}
                        onChange={(e) =>
                          setProductForm({ ...productForm, show_public_stats: e.target.checked })
                        }
                      />
                      Mostrar ventas del mes al público
                    </label>
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-extrabold text-slate-800">
                        Imágenes del producto *
                      </label>
                      <div className="flex rounded-xl bg-white border border-slate-300 p-0.5 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() =>
                            setProductForm((prev) => ({
                              ...prev,
                              imageMode: 'upload',
                              imageUrlsText: '',
                            }))
                          }
                          className={`px-3 py-1 rounded-lg ${
                            productForm.imageMode === 'upload'
                              ? 'bg-[#123B5D] text-white'
                              : 'text-slate-600'
                          }`}
                        >
                          Subir archivo
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setProductForm((prev) => ({
                              ...prev,
                              imageMode: 'url',
                              images: [],
                            }))
                          }
                          className={`px-3 py-1 rounded-lg ${
                            productForm.imageMode === 'url'
                              ? 'bg-[#123B5D] text-white'
                              : 'text-slate-600'
                          }`}
                        >
                          URL directa
                        </button>
                      </div>
                    </div>

                    {productForm.imageMode === 'upload' ? (
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!isDraggingImages) setIsDraggingImages(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsDraggingImages(false);
                        }}
                        onDrop={handleDropImages}
                        className={`p-5 rounded-2xl border-2 border-dashed transition text-center space-y-2 ${
                          isDraggingImages
                            ? 'border-sky-500 bg-sky-50/90 ring-4 ring-sky-200'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        <Upload className="w-6 h-6 mx-auto text-[#123B5D]" />
                        <p className="text-xs font-bold text-slate-800">
                          Arrastra tus fotos aquí o selecciona desde tu dispositivo
                        </p>
                        <label className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">
                          <span>{uploadingImages ? 'Subiendo fotos...' : 'Seleccionar fotos'}</span>
                          <input
                            type="file"
                            multiple
                            accept="image/*"
                            onChange={handleImageUpload}
                            className="hidden"
                          />
                        </label>
                        {productForm.images.length > 0 && (
                          <div className="flex flex-wrap justify-center gap-2 pt-2">
                            {productForm.images.map((url, i) => (
                              <div
                                key={`${url}-${i}`}
                                className="relative w-20 h-20 rounded-xl overflow-hidden border bg-slate-100"
                              >
                                <img src={url} alt="" className="w-full h-full object-cover" />
                                <div className="absolute inset-x-0 bottom-0 bg-slate-950/75 flex items-center justify-between px-1 py-0.5 text-white">
                                  <button
                                    type="button"
                                    onClick={() => handleMoveProductImage(i, -1)}
                                  >
                                    <ChevronUp className="w-3 h-3 -rotate-90" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setProductForm({
                                        ...productForm,
                                        images: productForm.images.filter((_, idx) => idx !== i),
                                      })
                                    }
                                    className="text-rose-300"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveProductImage(i, 1)}
                                  >
                                    <ChevronDown className="w-3 h-3 -rotate-90" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <textarea
                        rows="3"
                        placeholder="Pega enlaces directos de imagen (uno por línea)"
                        value={productForm.imageUrlsText}
                        onChange={(e) =>
                          setProductForm({ ...productForm, imageUrlsText: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-[#123B5D]" /> Video del producto (opcional)
                    </label>
                    <input
                      type="url"
                      placeholder="Enlace directo (.mp4 / .webm) o YouTube"
                      value={productForm.video_url}
                      onChange={(e) =>
                        setProductForm({ ...productForm, video_url: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                    />
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                        <Layers className="w-4 h-4" /> Casillas personalizadas
                      </label>
                      <button
                        type="button"
                        onClick={handleAddCustomSpecRow}
                        className="inline-flex items-center gap-1 bg-[#123B5D] text-white text-xs font-bold px-3 py-1.5 rounded-xl"
                      >
                        <Plus className="w-3.5 h-3.5" /> Agregar casilla
                      </button>
                    </div>
                    {productForm.customSpecs.map((row, index) => (
                      <div
                        key={index}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border"
                      >
                        <input
                          type="text"
                          placeholder="Nombre"
                          value={row.label}
                          onChange={(e) =>
                            handleUpdateCustomSpecRow(index, 'label', e.target.value)
                          }
                          className="sm:col-span-5 rounded-lg border px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Valor"
                          value={row.value}
                          onChange={(e) =>
                            handleUpdateCustomSpecRow(index, 'value', e.target.value)
                          }
                          className="sm:col-span-6 rounded-lg border px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomSpecRow(index)}
                          className="sm:col-span-1 flex justify-center p-1.5 rounded-lg bg-red-50 text-[#D94F4F]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="sm:col-span-2 space-y-3">
                    <input
                      type="text"
                      placeholder="Modelos / colores (separados por coma)"
                      value={productForm.variantsText}
                      onChange={(e) =>
                        setProductForm({ ...productForm, variantsText: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    {activeVariantLabels.length > 0 && activeFormImages.length > 0 && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 border space-y-2">
                        <p className="text-xs font-extrabold text-[#123B5D]">Foto por modelo</p>
                        {activeVariantLabels.map((vLabel) => (
                          <div
                            key={vLabel}
                            className="flex items-center justify-between gap-2 bg-white p-2 rounded-xl border"
                          >
                            <span className="text-xs font-bold">{vLabel}</span>
                            <select
                              value={productForm.modelImages?.[vLabel] || ''}
                              onChange={(e) => handleSetModelImage(vLabel, e.target.value)}
                              className="rounded-lg border px-2.5 py-1 text-xs bg-white"
                            >
                              <option value="">Sin foto vinculada</option>
                              {activeFormImages.map((imgUrl, idx) => (
                                <option key={idx} value={imgUrl}>
                                  Foto #{idx + 1}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                    <input
                      type="text"
                      placeholder="Submodelos o tallas (separados por coma)"
                      value={productForm.submodelsText}
                      onChange={(e) =>
                        setProductForm({ ...productForm, submodelsText: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border space-y-3">
                    <span className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" /> Mis guías guardadas
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {guidesLibrary.map((guide) => {
                        const isChecked = (productForm.selectedGuides || []).some(
                          (sg) =>
                            sg.id === guide.id ||
                            (sg.title || '').trim().toLowerCase() ===
                              (guide.title || '').trim().toLowerCase()
                        );
                        return (
                          <div
                            key={guide.id}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${
                              isChecked
                                ? 'bg-[#123B5D] text-white border-[#123B5D]'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleGuideOnProduct(guide)}
                              />
                              <span>{guide.title}</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleEditGuideInLibrary(guide)}
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGuideFromLibrary(guide.id)}
                              className="text-[#D94F4F]"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="p-3 rounded-2xl bg-white border space-y-2">
                      <input
                        type="text"
                        placeholder="Nombre de la guía"
                        value={guideDraftTitle}
                        onChange={(e) => setGuideDraftTitle(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2 text-xs"
                      />
                      <textarea
                        rows="2"
                        placeholder="Información de la guía..."
                        value={guideDraftContent}
                        onChange={(e) => setGuideDraftContent(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleSaveGuideToLibrary}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded-xl"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {guideDraftId ? 'Guardar cambios de la guía' : 'Guardar guía'}
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="Marca"
                    value={productForm.brand}
                    onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Medidas"
                    value={productForm.dimensions}
                    onChange={(e) =>
                      setProductForm({ ...productForm, dimensions: e.target.value })
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    rows="2"
                    placeholder="Especificaciones técnicas"
                    value={productForm.specifications}
                    onChange={(e) =>
                      setProductForm({ ...productForm, specifications: e.target.value })
                    }
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    rows="3"
                    placeholder="Descripción general"
                    value={productForm.description}
                    onChange={(e) =>
                      setProductForm({ ...productForm, description: e.target.value })
                    }
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProduct}
                  className="w-full py-3 rounded-2xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-sm shadow"
                >
                  {savingProduct
                    ? 'Guardando...'
                    : productForm.id
                    ? 'Guardar cambios del producto'
                    : 'Publicar producto en Market Colombia'}
                </button>
              </form>

              <ProductEditorPreview
                draftProduct={previewDraftProduct}
                categoryName={selectedCategoryObj?.name || ''}
              />
            </div>

            <div className="lg:col-span-5 space-y-3">
              <h2 className="text-lg font-extrabold text-white">
                Catálogo actual ({products.length})
              </h2>
              {products.map((p) => {
                const hasFreeScope =
                  (p.free_shipping_scope && p.free_shipping_scope !== 'none') ||
                  Boolean(p.free_shipping_enabled);
                return (
                  <div
                    key={p.id}
                    className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxUrl(
                            p.images?.[0] ||
                              'https://placehold.co/100x100/071929/F2C14E?text=MC'
                          )
                        }
                        className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-slate-950 border border-slate-700"
                      >
                        <img
                          src={
                            p.images?.[0] ||
                            'https://placehold.co/100x100/071929/F2C14E?text=MC'
                          }
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-white truncate">{p.title}</p>
                        <p className="text-xs font-extrabold text-[#F2C14E]">
                          {formatCOP(p.price)} · {p.shipping_type} ·{' '}
                          {p.shipping_tier || 'Estándar'}
                        </p>
                        {hasFreeScope && (
                          <span className="inline-block text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 px-2 py-0.5 rounded-full mt-0.5">
                            Envío gratis ({p.free_shipping_scope || 'activo'})
                          </span>
                        )}
                        <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate mt-0.5">
                          <Store className="w-3 h-3" /> {p.seller_name} · Stock:{' '}
                          {p.stock_quantity}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleDuplicateAsOtherSeller(p)}
                        className="p-2 rounded-lg bg-amber-400/15 text-amber-200 hover:bg-amber-400/25"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleEditProduct(p)}
                        className="p-2 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(p.id)}
                        className="p-2 rounded-lg bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'sellers' && <SellerProfilePanel onSellersChanged={fetchSellers} />}

        {activeTab === 'reviews' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <form
              onSubmit={handleSaveReview}
              className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <h2 className="text-lg font-extrabold text-white">
                  {editingReviewId ? 'Editar reseña existente' : 'Agregar y moderar reseñas'}
                </h2>
                {editingReviewId && (
                  <button
                    type="button"
                    onClick={resetReviewForm}
                    className="text-xs text-rose-300 font-bold hover:underline"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              <ProductReviewHoloPicker
                products={products}
                selectedId={reviewProductId}
                onSelect={setReviewProductId}
                reviewsCountByProduct={reviewsCountByProduct}
                onPreviewImage={setLightboxUrl}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Comprador *
                  </label>
                  <input
                    type="text"
                    required
                    value={reviewAuthor}
                    onChange={(e) => setReviewAuthor(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Calificación
                  </label>
                  <div className="flex items-center gap-1 rounded-xl border border-slate-700 px-2.5 py-2 bg-slate-900">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        onClick={() => {
                          setReviewRating(starVal);
                          playSoftSound('tap');
                        }}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            starVal <= Number(reviewRating)
                              ? 'fill-[#F2C14E] text-[#F2C14E]'
                              : 'text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">Etiqueta</label>
                  <select
                    value={reviewBadge}
                    onChange={(e) => setReviewBadge(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  >
                    <option value="Compra verificada">Compra verificada</option>
                    <option value="Compra verificada · Devolución">
                      Compra verificada · Devolución
                    </option>
                  </select>
                </div>
              </div>

              <input
                type="date"
                value={reviewDate}
                onChange={(e) => setReviewDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />

              <textarea
                rows="3"
                required
                placeholder="Comentario *"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />

              <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{uploadingReviewFiles ? 'Subiendo...' : 'Fotos'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => handleAdminReviewUpload(e, true)}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>Otros archivos</span>
                    <input
                      type="file"
                      multiple
                      onChange={(e) => handleAdminReviewUpload(e, false)}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="Enlace de referencia (opcional)"
                    value={reviewExtraLink}
                    onChange={(e) => setReviewExtraLink(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddAdminReviewLink}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-white"
                  >
                    <Link2 className="w-3.5 h-3.5" /> Añadir
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingReview}
                className="w-full py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm"
              >
                {savingReview
                  ? 'Guardando reseña...'
                  : editingReviewId
                  ? 'Guardar cambios de la reseña'
                  : 'Publicar reseña'}
              </button>
            </form>

            <div className="space-y-3">
              <div className="mc-holo-panel flex items-center gap-3 rounded-2xl p-3">
                <OrderProductThumb
                  ord={{
                    product_id: activeReviewProduct?.id,
                    product_name: activeReviewProduct?.title,
                    product_image: activeReviewProduct?.images?.[0],
                  }}
                  products={products}
                  onPreview={setLightboxUrl}
                  size="sm"
                />
                <h2 className="text-lg font-extrabold text-white">
                  Reseñas de {activeReviewProduct?.title || 'producto'} ({productReviewsList.length})
                </h2>
              </div>

              {productReviewsList.map((r) => {
                const atts = parseReviewAttachments(r);
                const isBeingEdited = editingReviewId === r.id;
                return (
                  <div
                    key={r.id}
                    className={`mc-holo-panel mc-holo-3d-card rounded-2xl p-4 flex items-start justify-between gap-3 ${
                      isBeingEdited ? 'ring-2 ring-[#F2C14E]' : ''
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm text-white">
                          {r.author_name} · {r.rating} ★ ({r.review_date})
                        </p>
                        {r.badge_label && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200 border border-emerald-500/35">
                            {r.badge_label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300">{r.comment}</p>
                      {atts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {atts.map((att, idx) =>
                            att.type === 'image' ? (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setLightboxUrl(att.url)}
                                className="w-12 h-12 rounded-lg overflow-hidden border border-slate-700 bg-slate-950"
                              >
                                <img
                                  src={att.url}
                                  alt={att.name}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : (
                              <a
                                key={idx}
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-200 bg-slate-800 px-2 py-1 rounded-lg"
                              >
                                {att.type === 'link' ? (
                                  <ExternalLink className="w-3 h-3" />
                                ) : (
                                  <FileText className="w-3 h-3" />
                                )}
                                <span className="truncate max-w-[140px]">{att.name}</span>
                              </a>
                            )
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditReview(r)}
                        className="p-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReview(r.id)}
                        className="p-1.5 rounded-lg bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'mailbox' && (
          <div className="space-y-4">
            <div className="mc-holo-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold text-white">
                Buzón de sugerencias y avisos ({filteredMailboxItems.length}/{mailboxItems.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={mailboxSearch}
                  onChange={(e) => setMailboxSearch(e.target.value)}
                  placeholder="Buscar por asunto, correo, tipo o mensaje..."
                  className="w-60 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={fetchMailbox}
                  className="text-xs font-bold bg-slate-800 border border-slate-700 text-white px-3 py-1.5 rounded-xl hover:bg-slate-700"
                >
                  Actualizar buzón
                </button>
              </div>
            </div>

            {filteredMailboxItems.length === 0 ? (
              <div className="mc-holo-panel rounded-3xl p-10 text-center text-sm text-slate-300">
                {mailboxItems.length === 0
                  ? 'Aún no hay sugerencias ni avisos en el buzón.'
                  : 'No hay avisos que coincidan con la búsqueda.'}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredMailboxItems.map((m) => {
                  const subjectText = m?.subject || m?.title || m?.topic || 'Sin asunto';
                  const senderLabel = m?.sender_name || m?.buyer_name || 'Visitante';
                  const emailLabel = m?.sender_email || m?.buyer_email || '';
                  return (
                    <div
                      key={m.id}
                      className="mc-holo-panel mc-holo-3d-card rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-800 text-sky-200 border border-slate-700">
                              {m.kind || 'Sugerencia'}
                            </span>
                            <span className="text-xs font-bold text-white">{senderLabel}</span>
                            {emailLabel && (
                              <span className="text-xs text-slate-400">({emailLabel})</span>
                            )}
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                m.status === 'Resuelto'
                                  ? 'bg-emerald-500/15 text-emerald-200'
                                  : 'bg-amber-400/15 text-amber-200'
                              }`}
                            >
                              {m.status || 'Nuevo'}
                            </span>
                          </div>
                          <p className="text-sm font-extrabold text-[#F2C14E] pt-1">
                            Asunto: {subjectText}
                          </p>
                          <p className="text-sm text-slate-200">{m.message}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateMailboxStatus(
                                m.id,
                                m.status === 'Resuelto' ? 'Nuevo' : 'Resuelto'
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
                          >
                            {m.status === 'Resuelto' ? 'Marcar nuevo' : 'Marcar resuelto'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMailboxItem(m.id)}
                            className="p-2 rounded-lg bg-rose-500/15 text-rose-200"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={mailboxReplyDrafts[m.id] ?? m.admin_reply ?? ''}
                          onChange={(e) =>
                            setMailboxReplyDrafts((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          placeholder="Respuesta oficial para el comprador..."
                          className="flex-1 rounded-xl border border-slate-700 px-3 py-2 text-xs bg-slate-900 text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateMailboxStatus(m.id, 'Resuelto')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2C14E] text-slate-950 text-xs font-extrabold"
                        >
                          <Reply className="w-3.5 h-3.5" /> Responder y resolver
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="max-w-xl mc-holo-panel rounded-3xl p-6 space-y-5">
            <h2 className="text-lg font-extrabold text-[#F2C14E]">Gestionar categorías</h2>
            <form onSubmit={handleCreateCategory} className="flex gap-2">
              <input
                type="text"
                placeholder="Nueva categoría..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
              <button
                type="submit"
                className="bg-[#F2C14E] text-slate-950 font-extrabold px-4 py-2 rounded-xl text-sm inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Crear
              </button>
            </form>
            <div className="divide-y divide-slate-800">
              {categories.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-semibold text-white">{c.name}</span>
                  <button
                    onClick={() => handleDeleteCategory(c.id)}
                    className="text-xs text-rose-300 hover:underline"
                  >
                    Eliminar
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="max-w-4xl space-y-6">
            <div className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-3">
              <h2 className="text-lg font-extrabold text-[#F2C14E] flex items-center gap-2">
                <Volume2 className="w-5 h-5" /> Sonidos interactivos suaves
              </h2>
              <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-slate-900 border border-slate-800 cursor-pointer">
                <div>
                  <p className="text-sm font-bold text-white">
                    Activar sonidos suaves en acciones clave
                  </p>
                  <p className="text-xs text-slate-400">
                    Reproduce un tono discreto al guardar, publicar o editar en la tienda.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={soundEffectsActive}
                  onChange={(e) => handleToggleSoundPreference(e.target.checked)}
                  className="w-4 h-4"
                />
              </label>
            </div>

            <div className="mc-holo-panel rounded-3xl p-4">
              <SoundSettingsPanel initialSoundsMap={customSoundsMap} onSaved={safeRefresh} />
            </div>

            <div className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#F2C14E]">
                  Administradores y Doble Barrera
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cuenta líder fija: <strong>{LEAD_ADMIN_EMAIL}</strong>.
                </p>
              </div>

              <form
                onSubmit={handleUpdatePinAnd2FA}
                className="space-y-3 border-b border-slate-800 pb-5"
              >
                <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={twoFactorEnabled}
                    disabled={!isLeadAdmin}
                    onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                  />
                  Exigir segunda barrera con PIN al entrar al panel
                </label>

                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-200 mb-1">
                      PIN actual o nuevo (4 a 6 dígitos)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={newPinInput}
                      disabled={!isLeadAdmin}
                      onChange={(e) => setNewPinInput(e.target.value)}
                      className="w-40 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!isLeadAdmin}
                    className="bg-[#F2C14E] disabled:opacity-50 text-slate-950 font-extrabold px-4 py-2 rounded-xl text-xs"
                  >
                    Guardar PIN / 2FA
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-white">
                  Correos administradores adicionales
                </h3>
                <form onSubmit={handleAddExtraAdmin} className="flex gap-2">
                  <input
                    type="email"
                    placeholder="correo@ejemplo.com"
                    value={newAdminEmail}
                    disabled={!isLeadAdmin}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  />
                  <button
                    type="submit"
                    disabled={!isLeadAdmin}
                    className="bg-emerald-500 disabled:opacity-50 text-slate-950 font-extrabold px-4 py-2 rounded-xl text-xs"
                  >
                    Agregar correo
                  </button>
                </form>

                {extraAdmins.map((em) => (
                  <div key={em} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{em}</span>
                    {isLeadAdmin && (
                      <button
                        type="button"
                        onClick={() => handleRemoveExtraAdmin(em)}
                        className="text-rose-300 font-bold hover:underline"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleSaveSettings}
              className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-4"
            >
              <h2 className="text-lg font-extrabold text-[#F2C14E]">
                Identidad y correo de contacto
              </h2>
              <input
                type="text"
                value={settingsForm.store_name}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, store_name: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={settingsForm.slogan}
                onChange={(e) => setSettingsForm({ ...settingsForm, slogan: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={settingsForm.sub_slogan}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, sub_slogan: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
              <input
                type="email"
                value={settingsForm.contact_email}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, contact_email: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
              <button
                type="submit"
                className="bg-[#F2C14E] text-slate-950 font-extrabold px-6 py-2.5 rounded-xl text-sm"
              >
                Guardar configuración
              </button>
            </form>

            <div className="mc-holo-panel rounded-3xl p-4">
              <LeaderControlPanel
                currentUserEmail={session?.user?.email || ''}
                leaderEmail={LEAD_ADMIN_EMAIL}
                onSaved={safeRefresh}
              />
            </div>
          </div>
        )}
      </div>

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl('')}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full bg-slate-950 text-white rounded-3xl border border-slate-700 p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase text-[#F2C14E]">
                Vista previa
              </span>
              <button
                type="button"
                onClick={() => setLightboxUrl('')}
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-300 hover:text-rose-200"
              >
                <X className="w-4 h-4" /> Cerrar
              </button>
            </div>
            <img
              src={lightboxUrl}
              alt="Vista previa"
              className="w-full max-h-[75vh] object-contain rounded-2xl bg-slate-900"
            />
          </div>
        </div>
      )}
    </div>
  );
}
