import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { formatCOP, slugify } from '../utils/formatCOP';
import { ORDER_STATUSES, SHIPPING_MODES } from '../config/storeDefaults';

export default function AdminPage({
  products,
  categories,
  storeSettings,
  onRefreshData,
}) {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const emptyProduct = {
    id: null,
    title: '',
    price: '',
    category_id: '',
    status: 'published',
    is_available: true,
    stock_quantity: 10,
    seller_name: 'Market Colombia Oficial',
    shipping_type: 'Envío Col',
    rating_override: 5.0,
    images: [],
    variantsText: '',
    short_description: '',
    description: '',
    brand: '',
    specifications: '',
    dimensions: '',
    monthly_sales_label: 'Ventas este mes',
    monthly_sales_count: 0,
    show_public_stats: true,
  };
  const [productForm, setProductForm] = useState(emptyProduct);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');

  const [reviewProductId, setReviewProductId] = useState('');
  const [productReviewsList, setProductReviewsList] = useState([]);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewDate, setReviewDate] = useState(new Date().toISOString().split('T')[0]);

  const [settingsForm, setSettingsForm] = useState({
    store_name: 'Market Colombia',
    slogan: 'De Colombia para todo el mundo.',
    sub_slogan: 'Buenos precios, productos reales.',
    hero_title: '',
    hero_subtitle: '',
    contact_email: 'marketcolombia.oficial@gmail.com',
  });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (storeSettings) {
      setSettingsForm({
        store_name: storeSettings.store_name || 'Market Colombia',
        slogan: storeSettings.slogan || 'De Colombia para todo el mundo.',
        sub_slogan: storeSettings.sub_slogan || 'Buenos precios, productos reales.',
        hero_title: storeSettings.hero_title || '',
        hero_subtitle: storeSettings.hero_subtitle || '',
        contact_email: storeSettings.contact_email || 'marketcolombia.oficial@gmail.com',
      });
    }
  }, [storeSettings]);

  const fetchOrders = async () => {
    setLoadingOrders(true);
    const { data } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    setOrders(data || []);
    setLoadingOrders(false);
  };

  useEffect(() => {
    if (session) {
      fetchOrders();
    }
  }, [session]);

  useEffect(() => {
    if (products.length > 0 && !reviewProductId) {
      setReviewProductId(products[0].id);
    }
  }, [products, reviewProductId]);

  useEffect(() => {
    async function loadReviewsForProduct() {
      if (!reviewProductId) return;
      const { data } = await supabase
        .from('product_reviews')
        .select('*')
        .eq('product_id', reviewProductId)
        .order('review_date', { ascending: false });
      setProductReviewsList(data || []);
    }
    loadReviewsForProduct();
  }, [reviewProductId]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPassword,
    });
    if (error) {
      setLoginError('Credenciales incorrectas: ' + error.message);
    }
  };

  const handleAdminLogout = async () => {
    await supabase.auth.signOut();
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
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
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSavingProduct(true);
    setFeedbackMsg('');

    const variantsArray = productForm.variantsText
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);

    const uniqueSlug =
      slugify(productForm.title) + '-' + Math.floor(1000 + Math.random() * 9000);

    const payload = {
      title: productForm.title.trim(),
      price: Number(productForm.price) || 0,
      category_id: productForm.category_id || null,
      status: productForm.status,
      is_available: Boolean(productForm.is_available),
      stock_quantity: Number(productForm.stock_quantity) || 0,
      seller_name: productForm.seller_name.trim() || 'Market Colombia Oficial',
      shipping_type: productForm.shipping_type,
      rating_override: Number(productForm.rating_override) || 5.0,
      images: productForm.images,
      variants: variantsArray,
      short_description: productForm.short_description.trim(),
      description: productForm.description.trim(),
      brand: productForm.brand.trim(),
      specifications: productForm.specifications.trim(),
      dimensions: productForm.dimensions.trim(),
      monthly_sales_label: productForm.monthly_sales_label.trim() || 'Ventas este mes',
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

    setFeedbackMsg(
      productForm.id ? 'Producto actualizado correctamente.' : 'Producto publicado con éxito.'
    );
    setProductForm(emptyProduct);
    onRefreshData();
  };

  const handleEditProduct = (prod) => {
    setProductForm({
      id: prod.id,
      title: prod.title || '',
      price: prod.price || '',
      category_id: prod.category_id || '',
      status: prod.status || 'published',
      is_available: prod.is_available ?? true,
      stock_quantity: prod.stock_quantity ?? 10,
      seller_name: prod.seller_name || 'Market Colombia Oficial',
      shipping_type: prod.shipping_type || 'Envío Col',
      rating_override: prod.rating_override ?? 5.0,
      images: prod.images || [],
      variantsText: (prod.variants || []).join(', '),
      short_description: prod.short_description || '',
      description: prod.description || '',
      brand: prod.brand || '',
      specifications: prod.specifications || '',
      dimensions: prod.dimensions || '',
      monthly_sales_label: prod.monthly_sales_label || 'Ventas este mes',
      monthly_sales_count: prod.monthly_sales_count ?? 0,
      show_public_stats: prod.show_public_stats ?? true,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateAsOtherSeller = (prod) => {
    setProductForm({
      id: null,
      title: prod.title || '',
      price: prod.price || '',
      category_id: prod.category_id || '',
      status: 'published',
      is_available: prod.is_available ?? true,
      stock_quantity: prod.stock_quantity ?? 10,
      seller_name: '',
      shipping_type: prod.shipping_type || 'Envío Col',
      rating_override: prod.rating_override ?? 5.0,
      images: prod.images || [],
      variantsText: (prod.variants || []).join(', '),
      short_description: prod.short_description || '',
      description: prod.description || '',
      brand: prod.brand || '',
      specifications: prod.specifications || '',
      dimensions: prod.dimensions || '',
      monthly_sales_label: prod.monthly_sales_label || 'Ventas este mes',
      monthly_sales_count: prod.monthly_sales_count ?? 0,
      show_public_stats: prod.show_public_stats ?? true,
    });
    setFeedbackMsg(
      'Producto duplicado en el formulario: cambia el nombre del vendedor y el precio, y guarda.'
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('¿Eliminar este producto permanentemente?')) return;
    await supabase.from('products').delete().eq('id', id);
    onRefreshData();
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
    onRefreshData();
  };

  const handleDeleteCategory = async (id) => {
    await supabase.from('categories').delete().eq('id', id);
    onRefreshData();
  };

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!reviewProductId || !reviewAuthor.trim() || !reviewComment.trim()) return;
    await supabase.from('product_reviews').insert([
      {
        product_id: reviewProductId,
        author_name: reviewAuthor.trim(),
        rating: Number(reviewRating),
        comment: reviewComment.trim(),
        review_date: reviewDate,
      },
    ]);
    setReviewAuthor('');
    setReviewComment('');
    const { data } = await supabase
      .from('product_reviews')
      .select('*')
      .eq('product_id', reviewProductId)
      .order('review_date', { ascending: false });
    setProductReviewsList(data || []);
  };

  const handleDeleteReview = async (id) => {
    await supabase.from('product_reviews').delete().eq('id', id);
    setProductReviewsList((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    await supabase.from('orders').update({ status: newStatus }).eq('id', orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    );
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    await supabase
      .from('store_settings')
      .update({ ...settingsForm, updated_at: new Date().toISOString() })
      .eq('id', 1);
    setFeedbackMsg('Configuración general actualizada.');
    onRefreshData();
  };

  if (authLoading) {
    return <div className="p-12 text-center text-slate-600">Verificando acceso...</div>;
  }

  if (!session) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8">
          <h1 className="text-2xl font-extrabold text-[#123B5D]">
            Panel Privado · Market Colombia
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Acceso exclusivo para administración de catálogo y Centro de Novedades.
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

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="bg-[#123B5D] text-white rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 shadow">
        <div>
          <span className="text-xs uppercase tracking-wider text-[#F2C14E] font-bold">
            Administración Privada
          </span>
          <h1 className="text-2xl font-extrabold">Panel de Control · Market Colombia</h1>
          <p className="text-xs text-slate-300 mt-0.5">Sesión: {session.user?.email}</p>
        </div>

        <button
          onClick={handleAdminLogout}
          className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 px-4 py-2 rounded-xl text-xs font-bold"
        >
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mt-6 mb-6">
        {[
          { id: 'orders', label: `Centro de Novedades (${orders.length})`, icon: Bell },
          { id: 'products', label: `Productos (${products.length})`, icon: Package },
          { id: 'reviews', label: 'Reseñas', icon: MessageSquarePlus },
          { id: 'categories', label: 'Categorías', icon: FolderTree },
          { id: 'settings', label: 'Tienda y Contacto', icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setFeedbackMsg('');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                activeTab === tab.id
                  ? 'bg-[#123B5D] text-white shadow'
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
        <div className="mb-6 bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-2xl text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-slate-900">
              Centro de Novedades — Pedidos recibidos
            </h2>
            <button
              onClick={fetchOrders}
              className="text-xs font-bold bg-white border border-slate-300 px-3 py-1.5 rounded-xl hover:bg-slate-50"
            >
              Actualizar lista
            </button>
          </div>

          {loadingOrders ? (
            <p className="text-sm text-slate-500">Cargando pedidos...</p>
          ) : orders.length === 0 ? (
            <div className="bg-white p-10 rounded-3xl border border-slate-200 text-center text-slate-500">
              Aún no han llegado pedidos. Cuando alguien compre en la tienda, aparecerán aquí con
              todos sus datos completos.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <span className="bg-[#123B5D] text-[#F2C14E] text-xs font-black px-3 py-1 rounded-full">
                        ID: {ord.order_code}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        {new Date(ord.created_at).toLocaleString('es-CO')}
                      </span>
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
                        {ord.shipping_type} · {formatCOP(ord.product_price)}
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
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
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
                  Nombre del producto *
                </label>
                <input
                  type="text"
                  required
                  value={productForm.title}
                  onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre del vendedor *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: TecnoCol Store, Importaciones Andes..."
                  value={productForm.seller_name}
                  onChange={(e) =>
                    setProductForm({ ...productForm, seller_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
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
                <label className="block text-xs font-bold text-slate-700 mb-1">Categoría</label>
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
                  Modalidad de envío (Gratis)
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
                  Unidades disponibles (Stock)
                </label>
                <input
                  type="number"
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
                  Ventas este mes (número)
                </label>
                <input
                  type="number"
                  min="0"
                  value={productForm.monthly_sales_count}
                  onChange={(e) =>
                    setProductForm({ ...productForm, monthly_sales_count: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2 flex items-center gap-6">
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

              <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300">
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Fotos del producto (la primera será la imagen principal)
                </label>
                <label className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer hover:bg-[#0C2942]">
                  <Upload className="w-4 h-4" />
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
                  <div className="flex flex-wrap gap-2 mt-3">
                    {productForm.images.map((url, i) => (
                      <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden border">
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

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Modelos / colores / tallas (separados por coma — todos al mismo precio fijo)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Rojo, Azul, Negro  o  S, M, L, XL"
                  value={productForm.variantsText}
                  onChange={(e) =>
                    setProductForm({ ...productForm, variantsText: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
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
                  placeholder="Ej: 30 cm x 20 cm x 15 cm"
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

          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-lg font-extrabold text-slate-900">
              Catálogo actual ({products.length})
            </h2>
            {products.map((p) => (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3 shadow-sm"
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
                    title="Publicar el mismo producto con otro vendedor y otro precio"
                    className="p-2 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleEditProduct(p)}
                    title="Editar"
                    className="p-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteProduct(p.id)}
                    title="Eliminar"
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

      {activeTab === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <form
            onSubmit={handleAddReview}
            className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
          >
            <h2 className="text-lg font-extrabold text-[#123B5D]">
              Agregar reseña de comprador
            </h2>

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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre del comprador *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Paulita, Carlos..."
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

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#123B5D] text-white font-extrabold text-sm"
            >
              Publicar reseña
            </button>
          </form>

          <div className="space-y-3">
            <h2 className="text-lg font-extrabold text-slate-900">
              Reseñas de este producto ({productReviewsList.length})
            </h2>
            {productReviewsList.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-sm text-slate-900">
                    {r.author_name} · {r.rating} ★ ({r.review_date})
                  </p>
                  <p className="text-xs text-slate-600 mt-1">{r.comment}</p>
                </div>
                <button
                  onClick={() => handleDeleteReview(r.id)}
                  className="p-1.5 rounded-lg bg-red-50 text-[#D94F4F]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'categories' && (
        <div className="max-w-xl bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
          <h2 className="text-lg font-extrabold text-[#123B5D]">Gestionar categorías</h2>

          <form onSubmit={handleCreateCategory} className="flex gap-2">
            <input
              type="text"
              placeholder="Nueva categoría (ej: Tecnología, Hogar, Juguetes...)"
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
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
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
      )}
    </div>
  );
}
