// The two PDF tools. Everything happens in this tab: pdf.js draws the pages, pdf-lib writes the new files.
import * as pdfjs from './pdf/pdf.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = '/files/pdf/pdf.worker.min.mjs';
const $ = s => document.querySelector(s), { PDFDocument, degrees } = window.PDFLib, box = $('#drop'), pick = $('#file'), note = $('#note'); let name = 'file', job = 0;
const save = async (doc, end) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await doc.save()], { type: 'application/pdf' })); a.download = `${name} ${end}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); note.textContent = `Saved “${a.download}”.`; };
const pages = n => `${n} ${n === 1 ? 'page' : 'pages'}`, draw = async (page, canvas, width) => { const one = page.getViewport({ scale: 1 }), view = page.getViewport({ scale: width / one.width }); canvas.width = Math.round(view.width); canvas.height = Math.round(view.height); await page.render({ canvas, viewport: view, background: '#fff' }).promise; return view; };

async function open(file) {
  if (!file) return; const mine = ++job; note.textContent = 'Opening…'; name = file.name.replace(/\.pdf$/i, '');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer()), shown = await pdfjs.getDocument({ data: bytes.slice(), wasmUrl: '/files/pdf/wasm/', standardFontDataUrl: '/files/pdf/fonts/', cMapUrl: '/files/pdf/cmaps/', cMapPacked: true }).promise, source = await PDFDocument.load(bytes); if (mine !== job) return;
    note.textContent = `${file.name}, ${pages(shown.numPages)}`; box.classList.add('small'); box.querySelector('b').textContent = 'Choose another PDF'; await use(shown, source, () => mine === job);
  } catch (e) { if (mine !== job) return; note.textContent = e.name === 'PasswordException' || /encrypt/i.test(e.message) ? 'This PDF is locked, so it can’t be changed here. Print it to “Microsoft Print to PDF” first and use that file.' : 'That file couldn’t be opened. Is it a PDF?'; }
}
pick.addEventListener('change', () => { open(pick.files[0]); pick.value = ''; });
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, e => { e.preventDefault(); box.classList.toggle('over', t === 'dragover'); if (t === 'drop') open(e.dataTransfer.files[0]); });

const use = $('#split') ? split() : fit();

function split() {
  const piles = { label: $('#label'), page: $('#page') }; let source;
  const count = () => { for (const k in piles) { const n = piles[k].children.length; $('#n' + k).textContent = n; $('#save' + k).disabled = !n; } };
  for (const k in piles) $('#save' + k).addEventListener('click', async () => { const out = await PDFDocument.create(), own = [...piles[k].children].map(b => +b.dataset.n); for (const p of await out.copyPages(source, own)) out.addPage(p); await save(out, k === 'label' ? 'labels' : 'full pages'); });
  return async (shown, from, still) => { source = from; $('#piles').hidden = false; for (const k in piles) piles[k].replaceChildren(); const todo = [];
    for (let n = 0; n < shown.numPages; n++) { const p = await shown.getPage(n + 1); if (!still()) return; const v = p.getViewport({ scale: p.userUnit || 1 }), short = Math.min(v.width, v.height), long = Math.max(v.width, v.height), k = short <= 330 && long <= 590 ? 'label' : 'page'; // 4 x 8 inches is 288 x 576, A6 is 298 x 420, A5 is 420 x 595
      const b = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('span'); b.dataset.n = n; b.append(c, t); t.textContent = `Page ${n + 1}`; b.title = `${(v.width / 72).toFixed(1)} x ${(v.height / 72).toFixed(1)} inches. Click to move it to the other pile.`; c.style.aspectRatio = v.width / v.height; piles[k].append(b); todo.push([p, c]);
      b.addEventListener('click', () => { const to = b.parentElement === piles.label ? piles.page : piles.label, after = [...to.children].find(o => +o.dataset.n > n); to.insertBefore(b, after || null); b.focus(); count(); }); }
    count(); for (const [p, c] of todo) { if (!still()) return; await draw(p, c, 260); } };
}

function fit() {
  const W = 288, H = 432, EDGE = 6, view = $('#view'), crop = $('#crop'), result = $('#result'); let source, port, r, turned = 0, sheets = 0;
  const show = () => { Object.assign(crop.style, { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' }); const pen = result.getContext('2d'), sw = r.w * view.width, sh = r.h * view.height, a = angle(), side = a % 180 !== 0, k = Math.min((result.width - 16) / (side ? sh : sw), (result.height - 16) / (side ? sw : sh)); pen.setTransform(1, 0, 0, 1, 0, 0); pen.fillStyle = '#fff'; pen.fillRect(0, 0, result.width, result.height); pen.translate(result.width / 2, result.height / 2); pen.rotate(a * Math.PI / 180); pen.imageSmoothingQuality = 'high'; pen.drawImage(view, r.x * view.width, r.y * view.height, sw, sh, -sw * k / 2, -sh * k / 2, sw * k, sh * k); };
  const angle = () => ((r.w * view.width > r.h * view.height ? 90 : 0) + turned) % 360; // clockwise, so a wide label ends up standing
  // The label is the biggest group of ink on the page. Groups are apart when an empty band of about 6 mm runs between them.
  const find = () => { const w = 200, h = Math.round(w * view.height / view.width), c = document.createElement('canvas'); c.width = w; c.height = h; const pen = c.getContext('2d', { willReadFrequently: true }); pen.imageSmoothingQuality = 'high'; pen.drawImage(view, 0, 0, w, h); const d = pen.getImageData(0, 0, w, h).data, ink = (x, y) => { const i = (y * w + x) * 4; return d[i] + d[i + 1] + d[i + 2] < 690; }, gap = 6;
    const cut = q => { let { x0, y0, x1, y1 } = q; const col = x => { for (let y = y0; y < y1; y++) if (ink(x, y)) return true; }, row = y => { for (let x = x0; x < x1; x++) if (ink(x, y)) return true; }; while (x0 < x1 && !col(x0)) x0++; while (x1 > x0 && !col(x1 - 1)) x1--; while (y0 < y1 && !row(y0)) y0++; while (y1 > y0 && !row(y1 - 1)) y1--; if (x0 >= x1 || y0 >= y1) return []; let best = [0];
      for (const [a, z, has, way] of [[x0, x1, col, 'x'], [y0, y1, row, 'y']]) { let run = 0; for (let i = a; i < z; i++) { if (has(i)) { if (run > best[0]) best = [run, way, i - run / 2]; run = 0; } else run++; } }
      const [size, way, at] = best, box = { x0, y0, x1, y1 }; if (size < gap) return [box]; const m = Math.round(at); return way === 'x' ? [...cut({ ...box, x1: m }), ...cut({ ...box, x0: m })] : [...cut({ ...box, y1: m }), ...cut({ ...box, y0: m })]; };
    const area = b => (b.x1 - b.x0) * (b.y1 - b.y0), b = cut({ x0: 0, y0: 0, x1: w, y1: h }).sort((a, z) => area(z) - area(a))[0]; if (!b || area(b) < w * h * .06) return { x: .03, y: .03, w: .94, h: .94 }; const x = Math.max(0, b.x0 - 1.5) / w, y = Math.max(0, b.y0 - 1.5) / h; return { x, y, w: Math.min(1, (b.x1 + 1.5) / w) - x, h: Math.min(1, (b.y1 + 1.5) / h) - y }; };
  const move = (corner, dx, dy) => { const least = .06; if (!corner) { r.x = Math.min(1 - r.w, Math.max(0, r.x + dx)); r.y = Math.min(1 - r.h, Math.max(0, r.y + dy)); } else { let a = r.x, b = r.y, c = r.x + r.w, d = r.y + r.h; if (corner[1] === 'w') a = Math.min(c - least, Math.max(0, a + dx)); else c = Math.max(a + least, Math.min(1, c + dx)); if (corner[0] === 'n') b = Math.min(d - least, Math.max(0, b + dy)); else d = Math.max(b + least, Math.min(1, d + dy)); r = { x: a, y: b, w: c - a, h: d - b }; } show(); };
  crop.addEventListener('pointerdown', e => { e.preventDefault(); crop.focus(); crop.setPointerCapture(e.pointerId); const corner = e.target.dataset.c; let was = [e.clientX, e.clientY]; const s = view.getBoundingClientRect(), go = m => { move(corner, (m.clientX - was[0]) / s.width, (m.clientY - was[1]) / s.height); was = [m.clientX, m.clientY]; }; crop.addEventListener('pointermove', go); const end = () => crop.removeEventListener('pointermove', go); crop.addEventListener('pointerup', end, { once: true }); crop.addEventListener('pointercancel', end, { once: true }); });
  crop.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); move(e.shiftKey && 'se', d[0] * .005, d[1] * .005); } });
  $('#turn').addEventListener('click', () => { turned = (turned + 90) % 360; show(); });
  $('#savefit').addEventListener('click', async () => { const out = await PDFDocument.create(), a = angle();
    for (const page of source.getPages()) { const box = page.getCropBox(), R = ((page.getRotation().angle % 360) + 360) % 360, u = r.x, v = r.y, U = r.x + r.w, V = r.y + r.h; // from the page as seen (0..1, top left) back to the page as stored
      const at = (x, y) => { const [a, b] = R === 90 ? [y, x] : R === 180 ? [1 - x, y] : R === 270 ? [1 - y, 1 - x] : [x, 1 - y]; return [box.x + a * box.width, box.y + b * box.height]; }, [x1, y1] = at(u, v), [x2, y2] = at(U, V), left = Math.min(x1, x2), right = Math.max(x1, x2), bottom = Math.min(y1, y2), top = Math.max(y1, y2), w = right - left, h = top - bottom;
      const T = (a + R) % 360, side = T % 180 !== 0, k = Math.min((W - EDGE * 2) / (side ? h : w), (H - EDGE * 2) / (side ? w : h)), dw = w * k, dh = h * k, pw = side ? dh : dw, ph = side ? dw : dh, x = (W - pw) / 2, y = (H - ph) / 2, sheet = out.addPage([W, H]); if (!page.node.Contents()) continue;
      const cutout = await out.embedPage(page, { left, right, bottom, top }), [ox, oy] = T === 90 ? [0, ph] : T === 180 ? [pw, ph] : T === 270 ? [pw, 0] : [0, 0]; sheet.drawPage(cutout, { x: x + ox, y: y + oy, width: dw, height: dh, rotate: degrees(-T) }); }
    await save(out, '4x6'); });
  return async (shown, from) => { source = from; sheets = shown.numPages; turned = 0; const page = await shown.getPage(1); $('#work').hidden = false; port = await draw(page, view, 1400); $('.sheetbox').style.setProperty('--shape', view.width / view.height); $('#which').textContent = sheets > 1 ? `All ${sheets} pages are cut the same way.` : ''; r = find(); show(); };
}
