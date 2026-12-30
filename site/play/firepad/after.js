
/* global S, M, $, open, refresh, renderRun, draw, preview, stopPreview, split, addPause, clip, edit, applyTheme, demo, tx, vp, act, renderTools, drawLine, drawView, closePop, setRun, lineW */
// What the website tells the real screen to do. Nothing here changes how the app works.
{
  const { W, H, paint, sheet } = demo, HITS = [[1077, 184], [1076, 284], [1080, 383], [1074, 484], [1079, 583], [1076, 684]], ev = [], shots = []; let t = 0, x = 420, y = 660; const c = sheet(), done = new Set(), begin = () => {
  HITS.forEach(([cx, cy], q) => { const n = q ? 30 : 64; for (let i = 0; i <= n; i++) { const f = i / n, s = f * f * (3 - 2 * f); ev.push({ t, k: 'm', x: x + (cx - x) * s - Math.sin(f * 3.14) * (q ? 84 : -60), y: y + (cy - y) * s, b: 0, d: 0 }); t += 10; } paint(c.getContext('2d'), 2, done, 0); shots.push({ t, file: '' }); ev.push({ t, k: 'd', x: cx, y: cy, b: 0, d: 0 }, { t: t + 70, k: 'u', x: cx, y: cy, b: 0, d: 0 }); t += 300; shots[q].file = c.toDataURL('image/jpeg', .86); done.add(q); x = cx; y = cy; });
  paint(c.getContext('2d'), 2, done, 0); shots.push({ t: t + 100, file: c.toDataURL('image/jpeg', .86) }); ev.push({ t: t + 160, k: 'm', x: x - 60, y: y - 40, b: 0, d: 0 }); };
  const mk = (id, name, cut) => { const b = M.fromRecording({ events: ev, shots, frame: { x: 0, y: 0, w: W, h: H }, target: { exe: 'C:\\chrome.exe', title: 'Invoices - Chrome', cls: '', hwnd: 1 } }, false); if (cut) b.clips[0].speed = cut; return { id, name, created: 1, ...b, base: '', run: { hwnd: 1, loops: 1, forever: false, gap: 2000, background: false, fit: true, guard: true } }; };
  const reset = () => { demo.halt(); stopPreview(); closePop(); S.running = false; S.macros = [mk('a1', 'Approve invoices'), mk('a2', 'Send reminders', .6), mk('a3', 'Refresh stock levels', 2), mk('a4', 'Export monthly report', .4)]; S.windows = [{ hwnd: 1, title: 'Invoices - Chrome', exe: 'C:\\chrome.exe', icon: '' }]; open(S.macros[0]); };
  Promise.all([400, 500, 600].map(w => document.fonts.load(w + ' 20px Inter'))).then(() => booted).then(() => { begin(); reset(); parent.postMessage({ demo: 'ready', app: 'firepad' }, location.origin); });
  firepad.on('recorded', () => setTimeout(() => { if (S.cur && S.cur.id[0] === 'r') { S.cur.name = document.getElementById('name').value = 'Your clicks'; Object.assign(S.cur.run, { loops: 4, background: true, gap: 500 }); renderRun(); refresh(); } }));
  const total = () => M.total(S.cur.clips), box = s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }; let shown = '';
  const steps = n => { // the edit, one change at a time, with the app's own functions
    reset(); S.t = total() * .3; if (n > 0) split(); if (n > 1) { S.t = total() * .3; addPause(); } if (n > 2) { const last = S.cur.clips.at(-1); S.sel = { type: 'clip', id: last.id }; edit({ clips: S.cur.clips.map(q => q.id === last.id ? { ...q, speed: 2 } : q) }); } document.activeElement?.blur(); };
  window.show = { boxes: () => ({ all: [0, 0, innerWidth, innerHeight], view: box('#view'), line: box('#line'), tools: box('#tools'), panel: box('#panel'), run: box('#run'), record: box('#record'), go: box('#go') }), reset,
    at(k) { if (shown !== 'plain') { shown = 'plain'; reset(); } S.t = total() * k; renderTools(); draw(); },
    edit(n) { if (shown !== 'e' + n) { shown = 'e' + n; steps(n); } }, scrub(k) { S.t = total() * k; renderTools(); draw(); },
    run(n, back) { if (shown !== 'run') { shown = 'run'; steps(3); S.sel = null; refresh(); } const r = S.cur.run; if (r.loops !== n || r.background !== back) { Object.assign(r, { loops: n, background: back }); renderRun(); } },
    live() { shown = 'live'; reset(); }, record() { shown = 'live'; S.running = false; demo.halt(); document.getElementById('record').click(); }, theme: applyTheme };
}
