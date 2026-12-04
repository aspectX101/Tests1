'use strict';
// Leistungstest: measure once before the tweaks and once after, then compare. The measurement itself runs in the
// main process (app/bench.js, read-only). Results stay on this PC (localStorage), nothing is uploaded.
const bench = { running: false, phase: '', pct: 0, error: null };
const BENCH_KEY = 'h1tBench';
// Per metric: key, value from a result, unit, decimals, and whether a higher value is better (FPS) or a lower one.
const BENCH_METRICS = [
  ['fps', (r) => r.gpu?.fps, 'FPS', 0, true],
  ['cpufps', (r) => r.cpuFps, 'FPS', 0, true],
  ['ping', (r) => r.net?.median, 'ms', 0],
  ['jitter', (r) => r.net?.jitter, 'ms', 1],
  ['loss', (r) => r.net?.loss, '%', 1],
  ['wake', (r) => r.cpu?.wakeUs, 'µs', 0],
  ['timer', (r) => r.timerMs, 'ms', 2],
  ['stall', (r) => r.stall?.maxUs, 'µs', 0],
];
const BENCH_TEXT = {
  de: { title: 'Leistungstest', desc: 'Miss deinen PC vor und nach den Tweaks. So siehst du schwarz auf weiß, was sich verändert hat.',
    before: 'Vorher', after: 'Nachher', notYet: 'Noch nicht gemessen', measure: 'Jetzt messen', again: 'Neu messen',
    beforeHint: 'Am besten, bevor du Tweaks anwendest.', afterHint: 'Tweaks anwenden, falls nötig neu starten, dann hier messen.', afterLocked: 'Zuerst „Vorher“ messen.',
    active: (n) => `${n} Tweaks aktiv`, running: 'Messung läuft …', phases: { net: 'Ping wird gemessen', cpu: 'CPU-Reaktion', timer: 'Timer-Genauigkeit', stall: 'Unterbrechungen', frames: 'CPU-FPS (Spiel-Logik)', gpu: 'Grafik-FPS (3D-Szene)' },
    metric: 'Messwert', change: 'Änderung', better: 'besser', worse: 'schlechter', same: 'gleich',
    names: { fps: 'Grafik-FPS', cpufps: 'CPU-FPS', ping: 'Ping', jitter: 'Jitter', loss: 'Paketverlust', wake: 'CPU-Reaktion', timer: 'Timer (1 ms Warten)', stall: 'Längste Unterbrechung' },
    explain: { fps: 'Bilder pro Sekunde einer festen 3D-Testszene.', cpufps: 'Spiel-Logik-Durchläufe pro Sekunde auf der CPU.', ping: 'Antwortzeit über das Netzwerk.', jitter: 'Wie stark der Ping schwankt.', loss: 'Verlorene Pakete.', wake: 'Wie schnell die CPU aus dem Leerlauf loslegt.',
      timer: 'Wie genau Windows kurze Wartezeiten einhält.', stall: 'Längste Pause, in der Windows das Programm angehalten hat.' },
    summary: (b, n) => `${b} von ${n} Werten besser`, target: (name) => `Ping-Ziel: ${name}`, fivemNet: 'FiveM-Serverliste', server: (name) => `dein Server ${name}`,
    targetHint: 'Tipp: Gib im Hitreg-Test deinen Server ein – dann misst der Leistungstest den Ping genau dorthin.',
    otherTarget: 'Der Ping wurde zu einem anderen Ziel gemessen und ist nicht vergleichbar.', netMissing: 'Ping nicht messbar (keine Verbindung).',
    fair: 'Werte schwanken je nach Hintergrundlast. Für einen fairen Vergleich: FiveM und Downloads schließen und unter gleichen Bedingungen messen.',
    clear: 'Ergebnisse löschen', local: 'Die Ergebnisse bleiben nur auf diesem PC.',
    fpsGain: 'FPS-Zuwachs im Test', fpsLoss: 'FPS im Test', fpsNote: 'Gemessen mit einer festen 3D-Testszene und Spiel-Logik – zeigt, wie viel mehr dein PC nach den Tweaks schafft. Die FPS in FiveM hängen zusätzlich von Server, Grafikeinstellungen und Szene ab.',
    gpuOn: (name) => `Grafikkarte im Test: ${name}`, oldBefore: 'Die Vorher-Messung stammt aus einer älteren Version ohne FPS-Test. Miss „Vorher“ neu, damit die FPS verglichen werden können.',
    serverFallback: (why) => `Dein Server aus dem Hitreg-Test hat nicht geantwortet (${why}) – der Ping wurde stattdessen zur FiveM-Serverliste gemessen.`,
  },
  en: { title: 'Benchmark', desc: 'Measure your PC before and after the tweaks. You see in black and white what has changed.',
    before: 'Before', after: 'After', notYet: 'Not measured yet', measure: 'Measure now', again: 'Measure again',
    beforeHint: 'Ideally before you apply tweaks.', afterHint: 'Apply tweaks, restart if needed, then measure here.', afterLocked: 'Measure “Before” first.',
    active: (n) => `${n} tweaks active`, running: 'Measuring …', phases: { net: 'Measuring ping', cpu: 'CPU reaction', timer: 'Timer accuracy', stall: 'Interruptions', frames: 'CPU FPS (game logic)', gpu: 'Graphics FPS (3D scene)' },
    metric: 'Metric', change: 'Change', better: 'better', worse: 'worse', same: 'same',
    names: { fps: 'Graphics FPS', cpufps: 'CPU FPS', ping: 'Ping', jitter: 'Jitter', loss: 'Packet loss', wake: 'CPU reaction', timer: 'Timer (1 ms wait)', stall: 'Longest interruption' },
    explain: { fps: 'Frames per second of a fixed 3D test scene.', cpufps: 'Game-logic frames per second on the CPU.', ping: 'Response time over the network.', jitter: 'How much the ping varies.', loss: 'Lost packets.', wake: 'How fast the CPU gets going from idle.',
      timer: 'How precisely Windows keeps short waits.', stall: 'Longest pause in which Windows held the program.' },
    summary: (b, n) => `${b} of ${n} values better`, target: (name) => `Ping target: ${name}`, fivemNet: 'FiveM server list', server: (name) => `your server ${name}`,
    targetHint: 'Tip: enter your server in the Hitreg test – the benchmark then measures the ping right there.',
    otherTarget: 'The ping was measured to a different target and is not comparable.', netMissing: 'Ping not measurable (no connection).',
    fair: 'Values vary with background load. For a fair comparison: close FiveM and downloads and measure under the same conditions.',
    clear: 'Clear results', local: 'Results stay on this PC only.',
    fpsGain: 'FPS gain in the test', fpsLoss: 'FPS in the test', fpsNote: 'Measured with a fixed 3D test scene and game logic – shows how much more your PC manages after the tweaks. FPS in FiveM also depend on the server, graphics settings and scene.',
    gpuOn: (name) => `Graphics card in the test: ${name}`, oldBefore: 'The “Before” result comes from an older version without the FPS test. Measure “Before” again so the FPS can be compared.',
    serverFallback: (why) => `Your server from the Hitreg test did not answer (${why}) – the ping was measured to the FiveM server list instead.`,
  },
  it: { title: 'Test prestazioni', desc: 'Misura il PC prima e dopo le ottimizzazioni. Vedi nero su bianco cosa è cambiato.',
    before: 'Prima', after: 'Dopo', notYet: 'Non ancora misurato', measure: 'Misura ora', again: 'Misura di nuovo',
    beforeHint: 'Meglio prima di applicare le ottimizzazioni.', afterHint: 'Applica le ottimizzazioni, riavvia se serve, poi misura qui.', afterLocked: 'Misura prima “Prima”.',
    active: (n) => `${n} ottimizzazioni attive`, running: 'Misurazione …', phases: { net: 'Misura del ping', cpu: 'Reazione CPU', timer: 'Precisione timer', stall: 'Interruzioni', frames: 'FPS CPU (logica di gioco)', gpu: 'FPS grafica (scena 3D)' },
    metric: 'Valore', change: 'Variazione', better: 'meglio', worse: 'peggio', same: 'uguale',
    names: { fps: 'FPS grafica', cpufps: 'FPS CPU', ping: 'Ping', jitter: 'Jitter', loss: 'Pacchetti persi', wake: 'Reazione CPU', timer: 'Timer (attesa 1 ms)', stall: 'Interruzione più lunga' },
    explain: { fps: 'Fotogrammi al secondo di una scena 3D di prova fissa.', cpufps: 'Cicli di logica di gioco al secondo sulla CPU.', ping: 'Tempo di risposta in rete.', jitter: 'Quanto varia il ping.', loss: 'Pacchetti persi.', wake: 'Quanto velocemente la CPU parte dal riposo.',
      timer: 'Quanto Windows rispetta le attese brevi.', stall: 'Pausa più lunga in cui Windows ha fermato il programma.' },
    summary: (b, n) => `${b} valori su ${n} migliori`, target: (name) => `Destinazione ping: ${name}`, fivemNet: 'elenco server FiveM', server: (name) => `il tuo server ${name}`,
    targetHint: 'Consiglio: inserisci il tuo server nel test Hitreg, così il test misura il ping proprio lì.',
    otherTarget: 'Il ping è stato misurato verso un’altra destinazione e non è confrontabile.', netMissing: 'Ping non misurabile (nessuna connessione).',
    fair: 'I valori variano con il carico in background. Per un confronto equo chiudi FiveM e i download e misura nelle stesse condizioni.',
    clear: 'Cancella risultati', local: 'I risultati restano solo su questo PC.',
    fpsGain: 'Aumento FPS nel test', fpsLoss: 'FPS nel test', fpsNote: 'Misurato con una scena 3D di prova fissa e logica di gioco: mostra quanto di più fa il PC dopo le ottimizzazioni. Gli FPS in FiveM dipendono anche da server, impostazioni grafiche e scena.',
    gpuOn: (name) => `Scheda grafica nel test: ${name}`, oldBefore: 'La misura “Prima” viene da una versione precedente senza test FPS. Misura di nuovo “Prima” per confrontare gli FPS.',
    serverFallback: (why) => `Il tuo server del test Hitreg non ha risposto (${why}): il ping è stato misurato verso l’elenco server FiveM.`,
  },
};
const benchText = () => BENCH_TEXT[state.lang] || BENCH_TEXT.en;
function benchLoad() {
  try { const v = JSON.parse(store.get(BENCH_KEY, '{}')); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
function benchSave(v) { store.set(BENCH_KEY, JSON.stringify(v)); }

// Comparison of two results (pure, unit-tested). Changes under 3 % (or tiny absolute steps) count as "same".
function benchCompare(before, after) {
  const sameTarget = !!before?.net && !!after?.net && (before.target || '') === (after.target || '');
  const rows = BENCH_METRICS.map(([key, get, unit, digits, higher]) => {
    const net = ['ping', 'jitter', 'loss'].includes(key);
    const a = before ? get(before) : null, b = after ? get(after) : null;
    if (key === 'loss' && (a == null || b == null)) return null;
    let verdict = null, pct = null;
    if (typeof a === 'number' && typeof b === 'number' && (!net || sameTarget)) {
      const floor = { fps: 1, cpufps: 1, ping: 1, jitter: 0.5, loss: 0.5, wake: 5, timer: 0.05, stall: 50 }[key];
      pct = a > 0 ? Math.round(((b - a) / a) * 100) : (b > 0 ? 100 : 0);
      verdict = Math.abs(b - a) < floor || Math.abs(pct) < 3 ? 'same' : (higher ? b > a : b < a) ? 'better' : 'worse';
    }
    return { key, unit, digits, before: a, after: b, pct, verdict, net, higher: !!higher };
  }).filter(Boolean);
  const judged = rows.filter((r) => r.verdict);
  // FPS change: average of graphics and CPU FPS (one decimal), null unless measured before and after.
  const fpsRows = rows.filter((r) => r.higher && typeof r.before === 'number' && typeof r.after === 'number' && r.before > 0);
  const fpsPct = fpsRows.length ? Math.round((fpsRows.reduce((sum, r) => sum + (r.after - r.before) / r.before, 0) / fpsRows.length) * 1000) / 10 : null;
  return { rows, sameTarget, better: judged.filter((r) => r.verdict === 'better').length, judged: judged.length, fpsPct };
}

const benchFmt = (v, digits) => (v == null ? '—' : Number(v).toLocaleString(state.lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const benchDate = (iso) => { try { return new Date(iso).toLocaleString(state.lang, { dateStyle: 'medium', timeStyle: 'short' }); } catch { return ''; } };
function benchTargetName(r) {
  const tr = benchText();
  if (!r?.net) return null;
  return r.net.kind === 'server' ? tr.server(r.net.name) : tr.fivemNet;
}

function renderBenchStep(which, result, locked) {
  const tr = benchText(), busy = bench.running;
  const info = result
    ? `${esc(benchDate(result.at))} · ${esc(tr.active(result.applied ?? 0))}`
    : esc(locked ? tr.afterLocked : which === 'before' ? tr.beforeHint : tr.afterHint);
  return `<div class="bn-step${result ? ' done' : ''}">
    <span class="bn-num">${which === 'before' ? 1 : 2}</span>
    <div class="bn-step-body"><h3>${esc(tr[which])}</h3><p>${result ? info : `<span class="bn-dim">${esc(tr.notYet)}</span> · ${info}`}</p></div>
    <button class="pill ${result ? 'dark' : 'light'}" data-bench="${which}" ${busy || locked ? 'disabled' : ''}>${icon('bench')}<span>${esc(result ? tr.again : tr.measure)}</span></button>
  </div>`;
}

function renderBenchTable(saved) {
  const tr = benchText(), cmp = benchCompare(saved.before, saved.after);
  const cell = (r, v) => `<td class="bn-val">${benchFmt(v, r.digits)}<small>${v == null ? '' : ` ${r.unit}`}</small></td>`;
  const badge = (r) => (r.verdict ? `<span class="bn-delta bn-${r.verdict}">${r.verdict === 'same' ? esc(tr.same) : `${r.pct > 0 ? '+' : ''}${r.pct} % · ${esc(tr[r.verdict])}`}</span>` : '<span class="bn-dim">—</span>');
  const rows = cmp.rows.map((r) => `<tr><th scope="row"><b>${esc(tr.names[r.key])}</b><small>${esc(tr.explain[r.key])}</small></th>${cell(r, r.before)}${cell(r, r.after)}<td>${saved.after ? badge(r) : ''}</td></tr>`).join('');
  const notes = [];
  if (saved.after && saved.before && saved.before.gpu === undefined && saved.before.cpuFps === undefined) notes.push(tr.oldBefore);
  const gpuName = saved.after?.gpu?.name || saved.before?.gpu?.name;
  if (gpuName) notes.push(tr.gpuOn(gpuName));
  if (cmp.rows.some((r) => r.higher && r.before != null)) notes.push(tr.fpsNote);
  const name = benchTargetName(saved.after) || benchTargetName(saved.before);
  if (name) notes.push(tr.target(name));
  const last = saved.after || saved.before;
  if (last?.serverError && last.net) notes.push(tr.serverFallback(errorText(last.serverError)));
  if (last?.gpuError) notes.push(errorText(last.gpuError));
  if (saved.after && saved.before?.net && saved.after?.net && !cmp.sameTarget) notes.push(tr.otherTarget);
  for (const r of [saved.before, saved.after]) if (r && !r.net) { notes.push(`${tr.netMissing}${r.netError && r.netError !== 'bench_offline' ? ` ${errorText(r.netError)}` : ''}`); break; }
  const fpsTile = saved.after && cmp.fpsPct != null
    ? `<div class="bn-fps ${cmp.fpsPct >= 3 ? 'up' : cmp.fpsPct <= -3 ? 'down' : ''}"><span>${esc(cmp.fpsPct >= 0 ? tr.fpsGain : tr.fpsLoss)}</span><b>${cmp.fpsPct > 0 ? '+' : ''}${benchFmt(cmp.fpsPct, 1)}<small> %</small></b></div>` : '';
  const head = saved.after && cmp.judged
    ? `<div class="bn-head">${fpsTile}<div class="bn-summary"><b>${cmp.better}<small>/${cmp.judged}</small></b><span>${esc(tr.summary(cmp.better, cmp.judged))}</span></div></div>` : '';
  return `${head}<div class="bn-table-wrap"><table class="bn-table"><thead><tr><th scope="col">${esc(tr.metric)}</th><th scope="col">${esc(tr.before)}</th><th scope="col">${esc(tr.after)}</th><th scope="col">${esc(tr.change)}</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${notes.map((n) => `<p class="hint">${esc(n)}</p>`).join('')}`;
}

function renderBench() {
  const tr = benchText(), saved = benchLoad();
  const progress = bench.running
    ? `<div class="bn-progress" role="status"><div class="bn-bar"><i data-bench-bar></i></div><span data-bench-phase>${esc(tr.phases[bench.phase] || tr.running)}</span></div>` : '';
  const error = !bench.running && bench.error ? `<p class="hr-error" role="alert">${esc(errorText(bench.error))}</p>` : '';
  const hasTarget = !!String(store.get('hitregTarget', '') || '').trim() || saved.before?.net?.kind === 'server';
  return `<div class="card detail-head cat-hero"><div class="tile-icon">${icon('bench')}</div><div class="cat-hero-body"><h1>${esc(tr.title)}</h1><p>${esc(tr.desc)}</p></div></div>
    <section class="card bn-card">
      <div class="bn-steps">${renderBenchStep('before', saved.before, false)}${renderBenchStep('after', saved.after, !saved.before)}</div>
      ${progress}${error}
      ${saved.before || saved.after ? renderBenchTable(saved) : ''}
      ${hasTarget ? '' : `<p class="hint">${esc(tr.targetHint)}</p>`}
      <p class="hint">${esc(tr.fair)} ${esc(tr.local)}</p>
      ${saved.before || saved.after ? `<div class="set-actions"><button class="pill dark" data-bench="clear" ${bench.running ? 'disabled' : ''}>${esc(tr.clear)}</button></div>` : ''}
    </section>`;
}

function benchPaint() {
  const bar = document.querySelector('[data-bench-bar]');
  if (bar) bar.style.setProperty('width', `${Math.round(bench.pct * 100)}%`);
  const phase = document.querySelector('[data-bench-phase]');
  if (phase) phase.textContent = benchText().phases[bench.phase] || benchText().running;
}
// Share of the whole run per phase, for one steady progress bar.
const BENCH_SPAN = { net: [0, 0.25], cpu: [0.25, 0.38], timer: [0.38, 0.45], stall: [0.45, 0.62], frames: [0.62, 0.76], gpu: [0.76, 1] };
function benchProgress(p) {
  if (!bench.running || !BENCH_SPAN[p?.phase]) return;
  const [from, to] = BENCH_SPAN[p.phase];
  bench.phase = p.phase; bench.pct = Math.max(bench.pct, from + (to - from) * Math.min(1, Math.max(0, Number(p.done) || 0)));
  benchPaint();
}

async function benchRun(which) {
  if (bench.running || !bridge.benchRun) return;
  const saved = benchLoad();
  // "After" measures the ping to the same target as "Before", otherwise it would not be comparable.
  const target = which === 'after' && saved.before ? saved.before.target || '' : String(store.get('hitregTarget', '') || '').trim();
  bench.running = true; bench.error = null; bench.phase = 'net'; bench.pct = 0; render(); benchPaint();
  try {
    const r = await bridge.benchRun(target);
    if (r?.ok) {
      bench.phase = 'gpu'; benchPaint();
      const g = await benchGpu();
      if (g.error) r.gpuError = g.error; else r.gpu = { fps: Math.round(g.fps), name: g.name || '' };
      const next = benchLoad();
      next[which] = { ...r, applied: (state.tweaks || []).filter((tw) => tw.applied).length };
      if (which === 'before') delete next.after;
      benchSave(next);
    } else bench.error = r?.error || 'bench_failed';
  } catch (err) { bench.error = err.message || 'bench_failed'; }
  finally { bench.running = false; if (state.route.page === 'bench') render(); }
}

// Graphics part in a Web Worker (bench-gpu.js), so the page keeps responding.
function benchGpu() {
  return new Promise((resolve) => {
    let worker;
    try { worker = new Worker('bench-gpu.js'); } catch { resolve({ error: 'bench_no_gpu' }); return; }
    const stop = setTimeout(() => { worker.terminate(); resolve({ error: 'bench_no_gpu' }); }, 20000);
    worker.onmessage = (e) => {
      const m = e.data || {};
      if (m.phase === 'gpu') { benchProgress(m); return; }
      if (m.phase !== 'result') return;
      clearTimeout(stop); worker.terminate();
      resolve(m.error || !Number.isFinite(m.fps) ? { error: m.error || 'bench_no_gpu' } : { fps: m.fps, name: String(m.name || '').slice(0, 80) });
    };
    worker.onerror = () => { clearTimeout(stop); worker.terminate(); resolve({ error: 'bench_no_gpu' }); };
    worker.postMessage({ seconds: 4 });
  });
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-bench]');
  if (!b || b.disabled) return;
  const which = b.dataset.bench;
  if (which === 'clear') { benchSave({}); bench.error = null; render(); return; }
  if (which === 'before' || which === 'after') benchRun(which);
});
function benchBind(api) { api.onBenchProgress?.(benchProgress); }
