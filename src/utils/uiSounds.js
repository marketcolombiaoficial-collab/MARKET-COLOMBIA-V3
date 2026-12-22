const SOUND_PREF_KEY = 'mc_sound_effects_enabled_v1';
const CUSTOM_SOUNDS_KEY = 'mc_custom_sounds_map_v1';

let customSoundsCache = {};

export function loadCustomSoundsMap() {
  try {
    const raw = localStorage.getItem(CUSTOM_SOUNDS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') {
      customSoundsCache = parsed;
      return parsed;
    }
  } catch {}
  return {};
}

export function setCustomSoundsMap(nextMap) {
  const clean = nextMap && typeof nextMap === 'object' ? nextMap : {};
  customSoundsCache = clean;
  try {
    localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(clean));
  } catch {}
  return clean;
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

export function playSoftSound(kind = 'tap') {
  if (!isSoundEnabled()) return;
  const customUrl = customSoundsCache?.[kind];
  if (customUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(customUrl);
      audio.volume = 0.35;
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
    gain.gain.value = 0.03;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
    setTimeout(() => ctx.close().catch(() => {}), 150);
  } catch {}
}
