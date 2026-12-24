import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Star,
  Truck,
  Globe,
  Store,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  CreditCard,
  Banknote,
  MapPin,
  PackageCheck,
  PackageX,
  User,
  Heart,
  RotateCcw,
  HelpCircle,
  Video,
  Ruler,
  Zap,
  BookOpen,
  Camera,
  FileText,
  ExternalLink,
  Edit3,
  Trash2,
  X,
  ShoppingCart,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { formatCOP, generateOrderCode } from '../utils/formatCOP';
import { getPriceOfferDetails } from '../utils/priceFormatting';
import { recordVisitedProduct } from '../utils/recentlyVisited';
import { playSoftSound } from '../utils/uiSounds';
import * as mediaStorage from '../utils/mediaStorage';
import SellerProfileModal from '../components/SellerProfileModal';

const HIGH_VALUE_THRESHOLD_COP = 500000;
const REVIEWS_CACHE_TTL_MS = 2 * 60 * 1000;
const FAVS_CACHE_TTL_MS = 2 * 60 * 1000;

function readReviewsCache(productId) {
  if (typeof window === 'undefined' || !productId) return null;
  try {
    const raw = window.sessionStorage.getItem(`mc_reviews_cache_v1_${productId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > REVIEWS_CACHE_TTL_MS) return null;
    return Array.isArray(parsed.data) ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeReviewsCache(productId, data) {
  if (typeof window === 'undefined' || !productId) return;
  try {
    window.sessionStorage.setItem(
      `mc_reviews_cache_v1_${productId}`,
      JSON.stringify({ ts: Date.now(), data })
    );
  } catch {}
}

function clearReviewsCache(productId) {
  if (typeof window === 'undefined' || !productId) return;
  try {
    window.sessionStorage.removeItem(`mc_reviews_cache_v1_${productId}`);
  } catch {}
}

function getFavsCacheKey(email) {
  return `mc_favs_v1_${String(email || '').trim().toLowerCase()}`;
}

function readFavsCache(email) {
  if (typeof window === 'undefined' || !email) return null;
  try {
    const raw = window.sessionStorage.getItem(getFavsCacheKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > FAVS_CACHE_TTL_MS) return null;
    return Array.isArray(parsed.ids) ? parsed.ids.map(String) : null;
  } catch {
    return null;
  }
}

function writeFavsCache(email, ids) {
  if (typeof window === 'undefined' || !email) return;
  try {
    const uniqueIds = Array.from(new Set((ids || []).map(String)));
    window.sessionStorage.setItem(
      getFavsCacheKey(email),
      JSON.stringify({ ts: Date.now(), ids: uniqueIds })
    );
  } catch {}
}

function updateFavsCacheItem(email, productId, isFav) {
  if (!email || !productId) return;
  const current = readFavsCache(email) || [];
  const target = String(productId);
  const next = isFav
    ? Array.from(new Set([...current, target]))
    : current.filter((id) => id !== target);
  writeFavsCache(email, next);
}

function getYoutubeEmbedUrl(rawUrl) {
  if (!rawUrl) return '';
  try {
    const u = new URL(rawUrl.trim());
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').trim();
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : '';
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube-nocookie.com/embed/${v}`;
      const parts = u.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
      if (embedIdx !== -1 && parts[embedIdx + 1]) {
        return `https://www.youtube-nocookie.com/embed/${parts[embedIdx + 1]}`;
      }
    }
  } catch {
    return '';
  }
  return '';
}

function normalizeVariantEntries(rawVariants, rawModelImages, imagesList) {
  const modelImageMap =
    rawModelImages && typeof rawModelImages === 'object' && !Array.isArray(rawModelImages)
      ? rawModelImages
      : {};

  if (!Array.isArray(rawVariants) || rawVariants.length === 0) {
    return [];
  }

  return rawVariants
    .map((entry, idx) => {
      if (typeof entry === 'string') {
        const label = entry.trim();
        if (!label) return null;
        const mappedImg = modelImageMap[label] || modelImageMap[String(idx)] || '';
        const foundIdx = mappedImg ? imagesList.findIndex((u) => u === mappedImg) : -1;
        return {
          label,
          imageUrl: mappedImg || '',
          imageIdx: foundIdx >= 0 ? foundIdx : -1,
        };
      }

      if (entry && typeof entry === 'object') {
        const label = String(entry.label || entry.name || entry.value || '').trim();
        if (!label) return null;
        const mappedImg =
          String(entry.image_url || entry.imageUrl || modelImageMap[label] || '').trim();
        const foundIdx = mappedImg ? imagesList.findIndex((u) => u === mappedImg) : -1;
        return {
          label,
          imageUrl: mappedImg,
          imageIdx: foundIdx >= 0 ? foundIdx : -1,
        };
      }

      return null;
    })
    .filter(Boolean);
}

function normalizeSecondaryOptions(product) {
  const raw =
    product?.submodels ??
    product?.sizes ??
    product?.secondary_variants ??
    [];

  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          return String(item.label || item.name || item.value || '').trim();
        }
        return '';
      })
      .filter(Boolean);
  }

  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return [];
}

function normalizeEnabledGuides(product) {
  const raw =
    product?.enabled_guides ??
    product?.guides ??
    [];

  if (Array.isArray(raw)) {
    return raw
      .map((g) => {
        if (typeof g === 'string') {
          const title = g.trim();
          return title ? { title, content: '' } : null;
        }
        if (g && typeof g === 'object') {
          const title = String(g.title || g.name || g.label || '').trim();
          const content = String(g.content || g.description || g.note || '').trim();
          return title || content ? { title: title || 'Guía', content } : null;
        }
        return null;
      })
      .filter(Boolean);
  }

  if (raw && typeof raw === 'object') {
    return Object.entries(raw)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => ({
        title: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        content: '',
      }));
  }

  return [];
}

function GuideIcon({ title }) {
  const lower = (title || '').toLowerCase();
  if (lower.includes('talla')) return <Ruler className="w-4 h-4 text-[#123B5D]" />;
  if (lower.includes('potencia') || lower.includes('voltaje') || lower.includes('energ')) {
    return <Zap className="w-4 h-4 text-amber-600" />;
  }
  return <BookOpen className="w-4 h-4 text-[#123B5D]" />;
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
          type: item.type || 'image',
          name: item.name || 'Adjunto',
          url: item.url,
        };
      }
      return null;
    })
    .filter(Boolean);
}

