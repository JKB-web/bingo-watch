// Bingo Watch – tools.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// --- SHARED MODERN ANIMATIONS: slot reel + particle burst ---
const prefersReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Rolls a vertical "slot reel" of random values that eases out and lands on finalText. Resolves when it has landed.
function spinReel(container, finalText, randomText, opts = {}) {
    const items = opts.items || 26, duration = prefersReducedMotion() ? 300 : (opts.duration || 1900);
    container.classList.remove('reel-won');
    const reel = document.createElement('div');
    reel.className = 'reel';
    const strip = document.createElement('div');
    strip.className = 'reel-strip';
    let last = null;
    for (let i = 0; i < items - 1; i++) {
        let t = randomText(); let guard = 0;
        while (t === last && guard++ < 5) t = randomText();
        last = t;
        const it = document.createElement('div'); it.className = 'reel-item'; it.textContent = t; strip.appendChild(it);
    }
    const fin = document.createElement('div'); fin.className = 'reel-item reel-final'; fin.textContent = finalText; strip.appendChild(fin);
    reel.appendChild(strip);
    container.innerHTML = ''; container.appendChild(reel);
    const h = reel.getBoundingClientRect().height || 48;
    strip.style.transition = 'none'; strip.style.transform = 'translateY(0)';
    void strip.offsetHeight;
    strip.style.transition = `transform ${duration}ms cubic-bezier(0.12, 0.8, 0.14, 1)`;
    strip.style.transform = `translateY(${-(items - 1) * h}px)`;
    // soft ticks that slow down with the reel
    if (opts.ticks !== false && !prefersReducedMotion()) {
        [0, 90, 190, 300, 430, 590, 790, 1050, 1380].forEach(ms => { if (ms < duration - 200) setTimeout(() => playSound('tick'), ms); });
    }
    return new Promise(res => setTimeout(() => {
        // keep only the landed value (same position), so nothing from the strip can show afterwards
        strip.style.transition = 'none'; strip.style.transform = 'none';
        strip.replaceChildren(fin);
        container.classList.add('reel-won');
        if (opts.burst !== false) particleBurst(container);
        res();
    }, duration + 40));
}
function particleBurst(anchor, n = 14) {
    if (prefersReducedMotion()) return;
    const host = document.createElement('div'); host.className = 'burst';
    for (let i = 0; i < n; i++) {
        const d = document.createElement('i');
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, r = 38 + Math.random() * 30;
        d.style.setProperty('--dx', `${Math.cos(a) * r}px`); d.style.setProperty('--dy', `${Math.sin(a) * r}px`);
        d.style.animationDelay = `${Math.random() * 60}ms`;
        host.appendChild(d);
    }
    anchor.appendChild(host);
    setTimeout(() => host.remove(), 1000);
}

// --- TIE BREAKER LOGIC ---
let tieBusy = false;
function resolveTie() {
    if (tieBusy) return;
    const count = parseInt(document.getElementById('tie-count').value);
    const resultDisplay = document.getElementById('tie-result');
    const label = currentLang === 'da' ? 'Spiller' : 'Player';
    if (!(count >= 2)) {
        resultDisplay.innerHTML = `<div class="reel-idle">${currentLang === 'da' ? 'Mindst 2 spillere' : 'Need 2+ players'}</div>`;
        return;
    }
    tieBusy = true;
    const winner = Math.floor(Math.random() * count) + 1;
    spinReel(resultDisplay, `${label} ${winner}`, () => `${label} ${Math.floor(Math.random() * count) + 1}`, { duration: 2300 })
        .then(() => { playSound('fanfare'); tieBusy = false; });
}

