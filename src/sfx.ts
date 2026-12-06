// Tiny synth: every sound is generated, no audio files. A master gain and a
// compressor keep pile-ups from clipping. The context is created (or resumed)
// on the first tap, which iOS Safari requires.
let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let enabled = true;
const last = new Map<string, number>();
let voices = 0;

export function setSound(on: boolean) { enabled = on; }
export function soundOn() { return enabled; }

export function unlockAudio() {
  try {
    if (!ac) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac = new Ctx();
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 6;
      master = ac.createGain(); master.gain.value = 0.55;
      master.connect(comp).connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') void ac.resume();
  } catch { /* no audio: play silently */ }
}

function ok(name: string, gap = 35): boolean {
  if (!enabled || !ac || !master || ac.state !== 'running' || voices > 14) return false;
  const now = performance.now();
  if (now - (last.get(name) ?? 0) < gap) return false;
  last.set(name, now);
  return true;
}

function env(g: GainNode, t: number, vol: number, dur: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function osc(type: OscillatorType, f1: number, f2: number, dur: number, vol: number, delay = 0, vib = 0) {
  const t = ac!.currentTime + delay, o = ac!.createOscillator(), g = ac!.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  if (vib) { const l = ac!.createOscillator(), lg = ac!.createGain(); l.frequency.value = 18; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur); }
  env(g, t, vol, dur); o.connect(g).connect(master!); voices++; o.onended = () => voices--; o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, type: BiquadFilterType, freq: number, q = 1, delay = 0) {
  const t = ac!.currentTime + delay, s = ac!.createBufferSource(), f = ac!.createBiquadFilter(), g = ac!.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  env(g, t, vol, dur); s.connect(f).connect(g).connect(master!); voices++; s.onended = () => voices--; s.start(t); s.stop(t + dur + 0.02);
}

export const sfx = {
  boing: () => ok('boing', 60) && osc('sine', 140, 460, 0.35, 0.35, 0, 30),
  clack: (v = 1) => ok('clack', 45) && noise(0.07, 0.35 * v, 'bandpass', 1800, 4),
  bounce: (v = 1) => ok('bounce', 45) && osc('sine', 260, 120, 0.12, 0.3 * v),
  flump: (v = 1) => ok('flump', 50) && noise(0.16, 0.5 * v, 'lowpass', 380, 1),
  squeak: () => ok('squeak', 80) && osc('triangle', 900, 1300, 0.12, 0.12, 0, 60),
  pop: () => ok('pop', 40) && (osc('triangle', 900, 160, 0.1, 0.3), noise(0.05, 0.3, 'highpass', 2000)),
  splash: () => ok('splash', 90) && noise(0.25, 0.25, 'highpass', 2500, 0.7),
  spray: () => ok('spray', 70) && noise(0.09, 0.12, 'bandpass', 3200, 2),
  fwump: () => ok('fwump', 80) && (noise(0.18, 0.5, 'lowpass', 500), osc('sine', 220, 90, 0.18, 0.2)),
  sparkle: () => ok('sparkle', 80) && [0, 0.06, 0.12].forEach((d, i) => osc('sine', 1100 + i * 350, 1600 + i * 350, 0.14, 0.1, d)),
  spawn: () => ok('spawn', 50) && osc('triangle', 380, 760, 0.13, 0.2),
  tick: () => ok('tick', 90) && osc('square', 1500, 1500, 0.025, 0.04),
  on: () => ok('on', 60) && osc('triangle', 520, 980, 0.09, 0.14),
  off: () => ok('off', 60) && osc('triangle', 700, 360, 0.09, 0.12),
  honk: () => ok('honk', 200) && (osc('sawtooth', 330, 300, 0.22, 0.12), osc('square', 247, 230, 0.22, 0.06)),
  shake: () => ok('shake', 90) && noise(0.08, 0.3, 'highpass', 5000, 1),
  pfft: () => ok('pfft', 400) && (osc('sawtooth', 120, 70, 0.5, 0.18, 0, 40), noise(0.45, 0.15, 'lowpass', 400, 2)),
  arf: (p = 1) => ok('arf', 300) && (osc('square', 520 * p, 380 * p, 0.09, 0.1), osc('square', 560 * p, 400 * p, 0.09, 0.1, 0.14)),
  whoosh: () => ok('whoosh', 200) && noise(0.6, 0.35, 'bandpass', 900, 0.8),
  boom: () => ok('boom', 120) && osc('sine', 120, 50, 0.3, 0.4),
  ding: () => ok('ding', 300) && (osc('sine', 1320, 1300, 0.5, 0.18), osc('sine', 1046, 1040, 0.7, 0.16, 0.28)),
  hiss: () => ok('hiss', 200) && noise(0.35, 0.18, 'highpass', 3500, 0.6),
  click: () => ok('click', 30) && osc('triangle', 1300, 1100, 0.04, 0.12),
  glue: () => ok('glue', 60) && (noise(0.12, 0.25, 'lowpass', 900, 3), osc('sine', 300, 500, 0.12, 0.12)),
  full: () => ok('full', 300) && (osc('square', 220, 200, 0.12, 0.08), osc('square', 180, 160, 0.14, 0.08, 0.13)),
  confetti: () => ok('confetti', 120) && (noise(0.1, 0.45, 'highpass', 1200), [0, 0.05, 0.1, 0.15].forEach((d, i) => osc('sine', 900 + i * 200, 1400 + i * 200, 0.12, 0.08, d + 0.05))),
  /** pitch is per buddy so every buddy has their own voice */
  giggle: (pitch = 1) => ok('giggle', 250) && [0, 0.11, 0.22].forEach((d, i) => osc('sine', (520 + i * 70) * pitch, (700 + i * 70) * pitch, 0.09, 0.18, d, 25)),
  hi: (pitch = 1) => ok('hi', 250) && osc('sine', 420 * pitch, 640 * pitch, 0.18, 0.2, 0, 15),
  oof: (pitch = 1) => ok('oof', 150) && osc('sine', 330 * pitch, 160 * pitch, 0.2, 0.22, 0, 10),
  snore: (pitch = 1) => ok('snore', 1500) && noise(0.5, 0.12 * pitch, 'lowpass', 300, 2),
};
