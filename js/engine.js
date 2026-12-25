'use strict';
/* The loop station: clock, tracks, recording, undo, the FX pad and the microphone.
   Time is counted in beats. A small scheduler looks a little way ahead and books every sound on the audio clock. */

const DEFAULTS = { bpm: 92, click: 'auto', swing: 0, snap: 1, after: 'play', land: 'bar', key: 9, mode: 'min', mic: 0, tap: 0, trip: 0, tips: true };
const S = { ...DEFAULTS };
const T = [0, 1, 2, 3, 4].map(i => ({
  i, state: 'empty', layers: [], len: 0, anchor: 0, bars: 0, level: .8, filter: 0, gate: false, echo: false, space: false,
  mode: 'loop', order: 0, starter: false, start: 0, pend: '', log: [], roll: null, vo: new Set(),
}));
/* states: empty, armed (waiting for the first hit), count (count-in), wait (for the top of the loop), rec, dub, play, stop */
const has = t => t.layers.length > 0;
const sounding = t => t.state === 'play' || t.state === 'dub';
const snd = { ...FIRST };              // the sound chosen for each instrument
let inst = 'drums', inFx = 'dry';      // what the pads play now
let order = 1, dirty = 2;

/* ---------- a tiny event bus: the coach and the screen listen to the engine ---------- */
const ears = [];
const emit = (k, d = {}) => { dirty = Math.max(dirty, 1); for (const f of ears) f(k, d); };

/* ---------- audio start-up ---------- */
let ctx = null, rig = null;
const now = () => ctx ? ctx.currentTime : 0;
const lat = () => clamp((ctx && (ctx.outputLatency || ctx.baseLatency)) || .01, 0, .4);
function audio() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  rig = makeRig(ctx); T.forEach(knobs); ctx.resume();
}
/* push a track's level and effects to its strip, with whatever the FX pad adds on top */
const fxp = { x: 0, y: 0, to: -1, latch: false };
const padHits = t => fxp.to < 0 || fxp.to === t.i;
function setStrip(c, s, t, f, echo) {
  const n = c.currentTime, set = (p, v) => p.setTargetAtTime(v, n, .02);
  set(s.lp.frequency, f < 0 ? 20000 * (130 / 20000) ** -f : 20000); set(s.lp.Q, f < 0 ? 1 - f * 5 : .7);
  set(s.hp.frequency, f > 0 ? 20 * (4200 / 20) ** f : 20); set(s.hp.Q, f > 0 ? 1 + f * 4 : .7);
  set(s.out.gain, vol(t.level)); set(s.es.gain, echo); set(s.ss.gain, t.space ? .5 : 0);
}
function knobs(t) {
  if (!rig) return; const s = rig.strip[t.i], p = padHits(t);
  setStrip(ctx, s, t, clamp(t.filter + (p ? fxp.x : 0), -1, 1), Math.max(t.echo ? .45 : 0, p && fxp.y > 0 ? fxp.y : 0));
  if (!t.gate) { s.chop.gain.cancelScheduledValues(now()); s.chop.gain.setTargetAtTime(1, now(), .01); }
}

/* ---------- clock ---------- */
let LOOK = .12;                        // how far ahead sounds are booked, in seconds
let run = false, t0 = 0, cur = 0, acts = [], clockId = 0, endBeat = 0;
let free = null, last = null, recent = [], auto = null, lastMove = 0;
const spb = () => 60 / S.bpm;
const beatAt = t => (t - t0) / spb(), timeAt = b => t0 + b * spb();
const nb = () => beatAt(now());                             // the beat the audio clock is on
const vis = () => beatAt(fine() - lat());                   // the beat coming out of the speaker
/* The audio clock moves in steps as long as the sound card's buffer. Pairing it with the page's own clock gives a
   smooth reading, and event time stamps allow for a touch that waited while the page was busy. */
let drift = null, lag = 0;
function syncClock() { if (!ctx || ctx.state !== 'running') { drift = null; return; } const d = ctx.currentTime - performance.now() / 1000; drift = drift == null || d < drift - .25 || d > drift ? d : drift - 2e-6; }
const fine = () => drift == null ? now() : clamp(performance.now() / 1000 + drift, now(), now() + .06);
const tapT = () => fine() - lag;                                     // the moment a finger landed
const tapB = () => beatAt(tapT() - lat() - S.tap / 1000);            // the beat it was aiming at
const withLag = (e, f) => { lag = e && e.timeStamp ? clamp((performance.now() - e.timeStamp) / 1000, 0, .12) : 0; try { return f(); } finally { lag = 0; } };
/* swing: the second 16th of each pair lands late, up to a triplet feel */
const swung = b => { if (!S.swing) return b; const q = Math.floor(b * 2 + E) / 2, x = b - q, h = .25 + S.swing / 12; return q + (x < .25 ? x * h / .25 : h + (x - .25) * (.5 - h) / .25); };
const straight = b => { if (!S.swing) return b; const q = Math.floor(b * 2 + E) / 2, x = b - q, h = .25 + S.swing / 12; return q + (x < h ? x * .25 / h : .25 + (x - h) * .25 / (.5 - h)); };
const evAt = b => timeAt(swung(b));
const at = (b, k, t, fn) => { acts.push({ at: b, k, t, fn }); acts.sort((x, y) => x.at - y.at); };
const drop = (t, k) => { acts = acts.filter(a => !(a.t === t && (!k || a.k === k))); };

