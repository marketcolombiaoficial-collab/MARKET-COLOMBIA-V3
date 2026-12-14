import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

const DEFAULT_SETTINGS = {
  id: 1,
  store_name: "Market Colombia",
  tagline: "",
  announcement: "",
  primary_color: "#123B5D",
  accent_color: "#F2C14E",
  free_shipping_min: 60000,
  max_delivery_attempts: 3,
  sounds_enabled: true,
  show_visited_history: true,
  show_mailbox: true,
};

export default function LeaderControlPanel({
  currentUserEmail,
  leaderEmail = "marketcolombia.oficial@gmail.com",
  onSaved,
}) {
  const isLeader =
    Boolean(currentUserEmail) &&
    Boolean(leaderEmail) &&
    currentUserEmail.trim().toLowerCase() === leaderEmail.trim().toLowerCase();

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [users, setUsers] = useState([]);
  const [reasons, setReasons] = useState({});
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setStatusMsg("");
    const { data: settingsData } = await supabase
      .from("store_settings")
      .select("*")
      .eq("id", 1)
      .single();

    if (settingsData) {
      setSettings({ ...DEFAULT_SETTINGS, ...settingsData, id: 1 });
    }

    const { data: usersData } = await supabase
      .from("platform_users")
      .select("*")
      .order("created_at", { ascending: false });

    if (Array.isArray(usersData)) {
      setUsers(usersData);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    if (!isLeader) return;
    setSaving(true);
    setStatusMsg("");

    const payload = {
      ...settings,
      id: 1,
      free_shipping_min: Number(settings.free_shipping_min) || 60000,
      max_delivery_attempts: Math.min(
        3,
        Math.max(1, Number(settings.max_delivery_attempts) || 3)
      ),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("store_settings")
      .upsert(payload, { onConflict: "id" });

    setSaving(false);
    if (error) {
      setStatusMsg(`Error al guardar ajustes: ${error.message}`);
      return;
    }
    setStatusMsg("Ajustes globales de Market Colombia guardados.");
    if (typeof onSaved === "function") onSaved();
  }

  async function toggleUserBlock(user) {
    if (!isLeader) return;
    const nextBlocked = !user.is_blocked;
    const reasonText =
      (reasons[user.id] ?? user.block_reason ?? "").trim() ||
      (nextBlocked ? "Infracción de políticas o actividad sospechosa" : "");

    const { error } = await supabase
      .from("platform_users")
      .update({
        is_blocked: nextBlocked,
        block_reason: nextBlocked ? reasonText : "",
        blocked_at: nextBlocked ? new Date().toISOString() : null,
      })
      .eq("id", user.id);

    if (!error) {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? {
                ...u,
                is_blocked: nextBlocked,
                block_reason: nextBlocked ? reasonText : "",
                blocked_at: nextBlocked ? new Date().toISOString() : null,
              }
            : u
        )
      );
      setStatusMsg(
        nextBlocked
          ? `Usuario ${user.email} bloqueado.`
          : `Usuario ${user.email} desbloqueado.`
      );
    }
  }

  if (!isLeader) {
    return (
      <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-semibold">
        Solo la <strong>cuenta líder</strong> ({leaderEmail}) puede modificar ajustes
        globales, diseño de la tienda o bloquear/desbloquear usuarios.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-100 text-slate-900 text-xs font-bold">
          {statusMsg}
        </div>
      )}

      <form
        onSubmit={handleSaveSettings}
        className="space-y-4 p-6 border border-slate-200 rounded-3xl bg-white shadow-sm"
      >
        <h3 className="text-lg font-extrabold text-[#123B5D]">
          Control Maestro de Cuenta Líder — Ajustes Globales y Diseño
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block text-xs font-bold text-slate-700">
            Nombre de la tienda
            <input
              type="text"
              className="mt-1 w-full border border-slate-300 rounded-xl p-2.5 text-sm"
              value={settings.store_name}
              onChange={(e) =>
                setSettings({ ...settings, store_name: e.target.value })
              }
              required
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Umbral envío gratis en carrito (COP)
            <input
              type="number"
              className="mt-1 w-full border border-slate-300 rounded-xl p-2.5 text-sm"
              value={settings.free_shipping_min}
              onChange={(e) =>
                setSettings({ ...settings, free_shipping_min: e.target.value })
              }
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Color principal
            <input
              type="color"
              className="mt-1 h-10 w-20 border rounded-xl p-1"
              value={settings.primary_color}
              onChange={(e) =>
                setSettings({ ...settings, primary_color: e.target.value })
              }
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Color de acento
            <input
              type="color"
              className="mt-1 h-10 w-20 border rounded-xl p-1"
              value={settings.accent_color}
              onChange={(e) =>
                setSettings({ ...settings, accent_color: e.target.value })
              }
            />
          </label>
        </div>

        <label className="block text-xs font-bold text-slate-700">
          Anuncio superior / eslogan
          <input
            type="text"
            className="mt-1 w-full border border-slate-300 rounded-xl p-2.5 text-sm"
            value={settings.announcement}
            onChange={(e) =>
              setSettings({ ...settings, announcement: e.target.value })
            }
          />
        </label>

        <div className="flex flex-wrap gap-6 text-xs font-bold text-slate-700">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.sounds_enabled)}
              onChange={(e) =>
                setSettings({ ...settings, sounds_enabled: e.target.checked })
              }
            />
            Sonidos interactivos activos
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.show_visited_history)}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  show_visited_history: e.target.checked,
                })
              }
            />
            Historial de visitados activo
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.show_mailbox)}
              onChange={(e) =>
                setSettings({ ...settings, show_mailbox: e.target.checked })
              }
            />
            Buzón / mensajería activo
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white text-xs font-extrabold"
        >
          {saving ? "Guardando..." : "Guardar configuración global"}
        </button>
      </form>

      <div className="space-y-3 p-6 border border-slate-200 rounded-3xl bg-white shadow-sm">
        <h3 className="text-lg font-extrabold text-[#123B5D]">
          Usuarios y cuentas registradas (incluye proveedor Google al activarse)
        </h3>

        {users.length === 0 ? (
          <p className="text-xs text-slate-500">
            Aún no hay registros en <code>platform_users</code>.
          </p>
        ) : (
          <div className="space-y-2">
            {users.map((u) => (
              <div
                key={u.id}
                className="p-3.5 border border-slate-200 rounded-2xl flex flex-col md:flex-row md:items-center md:justify-between gap-3"
              >
                <div className="text-xs">
                  <div className="font-bold text-slate-900">
                    {u.email}{" "}
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {u.auth_provider || "email"}
                    </span>{" "}
                    <span
                      className={`px-2 py-0.5 rounded ${
                        u.is_blocked
                          ? "bg-red-100 text-red-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {u.is_blocked ? "Bloqueado" : "Activo"}
                    </span>
                  </div>
                  {u.full_name && (
                    <div className="text-slate-600 mt-0.5">{u.full_name}</div>
                  )}
                  {u.block_reason && (
                    <div className="text-red-700 font-semibold mt-0.5">
                      Motivo: {u.block_reason}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Motivo del bloqueo o sanción"
                    className="border border-slate-300 rounded-xl px-3 py-1.5 text-xs"
                    value={reasons[u.id] ?? u.block_reason ?? ""}
                    onChange={(e) =>
                      setReasons((prev) => ({ ...prev, [u.id]: e.target.value }))
                    }
                  />
                  <button
                    type="button"
                    onClick={() => toggleUserBlock(u)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white ${
                      u.is_blocked
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : "bg-red-600 hover:bg-red-700"
                    }`}
                  >
                    {u.is_blocked ? "Desbloquear" : "Bloquear"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
