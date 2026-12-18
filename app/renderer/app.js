'use strict';

// ---------- Backend ----------
// In Electron über preload (window.tweaker), im Browser direkt der Mock + simulierte Auslastung.
const bridge = window.tweaker || {
  call: (request) => window.TweakerMock.call(request),
  mode: async () => 'browser',
  exportJson: async () => ({ ok: true, path: 'tweaker-export.json' }),
  importMod: (category, kind) => window.TweakerMock.call({ action: 'mods-import', category, modPath: kind === 'folder' ? 'C:\\Mods\\Neuer Ordner' : 'C:\\Downloads\\Neue Mod.zip' }),
  openDebloatTarget: async () => ({ ok: true }),
  restartPc: async () => ({ ok: true }),
  // Extra > Color im Browser: Werte nur merken, Bildschirm bleibt unverändert
  colorState: async () => ({ status: 'ready', look: { brightness: 0, contrast: 0, vibrance: 0, hue: 0 }, saved: null }),
  colorSet: async () => ({ ok: true }), colorSave: async () => ({ ok: true }), colorReset: async () => ({ ok: true }), onColor() {},
  // H1T Mods im Browser: leerer Katalog (echte Daten nur in der App)
  // Hitreg im Browser: Beispielmessung, damit die Seite ohne App testbar ist
  hitregTest: async (target) => ({ ok: true, method: 'udp', server: { name: target, host: '127.0.0.1', port: 30120, players: 87, max: 128 }, samples: Array.from({ length: 30 }, (_, i) => (i === 17 ? null : 28 + Math.round(Math.sin(i / 3) * 4 + (i % 7 === 0 ? 30 : 0)))), stats: { sent: 30, received: 29, loss: 3.3, min: 24, median: 29, p95: 61, max: 62, jitter: 7.4 } }),
  onHitregProgress() {},
  // Leistungstest im Browser: Beispielwerte (Nachher etwas besser), damit die Seite ohne App testbar ist
  benchRun: async (target) => { const later = !!localStorage.getItem('h1tBench')?.includes('"before"'); const f = later ? 0.8 : 1; await new Promise((r) => setTimeout(r, 400));
    return { ok: true, at: new Date().toISOString(), target, net: { kind: target ? 'server' : 'fivem', method: target ? 'udp' : 'tcp', name: target || 'FiveM', median: Math.round(31 * (later ? 0.94 : 1)), jitter: +(6.8 * f).toFixed(1), loss: 0, p95: 44 },
      netError: null, cpu: { wakeUs: Math.round(1180 * (later ? 0.71 : 1)), warmUs: 830 }, timerMs: later ? 1.02 : 15.62, stall: { maxUs: Math.round(2450 * (later ? 0.55 : 1)), over500: later ? 3 : 14 }, cpuFps: later ? 512 : 431 }; },
  onBenchProgress() {},
  h1tModsList: async () => ({ ok: true, mods: [] }), h1tModsInstall: async () => ({ ok: false, error: 'h1t_mods_unknown' }), onH1tModsProgress() {},
  openModsFolder: async () => ({ ok: true }),
  lastSafeMode: async () => null,
  onSafeMode() {},
  version: async () => 'dev',
  updateState: async () => ({ status: 'unsupported' }),
  onUpdate() {}, checkUpdate() {}, installUpdate() {}, openReleasePage() {},
  appLocation: async () => ({ exe: 'C:\\Users\\Spieler\\Downloads\\UNDCC-Tweaker-0.6.0.exe' }),
  showExe: async () => ({ ok: true }),
  createShortcut: async (where) => ({ ok: true, path: where }),
  minimize() {}, maximize() {}, close() {},
  onUsage(cb) {
    let u = { cpu: 9, gpu: 8, ram: 37 };
    const walk = (v, lo, hi) => Math.max(lo, Math.min(hi, v + (Math.random() - 0.5) * 8 + (Math.random() < 0.04 ? 35 : 0)));
    setInterval(() => {
      u = { cpu: walk(u.cpu * 0.85 + 2, 1, 100), gpu: walk(u.gpu * 0.85 + 2, 0, 100), ram: Math.max(20, Math.min(90, u.ram + (Math.random() - 0.5) * 2)) };
      cb(u);
    }, 1000);
  },
};

// ---------- Icons (Outline, weiß) ----------
const ICONS = {
  collapse: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  performance: '<path d="M3.5 18a9 9 0 1 1 17 0"/><path d="m12 14 4.5-5"/><circle cx="12" cy="14" r="1.4"/><path d="M6.6 9.6 5.4 8.6M12 5V6.5M17.4 9.6l1.2-1"/>',
  // Leistungstest: a stopwatch
  bench: '<circle cx="12" cy="14" r="7.5"/><path d="M12 14V9.5M10 2.5h4M12 2.5v4M18 7.5l1.5-1.5"/>',
  hitreg: '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="4"/><path d="m11 13 9-9"/><path d="M17 3.5V7h3.5"/>',
  h1tmods: '<path d="M5 7h3.5a2 2 0 1 1 4 0H16v3.5a2 2 0 1 1 0 4V18h-3.5a2 2 0 1 0-4 0H5v-3.5a2 2 0 1 0 0-4Z"/><path d="m19.5 2 .5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5Z"/>',
  gaming: '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15a3 3 0 0 0 5.2 2.2L9 15h6l1.8 2.2A3 3 0 0 0 22 15l-.7-6.4A4 4 0 0 0 17.3 5Z"/>',
  network: '<path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M5 12.6a10 10 0 0 1 14 0"/><path d="M8.5 16.3a5 5 0 0 1 7 0"/><path d="M12 20h.01"/>',
  privacy: '<path d="m3 3 18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1"/><path d="M6.6 6.6A17.3 17.3 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  debloat: '<path d="M4 6h16M9 6V4h6v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>',
  services: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/>',
  visuals: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15.5" cy="7.5" r="1"/>',
  extra: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><path d="M17.25 14v6.5M14 17.25h6.5"/>',
  // FiveM Cleaner: a broom sweeping, two specks of dust
  cleanup: '<g transform="rotate(-28 12 13) translate(0 -.5)"><path d="M12 2v9"/><rect x="8" y="11" width="8" height="3" rx="1"/><path d="M8.5 14 6 22h12l-2.5-8"/><path d="m10 17-.6 5M12 17v5M14 17l.6 5"/></g><path d="M3 21.5h.01M5.5 22.5h.01"/>',
  safemode: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  mods: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.2h8.5A1.5 1.5 0 0 1 21 8.7V12"/><path d="M3 6.5V18a1.5 1.5 0 0 0 1.5 1.5H11"/><circle cx="17" cy="17" r="2"/><path d="M17 12.6v1.3M17 20.1v1.3M12.6 17h1.3M20.1 17h1.3M13.9 13.9l.9.9M19.2 19.2l.9.9M13.9 20.1l.9-.9M19.2 14.8l.9-.9"/>',
  // Profile = Voreinstellungen (Safe / Aggressiv / Hardcore): Schieberegler
  profiles: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  // Aktive Tweaks: eingeschalteter Schalter
  active: '<rect x="2" y="6" width="20" height="12" rx="6"/><circle cx="16" cy="12" r="3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  restartpc: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  revert: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  graphics: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  weapons: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5"/>',
  minimap: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>',
  backups: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  mouse: '<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 6v4"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6"/>',
  controller: '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15a3 3 0 0 0 5.2 2.2L9 15h6l1.8 2.2A3 3 0 0 0 22 15l-.7-6.4A4 4 0 0 0 17.3 5Z"/>',
  power: '<rect x="3" y="8" width="16" height="9" rx="1.5"/><path d="M21 11v3M6 11v3M9 11v3M12 11v3"/>',
  display: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  other: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 12h6"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.other}</svg>`;

const MAIN_CATS = ['performance', 'debloat', 'network', 'privacy', 'keyboard', 'services', 'visuals', 'hitreg', 'gaming'];
const EXTRA_CATS = ['mouse', 'power', 'display'];

// ---------- State ----------
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* egal */ } },
};

const state = {
  lang: ['de', 'en', 'it'].includes(store.get('lang')) ? store.get('lang') : 'de',
  route: { page: 'home' },
  filter: 'all',
  collapsed: store.get('collapsed') === '1',
  db: { data:null, startup:null, error:null, startupError:null, busy:false, selected:new Set(), result:null, startupOpen:false },
  tweaks: [],
  info: null,
  mode: null,
  loading: true,
  busy: new Set(),
  restartPending: false,
  search: '',
  navClosed: new Set((store.get('navClosed') || '').split(',').filter(Boolean)),
  profileOff: new Set(),   // vom Nutzer abgewählte Tweaks in Profilen
  profileRun: null,        // { tier, i, n, current }
  profileResult: null,
  activity: (() => { try { return JSON.parse(store.get('activity') || '[]'); } catch { return []; } })(),
  metric: 'cpu',
  usage: { cpu: 0, gpu: 0, ram: 0 },
  history: { cpu: [], gpu: [], ram: [] },
  cache: null,       // letzte cache-info-Antwort
  cacheError: null,
  cacheBusy: null,   // 'info' | 'clean' | backupId
  safe: null,        // letzter SafeMode-Bericht (scan/enable/enforce/Monitor)
  safeError: null,
  safeBusy: null,    // 'scan' | 'enable' | 'disable' | 'enforce' | 'export'
  safeMonitorError: null,
  bk: null,          // letzte backup-list-Antwort
  bkError: null,
  bkBusy: null,      // 'list' | 'all' | backupId
  bkOpen: null,      // backupId mit geöffneter Vorschau
  bkPreview: {},     // backupId -> backup-preview-Antwort
  bkResult: null,    // letzte Wiederherstellungs-Antwort mit Einzelergebnissen
  version: '',
  update: { status: 'unsupported' },
  exe: null,         // Pfad der portablen Exe (null = nicht portabel, z. B. Entwicklung)
  mods: null,        // letzte mods-list-Antwort
  modsError: null,
  modsBusy: null,    // 'list' | 'import' | modId
  modsTab: 'all',
  modsQuery: '',
  modsSort: 'recent',
  modsExpanded: new Set(),
  res: null,         // letzte res-get/res-set-Antwort
  resError: null,
  resBusy: false,
  resForm: null,     // { width, height, windowed }
};
const MOD_CATS = ['graphics', 'sound', 'weapons', 'minimap', 'other'];
const MOD_UI_TEXT = {"de":{"detected":"FiveM erkannt","notDetected":"FiveM nicht gefunden","manage":"Mod-Verwaltung","subtitle":"Importieren, aktivieren, Dateiziele prüfen und sicher wiederherstellen.","total":"Gesamt","totalSub":"Mods in der Bibliothek","enabled":"Aktiv","enabledSub":"Für FiveM aktiviert","disabled":"Inaktiv","disabledSub":"Jederzeit aktivierbar","size":"Größe","sizeSub":"Gespeicherte Dateien","active":"AKTIV","inactive":"INAKTIV","library":"Mod-Bibliothek","searchLabel":"Suchen","search":"Mod, Kategorie oder Dateiziel","sortLabel":"Sortieren","sort":{"recent":"Neueste","name":"Name","size":"Größe"},"untitled":"Unbenannte Mod","noFiles":"Keine Installationsziele","targets":"Installationsziele","imported":"Importiert","details":"Details","hideDetails":"Weniger","noSearch":"Keine passenden Mods. Ändere Suche oder Filter."},"en":{"detected":"FiveM detected","notDetected":"FiveM not found","manage":"Manage mods","subtitle":"Import, enable, inspect target files and safely restore.","total":"Total","totalSub":"Mods in library","enabled":"Enabled","enabledSub":"Active for FiveM","disabled":"Disabled","disabledSub":"Ready to enable","size":"Storage","sizeSub":"Imported files","active":"ACTIVE","inactive":"INACTIVE","library":"Mod library","searchLabel":"Search","search":"Mod, category or target path","sortLabel":"Sort by","sort":{"recent":"Newest","name":"Name","size":"Size"},"untitled":"Unnamed mod","noFiles":"No target files","targets":"Target files","imported":"Imported","details":"Details","hideDetails":"Less","noSearch":"No matching mods. Change your search or filter."},"it":{"detected":"FiveM rilevato","notDetected":"FiveM non trovato","manage":"Gestione mod","subtitle":"Importa, attiva, verifica le destinazioni e ripristina in sicurezza.","total":"Totale","totalSub":"Mod in libreria","enabled":"Attive","enabledSub":"Attive in FiveM","disabled":"Disattivate","disabledSub":"Pronte da attivare","size":"Dimensione","sizeSub":"File importati","active":"ATTIVA","inactive":"INATTIVA","library":"Libreria mod","searchLabel":"Cerca","search":"Mod, categoria o percorso","sortLabel":"Ordina","sort":{"recent":"Recenti","name":"Nome","size":"Dimensione"},"untitled":"Mod senza nome","noFiles":"Nessun file di destinazione","targets":"Destinazioni","imported":"Importato","details":"Dettagli","hideDetails":"Meno","noSearch":"Nessuna mod trovata. Modifica ricerca o filtro."}};
const RES_PRESETS = [
  [1920, 1080, '16:9'], [1728, 1080, '16:10 Stretched'], [1680, 1050, '16:10'], [1600, 900, '16:9'],
  [1440, 1080, '4:3 Stretched'], [1280, 1024, '5:4'], [1280, 960, '4:3'],
];

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t = () => window.I18N[state.lang];

