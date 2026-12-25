'use strict';
/* The screen: discs, pads, panels, sheets, drawing and start-up. */

const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const mqWide = matchMedia('(min-width:980px)'), wide = () => mqWide.matches;
const RED = '#ff4a3d', YEL = '#ffd23a', GRN = '#4be39a', INK = '#0f1550';
const COL = { drums: '#ffffff', bass: '#9fc3ff', chords: '#ffa6d4', lead: '#ffc583', mic: '#d6c4ff' };
const icon = (d, c = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" class="${c}">${d}</svg>`;
let tab = 'drums', sel = 0, ready = false;
const disc$ = i => $('#d' + i);

/* ---------- words on screen and for screen readers ---------- */
let msg = '', msgT = 0, liveT = 0, liveQ = [];
function speak(m) { liveQ.push(m); clearTimeout(liveT); liveT = setTimeout(() => { $('#live').textContent = [...new Set(liveQ)].slice(-4).join('. '); liveQ = []; }, 220); }
function say(m, s = 2.8) { msg = m; msgT = performance.now() + s * 1000; dirty = 1; speak(m); }
ears.push((k, d) => { const w = { recstart: 'recording', dubstart: 'overdubbing', play: 'playing', stop: 'stopped' }[k]; if (w && d.t) speak(`Track ${d.t.i + 1} ${w}`); });
function showTiming(o) { const a = Math.abs(o), e = $('#timing'); e.textContent = a < 28 ? 'Right on it' : `${Math.round(a)} ms ${o < 0 ? 'early' : 'late'}`; }
const buzz = n => { try { if (navigator.vibrate && !mic.on) navigator.vibrate(n); } catch {} };

/* ---------- the five tracks ---------- */
$('#tracks').innerHTML = T.map((t, i) => `<div class="tr"><button class="disc" id="d${i}"><canvas></canvas></button><span class="st" id="t${i}" aria-hidden="true">Empty</span><button class="stop" id="s${i}" aria-label="Stop track ${i + 1}. Hold to clear">${icon('<rect x="3" y="3" width="18" height="18" rx="3"/>', 'solid')}</button><div class="fader" id="f${i}"></div><button class="edit" id="e${i}" aria-label="Edit track ${i + 1}">Edit</button></div>`).join('');
function wireFader(f, t) {
  f.innerHTML = '<i></i><b></b>'; Object.entries({ role: 'slider', tabindex: 0, 'aria-label': `Track ${t.i + 1} level`, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-orientation': 'vertical' }).forEach(([k, v]) => f.setAttribute(k, v));
  let y0 = null, v0; const end = () => { if (y0 != null) { y0 = null; emit('level', { t }); save(); } };
  f.onpointerdown = e => { f.setPointerCapture(e.pointerId); y0 = e.clientY; v0 = t.level; }; f.onpointermove = e => { if (y0 != null) setLevel(t, v0 + (y0 - e.clientY) / (f.clientHeight * 1.1)); }; f.onpointerup = f.onpointercancel = end;
  f.onkeydown = e => { const d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05, PageUp: .2, PageDown: -.2 }[e.key]; if (d) { e.preventDefault(); setLevel(t, t.level + d); emit('level', { t }); save(); } };
  fader(t, f);
}
function fader(t, el) { for (const f of el ? [el] : [$('#f' + t.i), $('#m' + t.i)]) { if (!f || !f.firstChild) continue; const p = Math.round(t.level * 100); f.firstChild.style.height = p + '%'; f.lastChild.textContent = p; f.lastChild.style.color = p < 24 || !has(t) ? '#fff' : INK; f.setAttribute('aria-valuenow', p); f.style.setProperty('--k', has(t) ? COL[topInst(t)] : '#ffffff38'); } }
function setLevel(t, v) { t.level = clamp(v, 0, 1); knobs(t); if (/rec|dub/.test(t.state)) liveLevel(t); fader(t); }
T.forEach((t, i) => {
  const d = disc$(i), s = $('#s' + i), touch = e => e.pointerType === 'touch' && buzz(12); let h = 0; const up = () => { clearTimeout(h); s.classList.remove('hold'); };
  d.onpointerdown = e => { e.preventDefault(); touch(e); quit(); withLag(e, () => press(t)); }; d.onclick = e => { if (e.detail === 0) { quit(); press(t); } };
  s.onpointerdown = e => { e.preventDefault(); touch(e); quit(); withLag(e, () => stopT(t)); if (t.state === 'empty') return; s.classList.add('hold'); h = setTimeout(() => { up(); touch(e); clearT(t); }, 1050); }; s.onpointerup = s.onpointerleave = s.onpointercancel = up;
  s.onclick = e => { if (e.detail === 0) { quit(); stopT(t); } }; s.onkeydown = e => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); clearT(t); } };
  wireFader($('#f' + i), t); $('#e' + i).onclick = () => tab === 'edit' && sel === i && !perf ? show(inst) : edit(i);
});
addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.disc,.stop,.pads,.fader,#xy,#timePad')) e.preventDefault(); });

/* ---------- tabs ---------- */
const TABS = { ...NAME, mix: 'Mix', fx: 'FX' };
function drawTabs() {
  const on = tab === 'edit' && !wide() ? 'mix' : tab, list = tab === 'edit' && wide() ? { ...TABS, edit: `Track ${sel + 1}` } : TABS;
  $('#tabs').innerHTML = Object.entries(list).map(([k, v]) => `<button role="tab" id="tab-${k}" data-t="${k}" aria-controls="panel" aria-selected="${on === k}" tabindex="${on === k ? 0 : -1}">${v}</button>`).join('');
  $('#panel').setAttribute('aria-labelledby', 'tab-' + on); $('#play').style.setProperty('--c', COL[tab] || '#fff'); $$('.tr .edit').forEach((b, i) => b.setAttribute('aria-pressed', tab === 'edit' && sel === i));
}
function show(i) { tab = inst = i; if (i !== 'mic') ensure([snd[i]]).then(() => { dirty = 1; }); drawTabs(); panel(); }
function openTab(k) { if (NAME[k]) return show(k); tab = k; drawTabs(); panel(); }
function edit(i) { sel = i; tab = 'edit'; drawTabs(); panel(); emit('edit', { t: T[i] }); }
$('#tabs').onclick = e => { const k = e.target.closest('[data-t]')?.dataset.t; if (k && k !== 'edit') { if (perf) quit(); openTab(k); } };
$('#tabs').onkeydown = e => { const l = $$('#tabs button').filter(b => b.offsetWidth), i = l.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (i < 0 || !d) return; e.preventDefault(); const k = l[mod(i + d, l.length)].dataset.t; if (k !== 'edit') openTab(k); $('#tab-' + k).focus(); };