// --- LANGUAGE ---
function applyLanguageTo(root) {
    const t = translations[currentLang];
    root.querySelectorAll('[data-lang]').forEach(el => { const v = t[el.getAttribute('data-lang')]; if (v) el.innerText = v; });
    root.querySelectorAll('[data-lang-html]').forEach(el => { const v = t[el.getAttribute('data-lang-html')]; if (v) el.innerHTML = v; });
    root.querySelectorAll('[data-lang-ph]').forEach(el => { const v = t[el.getAttribute('data-lang-ph')]; if (v) el.placeholder = v; });
    root.querySelectorAll('[data-lang-title]').forEach(el => { const v = t[el.getAttribute('data-lang-title')]; if (v) el.title = v; });
    root.querySelectorAll('[data-lang-tip]').forEach(el => { const v = t[el.getAttribute('data-lang-tip')]; if (v) el.setAttribute('data-tip', v); });
}
function setLanguage(lang) {
    currentLang = lang;
    const t = translations[lang];
    document.documentElement.lang = lang;
    applyLanguageTo(document);
    if (typeof refreshAirportCard === 'function') refreshAirportCard();
    document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('active', b.getAttribute('data-set-lang') === lang));
    const sel = document.querySelector('#tab-general select.select-input'); if (sel) sel.value = lang;
    document.querySelector('.banko-text').innerText = t.bankoMsg;
    const currentNum = document.getElementById('currentNumber').innerText;
    if (currentNum !== '--') {
        const num = parseInt(currentNum);
        const lingoText = bingoLingoData[lang][num] || `${t.lingoDefault} ${num}`;
        document.getElementById('lingoText').innerHTML = `<span style="color:var(--accent-orange); font-weight:bold;">${lingoText}</span>`;
    } else {
        document.getElementById('lingoText').innerText = t.systemReady;
    }
    if (typeof syncWxMenuUI === 'function') { syncWxMenuUI(); setWxStatus(); }
    if (typeof renderDock === 'function') {
        renderDock();
        document.querySelectorAll('.dock-btn').forEach(b => { const w = document.getElementById(b.dataset.itemId); b.classList.toggle('active', !!w && w.classList.contains('window') && w.style.display !== 'none' && !isMobileUI()); });
    }
    if (focusedFlightNum !== null && activePlaneMarkers[focusedFlightNum]) openFlightFocus(focusedFlightNum);
    updateTrackPill();
    if (typeof updateVerifyEmptyState === 'function') updateVerifyEmptyState();
    if (typeof updateRecent === 'function') updateRecent();
    if (typeof renderBriefingNews === 'function') renderBriefingNews();
    if (typeof updateWxLegend === 'function') updateWxLegend();
    if (document.body.classList.contains('manual-open') && typeof renderManual === 'function') renderManual();
    if (typeof renderBankoUI === 'function') renderBankoUI();
    if (typeof saveGame === 'function') saveGame();
}

// --- PRIZES LOGIC ---
let prizePools = { small: [], big: [] };
function initPrizes(type) {
    const countInput = document.getElementById(type === 'small' ? 'totalSmall' : 'totalBig');
    const count = parseInt(countInput.value) || 0;
    prizePools[type] = Array.from({length: count}, (_, i) => i + 1);
    document.getElementById(type === 'small' ? 'smallCount' : 'bigCount').innerText = `${count}`;
    document.getElementById(type === 'small' ? 'resSmall' : 'resBig').innerHTML = '<div class="reel-idle">--</div>';
    showToast(currentLang === 'da' ? "Gavepulje nulstillet" : "Prize pool reset");
}
const prizeBusy = { small: false, big: false };
function drawPrize(type) {
    if (prizeBusy[type]) return;
    const pool = prizePools[type];
    const resEl = document.getElementById(type === 'small' ? 'resSmall' : 'resBig');
    const boxEl = document.getElementById(type === 'small' ? 'box-small' : 'box-big');
    if (pool.length === 0) {
        resEl.innerHTML = `<div class="reel-idle prize-empty">${currentLang === 'da' ? 'Alle gaver er trukket' : 'All prizes are drawn'}</div>`;
        return;
    }
    prizeBusy[type] = true;
    const idx = Math.floor(Math.random() * pool.length);
    const winner = pool[idx];
    pool.splice(idx, 1);
    const total = parseInt(document.getElementById(type === 'small' ? 'totalSmall' : 'totalBig').value) || winner;
    boxEl.classList.remove('gift-open'); boxEl.classList.add('gift-wobble');
    spinReel(resEl, '#' + winner, () => '#' + (Math.floor(Math.random() * total) + 1), { duration: 1700 }).then(() => {
        boxEl.classList.remove('gift-wobble'); void boxEl.offsetWidth; boxEl.classList.add('gift-open');
        setDigits(document.getElementById(type === 'small' ? 'smallCount' : 'bigCount'), pool.length);
        playSound('chime');
        prizeBusy[type] = false;
    });
}

