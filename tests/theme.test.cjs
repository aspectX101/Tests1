'use strict';
// Light design: one filter turns the black-and-white UI white; real colours (photos, flags, risk lights) are turned
// back. The choice is applied before the first paint, so the start animation is white too.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', f), 'utf8');

test('light design: whole UI inverted, real colours turned back, stylesheet loaded last', () => {
  const css = read('theme.css');
  assert.match(css, /html\.light body \{ filter: invert\(1\) hue-rotate\(180deg\); \}/);
  assert.match(css, /html\.light body \.brand > \.brand-logo, html\.light \.h1t-gate-brand img \{\r?\n  content: url\("assets\/h1t-logo-white\.png"\);/);
  assert.match(css, /html\.light :is\(img, video, \.h1t-flag, \.risk-dot/);
  const html = read('index.html');
  const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(links.slice(-2), ['theme.css', 'winter.css'], 'design layers load last');
  assert.match(html, /<button id="h1t-theme"/);
});

test('the start animation is white from the first paint when light is chosen', () => {
  const head = read('boot-head.js');
  assert.match(head, /if \(theme === 'light' \|\| theme === 'winter'\) document\.documentElement\.classList\.add\(theme\);/);
  const html = read('index.html');
  assert.ok(html.indexOf('boot-head.js') < html.indexOf('<body'), 'runs in <head>');
});

test('design button (dark → light → winter) and Settings > Design switch and remember it, texts in three languages', () => {
  const app = read('app.js');
  assert.match(app, /if \(e\.target\.closest\('#h1t-theme'\)\) \{ setTheme\(nextTheme\(\)\); return; \}/);
  assert.match(app, /const nextTheme = \(\) => \{ const list = offeredThemes\(\); return list\[\(list\.indexOf\(themeName\(\)\) \+ 1\) % list\.length\]; \};/);
  for (const k of ['dark', 'light', 'winter']) assert.match(app, new RegExp(`\\b${k}: '<svg viewBox="0 0 24 24" aria-hidden="true">`), `${k} icon`);
  assert.match(app, /const THEMES = \['dark', 'light', 'winter'\];/);
  assert.match(app, /store\.set\('h1tTheme', t\);/);
  assert.match(app, /card\('design', s\.design/);
  const texts = app.slice(app.indexOf('const SET_TEXT = {'), app.indexOf('const SET_ICONS'));
  for (const k of ['design', 'designDesc', 'dark', 'light', 'winterTheme', 'themeNext']) assert.equal((texts.match(new RegExp(`\\b${k}: '`, 'g')) || []).length, 3, k);
});

test('the white logo has the same canvas as the dark one, so switching never moves or resizes it', () => {
  const size = (f) => { const b = fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', 'assets', f)); assert.equal(b.subarray(1, 4).toString(), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20), b[25]]; };
  assert.deepEqual(size('h1t-logo-white.png'), size('h1t-logo-main.png'));
  assert.equal(size('h1t-logo-white.png')[2], 6, 'RGBA with a transparent background');
});

test('silver scheme: theme.css matches build/light-theme.src.css and lands on exactly the intended colours', () => {
  const { render, pre, filtered, toHex } = require('../build/make-light-theme.cjs');
  const css = fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', 'theme.css'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(css, render(), 'run node build/make-light-theme.cjs after changing build/light-theme.src.css');
  const src = fs.readFileSync(path.join(__dirname, '..', 'build', 'light-theme.src.css'), 'utf8');
  for (const [, hex] of src.matchAll(/#([0-9a-fA-F]{6})\b/g)) {
    const back = filtered(toHex(pre(hex)).slice(1));
    const want = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.ok(back.every((v, i) => Math.abs(v - want[i]) <= 2), `#${hex} -> ${toHex(back)}`);
  }
  assert.match(css, /html\.light \{ background: #e4e6ea;/, 'the unfiltered html background is the final page colour');
});

// Minimal decoder for 8-bit RGBA PNGs (the logos): returns the box of pixels with alpha > 10.
function alphaBox(file) {
  const zlib = require('node:zlib');
  const b = fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', 'assets', file));
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  assert.equal(b[24], 8); assert.equal(b[25], 6); assert.equal(b[28], 0, 'not interlaced');
  const idat = [];
  for (let o = 8; o < b.length;) { const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8); if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * 4, img = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? img[y * stride + x - 4] : 0, up = y ? img[(y - 1) * stride + x] : 0, c = x >= 4 && y ? img[(y - 1) * stride + x - 4] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f];
      img[y * stride + x] = (line[x] + pred) & 255;
    }
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (img[y * stride + x * 4 + 3] > 10) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}
test('dark and white logo marks fill exactly the same box, so switching only changes the colours', () => {
  assert.deepEqual(alphaBox('h1t-logo-main.png'), alphaBox('h1t-logo-white.png'));
});

test('start animation in the light design: drawn light itself and turned back, never shown as a negative', () => {
  const eye = fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', 'eye-boot.js'), 'utf8');
  assert.match(eye, /const LIGHT = document\.documentElement\.classList\.contains\('light'\);/);
  assert.match(eye, /const GROUND = LIGHT \? '#e4e6ea' : '#000';/);
  assert.match(eye, /if \(hq && !reveal && !LIGHT\) \{/, 'no light-adding bloom on silver');
  assert.doesNotMatch(eye, /fillStyle = '#000'/, 'every ground fill follows the design');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', 'theme.css'), 'utf8'), /html\.light \.eye-boot-canvas \{ filter: invert\(1\) hue-rotate\(180deg\); \}/);
});

// boot-head.js with a given date and stored values -> the design classes it sets
function bootDesign(iso, store = {}) {
  const vm = require('node:vm');
  const classes = new Set();
  const RealDate = Date, fixed = new RealDate(iso).getTime();
  const ctx = { window: { matchMedia: () => ({ matches: false }) }, document: { documentElement: { classList: { add: (c) => classes.add(c) } } },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), removeItem: () => {} },
    Date: class extends RealDate { constructor(...a) { super(...(a.length ? a : [fixed])); } } };
  vm.runInNewContext(read('boot-head.js'), ctx);
  return { classes: [...classes].filter((c) => !c.endsWith('-boot')).sort(), season: ctx.window.H1T_WINTER_SEASON, boot: [...classes].find((c) => c.endsWith('-boot')), ms: ctx.window.H1T_BOOT_MS };
}
test('winter season 1 Dec – 6 Jan: winter by default, a choice holds for the season, never outside it', () => {
  assert.deepEqual(bootDesign('2026-12-02T12:00:00'), { classes: ['winter'], season: 2026, boot: 'tree-boot', ms: 6000 });
  assert.deepEqual(bootDesign('2027-01-06T20:00:00').classes, ['winter']);
  assert.deepEqual(bootDesign('2026-12-24T12:00:00', { h1tWinterChoice: JSON.stringify({ season: 2026, theme: 'light' }) }).classes, ['light']);
  assert.deepEqual(bootDesign('2026-12-24T12:00:00', { h1tWinterChoice: JSON.stringify({ season: 2026, theme: 'dark' }), h1tTheme: 'light' }).classes, []);
  assert.deepEqual(bootDesign('2026-12-01T00:30:00', { h1tWinterChoice: JSON.stringify({ season: 2025, theme: 'dark' }) }).classes, ['winter'], 'last season does not count');
  assert.deepEqual(bootDesign('2027-01-07T09:00:00', { h1tTheme: 'light' }), { classes: ['light'], season: null, boot: 'eye-boot', ms: 5800 });
  assert.equal(bootDesign('2026-12-24T12:00:00', { h1tWinterChoice: JSON.stringify({ season: 2026, theme: 'dark' }) }).boot, 'eye-boot', 'the eye when another design was chosen');
  assert.deepEqual(bootDesign('2027-02-01T09:00:00', { h1tTheme: 'winter' }).classes, [], 'no winter outside the season');
  assert.deepEqual(bootDesign('2026-11-30T23:00:00').classes, []);
  assert.deepEqual(bootDesign('2026-12-05T10:00:00', { h1tWinterChoice: '{broken' }).classes, ['winter']);
});
test('winter design: no click effects, snow behind the interface only, sleigh and scene respect reduced motion', () => {
  const js = read('winter.js'), css = read('winter.css');
  assert.doesNotMatch(js, /pointerdown|snowballs/, 'no snowball click effect');
  assert.doesNotMatch(js, /ws-snow front/, 'no flakes in front of the interface');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.ws-bulb[^}]*\}[^@]*?\.ws-sleigh \{ display: none; \}/);
  const app = read('app.js');
  assert.match(app, /const offeredThemes = \(\) => \(winterSeason\(\) === null \? \['dark', 'light'\] : THEMES\);/);
  assert.match(app, /store\.set\('h1tWinterChoice', JSON\.stringify\(\{ season: winterSeason\(\), theme: t \}\)\)/);
});

test('winter start animation: the code Christmas tree, wired like the eye and cleared over the app', () => {
  const tree = read('tree-boot.js');
  assert.match(tree, /if \(!document\.documentElement\.classList\.contains\('tree-boot'\)\) return;/);
  assert.match(tree, /localStorage\.getItem\('h1tBootSound'\) === '0'/, 'sound switch respected');
  assert.match(tree, /splash\.classList\.contains\('out'\)/, 'dissolves when the app is ready');
  assert.match(read('index.html'), /<script src="eye-boot\.js"><\/script>\r?\n  <script src="tree-boot\.js"><\/script>/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', 'boot.css'), 'utf8'), /html\.tree-boot \.splash\.boot\.out \{ background: transparent;/);
});

test('winter design: the language and account menus open above the frosted cards and the fairy lights', () => {
  const css = read('winter.css');
  assert.match(css, /html\.winter body \.titlebar \{ z-index: 5; \}/);
  assert.match(css, /html\.winter body \.app:has\(\.h1t-langpick\.open, \.h1t-acc\.open\) \{ z-index: 31; \}/);
  assert.match(css, /\.ws-lights \{ position: fixed; z-index: 30;/, 'lights stay below an app with an open menu');
});

test('winter design: fairy lights swing and change pattern; the Spotify cover is frozen in ice, all still with reduced motion', () => {
  const js = read('winter.js'), css = read('winter.css');
  assert.match(js, /const MODES = \['twinkle', 'chase', 'alt', 'breathe'\];/);
  assert.match(js, /clearInterval\(scene\._modes\)/, 'the pattern timer stops when the design changes');
  for (const m of ['twinkle', 'chase', 'alt', 'breathe']) assert.match(css, new RegExp(`\\.ws-lights\\[data-mode="${m}"\\] \\.ws-glass \\{ animation:`), m);
  assert.match(css, /\.ws-bulb \{ animation: ws-sway /);
  assert.match(css, /html\.winter body \.spotify-card \.media-cover \{ overflow: visible; margin: 24px 0 40px;/, 'room below the cover for the icicles');
  assert.match(css, /html\.winter body \.spotify-card \.media-cover::before \{[^}]*background: url\("assets\/winter-ice-frame\.svg"\)/);
  assert.match(css, /html\.winter body \.spotify-card \.media-cover::after \{/);
  assert.doesNotMatch(css, /winter-icicles\.svg/, 'no icicles along the card edge any more');
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  for (const sel of ['.ws-bulb', '.ws-lights[data-mode] .ws-glass', 'html.winter body .spotify-card .media-cover::before']) assert.ok(reduced.includes(sel), sel);
  assert.match(reduced, /html\.winter body \.spotify-card::after \{ display: none; \}/);
  const svg = fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', 'assets', 'winter-ice-frame.svg'), 'utf8');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="144" height="164"/);
  assert.doesNotMatch(svg, /<script|href=|url\((?!#)/i, 'a plain picture, nothing loaded');
});

test('winter logo: cropped tight and shown wider so its flatter mark looks as big as the normal one', () => {
  const b = fs.readFileSync(path.join(__dirname, '..', 'app', 'renderer', 'assets', 'h1t-logo-winter.png'));
  assert.equal(b.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [756, 326]);
  const css = read('winter.css');
  assert.match(css, /html\.winter body \.brand > \.brand-logo \{ content: url\("assets\/h1t-logo-winter\.png"\); width: 100%; max-width: 228px;/);
  assert.match(css, /html\.winter body \.collapsed \.brand > \.brand-logo \{ width: 54px; \}/, 'the collapsed sidebar keeps a small mark');
});

test('sidebar icons fit their pages: Wi-Fi for network, servers for services, a broom for the cleaner, crossed-out eye for privacy, palette for appearance', () => {
  const app = read('app.js');
  const icons = app.slice(app.indexOf('const ICONS = {'), app.indexOf('const icon = '));
  const get = (k) => (icons.match(new RegExp(`\\n  ${k}: '([^\\n]*)',`)) || [])[1] || '';
  assert.match(get('network'), /a15 15 0 0 1 20 0/, 'network: Wi-Fi waves');
  assert.match(get('services'), /<rect x="3" y="4" width="18" height="7"[^>]*\/><rect x="3" y="13"/, 'services: server rack');
  assert.match(get('privacy'), /^<path d="m3 3 18 18"\/>/, 'privacy: eye crossed out');
  assert.match(get('visuals'), /<circle cx="7\.5" cy="11\.5" r="1"\/>/, 'appearance: palette');
  assert.match(get('gaming'), /M17\.3 5H6\.7a4 4 0 0 0-4 3\.6/, 'gaming: controller');
  assert.match(get('performance'), /^<path d="M3\.5 18a9 9 0 1 1 17 0"\/>/, 'PC optimization: gauge');
  assert.doesNotMatch(get('cleanup'), /M6 6l12 12/, 'the cleaner is no longer a close cross');
  assert.match(get('cleanup'), /^<g transform="rotate\(-28 12 13\) translate\(0 -\.5\)"><path d="M12 2v9"\/>/, 'FiveM Cleaner: a sweeping broom');
  assert.match(get('hitreg'), /<path d="m11 13 9-9"\/>/, 'Hitreg: arrow in the target');
  assert.match(get('h1tmods'), /^<path d="M5 7h3\.5a2 2 0 1 1 4 0H16v3\.5/, 'H1T Mods: puzzle piece');
  assert.match(get('mods'), /^<path d="M3 6\.5A1\.5 1\.5 0 0 1 4\.5 5H9l2 2\.2[^']*<circle cx="17" cy="17" r="2"\/>/, 'FiveM Mod Manager: folder with a gear');
  assert.match(app, /icon\('plus'\)\+'<\/button><\/div>'/, 'the account box keeps its plus');
});
