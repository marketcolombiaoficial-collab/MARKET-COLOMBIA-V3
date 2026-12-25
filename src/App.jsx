import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { supabase } from './lib/supabaseClient';
import { STORE_DEFAULTS } from './config/storeDefaults';
import {
  setGlobalCustomSounds,
  setSoundVolume,
  getSoundVolume,
  playOrResumeSound,
} from './utils/uiSounds';
import {
  registerServiceWorkerAndSubscribePush,
  dispatchExternalNotification,
  getNotificationDesign,
  playCustomNotificationSound,
  unlockNotificationAudio,
} from './utils/appNotifications';
import { startBlockWatcher } from './utils/userAccessGuard';
import { syncClientTelemetry } from './utils/clientTelemetry';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import LiveAlertBanner from './components/LiveAlertBanner';
import HomePage from './pages/HomePage';
import ProductDetailPage from './pages/ProductDetailPage';
import ProfilePage from './pages/ProfilePage';
import AdminPage from './pages/AdminPage';

const ADMIN_LEADER_EMAIL = 'marketcolombia.oficial@gmail.com';
const CART_STORAGE_KEY = 'mc_cart_items_v1';
const NOTIF_PREFS_STORAGE_KEY = 'mc_notification_prefs_v1';
const NOTIF_FEED_STORAGE_KEY = 'mc_notification_feed_v1';
const DEDUCTED_SHIPMENTS_KEY = 'mc_stock_deducted_shipments_v1';
const SESSION_VISIT_KEY = 'mc_visit_notified_v1';
const STORE_CACHE_KEY = 'mc_store_cache_v1';
const STORE_CACHE_TTL_MS = 3 * 60 * 1000;

const DEFAULT_NOTIFICATION_PREFS = {
  inAppBell: true,
  groupByOrder: true,
  webPushEnabled: false,
  orders: true,
  shipments: true,
  returns: true,
  mailbox: true,
  security: true,
  promo: true,
};

function safeReadStorageJson(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteStorageJson(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function readSessionCache(key, ttlMs) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > ttlMs) return null;
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

function writeSessionCache(key, data) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {}
}

