import React from 'react';
import { RotateCcw, Image as ImageIcon } from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import { RETURN_STATUS_OPTIONS, parseOrderEvidences } from '../../utils/adminHelpers';
import { OrderProductThumb } from './AdminSharedWidgets';

export default function AdminReturnsTab({
  products = [],
  returnOrders = [],
  filteredReturnOrders = [],
  returnFilter = 'all',
  setReturnFilter,
  returnDrafts = {},
  setReturnDrafts,
  extraReturnRequestsByOrder = {},
  loadingOrders = false,
  onRefreshOrders,
  onSaveReturnDecision,
  onPreviewImage,
  onNotifyEvent,
}) {
  const handleSaveAndNotify = async (ord) => {
    const draft = returnDrafts[ord.id] || {
      return_status: ord.return_status,
      return_admin_note: ord.return_admin_note || '',
    };
    await onSaveReturnDecision?.(ord.id);

    if (typeof onNotifyEvent === 'function' && ord?.buyer_email) {
      const thumb =
        ord?.product_image ||
        products.find((p) => p.id === ord.product_id)?.images?.[0] ||
        '';
      onNotifyEvent({
        dedupId: `return_res_${ord.id}_${draft.return_status}_${Date.now()}`,
        category: 'returns',
        groupKey: `order_${ord.id}`,
        orderId: ord.id,
        recipient_email: String(ord.buyer_email).toLowerCase(),
        audience: 'user',
        title: `Devolución/Reembolso: ${draft.return_status || 'Actualizada'}`,
        body: draft.return_admin_note || `Pedido ${ord.order_code || ord.id} actualizado.`,
        image_url: thumb,
        target_url: `/perfil?tab=orders&order=${encodeURIComponent(String(ord.id))}`,
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border-2 border-[#123B5D]/20 rounded-3xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-black text-[#123B5D] mr-2 flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-[#E11D48]" />
            Solicitudes de Devoluciones y Reembolsos
          </h2>
          {[
            { id: 'all', label: `Todas (${returnOrders.length})` },
            { id: 'return', label: 'Devoluciones' },
            { id: 'refund', label: 'Reembolsos' },
            { id: 'evidence', label: 'Con imagen adjunta' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setReturnFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition ${
                returnFilter === f.id
                  ? 'bg-[#F2C14E] text-[#123B5D] border-[#123B5D] shadow-[0_2px_0_#123B5D]'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-[#123B5D]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onRefreshOrders}
          className="text-xs font-extrabold bg-[#123B5D] text-white px-3.5 py-1.5 rounded-xl hover:bg-[#0C2942] shadow-[0_2px_0_#F2C14E]"
        >
          Actualizar solicitudes
        </button>
      </div>

      {loadingOrders ? (
        <div className="bg-white border-2 border-slate-200 rounded-3xl p-10 text-center text-sm font-semibold text-slate-700">
          Cargando solicitudes de devolución y reembolso...
        </div>
      ) : filteredReturnOrders.length === 0 ? (
        <div className="bg-white border-2 border-slate-200 rounded-3xl p-10 text-center text-sm text-slate-600 font-medium">
          No hay solicitudes de devolución o reembolso en este filtro.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReturnOrders.map((ord) => {
            const draft = returnDrafts[ord.id] || {
              return_status: ord.return_status,
              return_admin_note: ord.return_admin_note || '',
            };
            const evidences = parseOrderEvidences(ord, extraReturnRequestsByOrder);
            return (
              <div
                key={ord.id}
                className="bg-white border-2 border-[#123B5D]/20 rounded-3xl p-6 space-y-4 shadow-[0_4px_0_#123B5D]/15"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-100 pb-3">
                  <div className="flex items-center gap-3">
                    <OrderProductThumb
                      ord={ord}
                      products={products}
                      onPreview={onPreviewImage}
                    />
                    <div>
                      <span className="bg-[#F2C14E] text-[#123B5D] border border-[#123B5D]/25 text-xs font-black px-3 py-1 rounded-full">
                        {ord.order_code}
                      </span>
                      <span className="ml-2 font-extrabold text-sm text-slate-900">
                        {ord.product_name} ({formatCOP(ord.product_price)})
                      </span>
                    </div>
                  </div>
                  <span className="text-xs text-slate-700">
                    Comprador: <strong>{ord.buyer_email}</strong>
                  </span>
                </div>

                <div className="text-xs sm:text-sm space-y-1 bg-slate-50 border border-slate-200 text-slate-900 p-4 rounded-2xl">
                  <p>
                    <strong>Motivo del comprador:</strong>{' '}
                    {ord.return_reason || 'No indicado'}
                  </p>
                  {ord.return_notes && (
                    <p>
                      <strong>Detalle adicional:</strong> {ord.return_notes}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#E11D48]" /> Imágenes adjuntas (
                    {evidences.length})
                  </p>
                  {evidences.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">
                      Sin imágenes adjuntas en esta solicitud.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2.5">
                      {evidences.map((url, i) => (
                        <button
                          key={`${ord.id}_ev_${i}`}
                          type="button"
                          onClick={() => onPreviewImage?.(url)}
                          className="w-24 h-24 rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-100 hover:border-[#123B5D] hover:scale-105 transition"
                        >
                          <img
                            src={url}
                            alt={`Evidencia ${i + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Estado de la solicitud
                    </label>
                    <select
                      value={draft.return_status}
                      onChange={(e) =>
                        setReturnDrafts((prev) => ({
                          ...prev,
                          [ord.id]: { ...draft, return_status: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-slate-50 text-slate-900"
                    >
                      {RETURN_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Nota / respuesta para el comprador
                    </label>
                    <input
                      type="text"
                      value={draft.return_admin_note}
                      onChange={(e) =>
                        setReturnDrafts((prev) => ({
                          ...prev,
                          [ord.id]: { ...draft, return_admin_note: e.target.value },
                        }))
                      }
                      placeholder="Ej: Aprobada, revisaremos entrega..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-slate-50 text-slate-900"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSaveAndNotify(ord)}
                    className="py-2.5 px-4 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white font-extrabold text-xs shadow-[0_2px_0_#14532D] transition"
                  >
                    Guardar resolución y notificar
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
