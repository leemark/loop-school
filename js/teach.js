'use strict';
/* The teaching side: lessons, build-it-yourself songs, song plans, suggestions while you play, and the demo.
   Lessons listen to the same events as the rest of the page, so a step is done when the player has really done it. */

/* ---------- the performer: presses the real buttons for "Show me" ---------- */
let polls = [], perf = null;
const poll = () => { polls = polls.filter(p => p.me.dead || (p.test() ? (p.res(), false) : true)); };
const tapEl = el => { if (!el) return; el.classList.add('tap'); setTimeout(() => el.classList.remove('tap'), 190); };
function quit() { if (perf) { perf.dead = true; perf = null; auto = null; if (fxp.x || fxp.y) padTo(0, 0); drawCoach(); } }
async function perform(fn) {
  quit(); audio(); const me = perf = { dead: false }; drawCoach();
  const until = test => new Promise(res => polls.push({ me, test, res })), ms = n => { const e = performance.now() + n; return until(() => performance.now() >= e); };
  const P = {
    until, ms, beat: b => until(() => run && nb() >= b),
    async rec(n, i, notes, bars, fx = 'dry', s) {
      const t = T[n]; if (s) snd[i] = s; show(i); setFx(fx); await ensure([snd[i]]); await ms(350); auto = { i, s: snd[i], notes, fx, tr: n, from: null, len: bars * 4, to: 1e9 }; tapEl(disc$(n)); press(t);
      await until(() => t.state === 'rec'); if (t.bars !== bars) { await P.beat(t.start + bars * 4 - .7); tapEl(disc$(n)); press(t); } await until(() => t.state !== 'rec');
    },
    async dub(n, i, notes, fx = 'dry') { const t = T[n]; show(i); setFx(fx); const top = t.anchor + Math.ceil((nb() + 1.2 - t.anchor) / t.len) * t.len; auto = { i, s: snd[i], notes, fx, from: top, to: top + t.len }; await P.beat(top - .4); tapEl(disc$(n)); press(t); await P.beat(top + t.len - .12); tapEl(disc$(n)); press(t); },
    async toggle(n, on) { tapEl(on ? disc$(n) : $('#s' + n)); if (on) { if (T[n].state === 'stop') press(T[n]); } else stopT(T[n]); await ms(60); },
    async slide(from, to, dur, f) { const s = performance.now(); for (;;) { const k = Math.min(1, (performance.now() - s) / dur); f(from + (to - from) * k); if (k === 1) break; await ms(30); } },
  };
  try { await fn(P); } catch (e) { console.error(e); }
  if (perf === me) { perf = null; drawCoach(); }
}

/* ---------- lessons ---------- */
const KS = [[0, 0], [1, 1], [2, 0], [3, 1]], KS2 = rep(2, 4, () => KS), HATS = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5].map(t => [t, 4, .25, t % 1 ? .55 : .85]);
const A = SETS[0].t, CHORUS = [[0, 7, 3.7], [4, 1, 3.7], [8, 5, 3.7], [12, 6, 3.7]];
const bars = n => `${n} bar${n === 1 ? '' : 's'}`;
/* where to point for a control that lives in a different place on phones */
const cueFader = i => wide() ? ['#f' + i] : tab === 'mix' ? ['#m' + i] : ['#tab-mix'];
const cueEdit = (i, then) => tab === 'edit' && sel === i ? [then] : wide() ? ['#e' + i] : tab === 'mix' ? ['#me' + i] : ['#tab-mix'];
/* a disc is only worth pointing at when it's time to press it */
const cueRec = (i, n) => { const t = T[i]; return t.state === 'rec' ? (!t.bars && vis() - t.start > n * 4 - 1.1 && t.pend !== 'close' ? ['#d' + i] : []) : /empty|stop/.test(t.state) ? ['#d' + i] : []; };
/* how many of the guide's notes were really played, allowing a 16th either way */
function matched(t, g) {
  const ev = t.layers.length ? t.layers[t.layers.length - 1].ev : [], left = ev.map(e => [e.t, e.p]); let ok = 0; const reps = Math.max(1, Math.round(t.len / g.len)), all = g.n.length * reps;
  for (let k = 0; k < reps; k++) for (const [b, p] of g.n) { const i = left.findIndex(([x, q]) => { const d = mod(x - b - k * g.len + t.len / 2, t.len) - t.len / 2; return q === p && Math.abs(d) < .3; }); if (i >= 0) { ok++; left.splice(i, 1); } }
  return { ok, all, extra: left.length };
}
const matchLine = (t, g) => { const m = matched(t, g); return m.ok === m.all && !m.extra ? ' Every note was where the guide had it.' : m.ok / m.all > .55 ? ` ${m.ok} of ${m.all} notes matched the guide.` : ' It doesn’t match the guide, which is fine if you like it.'; };
const lastFeel = t => { const f = t.layers.length && feel(t.layers[t.layers.length - 1]); return f && Math.abs(f.mean) >= 12 ? ` Your taps ran about ${Math.round(Math.abs(f.mean))} ms ${f.mean < 0 ? 'early' : 'late'} and were pulled onto the beat.` : ''; };

