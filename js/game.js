// Bingo Watch – game.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// ================= GAME SAFETY + CALLER TOOLS =================
// "Next game" goes on to the next game of the evening (game 2, 3 …); every game keeps its own numbers (banko.js)
function confirmNewGame() { newGame(); }

// --- save / restore the running game (survives reloads and browser crashes) ---
const GAME_KEY = 'bingoWatchGameV1';
let currentRound = 1, gameRestoring = false, gameLoaded = false;
// the drawn numbers with their aircraft, as stored: also used to park a game while another one is played
function gameSnapshot() {
    const flights = {};
    drawnNumbers.forEach(n => { const p = activePlaneMarkers[n]; if (p) flights[n] = { dep: p.depAirport.code, dest: p.divert ? p.divert.from : p.destAirport.code, diverts: p.diverts || undefined, seed: p.routeSeed, stdMs: p.stdMs, reg: p.reg, squawk: p.squawk, flown: p.flownDistNm, gadssLog: p.gadssLog || undefined, events: p.events && p.events.length ? p.events : undefined }; });
    return { t: Date.now(), drawn: drawnNumbers.slice(), startMs: startTime ? startTime.getTime() : null, round: currentRound, flights };
}
function saveGame() {
    if (gameRestoring || !gameLoaded) return;   // don't overwrite a saved game before it is restored
    try {
        localStorage.setItem(GAME_KEY, JSON.stringify({ v: 1, ...gameSnapshot(), lang: currentLang, game: gameNo, winners, games: gameDraws }));
    } catch (e) {}
}
setInterval(() => { if (drawnNumbers.length) saveGame(); }, 10000);   // keeps aircraft progress fresh
window.addEventListener('beforeunload', saveGame);
// put a snapshot's numbers and aircraft on the (empty) board; the aircraft have flown on meanwhile
function loadDraws(st) {
    if (!st || !Array.isArray(st.drawn) || !st.drawn.length) return;
    gameRestoring = true;
    const elapsedS = Math.max(0, (Date.now() - (st.t || Date.now())) / 1000);
    st.drawn.forEach(n => {
        if (drawnNumbers.includes(n) || n < 1 || n > maxNumber) return;
        drawnNumbers.push(n);
        const cell = document.getElementById('cell-' + n); if (cell) cell.classList.add('active');
        const f = createFlightData(n, st.flights && st.flights[n]);
        const saved = st.flights && st.flights[n];
        if (saved && Array.isArray(saved.diverts)) saved.diverts.forEach(d => applyDivert(f, d.to, d.atNm, d.seed));   // same diversions again
        if (saved && typeof saved.flown === 'number') f.flownDistNm = Math.min(f.totalDistNm, saved.flown + elapsedS * (f.nmps || CONSTANT_NM_PER_SECOND));
        if (saved && Array.isArray(saved.gadssLog)) f.gadssLog = saved.gadssLog;
        if (saved && Array.isArray(saved.events)) f.events = saved.events;
        addRadarPlane(f);
        updateLog(f);
        if (f.divert) refreshDivertedRow(f);
    });
    if (st.startMs) { startTime = new Date(st.startMs); clearInterval(statsInterval); statsInterval = setInterval(updateStats, 1000); updateStats(); }
    showCurrentNumber();
    updateCommonUI();
    gameRestoring = false;
}
function restoreGame() {
    let st = null;
    try { st = JSON.parse(localStorage.getItem(GAME_KEY) || 'null'); } catch (e) {}
    if (!st || st.v !== 1) { gameLoaded = true; setRound(1, true); applyPlayMode(); return; }
    if (st.lang && st.lang !== currentLang) setLanguage(st.lang);
    if (st.game > 0) gameNo = st.game;
    if (Array.isArray(st.winners)) winners = st.winners;
    if (st.games && typeof st.games === 'object') gameDraws = st.games;
    applyPlayMode();
    setRound(st.round || 1, true);
    if (!Array.isArray(st.drawn) || !st.drawn.length) { gameLoaded = true; bankoRefresh(false); return; }
    loadDraws(st);
    gameLoaded = true;
    saveGame();
    bankoRefresh(false);
    showToast(currentLang === 'da' ? `Spillet er gendannet – ${drawnNumbers.length} tal trukket` : `Game restored – ${drawnNumbers.length} numbers drawn`);
}

