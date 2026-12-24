import React, { useState, useMemo, useDeferredValue, useEffect } from 'react';
import { SlidersHorizontal, ArrowUpDown, ShieldCheck, X } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import RecentlyVisitedSection from '../components/RecentlyVisitedSection';
import { playSoftSound } from '../utils/uiSounds';

const INITIAL_VISIBLE_PRODUCTS = 24;

function cleanStoreText(text = '') {
  return String(text || '')
    .replace(/env[ií]o\s*col\s*(y\s*)?/gi, '')
    .replace(/env[ií]o\s*international\s*(y\s*)?/gi, '')
    .replace(/\bgratis\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .trim();
}

function FiltersContent({
  selectedCategory,
  setSelectedCategory,
  onlyAvailable,
  setOnlyAvailable,
  minPrice,
  setMinPrice,
  maxPrice,
  setMaxPrice,
  categories,
  onClearFilters,
}) {
  const safeCategories = Array.isArray(categories) ? categories : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-extrabold text-slate-900 text-sm uppercase tracking-wider flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#123B5D]" />
          Filtros
        </h2>
        <button
          type="button"
          onClick={() => {
            playSoftSound('tap');
            onClearFilters();
          }}
          className="text-xs font-semibold text-[#D94F4F] hover:underline"
        >
          Limpiar todo
        </button>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-2">Categoría</label>
        <select
          value={selectedCategory}
          onChange={(e) => {
            playSoftSound('tap');
            setSelectedCategory(e.target.value);
          }}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#123B5D]"
        >
          <option value="all">Todas las categorías</option>
          {safeCategories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-2">Disponibilidad</label>
        <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyAvailable}
            onChange={(e) => {
              playSoftSound('tap');
              setOnlyAvailable(e.target.checked);
            }}
            className="rounded accent-[#123B5D]"
          />
          <span>Solo productos disponibles</span>
        </label>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-2">
          Rango de precio (COP)
        </label>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Mínimo"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#123B5D]"
          />
          <input
            type="number"
            min="0"
            placeholder="Máximo"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#123B5D]"
          />
        </div>
      </div>
    </div>
  );
}

