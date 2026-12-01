import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
import { supabase } from './lib/supabaseClient';
import { STORE_DEFAULTS } from './config/storeDefaults';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ProductDetailPage from './pages/ProductDetailPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [storeSettings, setStoreSettings] = useState(STORE_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [user, setUser] = useState(null);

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
      setStoreSettings(setRes.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStoreData();
  }, [loadStoreData]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data?.user || null);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });
    return () => authListener.subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        user={user}
        onSignOut={handleSignOut}
        storeSettings={storeSettings}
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
