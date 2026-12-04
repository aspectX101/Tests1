'use strict';
// Leistungstest (before/after): a short, read-only measurement of the things the tweaks change.
//  - Ping and jitter: to the player's FiveM server (same UDP query as the Hitreg test) or, without one, TCP connect
//    time to the FiveM server list. Nothing else is sent anywhere.
//  - CPU reaction: a fixed piece of work right after 30 ms of idle (power plan, core parking, CPU power states).
//  - Timer: how long a 1 ms wait really takes (system timer resolution).
//  - Longest interruption: a 3 s busy loop records the longest pause in which Windows held the thread (drivers,
//    interrupts, DPCs, scheduling).
//  - CPU FPS: frames per second of a fixed game-logic frame (particle physics), like the CPU part of a game frame.
//    The 3D scene FPS (graphics card) is measured on the page itself (renderer/bench-gpu.js).
// The CPU part runs in a worker thread so the window keeps responding. No Windows setting is read or changed.
const net = require('node:net');
const { Worker } = require('node:worker_threads');
const hitregNet = require('./hitreg-net');

const FIVEM_HOST = 'servers-frontend.fivem.net', TCP_PROBES = 20, TCP_GAP = 100, TCP_TIMEOUT = 2000;
const round = (v, d = 1) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };

// Runs inside the worker (serialised with toString, so it must not use anything from this file).
function cpuProbe() {
  const { parentPort, workerData } = require('node:worker_threads');
  const now = () => performance.now();
  const cell = new Int32Array(new SharedArrayBuffer(4));
  const sleep = (ms) => Atomics.wait(cell, 0, 0, ms);
  const med = (l) => { const s = [...l].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
  let sink = 0;
  const work = () => { let x = 2463534242; for (let i = 0; i < workerData.work; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; } sink ^= x; };
  for (let i = 0; i < 40; i++) work(); // let the JIT settle first
  const warm = [], wake = [], timer = [];
  for (let i = 0; i < 25; i++) { const t = now(); work(); warm.push(now() - t); }
  for (let i = 0; i < workerData.wakeReps; i++) {
    sleep(30); const t = now(); work(); wake.push(now() - t);
    if (i % 5 === 0) parentPort.postMessage({ phase: 'cpu', done: i / workerData.wakeReps });
  }
  for (let i = 0; i < workerData.timerReps; i++) {
    const t = now(); sleep(1); timer.push(now() - t);
    if (i % 10 === 0) parentPort.postMessage({ phase: 'timer', done: i / workerData.timerReps });
  }
  parentPort.postMessage({ phase: 'stall', done: 0 });
  let last = now(), max = 0, over = 0; const end = last + workerData.stallMs;
  for (;;) {
    const t = now(), gap = t - last;
    if (gap > max) max = gap;
    if (gap > 0.5) over++;
    last = t;
    if (t >= end) break;
  }
  // Game-logic frames: move, bounce and collide-test a fixed particle set, as many frames as fit in the time.
  parentPort.postMessage({ phase: 'frames', done: 0 });
  const N = workerData.particles, pos = new Float32Array(N * 2), vel = new Float32Array(N * 2), grid = new Int32Array(64 * 64);
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < N * 2; i++) { pos[i] = rnd(); vel[i] = (rnd() - 0.5) * 0.01; }
  const frame = () => {
    grid.fill(0);
    for (let i = 0; i < N; i++) {
      let x = pos[i * 2] + vel[i * 2], y = pos[i * 2 + 1] + vel[i * 2 + 1];
      if (x < 0 || x > 1) { vel[i * 2] = -vel[i * 2]; x = Math.min(1, Math.max(0, x)); }
      if (y < 0 || y > 1) { vel[i * 2 + 1] = -vel[i * 2 + 1]; y = Math.min(1, Math.max(0, y)); }
      vel[i * 2 + 1] -= 0.00001; pos[i * 2] = x; pos[i * 2 + 1] = y;
      const cell = ((y * 63) | 0) * 64 + ((x * 63) | 0);
      if (grid[cell]++ > 3) { vel[i * 2] *= -0.9; vel[i * 2 + 1] *= -0.9; }
    }
  };
  for (let i = 0; i < 20; i++) frame();
  let frames = 0; const fStart = now(), fEnd = fStart + workerData.frameMs;
  while (now() < fEnd) { frame(); frames++; if (frames % 50 === 0) parentPort.postMessage({ phase: 'frames', done: (now() - fStart) / workerData.frameMs }); }
  const cpuFps = frames / ((now() - fStart) / 1000);
  parentPort.postMessage({ phase: 'result', warmMs: med(warm), wakeMs: med(wake), timerMs: med(timer), stallMaxMs: max, stallsOver500us: over, cpuFps, sink: sink + pos[0] });
}