// UI-Bereiche: der Backend-Katalog führt fast alle Windows-Tweaks unter "performance" – für die Oberfläche nach ID aufteilen.
const UI_CAT_RULES = [
  [/^windows\.(service|svchost)\./, 'services'],
  [/^windows\.(ceip|office|activity|assistance|storage|clipboard|copilot|ink|sync|suggestions|spotlight)\./, 'privacy'],
  [/^windows\.(menu|tooltip|autoplay|explorer|close)\./, 'visuals'],
  [/^windows\.(gamebar|capture|gamemode|audio)\./, 'gaming'],
  [/^windows\.mmcss\.latency$/, 'network'], // SystemResponsiveness gehört zu den Netzwerk-Tweaks (MMCSS-Netzwerkdrossel)
];
// Einzelne Tweaks erscheinen in einem anderen Tab als ihre Backend-Kategorie (z. B. Game-DVR unter Hitreg).
const CAT_OVERRIDE = { 'windows.capture.off': 'hitreg' };
const catOf = (tw) => {
  if (CAT_OVERRIDE[tw.id]) return CAT_OVERRIDE[tw.id];
  if (tw.category !== 'performance') return tw.category || 'other';
  const hit = UI_CAT_RULES.find(([re]) => re.test(tw.id));
  return hit ? hit[1] : 'performance';
};
// Seitenleiste in Gruppen
const NAV_GROUPS = [
  ['overview', [['home'], ['profiles']]],
  ['system', [['cat', 'performance'], ['cat', 'services'], ['cat', 'privacy'], ['cat', 'visuals'], ['cat', 'network'], ['cat', 'debloat']]],
  ['gaming', [['cat', 'keyboard'], ['mods'], ['cleanup']]],
  ['protect', [['safemode'], ['backups']]],
  ['more', [['extra']]],
];
// Nie automatisch im Paket ändern (Backend-Vorgabe): Bedienungshilfen, Aufnahme, Audio, Prozess-Priorität, Debloat.
const NEVER_BULK = new Set(['keyboard.filterkeys.off', 'keyboard.stickykeys.off', 'keyboard.togglekeys.off', 'keyboard.mousekeys.off', 'windows.capture.off', 'windows.audio.ducking.off', 'fivem.priority.high']);
// Never in a config: Windows services, Prefetch and activity history (FiveM screenshares check them; users switch
// them one by one with the warning in the description).
const NEVER_IN_CONFIG = new Set(['windows.prefetch.off', 'windows.activity.off']);
const neverInConfig = (tw) => NEVER_IN_CONFIG.has(tw.id) || catOf(tw) === 'services';
const PROFILE_TIERS = [['safe', ['low']], ['aggressive', ['low', 'medium']], ['hardcore', ['low', 'medium', 'high']]];
// System check facts (recommend.js) decide what this PC should not get (config-guard.js).
const sysFacts = () => window.Recommend?.state.facts || null;
const guarded = (list) => window.ConfigGuard ? window.ConfigGuard.guard(sysFacts(), list) : { allowed: list, skipped: [] };
const guardReasons = (s) => s.reasons.map((r) => window.ConfigGuard.reasonText(state.lang, r)).join(' ');
const guardText = () => window.ConfigGuard.TEXT[state.lang] || window.ConfigGuard.TEXT.en;
// Facts are read once in the background; configs and bulk starts wait for them.
async function ensureFacts() {
  if (!sysFacts() && window.Recommend) await window.Recommend.check();
  return sysFacts();
}
const profileBase = (tier) => {
  const risks = PROFILE_TIERS.find(([k]) => k === tier)[1];
  return state.tweaks.filter((tw) => tw.available !== false && risks.includes(tw.risk) && !NEVER_BULK.has(tw.id) && catOf(tw) !== 'debloat' && !neverInConfig(tw));
};
const profileSkipped = (tier) => guarded(profileBase(tier)).skipped;
// A single switch for a tweak the check advises against asks once more, with the reason.
async function guardConfirm(tw) {
  const s = guarded([tw]).skipped[0];
  if (!s) return true;
  return confirmDialog(guardText().confirmTitle, `${tw.name}\n\n${guardReasons(s)}`, guardText().confirmGo);
}
// Grouped by reason: the reason once, then the tweaks it leaves out.
const skippedList = (skipped) => {
  if (!skipped.length) return '';
  const groups = new Map();
  for (const s of skipped) for (const r of s.reasons) {
    const text = window.ConfigGuard.reasonText(state.lang, r);
    if (!groups.has(text)) groups.set(text, []);
    groups.get(text).push(s.tweak.name);
  }
  return `<details class="rec-why"><summary>${esc(guardText().title)} (${skipped.length})</summary><ul class="rec-skips">${[...groups].map(([text, names]) => `<li>${esc(text)}<br><b>${esc(names.join(', '))}</b></li>`).join('')}</ul></details>`;
};
const profileCandidates = (tier) => {
  return guarded(profileBase(tier)).allowed;
};
// Sammelaktion nur für Tweaks, die das Backend ausdrücklich freigibt (nie Bedienungshilfen).
const bulkOk = (tw) => tw.available !== false && tw.risk === 'low' && tw.bulkSafe === true;
const catName = (c) => t().cats[c]?.[0] || c;
const catDesc = (c) => t().cats[c]?.[1] || '';
// Weitere Tools > Maus: feste Reihenfolge; die Einträge aus Tastatur/Oberfläche/Gaming bleiben auch dort.
const MOUSE_IDS = ['keyboard.mouse.accel.off', 'windows.tooltip.fast', 'keyboard.mouse.doubleclick.fast', 'keyboard.mouse.wheel.fast',
  'keyboard.mouse.snap.off', 'keyboard.mouse.trails.off', 'keyboard.mouse.clicklock.off', 'keyboard.mouse.vanish.off',
  'keyboard.mousekeys.off', 'keyboard.mouse.buttons.normal', 'gaming.mouse.queue'];
const tweaksIn = (c) => c === 'mouse'
  ? MOUSE_IDS.map((id) => state.tweaks.find((tw) => tw.id === id)).filter(Boolean)
  : state.tweaks.filter((tw) => catOf(tw) === c);
const extraCats = () => {
  const unknown = [...new Set(state.tweaks.map(catOf))].filter((c) => !MAIN_CATS.includes(c) && !EXTRA_CATS.includes(c));
  return [...EXTRA_CATS, ...unknown];
};