function startClock(b, when) {
  audio(); t0 = (when ?? now() + .07) - b * spb(); cur = b; acts = []; run = true; clockId++; last = null; recent = []; free = null; lastMove = 0;
  for (const t of T) { t.log = []; t.pend = ''; t.roll = null; if (has(t)) t.anchor = 0; }
  stayAwake(true); dirty = 2;
}
function tick() {
  syncClock();
  if (run && ctx && ctx.state === 'running') {
    const h = beatAt(now() + LOOK);
    if (h > cur) {
      while (acts.length && acts[0].at < h - E) { const a = acts.shift(); if (a.at > cur) { sched(cur, a.at); cur = a.at; } a.fn(a.at); if (!run) break; }
      if (run && h > cur) { sched(cur, h); cur = h; }
    }
  }
  if (typeof poll === 'function') poll();
}
const clicking = () => S.click === 'on' || (S.click === 'auto' && !T.some(sounding));
function sched(a, b) {
  for (let n = Math.ceil(a - E); n < b - E; n++) if ((n < 0 || clicking()) && timeAt(n) > now() - .03) rig.fire({ i: 'click', s: 'click', p: mod(n, 4) ? 1 : 0, v: 1 }, timeAt(n), rig.master);
  for (const t of T) {
    playT(t, a, b);
    if (t.gate && sounding(t)) for (let n = Math.ceil(a * 4 - E); n < b * 4 - E; n++) rig.strip[t.i].chop.gain.setTargetAtTime(mod(n, 2) ? 0 : 1, Math.max(now(), evAt(n / 4)), .004);
  }
  if (auto && auto.from != null) { // the performer behind "Show me"
    const A = auto;
    for (const n of A.notes) {
      const eb = A.from + n[0]; if (eb < a - E || eb >= b - E) continue;
      const e = { i: A.i, s: A.s || snd[A.i], p: n[1], d: n[2] ?? .25, v: n[3] ?? .9, fx: A.fx || 'dry' };
      rig.fire(e, evAt(eb), rig.chain(rig.chains, rig.live, e.fx)); record(e, eb, true);
      setTimeout(() => flash(A.i, n[1], Math.max(110, Math.min(e.d, 2) * spb() * 800)), Math.max(0, (evAt(eb) - now() + lat()) * 1000));
    }
    if (b >= A.to) auto = null;
  }
}
/* play a track between two beats, or the repeated slice while the FX pad holds one.
   A roll starts at beat r.at and keeps replaying the r.len beats that follow r.src, the beat it was caught on. */
function playT(t, a, b) {
  if (!sounding(t) || !t.len) return;
  const r = t.roll;
  if (!r || b <= r.at + E) return run1(t, a, b);
  if (a < r.at - E) { run1(t, a, r.at, 0, timeAt(r.at)); a = r.at; }
  for (let n = Math.floor((a - r.at) / r.len + E), s; (s = r.at + n * r.len) < b - E; n++) {
    const x = Math.max(a, s), y = Math.min(b, s + r.len), sh = s - r.src, end = timeAt(s + r.len);
    if (y <= x + E) continue;
    if (x <= s + E && n > 0) join(t, r.src, sh, end);
    run1(t, x - sh, y - sh, sh, end);
  }
}
function run1(t, a, b, sh = 0, until = null) {
  const st = rig.strip[t.i];
  for (const L of t.layers) for (const e of L.ev) {
    if (e.d == null) continue;
    for (let eb = t.anchor + e.t + Math.ceil((a - t.anchor - e.t) / t.len - E) * t.len; eb < b - E; eb += t.len)
      if (eb >= (e.from ?? -1e9)) rig.fire(e, evAt(eb + sh), rig.chain(st.chains, st.in, e.fx), { vo: t.vo, until });
  }
}
/* sounds that are already under way at beat b: long notes and clips join partway through */
function join(t, b, sh = 0, until = null) {
  const st = rig.strip[t.i];
  for (const L of t.layers) for (const e of L.ev) {
    if (e.d == null || e.i === 'drums') continue;
    const eb = t.anchor + e.t + (Math.ceil((b - t.anchor - e.t) / t.len - E) - 1) * t.len;
    if (eb + e.d > b + .05 && eb >= (e.from ?? -1e9)) rig.fire(e, evAt(eb + sh), rig.chain(st.chains, st.in, e.fx), { min: timeAt(b + sh), vo: t.vo, until });
  }
}
const hush = (t, when) => { for (const v of t.vo) v.end(when, .012); t.vo.clear(); };
const cutHeld = (t, when) => { for (const v of t.vo) if (v.held) { v.end(when, .008); t.vo.delete(v); } };
const mainT = () => T.filter(t => has(t) && t.len).sort((a, b) => a.order - b.order)[0];
const topAfter = b => { const m = mainT(); return m ? m.anchor + Math.ceil((b - m.anchor) / m.len - E) * m.len : Math.ceil(b / 4 - E) * 4; };

