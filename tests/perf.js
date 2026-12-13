#!/usr/bin/env node
// Bingo Watch – frame-rate measurement, normal vs light mode, on a slowed-down CPU.
//   node tests/perf.js                 -> index.html, CPU 4x slower, 40 aircraft
//   CPU=6 PLANES=60 node tests/perf.js dist/bingo-watch.html
// Not part of npm test: the numbers depend on the machine. Uses the saved answers (no internet).
const { chromium } = require('playwright');
const path = require('path');
const net = require('./net');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const CPU = Number(process.env.CPU || 4), PLANES = Number(process.env.PLANES || 40), SECONDS = Number(process.env.SECONDS || 6);

async function measure(browser, lite) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await net.attach(ctx);
  const pg = await ctx.newPage();
  await pg.addInitScript(l => { try { if (!sessionStorage.getItem('perfInit')) { localStorage.clear(); sessionStorage.setItem('perfInit', '1'); } localStorage.setItem('bingoLite', l ? '1' : '0'); localStorage.setItem('bingoIntro', '0'); } catch (e) {} }, lite);
  await pg.goto(FILE);
  await pg.waitForFunction(() => typeof map !== 'undefined' && map && map.loaded && map.loaded(), null, { timeout: 30000 });
  await pg.click('.start-btn');
  await pg.evaluate(() => { if (typeof stopIntro === 'function') stopIntro(true); });
  await pg.waitForSelector('#gameSetup.open', { timeout: 5000 }).catch(() => {});
  await pg.evaluate(n => { if (typeof closeEvening === 'function') closeEvening();
    const nums = Array.from({ length: 90 }, (_, i) => i + 1).sort(() => Math.random() - 0.5).slice(0, n); nums.forEach(x => finalize(x)); }, PLANES);
  await pg.waitForTimeout(2500);                                  // let taxiing and the first frames settle
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  const r = await pg.evaluate(sec => new Promise(res => {
    const f = []; let last = 0; const t0 = performance.now();
    const step = now => { if (last) f.push(now - last); last = now; if (now - t0 < sec * 1000) requestAnimationFrame(step); else res(f); };
    requestAnimationFrame(step);
  }), SECONDS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const lit = await pg.evaluate(() => isLite());
  await ctx.close();
  const s = r.slice().sort((a, b) => a - b), med = s[Math.floor(s.length / 2)], p95 = s[Math.floor(s.length * 0.95)];
  return { mode: lite ? 'let' : 'normal', liteActive: lit, frames: r.length, fps: +(r.length / SECONDS).toFixed(1), medianMs: +med.toFixed(1), p95Ms: +p95.toFixed(1), over50ms: r.filter(x => x > 50).length };
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  console.log(`CPU ${CPU}x langsommere · ${PLANES} fly · ${SECONDS} s · 1440x900 @2x`);
  for (const lite of [false, true]) console.log(JSON.stringify(await measure(browser, lite)));
  await browser.close();
})().catch(e => { console.error('PERF CRASH', e); process.exit(1); });