// --- BINGO CARD GENERATOR & VERIFY ---
// The plates are made in the evening's steps (banko.js): every player gets games × per plates, numbered
// player-set-plate; set g is printed big on the plate ("SPIL 2") so people take the right one. Afterwards they are fixed:
// the card generator window shows them and can print them again, new plates take a new evening.
function makeCards(players, games, per) {
    const cards = {};
    for (let p = 1; p <= players; p++) for (let g = 1; g <= games; g++) for (let k = 1; k <= per; k++) cards[`${p}-${g}-${k}`] = generate90Card();
    return { cards, meta: { perGame: per, games, players, code: newEveningCode(), t: Date.now() } };
}
function printCards(cards, meta) {
    const da = currentLang === 'da', code = (meta && meta.code) || '';
    let html = `<html><head><meta charset="utf-8"><title>Bingo Watch${code ? ' · ' + code : ''}</title><style>
        body{font-family:system-ui,-apple-system,'Segoe UI',sans-serif; color:#15171a; margin:0;}
        .page{page-break-after:always; padding:16px 20px;}
        h1{font-size:20px; margin:0 0 10px; display:flex; align-items:baseline; gap:12px;}
        h1 small{font-size:13px; font-weight:600; color:#555; letter-spacing:.04em;}
        .card{border:2px solid #15171a; border-radius:6px; display:inline-block; vertical-align:top; margin:0 10px 14px 0; width:450px; overflow:hidden; break-inside:avoid;}
        .card-header{display:flex; align-items:center; gap:10px; padding:6px 10px; border-bottom:2px solid #15171a;}
        .game{font-size:22px; font-weight:800; letter-spacing:.04em;}
        .brand{font-size:11px; letter-spacing:.12em; color:#555; margin-left:auto;}
        .id{font-size:15px; font-weight:700; font-variant-numeric:tabular-nums;}
        table{width:100%; border-collapse:collapse;}
        td{border:1px solid #bbb; width:11%; height:50px; text-align:center; font-size:24px; font-weight:700; font-variant-numeric:tabular-nums;}
        td.empty{background:#f1f1f1;}
    </style></head><body>`;
    const byPlayer = {};
    Object.keys(cards).forEach(id => { const p = +id.split('-')[0]; (byPlayer[p] = byPlayer[p] || []).push(id); });
    const ord = id => id.split('-').map(Number);
    Object.keys(byPlayer).map(Number).sort((a, b) => a - b).forEach(p => {
        html += `<div class="page"><h1>${da ? 'Spiller' : 'Player'} ${p}${code ? `<small>${da ? 'Aftenens kode' : "Evening's code"} ${code}</small>` : ''}</h1>`;
        byPlayer[p].sort((a, b) => { const x = ord(a), y = ord(b); return x[1] - y[1] || x[2] - y[2]; }).forEach(id => {
            const grid = cards[id], g = ord(id)[1];
            html += `<div class="card"><div class="card-header"><span class="game">${da ? 'SPIL' : 'GAME'} ${g}</span><span class="brand">BINGO WATCH${code ? ' · ' + code : ''}</span><span class="id">#${id}</span></div><table>`;
            for (let r = 0; r < 3; r++) {
                html += '<tr>';
                for (let col = 0; col < 9; col++) { const val = grid[col][r]; html += `<td class="${val ? '' : 'empty'}">${val || ''}</td>`; }
                html += '</tr>';
            }
            html += `</table></div>`;
        });
        html += `</div>`;
    });
    html += `</body></html>`;
    const w = window.open('', '', 'width=800,height=600');
    if (!w) {
        showToast(da ? 'Pop op-vinduet blev blokeret. Tillad pop op-vinduer for siden.' : 'The popup was blocked. Allow popups for this page.');
    } else {
        w.document.write(html);
        w.document.close();
        w.print();
    }
}
function reprintCards() { if (Object.keys(generatedCards || {}).length) printCards(generatedCards, cardsMeta); }
// make plates directly (outside the evening's steps) – used by tests and the news pictures
function generateAndPrintCards(players = 10, games = 3, per = 1) {
    const made = makeCards(players, games, per);
    generatedCards = made.cards; cardsMeta = made.meta;
    archiveCards(made.cards, made.meta);
    try {
        localStorage.setItem('bingoGeneratedCards', JSON.stringify(generatedCards));
        localStorage.setItem('bingoCardsMeta', JSON.stringify(cardsMeta));
    } catch (e) {
        console.warn('Could not save generated cards to localStorage', e);
    }
    applyPlayMode(); updateVerifyEmptyState(); bankoRefresh(false);
    printCards(made.cards, made.meta);
}
// the card generator window: the evening's plates (fixed), or the way to the evening's steps
function renderGenLock() {
    const el = document.getElementById('gen-lock'); if (!el) return;
    const da = currentLang === 'da', n = Object.keys(generatedCards || {}).length;
    if (evening.done && n) el.innerHTML = `<div class="gl-sum"><span class="material-icons-outlined">lock</span><div><b>${da ? 'Aftenens plader er lavet' : "Tonight's cards are made"}</b><span>${eveningSummary()}</span></div></div>
        <div class="gs-note">${da ? 'Pladerne og spillemåden ligger fast resten af aftenen. Nye plader kræver en ny aften.' : 'The cards and the way of playing are fixed for the rest of the evening. New cards take a new evening.'}</div>
        <button type="button" class="btn-action" onclick="reprintCards()">${da ? 'Print pladerne igen' : 'Print the cards again'}</button>
        <button type="button" class="btn-quiet" onclick="startEvening()">${da ? 'Start ny aften' : 'Start a new evening'}</button>`;
    else el.innerHTML = `<div class="gs-note">${da ? 'Pladerne laves, når aftenen gøres klar: du vælger spillemåde, antal spillere og spil, og så printes pladerne.' : 'The cards are made when the evening is set up: you choose how to play, the number of players and games, and the cards are printed.'}</div>
        <button type="button" class="btn-action" onclick="startEvening()">${da ? 'Gør aftenen klar' : 'Set up the evening'}</button>`;
}

