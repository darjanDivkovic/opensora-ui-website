// Pure editing logic. A macro keeps its source recording (events) and a list of
// clips that point into it, the way a video project does. Times are milliseconds.
(function (root) {
  const uid = () => Math.random().toString(36).slice(2, 9);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const len = c => c.kind === 'pause' ? c.dur : (c.b - c.a) / c.speed;
  const total = clips => clips.reduce((s, c) => s + len(c), 0);

  // Turn a raw recording into a macro body: starts at the first movement.
  function fromRecording(rec, trimTail) {
    let ev = rec.events;
    if (trimTail) {
      let last = -1;
      ev.forEach((e, i) => { if (e.k !== 'm') last = i; });
      if (last >= 0) ev = ev.slice(0, last + 1);
    }
    if (!ev.length) return null;
    const t0 = ev[0].t;
    const events = ev.map(e => ({ ...e, t: +(e.t - t0).toFixed(1) }));
    const duration = events[events.length - 1].t + 200;
    const shots = rec.shots.map(s => ({ ...s, t: +(s.t - t0).toFixed(1) })).sort((a, b) => a.t - b.t);
    return { events, duration, shots, frame: rec.frame, target: rec.target, clips: [{ id: uid(), kind: 'clip', a: 0, b: duration, speed: 1 }] };
  }

  // Where timeline time t falls. Clip edges belong to the clip on the right.
  function locate(clips, t) {
    let start = 0;
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i], l = len(c);
      if (t < start + l || i === clips.length - 1) {
        const local = clamp(t - start, 0, l);
        return { i, clip: c, start, local, src: c.kind === 'clip' ? c.a + local * c.speed : null };
      }
      start += l;
    }
    return null;
  }
  // Source time shown at t. During a pause it's the moment the pause holds on.
  function sourceAt(clips, t) {
    const p = locate(clips, t);
    if (!p) return 0;
    if (p.src !== null) return p.src;
    for (let i = p.i - 1; i >= 0; i--) if (clips[i].kind === 'clip') return clips[i].b;
    for (let i = p.i + 1; i < clips.length; i++) if (clips[i].kind === 'clip') return clips[i].a;
    return 0;
  }

  const MIN = 40;
  function split(clips, t) {
    const p = locate(clips, t);
    if (!p || p.local < 5 || len(p.clip) - p.local < 5) return null;
    const c = p.clip, out = clips.slice();
    if (c.kind === 'pause') out.splice(p.i, 1, { ...c, dur: p.local }, { ...c, id: uid(), dur: c.dur - p.local });
    else out.splice(p.i, 1, { ...c, b: p.src }, { ...c, id: uid(), a: p.src });
    return out;
  }
  function insertPause(clips, t, dur) {
    const pause = { id: uid(), kind: 'pause', dur };
    const cut = split(clips, t) || clips;
    let start = 0, at = cut.length;
    for (let i = 0; i < cut.length; i++) {
      if (t - start < len(cut[i]) / 2) { at = i; break; }
      start += len(cut[i]);
    }
    return { clips: [...cut.slice(0, at), pause, ...cut.slice(at)], id: pause.id };
  }
  function duplicate(clips, id) {
    const i = clips.findIndex(c => c.id === id);
    const copy = { ...clips[i], id: uid() };
    return { clips: [...clips.slice(0, i + 1), copy, ...clips.slice(i + 1)], id: copy.id };
  }
  // Drag a clip edge. dt is in timeline time; pieces cut away can be pulled back.
  function trim(clips, id, edge, dt, duration) {
    const i = clips.findIndex(c => c.id === id), c = clips[i];
    if (c.kind === 'pause') return replace(clips, i, { ...c, dur: Math.max(MIN, c.dur + (edge === 'b' ? dt : -dt)) });
    const near = (step) => { for (let j = i + step; clips[j]; j += step) if (clips[j].kind === 'clip') return clips[j]; };
    const n = { ...c };
    if (edge === 'a') {
      const p = near(-1);
      n.a = clamp(c.a + dt * c.speed, p && p.b <= c.a ? p.b : 0, c.b - MIN);
    } else {
      const p = near(1);
      n.b = clamp(c.b + dt * c.speed, c.a + MIN, p && p.a >= c.b ? p.a : duration);
    }
    return replace(clips, i, n);
  }
  const replace = (clips, i, c) => { const o = clips.slice(); o[i] = c; return o; };

  // Group raw events into things a person did: clicks, drags, scrolls.
  function actions(events) {
    const out = [], open = {};
    events.forEach((e, i) => {
      if (e.k === 'd') {
        const last = out[out.length - 1];
        if (last && last.kind === 'click' && last.done && last.b === e.b && e.t - last.end < 450 && Math.hypot(e.x - last.x, e.y - last.y) < 7) {
          last.count++; last.done = false; open[e.b] = last;
        } else out.push(open[e.b] = { kind: 'click', count: 1, b: e.b, i0: i, i1: i, t: e.t, end: e.t, x: e.x, y: e.y, done: false });
      } else if (e.k === 'u' && open[e.b]) {
        const a = open[e.b]; delete open[e.b];
        a.i1 = i; a.end = e.t; a.done = true;
        if (Math.hypot(e.x - a.x, e.y - a.y) > 6) { a.kind = 'drag'; a.x2 = e.x; a.y2 = e.y; }
      } else if (e.k === 'w' || e.k === 'h') {
        const last = out[out.length - 1];
        if (last && last.kind === 'scroll' && last.k === e.k && e.t - last.end < 400) { last.i1 = i; last.end = e.t; last.d += e.d; }
        else out.push({ kind: 'scroll', k: e.k, i0: i, i1: i, t: e.t, end: e.t, x: e.x, y: e.y, d: e.d });
      }
    });
    return out;
  }

  // Move a click somewhere else, bending the path around it so the pointer still arrives smoothly.
  function moveAction(events, act, dx, dy, blend = 300) {
    const w = new Map();
    for (let i = act.i0; i <= act.i1; i++) w.set(i, 1);
    for (let i = act.i0 - 1; i >= 0 && events[i].k === 'm' && act.t - events[i].t < blend; i--) w.set(i, 1 - (act.t - events[i].t) / blend);
    for (let i = act.i1 + 1; i < events.length && events[i].k === 'm' && events[i].t - act.end < blend; i++) w.set(i, 1 - (events[i].t - act.end) / blend);
    return events.map((e, i) => w.has(i) ? { ...e, x: Math.round(e.x + dx * w.get(i)), y: Math.round(e.y + dy * w.get(i)) } : e);
  }
  const removeAction = (events, act) => events.filter((e, i) => {
    if (i < act.i0 || i > act.i1 || e.k === 'm') return true;
    return act.kind === 'scroll' ? e.k !== act.k : !((e.k === 'd' || e.k === 'u') && e.b === act.b);
  });

  function indexAt(events, t) { // last event at or before t
    let lo = 0, hi = events.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (events[m].t <= t) lo = m + 1; else hi = m; }
    return lo - 1;
  }
  function cursorAt(events, t) {
    if (!events.length) return { x: 0, y: 0 };
    const i = indexAt(events, t), a = events[Math.max(0, i)], b = events[i + 1];
    if (i < 0 || !b || b.t - a.t > 60) return { x: a.x, y: a.y }; // the hand was still
    const f = (t - a.t) / (b.t - a.t || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }

  // Flatten the edit into the exact list of inputs to fire.
  function compile(m) {
    const out = [], held = new Set();
    let start = 0, prev = null;
    const release = (t, p) => { held.forEach(b => out.push({ t, k: 'u', x: p.x, y: p.y, b, d: 0 })); held.clear(); };
    for (const c of m.clips) {
      if (c.kind === 'clip') {
        const joined = prev && Math.abs(prev.b - c.a) < 0.01;
        if (prev && !joined) release(start, cursorAt(m.events, prev.b));
        const last = c.b >= m.duration;
        const p = cursorAt(m.events, c.a);
        out.push({ t: start, k: 'm', x: p.x, y: p.y, b: 0, d: 0 });
        for (let i = Math.max(0, indexAt(m.events, c.a - 0.001)); i < m.events.length; i++) {
          const e = m.events[i];
          if (e.t < c.a) continue;
          if (e.t > c.b || (e.t === c.b && !last)) break;
          if (e.k === 'u' && !held.has(e.b)) continue;
          if (e.k === 'd') { if (held.has(e.b)) continue; held.add(e.b); }
          if (e.k === 'u') held.delete(e.b);
          out.push({ ...e, t: start + (e.t - c.a) / c.speed });
        }
        prev = c;
      }
      start += len(c);
    }
    if (prev) {
      const p = cursorAt(m.events, prev.b);
      release(start, p);
      out.push({ t: start, k: 'm', x: p.x, y: p.y, b: 0, d: 0 }); // holds the tail, so trailing pauses count
    }
    return out.map(e => ({ ...e, t: +e.t.toFixed(2) }));
  }

  // "90", "1.5s", "2m", "1m 30s" -> ms
  function parseDur(s) {
    s = String(s).trim().toLowerCase().replace(',', '.');
    if (/^\d*\.?\d+$/.test(s)) return parseFloat(s) * 1000;
    if (!/^(\d*\.?\d+\s*(h|ms|m|s)[a-z]*\s*)+$/.test(s)) return null;
    let ms = 0;
    for (const [, n, u] of s.matchAll(/(\d*\.?\d+)\s*(h|ms|m|s)/g)) ms += parseFloat(n) * { h: 36e5, m: 6e4, s: 1e3, ms: 1 }[u];
    return ms;
  }
  function fmtDur(ms) {
    if (ms < 60000) return +(ms / 1000).toFixed(2) + ' s';
    const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    return [h && h + ' h', m && m + ' m', s % 60 && s % 60 + ' s'].filter(Boolean).join(' ');
  }
  // Pick the open window that best matches the one the macro was recorded in.
  function matchWindow(windows, t) {
    if (!t) return null;
    let best = null, top = 0;
    for (const w of windows) {
      if (w.exe.toLowerCase() !== t.exe.toLowerCase()) continue;
      const s = 1 + (w.hwnd === t.hwnd ? 8 : 0) + (w.title === t.title ? 4 : 0) + (w.cls === t.cls ? 2 : 0);
      if (s > top) { top = s; best = w; }
    }
    return best;
  }

  const api = { uid, clamp, len, total, fromRecording, locate, sourceAt, split, insertPause, duplicate, trim, actions, moveAction, removeAction, indexAt, cursorAt, compile, parseDur, fmtDur, matchWindow };
  if (typeof module !== 'undefined') module.exports = api; else root.Model = api;
})(this);
