import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Trash2, MapPin, CreditCard, CheckSquare, Square, Phone, User } from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import {
  SHIPPING_TIERS,
  ProfileCartSummary,
  calculateMarketShippingCost,
} from '../../utils/CRCShippingCalculator';
import { buildPaymentSnapshot } from '../../utils/paymentSummary';

const EMPTY_CARD_DETAILS = {
  cardKind: 'Crédito',
  holder: '',
  number: '',
  expiry: '',
  cvv: '',
  installments: '1',
  billingPostalCode: '',
  saveToProfile: true,
};

function resolveTierEta(tier, shippingType) {
  const isInt = String(shippingType || '').toLowerCase().includes('intern');
  if (isInt) {
    if (tier.id === 'Prioritario') return '10 - 20 días hábiles';
    if (tier.id === 'Ágil') return '20 - 30 días hábiles';
    return '20 - 45 días hábiles';
  }
  if (tier.id === 'Prioritario') return '1 - 3 días hábiles';
  if (tier.id === 'Ágil') return '2 - 4 días hábiles';
  return '2 - 6 días hábiles';
}

function formatExpirySlash(rawValue) {
  const digits = String(rawValue || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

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

function resolveUnitPrice(item, prod) {
  const qty = Math.max(1, Number(item?.quantity) || 1);
  const prodUnit = Number(prod?.price) || 0;
  if (item?.unitPrice !== undefined && Number(item.unitPrice) > 0) {
    return Number(item.unitPrice);
  }
  const rawPrice = Number(item?.product_price ?? prod?.price ?? 0) || 0;
  if (qty > 1 && prodUnit > 0 && Math.abs(rawPrice - prodUnit * qty) < 1) {
    return prodUnit;
  }
  return rawPrice;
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
  checkoutContactName = '',
  setCheckoutContactName,
  checkoutContactPhone = '',
  setCheckoutContactPhone,
  checkoutPayment = 'Contraentrega',
  setCheckoutPayment,
  checkoutNotes = '',
  setCheckoutNotes,
  cardDetails,
  setCardDetails,
  onClearCart,
  onRemoveUnavailableCartItems,
  onUpdateCartQty,
  onRemoveCartItem,
  onCheckoutCart,
  onSelectionChange,
}) {
  const [selectedAddrId, setSelectedAddrId] = useState('');
  const [localShippingType, setLocalShippingType] = useState(shippingType || 'Envío Col');
  const [localShippingTier, setLocalShippingTier] = useState(shippingTier || 'Estándar');
  const [localAddress, setLocalAddress] = useState(checkoutAddress || '');
  const [localContactName, setLocalContactName] = useState(checkoutContactName || '');
  const [localContactPhone, setLocalContactPhone] = useState(checkoutContactPhone || '');
  const [localPayment, setLocalPayment] = useState(
    checkoutPayment === 'Tarjeta' ? 'Tarjeta' : 'Contraentrega'
  );
  const [cashAmount, setCashAmount] = useState('');
  const [cashChangeFor, setCashChangeFor] = useState('');
  const [localCard, setLocalCard] = useState(() => ({
    ...EMPTY_CARD_DETAILS,
    ...(cardDetails || {}),
    expiry: formatExpirySlash(cardDetails?.expiry || ''),
  }));
  const [selectedKeys, setSelectedKeys] = useState(() =>
    new Set((cartItems || []).map((i) => String(i.key)))
  );

  useEffect(() => {
    if (shippingType) setLocalShippingType(shippingType);
  }, [shippingType]);

  useEffect(() => {
    if (shippingTier) setLocalShippingTier(shippingTier);
  }, [shippingTier]);

  useEffect(() => {
    if (typeof checkoutAddress === 'string') setLocalAddress(checkoutAddress);
  }, [checkoutAddress]);

  useEffect(() => {
    if (typeof checkoutContactName === 'string') setLocalContactName(checkoutContactName);
  }, [checkoutContactName]);

  useEffect(() => {
    if (typeof checkoutContactPhone === 'string') setLocalContactPhone(checkoutContactPhone);
  }, [checkoutContactPhone]);

  useEffect(() => {
    if (checkoutPayment) {
      setLocalPayment(checkoutPayment === 'Tarjeta' ? 'Tarjeta' : 'Contraentrega');
    }
  }, [checkoutPayment]);

  useEffect(() => {
    if (cardDetails && typeof cardDetails === 'object') {
      setLocalCard((prev) => ({
        ...EMPTY_CARD_DETAILS,
        ...prev,
        ...cardDetails,
        expiry: formatExpirySlash(
          cardDetails.expiry !== undefined ? cardDetails.expiry : prev.expiry
        ),
      }));
    }
  }, [cardDetails]);

  useEffect(() => {
    setSelectedKeys((prev) => {
      const validSet = new Set((cartItems || []).map((i) => String(i.key)));
      if (prev.size === 0 && validSet.size > 0) return validSet;
      const next = new Set();
      for (const k of prev) {
        if (validSet.has(k)) next.add(k);
      }
      for (const i of cartItems || []) {
        const keyStr = String(i.key);
        if (!prev.has(keyStr) && i._newlyAdded) next.add(keyStr);
      }
      return next.size > 0 ? next : validSet;
    });
  }, [cartItems]);

  useEffect(() => {
    if (typeof onSelectionChange === 'function') {
      onSelectionChange(Array.from(selectedKeys));
    }
  }, [selectedKeys, onSelectionChange]);

  const updateAddressField = (val) => {
    setLocalAddress(val);
    if (typeof setCheckoutAddress === 'function') setCheckoutAddress(val);
  };

  const updateContactNameField = (val) => {
    setLocalContactName(val);
    if (typeof setCheckoutContactName === 'function') setCheckoutContactName(val);
  };

  const updateContactPhoneField = (val) => {
    setLocalContactPhone(val);
    if (typeof setCheckoutContactPhone === 'function') setCheckoutContactPhone(val);
  };

  const updatePaymentField = (val) => {
    const normalized = val === 'Tarjeta' ? 'Tarjeta' : 'Contraentrega';
    setLocalPayment(normalized);
    if (typeof setCheckoutPayment === 'function') setCheckoutPayment(normalized);
  };

  const updateCardField = (patch) => {
    const normalizedPatch =
      patch && Object.prototype.hasOwnProperty.call(patch, 'expiry')
        ? { ...patch, expiry: formatExpirySlash(patch.expiry) }
        : patch;

    setLocalCard((prev) => {
      const next = { ...EMPTY_CARD_DETAILS, ...prev, ...normalizedPatch };
      if (typeof setCardDetails === 'function') {
        try {
          setCardDetails(next);
        } catch {}
      }
      return next;
    });
  };

  const handleSelectShippingType = (scopeOption) => {
    setLocalShippingType(scopeOption);
    if (typeof onChangeShippingType === 'function') onChangeShippingType(scopeOption);
  };

  const handleSelectShippingTier = (tierId) => {
    setLocalShippingTier(tierId);
    if (typeof onChangeShippingTier === 'function') onChangeShippingTier(tierId);
  };

  const toggleItemSelection = (key) => {
    const k = String(key);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const allSelected =
    cartItems.length > 0 && cartItems.every((item) => selectedKeys.has(String(item.key)));

  const toggleSelectAll = () => {
    if (allSelected) setSelectedKeys(new Set());
    else setSelectedKeys(new Set(cartItems.map((i) => String(i.key))));
  };

  const hasUnavailableSelected = useMemo(
    () =>
      cartItems.some((item) => {
        if (!selectedKeys.has(String(item.key))) return false;
        return isItemUnavailable(resolveMatchedProduct(products, item));
      }),
    [cartItems, selectedKeys, products]
  );

  const selectedSubtotal = useMemo(
    () =>
      cartItems.reduce((acc, item) => {
        if (!selectedKeys.has(String(item.key))) return acc;
        const prod = resolveMatchedProduct(products, item);
        if (isItemUnavailable(prod)) return acc;
        const unit = resolveUnitPrice(item, prod);
        const qty = Math.max(1, Number(item.quantity) || 1);
        return acc + unit * qty;
      }, 0),
    [cartItems, selectedKeys, products]
  );

  const selectedUnitsCount = useMemo(
    () =>
      cartItems.reduce((acc, item) => {
        if (!selectedKeys.has(String(item.key))) return acc;
        return acc + Math.max(1, Number(item.quantity) || 1);
      }, 0),
    [cartItems, selectedKeys]
  );

  const shipQuote = calculateMarketShippingCost(
    selectedSubtotal,
    localShippingType,
    localShippingTier
  );
  const shippingCostFixed = Number(shipQuote.cost) || 0;
  const effectiveTotal = selectedSubtotal + shippingCostFixed;
  const isCreditCard = localCard.cardKind === 'Crédito';

  const handleSelectSavedAddress = (addrId) => {
    setSelectedAddrId(addrId);
    const found = (savedAddresses || []).find((a) => String(a.id) === String(addrId));
    if (!found) return;
    const formatted = found.city_department
      ? `${found.address_line} (${found.city_department})`
      : found.address_line;
    updateAddressField(formatted);
    if (found.phone && !localContactPhone.trim()) {
      updateContactPhoneField(String(found.phone));
    }
    if (found.contact_name && !localContactName.trim()) {
      updateContactNameField(String(found.contact_name));
    }
  };

  const handleFormSubmit = (e) => {
    if (selectedKeys.size === 0) {
      e.preventDefault();
      return;
    }
    const cleanContactName = String(localContactName || '').trim();
    const cleanContactPhone = String(localContactPhone || '').trim();
    if (!cleanContactName || !cleanContactPhone) {
      e.preventDefault();
      return;
    }

    const paymentSnapshot = buildPaymentSnapshot({
      paymentMethod:
        localPayment === 'Tarjeta'
          ? localCard.cardKind === 'Crédito'
            ? 'Tarjeta de crédito'
            : 'Tarjeta de débito'
          : 'Pago en casa',
      cardSubtype: localCard.cardKind === 'Crédito' ? 'credit' : 'debit',
      cardHolder: localCard.holder || cleanContactName,
      cardNumber: localCard.number,
      cardExpiry: localCard.expiry,
      cardCvv: localCard.cvv,
      installments: localCard.installments,
      billingPostalCode: localCard.billingPostalCode,
      saveCardToProfile: Boolean(localCard.saveToProfile ?? true),
      cashAmount,
      cashChangeFor,
      cashNotes: checkoutNotes,
    });

    if (typeof onCheckoutCart === 'function') {
      onCheckoutCart(e, {
        selectedKeys: Array.from(selectedKeys),
        contactName: cleanContactName,
        contactPhone: cleanContactPhone,
        shippingType: localShippingType,
        shippingTier: localShippingTier,
        shippingCost: shippingCostFixed,
        subtotal: selectedSubtotal,
        total: effectiveTotal,
        paymentMethod: paymentSnapshot.method_label,
        paymentDetails: paymentSnapshot,
        cardDetails: localPayment === 'Tarjeta' ? localCard : null,
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-extrabold text-slate-900">
            Mi carrito ({cartItems.length})
          </h2>
          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#123B5D] bg-white border border-slate-300 px-3 py-1.5 rounded-xl hover:bg-slate-50"
            >
              {allSelected ? (
                <CheckSquare className="w-4 h-4 text-[#123B5D]" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              {allSelected ? 'Desmarcar todos' : 'Seleccionar todos'}
            </button>
          )}
        </div>
        {cartItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {cartItems.some((item) => isItemUnavailable(resolveMatchedProduct(products, item))) &&
              typeof onRemoveUnavailableCartItems === 'function' && (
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
              const keyStr = String(item.key);
              const isChecked = selectedKeys.has(keyStr);
              const prod = resolveMatchedProduct(products, item);
              const hasStockNumber =
                prod && prod.stock !== undefined && prod.stock !== null && prod.stock !== '';
              const stock = hasStockNumber ? Number(prod.stock) : 99;
              const unavailable = isItemUnavailable(prod);
              const unitPrice = resolveUnitPrice(item, prod);
              const qty = Math.max(1, Number(item.quantity) || 1);
              const lineTotal = unitPrice * qty;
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
                  className={`bg-white rounded-2xl border p-4 flex items-center gap-3.5 shadow-sm transition ${
                    unavailable
                      ? 'border-red-300 bg-red-50/40'
                      : isChecked
                      ? 'border-[#123B5D]/50 ring-1 ring-[#123B5D]/15'
                      : 'border-slate-200 opacity-75'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleItemSelection(keyStr)}
                    aria-label={isChecked ? 'Deseleccionar producto' : 'Seleccionar producto'}
                    className="p-1 rounded-lg text-[#123B5D] hover:bg-slate-100 shrink-0"
                  >
                    {isChecked ? (
                      <CheckSquare className="w-5 h-5 text-[#123B5D]" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400" />
                    )}
                  </button>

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
                      Variante: {item.selected_variant || 'Único'} · Unit: {formatCOP(unitPrice)}
                    </p>
                    {unavailable && (
                      <p className="text-[11px] font-extrabold text-red-700 mt-0.5">
                        Agotado o no disponible — quítalo para continuar
                      </p>
                    )}
                    <p className="text-sm font-black text-[#123B5D] mt-1">
                      {formatCOP(lineTotal)}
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
            onSubmit={handleFormSubmit}
            className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#123B5D]">
                Confirmar pedido del carrito
              </h3>
              <span className="text-[11px] font-extrabold bg-slate-100 text-[#123B5D] px-2.5 py-1 rounded-full">
                {selectedUnitsCount} und. marcadas
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre de contacto *
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={localContactName}
                    onChange={(e) => updateContactNameField(e.target.value)}
                    placeholder="Nombre quien recibe"
                    className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Celular de contacto *
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    inputMode="tel"
                    value={localContactPhone}
                    onChange={(e) => updateContactPhoneField(e.target.value)}
                    placeholder="Ej: 3001234567"
                    className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cobertura de envío
              </label>
              <div className="grid grid-cols-2 gap-2">
                {['Envío Col', 'Envío Internacional'].map((scopeOption) => {
                  const active = localShippingType === scopeOption;
                  return (
                    <button
                      key={scopeOption}
                      type="button"
                      onClick={() => handleSelectShippingType(scopeOption)}
                      className={`py-2 px-3 rounded-xl border text-xs font-extrabold transition ${
                        active
                          ? 'bg-[#123B5D] text-[#F2C14E] border-[#123B5D] shadow-xs'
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
                  const isInt = localShippingType === 'Envío Internacional';
                  const threshold = isInt ? tier.intFreeMin : tier.colFreeMin;
                  const baseVal = isInt ? tier.intBase : tier.colBase;
                  const freeNow = selectedSubtotal > threshold;
                  const selected = localShippingTier === tier.id;
                  const etaText = resolveTierEta(tier, localShippingType);

                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => handleSelectShippingTier(tier.id)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition flex items-center justify-between gap-2 ${
                        selected
                          ? 'bg-[#123B5D] text-white border-[#123B5D] font-extrabold shadow-xs'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-[#123B5D]/40 font-semibold'
                      }`}
                    >
                      <div>
                        <div>
                          {tier.label} · {etaText}
                        </div>
                        <div className="text-[10px] opacity-80">
                          Gratis desde {formatCOP(threshold)}
                        </div>
                      </div>
                      <span className={freeNow ? 'text-emerald-300 font-black' : ''}>
                        {selectedSubtotal === 0
                          ? formatCOP(baseVal)
                          : freeNow
                          ? 'GRATIS'
                          : formatCOP(baseVal)}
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
                value={localAddress}
                onChange={(e) => updateAddressField(e.target.value)}
                placeholder="Calle, carrera, número, barrio, ciudad y referencia"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Método de pago
              </label>
              <select
                value={localPayment}
                onChange={(e) => updatePaymentField(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Contraentrega">Contraentrega (Pago en casa)</option>
                <option value="Tarjeta">Tarjeta</option>
              </select>
              {localPayment === 'Contraentrega' ? (
                <div className="mt-2 p-3.5 rounded-2xl border border-amber-200 bg-amber-50 space-y-2">
                  <p className="text-[11px] text-amber-950 font-semibold">
                    Pago en casa: indica tu dirección detallada y, si lo deseas, con qué billete pagarás.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cashAmount}
                      onChange={(e) => setCashAmount(e.target.value)}
                      placeholder="Monto en efectivo (opcional)"
                      className="w-full rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cashChangeFor}
                      onChange={(e) => setCashChangeFor(e.target.value)}
                      placeholder="Cambio para (ej: 100000)"
                      className="w-full rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-2 p-3.5 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#123B5D]">
                    <CreditCard className="w-4 h-4" />
                    Datos de tarjeta (
                    {localCard.cardKind === 'Débito'
                      ? 'Tarjeta de débito'
                      : 'Tarjeta de crédito'}
                    )
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {['Débito', 'Crédito'].map((kind) => {
                      const active = localCard.cardKind === kind;
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => updateCardField({ cardKind: kind })}
                          className={`py-1.5 px-2.5 rounded-xl border text-xs font-extrabold transition ${
                            active
                              ? 'bg-[#123B5D] text-[#F2C14E] border-[#123B5D]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          Tarjeta de {kind.toLowerCase()}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    required
                    value={localCard.holder}
                    onChange={(e) => updateCardField({ holder: e.target.value })}
                    placeholder="Nombre del titular (como figura en la tarjeta)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />

                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    autoComplete="cc-number"
                    value={localCard.number}
                    onChange={(e) => updateCardField({ number: e.target.value })}
                    placeholder="Número de tarjeta (13 a 19 dígitos)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      autoComplete="cc-exp"
                      maxLength={5}
                      pattern="\d{2}/\d{2}"
                      value={localCard.expiry}
                      onChange={(e) => updateCardField({ expiry: e.target.value })}
                      placeholder="MM/AA"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      autoComplete="cc-csc"
                      maxLength={4}
                      value={localCard.cvv}
                      onChange={(e) => updateCardField({ cvv: e.target.value })}
                      placeholder="CVV / CVC"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>

                  {isCreditCard && (
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={localCard.installments}
                        onChange={(e) => updateCardField({ installments: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        <option value="1">1 cuota (sin diferir)</option>
                        <option value="3">3 cuotas</option>
                        <option value="6">6 cuotas</option>
                        <option value="12">12 cuotas</option>
                        <option value="24">24 cuotas</option>
                      </select>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        value={localCard.billingPostalCode}
                        onChange={(e) =>
                          updateCardField({ billingPostalCode: e.target.value })
                        }
                        placeholder="Código postal facturación"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(localCard.saveToProfile ?? true)}
                      onChange={(e) =>
                        updateCardField({ saveToProfile: e.target.checked })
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
              subtotal={selectedSubtotal}
              shippingCost={shippingCostFixed}
              shippingType={localShippingType}
              shippingTier={localShippingTier}
              total={effectiveTotal}
            />

            <button
              type="submit"
              disabled={placingCartOrder || hasUnavailableSelected || selectedKeys.size === 0}
              className="w-full py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-sm shadow disabled:opacity-50"
            >
              {selectedKeys.size === 0
                ? 'Marca al menos un producto'
                : hasUnavailableSelected
                ? 'Quita los productos agotados'
                : placingCartOrder
                ? 'Procesando pedido...'
                : `Confirmar pedido (${selectedUnitsCount} und.)`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