/* ---------- panels ---------- */
const KEYS = 'asdfghjk'; let guide = null, laneP = null, fitNow = '';
function setLen(t, n) { t.bars = n; if (tab === 'edit') panel(); emit('len', { t }); save(); }
function setFx(v) { inFx = v; const s = $('#sFx'); if (s) s.value = v; if (mic.on) hearMic(); emit('infx'); }
function panel() {
  const p = $('#panel'); guide = laneP = null; fitNow = '';
  if (tab === 'mix' && wide()) return show(inst);
  if (tab === 'mix') { p.innerHTML = `<div class="mix">${T.map((t, i) => `<div data-n="${i + 1}"><div class="fader" id="m${i}"></div><button class="edit" id="me${i}" aria-label="Edit track ${i + 1}">Edit</button></div>`).join('')}</div>`; T.forEach((t, i) => { wireFader($('#m' + i), t); $('#me' + i).onclick = () => edit(i); }); return; }
  if (tab === 'edit') return editPanel(p, T[sel]);
  if (tab === 'fx') return fxPanel(p);
  const fx = `<select id="sFx" aria-label="Input FX">${Object.entries(FXN).map(([k, v]) => `<option value="${k}"${k === inFx ? ' selected' : ''}>${k === 'dry' ? v : 'Input FX: ' + v}</option>`).join('')}</select>`;
  if (inst === 'mic') micPanel(p, fx);
  else {
    const s = step(), g = s && s.guide && s.guide.i === inst && !CO.won ? s.guide : null, nm = padNames(inst, snd[inst]); guide = g;
    p.innerHTML = `<div class="tools"><select id="sSnd" aria-label="${NAME[inst]} sound">${Object.entries(SOUNDS[inst]).map(([k, v]) => `<option value="${k}"${k === snd[inst] ? ' selected' : ''}>${v}</option>`).join('')}</select>${fx}</div>` + (g ? lane(g, nm) : '')
      + `<div class="pads" role="group" aria-label="${NAME[inst]} pads">${nm.map((n, i) => `<button data-p="${i}">${n}<kbd aria-hidden="true">${KEYS[i].toUpperCase()}</kbd></button>`).join('')}</div>`;
    laneP = $('.lane b', p); $('#sSnd').onchange = e => { snd[inst] = e.target.value; ensure([snd[inst]]); panel(); save(); };
  }
  $('#sFx').onchange = e => setFx(e.target.value);
}
/* What to play and when. Drums get a row per pad, like a step grid; tuned parts get named blocks. */
function lane(g, nm) {
  const w = $('#panel').clientWidth || 340, grid = Array.from({ length: g.len }, (_, b) => b && (g.len < 12 || b % 4 === 0) ? `<i style="left:${b / g.len * 100}%"></i>` : '').join(''), at1 = (t, len) => `left:calc(${t / g.len * 100}% + 1px);width:calc(${len / g.len * 100}% - 2px)`;
  const gap = g.n.map(([t], k) => { const later = g.n.filter((n, j) => j !== k && n[0] > t + E && (g.i !== 'drums' || n[1] === g.n[k][1])).map(n => n[0]); return (later.length ? Math.min(...later) : g.len) - t; }), soft = v => v < .6 ? ';opacity:.55' : '';
  if (g.i === 'drums') {
    const rows = [...new Set(g.n.map(n => n[1]))].sort((a, b) => a - b);
    return `<div class="lane rows" role="img" aria-label="${esc(rows.map(r => `${nm[r]} on beat ${g.n.filter(n => n[1] === r).map(n => +(n[0] + 1).toFixed(2)).join(', ')}`).join('. '))}">${rows.map(r => `<em>${nm[r]}</em><div>${grid}${g.n.map(([t, q, , v = .9], k) => q === r ? `<span style="${at1(t, Math.min(gap[k], .5))}${soft(v)}"></span>` : '').join('')}</div>`).join('')}<u><b hidden></b></u></div>`;
  }
  return `<div class="lane" role="img" aria-label="${esc(g.n.map(([t, q]) => `${nm[q]} on beat ${+(t + 1).toFixed(2)}`).join(', '))}">${grid}${g.n.map(([t, q, d = .25, v = .9], k) => { const len = Math.max(.2, Math.min(d, gap[k])); return `<span style="${at1(t, len)}${soft(v)}">${len / g.len * w > nm[q].length * 8 + 6 ? nm[q] : ''}</span>`; }).join('')}<b hidden></b></div>`;
}
function editPanel(p, t) {
  const now1 = has(t) ? ` It’s ${bars(t.len / 4)} long now.` : '', seg = (l, on) => `<div class="seg">${l.map(([id, v, a]) => `<button id="${id}" aria-pressed="${on === v}">${a}</button>`).join('')}</div>`;
  p.innerHTML = `<div class="ed"><div class="r"><span>Length</span>${seg([0, 1, 2, 4, 8].map(n => ['len' + n, n, n || 'Auto']), t.bars)}</div>
    <div class="r"><span>Plays</span>${seg([['mode-loop', 'loop', 'Loop'], ['mode-once', 'once', 'Once'], ['mode-swap', 'swap', 'Swap']], t.mode)}</div>
    <div class="r"><span>Filter</span><input type="range" id="xFil" aria-label="Filter: left cuts highs, right cuts lows" min="-1" max="1" step="0.01" value="${t.filter}"></div>
    <div class="r"><span>Effects</span><div class="seg">${[['gate', 'Stutter'], ['echo', 'Echo'], ['space', 'Space']].map(([k, n]) => `<button data-x="${k}" aria-pressed="${t[k]}">${n}</button>`).join('')}</div></div></div>
    <div class="ends"><button id="xClr"${t.state === 'empty' ? ' disabled' : ''}>Clear track ${t.i + 1}</button><button id="xBack">Done</button></div><p class="sr">Track ${t.i + 1}.${now1}</p>`;
  for (const n of [0, 1, 2, 4, 8]) $('#len' + n).onclick = () => { setLen(t, n); if (has(t)) say(`Next time you record track ${t.i + 1}, it will be ${n ? bars(n) : 'as long as you play'}`, 4); };
  for (const m of ['loop', 'once', 'swap']) $('#mode-' + m).onclick = () => { setMode(t, m); if (m === 'once') say(`Track ${t.i + 1} will play through once each time you press it`, 4); panel(); };
  const x = $('#xFil'); x.oninput = () => { let v = +x.value; if (Math.abs(v) < .05) v = 0; t.filter = v; knobs(t); emit('filter', { t }); }; x.onchange = save; x.ondblclick = () => { x.value = 0; t.filter = 0; knobs(t); save(); };
  $$('[data-x]', p).forEach(b => { b.onclick = () => { audio(); const k = b.dataset.x; t[k] = !t[k]; b.setAttribute('aria-pressed', t[k]); knobs(t); emit('fx', { t }); save(); }; });
  $('#xClr').onclick = () => { clearT(t); panel(); }; $('#xBack').onclick = () => openTab(wide() ? inst : 'mix');
}
function micPanel(p, fx) {
  p.innerHTML = `<div class="tools">${fx}</div><div class="mic">${mic.on ? `<div class="meter"><i id="lvl"></i></div><p>The mic is live. Press a disc to record it like any other part.</p><div class="acts"><button class="sg" id="mHear" aria-pressed="${mic.hear}">Hear myself</button><button id="mLine">Line up the mic</button><button id="mOff">Turn off</button></div>`
    : `<p>${mic.err || 'Sing, beatbox or play an instrument. Wear headphones, or the mic will record your loops as well.'}</p><button id="mOn" class="big">Turn the mic on</button>`}</div>`;
  if (!mic.on) { $('#mOn').onclick = () => micOn(); return; }
  $('#mHear').onclick = e => { mic.hear = !mic.hear; e.target.setAttribute('aria-pressed', mic.hear); hearMic(); if (mic.hear) say('Use headphones with this on, or it will howl', 4); }; $('#mOff').onclick = micOff;
  $('#mLine').onclick = async e => { const b = e.target; stopAll(true); b.disabled = true; b.textContent = 'Listening'; const r = await measureTrip(); if (r.err) say(r.err, 7); else { say(`Lined up. Sound takes ${r.ms} ms to go out and come back`, 5); emit('lined'); } ui(); panel(); };
}
/* FX pad */
function fxPanel(p) {
  p.innerHTML = `<div class="fxr"><div class="seg" role="group" aria-label="Which tracks to affect">${[-1, 0, 1, 2, 3, 4].map(n => `<button data-to="${n}" aria-pressed="${fxp.to === n}">${n < 0 ? 'All' : n + 1}</button>`).join('')}</div><button id="fxHold" class="sg" aria-pressed="${fxp.latch}">Hold</button></div>
    <div id="xy" tabindex="0" role="group" aria-label="FX pad. Arrow keys move, Escape lets go"><span class="n">Echo</span><span class="s">Repeat</span><span class="w">Muffle</span><span class="e">Thin</span><div id="puck"></div></div>`;
  $$('[data-to]', p).forEach(b => { b.onclick = () => { const x = pk.x, y = pk.y; padTo(0, 0); fxp.to = +b.dataset.to; padTo(x, y); $$('[data-to]', p).forEach(o => o.setAttribute('aria-pressed', o === b)); }; });
  $('#fxHold').onclick = e => { fxp.latch = !fxp.latch; e.target.setAttribute('aria-pressed', fxp.latch); if (!fxp.latch) padTo(0, 0); };
  const xy = $('#xy'); let id = null; const go = e => { const r = xy.getBoundingClientRect(); padTo(clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp(1 - (e.clientY - r.top) / r.height * 2, -1, 1)); };
  xy.onpointerdown = e => { e.preventDefault(); xy.focus({ preventScroll: true }); audio(); if (perf) quit(); id = e.pointerId; xy.setPointerCapture(id); go(e); }; xy.onpointermove = e => { if (e.pointerId === id) go(e); };
  xy.onpointerup = xy.onpointercancel = e => { if (e.pointerId !== id) return; id = null; if (!fxp.latch) padTo(0, 0); };
  xy.onkeydown = e => { const m = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, .2], ArrowDown: [0, -.2] }[e.key]; if (m) { e.preventDefault(); padTo(clamp(pk.x + m[0], -1, 1), clamp(pk.y + m[1], -1, 1)); } if (e.key === 'Escape') padTo(0, 0); }; puck();
}
const pk = { x: 0, y: 0 };
function puck() { const e = $('#puck'), b = $('#xy'); if (!e) return; const w = b.clientWidth / 2 - 24, h = b.clientHeight / 2 - 24; e.style.transform = `translate(${pk.x * w}px,${-pk.y * h}px)`; b.classList.toggle('on', !!(pk.x || pk.y)); }
function padTo(x, y) { pk.x = x; pk.y = y; puck(); setPad(x, y); if (run) { const n = rollLen(fxp.y ? y : 0); if (n && x * x + y * y > .04) $('#timing').textContent = `Repeat ${n < 1 ? '1/' + 1 / n : 1} beat`; } }

