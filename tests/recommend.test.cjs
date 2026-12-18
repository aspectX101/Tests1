'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {recommendTweaks, RULES, TEXT} = require('../app/renderer/recommend.js');
const catalog = require('../app/tweak-catalog.js').map((t) => ({...t, applied: false}));
const ids = (r) => r.picks.map((p) => p.id);
const desktop = {laptop:false, systemDisk:'SSD', wifi:true, ethernetUp:true, customDns:false, xboxApp:false, cpu:{name:'Intel Core i7-12700K'}};
test('every rule names a real catalog tweak and every reason is translated in all three languages', () => {
  for (const [id] of RULES) assert.ok(catalog.some((t) => t.id === id), id);
  const facts = [desktop, {laptop:true, systemDisk:'HDD', wifi:false, customDns:true, xboxApp:true, cpu:{name:'AMD Ryzen 7 7800X3D'}}, {}];
  for (const f of facts) { const r = recommendTweaks(f, catalog); for (const x of [...r.picks, ...r.skips]) for (const lang of ['de','en','it']) assert.ok(TEXT[lang].reasons[x.reason], `${lang}:${x.reason}`); }
});
test('desktop with SSD, Wi-Fi, normal DNS and no Xbox app gets the full desktop selection', () => {
  const r = ids(recommendTweaks(desktop, catalog));
  for (const id of ['windows.power.h1t','network.nic.powersave.off','network.wifisense.off','network.teredo.off','network.dns.fast','windows.hibernate.off','network.winsock.udp']) assert.ok(r.includes(id), id);
  assert.ok(!r.includes('windows.power.high'), 'the H1T plan replaces High performance');
  for (const id of ['windows.prefetch.off','windows.cpu.unpark','windows.gpu.tdr','network.nagle.off','keyboard.mouse.speed.native']) assert.ok(!r.includes(id), id);
});
test('laptop, Xbox app, custom DNS and HDD are respected', () => {
  const r = recommendTweaks({laptop:true, systemDisk:'HDD', wifi:true, customDns:true, xboxApp:true, cpu:{name:'AMD Ryzen 7 7800X3D'}}, catalog);
  const picks = ids(r);
  for (const id of ['windows.power.h1t','network.nic.powersave.off','windows.hibernate.off','network.teredo.off','network.dns.fast']) assert.ok(!picks.includes(id), id);
  const why = Object.fromEntries(r.skips.map((s) => [s.id, s.reason]));
  assert.equal(why['windows.power.h1t'], 'laptop_battery'); assert.equal(why['network.teredo.off'], 'xbox_app_needs_teredo');
  assert.equal(why['network.dns.fast'], 'custom_dns'); assert.equal(why['windows.prefetch.off'], 'hdd_keeps_prefetch'); assert.equal(why['windows.cpu.unpark'], 'x3d_cpu');
});
test('unknown facts never lead to a hardware-dependent pick; unavailable tweaks are never picked', () => {
  const picks = ids(recommendTweaks({}, catalog));
  for (const id of ['windows.power.h1t','network.nic.powersave.off','network.wifisense.off','network.teredo.off','network.dns.fast','windows.hibernate.off']) assert.ok(!picks.includes(id), id);
  const off = catalog.map((t) => t.id === 'network.throttle.off' ? {...t, available:false} : t);
  const r = recommendTweaks(desktop, off);
  assert.ok(!ids(r).includes('network.throttle.off')); assert.equal(r.skips.find((s) => s.id === 'network.throttle.off').reason, 'unavailable');
});
test('no recommendation is an accessibility, capture or debloat change', () => {
  const r = ids(recommendTweaks(desktop, catalog));
  assert.ok(!r.some((id) => /filterkeys|stickykeys|togglekeys|mousekeys|capture|ducking|fivem\.priority|^debloat\./.test(id)));
});
test('Windows PowerShell: read-only system check returns facts', {skip:process.platform!=='win32',timeout:90000}, () => {
  const {execFileSync}=require('node:child_process');
  const out=execFileSync('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'..','tweaker.ps1'),'-Action','system-check'],{encoding:'utf8',timeout:85000,windowsHide:true});
  console.log(out);const r=JSON.parse(out);assert.equal(r.ok,true);assert.ok(r.facts&&'laptop' in r.facts&&'systemDisk' in r.facts&&'customDns' in r.facts);
  assert.ok(r.facts.cpu&&r.facts.cpu.name);
});
test('a normal PC gets a broad selection of safe tweaks, never high-risk ones', () => {
  const lap = {laptop:true, systemDisk:'SSD', wifi:true, customDns:false, xboxApp:true, cpu:{name:'Intel Core i7-12700H'}, gpu:['Intel UHD Graphics','NVIDIA GeForce RTX 3060 Laptop GPU']};
  const desk = {...desktop, gpu:['NVIDIA GeForce RTX 3070']};
  assert.ok(ids(recommendTweaks(desk, catalog)).length >= 35);
  assert.ok(ids(recommendTweaks(lap, catalog)).length >= 25);
  assert.ok(ids(recommendTweaks({}, catalog)).length >= 25);
  for (const f of [desk, lap, {}]) for (const p of recommendTweaks(f, catalog).picks) {
    assert.notEqual(p.tweak.risk, 'high', p.id);
    assert.ok(!/^windows\.service\.|prefetch|activity|hvci|^debloat\./.test(p.id), p.id);
  }
});
test('hardware GPU scheduling only for a known current graphics card', () => {
  const pick = (gpu) => ids(recommendTweaks({...desktop, gpu}, catalog)).includes('gaming.gpu.hags');
  assert.ok(pick(['NVIDIA GeForce RTX 4070'])); assert.ok(pick(['AMD Radeon RX 6700 XT'])); assert.ok(pick(['NVIDIA GeForce GTX 1660 SUPER']));
  assert.ok(!pick(['NVIDIA GeForce GTX 970'])); assert.ok(!pick(['Intel(R) UHD Graphics 630'])); assert.ok(!pick([]));
});
test('FiveM graphics preference only with a second real graphics chip', () => {
  const pick = (gpu) => ids(recommendTweaks({...desktop, gpu}, catalog)).includes('gaming.gpu.fivem');
  assert.ok(pick(['Intel(R) UHD Graphics 770', 'NVIDIA GeForce RTX 4060 Laptop GPU']));
  assert.ok(!pick(['NVIDIA GeForce RTX 4070'])); assert.ok(!pick(['NVIDIA GeForce RTX 4070', 'Parsec Virtual Display Adapter'])); assert.ok(!pick([]));
});
test('every catalog tweak outside the rules is a service, debloat, accessibility or anti-cheat item', () => {
  const covered = new Set(RULES.map(([id]) => id));
  const rest = catalog.filter((t) => !covered.has(t.id)).map((t) => t.id);
  assert.ok(rest.every((id) => /^windows\.service\.|^debloat\.|activity|ducking|filterkeys|stickykeys|togglekeys|mousekeys|hvci/.test(id)), rest.join(' '));
});
test('without FiveM installed the FiveM-only tweaks are left out with their reason; general tweaks stay', () => {
  const gaming = {...desktop, gpu: ['AMD Radeon 780M Graphics', 'NVIDIA GeForce RTX 4060 Laptop GPU']};
  const withFiveM = recommendTweaks({...gaming, fivem: true}, catalog);
  const without = recommendTweaks({...gaming, fivem: false}, catalog);
  for (const id of ['hitreg.qos.fivem', 'gaming.gpu.fivem']) {
    assert.ok(ids(withFiveM).includes(id), `with FiveM: ${id}`);
    assert.ok(!ids(without).includes(id), `without FiveM: ${id}`);
    assert.equal(without.skips.find((s) => s.id === id).reason, 'no_fivem');
  }
  // Unknown (check failed): the normal rules apply.
  assert.ok(ids(recommendTweaks({...gaming, fivem: null}, catalog)).includes('hitreg.qos.fivem'));
  assert.deepEqual(ids(without), ids(withFiveM).filter((id) => !['hitreg.qos.fivem', 'gaming.gpu.fivem'].includes(id)));
  for (const lang of ['de', 'en', 'it']) assert.ok(TEXT[lang].reasons.no_fivem, lang);
});
