import React, { useState } from 'react';
import { Volume2, Upload, RotateCcw, Play } from 'lucide-react';
import {
  MAX_SOUND_DURATION_SEC,
  isSoundEnabled,
  setSoundEnabled,
  getCustomSoundsMap,
  setCustomSoundSource,
  resetSoundToDefault,
  resetAllSoundsToDefault,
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

export default function SoundSettingsPanel({ compact = false }) {
  const [enabled, setEnabled] = useState(() => isSoundEnabled());
  const [customMap, setCustomMap] = useState(() => getCustomSoundsMap());
  const [statusText, setStatusText] = useState('');
  const [busyKey, setBusyKey] = useState('');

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

      // Si existe bucket en Supabase Storage, intentamos subir para tener URL persistente
      try {
        const ext = file.name.split('.').pop() || 'mp3';
        const path = `sounds/${kind}-${Date.now()}.${ext}`;
        const { error } = await supabase.storage.from('market-images').upload(path, file);
        if (!error) {
          const { data: pub } = supabase.storage.from('market-images').getPublicUrl(path);
          if (pub?.publicUrl) {
            finalSource = pub.publicUrl;
          }
        }
      } catch {
        // Conserva data URL local si Storage no aplica
      }

      const updated = setCustomSoundSource(kind, finalSource);
      setCustomMap({ ...updated });
      setStatusText(
        `Audio asignado (${duration.toFixed(1)} s, máx. ${MAX_SOUND_DURATION_SEC} s).`
      );
      playSoftSound(kind);
    } catch (err) {
      setStatusText(err?.message || 'No se pudo adjuntar el audio.');
    } finally {
      setBusyKey('');
    }
  };

  const handleResetOne = (kind) => {
    const updated = resetSoundToDefault(kind);
    setCustomMap({ ...updated });
    setStatusText('Efecto restaurado por defecto.');
    playSoftSound(kind);
  };

  const handleResetAll = () => {
    resetAllSoundsToDefault();
    setCustomMap({});
    setStatusText('Todos los sonidos volvieron a su configuración por defecto.');
    playSoftSound('success');
  };

  return (
    <div
      className={`bg-white rounded-3xl border border-slate-200 shadow-sm space-y-4 ${
        compact ? 'p-4' : 'p-6'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-[#123B5D] flex items-center gap-2">
            <Volume2 className="w-4 h-4" /> Sonidos interactivos (máx. {MAX_SOUND_DURATION_SEC} s)
          </h3>
          <p className="text-xs text-slate-500">
            Usa los sonidos por defecto o adjunta tus propios archivos de hasta{' '}
            {MAX_SOUND_DURATION_SEC} segundos.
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
