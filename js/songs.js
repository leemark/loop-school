'use strict';
/* Starter songs, saved songs, share links, export and recording the performance. */

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------- starter songs ----------
   A note is [beat, pad, length, strength]. Drum rows are 16ths: x is a hit, o a soft one, | marks a bar. */
const dr = m => Object.entries(m).flatMap(([p, s]) => [...s.replace(/\|/g, '')].flatMap((c, i) => c === '.' ? [] : [[i / 4, +p, .25, c === 'x' ? .92 : .5]]));
const rep = (n, len, f) => Array.from({ length: n }, (_, i) => f(i).map(([t, ...r]) => [t + i * len, ...r])).flat();
const strum = p => [[0, p, .95, .92], [1, p, .45, .7], [1.5, p, .9, .52], [2.5, p, .45, .6], [3, p, .45, .78], [3.5, p, .45, .5]];
const SETS = [
  { n: 'Late bus', d: 'Slow, dusty beat in A minor', bpm: 92, key: 9, mode: 'min', swing: .3, t: [
    { i: 'drums', s: 'dusty', b: 2, say: ['Kick and snare', 'Hats on top'], l: [dr({ 0: 'x.....x.x.......|x.....x.x.x.....', 1: '....x.......x...|....x.......x..o' }), dr({ 4: 'x.o.x.o.x.o.x.o.|x.o.x.o.x.o.x...', 5: '................|..............x.' })] },
    { i: 'bass', s: 'round', b: 2, say: ['Bass line'], l: [[[0, 0, 1.2], [1.75, 0, .4], [2.5, 1, .4], [3, 2, .8], [4, 0, 1.2], [5.75, 3, .4], [6.5, 2, .4], [7, 1, .8]]] },
    { i: 'chords', s: 'keys', b: 4, lv: .7, say: ['One chord per bar'], l: [[[0, 6, 3.7], [4, 7, 3.7], [8, 1, 3.7], [12, 5, 3.7]]] },
    { i: 'lead', s: 'glass', b: 4, fx: 'echo', lv: .62, say: ['A tune, with echo'], l: [[[2, 3, .5], [2.5, 4, .5], [3, 5, 1], [6.5, 4, .5], [7, 3, .9], [10, 3, .5], [10.5, 4, .5], [11, 6, 1], [14, 5, .5], [14.5, 4, .5], [15, 3, .9]]] }] },
  { n: 'Front porch', d: 'Guitar, hand drums and harp in G', bpm: 96, key: 7, mode: 'maj', swing: .25, t: [
    { i: 'drums', s: 'hands', b: 2, lv: .85, say: ['Low and slap', 'Shaker on top', 'Fill the gaps'], l: [dr({ 0: 'x.......x.x.....|x.......x.x.....', 2: '....x.......x...|....x.......x...' }), dr({ 4: 'x.o.x.o.x.o.x.o.|x.o.x.o.x.o.x.o.' }), dr({ 1: '......x.......x.|......x.......xx', 3: '..o....o.o......|..o....o.o......' })] },
    { i: 'chords', s: 'nylon', b: 4, lv: .74, say: ['Strum four chords'], l: [rep(4, 4, i => strum([0, 4, 5, 3][i]))] },
    { i: 'bass', s: 'upright', b: 4, lv: .82, say: ['Walk underneath'], l: [[[0, 0, 1.4], [2, 3, .9], [4, 3, 1.4], [6, 1, .9], [8, 4, 1.4], [10, 2, .9], [12, 0, 1.4], [14, 1, .9]]] },
    { i: 'lead', s: 'harp', b: 4, fx: 'space', lv: .66, say: ['A tune on harp'], l: [[[0, 5, .9], [1, 7, 1.4], [2.5, 6, .4], [3, 5, .9], [4, 6, 1.4], [6, 3, 1.8], [8, 4, .9], [9, 5, 1.4], [10.5, 7, .4], [11, 6, .9], [12, 5, 1.9], [14, 4, .9], [15, 3, .9]]] }] },
  { n: 'Daybreak', d: 'Four on the floor in C major', bpm: 122, key: 0, mode: 'maj', swing: .08, t: [
    { i: 'drums', s: 'club', b: 2, say: ['Kick and clap', 'Hats on top'], l: [dr({ 0: 'x...x...x...x...|x...x...x...x...', 2: '....x.......x...|....x.......x...' }), dr({ 5: '..x...x...x...x.|..x...x...x...x.', 6: 'oooooooooooooooo|oooooooooooooooo' })] },
    { i: 'bass', s: 'round', b: 4, say: ['Bass on the offbeats'], l: [rep(4, 4, i => [.5, 1.5, 2.5, 3.5].map(t => [t, [4, 0, 0, 3][i], .4]))] },
    { i: 'chords', s: 'stab', b: 4, lv: .7, say: ['Stabs'], l: [rep(4, 4, i => [[0, .4], [.75, .4], [1.5, .7], [2.75, .4], [3.5, .4]].map(([t, d]) => [t, [5, 3, 0, 4][i], d]))] },
    { i: 'lead', s: 'box', b: 2, fx: 'echo', lv: .6, say: ['A hook, with echo'], l: [[[0, 5, .4], [.75, 3, .4], [1.5, 4, .4], [2.5, 2, .4], [4, 5, .4], [4.75, 6, .4], [5.5, 4, .4], [6.5, 3, .9]]] }] },
  { n: 'Two rooms', d: 'Verse chords on 3 swap with chorus chords on 5', bpm: 84, key: 0, mode: 'min', swing: 0, t: [
    { i: 'drums', s: 'deep', b: 2, lv: .74, say: ['Kick and snare', 'Hats on top'], l: [dr({ 0: 'x......x..x.....|x.....x...x...x.', 1: '........x.......|........x.......' }), dr({ 4: 'x.x.x.x.x.x.xxx.|x.x.x.xxx.x.x.x.', 7: '......o.........|..............o.' })] },
    { i: 'bass', s: 'sub', b: 2, lv: .7, say: ['Long low notes'], l: [[[0, 0, 1.6], [2.5, 0, .6], [4, 0, 1.2], [5.5, 1, .6], [6.5, 4, 1]]] },
    { i: 'chords', s: 'keys', b: 4, lv: .7, mode: 'swap', say: ['Verse chords'], l: [[[0, 6, 3.7], [4, 7, 3.7], [8, 6, 3.7], [12, 2, 3.7]]] },
    { i: 'lead', s: 'flute', b: 4, fx: 'echo', lv: .56, say: ['A tune, with echo'], l: [[[1, 5, 1.4], [3, 4, .9], [4, 3, 2.6], [9, 5, .9], [10, 6, 1.4], [12, 5, .9], [13, 4, 2.4]]] },
    { i: 'chords', s: 'pad', b: 4, lv: .8, mode: 'swap', say: ['Chorus chords'], l: [[[0, 4, 3.9], [4, 1, 3.9], [8, 5, 3.9], [12, 0, 3.9]]] }] },
  { n: 'Low tide', d: 'Ambient. A 3-bar tune drifts over 4', bpm: 70, key: 2, mode: 'min', swing: 0, t: [
    { i: 'chords', s: 'pad', b: 4, fx: 'space', lv: .95, say: ['Two long chords'], l: [[[0, 6, 7.8], [8, 7, 7.8]]] },
    { i: 'bass', s: 'sub', b: 4, lv: .78, say: ['Slow bass'], l: [[[0, 0, 5], [8, 1, 5], [14, 3, 1.6]]] },
    { i: 'lead', s: 'flute', b: 3, fx: 'space', lv: .72, say: ['A 3-bar tune'], l: [[[1, 3, 1.6], [3.5, 5, 1.4], [6, 4, 2], [9.5, 1, 2]]] },
    { i: 'drums', s: 'hands', b: 2, fx: 'space', lv: .74, say: ['A little motion'], l: [dr({ 4: 'o...o...o...o...|o...o...o...o.o.', 0: 'x...............|..........o.....', 7: '..........o.....|......o.........' })] }] },
  { n: 'Staircase', d: 'Loops of 2, 3, 4 and 5 bars, always shifting', bpm: 126, key: 4, mode: 'min', swing: 0, t: [
    { i: 'lead', s: 'harp', b: 2, lv: .84, say: ['Steady eighths'], l: [[0, 3, 5, 3, 4, 3, 5, 3, 1, 3, 6, 3, 5, 3, 4, 3].map((p, i) => [i / 2, p, .45, i % 4 ? .72 : .9])] },
    { i: 'lead', s: 'box', b: 3, fx: 'echo', lv: .68, say: ['Every beat and a half'], l: [[7, 6, 5, 4, 6, 5, 4, 3].map((p, i) => [i * 1.5, p, .9, .8])] },
    { i: 'chords', s: 'pad', b: 4, fx: 'space', lv: .88, say: ['Two long chords'], l: [[[0, 0, 7.8], [8, 4, 7.8]]] },
    { i: 'bass', s: 'upright', b: 5, lv: .94, say: ['Five bars of bass'], l: [[[0, 0, 1.4], [3, 3, .8], [6, 0, 1.4], [9, 4, .8], [12, 1, 1.4], [15, 3, .8], [18, 4, .8]]] }] },
];
const evs = (d, l) => l.map(([t, p, len = .25, v = .9]) => ({ i: d.i, s: d.s, p, t, d: len, v, fx: d.fx || 'dry' }));
function fill(t, d) {
  Object.assign(t, { layers: d.l.map(l => ({ ev: evs(d, l) })), len: d.b * 4, anchor: 0, level: d.lv || .8, mode: d.mode || 'loop', order: order++, starter: true, state: 'stop', pend: '', filter: 0, gate: false, echo: false, space: false, bars: 0 });
  knobs(t);
}
const usedSounds = () => T.flatMap(t => t.layers.flatMap(L => L.ev.map(e => e.s)));
let songName = '';
async function openSong(o) { // replaces everything on the discs
  stopAll(true); for (const t of T) { clearT(t, true); Object.assign(t, { bars: 0, mode: 'loop', level: .8, filter: 0, gate: false, echo: false, space: false }); knobs(t); } undoH.length = redoH.length = 0;
  const k = o.key !== S.key || o.mode !== S.mode; Object.assign(S, { bpm: o.bpm, swing: o.swing || 0, key: o.key, mode: o.mode }); setDelays();
  if (k) for (const s of Object.keys(BUF)) if (TUNED[s]) delete BUF[s];
}
async function loadSet(n) {
  const s = SETS[n]; await openSong(s); s.t.forEach((d, i) => fill(T[i], d)); for (const d of s.t) snd[d.i] = d.s; songName = s.n;
  ui(); panel(); dirty = 2; save(); await ensure([...usedSounds(), ...Object.values(snd)]); dirty = 2;
}
/* Lessons that build on earlier ones borrow any missing part from the first starter song. */
function need(list) {
  const s = SETS[0];
  if (!T.some(has)) { S.bpm = s.bpm; S.swing = s.swing; useKey(s.key, s.mode); setDelays(); }
  for (const i of list) if (!has(T[i])) { fill(T[i], s.t[i]); if (run) goPlay(T[i], nb()); }
  ensure(usedSounds()).then(() => { dirty = 2; }); ui(); dirty = 2;
}