/* the performance log behind the timeline */
const topInst = t => { const n = {}; for (const L of t.layers) for (const e of L.ev) n[e.i] = (n[e.i] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || inst; };
function setLog(t, k, b) { const l = t.log[t.log.length - 1]; if (l && l.b == null) { l.b = b; if (l.b - l.a < .05) t.log.pop(); } if (k) t.log.push({ k, a: b, b: null, c: has(t) ? topInst(t) : inst }); if (k !== 'dub') lastMove = b; }

/* ---------- starting and stopping tracks ---------- */
const swapMate = t => t.mode === 'swap' ? T.find(x => x !== t && x.mode === 'swap' && sounding(x)) : null;
/* Where a start or stop lands. A press just after the bar line still counts as that bar line. */
function landing(t) {
  const b = tapB(), o = t && swapMate(t);
  if (o) return o.anchor + Math.ceil((b - .3 - o.anchor) / o.len) * o.len; // swaps wait for the end of the loop they replace
  if (S.land === 'now') return nb();
  if (S.land === 'loop' && mainT()) return topAfter(b - .3);
  const m = mainT(), g = m ? mod(m.anchor, 4) : 0, f = Math.floor((b - g) / 4) * 4 + g;
  return b - f < .3 ? f : f + 4;
}
function gate(t, open, b) {
  if (!rig) return; const g = rig.strip[t.i].on.gain, w = Math.max(now(), timeAt(b)); g.cancelScheduledValues(now());
  if (open) g.setValueAtTime(1, w); else g.setTargetAtTime(0, w, .012);
}
function goPlay(t, b) {
  drop(t, 'play'); drop(t, 'stop');
  if (t.mode === 'swap') for (const o of T) if (o !== t && o.mode === 'swap' && sounding(o)) goStop(o, b);
  if (sounding(t)) hush(t, timeAt(b));
  if (t.mode !== 'loop') t.anchor = b;   // swaps and play-once tracks always start from their top
  t.state = 'play'; t.pend = ''; gate(t, true, b); join(t, b); if (b < cur - E) run1(t, b, cur);
  if (t.mode === 'once') at(b + t.len, 'stop', t, x => goStop(t, x));
  setLog(t, 'play', b); emit('play', { t, b });
}
function goStop(t, b) {
  if (t.state === 'dub') endDub(t);
  drop(t, 'stop'); t.state = 'stop'; t.pend = ''; t.roll = null; const w = Math.max(now(), timeAt(b)); gate(t, false, b); hush(t, w); setLog(t, null, b); emit('stop', { t, b });
}
function launch(t) {
  if (!run) { startClock(0); return goPlay(t, 0); }
  const b = landing(t), o = swapMate(t); drop(t, 'stop');
  if (b <= cur) return goPlay(t, b);
  t.pend = 'play'; if (o) { drop(o, 'stop'); o.pend = 'stop'; } at(b, 'play', t, x => goPlay(t, x)); dirty = 1;
}

/* the big round button: what it does depends on what the track is doing */
function press(t) {
  audio();
  const other = T.find(x => x !== t && (x.state === 'rec' || x.state === 'dub'));
  const micNeeded = inst === 'mic' && !mic.on && !auto;
  switch (t.state) {
    case 'empty':
      if (micNeeded) return say('Turn the mic on first, in the Mic tab');
      if (other) other.state === 'rec' ? closeSoon(other) : endDub(other);
      return arm(t);
    case 'armed': free = null; t.state = 'empty'; say('Recording cancelled'); break;
    case 'count': case 'wait': drop(t); t.pend = ''; { const c = t.state === 'count'; t.state = 'empty'; if (c && !T.some(sounding)) halt(); } say('Recording cancelled'); break;
    case 'rec': return closeSoon(t);
    case 'dub': return endDub(t);
    case 'play':
      if (t.pend === 'stop') { drop(t, 'stop'); t.pend = ''; const o = T.find(x => x.pend === 'play' && x.mode === 'swap' && t.mode === 'swap'); if (o) { drop(o, 'play'); o.pend = ''; } break; }
      if (t.mode === 'once') return launch(t);
      if (micNeeded) return say('Turn the mic on first, in the Mic tab');
      if (other) other.state === 'rec' ? closeSoon(other) : endDub(other);
      return startDub(t);
    case 'stop':
      if (t.pend === 'play') { drop(t, 'play'); t.pend = ''; const o = swapMate(t); if (o && o.pend === 'stop') o.pend = ''; break; }
      return launch(t);
  }
  dirty = 1;
}
function stopT(t) {
  audio();
  if (/wait|count|armed/.test(t.state)) return press(t);
  if (t.state === 'rec') {
    if (free) { closeFree(t); if (has(t)) goStop(t, nb()); return; }
    const B = barEnd(t), end = x => { close1(t, x); if (has(t)) goStop(t, x); };
    drop(t, 'close'); t.pend = 'close'; dirty = 1; if (B <= cur) end(B); else at(B, 'close', t, end); return;
  }
  if (t.pend === 'play') return press(t);
  if (sounding(t)) {
    if (t.state === 'dub') endDub(t); drop(t, 'stop');
    const m = t.mode === 'swap' ? null : t, b = landing(m);
    if (b <= cur) goStop(t, b); else { t.pend = 'stop'; at(b, 'stop', t, x => goStop(t, x)); }
    dirty = 1;
  }
}

/* ---------- recording ---------- */
function arm(t) {
  t.pend = '';
  if (!run) {
    if (S.click !== 'off') { startClock(-4); t.state = 'count'; at(0, 'rec', t, b => beginRec(t, b)); }
    else if (!T.some(has) && inst !== 'mic' && !auto) { t.state = 'armed'; free = { t, armed: true }; } // the first hit starts the loop
    else { const f = !T.some(has), w = tapT(); startClock(0, w); if (f) free = { t, at: w }; beginRec(t, 0); }
    dirty = 1; return emit('arm', { t });
  }
  const b = tapB(); let s = S.land === 'now' ? nb() : topAfter(b);
  if (S.land !== 'now' && !auto) { const m = mainT(), p = s - (m ? m.len : 4); if (b - p < .5 && p >= 0) s = p; } // just missed the top: keep what was played
  if (auto && s <= cur) s = topAfter(cur + .1);
  if (s <= cur) beginRec(t, s); else { t.state = 'wait'; t.at = s; at(s, 'rec', t, x => beginRec(t, x)); }
  dirty = 1; emit('arm', { t });
}
function beginRec(t, b) {
  t.state = 'rec'; t.start = b; t.pend = ''; t.layer = { ev: [] }; setLog(t, 'rec', b);
  if (auto && auto.tr === t.i && auto.from == null) { auto.from = b; auto.to = b + auto.len; }
  for (const r of recent) if (r.b >= b - .25) { r.e.t = Math.max(0, snap(Math.max(0, r.b - b))); r.e.from = 0; t.layer.ev.push(r.e); }
  recent = []; if (inst === 'mic' && mic.on) mic.pass = { t, a: b, layer: t.layer, free: !!free };
  if (!free) at(b + (t.bars || 16) * 4, 'close', t, x => close1(t, x));
  liveLevel(t); emit('recstart', { t });
}
const snap = p => p + (Math.round(p * 4) / 4 - p) * S.snap;
/* file one hit into whichever loop it belongs to */
function record(e, b, exact) {
  if (!free && !exact) b = straight(b);
  const t = T.find(x => x.state === 'rec' || x.state === 'dub');
  if (last && last.id === clockId && b < last.end - .02 && b >= last.start - .2 && (!t || t === last.t || b < t.start - .2)) { // belongs to a loop that has only just closed
    const q = mod(snap(b - last.start), last.len); e.t = q; e.from = last.end + (q < .02 ? .2 : 0); last.layer.ev.push(e); return true;
  }
  if (!t) return false;
  if (t.state === 'rec') { const p = b - t.start; if (p < -.25) return false; e.t = Math.max(0, free ? p : snap(Math.max(0, p))); e.from = 0; }
  else { if (b < t.dubAt - .15) return false; e.t = mod(snap(b - t.anchor), t.len); e.from = b + .35; }
  t.layer.ev.push(e); dirty = 1; return true;
}
/* the bar line a closing press means: the one just gone if it was only a little late, otherwise the next */
const barEnd = t => { const r = tapB() - t.start, n = Math.floor(r / 4); return t.start + (n >= 1 && r - n * 4 < .75 ? n : n + 1) * 4; };
function closeSoon(t) {
  if (free) return closeFree(t);
  if (t.bars) { t.pend = 'close'; dirty = 1; return say(`Closes by itself after ${t.bars} bar${t.bars > 1 ? 's' : ''}`); }
  const B = barEnd(t); drop(t, 'close'); t.pend = 'close'; if (B <= cur) close1(t, B); else at(B, 'close', t, x => close1(t, x)); dirty = 1;
}
function closeFree(t) { // no click and nothing else recorded: this loop sets the tempo
  const dur = tapT() - free.at, old = S.bpm; if (dur < .6) return;
  const fit = n => Math.abs(Math.log2(240 * n / dur / 100)), n = t.bars || [1, 2, 4, 8].sort((a, b) => fit(a) - fit(b))[0];
  const bpm = clamp(240 * n / dur, 30, 300), k = bpm / old; S.bpm = bpm; cur *= k;
  for (const e of t.layer.ev) { e.t = snap(straight(e.t * k)); if (e.d != null && e.i !== 'drums') e.d *= k; }
  for (const x of T) for (const l of x.log) { l.a *= k; if (l.b != null) l.b *= k; }
  setDelays(); free = null; close1(t, n * 4); say(`That loop set the tempo: ${Math.round(bpm)} BPM, ${n} bar${n > 1 ? 's' : ''}`, 5);
}
function close1(t, B) {
  const before = shot(t), L = t.layer, len = B - t.start; t.pend = ''; drop(t, 'close');
  const mp = mic.pass && mic.pass.t === t ? mic.pass : null;
  if (!L.ev.length && !mp) { t.state = 'empty'; setLog(t, null, B); t.layer = null; say(`Nothing was played, so track ${t.i + 1} is still empty`, 4); return emit('recnone', { t }); }
  t.len = len; t.anchor = t.start; t.layers = [L]; t.order = order++; t.starter = false;
  for (const e of L.ev) { if (e.t >= len - E) e.t = mod(e.t, len); if (e.d == null) { e.d = Math.max(.2, B - t.start - e.t); e.shut = true; } if (e.d > len) e.d = len; e.from = 0; }
  t.state = 'play'; gate(t, true, B); last = { t, layer: L, start: t.start, end: B, len, id: clockId };
  if (mp) { mic.pass = null; micTake(t, L, mp.a, B, mp.free); }
  if (B < cur - E) { join(t, B); run1(t, B, cur); }
  setLog(t, 'play', B); keep(t, before);
  if (t.mode === 'once') at(B + len, 'stop', t, x => goStop(t, x));
  else if (S.after === 'dub' && !auto) startDub(t, B);
  if (!mp) say(loopNews(t, L), 4);
  emit('recclose', { t, layer: L, fx: L.ev[0] ? L.ev[0].fx : inFx });
}
/* how close the taps were before any timing help */
function feel(L) { const o = L.ev.map(e => e.off).filter(x => x != null); if (o.length < 3) return null; const m = o.reduce((a, b) => a + b, 0) / o.length; return { n: o.length, mean: m, spread: Math.sqrt(o.reduce((a, b) => a + (b - m) ** 2, 0) / o.length) }; }
function loopNews(t, L) {
  const f = feel(L), n = t.len / 4, base = `Track ${t.i + 1}: ${n} bar${n > 1 ? 's' : ''}`;
  if (!f) return base; const m = Math.round(Math.abs(f.mean));
  return m < 12 ? `${base}. Hits were right on the beat` : `${base}. Hits averaged ${m} ms ${f.mean < 0 ? 'early' : 'late'}`;
}
function startDub(t, b = nb()) {
  t.before = shot(t); t.state = 'dub'; t.dubAt = Math.min(b, tapB()); t.layer = { ev: [] }; t.layers = [...t.layers, t.layer]; liveLevel(t); setLog(t, 'dub', b);
  if (inst === 'mic' && mic.on) { mic.pass = { t, a: b, layer: t.layer }; splitMic(t); }
  emit('dubstart', { t });
}
function endDub(t) {
  const b = nb(), p = mic.pass; drop(t, 'mic');
  if (p && p.t === t) { mic.pass = null; micTake(t, p.layer, p.a, b); }
  t.state = 'play'; setLog(t, 'play', b);
  for (const e of t.layer.ev) if (e.d == null) { e.d = Math.max(.2, b - (e.at ?? b)); e.shut = true; }
  if (!t.layer.ev.length && !p) t.layers = t.layers.filter(l => l !== t.layer); else { t.starter = false; keep(t, t.before); }
  emit('dubend', { t, n: t.layer.ev.length || (p ? 1 : 0) });
}
const liveLevel = t => rig && rig.live.gain.setTargetAtTime(Math.max(.25, vol(t.level)), now(), .02);

/* ---------- playing the pads ---------- */
let tapsOff = [];
function hit(i, p, v = .92) {
  audio(); if (free && free.armed) { const t = free.t, w = tapT(); startClock(0, w); free = { t, at: w }; beginRec(t, 0); }
  const b = free ? beatAt(tapT()) : tapB();
  if (i === 'drums' && p >= 4 && p <= 6 && run) v *= [1, .74, .87, .74][mod(Math.round(b * 4), 4)]; // hats lean on the beat, as a drummer's would
  const e = { i, s: snd[i], p, v, fx: inFx, d: i === 'drums' ? .25 : null };
  const vo = rig.fire(e, now(), rig.chain(rig.chains, rig.live, inFx));
  if (run) {
    e.at = b; const off = (straight(b) - Math.round(straight(b) * 4) / 4) * spb() * 1000; if (!free) { e.off = off; tapsOff.push(off); if (tapsOff.length > 32) tapsOff.shift(); showTiming(off); }
    if (!record(e, b)) { recent.push({ e, b: straight(b) }); if (recent.length > 24) recent.shift(); }
  }
  emit('hit', { i, p });
  return () => {
    if (i === 'drums') return; if (vo) vo.end(now());
    if (!e.shut) { const d = Math.max(.2, run ? (free ? beatAt(tapT()) : tapB()) - b : .5), t = T.find(x => x.layers.some(l => l.ev.includes(e)) || (x.layer && x.layer.ev.includes(e))); e.d = t && t.len ? Math.min(d, t.len) : d; dirty = 1; save(); }
  };
}

/* ---------- FX pad: left and right filter, up echo, down beat repeat ---------- */
const DEAD = .16;
const rollLen = y => y > -DEAD - .06 ? 0 : y > -.45 ? 1 : y > -.65 ? .5 : y > -.84 ? .25 : .125;
function setPad(x, y) {
  const cut = v => Math.abs(v) < DEAD ? 0 : Math.sign(v) * (Math.abs(v) - DEAD) / (1 - DEAD);
  fxp.x = clamp(cut(x), -1, 1); fxp.y = clamp(cut(y), -1, 1); T.forEach(knobs); roll(rollLen(y)); emit('fxpad', { x: fxp.x, y: fxp.y });
}
function roll(len) {
  if (!run) return;
  for (const t of T) {
    const want = padHits(t) && sounding(t) ? len : 0;
    if (!want && t.roll) { t.roll = null; if (sounding(t)) { cutHeld(t, timeAt(cur)); join(t, cur); } }
    else if (want && !t.roll) { const b = Math.ceil(cur * 4 - E) / 4; t.roll = { at: b, src: Math.floor(b + E), len: want }; cutHeld(t, timeAt(b)); join(t, t.roll.src, b - t.roll.src, timeAt(b + want)); }
    else if (want) t.roll.len = want;
  }
}

/* ---------- clear, stop, undo ---------- */
function clearT(t, quiet) {
  if (t.state === 'empty') return; const before = has(t) ? shot(t) : null;
  if (free && free.t === t) free = null; if (rig) { hush(t, now()); gate(t, false, nb()); } drop(t); if (mic.pass && mic.pass.t === t) mic.pass = null;
  Object.assign(t, { state: 'empty', layers: [], len: 0, pend: '', starter: false, roll: null, layer: null }); if (run) setLog(t, null, nb());
  if (!quiet) { if (before) keep(t, before); say(`Track ${t.i + 1} cleared. Undo brings it back`, 4); } emit('clear', { t }); save();
}
function halt() { run = false; acts = []; auto = null; free = null; mic.pass = null; for (const t of T) t.roll = null; stayAwake(false); }
function stopAll(quiet) {
  for (const t of T) if (t.state === 'armed') { t.state = 'empty'; free = null; }
  if (!run) return; const b = Math.max(0, vis());
  for (const t of T) {
    if (/wait|count|rec/.test(t.state)) { t.state = 'empty'; t.layer = null; } if (t.state === 'dub') endDub(t); if (t.state === 'play') t.state = 'stop';
    t.pend = ''; setLog(t, null, b); if (rig) { gate(t, false, nb()); hush(t, now()); }
  }
  halt(); endBeat = b; dirty = 2; if (!quiet) emit('allstop', { b });
}
function startAll() {
  audio(); startClock(0); let swap = false;
  const p = T.filter(has).sort((a, b) => a.order - b.order).filter(t => t.mode === 'once' ? false : t.mode === 'swap' ? !swap && (swap = true) : true);
  for (const t of p) goPlay(t, 0); if (!p.length && S.click === 'off') S.click = 'auto'; emit('allstart', { n: p.length }); dirty = 2;
}
const undoH = [], redoH = [];
const shot = t => ({ layers: t.layers.slice(), len: t.len, anchor: t.anchor, order: t.order, starter: t.starter, id: clockId });
const keep = (t, before) => { undoH.push({ t, before, after: shot(t) }); redoH.length = 0; if (undoH.length > 60) undoH.shift(); save(); };
function put(t, s) {
  const was = t.state; if (rig) hush(t, now()); t.starter = s.starter; t.order = s.order; t.layers = s.layers.slice(); t.roll = null;
  if (!s.layers.length) { drop(t); t.state = 'empty'; t.len = 0; t.pend = ''; if (run) setLog(t, null, nb()); return; }
  if (was === 'empty' || t.len !== s.len) t.anchor = s.id === clockId ? s.anchor : 0; t.len = s.len;
  if (was === 'empty') { t.state = 'stop'; if (run) goPlay(t, nb()); } else if (run && t.state === 'play') join(t, nb() + .05);
}
function undo() {
  const r = T.find(t => /rec|count|wait|armed/.test(t.state));
  if (r) { if (r.state === 'rec') { drop(r); r.state = 'empty'; setLog(r, null, nb()); free = null; mic.pass = null; if (!T.some(sounding)) stopAll(true); say('Recording cancelled'); } else press(r); dirty = 1; return; }
  const d = T.find(t => t.state === 'dub'); if (d) endDub(d);
  const h = undoH.pop(); if (!h) return; redoH.push(h); put(h.t, h.before); say(`Undid the last change on track ${h.t.i + 1}`); emit('undo', h); save();
}
function redo() { const h = redoH.pop(); if (!h) return; undoH.push(h); put(h.t, h.after); say(`Put it back on track ${h.t.i + 1}`); emit('redo', h); save(); }

/* ---------- tempo, key and track settings ---------- */
const setDelays = () => { if (rig) for (const d of rig.delays) d.delayTime.setTargetAtTime(Math.min(1.9, spb() * .75), now(), .05); };
function setBpm(v) {
  v = clamp(v, 30, 300); if (run && ctx) { const n = now(), b = beatAt(n), c = timeAt(cur); S.bpm = v; t0 = n - b * spb(); cur = Math.max(b, beatAt(c)); } else S.bpm = v;
  setDelays(); ui(); save();
}
async function useKey(k, m) { if (S.key === k && S.mode === m) return; S.key = k; S.mode = m; panel(); await retune(); dirty = 2; save(); }
/* Swap pairs up with the other track that plays the same kind of part. */
function setMode(t, m) {
  t.mode = m;
  if (m === 'swap' && !T.some(x => x !== t && x.mode === 'swap')) {
    const mine = topInst(t), o = T.filter(x => x !== t && has(x)).sort((a, b) => (topInst(b) === mine) - (topInst(a) === mine) || b.order - a.order)[0];
    if (o) { o.mode = 'swap'; say(`Tracks ${Math.min(o.i, t.i) + 1} and ${Math.max(o.i, t.i) + 1} now swap`, 4); }
  }
  if (m !== 'swap') { const s = T.filter(x => x.mode === 'swap'); if (s.length === 1) s[0].mode = 'loop'; }
  drop(t, 'stop'); if (m === 'once' && run && sounding(t)) { const b = t.anchor + Math.ceil((cur - t.anchor) / t.len + E) * t.len; at(b, 'stop', t, x => goStop(t, x)); }
  emit('mode', { t }); save();
}
let wake = null;
async function stayAwake(on) { if (inApp()) return; try { if (on && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.onrelease = () => { wake = null; }; } if (!on && wake) { wake.release(); wake = null; } } catch { wake = null; } }

/* ---------- microphone ---------- */
const mic = { on: false, chunks: [], end: 0, pass: null, hear: false, err: '' };
const inApp = () => !!window.claude;
async function micOn() {
  audio(); let st;
  try {
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch {}
    st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (err) {
    mic.err = err && err.name === 'NotFoundError' ? 'No microphone was found on this device.'
      : inApp() ? 'The mic isn’t available here. If you just allowed it, press the button again. The Claude phone app can’t use the mic, so open this page in your browser to record your voice.'
        : 'The mic is blocked. Allow the microphone for this site in your browser’s site settings, then press the button again.';
    panel(); return false;
  }
  mic.err = ''; mic.st = st; mic.src = ctx.createMediaStreamSource(st); mic.an = ctx.createAnalyser(); mic.an.fftSize = 1024; mic.src.connect(mic.an); mic.mon = ctx.createGain(); mic.src.connect(mic.mon); mic.chunks = [];
  const sr = ctx.sampleRate, add = (f, d) => { mic.chunks.push({ f, d }); mic.end = (f + d.length) / sr; while (mic.chunks.length && mic.chunks[0].f < f - sr * 75) mic.chunks.shift(); };
  try {
    const u = URL.createObjectURL(new Blob([`registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0}process(i){const c=i[0][0];if(!c)return true;if(!this.n)this.f=currentFrame;this.b.set(c,this.n);this.n+=c.length;if(this.n>=1024){this.port.postMessage([this.f,this.b.slice(0)]);this.n=0}return true}})`], { type: 'text/javascript' }));
    if (!mic.ready) { await ctx.audioWorklet.addModule(u); mic.ready = true; } mic.node = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1 }); mic.node.port.onmessage = m => add(m.data[0], m.data[1]);
  } catch { let f = null; mic.node = ctx.createScriptProcessor(2048, 1, 1); mic.node.onaudioprocess = ev => { if (f == null) f = Math.round((now() - 2048 / sr) * sr); add(f, new Float32Array(ev.inputBuffer.getChannelData(0))); f += 2048; }; }
  mic.src.connect(mic.node); const z = ctx.createGain(); z.gain.value = 0; mic.node.connect(z).connect(ctx.destination);
  mic.on = true; hearMic(); panel(); emit('micon'); return true;
}
function micOff() { if (mic.st) mic.st.getTracks().forEach(t => t.stop()); try { mic.src.disconnect(); mic.node.disconnect(); } catch {} mic.on = false; mic.pass = null; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} panel(); }
function hearMic() { if (!mic.on) return; mic.mon.disconnect(); if (mic.hear) mic.mon.connect(rig.chain(rig.chains, rig.live, inFx)); }
/* seconds from booking a sound to hearing it back through the mic: measured, or the browser's best guess */
const trip = () => (S.trip > 0 ? S.trip : lat() + .012) + S.mic / 1000;
function grab(a, b, fade = true) {
  const sr = ctx.sampleRate, f0 = Math.round(a * sr), n = Math.max(0, Math.round((b - a) * sr)), o = new Float32Array(n);
  for (const c of mic.chunks) { const s = c.f - f0; if (s >= n || s + c.d.length <= 0) continue; const from = Math.max(0, -s); o.set(c.d.subarray(from, Math.min(c.d.length, n - s)), Math.max(0, s)); }
  if (fade) { const k = Math.min(220, n >> 1); for (let i = 0; i < k; i++) { o[i] *= i / k; o[n - 1 - i] *= i / k; } } return o;
}
const asBuf = f => { const b = new AudioBuffer({ length: Math.max(1, f.length), numberOfChannels: 1, sampleRate: ctx.sampleRate }); if (f.length) b.copyToChannel(f, 0); return b; };
const peaks = f => { const n = 120, w = Math.floor(f.length / n) || 1, o = []; let m = .02; for (let i = 0; i < n; i++) { let p = 0; for (let j = i * w; j < (i + 1) * w && j < f.length; j += 4) p = Math.max(p, Math.abs(f[j])); o.push(p); m = Math.max(m, p); } return o.map(x => +(x / m).toFixed(2)); };
function splitMic(t) { const b = t.anchor + (Math.floor((Math.max(nb(), cur) - t.anchor) / t.len + E) + 1) * t.len; at(b, 'mic', t, x => { const p = mic.pass; if (p && p.t === t) { micTake(t, p.layer, p.a, x); p.a = x; splitMic(t); } }); }
/* Cut beats a..b out of the capture. The last few milliseconds arrive after the loop has already come round,
   so the first pass plays what has arrived and then hands over to the finished clip. */