const LESSONS = [
  { id: 'first', n: 'Your first loop', d: 'Record, close and restart a loop', need: [], empty: [0, 1, 2, 3, 4], steps: [
    { h: 'Find the groove', p: 'Press Start all to hear the click. Then tap Kick, Snare, Kick, Snare, one tap per click. Nothing is recording yet.', cue: () => run ? [] : ['#bAll'], inst: 'drums', guide: { i: 'drums', len: 4, n: KS }, init: s => { s.c = 0; },
      on: (k, d, s) => k === 'hit' && d.i === 'drums' && run && ++s.c >= 8, win: 'Four clicks make one bar. Loopers call its first beat “the one”, and every loop hangs from it.',
      show: async P => { if (!run) startAll(); const b = Math.ceil(nb() / 4 + .1) * 4; show('drums'); auto = { i: 'drums', notes: KS2, from: b, to: b + 8 }; await P.beat(b + 8); CO.st.c = 9; emit('hit', { i: 'drums' }); } },
    { h: 'Record two bars', p: 'Press disc 1. When it turns red, play the same pattern twice. Press disc 1 again during the last beat to close the loop.', hw: 'The colours match an RC-505: red records, yellow overdubs, green plays.', cue: () => cueRec(0, 2), inst: 'drums', guide: { i: 'drums', len: 8, n: KS2 }, goal: { t: 0, bars: 2 },
      on: (k, d) => k === 'recclose' && d.t.i === 0, win: () => `Your loop is ${bars(T[0].len / 4)} long. That second press sets the length, so it’s the press to practise.${matchLine(T[0], { len: 8, n: KS2 })}${lastFeel(T[0])}`, show: P => P.rec(0, 'drums', KS2, 2) },
    { h: 'Stop it, then bring it back', p: 'Press the square under disc 1. When it goes quiet, press the disc again.', hw: 'An RC-505 has a stop mode too: cut at once, fade out, or finish the loop.', cue: () => T[0].state === 'stop' ? ['#d0'] : ['#s0'], init: s => { s.off = T[0].state === 'stop'; },
      on: (k, d, s) => { if (k === 'stop' && d.t.i === 0) s.off = true; return k === 'play' && d.t.i === 0 && s.off; }, win: 'It waited for the next bar before changing. That wait is why a looped song can change shape and stay in time.',
      show: async P => { await P.toggle(0, false); await P.until(() => T[0].state === 'stop'); await P.ms(1300); await P.toggle(0, true); await P.until(() => T[0].state === 'play'); } }] },

  { id: 'layer', n: 'Layer it', d: 'Overdub, undo and redo', need: [0], steps: [
    { h: 'Add hats on top', p: 'With disc 1 playing, press it again. Yellow means overdub: whatever you play is added. Tap Hat twice per click, then press the disc to finish.', hw: 'On an RC-505mkII, Rec action decides whether recording rolls into overdub or into play. It’s in Settings here.', inst: 'drums', guide: { i: 'drums', len: 4, n: HATS }, cue: () => /stop|play/.test(T[0].state) ? ['#d0'] : [],
      on: (k, d) => k === 'dubend' && d.t.i === 0 && d.n > 0, win: 'Overdubs fuse with the loop underneath. If you might want to drop a part later, give it its own track.',
      show: async P => { if (T[0].state !== 'play') { if (!run) startAll(); else press(T[0]); await P.until(() => T[0].state === 'play'); } await P.dub(0, 'drums', rep(T[0].len / 4, 4, () => HATS)); } },
    { h: 'Take the layer off', p: 'Press Undo. The last layer goes and the loop underneath stays.', hw: 'On an RC-505, press Undo/redo and then the track you mean.', cue: () => ['#bUndo'], on: k => k === 'undo', win: 'Undo isn’t only for mistakes. It’s a second arrangement button.', show: async P => { await P.ms(300); tapEl($('#bUndo')); undo(); await P.ms(1500); } },
    { h: 'Put it back', p: 'Press Redo.', cue: () => ['#bRedo'], on: k => k === 'redo', win: 'Try that live: undo the hats going into a verse, redo them for the chorus.', show: async P => { await P.ms(300); tapEl($('#bRedo')); redo(); await P.ms(1200); } }] },

  { id: 'bass', n: 'Add a bass line', d: 'A second track, locked to the first', need: [0], empty: [1], steps: [
    { h: 'Find a line', p: 'Tap the bass pads while the drums run. Every pad fits the key. Try landing on the first pad each time the drums come round.', inst: 'bass', guide: { i: 'bass', len: 8, n: A[1].l[0] }, go: true, init: s => { s.c = 0; }, on: (k, d, s) => k === 'hit' && d.i === 'bass' && ++s.c >= 6, win: 'Leave gaps. The space between bass notes is where the kick gets heard.',
      show: async P => { show('bass'); await ensure([snd.bass]); const b = topAfter(nb() + .4); auto = { i: 'bass', notes: A[1].l[0], from: b, to: b + 8 }; await P.beat(b + 8); CO.st.c = 9; emit('hit', { i: 'bass' }); } },
    { h: 'Record it on disc 2', p: 'Press disc 2. It waits for the top of the drum loop, so both start together. Play your line, then press the disc in the last beat to close it.', hw: 'An RC-505 calls this Loop sync. With it off, each track runs at its own length.', inst: 'bass', guide: { i: 'bass', len: 8, n: A[1].l[0] }, go: true, goal: { t: 1, bars: 2 }, cue: () => cueRec(1, 2), on: (k, d) => k === 'recclose' && d.t.i === 1,
      win: () => `No count-in this time. Once one loop is running, it is your metronome.${lastFeel(T[1])}`, show: P => P.rec(1, 'bass', A[1].l[0], 2) }] },

  { id: 'stretch', n: 'Stretch the loop', d: 'Four bars of chords over two of drums', need: [0, 1], empty: [2], steps: [
    { h: 'Set track 3 to four bars', p: () => wide() ? 'Press Edit under disc 3 and choose a length of 4 bars.' : 'Open Mix, press Edit under track 3, and choose a length of 4 bars.', hw: 'An RC-505 calls this Measure.', cue: () => cueEdit(2, '#len4'), on: (k, d) => k === 'len' && d.t.i === 2 && d.t.bars === 4, win: 'With a fixed length the track closes itself, which leaves both hands free.', show: async P => { if (!wide()) { tapEl($('#tab-mix')); openTab('mix'); await P.ms(700); } edit(2); await P.ms(900); tapEl($('#len4')); setLen(T[2], 4); await P.ms(500); } },
    { h: 'One chord per bar', p: 'Press disc 3, then hold one chord for each bar. It stops recording by itself after four.', inst: 'chords', guide: { i: 'chords', len: 16, n: A[2].l[0] }, go: true, goal: { t: 2, bars: 4 }, cue: () => cueRec(2, 4), init: () => { if (!T[2].bars) T[2].bars = 4; }, on: (k, d) => k === 'recclose' && d.t.i === 2, win: 'Watch disc 3: it turns at half the speed of the others. Mixing lengths is what stops a loop song sounding like a loop.', show: P => P.rec(2, 'chords', A[2].l[0], 4) }] },

  { id: 'shape', n: 'Shape the sound', d: 'Levels, input FX and the FX pad', need: [0, 1, 2], empty: [3], steps: [
    { h: 'Make room', p: () => (wide() ? 'Drag' : 'Open Mix and drag') + ' track 3’s fader down until the chords sit behind the drums and bass.', go: true, cue: () => cueFader(2), on: (k, d) => k === 'level' && d.t.i === 2 && d.t.level < .7, win: 'Loops pile up fast. Turning things down beats turning the new part up.', show: async P => { if (!wide()) { tapEl($('#tab-mix')); openTab('mix'); await P.ms(500); } await P.slide(T[2].level, .55, 1200, v => setLevel(T[2], v)); emit('level', { t: T[2] }); } },
    { h: 'Print an echo', p: 'Change “No input FX” to Echo, then record a short tune on disc 4. Dots mark the notes that fit the chord right now.', hw: 'On an RC-505, Input FX shapes what you play in.', inst: 'lead', tools: true, guide: { i: 'lead', len: 16, n: A[3].l[0] }, go: true, goal: { t: 3, bars: 4 }, cue: () => inFx === 'dry' ? ['#sFx'] : cueRec(3, 4), on: (k, d) => k === 'recclose' && d.t.i === 3 && d.fx !== 'dry', win: 'Input FX is recorded into the loop for good, so choose it before you press the disc.', show: P => P.rec(3, 'lead', A[3].l[0], 4, 'echo') },
    { h: 'Play the FX pad', p: 'Open FX. Put a finger on the pad, slide to the left edge, wait a bar, then let go.', hw: 'On an RC-505 these are Track FX: they change loops you’ve already recorded.', go: true, cue: () => tab === 'fx' ? ['#xy'] : ['#tab-fx'], init: s => { s.far = false; }, on: (k, d, s) => { if (k !== 'fxpad') return false; if (d.x < -.6) s.far = true; return s.far && !d.x; }, win: 'Everything went under water and came back. Up adds echo, right thins the sound out, and down repeats the beat faster and faster.',
      show: async P => { tapEl($('#tab-fx')); openTab('fx'); await P.ms(500); await P.slide(0, -.97, 1800, v => padTo(v, 0)); await P.beat(Math.ceil(nb() / 4 + .3) * 4 - .1); padTo(0, 0); } }] },

  { id: 'away', n: 'Take things away', d: 'Turn a pile of loops into sections', need: [0, 1, 2, 3], steps: [
    { h: 'Drop the drums', p: 'All four loops are running. Stop track 1 and listen to what’s left.', go: true, cue: () => ['#s0'], on: (k, d) => k === 'stop' && d.t.i === 0, win: 'Hear how the bass and chords suddenly matter more? Nothing new was added.', show: async P => { await P.toggle(0, false); await P.until(() => T[0].state === 'stop'); } },
    { h: 'Bring them back on the one', p: 'Wait four bars or so, then press disc 1. It comes in on the next bar.', cue: () => ['#d0'], on: (k, d) => k === 'play' && d.t.i === 0, win: 'That’s a drop. You made it with one stop and one start.', show: async P => { await P.ms(2600); await P.toggle(0, true); await P.until(() => T[0].state === 'play'); } },
    { h: 'Strip it to one track', p: 'Stop tracks until only one is playing.', cue: () => { const p = T.filter(t => t.state === 'play' && t.pend !== 'stop'); return p.length > 1 ? p.filter(t => t.i !== 2).map(t => '#s' + t.i) : []; }, on: k => k === 'stop' && T.filter(sounding).length === 1, win: 'One lonely loop makes a good intro, a good breakdown and a good ending.', show: async P => { for (const t of T) if (t.i !== 2 && t.state === 'play') await P.toggle(t.i, false); await P.until(() => T.filter(sounding).length === 1); } },
    { h: 'Everything back in', p: 'Press the stopped discs during the same bar so they land together.', cue: () => T.filter(t => t.state === 'stop' && t.pend !== 'play' && t.mode === 'loop').map(t => '#d' + t.i), on: () => [0, 1, 2, 3].every(i => sounding(T[i])), win: 'You now have an intro, a groove, a drop and a full section. That’s most of a song.', show: async P => { for (const t of T) if (t.state === 'stop' && t.i < 4) await P.toggle(t.i, true); await P.until(() => [0, 1, 2, 3].every(i => sounding(T[i]))); } }] },

  { id: 'verse', n: 'Verse and chorus', d: 'Two chord loops that swap places', need: [0, 1, 2], empty: [4], steps: [
    { h: 'Clear some space', p: 'You’re about to record chorus chords. Stop track 3 first, so the two sets don’t clash.', go: true, cue: () => ['#s2'], on: (k, d) => k === 'stop' && d.t.i === 2, win: 'The drums and bass carry on underneath, so you can still hear where the bar is.', show: async P => { await P.toggle(2, false); await P.until(() => T[2].state === 'stop'); } },
    { h: 'Record the chorus on disc 5', p: 'Press disc 5 and hold one chord per bar. Starting somewhere new is what makes it feel like a chorus.', inst: 'chords', guide: { i: 'chords', len: 16, n: CHORUS }, goal: { t: 4, bars: 4 }, init: () => { T[4].bars = 4; T[4].level = T[2].level; knobs(T[4]); }, cue: () => cueRec(4, 4), on: (k, d) => k === 'recclose' && d.t.i === 4, win: 'Two chord loops, one song. Now they need to take turns.', show: P => P.rec(4, 'chords', CHORUS, 4) },
    { h: 'Make them swap', p: () => (wide() ? 'Press Edit under disc 5' : 'Open Mix, press Edit under track 5') + ' and set Plays to Swap.', hw: 'An RC-505 calls this Single play mode: a track stops when the other one starts.', cue: () => cueEdit(4, '#mode-swap'), on: (k, d) => k === 'mode' && d.t.mode === 'swap', win: 'Tracks 3 and 5 are now a pair. Starting one stops the other at the end of its loop.', show: async P => { if (!wide()) { tapEl($('#tab-mix')); openTab('mix'); await P.ms(600); } edit(4); await P.ms(900); tapEl($('#mode-swap')); setMode(T[4], 'swap'); panel(); await P.ms(500); } },
    { h: 'Back to the verse', p: 'Press disc 3. Disc 5 plays to the end of its loop, then hands over.', cue: () => T[2].state === 'stop' && T[2].pend !== 'play' ? ['#d2'] : [], on: (k, d) => k === 'play' && d.t.i === 2, win: 'One press changed the harmony of the whole song. That’s a verse and a chorus.', show: async P => { await P.toggle(2, true); await P.until(() => sounding(T[2])); } }] },

  { id: 'perform', n: 'Perform a song', d: 'Six sections, start to finish', need: [0, 1, 2, 3], steps: [
    { h: 'Play it through', p: 'Press Start the song. When a button lights up, press it before the bar ends and it lands on the one.', song: 'verse', cue: () => song ? songCue() : [], on: k => k === 'songdone', win: () => scoreLine(), show: P => playPlan(P) }] },

  { id: 'voice', n: 'Loop your voice', d: 'Beatbox and harmony. Needs a microphone', need: [], empty: [0, 1], voice: true, steps: [
    { h: 'Turn on the mic', p: 'Headphones help: they stop the mic recording your loops as well as you. Open Mic and turn it on.', inst: 'mic', cue: () => ['#mOn'], init: s => { s.on = mic.on; }, on: k => k === 'micon', win: 'You’re live. The bar in the panel moves when the mic hears you.' },
    { h: 'Line it up', p: 'Phones add a small delay to every sound. Take headphones off, turn the volume up and press Line up the mic. It plays six clicks and listens for them.', inst: 'mic', cue: () => ['#mLine'], on: k => k === 'lined', win: () => `Your sound takes ${Math.round(S.trip * 1000)} ms to go out and come back. Loops will be moved back by exactly that much.` },
    { h: 'Beatbox two bars', p: 'Say “boots and cats and” in time. B is the kick, ts is a hat, K is the snare. Press disc 1, wait for red, do two bars, then press it again.', inst: 'mic', goal: { t: 0, bars: 2 }, cue: () => cueRec(0, 2), on: (k, d) => k === 'recclose' && d.t.i === 0, win: 'A mouth is the fastest drum machine there is. Plenty of loop performances start exactly like this.' },
    { h: 'Stack a harmony', p: 'Press disc 2 and hold an “ahh” for the whole loop. Close it, press the disc again, and add a second note above the first.', inst: 'mic', cue: () => [], on: (k, d) => k === 'dubend' && d.t.i === 1 && d.n > 0, win: 'Two notes from one voice. Keep going and you’re a choir.' }] },
];

