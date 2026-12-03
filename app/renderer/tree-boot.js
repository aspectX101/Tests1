'use strict';
// H1T.CC boot animation for the winter design (about 6 s, canvas, 60 fps): a Christmas tree rendered as a grid of code,
// like a 3D model drawn in a terminal.
//   1 Night     – starry sky, falling snow, a disc of white code (the snow on the ground) and a trunk fade in
//   2 Grow      – the tree prints itself row by row from the bottom up, a bright line at the front of the growth.
//                 Four tiers of branches, each wider at the bottom with a curved, drooping edge and a shadow under the
//                 tier above; light from the upper left, glowing edges, and branch strands that slide across as it turns.
//   3 Decorate  – baubles of coloured code light up one by one, then a star of golden code appears on top
//   4 Into app  – as soon as the tweaker is ready, every cell drifts up like snow and the winter dashboard shows through
//                 (the canvas clears itself). If the app needs longer, the tree keeps turning.
// The 3D shape is projected onto the character grid once; each frame only shades the cells and copies pre-rendered
// glyphs. Active only when <html> has .tree-boot (boot-head.js picks it in the winter design and sets H1T_BOOT_MS).
(() => {
  if (!document.documentElement.classList.contains('tree-boot')) return;
  const splash = document.getElementById('splash');
  if (!splash) return;
  const W = 1280, H = 720, DUR = 6.0;
  const T_DISC = 0.15, T_TRUNK = 0.5, T_GROW = 0.9, T_GROWN = 3.4, T_BAUBLE = 3.2, T_STAR = 4.3;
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
    'HwSchMode', 'TcpAckFrequency', 'powercfg/setactive', 'fivem.exe', 'Restore-Backup', 'SafeMode.ps1', '{"ok":true}', 'H1T.CC',
    'tweak.apply()', 'backup.create()', 'MMCSS', 'Priority=6', 'Get-TweakerCatalog', 'license.verify()', 'const_fps=60'].join(';');
  const CHARS = [...new Set(TEXT + '.:-*#@%&8+=')];

  // ---------- glyph atlas: every character once, in white ----------
  const CW = 6, CH = 9, FONT = '700 10px Consolas, "Cascadia Mono", monospace';
  const atlas = document.createElement('canvas'), glyph = new Map();
  (() => {
    const cw = 8, chh = 12; atlas.width = cw * CHARS.length; atlas.height = chh;
    const g = atlas.getContext('2d'); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = FONT;
    CHARS.forEach((c, i) => { g.fillText(c, i * cw + cw / 2, chh / 2); glyph.set(c, i * cw); });
  })();
  function put(g, c, x, y, a) {
    const gx = glyph.get(c) ?? 0; g.globalAlpha = a; g.drawImage(atlas, gx, 0, 8, 12, x - 4, y - 6, 8, 12);
  }

  // ---------- the tree, projected onto the character grid once ----------
  const CX = W / 2, BASE = 586, HT = 452, R = 236, TILT = 0.24;
  // tiers: bottom height b, top height t (0 = ground, 1 = tip), radius at the bottom (share of R), radius at the top
  const TIERS = [[0, 0.4, 1, 0.42], [0.3, 0.63, 0.8, 0.32], [0.52, 0.83, 0.6, 0.22], [0.73, 1, 0.38, 0]];
  const cells = new Map(); // "col,row" -> front-most surface sample
  for (let k = 0; k < TIERS.length; k++) {
    const [b, t, rb, rt] = TIERS[k];
    for (let i = 0; i <= 220; i++) {
      const f = i / 220, h = b + (t - b) * f, r = R * (rb + (rt - rb) * f), yc = BASE - h * HT;
      for (let j = 0; j <= 260; j++) {
        const a = -Math.PI / 2 + (Math.PI * j) / 260, z = Math.cos(a);
        // the lower edge of each tier droops a little (branch tips bending down)
        const droop = (1 - f) * (1 - f) * 10 * (0.6 + 0.4 * z);
        const x = CX + r * Math.sin(a), y = yc + r * TILT * z + droop;
        const col = Math.round((x - CX) / CW), row = Math.round((BASE - y) / CH), key = `${col},${row}`;
        const depth = z * r + k * 0.01, prev = cells.get(key);
        if (!prev || depth > prev.depth) cells.set(key, { col, row, depth, a, h, f, k, z });
      }
    }
  }
  let cursor = 0;
  const tree = [...cells.values()].sort((p, q) => q.row - p.row || p.col - q.col).map((c) => {
    const ch = TEXT[cursor++ % TEXT.length];
    return { x: CX + c.col * CW, y: BASE - c.row * CH, a: c.a, h: c.h, f: c.f, k: c.k, ch, jit: rnd(), tw: rnd() * TAU };
  });
  const L = [-0.55, 0.55, 0.63]; // light from the upper left, in front
  function shade(c, spin) {
    const th = c.a + spin, sa = Math.sin(c.a), ca = Math.cos(c.a);
    const lam = Math.max(0, sa * L[0] + 0.45 * L[1] + ca * L[2]);
    // branch strands: wide bright ridges with dark gaps that slide across as the tree turns
    const strands = Math.pow(0.5 + 0.5 * Math.cos(th * 7 + c.f * 2.2 + c.k * 1.7), 1.6);
    const rim = ss(0.78, 1, Math.abs(sa));
    const shadow = 0.3 + 0.7 * ss(0, 0.28, c.f); // dark under the tier above
    const tips = ss(0.86, 1, c.f) * 0.35;          // the drooping lower edge of each tier catches the light
    return clamp((0.45 + 0.55 * lam) * (0.25 + 0.75 * strands) * shadow + rim * 0.4 + tips, 0, 1.15);
  }
  // baubles: fixed spots on the tree that turn with it, lit one by one
  const BAUBLE_COLORS = ['#ffd166', '#7fcfff', '#ff6ad5', '#b58cff', '#fff1d0', '#ffb347'];
  const baubles = [];
  for (let n = 0; n < 30; n++) {
    const k = n % 4 === 3 ? 3 : n % 3, [b, t, rb, rt] = TIERS[k], f = 0.35 + rnd() * 0.6;
    baubles.push({ k, h: b + (t - b) * f, r: R * (rb + (rt - rb) * f), theta: rnd() * TAU, color: BAUBLE_COLORS[n % BAUBLE_COLORS.length], t: T_BAUBLE + rnd() * 1.0 });
  }
  baubles.sort((p, q) => p.t - q.t);
  const glow = (color, r) => { const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, color); gr.addColorStop(0.35, color + '99'); gr.addColorStop(1, color + '00'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); return c; };
  const baubleGlow = new Map(BAUBLE_COLORS.map((c) => [c, glow(c, 24)]));
  const starGlow = glow('#ffd166', 80);
  // the star: cells inside a five-pointed star of golden code
  const STAR_Y = BASE - HT - 30, star = [];
  (() => {
    const pts = []; for (let k = 0; k < 10; k++) { const rr = k % 2 ? 15 : 38, an = -Math.PI / 2 + (k * Math.PI) / 5; pts.push([Math.cos(an) * rr, Math.sin(an) * rr * 1.05]); }
    const inside = (x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    for (let row = -5; row <= 5; row++) for (let col = -8; col <= 8; col++) {
      const x = col * CW, y = row * CH;
      if (inside(x, y)) star.push({ x: CX + x, y: STAR_Y + y, edge: !inside(x - CW, y) || !inside(x + CW, y) || !inside(x, y - CH) || !inside(x, y + CH), ch: '*#@'[(row + col + 9) % 3] });
    }
  })();

  // ---------- sky, snow on the ground, trunk, falling snow ----------
  const sky = document.createElement('canvas'); sky.width = W; sky.height = H;
  (() => {
    const g = sky.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#02050c'); gr.addColorStop(0.6, '#061026'); gr.addColorStop(1, '#0e2048');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 280; i++) { g.globalAlpha = 0.2 + rnd() * 0.7; g.fillStyle = '#eef4ff'; g.beginPath(); g.arc(rnd() * W, rnd() * H * 0.85, 0.4 + rnd() * 1.1, 0, TAU); g.fill(); }
  })();
  const disc = [];
  for (let row = -8; row <= 8; row++) for (let col = -48; col <= 48; col++) {
    const x = col * CW, y = row * CH, d = (x / 285) ** 2 + (y / 66) ** 2;
    // cells behind the tree stay empty: the lowest branches cover the snow
    if (d <= 1 && rnd() > d * 0.45 && !cells.has(`${col},${Math.round((BASE - (BASE + 20 + y)) / CH)}`)) disc.push({ x: CX + x, y: BASE + 20 + y, ch: d < 0.45 ? '#%@*'[(col + row + 48) % 4] : TEXT[(col * 7 + row * 13 + 400) % TEXT.length], a: 0.6 + 0.4 * (1 - d), tw: rnd() * TAU, jit: rnd() });
  }
  const trunk = [];
  for (let row = 0; row < 7; row++) for (let col = -3; col <= 3; col++) trunk.push({ x: CX + col * CW, y: BASE + 14 - row * CH, ch: '#' });
  const snow = Array.from({ length: 140 }, () => ({ x: rnd() * W, y: rnd() * H, r: 0.6 + rnd() * 1.5, v: 14 + rnd() * 24, p: rnd() * TAU }));

  // ---------- drawing ----------
  const treeLayer = document.createElement('canvas'), tl = treeLayer.getContext('2d');
  const bloom = document.createElement('canvas'), bl = bloom.getContext('2d');
  function drawTree(t, grow, dissolve) {
    tl.setTransform(1, 0, 0, 1, 0, 0); tl.globalCompositeOperation = 'source-over'; tl.clearRect(0, 0, treeLayer.width, treeLayer.height);
    tl.setTransform(fitS, 0, 0, fitS, fitX, fitY);
    const spin = t * 0.75, bright = [];
    for (const c of tree) {
      const ahead = grow - c.h; if (ahead < -0.04 * c.jit) continue;
      let b = shade(c, spin);
      const front = ahead < 0.035; // the printing line at the front of the growth
      let x = c.x, y = c.y, a = clamp(0.12 + b, 0.12, 1);
      if (dissolve > 0) { const k = clamp(dissolve * 1.7 - c.jit * 0.7, 0, 1); x += (c.jit - 0.5) * 140 * k; y -= (110 + 280 * c.jit) * k * k; a *= 1 - k; b *= 1 - k; }
      if (a < 0.03) continue;
      // the brightness also picks the character: dots in the dark, code in between, dense blocks in the light
      const ch = b < 0.28 ? '.:-'[(c.jit * 3) | 0] : b > 0.72 ? '#%@&8'[(c.jit * 5) | 0] : c.ch;
      put(tl, ch, x, y, a);
      if (front || b > 0.92) bright.push([ch, x, y, front ? 0.95 : (b - 0.92) * 3]);
    }
    // colour: deep pine green at the bottom, fresh green at the top
    tl.setTransform(1, 0, 0, 1, 0, 0); tl.globalAlpha = 1; tl.globalCompositeOperation = 'source-in';
    const gr = tl.createLinearGradient(0, fitY + (BASE - HT) * fitS, 0, fitY + BASE * fitS);
    gr.addColorStop(0, '#c8ffd4'); gr.addColorStop(0.3, '#5cf08a'); gr.addColorStop(1, '#22c25c');
    tl.fillStyle = gr; tl.fillRect(0, 0, treeLayer.width, treeLayer.height); tl.globalCompositeOperation = 'source-over';
    // glowing edges and the printing line in near-white on top
    tl.setTransform(fitS, 0, 0, fitS, fitX, fitY);
    for (const [ch, x, y, a] of bright) put(tl, ch, x, y, Math.min(1, a) * 0.85);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(treeLayer, 0, 0);
    bl.clearRect(0, 0, bloom.width, bloom.height); bl.drawImage(treeLayer, 0, 0, bloom.width, bloom.height);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.setTransform(fitS, 0, 0, fitS, fitX, fitY);
    // baubles: small clusters of coloured code on the front of the turning tree
    for (const bb of baubles) {
      const on = ss(bb.t, bb.t + 0.25, t); if (on <= 0) break;
      if (bb.h > grow) continue;
      const a = bb.theta + spin, z = Math.cos(a); if (z < 0.05) continue;
      const sx = Math.round((bb.r * Math.sin(a)) / CW), sy = Math.round((bb.h * HT - bb.r * TILT * z) / CH);
      let x = CX + sx * CW, y = BASE - sy * CH, al = on * (0.4 + 0.6 * z);
      if (dissolve > 0) { const k = clamp(dissolve * 1.5 - 0.1, 0, 1); y -= 240 * k * k; al *= 1 - k; }
      const tw = 0.8 + 0.2 * Math.sin(t * 6 + bb.theta * 5);
      ctx.globalAlpha = al * tw * 0.9; ctx.drawImage(baubleGlow.get(bb.color), x - 18, y - 18, 36, 36);
      ctx.globalAlpha = al; ctx.fillStyle = bb.color; ctx.font = FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const [dx, dy] of [[0, 0], [CW, 0], [0, CH], [CW, CH]]) ctx.fillText('@', x + dx - CW / 2, y + dy - CH / 2);
    }
    ctx.globalAlpha = 1;
  }
  function drawStar(t, dissolve) {
    const on = ss(T_STAR, T_STAR + 0.3, t); if (on <= 0) return;
    const lift = dissolve * dissolve * 260, a = on * (1 - dissolve), flash = Math.exp(-(((t - T_STAR - 0.15) / 0.12) ** 2)), pulse = 1 + 0.06 * Math.sin(t * 4);
    ctx.globalAlpha = a * (0.6 + 0.4 * flash); const gs = 50 * pulse * (1 + flash); ctx.drawImage(starGlow, CX - gs, STAR_Y - lift - gs, gs * 2, gs * 2);
    ctx.font = FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const shown = Math.ceil(star.length * on);
    for (let i = 0; i < shown; i++) { const s = star[i]; ctx.globalAlpha = a; ctx.fillStyle = s.edge ? '#fff6d6' : '#ffc93d'; ctx.fillText(s.ch, s.x, s.y - lift); }
    ctx.globalAlpha = 1;
  }
  function drawGround(t, grow, dissolve) {
    const on = ss(T_DISC, T_DISC + 0.5, t);
    for (const d of disc) {
      let y = d.y, a = on * d.a * (0.75 + 0.25 * Math.sin(t * 2.2 + d.tw));
      if (dissolve > 0) { const k = clamp(dissolve * 1.6 - d.jit * 0.6, 0, 1); y -= 60 * k; a *= 1 - k; }
      if (a > 0.03) put(ctx, d.ch, d.x, y, a);
    }
    // the trunk: it rises first and fades as the lowest branches grow over it
    const tr = ss(T_TRUNK, T_TRUNK + 0.4, t) * (1 - ss(0.02, 0.12, grow)) * (1 - dissolve);
    if (tr > 0) {
      ctx.globalAlpha = tr; ctx.fillStyle = '#9b6a3a'; ctx.font = FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const shown = Math.ceil(trunk.length * tr);
      for (let k = 0; k < shown; k++) if (grow < 0.02 || trunk[k].y > BASE + 2) ctx.fillText(trunk[k].ch, trunk[k].x, trunk[k].y);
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
    const grow = reduced ? 1.05 : ss(T_GROW, T_GROWN, t) * 1.05;
    drawGround(t, grow, reveal);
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
