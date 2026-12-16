import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
import { supabase } from './lib/supabaseClient';
import { STORE_DEFAULTS } from './config/storeDefaults';
import {
  setGlobalCustomSounds,
  setSoundVolume,
  getSoundVolume,
} from './utils/uiSounds';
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
