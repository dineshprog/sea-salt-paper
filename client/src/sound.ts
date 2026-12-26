import { SoundKind } from './types';

const MUTE_KEY = 'ssp_sound_muted';

let audioCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {
      // ignore autoplay block until next user gesture
    });
  }
  return audioCtx;
}

export function bindAudioUnlock(): void {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;
  const unlock = () => {
    getAudioContext();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  if (!muted) {
    playBubbleConfirm();
  }
}

function playNoiseBurst(
  ctx: AudioContext,
  startTime: number,
  duration: number,
  filterFreqStart: number,
  filterFreqEnd: number,
  volume: number,
  filterType: BiquadFilterType = 'bandpass'
) {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreqStart, startTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreqEnd), startTime + duration);
  filter.Q.value = 2.0;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.02, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  noise.start(startTime);
  noise.stop(startTime + duration + 0.02);
}

function playTone(
  ctx: AudioContext,
  startTime: number,
  duration: number,
  freqStart: number,
  freqEnd: number,
  type: OscillatorType,
  volume: number
) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, startTime);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(type === 'sawtooth' ? 520 : 2800, startTime);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.02, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

export function playBubbleConfirm(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, now, 0.11, 420, 760, 'sine', 0.12);
}

/**
 * Play synthesized sound effects for Shark + Swimmer card stealing.
 */
export function playSound(kind: SoundKind): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  if (kind === 'shark_alert') {
    // Playful Jaws-inspired low two-note motif + ocean splash
    playNoiseBurst(ctx, now, 0.28, 900, 260, 0.12, 'bandpass');
    playTone(ctx, now + 0.0, 0.26, 82.4, 80, 'sawtooth', 0.18); // E2
    playTone(ctx, now + 0.28, 0.24, 87.3, 84, 'sawtooth', 0.18); // F2
    playTone(ctx, now + 0.56, 0.22, 82.4, 80, 'sawtooth', 0.21); // E2
    playTone(ctx, now + 0.78, 0.28, 87.3, 84, 'sawtooth', 0.22); // F2
    playNoiseBurst(ctx, now + 0.85, 0.22, 1600, 420, 0.08, 'highpass');
    return;
  }

  if (kind === 'steal_success') {
    // Crisp card snatch + shark chomp + sneaky sparkle chime
    playNoiseBurst(ctx, now, 0.14, 1800, 600, 0.22, 'bandpass');
    playTone(ctx, now + 0.05, 0.09, 210, 68, 'triangle', 0.26); // bite snap
    playTone(ctx, now + 0.14, 0.14, 784, 784, 'sine', 0.14); // G5
    playTone(ctx, now + 0.24, 0.24, 1046.5, 1175, 'sine', 0.15); // C6 -> D6
    return;
  }

  if (kind === 'steal_victim') {
    // Playful downward "yoink / splash" sting
    playNoiseBurst(ctx, now, 0.18, 1200, 280, 0.14, 'bandpass');
    playTone(ctx, now + 0.02, 0.18, 620, 240, 'triangle', 0.18);
    playTone(ctx, now + 0.18, 0.28, 320, 140, 'sawtooth', 0.1);
    return;
  }

  if (kind === 'jellyfish_zap') {
    // Playful electric bubble wobble
    playNoiseBurst(ctx, now, 0.18, 2200, 700, 0.1, 'bandpass');
    playTone(ctx, now + 0.0, 0.09, 680, 420, 'square', 0.09);
    playTone(ctx, now + 0.08, 0.09, 760, 380, 'square', 0.09);
    playTone(ctx, now + 0.16, 0.16, 520, 280, 'sine', 0.12);
  }
}