/* pads: any number of fingers, and slides between notes on bass and lead */
const held = new Map();
const padOn = (b, e) => { b.classList.add('on'); held.set(e.pointerId, { b, off: withLag(e, () => hit(inst, +b.dataset.p)) }); };
const padOff = e => { const h = held.get(e.pointerId); if (!h) return; held.delete(e.pointerId); h.b.classList.remove('on'); withLag(e, h.off); };
$('#panel').addEventListener('pointerdown', e => { const b = e.target.closest('[data-p]'); if (!b || e.button) return; e.preventDefault(); if (perf) quit(); if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); padOff(e); padOn(b, e); });
addEventListener('pointermove', e => { const h = held.get(e.pointerId); if (!h || !/bass|lead/.test(inst)) return; const el = document.elementFromPoint(e.clientX, e.clientY), b = el && el.closest('[data-p]'); if (b && b !== h.b) { padOff(e); padOn(b, e); } });
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, padOff);
$('#panel').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b && e.detail === 0) { const off = hit(inst, +b.dataset.p); flash(inst, +b.dataset.p, 150); setTimeout(off, 300); } });
function flash(i, p, ms) { if (tab !== i) return; const b = $(`#panel [data-p="${p}"]`); if (b) { b.classList.add('on'); setTimeout(() => b.classList.remove('on'), ms); } }
/* mark the bass and lead notes that belong to the chord sounding now */
function fits(b) {
  if (!/bass|lead/.test(tab)) return; let pc = null;
  if (run) for (const t of T) if (sounding(t) && t.len) for (const L1 of t.layers) for (const e of L1.ev) if (e.i === 'chords' && e.d != null && mod(b - t.anchor - e.t, t.len) < e.d + .1) pc = padNotes('chords', e.p).map(n => mod(n, 12));
  const k = pc ? [0, 1, 2, 3, 4, 5, 6, 7].filter(p => pc.includes(mod(padNotes(tab, p)[0], 12))).join('') : ''; if (k === fitNow) return; fitNow = k; $$('#panel [data-p]').forEach((x, i) => x.classList.toggle('fit', k.includes(i)));
}

