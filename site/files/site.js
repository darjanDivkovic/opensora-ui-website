const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], calm = matchMedia('(prefers-reduced-motion:reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms));

// ---- the bar takes the colour of the room under it, and steps aside while you scroll down
{ const bar = $('#bar'), rooms = $$('[data-bar]'); let was = scrollY; const look = () => {
  const y = scrollY, on = rooms.filter(r => { const b = r.getBoundingClientRect(); return b.top <= 40 && b.bottom > 40; }).pop(), over = $('#films').getBoundingClientRect().top <= 40 && !(on && on.id === 'contact') ? null : on;
  bar.style.setProperty('--bar', over ? over.dataset.bar : '#fff'); bar.style.setProperty('--on', over ? '#fff' : ''); bar.style.setProperty('--mark', over ? '#fff' : ''); if (Math.abs(y - was) > 6) { bar.classList.toggle('away', y > was && y > 160 && !bar.contains(document.activeElement)); was = y; } };
  addEventListener('scroll', look, { passive: true }); bar.addEventListener('focusin', () => bar.classList.remove('away')); look(); }

// ---- Firepad: record the visitor's own clicks, then do the next two pages the same way
{ const room = $('#firepad'), win = $('#fwin'), sheet = $('#sheet'), ghost = $('#ghost'), say = $('#fsay'), button = $('#record'), word = button.querySelector('b'), trail = $('#trail'), pen = trail.getContext('2d');
  const PAGES = [['Orchard Lane Dairy', '€412.60', 'Bexley Paper Goods', '€89.15', 'Miller Holt Grain', '€1,274.00', 'Northquay Coffee', '€336.40', 'Sable Refrigeration', '€642.75'], ['Tern Street Glass', '€210.00', 'Hollin & Marsh', '€58.90', 'Copper Pot Supplies', '€947.20', 'Ridgeway Linen', '€133.35', 'Fennel Farm', '€76.80'], ['Low Bridge Joinery', '€1,820.00', 'Ashby Cutlery', '€264.10', 'Pale Moon Bakery', '€92.45', 'Drift Ice Company', '€318.00', 'Quill & Sons', '€45.60']];
  let mode = 'idle', events = [], start = 0, run = 0;
  const page = n => { sheet.classList.remove('turn'); sheet.replaceChildren(...[0, 1, 2, 3, 4].map(i => { const b = document.createElement('button'); b.className = 'inv'; b.style.setProperty('--i', i); b.innerHTML = `${PAGES[n][i * 2].replace('&', '&amp;')}<span>${4 + i * 2 + n * 7} Jan</span><span>${PAGES[n][i * 2 + 1]}</span><b>Approve</b>`; return b; })); void sheet.offsetWidth; if (n) sheet.classList.add('turn'); };
  const done = () => sheet.querySelectorAll('.ok').length, approve = b => { if (b && !b.classList.contains('ok')) { b.classList.add('ok'); b.querySelector('b').textContent = 'Approved'; } };
  const at = e => { const r = win.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }, ring = (x, y) => { const n = document.createElement('i'); n.className = 'ring'; n.style.left = x * 100 + '%'; n.style.top = y * 100 + '%'; win.append(n); setTimeout(() => n.remove(), 600); };
  const clear = () => { trail.width = win.clientWidth * devicePixelRatio; trail.height = win.clientHeight * devicePixelRatio; pen.lineWidth = 3 * devicePixelRatio; pen.lineCap = 'round'; pen.strokeStyle = 'rgba(75,92,255,.75)'; }, line = (a, b) => { if (!a) return; pen.beginPath(); pen.moveTo(a[0] * trail.width, a[1] * trail.height); pen.lineTo(b[0] * trail.width, b[1] * trail.height); pen.stroke(); };
  const reset = () => { run++; mode = 'idle'; room.classList.remove('recording'); page(0); clear(); ghost.style.opacity = 0; };
  const record = () => { reset(); mode = 'recording'; events = []; start = 0; room.classList.add('recording'); word.textContent = 'Stop and repeat'; say.textContent = 'Recording. Approve the five invoices.'; };
  const add = (p, down) => { if (!start) start = performance.now(); const last = events.at(-1); line(last && [last.x, last.y], p); events.push({ t: performance.now() - start, x: p[0], y: p[1], down }); };
  async function replay() {
    const clicks = events.filter(e => e.down).length; if (!clicks) { say.textContent = 'Nothing clicked yet. Approve an invoice first.'; return; }
    const mine = ++run, first = done(), speed = Math.max(1, events.at(-1).t / 3200); mode = 'playing'; room.classList.remove('recording'); word.textContent = 'Stop'; await wait(500); let total = 0;
    for (let n = 1; n < 3 && mine === run; n++) {
      page(n); clear(); say.textContent = `Now it’s doing page ${n + 1} of 3 by itself. Your mouse is yours.`; await wait(500); ghost.style.opacity = 1; let i = 0; const t0 = performance.now(), size = [win.clientWidth, win.clientHeight];
      await new Promise(end => { const step = () => { if (mine !== run) return end(); const t = (performance.now() - t0) * speed;
        while (i < events.length && events[i].t <= t) { const e = events[i]; line(i && [events[i - 1].x, events[i - 1].y], [e.x, e.y]); if (e.down) { ring(e.x, e.y); const r = win.getBoundingClientRect(), x = r.left + e.x * r.width, y = r.top + e.y * r.height; approve([...sheet.children].find(b => { const q = b.getBoundingClientRect(); return x >= q.left && x <= q.right && y >= q.top && y <= q.bottom; })); } i++; }
        const a = events[Math.max(0, i - 1)], b = events[Math.min(i, events.length - 1)], f = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 1; ghost.style.transform = `translate(${(a.x + (b.x - a.x) * f) * size[0]}px,${(a.y + (b.y - a.y) * f) * size[1]}px)`;
        i < events.length ? requestAnimationFrame(step) : end(); }; requestAnimationFrame(step); });
      if (mine !== run) return; total += done(); await wait(650);
    }
    if (mine !== run) return; mode = 'idle'; ghost.style.opacity = 0; word.textContent = 'Record again'; say.textContent = `You approved ${first}. It approved the other ${total}.`;
  }
  win.addEventListener('pointermove', e => { if (mode === 'recording' && e.pointerType === 'mouse') { const last = events.at(-1); if (!last || performance.now() - start - last.t > 14) add(at(e), false); } });
  sheet.addEventListener('click', e => { const b = e.target.closest('.inv'); if (!b || mode === 'playing') return; if (mode === 'idle') { approve(b); say.textContent = 'That was one by hand. Press Record and Firepad learns it.'; return; }
    const q = b.getBoundingClientRect(), p = at(e.detail ? e : { clientX: q.left + q.width * .88, clientY: q.top + q.height / 2 }); add(p, true); ring(...p); approve(b); if (done() === 5) replay(); });
  button.addEventListener('click', () => mode === 'recording' ? replay() : mode === 'playing' ? (reset(), word.textContent = 'Record', say.textContent = 'Stopped. Press Record to try again.') : record());
  page(0); clear(); addEventListener('resize', () => mode === 'idle' && clear()); }

// ---- Slipfeed: a file goes into the folder, paper comes out under the window
{ const tray = $('#tray'), say = $('#ssay'), win = $('#slipfeed .window'), NAMES = [['Priya Raman', '21 Castle Street', 'Leeds LS1 4DT'], ['Anna Keller', 'Gartenstraße 3', '80331 München'], ['Tomas Okafor', '8 Orchard Rise', 'Bristol BS6 7QT'], ['Mara Lindqvist', 'Kanalgatan 5', '411 03 Göteborg']]; let no = 1043, busy = 0, heap = [];
  const label = (n, w) => `<b>Priority parcel</b><hr>Ship to<strong>${w.join('<br>')}</strong><hr>Order ${n}`, slip = (n, w) => `<strong>Packing slip</strong>Order ${n}<br>${w[0]}<br><br><ul><li>Enamel mug<b>2</b></li><li>Tea towel<b>1</b></li><li>Beeswax candle<b>4</b></li></ul>`;
  const print = async (kind, html, x) => { const n = document.createElement('div'), tall = kind === 'label' ? 226 : 291; n.className = 'sheetout ' + kind; n.innerHTML = html; n.style.left = x + '%'; tray.append(n); heap.push(n); if (heap.length > 7) heap.shift().remove();
    const turn = (Math.random() - .5) * 16, side = (Math.random() - .5) * 60; await n.animate([{ transform: `translateY(-${tall}px)` }, { transform: `translateY(-${tall * .55}px)`, offset: .4 }, { transform: `translateY(-${tall * .5}px)`, offset: .5 }, { transform: 'translateY(-8px)' }], { duration: calm ? 1 : 1150, easing: 'linear', fill: 'forwards' }).finished;
    n.animate([{ transform: 'translateY(-8px)' }, { transform: `translate(${side}px,${46 + Math.random() * 24}px) rotate(${turn}deg)` }], { duration: calm ? 1 : 520, easing: 'cubic-bezier(.4,0,.7,1)', fill: 'forwards' }); };
  $$('[data-save]').forEach(b => b.addEventListener('click', async () => { if (busy > 2) return; busy++; const both = b.dataset.save === 'order', who = NAMES[no % 4], n = no++;
    const f = document.createElement('div'), a = b.getBoundingClientRect(), z = win.getBoundingClientRect(); f.className = 'pdf'; f.textContent = 'PDF'; document.body.append(f); say.textContent = 'Saved to the folder.';
    await f.animate([{ transform: `translate(${a.left + a.width / 2 - 23}px,${a.top - 40}px) scale(.6)`, opacity: 0 }, { transform: `translate(${a.left + a.width / 2 - 23}px,${a.top - 70}px)`, opacity: 1, offset: .3 }, { transform: `translate(${z.left + z.width * .22}px,${z.top + 4}px) scale(.3)`, opacity: 1 }], { duration: calm ? 1 : 850, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both' }).finished; f.remove();
    const x = 6 + Math.random() * 20; await Promise.all(both ? [print('label', label(n, who), x), print('page', slip(n, who), 52 + Math.random() * 14)] : [print('label', label(n, who), x + Math.random() * 44)]);
    say.textContent = both ? 'One PDF, two printers. The label went to one, the packing slip to the other.' : `Order ${n} printed. You didn’t open a print window.`; busy--; })); }

// ---- films: a moving preview under the mouse, the whole film with sound on click
const FILMS = { firepad: ['#17181c', 'See Firepad', 'https://firepad.cloudsforge.com', 16 / 9, 'firepad'], slipfeed: ['#0a3a29', 'See Slipfeed', 'https://slipfeed.cloudsforge.com', 16 / 9, 'slipfeed'], ...Object.fromEntries([['tutorial', 16 / 9], ['fix', 9 / 16], ['approve', 9 / 16], ['background', 9 / 16]].map(([n, r]) => [n, ['#17181c', 'See Firepad', 'https://firepad.cloudsforge.com', r, 'clip-' + n]])) };
{ const box = $('#player'), v = box.querySelector('video'), link = box.querySelector('a'); let from;
  const grow = f => document.startViewTransition && !calm ? document.startViewTransition(f) : (f(), { finished: Promise.resolve() });
  $$('[data-film]').forEach(b => { b.addEventListener('click', () => { const [bg, text, href, r, file] = FILMS[b.dataset.film]; from = b.querySelector('.pic'); box.style.setProperty('--room', bg); box.style.setProperty('--r', r); link.textContent = text; link.href = href; v.replaceChildren(); v.poster = `/films/${file}.${file.startsWith('clip') ? 'jpg' : 'webp'}`; v.src = `/films/${file}.mp4`;
      if (!file.startsWith('clip')) { const t = document.createElement('track'); Object.assign(t, { kind: 'captions', srclang: 'en', label: 'English', src: `/films/${file}.vtt` }); v.append(t); }
      if (from) from.style.viewTransitionName = 'film'; const t = grow(() => { if (from) from.style.viewTransitionName = ''; v.style.viewTransitionName = 'film'; box.showModal(); document.documentElement.style.overflow = 'hidden'; }); v.play().catch(() => {}); t.finished.then(() => { v.style.viewTransitionName = ''; }); });
    const p = b.querySelector('.pic video'); if (p && !calm) { const go = () => { if (!p.src) p.src = p.dataset.src; p.play().then(() => b.classList.add('live')).catch(() => {}); }, no = () => { b.classList.remove('live'); p.pause(); }; b.addEventListener('pointerenter', go); b.addEventListener('focus', go); b.addEventListener('pointerleave', no); b.addEventListener('blur', no); } });
  box.querySelector('.shut').addEventListener('click', () => box.close()); box.addEventListener('click', e => { if (e.target === box || e.target.className === 'frame') box.close(); }); box.addEventListener('close', () => { v.pause(); v.removeAttribute('src'); v.load(); document.documentElement.style.overflow = ''; }); }
