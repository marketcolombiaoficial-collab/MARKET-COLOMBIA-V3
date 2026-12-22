let sharedAudio = null;
let audioUnlocked = false;

export function unlockNotificationAudio() {
  if (audioUnlocked || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    }
    audioUnlocked = true;
  } catch {
    // Si el navegador lo impide, se reintenta en el próximo toque
  }
}

export async function playNotificationAudio(url) {
  if (!url || typeof window === 'undefined') {
    return { played: false, reason: 'no-url' };
  }

  try {
    if (!sharedAudio) {
      sharedAudio = new Audio();
      sharedAudio.preload = 'auto';
    }
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
    sharedAudio.src = url;
    await sharedAudio.play();
    return { played: true };
  } catch (err) {
    return { played: false, reason: err?.name || 'autoplay-blocked' };
  }
}
