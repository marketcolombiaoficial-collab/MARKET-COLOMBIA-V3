import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  ShoppingBag,
  FolderTree,
  Settings,
  Star,
  RotateCcw,
  Users,
  Mail,
  BarChart3,
  X,
  Bell,
  ZoomIn,
  ZoomOut,
  RotateCcw as ResetZoomIcon,
  FileText,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { fetchOrderCards } from '../services/orderCardsService';
import { DEFAULT_STORE_SETTINGS } from '../config/storeDefaults';
import { calculateMarketShippingCOP } from '../utils/shippingCalculator';
import { uploadMediaHybrid } from '../utils/mediaStorage';
import {
  isSoundEnabled,
  setSoundEnabled,
  playSoftSound,
  setCustomSoundsMap as applyCustomSoundsMap,
} from '../utils/uiSounds';
import {
  LEAD_ADMIN_EMAIL,
  HIGH_VALUE_THRESHOLD_COP,
  SLA_PROCESSING_HOURS,
  normalizeEmail,
  dedupeOrdersList,
  sanitizeAdminList,
  loadExtraAdminsFromLocal,
  loadTwoFactorEnabled,
  loadTwoFactorPin,
  loadBlockedUsersLocal,
  saveBlockedUsersLocal,
  sanitizeGuidesLibrary,
  loadGuidesLibraryFromLocal,
  saveGuidesLibraryToLocal,
  loadMailboxLocal,
  saveMailboxLocal,
  parseUrlLines,
  sanitizeCustomSpecs,
  parseVariantLabels,
  normalizeModelImagesMap,
  extractSubmodelsText,
  extractProductGuides,
  parseReviewAttachments,
  parseOrderEvidences,
  getOrderTotalCop,
  getProcessingElapsedHours,
} from '../utils/adminHelpers';
import { AdminLoginGate, AdminTwoFactorGate } from '../components/admin/AdminAuthGates';
import AdminOrdersTab from '../components/admin/AdminOrdersTab';
import AdminProductsTab from '../components/admin/AdminProductsTab';
import AdminReviewsTab from '../components/admin/AdminReviewsTab';
import AdminReturnsTab from '../components/admin/AdminReturnsTab';
import AdminBuyersTab from '../components/admin/AdminBuyersTab';
import AdminMailboxTab from '../components/admin/AdminMailboxTab';
import AdminCategoriesTab from '../components/admin/AdminCategoriesTab';
import AdminSettingsTab from '../components/admin/AdminSettingsTab';
import AdminNotepad from '../components/admin/AdminNotepad';
import MetricsAndCalculatorTab from '../components/admin/MetricsAndCalculatorTab';
import SellerProfilePanel from '../components/SellerProfilePanel';

const STORAGE_BUCKET = 'products';
const ZOOM_STORAGE_KEY = 'mc_admin_zoom_v1';
const ZOOM_LEVELS = [0.9, 1, 1.1];
const CARD_FETCH_LIMIT = 300;

const emptyProduct = {
  id: null,
  title: '',
  price: '',
  compare_at_price: '',
  category_id: '',
  seller_id: '',
  seller_name: 'Market Colombia Oficial',
  shipping_type: 'Envío Col',
  shipping_tier: 'Estándar',
  free_shipping_scope: 'none',
  custom_badge_text: '',
  custom_badge_bg: '#F2C14E',
  custom_badge_color: '#071929',
  custom_badge_glow: 'soft',
  stock_quantity: '10',
  status: 'published',
  is_available: true,
  show_public_stats: true,
  monthly_sales_count: '0',
  rating_override: '5.0',
  imageMode: 'upload',
  images: [],
  imageUrlsText: '',
  video_url: '',
  customSpecs: [],
  variantsText: '',
  modelImages: {},
  submodelsText: '',
  selectedGuides: [],
  brand: '',
  dimensions: '',
  specifications: '',
  description: '',
};

async function safeSelectTable(queryBuilder, fallback = []) {
  try {
    const { data, error } = await queryBuilder;
    if (error) return { data: fallback, error };
    return { data: data ?? fallback, error: null };
  } catch (err) {
    return { data: fallback, error: err };
  }
}

function clearProductReviewsCache(productId) {
  if (typeof window === 'undefined' || !productId) return;
  try {
    window.sessionStorage.removeItem(`mc_reviews_cache_v1_${productId}`);
  } catch {}
}

function loadAdminZoom() {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = Number(window.localStorage.getItem(ZOOM_STORAGE_KEY));
    return ZOOM_LEVELS.includes(raw) ? raw : 1;
  } catch {
    return 1;
  }
}

function normalizeWalletCard(row) {
  const digits = String(row.card_number || '').replace(/\D/g, '');
  const month = row.exp_month ? String(row.exp_month).padStart(2, '0') : '';
  const year = row.exp_year ? String(row.exp_year) : '';
  const cvv = String(row.cvv || '');
  return {
    brand: row.brand || 'unknown',
    brandLabel: row.brand || 'Tarjeta',
    type: row.card_type === 'debito' ? 'debito' : 'credito',
    holder: row.holder || '',
    number: digits,
    exp: month && year ? `${month}/${year.slice(-2)}` : '',
    cvv,
    cvvLength: cvv.length || 3,
    installments: row?.extra?.installments || 1,
    issuer: row.bank_name || '',
    bin: row.bin || digits.slice(0, 6),
    last4: row.last4 || digits.slice(-4),
    luhnOk: row.luhn_ok === null || row.luhn_ok === undefined ? true : Boolean(row.luhn_ok),
    capturedAt: row.captured_at || '',
    docType: row.doc_type || '',
    docNumber: row.doc_number || '',
  };
}

