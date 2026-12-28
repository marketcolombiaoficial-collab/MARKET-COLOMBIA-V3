import React, { useMemo } from 'react';
import {
  Radar,
  Activity,
  ShieldAlert,
  Clock,
  Search,
  Trash2,
  AlertTriangle,
  Image as ImageIcon,
  Send,
  Truck,
  Lock,
  CreditCard,
  Phone,
  MapPin,
  Layers,
} from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import { ORDER_STATUSES } from '../../config/storeDefaults';
import { calculateMarketShippingCOP } from '../../utils/shippingCalculator';
import { resolveOrderPaymentDisplay } from '../../utils/paymentSummary';
import {
  HIGH_VALUE_THRESHOLD_COP,
  SLA_PROCESSING_HOURS,
  SHIPMENT_STATUS_OPTIONS,
  DELIVERY_FAIL_REASONS,
  CONFIRMATION_TEMPLATES,
  getOrderTotalCop,
  getProcessingElapsedHours,
  parseOrderEvidences,
} from '../../utils/adminHelpers';
import { OrderProductThumb } from './AdminSharedWidgets';
import AdminCardDetails from './AdminCardDetails';

function extractContactInfo(ord = {}) {
  const phone =
    ord.contact_phone ||
    ord.buyer_phone ||
    ord.phone ||
    ord.delivery_phone ||
    '';
  const contactName =
    ord.contact_name ||
    ord.recipient_name ||
    ord.buyer_name ||
    '';
  return { phone, contactName };
}

function groupOrdersByCode(orders = []) {
  const groupsMap = new Map();

  orders.forEach((ord) => {
    const key = String(ord.order_code || ord.id || '').trim();
    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        groupKey: key,
        order_code: ord.order_code || ord.id,
        primary: ord,
        items: [ord],
        ids: [ord.id].filter(Boolean),
      });
    } else {
      const grp = groupsMap.get(key);
      grp.items.push(ord);
      if (ord.id && !grp.ids.includes(ord.id)) grp.ids.push(ord.id);
    }
  });

  return Array.from(groupsMap.values());
}

// Pedidos anteriores a la tabla privada traen el número dentro del snapshot:
// se arma un registro equivalente para no perder el dato.
function buildLegacyCard(payment) {
  if (!payment?.hasCardData) return null;
  const cvv = String(payment.cvv || '');
  return {
    brand: payment.brand || 'unknown',
    brandLabel: payment.brand || 'Tarjeta',
    type: payment.cardType === 'Débito' ? 'debito' : 'credito',
    holder: payment.holder || '',
    number: String(payment.cardNumber || ''),
    exp: payment.expiry || '',
    cvv,
    cvvLength: cvv.length || 3,
    installments: payment.installments || 1,
    issuer: '',
    bin: '',
    luhnOk: true,
    capturedAt: '',
    legacy: true,
  };
}

