import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Trash2, X } from 'lucide-react';
import { formatCOP } from '../utils/formatCOP';
import {
  clearRecentlyVisitedProducts,
  getRecentlyVisitedProducts,
  removeVisitedProduct,
} from '../utils/recentlyVisited';

function safeGetVisited() {
  try {
    const list = getRecentlyVisitedProducts();
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export default function RecentlyVisitedSection({
  title = 'Vistos recientemente',
  limit = 8,
  refreshKey = 0,
}) {
  const [items, setItems] = useState(() => safeGetVisited());

  useEffect(() => {
    setItems(safeGetVisited());
  }, [refreshKey]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (!event?.key || event.key === 'mc_recently_visited_v1') {
        setItems(safeGetVisited());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  const visibleItems = items.slice(0, limit);

  const handleRemoveOne = (idOrSlug) => {
    try {
      const next = removeVisitedProduct(idOrSlug);
      setItems(Array.isArray(next) ? next : []);
    } catch {
      setItems([]);
    }
  };

  const handleClearAll = () => {
    try {
      clearRecentlyVisitedProducts();
    } catch {}
    setItems([]);
  };

  return (
    <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-[#123B5D]" />
          <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
            {items.length}
          </span>
        </div>

        <button
          type="button"
          onClick={handleClearAll}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#D94F4F] hover:underline"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Limpiar historial</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
        {visibleItems.map((item, idx) => {
          if (!item) return null;
          const slugOrId = item.slug || item.id || idx;
          const targetPath = `/producto/${encodeURIComponent(String(slugOrId))}`;
          const imgSrc =
            item.image || 'https://placehold.co/600x600/e2e8f0/123B5D?text=Market+Colombia';
          return (
            <div
              key={`${item.id ?? idx}-${item.slug ?? idx}`}
              className="group relative rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:shadow-sm transition overflow-hidden flex flex-col justify-between"
            >
              <button
                type="button"
                onClick={() => handleRemoveOne(item.id || item.slug)}
                aria-label={`Quitar ${item.title || 'producto'} del historial`}
                title="Quitar del historial"
                className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-white/90 border border-slate-200 text-slate-600 hover:text-[#D94F4F] flex items-center justify-center shadow-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <Link to={targetPath} className="block p-2.5 flex-1">
                <div className="aspect-square w-full rounded-xl bg-white border border-slate-200 overflow-hidden mb-2">
                  <img
                    src={imgSrc}
                    alt={item.title || 'Producto'}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                  {item.title || 'Producto'}
                </h3>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {item.seller_name || 'Market Colombia'}
                </p>
              </Link>

              <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-1">
                <span className="text-xs sm:text-sm font-extrabold text-[#123B5D]">
                  {formatCOP(Number(item.price) || 0)}
                </span>
                <Link
                  to={targetPath}
                  className="text-[11px] font-bold text-[#123B5D] hover:underline shrink-0"
                >
                  Ver
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
