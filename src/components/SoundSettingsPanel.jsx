import React, { useState, useEffect } from 'react';
import {
  Volume2,
  Upload,
  RotateCcw,
  Play,
  Pause,
  Minus,
  Plus,
  Save,
} from 'lucide-react';
import {
  MAX_SOUND_DURATION_SEC,
  MAX_SOUND_GAIN,
  isSoundEnabled,
  setSoundEnabled,
  getSoundVolume,
  setSoundVolume,
  getCustomSoundsMap,
  setGlobalCustomSounds,
  replaceAllCustomSounds,
  validateAudioDuration,
  subscribeSoundPlayer,
  playOrResumeSound,
  pauseSound,
  seekSound,
  playSoftSound,
} from '../utils/uiSounds';
import { supabase } from '../lib/supabaseClient';

const SOUND_EVENTS = [
  { key: 'tap', label: 'Toque / selección / filtro' },
  { key: 'success', label: 'Confirmación / guardado / éxito' },
  { key: 'edit', label: 'Edición / ajuste' },
];

function formatSec(sec) {
  const n = Number(sec) || 0;
  return `${n.toFixed(1)}s`;
}

export default function SoundSettingsPanel({ initialSoundsMap = null, onSaved = null }) {
  const [enabled, setEnabled] = useState(() => isSoundEnabled());
  const [savedMap, setSavedMap] = useState(() => getCustomSoundsMap());
  const [draftMap, setDraftMap] = useState(() => getCustomSoundsMap());
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('tap');
  const [player, setPlayer] = useState(() => ({
    eventKey: 'tap',
    hasAudio: false,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: getSoundVolume(),
  }));

  useEffect(() => {
    const unsub = subscribeSoundPlayer((state) => {
      setPlayer(state);
      if (state.eventKey) {
        setSelectedSlot(state.eventKey);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (initialSoundsMap && typeof initialSoundsMap === 'object') {
      const merged = setGlobalCustomSounds(initialSoundsMap);
      setSavedMap(merged);
      if (!hasUnsavedChanges) {
        setDraftMap(merged);
      }
    }
  }, [initialSoundsMap, hasUnsavedChanges]);

  const handleToggle = (checked) => {
    setSoundEnabled(checked);
    setEnabled(checked);
    if (!checked) {
      pauseSound();
      setStatusText('Sonidos silenciados.');
    } else {
      setStatusText('Sonidos activados.');
      playSoftSound('success');
    }
  };

  const handlePlayOrResume = async (kind) => {
    setSelectedSlot(kind);
    if (!enabled) {
      setStatusText('Activa los sonidos para reproducir.');
      return;
    }
    const candidateEntry = draftMap[kind] || savedMap[kind];
    const hasCustom = Boolean(
      typeof candidateEntry === 'string' ? candidateEntry : candidateEntry?.url
    );
    const started = await playOrResumeSound(kind, candidateEntry);
    if (!hasCustom) {
      setStatusText('Reproduciendo tono base.');
      return;
    }
    setStatusText(
      started
        ? `Reproduciendo (${Math.round(player.volume * 100)}% amplificación)...`
        : 'Reproducción pausada o pendiente.'
    );
  };

  const handlePause = () => {
    pauseSound();
    setStatusText(`Pausado en ${formatSec(player.currentTime)}.`);
  };

  const handleChangeVolume = (nextVal) => {
    const updated = setSoundVolume(nextVal);
    setStatusText(`Nivel de sonido: ${Math.round(updated * 100)}%.`);
  };

  const handleSeekBar = (e) => {
    const val = Number(e.target.value) || 0;
    seekSound(val);
    setStatusText(`Posición: ${formatSec(val)}.`);
  };

  const handleAttachFile = async (kind, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyKey(kind);
    setStatusText('');

    try {
      const duration = await validateAudioDuration(file, MAX_SOUND_DURATION_SEC);
      const ext = (file.name.split('.').pop() || 'mp3').toLowerCase();
      const path = `sounds/${kind}-${Date.now()}.${ext}`;

      const { error } = await supabase.storage
        .from('market-images')
        .upload(path, file, { upsert: true });

      if (error) {
        setStatusText('Error al subir al bucket: ' + error.message);
        return;
      }

      const { data: pub } = supabase.storage.from('market-images').getPublicUrl(path);
      if (!pub?.publicUrl) {
        setStatusText('No se obtuvo enlace público del bucket.');
        return;
      }

      const soundPayload = {
        url: pub.publicUrl,
        name: file.name,
        duration,
        updatedAt: new Date().toISOString(),
      };

      const nextDraft = { ...draftMap, [kind]: soundPayload };
      setDraftMap(nextDraft);
      setHasUnsavedChanges(true);
      setSelectedSlot(kind);
      setStatusText(
        `Adjuntado (${formatSec(duration)}). Pulsa "Guardar" para aplicarlo en todos los dispositivos.`
      );
      await playOrResumeSound(kind, soundPayload);
    } catch (err) {
      setStatusText(err?.message || 'No se pudo adjuntar el audio.');
    } finally {
      setBusyKey('');
    }
  };

  const handleResetOneDraft = (kind) => {
    pauseSound();
    const nextDraft = { ...draftMap };
    delete nextDraft[kind];
    setDraftMap(nextDraft);
    setHasUnsavedChanges(true);
    setStatusText('Cambio a por defecto listo. Pulsa "Guardar" para confirmar.');
  };

  const handleSaveChanges = async () => {
    setIsSaving(true);
    setStatusText('Guardando en la tienda...');
    try {
      const { data: existingRow } = await supabase
        .from('store_settings')
        .select('id')
        .eq('id', 1)
        .maybeSingle();

      let dbError = null;
      if (existingRow) {
        const res = await supabase
          .from('store_settings')
          .update({ custom_sounds: draftMap, updated_at: new Date().toISOString() })
          .eq('id', 1);
        dbError = res.error;
      } else {
        const res = await supabase
          .from('store_settings')
          .insert({ id: 1, custom_sounds: draftMap, updated_at: new Date().toISOString() });
        dbError = res.error;
      }

      if (dbError) {
        setStatusText('Guardado en este equipo, pero revisa Supabase: ' + dbError.message);
      } else {
        setStatusText('Guardado y sincronizado para todos los dispositivos.');
      }

      const committed = replaceAllCustomSounds(draftMap);
      setSavedMap(committed);
      setDraftMap(committed);
      setHasUnsavedChanges(false);

      if (typeof onSaved === 'function') {
        onSaved(committed);
      }
    } catch (err) {
      setStatusText('Error al guardar: ' + (err?.message || 'revisa conexión'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetAllDraft = () => {
    pauseSound();
    setDraftMap({});
    setHasUnsavedChanges(true);
    setStatusText('Marcado todo por defecto. Pulsa "Guardar" para confirmar.');
  };

  const activeEntry = draftMap[selectedSlot] || savedMap[selectedSlot];
  const fallbackDuration =
    typeof activeEntry === 'object' && activeEntry?.duration ? Number(activeEntry.duration) : 0;
  const maxSecondsForBar =
    player.duration > 0 ? player.duration : fallbackDuration || MAX_SOUND_DURATION_SEC;
  const currentSecForBar = Math.min(maxSecondsForBar, player.currentTime || 0);
  const volumePercent = Math.round((player.volume || 0) * 100);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#123B5D] flex items-center gap-2">
            <Volume2 className="w-5 h-5" /> Sonidos interactivos de la tienda (máx.{' '}
            {MAX_SOUND_DURATION_SEC} s)
          </h2>
          <p className="text-xs text-slate-500">
            Prueba, pausa, amplifica hasta {Math.round(MAX_SOUND_GAIN * 100)}% y pulsa{' '}
            <strong>Guardar</strong> para publicar en todos los dispositivos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveChanges}
            disabled={isSaving || !hasUnsavedChanges}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] disabled:opacity-40 text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Guardando...' : hasUnsavedChanges ? 'Guardar' : 'Guardado'}</span>
          </button>

          <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 cursor-pointer bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => handleToggle(e.target.checked)}
            />
            <span>{enabled ? 'Activados' : 'Silenciados'}</span>
          </label>
        </div>
      </div>

      {/* Reproductor: segundos, pausa y amplificación hasta 200% */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#123B5D]">
              Reproductor ({SOUND_EVENTS.find((s) => s.key === selectedSlot)?.label || selectedSlot})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-mono text-[11px] text-slate-700">
              {formatSec(currentSecForBar)} / {formatSec(maxSecondsForBar)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handlePlayOrResume(selectedSlot)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-[#123B5D] font-bold text-[#123B5D]"
            >
              <Play className="w-3 h-3" />{' '}
              {!player.isPlaying && player.currentTime > 0 && player.eventKey === selectedSlot
                ? 'Reanudar'
                : 'Reproducir'}
            </button>

            <button
              type="button"
              onClick={handlePause}
              disabled={!player.isPlaying}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-slate-500 font-bold text-slate-700 disabled:opacity-40"
            >
              <Pause className="w-3 h-3" /> Pausa
            </button>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={maxSecondsForBar > 0 ? maxSecondsForBar : MAX_SOUND_DURATION_SEC}
          step={0.1}
          value={currentSecForBar}
          onChange={handleSeekBar}
          aria-label="Barra de segundos del sonido"
          className="w-full accent-[#123B5D] cursor-pointer"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-200/70">
          <div className="flex flex-wrap items-center gap-1.5">
            <Volume2 className="w-4 h-4 text-slate-600" />
            <span className="font-bold text-slate-700">Amplificación:</span>
            <button
              type="button"
              onClick={() => handleChangeVolume(player.volume - 0.1)}
              aria-label="Reducir volumen"
              className="p-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={0}
              max={MAX_SOUND_GAIN}
              step={0.05}
              value={player.volume}
              onChange={(e) => handleChangeVolume(Number(e.target.value))}
              aria-label="Amplificación de volumen de 0% a 200%"
              className="w-32 accent-[#123B5D] cursor-pointer"
            />
            <button
              type="button"
              onClick={() => handleChangeVolume(player.volume + 0.1)}
              aria-label="Ampliar volumen"
              className="p-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleChangeVolume(1.0)}
              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600"
            >
              100%
            </button>
            <button
              type="button"
              onClick={() => handleChangeVolume(2.0)}
              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-[#123B5D]"
            >
              200%
            </button>
            <span className="font-mono text-[11px] font-bold text-[#123B5D] w-12 text-right">
              {volumePercent}%
            </span>
          </div>

          <span className="text-xs font-semibold text-[#123B5D]">{statusText}</span>
        </div>
      </div>

      {/* Lista de eventos */}
      <div className="space-y-2.5">
        {SOUND_EVENTS.map((ev) => {
          const draftEntry = draftMap[ev.key];
          const committedEntry = savedMap[ev.key];
          const activeSound = draftEntry || committedEntry;
          const hasCustom = Boolean(
            typeof activeSound === 'string' ? activeSound : activeSound?.url
          );
          const isPending =
            JSON.stringify(draftEntry || null) !== JSON.stringify(committedEntry || null);
          const isThisPlaying = player.isPlaying && player.eventKey === ev.key;

          return (
            <div
              key={ev.key}
              className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">{ev.label}</p>
                <p className="text-[11px] text-slate-500">
                  Estado:{' '}
                  <strong>
                    {hasCustom
                      ? isPending
                        ? 'Listo para guardar (borrador)'
                        : 'Guardado'
                      : 'Por defecto'}
                  </strong>
                  {typeof activeSound === 'object' && activeSound?.duration
                    ? ` · ${formatSec(activeSound.duration)}`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlePlayOrResume(ev.key)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#123B5D] font-bold text-[#123B5D]"
                >
                  <Play className="w-3 h-3" /> {isThisPlaying ? 'Reproduciendo' : 'Probar'}
                </button>

                <button
                  type="button"
                  onClick={handlePause}
                  disabled={!isThisPlaying}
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
                    onClick={() => handleResetOneDraft(ev.key)}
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

      {Object.keys(draftMap).length > 0 && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={handleResetAllDraft}
            className="text-xs font-bold text-[#D94F4F] hover:underline"
          >
            Restaurar todos por defecto (luego pulsa Guardar)
          </button>
        </div>
      )}
    </div>
  );
}