/* Build a starter song yourself, one part at a time */
function buildLesson(n) {
  const s = SETS[n], steps = [];
  s.t.forEach((d, i) => d.l.forEach((l, j) => {
    const what = `${NAME[d.i]}: ${SOUNDS[d.i][d.s]}`, g = { i: d.i, len: d.b * 4, n: l };
    steps.push(j ? { h: d.say[j], p: `Press disc ${i + 1} again to overdub. Follow the guide, then press the disc to finish.`, sub: what, inst: d.i, snd: d.s, fx: d.fx, guide: g, cue: () => T[i].state === 'play' ? ['#d' + i] : [], on: (k, e) => k === 'dubend' && e.t.i === i && e.n > 0, win: 'Fused onto the same loop.', show: P => P.dub(i, d.i, l, d.fx) }
      : { h: d.say[0], p: `${i ? '' : 'Press Start all to practise with the click. '}${i ? 'Press' : 'Then press'} disc ${i + 1} and follow the guide. It closes itself after ${bars(d.b)}.${d.fx ? ` ${FXN[d.fx]} is already on.` : ''}`, sub: what, inst: d.i, snd: d.s, fx: d.fx, guide: g, goal: { t: i, bars: d.b },
        init: () => { Object.assign(T[i], { bars: d.b, level: d.lv || .8, mode: 'loop' }); knobs(T[i]); if (d.mode === 'swap') { const o = T.find(x => x.i < i && has(x) && s.t[x.i].mode === 'swap'); if (o && sounding(o)) stopT(o); } },
        cue: () => cueRec(i, d.b), on: (k, e) => k === 'recclose' && e.t.i === i, win: () => (['One loop down.', 'That locks in with the first.', 'Now it has a shape.', 'That’s a full band.', 'Every disc is busy.'][i] || '') + matchLine(T[i], g) + lastFeel(T[i]),
        after: () => { if (d.mode === 'swap' && T.some(x => x.i < i && s.t[x.i] && s.t[x.i].mode === 'swap')) { setMode(T[i], 'swap'); } }, show: P => P.rec(i, d.i, l, d.b, d.fx || 'dry', d.s) });
  }));
  steps.push({ h: 'Now perform it', p: 'You’ve built every part. Press Start the song and follow the lights.', song: 'verse', cue: () => song ? songCue() : [], on: k => k === 'songdone', win: () => scoreLine(), show: P => playPlan(P) });
  return { id: 'build' + n, n: s.n, set: n, empty: [0, 1, 2, 3, 4], need: [], steps };
}

