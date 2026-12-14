const SOUND_STORAGE_KEY = 'mc_sound_effects_enabled_v1';
const CUSTOM_SOUNDS_KEY = 'mc_custom_sound_effects_v1';
export const MAX_SOUND_DURATION_SEC = 30;

export function isSoundEnabled() {
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, String(Boolean(enabled)));
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function getCustomSoundsMap() {
  try {
    const raw = localStorage.getItem(CUSTOM_SOUNDS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function setCustomSoundSource(kind, sourceUrl) {
  const current = getCustomSoundsMap();
  if (!sourceUrl) {
    delete current[kind];
  } else {
    current[kind] = sourceUrl;
  }
  try {
    localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(current));
  } catch {
    // Si el archivo supera el cupo de localStorage, se conserva en memoria durante la sesión
  }
  return current;
}

export function resetSoundToDefault(kind) {
  return setCustomSoundSource(kind, '');
}

export function resetAllSoundsToDefault() {
  try {
    localStorage.removeItem(CUSTOM_SOUNDS_KEY);
  } catch {
    // Ignorar
  }
  return {};
}

export function validateAudioDuration(file, maxSeconds = MAX_SOUND_DURATION_SEC) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('audio/')) {
      reject(new Error('Selecciona un archivo de audio válido (.mp3, .wav, .ogg).'));
      return;
    }
    const blobUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const duration = Number(audio.duration) || 0;
      URL.revokeObjectURL(blobUrl);
      if (duration <= 0) {
        reject(new Error('No se pudo determinar la duración del audio.'));
        return;
      }
      if (duration > maxSeconds) {
        reject(
          new Error(
            `El audio dura ${duration.toFixed(1)} s y supera el límite de ${maxSeconds} segundos.`
          )
        );
        return;
      }
      resolve(duration);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(blobUrl);
      reject(new Error('No se pudo leer el archivo de audio.'));
    };
    audio.src = blobUrl;
  });
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de audio.'));
    reader.readAsDataURL(file);
  });
}

function playDefaultSynth(kind = 'tap') {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.04, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (kind === 'edit') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(587.33, now + 0.1);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.03, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.02, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignorar bloqueos de audio del navegador
  }
}

export function playSoftSound(kind = 'tap') {
  if (!isSoundEnabled()) return;
  if (typeof window === 'undefined') return;

  const customMap = getCustomSoundsMap();
  const customSource = customMap[kind];

  if (customSource) {
    try {
      const audio = new Audio(customSource);
      audio.volume = 0.65;
      audio.play().catch(() => {
        playDefaultSynth(kind);
      });
      return;
    } catch {
      playDefaultSynth(kind);
      return;
    }
  }

  playDefaultSynth(kind);
}
