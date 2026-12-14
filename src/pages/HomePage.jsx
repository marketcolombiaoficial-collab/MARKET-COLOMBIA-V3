import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, SlidersHorizontal, Star } from 'lucide-react';
import { formatCOP } from '../utils/formatCOP';
import { playSoftSound } from '../utils/uiSounds';
import SoundSettingsPanel from '../components/SoundSettingsPanel';

export default function HomePage({ products = [], categories = [], storeSettings = null }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [sortBy, setSortBy] = useState('featured');

  const visibleProducts = useMemo(() => {
    const published = (products || []).filter(
      (p) => !p.status || p.status === 'published'
    );

    const filtered = published.filter((p) => {
      const matchesCat =
        selectedCategory === 'all' || String(p.category_id) === String(selectedCategory);

      const inStock =
        (p.is_available === undefined || Boolean(p.is_available)) &&
        (p.stock_quantity === undefined || Number(p.stock_quantity) > 0);
      const matchesStock = !onlyInStock || inStock;

      const term = searchTerm.trim().toLowerCase();
      const matchesText =
        !term ||
        String(p.title || '').toLowerCase().includes(term) ||
        String(p.brand || '').toLowerCase().includes(term) ||
        String(p.seller_name || '').toLowerCase().includes(term);

      return matchesCat && matchesStock && matchesText;
    });

    if (sortBy === 'price-asc') {
      return [...filtered].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    }
    if (sortBy === 'price-desc') {
      return [...filtered].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    }
    return filtered;
  }, [products, selectedCategory, onlyInStock, searchTerm, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      <section className="bg-[#123B5D] text-white rounded-3xl p-6 sm:p-8 shadow-sm">
        <span className="text-xs uppercase tracking-wider text-[#F2C14E] font-extrabold">
          {storeSettings?.store_name || 'Market Colombia'}
        </span>
        <h1 className="text-2xl sm:text-4xl font-black mt-1">
          {storeSettings?.hero_title ||
            storeSettings?.slogan ||
            'De Colombia para todo el mundo.'}
        </h1>
        <p className="text-sm text-slate-200 mt-2">
          {storeSettings?.hero_subtitle ||
            storeSettings?.sub_slogan ||
            'Buenos precios, productos reales.'}
        </p>
      </section>

      {/* Panel de sonidos en la vista del comprador / catálogo */}
      <SoundSettingsPanel compact />

      {/* Barra de búsqueda y filtros */}
      <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar producto, marca o vendedor..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                playSoftSound('tap');
              }}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#123B5D] shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                playSoftSound('tap');
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white font-semibold"
            >
              <option value="all">Todas las categorías</option>
              {(categories || []).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                playSoftSound('tap');
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white font-semibold"
            >
              <option value="featured">Ordenar: Destacados</option>
              <option value="price-asc">Precio: Menor a mayor</option>
              <option value="price-desc">Precio: Mayor a menor</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyInStock}
              onChange={(e) => {
                setOnlyInStock(e.target.checked);
                playSoftSound('tap');
              }}
            />
            <span>Solo productos disponibles en stock</span>
          </label>

          <span className="text-xs font-bold text-slate-500">
            Mostrando {visibleProducts.length}{' '}
            {visibleProducts.length === 1 ? 'producto' : 'productos'}
          </span>
        </div>
      </section>

      {/* Catálogo de productos */}
      <section>
        {visibleProducts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No encontramos productos con esos filtros.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {visibleProducts.map((prod) => {
              const imgSrc =
                (Array.isArray(prod.images) && prod.images[0]) ||
                'https://placehold.co/400x400/e2e8f0/123B5D?text=Market+Colombia';
              const rating = Number(prod.rating_override || 5).toFixed(1);

              return (
                <Link
                  key={prod.id}
                  to={`/producto/${prod.slug}`}
                  onClick={() => playSoftSound('tap')}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-[#123B5D] p-3.5 shadow-sm transition flex flex-col justify-between group"
                >
                  <div>
                    <div className="aspect-square rounded-xl bg-slate-100 overflow-hidden mb-3">
                      <img
                        src={imgSrc}
                        alt={prod.title}
                        className="w-full h-full object-contain group-hover:scale-105 transition"
                      />
                    </div>
                    <h2 className="font-bold text-sm text-slate-900 line-clamp-2">
                      {prod.title}
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-1 truncate">
                      {prod.seller_name || 'Market Colombia Oficial'}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="font-black text-sm sm:text-base text-[#123B5D]">
                      {formatCOP(prod.price)}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-600">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {rating}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