/* ---------- packing a song into plain data ---------- */
function pack() {
  return { v: 2, S: { ...S }, snd: { ...snd }, n: songName, T: T.map(t => ({
    len: t.len, bars: t.bars, level: t.level, filter: t.filter, gate: t.gate, echo: t.echo, space: t.space, mode: t.mode, order: t.order, starter: t.starter,
    layers: (t.state === 'rec' ? [] : t.layers).map(l => l.ev.filter(e => e.d != null).map(e => ({ i: e.i, s: e.s, p: e.p, t: e.t, d: e.d, v: e.v, fx: e.fx, bpm: e.bpm, pk: e.pk, pcm: e.buf ? e.buf.getChannelData(0).slice() : undefined, sr: e.buf ? e.buf.sampleRate : undefined }))),
  })) };
}
function unpack(o) {
  o.T.forEach((d, i) => {
    const t = T[i]; Object.assign(t, { len: d.len, bars: d.bars || 0, level: d.level, filter: d.filter || 0, gate: !!d.gate, echo: !!d.echo, space: !!d.space, mode: d.mode || 'loop', order: d.order || 0, starter: !!d.starter, anchor: 0, pend: '' });
    t.layers = d.layers.filter(l => l.length).map(l => ({ ev: l.map(({ pcm, sr, ...e }) => { if (!e.s) e.s = FIRST[e.i]; if (pcm) { e.buf = new AudioBuffer({ length: pcm.length, numberOfChannels: 1, sampleRate: sr }); e.buf.copyToChannel(pcm, 0); } return e; }) }));
    t.state = has(t) ? 'stop' : 'empty'; if (!has(t)) t.len = 0; order = Math.max(order, t.order + 1); knobs(t);
  });
  if (o.snd) for (const i in SOUNDS) if (SOUNDS[i][o.snd[i]]) snd[i] = o.snd[i];
}

