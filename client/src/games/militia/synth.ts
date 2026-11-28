import { useThemeStore } from "@/theme/store";
import { playSfx, sfxReady, type SfxName } from "@/theme/sounds";

/**
 * Built-in game audio. Every Cat Militia sound is generated with the Web Audio API,
 * so the game is never silent. When you add a real file for one of the core sounds
 * (see MILITIA_FILE_SOUNDS) the file is used instead.
 */
export type MSound =
  | "pistol" | "smg" | "shotgun" | "sniper" | "rocket" | "boom" | "flame" | "minigun"
  | "reload" | "reloadDone" | "empty" | "pick" | "heal" | "quad" | "swap"
  | "hitMark" | "hurt" | "die" | "respawn"
  | "step" | "land" | "pad" | "portal" | "grenadeBounce" | "grenadeThrow" | "beep"
  | "tick" | "go" | "kill" | "streak" | "heartbeat" | "win" | "lose";

/** sounds that can be replaced by a file in /public/sfx (names live in theme/sounds.ts) */
export const MILITIA_FILE_SOUNDS: Partial<Record<MSound, SfxName>> = {
  pistol: "mShot",
  smg: "mSmg",
  shotgun: "mShotgun",
  sniper: "mSniper",
  rocket: "mRocket",
  boom: "mBoom",
  reload: "mReload",
  pick: "mPick",
  empty: "mEmpty",
};
export const MILITIA_SFX_NAMES = Object.values(MILITIA_FILE_SOUNDS) as SfxName[];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
    const len = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  if (master) master.gain.value = useThemeStore.getState().volume > 0 ? 0.9 : 0;
  return ctx;
}

/** call from a user gesture (first tap/click) so mobile browsers allow audio */
export function unlockAudio() {
  ac();
}

interface Opts {
  gain?: number;
  pan?: number;
}

function out(c: AudioContext, pan = 0): AudioNode {
  const p = c.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(master!);
  return p;
}

