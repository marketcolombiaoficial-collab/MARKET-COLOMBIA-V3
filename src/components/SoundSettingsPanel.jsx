import React, { useState, useEffect } from 'react';
import { Volume2, Upload, RotateCcw, Play } from 'lucide-react';
import {
  MAX_SOUND_DURATION_SEC,
  isSoundEnabled,
  setSoundEnabled,
  getCustomSoundsMap,
  setGlobalCustomSounds,
  validateAudioDuration,
  readFileAsDataUrl,
  playSoftSound,
} from '../utils/uiSounds';
import { supabase } from '../lib/supabaseClient';

const SOUND_EVENTS = [
  { key: 'tap', label: 'Toque / selección / filtro' },
  { key: 'success', label: 'Confirmación / guardado / éxito' },
  { key: 'edit', label: 'Edición / ajuste' },
];

export default function SoundSettingsPanel({ initialSoundsMap = null, onSaved = null }) {
  const [enabled, setEnabled] = useState(() => isSoundEnabled());
  const [customMap, setCustomMap] = useState(() => getCustomSoundsMap());
  const [statusText, setStatusText] = useState('');
  const [busyKey, setBusyKey] = useState('');

  useEffect(() => {
    if (initialSoundsMap && typeof initialSoundsMap === 'object') {
      setCustomMap(initialSoundsMap);
      setGlobalCustomSounds(initialSoundsMap);
    }
  }, [initialSoundsMap]);

  const persistSoundsMap = async (nextMap) => {
    setCustomMap(nextMap);
    setGlobalCustomSounds(nextMap);
    try {
      await supabase
        .from('store_settings')
        .update({ custom_sounds: nextMap, updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (typeof onSaved === 'function') {
        onSaved();
      }
    } catch {
      // Si la columna custom_sounds aún no existe en store_settings, queda en respaldo local
    }
  };

  const handleToggle = (checked) => {
    setSoundEnabled(checked);
    setEnabled(checked);
    setStatusText(checked ? 'Sonidos activados.' : 'Sonidos silenciados.');
    if (checked) playSoftSound('success');
  };

  const handleAttachFile = async (kind, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyKey(kind);
    setStatusText('');

    try {
      const duration = await validateAudioDuration(file, MAX_SOUND_DURATION_SEC);
      let finalSource = await readFileAsDataUrl(file);

      const ext = file.name.split('.').pop() || 'mp3';
      const path = `sounds/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('market-images').upload(path, file);
      if (!error) {
        const { data: pub } = supabase.storage.from('market-images').getPublicUrl(path);
        if (pub?.publicUrl) {
          finalSource = pub.publicUrl;
        }
      }

      const nextMap = { ...customMap, [kind]: finalSource };
      await persistSoundsMap(nextMap);
      setStatusText(
        `Sonido guardado (${duration.toFixed(1)} s, máx. ${MAX_SOUND_DURATION_SEC} s) para toda la tienda.`
      );
      playSoftSound(kind);
    } catch (err) {
      setStatusText(err?.message || 'No se pudo adjuntar el audio.');
    } finally {
      setBusyKey('');
    }
  };

  const handleResetOne = async (kind) => {
    const nextMap = { ...customMap };
    delete nextMap[kind];
    await persistSoundsMap(nextMap);
    setStatusText('Efecto restaurado por defecto.');
    playSoftSound(kind);
  };

  const handleResetAll = async () => {
    await persistSoundsMap({});
    setStatusText('Todos los sonidos volvieron a por defecto.');
    playSoftSound('success');
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#123B5D] flex items-center gap-2">
            <Volume2 className="w-5 h-5" /> Sonidos interactivos de la tienda (máx.{' '}
            {MAX_SOUND_DURATION_SEC} s)
          </h2>
          <p className="text-xs text-slate-500">
            Solo administración: adjunta tus propios archivos de hasta {MAX_SOUND_DURATION_SEC}{' '}
            segundos para todo el que abra el link, o déjalos por defecto.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 cursor-pointer bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => handleToggle(e.target.checked)}
          />
          <span>{enabled ? 'Activados' : 'Silenciados'}</span>
        </label>
      </div>

      <div className="space-y-2.5">
        {SOUND_EVENTS.map((ev) => {
          const hasCustom = Boolean(customMap[ev.key]);
          return (
            <div
              key={ev.key}
              className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">{ev.label}</p>
                <p className="text-[11px] text-slate-500">
                  Estado: <strong>{hasCustom ? 'Archivo personalizado' : 'Por defecto'}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => playSoftSound(ev.key)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#123B5D] font-bold text-[#123B5D]"
                >
                  <Play className="w-3 h-3" /> Probar
                </button>

                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#123B5D] hover:bg-[#0C2942] text-white font-bold cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>{busyKey === ev.key ? 'Validando...' : 'Adjuntar'}</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => handleAttachFile(ev.key, e)}
                    className="hidden"
                  />
                </label>

                {hasCustom && (
                  <button
                    type="button"
                    onClick={() => handleResetOne(ev.key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold"
                  >
                    <RotateCcw className="w-3 h-3" /> Por defecto
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-xs font-semibold text-[#123B5D]">{statusText}</span>
        {Object.keys(customMap).length > 0 && (
          <button
            type="button"
            onClick={handleResetAll}
            className="text-xs font-bold text-[#D94F4F] hover:underline"
          >
            Restaurar todos por defecto
          </button>
        )}
      </div>
    </div>
  );
}
