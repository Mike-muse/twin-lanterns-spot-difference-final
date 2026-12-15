// audio.js — every sound in Twin Lanterns is synthesised with WebAudio.
// No audio files, no network: a few oscillators and a noise buffer cover
// chimes, buzzes, shimmers and the level-complete fanfare. The context is
// created lazily on the first user gesture so browsers never block it.

let ctx = null;
let master = null;
let muted = false;

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  // A gentle compressor keeps stacked sparkles from clipping.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 6;
  master.connect(comp);
  comp.connect(ctx.destination);
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (master && ctx) {
    master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
  }
}

export function isMuted() {
  return muted;
}

/** One enveloped oscillator note. `when` is seconds from now. */
function tone(freq, { type = 'sine', dur = 0.25, gain = 0.22, when = 0, slideTo = null } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env);
  env.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** Short filtered noise burst, for confetti pops and soft thuds. */
function noise({ dur = 0.18, gain = 0.12, when = 0, freq = 1800 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + when;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const env = ac.createGain();
  env.gain.setValueAtTime(gain, t0);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(env);
  env.connect(master);
  src.start(t0);
}

// Pentatonic ladder: each chained find climbs one rung, so a long streak
// literally sounds like it is rising.
const LADDER = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export const sfx = {
  /** Correct find; pitch rises with the current streak. */
  find(streak = 1) {
    const base = LADDER[Math.min(streak - 1, LADDER.length - 1)];
    tone(base, { type: 'sine', dur: 0.32, gain: 0.24 });
    tone(base * 2, { type: 'triangle', dur: 0.22, gain: 0.1, when: 0.02 });
    tone(base * 1.5, { type: 'sine', dur: 0.3, gain: 0.12, when: 0.07 });
    noise({ dur: 0.12, gain: 0.05, freq: 5200 });
  },
  /** Wrong tap: a low, soft buzz — clear but never harsh. */
  wrong() {
    tone(196, { type: 'square', dur: 0.16, gain: 0.07, slideTo: 147 });
    tone(98, { type: 'sine', dur: 0.2, gain: 0.12 });
  },
  /** Tapping a difference that is already found: a neutral blip. */
  already() {
    tone(740, { type: 'triangle', dur: 0.12, gain: 0.1 });
    tone(740, { type: 'triangle', dur: 0.12, gain: 0.07, when: 0.11 });
  },
  /** Hint: a little harp glissando sweeping upward. */
  hint() {
    [659.25, 783.99, 987.77, 1318.51].forEach((f, i) =>
      tone(f, { type: 'sine', dur: 0.4, gain: 0.12, when: i * 0.06 }),
    );
  },
  /** UI click. */
  click() {
    tone(880, { type: 'triangle', dur: 0.07, gain: 0.08 });
  },
  /** Magnifier toggle: a soft lens whoosh. */
  zoom(on) {
    tone(on ? 420 : 640, {
      type: 'sine',
      dur: 0.16,
      gain: 0.08,
      slideTo: on ? 840 : 380,
    });
  },
  /** Level complete fanfare with a confetti pop on top. */
  complete(stars = 3) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      tone(f, { type: 'triangle', dur: 0.5, gain: 0.2, when: i * 0.11 });
      tone(f * 2, { type: 'sine', dur: 0.35, gain: 0.06, when: i * 0.11 });
    });
    if (stars >= 3) tone(1567.98, { type: 'sine', dur: 0.7, gain: 0.14, when: 0.48 });
    noise({ dur: 0.35, gain: 0.1, freq: 2600, when: 0.05 });
    noise({ dur: 0.3, gain: 0.07, freq: 3800, when: 0.22 });
  },
  /** Final screen: the fanfare plus a warm resolving chord. */
  finale() {
    sfx.complete(3);
    [261.63, 329.63, 392.0, 523.25].forEach((f) =>
      tone(f, { type: 'triangle', dur: 1.4, gain: 0.09, when: 0.7 }),
    );
  },
};
