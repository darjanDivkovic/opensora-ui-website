/* global Model, firepad */
const M = Model, $ = id => document.getElementById(id);
// Canvas colours follow the same light or dark tokens as the CSS.
const C = { ember: '#0a84ff', pin: '#ffffff', deep: '#3d35b8' };
function readTheme() { const v = getComputedStyle(document.documentElement), get = n => v.getPropertyValue(n).trim(); Object.assign(C, { base: get('--well'), raised: get('--pause'), text: get('--text'), muted: get('--muted'), select: get('--select') }); }
document.documentElement.dataset.theme = new URLSearchParams(location.search).get('theme') || 'light';
readTheme();
const FONT = '12px Inter, "Segoe UI"';
const BTN = ['Click', 'Right-click', 'Middle-click', 'Back button', 'Forward button'];
const S = {
  macros: [], cur: null, keys: {}, sel: null, t: 0, playing: false, running: false,
  pps: 0, scroll: 0, fit: true, undo: [], redo: [], windows: [], hover: null, drag: null
};
let acts = [], wave = [];
const hearth = Fire.make($('hearth'), 3, h => Math.min(156, Math.max(96, h * .19)));
Fire.make($('blaze'), 4, h => h * .4);

// ---------- small helpers
const secs = ms => { const m = Math.floor(ms / 60000); return m + ':' + ((ms - m * 60000) / 1000).toFixed(2).padStart(5, '0'); };
let toastTimer;
function toast(text, ms = 4500) {
  $('toast').textContent = text; $('toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
}
const appName = exe => (exe.split('\\').pop() || '').replace(/\.exe$/i, '');
const clip = () => S.sel && S.sel.type === 'clip' ? S.cur.clips.find(c => c.id === S.sel.id) : null;
const act = () => S.sel && S.sel.type === 'act' ? acts[S.sel.i] : null;
const describe = a => a.kind === 'scroll' ? (a.k === 'h' ? 'Sideways scroll' : a.d < 0 ? 'Scroll down' : 'Scroll up')
  : a.kind === 'drag' ? 'Drag' : a.count > 1 ? (a.count === 2 ? 'Double-click' : a.count + ' clicks') : BTN[a.b] || 'Click';

// ---------- saving and undo
let saveTimer, unsaved = null;
function flush() { clearTimeout(saveTimer); if (unsaved) { const m = unsaved; unsaved = null; return firepad.call('save', m).catch(e => toast('Could not save: ' + e.message)); } }
function save() { if (unsaved && unsaved !== S.cur) flush(); unsaved = S.cur; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 350); }
window.addEventListener('beforeunload', flush);

const snap = () => ({ events: S.cur.events, clips: S.cur.clips });
function commit(before) { S.undo.push(before); if (S.undo.length > 200) S.undo.shift(); S.redo = []; refresh(); save(); }
function edit(change) { const b = snap(); Object.assign(S.cur, change); commit(b); }
function step(from, to) {
  if (!from.length || S.drag) return;
  to.push(snap()); Object.assign(S.cur, from.pop());
  S.sel = null; refresh(); save();
}

// ---------- derived data
function refresh() {
  acts = M.actions(S.cur.events);
  // pointer speed over time, drawn inside clips the way video editors draw sound
  const n = Math.ceil(S.cur.duration / 20) + 1; wave = new Float32Array(n);
  const ev = S.cur.events;
  for (let i = 1; i < ev.length; i++) wave[Math.min(n - 1, Math.floor(ev[i].t / 20))] += Math.hypot(ev[i].x - ev[i - 1].x, ev[i].y - ev[i - 1].y);
  for (let i = 0; i < n; i++) wave[i] = Math.min(1, Math.sqrt(wave[i] / 90));
  if (act() === undefined || (S.sel && S.sel.type === 'clip' && !clip())) S.sel = null;
  S.t = M.clamp(S.t, 0, M.total(S.cur.clips));
  renderTools(); renderList(); draw();
}

// ---------- library
const about = m => M.fmtDur(Math.round(M.total(m.clips) / 100) * 100) + (m.target ? ', ' + appName(m.target.exe) : ', whole screen');
function renderList() {
  document.body.classList.toggle('empty', !S.cur); // nothing open: the landing page
  $('blank').querySelector('h1').textContent = S.macros.length ? 'Record a new macro' : 'Record your first macro';
  $('library').hidden = !S.macros.length;
  if (S.cur) $('sub').textContent = about(S.cur);
  $('list').replaceChildren(...S.macros.map(m => {
    const b = document.createElement('button'); b.className = 'item'; b.setAttribute('aria-current', m === S.cur);
    const n = document.createElement('b'), s = document.createElement('small');
    n.textContent = m.name || 'Untitled'; s.textContent = about(m);
    b.append(n, s); b.onclick = () => { if (m !== S.cur) open(m); };
    return b;
  }));
}
function open(m) {
  if (S.running) return toast('Stop the running macro first.');
  flush(); stopPreview(); closePop();
  S.cur = m; S.sel = null; S.t = 0; S.undo = []; S.redo = []; S.fit = true; S.scroll = 0;
  if (!m) return renderList();
  $('name').value = m.name;
  refresh(); renderRun(); findWindow();
}
async function removeMacro() {
  if (S.running) return;
  const m = S.cur, i = S.macros.indexOf(m);
  clearTimeout(saveTimer); unsaved = null;
  try { await firepad.call('remove', m.id); } catch (e) { return toast('Could not delete it: ' + e.message); }
  S.macros.splice(i, 1);
  open(S.macros[Math.min(i, S.macros.length - 1)] || null);
  toast(`Moved “${m.name}” to the Recycle Bin.`);
}