/* ---------- song plans ---------- */
const PLANS = {
  verse: { n: 'Verse and chorus', d: 'Intro, two rounds, outro', s: [['Intro', 4, 'C'], ['Verse', 8, 'DBC'], ['Chorus', 8, 'DBCL', 1], ['Break', 4, 'CL'], ['Chorus', 8, 'DBCL', 1], ['Outro', 4, 'C']] },
  build: { n: 'Slow build', d: 'One layer at a time, then a strip', s: [['Start', 4, 'C'], ['Bass', 4, 'BC'], ['Drums', 8, 'DBC'], ['Full', 8, 'DBCL', 1], ['Strip', 4, 'DB'], ['Full', 8, 'DBCL', 1], ['End', 4, 'L']] },
  drop: { n: 'Breakdown and drop', d: 'Lose the floor, bring it back', s: [['Groove', 8, 'DB'], ['Full', 8, 'DBCL', 1], ['Break', 8, 'CL'], ['Drop', 8, 'DBCL', 1], ['Out', 4, 'DB']] },
};
const roleOf = t => ({ drums: 'D', bass: 'B', chords: 'C', lead: 'L', mic: 'L' })[topInst(t)];
/* give each section the tracks that are really there */
function castPlan(id) {
  const all = T.filter(has), sw = all.filter(t => t.mode === 'swap').sort((a, b) => a.order - b.order), rest = all.filter(t => t.mode !== 'swap');
  let b = 0; const secs = PLANS[id].s.map(([n, len, roles, big]) => {
    let t = rest.filter(x => roles.includes(roleOf(x))).map(x => x.i); if (sw.length > 1 && /C/.test(roles)) t.push((big ? sw[1] : sw[0]).i);
    if (!t.length && all.length) t = [(rest.find(x => roleOf(x) !== 'D') || all[0]).i]; const s = { n, b: len, t: t.sort((x, y) => x - y), at: b }; b += len * 4; return s;
  });
  for (let i = 1; i < secs.length; i++) if (String(secs[i].t) === String(secs[i - 1].t) && secs[i].t.length > 1) { const k = secs[i].b >= secs[i - 1].b ? i - 1 : i; secs[k].t = secs[k].t.slice(0, -1); }
  return { secs, end: b };
}
let song = null, score = { ok: 0, all: 0 };
const scoreLine = () => `${score.ok} of ${score.all} changes landed on time.${score.ok === score.all ? ' That’s a clean run.' : ' The late ones still work, they just arrive a bar behind.'}`;
function startSong(id) {
  stopAll(true); S.land = 'bar'; const p = castPlan(id); startClock(-4); song = { id, ...p, i: -1, judged: 0 }; score = { ok: 0, all: 0 };
  for (const k of p.secs[0].t) { const t = T[k]; t.pend = 'play'; at(0, 'play', t, b => goPlay(t, b)); } drawCoach(); dirty = 2;
}
const songNow = () => { const b = Math.max(0, vis()), s = song.secs; let i = 0; while (i < s.length - 1 && b >= s[i + 1].at) i++; return i; };
const songWant = () => { const b = vis(), i = songNow(), n = song.secs[i + 1]; return n && b >= n.at - 4 ? n : song.secs[i]; };
const going = t => t.pend === 'play' || (sounding(t) && t.pend !== 'stop');
function songCue() {
  const b = vis(), w = songWant(); if (b < 0 || (b >= song.end - 4 && b < song.end - 1)) return []; if (b >= song.end - 1) return ['#bAll'];
  return T.filter(has).flatMap(t => { const on = w.t.includes(t.i); if (going(t) === on) return []; if (!on && t.mode === 'swap' && T.some(o => o !== t && o.mode === 'swap' && w.t.includes(o.i))) return []; return [(on ? '#d' : '#s') + t.i]; });
}
function songTick() {
  const b = vis(), i = songNow(), s = song.secs; if (i !== song.i) { song.i = i; drawCoach(); }
  while (song.judged + 1 < s.length && b >= s[song.judged + 1].at + .9) { const n = s[++song.judged], p = s[song.judged - 1]; for (const t of T.filter(has)) if (n.t.includes(t.i) !== p.t.includes(t.i)) { score.all++; if (sounding(t) === n.t.includes(t.i)) score.ok++; } }
}
function songLine() {
  const b = vis(), i = songNow(), s = song.secs, n = s[i + 1]; if (b < 0) return `Song starts in ${Math.ceil(-b)}`;
  if (!n) return b < song.end - 1 ? `${s[i].n}. Ends in ${bars(Math.ceil((song.end - b) / 4))}` : 'Press Stop all to finish';
  const left = Math.ceil((n.at - b) / 4), add = n.t.filter(k => !s[i].t.includes(k)), off = s[i].t.filter(k => !n.t.includes(k) && !(T[k].mode === 'swap' && add.some(a => T[a].mode === 'swap')));
  return `${n.n} in ${left}: ` + ([add.length && `start ${add.map(k => k + 1).join(', ')}`, off.length && `stop ${off.map(k => k + 1).join(', ')}`].filter(Boolean).join(', ') || 'carry on');
}
async function playPlan(P) {
  const s = step(); startSong(s && s.song || CO.plan || 'verse'); const p = song.secs, end = song.end;
  for (let i = 1; i < p.length; i++) { await P.beat(p[i].at - 1.6); for (const t of T.filter(has)) { const w = p[i].t.includes(t.i); if (w === going(t)) continue; if (!w && t.mode === 'swap' && T.some(o => o !== t && o.mode === 'swap' && p[i].t.includes(o.i))) continue; await P.toggle(t.i, w); } }
  await P.beat(end - .1); tapEl($('#bAll')); stopAll();
}

