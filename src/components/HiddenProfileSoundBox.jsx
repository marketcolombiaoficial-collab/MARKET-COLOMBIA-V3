import React, { useState, useRef, useEffect } from 'react';
import { Volume2, Pause, Play, RotateCcw } from 'lucide-react';
import {
  getCustomSounds,
  saveCustomSoundEntry,
  pauseAllSounds,
  isSoundEnabled,
  setSoundEnabled,
} from '../utils/uiSounds';
import { supabase } from '../lib/supabaseClient';

const SOUND_SLOTS = [
  { key: 'tap', label: 'Toque' },
  { key: 'edit', label: 'Editar' },
  { key: 'success', label: 'Listo' },
];

export default function HiddenProfileSoundBox() {
  const [selectedSlot, setSelectedSlot] = useState('tap');
  const [soundsMap, setSoundsMap] = useState(() => getCustomSounds());
  const [enabled, setEnabled] = useState(() => isSoundEnabled());
  const [isPlaying, setIsPlaying] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const audioRef = useRef(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      pauseAllSounds();
    };
  }, []);

  const handlePause = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    pauseAllSounds();
    setIsPlaying(false);
    setStatusNote('Pausado');
  };

  const handlePlayPreview = () => {
    if (!enabled) return;
    handlePause();
    const current = soundsMap[selectedSlot];
    const url = typeof current === 'string' ? current : current?.url;
    if (!url) {
      setStatusNote('Sonido base activo');
      return;
    }
    const audio = new Audio(url);
    audio.volume = 0.65;
    audioRef.current = audio;
    setIsPlaying(true);
    setStatusNote('Reproduciendo...');
    audio.onended = () => {
      setIsPlaying(false);
      setStatusNote('Guardado');
    };
    audio.play().catch(() => {
      setIsPlaying(false);
    });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('audio/')) return;

    const ext = file.name.split('.').pop() || 'mp3';
    const path = `sounds/${selectedSlot}-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
      .from('market-images')
      .upload(path, file, { upsert: true });

    if (error) {
      setStatusNote('Error al subir');
      return;
    }

    const { data: pub } = supabase.storage.from('market-images').getPublicUrl(path);
    const publicUrl = pub?.publicUrl;
    if (!publicUrl) return;

    const updated = saveCustomSoundEntry(selectedSlot, {
      url: publicUrl,
      name: file.name,
      updatedAt: new Date().toISOString(),
    });
    setSoundsMap(updated);

    try {
      await supabase
        .from('store_settings')
        .update({ custom_sounds: updated, updated_at: new Date().toISOString() })
        .eq('id', 1);
    } catch {
      // Mantiene guardado local si la columna aún no existe
    }

    setStatusNote('Guardado');
  };

  const handleResetSlot = async () => {
    handlePause();
    const updated = saveCustomSoundEntry(selectedSlot, null);
    setSoundsMap(updated);
    try {
      await supabase
        .from('store_settings')
        .update({ custom_sounds: updated, updated_at: new Date().toISOString() })
        .eq('id', 1);
    } catch {
      // Ignorar
    }
    setStatusNote('Por defecto');
  };

  return (
    <div className="mt-6 pt-3 border-t border-slate-100 text-[11px] text-slate-400">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 border border-slate-200/60 rounded-xl px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Volume2 className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-500 font-medium">Ajuste de audio</span>
          <select
            value={selectedSlot}
            onChange={(e) => setSelectedSlot(e.target.value)}
            aria-label="Tipo de sonido"
            className="bg-transparent text-slate-600 border border-slate-200 rounded px-1.5 py-0.5 text-[11px]"
          >
            {SOUND_SLOTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="cursor-pointer px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100">
            <span>Cambiar</span>
            <input
              type="file"
              accept="audio/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handlePlayPreview}
            title="Probar sonido"
            className="p-1 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <Play className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={handlePause}
            disabled={!isPlaying}
            title="Pausar sonido"
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
          >
            <Pause className="w-3 h-3" />
            <span>Pausa</span>
          </button>

          <button
            type="button"
            onClick={handleResetSlot}
            title="Restaurar por defecto"
            className="p-1 rounded bg-white border border-slate-200 text-slate-500 hover:bg-slate-100"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              setSoundEnabled(e.target.checked);
              setEnabled(e.target.checked);
              if (!e.target.checked) handlePause();
            }}
            title="Activar o silenciar sonidos"
            className="w-3 h-3 accent-slate-500 cursor-pointer"
          />

          {statusNote && <span className="text-[10px] text-slate-400">{statusNote}</span>}
        </div>
      </div>
    </div>
  );
}
