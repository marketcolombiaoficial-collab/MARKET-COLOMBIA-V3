import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

const STAR_OPTIONS = [1, 2, 3, 4, 5];

const EMPTY_SELLER = {
  id: null,
  name: "",
  slug: "",
  avatar_url: "",
  description: "",
  shipping_zones: "",
  tenure_label: "1 año en la tienda",
  is_verified: false,
  rating_stars: 5,
  penalty_reason: "",
  penalty_history: [],
  completed_orders_count: 0,
  returns_count: 0,
  extra_metrics_note: "",
};

function makeSlug(text) {
  return (text || "vendedor-market-colombia")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeIntegerStars(val) {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num)) return 5;
  return Math.min(5, Math.max(1, num));
}

function normalizePenaltyHistory(raw) {
  return Array.isArray(raw) ? raw : [];
}

export default function SellerProfilePanel({ onSellersChanged }) {
  const [sellers, setSellers] = useState([]);
  const [form, setForm] = useState(EMPTY_SELLER);
  const [previousStars, setPreviousStars] = useState(5);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadSellers();
  }, []);

  async function loadSellers() {
    const { data, error } = await supabase
      .from("sellers")
      .select("*")
      .order("created_at", { ascending: true });

    if (!error && Array.isArray(data)) {
      setSellers(data);
    }
  }

  function handleSelectSeller(seller) {
    const stars = normalizeIntegerStars(seller.rating_stars ?? 5);
    setPreviousStars(stars);
    setForm({
      id: seller.id,
      name: seller.name || "",
      slug: seller.slug || "",
      avatar_url: seller.avatar_url || "",
      description: seller.description || "",
      shipping_zones: seller.shipping_zones || "",
      tenure_label: seller.tenure_label || "1 año en la tienda",
      is_verified: Boolean(seller.is_verified),
      rating_stars: stars,
      penalty_reason: "",
      penalty_history: normalizePenaltyHistory(seller.penalty_history),
      completed_orders_count: Number(seller.completed_orders_count ?? 0),
      returns_count: Number(seller.returns_count ?? 0),
      extra_metrics_note: seller.extra_metrics_note || "",
    });
    setMessage("");
  }

  function handleResetForm() {
    setForm(EMPTY_SELLER);
    setPreviousStars(5);
    setMessage("");
  }

  function handleAdjustStarsDelta(delta) {
    setForm((prev) => ({
      ...prev,
      rating_stars: normalizeIntegerStars(Number(prev.rating_stars) + delta),
    }));
  }

  async function handleRemovePenalty(indexToRemove) {
    const updatedHistory = normalizePenaltyHistory(form.penalty_history).filter(
      (_, idx) => idx !== indexToRemove
    );
    const nextLatestReason = updatedHistory[0]?.reason || "";

    setForm((prev) => ({
      ...prev,
      penalty_history: updatedHistory,
      penalty_reason: nextLatestReason,
    }));

    if (!form.id) {
      setMessage("Falta quitada del borrador.");
      return;
    }

    setSaving(true);
    setMessage("");

    const { error } = await supabase
      .from("sellers")
      .update({
        penalty_history: updatedHistory,
        penalty_reason: nextLatestReason,
        updated_at: new Date().toISOString(),
      })
      .eq("id", form.id);

    setSaving(false);

    if (error) {
      setMessage(`No se pudo quitar la falta: ${error.message}`);
      return;
    }

    setMessage("Falta quitada del historial del vendedor.");
    await loadSellers();
    if (typeof onSellersChanged === "function") {
      onSellersChanged();
    }
  }

  async function handleAvatarFileUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) {
      setMessage("Selecciona un archivo de imagen válido para el vendedor.");
      return;
    }

    setUploadingAvatar(true);
    setMessage("");

    const ext = file.name.split(".").pop() || "jpg";
    const fileName = `sellers/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("market-images")
      .upload(fileName, file);

    if (uploadError) {
      setUploadingAvatar(false);
      setMessage(`Error subiendo foto del vendedor: ${uploadError.message}`);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("market-images")
      .getPublicUrl(fileName);

    setUploadingAvatar(false);
    if (urlData?.publicUrl) {
      setForm((prev) => ({ ...prev, avatar_url: urlData.publicUrl }));
      setMessage("Foto de perfil del vendedor cargada desde archivo.");
    }
  }

  async function handleSaveSeller(e) {
    e.preventDefault();
    setMessage("");

    const cleanName = (form.name || "").trim();
    if (!cleanName) {
      setMessage("El nombre del vendedor es obligatorio.");
      return;
    }

    const nextStars = normalizeIntegerStars(form.rating_stars);
    const loweredStars = Boolean(form.id) && nextStars < previousStars;
    const cleanReason = (form.penalty_reason || "").trim();

    if (loweredStars && !cleanReason) {
      setMessage(
        "El motivo es obligatorio cada vez que se descuentan estrellas."
      );
      return;
    }

    setSaving(true);

    const nowIso = new Date().toISOString();
    const existingHistory = normalizePenaltyHistory(form.penalty_history);
    const nextHistory = loweredStars
      ? [
          {
            id: `falt-${Date.now()}`,
            date: nowIso,
            from_stars: previousStars,
            to_stars: nextStars,
            delta: nextStars - previousStars,
            reason: cleanReason,
          },
          ...existingHistory,
        ]
      : existingHistory;

    const baseSlug = makeSlug(form.slug || cleanName);
    const finalSlug = form.id
      ? baseSlug
      : `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`;

    const payloadFull = {
      name: cleanName,
      slug: finalSlug,
      avatar_url: form.avatar_url || "",
      description: (form.description || "").trim(),
      shipping_zones: (form.shipping_zones || "").trim(),
      tenure_label: (form.tenure_label || "").trim() || "1 año en la tienda",
      is_verified: Boolean(form.is_verified),
      rating_stars: nextStars,
      penalty_reason: loweredStars ? cleanReason : nextHistory[0]?.reason || "",
      penalty_updated_at: loweredStars ? nowIso : undefined,
      penalty_history: nextHistory,
      completed_orders_count: Math.max(0, Number(form.completed_orders_count) || 0),
      returns_count: Math.max(0, Number(form.returns_count) || 0),
      extra_metrics_note: (form.extra_metrics_note || "").trim(),
      updated_at: nowIso,
    };

    Object.keys(payloadFull).forEach((key) => {
      if (payloadFull[key] === undefined) delete payloadFull[key];
    });

    let error;
    if (form.id) {
      const res = await supabase.from("sellers").update(payloadFull).eq("id", form.id);
      error = res.error;
    } else {
      const res = await supabase.from("sellers").insert([payloadFull]);
      error = res.error;
    }

    if (
      error &&
      (String(error.message || "").includes("schema cache") ||
        String(error.message || "").includes("column"))
    ) {
      const {
        penalty_history,
        penalty_updated_at,
        completed_orders_count,
        returns_count,
        extra_metrics_note,
        ...payloadFallback
      } = payloadFull;

      if (form.id) {
        const retryRes = await supabase
          .from("sellers")
          .update(payloadFallback)
          .eq("id", form.id);
        error = retryRes.error;
      } else {
        const retryRes = await supabase.from("sellers").insert([payloadFallback]);
        error = retryRes.error;
      }
    }

    setSaving(false);
    if (error) {
      setMessage(`Error al guardar vendedor: ${error.message}`);
      return;
    }

    setMessage(
      form.id
        ? `Perfil de "${cleanName}" actualizado (${nextStars} ★).`
        : `Vendedor "${cleanName}" creado correctamente (${nextStars} ★).`
    );
    setPreviousStars(nextStars);
    setForm((prev) => ({
      ...prev,
      rating_stars: nextStars,
      penalty_reason: "",
      penalty_history: nextHistory,
    }));
    await loadSellers();
    if (typeof onSellersChanged === "function") {
      onSellersChanged();
    }
  }

  const isLoweringStars =
    Boolean(form.id) && normalizeIntegerStars(form.rating_stars) < previousStars;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSaveSeller}
        className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between border-b pb-3">
          <h2 className="text-lg font-extrabold text-[#123B5D]">
            {form.id ? "Editar perfil de vendedor" : "Crear perfil de vendedor"}
          </h2>
          {form.id && (
            <button
              type="button"
              onClick={handleResetForm}
              className="text-xs font-bold text-[#D94F4F] hover:underline"
            >
              Nuevo vendedor
            </button>
          )}
        </div>

        {message && (
          <div className="p-3 rounded-2xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-900">
            {message}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs font-bold text-slate-700">
            Nombre del vendedor *
            <input
              type="text"
              required
              placeholder="Ej: Electronic Arts"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Antigüedad en la tienda
            <input
              type="text"
              placeholder="Ej: 2 años en la tienda"
              value={form.tenure_label}
              onChange={(e) => setForm({ ...form, tenure_label: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
            Zonas de despacho
            <input
              type="text"
              placeholder="Ej: Caldas, Bogotá, Medellín"
              value={form.shipping_zones}
              onChange={(e) => setForm({ ...form, shipping_zones: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
            Descripción de la tienda / vendedor
            <textarea
              rows="2"
              placeholder="Ej: Tienda especializada en electrónica y accesorios originales"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <span className="block text-xs font-extrabold text-slate-800">
              Foto de perfil del vendedor (únicamente por archivo)
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <img
                src={
                  form.avatar_url ||
                  "https://placehold.co/96x96/e2e8f0/123B5D?text=Tienda"
                }
                alt="Foto del vendedor"
                className="w-16 h-16 rounded-2xl object-cover border bg-white"
              />
              <label className="inline-flex items-center gap-2 bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">
                <span>
                  {uploadingAvatar
                    ? "Subiendo archivo..."
                    : "Seleccionar archivo de imagen"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileUpload}
                  className="hidden"
                />
              </label>
              {form.avatar_url && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, avatar_url: "" })}
                  className="text-xs font-bold text-[#D94F4F] hover:underline"
                >
                  Quitar foto
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-2 p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-[#123B5D]">
                Estrellas del vendedor (enteras: 1, 2, 3, 4 o 5)
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAdjustStarsDelta(-1)}
                  className="px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-[#D94F4F] text-xs font-extrabold"
                >
                  -1 ★
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustStarsDelta(1)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-extrabold"
                >
                  +1 ★
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {STAR_OPTIONS.map((num) => {
                const active = normalizeIntegerStars(form.rating_stars) === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, rating_stars: num }))
                    }
                    className={`py-2 rounded-xl text-xs font-extrabold border transition ${
                      active
                        ? "bg-[#123B5D] text-[#F2C14E] border-[#123B5D]"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    {num} ★
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Motivo del descuento de estrellas{" "}
                {isLoweringStars
                  ? "(OBLIGATORIO)"
                  : "(opcional si no descuentas)"}
              </label>
              <input
                type="text"
                required={isLoweringStars}
                placeholder="Ej: Envió producto diferente o demora sin avisar"
                value={form.penalty_reason}
                onChange={(e) =>
                  setForm({ ...form, penalty_reason: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
              />
            </div>

            {form.penalty_history.length > 0 && (
              <div className="pt-2 border-t border-amber-200/80 space-y-1.5">
                <span className="text-[11px] font-extrabold uppercase text-amber-900 block">
                  Historial de faltas ({form.penalty_history.length})
                </span>
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {form.penalty_history.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="bg-white rounded-xl border border-amber-200 px-3 py-2 text-xs flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">
                          {item.from_stars ? `${item.from_stars} ★ → ` : ""}
                          {item.to_stars ?? form.rating_stars} ★
                          {item.date
                            ? ` · ${new Date(item.date).toLocaleDateString("es-CO")}`
                            : ""}
                        </p>
                        <p className="text-slate-600">{item.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePenalty(idx)}
                        className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-[#D94F4F] font-extrabold text-[11px] shrink-0"
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <label className="block text-xs font-bold text-slate-700">
            Pedidos completados
            <input
              type="number"
              min="0"
              step="1"
              value={form.completed_orders_count}
              onChange={(e) =>
                setForm({ ...form, completed_orders_count: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Devoluciones registradas
            <input
              type="number"
              min="0"
              step="1"
              value={form.returns_count}
              onChange={(e) =>
                setForm({ ...form, returns_count: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
            Métrica o nota adicional del vendedor (opcional)
            <input
              type="text"
              placeholder="Ej: Despacho rápido en menos de 24h"
              value={form.extra_metrics_note}
              onChange={(e) =>
                setForm({ ...form, extra_metrics_note: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 sm:col-span-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.is_verified)}
              onChange={(e) =>
                setForm({ ...form, is_verified: e.target.checked })
              }
            />
            Tienda verificada (sello oficial de verificación)
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-2xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-sm shadow"
        >
          {saving
            ? "Guardando..."
            : form.id
            ? "Guardar cambios del vendedor"
            : "Crear vendedor"}
        </button>
      </form>

      <div className="lg:col-span-5 space-y-3">
        <h3 className="text-lg font-extrabold text-slate-900">
          Vendedores registrados ({sellers.length})
        </h3>
        {sellers.map((s) => {
          const stars = normalizeIntegerStars(s.rating_stars ?? 5);
          const historyCount = normalizePenaltyHistory(s.penalty_history).length;
          return (
            <div
              key={s.id}
              onClick={() => handleSelectSeller(s)}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3 shadow-sm cursor-pointer hover:border-[#123B5D]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={
                    s.avatar_url ||
                    "https://placehold.co/80x80/e2e8f0/123B5D?text=Tienda"
                  }
                  alt={s.name}
                  className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-100"
                />
                <div className="min-w-0">
                  <p className="font-bold text-sm text-slate-900 truncate">
                    {s.name}{" "}
                    {s.is_verified && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        Verificada
                      </span>
                    )}
                  </p>
                  <p className="text-xs font-bold text-[#123B5D]">
                    {stars} ★ · {s.tenure_label || "Tienda"}
                  </p>
                  {historyCount > 0 && (
                    <p className="text-[11px] text-red-700 truncate">
                      Faltas: {historyCount} · Último:{" "}
                      {s.penalty_reason || "Registrada"}
                    </p>
                  )}
                </div>
              </div>
              <span className="text-xs font-bold text-[#123B5D] shrink-0">
                Editar
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
