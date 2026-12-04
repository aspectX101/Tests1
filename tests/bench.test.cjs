'use strict';
// Leistungstest: main-process measurement (app/bench.js) and the before/after comparison on the page (renderer/bench.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const bench = require('../app/bench.js');

const cpu = async () => ({ warmMs: 0.8, wakeMs: 1.234, timerMs: 15.625, stallMaxMs: 2.4567, stallsOver500us: 9, cpuFps: 431.4 });

test('without a server the ping goes to the FiveM server list over TCP, CPU values are converted to µs', async () => {
  const hosts = [], progress = [];
  const r = await bench.runBench('', (p) => progress.push(p), { cpu, gap: 0, tcp: async (h) => { hosts.push(h); return 20 + (hosts.length % 3); } });
  assert.equal(r.ok, true);
  assert.ok(hosts.length === 20 && hosts.every((h) => h === bench.FIVEM_HOST));
  assert.deepEqual(r.net && [r.net.kind, r.net.method], ['fivem', 'tcp']);
  assert.equal(r.cpu.wakeUs, 1234); assert.equal(r.timerMs, 15.63); assert.equal(r.stall.maxUs, 2457); assert.equal(r.stall.over500, 9);
  assert.ok(progress.some((p) => p.phase === 'net' && p.done === 1));
});

test('with the Hitreg server the ping uses the same UDP test; offline still returns the CPU values', async () => {
  const hitreg = async (target, onP) => { onP({ phase: 'sample', i: 29, total: 30 }); return { ok: true, method: 'udp', server: { name: 'My RP' }, stats: { median: 28, jitter: 3.21, loss: 0, p95: 35 } }; };
  const r = await bench.runBench(' 1.2.3.4:30120 ', () => {}, { cpu, hitreg });
  assert.equal(r.target, '1.2.3.4:30120');
  assert.deepEqual([r.net.kind, r.net.name, r.net.median, r.net.jitter], ['server', 'My RP', 28, 3.2]);
  const off = await bench.runBench('', () => {}, { cpu, gap: 0, tcp: async () => null });
  assert.equal(off.ok, true); assert.equal(off.net, null); assert.equal(off.netError, 'bench_offline'); assert.equal(off.cpu.wakeUs, 1234);
  assert.deepEqual(await bench.runBench(5), { ok: false, error: 'hitreg_invalid_target' });
  // A server that does not answer: the ping goes to the FiveM list, the reason is kept, and "After" uses the same list.
  const down = await bench.runBench('9.9.9.9:30120', () => {}, { cpu, gap: 0, tcp: async () => 22, hitreg: async () => ({ ok: false, error: 'hitreg_server_unreachable' }) });
  assert.deepEqual([down.net.kind, down.target, down.serverError], ['fivem', '', 'hitreg_server_unreachable']);
});

test('the real CPU probe runs in a worker thread and reports plausible values', { timeout: 30000 }, async () => {
  const r = await bench.runCpu(() => {}, { work: 20000, wakeReps: 5, timerReps: 5, stallMs: 200, particles: 5000, frameMs: 200 });
  for (const k of ['warmMs', 'wakeMs', 'timerMs', 'stallMaxMs', 'cpuFps']) assert.ok(Number.isFinite(r[k]) && r[k] >= 0, k);
  assert.ok(r.cpuFps > 10, 'game-logic frames counted');
  assert.ok(r.timerMs >= 0.9, 'a 1 ms wait takes at least ~1 ms');
});