/* ---------- looking back at a free performance ---------- */
function shapeOf() { // stretches of time in which the same tracks were playing
  const cuts = new Set([0, endBeat]); for (const t of T) for (const l of t.log) if (l.k !== 'dub') { cuts.add(Math.round(l.a)); if (l.b != null) cuts.add(Math.round(l.b)); }
  const c = [...cuts].filter(x => x >= 0 && x <= endBeat).sort((a, b) => a - b), out = [];
  for (let i = 0; i < c.length - 1; i++) { if (c[i + 1] - c[i] < 1.5) continue; const m = (c[i] + c[i + 1]) / 2, s = T.filter(t => t.log.some(l => l.k !== 'rec' && l.a <= m && (l.b ?? endBeat) > m)).map(t => t.i).join(''), p = out[out.length - 1]; if (p && p.s === s) p.b = c[i + 1]; else out.push({ s, a: c[i], b: c[i + 1] }); }
  return out;
}
function review() {
  const s = shapeOf().filter(x => x.s), n = Math.round(endBeat / 4), ch = Math.max(0, s.length - 1); if (n < 12 || new Set(s.map(x => x.s).join('')).size < 2) return null;
  const long = s.reduce((a, b) => b.b - b.a > a.b - a.a ? b : a), lb = Math.round((long.b - long.a) / 4); let less = 0, dropAt = 0;
  s.forEach((x, i) => { if (i && x.s.length < s[i - 1].s.length) less++; if (i > 1 && s[i - 1].s.length <= s[i - 2].s.length - 2 && x.s.length >= s[i - 1].s.length + 2) dropAt = x.a; });
  const tip = !ch ? 'It never changed. Next time, stop one track after 8 bars and bring it back 4 bars later.' : lb > 12 ? `The longest stretch without a change was ${lb} bars. Try moving something every 8.`
    : !less ? 'You only ever added. Next time, stop a track before you bring in a new one.' : dropAt ? `The strongest moment was bar ${Math.round(dropAt / 4) + 1}, where everything came back at once.` : `Something changed about every ${Math.max(1, Math.round(n / (ch + 1)))} bars, which is a good pace for a loop song.`;
  return { h: `${n} bars, ${ch} change${ch === 1 ? '' : 's'}`, p: tip };
}

