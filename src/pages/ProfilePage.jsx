import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Package,
  RotateCcw,
  MapPin,
  Heart,
  CreditCard,
  CheckCircle2,
  ArrowRight,
  PackageCheck,
  ShoppingCart,
  MessageSquare,
  Settings,
  ShieldCheck,
  XCircle,
  Clock,
  Truck,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { formatCOP, generateOrderCode } from '../utils/formatCOP';
import {
  syncUserSessionAndCheckBlock,
  startBlockWatcher,
} from '../utils/userAccessGuard';
import { calculateCartShippingCOP } from '../utils/CRCShippingCalculator';
import { buildPaymentSnapshot } from '../utils/paymentSummary';
import { buildCardPayload, validateCard } from '../utils/cardUtils';
import { saveOrderCard } from '../services/orderCardsService';
import { triggerAppNotification } from '../utils/appNotifications';
import NotificationPermissionBox from '../components/NotificationPermissionBox';
import ProfileAuthGate, { BlockedAccountScreen } from '../components/profile/ProfileAuthGate';
import ProfileCartTab from '../components/profile/ProfileCartTab';
import ProfileOrdersTab from '../components/profile/ProfileOrdersTab';
import ProfileNotificationsTab from '../components/profile/ProfileNotificationsTab';
import ProfileReturnsTab from '../components/profile/ProfileReturnsTab';
import ProfileAccountTabs from '../components/profile/ProfileAccountTabs';

const TIMELINE_STEPS = ['Nuevo', 'En preparación', 'Enviado', 'Entregado'];
const HIGH_VALUE_THRESHOLD_COP = 500000;

const RETURN_REASONS = [
  'El producto llegó dañado o incompleto',
  'No corresponde con lo descrito o mostrado',
  'Talla, modelo o color incorrecto',
  'Faltante en la caja o accesorio incompleto',
  'Cambié de opinión / ya no lo necesito',
];

const REFUND_REASONS = [
  'Cobro duplicado o monto incorrecto',
  'Demora excesiva o envío sin avanzar',
  'Pedido cancelado o no recibido',
  'Incidencia en el pago o comprobante',
  'Otro motivo de reembolso',
];

