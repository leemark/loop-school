'use strict';
/* Sounds and signal path.
   Every pad is rendered once into a buffer, so a tap on a phone plays straight away.
   The same signal path (a "rig") runs live and offline, so an exported loop matches what you heard. */

const mod = (a, b) => ((a % b) + b) % b;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SR = 44100, TAU = Math.PI * 2, E = 1e-6;

const NAME = { drums: 'Drums', bass: 'Bass', chords: 'Chords', lead: 'Lead', mic: 'Mic' };
const SOUNDS = {
  drums: { dusty: 'Dusty kit', club: 'Club kit', deep: 'Deep kit', hands: 'Hand drums' },
  bass: { round: 'Round bass', upright: 'Upright bass', sub: 'Sub bass' },
  chords: { keys: 'Electric piano', pad: 'Warm pad', nylon: 'Nylon guitar', stab: 'House stab' },
  lead: { glass: 'Glass', box: 'Music box', flute: 'Flute', harp: 'Harp' },
};
const FIRST = { drums: 'dusty', bass: 'round', chords: 'keys', lead: 'glass', mic: 'mic' };
const FXN = { dry: 'No input FX', echo: 'Echo', space: 'Space', crunch: 'Crunch' };

/* ---------- notes ---------- */
const SCALE = { min: [0, 2, 3, 5, 7, 8, 10], maj: [0, 2, 4, 5, 7, 9, 11] };
const PENT = { min: [0, 3, 5, 7, 10, 12, 15, 17], maj: [0, 2, 4, 7, 9, 12, 14, 16] };
const CHORD = { // scale degree of each chord pad; 1 marks a seventh
  min: [[0], [2], [3], [4], [5], [6], [0, 1], [5, 1]],
  maj: [[0], [1], [2], [3], [4], [5], [0, 1], [3, 1]],
};
const KIT_PADS = ['Kick', 'Snare', 'Clap', 'Tom', 'Hat', 'Open hat', 'Shaker', 'Block'];
const HAND_PADS = ['Low', 'Open', 'Slap', 'Tap', 'Shaker', 'Jingle', 'Clave', 'Bell'];
const DEEP_PADS = ['Kick', 'Snare', 'Clap', 'Tom', 'Hat', 'Open hat', 'Shaker', 'Cowbell'];

const noteName = n => {
  const home = mod(S.mode === 'min' ? S.key + 3 : S.key, 12), flat = [5, 10, 3, 8, 1].includes(home);
  return (flat ? ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
    : ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])[mod(n, 12)];
};
const degree = d => SCALE[S.mode][d % 7] + 12 * Math.floor(d / 7);
const chordSteps = p => { const [d, sev] = CHORD[S.mode][p]; return [0, 2, 4].concat(sev ? [6] : []).map(k => degree(d + k)); };
const lowRoot = () => { const k = mod(S.key - 9, 12); return 33 + k - (k > 7 ? 12 : 0); };
/* MIDI notes a pad plays: used by the synths, the "fits the chord" dots and MIDI export */
function padNotes(i, p) {
  if (i === 'bass') return [lowRoot() + PENT[S.mode][p]];
  if (i === 'lead') return [lowRoot() + 36 + PENT[S.mode][p]];
  const n = chordSteps(p);
  return [48 + mod(S.key + n[0], 12), ...n.map(x => 55 + mod(S.key + x - 55, 12)).sort((a, b) => a - b)];
}
function padNames(i, s) {
  if (i === 'drums') return s === 'hands' ? HAND_PADS : s === 'deep' ? DEEP_PADS : KIT_PADS;
  if (i === 'chords') return CHORD[S.mode].map((c, p) => {
    const n = chordSteps(p);
    return noteName(S.key + n[0]) + (n[1] - n[0] === 3 ? 'm' : '') + (c[1] ? (n[3] - n[0] === 11 ? 'maj7' : '7') : '');
  });
  return PENT[S.mode].map(n => noteName(S.key + n));
}

