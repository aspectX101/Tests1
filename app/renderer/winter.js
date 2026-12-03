'use strict';
/* Winter design (html.winter, chosen in Settings > Design): a night snow landscape behind the tweaker.
   - night sky with twinkling stars and a soft glow over the horizon, three layers of snowy mountains, snow-covered pines, snow drifts (one SVG)
   - fairy lights hanging under the top bar and above the sidebar logo (warm white, gold, ice blue, green), swinging
     gently and changing their pattern every 9 s: twinkle, chase, alternate, breathe
   - falling snow behind the interface: two depths of soft flakes and a few slowly turning snow crystals
   Everything is drawn here, no image files. With "reduce motion" the snow and lights stand still.
   Only active while <html> has .winter (boot-head.js sets it before the first paint). */
(() => {
  const root = document.documentElement;
  const NS = 'http://www.w3.org/2000/svg';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let seed = 1225;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 100000) / 100000; };
  const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };

  // ---------- landscape ----------
  // a soft mountain ridge: random peaks joined by smooth curves
  function ridge(w, base, amp, step, jag) {
    const pts = [];
    for (let x = -step; x <= w + step; x += step) pts.push([x, base - amp * (0.3 + 0.7 * Math.abs(Math.sin(x * 0.0023 + rnd() * 0.6))) - rnd() * jag]);
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; d += ` Q${x0 + (x1 - x0) * 0.5} ${Math.min(y0, y1) - jag * 0.4} ${x1} ${y1}`; }
    return d + ` L${w + step} 400 L${-step} 400 Z`;
  }
  function pine(g, x, ground, h) {
    const t = el('g', { class: 'ws-tree' }, g), w = h * 0.46, tiers = 5;
    el('rect', { x: x - h * 0.028, y: ground - h * 0.12, width: h * 0.056, height: h * 0.12, fill: '#20170f' }, t);
    for (let i = 0; i < tiers; i++) {
      const top = ground - h + (h * 0.8 * i) / tiers, bottom = top + h * 0.36, half = w * (0.3 + 0.7 * ((i + 1) / tiers)) / 2;
      const edge = [[x + half, bottom], [x + half * 0.62, bottom - h * 0.03], [x + half * 0.3, bottom + h * 0.008], [x - half * 0.05, bottom - h * 0.028], [x - half * 0.38, bottom + h * 0.004], [x - half * 0.7, bottom - h * 0.024], [x - half, bottom]];
      el('path', { d: `M${x} ${top} L${edge.map((p) => p.join(' ')).join(' L')} Z`, fill: i % 2 ? '#123a34' : '#0f322d' }, t);
      // snow lying on the branches: a thin band just above the lower edge, thicker in the middle
      const up = h * 0.045, band = edge.map(([px, py]) => [px, py - up]), back = band.slice().reverse().map(([px, py], k) => [px, py - h * (0.018 + 0.018 * Math.sin((k / (band.length - 1)) * Math.PI))]);
      el('path', { d: `M${band.map((p) => p.join(' ')).join(' L')} L${back.map((p) => p.join(' ')).join(' L')} Z`, fill: '#e8f0fc', opacity: 0.9 }, t);
    }
    el('path', { d: `M${x} ${ground - h} L${x + h * 0.035} ${ground - h + h * 0.07} L${x - h * 0.035} ${ground - h + h * 0.07} Z`, fill: '#f4f8ff' }, t);
  }
  // a snowman with hat, scarf, carrot nose and stick arms; the scarf end sways
  function snowman(g, x, ground, h) {
    const t = el('g', { class: 'ws-snowman' }, g), r1 = h * 0.24, r2 = h * 0.18, r3 = h * 0.13;
    const y1 = ground - r1, y2 = y1 - r1 - r2 * 0.78, y3 = y2 - r2 - r3 * 0.75;
    el('ellipse', { cx: x + 4, cy: ground, rx: r1 * 1.5, ry: r1 * 0.22, fill: '#a9b9d6', opacity: 0.6 }, t);
    for (const [cy, r] of [[y1, r1], [y2, r2], [y3, r3]]) el('circle', { cx: x, cy, r, fill: 'url(#wsBall)' }, t);
    el('path', { d: `M${x - r2 * 0.9} ${y2 - r2 * 0.1} L${x - r2 * 2.1} ${y2 - r2 * 0.9} M${x - r2 * 1.7} ${y2 - r2 * 0.6} L${x - r2 * 2.0} ${y2 - r2 * 1.1}`, stroke: '#3a2a1c', 'stroke-width': h * 0.018, 'stroke-linecap': 'round', fill: 'none' }, t);
    el('path', { d: `M${x + r2 * 0.9} ${y2 - r2 * 0.1} L${x + r2 * 2.0} ${y2 - r2 * 1.0} M${x + r2 * 1.6} ${y2 - r2 * 0.65} L${x + r2 * 1.95} ${y2 - r2 * 0.45}`, stroke: '#3a2a1c', 'stroke-width': h * 0.018, 'stroke-linecap': 'round', fill: 'none' }, t);
    for (const k of [-0.35, 0, 0.35]) el('circle', { cx: x, cy: y2 + k * r2 * 1.2, r: h * 0.016, fill: '#1b1f27' }, t);
    // scarf: a band around the neck and a hanging end
    el('path', { d: `M${x - r3 * 1.05} ${y3 + r3 * 0.72} Q${x} ${y3 + r3 * 1.05} ${x + r3 * 1.05} ${y3 + r3 * 0.72} L${x + r3 * 1.0} ${y3 + r3 * 0.98} Q${x} ${y3 + r3 * 1.32} ${x - r3 * 1.0} ${y3 + r3 * 0.98} Z`, fill: '#2f8f6b' }, t);
    const end = el('path', { class: 'ws-scarf', d: `M${x + r3 * 0.45} ${y3 + r3 * 1.05} L${x + r3 * 0.85} ${y3 + r3 * 2.1} L${x + r3 * 0.35} ${y3 + r3 * 2.15} Z`, fill: '#e2b04a' }, t);
    end.style.transformOrigin = `${x + r3 * 0.45}px ${y3 + r3 * 1.05}px`;
    // face
    el('circle', { cx: x - r3 * 0.35, cy: y3 - r3 * 0.2, r: h * 0.014, fill: '#1b1f27' }, t);
    el('circle', { cx: x + r3 * 0.35, cy: y3 - r3 * 0.2, r: h * 0.014, fill: '#1b1f27' }, t);
    el('path', { d: `M${x} ${y3 + r3 * 0.05} L${x + r3 * 0.95} ${y3 + r3 * 0.22} L${x} ${y3 + r3 * 0.32} Z`, fill: '#f08a2c' }, t);
    // hat
    el('rect', { x: x - r3 * 1.05, y: y3 - r3 * 0.95, width: r3 * 2.1, height: r3 * 0.22, rx: 2, fill: '#111520' }, t);
    el('rect', { x: x - r3 * 0.68, y: y3 - r3 * 1.95, width: r3 * 1.36, height: r3 * 1.05, rx: 2, fill: '#111520' }, t);
    el('rect', { x: x - r3 * 0.68, y: y3 - r3 * 1.12, width: r3 * 1.36, height: r3 * 0.16, fill: '#2f8f6b' }, t);
  }
  // a small cabin with a snowy roof, warm flickering windows and smoke from the chimney
  function cabin(g, x, ground, w) {
    const t = el('g', { class: 'ws-cabin' }, g), h = w * 0.62, top = ground - h;
    el('rect', { x: x + w * 0.62, y: top - w * 0.42, width: w * 0.12, height: w * 0.4, fill: '#2a1d15' }, t);
    el('rect', { x, y: top, width: w, height: h, fill: '#3a2618' }, t);
    for (let k = 1; k < 5; k++) el('path', { d: `M${x} ${top + (h * k) / 5} H${x + w}`, stroke: '#2a1b11', 'stroke-width': 1.2 }, t);
    el('path', { d: `M${x - w * 0.12} ${top + 2} L${x + w / 2} ${top - w * 0.42} L${x + w * 1.12} ${top + 2} Z`, fill: '#2a1b11' }, t);
    el('path', { d: `M${x - w * 0.16} ${top + 4} L${x + w / 2} ${top - w * 0.47} L${x + w * 1.16} ${top + 4} L${x + w * 1.05} ${top + 9} Q${x + w * 0.8} ${top + 4} ${x + w * 0.6} ${top + 10} Q${x + w * 0.3} ${top + 4} ${x - w * 0.05} ${top + 9} Z`, fill: '#eef4ff' }, t);
    for (const wx of [x + w * 0.14, x + w * 0.62]) {
      el('rect', { x: wx, y: top + h * 0.28, width: w * 0.24, height: h * 0.32, rx: 1.5, fill: '#ffcf7a', class: 'ws-window' }, t);
      el('path', { d: `M${wx + w * 0.12} ${top + h * 0.28} V${top + h * 0.6} M${wx} ${top + h * 0.44} H${wx + w * 0.24}`, stroke: '#3a2618', 'stroke-width': 1.4 }, t);
    }
    el('rect', { x: x + w * 0.42, y: top + h * 0.42, width: w * 0.16, height: h * 0.58, fill: '#24170f' }, t);
    for (let k = 0; k < 4; k++) { const c = el('circle', { cx: x + w * 0.68, cy: top - w * 0.46, r: w * 0.07, fill: '#c9d4e8', class: 'ws-smoke' }, t); c.style.animationDelay = `${k * 1.1}s`; }
  }
  function landscape() {
    const W = 1600, svg = el('svg', { class: 'ws-land', viewBox: `0 0 ${W} 400`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' });
    const defs = el('defs', {}, svg);
    const grad = (id, stops) => { const g = el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs); for (const [o, c] of stops) el('stop', { offset: o, 'stop-color': c }, g); };
    grad('wsFar', [[0, '#9fb6dc'], [0.18, '#3d5584'], [1, '#16233f']]);
    grad('wsMid', [[0, '#d6e3f7'], [0.16, '#4a6496'], [1, '#121d36']]);
    grad('wsSnow', [[0, '#f1f6ff'], [1, '#aebfdc']]);
    const ball = el('radialGradient', { id: 'wsBall', cx: 0.38, cy: 0.32, r: 0.75 }, defs); el('stop', { offset: 0, 'stop-color': '#ffffff' }, ball); el('stop', { offset: 1, 'stop-color': '#b8c7e2' }, ball);
    el('path', { d: ridge(W, 250, 150, 90, 22), fill: 'url(#wsFar)', opacity: 0.55 }, svg);
    el('path', { d: ridge(W, 305, 110, 70, 16), fill: 'url(#wsMid)', opacity: 0.8 }, svg);
    // a far row of small, misty pines, then the main row
    const far = el('g', { opacity: 0.45 }, svg);
    for (let i = 0; i < 40; i++) pine(far, (i / 39) * W + (rnd() - 0.5) * 30, 332 + rnd() * 6, 30 + rnd() * 26);
    const trees = el('g', {}, svg);
    for (let i = 0; i < 22; i++) { const x = (i / 21) * W + (rnd() - 0.5) * 70; pine(trees, x, 352 + rnd() * 10, 55 + rnd() * 95); }
    cabin(el('g', {}, svg), 760, 350, 74);
    el('path', { d: 'M0 352 Q200 330 420 350 T860 346 T1280 352 T1600 342 L1600 400 L0 400 Z', fill: 'url(#wsSnow)' }, svg);
    snowman(el('g', {}, svg), 1235, 384, 120);
    const near = el('g', {}, svg);
    for (const x of [40, 230, 1380, 1560]) pine(near, x, 392, 150 + rnd() * 50);
    el('path', { d: 'M0 380 Q260 362 520 384 T1100 380 T1600 376 L1600 400 L0 400 Z', fill: '#e3ecfa' }, svg);
    return svg;
  }
  function sky() {
    const s = document.createElement('div'); s.className = 'ws-sky';
    const svg = el('svg', { class: 'ws-stars', viewBox: '0 0 1600 600', preserveAspectRatio: 'xMidYMin slice', 'aria-hidden': 'true' }, s);
    for (let i = 0; i < 110; i++) {
      const c = el('circle', { cx: rnd() * 1600, cy: rnd() * 380, r: 0.5 + rnd() * 1.3, fill: '#eef4ff', opacity: 0.25 + rnd() * 0.6 }, svg);
      if (i % 4 === 0) { c.setAttribute('class', 'ws-twinkle'); c.style.animationDelay = `${(rnd() * 4).toFixed(2)}s`; }
    }
    return s;
  }

  // ---------- fairy lights ----------
  const BULBS = ['#ffe6a8', '#ffd166', '#9fd4ff', '#8ee6b0', '#fff4dc'];
  function lights(host, width, swags, sag) {
    host.textContent = '';
    const h = sag + 26, svg = el('svg', { width, height: h, viewBox: `0 0 ${width} ${h}`, 'aria-hidden': 'true' }, host);
    svg.style.width = `${width}px`; svg.style.height = `${h}px`;
    const seg = width / swags; let n = 0;
    for (let s = 0; s < swags; s++) {
      const x0 = s * seg, x1 = x0 + seg, cx = (x0 + x1) / 2;
      el('path', { d: `M${x0} 4 Q${cx} ${4 + sag * 2} ${x1} 4`, class: 'ws-wire' }, svg);
      const count = Math.max(4, Math.round(seg / 46));
      for (let i = 1; i < count; i++) {
        const t = i / count, x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1, y = (1 - t) * (1 - t) * 4 + 2 * (1 - t) * t * (4 + sag * 2) + t * t * 4;
        // the outer group hangs the bulb on the wire, the inner one swings it (CSS) around the socket
        const hang = el('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((t - 0.5) * 40).toFixed(1)})` }, svg);
        const g = el('g', { class: 'ws-bulb' }, hang);
        g.style.setProperty('--c', BULBS[n % BULBS.length]); g.style.setProperty('--i', n); g.style.setProperty('--s', s);
        g.style.setProperty('--odd', n % 2); g.style.setProperty('--r', `${-((n * 0.37) % 2.4).toFixed(2)}s`);
        el('rect', { x: -2, y: 0, width: 4, height: 4, rx: 1, class: 'ws-cap' }, g);
        el('ellipse', { cx: 0, cy: 9, rx: 3.6, ry: 5.6, class: 'ws-glass' }, g);
        n++;
      }
    }
  }

  // ---------- snow ----------
  // Flakes come from two sprites drawn once: a soft round flake and a six-armed crystal. Steady fall, gentle sway,
  // nothing in front of the interface.
  const sprite = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size / 2); return c; };
  const DOT = sprite(32, (g, r) => { const gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); });
  const CRYSTAL = sprite(64, (g, r) => {
    g.translate(r, r); g.strokeStyle = 'rgba(240,246,255,.95)'; g.lineCap = 'round'; g.lineWidth = 2.4;
    for (let k = 0; k < 6; k++) {
      g.save(); g.rotate((k * Math.PI) / 3);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r * 0.86);
      for (const [d, l] of [[0.38, 0.22], [0.62, 0.16]]) { g.moveTo(0, -r * d); g.lineTo(r * l, -r * (d + l)); g.moveTo(0, -r * d); g.lineTo(-r * l, -r * (d + l)); }
      g.stroke(); g.restore();
    }
  });
  function snowLayer(canvas, count, sizes, speed, alpha, crystal = false) {
    const ctx = canvas.getContext('2d'), img = crystal ? CRYSTAL : DOT;
    let w = 0, h = 0, dpr = 1, flakes = [];
    const make = (y) => ({ x: Math.random() * w, y: y ?? Math.random() * h, s: sizes[0] + Math.random() * (sizes[1] - sizes[0]), v: speed[0] + Math.random() * (speed[1] - speed[0]),
      p: Math.random() * Math.PI * 2, sway: 6 + Math.random() * 8, rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.6, a: alpha * (0.7 + Math.random() * 0.3) });
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2); w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      flakes = Array.from({ length: count }, () => make());
    }
    function draw(dt, wind) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.v * dt; f.p += dt * 0.6; f.rot += f.spin * dt;
        const x = f.x + Math.sin(f.p) * f.sway + wind * (f.y / h) * 0.6;
        if (f.y > h + f.s) Object.assign(f, make(-f.s));
        ctx.globalAlpha = f.a;
        if (crystal) { ctx.save(); ctx.translate(x, f.y); ctx.rotate(f.rot); ctx.drawImage(img, -f.s / 2, -f.s / 2, f.s, f.s); ctx.restore(); }
        else ctx.drawImage(img, x - f.s, f.y - f.s, f.s * 2, f.s * 2);
      }
      ctx.globalAlpha = 1;
    }
    return { resize, draw };
  }

  // the sleigh: three galloping reindeer (side view: body, neck, head with muzzle, branched antlers, slim legs) pulling
  // a sleigh with a curled runner and Santa with his sack; moonlit silhouettes with a trail of golden sparks
  const deer = (x, y, legs) => `<g transform="translate(${x} ${y})">
    <path class="b" d="M9.5 11.6 C9.6 9.2 11.6 8.2 14.2 8.4 C18 8.7 22 9.6 26 8.8 C28.6 8.3 30.2 7 31.6 5.2 L34.8 1.4 C35.6 0.5 37 0.3 38 0.9 L41.6 2.9 C42.4 3.4 42.3 4.4 41.4 4.7 L38.4 5.3 C37.2 7.4 35.6 9.8 34.2 12 C33 14.2 31 15.4 28.2 15.6 C25.4 15.8 23.4 14.6 21 14.6 C18.4 14.6 16 15.8 13.4 15.4 C10.8 15 9.4 13.6 9.5 11.6 Z"/>
    <path class="b" d="M10 10.4 L6.6 8.2 L8 11.4 Z"/>
    <path class="l" d="${legs}"/>
    <path class="a" d="M35.4 1.2 C34.4 -2 32.6 -4.4 30 -6 M33.8 -2 L30.4 -1.6 M32.4 -4 L31.2 -7.6 M36.6 0.8 C37.2 -2.4 38.8 -4.8 41.2 -6.2 M38.2 -3 L41.4 -2.2 M39.6 -4.8 L40.2 -8"/>
  </g>`;
  // three gallop phases so the reindeer do not move in lockstep
  const LEGS = ['M28.6 15.4 L33.6 20.6 L37.6 20.2 M27 15.6 L30.6 22 L34.4 23.4 M13.6 15.4 L9.2 20.6 L5.2 20 M15.6 15.6 L12.8 22 L8.8 23.8',
    'M28.6 15.4 L32 22 L35.8 23 M27 15.6 L28.6 22.8 L32 25.2 M13.6 15.4 L10.6 22.2 L6.8 23.4 M15.6 15.6 L14.4 22.6 L11 25',
    'M28.6 15.4 L34.4 19.6 L38.6 18.8 M27 15.6 L31.8 21.4 L35.8 21.8 M13.6 15.4 L8.2 19.8 L4.2 18.8 M15.6 15.6 L11.8 21.6 L7.6 22.8'];
  const SLEIGH = `<svg viewBox="0 0 310 46" aria-hidden="true"><defs><linearGradient id="wsTrail" x1="1" x2="0"><stop offset="0" stop-color="#ffd166" stop-opacity=".9"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></linearGradient></defs>
    <path d="M0 33 Q50 27 98 31" stroke="url(#wsTrail)" stroke-width="2" fill="none" stroke-dasharray="1 5" stroke-linecap="round"/>
    <g class="ws-reins"><path d="M126 24 C142 23 150 22 160 21.6 M126 25 C164 23 196 21 214 19.6 M126 26 C180 23 240 21 268 21.6"/></g>
    ${deer(146, 12, LEGS[0])}${deer(200, 10, LEGS[1])}${deer(254, 12, LEGS[2])}
    <g class="b">
      <path d="M100 18 C100 15 102 14 104 14 L109 14 L112 22 L126 22 C128 22 129 23 128.6 25 L127 31 C126.4 33 125 34 123 34 L106 34 C103 34 101 32 100.6 29 Z"/>
      <path d="M109 14 C108 9 110 6 113 6 C115.6 6 117 8 117 10.6 C117 12.4 116 13.4 115 14 L117 22 L110 22 Z"/>
      <path d="M112.4 6.6 C113 3 116 1 119.6 1.6 L121.4 4.2 C119.4 4 117.4 4.8 116.6 6.6 Z"/><circle cx="122.2" cy="4.4" r="1.6"/>
      <path d="M101 16 C98 13 98.4 9.4 101.4 8.2 C104.8 7 107.6 9.4 107.4 12.6 L107 15 Z"/>
    </g>
    <path class="r" d="M98 38 L127 38 C131 38 133 36 133.6 33.4 C134 31.6 135.6 31 136.6 32.2" />
    <path class="r" d="M106 34 L104.6 38 M122 34 L123.4 38"/>
  </svg>`;

  // ---------- mount ----------
  let scene = null, raf = 0;
  function mount() {
    if (scene) return;
    scene = document.createElement('div'); scene.id = 'winter-scene'; scene.setAttribute('aria-hidden', 'true');
    scene.append(sky());
    const back = document.createElement('canvas'); back.className = 'ws-snow back'; scene.append(back);
    scene.append(landscape());
    const mid = document.createElement('canvas'); mid.className = 'ws-snow mid'; scene.append(mid);
    document.body.prepend(scene);
    const crystals = document.createElement('canvas'); crystals.className = 'ws-snow crystals'; crystals.id = 'ws-crystals'; scene.append(crystals);
    const topLights = document.createElement('div'); topLights.className = 'ws-lights top'; document.body.append(topLights);
    const sideLights = document.createElement('div'); sideLights.className = 'ws-lights side'; document.body.append(sideLights);
    const sleigh = document.createElement('div'); sleigh.className = 'ws-sleigh'; sleigh.innerHTML = SLEIGH; document.body.append(sleigh);
    // the fairy lights change their pattern every few seconds, like a real set: twinkle, chase, alternate, breathe
    const MODES = ['twinkle', 'chase', 'alt', 'breathe'];
    let mode = 0;
    const setMode = () => { for (const h of [topLights, sideLights]) h.dataset.mode = MODES[mode]; };
    setMode();
    scene._modes = setInterval(() => { if (document.hidden || reduced.matches) return; mode = (mode + 1) % MODES.length; setMode(); }, 9000);
    // the sleigh crosses the sky now and then (first after a few seconds, then every 35–60 s)
    const fly = () => { if (!scene || reduced.matches || document.hidden) return; sleigh.classList.remove('fly'); void sleigh.offsetWidth; sleigh.style.top = `${90 + Math.random() * 120}px`; sleigh.classList.add('fly'); };
    sleigh.addEventListener('animationend', () => sleigh.classList.remove('fly'));
    scene._sleigh = setTimeout(function next() { fly(); scene && (scene._sleigh = setTimeout(next, 35000 + Math.random() * 25000)); }, 5000);
    const layers = [snowLayer(back, 90, [0.9, 1.6], [16, 24], 0.5), snowLayer(mid, 45, [1.6, 2.6], [28, 40], 0.75), snowLayer(crystals, 9, [9, 15], [20, 30], 0.6, true)];
    const place = () => {
      for (const l of layers) l.resize();
      const main = document.querySelector('.main'), side = document.querySelector('.sidebar');
      if (main) { const r = main.getBoundingClientRect(); topLights.style.left = `${r.left}px`; topLights.style.width = `${r.width}px`; lights(topLights, Math.max(200, r.width), Math.max(2, Math.round(r.width / 420)), 14); }
      if (side) { const r = side.getBoundingClientRect(); sideLights.style.left = `${r.left}px`; lights(sideLights, Math.max(120, r.width), 1, 10); }
    };
    place(); window.addEventListener('resize', place); scene._place = place;
    let last = performance.now(), wind = 0;
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (document.hidden) return;
      wind = Math.sin(now / 7000) * 18;
      for (const l of layers) l.draw(dt, wind);
    };
    if (reduced.matches) { for (const l of layers) l.draw(0, 0); }
    else raf = requestAnimationFrame(tick);
    // the sidebar can be collapsed: keep the lights over it
    new MutationObserver(() => requestAnimationFrame(place)).observe(document.getElementById('app') || document.body, { attributes: true, attributeFilter: ['class'] });
  }
  function unmount() {
    cancelAnimationFrame(raf); raf = 0;
    if (!scene) return;
    window.removeEventListener('resize', scene._place);
    clearTimeout(scene._sleigh); clearInterval(scene._modes);
    for (const n of document.querySelectorAll('#winter-scene, #ws-crystals, .ws-lights, .ws-sleigh')) n.remove();
    scene = null;
  }
  function sync() { if (root.classList.contains('winter')) mount(); else unmount(); }
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync); else sync();
  window.H1tWinter = { sync };
})();
