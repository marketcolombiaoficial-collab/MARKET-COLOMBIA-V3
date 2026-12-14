import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { formatCOP } from "../utils/formatCOP";

export default function SellerProfileModal({
  sellerName,
  sellerId,
  products = [],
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

      const matchedProducts = products.filter((p) => {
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
      setSeller(
        sellerRow || {
          name: sellerName || "Market Colombia Oficial",
          avatar_url: "",
          description: "Vendedor registrado en Market Colombia.",
          shipping_zones: "Cobertura nacional en Colombia",
          tenure_label: "Tienda activa",
          is_verified: false,
          rating_stars: 5.0,
          penalty_reason: "",
          completed_orders_count: 0,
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

  const linkedProducts = products.filter((p) => {
    if (seller?.id && p.seller_id === seller.id) return true;
    const pSeller = (p.seller_name || "").trim().toLowerCase();
    const targetName = (seller?.name || sellerName || "").trim().toLowerCase();
    return targetName && pSeller === targetName;
  });

  const totalSalesUnits = linkedProducts.reduce(
    (sum, item) => sum + (Number(item.monthly_sales_count) || 0),
    0
  );

  const avgReviewRating =
    reviews.length > 0
      ? (
          reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) /
          reviews.length
        ).toFixed(1)
      : Number(seller?.rating_stars ?? 5.0).toFixed(1);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 shadow-2xl space-y-5 my-8">
        <div className="flex items-start justify-between gap-4 border-b pb-4">
          <div className="flex items-center gap-4">
            <img
              src={
                seller?.avatar_url ||
                "https://placehold.co/96x96/e2e8f0/123B5D?text=Tienda"
              }
              alt={seller?.name || "Vendedor"}
              className="w-16 h-16 rounded-2xl object-cover border bg-slate-100 shrink-0"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold text-[#123B5D]">
                  {seller?.name || sellerName}
                </h2>
                {seller?.is_verified && (
                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Tienda verificada
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-slate-700 mt-0.5">
                Reputación: {Number(seller?.rating_stars ?? 5.0).toFixed(1)} ★ ·{" "}
                {seller?.tenure_label || "Tienda activa"}
              </p>
              {seller?.shipping_zones && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Despacho: {seller.shipping_zones}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-800"
          >
            Cerrar
          </button>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            Cargando métricas y reseñas del vendedor...
          </p>
        ) : (
          <>
            {seller?.description && (
              <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 p-3.5 rounded-2xl">
                {seller.description}
              </p>
            )}

            {seller?.penalty_reason && (
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900">
                <strong>Aviso de moderación del administrador:</strong>{" "}
                {seller.penalty_reason}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 block">
                  Ventas sumadas
                </span>
                <p className="text-base font-extrabold text-[#123B5D]">
                  {totalSalesUnits} und.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 block">
                  Productos vinculados
                </span>
                <p className="text-base font-extrabold text-[#123B5D]">
                  {linkedProducts.length}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 block">
                  Calificación reseñas
                </span>
                <p className="text-base font-extrabold text-[#123B5D]">
                  {avgReviewRating} ★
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

            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                Productos de este vendedor ({linkedProducts.length})
              </h3>
              {linkedProducts.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Aún no hay productos vinculados a este vendedor.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-40 overflow-y-auto pr-1">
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
                          {formatCOP(p.price)}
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