/* ---------- small DSP kit ---------- */
const rnd = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const blank = d => new Float32Array(Math.ceil(d * SR));
const each = (y, f) => { for (let i = 0; i < y.length; i++) y[i] = f(i / SR, i); return y; };
function filt(x, type, f, q = .7) {
  const w = TAU * f / SR, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
  let b0, b1, b2;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else { b0 = a; b1 = 0; b2 = -a; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  return x;
}
const unit = y => { let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < y.length; i++) y[i] /= m; return y; };
const push = (y, k) => { unit(y); const m = Math.tanh(k); for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] * k) / m; return y; };
const mix = (d, ...parts) => { const y = blank(d); for (const [x, g, at = 0] of parts) { const o = Math.round(at * SR); for (let i = 0; i < x.length && i + o < y.length; i++) y[i + o] += x[i] * g; } return y; };
const noise = (d, dec, att = .0005, seed = 1) => { const r = rnd(seed); return each(blank(d), t => (r() * 2 - 1) * (t < att ? t / att : Math.exp(-(t - att) / dec))); };
const tone = (d, f0, f1, fall, dec) => { let p = 0; return each(blank(d), t => { p += (f1 + (f0 - f1) * Math.exp(-t / fall)) / SR; return Math.sin(p * TAU) * Math.exp(-t / dec) * Math.min(1, t / .0008); }); };
const metal = (d, dec, base = 40) => each(blank(d), t => [2, 3, 4.16, 5.43, 6.79, 8.21].reduce((s, r, k) => s + ((t * base * r + k * .13) % 1 < .5 ? 1 : -1), 0) / 6 * Math.exp(-t / dec));
const skin = (d, f, dec, amps, bend = .06) => { const R = [1, 1.59, 2.14, 2.3, 2.65, 2.92], ph = R.map(() => 0); return each(blank(d), t => amps.reduce((s, a, k) => { ph[k] += f * R[k] * (1 + bend * Math.exp(-t / .03)) / SR; return s + a * Math.sin(ph[k] * TAU) * Math.exp(-t / (dec / (1 + k * .55))); }, 0) * Math.min(1, t / .001)); };

function string(y, at, f, o) { // Karplus-Strong string, tuned with an allpass
  const s = o.soft ?? .5, P = SR / f - s, n = Math.floor(P), fr = P - n, C = (1 - fr) / (1 + fr), g = 10 ** (-3 / (f * (o.t60 || 2.5)));
  const r = rnd(o.seed || 7), raw = new Float32Array(n), line = new Float32Array(n);
  let low = 0, mean = 0, pow = 0;
  for (let i = 0; i < n; i++) { low += ((r() * 2 - 1) - low) * (o.bright || .5); raw[i] = low; mean += low / n; }
  const pos = Math.max(1, Math.floor(n * (o.pick || .2)));
  for (let i = 0; i < n; i++) { line[i] = raw[i] - mean - (raw[(i - pos + n) % n] - mean) * .85; pow += line[i] ** 2 / n; }
  const amp = (o.amp || 1) / Math.sqrt(pow || 1);
  let p = 0, x1 = 0, ax = 0, ay = 0;
  for (let i = at; i < y.length; i++) {
    const x = line[p], l = (x * (1 - s) + x1 * s) * g; x1 = x;
    const v = C * l + ax - C * ay; ax = l; ay = v; line[p] = v; p = p + 1 === n ? 0 : p + 1;
    y[i] += x * amp * Math.min(1, (i - at) / 40);
  }
}