/* ---------- suggestions while someone plays freely ---------- */
const tip = { key: '', text: '', act: '', at: 0, off: {}, rest: 0, shut: 0 };
const IDEAS = [ // [key, when it applies, words (two lines on a phone), button]
  ['start', () => !T.some(has), () => 'Start with whatever keeps time. Drums on disc 1 is the usual way in.'],
  ['low', () => T.filter(has).length === 1 && roleOf(T.find(has)) === 'D', () => 'Next, something low. Pick Bass, press an empty disc, and leave gaps.'],
  ['chords', () => { const r = T.filter(has).map(roleOf); return r.length === 2 && !r.includes('C'); }, () => 'Add some harmony. Hold one chord per bar and let it ring.'],
  ['same', () => { const p = T.filter(has); return p.length >= 2 && p.length < 5 && p.every(t => t.len <= 8); }, () => 'Every loop is short so far. Make the next one 4 or 8 bars long.'],
  ['still', () => run && !song && T.filter(sounding).length >= 3 && vis() - lastMove > 32, () => `No changes for ${Math.floor((vis() - lastMove) / 4)} bars. Stop one track for 4 bars, then bring it back.`],
  ['lonely', () => run && T.filter(sounding).length === 1 && T.filter(has).length >= 3 && vis() - lastMove > 8, () => 'Nice breakdown. Bring the others back in one bar and you have a drop.'],
  ['stop', () => run && T.filter(sounding).length >= 3 && !tip.off.usedstop, () => 'Stop a disc, then press it again. Changes wait for the bar line.'],
  ['level', () => { const p = T.filter(has); return p.length >= 3 && Math.max(...p.map(t => t.level)) - Math.min(...p.map(t => t.level)) < .06; }, () => 'Everything is at the same level. Pull one back so another can lead.'],
  ['fx', () => run && T.filter(sounding).length >= 3 && !tip.off.usedfx, () => 'Open FX, slide to the left edge for a bar, and let go on the one.'],
  ['swap', () => T.filter(t => has(t) && roleOf(t) === 'C').length === 1 && T.filter(has).length === 4, () => `Record new chords on disc ${T.findIndex(t => !has(t)) + 1} and set it to Swap. That’s a chorus.`],
  ['plan', () => T.filter(has).length >= 3, () => 'That’s enough for a whole song.', 'plans'],
  ['go', () => !run && T.some(has), () => 'Press Start all, then stop and start discs to shape the song.'],
];
function think() {
  if (CO.m !== 'free' || !S.tips) return; const t = performance.now(); if (t < tip.rest) return; const busy = T.some(x => /rec|count|wait|armed/.test(x.state)); if (busy) return;
  const nowI = IDEAS.find(i => i[0] === tip.key), stale = nowI && !nowI[1](); if (tip.key && !stale && t - tip.at < 16000) { const x = nowI[2](); if (x !== tip.text) { tip.text = x; drawCoach(); } return; }
  if (nowI && !stale) tip.off[tip.key] = t; const next = IDEAS.find(i => i[0] !== tip.key && !(tip.off[i[0]] > t - 90000) && tip.off[i[0]] !== true && i[1]()) || (stale ? null : nowI);
  if (!next) { if (tip.key) { Object.assign(tip, { key: '', text: '', act: '' }); drawCoach(); } return; }
  if (next[0] !== tip.key) { Object.assign(tip, { key: next[0], text: next[2](), act: next[3] || '', at: t }); drawCoach(); }
}

/* ---------- the coach card ---------- */
const CO = { m: 'home', l: null, s: 0, st: {}, won: false, cap: ['', ''], plan: '', ask: null, res: null };
let done = [];
try { done = JSON.parse(localStorage.getItem('loopschool.done') || '[]').map(x => typeof x === 'number' ? ['first', 'layer', 'bass', 'stretch', 'shape', 'away', 'perform'][x] : x).filter(Boolean); } catch {}
const step = () => CO.m === 'lesson' && CO.l ? CO.l.steps[CO.s] : null;
const text = x => typeof x === 'function' ? x() : x;
const nextLesson = () => LESSONS.find(l => !done.includes(l.id)) || null;

ears.push((k, d) => {
  if (k === 'allstop') {
    if (song) { const fin = d.b >= song.end - 2; song = null; if (fin) { if (CO.m === 'plan') { CO.m = 'result'; CO.res = { h: 'That’s a song', p: scoreLine() }; } k = 'songdone'; } else say('You stopped early. Start the song again when you’re ready', 5); }
    else if (CO.m === 'free' && !perf) { const r = review(); if (r) { CO.m = 'result'; CO.res = r; } }
    if (take.rec) setTimeout(stopTake, 2600);
  }
  if (k === 'fxpad' && d.x) tip.off.usedfx = true; if (k === 'stop' && !perf) tip.off.usedstop = true;
  if (CO.m === 'home' && /arm|allstart|play/.test(k) && !perf) { CO.m = 'free'; tip.at = 0; }
  if (CO.m === 'result' && /arm|allstart/.test(k)) CO.m = 'free';
  const s = step();
  if (s && !CO.won && s.on(k, d, CO.st)) {
    CO.won = true; if (s.after) s.after();
    if (CO.s === CO.l.steps.length - 1 && !done.includes(CO.l.id)) { done.push(CO.l.id); try { localStorage.setItem('loopschool.done', JSON.stringify(done)); } catch {} drawLessons(); }
  }
  if (/allstop|songdone|clear|take|arm|allstart|recclose|dubend|undo|redo|play|stop/.test(k) || CO.won) drawCoach();
});

