import React, { useEffect, useRef } from 'react';
import { RotateCcw, Wallet, Search, ImagePlus, XCircle } from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';

export default function ProfileReturnsTab({
  orders = [],
  products = [],
  requestKind,
  setRequestKind,
  returnReasons = [],
  refundReasons = [],
  returnOrderId,
  setReturnOrderId,
  returnReason,
  setReturnReason,
  returnNotes,
  setReturnNotes,
  returnSearch,
  setReturnSearch,
  selectableRequestOrders = [],
  selectedReturnOrder,
  requestHistoryOrders = [],
  evidenceFiles = [],
  setEvidenceFiles,
  submittingReturn = false,
  onSubmitReturn,
  onEvidenceError,
  parseEvidenceList,
}) {
  const evidenceInputRef = useRef(null);
  const latestFilesRef = useRef([]);

  useEffect(() => {
    latestFilesRef.current = evidenceFiles;
  }, [evidenceFiles]);

  // Libera object URLs al desmontar para evitar fugas de memoria en el navegador
  useEffect(() => {
    return () => {
      for (const item of latestFilesRef.current) {
        if (item?.previewUrl && String(item.previewUrl).startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
    };
  }, []);

  const handleEvidenceFilesChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length !== files.length && typeof onEvidenceError === 'function') {
      onEvidenceError('Solo se admiten archivos de imagen (JPG, PNG, WEBP) como evidencia.');
    }

    setEvidenceFiles((prev) => {
      const remainingSlots = Math.max(0, 6 - prev.length);
      const accepted = imageFiles.slice(0, remainingSlots).map((file, idx) => ({
        id: `${Date.now()}_${idx}_${file.name}`,
        name: file.name,
        previewUrl: URL.createObjectURL(file),
        file,
      }));
      return [...prev, ...accepted];
    });

    if (evidenceInputRef.current) evidenceInputRef.current.value = '';
  };

  const handleRemoveEvidence = (id) => {
    setEvidenceFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl && String(target.previewUrl).startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <form
        onSubmit={onSubmitReturn}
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
            Seleccionado: {selectedReturnOrder.order_code} · {selectedReturnOrder.product_name} (
            {selectedReturnOrder.status})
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
            {(requestKind === 'return' ? returnReasons : refundReasons).map((r) => (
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
            const evidences = typeof parseEvidenceList === 'function' ? parseEvidenceList(o) : [];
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
  );
}