// ---------- preview
const images = new Map();
function image(shot) {
  const url = S.cur.base + shot.file;
  if (!images.has(url)) {
    if (images.size > 40) images.delete(images.keys().next().value);
    const im = new Image(); im.onload = draw; im.src = url; images.set(url, im);
  }
  const im = images.get(url); return im.complete && im.naturalWidth ? im : null;
}
function fitCanvas(cv) {
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r.width, r.height);
  return [g, r.width, r.height];
}
let vp = { x: 0, y: 0, s: 1 };
let lastImage = null;
function drawView() {
  const [g, W, H] = fitCanvas($('view')), m = S.cur, f = m.frame;
  if (!W || !H) return;
  const s = Math.min((W - 40) / f.w, (H - 40) / f.h); vp = { s, x: (W - f.w * s) / 2, y: (H - f.h * s) / 2 };
  const src = M.sourceAt(m.clips, S.t), P = p => [vp.x + p.x * s, vp.y + p.y * s];
  g.fillStyle = C.raised; g.fillRect(vp.x, vp.y, f.w * s, f.h * s);
  // Each screenshot was taken at a click, so it shows the wait leading up to that click.
  const shot = m.shots.find(x => x.t >= src) || m.shots[m.shots.length - 1];
  if (shot) { const im = image(shot); if (im) lastImage = im; if (im || lastImage) g.drawImage(im || lastImage, vp.x, vp.y, f.w * s, f.h * s); }

  // path from the previous click to the next one
  const next = acts.findIndex(a => a.end >= src), cur = act();
  const from = next > 0 ? acts[next - 1].end : next < 0 && acts.length ? acts[acts.length - 1].end : 0, to = next >= 0 ? acts[next].end : m.duration;
  const line = (a, b, color, width) => {
    g.beginPath(); let p = P(M.cursorAt(m.events, a)); g.moveTo(...p);
    for (let i = Math.max(0, M.indexAt(m.events, a)); i < m.events.length && m.events[i].t <= b; i++) if (m.events[i].t > a) g.lineTo(...P(m.events[i]));
    g.lineTo(...P(M.cursorAt(m.events, b)));
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = g.lineCap = 'round'; g.stroke();
  };
  line(from, to, 'rgba(15,16,18,.35)', 6); line(from, to, 'rgba(255,255,255,.9)', 3.5); line(from, to, 'rgba(10,132,255,.5)', 3);
  line(from, src, C.ember, 3);

  const mark = (a, strong) => {
    const [x, y] = P(a);
    if (a.kind === 'drag') { const [x2, y2] = P({ x: a.x2, y: a.y2 }); g.beginPath(); g.arc(x2, y2, 5, 0, 7); g.fillStyle = C.ember; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    g.beginPath(); g.arc(x, y, strong ? 13 : 9, 0, 7); g.fillStyle = 'rgba(10,132,255,.22)'; g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = strong ? 6 : 4.5; g.stroke(); g.strokeStyle = C.ember; g.lineWidth = strong ? 3 : 2.5; g.stroke();
  };
  [next - 1, next].forEach(i => { if (acts[i] && acts[i] !== cur) mark(acts[i], false); });
  if (cur) mark(cur, true);

  const p = M.cursorAt(m.events, src), [x, y] = P(p);
  const down = acts.find(a => a.kind !== 'scroll' && src >= a.t && src <= a.end + 160);
  if (down && S.t > 0) { g.beginPath(); g.arc(x, y, 22, 0, 7); g.fillStyle = 'rgba(10,132,255,.4)'; g.fill(); }
  g.save(); g.translate(x, y); g.beginPath();
  [[0, 0], [0, 19], [4.6, 15], [7.6, 21.6], [10.6, 20.2], [7.7, 13.8], [13.4, 13.4]].forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q));
  g.closePath(); g.fillStyle = '#111113'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); g.restore();
}
function hitView(e) {
  const r = $('view').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const src = M.sourceAt(S.cur.clips, S.t), next = acts.findIndex(a => a.end >= src);
  const near = [S.sel && S.sel.type === 'act' ? S.sel.i : -1, next, next - 1];
  return near.find(i => acts[i] && Math.hypot(vp.x + acts[i].x * vp.s - x, vp.y + acts[i].y * vp.s - y) < 18);
}
$('view').onpointermove = e => {
  if (!S.cur) return;
  if (!S.drag) { $('view').style.cursor = hitView(e) !== undefined ? 'grab' : 'default'; return; }
  const d = S.drag, dx = (e.clientX - d.x) / vp.s, dy = (e.clientY - d.y) / vp.s;
  if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
  d.moved = true; $('view').style.cursor = 'grabbing';
  S.cur.events = M.moveAction(d.before.events, d.act, dx, dy); acts = M.actions(S.cur.events); draw(); renderContext();
};
$('view').onpointerdown = e => {
  if (!S.cur || e.button) return;
  const i = hitView(e); if (i === undefined) return;
  stopPreview(); $('view').setPointerCapture(e.pointerId);
  S.sel = { type: 'act', i }; S.drag = { x: e.clientX, y: e.clientY, before: snap(), act: acts[i] };
  renderTools(); draw();
};
$('view').onpointerup = $('view').onpointercancel = () => { const d = S.drag; S.drag = null; if (d && d.moved) commit(d.before); };

