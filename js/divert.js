// Bingo Watch – divert.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// DIVERSION via ACARS: in the flight panel, tap ALT1 / ALT2, confirm, and an ACARS message is "sent" to the
// aircraft. The crew answers (WILCO) and the aircraft turns towards the alternate: the flown part of the track
// is kept, a new route (round closed airspace) leads to the alternate, ETA and descent follow.
// ACARS WINDOW: one conversation per flight, shown the same way in the flight panel and in Fly along – position
// report, METAR, free text and diversion from either place.
// =====================================================================

// Re-route p from flown distance atNm to the airport 'code'. Deterministic for a given seed, so a saved game
// can rebuild exactly the same diversion. Returns false if it is not possible.
function applyDivert(p, code, atNm, seed) {
    const alt = AIRPORT_DB.find(a => a.code === code), r = p.route;
    if (!alt || !r || p.landed || alt.code === p.destAirport.code) return false;
    atNm = Math.max(0, Math.min(atNm, r.total - 1));
    const pos = routePosAt(r, atNm), ahead = routePosAt(r, Math.min(r.total, atNm + 2));
    const hdg = gBearing(pos[1], pos[0], ahead[1], ahead[0]);
    const alt0 = altAtNm(p, atNm);                                   // height when the turn starts
    const nr = buildRealisticRoute({ code: 'DIV' + p.num + '-' + Math.round(atNm), lat: pos[1], lon: normLon(pos[0]), name: '' }, alt, seed, { fromAir: { hdg } });
    // keep longitudes continuous with the flown part (tracks may be "unwrapped" past ±180°)
    const shift = Math.round((pos[0] - nr.track[0][0]) / 360) * 360;
    const sh = pts => pts.map(([lo, la]) => [lo + shift, la]);
    const i = routeIndexAt(r, atNm);
    const track = r.track.slice(0, i + 1).concat([pos], sh(nr.track).slice(1));
    const cum = [0];
    for (let k = 1; k < track.length; k++) cum.push(cum[k - 1] + gHav(track[k - 1][1], track[k - 1][0], track[k][1], track[k][0]));
    p.route = { planned: [pos].concat(sh(nr.planned).slice(1)), track, cum, total: cum[cum.length - 1], direct: nr.direct, rwyDep: r.rwyDep, rwyArr: nr.rwyArr };
    p.divert = { to: alt.code, from: (p.divert && p.divert.from) || p.destAirport.code, atNm, alt0, seed };
    (p.diverts = p.diverts || []).push({ to: alt.code, atNm, seed });   // saved with the game, replayed on restore
    p.destAirport = alt; p.destLat = alt.lat; p.destLon = alt.lon;
    p.totalDistNm = Math.max(Math.ceil(atNm) + 1, Math.round(p.route.total));
    p.durMin = Math.max(15, Math.round(p.totalDistNm / p.spd * 60));
    p.eta = new Date(p.stdMs + p.durMin * 60000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    p._prof = null; p._segs = null; p._doneFeats = null; p._alts = null;
    refreshDivertedRow(p);
    return true;
}
// The flight log row and its detail card show the new destination and ETA
function refreshDivertedRow(p) {
    const row = document.getElementById('log-entry-' + p.num);
    if (row) {
        const tds = row.querySelectorAll('td');
        if (tds[3]) tds[3].innerHTML = `${p.destAirport.code}<span class="divert-tag" title="${currentLang === 'da' ? 'Omdirigeret' : 'Diverted'}">↪</span>`;
        if (tds[4]) tds[4].innerText = p.eta;
    }
    const det = document.getElementById('log-detail-' + p.num);
    const items = det ? det.querySelectorAll('.flight-detail-item') : [];
    if (items[1]) items[1].innerHTML = `<span class="flight-detail-label">${currentLang === 'da' ? 'Destination' : 'Destination'} (${p.destAirport.code})</span>` +
        `<span class="flight-detail-val" style="font-family:inherit; font-size:10.5px;">${p.destAirport.name} <em>(${currentLang === 'da' ? 'omdirigeret fra' : 'diverted from'} ${p.divert.from})</em></span>`;
}

// ---- ACARS message log: what OCC sent up to the aircraft and what came down from it ----
// The crew's answers are simulated (marked as such); a METAR sent up is real when it can be fetched.
const acarsLog = {};       // num -> [{ t, up, text, sim }]
const acarsUtc = (t = Date.now()) => new Date(t).toISOString().slice(11, 16);
function acarsAdd(num, up, text, sim) {
    (acarsLog[num] = acarsLog[num] || []).push({ t: Date.now(), up, text, sim: !!sim });
    if (acarsLog[num].length > 60) { acarsLog[num].shift(); if (acarsSeen[num]) acarsSeen[num]--; }   // keep 'seen' in step, or a full log never shows new messages
    const p = activePlaneMarkers[num];
    if (p) renderAcars(p);
}
// the crew answers after a moment (simulated)
function acarsCrew(num, text, ms) {
    setTimeout(() => { const p = activePlaneMarkers[num]; if (p) { acarsAdd(num, false, typeof text === 'function' ? text(p) : text, true); playSound('chime'); } }, ms || ACARS_DELAY);
}
let ACARS_DELAY = 2600;
const acarsLatLon = (lat, lon) => {
    const f = (v, pos, neg, w) => { const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60); return (v >= 0 ? pos : neg) + String(d).padStart(w, '0') + '°' + String(m).padStart(2, '0') + "'"; };
    return f(lat, 'N', 'S', 2) + ' ' + f(((lon + 540) % 360) - 180, 'E', 'W', 3);
};
// Position report from the aircraft: where it is, flight level, speed, ETA and estimated fuel
function acarsPosReport(p) {
    const st = liveState(p), fa = typeof isFlyingAlong === 'function' && isFlyingAlong() && flyAlong.num === p.num ? faState(flyAlong.s) : null;
    const alt = fa ? fa.altFt : st.alt, gs = fa ? fa.gs : p.spd;
    const remain = fa ? fa.remain : st.remain, eta = Date.now() + remain / Math.max(60, gs) * 3600000 / (fa ? flyAlong.speed : 1);
    const lvl = alt >= 18000 ? 'FL' + String(Math.round(alt / 100)).padStart(3, '0') : Math.round(alt / 10) * 10 + ' FT';
    return `POS ${acarsLatLon(fa ? fa.lat : p.lat, fa ? fa.lon : p.lon)} ${lvl} GS ${Math.round(gs)} KT ETA ${p.destAirport.code} ${acarsUtc(eta)}Z` + (st.fuelKg ? ` FOB ${(st.fuelKg / 1000).toFixed(1)} T` : '');
}
// The newest real METAR for an airport (MET Norway), or null
async function acarsMetar(icao) {
    try {
        const res = await fetchTimeout(`https://api.met.no/weatherapi/tafmetar/1.0/metar.txt?icao=${icao}`, {}, 6000);
        if (!res.ok) return null;
        const lines = (await res.text()).split('\n').map(l => l.trim().replace(/=$/, '')).filter(l => l.startsWith(icao + ' ') && /\b\d{6}Z\b/.test(l));
        return lines.length ? lines[lines.length - 1] : null;
    } catch (e) { return null; }
}
// OCC sends something to the aircraft: 'pos' (ask for a position report), 'wx' (METAR of the destination) or free text
async function acarsSend(num, kind, text) {
    const p = activePlaneMarkers[num], da = currentLang === 'da';
    if (!p || p.landed) return;
    playSound('click');
    if (kind === 'pos') { acarsAdd(num, true, 'REQ POS REPORT'); acarsCrew(num, acarsPosReport); }
    else if (kind === 'wx') {
        const code = p.destAirport.code, m = await acarsMetar(code);
        acarsAdd(num, true, m ? 'METAR ' + m : `METAR ${code} ${da ? 'IKKE TILGÆNGELIG' : 'NOT AVAILABLE'}`);
        acarsCrew(num, 'ROGER WX ' + code);
    } else {
        const t = String(text || '').trim().toUpperCase().slice(0, 160);
        if (!t) return;
        acarsAdd(num, true, t); acarsCrew(num, /\?$/.test(t) ? 'STANDBY – WILL ADVISE' : 'ROGER');
    }
}

