const SOUND_PREF_KEY = 'mc_sound_effects_enabled_v1';
const SOUND_VOLUME_KEY = 'mc_sound_effects_volume_v1';
const CUSTOM_SOUNDS_KEY = 'mc_custom_sounds_map_v1';

let customSoundsCache = {};
let soundVolumeCache = 0.35;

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
  if (Object.keys(customSoundsCache).length > 0) {
    return { ...customSoundsCache };
  }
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

export function setGlobalCustomSounds(nextMap) {
  return setCustomSoundsMap(nextMap);
}

export function replaceAllCustomSounds(nextMap) {
  return setCustomSoundsMap(nextMap);
}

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
    if (Number.isFinite(num) && num >= 0 && num <= 1) {
      soundVolumeCache = num;
      return num;
    }
  } catch {}
  return soundVolumeCache;
}

export function setSoundVolume(vol) {
  const clamped = Math.max(0, Math.min(1, Number(vol) || 0));
  soundVolumeCache = clamped;
  try {
    localStorage.setItem(SOUND_VOLUME_KEY, String(clamped));
  } catch {}
  return clamped;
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
