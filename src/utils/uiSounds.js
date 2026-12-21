const SOUND_ENABLED_KEY = 'mc_sound_enabled_v1';
const CUSTOM_SOUNDS_KEY = 'mc_custom_sounds_v1';
const SOUND_VOLUME_KEY = 'mc_sound_volume_v1';
export const MAX_SOUND_DURATION_SEC = 30;
export const MAX_SOUND_GAIN = 2.0; // 200%

let activeAudioElement = null;
let activeEventKey = '';
let audioCtx = null;
let gainNode = null;
let mediaSourceNode = null;
let globalCustomSounds = {};
let listeners = new Set();

function notifyListeners() {
  const snapshot = getPlayerState();
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignorar
    }
  });
}

export function subscribeSoundPlayer(listener) {
  listeners.add(listener);
  try {
    listener(getPlayerState());
  } catch {
    // Ignorar
  }
  return () => {
    listeners.delete(listener);
  };
}

function safeParseMap(raw) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function readStorageMap() {
  if (typeof window === 'undefined') return {};
  try {
    return safeParseMap(window.localStorage.getItem(CUSTOM_SOUNDS_KEY));
  } catch {
    return {};
  }
}

function writeStorageMap(map) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(map));
  } catch {
    // Ignorar
  }
}

export function isSoundEnabled() {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_ENABLED_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_ENABLED_KEY, String(Boolean(enabled)));
  } catch {
    // Ignorar
  }
  if (!enabled) {
    pauseSound();
  }
  notifyListeners();
}

export function getSoundVolume() {
  if (typeof window === 'undefined') return 1.0;
  try {
    const raw = window.localStorage.getItem(SOUND_VOLUME_KEY);
    const num = raw === null ? 1.0 : Number(raw);
    if (!Number.isFinite(num)) return 1.0;
    return Math.min(MAX_SOUND_GAIN, Math.max(0, num));
  } catch {
    return 1.0;
  }
}

function applyGainToGraph(gainValue) {
  if (gainNode && audioCtx) {
    try {
      gainNode.gain.setValueAtTime(gainValue, audioCtx.currentTime);
    } catch {
      // Ignorar
    }
  }
  if (activeAudioElement) {
    try {
      activeAudioElement.volume = 1.0;
    } catch {
      // Ignorar
    }
  }
}

export function setSoundVolume(vol) {
  const numeric = Number(vol);
  const clamped = Math.min(MAX_SOUND_GAIN, Math.max(0, Number.isFinite(numeric) ? numeric : 1.0));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SOUND_VOLUME_KEY, String(clamped));
    } catch {
      // Ignorar
    }
  }
  applyGainToGraph(clamped);
  notifyListeners();
  return clamped;
}

function ensureAudioGraph(audioEl) {
  if (typeof window === 'undefined' || !audioEl) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    try {
      audioEl.volume = Math.min(1, getSoundVolume());
    } catch {
      // Ignorar
    }
    return;
  }

  try {
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    if (!gainNode) {
      gainNode = audioCtx.createGain();
      gainNode.connect(audioCtx.destination);
    }
    if (mediaSourceNode && mediaSourceNode._boundAudio === audioEl) {
      applyGainToGraph(getSoundVolume());
      return;
    }
    if (mediaSourceNode) {
      try {
        mediaSourceNode.disconnect();
      } catch {
        // Ignorar
      }
    }
    const source = audioCtx.createMediaElementSource(audioEl);
    source._boundAudio = audioEl;
    source.connect(gainNode);
    mediaSourceNode = source;
    audioEl.volume = 1.0;
    applyGainToGraph(getSoundVolume());
  } catch {
    try {
      audioEl.volume = Math.min(1, getSoundVolume());
    } catch {
      // Ignorar
    }
  }
}

export function getCustomSoundsMap() {
  const localMap = readStorageMap();
  return { ...globalCustomSounds, ...localMap };
}

export const getCustomSounds = getCustomSoundsMap;

