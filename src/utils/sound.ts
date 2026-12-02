let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Synthesizes a tactile, crisp courthouse wooden stamp thud + brief paper snap
 * purely with Web Audio API (zero external audio files, works offline).
 */
export function playStampSound(muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // 1. Low wooden gavel/stamp desk thump
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(165, now);
  bodyOsc.frequency.exponentialRampToValueAtTime(48, now + 0.13);

  bodyGain.gain.setValueAtTime(0.001, now);
  bodyGain.gain.linearRampToValueAtTime(0.45, now + 0.008);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

  bodyOsc.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  bodyOsc.start(now);
  bodyOsc.stop(now + 0.18);

  // 2. Crisp ink-pad contact transient (filtered noise burst)
  const bufferSize = Math.floor(ctx.sampleRate * 0.055);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1450, now);
  filter.Q.setValueAtTime(1.1, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.28, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);

  // 3. Subtle UV reveal chime 0.45s later as ink dissolves into footnote
  const uvOsc = ctx.createOscillator();
  const uvGain = ctx.createGain();
  uvOsc.type = 'sine';
  uvOsc.frequency.setValueAtTime(660, now + 0.48);
  uvOsc.frequency.exponentialRampToValueAtTime(880, now + 0.62);

  uvGain.gain.setValueAtTime(0.0001, now + 0.48);
  uvGain.gain.linearRampToValueAtTime(0.05, now + 0.51);
  uvGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);

  uvOsc.connect(uvGain);
  uvGain.connect(ctx.destination);
  uvOsc.start(now + 0.48);
  uvOsc.stop(now + 0.7);
}
