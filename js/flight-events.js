// Bingo Watch – flight-events.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// EVENT LOG PER FLIGHT
// Everything that happened to a flight – GADSS alerts with their details, diversions, assistance,
// take-off and landing – kept on the flight (p.events) and listed under "Hændelser" in the flight panel.
// Times are the flight's simulated clock, like the rest of the panel. Saved with the game.
// =====================================================================
const FE_MAX = 80;
const feL = (da, en) => currentLang === 'da' ? da : en;
const feEsc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// simulated clock of a flight: departure + the share of the route flown
function feSimNow(p) { return p.stdMs + Math.min(1, (p.flownDistNm || 0) / (p.totalDistNm || 1)) * p.durMin * 60000; }

// level: 'warning' (red), 'caution' (yellow), 'ok' (green), 'info' (neutral)
// title / detail: [da, en] pairs, so the log follows the language
function logFlightEvent(p, e) {
    if (!p) return;
    const ev = { t: e.t != null ? e.t : feSimNow(p), kind: e.kind, level: e.level || 'info', title: e.title, detail: e.detail || null, icon: e.icon || null };
    (p.events = p.events || []).push(ev);
    if (p.events.length > FE_MAX) p.events.shift();
    if (focusedFlightNum === p.num) renderFlightEvents(p);
    return ev;
}

// Where the aircraft was at its last position report: `minutes` (sim) ago along its route
function feLastKnown(p, minutes) {
    const nm = Math.max(0, (p.flownDistNm || 0) - (p.spd || 450) * minutes / 60);
    let lon = p.lon, lat = p.lat;
    try { if (p.route && typeof planeRoutePos === 'function') [lon, lat] = planeRoutePos(p, nm); } catch (e) {}
    const fl = typeof altAtNm === 'function' ? Math.round(altAtNm(p, nm) / 100) : null;
    return { pos: typeof formatDMS === 'function' ? formatDMS(lat, lon) : `${lat.toFixed(2)} ${lon.toFixed(2)}`, fl, nm: Math.round(nm) };
}

// ---- GADSS: called from js/gadss.js ----
function feGadssStart(p) {
    const k = feLastKnown(p, 10);
    p.gadss.lastKnown = k;
    logFlightEvent(p, { kind: 'gadss', level: 'caution', icon: 'portable_wifi_off',
        title: ['GADSS forsigtighed – positionsrapport forsinket', 'GADSS caution – position report overdue'],
        detail: [`Ingen positionsrapport i 10 min. Sidst kendt: ${k.pos}, FL${String(k.fl).padStart(3, '0')}.`,
                 `No position report for 10 min. Last known: ${k.pos}, FL${String(k.fl).padStart(3, '0')}.`] });
}
function feGadssWarning(p) {
    logFlightEvent(p, { kind: 'gadss', level: 'warning', icon: 'warning',
        title: ['GADSS advarsel – tab af positionsrapportering', 'GADSS warning – loss of position reporting'],
        detail: ['15 min uden positionsrapport. Alarmen lød én gang. Flyet skal kvitteres og følges op.',
                 '15 min without a position report. The alert sounded once. Acknowledge and follow up.'] });
}
function feGadssAck(p) {
    const lv = p.gadss && p.gadss.level === 'warning';
    logFlightEvent(p, { kind: 'gadss', level: 'info', icon: 'task_alt',
        title: ['GADSS kvitteret', 'GADSS acknowledged'],
        detail: [`Kvitteret af dig efter ${gadssMinutes(p)} min uden rapport (${lv ? 'advarsel' : 'forsigtighed'}).`,
                 `Acknowledged by you after ${gadssMinutes(p)} min without a report (${lv ? 'warning' : 'caution'}).`] });
}
function feGadssEnd(p, why) {
    const g = p.gadss; if (!g) return;
    const mins = Math.max(1, Math.round((feSimNow(p) - g.simFrom) / 60000));
    const lvl = g.simWarn ? ['nåede advarsel (rød)', 'reached warning (red)'] : ['blev ved forsigtighed (gul)', 'stayed at caution (yellow)'];
    const title = why === 'landed' ? ['GADSS afsluttet – flyet er landet', 'GADSS closed – the aircraft has landed']
                : why === 'off' ? ['GADSS afsluttet – simuleringen er slået fra', 'GADSS closed – the simulation was turned off']
                : ['Positionsrapporter genoptaget', 'Position reports resumed'];
    logFlightEvent(p, { kind: 'gadss', level: 'ok', icon: 'wifi_tethering',
        title, detail: [`${mins} min uden rapport i alt, ${lvl[0]}${g.ack ? ', kvitteret' : ', ikke kvitteret'}.`,
                        `${mins} min without a report in total, ${lvl[1]}${g.ack ? ', acknowledged' : ', not acknowledged'}.`] });
}

// ---- the panel: a card under the live data ----
function flightEventsHtml(p) {
    return `<div class="ff-card ff-events" data-ff="events">${flightEventsInner(p)}</div>`;
}
function flightEventsInner(p) {
    const list = flightTimeline(p);
    const n = list.filter(e => e.kind === 'gadss' && e.level === 'caution').length;   // one per GADSS episode
    return `<div class="ff-title">${feL('Hændelser', 'Events')}${n ? ` <span class="fe-count">${n} GADSS</span>` : ''}</div>` +
        `<ol class="fe-list">${list.map(e => `<li class="fe-item ${e.level}"><span class="fe-t">${hhmm(e.t)}</span><span class="fe-dot"></span>
            <span class="fe-body"><b>${feEsc(feL(e.title[0], e.title[1]))}</b>${e.detail ? `<small>${feEsc(feL(e.detail[0], e.detail[1]))}</small>` : ''}</span></li>`).join('')}</ol>` +
        `<small class="fe-note">${feL('Tider er flyets sim-tid · GADSS-hændelser er simulerede', 'Times are the flight’s sim time · GADSS events are simulated')}</small>`;
}
// Newest first. Take-off and landing come from the flight itself, the rest from the log.
function flightTimeline(p) {
    const out = [...(p.events || [])];
    out.push({ t: p.stdMs, level: 'info', title: [`Afgang fra ${p.depAirport.code}`, `Departed ${p.depAirport.code}`], detail: [p.depAirport.name, p.depAirport.name] });
    if (p.landed) out.push({ t: p.stdMs + p.durMin * 60000, level: 'ok', title: [`Landet i ${p.destAirport.code}`, `Landed at ${p.destAirport.code}`], detail: [p.destAirport.name, p.destAirport.name] });
    return out.map((e, i) => ({ ...e, i })).sort((a, b) => (b.t - a.t) || (b.i - a.i));
}
function renderFlightEvents(p) {
    const el = document.querySelector('#flight-focus [data-ff="events"]');
    if (!el || focusedFlightNum !== p.num) return;
    const sig = (p.events || []).length + '|' + !!p.landed + '|' + currentLang;
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig;
    el.innerHTML = flightEventsInner(p);
}
// Opened from a GADSS chip: show the events card
function revealFlightEvents() {
    const el = document.querySelector('#flight-focus [data-ff="events"]'); if (!el) return;
    el.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    el.classList.remove('fe-flash'); void el.offsetWidth; el.classList.add('fe-flash');
}