function runCpu(onProgress, options = {}) {
  const data = { work: 500000, wakeReps: 40, timerReps: 80, stallMs: 3000, particles: 250000, frameMs: 2500, ...options };
  return new Promise((resolve, reject) => {
    const worker = new Worker(`(${cpuProbe.toString()})()`, { eval: true, workerData: data });
    let result = null;
    worker.on('message', (m) => { if (m.phase === 'result') result = m; else onProgress(m); });
    worker.on('error', reject);
    worker.on('exit', () => (result ? resolve(result) : reject(new Error('bench_failed'))));
  });
}

function tcpProbe(host, port = 443) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const sock = net.connect({ host, port });
    const done = (v) => { sock.destroy(); resolve(v); };
    sock.setTimeout(TCP_TIMEOUT, () => done(null));
    sock.once('connect', () => done(Number(process.hrtime.bigint() - start) / 1e6));
    sock.once('error', () => done(null));
  });
}

// The FiveM server from the Hitreg test when one is given and answers, otherwise the FiveM server list
// (serverError then says why the server was not used).
async function runNet(target, onProgress, deps = {}) {
  let serverError = null;
  if (target) {
    const r = await (deps.hitreg || hitregNet.runTest)(target, (p) => { if (p.phase === 'sample') onProgress({ phase: 'net', done: (p.i + 1) / p.total }); }).catch(() => ({ ok: false, error: 'hitreg_server_unreachable' }));
    if (r.ok) return { kind: 'server', method: r.method, name: r.server.name, median: r.stats.median, jitter: r.stats.jitter, loss: r.method === 'udp' ? r.stats.loss : null, p95: r.stats.p95 };
    serverError = r.error || 'hitreg_server_unreachable';
  }
  const probe = deps.tcp || tcpProbe, list = [];
  for (let i = 0; i < TCP_PROBES; i++) {
    list.push(await probe(FIVEM_HOST));
    onProgress({ phase: 'net', done: (i + 1) / TCP_PROBES });
    if (i < TCP_PROBES - 1) await new Promise((r) => setTimeout(r, deps.gap ?? TCP_GAP));
  }
  if (!list.some((v) => typeof v === 'number')) return { error: 'bench_offline', serverError };
  const s = hitregNet.stats(list);
  return { kind: 'fivem', method: 'tcp', name: 'FiveM', median: s.median, jitter: s.jitter, loss: s.loss, p95: s.p95, serverError };
}

// One full measurement. target: '' or the Hitreg server input (checked by hitreg-net's own parser).
async function runBench(target, onProgress = () => {}, deps = {}) {
  if (typeof target !== 'string' || target.length > 255) return { ok: false, error: 'hitreg_invalid_target' };
  const network = await runNet(target.trim(), onProgress, deps).catch(() => ({ error: 'bench_offline' }));
  let cpu;
  try { cpu = await (deps.cpu || runCpu)(onProgress); } catch { return { ok: false, error: 'bench_failed' }; }
  // The target actually measured: '' when the server did not answer and the FiveM list was used instead.
  return {
    ok: true, at: new Date().toISOString(), target: network.kind === 'server' ? target.trim() : '', serverError: network.serverError || null,
    net: network.error ? null : { kind: network.kind, method: network.method, name: String(network.name || '').slice(0, 80), median: round(network.median), jitter: round(network.jitter), loss: round(network.loss), p95: round(network.p95) },
    netError: network.error || null,
    cpu: { wakeUs: round(cpu.wakeMs * 1000, 0), warmUs: round(cpu.warmMs * 1000, 0) },
    timerMs: round(cpu.timerMs, 2),
    stall: { maxUs: round(cpu.stallMaxMs * 1000, 0), over500: cpu.stallsOver500us },
    cpuFps: round(cpu.cpuFps, 0),
  };
}

module.exports = { runBench, runCpu, runNet, median, FIVEM_HOST };
