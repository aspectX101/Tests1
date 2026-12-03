'use strict';
// H1T.CC boot animation for the winter design (about 6 s, canvas, 60 fps): a Christmas tree made of code.
//   1 Night     – starry sky, falling snow, a disc of white code (the snow on the ground) fades in
//   2 Grow      – a trunk of code rises, then the tree builds itself from the bottom up: a slowly turning 3D cone of
//                 green code with bright spiral bands (front glyphs bright, the back dim)
//   3 Decorate  – baubles light up one by one (gold, ice blue, violet, warm white), a golden star appears on top
//   4 Into app  – as soon as the tweaker is ready, the tree dissolves into snow that drifts up and away and the
//                 winter dashboard shows through (the canvas clears itself). If the app needs longer, the tree keeps turning.
// The glyphs are pre-rendered once into an atlas; each frame only copies them with their brightness.
// Active only when <html> has .tree-boot (boot-head.js picks it in the winter design and sets H1T_BOOT_MS).
(() => {
  if (!document.documentElement.classList.contains('tree-boot')) return;
  const splash = document.getElementById('splash');
  if (!splash) return;
  const W = 1280, H = 720, DUR = 6.0;
  const T_DISC = 0.15, T_TRUNK = 0.55, T_GROW = 0.95, T_GROWN = 3.35, T_BAUBLE = 3.2, T_STAR = 4.35;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = 'tree-boot-canvas'; canvas.setAttribute('aria-hidden', 'true');
  splash.append(canvas);
  const ctx = canvas.getContext('2d');

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ss = (a, b, t) => { const u = clamp((t - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const lin = (a, b, t) => clamp((t - a) / (b - a), 0, 1);
  const TAU = Math.PI * 2;
  let seed = 24122026;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 100000) / 100000; };

  // the tweaker's own vocabulary, read as one endless stream of characters
  const TEXT = ['Set-ItemProperty', 'HKLM:\\SYSTEM', 'Win32PrioritySeparation', 'NetworkThrottlingIndex', 'Invoke-Tweak', 'GameDVR_Enabled',
    'HwSchMode', 'TcpAckFrequency', 'powercfg /setactive', 'fivem.exe', 'Restore-Backup', 'SafeMode.ps1', '{"ok":true}', 'H1T.CC',
    'tweak.apply()', 'backup.create()', 'MMCSS', 'Priority = 6', 'Get-TweakerCatalog', 'license.verify()', 'const fps = 60'].join(' · ');
  const CHARS = [...new Set(TEXT.replace(/\s/g, ''))];

  // ---------- glyph atlas: every character in white at three sizes ----------
  const SIZES = [10, 12, 14];
  const atlas = document.createElement('canvas'), glyph = new Map();
  (() => {
    const cellW = 13, cellH = 19; atlas.width = cellW * CHARS.length; atlas.height = cellH * SIZES.length;
    const g = atlas.getContext('2d'); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center';
    SIZES.forEach((size, si) => {
      g.font = `600 ${size}px Consolas, "Cascadia Mono", monospace`;
      CHARS.forEach((c, ci) => { g.fillText(c, ci * cellW + cellW / 2, si * cellH + cellH / 2); glyph.set(`${si}:${c}`, [ci * cellW, si * cellH, cellW, cellH]); });
    });
  })();
  const sizeIndex = (px) => (px < 11 ? 0 : px < 13 ? 1 : 2);

  // ---------- the tree: rows of glyphs around a cone ----------
  const CX = W / 2, BASE = 570, HT = 410, R = 196, TILT = 0.27, ROWS = 50;
  let cursor = 0;
  const nextChars = (n) => { let s = ''; for (let i = 0; i < n; i++) { s += TEXT[cursor % TEXT.length]; cursor++; } return s.replace(/\s/g, '·'); };
  const rows = [];
  for (let i = 0; i < ROWS; i++) {
    const h = (i + 0.5) / ROWS, r = R * Math.pow(1 - h, 1.02) + 4, n = Math.max(3, Math.round((TAU * r) / 9.4));
    const px = 10 + 5 * (1 - h), si = sizeIndex(px), text = nextChars(n), off = rnd() * TAU;
    rows.push({ h, r, n, si, text, off, jit: Array.from({ length: n }, () => rnd()) });
  }
  // baubles: fixed spots on the cone, lit one by one
  const BAUBLE_COLORS = ['#ffd166', '#9fd4ff', '#c99bff', '#fff1d0', '#7ee0b0'];
  const baubles = [];
  for (let k = 0; k < 40; k++) {
    const i = 3 + Math.floor(rnd() * (ROWS - 7)), row = rows[i];
    baubles.push({ i, theta: rnd() * TAU, color: BAUBLE_COLORS[k % BAUBLE_COLORS.length], t: T_BAUBLE + rnd() * 1.1, size: 8 + rnd() * 3.5 * (1 - row.h) });
  }
  baubles.sort((a, b) => a.t - b.t);
  const glow = (color, r) => { const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, color); gr.addColorStop(0.35, color + 'aa'); gr.addColorStop(1, color + '00'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); return c; };
  const baubleGlow = new Map(BAUBLE_COLORS.map((c) => [c, glow(c, 24)]));
  const starGlow = glow('#ffd166', 80);

  // ---------- sky, snow on the ground, falling snow ----------
  const sky = document.createElement('canvas'); sky.width = W; sky.height = H;
  (() => {
    const g = sky.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#03070f'); gr.addColorStop(0.55, '#07112a'); gr.addColorStop(1, '#122650');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { g.globalAlpha = 0.2 + rnd() * 0.7; g.fillStyle = '#eef4ff'; g.beginPath(); g.arc(rnd() * W, rnd() * H * 0.8, 0.4 + rnd() * 1.1, 0, TAU); g.fill(); }
  })();
  const disc = []; // glyphs of the snow disc under the tree
  for (let i = 0; i < 420; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()), rx = 250 * d, ry = 62 * d;
    disc.push({ x: CX + Math.cos(a) * rx, y: BASE + 26 + Math.sin(a) * ry, c: TEXT[(i * 7) % TEXT.length].replace(/\s/, '*'), a: 0.35 + 0.65 * (1 - d * 0.6), tw: rnd() * TAU });
  }
  const trunk = [];
  for (let y = 0; y < 5; y++) for (let x = -2; x <= 2; x++) trunk.push({ x: CX + x * 7, y: BASE + 8 - y * 9, c: '#' });
  const snow = Array.from({ length: 140 }, () => ({ x: rnd() * W, y: rnd() * H, r: 0.6 + rnd() * 1.6, v: 14 + rnd() * 26, p: rnd() * TAU }));

  // ---------- drawing ----------
  const treeLayer = document.createElement('canvas'), tl = treeLayer.getContext('2d');
  const bloom = document.createElement('canvas'), bl = bloom.getContext('2d');
  function put(g, si, c, x, y, a) {
    const cell = glyph.get(`${si}:${c}`) || glyph.get(`${si}:*`) || glyph.get(`${si}:${CHARS[0]}`);
    g.globalAlpha = a; g.drawImage(atlas, cell[0], cell[1], cell[2], cell[3], x - cell[2] / 2, y - cell[3] / 2, cell[2], cell[3]);
  }
  function drawTree(t, grow, dissolve) {
    tl.setTransform(1, 0, 0, 1, 0, 0); tl.clearRect(0, 0, treeLayer.width, treeLayer.height); tl.setTransform(fitS, 0, 0, fitS, fitX, fitY);
    const spin = t * 0.85;
    // back half first (dim), then the front
    for (const front of [false, true]) {
      for (let i = 0; i < ROWS; i++) {
        const row = rows[i];
        if (row.h > grow) break;
        const fresh = clamp((grow - row.h) * 14, 0, 1), yc = BASE - row.h * HT;
        for (let j = 0; j < row.n; j++) {
          const a = (j / row.n) * TAU + row.off + spin, z = Math.cos(a);
          if ((z >= 0) !== front) continue;
          let x = CX + row.r * Math.sin(a), y = yc + row.r * TILT * z;
          const band = 0.5 + 0.5 * Math.sin((j / row.n) * TAU * 3 - row.h * 16 + row.off * 0.2);
          let alpha = (0.22 + 0.78 * ((z + 1) / 2)) * (0.5 + 0.5 * band) * (0.4 + 0.6 * fresh);
          if (dissolve > 0) {
            const k = clamp(dissolve * 1.6 - row.jit[j] * 0.6, 0, 1);
            x += (row.jit[j] - 0.5) * 160 * k; y -= (120 + 260 * row.jit[j]) * k * k; alpha *= 1 - k;
          }
          if (alpha > 0.02) put(tl, row.si, row.text[j], x, y, alpha);
        }
      }
    }
    // colour the tree: deep green at the bottom, bright mint at the top
    tl.setTransform(1, 0, 0, 1, 0, 0); tl.globalAlpha = 1; tl.globalCompositeOperation = 'source-in';
    const gr = tl.createLinearGradient(0, fitY + (BASE - HT) * fitS, 0, fitY + BASE * fitS);
    gr.addColorStop(0, '#eaffef'); gr.addColorStop(0.3, '#7cf5a6'); gr.addColorStop(1, '#27c46a');
    tl.fillStyle = gr; tl.fillRect(0, 0, treeLayer.width, treeLayer.height); tl.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(treeLayer, 0, 0);
    // glow: the tree scaled down and back up, added on top
    bl.clearRect(0, 0, bloom.width, bloom.height); bl.drawImage(treeLayer, 0, 0, bloom.width, bloom.height);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55; ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.setTransform(fitS, 0, 0, fitS, fitX, fitY);
    // baubles on the front of the turning cone
    for (const b of baubles) {
      const on = ss(b.t, b.t + 0.25, t); if (on <= 0) break;
      const row = rows[b.i]; if (row.h > grow) continue;
      const a = b.theta + spin, z = Math.cos(a); if (z < -0.15) continue;
      let x = CX + row.r * Math.sin(a), y = BASE - row.h * HT + row.r * TILT * z, al = on * (0.45 + 0.55 * (z + 0.15) / 1.15);
      if (dissolve > 0) { const k = clamp(dissolve * 1.5 - 0.1, 0, 1); y -= 240 * k * k; al *= 1 - k; }
      const twinkle = 0.85 + 0.15 * Math.sin(t * 6 + b.theta * 5), s = b.size * (0.6 + 0.4 * on) * twinkle;
      ctx.globalAlpha = al; ctx.drawImage(baubleGlow.get(b.color), x - s * 2.6, y - s * 2.6, s * 5.2, s * 5.2);
      ctx.globalAlpha = al; ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(x, y, s * 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(x - s * 0.17, y - s * 0.17, s * 0.15, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawStar(t, dissolve) {
    const on = ss(T_STAR, T_STAR + 0.35, t); if (on <= 0) return;
    const x = CX, y = BASE - HT - 22 - dissolve * dissolve * 260, a = on * (1 - dissolve);
    const pulse = 1 + 0.08 * Math.sin(t * 4), flash = Math.exp(-(((t - T_STAR - 0.18) / 0.12) ** 2));
    ctx.globalAlpha = a * (0.55 + 0.45 * flash); const gs = 44 * pulse * (1 + flash * 1.2); ctx.drawImage(starGlow, x - gs, y - gs, gs * 2, gs * 2);
    ctx.globalAlpha = a; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 0.8) * 0.06); ctx.scale(on * pulse, on * pulse);
    ctx.beginPath();
    for (let k = 0; k < 10; k++) { const rr = k % 2 ? 7.5 : 18, an = -Math.PI / 2 + (k * Math.PI) / 5; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(an) * rr, Math.sin(an) * rr); }
    ctx.closePath(); const sg = ctx.createLinearGradient(0, -18, 0, 18); sg.addColorStop(0, '#fff6d6'); sg.addColorStop(1, '#ffc23d'); ctx.fillStyle = sg; ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function drawGround(t, dissolve) {
    const on = ss(T_DISC, T_DISC + 0.5, t) * (1 - ss(0.2, 0.9, dissolve));
    if (on <= 0) return;
    ctx.fillStyle = '#eef4ff';
    for (const d of disc) { put(ctx, 0, d.c, d.x, d.y, on * d.a * (0.75 + 0.25 * Math.sin(t * 2.4 + d.tw))); }
    // the trunk
    // the trunk rises first and fades once the branches cover it
    const tr = ss(T_TRUNK, T_TRUNK + 0.4, t) * (1 - ss(T_GROW + 0.3, T_GROW + 0.9, t)) * (1 - dissolve);
    if (tr > 0) {
      ctx.globalAlpha = tr; ctx.fillStyle = '#8a5a2e'; ctx.font = '700 12px Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const shown = Math.ceil(trunk.length * tr);
      for (let k = 0; k < shown; k++) ctx.fillText(trunk[k].c, trunk[k].x, trunk[k].y);
    }
    ctx.globalAlpha = 1;
  }
  function drawSnow(dt, alpha) {
    ctx.fillStyle = '#ffffff';
    for (const f of snow) {
      f.y += f.v * dt; f.p += dt * 0.7; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      ctx.globalAlpha = alpha * 0.7; ctx.beginPath(); ctx.arc(f.x + Math.sin(f.p) * 8, f.y, f.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- frame ----------
  let fitS = 1, fitX = 0, fitY = 0;
  function resize() {
    const cw = splash.clientWidth || innerWidth, ch = splash.clientHeight || innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.7e6 / (cw * ch)));
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
    treeLayer.width = canvas.width; treeLayer.height = canvas.height;
    bloom.width = Math.max(1, canvas.width >> 3); bloom.height = Math.max(1, canvas.height >> 3);
    fitS = Math.max(canvas.width / W, canvas.height / H); fitX = (canvas.width - W * fitS) / 2; fitY = (canvas.height - H * fitS) / 2;
  }
  const REVEAL_MS = 1500;
  function frame(t, dt, reveal = 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const bg = (1 - ss(0.35, 1, reveal)) * ss(0, 0.35, t);
    ctx.setTransform(fitS, 0, 0, fitS, fitX, fitY);
    if (bg > 0) { ctx.globalAlpha = bg; ctx.drawImage(sky, 0, 0); ctx.globalAlpha = 1; }
    drawSnow(dt, bg);
    drawGround(t, reveal);
    const grow = reduced ? 1 : ss(T_GROW, T_GROWN, t) * 1.02;
    if (grow > 0) drawTree(t, grow, reveal);
    drawStar(reduced ? T_STAR + 1 : t, reveal);
  }

  // ---------- sound (synthesized): soft bells as the tree grows, a warm chord when the star lights up ----------
  // Off with "Startanimation > Sound" (localStorage h1tBootSound = '0') and with reduced motion.
  let audio = null;
  function startSound(startMs) {
    try { if (reduced || localStorage.getItem('h1tBootSound') === '0') return; } catch { /* no storage: play */ }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = new AC(); audio = { ac, ...buildSound(ac, ac.currentTime - (performance.now() - startMs) / 1000 + 0.03) };
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }
  function buildSound(ac, base) {
    const out = ac.createGain(), verb = ac.createConvolver(), wet = ac.createGain(); out.gain.value = 0.42; out.connect(ac.destination); wet.gain.value = 0.45; verb.connect(wet).connect(out);
    const ir = ac.createBuffer(2, ac.sampleRate * 2.5, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    verb.buffer = ir;
    const at = (t) => Math.max(ac.currentTime, base + t);
    const bell = (t, hz, peak = 0.12, dur = 1.6) => {
      const t0 = at(t), g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      for (const [mul, v] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) { const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine'; o.frequency.value = hz * mul; og.gain.value = v; o.connect(og).connect(g); o.start(t0); o.stop(t0 + dur + 0.05); }
      g.connect(out); const s = ac.createGain(); s.gain.value = 0.6; g.connect(s).connect(verb);
    };
    // a rising pentatonic line while the tree grows, sparkles for the baubles, a chord for the star
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
    scale.forEach((hz, k) => bell(T_GROW + k * ((T_GROWN - T_GROW) / scale.length), hz, 0.08));
    baubles.filter((_, k) => k % 3 === 0).forEach((b, k) => bell(b.t, scale[(k * 3) % scale.length] * 2, 0.035, 0.9));
    for (const hz of [523.25, 659.25, 783.99, 1046.5]) bell(T_STAR + 0.05, hz, 0.07, 2.6);
    const revealSound = (t0) => { for (const [k, hz] of [[0, 1318.5], [0.12, 1046.5], [0.24, 880], [0.36, 783.99]]) { const tt = Math.max(ac.currentTime, t0) + k; const g = ac.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(0.05, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 1.2); const o = ac.createOscillator(); o.frequency.value = hz; o.connect(g).connect(out); o.start(tt); o.stop(tt + 1.3); } };
    return { out, revealSound };
  }
  function stopSound() {
    if (!audio) return;
    const { ac, out } = audio; audio = null;
    try { out.gain.setTargetAtTime(0, ac.currentTime, 0.08); setTimeout(() => ac.close().catch(() => {}), 500); } catch { /* closed */ }
  }

  resize();
  window.addEventListener('resize', resize);
  for (const t of [1, 2.5, 4.5, 5.5]) frame(t, 0);
  const start = performance.now(), STEP = 1000 / 60;
  startSound(start);
  let raf = 0, due = 0, last = start, revealStart = 0;
  function tick(now) {
    if (!canvas.isConnected) { stopSound(); return; }
    raf = requestAnimationFrame(tick);
    if (now < due - 3) return;
    due = now - due > STEP ? now + STEP : due + STEP;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = reduced ? DUR : (now - start) / 1000;
    if (splash.classList.contains('out')) {
      if (!revealStart) { revealStart = now; try { audio?.revealSound?.(audio.ac.currentTime); } catch { /* no sound */ } setTimeout(stopSound, 2600); }
      frame(t, dt, lin(0, REVEAL_MS, now - revealStart));
      return;
    }
    frame(t, dt);
  }
  raf = requestAnimationFrame(tick);
  // Test/preview hooks: render any moment and the reveal (used by the frame captures).
  window.H1tTreeBoot = { renderAt: (t, reveal = 0) => { cancelAnimationFrame(raf); frame(t, 0, reveal); }, duration: DUR };
})();