/* ---------- lists and sheets ---------- */
const row = (a, em, n, d, cls = '', extra = '') => `<li class="${cls}"><button data-a="${a}">${em}<span><b>${n}</b><small>${d}</small></span></button>${extra}</li>`;
const DOT = '<em class="dot"></em>';
function drawLessons() {
  $('#lessons').innerHTML = LESSONS.map((l, i) => row('lesson:' + l.id, `<em>${done.includes(l.id) ? icon('<path d="m4 12 6 6L20 6"/>') : i + 1}</em>`, l.n, l.d, done.includes(l.id) ? 'done' : '')).join('');
  $('#builds').innerHTML = SETS.map((s, i) => row('build:' + i, done.includes('build' + i) ? `<em>${icon('<path d="m4 12 6 6L20 6"/>')}</em>` : DOT, s.n, `${s.d}. ${Math.round(s.bpm)} BPM`, done.includes('build' + i) ? 'done' : '')).join('');
  $('#plans').innerHTML = Object.entries(PLANS).map(([k, p]) => row('plan:' + k, DOT, p.n, p.d)).join('');
}
let armed = '';
function drawSongs() {
  $('#starters').innerHTML = SETS.map((s, i) => row('set:' + i, DOT, s.n, armed === 'set:' + i ? 'This replaces your loops. Press again to load it' : s.d, '', `<button class="pill" data-a="build:${i}" aria-label="Build it: ${s.n}">Build it</button>`)).join('');
  const l = mySongs.list, b = mySongs.binned; $('#saved').hidden = !l.length && !b;
  $('#songs').innerHTML = (b ? `<li><span style="flex:1">Deleted “${esc(b.m.n)}”</span><button class="pill" data-a="undrop">Undo</button></li>` : '') + l.map(s => row('mine:' + s.id, DOT, esc(s.n), armed === 'mine:' + s.id ? 'This replaces the loops on the discs. Press again to open it' : `${Math.round(s.bpm)} BPM, ${s.parts} track${s.parts === 1 ? '' : 's'}, ${new Date(s.at).toLocaleDateString()}`, '', `<button data-a="drop:${s.id}" aria-label="Delete ${esc(s.n)}">${icon('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>')}</button>`)).join('');
  const any = T.some(has); $('#bShare').hidden = !canShareLinks(); $('#bExport').hidden = !canSave(); $('#bRec').hidden = !canTake; for (const id of ['bShare', 'bExport', 'bPlans']) $('#' + id).disabled = !any; if (document.activeElement !== $('#songN')) $('#songN').value = songName;
}
/* loading something over loops the player made takes a second press */
function sure(a, go) { if (T.some(t => has(t) && !t.starter) && armed !== a) { armed = a; drawSongs(); setTimeout(() => { if (armed === a) { armed = ''; drawSongs(); } }, 4500); return; } armed = ''; go(); }
Object.assign(ACT, {
  set: n => sure('set:' + n, async () => { closeSheets(); quit(); song = null; await loadSet(+n); CO.m = 'free'; tip.at = 0; tip.key = ''; startAll(); drawCoach(); drawSongs(); }),
  mine: id => sure('mine:' + id, async () => { closeSheets(); quit(); song = null; await openMine(id); home(); drawSongs(); }), drop: id => dropSong(id), undrop: () => undropSong(),
});
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); if (e.target.closest('[data-close]') || (e.target.tagName === 'DIALOG' && e.target.open)) e.target.closest('dialog').close(); });
const openSheet = id => { if (wide() && id === 'dSongs') { $('#boxSongs').scrollIntoView({ block: 'start' }); $('#songN').focus({ preventScroll: true }); return; } drawSongs(); const d = $('#' + id); if (!d.open) d.showModal(); };
const closeSheets = () => $$('dialog').forEach(d => d.open && d.close());
function place() { // lessons and songs sit in the page on a wide screen, and in sheets on a phone
  for (const [box, homeEl, sheet] of [['#boxLessons', '#homeLessons', '#dLessons'], ['#boxSongs', '#homeSongs', '#dSongs']]) (wide() ? $(homeEl) : $(sheet + ' .bd')).append($(box));
  closeSheets(); if (tab === 'mix' && wide()) show(inst); else { drawTabs(); panel(); } dirty = 2;
}
mqWide.addEventListener('change', place);
$('#bLessons').onclick = () => openSheet('dLessons'); $('#bSongs').onclick = () => openSheet('dSongs'); $('#bPlans').onclick = () => openSheet('dPlans'); $('#bSet').onclick = $('#bBpm').onclick = () => { ui(); openSheet('dSet'); };
$('#saveF').onsubmit = async e => { e.preventDefault(); if (!T.some(has)) return fileMsg('Record something first'); const ok = await saveSong($('#songN').value); if (ok) fileMsg(`Saved “${songName}” on this device`); $('#songN').blur(); };
const fileMsg = m => { $('#fileMsg').textContent = m; };
$('#bShare').onclick = async () => {
  songName = $('#songN').value.trim().slice(0, 60) || songName; const mics = T.some(t => t.layers.some(l => l.ev.some(e => e.buf))), url = await shareLink(), note = mics ? ' Mic loops can’t travel in a link, so those tracks were left out.' : '';
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: songName || 'Loop school', text: 'Loops I made. Open them, press Start all, and add your own.', url }); fileMsg('Shared.' + note); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); fileMsg('Link copied.' + note); } catch { $('#fileMsg').innerHTML = `<label>Copy this link <input readonly value="${esc(url)}"></label>`; $('#fileMsg input').select(); }
};
$('#bExport').onclick = async e => { const b = e.currentTarget; b.disabled = true; songName = $('#songN').value.trim().slice(0, 60) || songName; fileMsg('Rendering your loops'); try { fileMsg(await exportLoops()); } catch (x) { console.error(x); fileMsg('Something went wrong while rendering. Try again.'); } b.disabled = false; };
$('#bRec').onclick = () => take.rec ? stopTake() : startTake();
function drawTake() {
  const on = !!take.rec, b = $('#bRec'); b.setAttribute('aria-pressed', on); b.firstChild.textContent = on ? 'Stop recording' : 'Record song'; const rb = $('.recb'); if (rb) { rb.setAttribute('aria-pressed', on); rb.textContent = on ? 'Recording' : 'Record it'; }
  const html = take.url && !on ? `<div class="take"><audio controls src="${take.url}"></audio><button data-a="keep"${canSave() ? '' : ' hidden'}>Save</button>${shareable() ? '<button data-a="send">Send</button>' : ''}</div>` : ''; for (const id of ['takeBox', 'resT']) { const x = $('#' + id); if (x && x.dataset.u !== html) { x.dataset.u = html; x.innerHTML = html; } }
}
const takeFile = () => new File([take.blob], `${fileName(songName || 'my loop song')}.${take.ext}`, { type: take.blob.type }), shareable = () => { try { return !inApp() && !!take.blob && !!navigator.canShare && navigator.canShare({ files: [takeFile()] }); } catch { return false; } };
Object.assign(ACT, { keep: async () => { const m = await saveFile(takeFile().name, take.blob); if (m) { fileMsg(m); say(m, 4); } }, send: () => navigator.share({ files: [takeFile()] }).catch(() => {}) });

