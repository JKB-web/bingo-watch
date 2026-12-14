#!/usr/bin/env node
// Bingo Watch end-to-end checks (drawing, undo, manual mode, save/restore, cards, verify, prizes,
// flights, map, weather layers with real recorded data, themes, big screen, seasons, layout, mobile).
//   npm test                         -> tests index.html with the saved answers in tests/fixtures (no internet)
//   node tests/run.js dist/bingo-watch.html
//   NET=live npm test                -> use the real internet instead (counts against the free services' limits)
// Needs: npm install (installs Playwright + MapLibre), then `npx playwright install chromium` once.
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const net = require('./net');   // replay saved answers (default), or NET=live / NET=offline
const results = []; const errs = [];
const check = (area, name, ok, info='') => results.push({ area, name, ok: !!ok, info: String(info).slice(0, 140) });
const sleep = ms => new Promise(r => setTimeout(r, ms));
// A draw rolls for up to ~2 s and ignores new presses meanwhile (on purpose). Wait until it has really
// finished instead of a fixed time – a busy test machine made the fixed waits flaky.
const drawSettled = (pg, n) => pg.waitForFunction(n => !isSpinning && (n === undefined || drawnNumbers.length === n), n, { timeout: 15000 }).catch(() => {});
let keepPopups = false;
// a fresh browser opens the evening's steps after START; tests that are not about them close them
const skipIntro = pg => pg.evaluate(() => typeof stopIntro === 'function' && stopIntro());   // the intro after Start: skip it like a click would
const skipEvening = async pg => { await skipIntro(pg); await pg.waitForSelector('#gameSetup.open', { timeout: 3000 }).catch(() => {}); await pg.evaluate(() => typeof closeEvening === 'function' && closeEvening()); };   // the caller-screen test needs its popup window
async function setup(ctxOpts = { viewport: { width: 1440, height: 900 } }, label='desktop') {
  const ctx = await browser.newContext(ctxOpts);
  await net.attach(ctx);
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(`[${label}] PAGEERR ${e.message} ${((e.stack || '').split('\n')[1] || '').trim()}`));
  pg.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|ERR_INTERNET|Failed to load resource|net::|smartWeatherSearch|Style is not done loading|Live atmosphere|CORS|fetch/i.test(m.text())) errs.push(`[${label}] CONSOLE ${m.text().slice(0, 200)}`); });
  pg.on('popup', async p => { if (!keepPopups) await p.close().catch(()=>{}); });
  return { ctx, pg };
}
let browser;
(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let { ctx, pg } = await setup();
  let dialogAnswer = true; pg.on('dialog', d => dialogAnswer ? d.accept() : d.dismiss());
  await pg.goto(FILE); await sleep(3500);
  await pg.evaluate(() => localStorage.clear()); await pg.reload(); await sleep(3500);

  // ---------- start / language ----------
  check('Start', 'Velkomstkort vises', await pg.isVisible('.briefing-card'));
  check('Intro', 'Ingen intro før man har set velkomstkortet', await pg.evaluate(() => !document.getElementById('intro')));
  check('Start', 'Velkomstkort viser "Sådan kører du en aften" i 4 trin', await pg.evaluate(() => { const h = document.querySelector('.briefing-howto'); return !!h && h.offsetParent !== null && h.querySelectorAll('li').length === 4; }));
  check('Start', 'Ingen scroll i velkomstkort (desktop)', await pg.evaluate(() => { const c = document.querySelector('.briefing-card'); return getComputedStyle(c).overflowY === 'hidden' || c.scrollHeight <= c.clientHeight + 1; }));
  await pg.click('.lang-btn[data-set-lang="da"]').catch(async () => pg.evaluate(() => setLanguage('da')));
  check('Sprog', 'Dansk valgt', await pg.evaluate(() => currentLang === 'da' && document.querySelector('[data-lang="drawBtn"]').innerText.toUpperCase().includes('TRÆK')));
  await pg.click('.start-btn');
  // a new evening: Start opens the evening's steps straight away – the intro waits for "Start game 1"
  const intro1 = await pg.waitForFunction(() => document.querySelector('#gameSetup.open'), null, { timeout: 3000 }).then(() => true, () => false);
  check('Intro', 'Ny aften: Start åbner aftenens trin med det samme, uden intro', intro1 && await pg.evaluate(() => !document.getElementById('intro')));
  check('Start', 'Velkomst lukker', !(await pg.isVisible('.briefing-card')));
  // ---------- the evening's steps (first start) ----------
  await pg.waitForSelector('#gameSetup.open', { timeout: 5000 }).catch(() => {});
  const ev1 = await pg.evaluate(() => ({ open: !!document.querySelector('#gameSetup.open'), modes: document.querySelectorAll('#gameSetup .gs-mode').length, steps: [...document.querySelectorAll('.ev-steps li')].map(l => l.innerText.replace(/^\d+\s*/, '')).join('|') }));
  await pg.keyboard.press(' '); await sleep(200);   // shortcuts are off while the steps are open
  check('Aften', 'Ny aften vises ved første start (spillemåde, plader, gaver, klar)', ev1.open && ev1.modes === 3 && /Spillemåde\|Plader\|Gaver\|Klar/.test(ev1.steps) && await pg.evaluate(() => drawnNumbers.length === 0), JSON.stringify(ev1));
  await pg.click('#gameSetup .gs-mode[data-mode="mix"]'); await pg.click('#ev-next');
  await pg.fill('#ev-players', '4'); await pg.fill('#ev-games', '2');
  const ev2 = await pg.evaluate(() => document.getElementById('ev-next').disabled);
  await pg.click('#ev-make'); await sleep(300); await pg.click('#ev-next');
  await pg.fill('#ev-small', '5'); await pg.click('#ev-next');
  const ev3 = await pg.evaluate(() => ({ sum: document.querySelector('.ev-list').innerText, cards: Object.keys(generatedCards).length }));
  await pg.click('#ev-next');
  // "Start game 1": now the radar intro plays (it takes no clicks, and there are no flights yet), and it goes by itself
  const intro2 = await pg.evaluate(() => { const el = document.getElementById('intro');
    return el && { pe: getComputedStyle(el).pointerEvents, radar: !!el.querySelector('canvas.intro-base') && !!el.querySelector('canvas.intro-beam'), planes: el.querySelectorAll('.intro-plane').length }; });
  const intro2Done = await pg.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 8000 }).then(() => true, () => false);
  check('Intro', 'Ny aften: radar-introen spilles ved "Start spil 1", tager ingen klik og går af sig selv', !!intro2 && intro2.pe === 'none' && intro2.radar && intro2Done, JSON.stringify(intro2));
  check('Intro', 'Ny aften: radaren viser ingen fly (der er ingen endnu)', !!intro2 && intro2.planes === 0, JSON.stringify(intro2));
  await sleep(300);
  const ev4 = await pg.evaluate(() => ({ done: evening.done, mode: evening.mode, n: Object.keys(generatedCards).length, small: prizePools.small.length, open: !!document.querySelector('#gameSetup.open'), game: gameNo, sets: setsInPlay().join() }));
  check('Aften', 'Plader skal laves, før man kan gå videre', ev2);
  check('Aften', 'Pladerne tages først i brug ved "Start spil 1"', ev3.cards === 0 && /8 plader/.test(ev3.sum), JSON.stringify(ev3));
  check('Aften', 'Aftenen er klar: begge dele, 8 plader, 5 små gaver, spil 1 på SPIL 1', ev4.done && ev4.mode === 'mix' && ev4.n === 8 && ev4.small === 5 && !ev4.open && ev4.game === 1 && ev4.sets === '1', JSON.stringify(ev4));
  check('Kort', 'MapLibre-kort oprettet', await pg.evaluate(() => !!map && map.loaded !== undefined));

  // ---------- drawing ----------
  await pg.click('.btn-draw'); await drawSettled(pg, 1);
  check('Træk', 'Træk-knap trækker 1 tal', await pg.evaluate(() => drawnNumbers.length === 1), await pg.evaluate(() => drawnNumbers));
  await pg.keyboard.press('Space'); await drawSettled(pg, 2);
  check('Træk', 'Mellemrum trækker', await pg.evaluate(() => drawnNumbers.length === 2));
  await pg.evaluate(() => { drawNumber(); drawNumber(); drawNumber(); }); await drawSettled(pg); await sleep(300);
  check('Træk', 'Dobbelttryk under animation giver kun ét tal', await pg.evaluate(() => drawnNumbers.length === 3));
  const ui = await pg.evaluate(() => ({ n: drawnNumbers.length, cells: document.querySelectorAll('.grid-cell.active').length, latest: document.querySelectorAll('.grid-cell.latest').length,
      drawn: document.getElementById('drawnCount').innerText, remain: document.getElementById('remainCount').innerText, rows: document.querySelectorAll('#flightLogTableBody tr.flight-row').length,
      planes: document.querySelectorAll('.radar-plane').length, cur: document.getElementById('currentNumber').innerText, last: drawnNumbers[drawnNumbers.length - 1],
      recent: document.querySelectorAll('#recentStrip .rc').length }));
  check('Træk', 'Gitter, tællere, log og fly stemmer', ui.cells === 3 && ui.latest === 1 && ui.drawn === '3' && ui.remain === '87' && ui.rows === 3 && ui.planes === 3 && +ui.cur === ui.last, JSON.stringify(ui));
  check('Træk', 'Seneste tal-strip', ui.recent === 2);
  await pg.evaluate(() => { for (let i = 0; i < 87; i++) finalize(); });
  const all = await pg.evaluate(() => ({ n: drawnNumbers.length, u: new Set(drawnNumbers).size, min: Math.min(...drawnNumbers), max: Math.max(...drawnNumbers) }));
  check('Træk', 'Alle 90 tal unikke 1–90', all.n === 90 && all.u === 90 && all.min === 1 && all.max === 90, JSON.stringify(all));
  await pg.evaluate(() => drawNumber()); await sleep(300);
  check('Træk', 'Træk nr. 91 afvises', await pg.evaluate(() => drawnNumbers.length === 90));
  await sleep(1500);
  check('Fly', '90 fly animeres uden fejl', await pg.evaluate(() => Object.keys(activePlaneMarkers).length === 90));

  // ---------- undo / reset ----------
  await pg.click('#fab-undo'); await sleep(200);
  check('Fortryd', 'Fortryd fjerner sidste tal + fly + logrække', await pg.evaluate(() => drawnNumbers.length === 89 && Object.keys(activePlaneMarkers).length === 89 && document.querySelectorAll('#flightLogTableBody tr.flight-row').length === 89));
  check('Næste spil', 'Knappen hedder "Næste spil"', await pg.evaluate(() => document.querySelector('.new-game-btn').innerText.includes('Næste spil')));
  await pg.click('.new-game-btn'); await sleep(400);
  check('Næste spil', 'Næste spil: spil 2 starter med en tom tavle', await pg.evaluate(() => drawnNumbers.length === 0 && !document.querySelector('.grid-cell.active') && !document.querySelector('.radar-plane') && document.getElementById('flightTime').innerText === '00:00'));
  check('Næste spil', 'Næste spil går videre til spil 2, spil 1 gemmes', await pg.evaluate(() => gameNo === 2 && document.getElementById('gameNoLabel').textContent === '2' && gameDraws[1] && gameDraws[1].drawn.length === 89));
  await pg.evaluate(() => setGameNo(1)); await sleep(600);
  check('Næste spil', 'Tilbage til spil 1: tallene og flyene kommer igen', await pg.evaluate(() => gameNo === 1 && drawnNumbers.length === 89 && Object.keys(activePlaneMarkers).length === 89 && document.querySelectorAll('.grid-cell.active').length === 89));
  await pg.evaluate(() => setGameNo(2)); await sleep(400);
  check('Næste spil', 'Spil 2 får ikke spil 1\'s tal', await pg.evaluate(() => gameNo === 2 && drawnNumbers.length === 0 && bankoState.candidates.length === 0));

  // ---------- manual mode ----------
  await pg.evaluate(() => toggleManualMode(true));
  await pg.click('#cell-7'); await pg.click('#cell-42'); await sleep(200);
  check('Manuel', 'Klik markerer tal', await pg.evaluate(() => drawnNumbers.join(',') === '7,42'));
  dialogAnswer = false; await pg.click('#cell-7'); await sleep(100);
  check('Manuel', 'Klik på trukket tal + annullér beholder det', await pg.evaluate(() => drawnNumbers.includes(7)));
  dialogAnswer = true; await pg.click('#cell-7'); await sleep(100);
  check('Manuel', 'Klik på trukket tal + bekræft fjerner det', await pg.evaluate(() => !drawnNumbers.includes(7) && drawnNumbers.length === 1));
  await pg.evaluate(() => { drawNumber(); document.getElementById('cell-11').click(); }); await drawSettled(pg);   // click while the number rolls
  check('Manuel', 'Klik under animation ignoreres', await pg.evaluate(() => !drawnNumbers.includes(11) || drawnNumbers.length === 2), await pg.evaluate(() => drawnNumbers));
  await pg.evaluate(() => toggleManualMode(false));

  // ---------- autopilot ----------
  await pg.evaluate(() => { document.getElementById('apSpeed').value = 1; });
  const before = await pg.evaluate(() => drawnNumbers.length);
  // wait until it has drawn 3 numbers (not a fixed time), stop it, and check that nothing more is drawn
  await pg.keyboard.press('a');
  await pg.waitForFunction(b => drawnNumbers.length >= b + 3, before, { timeout: 20000 }).catch(() => {});
  await pg.keyboard.press('a'); await drawSettled(pg);
  const after = await pg.evaluate(() => drawnNumbers.length); await sleep(2500);
  const later = await pg.evaluate(() => drawnNumbers.length);
  check('Autopilot', 'Trækker automatisk og stopper', after - before >= 3 && later === after && await pg.evaluate(() => autopilotInterval === null), `${before}->${after}->${later}`);

  // ---------- persistence ----------
  const snap = await pg.evaluate(() => ({ d: drawnNumbers.slice(), r: Object.values(activePlaneMarkers).map(p => p.depAirport.code + p.destAirport.code).sort().join() }));
  await pg.evaluate(() => setRound(2));
  await pg.reload(); await sleep(4000);
  const rest = await pg.evaluate(() => ({ d: drawnNumbers.slice(), r: Object.values(activePlaneMarkers).map(p => p.depAirport.code + p.destAirport.code).sort().join(), round: currentRound, lang: currentLang }));
  check('Gem', 'Tal gendannes efter genindlæsning', JSON.stringify(rest.d) === JSON.stringify(snap.d), `${snap.d.length} tal`);
  check('Gem', 'Samme ruter gendannes', rest.r === snap.r);
  check('Gem', 'Runde og sprog gendannes', rest.round === 2 && rest.lang === 'da');
  await pg.click('.start-btn').catch(() => {});
  check('Intro', 'Aften i gang: radar-introen spilles efter Start spillet (ingen aftentrin)', await pg.evaluate(() => !!document.getElementById('intro') && !document.querySelector('#gameSetup.open')));
  await skipIntro(pg); await sleep(300);

  // ---------- cards / verify (the plates come from the evening's steps above) ----------
  check('Plader', '8 plader gemt (4 spillere × 2 spil)', await pg.evaluate(() => Object.keys(generatedCards).length === 8 && !!localStorage.getItem('bingoGeneratedCards') && JSON.parse(localStorage.getItem('bingoCardsMeta')).perGame === 1));
  check('Plader', 'Plade-ID er spiller-spil-plade (4-2-1) og står på pladen', await pg.evaluate(() => Object.keys(generatedCards).sort().join() === '1-1-1,1-2-1,2-1-1,2-2-1,3-1-1,3-2-1,4-1-1,4-2-1' && plateSet('3-2-1') === 2 && plateSet('99-1-1') === 0));
  check('Plader', 'Plade-ID kan skrives med - . , eller mellemrum', await pg.evaluate(() => [cardId('22-1-2'), cardId('22.1.2'), cardId('22,1,2'), cardId('22 1 2'), cardId('#22-1-2')].every(x => x === '22-1-2') && cardId('Hanne') === null && cardId('4 17 23 58 81') === null));
  check('Plader', 'Gamle plade-ID (3-2) omdøbes og virker stadig', await pg.evaluate(() => { const keep = cardsMeta; cardsMeta = { ...keep, alias: { '3-2': '3-1-2' } }; const ok = cardId('3-2') === '3-1-2' && cardId('4-2') === '4-2-1'; cardsMeta = keep; return ok; }));
  check('Plader', 'Alle plader gyldige (5 pr. række, rigtige kolonner)', await pg.evaluate(() => Object.values(generatedCards).every(g => [0,1,2].every(r => g.filter(c => c[r]).length === 5) && g.every((col, c) => col.every(v => !v || (v >= (c ? c * 10 : 1) && v <= (c === 8 ? 90 : c * 10 + 9)))))));
  // build a deterministic situation: card 1-1 with exactly row 0 complete
  const vres = await pg.evaluate(async () => {
    switchGame(1); resetGame(true); const g = generatedCards['1-1-1']; const out = {};
    const row = r => g.map(c => c[r]).filter(Boolean);
    toggleManualMode(true); row(0).forEach(n => finalize(n)); toggleManualMode(false);
    const run = async (id) => { document.getElementById('verify-id').value = id; verifyWin(); await new Promise(r => setTimeout(r, 50));
      for (let i = 0; i < 300 && verifyBusy; i++) await new Promise(r => setTimeout(r, 50));   // wait for the scan to finish, not a fixed time
      return document.getElementById('verify-status-text').innerText; };
    if (document.getElementById('panel-verify').style.display === 'none') toggleWindow('panel-verify');
    setRound(1, true); out.r1 = await run('1-1-1');
    setRound(2, true); out.r2 = await run('1.1.1');
    row(1).concat(row(2)).forEach(n => finalize(n)); setRound(3, true); out.full = await run('1 1 1');
    out.bad = await run('99-9');
    out.wrong = await run('2-2-1');
    const notDrawn = [...Array(90).keys()].map(i => i + 1).find(n => !drawnNumbers.includes(n));
    out.own = await run(drawnNumbers.slice(0, 3).join(' ') + ' ' + notDrawn); out.notDrawn = notDrawn;
    out.ownBtn = !!document.querySelector('#verify-actions button');
    clearVerify(); generatedCards = {}; const keep = JSON.parse(localStorage.getItem('bingoGeneratedCards'));
    updateVerifyEmptyState(); out.empty = document.getElementById('panel-verify').innerText; generatedCards = keep; updateVerifyEmptyState();
    return out;
  });
  check('Tjek plade', '1 række godkendes i runde 1', /Gyldig/.test(vres.r1), vres.r1);
  check('Tjek plade', '1 række afvises i runde 2', /Ikke nok/.test(vres.r2), vres.r2);
  check('Tjek plade', 'Fuld plade godkendes', /fuld plade/i.test(vres.full), vres.full);
  check('Tjek plade', 'Ukendt plade-ID håndteres', /findes ikke/.test(vres.bad), vres.bad);
  check('Tjek plade', 'Plade fra et andet spil giver advarsel', /er fra SPIL 2/.test(vres.wrong), vres.wrong);
  check('Tjek plade', 'Egen plade: tal der ikke er trukket vises', vres.own.includes('Ikke trukket: ' + vres.notDrawn) && vres.ownBtn, vres.own);
  check('Tjek plade', 'Dansk tom-tekst nævner ikke "Card Generator"', !/Card Generator/.test(vres.empty) && /Pladegenerator/.test(vres.empty), vres.empty);

  // ---------- games, banko detection, winners ----------
  const bk = await pg.evaluate(async () => {
    switchGame(1); resetGame(true); winners = []; gameDraws = {}; setRound(1, true); const o = {};
    const g = generatedCards['2-1-1'], row0 = g.map(c => c[0]).filter(Boolean);
    autopilotInterval = setInterval(() => {}, 1e6); row0.forEach(n => finalize(n));   // a stand-in autopilot: must not be stopped
    // the app does not announce a winner by itself: no message, no sound, the autopilot keeps going
    o.silent = !document.querySelector('#bankoBar .bb-found') && !/Plade 2-1-1/.test(document.getElementById('toast').innerText) && !!autopilotInterval && !document.querySelector('#bankoBar .bb-next');
    clearInterval(autopilotInterval); autopilotInterval = null;
    if (document.getElementById('panel-verify').style.display === 'none') toggleWindow('panel-verify');
    document.getElementById('verify-id').value = '2-1-1'; verifyWin();
    for (let i = 0; i < 100 && !document.querySelector('#verify-actions .va-ok'); i++) await new Promise(r => setTimeout(r, 50));   // wait for the check to finish
    const ok = document.querySelector('#verify-actions .va-ok'); o.verifyBtn = !!ok;
    if (ok) { const b = ok.getBoundingClientRect(), st = document.getElementById('verify-status-text').getBoundingClientRect(), fr = document.getElementById('verify-frame').getBoundingClientRect();
      o.approveGap = Math.round(Math.min(b.top - st.bottom, b.top - fr.bottom)); o.approveCentred = Math.abs((b.left + b.right) / 2 - (fr.left + fr.right) / 2) < 4; ok.click(); }
    o.won = winners.length === 1 && winners[0].game === 1 && winners[0].round === 1 && winners[0].id === '2-1-1';
    o.nextTxt = (document.querySelector('#bankoBar .bb-next') || {}).innerText || '';
    nextStep(); o.round2 = currentRound === 2 && drawnNumbers.length === 5;
    approveWin('', 'Hanne'); o.own = winners.length === 2 && winners[1].id === '' && winners[1].label === 'Hanne' && winners[1].round === 2;
    o.list = document.getElementById('winnersList').innerText;
    toggleStageWinners(true); await new Promise(r => requestAnimationFrame(r));
    o.stage = getComputedStyle(document.body).display !== 'none' && getComputedStyle(document.getElementById('stageWinners')).display === 'flex' && getComputedStyle(document.getElementById('stage')).display === 'flex' && getComputedStyle(document.getElementById('stageGrid')).display === 'none' && document.getElementById('stageWinners').innerText.includes('Plade 2-1-1');
    toggleStageWinners(false); toggleStage(false);
    setRound(3, true); o.fullTxt = (document.querySelector('#bankoBar .bb-next') || {}).innerText || '';
    approveWin('3-1-1'); o.fullTxt = (document.querySelector('#bankoBar .bb-next') || {}).innerText || '';
    nextStep(); o.game2 = gameNo === 2 && drawnNumbers.length === 0 && currentRound === 1 && winners.length === 3 && bankoState.plates === 4 && setsInPlay().join() === '2';
    return o; });
  check('Spil', 'Appen siger ikke selv til ved banko (ingen besked, autopilot kører videre)', bk.silent, JSON.stringify(bk));
  check('Spil', 'Tjek plade → Godkend gevinst sætter pladen på vinderlisten', bk.verifyBtn && bk.won && /Plade 2-1-1/.test(bk.list), bk.list);
  check('Tjek plade', 'Godkend gevinst står under pladen og dommen, centreret og med luft', bk.approveGap >= 8 && bk.approveCentred, JSON.stringify({ gap: bk.approveGap, c: bk.approveCentred }));
  check('Spil', 'Videre til 2 rækker → beholder tallene', /Videre til 2 rækker/.test(bk.nextTxt) && bk.round2, bk.nextTxt);
  check('Spil', 'Egen plade kan godkendes med navn', bk.own && /Egen plade \(Hanne\)/.test(bk.list), bk.list);
  check('Spil', 'Vindere vises på storskærmen', bk.stage);
  check('Spil', 'Efter fuld plade: Næste spil starter spil 2 på SPIL 2-pladerne, tom tavle, vindere bevares', /Næste spil/.test(bk.fullTxt) && bk.game2, JSON.stringify(bk));
  // ---------- the banko moment: Banko opens Tjek plade, next step from the check, stage line, no toasts on the stage ----------
  const bc = await pg.evaluate(async () => { const o = {};
    const until = async f => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return f(); };
    closeWindow('panel-verify'); bankoCalled();
    o.noNum = /Træk først et tal/.test(document.getElementById('toast').innerText) && document.getElementById('panel-verify').style.display === 'none';
    const row0 = generatedCards['1-2-1'].map(c => c[0]).filter(Boolean); row0.forEach(n => finalize(n));
    o.barCheck = !!document.querySelector('#bankoBar .bb-check');
    document.getElementById('verify-id').value = 'gammelt';
    document.querySelector('.banko-btn').click();
    const vi = document.getElementById('verify-id');
    o.opened = document.getElementById('panel-verify').style.display !== 'none' && document.activeElement === vi && vi.value === '';
    document.getElementById('panel-verify').getAnimations().forEach(a => a.finish());   // measure where it lands, not the grow-in
    const v = document.getElementById('panel-verify').getBoundingClientRect(), d = document.getElementById('panel-control').getBoundingClientRect();
    o.beside = v.left >= d.right - 1 || v.right <= d.left + 1;
    o.ph = vi.placeholder;
    // a plate without a win: the best row is named
    const drawn = new Set(drawnNumbers), loser = gamePlates().find(id => [0, 1, 2].every(r => generatedCards[id].some(c => c[r] && !drawn.has(c[r]))));
    const best = Math.max(...[0, 1, 2].map(r => generatedCards[loser].filter(c => c[r] && drawn.has(c[r])).length));
    vi.value = loser; verifyWin(); await until(() => !verifyBusy && document.getElementById('verify-status-text').innerText);
    o.nowin = document.getElementById('verify-status-text').innerText; o.best = best;
    vi.value = '1-2-1'; verifyWin(); await until(() => document.querySelector('#verify-actions .va-ok'));
    document.querySelector('#verify-actions .va-ok').click();
    const ov = document.getElementById('banko-overlay'); o.overlay = ov.style.display === 'flex';
    o.sub = (ov.querySelector('.bk-sub') || {}).innerText || ''; o.confetti = !!document.getElementById('confetti-canvas') && document.getElementById('confetti-canvas').style.display === 'block';
    const done = [...document.querySelectorAll('#verify-grid-render .v-cell.row-done')]; o.flat = done.length >= 9 && done.every(c => getComputedStyle(c).boxShadow === 'none');
    ov.click(); o.overlayClosed = ov.style.display === 'none';
    const nx = document.querySelector('#verify-actions .va-next'); o.nextTxt = nx ? nx.innerText : '';
    if (nx) nx.click();
    o.cleared = currentRound === 2 && vi.value === '' && !document.getElementById('verify-status-text').innerText && document.getElementById('verify-frame').classList.contains('is-hidden');
    toggleStage(true); showToast('test');
    o.stageLine = document.getElementById('stageRound').innerText; o.toastHidden = getComputedStyle(document.getElementById('toast')).display === 'none';
    toggleStage(false);
    // back to how the game was: the caller test below starts from an empty game 2
    winners = winners.filter(w => w.id !== '1-2-1'); resetGame(true); setRound(1, true); closeWindow('panel-verify');
    return o; });
  check('Banko', 'Banko uden trukne tal: besked "Træk først et tal"', bc.noNum, JSON.stringify(bc));
  check('Banko', 'Flight Deck har en "Tjek plade"-knap når der er trukket tal', bc.barCheck);
  check('Banko', 'Banko-knappen åbner Tjek plade med tomt felt klar til plade-ID', bc.opened, JSON.stringify(bc));
  check('Banko', 'Tjek plade åbner ved siden af Flight Deck, ikke ovenpå', bc.beside);
  check('Banko', 'Feltet viser fx 4-1-1-format (ikke "eller tal") ved printede plader', /^Plade-ID eller tal$|^Plade-ID, fx \d+-2-1$/.test(bc.ph), bc.ph);
  check('Banko', 'Ingen gevinst: "bedste række har X af 5"', bc.nowin === `Ingen gevinst – bedste række har ${bc.best} af 5`, bc.nowin);
  check('Banko', 'BANKO-skiltet kan lukkes med et klik', bc.overlay && bc.overlayClosed);
  check('Banko', 'Fejringen viser spil, runde og plade, og konfetti tegnes', /Spil 2 · 1 række · Plade 1-2-1/.test(bc.sub) && bc.confetti, bc.sub);
  check('Banko', 'Tjek plade: den vundne række er flad (ingen skygge-ring)', bc.flat);
  check('Banko', 'Vinderlyden kan spilles (lyd uden fejl, ingen overstyring)', await pg.evaluate(async () => {
    const A = new OfflineAudioContext(2, 44100 * 2.4, 44100); playWinFanfare(0, A.destination, A); const b = await A.startRendering();
    let peak = 0; for (const ch of [0, 1]) for (const v of b.getChannelData(ch)) peak = Math.max(peak, Math.abs(v)); return peak > 0.1 && peak < 0.95; }));
  check('Banko', '"Videre til 2 rækker" i Tjek plade efter godkendelse, og den gamle tjek ryddes', /Videre til 2 rækker/.test(bc.nextTxt) && bc.cleared, JSON.stringify(bc));
  check('Banko', 'Storskærmen viser hvilken plade der spilles på', /Spil 2 · brug SPIL 2-pladen/.test(bc.stageLine), bc.stageLine);
  check('Banko', 'Beskeder vises ikke på storskærmen', bc.toastHidden);
  // ---- small transitions: they only change how things look, never when the real state is there ----
  const transit = async () => pg.evaluate(async () => {
    const o = {}, until = async f => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return f(); };
    const el = document.createElement('span'); document.body.appendChild(el);
    el.textContent = '9'; setDigits(el, 10); o.d1 = el.textContent + ':' + el.querySelectorAll('.dg-in').length;
    setDigits(el, 11); o.d2 = el.textContent + ':' + el.querySelectorAll('.dg-in').length;
    el.textContent = 'x'; swapText(el, 'Spil 2'); o.s1 = el.textContent; const n0 = el.getAnimations().length; swapText(el, 'Spil 2'); o.sameNoAnim = el.getAnimations().length === n0;
    el.textContent = 'andet'; swapText(el, 'Spil 2'); o.s2 = el.textContent; el.remove();
    const t = document.getElementById('toast'); showToast('En'); const id1 = toastTimer; showToast('To'); o.toast = toastTimer !== id1 && t.classList.contains('show') && t.innerText === 'To';
    const win = document.getElementById('panel-prizes'); toggleWindow('panel-prizes'); o.grow = win.getAnimations().length; o.growWhat = win.getAnimations().map(a => a.animationName || a.transitionProperty || JSON.stringify(a.effect.getKeyframes()[0]).slice(0, 60)).join(); closeWindow('panel-prizes');
    openVerify(); const inp = document.getElementById('verify-id'); inp.value = '1-2-1'; clearVerify(true);
    o.clearNow = inp.value === ''; o.clones = document.querySelectorAll('.dissolving').length; o.gone = await until(() => !document.querySelector('.dissolving')) && !inp.classList.contains('ph-hide');
    setVerifyStatus('Gyldig gevinst – 1 række', 'win'); const vs = document.getElementById('verify-status-text');
    o.check = !!vs.querySelector('.draw-check') && vs.innerText.trim() === 'Gyldig gevinst – 1 række'; setVerifyStatus(''); closeWindow('panel-verify');
    o.arrow = /open-arrow/.test(nextStepBtn('x'));
    return o; });
  const tr = await transit();
  check('Overgange', 'Tæller: kun cifre der skifter ruller ind (9→10: to, 10→11: ét), teksten er rigtig med det samme', tr.d1 === '10:2' && tr.d2 === '11:1', JSON.stringify(tr));
  check('Overgange', 'Tekstskift sætter teksten med det samme, og samme tekst animeres ikke igen', tr.s1 === 'Spil 2' && tr.sameNoAnim && tr.s2 === 'Spil 2');
  check('Overgange', 'Ny besked mens en anden vises: teksten skifter og tiden starter forfra', tr.toast);
  check('Overgange', 'Et vindue vokser ud fra sin knap', tr.grow > 0, String(tr.grow));
  check('Overgange', 'Ryd: feltet er tomt med det samme, teksten opløses og kopien forsvinder igen', tr.clearNow && tr.clones > 0 && tr.gone, JSON.stringify(tr));
  check('Overgange', 'Gyldig gevinst har et flueben der tegner sig selv', tr.check);
  check('Overgange', '"Videre til …" har en pil der åbner sig', tr.arrow);
  await pg.emulateMedia({ reducedMotion: 'reduce' });
  const trr = await transit();
  await pg.emulateMedia({ reducedMotion: null });
  check('Overgange', 'Reduceret bevægelse: ingen rullende cifre, ingen opløsning, vinduer åbner uden animation', trr.d1 === '10:0' && trr.clones === 0 && trr.grow === 0 && trr.clearNow, JSON.stringify({ grow: trr.grow, what: trr.growWhat, clones: trr.clones, clear: trr.clearNow }));
  // the intro (first visit) can be skipped with a key and turned off; an evening start animates the game's parts in instead
  const itr = await pg.evaluate(async () => {
    const until = async f => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return f(); };
    const frames = async n => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
    const px = () => { const c = document.querySelector('#intro .intro-base'); const d = c.getContext('2d').getImageData(2, 2, 1, 1).data; return `rgb(${d[0]}, ${d[1]}, ${d[2]})`; };
    const bgOf = () => { const t = document.createElement('div'); t.style.color = getComputedStyle(document.documentElement).getPropertyValue('--bg-color'); document.body.appendChild(t); const c = getComputedStyle(t).color; t.remove(); return c; };
    let done = 0; const o = { played: playIntro(() => done++) };
    const el = document.getElementById('intro');
    await frames(3); o.bgLight = px() === bgOf();
    o.through = !!el && !el.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2));   // clicks go through to the app
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' })); o.skipped = await until(() => !document.getElementById('intro') && done === 1);
    // dark mode: the radar is drawn on the dark background
    document.documentElement.setAttribute('data-theme', 'dark'); playIntro(); await frames(3);
    o.bgDark = px() === bgOf() && bgOf() !== 'rgb(236, 238, 241)'; stopIntro(true); document.documentElement.removeAttribute('data-theme');
    setIntroEnabled(false); o.off = playIntro() === false && !document.getElementById('intro') && localStorage.getItem('bingoIntro') === '0';
    setIntroEnabled(true); o.on = localStorage.getItem('bingoIntro') === '1';
    o.reveal = revealGame(); o.revealIntro = !!document.getElementById('intro');
    o.revealAnims = document.querySelector('header').getAnimations().length > 0 && document.getElementById('panel-control').getAnimations().length > 0;
    document.getAnimations().forEach(a => { try { a.finish(); } catch (e) {} });
    return o; });
  check('Intro', 'Intro: klik går igennem til appen, og en tast fjerner den', itr.played && itr.through && itr.skipped, JSON.stringify(itr));
  check('Intro', 'Intro-animationen kan slås fra og til (huskes)', itr.off && itr.on, JSON.stringify(itr));
  check('Intro', 'Radaren følger lys og mørk tilstand (spillets baggrund)', itr.bgLight && itr.bgDark, JSON.stringify(itr));
  check('Intro', 'Intro slået fra: topbjælke, vinduer og instrumenter glider frem i stedet', itr.reveal >= 3 && !itr.revealIntro && itr.revealAnims, JSON.stringify(itr));
  await pg.emulateMedia({ reducedMotion: 'reduce' });
  check('Intro', 'Reduceret bevægelse: ingen intro og ingen fremglidning', await pg.evaluate(() => playIntro() === false && !document.getElementById('intro') && revealGame() === 0));
  await pg.emulateMedia({ reducedMotion: null });
  check('Talgitter', 'Talgitteret står 1–10, 11–20 … (10 tal pr. række)', await pg.evaluate(() => { const r = id => document.getElementById('cell-' + id).getBoundingClientRect();
    return Math.abs(r(1).top - r(10).top) < 2 && r(11).top > r(10).top + 2 && Math.abs(r(1).left - r(11).left) < 2; }));
  // the caller screen (popup) shows the game and the draw button; a plate is checked and approved in its check field
  keepPopups = true;
  const [cw] = await Promise.all([pg.waitForEvent('popup'), pg.evaluate(() => openCallerWindow())]);
  await pg.evaluate(() => { const row0 = generatedCards['4-2-1'].map(c => c[0]).filter(Boolean); row0.forEach(n => finalize(n)); });
  await cw.waitForFunction(n => document.getElementById('count').innerText.startsWith(String(n)), await pg.evaluate(() => drawnNumbers.length), { timeout: 8000 }).catch(() => {});
  const cs = await cw.evaluate(() => ({ line: document.getElementById('gameline').innerText, bk: document.getElementById('bk').innerText, next: document.getElementById('next').innerText }));
  check('Opråber', 'Opråber viser spil og Træk-knap, men ingen fundet plade', /Spil 2/.test(cs.line) && /SPIL 2/.test(cs.line) && !/4-2-1/.test(cs.bk) && /NÆSTE NUMMER/i.test(cs.next), JSON.stringify(cs));
  await cw.fill('#cid', '4-2-1'); await cw.click('#cbtn');
  await cw.waitForFunction(() => [...document.querySelectorAll('#cres button')].some(b => /Godkend/.test(b.innerText)), null, { timeout: 8000 }).catch(() => {});
  await cw.evaluate(() => [...document.querySelectorAll('#cres button')].find(b => /Godkend/.test(b.innerText)).click());
  await pg.waitForFunction(() => winners.some(w => w.id === '4-2-1'), null, { timeout: 8000 }).catch(() => {});
  check('Opråber', 'Tjek og godkend fra opråber-skærmen', await pg.evaluate(() => winners.some(w => w.id === '4-2-1' && w.game === 2)));
  await cw.close(); keepPopups = false;
  // game and winners survive a reload
  await pg.evaluate(() => saveGame()); await pg.reload(); await pg.waitForFunction(() => typeof gameNo !== 'undefined' && gameLoaded, null, { timeout: 15000 }).catch(() => {});
  check('Gem', 'Spilnummer, opsætning og vinderliste gendannes', await pg.evaluate(() => gameNo === 2 && winners.length === 4 && bankoState.candidates.length === 0 && playMode() === 'mix' && setsInPlay().join() === '2' && gameDraws[1] && gameDraws[1].drawn.length > 0), await pg.evaluate(() => `${gameNo} ${winners.length} ${Object.keys(gameDraws)}`));
  await pg.click('.start-btn').catch(() => {}); await skipIntro(pg); await sleep(300);

  // ---------- the evening is fixed; a new evening: own plates, then printed plates only ----------
  const gs = await pg.evaluate(async () => { const o = {};
    openEvening(); o.locked = !document.querySelector('#gameSetup .gs-mode') && !!document.getElementById('ev-new') && /8 plader/.test(document.querySelector('.ev-sum').innerText); closeEvening();
    if (document.getElementById('panel-gen').style.display === 'none') toggleWindow('panel-gen');
    o.gen = /Aftenens plader er lavet/.test(document.getElementById('gen-lock').innerText) && !document.getElementById('gen-players'); closeWindow('panel-gen');
    newGame(); o.order = gameNo === 3 && setsInPlay().join() === '1';   // 2 sets: game 3 starts over on SPIL 1
    startEvening(); evSet('mode', 'own'); o.ownSteps = evSteps().join() === 'mode,prizes,ready';
    evGo(1); evGo(1); finishEvening();
    finalize(5); finalize(6);
    o.own = gameNo === 1 && winners.length === 0 && Object.keys(gameDraws).length === 0 && playMode() === 'own' && document.body.classList.contains('play-own') && bankoState.plates === 0 &&
        getComputedStyle(document.getElementById('dock-btn-panel-gen')).display === 'none' && getComputedStyle(document.getElementById('dock-btn-panel-verify')).display === 'none' &&
        !!document.querySelector('#bankoBar .bb-own') && document.getElementById('gameSetupText').textContent === 'Egne plader';
    let asked = false; const realPrompt = window.prompt; window.prompt = () => { asked = true; return ''; };
    document.querySelector('#bankoBar .bb-own').click();
    const nameIn = document.getElementById('bb-name'); o.inline = !!nameIn && document.activeElement === nameIn;
    nameIn.value = 'Hanne'; document.querySelector('#bankoBar .bb-ok').click(); window.prompt = realPrompt; o.noPrompt = !asked;
    o.ownWin = winners.length === 1 && winners[0].id === '' && winners[0].game === 1 && winners[0].label === 'Hanne';
    const code1 = cardsMeta.code, plate1 = JSON.stringify(generatedCards['1-1-1']);
    o.code = /^[A-Z2-9]{4}$/.test(code1) && loadSavedEvenings()[0].code === code1;
    startEvening(); evSet('mode', 'print'); evGo(1);
    o.list = !!document.querySelector(`.ev-saved-row[data-code="${code1}"]`) && document.getElementById('ev-next').disabled;
    document.querySelector(`.ev-saved-row[data-code="${code1}"]`).click();
    o.reuse = !document.getElementById('ev-next').disabled && new RegExp(code1).test(document.querySelector('.ev-ok').innerText); evGo(1); evGo(1);
    o.ready = document.querySelector('.ev-codeval').textContent === code1; finishEvening();
    o.ph = document.getElementById('verify-id').placeholder;
    o.print = playMode() === 'print' && winners.length === 0 && !document.body.classList.contains('play-own') && !document.querySelector('#bankoBar .bb-own') && gamePlates().length === 4;
    finalize(1); document.getElementById('verify-id').value = '4 17 23 58 81'; verifyWin(); await new Promise(r => setTimeout(r, 100));
    o.printNoOwn = /findes ikke/.test(document.getElementById('verify-status-text').innerText) && !document.querySelector('#verify-actions button');
    // reset one game: its numbers and winners go, the other games stay
    approveWin('', 'A'); newGame(); finalize(2); finalize(3); approveWin('', 'B');
    resetThisGame();
    o.reset = gameNo === 2 && drawnNumbers.length === 0 && currentRound === 1 && winners.length === 1 && winners[0].game === 1 && gameDraws[1] && gameDraws[1].drawn.join() === '1' && !!document.querySelector('.reset-game-btn');
    // "Start ny aften" by mistake with new plates: the old plates come back by their code
    startEvening(); evGo(1); evMakeCards(); const code2 = evw.meta.code; evGo(1); evGo(1); finishEvening();
    o.newCode = code2 !== code1 && cardsMeta.code === code2 && JSON.stringify(generatedCards['1-1-1']) !== plate1;
    startEvening(); evGo(1); document.getElementById('ev-code').value = 'zz zz'; document.getElementById('ev-find').click();
    o.badCode = /Ingen gemt aften med koden ZZZZ/.test(document.getElementById('ev-code-err').innerText) && document.getElementById('ev-next').disabled;
    document.getElementById('ev-code').value = code1.toLowerCase(); document.getElementById('ev-find').click(); evGo(1); evGo(1); finishEvening();
    let html = ''; const ow = window.open; window.open = () => ({ document: { write: h => { html += h; }, close() {} }, print() {} }); reprintCards(); window.open = ow;
    o.printed = html.includes('BINGO WATCH · ' + code1) && html.includes('Aftenens kode ' + code1);
    o.back = cardsMeta.code === code1 && JSON.stringify(generatedCards['1-1-1']) === plate1 && evening.code === code1 && loadSavedEvenings().length >= 2;
    return o; });
  check('Aften', 'Spillemåde og plader ligger fast (kun "Start ny aften" og "Print igen")', gs.locked && gs.gen, JSON.stringify(gs));
  check('Aften', 'Fast rækkefølge: spil 3 spilles på SPIL 1 igen, når der er 2 sæt plader', gs.order, JSON.stringify(gs));
  check('Aften', 'Ny aften med egne plader: intet plade-trin, ingen pladegenerator eller Tjek plade', gs.ownSteps && gs.own, JSON.stringify(gs));
  check('Aften', 'Egne plader: vinderen registreres i et felt på Flight Deck (ingen browser-dialog på storskærmen)', gs.ownWin && gs.inline && gs.noPrompt, JSON.stringify(gs));
  check('Aften', 'Pladerne har en kode og gemmes', gs.code, JSON.stringify(gs));
  check('Aften', 'Ny aften kan bruge pladerne fra en tidligere aften (listen)', gs.list && gs.reuse && gs.ready && gs.print, JSON.stringify(gs));
  check('Aften', 'Nulstil spil: kun dette spils tal og vindere slettes', gs.reset, JSON.stringify(gs));
  check('Aften', 'Nye plader får en ny kode', gs.newCode, JSON.stringify(gs));
  check('Aften', 'Forkert kode giver en besked', gs.badCode, JSON.stringify(gs));
  check('Aften', 'De gamle plader hentes frem igen med koden', gs.back, JSON.stringify(gs));
  check('Aften', 'Koden står på de printede plader', gs.printed, JSON.stringify(gs));
  check('Aften', 'Kun printede plader: tal fra egne plader tjekkes ikke', gs.printNoOwn, JSON.stringify(gs));
  check('Aften', 'Kun printede plader: feltet i Tjek plade siger "Plade-ID, fx …-1-1"', /^Plade-ID, fx \d+-1-1$/.test(gs.ph), gs.ph);

  // ---------- tie / prizes ----------
  const tie = await pg.evaluate(async () => { document.getElementById('tie-count').value = 5; resolveTie(); await new Promise(r => setTimeout(r, 2700)); return document.getElementById('tie-result').innerText.trim(); });
  check('Konflikt', 'Vinder trækkes mellem 1–5', /^Spiller [1-5]$/.test(tie), tie);
  const prize = await pg.evaluate(async () => { document.getElementById('totalSmall').value = 3; initPrizes('small'); const got = [];
    for (let i = 0; i < 3; i++) { drawPrize('small'); await new Promise(r => setTimeout(r, 2000)); got.push(document.getElementById('resSmall').innerText.trim()); }
    drawPrize('small'); await new Promise(r => setTimeout(r, 300)); return { got, empty: document.getElementById('resSmall').innerText.trim(), count: document.getElementById('smallCount').innerText }; });
  check('Gaver', '3 forskellige vindere, derefter tom pulje', new Set(prize.got).size === 3 && /Alle gaver er trukket/.test(prize.empty) && prize.count === '0', JSON.stringify(prize));
  check('Gaver', 'Nyt antal i feltet fylder puljen igen (ingen SÆT nødvendig)', await pg.evaluate(() => { const i = document.getElementById('totalSmall'); i.value = '5'; i.dispatchEvent(new Event('change')); return document.getElementById('smallCount').innerText === '5' && prizePools.small.length === 5; }));

  // ---------- flights / map ----------
  await pg.evaluate(() => { resetGame(); for (let i = 0; i < 6; i++) finalize(); }); await sleep(2500);
  const fl = await pg.evaluate(async () => {
    const n = drawnNumbers[0]; selectFlightFromLog(n); await new Promise(r => setTimeout(r, 1500));
    const o = { focus: focusedFlightNum === n, panel: document.getElementById('flight-focus').classList.contains('open'), chart: !!document.querySelector('#flight-profile-chart svg .pf-flown'),
                tracked: trackedFlightNum === n, pushed: document.body.classList.contains('flight-focus-open'), smooth: !!(map.painter && map.painter.options.moving) };
    clearFlightSelection(); await new Promise(r => setTimeout(r, 1500));
    o.closed = focusedFlightNum === null && !document.getElementById('flight-focus').classList.contains('open'); o.zoom = map.getZoom().toFixed(1);
    return o; });
  check('Fly', 'Vælg fly åbner panel, graf og følger', fl.focus && fl.panel && fl.chart && fl.tracked && fl.pushed, JSON.stringify(fl));
  check('Fly', 'Kortet tegnes "i bevægelse" mens et fly følges (ingen pixel-ryk på det flade kort)', fl.smooth, JSON.stringify(fl));
  // GADSS: an episode that is over stays on the vertical profile; a warning pulses; landed tracks hidden unless selected
  const gd = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const p = Object.values(activePlaneMarkers).find(q => !q.landed); selectFlightFromLog(p.num); await w(1600);
    startGadss(p); p.gadss.resolveAt = p.gadss.escalateAt = Infinity; await w(300); escalateGadss(p); p.gadss.resolveAt = Infinity; await w(300);
    const pulse = getComputedStyle(p.el.querySelector('.plane-rotator')).animationName;
    endGadss(p); await w(400);
    const kept = (p.gadssLog || []).length === 1 && !!p.gadssLog[0].warn, drawn = document.querySelectorAll('#flight-profile-chart .pf-gh.warning').length;
    const q = Object.values(activePlaneMarkers).find(x => x !== p && !x.landed); q.flownDistNm = q.totalDistNm; await w(400);
    const onMap = n => (map.getSource('occ-flight-routes')._data.geojson || map.getSource('occ-flight-routes')._data).features.some(f => f.properties.num === n);
    const hidden = !onMap(q.num); selectFlightFromLog(q.num); await w(400); const shownSel = onMap(q.num);
    clearFlightSelection(); await w(300); p.gadssLog = []; return { pulse, kept, drawn, hidden, shownSel }; });
  check('GADSS', 'Advarsel giver pulserende ring om flyet', gd.pulse === 'gadssRing', JSON.stringify(gd));
  check('GADSS', 'Afsluttet advarsel bliver stående i højdeprofilen', gd.kept && gd.drawn === 1, JSON.stringify(gd));
  check('Fly', 'Landede fly viser ikke deres spor (kun når de er valgt)', gd.hidden && gd.shownSel, JSON.stringify(gd));
  // every event of a flight stays on it and is listed in the flight panel, GADSS with its details
  const fe = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const p = Object.values(activePlaneMarkers).find(q => !q.landed && q.route); p.events = [];
    selectFlightFromLog(p.num); await w(600);
    startGadss(p); escalateGadss(p); ackGadss(p.num); endGadss(p); await w(200);
    const items = [...document.querySelectorAll('#flight-focus .fe-item')].map(li => li.className.replace('fe-item ', '') + ':' + li.querySelector('b').innerText);
    const caution = (p.events.find(e => e.level === 'caution') || {}).detail || [];
    saveGame(); const saved = (JSON.parse(localStorage.getItem(GAME_KEY)).flights || {})[p.num] || {};
    clearFlightSelection(); await w(300); p.gadssLog = [];
    return { items, caution: caution[0], saved: (saved.events || []).length }; });
  check('Fly', 'Hændelser: GADSS gul → rød → kvitteret → genoptaget står i flypanelet, nyeste øverst', fe.items.length === 5 && /^ok:Positionsrapporter genoptaget/.test(fe.items[0]) && /^info:GADSS kvitteret/.test(fe.items[1]) && /^warning:GADSS advarsel/.test(fe.items[2]) && /^caution:GADSS forsigtighed/.test(fe.items[3]) && /Afgang fra/.test(fe.items[4]), JSON.stringify(fe.items));
  check('Fly', 'Hændelser: GADSS-forsigtighed viser sidst kendte position og højde', /Sidst kendt: .+FL\d{3}/.test(fe.caution || ''), fe.caution);
  check('Fly', 'Hændelser gemmes med spillet', fe.saved === 4, String(fe.saved));
  // the intro with an evening under way: every flight on the map is in the radar, with its own tag, flying in to where it is
  const ifl = await pg.evaluate(() => { playIntro(); const el = document.getElementById('intro');
    const live = Object.values(activePlaneMarkers).filter(p => p.el && !p.landed && p.el.isConnected);
    const o = { flights: live.length, copies: el.querySelectorAll('.intro-plane').length,
      sameTags: live.every(p => [...el.querySelectorAll('.intro-plane .plane-info-box')].some(b => b.textContent === p.el.querySelector('.plane-info-box').textContent)),
      noSelected: !el.querySelector('.intro-plane.selected-plane') };
    stopIntro(true); return o; });
  check('Intro', 'Aften i gang: alle aftenens fly er med i radaren, med deres egne skilte', ifl.flights > 0 && ifl.copies === ifl.flights && ifl.sameTags && ifl.noSelected, JSON.stringify(ifl));
  // only the selected flight shows its route; airports in the flight panel open the airport card; divert via ACARS
  const dv = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total > 800)[0] || Object.values(activePlaneMarkers).find(q => !q.landed);
    p.flownDistNm = Math.min(p.route.total * 0.4, p.route.total - 200); clearFlightSelection(); await w(300);
    const numsOnMap = () => [...new Set((map.getSource('occ-routes-static')._data.geojson || map.getSource('occ-routes-static')._data).features.concat((map.getSource('occ-flight-routes')._data.geojson || map.getSource('occ-flight-routes')._data).features).map(f => f.properties.num))];
    const noneUnselected = numsOnMap().length === 0;
    selectFlightFromLog(p.num); await w(1600);
    const onlySelected = numsOnMap().join() === String(p.num);
    document.querySelector('#flight-focus button.ff-ap').click(); await w(300);
    const card = !!document.getElementById('ap-card'); closeAirportCard && closeAirportCard();
    const from = p.destAirport.code, oldRoute = p.route, oldProf = { ...p, divert: null, _prof: null };
    document.querySelector('#flight-focus .ff-divert').click(); await w(200);
    const asked = !!document.querySelector('#flight-focus .acars-yes'); const to = acars[p.num] && acars[p.num].code;
    document.querySelector('#flight-focus .acars-yes').click(); await w(3200);
    // where the turn starts, the old and the new route must be at the same place and height
    const atNm = p.divert ? p.divert.atNm : 0, a = routePosAt(oldRoute, atNm), b = routePosAt(p.route, atNm);
    const out = { noneUnselected, onlySelected, card, asked, from, to, dest: p.destAirport.code, jumpNm: gHav(a[1], a[0], b[1], b[0]),
      altJump: Math.abs(altAtNm(p, atNm) - altAtNm(oldProf, atNm)), row: document.querySelector('#log-entry-' + p.num + ' td:nth-child(4)').innerText };
    clearFlightSelection(); await w(300); return out; });
  check('Ruter', 'Ruter vises kun for det valgte fly', dv.noneUnselected && dv.onlySelected, JSON.stringify(dv));
  check('Fly', 'Lufthavn i flypanelet åbner lufthavnskortet', dv.card, JSON.stringify(dv));
  check('Fly', 'Omdirigering via ACARS: ny destination uden spring i position og højde', dv.asked && dv.dest === dv.to && dv.dest !== dv.from && dv.jumpNm < 1 && dv.altJump < 50 && dv.row.startsWith(dv.to), JSON.stringify(dv));
  // ACARS window in the flight panel: open it, ask for a position report, write to the aircraft, see the whole conversation; a dot for news while closed
  const ac = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 8000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await w(100); return f(); };
    const p = Object.values(activePlaneMarkers).find(q => !q.landed && !(acarsLog[q.num] || []).length && q.route.total - q.flownDistNm > 100);
    const log = () => acarsLog[p.num] || [];
    acarsPanelOpen = false; selectFlightFromLog(p.num); await w(600);
    const card = () => document.querySelector('#flight-focus .acars-card');
    const closedFirst = !!card() && !card().classList.contains('open') && /Skriv til flyet/.test(card().querySelector('.aw-last').textContent);
    card().querySelector('.aw-head').click();
    const open = card().classList.contains('open') && getComputedStyle(card().querySelector('.acars-win')).display !== 'none', empty = /Ingen beskeder/.test(card().querySelector('.aw-log').textContent);
    card().querySelector('.aw-quick button').click();
    await until(() => log().some(m => !m.up && /^POS /.test(m.text)));
    const inp = card().querySelector('.aw-send input'); inp.value = 'Ride report please'; card().querySelector('.aw-send').requestSubmit();
    const cleared = inp.value === '';
    await until(() => log().some(m => !m.up && m.text === 'ROGER'));
    const shown = card().querySelector('.aw-log').textContent, lines = card().querySelectorAll('.aw-log .acars-line').length;
    card().querySelector('.aw-head').click();
    acarsSend(p.num, 'text', 'Any delay?'); await until(() => log().some(m => m.text === 'STANDBY – WILL ADVISE'));
    const dot = card().classList.contains('unread'), last = card().querySelector('.aw-last').textContent;
    card().querySelector('.aw-head').click(); const seen = !card().classList.contains('unread') && /ANY DELAY\?/.test(card().querySelector('.aw-log').textContent);
    const alts = card().querySelectorAll('.aw-div button').length;
    acarsPanelOpen = false; clearFlightSelection(); await w(300);
    return { closedFirst, open, empty, cleared, lines, pos: /POS [NS]\d/.test(shown), text: /RIDE REPORT PLEASE/.test(shown) && /ROGER/.test(shown), sim: /simuleret/.test(shown), dot, last, seen, alts };
  });
  check('Fly', 'ACARS-vinduet i flypanelet: skriv til flyet, positionsrapport, hele samtalen; prik ved nyt svar; omdirigering herfra', ac.closedFirst && ac.open && ac.empty && ac.cleared && ac.lines === 4 && ac.pos && ac.text && ac.sim && ac.dot && /STANDBY/.test(ac.last) && ac.seen && ac.alts >= 1, JSON.stringify(ac));
  // cabin / cargo: freighters among the big aircraft, sensible numbers, a card in the flight panel, a large view
  const pl = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const fl = Array.from({ length: 300 }, (_, i) => createFlightData(1 + (i % 90), { dep: AIRPORT_DB[i % 40].code, dest: AIRPORT_DB[(i * 7 + 50) % AIRPORT_DB.length].code, seed: 1000 + i }));
    const big = fl.filter(f => f.ac.cat === 'wide' || f.ac.cat === 'quad'), fr = big.filter(f => f.ac.cargo);
    const bad = fl.filter(f => { const P = payloadFor(f); return P.cargo ? !(P.totalT > 0 && P.totalT <= P.maxT && P.cg >= P.cgLim[0] && P.cg <= P.cgLim[1])
                                                                 : !(P.pax > 0 && P.pax <= P.cap && P.crew.pilots >= 2); }).length;
    const smallFreighter = fl.some(f => f.ac.cargo && !(f.ac.cat === 'wide' || f.ac.cat === 'quad'));
    const p = Object.values(activePlaneMarkers).find(q => !q.landed) || Object.values(activePlaneMarkers)[0];
    selectFlightFromLog(p.num); await w(1200);
    const card = !!document.querySelector('#flight-focus .pl-card .pl-svg'); document.querySelector('#flight-focus .pl-draw').click(); await w(300);
    const bigView = !!document.querySelector('#payload-big .pl-svg'); closePayloadBig(); clearFlightSelection(); await w(300);
    return { share: +(fr.length / big.length).toFixed(2), bad, smallFreighter, card, bigView }; });
  check('Last', 'Ca. hvert femte store fly er et fragtfly, kun store fly', pl.share > 0.1 && pl.share < 0.32 && !pl.smallFreighter, JSON.stringify(pl));
  check('Last', 'Passagerer, besætning, last og tyngdepunkt er fornuftige', pl.bad === 0, JSON.stringify(pl));
  check('Last', 'Kabine/last vises i flypanelet og kan vises stort', pl.card && pl.bigView, JSON.stringify(pl));
  const FA_OK = c => ['chase', 'cockpit', 'wing', 'side', 'free'].every(v => c[v] && c[v].view === v && c[v].dH < 4 && c[v].dZ < 4 && c[v].cockpit === (v === 'cockpit'));
  // fly along: chase view behind the aircraft; Esc brings back the normal map; attract mode is gone
  const fa = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const p = Object.values(activePlaneMarkers).find(q => !q.landed && q.route.total > 300) || Object.values(activePlaneMarkers).find(q => !q.landed);
    p.flownDistNm = Math.min(p.route.total * 0.3, p.route.total - 150); selectFlightFromLog(p.num); await w(1500);
    document.querySelector('#flight-focus .ff-flyalong').click();
    for (let i = 0; i < 40 && (!isFlyingAlong() || flyAlong.entering); i++) await w(150);
    const s0 = flyAlong.s; for (let i = 0; i < 100 && !(flyAlong.fade >= 1 && +getComputedStyle(document.getElementById('fly-3d')).opacity > 0.5); i++) await w(100);
    const cv = document.getElementById('fly-3d');
    const on = { flying: isFlyingAlong(), pitch: Math.round(map.getPitch()), hud: !!document.querySelector('#fly-hud .fh-alt .fh-box'), sat: !!map.getLayer('flyalong-sat'), panelHidden: getComputedStyle(document.getElementById('flight-focus')).display === 'none',
      model: FA3D.ok && !!cv && +getComputedStyle(cv).opacity > 0.5, realTime: flyAlong.s - s0 < 1, terrain: !!map.terrain, simClouds: /simuleret/.test(document.querySelector('#fly-hud .fh-note').textContent),
      noJump: [...document.querySelectorAll('#fly-hud button')].every(b => !/flight_takeoff|flight_land/.test(b.textContent)) && typeof flyAlongJump === 'undefined' };
    // phones that draw no ground with 3D terrain: the self-check falls back to a flat landscape (and leaves working devices alone)
    const gcheck = () => new Promise(r => { flyAlong.gcAt = 0; faGroundCheck(performance.now()); map.once('render', () => setTimeout(r, 0)); });
    const flat = {}; for (let i = 0; i < 3; i++) await gcheck();
    flat.ok = { bad: flyAlong.gcBad, flat: !!flyAlong.flat, terrain: !!map.terrain };
    { const gl = map.painter.context.gl, realRP = gl.readPixels;
      gl.readPixels = function (x, y, w, h, f, t, out) { out.fill(0); };            // nothing drawn under the horizon
      try { for (let i = 0; i < 4 && map.terrain; i++) await gcheck(); } finally { gl.readPixels = realRP; }
      renderFlyHud(p, false);
      flat.broken = { flat: !!flyAlong.flat, terrain: !!map.terrain, saved: faFlatOnly(), note: document.querySelector('#fly-hud [data-h="flat"]').textContent };
      localStorage.removeItem(FA_FLAT_KEY); flyAlong.flat = false; setFlyAlongTerrain(true); await w(300); renderFlyHud(p, false); }
    // runway to runway: the path starts on a runway of the departure airport and ends on one at the destination
    const P = flyAlong.path, ends = ap => faRunwayEnds(ap).map(e => e.id), near = (a, b) => gHav(a[0], a[1], b[0], b[1]) < 0.05;
    const rw = { dep: ends(p.depAirport).includes(P.depR.id), arr: ends(p.destAirport).includes(P.arrR.id), start: near([faPathAt(P, P.sRoll || 0).lat, faPathAt(P, P.sRoll || 0).lon], P.depR.thr),
      end: gHav(P.pts[P.pts.length - 1].lat, P.pts[P.pts.length - 1].lon, P.arrR.thr[0], P.arrR.thr[1]) < 1.5 };
    // the whole game runs on the fly-along clock (real time × 1/4/16); the followed aircraft is where the fly-along is
    const other = () => Object.values(activePlaneMarkers).filter(x => x.num !== p.num && !x.landed).sort((a, b) => (b.route.total - b.flownDistNm) - (a.route.total - a.flownDistNm))[0];
    const step = r => { const a = r.flownDistNm; animateActivePlanes(lastAnimTime + 100); return (r.flownDistNm - a) / ((r.nmps || CONSTANT_NM_PER_SECOND) * 0.1); };
    const clk = { real: CONSTANT_GROUND_SPEED_KT / (CONSTANT_NM_PER_SECOND * 3600) };
    clk.x1 = step(other()); clk.own = Math.abs(p.flownDistNm - faRouteNm()) < 0.05 && p.flownDistNm > 1;
    setFlyAlongSpeed(16); clk.x16 = step(other()); setFlyAlongSpeed(1);
    faJumpTo((P.sRoll || 0) + 0.005); await w(400);
    let st = faState(flyAlong.s);
    const tko = { ph: st.ph, onRunwayElev: Math.abs(st.altFt - P.depR.elevFt) < 1, gear: flyAlong.gear, phase: document.querySelector('#fly-hud .fh-phase').textContent };
    // cameras (keys 1–5): the map's camera stands where the 3D renderer's camera is, for every view
    const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const key = k => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    const cams = {};
    for (const [i, v] of FA_VIEWS.entries()) {
      key(String(i + 1)); await frame(); await frame();
      const cst = faState(flyAlong.s), V = faView(cst, flyAlong.camBrg), vis = faPlaneVis(cst), cb = flyAlong.camBrg * D2R;
      const exp = faOffset(cst.lat, cst.lon, V.eye[0] * Math.cos(cb) + V.eye[1] * Math.sin(cb), -V.eye[0] * Math.sin(cb) + V.eye[1] * Math.cos(cb)), ll = map.transform.getCameraLngLat();
      cams[v] = { view: flyAlong.view, label: document.querySelector('#fly-hud .fh-cam b').textContent, cockpit: document.body.classList.contains('fly-cockpit'),
        dH: Math.round(gHav(exp[0], exp[1], ll.lat, ll.lng) * 1852 * 10) / 10, dZ: Math.round(Math.abs(map.transform.getCameraAltitude() - (vis + V.eye[2])) * 10) / 10 };
    }
    // dragging turns a free camera around the aircraft (and no longer ends the fly-along)
    const cvc = map.getCanvasContainer(), rc = cvc.getBoundingClientRect(), pe = (type, x, y) => cvc.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: rc.left + x, clientY: rc.top + y, bubbles: true }));
    key('1'); await frame();
    pe('pointerdown', 300, 300); pe('pointermove', 360, 280); pe('pointermove', 420, 260); pe('pointerup', 420, 260); await frame();
    const drag = { view: flyAlong.view, yaw: Math.round(flyAlong.orbit.yaw), el: Math.round(flyAlong.orbit.el), flying: isFlyingAlong() };
    key('1'); await frame();
    faJumpTo(P.sJ1 + 10); await frame();   // up and away (city lights fade out close to the ground)
    // the real sun: a time when it stands at the wanted elevation over the aircraft (searched through the year)
    const sunAt = async target => {
      const cst = faState(flyAlong.s); let t = null;
      for (let m = 0; m < 525600 && t === null; m += 20) { const tt = Date.now() + m * 60000; if (Math.abs(sunAltitude(cst.lat, cst.lon, sunPosition(new Date(tt))) - target) < 0.8) t = tt; }
      flyAlong.timeOverride = t; await frame(); await frame(); renderFlyHud(p, false);
      return { el: Math.round(flyAlong.day.el), day: +flyAlong.day.day.toFixed(2), night: +flyAlong.day.night.toFixed(2), lights: map.getPaintProperty('flyalong-night', 'raster-opacity'),
        bright: +map.getPaintProperty('flyalong-sat', 'raster-brightness-max').toFixed(2), note: document.querySelector('#fly-hud .fh-note').textContent };
    };
    const sun = { day: await sunAt(35), dusk: await sunAt(2), night: await sunAt(-30) };
    flyAlong.timeOverride = null;
    // another aircraft of the game 3 NM ahead on the same route, a little higher: drawn with a tag, counted in the note
    const q = Object.values(activePlaneMarkers).filter(x => x.num !== p.num && !x.landed).sort((a, b) => (b.route.total - b.flownDistNm) - (a.route.total - a.flownDistNm))[0];
    const qSave = { route: q.route, spd: q.spd, fl: q.fl, totalDistNm: q.totalDistNm, divert: q.divert, _prof: q._prof, flownDistNm: q.flownDistNm, landed: q.landed, nmps: q.nmps };
    Object.assign(q, { route: p.route, spd: p.spd, fl: p.fl + 15, totalDistNm: p.totalDistNm, divert: null, nmps: 1e-9 }); delete q._prof;
    const put = () => { q.flownDistNm = faRouteNm() + 3; };
    put(); for (let i = 0; i < 100 && !flyAlong.labels.includes(q.num); i++) { await frame(); put(); }
    put(); await frame(); put(); renderFlyHud(p, false);
    const tag = document.querySelector(`#fly-hud .fh-tfc [data-n="${q.num}"]`);
    const tfc = { listed: flyAlong.labels.includes(q.num), tag: tag ? tag.textContent : null, note: document.querySelector('#fly-hud .fh-note').textContent };
    if (!tfc.listed) { const cst = faState(flyAlong.s); tfc.dbg = { q: q.num, landed: q.landed, entering: flyAlong.entering, landedAt: flyAlong.landedAt, flying: isFlyingAlong(), list: faTraffic(cst, faPlaneVis(cst)).map(t => [t.num, t.nm]) }; }
    Object.assign(q, qSave); if (!qSave._prof) delete q._prof; if (qSave.nmps === undefined) delete q.nmps;   // the borrowed flight exactly as it was
    // liveries: one per flight, freighters in cargo colours
    const livs = new Set(Array.from({ length: 30 }, (_, i) => FA3D.livery(i + 1, false).name));
    const liv = { kinds: livs.size, cargo: FA3D.livery(5, true).name, own: FA3D.livery(p.num, !!(p.ac && p.ac.cargo)).name, model: faModel(), code: p.ac.code };
    // sound: engine sound runs while flying along and follows the app's mute button
    const sIcon = () => document.querySelector('#fly-hud .fh-snd .material-icons-outlined').textContent;
    const snd = { graph: !!faSnd.nodes, on: faSoundOn(), icon: sIcon() };
    toggleMute(); renderFlyHud(p, false); snd.mutedOn = faSoundOn(); snd.mutedIcon = sIcon(); toggleMute(); renderFlyHud(p, false); snd.back = faSoundOn();
    // the aircraft's own sound button turns it off (engine sound stopped, remembered) and on again
    const sBtn = () => document.querySelector('#fly-hud .fh-snd');
    sBtn().click(); snd.btnOff = !faSoundOn() && !faSnd.nodes && sBtn().textContent.includes('Lyd fra') && sBtn().getAttribute('aria-pressed') === 'false' && localStorage.getItem('bingoFlySound') === '0';
    sBtn().click(); snd.btnOn = faSoundOn() && !!faSnd.nodes && sBtn().textContent.includes('Lyd til');
    faJumpTo(P.sTouch - 0.25); setFlyAlongSpeed(16);
    for (let i = 0; i < 60 && flyAlong.touchAt < 0; i++) await w(100);
    st = faState(flyAlong.s);
    const ldg = { ph: st.ph, gear: +flyAlong.gear.toFixed(2), flap: +flyAlong.flap.toFixed(2), call: (document.querySelector('#fly-hud .fh-call') || {}).textContent, onElev: Math.abs(st.altFt - P.arrR.elevFt) < 1 };
    // taxi to a stand: real taxiways (a stored Overpass answer built around the runway) and the simulated fallback
    const taxi = {}, code = p.destAirport.code, realFetchT = fetchTimeout;
    const rollEnd = P.pts.filter(x => x.ph !== 'taxi').pop(), hd = P.arrR.hdg, nmOf = m => m / 1852;
    const A = gDest(rollEnd.lat, rollEnd.lon, hd + 90, nmOf(90)), B = gDest(A[0], A[1], hd + 90, nmOf(150)), C = gDest(B[0], B[1], hd + 180, nmOf(200)),
          D = gDest(C[0], C[1], hd + 180, nmOf(200)), E = gDest(D[0], D[1], hd + 180, nmOf(200)), F = gDest(E[0], E[1], hd + 90, nmOf(120)), S = gDest(F[0], F[1], hd + 90, nmOf(60));
    const wayPts = [A, B, C, D, E, F], osm = { elements: [{ type: 'way', id: 1, nodes: wayPts.map((_, i) => 100 + i), geometry: wayPts.map(q => ({ lat: q[0], lon: q[1] })), tags: { aeroway: 'taxiway' } },
      { type: 'node', id: 200, lat: S[0], lon: S[1], tags: { aeroway: 'parking_position', ref: 'B12' } }] };
    const taxiAt = async () => { faJumpTo(P.sRollEnd + 0.05); setFlyAlongSpeed(1); await frame(); await frame(); renderFlyHud(p, false);
      const cst = faState(flyAlong.s); return { ph: cst.ph, gs: cst.gs, phase: document.querySelector('#fly-hud .fh-phase').textContent, note: document.querySelector('#fly-hud [data-h="taxi"]').textContent }; };
    delete faTaxiNets[code]; fetchTimeout = async () => new Response(JSON.stringify(osm), { status: 200 });
    try { await faFetchTaxi(p.destAirport); } finally { fetchTimeout = realFetchT; }
    faTaxiAppend(P, p);
    const last = P.pts[P.pts.length - 1];
    taxi.osm = { ref: P.taxi.ref, sim: P.taxi.sim, endM: Math.round(gHav(last.lat, last.lon, S[0], S[1]) * 1852), ...(await taxiAt()) };
    { const cfg = faConfig(faState(flyAlong.s)); taxi.osm.flap = cfg.flap; taxi.osm.gear = cfg.gear; }   // flaps up, gear down while taxiing
    faJumpTo(P.total - 0.004); setFlyAlongSpeed(16);
    for (let i = 0; i < 60 && !flyAlong.landedAt; i++) await w(100);
    renderFlyHud(p, false);
    taxi.parked = { at: !!flyAlong.landedAt, gs: faState(flyAlong.s).gs, phase: document.querySelector('#fly-hud .fh-phase').textContent };
    faTaxiNets[code] = false; faTaxiAppend(P, p);
    taxi.sim = { sim: P.taxi.sim, len: +(P.total - P.sRollEnd).toFixed(2), ...(await taxiAt()) };
    flyAlong.landedAt = 0; flyAlong.calls = {};
    setFlyAlongSpeed(1);
    // weather (stubbed answers, no internet): cloud cover around the aircraft and wind at the airports
    const realFetch = fetchTimeout;
    fetchTimeout = async url => new Response(JSON.stringify(/wind_/.test(url) ? [{ current: { wind_speed_10m: 15, wind_direction_10m: 200 } }, { current: { wind_speed_10m: 18, wind_direction_10m: 90 } }]
      : Array.from({ length: 25 }, () => ({ current: { cloud_cover_low: 80, cloud_cover_mid: 20, cloud_cover_high: 50 } }))), { status: 200 });
    faJumpTo(P.sJ1 + 5); flyAlong.wxTried = 0; flyAlong.wxBusy = false;   // a request from the frame loop may still be pending
    try { await faFetchWx(p.lat, p.lon); await faFetchWind(p, p.num); } finally { fetchTimeout = realFetch; }
    renderFlyHud(p, false);
    const wx = { cover: flyAlong.wx ? faCloudCover(p.lat, p.lon).low : null, wind: flyAlong.wind && flyAlong.wind.dest.dir, note: document.querySelector('#fly-hud .fh-note').textContent };
    const focusedNow = focusedFlightNum;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.dispatchEvent(new Event('resize'));                   // a phone's address bar appears just as the map flies back
    for (let i = 0; i < 80 && (map.isEasing() || map.getPitch() > 0.5); i++) await w(150);
    const off = { focused: focusedNow, flying: isFlyingAlong(), pitch: Math.round(map.getPitch()), bearing: Math.round(map.getBearing()), hud: !!document.getElementById('fly-hud'), sat: !!map.getLayer('flyalong-sat'), terrain: !!map.terrain, elev: map.transform.elevation };
    clk.after = step(other());                                  // back to the game's own pace
    clearFlightSelection(); await w(300);
    return { clk, taxi, on, off, flat, rw, tko, ldg, wx, cams, drag, sun, tfc, liv, snd, sndOff: !faSnd.nodes, attractGone: typeof startAttract === 'undefined' && !document.getElementById('attract-caption') }; });
  check('Fly along', 'Kameraet kommer ned bag flyet: 3D-fly, instrumenter, satellit, virkelig tid', fa.on.flying && fa.on.pitch > 80 && fa.on.hud && fa.on.sat && fa.on.panelHidden && fa.on.model && fa.on.realTime, JSON.stringify(fa));
  check('Fly along', '3D-terræn er slået til, og uden vejrdata er skyerne mærket "simuleret"', fa.on.terrain && fa.on.simClouds, JSON.stringify(fa.on));
  check('Fly along', 'Selvtjek af jorden: virker terrænet, bliver det; tegnes jorden ikke (nogle telefoner), skiftes til fladt landskab og det står der', fa.flat.ok.bad === 0 && !fa.flat.ok.flat && fa.flat.ok.terrain
    && fa.flat.broken.flat && !fa.flat.broken.terrain && fa.flat.broken.saved && /fladt landskab/.test(fa.flat.broken.note), JSON.stringify(fa.flat));
  check('Fly along', 'Turen går fra en bane i afgangslufthavnen til en bane i destinationen', fa.rw.dep && fa.rw.arr && fa.rw.start && fa.rw.end, JSON.stringify(fa.rw));
  check('Fly along', 'Starten: flyet står på banen med hjulene nede', fa.tko.ph === 'roll' && fa.tko.onRunwayElev && fa.tko.gear === 1 && /bane|runway/i.test(fa.tko.phase), JSON.stringify(fa.tko));
  check('Fly along', 'Landing: touchdown på banen med hjul og flaps ude', fa.ldg.ph === 'rollout' && fa.ldg.gear === 1 && fa.ldg.flap > 0.3 && fa.ldg.onElev && /Touchdown/.test(fa.ldg.call || ''), JSON.stringify(fa.ldg));
  check('Fly along', 'Skyer og vind fra vejrdata (gemte svar) vises i instrumenterne', fa.wx.cover > 70 && fa.wx.wind === 90 && /vejrdata|weather/.test(fa.wx.note) && /200°\/15 kt/.test(fa.wx.note), JSON.stringify(fa.wx));
  check('Fly along', 'Fem kameraer (tast 1–5): kortets kamera står præcis hvor 3D-kameraet står', FA_OK(fa.cams), JSON.stringify(fa.cams));
  check('Fly along', 'Træk med musen giver frit kamera rundt om flyet (afslutter ikke)', fa.drag.view === 'free' && fa.drag.yaw !== 0 && fa.drag.flying, JSON.stringify(fa.drag));
  check('Fly along', 'Lyset følger den rigtige sol: dag, solnedgang og nat med bylys', fa.sun.day.day > 0.95 && fa.sun.day.night === 0 && fa.sun.day.lights === 0 && /dag \(sol 3[3-7]°\)/.test(fa.sun.day.note)
    && /solnedgang/.test(fa.sun.dusk.note) && fa.sun.night.night === 1 && fa.sun.night.lights > 0.8 && fa.sun.night.bright < 0.3 && /nat/.test(fa.sun.night.note), JSON.stringify(fa.sun));
  check('Fly along', 'Andre fly fra spillet inden for 50 NM vises med mærke og tælles', fa.tfc.listed && fa.tfc.tag && / (2\.9|3\.0|3\.1) NM/.test(fa.tfc.tag) && /\+0\d\d$/.test(fa.tfc.tag) && /fly i nærheden/.test(fa.tfc.note), JSON.stringify(fa.tfc));
  check('Fly along', 'Hver flyvning har sin egen bemaling; fragtfly i fragtfarver', fa.liv.kinds >= 6 && fa.liv.cargo === 'Cargo' && !!fa.liv.own, JSON.stringify(fa.liv));
  check('Fly along', '3D-modellen er flyets egen type (ikke kun kategorien)', fa.liv.model.split(':')[1].replace(/F$/, '') === fa.liv.code, JSON.stringify(fa.liv));
  // every aircraft type of the game has its own 3D model at its real size; E-jets with engines under the wing, 747 hump, A380 double deck; icons to match
  const mdl = await pg.evaluate(() => {
    const keys = [];
    Object.entries(AC_CATS).forEach(([cat, c]) => c.types.forEach(([code]) => keys.push([cat, code, false])));
    Object.entries(FREIGHTERS).forEach(([cat, l]) => l.forEach(([code]) => keys.push([cat, code, true])));
    const bad = [];
    keys.forEach(([cat, code, cargo]) => {
      const k = FA3D.modelKey({ cat, code, cargo }), st = FA3D.stats(k), T = FA3D.TYPES[code + (cargo ? 'F' : '')] || FA3D.TYPES[code];
      if (!T || st.verts >= 65536 || Math.abs(st.L - T.L) > 0.01 || Math.abs(st.span - T.span) > 0.01 || Math.abs(st.meshSpan / T.span - 1) > 0.02 || !st.cockpitOk) bad.push(k);
    });
    const sh = k => FA3D.shapeOf(k), dOf = svg => (svg.match(/d="([^"]+)"/) || [])[1];
    const p = Object.values(activePlaneMarkers)[0];
    return { n: keys.length, bad, ejet: ['rj:E190', 'rj:E75L'].every(k => Array.isArray(sh(k).eng) && !sh(k).tt), crj: sh('rj:CRJ9').eng === 'rear',
      hump: sh('quad:B744').hump > 0 && sh('quad:B748F').hump < sh('quad:B748').hump, a380: !!sh('quad:A388').deck2,
      icons: acIcon({ cat: 'rj', code: 'E190' }).svg !== acIcon({ cat: 'rj', code: 'CRJ9' }).svg && acIcon({ cat: 'quad', code: 'A388' }).svg !== acIcon({ cat: 'quad', code: 'B744' }).svg && acIcon({ cat: 'narrow', code: 'A320' }).svg === AC_CATS.narrow.svg,
      mapIcon: !!p && p.el.querySelector('.plane-icon path').getAttribute('d') === dOf(acIcon(p.ac).svg),
      // freighters: cargo livery without cabin windows, a main-deck cargo door, and the 747F's nose door
      cargo: Object.entries(FREIGHTERS).every(([cat, l]) => l.every(([code]) => { const st = FA3D.stats(FA3D.modelKey({ cat, code, cargo: true })); return st.cargoDoor && st.noseDoor === /^B74/.test(code); }))
        && FA3D.livery(7, true).cargo === true && !FA3D.livery(7, false).cargo && !FA3D.stats('narrow:A320').cargoDoor };
  });
  check('3D-fly', `Alle ${mdl.n} flytyper har egen 3D-model i rigtig størrelse (spændvidde ±2 %) med cockpitruder foran på næsen`, mdl.n >= 26 && !mdl.bad.length, JSON.stringify(mdl));
  check('3D-fly', 'Embraer med motorer under vingen, CRJ bagpå; 747 med pukkel (kort på fragtfly), A380 med to dæk; ikoner passer', mdl.ejet && mdl.crj && mdl.hump && mdl.a380 && mdl.icons && mdl.mapIcon, JSON.stringify(mdl));
  check('3D-fly', 'Fragtfly har fragt-bemaling uden vinduer, stor lastedør i siden og næsedør på 747F', mdl.cargo, JSON.stringify(mdl));
  // the same aircraft as a glTF 2.0 asset (for the coming CesiumJS Fly along, see lab/cesium.html): valid buffers, size within 10 % (the wings are ~7 % too wide today – step 4 rebuilds the models), gear as its own node
  const gltf = await pg.evaluate(() => {
    const g = faGltf('narrow:A20N', FA3D.LIVERIES[1]), bin = atob(g.buffers[0].uri.split(',')[1]), A = g.accessors, n = A[0].count;
    const views = g.bufferViews.every(v => v.byteOffset % 4 === 0 && v.byteOffset + v.byteLength <= g.buffers[0].byteLength);
    const u8 = Uint8Array.from(bin, c => c.charCodeAt(0)), idx = [3, 4].map(i => new Uint16Array(u8.buffer, g.bufferViews[i].byteOffset, A[i].count));
    return { v: g.asset.version, len: bin.length === g.buffers[0].byteLength, views, counts: A[1].count === n && A[2].count === n,
      idxOk: idx.every(a => a.length > 0 && a.length % 3 === 0 && Math.max(...a) < n), span: +(A[0].max[0] - A[0].min[0]).toFixed(1), L: +(A[0].max[1] - A[0].min[1]).toFixed(1),
      nodes: g.nodes.map(x => x.name).join(','), gearDrop: g.extras.gearDrop, tail: g.extras && Array.isArray(g.extras.cockpit) };
  });
  check('3D-fly', 'Flyet kan gemmes som glTF 2.0 (gyldige buffere, spændvidde ±2 %, længde ±5 %, hjul som egen del)', gltf.v === '2.0' && gltf.len && gltf.views && gltf.counts && gltf.idxOk && Math.abs(gltf.span / 35.8 - 1) < 0.02 && Math.abs(gltf.L / 37.6 - 1) < 0.05 && gltf.nodes === 'airframe,gear' && gltf.gearDrop > 1 && gltf.tail, JSON.stringify(gltf));
  check('Fly along', 'Motorlyd kører, kan slås fra på flyets lyd-knap og følger appens lyd-knap (stopper ved afslut)', fa.snd.graph && fa.snd.on && fa.snd.icon === 'volume_up' && !fa.snd.mutedOn && fa.snd.mutedIcon === 'volume_off' && fa.snd.back && fa.snd.btnOff && fa.snd.btnOn && fa.sndOff, JSON.stringify(fa.snd));
  check('Fly along', 'Hele spillet går i medflyvningens tid (1×/16× virkelig tid) og normalt tempo igen bagefter', Math.abs(fa.clk.x1 / fa.clk.real - 1) < 0.01 && Math.abs(fa.clk.x16 / fa.clk.real - 16) < 0.1 && fa.clk.own && Math.abs(fa.clk.after - 1) < 0.01, JSON.stringify(fa.clk));
  check('Fly along', 'Efter landing taxier flyet ad taxiveje (OpenStreetMap, gemt svar) til en stand og parkerer', fa.taxi.osm.ref === 'B12' && !fa.taxi.osm.sim && fa.taxi.osm.endM < 5 && /Taxi til stand B12/.test(fa.taxi.osm.phase) && /OpenStreetMap/.test(fa.taxi.osm.note) && fa.taxi.osm.flap === 0 && fa.taxi.osm.gear === 1 && fa.taxi.osm.gs <= 16 && /Parkeret · stand B12/.test(fa.taxi.parked.phase) && fa.taxi.parked.gs <= 3, JSON.stringify(fa.taxi));
  check('Fly along', 'Uden taxivejsdata: simuleret taxi til standplads, mærket "simuleret"', fa.taxi.sim.sim && fa.taxi.sim.len > 0.1 && /simuleret/.test(fa.taxi.sim.note) && /Taxi til stand/.test(fa.taxi.sim.phase), JSON.stringify(fa.taxi.sim));
  check('Fly along', 'Esc bringer det normale kort tilbage (uden terræn, i jordhøjde, lige ovenfra med nord op – også når vinduet skifter størrelse)', !fa.off.flying && !fa.off.hud && !fa.off.sat && !fa.off.terrain && fa.off.elev === 0 && fa.off.pitch === 0 && fa.off.bearing === 0, JSON.stringify(fa.off));
  // taxi out: a new flight waits at the gate, taxis from a stand to its runway and takes off along it – on the map and in Fly along
  const to = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const free = []; for (let n = 1; n <= maxNumber; n++) if (!drawnNumbers.includes(n)) free.push(n);
    const box = q => q.el.querySelector('.plane-info-box').innerText;
    // 1) no taxiway data (the tests have no internet): a simulated route, labelled so
    finalize(free[0]); const p = activePlaneMarkers[free[0]];
    const sim = { wait: p.taxiOut && p.taxiOut.state === 'wait' && p.el.classList.contains('taxi-wait') };
    for (let i = 0; i < 120 && p.taxiOut.state === 'wait'; i++) await w(100);
    await w(400);
    const T = p.taxiOut, rw = T.rw, lu = gDest(rw.thr[0], rw.thr[1], rw.hdg, TAXI_LINEUP_M / 1852), last = T.pts[T.pts.length - 1];
    Object.assign(sim, { state: T.state, sim: T.sim, shown: !p.el.classList.contains('taxi-wait'), box: box(p), nm: p.flownDistNm, line: !!taxiOutFeature(p) && !!map.getLayer('layer-flight-taxi'),
      fromStandM: Math.round(gHav(T.pts[0][0], T.pts[0][1], rw.thr[0], rw.thr[1]) * 1852), lineUpM: Math.round(gHav(last[0], last[1], lu[0], lu[1]) * 1852) });
    selectFlightFromLog(p.num); await w(300); updateFlightFocus();
    sim.panel = document.querySelector('#flight-focus [data-ff="status"]').textContent;
    clearFlightSelection(); await w(200);
    T.done = T.len - 0.001; for (let i = 0; i < 30 && T.state !== 'done'; i++) await w(50);
    const b1 = planeRoutePos(p, 1), r6 = planeRoutePos(p, 6), q6 = routePosAt(p.route, 6);
    Object.assign(sim, { after: T.state, rollHdg: Math.round(Math.abs(faAngle(gBearing(lu[0], lu[1], b1[1], b1[0]) - rw.hdg))), onRoute: gHav(r6[1], r6[0], q6[1], q6[0]) < 0.01 });
    // 2) taxiways and stands from OpenStreetMap (a stored answer built around the departure runway)
    const realFetchT = fetchTimeout, osmFor = r => {
      const side = 1, H = gDest(r.thr[0], r.thr[1], r.hdg + 90 * side, 150 / 1852), M = gDest(H[0], H[1], r.hdg, 400 / 1852), A = gDest(H[0], H[1], r.hdg, 800 / 1852);
      const B = gDest(H[0], H[1], r.hdg, 600 / 1852), C = gDest(A[0], A[1], r.hdg + 90 * side, 100 / 1852), D = gDest(A[0], A[1], r.hdg + 90 * side, 200 / 1852), S = gDest(D[0], D[1], r.hdg + 90 * side, 50 / 1852);
      const wp = [H, M, B, A, C, D];
      return { elements: [{ type: 'way', id: 9, nodes: wp.map((_, i) => 900 + i), geometry: wp.map(q => ({ lat: q[0], lon: q[1] })), tags: { aeroway: 'taxiway' } },
        { type: 'node', id: 990, lat: S[0], lon: S[1], tags: { aeroway: 'parking_position', ref: 'A7' } }], S, M };
    };
    let osm = null;
    fetchTimeout = async () => { const q = activePlaneMarkers[free[1]]; osm = osmFor(q.taxiOut.rw); return new Response(JSON.stringify({ elements: osm.elements }), { status: 200 }); };
    let p2;
    try {
      finalize(free[1]); p2 = activePlaneMarkers[free[1]];
      const code = p2.depAirport.code, n = faTaxiNets[code];
      if (n && typeof n.then === 'function') await n;
      else { delete taxiQ.failed[code]; osm = osmFor(p2.taxiOut.rw); faTaxiNets[code] = faTaxiNet({ elements: osm.elements }); }
    } finally { fetchTimeout = realFetchT; }
    for (let i = 0; i < 120 && p2.taxiOut.state === 'wait'; i++) await w(100);
    const T2 = p2.taxiOut, viaM = T2.pts.some(q => gHav(q[0], q[1], osm.M[0], osm.M[1]) * 1852 < 8);
    const real = { state: T2.state, sim: T2.sim, ref: T2.ref, standM: Math.round(gHav(T2.pts[0][0], T2.pts[0][1], osm.S[0], osm.S[1]) * 1852), viaM, label: taxiOutLabel(p2) };
    // 3) fly along while it taxis: the same route, the game's aircraft is where the fly-along is
    T2.done = Math.min(T2.done, 0.05); startFlyAlong(p2.num);
    for (let i = 0; i < 60 && (!isFlyingAlong() || flyAlong.entering); i++) await w(150);
    const P = flyAlong.path; let st = faState(flyAlong.s);
    renderFlyHud(p2, false);
    const fa = { ph: st.ph, sameS: Math.abs(flyAlong.s - T2.done) < 0.05, sRoll: Math.abs(P.sRoll - T2.len) < 0.01, gs: st.gs, gear: flyAlong.gear, flap: +flyAlong.flap.toFixed(2),
      phase: document.querySelector('#fly-hud .fh-phase').textContent, note: document.querySelector('#fly-hud [data-h="taxi"]').textContent };
    faJumpTo(P.sRoll * 0.6); animateActivePlanes(lastAnimTime + 16);
    const g = faPathAt(P, flyAlong.s); fa.gameM = Math.round(gHav(p2.lat, p2.lon, g.lat, g.lon) * 1852);
    faJumpTo(P.sRoll + 0.02); animateActivePlanes(lastAnimTime + 16);
    fa.takeoff = { ph: faState(flyAlong.s).ph, state: T2.state };
    stopFlyAlong(true); for (let i = 0; i < 60 && map.isEasing(); i++) await w(100);
    clearFlightSelection(); await w(200);
    removeNumber(free[1]); removeNumber(free[0]);                // the later tests count the flights
    return { sim, real, fa }; });
  check('Taxi', 'Nyt fly venter ved gaten og taxier fra en standplads ud til banen (uden data: simuleret, mærket SIM/simuleret)', to.sim.wait && to.sim.state === 'taxi' && to.sim.sim && to.sim.shown && to.sim.nm === 0 && to.sim.fromStandM > 150 && to.sim.lineUpM < 3
    && /TAXI \w+ SIM/.test(to.sim.box) && /Taxi til bane .*simuleret/.test(to.sim.panel) && to.sim.line, JSON.stringify(to.sim));
  check('Taxi', 'Efter taxien starter flyet ad banen og glider ind på ruten', to.sim.after === 'done' && to.sim.rollHdg <= 2 && to.sim.onRoute, JSON.stringify(to.sim));
  check('Taxi', 'Taxiveje og standpladser fra OpenStreetMap (gemt svar): fra stand A7 via taxivejen', to.real.state === 'taxi' && !to.real.sim && to.real.ref === 'A7' && to.real.standM < 3 && to.real.viaM && /stand A7/.test(to.real.label) && !/simuleret/.test(to.real.label), JSON.stringify(to.real));
  check('Taxi', 'Flyv med flyet under taxien: samme rute, hjul nede, flaps til start, og kortets fly følger med', to.fa.ph === 'taxiout' && to.fa.sameS && to.fa.sRoll && to.fa.gs <= 16 && to.fa.gear === 1 && to.fa.flap > 0.1
    && /Taxi til bane/.test(to.fa.phase) && /OpenStreetMap/.test(to.fa.note) && to.fa.gameM < 15 && to.fa.takeoff.ph === 'roll' && to.fa.takeoff.state === 'done', JSON.stringify(to.fa));
  // Exit while airborne: back to the map view from before, following the aircraft as usual
  const fx = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total - q.flownDistNm > 200).sort((a, b) => b.route.total - a.route.total)[0];
    selectFlightFromLog(p.num); for (let i = 0; i < 40 && trackedFlightNum !== p.num; i++) await w(150);
    const before = { tracked: trackedFlightNum === p.num, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    document.querySelector('#flight-focus .ff-flyalong').click();
    for (let i = 0; i < 40 && (!isFlyingAlong() || flyAlong.entering); i++) await w(150);
    const during = { flying: isFlyingAlong(), tracked: trackedFlightNum };
    document.querySelector('#fly-hud .fh-exit').click();
    for (let i = 0; i < 40 && map.isEasing(); i++) await w(150);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    const pt = map.project([p.lon, p.lat]), pad = map.getPadding(), cvs = map.getCanvas();
    const r = { before, during, tracked: trackedFlightNum === p.num, landed: p.landed, panel: focusedFlightNum === p.num, follow: /Følger|Following/.test(document.querySelector('#flight-focus').textContent),
      sameView: Math.abs(map.getZoom() - before.zoom) < 0.05 && Math.abs(map.getPitch() - before.pitch) < 0.5 && Math.abs(map.getBearing() - before.bearing) < 0.5,
      offCentre: Math.round(Math.hypot(pt.x - (pad.left + (cvs.clientWidth - pad.left - pad.right) / 2), pt.y - (pad.top + (cvs.clientHeight - pad.top - pad.bottom) / 2))) };
    clearFlightSelection(); await w(300); return r; });
  check('Fly along', 'Afslut: kortet følger flyet igen som før (samme zoom og vinkel, flyet i midten, flypanelet åbent)', fx.before.tracked && fx.during.flying && fx.tracked && fx.panel && fx.follow && fx.sameView && fx.offCentre < 30, JSON.stringify(fx));
  // Fly along: planned route and flown track (ground + navigation display), and ACARS to and from the aircraft
  const ra = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const until = async (f, ms = 8000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await w(100); return f(); };
    const realFetch = fetchTimeout, delay0 = ACARS_DELAY; ACARS_DELAY = 300;
    fetchTimeout = async (url, ...a) => /api\.met\.no.*metar/.test(url) ? new Response(new URL(url).searchParams.get('icao') + ' 042120Z 24012KT 9999 FEW030 08/03 Q1012=\n', { status: 200 }) : realFetch(url, ...a);
    try {
      // cross-track: 10 NM to the right / left of a planned leg
      const pl = [[10, 55], [12, 55]], R10 = gDest(55, 11, 90 + 90, 10), L10 = gDest(55, 11, 90 - 90, 10);
      const xtk = { right: +faXtk(R10[0], R10[1], pl).toFixed(1), left: +faXtk(L10[0], L10[1], pl).toFixed(1), on: +faXtk(55, 11, pl).toFixed(2) };
      const p = Object.values(activePlaneMarkers).filter(q => !q.landed && q.route.total - q.flownDistNm > 300).sort((a, b) => b.route.total - a.route.total)[0];
      selectFlightFromLog(p.num); await w(300);
      toggleAcarsPanel(true); const pin = document.querySelector('#flight-focus .aw-send input'); pin.value = 'From the panel'; document.querySelector('#flight-focus .aw-send').requestSubmit();
      await until(() => (acarsLog[p.num] || []).some(m => !m.up && m.text === 'ROGER')); toggleAcarsPanel(false);
      startFlyAlong(p.num);
      await until(() => isFlyingAlong() && !flyAlong.entering);
      faJumpTo(faSForNm(flyAlong.path, p.route.total * 0.4)); await w(1500);
      const src = map.getSource('flyalong-route'), feats = src && src._data && (src._data.geojson || src._data).features || [];   // MapLibre 5.24 keeps the data under .geojson
      const cv = document.querySelector('#fly-hud [data-h="nd"]'), px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let lit = 0; for (let k = 3; k < px.length; k += 16) if (px[k] > 0) lit++;
      const route = { layers: !!map.getLayer('flyalong-planned') && !!map.getLayer('flyalong-flown'), planned: (feats.find(f => f.properties.k === 'planned') || { geometry: { coordinates: [] } }).geometry.coordinates.length === p.route.planned.length,
        flown: (feats.find(f => f.properties.k === 'flown') || { geometry: { coordinates: [] } }).geometry.coordinates.length > 10, nd: lit > 50,
        status: document.querySelector('#fly-hud [data-h="xtkS"]').textContent, range: document.querySelector('#fly-hud [data-h="ndR"]').textContent };
      // instruments in simulator style: air data, engines, fuel, flaps/gear, selected altitude and altimeter setting (QNH from the stubbed METAR)
      const H = k => (document.querySelector(`#fly-hud [data-h="${k}"]`) || {}).textContent || '';
      const inst = () => ({ ias: +H('spd'), tas: +H('tas'), gs: +H('gs'), mach: H('mach'), n1: parseFloat(H('n1')), fuel: parseInt(H('fuelP')), fuelT: H('fuel'), sel: H('sel'), baro: H('baro'),
        alt: +H('alt'), flap: H('flap'), gear: document.querySelectorAll('#fly-hud [data-h="gearL"] i.dn').length, crs: H('crs'), hdg: H('hdg'), band: !!document.querySelector('#fly-hud [data-h="band"] i.g') });
      const s0 = flyAlong.s; await w(600);
      const cruise = inst();
      const P0 = flyAlong.path; faJumpTo(P0.sTouch - 1.5); await until(() => Math.abs(flyAlong.n1 - faN1Target(faState(flyAlong.s))) < 0.5, 8000); await w(300);
      const appr = inst();
      // the shadow on the ground: shown by day close to the runway, not at height
      let best = -90; for (let m = 0; m < 1440; m += 10) { const t = Date.now() + m * 60000, sa = faState(flyAlong.s), el = sunAltitude(sa.lat, sa.lon, sunPosition(new Date(t))); if (el > best) { best = el; flyAlong.timeOverride = t; } }
      const tot0 = p.totalDistNm; p.totalDistNm = Infinity;          // just above the runway, without the game landing the flight
      faJumpTo(P0.sTouch - 0.15); await w(400); const shadowLow = FA3D.shadow;
      faJumpTo(s0); await w(600); const shadowHigh = FA3D.shadow; flyAlong.timeOverride = null; p.totalDistNm = tot0;
      const scenery = { roads: !!map.getLayer('flyalong-roads'), buildings: (map.getLayer('flyalong-buildings') || {}).type === 'fill-extrusion', water: !!map.getLayer('flyalong-water'),
        src: (map.getSource('flyalong-omt') || {}).type, zoom: map.getSource('flyalong-sat').maxzoom, credit: /OpenFreeMap/.test((document.querySelector('.fa-credit') || {}).textContent || '') };
      // more detail: cumulus clouds built from many puffs (flat base, dome on top), water with ripples and sun glint, the shadow, place names
      const cells = li => Array.from({ length: 12 }, (_, i) => FA3D.cloudCell(li, i, 4, 90)).sort((a, b) => b.length - a.length)[0];
      const cu = cells(0), ci = cells(2), baseZ = Math.min(...cu.map(q => q.z));
      const clouds = { n: cu.length, flatBase: cu.filter(q => q.tex === 3).length, top: Math.max(...cu.map(q => q.z)) - baseZ, size: Math.max(...cu.map(q => q.s)),
        lowestFlat: cu.filter(q => q.z - baseZ < 60).every(q => q.tex === 3), cirrus: ci.length > 0 && ci.every(q => q.tex === FA3D.TX.cirrus) };
      const realQ = map.queryRenderedFeatures, realP0 = map.project, stG = faState(flyAlong.s);
      map.project = () => ({ x: 200, y: 300 }); map.queryRenderedFeatures = () => [{}]; flyAlong.glintAt = 0; const glintSea = faGlintCheck(stG, { el: 30, az: flyAlong.camBrg }, performance.now());
      flyAlong.glintAt = 0; const glintHigh = faGlintCheck(stG, { el: 85, az: flyAlong.camBrg }, performance.now());
      map.queryRenderedFeatures = () => []; flyAlong.glintAt = 0; const glintLand = faGlintCheck(stG, { el: 30, az: flyAlong.camBrg }, performance.now());
      map.queryRenderedFeatures = realQ; map.project = realP0; flyAlong.glintAt = performance.now() + 1e6;
      const water = { layers: !!map.getLayer('flyalong-water') && !!map.getLayer('flyalong-waves') && map.hasImage('fa-waves'), glintSea, glintHigh, glintLand };
      // place names: the most important ahead of the aircraft, near enough for the height; none behind, none of an unknown kind, no duplicates
      const ahead = (brg, nm) => { const g = gDest(stG.lat, stG.lon, flyAlong.camBrg + brg, nm); return { lat: g[0], lon: g[1] }; };
      const pf = [{ kind: 'town', name: 'Testby', ...ahead(5, 3) }, { kind: 'town', name: 'Testby', ...ahead(6, 3.1) }, { kind: 'village', name: 'Lille Testrup', ...ahead(-20, 2) },
        { kind: 'island', name: 'Testø', ...ahead(170, 2) }, { kind: 'hamlet', name: 'Gård', ...ahead(0, 1) }, { kind: 'city', name: 'Fjernby', ...ahead(0, 500) }];
      const picked = faPoiPick(pf, { ...stG, altFt: 3000 }, flyAlong.camBrg, 6).map(o => o.name);
      flyAlong.poi = faPoiPick(pf, { ...stG, altFt: 3000 }, flyAlong.camBrg, 6); flyAlong.poiAt = performance.now() + 1e6;
      const realP = map.project; map.project = () => ({ x: 400, y: 400 }); faPoiLabels(stG, performance.now()); map.project = realP;
      const poiEl = document.querySelector('#fly-hud .fh-poi > div'), poi = { picked, label: poiEl ? poiEl.textContent : '' };
      flyAlong.poi = []; flyAlong.poiAt = 0;
      // ACARS: position report, weather, free text; answers marked simulated; a dot on the button for news while the panel is closed
      document.querySelector('#fly-hud .fh-acars-btn').click();
      const log = () => acarsLog[p.num] || [];
      const open = getComputedStyle(document.querySelector('#fly-hud .fh-acars')).display !== 'none';
      document.querySelector('#fly-hud .aw-quick button:nth-child(1)').click();
      await until(() => log().some(m => !m.up && /^POS /.test(m.text)));
      document.querySelector('#fly-hud .aw-quick button:nth-child(2)').click();
      await until(() => log().some(m => !m.up && /^ROGER WX/.test(m.text)));
      // the panel's message already got a ROGER: wait for the answer to this one (the second ROGER)
      const rogers = () => log().filter(m => !m.up && m.text === 'ROGER').length, r0 = rogers();
      const inp = document.querySelector('#fly-hud .aw-send input'); inp.value = 'Hello OCC'; document.querySelector('#fly-hud .aw-send').requestSubmit();
      await until(() => rogers() > r0);
      const shown = document.querySelector('#fly-hud .aw-log').textContent;
      toggleFlyAcars(false); const posN = () => log().filter(m => !m.up && /^POS /.test(m.text)).length, pos0 = posN();
      acarsSend(p.num, 'pos'); await until(() => posN() > pos0);   // wait for this report's answer (the flight may have had reports before)
      const badge = document.querySelector('#fly-hud .fh-acars-btn').classList.contains('new');
      const badgeInfo = `len ${log().length} seen ${acarsSeen[p.num]} open ${flyAlong.acarsOpen} panel ${acarsPanelOpen}`;
      const acarsR = { open, pos: (log().find(m => /^POS /.test(m.text)) || {}).text, metar: (log().find(m => m.up && /^METAR /.test(m.text)) || {}).text,
        text: log().some(m => m.up && m.text === 'HELLO OCC'), fromPanel: /FROM THE PANEL/.test(shown), sim: log().filter(m => !m.up).every(m => m.sim) && /simuleret/.test(shown), shown: /HELLO OCC/.test(shown) && /ROGER/.test(shown), badge, badgeInfo };
      // divert by ACARS while flying along: the fly-along turns to the new destination from where it is
      toggleFlyAcars(true);
      const st0 = faState(flyAlong.s), from = p.destAirport.code;
      document.querySelector('#fly-hud .aw-div button').click(); const to = acars[p.num] && acars[p.num].code;
      document.querySelector('#fly-hud .aw-div button.yes').click();
      await until(() => p.destAirport.code === to && log().some(m => /^WILCO DIVERTING/.test(m.text)));
      const st1 = faState(flyAlong.s);
      const div = { from, to, dest: p.destAirport.code, flying: isFlyingAlong(), jumpNm: +gHav(st0.lat, st0.lon, st1.lat, st1.lon).toFixed(2), pathTot: Math.abs(flyAlong.path.tot - p.route.total) < 0.01,
        hud: document.querySelector('#fly-hud .fh-id span').textContent.includes(to), up: log().some(m => m.up && m.text.startsWith('DIVERT ' + to)) };
      stopFlyAlong(true); await w(300);
      scenery.gone = !map.getLayer('flyalong-roads') && !map.getLayer('flyalong-buildings') && !map.getSource('flyalong-omt');
      toggleAcarsPanel(true); const panel = (document.querySelector('#flight-focus [data-ff="acars"]') || {}).textContent || ''; toggleAcarsPanel(false);
      clearFlightSelection(); await w(300);
      return { xtk, route, acars: acarsR, div, panel: /WILCO/.test(panel) && /HELLO OCC/.test(panel) && /FROM THE PANEL/.test(panel), inst: { cruise, appr }, scenery, clouds, water, poi, shadow: { low: +shadowLow.toFixed(2), high: shadowHigh, sun: Math.round(best) } };
    } finally { fetchTimeout = realFetch; ACARS_DELAY = delay0; } });
  check('Fly along', 'Afvigelse fra planlagt rute måles rigtigt (10 NM højre/venstre)', Math.abs(ra.xtk.right - 10) < 0.2 && Math.abs(ra.xtk.left + 10) < 0.2 && ra.xtk.on < 0.05, JSON.stringify(ra.xtk));
  check('Fly along', 'Planlagt rute og fløjet spor på jorden og på navigationsskærmen, med "på ruten"/"afviger"', ra.route.layers && ra.route.planned && ra.route.flown && ra.route.nd && /På ruten|Afviger \d/.test(ra.route.status) && /\d+ NM/.test(ra.route.range), JSON.stringify(ra.route));
  check('Fly along', 'ACARS i flyv med flyet: positionsrapport, METAR, fri tekst; svar mærket simuleret; prik ved ny besked; samme samtale som i flypanelet', ra.acars.open && /^POS [NS]\d\d°\d\d' [EW]\d{3}°\d\d' (FL\d{3}|\d+ FT) GS \d+ KT ETA [A-Z]{4} \d\d:\d\dZ/.test(ra.acars.pos || '') && /^METAR [A-Z]{4} 042120Z/.test(ra.acars.metar || '') && ra.acars.text && ra.acars.fromPanel && ra.acars.sim && ra.acars.shown && ra.acars.badge, JSON.stringify({ ...ra.acars, pos: undefined, metar: undefined }) + ' ' + ra.acars.pos + ' | ' + ra.acars.metar);
  check('Fly along', 'ACARS: en ny besked giver prik, også når loggen er fuld (60 beskeder)', await pg.evaluate(() => { const n = 'acars-full-test';
    acarsLog[n] = Array.from({ length: 60 }, (_, i) => ({ t: Date.now(), up: false, text: 'M' + i })); acarsSeen[n] = 60;
    acarsAdd(n, false, 'NEW'); const ok = acarsLog[n].length === 60 && acarsUnread(n); delete acarsLog[n]; delete acarsSeen[n]; return ok; }));
  check('Fly along', 'Omdirigering via ACARS under flyv med flyet: flyet drejer mod den nye lufthavn uden at hoppe; hele samtalen også i flypanelet', ra.div.dest === ra.div.to && ra.div.to !== ra.div.from && ra.div.flying && ra.div.jumpNm < 1.5 && ra.div.pathTot && ra.div.hud && ra.div.up && ra.panel, JSON.stringify(ra.div));
  check('Fly along', 'Man kan ikke springe til start eller landing (flyet flyver sin egen tur)', fa.on.noJump, JSON.stringify(fa.on));
  { const c = ra.inst.cruise, a = ra.inst.appr;
    check('Fly along', 'Instrumenter i marchhøjde: fart (IAS under TAS, Mach), farvebånd, motor ~83 %, brændstof, valgt højde FL, STD, hjul oppe', c.alt > 25000 && c.ias > 180 && c.ias < c.tas * 0.8 && c.tas === c.gs && /^M \.\d\d$/.test(c.mach) && c.band
      && c.n1 > 80 && c.n1 < 86 && c.fuel > 5 && c.fuel <= 97 && /\d/.test(c.fuelT) && /^FL\d{3}$/.test(c.sel) && c.baro === 'STD' && c.gear === 0 && c.flap === 'UP' && /^\d{3}$/.test(c.crs) && /^\d{3}$/.test(c.hdg), JSON.stringify(c));
    check('Fly along', 'Instrumenter på finalen: hjul nede, fuld flaps, motor ~58 %, mindre brændstof, QNH fra METAR, indflyvningshøjde valgt', a.gear === 3 && a.flap === 'FULL' && Math.abs(a.n1 - 58) < 1
      && a.fuel < c.fuel && a.baro === 'QNH 1012' && /^\d{4,5}$/.test(a.sel) && +a.sel < 10000 && Math.abs(a.ias - a.tas) < 15 && a.mach === '', JSON.stringify(a)); }
  check('Fly along', 'Cumulus-skyer af mange klumper: flad, mørkere bund og en kuppel ovenpå; cirrus som tynde striber', ra.clouds.n >= 12 && ra.clouds.flatBase >= 2 && ra.clouds.lowestFlat && ra.clouds.top > ra.clouds.size * 0.4 && ra.clouds.cirrus, JSON.stringify(ra.clouds));
  check('Fly along', 'Vand med bølgemønster og solglimt kun når solens spejling rammer vand (ikke over land eller med solen højt)', ra.water.layers && ra.water.glintSea && !ra.water.glintHigh && !ra.water.glintLand, JSON.stringify(ra.water));
  check('Fly along', 'Flyets skygge på jorden om dagen tæt ved banen, ikke i marchhøjde', ra.shadow.sun < 5 || (ra.shadow.low > 0.2 && ra.shadow.high === 0), JSON.stringify(ra.shadow));
  check('Fly along', 'Stednavne med afstand: de vigtigste foran flyet, ingen bagud, for langt væk eller dobbelt', JSON.stringify(ra.poi.picked) === JSON.stringify(['Testby', 'Lille Testrup']) && /^Testby\d\.\d\dNM$/.test(ra.poi.label), JSON.stringify(ra.poi));
  check('Fly along', 'Landskab som i en flysimulator: veje, 3D-bygninger og vand (OpenFreeMap) på skarpere satellitbilleder, krediteret og fjernet igen', ra.scenery.roads && ra.scenery.buildings && ra.scenery.water && ra.scenery.src === 'vector' && ra.scenery.zoom === 18 && ra.scenery.credit && ra.scenery.gone, JSON.stringify(ra.scenery));
  check('Opsætning', 'Attract mode er fjernet', fa.attractGone);
  check('Fly', 'Fravælg lukker og zoomer ud', fl.closed && fl.zoom === '4.5', fl.zoom);
  const planeBox = await pg.evaluate(() => { const p = Object.values(activePlaneMarkers)[0]; map.jumpTo({ center: [p.lon, p.lat], zoom: 4 }); return p.num; });
  await pg.evaluate(() => document.querySelectorAll('.content-wrapper > .window').forEach(w => w.style.display = 'none')); await sleep(800);
  const box = await pg.evaluate(n => { const r = document.querySelector('#plane-obj-' + n + ' .plane-rotator').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, planeBox);
  await pg.mouse.click(box.x, box.y); await sleep(1200);
  check('Fly', 'Klik på fly på kortet vælger det', await pg.evaluate(n => focusedFlightNum === n, planeBox));
  await pg.evaluate(() => clearFlightSelection()); await sleep(600);
  // a newly launched aircraft sits on its airport and moves fast: a press on it that ends beside it (on the airport)
  // selects the aircraft, without the airport card or the airport's hover label
  const place = () => pg.evaluate(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const q = Object.values(activePlaneMarkers).find(x => !x.landed && x.route);
    if (!window._pressSave) window._pressSave = { nmps: q.nmps, nm: q.flownDistNm };
    q.nmps = 1e-9; q.flownDistNm = 0.01;
    map.jumpTo({ center: [q.depAirport.lon, q.depAirport.lat], zoom: 8, pitch: 0, bearing: 0 });
    for (let i = 0; i < 60 && !(map.loaded() && !map.isMoving()); i++) await w(100);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await w(200);
    const r = q.el.querySelector('.plane-rotator').getBoundingClientRect(), pt = map.project([q.depAirport.lon, q.depAirport.lat]), cr = map.getCanvas().getBoundingClientRect();
    return { num: q.num, plane: { x: r.x + r.width / 2, y: r.y + r.height / 2 }, ap: { x: cr.left + pt.x, y: cr.top + pt.y } };
  });
  let press = await place();
  const apUnder = () => pg.evaluate(a => { const cr = map.getCanvas().getBoundingClientRect(); return map.queryRenderedFeatures([a.x - cr.left, a.y - cr.top], { layers: ['layer-occ-airport-hit'] }).length > 0; }, press.ap);
  const moveAway = () => pg.evaluate(([n, p]) => { activePlaneMarkers[n].flownDistNm = 12;   // wait until the marker has actually left the press point
    return new Promise(r => { const t0 = performance.now(), tick = () => { const e = document.elementFromPoint(p.x, p.y); if ((!e || !e.closest('.radar-plane')) || performance.now() - t0 > 4000) r(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); }, [press.num, press.plane]);
  const pr = { apUnder: await apUnder() };
  await pg.mouse.move(press.plane.x, press.plane.y); await sleep(250);
  pr.hoverTip = await pg.evaluate(() => !!document.querySelector('.ap-tip'));
  await pg.mouse.down(); await moveAway();
  pr.stillOverAirport = await apUnder() && await pg.evaluate(a => !document.elementFromPoint(a.x, a.y).closest('.radar-plane'), press.plane);
  await pg.mouse.up(); await sleep(500);
  Object.assign(pr, await pg.evaluate(n => ({ sel: focusedFlightNum === n, card: !!document.getElementById('ap-card'), tip: !!document.querySelector('.ap-tip') }), press.num));
  // the same with a finger (touch events through the browser's touch emulation)
  await pg.evaluate(() => clearFlightSelection()); await sleep(300);
  await pg.mouse.move(5, 450); press = await place();
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: press.plane.x, y: press.plane.y }] });
  await moveAway();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(600);
  Object.assign(pr, await pg.evaluate(n => ({ tSel: focusedFlightNum === n, tCard: !!document.getElementById('ap-card'), tTip: !!document.querySelector('.ap-tip') }), press.num));
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp.detach();
  // control: a click on the airport itself still opens the airport card
  await pg.evaluate(() => clearFlightSelection()); await sleep(300);
  press = await place(); await moveAway();
  await pg.mouse.move(press.ap.x + 40, press.ap.y + 40); await sleep(1700); await pg.mouse.click(press.ap.x, press.ap.y); await sleep(500);
  pr.ctrlCard = await pg.evaluate(() => !!document.getElementById('ap-card'));
  await pg.evaluate(n => { const q = activePlaneMarkers[n], sv = window._pressSave; if (sv.nmps === undefined) delete q.nmps; else q.nmps = sv.nmps; q.flownDistNm = sv.nm; closeAirportCard(); clearFlightSelection(); }, press.num); await sleep(400);
  check('Fly', 'Tryk på et nyt fly på lufthavnen vælger flyet – uden lufthavnskort eller lufthavns-mærke (mus og finger)', pr.apUnder && pr.stillOverAirport && !pr.hoverTip && pr.sel && !pr.card && !pr.tip && pr.tSel && !pr.tCard && !pr.tTip && pr.ctrlCard, JSON.stringify(pr));
  const layerErrs = await pg.evaluate(async () => { const out = []; const ids = ['jet','barbs','cloud','cat','trop','icing','cyclone','volcano','sigmet'];
    for (const id of ids) { try { await toggleWxLayer(id); await new Promise(r => setTimeout(r, 300)); await toggleWxLayer(id); } catch (e) { out.push(id + ':' + e.message); } }
    for (const t of ['rings','radar']) { try { await toggleLiveLayer(t); await toggleLiveLayer(t); } catch (e) { out.push(t + ':' + e.message); } }
    try { toggleSun(); await new Promise(r => setTimeout(r, 300)); toggleSun(); } catch (e) { out.push('sun:' + e.message); }
    try { toggleGlobeProjection(); await new Promise(r => setTimeout(r, 1500)); toggleGlobeProjection(); } catch (e) { out.push('globe:' + e.message); }
    try { zoomMap('in'); zoomMap('out'); centerMapOnAirport(); } catch (e) { out.push('zoom:' + e.message); }
    return out; });
  check('Kort', 'Alle 9 vejrlag + ringe, radar, sol, globus, zoom kan slås til/fra', layerErrs.length === 0, layerErrs.join('; '));

  // ---------- icons: every icon name used must exist in the Material Icons font ----------
  if (net.MODE !== 'offline') {
    const src = ['index.html', ...fs.readdirSync(path.join(__dirname, '..', 'js')).map(f => 'js/' + f)].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
    const names = new Set();
    for (const re of [/icon: '([a-z0-9_]+)'/g, /material-icons(?:-outlined)?[^>]*>([a-z0-9_]+)</g, /I\('([a-z0-9_]+)'\)/g]) for (const mm of src.matchAll(re)) names.add(mm[1]);
    const missingIcons = await pg.evaluate(async (names) => { await document.fonts.ready; const out = [];
      for (const n of names) for (const cls of ['material-icons', 'material-icons-outlined']) { const s = document.createElement('span'); s.className = cls; s.textContent = n; s.style.fontSize = '24px'; document.body.appendChild(s);
        const w = s.getBoundingClientRect().width; s.remove(); if (w > 30) out.push(cls.replace('material-icons', 'mi') + ':' + n); }
      return out; }, [...names]);
    check('Ikoner', `Alle ${names.size} ikonnavne findes i ikon-skrifttypen`, missingIcons.length === 0, missingIcons.join(', '));
  }

  // ---------- weather with real (recorded) data ----------
  if (net.MODE !== 'offline') {
    for (let i = 0; i < 60 && await pg.evaluate(() => ATMO.fetching); i++) await sleep(1000);
    // share of grid points whose jet-level wind differs from the built-in model = points that came from Open-Meteo
    const atmo = await pg.evaluate(() => { const m = atmoModelNodes(), F = ATMO.F; let real = 0;
      if (ATMO.useLive) for (let k = 0; k < ATMO.total; k++) if (Math.abs(ATMO.nodes[k * F + 2] - m[k * F + 2]) > 0.5) real++;
      return { live: ATMO.useLive, real, total: ATMO.total }; });
    check('Vejrdata', 'Live vind/vejr fra Open-Meteo indlæst', atmo.live && atmo.real >= atmo.total * 0.75, JSON.stringify(atmo));
    const jet = await pg.evaluate(async () => {
      if (!liveWeatherState.jet) await toggleWxLayer('jet');
      const segs = buildJetsGeoJSON().features.filter(f => f.properties.kind === 'seg');
      const maxJump = Math.max(0, ...segs.map(f => Math.abs(f.geometry.coordinates[1][1] - f.geometry.coordinates[0][1])));
      await toggleWxLayer('jet'); return { segs: segs.length, maxJump: +maxJump.toFixed(2) }; });
    check('Vejrdata', 'Jetstrømme er glatte med rigtige data (ingen spring)', jet.segs > 40 && jet.maxJump < 2.5, JSON.stringify(jet));
    const radar = await pg.evaluate(async () => { if (!map.getLayer('layer-rainviewer-radar')) await loadRealRainViewerLayers(); return !!map.getLayer('layer-rainviewer-radar'); });
    check('Vejrdata', 'RainViewer-radar lag oprettet', radar);
    const metar = await pg.evaluate(async () => { await fetchWeatherData('EKCH'); return document.getElementById('metarRawText').innerText; });
    check('Vejrdata', 'METAR for EKCH hentes og vises', /EKCH \d{6}Z/.test(metar), metar.slice(0, 80));
    const wxl = await pg.evaluate(async () => { const p = fetchWeatherData('EKCH');
      const o = { skeleton: !!document.querySelector('#wx-tab-metar .wx-loading'), shimmer: !!document.querySelector('#metarRawText .shimmer-text') }; await p;
      o.after = !document.querySelector('.wx-loading') && !document.querySelector('#metarRawText .shimmer-text') && /EKCH/.test(document.getElementById('metarRawText').innerText); return o; });
    check('Vejrdata', 'Mens METAR hentes: skelet og glimtende tekst – bagefter de rigtige værdier', wxl.skeleton && wxl.shimmer && wxl.after, JSON.stringify(wxl));
    // METAR must not depend on the free CORS proxies (they come and go): MET Norway is called directly
    const metarNoProxy = await pg.evaluate(async () => { const keep = fetchWithFallback; fetchWithFallback = () => Promise.reject(new Error('proxies down'));
      try { await fetchWeatherData('EGLL'); return document.getElementById('metarRawText').innerText; } finally { fetchWithFallback = keep; } });
    check('Vejrdata', 'METAR virker uden CORS-mellemled (MET Norway direkte)', /EGLL \d{6}Z/.test(metarNoProxy), metarNoProxy.slice(0, 80));
    const tc = await pg.evaluate(async () => { await loadCyclones(true); return wxCyclones.data && { failed: !!wxCyclones.data.failed, n: wxCyclones.data.centers.length }; });
    check('Vejrdata', 'Tropiske cykloner fra GDACS indlæst', tc && !tc.failed, JSON.stringify(tc));
    if (tc && tc.n) {
      // the spinning marker must sit on the cyclone (and stay there) – not jump around the map
      await pg.evaluate(async () => { if (!liveWeatherState.cyclone) await toggleWxLayer('cyclone'); const c = wxCyclones.data.centers[0]; map.jumpTo({ center: [c.lon, c.lat], zoom: 2.5 }); });
      let worst = 0;
      for (let i = 0; i < 5; i++) { await sleep(700); worst = Math.max(worst, await pg.evaluate(() => { const c = wxCyclones.data.centers[0], m = wxCyclones.markers[0];
        if (!m) return 999; const r = m.getElement().getBoundingClientRect(), mr = map.getContainer().getBoundingClientRect(), p = map.project([c.lon, c.lat]);
        return Math.hypot(r.left + r.width / 2 - mr.left - p.x, r.top + r.height / 2 - mr.top - p.y); })); }
      await pg.evaluate(() => toggleWxLayer('cyclone'));
      check('Vejrdata', 'Cyklon-markøren står fast på cyklonen', worst < 4, 'max ' + Math.round(worst) + ' px fra cyklonen');
    }
    const sig = await pg.evaluate(async () => { await loadSigmetData(); return { sample: !!wxSigmet.sample }; });
    check('Vejrdata', 'SIGMET fra aviationweather (ikke eksempel)', !sig.sample, JSON.stringify(sig));
  }

  // ---------- themes / settings / stage / xmas ----------
  for (const t of ['dark', 'matrix', 'default']) { await pg.evaluate(t => applyThemePreset(t), t); await sleep(1500); }
  check('Tema', 'Lys/mørk/matrix skifter uden fejl, fly kører videre', await pg.evaluate(() => Object.keys(activePlaneMarkers).length === 6));
  await pg.evaluate(() => { toggleWindow('panel-settings'); ['general','audio','visual','shortcuts'].forEach(t => showTab(t)); resetPositions(); });
  check('Indstillinger', 'Faner + nulstil layout', await pg.evaluate(() => document.getElementById('panel-log').style.display === 'flex'));
  await pg.keyboard.press('p'); await sleep(500);
  check('Storskærm', 'P åbner storskærm med gitter', await pg.evaluate(() => document.body.classList.contains('stage-open') && document.querySelectorAll('#stageGrid .sg.on').length === drawnNumbers.length));
  await pg.keyboard.press('Escape'); await sleep(300);
  check('Storskærm', 'Esc lukker', await pg.evaluate(() => !document.body.classList.contains('stage-open')));
  await pg.evaluate(() => toggleXmas(true)); await sleep(1500);
  const x = await pg.evaluate(() => ({ santa: !!document.querySelector('.santa-marker'), pill: document.getElementById('santa-pill').classList.contains('show'), snow: !!snow.raf, txt: document.getElementById('spWhere').innerText }));
  check('Jul', 'Julemand, sne og infoboks', x.santa && x.pill && x.snow && x.txt.length > 3, JSON.stringify(x));
  await pg.evaluate(() => { toggleSantaFollow(true); }); await sleep(1500);
  check('Jul', 'Følg julemanden', await pg.evaluate(() => { const st = santaState(), c = map.getCenter(); return santa.follow && Math.abs(c.lat - st.lat) < 3; }));
  await pg.evaluate(() => toggleXmas(false)); await sleep(300);
  check('Jul', 'Slå fra rydder op', await pg.evaluate(() => !document.querySelector('.santa-marker') && !snow.raf));

  // ---------- v37: weather menu, airport card, followed aircraft ----------
  await pg.evaluate(() => toggleWxMenu(true)); await sleep(300);
  check('Kort', 'Vejrlag-menu har ingen vandret scroll', await pg.evaluate(() => { const m = document.getElementById('wx-menu'); return getComputedStyle(m).overflowX === 'hidden' || m.scrollWidth <= m.clientWidth; }));
  await pg.evaluate(() => toggleWxMenu(false));
  const apc = await pg.evaluate(async () => {
    const p = Object.values(activePlaneMarkers).find(q => !q.landed); if (!p) return { err: 'no flight' };
    const code = p.destAirport.code;
    openAirportCard(code);
    await new Promise(r => setTimeout(r, 100));
    const card = document.getElementById('ap-card'), r = card.getBoundingClientRect();
    const onTop = card.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 30));
    const row = [...card.querySelectorAll('.apc-flight-main b')].some(b => b.textContent === p.flightNo);
    requestAssistance(p.num, 'med');
    const chip = !!document.querySelector('#ap-card .apc-assist-chip') && p.el.classList.contains('has-assist');
    editAirportContacts(true);
    const f = document.querySelector('#ap-card .apc-form'); f.ops.value = '+45 12 34 56 78'; f.note.value = 'Stand 4';
    f.requestSubmit();
    const saved = JSON.parse(localStorage.getItem('bingoApContacts') || '{}')[code];
    const tel = document.querySelector('#ap-card a.apc-contact');
    apShowWeather(code);
    const res = { code, onTop, row, chip, saved: !!saved && saved.ops === '+45 12 34 56 78' && saved.note === 'Stand 4', tel: tel && tel.getAttribute('href'), closed: !document.getElementById('ap-card'), wx: document.getElementById('wxSearchInput').value === code };
    delete p.assist; p.el.classList.remove('has-assist'); localStorage.removeItem('bingoApContacts');
    return res;
  });
  check('Lufthavn', 'Lufthavnskort ligger øverst og viser indgående fly', apc.onTop && apc.row, JSON.stringify(apc));
  check('Lufthavn', 'Assistance ved landing markeres på flyet', apc.chip, JSON.stringify(apc));
  check('Lufthavn', 'Kontakter gemmes og kan ringes op', apc.saved && apc.tel === 'tel:+4512345678', JSON.stringify(apc));
  check('Lufthavn', '"Vejr her" lukker kortet og viser vejret', apc.closed && apc.wx, JSON.stringify(apc));
  check('Fly', 'Valgt fly har tæt ring (sporet skinner ikke igennem)', await pg.evaluate(() => {
    const p = Object.values(activePlaneMarkers).find(q => !q.landed && !q.el.classList.contains('landed')); if (!p) return false;
    p.el.classList.add('selected-plane'); const bg = getComputedStyle(p.el.querySelector('.plane-rotator')).backgroundImage + '|' + getComputedStyle(p.el.querySelector('.plane-rotator')).backgroundColor;
    p.el.classList.remove('selected-plane'); return /gradient/.test(bg) && !/rgba\([^)]*, 0\.[0-8]\d*\)$/.test(bg.split('|')[1]); }));

  // ---------- layout ----------
  for (const vp of [[1280, 720], [1440, 900], [1920, 1080]]) {
    await pg.setViewportSize({ width: vp[0], height: vp[1] }); await pg.evaluate(() => resetPositions()); await sleep(400);
    const ov = await pg.evaluate(() => { const els = [...document.querySelectorAll('.content-wrapper > .window')].filter(w => w.style.display !== 'none').map(w => [w.id, w.getBoundingClientRect()]);
      ['.ops-right-toolbar', '.fab-container', '#hud-stats', '.coord-pill'].forEach(s => els.push([s, document.querySelector(s).getBoundingClientRect()]));
      const o = []; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i][1], b = els[j][1]; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) o.push(els[i][0] + '×' + els[j][0]); } return o; });
    check('Layout', `Ingen overlap ${vp.join('×')}`, ov.length === 0, ov.join(', '));
  }
  await ctx.close();

  // ---------- routes: realistic tracks, no closed airspace ----------
  ({ ctx, pg } = await setup(undefined, 'routes'));
  await pg.goto(FILE); await sleep(2500);
  const rt = await pg.evaluate(() => { const A = AIRPORT_DB, out = { n: 0, inZone: [], wobbly: [], slow: 0, asia: null };
    for (let i = 0; i < A.length; i += 3) for (let j = 1; j < A.length; j += 7) { if (i === j) continue;
      const t0 = performance.now(), r = buildRealisticRoute(A[i], A[j], i * 131 + j); if (performance.now() - t0 > 1500) out.slow++; out.n++;
      const far = ([lo, la]) => gHav(la, lo, A[i].lat, A[i].lon) > 40 && gHav(la, lo, A[j].lat, A[j].lon) > 40;
      if (withAirspaceContext(A[i], A[j], () => r.track.some(q => far(q) && zoneAt(q[1], q[0])))) out.inZone.push(A[i].code + '-' + A[j].code);
      // en route the aircraft should fly straight legs, not weave: count left/right reversals between 50 NM chords
      // (the old weaving track had ~8 per 1000 NM, the new one ~1–2; allowed: 3 + 4 per 1000 NM)
      const pts = []; for (let nm = 60; nm < r.total - 60; nm += 50) pts.push(routePosAt(r, nm));
      let flips = 0, lastSign = 0;
      for (let k = 2; k < pts.length; k++) { const a = pts[k - 2], b = pts[k - 1], c = pts[k];
        const t = angDiff(gBearing(b[1], b[0], c[1], c[0]), gBearing(a[1], a[0], b[1], b[0]));
        if (Math.abs(t) > 1.5) { const sg = Math.sign(t); if (lastSign && sg !== lastSign) flips++; lastSign = sg; } }
      const allowed = 3 + 4 * Math.max(0, r.total - 120) / 1000;   // a weather detour alone gives ~2 reversals
      if (flips > allowed) out.wobbly.push(A[i].code + '-' + A[j].code + ':' + flips + '>' + allowed.toFixed(1)); }
    const c = safeCorridor(AIRPORT_DB.find(a => a.code === 'EKCH'), AIRPORT_DB.find(a => a.code === 'RJTT'));
    out.asia = c.length > 2; return out; });
  check('Ruter', `Ingen af ${rt.n} ruter flyver gennem lukket luftrum`, rt.inZone.length === 0, rt.inZone.slice(0, 5).join(', '));
  check('Ruter', 'Flyvede spor er lige med få sving (ingen slingren)', rt.wobbly.length === 0, rt.wobbly.slice(0, 5).join(', '));
  check('Ruter', 'København–Tokyo går uden om Rusland', rt.asia);
  check('Ruter', 'Ruteberegning er hurtig nok', rt.slow === 0, rt.slow + ' langsomme');
  await pg.click('.start-btn'); await skipEvening(pg);
  const zl = await pg.evaluate(async () => { await toggleWxLayer('zones'); const on = !!map.getLayer('wx-zone-fill'); await toggleWxLayer('zones'); return on; });
  check('Ruter', 'Laget "Lukkede luftrum" kan vises', zl);
  const ea = await pg.evaluate(() => { const A = c => AIRPORT_DB.find(a => a.code === c);
    const closed = CONFLICT_ZONES.filter(z => z.level === 'closed'), caution = CONFLICT_ZONES.filter(z => z.level === 'caution');
    return { fromEasa: typeof AIRSPACE_DATA !== 'undefined', closed: closed.length, caution: caution.length,
      sourced: closed.filter(z => z.source && z.source.url).length, cautionRouting: ROUTE_ZONES.some(z => z.level !== 'closed'),
      gulfOk: safeCorridor(A('OTHH'), A('OMDB')).length === 2, warm: airspaceWarm }; });
  check('Ruter', 'Zonerne kommer fra EASA-data (røde og gule, med kilde)', ea.fromEasa && ea.closed >= 6 && ea.caution >= 1 && ea.sourced === ea.closed, JSON.stringify(ea));
  check('Ruter', 'Gule zoner ændrer ikke ruterne; Doha–Dubai må krydse Bugten', !ea.cautionRouting && ea.gulfOk, JSON.stringify(ea));
  check('Ruter', 'Ruteplanlægningen er forudberegnet ved start', ea.warm);
  await ctx.close();

  // ---------- what's new on the welcome card ----------
  ({ ctx, pg } = await setup(undefined, 'news'));
  await pg.goto(FILE); await sleep(2500);
  check('Nyheder', 'Ny bruger ser ikke "Nyt siden sidst"', !(await pg.isVisible('#briefingNews')));
  await pg.click('.start-btn'); await skipEvening(pg);
  check('Nyheder', 'Start gemmer seneste nyhed som set', await pg.evaluate(() => localStorage.getItem('bingoSeenChangelog') === CHANGELOG[0].id));
  await pg.evaluate(() => localStorage.setItem('bingoSeenChangelog', CHANGELOG[2].id)); await pg.reload(); await sleep(2500);
  check('Intro', 'Ingen intro ved genindlæsning, før der trykkes Start', await pg.evaluate(() => !document.getElementById('intro')));
  const nw = await pg.evaluate(() => ({ vis: !document.getElementById('briefingNews').hidden, n: document.querySelectorAll('#briefingNews .news-entry').length }));
  check('Nyheder', 'Tilbagevendende bruger ser kun de nye opdateringer', nw.vis && nw.n === 2, JSON.stringify(nw));
  await pg.click('.news-all'); await sleep(500);
  check('Nyheder', '"Se alle nyheder" åbner manualen synligt over velkomsten', await pg.evaluate(() => manualSection === 'news' && document.querySelectorAll('#manualBody .news-entry').length === CHANGELOG.length && getComputedStyle(document.getElementById('start-overlay')).visibility === 'hidden'));
  await pg.evaluate(() => closeManual()); await pg.click('.start-btn'); await pg.reload(); await sleep(2500);
  check('Nyheder', 'Efter start vises nyhederne ikke igen', !(await pg.isVisible('#briefingNews')));
  await pg.evaluate(() => { localStorage.removeItem('bingoSeenChangelog'); localStorage.setItem('bingoSeason', 'none'); }); await pg.reload(); await sleep(2500);
  check('Nyheder', 'Tidligere besøgende (før nyhederne) ser nyhederne', await pg.evaluate(() => !document.getElementById('briefingNews').hidden && document.querySelectorAll('#briefingNews .news-entry').length > 0));
  const pics = await pg.evaluate(async () => { const out = { n: 0, bad: [] };
    for (const e of CHANGELOG.filter(e => e.img)) { out.n++; const ok = await new Promise(r => { const im = new Image(); im.onload = () => r(im.naturalWidth > 0); im.onerror = () => r(false); im.src = e.img; }); if (!ok) out.bad.push(e.id); }
    return out; });
  check('Nyheder', `Alle ${pics.n} nyhedsbilleder kan indlæses`, pics.n > 0 && !pics.bad.length, pics.bad.join(', '));
  await pg.locator('#briefingNews .news-thumb').first().click(); await sleep(300);
  const lbOpen = await pg.isVisible('#news-lightbox img'); await pg.keyboard.press('Escape'); await sleep(200);
  check('Nyheder', 'Klik på billede viser det stort, Esc lukker (velkomsten bliver)', lbOpen && !(await pg.$('#news-lightbox')) && await pg.isVisible('#start-overlay'));
  check('Nyheder', 'Nyheds-id er sorteret nyeste først', await pg.evaluate(() => CHANGELOG.every((e, i) => i === 0 || CHANGELOG[i - 1].id > e.id)));
  await ctx.close();

  // ---------- light mode (weaker computers) ----------
  ({ ctx, pg } = await setup({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }, 'lite'));
  await pg.goto(FILE); await sleep(2500);
  await pg.click('.start-btn'); await skipEvening(pg);
  const li = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
    const o = { auto: localStorage.getItem('bingoLite') === null && !isLite() };     // automated browsers skip the automatic check
    o.blurBefore = getComputedStyle(document.querySelector('header')).backdropFilter; o.prBefore = map.getPixelRatio();
    setLiteEnabled(true);
    o.cls = document.documentElement.classList.contains('lite') && !document.documentElement.classList.contains('lg-refract');
    o.blurAfter = getComputedStyle(document.querySelector('header')).backdropFilter; o.prAfter = map.getPixelRatio();
    o.saved = localStorage.getItem('bingoLite'); o.toggle = [...document.querySelectorAll('.lite-toggle')].every(i => i.checked);
    // aircraft at most 30 times a second, route lines about once a second
    [5, 17, 33, 48, 62, 71].forEach(n => finalize(n)); await w(800);
    const p = Object.values(activePlaneMarkers).find(q => !q.landed); let moves = 0; const set0 = p.marker.setLngLat.bind(p.marker); p.marker.setLngLat = ll => { moves++; return set0(ll); };
    let routes = 0; const r0 = window.updateFlightRoutesLayer; window.updateFlightRoutesLayer = (...a) => { routes++; return r0(...a); };
    await w(2000); p.marker.setLngLat = set0; window.updateFlightRoutesLayer = r0;
    o.movesPerSec = moves / 2; o.routesPerSec = routes / 2;
    // no falling season particles; they come back when light mode is turned off
    setSeason('xmas', true); o.snowLite = !snow.raf; setLiteEnabled(false); o.snowBack = !!snow.raf; o.prOff = map.getPixelRatio(); setSeason('none', true);
    o.refractBack = document.documentElement.classList.contains('lg-refract') === !!window.__lgRefract;
    return o; });
  check('Let tilstand', 'Slår glas-blur fra, tegner kortet i 1x og huskes', li.auto && li.cls && /blur/.test(li.blurBefore) && li.blurAfter === 'none' && li.prBefore === 2 && li.prAfter === 1 && li.saved === '1' && li.toggle, JSON.stringify(li));
  check('Let tilstand', 'Fly flyttes højst 30 gange i sekundet, ruter ca. én gang i sekundet', li.movesPerSec > 3 && li.movesPerSec <= 32 && li.routesPerSec <= 1.5, JSON.stringify({ m: li.movesPerSec, r: li.routesPerSec }));
  check('Let tilstand', 'Ingen faldende sne i let tilstand; slås den fra, kommer alt tilbage', li.snowLite && li.snowBack && li.prOff === 2 && li.refractBack, JSON.stringify(li));
  const la = await pg.evaluate(async () => {
    const o = { fast: liteVerdict({ cores: 8, mem: 8, frames: Array(120).fill(16.7) }).slow, slow: liteVerdict({ cores: 8, mem: 8, frames: Array(120).fill(40) }).slow,
      cores: liteVerdict({ cores: 2, frames: [] }).slow, pauses: liteVerdict({ cores: 8, frames: [...Array(100).fill(16.7), ...Array(20).fill(900)] }).slow };
    localStorage.removeItem('bingoLite'); liteSetting = null; setLiteEnabled(false, true); liteSetting = null; localStorage.removeItem('bingoLite');
    await liteAutoCheck({ cores: 8, mem: 8, frames: Array(90).fill(45) });
    o.autoOn = isLite() && localStorage.getItem('bingoLite') === 'a' && /Let tilstand|Light mode/.test(document.getElementById('toast').innerText);
    return o; });
  check('Let tilstand', 'Automatisk: slås til på en langsom computer (få kerner eller under 35 billeder/s), ikke på en hurtig', !la.fast && la.slow && la.cores && !la.pauses && la.autoOn, JSON.stringify(la));
  await pg.reload(); await sleep(2500);
  const lr = await pg.evaluate(() => ({ lite: document.documentElement.classList.contains('lite'), pr: map.getPixelRatio(), news: CHANGELOG_RETURNING }));
  check('Let tilstand', 'Ved genindlæsning starter siden i let tilstand (ingen glas-blink), og en ny bruger ses ikke som tilbagevendende', lr.lite && lr.pr === 1, JSON.stringify(lr));
  await ctx.close();

  // ---------- touchscreen computer (finger next to the mouse) ----------
  ({ ctx, pg } = await setup({ viewport: { width: 1280, height: 800 }, hasTouch: true }, 'touch'));
  await pg.goto(FILE); await sleep(2500);
  await pg.click('.start-btn'); await skipEvening(pg);
  const tcdp = await ctx.newCDPSession(pg);
  const touch = (type, x, y) => tcdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const fingerDrag = async (x0, y0, x1, y1) => { await touch('touchStart', x0, y0); for (let i = 1; i <= 8; i++) await touch('touchMove', x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); await touch('touchEnd'); };
  const winBox = () => pg.evaluate(() => { const w = document.getElementById('panel-grid'), h = w.querySelector('.window-header').getBoundingClientRect(), z = w.querySelector('.window-resizer').getBoundingClientRect();
    return { l: w.offsetLeft, t: w.offsetTop, w: w.offsetWidth, h: w.offsetHeight, hx: h.left + 70, hy: h.top + h.height / 2, zx: z.left + z.width / 2, zy: z.top + z.height / 2, zw: Math.round(z.width) }; });
  const tb0 = await winBox();
  await fingerDrag(tb0.hx, tb0.hy, tb0.hx - 120, tb0.hy + 80);
  const tb1 = await winBox();
  check('Touch', 'Et vindue kan flyttes med fingeren', Math.abs(tb1.l - (tb0.l - 120)) <= 10 && Math.abs(tb1.t - (tb0.t + 80)) <= 10, JSON.stringify({ tb0, tb1 }));
  await fingerDrag(tb1.zx, tb1.zy, tb1.zx + 60, tb1.zy + 40);
  const tb2 = await winBox();
  check('Touch', 'Et vindue kan gøres større med fingeren i hjørnet', Math.abs(tb2.w - (tb1.w + 60)) <= 10 && Math.abs(tb2.h - (tb1.h + 40)) <= 10, JSON.stringify({ tb1, tb2 }));
  const th = await pg.evaluate(() => { const c = document.querySelector('#panel-grid .close-btn').getBoundingClientRect(), u = document.elementFromPoint(c.right + 6, c.top + c.height / 2);
    return { coarse: matchMedia('(any-pointer: coarse)').matches, close: !!(u && u.closest('.close-btn')) }; });
  check('Touch', 'Større trykflader til fingre: hjørnet og luk-knappen', th.coarse && tb0.zw >= 28 && th.close, JSON.stringify({ ...th, zw: tb0.zw }));
  await touch('touchStart', 640, 760); await touch('touchEnd');
  const tIn = await pg.evaluate(() => document.documentElement.classList.contains('touch-input'));
  await pg.mouse.click(640, 760);
  const mIn = await pg.evaluate(() => document.documentElement.classList.contains('touch-input'));
  check('Touch', 'Efter et tryk med fingeren hænger hover-tooltips ikke fast; musen får dem igen', tIn && !mIn, JSON.stringify({ tIn, mIn }));
  // the vertical profile: scrub with a finger
  await pg.evaluate(async () => { [5, 17, 33].forEach(n => finalize(n)); await new Promise(r => setTimeout(r, 600)); selectFlightFromLog(Object.values(activePlaneMarkers).find(q => !q.landed).num); });
  await pg.waitForFunction(() => document.getElementById('flight-profile').classList.contains('open') && document.querySelector('#flight-profile-chart .pf-hit'), null, { timeout: 5000 }).catch(() => {});
  await sleep(400);
  const pfr = await pg.evaluate(() => { const r = document.querySelector('#flight-profile-chart .pf-hit').getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height / 2, x2: r.left + r.width * 0.6 }; });
  await touch('touchStart', pfr.x, pfr.y); await touch('touchMove', pfr.x2, pfr.y);
  const tip = await pg.evaluate(() => { const t = document.querySelector('#flight-profile-chart .pf-tip'); return t.style.display === 'block' && /FL/.test(t.innerText); });
  await touch('touchEnd');
  check('Touch', 'Højdeprofilen viser tid og højde, når man trækker fingeren hen over den', tip);
  await ctx.close();

  // ---------- mobile ----------
  ({ ctx, pg } = await setup({ ...devices['iPhone 13'] }, 'mobile'));
  pg.on('dialog', d => d.accept());
  await pg.goto(FILE); await sleep(3500);
  check('Mobil', 'Velkomstkort: START-knappen ses uden at scrolle', await pg.evaluate(() => { const b = document.querySelector('.start-btn').getBoundingClientRect(), c = document.querySelector('.briefing-card').getBoundingClientRect(); return b.bottom <= innerHeight && b.top >= 0 && c.height < innerHeight * 0.85; }));
  await pg.click('.start-btn'); await skipEvening(pg);
  const m = {};
  for (const t of ['draw', 'grid', 'flights', 'more', 'map']) { await pg.tap(`#m-nav button[data-tab="${t}"]`); await sleep(250);
    m[t] = await pg.evaluate(t => ({ open: [...document.querySelectorAll('.content-wrapper > .window')].filter(w => w.style.display !== 'none').map(w => w.id).join(), more: document.getElementById('m-more').classList.contains('open') }), t); }
  check('Mobil', 'Faneblade åbner ét vindue ad gangen', m.draw.open === 'panel-control' && m.grid.open === 'panel-grid' && m.flights.open === 'panel-log' && m.more.more && m.map.open === '', JSON.stringify(m));
  await pg.tap('#m-nav button[data-tab="draw"]'); await sleep(200); await pg.tap('.btn-draw'); await drawSettled(pg, 1);
  check('Mobil', 'Træk virker på mobil', await pg.evaluate(() => drawnNumbers.length === 1));
  // the evening is ready on the phone: straight to the draw button, and the message does not cover it
  const mf = await pg.evaluate(async () => { startEvening(); evSet('mode', 'own'); evGo(1); evGo(1); finishEvening(); stopIntro(true);   // the message comes when the intro has gone
    for (let i = 0; i < 40 && !/klar/.test(document.getElementById('toast').innerText); i++) await new Promise(r => setTimeout(r, 50));
    const t = document.getElementById('toast').getBoundingClientRect(), b = document.querySelector('.btn-draw').getBoundingClientRect();
    return { tab: (document.querySelector('#m-nav button.active') || {}).dataset?.tab, deck: document.getElementById('panel-control').style.display, overlap: !(t.bottom <= b.top || t.top >= b.bottom) }; });
  check('Mobil', 'Efter "Start spil 1" står telefonen på Træk, og beskeden dækker ikke knappen', mf.tab === 'draw' && mf.deck === 'flex' && !mf.overlap, JSON.stringify(mf));
  check('Mobil', 'Ingen vandret scroll', await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await ctx.close();
  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log('\n' + net.report());
  console.log(`\n${pass}/${results.length} passed`);
  results.forEach(r => console.log(`${r.ok ? 'PASS' : 'FAIL'} | ${r.area} | ${r.name}${r.ok ? '' : ' | ' + r.info}`));
  console.log('\nERRORS:\n' + (errs.length ? [...new Set(errs)].join('\n') : '(none)'));
  process.exitCode = (pass === results.length && !errs.length) ? 0 : 1;
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
