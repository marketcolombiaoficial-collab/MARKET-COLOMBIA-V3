const SOUND_ENABLED_KEY = 'mc_sound_enabled_v1';
const CUSTOM_SOUNDS_KEY = 'mc_custom_sounds_v1';
export const MAX_SOUND_DURATION_SEC = 30;

let activeAudioElement = null;
let globalCustomSounds = {};

function loadCustomSoundsFromStorage() {
  try {
    const raw = localStorage.getItem(CUSTOM_SOUNDS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function isSoundEnabled() {
  try {
    const raw = localStorage.getItem(SOUND_ENABLED_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_ENABLED_KEY, String(Boolean(enabled)));
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function getCustomSoundsMap() {
  const localMap = loadCustomSoundsFromStorage();
  return { ...globalCustomSounds, ...localMap };
}

export const getCustomSounds = getCustomSoundsMap;

export function setGlobalCustomSounds(soundsMap) {
  const clean = soundsMap && typeof soundsMap === 'object' ? soundsMap : {};
  globalCustomSounds = clean;
  try {
    localStorage.setItem(
      CUSTOM_SOUNDS_KEY,
      JSON.stringify({ ...clean, ...loadCustomSoundsFromStorage() })
    );
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function saveCustomSoundEntry(eventKey, soundData) {
  const current = getCustomSoundsMap();
  const next = { ...current };
  if (soundData) {
    next[eventKey] = soundData;
  } else {
    delete next[eventKey];
  }
  globalCustomSounds = next;
  try {
    localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(next));
  } catch {
    // Ignorar errores de almacenamiento
  }
  return next;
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

export function pauseAllSounds() {
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignorar
    }
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignorar
    }
  }
}

export function playSoftSound(eventKey = 'tap') {
  if (!isSoundEnabled()) return;
  pauseAllSounds();

  const customMap = getCustomSoundsMap();
  const entry = customMap[eventKey];
  const src = typeof entry === 'string' ? entry : entry?.url;

  if (src) {
    const audio = new Audio(src);
    audio.volume = 0.65;
    activeAudioElement = audio;
    audio.onended = () => {
      if (activeAudioElement === audio) activeAudioElement = null;
    };
    audio.play().catch(() => {
      // Bloqueo de autoplay hasta interacción del usuario
    });
    return;
  }

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const freqMap = {
      tap: 520,
      edit: 587.33,
      success: 659.25,
    };
    osc.frequency.setValueAtTime(freqMap[eventKey] || 520, ctx.currentTime);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // Ignorar si AudioContext no está disponible
  }
}