function updateVerifyEmptyState() {
    const ids = Object.keys(generatedCards || {});
    const da = currentLang === 'da';
    const txt = document.getElementById('verify-empty-text');
    const ex = (typeof gamePlates === 'function' && gamePlates()[0]) || ids[0], mix = typeof playMode === 'function' && playMode() === 'mix';
    if (txt) txt.innerText = ids.length === 0
        ? (da ? 'Ingen plader fra appen. Skriv tallene fra en egen plade (fx 4 17 23 58 81), eller lav plader i Pladegenerator.' : 'No cards from the app. Type the numbers of an own card (e.g. 4 17 23 58 81), or make cards in the card generator.')
        : (da ? `Skriv plade-ID'et, fx ${ex}. Punktum eller mellemrum virker også.${mix ? ' Egen plade: skriv tallene.' : ''}`
              : `Type the card ID, e.g. ${ex}. Dots or spaces work too.${mix ? ' Own card: type the numbers.' : ''}`);
    // the field's hint follows the way of playing: plate IDs, an own plate's numbers, or both
    const inp = document.getElementById('verify-id'), m = typeof playMode === 'function' ? playMode() : 'print';
    if (inp) inp.placeholder = ids.length && m !== 'own'
        ? (m === 'mix' ? (da ? 'Plade-ID eller tal' : 'Card ID or numbers') : (da ? `Plade-ID, fx ${ex}` : `Card ID, e.g. ${ex}`))
        : (da ? 'Tallene fra pladen, fx 4 17 23' : 'The numbers on the card, e.g. 4 17 23');
    renderVerifyActions(null);
    renderGenLock();
}
function setVerifyStatus(text, kind) {
    const el = document.getElementById('verify-status-text');
    el.className = 'verify-status' + (kind ? ' show ' + kind : '');
    el.innerText = text || '';
    if (kind === 'win' && text) el.insertAdjacentHTML('afterbegin', DRAW_CHECK);
}
// The approve button under the check: an app plate that has won, or an own plate the caller has checked
function renderVerifyActions(v) {
    const el = document.getElementById('verify-actions'); if (!el) return;
    const da = currentLang === 'da';
    if (!drawnNumbers.length) { el.innerHTML = ''; return; }
    const next = () => typeof wonThisRound === 'function' && wonThisRound() ? nextStepBtn('btn-action va-next') : '';
    if (v && v.id) {
        el.innerHTML = v.ok ? (isRegistered(v.id) ? `<span class="va-done">${DRAW_CHECK}${da ? 'Godkendt' : 'Approved'}</span>${next()}` : `<button type="button" class="btn-action va-ok" onclick="approveWin('${v.id}'); renderVerifyActions({ id: '${v.id}', ok: true })">${da ? 'Godkend gevinst' : 'Approve win'}</button>`) : '';
        return;
    }
    if (v && v.done) { el.innerHTML = `<span class="va-done">${DRAW_CHECK}${da ? 'Godkendt' : 'Approved'}</span>${next()}`; return; }
    // own plates: the app cannot check them, the caller decides (not when only printed plates are played)
    if (typeof playMode === 'function' && playMode() === 'print') { el.innerHTML = ''; return; }
    const label = v && v.label ? v.label : '';
    el.innerHTML = `<button type="button" class="btn-quiet va-own" onclick="approveWin('', ${JSON.stringify(label).replace(/"/g, '&quot;')}); renderVerifyActions({ done: true })">${da ? 'Godkend egen plade' : 'Approve own card'}</button>`;
}

