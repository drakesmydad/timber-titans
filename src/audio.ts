const MUTE_KEY = 'timber-titans.v1.muted';

export type SfxName =
  | 'chop'
  | 'crit'
  | 'fell'
  | 'upgrade'
  | 'auto'
  | 'hatch'
  | 'hatch-rare'
  | 'gate'
  | 'boss'
  | 'burst'
  | 'victory'
  | 'prestige'
  | 'frenzy'
  | 'merge'
  | 'milestone';

type AudioCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let muted = readMuted();
let lastVoice = 0;

function readMuted(): boolean {
  try {
    return globalThis.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(value: boolean): void {
  try {
    globalThis.localStorage?.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* private mode and headless tests */
  }
}

function audioCtor(): AudioCtor | null {
  const host = globalThis as typeof globalThis & { webkitAudioContext?: AudioCtor };
  return host.AudioContext ?? host.webkitAudioContext ?? null;
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  muted = next;
  writeMuted(next);
}

export function toggleMuted(): boolean {
  setMuted(!muted);
  return muted;
}

/** Call from the first pointer or touch gesture so iOS Safari will play audio. */
export function unlockAudio(): void {
  try {
    const Ctor = audioCtor();
    if (!Ctor) return;
    if (!ctx) ctx = new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
    const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    /* audio is optional */
  }
}

export function bindAudioUnlock(): void {
  if (typeof window === 'undefined') return;
  const once = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', once);
    window.removeEventListener('touchstart', once);
  };
  window.addEventListener('pointerdown', once, { passive: true });
  window.addEventListener('touchstart', once, { passive: true });
}

function context(): AudioContext | null {
  if (muted) return null;
  unlockAudio();
  if (!ctx || ctx.state === 'closed') return null;
  return ctx;
}

function env(audio: AudioContext, peak: number, dur: number, delay = 0): GainNode {
  const gain = audio.createGain();
  const t = audio.currentTime + delay;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.min(0.02, dur * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  gain.connect(audio.destination);
  return gain;
}

function tone(
  audio: AudioContext,
  type: OscillatorType,
  freq: number,
  dur: number,
  peak: number,
  delay = 0,
  slideTo?: number,
): void {
  const osc = audio.createOscillator();
  osc.type = type;
  const t = audio.currentTime + delay;
  const start = freq * (0.97 + Math.random() * 0.06);
  osc.frequency.setValueAtTime(start, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
  osc.connect(env(audio, peak, dur, delay));
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function knock(audio: AudioContext, dur: number, peak: number, freq: number): void {
  const length = Math.max(1, Math.floor(audio.sampleRate * dur));
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq * (0.94 + Math.random() * 0.12);
  filter.Q.value = 0.8;
  src.connect(filter);
  filter.connect(env(audio, peak, dur));
  src.start();
}

const VOICED = new Set<SfxName>(['chop', 'crit', 'boss']);

export function playSfx(name: SfxName): void {
  try {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (VOICED.has(name)) {
      if (now - lastVoice < 75) return;
      lastVoice = now;
    }
    const audio = context();
    if (!audio) return;
    switch (name) {
      case 'chop':
        knock(audio, 0.07, 0.07, 180);
        tone(audio, 'sine', 146, 0.09, 0.05, 0, 70);
        break;
      case 'crit':
        knock(audio, 0.08, 0.09, 120);
        tone(audio, 'triangle', 880, 0.12, 0.045, 0, 1320);
        tone(audio, 'sine', 1760, 0.08, 0.03, 0.03);
        break;
      case 'fell':
        knock(audio, 0.16, 0.1, 240);
        tone(audio, 'triangle', 220, 0.22, 0.05, 0.02, 660);
        break;
      case 'upgrade':
        tone(audio, 'square', 620, 0.06, 0.03);
        tone(audio, 'sine', 930, 0.08, 0.04, 0.04);
        break;
      case 'auto':
        tone(audio, 'triangle', 523, 0.16, 0.04);
        tone(audio, 'triangle', 659, 0.16, 0.035, 0.03);
        tone(audio, 'sine', 784, 0.18, 0.03, 0.06);
        break;
      case 'hatch':
        [523, 659, 784, 1046].forEach((freq, i) => tone(audio, 'triangle', freq, 0.12, 0.04, i * 0.07));
        break;
      case 'hatch-rare':
        [523, 659, 784, 1046, 1318, 1568].forEach((freq, i) => tone(audio, 'triangle', freq, 0.14, 0.045, i * 0.06));
        tone(audio, 'sine', 2093, 0.2, 0.025, 0.28);
        break;
      case 'gate':
        knock(audio, 0.2, 0.05, 400);
        tone(audio, 'sine', 196, 0.28, 0.05, 0, 392);
        tone(audio, 'triangle', 494, 0.22, 0.03, 0.05);
        break;
      case 'boss':
        knock(audio, 0.09, 0.1, 90);
        tone(audio, 'sine', 80, 0.12, 0.06, 0, 48);
        break;
      case 'burst':
        knock(audio, 0.22, 0.12, 70);
        tone(audio, 'sawtooth', 90, 0.2, 0.04, 0, 40);
        tone(audio, 'triangle', 440, 0.12, 0.03, 0.04);
        break;
      case 'victory':
        [392, 523, 659, 784].forEach((freq, i) => tone(audio, 'triangle', freq, 0.2, 0.045, i * 0.09));
        break;
      case 'prestige':
        tone(audio, 'sine', 220, 0.7, 0.04, 0, 440);
        tone(audio, 'sine', 330, 0.7, 0.03, 0.08, 660);
        tone(audio, 'triangle', 554, 0.55, 0.025, 0.2);
        break;
      case 'frenzy':
        tone(audio, 'sawtooth', 220, 0.18, 0.04, 0, 660);
        tone(audio, 'triangle', 440, 0.22, 0.045, 0.04, 880);
        tone(audio, 'sine', 880, 0.16, 0.03, 0.1);
        break;
      case 'merge':
        [392, 523, 659, 784, 1046].forEach((freq, i) => tone(audio, 'triangle', freq, 0.14, 0.04, i * 0.06));
        break;
      case 'milestone':
        tone(audio, 'sine', 196, 0.45, 0.04, 0, 392);
        tone(audio, 'triangle', 523, 0.32, 0.04, 0.08);
        tone(audio, 'sine', 784, 0.36, 0.035, 0.16, 1174);
        break;
      default:
        break;
    }
  } catch {
    /* never let audio break a chop */
  }
}

export function haptic(pattern: number | number[]): void {
  try {
    if (muted) return;
    const nav = globalThis.navigator as Navigator | undefined;
    nav?.vibrate?.(pattern);
  } catch {
    /* iOS Safari does not expose vibrate */
  }
}