/* ---------- this browser's storage ---------- */
let dbP = null;
const db = () => dbP || (dbP = new Promise((ok, no) => {
  const r = indexedDB.open('loopschool', 2);
  r.onupgradeneeded = () => { const d = r.result; for (const n of ['s', 'songs']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbP = null; }; ok(r.result); }; r.onerror = r.onblocked = () => { dbP = null; no(r.error || new Error('blocked')); };
}));
const dbDo = async (store, mode, f) => { const d = await db(); return new Promise((ok, no) => { const x = d.transaction(store, mode), q = f(x.objectStore(store)); x.oncomplete = () => ok(q && q.result); x.onerror = x.onabort = () => no(x.error); }); };
let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { if (T.some(t => /rec|dub/.test(t.state))) return save(); dbDo('s', 'readwrite', s => s.put(pack(), 'session')).catch(() => {}); }, 700); }
async function restore() {
  try {
    const o = await dbDo('s', 'readonly', s => s.get('session')); if (!o) return false;
    if (o.S.click === true) o.S.click = 'auto'; if (o.S.click === false) o.S.click = 'off'; // saved by the first version
    Object.assign(S, o.S); songName = o.n || ''; unpack(o); return true;
  } catch { return false; }
}
/* Saved songs can hold a lot of audio, so the list lives in a small index of its own. */
const mySongs = { list: [], binned: null };
const putIndex = () => dbDo('s', 'readwrite', s => s.put(mySongs.list, 'index'));
async function readSongs() { try { mySongs.list = (await dbDo('s', 'readonly', s => s.get('index'))) || []; } catch { mySongs.list = []; } drawSongs(); }
async function saveSong(name) {
  const o = pack(), n = (name || '').trim().slice(0, 60) || 'Untitled loop', same = mySongs.list.find(x => x.n === n), id = same ? same.id : 'song' + Date.now();
  o.n = songName = n; o.at = Date.now();
  try {
    await dbDo('songs', 'readwrite', s => s.put(o, id)); mySongs.list = [{ id, n, at: o.at, bpm: S.bpm, parts: T.filter(has).length }, ...mySongs.list.filter(x => x.id !== id)]; await putIndex();
    say(same ? `Saved over “${n}”` : `Saved “${n}”`, 3); drawSongs(); return true;
  } catch { say('This browser wouldn’t save the song', 4); return false; }
}
async function openMine(id) {
  const o = await dbDo('songs', 'readonly', s => s.get(id)); if (!o) return;
  await openSong({ bpm: o.S.bpm, swing: o.S.swing, key: o.S.key, mode: o.S.mode }); songName = o.n; unpack(o); for (const t of T) if (has(t)) t.starter = false;
  ui(); panel(); await ensure([...usedSounds(), ...Object.values(snd)]); dirty = 2; save();
}
async function dropSong(id) { const o = await dbDo('songs', 'readonly', s => s.get(id)), m = mySongs.list.find(x => x.id === id); mySongs.binned = { id, o, m }; await dbDo('songs', 'readwrite', s => s.delete(id)); mySongs.list = mySongs.list.filter(x => x.id !== id); await putIndex(); drawSongs(); }
async function undropSong() { const b = mySongs.binned; if (!b) return; await dbDo('songs', 'readwrite', s => s.put(b.o, b.id)); mySongs.list = [b.m, ...mySongs.list].sort((x, y) => y.at - x.at); mySongs.binned = null; await putIndex(); drawSongs(); }