let verifyBusy = false, verifyToken = 0;
function verifyWin() {
    if (verifyBusy) return;
    const raw = document.getElementById('verify-id').value.trim();
    const cid = cardId(raw), id = cid || raw.replace(/\s+/g, '').replace(/^#/, ''), ownOk = playMode() !== 'print';
    const gridContainer = document.getElementById('verify-grid-render');
    const frame = document.getElementById('verify-frame');
    const empty = document.getElementById('verify-empty');
    const da = currentLang === 'da';

    // numbers from an own plate: show which are drawn
    // (a plate id wins: "4 1 2" is plate 4-1-2 when that plate exists; otherwise numbers are an own plate's numbers)
    if (ownOk && !(cid && generatedCards[cid]) && !/[#-]/.test(raw) && /\d/.test(raw)) return verifyOwnNumbers(raw);
    if (ownOk && raw && !/\d/.test(raw)) {   // a name or a note: an own plate the caller checks by eye
        frame.classList.add('is-hidden'); empty.style.display = '';
        setVerifyStatus(da ? `Egen plade (${raw}) – tjek den i hånden` : `Own card (${raw}) – check it by hand`, 'busy');
        renderVerifyActions({ label: raw });
        return;
    }
    if (!generatedCards[id]) {
        frame.classList.add('is-hidden'); empty.style.display = '';
        updateVerifyEmptyState();
        setVerifyStatus(Object.keys(generatedCards).length === 0 ? '' : (da ? `Plade "${id || '–'}" findes ikke` : `Card "${id || '–'}" not found`), id ? 'bad' : '');
        const inp = document.getElementById('verify-id'); inp.classList.remove('input-shake'); void inp.offsetWidth; inp.classList.add('input-shake');
        return;
    }
    verifyBusy = true;
    const token = ++verifyToken;
    const grid = generatedCards[id], pg = plateSet(id), inPlay = plateInPlay(id);
    empty.style.display = 'none';
    frame.classList.remove('is-hidden', 'scanned', 'own'); frame.classList.add('scanning');
    document.getElementById('verify-card-id').innerText = (da ? `SPIL ${pg} · #` : `GAME ${pg} · #`) + id;
    setVerifyStatus(da ? 'Scanner plade…' : 'Scanning card…', 'busy');
    renderVerifyActions({ id, ok: false });
    gridContainer.innerHTML = '';

    const cells = [], rows = [[], [], []];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
        const val = grid[c][r];
        const div = document.createElement('div');
        div.className = 'v-cell' + (val ? '' : ' empty');
        if (val) div.innerText = val;
        div.style.animationDelay = `${(r * 9 + c) * 14}ms`;
        gridContainer.appendChild(div);
        if (val) { const hit = drawnNumbers.includes(val); cells.push({ div, hit }); rows[r].push(hit); }
    }
    const scanMs = prefersReducedMotion() ? 0 : 1100;
    setTimeout(() => {
        if (token !== verifyToken) return;   // cleared meanwhile
        frame.classList.remove('scanning'); frame.classList.add('scanned');
        const hits = cells.filter(x => x.hit);
        hits.forEach((x, i) => setTimeout(() => { x.div.classList.add('hit'); playSound('tick'); }, prefersReducedMotion() ? 0 : i * 70));
        const doneAt = (prefersReducedMotion() ? 0 : hits.length * 70) + 150;
        setTimeout(() => {
            if (token !== verifyToken) return;   // cleared meanwhile
            let rowWins = 0;
            rows.forEach((rh, r) => {
                if (rh.length && rh.every(Boolean)) {
                    rowWins++;
                    for (let c = 0; c < 9; c++) gridContainer.children[r * 9 + c].classList.add('row-done');
                }
            });
            const rowsTxt = rowWins === 3 ? (da ? 'fuld plade' : 'full card') : (da ? `${rowWins} række${rowWins > 1 ? 'r' : ''}` : `${rowWins} row${rowWins > 1 ? 's' : ''}`);
            let ok = false;
            if (!inPlay) {
                setVerifyStatus(da ? `Pladen er fra SPIL ${pg} – der spilles på ${setupText()}` : `This card is from GAME ${pg} – playing ${setupText()}`, 'bad');
            } else if (rowWins >= currentRound) {
                ok = true;
                setVerifyStatus(da ? `Gyldig gevinst – ${rowsTxt}` + (rowWins === 3 ? ' · BANKO!' : '') : `Valid win – ${rowsTxt}` + (rowWins === 3 ? ' · BINGO!' : ''), 'win');
                particleBurst(frame, rowWins === 3 ? 22 : 14); playSound(rowWins === 3 ? 'fanfare' : 'chime');
            } else if (rowWins > 0) {
                setVerifyStatus(da ? `Ikke nok – ${rowsTxt}, der spilles om ${roundName().toLowerCase()}` : `Not enough – ${rowsTxt}, playing for ${roundName().toLowerCase()}`, 'none');
            } else {
                const best = Math.max(...rows.map(rh => rh.filter(Boolean).length));
                setVerifyStatus(da ? `Ingen gevinst – bedste række har ${best} af 5` : `No win – the best row has ${best} of 5`, 'none');
            }
            renderVerifyActions({ id, ok });
            verifyBusy = false;
        }, doneAt);
    }, scanMs);
}
// Own plate: the caller types the numbers of the row(s) that should win; the app shows which ones have not been drawn
function verifyOwnNumbers(raw) {
    const da = currentLang === 'da';
    const nums = [...new Set((raw.match(/\d+/g) || []).map(Number).filter(n => n >= 1 && n <= maxNumber))];
    const frame = document.getElementById('verify-frame'), empty = document.getElementById('verify-empty'), grid = document.getElementById('verify-grid-render');
    if (!nums.length) { setVerifyStatus(da ? 'Skriv tal mellem 1 og 90' : 'Type numbers from 1 to 90', 'bad'); return; }
    empty.style.display = 'none';
    frame.classList.remove('is-hidden', 'scanning'); frame.classList.add('scanned', 'own');
    document.getElementById('verify-card-id').innerText = da ? 'Egen plade' : 'Own card';
    grid.innerHTML = nums.map(n => `<div class="v-cell${drawnNumbers.includes(n) ? ' hit' : ' miss'}">${n}</div>`).join('');
    const missing = nums.filter(n => !drawnNumbers.includes(n));
    if (!missing.length) { setVerifyStatus(da ? `Alle ${nums.length} tal er trukket` : `All ${nums.length} numbers have been drawn`, 'win'); playSound('chime'); }
    else setVerifyStatus(da ? `Ikke trukket: ${missing.join(', ')}` : `Not drawn: ${missing.join(', ')}`, 'none');
    renderVerifyActions({ label: '' });
}

function clearVerify(byHand) {
    const inp = document.getElementById('verify-id'); if (!inp) return;
    if (byHand) { const fr = document.getElementById('verify-frame'); if (fr && !fr.classList.contains('is-hidden')) dissolveAway(fr); dissolveInput(inp); }
    verifyToken++; verifyBusy = false;
    inp.value = '';
    document.getElementById('verify-grid-render').innerHTML = '';
    document.getElementById('verify-frame').classList.add('is-hidden');
    document.getElementById('verify-frame').classList.remove('own', 'scanning', 'scanned');
    document.getElementById('verify-empty').style.display = '';
    setVerifyStatus('');
    updateVerifyEmptyState();
    // after a clear by hand the empty hint comes in once the plate has dissolved
    const em = document.getElementById('verify-empty');
    if (byHand && em && em.animate && !prefersReducedMotion()) em.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 200, easing: 'ease-out', fill: 'backwards' });
}