function micTake(t, L, a, b, wasFree) {
  const late = wasFree ? Math.max(.005, trip() - lat()) : trip(), ta = timeAt(a) + late, tb = timeAt(b) + late, first = a + t.len, tf = timeAt(first), id = clockId; if (tb - ta < .1) return;
  const st = rig.strip[t.i], base = { i: 'mic', s: 'mic', p: 0, v: 1, fx: inFx, t: mod(a - t.anchor, t.len), d: b - a, bpm: S.bpm }, soon = tf < tb + .15; let have = 0, g = 0;
  const lift = f => { if (!g) { let m = 0; for (const v of f) m = Math.max(m, Math.abs(v)); g = m > .02 ? clamp(.5 / m, .5, 6) : 1; } for (let i = 0; i < f.length; i++) f[i] *= g; return f; }; // bring quiet takes up to the level of the pads
  if (soon) { have = clamp(mic.end - ta, 0, tb - ta); if (have > .05) rig.fire({ ...base, buf: asBuf(lift(grab(ta, ta + have))) }, tf, rig.chain(st.chains, st.in, base.fx), { vo: t.vo }); }
  const e = { ...base, d: null, from: soon ? first + .05 : 0 }; L.ev.push(e);
  setTimeout(() => {
    const f = lift(grab(ta, tb));
    e.buf = asBuf(f); e.pk = peaks(f); e.d = base.d;
    if (soon && id === clockId && sounding(t)) rig.fire(e, tf, rig.chain(st.chains, st.in, e.fx), { min: tf + Math.max(0, have - .006), vo: t.vo });
    dirty = 1; save();
  }, Math.max(0, (tb - now() + .08) * 1000));
}
/* Play six clicks and listen for them: the gap is the delay every mic loop has to be moved back by. */
async function measureTrip() {
  if (!mic.on && !(await micOn())) return { err: mic.err };
  const start = now() + .5, gap = .42, n = 6, wait = s => new Promise(r => setTimeout(r, s * 1000));
  const ping = asBufAt(each(blank(.03), t => Math.sin(TAU * 2400 * t) * Math.exp(-t / .004) * Math.min(1, t / .0003)));
  for (let i = 0; i < n; i++) { const s = ctx.createBufferSource(); s.buffer = ping; s.connect(ctx.destination); s.start(start + i * gap); }
  await wait(.5 + n * gap + .35);
  const x = grab(start - .15, start + n * gap + .2, false), sr = ctx.sampleRate, y = sr === SR ? filt(x, 'bp', 2400, 1.2) : filt(x, 'bp', 2400 * SR / sr, 1.2);
  const lvl = (a, b) => { let m = 0; for (let i = Math.max(0, a | 0); i < Math.min(y.length, b | 0); i++) m = Math.max(m, Math.abs(y[i])); return m; }, found = [];
  const floor = lvl(0, .14 * sr);
  for (let i = 0; i < n; i++) { const o = (.15 + i * gap) * sr, m = lvl(o, o + (gap - .04) * sr); if (m < floor * 4 || m < .002) continue; for (let j = o | 0; j < o + (gap - .04) * sr; j++) if (Math.abs(y[j]) > m * .35) { found.push((j - o) / sr); break; } }
  if (found.length < 4) return { err: 'Couldn’t hear the clicks. Take headphones off, turn the volume up, and try again somewhere quieter.' };
  found.sort((a, b) => a - b); const mid = found[found.length >> 1], good = found.filter(v => Math.abs(v - mid) < .012);
  if (good.length < 4) return { err: 'The clicks came back unevenly. Try again somewhere quieter.' };
  S.trip = good.reduce((a, b) => a + b, 0) / good.length; S.mic = 0; save(); return { ms: Math.round(S.trip * 1000) };
}
const asBufAt = d => { const b = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: SR }); b.copyToChannel(d, 0); return b; };
