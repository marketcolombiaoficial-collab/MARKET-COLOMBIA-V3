import React, { useState, useEffect, useRef } from 'react';
import { Volume2, Upload, RotateCcw, Play, Pause } from 'lucide-react';
import {
  MAX_SOUND_DURATION_SEC,
  isSoundEnabled,
  setSoundEnabled,
  getCustomSoundsMap,
  setGlobalCustomSounds,
  saveCustomSoundEntry,
  validateAudioDuration,
  readFileAsDataUrl,
  pauseAllSounds,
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
  const [playingKey, setPlayingKey] = useState('');
  const previewAudioRef = useRef(null);

  useEffect(() => {
    if (initialSoundsMap && typeof initialSoundsMap === 'object') {
      setCustomMap((prev) => ({ ...initialSoundsMap, ...prev }));
      setGlobalCustomSounds(initialSoundsMap);
    }
  }, [initialSoundsMap]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      pauseAllSounds();
    };
  }, []);

  const stopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    pauseAllSounds();
    setPlayingKey('');
  };

  const syncSoundsToStore = async (nextMap) => {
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
      // Mantiene guardado local si la columna aún no existe
    }
  };

  const handleToggle = (checked) => {
    setSoundEnabled(checked);
    setEnabled(checked);
    if (!checked) {
      stopPreview();
      setStatusText('Sonidos silenciados.');
    } else {
      setStatusText('Sonidos activados.');
      playSoftSound('success');
    }
  };

  const handlePlaySound = (kind) => {
    if (!enabled) return;
    stopPreview();
    const entry = customMap[kind];
    const url = typeof entry === 'string' ? entry : entry?.url;

    if (url) {
      const audio = new Audio(url);
      audio.volume = 0.65;
      previewAudioRef.current = audio;
      setPlayingKey(kind);
      setStatusText('Reproduciendo...');
      audio.onended = () => {
        setPlayingKey('');
        setStatusText('Listo');
      };
      audio.play().catch(() => {
        setPlayingKey('');
      });
      return;
    }

    playSoftSound(kind);
    setStatusText('Reproduciendo tono base...');
  };

  const handlePauseSound = () => {
    stopPreview();
    setStatusText('Reproducción pausada.');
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
      const { error } = await supabase.storage
        .from('market-images')
        .upload(path, file, { upsert: true });

      if (!error) {
        const { data: pub } = supabase.storage.from('market-images').getPublicUrl(path);
        if (pub?.publicUrl) {
          finalSource = pub.publicUrl;
        }
      }

      const soundPayload = {
        url: finalSource,
        name: file.name,
        updatedAt: new Date().toISOString(),
      };
      const nextMap = saveCustomSoundEntry(kind, soundPayload);
      await syncSoundsToStore(nextMap);
      setStatusText(
        `Sonido guardado (${duration.toFixed(1)} s, máx. ${MAX_SOUND_DURATION_SEC} s).`
      );
      handlePlaySound(kind);
    } catch (err) {
      setStatusText(err?.message || 'No se pudo adjuntar el audio.');
    } finally {
      setBusyKey('');
    }
  };

  const handleResetOne = async (kind) => {
    stopPreview();
    const nextMap = saveCustomSoundEntry(kind, null);
    await syncSoundsToStore(nextMap);
    setStatusText('Efecto restaurado por defecto.');
    playSoftSound(kind);
  };

  const handleResetAll = async () => {
    stopPreview();
    setGlobalCustomSounds({});
    try {
      localStorage.removeItem('mc_custom_sounds_v1');
    } catch {
      // Ignorar
    }
    setCustomMap({});
    try {
      await supabase
        .from('store_settings')
        .update({ custom_sounds: {}, updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (typeof onSaved === 'function') {
        onSaved();
      }
    } catch {
      // Ignorar
    }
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
            Adjunta tus propios archivos de hasta {MAX_SOUND_DURATION_SEC} segundos, pruébalos,
            púsalos o déjalos por defecto.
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
          const isCurrentPlaying = playingKey === ev.key;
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
                  onClick={() => handlePlaySound(ev.key)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#123B5D] font-bold text-[#123B5D]"
                >
                  <Play className="w-3 h-3" /> Probar
                </button>

                <button
                  type="button"
                  onClick={handlePauseSound}
                  disabled={!isCurrentPlaying && !playingKey}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-slate-500 font-bold text-slate-700 disabled:opacity-40"
                >
                  <Pause className="w-3 h-3" /> Pausa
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