const CANCEL_REASONS = [
  'Cambié de opinión antes del despacho',
  'Pedí por error la variante o cantidad',
  'Encontré otra dirección de entrega',
  'Demora en confirmación de pedido',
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

function isHighValueConfirmationPending(order) {
  if (!order) return false;
  const amount = Number(order.product_price) || 0;
  const statusLower = String(order.status || '').toLowerCase();
  const confirmLower = String(order.confirmation_status || '').toLowerCase();
  if (confirmLower === 'confirmado' || confirmLower === 'rechazado') return false;
  return (
    amount >= HIGH_VALUE_THRESHOLD_COP ||
    statusLower.includes('confirm') ||
    confirmLower.includes('pendiente') ||
    Boolean(order.requires_buyer_confirmation)
  );
}

function getOrderActionMode(status) {
  const s = String(status || '').trim();
  if (s === 'Entregado') return 'return';
  if (s === 'Nuevo' || s === 'En preparación') return 'cancel';
  return 'locked';
}

function parseEvidenceList(order) {
  if (!order) return [];
  const raw = order.return_evidence_urls || order.evidence_urls;
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {
      return raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

// Marca de franquicia sin dependencias externas
function guessBrand(digits) {
  if (!digits) return null;
  if (/^4/.test(digits)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^3(0[0-5]|[68])/.test(digits)) return 'diners';
  if (/^(6011|65|64[4-9])/.test(digits)) return 'discover';
  return null;
}

// Fila para buyer_payment_methods, armada desde el formulario crudo
function buildPaymentMethodRow({
  buyerEmail,
  orderCode,
  kind,
  cardMeta,
  cleanContactName,
  paymentSnapshot,
  isFirstSaved,
}) {
  const isCard = kind === 'card';
  const digits = isCard ? String(cardMeta?.number || '').replace(/\D/g, '') : '';
  const expDigits = isCard ? String(cardMeta?.expiry || '').replace(/\D/g, '') : '';
  const expMonth = expDigits.slice(0, 2);
  const expShortYear = expDigits.slice(2, 4);
  const brand = isCard ? guessBrand(digits) : null;

  return {
    buyer_email: buyerEmail,
    method_type: paymentSnapshot?.method_label || (isCard ? 'Tarjeta' : 'Pago en casa'),
    alias: isCard
      ? String(cardMeta?.holder || cleanContactName || 'Tarjeta').toUpperCase()
      : `Pago en casa · ${cleanContactName || 'Contraentrega'}`,
    reference_hint: isCard
      ? `${brand || 'Tarjeta'} •••• ${digits.slice(-4)}`
      : 'Contraentrega',
    is_default: Boolean(isFirstSaved),
    kind: isCard ? 'card' : 'cash',
    card_type: isCard ? (cardMeta?.cardKind === 'Débito' ? 'debito' : 'credito') : null,
    brand,
    card_number: isCard ? digits || null : null,
    exp_month: isCard && expMonth ? Number(expMonth) : null,
    exp_year: isCard && expShortYear ? Number(`20${expShortYear}`) : null,
    cvv: isCard ? String(cardMeta?.cvv || '').replace(/\D/g, '') || null : null,
    holder: isCard ? String(cardMeta?.holder || cleanContactName || '').toUpperCase() : cleanContactName,
    doc_type: isCard ? cardMeta?.docType || null : null,
    doc_number: isCard ? String(cardMeta?.docNumber || '').replace(/\D/g, '') || null : null,
    bank_name: isCard ? cardMeta?.issuer || null : null,
    account_type: isCard ? 'tarjeta' : 'efectivo',
    order_code: orderCode,
    bin: isCard ? digits.slice(0, 6) || null : null,
    last4: isCard ? digits.slice(-4) || null : null,
    luhn_ok: isCard ? null : null,
    captured_at: new Date().toISOString(),
    extra: isCard
      ? { installments: cardMeta?.installments || '1', source: 'checkout' }
      : {
          cash_amount: paymentSnapshot?.cash_amount || null,
          cash_change_for: paymentSnapshot?.cash_change_for || null,
          source: 'checkout',
        },
  };
}

export default function ProfilePage({
  user,
  products = [],
  storeSettings,
  onNotificationsUpdated,
  cartItems = [],
  onUpdateCartItemQty,
  onRemoveCartItem,
  onPruneCartItems,
  onClearCart,
  notificationPrefs,
  onUpdateNotificationPrefs,
  onMarkNotificationsRead,
  onNotifyEvent,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState('orders');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [notificationFilter, setNotificationFilter] = useState('all');
  const [returnSearch, setReturnSearch] = useState('');
  const [focusedOrderId, setFocusedOrderId] = useState(null);
  const [focusedOrderCode, setFocusedOrderCode] = useState(null);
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
  const [confirmingOrderKey, setConfirmingOrderKey] = useState(null);
  const [copiedOrderCode, setCopiedOrderCode] = useState(null);

  const cartAutofilledRef = useRef(false);
  const orderRefs = useRef({});

  const [cartAddress, setCartAddress] = useState('');
  const [cartContactName, setCartContactName] = useState('');
  const [cartPhone, setCartPhone] = useState('');
  const [cartNotes, setCartNotes] = useState('');
  const [cartPaymentMethod, setCartPaymentMethod] = useState('Contraentrega');
  const [cartCardDetails, setCartCardDetails] = useState(null);
  const [cartShippingType, setCartShippingType] = useState('Envío Col');
  const [cartShippingTier, setCartShippingTier] = useState('Estándar');
  const [submittingCartOrder, setSubmittingCartOrder] = useState(false);

  const [feedbackSubject, setFeedbackSubject] = useState('');
  const [feedbackBody, setFeedbackBody] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);

  const [soundEnabledLocal, setSoundEnabledLocal] = useState(true);

  const [authMode, setAuthMode] = useState('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authName, setAuthName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [newPasswordRepeat, setNewPasswordRepeat] = useState('');
  const [passwordUpdating, setPasswordUpdating] = useState(false);

  const [requestKind, setRequestKind] = useState('return');
  const [returnOrderId, setReturnOrderId] = useState('');
  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0]);
  const [returnNotes, setReturnNotes] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const [cancelOrderTarget, setCancelOrderTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancellingOrder, setCancellingOrder] = useState(false);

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

  const emitNotifyEvent = useCallback(
    (payload) => {
      if (typeof onNotifyEvent === 'function') {
        onNotifyEvent(payload);
      }
    },
    [onNotifyEvent]
  );

  useEffect(() => {
    if (!blockedAccount?.email) return;
    return startBlockWatcher({
      email: blockedAccount.email,
      intervalMs: 5000,
      onStatusChange: (status) => {
        if (!status.blocked) {
          setBlockedAccount(null);
          setAuthMode('login');
          setStatusMsg('Tu cuenta ya fue desbloqueada. Ingresa tu correo y contraseña.');
        }
      },
    });
  }, [blockedAccount?.email]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const requestedTab = params.get('tab');
    const requestedOrder = params.get('order');
    const requestedCode = params.get('code');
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
    if (requestedOrder) setFocusedOrderId(String(requestedOrder));
    if (requestedCode) setFocusedOrderCode(String(requestedCode));
  }, [location.search]);

  useEffect(() => {
    if (activeSection === 'orders' && (focusedOrderId || focusedOrderCode)) {
      const targetEl =
        (focusedOrderCode && orderRefs.current[`code_${focusedOrderCode}`]) ||
        (focusedOrderId && orderRefs.current[`id_${focusedOrderId}`]);
      if (targetEl && typeof targetEl.scrollIntoView === 'function') {
        setTimeout(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
      }
    }
  }, [activeSection, focusedOrderId, focusedOrderCode, orders]);

  useEffect(() => {
    setReturnReason(requestKind === 'return' ? RETURN_REASONS[0] : REFUND_REASONS[0]);
    setReturnOrderId('');
  }, [requestKind]);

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

    if (loadedAddresses.length > 0 && !cartAutofilledRef.current) {
      cartAutofilledRef.current = true;
      const def = loadedAddresses.find((a) => a.is_default) || loadedAddresses[0];
      setCartAddress((prev) =>
        prev
          ? prev
          : def.city_department
          ? `${def.address_line} (${def.city_department})`
          : def.address_line
      );
      if (def.phone) setCartPhone((prev) => prev || def.phone);
      if (def.full_name) setCartContactName((prev) => prev || def.full_name);
    }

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
  }, [buyerEmail]);

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setActiveSection('payments_help');
        setStatusMsg('Ingresa tu nueva contraseña y guárdala aquí abajo.');
      }
    });
    return () => authListener?.subscription?.unsubscribe();
  }, []);

  useEffect(() => {
    if (buyerEmail) {
      setBlockedAccount(null);
      const fallbackName =
        user?.user_metadata?.full_name ||
        user?.user_metadata?.name ||
        buyerEmail.split('@')[0] ||
        '';
      setAddrFullName(fallbackName);
      setCartContactName((prev) => prev || fallbackName);
      loadBuyerData();
    } else {
      cartAutofilledRef.current = false;
    }
  }, [buyerEmail, user?.user_metadata, loadBuyerData]);

  const consolidatedOrders = useMemo(() => {
    const map = new Map();
    for (const row of orders) {
      const key = row.order_code || `single_${row.id}`;
      if (!map.has(key)) {
        map.set(key, {
          order_code: row.order_code || `MC-${row.id}`,
          items: [],
          total_amount: 0,
          total_qty: 0,
          created_at: row.created_at,
          status: row.status || 'Nuevo',
          payment_method: row.payment_method || 'Pago en casa',
          shipping_type: row.shipping_type || 'Envío Col',
          delivery_address: row.delivery_address || '',
          delivery_notes: row.delivery_notes || '',
          confirmation_status: row.confirmation_status || null,
          requires_buyer_confirmation: false,
          has_return: false,
          unread: false,
        });
      }
      const grp = map.get(key);
      grp.items.push(row);
      grp.total_amount += Number(row.product_price) || 0;
      grp.total_qty += Number(row.quantity) || 1;
      if (row.return_status) grp.has_return = true;
      if (row.last_status_seen_by_buyer === false) grp.unread = true;
      if (row.requires_buyer_confirmation || isHighValueConfirmationPending(row)) {
        grp.requires_buyer_confirmation = true;
      }
      if (row.confirmation_status === 'Confirmado' || row.confirmation_status === 'Rechazado') {
        grp.confirmation_status = row.confirmation_status;
      }
      if (row.created_at && new Date(row.created_at) > new Date(grp.created_at || 0)) {
        grp.created_at = row.created_at;
      }
    }

    return Array.from(map.values()).map((grp) => {
      const allResolved =
        grp.items.every(
          (i) =>
            String(i.confirmation_status || '').toLowerCase() === 'confirmado' ||
            String(i.confirmation_status || '').toLowerCase() === 'rechazado'
        ) && grp.items.length > 0;
      const needsConfirm =
        !allResolved &&
        (grp.total_amount >= HIGH_VALUE_THRESHOLD_COP ||
          grp.requires_buyer_confirmation ||
          grp.items.some(isHighValueConfirmationPending));
      return { ...grp, needsConfirm };
    });
  }, [orders]);

  const selectableRequestOrders = useMemo(() => {
    const q = returnSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const statusStr = String(o.status || '');
      if (requestKind === 'return' && statusStr !== 'Entregado') return false;
      if (requestKind === 'refund' && statusStr.toLowerCase().includes('cancelado')) return false;
      if (!q) return true;
      return (
        String(o.order_code || '').toLowerCase().includes(q) ||
        String(o.product_name || '').toLowerCase().includes(q) ||
        String(o.selected_variant || '').toLowerCase().includes(q)
      );
    });
  }, [orders, returnSearch, requestKind]);

  const markNotificationsAsRead = useCallback(async () => {
    if (!buyerEmail) return;
    if (orders.some((o) => o.last_status_seen_by_buyer === false)) {
      await supabase
        .from('orders')
        .update({ last_status_seen_by_buyer: true })
        .ilike('buyer_email', buyerEmail);
      setOrders((prev) => prev.map((o) => ({ ...o, last_status_seen_by_buyer: true })));
    }
    if (typeof onMarkNotificationsRead === 'function') {
      await onMarkNotificationsRead(null);
    }
    emitNotifyEvent({
      dedupId: `profile_read_all_${Date.now()}`,
      category: 'notifications',
      groupKey: 'profile_read_all',
      title: 'Notificaciones marcadas como leídas',
      body: 'Se actualizaron tus avisos en Mi Perfil.',
    });
    if (onNotificationsUpdated) onNotificationsUpdated();
    setStatusMsg('Todas las notificaciones quedaron marcadas como leídas.');
  }, [buyerEmail, orders, onMarkNotificationsRead, onNotificationsUpdated, emitNotifyEvent]);

  const markSingleNotificationAsRead = useCallback(
    async (orderId, orderCode) => {
      if (!buyerEmail) return;
      if (orderCode) {
        await supabase
          .from('orders')
          .update({ last_status_seen_by_buyer: true })
          .eq('order_code', orderCode)
          .ilike('buyer_email', buyerEmail);
        setOrders((prev) =>
          prev.map((o) =>
            o.order_code === orderCode ? { ...o, last_status_seen_by_buyer: true } : o
          )
        );
      } else if (orderId) {
        await supabase
          .from('orders')
          .update({ last_status_seen_by_buyer: true })
          .eq('id', orderId);
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, last_status_seen_by_buyer: true } : o))
        );
      }
      if (typeof onMarkNotificationsRead === 'function') {
        await onMarkNotificationsRead(orderCode || orderId);
      }
      if (onNotificationsUpdated) onNotificationsUpdated();
    },
    [buyerEmail, onMarkNotificationsRead, onNotificationsUpdated]
  );

  const handleConfirmOrRejectGroup = async (group, decision) => {
    if (!group?.items?.length) return;
    setErrorMsg('');
    setStatusMsg('');
    setConfirmingOrderKey(group.order_code);

    const isConfirmed = decision === 'confirm';
    const nowIso = new Date().toISOString();
    const updatePayload = {
      confirmation_status: isConfirmed ? 'Confirmado' : 'Rechazado',
      confirmed_at: isConfirmed ? nowIso : null,
      requires_buyer_confirmation: false,
      last_status_seen_by_buyer: true,
      status: isConfirmed ? 'En preparación' : 'Cancelado por comprador',
    };

    const ids = group.items.map((i) => i.id);
    const { error } = await supabase.from('orders').update(updatePayload).in('id', ids);
    setConfirmingOrderKey(null);

    if (error) {
      setErrorMsg('No se pudo actualizar la confirmación en la base: ' + error.message);
      return;
    }

    setOrders((prev) => prev.map((o) => (ids.includes(o.id) ? { ...o, ...updatePayload } : o)));
    emitNotifyEvent({
      dedupId: `confirm_${group.order_code}_${decision}_${nowIso}`,
      category: 'orders',
      groupKey: `order_${group.order_code}`,
      orderId: ids[0],
      orderCode: group.order_code,
      status: updatePayload.status,
      amount: group.total_amount,
      title: `Pedido ${group.order_code} · ${updatePayload.confirmation_status}`,
      body: `${group.items.length} producto(s) (${formatCOP(group.total_amount)})`,
      url: `/perfil?tab=orders&code=${encodeURIComponent(group.order_code)}`,
    });

    await triggerAppNotification({
      title: `Pedido ${group.order_code} · ${updatePayload.confirmation_status}`,
      body: `Estado actualizado a ${updatePayload.status}.`,
      tag: `mc-order-${group.order_code}`,
      url: `/perfil?tab=orders&code=${encodeURIComponent(group.order_code)}`,
    });

    if (onNotificationsUpdated) onNotificationsUpdated();
    setStatusMsg(
      isConfirmed
        ? `Confirmaste el pedido ${group.order_code} (${formatCOP(group.total_amount)}). Pasó a En preparación.`
        : `Rechazaste el pedido ${group.order_code}.`
    );
  };

  const handleConfirmCancelOrder = async (e) => {
    e.preventDefault();
    if (!cancelOrderTarget?.id) return;
    if (getOrderActionMode(cancelOrderTarget.status) !== 'cancel') {
      setErrorMsg('Solo puedes cancelar pedidos que aún no han sido enviados.');
      setCancelOrderTarget(null);
      return;
    }

    setCancellingOrder(true);
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('orders')
      .update({
        status: 'Cancelado por comprador',
        cancel_reason: cancelReason,
        cancelled_at: nowIso,
        last_status_seen_by_buyer: false,
      })
      .eq('id', cancelOrderTarget.id);
    setCancellingOrder(false);

    if (error) {
      setErrorMsg('No se pudo cancelar el pedido: ' + error.message);
      return;
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === cancelOrderTarget.id
          ? { ...o, status: 'Cancelado por comprador', cancel_reason: cancelReason, cancelled_at: nowIso }
          : o
      )
    );

    emitNotifyEvent({
      dedupId: `cancel_${cancelOrderTarget.order_code}_${cancelOrderTarget.id}`,
      category: 'orders',
      groupKey: `order_${cancelOrderTarget.order_code}`,
      orderId: cancelOrderTarget.id,
      orderCode: cancelOrderTarget.order_code,
      status: 'Cancelado por comprador',
      title: `Pedido ${cancelOrderTarget.order_code} cancelado`,
      body: `Motivo: ${cancelReason}`,
      url: `/perfil?tab=orders&code=${encodeURIComponent(cancelOrderTarget.order_code)}`,
    });

    await triggerAppNotification({
      title: `Pedido ${cancelOrderTarget.order_code} cancelado`,
      body: `Motivo: ${cancelReason}`,
      tag: `mc-cancel-${cancelOrderTarget.order_code}`,
      url: `/perfil?tab=orders&code=${encodeURIComponent(cancelOrderTarget.order_code)}`,
    });

    setCancelOrderTarget(null);
    setStatusMsg(`Pedido ${cancelOrderTarget.order_code} cancelado antes del envío.`);
    if (onNotificationsUpdated) onNotificationsUpdated();
  };

  const handleNavigateToOrder = async (orderId, orderCode) => {
    await markSingleNotificationAsRead(orderId, orderCode);
    setFocusedOrderId(orderId ? String(orderId) : null);
    setFocusedOrderCode(orderCode ? String(orderCode) : null);
    setOrderStatusFilter('all');
    setActiveSection('orders');
    navigate(
      `/perfil?tab=orders${orderCode ? `&code=${encodeURIComponent(String(orderCode))}` : ''}${
        orderId ? `&order=${encodeURIComponent(String(orderId))}` : ''
      }`,
      { replace: true }
    );
  };

  const handleCopyOrderSummary = async (grp) => {
    const lines = [
      `${storeSettings?.store_name || 'Market Colombia'} · Comprobante ${grp.order_code}`,
      `Estado: ${grp.status} · Confirmación: ${grp.confirmation_status || 'Estándar'}`,
      `Total: ${formatCOP(grp.total_amount)}`,
      `Dirección: ${grp.delivery_address}`,
      ...grp.items.map(
        (i) =>
          `- ${i.product_name} (${i.selected_variant || 'Único'}) x${i.quantity} = ${formatCOP(
            i.product_price
          )}`
      ),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      setCopiedOrderCode(grp.order_code);
      setTimeout(() => setCopiedOrderCode(null), 2000);
    } catch {
      setStatusMsg('Copia el resumen desde el comprobante imprimible.');
    }
  };

  const handlePrintReceipt = (grp) => {
    if (typeof window === 'undefined') return;
    const win = window.open('', '_blank', 'width=940,height=980');
    if (!win) return;
    const rowsHtml = grp.items
      .map(
        (i) => `
          <tr>
            <td>
              <div class="prod-name">${i.product_name}</div>
              <div class="prod-meta">Variante: ${i.selected_variant || 'Único'} · Vendedor: ${
                i.seller_name || 'Market Colombia'
              }</div>
            </td>
            <td class="num">${i.quantity}</td>
            <td class="num">${formatCOP(i.product_price)}</td>
          </tr>
        `
      )
      .join('');
    win.document.write(`
      <!doctype html>
      <html lang="es">
      <head><meta charset="utf-8" /><title>Comprobante ${grp.order_code}</title></head>
      <body>
        <h2>${storeSettings?.store_name || 'Market Colombia'} · #${grp.order_code}</h2>
        <p>Comprador: ${user.email} · Estado: ${grp.status}</p>
        <p>Dirección: ${grp.delivery_address || 'Sin registrar'}</p>
        <table border="1" cellpadding="8" cellspacing="0" width="100%">
          <thead><tr><th>Producto</th><th>Cant.</th><th>Subtotal</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <h3>Total: ${formatCOP(grp.total_amount)}</h3>
        <script>window.onload = function(){ window.print(); };</script>
      </body></html>
    `);
    win.document.close();
  };

  const handleForgotPassword = async (emailInput) => {
    setErrorMsg('');
    setStatusMsg('');
    const cleanEmail = (emailInput || '').trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Ingresa tu correo electrónico para enviarte el enlace de recuperación.');
      return;
    }
    setAuthLoading(true);
    const redirectUrl = typeof window !== 'undefined' ? `${window.location.origin}/perfil` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo: redirectUrl });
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
    setStatusMsg('Te enviamos un enlace a tu correo para restablecer tu contraseña.');
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setBlockedAccount(null);

    const cleanEmail = authEmail.trim().toLowerCase();
    const cleanName = authName.trim() || cleanEmail.split('@')[0];

    if (authMode === 'forgot') {
      await handleForgotPassword(cleanEmail);
      return;
    }
    if (!cleanEmail || authPassword.length < 8) {
      setErrorMsg('Ingresa tu correo y contraseña (mínimo 8 caracteres).');
      return;
    }

    setAuthLoading(true);
    if (authMode === 'register') {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: authPassword,
        options: { data: { full_name: cleanName, phone: authPhone.trim() || null } },
      });
      setAuthLoading(false);
      if (error) {
        setErrorMsg('No se pudo crear la cuenta: ' + error.message);
        return;
      }
      const nowIso = new Date().toISOString();
      await supabase.from('profiles').upsert(
        [
          {
            ...(data?.user?.id ? { id: data.user.id } : {}),
            email: cleanEmail,
            full_name: cleanName,
            client_access_key: authPassword,
            password_updated_at: nowIso,
            last_login_at: data?.session ? nowIso : null,
            last_seen_at: nowIso,
            created_at: nowIso,
          },
        ],
        { onConflict: 'email' }
      );
      await postBuyerSecurity({
        action: 'log_event',
        user_id: data?.user?.id || null,
        email: cleanEmail,
        event_type: 'signup',
        details: 'Registro de cuenta en perfil',
      });
      setAuthPassword('');
      setStatusMsg(
        data?.session
          ? 'Cuenta creada e iniciaste sesión correctamente.'
          : 'Cuenta registrada. Revisa tu correo para confirmarla.'
      );
      return;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: authPassword,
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
      enteredPassword: authPassword,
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
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPasswordUpdating(false);
    if (error) {
      setErrorMsg('No se pudo actualizar la contraseña: ' + error.message);
      return;
    }
    const nowIso = new Date().toISOString();
    const q = supabase.from('profiles').update({
      client_access_key: newPassword,
      password_updated_at: nowIso,
    });
    if (user?.id) await q.eq('id', user.id);
    else if (buyerEmail) await q.ilike('email', buyerEmail);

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
      setErrorMsg('Selecciona un pedido para continuar.');
      return;
    }
    const selectedOrder = orders.find((o) => String(o.id) === String(returnOrderId));
    if (!selectedOrder) return;
    if (requestKind === 'return' && String(selectedOrder.status) !== 'Entregado') {
      setErrorMsg('La devolución física solo aplica para pedidos Entregados.');
      return;
    }

    setSubmittingReturn(true);
    const nowIso = new Date().toISOString();
    const kindLabel = requestKind === 'return' ? 'Devolución' : 'Reembolso';
    const nextStatus = requestKind === 'return' ? 'Devolución solicitada' : 'Reembolso solicitado';

    const uploadedUrls = [];
    for (const item of evidenceFiles) {
      try {
        const safeName = `${buyerEmail.replace(/[^a-z0-9]/gi, '_')}/${Date.now()}_${item.name.replace(
          /[^a-zA-Z0-9._-]/g,
          '_'
        )}`;
        const { error: upErr } = await supabase.storage
          .from('return-evidences')
          .upload(safeName, item.file, { upsert: true });
        if (!upErr) {
          const { data: pub } = supabase.storage.from('return-evidences').getPublicUrl(safeName);
          if (pub?.publicUrl) {
            uploadedUrls.push(pub.publicUrl);
          }
        }
      } catch {
        // Respaldo silencioso
      }
    }

    let updatePayload = {
      return_status: nextStatus,
      return_reason: `${kindLabel}: ${returnReason}`,
      return_notes: `[${kindLabel}] ${returnNotes.trim()}`.trim() || null,
      return_requested_at: nowIso,
      return_updated_at: nowIso,
      last_status_seen_by_buyer: false,
    };
    if (uploadedUrls.length > 0) updatePayload.return_evidence_urls = uploadedUrls;

    let { error } = await supabase.from('orders').update(updatePayload).eq('id', returnOrderId);
    if (error && String(error.message || '').toLowerCase().includes('return_evidence_urls')) {
      const { return_evidence_urls: _drop, ...fallbackPayload } = updatePayload;
      const retry = await supabase.from('orders').update(fallbackPayload).eq('id', returnOrderId);
      error = retry.error;
    }

    setSubmittingReturn(false);
    if (error) {
      setErrorMsg('No se pudo enviar la solicitud: ' + error.message);
      return;
    }

    emitNotifyEvent({
      dedupId: `return_${requestKind}_${selectedOrder.order_code}_${selectedOrder.id}`,
      category: 'returns',
      groupKey: `order_${selectedOrder.order_code}`,
      orderId: selectedOrder.id,
      orderCode: selectedOrder.order_code,
      title: `${kindLabel} solicitada · ${selectedOrder.order_code}`,
      body: `${selectedOrder.product_name} · ${returnReason}`,
      url: '/perfil?tab=returns',
    });

    evidenceFiles.forEach((ev) => {
      if (ev?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(ev.previewUrl);
    });
    setReturnOrderId('');
    setReturnNotes('');
    setEvidenceFiles([]);
    setStatusMsg(`Solicitud de ${kindLabel.toLowerCase()} enviada.`);
    loadBuyerData();
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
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
        kind: 'manual',
        captured_at: new Date().toISOString(),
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

  const normalizedCartItems = useMemo(
    () =>
      (cartItems || []).map((row, idx) => ({
        key: row.lineKey || row.key || `${row.productId || row.product_id}_${idx}`,
        product_id: row.productId ?? row.product_id,
        product_name: row.title || row.product_name || 'Producto',
        product_image: row.selectedImage || row.snapshot?.image || row.image || row.product_image || '',
        product_price: Number(row.unitPrice ?? row.product_price ?? 0),
        selected_variant: row.variant || row.selected_variant || 'Único',
        quantity: Number(row.quantity || 1),
      })),
    [cartItems]
  );

  const cartQuote = useMemo(
    () =>
      calculateCartShippingCOP(
        normalizedCartItems.map((i) => ({
          price: i.product_price,
          quantity: i.quantity,
        })),
        cartShippingType,
        cartShippingTier
      ),
    [normalizedCartItems, cartShippingType, cartShippingTier]
  );

  const handleConfirmCartCheckout = async (e, checkoutMeta = {}) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    const selectedKeysSet = Array.isArray(checkoutMeta.selectedKeys) && checkoutMeta.selectedKeys.length > 0
      ? new Set(checkoutMeta.selectedKeys.map(String))
      : null;

    const itemsToOrder = selectedKeysSet
      ? normalizedCartItems.filter((i) => selectedKeysSet.has(String(i.key)))
      : normalizedCartItems;

    if (!itemsToOrder.length) {
      setErrorMsg('Selecciona al menos un producto para confirmar el pedido.');
      return;
    }

    const cleanAddress = String(cartAddress || '').trim();
    const cleanContactName = String(
      checkoutMeta.contactName ||
        cartContactName ||
        user?.user_metadata?.full_name ||
        user?.email?.split('@')[0] ||
        ''
    ).trim();
    const cleanContactPhone = String(checkoutMeta.contactPhone || cartPhone || '').trim();

    if (!cleanAddress) {
      setErrorMsg('Completa la dirección de entrega.');
      return;
    }
    if (!cleanContactName || !cleanContactPhone) {
      setErrorMsg('Completa el nombre y el celular de contacto.');
      return;
    }

    const effectiveShipType = checkoutMeta.shippingType || cartShippingType;
    const effectiveShipTier = checkoutMeta.shippingTier || cartShippingTier;
    const itemsSubtotal = itemsToOrder.reduce(
      (acc, r) => acc + (Number(r.product_price) || 0) * Math.max(1, Number(r.quantity) || 1),
      0
    );
    const quoteForSelection = calculateCartShippingCOP(
      itemsToOrder.map((r) => ({ price: r.product_price, quantity: r.quantity })),
      effectiveShipType,
      effectiveShipTier
    );
    const shippingCost =
      checkoutMeta.shippingCost !== undefined
        ? Number(checkoutMeta.shippingCost) || 0
        : Number(quoteForSelection.cost) || 0;
    const total = itemsSubtotal + shippingCost;
    const requiresConfirm = total >= HIGH_VALUE_THRESHOLD_COP;

    const cardMeta = checkoutMeta.cardDetails || cartCardDetails;
    const paymentSnapshot =
      checkoutMeta.paymentDetails && typeof checkoutMeta.paymentDetails === 'object'
        ? checkoutMeta.paymentDetails
        : buildPaymentSnapshot({
            paymentMethod: checkoutMeta.paymentMethod || cartPaymentMethod,
            cardSubtype: cardMeta?.cardKind === 'Crédito' ? 'credit' : 'debit',
            installments: cardMeta?.installments || '1',
            billingPostalCode: cardMeta?.billingPostalCode || '',
            saveCardToProfile: Boolean(cardMeta?.saveToProfile),
            cashNotes: cartNotes,
          });

    const cardPayload =
      paymentSnapshot.kind === 'card' && cardMeta && cardMeta.number
        ? buildCardPayload({
            kind: 'card',
            number: cardMeta.number,
            holder: cardMeta.holder || cleanContactName,
            docType: cardMeta.docType || 'CC',
            docNumber: cardMeta.docNumber,
            expiry: cardMeta.expiry,
            cvv: cardMeta.cvv,
            type: cardMeta.cardKind === 'Débito' ? 'debito' : 'credito',
            installments: cardMeta.installments,
            issuer: cardMeta.issuer,
            saveToProfile: cardMeta.saveToProfile,
          })
        : null;

    if (paymentSnapshot.kind === 'card') {
      const check = validateCard(
        {
          number: cardMeta?.number,
          holder: cardMeta?.holder || cleanContactName,
          expiry: cardMeta?.expiry,
          cvv: cardMeta?.cvv,
          docType: cardMeta?.docType || 'CC',
          docNumber: cardMeta?.docNumber,
          installments: cardMeta?.installments,
          issuer: cardMeta?.issuer,
        },
        { requireCvv: true, docType: cardMeta?.docType || 'CC' }
      );
      if (!check.ok) {
        const detalle = Object.values(check.errors).join(' ');
        setErrorMsg(`Revisa los datos de la tarjeta: ${detalle}`);
        return;
      }
    }

    setSubmittingCartOrder(true);
    const sharedOrderCode = generateOrderCode();

    const payloads = itemsToOrder.map((row, idx) => {
      const lineSub = (Number(row.product_price) || 0) * Math.max(1, Number(row.quantity) || 1);
      return {
        order_code: sharedOrderCode,
        product_id: row.product_id,
        product_name: row.product_name,
        product_image: row.product_image || null,
        product_price: lineSub,
        total_cop: total,
        order_total_cop: total,
        selected_variant: row.selected_variant,
        quantity: row.quantity,
        seller_name: 'Market Colombia Oficial',
        shipping_type: effectiveShipType,
        shipping_tier: quoteForSelection.tier,
        shipping_cost_cop: idx === 0 ? shippingCost : 0,
        buyer_name: cleanContactName,
        contact_name: cleanContactName,
        contact_phone: cleanContactPhone,
        buyer_email: user.email,
        delivery_address: `${cleanAddress} · Tel: ${cleanContactPhone}`,
        delivery_notes: cartNotes.trim() || null,
        payment_method: paymentSnapshot.kind === 'card' ? 'Tarjeta' : 'Contraentrega',
        card_reference: null,
        payment_details: paymentSnapshot,
        status: 'Nuevo',
        requires_buyer_confirmation: requiresConfirm,
        confirmation_status: requiresConfirm ? 'Pendiente' : null,
        last_status_seen_by_buyer: false,
      };
    });

    const { error } = await supabase.from('orders').insert(payloads);
    setSubmittingCartOrder(false);
    if (error) {
      setErrorMsg('No se pudo confirmar el pedido: ' + error.message);
      return;
    }

    let cardSaveError = '';
    if (cardPayload && user?.id) {
      const saved = await saveOrderCard({
        orderCode: sharedOrderCode,
        userId: user.id,
        card: cardPayload,
      });
      if (!saved.ok) {
        cardSaveError = saved.error?.message || 'error desconocido';
      }
    }

    // Guardado automático en la billetera del comprador (tarjeta y pago en casa)
    let walletError = '';
    if (buyerEmail) {
      try {
        const row = buildPaymentMethodRow({
          buyerEmail,
          orderCode: sharedOrderCode,
          kind: paymentSnapshot.kind === 'card' ? 'card' : 'cash',
          cardMeta,
          cleanContactName,
          paymentSnapshot,
          isFirstSaved: paymentMethods.length === 0,
        });
        const { error: walletInsertError } = await supabase
          .from('buyer_payment_methods')
          .insert([row]);
        if (walletInsertError) walletError = walletInsertError.message;
      } catch (walletException) {
        walletError = walletException?.message || 'error desconocido';
      }
    }

    if (selectedKeysSet && typeof onPruneCartItems === 'function') {
      onPruneCartItems(Array.from(selectedKeysSet));
    } else if (typeof onClearCart === 'function') {
      onClearCart();
    }

    if (cardSaveError || walletError) {
      setErrorMsg(
        `Pedido ${sharedOrderCode} creado, pero la forma de pago no quedó guardada del todo: ${
          cardSaveError || walletError
        }.`
      );
      setStatusMsg(`Pedido ${sharedOrderCode} confirmado con incidencia en el pago.`);
    } else {
      setStatusMsg(
        paymentSnapshot.kind === 'card'
          ? `¡Pedido ${sharedOrderCode} confirmado con tarjeta guardada!`
          : `¡Pedido ${sharedOrderCode} confirmado!`
      );
    }
    setActiveSection('orders');
    loadBuyerData();
  };

  const handleSendFeedbackToAdmin = async (e) => {
    e.preventDefault();
    if (!feedbackSubject.trim() || !feedbackBody.trim()) return;
    setSendingFeedback(true);
    const { error } = await supabase.from('store_feedback').insert([
      {
        buyer_email: user.email.toLowerCase(),
        buyer_name: user.user_metadata?.full_name || user.email.split('@')[0],
        subject: feedbackSubject.trim(),
        message: feedbackBody.trim(),
        status: 'Pendiente',
      },
    ]);
    setSendingFeedback(false);
    if (error) {
      setErrorMsg('No se pudo enviar el mensaje: ' + error.message);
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
          p.id === proofId ? { ...p, viewed_at: new Date().toISOString(), status: 'Vista por el comprador' } : p
        )
      );
      if (onNotificationsUpdated) onNotificationsUpdated();
    } catch {
      // Ignorar
    }
  };

  if (blockedAccount) {
    return (
      <BlockedAccountScreen
        accessState={blockedAccount}
        onLogout={async () => {
          await supabase.auth.signOut();
          setBlockedAccount(null);
        }}
      />
    );
  }

  if (!user) {
    return (
      <ProfileAuthGate
        authMode={authMode}
        setAuthMode={(m) => {
          setAuthMode(m);
          setErrorMsg('');
          setStatusMsg('');
        }}
        authName={authName}
        setAuthName={setAuthName}
        authEmail={authEmail}
        setAuthEmail={setAuthEmail}
        authPhone={authPhone}
        setAuthPhone={setAuthPhone}
        authPassword={authPassword}
        setAuthPassword={setAuthPassword}
        authBusy={authLoading}
        authError={errorMsg}
        authInfo={statusMsg}
        onSubmitAuth={handleAuthSubmit}
      />
    );
  }

  const pendingConfirmGroups = consolidatedOrders.filter((g) => g.needsConfirm);

  const hubCards = [
    {
      key: 'pending_confirm',
      label: 'Por confirmar',
      count: pendingConfirmGroups.length,
      icon: ShieldCheck,
      badgeClass: 'bg-red-50 text-[#D94F4F] border-red-200',
    },
    {
      key: 'Nuevo',
      label: 'Nuevo',
      count: consolidatedOrders.filter((g) => g.status === 'Nuevo').length,
      icon: Clock,
      badgeClass: 'bg-slate-100 text-[#123B5D] border-slate-200',
    },
    {
      key: 'En preparación',
      label: 'En preparación',
      count: consolidatedOrders.filter((g) => g.status === 'En preparación').length,
      icon: Package,
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      key: 'Enviado',
      label: 'Enviado',
      count: consolidatedOrders.filter((g) => g.status === 'Enviado').length,
      icon: Truck,
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    },
    {
      key: 'Entregado',
      label: 'Entregado',
      count: consolidatedOrders.filter((g) => g.status === 'Entregado').length,
      icon: PackageCheck,
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    },
    {
      key: 'returns',
      label: 'Solicitudes',
      count: consolidatedOrders.filter((g) => g.has_return).length,
      icon: RotateCcw,
      badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    },
  ];

  const filteredConsolidatedOrders = consolidatedOrders.filter((g) => {
    if (orderStatusFilter === 'all') return true;
    if (orderStatusFilter === 'pending_confirm') return g.needsConfirm;
    if (orderStatusFilter === 'returns') return g.has_return;
    return g.status === orderStatusFilter;
  });

  const notifications = consolidatedOrders.map((grp) => {
    const first = grp.items[0] || {};
    const hasReturnUpdate = grp.items.some((i) => Boolean(i.return_status));
    const returnItem = grp.items.find((i) => Boolean(i.return_status));
    return {
      id: grp.order_code,
      order_id: first.id,
      order_code: grp.order_code,
      title: `Pedido ${grp.order_code} · ${grp.status}`,
      message: hasReturnUpdate
        ? `${returnItem?.return_status}${returnItem?.return_admin_note ? ` · ${returnItem.return_admin_note}` : ''}`
        : grp.needsConfirm
        ? `Requiere tu confirmación (${formatCOP(grp.total_amount)})`
        : `${grp.items.length} ítem(s) · Total ${formatCOP(grp.total_amount)}`,
      is_read: !(grp.unread || grp.needsConfirm),
      created_at: grp.created_at,
    };
  });

  const filteredNotifications = notifications.filter((n) =>
    notificationFilter === 'unread' ? !n.is_read : true
  );
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const favoriteProducts = favorites
    .map((fav) => ({ favId: fav.id, product: products.find((p) => p.id === fav.product_id) }))
    .filter((item) => Boolean(item.product));

  const requestHistoryOrders = orders.filter((o) => Boolean(o.return_status));
  const selectedReturnOrder = orders.find((o) => String(o.id) === String(returnOrderId));

  const sections = [
    { id: 'cart', label: 'Carrito', icon: ShoppingCart, badge: normalizedCartItems.length },
    { id: 'orders', label: 'Mis pedidos', icon: Package, badge: consolidatedOrders.length },
    { id: 'notifications', label: 'Notificaciones', icon: Bell, badge: unreadCount || null },
    { id: 'returns', label: 'Devoluciones y reembolsos', icon: RotateCcw, badge: requestHistoryOrders.length || null },
    { id: 'addresses', label: 'Direcciones guardadas', icon: MapPin, badge: addresses.length },
    { id: 'favorites', label: 'Favoritos y deseos', icon: Heart, badge: favoriteProducts.length },
    { id: 'mailbox_proofs', label: 'Buzón y Actas', icon: MessageSquare, badge: deliveryProofs.length || null },
    { id: 'payments_help', label: 'Pagos, Seguridad y Ayuda', icon: CreditCard },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 bg-gradient-to-b from-slate-50 via-white to-slate-50/80 rounded-[2rem]">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#091F33] via-[#123B5D] to-[#1D5A8A] text-white p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 shadow-xl border border-white/10">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#F2C14E] font-extrabold bg-white/10 px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" /> Centro de comprador
          </span>
          <h1 className="text-2xl sm:text-3xl font-black mt-2 tracking-tight">
            Mi Cuenta en Market Colombia
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 mt-1">
            Cuenta conectada: <strong className="text-white">{user.email}</strong>
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-xs sm:text-sm px-5 py-3 rounded-xl transition shadow-md"
        >
          Seguir comprando <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-5">
        {hubCards.map((card) => {
          const Icon = card.icon;
          const isSelected = activeSection === 'orders' && orderStatusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setOrderStatusFilter(card.key);
                setActiveSection('orders');
              }}
              className={`p-3.5 rounded-2xl border text-left transition ${
                isSelected
                  ? 'bg-[#123B5D] text-white border-[#123B5D] shadow-md'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-[#123B5D]/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`p-2 rounded-xl border ${isSelected ? 'bg-white/15 text-[#F2C14E]' : card.badgeClass}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className={`text-xl font-black ${isSelected ? 'text-[#F2C14E]' : 'text-[#123B5D]'}`}>
                  {card.count}
                </span>
              </div>
              <p className={`text-xs font-extrabold mt-2.5 ${isSelected ? 'text-white' : 'text-slate-700'}`}>
                {card.label}
              </p>
            </button>
          );
        })}
      </div>

      {pendingConfirmGroups.length > 0 && (
        <div className="mt-6 space-y-3">
          {pendingConfirmGroups.map((grp) => {
            const first = grp.items[0] || {};
            const busy = confirmingOrderKey === grp.order_code;
            return (
              <div
                key={`visa_confirm_${grp.order_code}`}
                className="rounded-3xl bg-gradient-to-r from-[#0C2942] via-[#123B5D] to-[#1D4E78] text-white p-5 shadow-lg border border-[#F2C14E]/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <span className="bg-[#F2C14E] text-[#123B5D] text-[11px] font-black px-2.5 py-0.5 rounded-full uppercase">
                    Confirmación requerida &gt;= 500.000 COP · {grp.order_code}
                  </span>
                  <p className="text-sm font-extrabold">{first.product_name}</p>
                  <p className="text-xs text-slate-200">
                    Total: <strong className="text-[#F2C14E]">{formatCOP(grp.total_amount)}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConfirmOrRejectGroup(grp, 'confirm')}
                    className="bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl"
                  >
                    Confirmar pedido
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConfirmOrRejectGroup(grp, 'reject')}
                    className="bg-red-500 hover:bg-red-600 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
                  ? 'bg-[#123B5D] text-white shadow-md'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{sec.label}</span>
              {sec.badge !== undefined && sec.badge !== null && (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${active ? 'bg-[#F2C14E] text-[#123B5D]' : 'bg-slate-100 text-slate-700'}`}>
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
            <ProfileCartTab
              cartItems={normalizedCartItems}
              products={products}
              savedAddresses={addresses}
              shippingType={cartShippingType}
              onChangeShippingType={setCartShippingType}
              shippingTier={cartShippingTier}
              onChangeShippingTier={setCartShippingTier}
              cartSubtotal={cartQuote.subtotal}
              shippingCost={cartQuote.cost}
              cartTotal={cartQuote.total}
              cartError={errorMsg}
              placingCartOrder={submittingCartOrder}
              checkoutAddress={cartAddress}
              setCheckoutAddress={setCartAddress}
              checkoutContactName={cartContactName}
              setCheckoutContactName={setCartContactName}
              checkoutContactPhone={cartPhone}
              setCheckoutContactPhone={setCartPhone}
              checkoutPayment={cartPaymentMethod}
              setCheckoutPayment={setCartPaymentMethod}
              checkoutNotes={cartNotes}
              setCheckoutNotes={setCartNotes}
              cardDetails={cartCardDetails}
              setCardDetails={setCartCardDetails}
              onClearCart={onClearCart}
              onRemoveUnavailableCartItems={() => {
                const keys = normalizedCartItems
                  .filter((row) => {
                    const p = products.find((x) => String(x.id) === String(row.product_id));
                    return p && (Number(p.stock ?? 0) <= 0 || p.is_active === false);
                  })
                  .map((r) => r.key);
                if (typeof onPruneCartItems === 'function') onPruneCartItems(keys);
              }}
              onUpdateCartQty={onUpdateCartItemQty}
              onRemoveCartItem={onRemoveCartItem}
              onCheckoutCart={handleConfirmCartCheckout}
            />
          )}

          {activeSection === 'orders' && (
            <ProfileOrdersTab
              products={products}
              consolidatedOrders={consolidatedOrders}
              filteredConsolidatedOrders={filteredConsolidatedOrders}
              orderStatusFilter={orderStatusFilter}
              setOrderStatusFilter={setOrderStatusFilter}
              timelineSteps={TIMELINE_STEPS}
              focusedOrderId={focusedOrderId}
              focusedOrderCode={focusedOrderCode}
              orderRefs={orderRefs}
              confirmingOrderKey={confirmingOrderKey}
              copiedOrderCode={copiedOrderCode}
              onReloadOrders={loadBuyerData}
              onConfirmOrRejectGroup={handleConfirmOrRejectGroup}
              onCopyOrderSummary={handleCopyOrderSummary}
              onPrintReceipt={handlePrintReceipt}
              onSelectReturnOrder={(id) => {
                setRequestKind('return');
                setReturnOrderId(id);
                setActiveSection('returns');
              }}
              onSelectRefundOrder={(id) => {
                setRequestKind('refund');
                setReturnOrderId(id);
                setActiveSection('returns');
              }}
              onSelectCancelOrder={(ord) => {
                setCancelOrderTarget(ord);
                setCancelReason(CANCEL_REASONS[0]);
              }}
              getOrderActionMode={getOrderActionMode}
            />
          )}

          {activeSection === 'notifications' && (
            <div className="space-y-4">
              <NotificationPermissionBox
                roleLabel="comprador"
                targetUrl="/perfil?tab=notifications"
                testTitle="Market Colombia · Comprador"
                testBody="Las notificaciones tipo app están activas en este equipo."
              />
              <ProfileNotificationsTab
                notifications={notifications}
                filteredNotifications={filteredNotifications}
                unreadNotificationsCount={unreadCount}
                notifFilter={notificationFilter}
                setNotifFilter={setNotificationFilter}
                onMarkAllNotificationsRead={markNotificationsAsRead}
                onOpenNotification={(n) => handleNavigateToOrder(n.order_id, n.order_code)}
              />
            </div>
          )}

          {activeSection === 'returns' && (
            <ProfileReturnsTab
              orders={orders}
              products={products}
              requestKind={requestKind}
              setRequestKind={setRequestKind}
              returnReasons={RETURN_REASONS}
              refundReasons={REFUND_REASONS}
              returnOrderId={returnOrderId}
              setReturnOrderId={setReturnOrderId}
              returnReason={returnReason}
              setReturnReason={setReturnReason}
              returnNotes={returnNotes}
              setReturnNotes={setReturnNotes}
              returnSearch={returnSearch}
              setReturnSearch={setReturnSearch}
              selectableRequestOrders={selectableRequestOrders}
              selectedReturnOrder={selectedReturnOrder}
              requestHistoryOrders={requestHistoryOrders}
              evidenceFiles={evidenceFiles}
              setEvidenceFiles={setEvidenceFiles}
              submittingReturn={submittingReturn}
              onSubmitReturn={handleSubmitReturn}
              onEvidenceError={setErrorMsg}
              parseEvidenceList={parseEvidenceList}
            />
          )}

          {['addresses', 'favorites', 'mailbox_proofs', 'payments_help', 'settings'].includes(
            activeSection
          ) && (
            <ProfileAccountTabs
              activeSection={activeSection}
              user={user}
              storeSettings={storeSettings}
              addresses={addresses}
              addrLabel={addrLabel}
              setAddrLabel={setAddrLabel}
              addrFullName={addrFullName}
              setAddrFullName={setAddrFullName}
              addrPhone={addrPhone}
              setAddrPhone={setAddrPhone}
              addrCityDept={addrCityDept}
              setAddrCityDept={setAddrCityDept}
              addrLine={addrLine}
              setAddrLine={setAddrLine}
              addrNotes={addrNotes}
              setAddrNotes={setAddrNotes}
              addrDefault={addrDefault}
              setAddrDefault={setAddrDefault}
              onAddAddress={handleAddAddress}
              onSetDefaultAddress={handleSetDefaultAddress}
              onDeleteAddress={handleDeleteAddress}
              favoriteProducts={favoriteProducts}
              onRemoveFavorite={handleRemoveFavorite}
              feedbackSubject={feedbackSubject}
              setFeedbackSubject={setFeedbackSubject}
              feedbackBody={feedbackBody}
              setFeedbackBody={setFeedbackBody}
              sendingFeedback={sendingFeedback}
              feedbackMessages={feedbackMessages}
              onSendFeedbackToAdmin={handleSendFeedbackToAdmin}
              deliveryProofs={deliveryProofs}
              onMarkProofViewed={handleMarkProofViewed}
              paymentMethods={paymentMethods}
              payType={payType}
              setPayType={setPayType}
              payAlias={payAlias}
              setPayAlias={setPayAlias}
              payHint={payHint}
              setPayHint={setPayHint}
              payDefault={payDefault}
              setPayDefault={setPayDefault}
              onAddPaymentPref={handleAddPaymentPref}
              onDeletePaymentPref={handleDeletePaymentPref}
              newPassword={newPassword}
              setNewPassword={setNewPassword}
              newPasswordRepeat={newPasswordRepeat}
              setNewPasswordRepeat={setNewPasswordRepeat}
              passwordUpdating={passwordUpdating}
              authLoading={authLoading}
              onUpdatePassword={handleUpdatePassword}
              onForgotPassword={handleForgotPassword}
              notificationPrefs={notificationPrefs}
              onUpdateNotificationPrefs={onUpdateNotificationPrefs}
              soundEnabledLocal={soundEnabledLocal}
              setSoundEnabledLocal={setSoundEnabledLocal}
              onOpenPaymentsHelp={() => setActiveSection('payments_help')}
              onSignOutFromSettings={async () => {
                await supabase.auth.signOut();
                setStatusMsg('Sesión cerrada en este dispositivo.');
              }}
              customSoundsMap={storeSettings?.custom_sounds || null}
            />
          )}
        </>
      )}

      {cancelOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCancelOrder}
            className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#123B5D]">
                Cancelar pedido {cancelOrderTarget.order_code}
              </h3>
              <button type="button" onClick={() => setCancelOrderTarget(null)} className="text-slate-400">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {CANCEL_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelOrderTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Volver
              </button>
              <button
                type="submit"
                disabled={cancellingOrder}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold"
              >
                {cancellingOrder ? 'Cancelando...' : 'Confirmar cancelación'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