function tone(c: AudioContext, o: Opts, f1: number, f2: number, dur: number, type: OscillatorType, g: number, delay = 0) {
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const gn = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f1, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
  const v = g * (o.gain ?? 1);
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + 0.008);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gn);
  gn.connect(out(c, o.pan));
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise(c: AudioContext, o: Opts, dur: number, ftype: BiquadFilterType, f1: number, f2: number, g: number, delay = 0, q = 1) {
  const t = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = ftype;
  f.Q.value = q;
  f.frequency.setValueAtTime(f1, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  const gn = c.createGain();
  const v = g * (o.gain ?? 1);
  gn.gain.setValueAtTime(Math.max(0.0002, v), t);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(gn);
  gn.connect(out(c, o.pan));
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

const synths: Record<MSound, (c: AudioContext, o: Opts) => void> = {
  pistol: (c, o) => {
    noise(c, o, 0.1, "bandpass", 2400, 900, 0.5, 0, 0.8);
    tone(c, o, 220, 70, 0.1, "square", 0.25);
  },
  smg: (c, o) => {
    noise(c, o, 0.07, "bandpass", 3000, 1200, 0.4, 0, 0.8);
    tone(c, o, 260, 90, 0.06, "square", 0.18);
  },
  minigun: (c, o) => {
    noise(c, o, 0.05, "bandpass", 2600, 1400, 0.3, 0, 0.7);
    tone(c, o, 200, 80, 0.05, "sawtooth", 0.15);
  },
  shotgun: (c, o) => {
    noise(c, o, 0.28, "lowpass", 2600, 300, 0.9);
    tone(c, o, 150, 40, 0.22, "sawtooth", 0.45);
    noise(c, o, 0.06, "highpass", 3500, 2500, 0.3, 0.3);
    tone(c, o, 700, 500, 0.04, "square", 0.12, 0.38); // pump
    tone(c, o, 500, 350, 0.05, "square", 0.12, 0.46);
  },
  sniper: (c, o) => {
    noise(c, o, 0.08, "highpass", 5000, 3000, 0.8);
    noise(c, o, 0.6, "lowpass", 1800, 150, 0.8);
    tone(c, o, 110, 28, 0.5, "sine", 0.7);
    noise(c, o, 0.5, "lowpass", 900, 120, 0.25, 0.18); // echo
  },
  rocket: (c, o) => {
    tone(c, o, 140, 50, 0.25, "sawtooth", 0.5);
    noise(c, o, 0.9, "bandpass", 300, 2200, 0.7, 0, 1.2); // whoosh
    noise(c, o, 0.5, "lowpass", 1200, 200, 0.4, 0.05);
  },
  flame: (c, o) => {
    noise(c, o, 0.14, "bandpass", 900, 500, 0.35, 0, 0.6);
  },
  boom: (c, o) => {
    noise(c, o, 0.9, "lowpass", 2400, 90, 1);
    tone(c, o, 90, 24, 0.8, "sine", 0.9);
    noise(c, o, 0.5, "bandpass", 1000, 300, 0.4, 0.12);
  },
  reload: (c, o) => {
    tone(c, o, 900, 600, 0.04, "square", 0.18);
    tone(c, o, 500, 400, 0.05, "square", 0.15, 0.12);
  },
  reloadDone: (c, o) => {
    tone(c, o, 600, 1100, 0.05, "square", 0.2);
    tone(c, o, 1300, 1000, 0.05, "square", 0.18, 0.08);
  },
  empty: (c, o) => tone(c, o, 1200, 900, 0.03, "square", 0.2),
  pick: (c, o) => {
    tone(c, o, 660, 660, 0.09, "triangle", 0.3);
    tone(c, o, 880, 880, 0.09, "triangle", 0.3, 0.08);
    tone(c, o, 1320, 1320, 0.16, "triangle", 0.3, 0.16);
  },
  heal: (c, o) => {
    tone(c, o, 523, 523, 0.12, "sine", 0.35);
    tone(c, o, 659, 659, 0.12, "sine", 0.35, 0.1);
    tone(c, o, 784, 784, 0.12, "sine", 0.35, 0.2);
    tone(c, o, 1046, 1046, 0.3, "sine", 0.35, 0.3);
  },
  quad: (c, o) => {
    tone(c, o, 200, 1600, 0.45, "sawtooth", 0.28);
    tone(c, o, 100, 800, 0.45, "square", 0.15);
    noise(c, o, 0.4, "highpass", 2000, 6000, 0.2, 0.2);
  },
  swap: (c, o) => {
    noise(c, o, 0.08, "bandpass", 1500, 800, 0.3);
    tone(c, o, 400, 300, 0.05, "square", 0.1);
  },
  hitMark: (c, o) => tone(c, o, 1700, 1100, 0.05, "triangle", 0.3),
  hurt: (c, o) => {
    tone(c, o, 220, 90, 0.18, "sawtooth", 0.35);
    noise(c, o, 0.12, "lowpass", 1500, 300, 0.4);
  },
  die: (c, o) => {
    tone(c, o, 420, 60, 0.7, "sawtooth", 0.4);
    tone(c, o, 300, 40, 0.8, "square", 0.2, 0.05);
    noise(c, o, 0.5, "lowpass", 2000, 150, 0.4);
  },
  respawn: (c, o) => {
    tone(c, o, 200, 900, 0.35, "sine", 0.3);
    tone(c, o, 400, 1800, 0.35, "triangle", 0.15);
  },
  step: (c, o) => noise(c, o, 0.05, "lowpass", 700, 250, 0.12),
  land: (c, o) => {
    noise(c, o, 0.1, "lowpass", 600, 150, 0.3);
    tone(c, o, 90, 45, 0.1, "sine", 0.3);
  },
  pad: (c, o) => {
    tone(c, o, 180, 900, 0.22, "sine", 0.4);
    tone(c, o, 360, 1400, 0.18, "triangle", 0.15);
  },
  portal: (c, o) => {
    tone(c, o, 300, 1200, 0.3, "sine", 0.3);
    tone(c, o, 1200, 300, 0.3, "sine", 0.25, 0.1);
    tone(c, o, 600, 600, 0.3, "triangle", 0.1);
  },
  grenadeBounce: (c, o) => tone(c, o, 1800, 900, 0.05, "square", 0.12),
  grenadeThrow: (c, o) => noise(c, o, 0.2, "bandpass", 500, 1500, 0.3),
  beep: (c, o) => tone(c, o, 1400, 1400, 0.04, "square", 0.12),
  tick: (c, o) => tone(c, o, 880, 880, 0.12, "sine", 0.35),
  go: (c, o) => {
    tone(c, o, 1318, 1318, 0.35, "sine", 0.4);
    tone(c, o, 1760, 1760, 0.35, "triangle", 0.25);
  },
  kill: (c, o) => {
    tone(c, o, 1568, 1568, 0.3, "sine", 0.4);
    tone(c, o, 2093, 2093, 0.4, "sine", 0.3, 0.07);
  },
  streak: (c, o) => {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(c, o, f, f, 0.14, "square", 0.18, i * 0.07));
  },
  heartbeat: (c, o) => {
    tone(c, o, 70, 45, 0.12, "sine", 0.6);
    tone(c, o, 60, 40, 0.14, "sine", 0.45, 0.17);
  },
  win: (c, o) => {
    [523, 659, 784, 1046].forEach((f, i) => tone(c, o, f, f, 0.25, "triangle", 0.3, i * 0.14));
    tone(c, o, 1318, 1318, 0.7, "triangle", 0.3, 0.6);
  },
  lose: (c, o) => {
    [392, 349, 311, 262].forEach((f, i) => tone(c, o, f, f * 0.97, 0.3, "sawtooth", 0.2, i * 0.2));
  },
};

/**
 * Play a Cat Militia sound. `x,y` is where it happened and `view` the listener,
 * so far-away sounds get quieter and come from the correct side.
 */
export function msound(name: MSound, at?: { x: number; y: number; lx: number; ly: number }, vol = 1) {
  if (!useThemeStore.getState().sfxOn) return;
  let gain = vol;
  let pan = 0;
  if (at) {
    const dx = at.x - at.lx;
    const dy = at.y - at.ly;
    const d = Math.hypot(dx, dy);
    gain *= 1 / (1 + (d / 650) ** 2);
    pan = Math.max(-1, Math.min(1, dx / 900));
    if (gain < 0.04) return;
  }
  const file = MILITIA_FILE_SOUNDS[name];
  if (file && sfxReady(file)) {
    playSfx(file, gain);
    return;
  }
  const c = ac();
  if (!c) return;
  synths[name](c, { gain, pan });
}

/* ---------- looping jetpack roar ---------- */
let jet: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;

export function setJetSound(on: boolean) {
  if (!useThemeStore.getState().sfxOn) on = false;
  const c = on || jet ? ac() : null;
  if (!c) return;
  if (on && !jet) {
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 520;
    filter.Q.value = 0.7;
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.16, c.currentTime + 0.08);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master!);
    src.start();
    jet = { src, gain, filter };
  } else if (!on && jet) {
    const j = jet;
    jet = null;
    j.gain.gain.cancelScheduledValues(c.currentTime);
    j.gain.gain.linearRampToValueAtTime(0, c.currentTime + 0.12);
    j.src.stop(c.currentTime + 0.15);
  }
}