// ---------- timeline
const PAD = 16, TOP = 34, TALL = 82;
let lineW = 0;
const tx = t => PAD + t * S.pps / 1000 - S.scroll, xt = x => (x - PAD + S.scroll) * 1000 / S.pps;
function drawLine() {
  const [g, W, H] = fitCanvas($('line')), total = M.total(S.cur.clips); lineW = W;
  const fit = (W - PAD * 2) / (total / 1000);
  if (!S.drag && (S.fit || S.pps < fit)) { S.pps = fit; S.fit = true; }
  S.scroll = M.clamp(S.scroll, 0, Math.max(0, total * S.pps / 1000 + PAD * 2 - W));
  g.fillStyle = C.base; g.fillRect(0, 0, W, H);

  // ruler
  const gap = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find(x => x * S.pps >= 64) || 3600;
  g.font = '11px Inter, "Segoe UI"'; g.textBaseline = 'middle'; g.fillStyle = C.muted;
  for (let i = Math.max(0, Math.floor(xt(0) / 1000 / gap)); tx(i * gap * 1000) < W; i++) {
    const x = Math.round(tx(i * gap * 1000)) + .5, v = i * gap;
    const label = v >= 60 ? Math.floor(v / 60) + ':' + String(Math.round(v % 60)).padStart(2, '0') : +v.toFixed(2) + 's';
    if (x + g.measureText(label).width < W) g.fillText(label, x, 17);
  }

  let start = 0;
  for (const c of S.cur.clips) {
    const x0 = tx(start), x1 = tx(start + M.len(c)), w = Math.max(2, x1 - x0 - 2), on = S.sel && S.sel.id === c.id;
    const vis0 = Math.max(0, x0), vis1 = Math.min(W, x1);
    g.save(); g.beginPath(); g.roundRect(x0 + 1, TOP, w, TALL, 8); g.clip();
    if (c.kind === 'pause') {
      g.fillStyle = C.raised; g.fillRect(x0, TOP, w + 2, TALL);
      g.fillStyle = C.muted; g.font = '500 ' + FONT;
      const txt = w > 90 ? M.fmtDur(c.dur) + ' pause' : M.fmtDur(c.dur);
      if (g.measureText(txt).width < w - 10) { g.textAlign = 'center'; g.fillText(txt, (x0 + x1) / 2, TOP + TALL / 2); g.textAlign = 'left'; }
    } else {
      const wash = g.createLinearGradient(tx(0), 0, tx(total), 0); wash.addColorStop(0, '#2f6bff'); wash.addColorStop(1, '#7a45f0');
      g.fillStyle = wash; g.fillRect(x0, TOP, w + 2, TALL);
      const mid = TOP + TALL * .62;
      g.fillStyle = 'rgba(255,255,255,.72)';
      for (let k = Math.max(0, Math.floor((vis0 - x0) / 4)), x = x0 + 5 + k * 4; x < vis1 - 4; x += 4) {
        const a = Math.floor((c.a + (xt(x) - start) * c.speed) / 20), b = Math.max(a + 1, Math.floor((c.a + (xt(x + 4) - start) * c.speed) / 20));
        let v = 0; for (let i = Math.max(0, a); i < b && i < wave.length; i++) v = Math.max(v, wave[i]);
        const h = Math.max(1, v * TALL * .33); g.beginPath(); g.roundRect(x, mid - h, 2, h * 2, 1); g.fill();
      }
      if (c.speed !== 1 && w > 34) {
        g.font = '500 ' + FONT; const l = c.speed + '×', lw = g.measureText(l).width + 12;
        g.fillStyle = 'rgba(20,16,60,.72)'; g.beginPath(); g.roundRect(x1 - lw - 6, TOP + TALL - 24, lw, 18, 5); g.fill(); g.fillStyle = C.pin; g.fillText(l, x1 - lw, TOP + TALL - 13);
      }
    }
    g.restore();
    if (on) { g.strokeStyle = C.select; g.lineWidth = 2.5; g.beginPath(); g.roundRect(x0 + 2, TOP + 1, w - 2, TALL - 2, 7); g.stroke(); }
    if (c.kind === 'clip') for (const p of pins(c, start)) {
      const sel = S.sel && S.sel.type === 'act' && S.sel.i === p.i, a = p.a, y = TOP + 14;
      if (p.x < -20 || p.x > W + 20) continue;
      g.strokeStyle = sel ? C.select : 'rgba(255,255,255,.35)'; g.lineWidth = sel ? 1.5 : 1; g.beginPath(); g.moveTo(p.x, y); g.lineTo(p.x, TOP + TALL - 4); g.stroke();
      if (sel) { g.beginPath(); g.arc(p.x, y, 9, 0, 7); g.fillStyle = C.select; g.fill(); }
      g.fillStyle = C.pin;
      if (a.kind === 'scroll') { g.beginPath(); const u = a.d > 0 ? -1 : 1; g.moveTo(p.x - 5, y - 3.5 * u); g.lineTo(p.x + 5, y - 3.5 * u); g.lineTo(p.x, y + 5 * u); g.closePath(); g.fill(); }
      else {
        const wide = a.kind === 'drag' ? Math.max(0, Math.min(x1 - 8, p.x2) - p.x) : 0;
        g.beginPath(); g.roundRect(p.x - 5, y - 5, 10 + wide, 10, 5); g.fill();
        if (a.b === 1) { g.beginPath(); g.arc(p.x, y, 2.5, 0, 7); g.fillStyle = C.deep; g.fill(); } // hollow: right-click
      }
    }
    start += M.len(c);
  }
  const x = tx(S.t);
  g.fillStyle = C.text; g.fillRect(x - 1, 10, 2, H - 20); g.beginPath(); g.arc(x, 10, 5, 0, 7); g.fill();
}
const pins = (c, start) => acts.map((a, i) => ({ a, i, x: tx(start + (a.t - c.a) / c.speed), x2: tx(start + (a.end - c.a) / c.speed), t: start + (a.t - c.a) / c.speed })).filter(p => p.a.t >= c.a && p.a.t < c.b);
function hitLine(e) {
  const r = $('line').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (y < TOP - 4) return { type: 'ruler', x };
  let start = 0, edge = null, body = null;
  for (const c of S.cur.clips) {
    const x0 = tx(start), x1 = tx(start + M.len(c)), grip = Math.min(7, (x1 - x0) / 4);
    if (c.kind === 'clip' && y < TOP + 28) { const p = pins(c, start).reverse().find(q => Math.abs(q.x - x) < 9); if (p) return { type: 'act', i: p.i, t: p.t, x }; }
    if (x >= x0 && x < x1) { body = { type: 'clip', id: c.id, x }; if (x < x0 + grip) edge = { type: 'edge', id: c.id, edge: 'a', x }; if (x > x1 - grip) edge = { type: 'edge', id: c.id, edge: 'b', x }; }
    start += M.len(c);
    if (c === S.cur.clips[S.cur.clips.length - 1] && x >= x1 && x < x1 + 8) edge = { type: 'edge', id: c.id, edge: 'b', x };
  }
  return edge || body || { type: 'ruler', x };
}
$('line').onpointerdown = e => {
  if (!S.cur || e.button) return;
  stopPreview(); $('line').setPointerCapture(e.pointerId);
  const h = hitLine(e);
  if (h.type === 'act') { S.sel = { type: 'act', i: h.i }; S.t = h.t; }
  else if (h.type === 'clip') { S.sel = { type: 'clip', id: h.id }; S.t = M.clamp(xt(h.x), 0, M.total(S.cur.clips)); S.drag = { scrub: true }; }
  else if (h.type === 'edge') { S.sel = { type: 'clip', id: h.id }; S.drag = { trim: h, x: e.clientX, before: snap() }; }
  else { S.t = M.clamp(xt(h.x), 0, M.total(S.cur.clips)); S.drag = { scrub: true }; }
  renderTools(); draw();
};
$('line').onpointermove = e => {
  if (!S.cur) return;
  const d = S.drag;
  if (!d) { const h = hitLine(e); $('line').style.cursor = h.type === 'edge' ? 'ew-resize' : h.type === 'act' ? 'pointer' : 'default'; return; }
  if (d.scrub) { S.t = M.clamp(xt(e.clientX - $('line').getBoundingClientRect().left), 0, M.total(S.cur.clips)); follow(); }
  if (d.trim) {
    S.cur.clips = M.trim(d.before.clips, d.trim.id, d.trim.edge, (e.clientX - d.x) * 1000 / S.pps, S.cur.duration);
    let at = 0; for (const c of S.cur.clips) { if (c.id === d.trim.id) { S.t = d.trim.edge === 'a' ? at : at + M.len(c) - 1; break; } at += M.len(c); }
    renderContext();
  }
  renderTime(); draw();
};
$('line').onpointerup = $('line').onpointercancel = () => { const d = S.drag; S.drag = null; if (d && d.trim && d.before.clips !== S.cur.clips) commit(d.before); else if (S.cur) draw(); };
$('line').addEventListener('wheel', e => {
  if (!S.cur) return; e.preventDefault();
  if (e.ctrlKey) zoom(Math.exp(-e.deltaY / 400), e.clientX - $('line').getBoundingClientRect().left);
  else { S.scroll += e.deltaY + e.deltaX; draw(); }
}, { passive: false });
function zoom(k, x = tx(S.t)) { const t = xt(x); S.fit = false; S.pps = Math.min(2000, S.pps * k); S.scroll = t * S.pps / 1000 + PAD - x; draw(); }
function follow() { const x = tx(S.t); if (x > lineW - 30) S.scroll += x - lineW + 30; else if (x < 30) S.scroll += x - 30; }

