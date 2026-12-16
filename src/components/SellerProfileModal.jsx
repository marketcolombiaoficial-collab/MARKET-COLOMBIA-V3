
import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { formatCOP } from "../utils/formatCOP";

function normalizeIntegerStars(val) {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num)) return 5;
  return Math.min(5, Math.max(1, num));
}

export default function SellerProfileModal({
  sellerName,
  sellerId,
  products = [],
  onClose,
}) {
  const [seller, setSeller] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [ordersCount, setOrdersCount] = useState(0);
  const [returnsCount, setReturnsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape" && typeof onClose === "function") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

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

      const targetName = (sellerRow?.name || sellerName || "").trim();
      const matchedProducts = products.filter((p) => {
        if (sellerRow?.id && p.seller_id === sellerRow.id) return true;
        const pSeller = (p.seller_name || "").trim().toLowerCase();
        return targetName && pSeller === targetName.toLowerCase();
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

      let totalOrders = Number(sellerRow?.completed_orders_count) || 0;
      let totalReturns = Number(sellerRow?.returns_count) || 0;

      if (targetName) {
        const { data: ordData } = await supabase
          .from("orders")
          .select("id, quantity, status, return_status, seller_name")
          .ilike("seller_name", targetName);

        if (Array.isArray(ordData) && ordData.length > 0) {
          totalOrders = ordData.reduce(
            (acc, o) => acc + (Number(o.quantity) || 1),
            0
          );
          totalReturns = ordData.filter((o) => Boolean(o.return_status)).length;
        }
      }

      if (!active) return;
      setSeller(
        sellerRow || {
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
      setOrdersCount(totalOrders);
      setReturnsCount(totalReturns);
      setLoading(false);
    }

    loadSellerDetails();
    return () => {
      active = false;
    };
  }, [sellerId, sellerName, products]);

  const linkedProducts = products.filter((p) => {
    if (seller?.id && p.seller_id === seller.id) return true;
    const pSeller = (p.seller_name || "").trim().toLowerCase();
    const targetName = (seller?.name || sellerName || "").trim().toLowerCase();
    return targetName && pSeller === targetName;
  });

  const sellerStars = normalizeIntegerStars(seller?.rating_stars ?? 5);
  const totalStockUnits = linkedProducts.reduce(
    (sum, item) => sum + (Number(item.stock_quantity) || 0),
    0
  );
  const productMonthlySalesSum = linkedProducts.reduce(
    (sum, item) => sum + (Number(item.monthly_sales_count) || 0),
    0
  );
  const accumulatedSales = Math.max(ordersCount, productMonthlySalesSum);

  const avgReviewRating =
    reviews.length > 0
      ? (
          reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) /
          reviews.length
        ).toFixed(1)
      : "—";

  const penaltyHistory = Array.isArray(seller?.penalty_history)
    ? seller.penalty_history
    : seller?.penalty_reason
    ? [
        {
          id: "legacy-penalty",
          date: seller.penalty_updated_at || null,
          from_stars: null,
          to_stars: sellerStars,
          reason: seller.penalty_reason,
        },
      ]
    : [];

  const displayName = seller?.name || sellerName || "Market Colombia Oficial";

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 shadow-2xl space-y-5 my-8 relative"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={
                seller?.avatar_url ||
                "https://placehold.co/96x96/e2e8f0/123B5D?text=Tienda"
              }
              alt={displayName}
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-slate-100 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold text-[#123B5D] truncate">
                  {displayName}
                </h2>
                <span
                  className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full shrink-0 ${
                    seller?.is_verified
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {seller?.is_verified ? "Tienda verificada" : "Tienda activa"}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-800 mt-1">
                Reputación del vendedor: {sellerStars} ★ ·{" "}
                {seller?.tenure_label || "Tienda activa"}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Zonas de despacho:{" "}
                {seller?.shipping_zones || "Cobertura nacional en Colombia"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar perfil del vendedor"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-900 shrink-0 border border-slate-300"
          >
            <X className="w-4 h-4" />
            <span>Salir</span>
          </button>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            Cargando información, métricas, faltas y reseñas del vendedor...
          </p>
        ) : (
          <>
            <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
              {seller?.description ||
                "Tienda registrada en Market Colombia con seguimiento de pedidos, reseñas y reputación."}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 block">
                  Promedio reseñas
                </span>
                <p className="text-base font-extrabold text-[#123B5D]">
                  {avgReviewRating} {avgReviewRating !== "—" ? "★" : ""}
                </p>
                <span className="text-[10px] text-slate-500">
                  {reviews.length} reseñas
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 block">
                  Ventas acumuladas
                </span>
                <p className="text-base font-extrabold text-[#123B5D]">
                  {accumulatedSales} und.
                </p>
                <span className="text-[10px] text-slate-500">
                  {linkedProducts.length} productos
                </span>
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
                  Stock total
                </span>
                <p className="text-base font-extrabold text-[#123B5D]">
                  {totalStockUnits} und.
                </p>
              </div>
            </div>

            {seller?.extra_metrics_note && (
              <p className="text-xs font-semibold text-slate-600">
                Métrica adicional: {seller.extra_metrics_note}
              </p>
            )}

            <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 space-y-2">
              <h3 className="text-xs font-extrabold uppercase text-red-900">
                Historial de faltas ({penaltyHistory.length})
              </h3>
              {penaltyHistory.length === 0 ? (
                <p className="text-xs text-red-800/80">
                  Sin faltas registradas por administración.
                </p>
              ) : (
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {penaltyHistory.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="bg-white rounded-xl border border-red-200 p-2.5 text-xs"
                    >
                      <p className="font-bold text-red-900">
                        {item.from_stars ? `${item.from_stars} ★ → ` : ""}
                        {item.to_stars ?? sellerStars} ★
                        {item.date
                          ? ` · ${new Date(item.date).toLocaleDateString("es-CO")}`
                          : ""}
                      </p>
                      <p className="text-slate-700 mt-0.5">{item.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                Productos vinculados ({linkedProducts.length})
              </h3>
              {linkedProducts.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Aún no hay productos vinculados a este vendedor.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-44 overflow-y-auto pr-1">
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

            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                Reseñas vinculadas ({reviews.length})
              </h3>
              {reviews.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Sin reseñas registradas en los productos de este vendedor.
                </p>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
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
  );
}