/* ---------- settings ---------- */
function ui() {
  $('#bBpm b').textContent = Math.round(S.bpm); $('#bBpm').setAttribute('aria-label', `${Math.round(S.bpm)} BPM. Change tempo and key`); $('#bClick').dataset.v = S.click; $('#bClick small').textContent = S.click; $('#bClick').setAttribute('aria-label', `Click ${S.click}`); T.forEach(t => fader(t));
  $('#sBpm').value = S.bpm; $('#oBpm').textContent = Math.round(S.bpm); $('#sSwing').value = Math.round(S.swing * 100); $('#oSwing').textContent = Math.round(S.swing * 100); $('#sKey').value = S.key; $('#sMode').value = S.mode; $('#sClick').value = S.click; $('#sSnap').value = S.snap; $('#sAfter').value = S.after; $('#sLand').value = S.land;
  $('#sMic').value = S.mic; $('#oMic').textContent = S.mic; $('#sTips').checked = S.tips; $('#tapNow').textContent = S.tap ? `Taps are being moved ${Math.abs(S.tap)} ms ${S.tap > 0 ? 'earlier' : 'later'}.` : ''; $('#tripNow').textContent = S.trip ? `Lined up at ${Math.round(S.trip * 1000)} ms. Use the slider only if voice loops still sound off.` : 'For the best result, open Mic and press Line up the mic.'; dirty = 2;
}
$('#sKey').innerHTML = ['C', 'C# / Db', 'D', 'D# / Eb', 'E', 'F', 'F# / Gb', 'G', 'G# / Ab', 'A', 'A# / Bb', 'B'].map((n, i) => `<option value="${i}">${n}</option>`).join('');
$('#sBpm').oninput = e => setBpm(+e.target.value); $('#sSwing').oninput = e => { S.swing = e.target.value / 100; $('#oSwing').textContent = e.target.value; save(); }; $('#sKey').onchange = $('#sMode').onchange = () => useKey(+$('#sKey').value, $('#sMode').value);
for (const [id, k, f] of [['#sClick', 'click', String], ['#sSnap', 'snap', Number], ['#sAfter', 'after', String], ['#sLand', 'land', String]]) $(id).onchange = e => { S[k] = f(e.target.value); ui(); save(); };
$('#sMic').oninput = e => { S.mic = +e.target.value; $('#oMic').textContent = S.mic; save(); }; $('#sTips').onchange = e => { S.tips = e.target.checked; tip.at = 0; drawCoach(); save(); };
$('#bWipe').onclick = () => { stopAll(true); T.forEach(t => clearT(t)); songName = ''; say('All five tracks cleared. Undo brings them back one at a time', 4); closeSheets(); if (CO.m !== 'lesson') { CO.m = 'free'; tip.key = ''; drawCoach(); } };
let taps = []; $('#bTap').onpointerdown = () => { const n = performance.now(); taps = taps.filter(t => n - t < 2400); taps.push(n); if (taps.length > 2) setBpm(Math.round(60000 * (taps.length - 1) / (n - taps[0]))); };
$('#bAll').onclick = () => { quit(); const busy = run && T.some(t => /play|rec|dub|count|wait/.test(t.state) || t.pend); if (busy || (run && !T.some(has)) || T.some(t => t.state === 'armed')) stopAll(); else startAll(); };
$('#bClick').onclick = () => { S.click = { auto: 'on', on: 'off', off: 'auto' }[S.click]; ui(); save(); say({ auto: 'Click plays until a loop is running', on: 'Click plays all the time', off: T.some(has) || run ? 'Click off' : 'Click off: your first loop will set the tempo' }[S.click], 3.5); };
$('#bUndo').onclick = () => { quit(); undo(); }; $('#bRedo').onclick = () => { quit(); redo(); };
let installer = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; $('#fInstall').hidden = false; }); $('#bInstall').onclick = async () => { if (!installer) return; installer.prompt(); await installer.userChoice; installer = null; $('#fInstall').hidden = true; };

