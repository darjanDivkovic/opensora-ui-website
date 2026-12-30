// Pixel fire: rising layered noise shapes the tongues, a blue-to-violet gradient colours them by heat.
// Few colours plus ordered dithering keep it crisp. Cells and gaps are whole screen pixels, so the grid stays even at any display scale or zoom.
const Fire = (() => {
  const EDGE = [[0, 40, 50, 210, 0], [.1, 44, 60, 225, .35], [.25, 30, 104, 255, .9], [.42, 70, 80, 255, 1], [.6, 128, 64, 255, 1]];
  const DARK = [...EDGE, [.8, 190, 112, 255, 1], [1, 236, 224, 255, 1]], LIGHT = [[0, 120, 180, 255, 0], [.1, 110, 180, 255, .5], [.25, 60, 140, 255, .9], [.42, 72, 96, 255, 1], [.6, 132, 82, 255, 1], [.8, 186, 128, 255, 1], [1, 232, 205, 255, 1]];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - .47);
  const N = 15;
  function palette(stops) {
    const out = new Uint8ClampedArray(N * 4);
    for (let i = 0; i < N; i++) {
      const v = i / (N - 1), n = Math.max(1, stops.findIndex(s => s[0] >= v)), a = stops[n - 1], b = stops[n], f = (v - a[0]) / (b[0] - a[0]);
      for (let c = 0; c < 4; c++) out[i * 4 + c] = (a[c + 1] + (b[c + 1] - a[c + 1]) * f) * (c === 3 ? 255 : 1);
    }
    return out;
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const PD = palette(DARK), PL = palette(LIGHT);
  // smooth value noise from a small random table
  const R = Float32Array.from({ length: 4096 }, Math.random);
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    const i0 = xi & 63, i1 = (xi + 1) & 63, j0 = (yi & 63) * 64, j1 = ((yi + 1) & 63) * 64;
    const a = R[i0 + j0], b = R[i1 + j0], c = R[i0 + j1], d = R[i1 + j1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // cell: size of one pixel on screen. tall(parentHeight): height of the flame area.
  function make(canvas, cell, tall) {
    const g = canvas.getContext('2d'), box = canvas.parentElement, small = document.createElement('canvas'), sg = small.getContext('2d');
    let dpr = 0, dev = 0, gap = 0; // screen pixels per cell and per gap
    let W = 0, H = 0, heat, img, sparks = [], t = Math.random() * 40, last = 0, power = .8, want = .8;
    function step() {
      t += .038; power += (want - power) * .05;
      const px = cell / 100; // noise is measured in screen pixels, so finer cells mean finer detail
      for (let x = 0; x < W; x++) {
        const X = x * px, reach = (.4 + .75 * noise(X * 1.1, t * .5)) * power;
        for (let row = 0; row < H; row++) {
          const up = row / H, Y = row * px;
          let h = 0;
          if (up < reach * 1.9) {
            const sx = X + Math.sin(Y * 2.1 - t * 2.6 + X * .8) * up * .16;
            const n = noise(sx * 3.4, Y * 1.05 - t * 2.1) * .5 + noise(sx * 7.5 + 9, Y * 2.3 - t * 3.6) * .32 + noise(sx * 16 + 31, Y * 5 - t * 5.5) * .18;
            h = (.96 - up / reach + (n - .5) * (.7 + up * 2.6)) * Math.min(1, (1 - up) * 3) * .92;
          }
          heat[(H - 1 - row) * W + x] = h < 0 ? 0 : h > 1 ? 1 : h;
        }
      }
      if (Math.random() < W / 420 * power) sparks.push({ x: Math.random() * W, y: H * (1 - .3 * power), v: .5 + Math.random() * .8, life: 1, s: Math.random() * 9 });
      sparks = sparks.filter(p => {
        p.y -= p.v; p.x += Math.sin(t * 3 + p.s) * .5; p.life -= .016;
        if (p.y < 0 || p.x < 0 || p.x >= W || p.life <= 0) return false;
        const i = (p.y | 0) * W + (p.x | 0); heat[i] = Math.max(heat[i], .3 + .55 * p.life);
        return true;
      });
    }
    function paint() {
      const d = img.data, pal = document.documentElement.dataset.theme === 'dark' ? PD : PL;
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const h = heat[i], p = h < .02 ? 0 : Math.min(N - 1, Math.max(0, Math.round(h * (N - 1) + BAYER[(x & 3) + ((y & 3) << 2)] * .9))) * 4, o = i * 4;
        d[o] = pal[p]; d[o + 1] = pal[p + 1]; d[o + 2] = pal[p + 2]; d[o + 3] = pal[p + 3];
      }
      sg.putImageData(img, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, canvas.width, canvas.height);
      for (let x = 1; x <= W; x++) g.clearRect(x * dev - gap, 0, gap, canvas.height);
      for (let y = 1; y <= H; y++) g.clearRect(0, y * dev - gap, canvas.width, gap);
    }
    function size() {
      const ratio = devicePixelRatio || 1, d = Math.max(3, Math.round(cell * ratio)), w = Math.ceil(box.clientWidth * ratio / d), h = Math.round(tall(innerHeight) * ratio / d);
      if (!w || !h || (w === W && h === H && ratio === dpr)) return;
      dpr = ratio; dev = d; gap = Math.max(1, Math.round(d / 4)); W = small.width = w; H = small.height = h;
      canvas.width = W * d; canvas.height = H * d; canvas.style.width = canvas.width / ratio + 'px'; canvas.style.height = canvas.height / ratio + 'px';
      heat = new Float32Array(W * H); img = g.createImageData(W, H); sparks = []; step(); paint();
    }
    // start exactly on a screen pixel, or the browser blurs and stretches some of the gaps
    let sx = 0, sy = 0;
    function snap() {
      const b = canvas.getBoundingClientRect(), off = v => { const f = v * dpr; return (Math.round(f) - f) / dpr; }, x = off(b.left - sx), y = off(b.top + scrollY - sy);
      if (Math.abs(x - sx) * dpr > .04 || Math.abs(y - sy) * dpr > .04) { sx = x; sy = y; canvas.style.left = x + 'px'; canvas.style.bottom = -y + 'px'; }
    }
    function loop(now) {
      requestAnimationFrame(loop);
      if (now - last < 40 || document.hidden || !W || !canvas.offsetParent) return;
      last = now; if (devicePixelRatio !== dpr) size(); snap(); if (!calm.matches) step(); paint();
    }
    new ResizeObserver(size).observe(box); requestAnimationFrame(loop);
    return { burn(on) { want = on ? 1.15 : .8; } };
  }
  return { make };
})();
