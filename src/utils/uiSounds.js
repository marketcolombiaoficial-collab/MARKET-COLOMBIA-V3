const SOUND_ENABLED_KEY = 'mc_sound_enabled_v1';
const CUSTOM_SOUNDS_KEY = 'mc_custom_sounds_v1';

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

export function getCustomSounds() {
  const localMap = loadCustomSoundsFromStorage();
  return { ...globalCustomSounds, ...localMap };
}

export function setGlobalCustomSounds(soundsMap) {
  const clean = soundsMap && typeof soundsMap === 'object' ? soundsMap : {};
  globalCustomSounds = clean;
  try {
    localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify({ ...clean, ...loadCustomSoundsFromStorage() }));
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function saveCustomSoundEntry(eventKey, soundData) {
  const current = getCustomSounds();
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

  const customMap = getCustomSounds();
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
