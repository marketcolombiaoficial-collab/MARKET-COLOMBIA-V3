import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Trash2, MapPin, CreditCard } from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import {
  SHIPPING_TIERS,
  ProfileCartSummary,
  calculateMarketShippingCost,
} from '../../utils/CRCShippingCalculator';

function resolveMatchedProduct(products, item) {
  const targetId = String(item?.product_id ?? item?.productId ?? '').trim();
  const targetSlug = String(item?.slug ?? '').trim();
  return (products || []).find((p) => {
    const pid = String(p?.id ?? p?.product_id ?? '').trim();
    if (targetId && pid && pid === targetId) return true;
    if (targetSlug && p?.slug && String(p.slug) === targetSlug) return true;
    return false;
  });
}

function isItemUnavailable(prod) {
  if (!prod) return false;
  if (prod.is_active === false || prod.active === false) return true;
  if (prod.stock !== undefined && prod.stock !== null && prod.stock !== '') {
    const stockNum = Number(prod.stock);
    if (Number.isFinite(stockNum) && stockNum <= 0) return true;
  }
  return false;
}

export default function ProfileCartTab({
  cartItems = [],
  products = [],
  savedAddresses = [],
  shippingType = 'Envío Col',
  onChangeShippingType,
  shippingTier = 'Estándar',
  onChangeShippingTier,
  cartError = '',
  placingCartOrder = false,
  checkoutAddress = '',
  setCheckoutAddress,
  checkoutPayment = 'Contraentrega',
  setCheckoutPayment,
  checkoutNotes = '',
  setCheckoutNotes,
  cardDetails = { number: '', expiry: '', cvv: '', holder: '', saveToProfile: true },
  setCardDetails,
  onClearCart,
  onRemoveUnavailableCartItems,
  onUpdateCartQty,
  onRemoveCartItem,
  onCheckoutCart,
}) {
  const [selectedAddrId, setSelectedAddrId] = useState('');

  const hasUnavailableItems = cartItems.some((item) =>
    isItemUnavailable(resolveMatchedProduct(products, item))
  );

  const effectiveSubtotal = cartItems.reduce((acc, item) => {
    const prod = resolveMatchedProduct(products, item);
    if (isItemUnavailable(prod)) return acc;
    const unit = Number(item.product_price ?? prod?.price ?? 0) || 0;
    const qty = Math.max(1, Number(item.quantity) || 1);
    return acc + unit * qty;
  }, 0);

  const normalizedPayment = checkoutPayment === 'Tarjeta' ? 'Tarjeta' : 'Contraentrega';
  const shipQuote = calculateMarketShippingCost(
    effectiveSubtotal,
    shippingType,
    shippingTier
  );
  const effectiveTotal = effectiveSubtotal + shipQuote.cost;

  const handleSelectSavedAddress = (addrId) => {
    setSelectedAddrId(addrId);
    const found = (savedAddresses || []).find((a) => String(a.id) === String(addrId));
    if (!found) return;
    const formatted = found.city_department
      ? `${found.address_line} (${found.city_department})`
      : found.address_line;
    setCheckoutAddress(formatted);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-slate-900">
          Mi carrito ({cartItems.length})
        </h2>
        {cartItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {hasUnavailableItems && typeof onRemoveUnavailableCartItems === 'function' && (
              <button
                type="button"
                onClick={onRemoveUnavailableCartItems}
                className="text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-xl"
              >
                Quitar agotados
              </button>
            )}
            <button
              type="button"
              onClick={onClearCart}
              className="text-xs font-bold text-[#D94F4F] hover:underline"
            >
              Vaciar carrito
            </button>
          </div>
        )}
      </div>

      {cartError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl px-4 py-3 text-xs font-bold">
          {cartError}
        </div>
      )}

      {cartItems.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-slate-600 font-semibold">Tu carrito está vacío.</p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
          >
            Ir al catálogo
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            {cartItems.map((item) => {
              const prod = resolveMatchedProduct(products, item);
              const hasStockNumber =
                prod && prod.stock !== undefined && prod.stock !== null && prod.stock !== '';
              const stock = hasStockNumber ? Number(prod.stock) : 99;
              const unavailable = isItemUnavailable(prod);
              const unitPrice = Number(item.product_price ?? prod?.price ?? 0) || 0;
              const qty = Math.max(1, Number(item.quantity) || 1);
              const thumb =
                item.product_image ||
                prod?.images?.[0] ||
                'https://placehold.co/120x120/e2e8f0/123B5D?text=MC';
              const productHref = prod?.slug
                ? `/producto/${prod.slug}`
                : item?.slug
                ? `/producto/${item.slug}`
                : null;

              return (
                <div
                  key={item.key}
                  className={`bg-white rounded-2xl border p-4 flex items-center gap-4 shadow-sm ${
                    unavailable ? 'border-red-300 bg-red-50/40' : 'border-slate-200'
                  }`}
                >
                  {productHref ? (
                    <Link to={productHref} className="shrink-0">
                      <img
                        src={thumb}
                        alt={item.product_name}
                        className="w-16 h-16 rounded-xl object-cover border border-slate-200 hover:opacity-90 transition"
                      />
                    </Link>
                  ) : (
                    <img
                      src={thumb}
                      alt={item.product_name}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    {productHref ? (
                      <Link
                        to={productHref}
                        className="font-extrabold text-sm text-slate-900 hover:text-[#123B5D] truncate block"
                      >
                        {item.product_name}
                      </Link>
                    ) : (
                      <p className="font-extrabold text-sm text-slate-900 truncate">
                        {item.product_name}
                      </p>
                    )}
                    <p className="text-xs text-slate-500">
                      Variante: {item.selected_variant || 'Único'}
                    </p>
                    {unavailable && (
                      <p className="text-[11px] font-extrabold text-red-700 mt-0.5">
                        Agotado o no disponible — quítalo para continuar
                      </p>
                    )}
                    <p className="text-sm font-black text-[#123B5D] mt-1">
                      {formatCOP(unitPrice * qty)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateCartQty(item.key, qty - 1)}
                      className="w-7 h-7 rounded-lg bg-slate-100 font-bold text-slate-700"
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-xs font-extrabold">{qty}</span>
                    <button
                      type="button"
                      disabled={unavailable || (hasStockNumber && qty >= stock)}
                      onClick={() => onUpdateCartQty(item.key, qty + 1)}
                      className="w-7 h-7 rounded-lg bg-slate-100 font-bold text-slate-700 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveCartItem(item.key)}
                    className="text-slate-400 hover:text-[#D94F4F] p-1"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={onCheckoutCart}
            className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
          >
            <h3 className="text-base font-extrabold text-[#123B5D]">
              Confirmar pedido del carrito
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cobertura de envío
              </label>
              <div className="grid grid-cols-2 gap-2">
                {['Envío Col', 'Envío Internacional'].map((scopeOption) => {
                  const active = shippingType === scopeOption;
                  return (
                    <button
                      key={scopeOption}
                      type="button"
                      onClick={() =>
                        typeof onChangeShippingType === 'function' &&
                        onChangeShippingType(scopeOption)
                      }
                      className={`py-2 px-3 rounded-xl border text-xs font-extrabold transition ${
                        active
                          ? 'bg-[#123B5D] text-[#F2C14E] border-[#123B5D]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {scopeOption}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Velocidad de envío
              </label>
              <div className="grid grid-cols-1 gap-2">
                {SHIPPING_TIERS.map((tier) => {
                  const isInt = shippingType === 'Envío Internacional';
                  const threshold = isInt ? tier.intFreeMin : tier.colFreeMin;
                  const baseVal = isInt ? tier.intBase : tier.colBase;
                  const freeNow = effectiveSubtotal > threshold;
                  const selected = shippingTier === tier.id;

                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() =>
                        typeof onChangeShippingTier === 'function' &&
                        onChangeShippingTier(tier.id)
                      }
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition flex items-center justify-between gap-2 ${
                        selected
                          ? 'bg-[#123B5D] text-white border-[#123B5D] font-extrabold'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-[#123B5D]/40 font-semibold'
                      }`}
                    >
                      <div>
                        <div>
                          {tier.label} · {tier.eta}
                        </div>
                        <div className="text-[10px] opacity-80">
                          Gratis desde {formatCOP(threshold)}
                        </div>
                      </div>
                      <span className={freeNow ? 'text-emerald-300 font-black' : ''}>
                        {freeNow ? 'GRATIS' : formatCOP(baseVal)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {savedAddresses.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Seleccionar dirección guardada
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <select
                    value={selectedAddrId}
                    onChange={(e) => handleSelectSavedAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs bg-white"
                  >
                    <option value="">Usar predeterminada / escribir manual</option>
                    {savedAddresses.map((addr) => (
                      <option key={addr.id} value={addr.id}>
                        {addr.label}: {addr.address_line}
                        {addr.is_default ? ' (Por defecto)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dirección de entrega detallada *
              </label>
              <input
                type="text"
                required
                value={checkoutAddress}
                onChange={(e) => setCheckoutAddress(e.target.value)}
                placeholder="Calle, carrera, número, barrio, ciudad y referencia"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Método de pago
              </label>
              <select
                value={normalizedPayment}
                onChange={(e) => setCheckoutPayment(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Contraentrega">Contraentrega</option>
                <option value="Tarjeta">Tarjeta</option>
              </select>
              {normalizedPayment === 'Contraentrega' ? (
                <p className="mt-1.5 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-semibold">
                  Contraentrega: debes colocar tu dirección detallada (o elegir una por defecto)
                  para que el mensajero ubique el punto de cobro.
                </p>
              ) : (
                <div className="mt-2 p-3.5 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#123B5D]">
                    <CreditCard className="w-4 h-4" /> Datos de tarjeta
                  </div>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    value={cardDetails?.number || ''}
                    onChange={(e) =>
                      setCardDetails &&
                      setCardDetails((prev) => ({ ...prev, number: e.target.value }))
                    }
                    placeholder="Número de tarjeta"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      value={cardDetails?.expiry || ''}
                      onChange={(e) =>
                        setCardDetails &&
                        setCardDetails((prev) => ({ ...prev, expiry: e.target.value }))
                      }
                      placeholder="Fecha de expiración (MM/AA)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="password"
                      required
                      inputMode="numeric"
                      maxLength={4}
                      value={cardDetails?.cvv || ''}
                      onChange={(e) =>
                        setCardDetails &&
                        setCardDetails((prev) => ({ ...prev, cvv: e.target.value }))
                      }
                      placeholder="CVV"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(cardDetails?.saveToProfile ?? true)}
                      onChange={(e) =>
                        setCardDetails &&
                        setCardDetails((prev) => ({
                          ...prev,
                          saveToProfile: e.target.checked,
                        }))
                      }
                    />
                    Guardar tarjeta en mi perfil (buyer_payment_methods)
                  </label>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Notas (opcional)
              </label>
              <input
                type="text"
                value={checkoutNotes}
                onChange={(e) => setCheckoutNotes(e.target.value)}
                placeholder="Horario de entrega, portería, etc."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <ProfileCartSummary
              subtotal={effectiveSubtotal}
              shippingCost={shipQuote.cost}
              shippingType={shippingType}
              shippingTier={shippingTier}
              total={effectiveTotal}
            />

            <button
              type="submit"
              disabled={placingCartOrder || hasUnavailableItems}
              className="w-full py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-sm shadow disabled:opacity-50"
            >
              {hasUnavailableItems
                ? 'Quita los productos agotados'
                : placingCartOrder
                ? 'Procesando pedido...'
                : 'Confirmar pedido ahora'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