export function setGlobalCustomSounds(soundsMap, { overwriteLocal = false } = {}) {
  const incoming = safeParseMap(soundsMap);
  const localMap = overwriteLocal ? {} : readStorageMap();
  const merged = overwriteLocal ? incoming : { ...localMap, ...incoming };
  globalCustomSounds = merged;
  writeStorageMap(merged);
  notifyListeners();
  return merged;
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
  writeStorageMap(next);
  notifyListeners();
  return next;
}

export function replaceAllCustomSounds(nextMap) {
  const clean = safeParseMap(nextMap);
  globalCustomSounds = clean;
  writeStorageMap(clean);
  notifyListeners();
  return clean;
}

export function clearAllCustomSounds() {
  globalCustomSounds = {};
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CUSTOM_SOUNDS_KEY);
    } catch {
      // Ignorar
    }
  }
  notifyListeners();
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

export function getPlayerState() {
  const hasAudio = Boolean(activeAudioElement);
  const isPlaying = Boolean(activeAudioElement && !activeAudioElement.paused);
  const currentTime = activeAudioElement ? Number(activeAudioElement.currentTime) || 0 : 0;
  const duration =
    activeAudioElement && Number.isFinite(activeAudioElement.duration)
      ? Number(activeAudioElement.duration) || 0
      : 0;

  return {
    eventKey: activeEventKey,
    hasAudio,
    isPlaying,
    currentTime,
    duration,
    volume: getSoundVolume(),
  };
}

export function pauseSound() {
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
    } catch {
      // Ignorar
    }
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignorar
    }
  }
  notifyListeners();
}

export const pauseAllSounds = pauseSound;

export function seekSound(seconds) {
  if (!activeAudioElement) return;
  const target = Math.max(0, Number(seconds) || 0);
  try {
    activeAudioElement.currentTime = target;
  } catch {
    // Ignorar
  }
  notifyListeners();
}

export function playOrResumeSound(eventKey = 'tap', draftEntry = null) {
  if (!isSoundEnabled() || typeof window === 'undefined') return Promise.resolve(false);

  try {
    const entry = draftEntry || getCustomSoundsMap()[eventKey];
    const src = typeof entry === 'string' ? entry : entry?.url;

    if (!src) {
      pauseSound();
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          const ctx = new AudioContextClass();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const freqMap = { tap: 520, edit: 587.33, success: 659.25 };
          osc.frequency.setValueAtTime(freqMap[eventKey] || 520, ctx.currentTime);
          const vol = getSoundVolume();
          gain.gain.setValueAtTime(Math.max(0.005, 0.05 * vol), ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.15);
        }
      } catch {
        // Ignorar
      }
      notifyListeners();
      return Promise.resolve(false);
    }

    if (
      activeAudioElement &&
      activeEventKey === eventKey &&
      activeAudioElement.src === src &&
      activeAudioElement.paused
    ) {
      ensureAudioGraph(activeAudioElement);
      notifyListeners();
      return activeAudioElement
        .play()
        .then(() => {
          notifyListeners();
          return true;
        })
        .catch(() => {
          notifyListeners();
          return false;
        });
    }

    if (activeAudioElement) {
      try {
        activeAudioElement.pause();
      } catch {
        // Ignorar
      }
    }

    const audio = new Audio(src);
    audio.crossOrigin = 'anonymous';
    activeAudioElement = audio;
    activeEventKey = eventKey;

    ensureAudioGraph(audio);

    audio.onloadedmetadata = () => notifyListeners();
    audio.ontimeupdate = () => notifyListeners();
    audio.onplay = () => notifyListeners();
    audio.onpause = () => notifyListeners();
    audio.onended = () => {
      audio.currentTime = 0;
      notifyListeners();
    };

    notifyListeners();
    return audio
      .play()
      .then(() => {
        notifyListeners();
        return true;
      })
      .catch(() => {
        notifyListeners();
        return false;
      });
  } catch {
    return Promise.resolve(false);
  }
}

export function playSoftSound(eventKey = 'tap') {
  try {
    void playOrResumeSound(eventKey);
  } catch {
    // Ignorar
  }
}