function generate90Card() {
    let grid = Array(9).fill().map(() => Array(3).fill(null)); 
    
    let success = false;
    let safetyCounter = 0;
    while(!success && safetyCounter < 5000) {
        safetyCounter++;
        grid = Array(9).fill().map(() => Array(3).fill(null));
        let rowIndices = [];
        for(let r=0; r<3; r++) {
            let indices = [0,1,2,3,4,5,6,7,8].sort(()=>Math.random()-0.5).slice(0,5);
            rowIndices.push(indices);
        }
        
        for(let r=0; r<3; r++) {
            rowIndices[r].forEach(c => {
                grid[c][r] = 1; 
            });
        }
        
        let emptyCol = false;
        for(let c=0; c<9; c++) {
            if(!grid[c][0] && !grid[c][1] && !grid[c][2]) emptyCol = true;
        }
        if(!emptyCol) success = true;
    }
    
    for(let c=0; c<9; c++) {
        let start = c*10 + (c===0?1:0);
        let end = (c===8?90:(c*10+9));
        let pool = []; for(let k=start; k<=end; k++) pool.push(k);
        pool.sort(() => Math.random()-0.5);
        
        let count = (grid[c][0]?1:0) + (grid[c][1]?1:0) + (grid[c][2]?1:0);
        let values = pool.slice(0, count).sort((a,b)=>a-b);
        
        let vIdx = 0;
        for(let r=0; r<3; r++) {
            if(grid[c][r]) {
                grid[c][r] = values[vIdx++];
            }
        }
    }
    return grid;
}
