import React from 'react';
import { Link } from 'react-router-dom';
import {
  RotateCcw,
  Wallet,
  XCircle,
  Lock,
  PackageCheck,
  Copy,
  Check,
  Printer,
} from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';

export default function ProfileOrdersTab({
  products = [],
  consolidatedOrders = [],
  filteredConsolidatedOrders = [],
  orderStatusFilter = 'all',
  setOrderStatusFilter,
  timelineSteps = ['Nuevo', 'En preparación', 'Enviado', 'Entregado'],
  focusedOrderId,
  focusedOrderCode,
  orderRefs,
  confirmingOrderKey,
  copiedOrderCode,
  onReloadOrders,
  onConfirmOrRejectGroup,
  onCopyOrderSummary,
  onPrintReceipt,
  onSelectReturnOrder,
  onSelectRefundOrder,
  onSelectCancelOrder,
  getOrderActionMode,
}) {
  return (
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
          onClick={onReloadOrders}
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
            const currentStepIdx = timelineSteps.indexOf(grp.status);
            const isFocused =
              String(focusedOrderCode) === String(grp.order_code) ||
              grp.items.some((i) => String(i.id) === String(focusedOrderId));
            const busy = confirmingOrderKey === grp.order_code;

            return (
              <div
                key={grp.order_code}
                ref={(el) => {
                  if (!orderRefs?.current) return;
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
                    const actionMode =
                      typeof getOrderActionMode === 'function'
                        ? getOrderActionMode(ord.status)
                        : 'locked';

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
                              onClick={() => onSelectReturnOrder && onSelectReturnOrder(ord.id)}
                              className="inline-flex items-center gap-1 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-3 py-1.5 rounded-xl"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Devolver
                            </button>
                          )}
                          {!String(ord.status || '').toLowerCase().includes('cancelado') && (
                            <button
                              type="button"
                              onClick={() => onSelectRefundOrder && onSelectRefundOrder(ord.id)}
                              className="inline-flex items-center gap-1 text-xs font-bold bg-sky-50 hover:bg-sky-100 text-[#123B5D] border border-sky-200 px-3 py-1.5 rounded-xl"
                            >
                              <Wallet className="w-3.5 h-3.5" /> Reembolso
                            </button>
                          )}
                          {actionMode === 'cancel' && (
                            <button
                              type="button"
                              onClick={() => onSelectCancelOrder && onSelectCancelOrder(ord)}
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
                        onClick={() => onConfirmOrRejectGroup && onConfirmOrRejectGroup(grp, 'confirm')}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-4 py-2 rounded-xl disabled:opacity-50"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onConfirmOrRejectGroup && onConfirmOrRejectGroup(grp, 'reject')}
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
                    {timelineSteps.map((step, idx) => {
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
                    onClick={() => onCopyOrderSummary && onCopyOrderSummary(grp)}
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
                    onClick={() => onPrintReceipt && onPrintReceipt(grp)}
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
  );
}