/* ---------- share links: the loops travel inside the link itself ---------- */
const FXL = Object.keys(FXN), SNDL = Object.keys(SOUNDS).flatMap(i => Object.keys(SOUNDS[i])), MODES = ['loop', 'once', 'swap'];
const squash = async (u, C, how) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new C(how))).arrayBuffer());
const canShareLinks = () => !inApp() && typeof CompressionStream !== 'undefined';
async function shareLink() {
  const o = [1, songName, Math.round(S.bpm * 100), S.key, S.mode === 'maj' ? 1 : 0, Math.round(S.swing * 100), T.map(t => has(t) ? [t.len, Math.round(t.level * 100), Math.round(t.filter * 100), (t.gate ? 1 : 0) + (t.echo ? 2 : 0) + (t.space ? 4 : 0), MODES.indexOf(t.mode), t.order,
    t.layers.map(l => l.ev.filter(e => !e.buf && e.d != null).flatMap(e => [SNDL.indexOf(e.s), FXL.indexOf(e.fx), Math.round(e.t * 480), Math.round(e.d * 480), e.p, Math.round(e.v * 100)]))] : 0)];
  const u = await squash(new TextEncoder().encode(JSON.stringify(o)), CompressionStream, 'deflate-raw');
  return location.origin + location.pathname + '#s=' + btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/* A link can come from anyone, so every value is checked before use. */
async function readLink(code) {
  const u = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  if (u.length > 60000) throw new Error('too long'); const o = JSON.parse(new TextDecoder().decode(await squash(u, DecompressionStream, 'deflate-raw')));
  const num = (x, a, b) => { x = +x; if (!Number.isFinite(x)) throw new Error('bad value'); return clamp(x, a, b); }; if (o[0] !== 1 || !Array.isArray(o[6])) throw new Error('unknown');
  const song = { n: String(o[1] || '').slice(0, 60), bpm: num(o[2], 3000, 30000) / 100, key: Math.round(num(o[3], 0, 11)), mode: o[4] ? 'maj' : 'min', swing: num(o[5], 0, 100) / 100, T: [] };
  for (let i = 0; i < 5; i++) {
    const t = o[6][i]; if (!Array.isArray(t)) { song.T.push({ len: 0, level: .8, layers: [], order: 0 }); continue; }
    const len = num(t[0], 1, 64), f = num(t[3], 0, 7) | 0; song.T.push({ len, level: num(t[1], 0, 100) / 100, filter: num(t[2], -100, 100) / 100, gate: !!(f & 1), echo: !!(f & 2), space: !!(f & 4), mode: MODES[num(t[4], 0, 2) | 0], order: num(t[5], 0, 1e6), layers: t[6].slice(0, 40).map(l => {
      const ev = []; for (let k = 0; k + 5 < Math.min(l.length, 6000); k += 6) { const s = SNDL[num(l[k], 0, SNDL.length - 1) | 0]; ev.push({ i: instOf(s), s, fx: FXL[num(l[k + 1], 0, FXL.length - 1) | 0], t: num(l[k + 2], 0, len * 480 - 1) / 480, d: Math.max(.05, num(l[k + 3], 1, len * 480) / 480), p: num(l[k + 4], 0, 7) | 0, v: num(l[k + 5], 0, 100) / 100 }); } return ev; }) });
  }
  return song;
}
async function openLink() {
  const m = /^#s=([\w-]+)$/.exec(location.hash); if (!m || inApp()) return false;
  try {
    const o = await readLink(m[1]); if (T.some(t => has(t) && !t.starter)) { const n = songName || 'My loops'; await saveSong(`${n} (kept ${new Date().toLocaleDateString()})`); }
    await openSong(o); unpack(o); songName = o.n; history.replaceState(null, '', location.pathname); ui(); panel(); await ensure([...usedSounds(), ...Object.values(snd)]); dirty = 2; return true;
  } catch (e) { console.warn(e); say('That link is damaged, so the loops couldn’t be opened', 5); history.replaceState(null, '', location.pathname); return false; }
}

/* ---------- files ---------- */
let DL = null;
(async () => { try { DL = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch {} dirty = 2; if (typeof drawSongs === 'function') drawSongs(); })();
const canSave = () => !!DL || !inApp();
async function saveFile(name, blob) { // returns a line to show the player
  if (DL) { try { await DL.save({ filename: name, data: blob }); return 'Saved'; } catch (e) { return e.code === 'declined' ? '' : e.code === 'host_unavailable' ? 'This app can’t save files. Open the page in a browser to save.' : 'The file couldn’t be saved here.'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'Saved to your downloads';
}
const fileName = s => s.normalize('NFKD').replace(/[^\w .-]/g, '').replace(/\s+/g, ' ').trim() || 'loops';
function wav(chs, sr) {
  const n = chs[0].length, c = chs.length, b = new DataView(new ArrayBuffer(44 + n * c * 2)), w = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); b.setUint32(4, 36 + n * c * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, c, true); b.setUint32(24, sr, true); b.setUint32(28, sr * c * 2, true); b.setUint16(32, c * 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * c * 2, true);
  let o = 44; for (let i = 0; i < n; i++) for (let k = 0; k < c; k++, o += 2) b.setInt16(o, clamp(chs[k][i], -1, 1) * 32767, true); return new Uint8Array(b.buffer);
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function zip(files) { // stored, not compressed: audio barely shrinks
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  for (const f of files) {
    const name = enc.encode(f.name); let c = ~0; for (const x of f.data) c = CRC[(c ^ x) & 255] ^ (c >>> 8); c = ~c >>> 0;
    const h = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let o = 0; const u16 = x => { v.setUint16(o, x, true); o += 2; }, u32 = x => { v.setUint32(o, x, true); o += 4; }; u32(sig); if (extra) u16(20); u16(20); u16(0x800); u16(0); u16(0); u16(0x5A21); u32(c); u32(f.data.length); u32(f.data.length); u16(name.length); u16(0); if (extra) { u16(0); u16(0); u16(0); u32(0); u32(at); } return new Uint8Array(v.buffer); };
    parts.push(h(0x04034b50, false), name, f.data); dir.push(h(0x02014b50, true), name); at += 30 + name.length + f.data.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
/* One loop of a track, exactly as it sounds in the page. Two passes are rendered and the second kept, so tails wrap round. */
async function renderLoop(t) {
  const N = Math.round(t.len * spb() * SR), o = new OfflineAudioContext(2, N * 2, SR), R = makeRig(o, false), s = R.strip[t.i], sec = b => swung(b) * spb();
  setStrip(o, s, t, t.filter, t.echo ? .45 : 0); s.on.gain.value = 1;
  if (t.gate) for (let n = 0; n < t.len * 8; n++) s.chop.gain.setTargetAtTime(n % 2 ? 0 : 1, sec(n / 4), .004);
  const list = []; for (const L of t.layers) for (const e of L.ev) if (e.d != null) for (const k of [0, 1]) list.push([e, e.t + k * t.len]);
  list.sort((a, b) => a[1] - b[1]); for (const [e, b] of list) R.fire(e, sec(b), R.chain(s.chains, s.in, e.fx));
  const r = await o.startRendering(), ch = [0, 1].map(c => r.getChannelData(c).slice(N)); let m = 0; for (const c of ch) for (const v of c) m = Math.max(m, Math.abs(v)); if (m > .98) for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= .98 / m; return ch;
}
const GM = { kit: [36, 38, 39, 45, 42, 46, 70, 76], deep: [36, 38, 39, 45, 42, 46, 70, 56], hands: [64, 63, 62, 60, 70, 54, 75, 67] };
const vlq = n => { const o = [n & 127]; while (n >>= 7) o.unshift(n & 127 | 128); return o; };
function midi() {
  const chunk = (id, d) => [...id].map(c => c.charCodeAt(0)).concat([d.length >>> 24 & 255, d.length >>> 16 & 255, d.length >>> 8 & 255, d.length & 255], d), text = (k, s) => [0, 255, k, ...vlq(s.length), ...[...s].map(c => c.charCodeAt(0) & 127)];
  const us = Math.round(60e6 / S.bpm), trs = [[...text(3, fileName(songName || 'Loop school')), 0, 255, 81, 3, us >> 16 & 255, us >> 8 & 255, us & 255, 0, 255, 88, 4, 4, 2, 24, 8, 0, 255, 47, 0]];
  for (const t of T) {
    const ev = []; for (const L of t.layers) for (const e of L.ev) { if (e.buf || e.d == null) continue; const d = e.i === 'drums', ch = d ? 9 : t.i, a = Math.round(swung(e.t) * 480), z = a + Math.max(30, Math.round((d ? .2 : e.d) * 480) - 1); for (const n of d ? [(GM[e.s] || GM.kit)[e.p]] : padNotes(e.i, e.p)) ev.push([a, 1, 144 | ch, n, clamp(Math.round(e.v * 118), 1, 127)], [Math.min(z, t.len * 480), 0, 128 | ch, n, 0]); }
    if (!ev.length) continue; ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let p = 0; const d = text(3, `${t.i + 1} ${NAME[topInst(t)]}`); for (const [a, , ...b] of ev) { d.push(...vlq(a - p), ...b); p = a; } d.push(...vlq(Math.max(0, t.len * 480 - p)), 255, 47, 0); trs.push(d);
  }
  return Uint8Array.from([...chunk('MThd', [0, 1, 0, trs.length, 1, 224]), ...trs.flatMap(d => chunk('MTrk', d))]);
}
async function exportLoops() {
  const p = T.filter(has); if (!p.length) return 'There’s nothing to export yet'; await ensure(usedSounds());
  const n = fileName(songName || 'loops'), bpm = Math.round(S.bpm * 10) / 10, files = [];
  for (const t of p) { files.push({ name: `${n}/${t.i + 1} ${NAME[topInst(t)].toLowerCase()} ${bpm}bpm ${t.len / 4} bars.wav`, data: wav(await renderLoop(t), SR) }); await pause(); }
  if (p.some(t => t.layers.some(L => L.ev.some(e => !e.buf)))) files.push({ name: `${n}/${n} ${bpm}bpm.mid`, data: midi() });
  return saveFile(`${n} ${bpm}bpm loops.zip`, zip(files));
}

/* ---------- record the whole performance ---------- */
const take = { rec: null, dest: null, blob: null, ext: '', url: '' };
const canTake = typeof MediaRecorder !== 'undefined';
function startTake() {
  audio(); if (!canTake) return say('This browser can’t record audio');
  if (!take.dest) { take.dest = ctx.createMediaStreamDestination(); rig.out.connect(take.dest); }
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '', bits = [], r = take.rec = new MediaRecorder(take.dest.stream, type ? { mimeType: type, audioBitsPerSecond: 192000 } : {});
  r.ondataavailable = e => { if (e.data.size) bits.push(e.data); };
  r.onstop = () => { const m4 = /mp4/.test(r.mimeType); take.blob = new Blob(bits, { type: r.mimeType.split(';')[0] || 'audio/webm' }); take.ext = m4 ? 'm4a' : 'webm'; if (take.url) URL.revokeObjectURL(take.url); take.url = URL.createObjectURL(take.blob); take.rec = null; drawTake(); emit('take'); };
  r.start(); drawTake(); emit('takestart');
}
function stopTake() { if (take.rec && take.rec.state !== 'inactive') take.rec.stop(); }
