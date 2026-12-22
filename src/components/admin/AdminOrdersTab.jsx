import React from 'react';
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
} from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import { ORDER_STATUSES } from '../../config/storeDefaults';
import { calculateMarketShippingCOP } from '../../utils/shippingCalculator';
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
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Radar className="w-3.5 h-3.5 text-sky-400" /> Pedidos reales
          </span>
          <p className="text-2xl font-black text-white mt-1">{uniqueOrders.length}</p>
          <p className="text-[11px] text-slate-400">Sin duplicados en vista</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F2C14E] flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" /> Volumen COP
          </span>
          <p className="text-xl font-black text-[#F2C14E] mt-1">
            {formatCOP(orderMetrics.totalCop)}
          </p>
          <p className="text-[11px] text-slate-400">Suma de pedidos activos</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" /> Alto valor
          </span>
          <p className="text-2xl font-black text-white mt-1">
            {orderMetrics.highValueCount}
          </p>
          <p className="text-[11px] text-slate-400">Superan $500.000 COP</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Alertas SLA
          </span>
          <p className="text-2xl font-black text-white mt-1">
            {orderMetrics.slaAlertsCount}
          </p>
          <p className="text-[11px] text-slate-400">
            {orderMetrics.pendingReturnsCount} devoluciones/reembolsos
          </p>
        </div>
      </div>

      <div className="mc-holo-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-xl font-extrabold text-white">
            Centro de Novedades — Pedidos recibidos
          </h2>
          <p className="text-xs text-slate-300">
            Filtra por estado, busca por ID/correo y elimina pedidos de prueba con un clic.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Buscar ID, correo o producto..."
              className="rounded-xl bg-slate-900 border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-400"
            />
          </div>
          <select
            value={orderStatusFilter}
            onChange={(e) => setOrderStatusFilter(e.target.value)}
            className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-100"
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
            className="text-xs font-bold bg-slate-800 border border-slate-700 text-white px-3 py-1.5 rounded-xl hover:bg-slate-700"
          >
            Actualizar lista
          </button>
        </div>
      </div>

      {loadingOrders ? (
        <p className="text-sm text-slate-300">Cargando pedidos...</p>
      ) : filteredOrders.length === 0 ? (
        <div className="mc-holo-panel p-10 rounded-3xl text-center text-slate-300">
          No hay pedidos que coincidan con el filtro actual.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((ord) => {
            const totalCop = getOrderTotalCop(ord);
            const isHighValue =
              Boolean(ord.high_value_risk) || totalCop > HIGH_VALUE_THRESHOLD_COP;
            const orderShipments = shipmentsByOrder[ord.id] || [];
            const evidences = parseOrderEvidences(ord, extraReturnRequestsByOrder);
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
              totalCop,
              ord.shipping_type,
              ord.shipping_tier || 'Estándar',
              matchedProd || ord
            );

            return (
              <div
                key={ord.id}
                className="mc-holo-panel mc-holo-3d-card rounded-3xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="bg-[#F2C14E] text-slate-950 text-xs font-black px-3 py-1 rounded-full">
                      ID: {ord.order_code}
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(ord.created_at).toLocaleString('es-CO')}
                    </span>
                    {shipCalc.isFree && (
                      <span className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                        Apartado Gratis · No cobrado al encargado
                      </span>
                    )}
                    {isHighValue && (
                      <span className="inline-flex items-center gap-1 bg-amber-400/15 text-amber-200 border border-amber-300/35 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Interno: mayor a $500.000 COP
                      </span>
                    )}
                    {evidences.length > 0 && (
                      <button
                        type="button"
                        onClick={onSwitchToReturnsTab}
                        className="inline-flex items-center gap-1 bg-sky-500/15 text-sky-200 border border-sky-400/35 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full"
                      >
                        <ImageIcon className="w-3 h-3" /> {evidences.length} imagen(es)
                      </button>
                    )}
                    {isOrderSlaAlert && (
                      <span className="inline-flex items-center gap-1 bg-rose-500/15 text-rose-200 border border-rose-400/35 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                        <Clock className="w-3.5 h-3.5" />
                        SLA ({Math.floor(orderElapsedHours)} h)
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-bold text-slate-300">Estado:</label>
                    <select
                      value={ord.status}
                      onChange={(e) => onUpdateOrderStatus(ord.id, e.target.value)}
                      className="rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-bold bg-slate-900 text-white"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={deletingOrderId === ord.id}
                      onClick={() => onDeleteOrder(ord)}
                      title="Eliminar pedido (ideal para pedidos de prueba)"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-extrabold disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deletingOrderId === ord.id ? 'Eliminando...' : 'Eliminar pedido'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
                  <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                    <span className="text-[11px] font-bold uppercase text-slate-400 block">
                      Cuenta Google / Gmail
                    </span>
                    <p className="font-bold text-white break-all">{ord.buyer_email}</p>
                    {ord.buyer_name && (
                      <p className="text-xs text-slate-300">{ord.buyer_name}</p>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center gap-3">
                    <OrderProductThumb
                      ord={ord}
                      products={products}
                      onPreview={onPreviewImage}
                    />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase text-slate-400 block">
                        Producto y Modelo
                      </span>
                      <p className="font-bold text-white truncate">{ord.product_name}</p>
                      <p className="text-xs text-slate-300">
                        Modelo: <strong>{ord.selected_variant || 'Único'}</strong> · Cant:{' '}
                        {ord.quantity} · {ord.seller_name}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                    <span className="text-[11px] font-bold uppercase text-slate-400 block">
                      Envío y Pago
                    </span>
                    <p className="font-bold text-[#F2C14E]">
                      {ord.shipping_type} · {shipCalc.tier} · {formatCOP(totalCop)}
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {shipCalc.isFree ? (
                        <span className="text-emerald-300 font-bold">
                          {shipCalc.freeBucket}
                        </span>
                      ) : (
                        <>Envío estimado: {formatCOP(shipCalc.cost)}</>
                      )}
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Pago: <strong>{ord.payment_method}</strong>
                      {ord.card_reference ? ` · Ref/Tarjeta: ${ord.card_reference}` : ''}
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25 md:col-span-2 lg:col-span-3">
                    <span className="text-[11px] font-bold uppercase text-amber-300 block">
                      Dirección de entrega completa
                    </span>
                    <p className="font-bold text-white">{ord.delivery_address}</p>
                    {ord.delivery_notes && (
                      <p className="text-xs text-amber-100/85 mt-1">
                        <strong>Notas del comprador:</strong> {ord.delivery_notes}
                      </p>
                    )}
                  </div>
                </div>

                {isHighValue && (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/25 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-amber-200">
                        Solicitud de confirmación al cliente (uso interno: supera $500.000 COP)
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-950 border border-amber-300/35 text-amber-200">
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
                          className="text-[11px] font-bold bg-slate-900 hover:bg-amber-400/20 text-amber-200 border border-amber-300/30 px-2.5 py-1 rounded-lg"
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
                        className="flex-1 rounded-xl border border-amber-300/30 px-3 py-2 text-xs bg-slate-950 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => onRequestHighValueConfirmation(ord)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2C14E] hover:bg-amber-300 text-slate-950 text-xs font-extrabold shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Solicitar confirmación
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase text-slate-200 flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-[#F2C14E]" /> Paquetes / sub-envíos (
                      {orderShipments.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onCreateShipmentForOrder(ord, 'Envío Col')}
                        className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-[11px] font-bold text-white"
                      >
                        + Paquete Envío Col
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onCreateShipmentForOrder(ord, 'Envío International')
                        }
                        className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-[11px] font-bold text-white"
                      >
                        + Paquete International
                      </button>
                    </div>
                  </div>

                  {orderShipments.length === 0 ? (
                    <p className="text-xs text-slate-400">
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
                          Number(sh.subtotal_cop) || totalCop,
                          sh.shipping_type,
                          ord?.shipping_tier || 'Estándar',
                          matchedProd || ord
                        );

                        return (
                          <div
                            key={sh.id}
                            className="bg-slate-950/90 rounded-2xl border border-slate-800 p-3.5 space-y-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-[#F2C14E]">
                                  {sh.shipment_code}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 font-bold text-[11px]">
                                  {sh.shipping_type}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                    shCalc.isFree
                                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                      : 'bg-slate-800 text-slate-200'
                                  }`}
                                >
                                  {shCalc.isFree
                                    ? 'Apartado Gratis'
                                    : formatCOP(shCalc.cost)}
                                </span>
                                {sh.stock_deducted_at && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200 font-bold text-[11px]">
                                    Stock descontado (1x)
                                  </span>
                                )}
                                {slaAlert && (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-200 font-bold text-[11px]">
                                    SLA {Math.floor(hours)} h en Procesando
                                  </span>
                                )}
                                {lockedForSecondary && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 font-bold text-[11px]">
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
                                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-bold bg-slate-900 text-white disabled:opacity-60"
                              >
                                {SHIPMENT_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
                              <div className="text-[11px] text-slate-300">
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
                                    className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] bg-slate-900 text-white disabled:opacity-60"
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
                                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-[11px] font-extrabold"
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
