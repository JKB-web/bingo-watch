// Bingo Watch – banko.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// GAMES, PLATES AND WINNERS
// An evening is a row of games (no upper limit). Each game runs 1 row → 2 rows → full card on the same numbers;
// every game keeps its own numbers. How the evening is played is chosen in the evening's steps:
//   print – plates made by the app, numbered player-set-plate ("22-1-2"); game n plays the "SPIL n" plates.
//   own   – plates the players bring. The card generator and Verify win are hidden; the caller registers the winner.
//   mix   – both.
// The app never looks for winners itself: the players keep track of their plates and shout bingo, and the caller
// checks a printed plate in Verify win. Every approved win goes on the evening's winners list.
// =====================================================================
let gameNo = 1;                    // the game being played
let winners = [];                  // { game, round, id ('' = own plate), label, num (deciding number), count (numbers drawn), t }
let cardsMeta = { perGame: 1, games: 0 };
try { const m = JSON.parse(localStorage.getItem('bingoCardsMeta') || 'null'); if (m && m.perGame > 0) cardsMeta = m; } catch (e) {}
// The evening: how it is played – 'print' (the app's printed plates), 'own' (plates the players bring), 'mix' (both) –
// and how many plates each player plays at a time. Chosen in the evening's steps and fixed until a new evening.
let evening = { done: false, mode: 'print', per: 1, players: 10, games: 3, small: 10, big: 3 };
try { const e = JSON.parse(localStorage.getItem('bingoEvening') || 'null'); if (e && e.mode) evening = { ...evening, ...e }; } catch (e) {}
const saveEvening = () => { try { localStorage.setItem('bingoEvening', JSON.stringify(evening)); } catch (e) {} };
let gameDraws = {};                // the other games' numbers: { [game]: snapshot } – each game keeps its own numbers
let bankoState = { candidates: [], near: 0, plates: 0 };

const bT = (da, en) => currentLang === 'da' ? da : en;
const roundTxt = r => translations[currentLang]['round' + r];

