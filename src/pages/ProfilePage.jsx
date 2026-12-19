import React, { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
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
  KeyRound,
  MailCheck,
  ShoppingCart,
  MessageSquare,
  Settings,
  FileCheck2,
  LogOut,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { formatCOP, generateOrderCode } from '../utils/formatCOP';
import {
  syncUserSessionAndCheckBlock,
  startBlockWatcher,
} from '../utils/userAccessGuard';

const TIMELINE_STEPS = ['Nuevo', 'En preparación', 'Enviado', 'Entregado'];

const RETURN_REASONS = [
  'El producto llegó dañado o incompleto',
  'No corresponde con lo descrito o mostrado',
  'Talla, modelo o color incorrecto',
  'Demora excesiva o problema con el envío',
  'Cambié de opinión / ya no lo necesito',
];

async function postBuyerSecurity(payload) {
  try {
    await fetch('/api/buyer-security', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // No bloquear la experiencia del comprador si el registro auxiliar falla
  }
}

function BlockedAccountScreen({ blockInfo, onUnlocked }) {
  useEffect(() => {
    if (!blockInfo?.email) return;
    const stop = startBlockWatcher({
      email: blockInfo.email,
      intervalMs: 5000,
      onStatusChange: (status) => {
        if (!status.blocked && typeof onUnlocked === 'function') {
          onUnlocked();
        }
      },
    });
    return stop;
  }, [blockInfo?.email, onUnlocked]);

  return (
    <div className="max-w-md mx-auto my-12 px-4">
      <div className="bg-white border border-red-200 rounded-3xl p-6 shadow space-y-3 text-center">
        <h2 className="text-xl font-extrabold text-[#D94F4F]">Cuenta bloqueada</h2>
        <p className="text-sm text-slate-700">
          La cuenta <strong>{blockInfo?.email}</strong> se encuentra bloqueada.
        </p>
        <p className="text-xs bg-red-50 text-red-900 p-3 rounded-2xl border border-red-200">
          <strong>Motivo:</strong> {blockInfo?.reason || 'Infracción registrada'}
        </p>
        {blockInfo?.blockedAt && (
          <p className="text-xs text-slate-500">
            <strong>Fecha de bloqueo:</strong>{' '}
            {new Date(blockInfo.blockedAt).toLocaleString('es-CO')}
          </p>
        )}
        <p className="text-[11px] text-slate-400 pt-1">
          Verificando estado cada 5 segundos: si se retira el bloqueo, podrás volver a iniciar
          sesión automáticamente.
        </p>
      </div>
    </div>
  );
}

export default function ProfilePage({
  user,
  products = [],
  storeSettings,
  onNotificationsUpdated,
  cartItems = [],
  onUpdateCartItemQty,
  onRemoveCartItem,
  onClearCart,
}) {
  const location = useLocation();
  const [activeSection, setActiveSection] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [deliveryProofs, setDeliveryProofs] = useState([]);
  const [feedbackMessages, setFeedbackMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [blockedAccount, setBlockedAccount] = useState(null);

  // Carrito / Checkout multi-fila (Bloque 6)
  const [cartAddress, setCartAddress] = useState('');
  const [cartPhone, setCartPhone] = useState('');
  const [cartNotes, setCartNotes] = useState('');
  const [cartPaymentMethod, setCartPaymentMethod] = useState('Pago en casa');
  const [submittingCartOrder, setSubmittingCartOrder] = useState(false);

  // Buzón hacia /admin (Bloque 6)
  const [feedbackSubject, setFeedbackSubject] = useState('');
  const [feedbackBody, setFeedbackBody] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);

  // Ajustes locales de interfaz
  const [soundEnabledLocal, setSoundEnabledLocal] = useState(true);

  // Autenticación y gestión de contraseña con Supabase Auth
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup' | 'recovery'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authRepeatPassword, setAuthRepeatPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Cambio de contraseña para usuario autenticado o enlace de recuperación
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordRepeat, setNewPasswordRepeat] = useState('');
  const [passwordUpdating, setPasswordUpdating] = useState(false);

  const [returnOrderId, setReturnOrderId] = useState('');
  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0]);
  const [returnNotes, setReturnNotes] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const [addrLabel, setAddrLabel] = useState('Casa');
  const [addrFullName, setAddrFullName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrCityDept, setAddrCityDept] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [addrNotes, setAddrNotes] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);

  const [payType, setPayType] = useState('Pago en casa');
  const [payAlias, setPayAlias] = useState('');
  const [payHint, setPayHint] = useState('');
  const [payDefault, setPayDefault] = useState(true);

  const buyerEmail = user?.email?.toLowerCase() || '';

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const requestedTab = params.get('tab');
    const validTabs = [
      'cart',
      'orders',
      'notifications',
      'returns',
      'addresses',
      'favorites',
      'mailbox_proofs',
      'payments_help',
      'settings',
    ];
    if (requestedTab && validTabs.includes(requestedTab)) {
      setActiveSection(requestedTab);
    }
  }, [location.search]);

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

    const loadedOrders = ordRes.data || [];
    const loadedAddresses = addrRes.data || [];
    setOrders(loadedOrders);
    setFavorites(favRes.data || []);
    setAddresses(loadedAddresses);
    setPaymentMethods(payRes.data || []);

    if (loadedAddresses.length > 0 && !cartAddress) {
      const def = loadedAddresses.find((a) => a.is_default) || loadedAddresses[0];
      setCartAddress(
        def.city_department ? `${def.address_line} (${def.city_department})` : def.address_line
      );
      if (def.phone) setCartPhone(def.phone);
    }

    // Actas / comprobantes de entrega (si la tabla existe en Supabase)
    try {
      const orderCodes = loadedOrders.map((o) => o.order_code).filter(Boolean);
      if (orderCodes.length > 0) {
        const { data: proofs } = await supabase
          .from('delivery_proofs')
          .select('*')
          .in('order_code', orderCodes)
          .order('created_at', { ascending: false });
        setDeliveryProofs(proofs || []);
      } else {
        setDeliveryProofs([]);
      }
    } catch {
      setDeliveryProofs([]);
    }

    // Buzón del comprador hacia /admin (si la tabla existe en Supabase)
    try {
      const { data: msgs } = await supabase
        .from('store_feedback')
        .select('*')
        .ilike('buyer_email', buyerEmail)
        .order('created_at', { ascending: false });
      setFeedbackMessages(msgs || []);
    } catch {
      setFeedbackMessages([]);
    }

    setLoading(false);
  }, [buyerEmail, cartAddress]);

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setActiveSection('payments_help');
        setStatusMsg('Ingresa tu nueva contraseña y guárdala aquí abajo.');
      }
    });

    return () => {
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user?.email) {
      setBlockedAccount(null);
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
    if (
      activeSection === 'notifications' &&
      orders.some((o) => o.last_status_seen_by_buyer === false)
    ) {
      markNotificationsAsRead();
    }
  }, [activeSection, orders, markNotificationsAsRead]);

  const passwordsMatch = authPassword === authRepeatPassword;
  const passwordMinLengthOk = authPassword.length >= 8;
  const isFormValid =
    authMode === 'recovery'
      ? Boolean(authEmail.trim())
      : authMode === 'login'
      ? Boolean(authEmail.trim() && authPassword.length >= 8)
      : Boolean(authEmail.trim() && passwordMinLengthOk && passwordsMatch);

  const handleForgotPassword = async (emailInput) => {
    setErrorMsg('');
    setStatusMsg('');

    const cleanEmail = (emailInput || '').trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Ingresa tu correo electrónico para enviarte el enlace de recuperación.');
      return;
    }

    setAuthLoading(true);
    const redirectUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/perfil` : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: redirectUrl,
    });
    setAuthLoading(false);

    if (error) {
      setErrorMsg('No se pudo enviar el correo de recuperación: ' + error.message);
      return;
    }

    await postBuyerSecurity({
      action: 'log_event',
      email: cleanEmail,
      event_type: 'password_reset_requested',
      details: 'Solicitud de enlace de recuperación de contraseña',
    });

    setStatusMsg(
      'Te enviamos un enlace a tu correo para restablecer tu contraseña. Revisa tu bandeja o spam.'
    );
  };

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setBlockedAccount(null);

    const cleanEmail = authEmail.trim().toLowerCase();
    const cleanName = authName.trim() || cleanEmail.split('@')[0];
    const enteredSecret = authPassword;

    if (authMode === 'recovery') {
      await handleForgotPassword(cleanEmail);
      return;
    }

    if (!cleanEmail || !enteredSecret) {
      setErrorMsg('Ingresa tu correo y contraseña.');
      return;
    }
    if (enteredSecret.length < 8) {
      setErrorMsg('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (authMode === 'signup' && enteredSecret !== authRepeatPassword) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }

    setAuthLoading(true);

    if (authMode === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: enteredSecret,
        options: {
          data: {
            full_name: cleanName,
          },
        },
      });
      setAuthLoading(false);

      if (error) {
        setErrorMsg('No se pudo crear la cuenta: ' + error.message);
        return;
      }

      const nowIso = new Date().toISOString();
      if (data?.user?.id || cleanEmail) {
        await supabase.from('profiles').upsert(
          [
            {
              ...(data?.user?.id ? { id: data.user.id } : {}),
              email: cleanEmail,
              full_name: cleanName,
              client_access_key: enteredSecret,
              password_updated_at: nowIso,
              last_login_at: data?.session ? nowIso : null,
              last_seen_at: nowIso,
              created_at: nowIso,
            },
          ],
          { onConflict: 'email' }
        );
      }

      await postBuyerSecurity({
        action: 'log_event',
        user_id: data?.user?.id || null,
        email: cleanEmail,
        event_type: 'signup',
        details: 'Registro de cuenta en perfil',
      });

      if (data?.session) {
        await postBuyerSecurity({
          action: 'log_event',
          user_id: data?.user?.id || null,
          email: cleanEmail,
          event_type: 'login',
          details: 'Inicio de sesión tras registro en perfil',
        });
      }

      setAuthPassword('');
      setAuthRepeatPassword('');

      if (!data?.session) {
        setStatusMsg(
          'Cuenta registrada. Revisa tu correo para confirmarla o desactiva "Confirm email" en Supabase si deseas entrar directo.'
        );
      } else {
        setStatusMsg('Cuenta creada e iniciaste sesión correctamente.');
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: enteredSecret,
      });

      if (error) {
        setAuthLoading(false);
        setErrorMsg('No se pudo iniciar sesión: ' + error.message);
        return;
      }

      const signedEmail = (data?.user?.email || cleanEmail).toLowerCase();
      const accessCheck = await syncUserSessionAndCheckBlock({
        email: signedEmail,
        userId: data?.user?.id || null,
        enteredPassword: enteredSecret,
        isNewLogin: true,
      });

      setAuthLoading(false);

      if (accessCheck.blocked) {
        await supabase.auth.signOut();
        setAuthPassword('');
        setBlockedAccount({
          email: signedEmail,
          reason: accessCheck.reason,
          blockedAt: accessCheck.blockedAt,
        });
        return;
      }

      await postBuyerSecurity({
        action: 'log_event',
        user_id: data?.user?.id || null,
        email: signedEmail,
        event_type: 'login',
        details: 'Inicio de sesión desde perfil',
      });
      setAuthPassword('');
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    if (newPassword.length < 8) {
      setErrorMsg('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== newPasswordRepeat) {
      setErrorMsg('Las nuevas contraseñas no coinciden.');
      return;
    }

    setPasswordUpdating(true);
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    setPasswordUpdating(false);

    if (error) {
      setErrorMsg('No se pudo actualizar la contraseña: ' + error.message);
      return;
    }

    const nowIso = new Date().toISOString();
    if (user?.id || buyerEmail) {
      const updateQuery = supabase.from('profiles').update({
        client_access_key: newPassword,
        password_updated_at: nowIso,
      });

      if (user?.id) {
        await updateQuery.eq('id', user.id);
      } else {
        await updateQuery.ilike('email', buyerEmail);
      }
    }

    if (buyerEmail) {
      await postBuyerSecurity({
        action: 'log_event',
        user_id: user?.id || null,
        email: buyerEmail,
        event_type: 'password_updated',
        details: 'Contraseña actualizada desde perfil',
      });
    }

    setNewPassword('');
    setNewPasswordRepeat('');
    setStatusMsg('Tu contraseña se actualizó correctamente.');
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
    const selectedOrder = orders.find((o) => String(o.id) === String(returnOrderId));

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

    if (buyerEmail) {
      await postBuyerSecurity({
        action: 'log_event',
        email: buyerEmail,
        event_type: 'return_incident',
        details: `Pedido ${selectedOrder?.order_code || returnOrderId}: ${returnReason}`,
      });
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

  const handleConfirmCartCheckout = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      setErrorMsg('Tu carrito está vacío.');
      return;
    }
    if (!cartAddress.trim() || !cartPhone.trim()) {
      setErrorMsg('Completa dirección y teléfono verificados antes de confirmar el pedido.');
      return;
    }

    const enrichedRows = cartItems.map((row) => {
      const prod = products.find((p) => String(p.id) === String(row.productId));
      const available = prod ? Boolean(prod.is_available) && Number(prod.stock_quantity) > 0 : true;
      const stockLimit = prod ? Number(prod.stock_quantity) || 0 : Number(row.quantity) || 1;
      const unitPrice = prod ? Number(prod.price) || 0 : Number(row.unitPrice) || 0;
      const outOfStock = !available || Number(row.quantity) > stockLimit;
      return {
        ...row,
        product: prod || null,
        unitPrice,
        stockLimit,
        outOfStock,
      };
    });

    if (enrichedRows.some((r) => r.outOfStock)) {
      setErrorMsg(
        'Hay una o más filas agotadas o sin stock suficiente. Retira o ajusta esa fila sin perder el resto del carrito.'
      );
      return;
    }

    setSubmittingCartOrder(true);
    const sharedOrderCode = generateOrderCode();
    const buyerName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      'Comprador Market Colombia';

    const orderPayloads = enrichedRows.map((row) => ({
      order_code: sharedOrderCode,
      product_id: row.productId,
      product_name: row.title,
      product_price: row.unitPrice * (Number(row.quantity) || 1),
      selected_variant: [row.variant, row.submodel].filter(Boolean).join(' · ') || null,
      quantity: Number(row.quantity) || 1,
      seller_name: row.sellerName || 'Market Colombia Oficial',
      shipping_type: row.shippingType || 'Envío Col',
      buyer_name: buyerName,
      buyer_email: user.email,
      delivery_address: `${cartAddress.trim()} · Tel: ${cartPhone.trim()}`,
      delivery_notes: cartNotes.trim() || null,
      payment_method: cartPaymentMethod,
      status: 'Nuevo',
      last_status_seen_by_buyer: false,
    }));

    const { error } = await supabase.from('orders').insert(orderPayloads);
    setSubmittingCartOrder(false);

    if (error) {
      setErrorMsg('No se pudo confirmar el pedido del carrito: ' + error.message);
      return;
    }

    if (typeof onClearCart === 'function') {
      onClearCart();
    }
    setStatusMsg(
      `¡Pedido ${sharedOrderCode} confirmado con ${orderPayloads.length} fila(s)! Ya puedes verlo en Mis pedidos.`
    );
    setActiveSection('orders');
    loadBuyerData();
  };

  const handleSendFeedbackToAdmin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    if (!feedbackSubject.trim() || !feedbackBody.trim()) {
      setErrorMsg('Escribe el asunto y el mensaje para enviar al buzón de administración.');
      return;
    }

    setSendingFeedback(true);
    const { error } = await supabase.from('store_feedback').insert([
      {
        buyer_email: user.email.toLowerCase(),
        buyer_name:
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email.split('@')[0],
        subject: feedbackSubject.trim(),
        message: feedbackBody.trim(),
        status: 'Pendiente',
      },
    ]);
    setSendingFeedback(false);

    if (error) {
      setErrorMsg('No se pudo enviar tu mensaje al buzón: ' + error.message);
      return;
    }

    setFeedbackSubject('');
    setFeedbackBody('');
    setStatusMsg('Mensaje enviado al buzón de Market Colombia.');
    loadBuyerData();
  };

  const handleMarkProofViewed = async (proofId) => {
    try {
      await supabase
        .from('delivery_proofs')
        .update({ viewed_at: new Date().toISOString(), status: 'Vista por el comprador' })
        .eq('id', proofId);
      setDeliveryProofs((prev) =>
        prev.map((p) =>
          p.id === proofId
            ? { ...p, viewed_at: new Date().toISOString(), status: 'Vista por el comprador' }
            : p
        )
      );
      if (onNotificationsUpdated) onNotificationsUpdated();
    } catch {
      // Ignorar si no aplica
    }
  };

  const handleSignOutFromSettings = async () => {
    await supabase.auth.signOut();
    setStatusMsg('Sesión cerrada en este dispositivo.');
  };

  if (blockedAccount) {
    return (
      <BlockedAccountScreen
        blockInfo={blockedAccount}
        onUnlocked={() => {
          setBlockedAccount(null);
          setAuthMode('login');
          setStatusMsg(
            'Tu cuenta ya fue desbloqueada. Ingresa tu correo y contraseña para entrar.'
          );
        }}
      />
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-7 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center mx-auto font-black text-xl">
              MC
            </div>
            <h1 className="text-2xl font-extrabold text-[#123B5D]">
              Perfil del Comprador · Market Colombia
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              {authMode === 'login'
                ? 'Inicia sesión con tu correo y contraseña para consultar tus pedidos, direcciones y favoritos.'
                : authMode === 'signup'
                ? 'Crea tu cuenta en Market Colombia con tu correo y contraseña (mínimo 8 caracteres).'
                : 'Te enviaremos un enlace a tu correo para restablecer tu contraseña de forma segura.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthRepeatPassword('');
                setErrorMsg('');
                setStatusMsg('');
              }}
              className={`py-2 rounded-xl text-xs font-extrabold transition ${
                authMode === 'login'
                  ? 'bg-[#123B5D] text-white shadow-sm'
                  : 'text-slate-700'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setAuthRepeatPassword('');
                setErrorMsg('');
                setStatusMsg('');
              }}
              className={`py-2 rounded-xl text-xs font-extrabold transition ${
                authMode === 'signup'
                  ? 'bg-[#123B5D] text-white shadow-sm'
                  : 'text-slate-700'
              }`}
            >
              Crear cuenta
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('recovery');
                setAuthPassword('');
                setAuthRepeatPassword('');
                setErrorMsg('');
                setStatusMsg('');
              }}
              className={`py-2 rounded-xl text-xs font-extrabold transition ${
                authMode === 'recovery'
                  ? 'bg-[#123B5D] text-white shadow-sm'
                  : 'text-slate-700'
              }`}
            >
              Recuperar
            </button>
          </div>

          {statusMsg && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-3.5 py-2.5 rounded-2xl text-xs font-semibold">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-300 text-[#D94F4F] px-3.5 py-2.5 rounded-2xl text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleEmailAuth} className="space-y-3.5 text-left">
            {authMode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo electrónico *
              </label>
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>

            {authMode !== 'recovery' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Contraseña *
                </label>
                <input
                  type="password"
                  required
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                {authMode === 'signup' && authPassword.length > 0 && authPassword.length < 8 && (
                  <p className="mt-1 text-xs font-semibold text-[#D94F4F]">
                    La contraseña debe tener mínimo 8 caracteres.
                  </p>
                )}
              </div>
            )}

            {authMode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Repetir contraseña *
                </label>
                <input
                  type="password"
                  required
                  value={authRepeatPassword}
                  onChange={(e) => setAuthRepeatPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                {authRepeatPassword.length > 0 && !passwordsMatch && (
                  <p className="mt-1 text-xs font-bold text-[#D94F4F]">
                    Las contraseñas no coinciden.
                  </p>
                )}
              </div>
            )}

            {authMode === 'login' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('recovery');
                    setAuthPassword('');
                    setErrorMsg('');
                    setStatusMsg('');
                  }}
                  className="text-xs font-bold text-[#123B5D] hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || !isFormValid}
              className="w-full py-3 px-5 rounded-2xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm shadow transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {authLoading
                ? 'Procesando...'
                : authMode === 'login'
                ? 'Iniciar sesión'
                : authMode === 'signup'
                ? 'Crear cuenta'
                : 'Enviar enlace de recuperación'}
            </button>
          </form>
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

  const cartTotalCOP = (cartItems || []).reduce(
    (sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0),
    0
  );

  const sections = [
    { id: 'cart', label: 'Carrito', icon: ShoppingCart, badge: cartItems.length },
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
    { id: 'mailbox_proofs', label: 'Buzón y Actas', icon: MessageSquare, badge: deliveryProofs.length || null },
    { id: 'payments_help', label: 'Pagos, Seguridad y Ayuda', icon: CreditCard },
    { id: 'settings', label: 'Ajustes', icon: Settings },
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
          {activeSection === 'cart' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#123B5D]">
                      Carrito multi-producto ({cartItems.length} fila(s))
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cada variante o subvariante mantiene su fila independiente con validación de stock.
                    </p>
                  </div>
                  {cartItems.length > 0 && typeof onClearCart === 'function' && (
                    <button
                      type="button"
                      onClick={onClearCart}
                      className="text-xs font-bold text-[#D94F4F] bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl"
                    >
                      Vaciar carrito
                    </button>
                  )}
                </div>

                {cartItems.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-sm text-slate-600 font-semibold">
                      Tu carrito está vacío.
                    </p>
                    <Link
                      to="/"
                      className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
                    >
                      Ir al catálogo
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {cartItems.map((row) => {
                      const prod = products.find((p) => String(p.id) === String(row.productId));
                      const stockLimit = prod ? Number(prod.stock_quantity) || 0 : 99;
                      const isRowOutOfStock = prod
                        ? !prod.is_available || stockLimit <= 0 || Number(row.quantity) > stockLimit
                        : false;
                      const rowSubtotal = (Number(row.unitPrice) || 0) * (Number(row.quantity) || 0);

                      return (
                        <div
                          key={row.lineKey}
                          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                            isRowOutOfStock
                              ? 'border-red-300 bg-red-50/40'
                              : 'border-slate-200 bg-slate-50/50'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <img
                              src={
                                row.image ||
                                prod?.images?.[0] ||
                                'https://placehold.co/100x100/e2e8f0/123B5D?text=MC'
                              }
                              alt={row.title}
                              className="w-16 h-16 rounded-xl object-cover bg-white border border-slate-200 shrink-0"
                            />
                            <div className="space-y-1">
                              <p className="font-extrabold text-sm text-slate-900">{row.title}</p>
                              <p className="text-xs text-slate-600">
                                Variante: <strong>{row.variant || 'Estándar'}</strong>
                                {row.submodel ? ` · Submodelo/Talla: ${row.submodel}` : ''}
                              </p>
                              <p className="text-xs text-slate-500">
                                {row.shippingType || 'Envío Col'} · Unitario: {formatCOP(row.unitPrice)}
                              </p>
                              {isRowOutOfStock && (
                                <p className="text-xs font-bold text-[#D94F4F] inline-flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Fila agotada o excede stock ({stockLimit} disp.). No bloquea el resto.
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCartItemQty &&
                                  onUpdateCartItemQty(row.lineKey, (Number(row.quantity) || 1) - 1)
                                }
                                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-extrabold text-slate-800"
                              >
                                -
                              </button>
                              <span className="w-8 text-center text-sm font-extrabold">
                                {row.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCartItemQty &&
                                  onUpdateCartItemQty(row.lineKey, (Number(row.quantity) || 1) + 1)
                                }
                                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-extrabold text-slate-800"
                              >
                                +
                              </button>
                            </div>

                            <div className="text-right min-w-[95px]">
                              <p className="text-sm font-black text-[#123B5D]">
                                {formatCOP(rowSubtotal)}
                              </p>
                            </div>

                            {typeof onRemoveCartItem === 'function' && (
                              <button
                                type="button"
                                onClick={() => onRemoveCartItem(row.lineKey)}
                                className="p-2 rounded-lg bg-red-50 text-[#D94F4F] hover:bg-red-100"
                                title="Quitar fila"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleConfirmCartCheckout}
                className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
              >
                <h3 className="text-lg font-extrabold text-[#123B5D]">Resumen y confirmación</h3>
                <div className="bg-slate-50 rounded-2xl p-4 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total del pedido:</span>
                    <strong className="text-[#123B5D] font-black">{formatCOP(cartTotalCOP)}</strong>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {cartTotalCOP >= 500000
                      ? 'Pedido de alto valor (>= 500.000 COP): sujeto a revisión y acta de entrega.'
                      : 'Envío según modalidad del producto.'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dirección de entrega *
                  </label>
                  <input
                    type="text"
                    required
                    value={cartAddress}
                    onChange={(e) => setCartAddress(e.target.value)}
                    placeholder="Calle / Carrera, barrio, ciudad"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Teléfono de contacto *
                  </label>
                  <input
                    type="text"
                    required
                    value={cartPhone}
                    onChange={(e) => setCartPhone(e.target.value)}
                    placeholder="Ej: 300 000 0000"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Forma de pago
                  </label>
                  <select
                    value={cartPaymentMethod}
                    onChange={(e) => setCartPaymentMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Pago en casa">Pago en casa</option>
                    <option value="Tarjeta">Tarjeta</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Notas de entrega
                  </label>
                  <textarea
                    rows="2"
                    value={cartNotes}
                    onChange={(e) => setCartNotes(e.target.value)}
                    placeholder="Horario, portería o referencias"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingCartOrder || cartItems.length === 0}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm disabled:opacity-50"
                >
                  {submittingCartOrder ? 'Confirmando...' : 'Confirmar pedido del carrito'}
                </button>
              </form>
            </div>
          )}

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
                            {matchedProduct && (
                              <Link
                                to={`/producto/${matchedProduct.slug}`}
                                className="inline-flex items-center gap-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 rounded-xl"
                              >
                                Ver producto / comprar de nuevo
                              </Link>
                            )}
                            {!ord.return_status && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReturnOrderId(ord.id);
                                  setActiveSection('returns');
                                }}
                                className="inline-flex items-center gap-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-3.5 py-2 rounded-xl"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Solicitar devolución o reembolso
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeSection === 'notifications' && (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">Notificaciones</h2>
                  <p className="text-xs text-slate-500">
                    Avisos automáticos cuando cambia el estado de tus pedidos o se responde una
                    devolución/reembolso.
                  </p>
                </div>
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={markNotificationsAsRead}
                    className="text-xs font-bold bg-[#123B5D] text-white px-3.5 py-2 rounded-xl"
                  >
                    Marcar todas como leídas
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="text-sm text-slate-500 py-6">
                  No tienes notificaciones todavía. Cuando realices un pedido y cambie su estado,
                  aparecerá aquí.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`py-4 flex items-start justify-between gap-3 ${
                        n.unread ? 'bg-amber-50/40 px-3 rounded-2xl' : ''
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Bell className="w-4 h-4 text-[#123B5D]" />
                          <span className="text-sm font-bold text-slate-900">{n.message}</span>
                          {n.unread && (
                            <span className="text-[10px] font-black uppercase bg-[#D94F4F] text-white px-2 py-0.5 rounded-full">
                              Nuevo
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {n.date ? new Date(n.date).toLocaleString('es-CO') : ''}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'returns' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleSubmitReturn}
                className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
              >
                <h2 className="text-lg font-extrabold text-[#123B5D]">
                  Solicitar devolución o reembolso
                </h2>
                <p className="text-xs text-slate-500">
                  Elige el pedido, indica el motivo y cuéntanos brevemente qué ocurrió.
                </p>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Selecciona el pedido *
                  </label>
                  <select
                    value={returnOrderId}
                    onChange={(e) => setReturnOrderId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">-- Elige un pedido --</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_code} · {o.product_name} ({formatCOP(o.product_price)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Motivo principal *
                  </label>
                  <select
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {RETURN_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Detalles adicionales (opcional)
                  </label>
                  <textarea
                    rows="3"
                    placeholder="Describe el estado del producto o qué necesitas..."
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingReturn}
                  className="w-full py-3 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm"
                >
                  {submittingReturn ? 'Enviando solicitud...' : 'Enviar solicitud'}
                </button>
              </form>

              <div className="lg:col-span-6 space-y-3">
                <h2 className="text-lg font-extrabold text-slate-900">
                  Historial de devoluciones y reembolsos
                </h2>
                {orders.filter((o) => o.return_status).length === 0 ? (
                  <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No has enviado solicitudes de devolución o reembolso todavía.
                  </div>
                ) : (
                  orders
                    .filter((o) => o.return_status)
                    .map((o) => (
                      <div
                        key={o.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5 shadow-sm"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sm text-slate-900">
                            {o.order_code} · {o.product_name}
                          </span>
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                            {o.return_status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700">
                          <strong>Motivo:</strong> {o.return_reason}
                        </p>
                        {o.return_notes && (
                          <p className="text-xs text-slate-600">
                            <strong>Tu detalle:</strong> {o.return_notes}
                          </p>
                        )}
                        {o.return_admin_note && (
                          <p className="text-xs text-[#123B5D] font-semibold bg-slate-50 p-2.5 rounded-xl mt-1">
                            Respuesta del equipo: {o.return_admin_note}
                          </p>
                        )}
                      </div>
                    ))
                )}
              </div>
            </div>
          )}

          {activeSection === 'addresses' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleAddAddress}
                className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
              >
                <h2 className="text-lg font-extrabold text-[#123B5D]">
                  Agregar nueva dirección
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Etiqueta
                    </label>
                    <input
                      type="text"
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      placeholder="Casa, Trabajo, Portería..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Teléfono de contacto
                    </label>
                    <input
                      type="text"
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      placeholder="Ej: 300 000 0000"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Ciudad / Municipio y Departamento
                  </label>
                  <input
                    type="text"
                    value={addrCityDept}
                    onChange={(e) => setAddrCityDept(e.target.value)}
                    placeholder="Ej: Anserma, Caldas"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dirección completa *
                  </label>
                  <input
                    type="text"
                    required
                    value={addrLine}
                    onChange={(e) => setAddrLine(e.target.value)}
                    placeholder="Ej: Carrera 5 # 12-34, Barrio Centro"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Indicaciones adicionales
                  </label>
                  <input
                    type="text"
                    value={addrNotes}
                    onChange={(e) => setAddrNotes(e.target.value)}
                    placeholder="Casa blanca, portería, horario..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addrDefault}
                    onChange={(e) => setAddrDefault(e.target.checked)}
                  />
                  Usar como dirección predeterminada al comprar
                </label>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-sm inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Guardar dirección
                </button>
              </form>

              <div className="lg:col-span-6 space-y-3">
                <h2 className="text-lg font-extrabold text-slate-900">
                  Direcciones guardadas ({addresses.length})
                </h2>
                {addresses.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No tienes direcciones guardadas aún. Guarda una aquí para autocompletar tus
                    compras más rápido.
                  </div>
                ) : (
                  addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex items-start justify-between gap-3 shadow-sm"
                    >
                      <div className="space-y-1 text-xs sm:text-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-[#123B5D]">{addr.label}</span>
                          {addr.is_default && (
                            <span className="text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                              Predeterminada
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-slate-900">{addr.address_line}</p>
                        {addr.city_department && (
                          <p className="text-xs text-slate-600">{addr.city_department}</p>
                        )}
                        {addr.phone && (
                          <p className="text-xs text-slate-500">Tel: {addr.phone}</p>
                        )}
                        {addr.notes && (
                          <p className="text-xs text-slate-500">Nota: {addr.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!addr.is_default && (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultAddress(addr.id)}
                            className="text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded-lg"
                          >
                            Predeterminar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteAddress(addr.id)}
                          className="p-2 rounded-lg bg-red-50 text-[#D94F4F] hover:bg-red-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeSection === 'favorites' && (
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold text-slate-900">
                Favoritos y lista de deseos ({favoriteProducts.length})
              </h2>

              {favoriteProducts.length === 0 ? (
                <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    Todavía no tienes productos guardados en favoritos. Toca el corazón en cualquier
                    producto del catálogo para guardarlo aquí.
                  </p>
                  <Link
                    to="/"
                    className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
                  >
                    Ir al catálogo
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {favoriteProducts.map(({ favId, product }) => (
                    <div
                      key={favId}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3 shadow-sm"
                    >
                      <Link to={`/producto/${product.slug}`} className="flex items-center gap-3">
                        <img
                          src={
                            product.images?.[0] ||
                            'https://placehold.co/120x120/e2e8f0/123B5D?text=MC'
                          }
                          alt={product.title}
                          className="w-16 h-16 rounded-xl object-cover bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-900 line-clamp-2">
                            {product.title}
                          </p>
                          <p className="text-base font-black text-[#123B5D] mt-0.5">
                            {formatCOP(product.price)}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {product.seller_name || 'Market Colombia'}
                          </p>
                        </div>
                      </Link>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <Link
                          to={`/producto/${product.slug}`}
                          className="text-xs font-extrabold text-[#123B5D] hover:underline"
                        >
                          Ver producto
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleRemoveFavorite(favId)}
                          className="text-xs font-bold text-[#D94F4F] hover:underline inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Quitar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'mailbox_proofs' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleSendFeedbackToAdmin}
                className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
              >
                <h2 className="text-lg font-extrabold text-[#123B5D]">
                  Buzón directo hacia Administración
                </h2>
                <p className="text-xs text-slate-500">
                  Envía dudas, novedades o comentarios al equipo de Market Colombia.
                </p>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Asunto *
                  </label>
                  <input
                    type="text"
                    required
                    value={feedbackSubject}
                    onChange={(e) => setFeedbackSubject(e.target.value)}
                    placeholder="Ej: Consulta sobre mi paquete o entrega"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mensaje *
                  </label>
                  <textarea
                    rows="4"
                    required
                    value={feedbackBody}
                    onChange={(e) => setFeedbackBody(e.target.value)}
                    placeholder="Escribe tu mensaje..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingFeedback}
                  className="w-full py-3 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm disabled:opacity-50"
                >
                  {sendingFeedback ? 'Enviando...' : 'Enviar al buzón'}
                </button>

                {feedbackMessages.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <p className="text-xs font-extrabold text-slate-700">Mensajes enviados</p>
                    {feedbackMessages.map((m) => (
                      <div key={m.id} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                        <p className="font-bold text-slate-900">{m.subject}</p>
                        <p className="text-slate-600">{m.message}</p>
                        {m.admin_reply && (
                          <p className="text-[#123B5D] font-semibold">
                            Respuesta admin: {m.admin_reply}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </form>

              <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-[#123B5D]" />
                  <h2 className="text-lg font-extrabold text-[#123B5D]">
                    Actas y comprobantes de entrega
                  </h2>
                </div>
                {deliveryProofs.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Aún no hay actas o comprobantes de entrega cargados para tus pedidos.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {deliveryProofs.map((proof) => (
                      <div
                        key={proof.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#123B5D]">
                            Pedido {proof.order_code}
                          </span>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {proof.viewed_at ? 'Vista por el comprador' : proof.status || 'Enviada'}
                          </span>
                        </div>
                        {proof.image_url && (
                          <a
                            href={proof.image_url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => handleMarkProofViewed(proof.id)}
                            className="inline-block text-xs font-bold text-[#123B5D] underline"
                          >
                            Abrir acta en imagen
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSection === 'payments_help' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-6 space-y-5">
                <form
                  onSubmit={handleAddPaymentPref}
                  className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-extrabold text-[#123B5D]">
                      Formas de pago
                    </h2>
                    <span className="text-[11px] font-bold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full">
                      Métodos guardados
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Registra tu forma de pago preferida para agilizar tus compras en Market Colombia.
                  </p>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Modalidad de pago
                    </label>
                    <select
                      value={payType}
                      onChange={(e) => setPayType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="Pago en casa">Pago en casa</option>
                      <option value="Tarjeta">Tarjeta</option>
                      <option value="Nequi / Transferencia">Nequi / Transferencia</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre o etiqueta de la forma de pago *
                    </label>
                    <input
                      type="text"
                      required
                      value={payAlias}
                      onChange={(e) => setPayAlias(e.target.value)}
                      placeholder="Escribe aquí el nombre o banco de tu forma de pago"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Número completo de la tarjeta o datos de pago
                    </label>
                    <input
                      type="text"
                      value={payHint}
                      onChange={(e) => setPayHint(e.target.value)}
                      placeholder="Ingresa el número completo de la tarjeta"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={payDefault}
                      onChange={(e) => setPayDefault(e.target.checked)}
                    />
                    Marcar como forma de pago principal
                  </label>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-[#123B5D] text-white font-extrabold text-sm"
                  >
                    Guardar forma de pago
                  </button>
                </form>

                <div className="space-y-2.5">
                  {paymentMethods.map((pm) => (
                    <div
                      key={pm.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-sm text-slate-900">
                          {pm.method_type} · <span className="text-[#123B5D]">{pm.alias}</span>
                        </p>
                        {pm.reference_hint && (
                          <p className="text-xs text-slate-500">{pm.reference_hint}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePaymentPref(pm.id)}
                        className="p-2 rounded-lg bg-red-50 text-[#D94F4F]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-6 h-fit">
                <form
                  onSubmit={handleUpdatePassword}
                  className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-5 h-5 text-[#123B5D]" />
                    <h2 className="text-lg font-extrabold text-[#123B5D]">
                      Cambiar o restablecer contraseña
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500">
                    Actualiza tu contraseña aquí o pídete un enlace por correo para recuperarla.
                  </p>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nueva contraseña *
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Repetir nueva contraseña *
                    </label>
                    <input
                      type="password"
                      value={newPasswordRepeat}
                      onChange={(e) => setNewPasswordRepeat(e.target.value)}
                      placeholder="Repite la nueva contraseña"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    {newPasswordRepeat.length > 0 && newPassword !== newPasswordRepeat && (
                      <p className="mt-1 text-xs font-bold text-[#D94F4F]">
                        Las contraseñas no coinciden.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={passwordUpdating}
                      className="flex-1 py-3 px-4 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm disabled:opacity-50"
                    >
                      {passwordUpdating ? 'Actualizando...' : 'Guardar nueva contraseña'}
                    </button>
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => handleForgotPassword(user.email)}
                      className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-sm inline-flex items-center gap-1.5"
                    >
                      <MailCheck className="w-4 h-4" /> Enviar enlace al correo
                    </button>
                  </div>
                </form>

                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-3">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 text-[#123B5D]" />
                    <h2 className="text-lg font-extrabold text-[#123B5D]">
                      Ayuda y soporte · {storeSettings?.store_name || 'Market Colombia'}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-600">
                    Si necesitas ayuda con tu pedido o cuenta, revisa tus notificaciones o envía una
                    solicitud desde la pestaña de devoluciones y reembolsos.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'settings' && (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm max-w-2xl space-y-5">
              <div>
                <h2 className="text-xl font-extrabold text-[#123B5D]">Ajustes de cuenta</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gestiona tu sesión, contraseña y preferencias locales sin exponer credenciales.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <p>
                  <strong>Cuenta activa:</strong> {user.email}
                </p>
                <p>
                  <strong>Dirección predeterminada:</strong>{' '}
                  {addresses.find((a) => a.is_default)?.address_line || 'Sin configurar'}
                </p>
              </div>

              <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 cursor-pointer text-sm font-bold text-slate-800">
                <span>Efectos de sonido suaves en la interfaz</span>
                <input
                  type="checkbox"
                  checked={soundEnabledLocal}
                  onChange={(e) => setSoundEnabledLocal(e.target.checked)}
                />
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setActiveSection('payments_help')}
                  className="px-4 py-2.5 rounded-xl bg-[#123B5D] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-4 h-4" /> Cambiar contraseña
                </button>
                <button
                  type="button"
                  onClick={handleSignOutFromSettings}
                  className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#D94F4F] border border-red-200 text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" /> Cerrar sesión / Cambiar de cuenta
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