/* ---------- drum kits ---------- */
const clap = (dec, f, seed) => filt(mix(.6, [noise(.02, .006, .0005, seed), 1], [noise(.02, .006, .0005, seed + 1), 1, .011], [noise(.5, dec, .0005, seed + 2), 1, .023]), 'bp', f, .9);
const DRUM = {
  dusty: [
    () => push(mix(.55, [tone(.55, 165, 52, .028, .15), 1], [tone(.16, 760, 240, .016, .032), .95], [filt(noise(.03, .003, .0003, 3), 'lp', 4200), .8]), 2.4),
    () => filt(push(mix(.4, [tone(.3, 255, 182, .015, .06), .8], [tone(.3, 390, 330, .01, .035), .4], [filt(noise(.4, .075, .0005, 5), 'hp', 1300), .8]), 1.8), 'lp', 7600),
    () => filt(clap(.085, 1350, 11), 'lp', 7000),
    () => push(mix(.55, [tone(.55, 190, 104, .05, .16), 1], [tone(.3, 420, 250, .05, .06), .5], [filt(noise(.05, .008, .0005, 9), 'bp', 900), .5]), 1.8),
    () => filt(filt(mix(.16, [noise(.16, .022, .0005, 13), .8], [metal(.16, .02), .5]), 'hp', 6800), 'lp', 11500),
    () => filt(filt(mix(.55, [noise(.55, .14, .001, 15), .8], [metal(.55, .13), .6]), 'hp', 6200), 'lp', 11500),
    () => filt(noise(.2, .032, .026, 17), 'bp', 5600, 1),
    () => mix(.18, [tone(.18, 960, 880, .01, .022), 1], [tone(.18, 1480, 1400, .01, .012), .5]),
  ],
  club: [
    () => push(mix(.6, [tone(.6, 240, 50, .022, .19), 1], [tone(.14, 1250, 300, .012, .026), 1], [noise(.02, .002, .0002, 23), .9]), 2.8),
    () => push(mix(.4, [tone(.3, 290, 205, .012, .05), .7], [filt(noise(.4, .095, .0005, 25), 'hp', 1900), 1]), 1.8),
    () => clap(.12, 1550, 27),
    () => push(mix(.55, [tone(.55, 260, 122, .04, .17), 1], [tone(.3, 560, 300, .04, .06), .5], [noise(.02, .003, .0003, 29), .4]), 1.9),
    () => filt(mix(.14, [metal(.14, .018), .9], [noise(.14, .016, .0004, 31), .6]), 'hp', 8400),
    () => filt(mix(.55, [metal(.55, .15), .9], [noise(.55, .15, .0008, 33), .7]), 'hp', 7600),
    () => filt(noise(.16, .024, .02, 35), 'hp', 7000),
    () => mix(.16, [tone(.16, 1240, 1200, .01, .02), 1], [tone(.16, 1870, 1800, .01, .012), .6]),
  ],
  deep: [
    () => push(mix(1.1, [tone(1.1, 118, 47, .035, .38), 1], [tone(.14, 700, 210, .016, .03), .85], [filt(noise(.02, .002, .0003, 41), 'lp', 3500), .6]), 3),
    () => push(mix(.4, [tone(.3, 252, 238, .02, .05), .7], [tone(.3, 490, 476, .02, .032), .5], [filt(noise(.4, .07, .0005, 43), 'hp', 2400), .7]), 1.4),
    () => clap(.1, 1150, 45),
    () => push(mix(.8, [tone(.8, 168, 92, .07, .24), 1], [tone(.4, 380, 215, .06, .08), .5]), 1.9),
    () => filt(metal(.12, .014, 54), 'hp', 7400),
    () => filt(metal(.7, .2, 54), 'hp', 7000),
    () => filt(noise(.12, .014, .014, 47), 'bp', 7200, 1.2),
    () => filt(each(blank(.5), t => ((t * 540 % 1 < .5 ? 1 : -1) + (t * 800 % 1 < .5 ? 1 : -1)) * (.6 * Math.exp(-t / .018) + .4 * Math.exp(-t / .12))), 'bp', 2100, .8),
  ],
  hands: [
    () => push(mix(.8, [skin(.8, 74, .3, [1, .35, .15], .25), 1], [filt(noise(.05, .008, .0008, 51), 'lp', 900), .5], [tone(.2, 640, 290, .02, .045), .8]), 1.9),
    () => mix(.6, [skin(.6, 212, .2, [1, .5, .3, .2, .12]), 1], [filt(noise(.03, .004, .0004, 53), 'bp', 1600), .4]),
    () => mix(.35, [skin(.35, 322, .06, [.6, .8, .8, .7, .7, .6]), 1], [filt(noise(.12, .018, .0003, 55), 'bp', 2700, .8), 1.4]),
    () => mix(.2, [skin(.2, 268, .035, [.8, .5, .3]), 1], [filt(noise(.03, .004, .0004, 57), 'bp', 1900), .5]),
    () => filt(noise(.2, .035, .03, 59), 'bp', 5200, .9),
    () => filt(mix(.5, [metal(.5, .06, 93), .7], [metal(.4, .09, 117), .6, .013], [noise(.3, .05, .001, 61), .5]), 'hp', 5600),
    () => mix(.12, [tone(.12, 2520, 2480, .01, .022), 1], [tone(.12, 5100, 5060, .01, .008), .2]),
    () => mix(.7, [tone(.7, 588, 587, .01, .16), 1], [tone(.7, 848, 846, .01, .12), .7], [tone(.7, 1640, 1638, .01, .05), .35], [tone(.7, 2310, 2300, .01, .03), .2]),
  ],
};