async function begin(l, ok) {
  quit(); song = null; closeSheets();
  const busy = (l.empty || []).filter(i => has(T[i]) && !T[i].starter);
  if (busy.length && !ok) { CO.m = 'ask'; CO.ask = { h: l.n, p: `This records on track${busy.length > 1 ? 's' : ''} ${busy.map(i => i + 1).join(', ')}, where you already have ${busy.length > 1 ? 'loops' : 'a loop'}.`, yes: 'Clear and start', act: () => begin(l, true) }; return drawCoach(true); }
  if (l.id === 'first' || l.set != null || l.voice) stopAll(true);
  for (const i of l.empty || []) { clearT(T[i], !busy.includes(i)); Object.assign(T[i], { bars: 0, mode: 'loop' }); }
  if (S.click === 'off') S.click = 'auto'; S.after = 'play'; S.land = 'bar'; setFx('dry');
  if (l.set != null) { const s = SETS[l.set]; Object.assign(S, { bpm: s.bpm, swing: s.swing }); songName = s.n; setDelays(); for (const d of s.t) snd[d.i] = d.s; useKey(s.key, s.mode); ensure(s.t.map(d => d.s)); }
  else { if (l.id === 'first') { Object.assign(S, { bpm: 92, swing: 0 }); songName = ''; setDelays(); useKey(9, 'min'); } if (!T.some(t => has(t) && !t.starter)) Object.assign(snd, FIRST); need(l.need || []); ensure(Object.values(snd)); }
  CO.m = 'lesson'; CO.l = l; ui(); enter(0);
}
function enter(n) {
  CO.s = n; CO.won = false; CO.st = {}; const x = step(); if (x.snd) snd[x.inst] = x.snd; if (x.fx) setFx(x.fx); else if (x.inst && !x.tools) setFx('dry');
  if (x.init) x.init(CO.st); if (x.inst) show(x.inst); else if (tab !== inst && !/shape|stretch|verse/.test(CO.l.id)) show(inst);
  if (x.go) { audio(); if (!T.some(sounding)) startAll(); else for (const t of T) if (t.state === 'stop' && t.mode === 'loop' && CO.s === 0) press(t); }
  drawCoach(true); panel();
}
function next() { quit(); if (CO.s < CO.l.steps.length - 1) return enter(CO.s + 1); const i = LESSONS.indexOf(CO.l); if (i >= 0 && i < LESSONS.length - 1) return begin(LESSONS[i + 1]); home(); }
function home() { quit(); song = null; CO.m = T.some(t => has(t) && !t.starter) || run ? 'free' : 'home'; tip.at = 0; tip.key = ''; drawCoach(true); panel(); }
function openPlan(id) { closeSheets(); quit(); song = null; const n = T.filter(has).length; if (n < 2) { say('Record at least two loops first', 4); return; } CO.m = 'plan'; CO.plan = id; drawCoach(true); }

const mapHtml = (secs, i = -1) => `<div class="map" role="list" aria-label="Song plan">${secs.map((x, k) => `<div role="listitem" class="${k === i ? 'now' : ''}" style="flex:${x.b}"${k === i ? ' aria-current="step"' : ''}>${x.n}<small>${x.t.map(t => t + 1).join(' ')}</small></div>`).join('')}</div>`;
const btn = (a, label, main) => `<button data-a="${a}"${main ? ' class="main"' : ''}>${label}</button>`;
const LEAVE = '<button data-a="home" class="x" aria-label="Leave"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
const recBtn = () => canTake ? `<button data-a="rec" class="recb" aria-pressed="${!!take.rec}">${take.rec ? 'Recording' : 'Record it'}</button>` : '';
function drawCoach(focus) {
  const c = $('#coach'), m = CO.m; let h = '';
  if (m === 'home') {
    const n = nextLesson(), i = LESSONS.indexOf(n); h = `<h2 tabindex="-1">Build a song one loop at a time</h2><p>Each disc records what you play, then repeats it while you add the next part.</p><div class="row">${btn('demo', 'Watch a song get built', 1)}${n ? btn('lesson:' + n.id, i ? `Go on to lesson ${i + 1}` : 'Start lesson 1') : btn('songs', 'Build a starter song')}</div>`;
  } else if (m === 'free') h = '<canvas class="tape" id="tipC" aria-hidden="true"></canvas>' + (S.tips && tip.text ? `<p class="tip" tabindex="-1">${tip.text}</p><div class="row">${tip.act ? btn(tip.act, 'Pick a plan', 1) : ''}<button data-a="notip" class="x" aria-label="Hide this suggestion"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>` : '');
  else if (m === 'ask') h = `<h2 tabindex="-1">${CO.ask.h}</h2><p>${CO.ask.p}</p><div class="row">${btn('yes', CO.ask.yes, 1)}${btn('home', 'Not now')}</div>`;
  else if (m === 'demo') h = `<h2 tabindex="-1">${CO.cap[0]}</h2><p>${CO.cap[1]}</p><div class="row">${perf ? btn('stop', 'Stop the demo') : btn('lesson:first', 'Start lesson 1', 1) + btn('home', 'Play freely')}</div>`;
  else if (m === 'result') h = `<div class="where"><span>Looking back</span>${LEAVE}</div><h2 tabindex="-1">${CO.res.h}</h2><p>${CO.res.p}</p><canvas class="tape" id="resC" role="img" aria-label="The shape of your song, one row per track"></canvas><div id="resT"></div><div class="row">${btn('plans', 'Try a plan', 1)}${btn('songs', 'Save or share')}</div>`;
  else if (m === 'plan') {
    const p = PLANS[CO.plan]; h = `<div class="where"><span>Perform your loops</span>${LEAVE}</div><h2 tabindex="-1">${p.n}</h2>${mapHtml(song ? song.secs : castPlan(CO.plan).secs, song ? song.i : -1)}<p>When a button lights up, press it before the bar ends.</p><div class="row">${song ? '' : btn('song', 'Start the song', 1)}${recBtn()}${perf ? btn('stop', 'I’ll take over') : song ? '' : btn('showplan', 'Show me')}</div>`;
  } else {
    const L = CO.l, s = step(), end = CO.s === L.steps.length - 1, li = LESSONS.indexOf(L);
    h = `<div class="where"><span>${li >= 0 ? `Lesson ${li + 1}: ${L.n}` : `Build “${L.n}”`}</span><span class="pips" role="img" aria-label="Step ${CO.s + 1} of ${L.steps.length}">${L.steps.map((_, i) => `<i class="${i <= CO.s ? 'on' : ''}"></i>`).join('')}</span>${LEAVE}</div><h2 tabindex="-1">${s.h}</h2>`;
    h += CO.won ? `<p class="won">${text(s.win)}</p>${s.hw ? `<p class="hw">${s.hw}</p>` : ''}` : `<p>${text(s.p)}</p>`; if (s.sub && !CO.won) h += `<p class="hw">${s.sub}</p>`;
    if (s.song && !CO.won) h += mapHtml(song ? song.secs : castPlan(s.song).secs, song ? song.i : -1); if (s.song && CO.won) h += '<canvas class="tape" id="resC" role="img" aria-label="The shape of your song, one row per track"></canvas><div id="resT"></div>';
    h += '<div class="row">' + (CO.won ? btn('next', !end ? 'Next' : li >= 0 && li < LESSONS.length - 1 ? `On to lesson ${li + 2}` : 'Finish', 1) + (s.song ? btn('song', 'Play it again') : s.goal && !perf ? btn('again', 'Record it again') : '') : (s.song && !song ? btn('song', 'Start the song', 1) : '') + (s.song ? recBtn() : '')
      + (perf ? btn('stop', 'I’ll take over') : (s.show && !song ? btn('show', 'Show me') : '') + (s.song ? '' : btn('next', 'Skip')))) + '</div>';
  }
  document.body.classList.toggle('lite', /demo|lesson|plan/.test(m)); document.body.classList.toggle('need-tools', !!(step() && step().tools));
  c.dataset.tips = S.tips ? 'on' : 'off'; c.hidden = !h || (m === 'free' && wide() && !(S.tips && tip.text)); if (c.dataset.h === h) return; const had = c.contains(document.activeElement); c.dataset.h = h; c.dataset.m = m; c.innerHTML = h; if (focus || had) { const f = c.querySelector('[tabindex]'); if (f && (had || focus === true)) f.focus({ preventScroll: true }); } drawTake(); dirty = 2;
}
const ACT = {
  demo: () => demo(), home, next, stop: quit, yes: () => CO.ask.act(), show: () => perform(step().show), showplan: () => perform(P => playPlan(P)), rec: () => take.rec ? stopTake() : startTake(),
  song: () => { if (step()) { CO.won = false; need(CO.l.need || []); startSong(step().song); } else startSong(CO.plan); }, songs: () => openSheet('dSongs'), plans: () => openSheet('dPlans'), notip: () => { tip.off[tip.key] = true; Object.assign(tip, { key: '', text: '', act: '' }); tip.rest = performance.now() + 40000; drawCoach(); if (++tip.shut === 3) say('You can turn suggestions off in Settings', 4); },
  again: () => { const t = T[step().goal.t]; quit(); clearT(t, true); enter(CO.s); },
  lesson: id => begin(LESSONS.find(l => l.id === id)), build: n => begin(buildLesson(+n)), plan: id => openPlan(id),
};
function act(a) { audio(); const [k, v] = a.split(':'); if (ACT[k]) ACT[k](v); }

