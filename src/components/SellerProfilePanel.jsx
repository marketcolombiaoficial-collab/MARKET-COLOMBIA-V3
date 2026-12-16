import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

function clampIntStars(val) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 5;
  return Math.min(5, Math.max(1, n));
}

function getPenaltyHistory(seller) {
  if (Array.isArray(seller?.penalty_history) && seller.penalty_history.length > 0) {
    return seller.penalty_history;
  }
  if (seller?.penalty_reason && String(seller.penalty_reason).trim()) {
    return [
      {
        id: `legacy-${seller.id || Date.now()}`,
        date: seller.penalty_updated_at || seller.updated_at || new Date().toISOString(),
        previous_stars: 5,
        new_stars: clampIntStars(seller.rating_stars ?? 5),
        reason: String(seller.penalty_reason).trim(),
      },
    ];
  }
  return [];
}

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
    const stars = clampIntStars(seller.rating_stars ?? 5);
    const history = getPenaltyHistory(seller);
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
      penalty_history: history,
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

  async function handleRemovePenalty(penaltyId) {
    const currentHistory = Array.isArray(form.penalty_history)
      ? form.penalty_history
      : [];
    const nextHistory = currentHistory.filter(
      (item) => String(item.id) !== String(penaltyId)
    );
    const latestRemaining = nextHistory[0] || null;

    setForm((prev) => ({
      ...prev,
      penalty_history: nextHistory,
      penalty_reason: latestRemaining ? latestRemaining.reason : "",
    }));

    if (form.id) {
      const { error } = await supabase
        .from("sellers")
        .update({
          penalty_history: nextHistory,
          penalty_reason: latestRemaining ? latestRemaining.reason : null,
          penalty_updated_at: latestRemaining
            ? latestRemaining.date
            : new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", form.id);

      if (error) {
        setMessage(`Error al quitar la falta: ${error.message}`);
        return;
      }

      setMessage("Falta eliminada del historial del vendedor.");
      await loadSellers();
      if (typeof onSellersChanged === "function") {
        onSellersChanged();
      }
    } else {
      setMessage("Falta quitada del formulario.");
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

    const nextStars = clampIntStars(form.rating_stars);
    const loweredStars = Boolean(form.id) && nextStars < previousStars;
    const cleanReason = (form.penalty_reason || "").trim();

    if (loweredStars && !cleanReason) {
      setMessage(
        `Debes ingresar un motivo obligatorio para bajar las estrellas de ${previousStars} a ${nextStars}.`
      );
      return;
    }

    setSaving(true);

    const existingHistory = Array.isArray(form.penalty_history)
      ? form.penalty_history
      : [];
    const nextHistory = loweredStars
      ? [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: new Date().toISOString(),
            previous_stars: previousStars,
            new_stars: nextStars,
            reason: cleanReason,
          },
          ...existingHistory,
        ]
      : existingHistory;

    const baseSlug = makeSlug(form.slug || cleanName);
    const finalSlug = form.id
      ? baseSlug
      : `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`;

    const latestReason = nextHistory[0]?.reason || null;

    const payload = {
      name: cleanName,
      slug: finalSlug,
      avatar_url: form.avatar_url || "",
      description: (form.description || "").trim(),
      shipping_zones: (form.shipping_zones || "").trim(),
      tenure_label: (form.tenure_label || "").trim() || "1 año en la tienda",
      is_verified: Boolean(form.is_verified),
      rating_stars: nextStars,
      penalty_history: nextHistory,
      penalty_reason: latestReason,
      penalty_updated_at: loweredStars
        ? new Date().toISOString()
        : latestReason
        ? nextHistory[0]?.date
        : null,
      completed_orders_count: Math.max(0, Number(form.completed_orders_count) || 0),
      returns_count: Math.max(0, Number(form.returns_count) || 0),
      extra_metrics_note: (form.extra_metrics_note || "").trim(),
      updated_at: new Date().toISOString(),
    };

    let error;
    if (form.id) {
      const res = await supabase.from("sellers").update(payload).eq("id", form.id);
      error = res.error;
    } else {
      const res = await supabase.from("sellers").insert([payload]);
      error = res.error;
    }

    setSaving(false);
    if (error) {
      setMessage(`Error al guardar vendedor: ${error.message}`);
      return;
    }

    setMessage(
      form.id
        ? `Perfil de "${cleanName}" actualizado.`
        : `Vendedor "${cleanName}" creado correctamente.`
    );
    setPreviousStars(nextStars);
    setForm((prev) => ({
      ...prev,
      rating_stars: nextStars,
      penalty_reason: "",
      penalty_history: nextHistory,
    }));
    await loadSellers();
    if (!form.id) {
      setForm(EMPTY_SELLER);
    }
    if (typeof onSellersChanged === "function") {
      onSellersChanged();
    }
  }

  const isLoweringStars = Boolean(form.id) && clampIntStars(form.rating_stars) < previousStars;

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
              placeholder="Ej: Market Colombia"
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
                  {uploadingAvatar ? "Subiendo archivo..." : "Seleccionar archivo de imagen"}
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

          <label className="block text-xs font-bold text-slate-700">
            Reputación / Estrellas (1 a 5 enteros — control admin)
            <select
              value={clampIntStars(form.rating_stars)}
              onChange={(e) =>
                setForm({ ...form, rating_stars: clampIntStars(e.target.value) })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white font-bold"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "estrella" : "estrellas"} ({n} ★)
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-bold text-slate-700">
              Pedidos completados
              <input
                type="number"
                min="0"
                step="1"
                value={form.completed_orders_count}
                onChange={(e) =>
                  setForm({
                    ...form,
                    completed_orders_count: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                  })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Devoluciones
              <input
                type="number"
                min="0"
                step="1"
                value={form.returns_count}
                onChange={(e) =>
                  setForm({
                    ...form,
                    returns_count: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                  })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          {isLoweringStars && (
            <label className="block text-xs font-bold text-red-800 sm:col-span-2">
              Motivo obligatorio al bajar de {previousStars} a {clampIntStars(form.rating_stars)} estrellas *
              <input
                type="text"
                required
                placeholder="Ej: Reporte de caja vacía, demora injustificada o envío indebido"
                value={form.penalty_reason}
                onChange={(e) => setForm({ ...form, penalty_reason: e.target.value })}
                className="mt-1 w-full rounded-xl border border-red-300 bg-red-50/40 px-3 py-2 text-sm"
              />
            </label>
          )}

          {/* Historial de faltas acumulativo + quitar falta */}
          <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <span className="block text-xs font-extrabold text-slate-800">
              Historial de faltas del vendedor ({(form.penalty_history || []).length})
            </span>
            {(form.penalty_history || []).length === 0 ? (
              <p className="text-xs text-slate-500">Sin faltas registradas.</p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {(form.penalty_history || []).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-white border border-red-200 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-red-900">
                        {clampIntStars(item.previous_stars ?? 5)} ★ →{" "}
                        {clampIntStars(item.new_stars ?? 5)} ★ ·{" "}
                        {item.date
                          ? new Date(item.date).toLocaleDateString("es-CO")
                          : "Registro"}
                      </p>
                      <p className="text-slate-700 break-words">{item.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePenalty(item.id)}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold border border-red-200"
                    >
                      Quitar falta
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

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
              onChange={(e) => setForm({ ...form, is_verified: e.target.checked })}
            />
            Tienda verificada (sello oficial de verificación)
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-2xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-sm shadow"
        >
          {saving ? "Guardando..." : form.id ? "Guardar cambios del vendedor" : "Crear vendedor"}
        </button>
      </form>

      <div className="lg:col-span-5 space-y-3">
        <h3 className="text-lg font-extrabold text-slate-900">
          Vendedores registrados ({sellers.length})
        </h3>
        {sellers.map((s) => {
          const sStars = clampIntStars(s.rating_stars ?? 5);
          const sHistory = getPenaltyHistory(s);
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
                    {sStars} ★ · {s.tenure_label || "Tienda"}
                  </p>
                  {sHistory.length > 0 && (
                    <p className="text-[11px] text-red-700 truncate">
                      Faltas ({sHistory.length}): {sHistory[0].reason}
                    </p>
                  )}
                </div>
              </div>
              <span className="text-xs font-bold text-[#123B5D] shrink-0">Editar</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
