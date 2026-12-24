import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Star, Store, PackageCheck, PackageX, Heart } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import CustomProductBadge from './CustomProductBadge';
import ProductPriceBadge from './ProductPriceBadge';

const FAVORITES_CACHE_TTL_MS = 2 * 60 * 1000;
const favMemoryCache = new Map();

function readFavoritesCache(email) {
  if (!email) return null;
  const mem = favMemoryCache.get(email);
  if (mem && Date.now() - mem.ts <= FAVORITES_CACHE_TTL_MS) {
    return mem.ids;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`mc_favs_v1_${email}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number' || !Array.isArray(parsed.ids)) return null;
    if (Date.now() - parsed.ts > FAVORITES_CACHE_TTL_MS) return null;
    const set = new Set(parsed.ids.map(String));
    favMemoryCache.set(email, { ts: parsed.ts, ids: set });
    return set;
  } catch {
    return null;
  }
}

function writeFavoritesCache(email, idsSet) {
  if (!email) return;
  const ids = Array.from(idsSet).map(String);
  const ts = Date.now();
  favMemoryCache.set(email, { ts, ids: new Set(ids) });
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`mc_favs_v1_${email}`, JSON.stringify({ ts, ids }));
  } catch {}
}

export default function ProductCard({ product, categoryName, user }) {
  const [isFavorite, setIsFavorite] = useState(false);
  const [togglingFav, setTogglingFav] = useState(false);
  const [resolvedEmail, setResolvedEmail] = useState(user?.email?.toLowerCase() || '');

  const productId = product?.id;
  const productSlug = product?.slug || productId;

  const mainImage =
    Array.isArray(product?.images) && product.images.length > 0
      ? product.images[0]
      : 'https://placehold.co/600x600/e2e8f0/123B5D?text=Market+Colombia';

  const isInStock = Boolean(product?.is_available) && Number(product?.stock_quantity) > 0;
  const rating = Number(product?.rating_override || 5).toFixed(1);

  useEffect(() => {
    let active = true;
    async function syncEmail() {
      if (user?.email) {
        if (active) setResolvedEmail(user.email.toLowerCase());
        return;
      }
      try {
        const { data } = await supabase.auth.getSession();
        const sessionEmail = data?.session?.user?.email?.toLowerCase() || '';
        if (active) setResolvedEmail(sessionEmail);
      } catch {}
    }
    syncEmail();
    return () => {
      active = false;
    };
  }, [user?.email]);

  useEffect(() => {
    let active = true;
    async function checkFavorite() {
      if (!resolvedEmail || !productId) {
        if (active) setIsFavorite(false);
        return;
      }

      const cachedIds = readFavoritesCache(resolvedEmail);
      if (cachedIds) {
        if (active) setIsFavorite(cachedIds.has(String(productId)));
        return;
      }

      try {
        const { data } = await supabase
          .from('buyer_favorites')
          .select('product_id')
          .ilike('buyer_email', resolvedEmail);

        const nextSet = new Set((data || []).map((row) => String(row.product_id)));
        writeFavoritesCache(resolvedEmail, nextSet);
        if (active) setIsFavorite(nextSet.has(String(productId)));
      } catch {
        if (active) setIsFavorite(false);
      }
    }
    checkFavorite();
    return () => {
      active = false;
    };
  }, [resolvedEmail, productId]);

  if (!product) return null;

  const handleToggleFavorite = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    let emailToUse = resolvedEmail;
    if (!emailToUse) {
      try {
        const { data } = await supabase.auth.getSession();
        emailToUse = data?.session?.user?.email?.toLowerCase() || '';
        if (emailToUse) setResolvedEmail(emailToUse);
      } catch {}
    }

    if (!emailToUse) {
      alert('Inicia sesión en Mi Perfil para guardar productos en favoritos.');
      return;
    }

    if (togglingFav || !productId) return;
    setTogglingFav(true);

    try {
      const currentSet = readFavoritesCache(emailToUse) || new Set();
      if (isFavorite) {
        await supabase
          .from('buyer_favorites')
          .delete()
          .ilike('buyer_email', emailToUse)
          .eq('product_id', productId);
        currentSet.delete(String(productId));
        writeFavoritesCache(emailToUse, currentSet);
        setIsFavorite(false);
      } else {
        await supabase.from('buyer_favorites').insert([
          {
            buyer_email: emailToUse,
            product_id: productId,
          },
        ]);
        currentSet.add(String(productId));
        writeFavoritesCache(emailToUse, currentSet);
        setIsFavorite(true);
      }
    } catch {}

    setTogglingFav(false);
  };

  return (
    <Link
      to={`/producto/${productSlug}`}
      className="group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all flex flex-col justify-between"
    >
      <div>
        <div className="relative aspect-square bg-slate-100 overflow-hidden">
          <img
            src={mainImage}
            alt={product.title || 'Producto'}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            decoding="async"
          />

          <div className="absolute top-2.5 left-2.5 max-w-[75%]">
            <CustomProductBadge
              text={product.custom_badge_text}
              bgColor={product.custom_badge_bg || '#123B5D'}
              textColor={product.custom_badge_color || '#FFFFFF'}
              glow={product.custom_badge_glow || 'soft'}
            />
          </div>

          <button
            type="button"
            onClick={handleToggleFavorite}
            title={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
            className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center shadow transition ${
              isFavorite
                ? 'bg-[#D94F4F] text-white'
                : 'bg-white/90 text-slate-700 hover:bg-white hover:text-[#D94F4F]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>

          {!isInStock && (
            <span className="absolute bottom-2.5 right-2.5 bg-[#D94F4F] text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow">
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
            {product.title || 'Producto'}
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
            <ProductPriceBadge product={product} />
          </div>
          <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
            Precio fijo real
          </p>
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