// --- round: what is being played for (1 row / 2 rows / full card) ---
function setRound(r, silent) {
    currentRound = Math.min(3, Math.max(1, r | 0));
    if (typeof clearVerify === 'function') clearVerify();   // a check from the last round must not linger
    if (typeof ownRegOpen !== 'undefined') ownRegOpen = false;
    document.querySelectorAll('.round-seg button').forEach(b => b.classList.toggle('active', +b.dataset.round === currentRound));
    if (typeof bankoRefresh === 'function') bankoRefresh(false); else renderStage();
    if (!silent) { saveGame(); showToast((currentLang === 'da' ? 'Der spilles nu om: ' : 'Now playing for: ') + roundName()); }
}
const roundName = (r = currentRound) => translations[currentLang]['round' + r];

// --- the last five numbers ---
function updateRecent() {
    const prev = drawnNumbers.slice(-6, -1).reverse();
    const html = prev.map(n => `<span class="rc">${n}</span>`).join('');
    const el = document.getElementById('recentStrip');
    if (el) el.innerHTML = prev.length ? `<span class="rc-label">${translations[currentLang].statPrev}</span>${html}` : '';
    renderStage();
}

// --- big screen for a projector / TV ---
function toggleStage(open) {
    const on = open === undefined ? !document.body.classList.contains('stage-open') : !!open;
    document.body.classList.toggle('stage-open', on);
    document.getElementById('stage').setAttribute('aria-hidden', on ? 'false' : 'true');
    if (on) { renderStage(true); if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); }
    else { document.body.classList.remove('stage-winners'); if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); }
}
function renderStage(full) {
    const st = document.getElementById('stage');
    if (!st || !document.body.classList.contains('stage-open')) return;
    const grid = document.getElementById('stageGrid');
    if (full || grid.children.length !== maxNumber) {
        grid.innerHTML = '';
        for (let i = 1; i <= maxNumber; i++) { const d = document.createElement('div'); d.className = 'sg'; d.id = 'sg-' + i; d.textContent = i; grid.appendChild(d); }
    }
    const last = drawnNumbers[drawnNumbers.length - 1];
    for (let i = 1; i <= maxNumber; i++) { const d = document.getElementById('sg-' + i); d.className = 'sg' + (drawnNumbers.includes(i) ? ' on' : '') + (i === last ? ' last' : ''); }
    const num = document.getElementById('stageNumber');
    if (num.textContent !== String(last || '--')) { num.textContent = last || '--'; num.classList.remove('pop'); void num.offsetWidth; if (last) num.classList.add('pop'); }
    const t = translations[currentLang];
    document.getElementById('stageLingo').textContent = last ? lingoFor(last) : '';
    document.getElementById('stageRecent').innerHTML = drawnNumbers.slice(-6, -1).reverse().map(n => `<span>${n}</span>`).join('');
    // which printed card the players should hold up: "Game 2 · use the GAME 2 card"
    const set = typeof setsLabel === 'function' ? setsLabel() : '';
    const useTxt = set ? (currentLang === 'da' ? `brug ${set}-pladen · ` : `use the ${set} card · `) : '';
    document.getElementById('stageRound').textContent = (typeof gameNo !== 'undefined' ? (currentLang === 'da' ? `Spil ${gameNo} · ` : `Game ${gameNo} · `) : '') + useTxt + `${t.roundLabel}: ${roundName()}`;
    const sw = document.getElementById('stageWinners'); if (sw && document.body.classList.contains('stage-winners') && typeof stageWinnersHtml === 'function') sw.innerHTML = stageWinnersHtml();
    document.getElementById('stageCount').textContent = `${drawnNumbers.length} / ${maxNumber}`;
    const sp = document.getElementById('stageParty'); if (sp) { sp.textContent = (typeof partyText !== 'undefined' && partyText.trim()) ? '🎉 ' + partyText.trim() + ' 🎉' : ''; sp.classList.toggle('show', !!sp.textContent); }
}
