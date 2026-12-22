import React, { useState } from 'react';
import { Volume2, Sparkles } from 'lucide-react';
import SoundSettingsPanel from '../SoundSettingsPanel';
import LeaderControlPanel from '../LeaderControlPanel';

const BANNER_FADE_STORAGE_KEY = 'mc_banner_fade_v1';
const DEFAULT_BANNER_FADE = {
  durationMs: 7000,
  fadeMs: 400,
};

function readBannerFadeConfig() {
  if (typeof window === 'undefined') return DEFAULT_BANNER_FADE;
  try {
    const raw = window.localStorage.getItem(BANNER_FADE_STORAGE_KEY);
    if (!raw) return DEFAULT_BANNER_FADE;
    const parsed = JSON.parse(raw);
    return {
      durationMs: Number.isFinite(Number(parsed?.durationMs))
        ? Math.max(0, Math.min(60000, Number(parsed.durationMs)))
        : DEFAULT_BANNER_FADE.durationMs,
      fadeMs: Number.isFinite(Number(parsed?.fadeMs))
        ? Math.max(0, Math.min(3000, Number(parsed.fadeMs)))
        : DEFAULT_BANNER_FADE.fadeMs,
    };
  } catch {
    return DEFAULT_BANNER_FADE;
  }
}

export default function AdminSettingsTab({
  isLeadAdmin = false,
  leaderEmail = 'marketcolombia.oficial@gmail.com',
  currentUserEmail = '',
  soundEffectsActive = true,
  onToggleSoundPreference,
  customSoundsMap = {},
  twoFactorEnabled = true,
  setTwoFactorEnabled,
  newPinInput = '',
  setNewPinInput,
  onUpdatePinAnd2FA,
  newAdminEmail = '',
  setNewAdminEmail,
  extraAdmins = [],
  onAddExtraAdmin,
  onRemoveExtraAdmin,
  settingsForm,
  setSettingsForm,
  onSaveSettings,
  onRefreshData,
  bannerFadeConfig = null,
  onBannerFadeChange = null,
}) {
  const [localFade, setLocalFade] = useState(() =>
    bannerFadeConfig ? { ...DEFAULT_BANNER_FADE, ...bannerFadeConfig } : readBannerFadeConfig()
  );
  const [fadeSavedNotice, setFadeSavedNotice] = useState('');

  const activeFade = bannerFadeConfig
    ? { ...DEFAULT_BANNER_FADE, ...bannerFadeConfig }
    : localFade;

  const updateFadeField = (field, rawValue) => {
    const num = Math.max(0, Number(rawValue) || 0);
    const next = { ...activeFade, [field]: num };
    setLocalFade(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BANNER_FADE_STORAGE_KEY, JSON.stringify(next));
      } catch {}
    }
    if (typeof onBannerFadeChange === 'function') {
      onBannerFadeChange(next);
    }
    setFadeSavedNotice('Ajuste guardado localmente.');
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-3">
        <h2 className="text-lg font-extrabold text-[#F2C14E] flex items-center gap-2">
          <Volume2 className="w-5 h-5" /> Sonidos interactivos suaves
        </h2>
        <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-slate-900 border border-slate-800 cursor-pointer">
          <div>
            <p className="text-sm font-bold text-white">
              Activar sonidos suaves en acciones clave
            </p>
            <p className="text-xs text-slate-400">
              Reproduce un tono discreto al guardar, publicar o editar en la tienda.
            </p>
          </div>
          <input
            type="checkbox"
            checked={soundEffectsActive}
            onChange={(e) => onToggleSoundPreference(e.target.checked)}
            className="w-4 h-4"
          />
        </label>
      </div>

      <div className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[#F2C14E] flex items-center gap-2">
              <Sparkles className="w-5 h-5" /> Duración y desvanecimiento del banner
            </h2>
            <p className="text-xs text-slate-400">
              Usa 0 ms en duración visible para mantener el aviso fijo hasta cerrarlo.
            </p>
          </div>
          {fadeSavedNotice && (
            <span className="text-xs font-bold text-emerald-300">{fadeSavedNotice}</span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-200">
              Tiempo visible (ms)
            </label>
            <input
              type="number"
              min={0}
              max={60000}
              step={500}
              value={activeFade.durationMs}
              onChange={(e) => updateFadeField('durationMs', e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-200">
              Duración del desvanecimiento (ms)
            </label>
            <input
              type="number"
              min={0}
              max={3000}
              step={100}
              value={activeFade.fadeMs}
              onChange={(e) => updateFadeField('fadeMs', e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>
      </div>

      <div className="mc-holo-panel rounded-3xl p-4">
        <SoundSettingsPanel initialSoundsMap={customSoundsMap} onSaved={onRefreshData} />
      </div>

      <div className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-5">
        <div>
          <h2 className="text-lg font-extrabold text-[#F2C14E]">
            Administradores y Doble Barrera
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Cuenta líder fija: <strong>{leaderEmail}</strong>.
          </p>
        </div>

        <form
          onSubmit={onUpdatePinAnd2FA}
          className="space-y-3 border-b border-slate-800 pb-5"
        >
          <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={twoFactorEnabled}
              disabled={!isLeadAdmin}
              onChange={(e) => setTwoFactorEnabled(e.target.checked)}
            />
            Exigir segunda barrera con PIN al entrar al panel
          </label>

          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                PIN actual o nuevo (4 a 6 dígitos)
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={newPinInput}
                disabled={!isLeadAdmin}
                onChange={(e) => setNewPinInput(e.target.value)}
                className="w-40 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={!isLeadAdmin}
              className="bg-[#F2C14E] disabled:opacity-50 text-slate-950 font-extrabold px-4 py-2 rounded-xl text-xs"
            >
              Guardar PIN / 2FA
            </button>
          </div>
        </form>

        <div className="space-y-3">
          <h3 className="text-sm font-extrabold text-white">
            Correos administradores adicionales
          </h3>
          <form onSubmit={onAddExtraAdmin} className="flex gap-2">
            <input
              type="email"
              placeholder="correo@ejemplo.com"
              value={newAdminEmail}
              disabled={!isLeadAdmin}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              disabled={!isLeadAdmin}
              className="bg-emerald-500 disabled:opacity-50 text-slate-950 font-extrabold px-4 py-2 rounded-xl text-xs"
            >
              Agregar correo
            </button>
          </form>

          {extraAdmins.map((em) => (
            <div key={em} className="py-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">{em}</span>
              {isLeadAdmin && (
                <button
                  type="button"
                  onClick={() => onRemoveExtraAdmin(em)}
                  className="text-rose-300 font-bold hover:underline"
                >
                  Quitar
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <form
        onSubmit={onSaveSettings}
        className="mc-holo-panel mc-holo-3d-card rounded-3xl p-6 space-y-4"
      >
        <h2 className="text-lg font-extrabold text-[#F2C14E]">
          Identidad y correo de contacto
        </h2>
        <input
          type="text"
          value={settingsForm.store_name}
          onChange={(e) =>
            setSettingsForm({ ...settingsForm, store_name: e.target.value })
          }
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
        />
        <input
          type="text"
          value={settingsForm.slogan}
          onChange={(e) =>
            setSettingsForm({ ...settingsForm, slogan: e.target.value })
          }
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
        />
        <input
          type="text"
          value={settingsForm.sub_slogan}
          onChange={(e) =>
            setSettingsForm({ ...settingsForm, sub_slogan: e.target.value })
          }
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
        />
        <input
          type="email"
          value={settingsForm.contact_email}
          onChange={(e) =>
            setSettingsForm({ ...settingsForm, contact_email: e.target.value })
          }
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
        />
        <button
          type="submit"
          className="bg-[#F2C14E] text-slate-950 font-extrabold px-6 py-2.5 rounded-xl text-sm"
        >
          Guardar configuración
        </button>
      </form>

      <div className="mc-holo-panel rounded-3xl p-4">
        <LeaderControlPanel
          currentUserEmail={currentUserEmail}
          leaderEmail={leaderEmail}
          onSaved={onRefreshData}
        />
      </div>
    </div>
  );
}
