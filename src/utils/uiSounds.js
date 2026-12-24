export const MAX_SOUND_DURATION_SEC = 120;
export const MAX_SOUND_GAIN = 2;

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

function extractSoundUrl(entry) {
  if (typeof entry === 'string') return entry.trim();
  if (entry && typeof entry === 'object' && typeof entry.url === 'string') {
    return entry.url.trim();
  }
  return '';
}

function emitPlayerState() {
  const volume = getSoundVolume();
  const isPlaying = activeStatus === 'playing' && Boolean(activeAudio && !activeAudio.paused);
  const snapshot = {
    kind: activeKind,
    eventKey: activeKind,
    url: activeUrl,
    status: activeStatus,
    hasAudio: Boolean(activeAudio && activeUrl),
    isPlaying,
    volume,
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
    if (typeof key !== 'string' || !key.trim()) return;
    const k = key.trim();
    if (typeof val === 'string' && val.trim()) {
      clean[k] = val.trim();
    } else if (val && typeof val === 'object' && typeof val.url === 'string' && val.url.trim()) {
      clean[k] = {
        url: val.url.trim(),
        name: typeof val.name === 'string' ? val.name : '',
        duration: Number(val.duration) || 0,
        bucket: typeof val.bucket === 'string' ? val.bucket : '',
        path: typeof val.path === 'string' ? val.path : '',
        updatedAt: typeof val.updatedAt === 'string' ? val.updatedAt : '',
      };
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

export function getCustomSounds() {
  return getCustomSoundsMap();
}

export function setCustomSoundsMap(nextMap, options = {}) {
  const overwriteLocal = options?.overwriteLocal !== false;
  const clean = sanitizeSoundsMap(nextMap);
  customSoundsCache = clean;
  if (overwriteLocal) {
    try {
      localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(clean));
    } catch {}
  }
  return clean;
}

export function saveCustomSoundEntry(slotKey, entry) {
  if (typeof slotKey !== 'string' || !slotKey.trim()) return getCustomSoundsMap();
  const key = slotKey.trim();
  const current = getCustomSoundsMap();
  const next = { ...current };
  if (!entry) {
    delete next[key];
  } else {
    next[key] = entry;
  }
  return setCustomSoundsMap(next, { overwriteLocal: true });
}

export const setGlobalCustomSounds = setCustomSoundsMap;
export const replaceAllCustomSounds = (nextMap) => setCustomSoundsMap(nextMap, { overwriteLocal: true });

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
  if (activeAudio) {
    activeAudio.volume = Math.max(0, Math.min(1, clamped));
  }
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

export function pauseAllSounds() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {}
  }
  activeStatus = 'idle';
  emitPlayerState();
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

export async function playOrResumeSound(kind = 'tap', overrideEntry = '') {
  if (!isSoundEnabled()) return false;
  const map = getCustomSoundsMap();
  const resolvedOverride = extractSoundUrl(overrideEntry);
  const resolvedMap = extractSoundUrl(map[kind]);
  const targetUrl = resolvedOverride || resolvedMap;
  const volume = getSoundVolume();
  const audioVolume = Math.max(0, Math.min(1, volume));

  if (targetUrl && typeof Audio !== 'undefined') {
    if (activeAudio && activeUrl === targetUrl && activeStatus === 'paused') {
      activeStatus = 'playing';
      activeAudio.volume = audioVolume;
      try {
        await activeAudio.play();
        emitPlayerState();
        return true;
      } catch {
        activeStatus = 'error';
        emitPlayerState();
        return false;
      }
    }
    if (activeAudio) {
      try {
        activeAudio.pause();
      } catch {}
    }
    const audio = new Audio(targetUrl);
    audio.volume = audioVolume;
    activeAudio = audio;
    activeKind = kind;
    activeUrl = targetUrl;
    activeStatus = 'playing';
    audio.ontimeupdate = () => emitPlayerState();
    audio.onended = () => {
      activeStatus = 'ended';
      emitPlayerState();
    };
    audio.onerror = () => {
      activeStatus = 'error';
      emitPlayerState();
    };
    try {
      await audio.play();
      emitPlayerState();
      return true;
    } catch {
      activeStatus = 'error';
      emitPlayerState();
      return false;
    }
  }

  playSoftSound(kind);
  return true;
}

export function playSoftSound(kind = 'tap') {
  if (!isSoundEnabled()) return;
  const map = getCustomSoundsMap();
  const customUrl = extractSoundUrl(map[kind]);
  const volume = getSoundVolume();
  const audioVolume = Math.max(0, Math.min(1, volume));

  if (customUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(customUrl);
      audio.volume = audioVolume;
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
    gain.gain.value = Math.max(0.005, audioVolume * 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
    setTimeout(() => ctx.close().catch(() => {}), 150);
  } catch {}
}