let queued = false;
function draw() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (S.cur) { drawLine(); drawView(); } }); }
new ResizeObserver(draw).observe($('stage')); new ResizeObserver(draw).observe($('line'));

// ---------- toolbar
function renderTime() { $('time').firstChild.textContent = secs(S.t); $('time').lastChild.textContent = secs(M.total(S.cur.clips)); $('split').disabled = !M.split(S.cur.clips, S.t); }
function renderTools() { renderTime(); $('undo').disabled = !S.undo.length; $('redo').disabled = !S.redo.length; renderContext(); }
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
function renderContext() {
  const box = $('context'), a = act(), c = clip();
  $('dup').disabled = !c; $('del').disabled = !a && !c;
  if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && !S.drag) return;
  const title = t => el('h2', { textContent: t });
  if (a) box.replaceChildren(title(describe(a)), el('p', { textContent: a.kind === 'scroll' ? 'Delete it from the toolbar if you don’t need it.' : 'Drag its circle in the preview to move it.' }));
  else if (c && c.kind === 'pause') {
    const f = el('input', { className: 'value', id: 'pauseLen', value: M.fmtDur(c.dur), title: 'Try 2, 1.5s or 1m 30s' });
    durField(f, v => { if (v !== c.dur) edit({ clips: S.cur.clips.map(k => k.id === c.id ? { ...k, dur: v } : k) }); }, 40);
    box.replaceChildren(title('Pause'), el('div', { className: 'group' }, el('div', { className: 'row' }, el('label', { htmlFor: 'pauseLen', textContent: 'Length' }), f)));
  } else {
    // with nothing selected, speed applies to the whole macro
    const set = c ? [c] : S.cur.clips.filter(k => k.kind === 'clip');
    const row = el('div', { className: 'seg speeds' }, ...[.5, 1, 1.5, 2, 4].map(v => {
      const b = el('button', { textContent: v + '×', onclick: () => edit({ clips: S.cur.clips.map(k => set.includes(k) ? { ...k, speed: v } : k) }) });
      b.setAttribute('aria-pressed', set.length > 0 && set.every(k => k.speed === v)); return b;
    }));
    box.replaceChildren(title(c ? 'Clip speed' : 'Speed'), row);
  }
}
function durField(f, set, min = 0) {
  f.oninput = () => { const v = M.parseDur(f.value); f.classList.toggle('bad', v === null || v < min); };
  f.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') f.blur(); };
  f.onfocus = () => f.select();
  f.onblur = () => { const v = M.parseDur(f.value); f.classList.remove('bad'); if (v !== null && v >= min) set(Math.min(v, 864e5)); if (S.cur) { renderRun(); renderContext(); } };
}
function removeSel() {
  const a = act(), c = clip();
  if (a) { S.sel = null; edit({ events: M.removeAction(S.cur.events, a) }); }
  else if (c) {
    if (S.cur.clips.filter(k => k.kind === 'clip').length === 1 && c.kind === 'clip') return toast('This is the only clip left. To remove the macro, use the bin next to its name.');
    let at = 0; for (const k of S.cur.clips) { if (k === c) break; at += M.len(k); }
    S.t = at; S.sel = null; edit({ clips: S.cur.clips.filter(k => k !== c) });
  }
}
function split() { const c = M.split(S.cur.clips, S.t); if (!c) return; S.sel = { type: 'clip', id: M.locate(c, S.t + .01).clip.id }; edit({ clips: c }); }
function addPause() {
  const r = M.insertPause(S.cur.clips, S.t, 1000); S.sel = { type: 'clip', id: r.id }; edit({ clips: r.clips });
  const f = $('context').querySelector('input'); if (f) f.focus();
}
function dup() { const c = clip(); if (!c) return; const r = M.duplicate(S.cur.clips, c.id); S.sel = { type: 'clip', id: r.id }; edit({ clips: r.clips }); }

