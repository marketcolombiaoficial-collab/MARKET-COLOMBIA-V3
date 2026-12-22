import React, { useState, useMemo } from 'react';
import { Sparkles, ChevronDown, Search } from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import { playSoftSound } from '../../utils/uiSounds';
import { resolveOrderProductThumbnail } from '../../utils/adminHelpers';

export function MarketBox3D() {
  return (
    <div className="relative flex flex-col items-center justify-center py-5 select-none">
      <style>{`
        @keyframes mcBoxSpin3d {
          0% { transform: rotateX(-18deg) rotateY(0deg); }
          50% { transform: rotateX(-14deg) rotateY(180deg); }
          100% { transform: rotateX(-18deg) rotateY(360deg); }
        }
        @keyframes mcBoxFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-7px); }
        }
        .mc-box-stage {
          perspective: 900px;
          width: 124px;
          height: 124px;
          display: flex;
          align-items: center;
          justify-content: center;
          animation: mcBoxFloat 4s ease-in-out infinite;
        }
        .mc-box-cube {
          position: relative;
          width: 86px;
          height: 86px;
          transform-style: preserve-3d;
          animation: mcBoxSpin3d 9s linear infinite;
        }
        .mc-box-face {
          position: absolute;
          width: 86px;
          height: 86px;
          border: 1.5px solid rgba(242, 193, 78, 0.78);
          border-radius: 14px;
          background: linear-gradient(145deg, #0f253a 0%, #071320 100%);
          box-shadow: inset 0 0 18px rgba(56, 189, 248, 0.14);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          backface-visibility: visible;
        }
        .mc-box-tape {
          position: absolute;
          top: 0;
          bottom: 0;
          width: 14px;
          background: linear-gradient(180deg, #f5cf6e 0%, #c99220 100%);
          opacity: 0.9;
        }
        .mc-box-front  { transform: translateZ(43px); }
        .mc-box-back   { transform: rotateY(180deg) translateZ(43px); }
        .mc-box-right  { transform: rotateY(90deg) translateZ(43px); }
        .mc-box-left   { transform: rotateY(-90deg) translateZ(43px); }
        .mc-box-top    { transform: rotateX(90deg) translateZ(43px); }
        .mc-box-bottom { transform: rotateX(-90deg) translateZ(43px); }
      `}</style>

      <div className="pointer-events-none absolute w-40 h-40 rounded-full bg-sky-400/12 blur-3xl" />

      <div className="mc-box-stage relative z-10">
        <div className="mc-box-cube">
          <div className="mc-box-face mc-box-front">
            <span className="text-2xl font-black tracking-tight text-[#F2C14E]">MC</span>
            <span className="text-[8px] font-bold uppercase tracking-widest text-slate-300 mt-0.5">
              Market Col
            </span>
          </div>
          <div className="mc-box-face mc-box-back">
            <span className="text-2xl font-black tracking-tight text-[#F2C14E]">MC</span>
            <span className="text-[8px] font-bold uppercase tracking-widest text-slate-300 mt-0.5">
              Oficial
            </span>
          </div>
          <div className="mc-box-face mc-box-right">
            <div className="mc-box-tape" />
            <span className="relative z-10 text-[9px] font-black text-slate-950 bg-[#F2C14E] px-1.5 py-0.5 rounded">
              3D
            </span>
          </div>
          <div className="mc-box-face mc-box-left">
            <div className="mc-box-tape" />
            <span className="relative z-10 text-[9px] font-black text-slate-950 bg-[#F2C14E] px-1.5 py-0.5 rounded">
              COL
            </span>
          </div>
          <div className="mc-box-face mc-box-top">
            <div className="mc-box-tape" />
          </div>
          <div className="mc-box-face mc-box-bottom" />
        </div>
      </div>

      <div className="w-20 h-2.5 rounded-full bg-black/45 blur-md mt-2" />
      <p className="mt-2.5 text-sm font-black tracking-wide text-[#F2C14E]">
        MARKET COLOMBIA
      </p>
      <p className="text-[11px] text-slate-300">
        Zona de seguridad · Verificación en dos pasos
      </p>
    </div>
  );
}

