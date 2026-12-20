import React, { useState, useEffect, useCallback } from 'react';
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
  Eye,
  X,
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
    // Ignorar errores de almacenamiento local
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
    // Ignorar errores de almacenamiento local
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

function parseOrderEvidences(ord) {
  const raw = ord?.return_evidence_urls ?? ord?.evidence_urls ?? [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {
      return raw
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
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
          <span className="font-mono text-xs sm:text-sm font-bold text-slate-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
            {passwordValue || 'Sin clave registrada'}
          </span>
          <button
            type="button"
            onClick={handleHide}
            className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition"
          >
            Ocultar
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-slate-500">••••••••</span>
          {!askingPin ? (
            <button
              type="button"
              onClick={handleOpenPin}
              className="px-3 py-1 rounded-lg bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-bold transition"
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
                className="w-24 px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                autoFocus
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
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
                className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 text-xs"
              >
                Cancelar
              </button>
              {error && <span className="text-xs font-bold text-[#D94F4F]">{error}</span>}
            </form>
          )}
        </div>
      )}

      {updatedAt && (
        <p className="text-[11px] text-slate-500">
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
  const [orders, setOrders] = useState([]);
  const [shipmentsByOrder, setShipmentsByOrder] = useState({});
  const [deliveryProofsByCode, setDeliveryProofsByCode] = useState({});
  const [proofCodeInput, setProofCodeInput] = useState('');
  const [proofUrlInput, setProofUrlInput] = useState('');
  const [savingProof, setSavingProof] = useState(false);

  const [confirmationDrafts, setConfirmationDrafts] = useState({});
  const [attemptReasonDrafts, setAttemptReasonDrafts] = useState({});
  const [loadingOrders, setLoadingOrders] = useState(false);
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
        // No bloquear el flujo si la bitácora aún no está disponible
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
      // Queda guardado en localStorage si la columna aún no existe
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
        setMailboxReplyDrafts((prev) => {
          const next = { ...prev };
          data.forEach((m) => {
            if (next[m.id] === undefined && m.admin_reply) {
              next[m.id] = m.admin_reply;
            }
          });
          return next;
        });
        return;
      }
    } catch {
      // Usar respaldo local si la tabla aún no existe
    }
    setMailboxItems(localList);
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
      // Ignorar errores de almacenamiento local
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
    } catch {}
  }, [twoFactorEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_2FA_PIN_KEY, adminPin);
    } catch {}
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
    const [ordRes, addrRes, payRes, favRes, profRes, shipRes, proofsRes] = await Promise.all([
      supabase.from('orders').select('*').order('created_at', { ascending: false }),
      supabase.from('buyer_addresses').select('*').order('created_at', { ascending: false }),
      supabase.from('buyer_payment_methods').select('*').order('created_at', { ascending: false }),
      supabase.from('buyer_favorites').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*'),
      supabase.from('order_shipments').select('*').order('created_at', { ascending: true }),
      supabase.from('delivery_proofs').select('*').order('created_at', { ascending: false }),
    ]);

    const loadedOrders = ordRes.data || [];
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

    const groupedProofs = {};
    (proofsRes.data || []).forEach((pr) => {
      const key = String(pr.order_code || '').trim();
      if (!key) return;
      if (!groupedProofs[key]) groupedProofs[key] = [];
      groupedProofs[key].push(pr);
    });
    setDeliveryProofsByCode(groupedProofs);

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
    }
  }, [isPanelUnlocked, fetchOrdersAndProfiles, fetchSellers, fetchMailbox]);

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
  }, []);

  useEffect(() => {
    if (!reviewProductId || !isPanelUnlocked) return;
    setEditingReviewId(null);
    loadReviewsForProduct(reviewProductId);
  }, [reviewProductId, isPanelUnlocked, loadReviewsForProduct]);

  const uniqueEmails = Array.from(
    new Set(
      [
        ...orders.map((o) => o.buyer_email),
        ...buyerAddresses.map((a) => a.buyer_email),
        ...buyerPayments.map((p) => p.buyer_email),
        ...buyerFavorites.map((f) => f.buyer_email),
        ...buyerProfiles.map((pr) => pr.email),
      ]
        .filter(Boolean)
        .map((e) => e.toLowerCase())
    )
  );

  const activeBuyerFilter = selectedBuyerEmail || uniqueEmails[0] || '';
  const activeBuyerProfile = buyerProfiles.find(
    (pr) => (pr.email || '').toLowerCase() === activeBuyerFilter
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

  const handleRequestHighValueConfirmation = async (ord) => {
    const msg = (
      confirmationDrafts[ord.id] || CONFIRMATION_TEMPLATES[0]
    ).trim();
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
        confirmation_status: 'Pendiente',
        requires_buyer_confirmation: true,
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
              confirmation_status: 'Pendiente',
              requires_buyer_confirmation: true,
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

  const handleSaveDeliveryProof = async (e) => {
    e.preventDefault();
    const code = proofCodeInput.trim();
    const url = proofUrlInput.trim();
    if (!code || !url) {
      setFeedbackMsg('Ingresa el código de pedido (MC-...) y la URL del acta.');
      return;
    }
    setSavingProof(true);
    const { data, error } = await supabase
      .from('delivery_proofs')
      .insert([{ order_code: code, image_url: url, status: 'Enviada' }])
      .select()
      .single();
    setSavingProof(false);
    if (error) {
      setFeedbackMsg('No se pudo guardar el acta: ' + error.message);
      return;
    }
    setDeliveryProofsByCode((prev) => ({
      ...prev,
      [code]: [data, ...(prev[code] || [])],
    }));
    setProofCodeInput('');
    setProofUrlInput('');
    playSoftSound('success');
    setFeedbackMsg(`Acta vinculada al pedido ${code}; ya aparece en Buzón y Actas del comprador.`);
  };

  const handleCreateShipmentForOrder = async (ord, shippingType = 'Envío Col') => {
    const existing = shipmentsByOrder[ord.id] || [];
    const nextIndex = existing.length + 1;
    const nowIso = new Date().toISOString();
    const code = `${ord.order_code || 'PED'}-P${nextIndex}`;
    const subtotal = getOrderTotalCop(ord);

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
      note: `Paquete ${code} (${shippingType}) en Procesando.`,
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
        (pr) => (pr.email || '').toLowerCase() === activeBuyerFilter
      );
      if (exists) {
        return prev.map((pr) =>
          (pr.email || '').toLowerCase() === activeBuyerFilter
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

    if (dbUpdated) {
      setFeedbackMsg(
        shouldBlock
          ? `Usuario ${activeBuyerFilter} bloqueado (${new Date(nowIso).toLocaleString('es-CO')}).`
          : `Bloqueo retirado para ${activeBuyerFilter}.`
      );
    } else {
      setFeedbackMsg(
        shouldBlock
          ? `Usuario ${activeBuyerFilter} marcado como bloqueado en este navegador${
              dbErrorMsg ? ` (ejecuta el SQL en Supabase para sincronizar: ${dbErrorMsg})` : ''
            }.`
          : `Bloqueo retirado para ${activeBuyerFilter} en este navegador.`
      );
    }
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
        ? { ...m, status: nextStatus, admin_reply: replyText || m.admin_reply || null }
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
      // Ignorar si no existe en DB
    }
    playSoftSound('tap');
    setFeedbackMsg(`Aviso marcado como "${nextStatus}" y respuesta sincronizada.`);
  };

  const handleDeleteMailboxItem = async (itemId) => {
    const nextList = mailboxItems.filter((m) => m.id !== itemId);
    setMailboxItems(nextList);
    saveMailboxLocal(nextList);
    try {
      await supabase.from('store_feedback').delete().eq('id', itemId);
    } catch {
      // Ignorar si no existe en DB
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
        selectedGuides: [...current, { id: guide.id, title: guide.title, content: guide.content }],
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
    if (/^\d{4,6}$/.test(cleaned)) {
      setAdminPin(cleaned);
    }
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
        if (publicUrlData?.publicUrl) {
          uploadedUrls.push(publicUrlData.publicUrl);
        }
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
    if (e.dataTransfer?.files?.length) {
      await uploadImageFileList(e.dataTransfer.files);
    }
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
      {
        name: newCategoryName.trim(),
        slug: slugify(newCategoryName.trim()),
      },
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
    if (rev.product_id && rev.product_id !== reviewProductId) {
      setReviewProductId(rev.product_id);
    }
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
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8">
          <h1 className="text-2xl font-extrabold text-[#123B5D]">
            Panel Privado · Market Colombia
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Acceso exclusivo para la cuenta líder y administradores autorizados.
          </p>

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo administrador
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Contraseña</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            {loginError && (
              <p className="text-xs font-semibold text-[#D94F4F] bg-red-50 p-2.5 rounded-xl">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm"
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
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8 space-y-4">
          <div className="flex items-center gap-2 text-[#123B5D]">
            <ShieldCheck className="w-6 h-6" />
            <h1 className="text-xl font-extrabold">Verificación en dos pasos</h1>
          </div>
          <p className="text-xs text-slate-600">
            Sesión iniciada como <strong>{session.user?.email}</strong>. Ingresa tu PIN de
            seguridad para abrir el panel.
          </p>

          <form onSubmit={handleVerifySecondFactor} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                PIN de acceso (4 a 6 dígitos)
              </label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Ingresa tu PIN"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                autoFocus
              />
            </div>

            {pinError && (
              <p className="text-xs font-semibold text-[#D94F4F] bg-red-50 p-2.5 rounded-xl">
                {pinError}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm"
              >
                Verificar y entrar
              </button>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Salir
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const buyerFilteredOrders = orders.filter(
    (o) => (o.buyer_email || '').toLowerCase() === activeBuyerFilter
  );
  const buyerFilteredAddresses = buyerAddresses.filter(
    (a) => (a.buyer_email || '').toLowerCase() === activeBuyerFilter
  );
  const buyerFilteredPayments = buyerPayments.filter(
    (p) => (p.buyer_email || '').toLowerCase() === activeBuyerFilter
  );
  const buyerFilteredFavorites = buyerFavorites
    .filter((f) => (f.buyer_email || '').toLowerCase() === activeBuyerFilter)
    .map((f) => ({
      ...f,
      product: products.find((prod) => prod.id === f.product_id),
    }));

  const returnOrders = orders.filter((o) => Boolean(o.return_status));
  const filteredReturnOrders = returnOrders.filter((o) => {
    const st = String(o.return_status || '').toLowerCase();
    if (returnFilter === 'refund') return st.includes('reembolso');
    if (returnFilter === 'return') return !st.includes('reembolso');
    if (returnFilter === 'evidence') return parseOrderEvidences(o).length > 0;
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

  const previewDraftProduct = {
    ...productForm,
    images: activeFormImages,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <style>{`
        @keyframes mcAdminFade {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .mc-admin-enter { animation: mcAdminFade 0.28s ease-out both; }
        .mc-admin-lift { transition: transform 0.2s ease, box-shadow 0.2s ease; }
        .mc-admin-lift:hover { transform: translateY(-2px); box-shadow: 0 14px 30px -18px rgba(9,31,51,0.35); }
      `}</style>

      {/* Cabecera rediseñada */}
      <div className="relative overflow-hidden bg-gradient-to-r from-[#071B2C] via-[#123B5D] to-[#1B5C8E] text-white rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-xl border border-white/10">
        <div className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#F2C14E]/15 blur-2xl" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#F2C14E] font-bold bg-white/10 px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            Administración Privada {isLeadAdmin ? '· Cuenta Líder' : '· Admin Autorizado'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">
            Panel de Control · Market Colombia
          </h1>
          <p className="text-xs text-slate-200 mt-0.5">Sesión: {session.user?.email}</p>
        </div>

        <button
          onClick={handleAdminLogout}
          className="relative z-10 inline-flex items-center gap-2 bg-white/12 hover:bg-white/22 border border-white/20 px-4 py-2.5 rounded-xl text-xs font-bold transition"
        >
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </div>

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2 mt-6 mb-6">
        {[
          { id: 'orders', label: `Novedades y Pedidos (${orders.length})`, icon: Bell },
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
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setFeedbackMsg('');
                playSoftSound('tap');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                activeTab === tab.id
                  ? 'bg-[#123B5D] text-white shadow-md -translate-y-0.5'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {feedbackMsg && (
        <div className="mc-admin-enter mb-6 bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-2xl text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      <div key={activeTab} className="mc-admin-enter">
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-slate-900">
                Centro de Novedades — Pedidos recibidos
              </h2>
              <button
                onClick={fetchOrdersAndProfiles}
                className="text-xs font-bold bg-white border border-slate-300 px-3 py-1.5 rounded-xl hover:bg-slate-50"
              >
                Actualizar lista
              </button>
            </div>

            {/* Conexión de actas de entrega hacia ProfilePage -> Buzón y Actas */}
            <form
              onSubmit={handleSaveDeliveryProof}
              className="bg-gradient-to-r from-sky-50 via-white to-amber-50 rounded-3xl border border-sky-200 p-4 sm:p-5 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-3">
                <label className="block text-[11px] font-extrabold uppercase text-[#123B5D] mb-1">
                  Código de pedido (Acta)
                </label>
                <input
                  type="text"
                  value={proofCodeInput}
                  onChange={(e) => setProofCodeInput(e.target.value)}
                  placeholder="Ej: MC-1042"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                />
              </div>
              <div className="md:col-span-6">
                <label className="block text-[11px] font-extrabold uppercase text-[#123B5D] mb-1">
                  URL de imagen del acta de entrega
                </label>
                <input
                  type="url"
                  value={proofUrlInput}
                  onChange={(e) => setProofUrlInput(e.target.value)}
                  placeholder="https://.../acta-entrega.jpg"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={savingProof}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
                >
                  {savingProof ? 'Enviando...' : 'Enviar acta al comprador'}
                </button>
              </div>
            </form>

            {loadingOrders ? (
              <p className="text-sm text-slate-500">Cargando pedidos...</p>
            ) : orders.length === 0 ? (
              <div className="bg-white p-10 rounded-3xl border border-slate-200 text-center text-slate-500">
                Aún no han llegado pedidos. Cuando alguien compre en la tienda, aparecerán aquí con
                todos sus datos completos.
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((ord) => {
                  const totalCop = getOrderTotalCop(ord);
                  const isHighValue =
                    Boolean(ord.high_value_risk) || totalCop > HIGH_VALUE_THRESHOLD_COP;
                  const orderShipments = shipmentsByOrder[ord.id] || [];
                  const orderProofs =
                    deliveryProofsByCode[String(ord.order_code || '').trim()] || [];
                  const evidences = parseOrderEvidences(ord);
                  const orderElapsedHours = getProcessingElapsedHours(
                    ord.processing_started_at || ord.created_at
                  );
                  const isOrderSlaAlert =
                    ord.status === 'Procesando' && orderElapsedHours >= SLA_PROCESSING_HOURS;

                  return (
                    <div
                      key={ord.id}
                      className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4 mc-admin-lift"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="bg-[#123B5D] text-[#F2C14E] text-xs font-black px-3 py-1 rounded-full">
                            ID: {ord.order_code}
                          </span>
                          <span className="text-xs text-slate-500">
                            {new Date(ord.created_at).toLocaleString('es-CO')}
                          </span>
                          {isHighValue && (
                            <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-950 border border-amber-300 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                              Interno: &gt; $500.000 COP
                            </span>
                          )}
                          {evidences.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('returns')}
                              className="inline-flex items-center gap-1 bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full"
                            >
                              <ImageIcon className="w-3 h-3" /> {evidences.length} evidencia(s)
                            </button>
                          )}
                          {isOrderSlaAlert && (
                            <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-800 border border-rose-300 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                              <Clock className="w-3.5 h-3.5" />
                              SLA Procesando ({Math.floor(orderElapsedHours)} h)
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="text-xs font-bold text-slate-600">Estado:</label>
                          <select
                            value={ord.status}
                            onChange={(e) => handleUpdateOrderStatus(ord.id, e.target.value)}
                            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold bg-slate-50"
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
                        <div className="p-3 rounded-xl bg-slate-50">
                          <span className="text-[11px] font-bold uppercase text-slate-400 block">
                            Cuenta Google / Gmail
                          </span>
                          <p className="font-bold text-slate-900 break-all">{ord.buyer_email}</p>
                          {ord.buyer_name && (
                            <p className="text-xs text-slate-600">{ord.buyer_name}</p>
                          )}
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50">
                          <span className="text-[11px] font-bold uppercase text-slate-400 block">
                            Producto y Modelo
                          </span>
                          <p className="font-bold text-slate-900">{ord.product_name}</p>
                          <p className="text-xs text-slate-600">
                            Modelo/Variante: <strong>{ord.selected_variant || 'Único'}</strong> ·
                            Cant: {ord.quantity} · Vendedor: {ord.seller_name}
                          </p>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50">
                          <span className="text-[11px] font-bold uppercase text-slate-400 block">
                            Envío y Pago
                          </span>
                          <p className="font-bold text-[#123B5D]">
                            {ord.shipping_type} · {formatCOP(totalCop)}
                          </p>
                          <p className="text-xs text-slate-800 mt-0.5">
                            Pago: <strong>{ord.payment_method}</strong>
                            {ord.card_reference ? ` · Ref/Tarjeta: ${ord.card_reference}` : ''}
                          </p>
                        </div>

                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 md:col-span-2 lg:col-span-3">
                          <span className="text-[11px] font-bold uppercase text-amber-800 block">
                            Dirección de entrega completa
                          </span>
                          <p className="font-bold text-slate-900">{ord.delivery_address}</p>
                          {ord.delivery_notes && (
                            <p className="text-xs text-slate-700 mt-1">
                              <strong>Notas del comprador:</strong> {ord.delivery_notes}
                            </p>
                          )}
                        </div>
                      </div>

                      {orderProofs.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-extrabold text-emerald-800">Actas vinculadas:</span>
                          {orderProofs.map((pr) => (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() => setLightboxUrl(pr.image_url)}
                              className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-900 px-2.5 py-1 rounded-lg font-bold"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {pr.viewed_at ? 'Vista por comprador' : pr.status || 'Enviada'}
                            </button>
                          ))}
                        </div>
                      )}

                      {isHighValue && (
                        <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-amber-950">
                              Solicitud de confirmación al cliente (uso interno: supera $500.000 COP)
                            </span>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-amber-300 text-amber-900">
                              Respuesta cliente:{' '}
                              {ord.confirmation_status || ord.buyer_confirmation_status || 'not_needed'}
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
                                className="text-[11px] font-bold bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 px-2.5 py-1 rounded-lg"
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
                              className="flex-1 rounded-xl border border-amber-300 px-3 py-2 text-xs bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleRequestHighValueConfirmation(ord)}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-extrabold shrink-0"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Solicitar confirmación
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-extrabold uppercase text-[#123B5D] flex items-center gap-1.5">
                            <Truck className="w-4 h-4" /> Paquetes / sub-envíos ({orderShipments.length})
                          </h3>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCreateShipmentForOrder(ord, 'Envío Col')}
                              className="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-[#123B5D]"
                            >
                              + Paquete Envío Col
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCreateShipmentForOrder(ord, 'Envío International')
                              }
                              className="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-[#123B5D]"
                            >
                              + Paquete International
                            </button>
                          </div>
                        </div>

                        {orderShipments.length === 0 ? (
                          <p className="text-xs text-slate-500">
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

                              return (
                                <div
                                  key={sh.id}
                                  className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-extrabold text-[#123B5D]">
                                        {sh.shipment_code}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                                        {sh.shipping_type}
                                      </span>
                                      {sh.stock_deducted_at && (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                                          Stock descontado (1x)
                                        </span>
                                      )}
                                      {slaAlert && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[11px]">
                                          SLA {Math.floor(hours)} h en Procesando
                                        </span>
                                      )}
                                      {lockedForSecondary && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-bold text-[11px]">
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
                                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold bg-slate-50 disabled:opacity-60"
                                    >
                                      {SHIPMENT_STATUS_OPTIONS.map((st) => (
                                        <option key={st} value={st}>
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                    <div className="text-[11px] text-slate-600">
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
                                          className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] bg-white disabled:opacity-60"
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
                                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[11px] font-bold"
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold text-slate-900 mr-2">
                  Solicitudes de Devoluciones y Reembolsos
                </h2>
                {[
                  { id: 'all', label: `Todas (${returnOrders.length})` },
                  { id: 'return', label: 'Devoluciones' },
                  { id: 'refund', label: 'Reembolsos' },
                  { id: 'evidence', label: 'Con evidencias' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReturnFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                      returnFilter === f.id
                        ? 'bg-[#123B5D] text-white border-[#123B5D]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                onClick={fetchOrdersAndProfiles}
                className="text-xs font-bold bg-white border border-slate-300 px-3 py-1.5 rounded-xl hover:bg-slate-50"
              >
                Actualizar solicitudes
              </button>
            </div>

            {filteredReturnOrders.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                No hay solicitudes de devolución o reembolso en este filtro.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredReturnOrders.map((ord) => {
                  const draft = returnDrafts[ord.id] || {
                    return_status: ord.return_status,
                    return_admin_note: ord.return_admin_note || '',
                  };
                  const evidences = parseOrderEvidences(ord);
                  return (
                    <div
                      key={ord.id}
                      className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 mc-admin-lift"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <span className="bg-[#123B5D] text-[#F2C14E] text-xs font-black px-3 py-1 rounded-full">
                            {ord.order_code}
                          </span>
                          <span className="ml-2 font-bold text-sm text-slate-900">
                            {ord.product_name} ({formatCOP(ord.product_price)})
                          </span>
                        </div>
                        <span className="text-xs text-slate-500">
                          Comprador: <strong>{ord.buyer_email}</strong>
                        </span>
                      </div>

                      <div className="text-xs sm:text-sm space-y-1 bg-slate-50 p-4 rounded-2xl">
                        <p>
                          <strong>Motivo del comprador:</strong> {ord.return_reason || 'No indicado'}
                        </p>
                        {ord.return_notes && (
                          <p>
                            <strong>Detalle adicional:</strong> {ord.return_notes}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4" /> Evidencias adjuntas por el comprador ({evidences.length})
                        </p>
                        {evidences.length === 0 ? (
                          <p className="text-xs text-slate-400 italic">Sin evidencias adjuntas.</p>
                        ) : (
                          <div className="flex flex-wrap gap-2.5">
                            {evidences.map((url, i) => (
                              <button
                                key={`${ord.id}_ev_${i}`}
                                type="button"
                                onClick={() => setLightboxUrl(url)}
                                className="w-24 h-24 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-xs hover:scale-105 transition"
                              >
                                <img src={url} alt={`Evidencia ${i + 1}`} className="w-full h-full object-cover" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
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
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-white"
                          >
                            {RETURN_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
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
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSaveReturnDecision(ord.id)}
                          className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs"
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
            <div className="lg:col-span-4 bg-white/95 rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3 h-fit">
              <h2 className="text-base font-extrabold text-[#123B5D]">
                Compradores registrados ({uniqueEmails.length})
              </h2>
              {uniqueEmails.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Aún no hay actividad de compradores en pedidos, direcciones o favoritos.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {uniqueEmails.map((em) => {
                    const prof = buyerProfiles.find(
                      (pr) => (pr.email || '').toLowerCase() === em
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
                            ? 'bg-gradient-to-r from-[#091F33] to-[#1D5A8A] text-white shadow'
                            : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">{em}</span>
                        {blockedRow && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 font-extrabold ${
                              activeBuyerFilter === em
                                ? 'bg-red-500 text-white'
                                : 'bg-red-100 text-[#D94F4F]'
                            }`}
                          >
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
                <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  Selecciona un comprador para ver toda su información.
                </div>
              ) : (
                <>
                  <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-slate-400">
                          Perfil inspeccionado
                        </span>
                        <h3 className="text-lg font-extrabold text-[#123B5D] break-all">
                          {activeBuyerFilter}
                        </h3>
                        {activeBuyerProfile?.full_name && (
                          <p className="text-xs font-semibold text-slate-700 mt-0.5">
                            Nombre: {activeBuyerProfile.full_name}
                          </p>
                        )}
                        <p className="text-xs text-slate-500 mt-1">
                          {buyerFilteredOrders.length} pedidos · {buyerFilteredAddresses.length}{' '}
                          direcciones · {buyerFilteredPayments.length} preferencias de pago ·{' '}
                          {buyerFilteredFavorites.length} favoritos
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2.5 text-[11px] text-slate-600">
                          <div className="bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                            <span className="font-bold text-slate-400 uppercase block">
                              Cuenta creada
                            </span>
                            <span className="font-semibold text-slate-800">
                              {activeBuyerProfile?.created_at
                                ? new Date(activeBuyerProfile.created_at).toLocaleString('es-CO')
                                : 'Sin registro'}
                            </span>
                          </div>
                          <div className="bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                            <span className="font-bold text-slate-400 uppercase block">
                              Último inicio de sesión
                            </span>
                            <span className="font-semibold text-slate-800">
                              {activeBuyerProfile?.last_login_at
                                ? new Date(activeBuyerProfile.last_login_at).toLocaleString('es-CO')
                                : 'Sin registro'}
                            </span>
                          </div>
                          <div className="bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                            <span className="font-bold text-slate-400 uppercase block">
                              Última conexión
                            </span>
                            <span className="font-semibold text-slate-800">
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] disabled:opacity-50 text-white text-xs font-extrabold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {generatingSupportLink
                            ? 'Generando enlace...'
                            : 'Abrir cuenta (enlace temporal)'}
                        </button>

                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full border ${
                            isActiveBuyerBlocked
                              ? 'bg-red-50 text-[#D94F4F] border-red-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isActiveBuyerBlocked ? 'Cuenta bloqueada' : 'Cuenta activa'}
                        </span>
                      </div>
                    </div>

                    {lastSupportLink && (
                      <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-600 font-semibold">
                          Enlace de un solo uso listo:
                        </span>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(lastSupportLink)}
                          className="px-3 py-1 rounded-lg bg-white border border-slate-300 font-bold text-[#123B5D] hover:bg-slate-100"
                        >
                          Copiar enlace
                        </button>
                      </div>
                    )}

                    <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-extrabold text-xs uppercase text-[#123B5D] flex items-center gap-1.5">
                          <Monitor className="w-4 h-4" /> Telemetría y dispositivo (español)
                        </h4>
                        <span className="text-[11px] text-slate-500">
                          {activeBuyerProfile?.telemetry_updated_at
                            ? `Actualizado: ${new Date(
                                activeBuyerProfile.telemetry_updated_at
                              ).toLocaleString('es-CO')}`
                            : 'Sin telemetría registrada aún'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div className="bg-white px-3 py-2 rounded-xl border border-sky-100">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Dispositivo / Navegador
                          </span>
                          <span className="font-bold text-slate-800">
                            {activeBuyerProfile?.last_device_summary || 'No registrado'}
                          </span>
                        </div>

                        <div className="bg-white px-3 py-2 rounded-xl border border-sky-100">
                          <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                            <Globe className="w-3 h-3" /> Ubicación aproximada
                          </span>
                          <span className="font-bold text-slate-800">
                            {activeBuyerProfile?.last_country_city || 'No registrada'}
                          </span>
                        </div>

                        <div className="bg-white px-3 py-2 rounded-xl border border-sky-100">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            IP de red
                          </span>
                          <span className="font-mono font-bold text-slate-800">
                            {activeBuyerProfile?.last_ip || 'No registrada'}
                          </span>
                        </div>
                      </div>

                      {activeBuyerProfile?.last_user_agent && (
                        <p className="text-[11px] text-slate-600 bg-white/80 px-3 py-1.5 rounded-xl border border-sky-100 break-all">
                          <strong>User-Agent:</strong> {activeBuyerProfile.last_user_agent}
                        </p>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200 space-y-3">
                      <h4 className="font-extrabold text-xs uppercase text-[#123B5D] flex items-center gap-1.5">
                        <Ban className="w-4 h-4 text-[#D94F4F]" /> Bloqueo por infracción (motivo y fecha)
                      </h4>

                      {isActiveBuyerBlocked && (
                        <div className="bg-white p-3 rounded-xl border border-red-200 text-xs space-y-1">
                          <p className="font-extrabold text-[#D94F4F]">
                            Bloqueado desde:{' '}
                            {activeBlockedAt
                              ? new Date(activeBlockedAt).toLocaleString('es-CO')
                              : 'Fecha registrada'}
                          </p>
                          <p className="text-slate-700">
                            <strong>Motivo:</strong> {activeBlockedReason || 'Infracción registrada'}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Motivo de infracción o fraude (obligatorio para bloquear)..."
                          value={blockReasonInput}
                          onChange={(e) => setBlockReasonInput(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                        />
                        {!isActiveBuyerBlocked ? (
                          <button
                            type="button"
                            disabled={savingUserBlock}
                            onClick={() => handleToggleUserBlock(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94F4F] hover:bg-red-700 disabled:opacity-50 text-white text-xs font-extrabold shrink-0"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            {savingUserBlock ? 'Bloqueando...' : 'Bloquear usuario'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={savingUserBlock}
                            onClick={() => handleToggleUserBlock(false)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shrink-0"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            {savingUserBlock ? 'Desbloqueando...' : 'Desbloquear usuario'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <h4 className="font-extrabold text-xs uppercase text-slate-600 mb-2 flex items-center gap-1.5">
                        <KeyRound className="w-4 h-4 text-[#123B5D]" /> Clave de acceso del cliente
                      </h4>
                      <ClientPasswordCell
                        passwordValue={activeBuyerProfile?.client_access_key}
                        updatedAt={activeBuyerProfile?.password_updated_at}
                        activePin={adminPin}
                      />
                    </div>
                  </div>

                  <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
                    <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#123B5D]" /> Direcciones guardadas
                    </h4>
                    {buyerFilteredAddresses.length === 0 ? (
                      <p className="text-xs text-slate-500">Sin direcciones guardadas.</p>
                    ) : (
                      buyerFilteredAddresses.map((a) => (
                        <div key={a.id} className="bg-slate-50 p-3 rounded-2xl text-xs">
                          <p className="font-bold text-slate-900">
                            {a.label} {a.is_default ? '(Predeterminada)' : ''} — {a.address_line}
                          </p>
                          {a.city_department && (
                            <p className="text-slate-600">{a.city_department}</p>
                          )}
                          {a.phone && <p className="text-slate-500">Tel: {a.phone}</p>}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
                    <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#123B5D]" /> Preferencias de pago
                    </h4>
                    {buyerFilteredPayments.length === 0 ? (
                      <p className="text-xs text-slate-500">Sin preferencias de pago guardadas.</p>
                    ) : (
                      buyerFilteredPayments.map((pm) => (
                        <div key={pm.id} className="bg-slate-50 p-3 rounded-2xl text-xs">
                          <p className="font-bold text-slate-900">
                            {pm.method_type} · {pm.alias}
                          </p>
                          {pm.reference_hint && (
                            <p className="text-slate-600">{pm.reference_hint}</p>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
                    <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                      <Heart className="w-4 h-4 text-[#D94F4F]" /> Favoritos guardados
                    </h4>
                    {buyerFilteredFavorites.length === 0 ? (
                      <p className="text-xs text-slate-500">Sin productos favoritos.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {buyerFilteredFavorites.map((f) => (
                          <span
                            key={f.id}
                            className="text-xs font-bold bg-red-50 text-slate-800 border border-red-200 px-3 py-1.5 rounded-xl"
                          >
                            {f.product?.title || f.product_id}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
                    <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                      <Package className="w-4 h-4 text-[#123B5D]" /> Historial de pedidos
                    </h4>
                    {buyerFilteredOrders.length === 0 ? (
                      <p className="text-xs text-slate-500">Sin pedidos registrados.</p>
                    ) : (
                      buyerFilteredOrders.map((o) => (
                        <div
                          key={o.id}
                          className="bg-slate-50 p-3.5 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <p className="font-extrabold text-slate-900">
                              {o.order_code} · {o.product_name} ({formatCOP(o.product_price)})
                            </p>
                            <p className="text-slate-600">
                              Estado: <strong>{o.status}</strong> · Entrega: {o.delivery_address}
                            </p>
                            {o.return_status && (
                              <p className="text-amber-800 font-semibold mt-0.5">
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
                      placeholder="Ej: 120000 (solo si está en oferta)"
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
                        Imágenes del producto * (elige subir archivo o URL directa)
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
                          className={`px-3 py-1 rounded-lg transition ${
                            productForm.imageMode === 'upload'
                              ? 'bg-[#123B5D] text-white'
                              : 'text-slate-600 hover:bg-slate-100'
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
                          className={`px-3 py-1 rounded-lg transition ${
                            productForm.imageMode === 'url'
                              ? 'bg-[#123B5D] text-white'
                              : 'text-slate-600 hover:bg-slate-100'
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
                        <Upload
                          className={`w-6 h-6 mx-auto ${
                            isDraggingImages ? 'text-sky-600' : 'text-[#123B5D]'
                          }`}
                        />
                        <p className="text-xs font-bold text-slate-800">
                          {isDraggingImages
                            ? 'Suelta tus imágenes aquí para adjuntarlas'
                            : 'Arrastra y suelta tus fotos aquí o selecciona desde tu dispositivo'}
                        </p>
                        <label className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer hover:bg-[#0C2942]">
                          <span>
                            {uploadingImages ? 'Subiendo fotos...' : 'Seleccionar fotos'}
                          </span>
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
                                key={i}
                                className="relative w-16 h-16 rounded-lg overflow-hidden border bg-slate-100"
                              >
                                <img src={url} alt="" className="w-full h-full object-cover" />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProductForm({
                                      ...productForm,
                                      images: productForm.images.filter((_, idx) => idx !== i),
                                    })
                                  }
                                  className="absolute top-0 right-0 bg-red-600 text-white text-[10px] px-1"
                                >
                                  X
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <textarea
                          rows="3"
                          placeholder="Pega uno o varios enlaces directos de imagen (uno por línea, ej: https://.../foto.jpg)"
                          value={productForm.imageUrlsText}
                          onChange={(e) =>
                            setProductForm({ ...productForm, imageUrlsText: e.target.value })
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                        />
                        {previewUrlList.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {previewUrlList.map((url, idx) => (
                              <img
                                key={idx}
                                src={url}
                                alt=""
                                className="w-14 h-14 rounded-lg object-cover border bg-slate-100"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                        <Video className="w-4 h-4 text-[#123B5D]" />
                        Video del producto (opcional — máximo 1 video, recomendado hasta 30 s)
                      </label>
                      {productForm.video_url && (
                        <button
                          type="button"
                          onClick={() => setProductForm({ ...productForm, video_url: '' })}
                          className="text-xs font-bold text-[#D94F4F] hover:underline"
                        >
                          Quitar video
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      placeholder="Enlace directo (.mp4 / .webm) o enlace de YouTube"
                      value={productForm.video_url}
                      onChange={(e) =>
                        setProductForm({ ...productForm, video_url: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                    />
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                          <Layers className="w-4 h-4" />
                          Casillas personalizadas de este producto (opcionales)
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddCustomSpecRow}
                        className="inline-flex items-center gap-1 bg-[#123B5D] text-white text-xs font-bold px-3 py-1.5 rounded-xl hover:bg-[#0C2942]"
                      >
                        <Plus className="w-3.5 h-3.5" /> Agregar casilla
                      </button>
                    </div>

                    {productForm.customSpecs.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        Sin casillas extra en este producto. Puedes agregar las que quieras.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {productForm.customSpecs.map((row, index) => (
                          <div
                            key={index}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-slate-200"
                          >
                            <input
                              type="text"
                              placeholder="Nombre (ej: Voltaje, Material)"
                              value={row.label}
                              onChange={(e) =>
                                handleUpdateCustomSpecRow(index, 'label', e.target.value)
                              }
                              className="sm:col-span-5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="Valor (ej: 110 V, Aluminio)"
                              value={row.value}
                              onChange={(e) =>
                                handleUpdateCustomSpecRow(index, 'value', e.target.value)
                              }
                              className="sm:col-span-6 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomSpecRow(index)}
                              className="sm:col-span-1 flex justify-center p-1.5 rounded-lg bg-red-50 text-[#D94F4F] hover:bg-red-100"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2 space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Modelos / colores (opcional, separados por coma)
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: Negro, Verde, Azul"
                        value={productForm.variantsText}
                        onChange={(e) =>
                          setProductForm({ ...productForm, variantsText: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    {activeVariantLabels.length > 0 && activeFormImages.length > 0 && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                        <p className="text-xs font-extrabold text-[#123B5D]">
                          Foto por modelo (opcional)
                        </p>
                        <div className="space-y-2">
                          {activeVariantLabels.map((vLabel) => (
                            <div
                              key={vLabel}
                              className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-xl border border-slate-200"
                            >
                              <span className="text-xs font-bold text-slate-800">{vLabel}</span>
                              <select
                                value={productForm.modelImages?.[vLabel] || ''}
                                onChange={(e) => handleSetModelImage(vLabel, e.target.value)}
                                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs bg-white"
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
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Submodelos o tallas (opcional, separados por coma)
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: S, M, L, XL"
                        value={productForm.submodelsText}
                        onChange={(e) =>
                          setProductForm({ ...productForm, submodelsText: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4" /> Mis guías guardadas
                      </span>
                      {guideDraftId && (
                        <button
                          type="button"
                          onClick={() => {
                            setGuideDraftId(null);
                            setGuideDraftTitle('');
                            setGuideDraftContent('');
                          }}
                          className="text-xs font-bold text-slate-600 hover:underline"
                        >
                          Cancelar edición de guía
                        </button>
                      )}
                    </div>

                    {guidesLibrary.length > 0 && (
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
                                className="p-0.5 rounded"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteGuideFromLibrary(guide.id)}
                                className="p-0.5 rounded text-[#D94F4F]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                      <input
                        type="text"
                        placeholder="Nombre de la guía"
                        value={guideDraftTitle}
                        onChange={(e) => setGuideDraftTitle(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                      <textarea
                        rows="3"
                        placeholder="Información de la guía..."
                        value={guideDraftContent}
                        onChange={(e) => setGuideDraftContent(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleSaveGuideToLibrary}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-xl"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {guideDraftId ? 'Guardar cambios de la guía' : 'Guardar guía en biblioteca'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Marca</label>
                    <input
                      type="text"
                      value={productForm.brand}
                      onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Medidas</label>
                    <input
                      type="text"
                      value={productForm.dimensions}
                      onChange={(e) =>
                        setProductForm({ ...productForm, dimensions: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Especificaciones técnicas
                    </label>
                    <textarea
                      rows="2"
                      value={productForm.specifications}
                      onChange={(e) =>
                        setProductForm({ ...productForm, specifications: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Descripción general
                    </label>
                    <textarea
                      rows="3"
                      value={productForm.description}
                      onChange={(e) =>
                        setProductForm({ ...productForm, description: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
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
              <h2 className="text-lg font-extrabold text-slate-900">
                Catálogo actual ({products.length})
              </h2>
              {products.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3 shadow-sm mc-admin-lift"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={
                        p.images?.[0] ||
                        'https://placehold.co/100x100/e2e8f0/123B5D?text=MC'
                      }
                      alt=""
                      className="w-14 h-14 rounded-xl object-cover shrink-0 bg-slate-100"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">{p.title}</p>
                      <p className="text-xs font-extrabold text-[#123B5D]">
                        {formatCOP(p.price)} · {p.shipping_type}
                      </p>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                        <Store className="w-3 h-3" /> {p.seller_name} · Stock: {p.stock_quantity}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleDuplicateAsOtherSeller(p)}
                      className="p-2 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleEditProduct(p)}
                      className="p-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteProduct(p.id)}
                      className="p-2 rounded-lg bg-red-50 text-[#D94F4F] hover:bg-red-100"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'sellers' && <SellerProfilePanel onSellersChanged={fetchSellers} />}

        {activeTab === 'reviews' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <form
              onSubmit={handleSaveReview}
              className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
            >
              <div className="flex items-center justify-between gap-2 border-b pb-3">
                <h2 className="text-lg font-extrabold text-[#123B5D]">
                  {editingReviewId ? 'Editar reseña existente' : 'Agregar y moderar reseñas'}
                </h2>
                {editingReviewId && (
                  <button
                    type="button"
                    onClick={resetReviewForm}
                    className="text-xs text-[#D94F4F] font-bold hover:underline"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Producto</label>
                <select
                  value={reviewProductId}
                  onChange={(e) => setReviewProductId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.seller_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre del comprador *
                  </label>
                  <input
                    type="text"
                    required
                    value={reviewAuthor}
                    onChange={(e) => setReviewAuthor(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Estrellas (1 a 5)
                  </label>
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} estrellas
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Etiqueta</label>
                  <select
                    value={reviewBadge}
                    onChange={(e) => setReviewBadge(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Compra verificada">Compra verificada</option>
                    <option value="Compra verificada · Devolución">
                      Compra verificada · Devolución
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Fecha</label>
                <input
                  type="date"
                  value={reviewDate}
                  onChange={(e) => setReviewDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Comentario *</label>
                <textarea
                  rows="3"
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-[#123B5D] cursor-pointer">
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
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">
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
                    placeholder="Agregar enlace de referencia (opcional)"
                    value={reviewExtraLink}
                    onChange={(e) => setReviewExtraLink(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddAdminReviewLink}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-xs font-bold text-slate-800"
                  >
                    <Link2 className="w-3.5 h-3.5" /> Añadir
                  </button>
                </div>

                {reviewAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {reviewAttachments.map((att, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white border border-slate-200 px-2.5 py-1 rounded-lg"
                      >
                        <span className="truncate max-w-[160px]">{att.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setReviewAttachments((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[#D94F4F] font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={savingReview}
                className="w-full py-3 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] disabled:opacity-50 text-white font-extrabold text-sm"
              >
                {savingReview
                  ? 'Guardando reseña...'
                  : editingReviewId
                  ? 'Guardar cambios de la reseña'
                  : 'Publicar reseña'}
              </button>
            </form>

            <div className="space-y-3">
              <h2 className="text-lg font-extrabold text-slate-900">
                Reseñas de este producto ({productReviewsList.length})
              </h2>
              {productReviewsList.map((r) => {
                const atts = parseReviewAttachments(r);
                const isBeingEdited = editingReviewId === r.id;
                return (
                  <div
                    key={r.id}
                    className={`bg-white rounded-2xl border p-4 flex items-start justify-between gap-3 ${
                      isBeingEdited ? 'border-[#123B5D] ring-2 ring-[#123B5D]/20' : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm text-slate-900">
                          {r.author_name} · {r.rating} ★ ({r.review_date})
                        </p>
                        {r.badge_label && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {r.badge_label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">{r.comment}</p>
                      {atts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {atts.map((att, idx) =>
                            att.type === 'image' ? (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setLightboxUrl(att.url)}
                                className="w-12 h-12 rounded-lg overflow-hidden border bg-slate-50"
                              >
                                <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
                              </button>
                            ) : (
                              <a
                                key={idx}
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#123B5D] bg-slate-100 px-2 py-1 rounded-lg"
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
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReview(r.id)}
                        className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#D94F4F]"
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold text-slate-900">
                Buzón de sugerencias y avisos ({filteredMailboxItems.length}/{mailboxItems.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={mailboxSearch}
                  onChange={(e) => setMailboxSearch(e.target.value)}
                  placeholder="Buscar por asunto, correo, tipo o mensaje..."
                  className="w-60 rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={fetchMailbox}
                  className="text-xs font-bold bg-white border border-slate-300 px-3 py-1.5 rounded-xl hover:bg-slate-50"
                >
                  Actualizar buzón
                </button>
              </div>
            </div>

            {filteredMailboxItems.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Aún no hay sugerencias ni avisos en el buzón.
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
                      className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 mc-admin-lift"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-100 text-[#123B5D]">
                              {m.kind || 'Sugerencia'}
                            </span>
                            <span className="text-xs font-bold text-slate-900">{senderLabel}</span>
                            {emailLabel && (
                              <span className="text-xs text-slate-500">({emailLabel})</span>
                            )}
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                m.status === 'Resuelto'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {m.status || 'Nuevo'}
                            </span>
                          </div>
                          <p className="text-sm font-extrabold text-[#123B5D] pt-1">
                            Asunto: {subjectText}
                          </p>
                          <p className="text-sm text-slate-700">{m.message}</p>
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
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                          >
                            {m.status === 'Resuelto' ? 'Marcar nuevo' : 'Marcar resuelto'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMailboxItem(m.id)}
                            className="p-2 rounded-lg bg-red-50 text-[#D94F4F] hover:bg-red-100"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={mailboxReplyDrafts[m.id] ?? m.admin_reply ?? ''}
                          onChange={(e) =>
                            setMailboxReplyDrafts((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          placeholder="Respuesta oficial para el comprador (visible en su perfil)..."
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-slate-50 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateMailboxStatus(m.id, 'Resuelto')}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-extrabold"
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
          <div className="max-w-xl bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
            <h2 className="text-lg font-extrabold text-[#123B5D]">Gestionar categorías</h2>
            <form onSubmit={handleCreateCategory} className="flex gap-2">
              <input
                type="text"
                placeholder="Nueva categoría"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="bg-[#123B5D] text-white font-bold px-4 py-2 rounded-xl text-sm inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Crear
              </button>
            </form>
            <div className="divide-y">
              {categories.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-800">{c.name}</span>
                  <button
                    onClick={() => handleDeleteCategory(c.id)}
                    className="text-xs text-[#D94F4F] hover:underline"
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
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-3">
              <h2 className="text-lg font-extrabold text-[#123B5D] flex items-center gap-2">
                <Volume2 className="w-5 h-5" /> Sonidos interactivos suaves
              </h2>
              <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Activar sonidos suaves en acciones clave
                  </p>
                  <p className="text-xs text-slate-500">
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

            <SoundSettingsPanel initialSoundsMap={customSoundsMap} onSaved={safeRefresh} />

            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#123B5D]">
                  Administradores y Doble Barrera
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cuenta líder fija: <strong>{LEAD_ADMIN_EMAIL}</strong>.
                </p>
              </div>

              <form onSubmit={handleUpdatePinAnd2FA} className="space-y-3 border-b pb-5">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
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
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      PIN actual o nuevo (4 a 6 dígitos)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={newPinInput}
                      disabled={!isLeadAdmin}
                      onChange={(e) => setNewPinInput(e.target.value)}
                      className="w-40 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!isLeadAdmin}
                    className="bg-[#123B5D] disabled:opacity-50 text-white font-extrabold px-4 py-2 rounded-xl text-xs"
                  >
                    Guardar PIN / 2FA
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Correos administradores adicionales
                </h3>
                <form onSubmit={handleAddExtraAdmin} className="flex gap-2">
                  <input
                    type="email"
                    placeholder="correo@ejemplo.com"
                    value={newAdminEmail}
                    disabled={!isLeadAdmin}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={!isLeadAdmin}
                    className="bg-emerald-600 disabled:opacity-50 text-white font-extrabold px-4 py-2 rounded-xl text-xs"
                  >
                    Agregar correo
                  </button>
                </form>

                {extraAdmins.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No hay correos adicionales agregados todavía.
                  </p>
                ) : (
                  <div className="divide-y">
                    {extraAdmins.map((em) => (
                      <div key={em} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{em}</span>
                        {isLeadAdmin && (
                          <button
                            type="button"
                            onClick={() => handleRemoveExtraAdmin(em)}
                            className="text-[#D94F4F] font-bold hover:underline"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <form
              onSubmit={handleSaveSettings}
              className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
            >
              <h2 className="text-lg font-extrabold text-[#123B5D]">
                Identidad y correo de contacto
              </h2>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre de la tienda
                </label>
                <input
                  type="text"
                  value={settingsForm.store_name}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, store_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Eslogan</label>
                <input
                  type="text"
                  value={settingsForm.slogan}
                  onChange={(e) => setSettingsForm({ ...settingsForm, slogan: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Sub-eslogan</label>
                <input
                  type="text"
                  value={settingsForm.sub_slogan}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, sub_slogan: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Correo oficial de contacto
                </label>
                <input
                  type="email"
                  value={settingsForm.contact_email}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, contact_email: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                className="bg-[#123B5D] text-white font-extrabold px-6 py-2.5 rounded-xl text-sm"
              >
                Guardar configuración
              </button>
            </form>

            <LeaderControlPanel
              currentUserEmail={session?.user?.email || ''}
              leaderEmail={LEAD_ADMIN_EMAIL}
              onSaved={safeRefresh}
            />
          </div>
        )}
      </div>

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl('')}
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full bg-white rounded-3xl p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase text-[#123B5D]">
                Vista previa
              </span>
              <button
                type="button"
                onClick={() => setLightboxUrl('')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#D94F4F]"
              >
                <X className="w-4 h-4" /> Cerrar
              </button>
            </div>
            <img
              src={lightboxUrl}
              alt="Vista previa"
              className="w-full max-h-[75vh] object-contain rounded-2xl bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
