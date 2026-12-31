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

function playTrumpetNote(
  ctx: AudioContext,
  startTime: number,
  duration: number,
  freq: number,
  volume: number,
  vibrato = false
) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = 'sawtooth';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startTime);
  osc2.frequency.setValueAtTime(freq * 1.004, startTime); // subtle brass ensemble warmth

  if (vibrato && duration > 0.35) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.6;
    lfoGain.gain.value = freq * 0.008;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);
    lfo.start(startTime + 0.16);
    lfo.stop(startTime + duration + 0.05);
  }

  // Signature brass lip-attack filter sweep: warm -> bright flare -> warm sustain
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(2.3, startTime);
  filter.frequency.setValueAtTime(freq * 2.0, startTime);
  filter.frequency.linearRampToValueAtTime(Math.min(7200, freq * 6.5), startTime + 0.038);
  filter.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 3.8), startTime + duration);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.022);
  gain.gain.setValueAtTime(volume * 0.88, startTime + Math.max(0.05, duration - 0.1));
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration + 0.04);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + duration + 0.06);
  osc2.stop(startTime + duration + 0.06);
}

export function playBubbleConfirm(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, now, 0.11, 420, 760, 'sine', 0.12);
}

/**
 * Play unique synthesized Web Audio sound effects for every Sea Salt & Paper event.
 */
