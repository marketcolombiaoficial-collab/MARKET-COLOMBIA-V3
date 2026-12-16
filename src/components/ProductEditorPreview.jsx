import React from 'react';
import CustomProductBadge from './CustomProductBadge';
import { formatCOP } from '../utils/formatCOP';

export default function ProductEditorPreview({ draftProduct, categoryName }) {
  const previewImage =
    Array.isArray(draftProduct?.images) && draftProduct.images.length > 0
      ? draftProduct.images[0]
      : 'https://placehold.co/600x600/e2e8f0/123B5D?text=Vista+Previa';

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[#123B5D]">
          Vista previa antes de guardar / publicar
        </span>
        <span className="text-[11px] text-slate-500">
          Estado: {draftProduct?.status || 'draft'}
        </span>
      </div>

      <div className="max-w-xs bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="relative aspect-square bg-slate-100 overflow-hidden">
          <img
            src={previewImage}
            alt={draftProduct?.title || 'Vista previa del producto'}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-2.5 left-2.5">
            <CustomProductBadge
              text={draftProduct?.custom_badge_text}
              bgColor={draftProduct?.custom_badge_bg || '#123B5D'}
              textColor={draftProduct?.custom_badge_color || '#FFFFFF'}
              glow={draftProduct?.custom_badge_glow || 'soft'}
            />
          </div>
        </div>

        <div className="p-3.5 space-y-1.5">
          {categoryName && (
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {categoryName}
            </p>
          )}
          <h4 className="font-bold text-slate-900 text-sm line-clamp-2">
            {draftProduct?.title || 'Título del producto'}
          </h4>
          <p className="text-lg font-extrabold text-[#123B5D]">
            {formatCOP(Number(draftProduct?.price) || 0)}
          </p>
        </div>
      </div>
    </div>
  );
}
