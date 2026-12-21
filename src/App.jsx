import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './lib/supabaseClient';
import { STORE_DEFAULTS } from './config/storeDefaults';
import {
  setGlobalCustomSounds,
  setSoundVolume,
  getSoundVolume,
} from './utils/uiSounds';
import { startBlockWatcher } from './utils/userAccessGuard';
import { syncClientTelemetry } from './utils/clientTelemetry';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ProductDetailPage from './pages/ProductDetailPage';
import ProfilePage from './pages/ProfilePage';
import AdminPage from './pages/AdminPage';

const CART_STORAGE_KEY = 'mc_cart_items_v1';
const NOTIF_PREFS_STORAGE_KEY = 'mc_notification_prefs_v1';
const NOTIF_FEED_STORAGE_KEY = 'mc_notification_feed_v1';
const DEDUCTED_SHIPMENTS_KEY = 'mc_stock_deducted_shipments_v1';

const DEFAULT_NOTIFICATION_PREFS = {
  inAppBell: true,
  groupByOrder: true,
  webPushEnabled: false,
  orders: true,
  shipments: true,
  returns: true,
  mailbox: true,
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
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [storeSettings, setStoreSettings] = useState(STORE_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [user, setUser] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationItems, setNotificationItems] = useState(readNotificationFeed);
  const [notificationPrefs, setNotificationPrefs] = useState(readNotificationPrefs);
  const [blockedAccountInfo, setBlockedAccountInfo] = useState(null);
  const [cartItems, setCartItems] = useState(readInitialCartItems);
  const seenEventIdsRef = useRef(new Set());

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

  const handleUpdateNotificationPrefs = useCallback(async (patchOrUpdater) => {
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

    if (
      wantsPush &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          setNotificationPrefs((prev) => ({ ...prev, webPushEnabled: false }));
        }
      } catch {
        setNotificationPrefs((prev) => ({ ...prev, webPushEnabled: false }));
      }
    }
  }, []);

  const pushUnifiedNotification = useCallback(
    (entry) => {
      if (!entry?.title) return;
      const category = entry.category || 'orders';
      if (notificationPrefs[category] === false) return;

      const dedupId =
        entry.dedupId ||
        `${category}_${entry.groupKey || 'global'}_${entry.status || ''}_${entry.title}`;
      if (seenEventIdsRef.current.has(dedupId)) return;
      seenEventIdsRef.current.add(dedupId);

      const newItem = {
        id: dedupId,
        category,
        groupKey: entry.groupKey || entry.orderId || category,
        title: entry.title,
        body: entry.body || '',
        orderId: entry.orderId || null,
        shipmentId: entry.shipmentId || null,
        createdAt: entry.createdAt || new Date().toISOString(),
        read: false,
      };

      setNotificationItems((prev) => {
        const filtered = (Array.isArray(prev) ? prev : []).filter(
          (row) => row.id !== newItem.id
        );
        return [newItem, ...filtered].slice(0, 80);
      });

      if (
        notificationPrefs.webPushEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const n = new Notification(newItem.title, {
            body: newItem.body,
            tag: newItem.groupKey,
            icon: storeSettings?.logo_url || undefined,
          });
          n.onclick = () => window.focus();
        } catch {}
      }
    },
    [notificationPrefs, storeSettings?.logo_url]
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
    [user?.email]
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

  const loadStoreData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, setRes] = await Promise.all([
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('categories').select('*').order('name', { ascending: true }),
        supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
      ]);
      setProducts(Array.isArray(prodRes?.data) ? prodRes.data : []);
      setCategories(Array.isArray(catRes?.data) ? catRes.data : []);
      if (setRes?.data) applyStoreSettings(setRes.data);
    } catch {}
    finally {
      setLoading(false);
    }
  }, [applyStoreSettings]);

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
    let channel = null;
    try {
      channel = supabase
        .channel('app_orders_shipments_realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
          const row = payload?.new || payload?.old;
          if (!row) return;
          const matchesUser =
            user?.email &&
            row.buyer_email &&
            String(row.buyer_email).toLowerCase() === String(user.email).toLowerCase();
          if (matchesUser) {
            refreshUnreadNotifications(user);
            pushUnifiedNotification({
              dedupId: `order_${row.id}_${row.status || payload.eventType}`,
              category: 'orders',
              groupKey: `order_${row.id}`,
              orderId: row.id,
              status: row.status,
              title: `Pedido #${String(row.id).slice(0, 8)} · ${row.status || 'Actualizado'}`,
              body: row.delivery_note || 'Hubo un cambio en tu pedido.',
            });
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_shipments' }, (payload) => {
          const row = payload?.new || payload?.old;
          if (!row) return;
          pushUnifiedNotification({
            dedupId: `ship_${row.id}_${row.status || payload.eventType}_${row.attempt_count || 0}`,
            category: 'shipments',
            groupKey: `order_${row.order_id || row.id}`,
            orderId: row.order_id || null,
            shipmentId: row.id,
            status: row.status,
            title: `Paquete ${row.package_label || ''} · ${row.status || 'Actualizado'}`.trim(),
            body:
              row.fail_reason ||
              (row.attempt_count ? `Intento ${row.attempt_count} registrado.` : 'Estado de envío actualizado.'),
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
  }, [user, refreshUnreadNotifications, pushUnifiedNotification]);

  useEffect(() => {
    let authListener = null;
    try {
      supabase.auth
        .getUser()
        .then(({ data }) => {
          const currentUser = data?.user || null;
          setUser(currentUser);
          refreshUnreadNotifications(currentUser);
        })
        .catch(() => {});
      const sub = supabase.auth.onAuthStateChange((_event, session) => {
        const currentUser = session?.user || null;
        setUser(currentUser);
        refreshUnreadNotifications(currentUser);
      });
      authListener = sub?.data || null;
    } catch {}
    return () => {
      try {
        authListener?.subscription?.unsubscribe();
      } catch {}
    };
  }, [refreshUnreadNotifications]);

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
        intervalMs: 5000,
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
                  onRefreshData={loadStoreData}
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