export function playSound(kind: SoundKind): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  switch (kind) {
    case 'card_draw_deck':
      // Crisp double paper riffle (drawing 2 cards from deck)
      playNoiseBurst(ctx, now, 0.07, 2600, 1200, 0.14, 'bandpass');
      playTone(ctx, now + 0.01, 0.06, 360, 440, 'triangle', 0.05);
      playNoiseBurst(ctx, now + 0.09, 0.08, 3000, 1400, 0.15, 'bandpass');
      playTone(ctx, now + 0.1, 0.07, 420, 520, 'triangle', 0.05);
      return;

    case 'card_keep':
      // Soft paper tuck + bright droplet chime (keeping chosen card)
      playNoiseBurst(ctx, now, 0.09, 1700, 750, 0.13, 'bandpass');
      playTone(ctx, now + 0.04, 0.12, 587.3, 784, 'sine', 0.1); // D5 -> G5
      return;

    case 'card_pick_discard':
      // Snappy upward card scoop off discard pile
      playNoiseBurst(ctx, now, 0.1, 1400, 2900, 0.16, 'bandpass');
      playTone(ctx, now + 0.02, 0.11, 330, 523.3, 'triangle', 0.09); // E4 -> C5
      return;

    case 'duo_crab':
      // Playful woody pincer double-clack ("snap-snap!")
      playNoiseBurst(ctx, now, 0.045, 2100, 900, 0.2, 'bandpass');
      playTone(ctx, now, 0.05, 520, 220, 'square', 0.1);
      playNoiseBurst(ctx, now + 0.11, 0.05, 2400, 980, 0.22, 'bandpass');
      playTone(ctx, now + 0.11, 0.055, 620, 260, 'square', 0.11);
      return;

    case 'duo_boat':
      // Breezy nautical whistle + gentle sail wave (extra turn!)
      playNoiseBurst(ctx, now, 0.26, 700, 1500, 0.09, 'bandpass');
      playTone(ctx, now + 0.02, 0.16, 440, 554.4, 'sine', 0.12); // A4 -> C#5
      playTone(ctx, now + 0.16, 0.22, 659.3, 880, 'sine', 0.13); // E5 -> A5
      return;

    case 'duo_fish':
      // Bubbly ascending water bloop trio
      playTone(ctx, now, 0.085, 310, 620, 'sine', 0.13);
      playTone(ctx, now + 0.09, 0.085, 420, 790, 'sine', 0.13);
      playTone(ctx, now + 0.18, 0.11, 530, 990, 'sine', 0.12);
      playNoiseBurst(ctx, now + 0.18, 0.1, 1800, 900, 0.06, 'bandpass');
      return;

    case 'duo_lobster':
      // Quick shell rattle + sonar search ping
      playNoiseBurst(ctx, now, 0.04, 2400, 1100, 0.15, 'bandpass');
      playNoiseBurst(ctx, now + 0.055, 0.04, 2600, 1200, 0.15, 'bandpass');
      playNoiseBurst(ctx, now + 0.11, 0.04, 2800, 1300, 0.14, 'bandpass');
      playTone(ctx, now + 0.16, 0.28, 1174.7, 1140, 'sine', 0.14); // D6 sonar ping
      return;

    case 'duo_starfish_trio':
      // Shimmering magical +3 pt sparkle chord
      playTone(ctx, now, 0.22, 523.3, 523.3, 'triangle', 0.12); // C5
      playTone(ctx, now + 0.06, 0.24, 659.3, 659.3, 'triangle', 0.12); // E5
      playTone(ctx, now + 0.12, 0.26, 784, 784, 'sine', 0.13); // G5
      playTone(ctx, now + 0.18, 0.36, 1046.5, 1108.7, 'sine', 0.15); // C6 shimmer
      playTone(ctx, now + 0.24, 0.34, 1568, 1568, 'sine', 0.09); // G6 sparkle
      return;

    case 'shark_alert':
      // Playful Jaws-inspired low two-note motif + ocean splash
      playNoiseBurst(ctx, now, 0.28, 900, 260, 0.12, 'bandpass');
      playTone(ctx, now + 0.0, 0.26, 82.4, 80, 'sawtooth', 0.18); // E2
      playTone(ctx, now + 0.28, 0.24, 87.3, 84, 'sawtooth', 0.18); // F2
      playTone(ctx, now + 0.56, 0.22, 82.4, 80, 'sawtooth', 0.21); // E2
      playTone(ctx, now + 0.78, 0.28, 87.3, 84, 'sawtooth', 0.22); // F2
      playNoiseBurst(ctx, now + 0.85, 0.22, 1600, 420, 0.08, 'highpass');
      return;

    case 'steal_success':
      // Crisp card snatch + shark chomp + sneaky sparkle chime
      playNoiseBurst(ctx, now, 0.14, 1800, 600, 0.22, 'bandpass');
      playTone(ctx, now + 0.05, 0.09, 210, 68, 'triangle', 0.26); // bite snap
      playTone(ctx, now + 0.14, 0.14, 784, 784, 'sine', 0.14); // G5
      playTone(ctx, now + 0.24, 0.24, 1046.5, 1175, 'sine', 0.15); // C6 -> D6
      return;

    case 'steal_victim':
      // Playful downward "yoink / splash" sting
      playNoiseBurst(ctx, now, 0.18, 1200, 280, 0.14, 'bandpass');
      playTone(ctx, now + 0.02, 0.18, 620, 240, 'triangle', 0.18);
      playTone(ctx, now + 0.18, 0.28, 320, 140, 'sawtooth', 0.1);
      return;

    case 'jellyfish_zap':
      // Playful electric bubble wobble
      playNoiseBurst(ctx, now, 0.18, 2200, 700, 0.1, 'bandpass');
      playTone(ctx, now + 0.0, 0.09, 680, 420, 'square', 0.09);
      playTone(ctx, now + 0.08, 0.09, 760, 380, 'square', 0.09);
      playTone(ctx, now + 0.16, 0.16, 520, 280, 'sine', 0.12);
      return;

    case 'stop_call':
      // Decisive brass ship's bell double-ring ("STOP — hands down!")
      playTone(ctx, now, 0.26, 880, 876, 'triangle', 0.18); // A5
      playTone(ctx, now, 0.34, 1318.5, 1310, 'sine', 0.1); // E6 harmonic
      playTone(ctx, now + 0.18, 0.38, 880, 874, 'triangle', 0.2); // A5 ring 2
      playTone(ctx, now + 0.18, 0.45, 1760, 1745, 'sine', 0.09); // A6 overtone
      return;

    case 'last_chance':
      // Dramatic nautical foghorn + urgent heartbeat double-thump
      playNoiseBurst(ctx, now, 0.55, 420, 180, 0.09, 'bandpass');
      playTone(ctx, now, 0.58, 110, 103.8, 'sawtooth', 0.18); // A2 -> Ab2 horn
      playTone(ctx, now + 0.02, 0.56, 164.8, 155.6, 'triangle', 0.12); // E3 -> Eb3 harmony
      playTone(ctx, now + 0.42, 0.16, 72, 48, 'sine', 0.28); // heartbeat 1
      playTone(ctx, now + 0.62, 0.2, 68, 42, 'sine', 0.3); // heartbeat 2
      playTone(ctx, now + 0.66, 0.26, 440, 415.3, 'triangle', 0.12); // warning sting
      return;

    case 'winner':
      // Bright round-win fanfare (C major arpeggio)
      playTone(ctx, now + 0.0, 0.13, 523.3, 523.3, 'triangle', 0.16); // C5
      playTone(ctx, now + 0.11, 0.13, 659.3, 659.3, 'triangle', 0.16); // E5
      playTone(ctx, now + 0.22, 0.13, 784, 784, 'triangle', 0.17); // G5
      playTone(ctx, now + 0.34, 0.52, 1046.5, 1046.5, 'triangle', 0.2); // C6 hold
      playTone(ctx, now + 0.34, 0.52, 784, 784, 'sine', 0.12); // G5 harmony
      playTone(ctx, now + 0.34, 0.52, 659.3, 659.3, 'sine', 0.11); // E5 harmony
      playTone(ctx, now + 0.46, 0.38, 1318.5, 1318.5, 'sine', 0.09); // E6 sparkle
      return;

    case 'trumpet_win':
      // Royal brass trumpet victory fanfare for match completion!
      // Ta-ta-ta-TAAA, ta-TAAAAAA!
      playTrumpetNote(ctx, now + 0.0, 0.11, 523.25, 0.15); // C5
      playTrumpetNote(ctx, now + 0.12, 0.11, 659.25, 0.15); // E5
      playTrumpetNote(ctx, now + 0.24, 0.11, 783.99, 0.16); // G5
      playTrumpetNote(ctx, now + 0.36, 0.24, 1046.5, 0.19); // C6 accent
      playTrumpetNote(ctx, now + 0.64, 0.11, 783.99, 0.16); // G5 pickup
      // Full triumphant brass chord on final sustained note
      playTrumpetNote(ctx, now + 0.77, 1.05, 1046.5, 0.2, true); // C6 lead
      playTrumpetNote(ctx, now + 0.77, 1.02, 783.99, 0.12, true); // G5 fifth
      playTrumpetNote(ctx, now + 0.77, 1.0, 659.25, 0.1, true); // E5 third
      playTrumpetNote(ctx, now + 0.77, 0.98, 261.63, 0.11); // C4 bass punch
      playTone(ctx, now + 0.92, 0.65, 1567.98, 1567.98, 'sine', 0.06); // G6 shimmer
      return;

    case 'loser':
      // Playful sad descending trombone ("wah-wah-wah-waaah")
      playTone(ctx, now + 0.0, 0.22, 311.1, 305, 'sawtooth', 0.13); // Eb4
      playTone(ctx, now + 0.24, 0.22, 293.7, 288, 'sawtooth', 0.13); // D4
      playTone(ctx, now + 0.48, 0.22, 277.2, 272, 'sawtooth', 0.13); // Db4
      playTone(ctx, now + 0.72, 0.52, 261.6, 238, 'sawtooth', 0.14); // C4 sad slide
      return;

    case 'blitz_tick':
      // Rising tense heartbeat thump for final 5 seconds of shot clock
      playTone(ctx, now, 0.085, 86, 48, 'sine', 0.22);
      playTone(ctx, now + 0.11, 0.075, 118, 62, 'triangle', 0.16);
      playTone(ctx, now + 0.02, 0.05, 880, 920, 'sine', 0.05);
      return;

    case 'blitz_buzzer':
      // Game-show shot-clock buzzer when turn timer expires
      playTone(ctx, now, 0.34, 185, 178, 'sawtooth', 0.22);
      playTone(ctx, now, 0.34, 196, 188, 'square', 0.11);
      playTone(ctx, now + 0.36, 0.28, 156, 142, 'sawtooth', 0.19);
      return;

    case 'sudden_death':
      // Dramatic storm gong + low brass alarm for Sudden Death Overtime
      playNoiseBurst(ctx, now, 0.75, 820, 140, 0.18, 'bandpass');
      playTone(ctx, now, 1.15, 73.4, 65.4, 'sawtooth', 0.24); // D2 -> C2 ominous brass
      playTone(ctx, now + 0.05, 1.0, 110, 98, 'triangle', 0.18); // A2 -> G2 fifth
      playTone(ctx, now + 0.28, 0.35, 220, 207.6, 'sawtooth', 0.16);
      playTone(ctx, now + 0.56, 0.75, 146.8, 138.6, 'sawtooth', 0.2);
      return;

    case 'streak_unlock':
      // Punchy arcade power-up chime when unlocking a streak badge
      playTone(ctx, now, 0.08, 659.3, 659.3, 'triangle', 0.13);
      playTone(ctx, now + 0.07, 0.08, 880, 880, 'triangle', 0.14);
      playTone(ctx, now + 0.14, 0.22, 1318.5, 1396.9, 'sine', 0.15);
      return;

    case 'tournament_win':
      // Grand double brass trumpet + shimmering championship chord!
      playTrumpetNote(ctx, now + 0.0, 0.1, 523.25, 0.16);
      playTrumpetNote(ctx, now + 0.11, 0.1, 659.25, 0.16);
      playTrumpetNote(ctx, now + 0.22, 0.1, 783.99, 0.17);
      playTrumpetNote(ctx, now + 0.33, 0.22, 1046.5, 0.2);
      playTrumpetNote(ctx, now + 0.58, 0.12, 880, 0.18); // A5 regal lift
      playTrumpetNote(ctx, now + 0.71, 0.12, 987.77, 0.19); // B5
      playTrumpetNote(ctx, now + 0.86, 1.35, 1046.5, 0.22, true); // C6 grand hold
      playTrumpetNote(ctx, now + 0.86, 1.3, 783.99, 0.14, true); // G5
      playTrumpetNote(ctx, now + 0.86, 1.25, 659.25, 0.12, true); // E5
      playTrumpetNote(ctx, now + 0.86, 1.25, 523.25, 0.12); // C5
      playTrumpetNote(ctx, now + 0.86, 1.2, 261.63, 0.13); // C4 bass
      playTone(ctx, now + 1.0, 0.9, 1567.98, 1567.98, 'sine', 0.07);
      playTone(ctx, now + 1.15, 0.85, 2093, 2093, 'sine', 0.05);
      return;
  }
}
