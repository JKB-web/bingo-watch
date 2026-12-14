#!/usr/bin/env node
// Takes the screenshots shown with the updates in "Nyt siden sidst" / the manual chapter "Nyheder".
//   node tools/news-shots.js            -> all pictures
//   node tools/news-shots.js 2026-11-23.2  -> only that update
// Pictures are written to img/news/<id>.webp. Data comes from the saved test answers (tests/fixtures);
// map tiles and the radar (also its list of frames) come from the internet, so the pictures look like the real site.
// To add a picture for a new update: add a scene below with the update's id, and `img` in js/changelog.js.
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const FILE = 'file://' + path.join(ROOT, 'index.html');
const OUT = path.join(ROOT, 'img', 'news');
const LOCAL_ML = path.join(ROOT, 'node_modules', 'maplibre-gl', 'dist');
const fixtures = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'network.json'), 'utf8')).entries; } catch (e) { return {}; } })();
const PROXY = [/^https:\/\/api\.allorigins\.win\/raw\?url=(.+)$/, /^https:\/\/corsproxy\.io\/\?(.+)$/, /^https:\/\/api\.codetabs\.com\/v1\/proxy\?quest=(.+)$/];
const keyOf = u => { for (const re of PROXY) { const m = u.match(re); if (m) return decodeURIComponent(m[1]); } return u; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

async function open(browser, opts, seen) {
  const ctx = await browser.newContext(opts);
  await ctx.route('**/*', route => {
    const u = route.request().url();
    if (u.includes('maplibre-gl.js')) return route.fulfill({ path: path.join(LOCAL_ML, 'maplibre-gl.js'), contentType: 'application/javascript' });
    if (u.includes('maplibre-gl.css')) return route.fulfill({ path: path.join(LOCAL_ML, 'maplibre-gl.css'), contentType: 'text/css' });
    const e = !u.includes('rainviewer') && fixtures[keyOf(u)];   // the radar is always live: saved radar frames expire
    if (e) return route.fulfill({ status: 200, contentType: e.contentType, body: e.text !== undefined ? e.text : Buffer.from(e.base64, 'base64'), headers: { 'access-control-allow-origin': '*' } });
    return route.continue();
  });
  await ctx.addInitScript(s => {
    let x = 7; Math.random = () => (x = (x * 16807) % 2147483647) / 2147483647;   // same flights every time
    try { localStorage.setItem('bingoGadss', 'off'); if (s) localStorage.setItem('bingoSeenChangelog', s); } catch (e) {}
  }, seen || null);
  const pg = await ctx.newPage(); pg.on('dialog', d => d.accept()); pg.on('pageerror', e => console.error('page error:', e.message));
  await pg.goto(FILE); await sleep(3500);
  await pg.evaluate(() => setLanguage('da')); await sleep(300);   // all pictures in Danish
  // the pictures themselves must not show up inside a picture
  await pg.addStyleTag({ content: '.news-thumb { display: none !important; } #toast { display: none !important; }' });
  return { ctx, pg };
}
const start = async pg => { await pg.click('.start-btn'); await pg.evaluate(() => typeof stopIntro === 'function' && stopIntro(true)); await sleep(700); await pg.evaluate(() => typeof closeEvening === 'function' && closeEvening()); };   // the evening's steps are not part of the pictures
const draw = (pg, n) => pg.evaluate(n => { for (let i = 0; i < n; i++) finalize(); }, n);

// one function per update id; each returns a PNG buffer
const SCENES = {
  '2026-12-13.2': async (b) => {
    // the radar intro half way round: today's precipitation, the rings and airports, and an evening's flights flying in
    const { ctx, pg } = await open(b, DESK);
    await start(pg);
    await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
      [41, 9, 75, 44, 35, 67, 12, 58, 23, 81, 5, 17].forEach(n => finalize(n)); await w(800);
      const o = map.getContainer().getBoundingClientRect();   // put each flight where its own route crosses the view
      Object.values(activePlaneMarkers).forEach((p, i) => { if (!p.route) return; if (p.taxiOut) p.taxiOut.state = 'done';
        const ok = []; for (let n = 30; n < p.route.total - 30; n += 15) { const q = map.project(planeRoutePos(p, n)), x = q.x + o.left, y = q.y + o.top; if (x > 160 && x < innerWidth - 160 && y > 110 && y < innerHeight - 90) ok.push(n); }
        if (ok.length) p.flownDistNm = ok[Math.floor(ok.length * (0.25 + 0.5 * ((i * 0.618) % 1)))]; });
      await w(2000); });
    await pg.waitForFunction(() => !liveWeatherState.radar || (map.getLayer('layer-rainviewer-radar') && map.areTilesLoaded()), null, { timeout: 30000 }).catch(() => {});
    await sleep(1500);
    await pg.evaluate(() => playIntro()); await sleep(2300);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-13.1': async (b) => {
    // the flight panel with the flight's events: a whole GADSS episode with the last known position, and assistance
    const { ctx, pg } = await open(b, DESK);
    await start(pg);
    await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
      [5, 17, 33, 48, 62, 71].forEach(n => finalize(n)); await w(800);
      const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route).sort((a, b) => b.route.total - a.route.total)[0];
      p.flownDistNm = p.route.total * 0.35; await w(300);
      gadss.enabled = true; startGadss(p); p.flownDistNm += 40; escalateGadss(p); p.flownDistNm += 25; ackGadss(p.num); p.flownDistNm += 30; endGadss(p); gadss.enabled = false;
      p.flownDistNm += 20; requestAssistance(p.num, ASSIST_TYPES[0].k);
      selectFlightFromLog(p.num); await w(1500); revealFlightEvents(); });
    await sleep(1500);
    const png = await pg.screenshot({ clip: { x: 840, y: 150, width: 600, height: 520 } }); await ctx.close(); return png;
  },
  '2026-12-11.1': async (b) => {
    // the celebration just after a win is approved: the word, what was won and the confetti
    const { ctx, pg } = await open(b, DESK);
    await start(pg);
    await pg.evaluate(() => { const wo = window.open; window.open = () => null;
      generateAndPrintCards(12, 3, 1); window.open = wo; evening = { ...evening, done: true, mode: 'print', per: 1 }; applyPlayMode(); bankoRefresh(false);
      generatedCards['4-1-1'].map(c => c[0]).filter(Boolean).forEach(n => finalize(n)); });
    await sleep(1500);
    await pg.evaluate(() => approveWin('4-1-1'));
    await sleep(700);
    const png = await pg.screenshot({ clip: { x: 220, y: 150, width: 1000, height: 600 } }); await ctx.close(); return png;
  },
  '2026-12-08.2': async (b) => {
    // someone shouted bingo: Banko opened Tjek plade next to the Flight Deck, the win is approved and "On to 2 rows" is ready
    const { ctx, pg } = await open(b, DESK);
    await start(pg);
    await pg.evaluate(async () => { const wo = window.open; window.open = () => null;
      generateAndPrintCards(12, 3, 1); window.open = wo; evening = { ...evening, done: true, mode: 'print', per: 1 }; applyPlayMode(); bankoRefresh(false);
      const g = generatedCards['5-1-1'], rest = [];
      for (let n = 1; n <= 90 && rest.length < 6; n++) if (!g.some(c => c.includes(n))) rest.push(n);
      rest.forEach(n => finalize(n)); g.map(c => c[0]).filter(Boolean).forEach(n => finalize(n));
      bankoCalled(); document.getElementById('verify-id').value = '5-1-1'; verifyWin();
      for (let i = 0; i < 100 && !document.querySelector('#verify-actions .va-ok'); i++) await new Promise(r => setTimeout(r, 50));
      document.querySelector('#verify-actions .va-ok').click(); document.getElementById('banko-overlay').click(); });
    await sleep(5500);   // let the confetti fall
    const png = await pg.screenshot({ clip: { x: 360, y: 50, width: 680, height: 520 } }); await ctx.close(); return png;
  },
  '2026-12-08.1': async (b) => {
    // the evening's steps: the plates step, with the plates of earlier evenings that can be used again by their code
    const { ctx, pg } = await open(b, DESK);
    await start(pg);
    await pg.evaluate(() => { [[24, 3, 1, 'K7MX', 14], [30, 3, 1, 'R4TP', 7]].forEach(([p, g, k, code, days]) => { const m = makeCards(p, g, k); m.meta.code = code; m.meta.t = Date.now() - days * 864e5; archiveCards(m.cards, m.meta); });
      startEvening(true); evSet('mode', 'mix'); evGo(1); evw.players = 30; evw.games = 3; renderEvening(); });
    await sleep(800);
    const r = await pg.evaluate(() => { const c = document.querySelector('#gameSetup .gs-card').getBoundingClientRect(); return { x: c.x, y: c.y, w: c.width, h: c.height }; });
    const png = await pg.screenshot({ clip: { x: Math.round(r.x - 60), y: Math.round(r.y - 40), width: Math.round(r.w + 120), height: Math.round(r.h + 80) } }); await ctx.close(); return png;
  },
  '2026-12-07.3': async (b) => {
    // game 1 of an evening: the app has found a winning card, the number grid in card columns and the winners list
    const { ctx, pg } = await open(b, DESK);
    await start(pg);
    await pg.evaluate(() => { const wo = window.open; window.open = () => null;
      generateAndPrintCards(12, 3, 1); window.open = wo; evening = { ...evening, done: true, mode: 'mix', per: 1 }; applyPlayMode(); bankoRefresh(false);
      const g = generatedCards['5-1-1'], row = r => g.map(c => c[r]).filter(Boolean), rest = [];
      for (let n = 1; n <= 90 && rest.length < 8; n++) if (!g.some(c => c.includes(n))) rest.push(n);
      rest.forEach(n => finalize(n)); row(0).forEach(n => finalize(n)); approveWin('5-1-1'); nextStep();
      approveWin('', 'Hanne'); nextStep(); row(1).forEach(n => finalize(n)); });
    await sleep(2500);
    await pg.evaluate(() => { if (document.getElementById('panel-winners').style.display === 'none') toggleWindow('panel-winners');
      const w = document.getElementById('panel-winners'); w.style.left = '930px'; w.style.top = '510px'; w.style.width = '420px'; w.style.height = '300px'; });
    await sleep(1200);
    const png = await pg.screenshot({ clip: { x: 360, y: 50, width: 1020, height: 790 } }); await ctx.close(); return png;
  },
  '2026-12-07.2': async (b) => {
    // the new nose and cockpit windows in Fly along: an A320neo on the approach, free camera in front of the nose
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 60); await sleep(1500);
    await pg.evaluate(() => { const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 300 && q.ac.cat === 'narrow')[0] || Object.values(activePlaneMarkers).find(q => !q.landed);
      const ty = AC_CATS.narrow.types.find(t => t[0] === 'A20N'); p.ac = { ...p.ac, cat: 'narrow', code: 'A20N', name: ty[1], type: ty[1], cargo: false };
      p.flownDistNm = p.route.total * 0.5; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(6000);
    await pg.evaluate(() => { const P = flyAlong.path; faJumpTo(P.sTouch - 6); let best = -90;      // on the approach, the sun about 40° up
      for (let m = 0; m < 1440; m += 10) { const t = Date.now() + m * 60000, st = faState(flyAlong.s), el = sunAltitude(st.lat, st.lon, sunPosition(new Date(t))); if (el <= 40 && el > best) { best = el; flyAlong.timeOverride = t; } } });
    await pg.keyboard.press('5'); await sleep(500);
    await pg.evaluate(() => { flyAlong.orbit = { yaw: 150, el: 8, dist: 0.7 }; });   // free camera, front three-quarter, close
    await sleep(16000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-05.2': async (b) => {
    // taxi out of Copenhagen on real taxiways (Overpass, fetched live): the map and Fly along, on a phone
    const { ctx, pg } = await open(b, { ...devices['Pixel 7'] });
    await start(pg);
    await pg.evaluate(async () => { const ap = AIRPORT_DB.find(x => x.code === 'EKCH'); for (let i = 0; i < 4 && !(await faFetchTaxi(ap)); i++); });
    await pg.evaluate(() => { const orig = pickRandomRoutePair; pickRandomRoutePair = () => ({ depAirport: AIRPORT_DB.find(x => x.code === 'EKCH'), destAirport: AIRPORT_DB.find(x => x.code === 'LFPG') });
      try { finalize(); } finally { pickRandomRoutePair = orig; } window.__n = drawnNumbers[drawnNumbers.length - 1]; });
    await sleep(1500);
    await pg.evaluate(() => { const p = activePlaneMarkers[window.__n], f = taxiOutFrame;
      taxiOutFrame = (q, dt, ts) => f(q, q.num === window.__n ? 0 : dt, ts);     // hold it on the taxiway for the picture
      p.taxiOut.done = p.taxiOut.len * 0.45; focusFlightInLog(p.num); });
    await sleep(2500);
    await pg.evaluate(() => { const p = activePlaneMarkers[window.__n]; map.jumpTo({ center: [p.lon, p.lat], zoom: 14.6 }); });
    await sleep(8000);
    const mapPng = await pg.screenshot();
    await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(4000);
    await pg.evaluate(() => { let best = -90; const st = faState(flyAlong.s);
      for (let m = 0; m < 1440; m += 10) { const t = Date.now() + m * 60000, el = sunAltitude(st.lat, st.lon, sunPosition(new Date(t))); if (el <= 35 && el > best) { best = el; flyAlong.timeOverride = t; } } });
    await sleep(14000);
    const faPng = await pg.screenshot(); await ctx.close(); return [mapPng, faPng];
  },
  '2026-12-05.1': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 60); await sleep(1500);
    await pg.evaluate(() => { const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 300 && q.ac.cat === 'narrow')[0] || Object.values(activePlaneMarkers).find(q => !q.landed);
      p.flownDistNm = p.route.total * 0.5; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(6000);
    await pg.evaluate(() => { const P = flyAlong.path; faJumpTo(P.sTouch - 8); let best = -90;      // on the approach, the sun about 40° up
      for (let m = 0; m < 1440; m += 10) { const t = Date.now() + m * 60000, st = faState(flyAlong.s), el = sunAltitude(st.lat, st.lon, sunPosition(new Date(t))); if (el <= 40 && el > best) { best = el; flyAlong.timeOverride = t; } } });
    await sleep(16000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-04.6': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 60); await sleep(1500);
    await pg.evaluate(() => { const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 300 && q.ac.cat === 'narrow')[0] || Object.values(activePlaneMarkers).find(q => !q.landed);
      p.flownDistNm = p.route.total * 0.5; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(6000);
    await pg.evaluate(() => { const P = flyAlong.path; faJumpTo(P.sTouch - 5); let best = -90;      // on the approach over the city, the sun high
      for (let m = 0; m < 1440; m += 10) { const t = Date.now() + m * 60000, st = faState(flyAlong.s), el = sunAltitude(st.lat, st.lon, sunPosition(new Date(t))); if (el > best) { best = el; flyAlong.timeOverride = t; } } });
    await sleep(16000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-04.5': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 60); await sleep(1500);
    await pg.evaluate(() => {      // a flight that is off its planned route right now (a shortcut or a detour round weather)
      let best = null;
      for (const q of Object.values(activePlaneMarkers).filter(x => !x.landed && x.route.total > 800))
        for (let f = 0.25; f < 0.8; f += 0.02) { const nm = q.route.total * f, pos = routePosAt(q.route, nm), x = Math.abs(faXtk(pos[1], pos[0], q.route.planned)); if (x > 6 && x < 30 && (!best || x > best.x)) best = { q, nm, x }; }
      const p = best ? best.q : Object.values(activePlaneMarkers).find(x => !x.landed);
      p.flownDistNm = best ? best.nm : p.route.total * 0.4; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(6000);
    await pg.evaluate(() => { let best = -90;      // daylight with the sun high
      for (let m = 0; m < 1440; m += 10) { const t = Date.now() + m * 60000, st = faState(flyAlong.s), el = sunAltitude(st.lat, st.lon, sunPosition(new Date(t))); if (el > best) { best = el; flyAlong.timeOverride = t; } }
      ACARS_DELAY = 400; toggleFlyAcars(true); acarsSend(flyAlong.num, 'pos'); });
    await sleep(1500); await pg.evaluate(() => acarsSend(flyAlong.num, 'text', 'Ring til OCC efter landing')); await sleep(1500);
    await pg.evaluate(() => acarsSend(flyAlong.num, 'wx')); await sleep(12000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-04.4': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 60); await sleep(1500);
    await pg.evaluate(() => { const score = q => (q.ac.code === 'B744' || q.ac.code === 'B748' ? 3 : q.ac.cat === 'quad' ? 2 : q.ac.cat === 'wide' ? 1 : 0) + (q.ac.cargo ? -1 : 0);
      const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 300).sort((a, b) => score(b) - score(a))[0];
      p.flownDistNm = p.route.total * 0.5; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(6000);
    await pg.evaluate(() => { const d = flyAlong.p.destAirport; let best = -90;      // daylight with the sun high
      for (let m = 0; m < 1440; m += 10) { const t = Date.now() + m * 60000, st = faState(flyAlong.s), el = sunAltitude(st.lat, st.lon, sunPosition(new Date(t))); if (el > best) { best = el; flyAlong.timeOverride = t; } }
      setFlyAlongView('side'); });
    await sleep(30000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-04.3': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 50); await sleep(1500);
    await pg.evaluate(() => { const eu = a => a.lon > -10 && a.lon < 25 && a.lat > 40 && a.lat < 60;
      const score = q => (eu(q.destAirport) ? 3 : 0) + (q.ac.cat === 'narrow' && !q.ac.cargo ? 1 : 0);
      const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 300).sort((a, b) => score(b) - score(a))[0];
      p.flownDistNm = p.route.total * 0.5; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n));
    // wait for the taxiways from OpenStreetMap, then go to the middle of the taxi in daylight
    await pg.waitForFunction(() => { const n = faTaxiNets[flyAlong.p.destAirport.code]; return n !== undefined && typeof n.then !== 'function'; }, null, { timeout: 400000, polling: 500 }).catch(() => {});
    await pg.evaluate(async () => { const ap = flyAlong.p.destAirport;              // the free Overpass servers are often busy: ask again
      for (let i = 0; i < 4 && !faTaxiNets[ap.code]; i++) { delete faTaxiNets[ap.code]; await faFetchTaxi(ap); }
      faTaxiAppend(flyAlong.path, flyAlong.p); });
    await pg.evaluate(() => { const P = flyAlong.path, d = flyAlong.p.destAirport;
      let best = -90; for (let m = 0; m < 1440; m += 10) { const t = Date.now() + m * 60000, el = sunAltitude(d.lat, d.lon, sunPosition(new Date(t))); if (el > best) { best = el; flyAlong.timeOverride = t; } }   // highest sun of the day
      faJumpTo(Math.max(flyAlong.path.sJ1, flyAlong.path.sTouch - 20)); setFlyAlongSpeed(1); });
    await sleep(8000);
    await pg.evaluate(() => { const P = flyAlong.path; faJumpTo(P.sRollEnd + (P.total - P.sRollEnd) * 0.55); });
    await sleep(40000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-04.2': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 50); await sleep(1500);
    await pg.evaluate(() => { const eu = a => a.lon > -10 && a.lon < 25 && a.lat > 40 && a.lat < 60;
      const score = q => (eu(q.destAirport) ? 2 : 0) + (eu(q.depAirport) ? 2 : 0) + (q.ac.cat === 'narrow' && !q.ac.cargo ? 1 : 0);
      const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 300).sort((a, b) => score(b) - score(a))[0];
      p.flownDistNm = p.route.total * 0.5; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(6000);
    await pg.evaluate(() => { const st = faState(flyAlong.s);              // a time when the sun sets over the aircraft
      for (let m = 0; m < 1440 * 30; m += 3) { const t = Date.now() + m * 60000, el = sunAltitude(st.lat, st.lon, sunPosition(new Date(t)));
        if (Math.abs(el - 4) < 1 && sunAltitude(st.lat, st.lon, sunPosition(new Date(t + 600000))) < el) { flyAlong.timeOverride = t; break; } }
      setFlyAlongView('side'); });
    await sleep(45000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-04.1': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 50); await sleep(1500);
    await pg.evaluate(() => { const eu = a => a.lon > -10 && a.lon < 25 && a.lat > 40 && a.lat < 60;
      const score = q => (eu(q.destAirport) ? 2 : 0) + (q.ac.cat === 'narrow' ? 1 : 0);
      const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 150).sort((a, b) => score(b) - score(a))[0];
      p.flownDistNm = p.route.total * 0.5; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(5000);
    await pg.evaluate(() => { faJumpTo(Math.max(flyAlong.path.sJ1, flyAlong.path.sTouch - 20)); setFlyAlongSpeed(16); });
    await pg.waitForFunction(() => faState(flyAlong.s).dT < 4.6, null, { timeout: 180000 });
    await pg.evaluate(() => setFlyAlongSpeed(1)); await sleep(26000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-12-03.1': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 40); await sleep(1500);
    await pg.evaluate(() => { const land = a => a.lon > -5 && a.lon < 25 && a.lat > 44 && a.lat < 58;
      const inland = q => { const [x, y] = routePosAt(q.route, q.route.total * 0.4); return x > 3 && x < 20 && y > 45 && y < 53.3; };
      const score = q => (inland(q) ? 4 : 0) + (land(q.depAirport) && land(q.destAirport) ? 2 : 0) + (q.ac.cat === 'narrow' ? 1 : 0);
      const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 300).sort((a, b) => score(b) - score(a))[0];
      p.flownDistNm = p.route.total * 0.4; selectFlightFromLog(p.num); window.__n = p.num; });
    await sleep(2000); await pg.evaluate(() => startFlyAlong(window.__n)); await sleep(20000);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-11-27.4': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 40); await sleep(1500);
    // two large views side by side: a passenger wide-body and a freighter
    const shots = [];
    for (const want of ['pax', 'cargo']) {
      await pg.evaluate(w => { closePayloadBig(); const ps = Object.values(activePlaneMarkers);
        const p = w === 'cargo' ? ps.find(q => q.ac.cargo) : ps.find(q => !q.ac.cargo && q.ac.cat === 'wide') || ps[0]; openPayloadBig(p.num); }, want);
      await sleep(600); shots.push(await pg.locator('#payload-big .pb-card').screenshot());
    }
    await ctx.close(); return shots;
  },
  '2026-11-27.3': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 10); await sleep(1500);
    await pg.evaluate(() => { ['panel-control', 'panel-grid'].forEach(id => { const w = document.getElementById(id); if (w) w.style.display = 'none'; });
      const p = Object.values(activePlaneMarkers).filter(q => q.route.total > 1200).sort((a, b) => b.route.total - a.route.total)[0];
      p.flownDistNm = p.route.total * 0.55; window.__p = p; selectFlightFromLog(p.num); });
    await sleep(2500);
    await pg.evaluate(() => { const p = window.__p, alts = nearestAlternates(p); applyDivert(p, alts[0], p.flownDistNm, 4242); openFlightFocus(p.num); renderProfileChart(p); updateFlightRoutesLayer(true);
      askDivert(p.num, nearestAlternates(p)[1]); });              // shows the ACARS question for the next alternate
    await sleep(2500);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-11-27.2': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 6); await sleep(1500);
    await pg.evaluate(() => { ['panel-control', 'panel-grid'].forEach(id => { const w = document.getElementById(id); if (w) w.style.display = 'none'; });
      const p = Object.values(activePlaneMarkers).filter(q => !q.landed).sort((a, b) => b.route.total - a.route.total)[0]; window.__p = p; p.nmps *= 40; selectFlightFromLog(p.num); });
    await sleep(2500);
    const ep = async (warn, end) => { await pg.evaluate(() => { const p = window.__p; startGadss(p); p.gadss.resolveAt = p.gadss.escalateAt = Infinity; }); await sleep(1300);
      if (warn) { await pg.evaluate(() => { const p = window.__p; escalateGadss(p); p.gadss.resolveAt = Infinity; }); await sleep(1500); }
      if (end) { await pg.evaluate(() => endGadss(window.__p)); await sleep(1200); } };
    await ep(false, true); await ep(true, true); await ep(true, false);       // two episodes over, one red warning now
    await pg.evaluate(() => { window.__p.nmps /= 40; });
    await sleep(500);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-11-27.1': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg);
    await pg.evaluate(async () => {
      document.querySelectorAll('.content-wrapper > .window').forEach(w => w.style.display = 'none');
      ['#hud-stats', '.coord-pill', '.fab-container', '.ops-right-toolbar'].forEach(s => document.querySelectorAll(s).forEach(e => e.style.visibility = 'hidden'));
      await toggleWxLayer('zones');
      const A = c => AIRPORT_DB.find(a => a.code === c);
      const pairs = [['EKCH', 'RJTT'], ['EGLL', 'VHHH'], ['EDDF', 'OMDB'], ['EFHK', 'ZBAA'], ['LFPG', 'VIDP'], ['EHAM', 'WSSS'], ['ESSA', 'VTBS']];
      const feats = pairs.map(([d, e], i) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: buildRealisticRoute(A(d), A(e), 100 + i).track } }));
      map.addSource('news-routes', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
      map.addLayer({ id: 'news-routes', type: 'line', source: 'news-routes', paint: { 'line-color': '#2f8a4c', 'line-width': 2.2 } });
      map.jumpTo({ center: [72, 40], zoom: 2.35 }); });
    await sleep(4000);
    const png = await pg.screenshot({ clip: { x: 60, y: 50, width: 1320, height: 800 } }); await ctx.close(); return png;
  },
  '2026-11-26.2': async (b) => {
    const { ctx, pg } = await open(b, DESK, '2026-11-23.1');
    const png = await pg.locator('#start-overlay .briefing-card').screenshot(); await ctx.close(); return png;
  },
  '2026-11-26.1': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 9); await sleep(2500);
    const png = await pg.locator('#panel-control').screenshot(); await ctx.close(); return png;
  },
  '2026-11-23.2': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 30); await sleep(1500);
    await pg.evaluate(() => { ['panel-log', 'panel-control', 'panel-grid'].forEach(id => { const w = document.getElementById(id); if (w) w.style.display = 'none'; });
      // the airport with the most traffic, so the card has something to show
      const n = {}; Object.values(activePlaneMarkers).forEach(p => [p.depAirport, p.destAirport].forEach(a => { if (a) n[a.code] = (n[a.code] || 0) + 1; }));
      const code = Object.keys(n).filter(c => AIRPORT_DB.some(a => a.code === c)).sort((a, b) => n[b] - n[a])[0] || currentICAO;
      const ap = AIRPORT_DB.find(a => a.code === code); window.__ap = code; map.jumpTo({ center: [ap.lon + 6, ap.lat - 2], zoom: 4.6 }); });
    await sleep(2500); await pg.evaluate(() => openAirportCard(window.__ap)); await sleep(1500);
    const r = await pg.evaluate(() => { const c = document.getElementById('ap-card').getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height }; });
    const pad = 40, x = Math.max(0, r.x - 260), y = Math.max(0, r.y - pad);
    const png = await pg.screenshot({ clip: { x, y, width: Math.min(1440 - x, r.x + r.w + pad - x), height: Math.min(900 - y, r.h + 2 * pad) } }); await ctx.close(); return png;
  },
  '2026-11-23.1': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg);
    await pg.evaluate(async () => { document.querySelectorAll('.content-wrapper > .window').forEach(w => w.style.display = 'none');
      for (let i = 0; i < 60 && ATMO.fetching; i++) await new Promise(r => setTimeout(r, 500));
      ['#hud-stats', '.coord-pill', '#wxLegend', '.wx-legend', '.carto-osm-badge', '.fab-container', '.ops-right-toolbar', '.maplibregl-ctrl-bottom-right', '.maplibregl-ctrl-bottom-left'].forEach(s => document.querySelectorAll(s).forEach(e => e.style.visibility = 'hidden'));
      toggleGlobeProjection(); await toggleWxLayer('jet'); await toggleWxLayer('flow'); map.jumpTo({ center: [-8, 44], zoom: 1.85 }); });
    await pg.addStyleTag({ content: '*:has(> .lg-row) { visibility: hidden !important; }' });   // the colour legend
    await sleep(6000);
    const c = await pg.evaluate(() => { const r = map.getContainer().getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const png = await pg.screenshot({ clip: { x: Math.round(c.x - 560), y: 50, width: 1120, height: 830 } }); await ctx.close(); return png;
  },
  '2026-11-22.1': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 14); await sleep(2000);
    await pg.evaluate(() => { ['panel-control', 'panel-grid'].forEach(id => { const w = document.getElementById(id); if (w) w.style.display = 'none'; });
      const p = Object.values(activePlaneMarkers).filter(p => !p.landed).sort((a, b) => (b.flightDurationMin || b.duration || 0) - (a.flightDurationMin || a.duration || 0))[0] || Object.values(activePlaneMarkers)[0];
      selectFlightFromLog(p.num); window.__p = p; });
    await sleep(2500);
    await pg.evaluate(() => { const p = window.__p; setGadssEnabled(true); startGadss(p); escalateGadss(p); p.gadss.resolveAt = Infinity; });
    await sleep(2500);
    const png = await pg.screenshot(); await ctx.close(); return png;
  },
  '2026-11-21.1': async (b) => {
    const shots = [];
    for (const step of ['map', 'flight']) {
      const { ctx, pg } = await open(b, { ...devices['Pixel 7'] });
      await start(pg); await draw(pg, 8); await sleep(2000);
      if (step === 'flight') { await pg.evaluate(() => { const p = Object.values(activePlaneMarkers).find(p => !p.landed) || Object.values(activePlaneMarkers)[0]; selectFlightFromLog(p.num); }); await sleep(3500); }
      else { await pg.evaluate(() => mobileSetTab('draw')); await sleep(1200); }
      shots.push(await pg.screenshot()); await ctx.close();
    }
    return shots;   // combined side by side below
  },
  '2026-11-20.1': async (b) => {
    const { ctx, pg } = await open(b, DESK);
    await start(pg); await draw(pg, 6); await sleep(1500);
    await pg.evaluate(() => openManual('map')); await sleep(1200);
    const png = await pg.screenshot(); await ctx.close(); return png;
  }
};

