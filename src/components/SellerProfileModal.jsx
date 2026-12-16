import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { formatCOP } from "../utils/formatCOP";

function clampIntStars(val) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 5;
  return Math.min(5, Math.max(1, n));
}

function buildPenaltyHistory(sellerRow, fallbackStars) {
  if (Array.isArray(sellerRow?.penalty_history) && sellerRow.penalty_history.length > 0) {
    return sellerRow.penalty_history;
  }
  if (sellerRow?.penalty_reason && String(sellerRow.penalty_reason).trim()) {
    return [
      {
        id: "legacy-penalty",
        date: sellerRow.penalty_updated_at || sellerRow.updated_at || new Date().toISOString(),
        previous_stars: 5,
        new_stars: clampIntStars(sellerRow.rating_stars ?? fallbackStars),
        reason: String(sellerRow.penalty_reason).trim(),
      },
    ];
  }
  return [];
}

export default function SellerProfileModal({
  sellerName,
  sellerId,
  products = [],
  orders = [],
  onClose,
}) {
  const [seller, setSeller] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadSellerDetails() {
      setLoading(true);

      let sellerRow = null;
      if (sellerId) {
        const { data } = await supabase
          .from("sellers")
          .select("*")
          .eq("id", sellerId)
          .maybeSingle();
        sellerRow = data || null;
      }

      if (!sellerRow && sellerName) {
        const { data } = await supabase
          .from("sellers")
          .select("*")
          .ilike("name", sellerName.trim())
          .maybeSingle();
        sellerRow = data || null;
      }

      const matchedProducts = (products || []).filter((p) => {
        if (sellerRow?.id && p.seller_id === sellerRow.id) return true;
        const pSeller = (p.seller_name || "").trim().toLowerCase();
        const targetName = (sellerRow?.name || sellerName || "")
          .trim()
          .toLowerCase();
        return targetName && pSeller === targetName;
      });

      const productIds = matchedProducts.map((p) => p.id).filter(Boolean);
      let loadedReviews = [];
      if (productIds.length > 0) {
        const { data: revData } = await supabase
          .from("product_reviews")
          .select("*")
          .in("product_id", productIds)
          .order("review_date", { ascending: false });
        loadedReviews = revData || [];
      }

      if (!active) return;

      const starsInt = clampIntStars(sellerRow?.rating_stars ?? 5);
      setSeller(
        sellerRow
          ? {
              ...sellerRow,
              rating_stars: starsInt,
              penalty_history: buildPenaltyHistory(sellerRow, starsInt),
            }
          : {
              name: sellerName || "Market Colombia Oficial",
              avatar_url: "",
              description: "Vendedor registrado en Market Colombia.",
              shipping_zones: "Cobertura nacional en Colombia",
              tenure_label: "Tienda activa",
              is_verified: false,
              rating_stars: 5,
              penalty_reason: "",
              penalty_history: [],
              completed_orders_count: 0,
              returns_count: 0,
              extra_metrics_note: "",
            }
      );
      setReviews(loadedReviews);
      setLoading(false);
    }

    loadSellerDetails();
    return () => {
      active = false;
    };
  }, [sellerId, sellerName, products]);

  const linkedProducts = useMemo(() => {
    return (products || []).filter((p) => {
      if (seller?.id && p.seller_id === seller.id) return true;
      const pSeller = (p.seller_name || "").trim().toLowerCase();
      const targetName = (seller?.name || sellerName || "")
        .trim()
        .toLowerCase();
      return targetName && pSeller === targetName;
    });
  }, [products, seller, sellerName]);

  const totalSalesUnits = useMemo(() => {
    return linkedProducts.reduce(
      (sum, item) => sum + (Number(item.monthly_sales_count) || 0),
      0
    );
  }, [linkedProducts]);

  const totalStockUnits = useMemo(() => {
    return linkedProducts.reduce(
      (sum, item) => sum + Math.max(0, Number(item.stock_quantity) || 0),
      0
    );
  }, [linkedProducts]);

  const returnsCount = useMemo(() => {
    const prodIds = new Set(linkedProducts.map((p) => String(p.id)));
    const orderReturns = (orders || []).filter(
      (o) =>
        prodIds.has(String(o.product_id)) &&
        ["devolucion", "devolución", "reembolso", "devolución solicitada", "aprobada"].includes(
          String(o.status || o.return_status || "").toLowerCase()
        )
    ).length;
    return Math.max(Number(seller?.returns_count) || 0, orderReturns);
  }, [linkedProducts, orders, seller]);

  const avgReviewRating =
    reviews.length > 0
      ? (
          reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) /
          reviews.length
        ).toFixed(1)
      : "Sin reseñas";

  const sellerStars = clampIntStars(seller?.rating_stars ?? 5);
  const penaltyHistory = useMemo(
    () => buildPenaltyHistory(seller, sellerStars),
    [seller, sellerStars]
  );

  const sellerStatusLabel =
    penaltyHistory.length > 0
      ? "Con faltas registradas"
      : seller?.is_verified
      ? "Tienda verificada"
      : "Activa";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Encabezado compacto fijo arriba (siempre visible en PC y celular) */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={
                seller?.avatar_url ||
                "https://placehold.co/96x96/e2e8f0/123B5D?text=Tienda"
              }
              alt={seller?.name || sellerName || "Vendedor"}
              className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl object-cover border bg-slate-100 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-base sm:text-xl font-extrabold text-[#123B5D] truncate">
                  {seller?.name || sellerName || "Market Colombia Oficial"}
                </h2>
                {seller?.is_verified && (
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                    Tienda verificada
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-slate-700 truncate">
                Reputación: {sellerStars} ★ · {seller?.tenure_label || "Tienda activa"} ·{" "}
                {sellerStatusLabel}
              </p>
              {seller?.shipping_zones && (
                <p className="text-[11px] text-slate-500 truncate">
                  Despacho: {seller.shipping_zones}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-extrabold transition"
          >
            Salir
          </button>
        </div>

        {/* Cuerpo scrollable con ruedita del mouse y táctil en celular */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {loading ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Cargando métricas, faltas y reseñas del vendedor...
            </p>
          ) : (
            <>
              {seller?.description && (
                <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                  {seller.description}
                </p>
              )}

              {/* Métricas del vendedor */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Reputación vendedor
                  </span>
                  <p className="text-base font-extrabold text-[#123B5D]">
                    {sellerStars} / 5 ★
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Promedio reseñas ({reviews.length})
                  </span>
                  <p className="text-base font-extrabold text-[#123B5D]">
                    {reviews.length > 0 ? `${avgReviewRating} ★` : avgReviewRating}
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Ventas acumuladas
                  </span>
                  <p className="text-base font-extrabold text-[#123B5D]">
                    {totalSalesUnits} und.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Devoluciones
                  </span>
                  <p className="text-base font-extrabold text-[#123B5D]">
                    {returnsCount}
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Productos / Stock
                  </span>
                  <p className="text-base font-extrabold text-[#123B5D]">
                    {linkedProducts.length} / {totalStockUnits} uds.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Pedidos completados
                  </span>
                  <p className="text-base font-extrabold text-[#123B5D]">
                    {Number(seller?.completed_orders_count) || 0}
                  </p>
                </div>
              </div>

              {seller?.extra_metrics_note && (
                <p className="text-xs font-semibold text-slate-600">
                  Métrica adicional: {seller.extra_metrics_note}
                </p>
              )}

              {/* Historial de faltas visible para el comprador */}
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Historial de faltas / observaciones ({penaltyHistory.length})
                </h3>
                {penaltyHistory.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                    Este vendedor no tiene faltas registradas por administración.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {penaltyHistory.map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-950 space-y-0.5"
                      >
                        <p className="font-extrabold">
                          {clampIntStars(item.previous_stars ?? 5)} ★ →{" "}
                          {clampIntStars(item.new_stars ?? sellerStars)} ★ ·{" "}
                          {item.date
                            ? new Date(item.date).toLocaleDateString("es-CO")
                            : "Registro"}
                        </p>
                        <p className="text-red-900">{item.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Productos vinculados */}
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Productos vinculados ({linkedProducts.length})
                </h3>
                {linkedProducts.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Aún no hay productos vinculados a este vendedor.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {linkedProducts.map((p) => (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-2xl border border-slate-200 flex items-center gap-2.5 text-xs"
                      >
                        <img
                          src={
                            p.images?.[0] ||
                            "https://placehold.co/64x64/e2e8f0/123B5D?text=MC"
                          }
                          alt={p.title}
                          className="w-11 h-11 rounded-xl object-cover shrink-0 bg-slate-100"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{p.title}</p>
                          <p className="font-extrabold text-[#123B5D]">
                            {formatCOP(p.price)} · Stock: {Number(p.stock_quantity) || 0}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reseñas vinculadas */}
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Reseñas vinculadas ({reviews.length})
                </h3>
                {reviews.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Sin reseñas registradas en los productos de este vendedor.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {reviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs"
                      >
                        <p className="font-bold text-slate-900">
                          {rev.author_name} · {rev.rating} ★{" "}
                          {rev.review_date ? `(${rev.review_date})` : ""}
                        </p>
                        <p className="text-slate-600 mt-0.5">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
