// Bingo Watch – banko.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// GAMES, PLATES AND WINNERS
// An evening is a row of games (no upper limit). Each game runs 1 row → 2 rows → full card on the same numbers;
// the next game starts with new numbers. Before a game the caller chooses how it is played (the game setup):
//   print – plates made by the card generator. They are numbered player-set-plate ("22-1-2"): the set is printed on
//           the plate as "SPIL 1", and the caller chooses which set(s) are in play – any set, also one used before,
//           and several at once to play more plates at a time. The app knows these plates and checks them after every number.
//   own   – plates the players bring. The app cannot see them, so the card generator and Verify win are hidden and
//           the caller registers the winner.
//   mix   – both: the app checks its own plates and never claims there is no winner; the caller checks the rest.
// Every approved win goes on the evening's winners list.
// =====================================================================
let gameNo = 1;                    // the game being played
let winners = [];                  // { game, round, id ('' = own plate), label, num (deciding number), count (numbers drawn), t }
let cardsMeta = { perGame: 1, games: 0 };
try { const m = JSON.parse(localStorage.getItem('bingoCardsMeta') || 'null'); if (m && m.perGame > 0) cardsMeta = m; } catch (e) {}
// How the current game is played: 'print' (the app's printed plates), 'own' (plates the players bring), 'mix' (both),
// and which printed sets are in play ("SPIL 1" plates = set 1). '' = not chosen yet: printed when there are plates.
let gameSetup = { mode: '', sets: [] };
let bankoState = { candidates: [], near: 0, plates: 0 };
const bankoAnnounced = new Set();  // "game:round:id" already announced (sound, autopilot stop) – once each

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
// What the caller typed → a plate id ("22.1.2", "22,1,2", "22 1 2", "#22-1-2" → "22-1-2"), or null if it is not one
function cardId(raw) {
    const parts = String(raw || '').trim().replace(/^#/, '').split(/[\s.,\-\/:;]+/).filter(Boolean);
    if (parts.length < 2 || parts.length > 3 || !parts.every(x => /^\d{1,3}$/.test(x))) return null;
    const id = parts.map(Number).join('-');
    return parts.length === 3 ? id : (cardsMeta.alias && cardsMeta.alias[id]) || id + '-1';
}
const plateSet = id => (generatedCards && generatedCards[id]) ? +String(id).split('-')[1] : 0;   // 0 = not a plate of this app
function availableSets() { return [...new Set(Object.keys(generatedCards || {}).map(id => +id.split('-')[1]).filter(n => n > 0))].sort((a, b) => a - b); }
function playMode() { return gameSetup.mode || (Object.keys(generatedCards || {}).length ? 'print' : 'own'); }
function setsInPlay() {
    if (playMode() === 'own') return [];
    const all = availableSets(), s = (gameSetup.sets || []).filter(n => all.includes(n));
    return s.length ? s : all.length ? [all[(gameNo - 1) % all.length]] : [];
}
const plateInPlay = id => setsInPlay().includes(plateSet(id));
function gamePlates() { return Object.keys(generatedCards || {}).filter(plateInPlay); }
const setsLabel = (sets = setsInPlay()) => sets.length ? bT('SPIL', 'GAME') + ' ' + sets.join(' + ') : '';
function setupText(short) {
    const m = playMode(), own = bT('egne plader', 'own cards');
    if (m === 'own') return short ? bT('Egne plader', 'Own cards') : bT('Egne plader', 'Own cards');
    const s = setsLabel() || bT('ingen plader', 'no cards');
    return m === 'mix' ? `${s} + ${own}` : s;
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
function bankoRefresh(announce) {
    const drawn = new Set(drawnNumbers), plates = gamePlates();
    const cand = [], last = drawnNumbers[drawnNumbers.length - 1];
    let near = 0;
    plates.forEach(id => {
        const s = plateStatus(generatedCards[id], drawn);
        if (s.need === 0 && drawnNumbers.length) { if (!isRegistered(id)) cand.push(id); }
        else if (s.need === 1) near++;
    });
    bankoState = { candidates: cand, near, plates: plates.length };
    const fresh = cand.filter(id => !bankoAnnounced.has(`${gameNo}:${currentRound}:${id}`));
    fresh.forEach(id => bankoAnnounced.add(`${gameNo}:${currentRound}:${id}`));
    if (announce && fresh.length) {
        if (autopilotInterval) toggleAutopilot();          // don't draw past a winner
        playSound('chime');
        showToast(bT(`${fresh.length > 1 ? 'Plader' : 'Plade'} ${fresh.join(', ')} har ${roundTxt(currentRound).toLowerCase()} på ${last}`,
                     `${fresh.length > 1 ? 'Cards' : 'Card'} ${fresh.join(', ')} ${fresh.length > 1 ? 'have' : 'has'} ${roundTxt(currentRound).toLowerCase()} on ${last}`));
    }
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
    triggerConfetti();
    bankoRefresh(false);
}
// own plates: the app cannot see them – the caller has checked the plate and registers the winner (a name is optional)
function approveOwnPrompt() {
    const name = prompt(bT('Vinderens navn eller pladenummer (kan være tomt):', "The winner's name or card number (may be empty):"), '');
    if (name !== null) approveWin('', name);
}
function removeWinner(i) {
    if (!winners[i] || !confirm(bT('Fjern denne gevinst fra vinderlisten?', 'Remove this win from the winners list?'))) return;
    winners.splice(i, 1); saveGame(); bankoRefresh(false);
}

// --- moving on: next round of this game, or the next game ---
// quick = from the caller screen: the next game starts right away with the next plates; otherwise the setup opens
function nextStep(quick) {
    if (currentRound < 3) setRound(currentRound + 1);
    else if (quick) startNextGame(true);
    else openGameSetup('next');
}
function nextSets(sets) {          // SPIL 1 → SPIL 2 → SPIL 3 → SPIL 1 …; two sets at a time move on by two
    const all = availableSets(); if (!all.length) return [];
    if (!sets.length) return [all[0]];
    return [...new Set(sets.map(s => all[(all.indexOf(s) + sets.length) % all.length]))].sort((a, b) => a - b);
}
function startNextGame(sure) {
    if (!sure) return openGameSetup('next');
    applyGameSetup({ mode: playMode(), sets: nextSets(setsInPlay()) }, true);
}
function applyGameSetup(setup, next) {
    if (next) { gameNo++; resetGame(true); setRound(1, true); }
    gameSetup = { mode: setup.mode, sets: (setup.sets || []).slice().sort((a, b) => a - b) };
    applyPlayMode();
    saveGame(); bankoRefresh(false);
    showToast((next ? bT(`Spil ${gameNo} er startet · `, `Game ${gameNo} started · `) : bT(`Spil ${gameNo}: `, `Game ${gameNo}: `)) + setupText());
}
function setGameNo(n) {             // correct the game number by hand (the numbers stay)
    gameNo = Math.max(1, Math.min(99, n | 0));
    saveGame(); bankoRefresh(false);
}
function resetEvening() {
    if (!confirm(bT('Start aftenen forfra? Spillet går tilbage til spil 1, vinderlisten tømmes og de trukne tal nulstilles.',
        'Start the evening over? Back to game 1, the winners list is emptied and the drawn numbers are cleared.'))) return;
    winners = []; gameNo = 1; bankoAnnounced.clear();
    gameSetup = { mode: gameSetup.mode, sets: [] };
    resetGame(true); setRound(1, true); saveGame(); bankoRefresh(false);
    openGameSetup('edit');
}

// with own plates only there is nothing to generate or check: those tools are hidden
function applyPlayMode() {
    const m = playMode();
    ['own', 'print', 'mix'].forEach(x => document.body.classList.toggle('play-' + x, m === x));
    if (m === 'own') ['panel-gen', 'panel-verify'].forEach(id => { const w = document.getElementById(id); if (w && w.style.display !== 'none' && typeof closeWindow === 'function') closeWindow(id); });
    if (typeof renderMobileMore === 'function') try { renderMobileMore(); } catch (e) {}
}

// --- the game setup: how is game N played? ---
let gsKind = 'edit', gsDraft = { mode: 'print', sets: [] };
function openGameSetup(kind = 'edit') {
    gsKind = kind;
    const cur = { mode: playMode(), sets: setsInPlay() };
    gsDraft = kind === 'next' ? { mode: cur.mode, sets: nextSets(cur.sets) } : { mode: cur.mode, sets: cur.sets.slice() };
    let el = document.getElementById('gameSetup');
    if (!el) {
        el = document.createElement('div'); el.id = 'gameSetup'; el.className = 'gs-overlay';
        el.addEventListener('click', e => { if (e.target === el) closeGameSetup(); });
        el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeGameSetup(); } });
        document.body.appendChild(el);
    }
    renderGameSetup();
    el.classList.add('open');
    const c = el.querySelector('.gs-card'); if (c) c.focus();   // not the start button: Space (draw) must not start a new game
}
function closeGameSetup() { const el = document.getElementById('gameSetup'); if (el) el.classList.remove('open'); }
function gsSetMode(m) { gsDraft.mode = m; if (m !== 'own' && !gsDraft.sets.length) gsDraft.sets = setsInPlay().length ? setsInPlay() : availableSets().slice(0, 1); renderGameSetup(); }
function gsToggleSet(n) { const i = gsDraft.sets.indexOf(n); if (i >= 0) gsDraft.sets.splice(i, 1); else gsDraft.sets.push(n); gsDraft.sets.sort((a, b) => a - b); renderGameSetup(); }
function gsMakeCards() {           // printed plates chosen but none made yet: go to the generator
    gameSetup = { mode: gsDraft.mode === 'own' ? 'print' : gsDraft.mode, sets: [] };
    applyPlayMode(); saveGame(); closeGameSetup();
    if (typeof isMobileUI === 'function' && isMobileUI()) mobileSetTab('panel-gen');
    else { const w = document.getElementById('panel-gen'); if (!w || w.style.display === 'none') toggleWindow('panel-gen'); }
}
function gameSetupStart() {
    const d = gsDraft;
    if (d.mode !== 'own' && !d.sets.length) return;
    closeGameSetup();
    applyGameSetup(d, gsKind === 'next');
}
function renderGameSetup() {
    const el = document.getElementById('gameSetup'); if (!el) return;
    const d = gsDraft, next = gsKind === 'next', n = next ? gameNo + 1 : gameNo, all = availableSets();
    const modes = [
        ['print', 'print', bT('Printede plader', 'Printed cards'), bT('Plader fra Pladegenerator. Appen finder banko og kan tjekke pladerne.', 'Cards from the card generator. The app finds bingo and can check the cards.')],
        ['own', 'style', bT('Egne plader', 'Own cards'), bT('Spillerne har deres egne plader. Du godkender vinderen.', 'The players bring their own cards. You approve the winner.')],
        ['mix', 'join_inner', bT('Begge dele', 'Both'), bT('Printede og egne plader i samme spil.', 'Printed and own cards in the same game.')]];
    const per = cardsMeta.perGame || 1, count = d.sets.length * per;
    let sets = '';
    if (d.mode !== 'own') {
        sets = `<div class="gs-label">${bT('Hvilke plader spilles der på?', 'Which cards are played?')}</div>` + (all.length
            ? `<div class="gs-sets">${all.map(x => `<button type="button" class="gs-set${d.sets.includes(x) ? ' on' : ''}" aria-pressed="${d.sets.includes(x)}" onclick="gsToggleSet(${x})">${bT('SPIL', 'GAME')} ${x}</button>`).join('')}</div>
               <div class="gs-note">${count ? bT(`Hver spiller spiller på ${count} ${count > 1 ? 'plader' : 'plade'} ad gangen.`, `Each player plays ${count} card${count > 1 ? 's' : ''} at a time.`) : bT('Vælg mindst én.', 'Choose at least one.')} ${bT('Vælg flere for at spille flere plader ad gangen.', 'Choose several to play more cards at a time.')}</div>`
            : `<div class="gs-note">${bT('Der er ingen printede plader endnu.', 'There are no printed cards yet.')}</div><button type="button" class="btn-quiet gs-make" onclick="gsMakeCards()">${bT('Lav plader', 'Make cards')}</button>`);
    }
    const warn = next && drawnNumbers.length ? `<div class="gs-warn">${bT(`De ${drawnNumbers.length} trukne tal bliver nulstillet. Vinderlisten bliver.`, `The ${drawnNumbers.length} drawn numbers will be cleared. The winners list stays.`)}</div>` : '';
    const can = d.mode === 'own' || d.sets.length > 0;
    el.innerHTML = `<div class="gs-card" role="dialog" aria-modal="true" aria-labelledby="gs-title" tabindex="-1">
        <div class="gs-head"><h3 id="gs-title">${bT(`Spil ${n} – hvordan spilles der?`, `Game ${n} – how is it played?`)}</h3><button type="button" class="gs-x" onclick="closeGameSetup()" aria-label="${bT('Luk', 'Close')}"><span class="material-icons-outlined">close</span></button></div>
        <div class="gs-modes">${modes.map(([m, ic, t, x]) => `<button type="button" class="gs-mode${d.mode === m ? ' on' : ''}" aria-pressed="${d.mode === m}" data-mode="${m}" onclick="gsSetMode('${m}')"><span class="material-icons-outlined">${ic}</span><b>${t}</b><span>${x}</span></button>`).join('')}</div>
        ${sets}${warn}
        <div class="gs-actions"><button type="button" class="btn-quiet" id="gs-cancel" onclick="closeGameSetup()">${bT('Annullér', 'Cancel')}</button><button type="button" class="btn-action" id="gs-start" onclick="gameSetupStart()"${can ? '' : ' disabled'}>${next ? bT(`Start spil ${n}`, `Start game ${n}`) : bT('Gem', 'Save')}</button></div>
    </div>`;
}