// ---------- preview playback (never touches the real mouse)
let playFrom = 0, playT = 0;
function preview() {
  if (S.playing) return stopPreview();
  if (S.t >= M.total(S.cur.clips) - 20) S.t = 0;
  S.playing = true; $('play').classList.add('on'); playFrom = performance.now(); playT = S.t; requestAnimationFrame(tick);
}
function stopPreview() { S.playing = false; $('play').classList.remove('on'); }
function tick(now) {
  if (!S.playing || !S.cur) return;
  const total = M.total(S.cur.clips); S.t = Math.max(0, playT + now - playFrom);
  if (S.t >= total) { S.t = total; stopPreview(); }
  if (!S.fit) follow();
  renderTime(); draw(); if (S.playing) requestAnimationFrame(tick);
}

// ---------- the run sentence
function setRun(p) { Object.assign(S.cur.run, p); save(); renderRun(); }
function chosen() { return S.windows.find(w => w.hwnd === S.cur.run.hwnd) || null; }
async function findWindow() {
  const m = S.cur; if (!m) return;
  try { S.windows = await firepad.call('windows'); } catch { return; }
  if (S.cur !== m || !m.target) return renderRun();
  const w = M.matchWindow(S.windows, { ...m.target, hwnd: m.run.hwnd || m.target.hwnd });
  m.run.hwnd = w ? w.hwnd : null; renderRun();
}
function renderRun() {
  if (!S.cur) return;
  const r = S.cur.run, w = chosen(), t = $('target'), img = t.querySelector('img');
  const missing = S.cur.target && !w;
  t.classList.toggle('missing', !!missing);
  t.querySelector('span').textContent = !S.cur.target ? 'Whole screen' : w ? w.title : 'Choose a window';
  t.title = missing ? `${appName(S.cur.target.exe)} isn’t open. Open it or choose another window.` : w ? w.title : '';
  if (w && w.icon) img.src = w.icon; else img.removeAttribute('src');
  if (document.activeElement !== $('loops')) $('loops').value = r.loops;
  if (document.activeElement !== $('gap')) $('gap').value = M.fmtDur(r.gap);
  $('forever').checked = r.forever; $('times').parentElement.classList.toggle('off', r.forever);
  $('gapWrap').classList.toggle('off', !r.forever && r.loops === 1);
  $('howMouse').checked = !r.background; $('howBack').checked = r.background; $('fit').checked = r.fit; $('guard').checked = r.guard;
  $('guardRow').classList.toggle('off', r.background);
  $('hint').textContent = r.background ? 'Your mouse stays free. Most games ignore it, and so do some apps while covered.' : 'Works in every app. Your pointer is busy while it runs.';
  hearth.burn(S.running);
  const go = $('go'); go.classList.toggle('on', S.running); go.querySelector('span').textContent = S.running ? 'Stop' : 'Run';
}
const loops = v => setRun({ loops: M.clamp(Math.round(v) || 1, 1, 99999), forever: false });
$('less').onclick = () => loops(S.cur.run.loops - 1); $('more').onclick = () => loops(S.cur.run.loops + 1);
$('loops').onfocus = () => $('loops').select();
$('loops').onblur = () => { const v = parseInt($('loops').value, 10); if (v > 0 && v !== S.cur.run.loops) loops(v); else renderRun(); };
$('loops').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('loops').blur(); if (e.key === 'ArrowUp') { e.preventDefault(); $('loops').value = Math.min(99999, (+$('loops').value || 0) + 1); } if (e.key === 'ArrowDown') { e.preventDefault(); $('loops').value = Math.max(1, (+$('loops').value || 2) - 1); } };
$('forever').onchange = e => setRun({ forever: e.target.checked });
durField($('gap'), v => { if (v !== S.cur.run.gap) setRun({ gap: v }); });