/* ---------- tuned sounds: rendered by the browser's offline audio engine, or as strings ---------- */
const TUNED = {
  round: { dur: 3.4, rel: .035, node(k, t, [m]) {
    const f = hz(m), a = k.gain(0), lp = k.filter('lowpass', 1500, 3);
    lp.frequency.setValueAtTime(2300, t); lp.frequency.exponentialRampToValueAtTime(680, t + .35);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + .006); a.gain.exponentialRampToValueAtTime(.55, t + .5); a.gain.exponentialRampToValueAtTime(.002, t + 3.3);
    const s = k.gain(.6), u = k.gain(.6); k.osc('sawtooth', f, 0, t, 3.3, s); k.osc('square', f, 6, t, 3.3, s); k.osc('sine', f, 0, t, 3.3, u);
    s.connect(lp).connect(a); u.connect(a); a.connect(k.out); } },
  sub: { dur: 3.6, rel: .06, node(k, t, [m]) {
    const f = hz(m), a = k.gain(0), d = k.gain(2), sh = k.o.createWaveShaper(), lp = k.filter('lowpass', 2200, .7);
    sh.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 3.4 + .5) - Math.tanh(.5));
    const s = k.osc('sine', f, 0, t, 3.5, d); s.frequency.setValueAtTime(f * 1.7, t); s.frequency.exponentialRampToValueAtTime(f, t + .04);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + .006); a.gain.setValueAtTime(1, t + .15); a.gain.exponentialRampToValueAtTime(.4, t + 1.8); a.gain.exponentialRampToValueAtTime(.002, t + 3.5);
    d.connect(sh).connect(lp).connect(a).connect(k.out); } },
  upright: { dur: 2.6, rel: .07, string([m]) {
    const y = blank(2.6), f = hz(m); string(y, 0, f, { soft: .5, bright: .16, pick: .28, t60: 1.9, seed: m }); unit(y);
    return push(filt(mix(2.6, [y, 1], [tone(2.6, f * 1.02, f, .02, .55), .55], [filt(noise(.03, .006, .001, m), 'bp', 1100), .12]), 'lp', 3000), 1.5); } },

  keys: { dur: 6.4, rel: .13, node(k, t, notes) {
    const trem = k.gain(.92), lfo = k.gain(.08); k.osc('sine', 4.6, 0, t, 6.3, lfo); lfo.connect(trem.gain); trem.connect(k.out);
    notes.forEach((m, j) => {
      const f = hz(m), v = j ? .22 : .3, a = k.gain(0), idx = k.gain(0), ti = k.gain(0);
      idx.gain.setValueAtTime(f * 1.5, t); idx.gain.exponentialRampToValueAtTime(f * .35, t + .7); idx.gain.exponentialRampToValueAtTime(f * .08, t + 5);
      const c = k.osc('sine', f, j % 2 ? 4 : -4, t, 6.3, a); k.osc('sine', f, 0, t, 6.3, idx); idx.connect(c.frequency);
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .005); a.gain.exponentialRampToValueAtTime(v * .45, t + 1.2); a.gain.exponentialRampToValueAtTime(.0008, t + 6.2); a.connect(trem);
      ti.gain.setValueAtTime(v * .16, t); ti.gain.exponentialRampToValueAtTime(.0003, t + .16); k.osc('sine', Math.min(f * 14, 9000), 0, t, .18, ti); ti.connect(trem); }); } },
  pad: { dur: 9, rel: .45, node(k, t, notes) {
    const lp = k.filter('lowpass', 900, .6); lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(1500, t + 2.2); lp.frequency.linearRampToValueAtTime(800, t + 8.5); lp.connect(k.out);
    notes.forEach((m, j) => { const f = hz(m), a = k.gain(0), v = j ? .12 : .17; a.connect(lp);
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .4); a.gain.setValueAtTime(v, t + 6); a.gain.linearRampToValueAtTime(0, t + 8.9);
      for (const d of [-9, 7]) k.osc('sawtooth', f, d + j, t, 8.9, a); k.osc('triangle', f / (j ? 1 : 2), 0, t, 8.9, a); }); } },
  stab: { dur: 3, rel: .06, node(k, t, notes) {
    const lp = k.filter('lowpass', 900, 3), a = k.gain(0); lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(950, t + .22); lp.frequency.exponentialRampToValueAtTime(500, t + 2);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + .004); a.gain.exponentialRampToValueAtTime(.42, t + .3); a.gain.exponentialRampToValueAtTime(.002, t + 2.9); lp.connect(a).connect(k.out);
    notes.forEach((m, j) => { const g = k.gain(j ? .16 : .2); g.connect(lp); k.osc('sawtooth', hz(m), -7, t, 2.9, g); k.osc('sawtooth', hz(m), 8, t, 2.9, g); k.osc('square', hz(m) / 2, 0, t, 2.9, g); }); } },
  nylon: { dur: 4.6, rel: .12, string(notes) {
    const y = blank(4.6), up = [notes[0] - (notes[0] > 51 ? 12 : 0), ...notes.slice(1)];
    up.forEach((m, j) => string(y, Math.round(j * .015 * SR), hz(m), { soft: .42, bright: .34, pick: .23, t60: 3.6, seed: m + j, amp: j ? .8 : 1 }));
    return filt(mix(4.6, [unit(y), 1], [tone(.2, 118, 108, .02, .05), .12]), 'lp', 5200); } },

  glass: { dur: 4.2, rel: .09, node(k, t, [m]) {
    const f = hz(m), a = k.gain(0), lp = k.filter('lowpass', 3200, .7), vd = k.gain(0), q = k.gain(.16);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + .014); a.gain.exponentialRampToValueAtTime(.5, t + .4); a.gain.exponentialRampToValueAtTime(.002, t + 4.1);
    vd.gain.setValueAtTime(0, t + .25); vd.gain.linearRampToValueAtTime(f * .006, t + .7); k.osc('sine', 5.2, 0, t, 4.1, vd);
    vd.connect(k.osc('triangle', f, 0, t, 4.1, a).frequency); vd.connect(k.osc('square', f, 4, t, 4.1, q).frequency); q.connect(a); a.connect(lp).connect(k.out); } },
  box: { dur: 2.6, rel: .3, node(k, t, [m]) {
    const f = hz(m + 12); [[1, 1, 1.5], [2.76, .32, .5], [5.4, .16, .18], [8.93, .07, .08]].forEach(([r, v, d]) => {
      if (f * r > 15000) return; const a = k.gain(0); a.connect(k.out); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .002); a.gain.exponentialRampToValueAtTime(.0004, t + d * 1.6); k.osc('sine', f * r, 0, t, d * 1.6, a); }); } },
  flute: { dur: 4.4, rel: .11, node(k, t, [m]) {
    const f = hz(m), a = k.gain(0), vd = k.gain(0), b = k.filter('bandpass', f * 2, 1.4), bg = k.gain(.22);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + .075); a.gain.linearRampToValueAtTime(.82, t + .3); a.gain.setValueAtTime(.82, t + 2.8); a.gain.linearRampToValueAtTime(0, t + 4.3); a.connect(k.out);
    vd.gain.setValueAtTime(0, t + .35); vd.gain.linearRampToValueAtTime(f * .008, t + .9); k.osc('sine', 5, 0, t, 4.3, vd);
    [[1, 1], [2, .22], [3, .09], [4, .03]].forEach(([r, v]) => { const g = k.gain(v); g.connect(a); vd.connect(k.osc('sine', f * r, 0, t, 4.3, g).frequency); });
    k.noise(t, 4.3, b); b.connect(bg).connect(a); } },
  harp: { dur: 3.4, rel: .35, string([m]) { const y = blank(3.4); string(y, 0, hz(m), { soft: .3, bright: .62, pick: .45, t60: 2.8, seed: m }); return filt(y, 'hp', 160); } },
};

