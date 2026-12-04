import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Package,
  RotateCcw,
  MapPin,
  Heart,
  CreditCard,
  HelpCircle,
  CheckCircle2,
  Trash2,
  Plus,
  ArrowRight,
  PackageCheck,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { formatCOP } from '../utils/formatCOP';

const TIMELINE_STEPS = ['Nuevo', 'En preparación', 'Enviado', 'Entregado'];

const RETURN_REASONS = [
  'El producto llegó dañado o incompleto',
  'No corresponde con lo descrito o mostrado',
  'Talla, modelo o color incorrecto',
  'Demora excesiva o problema con el envío',
  'Cambié de opinión / ya no lo necesito',
];

export default function ProfilePage({ user, products, storeSettings, onNotificationsUpdated }) {
  const [activeSection, setActiveSection] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Formulario de devolución / reembolso
  const [returnOrderId, setReturnOrderId] = useState('');
  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0]);
  const [returnNotes, setReturnNotes] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  // Formulario de nueva dirección
  const [addrLabel, setAddrLabel] = useState('Casa');
  const [addrFullName, setAddrFullName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrCityDept, setAddrCityDept] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [addrNotes, setAddrNotes] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);

  // Formulario de forma de pago
  const [payType, setPayType] = useState('Pago en casa');
  const [payAlias, setPayAlias] = useState('');
  const [payHint, setPayHint] = useState('');
  const [payDefault, setPayDefault] = useState(true);

  const buyerEmail = user?.email?.toLowerCase() || '';

  const loadBuyerData = useCallback(async () => {
    if (!buyerEmail) return;
    setLoading(true);
    setErrorMsg('');

    const [ordRes, favRes, addrRes, payRes] = await Promise.all([
      supabase
        .from('orders')
        .select('*')
        .ilike('buyer_email', buyerEmail)
        .order('created_at', { ascending: false }),
      supabase
        .from('buyer_favorites')
        .select('*')
        .ilike('buyer_email', buyerEmail)
        .order('created_at', { ascending: false }),
      supabase
        .from('buyer_addresses')
        .select('*')
        .ilike('buyer_email', buyerEmail)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('buyer_payment_methods')
        .select('*')
        .ilike('buyer_email', buyerEmail)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    if (ordRes.error) {
      setErrorMsg('No se pudieron cargar tus pedidos: ' + ordRes.error.message);
    }

    setOrders(ordRes.data || []);
    setFavorites(favRes.data || []);
    setAddresses(addrRes.data || []);
    setPaymentMethods(payRes.data || []);
    setLoading(false);
  }, [buyerEmail]);

  useEffect(() => {
    if (user?.email) {
      setAddrFullName(
        user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email.split('@')[0] ||
          ''
      );
      loadBuyerData();
    }
  }, [user, loadBuyerData]);

  const markNotificationsAsRead = useCallback(async () => {
    if (!buyerEmail) return;
    const unreadOrders = orders.filter((o) => o.last_status_seen_by_buyer === false);
    if (unreadOrders.length === 0) return;

    await supabase
      .from('orders')
      .update({ last_status_seen_by_buyer: true })
      .ilike('buyer_email', buyerEmail);

    setOrders((prev) => prev.map((o) => ({ ...o, last_status_seen_by_buyer: true })));
    if (onNotificationsUpdated) onNotificationsUpdated();
    setStatusMsg('Todas las notificaciones quedaron marcadas como leídas.');
  }, [buyerEmail, orders, onNotificationsUpdated]);

  useEffect(() => {
    if (activeSection === 'notifications' && orders.some((o) => o.last_status_seen_by_buyer === false)) {
      markNotificationsAsRead();
    }
  }, [activeSection, orders, markNotificationsAsRead]);

  const handleGoogleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/perfil`,
      },
    });
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    if (!returnOrderId) {
      setErrorMsg('Selecciona el pedido sobre el cual deseas solicitar devolución o reembolso.');
      return;
    }

    setSubmittingReturn(true);
    const nowIso = new Date().toISOString();

    const { error } = await supabase
      .from('orders')
      .update({
        return_status: 'Solicitada',
        return_reason: returnReason,
        return_notes: returnNotes.trim() || null,
        return_requested_at: nowIso,
        return_updated_at: nowIso,
      })
      .eq('id', returnOrderId);

    setSubmittingReturn(false);

    if (error) {
      setErrorMsg('No se pudo enviar la solicitud: ' + error.message);
      return;
    }

    setReturnOrderId('');
    setReturnNotes('');
    setStatusMsg(
      'Solicitud de devolución / reembolso enviada. El administrador la revisará en el Centro de Novedades.'
    );
    loadBuyerData();
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (!addrLine.trim()) return;

    if (addrDefault) {
      await supabase
        .from('buyer_addresses')
        .update({ is_default: false })
        .ilike('buyer_email', buyerEmail);
    }

    const { error } = await supabase.from('buyer_addresses').insert([
      {
        buyer_email: buyerEmail,
        label: addrLabel.trim() || 'Principal',
        full_name: addrFullName.trim() || null,
        phone: addrPhone.trim() || null,
        city_department: addrCityDept.trim() || null,
        address_line: addrLine.trim(),
        notes: addrNotes.trim() || null,
        is_default: Boolean(addrDefault),
      },
    ]);

    if (error) {
      setErrorMsg('No se pudo guardar la dirección: ' + error.message);
      return;
    }

    setAddrLine('');
    setAddrCityDept('');
    setAddrPhone('');
    setAddrNotes('');
    setStatusMsg('Dirección guardada correctamente.');
    loadBuyerData();
  };

  const handleSetDefaultAddress = async (addrId) => {
    await supabase
      .from('buyer_addresses')
      .update({ is_default: false })
      .ilike('buyer_email', buyerEmail);
    await supabase.from('buyer_addresses').update({ is_default: true }).eq('id', addrId);
    setStatusMsg('Dirección predeterminada actualizada.');
    loadBuyerData();
  };

  const handleDeleteAddress = async (addrId) => {
    await supabase.from('buyer_addresses').delete().eq('id', addrId);
    setStatusMsg('Dirección eliminada.');
    loadBuyerData();
  };

  const handleRemoveFavorite = async (favId) => {
    await supabase.from('buyer_favorites').delete().eq('id', favId);
    setFavorites((prev) => prev.filter((f) => f.id !== favId));
    setStatusMsg('Producto eliminado de tu lista de deseos.');
  };

  const handleAddPaymentPref = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (!payAlias.trim()) return;

    if (payDefault) {
      await supabase
        .from('buyer_payment_methods')
        .update({ is_default: false })
        .ilike('buyer_email', buyerEmail);
    }

    const { error } = await supabase.from('buyer_payment_methods').insert([
      {
        buyer_email: buyerEmail,
        method_type: payType,
        alias: payAlias.trim(),
        reference_hint: payHint.trim() || null,
        is_default: Boolean(payDefault),
      },
    ]);

    if (error) {
      setErrorMsg('No se pudo guardar la forma de pago: ' + error.message);
      return;
    }

    setPayAlias('');
    setPayHint('');
    setStatusMsg('Forma de pago guardada.');
    loadBuyerData();
  };

  const handleDeletePaymentPref = async (payId) => {
    await supabase.from('buyer_payment_methods').delete().eq('id', payId);
    setStatusMsg('Forma de pago eliminada.');
    loadBuyerData();
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center mx-auto font-black text-xl">
            MC
          </div>
          <h1 className="text-2xl font-extrabold text-[#123B5D]">
            Perfil del Comprador · Market Colombia
          </h1>
          <p className="text-sm text-slate-600">
            Inicia sesión para consultar tus pedidos, seguimiento, notificaciones, devoluciones,
            direcciones guardadas, favoritos y formas de pago.
          </p>
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full py-3 px-5 rounded-2xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm shadow transition"
          >
            Continuar con Google
          </button>
        </div>
      </div>
    );
  }

  const notifications = orders.map((ord) => {
    const hasReturnUpdate = Boolean(ord.return_status);
    return {
      id: ord.id,
      order_code: ord.order_code,
      product_name: ord.product_name,
      status: ord.status,
      return_status: ord.return_status,
      return_admin_note: ord.return_admin_note,
      unread: ord.last_status_seen_by_buyer === false,
      date: ord.return_updated_at || ord.created_at,
      message: hasReturnUpdate
        ? `Pedido ${ord.order_code} (${ord.product_name}) — Devolución/Reembolso: ${ord.return_status}${
            ord.return_admin_note ? ` · Respuesta: "${ord.return_admin_note}"` : ''
          }`
        : `Pedido ${ord.order_code} (${ord.product_name}) — Estado actual: ${ord.status}`,
    };
  });

  const unreadCount = notifications.filter((n) => n.unread).length;
  const favoriteProducts = favorites
    .map((fav) => ({
      favId: fav.id,
      product: products.find((p) => p.id === fav.product_id),
    }))
    .filter((item) => Boolean(item.product));

  const sections = [
    { id: 'orders', label: 'Mis pedidos', icon: Package, badge: orders.length },
    {
      id: 'notifications',
      label: 'Notificaciones',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : null,
    },
    { id: 'returns', label: 'Devoluciones y reembolsos', icon: RotateCcw },
    { id: 'addresses', label: 'Direcciones guardadas', icon: MapPin, badge: addresses.length },
    { id: 'favorites', label: 'Favoritos y deseos', icon: Heart, badge: favoriteProducts.length },
    { id: 'payments_help', label: 'Pagos y Ayuda', icon: CreditCard },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="bg-[#123B5D] text-white rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 shadow">
        <div>
          <span className="text-xs uppercase tracking-wider text-[#F2C14E] font-bold">
            Centro del Comprador
          </span>
          <h1 className="text-2xl font-extrabold mt-0.5">Mi Cuenta en Market Colombia</h1>
          <p className="text-xs text-slate-300 mt-1">
            Cuenta conectada: <strong className="text-white">{user.email}</strong>
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex items-center gap-2 bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition"
        >
          Seguir comprando <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="flex flex-wrap gap-2 mt-6 mb-6">
        {sections.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => {
                setActiveSection(sec.id);
                setStatusMsg('');
                setErrorMsg('');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                active
                  ? 'bg-[#123B5D] text-white shadow'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{sec.label}</span>
              {sec.badge !== undefined && sec.badge !== null && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                    active ? 'bg-[#F2C14E] text-[#123B5D]' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {sec.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <div className="mb-6 bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-2xl text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="mb-6 bg-red-50 border border-red-300 text-[#D94F4F] px-4 py-3 rounded-2xl text-sm font-semibold">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Cargando información de tu perfil...
        </div>
      ) : (
        <>
          {/* 1. MIS PEDIDOS + SEGUIMIENTO VISUAL */}
          {activeSection === 'orders' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-slate-900">
                  Mis pedidos ({orders.length})
                </h2>
                <button
                  type="button"
                  onClick={loadBuyerData}
                  className="text-xs font-bold bg-white border border-slate-300 px-3 py-1.5 rounded-xl hover:bg-slate-50"
                >
                  Actualizar pedidos
                </button>
              </div>

              {orders.length === 0 ? (
                <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
                  <p className="text-slate-600 font-semibold">
                    Aún no has realizado pedidos con este correo.
                  </p>
                  <Link
                    to="/"
                    className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
                  >
                    Explorar catálogo
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((ord) => {
                    const currentStepIdx = TIMELINE_STEPS.indexOf(ord.status);
                    const matchedProduct = products.find((p) => p.id === ord.product_id);

                    return (
                      <div
                        key={ord.id}
                        className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <span className="bg-[#123B5D] text-[#F2C14E] text-xs font-black px-3 py-1 rounded-full">
                              Pedido {ord.order_code}
                            </span>
                            <span className="ml-2 text-xs text-slate-500">
                              {ord.created_at
                                ? new Date(ord.created_at).toLocaleString('es-CO')
                                : ''}
                            </span>
                          </div>
                          <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Estado: {ord.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs sm:text-sm">
                          <div className="bg-slate-50 p-3 rounded-2xl">
                            <span className="text-[11px] font-bold uppercase text-slate-400 block">
                              Producto
                            </span>
                            <p className="font-bold text-slate-900">{ord.product_name}</p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Variante: {ord.selected_variant || 'Único'} · Cant: {ord.quantity}
                            </p>
                          </div>

                          <div className="bg-slate-50 p-3 rounded-2xl">
                            <span className="text-[11px] font-bold uppercase text-slate-400 block">
                              Total y Pago
                            </span>
                            <p className="font-extrabold text-[#123B5D]">
                              {formatCOP(ord.product_price)}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {ord.payment_method} · {ord.shipping_type} (Gratis)
                            </p>
                          </div>

                          <div className="bg-slate-50 p-3 rounded-2xl">
                            <span className="text-[11px] font-bold uppercase text-slate-400 block">
                              Dirección de entrega
                            </span>
                            <p className="font-semibold text-slate-800">{ord.delivery_address}</p>
                          </div>
                        </div>

                        {/* Seguimiento por etapas */}
                        <div className="pt-1">
                          <p className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                            Seguimiento del envío
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {TIMELINE_STEPS.map((step, idx) => {
                              const reached = currentStepIdx >= idx;
                              return (
                                <div
                                  key={step}
                                  className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                                    reached
                                      ? 'bg-[#123B5D] text-white border-[#123B5D]'
                                      : 'bg-slate-50 text-slate-400 border-slate-200'
                                  }`}
                                >
                                  <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{step}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {ord.return_status && (
                          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs">
                            <p className="font-extrabold text-amber-900">
                              Devolución / Reembolso: {ord.return_status}
                            </p>
                            {ord.return_reason && (
                              <p className="text-slate-700 mt-0.5">
                                <strong>Motivo:</strong> {ord.return_reason}
                              </p>
                            )}
                            {ord.return_admin_note && (
                              <p className="text-slate-800 mt-1">
                                <strong>Respuesta de Market Colombia:</strong> {ord.return_admin_note}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap gap-2">