async function run() {
  if (S.running) return firepad.call('stop-run');
  if (!S.cur || S.drag) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  stopPreview(); closePop();
  await findWindow();
  const m = S.cur, r = m.run, w = chosen();
  if (m.target && !w) { toast(`${appName(m.target.exe)} isn’t open. Open it, or choose another window to run in.`); return pickWindow(); }
  if (S.running) return;
  S.running = true; renderRun(); flush();
  const answer = await firepad.call('run', {
    name: m.name, events: M.compile(m), hwnd: w ? w.hwnd : 0, w: m.frame.w, h: m.frame.h, sx: m.frame.x, sy: m.frame.y, max: !!m.frame.max,
    loops: r.forever ? 0 : r.loops, gap: r.gap, background: r.background && !!w, fit: r.fit, guard: r.guard
  });
  if (answer === 'limit') { S.running = false; renderRun(); }
}
firepad.on('hotkey-run', () => { if (!S.cur) toast(S.macros.length ? 'Open a macro first, then this key runs it.' : 'Record a macro first, then this key runs it.'); else run(); });
firepad.on('run', m => {
  if (m.state === 'admin') toast('That window runs as administrator, so Windows blocks the clicks. Restart Firepad as administrator to use it.', 9000);
  if (m.state === 'start' && m.cap) toast(`You have ${m.cap === 1 ? '1 loop' : m.cap + ' loops'} left, so it stops after that.`, 6000);
  if (m.state === 'loop' && m.n > 1 && S.cur.run.background) toast(`Loop ${m.n}${S.cur.run.forever ? '' : ' of ' + S.cur.run.loops} running in the background`, 60000);
  if (m.state !== 'end') return;
  S.running = false; renderRun();
  const n = m.n + (m.n === 1 ? ' loop' : ' loops');
  toast({ done: `Finished ${n}.`, stopped: `Stopped during loop ${m.n}.`, mouse: 'Stopped because you moved the mouse.', closed: 'Stopped because the window was closed.', focus: 'Windows would not bring that window to the front. Click it once, then run again.' }[m.reason] || 'Stopped. ' + m.reason.replace('error: ', ''));
});

