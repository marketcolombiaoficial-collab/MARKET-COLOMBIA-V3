export const MAX_SOUND_DURATION_SEC = 12;
export const MAX_SOUND_GAIN = 1;

const SOUND_PREF_KEY = 'mc_sound_effects_enabled_v1';
const SOUND_VOLUME_KEY = 'mc_sound_effects_volume_v1';
const CUSTOM_SOUNDS_KEY = 'mc_custom_sounds_map_v1';

let customSoundsCache = {};
let soundVolumeCache = 0.35;

let activeAudio = null;
let activeKind = '';
let activeUrl = '';
let activeStatus = 'idle';
const listeners = new Set();

function emitPlayerState() {
  const snapshot = {
    kind: activeKind,
    url: activeUrl,
    status: activeStatus,
    currentTime: activeAudio ? activeAudio.currentTime || 0 : 0,
    duration:
      activeAudio && Number.isFinite(activeAudio.duration) ? activeAudio.duration : 0,
  };
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {}
  });
}

function sanitizeSoundsMap(input) {
  if (!input || typeof input !== 'object') return {};
  const clean = {};
  Object.entries(input).forEach(([key, val]) => {
    if (typeof key === 'string' && typeof val === 'string' && val.trim()) {
      clean[key.trim()] = val.trim();
    }
  });
  return clean;
}

export function loadCustomSoundsMap() {
  try {
    const raw = localStorage.getItem(CUSTOM_SOUNDS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const clean = sanitizeSoundsMap(parsed);
    customSoundsCache = clean;
    return clean;
  } catch {
    return { ...customSoundsCache };
  }
}

export function getCustomSoundsMap() {
  if (Object.keys(customSoundsCache).length > 0) return { ...customSoundsCache };
  return loadCustomSoundsMap();
}

export function setCustomSoundsMap(nextMap) {
  const clean = sanitizeSoundsMap(nextMap);
  customSoundsCache = clean;
  try {
    localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(clean));
  } catch {}
  return clean;
}

export const setGlobalCustomSounds = setCustomSoundsMap;
export const replaceAllCustomSounds = setCustomSoundsMap;

export function isSoundEnabled() {
  try {
    const val = localStorage.getItem(SOUND_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, String(Boolean(enabled)));
  } catch {}
}

export function getSoundVolume() {
  try {
    const raw = localStorage.getItem(SOUND_VOLUME_KEY);
    const num = raw !== null ? Number(raw) : soundVolumeCache;
    if (Number.isFinite(num) && num >= 0 && num <= MAX_SOUND_GAIN) {
      soundVolumeCache = num;
      return num;
    }
  } catch {}
  return soundVolumeCache;
}

export function setSoundVolume(vol) {
  const clamped = Math.max(0, Math.min(MAX_SOUND_GAIN, Number(vol) || 0));
  soundVolumeCache = clamped;
  try {
    localStorage.setItem(SOUND_VOLUME_KEY, String(clamped));
  } catch {}
  if (activeAudio) activeAudio.volume = clamped;
  emitPlayerState();
  return clamped;
}

export function validateAudioDuration(source, maxSeconds = MAX_SOUND_DURATION_SEC) {
  return new Promise((resolve) => {
    if (!source || typeof Audio === 'undefined') {
      resolve({ ok: true, duration: 0 });
      return;
    }
    const audio = new Audio();
    audio.preload = 'metadata';
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    const cleanup = () => {
      if (typeof source !== 'string') {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }
    };
    audio.onloadedmetadata = () => {
      const duration = Number(audio.duration) || 0;
      cleanup();
      resolve({ ok: duration <= maxSeconds, duration });
    };
    audio.onerror = () => {
      cleanup();
      resolve({ ok: false, duration: 0 });
    };
    audio.src = url;
  });
}

export function subscribeSoundPlayer(callback) {
  if (typeof callback !== 'function') return () => {};
  listeners.add(callback);
  emitPlayerState();
  return () => {
    listeners.delete(callback);
  };
}

export function pauseSound() {
  if (activeAudio && !activeAudio.paused) {
    activeAudio.pause();
    activeStatus = 'paused';
    emitPlayerState();
  }
}

export function seekSound(seconds) {
  if (!activeAudio) return;
  const target = Number(seconds);
  if (!Number.isFinite(target) || target < 0) return;
  const maxDur = Number.isFinite(activeAudio.duration) ? activeAudio.duration : target;
  try {
    activeAudio.currentTime = Math.min(target, maxDur);
    emitPlayerState();
  } catch {}
}

export function playOrResumeSound(kind = 'tap', overrideUrl = '') {
  if (!isSoundEnabled()) return;
  const map = getCustomSoundsMap();
  const targetUrl = (overrideUrl || map[kind] || '').trim();
  const volume = getSoundVolume();

  if (targetUrl && typeof Audio !== 'undefined') {
    if (activeAudio && activeUrl === targetUrl && activeStatus === 'paused') {
      activeStatus = 'playing';
      activeAudio.volume = volume;
      activeAudio.play().catch(() => {});
      emitPlayerState();
      return;
    }
    if (activeAudio) {
      try {
        activeAudio.pause();
      } catch {}
    }
    const audio = new Audio(targetUrl);
    audio.volume = volume;
    activeAudio = audio;
    activeKind = kind;
    activeUrl = targetUrl;
    activeStatus = 'playing';
    audio.ontimeupdate = () => {
      emitPlayerState();
    };
    audio.onended = () => {
      activeStatus = 'ended';
      emitPlayerState();
    };
    audio.onerror = () => {
      activeStatus = 'error';
      emitPlayerState();
    };
    audio.play().catch(() => {
      activeStatus = 'error';
      emitPlayerState();
    });
    emitPlayerState();
    return;
  }

  playSoftSound(kind);
}

export function playSoftSound(kind = 'tap') {
  if (!isSoundEnabled()) return;
  const map = getCustomSoundsMap();
  const customUrl = map[kind];
  const volume = getSoundVolume();

  if (customUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(customUrl);
      audio.volume = volume;
      audio.play().catch(() => {});
      return;
    } catch {}
  }

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'success' ? 660 : 440;
    gain.gain.value = Math.max(0.005, volume * 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
    setTimeout(() => ctx.close().catch(() => {}), 150);
  } catch {}
}