/* Loudness target of each sound in dB, averaged between a full-range speaker and what a phone can reproduce.
   Levelling by loudness means a change of sound does not change the balance of the song. */
const DRUM_DB = [-15, -17, -20, -18.5, -31, -25, -30, -27];
const LEVEL = { dusty: DRUM_DB, club: DRUM_DB, deep: DRUM_DB, hands: [-16.5, -18.5, -19.5, -27, -30, -26, -28, -26],
  round: -16, upright: -16, sub: -16, keys: -20.5, pad: -22.5, nylon: -20, stab: -21, glass: -18, box: -19, flute: -18.5, harp: -20.5 };
function loudness(d) {
  const n = Math.min(d.length, Math.round(SR * 1.2)), w = Math.round(SR * .2);
  const db = f => { const x = filt(d.slice(0, n), 'hp', f); let sum = 0, best = 0; for (let i = 0; i < n; i++) { sum += x[i] * x[i]; if (i >= w) sum -= x[i - w] * x[i - w]; if (sum > best) best = sum; } return 10 * Math.log10(best / w + 1e-12); };
  return (db(60) + db(350)) / 2;
}

const BUF = {}, BAKING = {};
const toBuffer = (d, target) => {
  unit(filt(d, 'hp', 24)); const n = d.length, g = Math.min(1, 10 ** ((target - loudness(d)) / 20)); for (let j = 0; j < n; j++) d[j] *= g * Math.min(1, (n - j) / 900);
  const b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR }); b.copyToChannel(d, 0); return b;
};
async function renderNodes(def, list) { // all eight notes in one offline pass, laid end to end
  const o = new OfflineAudioContext(1, Math.ceil(list.length * def.dur * SR), SR), len = Math.floor(def.dur * SR);
  const nb = o.createBuffer(1, SR, SR), nd = nb.getChannelData(0), r = rnd(99); for (let i = 0; i < SR; i++) nd[i] = r() * 2 - 1;
  const k = { o, out: o.destination,
    gain(v) { const g = o.createGain(); g.gain.value = v; return g; },
    filter(type, f, q) { const b = o.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; },
    osc(type, f, det, t, d, out) { const s = o.createOscillator(); s.type = type; s.frequency.value = f; s.detune.value = det; s.connect(out); s.start(t); s.stop(t + d); return s; },
    noise(t, d, out) { const s = o.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(out); s.start(t); s.stop(t + d); } };
  list.forEach((notes, i) => def.node(k, i * len / SR, notes));
  const all = (await o.startRendering()).getChannelData(0);
  return list.map((_, i) => all.slice(i * len, (i + 1) * len));
}
const instOf = s => Object.keys(SOUNDS).find(i => SOUNDS[i][s]);
const pause = () => new Promise(r => setTimeout(r));
async function bake(s) {
  const lv = LEVEL[s];
  if (DRUM[s]) { const out = []; for (let p = 0; p < 8; p++) out.push(toBuffer(DRUM[s][p](), lv[p])); return out; }
  const i = instOf(s), def = TUNED[s], list = Array.from({ length: 8 }, (_, p) => padNotes(i, p));
  if (def.node) return (await renderNodes(def, list)).map(d => toBuffer(d, lv));
  const out = []; for (const n of list) { out.push(toBuffer(def.string(n), lv)); await pause(); } return out;
}
/* make sure these sounds are ready; each is rendered once per key */
const ensure = list => Promise.all([...new Set(list)].filter(s => s && s !== 'mic' && !BUF[s]).map(s => BAKING[s] || (BAKING[s] = bake(s).then(b => { BUF[s] = b; delete BAKING[s]; }))));
function bakeClick() { BUF.click = [1580, 1050].map((f, i) => toBuffer(mix(.09, [tone(.09, f, f, .01, .014), 1], [tone(.09, f * 2, f * 2, .01, .005), .3]), i ? -29 : -25)); }
async function retune() { const used = Object.keys(BUF).filter(s => TUNED[s]); for (const s of used) delete BUF[s]; await ensure(used); }