export default function HomePage({
  products = [],
  categories = [],
  loading = false,
  searchQuery = '',
  setSearchQuery = () => {},
  storeSettings = {},
  user = null,
}) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_PRODUCTS);

  const safeProducts = Array.isArray(products) ? products : [];
  const safeCategories = Array.isArray(categories) ? categories : [];
  const deferredSearch = useDeferredValue(String(searchQuery || '').trim().toLowerCase());

  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_PRODUCTS);
  }, [deferredSearch, selectedCategory, onlyAvailable, minPrice, maxPrice, sortBy]);

  const categoryMap = useMemo(() => {
    const map = {};
    safeCategories.forEach((c) => {
      if (c && c.id !== undefined) {
        map[c.id] = c.name;
      }
    });
    return map;
  }, [safeCategories]);

  const filteredProducts = useMemo(() => {
    const minVal = minPrice !== '' ? Number(minPrice) : null;
    const maxVal = maxPrice !== '' ? Number(maxPrice) : null;

    return safeProducts
      .filter((p) => p && p.status === 'published')
      .filter((p) => {
        if (deferredSearch) {
          const inTitle = (p.title || '').toLowerCase().includes(deferredSearch);
          const inSeller = (p.seller_name || '').toLowerCase().includes(deferredSearch);
          const inBrand = (p.brand || '').toLowerCase().includes(deferredSearch);
          const inDesc = (p.short_description || '').toLowerCase().includes(deferredSearch);
          const inCat = (categoryMap[p.category_id] || '').toLowerCase().includes(deferredSearch);
          if (!inTitle && !inSeller && !inBrand && !inDesc && !inCat) return false;
        }
        if (selectedCategory !== 'all' && String(p.category_id) !== String(selectedCategory)) {
          return false;
        }
        if (onlyAvailable && (!p.is_available || Number(p.stock_quantity) <= 0)) {
          return false;
        }
        if (minVal !== null && Number(p.price) < minVal) {
          return false;
        }
        if (maxVal !== null && Number(p.price) > maxVal) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return Number(a.price || 0) - Number(b.price || 0);
        if (sortBy === 'price_desc') return Number(b.price || 0) - Number(a.price || 0);
        const timeA = a?.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b?.created_at ? new Date(b.created_at).getTime() : 0;
        return timeB - timeA;
      });
  }, [
    safeProducts,
    deferredSearch,
    selectedCategory,
    onlyAvailable,
    minPrice,
    maxPrice,
    sortBy,
    categoryMap,
  ]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleLimit),
    [filteredProducts, visibleLimit]
  );

  const clearFilters = () => {
    setSelectedCategory('all');
    setOnlyAvailable(false);
    setMinPrice('');
    setMaxPrice('');
    setSearchQuery('');
    setSortBy('newest');
    setVisibleLimit(INITIAL_VISIBLE_PRODUCTS);
  };

  const sharedFilterProps = {
    selectedCategory,
    setSelectedCategory,
    onlyAvailable,
    setOnlyAvailable,
    minPrice,
    setMinPrice,
    maxPrice,
    setMaxPrice,
    categories: safeCategories,
    onClearFilters: clearFilters,
  };

  const sloganText = cleanStoreText(
    storeSettings?.slogan || 'De Colombia para todo el mundo.'
  );
  const heroTitleText = cleanStoreText(
    storeSettings?.hero_title ||
      'Compra directo, seguro y a precios reales en toda Colombia'
  );
  const heroSubtitleText = cleanStoreText(
    storeSettings?.hero_subtitle ||
      'Catálogo seleccionado con precios claros en COP. Sin descuentos falsos ni precios inflados.'
  );

  return (
    <div>
      <section className="bg-gradient-to-r from-[#123B5D] via-[#174b75] to-[#0C2942] text-white">
        <div className="max-w-7xl mx-auto px-4 py-8 md:py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <span className="inline-block bg-[#F2C14E] text-[#123B5D] text-xs font-extrabold px-3 py-1 rounded-full uppercase tracking-wide mb-3">
              {sloganText}
            </span>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold leading-tight">
              {heroTitleText}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 mt-2.5">
              {heroSubtitleText}
            </p>
          </div>

          <div className="w-full md:w-auto shrink-0">
            <div className="bg-white/10 backdrop-blur px-4 py-3 rounded-xl flex items-center gap-2.5 text-xs">
              <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0" />
              <span>
                <strong>Precios fijos</strong> en COP reales
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playSoftSound('tap');
                setMobileFiltersOpen(true);
              }}
              className="lg:hidden inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-3.5 py-2 rounded-xl"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filtrar
            </button>
            <p className="text-sm text-slate-600">
              Mostrando <strong className="text-slate-900">{visibleProducts.length}</strong> de{' '}
              <strong className="text-slate-900">{filteredProducts.length}</strong>{' '}
              {filteredProducts.length === 1 ? 'producto' : 'productos'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-slate-500" />
            <label htmlFor="sort" className="text-xs font-semibold text-slate-600 hidden sm:inline">
              Ordenar por:
            </label>
            <select
              id="sort"
              value={sortBy}
              onChange={(e) => {
                playSoftSound('tap');
                setSortBy(e.target.value);
              }}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs sm:text-sm bg-white font-medium focus:outline-none focus:border-[#123B5D]"
            >
              <option value="newest">Más recientes</option>
              <option value="price_asc">Menor precio</option>
              <option value="price_desc">Mayor precio</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <aside className="hidden lg:block bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-fit sticky top-32">
            <FiltersContent {...sharedFilterProps} />
          </aside>

          {mobileFiltersOpen && (
            <div className="fixed inset-0 z-50 bg-black/50 flex justify-end lg:hidden">
              <div className="bg-white w-80 max-w-full h-full p-5 overflow-y-auto shadow-2xl">
                <div className="flex items-center justify-between pb-3 mb-4 border-b">
                  <span className="font-extrabold text-[#123B5D]">Filtrar catálogo</span>
                  <button
                    type="button"
                    onClick={() => {
                      playSoftSound('tap');
                      setMobileFiltersOpen(false);
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <FiltersContent {...sharedFilterProps} />
                <button
                  type="button"
                  onClick={() => {
                    playSoftSound('tap');
                    setMobileFiltersOpen(false);
                  }}
                  className="w-full mt-6 bg-[#123B5D] text-white font-bold py-2.5 rounded-xl text-sm"
                >
                  Ver {filteredProducts.length} resultados
                </button>
              </div>
            </div>
          )}

          <div className="lg:col-span-3">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="bg-white rounded-2xl border border-slate-200 h-80 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                <p className="text-lg font-bold text-slate-800">
                  No encontramos productos con esos filtros
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  Prueba cambiando la categoría, el rango de precio o limpiando la búsqueda.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playSoftSound('tap');
                    clearFilters();
                  }}
                  className="mt-4 bg-[#123B5D] text-white text-sm font-bold px-5 py-2.5 rounded-xl hover:bg-[#0C2942]"
                >
                  Mostrar todos los productos
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                  {visibleProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      categoryName={categoryMap[product.category_id]}
                      storeSettings={storeSettings}
                      user={user}
                    />
                  ))}
                </div>

                {visibleLimit < filteredProducts.length && (
                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        playSoftSound('tap');
                        setVisibleLimit((prev) => prev + INITIAL_VISIBLE_PRODUCTS);
                      }}
                      className="px-6 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-[#123B5D] text-sm font-extrabold text-[#123B5D] shadow-sm"
                    >
                      Cargar más ({filteredProducts.length - visibleLimit} restantes)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="mt-10 pb-4">
          <RecentlyVisitedSection />
        </div>
      </section>
    </div>
  );
}
