import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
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

export default function App() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [storeSettings, setStoreSettings] = useState(STORE_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [user, setUser] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [blockedAccountInfo, setBlockedAccountInfo] = useState(null);

  const applyStoreSettings = useCallback((settingsRow) => {
    if (!settingsRow) return;
    setStoreSettings({ ...STORE_DEFAULTS, ...settingsRow });
    if (settingsRow.custom_sounds && typeof settingsRow.custom_sounds === 'object') {
      setGlobalCustomSounds(settingsRow.custom_sounds, { overwriteLocal: true });
    }
  }, []);

  const loadStoreData = useCallback(async () => {
    setLoading(true);
    const [prodRes, catRes, setRes] = await Promise.all([
      supabase.from('products').select('*').order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('name', { ascending: true }),
      supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
    ]);

    setProducts(prodRes.data || []);
    setCategories(catRes.data || []);
    if (setRes.data) {
      applyStoreSettings(setRes.data);
    }
    setLoading(false);
  }, [applyStoreSettings]);

  const refreshUnreadNotifications = useCallback(async (currentUser) => {
    const email = currentUser?.email;
    if (!email) {
      setUnreadNotifications(0);
      return;
    }
    const { data } = await supabase
      .from('orders')
      .select('id, last_status_seen_by_buyer')
      .ilike('buyer_email', email)
      .eq('last_status_seen_by_buyer', false);

    setUnreadNotifications((data || []).length);
  }, []);

  useEffect(() => {
    setSoundVolume(getSoundVolume());
    loadStoreData();
  }, [loadStoreData]);

  // Sincroniza cambios de store_settings (incluyendo custom_sounds) en tiempo real para todos los dispositivos
  useEffect(() => {
    const channel = supabase
      .channel('app_store_settings_realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'store_settings',
          filter: 'id=eq.1',
        },
        (payload) => {
          if (payload?.new) {
            applyStoreSettings(payload.new);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [applyStoreSettings]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const currentUser = data?.user || null;
      setUser(currentUser);
      refreshUnreadNotifications(currentUser);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user || null;
      setUser(currentUser);
      refreshUnreadNotifications(currentUser);
    });
    return () => authListener.subscription.unsubscribe();
  }, [refreshUnreadNotifications]);

  // Sincroniza telemetría de red y dispositivo (IP aproximada, ubicación y User-Agent) en sesión activa
  useEffect(() => {
    if (!user?.id) return;
    syncClientTelemetry();
  }, [user?.id]);

  // Vigila cada 5 segundos si el usuario con sesión activa es bloqueado
  useEffect(() => {
    if (!user?.email) return;

    const stopWatcher = startBlockWatcher({
      email: user.email,
      intervalMs: 5000,
      onStatusChange: async (status) => {
        if (status.blocked) {
          setBlockedAccountInfo({
            email: user.email,
            reason: status.reason,
            blockedAt: status.blockedAt,
          });
          await supabase.auth.signOut();
          setUser(null);
          setUnreadNotifications(0);
        }
      },
    });

    return stopWatcher;
  }, [user?.email]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setUnreadNotifications(0);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        user={user}
        onSignOut={handleSignOut}
        storeSettings={storeSettings}
        unreadNotifications={unreadNotifications}
      />

      <main className="flex-1">
        {blockedAccountInfo && (
          <div className="max-w-xl mx-auto mt-6 px-4">
            <div className="bg-white border border-red-200 rounded-3xl p-5 shadow space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#D94F4F]">
                  Cuenta bloqueada
                </h2>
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
              {blockedAccountInfo.blockedAt && (
                <p className="text-[11px] text-slate-500">
                  Fecha de bloqueo:{' '}
                  {new Date(blockedAccountInfo.blockedAt).toLocaleString('es-CO')}
                </p>
              )}
            </div>
          </div>
        )}

        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                products={products}
                categories={categories}
                loading={loading}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                storeSettings={storeSettings}
              />
            }
          />
          <Route
            path="/producto/:slug"
            element={
              <ProductDetailPage
                products={products}
                categories={categories}
                user={user}
              />
            }
          />
          <Route
            path="/perfil"
            element={
              <ProfilePage
                user={user}
                products={products}
                storeSettings={storeSettings}
                onNotificationsUpdated={() => refreshUnreadNotifications(user)}
              />
            }
          />
          <Route
            path="/admin"
            element={
              <AdminPage
                products={products}
                categories={categories}
                storeSettings={storeSettings}
                onRefreshData={loadStoreData}
              />
            }
          />
        </Routes>
      </main>

      <Footer storeSettings={storeSettings} />
    </div>
  );
}