/* ---------- the guided demo ---------- */
function demo(ok) {
  if (T.some(t => has(t) && !t.starter) && !ok) { CO.m = 'ask'; CO.ask = { h: 'Your loops are on the discs', p: 'The demo needs all five tracks, so it clears them first.', yes: 'Clear and watch', act: () => demo(true) }; return drawCoach(true); }
  stopAll(true); for (const t of T) { clearT(t, true); Object.assign(t, { bars: 0, level: .8, mode: 'loop', filter: 0, gate: false, echo: false, space: false }); knobs(t); }
  Object.assign(S, { bpm: 92, swing: SETS[0].swing, click: 'auto', after: 'play', land: 'bar' }); Object.assign(snd, FIRST); setDelays(); useKey(9, 'min'); songName = 'Late bus'; ensure(Object.values(FIRST)); ui(); CO.m = 'demo';
  const cap = (h, p) => { CO.cap = [h, p]; drawCoach(); }; cap('Start with a beat', 'Press disc 1, wait through four clicks, play two bars. The second press closes the loop.');
  perform(async P => {
    await P.ms(1200); await P.rec(0, 'drums', A[0].l[0], 2);
    cap('Overdub the hats', 'Pressing a playing disc turns it yellow. New hits are added to the same loop.'); await P.dub(0, 'drums', A[0].l[1]);
    cap('Bass gets its own track', 'Disc 2 waits for the top of the loop, so the two always start together.'); await P.rec(1, 'bass', A[1].l[0], 2);
    cap('A longer loop on top', 'Four bars of chords over two bars of drums. Disc 3 turns half as fast.'); setLevel(T[2], .7); await P.rec(2, 'chords', A[2].l[0], 4);
    cap('A tune, with echo', 'Input FX is recorded into the loop, so it’s chosen before pressing the disc.'); setLevel(T[3], .62); await P.rec(3, 'lead', A[3].l[0], 4, 'echo');
    cap('Now take things away', 'Stopping drums and bass turns the same loops into a breakdown.'); const b = Math.ceil(nb() / 8) * 8; await P.beat(b + 2); await P.toggle(0, false); await P.toggle(1, false); await P.beat(b + 12);
    cap('Sweep, then drop', 'The FX pad thins everything out while the drums wait for the bar line. Letting go on the one is the drop.'); await P.beat(b + 14); tapEl($('#tab-fx')); openTab('fx'); await P.beat(b + 16);
    const step1 = spb() * 1000; await P.slide(0, .7, step1 * 2.4, v => padTo(v, 0)); await P.toggle(0, true); await P.toggle(1, true); await P.slide(.7, .95, step1, v => padTo(v, 0)); await P.beat(b + 19.93); padTo(0, 0); await P.beat(b + 27); show('drums');
    cap('Your turn', 'The loops are still running. Stop and start tracks, slide around the FX pad, and record something of your own on disc 5.');
  });
}