export default function ProductDetailPage({
  products,
  categories,
  user,
  cartItems = [],
  onAddToCart,
  onNotifyEvent,
}) {
  const { slug } = useParams();
  const product = products.find((p) => p.slug === slug || String(p.id) === slug);

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [customPreviewImage, setCustomPreviewImage] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [selectedSubmodel, setSelectedSubmodel] = useState('');
  const [activeGuideKey, setActiveGuideKey] = useState('');

  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [hasVerifiedPurchase, setHasVerifiedPurchase] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [newReviewComment, setNewReviewComment] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewBadge, setNewReviewBadge] = useState('Compra verificada');
  const [buyerPhotoAttachments, setBuyerPhotoAttachments] = useState([]);
  const [uploadingReviewPhoto, setUploadingReviewPhoto] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');

  const [editingReviewId, setEditingReviewId] = useState(null);
  const [editReviewComment, setEditReviewComment] = useState('');
  const [editReviewRating, setEditReviewRating] = useState(5);
  const [editReviewBadge, setEditReviewBadge] = useState('Compra verificada');
  const [editReviewPhotos, setEditReviewPhotos] = useState([]);
  const [savingEditReview, setSavingEditReview] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState(null);

  const [openSellerModal, setOpenSellerModal] = useState(false);
  const [videoUnlocked, setVideoUnlocked] = useState(false);

  const [isFavorite, setIsFavorite] = useState(false);
  const [togglingFav, setTogglingFav] = useState(false);

  const [savedAddresses, setSavedAddresses] = useState([]);
  const [savedPayments, setSavedPayments] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');

  const [quickEmail, setQuickEmail] = useState('');
  const [quickPassword, setQuickPassword] = useState('');
  const [quickAuthLoading, setQuickAuthLoading] = useState(false);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Pago en casa');
  const [cardReference, setCardReference] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [cartAddedNotice, setCartAddedNotice] = useState('');

  useEffect(() => {
    setSelectedImageIdx(0);
    setCustomPreviewImage('');
    setActiveGuideKey('');
    setConfirmedOrder(null);
    setCheckoutOpen(false);
    setOpenSellerModal(false);
    setVideoUnlocked(false);
    setQuantity(1);
    setReviewMsg('');
    setCartAddedNotice('');
    setShowReviewForm(false);
    setEditingReviewId(null);

    if (product) {
      recordVisitedProduct(product);
    }

    const imagesList =
      product?.images && product.images.length > 0
        ? product.images
        : ['https://placehold.co/800x800/e2e8f0/123B5D?text=Market+Colombia'];

    const normalizedVariants = normalizeVariantEntries(
      product?.variants,
      product?.model_images,
      imagesList
    );

    if (normalizedVariants.length > 0) {
      const first = normalizedVariants[0];
      setSelectedVariant(first.label);
      if (first.imageIdx >= 0) {
        setSelectedImageIdx(first.imageIdx);
      } else if (first.imageUrl) {
        setCustomPreviewImage(first.imageUrl);
      }
    } else {
      setSelectedVariant('');
    }

    const secondaryList = normalizeSecondaryOptions(product);
    setSelectedSubmodel(secondaryList.length > 0 ? secondaryList[0] : '');
  }, [product]);

  const loadReviews = useCallback(
    async ({ force = false } = {}) => {
      if (!product?.id) return;
      if (!force) {
        const cached = readReviewsCache(product.id);
        if (cached) {
          setReviews(cached);
          setLoadingReviews(false);
          return;
        }
      }
      setLoadingReviews(true);
      const { data } = await supabase
        .from('product_reviews')
        .select('*')
        .eq('product_id', product.id)
        .order('review_date', { ascending: false });
      const list = data || [];
      setReviews(list);
      writeReviewsCache(product.id, list);
      setLoadingReviews(false);
    },
    [product?.id]
  );

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    let active = true;
    async function loadBuyerPrefs() {
      if (!user?.email) {
        if (active) {
          setIsFavorite(false);
          setSavedAddresses([]);
          setSavedPayments([]);
          setHasVerifiedPurchase(false);
          setShowReviewForm(false);
        }
        return;
      }

      const cachedFavIds = readFavsCache(user.email);
      const hasCachedFavs = Array.isArray(cachedFavIds);
      if (hasCachedFavs && product?.id && active) {
        setIsFavorite(cachedFavIds.includes(String(product.id)));
      }

      const [favRes, addrRes, payRes, ordRes] = await Promise.all([
        !hasCachedFavs
          ? supabase
              .from('buyer_favorites')
              .select('product_id')
              .ilike('buyer_email', user.email)
          : Promise.resolve({ data: null, skipped: true }),
        supabase
          .from('buyer_addresses')
          .select('*')
          .ilike('buyer_email', user.email)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('buyer_payment_methods')
          .select('*')
          .ilike('buyer_email', user.email)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false }),
        product?.id
          ? supabase
              .from('orders')
              .select('id, return_status')
              .ilike('buyer_email', user.email)
              .eq('product_id', product.id)
          : Promise.resolve({ data: [] }),
      ]);

      if (!active) return;

      const userOrdersForProduct = ordRes.data || [];
      const boughtThisProduct = userOrdersForProduct.length > 0;
      const hadReturn = userOrdersForProduct.some((o) => Boolean(o.return_status));

      setHasVerifiedPurchase(boughtThisProduct);
      if (boughtThisProduct) {
        setNewReviewBadge(
          hadReturn ? 'Compra verificada · Devolución' : 'Compra verificada'
        );
      }

      if (!favRes?.skipped && Array.isArray(favRes?.data)) {
        const ids = favRes.data.map((row) => String(row.product_id));
        writeFavsCache(user.email, ids);
        if (product?.id) {
          setIsFavorite(ids.includes(String(product.id)));
        }
      }

      const addrs = addrRes.data || [];
      const pays = payRes.data || [];
      setSavedAddresses(addrs);
      setSavedPayments(pays);

      if (addrs.length > 0) {
        const defaultAddr = addrs.find((a) => a.is_default) || addrs[0];
        setSelectedAddressId(defaultAddr.id);
        const fullAddr = defaultAddr.city_department
          ? `${defaultAddr.address_line} (${defaultAddr.city_department})`
          : defaultAddr.address_line;
        setDeliveryAddress(fullAddr);
        if (defaultAddr.notes) {
          setDeliveryNotes(defaultAddr.notes);
        }
      }

      if (pays.length > 0) {
        const defaultPay = pays.find((p) => p.is_default) || pays[0];
        if (defaultPay.method_type === 'Tarjeta') {
          setPaymentMethod('Tarjeta');
          setCardReference(defaultPay.reference_hint || defaultPay.alias || '');
        } else {
          setPaymentMethod('Pago en casa');
        }
      }
    }

    loadBuyerPrefs();
    return () => {
      active = false;
    };
  }, [user?.email, product?.id]);

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-extrabold text-slate-900">Producto no encontrado</h2>
        <p className="text-slate-500 mt-2">
          El enlace puede haber cambiado o el producto ya no está disponible.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 mt-6 bg-[#123B5D] text-white font-bold px-5 py-2.5 rounded-xl"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al catálogo
        </Link>
      </div>
    );
  }

  const images =
    product.images && product.images.length > 0
      ? product.images
      : ['https://placehold.co/800x800/e2e8f0/123B5D?text=Market+Colombia'];

  const variantEntries = normalizeVariantEntries(
    product.variants,
    product.model_images,
    images
  );
  const secondaryOptions = normalizeSecondaryOptions(product);
  const enabledGuides = normalizeEnabledGuides(product);

  const mainImageSrc =
    customPreviewImage || images[selectedImageIdx] || images[0];

  const category = categories.find((c) => c.id === product.category_id);
  const isInStock = product.is_available && Number(product.stock_quantity) > 0;

  const hasReviews = Array.isArray(reviews) && reviews.length > 0;
  const computedReviewsAvg = hasReviews
    ? reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / reviews.length
    : null;
  const ratingValue = Number(
    computedReviewsAvg !== null ? computedReviewsAvg : product.rating_override || 5
  ).toFixed(1);

  const isCol = product.shipping_type === 'Envío Col';
  const offerDetails = getPriceOfferDetails(product);

  const videoUrl = (product.video_url || '').trim();
  const youtubeEmbedUrl = getYoutubeEmbedUrl(videoUrl);

  const customSpecs = Array.isArray(product.custom_specs)
    ? product.custom_specs.filter(
        (s) => (s?.label || '').trim() && (s?.value || '').trim()
      )
    : [];

  const combinedVariantLabel = [selectedVariant, selectedSubmodel]
    .filter(Boolean)
    .join(' · ');

  const currentUserEmail = (user?.email || '').trim().toLowerCase();
  const currentUserAuthorName = (
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (user?.email ? user.email.split('@')[0] : '') ||
    ''
  )
    .trim()
    .toLowerCase();

  const canCurrentUserEditReview = (rev) => {
    if (!currentUserEmail) return false;
    const revEmail = String(rev?.buyer_email || rev?.author_email || '')
      .trim()
      .toLowerCase();
    if (revEmail) return revEmail === currentUserEmail;
    const revAuthor = String(rev?.author_name || '').trim().toLowerCase();
    return Boolean(revAuthor && currentUserAuthorName && revAuthor === currentUserAuthorName);
  };

  const handleSelectVariant = (entry) => {
    setSelectedVariant(entry.label);
    playSoftSound('tap');
    if (entry.imageIdx >= 0) {
      setSelectedImageIdx(entry.imageIdx);
      setCustomPreviewImage('');
    } else if (entry.imageUrl) {
      setCustomPreviewImage(entry.imageUrl);
    }
  };

  const handleSelectThumbnail = (index) => {
    setSelectedImageIdx(index);
    setCustomPreviewImage('');
    playSoftSound('tap');
  };

  const handleAddCurrentToCart = () => {
    if (!isInStock) return;
    const qtyToAdd = Math.max(
      1,
      Math.min(Number(quantity) || 1, Number(product.stock_quantity) || 1)
    );

    const cartPayload = {
      productId: product.id,
      slug: product.slug,
      title: product.title,
      image: mainImageSrc,
      selectedImage: mainImageSrc,
      snapshot: { image: mainImageSrc },
      sellerName: product.seller_name || 'Market Colombia Oficial',
      shippingType: product.shipping_type || 'Envío Col',
      variant: selectedVariant || '',
      submodel: selectedSubmodel || '',
      unitPrice: Number(product.price) || 0,
      quantity: qtyToAdd,
    };

    if (typeof onAddToCart === 'function') {
      onAddToCart(cartPayload);
    } else {
      try {
        const key = 'mc_cart_items_v1';
        const raw = localStorage.getItem(key);
        const list = raw ? JSON.parse(raw) : [];
        const safeList = Array.isArray(list) ? list : [];
        const lineKey = [
          String(product.id),
          String(selectedVariant || '').toLowerCase(),
          String(selectedSubmodel || '').toLowerCase(),
        ].join('__');
        const idx = safeList.findIndex((i) => i.lineKey === lineKey);
        if (idx >= 0) {
          safeList[idx] = {
            ...safeList[idx],
            image: mainImageSrc,
            selectedImage: mainImageSrc,
            snapshot: { image: mainImageSrc },
            quantity: (Number(safeList[idx].quantity) || 0) + qtyToAdd,
          };
        } else {
          safeList.push({
            ...cartPayload,
            lineKey,
            addedAt: new Date().toISOString(),
          });
        }
        localStorage.setItem(key, JSON.stringify(safeList));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('mc:cart-updated'));
        }
      } catch {
        // Ignorar errores de almacenamiento local
      }
    }

    setCartAddedNotice(
      `Agregado al carrito: ${product.title}${
        combinedVariantLabel ? ` (${combinedVariantLabel})` : ''
      } × ${qtyToAdd}.`
    );
    playSoftSound('success');
  };

  const uploadPhotosToStorage = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return [];
    const uploaded = [];
    const hybridUpload =
      typeof mediaStorage?.uploadMediaHybrid === 'function'
        ? mediaStorage.uploadMediaHybrid
        : null;

    for (const file of files) {
      let uploadedUrl = '';
      let provider = 'supabase';

      if (hybridUpload) {
        try {
          const res = await hybridUpload(file, {
            folder: 'market-colombia/reviews',
            preferCloudinary: true,
          });
          if (res?.url) {
            uploadedUrl = res.url;
            provider = res.provider || 'cloudinary';
          }
        } catch {
          uploadedUrl = '';
        }
      }

      if (!uploadedUrl) {
        const ext = (file.name || 'jpg').split('.').pop() || 'jpg';
        const fileName = `reviews/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from('market-images').upload(fileName, file, {
          cacheControl: '31536000',
          upsert: false,
        });
        if (!error) {
          const { data: pub } = supabase.storage.from('market-images').getPublicUrl(fileName);
          uploadedUrl = pub?.publicUrl || '';
          provider = 'supabase';
        }
      }

      if (uploadedUrl) {
        uploaded.push({
          type: 'image',
          name: file.name,
          url: uploadedUrl,
          provider,
        });
      }
    }
    return uploaded;
  };

  const handleBuyerPhotoSelect = async (e) => {
    const files = e.target.files;
    e.target.value = '';
    if (!files || files.length === 0) return;
    setUploadingReviewPhoto(true);
    setReviewMsg('');
    const uploaded = await uploadPhotosToStorage(files);
    setBuyerPhotoAttachments((prev) => [...prev, ...uploaded]);
    setUploadingReviewPhoto(false);
    if (uploaded.length > 0) playSoftSound('success');
  };

  const handleCreateBuyerReview = async (e) => {
    e.preventDefault();
    setReviewMsg('');
    if (!user?.email) {
      setReviewMsg('Inicia sesión para publicar tu reseña.');
      return;
    }
    if (!hasVerifiedPurchase) {
      setReviewMsg(
        'La reseña de compra verificada se habilita automáticamente al comprar este producto con tu cuenta.'
      );
      return;
    }
    if (!newReviewComment.trim()) {
      setReviewMsg('Escribe un comentario para tu reseña.');
      return;
    }

    setSubmittingReview(true);
    const authorName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email.split('@')[0] ||
      'Comprador';

    const basePayload = {
      product_id: product.id,
      author_name: authorName,
      rating: Number(newReviewRating) || 5,
      comment: newReviewComment.trim(),
      review_date: new Date().toISOString().split('T')[0],
    };

    const fullPayload = {
      ...basePayload,
      buyer_email: user.email.toLowerCase(),
      badge_label: newReviewBadge,
      attachments: buyerPhotoAttachments,
    };

    let { error } = await supabase.from('product_reviews').insert([fullPayload]);
    if (error) {
      const fallback = await supabase.from('product_reviews').insert([basePayload]);
      error = fallback.error;
    }

    setSubmittingReview(false);
    if (error) {
      setReviewMsg('No se pudo guardar la reseña: ' + error.message);
      return;
    }

    if (typeof onNotifyEvent === 'function') {
      onNotifyEvent({
        dedupId: `review_new_${product.id}_${Date.now()}`,
        category: 'reviews',
        groupKey: `product_${product.id}`,
        title: `Nueva reseña en ${product.title}`,
        body: `${authorName} calificó con ${Number(newReviewRating) || 5} ★`,
        url: `/producto/${product.slug || product.id}`,
      });
    }

    setNewReviewComment('');
    setNewReviewRating(5);
    setBuyerPhotoAttachments([]);
    setShowReviewForm(false);
    setReviewMsg('¡Reseña publicada con éxito!');
    playSoftSound('success');
    clearReviewsCache(product.id);
    await loadReviews({ force: true });
  };

  const handleStartEditOwnReview = (rev) => {
    setEditingReviewId(rev.id);
    setEditReviewComment(rev.comment || '');
    setEditReviewRating(Number(rev.rating) || 5);
    setEditReviewBadge(rev.badge_label || 'Compra verificada');
    setEditReviewPhotos(parseReviewAttachments(rev));
    setReviewMsg('');
    playSoftSound('edit');
  };

  const handleEditReviewPhotosSelect = async (e) => {
    const files = e.target.files;
    e.target.value = '';
    if (!files || files.length === 0) return;
    setUploadingReviewPhoto(true);
    const uploaded = await uploadPhotosToStorage(files);
    setEditReviewPhotos((prev) => [...prev, ...uploaded]);
    setUploadingReviewPhoto(false);
    if (uploaded.length > 0) playSoftSound('success');
  };

  const handleSaveEditedOwnReview = async (e) => {
    e.preventDefault();
    if (!editingReviewId || !editReviewComment.trim()) return;
    setSavingEditReview(true);
    setReviewMsg('');

    const baseUpdate = {
      rating: Number(editReviewRating) || 5,
      comment: editReviewComment.trim(),
    };

    const fullUpdate = {
      ...baseUpdate,
      badge_label: editReviewBadge,
      attachments: editReviewPhotos,
    };

    let { error } = await supabase
      .from('product_reviews')
      .update(fullUpdate)
      .eq('id', editingReviewId);

    if (error) {
      const fallback = await supabase
        .from('product_reviews')
        .update(baseUpdate)
        .eq('id', editingReviewId);
      error = fallback.error;
    }

    setSavingEditReview(false);
    if (error) {
      setReviewMsg('No se pudo actualizar tu reseña: ' + error.message);
      return;
    }

    if (typeof onNotifyEvent === 'function') {
      onNotifyEvent({
        dedupId: `review_edit_${editingReviewId}_${Date.now()}`,
        category: 'reviews',
        groupKey: `product_${product.id}`,
        title: `Reseña actualizada en ${product.title}`,
        body: `Calificación actualizada a ${Number(editReviewRating) || 5} ★`,
        url: `/producto/${product.slug || product.id}`,
      });
    }

    setEditingReviewId(null);
    setEditReviewPhotos([]);
    setReviewMsg('Tu reseña fue actualizada.');
    playSoftSound('success');
    clearReviewsCache(product.id);
    await loadReviews({ force: true });
  };

  const handleDeleteOwnReview = async (rev) => {
    if (!rev?.id || !canCurrentUserEditReview(rev)) return;
    if (typeof window !== 'undefined') {
      const ok = window.confirm('¿Eliminar tu reseña de este producto?');
      if (!ok) return;
    }

    setDeletingReviewId(rev.id);
    setReviewMsg('');
    const { error } = await supabase.from('product_reviews').delete().eq('id', rev.id);
    setDeletingReviewId(null);

    if (error) {
      setReviewMsg('No se pudo eliminar tu reseña: ' + error.message);
      return;
    }

    if (editingReviewId === rev.id) {
      setEditingReviewId(null);
      setEditReviewPhotos([]);
    }

    const nextList = reviews.filter((item) => item.id !== rev.id);
    setReviews(nextList);
    writeReviewsCache(product.id, nextList);
    setReviewMsg('Tu reseña fue eliminada.');
    playSoftSound('tap');
  };

  const handleQuickLogin = async (e) => {
    e.preventDefault();
    setOrderError('');
    const cleanEmail = quickEmail.trim().toLowerCase();
    if (!cleanEmail || !quickPassword) {
      setOrderError('Ingresa tu correo y contraseña.');
      return;
    }
    setQuickAuthLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: quickPassword,
    });
    setQuickAuthLoading(false);
    if (error) {
      setOrderError('No se pudo iniciar sesión: ' + error.message);
    } else {
      playSoftSound('success');
    }
  };

  const handleToggleFavorite = async () => {
    if (!user?.email) {
      alert('Inicia sesión para guardar este producto en tus favoritos.');
      return;
    }
    if (togglingFav) return;

    setTogglingFav(true);
    if (isFavorite) {
      await supabase
        .from('buyer_favorites')
        .delete()
        .ilike('buyer_email', user.email)
        .eq('product_id', product.id);
      setIsFavorite(false);
      updateFavsCacheItem(user.email, product.id, false);
    } else {
      await supabase.from('buyer_favorites').insert([
        {
          buyer_email: user.email.toLowerCase(),
          product_id: product.id,
        },
      ]);
      setIsFavorite(true);
      updateFavsCacheItem(user.email, product.id, true);
      playSoftSound('success');
    }
    setTogglingFav(false);
  };

  const handleSelectSavedAddress = (addrId) => {
    setSelectedAddressId(addrId);
    const chosen = savedAddresses.find((a) => a.id === addrId);
    if (!chosen) return;
    const fullAddr = chosen.city_department
      ? `${chosen.address_line} (${chosen.city_department})`
      : chosen.address_line;
    setDeliveryAddress(fullAddr);
    setDeliveryNotes(chosen.notes || '');
  };

  const handleStartBuy = () => {
    if (!isInStock) return;
    setOrderError('');
    setCheckoutOpen(true);
    playSoftSound('tap');
  };

  const handleConfirmPurchase = async (e) => {
    e.preventDefault();
    setOrderError('');

    if (!user) {
      setOrderError('Debes iniciar sesión para confirmar el pedido.');
      return;
    }
    if (!deliveryAddress.trim()) {
      setOrderError('La dirección de entrega es obligatoria.');
      return;
    }
    if (paymentMethod === 'Tarjeta' && !cardReference.trim()) {
      setOrderError('Ingresa los números completos de la tarjeta.');
      return;
    }

    setSubmittingOrder(true);
    const orderCode = generateOrderCode();
    const qtySafe = Math.max(1, Number(quantity) || 1);
    const totalPrice = (Number(product.price) || 0) * qtySafe;
    const requiresConfirm = totalPrice >= HIGH_VALUE_THRESHOLD_COP;

    const payload = {
      order_code: orderCode,
      product_id: product.id,
      product_name: product.title,
      product_image: mainImageSrc || null,
      product_price: totalPrice,
      selected_variant: combinedVariantLabel || null,
      quantity: qtySafe,
      seller_name: product.seller_name || 'Market Colombia Oficial',
      shipping_type: product.shipping_type,
      buyer_name:
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Comprador Market Colombia',
      buyer_email: user.email,
      delivery_address: deliveryAddress.trim(),
      delivery_notes: deliveryNotes.trim() || null,
      payment_method: paymentMethod,
      card_reference: paymentMethod === 'Tarjeta' ? cardReference.trim() : null,
      status: 'Nuevo',
      requires_buyer_confirmation: requiresConfirm,
      confirmation_status: requiresConfirm ? 'Pendiente' : null,
      last_status_seen_by_buyer: false,
    };

    const { error } = await supabase.from('orders').insert([payload]);

    setSubmittingOrder(false);

    if (error) {
      setOrderError('No se pudo registrar el pedido: ' + error.message);
      return;
    }

    if (typeof onNotifyEvent === 'function') {
      onNotifyEvent({
        dedupId: `order_new_${orderCode}`,
        category: 'orders',
        groupKey: `order_${orderCode}`,
        orderCode,
        status: 'Nuevo',
        amount: totalPrice,
        needsConfirm: requiresConfirm,
        thumbnail: mainImageSrc,
        productName: product.title,
        title: requiresConfirm
          ? `Pedido ${orderCode} · Confirmación requerida`
          : `Pedido ${orderCode} confirmado`,
        body: `${product.title} × ${qtySafe} (${formatCOP(totalPrice)})`,
        url: `/perfil?tab=orders&code=${encodeURIComponent(orderCode)}`,
      });
    }

    setConfirmedOrder(payload);
    setCheckoutOpen(false);
    setCardReference('');
    setHasVerifiedPurchase(true);
    setNewReviewBadge('Compra verificada');
    setShowReviewForm(true);
    playSoftSound('success');
  };

  const currentCartCount = Array.isArray(cartItems)
    ? cartItems.reduce((acc, item) => acc + (Number(item.quantity) || 0), 0)
    : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 pt-6 pb-12">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#123B5D] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al catálogo
        </Link>

        <div className="flex items-center gap-2">
          {category && (
            <span className="text-xs font-semibold bg-slate-200/80 text-slate-700 px-3 py-1 rounded-full">
              Categoría: {category.name}
            </span>
          )}
          <button
            type="button"
            onClick={handleToggleFavorite}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
              isFavorite
                ? 'bg-red-50 border-[#D94F4F] text-[#D94F4F]'
                : 'bg-white border-slate-300 text-slate-700 hover:border-[#D94F4F] hover:text-[#D94F4F]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            <span>{isFavorite ? 'Guardado en favoritos' : 'Guardar en favoritos'}</span>
          </button>
        </div>
      </div>

      {confirmedOrder && (
        <div className="mb-8 bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-6 shadow-md">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                Pedido confirmado exitosamente
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                Tu pedido con ID <span className="text-[#123B5D]">{confirmedOrder.order_code}</span>{' '}
                se ha confirmado
              </h2>
              <p className="text-sm text-slate-700 mt-1">
                Puedes hacer seguimiento desde{' '}
                <Link to="/perfil" className="font-bold text-[#123B5D] underline">
                  Mi Perfil → Mis pedidos
                </Link>{' '}
                o dejar tu reseña de <strong>Compra verificada</strong> más abajo en esta misma
                página.
              </p>

              {confirmedOrder.requires_buyer_confirmation && (
                <p className="mt-2 text-xs font-bold text-amber-900 bg-amber-100 border border-amber-300 px-3 py-2 rounded-xl">
                  Monto igual o mayor a 500.000 COP: este pedido quedó marcado como{' '}
                  <strong>Pendiente de confirmación</strong> en tu perfil y campana.
                </p>
              )}

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-4 rounded-xl border border-emerald-200 text-xs sm:text-sm">
                <p>
                  <strong>Producto:</strong> {confirmedOrder.product_name}{' '}
                  {confirmedOrder.selected_variant ? `(${confirmedOrder.selected_variant})` : ''}
                </p>
                <p>
                  <strong>Cantidad y total:</strong> {confirmedOrder.quantity} ud. ·{' '}
                  {formatCOP(confirmedOrder.product_price)}
                </p>
                <p>
                  <strong>Modalidad de envío:</strong> {confirmedOrder.shipping_type} (Gratis)
                </p>
                <p>
                  <strong>Forma de pago:</strong> {confirmedOrder.payment_method}
                  {confirmedOrder.card_reference ? ` (${confirmedOrder.card_reference})` : ''}
                </p>
                <p className="sm:col-span-2">
                  <strong>Dirección de entrega:</strong> {confirmedOrder.delivery_address}
                </p>
                {confirmedOrder.delivery_notes && (
                  <p className="sm:col-span-2">
                    <strong>Notas adicionales:</strong> {confirmedOrder.delivery_notes}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="aspect-square w-full max-h-[520px] bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 flex items-center justify-center">
            <img
              src={mainImageSrc}
              alt={product.title}
              className="w-full h-full object-contain"
            />
          </div>

          {images.length > 1 && (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
              {images.map((imgUrl, index) => {
                const isSelected = !customPreviewImage && selectedImageIdx === index;
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => handleSelectThumbnail(index)}
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 shrink-0 transition ${
                      isSelected
                        ? 'border-[#123B5D] ring-2 ring-[#F2C14E]'
                        : 'border-slate-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`Vista ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-800 font-semibold px-3 py-1 rounded-full">
                  <Store className="w-3.5 h-3.5 text-[#123B5D]" />
                  Vendido por: {product.seller_name || 'Market Colombia Oficial'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOpenSellerModal(true);
                    playSoftSound('tap');
                  }}
                  className="text-xs font-extrabold text-[#123B5D] underline hover:text-[#0C2942]"
                >
                  Ver perfil
                </button>
              </div>

              {isInStock ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                  <PackageCheck className="w-4 h-4" />
                  Disponible ({product.stock_quantity} unidades)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#D94F4F] font-bold">
                  <PackageX className="w-4 h-4" />
                  Agotado
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
              {product.title}
            </h1>

            <div className="flex flex-wrap items-center gap-3 text-sm">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= Math.round(Number(ratingValue))
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                ))}
                <span className="font-bold text-slate-800 ml-1">{ratingValue}</span>
              </div>

              {product.show_public_stats && Number(product.monthly_sales_count) > 0 && (
                <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full font-semibold">
                  {product.monthly_sales_label || 'Ventas este mes'}: +
                  {product.monthly_sales_count}
                </span>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-3xl sm:text-4xl font-black text-[#123B5D] leading-none">
                    {offerDetails.formattedCurrent}
                  </span>
                  {offerDetails.hasDiscount && offerDetails.formattedCompare && (
                    <span className="text-sm sm:text-base font-semibold text-slate-400 line-through">
                      {offerDetails.formattedCompare}
                    </span>
                  )}
                </div>

                {offerDetails.hasDiscount && (
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-xs font-extrabold">
                      -{offerDetails.discountPercent}%
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                      Ahorra {offerDetails.formattedSavings}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-[11px] font-medium text-slate-500">
                Precio en pesos colombianos (COP)
              </p>

              <div className="pt-1 flex items-center gap-2 text-xs font-bold">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${
                    isCol
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-sky-100 text-sky-900'
                  }`}
                >
                  {isCol ? <Truck className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                  {product.shipping_type} — GRATIS
                </span>
              </div>
            </div>

            {variantEntries.length > 0 && (
              <div className="pt-1">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                  Selecciona modelo / color:{' '}
                  <span className="text-[#123B5D]">{selectedVariant}</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {variantEntries.map((entry) => {
                    const isSelected = selectedVariant === entry.label;
                    const previewThumb =
                      entry.imageUrl || (entry.imageIdx >= 0 ? images[entry.imageIdx] : '');
                    return (
                      <button
                        key={entry.label}
                        type="button"
                        onClick={() => handleSelectVariant(entry)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border-2 transition ${
                          isSelected
                            ? 'border-[#123B5D] bg-[#123B5D] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {previewThumb && (
                          <img
                            src={previewThumb}
                            alt=""
                            className="w-5 h-5 rounded-md object-cover shrink-0 border border-white/40"
                          />
                        )}
                        <span>{entry.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {secondaryOptions.length > 0 && (
              <div className="pt-1">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                  Submodelo / talla:{' '}
                  <span className="text-[#123B5D]">{selectedSubmodel}</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {secondaryOptions.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => {
                        setSelectedSubmodel(sub);
                        playSoftSound('tap');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition ${
                        selectedSubmodel === sub
                          ? 'border-[#123B5D] bg-[#123B5D] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {enabledGuides.length > 0 && (
              <div className="pt-1 space-y-2">
                <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Guías disponibles para este producto
                </span>
                <div className="flex flex-wrap gap-2">
                  {enabledGuides.map((guide, idx) => {
                    const key = `${guide.title}-${idx}`;
                    const isOpen = activeGuideKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setActiveGuideKey(isOpen ? '' : key);
                          playSoftSound('tap');
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                          isOpen
                            ? 'bg-amber-50 border-amber-400 text-[#123B5D]'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#123B5D]'
                        }`}
                      >
                        <GuideIcon title={guide.title} />
                        <span>{guide.title}</span>
                      </button>
                    );
                  })}
                </div>

                {activeGuideKey && (() => {
                  const found = enabledGuides.find(
                    (g, i) => `${g.title}-${i}` === activeGuideKey
                  );
                  if (!found) return null;
                  return (
                    <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-slate-700 space-y-1">
                      <p className="font-extrabold text-[#123B5D]">{found.title}</p>
                      <p className="leading-relaxed whitespace-pre-line">
                        {found.content ||
                          'Consulta las medidas, especificaciones y casillas del producto más abajo antes de elegir tu opción.'}
                      </p>
                    </div>
                  );
                })()}
              </div>
            )}

            {product.short_description && (
              <p className="text-sm text-slate-600 leading-relaxed">{product.short_description}</p>
            )}
          </div>

          <div className="pt-2 space-y-3">
            {!checkoutOpen ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!isInStock}
                    onClick={handleAddCurrentToCart}
                    className={`w-full py-3.5 px-4 rounded-2xl font-extrabold text-sm border-2 flex items-center justify-center gap-2 transition ${
                      isInStock
                        ? 'border-[#123B5D] bg-white hover:bg-slate-50 text-[#123B5D]'
                        : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>Agregar al carrito</span>
                  </button>

                  <button
                    type="button"
                    disabled={!isInStock}
                    onClick={handleStartBuy}
                    className={`w-full py-3.5 px-5 rounded-2xl font-extrabold text-sm sm:text-base shadow-md transition ${
                      isInStock
                        ? 'bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D]'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isInStock ? 'Comprar ahora' : 'Producto agotado'}
                  </button>
                </div>

                {cartAddedNotice && (
                  <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{cartAddedNotice}</span>
                    <Link
                      to="/perfil?tab=cart"
                      className="font-extrabold text-[#123B5D] underline"
                    >
                      Ir al carrito{currentCartCount > 0 ? ` (${currentCartCount})` : ''}
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 sm:p-5 rounded-2xl border-2 border-[#123B5D] bg-slate-50 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-[#123B5D] text-base">
                    Completar tu pedido
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(false)}
                    className="text-xs text-slate-500 hover:underline"
                  >
                    Cancelar
                  </button>
                </div>

                {!user ? (
                  <form
                    onSubmit={handleQuickLogin}
                    className="bg-white p-4 rounded-xl border border-slate-200 space-y-3"
                  >
                    <p className="text-sm font-semibold text-slate-800">
                      Inicia sesión con tu correo y contraseña para continuar
                    </p>
                    <input
                      type="email"
                      required
                      placeholder="Correo electrónico"
                      value={quickEmail}
                      onChange={(e) => setQuickEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="password"
                      required
                      placeholder="Contraseña"
                      value={quickPassword}
                      onChange={(e) => setQuickPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    {orderError && (
                      <p className="text-xs font-semibold text-[#D94F4F] bg-red-50 p-2 rounded-lg">
                        {orderError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={quickAuthLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-bold text-sm shadow transition"
                    >
                      {quickAuthLoading ? 'Iniciando sesión...' : 'Iniciar sesión'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmPurchase} className="space-y-3">
                    <div className="bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                      <span className="text-slate-500">Comprador:</span>
                      <strong className="text-slate-900 truncate max-w-[200px]">
                        {user.email}
                      </strong>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Cantidad
                        </label>
                        <input
                          type="number"
                          min="1"
                          max={product.stock_quantity || 1}
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Total a pagar
                        </label>
                        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-extrabold text-[#123B5D]">
                          {formatCOP((Number(product.price) || 0) * Math.max(1, Number(quantity) || 1))}
                        </div>
                      </div>
                    </div>

                    {savedAddresses.length > 0 && (
                      <div>
                        <label className="block text-xs font-bold text-[#123B5D] mb-1">
                          Usar dirección guardada en tu perfil
                        </label>
                        <select
                          value={selectedAddressId}
                          onChange={(e) => handleSelectSavedAddress(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white font-semibold"
                        >
                          {savedAddresses.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.label}: {a.address_line}
                              {a.city_department ? ` (${a.city_department})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        <MapPin className="w-3.5 h-3.5 inline mr-1 text-[#D94F4F]" />
                        Dirección de entrega (Obligatoria) *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Ej: Calle 10 # 5-20, Barrio Centro, Ciudad / Departamento"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Notas o instrucciones opcionales
                      </label>
                      <textarea
                        rows="2"
                        placeholder="Ej: Entregar entre 2:00 pm y 5:00 pm, apartamento piso 3, portería..."
                        value={deliveryNotes}
                        onChange={(e) => setDeliveryNotes(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-slate-700">
                          Forma de pago *
                        </label>
                        {savedPayments.length > 0 && (
                          <span className="text-[11px] text-emerald-700 font-semibold">
                            Preferencia cargada
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('Pago en casa')}
                          className={`p-2.5 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 ${
                            paymentMethod === 'Pago en casa'
                              ? 'border-[#123B5D] bg-[#123B5D] text-white'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <Banknote className="w-4 h-4" />
                          Pago en casa
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('Tarjeta')}
                          className={`p-2.5 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 ${
                            paymentMethod === 'Tarjeta'
                              ? 'border-[#123B5D] bg-[#123B5D] text-white'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <CreditCard className="w-4 h-4" />
                          Tarjeta
                        </button>
                      </div>
                    </div>

                    {paymentMethod === 'Tarjeta' && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Número completo de tarjeta *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Ingresa los números completos de la tarjeta"
                          value={cardReference}
                          onChange={(e) => setCardReference(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                        />
                      </div>
                    )}

                    {orderError && (
                      <p className="text-xs font-semibold text-[#D94F4F] bg-red-50 p-2.5 rounded-xl border border-red-200">
                        {orderError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow transition"
                    >
                      {submittingOrder ? 'Confirmando pedido...' : 'Confirmar pedido ahora'}
                    </button>
                  </form>
                )}
              </div>
            )}

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs text-slate-600">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Compra protegida en Market Colombia:</strong> precio fijo real en COP y
                  seguimiento de estado desde tu perfil.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <RotateCcw className="w-4 h-4 text-[#123B5D] shrink-0 mt-0.5" />
                <span>
                  <strong>Devoluciones y reembolsos:</strong> si algo no llega como esperabas,
                  puedes abrir una solicitud directa en{' '}
                  <Link to="/perfil" className="font-bold text-[#123B5D] hover:underline">
                    Mi Perfil
                  </Link>
                  .
                </span>
              </div>
              <div className="flex items-start gap-2">
                <HelpCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  ¿Dudas antes o después de comprar? Revisa la sección{' '}
                  <Link to="/perfil" className="font-bold text-[#123B5D] hover:underline">
                    Pagos y Ayuda
                  </Link>
                  .
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {videoUrl && (
        <section className="mt-8 bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Video className="w-5 h-5 text-[#123B5D]" />
            <h2 className="text-xl font-extrabold text-slate-900">Video del producto</h2>
          </div>

          <div className="max-w-3xl rounded-2xl overflow-hidden border border-slate-200 bg-slate-950">
            {youtubeEmbedUrl ? (
              <div className="aspect-video w-full">
                <iframe
                  src={youtubeEmbedUrl}
                  title={`Video de ${product.title}`}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : videoUnlocked ? (
              <video
                src={videoUrl}
                controls
                autoPlay
                playsInline
                preload="metadata"
                className="w-full max-h-[460px] mx-auto"
              />
            ) : (
              <div className="p-8 text-center text-white space-y-3">
                <p className="text-sm text-slate-200">
                  Video alojado en enlace externo/Cloudinary (carga bajo demanda para ahorrar datos).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setVideoUnlocked(true);
                    playSoftSound('tap');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F2C14E] text-[#123B5D] font-extrabold text-xs"
                >
                  <Video className="w-4 h-4" /> Cargar y reproducir video
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="mt-8 bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">Reseñas de compradores</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Opiniones de compradores en Market Colombia
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {hasVerifiedPurchase && (
              <button
                type="button"
                onClick={() => {
                  setShowReviewForm((prev) => !prev);
                  playSoftSound('tap');
                }}
                className="px-4 py-2 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-extrabold"
              >
                {showReviewForm ? 'Ocultar reseña' : 'Escribir reseña de compra'}
              </button>
            )}

            <div className="flex items-center gap-3 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200">
              <span className="text-2xl font-black text-[#123B5D]">{ratingValue}</span>
              <div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= Math.round(Number(ratingValue))
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-slate-500">
                  {reviews.length} {reviews.length === 1 ? 'reseña' : 'reseñas'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {showReviewForm && (
          <form
            onSubmit={handleCreateBuyerReview}
            className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#123B5D]">
                Tu reseña ({newReviewBadge})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={newReviewRating}
                  onChange={(e) => setNewReviewRating(e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-1 text-xs font-bold bg-white"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} ★
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-slate-300 hover:border-[#123B5D] text-xs font-bold text-[#123B5D] cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{uploadingReviewPhoto ? 'Subiendo...' : 'Fotos'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleBuyerPhotoSelect}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <textarea
              rows="2"
              placeholder="Cuéntanos cómo te fue con este producto..."
              value={newReviewComment}
              onChange={(e) => setNewReviewComment(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
            />

            {buyerPhotoAttachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {buyerPhotoAttachments.map((att, idx) => (
                  <div
                    key={idx}
                    className="relative w-14 h-14 rounded-lg overflow-hidden border bg-white"
                  >
                    <img src={att.url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setBuyerPhotoAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute top-0 right-0 bg-red-600 text-white text-[10px] px-1"
                    >
                      X
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingReview}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
              >
                {submittingReview ? 'Publicando...' : 'Publicar reseña'}
              </button>
            </div>
          </form>
        )}

        {reviewMsg && (
          <p className="text-xs font-bold text-[#123B5D]">{reviewMsg}</p>
        )}

        {loadingReviews ? (
          <p className="text-sm text-slate-500 py-4">Cargando reseñas...</p>
        ) : reviews.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Este producto aún no tiene reseñas escritas.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {reviews.map((rev) => {
              const atts = parseReviewAttachments(rev);
              const isOwnReview = canCurrentUserEditReview(rev);
              const isEditingThis = editingReviewId === rev.id;

              return (
                <div key={rev.id} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-[#123B5D] text-white flex items-center justify-center text-xs font-bold">
                        <User className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-bold text-sm text-slate-900">{rev.author_name}</span>
                      {rev.badge_label && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {rev.badge_label}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {isOwnReview && !isEditingThis && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartEditOwnReview(rev)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#123B5D]"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Editar
                          </button>
                          <button
                            type="button"
                            disabled={deletingReviewId === rev.id}
                            onClick={() => handleDeleteOwnReview(rev)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-bold text-[#D94F4F] disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {deletingReviewId === rev.id ? 'Borrando...' : 'Eliminar'}
                          </button>
                        </>
                      )}
                      <span className="text-xs text-slate-400">{rev.review_date}</span>
                    </div>
                  </div>

                  {isEditingThis ? (
                    <form
                      onSubmit={handleSaveEditedOwnReview}
                      className="p-3.5 rounded-2xl bg-slate-50 border border-slate-300 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#123B5D]">
                          Editar tu reseña
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={editReviewBadge}
                            onChange={(e) => setEditReviewBadge(e.target.value)}
                            className="rounded-xl border border-slate-300 px-2.5 py-1 text-xs font-bold bg-white"
                          >
                            <option value="Compra verificada">Compra verificada</option>
                            <option value="Compra verificada · Devolución">
                              Compra verificada · Devolución
                            </option>
                          </select>
                          <select
                            value={editReviewRating}
                            onChange={(e) => setEditReviewRating(e.target.value)}
                            className="rounded-xl border border-slate-300 px-2.5 py-1 text-xs font-bold bg-white"
                          >
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n} ★
                              </option>
                            ))}
                          </select>
                          <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-slate-300 hover:border-[#123B5D] text-xs font-bold text-[#123B5D] cursor-pointer">
                            <Camera className="w-3.5 h-3.5" />
                            <span>{uploadingReviewPhoto ? 'Subiendo...' : 'Fotos'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={handleEditReviewPhotosSelect}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      <textarea
                        rows="2"
                        value={editReviewComment}
                        onChange={(e) => setEditReviewComment(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
                      />

                      {editReviewPhotos.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {editReviewPhotos.map((att, idx) => (
                            <div
                              key={idx}
                              className="relative w-14 h-14 rounded-lg overflow-hidden border bg-white"
                            >
                              <img src={att.url} alt="" className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() =>
                                  setEditReviewPhotos((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                className="absolute top-0 right-0 bg-red-600 text-white text-[10px] px-1"
                              >
                                X
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingReviewId(null)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700"
                        >
                          <X className="w-3.5 h-3.5" /> Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={savingEditReview}
                          className="px-4 py-1.5 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-extrabold"
                        >
                          {savingEditReview ? 'Guardando...' : 'Guardar cambios'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= rev.rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300'
                            }`}
                          />
                        ))}
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed">{rev.comment}</p>

                      {atts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {atts.map((att, idx) =>
                            att.type === 'image' ? (
                              <a
                                key={idx}
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                className="w-16 h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 shrink-0"
                              >
                                <img
                                  src={att.url}
                                  alt={att.name || 'Foto'}
                                  className="w-full h-full object-cover"
                                />
                              </a>
                            ) : (
                              <a
                                key={idx}
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#123B5D]"
                              >
                                {att.type === 'link' ? (
                                  <ExternalLink className="w-3.5 h-3.5" />
                                ) : (
                                  <FileText className="w-3.5 h-3.5" />
                                )}
                                <span>{att.name || 'Archivo'}</span>
                              </a>
                            )
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-8 bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-8 space-y-6">
        <h2 className="text-xl font-extrabold text-slate-900 border-b border-slate-200 pb-4">
          Detalles del producto
        </h2>

        {customSpecs.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customSpecs.map((spec, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between"
              >
                <span className="text-xs font-semibold text-slate-500">{spec.label}</span>
                <p className="text-sm font-extrabold text-slate-900 mt-1">{spec.value}</p>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {product.brand && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="text-xs font-bold uppercase text-slate-400 block">Marca</span>
              <p className="text-sm font-bold text-slate-900 mt-1">{product.brand}</p>
            </div>
          )}

          {product.dimensions && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="text-xs font-bold uppercase text-slate-400 block">Medidas</span>
              <p className="text-sm font-bold text-slate-900 mt-1">{product.dimensions}</p>
            </div>
          )}

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-bold uppercase text-slate-400 block">
              Modalidad de envío
            </span>
            <p className="text-sm font-bold text-slate-900 mt-1">{product.shipping_type}</p>
          </div>
        </div>

        {product.specifications && (
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#123B5D] mb-2">
              Especificaciones técnicas
            </h3>
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {product.specifications}
            </div>
          </div>
        )}

        {(product.description || product.short_description) && (
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#123B5D] mb-2">
              Descripción general
            </h3>
            <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {product.description || product.short_description}
            </p>
          </div>
        )}
      </section>

      {openSellerModal && (
        <SellerProfileModal
          sellerId={product?.seller_id}
          sellerName={product?.seller_name || 'Market Colombia Oficial'}
          products={products || []}
          onClose={() => setOpenSellerModal(false)}
        />
      )}
    </div>
  );
}