/* ---------- signal path ---------- */
const vol = v => v * v * 1.1;
function impulse(c) {
  const n = Math.floor(c.sampleRate * 2.4), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch), r = rnd(71 + ch); let y = 0; for (let i = 0; i < n; i++) { const x = (r() * 2 - 1) * (1 - i / n) ** 3; y += (x - y) * .45; d[i] = y; } }
  return b;
}
function makeRig(c, live = true) {
  const R = { c, delays: [], ir: impulse(c), chains: {} }, g = v => { const x = c.createGain(); x.gain.value = v; return x; };
  R.beat = () => 60 / S.bpm;
  R.delay = (out, wet) => {
    const i = g(1), d = c.createDelay(2), f = g(.42), l = c.createBiquadFilter(), w = g(wet);
    l.type = 'lowpass'; l.frequency.value = 3000; d.delayTime.value = Math.min(1.9, R.beat() * .75); i.connect(d); d.connect(l); l.connect(f).connect(d); l.connect(w).connect(out); R.delays.push(d); return i;
  };
  R.room = (out, wet) => { const i = g(1), v = c.createConvolver(), w = g(wet); v.buffer = R.ir; i.connect(v).connect(w).connect(out); return i; };
  R.master = g(1);
  if (live) { // A soft limiter with no look-ahead. The browser's own compressor would hold every tap back by 6 ms.
    const clip = R.out = c.createWaveShaper(), pre = g(.5), k = .62; // the curve covers inputs up to 2, so the signal is halved going in
    clip.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = i / 1024 - 2, a = Math.abs(x); return a < k ? x : Math.sign(x) * (k + (.98 - k) * Math.tanh((a - k) / (.98 - k))); });
    R.pre = pre; R.master.connect(pre).connect(clip).connect(c.destination);
  } else R.master.connect(R.out = c.destination);
  R.echo = R.delay(R.master, .8); R.space = R.room(R.master, 1.1);
  R.live = g(.7); R.live.connect(R.master);
  R.strip = T.map(() => {
    const s = { in: g(1), lp: c.createBiquadFilter(), hp: c.createBiquadFilter(), on: g(0), chop: g(1), out: g(1), es: g(0), ss: g(0), chains: {} };
    s.lp.type = 'lowpass'; s.lp.frequency.value = 20000; s.hp.type = 'highpass'; s.hp.frequency.value = 20;
    s.in.connect(s.lp).connect(s.hp).connect(s.on).connect(s.chop).connect(s.out).connect(R.master); s.out.connect(s.es).connect(R.echo); s.out.connect(s.ss).connect(R.space); return s;
  });
  /* input FX: one path per destination, made the first time it is needed */
  R.chain = (store, out, fx) => {
    if (store[fx]) return store[fx];
    const i = g(1);
    if (fx === 'crunch') {
      const sh = c.createWaveShaper(), p = g(1.4), l = c.createBiquadFilter(); sh.curve = Float32Array.from({ length: 1025 }, (_, k) => Math.tanh((k / 512 - 1) * 6) * .5); sh.oversample = '2x'; l.type = 'lowpass'; l.frequency.value = 3400;
      i.connect(p).connect(sh).connect(l).connect(out);
    } else { i.connect(out); if (fx === 'echo') i.connect(R.delay(out, .55)); if (fx === 'space') i.connect(R.room(out, .9)); }
    return store[fx] = i;
  };
  /* Play one event. A late start joins partway through, so held notes and clips stay in time. */
  R.fire = (e, when, dest, { min = 0, vo = null, until = null } = {}) => {
    const b = e.buf || (BUF[e.s] && BUF[e.s][e.p]); if (!b) return null;
    const t = c.currentTime, st = Math.max(when, min, t), off = st - when;
    if (e.i === 'drums' && off > .06) return null;
    const rate = e.buf ? S.bpm / e.bpm : 1; if (off * rate >= b.duration) return null;
    const s = c.createBufferSource(), a = c.createGain(); s.buffer = b; s.playbackRate.value = rate;
    if (off > .002) { a.gain.setValueAtTime(0, st); a.gain.linearRampToValueAtTime(e.v, st + .006); } else a.gain.setValueAtTime(e.v, st);
    s.connect(a).connect(dest); s.start(st, off * rate);
    const rel = TUNED[e.s] ? TUNED[e.s].rel : .02, held = !!TUNED[e.s];
    const v = { s, a, held: held || !!e.buf, end(x, r = rel) { x = Math.max(x, c.currentTime); a.gain.cancelScheduledValues(x); a.gain.setTargetAtTime(0, x, r); try { s.stop(x + r * 7 + .05); } catch {} } };
    let stop = held && e.d != null ? Math.max(when + e.d * R.beat(), st + .02) : null;
    if (until != null && v.held) stop = stop == null ? until : Math.min(stop, until);
    if (stop != null) v.end(stop, until != null && stop === until ? .008 : rel);
    /* a new bass note, chord or hat cuts the one before it */
    const grp = e.i === 'drums' ? (e.s !== 'hands' && (e.p === 4 || e.p === 5) ? 'hat' : '') : e.buf || e.i === 'lead' && /box|harp/.test(e.s) ? '' : e.i;
    if (grp) { const L = dest.last || (dest.last = {}); if (L[grp]) L[grp].end(st, Math.min(.03, rel)); L[grp] = v; }
    if (vo) { vo.add(v); s.onended = () => vo.delete(v); }
    return v;
  };
  return R;
}