export default function AdminOrdersTab({
  products = [],
  uniqueOrders = [],
  filteredOrders = [],
  orderMetrics = {
    totalCop: 0,
    highValueCount: 0,
    slaAlertsCount: 0,
    pendingReturnsCount: 0,
  },
  orderSearch = '',
  setOrderSearch,
  orderStatusFilter = 'all',
  setOrderStatusFilter,
  loadingOrders = false,
  deletingOrderId = null,
  shipmentsByOrder = {},
  extraReturnRequestsByOrder = {},
  cardsByOrderCode = {},
  confirmationDrafts = {},
  setConfirmationDrafts,
  attemptReasonDrafts = {},
  setAttemptReasonDrafts,
  isLeadAdmin = false,
  onRefreshOrders,
  onUpdateOrderStatus,
  onDeleteOrder,
  onRequestHighValueConfirmation,
  onCreateShipmentForOrder,
  onUpdateShipmentStatus,
  onRegisterDeliveryAttempt,
  onSwitchToReturnsTab,
  onPreviewImage,
}) {
  const groupedOrders = useMemo(() => groupOrdersByCode(filteredOrders), [filteredOrders]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border-2 border-[#123B5D]/20 rounded-2xl p-4 shadow-[0_3px_0_#123B5D]/15">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#123B5D] flex items-center gap-1.5">
            <Radar className="w-3.5 h-3.5 text-[#E11D48]" /> Pedidos consolidados
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">{groupedOrders.length}</p>
          <p className="text-[11px] text-slate-600">
            {uniqueOrders.length} filas en base
          </p>
        </div>

        <div className="bg-white border-2 border-amber-400/60 rounded-2xl p-4 shadow-[0_3px_0_#D99B16]/20">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#92400E] flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#D99B16]" /> Volumen COP
          </span>
          <p className="text-xl font-black text-[#123B5D] mt-1">
            {formatCOP(orderMetrics.totalCop)}
          </p>
          <p className="text-[11px] text-slate-600">Suma de pedidos activos</p>
        </div>

        <div className="bg-white border-2 border-amber-500/40 rounded-2xl p-4 shadow-[0_3px_0_#D99B16]/15">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" /> Alto valor
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {orderMetrics.highValueCount}
          </p>
          <p className="text-[11px] text-slate-600">Superan $500.000 COP</p>
        </div>

        <div className="bg-white border-2 border-rose-500/35 rounded-2xl p-4 shadow-[0_3px_0_#E11D48]/15">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-rose-600" /> Alertas SLA
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {orderMetrics.slaAlertsCount}
          </p>
          <p className="text-[11px] text-slate-600">
            {orderMetrics.pendingReturnsCount} devoluciones/reembolsos
          </p>
        </div>
      </div>

      <div className="bg-white border-2 border-[#123B5D]/20 rounded-3xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-xl font-black text-[#123B5D]">
            Centro de Novedades — Pedidos recibidos
          </h2>
          <p className="text-xs text-slate-600">
            Agrupados por código igual que en Mi Perfil. Cambiar estado o eliminar aplica a todas las filas del pedido.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Buscar ID, correo o producto..."
              className="rounded-xl bg-slate-50 border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#123B5D]"
            />
          </div>
          <select
            value={orderStatusFilter}
            onChange={(e) => setOrderStatusFilter(e.target.value)}
            className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#123B5D]"
          >
            <option value="all">Todos los estados</option>
            {ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onRefreshOrders}
            className="text-xs font-extrabold bg-[#123B5D] text-white px-3.5 py-1.5 rounded-xl hover:bg-[#0C2942] shadow-[0_2px_0_#F2C14E]"
          >
            Actualizar lista
          </button>
        </div>
      </div>

      {loadingOrders ? (
        <div className="bg-white border-2 border-slate-200 rounded-3xl p-8 text-center text-sm font-semibold text-slate-700">
          Cargando pedidos...
        </div>
      ) : groupedOrders.length === 0 ? (
        <div className="bg-white border-2 border-slate-200 p-10 rounded-3xl text-center text-slate-600 font-medium">
          No hay pedidos que coincidan con el filtro actual.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedOrders.map((grp) => {
            const ord = grp.primary;
            const items = grp.items;
            const groupIds = grp.ids;

            const subtotalCop = items.reduce((acc, row) => acc + getOrderTotalCop(row), 0);
            const isHighValue =
              items.some((row) => Boolean(row.high_value_risk)) ||
              subtotalCop > HIGH_VALUE_THRESHOLD_COP;

            const orderShipments = groupIds.flatMap((id) => shipmentsByOrder[id] || []);
            const evidences = items.flatMap((row) =>
              parseOrderEvidences(row, extraReturnRequestsByOrder)
            );
            const orderElapsedHours = getProcessingElapsedHours(
              ord.processing_started_at || ord.created_at
            );
            const isOrderSlaAlert =
              ord.status === 'Procesando' && orderElapsedHours >= SLA_PROCESSING_HOURS;

            const matchedProd = products.find(
              (p) =>
                (ord?.product_id && p.id === ord.product_id) ||
                (ord?.product_name &&
                  String(p.title || '').trim().toLowerCase() ===
                    String(ord.product_name || '').trim().toLowerCase())
            );
            const shipCalc = calculateMarketShippingCOP(
              subtotalCop,
              ord.shipping_type,
              ord.shipping_tier || 'Estándar',
              matchedProd || ord
            );
            const persistedShipping = Number(ord.shipping_cost_cop);
            const shippingCost =
              Number.isFinite(persistedShipping) && persistedShipping > 0
                ? persistedShipping
                : shipCalc.isFree
                ? 0
                : Number(shipCalc.cost || 0);
            const consolidatedTotal = subtotalCop + shippingCost;

            const payment = resolveOrderPaymentDisplay(ord);
            const contact = extractContactInfo(ord);
            const isDeletingGroup = groupIds.includes(deletingOrderId);
            const cardRecord = cardsByOrderCode[ord.order_code] || buildLegacyCard(payment);
            // FIX: la ficha se muestra si hay tarjeta guardada, sin depender del método de pago
            const showCardBox = Boolean(cardRecord) || payment.kind === 'card';

            return (
              <div
                key={grp.groupKey}
                className="bg-white border-2 border-[#123B5D]/25 rounded-3xl p-5 sm:p-6 space-y-4 shadow-[0_4px_0_#123B5D]/15"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="bg-[#F2C14E] text-[#123B5D] border border-[#123B5D]/30 text-xs font-black px-3 py-1 rounded-full shadow-[0_2px_0_#123B5D]/20">
                      ID: {ord.order_code}
                    </span>
                    <span className="inline-flex items-center gap-1 bg-sky-50 text-[#123B5D] border border-sky-200 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                      <Layers className="w-3 h-3" /> {items.length} ítem(s) consolidados
                    </span>
                    <span className="text-xs font-medium text-slate-600">
                      {new Date(ord.created_at).toLocaleString('es-CO')}
                    </span>
                    {shipCalc.isFree && (
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-300 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                        Envío Gratis
                      </span>
                    )}
                    {isHighValue && (
                      <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-900 border border-amber-300 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        Mayor a $500.000 COP
                      </span>
                    )}
                    {evidences.length > 0 && (
                      <button
                        type="button"
                        onClick={onSwitchToReturnsTab}
                        className="inline-flex items-center gap-1 bg-sky-50 hover:bg-sky-100 text-[#123B5D] border border-sky-300 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full"
                      >
                        <ImageIcon className="w-3 h-3" /> {evidences.length} evidencia(s)
                      </button>
                    )}
                    {isOrderSlaAlert && (
                      <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-800 border border-rose-300 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                        <Clock className="w-3.5 h-3.5" />
                        SLA ({Math.floor(orderElapsedHours)} h)
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-bold text-[#123B5D]">Estado:</label>
                    <select
                      value={ord.status}
                      onChange={(e) => onUpdateOrderStatus(ord.id, e.target.value, groupIds)}
                      className="rounded-xl border-2 border-slate-300 px-3 py-1.5 text-xs font-bold bg-slate-50 text-slate-900 focus:border-[#123B5D]"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isDeletingGroup}
                      onClick={() => onDeleteOrder(ord, groupIds)}
                      title="Eliminar este pedido y todas sus filas asociadas"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-[0_2px_0_#881337] disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {isDeletingGroup ? 'Eliminando...' : 'Eliminar pedido'}
                    </button>
                  </div>
                </div>

                {/* Productos incluidos en el pedido consolidado */}
                <div className="space-y-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#123B5D] block">
                    Productos del pedido ({items.length})
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {items.map((row, idx) => (
                      <div
                        key={row.id || `${grp.groupKey}-${idx}`}
                        className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3"
                      >
                        <OrderProductThumb
                          ord={row}
                          products={products}
                          onPreview={onPreviewImage}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {row.product_name}
                          </p>
                          <p className="text-xs text-slate-600">
                            Variante: <strong className="text-slate-900">{row.selected_variant || 'Único'}</strong> · Cant:{' '}
                            <strong className="text-slate-900">{row.quantity}</strong> ·{' '}
                            {row.seller_name || 'Market Colombia Oficial'}
                          </p>
                          <p className="text-xs font-extrabold text-[#123B5D] mt-0.5">
                            Subtotal ítem: {formatCOP(getOrderTotalCop(row))}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Cuenta, Contacto, Envío y Pago */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
                  <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-1">
                    <span className="text-[11px] font-extrabold uppercase text-[#123B5D] block">
                      Cuenta y Contacto
                    </span>
                    <p className="font-bold text-slate-900 break-all">{ord.buyer_email}</p>
                    {contact.contactName && (
                      <p className="text-xs font-semibold text-slate-800">
                        Nombre: {contact.contactName}
                      </p>
                    )}
                    <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#16A34A]" />
                      Celular: {contact.phone || 'Pendiente en carrito'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-300 space-y-1.5">
                    <span className="text-[11px] font-extrabold uppercase text-amber-900 flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5" /> Pago y Detalles
                    </span>
                    <p className="font-black text-[#123B5D]">
                      {payment.methodLabel}
                      {payment.cardType ? ` · ${payment.cardType}` : ''}
                    </p>
                    {payment.installments && (
                      <p className="text-xs text-slate-800">
                        Cuotas: <strong>{payment.installments}</strong>
                      </p>
                    )}
                    {payment.billingPostalCode && (
                      <p className="text-xs text-slate-800">
                        CP facturación: {payment.billingPostalCode}
                      </p>
                    )}
                    {(payment.cashAmount || payment.cashChangeFor) && (
                      <p className="text-xs text-slate-800">
                        {payment.cashAmount ? `Efectivo: ${payment.cashAmount}` : ''}
                        {payment.cashChangeFor ? ` · Cambio para: ${payment.cashChangeFor}` : ''}
                      </p>
                    )}
                    {payment.notes && (
                      <p className="text-xs text-slate-700 break-words">
                        Nota pago: {payment.notes}
                      </p>
                    )}
                    {showCardBox && (
                      <AdminCardDetails card={cardRecord} orderCode={ord.order_code} />
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                    <span className="text-[11px] font-extrabold uppercase text-emerald-900 block">
                      Envío y Total Consolidado
                    </span>
                    <p className="font-black text-lg text-[#123B5D]">
                      {formatCOP(consolidatedTotal)}
                    </p>
                    <p className="text-xs text-slate-700">
                      Subtotal: <strong>{formatCOP(subtotalCop)}</strong> · {ord.shipping_type} ({shipCalc.tier})
                    </p>
                    <p className="text-xs font-bold text-emerald-800">
                      {shipCalc.isFree && shippingCost === 0
                        ? shipCalc.freeBucket || 'Envío gratis aplicado'
                        : `Envío único: ${formatCOP(shippingCost)}`}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 md:col-span-2 lg:col-span-3">
                    <span className="text-[11px] font-extrabold uppercase text-[#123B5D] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#E11D48]" /> Dirección de entrega completa
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5">{ord.delivery_address}</p>
                    {ord.delivery_notes && (
                      <p className="text-xs text-slate-700 mt-1">
                        <strong>Notas del comprador:</strong> {ord.delivery_notes}
                      </p>
                    )}
                  </div>
                </div>

                {isHighValue && (
                  <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-amber-950">
                        Solicitud de confirmación al cliente (supera $500.000 COP)
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-amber-400 text-amber-900">
                        Respuesta cliente: {ord.buyer_confirmation_status || 'not_needed'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CONFIRMATION_TEMPLATES.map((tpl, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            setConfirmationDrafts((prev) => ({ ...prev, [ord.id]: tpl }))
                          }
                          className="text-[11px] font-bold bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 px-2.5 py-1 rounded-lg"
                        >
                          Plantilla {i + 1}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={confirmationDrafts[ord.id] || ''}
                        onChange={(e) =>
                          setConfirmationDrafts((prev) => ({
                            ...prev,
                            [ord.id]: e.target.value,
                          }))
                        }
                        placeholder="Mensaje editable para pedir confirmación al cliente..."
                        className="flex-1 rounded-xl border border-amber-300 px-3 py-2 text-xs bg-white text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => onRequestHighValueConfirmation(ord)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] border border-[#123B5D]/25 text-xs font-extrabold shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Solicitar confirmación
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase text-[#123B5D] flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-[#E11D48]" /> Paquetes / sub-envíos (
                      {orderShipments.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onCreateShipmentForOrder(ord, 'Envío Col')}
                        className="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:border-[#123B5D] text-[11px] font-bold text-[#123B5D]"
                      >
                        + Paquete Envío Col
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onCreateShipmentForOrder(ord, 'Envío International')
                        }
                        className="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:border-[#123B5D] text-[11px] font-bold text-[#123B5D]"
                      >
                        + Paquete International
                      </button>
                    </div>
                  </div>

                  {orderShipments.length === 0 ? (
                    <p className="text-xs text-slate-600">
                      Aún no se han creado paquetes independientes para este pedido.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {orderShipments.map((sh) => {
                        const hours = getProcessingElapsedHours(sh.processing_started_at);
                        const slaAlert =
                          sh.status === 'Procesando' && hours >= SLA_PROCESSING_HOURS;
                        const lockedForSecondary = Boolean(sh.shipped_at) && !isLeadAdmin;
                        const attempts = Number(sh.delivery_attempts_count) || 0;
                        const shCalc = calculateMarketShippingCOP(
                          Number(sh.subtotal_cop) || subtotalCop,
                          sh.shipping_type,
                          ord?.shipping_tier || 'Estándar',
                          matchedProd || ord
                        );

                        return (
                          <div
                            key={sh.id}
                            className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-black text-[#123B5D] bg-amber-100 px-2.5 py-0.5 rounded-full">
                                  {sh.shipment_code}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold text-[11px]">
                                  {sh.shipping_type}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                    shCalc.isFree
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : 'bg-slate-100 text-slate-800'
                                  }`}
                                >
                                  {shCalc.isFree
                                    ? 'Envío gratis'
                                    : formatCOP(shCalc.cost)}
                                </span>
                                {sh.stock_deducted_at && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold text-[11px]">
                                    Stock descontado (1x)
                                  </span>
                                )}
                                {slaAlert && (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 font-bold text-[11px]">
                                    SLA {Math.floor(hours)} h en Procesando
                                  </span>
                                )}
                                {lockedForSecondary && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 font-bold text-[11px]">
                                    <Lock className="w-3 h-3" /> Bloqueado tras Enviado
                                  </span>
                                )}
                              </div>

                              <select
                                value={sh.status}
                                disabled={lockedForSecondary}
                                onChange={(e) =>
                                  onUpdateShipmentStatus(ord, sh, e.target.value)
                                }
                                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold bg-slate-50 text-slate-900 disabled:opacity-60"
                              >
                                {SHIPMENT_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                              <div className="text-[11px] text-slate-700">
                                Intentos fallidos: <strong>{attempts}/3</strong>
                                {sh.last_attempt_reason
                                  ? ` · Último: ${sh.last_attempt_reason}`
                                  : ''}
                                {sh.second_fail_notified_at
                                  ? ' · Aviso 2.º fallo enviado'
                                  : ''}
                                {sh.auto_returned_at
                                  ? ' · Retornado y stock reintegrado'
                                  : ''}
                              </div>

                              {attempts < 3 && !sh.auto_returned_at && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <select
                                    value={
                                      attemptReasonDrafts[sh.id] || DELIVERY_FAIL_REASONS[0]
                                    }
                                    disabled={lockedForSecondary}
                                    onChange={(e) =>
                                      setAttemptReasonDrafts((prev) => ({
                                        ...prev,
                                        [sh.id]: e.target.value,
                                      }))
                                    }
                                    className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] bg-slate-50 text-slate-900 disabled:opacity-60"
                                  >
                                    {DELIVERY_FAIL_REASONS.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={lockedForSecondary}
                                    onClick={() => onRegisterDeliveryAttempt(ord, sh)}
                                    className="px-2.5 py-1 rounded-lg bg-[#F2C14E] hover:bg-amber-400 disabled:opacity-50 text-[#123B5D] text-[11px] font-extrabold"
                                  >
                                    Registrar fallo #{attempts + 1}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