/* timing check: how far from the click do this person's taps land on this device? */
const tc = { on: false, at: 0, off: [] };
$('#bTime').onclick = () => { closeSheets(); stopAll(true); tc.on = false; tc.off = []; $('#timeDots').innerHTML = ''; $('#timePad').textContent = 'Start the clicks'; $('#timeZero').hidden = !S.tap; openSheet('dTime'); };
const TICK = .6, TICKS = 10;
$('#timePad').onpointerdown = e => { e.preventDefault(); audio(); if (!tc.on) return; $('#timePad').classList.add('on'); setTimeout(() => $('#timePad').classList.remove('on'), 90); const x = (withLag(e, tapT) - lat() - tc.at) / TICK, o = (x - Math.round(x)) * TICK * 1000; if (x > -.4) { tc.off.push(o); $('#timeDots').innerHTML += `<i style="left:${clamp(50 + o / 5, 3, 97)}%"></i>`; } };
$('#timePad').onclick = () => { if (tc.on || !BUF.click) return; audio(); tc.on = true; tc.off = []; tc.at = now() + .8; $('#timeDots').innerHTML = ''; $('#timePad').textContent = 'Tap with each click'; for (let i = 0; i < TICKS; i++) rig.fire({ i: 'click', s: 'click', p: 0, v: 1 }, tc.at + i * TICK, rig.master); setTimeout(endTime, (.8 + TICKS * TICK + .1) * 1000); };
function endTime() {
  if (!tc.on || !$('#dTime').open) { tc.on = false; return; } tc.on = false; const o = tc.off.slice(2).sort((a, b) => a - b); $('#timePad').textContent = 'Try again';
  if (o.length < 5) { $('#timeP').textContent = 'That wasn’t enough taps to measure. Try again, one tap for each click.'; return; }
  const m = Math.round(o[o.length >> 1]), spread = o[Math.floor(o.length * .8)] - o[Math.floor(o.length * .2)]; if (spread > 130) { $('#timeP').textContent = 'Those taps were too spread out to measure. Try again with one finger.'; return; }
  S.tap = Math.abs(m) < 8 ? 0 : clamp(m, -120, 260); $('#timeP').textContent = S.tap ? `Your taps land about ${Math.abs(m)} ms ${m > 0 ? 'after' : 'before'} the click on this device. Loop school now allows for that.` : 'Your taps land right on the click. Nothing to correct.'; $('#timeZero').hidden = !S.tap; save(); ui();
}
$('#timeZero').onclick = () => { S.tap = 0; $('#timeZero').hidden = true; $('#timeP').textContent = 'No correction is being used.'; $('#timeDots').innerHTML = ''; save(); ui(); };

/* ---------- keyboard ---------- */
const down = {};
addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || $$('dialog').some(d => d.open) || /SELECT|INPUT|AUDIO/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), n = e.code.startsWith('Digit') ? +e.code[5] - 1 : -1;
  if (n >= 0 && n < 5) { quit(); tapEl($((e.shiftKey ? '#s' : '#d') + n)); withLag(e, () => e.shiftKey ? stopT(T[n]) : press(T[n])); }
  else if (k === ' ' && !/BUTTON/.test(e.target.tagName)) { e.preventDefault(); $('#bAll').click(); } else if (k === 'z') { quit(); if (e.shiftKey) redo(); else undo(); }
  else { const p = KEYS.indexOf(k); if (p >= 0 && inst !== 'mic' && !e.shiftKey) { if (perf) quit(); down[k] = withLag(e, () => hit(inst, p)); const b = $(`#panel [data-p="${p}"]`); if (b) b.classList.add('on'); } }
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (down[k]) { withLag(e, down[k]); delete down[k]; const b = $(`#panel [data-p="${KEYS.indexOf(k)}"]`); if (b) b.classList.remove('on'); } });
for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => { if (ctx && ctx.state !== 'running') ctx.resume(); }, true);
document.addEventListener('visibilitychange', () => { LOOK = document.hidden ? 1.6 : .12; if (!document.hidden && ctx && run) { ctx.resume(); stayAwake(true); } });