export function ProductReviewHoloPicker({
  products = [],
  selectedId,
  onSelect,
  reviewsCountByProduct = {},
  onPreviewImage,
  label = 'Selector visual 3D de producto para reseña',
  badgeSuffix = 'res.',
  showEmptyOption = false,
  emptyLabel = 'Ningún producto seleccionado',
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const selectedProduct = useMemo(() => {
    if (!selectedId && showEmptyOption) return null;
    return (
      products.find((p) => p.id === selectedId) ||
      (showEmptyOption ? null : products[0]) ||
      null
    );
  }, [products, selectedId, showEmptyOption]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.title, p.seller_name, p.brand, p.shipping_type]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [products, query]);

  return (
    <div className="relative space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-extrabold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#F2C14E]" />
          {label}
        </label>
        <span className="text-[11px] font-semibold text-slate-400">
          {products.length} disponibles
        </span>
      </div>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full mc-holo-3d-card rounded-2xl p-3 flex items-center justify-between gap-3 text-left border border-slate-700/80 bg-slate-900/90 text-white hover:border-[#F2C14E]/70 transition"
      >
        {selectedProduct ? (
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-600/80 bg-slate-950 shrink-0">
              <img
                src={
                  selectedProduct.images?.[0] ||
                  'https://placehold.co/120x120/071929/F2C14E?text=MC'
                }
                alt={selectedProduct.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate text-white">
                {selectedProduct.title}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-[#F2C14E] text-slate-950 font-extrabold">
                  {formatCOP(selectedProduct.price)}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 font-medium truncate max-w-[170px]">
                  {selectedProduct.seller_name || 'Market Colombia Oficial'}
                </span>
                {reviewsCountByProduct[selectedProduct.id] !== undefined && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-200 font-semibold border border-sky-400/20">
                    {reviewsCountByProduct[selectedProduct.id]} {badgeSuffix}
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-300 font-medium">{emptyLabel}</span>
        )}
        <ChevronDown
          className={`w-4 h-4 text-[#F2C14E] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="rounded-2xl border border-slate-700 p-3 shadow-2xl space-y-2.5 bg-slate-950/95 text-white z-20">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar producto por nombre, vendedor o marca..."
              className="w-full rounded-xl bg-slate-900 border border-slate-700 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#F2C14E]"
            />
          </div>

          <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
            {showEmptyOption && (
              <div
                onClick={() => {
                  onSelect('');
                  setOpen(false);
                  playSoftSound('tap');
                }}
                className="cursor-pointer rounded-xl px-3 py-2 text-xs text-slate-300 hover:bg-slate-900 border border-transparent hover:border-slate-700"
              >
                {emptyLabel}
              </div>
            )}
            {filtered.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">
                No hay productos que coincidan con &ldquo;{query}&rdquo;.
              </p>
            ) : (
              filtered.map((p) => {
                const isSelected = p.id === selectedProduct?.id;
                const imgSrc =
                  p.images?.[0] ||
                  'https://placehold.co/120x120/071929/F2C14E?text=MC';
                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      onSelect(p.id);
                      setOpen(false);
                      playSoftSound('tap');
                    }}
                    className={`cursor-pointer rounded-xl p-2 flex items-center justify-between gap-2.5 border transition ${
                      isSelected
                        ? 'bg-slate-800 border-[#F2C14E]/80'
                        : 'bg-slate-900/60 border-slate-800 hover:bg-slate-800/80 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviewImage?.(imgSrc);
                        }}
                        className="w-10 h-10 rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-slate-950"
                      >
                        <img
                          src={imgSrc}
                          alt={p.title}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {p.title}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {p.seller_name} · {formatCOP(p.price)}
                        </p>
                      </div>
                    </div>
                    {reviewsCountByProduct[p.id] !== undefined && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-sky-200 border border-slate-700 shrink-0">
                        {reviewsCountByProduct[p.id]} {badgeSuffix}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function OrderProductThumb({ ord, products = [], onPreview, size = 'md' }) {
  const thumbUrl = resolveOrderProductThumbnail(ord, products);
  const sizeCls = size === 'sm' ? 'w-11 h-11' : 'w-14 h-14';
  return (
    <button
      type="button"
      onClick={() => onPreview?.(thumbUrl)}
      title="Ampliar miniatura del producto"
      className={`${sizeCls} relative rounded-2xl overflow-hidden border border-slate-600/80 bg-slate-950 shrink-0 hover:scale-105 hover:border-[#F2C14E] transition group`}
    >
      <img
        src={thumbUrl}
        alt={ord?.product_name || 'Producto Market Colombia'}
        className="w-full h-full object-cover"
      />
      <span className="pointer-events-none absolute inset-0 bg-slate-950/20 opacity-0 group-hover:opacity-100 transition" />
    </button>
  );
}

export function ClientPasswordCell({ passwordValue, updatedAt, activePin }) {
  const [askingPin, setAskingPin] = useState(false);
  const [pin, setPin] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');

  const handleOpenPin = () => {
    setPin('');
    setError('');
    setAskingPin(true);
  };

  const handleCheckPin = (e) => {
    e.preventDefault();
    if (pin.trim() === activePin) {
      setVisible(true);
      setAskingPin(false);
      setPin('');
      setError('');
    } else {
      setError('PIN incorrecto');
    }
  };

  const handleHide = () => {
    setVisible(false);
    setPin('');
    setError('');
  };

  return (
    <div className="space-y-1.5">
      {visible ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs sm:text-sm font-bold text-[#F2C14E] bg-slate-950/90 border border-amber-300/35 px-2.5 py-1 rounded-lg">
            {passwordValue || 'Sin clave registrada'}
          </span>
          <button
            type="button"
            onClick={handleHide}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
          >
            Ocultar
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-slate-400">••••••••</span>
          {!askingPin ? (
            <button
              type="button"
              onClick={handleOpenPin}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold"
            >
              Ver
            </button>
          ) : (
            <form onSubmit={handleCheckPin} className="flex flex-wrap items-center gap-1.5">
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN extra"
                className="w-24 px-2.5 py-1 text-xs border border-slate-600 rounded-lg bg-slate-950 text-white"
                autoFocus
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => {
                  setAskingPin(false);
                  setPin('');
                  setError('');
                }}
                className="px-2.5 py-1 rounded-lg text-slate-400 hover:text-white text-xs"
              >
                Cancelar
              </button>
              {error && <span className="text-xs font-bold text-rose-300">{error}</span>}
            </form>
          )}
        </div>
      )}

      {updatedAt && (
        <p className="text-[11px] text-slate-400">
          Última actualización de clave: {new Date(updatedAt).toLocaleString('es-CO')}
        </p>
      )}
    </div>
  );
}
