import React, { useEffect, useState } from 'react';
import {
  Palette,
  LayoutGrid,
  Globe,
  RotateCcw,
  Eye,
  UploadCloud,
  ArrowUp,
  ArrowDown,
  ShieldAlert,
} from 'lucide-react';
import {
  THEME_PRESETS,
  TABS_STYLE_OPTIONS,
  DEFAULT_MASTER_CONFIG,
  resolveMasterConfig,
  buildThemeCssVars,
} from '../../config/storeDefaults';

const ROLLBACK_STORAGE_KEY = 'mc_master_config_snapshot_v1';

function readSnapshot() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ROLLBACK_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function MasterControlPanel({
  storeSettings = {},
  onPreviewMasterConfig,
  onSaveMasterConfig,
  disabled = false,
}) {
  const [draft, setDraft] = useState(() => resolveMasterConfig(storeSettings));
  const [snapshot, setSnapshot] = useState(() => readSnapshot());
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    setDraft(resolveMasterConfig(storeSettings));
  }, [storeSettings]);

  const emitPreview = (nextConfig) => {
    if (typeof onPreviewMasterConfig === 'function') {
      onPreviewMasterConfig(nextConfig);
    }
  };

  const updateDraft = (updater) => {
    setDraft((prev) => {
      const base = resolveMasterConfig({ master_config: prev });
      const next = typeof updater === 'function' ? updater(base) : { ...base, ...updater };
      const normalized = resolveMasterConfig({ master_config: next });
      emitPreview(normalized);
      return normalized;
    });
    setStatusMsg('Borrador actualizado (usa "Publicar cambios" para guardar en la tienda).');
  };

  const handleSelectPreset = (presetId) => {
    const preset = THEME_PRESETS[presetId];
    if (!preset) return;
    updateDraft((prev) => ({
      ...prev,
      theme_preset: preset.id,
      custom_colors: {
        primary: preset.primary,
        primaryDark: preset.primaryDark,
        accent: preset.accent,
        accentText: preset.accentText,
        bg: preset.bg,
        surface: preset.surface,
      },
    }));
  };

  const handleMoveSection = (index, delta) => {
    updateDraft((prev) => {
      const list = [...(prev.home_sections || [])].sort((a, b) => a.order - b.order);
      const target = index + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[index], list[target]] = [list[target], list[index]];
      const reindexed = list.map((sec, idx) => ({ ...sec, order: idx + 1 }));
      return { ...prev, home_sections: reindexed };
    });
  };

  const handleToggleSection = (sectionId) => {
    updateDraft((prev) => ({
      ...prev,
      home_sections: (prev.home_sections || []).map((sec) =>
        sec.id === sectionId ? { ...sec, enabled: !sec.enabled } : sec
      ),
    }));
  };

  const handleSectionText = (sectionId, field, value) => {
    updateDraft((prev) => ({
      ...prev,
      home_sections: (prev.home_sections || []).map((sec) =>
        sec.id === sectionId ? { ...sec, [field]: value } : sec
      ),
    }));
  };

  const handleToggleNavLink = (linkId) => {
    updateDraft((prev) => ({
      ...prev,
      nav_links: (prev.nav_links || []).map((lnk) =>
        lnk.id === linkId ? { ...lnk, enabled: !lnk.enabled } : lnk
      ),
    }));
  };

  const handlePublish = async () => {
    if (disabled || typeof onSaveMasterConfig !== 'function') return;
    setSaving(true);
    setStatusMsg('');
    try {
      const currentPublished = resolveMasterConfig(storeSettings);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(ROLLBACK_STORAGE_KEY, JSON.stringify(currentPublished));
        } catch {}
      }
      setSnapshot(currentPublished);
      const result = await onSaveMasterConfig(draft);
      setStatusMsg(result?.message || 'Control Maestro publicado.');
    } catch (err) {
      setStatusMsg(err?.message || 'No se pudo publicar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async () => {
    const target = snapshot || DEFAULT_MASTER_CONFIG;
    const normalized = resolveMasterConfig({ master_config: target });
    setDraft(normalized);
    emitPreview(normalized);
    if (typeof onSaveMasterConfig === 'function') {
      setSaving(true);
      try {
        await onSaveMasterConfig(normalized);
        setStatusMsg('Rollback aplicado al último respaldo.');
      } finally {
        setSaving(false);
      }
    }
  };

  const sortedSections = [...(draft.home_sections || [])].sort((a, b) => a.order - b.order);
  const previewVars = buildThemeCssVars(draft);

  return (
    <div
      style={previewVars}
      className="bg-white border-2 border-[#123B5D]/20 rounded-3xl p-6 space-y-6 shadow-[0_4px_0_#123B5D]/15"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase bg-[#123B5D] text-[#F2C14E] px-2.5 py-0.5 rounded-full">
            Actualización 3B · Sin código
          </span>
          <h2 className="text-xl font-black text-[#123B5D] mt-1.5">
            Control Maestro Visual (Estilo Shopify)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Cambia colores, estilos de pestañas, URL/enlaces y bloques de portada sin editar código raíz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => emitPreview(draft)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-extrabold text-slate-800"
          >
            <Eye className="w-3.5 h-3.5" /> Vista previa
          </button>
          <button
            type="button"
            disabled={saving || disabled}
            onClick={handleRollback}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-xs font-extrabold text-amber-950"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Rollback
          </button>
          <button
            type="button"
            disabled={saving || disabled}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2C14E] hover:bg-amber-400 disabled:opacity-50 text-[#123B5D] border-2 border-[#123B5D] shadow-[0_2px_0_#123B5D] text-xs font-black"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            {saving ? 'Publicando...' : 'Publicar cambios'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-2xl bg-slate-900 text-amber-200 px-4 py-2.5 text-xs font-bold">
          {statusMsg}
        </div>
      )}

      {/* 1. Presets de paleta y colores */}
      <div className="space-y-3">
        <h3 className="text-sm font-black text-[#123B5D] flex items-center gap-2">
          <Palette className="w-4 h-4" /> 1. Paleta y tokens de color (1 clic)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {Object.values(THEME_PRESETS).map((preset) => {
            const active = draft.theme_preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`text-left p-3 rounded-2xl border-2 transition ${
                  active
                    ? 'border-[#123B5D] bg-sky-50 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900">{preset.label}</span>
                  <div className="flex items-center gap-1">
                    <span
                      className="w-4 h-4 rounded-full border border-black/15"
                      style={{ backgroundColor: preset.primary }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-black/15"
                      style={{ backgroundColor: preset.accent }}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">{preset.description}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {[
            ['primary', 'Color principal'],
            ['accent', 'Color acento'],
            ['bg', 'Fondo general'],
            ['surface', 'Superficie / tarjetas'],
          ].map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
            >
              <span>{label}</span>
              <input
                type="color"
                value={draft.custom_colors?.[key] || '#123B5D'}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    custom_colors: { ...prev.custom_colors, [key]: e.target.value },
                  }))
                }
                className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
              />
            </label>
          ))}
        </div>
      </div>

      {/* 2. Estilos de pestañas en Perfil y Admin */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          ['profile_tabs_style', 'Estilo de pestañas en Mi Perfil'],
          ['admin_tabs_style', 'Estilo de pestañas en Admin'],
        ].map(([field, title]) => (
          <div key={field} className="space-y-2 p-4 rounded-2xl border border-slate-200 bg-slate-50">
            <h3 className="text-xs font-black text-[#123B5D]">{title}</h3>
            <div className="grid grid-cols-3 gap-2">
              {TABS_STYLE_OPTIONS.map((opt) => {
                const selected = draft[field] === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, [field]: opt.id }))}
                    className={`p-2 rounded-xl border text-left transition ${
                      selected
                        ? 'border-[#123B5D] bg-[#123B5D] text-white'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    <p className="text-[11px] font-black">{opt.label}</p>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* 3. URL, logo, redes y menú */}
      <div className="space-y-3">
        <h3 className="text-sm font-black text-[#123B5D] flex items-center gap-2">
          <Globe className="w-4 h-4" /> 2. Dominio, logo, redes y menú superior
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="url"
            placeholder="URL principal (ej. https://market-colombia-v3.vercel.app)"
            value={draft.site_url || ''}
            onChange={(e) => updateDraft((prev) => ({ ...prev, site_url: e.target.value }))}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="url"
            placeholder="URL del logo (Cloudinary/CDN)"
            value={draft.logo_url || ''}
            onChange={(e) => updateDraft((prev) => ({ ...prev, logo_url: e.target.value }))}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="text"
            placeholder="WhatsApp soporte (ej. 573001234567)"
            value={draft.whatsapp_support || ''}
            onChange={(e) =>
              updateDraft((prev) => ({ ...prev, whatsapp_support: e.target.value }))
            }
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="text"
            placeholder="Nota del pie de página"
            value={draft.footer_note || ''}
            onChange={(e) => updateDraft((prev) => ({ ...prev, footer_note: e.target.value }))}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(draft.nav_links || []).map((lnk) => (
            <label
              key={lnk.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={lnk.enabled !== false}
                onChange={() => handleToggleNavLink(lnk.id)}
                className="accent-[#123B5D]"
              />
              <span>{lnk.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* 4. Secciones / bloques del inicio */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-black text-[#123B5D] flex items-center gap-2">
          <LayoutGrid className="w-4 h-4" /> 3. Bloques de portada (orden y visibilidad)
        </h3>
        {sortedSections.map((sec, idx) => (
          <div
            key={sec.id}
            className="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <input
                type="checkbox"
                checked={sec.enabled !== false}
                onChange={() => handleToggleSection(sec.id)}
                className="accent-[#123B5D]"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-slate-900">{sec.label || sec.id}</p>
                {sec.type === 'announcement' && (
                  <input
                    type="text"
                    value={sec.text || ''}
                    onChange={(e) => handleSectionText(sec.id, 'text', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                  />
                )}
                {sec.type === 'hero' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                    <input
                      type="text"
                      placeholder="Texto del botón"
                      value={sec.ctaLabel || ''}
                      onChange={(e) => handleSectionText(sec.id, 'ctaLabel', e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                    />
                    <input
                      type="url"
                      placeholder="Imagen de portada (opcional)"
                      value={sec.imageUrl || ''}
                      onChange={(e) => handleSectionText(sec.id, 'imageUrl', e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => handleMoveSection(idx, -1)}
                className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-35"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === sortedSections.length - 1}
                onClick={() => handleMoveSection(idx, 1)}
                className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-35"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 5. Modo mantenimiento */}
      <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/60 space-y-2">
        <label className="flex items-center gap-2 text-xs font-black text-rose-950 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(draft.maintenance_mode)}
            onChange={(e) =>
              updateDraft((prev) => ({ ...prev, maintenance_mode: e.target.checked }))
            }
            className="accent-rose-700"
          />
          <ShieldAlert className="w-4 h-4 text-rose-700" /> Activar aviso de mantenimiento en portada
        </label>
        <input
          type="text"
          value={draft.maintenance_message || ''}
          onChange={(e) =>
            updateDraft((prev) => ({ ...prev, maintenance_message: e.target.value }))
          }
          className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-slate-900"
        />
      </div>
    </div>
  );
}