/* ---------- drawing ---------- */
const cv = T.map((t, i) => { const c = $(`#d${i} canvas`); return { c, g: c.getContext('2d'), s: 0 }; });
const dpr = () => Math.min(3, devicePixelRatio || 1);
const resize = () => { for (const v of cv) { v.s = v.c.clientWidth; v.c.width = v.c.height = Math.round(v.s * dpr()); } puck(); dirty = 2; };
const ro = new ResizeObserver(resize); ro.observe($('#tracks'));
const LANE = [.8, .71, .71, .76, .55, .51, .47, .62], SIZE = [.062, .052, .052, .05, .03, .036, .026, .034];
function drawDisc(t, v, b) {
  const { g, s } = v, c = s / 2, R = c - 1, st = t.state, act = /play|dub|rec/.test(st); if (!s) return;
  g.setTransform(dpr(), 0, 0, dpr(), 0, 0); g.clearRect(0, 0, s, s);
  const arc = (r, a, z, w, col) => { g.beginPath(); g.arc(c, c, r, a - TAU / 4, z - TAU / 4); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }, dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }, lw = Math.max(4, s * .062), rr = R - lw / 2;
  dot(c, c, R, '#0f1658');
  const p = b - t.start, len = st === 'rec' ? (t.bars ? t.bars * 4 : Math.max(4, Math.ceil((p + .001) / 4) * 4)) : t.len, pos = st === 'rec' ? Math.max(0, p) : t.len ? mod((run ? b : 0) - t.anchor, t.len) : 0, blink = st === 'armed' ? performance.now() % 700 < 350 : mod(b, 1) < .5;
  arc(rr, 0, TAU, lw, '#ffffff30');
  if (st === 'rec') { arc(rr, 0, TAU, lw, '#ff4a3d66'); arc(rr, 0, Math.min(1, pos / len) * TAU, lw, RED); } else if (/wait|count|armed/.test(st)) { if (blink) arc(rr, 0, TAU, lw, RED); } else if (st === 'dub') arc(rr, 0, TAU, lw, YEL); else if (st === 'play') { if (!t.pend || blink) arc(rr, 0, TAU, lw, GRN); } else if (st === 'stop') arc(rr, 0, TAU, lw, t.pend && blink ? GRN : '#ffffff8c');
  if (len) {
    for (let i = 0; i < len; i += len > 16 ? 4 : 1) { const a = i / len * TAU - TAU / 4, r1 = R - lw - 2, r2 = r1 - (i % 4 ? s * .018 : s * .05); g.beginPath(); g.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.lineTo(c + Math.cos(a) * r2, c + Math.sin(a) * r2); g.lineWidth = i % 4 ? 1 : Math.max(1.5, s * .014); g.strokeStyle = '#ffffff90'; g.stroke(); }
    const dim = st === 'stop' && run ? .45 : 1;
    for (const L1 of st === 'rec' ? [t.layer] : t.layers) for (const e of L1.ev) {
      const a = e.t / len * TAU, since = mod(pos - e.t, len), live = act && run && since < (e.i === 'drums' ? .3 : Math.max(.2, e.d || 9)); g.globalAlpha = live ? 1 : .78 * dim; const col = st === 'dub' && L1 === t.layer ? YEL : COL[e.i];
      if (e.i === 'drums') { const r = LANE[e.p] * R * .94; dot(c + Math.sin(a) * r, c - Math.cos(a) * r, Math.max(1.3, SIZE[e.p] * R * (.72 + .3 * e.v) * (live ? 1 + 1.1 * (1 - since / .3) : 1)), col); }
      else if (e.pk) { g.strokeStyle = col; g.lineWidth = Math.max(1, s * .011); const n = e.pk.length; g.beginPath(); for (let i = 0; i < n; i++) { const q = a + i / n * (e.d / len) * TAU, h = (.03 + e.pk[i] * .17) * R, m = .58 * R; g.moveTo(c + Math.sin(q) * (m - h), c - Math.cos(q) * (m - h)); g.lineTo(c + Math.sin(q) * (m + h), c - Math.cos(q) * (m + h)); } g.stroke(); }
      else if (e.i !== 'mic') { const d = e.d == null ? Math.max(.1, since) : e.d; arc((.45 + .33 * e.p / 7) * R, a + .03, a + Math.max(.06, d / len * TAU - .05), Math.max(2, R * (live ? .095 : .062)), col); }
    }
    g.globalAlpha = 1;
    if (act && run && b >= t.start - .01) { const a = pos / len * TAU; g.beginPath(); g.moveTo(c + Math.sin(a) * R * .34, c - Math.cos(a) * R * .34); g.lineTo(c + Math.sin(a) * (R - lw - 1), c - Math.cos(a) * (R - lw - 1)); g.lineWidth = Math.max(1.5, s * .016); g.strokeStyle = t.roll && b >= t.roll.at ? YEL : '#fff'; g.stroke(); }
  }
  dot(c, c, R * .3, st === 'empty' ? '#ffffff24' : st === 'rec' ? RED : st === 'dub' ? YEL : st === 'play' ? GRN : '#fff');
  let tx = t.i + 1; if (st === 'wait') tx = Math.max(1, Math.ceil(t.at - b)); if (st === 'count') tx = b < 0 ? Math.min(4, 5 - Math.ceil(-b)) : 1;
  g.fillStyle = st === 'empty' ? '#fff' : /wait|count/.test(st) ? '#c5190b' : INK; g.font = `700 ${Math.round(R * .33)}px Unbounded,system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tx, c, c + R * .02);
  if (t.mode !== 'loop') { // a small badge for swap and play-once tracks
    const x = c + R * .72, y = c + R * .72, r = Math.max(8, R * .2); dot(x, y, r, '#fff'); g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = Math.max(1.4, r * .17); g.lineCap = 'round'; g.lineJoin = 'round'; const u = r * .5;
    if (t.mode === 'swap') { g.beginPath(); for (const k of [-1, 1]) { g.moveTo(x - u * k, y + u * .5 * k); g.lineTo(x + u * k, y + u * .5 * k); g.moveTo(x + u * .4 * k, y + u * .5 * k - u * .5); g.lineTo(x + u * k, y + u * .5 * k); g.lineTo(x + u * .4 * k, y + u * .5 * k + u * .5); } g.stroke(); } else { g.font = `700 ${Math.round(r * 1.1)}px "Albert Sans",sans-serif`; g.fillText('1', x, y + r * .06); }
  }
}
function drawTape(c, b, big) { // the shape of the song: one row per track
  const w = c.clientWidth, h = c.clientHeight, k0 = dpr(); if (!w || !h) return; if (c.width !== Math.round(w * k0) || c.height !== Math.round(h * k0)) { c.width = Math.round(w * k0); c.height = Math.round(h * k0); }
  const g = c.getContext('2d'); g.setTransform(k0, 0, 0, k0, 0, 0); g.clearRect(0, 0, w, h); const plan = song || (big && step() && step().song ? castPlan(step().song) : null);
  const tot = Math.max(big ? 64 : 32, Math.ceil((b + 4) / 32) * 32, plan ? plan.end : 0), x0 = big ? 26 : 5, k = (w - x0 - (big ? 10 : 5)) / tot, y0 = big ? 8 : 4, foot = big ? 26 : 4, rh = (h - y0 - foot) / 5; g.font = '600 13px "Albert Sans",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
  if (big) { const marks = plan ? plan.secs.map(s => [s.at, s.b * 4, s.n]) : Array.from({ length: Math.ceil(tot / (tot > 128 ? 64 : 32)) }, (_, i) => { const e = tot > 128 ? 64 : 32; return [i * e, e, 'Bar ' + (i * e / 4 + 1)]; }); marks.forEach(([a, l, n], i) => { g.fillStyle = '#ffffff40'; if (i) g.fillRect(x0 + a * k, y0, 1, h - y0 - 24); g.fillStyle = '#ffffffd8'; if (g.measureText(n).width < l * k - 3) g.fillText(n, x0 + a * k + (i ? 3 : 0), h - 12); }); }
  T.forEach((t, i) => { const y = y0 + i * rh, gap = big ? 2 : .75; if (big) { g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(i + 1, 13, y + rh / 2); g.textAlign = 'left'; } g.fillStyle = '#ffffff16'; g.fillRect(x0, y + gap, tot * k, rh - gap * 2);
    for (const l of t.log) { const a = Math.max(0, l.a), z = l.b == null ? Math.max(a, b) : l.b; if (z <= a) continue; g.fillStyle = l.k === 'rec' ? RED : l.k === 'dub' ? YEL : COL[l.c]; g.fillRect(x0 + a * k, y + gap, Math.max(1, (z - a) * k - .8), rh - gap * 2); } });
  if (run && b > 0) { g.fillStyle = '#fff'; g.fillRect(x0 + b * k, y0 - 4, 2, h - y0 - foot + 8); }
}
function statusText() {
  if (!ready) return 'Loading the sounds'; if (performance.now() < msgT) return msg; if (song && run) return songLine(); const ar = T.find(t => t.state === 'armed'); if (ar) return 'Play when you’re ready: your first hit starts it';
  if (!run) return T.some(has) ? 'Press Start all, or any one disc' : 'Press a disc to record';
  const b = vis(), r = T.find(t => /count|wait|rec|dub/.test(t.state)), g = step() && step().goal;
  if (r) {
    const n = r.i + 1; if (r.state === 'count') return b < 0 ? `Get ready: ${Math.min(4, 5 - Math.ceil(-b))}` : 'Go'; if (r.state === 'wait') { const w = Math.max(1, Math.ceil(r.at - b)); return `Track ${n} starts in ${w} beat${w > 1 ? 's' : ''}`; }
    if (r.state === 'rec') { const p = b - r.start, bar = Math.max(1, Math.floor(p / 4) + 1); if (free) return `Press disc ${n} on the one to close`; if (r.pend === 'close') return `Closing at the end of bar ${bar}`; const want = r.bars || (g && g.t === r.i && g.bars); if (!r.bars && want && p > want * 4 - 1.1) return `Press disc ${n} now`; return want ? `Recording bar ${Math.min(bar, want)} of ${want}` : `Recording bar ${bar}. Press ${n} to close`; }
    return `Adding to track ${n}. Press it to finish`;
  }
  const w = T.find(t => t.pend === 'play') || T.find(t => t.pend); if (w) return `Track ${w.i + 1} ${w.pend === 'stop' ? 'stops' : 'starts'} on the next ${S.land === 'loop' || w.mode === 'swap' ? 'loop' : 'bar'}`; return `Bar ${Math.max(1, Math.floor(b / 4) + 1)}`;
}
const WORD = { empty: 'Empty', armed: 'Ready', wait: 'Waiting', count: 'Ready', rec: 'Recording', dub: 'Overdub', play: 'Playing', stop: 'Stopped' };
const NEXT = { empty: 'Press to record', armed: 'Press to cancel', wait: 'Press to cancel', count: 'Press to cancel', rec: 'Press to close the loop', dub: 'Press to finish overdubbing', play: 'Press to overdub', stop: 'Press to play' };
const seen = {}; let cueOn = '', tapeAt = 0, thinkAt = 0; const txt = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).textContent = v; } };
function frame() {
  requestAnimationFrame(frame); const t1 = performance.now();
  if (mic.on && tab === 'mic' && mic.an) { const a = new Uint8Array(mic.an.fftSize); mic.an.getByteTimeDomainData(a); let m = 0; for (const x of a) m = Math.max(m, Math.abs(x - 128)); const l = $('#lvl'); if (l) l.style.width = Math.min(100, Math.sqrt(m / 128) * 110) + '%'; }
  if (msgT && t1 > msgT) { msgT = 0; dirty = 1; } if (t1 - thinkAt > 600) { thinkAt = t1; think(); } const arm1 = T.some(t => t.state === 'armed'); if (!run && !dirty && !arm1) return;
  const b = run ? vis() : endBeat;
  T.forEach((t, i) => { drawDisc(t, cv[i], b); const w = WORD[t.state]; txt('#t' + i, w); const lb = `Track ${i + 1}, ${t.state === 'empty' ? '' : has(t) ? NAME[topInst(t)].toLowerCase() + ', ' : ''}${w.toLowerCase()}. ${t.mode === 'once' && t.state === 'play' ? 'Press to start it again' : NEXT[t.state]}`; if (seen['l' + i] !== lb) { seen['l' + i] = lb; disc$(i).setAttribute('aria-label', lb); fader(t); } });
  if (dirty || t1 - tapeAt > 120) { tapeAt = t1; for (const c of $$('canvas.tape')) drawTape(c, b, c.id !== 'tipC'); }
  txt('#status', statusText());
  const bt = run ? mod(Math.floor(b), 4) : -1, pc = T.some(t => /rec|count|wait/.test(t.state)) ? RED : T.some(t => t.state === 'dub') ? YEL : '#fff', pk1 = bt + pc; if (seen.bt !== pk1) { seen.bt = pk1; $('#pulse').style.setProperty('--p', pc); $$('#pulse i').forEach((x, i) => x.classList.toggle('on', i <= bt)); }
  const live = arm1 || (run && (T.some(t => /play|rec|dub|count|wait/.test(t.state) || t.pend) || !T.some(has))); if (seen.live !== live) { seen.live = live; $('#bAll span').textContent = live ? 'Stop all' : 'Start all'; $('#bAll path').setAttribute('d', live ? 'M5 5h14v14H5z' : 'M7 4v16l13-8z'); }
  const cu1 = !undoH.length && !T.some(t => /rec|dub|wait|count|armed/.test(t.state)); if (seen.un !== cu1) { seen.un = cu1; $('#bUndo').disabled = cu1; } if (seen.re !== !redoH.length) { seen.re = !redoH.length; $('#bRedo').disabled = !redoH.length; }
  if (song && run) songTick(); fits(b);
  if (laneP && guide) {
    const t = T.find(x => /rec|dub/.test(x.state)), g = guide, m = mainT(), o = t ? (t.state === 'rec' ? t.start : t.anchor) : m ? m.anchor : 0, q = run ? mod(b - o, g.len) : 0; laneP.hidden = !run; laneP.style.transform = `translateX(${q / g.len * 100}%)`;
    const nx = run && !perf ? g.n.find(n => mod(n[0] - q + .1, g.len) < .3) : null, key = nx ? nx[1] : -1; if (seen.nx !== key || dirty) { seen.nx = key; $$('#panel [data-p]').forEach((x, i) => x.classList.toggle('next', i === key)); }
  }
  const s = step() || (CO.m === 'plan' && song ? { cue: songCue } : null), cu = (s && !CO.won && !perf && s.cue ? s.cue() : []).join(); if (cu !== cueOn || (cu && dirty)) { $$('.cue').forEach(x => x.classList.remove('cue')); if (cu) $$(cu).forEach(x => x.classList.add('cue')); cueOn = cu; }
  if (!run || dirty) dirty = 0;
}

/* ---------- start-up ---------- */
ears.push((k, d) => { if (/recclose|clear|undo|redo|allstop/.test(k)) drawSongs(); });
drawLessons(); drawCoach(); SETS[0].t.forEach((d, i) => fill(T[i], d)); S.swing = SETS[0].swing; songName = SETS[0].n; place(); ui(); drawSongs(); resize(); requestAnimationFrame(frame);
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' }))); w.onmessage = tick; w.onerror = () => setInterval(tick, 25); } catch { setInterval(tick, 25); }
async function arrive() {
  if (await openLink()) { CO.m = 'ask'; CO.ask = { h: songName ? `“${esc(songName)}”` : 'Loops for you', p: 'These loops came with the link. Play them, then change whatever you like.', yes: 'Play them', act: () => { CO.m = 'free'; startAll(); drawCoach(); } }; drawCoach(); drawSongs(); return true; } return false;
}
addEventListener('hashchange', arrive);
(async () => {
  bakeClick(); await restore(); if (T.some(t => has(t) && !t.starter)) { CO.m = 'free'; drawCoach(); }
  panel(); ui(); drawSongs(); await ensure([snd.drums]); const link = await arrive(); await ensure([...usedSounds(), snd[inst]]); ready = true; dirty = 2; if (!link) drawCoach();
  readSongs(); ensure(Object.values(snd)); if (document.fonts) document.fonts.ready.then(() => { dirty = 2; });
  if ('serviceWorker' in navigator && !inApp() && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