// --- plate ids: player-set-plate, e.g. 22-1-2 = player 22, plates marked SPIL 1, plate 2 ---
// Old plates were player-plate ("3-2"); they are renamed once and the old id keeps working.
(function migrateCardIds() {
    const ids = Object.keys(generatedCards || {});
    if (!ids.length || !ids.every(id => /^\d+-\d+$/.test(id))) return;
    const per = cardsMeta.perGame || 1, out = {}, alias = {};
    ids.forEach(id => { const [p, c] = id.split('-').map(Number), nid = `${p}-${Math.ceil(c / per)}-${(c - 1) % per + 1}`; out[nid] = generatedCards[id]; alias[id] = nid; });
    generatedCards = out;
    cardsMeta = { perGame: per, games: Math.max(...Object.keys(out).map(id => +id.split('-')[1])), alias };
    try { localStorage.setItem('bingoGeneratedCards', JSON.stringify(out)); localStorage.setItem('bingoCardsMeta', JSON.stringify(cardsMeta)); } catch (e) {}
})();
// --- saved evenings: every set of plates gets a code, printed on the plates, and is kept in this browser – so the
// plates of an earlier evening can be used again, also after "Start ny aften" by mistake ---
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I: easy to read off a plate and say aloud
function loadSavedEvenings() { try { const a = JSON.parse(localStorage.getItem('bingoEvenings') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function newEveningCode() {
    const used = new Set(loadSavedEvenings().map(e => e.code).concat(cardsMeta.code || []));
    let c; do { c = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); } while (used.has(c));
    return c;
}
const normCode = raw => String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// keep (or move to the top) a set of plates; the newest 40 are kept, fewer if the browser runs out of room
function archiveCards(cards, meta) {
    if (!meta || !meta.code || !cards || !Object.keys(cards).length) return;
    const list = loadSavedEvenings().filter(e => e.code !== meta.code);
    list.unshift({ code: meta.code, t: meta.t || Date.now(), used: Date.now(), n: Object.keys(cards).length, meta, cards });
    for (let k = Math.min(40, list.length); k > 0; k--) { try { localStorage.setItem('bingoEvenings', JSON.stringify(list.slice(0, k))); return; } catch (e) {} }
}
const findSavedEvening = code => loadSavedEvenings().find(e => e.code === normCode(code)) || null;
// plates made before there were codes get one now, so they are kept too
(function codeOldCards() {
    if (!Object.keys(generatedCards || {}).length || cardsMeta.code) return;
    cardsMeta.code = newEveningCode(); cardsMeta.t = Date.now();
    try { localStorage.setItem('bingoCardsMeta', JSON.stringify(cardsMeta)); } catch (e) {}
    archiveCards(generatedCards, cardsMeta);
})();
// What the caller typed → a plate id ("22.1.2", "22,1,2", "22 1 2", "#22-1-2" → "22-1-2"), or null if it is not one
function cardId(raw) {
    const parts = String(raw || '').trim().replace(/^#/, '').split(/[\s.,\-\/:;]+/).filter(Boolean);
    if (parts.length < 2 || parts.length > 3 || !parts.every(x => /^\d{1,3}$/.test(x))) return null;
    const id = parts.map(Number).join('-');
    return parts.length === 3 ? id : (cardsMeta.alias && cardsMeta.alias[id]) || id + '-1';
}
const plateSet = id => (generatedCards && generatedCards[id]) ? +String(id).split('-')[1] : 0;   // 0 = not a plate of this app
function availableSets() { return [...new Set(Object.keys(generatedCards || {}).map(id => +id.split('-')[1]).filter(n => n > 0))].sort((a, b) => a - b); }
function playMode() { return evening.done ? evening.mode : (Object.keys(generatedCards || {}).length ? 'print' : 'own'); }
// fixed order: game 1 plays the SPIL 1 plates, game 2 SPIL 2 … and after the last set it starts over with SPIL 1
function setsInPlay() {
    if (playMode() === 'own') return [];
    const all = availableSets();
    return all.length ? [all[(gameNo - 1) % all.length]] : [];
}
const plateInPlay = id => setsInPlay().includes(plateSet(id));
function gamePlates() { return Object.keys(generatedCards || {}).filter(plateInPlay); }
const setsLabel = (sets = setsInPlay()) => sets.length ? bT('SPIL', 'GAME') + ' ' + sets.join(' + ') : '';
function setupText(short) {
    const m = playMode(), own = bT('egne plader', 'own cards');
    if (m === 'own') return short ? bT('Egne plader', 'Own cards') : bT('Egne plader', 'Own cards');
    const s = setsLabel() || bT('ingen plader', 'no cards');
    // the deck chip is narrow: "SPIL 1 + egne" there, the full text in its tooltip
    return m === 'mix' ? `${s} + ${short ? bT('egne', 'own') : own}` : s;
}

// the game a plate belongs to – kept for older callers: the set it is marked with
const plateGame = plateSet;

// rows complete, numbers hit, and how many more numbers the plate needs to win the current round
function plateStatus(grid, drawn, round = currentRound) {
    const miss = [0, 1, 2].map(r => grid.reduce((s, col) => s + (col[r] && !drawn.has(col[r]) ? 1 : 0), 0));
    const hit = grid.reduce((s, col) => s + col.filter(v => v && drawn.has(v)).length, 0);
    const need = miss.slice().sort((a, b) => a - b).slice(0, round).reduce((s, v) => s + v, 0);
    return { rows: miss.filter(m => m === 0).length, hit, need };
}

const wonThisRound = () => winners.some(w => w.game === gameNo && w.round === currentRound);
const isRegistered = id => winners.some(w => w.game === gameNo && w.round === currentRound && w.id === id);

// After every change of numbers or round: which of the app's plates in this game have won, and how many need one number
// The app does not look for winners itself: the players keep track of their own plates, shout bingo,
// and the caller checks the plate in Verify win. Only the number of the app's plates in play is kept.
function bankoRefresh() {
    bankoState = { candidates: [], near: 0, plates: gamePlates().length };
    renderBankoUI();
}

// --- approving a win (an app plate, or an own plate the caller has checked) ---
function approveWin(id, label) {
    if (!drawnNumbers.length) return;
    id = String(id || '').trim();
    const own = !plateSet(id);
    if (!own && isRegistered(id)) return;
    winners.push({ game: gameNo, round: currentRound, id: own ? '' : id, label: own ? String(label || '').trim().slice(0, 40) : '',
                   num: drawnNumbers[drawnNumbers.length - 1], count: drawnNumbers.length, t: Date.now() });
    saveGame();
    triggerConfetti({ game: gameNo, round: currentRound, who: own ? (label ? String(label).trim().slice(0, 40) : bT('Egen plade', 'Own card')) : bT('Plade ', 'Card ') + id });
    bankoRefresh(false);
}
// own plates: the app cannot see them – the caller has checked the plate and registers the winner (a name is optional).
// An inline field in the banko bar, not a browser prompt (that would show on the projector).
let ownRegOpen = false;
function openOwnRegister() {
    if (!drawnNumbers.length) return showToast(bT('Træk først et tal', 'Draw a number first'));
    ownRegOpen = true; renderBankoUI();
    const inp = document.getElementById('bb-name'); if (inp) inp.focus();
}
function closeOwnRegister() { ownRegOpen = false; renderBankoUI(); }
function submitOwnRegister() {
    const inp = document.getElementById('bb-name');
    const name = inp ? inp.value : '';
    ownRegOpen = false;
    approveWin('', name);
}
const approveOwnPrompt = openOwnRegister;   // older name
// "Banko!" – someone shouts: open the check with the field ready (only own plates: the register field)
function bankoCalled() {
    if (!drawnNumbers.length) return showToast(bT('Træk først et tal', 'Draw a number first'));
    if (playMode() === 'own') return openOwnRegister();
    openVerify();
}
function openVerify() {
    const win = document.getElementById('panel-verify'); if (!win) return;
    if (isMobileUI()) mobileSetTab('panel-verify');
    else if (win.style.display === 'none') toggleWindow('panel-verify');
    else { windows.forEach(w => w.style.zIndex = 100); win.style.zIndex = 500; }
    clearVerify();
    const inp = document.getElementById('verify-id'); if (inp) inp.focus();
}
// the next step after a win: the next round of this game, or the next game
const nextStepText = () => currentRound < 3 ? bT('Videre til ', 'On to ') + roundTxt(currentRound + 1).toLowerCase() : bT('Næste spil', 'Next game');
const nextStepBtn = cls => `<button type="button" class="${cls}" onclick="nextStep()">${nextStepText()}${OPEN_ARROW}</button>`;
function removeWinner(i) {
    if (!winners[i] || !confirm(bT('Fjern denne gevinst fra vinderlisten?', 'Remove this win from the winners list?'))) return;
    winners.splice(i, 1); saveGame(); bankoRefresh(false);
}

// --- moving on: next round of this game, or the next game ---
function nextStep() {
    if (currentRound < 3) setRound(currentRound + 1);
    else newGame();
}
const playedGames = () => Object.keys(gameDraws).map(Number).concat(drawnNumbers.length ? [gameNo] : []);
// "Next game": the first game after every game played so far (the games before keep their numbers)
function newGame() {
    if (!drawnNumbers.length && !playedGames().some(g => g > gameNo)) { showToast(bT(`Spil ${gameNo} er klar – træk det første tal`, `Game ${gameNo} is ready – draw the first number`)); return; }
    const from = gameNo;
    switchGame(Math.max(gameNo, ...playedGames()) + 1);
    showToast(bT(`Spil ${gameNo} er startet`, `Game ${gameNo} started`) + (playMode() !== 'own' ? ' · ' + setupText() : '') + bT(` – spil ${from} er gemt`, ` – game ${from} is kept`));
}
// switch to another game: this game's numbers and aircraft are parked, the other game's come back (empty if new)
function switchGame(n) {
    n = Math.max(1, Math.min(99, n | 0));
    if (n === gameNo) return;
    const snap = gameSnapshot();
    if (snap.drawn.length) gameDraws[gameNo] = snap; else delete gameDraws[gameNo];
    resetGame(true);
    gameNo = n;
    const st = gameDraws[n]; delete gameDraws[n];
    setRound(st ? st.round : 1, true);
    if (st) loadDraws(st);
    saveGame(); bankoRefresh(false);
}
// start this game over: its numbers, aircraft and winners go; the other games are not touched
function resetThisGame() {
    if (!drawnNumbers.length && !winners.some(w => w.game === gameNo)) { showToast(bT(`Spil ${gameNo} er allerede tomt`, `Game ${gameNo} is already empty`)); return; }
    if (!confirm(bT(`Nulstil spil ${gameNo}? Alle trukne tal og vindere i spil ${gameNo} slettes. De andre spil røres ikke.`,
                    `Reset game ${gameNo}? All drawn numbers and winners in game ${gameNo} are deleted. The other games are not touched.`))) return;
    winners = winners.filter(w => w.game !== gameNo);
    resetGame(true); setRound(1, true); saveGame(); bankoRefresh(false);
    showToast(bT(`Spil ${gameNo} er nulstillet – træk det første tal`, `Game ${gameNo} was reset – draw the first number`));
}
function setGameNo(n) { switchGame(n); }   // the arrows next to the game number
function startNextGame() { newGame(); }

// own plates only: nothing to generate or check – those tools are hidden
function applyPlayMode() {
    const m = playMode();
    ['own', 'print', 'mix'].forEach(x => document.body.classList.toggle('play-' + x, m === x));
    if (m === 'own') ['panel-gen', 'panel-verify'].forEach(id => { const w = document.getElementById(id); if (w && w.style.display !== 'none' && typeof closeWindow === 'function') closeWindow(id); });
    if (typeof renderGenLock === 'function') renderGenLock();
    if (typeof renderMobileMore === 'function') try { renderMobileMore(); } catch (e) {}
}

// =====================================================================
// THE EVENING'S STEPS: how is it played → the plates (made and printed) → prizes → ready, start game 1.
// Afterwards the way of playing and the plates are fixed; they change only with a new evening.
// =====================================================================
let evw = null;                    // the steps being filled in (nothing changes until "Start spil 1")
const evSteps = () => ['mode'].concat(evw.mode === 'own' ? [] : ['cards'], ['prizes', 'ready']);
function eveningSummary() {
    if (!evening.done) return bT('Aftenen er ikke gjort klar endnu.', 'The evening has not been set up yet.');
    const m = { print: bT('Printede plader', 'Printed cards'), own: bT('Egne plader', 'Own cards'), mix: bT('Printede og egne plader', 'Printed and own cards') }[evening.mode];
    const sets = availableSets().length, n = Object.keys(generatedCards || {}).length;
    return m + (evening.mode === 'own' ? '' : bT(` · ${n} plader, SPIL 1–${sets}, ${evening.per} ${evening.per > 1 ? 'plader' : 'plade'} ad gangen`, ` · ${n} cards, GAME 1–${sets}, ${evening.per} card${evening.per > 1 ? 's' : ''} at a time`) +
        (cardsMeta.code ? bT(` · kode ${cardsMeta.code}`, ` · code ${cardsMeta.code}`) : ''));
}
// the game-bar button: the evening as it is (fixed), with the way to a new evening
function openEvening() {
    if (!evening.done) return startEvening(true);
    evw = null;
    const el = evOverlay();
    el.innerHTML = `<div class="gs-card" role="dialog" aria-modal="true" aria-labelledby="gs-title" tabindex="-1">
        <div class="gs-head"><h3 id="gs-title">${bT('Aftenens spil', "Tonight's games")}</h3><button type="button" class="gs-x" onclick="closeEvening()" aria-label="${bT('Luk', 'Close')}"><span class="material-icons-outlined">close</span></button></div>
        <div class="ev-sum">${eveningSummary()}</div>
        <div class="gs-note">${bT(`Der spilles spil ${gameNo}` + (playMode() !== 'own' ? ` på ${setsLabel()}-pladerne` + (playMode() === 'mix' ? ' og egne plader' : '') : '') + '. Spillemåden og pladerne ligger fast for aftenen. Vil du lave dem om, så start en ny aften.',
                                   `Game ${gameNo} is being played` + (playMode() !== 'own' ? ` on the ${setsLabel()} cards` + (playMode() === 'mix' ? ' and own cards' : '') : '') + '. The way of playing and the cards are fixed for the evening. To change them, start a new evening.')}</div>
        <div class="gs-actions">${playMode() !== 'own' ? `<button type="button" class="btn-quiet" onclick="reprintCards()">${bT('Print pladerne igen', 'Print the cards again')}</button>` : ''}<button type="button" class="btn-action" id="ev-new" onclick="startEvening()">${bT('Start ny aften', 'Start a new evening')}</button></div>
    </div>`;
    el.classList.add('open'); el.querySelector('.gs-card').focus();
}
function evOverlay() {
    let el = document.getElementById('gameSetup');
    if (!el) {
        el = document.createElement('div'); el.id = 'gameSetup'; el.className = 'gs-overlay';
        el.addEventListener('click', e => { if (e.target === el) closeEvening(); });
        document.body.appendChild(el);
    }
    return el;
}
function closeEvening() { const el = document.getElementById('gameSetup'); if (el) el.classList.remove('open'); evw = null; }
// a new evening: the steps; first = the very first time (nothing to lose, no question)
function startEvening(first) {
    const busy = winners.length || drawnNumbers.length || Object.keys(gameDraws).length;
    if (!first && busy && !confirm(bT('Start en ny aften? Når du trykker "Start spil 1" til sidst, nulstilles alle spil, tal og vindere.',
        'Start a new evening? When you press "Start game 1" at the end, all games, numbers and winners are cleared.'))) return;
    const sm = document.getElementById('totalSmall'), bg = document.getElementById('totalBig');
    evw = { step: 0, mode: evening.mode, per: evening.per, players: evening.players, games: evening.games,
            small: +(sm && sm.value) || evening.small, big: +(bg && bg.value) || evening.big, cards: null, meta: null, from: '', codeErr: '' };
    renderEvening();
    evOverlay().classList.add('open');
}
function evSet(k, v) { evw[k] = v; if (k === 'per' || k === 'players' || k === 'games' || (k === 'mode' && v === 'own')) evClearCards(); renderEvening(k); }
function evClearCards() { evw.cards = null; evw.meta = null; evw.from = ''; }
// number fields: no redraw while typing (that would steal the field); only the note and, for the plates, a new making
function evNum(k, el, min, max) {
    evw[k] = Math.max(min, Math.min(max, el.value | 0));
    const note = document.getElementById('ev-cnote'); if (note) note.textContent = evCardsNote();
    if ((k === 'players' || k === 'games' || k === 'per') && evw.cards) { evClearCards(); setTimeout(() => renderEvening(k), 0); }
}
const evCardsNote = () => bT(`${evw.players * evw.games * evw.per} plader: ${evw.games * evw.per} pr. spiller. Spil 1 spilles på SPIL 1-pladerne, spil 2 på SPIL 2 osv. Pladerne hedder spiller-spil-plade, fx 4-1-${evw.per > 1 ? '2' : '1'}.`,
                             `${evw.players * evw.games * evw.per} cards: ${evw.games * evw.per} per player. Game 1 is played on the GAME 1 cards, game 2 on GAME 2 and so on. Cards are called player-game-card, e.g. 4-1-${evw.per > 1 ? '2' : '1'}.`);
function evGo(d) { const steps = evSteps(); if (d > 0 && !evCanGo()) return; evw.step = Math.max(0, Math.min(steps.length - 1, evw.step + d)); renderEvening(); }
function evMakeCards() {           // make the plates and print them (they replace the old plates at "Start spil 1")
    const made = makeCards(evw.players, evw.games, evw.per);
    evw.cards = made.cards; evw.meta = made.meta; evw.from = '';
    archiveCards(made.cards, made.meta);   // kept at once: printed plates are never lost, even if the steps are cancelled
    printCards(made.cards, made.meta);
    renderEvening();
}
// plates of an earlier evening: picked in the list or found by the code on the plates
function evUseSaved(code) {
    const e = findSavedEvening(code);
    evw.codeIn = code;
    if (!e) { evw.codeErr = normCode(code) ? bT(`Ingen gemt aften med koden ${normCode(code)} i denne browser.`, `No saved evening with the code ${normCode(code)} in this browser.`) : bT('Skriv koden fra pladerne.', 'Type the code from the cards.'); renderEvening('code'); return; }
    const ids = Object.keys(e.cards);
    evw.cards = e.cards; evw.meta = e.meta; evw.from = e.code; evw.codeErr = '';
    evw.per = e.meta.perGame || 1;
    evw.games = e.meta.games || Math.max(...ids.map(id => +id.split('-')[1]));
    evw.players = e.meta.players || Math.max(...ids.map(id => +id.split('-')[0]));
    renderEvening();
}
const evDate = t => new Date(t).toLocaleDateString(currentLang === 'da' ? 'da-DK' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function evSavedHtml() {
    const list = loadSavedEvenings().slice(0, 5);
    return `<div class="ev-saved"><div class="gs-label">${bT('Eller brug plader fra en tidligere aften', 'Or use the cards of an earlier evening')}</div>
        <div class="ev-code"><input type="text" id="ev-code" maxlength="9" autocomplete="off" spellcheck="false" placeholder="${bT('Kode fra pladerne, fx K7MX', 'Code from the cards, e.g. K7MX')}" value="${escapeWinner(evw.codeErr ? evw.codeIn || '' : '')}" onkeydown="if (event.key === 'Enter') evUseSaved(this.value)"><button type="button" class="btn-quiet" id="ev-find" onclick="evUseSaved(document.getElementById('ev-code').value)">${bT('Hent', 'Find')}</button></div>` +
        (evw.codeErr ? `<div class="gs-warn" id="ev-code-err">${evw.codeErr}</div>` : '') +
        (list.length ? `<div class="ev-saved-list">${list.map(e => `<button type="button" class="ev-saved-row" data-code="${e.code}" onclick="evUseSaved('${e.code}')"><b>${e.code}</b><span>${evDate(e.t)} · ${bT(`${e.n} plader · ${e.meta.games || '?'} spil · ${e.meta.perGame || 1} ad gangen`, `${e.n} cards · ${e.meta.games || '?'} games · ${e.meta.perGame || 1} at a time`)}</span></button>`).join('')}</div>` : '') +
        `<div class="gs-note">${bT('Koden står på alle printede plader. Pladerne gemmes i denne browser.', 'The code is printed on every card. The cards are kept in this browser.')}</div></div>`;
}
function evCanGo() {
    const step = evSteps()[evw.step];
    if (step === 'cards') return !!evw.cards;
    return true;
}
function renderEvening(focusKey) {
    const el = evOverlay(), steps = evSteps(), step = steps[evw.step], last = evw.step === steps.length - 1;
    const names = { mode: bT('Spillemåde', 'How to play'), cards: bT('Plader', 'Cards'), prizes: bT('Gaver', 'Prizes'), ready: bT('Klar', 'Ready') };
    const dots = `<ol class="ev-steps">${steps.map((x, i) => `<li class="${i === evw.step ? 'on' : i < evw.step ? 'done' : ''}">${names[x]}</li>`).join('')}</ol>`;
    let body = '';
    if (step === 'mode') {
        const modes = [
            ['print', 'print', bT('Printede plader', 'Printed cards'), bT('Appen laver og printer pladerne. Når nogen råber banko, tjekker du pladen i appen.', 'The app makes and prints the cards. When someone calls bingo, you check the card in the app.')],
            ['own', 'style', bT('Egne plader', 'Own cards'), bT('Spillerne har deres egne plader. Du godkender vinderen.', 'The players bring their own cards. You approve the winner.')],
            ['mix', 'join_inner', bT('Begge dele', 'Both'), bT('Printede og egne plader i samme spil.', 'Printed and own cards in the same game.')]];
        body = `<div class="gs-label">${bT('Hvordan spilles der i aften?', 'How is it played tonight?')}</div>
            <div class="gs-modes">${modes.map(([m, ic, t, x]) => `<button type="button" class="gs-mode${evw.mode === m ? ' on' : ''}" aria-pressed="${evw.mode === m}" data-mode="${m}" onclick="evSet('mode','${m}')"><span class="material-icons-outlined">${ic}</span><b>${t}</b><span>${x}</span></button>`).join('')}</div>` +
            (evw.mode === 'own' ? '' : `<div class="gs-label">${bT('Plader pr. spiller i hvert spil', 'Cards per player in each game')}</div>
            <div class="gs-sets"><button type="button" class="gs-set${evw.per === 1 ? ' on' : ''}" aria-pressed="${evw.per === 1}" onclick="evSet('per',1)">${bT('Én plade ad gangen', 'One card at a time')}</button><button type="button" class="gs-set${evw.per > 1 ? ' on' : ''}" aria-pressed="${evw.per > 1}" onclick="evSet('per',${Math.max(2, evw.per)})">${bT('Flere plader ad gangen', 'Several cards at a time')}</button>` +
            (evw.per > 1 ? `<label class="ev-num">${bT('Antal', 'Number')} <input type="number" id="ev-per" min="2" max="6" value="${evw.per}" oninput="evNum('per', this, 2, 6)"></label>` : '') + '</div>');
    } else if (step === 'cards') {
        const n = evw.cards ? Object.keys(evw.cards).length : 0;
        body = `<div class="ev-grid">
            <label>${bT('Antal spillere', 'Number of players')}<input type="number" id="ev-players" min="1" max="500" value="${evw.players}" oninput="evNum('players', this, 1, 500)"></label>
            <label>${bT('Antal spil', 'Number of games')}<input type="number" id="ev-games" min="1" max="30" value="${evw.games}" oninput="evNum('games', this, 1, 30)"></label></div>
            <div class="gs-note" id="ev-cnote">${evCardsNote()}</div>` +
            (evw.cards ? `<div class="ev-ok"><span class="material-icons-outlined">check_circle</span><span>${evw.from
                    ? bT(`Pladerne fra aften <b>${evw.from}</b> bruges: ${n} plader, ${evw.per} ad gangen.`, `The cards of evening <b>${evw.from}</b> are used: ${n} cards, ${evw.per} at a time.`)
                    : bT(`${n} plader er lavet og sendt til print. Aftenens kode er <b>${evw.meta.code}</b>.`, `${n} cards made and sent to print. The evening's code is <b>${evw.meta.code}</b>.`)}</span>
                <button type="button" class="btn-quiet" onclick="printCards(evw.cards, evw.meta)">${bT('Print igen', 'Print again')}</button><button type="button" class="btn-quiet" id="ev-other" onclick="evClearCards(); renderEvening()">${bT('Vælg andre', 'Choose others')}</button></div>`
                       : `<button type="button" class="btn-action ev-make" id="ev-make" onclick="evMakeCards()">${bT('Lav og print plader', 'Make and print cards')}</button>` + evSavedHtml());
    } else if (step === 'prizes') {
        body = `<div class="gs-label">${bT('Gaver', 'Prizes')}</div>
            <div class="ev-grid"><label>${bT('Små gaver', 'Small prizes')}<input type="number" id="ev-small" min="0" max="500" value="${evw.small}" oninput="evNum('small', this, 0, 500)"></label>
            <label>${bT('Store gaver', 'Big prizes')}<input type="number" id="ev-big" min="0" max="500" value="${evw.big}" oninput="evNum('big', this, 0, 500)"></label></div>
            <div class="gs-note">${bT('Gavefordelingen trækker gavenumre fra 1 til antallet. 0 = ingen gaver af den slags.', 'The prize draw picks prize numbers from 1 to the number. 0 = no prizes of that kind.')}</div>`;
    } else {
        const m = { print: bT('Printede plader', 'Printed cards'), own: bT('Egne plader', 'Own cards'), mix: bT('Printede og egne plader', 'Printed and own cards') }[evw.mode];
        const nc = evw.cards ? Object.keys(evw.cards).length : 0;
        body = `<ul class="ev-list"><li><span>${bT('Spillemåde', 'How to play')}</span><b>${m}</b></li>` +
            (evw.mode === 'own' ? '' : `<li><span>${bT('Plader', 'Cards')}</span><b>${bT(`${nc} plader · ${evw.per} ad gangen`, `${nc} cards · ${evw.per} at a time`)}</b></li>` + (evw.meta && evw.meta.code ? `<li><span>${bT('Kode', 'Code')}</span><b class="ev-codeval">${evw.meta.code}</b></li>` : '')) +
            `<li><span>${bT('Gaver', 'Prizes')}</span><b>${bT(`${evw.small} små · ${evw.big} store`, `${evw.small} small · ${evw.big} big`)}</b></li></ul>
            <div class="gs-note">${bT('Spillemåden og pladerne ligger fast resten af aftenen.', 'The way of playing and the cards stay fixed for the rest of the evening.')}</div>` +
            (winners.length || drawnNumbers.length || Object.keys(gameDraws).length ? `<div class="gs-warn">${bT('Alle spil, tal og vindere fra den forrige aften bliver nulstillet.', 'All games, numbers and winners from the previous evening are cleared.')}</div>` : '');
    }
    el.innerHTML = `<div class="gs-card" role="dialog" aria-modal="true" aria-labelledby="gs-title" tabindex="-1">
        <div class="gs-head"><h3 id="gs-title">${bT('Ny aften', 'New evening')}</h3><button type="button" class="gs-x" onclick="closeEvening()" aria-label="${bT('Luk', 'Close')}"><span class="material-icons-outlined">close</span></button></div>
        ${dots}${body}
        <div class="gs-actions">${evw.step ? `<button type="button" class="btn-quiet" id="ev-back" onclick="evGo(-1)">${bT('Tilbage', 'Back')}</button>` : `<button type="button" class="btn-quiet" id="ev-cancel" onclick="closeEvening()">${bT('Annullér', 'Cancel')}</button>`}
        <button type="button" class="btn-action" id="ev-next" onclick="${last ? 'finishEvening()' : 'evGo(1)'}"${evCanGo() ? '' : ' disabled'}>${last ? bT('Start spil 1', 'Start game 1') : bT('Næste', 'Next')}</button></div>
    </div>`;
    const f = focusKey && el.querySelector('#ev-' + focusKey); (f || el.querySelector('.gs-card')).focus();   // not a button: Space (draw) must not press it
}
function finishEvening() {
    const w = evw; if (!w) return;
    if (w.mode !== 'own' && w.cards) {
        generatedCards = w.cards; cardsMeta = w.meta;
        try { localStorage.setItem('bingoGeneratedCards', JSON.stringify(generatedCards)); localStorage.setItem('bingoCardsMeta', JSON.stringify(cardsMeta)); } catch (e) {}
        archiveCards(w.cards, w.meta);
    }
    evening = { done: true, mode: w.mode, per: w.mode === 'own' ? 1 : w.per, players: w.players, games: w.games, small: w.small, big: w.big, t: Date.now(), code: w.mode === 'own' ? '' : w.meta.code };
    saveEvening();
    closeEvening();
    const sm = document.getElementById('totalSmall'), bg = document.getElementById('totalBig');
    if (sm) { sm.value = w.small; initPrizes('small'); } if (bg) { bg.value = w.big; initPrizes('big'); }
    winners = []; gameDraws = {};
    resetGame(true); gameNo = 1; setRound(1, true);
    applyPlayMode(); updateVerifyEmptyState(); saveGame(); bankoRefresh(false);
    if (isMobileUI()) mobileSetTab('draw');   // on the phone: straight to the draw button
    const ready = () => showToast(bT('Aftenen er klar – spil 1', 'The evening is ready – game 1') + (playMode() !== 'own' ? ' · ' + setupText() : ''));
    if (typeof playIntro === 'function' && playIntro(ready)) return;   // the new evening starts with the radar intro; the message comes after it
    revealGame();                             // intro off: the game's parts animate in
    ready();
}
function resetEvening() { startEvening(); }

// --- what the caller sees ---
function renderBankoUI() {
    swapText(document.getElementById('gameNoLabel'), String(gameNo));
    document.body.classList.toggle('evening-done', !!evening.done);   // prizes were set in the evening's steps
    const gp = document.getElementById('gameSetupText');
    if (gp) { swapText(gp, evening.done ? setupText(true) : bT('Gør aftenen klar', 'Set up the evening')); gp.parentElement.title = bT(`Hvordan spil ${gameNo} spilles`, `How game ${gameNo} is played`) + (evening.done ? ': ' + setupText() : '') + (bankoState.plates ? ' · ' + bT(`${bankoState.plates} af appens plader er med`, `${bankoState.plates} of the app's cards in play`) : ''); }
    const wb = document.getElementById('winnersCount'); if (wb) wb.textContent = winners.length ? String(winners.length) : '';
    const bar = document.getElementById('bankoBar');
    if (bar) {
        const parts = [], m = playMode(), keep = document.getElementById('bb-name');
        if (ownRegOpen && drawnNumbers.length) {
            parts.push(`<label class="bb-reg"><span>${bT('Vinder', 'Winner')}</span><input id="bb-name" type="text" maxlength="40" autocomplete="off" placeholder="${bT('Navn eller pladenr. (kan være tomt)', 'Name or card no. (may be empty)')}" onkeydown="if(event.key==='Enter')submitOwnRegister();if(event.key==='Escape')closeOwnRegister()"></label>`,
                `<button type="button" class="bb-ok" onclick="submitOwnRegister()">${bT('Godkend gevinst', 'Approve win')}</button>`,
                `<button type="button" class="bb-cancel" onclick="closeOwnRegister()">${bT('Fortryd', 'Cancel')}</button>`);
        } else {
            ownRegOpen = false;
            if (drawnNumbers.length && m !== 'own') parts.push(`<button type="button" class="bb-check" onclick="openVerify()"><span class="material-icons-outlined">fact_check</span>${bT('Tjek plade', 'Check card')}</button>`);
            if (drawnNumbers.length && m !== 'print') parts.push(`<button type="button" class="bb-own" onclick="openOwnRegister()"><span class="material-icons-outlined">how_to_reg</span>${m === 'own' ? bT('Registrér vinder', 'Register winner') : bT('Egen plade', 'Own card')}</button>`);
            if (wonThisRound()) parts.push(nextStepBtn('bb-next'));
        }
        bar.innerHTML = parts.join('');
        bar.classList.toggle('show', parts.length > 0);
        bar.classList.toggle('reg', ownRegOpen);
        const ni = document.getElementById('bb-name'); if (ni && keep) ni.value = keep.value;
    }
    renderWinners();
    if (typeof renderStage === 'function') renderStage();
}
function winnerText(w) {
    return w.id ? bT(`Plade ${w.id}`, `Card ${w.id}`) : bT('Egen plade', 'Own card') + (w.label ? ` (${w.label})` : '');
}
function renderWinners() {
    const el = document.getElementById('winnersList'); if (!el) return;
    if (!winners.length) { el.innerHTML = `<div class="wn-empty">${bT('Ingen gevinster endnu. Godkendte gevinster kommer på listen her.', 'No wins yet. Approved wins are listed here.')}</div>`; return; }
    const games = [...new Set(winners.map(w => w.game))].sort((a, b) => a - b);
    el.innerHTML = games.map(g => `<div class="wn-game"><div class="wn-head">${bT('Spil', 'Game')} ${g}</div>` +
        winners.map((w, i) => [w, i]).filter(([w]) => w.game === g).map(([w, i]) => `<div class="wn-row"><span class="wn-round">${roundTxt(w.round)}</span><span class="wn-who">${escapeWinner(winnerText(w))}</span>` +
            `<span class="wn-num">${bT('på', 'on')} ${w.num} · ${w.count} ${bT('tal', 'numbers')}</span><button type="button" class="wn-del" title="${bT('Fjern', 'Remove')}" onclick="removeWinner(${i})"><span class="material-icons-outlined">close</span></button></div>`).join('') + '</div>').join('');
}
const escapeWinner = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// the winners on the big screen
function toggleStageWinners(on) {
    const v = on === undefined ? !document.body.classList.contains('stage-winners') : !!on;
    if (v && !document.body.classList.contains('stage-open')) toggleStage(true);
    document.body.classList.toggle('stage-winners', v);
    renderStage();
}
function stageWinnersHtml() {
    if (!winners.length) return `<div class="sw-empty">${bT('Ingen gevinster endnu', 'No wins yet')}</div>`;
    const games = [...new Set(winners.map(w => w.game))].sort((a, b) => a - b);
    return `<div class="sw-title">${bT('Aftenens vindere', "Tonight's winners")}</div>` + games.map(g => `<div class="sw-game"><div class="sw-head">${bT('Spil', 'Game')} ${g}</div>` +
        winners.filter(w => w.game === g).map(w => `<div class="sw-row"><span>${roundTxt(w.round)}</span><b>${escapeWinner(winnerText(w))}</b><span>${bT('på', 'on')} ${w.num}</span></div>`).join('') + '</div>').join('');
}