// --- what the caller sees ---
function renderBankoUI() {
    const gl = document.getElementById('gameNoLabel'); if (gl) gl.textContent = gameNo;
    const gp = document.getElementById('gameSetupText');
    if (gp) { gp.textContent = setupText(true); gp.parentElement.title = bT(`Hvordan spil ${gameNo} spilles`, `How game ${gameNo} is played`) + (bankoState.plates ? ' · ' + bT(`${bankoState.plates} af appens plader er med`, `${bankoState.plates} of the app's cards in play`) : ''); }
    const wb = document.getElementById('winnersCount'); if (wb) wb.textContent = winners.length ? String(winners.length) : '';
    const bar = document.getElementById('bankoBar');
    if (bar) {
        const c = bankoState.candidates, parts = [];
        if (c.length) parts.push(`<div class="bb-found"><span class="material-icons-outlined">emoji_events</span><span class="bb-text">${bT(c.length > 1 ? 'Banko på' : 'Banko på plade', c.length > 1 ? 'Bingo on' : 'Bingo on card')} <b>${c.join(', ')}</b> · ${roundTxt(currentRound).toLowerCase()}</span>${c.map(id => `<button type="button" class="bb-btn" onclick="approveWin('${id}')">${bT('Godkend', 'Approve')} ${c.length > 1 ? id : ''}</button>`).join('')}</div>`);
        if (drawnNumbers.length && playMode() !== 'print') parts.push(`<button type="button" class="bb-own" onclick="approveOwnPrompt()"><span class="material-icons-outlined">how_to_reg</span>${playMode() === 'own' ? bT('Registrér vinder', 'Register winner') : bT('Registrér egen plade', 'Register own card')}</button>`);
        if (wonThisRound()) parts.push(`<button type="button" class="bb-next" onclick="nextStep()">${currentRound < 3 ? bT('Videre til ', 'On to ') + roundTxt(currentRound + 1).toLowerCase() : bT(`Næste spil`, `Next game`)}<span class="material-icons-outlined">arrow_forward</span></button>`);
        bar.innerHTML = parts.join('');
        bar.classList.toggle('show', parts.length > 0);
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