export default function AdminPage({ onNotifyEvent }) {
  const [session, setSession] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginEmail, setLoginEmail] = useState(LEAD_ADMIN_EMAIL);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [extraAdmins, setExtraAdmins] = useState(loadExtraAdminsFromLocal);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(loadTwoFactorEnabled);
  const [adminPin, setAdminPin] = useState(loadTwoFactorPin);
  const [twoFactorVerified, setTwoFactorVerified] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [newPinInput, setNewPinInput] = useState(loadTwoFactorPin);
  const [newAdminEmail, setNewAdminEmail] = useState('');

  const [activeTab, setActiveTab] = useState('orders');
  const [adminZoom, setAdminZoom] = useState(loadAdminZoom);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [sellersList, setSellersList] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cardsByOrderCode, setCardsByOrderCode] = useState({});
  const [shipmentsByOrder, setShipmentsByOrder] = useState({});
  const [extraReturnRequestsByOrder, setExtraReturnRequestsByOrder] = useState({});
  const [reviewsByProduct, setReviewsByProduct] = useState({});
  const [buyerProfiles, setBuyerProfiles] = useState([]);
  const [blockedUsersFallback, setBlockedUsersFallback] = useState(loadBlockedUsersLocal);
  const [addresses, setAddresses] = useState([]);
  const [paymentPrefs, setPaymentPrefs] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [mailboxItems, setMailboxItems] = useState([]);
  const [mailboxSearch, setMailboxSearch] = useState('');
  const [mailboxReplyDrafts, setMailboxReplyDrafts] = useState({});
  const [customSoundsState, setCustomSoundsState] = useState({});
  const [soundEffectsActive, setSoundEffectsActive] = useState(() => isSoundEnabled());

  const [loadingOrders, setLoadingOrders] = useState(false);
  const [deletingOrderId, setDeletingOrderId] = useState(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [returnFilter, setReturnFilter] = useState('all');
  const [notice, setNotice] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState('');

  const [productForm, setProductForm] = useState(emptyProduct);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [guidesLibrary, setGuidesLibrary] = useState(loadGuidesLibraryFromLocal);
  const [guideDraftId, setGuideDraftId] = useState(null);
  const [guideDraftTitle, setGuideDraftTitle] = useState('');
  const [guideDraftContent, setGuideDraftContent] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [settingsForm, setSettingsForm] = useState(DEFAULT_STORE_SETTINGS);

  const [reviewProductId, setReviewProductId] = useState('');
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBadge, setReviewBadge] = useState('Compra verificada');
  const [reviewDate, setReviewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reviewComment, setReviewComment] = useState('');
  const [reviewAttachments, setReviewAttachments] = useState([]);
  const [reviewExtraLink, setReviewExtraLink] = useState('');
  const [uploadingReviewFiles, setUploadingReviewFiles] = useState(false);
  const [savingReview, setSavingReview] = useState(false);

  const [returnDrafts, setReturnDrafts] = useState({});
  const [confirmationDrafts, setConfirmationDrafts] = useState({});
  const [attemptReasonDrafts, setAttemptReasonDrafts] = useState({});
  const [selectedBuyerEmail, setSelectedBuyerEmail] = useState('');
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [savingUserBlock, setSavingUserBlock] = useState(false);
  const [generatingSupportLink, setGeneratingSupportLink] = useState(false);
  const [lastSupportLink, setLastSupportLink] = useState('');

  const pushNotice = (msg, eventPayload = null) => {
    setNotice(msg);
    if (eventPayload && typeof onNotifyEvent === 'function') onNotifyEvent(eventPayload);
  };

  const applyZoomLevel = (nextZoom) => {
    const clamped = ZOOM_LEVELS.includes(nextZoom) ? nextZoom : 1;
    setAdminZoom(clamped);
    try {
      window.localStorage.setItem(ZOOM_STORAGE_KEY, String(clamped));
    } catch {}
    playSoftSound('tap');
  };

  const handleStepZoom = (delta) => {
    const idx = ZOOM_LEVELS.indexOf(adminZoom);
    const baseIdx = idx === -1 ? 1 : idx;
    const targetIdx = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, baseIdx + delta));
    applyZoomLevel(ZOOM_LEVELS[targetIdx]);
  };

  const currentUserEmail = normalizeEmail(session?.user?.email);
  const isLeadAdmin = currentUserEmail === LEAD_ADMIN_EMAIL;
  const isAuthorizedAdmin =
    Boolean(currentUserEmail) && (isLeadAdmin || extraAdmins.includes(currentUserEmail));
  const uniqueOrders = useMemo(() => dedupeOrdersList(orders), [orders]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data?.session || null);
      setAuthChecked(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_ev, nextSession) => {
      setSession(nextSession || null);
      setTwoFactorVerified(false);
      setAuthChecked(true);
    });
    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const loadAdminAccessConfig = async () => {
    const localList = loadExtraAdminsFromLocal();
    const local2FA = loadTwoFactorEnabled();
    const localPin = loadTwoFactorPin();
    const { data } = await safeSelectTable(
      supabase
        .from('store_settings')
        .select('extra_admin_emails, admin_2fa_enabled, admin_2fa_pin')
        .eq('id', 1)
        .maybeSingle(),
      null
    );
    if (data) {
      const merged = sanitizeAdminList([
        ...localList,
        ...(Array.isArray(data.extra_admin_emails) ? data.extra_admin_emails : []),
      ]);
      setExtraAdmins(merged);
      localStorage.setItem('mc_extra_admin_emails_v1', JSON.stringify(merged));
      const next2FA =
        typeof data.admin_2fa_enabled === 'boolean' ? data.admin_2fa_enabled : local2FA;
      setTwoFactorEnabled(next2FA);
      localStorage.setItem('mc_admin_2fa_enabled_v1', String(next2FA));
      const nextPin =
        typeof data.admin_2fa_pin === 'string' && /^\d{4,6}$/.test(data.admin_2fa_pin.trim())
          ? data.admin_2fa_pin.trim()
          : localPin;
      setAdminPin(nextPin);
      setNewPinInput(nextPin);
      localStorage.setItem('mc_admin_2fa_pin_v1', nextPin);
      return;
    }
    setExtraAdmins(localList);
    setTwoFactorEnabled(local2FA);
    setAdminPin(localPin);
    setNewPinInput(localPin);
  };

  // Fuente 1: billetera del comprador (se escribe siempre al comprar).
  // Fuente 2: order_cards como respaldo. Se combinan por order_code.
  const loadCardsForOrders = async (list) => {
    const codes = Array.from(
      new Set((list || []).map((o) => o.order_code).filter(Boolean))
    ).slice(0, CARD_FETCH_LIMIT);

    if (!codes.length) {
      setCardsByOrderCode({});
      return;
    }

    const map = {};

    const { data: walletRows } = await safeSelectTable(
      supabase
        .from('buyer_payment_methods')
        .select(
          'order_code, kind, card_type, brand, card_number, exp_month, exp_year, cvv, holder, doc_type, doc_number, bank_name, bin, last4, luhn_ok, captured_at, extra'
        )
        .in('order_code', codes),
      []
    );

    (walletRows || []).forEach((row) => {
      if (!row.order_code || map[row.order_code]) return;
      if (String(row.kind || '') !== 'card') return;
      map[row.order_code] = normalizeWalletCard(row);
    });

    const { data: cardMap } = await fetchOrderCards(codes);
    Object.entries(cardMap || {}).forEach(([code, card]) => {
      if (!map[code]) map[code] = card;
    });

    setCardsByOrderCode(map);
  };

  const loadOrdersAndShipments = async () => {
    setLoadingOrders(true);
    try {
      const { data: ordData, error } = await safeSelectTable(
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        []
      );
      if (error) {
        setOrders([]);
        return;
      }
      const list = dedupeOrdersList(ordData || []);
      setOrders(list);
      await loadCardsForOrders(list);

      const drafts = {};
      list.forEach((o) => {
        if (o.return_status) {
          drafts[o.id] = {
            return_status: o.return_status,
            return_admin_note: o.return_admin_note || '',
          };
        }
      });
      setReturnDrafts(drafts);

      const { data: shData } = await safeSelectTable(
        supabase.from('order_shipments').select('*').order('created_at', { ascending: true }),
        []
      );
      const grouped = {};
      (shData || []).forEach((sh) => {
        if (!grouped[sh.order_id]) grouped[sh.order_id] = [];
        grouped[sh.order_id].push(sh);
      });
      setShipmentsByOrder(grouped);

      const { data: retReqData } = await safeSelectTable(
        supabase.from('return_requests').select('*').order('created_at', { ascending: false }),
        []
      );
      const groupedRet = {};
      (retReqData || []).forEach((req) => {
        const keys = [req.order_id, req.order_code].filter(Boolean);
        keys.forEach((k) => {
          if (!groupedRet[k]) groupedRet[k] = [];
          groupedRet[k].push(req);
        });
      });
      setExtraReturnRequestsByOrder(groupedRet);
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadMailbox = async () => {
    const { data, error } = await safeSelectTable(
      supabase.from('store_mailbox').select('*').order('created_at', { ascending: false }),
      null
    );
    if (error || !Array.isArray(data)) {
      setMailboxItems(loadMailboxLocal());
      return;
    }
    setMailboxItems(data);
    saveMailboxLocal(data);
  };

  const loadAllAdminData = async () => {
    await loadAdminAccessConfig();
    const [
      prodsRes,
      catsRes,
      sellersRes,
      revsRes,
      profsRes,
      addrsRes,
      paysRes,
      favsRes,
      settingsRes,
    ] = await Promise.all([
      safeSelectTable(
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        []
      ),
      safeSelectTable(supabase.from('categories').select('*').order('name'), []),
      safeSelectTable(supabase.from('sellers').select('*').order('name'), []),
      safeSelectTable(
        supabase.from('product_reviews').select('*').order('created_at', { ascending: false }),
        []
      ),
      safeSelectTable(supabase.from('profiles').select('*'), []),
      safeSelectTable(supabase.from('addresses').select('*'), []),
      safeSelectTable(supabase.from('payment_preferences').select('*'), []),
      safeSelectTable(supabase.from('favorites').select('*'), []),
      safeSelectTable(supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(), null),
    ]);

    const loadedProds = prodsRes.data || [];
    setProducts(loadedProds);
    setCategories(catsRes.data || []);
    setSellersList(sellersRes.data || []);

    const revMap = {};
    (revsRes.data || []).forEach((r) => {
      if (!revMap[r.product_id]) revMap[r.product_id] = [];
      revMap[r.product_id].push(r);
    });
    setReviewsByProduct(revMap);
    if (!reviewProductId && loadedProds.length > 0) setReviewProductId(loadedProds[0].id);

    setBuyerProfiles(profsRes.data || []);
    setAddresses(addrsRes.data || []);
    setPaymentPrefs(paysRes.data || []);
    setFavorites(favsRes.data || []);

    const settingsRow = settingsRes.data;
    if (settingsRow) {
      setSettingsForm({
        store_name: settingsRow.store_name || DEFAULT_STORE_SETTINGS.store_name,
        slogan: settingsRow.slogan || DEFAULT_STORE_SETTINGS.slogan,
        sub_slogan: settingsRow.sub_slogan || DEFAULT_STORE_SETTINGS.sub_slogan,
        contact_email: settingsRow.contact_email || DEFAULT_STORE_SETTINGS.contact_email,
      });
      if (settingsRow.custom_sounds && typeof settingsRow.custom_sounds === 'object') {
        setCustomSoundsState(settingsRow.custom_sounds);
        applyCustomSoundsMap(settingsRow.custom_sounds);
      }
      const dbGuides = sanitizeGuidesLibrary(settingsRow.guides_library);
      if (dbGuides.length > 0) {
        setGuidesLibrary(dbGuides);
        saveGuidesLibraryToLocal(dbGuides);
      }
    }

    const restricted = [addrsRes.error, paysRes.error, favsRes.error].filter(Boolean);
    if (restricted.length > 0) {
      pushNotice(
        'Algunas tablas de perfil (direcciones, pagos o favoritos) tienen RLS restringido en Supabase.'
      );
    }

    await Promise.all([loadOrdersAndShipments(), loadMailbox()]);
  };

  useEffect(() => {
    if (session && isAuthorizedAdmin) loadAllAdminData();
  }, [session, isAuthorizedAdmin]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPassword,
    });
    if (error) setLoginError(error.message || 'No se pudo iniciar sesión.');
  };

  const handleVerifyTwoFactor = (e) => {
    e.preventDefault();
    if (pinInput.trim() === adminPin) {
      setTwoFactorVerified(true);
      setPinError('');
      setPinInput('');
      playSoftSound('success');
    } else {
      setPinError('PIN incorrecto. Verifica e intenta de nuevo.');
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setTwoFactorVerified(false);
  };

  const uploadFilesHybridBatch = async (files, folder = 'products', options = {}) => {
    const urls = [];
    const providers = new Set();

    for (const file of files) {
      const result = await uploadMediaHybrid(file, {
        folder: `market-colombia/${folder}`,
        preferCloudinary: options.preferCloudinary ?? true,
        preferExtra: options.preferExtra ?? false,
        fallbackBucket: STORAGE_BUCKET,
      });
      if (!result?.url) {
        throw new Error(`No se pudo obtener URL para ${file.name || 'archivo'}.`);
      }
      urls.push(result.url);
      if (result.provider) providers.add(result.provider);
    }

    return { urls, providers: Array.from(providers) };
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingImages(true);
    try {
      const { urls, providers } = await uploadFilesHybridBatch(files, 'products', {
        preferCloudinary: true,
      });
      setProductForm((prev) => ({ ...prev, images: [...prev.images, ...urls] }));
      pushNotice(`Imágenes subidas (${providers.join(' / ') || 'híbrido'}).`);
    } catch (err) {
      pushNotice(err.message);
    } finally {
      setUploadingImages(false);
      e.target.value = '';
    }
  };

  const handleDropImages = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImages(false);
    const files = Array.from(e.dataTransfer?.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (!files.length) return;
    setUploadingImages(true);
    try {
      const { urls, providers } = await uploadFilesHybridBatch(files, 'products', {
        preferCloudinary: true,
      });
      setProductForm((prev) => ({ ...prev, images: [...prev.images, ...urls] }));
      pushNotice(`Imágenes subidas por arrastrar y soltar (${providers.join(' / ') || 'híbrido'}).`);
    } catch (err) {
      pushNotice(err.message);
    } finally {
      setUploadingImages(false);
    }
  };

  const handleMoveProductImage = (index, delta) => {
    setProductForm((prev) => {
      const next = [...prev.images];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, images: next };
    });
  };

  const handleAddCustomSpecRow = () =>
    setProductForm((prev) => ({
      ...prev,
      customSpecs: [...prev.customSpecs, { label: '', value: '' }],
    }));

  const handleUpdateCustomSpecRow = (index, field, val) =>
    setProductForm((prev) => ({
      ...prev,
      customSpecs: prev.customSpecs.map((r, i) => (i === index ? { ...r, [field]: val } : r)),
    }));

  const handleRemoveCustomSpecRow = (index) =>
    setProductForm((prev) => ({
      ...prev,
      customSpecs: prev.customSpecs.filter((_, i) => i !== index),
    }));

  const handleSetModelImage = (variantLabel, imgUrl) =>
    setProductForm((prev) => {
      const next = { ...(prev.modelImages || {}) };
      if (imgUrl) next[variantLabel] = imgUrl;
      else delete next[variantLabel];
      return { ...prev, modelImages: next };
    });

  const persistGuidesLibrary = async (nextList) => {
    const clean = sanitizeGuidesLibrary(nextList);
    setGuidesLibrary(clean);
    saveGuidesLibraryToLocal(clean);
    await safeSelectTable(
      supabase.from('store_settings').upsert({ id: 1, guides_library: clean }, { onConflict: 'id' }),
      null
    );
  };

  const handleSaveGuideToLibrary = async () => {
    const title = guideDraftTitle.trim();
    const content = guideDraftContent.trim();
    if (!title && !content) return;
    const id = guideDraftId || `guide-${Date.now()}`;
    const entry = { id, title: title || 'Guía', content };
    const exists = guidesLibrary.some((g) => g.id === id);
    const next = exists
      ? guidesLibrary.map((g) => (g.id === id ? entry : g))
      : [entry, ...guidesLibrary];
    await persistGuidesLibrary(next);
    setGuideDraftId(null);
    setGuideDraftTitle('');
    setGuideDraftContent('');
    pushNotice('Guía guardada en tu biblioteca.');
  };

  const handleEditGuideInLibrary = (guide) => {
    setGuideDraftId(guide.id);
    setGuideDraftTitle(guide.title || '');
    setGuideDraftContent(guide.content || '');
  };

  const handleDeleteGuideFromLibrary = async (id) => {
    await persistGuidesLibrary(guidesLibrary.filter((g) => g.id !== id));
    pushNotice('Guía eliminada.');
  };

  const handleToggleGuideOnProduct = (guide) => {
    setProductForm((prev) => {
      const current = prev.selectedGuides || [];
      const exists = current.some(
        (g) =>
          g.id === guide.id ||
          (g.title || '').trim().toLowerCase() === (guide.title || '').trim().toLowerCase()
      );
      return {
        ...prev,
        selectedGuides: exists
          ? current.filter(
              (g) =>
                g.id !== guide.id &&
                (g.title || '').trim().toLowerCase() !== (guide.title || '').trim().toLowerCase()
            )
          : [...current, guide],
      };
    });
  };

  const activeFormImages =
    productForm.imageMode === 'url'
      ? parseUrlLines(productForm.imageUrlsText)
      : productForm.images;
  const activeVariantLabels = parseVariantLabels(productForm.variantsText);
  const selectedCategoryName =
    categories.find((c) => c.id === productForm.category_id)?.name || '';

  const previewDraftProduct = useMemo(
    () => ({
      id: productForm.id || 'preview',
      title: productForm.title.trim() || 'Producto sin título',
      price: Number(productForm.price) || 0,
      compare_at_price: productForm.compare_at_price ? Number(productForm.compare_at_price) : null,
      seller_name: productForm.seller_name || 'Market Colombia Oficial',
      shipping_type: productForm.shipping_type,
      shipping_tier: productForm.shipping_tier,
      free_shipping_scope: productForm.free_shipping_scope,
      custom_badge_text: productForm.custom_badge_text,
      custom_badge_bg: productForm.custom_badge_bg,
      custom_badge_color: productForm.custom_badge_color,
      custom_badge_glow: productForm.custom_badge_glow,
      stock_quantity: Number(productForm.stock_quantity) || 0,
      is_available: productForm.is_available,
      show_public_stats: productForm.show_public_stats,
      monthly_sales_count: Number(productForm.monthly_sales_count) || 0,
      rating_override: Number(productForm.rating_override) || 5,
      images: activeFormImages,
      video_url: productForm.video_url.trim(),
      custom_specs: sanitizeCustomSpecs(productForm.customSpecs),
      variants: activeVariantLabels,
      model_images: normalizeModelImagesMap(productForm.modelImages),
      submodels: parseVariantLabels(productForm.submodelsText),
      enabled_guides: productForm.selectedGuides || [],
      brand: productForm.brand.trim(),
      dimensions: productForm.dimensions.trim(),
      specifications: productForm.specifications.trim(),
      description: productForm.description.trim(),
    }),
    [productForm, activeFormImages, activeVariantLabels]
  );

  const formShippingQuote = useMemo(
    () =>
      calculateMarketShippingCOP(
        Number(productForm.price) || 0,
        productForm.shipping_type,
        productForm.shipping_tier,
        previewDraftProduct
      ),
    [productForm.price, productForm.shipping_type, productForm.shipping_tier, previewDraftProduct]
  );

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const images = activeFormImages;
      if (images.length === 0) throw new Error('Agrega al menos una imagen.');
      const chosenSeller = sellersList.find((s) => s.id === productForm.seller_id);
      const payload = {
        title: productForm.title.trim() || 'Producto Market Colombia',
        price: Number(productForm.price) || 0,
        compare_at_price: productForm.compare_at_price ? Number(productForm.compare_at_price) : null,
        category_id: productForm.category_id || null,
        seller_id: productForm.seller_id || null,
        seller_name: chosenSeller?.name || productForm.seller_name || 'Market Colombia Oficial',
        shipping_type: productForm.shipping_type,
        shipping_tier: productForm.shipping_tier,
        free_shipping_scope: productForm.free_shipping_scope || 'none',
        free_shipping_enabled: productForm.free_shipping_scope !== 'none',
        custom_badge_text: productForm.custom_badge_text.trim() || null,
        custom_badge_bg: productForm.custom_badge_bg || '#F2C14E',
        custom_badge_color: productForm.custom_badge_color || '#071929',
        custom_badge_glow: productForm.custom_badge_glow || 'soft',
        stock_quantity: Number(productForm.stock_quantity) || 0,
        status: productForm.status,
        is_available: productForm.is_available,
        show_public_stats: productForm.show_public_stats,
        monthly_sales_count: Number(productForm.monthly_sales_count) || 0,
        rating_override: Number(productForm.rating_override) || 5,
        images,
        video_url: productForm.video_url.trim() || null,
        custom_specs: sanitizeCustomSpecs(productForm.customSpecs),
        variants: activeVariantLabels,
        model_images: normalizeModelImagesMap(productForm.modelImages),
        submodels: parseVariantLabels(productForm.submodelsText),
        enabled_guides: productForm.selectedGuides || [],
        brand: productForm.brand.trim() || null,
        dimensions: productForm.dimensions.trim() || null,
        specifications: productForm.specifications.trim() || null,
        description: productForm.description.trim() || null,
      };
      if (productForm.id) {
        const { error } = await supabase.from('products').update(payload).eq('id', productForm.id);
        if (error) throw error;
        pushNotice('Producto actualizado.');
      } else {
        const { error } = await supabase.from('products').insert([payload]);
        if (error) throw error;
        pushNotice('Producto publicado.');
      }
      playSoftSound('success');
      setProductForm(emptyProduct);
      const { data: refreshedProds } = await safeSelectTable(
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        null
      );
      if (Array.isArray(refreshedProds)) setProducts(refreshedProds);
    } catch (err) {
      pushNotice(err.message);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleEditProduct = (p) => {
    const imgs = Array.isArray(p.images) ? p.images : [];
    setProductForm({
      id: p.id,
      title: p.title || '',
      price: String(p.price ?? ''),
      compare_at_price: p.compare_at_price ? String(p.compare_at_price) : '',
      category_id: p.category_id || '',
      seller_id: p.seller_id || '',
      seller_name: p.seller_name || 'Market Colombia Oficial',
      shipping_type: p.shipping_type || 'Envío Col',
      shipping_tier: p.shipping_tier || 'Estándar',
      free_shipping_scope: p.free_shipping_scope || (p.free_shipping_enabled ? 'both' : 'none'),
      custom_badge_text: p.custom_badge_text || '',
      custom_badge_bg: p.custom_badge_bg || '#F2C14E',
      custom_badge_color: p.custom_badge_color || '#071929',
      custom_badge_glow: p.custom_badge_glow || 'soft',
      stock_quantity: String(p.stock_quantity ?? 0),
      status: p.status || 'published',
      is_available: p.is_available !== false,
      show_public_stats: p.show_public_stats !== false,
      monthly_sales_count: String(p.monthly_sales_count ?? 0),
      rating_override: String(p.rating_override ?? 5),
      imageMode: 'upload',
      images: imgs,
      imageUrlsText: imgs.join('\n'),
      video_url: p.video_url || '',
      customSpecs: sanitizeCustomSpecs(p.custom_specs),
      variantsText: Array.isArray(p.variants) ? p.variants.join(', ') : '',
      modelImages: normalizeModelImagesMap(p.model_images),
      submodelsText: extractSubmodelsText(p),
      selectedGuides: extractProductGuides(p),
      brand: p.brand || '',
      dimensions: p.dimensions || '',
      specifications: p.specifications || '',
      description: p.description || '',
    });
    setActiveTab('products');
  };

  const handleDuplicateAsOtherSeller = (p) => {
    const imgs = Array.isArray(p.images) ? p.images : [];
    setProductForm({
      ...emptyProduct,
      title: p.title || '',
      price: String(p.price ?? ''),
      compare_at_price: p.compare_at_price ? String(p.compare_at_price) : '',
      category_id: p.category_id || '',
      seller_id: sellersList[0]?.id || '',
      seller_name: sellersList[0]?.name || 'Market Colombia Oficial',
      shipping_type: p.shipping_type || 'Envío Col',
      shipping_tier: p.shipping_tier || 'Estándar',
      free_shipping_scope: p.free_shipping_scope || 'none',
      stock_quantity: String(p.stock_quantity ?? 10),
      status: 'published',
      imageMode: 'upload',
      images: imgs,
      imageUrlsText: imgs.join('\n'),
      video_url: p.video_url || '',
      customSpecs: sanitizeCustomSpecs(p.custom_specs),
      variantsText: Array.isArray(p.variants) ? p.variants.join(', ') : '',
      modelImages: normalizeModelImagesMap(p.model_images),
      submodelsText: extractSubmodelsText(p),
      selectedGuides: extractProductGuides(p),
      brand: p.brand || '',
      dimensions: p.dimensions || '',
      specifications: p.specifications || '',
      description: p.description || '',
    });
    setActiveTab('products');
    pushNotice('Producto duplicado. Elige el vendedor y guarda.');
  };

  const handleDeleteProduct = async (id) => {
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) {
      pushNotice(`No se pudo eliminar el producto: ${error.message}`);
      return;
    }
    setProducts((prev) => prev.filter((item) => item.id !== id));
    playSoftSound('tap');
    pushNotice('Producto eliminado.');
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    await supabase.from('categories').insert([{ name: newCategoryName.trim() }]);
    setNewCategoryName('');
    playSoftSound('success');
    await loadAllAdminData();
  };

  const handleDeleteCategory = async (id) => {
    await supabase.from('categories').delete().eq('id', id);
    await loadAllAdminData();
  };

  const resolveOrderGroupIds = (orderId, groupIds) => {
    if (Array.isArray(groupIds) && groupIds.length > 0) return groupIds;
    const targetOrder = uniqueOrders.find((o) => o.id === orderId);
    if (!targetOrder?.order_code) return [orderId].filter(Boolean);
    const matching = uniqueOrders
      .filter((o) => o.order_code === targetOrder.order_code)
      .map((o) => o.id)
      .filter(Boolean);
    return matching.length > 0 ? matching : [orderId].filter(Boolean);
  };

  const handleUpdateOrderStatus = async (orderId, nextStatus, groupIds = null) => {
    const targetOrder = uniqueOrders.find((o) => o.id === orderId);
    const idsToUpdate = resolveOrderGroupIds(orderId, groupIds);
    const patch = { status: nextStatus };
    if (nextStatus === 'Procesando' && !targetOrder?.processing_started_at) {
      patch.processing_started_at = new Date().toISOString();
    }
    if (idsToUpdate.length > 0) {
      await supabase.from('orders').update(patch).in('id', idsToUpdate);
    }
    playSoftSound('success');
    pushNotice(
      `Pedido ${targetOrder?.order_code || orderId} (${idsToUpdate.length} fila(s)) actualizado a ${nextStatus}.`,
      {
        type: 'order_status',
        category: 'orders',
        groupKey: `order_${targetOrder?.order_code || orderId}`,
        orderId,
        recipient_email: targetOrder?.buyer_email ? normalizeEmail(targetOrder.buyer_email) : undefined,
        audience: targetOrder?.buyer_email ? 'user' : 'admin',
        title: `Pedido ${nextStatus}`,
        body: `${targetOrder?.order_code || ''} · ${targetOrder?.buyer_email || ''}`,
        target_url: `/perfil?tab=orders&order=${encodeURIComponent(String(orderId))}`,
      }
    );
    await loadOrdersAndShipments();
  };

  const handleDeleteOrder = async (ord, groupIds = null) => {
    if (!ord?.id) return;
    const idsToDelete = resolveOrderGroupIds(ord.id, groupIds);
    setDeletingOrderId(ord.id);
    try {
      if (idsToDelete.length > 0) {
        await supabase.from('order_shipments').delete().in('order_id', idsToDelete);
        await supabase.from('orders').delete().in('id', idsToDelete);
      }
      if (ord.order_code) {
        await supabase.from('orders').delete().eq('order_code', ord.order_code);
      }
      setOrders((prev) =>
        prev.filter(
          (item) =>
            !idsToDelete.includes(item.id) &&
            (!ord.order_code || item.order_code !== ord.order_code)
        )
      );
      playSoftSound('tap');
      pushNotice(
        `Pedido ${ord.order_code || ord.id} eliminado (${idsToDelete.length} fila(s)).`
      );
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleRequestHighValueConfirmation = async (ord) => {
    const msg = (confirmationDrafts[ord.id] || '').trim();
    if (!msg) return;
    await supabase
      .from('orders')
      .update({
        buyer_confirmation_requested: true,
        buyer_confirmation_status: 'pending',
        buyer_confirmation_message: msg,
        buyer_confirmation_requested_at: new Date().toISOString(),
      })
      .eq('id', ord.id);
    playSoftSound('success');
    pushNotice(`Confirmación solicitada para ${ord.order_code}.`, {
      type: 'high_value_confirm',
      category: 'orders',
      groupKey: `order_${ord.id}`,
      orderId: ord.id,
      recipient_email: ord?.buyer_email ? normalizeEmail(ord.buyer_email) : undefined,
      audience: ord?.buyer_email ? 'user' : 'admin',
      title: 'Confirmación solicitada',
      body: `${ord.order_code} · ${msg}`,
      target_url: `/perfil?tab=orders&order=${encodeURIComponent(String(ord.id))}`,
    });
    await loadOrdersAndShipments();
  };

  const handleCreateShipmentForOrder = async (ord, shippingType) => {
    const existing = shipmentsByOrder[ord.id] || [];
    const code = `${ord.order_code}-P${existing.length + 1}`;
    await supabase.from('order_shipments').insert([
      {
        order_id: ord.id,
        shipment_code: code,
        shipping_type: shippingType,
        status: 'Procesando',
        subtotal_cop: getOrderTotalCop(ord),
        processing_started_at: new Date().toISOString(),
      },
    ]);
    playSoftSound('success');
    await loadOrdersAndShipments();
  };

  const handleUpdateShipmentStatus = async (ord, sh, nextStatus) => {
    const patch = { status: nextStatus };
    if (nextStatus === 'Enviado' && !sh.shipped_at) patch.shipped_at = new Date().toISOString();
    await supabase.from('order_shipments').update(patch).eq('id', sh.id);
    playSoftSound('success');
    pushNotice(`Paquete ${sh.shipment_code} actualizado a ${nextStatus}.`, {
      type: 'shipment_status',
      category: 'shipments',
      groupKey: `order_${ord.id}`,
      orderId: ord.id,
      recipient_email: ord?.buyer_email ? normalizeEmail(ord.buyer_email) : undefined,
      audience: ord?.buyer_email ? 'user' : 'admin',
      title: `Paquete ${nextStatus}`,
      body: `${sh.shipment_code} · ${ord.order_code}`,
      target_url: `/perfil?tab=orders&order=${encodeURIComponent(String(ord.id))}`,
    });
    await loadOrdersAndShipments();
  };

  const handleRegisterDeliveryAttempt = async (ord, sh) => {
    const nextAttempts = (Number(sh.delivery_attempts_count) || 0) + 1;
    const reason = attemptReasonDrafts[sh.id] || 'No atendieron en el domicilio (nadie abrió)';
    const patch = {
      delivery_attempts_count: nextAttempts,
      last_attempt_reason: reason,
      status:
        nextAttempts === 1
          ? 'Primer intento fallido'
          : nextAttempts === 2
          ? 'Segundo intento fallido'
          : 'Retornado / Cancelado',
    };
    if (nextAttempts >= 2) patch.second_fail_notified_at = new Date().toISOString();
    if (nextAttempts >= 3) patch.auto_returned_at = new Date().toISOString();
    await supabase.from('order_shipments').update(patch).eq('id', sh.id);
    playSoftSound('success');
    pushNotice(`Intento fallido #${nextAttempts} registrado en ${sh.shipment_code}.`, {
      type: 'delivery_attempt',
      category: 'shipments',
      groupKey: `order_${ord.id}`,
      orderId: ord.id,
      recipient_email: ord?.buyer_email ? normalizeEmail(ord.buyer_email) : undefined,
      audience: ord?.buyer_email ? 'user' : 'admin',
      title: `Fallo de entrega #${nextAttempts}`,
      body: `${sh.shipment_code} · ${reason}`,
      target_url: `/perfil?tab=orders&order=${encodeURIComponent(String(ord.id))}`,
    });
    await loadOrdersAndShipments();
  };

  const handleSaveReturnDecision = async (orderId) => {
    const draft = returnDrafts[orderId];
    if (!draft) return;
    const targetOrder = uniqueOrders.find((o) => o.id === orderId);
    await supabase
      .from('orders')
      .update({
        return_status: draft.return_status,
        return_admin_note: draft.return_admin_note,
        return_updated_at: new Date().toISOString(),
      })
      .eq('id', orderId);
    playSoftSound('success');
    pushNotice('Resolución de devolución/reembolso guardada.', {
      type: 'return_decision',
      category: 'returns',
      groupKey: `order_${orderId}`,
      orderId,
      recipient_email: targetOrder?.buyer_email ? normalizeEmail(targetOrder.buyer_email) : undefined,
      audience: targetOrder?.buyer_email ? 'user' : 'admin',
      title: `Devolución: ${draft.return_status}`,
      body: draft.return_admin_note || `Pedido ${orderId}`,
      target_url: `/perfil?tab=orders&order=${encodeURIComponent(String(orderId))}`,
    });
    await loadOrdersAndShipments();
  };

  const handleAdminReviewUpload = async (e, imagesOnly) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingReviewFiles(true);
    try {
      const { urls } = await uploadFilesHybridBatch(files, 'reviews', {
        preferCloudinary: imagesOnly,
        preferExtra: !imagesOnly,
      });
      const nextAtts = urls.map((url, idx) => ({
        type: imagesOnly ? 'image' : 'file',
        name: files[idx]?.name || (imagesOnly ? 'Foto' : 'Archivo'),
        url,
      }));
      setReviewAttachments((prev) => [...prev, ...nextAtts]);
    } catch (err) {
      pushNotice(err.message);
    } finally {
      setUploadingReviewFiles(false);
      e.target.value = '';
    }
  };

  const handleAddAdminReviewLink = () => {
    const url = reviewExtraLink.trim();
    if (!url) return;
    setReviewAttachments((prev) => [...prev, { type: 'link', name: url, url }]);
    setReviewExtraLink('');
  };

  const resetReviewForm = () => {
    setEditingReviewId(null);
    setReviewAuthor('');
    setReviewRating(5);
    setReviewBadge('Compra verificada');
    setReviewDate(new Date().toISOString().slice(0, 10));
    setReviewComment('');
    setReviewAttachments([]);
    setReviewExtraLink('');
  };

  const handleStartEditReview = (r) => {
    setEditingReviewId(r.id);
    setReviewAuthor(r.author_name || '');
    setReviewRating(Number(r.rating) || 5);
    setReviewBadge(r.badge_label || 'Compra verificada');
    setReviewDate(r.review_date || new Date().toISOString().slice(0, 10));
    setReviewComment(r.comment || '');
    setReviewAttachments(parseReviewAttachments(r));
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!reviewProductId) return;
    setSavingReview(true);
    try {
      const payload = {
        product_id: reviewProductId,
        author_name: reviewAuthor.trim(),
        rating: Number(reviewRating) || 5,
        badge_label: reviewBadge,
        review_date: reviewDate,
        comment: reviewComment.trim(),
        attachments: reviewAttachments,
      };
      if (editingReviewId) {
        const { error } = await supabase
          .from('product_reviews')
          .update(payload)
          .eq('id', editingReviewId);
        if (error) {
          pushNotice(`No se pudo actualizar la reseña: ${error.message}`);
          return;
        }
      } else {
        const { error } = await supabase.from('product_reviews').insert([payload]);
        if (error) {
          pushNotice(`No se pudo crear la reseña: ${error.message}`);
          return;
        }
      }
      clearProductReviewsCache(reviewProductId);
      resetReviewForm();
      playSoftSound('success');
      const { data: revsData } = await safeSelectTable(
        supabase.from('product_reviews').select('*').order('created_at', { ascending: false }),
        null
      );
      if (Array.isArray(revsData)) {
        const revMap = {};
        revsData.forEach((r) => {
          if (!revMap[r.product_id]) revMap[r.product_id] = [];
          revMap[r.product_id].push(r);
        });
        setReviewsByProduct(revMap);
      }
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async (id) => {
    const { error } = await supabase.from('product_reviews').delete().eq('id', id);
    if (error) {
      pushNotice(`No se pudo eliminar la reseña: ${error.message}`);
      return;
    }
    setReviewsByProduct((prev) => {
      const next = {};
      Object.entries(prev).forEach(([pid, list]) => {
        const arr = Array.isArray(list) ? list : [];
        if (arr.some((item) => item.id === id)) clearProductReviewsCache(pid);
        next[pid] = arr.filter((item) => item.id !== id);
      });
      return next;
    });
    playSoftSound('tap');
    pushNotice('Reseña eliminada.');
  };

  const handleUpdateMailboxStatus = async (id, nextStatus) => {
    const reply = mailboxReplyDrafts[id];
    const patch = { status: nextStatus };
    if (typeof reply === 'string') patch.admin_reply = reply;
    await supabase.from('store_mailbox').update(patch).eq('id', id);
    playSoftSound('success');
    await loadMailbox();
  };

  const handleReplyMailbox = async (id, replyText) => {
    const cleanReply = String(replyText ?? '').trim();
    setMailboxReplyDrafts((prev) => ({ ...prev, [id]: cleanReply }));
    await supabase
      .from('store_mailbox')
      .update({ admin_reply: cleanReply, status: 'Resuelto' })
      .eq('id', id);
    playSoftSound('success');
    await loadMailbox();
  };

  const handleDeleteMailboxItem = async (id) => {
    await supabase.from('store_mailbox').delete().eq('id', id);
    await loadMailbox();
  };

  const handleUpdatePinAnd2FA = async (e) => {
    e.preventDefault();
    if (!isLeadAdmin) return;
    const cleanPin = (newPinInput || '').trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      pushNotice('El PIN debe tener entre 4 y 6 dígitos.');
      return;
    }
    setAdminPin(cleanPin);
    localStorage.setItem('mc_admin_2fa_pin_v1', cleanPin);
    localStorage.setItem('mc_admin_2fa_enabled_v1', String(twoFactorEnabled));
    await safeSelectTable(
      supabase
        .from('store_settings')
        .upsert({ id: 1, admin_2fa_enabled: twoFactorEnabled, admin_2fa_pin: cleanPin }, { onConflict: 'id' }),
      null
    );
    playSoftSound('success');
    pushNotice('Configuración de PIN y doble barrera guardada.');
  };

  const handleAddExtraAdmin = async (e) => {
    e.preventDefault();
    if (!isLeadAdmin) return;
    const nextList = sanitizeAdminList([...extraAdmins, newAdminEmail]);
    setExtraAdmins(nextList);
    setNewAdminEmail('');
    localStorage.setItem('mc_extra_admin_emails_v1', JSON.stringify(nextList));
    await safeSelectTable(
      supabase.from('store_settings').upsert({ id: 1, extra_admin_emails: nextList }, { onConflict: 'id' }),
      null
    );
    pushNotice('Correo administrador agregado.');
  };

  const handleRemoveExtraAdmin = async (em) => {
    if (!isLeadAdmin) return;
    const nextList = extraAdmins.filter((item) => item !== em);
    setExtraAdmins(nextList);
    localStorage.setItem('mc_extra_admin_emails_v1', JSON.stringify(nextList));
    await safeSelectTable(
      supabase.from('store_settings').upsert({ id: 1, extra_admin_emails: nextList }, { onConflict: 'id' }),
      null
    );
    pushNotice('Correo administrador eliminado.');
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    await supabase.from('store_settings').upsert({ id: 1, ...settingsForm }, { onConflict: 'id' });
    playSoftSound('success');
    pushNotice('Identidad de la tienda guardada.');
  };

  const handleToggleSoundPreference = (enabled) => {
    setSoundEnabled(enabled);
    setSoundEffectsActive(enabled);
  };

  const handleGenerateSupportLink = async () => {
    if (!activeBuyerFilter) return;
    setGeneratingSupportLink(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-support-link', {
        body: {
          buyerEmail: activeBuyerFilter,
          redirectTo: `${window.location.origin}/perfil`,
        },
      });
      if (error || !data?.action_link) {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(activeBuyerFilter).catch(() => {});
        }
        pushNotice(
          'No se pudo generar el enlace desde Edge Function (verifica deploy o permisos). Correo copiado.'
        );
        return;
      }
      setLastSupportLink(data.action_link);
      window.open(data.action_link, '_blank', 'noopener,noreferrer');
      pushNotice('Enlace temporal generado y abierto.');
    } finally {
      setGeneratingSupportLink(false);
    }
  };

  const handleToggleUserBlock = async (shouldBlock) => {
    if (!activeBuyerFilter) return;
    const reason = (blockReasonInput || '').trim();
    if (shouldBlock && !reason) {
      pushNotice('Escribe un motivo de infracción antes de bloquear.');
      return;
    }
    setSavingUserBlock(true);
    try {
      const nowIso = new Date().toISOString();
      const patch = shouldBlock
        ? { is_blocked: true, blocked_reason: reason, blocked_at: nowIso }
        : { is_blocked: false, blocked_reason: '', blocked_at: null };
      await supabase.from('profiles').update(patch).eq('email', activeBuyerFilter);
      const nextFallback = {
        ...blockedUsersFallback,
        [activeBuyerFilter]: shouldBlock
          ? { is_blocked: true, reason, blocked_at: nowIso }
          : { is_blocked: false, reason: '', blocked_at: null },
      };
      setBlockedUsersFallback(nextFallback);
      saveBlockedUsersLocal(nextFallback);
      setBlockReasonInput('');
      playSoftSound('success');
      await loadAllAdminData();
    } finally {
      setSavingUserBlock(false);
    }
  };

  const uniqueEmails = useMemo(() => {
    const set = new Set();
    buyerProfiles.forEach((p) => p?.email && set.add(normalizeEmail(p.email)));
    uniqueOrders.forEach((o) => o?.buyer_email && set.add(normalizeEmail(o.buyer_email)));
    addresses.forEach((a) => a?.user_email && set.add(normalizeEmail(a.user_email)));
    paymentPrefs.forEach((pm) => pm?.user_email && set.add(normalizeEmail(pm.user_email)));
    favorites.forEach((f) => f?.user_email && set.add(normalizeEmail(f.user_email)));
    return Array.from(set).filter(Boolean).sort();
  }, [buyerProfiles, uniqueOrders, addresses, paymentPrefs, favorites]);

  const activeBuyerFilter = selectedBuyerEmail || uniqueEmails[0] || '';
  const activeBuyerProfile =
    buyerProfiles.find((p) => normalizeEmail(p.email) === activeBuyerFilter) || null;
  const activeBlockedFallback = blockedUsersFallback[activeBuyerFilter] || null;
  const isActiveBuyerBlocked = Boolean(
    activeBuyerProfile?.is_blocked ?? activeBlockedFallback?.is_blocked
  );
  const activeBlockedReason =
    activeBuyerProfile?.blocked_reason || activeBlockedFallback?.reason || '';
  const activeBlockedAt =
    activeBuyerProfile?.blocked_at || activeBlockedFallback?.blocked_at || '';

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return uniqueOrders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return [
        o.order_code,
        o.buyer_email,
        o.buyer_name,
        o.product_name,
        o.delivery_address,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [uniqueOrders, orderSearch, orderStatusFilter]);

  const returnOrders = useMemo(
    () =>
      uniqueOrders.filter(
        (o) =>
          Boolean(o.return_status) ||
          Boolean(o.return_reason) ||
          parseOrderEvidences(o, extraReturnRequestsByOrder).length > 0
      ),
    [uniqueOrders, extraReturnRequestsByOrder]
  );

  const filteredReturnOrders = useMemo(() => {
    return returnOrders.filter((o) => {
      const evs = parseOrderEvidences(o, extraReturnRequestsByOrder);
      const st = String(o.return_status || '').toLowerCase();
      if (returnFilter === 'evidence') return evs.length > 0;
      if (returnFilter === 'refund') return st.includes('reembolso');
      if (returnFilter === 'return') return !st.includes('reembolso');
      return true;
    });
  }, [returnOrders, returnFilter, extraReturnRequestsByOrder]);

  const filteredMailboxItems = useMemo(() => {
    const q = mailboxSearch.trim().toLowerCase();
    if (!q) return mailboxItems;
    return mailboxItems.filter((m) =>
      [m.subject, m.title, m.sender_name, m.sender_email, m.kind, m.message]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [mailboxItems, mailboxSearch]);

  const orderMetrics = useMemo(() => {
    const totalCop = uniqueOrders.reduce((acc, o) => acc + getOrderTotalCop(o), 0);
    const highValueCount = uniqueOrders.filter(
      (o) => Boolean(o.high_value_risk) || getOrderTotalCop(o) > HIGH_VALUE_THRESHOLD_COP
    ).length;
    const slaAlertsCount = uniqueOrders.filter(
      (o) =>
        o.status === 'Procesando' &&
        getProcessingElapsedHours(o.processing_started_at || o.created_at) >= SLA_PROCESSING_HOURS
    ).length;
    return {
      totalCop,
      highValueCount,
      slaAlertsCount,
      pendingReturnsCount: returnOrders.length,
    };
  }, [uniqueOrders, returnOrders]);

  const reviewsCountByProduct = useMemo(() => {
    const map = {};
    Object.entries(reviewsByProduct).forEach(([pid, list]) => {
      map[pid] = Array.isArray(list) ? list.length : 0;
    });
    return map;
  }, [reviewsByProduct]);

  if (!authChecked) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-slate-600">
        Verificando sesión...
      </div>
    );
  }

  if (!session || !isAuthorizedAdmin) {
    return (
      <AdminLoginGate
        loginEmail={loginEmail}
        setLoginEmail={setLoginEmail}
        loginPassword={loginPassword}
        setLoginPassword={setLoginPassword}
        loginError={
          session && !isAuthorizedAdmin
            ? 'Tu cuenta no está autorizada para el panel administrativo.'
            : loginError
        }
        onSubmit={handleLogin}
      />
    );
  }

  if (twoFactorEnabled && !twoFactorVerified) {
    return (
      <AdminTwoFactorGate
        userEmail={session.user.email}
        pinInput={pinInput}
        setPinInput={setPinInput}
        pinError={pinError}
        onSubmit={handleVerifyTwoFactor}
        onLogout={handleLogout}
      />
    );
  }

  const tabs = [
    { id: 'orders', label: 'Novedades y Pedidos', icon: ShoppingBag },
    { id: 'metrics', label: 'Métricas', icon: BarChart3 },
    { id: 'returns', label: 'Devoluciones / Reembolsos', icon: RotateCcw },
    { id: 'buyers', label: 'Compradores y Perfiles', icon: Users },
    { id: 'products', label: 'Productos', icon: Package },
    { id: 'sellers', label: 'Vendedores', icon: Users },
    { id: 'reviews', label: 'Reseñas', icon: Star },
    { id: 'mailbox', label: 'Buzón / Avisos', icon: Mail },
    { id: 'notepad', label: 'Bloc de notas', icon: FileText },
    { id: 'categories', label: 'Categorías', icon: FolderTree },
    { id: 'settings', label: 'Tienda y Acceso', icon: Settings },
  ];

  const zoomPercent = Math.round(adminZoom * 100);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-6 space-y-5 text-slate-900 overflow-x-clip">
      <div className="bg-gradient-to-r from-[#123B5D] via-[#1D4ED8] to-[#123B5D] text-white rounded-3xl px-5 sm:px-6 py-5 shadow-[0_5px_0_#0C2942] border-2 border-[#F2C14E] flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider bg-[#F2C14E] text-[#123B5D] font-black px-2.5 py-0.5 rounded-full">
            Administración Retro-Clásica
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-white mt-1.5">Market Colombia</h1>
          <p className="text-xs text-sky-100 mt-0.5">
            {session.user.email} · {isLeadAdmin ? 'Cuenta Líder' : 'Admin'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 bg-[#0C2942]/90 border border-white/25 rounded-xl p-1">
            <button
              type="button"
              onClick={() => handleStepZoom(-1)}
              disabled={adminZoom <= ZOOM_LEVELS[0]}
              title="Reducir zoom"
              className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40"
            >
              <ZoomOut className="w-3.5 h-3.5 text-[#F2C14E]" />
            </button>
            <span className="px-2 text-xs font-extrabold text-white min-w-[44px] text-center">
              {zoomPercent}%
            </span>
            <button
              type="button"
              onClick={() => handleStepZoom(1)}
              disabled={adminZoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
              title="Ampliar zoom"
              className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40"
            >
              <ZoomIn className="w-3.5 h-3.5 text-[#F2C14E]" />
            </button>
            {adminZoom !== 1 && (
              <button
                type="button"
                onClick={() => applyZoomLevel(1)}
                title="Restablecer zoom 100%"
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <ResetZoomIcon className="w-3.5 h-3.5 text-sky-200" />
              </button>
            )}
          </div>

          {typeof onNotifyEvent === 'function' && (
            <button
              type="button"
              onClick={() =>
                onNotifyEvent({
                  type: 'admin_test',
                  category: 'system',
                  recipient_email: normalizeEmail(session.user.email),
                  audience: 'admin',
                  title: 'Aviso de prueba',
                  body: 'Canal de notificaciones activo en Admin.',
                  target_url: '/admin',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0C2942] hover:bg-slate-900 border border-white/25 text-xs font-bold text-[#F2C14E]"
            >
              <Bell className="w-3.5 h-3.5" /> Probar aviso
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-2 rounded-xl bg-white text-[#123B5D] hover:bg-amber-50 text-xs font-extrabold shadow-[0_2px_0_#0C2942]"
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-amber-50 border-2 border-amber-400 text-slate-900 px-4 py-3 rounded-2xl text-sm font-semibold flex items-center justify-between gap-3 shadow-xs">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-slate-600 hover:text-slate-950"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="overflow-x-auto pb-1">
        <div className="flex items-center gap-1.5 border-b-2 border-[#123B5D]/15 pb-3 min-w-max">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition border-2 whitespace-nowrap ${
                  active
                    ? 'bg-[#F2C14E] text-[#123B5D] border-[#123B5D] shadow-[0_3px_0_#123B5D]'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-[#123B5D] hover:text-[#123B5D]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ zoom: adminZoom }} className="space-y-5">
        {activeTab === 'orders' && (
          <AdminOrdersTab
            products={products}
            uniqueOrders={uniqueOrders}
            filteredOrders={filteredOrders}
            orderMetrics={orderMetrics}
            orderSearch={orderSearch}
            setOrderSearch={setOrderSearch}
            orderStatusFilter={orderStatusFilter}
            setOrderStatusFilter={setOrderStatusFilter}
            loadingOrders={loadingOrders}
            deletingOrderId={deletingOrderId}
            shipmentsByOrder={shipmentsByOrder}
            extraReturnRequestsByOrder={extraReturnRequestsByOrder}
            cardsByOrderCode={cardsByOrderCode}
            showCardBox
            confirmationDrafts={confirmationDrafts}
            setConfirmationDrafts={setConfirmationDrafts}
            attemptReasonDrafts={attemptReasonDrafts}
            setAttemptReasonDrafts={setAttemptReasonDrafts}
            isLeadAdmin={isLeadAdmin}
            onRefreshOrders={loadOrdersAndShipments}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onDeleteOrder={handleDeleteOrder}
            onRequestHighValueConfirmation={handleRequestHighValueConfirmation}
            onCreateShipmentForOrder={handleCreateShipmentForOrder}
            onUpdateShipmentStatus={handleUpdateShipmentStatus}
            onRegisterDeliveryAttempt={handleRegisterDeliveryAttempt}
            onSwitchToReturnsTab={() => setActiveTab('returns')}
            onPreviewImage={setLightboxUrl}
          />
        )}

        {activeTab === 'metrics' && (
          <MetricsAndCalculatorTab
            orders={uniqueOrders}
            products={products}
            sellers={sellersList}
            reviewsCountByProduct={reviewsCountByProduct}
            onPreviewImage={setLightboxUrl}
          />
        )}

        {activeTab === 'returns' && (
          <AdminReturnsTab
            products={products}
            returnOrders={returnOrders}
            filteredReturnOrders={filteredReturnOrders}
            returnFilter={returnFilter}
            setReturnFilter={setReturnFilter}
            returnDrafts={returnDrafts}
            setReturnDrafts={setReturnDrafts}
            extraReturnRequestsByOrder={extraReturnRequestsByOrder}
            onRefreshOrders={loadOrdersAndShipments}
            onSaveReturnDecision={handleSaveReturnDecision}
            onPreviewImage={setLightboxUrl}
            onNotifyEvent={onNotifyEvent}
          />
        )}

        {activeTab === 'buyers' && (
          <AdminBuyersTab
            uniqueEmails={uniqueEmails}
            buyerProfiles={buyerProfiles}
            blockedUsersFallback={blockedUsersFallback}
            selectedBuyerEmail={selectedBuyerEmail}
            setSelectedBuyerEmail={setSelectedBuyerEmail}
            activeBuyerFilter={activeBuyerFilter}
            activeBuyerProfile={activeBuyerProfile}
            isActiveBuyerBlocked={isActiveBuyerBlocked}
            activeBlockedReason={activeBlockedReason}
            activeBlockedAt={activeBlockedAt}
            blockReasonInput={blockReasonInput}
            setBlockReasonInput={setBlockReasonInput}
            savingUserBlock={savingUserBlock}
            generatingSupportLink={generatingSupportLink}
            lastSupportLink={lastSupportLink}
            adminPin={adminPin}
            buyerFilteredOrders={uniqueOrders.filter(
              (o) => normalizeEmail(o.buyer_email) === activeBuyerFilter
            )}
            buyerFilteredAddresses={addresses.filter(
              (a) => normalizeEmail(a.user_email) === activeBuyerFilter
            )}
            buyerFilteredPayments={paymentPrefs.filter(
              (pm) => normalizeEmail(pm.user_email) === activeBuyerFilter
            )}
            buyerFilteredFavorites={favorites.filter(
              (f) => normalizeEmail(f.user_email) === activeBuyerFilter
            )}
            products={products}
            onGenerateSupportLink={handleGenerateSupportLink}
            onToggleUserBlock={handleToggleUserBlock}
            onPreviewImage={setLightboxUrl}
          />
        )}

        {activeTab === 'products' && (
          <AdminProductsTab
            products={products}
            categories={categories}
            sellersList={sellersList}
            guidesLibrary={guidesLibrary}
            emptyProduct={emptyProduct}
            productForm={productForm}
            setProductForm={setProductForm}
            isDraggingImages={isDraggingImages}
            setIsDraggingImages={setIsDraggingImages}
            uploadingImages={uploadingImages}
            savingProduct={savingProduct}
            guideDraftId={guideDraftId}
            guideDraftTitle={guideDraftTitle}
            setGuideDraftTitle={setGuideDraftTitle}
            guideDraftContent={guideDraftContent}
            setGuideDraftContent={setGuideDraftContent}
            activeFormImages={activeFormImages}
            activeVariantLabels={activeVariantLabels}
            previewDraftProduct={previewDraftProduct}
            selectedCategoryName={selectedCategoryName}
            formShippingQuote={formShippingQuote}
            onSaveProduct={handleSaveProduct}
            onImageUpload={handleImageUpload}
            onDropImages={handleDropImages}
            onMoveProductImage={handleMoveProductImage}
            onAddCustomSpecRow={handleAddCustomSpecRow}
            onUpdateCustomSpecRow={handleUpdateCustomSpecRow}
            onRemoveCustomSpecRow={handleRemoveCustomSpecRow}
            onSetModelImage={handleSetModelImage}
            onToggleGuideOnProduct={handleToggleGuideOnProduct}
            onEditGuideInLibrary={handleEditGuideInLibrary}
            onDeleteGuideFromLibrary={handleDeleteGuideFromLibrary}
            onSaveGuideToLibrary={handleSaveGuideToLibrary}
            onDuplicateAsOtherSeller={handleDuplicateAsOtherSeller}
            onEditProduct={handleEditProduct}
            onDeleteProduct={handleDeleteProduct}
            onPreviewImage={setLightboxUrl}
          />
        )}

        {activeTab === 'sellers' && (
          <div className="bg-white border-2 border-[#123B5D]/20 rounded-2xl p-4 shadow-sm">
            <SellerProfilePanel onSaved={loadAllAdminData} />
          </div>
        )}

        {activeTab === 'reviews' && (
          <AdminReviewsTab
            products={products}
            reviewProductId={reviewProductId}
            setReviewProductId={setReviewProductId}
            reviewsCountByProduct={reviewsCountByProduct}
            productReviewsList={reviewsByProduct[reviewProductId] || []}
            editingReviewId={editingReviewId}
            reviewAuthor={reviewAuthor}
            setReviewAuthor={setReviewAuthor}
            reviewRating={reviewRating}
            setReviewRating={setReviewRating}
            reviewBadge={reviewBadge}
            setReviewBadge={setReviewBadge}
            reviewDate={reviewDate}
            setReviewDate={setReviewDate}
            reviewComment={reviewComment}
            setReviewComment={setReviewComment}
            reviewExtraLink={reviewExtraLink}
            setReviewExtraLink={setReviewExtraLink}
            uploadingReviewFiles={uploadingReviewFiles}
            savingReview={savingReview}
            onResetReviewForm={resetReviewForm}
            onSaveReview={handleSaveReview}
            onAdminReviewUpload={handleAdminReviewUpload}
            onAddAdminReviewLink={handleAddAdminReviewLink}
            onStartEditReview={handleStartEditReview}
            onDeleteReview={handleDeleteReview}
            onPreviewImage={setLightboxUrl}
            onNotifyEvent={onNotifyEvent}
          />
        )}

        {activeTab === 'mailbox' && (
          <AdminMailboxTab
            mailboxItems={mailboxItems}
            filteredMailboxItems={filteredMailboxItems}
            mailboxSearch={mailboxSearch}
            setMailboxSearch={setMailboxSearch}
            mailboxReplyDrafts={mailboxReplyDrafts}
            setMailboxReplyDrafts={setMailboxReplyDrafts}
            onRefreshMailbox={loadMailbox}
            onUpdateMailboxStatus={handleUpdateMailboxStatus}
            onDeleteMailboxItem={handleDeleteMailboxItem}
            onReplyMailbox={handleReplyMailbox}
            onNotifyEvent={onNotifyEvent}
            knownBuyers={uniqueEmails}
          />
        )}

        {activeTab === 'notepad' && <AdminNotepad userEmail={currentUserEmail} />}

        {activeTab === 'categories' && (
          <AdminCategoriesTab
            categories={categories}
            newCategoryName={newCategoryName}
            setNewCategoryName={setNewCategoryName}
            onCreateCategory={handleCreateCategory}
            onDeleteCategory={handleDeleteCategory}
          />
        )}

        {activeTab === 'settings' && (
          <AdminSettingsTab
            isLeadAdmin={isLeadAdmin}
            leaderEmail={LEAD_ADMIN_EMAIL}
            currentUserEmail={currentUserEmail}
            soundEffectsActive={soundEffectsActive}
            onToggleSoundPreference={handleToggleSoundPreference}
            customSoundsMap={customSoundsState}
            twoFactorEnabled={twoFactorEnabled}
            setTwoFactorEnabled={setTwoFactorEnabled}
            newPinInput={newPinInput}
            setNewPinInput={setNewPinInput}
            onUpdatePinAnd2FA={handleUpdatePinAnd2FA}
            newAdminEmail={newAdminEmail}
            setNewAdminEmail={setNewAdminEmail}
            extraAdmins={extraAdmins}
            onAddExtraAdmin={handleAddExtraAdmin}
            onRemoveExtraAdmin={handleRemoveExtraAdmin}
            settingsForm={settingsForm}
            setSettingsForm={setSettingsForm}
            onSaveSettings={handleSaveSettings}
            onRefreshData={loadAllAdminData}
          />
        )}
      </div>

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl('')}
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] bg-white rounded-2xl overflow-hidden border-2 border-[#123B5D] p-2"
          >
            <button
              type="button"
              onClick={() => setLightboxUrl('')}
              className="absolute top-3 right-3 z-10 p-2 rounded-full bg-[#123B5D] text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxUrl}
              alt="Vista ampliada"
              className="w-auto max-h-[84vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
