import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  ShieldCheck,
  XCircle,
  Printer,
  Copy,
  Check,
  Clock,
  Truck,
  Search,
  Sparkles,
  Lock,
  ImagePlus,
  Wallet,
  Send,
  Shield,
  Star,
  Compass,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { formatCOP, generateOrderCode } from '../utils/formatCOP';
import {
  syncUserSessionAndCheckBlock,
  startBlockWatcher,
} from '../utils/userAccessGuard';
import {
  SHIPPING_TIERS,
  calculateCartShippingCOP,
  ProfileCartSummary,
} from '../utils/CRCShippingCalculator';
import { triggerAppNotification } from '../utils/appNotifications';
import NotificationPermissionBox from '../components/NotificationPermissionBox';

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

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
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
  const evidenceInputRef = useRef(null);

  const [cartAddress, setCartAddress] = useState('');
  const [cartPhone, setCartPhone] = useState('');
  const [cartNotes, setCartNotes] = useState('');
  const [cartPaymentMethod, setCartPaymentMethod] = useState('Pago en casa');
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
  const [authRepeatPassword, setAuthRepeatPassword] = useState('');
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
    if (requestedOrder) {
      setFocusedOrderId(String(requestedOrder));
    }
    if (requestedCode) {
      setFocusedOrderCode(String(requestedCode));
    }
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
      if (def.phone) {
        setCartPhone((prev) => prev || def.phone);
      }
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

    return () => {
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (buyerEmail) {
      setBlockedAccount(null);
      setAddrFullName(
        user?.user_metadata?.full_name ||
          user?.user_metadata?.name ||
          buyerEmail.split('@')[0] ||
          ''
      );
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
      return {
        ...grp,
        needsConfirm,
      };
    });
  }, [orders]);

  const selectableRequestOrders = useMemo(() => {
    const q = returnSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const statusStr = String(o.status || '');
      if (requestKind === 'return' && statusStr !== 'Entregado') {
        return false;
      }
      if (requestKind === 'refund' && statusStr.toLowerCase().includes('cancelado')) {
        return false;
      }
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
    const unreadOrders = orders.filter((o) => o.last_status_seen_by_buyer === false);
    if (unreadOrders.length > 0) {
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

    setOrders((prev) =>
      prev.map((o) => (ids.includes(o.id) ? { ...o, ...updatePayload } : o))
    );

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
    const mode = getOrderActionMode(cancelOrderTarget.status);
    if (mode !== 'cancel') {
      setErrorMsg(
        'Solo puedes cancelar pedidos que aún no han sido enviados (Nuevo o En preparación).'
      );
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
          ? {
              ...o,
              status: 'Cancelado por comprador',
              cancel_reason: cancelReason,
              cancelled_at: nowIso,
            }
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
      <head>
        <meta charset="utf-8" />
        <title>Comprobante ${grp.order_code} · Market Colombia</title>
        <style>
          @page { size: letter portrait; margin: 10mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 18px; background: #f8fafc; color: #0f172a; }
          .sheet { width: 100%; max-width: 780px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 16px; overflow: hidden; }
          .stripe { height: 8px; background: linear-gradient(90deg, #F2C14E 55%, #123B5D 55% 80%, #D94F4F 80%); }
          .head { background: #123B5D; color: #fff; padding: 22px 26px; display: flex; justify-content: space-between; gap: 16px; }
          .brand { font-size: 22px; font-weight: 800; }
          .sub { font-size: 12px; color: #F2C14E; margin-top: 4px; }
          .folio { text-align: right; }
          .folio-lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.85; }
          .folio-val { font-size: 18px; font-weight: 800; color: #F2C14E; margin-top: 2px; }
          .content { padding: 22px 26px; }
          .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 18px; }
          .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; }
          .lbl { font-size: 10px; text-transform: uppercase; font-weight: 700; color: #64748b; }
          .val { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 6px; }
          th { background: #f1f5f9; color: #123B5D; font-size: 11px; text-transform: uppercase; padding: 10px 12px; text-align: left; border-bottom: 2px solid #cbd5e1; }
          td { padding: 12px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
          .num { text-align: right; font-weight: 700; white-space: nowrap; }
          .prod-name { font-size: 13px; font-weight: 700; }
          .prod-meta { font-size: 11px; color: #475569; margin-top: 2px; }
          .summary { margin-top: 18px; margin-left: auto; max-width: 340px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; }
          .row { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px; }
          .total { display: flex; justify-content: space-between; font-size: 16px; font-weight: 800; color: #123B5D; border-top: 1px solid #cbd5e1; padding-top: 10px; }
          .foot { margin-top: 18px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
          @media print {
            body { background: #fff; padding: 0; width: 100%; }
            .sheet { max-width: 100%; width: 100%; border: none; border-radius: 0; box-shadow: none; }
          }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="stripe"></div>
          <div class="head">
            <div>
              <div class="brand">${storeSettings?.store_name || 'Market Colombia'}</div>
              <div class="sub">${storeSettings?.slogan || 'Comprobante oficial de compra'}</div>
            </div>
            <div class="folio">
              <div class="folio-lbl">Folio de pedido</div>
              <div class="folio-val">#${grp.order_code}</div>
            </div>
          </div>
          <div class="content">
            <div class="grid">
              <div class="box"><div class="lbl">Comprador</div><div class="val">${user.email}</div></div>
              <div class="box"><div class="lbl">Estado y confirmación</div><div class="val">${grp.status} · ${grp.confirmation_status || 'Estándar'}</div></div>
              <div class="box"><div class="lbl">Dirección de entrega</div><div class="val">${grp.delivery_address || 'Sin registrar'}</div></div>
              <div class="box"><div class="lbl">Pago y envío</div><div class="val">${grp.payment_method} · ${grp.shipping_type}</div></div>
            </div>
            <table>
              <thead><tr><th>Producto / Variante</th><th style="text-align:right">Cant.</th><th style="text-align:right">Subtotal</th></tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            <div class="summary">
              <div class="row"><span>Ítems consolidados</span><strong>${grp.items.length}</strong></div>
              <div class="row"><span>Envío</span><strong>${grp.shipping_type}</strong></div>
              <div class="total"><span>Total pedido</span><span>${formatCOP(grp.total_amount)}</span></div>
            </div>
            <div class="foot">
              <span>Emitido: ${grp.created_at ? new Date(grp.created_at).toLocaleString('es-CO') : 'Hoy'}</span>
              <span>Soporte Market Colombia</span>
            </div>
          </div>
        </div>
        <script>
          window.addEventListener('load', function () {
            var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
            fontsReady.then(function () {
              requestAnimationFrame(function () {
                setTimeout(function () {
                  window.focus();
                  window.print();
                }, 180);
              });
            });
          });
        </script>
      </body>
      </html>
    `);
    win.document.close();
  };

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

  const handleEvidenceFilesChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErrorMsg('');

    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length !== files.length) {
      setErrorMsg('Solo se admiten archivos de imagen (JPG, PNG, WEBP) como evidencia.');
    }

    const limited = imageFiles.slice(0, 6);
    const mapped = await Promise.all(
      limited.map(async (file, idx) => ({
        id: `${Date.now()}_${idx}_${file.name}`,
        name: file.name,
        previewUrl: await fileToDataUrl(file),
        file,
      }))
    );

    setEvidenceFiles((prev) => [...prev, ...mapped].slice(0, 6));
    if (evidenceInputRef.current) evidenceInputRef.current.value = '';
  };

  const handleRemoveEvidence = (id) => {
    setEvidenceFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    if (!returnOrderId) {
      setErrorMsg(
        requestKind === 'return'
          ? 'Selecciona un pedido Entregado para solicitar devolución.'
          : 'Selecciona el pedido sobre el cual deseas solicitar reembolso.'
      );
      return;
    }

    const selectedOrder = orders.find((o) => String(o.id) === String(returnOrderId));
    if (!selectedOrder) return;

    if (requestKind === 'return' && String(selectedOrder.status) !== 'Entregado') {
      setErrorMsg(
        'La devolución física solo está habilitada cuando el pedido aparece como Entregado. Si aún no ha sido entregado, elige Reembolso.'
      );
      return;
    }

    setSubmittingReturn(true);
    const nowIso = new Date().toISOString();
    const kindLabel = requestKind === 'return' ? 'Devolución' : 'Reembolso';
    const nextStatus =
      requestKind === 'return' ? 'Devolución solicitada' : 'Reembolso solicitado';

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
          const { data: pub } = supabase.storage
            .from('return-evidences')
            .getPublicUrl(safeName);
          if (pub?.publicUrl) {
            uploadedUrls.push(pub.publicUrl);
            continue;
          }
        }
      } catch {
        // Respaldo abajo
      }
      if (item.previewUrl && item.previewUrl.length < 350000) {
        uploadedUrls.push(item.previewUrl);
      }
    }

    const notesWithFallback = [
      `[${kindLabel}] ${returnNotes.trim()}`.trim(),
      uploadedUrls.length > 0 ? `Pruebas adjuntas: ${uploadedUrls.length} imagen(es)` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    let updatePayload = {
      return_status: nextStatus,
      return_reason: `${kindLabel}: ${returnReason}`,
      return_notes: notesWithFallback || null,
      return_requested_at: nowIso,
      return_updated_at: nowIso,
      last_status_seen_by_buyer: false,
    };

    if (uploadedUrls.length > 0) {
      updatePayload = {
        ...updatePayload,
        return_evidence_urls: uploadedUrls,
      };
    }

    let { error } = await supabase
      .from('orders')
      .update(updatePayload)
      .eq('id', returnOrderId);

    if (error && String(error.message || '').toLowerCase().includes('return_evidence_urls')) {
      const { return_evidence_urls: _drop, ...fallbackPayload } = updatePayload;
      const retry = await supabase
        .from('orders')
        .update(fallbackPayload)
        .eq('id', returnOrderId);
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
      url: `/perfil?tab=returns`,
    });

    if (buyerEmail) {
      await postBuyerSecurity({
        action: 'log_event',
        email: buyerEmail,
        event_type: requestKind === 'return' ? 'return_incident' : 'refund_incident',
        details: `${kindLabel} · Pedido ${selectedOrder.order_code}: ${returnReason} (${uploadedUrls.length} prueba(s))`,
      });
    }

    setReturnOrderId('');
    setReturnNotes('');
    setEvidenceFiles([]);
    setStatusMsg(
      `Solicitud de ${kindLabel.toLowerCase()} enviada con ${uploadedUrls.length} imagen(es) de evidencia. Ya queda visible para administración.`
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

  const cartItemsForShipping = useMemo(
    () =>
      (cartItems || []).map((row) => {
        const prod = products.find((p) => String(p.id) === String(row.productId));
        return {
          price: Number(row.unitPrice) || 0,
          quantity: Number(row.quantity) || 1,
          free_shipping_scope: prod?.free_shipping_scope || row.free_shipping_scope || 'none',
          free_shipping_enabled: Boolean(
            prod?.free_shipping_enabled || row.free_shipping_enabled
          ),
        };
      }),
    [cartItems, products]
  );

  const cartShippingQuote = useMemo(
    () => calculateCartShippingCOP(cartItemsForShipping, cartShippingType, cartShippingTier),
    [cartItemsForShipping, cartShippingType, cartShippingTier]
  );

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

    const subtotalCOP = enrichedRows.reduce(
      (sum, r) => sum + r.unitPrice * (Number(r.quantity) || 1),
      0
    );
    const quote = calculateCartShippingCOP(
      cartItemsForShipping,
      cartShippingType,
      cartShippingTier
    );
    const checkoutTotal = subtotalCOP + quote.cost;
    const requiresConfirm = checkoutTotal >= HIGH_VALUE_THRESHOLD_COP;

    setSubmittingCartOrder(true);
    const sharedOrderCode = generateOrderCode();
    const buyerName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      'Comprador Market Colombia';

    const orderPayloads = enrichedRows.map((row, idx) => {
      const chosenImage =
        row.selectedImage ||
        row.snapshot?.image ||
        row.image ||
        row.product?.images?.[0] ||
        '';
      const lineTotal = row.unitPrice * (Number(row.quantity) || 1);
      return {
        order_code: sharedOrderCode,
        product_id: row.productId,
        product_name: row.title,
        product_image: chosenImage || null,
        product_price: lineTotal,
        selected_variant: [row.variant, row.submodel].filter(Boolean).join(' · ') || null,
        quantity: Number(row.quantity) || 1,
        seller_name: row.sellerName || 'Market Colombia Oficial',
        shipping_type: cartShippingType,
        shipping_tier: quote.tier,
        shipping_cost_cop: idx === 0 ? quote.cost : 0,
        buyer_name: buyerName,
        buyer_email: user.email,
        delivery_address: `${cartAddress.trim()} · Tel: ${cartPhone.trim()}`,
        delivery_notes: cartNotes.trim() || null,
        payment_method: cartPaymentMethod,
        status: 'Nuevo',
        requires_buyer_confirmation: requiresConfirm,
        confirmation_status: requiresConfirm ? 'Pendiente' : null,
        last_status_seen_by_buyer: false,
      };
    });

    const { error } = await supabase.from('orders').insert(orderPayloads);
    setSubmittingCartOrder(false);

    if (error) {
      setErrorMsg('No se pudo confirmar el pedido del carrito: ' + error.message);
      return;
    }

    if (typeof onClearCart === 'function') {
      onClearCart();
    }

    emitNotifyEvent({
      dedupId: `cart_order_${sharedOrderCode}`,
      category: 'orders',
      groupKey: `order_${sharedOrderCode}`,
      orderCode: sharedOrderCode,
      status: 'Nuevo',
      amount: checkoutTotal,
      needsConfirm: requiresConfirm,
      thumbnail: orderPayloads[0]?.product_image || '',
      productName:
        orderPayloads.length > 1
          ? `${orderPayloads[0].product_name} (+${orderPayloads.length - 1} producto(s))`
          : orderPayloads[0].product_name,
      title: requiresConfirm
        ? `Pedido ${sharedOrderCode} · Confirmación requerida`
        : `Pedido ${sharedOrderCode} confirmado`,
      body: `${orderPayloads.length} fila(s) · Total ${formatCOP(checkoutTotal)}`,
      url: `/perfil?tab=orders&code=${encodeURIComponent(sharedOrderCode)}`,
    });

    await triggerAppNotification({
      title: `Pedido ${sharedOrderCode} confirmado`,
      body: `${orderPayloads.length} fila(s) · Total ${formatCOP(checkoutTotal)}`,
      tag: `mc-new-${sharedOrderCode}`,
      url: `/perfil?tab=orders&code=${encodeURIComponent(sharedOrderCode)}`,
    });
    setStatusMsg(
      `¡Pedido ${sharedOrderCode} confirmado con ${orderPayloads.length} fila(s) (${formatCOP(checkoutTotal)})! Ya puedes verlo en Mis pedidos.`
    );
    setOrderStatusFilter('all');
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

    emitNotifyEvent({
      dedupId: `feedback_${Date.now()}`,
      category: 'mailbox',
      groupKey: 'mailbox_admin',
      title: `Buzón enviado · ${feedbackSubject.trim()}`,
      body: 'Tu mensaje quedó registrado para Administración.',
      url: '/perfil?tab=mailbox_proofs',
    });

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
              Centro de comprador · Market Colombia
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
    const matchedProduct = products.find((p) => String(p.id) === String(first.product_id));
    const thumbnail =
      first.product_image ||
      matchedProduct?.images?.[0] ||
      'https://placehold.co/120x120/e2e8f0/123B5D?text=MC';
    const titleSummary =
      grp.items.length > 1
        ? `${first.product_name} (+${grp.items.length - 1} producto(s) más)`
        : first.product_name;

    return {
      key: grp.order_code,
      orderId: first.id,
      order_code: grp.order_code,
      group: grp,
      product_name: titleSummary,
      product_price: grp.total_amount,
      item_count: grp.items.length,
      selected_variant: first.selected_variant,
      thumbnail,
      needsConfirm: grp.needsConfirm,
      confirmation_status: grp.confirmation_status,
      status: grp.status,
      unread: grp.unread || grp.needsConfirm,
      date: grp.created_at,
      message: hasReturnUpdate
        ? `Pedido ${grp.order_code} — ${returnItem?.return_status}${
            returnItem?.return_admin_note
              ? ` · Respuesta: "${returnItem.return_admin_note}"`
              : ''
          }`
        : grp.needsConfirm
        ? `Pedido ${grp.order_code} (${formatCOP(grp.total_amount)}) — Requiere tu confirmación`
        : `Pedido ${grp.order_code} — Estado actual: ${grp.status}`,
    };
  });

  const filteredNotifications = notifications.filter((n) => {
    if (notificationFilter === 'unread') return n.unread;
    if (notificationFilter === 'confirm') return n.needsConfirm;
    return true;
  });

  const unreadCount = notifications.filter((n) => n.unread).length;
  const favoriteProducts = favorites
    .map((fav) => ({
      favId: fav.id,
      product: products.find((p) => p.id === fav.product_id),
    }))
    .filter((item) => Boolean(item.product));

  const outOfStockLineKeys = (cartItems || [])
    .filter((row) => {
      const prod = products.find((p) => String(p.id) === String(row.productId));
      if (!prod) return false;
      const stockLimit = Number(prod.stock_quantity) || 0;
      return !prod.is_available || stockLimit <= 0 || Number(row.quantity) > stockLimit;
    })
    .map((r) => r.lineKey);

  const selectedReturnOrder = orders.find((o) => String(o.id) === String(returnOrderId));
  const requestHistoryOrders = orders.filter((o) => Boolean(o.return_status));

  const sections = [
    { id: 'cart', label: 'Carrito', icon: ShoppingCart, badge: cartItems.length },
    { id: 'orders', label: 'Mis pedidos', icon: Package, badge: consolidatedOrders.length },
    {
      id: 'notifications',
      label: 'Notificaciones',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : null,
    },
    {
      id: 'returns',
      label: 'Devoluciones y reembolsos',
      icon: RotateCcw,
      badge: requestHistoryOrders.length || null,
    },
    { id: 'addresses', label: 'Direcciones guardadas', icon: MapPin, badge: addresses.length },
    { id: 'favorites', label: 'Favoritos y deseos', icon: Heart, badge: favoriteProducts.length },
    {
      id: 'mailbox_proofs',
      label: 'Buzón y Actas',
      icon: MessageSquare,
      badge: deliveryProofs.length || null,
    },
    { id: 'payments_help', label: 'Pagos, Seguridad y Ayuda', icon: CreditCard },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  const openOrderFilter = (filterKey) => {
    setOrderStatusFilter(filterKey);
    setActiveSection('orders');
    setStatusMsg('');
    setErrorMsg('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 bg-gradient-to-b from-slate-50 via-white to-slate-50/80 rounded-[2rem]">
      <style>{`
        @keyframes mcFadeSlide {
          from { opacity: 0; transform: translateY(10px) scale(0.99); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes mcPulseGlow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(242, 193, 78, 0.28); }
          50% { box-shadow: 0 0 0 8px rgba(242, 193, 78, 0); }
        }
        .mc-tab-enter {
          animation: mcFadeSlide 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .mc-glow-badge {
          animation: mcPulseGlow 2.6s ease-in-out infinite;
        }
      `}</style>

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#091F33] via-[#123B5D] to-[#1D5A8A] text-white p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 shadow-xl border border-white/10">
        <div className="pointer-events-none absolute -right-14 -top-14 w-52 h-52 rounded-full bg-[#F2C14E]/15 blur-2xl" />
        <div className="relative z-10">
          <span className="mc-glow-badge inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#F2C14E] font-extrabold bg-white/10 px-3 py-1 rounded-full">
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
          className="relative z-10 inline-flex items-center gap-2 bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-xs sm:text-sm px-5 py-3 rounded-xl transition-all duration-200 hover:-translate-y-0.5 shadow-md"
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
              onClick={() => openOrderFilter(card.key)}
              className={`p-3.5 rounded-2xl border text-left transition-all duration-200 hover:-translate-y-0.5 ${
                isSelected
                  ? 'bg-[#123B5D] text-white border-[#123B5D] shadow-md'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-[#123B5D]/40 hover:shadow-md'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`p-2 rounded-xl border ${
                    isSelected ? 'bg-white/15 text-[#F2C14E] border-white/20' : card.badgeClass
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span
                  className={`text-xl font-black ${
                    isSelected ? 'text-[#F2C14E]' : 'text-[#123B5D]'
                  }`}
                >
                  {card.count}
                </span>
              </div>
              <p
                className={`text-xs font-extrabold mt-2.5 ${
                  isSelected ? 'text-white' : 'text-slate-700'
                }`}
              >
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
            const matchedProduct = products.find((p) => String(p.id) === String(first.product_id));
            const thumb =
              first.product_image ||
              matchedProduct?.images?.[0] ||
              'https://placehold.co/120x120/123B5D/F2C14E?text=VISA';
            const busy = confirmingOrderKey === grp.order_code;

            return (
              <div
                key={`visa_confirm_${grp.order_code}`}
                className="rounded-3xl bg-gradient-to-r from-[#0C2942] via-[#123B5D] to-[#1D4E78] text-white p-5 sm:p-6 shadow-lg border border-[#F2C14E]/60 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="flex items-start sm:items-center gap-4">
                  <img
                    src={thumb}
                    alt={first.product_name || grp.order_code}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover bg-white border-2 border-[#F2C14E] shrink-0"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-[#F2C14E] text-[#123B5D] text-[11px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                        VISA · Confirmación requerida &gt;= 500.000 COP
                      </span>
                      <span className="text-xs font-bold text-slate-200">
                        Pedido {grp.order_code}
                      </span>
                    </div>
                    <p className="text-sm sm:text-base font-extrabold text-white break-words">
                      {grp.items.length > 1
                        ? `${first.product_name} (+${grp.items.length - 1} producto(s))`
                        : first.product_name}
                    </p>
                    <p className="text-xs text-slate-200">
                      Monto total:{' '}
                      <strong className="text-[#F2C14E]">{formatCOP(grp.total_amount)}</strong>
                      {` · ${grp.items.length} ítem(s) en este pedido`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConfirmOrRejectGroup(grp, 'confirm')}
                    className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shadow disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {busy ? 'Guardando...' : 'Confirmar pedido'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConfirmOrRejectGroup(grp, 'reject')}
                    className="inline-flex items-center gap-1.5 bg-red-500/90 hover:bg-red-600 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shadow disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    Rechazar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateToOrder(first.id, grp.order_code)}
                    className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl"
                  >
                    Ver pedido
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
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 ${
                active
                  ? 'bg-[#123B5D] text-white shadow-md -translate-y-0.5'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 hover:-translate-y-0.5'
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
        <div className="mc-tab-enter mb-6 bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-2xl text-sm font-semibold flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="mc-tab-enter mb-6 bg-red-50 border border-red-300 text-[#D94F4F] px-4 py-3 rounded-2xl text-sm font-semibold shadow-xs">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Cargando información de tu perfil...
        </div>
      ) : (
        <div key={activeSection} className="mc-tab-enter">
          {activeSection === 'cart' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
              <div className="lg:col-span-8 bg-gradient-to-br from-white via-slate-50/70 to-sky-50/40 rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center shadow">
                      <ShoppingCart className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-[#123B5D]">
                        Carrito multi-producto ({cartItems.length} fila(s))
                      </h2>
                      <p className="text-xs text-slate-500">
                        Cada variante o subvariante mantiene su fila independiente con validación de stock.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {outOfStockLineKeys.length > 0 && typeof onPruneCartItems === 'function' && (
                      <button
                        type="button"
                        onClick={() => onPruneCartItems(outOfStockLineKeys)}
                        className="text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-xl transition"
                      >
                        Limpiar agotadas ({outOfStockLineKeys.length})
                      </button>
                    )}
                    {cartItems.length > 0 && typeof onClearCart === 'function' && (
                      <button
                        type="button"
                        onClick={onClearCart}
                        className="text-xs font-bold text-[#D94F4F] bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl transition"
                      >
                        Vaciar carrito
                      </button>
                    )}
                  </div>
                </div>

                {cartItems.length === 0 ? (
                  <div className="relative overflow-hidden rounded-3xl border border-dashed border-[#123B5D]/25 bg-gradient-to-br from-[#0C2942] via-[#123B5D] to-[#1A4E7A] text-white p-9 sm:p-11 text-center space-y-5 shadow-lg">
                    <div className="pointer-events-none absolute -left-12 -bottom-12 w-44 h-44 rounded-full bg-[#F2C14E]/15 blur-2xl" />
                    <div className="relative z-10 w-16 h-16 rounded-2xl bg-white/10 border border-[#F2C14E]/40 text-[#F2C14E] flex items-center justify-center mx-auto shadow-md">
                      <ShoppingCart className="w-8 h-8" />
                    </div>
                    <div className="relative z-10 space-y-2 max-w-md mx-auto">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider bg-[#F2C14E] text-[#123B5D] px-3 py-0.5 rounded-full">
                        Listo para tu próximo pedido
                      </span>
                      <h3 className="text-2xl font-black tracking-tight">
                        Tu carrito está vacío
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-200">
                        Agrega productos o variantes desde el catálogo. Al confirmar, se consolidan en un solo pedido con seguimiento en tiempo real.
                      </p>
                    </div>
                    <div className="relative z-10 pt-1 flex flex-wrap items-center justify-center gap-3">
                      <Link
                        to="/"
                        className="inline-flex items-center gap-2 bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] text-sm font-black px-6 py-3 rounded-2xl shadow-md transition-all duration-200 hover:-translate-y-0.5"
                      >
                        Explorar catálogo <ArrowRight className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setActiveSection('favorites')}
                        className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold px-4 py-3 rounded-2xl border border-white/20 transition"
                      >
                        <Heart className="w-4 h-4 text-[#F2C14E]" /> Ver favoritos ({favoriteProducts.length})
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5">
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
                          className={`group p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                            isRowOutOfStock
                              ? 'border-red-300 bg-red-50/50'
                              : 'border-slate-200 bg-white hover:border-[#123B5D]/35'
                          }`}
                        >
                          <div className="flex items-start gap-3.5">
                            <img
                              src={
                                row.selectedImage ||
                                row.snapshot?.image ||
                                row.image ||
                                prod?.images?.[0] ||
                                'https://placehold.co/100x100/e2e8f0/123B5D?text=MC'
                              }
                              alt={row.title}
                              className="w-16 h-16 rounded-xl object-cover bg-white border border-slate-200 shrink-0 transition-transform duration-300 group-hover:scale-105"
                            />
                            <div className="space-y-1">
                              <p className="font-extrabold text-sm text-slate-900 break-words">
                                {row.title}
                              </p>
                              <p className="text-xs text-slate-600">
                                Variante: <strong>{row.variant || 'Estándar'}</strong>
                                {row.submodel ? ` · Submodelo/Talla: ${row.submodel}` : ''}
                              </p>
                              <p className="text-xs text-slate-500">
                                {cartShippingType} · Unitario: {formatCOP(row.unitPrice)}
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
                            <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCartItemQty &&
                                  onUpdateCartItemQty(row.lineKey, (Number(row.quantity) || 1) - 1)
                                }
                                className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-extrabold text-slate-800 hover:bg-slate-100"
                              >
                                -
                              </button>
                              <span className="w-7 text-center text-sm font-extrabold">
                                {row.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCartItemQty &&
                                  onUpdateCartItemQty(row.lineKey, (Number(row.quantity) || 1) + 1)
                                }
                                className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-extrabold text-slate-800 hover:bg-slate-100"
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
                                className="p-2 rounded-xl bg-red-50 text-[#D94F4F] hover:bg-red-100 transition"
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
                className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-6 shadow-md space-y-4 h-fit lg:sticky lg:top-6"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black text-[#123B5D]">Resumen y confirmación</h3>
                  <span className="text-[11px] font-extrabold bg-[#123B5D]/10 text-[#123B5D] px-2.5 py-0.5 rounded-full">
                    {cartItems.length} fila(s)
                  </span>
                </div>

                <ProfileCartSummary
                  items={cartItemsForShipping}
                  shippingType={cartShippingType}
                  shippingTier={cartShippingTier}
                />

                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Modalidad de envío
                    </label>
                    <select
                      value={cartShippingType}
                      onChange={(e) => setCartShippingType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-white"
                    >
                      <option value="Envío Col">Envío Col (Toda Colombia)</option>
                      <option value="Envío Internacional">Envío Internacional</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Calidad de entrega
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SHIPPING_TIERS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setCartShippingTier(t.label)}
                          className={`py-2 rounded-xl text-[11px] font-extrabold border transition ${
                            cartShippingTier === t.label
                              ? 'bg-[#123B5D] text-white border-[#123B5D]'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {cartShippingQuote.total >= HIGH_VALUE_THRESHOLD_COP && (
                  <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-semibold">
                    Pedido de alto valor (&gt;= 500.000 COP): sujeto a confirmación y acta de entrega.
                  </p>
                )}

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
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none"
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
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Forma de pago
                  </label>
                  <select
                    value={cartPaymentMethod}
                    onChange={(e) => setCartPaymentMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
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
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingCartOrder || cartItems.length === 0}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50"
                >
                  {submittingCartOrder ? 'Confirmando...' : 'Confirmar pedido del carrito'}
                </button>
              </form>
            </div>
          )}

          {activeSection === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Mis pedidos ({filteredConsolidatedOrders.length})
                  </h2>
                  {orderStatusFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setOrderStatusFilter('all')}
                      className="text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-800 px-2.5 py-1 rounded-full"
                    >
                      Mostrar todos ({consolidatedOrders.length})
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={loadBuyerData}
                  className="text-xs font-bold bg-white border border-slate-300 px-3 py-1.5 rounded-xl hover:bg-slate-50"
                >
                  Actualizar pedidos
                </button>
              </div>

              {filteredConsolidatedOrders.length === 0 ? (
                <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
                  <p className="text-slate-600 font-semibold">
                    {orderStatusFilter === 'all'
                      ? 'Aún no has realizado pedidos con este correo.'
                      : 'No hay pedidos en este estado.'}
                  </p>
                  {orderStatusFilter === 'all' ? (
                    <Link
                      to="/"
                      className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
                    >
                      Explorar catálogo
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOrderStatusFilter('all')}
                      className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
                    >
                      Ver todos mis pedidos
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredConsolidatedOrders.map((grp) => {
                    const currentStepIdx = TIMELINE_STEPS.indexOf(grp.status);
                    const isFocused =
                      String(focusedOrderCode) === String(grp.order_code) ||
                      grp.items.some((i) => String(i.id) === String(focusedOrderId));
                    const busy = confirmingOrderKey === grp.order_code;

                    return (
                      <div
                        key={grp.order_code}
                        ref={(el) => {
                          orderRefs.current[`code_${grp.order_code}`] = el;
                          grp.items.forEach((it) => {
                            orderRefs.current[`id_${it.id}`] = el;
                          });
                        }}
                        className={`bg-white rounded-3xl border p-5 sm:p-6 shadow-sm space-y-4 transition ${
                          isFocused
                            ? 'border-[#123B5D] ring-2 ring-[#F2C14E]'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="bg-[#123B5D] text-[#F2C14E] text-xs font-black px-3 py-1 rounded-full">
                              Pedido {grp.order_code}
                            </span>
                            <span className="text-xs font-bold text-slate-600">
                              {grp.items.length} ítem(s) · {grp.total_qty} und.
                            </span>
                            <span className="text-xs text-slate-500">
                              {grp.created_at
                                ? new Date(grp.created_at).toLocaleString('es-CO')
                                : ''}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {grp.confirmation_status && (
                              <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
                                Confirmación: {grp.confirmation_status}
                              </span>
                            )}
                            <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Estado: {grp.status}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          {grp.items.map((ord) => {
                            const matchedProduct = products.find(
                              (p) => String(p.id) === String(ord.product_id)
                            );
                            const thumb =
                              ord.product_image ||
                              matchedProduct?.images?.[0] ||
                              'https://placehold.co/120x120/e2e8f0/123B5D?text=MC';
                            const actionMode = getOrderActionMode(ord.status);

                            return (
                              <div
                                key={ord.id}
                                className="bg-slate-50 p-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  <img
                                    src={thumb}
                                    alt={ord.product_name}
                                    className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0 bg-white"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-bold text-sm text-slate-900 break-words">
                                      {ord.product_name}
                                    </p>
                                    <p className="text-xs text-slate-600 mt-0.5">
                                      Variante: {ord.selected_variant || 'Único'} · Cant:{' '}
                                      {ord.quantity}
                                    </p>
                                    <p className="text-xs font-extrabold text-[#123B5D] mt-0.5">
                                      {formatCOP(ord.product_price)}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-2 shrink-0">
                                  {matchedProduct && (
                                    <Link
                                      to={`/producto/${matchedProduct.slug}`}
                                      className="text-xs font-bold bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 px-3 py-1.5 rounded-xl"
                                    >
                                      Ver producto
                                    </Link>
                                  )}
                                  {actionMode === 'return' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRequestKind('return');
                                        setReturnOrderId(ord.id);
                                        setActiveSection('returns');
                                      }}
                                      className="inline-flex items-center gap-1 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-3 py-1.5 rounded-xl"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" /> Devolver
                                    </button>
                                  )}
                                  {!String(ord.status || '').toLowerCase().includes('cancelado') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRequestKind('refund');
                                        setReturnOrderId(ord.id);
                                        setActiveSection('returns');
                                      }}
                                      className="inline-flex items-center gap-1 text-xs font-bold bg-sky-50 hover:bg-sky-100 text-[#123B5D] border border-sky-200 px-3 py-1.5 rounded-xl"
                                    >
                                      <Wallet className="w-3.5 h-3.5" /> Reembolso
                                    </button>
                                  )}
                                  {actionMode === 'cancel' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCancelOrderTarget(ord);
                                        setCancelReason(CANCEL_REASONS[0]);
                                      }}
                                      className="inline-flex items-center gap-1 text-xs font-bold bg-red-50 hover:bg-red-100 text-[#D94F4F] border border-red-200 px-3 py-1.5 rounded-xl"
                                    >
                                      <XCircle className="w-3.5 h-3.5" /> Cancelar
                                    </button>
                                  )}
                                  {actionMode === 'locked' && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-slate-200/70 text-slate-600 px-2.5 py-1.5 rounded-xl">
                                      <Lock className="w-3 h-3" /> En despacho
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
                          <div className="bg-slate-50 p-3 rounded-2xl">
                            <span className="text-[11px] font-bold uppercase text-slate-400 block">
                              Total consolidado y pago
                            </span>
                            <p className="font-black text-base text-[#123B5D]">
                              {formatCOP(grp.total_amount)}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {grp.payment_method} · {grp.shipping_type}
                            </p>
                          </div>

                          <div className="bg-slate-50 p-3 rounded-2xl">
                            <span className="text-[11px] font-bold uppercase text-slate-400 block">
                              Dirección de entrega
                            </span>
                            <p className="font-semibold text-slate-800">{grp.delivery_address}</p>
                          </div>
                        </div>

                        {grp.needsConfirm && (
                          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs text-amber-950">
                              <p className="font-extrabold">
                                Este pedido requiere tu confirmación antes de continuar.
                              </p>
                              <p className="mt-0.5">
                                Monto total: <strong>{formatCOP(grp.total_amount)}</strong>
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleConfirmOrRejectGroup(grp, 'confirm')}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-4 py-2 rounded-xl disabled:opacity-50"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleConfirmOrRejectGroup(grp, 'reject')}
                                className="bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold px-4 py-2 rounded-xl disabled:opacity-50"
                              >
                                Rechazar
                              </button>
                            </div>
                          </div>
                        )}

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

                        {grp.items.some((o) => o.return_status) && (
                          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs space-y-1">
                            {grp.items
                              .filter((o) => o.return_status)
                              .map((o) => (
                                <div key={`ret_${o.id}`}>
                                  <p className="font-extrabold text-amber-900">
                                    Solicitud ({o.product_name}): {o.return_status}
                                  </p>
                                  {o.return_reason && (
                                    <p className="text-slate-700">
                                      <strong>Motivo:</strong> {o.return_reason}
                                    </p>
                                  )}
                                  {o.return_admin_note && (
                                    <p className="text-slate-800">
                                      <strong>Respuesta de Market Colombia:</strong>{' '}
                                      {o.return_admin_note}
                                    </p>
                                  )}
                                </div>
                              ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopyOrderSummary(grp)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 rounded-xl"
                          >
                            {copiedOrderCode === grp.order_code ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-700" /> Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copiar resumen
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintReceipt(grp)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#123B5D] hover:bg-[#0C2942] text-white px-3.5 py-2 rounded-xl"
                          >
                            <Printer className="w-3.5 h-3.5" /> Imprimir comprobante
                          </button>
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
              <NotificationPermissionBox
                roleLabel="comprador"
                targetUrl="/perfil?tab=notifications"
                testTitle="Market Colombia · Comprador"
                testBody="Las notificaciones tipo app están activas en este equipo."
              />

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Notificaciones ({filteredNotifications.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    No se marcan como leídas al entrar: usa Confirmar, Ir al pedido o Marcar leída.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'all', label: `Todas (${notifications.length})` },
                    { id: 'unread', label: `Sin leer (${unreadCount})` },
                    { id: 'confirm', label: `Por confirmar (${pendingConfirmGroups.length})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setNotificationFilter(f.id)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${
                        notificationFilter === f.id
                          ? 'bg-[#123B5D] text-white border-[#123B5D]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markNotificationsAsRead}
                      className="text-xs font-bold bg-[#F2C14E] text-[#123B5D] px-3.5 py-1.5 rounded-xl"
                    >
                      Marcar todas ({unreadCount})
                    </button>
                  )}
                </div>
              </div>

              {filteredNotifications.length === 0 ? (
                <p className="text-sm text-slate-500 py-6">
                  No hay notificaciones en este filtro.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredNotifications.map((n) => {
                    const busy = confirmingOrderKey === n.order_code;
                    return (
                      <div
                        key={n.key}
                        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          n.needsConfirm
                            ? 'bg-amber-50/70 border-amber-300'
                            : n.unread
                            ? 'bg-sky-50/60 border-[#123B5D]/40'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleNavigateToOrder(n.orderId, n.order_code)}
                          className="flex items-start gap-3.5 text-left flex-1 min-w-0"
                        >
                          <img
                            src={n.thumbnail}
                            alt={n.product_name}
                            className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0 bg-white"
                          />
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Bell className="w-4 h-4 text-[#123B5D] shrink-0" />
                              <span className="text-xs font-black text-[#123B5D]">
                                Pedido {n.order_code}
                              </span>
                              {n.unread && (
                                <span className="text-[10px] font-black uppercase bg-[#D94F4F] text-white px-2 py-0.5 rounded-full">
                                  Sin leer
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-extrabold text-slate-900 break-words">
                              {n.product_name}
                            </p>
                            <p className="text-xs text-slate-700 break-words">{n.message}</p>
                            <p className="text-[11px] text-slate-500">
                              {n.item_count} ítem(s) · Total: {formatCOP(n.product_price)}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {n.date ? new Date(n.date).toLocaleString('es-CO') : ''}
                            </p>
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {n.needsConfirm && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleConfirmOrRejectGroup(n.group, 'confirm')}
                                className="text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl disabled:opacity-50"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleConfirmOrRejectGroup(n.group, 'reject')}
                                className="text-xs font-extrabold bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 rounded-xl disabled:opacity-50"
                              >
                                Rechazar
                              </button>
                            </>
                          )}
                          {n.unread && !n.needsConfirm && (
                            <button
                              type="button"
                              onClick={() => markSingleNotificationAsRead(n.orderId, n.order_code)}
                              className="inline-flex items-center gap-1 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 rounded-xl"
                            >
                              <Check className="w-3.5 h-3.5" /> Marcar leída
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleNavigateToOrder(n.orderId, n.order_code)}
                            className="text-xs font-bold bg-[#123B5D] hover:bg-[#0C2942] text-white px-3.5 py-2 rounded-xl"
                          >
                            Ir al pedido
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeSection === 'returns' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleSubmitReturn}
                className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#123B5D]">
                      Solicitar devolución o reembolso
                    </h2>
                    <p className="text-xs text-slate-500">
                      Sin límite de solicitudes por cuenta. Adjunta imágenes como evidencia para administración.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setRequestKind('return')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      requestKind === 'return'
                        ? 'bg-[#123B5D] text-white shadow'
                        : 'text-slate-700 hover:bg-white/60'
                    }`}
                  >
                    <RotateCcw className="w-4 h-4" /> Devolución (solo Entregado)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestKind('refund')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      requestKind === 'refund'
                        ? 'bg-[#123B5D] text-white shadow'
                        : 'text-slate-700 hover:bg-white/60'
                    }`}
                  >
                    <Wallet className="w-4 h-4" /> Reembolso (cualquier estado)
                  </button>
                </div>

                <div className="text-xs bg-slate-50 border border-slate-200 rounded-2xl p-3 text-slate-700">
                  {requestKind === 'return' ? (
                    <span>
                      <strong>Regla de devolución:</strong> solo puedes solicitar devolución física cuando el pedido ya aparece como <strong>Entregado</strong>.
                    </span>
                  ) : (
                    <span>
                      <strong>Regla de reembolso:</strong> puedes solicitar reembolso incluso si el pedido aún no ha sido entregado.
                    </span>
                  )}
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={returnSearch}
                    onChange={(e) => setReturnSearch(e.target.value)}
                    placeholder="Buscar pedido por código MC-... o producto"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>

                <div className="max-h-64 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100">
                  {selectableRequestOrders.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">
                      {requestKind === 'return'
                        ? 'No tienes pedidos Entregados disponibles para devolución.'
                        : 'No hay pedidos disponibles para reembolso.'}
                    </p>
                  ) : (
                    selectableRequestOrders.map((o) => {
                      const prod = products.find((p) => String(p.id) === String(o.product_id));
                      const thumb =
                        o.product_image ||
                        prod?.images?.[0] ||
                        'https://placehold.co/96x96/e2e8f0/123B5D?text=MC';
                      const isSelected = String(o.id) === String(returnOrderId);

                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => setReturnOrderId(o.id)}
                          className={`w-full p-3 flex items-center justify-between gap-3 text-left transition ${
                            isSelected
                              ? 'bg-[#123B5D]/10 ring-1 ring-inset ring-[#123B5D]'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={thumb}
                              alt={o.product_name}
                              className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-black text-[#123B5D]">
                                  {o.order_code}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    o.status === 'Entregado'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {o.status}
                                </span>
                              </div>
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {o.product_name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {o.selected_variant || 'Único'} · {formatCOP(o.product_price)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-extrabold px-2.5 py-1 rounded-lg shrink-0 ${
                              isSelected ? 'bg-[#123B5D] text-[#F2C14E]' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isSelected ? 'Elegido' : 'Elegir'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {selectedReturnOrder && (
                  <p className="text-xs text-[#123B5D] font-bold bg-slate-50 px-3 py-2 rounded-xl">
                    Seleccionado: {selectedReturnOrder.order_code} · {selectedReturnOrder.product_name} ({selectedReturnOrder.status})
                  </p>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Motivo principal *
                  </label>
                  <select
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {(requestKind === 'return' ? RETURN_REASONS : REFUND_REASONS).map((r) => (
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
                    placeholder="Describe el estado del producto o el motivo del reembolso..."
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="rounded-2xl border border-dashed border-[#123B5D]/40 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-[#123B5D]">
                        Enviar pruebas o evidencia (imágenes)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Adjunta fotos del producto, empaque o comprobante (hasta 6 imágenes) para que lleguen a Administración.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => evidenceInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] px-3.5 py-2 rounded-xl"
                    >
                      <ImagePlus className="w-4 h-4" /> Adjuntar imágenes
                    </button>
                  </div>
                  <input
                    ref={evidenceInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleEvidenceFilesChange}
                    className="hidden"
                  />

                  {evidenceFiles.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {evidenceFiles.map((ev) => (
                        <div
                          key={ev.id}
                          className="relative rounded-xl overflow-hidden border border-slate-200 bg-white aspect-square"
                        >
                          <img
                            src={ev.previewUrl}
                            alt={ev.name}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveEvidence(ev.id)}
                            className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-0.5"
                            title="Quitar imagen"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submittingReturn}
                  className="w-full py-3 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm disabled:opacity-50"
                >
                  {submittingReturn
                    ? 'Enviando solicitud...'
                    : requestKind === 'return'
                    ? 'Enviar solicitud de devolución y pruebas'
                    : 'Enviar solicitud de reembolso y pruebas'}
                </button>
              </form>

              <div className="lg:col-span-5 space-y-3">
                <h2 className="text-lg font-extrabold text-slate-900">
                  Historial de devoluciones y reembolsos ({requestHistoryOrders.length})
                </h2>
                {requestHistoryOrders.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No has enviado solicitudes de devolución o reembolso todavía.
                  </div>
                ) : (
                  requestHistoryOrders.map((o) => {
                    const prod = products.find((p) => String(p.id) === String(o.product_id));
                    const thumb =
                      o.product_image ||
                      prod?.images?.[0] ||
                      'https://placehold.co/96x96/e2e8f0/123B5D?text=MC';
                    const evidences = parseEvidenceList(o);
                    const isRefund = String(o.return_status || '')
                      .toLowerCase()
                      .includes('reembolso');

                    return (
                      <div
                        key={o.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={thumb}
                              alt={o.product_name}
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="font-extrabold text-sm text-slate-900 break-words block">
                                {o.order_code} · {o.product_name}
                              </span>
                              <span
                                className={`inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded-full mt-0.5 ${
                                  isRefund
                                    ? 'bg-sky-100 text-[#123B5D]'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {isRefund ? 'Reembolso' : 'Devolución'}
                              </span>
                            </div>
                          </div>
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 shrink-0">
                            {o.return_status}
                          </span>
                        </div>
                        {o.return_reason && (
                          <p className="text-xs text-slate-700">
                            <strong>Motivo:</strong> {o.return_reason}
                          </p>
                        )}
                        {o.return_notes && (
                          <p className="text-xs text-slate-600">
                            <strong>Tu detalle:</strong> {o.return_notes}
                          </p>
                        )}
                        {evidences.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {evidences.map((url, idx) => (
                              <a
                                key={`${o.id}_ev_${idx}`}
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 block"
                              >
                                <img
                                  src={url}
                                  alt={`Prueba ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                              </a>
                            ))}
                          </div>
                        )}
                        {o.return_admin_note && (
                          <p className="text-xs text-[#123B5D] font-semibold bg-slate-50 p-2.5 rounded-xl mt-1">
                            Respuesta del equipo: {o.return_admin_note}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeSection === 'addresses' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleAddAddress}
                className="lg:col-span-5 relative overflow-hidden bg-gradient-to-br from-white via-slate-50 to-sky-50/50 rounded-3xl border border-[#123B5D]/20 p-6 sm:p-7 shadow-md space-y-4 h-fit"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center shadow">
                    <Compass className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-[#123B5D]">Nueva dirección</h2>
                    <p className="text-xs text-slate-500">
                      Autocompleta envíos y entregas en segundos.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Etiqueta</label>
                    <input
                      type="text"
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      placeholder="Casa, Trabajo, Portería..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono</label>
                    <input
                      type="text"
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      placeholder="Ej: 300 000 0000"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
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
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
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
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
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
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer bg-white/80 p-3 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={addrDefault}
                    onChange={(e) => setAddrDefault(e.target.checked)}
                    className="rounded accent-[#123B5D]"
                  />
                  Usar como dirección predeterminada al comprar
                </label>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#F2C14E] to-amber-400 hover:brightness-105 text-[#123B5D] font-black text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all duration-200 hover:-translate-y-0.5"
                >
                  <Plus className="w-4 h-4" /> Guardar dirección
                </button>
              </form>

              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-black text-[#123B5D]">
                    Direcciones guardadas ({addresses.length})
                  </h2>
                  <span className="text-xs font-bold text-slate-500">
                    Toca Predeterminar para tu próximo envío
                  </span>
                </div>

                {addresses.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center space-y-2">
                    <MapPin className="w-8 h-8 text-[#123B5D] mx-auto opacity-60" />
                    <p className="text-sm font-bold text-slate-700">
                      No tienes direcciones guardadas aún.
                    </p>
                    <p className="text-xs text-slate-500">
                      Guarda una aquí para autocompletar tus compras más rápido.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className={`group rounded-3xl border p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg ${
                          addr.is_default
                            ? 'bg-gradient-to-br from-[#123B5D] to-[#1A4E7A] text-white border-[#123B5D]'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-[#123B5D]/40'
                        }`}
                      >
                        <div className="space-y-1.5 text-xs sm:text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 font-black ${
                                addr.is_default ? 'text-[#F2C14E]' : 'text-[#123B5D]'
                              }`}
                            >
                              <MapPin className="w-4 h-4" /> {addr.label}
                            </span>
                            {addr.is_default && (
                              <span className="text-[10px] font-black uppercase bg-[#F2C14E] text-[#123B5D] px-2.5 py-0.5 rounded-full">
                                Predeterminada
                              </span>
                            )}
                          </div>
                          <p className="font-extrabold text-sm leading-snug">{addr.address_line}</p>
                          {addr.city_department && (
                            <p
                              className={`text-xs ${
                                addr.is_default ? 'text-slate-200' : 'text-slate-600'
                              }`}
                            >
                              {addr.city_department}
                            </p>
                          )}
                          {addr.phone && (
                            <p
                              className={`text-xs ${
                                addr.is_default ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              Tel: {addr.phone}
                            </p>
                          )}
                          {addr.notes && (
                            <p
                              className={`text-xs italic ${
                                addr.is_default ? 'text-amber-200/90' : 'text-slate-500'
                              }`}
                            >
                              {addr.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-current/10">
                          {!addr.is_default ? (
                            <button
                              type="button"
                              onClick={() => handleSetDefaultAddress(addr.id)}
                              className="text-xs font-extrabold bg-slate-100 hover:bg-[#123B5D] hover:text-white text-[#123B5D] px-3 py-1.5 rounded-xl transition"
                            >
                              Predeterminar
                            </button>
                          ) : (
                            <span className="text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Activa en checkout
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(addr.id)}
                            className={`p-2 rounded-xl transition ${
                              addr.is_default
                                ? 'bg-white/10 hover:bg-red-500 text-white'
                                : 'bg-red-50 hover:bg-red-100 text-[#D94F4F]'
                            }`}
                            title="Eliminar dirección"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSection === 'favorites' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-rose-50 text-[#D94F4F] border border-rose-200 flex items-center justify-center">
                    <Heart className="w-5 h-5 fill-current" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-[#123B5D]">
                      Favoritos y lista de deseos ({favoriteProducts.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Tus productos guardados con acceso directo a la ficha y compra.
                    </p>
                  </div>
                </div>
                <Link
                  to="/"
                  className="text-xs font-extrabold bg-[#123B5D] hover:bg-[#0C2942] text-white px-4 py-2.5 rounded-xl transition"
                >
                  Descubrir más
                </Link>
              </div>

              {favoriteProducts.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-3">
                  <Heart className="w-10 h-10 text-rose-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">
                    Todavía no tienes productos guardados en favoritos.
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Toca el corazón en cualquier producto del catálogo para guardarlo aquí.
                  </p>
                  <Link
                    to="/"
                    className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-5 py-2.5 rounded-xl"
                  >
                    Ir al catálogo
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {favoriteProducts.map(({ favId, product }) => (
                    <div
                      key={favId}
                      className="group bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
                    >
                      <div>
                        <Link
                          to={`/producto/${product.slug}`}
                          className="relative block h-44 bg-slate-100 overflow-hidden"
                        >
                          <img
                            src={
                              product.images?.[0] ||
                              'https://placehold.co/400x300/e2e8f0/123B5D?text=MC'
                            }
                            alt={product.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <span className="absolute top-3 left-3 bg-[#123B5D]/90 backdrop-blur-xs text-[#F2C14E] text-[11px] font-black px-3 py-1 rounded-full shadow">
                            {formatCOP(product.price)}
                          </span>
                          <span className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 text-[#D94F4F] flex items-center justify-center shadow">
                            <Star className="w-4 h-4 fill-[#F2C14E] text-[#F2C14E]" />
                          </span>
                        </Link>
                        <div className="p-4 space-y-1">
                          <Link
                            to={`/producto/${product.slug}`}
                            className="font-extrabold text-sm text-slate-900 hover:text-[#123B5D] line-clamp-2 transition"
                          >
                            {product.title}
                          </Link>
                          <p className="text-[11px] text-slate-500 font-semibold">
                            {product.seller_name || 'Market Colombia'}
                          </p>
                        </div>
                      </div>

                      <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                        <Link
                          to={`/producto/${product.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-black text-[#123B5D] hover:translate-x-0.5 transition"
                        >
                          Ver producto <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleRemoveFavorite(favId)}
                          className="text-xs font-bold text-[#D94F4F] hover:bg-red-50 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition"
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
                className="lg:col-span-6 bg-gradient-to-br from-white to-slate-50 rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-4 h-fit"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center shadow">
                    <Send className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-[#123B5D]">
                      Buzón directo hacia Administración
                    </h2>
                    <p className="text-xs text-slate-500">
                      Envía dudas, novedades o comentarios con respuesta visible aquí.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Asunto *</label>
                  <input
                    type="text"
                    required
                    value={feedbackSubject}
                    onChange={(e) => setFeedbackSubject(e.target.value)}
                    placeholder="Ej: Consulta sobre mi paquete o entrega"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mensaje *</label>
                  <textarea
                    rows="4"
                    required
                    value={feedbackBody}
                    onChange={(e) => setFeedbackBody(e.target.value)}
                    placeholder="Escribe tu mensaje..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingFeedback}
                  className="w-full py-3.5 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {sendingFeedback ? 'Enviando...' : 'Enviar al buzón'}
                </button>

                {feedbackMessages.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 space-y-2.5">
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                      Conversación enviada ({feedbackMessages.length})
                    </p>
                    {feedbackMessages.map((m) => (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-2xl bg-white border border-slate-200 text-xs space-y-1.5 shadow-2xs transition hover:border-[#123B5D]/30"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-extrabold text-[#123B5D]">{m.subject}</p>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {m.status || 'Enviado'}
                          </span>
                        </div>
                        <p className="text-slate-600">{m.message}</p>
                        {m.admin_reply && (
                          <p className="text-emerald-900 bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl font-semibold">
                            Respuesta admin: {m.admin_reply}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </form>

              <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-4 h-fit">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                    <FileCheck2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-[#123B5D]">
                      Actas y comprobantes de entrega
                    </h2>
                    <p className="text-xs text-slate-500">
                      Constancias emitidas por logística con confirmación de lectura.
                    </p>
                  </div>
                </div>
                {deliveryProofs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                    Aún no hay actas o comprobantes de entrega cargados para tus pedidos.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {deliveryProofs.map((proof) => (
                      <div
                        key={proof.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 to-white space-y-2.5 transition hover:border-[#123B5D]/40 hover:shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#123B5D] bg-[#F2C14E]/25 px-3 py-1 rounded-full">
                            Pedido {proof.order_code}
                          </span>
                          <span
                            className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${
                              proof.viewed_at
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {proof.viewed_at
                              ? 'Vista por el comprador'
                              : proof.status || 'Enviada'}
                          </span>
                        </div>
                        {proof.image_url && (
                          <a
                            href={proof.image_url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => handleMarkProofViewed(proof.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#123B5D] hover:underline"
                          >
                            Abrir acta en imagen <ArrowRight className="w-3.5 h-3.5" />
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
                  className="bg-gradient-to-br from-white via-slate-50 to-amber-50/40 rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <h2 className="text-lg font-black text-[#123B5D]">Formas de pago</h2>
                    </div>
                    <span className="text-[11px] font-extrabold bg-white border border-slate-200 text-slate-700 px-3 py-1 rounded-full">
                      {paymentMethods.length} guardada(s)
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer bg-white/80 p-3 rounded-xl border border-slate-200">
                    <input
                      type="checkbox"
                      checked={payDefault}
                      onChange={(e) => setPayDefault(e.target.checked)}
                    />
                    Marcar como forma de pago principal
                  </label>

                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-black text-sm shadow-md transition-all duration-200 hover:-translate-y-0.5"
                  >
                    Guardar forma de pago
                  </button>
                </form>

                <div className="space-y-3">
                  {paymentMethods.map((pm) => (
                    <div
                      key={pm.id}
                      className="rounded-2xl bg-gradient-to-r from-[#0C2942] to-[#1A4E7A] text-white p-4 flex items-center justify-between gap-3 shadow-md transition-all duration-200 hover:-translate-y-0.5"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-[#F2C14E]" />
                          <p className="font-extrabold text-sm">
                            {pm.method_type} · <span className="text-[#F2C14E]">{pm.alias}</span>
                          </p>
                        </div>
                        {pm.reference_hint && (
                          <p className="text-xs text-slate-200 pl-6">{pm.reference_hint}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePaymentPref(pm.id)}
                        className="p-2 rounded-xl bg-white/15 hover:bg-red-500 text-white transition"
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
                  className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-sky-50 text-[#123B5D] border border-sky-200 flex items-center justify-center">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-black text-[#123B5D]">
                        Cambiar o restablecer contraseña
                      </h2>
                      <p className="text-xs text-slate-500">
                        Protege tu cuenta con mínimo 8 caracteres o solicita enlace al correo.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nueva contraseña *
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                    {newPasswordRepeat.length > 0 && newPassword !== newPasswordRepeat && (
                      <p className="mt-1 text-xs font-bold text-[#D94F4F]">
                        Las contraseñas no coinciden.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={passwordUpdating}
                      className="flex-1 py-3 px-4 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-black text-sm transition disabled:opacity-50"
                    >
                      {passwordUpdating ? 'Actualizando...' : 'Guardar nueva contraseña'}
                    </button>
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => handleForgotPassword(user.email)}
                      className="py-3 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-[#123B5D] border border-amber-200 font-extrabold text-sm inline-flex items-center gap-1.5 transition"
                    >
                      <MailCheck className="w-4 h-4" /> Enviar enlace al correo
                    </button>
                  </div>
                </form>

                <div className="rounded-3xl bg-gradient-to-r from-[#123B5D] to-[#1A4E7A] text-white p-6 shadow-md space-y-2.5">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 text-[#F2C14E]" />
                    <h2 className="text-lg font-black">
                      Ayuda y soporte · {storeSettings?.store_name || 'Market Colombia'}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-200">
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
                  Gestiona tu sesión, contraseña, notificaciones y preferencias locales.
                </p>
              </div>

              <NotificationPermissionBox
                roleLabel="ajustes"
                targetUrl="/perfil?tab=settings"
                testTitle="Market Colombia · Ajustes"
                testBody="Notificaciones probadas desde Ajustes."
              />

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <p>
                  <strong>Cuenta activa:</strong> {user.email}
                </p>
                <p>
                  <strong>Dirección predeterminada:</strong>{' '}
                  {addresses.find((a) => a.is_default)?.address_line || 'Sin configurar'}
                </p>
              </div>

              {notificationPrefs && typeof onUpdateNotificationPrefs === 'function' && (
                <div className="p-4 rounded-2xl border border-slate-200 space-y-3 text-xs">
                  <p className="font-extrabold text-[#123B5D] text-sm">
                    Notificaciones (PC y celular)
                  </p>
                  <label className="flex items-center justify-between cursor-pointer font-bold text-slate-800">
                    <span>Campana en la app</span>
                    <input
                      type="checkbox"
                      checked={Boolean(notificationPrefs.inAppBell)}
                      onChange={(e) =>
                        onUpdateNotificationPrefs({ inAppBell: e.target.checked })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer font-bold text-slate-800">
                    <span>Agrupar avisos por pedido</span>
                    <input
                      type="checkbox"
                      checked={Boolean(notificationPrefs.groupByOrder)}
                      onChange={(e) =>
                        onUpdateNotificationPrefs({ groupByOrder: e.target.checked })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer font-bold text-slate-800">
                    <span>Notificaciones Web Push del navegador</span>
                    <input
                      type="checkbox"
                      checked={Boolean(notificationPrefs.webPushEnabled)}
                      onChange={(e) =>
                        onUpdateNotificationPrefs({ webPushEnabled: e.target.checked })
                      }
                    />
                  </label>
                </div>
              )}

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
        </div>
      )}

      {cancelOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCancelOrder}
            className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#123B5D]">
                Cancelar pedido {cancelOrderTarget.order_code}
              </h3>
              <button
                type="button"
                onClick={() => setCancelOrderTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Producto: <strong>{cancelOrderTarget.product_name}</strong> ({formatCOP(cancelOrderTarget.product_price)})
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Motivo de cancelación
              </label>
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
            </div>
            <div className="flex justify-end gap-2 pt-2">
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
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold disabled:opacity-50"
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
