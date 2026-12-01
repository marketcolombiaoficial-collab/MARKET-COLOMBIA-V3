import React from 'react';
import { Link } from 'react-router-dom';
import { Star, Truck, Globe, Store, PackageCheck, PackageX } from 'lucide-react';
import { formatCOP } from '../utils/formatCOP';

export default function ProductCard({ product, categoryName }) {
  const mainImage =
    product.images && product.images.length > 0
      ? product.images[0]
      : 'https://placehold.co/600x600/e2e8f0/123B5D?text=Market+Colombia';

  const isInStock = product.is_available && Number(product.stock_quantity) > 0;
  const rating = Number(product.rating_override || 5).toFixed(1);
  const isCol = product.shipping_type === 'Envío Col';

  return (
    <Link
      to={`/producto/${product.slug}`}
      className="group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all flex flex-col justify-between"
    >
      <div>
        <div className="relative aspect-square bg-slate-100 overflow-hidden">
          <img
            src={mainImage}
            alt={product.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />

          <span
            className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 shadow-sm ${
              isCol
                ? 'bg-emerald-600 text-white'
                : 'bg-[#123B5D] text-[#F2C14E]'
            }`}
          >
            {isCol ? <Truck className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
            {product.shipping_type} · Gratis
          </span>

          {!isInStock && (
            <span className="absolute top-2.5 right-2.5 bg-[#D94F4F] text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow">
              Agotado
            </span>
          )}
        </div>

        <div className="p-4">
          {categoryName && (
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {categoryName}
            </span>
          )}

          <h3 className="font-bold text-slate-900 text-sm sm:text-base line-clamp-2 mt-0.5 group-hover:text-[#123B5D]">
            {product.title}
          </h3>

          <div className="flex items-center gap-2 mt-2">
            <div className="flex items-center gap-0.5 text-amber-500">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span className="text-xs font-bold text-slate-700">{rating}</span>
            </div>
            {product.show_public_stats && Number(product.monthly_sales_count) > 0 && (
              <span className="text-[11px] text-slate-500">
                · +{product.monthly_sales_count} vendidos este mes
              </span>
            )}
          </div>

          <div className="mt-3">
            <p className="text-xl font-extrabold text-[#123B5D]">
              {formatCOP(product.price)}
            </p>
            <p className="text-[11px] text-emerald-700 font-medium">
              Precio fijo real · {product.shipping_type} gratis
            </p>
          </div>
        </div>
      </div>

      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1 truncate max-w-[60%]">
          <Store className="w-3.5 h-3.5 text-[#123B5D] shrink-0" />
          <span className="truncate">{product.seller_name || 'Market Colombia'}</span>
        </span>

        {isInStock ? (
          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
            <PackageCheck className="w-3.5 h-3.5" />
            {product.stock_quantity} disp.
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[#D94F4F] font-semibold">
            <PackageX className="w-3.5 h-3.5" />
            Sin stock
          </span>
        )}
      </div>
    </Link>
  );
}