function fmtBytes(n) {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toLocaleString(state.lang, { maximumFractionDigits: i >= 3 ? 2 : i ? 1 : 0 })} ${u[i]}`;
}
const fmtDate = (iso) => { try { return new Date(iso).toLocaleString(state.lang, { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; } };

function errorText(code, detail) {
  const e = t().errors;
  detail = detail || lastErrorDetail.get(code);
  // When PowerShell itself fails, the Windows reason helps support more than any translation.
  if (detail && /^backend_(process_failed|timeout_or_terminated)$|^(invalid_backend_json|unexpected_backend_stderr)$/.test(code || '')) return `${e[code] || code} (${detail})`;
  if (e[code]) return e[code];
  if (/_verification_failed$/.test(code || '')) return e.verification;
  // An internal code without a translation reads as "Unknown error (code)"; free text (e.g. a Windows message) stays.
  if (/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(code || '')) return `${t().unknownError} (${code})`;
  return code || t().unknownError;
}

// ---------- Rendering ----------

function renderNav() {
  const r = state.route;
  const activeKey = r.page === 'cat' ? (r.parent || r.cat) : r.page;
  const de = state.lang === 'de', it = state.lang === 'it';
  const labels = {
    de:{home:'Dashboard',bench:'Leistungstest',performance:'PC Optimierung',profiles:'Configs',gaming:'Gaming Tweaks',h1tmods:'H1T Mods',hitreg:'Hitreg',mods:'FiveM Mod Manager',cleanup:'FiveM Cleaner',network:'Netzwerk',services:'Dienste',privacy:'Datenschutz',visuals:'Oberfläche',keyboard:'Tastatur',debloat:'Debloat',safemode:'Safe Mode',backups:'Sicherungen',extra:'Weitere Tools',settings:'Einstellungen',info:'Über H1T.CC',help:'Hilfe',account:'Account & Lizenz',accountSub:'Profil, Lizenzen, Datenschutz',fivem:'FIVEM',games:'SPIELE',system:'SYSTEM',protect:'SICHERHEIT',more:'TOOLS'},
    en:{home:'Dashboard',bench:'Benchmark',performance:'PC Optimization',profiles:'Configs',gaming:'Gaming Tweaks',h1tmods:'H1T Mods',hitreg:'Hitreg',mods:'FiveM Mod Manager',cleanup:'FiveM Cleaner',network:'Network',services:'Services',privacy:'Privacy',visuals:'Appearance',keyboard:'Keyboard',debloat:'Debloat',safemode:'Safe Mode',backups:'Backups',extra:'More Tools',settings:'Settings',info:'About H1T.CC',help:'Help',account:'Account & license',accountSub:'Profile, licenses, privacy',fivem:'FIVEM',games:'GAMES',system:'SYSTEM',protect:'SECURITY',more:'TOOLS'},
    it:{home:'Dashboard',bench:'Test prestazioni',performance:'Ottimizzazione PC',profiles:'Configs',gaming:'Gaming Tweaks',h1tmods:'H1T Mods',hitreg:'Hitreg',mods:'FiveM Mod Manager',cleanup:'FiveM Cleaner',network:'Rete',services:'Servizi',privacy:'Privacy',visuals:'Aspetto',keyboard:'Tastiera',debloat:'Debloat',safemode:'Safe Mode',backups:'Backup',extra:'Altri strumenti',settings:'Impostazioni',info:'Informazioni H1T.CC',help:'Aiuto',account:'Account e licenza',accountSub:'Profilo, licenze, privacy',fivem:'FIVEM',games:'GIOCHI',system:'SISTEMA',protect:'SICUREZZA',more:'STRUMENTI'}
  }[state.lang] || {};
  const helpIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>';
  const item=(key,attrs)=>`<button class="nav-item${activeKey===key?' active':''}" ${attrs} title="${esc(labels[key]||key)}" ${activeKey===key?'aria-current="page"':''}>${icon(key)}<span class="nav-label">${esc(labels[key]||key)}</span></button>`;
  const section=(id,items)=>{
    const collapsed=state.navClosed.has(id);
    return `<div class="nav-group${collapsed?' closed':''}">
      <button class="nav-head" data-navgroup="${id}" aria-expanded="${!collapsed}"><span>${esc(labels[id]||id)}</span><i></i></button>
      <div class="nav-items">${items.join('')}</div></div>`;
  };
  const html=[
    item('home','data-go="home"'),item('performance','data-cat="performance"'),item('profiles','data-go="profiles"'),item('gaming','data-cat="gaming"'),item('bench','data-go="bench"'),
    section('fivem',[item('hitreg','data-go="hitreg"'),item('h1tmods','data-go="h1tmods"'),item('mods','data-go="mods"'),item('cleanup','data-go="cleanup"')]),
    section('system',[
      item('network','data-cat="network"'),item('services','data-cat="services"'),
      item('privacy','data-cat="privacy"'),item('visuals','data-cat="visuals"'),
      item('keyboard','data-cat="keyboard"'),item('debloat','data-cat="debloat"')
    ]),
    section('protect',[item('safemode','data-go="safemode"'),item('backups','data-go="backups"')]),
    section('more',[item('extra','data-go="extra"')]),
    '<div class="nav-spacer"></div>',
    // Unten wie im Steam-Konzept: Einstellungen, Hilfe und eine Box (hier: Account).
    '<div class="nav-tail">'+item('settings','data-go="settings"')+
      '<button class="nav-item" id="side-help" title="'+esc(labels.help)+'">'+helpIcon+
      '<span class="nav-label">'+esc(labels.help)+'</span></button>'+
      '<button class="side-box" data-go="account"><span>'+esc(labels.account)+'<small>'+esc(labels.accountSub)+'</small></span>'+icon('plus')+'</button></div>'
  ].join('');
  $('#nav').innerHTML=html;
  $('#app').classList.toggle('collapsed',state.collapsed);
  const sb=$('#nav-search');
  if(sb){sb.placeholder=t().searchPh;if(document.activeElement!==sb)sb.value=state.search;}
}

function renderCrumbs() {
  const r = state.route;
  let parts;
  if (r.page === 'cat') parts = r.parent ? [t().extra, catName(r.cat)] : [catName(r.cat)];
  else if (r.page === 'color') parts = [t().extra, t().colorPage];
  else if (r.page === 'h1tmods') parts = ['FiveM', 'H1T Mods'];
  else if (r.page === 'hitreg') parts = ['FiveM', 'Hitreg'];
  else if (r.page === 'bench') parts = [benchText().title];
  else if (r.page === 'account') parts = ['H1T.CC', window.H1tAccountUI?.title() || 'Account'];
  else parts = [r.page === 'mods' ? t().modsPage : r.page === 'profiles' ? t().profilesPage : r.page === 'search' ? t().searchTitle : t()[r.page]];
  $('#crumbs').innerHTML = parts.map(esc).join('<span class="sep">·</span>');
}

const RING_C = 2 * Math.PI * 40;
function ring(key, label) {
  return `
    <div class="card ring-card">
      <div class="ring">
        <svg viewBox="0 0 92 92"><circle class="track" cx="46" cy="46" r="40"/>
          <circle class="bar" data-ring="${key}" cx="46" cy="46" r="40" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}"/></svg>
        <b data-ring-val="${key}">0%</b>
      </div>
      <span>${label}</span>
    </div>`;
}

function renderHome() {
  const all=state.tweaks || [];
  const count=all.length, on=all.filter(x=>x.applied).length;
  const ready=all.filter(x=>bulkOk(x) && !x.applied).length;
  const stopped=all.filter(x=>catOf(x)==='services'&&x.applied).length;
  const dict={
    de:{label:'H1T.CC Tweak Utility',sub:'Übersicht & Live-Monitor für dein System.',
      done:'Angewendete Tweaks',doneSub:'Aktuell aktiviert',available:'Verfügbare Tweaks',availableSub:'Auf deinem System',
      selected:'Sicher verfügbar',selectedSub:'Bereit zum Anwenden',stopped:'Dienste optimiert',stoppedSub:'Aktive Service-Tweaks',},
    en:{label:'H1T.CC Tweak Utility',sub:'Overview & live monitor for your system.',
      done:'Applied tweaks',doneSub:'Currently enabled',available:'Available tweaks',availableSub:'On your system',
      selected:'Safe & ready',selectedSub:'Ready to apply',stopped:'Services optimized',stoppedSub:'Applied service tweaks',},
    it:{label:'H1T.CC Tweak Utility',sub:'Panoramica e monitor dal vivo del sistema.',
      done:'Modifiche applicate',doneSub:'Attualmente attive',available:'Modifiche disponibili',availableSub:'Nel tuo sistema',
      selected:'Sicure e pronte',selectedSub:'Pronte da applicare',stopped:'Servizi ottimizzati',stoppedSub:'Modifiche attive ai servizi',}
  }[state.lang];
  // Click or Enter opens the list of these tweaks (tweak-list.js).
  const metric=(id,val,label,sub,iconName,cls='')=>`<div class="card h1t-metric ${cls}" data-tlist="${id}" role="button" tabindex="0" title="${esc(window.TweakList?.hint() || '')}" aria-label="${esc(`${label}: ${val}`)}">
    <div class="h1t-metric-icon">${icon(iconName)}</div>
    <div class="h1t-metric-body"><b class="h1t-metric-value" data-count="${val}">${val}</b>
      <div class="h1t-metric-label">${esc(label)}</div><div class="h1t-metric-note">${esc(sub)}</div></div>
    <div class="h1t-metric-trend" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="h1t-metric-meter" aria-hidden="true"><i></i></div>
  </div>`;
  const seg=(k)=>`<button data-metric="${k}" class="${state.metric===k?'active':''}">${k.toUpperCase()}</button>`;
  return `<div class="dashboard-home h1t-dashboard">${driftBanner()}
    <header class="h1t-dash-hero"><div class="h1t-dash-copy">
      <span class="h1t-dash-eyebrow">${esc(dict.label)}</span>
      <h1>Dashboard</h1><p>${esc(dict.sub)}</p></div></header>
    <div class="h1t-metrics">
      ${metric('applied',on,dict.done,dict.doneSub,'active')}
      ${metric('available',count,dict.available,dict.availableSub,'bolt')}
      ${metric('safe',ready,dict.selected,dict.selectedSub,'profiles')}
      ${metric('services',stopped,dict.stopped,dict.stoppedSub,'services','warn')}
    </div>
    <section class="h1t-monitor-panel" aria-label="Hardware monitoring">
      <div class="home-row${store.get('spotifyCard', '1') === '1' ? '' : ' no-media'}">
        <div class="card chart-card">
          <div class="chart-head">
            <div><h2>${t()[state.metric]}</h2><p>${t().current} <span data-current>0</span>% · ${t().last60}</p></div>
            <div class="seg">${seg('cpu')}${seg('gpu')}${seg('ram')}</div>
          </div>
          <div class="chart">
            <div class="chart-y"><span>100%</span><span>80%</span><span>60%</span><span>40%</span><span>20%</span><span>0%</span></div>
            <svg viewBox="0 0 600 200" preserveAspectRatio="none">
              <defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>
              </linearGradient></defs>
              ${[0, 40, 80, 120, 160].map((y) => `<line class="grid" x1="0" x2="600" y1="${y}" y2="${y}"/>`).join('')}
              <path class="area" data-area/><path class="line" data-line/>
            </svg>
          </div>
        </div>
        ${store.get('spotifyCard', '1') === '1' ? window.DashboardMedia.html(state.lang) : ''}
      </div>
    </section>
  </div>`;
}

function stat(ic, label, value, suffix, cls = '') {
  const num = typeof value === 'number';
  return `<div class="card stat ${cls}"><div class="stat-icon">${icon(ic)}</div>
    <div class="stat-body"><div class="stat-val"><b ${num ? `data-count="${value}"` : 'class="txt"'}>${esc(value)}</b>${suffix ? `<small>${esc(suffix)}</small>` : ''}</div><span>${esc(label)}</span></div></div>`;
}

function logActivity(kind, text) {
  state.activity.unshift({ kind, text, at: new Date().toISOString() });
  state.activity = state.activity.slice(0, 30);
  store.set('activity', JSON.stringify(state.activity));
}

function renderExtra() {
  const color = `
      <div class="card tile">
        <div class="tile-icon">${window.ColorPage.icon}</div>
        <h3>${esc(t().colorPage)}</h3>
        <p>${esc(t().colorDesc)}</p>
        <div class="meta">&nbsp;</div>
        <button class="pill dark" data-go="color">${t().openSettings}</button>
      </div>`;
  return `<div class="tiles">${color}${extraCats().map((c) => {
    const list = tweaksIn(c);
    const on = list.filter((x) => x.applied).length;
    return `
      <div class="card tile">
        <div class="tile-icon">${icon(c)}</div>
        <h3>${esc(catName(c))}</h3>
        <p>${esc(catDesc(c))}</p>
        <div class="meta">${list.length ? t().active(on, list.length) : '&nbsp;'}</div>
        <button class="pill dark" data-cat="${esc(c)}" data-parent="extra">${t().openSettings}</button>
      </div>`;
  }).join('')}</div>`;
}

// Erklärung der Ampel (auch in den Tabs mit Start/Revert All).
const riskLegend = () => `<div class="legend"><span><i class="risk-dot l"></i>${t().risk.low}</span><span><i class="risk-dot m"></i>${t().risk.medium}</span><span><i class="risk-dot h"></i>${t().risk.high}</span></div>`;

function tweakRow(tw, locked = false) {
  const busy = state.busy.has(tw.id);
  const risk = t().risk[tw.risk];
  const off = tw.available === false;
  // Ampel statt Info-Kästchen: grün sicher, gelb mittel, rot riskant; Neustart-Hinweis im Tooltip.
  const riskInfo = [risk, tw.requiresRestart ? t().restart : ''].filter(Boolean).join(' · ');
  return `
    <div class="card tile2 risk-${esc(tw.risk)}${tw.applied ? ' on' : ''}${busy ? ' busy' : ''}${off ? ' na' : ''}">
      <div class="tile2-top">
        <span class="risk-dot" role="img" title="${esc(riskInfo)}" aria-label="${esc(riskInfo)}"></span>
        <div class="tile2-name">${esc(tw.name)}</div>
        <label class="switch${busy ? ' busy' : ''}">
          <input type="checkbox" data-toggle="${esc(tw.id)}" ${tw.applied ? 'checked' : ''} ${busy || off || locked ? 'disabled' : ''} aria-label="${esc(tw.name)}">
          <span></span>
        </label>
      </div>
      <div class="tile2-desc">${busy ? t().working : esc(tw.description)}${off ? `<br><b>${esc(errorText(tw.stateError))}</b>` : ''}</div>
    </div>`;
}

// Kopfkarte einer Kategorie (auch für ChatGPTs Leistungs- und Debloat-Seiten)
function catHero(c, parent) {
  // Kuratierte Tabs (Gaming Tweaks) zählen ihre eigene Liste
  const all = c === 'gaming' ? optTweaks('gaming') : tweaksIn(c);
  const active = all.filter((x) => x.applied);
  const pct = all.length ? Math.round((active.length / all.length) * 100) : 0;
  return `
    <div class="card detail-head cat-hero">
      <div class="tile-icon">${icon(c)}</div>
      <div class="cat-hero-body">
        <h1>${esc(catName(c))}</h1><p>${esc(catDesc(c))}</p>
        ${all.length ? `<div class="cat-meter"><i data-pct="${pct}"></i></div><div class="cat-stats">${t().catStats(all.length, active.length)}</div>` : ''}
      </div>
      ${parent ? `<button class="pill dark big" data-go="${parent}">${t().back}</button>` : `<div class="cat-pct"><b data-count="${pct}">${pct}</b><span>%</span></div>`}
    </div>`;
}

function renderCategory(c, parent) {
  if (c === 'display') return catHero(c, parent) + renderDisplays();
  if (c === 'power') return catHero(c, parent) + window.PowerPage.html();
  if (c === 'performance') return catHero(c) + `<div class="opt-v2">${renderOptimization()}</div>`;
  if (c === 'debloat') return catHero(c) + `<div class="db-v2">${renderDebloat()}</div>`;
  // Netzwerk, Dienste, Privatsphäre, Oberfläche: Start/Enable All + Revert All und Status-Kästchen wie im Leistungs-Tab
  // Gaming Tweaks: eigenes Layout nach der Vorlage (Karten mit Icon und On/Off-Knopf)
  if (c === 'gaming') return renderGamingTweaks();
  if (['network', 'keyboard', 'services', 'privacy', 'visuals'].includes(c)) return catHero(c, parent) + `<div class="opt-v2">${renderOptimization(c)}</div>`;
  const all = tweaksIn(c);
  let list = all;
  if (state.filter === 'on') list = list.filter((x) => x.applied);
  if (state.filter === 'off') list = list.filter((x) => !x.applied);
  const safe = all.filter((x) => bulkOk(x) && !x.applied);
  const active = all.filter((x) => x.applied);
  const pct = all.length ? Math.round((active.length / all.length) * 100) : 0;
  const chip = (k) => `<button data-filter="${k}" class="${state.filter === k ? 'active' : ''}">${t()[k]}</button>`;
  return `${catHero(c, parent)}
    ${all.length ? `
      <div class="toolbar">
        <div class="seg">${chip('all')}${chip('on')}${chip('off')}</div>
        ${riskLegend()}
      </div>
      <p class="hint">${t().hint}</p>
      <div class="tgrid">${list.map(tweakRow).join('') || `<div class="card empty">—</div>`}</div>
      <div class="cat-actions">
        <button class="pill light big glow" id="apply-safe" ${safe.length ? '' : 'disabled'}>${icon('bolt')}<span>${t().applySafeN(safe.length)}</span></button>
        <button class="pill dark big" id="revert-cat" ${active.length ? '' : 'disabled'}>${icon('revert')}<span>${t().revertCatN(active.length)}</span></button>
      </div>`
    : `<div class="card empty">${t().empty}</div>`}`;
}

// Suche über alle Tweaks
function renderSearch() {
  const q = state.search.toLowerCase();
  const hits = state.tweaks.filter((tw) => `${tw.name} ${tw.description} ${catName(catOf(tw))}`.toLowerCase().includes(q));
  return `
    <div class="card detail-head"><div class="tile-icon">${icon('search')}</div>
      <div><h1>${t().searchTitle}</h1><p>${esc(t().searchHits(hits.length, state.search))}</p></div></div>
    <div class="tgrid">${hits.map(tweakRow).join('') || `<div class="card empty">${t().searchNone}</div>`}</div>`;
}

// Profile: Stufen aus echten Tweaks; einzelne Einträge abwählbar
// Configs: Tweaks nach Bereich sortiert. Klick wählt einen Eintrag ab oder wieder an; bereits aktive sind fest markiert.
const CFG_GROUPS = ['performance', 'network', 'services', 'privacy', 'visuals', 'keyboard', 'debloat'];
function cfgList(list, run, subOf) {
  const groups = CFG_GROUPS.map((c) => [c, list.filter((tw) => catOf(tw) === c)]).filter(([, l]) => l.length);
  const rest = list.filter((tw) => !CFG_GROUPS.includes(catOf(tw)));
  if (rest.length) groups.push(['other', rest]);
  if (!groups.length) return `<div class="cfg-list"><p class="muted">${t().empty}</p></div>`;
  return `<div class="cfg-list">${groups.map(([c, l]) => `<div class="cfg-group"><div class="cfg-group-head"><span>${esc(catName(c))}</span><b>${l.length}</b></div>${l.map((tw) => {
    const off = state.profileOff.has(tw.id), sub = subOf ? subOf(tw) : '';
    return `<button class="cfg-item risk-${esc(tw.risk)}${tw.applied ? ' done' : ''}${off ? ' off' : ''}" data-pchip="${esc(tw.id)}" ${tw.applied || run ? 'disabled' : ''} title="${esc(tw.description)}">
      <i class="cfg-check" aria-hidden="true"></i><span class="cfg-name">${esc(tw.name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${tw.applied ? `<em>${esc(t().on)}</em>` : ''}</button>`;
  }).join('')}</div>`).join('')}</div>`;
}

function renderProfiles() {
  const run = state.profileRun;
  const tierCard = ([tier], idx) => {
    const cands = profileCandidates(tier);
    const todo = cands.filter((tw) => !tw.applied && !state.profileOff.has(tw.id));
    const done = cands.filter((tw) => tw.applied).length;
    const mine = run?.tier === tier;
    return `
      <div class="card tier tier-${tier}${mine ? ' running' : ''}">
        <div class="tier-head">
          <div class="tier-badge">${t().tierStep(idx + 1)}</div>
          <h2>${t().tiers[tier][0]}</h2>
          <p>${t().tiers[tier][1]}</p>
        </div>
        <div class="tier-facts">${skippedList(profileSkipped(tier))}</div>
        <div class="tier-count"><b data-count="${todo.length}">${todo.length}</b><span>${t().tierTodo(done, cands.length)}</span></div>
        ${cfgList(cands, run)}
        <div class="tier-extra">${mine ? `<div class="tier-progress"><div class="cat-meter"><i data-pct="${Math.round((run.i / run.n) * 100)}"></i></div>
          <span>${esc(t().tierRunning(run.i, run.n, run.current || ''))}</span></div>` : ''}</div>
        <div class="tier-actions"><button class="pill ${tier === 'safe' ? 'dark' : 'light'} big tier-go" data-tier="${tier}" ${run || !todo.length ? 'disabled' : ''}>${icon('bolt')}<span>${t().tierGo(todo.length)}</span></button></div>
      </div>`;
  };
  const res = state.profileResult;
  return `
    <div class="card detail-head cat-hero"><div class="tile-icon">${icon('profiles')}</div>
      <div><h1>${t().profilesPage}</h1><p>${t().profilesDesc}</p></div></div>
    ${res ? `<div class="card cache-card bk-result"><div class="${res.failed.length ? 'sm-alert' : 'muted'}">${t().tierDone(res.ok, res.n, res.failed.length)}</div>
      ${res.failed.length ? `<div class="cache-list">${res.failed.map((f) => `<div><span>${esc(f.name)}</span><span class="muted">${esc(errorText(f.error))}</span><b class="res-failed">✕</b></div>`).join('')}</div>` : ''}</div>` : ''}
    ${window.Recommend.card()}
    <div class="tiers cfg-tiers">${PROFILE_TIERS.map(tierCard).join('')}</div>
    <p class="hint">${t().profilesNote}</p>`;
}

function renderCleanup() {
  const c = state.cache;
  const busy = state.cacheBusy;
  let body;
  if (busy === 'info' && !c) {
    body = `<div class="cache-status muted">${t().analyzing}</div>`;
  } else if (state.cacheError && !c) {
    body = `<div class="cache-status">${esc(errorText(state.cacheError))}</div>
      <div class="cache-actions"><button class="pill dark" id="cache-info">${t().analyze}</button></div>`;
  } else if (c) {
    const list = c.candidates || [];
    body = `
      <div class="cache-total"><b>${fmtBytes(c.totalBytes || 0)}</b><span>${t().selectable}</span></div>
      <div class="cache-root" title="${esc(c.root)}">${esc(c.root)}</div>
      ${list.length ? `<div class="cache-list">${list.map((x) => `
        <div><span>${esc(x.relative)}</span><span class="muted">${esc(x.fileCount)} ${t().files}</span><b>${fmtBytes(x.bytes)}</b></div>`).join('')}
      </div>` : `<div class="cache-status muted">${t().nothingToClean}</div>`}
      <p class="cache-note">${esc(c.message || '')}</p>
      <p class="cache-note strong">${t().closeGame}</p>
      <div class="cache-actions">
        <button class="pill dark" id="cache-info" ${busy ? 'disabled' : ''}>${busy === 'info' ? t().analyzing : t().analyze}</button>
        <button class="pill light" id="cache-clean" ${busy || !list.length ? 'disabled' : ''}>${busy === 'clean' ? t().cleaning : t().clean}</button>
      </div>`;
  } else body = '';

  const backups = (c?.backups || []).slice().sort((a, b) => String(b.createdUtc).localeCompare(String(a.createdUtc)));
  const backupRow = (b) => {
    const canRestore = b.status === 'cleaned' || b.status === 'pending';
    const canPurge = b.status === 'cleaned';
    const mine = busy === b.backupId;
    return `
      <div class="card row">
        <div class="row-body">
          <div class="row-title">${esc(fmtDate(b.createdUtc))} <span class="tag">${esc(t().bStatus[b.status] || b.status)}</span></div>
          <div class="row-desc">${esc(b.backupId)}</div>
        </div>
        ${canRestore ? `<button class="pill dark" data-restore="${esc(b.backupId)}" ${busy ? 'disabled' : ''}>${mine ? '…' : t().restore}</button>` : ''}
        ${canPurge ? `<button class="pill dark danger" data-purge="${esc(b.backupId)}" data-date="${esc(fmtDate(b.createdUtc))}" ${busy ? 'disabled' : ''}>${t().purge}</button>` : ''}
      </div>`;
  };

  return `
    <div class="card detail-head">
      <div class="tile-icon">${icon('cleanup')}</div>
      <div><h1>${t().cacheTitle}</h1><p>${t().cacheDesc}</p></div>
    </div>
    <div class="card cache-card">${body}</div>
    ${c ? `<h3 class="section-title">${t().backups}</h3>
      <div class="rows">${backups.length ? backups.map(backupRow).join('') : `<div class="card empty">${t().noBackups}</div>`}</div>` : ''}`;
}

function renderSafeMode() {
  const r = state.safe;
  const busy = state.safeBusy;
  const btn = (id, label, cls = 'dark', disabled = false) =>
    `<button class="pill ${cls}" id="${id}" ${busy || disabled ? 'disabled' : ''}>${busy === id.slice(3) ? '…' : label}</button>`;
  let body;
  if (!r && busy === 'scan') body = `<div class="cache-status muted">${t().smScanning}</div>`;
  else if (!r) body = `<div class="cache-status">${esc(errorText(state.safeError))}</div><div class="cache-actions">${btn('sm-scan', t().smScan)}</div>`;
  else {
    const failed = (r.repairs || []).filter((x) => !x.ok);
    const unsupported = r.platform && r.platform.supported === false;
    body = `
      <div class="sm-top">
        <span class="health-dot ${esc(r.health)}"></span>
        <div class="sm-title"><b>${esc(t().smHealth[r.health] || r.health)}</b>
          <span>${r.enabled ? t().smOn : t().smOff} · ${esc(t().smChecked(fmtDate(r.checkedUtc)))}</span></div>
      </div>
      ${state.safeMonitorError ? `<div class="sm-alert">${t().smMonitorError}: ${esc(errorText(state.safeMonitorError, state.safeMonitorDetail))}</div>` : ''}
      ${unsupported ? `<div class="sm-alert">${t().smUnsupported}</div>` : ''}
      ${failed.length ? `<div class="sm-alert"><b>${t().smRepairFailed(failed.length)}</b>
        ${failed.map((x) => `<div>${esc(x.name)}: ${esc(errorText(x.error))}</div>`).join('')}</div>` : ''}
      <p class="cache-note">${esc(r.message || '')}</p>
      <p class="cache-note strong">${t().smMonitor}</p>
      <div class="cache-actions">
        ${r.enabled ? btn('sm-disable', t().smDisable) : btn('sm-enable', t().smEnable, 'light', unsupported)}
        ${btn('sm-scan', t().smScan)}
        ${r.enabled ? btn('sm-enforce', t().smRepair, 'dark', unsupported) : ''}
        ${btn('sm-export', t().smExport)}
      </div>`;
  }
  const order = { red: 0, yellow: 1, green: 2 };
  const rows = (r?.services || []).slice().sort((a, b) => (order[a.health] ?? 3) - (order[b.health] ?? 3));
  const svc = (x) => `
    <div class="card row sm-row">
      <span class="health-dot small ${esc(x.health)}"></span>
      <div class="row-body">
        <div class="row-title">${esc(x.displayName || x.name)} <span class="muted sm-name">${esc(x.name)}</span>
          ${x.mustRun ? `<span class="tag">${t().smMust}</span>` : !x.autoRepair ? `<span class="tag">${t().smAudit}</span>` : ''}</div>
        <div class="row-desc">${esc(t().states[x.state] || x.state)} · ${esc(t().modes2[x.startMode] || x.startMode)} · ${esc(t().smReason[x.reason] || x.reason)}</div>
      </div>
    </div>`;

  return `
    <div class="card detail-head">
      <div class="tile-icon">${icon('safemode')}</div>
      <div><h1>${t().safemode}</h1><p>${t().smDesc}</p></div>
    </div>
    <div class="card cache-card">${body}</div>
    ${rows.length ? `<h3 class="section-title">${t().smServices}</h3><div class="rows">${rows.map(svc).join('')}</div>` : ''}`;
}

function backupName(b) {
  if (b.kind === 'debloat') return t().debloat.removalRecord;
  if (b.kind === 'startup') return t().debloat.startup;
  if (b.kind === 'cache') return t().bkCacheName;
  if (b.kind === 'services') return t().bkServicesName;
  return state.tweaks.find((x) => x.id === b.tweakId)?.name || b.tweakId || b.backupId;
}
const bkReasonText = (code) => t().bkReason[code] || errorText(code);

function renderBackups() {
  const d = state.bk;
  const busy = state.bkBusy;
  if (!d && busy === 'list') return backupHead() + `<div class="card cache-card"><div class="cache-status muted">${t().bkLoading}</div></div>`;
  if (!d) return backupHead() + `<div class="card cache-card"><div class="cache-status">${esc(errorText(state.bkError))}</div>
    <div class="cache-actions"><button class="pill dark" id="bk-reload">${t().bkReload}</button></div></div>`;

  const list = d.backups || [];
  const restorable = list.filter((b) => b.canRestore).length;
  const warnings = d.warnings || [];
  const res = state.bkResult;
  const resItems = res?.results || [];
  const count = (st) => resItems.filter((x) => x.status === st).length;
  const byId = Object.fromEntries(list.map((b) => [b.backupId, b]));

  const row = (b) => {
    const open = state.bkOpen === b.backupId;
    const pv = state.bkPreview[b.backupId];
    const mine = busy === b.backupId;
    return `
      <div class="card bk-item">
        <div class="row">
          <div class="row-body">
            <div class="row-title">${esc(backupName(b))}
              <span class="tag">${esc(t().bkKind[b.kind] || b.kind)}</span>
              <span class="tag">${esc(t().bkStatus[b.status] || b.status)}</span></div>
            <div class="row-desc">${esc(fmtDate(b.createdUtc))}${!b.canRestore && b.reason ? ' · ' + esc(bkReasonText(b.reason)) : ''}</div>
          </div>
          <button class="pill dark" data-bk-preview="${esc(b.backupId)}" ${busy ? 'disabled' : ''}>${open ? t().bkHide : t().bkPreview}</button>
          ${b.canRestore ? `<button class="pill light" data-bk-restore="${esc(b.backupId)}" ${busy ? 'disabled' : ''}>${mine ? '…' : t().bkRestore}</button>` : ''}
          <button class="pill dark" data-bk-export="${esc(b.backupId)}" ${busy ? 'disabled' : ''}>${t().bkExport}</button>
        </div>
        ${open ? `<div class="bk-preview">
          ${!pv ? `<div class="muted">…</div>` : !pv.ok ? `<div class="sm-alert">${esc(errorText(pv.error))}</div>` : `
            <div class="${pv.backup?.canRestore ? 'muted' : 'sm-alert'}">${pv.backup?.canRestore ? t().bkReady : esc(bkReasonText(pv.backup?.reason))}</div>
            <div class="bk-label">${t().bkOriginal}</div>
            <pre>${esc(JSON.stringify(pv.snapshot, null, 2).slice(0, 6000))}</pre>`}
        </div>` : ''}
      </div>`;
  };

  return backupHead() + `
    <div class="card cache-card">
      <div class="cache-total"><b>${list.length}</b><span>${t().bkCount(list.length, restorable)}</span></div>
      ${warnings.length ? `<div class="sm-alert"><b>${t().bkWarnings}</b>${warnings.map((w) => `<div>${esc(w.file)}: ${esc(errorText(w.error))}</div>`).join('')}</div>` : ''}
      <p class="cache-note">${esc(d.message || '')}</p>
      <div class="cache-actions">
        <button class="pill light" id="bk-all" ${busy || !restorable ? 'disabled' : ''}>${busy === 'all' ? '…' : t().bkRestoreAll}</button>
        <button class="pill dark" id="bk-reload" ${busy ? 'disabled' : ''}>${t().bkReload}</button>
      </div>
      ${busy === 'all' ? `<p class="cache-note bk-working" role="status">${esc(t().bkWorking)}</p>` : ''}
    </div>
    ${resItems.length ? `
      <h3 class="section-title">${t().bkResult}</h3>
      <div class="card cache-card bk-result">
        <div class="${res.ok ? 'muted' : 'sm-alert'}">${res.ok ? t().bkDone : t().bkPartial} · ${t().bkSummary(count('restored'), count('skipped'), count('failed'))}</div>
        <div class="cache-list">${resItems.map((x) => `
          <div><span>${esc(byId[x.backupId] ? backupName(byId[x.backupId]) : x.backupId)}</span>
            <span class="muted">${x.reason ? esc(bkReasonText(x.reason)) : ''}</span>
            <b class="res-${esc(x.status)}">${esc(t().bkRes[x.status] || x.status)}</b></div>`).join('')}</div>
      </div>` : ''}
    <h3 class="section-title">${t().backupsPage}</h3>
    <div class="rows">${list.length ? list.map(row).join('') : `<div class="card empty">${t().bkEmpty}</div>`}</div>`;
}

function backupHead() {
  return `
    <div class="card detail-head">
      <div class="tile-icon">${icon('backups')}</div>
      <div><h1>${t().backupsPage}</h1><p>${t().bkDesc}</p></div>
    </div>`;
}

// Clean progress bar while the update downloads (0–100 %); only shown during the download.
function updateBar() {
  const u = state.update || {};
  if (u.status !== 'downloading') return '';
  const p = Math.max(0, Math.min(100, Math.round(u.percent ?? 0)));
  // Width is set by paintUpdateBar (CSP forbids inline style attributes).
  return `<div class="up-bar" id="up-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="${esc(t().updates)}"><i></i></div>`;
}
function paintUpdateBar() {
  const bar = $('#up-bar');
  if (!bar) return false;
  const p = Math.max(0, Math.min(100, Math.round(state.update?.percent ?? 0)));
  bar.setAttribute('aria-valuenow', p);
  bar.firstElementChild.style.width = `${p}%`;
  return true;
}

function updateText() {
  const u = state.update || {};
  const st = t().upStatus;
  if (u.status === 'downloading') return st.downloading(u.version || '', u.percent ?? 0);
  if (u.status === 'ready') return st.ready(u.version || '');
  if (u.status === 'error') return st.error(u.error || '');
  const base = st[u.status] || st.idle;
  return u.checkedAt && (u.status === 'latest' || u.status === 'error') ? `${base} · ${t().upChecked(fmtDate(u.checkedAt))}` : base;
}

// "gta:x64\audio\…" liegt im GTA-V-Ordner, alles andere unter FiveM.app
const showTarget = (t) => (t.startsWith('gta:') ? 'GTA V\\' + t.slice(4) : 'FiveM\\' + t);

function renderMods() {
  const d=state.mods, busy=state.modsBusy, tr=MOD_UI_TEXT[state.lang]||MOD_UI_TEXT.en;
  const rows=Array.isArray(d?.mods)?d.mods:[];
  const enabled=rows.filter(m=>m.enabled).length;
  const totalSize=rows.reduce((sum,m)=>sum+Math.max(0,Number(m.sizeBytes)||0),0);
  const query=String(state.modsQuery||'').trim().toLocaleLowerCase();
  const filtered=rows.filter(m=>(state.modsTab==='all'||m.category===state.modsTab)&&
      `${m.name||''} ${m.category||''} ${(Array.isArray(m.targets)?m.targets:[]).join(' ')}`.toLocaleLowerCase().includes(query));
  const sorted=[...filtered].sort((a,b)=>state.modsSort==='name'?String(a.name||'').localeCompare(String(b.name||''),state.lang):
    state.modsSort==='size'?(Number(b.sizeBytes)||0)-(Number(a.sizeBytes)||0):
    String(b.importedUtc||'').localeCompare(String(a.importedUtc||'')));
  const categories=['all',...MOD_CATS];
  const count=c=>c==='all'?rows.length:rows.filter(m=>m.category===c).length;
  const tab=c=>`<button data-mod-tab="${c}" class="${state.modsTab===c?'active':''}" aria-pressed="${state.modsTab===c}">${esc(c==='all'?t().all:t().modCats[c])}<span>${count(c)}</span></button>`;
  const sorter=k=>`<button data-mod-sort="${k}" class="${state.modsSort===k?'active':''}" aria-pressed="${state.modsSort===k}">${esc(tr.sort[k])}</button>`;
  const header=`<div class="card detail-head mod-hero"><div class="tile-icon">${icon('mods')}</div><div><h1>${esc(t().modsPage)}</h1><p>${esc(t().modsDesc)}</p></div><span class="mod-connection ${d?.fivemFound?'ok':''}"><i></i>${esc(d?.fivemFound?tr.detected:tr.notDetected)}</span></div>`;
  const actions=`<div class="card mod-toolbar"><div><b>${esc(tr.manage)}</b><p>${esc(tr.subtitle)}</p></div><div class="mod-toolbar-actions"><button class="pill light" data-mod-import="file" ${busy?'disabled':''}>${esc(t().modsImportFile)}</button><button class="pill dark" data-mod-import="folder" ${busy?'disabled':''}>${esc(t().modsImportFolder)}</button><button class="pill dark" id="mods-open" ${busy||!d?.fivemFound?'disabled':''}>${esc(t().modsOpenFolder)}</button><button class="pill dark" id="mods-reload" ${busy?'disabled':''}>${esc(t().reload)}</button></div></div>`;
  if(!d)return header+`<div class="card mod-placeholder">${esc(busy==='list'?t().modsLoading:errorText(state.modsError))}</div>`+actions+renderResolution();
  const stats=`<div class="mod-stats">
    <div class="card mod-stat"><span>${esc(tr.total)}</span><strong>${rows.length}</strong><small>${esc(tr.totalSub)}</small></div>
    <div class="card mod-stat emphasis"><span>${esc(tr.enabled)}</span><strong>${enabled}</strong><small>${esc(tr.enabledSub)}</small></div>
    <div class="card mod-stat"><span>${esc(tr.disabled)}</span><strong>${rows.length-enabled}</strong><small>${esc(tr.disabledSub)}</small></div>
    <div class="card mod-stat"><span>${esc(tr.size)}</span><strong>${esc(fmtBytes(totalSize))}</strong><small>${esc(tr.sizeSub)}</small></div>
  </div>`;
  const paths=`<div class="card mod-paths"><div><b>FiveM</b><code title="${esc(d.root||'')}">${esc(d.root||tr.notDetected)}</code></div><div><b>GTA V</b><code title="${esc(d.gtaRoot||'')}">${esc(d.gtaRoot||t().modsNoGta)}</code></div>${d.fivemFound?'':`<p class="mod-warning">${esc(t().modsNoFivem)}</p>`}${state.modsError?`<p class="mod-warning">${esc(errorText(state.modsError))} <button class="pill dark" data-mod-reload>${esc(t().reload)}</button></p>`:''}</div>`;
  const makeCard=m=>{
    const id=String(m.id||''), valid=/^[a-f0-9]{12}$/i.test(id), active=!!m.enabled;
    const name=String(m.name||tr.untitled);
    const category=MOD_CATS.includes(m.category)?m.category:'other';
    const targets=(Array.isArray(m.targets)?m.targets:[]).filter(v=>typeof v==='string'&&v.length);
    const open=state.modsExpanded.has(id);
    const detailPaths=targets.slice(0,30).map(p=>`<li>${esc(showTarget(p))}</li>`).join('');
    return `<article class="card mod-card ${active?'enabled':''}">
      <div class="mod-card-head"><div class="mod-icon">${icon(category)}</div><div class="mod-card-title"><h3 title="${esc(name)}">${esc(name)}</h3><small>${esc(t().modCats[category])}</small></div><span class="mod-state ${active?'enabled':''}"><i></i>${esc(active?tr.active:tr.inactive)}</span></div>
      <div class="mod-meta"><span>${esc(t().modsFiles(Math.max(0,Number(m.fileCount)||0)))}</span><span>${esc(fmtBytes(Math.max(0,Number(m.sizeBytes)||0)))}</span>${m.skippedCount?`<span title="${esc(t().modsSkippedHint)}">${esc(t().modsSkipped(m.skippedCount))}</span>`:''}</div>
      <div class="mod-target" title="${esc(targets.length?showTarget(targets[0]):tr.noFiles)}">${esc(targets.length?showTarget(targets[0]):tr.noFiles)}${targets.length>1?` · +${targets.length-1}`:''}</div>
      ${open?`<div class="mod-details"><b>${esc(tr.targets)}</b><ul>${detailPaths||`<li>${esc(tr.noFiles)}</li>`}${targets.length>30?`<li>+${targets.length-30}</li>`:''}</ul>${m.importedUtc?`<p>${esc(tr.imported)}: ${esc(fmtDate(m.importedUtc))}</p>`:''}</div>`:''}
      <div class="mod-card-footer"><button class="mod-details-button" data-mod-details="${esc(id)}" aria-expanded="${open}">${esc(open?tr.hideDetails:tr.details)} <span>${open?'−':'+'}</span></button><button class="pill dark danger" data-mod-remove="${esc(id)}" ${busy||!valid?'disabled':''}>${esc(t().modsRemove)}</button><label class="switch ${busy===id?'busy':''}"><input type="checkbox" data-mod-toggle="${esc(id)}" aria-label="${esc(name)}" ${active?'checked':''} ${busy||!valid?'disabled':''}><span></span></label></div>
    </article>`;
  };
  const filters=`<div class="mod-filter-bar"><label class="mod-search"><span>${esc(tr.searchLabel)}</span><input id="mods-search" type="search" autocomplete="off" spellcheck="false" value="${esc(state.modsQuery||'')}" placeholder="${esc(tr.search)}"></label><div class="mod-filter-cats">${categories.map(tab).join('')}</div><div class="mod-sort"><span>${esc(tr.sortLabel)}</span>${['recent','name','size'].map(sorter).join('')}</div></div>`;
  const mods=`<div class="mod-list-header"><h2>${esc(tr.library)} <span>${sorted.length}/${rows.length}</span></h2></div>${state.modsTab==='sound'?`<p class="hint">${esc(t().modsSoundHint)}</p>`:''}<div class="mod-grid">${sorted.length?sorted.map(makeCard).join(''):`<div class="card mod-placeholder">${esc(query?tr.noSearch:t().modsEmpty)}</div>`}</div>`;
  return header+stats+actions+paths+filters+mods+`<div class="mod-resolution">${renderResolution()}</div>`;
}

function renderResolution() {
  const r = state.res;
  const f = state.resForm;
  let body;
  if (!r && !state.resError) body = `<div class="cache-status muted">${t().modsLoading}</div>`;
  else if (!r) body = `<div class="cache-status">${esc(errorText(state.resError))}</div><div class="cache-actions"><button class="pill dark" id="res-reload">${t().reload}</button></div>`;
  else {
    const mode = (w) => `<button data-res-mode="${w}" class="${f.windowed === w ? 'active' : ''}">${t().resModes[w]}</button>`;
    const preset = ([w, h, label]) => `<button class="res-preset${f.width === w && f.height === h ? ' active' : ''}" data-res="${w}x${h}"><b>${w} × ${h}</b><span>${label}</span></button>`;
    const changed = f.width !== r.width || f.height !== r.height || f.windowed !== r.windowed;
    body = `
      <div class="res-now"><b>${r.width} × ${r.height}</b><span>${t().resModes[r.windowed] || ''}${r.refreshRate ? ' · ' + r.refreshRate + ' Hz' : ''}</span></div>
      <div class="cache-root" title="${esc(r.file)}">${esc(r.file)}</div>
      <div class="res-presets">${RES_PRESETS.map(preset).join('')}</div>
      <div class="res-custom">
        <label>${t().resWidth}<input type="number" id="res-w" min="640" max="7680" value="${f.width}"></label>
        <span class="res-x">×</span>
        <label>${t().resHeight}<input type="number" id="res-h" min="480" max="4320" value="${f.height}"></label>
        <div class="seg">${mode(0)}${mode(2)}${mode(1)}</div>
      </div>
      <p class="cache-note">${t().resHint}</p>
      <div class="cache-actions">
        <button class="pill light" id="res-apply" ${state.resBusy || !changed ? 'disabled' : ''}>${state.resBusy ? '…' : t().resApply}</button>
        ${r.hasBackup ? `<button class="pill dark" id="res-reset" ${state.resBusy ? 'disabled' : ''}>${t().resReset}</button>` : ''}
      </div>`;
  }
  return `<h3 class="section-title">${t().resTitle}</h3><div class="card cache-card res-card">${body}</div>`;
}

const SET_TEXT = {
  de: { account: 'H1T.CC Account', accountDesc: 'Lizenz, verknüpfter PC, Profil und Datenschutz.', details: 'Details', support: 'Support', supportDesc: 'Hilfe, Tickets und Kundenbereich. Der Support-Bericht fasst Systeminfos und Fehlerprotokolle in einer Datei für den Support zusammen.', report: 'Support-Bericht exportieren', reportDone: 'Support-Bericht gespeichert. Schick die Datei an den Support.', open: 'Öffnen',
    sys: 'Systeminfo', cpu: 'CPU', gpu: 'GPU', ram: 'RAM', os: 'Windows',
    spotify: 'Spotify', spotifyDesc: 'Zeigt den laufenden Song aus der Spotify-Desktop-App im Dashboard und steuert ihn (Windows-Medienwiedergabe, kein Login nötig).', spotifyShow: 'Im Dashboard anzeigen', spotifyOpen: 'Spotify öffnen',
    boot: 'Startanimation', bootDesc: 'Sound der Startanimation – komplett im Tweaker erzeugt.', bootSound: 'Sound',
    design: 'Design', designDesc: 'Dunkel oder hell – gilt für die ganze Oberfläche. Der Design-Knopf oben rechts schaltet der Reihe nach weiter (Dunkel → Hell → Winter). Vom 1.12. bis 6.1. startet der Tweaker im Winter-Design; deine Wahl gilt dann bis Saisonende.', dark: 'Dunkel', light: 'Hell', winterTheme: 'Winter', themeNext: 'Klick: weiter zu',
    reloadTitle: 'Daten neu laden', on: 'An', off: 'Aus' },
  en: { account: 'H1T.CC account', accountDesc: 'License, linked PC, profile and privacy.', details: 'Details', support: 'Support', supportDesc: 'Help, tickets and Customer Area. The support report puts system info and error logs into one file for support.', report: 'Export support report', reportDone: 'Support report saved. Send the file to support.', open: 'Open',
    sys: 'System info', cpu: 'CPU', gpu: 'GPU', ram: 'RAM', os: 'Windows',
    spotify: 'Spotify', spotifyDesc: 'Shows and controls the song playing in the Spotify desktop app on the dashboard (Windows media session, no login needed).', spotifyShow: 'Show on dashboard', spotifyOpen: 'Open Spotify',
    boot: 'Startup animation', bootDesc: 'Sound for the startup animation – generated entirely inside the tweaker.', bootSound: 'Sound',
    design: 'Design', designDesc: 'Dark or light – for the whole interface. The design button at the top right steps through them in turn (Dark → Light → Winter). From 1 Dec to 6 Jan the tweaker starts in the winter design; your choice then holds until the season ends.', dark: 'Dark', light: 'Light', winterTheme: 'Winter', themeNext: 'Click: next is',
    reloadTitle: 'Reload data', on: 'On', off: 'Off' },
  it: { account: 'Account H1T.CC', accountDesc: 'Licenza, PC collegato, profilo e privacy.', details: 'Dettagli', support: 'Supporto', supportDesc: 'Aiuto, ticket e area clienti. Il report di supporto raccoglie info di sistema e log degli errori in un unico file per il supporto.', report: 'Esporta report di supporto', reportDone: 'Report di supporto salvato. Invia il file al supporto.', open: 'Apri',
    sys: 'Info di sistema', cpu: 'CPU', gpu: 'GPU', ram: 'RAM', os: 'Windows',
    spotify: 'Spotify', spotifyDesc: 'Mostra e controlla nel dashboard il brano dell’app desktop di Spotify (sessione multimediale di Windows, nessun login).', spotifyShow: 'Mostra nel dashboard', spotifyOpen: 'Apri Spotify',
    boot: 'Animazione di avvio', bootDesc: 'Audio dell’animazione di avvio – generato interamente nel tweaker.', bootSound: 'Audio',
    design: 'Design', designDesc: 'Scuro o chiaro – per tutta l’interfaccia. Il pulsante del design in alto a destra passa all’uno dopo l’altro (Scuro → Chiaro → Inverno). Dal 1/12 al 6/1 il tweaker si avvia nel design invernale; la tua scelta vale fino alla fine della stagione.', dark: 'Scuro', light: 'Chiaro', winterTheme: 'Inverno', themeNext: 'Clic: poi',
    reloadTitle: 'Ricarica dati', on: 'On', off: 'Off' },
};
const SET_ICONS = {
  account: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="6.5" r="2.8"/><path d="M15.5 12.4c3 0 5.2 1.6 6 4.8"/>',
  support: '<path d="M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/><path d="M17 9h3a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3l-4-3h-4"/>',
  sys: '<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  update: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
  spotify: '<circle cx="12" cy="12" r="10"/><path d="M7 9.5c3.5-1.2 7.4-.9 10.4.9M7.6 12.6c2.9-.9 6-.6 8.6.8M8.3 15.5c2.3-.6 4.6-.4 6.6.6"/>',
  boot: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12"/>',
  design: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/>',
  lang: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  file: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/>',
  reload: '<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>',
};
function renderSettings() {
  const s = SET_TEXT[state.lang] || SET_TEXT.de, u = state.update || {}, info = state.info || {};
  const ic = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SET_ICONS[k]}</svg>`;
  const card = (k, title, desc, body) => `<section class="card set-card">${ic(k)}<h3>${esc(title)}</h3>${desc ? `<p>${desc}</p>` : ''}${body}</section>`;
  const row = (a, b) => `<div class="set-row"><span>${esc(a)}</span><b title="${esc(b || '')}">${esc(b || '–')}</b></div>`;
  const upBtn = u.status === 'ready' ? `<button class="pill light" id="up-install">${t().upInstall}</button>`
    : u.status === 'unsupported' ? '' : `<button class="pill light" id="up-check" ${u.status === 'checking' || u.status === 'downloading' ? 'disabled' : ''}>${t().upCheck}</button>`;
  const spotifyOn = store.get('spotifyCard', '1') === '1', bootSound = store.get('h1tBootSound', '1') === '1';
  const langBtn = (l, label) => `<button data-lang="${l}" class="${state.lang === l ? 'active' : ''}">${label}</button>`;
  return `<div class="set-grid">
    ${card('account', s.account, esc(s.accountDesc), `<div class="set-actions"><button class="pill dark" data-go="account">${esc(s.details)}</button></div>`)}
    ${card('support', s.support, esc(s.supportDesc), `<div class="set-actions"><button class="pill dark" id="set-support">${esc(s.open)}</button><button class="pill dark" id="set-report">${esc(s.report)}</button></div>`)}
    ${card('sys', s.sys, '', `${row(s.cpu, info.cpu)}${row(s.gpu, info.gpu)}${row(s.ram, info.ramGB ? `${info.ramGB} GB` : '')}${row(s.os, info.os)}`)}
    ${card('update', t().updates, `<span id="up-text">${esc(PRODUCT_VERSION)} · ${esc(updateText())}</span>`, `${updateBar()}<div class="set-actions">${upBtn}</div>`)}
    ${card('spotify', s.spotify, esc(s.spotifyDesc), `<div class="set-row"><span>${esc(s.spotifyShow)}</span><label class="switch"><input type="checkbox" id="set-spotify" ${spotifyOn ? 'checked' : ''} aria-label="${esc(s.spotifyShow)}"><span></span></label></div><div class="set-actions"><button class="pill dark" id="set-spotify-open">${esc(s.spotifyOpen)}</button></div>`)}
    ${card('boot', s.boot, esc(s.bootDesc), `<div class="set-row"><span>${esc(s.bootSound)}</span><label class="switch"><input type="checkbox" id="set-bootsound" ${bootSound ? 'checked' : ''} aria-label="${esc(s.bootSound)}"><span></span></label></div>`)}
    ${card('design', s.design, esc(s.designDesc), `<div class="seg">${offeredThemes().map((k) => `<button data-theme="${k}" class="${themeName() === k ? 'active' : ''}">${esc(s[k === 'winter' ? 'winterTheme' : k])}</button>`).join('')}</div>`)}
    ${card('lang', t().language, esc(t().languageDesc), `<div class="seg">${langBtn('de', 'Deutsch')}${langBtn('en', 'English')}${langBtn('it', 'Italiano')}</div>`)}
    ${state.exe ? card('file', t().appLocTitle, esc(t().appLocDesc), `<div class="mono" title="${esc(state.exe)}">${esc(state.exe)}</div><div class="set-actions"><button class="pill dark" id="app-show">${t().appShow}</button><button class="pill dark" id="app-lnk-desktop">${t().appLnkDesktop}</button></div>`) : ''}
    ${card('reload', s.reloadTitle, `${esc(t().backend)}: <b>${esc(t().modes[state.mode] || state.mode || '…')}</b>`, `<div class="set-actions"><button class="pill dark" id="reload">${t().reload}</button></div>`)}
  </div>`;
}

function render() {
  // the Spotify volume slider is being dragged: render right after it is released (dashboard-media.js)
  if (state.route.page === 'home' && window.DashboardMedia?.holdRender?.()) return;
  document.documentElement.lang = state.lang;
  renderNav();
  renderCrumbs();
  const language=$('#h1t-language');if(language&&language.value!==state.lang)language.value=state.lang;
  const langCode=$('#h1t-lang-code');if(langCode)langCode.textContent=state.lang.toUpperCase();
  const r = state.route;
  const upReady = state.update?.status === 'ready'
    ? `<div class="restart"><span>${esc(t().upBanner())}</span><button class="pill" id="up-install">${t().upInstall}</button></div>`
    : '';
  let html = upReady;
  if (state.loading && !['settings', 'cleanup', 'safemode', 'backups', 'mods', 'profiles', 'search', 'account'].includes(r.page)) {
    html += '<div class="rows">' + '<div class="skeleton"></div>'.repeat(5) + '</div>';
  } else if (r.page === 'home') html += renderHome();
  else if (r.page === 'extra') html += renderExtra();
  else if (r.page === 'color') html += window.ColorPage.html(state.lang);
  else if (r.page === 'h1tmods') html += window.H1tMods.html();
  else if (r.page === 'hitreg') html += renderHitreg();
  else if (r.page === 'bench') html += renderBench();
  else if (r.page === 'account') html += window.H1tAccountUI?.page() || '';
  else if (r.page === 'settings') html += renderSettings();
  else if (r.page === 'cleanup') html += renderCleanup();
  else if (r.page === 'safemode') html += renderSafeMode();
  else if (r.page === 'backups') html += renderBackups();
  else if (r.page === 'mods') html += renderMods();
  else if (r.page === 'profiles') html += renderProfiles();
  else if (r.page === 'search') html += renderSearch();
  else html += renderCategory(r.cat, r.parent);
  const content = $('#content');
  content.innerHTML = html;
  paintUpdateBar();
  mountDisplays();
  // Seitenwechsel: Inhalte gestaffelt hereingleiten lassen (nicht bei jedem Neuzeichnen, z. B. Schalter)
  if (state.enter) {
    state.enter = false;
    content.classList.remove('enter');
    void content.offsetWidth; // Animation neu starten
    content.classList.add('enter');
    const stagger = (els) => els.forEach((el, i) => el.style.setProperty('--i', Math.min(i, 14)));
    stagger([...content.children]);
    content.querySelectorAll('.rows, .tiles, .rings, .home-row, .settings, .tgrid, .stats, .quick, .tiers, .h1t-metrics, .mod-grid, .cfg-list, .h1t-mods-grid, .gt-grid, .acc-grid').forEach((g) => stagger([...g.children]));
    countUp(content);
    clearTimeout(state.enterTimer);
    state.enterTimer = setTimeout(() => content.classList.remove('enter'), 1600);
  }
  content.querySelectorAll('[data-pct]').forEach((el) => { requestAnimationFrame(() => { el.style.width = `${el.dataset.pct}%`; }); });
  renderStatus();
  window.DashboardMedia.mount(state.lang);
  if (r.page === 'color') window.ColorPage.mount(state.lang);
  window.H1tAccountUI?.sync();
  // Ringe erst im nächsten Frame setzen, damit sie sichtbar von 0 aus hochlaufen
  if (r.page === 'home') requestAnimationFrame(paintUsage);
}

// Kennzahlen hochzählen lassen (nur beim Seitenwechsel)
function countUp(root) {
  root.querySelectorAll('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count) || 0;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 900);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = '0';
    requestAnimationFrame(step);
  });
}

// Statusleiste unten: SafeMode, Neustart, laufendes Profil, Rechte, Version
// Keine Fußleiste mehr (Safe Mode hat einen eigenen Tab). Ein ausstehender Neustart erscheint als kleiner Knopf oben.
function renderStatus() {
  const bar=$('#statusbar');if(bar)bar.innerHTML='';
  let slot=$('#h1t-restart-slot');
  if(!slot){const meta=document.querySelector('.h1t-topbar-meta');if(!meta)return;slot=document.createElement('span');slot.id='h1t-restart-slot';meta.prepend(slot);}
  slot.innerHTML=state.restartPending?`<button class="pill h1t-amber h1t-restart-pill" id="sb-restart" title="${esc(t().restartTitle||'')}">${icon('restartpc')}<span>${esc(t().needsRestartShort)}</span></button>`:'';
}

// Live-Werte nur im DOM nachziehen, damit die Seite nicht jede Sekunde neu gebaut wird.
function paintUsage() {
  for (const k of ['cpu', 'gpu', 'ram']) {
    const v = Math.round(state.usage[k] ?? 0);
    const bar = document.querySelector(`[data-ring="${k}"]`);
    if (bar) bar.setAttribute('stroke-dashoffset', RING_C * (1 - v / 100));
    const val = document.querySelector(`[data-ring-val="${k}"]`);
    if (val) val.textContent = state.usage[k] == null ? '—' : `${v}%`;
  }
  const cur = document.querySelector('[data-current]');
  if (cur) cur.textContent = Math.round(state.usage[state.metric] ?? 0);
  const h = state.history[state.metric];
  const line = document.querySelector('[data-line]');
  if (!line || h.length < 2) return;
  const step = 600 / 59;
  const off = 60 - h.length;
  const pts = h.map((v, i) => `${((i + off) * step).toFixed(1)},${(200 - v * 2).toFixed(1)}`);
  line.setAttribute('d', 'M' + pts.join('L'));
  document.querySelector('[data-area]').setAttribute('d', `M${(off * step).toFixed(1)},200L${pts.join('L')}L600,200Z`);
}

async function dashboardApplySafe() {
  const count=state.tweaks.filter(x=>bulkOk(x)&&!x.applied).length;
  if(!count)return;
  const txt={de:['Sichere Tweaks anwenden?',`${count} ausdrücklich als sicher markierte Tweaks werden nacheinander angewendet. Einzelne Änderungen können einen Neustart benötigen.`,'Anwenden'],
    en:['Apply safe tweaks?',`${count} tweaks marked as safe are applied one after another. Some changes may require a restart.`,'Apply'],
    it:['Applicare le ottimizzazioni sicure?',`${count} ottimizzazioni contrassegnate come sicure vengono applicate una dopo l’altra. Alcune modifiche possono richiedere un riavvio.`,'Applica']}[state.lang]||[];
  const confirmed=await confirmDialog(txt[0],txt[1],txt[2]);
  if(confirmed)await applySafe(true);
}
async function dashboardRestoreAll() {
  await bkRestore(null,true);
  if(state.route.page==='home')render();
}

// ---------- Aktionen ----------

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 260); }, type === 'error' ? 6000 : 3000);
}

// Kategorie für einen Import wählen (wenn im Reiter "Alle" importiert wird).
function chooseCategory() {
  return new Promise((resolve) => {
    const modal = $('#modal');
    const extra = $('#modal-extra');
    $('#modal-title').textContent = t().modsChooseTitle;
    $('#modal-text').textContent = t().modsChooseText;
    $('#modal-cancel').textContent = t().cancel;
    $('#modal-ok').classList.add('hidden');
    extra.innerHTML = MOD_CATS.map((c) => `<button class="pill dark cat-pick" data-pick="${c}">${icon(c)}<span>${t().modCats[c]}</span></button>`).join('');
    modal.classList.remove('hidden');
    const done = (v) => {
      modal.classList.add('hidden');
      $('#modal-ok').classList.remove('hidden');
      extra.innerHTML = '';
      extra.onclick = $('#modal-cancel').onclick = modal.onclick = document.onkeydown = null;
      resolve(v);
    };
    extra.onclick = (e) => { const b = e.target.closest('[data-pick]'); if (b) done(b.dataset.pick); };
    $('#modal-cancel').onclick = () => done(null);
    modal.onclick = (e) => { if (e.target === modal) done(null); };
    document.onkeydown = (e) => { if (e.key === 'Escape') done(null); };
  });
}

const confirmRisk = (tw) => confirmDialog(t().riskyTitle(tw.name), `${tw.description} ${t().riskyText}`, t().applyAnyway);

function confirmDialog(title, text, okLabel) {
  return new Promise((resolve) => {
    $('#modal-title').textContent = title;
    $('#modal-text').textContent = text;
    $('#modal-cancel').textContent = t().cancel;
    $('#modal-ok').textContent = okLabel;
    const modal = $('#modal');
    modal.classList.remove('hidden');
    $('#modal-cancel').focus();
    const done = (v) => {
      modal.classList.add('hidden');
      $('#modal-ok').onclick = $('#modal-cancel').onclick = modal.onclick = document.onkeydown = null;
      resolve(v);
    };
    $('#modal-ok').onclick = () => done(true);
    $('#modal-cancel').onclick = () => done(false);
    modal.onclick = (e) => { if (e.target === modal) done(false); };
    document.onkeydown = (e) => { if (e.key === 'Escape') done(false); };
  });
}

// Game Booster (Kategorie gaming) ist vorerst entfernt: diese Tweaks erscheinen nirgends in der Oberfläche.
// Bestehende Sicherungen bleiben im Backend und lassen sich unter Sicherungen weiter zurücksetzen.
const HIDDEN_CATS = new Set(['gaming']);
// Tweaks, die auf diesem PC nicht anwendbar sind (Bestandteil fehlt), werden ausgeblendet statt ausgegraut.
const NOT_APPLICABLE = new Set(['optional_component_missing', 'legacy_feature_unavailable', 'recall_policy_unavailable', 'network_adapter_missing']);
// Windows reason of the last failure per code, so every page can show it without passing it along.
const lastErrorDetail = new Map();
// Disabled shadow copy services block every restore point (restore_point_service_disabled). Offer the repair once,
// then repeat the request that failed; a batch waits for the answer instead of asking again for every tweak.
const RP_REPAIR_TEXT = {
  de: ['Wiederherstellungspunkte reparieren?', 'Auf diesem PC sind Wiederherstellungspunkte ausgeschaltet (Computerschutz für das Systemlaufwerk oder der Dienst „Volumeschattenkopie“, oft durch andere Tweak-Tools). Ohne Wiederherstellungspunkt ändert die App nichts. Sie schaltet den Computerschutz für das Systemlaufwerk ein und stellt die Schattenkopie-Dienste auf „Manuell“ (Windows-Standard), danach geht es weiter. „Alles wiederherstellen“ setzt die Dienste zurück; der Computerschutz bleibt an, damit keine Wiederherstellungspunkte gelöscht werden.', 'Reparieren', 'Repariert. Wiederherstellungspunkte funktionieren wieder.'],
  en: ['Repair restore points?', 'Restore points are turned off on this PC (system protection for the system drive or the “Volume Shadow Copy” service, often by other tweak tools). Without a restore point the app changes nothing. It turns on system protection for the system drive and sets the shadow copy services to “Manual” (Windows default), then continues. “Restore all” sets the services back; system protection stays on so no restore points are deleted.', 'Repair', 'Repaired. Restore points work again.'],
  it: ['Riparare i punti di ripristino?', 'Su questo PC i punti di ripristino sono disattivati (protezione del sistema per l’unità di sistema o servizio “Copia shadow del volume”, spesso da altri strumenti di tweak). Senza un punto di ripristino l’app non modifica nulla. Attiva la protezione del sistema per l’unità di sistema e imposta i servizi di copia shadow su “Manuale” (predefinito di Windows), poi continua. “Ripristina tutto” reimposta i servizi; la protezione del sistema resta attiva per non eliminare punti di ripristino.', 'Ripara', 'Riparato. I punti di ripristino funzionano di nuovo.'],
};
let rpRepairPending = null, rpRepairDeclined = false;
function offerRestorePointRepair() {
  if (rpRepairDeclined) return Promise.resolve(false);
  if (!rpRepairPending) {
    rpRepairPending = (async () => {
      const [title, text, go, done] = RP_REPAIR_TEXT[state.lang] || RP_REPAIR_TEXT.en;
      if (!(await confirmDialog(title, text, go))) { rpRepairDeclined = true; return false; }
      const res = await callOnce('restorepoint-repair');
      if (res?.ok) { toast(done); return true; }
      toast(errorText(res?.error, res?.detail), 'error');
      return false;
    })().finally(() => { rpRepairPending = null; });
  }
  return rpRepairPending;
}

async function call(action, id, extra = {}) {
  const res = await callOnce(action, id, extra);
  if (res?.error === 'restore_point_service_disabled' && !String(action).startsWith('restorepoint-') && await offerRestorePointRepair()) return callOnce(action, id, extra);
  return res;
}

async function callOnce(action, id, extra = {}) {
  try {
    const res = await bridge.call({ action, id, lang: state.lang, ...extra });
    if (res && res.ok === false && res.error) { if (res.detail) lastErrorDetail.set(res.error, res.detail); else lastErrorDetail.delete(res.error); }
    if (action === 'list' && res?.ok && Array.isArray(res.tweaks)) res.tweaks = res.tweaks.filter((tw) => (!HIDDEN_CATS.has(catOf(tw)) || GAMING_IDS.includes(tw.id)) && !(tw.available === false && NOT_APPLICABLE.has(tw.stateError)));
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function setTweak(id, apply, { quiet = false } = {}) {
  const tw = state.tweaks.find((x) => x.id === id);
  if (!tw || tw.available === false || state.busy.has(id)) return false;
  state.busy.add(id);
  render();
  const res = await call(apply ? 'apply' : 'revert', id, { confirmDataLoss: apply && id === 'debloat.recall.off' });
  state.busy.delete(id);
  if (res?.ok) {
    tw.applied = !!res.applied;
    if (res.restartRequired) state.restartPending = true;
    logActivity(tw.applied ? 'on' : 'off', tw.applied ? t().applied(tw.name) : t().reverted(tw.name));
    if (!quiet) {
      const extra = t().statusMsg[res.status];
      toast(extra ? `${tw.name}: ${extra}` : (tw.applied ? t().applied(tw.name) : t().reverted(tw.name)));
    }
  } else {
    if (!quiet) toast(`${tw.name}: ${errorText(res?.error, res?.detail)}`, 'error');
    logActivity('fail', `${tw.name}: ${errorText(res?.error, res?.detail)}`);
      // A failed native call may have rolled back or left a recoverable partial change.
      const refreshed = await call('list');
      if (refreshed?.ok) state.tweaks = refreshed.tweaks;
  }
  render();
  state.lastError = res?.ok ? null : res?.error;
  return !!res?.ok;
}

async function applySafe(global) {
  const list = (global ? state.tweaks : tweaksIn(state.route.cat)).filter((x) => bulkOk(x) && !x.applied);
  let ok = 0;
  for (const x of list) if (await setTweak(x.id, true, { quiet: true })) ok++;
  toast(t().safeDone(ok, list.length), ok === list.length ? 'info' : 'error');
}

async function cacheInfo() {
  state.cacheBusy = 'info';
  render();
  const res = await call('cache-info');
  state.cacheBusy = null;
  if (res?.ok) { state.cache = res; state.cacheError = null; }
  else { state.cache = null; state.cacheError = res?.error; }
  if (state.route.page === 'cleanup') render();
}

async function cacheOp(busyKey, action, extra, onOk) {
  state.cacheBusy = busyKey;
  render();
  const res = await call(action, undefined, extra);
  state.cacheBusy = null;
  if (res?.ok) onOk(res);
  else toast(errorText(res?.error, res?.detail), 'error');
  await cacheInfo();
}

async function cacheClean() {
  if (!(await confirmDialog(t().cleanTitle, t().cleanText, t().cleanOk))) return;
  cacheOp('clean', 'cache-clean', {}, (r) =>
    toast(r.status === 'unchanged' ? t().unchangedCache : t().cleaned(fmtBytes(r.removedFromActiveCacheBytes || 0))));
}

const cacheRestore = (backupId) => cacheOp(backupId, 'cache-restore', { backupId }, () => toast(t().restoredMsg));

async function cachePurge(backupId, date) {
  if (!(await confirmDialog(t().purgeTitle, t().purgeText(date), t().purgeOk))) return;
  cacheOp(backupId, 'cache-purge', { backupId, confirmPurge: true }, (r) => toast(t().purgedMsg(fmtBytes(r.freedBytes || 0))));
}

async function safeAction(kind) {
  if (kind === 'enable' && !(await confirmDialog(t().smEnableTitle, t().smEnableText, t().smEnableOk))) return;
  state.safeBusy = kind;
  render();
  const res = await call(`safemode-${kind}`);
  state.safeBusy = null;
  if (res?.ok) {
    state.safe = res;
    state.safeError = null;
    const failed = (res.repairs || []).filter((x) => !x.ok).length;
    const fixed = (res.repairs || []).length - failed;
    if (kind === 'enable') toast(t().smEnabled);
    if (kind === 'disable') toast(t().smDisabled);
    if (failed) toast(t().smRepairFailed(failed), 'error');
    else if (fixed && kind !== 'scan') toast(t().smRepaired(fixed));
  } else {
    if (kind === 'scan') state.safeError = res?.error;
    toast(errorText(res?.error, res?.detail), 'error');
  }
  if (state.route.page === 'safemode') render();
}

async function supportExport() {
  let res;
  try { res = await bridge.exportJson('support'); } catch (err) { res = { ok: false, error: err.message }; }
  const s = SET_TEXT[state.lang] || SET_TEXT.de;
  if (res?.ok && !res.canceled) toast(s.reportDone);
  else if (!res?.ok) toast(errorText(res?.error, res?.detail), 'error');
}

async function safeExport() {
  state.safeBusy = 'export';
  render();
  let res;
  try { res = await bridge.exportJson('safemode'); } catch (err) { res = { ok: false, error: err.message }; }
  state.safeBusy = null;
  if (res?.ok && !res.canceled) toast(t().smExported);
  else if (!res?.ok) toast(errorText(res?.error, res?.detail), 'error');
  render();
}

async function bkList() {
  state.bkBusy = 'list';
  render();
  const res = await call('backup-list');
  state.bkBusy = null;
  if (res?.ok) { state.bk = res; state.bkError = null; }
  else { state.bk = null; state.bkError = res?.error; }
  state.bkPreview = {};
  if (state.route.page === 'backups') render();
}

async function bkTogglePreview(id) {
  if (state.bkOpen === id) { state.bkOpen = null; render(); return; }
  state.bkOpen = id;
  render();
  if (!state.bkPreview[id]) {
    state.bkPreview[id] = await call('backup-preview', undefined, { backupId: id });
    if (state.route.page === 'backups') render();
  }
}

// Tweak-Status nach einer Wiederherstellung still neu einlesen (ohne Ladeanzeige).
async function refreshTweaks() {
  const list = await call('list');
  if (list?.ok) state.tweaks = list.tweaks || [];
  state.cache = null;
}

async function bkRestore(id, all) {
  const b = state.bk?.backups?.find((x) => x.backupId === id);
  const ok = all
    ? await confirmDialog(t().bkAllTitle, t().bkAllText, t().bkRestoreAll)
    : await confirmDialog(t().bkRestoreTitle, t().bkRestoreText(backupName(b)), t().bkRestore);
  if (!ok) return;
  state.bkBusy = all ? 'all' : id;
  render();
  const res = all ? await call('backup-restore-all') : await call('backup-restore', undefined, { backupId: id });
  // Restore all also puts back the shadow copy services a restore point repair switched to "Manual".
  if (all) {
    const rp = await call('restorepoint-repair-undo');
    if (!rp?.ok) toast(errorText(rp?.error, rp?.detail), 'error');
  }
  state.bkBusy = null;
  // Teilerfolg kommt als ok:false MIT Einzelergebnissen – die immer anzeigen, nie zu einer Meldung zusammenfassen.
  if (Array.isArray(res?.results)) {
    state.bkResult = res;
    toast(res.ok ? t().bkDone : t().bkPartial, res.ok ? 'info' : 'error');
  } else {
    toast(errorText(res?.error, res?.detail), 'error');
  }
  state.bkOpen = null;
  await refreshTweaks();
  await bkList();
}

async function bkExport(id) {
  let res;
  try { res = await bridge.exportJson('backup', id); } catch (err) { res = { ok: false, error: err.message }; }
  if (res?.ok && !res.canceled) toast(t().bkExported);
  else if (!res?.ok) toast(errorText(res?.error, res?.detail), 'error');
}

async function modsLoad() {
  if (state.modsBusy) return;
  state.modsBusy = 'list';
  render();
  const [list, res] = await Promise.all([call('mods-list'), call('res-get')]);
  state.modsBusy = null;
  if (list?.ok && Array.isArray(list.mods)) { state.mods = list; state.modsError = null; }
  else { state.modsError = list?.error || 'invalid_mod_state'; }
  setRes(res);
  if (state.route.page === 'mods') render();
}

function setRes(res) {
  if (res?.ok) {
    state.res = res; state.resError = null;
    state.resForm = { width: res.width, height: res.height, windowed: res.windowed };
  } else { state.res = null; state.resError = res?.error; }
}

async function modImport(kind) {
  const category = state.modsTab === 'all' ? await chooseCategory() : state.modsTab;
  if (!category) return;
  state.modsBusy = 'import';
  render();
  let res;
  try { res = await bridge.importMod(category, kind); } catch (err) { res = { ok: false, error: err.message }; }
  state.modsBusy = null;
  if (res?.ok && !res.canceled) toast(t().modsImported(res.mod.name, res.mod.fileCount));
  else if (!res?.ok) toast(errorText(res?.error, res?.detail), 'error');
  await modsLoad();
}

async function modToggle(id, enable) {
  const m = state.mods?.mods?.find(x => x.id === id);
  if (!m || state.modsBusy || m.enabled === enable) { render(); return; }
  state.modsBusy = id;
  render();
  const res = await call(enable ? 'mods-enable' : 'mods-disable', undefined, { modId: id });
  state.modsBusy = null;
  if (res?.ok) toast(enable ? t().modsEnabled(m.name) : t().modsDisabled(m.name));
  else toast(`${m.name}: ${errorText(res?.error, res?.detail)}`, 'error');
  await modsLoad();
}

async function modRemove(id) {
  const m = state.mods?.mods?.find(x => x.id === id);
  if (!m || state.modsBusy) return;
  state.modsBusy = id;
  render();
  const res = await call('mods-remove', undefined, { modId: id });
  state.modsBusy = null;
  if (res?.ok) { state.modsExpanded.delete(id); toast(t().modsRemoved(m.name)); }
  else toast(errorText(res?.error, res?.detail), 'error');
  await modsLoad();
}

async function resApply(reset) {
  state.resBusy = true;
  render();
  const f = state.resForm;
  const res = reset ? await call('res-reset') : await call('res-set', undefined, { width: f.width, height: f.height, windowed: f.windowed });
  state.resBusy = false;
  if (res?.ok) { setRes(res); toast(reset ? t().resResetDone : t().resApplied(res.width, res.height)); }
  else toast(errorText(res?.error, res?.detail), 'error');
  render();
}

async function revertCategory() {
  const list = tweaksIn(state.route.cat).filter((x) => x.applied);
  if (!(await confirmDialog(t().revertCatTitle, t().revertCatText(list.length, catName(state.route.cat)), t().revertCatN(list.length)))) return;
  let ok = 0;
  for (const x of list) if (await setTweak(x.id, false, { quiet: true })) ok++;
  toast(t().revertCatDone(ok, list.length), ok === list.length ? 'info' : 'error');
}

// Profil ausführen: nacheinander anwenden, Fortschritt zeigen; bei Rechte-/Wiederherstellungspunkt-Fehler abbrechen.
async function runProfile(tier) {
  // Systemprüfung zuerst: Tweaks, die für diesen PC riskant sind, bleiben weg (config-guard.js).
  const facts = await ensureFacts();
  // "Recommended": Auswahl aus der Systemprüfung (recommend.js), sonst nach Risikostufe
  const list = (tier === 'recommended' ? window.Recommend.candidates() : profileCandidates(tier)).filter((tw) => !tw.applied && !state.profileOff.has(tw.id));
  if (!list.length) return;
  const skippedN = tier === 'recommended' ? window.Recommend.guardedOut().length : profileSkipped(tier).length;
  const warn = (tier === 'hardcore' ? ' ' + t().tierHardWarn : '') + (!facts ? '\n\n' + guardText().checkFailed : skippedN ? '\n\n' + guardText().skippedNote(skippedN) : '');
  if (!(await confirmDialog(t().tierConfirmTitle(t().tiers[tier][0]), t().tierConfirmText(list.length) + warn, t().tierGo(list.length)))) return;
  state.profileResult = null;
  state.profileRun = { tier, i: 0, n: list.length, current: '' };
  const failed = [];
  let ok = 0;
  for (const tw of list) {
    state.profileRun.current = tw.name;
    render();
    if (await setTweak(tw.id, true, { quiet: true })) ok++;
    else {
      failed.push({ name: tw.name, error: state.lastError });
      if (['restore_point_not_created', 'admin_required', 'close_fivem_first'].includes(state.lastError)) break;
    }
    state.profileRun.i++;
  }
  state.profileRun = null;
  state.profileResult = { ok, n: list.length, failed };
  logActivity(failed.length ? 'fail' : 'on', `${t().tiers[tier][0]}: ${t().tierDone(ok, list.length, failed.length)}`);
  toast(t().tierDone(ok, list.length, failed.length), failed.length ? 'error' : 'info');
  render();
}

async function restartPc() {
  if (!(await confirmDialog(t().restartTitle, t().restartText, t().qaRestart))) return;
  const r = await bridge.restartPc();
  toast(r?.ok ? t().restartSoon : errorText(r?.error, r?.detail), r?.ok ? 'info' : 'error');
}

// Tweaks reset by Windows (app/renderer/drift.js): shown on the dashboard with "Apply again".
const DRIFT_TEXT = {
  de: { title: (n) => `Windows hat ${n} Tweak(s) zurückgesetzt, meist passiert das bei einem Windows-Update.`, again: 'Erneut anwenden', hide: 'Ausblenden',
    done: (ok, n) => `${ok} von ${n} Tweak(s) wieder angewendet.`, some: (n) => `${n} Tweak(s) ließen sich nicht automatisch anwenden. Unter Sicherungen prüfen.` },
  en: { title: (n) => `Windows reset ${n} tweak(s), usually during a Windows update.`, again: 'Apply again', hide: 'Hide',
    done: (ok, n) => `${ok} of ${n} tweak(s) applied again.`, some: (n) => `${n} tweak(s) could not be applied automatically. Check Backups.` },
  it: { title: (n) => `Windows ha ripristinato ${n} modifica/e, di solito durante un aggiornamento di Windows.`, again: 'Applica di nuovo', hide: 'Nascondi',
    done: (ok, n) => `${ok} di ${n} modifica/e applicate di nuovo.`, some: (n) => `${n} modifica/e non applicate automaticamente. Controlla Backup.` },
};
const driftText = () => DRIFT_TEXT[state.lang] || DRIFT_TEXT.de;

async function driftCheck() {
  const res = await call('backup-list');
  if (!res?.ok || !window.H1tDrift) return;
  const list = window.H1tDrift.find(res.backups, state.tweaks);
  state.drift = list.length && window.H1tDrift.key(list) !== store.get('driftHidden', '') ? list : [];
  if (state.drift.length && state.route.page === 'home') render();
}

function driftBanner() {
  if (!state.drift?.length) return '';
  const d = driftText(), names = state.drift.slice(0, 4).map((x) => x.name).join(', ') + (state.drift.length > 4 ? ' …' : '');
  return `<div class="restart drift" role="status"><span>${esc(d.title(state.drift.length))}<small>${esc(names)}</small></span>
    <button class="pill" id="drift-apply" ${state.driftBusy ? 'disabled' : ''}>${esc(d.again)}</button><button class="pill ghost" id="drift-hide" ${state.driftBusy ? 'disabled' : ''}>${esc(d.hide)}</button></div>`;
}

// An active backup blocks a plain "apply": restore it first (Windows already put the original back), then apply.
async function driftApply() {
  if (state.driftBusy || !state.drift?.length) return;
  state.driftBusy = true;
  render();
  const list = state.drift;
  let ok = 0;
  for (const tw of list) {
    const off = await call('revert', tw.id);
    const on = off?.ok ? await call('apply', tw.id) : off;
    if (on?.ok) { ok++; if (on.restartRequired) state.restartPending = true; logActivity('on', t().applied(tw.name)); }
    else logActivity('fail', `${tw.name}: ${errorText(on?.error, on?.detail)}`);
  }
  const fresh = await call('list');
  if (fresh?.ok) state.tweaks = fresh.tweaks || [];
  state.driftBusy = false;
  state.drift = [];
  toast(ok === list.length ? driftText().done(ok, list.length) : driftText().some(list.length - ok), ok === list.length ? 'info' : 'error');
  render();
}

async function load() {
  state.loading = true;
  render();
  const [info, list, mods] = await Promise.all([call('info'), call('list'), call('mods-list')]);
  state.loading = false;
  if (info?.ok) state.info = info;
  if (mods?.ok) state.mods = mods;
  if (list?.ok) state.tweaks = list.tweaks || [];
  else toast(`${t().loadFailed}: ${errorText(list?.error, list?.detail)}`, 'error');
  state.enter = true;
  render();
  hideSplash();
  if (list?.ok) setTimeout(() => driftCheck(), 4000);
  // System check in the background, so single switches can warn without waiting (read only, local).
  if (list?.ok) setTimeout(() => { if (!sysFacts()) window.Recommend?.check(); }, 9000);
  // Debloat-Inventar (Apps, Autostart) vorab im Hintergrund laden, damit der Tab sofort fertig ist
  setTimeout(() => debloatLoad(), 2500);
}

function go(route) {
  state.route = route;
  state.filter = 'all';
  state.enter = true;
  if (route.page !== 'search') state.search = '';
  // Vor dem Zeichnen starten: Seite erscheint einmal fertig (Daten aus dem Zwischenspeicher oder Ladezustand), statt doppelt aufgebaut zu werden
  if (route.cat === 'debloat') debloatLoad();
  if (route.cat === 'power') window.PowerPage.load();
  render();
  $('#content').scrollTop = 0;
  if (route.page === 'cleanup' && !state.cacheBusy) cacheInfo();
  if (route.page === 'safemode' && !state.safeBusy) safeAction('scan');
  if (route.page === 'settings') bridge.checkUpdate();
  if (route.page === 'h1tmods' && !window.H1tMods.state.mods) window.H1tMods.load();
  if (route.page === 'profiles' && !window.Recommend.state.facts && !window.Recommend.state.busy) window.Recommend.check();
  if (route.page === 'mods' && !state.modsBusy) modsLoad();
  if (route.page === 'backups' && !state.bkBusy) { state.bkResult = null; state.bkOpen = null; bkList(); }
}

// ---------- Events ----------

document.addEventListener('click', (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  if (el.hasAttribute('data-collapse')) {
    state.collapsed = !state.collapsed;
    store.set('collapsed', state.collapsed ? '1' : '0');
    renderNav();
  } else if (el.dataset.go) go({ page: el.dataset.go });
  else if (el.dataset.cat) go({ page: 'cat', cat: el.dataset.cat, parent: el.dataset.parent });
  else if (el.dataset.filter) { state.filter = el.dataset.filter; render(); }
  else if (el.dataset.metric) { state.metric = el.dataset.metric; render(); }
  else if (el.dataset.lang) {
    state.lang = el.dataset.lang;
    store.set('lang', state.lang);
    state.cache = null;
    state.bk = null;
    state.mods = null;
    load();
  } else if (el.id === 'apply-safe') applySafe();
  else if (el.id === 'revert-cat') revertCategory();
  else if (el.id === 'qa-safe') dashboardApplySafe();
  else if (el.id === 'qa-revert') dashboardRestoreAll();
  else if (el.id === 'qa-restart' || el.id === 'sb-restart') restartPc();
  else if (el.id === 'h1t-safe-toggle') safeAction(state.safe?.enabled?'disable':'enable');
  else if (el.dataset.tier) runProfile(el.dataset.tier);
  else if (el.dataset.pchip) { const id = el.dataset.pchip; if (state.profileOff.has(id)) state.profileOff.delete(id); else state.profileOff.add(id); render(); }
  else if (el.dataset.navgroup) {
    const g = el.dataset.navgroup;
    if (state.navClosed.has(g)) state.navClosed.delete(g); else state.navClosed.add(g);
    store.set('navClosed', [...state.navClosed].join(','));
    renderNav();
  }
  else if (el.id === 'cache-info') cacheInfo();
  else if (el.id === 'cache-clean') cacheClean();
  else if (el.dataset.restore) cacheRestore(el.dataset.restore);
  else if (el.dataset.purge) cachePurge(el.dataset.purge, el.dataset.date);
  else if (el.id === 'sm-export') safeExport();
  else if (el.id === 'bk-reload') bkList();
  else if (el.dataset.modTab) { state.modsTab = el.dataset.modTab; render(); }
  else if (el.dataset.modSort) { state.modsSort = el.dataset.modSort; render(); }
  else if (el.dataset.modDetails) { const id = el.dataset.modDetails; if (state.modsExpanded.has(id)) state.modsExpanded.delete(id); else state.modsExpanded.add(id); render(); }
  else if (el.hasAttribute('data-mod-reload')) modsLoad();
  else if (el.dataset.modImport) modImport(el.dataset.modImport);
  else if (el.dataset.modRemove) modRemove(el.dataset.modRemove);
  else if (el.id === 'mods-open') bridge.openModsFolder().then((r) => { if (!r?.ok) toast(errorText(r?.error, r?.detail), 'error'); });
  else if (el.id === 'mods-reload' || el.id === 'res-reload') modsLoad();
  else if (el.dataset.res) { const [w, h] = el.dataset.res.split('x').map(Number); Object.assign(state.resForm, { width: w, height: h }); render(); }
  else if (el.dataset.resMode) { state.resForm.windowed = Number(el.dataset.resMode); render(); }
  else if (el.id === 'res-apply') resApply(false);
  else if (el.id === 'res-reset') resApply(true);
  else if (el.id === 'up-check') bridge.checkUpdate();
  else if (el.id === 'up-install') bridge.installUpdate();
  else if (el.id === 'set-report') supportExport();
  else if (el.id === 'drift-apply') driftApply();
  else if (el.id === 'drift-hide') { store.set('driftHidden', window.H1tDrift.key(state.drift)); state.drift = []; render(); }
  else if (el.id === 'app-show') bridge.showExe().then((r) => { if (!r?.ok) toast(errorText(r?.error, r?.detail), 'error'); });
  else if (el.id === 'app-lnk-desktop' || el.id === 'app-lnk-start') {
    const where = el.id === 'app-lnk-start' ? 'startmenu' : 'desktop';
    bridge.createShortcut(where).then((r) => toast(r?.ok ? t().appLnkDone(where) : errorText(r?.error, r?.detail), r?.ok ? 'info' : 'error'));
  }
  else if (el.id === 'up-page') bridge.openReleasePage();
  else if (el.id === 'bk-all') bkRestore(null, true);
  else if (el.dataset.bkPreview) bkTogglePreview(el.dataset.bkPreview);
  else if (el.dataset.bkRestore) bkRestore(el.dataset.bkRestore, false);
  else if (el.dataset.bkExport) bkExport(el.dataset.bkExport);
  else if (el.id.startsWith('sm-')) safeAction(el.id.slice(3));
  else if (el.id === 'reload') load();
  else if (el.id === 'set-spotify-open') bridge.openSpotify?.();
  else if (el.id === 'side-help' || el.id === 'set-support') (bridge.h1tOpenAccountLink ? bridge.h1tOpenAccountLink('support') : Promise.resolve(bridge.openReleasePage?.()));
  else if (el.id === 'restart-later') { state.restartPending = false; render(); }
});

document.addEventListener('input', (e) => {
  if (e.target.id !== 'mods-search') return;
  const start = e.target.selectionStart, end = e.target.selectionEnd;
  state.modsQuery = e.target.value;
  render();
  const input = $('#mods-search');
  if (input) { input.focus(); if (start != null && end != null) input.setSelectionRange(start, end); }
});
// Suche in der Seitenleiste (Strg+F)
document.addEventListener('input', (e) => {
  if (e.target.id !== 'nav-search') return;
  const q = e.target.value.trim();
  const was = state.search;
  state.search = q;
  if (q && state.route.page !== 'search') { state.prevRoute = state.route; state.route = { page: 'search' }; state.enter = true; }
  if (!q && was && state.route.page === 'search') { state.route = state.prevRoute || { page: 'home' }; state.enter = true; }
  render();
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'nav-search' && e.key === 'Escape') { e.target.value = ''; e.target.dispatchEvent(new Event('input', { bubbles: true })); }
  if ((e.ctrlKey || e.metaKey) && ['f','k'].includes(e.key.toLowerCase())) { e.preventDefault(); $('#nav-search')?.focus(); }
});

// Eigene Auflösung: Eingaben ohne Neuzeichnen übernehmen, nur den Übernehmen-Knopf aktualisieren.
document.addEventListener('input', (e) => {
  if (!['res-w', 'res-h'].includes(e.target.id) || !state.resForm) return;
  const v = parseInt(e.target.value, 10);
  if (e.target.id === 'res-w') state.resForm.width = v; else state.resForm.height = v;
  const r = state.res; const f = state.resForm;
  const valid = f.width >= 640 && f.width <= 7680 && f.height >= 480 && f.height <= 4320;
  const changed = f.width !== r.width || f.height !== r.height || f.windowed !== r.windowed;
  $('#res-apply').disabled = !valid || !changed || state.resBusy;
  document.querySelectorAll('.res-preset').forEach((b) => b.classList.toggle('active', b.dataset.res === `${f.width}x${f.height}`));
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'set-spotify') { store.set('spotifyCard', e.target.checked ? '1' : '0'); render(); return; }
  if (e.target.id === 'set-bootsound') { store.set('h1tBootSound', e.target.checked ? '1' : '0'); render(); return; }
  if (e.target.dataset?.modToggle) { modToggle(e.target.dataset.modToggle, e.target.checked); return; }
  const id = e.target.dataset?.toggle;
  if (!id) return;
  const tw = state.tweaks.find((x) => x.id === id);
  const apply = e.target.checked;
  if (apply && !(await guardConfirm(tw))) { e.target.checked = false; return; }
  if (apply && tw.risk === 'high' && !(await confirmRisk(tw))) { e.target.checked = false; return; }
  setTweak(id, apply);
});

document.addEventListener('change',(e)=>{
  if(e.target.id!=='h1t-language')return;
  if(!['de','en','it'].includes(e.target.value))return;
  state.lang=e.target.value;store.set('lang',state.lang);state.cache=null;state.bk=null;state.mods=null;load();paintThemeButton();
});
// Design: dark (default), light (theme.css) or winter (winter.css / winter.js). The design button at the top steps
// through them in turn (dark → light → winter in its season → dark) and shows the current one (moon, sun, snowflake);
// Settings > Design offers them side by side. boot-head.js applies it before the
// first paint. The former ambient-effects switch is gone; its subtle glow stays on.
// Winter is offered only in its season (boot-head.js sets H1T_WINTER_SEASON, 1 Dec – 6 Jan); a choice made in the
// season holds until it ends, and a non-winter choice also becomes the normal design afterwards.
const winterSeason = () => (Number.isInteger(window.H1T_WINTER_SEASON) ? window.H1T_WINTER_SEASON : null);
const THEMES = ['dark', 'light', 'winter'];
const offeredThemes = () => (winterSeason() === null ? ['dark', 'light'] : THEMES);
const themeName = () => (document.documentElement.classList.contains('light') ? 'light' : document.documentElement.classList.contains('winter') ? 'winter' : 'dark');
const isLight = () => themeName() === 'light';
const nextTheme = () => { const list = offeredThemes(); return list[(list.indexOf(themeName()) + 1) % list.length]; };
const THEME_ICONS = {
  dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>',
  light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M5 19l1.5-1.5"/></svg>',
  winter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9.5 3.5 12 5.5l2.5-2M9.5 20.5l2.5-2 2.5 2M3.6 10.3l3.1-1.1-.6-3.1M17.9 5.9l-.6 3.1 3.1 1.1M3.6 13.7l3.1 1.1-.6 3.1M17.9 18.1l-.6-3.1 3.1-1.1"/></svg>',
};
function setTheme(name) {
  const t = offeredThemes().includes(name) ? name : 'dark';
  document.documentElement.classList.toggle('light', t === 'light');
  document.documentElement.classList.toggle('winter', t === 'winter');
  if (winterSeason() !== null) store.set('h1tWinterChoice', JSON.stringify({ season: winterSeason(), theme: t }));
  if (t !== 'winter') store.set('h1tTheme', t);
  paintThemeButton();
  if (state.route.page === 'settings') render();
}
function paintThemeButton() {
  const b = $('#h1t-theme'); if (!b) return;
  const s = SET_TEXT[state.lang] || SET_TEXT.en, now = themeName(), name = (k) => s[k === 'winter' ? 'winterTheme' : k];
  b.removeAttribute('aria-pressed');
  b.setAttribute('aria-label', `${s.design}: ${name(now)} – ${s.themeNext} ${name(nextTheme())}`); b.title = b.getAttribute('aria-label');
  b.dataset.design = now;
  b.innerHTML = THEME_ICONS[now];
}
document.addEventListener('click', (e) => {
  if (e.target.closest('#h1t-theme')) { setTheme(nextTheme()); return; }
  const opt = e.target.closest('[data-theme]');
  if (opt) setTheme(opt.dataset.theme);
});
document.body.classList.add('h1t-ambient-on');
paintThemeButton();

$('#win-min').addEventListener('click', () => bridge.minimize());
$('#win-max').addEventListener('click', () => bridge.maximize());
$('#win-close').addEventListener('click', () => bridge.close());

bridge.onUsage((u) => {
  state.usage = u;
  for (const k of ['cpu', 'gpu', 'ram']) {
    if (u[k] == null) continue;
    state.history[k].push(u[k]);
    if (state.history[k].length > 60) state.history[k].shift();
  }
  if (state.route.page === 'home' && !state.loading) paintUsage();
});

// Meldungen des SafeMode-Monitors (alle 30 s im Hauptprozess, solange die App offen ist).
function onSafeMode(msg) {
  if (!msg) return;
  if (msg.report) { state.safe = msg.report; state.safeMonitorError = null; }
  if (msg.error) { state.safeMonitorError = msg.error; state.safeMonitorDetail = msg.detail || ''; }
  if (state.route.page === 'safemode' && !state.safeBusy) render(); else renderStatus();
}
bridge.onSafeMode(onSafeMode);
bridge.lastSafeMode().then(onSafeMode);

function onUpdate(st) {
  if (!st) return;
  const was = state.update?.status;
  state.update = st;
  // Download progress: only text and bar change in place. A full render per percent replayed the card animations
  // up to 100 times per download, which made the settings page flicker.
  if (st.status === 'downloading' && was === 'downloading' && paintUpdateBar()) {
    $('#up-text').textContent = `${PRODUCT_VERSION} · ${updateText()}`;
    return;
  }
  // Nur neu zeichnen, wenn es sichtbar ist – sonst würde der Download-Fortschritt ständig die Seite neu bauen.
  if (st.status === 'ready' || st.status === 'error' || state.route.page === 'settings') render();
}
bridge.onUpdate(onUpdate);
bridge.updateState().then(onUpdate);
bridge.appLocation().then((l) => { state.exe = l?.exe || null; if (state.route.page === 'settings') render(); });
// Shown product version: V1 stays fixed while background updates bump the internal build (bridge.version()).
const PRODUCT_VERSION = 'V1';
bridge.version().then((v) => { state.version = v; });

// Start-Animation (boot.css): einmal ganz durchlaufen lassen; Klick überspringt; spätestens nach 7 s weg.
// boot-head.js selects the canvas boot animation (eye-boot.js, tree-boot.js in winter) and sets its length.
let SPLASH_MIN = window.H1T_BOOT_MS || (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 4300);
const splashStart = performance.now();
let splashDone = false;
function hideSplash() {
  if (splashDone) return;
  splashDone = true;
  // the canvas boots start after their warm-up frames: count from their real start so the end matches the animation
  const wait = Math.max(0, SPLASH_MIN - (performance.now() - (window.H1T_BOOT_START ?? splashStart)));
  setTimeout(() => {
    const el = $('#splash');
    el?.classList.add('out');
    document.body.classList.remove('booting');
    state.enter = true;
    render();
    // The UI is usable: tells the update health check this version starts fine (no rollback).
    try { bridge.uiReady?.(); } catch { /* browser preview */ }
    // the code eye (eye-boot.js) opens slowly onto the app through the splash, so it stays a little longer
    const cls = document.documentElement.classList;
    setTimeout(() => el?.remove(), cls.contains('eye-boot') ? 1900 : cls.contains('tree-boot') ? 1600 : 800);
  }, wait);
}
setTimeout(hideSplash, Math.max(7000, SPLASH_MIN + 1500));
$('#splash')?.addEventListener('pointerdown', () => { SPLASH_MIN = 0; splashDone = false; hideSplash(); });

bridge.mode().then((m) => { state.mode = m; if (state.route.page === 'settings') render(); });
window.DashboardMedia.bind(bridge);
window.ColorPage.bind(bridge);
window.H1tMods.bind(bridge);
hitreg.target = store.get('hitregTarget') || '';
hitregBind(bridge);
benchBind(bridge);
window.addEventListener('h1t:authorized', () => { void load(); });
load();