// ---------- popovers
let popFor = null;
function pop(anchor, nodes) {
  if (popFor === anchor && !$('pop').hidden) return closePop();
  const p = $('pop'), r = anchor.getBoundingClientRect(); popFor = anchor;
  p.replaceChildren(...nodes); p.hidden = false; const below = innerHeight - r.bottom > r.top;
  p.style.maxHeight = Math.min(400, (below ? innerHeight - r.bottom : r.top) - 20) + 'px'; p.style.minWidth = Math.max(200, r.width) + 'px';
  p.style.left = Math.max(8, Math.min(r.left, innerWidth - p.offsetWidth - 8)) + 'px'; p.style.top = below ? r.bottom + 6 + 'px' : 'auto'; p.style.bottom = below ? 'auto' : innerHeight - r.top + 6 + 'px';
  const first = p.querySelector('[aria-selected=true],input:checked,button'); if (first) first.focus({ preventScroll: false });
}
function closePop() { if ($('pop').hidden) return; $('pop').hidden = true; if (popFor === $('keys2')) firepad.call('free-keys'); popFor = null; }
document.addEventListener('pointerdown', e => { if (!$('pop').contains(e.target) && !(popFor && popFor.contains(e.target))) closePop(); }, true);

async function pickWindow() {
  if (popFor === $('target')) return closePop();
  await findWindow();
  const cur = chosen();
  const items = S.windows.map(w => {
    const b = el('button', { className: 'opt', title: w.title, onclick: () => {
      S.cur.target = { hwnd: w.hwnd, title: w.title, cls: w.cls, exe: w.exe }; closePop(); setRun({ hwnd: w.hwnd }); renderList();
    } }, el('span', { textContent: w.title }));
    if (w.icon) b.prepend(el('img', { src: w.icon, alt: '' }));
    b.setAttribute('role', 'option'); b.setAttribute('aria-selected', w === cur); return b;
  });
  pop($('target'), items.length ? items : [el('div', { className: 'none', textContent: 'No other windows are open.' })]);
}
$('target').onclick = pickWindow;
$('howMouse').onchange = () => setRun({ background: false }); $('howBack').onchange = () => setRun({ background: true });
$('fit').onchange = e => setRun({ fit: e.target.checked }); $('guard').onchange = e => setRun({ guard: e.target.checked });
$('keys2').onclick = e => {
  const row = (label, k) => {
    const b = el('button', { textContent: S.keys[k], onclick: () => { firepad.call('hold-keys'); b.textContent = 'Press a key'; b.classList.add('listen'); b.focus(); } });
    b.onblur = () => { b.textContent = S.keys[k]; b.classList.remove('listen'); };
    b.onkeydown = async e => {
      if (!b.classList.contains('listen')) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { b.blur(); return firepad.call('free-keys'); }
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const base = /^F\d+$/.test(e.key) ? e.key : /^Key[A-Z]$/.test(e.code) ? e.code[3] : /^Digit\d$/.test(e.code) ? e.code[5] : null;
      const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
      if (!base || (!/^F/.test(base + '') && !mods.length) || (base.length === 1 && !e.ctrlKey && !e.altKey)) return toast('Use F1 to F12, or Ctrl or Alt with a letter or number.');
      const key = [...mods, base].join('+');
      if (key === S.keys[k === 'keyRun' ? 'keyRecord' : 'keyRun']) return toast('That key is already used by the other shortcut.');
      const r = await firepad.call('keys', { [k]: key }); S.keys = r.settings; renderKeys(); b.blur();
      if (r.bad.length) toast(`Another app is using ${r.bad.join(' and ')}. Choose a different key.`);
    };
    return el('div', { className: 'keyrow' }, el('span', { textContent: label }), b);
  };
  pop(e.currentTarget, [row('Start or stop recording', 'keyRecord'), row('Run or stop the macro', 'keyRun')]);
};
function renderKeys() { document.querySelectorAll('[data-key]').forEach(k => k.textContent = S.keys[k.dataset.key]); }