function readInitialCartItems() {
  const parsed = safeReadStorageJson(CART_STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

function readNotificationPrefs() {
  const parsed = safeReadStorageJson(NOTIF_PREFS_STORAGE_KEY, null);
  if (!parsed || typeof parsed !== 'object') return DEFAULT_NOTIFICATION_PREFS;
  return { ...DEFAULT_NOTIFICATION_PREFS, ...parsed };
}

function readNotificationFeed() {
  const parsed = safeReadStorageJson(NOTIF_FEED_STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

function buildCartLineKey(item) {
  if (item?.lineKey) return String(item.lineKey);
  return [
    String(item?.productId || ''),
    String(item?.variant || '').trim().toLowerCase(),
    String(item?.submodel || '').trim().toLowerCase(),
    String(item?.selectedImage || item?.image || '').trim().toLowerCase(),
  ].join('__');
}

class SectionBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error: error || new Error('Error sin mensaje en la vista') };
  }
  componentDidCatch(error, info) {
    console.error(`MC_SECTION_ERROR[${this.props.name || 'sección'}]:`, error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="max-w-xl mx-auto my-10 p-6 rounded-2xl border border-red-200 bg-red-50 text-red-900 space-y-2">
          <h2 className="font-black text-base">
            Falló la vista ({this.props.name || 'sección'})
          </h2>
          <p className="text-xs font-mono break-all">
            {this.state.error?.name || 'Error'}: {this.state.error?.message || '(sin mensaje)'}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [storeSettings, setStoreSettings] = useState(STORE_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [user, setUser] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationItems, setNotificationItems] = useState(readNotificationFeed);
  const [notificationPrefs, setNotificationPrefs] = useState(readNotificationPrefs);
  const [activeBanner, setActiveBanner] = useState(null);
  const [blockedAccountInfo, setBlockedAccountInfo] = useState(null);
  const [cartItems, setCartItems] = useState(readInitialCartItems);

  const seenEventIdsRef = useRef(new Set());
  const bannerTimerRef = useRef(null);
  const lastLoginNotifiedRef = useRef('');

  const isLeaderAdmin =
    Boolean(user?.email) &&
    String(user.email).trim().toLowerCase() === ADMIN_LEADER_EMAIL;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onInteract = () => unlockNotificationAudio();
    window.addEventListener('pointerdown', onInteract, { once: true, passive: true });
    window.addEventListener('keydown', onInteract, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('keydown', onInteract);
    };
  }, []);

  useEffect(() => {
    safeWriteStorageJson(CART_STORAGE_KEY, cartItems);
  }, [cartItems]);

  useEffect(() => {
    safeWriteStorageJson(NOTIF_PREFS_STORAGE_KEY, notificationPrefs);
  }, [notificationPrefs]);

  useEffect(() => {
    safeWriteStorageJson(
      NOTIF_FEED_STORAGE_KEY,
      (Array.isArray(notificationItems) ? notificationItems : []).slice(0, 80)
    );
  }, [notificationItems]);

  const showFloatingBanner = useCallback((entry) => {
    if (!entry?.title) return;
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    const category = entry.category || entry.kind || 'orders';
    const audience = entry.audience || 'user';
    const design = getNotificationDesign(category, audience);
    setActiveBanner({
      id: entry.id || `banner_${Date.now()}`,
      kind: category,
      audience,
      badge: entry.badge || design.badge,
      accent: entry.accent || design.accent,
      title: entry.title,
      body: entry.body || '',
      image_url: entry.image_url || '',
      url: entry.target_url || entry.url || '/perfil?tab=notifications',
      timeLabel: 'ahora',
    });
    bannerTimerRef.current = setTimeout(() => {
      setActiveBanner(null);
    }, 7000);
  }, []);

  const persistNotificationToDb = useCallback(
    async (payload) => {
      if (!user?.email) return false;
      try {
        const { error } = await supabase
          .from('notifications')
          .upsert(
            [
              {
                event_key: payload.event_key,
                recipient_email: payload.recipient_email || null,
                audience: payload.audience || 'user',
                category: payload.category || 'orders',
                title: payload.title,
                body: payload.body || '',
                image_url: payload.image_url || null,
                sound_url: payload.sound_url || null,
                target_url: payload.target_url || '/perfil?tab=notifications',
                metadata: payload.metadata || {},
                is_read: false,
              },
            ],
            { onConflict: 'event_key', ignoreDuplicates: true }
          );
        if (error) {
          if (error.code !== '23505') {
            console.warn('MC_NOTIF_UPSERT_SKIPPED:', error.code, error.message);
          }
          return false;
        }
        return true;
      } catch {
        return false;
      }
    },
    [user?.email]
  );

  const syncPushSubscription = useCallback(
    async (currentUser) => {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
      const shouldSubscribe =
        notificationPrefs.webPushEnabled ||
        (typeof Notification !== 'undefined' && Notification.permission === 'granted');
      if (!shouldSubscribe) return;
      try {
        const email = currentUser?.email || null;
        const audience =
          email && String(email).trim().toLowerCase() === ADMIN_LEADER_EMAIL ? 'admin' : 'user';
        await registerServiceWorkerAndSubscribePush({
          supabase,
          userEmail: email,
          audience,
        });
      } catch {}
    },
    [notificationPrefs.webPushEnabled]
  );

  useEffect(() => {
    syncPushSubscription(user);
  }, [user, syncPushSubscription]);

  const handleUpdateNotificationPrefs = useCallback(
    async (patchOrUpdater) => {
      const wantsPush =
        typeof patchOrUpdater === 'function'
          ? false
          : Boolean(patchOrUpdater?.webPushEnabled);

      setNotificationPrefs((prev) => {
        const next =
          typeof patchOrUpdater === 'function'
            ? patchOrUpdater(prev)
            : { ...prev, ...(patchOrUpdater || {}) };
        return { ...DEFAULT_NOTIFICATION_PREFS, ...next };
      });

      if (wantsPush && typeof window !== 'undefined' && 'Notification' in window) {
        try {
          const perm =
            Notification.permission === 'default'
              ? await Notification.requestPermission()
              : Notification.permission;
          if (perm !== 'granted') {
            setNotificationPrefs((prev) => ({ ...prev, webPushEnabled: false }));
          } else {
            await syncPushSubscription(user);
          }
        } catch {
          setNotificationPrefs((prev) => ({ ...prev, webPushEnabled: false }));
        }
      }
    },
    [syncPushSubscription, user]
  );

  const pushUnifiedNotification = useCallback(
    (entry) => {
      if (!entry?.title) return;
      const category = entry.category || 'orders';
      if (notificationPrefs[category] === false) return;

      const audience = entry.audience || 'user';
      const design = getNotificationDesign(category, audience);
      const dedupId =
        entry.dedupId ||
        `${category}_${audience}_${entry.groupKey || 'global'}_${entry.status || ''}_${entry.title}`;
      if (seenEventIdsRef.current.has(dedupId)) return;
      seenEventIdsRef.current.add(dedupId);

      const customSounds = storeSettings?.custom_sounds || {};
      const resolvedSoundUrl =
        entry.sound_url ||
        (audience === 'admin'
          ? customSounds.admin_order || customSounds.order || ''
          : customSounds.buyer_order || customSounds.order || '');

      const newItem = {
        id: dedupId,
        category,
        audience,
        badge: entry.badge || design.badge,
        accent: entry.accent || design.accent,
        groupKey: entry.groupKey || entry.orderId || category,
        title: entry.title,
        body: entry.body || '',
        image_url: entry.image_url || entry.thumbnail || '',
        sound_url: resolvedSoundUrl,
        target_url: entry.target_url || entry.url || '/perfil?tab=notifications',
        orderId: entry.orderId || null,
        shipmentId: entry.shipmentId || null,
        createdAt: entry.createdAt || new Date().toISOString(),
        read: false,
      };

      setNotificationItems((prev) => {
        const filtered = (Array.isArray(prev) ? prev : []).filter((row) => row.id !== newItem.id);
        return [newItem, ...filtered].slice(0, 80);
      });

      if (notificationPrefs.inAppBell !== false) {
        showFloatingBanner(newItem);
        playCustomNotificationSound({
          soundUrl: resolvedSoundUrl,
          category,
          audience,
          volume: getSoundVolume(),
        }).catch(() => {
          try {
            playOrResumeSound(category === 'security' ? 'alert' : 'success', resolvedSoundUrl);
          } catch {}
        });
      }

      const recipientEmail =
        entry.recipient_email ||
        (audience === 'admin' ? ADMIN_LEADER_EMAIL : user?.email || null);

      if (entry.persist !== false) {
        persistNotificationToDb({
          event_key: dedupId,
          recipient_email: recipientEmail,
          audience,
          category,
          title: newItem.title,
          body: newItem.body,
          image_url: newItem.image_url,
          sound_url: resolvedSoundUrl || null,
          target_url: newItem.target_url,
          metadata: { ...(entry.metadata || {}), groupKey: newItem.groupKey },
        });
      }

      if (entry.dispatchExternal !== false && user?.email) {
        dispatchExternalNotification({
          event_key: dedupId,
          recipient_email: recipientEmail,
          audience,
          title: newItem.title,
          body: newItem.body,
          target_url: newItem.target_url,
          image_url: newItem.image_url,
          channels: entry.channels || {
            push: true,
            telegram: true,
            email: true,
            whatsapp: Boolean(entry.whatsapp),
          },
        }).catch(() => {});
      }

      if (
        notificationPrefs.webPushEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        !('serviceWorker' in navigator)
      ) {
        try {
          const n = new Notification(newItem.title, {
            body: newItem.body,
            tag: newItem.groupKey,
            icon: newItem.image_url || storeSettings?.logo_url || undefined,
          });
          n.onclick = () => {
            window.focus();
            if (newItem.target_url) navigate(newItem.target_url);
          };
        } catch {}
      }
    },
    [
      notificationPrefs,
      storeSettings?.custom_sounds,
      storeSettings?.logo_url,
      showFloatingBanner,
      persistNotificationToDb,
      user?.email,
      navigate,
    ]
  );

  const groupedNotifications = useMemo(() => {
    const safeList = Array.isArray(notificationItems) ? notificationItems : [];
    if (!notificationPrefs.groupByOrder) {
      return safeList.map((item) => ({
        groupKey: item.id,
        title: item.title,
        count: 1,
        unreadCount: item.read ? 0 : 1,
        latestAt: item.createdAt,
        items: [item],
      }));
    }
    const map = new Map();
    for (const item of safeList) {
      const key = item.groupKey || item.id;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          groupKey: key,
          title: item.title,
          count: 1,
          unreadCount: item.read ? 0 : 1,
          latestAt: item.createdAt,
          items: [item],
        });
      } else {
        existing.count += 1;
        if (!item.read) existing.unreadCount += 1;
        if (new Date(item.createdAt) > new Date(existing.latestAt)) {
          existing.latestAt = item.createdAt;
          existing.title = item.title;
        }
        existing.items.push(item);
      }
    }
    return Array.from(map.values());
  }, [notificationItems, notificationPrefs.groupByOrder]);

  const handleMarkNotificationsRead = useCallback(
    async (groupKey = null) => {
      setNotificationItems((prev) =>
        (Array.isArray(prev) ? prev : []).map((row) => {
          if (!groupKey || row.groupKey === groupKey) {
            return { ...row, read: true };
          }
          return row;
        })
      );
      if (user?.email) {
        try {
          const q = supabase
            .from('notifications')
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq('is_read', false);
          if (!isLeaderAdmin) {
            q.ilike('recipient_email', user.email);
          }
          await q;
        } catch {}
      }
      if (!groupKey && user?.email) {
        try {
          await supabase
            .from('orders')
            .update({ last_status_seen_by_buyer: true })
            .ilike('buyer_email', user.email)
            .eq('last_status_seen_by_buyer', false);
        } catch {}
        setUnreadNotifications(0);
      }
    },
    [user?.email, isLeaderAdmin]
  );

  const hasShipmentStockBeenDeducted = useCallback((shipmentKey) => {
    if (!shipmentKey) return false;
    const list = safeReadStorageJson(DEDUCTED_SHIPMENTS_KEY, []);
    return Array.isArray(list) && list.includes(String(shipmentKey));
  }, []);

  const markShipmentStockDeducted = useCallback((shipmentKey) => {
    if (!shipmentKey) return;
    const list = safeReadStorageJson(DEDUCTED_SHIPMENTS_KEY, []);
    const set = new Set(Array.isArray(list) ? list.map(String) : []);
    set.add(String(shipmentKey));
    safeWriteStorageJson(DEDUCTED_SHIPMENTS_KEY, Array.from(set).slice(-300));
  }, []);

  const handleAddToCart = useCallback((item) => {
    if (!item || !item.productId) return;
    const qtyToAdd = Math.max(1, Number(item.quantity) || 1);
    const lineKey = buildCartLineKey(item);
    const chosenImage = item.selectedImage || item.image || '';
    const unitPrice = Number(item.unitPrice) || 0;

    setCartItems((prev) => {
      const safePrev = Array.isArray(prev) ? prev : [];
      const idx = safePrev.findIndex((row) => row.lineKey === lineKey);
      if (idx >= 0) {
        const next = [...safePrev];
        const prevRow = next[idx];
        next[idx] = {
          ...prevRow,
          quantity: (Number(prevRow.quantity) || 0) + qtyToAdd,
          unitPrice: item.unitPrice !== undefined ? unitPrice : prevRow.unitPrice,
          image: chosenImage || prevRow.image,
          selectedImage: chosenImage || prevRow.selectedImage || prevRow.image || '',
          stockAvailable:
            item.stockAvailable !== undefined ? item.stockAvailable : prevRow.stockAvailable,
        };
        return next;
      }
      return [
        ...safePrev,
        {
          lineKey,
          productId: item.productId,
          slug: item.slug,
          title: item.title,
          image: chosenImage,
          selectedImage: chosenImage,
          sellerName: item.sellerName || 'Market Colombia Oficial',
          shippingType: item.shippingType || 'Envío Col',
          variant: item.variant || '',
          submodel: item.submodel || '',
          unitPrice,
          quantity: qtyToAdd,
          stockAvailable: item.stockAvailable ?? null,
          addedAt: new Date().toISOString(),
        },
      ];
    });
  }, []);

  const handleUpdateCartItemQty = useCallback((lineKey, nextQty) => {
    const qty = Number(nextQty) || 0;
    setCartItems((prev) => {
      const safePrev = Array.isArray(prev) ? prev : [];
      if (qty <= 0) return safePrev.filter((row) => row.lineKey !== lineKey);
      return safePrev.map((row) => (row.lineKey === lineKey ? { ...row, quantity: qty } : row));
    });
  }, []);

  const handleRemoveCartItem = useCallback((lineKey) => {
    setCartItems((prev) => (Array.isArray(prev) ? prev : []).filter((row) => row.lineKey !== lineKey));
  }, []);

  const handlePruneCartItems = useCallback((lineKeysToRemove) => {
    const keySet = new Set((lineKeysToRemove || []).map(String));
    if (keySet.size === 0) return;
    setCartItems((prev) => (Array.isArray(prev) ? prev : []).filter((row) => !keySet.has(String(row.lineKey))));
  }, []);

  const handleClearCart = useCallback(() => setCartItems([]), []);

  const applyStoreSettings = useCallback((settingsRow) => {
    if (!settingsRow || typeof settingsRow !== 'object') return;
    setStoreSettings({ ...STORE_DEFAULTS, ...settingsRow });
    if (settingsRow.custom_sounds && typeof settingsRow.custom_sounds === 'object') {
      try {
        setGlobalCustomSounds(settingsRow.custom_sounds, { overwriteLocal: true });
      } catch {}
    }
  }, []);

  const loadStoreData = useCallback(
    async ({ force = false } = {}) => {
      if (!force) {
        const cached = readSessionCache(STORE_CACHE_KEY, STORE_CACHE_TTL_MS);
        if (cached) {
          setProducts(Array.isArray(cached.products) ? cached.products : []);
          setCategories(Array.isArray(cached.categories) ? cached.categories : []);
          if (cached.settings) applyStoreSettings(cached.settings);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      try {
        const [prodRes, catRes, setRes] = await Promise.all([
          supabase.from('products').select('*').order('created_at', { ascending: false }),
          supabase.from('categories').select('*').order('name', { ascending: true }),
          supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
        ]);
        const nextProducts = Array.isArray(prodRes?.data) ? prodRes.data : [];
        const nextCategories = Array.isArray(catRes?.data) ? catRes.data : [];
        const nextSettings = setRes?.data || null;
        setProducts(nextProducts);
        setCategories(nextCategories);
        if (nextSettings) applyStoreSettings(nextSettings);
        writeSessionCache(STORE_CACHE_KEY, {
          products: nextProducts,
          categories: nextCategories,
          settings: nextSettings,
        });
      } catch {} finally {
        setLoading(false);
      }
    },
    [applyStoreSettings]
  );

  const refreshUnreadNotifications = useCallback(async (currentUser) => {
    const email = currentUser?.email;
    if (!email) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const { data } = await supabase
        .from('orders')
        .select('id, status, last_status_seen_by_buyer')
        .ilike('buyer_email', email)
        .eq('last_status_seen_by_buyer', false);
      setUnreadNotifications(Array.isArray(data) ? data.length : 0);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      setSoundVolume(getSoundVolume());
    } catch {}
    loadStoreData();
  }, [loadStoreData]);

  useEffect(() => {
    if (typeof window === 'undefined' || !user?.email) return;
    if (window.sessionStorage.getItem(SESSION_VISIT_KEY)) return;
    window.sessionStorage.setItem(SESSION_VISIT_KEY, '1');
    const eventKey = `visitor_connect_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const body = `Un visitante abrió ${window.location.pathname || '/'} (revisa telemetría en Admin).`;
    persistNotificationToDb({
      event_key: eventKey,
      recipient_email: ADMIN_LEADER_EMAIL,
      audience: 'admin',
      category: 'security',
      title: 'Nueva conexión en Market Colombia',
      body,
      target_url: '/admin',
      metadata: { path: window.location.pathname || '/', ua: navigator.userAgent || '' },
    });
    dispatchExternalNotification({
      event_key: eventKey,
      recipient_email: ADMIN_LEADER_EMAIL,
      audience: 'admin',
      title: 'Nueva conexión en Market Colombia',
      body,
      target_url: '/admin',
    }).catch(() => {});
  }, [user?.email, persistNotificationToDb]);

  useEffect(() => {
    let channel = null;
    try {
      channel = supabase
        .channel('app_store_settings_realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'store_settings', filter: 'id=eq.1' },
          (payload) => {
            if (payload?.new) applyStoreSettings(payload.new);
          }
        )
        .subscribe();
    } catch {
      channel = null;
    }
    return () => {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [applyStoreSettings]);

  useEffect(() => {
    if (!user?.email) return;
    let channel = null;
    try {
      channel = supabase
        .channel('app_notifications_realtime')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications' },
          (payload) => {
            const row = payload?.new;
            if (!row) return;
            const myEmail = String(user.email).toLowerCase();
            const isForMe =
              row.audience === 'broadcast' ||
              (row.recipient_email && String(row.recipient_email).toLowerCase() === myEmail) ||
              (isLeaderAdmin && row.audience === 'admin');
            if (!isForMe) return;

            pushUnifiedNotification({
              dedupId: row.event_key || row.id,
              category: row.category || 'orders',
              audience: row.audience || (isLeaderAdmin ? 'admin' : 'user'),
              groupKey: row.metadata?.groupKey || row.category || 'general',
              title: row.title,
              body: row.body,
              image_url: row.image_url || '',
              sound_url: row.sound_url || '',
              target_url: row.target_url || (isLeaderAdmin ? '/admin' : '/perfil?tab=notifications'),
              createdAt: row.created_at,
              persist: false,
              dispatchExternal: false,
            });
          }
        )
        .subscribe();
    } catch {
      channel = null;
    }
    return () => {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [user?.email, isLeaderAdmin, pushUnifiedNotification]);

  useEffect(() => {
    if (!user?.email) return;
    let channel = null;
    try {
      channel = supabase
        .channel('app_orders_shipments_realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
          const row = payload?.new || payload?.old;
          if (!row) return;
          const code = row.order_code || String(row.id).slice(0, 8);
          const matchesUser =
            user?.email &&
            row.buyer_email &&
            String(row.buyer_email).toLowerCase() === String(user.email).toLowerCase();

          if (matchesUser) {
            refreshUnreadNotifications(user);
            pushUnifiedNotification({
              dedupId: `order_${row.id}_${row.status || payload.eventType}`,
              category: 'orders',
              audience: 'user',
              groupKey: `order_${code}`,
              orderId: row.id,
              status: row.status,
              image_url: row.product_image || '',
              title:
                payload.eventType === 'INSERT'
                  ? `Pedido ${code} registrado`
                  : `Pedido ${code} · ${row.status || 'Actualizado'}`,
              body: `${row.product_name || 'Producto'} · ${row.status || 'Nuevo'}`,
              target_url: `/perfil?tab=orders&code=${encodeURIComponent(code)}`,
              persist: false,
              dispatchExternal: false,
            });
          }

          if (isLeaderAdmin && payload.eventType === 'INSERT') {
            pushUnifiedNotification({
              dedupId: `admin_new_order_${row.id}`,
              category: 'orders',
              audience: 'admin',
              recipient_email: ADMIN_LEADER_EMAIL,
              groupKey: `admin_order_${code}`,
              orderId: row.id,
              image_url: row.product_image || '',
              title: `Nuevo pedido ${code}`,
              body: `${row.buyer_email || 'Comprador'} · ${row.product_name || 'Producto'}`,
              target_url: '/admin',
              persist: true,
              dispatchExternal: true,
            });
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_shipments' }, (payload) => {
          const row = payload?.new || payload?.old;
          if (!row) return;
          pushUnifiedNotification({
            dedupId: `ship_${row.id}_${row.status || payload.eventType}_${row.attempt_count || 0}`,
            category: 'shipments',
            audience: isLeaderAdmin ? 'admin' : 'user',
            groupKey: `order_${row.order_id || row.id}`,
            orderId: row.order_id || null,
            shipmentId: row.id,
            status: row.status,
            title: `Paquete ${row.package_label || row.shipment_code || ''} · ${row.status || 'Actualizado'}`.trim(),
            body:
              row.fail_reason ||
              (row.attempt_count ? `Intento ${row.attempt_count} registrado.` : 'Estado de envío actualizado.'),
            persist: false,
            dispatchExternal: false,
          });
        })
        .subscribe();
    } catch {
      channel = null;
    }
    return () => {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [user, isLeaderAdmin, refreshUnreadNotifications, pushUnifiedNotification]);

  useEffect(() => {
    let authListener = null;
    const notifyLeaderLogin = (u) => {
      if (!u?.email) return;
      const key = `${u.id || u.email}_${new Date().toISOString().slice(0, 13)}`;
      if (lastLoginNotifiedRef.current === key) return;
      lastLoginNotifiedRef.current = key;
      const eventKey = `login_${u.id || u.email}_${Date.now()}`;
      const body = `Cuenta ${u.email} inició sesión en Market Colombia.`;
      persistNotificationToDb({
        event_key: eventKey,
        recipient_email: ADMIN_LEADER_EMAIL,
        audience: 'admin',
        category: 'security',
        title: 'Nuevo inicio de sesión',
        body,
        target_url: '/admin',
        metadata: { email: u.email, userId: u.id },
      });
      dispatchExternalNotification({
        event_key: eventKey,
        recipient_email: ADMIN_LEADER_EMAIL,
        audience: 'admin',
        title: 'Nuevo inicio de sesión',
        body,
        target_url: '/admin',
      }).catch(() => {});
    };

    try {
      supabase.auth
        .getUser()
        .then(({ data }) => {
          const currentUser = data?.user || null;
          setUser(currentUser);
          refreshUnreadNotifications(currentUser);
        })
        .catch(() => {});
      const sub = supabase.auth.onAuthStateChange((event, session) => {
        const currentUser = session?.user || null;
        setUser(currentUser);
        refreshUnreadNotifications(currentUser);
        if (event === 'SIGNED_IN' && currentUser) {
          notifyLeaderLogin(currentUser);
        }
      });
      authListener = sub?.data || null;
    } catch {}
    return () => {
      try {
        authListener?.subscription?.unsubscribe();
      } catch {}
    };
  }, [refreshUnreadNotifications, persistNotificationToDb]);

  useEffect(() => {
    if (!user?.id) return;
    try {
      syncClientTelemetry();
    } catch {}
  }, [user?.id]);

  useEffect(() => {
    if (!user?.email) return;
    let stopWatcher = () => {};
    try {
      stopWatcher = startBlockWatcher({
        email: user.email,
        intervalMs: 30000,
        onStatusChange: async (status) => {
          if (status.blocked) {
            setBlockedAccountInfo({
              email: user.email,
              reason: status.reason,
              blockedAt: status.blockedAt,
            });
            try {
              await supabase.auth.signOut();
            } catch {}
            setUser(null);
            setUnreadNotifications(0);
          }
        },
      });
    } catch {}
    return () => {
      try {
        if (typeof stopWatcher === 'function') stopWatcher();
      } catch {}
    };
  }, [user?.email]);

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {}
    setUser(null);
    setUnreadNotifications(0);
  };

  const unreadFeedCount = useMemo(
    () => (Array.isArray(notificationItems) ? notificationItems : []).filter((n) => !n.read).length,
    [notificationItems]
  );

  const combinedUnreadCount = notificationPrefs.inAppBell
    ? Math.max(unreadNotifications, unreadFeedCount)
    : 0;

  const cartCount = useMemo(
    () =>
      (Array.isArray(cartItems) ? cartItems : []).reduce(
        (acc, item) => acc + (Number(item?.quantity) || 0),
        0
      ),
    [cartItems]
  );

  const profileElement = (
    <SectionBoundary name="ProfilePage">
      <ProfilePage
        user={user}
        products={products}
        storeSettings={storeSettings}
        onNotificationsUpdated={() => refreshUnreadNotifications(user)}
        cartItems={cartItems}
        onUpdateCartItemQty={handleUpdateCartItemQty}
        onRemoveCartItem={handleRemoveCartItem}
        onPruneCartItems={handlePruneCartItems}
        onClearCart={handleClearCart}
        notificationPrefs={notificationPrefs}
        onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
        groupedNotifications={groupedNotifications}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        onNotifyEvent={pushUnifiedNotification}
      />
    </SectionBoundary>
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        user={user}
        onSignOut={handleSignOut}
        storeSettings={storeSettings}
        unreadNotifications={combinedUnreadCount}
        notifications={notificationItems}
        groupedNotifications={groupedNotifications}
        notificationPrefs={notificationPrefs}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
        cartCount={cartCount}
      />

      <LiveAlertBanner
        alert={activeBanner}
        onClose={() => setActiveBanner(null)}
        onOpen={(targetUrl) => {
          setActiveBanner(null);
          if (targetUrl) navigate(targetUrl);
        }}
      />

      <main className="flex-1">
        {blockedAccountInfo && (
          <div className="max-w-xl mx-auto mt-6 px-4">
            <div className="bg-white border border-red-200 rounded-3xl p-5 shadow space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#D94F4F]">Cuenta bloqueada</h2>
                <button
                  type="button"
                  onClick={() => setBlockedAccountInfo(null)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cerrar aviso
                </button>
              </div>
              <p className="text-xs text-slate-700">
                La cuenta <strong>{blockedAccountInfo.email}</strong> fue bloqueada.
              </p>
              <p className="text-xs text-red-900 bg-red-50 p-2.5 rounded-xl border border-red-200">
                <strong>Motivo:</strong> {blockedAccountInfo.reason}
              </p>
            </div>
          </div>
        )}

        <Routes>
          <Route
            path="/"
            element={
              <SectionBoundary name="HomePage">
                <HomePage
                  products={products}
                  categories={categories}
                  loading={loading}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  storeSettings={storeSettings}
                />
              </SectionBoundary>
            }
          />
          <Route
            path="/producto/:slug"
            element={
              <SectionBoundary name="ProductDetailPage">
                <ProductDetailPage
                  products={products}
                  categories={categories}
                  user={user}
                  cartItems={cartItems}
                  onAddToCart={handleAddToCart}
                  onNotifyEvent={pushUnifiedNotification}
                />
              </SectionBoundary>
            }
          />
          <Route path="/perfil" element={profileElement} />
          <Route path="/profile" element={profileElement} />
          <Route
            path="/admin"
            element={
              <SectionBoundary name="AdminPage">
                <AdminPage
                  products={products}
                  categories={categories}
                  storeSettings={storeSettings}
                  onRefreshData={() => loadStoreData({ force: true })}
                  hasShipmentStockBeenDeducted={hasShipmentStockBeenDeducted}
                  markShipmentStockDeducted={markShipmentStockDeducted}
                  onNotifyEvent={pushUnifiedNotification}
                />
              </SectionBoundary>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <Footer storeSettings={storeSettings} />
    </div>
  );
}
