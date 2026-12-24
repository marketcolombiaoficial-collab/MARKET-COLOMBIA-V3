import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import { ProfileCartSummary } from '../../utils/CRCShippingCalculator';

export default function ProfileCartTab({
  cartItems = [],
  products = [],
  cartSubtotal = 0,
  shippingCost = 0,
  cartTotal = 0,
  cartError = '',
  placingCartOrder = false,
  checkoutAddress = '',
  setCheckoutAddress,
  checkoutPayment = 'Contraentrega',
  setCheckoutPayment,
  checkoutNotes = '',
  setCheckoutNotes,
  onClearCart,
  onRemoveUnavailableCartItems,
  onUpdateCartQty,
  onRemoveCartItem,
  onCheckoutCart,
}) {
  const hasUnavailableItems = cartItems.some((item) => {
    const prod = products.find((p) => String(p.id) === String(item.product_id));
    if (!prod) return false;
    return Number(prod.stock ?? 0) <= 0 || prod.is_active === false;
  });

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
              const prod = products.find((p) => String(p.id) === String(item.product_id));
              const stock = prod ? Number(prod.stock ?? 0) : 99;
              const isUnavailable = prod ? stock <= 0 || prod.is_active === false : false;
              const thumb =
                item.product_image ||
                prod?.images?.[0] ||
                'https://placehold.co/120x120/e2e8f0/123B5D?text=MC';

              return (
                <div
                  key={item.key}
                  className={`bg-white rounded-2xl border p-4 flex items-center gap-4 shadow-sm ${
                    isUnavailable ? 'border-red-300 bg-red-50/40' : 'border-slate-200'
                  }`}
                >
                  <img
                    src={thumb}
                    alt={item.product_name}
                    className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-extrabold text-sm text-slate-900 truncate">
                      {item.product_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Variante: {item.selected_variant || 'Único'}
                    </p>
                    {isUnavailable && (
                      <p className="text-[11px] font-extrabold text-red-700 mt-0.5">
                        Agotado o no disponible — quítalo para continuar
                      </p>
                    )}
                    <p className="text-sm font-black text-[#123B5D] mt-1">
                      {formatCOP(Number(item.product_price || 0) * Number(item.quantity || 1))}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateCartQty(item.key, Number(item.quantity || 1) - 1)}
                      className="w-7 h-7 rounded-lg bg-slate-100 font-bold text-slate-700"
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-xs font-extrabold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={isUnavailable || Number(item.quantity || 1) >= stock}
                      onClick={() => onUpdateCartQty(item.key, Number(item.quantity || 1) + 1)}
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
                Dirección de entrega *
              </label>
              <input
                type="text"
                required
                value={checkoutAddress}
                onChange={(e) => setCheckoutAddress(e.target.value)}
                placeholder="Calle, barrio, ciudad y referencia"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Método de pago
              </label>
              <select
                value={checkoutPayment}
                onChange={(e) => setCheckoutPayment(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Contraentrega">Contraentrega</option>
                <option value="Transferencia Bancolombia / Nequi">
                  Transferencia Bancolombia / Nequi
                </option>
                <option value="Tarjeta / Pasarela">Tarjeta / Pasarela</option>
              </select>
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
              subtotal={cartSubtotal}
              shippingCost={shippingCost}
              total={cartTotal}
              formatCOP={formatCOP}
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
