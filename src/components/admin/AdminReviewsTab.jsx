import React from 'react';
import {
  Star,
  Camera,
  Paperclip,
  Link2,
  Edit3,
  Trash2,
  ExternalLink,
  FileText,
} from 'lucide-react';
import { playSoftSound } from '../../utils/uiSounds';
import { parseReviewAttachments } from '../../utils/adminHelpers';
import { ProductReviewHoloPicker, OrderProductThumb } from './AdminSharedWidgets';

export default function AdminReviewsTab({
  products = [],
  reviewProductId = '',
  setReviewProductId,
  reviewsCountByProduct = {},
  productReviewsList = [],
  editingReviewId = null,
  reviewAuthor = '',
  setReviewAuthor,
  reviewRating = 5,
  setReviewRating,
  reviewBadge = 'Compra verificada',
  setReviewBadge,
  reviewDate = '',
  setReviewDate,
  reviewComment = '',
  setReviewComment,
  reviewExtraLink = '',
  setReviewExtraLink,
  uploadingReviewFiles = false,
  savingReview = false,
  onResetReviewForm,
  onSaveReview,
  onAdminReviewUpload,
  onAddAdminReviewLink,
  onStartEditReview,
  onDeleteReview,
  onPreviewImage,
  onNotifyEvent,
}) {
  const activeReviewProduct = products.find((p) => p.id === reviewProductId);

  const handleSubmitWithNotify = async (e) => {
    await onSaveReview?.(e);
    if (typeof onNotifyEvent === 'function' && activeReviewProduct) {
      const img = activeReviewProduct?.images?.[0] || '';
      onNotifyEvent({
        dedupId: `admin_review_${activeReviewProduct.id}_${Date.now()}`,
        category: 'reviews',
        groupKey: `reviews_${activeReviewProduct.id}`,
        recipient_email: 'marketcolombia.oficial@gmail.com',
        audience: 'admin',
        title: `Reseña ${editingReviewId ? 'editada' : 'publicada'} · ${reviewRating} ★`,
        body: `${reviewAuthor || 'Admin'} en ${activeReviewProduct.title}`,
        image_url: img,
        target_url: `/producto/${activeReviewProduct.slug || activeReviewProduct.id}`,
      });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <form
        onSubmit={handleSubmitWithNotify}
        className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-4 h-fit"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h2 className="text-lg font-extrabold text-white">
            {editingReviewId ? 'Editar reseña existente' : 'Agregar y moderar reseñas'}
          </h2>
          {editingReviewId && (
            <button
              type="button"
              onClick={onResetReviewForm}
              className="text-xs text-rose-300 font-bold hover:underline"
            >
              Cancelar edición
            </button>
          )}
        </div>

        <ProductReviewHoloPicker
          products={products}
          selectedId={reviewProductId}
          onSelect={setReviewProductId}
          reviewsCountByProduct={reviewsCountByProduct}
          onPreviewImage={onPreviewImage}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1">
              Comprador *
            </label>
            <input
              type="text"
              required
              value={reviewAuthor}
              onChange={(e) => setReviewAuthor(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1">
              Calificación
            </label>
            <div className="flex items-center gap-1 rounded-xl border border-slate-700 px-2.5 py-2 bg-slate-900">
              {[1, 2, 3, 4, 5].map((starVal) => (
                <button
                  key={starVal}
                  type="button"
                  onClick={() => {
                    setReviewRating(starVal);
                    playSoftSound('tap');
                  }}
                >
                  <Star
                    className={`w-4 h-4 ${
                      starVal <= Number(reviewRating)
                        ? 'fill-[#F2C14E] text-[#F2C14E]'
                        : 'text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1">Etiqueta</label>
            <select
              value={reviewBadge}
              onChange={(e) => setReviewBadge(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            >
              <option value="Compra verificada">Compra verificada</option>
              <option value="Compra verificada · Devolución">
                Compra verificada · Devolución
              </option>
            </select>
          </div>
        </div>

        <input
          type="date"
          value={reviewDate}
          onChange={(e) => setReviewDate(e.target.value)}
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
        />

        <textarea
          rows="3"
          required
          placeholder="Comentario *"
          value={reviewComment}
          onChange={(e) => setReviewComment(e.target.value)}
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
        />

        <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              <span>{uploadingReviewFiles ? 'Subiendo...' : 'Fotos'}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => onAdminReviewUpload(e, true)}
                className="hidden"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer">
              <Paperclip className="w-3.5 h-3.5" />
              <span>Otros archivos</span>
              <input
                type="file"
                multiple
                onChange={(e) => onAdminReviewUpload(e, false)}
                className="hidden"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="url"
              placeholder="Enlace de referencia (opcional)"
              value={reviewExtraLink}
              onChange={(e) => setReviewExtraLink(e.target.value)}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={onAddAdminReviewLink}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-white"
            >
              <Link2 className="w-3.5 h-3.5" /> Añadir
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingReview}
          className="w-full py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm"
        >
          {savingReview
            ? 'Guardando reseña...'
            : editingReviewId
            ? 'Guardar cambios de la reseña'
            : 'Publicar reseña'}
        </button>
      </form>

      <div className="space-y-3">
        <div className="mc-holo-panel flex items-center gap-3 rounded-2xl p-3">
          <OrderProductThumb
            ord={{
              product_id: activeReviewProduct?.id,
              product_name: activeReviewProduct?.title,
              product_image: activeReviewProduct?.images?.[0],
            }}
            products={products}
            onPreview={onPreviewImage}
            size="sm"
          />
          <h2 className="text-lg font-extrabold text-white">
            Reseñas de {activeReviewProduct?.title || 'producto'} ({productReviewsList.length})
          </h2>
        </div>

        {productReviewsList.map((r) => {
          const atts = parseReviewAttachments(r);
          const isBeingEdited = editingReviewId === r.id;
          return (
            <div
              key={r.id}
              className={`mc-holo-panel mc-holo-3d-card rounded-2xl p-4 flex items-start justify-between gap-3 ${
                isBeingEdited ? 'ring-2 ring-[#F2C14E]' : ''
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-sm text-white">
                    {r.author_name} · {r.rating} ★ ({r.review_date})
                  </p>
                  {r.badge_label && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200 border border-emerald-500/35">
                      {r.badge_label}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300">{r.comment}</p>
                {atts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {atts.map((att, idx) =>
                      att.type === 'image' ? (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onPreviewImage?.(att.url)}
                          className="w-12 h-12 rounded-lg overflow-hidden border border-slate-700 bg-slate-950"
                        >
                          <img
                            src={att.url}
                            alt={att.name}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <a
                          key={idx}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-200 bg-slate-800 px-2 py-1 rounded-lg"
                        >
                          {att.type === 'link' ? (
                            <ExternalLink className="w-3 h-3" />
                          ) : (
                            <FileText className="w-3 h-3" />
                          )}
                          <span className="truncate max-w-[140px]">{att.name}</span>
                        </a>
                      )
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onStartEditReview(r)}
                  className="p-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteReview(r.id)}
                  className="p-1.5 rounded-lg bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
