
/* global demo, setView, S, draw, booted */
{
  const N = (id, name, k, n, at, more) => demo.mk(id, name, k, n, at, more), NEW = N('L1042', 'Label 1042.pdf', 'L', 1042, 0), A = N('L1043', 'Order 1043.pdf', 'L', 1043, 5, { total: 2 }), C = N('S1043', 'Order 1043.pdf', 'S', 1043, 5, { total: 2, pages: [1] }), H = N('L1044', 'Label 1044.pdf', 'L', 1044, 11); let shown = '';
  const M = { before: ['list', () => ({})], printing: ['list', () => ({ jobs: [NEW, ...demo.OLD()], busy: 'z' })], printed: ['list', () => ({ jobs: [NEW, ...demo.OLD()] })], order: ['list', () => ({ jobs: [A, C, NEW, ...demo.OLD()], busy: 'b' })], pages: ['pages', () => ({ jobs: [A, C, NEW, ...demo.OLD()] })], held: ['list', () => ({ jobs: [{ ...H, state: 'held', slot: '', printer: demo.Z, why: 'The printer Zebra ZD421 was not found.' }, A, C, NEW, ...demo.OLD()], printers: [{ name: demo.B }] })], sent: ['list', () => ({ jobs: [H, A, C, NEW, ...demo.OLD()] })] };
  const box = s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
  window.show = { boxes: () => ({ all: [0, 0, innerWidth, innerHeight], list: box('#list'), file: box('#file'), side: box('#side'), bar: box('#bar') }), at(n) { if (shown === n) return; shown = n; const [v, x] = M[n]; chosen = null; only = 'all'; demo.set(x()); if (view !== v) setView(v); }, live() { if (shown === 'live') return; shown = 'live'; demo.fresh(); chosen = null; demo.set({ jobs: demo.OLD() }); if (view !== 'list') setView('list'); }, order: () => demo.print(demo.order()), label: () => demo.print([demo.order()[1]]), take: f => demo.take([...f]) };
  booted.then(() => new Promise(r => setTimeout(r, 60))).then(() => parent.postMessage({ demo: 'ready', app: 'slipfeed' }, location.origin));
}