// ---- The ACARS window: the same conversation and the same actions in the flight panel and in Fly along ----
// One log per flight (acarsLog) and one diversion dialogue per flight (acars), so both views always show the same.
const acars = {};          // num -> { code, state: 'confirm' | 'sent' }
const acarsSeen = {};      // num -> number of messages already seen in an open ACARS window
let acarsPanelOpen = false;          // the ACARS window in the flight panel stays open from flight to flight
function acarsUnread(num) { const log = acarsLog[num] || []; return log.slice(acarsSeen[num] || 0).some(m => !m.up); }
// one message in a log
function acarsLine(m) {
    const da = currentLang === 'da';
    return `<div class="acars-line ${m.up ? 'up' : 'down'}"><span class="acars-t">${acarsUtc(m.t)}Z ${m.up ? '↑' : '↓'}</span><span class="acars-x">${escapeAcars(m.text)}</span>${m.sim ? `<em>${da ? 'simuleret' : 'simulated'}</em>` : ''}</div>`;
}
const escapeAcars = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// What a diversion to an airport means: the message, distance and time direct, people or cargo on board
function acarsDivertInfo(p, code) {
    const alt = AIRPORT_DB.find(x => x.code === code), da = currentLang === 'da';
    if (!alt) return null;
    const nm = Math.round(gHav(p.lat, p.lon, alt.lat, alt.lon)), mins = Math.round(nm / p.spd * 60);
    const min = mins < 60 ? mins + ' min' : Math.floor(mins / 60) + (da ? ' t ' : ' h ') + (mins % 60) + ' min';
    const load = typeof payloadFor === 'function' ? (payloadFor(p).cargo ? (da ? ` · ${Math.round(payloadFor(p).totalT)} t last om bord` : ` · ${Math.round(payloadFor(p).totalT)} t cargo on board`)
        : (da ? ` · ${payloadFor(p).pax} passagerer om bord` : ` · ${payloadFor(p).pax} passengers on board`)) : '';
    return { msg: `DIVERT ${alt.code} – ${alt.name.toUpperCase()}`, sub: (da ? `Ca. ${nm} NM direkte · ${min} · ny destination ${alt.code}` : `About ${nm} NM direct · ${min} · new destination ${alt.code}`) + load };
}
// The window's parts; acarsWinFill() fills in the conversation and the diversion row (the text field is left alone)
function acarsWinHtml(p) {
    const da = currentLang === 'da', ph = da ? 'Besked til flyet' : 'Message to the aircraft';
    return `<div class="aw-log" aria-live="polite"></div>
        <div class="aw-quick"><button type="button" onclick="event.stopPropagation(); acarsSend(${p.num}, 'pos')"><span class="material-icons-outlined">my_location</span>${da ? 'Positionsrapport' : 'Position report'}</button>
            <button type="button" onclick="event.stopPropagation(); acarsSend(${p.num}, 'wx')"><span class="material-icons-outlined">cloud</span>${da ? 'Vejr' : 'Weather'} <span data-aw="dest">${p.destAirport.code}</span></button></div>
        <div class="aw-div"></div>
        <form class="aw-send" onsubmit="acarsSubmit(event, ${p.num})" onclick="event.stopPropagation()"><input type="text" maxlength="160" autocomplete="off" enterkeyhint="send" placeholder="${ph}" aria-label="${ph}">
            <button type="submit" aria-label="Send"><span class="material-icons-outlined">send</span></button></form>`;
}
function acarsWinFill(root, p) {
    const el = root && root.querySelector('.aw-log'); if (!el) return;
    const da = currentLang === 'da', log = acarsLog[p.num] || [];
    el.innerHTML = log.length ? log.map(acarsLine).join('') : `<div class="aw-empty">${da ? 'Ingen beskeder endnu. Send en forespørgsel til flyet herunder.' : 'No messages yet. Send a request to the aircraft below.'}</div>`;
    el.scrollTop = el.scrollHeight;
    const dest = root.querySelector('[data-aw="dest"]'); if (dest) dest.textContent = p.destAirport.code;
    root.classList.toggle('aw-landed', !!p.landed);
    const a = acars[p.num], info = a && a.state === 'confirm' ? acarsDivertInfo(p, a.code) : null;
    const alts = !p.landed && typeof nearestAlternates === 'function' ? nearestAlternates(p).filter(c => c !== p.destAirport.code) : [];
    root.querySelector('.aw-div').innerHTML = p.landed ? `<span class="aw-wait">${da ? 'Flyet er landet – der kan ikke sendes flere beskeder.' : 'The aircraft has landed – no more messages can be sent.'}</span>`
        : a && a.state === 'sent' ? `<span class="aw-wait">${da ? 'Omdirigering sendt – venter på svar fra besætningen…' : 'Diversion sent – waiting for the crew to answer…'}</span>`
        : info ? `<div class="aw-confirm"><b>${da ? 'Send til' : 'Send to'} ${p.flightNo}: ${escapeAcars(info.msg)}?</b><small>${info.sub}</small>
            <span class="aw-btns"><button type="button" onclick="event.stopPropagation(); cancelAcars(${p.num})">${da ? 'Annullér' : 'Cancel'}</button><button type="button" class="yes acars-yes" onclick="event.stopPropagation(); sendAcarsDivert(${p.num})">${da ? 'Send ACARS' : 'Send ACARS'}</button></span></div>`
        : alts.map((c, i) => `<button type="button" onclick="event.stopPropagation(); askDivert(${p.num}, '${c}')"><span class="material-icons-outlined">alt_route</span>${da ? 'Omdirigér' : 'Divert'} ALT${i + 1} ${c}</button>`).join('');
    acarsSeen[p.num] = log.length;
}
function acarsSubmit(e, num) {
    e.preventDefault();
    const i = e.target.querySelector('input');
    if (!i || !i.value.trim()) return;
    acarsSend(num, 'text', i.value); i.value = '';
}
// ---- ACARS in the flight panel: a bar with the latest message that opens into the full window ----
function acarsBox(p) {
    const da = currentLang === 'da';
    return `<div class="acars-card${acarsPanelOpen ? ' open' : ''}">
        <button type="button" class="aw-head" onclick="event.stopPropagation(); toggleAcarsPanel()" aria-expanded="${acarsPanelOpen}">
            <span class="material-icons-outlined">forum</span><b>ACARS</b><span class="aw-last"></span><span class="aw-dot" title="${da ? 'Ny besked' : 'New message'}"></span><span class="material-icons-outlined aw-chev">expand_more</span></button>
        <div class="acars-win">${acarsWinHtml(p)}<small class="aw-note">${da ? 'Svar fra besætningen er simulerede · samme beskeder som i Flyv med flyet' : 'Crew answers are simulated · the same messages as in Fly along'}</small></div></div>`;
}
function toggleAcarsPanel(on) {
    acarsPanelOpen = on === undefined ? !acarsPanelOpen : !!on;
    const p = activePlaneMarkers[focusedFlightNum]; if (p) renderAcars(p);
    if (acarsPanelOpen && !isMobileUI()) { const i = document.querySelector('#flight-focus .aw-send input'); if (i) i.focus({ preventScroll: true }); }
}
function askDivert(num, code) {
    const p = activePlaneMarkers[num];
    if (!p || p.landed || !code || code === p.destAirport.code) return;
    acars[num] = { code, state: 'confirm' };
    acarsPanelOpen = true;
    renderAcars(p);
}
function cancelAcars(num) { delete acars[num]; const p = activePlaneMarkers[num]; if (p) renderAcars(p); }
function sendAcarsDivert(num) {
    const p = activePlaneMarkers[num], a = acars[num];
    if (!p || !a) return;
    a.state = 'sent'; renderAcars(p);
    playSound('click');
    const alt0 = AIRPORT_DB.find(x => x.code === a.code);
    acarsAdd(num, true, `DIVERT ${a.code}${alt0 ? ' – ' + alt0.name.toUpperCase() : ''}`);
    logFlightEvent(p, { kind: 'divert', level: 'info', title: [`Omdirigering til ${a.code} sendt (ACARS)`, `Diversion to ${a.code} sent (ACARS)`],
        detail: alt0 ? [alt0.name, alt0.name] : null });
    setTimeout(() => {                                   // the crew answers after a moment
        const q = activePlaneMarkers[num]; delete acars[num];
        if (!q || q.landed) { if (q) renderAcars(q); return; }
        const from = q.destAirport.code;
        const ok = applyDivert(q, a.code, q.flownDistNm, Math.floor(Math.random() * 2 ** 31));
        if (!ok) { renderAcars(q); return; }
        playSound('chime');
        logFlightEvent(q, { kind: 'divert', level: 'caution', title: [`Omdirigeret til ${a.code} (fra ${from})`, `Diverted to ${a.code} (from ${from})`],
            detail: [`Besætningen svarede WILCO. Ny ETA ${acarsUtc(Date.now() + Math.max(0, q.route.total - q.flownDistNm) / q.spd * 3600000)}Z.`,
                     `The crew answered WILCO. New ETA ${acarsUtc(Date.now() + Math.max(0, q.route.total - q.flownDistNm) / q.spd * 3600000)}Z.`] });
        if (typeof faReroute === 'function' && isFlyingAlong() && flyAlong.num === num) faReroute();   // the fly-along turns with it
        acarsAdd(num, false, `WILCO DIVERTING ${a.code} ETA ${acarsUtc(Date.now() + Math.max(0, q.route.total - q.flownDistNm) / q.spd * 3600000)}Z`, true);
        showToast(currentLang === 'da' ? `ACARS fra ${q.flightNo}: WILCO – omdirigerer til ${a.code} (fra ${from})` : `ACARS from ${q.flightNo}: WILCO – diverting to ${a.code} (from ${from})`);
        if (focusedFlightNum === num) {                // refresh the panel, keeping it expanded on phones
            const panel = document.getElementById('flight-focus');
            if (panel) panel.dataset.keep = '1';
            openFlightFocus(num); if (typeof renderProfileChart === 'function') renderProfileChart(q);
            if (panel) delete panel.dataset.keep;
        }
        updateFlightRoutesLayer(true);
        if (typeof saveGame === 'function') saveGame();
    }, ACARS_DELAY);
}
// Show the conversation wherever it is open: the flight panel and Fly along
function renderAcars(p) {
    const box = document.querySelector('#flight-focus [data-ff="acars"]');
    if (box && focusedFlightNum === p.num) {
        let card = box.querySelector('.acars-card');
        if (!card) { box.innerHTML = acarsBox(p); card = box.querySelector('.acars-card'); }
        card.classList.toggle('open', acarsPanelOpen);
        card.querySelector('.aw-head').setAttribute('aria-expanded', acarsPanelOpen);
        if (acarsPanelOpen) acarsWinFill(card, p);
        const log = acarsLog[p.num] || [], last = log[log.length - 1], da = currentLang === 'da';
        card.querySelector('.aw-last').textContent = last ? `${acarsUtc(last.t)}Z ${last.up ? '↑' : '↓'} ${last.text}` : (da ? 'Skriv til flyet' : 'Write to the aircraft');
        card.classList.toggle('unread', !acarsPanelOpen && acarsUnread(p.num));
    }
    if (typeof faAcarsUpdate === 'function') faAcarsUpdate(p.num);
}