// PNG(s) -> one WebP, at most 1200 px wide (two phone shots are placed side by side on a light background)
function toWebp(id, shot) {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = path.join(OUT, '.tmp-' + id.replace('.', '-'));
  const ins = (Array.isArray(shot) ? shot : [shot]).map((buf, i) => { const f = tmp + '-' + i + '.png'; fs.writeFileSync(f, buf); return f; });
  const out = path.join(OUT, id.replace('.', '-') + '.webp');
  const py = `
import sys
from PIL import Image
ins, out = sys.argv[1:-1], sys.argv[-1]
ims = [Image.open(f).convert('RGB') for f in ins]
if len(ims) > 1:
    h = max(i.height for i in ims); gap = 60
    W = sum(i.width for i in ims) + gap * (len(ims) + 1); bg = Image.new('RGB', (W, h + 2 * gap), (232, 236, 242)); x = gap
    for i in ims: bg.paste(i, (x, gap)); x += i.width + gap
    im = bg
else: im = ims[0]
if im.width > 1200: im = im.resize((1200, round(im.height * 1200 / im.width)), Image.LANCZOS)
im.save(out, 'WEBP', quality=80, method=6)
print(out, im.size)`;
  const res = execFileSync('python3', ['-I', '-c', py, ...ins, out]).toString().trim();
  ins.forEach(f => fs.unlinkSync(f));
  return res;
}

(async () => {
  const only = process.argv[2];
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [id, scene] of Object.entries(SCENES)) {
    if (only && id !== only) continue;
    try { console.log(id, '->', toWebp(id, await scene(browser))); }
    catch (e) { console.log(id, 'FAILED', e.message.split('\n')[0]); }
  }
  await browser.close();
})();