// ---------- recording
const record = () => { if (S.running) return toast('Stop the running macro first.'); stopPreview(); closePop(); flush(); firepad.call('record'); };
$('record').onclick = $('record2').onclick = record;
firepad.on('recorded', async ({ id, recording, fromPill, base }) => {
  const body = recording && M.fromRecording(recording, fromPill);
  if (!body) { firepad.call('discard', id); return toast('Nothing was recorded, because the mouse didn’t move.'); }
  const app = body.target ? appName(body.target.exe) : 'Screen';
  const base0 = app.charAt(0).toUpperCase() + app.slice(1); let name = base0, n = 2;
  while (S.macros.some(m => m.name === name)) name = base0 + ' ' + n++;
  const m = { id, name, created: Date.now(), ...body, run: { hwnd: body.target ? body.target.hwnd : null, loops: 1, forever: false, gap: 1000, background: false, fit: true, guard: true }, base };
  S.macros.unshift(m); open(m); save();
});
firepad.on('problem', t => toast(t, 8000));

// ---------- light and dark
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme; readTheme();
  document.querySelectorAll('.theme').forEach(b => b.setAttribute('aria-checked', theme === 'dark'));
  if (S.cur) { drawLine(); drawView(); }
}
function switchTheme(e) {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', r = e.currentTarget.getBoundingClientRect();
  firepad.call('theme', theme);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return applyTheme(theme);
  const x = r.left + r.width / 2, y = r.top + r.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement; root.classList.add('switching');
  const vt = document.startViewTransition(() => applyTheme(theme)); vt.finished.finally(() => root.classList.remove('switching'));
  vt.ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
    { duration: 650, easing: 'cubic-bezier(.45,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
}
document.querySelectorAll('.theme').forEach(b => { b.onclick = switchTheme; });
applyTheme(document.documentElement.dataset.theme);
firepad.on('theme', applyTheme);

// ---------- wiring
$('play').onclick = preview; $('split').onclick = split; $('pause').onclick = addPause; $('dup').onclick = dup; $('del').onclick = removeSel;
$('undo').onclick = () => step(S.undo, S.redo); $('redo').onclick = () => step(S.redo, S.undo);
$('library').onclick = () => open(S.macros[0]);
$('remove').onclick = removeMacro; $('go').onclick = run;
$('zin').onclick = () => zoom(1.5); $('zout').onclick = () => zoom(1 / 1.5); $('zfit').onclick = () => { S.fit = true; draw(); };
$('name').oninput = () => { S.cur.name = $('name').value; renderList(); save(); };
$('name').onblur = () => { if (!S.cur.name.trim()) { S.cur.name = $('name').value = 'Untitled'; renderList(); save(); } };
$('name').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') $('name').blur(); };
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('pop').hidden) return closePop(); if (S.sel) { S.sel = null; renderTools(); draw(); } return; }
  if (!S.cur || !$('pop').hidden || (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox')) return;
  const k = e.key.toLowerCase(), focusBtn = e.target.tagName === 'BUTTON' || e.target.type === 'checkbox';
  const go = f => { e.preventDefault(); f(); };
  if (e.ctrlKey && k === 'z') return go(() => e.shiftKey ? step(S.redo, S.undo) : step(S.undo, S.redo));
  if (e.ctrlKey && k === 'y') return go(() => step(S.redo, S.undo));
  if (e.ctrlKey && k === 'd') return go(dup);
  if (e.ctrlKey || e.altKey) return;
  if (k === ' ' && !(focusBtn && e.target.matches(':focus-visible'))) return go(preview);
  if (k === 's') return go(split);
  if (k === 'p') return go(addPause);
  if (k === 'delete' || k === 'backspace') return go(removeSel);
  const move = { arrowleft: e.shiftKey ? -500 : -50, arrowright: e.shiftKey ? 500 : 50, home: -1e12, end: 1e12 }[k];
  if (move) go(() => { stopPreview(); S.t = M.clamp(S.t + move, 0, M.total(S.cur.clips)); follow(); renderTime(); draw(); });
});
window.addEventListener('focus', () => { if (S.cur && !S.running) findWindow(); });

document.fonts.load('12px Inter').then(draw);
// A newer version: a quiet button, never a pop-up
function showUpdate(v) {
  $('update').hidden = $('update2').hidden = !v; if (!v) return;
  $('update').querySelector('b').textContent = `Firepad ${v} is out`; $('update2').textContent = `Get Firepad ${v}`;
}
$('update').onclick = $('update2').onclick = () => { firepad.call('get-update'); toast('Downloading in your browser. Then close Firepad, unzip the new one and open it from there. Your macros stay.', 12000); };
firepad.on('update', showUpdate);
const booted = firepad.call('boot'); booted.then(b => {
  showUpdate(b.update);
  S.macros = b.macros; S.keys = b.settings; renderKeys();
  renderList(); // always start on the landing page
  if (b.taken.length) toast(`Another app is using ${b.taken.join(' and ')}. Pick others with “Change shortcut keys”.`, 9000);
});