function page() {
  const store = new Map();
  const ctx = { state: { lang: 'de', tweaks: [], route: { page: 'bench' } }, store: { get: (k, d) => store.get(k) ?? d, set: (k, v) => store.set(k, v) },
    esc: (s) => String(s ?? '').replaceAll('<', '&lt;'), icon: () => '<svg></svg>', errorText: String, render() {}, bridge: {}, document: { addEventListener() {}, querySelector: () => null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/renderer/bench.js'), 'utf8') + '\nthis.benchCompare=benchCompare;this.renderBench=renderBench;this.BENCH_TEXT=BENCH_TEXT;', ctx);
  return { ctx, store };
}
const res = (o = {}) => ({ at: '2026-12-04T10:00:00Z', target: '', net: { kind: 'fivem', median: 30, jitter: 6, loss: 0 }, cpu: { wakeUs: 1200 }, timerMs: 15.6, stall: { maxUs: 2400 }, ...o });

test('comparison: lower is better, small changes count as same, ping only compared for the same target', () => {
  const { ctx } = page();
  const c = ctx.benchCompare(res(), res({ net: { kind: 'fivem', median: 30.4, jitter: 4, loss: 0 }, cpu: { wakeUs: 900 }, timerMs: 15.7, stall: { maxUs: 3000 } }));
  const v = Object.fromEntries(c.rows.map((r) => [r.key, r.verdict]));
  assert.deepEqual(v, { fps: null, cpufps: null, ping: 'same', jitter: 'better', loss: 'same', wake: 'better', timer: 'same', stall: 'worse' });
  assert.equal(c.better, 2); assert.equal(c.judged, 6); assert.equal(c.fpsPct, null);
  const other = ctx.benchCompare(res(), res({ target: '1.2.3.4:30120' }));
  assert.equal(other.rows.find((r) => r.key === 'ping').verdict, null);
  assert.equal(other.rows.find((r) => r.key === 'wake').verdict, 'same');
});

test('FPS: higher is better, the headline is the average gain of graphics and CPU FPS', () => {
  const { ctx } = page();
  const c = ctx.benchCompare(res({ gpu: { fps: 200 }, cpuFps: 400 }), res({ gpu: { fps: 230 }, cpuFps: 420 }));
  const v = Object.fromEntries(c.rows.map((r) => [r.key, r.verdict]));
  assert.equal(v.fps, 'better'); assert.equal(v.cpufps, 'better');
  assert.equal(c.fpsPct, 10); // (+15 % + 5 %) / 2
  assert.equal(ctx.benchCompare(res({ gpu: { fps: 200 }, cpuFps: 400 }), res({ gpu: { fps: 150 }, cpuFps: 400 })).rows[0].verdict, 'worse');
});

test('page renders both steps and texts in all three languages', () => {
  const { ctx, store } = page();
  for (const lang of ['de', 'en', 'it']) {
    ctx.state.lang = lang;
    assert.deepEqual(Object.keys(ctx.BENCH_TEXT[lang]).sort(), Object.keys(ctx.BENCH_TEXT.de).sort(), lang);
    store.set('h1tBench', JSON.stringify({ before: res({ applied: 3, gpu: { fps: 300, name: 'RTX' }, cpuFps: 400 }), after: res({ applied: 20, cpu: { wakeUs: 800 }, gpu: { fps: 345, name: 'RTX' }, cpuFps: 440 }) }));
    const html = ctx.renderBench();
    assert.match(html, /data-bench="before"/); assert.match(html, /data-bench="after"/); assert.match(html, /bn-better/);
    assert.match(html, /bn-fps up/); assert.match(html, /\+12[,.]5/);
    assert.doesNotMatch(html, /undefined|NaN/);
  }
  store.set('h1tBench', '{}');
  assert.match(ctx.renderBench(), /data-bench="after" disabled/);
});

test('graphics test: worker gets its start message, renders without vsync and is shipped with the page', () => {
  const pageSrc = fs.readFileSync(path.join(__dirname, '../app/renderer/bench.js'), 'utf8');
  const gpuSrc = fs.readFileSync(path.join(__dirname, '../app/renderer/bench-gpu.js'), 'utf8');
  assert.match(pageSrc, /new Worker\('bench-gpu\.js'\)/); assert.match(pageSrc, /worker\.postMessage\(/);
  assert.match(gpuSrc, /self\.onmessage/); assert.match(gpuSrc, /readPixels/); assert.match(gpuSrc, /powerPreference: 'high-performance'/);
  const html = fs.readFileSync(path.join(__dirname, '../app/renderer/index.html'), 'utf8');
  assert.match(html, /<script src="bench\.js"><\/script>/); assert.match(html, /bench\.css/);
});
