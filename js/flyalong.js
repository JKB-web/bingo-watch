// Bingo Watch – flyalong.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// FLY ALONG: a flight-simulator style chase view. The camera sits just behind and above the selected
// aircraft, which is drawn as a 3D model (js/flyalong-3d.js) over satellite imagery on real 3D terrain,
// with clouds from the weather, contrails, lights and simulator-style instruments.
//
// The flight runs from runway to runway: take-off roll on a real runway of the departure airport (runways-data.js),
// climb-out, the route, an approach onto the extended centre line of a landing runway at the destination
// (the one most into the wind, when the wind is known), touchdown and roll-out. Gear and flaps go up and down.
//
// Time: the map's aircraft move about 40 times faster than real aircraft. Flying along at that speed would be
// a blur, so the fly-along runs on its own clock: real time by default (1×), or 4× / 16×. Leaving returns to
// the map, where the aircraft is wherever the game has moved it to. "From take-off" and "To landing" jump.
// Leave with the Exit button or Esc; it also ends a little after landing.
//
// While flying along, the whole game runs on the fly-along's clock (real time, 4× or 16×; see animateActivePlanes);
// the aircraft flown along is kept where the fly-along is. Leaving returns the game to its usual (faster) speed.
// After landing the aircraft taxis to a stand along the airport's real taxiways (OpenStreetMap), or a simulated route.
//
// Cameras (keys 1–5 or the camera button): behind the aircraft, cockpit, window seat, from the side, and a free
// camera you turn by dragging (zoom with the wheel or two fingers). Light, sky and ground follow the real sun at
// the aircraft's position (day, sunset, night with city lights). Other aircraft of the game within 50 NM are shown.
// Engine sound and cabin chimes have their own on/off button and follow the app's mute button.
// Each flight has its own (fictional) livery.
// =====================================================================
const flyAlong = { num: null, p: null, saved: null, path: null, s: 0, speed: 1, camBrg: 0, bank: 0, pitch: 0, last: 0, hudAt: 0,
    entering: false, fade: 0, t0: 0, ground: null, gear: 0, flap: 0, flapExt: 0, touchAt: -1, landedAt: 0, calls: {},
    wx: null, wxVer: 0, wxTried: 0, wxBusy: false, wind: null, hidden: null, bg: null, mist: 0,
    view: 'chase', orbit: { yaw: 0, el: 8, dist: 1 }, drag: null, handlers: null, clock: 0, timeOverride: null, day: null, dayKey: '',
    sound: true, labels: [] };
const FA_VIEWS = ['chase', 'cockpit', 'wing', 'side', 'free'];
try { flyAlong.sound = localStorage.getItem('bingoFlySound') !== '0'; const v = localStorage.getItem('bingoFlyView'); if (FA_VIEWS.includes(v) && v !== 'free') flyAlong.view = v; } catch (e) { /* defaults */ }
// [rotate speed, approach speed] in knots
const FA_V = { prop: [110, 105], rj: [135, 128], biz: [125, 118], narrow: [145, 138], wide: [155, 145], quad: [160, 150] };
const FA_GLIDE = 318;              // 3° glide path: feet per NM

function isFlyingAlong() { return flyAlong.num !== null; }
function faAngle(a) { return ((a % 360) + 540) % 360 - 180; }
const faClamp = (v, a, b) => Math.max(a, Math.min(b, v));
function faCat() { return flyAlong.p && flyAlong.p.ac && FA_V[flyAlong.p.ac.cat] ? flyAlong.p.ac.cat : 'narrow'; }
// 3D model of the aircraft flown along: its category shaped as its own type (747 hump, A380 upper deck, E-jet engines under the wing ...)
function faModel() { return flyAlong.p && flyAlong.p.ac && FA_V[flyAlong.p.ac.cat] ? FA3D.modelKey(flyAlong.p.ac) : 'narrow'; }

// Height drawn on screen: the real altitude (the landscape gets smaller and hazier the higher the aircraft flies)
function faVis(mslM) { return mslM; }

// ---------- runways ----------
function faRunwayEnds(ap) {
    const out = [];
    ((typeof RUNWAY_DB !== 'undefined' && RUNWAY_DB[ap.code]) || []).forEach(([len, elev, ia, la, lo, ib, lb, lob]) => {
        out.push({ id: ia, thr: [la, lo], hdg: gBearing(la, lo, lb, lob), len, elevFt: elev });
        out.push({ id: ib, thr: [lb, lob], hdg: gBearing(lb, lob, la, lo), len, elevFt: elev });
    });
    return out;
}
// Best runway end for flying in direction brg (take-off towards the route / landing from it); into the wind when it blows
function faPickRunway(ap, brg, wind) {
    const ends = faRunwayEnds(ap);
    if (!ends.length) {                                           // no data: a 3 km runway through the airport point
        const t = gDest(ap.lat, ap.lon, brg + 180, 0.8);
        return { id: String(Math.round(brg / 10) % 36 || 36).padStart(2, '0'), thr: t, hdg: brg, len: 3000, elevFt: 0 };
    }
    const score = e => Math.abs(faAngle(e.hdg - brg)) / 180 + (wind && wind.kt >= 6 ? Math.abs(faAngle(e.hdg - wind.dir)) / 180 * 2.5 : 0) - Math.min(e.len, 4000) / 4000 * 0.35;
    return ends.reduce((a, b) => (score(b) < score(a) ? b : a));
}

// ---------- the flight path (runway → route → runway) ----------
// Samples: { lat, lon, ph (roll|climb|enroute|approach|final|rollout), nm (matching distance on the route), alt (ft) }
function faBuildPath(p, depR, arrR) {
    const r = p.route, tot = r.total, at = nm => routePosAt(r, faClamp(nm, 0, tot));
    const trk = nm => { const a = at(nm - 0.3), b = at(nm + 0.3); return gBearing(a[1], a[0], b[1], b[0]); };
    const heavy = p.ac && (p.ac.cat === 'wide' || p.ac.cat === 'quad');
    const J1 = Math.min(14, tot * 0.28), J2 = Math.max(J1 + 1, tot - Math.min(18, tot * 0.32));
    const pts = [], push = (q, ph, nm) => pts.push({ lat: q[0], lon: q[1], ph, nm, alt: null });
    const bez = (P0, P1, P2, P3, ph, nm0, nm1) => {
        const n = Math.max(8, Math.ceil(gHav(P0[0], P0[1], P3[0], P3[1]) / 0.1));
        for (let i = 1; i <= n; i++) {
            const t = i / n, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
            push([0, 1].map(k => b[0] * P0[k] + b[1] * P1[k] + b[2] * P2[k] + b[3] * P3[k]), ph, nm0 + (nm1 - nm0) * t);
        }
    };
    // taxi out from the stand, when the flight started at one (js/taxi-out.js) – the same route the map shows
    const TO = p.taxiOut && p.taxiOut.pts && p.taxiOut.rw && p.taxiOut.rw.id === depR.id ? p.taxiOut : null;
    if (TO) TO.pts.forEach(q => push(q, 'taxiout', 0));
    const iRoll = pts.length, r0 = TO ? TAXI_LINEUP_M / 1852 : 0;
    // take-off roll and climb-out on the runway heading
    const liftM = Math.min(depR.len * (heavy ? 0.62 : 0.5), heavy ? 2700 : 1800);
    for (let d = 0; d <= liftM; d += 25) push(gDest(depR.thr[0], depR.thr[1], depR.hdg, r0 + d / 1852), 'roll', 0);
    const iLift = pts.length - 1;
    for (let d = liftM / 1852 + 0.1; d <= 4; d += 0.1) push(gDest(depR.thr[0], depR.thr[1], depR.hdg, r0 + d), 'climb', 0);
    // turn onto the route
    let P0 = [pts[pts.length - 1].lat, pts[pts.length - 1].lon];
    const jp = at(J1), P3 = [jp[1], jp[0]], k1 = Math.max(1, gHav(P0[0], P0[1], P3[0], P3[1]) * 0.45);
    bez(P0, gDest(P0[0], P0[1], depR.hdg, k1), gDest(P3[0], P3[1], trk(J1) + 180, k1), P3, 'climb', 0, J1);
    const iJ1 = pts.length - 1;
    for (let nm = J1 + 0.25; nm < J2; nm += 0.25) { const q = at(nm); push([q[1], q[0]], 'enroute', nm); }
    const iJ2 = pts.length;
    // approach onto the extended centre line 8 NM out, then the final approach
    const ap0 = at(J2), FAF = gDest(arrR.thr[0], arrR.thr[1], arrR.hdg + 180, 8);
    P0 = [ap0[1], ap0[0]];
    const k2 = Math.max(1, gHav(P0[0], P0[1], FAF[0], FAF[1]) * 0.45);
    bez(P0, gDest(P0[0], P0[1], trk(J2), k2), gDest(FAF[0], FAF[1], arrR.hdg + 180, k2), FAF, 'approach', J2, J2 + (tot - J2) * 0.6);
    const iFAF = pts.length - 1;
    for (let d = 7.9; d > 0; d -= 0.1) push(gDest(arrR.thr[0], arrR.thr[1], arrR.hdg + 180, d), 'final', J2 + (tot - J2) * (1 - d / 8 * 0.4));
    const touchM = 330, stopM = Math.min(arrR.len * 0.75, 2200);
    for (let m = 0; m <= stopM; m += 25) push(gDest(arrR.thr[0], arrR.thr[1], arrR.hdg, m / 1852), m < touchM ? 'final' : 'rollout', tot);
    // distances
    pts[0].s = 0;
    for (let i = 1; i < pts.length; i++) pts[i].s = pts[i - 1].s + gHav(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
    const iTouch = pts.findIndex(q => q.ph === 'rollout');
    const P = { pts, depR, arrR, liftM, sRoll: pts[iRoll].s, taxiOut: TO ? { ref: TO.ref, sim: TO.sim } : null, sLift: pts[iLift].s, sJ1: pts[iJ1].s, sJ2: pts[iJ2].s, sFAF: pts[iFAF].s, sTouch: pts[iTouch].s, total: pts[pts.length - 1].s, J1, J2, tot };
    P.sRollEnd = P.total;
    // altitudes (feet above sea level)
    const eD = depR.elevFt, eA = arrR.elevFt, A = Math.max(eD + 1500, altAtNm(p, J1)), B = Math.max(eA + 3000, altAtNm(p, J2));
    const F = eA + (P.sTouch - P.sFAF) * FA_GLIDE;
    const ease = u => u * u * (3 - 2 * u);
    pts.forEach(q => {
        if (q.ph === 'roll' || q.ph === 'taxiout') q.alt = eD;
        else if (q.ph === 'climb') { const u = faClamp((q.s - P.sLift) / Math.max(0.1, P.sJ1 - P.sLift), 0, 1); q.alt = eD + (A - eD) * (1 - Math.pow(1 - u, 1.8)); }
        else if (q.ph === 'enroute') q.alt = Math.max(altAtNm(p, q.nm), Math.min(A, B));
        else if (q.ph === 'approach') { const u = faClamp((q.s - P.sJ2) / Math.max(0.1, P.sFAF - P.sJ2), 0, 1); q.alt = B + (F - B) * ease(u); }
        else if (q.ph === 'final') q.alt = eA + Math.max(0, P.sTouch - q.s) * FA_GLIDE;
        else q.alt = eA;
    });
    faTaxiAppend(P, p);
    return P;
}

// ---------- after landing: taxi to a stand ----------
// Real taxiways and stands from OpenStreetMap (Overpass API) when they can be fetched; otherwise a simulated route
// off the runway to an apron (shown as simulated). The taxi route is fetched at the start and kept per airport.
const FA_OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const faTaxiNets = {};          // airport code -> network | false (none) ; a Promise while loading
function faFetchTaxi(ap) {
    if (faTaxiNets[ap.code] !== undefined) return Promise.resolve(faTaxiNets[ap.code]);
    const R = 5000, a = `(around:${R},${ap.lat},${ap.lon})`;
    const q = `[out:json][timeout:45];(way["aeroway"="taxiway"]${a};node["aeroway"="parking_position"]${a};way["aeroway"="parking_position"]${a};node["aeroway"="gate"]${a};);out geom;`;
    const p = (async () => {
        for (const url of [...FA_OVERPASS, ...FA_OVERPASS]) {               // the free servers are often busy: two rounds
            try {
                const res = await fetchTimeout(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) }, 50000);
                if (res.ok) { const net = faTaxiNet(await res.json()); return (faTaxiNets[ap.code] = net); }
            } catch (e) { /* try the next server */ }
        }
        delete faTaxiNets[ap.code];        // try again next time
        return false;
    })();
    faTaxiNets[ap.code] = p;
    return p;
}
// Graph of the taxiways (nodes shared between ways connect them) and the stands
function faTaxiNet(j) {
    const nodes = new Map(), adj = new Map(), stands = [], gates = [];
    const link = (a, b) => { const d = gHav(nodes.get(a)[0], nodes.get(a)[1], nodes.get(b)[0], nodes.get(b)[1]); (adj.get(a) || adj.set(a, []).get(a)).push([b, d]); (adj.get(b) || adj.set(b, []).get(b)).push([a, d]); };
    (j.elements || []).forEach(e => {
        const t = e.tags || {};
        if (e.type === 'way' && t.aeroway === 'taxiway' && e.nodes && e.geometry && e.nodes.length === e.geometry.length) {
            e.nodes.forEach((id, i) => nodes.set(id, [e.geometry[i].lat, e.geometry[i].lon]));
            for (let i = 1; i < e.nodes.length; i++) link(e.nodes[i - 1], e.nodes[i]);
        } else if (t.aeroway === 'parking_position') {
            const g = e.type === 'node' ? { lat: e.lat, lon: e.lon } : e.geometry && e.geometry[e.geometry.length - 1];
            if (g) stands.push({ lat: g.lat, lon: g.lon, ref: t.ref || t.name || '' });
        } else if (t.aeroway === 'gate' && e.type === 'node') gates.push({ lat: e.lat, lon: e.lon, ref: t.ref || t.name || '' });
    });
    const st = stands.length ? stands : gates;
    return nodes.size > 5 && st.length ? { nodes, adj, stands: st } : false;
}
// Smooth corners (Chaikin), so the aircraft turns instead of snapping round
function faSmooth(pts, n) {
    for (let k = 0; k < n; k++) {
        const o = [pts[0]];
        for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
        o.push(pts[pts.length - 1]); pts = o;
    }
    return pts;
}
// Points every ~stepM metres along a line (the first point kept)
function faResample(pts, stepM) {
    const out = [pts[0]];
    for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], q = pts[k], n = Math.max(1, Math.ceil(gHav(a[0], a[1], q[0], q[1]) * 1852 / stepM));
        for (let i = 1; i <= n; i++) out.push([a[0] + (q[0] - a[0]) * i / n, a[1] + (q[1] - a[1]) * i / n]);
    }
    return out;
}
// Route from the end of the roll-out over the taxiways to a stand: [[lat, lon], ...] or null
function faTaxiRoute(net, start, hdg, seed) {
    const { nodes, adj } = net, off = (q) => {             // metres from the runway centre line, and how far ahead
        const d = gHav(start[0], start[1], q[0], q[1]) * 1852, b = (gBearing(start[0], start[1], q[0], q[1]) - hdg) * D2R;
        return { side: Math.abs(Math.sin(b) * d), ahead: Math.cos(b) * d, d };
    };
    // exit: a taxiway node next to the runway, preferably a little ahead
    let exit = null, best = Infinity;
    nodes.forEach((q, id) => { const o = off(q); if (o.d > 700 || o.side < 45 || !adj.has(id)) return; const sc = o.d + (o.ahead < -60 ? 400 : 0); if (sc < best) { best = sc; exit = id; } });
    if (exit === null) return null;
    // Dijkstra over the taxiways
    const dist = new Map([[exit, 0]]), prev = new Map(), done = new Set(), open = [exit];
    while (open.length) {
        let bi = 0; for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi])) bi = i;
        const u = open.splice(bi, 1)[0]; if (done.has(u)) continue; done.add(u);
        (adj.get(u) || []).forEach(([v, w]) => { const nd = dist.get(u) + w; if (!dist.has(v) || nd < dist.get(v)) { dist.set(v, nd); prev.set(v, u); open.push(v); } });
    }
    // stands that can be reached (a taxiway node within 250 m of them)
    const cand = [];
    net.stands.forEach(sd => {
        let nb = null, nd = 0.135;
        done.forEach(id => { const q = nodes.get(id), d = gHav(sd.lat, sd.lon, q[0], q[1]); if (d < nd) { nd = d; nb = id; } });
        if (nb !== null) cand.push({ sd, nb });
    });
    if (!cand.length) return null;
    cand.sort((a, b) => (a.sd.ref || '~').localeCompare(b.sd.ref || '~', undefined, { numeric: true }) || a.sd.lat - b.sd.lat);
    const pick = cand[Math.abs(Math.round(seed * 7919)) % cand.length];
    const ids = []; for (let id = pick.nb; id !== undefined; id = prev.get(id)) ids.unshift(id);
    const pts = [start, ...ids.map(id => nodes.get(id)), [pick.sd.lat, pick.sd.lon]];
    return { pts, ref: pick.sd.ref, sim: false };
}
// Simulated: turn off the runway towards the airport, along a parallel taxiway, into a stand
function faTaxiSim(start, hdg, ap) {
    const toAp = faAngle(gBearing(start[0], start[1], ap.lat, ap.lon) - hdg), side = toAp >= 0 ? 1 : -1;
    const A = gDest(start[0], start[1], hdg + side * 45, 120 / 1852), B = gDest(A[0], A[1], hdg + side * 90, 100 / 1852);
    const C = gDest(B[0], B[1], hdg + 180, 450 / 1852), D = gDest(C[0], C[1], hdg + side * 90, 160 / 1852);
    return { pts: [start, A, B, C, D], ref: '', sim: true };
}
function faTaxiAppend(P, p) {
    const arr = p.destAirport, end = P.pts[P.pts.length - 1].ph === 'taxi' ? P.pts.findIndex(q => q.ph === 'taxi') : P.pts.length;
    P.pts.length = end;                                                       // drop an earlier taxi route
    const last = P.pts[P.pts.length - 1], start = [last.lat, last.lon], net = faTaxiNets[arr.code];
    const T = (net && typeof net.then !== 'function' && faTaxiRoute(net, start, P.arrR.hdg, (p.num || 1) * 0.618)) || faTaxiSim(start, P.arrR.hdg, arr);
    const out = faResample(faSmooth(T.pts, 3), 10).slice(1);
    out.forEach(q => { const s = P.pts[P.pts.length - 1].s + gHav(P.pts[P.pts.length - 1].lat, P.pts[P.pts.length - 1].lon, q[0], q[1]); P.pts.push({ lat: q[0], lon: q[1], ph: 'taxi', nm: P.tot, alt: P.arrR.elevFt, s }); });
    P.total = P.pts[P.pts.length - 1].s;
    P.taxi = { ref: T.ref, sim: T.sim };
}
// When the real taxiways arrive, swap them in (unless the aircraft is already taxiing)
function faLoadTaxi(p, num) {
    faFetchTaxi(p.destAirport).then(() => {
        if (flyAlong.num !== num || !flyAlong.path || flyAlong.s >= flyAlong.path.sRollEnd) return;
        faTaxiAppend(flyAlong.path, p);
    });
}
function faPathAt(P, s) {
    const a = P.pts; s = faClamp(s, 0, P.total);
    let lo = 0, hi = a.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m].s <= s) lo = m; else hi = m; }
    const A = a[lo], B = a[hi], t = B.s > A.s ? (s - A.s) / (B.s - A.s) : 0;
    return { lat: A.lat + (B.lat - A.lat) * t, lon: A.lon + (B.lon - A.lon) * t, alt: A.alt + (B.alt - A.alt) * t, nm: A.nm + (B.nm - A.nm) * t, ph: t < 0.5 ? A.ph : B.ph };
}
// Path distance for a distance flown on the route (where the aircraft is on the map)
function faSForNm(P, nm) {
    if (nm <= 0.3) return P.sRoll || 0;
    if (nm <= P.J1) return P.sLift + (P.sJ1 - P.sLift) * nm / P.J1;
    if (nm >= P.J2) return P.sJ2 + (P.sTouch - P.sJ2) * faClamp((nm - P.J2) / Math.max(0.1, P.tot - P.J2), 0, 1);
    const i = P.pts.findIndex(q => q.ph === 'enroute' && q.nm >= nm);
    return i >= 0 ? P.pts[i].s : P.sJ2;
}

// Flight state at path distance s
function faState(s) {
    const P = flyAlong.path, p = flyAlong.p, q = faPathAt(P, s), onGround = q.ph === 'roll' || q.ph === 'rollout' || q.ph === 'taxi' || q.ph === 'taxiout';
    const w = onGround ? 0.03 : 0.2, a = faPathAt(P, s - w), b = faPathAt(P, s + w);
    const track = gBearing(a.lat, a.lon, b.lat, b.lon);
    const V = FA_V[faCat()], peak = Math.max(4000, flightProfile(p).peak);
    const cruiseGs = alt => Math.max(170, p.spd * (0.42 + 0.58 * Math.min(1, alt / (peak * 0.8))));
    const dT = P.sTouch - s;
    let gs;
    if (q.ph === 'roll') gs = Math.max(6, V[0] * Math.sqrt(Math.max(0, (s - (P.sRoll || 0)) * 1852) / P.liftM));
    else if (q.ph === 'rollout') gs = Math.max(16, V[1] * Math.sqrt(Math.max(0, 1 - (s - P.sTouch) / Math.max(0.05, P.sRollEnd - P.sTouch))));
    else if (q.ph === 'taxi') {                 // about 16 kt, slower in turns and into the stand
        const a = faPathAt(P, s - 0.02), b = faPathAt(P, s + 0.02), turn = Math.abs(faAngle(gBearing(q.lat, q.lon, b.lat, b.lon) - gBearing(a.lat, a.lon, q.lat, q.lon)));
        gs = Math.max(2, Math.min(16, turn > 25 ? 7 : turn > 10 ? 11 : 16, 2 + (P.total - s) * 1852 * 0.07));
    }
    else if (q.ph === 'taxiout') {              // out to the runway: away from the stand slowly, slower in turns and onto the runway
        const a = faPathAt(P, s - 0.02), b = faPathAt(P, s + 0.02), turn = Math.abs(faAngle(gBearing(q.lat, q.lon, b.lat, b.lon) - gBearing(a.lat, a.lon, q.lat, q.lon)));
        gs = Math.max(3, Math.min(TAXI_KT, turn > 25 ? 7 : turn > 10 ? 11 : TAXI_KT, 4 + s * 1852 * 0.06, 5 + (P.sRoll - s) * 1852 * 0.05));
    }
    else if (s < P.sJ1 + 2) gs = V[0] + (cruiseGs(q.alt) - V[0]) * faClamp((s - P.sLift) / 5, 0, 1);
    else if (dT < 20) gs = V[1] + Math.max(0, cruiseGs(q.alt) - V[1]) * faClamp((dT - 3) / 15, 0, 1);
    else gs = cruiseGs(q.alt);
    gs = Math.round(gs);
    const before = faPathAt(P, s - 1.2), after = faPathAt(P, s + 1.2);
    const turn = faAngle(gBearing(q.lat, q.lon, after.lat, after.lon) - gBearing(before.lat, before.lon, q.lat, q.lon));
    const turnRate = turn / (2.4 / (Math.max(gs, 60) / 3600));
    const bank = onGround ? 0 : faClamp(Math.atan(gs * 0.5144 * turnRate * Math.PI / 180 / 9.81) * 180 / Math.PI, -28, 28);
    const vs = (faPathAt(P, s + 0.15).alt - faPathAt(P, s - 0.15).alt) / 0.3 * gs / 60;
    const elev = s < P.total / 2 ? P.depR.elevFt : P.arrR.elevFt;
    return { lon: q.lon, lat: q.lat, track, altFt: q.alt, agl: q.alt - elev, vs, gs, bank, ph: q.ph, onGround, dT, remain: Math.max(0, dT) };
}

function faFov() { return (map && map.transform && map.transform.fov ? map.transform.fov : 36.87) * Math.PI / 180; }
function faTerrain(lon, lat) { try { return map.terrain ? map.queryTerrainElevation([lon, lat]) : null; } catch (e) { return null; } }

// Height of the aircraft's centre on screen: compressed altitude + gear height; on and near the runway it sits on the 3D terrain
function faPlaneVis(st) {
    const P = flyAlong.path, near = st.agl < 1000 && (st.dT < 6 || flyAlong.s < P.sLift + 3);
    let corr = 0;
    if (near) {
        const rw = (flyAlong.s < P.total / 2 ? P.depR.elevFt : P.arrR.elevFt) * 0.3048, t = faTerrain(st.lon, st.lat);
        if (t !== null && Math.abs(t - rw) < 80) corr = (t - rw) * (1 - faClamp(st.agl / 1000, 0, 1));
    }
    return faVis(st.altFt * 0.3048) + corr + FA3D.gearDrop(faModel());
}

// ---------- cameras ----------
function faViewName(v) {
    const da = currentLang === 'da';
    return { chase: da ? 'Bag flyet' : 'Chase', cockpit: 'Cockpit', wing: da ? 'Vinduesplads' : 'Window seat', side: da ? 'Fra siden' : 'Side view', free: da ? 'Frit kamera' : 'Free camera' }[v] || v;
}
// Camera in the renderer's frame (metres; x right, y along camBrg, z up; origin = the aircraft's centre):
// { eye, look (a point it looks at), near (clip distance), noModel (inside the aircraft) }
function faView(st, camBrg) {
    const cv = map.getCanvas(), fr = FA3D.framing(faModel(), cv.clientWidth / Math.max(1, cv.clientHeight), faFov()), v = flyAlong.view;
    const ry = faAngle(st.track - camBrg) * D2R, pi = flyAlong.pitch * D2R, bk = flyAlong.bank * D2R, cat = faModel();
    const orbit = (yaw, el, dist) => {
        const y = yaw * D2R, e = el * D2R, T = [0, 0, dist * 0.04];
        return { eye: [T[0] + Math.sin(y) * Math.cos(e) * dist, T[1] - Math.cos(y) * Math.cos(e) * dist, T[2] + Math.sin(e) * dist], look: T, near: 2 };
    };
    if (v === 'cockpit') {
        const eye = FA3D.bodyPoint(cat, 'cockpit', ry, pi, bk), d = FA3D.bodyPoint(cat, [0, Math.cos(4 * D2R), -Math.sin(4 * D2R)], ry, pi, 0);
        return { eye, look: eye.map((x, i) => x + d[i] * 100), near: 1, noModel: true };
    }
    if (v === 'wing') return { eye: FA3D.bodyPoint(cat, 'window', ry, pi, bk), look: FA3D.bodyPoint(cat, 'windowLook', ry, pi, 0), near: 0.3 };
    if (v === 'side') return orbit(78, 4, fr.D * (cv.clientWidth < cv.clientHeight ? 1.3 : 0.8));   // portrait: further out, the whole aircraft in view
    if (v === 'free') return orbit(flyAlong.orbit.yaw, flyAlong.orbit.el, fr.D * flyAlong.orbit.dist);
    const dn = fr.down * D2R;
    return { eye: [0, -fr.D, fr.H], look: [0, -fr.D + Math.cos(dn) * 100, fr.H - Math.sin(dn) * 100], near: 2 };
}
function faOffset(lat, lon, east, north) { const d = Math.hypot(east, north); return d < 1e-3 ? [lat, lon] : gDest(lat, lon, Math.atan2(east, north) / D2R, d / 1852); }
// MapLibre camera: same position and direction as the 3D renderer's camera
function faCamera(st, camBrg, visAlt, V) {
    V = V || faView(st, camBrg);
    const cb = camBrg * D2R, E = V.eye, c = faOffset(st.lat, st.lon, E[0] * Math.cos(cb) + E[1] * Math.sin(cb), -E[0] * Math.sin(cb) + E[1] * Math.cos(cb));
    const camAlt = visAlt + E[2], dx = V.look[0] - E[0], dy = V.look[1] - E[1], dz = V.look[2] - E[2];
    const el = faClamp(Math.atan2(dz, Math.hypot(dx, dy)), -88 * D2R, 8 * D2R), brg = camBrg + Math.atan2(dx, dy) / D2R;
    // aim point: shorter near the ground (less clipping); high up further out, so MapLibre loads tiles matching the real distance to the ground
    const agl = camAlt - (flyAlong.ground || 0);
    let ahead = Math.max(faClamp(agl * 6, 600, 4000), agl * 2);
    if (-el > 0.02) ahead = Math.min(ahead, Math.max(60, agl / Math.sin(-el)));
    const t = gDest(c[0], c[1], brg, ahead * Math.cos(el) / 1852);
    return map.calculateCameraOptionsFromTo(new maplibregl.LngLat(c[1], c[0]), camAlt, new maplibregl.LngLat(t[1], t[0]), camAlt + ahead * Math.sin(el));
}
function setFlyAlongView(v) {
    if (!FA_VIEWS.includes(v)) return;
    if (v === 'free' && flyAlong.view !== 'free') {   // start the free camera where the current one is
        const cv = map.getCanvas(); flyAlong.orbit = flyAlong.view === 'side' ? { yaw: 78, el: 4, dist: cv.clientWidth < cv.clientHeight ? 1.3 : 0.8 } : { yaw: 0, el: 8, dist: 1 };
    }
    flyAlong.view = v;
    try { if (v !== 'free') localStorage.setItem('bingoFlyView', v); } catch (e) { /* private mode */ }
    document.body.classList.toggle('fly-cockpit', v === 'cockpit');
    const b = document.querySelector('#fly-hud .fh-cam b'); if (b) b.textContent = faViewName(v);
}
function cycleFlyAlongView() { setFlyAlongView(FA_VIEWS[(FA_VIEWS.indexOf(flyAlong.view) + 1) % FA_VIEWS.length]); }

// While flying along the map's own mouse/touch handling is off: dragging turns the free camera around the aircraft,
// the wheel or a pinch moves it closer or further away.
function faInput(on) {
    if (!map) return;
    const H = ['dragPan', 'dragRotate', 'scrollZoom', 'touchZoomRotate', 'touchPitch', 'doubleClickZoom', 'keyboard', 'boxZoom'];
    if (on) {
        flyAlong.handlers = H.filter(h => map[h] && map[h].isEnabled && map[h].isEnabled());
        flyAlong.handlers.forEach(h => map[h].disable());
        const el = map.getCanvasContainer(), pts = new Map();
        const down = e => { if (!isFlyingAlong()) return; pts.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } };
        const move = e => {
            if (!pts.has(e.pointerId)) return;
            const prev = pts.get(e.pointerId), cur = [e.clientX, e.clientY];
            if (pts.size === 2) {
                const other = [...pts].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(prev[0] - other[0], prev[1] - other[1]), d1 = Math.hypot(cur[0] - other[0], cur[1] - other[1]);
                if (d0 > 10) faZoomOrbit(d0 / Math.max(10, d1));
            } else {
                const dx = cur[0] - prev[0], dy = cur[1] - prev[1];
                if (Math.abs(dx) + Math.abs(dy) > 0) {
                    if (flyAlong.view !== 'free') setFlyAlongView('free');
                    flyAlong.orbit.yaw = (flyAlong.orbit.yaw + dx * 0.35 + 540) % 360 - 180;
                    flyAlong.orbit.el = faClamp(flyAlong.orbit.el + dy * 0.25, -6, 70);
                }
            }
            pts.set(e.pointerId, cur);
        };
        const up = e => pts.delete(e.pointerId);
        const wheel = e => { if (!isFlyingAlong()) return; e.preventDefault(); faZoomOrbit(Math.exp(e.deltaY * 0.0015)); };
        el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
        el.addEventListener('wheel', wheel, { passive: false });
        flyAlong.drag = () => { ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel'].forEach((n, i) => el.removeEventListener(n, [down, move, up, up, wheel][i])); };
    } else {
        (flyAlong.handlers || []).forEach(h => map[h] && map[h].enable());
        flyAlong.handlers = null;
        if (flyAlong.drag) flyAlong.drag();
        flyAlong.drag = null;
    }
}
function faZoomOrbit(f) {
    if (flyAlong.view !== 'free') setFlyAlongView('free');
    flyAlong.orbit.dist = faClamp(flyAlong.orbit.dist * f, 0.45, 4);
}

// ---------- the sun: elevation and direction at the aircraft, from the real time ----------
function faTime() { return flyAlong.timeOverride !== null ? flyAlong.timeOverride : Date.now(); }
function faSun(st) {
    const sp = sunPosition(new Date(faTime()));
    return { el: sunAltitude(st.lat, st.lon, sp), az: gBearing(st.lat, st.lon, sp.lat, sp.lon) };
}
function faSunDir(sun, camBrg) {
    const a = (sun.az - camBrg) * D2R, e = sun.el * D2R;
    return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)];
}
function faDayWord(L) {
    const da = currentLang === 'da';
    return L.night > 0.6 ? (da ? 'nat' : 'night') : L.day > 0.85 ? (da ? 'dag' : 'day') : L.el > -6 ? (da ? 'solnedgang/-opgang' : 'sunset/sunrise') : (da ? 'skumring' : 'twilight');
}
// Sky, haze and ground brightness for the time of day (only when it has changed noticeably)
function faApplyDaylight(sun, force, agl) {
    // city lights are coarse images: close to the ground they would smear into orange blobs, so they fade out down low
    const low = faClamp((agl || 0) / 1200, 0.2, 1);
    const L = FA3D.light(sun.el), key = Math.round(L.day * 20) + ':' + Math.round(L.night * 20) + ':' + Math.round(low * 10);
    flyAlong.day = L;
    if (!force && key === flyAlong.dayKey) return;
    flyAlong.dayKey = key;
    const mix = (dusk, day, night) => { const c = dusk.map((v, i) => { const a = v + (day[i] - v) * L.day; return a + (night[i] - a) * L.night; }); return '#' + c.map(v => Math.round(faClamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); };
    try {
        if (typeof map.setSky === 'function') map.setSky({
            'sky-color': mix([0.32, 0.38, 0.62], [0.25, 0.49, 0.78], [0.03, 0.05, 0.1]), 'horizon-color': mix([0.98, 0.64, 0.42], [0.84, 0.89, 0.95], [0.1, 0.14, 0.22]),
            'sky-horizon-blend': 0.6, 'fog-color': mix([0.9, 0.68, 0.55], [0.85, 0.89, 0.93], [0.05, 0.07, 0.11]), 'fog-ground-blend': 0.35, 'horizon-fog-blend': 0.8, 'atmosphere-blend': 0 });
        if (map.getLayer('flyalong-sat')) {
            map.setPaintProperty('flyalong-sat', 'raster-brightness-max', 0.16 + 0.84 * (1 - L.night) * (0.7 + 0.3 * L.day));
            map.setPaintProperty('flyalong-sat', 'raster-saturation', -0.5 * L.night + 0.1 * L.day);
            map.setPaintProperty('flyalong-sat', 'raster-brightness-min', 0.06 * L.day);
        }
        if (map.getLayer('flyalong-night')) map.setPaintProperty('flyalong-night', 'raster-opacity', 0.9 * L.night * low);
        // roads: asphalt by day, sodium street lights at night; buildings and water darken with the light
        if (map.getLayer('flyalong-roads')) { map.setPaintProperty('flyalong-roads', 'line-color', mix([0.42, 0.38, 0.36], [0.33, 0.34, 0.36], [1, 0.7, 0.36])); map.setPaintProperty('flyalong-roads', 'line-blur', 0.4 + 1.6 * L.night); }
        if (map.getLayer('flyalong-buildings')) map.setPaintProperty('flyalong-buildings', 'fill-extrusion-color', mix([0.72, 0.6, 0.52], [0.84, 0.81, 0.76], [0.1, 0.1, 0.12]));
        if (map.getLayer('flyalong-water')) map.setPaintProperty('flyalong-water', 'fill-color', mix([0.16, 0.2, 0.33], [0.06, 0.23, 0.37], [0.01, 0.02, 0.05]));
        if (map.getLayer('flyalong-waves')) map.setPaintProperty('flyalong-waves', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 11, 0, 13, 0.35 * (1 - L.night), 16, 0.55 * (1 - L.night)]);
        if (map.getLayer('occ-background') && flyAlong.bg) map.setPaintProperty('occ-background', 'background-color', mix([0.4, 0.36, 0.38], [0.4, 0.47, 0.53], [0.03, 0.04, 0.05]));   // while tiles load, and beyond the last tiles: the colour of distant haze
        if (map.getLayer('flyalong-hillshade')) map.setPaintProperty('flyalong-hillshade', 'hillshade-illumination-direction', Math.round(((sun.az % 360) + 360) % 360));
    } catch (e) { /* style not ready */ }
}

// ---------- other aircraft of the game within 50 NM ----------
// While flying along the whole game runs at the fly-along's speed, so the other aircraft are simply where the game has them.
function faRouteNm() { const p = flyAlong.p; return faClamp(faPathAt(flyAlong.path, flyAlong.s).nm, 0, p ? p.totalDistNm : 0); }
function faTraffic(st, visAlt) {
    const out = [], cb = flyAlong.camBrg * D2R, cosL = Math.cos(st.lat * D2R);
    Object.values(activePlaneMarkers).forEach(q => {
        if (q.num === flyAlong.num || q.landed || !q.route) return;
        if (q.taxiOut && q.taxiOut.state === 'wait') return;                // at the gate: not placed yet
        const cat = FA_V[q.ac && q.ac.cat] ? FA3D.modelKey(q.ac) : 'narrow', taxi = isTaxiingOut(q);
        const nm = Math.min(q.route.total, q.flownDistNm);
        if (nm >= q.route.total - 0.2) return;
        let pos, hdg, altFt, vs, z;
        if (taxi) {                                                           // taxiing out to its runway, on the ground
            const t = taxiOutPos(q); pos = [t.lon, t.lat]; hdg = taxiOutHeading(q); altFt = q.taxiOut.rw.elevFt || 0; vs = 0;
            z = altFt * 0.3048 + FA3D.gearDrop(cat) - visAlt;
        } else {
            pos = planeRoutePos(q, nm);
            const ahead = planeRoutePos(q, Math.min(q.route.total, nm + 0.5)); hdg = gBearing(pos[1], pos[0], ahead[1], ahead[0]);
            altFt = altAtNm(q, nm); vs = altAtNm(q, Math.min(q.route.total, nm + 1)) - altFt; z = altFt * 0.3048 - visAlt;
        }
        if (Math.abs(pos[1] - st.lat) > 1 || gHav(st.lat, st.lon, pos[1], pos[0]) > 50) return;
        const ex = (pos[0] - st.lon) * 111320 * cosL, ny = (pos[1] - st.lat) * 110540;
        out.push({ num: q.num, flightNo: q.flightNo, cat, altFt, nm: gHav(st.lat, st.lon, pos[1], pos[0]), ground: taxi,
            x: ex * Math.cos(cb) - ny * Math.sin(cb), y: ex * Math.sin(cb) + ny * Math.cos(cb), z,
            yaw: faAngle(hdg - flyAlong.camBrg) * D2R, pitch: Math.atan2(vs, 6076) , livery: FA3D.livery(q.num, q.ac && q.ac.cargo), cruise: altFt > 26000 });
    });
    return out;
}
function faTrafficLabels(list, labels, st) {
    const hud = document.getElementById('fly-hud'); if (!hud) return;
    let box = hud.querySelector('.fh-tfc'); if (!box) { box = document.createElement('div'); box.className = 'fh-tfc'; hud.appendChild(box); }
    const da = currentLang === 'da', seen = new Set(), off = hud.getBoundingClientRect(), cv = map.getCanvas().getBoundingClientRect();
    labels.forEach(l => {
        const t = list.find(x => x.num === l.num); if (!t) return;
        const x = l.x + cv.left - off.left, y = l.y + cv.top - off.top;
        if (x < -40 || y < -40 || x > off.width + 40 || y > off.height + 40) return;
        seen.add(String(t.num));
        let el = box.querySelector(`[data-n="${t.num}"]`);
        if (!el) { el = document.createElement('div'); el.dataset.n = t.num; box.appendChild(el); }
        const dAlt = Math.round((t.altFt - st.altFt) / 100);
        const txt = `${t.flightNo} · ${t.nm < 10 ? t.nm.toFixed(1) : Math.round(t.nm)} NM · ${dAlt >= 0 ? '+' : '−'}${String(Math.abs(dAlt)).padStart(3, '0')}`;
        if (el.textContent !== txt) el.textContent = txt;
        el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    });
    [...box.children].forEach(el => { if (!seen.has(el.dataset.n)) el.remove(); });
    flyAlong.labels = list.map(t => t.num);                         // all within 50 NM (also those off screen)
}

// ---------- sound: engines and wind (synthesised), cabin chimes ----------
const faSnd = { nodes: null, ding: {} };
function faSoundOn() { return flyAlong.sound && !(typeof isMuted !== 'undefined' && isMuted); }
function faSoundStart() {
    if (faSnd.nodes || typeof audioCtx === 'undefined') return;
    try {
        const ac = audioCtx; if (ac.state === 'suspended') ac.resume();
        const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
        let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }   // brown noise: rumble
        const wbuf = ac.createBuffer(1, len, ac.sampleRate), wd = wbuf.getChannelData(0); for (let i = 0; i < len; i++) wd[i] = (Math.random() * 2 - 1) * 0.5;   // white noise: air
        const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
        const air = ac.createBufferSource(); air.buffer = wbuf; air.loop = true;
        const rumble = ac.createBiquadFilter(); rumble.type = 'lowpass'; rumble.frequency.value = 220;
        const rg = ac.createGain(); rg.gain.value = 0;
        const hiss = ac.createBiquadFilter(); hiss.type = 'bandpass'; hiss.frequency.value = 1400; hiss.Q.value = 0.6;
        const hg = ac.createGain(); hg.gain.value = 0;
        const whine = ac.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 2400;
        const wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 2400; wf.Q.value = 8;
        const wg = ac.createGain(); wg.gain.value = 0;
        const cabin = ac.createBiquadFilter(); cabin.type = 'lowpass'; cabin.frequency.value = 9000;    // muffled inside the aircraft
        const out = ac.createGain(); out.gain.value = 0;
        src.connect(rumble); rumble.connect(rg); rg.connect(cabin);
        air.connect(hiss); hiss.connect(hg); hg.connect(cabin);
        whine.connect(wf); wf.connect(wg); wg.connect(cabin);
        cabin.connect(out); out.connect(ac.destination);
        src.start(); air.start(); whine.start();
        faSnd.nodes = { src, air, whine, rg, hg, wg, wf, cabin, out };
    } catch (e) { faSnd.nodes = null; }
}
function faSoundStop() {
    const n = faSnd.nodes; faSnd.nodes = null; if (!n) return;
    try { const t = audioCtx.currentTime; n.out.gain.setTargetAtTime(0, t, 0.15); setTimeout(() => { try { n.src.stop(); n.air.stop(); n.whine.stop(); n.out.disconnect(); } catch (e) { /* gone */ } }, 600); } catch (e) { /* ignore */ }
}
// thrust 0..1 from the phase of flight
function faThrust(st) {
    const P = flyAlong.path;
    if (flyAlong.landedAt) return 0.08;
    if (st.ph === 'roll') return 1;
    if (st.ph === 'rollout') return flyAlong.touchAt >= 0 && (performance.now() - flyAlong.touchAt) * flyAlong.speed < 9000 ? 0.85 : 0.15;   // reverse thrust
    if (st.ph === 'taxi' || st.ph === 'taxiout') return 0.22;
    if (flyAlong.s < P.sJ1 + 3 || st.vs > 300) return 0.9;
    if (st.vs < -300) return 0.3;
    if (st.dT < 25) return 0.5;
    return 0.62;
}
function faSoundFrame(st) {
    const n = faSnd.nodes; if (!n) return;
    const t = audioCtx.currentTime, on = faSoundOn() && !flyAlong.entering ? 1 : 0, vol = (typeof masterVolume === 'number' ? masterVolume : 0.5);
    const th = faThrust(st), inside = flyAlong.view === 'cockpit' || flyAlong.view === 'wing';
    const near = flyAlong.view === 'chase' || flyAlong.view === 'wing' ? 1 : flyAlong.view === 'cockpit' ? 0.55 : 0.75;
    n.out.gain.setTargetAtTime(on * vol * 0.22 * near, t, 0.3);   // faint
    n.rg.gain.setTargetAtTime(0.25 + th * 0.55, t, 0.6);
    n.hg.gain.setTargetAtTime(0.04 + Math.min(1, st.gs / 480) * 0.18 + th * 0.06, t, 0.6);
    n.wg.gain.setTargetAtTime(0.004 + th * 0.022, t, 0.6);
    n.whine.frequency.setTargetAtTime(1500 + th * 1700, t, 0.8); n.wf.frequency.setTargetAtTime(1500 + th * 1700, t, 0.8);
    n.cabin.frequency.setTargetAtTime(inside ? 900 : 9000, t, 0.2);
}
// The two-tone cabin chime (seat-belt sign), once per event
function faDing(key) {
    if (faSnd.ding[key]) return; faSnd.ding[key] = true;
    if (!faSoundOn() || typeof audioCtx === 'undefined') return;
    try {
        const ac = audioCtx, t = ac.currentTime, vol = (typeof masterVolume === 'number' ? masterVolume : 0.5);
        [[740, 0], [587, 0.55]].forEach(([f, d]) => {
            const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
            g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.22 * vol, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + d + 1.6);
            o.connect(g); g.connect(ac.destination); o.start(t + d); o.stop(t + d + 1.7);
        });
    } catch (e) { /* no audio */ }
}
function faChimes(st) {
    const P = flyAlong.path;
    if (flyAlong.s < P.sJ1 + 30 && st.altFt > 10000 && st.vs > 200) faDing('climb10k');     // seat-belt sign off
    if (flyAlong.s > P.sJ1 + 5 && st.vs < -400 && st.dT > 25) faDing('descent');             // top of descent
    if (st.dT < 25 && st.dT > 8 && !st.onGround) faDing('approach');                        // cabin crew, seats for landing
}
function toggleFlyAlongSound() {
    flyAlong.sound = !flyAlong.sound;
    try { localStorage.setItem('bingoFlySound', flyAlong.sound ? '1' : '0'); } catch (e) { /* private mode */ }
    if (flyAlong.sound && typeof isMuted !== 'undefined' && isMuted && typeof toggleMute === 'function') toggleMute();   // turning it on also unmutes the app
    if (flyAlong.sound) faSoundStart(); else faSoundStop();
    faSoundButton();
}
// The sound button shows whether the aircraft sound is on (also when the app's mute button changed it)
function faSoundButton() {
    const b = document.querySelector('#fly-hud .fh-snd'); if (!b) return;
    const on = faSoundOn(), da = currentLang === 'da', i = b.querySelector('.material-icons-outlined'), l = b.querySelector('.fh-l');
    const icon = on ? 'volume_up' : 'volume_off', txt = on ? (da ? 'Lyd til' : 'Sound on') : (da ? 'Lyd fra' : 'Sound off');
    if (i && i.textContent !== icon) i.textContent = icon;
    if (l && l.textContent !== txt) l.textContent = txt;
    b.setAttribute('aria-pressed', String(on)); b.classList.toggle('off', !on);
}

// Ground height under/ahead of the aircraft (smoothed), used for the altitude compression and the cloud heights
function faUpdateGround(st, dt, snap) {
    const P = flyAlong.path;
    let target;
    if (flyAlong.s < P.sJ1 || st.dT < 18) target = (flyAlong.s < P.total / 2 ? P.depR.elevFt : P.arrR.elevFt) * 0.3048;
    else {
        const vals = [0, 5, 10].map(km => { const q = km ? gDest(st.lat, st.lon, st.track, km / 1.852) : [st.lat, st.lon]; return faTerrain(q[1], q[0]); }).filter(v => v !== null);
        target = vals.length ? Math.max(0, ...vals) : (flyAlong.ground || 0);
    }
    if (flyAlong.ground === null || snap) flyAlong.ground = target;
    else flyAlong.ground += (target - flyAlong.ground) * (1 - Math.exp(-dt / 3));
}

// ---------- weather: cloud cover around the aircraft and wind at the airports (Open-Meteo) ----------
async function faFetchWx(lat, lon) {
    if (flyAlong.wxBusy || Date.now() - flyAlong.wxTried < 60000) return;
    flyAlong.wxBusy = true; flyAlong.wxTried = Date.now();
    const pts = [], c = Math.max(0.3, Math.cos(lat * Math.PI / 180));
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) pts.push([+(lat + a * 0.35).toFixed(2), +(lon + b * 0.35 / c).toFixed(2)]);
    try {
        const res = await fetchTimeout(`https://api.open-meteo.com/v1/forecast?latitude=${pts.map(q => q[0]).join(',')}&longitude=${pts.map(q => q[1]).join(',')}&current=cloud_cover_low,cloud_cover_mid,cloud_cover_high`, {}, 8000);
        if (res.ok && isFlyingAlong()) {
            const j = await res.json(), arr = Array.isArray(j) ? j : [j];
            const grid = arr.map((r, i) => ({ lat: pts[i][0], lon: pts[i][1], low: r.current.cloud_cover_low, mid: r.current.cloud_cover_mid, high: r.current.cloud_cover_high }));
            if (grid.every(g => [g.low, g.mid, g.high].every(v => typeof v === 'number'))) { flyAlong.wx = { lat, lon, grid }; flyAlong.wxVer++; }
        }
    } catch (e) { /* no weather: simulated clouds */ }
    flyAlong.wxBusy = false;
}
function faCloudCover(la, lo) {
    const g = flyAlong.wx.grid; let sw = 0; const out = { low: 0, mid: 0, high: 0 };
    g.forEach(q => { const d = (q.lat - la) ** 2 + ((q.lon - lo) * Math.cos(la * Math.PI / 180)) ** 2, w = 1 / (d + 0.01); sw += w; out.low += q.low * w; out.mid += q.mid * w; out.high += q.high * w; });
    out.low /= sw; out.mid /= sw; out.high /= sw; return out;
}
async function faFetchWind(p, num) {
    try {
        const a = [p.depAirport, p.destAirport];
        const res = await fetchTimeout(`https://api.open-meteo.com/v1/forecast?latitude=${a.map(x => x.lat).join(',')}&longitude=${a.map(x => x.lon).join(',')}&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=kn`, {}, 8000);
        if (!res.ok) return;
        const j = await res.json(), arr = Array.isArray(j) ? j : [j];
        if (flyAlong.num !== num || arr.length < 2) return;
        const w = arr.map(r => ({ dir: r.current.wind_direction_10m, kt: r.current.wind_speed_10m }));
        if (w.some(x => typeof x.dir !== 'number' || typeof x.kt !== 'number')) return;
        flyAlong.wind = { dep: w[0], dest: w[1] };
        // pick runways into the wind; an end that is already being flown is kept
        const P = flyAlong.path, nm = faPathAt(P, flyAlong.s).nm;
        const depR = flyAlong.s < P.sJ1 ? P.depR : faPickRunway(p.depAirport, P.depR.hdg, w[0]);
        const arrR = flyAlong.s > P.sJ2 ? P.arrR : faPickRunway(p.destAirport, P.arrR.hdg, w[1]);
        if (depR.id === P.depR.id && arrR.id === P.arrR.id) return;
        const NP = faBuildPath(p, depR, arrR);
        flyAlong.s = flyAlong.s < P.sJ1 ? flyAlong.s : flyAlong.s > P.sJ2 ? NP.sJ2 + (flyAlong.s - P.sJ2) : faSForNm(NP, nm);
        flyAlong.path = NP;
        renderFlyHud(p, true);
    } catch (e) { /* keep the runways lined up with the route */ }
}

// ---------- start / stop ----------
function startFlyAlong(num) {
    const p = activePlaneMarkers[num];
    if (!map || !p || p.landed || !p.route || isFlyingAlong()) return;
    const c = map.getCenter();
    flyAlong.saved = { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(),
        maxPitch: map.getMaxPitch(), globe: isGlobeMode, padding: map.getPadding(),
        clamp: typeof map.getCenterClampedToGround === 'function' ? map.getCenterClampedToGround() : true };
    if (trackedFlightNum !== null) releaseTracking(true);           // the fly-along has its own camera and clock (following resumes on exit)
    const r = p.route, tot = r.total, a = routePosAt(r, Math.min(10, tot * 0.3)), b = routePosAt(r, Math.max(0, tot - 10));
    if (p.taxiOut && p.taxiOut.state === 'wait') taxiOutBegin(p);          // still at the gate: its stand and taxi route are fixed now
    const depR = p.taxiOut && p.taxiOut.rw ? p.taxiOut.rw : faPickRunway(p.depAirport, gBearing(p.depAirport.lat, p.depAirport.lon, a[1], a[0]));
    const arrR = faPickRunway(p.destAirport, gBearing(b[1], b[0], p.destAirport.lat, p.destAirport.lon));
    Object.assign(flyAlong, { num, p, path: faBuildPath(p, depR, arrR), last: 0, fade: 0, t0: performance.now(), ground: null, touchAt: -1, landedAt: 0,
        calls: {}, wx: null, wind: null, wxTried: 0, mist: 0, clock: 0, dayKey: '', labels: [], acarsOpen: false, acarsDiv: null, xtk: 0, routeAt: 0, qnh: null, n1: undefined, n1At: 0, crs: null, glint: false, glintAt: 0, poi: [], poiAt: 0 });
    faSnd.ding = {};
    faLoadTaxi(p, num);
    flyAlong.s = isTaxiingOut(p) ? Math.min(p.taxiOut.done, flyAlong.path.sRoll) : faSForNm(flyAlong.path, p.flownDistNm);
    const st = faState(flyAlong.s);
    faSnap(st);
    if (isGlobeMode) { isGlobeMode = false; applyCurrentProjection(); }   // the chase view is drawn on the flat map
    map.setMaxPitch(100);                                            // the free camera may look slightly upwards
    map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    setFlyAlongSky(true);
    setFlyAlongImagery(true);
    document.body.classList.add('fly-along');
    document.body.classList.toggle('fly-cockpit', flyAlong.view === 'cockpit');
    faInput(true);
    FA3D.init(map.getContainer());
    faMist();
    faApplyDaylight(faSun(st), true, st.agl * 0.3048);
    renderFlyHud(p, true);
    if (flyAlong.sound) faSoundStart();
    // swoop down into position (aimed at where the aircraft will be when the swoop ends), then fly frame by frame
    flyAlong.entering = true;
    faUpdateGround(st, 0, true);
    const lead = faState(Math.min(flyAlong.path.total, flyAlong.s + st.gs / 3600 * 2.6 * flyAlong.speed));
    map.stop();
    map.flyTo({ ...faCamera(lead, lead.track, faPlaneVis(lead)), duration: 2600, essential: true });
    flyAlong.flat = faFlatOnly(); flyAlong.gcBad = 0; flyAlong.gcAt = 0;
    map.once('moveend', () => { flyAlong.entering = false; if (isFlyingAlong() && !flyAlong.flat) setFlyAlongTerrain(true); });
    faFetchWx(st.lat, st.lon);
    faFetchWind(p, num); faFetchQnh(p, num);
    showToast(currentLang === 'da' ? `Flyver med ${p.flightNo} – Esc for at stoppe` : `Flying along with ${p.flightNo} – Esc to stop`);
}

function stopFlyAlong(quiet) {
    if (!isFlyingAlong()) return;
    const s = flyAlong.saved, num = flyAlong.num;
    flyAlong.num = null; flyAlong.p = null; flyAlong.entering = false;
    document.body.classList.remove('fly-along', 'fly-cockpit');
    faInput(false);
    faSoundStop();
    renderFlyHud(null);
    FA3D.clear();
    faMist(0);
    setFlyAlongTerrain(false);
    setFlyAlongSky(false);
    setFlyAlongImagery(false);
    if (!map || !s) return;
    map.stop();
    if (typeof map.setCenterClampedToGround === 'function') map.setCenterClampedToGround(s.clamp);
    if (typeof endFollowCamera === 'function') endFollowCamera();
    // back to the map view from before, and to following the aircraft as usual (aimed where it will be when the flight ends)
    const p = activePlaneMarkers[num], follow = !!(p && !p.landed && p.route), dur = 1600;
    const center = isTaxiingOut(p) ? [p.lon, p.lat] : follow ? routePosAt(p.route, Math.min(p.route.total, p.flownDistNm + (p.nmps || CONSTANT_NM_PER_SECOND) * dur / 1000)) : p ? [p.lon, p.lat] : s.center;
    const focused = focusedFlightNum !== null && typeof focusPadding === 'function';
    map.flyTo({ center, zoom: s.zoom, pitch: s.pitch, bearing: s.bearing, padding: focused ? focusPadding() : s.padding, duration: dur, essential: true });
    map.once('moveend', () => {
        map.jumpTo({ elevation: 0 });                                // the chase camera aimed at a point in the air; back on the ground
        map.setMaxPitch(s.maxPitch);
        // something stopped the flight back half way (a touch, a resize ...): still end up looking straight down, north up, as before
        if (!isFlyingAlong() && (Math.abs(map.getPitch() - s.pitch) > 0.5 || Math.abs(angDiff(map.getBearing(), s.bearing)) > 0.5 || Math.abs(map.getZoom() - s.zoom) > 0.05))
            map.easeTo({ zoom: s.zoom, pitch: s.pitch, bearing: s.bearing, duration: 500, essential: true });
        if (s.globe && !isGlobeMode) { isGlobeMode = true; applyCurrentProjection(); }
        if (focused && typeof applyFocusPadding === 'function') applyFocusPadding(false);
    });
    // follow the aircraft again straight away: the follow camera waits while the map is still flying back,
    // and grabbing the map releases it as usual
    if (follow && trackedFlightNum === null) {
        trackedFlightNum = num; if (p.el) p.el.classList.add('selected-plane');
        if (typeof updateTrackPill === 'function') updateTrackPill();
        if (focusedFlightNum === num && typeof updateFlightFocus === 'function') updateFlightFocus();
    }
    if (!quiet) showToast(follow ? (currentLang === 'da' ? 'Følger flyet igen' : 'Following the aircraft again') : (currentLang === 'da' ? 'Tilbage til kortet' : 'Back to the map'));
}

function setFlyAlongSpeed(x) {
    flyAlong.speed = x;
    document.querySelectorAll('#fly-hud .fh-x button').forEach(b => b.classList.toggle('on', +b.dataset.x === x));
}
// Camera, attitude, gear and flaps straight to what they should be at the current point (after a jump)
function faSnap(st) {
    flyAlong.camBrg = st.track; flyAlong.bank = st.bank; flyAlong.pitch = st.onGround ? 0 : Math.atan2(st.vs, st.gs * 101.27) * 180 / Math.PI + 2.2;
    const t = faConfig(st); flyAlong.gear = t.gear; flyAlong.flap = t.flap; flyAlong.flapExt = t.ext;
}
// Put the aircraft at path distance s at once: attitude, gear, flaps and the ground under it follow straight away.
// Only the tests and the news pictures jump (the player cannot: the aircraft flies its own flight); every jump goes
// through here, because moving s alone leaves the map's terrain behind, which MapLibre 5.0 does not cope with.
function faJumpTo(s) {
    flyAlong.s = s; flyAlong.touchAt = -1; flyAlong.landedAt = 0; flyAlong.calls = {};
    const st = faState(s); faSnap(st); faUpdateGround(st, 0, true);
    return st;
}

// Gear and flaps for the phase of flight: { gear 0/1, flap (radians), ext 0..1 }
function faConfig(st) {
    const P = flyAlong.path, s = flyAlong.s;
    if (st.ph === 'roll' || (s < P.sJ1 && st.agl < 1500)) return { gear: st.ph === 'roll' || st.agl < 300 ? 1 : 0, flap: 0.17, ext: 0.55 };
    if (st.ph === 'rollout') return { gear: 1, flap: 0.6, ext: 1 };
    if (st.ph === 'taxi') return { gear: 1, flap: 0, ext: 0 };               // flaps up after landing
    if (st.dT < 7) return { gear: 1, flap: 0.6, ext: 1 };
    if (st.dT < 11) return { gear: 1, flap: 0.35, ext: 1 };
    if (st.dT < 17) return { gear: 0, flap: 0.17, ext: 0.6 };
    return { gear: 0, flap: 0, ext: 0 };
}

// Short spoken-style call-outs, as in a simulator (shown once each)
function faCallout(key, text) {
    if (flyAlong.calls[key]) return;
    flyAlong.calls[key] = true;
    const hud = document.getElementById('fly-hud'); if (!hud) return;
    let el = hud.querySelector('.fh-call');
    if (!el) { el = document.createElement('div'); el.className = 'fh-call'; hud.appendChild(el); }
    el.textContent = text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    // the aircraft reports off / on / in by ACARS by itself (simulated)
    const p = flyAlong.p, oooi = { out: ['OUT', p && p.depAirport], pos: ['OFF', p && p.depAirport], td: ['ON', p && p.destAirport], welcome: ['IN', p && p.destAirport] }[key];
    if (oooi && oooi[1] && typeof acarsAdd === 'function') acarsAdd(flyAlong.num, false, `${oooi[0]} ${oooi[1].code} ${acarsUtc()}Z`, true);
}
function faCallouts(st) {
    const da = currentLang === 'da', P = flyAlong.path, V = FA_V[faCat()];
    if (st.ph === 'taxiout') { const T = P.taxiOut || {}; faCallout('out', (da ? 'Taxi til bane ' : 'Taxi to runway ') + P.depR.id + (T.ref ? (da ? ` fra stand ${T.ref}` : ` from stand ${T.ref}`) : '')); }
    if (st.ph === 'taxiout' && P.sRoll - flyAlong.s < 0.1) faCallout('lineup', (da ? 'Line up, bane ' : 'Line up, runway ') + P.depR.id);
    if (st.ph === 'roll' && st.gs > V[0] * 0.85) faCallout('v1', 'V1');
    if (st.ph === 'climb' && st.agl < 60 && flyAlong.s < P.sJ1) faCallout('rot', da ? 'Rotate' : 'Rotate');
    if (st.ph === 'climb' && st.agl > 150 && flyAlong.s < P.sJ1) faCallout('pos', da ? 'Positive rate – hjul op' : 'Positive rate – gear up');
    if (st.dT < 8.2 && st.dT > 7 && !st.onGround) faCallout('loc', (da ? 'Etableret på final, bane ' : 'Established on final, runway ') + P.arrR.id);
    if (st.dT < 11 && st.dT > 0.5) faCallout('gear', da ? 'Hjul ned, flaps ud' : 'Gear down, flaps');
    if (st.dT > 0 && st.dT < 6) [1000, 500, 100, 50, 30, 10].forEach(h => { if (st.agl < h && st.agl > h - 60) faCallout('a' + h, String(h)); });
    if (st.ph === 'rollout' && flyAlong.touchAt >= 0) faCallout('td', da ? 'Touchdown' : 'Touchdown');
    if (st.ph === 'taxi' && !flyAlong.landedAt) { const T = P.taxi || {}; faCallout('taxi', T.ref ? (da ? `Taxi til stand ${T.ref}` : `Taxi to stand ${T.ref}`) : (da ? 'Taxi til standplads' : 'Taxi to the stand')); }
}

// One frame (called from the aircraft animation loop)
function flyAlongFrame(now) {
    const p = flyAlong.p, P = flyAlong.path;
    if (!p || !P) return stopFlyAlong(true);
    const dt = flyAlong.last ? Math.min(0.25, (now - flyAlong.last) / 1000) : 0; flyAlong.last = now;
    flyAlong.clock += dt * flyAlong.speed;
    let st = faState(flyAlong.s);
    if (!flyAlong.landedAt) {
        flyAlong.s = Math.min(P.total, flyAlong.s + Math.max(st.gs, st.onGround ? 2 : 8) / 3600 * dt * flyAlong.speed);
        if (flyAlong.s >= P.total - 0.0005) {                       // parked at the stand
            flyAlong.landedAt = now;
            faCallout('welcome', (currentLang === 'da' ? 'Velkommen til ' : 'Welcome to ') + p.destAirport.name);
            faDing('parked');                                          // seat-belt sign off
        }
    } else if (now - flyAlong.landedAt > 12000) return stopFlyAlong();
    st = faState(flyAlong.s);
    if (st.ph === 'rollout' && flyAlong.touchAt < 0) flyAlong.touchAt = now;
    const sp = flyAlong.speed;
    // the camera turns with the aircraft a little later than the aircraft itself (you see it yaw and bank in turns)
    const k = 1 - Math.exp(-dt * sp / (st.onGround ? 0.5 : 1.6)), kb = 1 - Math.exp(-dt * Math.max(1, sp) / 0.9);
    flyAlong.camBrg = (flyAlong.camBrg + faAngle(st.track - flyAlong.camBrg) * k + 360) % 360;
    flyAlong.bank += (st.bank - flyAlong.bank) * kb;
    const attitude = st.onGround ? (st.ph === 'rollout' && (now - flyAlong.touchAt) < 2500 ? 2.5 * (1 - (now - flyAlong.touchAt) / 2500) : 0)
        : Math.atan2(st.vs, st.gs * 101.27) * 180 / Math.PI + (st.dT < 1 ? 4.5 : 2.2);   // flare just before touchdown
    flyAlong.pitch += (attitude - flyAlong.pitch) * kb;
    const cfg = faConfig(st), kg = dt * sp;
    flyAlong.gear += faClamp(cfg.gear - flyAlong.gear, -kg / 8, kg / 8);
    flyAlong.flap += faClamp(cfg.flap - flyAlong.flap, -kg * 0.08, kg * 0.08);
    flyAlong.flapExt += faClamp(cfg.ext - flyAlong.flapExt, -kg * 0.15, kg * 0.15);
    faUpdateGround(st, dt * sp);
    const vis = faPlaneVis(st), sun = faSun(st);
    faApplyDaylight(sun, false, st.agl * 0.3048);
    faSoundFrame(st);
    if (flyAlong.entering) { renderFly3D(st, now, vis, null, sun); return; }   // the swoop down is still running
    const V = faView(st, flyAlong.camBrg);
    map._moving = true;                                             // smooth, not pixel-snapped (see followCamera)
    map.jumpTo(faCamera(st, flyAlong.camBrg, vis, V));
    if (typeof map.redraw === 'function') map.redraw();
    flyAlong.fade = Math.min(1, flyAlong.fade + dt / 0.5);
    renderFly3D(st, now, vis, V, sun);
    faCallouts(st);
    faChimes(st);
    if (!flyAlong.wx || Math.abs(flyAlong.wx.lat - st.lat) > 0.4 || Math.abs(flyAlong.wx.lon - st.lon) > 0.4 / Math.max(0.3, Math.cos(st.lat * Math.PI / 180))) faFetchWx(st.lat, st.lon);
    if (now - flyAlong.hudAt > 80) { flyAlong.hudAt = now; renderFlyHud(p, false, st); }
    if (now - (flyAlong.routeAt || 0) > 1000) { flyAlong.routeAt = now; faRouteLines(); }
}

// ---------- the planned route and the flown track: on the ground below, and on the navigation display ----------
const FA_ND_RANGES = [5, 10, 20, 40, 80, 160, 320];
const faLonD = (lon, lon0) => ((lon - lon0 + 540) % 360) - 180;
// Local flat coordinates in NM (east, north) around a point
const faLocal = (lat0, lon0) => { const c = Math.cos(lat0 * D2R) * 60; return (lat, lon) => [faLonD(lon, lon0) * c, (lat - lat0) * 60]; };
// Cross-track distance from the planned route: NM, positive = right of it, and how far along the plan the nearest point is
function faXtk(lat, lon, planned) { return faXtkCrs(lat, lon, planned).xtk; }
// ... and the planned course (true track of the nearest leg of the plan), for the CRS box and pointer
function faXtkCrs(lat, lon, planned) {
    const L = faLocal(lat, lon); let best = null;
    for (let i = 1; i < planned.length; i++) {
        const A = L(planned[i - 1][1], planned[i - 1][0]), B = L(planned[i][1], planned[i][0]);
        const dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1e-9;
        const t = faClamp(-(A[0] * dx + A[1] * dy) / l2, 0, 1), px = A[0] + dx * t, py = A[1] + dy * t, d = Math.hypot(px, py);
        if (!best || d < best.d) best = { d, side: Math.sign(dx * (0 - A[1]) - dy * (0 - A[0])) || 1, crs: (Math.atan2(dx, dy) / D2R + 360) % 360 };
    }
    return best ? { xtk: best.d * -best.side, crs: best.crs } : { xtk: 0, crs: null };   // the cross product is positive when the point lies to the left
}
// The flown part of the fly-along path (where the aircraft really went), as [lon, lat]
function faFlown(maxPts) {
    const P = flyAlong.path, a = P.pts, out = [];
    let hi = a.findIndex(q => q.s > flyAlong.s); if (hi < 0) hi = a.length;
    const step = Math.max(1, Math.ceil(hi / (maxPts || 1500)));
    for (let i = 0; i < hi; i += step) out.push([a[i].lon, a[i].lat]);
    const c = faPathAt(P, flyAlong.s); out.push([c.lon, c.lat]);
    return out;
}
function faRouteLines() {
    const src = map && map.getSource('flyalong-route'), p = flyAlong.p;
    if (!src || !p || !p.route || !flyAlong.path) return;
    src.setData({ type: 'FeatureCollection', features: [
        { type: 'Feature', properties: { k: 'planned' }, geometry: { type: 'LineString', coordinates: p.route.planned } },
        { type: 'Feature', properties: { k: 'flown' }, geometry: { type: 'LineString', coordinates: faFlown() } }] });
}
// Navigation display as a compass (HSI): track up, the aircraft in the middle, a rotating compass card around a moving map
// with the planned route (magenta, dashed), the flown track (green), the airports and the planned course pointer (CRS).
function faDrawNav(cv, st) {
    const p = flyAlong.p; if (!cv || !p || !p.route) return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return null;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const xc = faXtkCrs(st.lat, st.lon, p.route.planned), xtk = xc.xtk, R = flyAlong.ndShown = faNdAuto(st, xtk);
    flyAlong.crs = xc.crs;
    const cx = W / 2, cy = H / 2, ring = Math.min(W, H) / 2 - 2, inner = ring - 24, k = inner / R, t = st.track * D2R, sn = Math.sin(t), cs = Math.cos(t);
    const L = faLocal(st.lat, st.lon), xy = (lat, lon) => { const [e, n] = L(lat, lon); return [cx + (e * cs - n * sn) * k, cy - (e * sn + n * cs) * k]; };
    const polar = (deg, r) => { const a = (deg - st.track) * D2R; return [cx + Math.sin(a) * r, cy - Math.cos(a) * r]; };
    const line = (pts, col, dash, w) => { g.beginPath(); let on = false;
        pts.forEach(([lon, lat]) => { if (Math.abs(lat - st.lat) > R / 30 + 1) { on = false; return; } const [x, y] = xy(lat, lon); if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; });
        g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.setLineDash([]); };
    // dial face
    g.fillStyle = 'rgba(6, 10, 16, 0.62)'; g.beginPath(); g.arc(cx, cy, ring, 0, Math.PI * 2); g.fill();
    // the map inside the card
    g.save(); g.beginPath(); g.arc(cx, cy, inner, 0, Math.PI * 2); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1; g.setLineDash([2, 4]); g.beginPath(); g.arc(cx, cy, inner / 2, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    line(p.route.planned, '#ff5ad9', [6, 4], 2);
    line(faFlown(600), '#46e08a', [], 2.2);
    g.font = '10px "JetBrains Mono", monospace'; g.textAlign = 'left';
    [p.depAirport, p.destAirport].forEach(a => { const [x, y] = xy(a.lat, a.lon); if (Math.hypot(x - cx, y - cy) > inner + 6) return;
        g.strokeStyle = '#7dd3fc'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#7dd3fc'; g.fillText(a.code, x + 6, y + 3); });
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.textAlign = 'center'; g.fillText(String(R / 2), cx, cy - inner / 2 - 3);   // half range, straight ahead
    // compass card: ticks every 5 degrees, numbers every 30 (N, 3, 6, E ...)
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    for (let d = 0; d < 360; d += 5) {
        const big = d % 10 === 0, [x1, y1] = polar(d, ring - 1), [x2, y2] = polar(d, ring - (big ? 9 : 5));
        g.lineWidth = big ? 1.4 : 1; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    g.font = '600 11px "JetBrains Mono", monospace'; g.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 30) {
        const [x, y] = polar(d, ring - 17), lab = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || String(d / 10);
        g.save(); g.translate(x, y); g.rotate((d - st.track) * D2R); g.fillStyle = lab.length === 1 && isNaN(lab) ? '#fff' : 'rgba(255,255,255,0.85)'; g.fillText(lab, 0, 0); g.restore();
    }
    g.textBaseline = 'alphabetic';
    // planned course pointer (magenta arrow across the card), shifted sideways by how far off the route the aircraft is
    if (xc.crs !== null) {
        const a = (xc.crs - st.track) * D2R, ux = Math.sin(a), uy = -Math.cos(a), dev = faClamp(-xtk / Math.max(1, R / 4), -1, 1) * inner * 0.45;
        const ox = cx - uy * dev, oy = cy + ux * dev, r1 = inner - 6;
        g.strokeStyle = '#ff5ad9'; g.fillStyle = '#ff5ad9'; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(cx + ux * r1, cy + uy * r1); g.lineTo(cx + ux * r1 * 0.45, cy + uy * r1 * 0.45); g.moveTo(cx - ux * r1 * 0.45, cy - uy * r1 * 0.45); g.lineTo(cx - ux * r1, cy - uy * r1); g.stroke();
        g.lineWidth = 2; g.beginPath(); g.moveTo(ox + ux * r1 * 0.4, oy + uy * r1 * 0.4); g.lineTo(ox - ux * r1 * 0.4, oy - uy * r1 * 0.4); g.stroke();   // deviation bar
        const hx = cx + ux * ring, hy = cy + uy * ring; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - ux * 10 - uy * 6, hy - uy * 10 + ux * 6); g.lineTo(hx - ux * 10 + uy * 6, hy - uy * 10 - ux * 6); g.closePath(); g.fill();
    }
    // lubber line (the current track) at the top
    g.fillStyle = '#fbbf24'; g.beginPath(); g.moveTo(cx, cy - ring + 11); g.lineTo(cx - 6, cy - ring - 1); g.lineTo(cx + 6, cy - ring - 1); g.closePath(); g.fill();
    // own aircraft
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 2, cy - 2); g.lineTo(cx + 9, cy + 2); g.lineTo(cx + 2, cy + 2); g.lineTo(cx + 1.5, cy + 7); g.lineTo(cx + 4, cy + 9);
    g.lineTo(cx - 4, cy + 9); g.lineTo(cx - 1.5, cy + 7); g.lineTo(cx - 2, cy + 2); g.lineTo(cx - 9, cy + 2); g.lineTo(cx - 2, cy - 2); g.closePath(); g.fill();
    return xtk;
}
// Range: chosen by tapping the display, otherwise by height, and always wide enough to show the planned route
function faNdAuto(st, xtk) {
    if (flyAlong.ndRange) return flyAlong.ndRange;
    const need = Math.max(st.altFt < 4000 ? 5 : st.altFt < 12000 ? 10 : 40, Math.abs(xtk) * 1.6);
    return FA_ND_RANGES.find(r => r >= need) || FA_ND_RANGES[FA_ND_RANGES.length - 1];
}
function faNdRange() {
    const cur = flyAlong.ndRange || flyAlong.ndShown || 40, i = FA_ND_RANGES.indexOf(cur);   // after the widest range: automatic again
    flyAlong.ndRange = i + 1 < FA_ND_RANGES.length ? FA_ND_RANGES[i + 1] : null;
    const p = flyAlong.p; if (p) renderFlyHud(p, false);
}

// ---------- ACARS in the fly-along: the same messages as in the flight panel ----------
function toggleFlyAcars(on) {
    flyAlong.acarsOpen = on === undefined ? !flyAlong.acarsOpen : !!on;
    const hud = document.getElementById('fly-hud'); if (!hud) return;
    hud.classList.toggle('acars-open', flyAlong.acarsOpen);
    const b = hud.querySelector('.fh-acars-btn'); if (b) { b.setAttribute('aria-expanded', flyAlong.acarsOpen); if (flyAlong.acarsOpen) b.classList.remove('new'); }
    flyAlong.acarsDiv = null; faAcarsRender();
    if (flyAlong.acarsOpen && !isMobileUI()) { const i = hud.querySelector('.fa-send input'); if (i) i.focus({ preventScroll: true }); }
}
function faAcarsUpdate(num, up) {
    if (!isFlyingAlong() || flyAlong.num !== num) return;
    if (!flyAlong.acarsOpen && !up) { const b = document.querySelector('#fly-hud .fh-acars-btn'); if (b) b.classList.add('new'); }
    faAcarsRender();
}
function faAcarsRender() {
    const box = document.querySelector('#fly-hud .fh-acars'); if (!box || !flyAlong.p) return;
    const p = flyAlong.p, da = currentLang === 'da', log = (typeof acarsLog !== 'undefined' && acarsLog[p.num]) || [];
    const el = box.querySelector('.fa-log');
    el.innerHTML = log.length ? log.map(acarsLine).join('') : `<div class="fa-empty">${da ? 'Ingen beskeder endnu. Send en forespørgsel til flyet herunder.' : 'No messages yet. Send a request to the aircraft below.'}</div>`;
    el.scrollTop = el.scrollHeight;
    const pending = typeof acars !== 'undefined' && acars[p.num] && acars[p.num].state === 'sent';
    const alts = typeof nearestAlternates === 'function' && !p.landed ? nearestAlternates(p).filter(c => c !== p.destAirport.code) : [];
    const dv = box.querySelector('.fa-div'), c = flyAlong.acarsDiv;
    dv.innerHTML = pending ? `<span class="fa-wait">${da ? 'Omdirigering sendt – venter på svar…' : 'Diversion sent – waiting for an answer…'}</span>`
        : c ? `<span>${da ? 'Send' : 'Send'} <b>DIVERT ${c}</b>?</span><button type="button" onclick="flyAlong.acarsDiv=null; faAcarsRender()">${da ? 'Annullér' : 'Cancel'}</button><button type="button" class="yes" onclick="faAcarsDivert('${c}')">${da ? 'Send' : 'Send'}</button>`
        : alts.map((a, i) => `<button type="button" onclick="flyAlong.acarsDiv='${a}'; faAcarsRender()"><span class="material-icons-outlined">alt_route</span>${da ? 'Omdirigér' : 'Divert'} ALT${i + 1} ${a}</button>`).join('');
}
function faAcarsDivert(code) {
    const p = flyAlong.p; if (!p) return;
    flyAlong.acarsDiv = null;
    acars[p.num] = { code, state: 'confirm' };
    sendAcarsDivert(p.num);
    faAcarsRender();
}
function faAcarsSubmit(e) {
    e.preventDefault();
    const i = e.target.querySelector('input'), p = flyAlong.p;
    if (!p || !i.value.trim()) return;
    acarsSend(p.num, 'text', i.value); i.value = '';
}
// After a diversion by ACARS the fly-along follows the new route: same position, a new approach at the new destination
function faReroute() {
    const p = flyAlong.p, P = flyAlong.path; if (!p || !P) return;
    const nm = faPathAt(P, flyAlong.s).nm, r = p.route, b = routePosAt(r, Math.max(0, r.total - 10));
    const arrR = faPickRunway(p.destAirport, gBearing(b[1], b[0], p.destAirport.lat, p.destAirport.lon));
    const NP = faBuildPath(p, P.depR, arrR);
    let s = flyAlong.s < P.sJ1 ? flyAlong.s : faSForNm(NP, nm);
    const i = NP.pts.findIndex(q => q.ph === 'enroute' && q.nm >= nm);      // between two path points, not on the next one
    if (flyAlong.s >= P.sJ1 && i > 0 && NP.pts[i - 1].ph === 'enroute') { const A = NP.pts[i - 1], B = NP.pts[i]; s = A.s + (B.s - A.s) * faClamp((nm - A.nm) / Math.max(1e-6, B.nm - A.nm), 0, 1); }
    flyAlong.path = NP;
    const st = faJumpTo(s);
    faLoadTaxi(p, flyAlong.num); faFetchWind(p, flyAlong.num); faFetchQnh(p, flyAlong.num);
    flyAlong.wxTried = 0; faFetchWx(st.lat, st.lon);
    renderFlyHud(p, true); faRouteLines();
}

// A tileable ripple pattern for water: crests of light on a transparent background (sums of whole-number sine waves tile seamlessly)
function faWaveImage() {
    const N = 128, data = new Uint8Array(N * N * 4), T = Math.PI * 2 / N;
    const W = [[3, 1, 0.3], [1, 4, 1.7], [5, -2, 2.9], [2, 7, 0.8], [7, 3, 4.1], [-4, 9, 5.3], [11, 2, 1.1]];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let v = 0; W.forEach(([a, b, ph], i) => { v += Math.sin((a * x + b * y) * T + ph) / (1 + i * 0.35); });
        const c = Math.pow(Math.max(0, v / 3.2), 3), k = (y * N + x) * 4;
        data[k] = 220; data[k + 1] = 236; data[k + 2] = 248; data[k + 3] = Math.round(Math.min(1, c) * 150);
    }
    return { width: N, height: N, data };
}
// Sun glint: is the point where the sun is mirrored (seen from the aircraft) on water? Checked twice a second on the rendered map.
function faGlintCheck(st, sun, now) {
    if (now - (flyAlong.glintAt || 0) < 500) return flyAlong.glint;
    flyAlong.glintAt = now; flyAlong.glint = false;
    if (!map || sun.el < 3 || sun.el > 75 || !map.getLayer('flyalong-water')) return false;
    const h = faVis(st.altFt * 0.3048) - faVis(flyAlong.ground || 0), d = h / Math.tan(sun.el * D2R);
    if (d < 20) return false;
    const g = gDest(st.lat, st.lon, sun.az, d / 1852), pt = map.project([g[1], g[0]]), cv = map.getCanvas();
    if (!pt || pt.x < 0 || pt.y < 0 || pt.x > cv.clientWidth || pt.y > cv.clientHeight) return false;
    try { flyAlong.glint = map.queryRenderedFeatures(pt, { layers: ['flyalong-water'] }).length > 0; } catch (e) { flyAlong.glint = false; }
    return flyAlong.glint;
}
function renderFly3D(st, now, vis, V, sun) {
    if (!FA3D.ok) return;
    V = V || faView(st, flyAlong.camBrg); sun = sun || faSun(st);
    const p = flyAlong.p, cargo = !!(p.ac && p.ac.cargo), traffic = flyAlong.entering ? [] : faTraffic(st, vis);
    const res = FA3D.render({ cat: faModel(), lat: st.lat, lon: st.lon, visAlt: vis, altFt: st.altFt,
        eye: V.eye, look: V.look, near: V.near, noModel: !!V.noModel, sunEl: sun.el, sunDir: faSunDir(sun, flyAlong.camBrg),
        livery: FA3D.livery(p.num, cargo), titles: [cargo ? 'BINGO CARGO' : 'BINGO', p.reg || ''], traffic,
        camBrg: flyAlong.camBrg, relYaw: faAngle(st.track - flyAlong.camBrg) * Math.PI / 180, pitch: flyAlong.pitch * Math.PI / 180,
        bank: flyAlong.bank * Math.PI / 180, t: (now - flyAlong.t0) / 1000,
        fovy: faFov(), opacity: flyAlong.entering ? 0 : flyAlong.fade,
        gear: flyAlong.gear, flap: flyAlong.flap, flapExt: flyAlong.flapExt, lights: st.altFt < 10000 || st.dT < 30,
        touch: flyAlong.touchAt >= 0 ? (now - flyAlong.touchAt) / 1000 * flyAlong.speed : -1, gsMs: st.gs * 0.5144,
        wx: flyAlong.wx ? faCloudCover : null, wxVer: flyAlong.wxVer, groundM: flyAlong.ground || 0, toVis: faVis, glint: faGlintCheck(st, sun, now) });
    const cv = FA3D.canvas; if (cv) cv.style.opacity = flyAlong.entering ? 0 : flyAlong.fade;
    faTrafficLabels(traffic, (res && res.labels) || [], st);
    if (!flyAlong.entering) { faPoiLabels(st, now); faGroundCheck(now); }
    const hud = document.getElementById('fly-hud'); if (hud) hud.style.setProperty('--fh-bank', flyAlong.bank.toFixed(2) + 'deg');
    flyAlong.mist += ((res ? res.mist : 0) - flyAlong.mist) * 0.15;
    faMist(flyAlong.entering ? 0 : flyAlong.mist);
}
// ---------- places on the ground with their distance (towns, islands, peaks, airports), as in a flight simulator ----------
// From the open vector data shown on the ground (OpenFreeMap / OpenStreetMap). Picked once a second, placed on screen every frame.
const FA_POI_RANK = { city: 6, town: 5, island: 5, airport: 4, peak: 4, village: 3, suburb: 1 };
function faPoiName(pr) {
    const da = currentLang === 'da';
    return (da && pr['name:da']) || pr['name:en'] || pr.name_en || pr['name:latin'] || pr.name || '';
}
// features: [{ kind, name, lon, lat, ele }] → the few worth showing: ahead of the camera, near enough for the height, biggest and nearest first
function faPoiPick(features, st, camBrg, max) {
    const reach = Math.min(40, 2.5 + Math.max(0, st.altFt) / 1000 * 1.4), seen = new Set(), out = [];
    features.forEach(f => {
        if (!f.name || seen.has(f.name) || !FA_POI_RANK[f.kind]) return;
        const nm = gHav(st.lat, st.lon, f.lat, f.lon), rel = faAngle(gBearing(st.lat, st.lon, f.lat, f.lon) - camBrg);
        if (nm < 0.25 || nm > reach * (f.kind === 'city' ? 1.6 : 1) || Math.abs(rel) > 55) return;
        seen.add(f.name); out.push(Object.assign({ nm, score: FA_POI_RANK[f.kind] * 3 - nm / reach * 6 }, f));
    });
    return out.sort((a, b) => b.score - a.score).slice(0, max);
}
function faPoiCollect(st) {
    const list = [], q = (layer, kind) => { try { return map.querySourceFeatures('flyalong-omt', { sourceLayer: layer }).map(f => ({ f, kind: kind(f.properties) })); } catch (e) { return []; } };
    const pt = f => f.geometry && f.geometry.type === 'Point' ? f.geometry.coordinates : null;
    [...q('place', pr => pr.class), ...q('mountain_peak', () => 'peak'), ...q('aerodrome_label', () => 'airport')].forEach(({ f, kind }) => {
        const c = pt(f); if (c) list.push({ kind, name: faPoiName(f.properties), lon: c[0], lat: c[1], ele: f.properties.ele });
    });
    return list;
}
function faPoiLabels(st, now) {
    const hud = document.getElementById('fly-hud'); if (!hud || !map) return;
    let box = hud.querySelector('.fh-poi'); if (!box) { box = document.createElement('div'); box.className = 'fh-poi'; box.setAttribute('aria-hidden', 'true'); hud.insertBefore(box, hud.firstChild); }
    if (now - (flyAlong.poiAt || 0) > 1000) { flyAlong.poiAt = now; flyAlong.poi = map.getSource('flyalong-omt') ? faPoiPick(faPoiCollect(st), st, flyAlong.camBrg, isMobileUI() ? 3 : 6) : []; }
    const off = hud.getBoundingClientRect(), cv = map.getCanvas().getBoundingClientRect(), seen = new Set(), placed = [];
    (flyAlong.poi || []).forEach(o => {
        const p = map.project([o.lon, o.lat]), x = p.x + cv.left - off.left, y = p.y + cv.top - off.top;
        if (!isFinite(x) || !isFinite(y) || x < 10 || x > off.width - 10 || y < 60 || y > off.height - 50) return;
        const key = o.kind + ':' + o.name; seen.add(key);
        let el = [...box.children].find(e => e.dataset.k === key);
        if (!el) { el = document.createElement('div'); el.dataset.k = key; el.className = 'k-' + o.kind; el.innerHTML = '<span></span><b></b>'; box.appendChild(el); }
        const nm = gHav(st.lat, st.lon, o.lat, o.lon), d = (nm < 10 ? nm.toFixed(2) : Math.round(nm)) + 'NM';
        if (el.firstChild.textContent !== o.name) el.firstChild.textContent = o.name;
        if (el.lastChild.textContent !== d) el.lastChild.textContent = d;
        // labels that would overlap one already placed are lifted on a longer stem (the most important are placed first)
        const w = el.offsetWidth || 120; let lift = 0;
        while (lift < 66 && placed.some(r => Math.abs(r.x - x) < (r.w + w) / 2 + 6 && Math.abs((r.y - r.lift) - (y - lift)) < 19)) lift += 22;
        placed.push({ x, y, w, lift });
        el.style.paddingBottom = (30 + lift) + 'px'; el.style.setProperty('--stem', (25 + lift) + 'px');
        el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%)`;
    });
    [...box.children].forEach(el => { if (!seen.has(el.dataset.k)) el.remove(); });
}
// Some phones draw no ground at all with the 3D terrain on: only the sky, the clouds and the 3D buildings remain,
// floating over the white page. Every 1.5 s look at a few pixels near the bottom of the map (always ground in the
// views we have) and, when they stay empty, fall back to a flat landscape – remembered on this device for a week.
const FA_FLAT_KEY = 'bingoFlyFlat';
function faFlatOnly() { try { return Date.now() - (+localStorage.getItem(FA_FLAT_KEY) || 0) < 7 * 86400000; } catch (e) { return false; } }
function faGroundCheck(now) {
    if (!map.terrain || now - (flyAlong.gcAt || 0) < 1500) return;
    flyAlong.gcAt = now;
    map.once('render', () => {
        const gl = map.painter && map.painter.context && map.painter.context.gl;
        if (!gl || !isFlyingAlong() || !map.terrain) return;
        const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(4);
        let miss = 0, n = 0;
        [0.1, 0.22].forEach(fy => [0.1, 0.3, 0.5, 0.7, 0.9].forEach(fx => {     // (WebGL counts rows from the bottom)
            gl.readPixels(Math.round(W * fx), Math.round(H * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); n++;
            if (px[3] < 128) miss++;
        }));
        flyAlong.gcBad = miss >= n * 0.8 ? (flyAlong.gcBad || 0) + 1 : 0;
        if (flyAlong.gcBad >= 3) faTerrainOff();
    });
    map.triggerRepaint();
}
function faTerrainOff() {
    flyAlong.flat = true; flyAlong.gcBad = 0;
    try { localStorage.setItem(FA_FLAT_KEY, String(Date.now())); } catch (e) { /* private mode */ }
    setFlyAlongTerrain(false);
    showToast(currentLang === 'da' ? '3D-terræn virker ikke på denne enhed – viser fladt landskab' : '3D terrain does not work on this device – showing a flat landscape');
}
// White-out when flying through a cloud
function faMist(v) {
    let el = document.getElementById('fly-mist');
    if (v === 0 && !el) return;
    if (!el && map) { el = document.createElement('div'); el.id = 'fly-mist'; el.setAttribute('aria-hidden', 'true'); map.getContainer().appendChild(el); }
    if (el) el.style.opacity = Math.max(0, Math.min(0.92, (v || 0) * 1.2)).toFixed(3);
}

// ---------- map: imagery, terrain, sky ----------
// Satellite imagery on the ground while flying along (the monochrome OCC basemap is almost empty that close up),
// relief shading from the elevation data, and everything else on the map hidden.
function setFlyAlongImagery(on) {
    if (!map) return;
    try {
        if (map.getLayer('occ-background')) {      // while imagery loads, show a neutral landscape tone instead of the light map background
            if (on) { flyAlong.bg = map.getPaintProperty('occ-background', 'background-color'); map.setPaintProperty('occ-background', 'background-color', '#4a5a56'); }
            else if (flyAlong.bg) { map.setPaintProperty('occ-background', 'background-color', flyAlong.bg); flyAlong.bg = null; }
        }
        // the grey OCC basemap (mirrored place names where imagery is loading) and routes, airspace, weather and labels look wrong this close to the ground
        if (on) {
            flyAlong.hidden = map.getStyle().layers.filter(l => l.type !== 'background' && !/^flyalong-/.test(l.id) && (l.layout || {}).visibility !== 'none').map(l => l.id);
            flyAlong.hidden.forEach(id => map.setLayoutProperty(id, 'visibility', 'none'));
        } else {
            (flyAlong.hidden || []).forEach(id => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible'); });
            flyAlong.hidden = null;
        }
        const badge = document.getElementById('cartoAttributionBadge');   // the imagery and elevation data must be credited while shown
        if (badge) {
            let im = badge.querySelector('.fa-credit');
            if (on && !im) { im = document.createElement('span'); im.className = 'fa-credit'; im.textContent = ' · Imagery © Esri, Maxar, Earthstar Geographics · Terrain: Mapzen/AWS Terrain Tiles · Night lights: NASA Black Marble · Runways: OurAirports · Roads, buildings, taxiways: OpenFreeMap © OpenMapTiles © OpenStreetMap contributors · Weather: Open-Meteo'; badge.appendChild(im); }
            if (!on && im) im.remove();
        }
        if (!on) {
            ['flyalong-flown', 'flyalong-planned', 'flyalong-buildings', 'flyalong-roads', 'flyalong-waves', 'flyalong-water', 'flyalong-night', 'flyalong-hillshade', 'flyalong-sat'].forEach(id => { if (map.getLayer(id)) map.removeLayer(id); });
            ['flyalong-route', 'flyalong-omt', 'flyalong-night', 'flyalong-sat', 'flyalong-hs'].forEach(id => { if (map.getSource(id)) map.removeSource(id); });
            return;
        }
        if (!map.getSource('flyalong-sat')) map.addSource('flyalong-sat', { type: 'raster', tileSize: 256, maxzoom: 18,
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
        const layers = map.getStyle().layers, i = layers.findIndex(l => l.id === 'occ-osm-layer');
        const before = i >= 0 && layers[i + 1] ? layers[i + 1].id : undefined;
        // brightness and colour follow the sun (faApplyDaylight)
        if (!map.getLayer('flyalong-sat')) {
            map.addLayer({ id: 'flyalong-sat', type: 'raster', source: 'flyalong-sat', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 1200 },
                'raster-saturation': 0.1, 'raster-contrast': 0.1, 'raster-brightness-min': 0.06, 'raster-brightness-max': 1,
                'raster-brightness-max-transition': { duration: 0 }, 'raster-saturation-transition': { duration: 0 }, 'raster-brightness-min-transition': { duration: 0 } } }, before);
            requestAnimationFrame(() => { if (map.getLayer('flyalong-sat')) map.setPaintProperty('flyalong-sat', 'raster-opacity', 1); });
        }
        if (!map.getSource('flyalong-hs')) map.addSource('flyalong-hs', { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 12,
            tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] });
        if (!map.getLayer('flyalong-hillshade')) map.addLayer({ id: 'flyalong-hillshade', type: 'hillshade', source: 'flyalong-hs', paint: {
            'hillshade-exaggeration': 0.3, 'hillshade-shadow-color': 'rgba(25,35,45,0.45)',
            'hillshade-highlight-color': 'rgba(255,255,255,0.12)', 'hillshade-accent-color': 'rgba(0,0,0,0)', 'hillshade-illumination-direction': 315,
            'hillshade-illumination-anchor': 'map' } }, before);
        // city lights at night: NASA Black Marble (public domain), faded in by faApplyDaylight
        if (!map.getSource('flyalong-night')) map.addSource('flyalong-night', { type: 'raster', tileSize: 256, maxzoom: 8,
            tiles: ['https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png'] });
        if (!map.getLayer('flyalong-night')) map.addLayer({ id: 'flyalong-night', type: 'raster', source: 'flyalong-night',
            paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-contrast': 0.2 } }, before);
        // sharper ground like a flight simulator: open vector data (OpenFreeMap) on the imagery – water, roads that light up at night, 3D buildings
        if (!map.getSource('flyalong-omt')) map.addSource('flyalong-omt', { type: 'vector', url: 'https://tiles.openfreemap.org/planet',
            attribution: 'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors' });
        const omt = (def) => { if (!map.getLayer(def.id)) map.addLayer(Object.assign({ source: 'flyalong-omt' }, def), before); };
        // water: a deep blue over the imagery (stronger on the open sea, where imagery is often missing or patchy) with small ripples
        const seaK = (sea, lake) => ['match', ['get', 'class'], 'ocean', sea, lake];
        omt({ id: 'flyalong-water', type: 'fill', 'source-layer': 'water', minzoom: 5, paint: { 'fill-color': '#123f63', 'fill-antialias': false,
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, seaK(0.85, 0.4), 12, seaK(0.86, 0.45), 15, seaK(0.8, 0.4)] } });
        if (!map.hasImage('fa-waves')) map.addImage('fa-waves', faWaveImage());
        omt({ id: 'flyalong-waves', type: 'fill', 'source-layer': 'water', minzoom: 11, paint: { 'fill-pattern': 'fa-waves', 'fill-antialias': false,
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 13, 0.35, 16, 0.55] } });
        // road width by class, growing with zoom (zoom must be the outermost expression, so the class match sits inside each stop)
        const roadK = ['match', ['get', 'class'], ['motorway', 'trunk'], 1.6, ['primary', 'secondary'], 1.1, ['tertiary', 'minor'], 0.7, 0.45];
        const roadW = ['interpolate', ['exponential', 1.6], ['zoom'], 10, ['*', 0.5, roadK], 13, ['*', 1.6, roadK], 16, ['*', 7, roadK], 18, ['*', 22, roadK]];
        omt({ id: 'flyalong-roads', type: 'line', 'source-layer': 'transportation', minzoom: 10,
            filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'], true, false],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#55585c', 'line-blur': 0.4,
                'line-width': roadW,
                'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0, 11.5, 0.45, 15, 0.6] } });
        omt({ id: 'flyalong-buildings', type: 'fill-extrusion', 'source-layer': 'building', minzoom: 13,
            paint: { 'fill-extrusion-color': '#d6cfc2', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
                'fill-extrusion-opacity': 0.92, 'fill-extrusion-vertical-gradient': true } });
        // the planned route (magenta, dashed) and the flown track (green) on the ground, as on the navigation display
        if (!map.getSource('flyalong-route')) map.addSource('flyalong-route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        if (!map.getLayer('flyalong-planned')) map.addLayer({ id: 'flyalong-planned', type: 'line', source: 'flyalong-route', filter: ['==', ['get', 'k'], 'planned'],
            layout: { 'line-join': 'round' }, paint: { 'line-color': '#ff5ad9', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 10, 6, 14, 10], 'line-dasharray': [3, 2], 'line-opacity': 0.9 } });
        if (!map.getLayer('flyalong-flown')) map.addLayer({ id: 'flyalong-flown', type: 'line', source: 'flyalong-route', filter: ['==', ['get', 'k'], 'flown'],
            layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#46e08a', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 10, 6, 14, 10], 'line-opacity': 0.95 } });
        faRouteLines();
    } catch (e) { console.warn('Fly-along imagery failed', e); }
}
// Real 3D terrain (mountains) from open elevation data
function setFlyAlongTerrain(on) {
    if (!map || typeof map.setTerrain !== 'function') return;
    try {
        if (on) {
            if (!map.getSource('flyalong-dem')) map.addSource('flyalong-dem', { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 12,
                tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] });
            if (typeof map.setCenterClampedToGround === 'function') map.setCenterClampedToGround(false);   // our camera target is in the air
            map.setTerrain({ source: 'flyalong-dem', exaggeration: 1 });
        } else {
            if (map.terrain || (map.getTerrain && map.getTerrain())) map.setTerrain(null);
            if (map.getSource('flyalong-dem')) map.removeSource('flyalong-dem');
        }
    } catch (e) { console.warn('Fly-along terrain failed', e); }
}
function setFlyAlongSky(on) {
    if (!map || typeof map.setSky !== 'function') return;
    try {
        // on: Google Earth-like haze, coloured by the time of day (faApplyDaylight)
        if (on) return;
        if (typeof applySunSky === 'function') applySunSky();
        else map.setSky({ 'atmosphere-blend': 0 });
    } catch (e) { /* older style: no sky */ }
}

// ---------- instruments (simulator style) ----------
function faTape(val, step, label, pxPer, half, fmt) {
    let h = '';
    const from = Math.ceil((val - half / pxPer) / step) * step, to = val + half / pxPer;
    for (let v = from; v <= to; v += step) {
        if (v < 0) continue;
        const y = half - (v - val) * pxPer, big = Math.round(v / step) % (label / step) === 0;
        h += `<i class="${big ? 'b' : ''}" style="top:${y.toFixed(1)}px"></i>` + (big ? `<em style="top:${y.toFixed(1)}px">${fmt ? fmt(v) : v}</em>` : '');
    }
    return h;
}
// Speed limits per type class: [Vmo kt, Mmo] (planning values)
const FA_LIM = { prop: [250, 0.55], rj: [320, 0.82], biz: [340, 0.9], narrow: [340, 0.82], wide: [330, 0.89], quad: [365, 0.9] };
// Standard atmosphere: Mach and calibrated airspeed (≈ indicated) from true airspeed at a pressure altitude
function faSpeedOfSound(h) { return 661.47 * Math.sqrt(Math.max(0.75, 1 - 6.8756e-6 * Math.min(h, 36089))); }
function faDelta(h) { return h < 36089 ? Math.pow(1 - 6.8756e-6 * h, 5.2559) : 0.22336 * Math.exp(-4.80634e-5 * (h - 36089)); }
function faCasFromMach(M, h) { return 661.47 * Math.sqrt(5 * (Math.pow(faDelta(Math.max(0, h)) * (Math.pow(1 + 0.2 * M * M, 3.5) - 1) + 1, 2 / 7) - 1)); }
// Air data shown on the instruments. Without winds aloft the true airspeed is taken as the ground speed.
function faAir(st) {
    const tas = st.gs, h = Math.max(0, st.altFt), M = tas / faSpeedOfSound(h), ias = st.onGround ? st.gs : faCasFromMach(M, h);
    const [vmo, mmo] = FA_LIM[faCat()], vmax = Math.min(vmo, faCasFromMach(mmo, h));
    const fl = flyAlong.flap || 0, vapp = FA_V[faCat()][1];
    const vls = st.onGround ? 0 : vapp * (fl > 0.45 ? 0.92 : fl > 0.25 ? 1.02 : fl > 0.08 ? 1.12 : 1.28);
    return { tas, M, ias, vmax, vls };
}
// Coloured band along the speed tape: red above the maximum speed, green in the normal range, amber below the lowest selectable speed
function faSpdBand(ias, vmax, vls, pxPer, half) {
    const y = v => half - (v - ias) * pxPer, seg = (from, to, cls) => { const a = y(to), b = y(from); return b < 0 || a > half * 2 ? '' : `<i class="${cls}" style="top:${Math.max(0, a).toFixed(1)}px;height:${(Math.min(half * 2, b) - Math.max(0, a)).toFixed(1)}px"></i>`; };
    return seg(vmax, vmax + 400, 'r') + seg(Math.max(vls, 0), vmax, 'g') + (vls > 0 ? seg(0, vls, 'a') : '');
}
// Engine power (N1, or torque for turboprops) by phase, in percent
function faN1Target(st) {
    if (flyAlong.landedAt) return 0;
    if (st.ph === 'taxi' || st.ph === 'taxiout') return 24;
    if (st.ph === 'roll') return 93;
    if (st.ph === 'rollout') return (st.gs > 70 ? 72 : 28);
    if (st.vs > 300) return st.altFt < 10000 ? 91 : 88;
    if (st.ph === 'final' || st.dT < 8.2) return 58;
    if (st.vs < -300) return st.dT < 25 ? 48 : 31;
    return 83;
}
// The altitude set on the autopilot: cruise level on the way up and in the cruise, the approach altitude on the way down
function faSelAlt(st) {
    const P = flyAlong.path, p = flyAlong.p;
    if (flyAlong.landedAt || st.ph === 'rollout' || st.ph === 'taxi') return null;
    const peak = Math.round(Math.max(4000, flightProfile(p).peak) / 1000) * 1000;
    if (flyAlong.s > P.total / 2 && (st.vs < -300 || st.dT < 30)) return Math.ceil((P.arrR.elevFt + 2500) / 1000) * 1000;
    return peak;
}
// Real QNH from the airports' METARs (MET Norway); unknown until it arrives, then the altimeter shows it below the transition
async function faFetchQnh(p, num) {
    if (typeof acarsMetar !== 'function') return;
    const parse = m => { if (!m) return null; const q = m.match(/\sQ(\d{4})\b/), a = m.match(/\sA(\d{4})\b/);
        return q ? { txt: `QNH ${q[1]}`, hpa: +q[1] } : a ? { txt: `${(a[1] / 100).toFixed(2)} IN`, hpa: Math.round(a[1] / 100 * 33.8639) } : null; };
    const [d, a] = await Promise.all([acarsMetar(p.depAirport.code), acarsMetar(p.destAirport.code)]);
    if (flyAlong.num === num) flyAlong.qnh = { dep: parse(d), dest: parse(a) };
}
function faBaro(st) {
    const q = flyAlong.qnh && (flyAlong.s < flyAlong.path.total / 2 ? flyAlong.qnh.dep : flyAlong.qnh.dest);
    return st.altFt < 6000 && q ? q.txt : 'STD';
}
function faPhaseText(st) {
    const da = currentLang === 'da', P = flyAlong.path;
    const ref = P.taxi && P.taxi.ref ? ' ' + P.taxi.ref : '';
    if (flyAlong.landedAt) return (da ? 'Parkeret · stand' : 'Parked · stand') + ref;
    if (st.ph === 'taxi') return (da ? 'Taxi til stand' : 'Taxi to stand') + ref;
    if (st.ph === 'taxiout') return (da ? 'Taxi til bane ' : 'Taxi to runway ') + P.depR.id;
    if (st.ph === 'roll') return (da ? 'Start · bane ' : 'Take-off · runway ') + P.depR.id;
    if (st.ph === 'rollout') return (da ? 'Landing · bane ' : 'Landing · runway ') + P.arrR.id;
    if (st.ph === 'final' || st.dT < 8.2) return (da ? 'Final · bane ' : 'Final · runway ') + P.arrR.id;
    if (st.dT < 25) return da ? 'Indflyvning' : 'Approach';
    if (st.vs > 300) return da ? 'Stigning' : 'Climb';
    if (st.vs < -300) return da ? 'Nedstigning' : 'Descent';
    return da ? 'Marchhøjde' : 'Cruise';
}
// Vertical speed scale: fine around level flight, compressed above 1000 ft/min (−1..1)
function faVsPos(v) { const a = Math.abs(v), f = a <= 1000 ? 0.6 * a / 1000 : a <= 2000 ? 0.6 + 0.25 * (a - 1000) / 1000 : 0.85 + 0.15 * Math.min(1, (a - 2000) / 4000); return Math.sign(v) * f; }
function renderFlyHud(p, build, st) {
    let hud = document.getElementById('fly-hud');
    if (!p) { if (hud) hud.remove(); return; }
    const da = currentLang === 'da';
    if (!hud || build) {
        if (hud) hud.remove();
        hud = document.createElement('div'); hud.id = 'fly-hud'; hud.setAttribute('role', 'status');
        hud.innerHTML = `
            <div class="fh-top"><div class="fh-bar">
                <div class="fh-id"><b>${p.flightNo}</b><span>${p.ac ? p.ac.name || p.ac.code : ''} · ${p.depAirport.code} → ${p.destAirport.code}</span></div>
                <div class="fh-kv"><small>ETA</small><b data-h="eta"></b></div><div class="fh-kv"><small>${da ? 'Tilbage' : 'To go'}</small><b data-h="rem"></b></div>
                <div class="fh-x" role="group" aria-label="${da ? 'Tid' : 'Time'}">${[1, 4, 16].map(x => `<button type="button" data-x="${x}" class="${flyAlong.speed === x ? 'on' : ''}" onclick="setFlyAlongSpeed(${x})">${x}×</button>`).join('')}</div>
                <button type="button" class="fh-cam" onclick="cycleFlyAlongView()" title="${da ? 'Skift kamera (tast 1–5, eller træk for frit kamera)' : 'Change camera (keys 1–5, or drag for a free camera)'}"><span class="material-icons-outlined">videocam</span><b>${faViewName(flyAlong.view)}</b></button>
                <button type="button" class="fh-snd" onclick="toggleFlyAlongSound()" title="${da ? 'Slå flyets lyd til/fra' : 'Turn the aircraft sound on/off'}" aria-pressed="${faSoundOn()}"><span class="material-icons-outlined">${faSoundOn() ? 'volume_up' : 'volume_off'}</span><span class="fh-l">${faSoundOn() ? (da ? 'Lyd til' : 'Sound on') : (da ? 'Lyd fra' : 'Sound off')}</span></button>
                <button type="button" class="fh-acars-btn" onclick="toggleFlyAcars()" aria-expanded="${!!flyAlong.acarsOpen}" title="${da ? 'ACARS-beskeder til og fra flyet' : 'ACARS messages to and from the aircraft'}"><span class="material-icons-outlined">forum</span><span class="fh-l">ACARS</span></button>
                <button type="button" class="fh-exit" onclick="stopFlyAlong()"><span class="material-icons-outlined">close_fullscreen</span>${da ? 'Afslut' : 'Exit'}</button>
            </div>
            <div class="fh-phase" data-h="phase"></div></div>
            <div class="fh-nd fh-panel"><div class="fh-nd-head"><span class="fh-sel"><small>HDG</small><b data-h="hdg"></b></span><span class="fh-sel crs"><small>CRS</small><b data-h="crs"></b></span></div>
                <canvas data-h="nd" onclick="faNdRange()" title="${da ? 'Tryk for at skifte rækkevidde' : 'Tap to change the range'}"></canvas>
                <div class="fh-nd-top"><b><span data-h="ndR"></span><small data-h="ndA"></small></b><span class="fh-xtk" data-h="xtkS"></span></div>
                <div class="fh-nd-key"><i class="pl"></i>${da ? 'Planlagt' : 'Planned'}<i class="fl"></i>${da ? 'Fløjet' : 'Flown'}</div></div>
            <div class="fh-cl fh-left">
                <div class="fh-tape fh-spd"><small>${da ? 'Fart' : 'Airspeed'}</small><div class="fh-win"><div class="fh-band" data-h="band"></div><div class="fh-scale" data-h="spdS"></div><b class="fh-box" data-h="spd"></b></div>
                    <div class="fh-sub"><span>TAS <b data-h="tas"></b></span><span>GS <b data-h="gs"></b></span><b class="fh-mach" data-h="mach"></b></div></div>
                <div class="fh-col">
                    <div class="fh-panel fh-eng"><small>${p.ac && p.ac.cat === 'prop' ? (da ? 'Motor TRQ' : 'Engine TRQ') : (da ? 'Motor N1' : 'Engine N1')}</small>
                        <svg viewBox="0 0 100 58" aria-hidden="true"><path class="bg" d="M12 50 A38 38 0 1 1 88 50"/><line class="hi" x1="84" y1="50" x2="92" y2="50"/><path class="v" data-h="n1Arc" d="M12 50 A38 38 0 0 1 12 50"/>
                        <line class="nd" data-h="n1N" x1="50" y1="50" x2="16" y2="50"/></svg><b data-h="n1"></b></div>
                    <div class="fh-panel fh-fuel"><small>${da ? 'Brændstof' : 'Fuel'}</small><div class="fh-gauge"><i data-h="fuelBar"></i></div><div class="fh-row"><b data-h="fuelP"></b><span data-h="fuel"></span></div></div>
                    <div class="fh-panel fh-aoa"><small>AOA</small><div class="fh-aoa-bars" data-h="aoaB">${'<i></i>'.repeat(8)}</div><b data-h="aoa"></b></div>
                </div></div>
            <div class="fh-cl fh-right">
                <div class="fh-col">
                    <div class="fh-panel fh-flaps"><small>Flaps</small><div class="fh-flapscale"><span>UP</span><span>1</span><span>2</span><span>3</span><span>FULL</span><i data-h="flapP"></i></div><b data-h="flap"></b></div>
                    <div class="fh-panel fh-gear"><small>${da ? 'Hjul' : 'Gear'}</small><div class="fh-lights" data-h="gearL"><i></i><i></i><i></i></div><b data-h="gear"></b></div>
                </div>
                <div class="fh-tape fh-alt"><small>${da ? 'Højde' : 'Altitude'}</small><b class="fh-selalt" data-h="sel" title="${da ? 'Valgt højde (autopilot)' : 'Selected altitude (autopilot)'}"></b><div class="fh-win"><div class="fh-scale" data-h="altS"></div><b class="fh-box" data-h="alt"></b></div>
                    <div class="fh-sub"><b data-h="baro"></b></div></div>
                <div class="fh-tape fh-vs"><small>VS</small><div class="fh-win"><div class="fh-scale">${[2, 1, 0.5, 0, -0.5, -1, -2].map(v => `<i class="${v % 1 ? '' : 'b'}" style="top:${50 - faVsPos(v * 1000) * 50}%"></i>${v % 1 ? '' : `<em style="top:${50 - faVsPos(v * 1000) * 50}%">${Math.abs(v)}</em>`}`).join('')}</div><b class="fh-ptr" data-h="vsP"></b></div>
                    <div class="fh-sub"><b data-h="vs"></b></div></div>
            </div>
            <div class="fh-acars" role="dialog" aria-label="ACARS">
                <div class="fa-head"><b>ACARS · ${p.flightNo}</b><small>${da ? 'svar fra besætningen simuleret' : 'crew answers simulated'}</small>
                    <button type="button" class="fa-x" onclick="toggleFlyAcars(false)" aria-label="${da ? 'Luk' : 'Close'}"><span class="material-icons-outlined">close</span></button></div>
                <div class="fa-log" aria-live="polite"></div>
                <div class="fa-quick"><button type="button" onclick="acarsSend(${p.num}, 'pos')"><span class="material-icons-outlined">my_location</span>${da ? 'Positionsrapport' : 'Position report'}</button>
                    <button type="button" onclick="acarsSend(${p.num}, 'wx')"><span class="material-icons-outlined">cloud</span>${da ? 'Vejr' : 'Weather'} ${p.destAirport.code}</button></div>
                <div class="fa-div"></div>
                <form class="fa-send" onsubmit="faAcarsSubmit(event)"><input type="text" maxlength="160" autocomplete="off" placeholder="${da ? 'Besked til flyet' : 'Message to the aircraft'}" aria-label="${da ? 'Besked til flyet' : 'Message to the aircraft'}">
                    <button type="submit" aria-label="${da ? 'Send' : 'Send'}"><span class="material-icons-outlined">send</span></button></form></div>
            <div class="fh-note">${da ? 'Simuleret flyvning' : 'Simulated flight'} · <span data-h="x"></span> · <span data-h="wx"></span> · <span data-h="day"></span><span data-h="tfc"></span><span data-h="taxi"></span><span data-h="flat"></span></div>
            <div class="fh-cockpit" aria-hidden="true"><svg viewBox="0 0 1000 600" preserveAspectRatio="xMidYMax slice">
                <path d="M-200 -60 L1200 -60 L1200 26 Q500 6 -200 26 Z" fill="#14181e"/>
                <path d="M-200 -60 L30 -60 L150 505 L-200 530 Z" fill="#14181e"/><path d="M1200 -60 L970 -60 L850 505 L1200 530 Z" fill="#14181e"/>
                <path class="fh-post" d="M493 -60 L507 -60 L504 462 L496 462 Z" fill="#14181e"/>
                <path d="M-200 660 L-200 512 Q500 448 1200 512 L1200 660 Z" fill="#1b2027"/><path d="M-200 512 Q500 448 1200 512" stroke="#3a424d" stroke-width="4" fill="none"/></svg></div>`;
        document.body.appendChild(hud);
        hud.classList.toggle('acars-open', !!flyAlong.acarsOpen);
        faAcarsRender();
    }
    if (!flyAlong.path) return;
    st = st || faState(flyAlong.s);
    const q = k => hud.querySelector(`[data-h="${k}"]`), set = (k, v) => { const el = q(k); if (el && el.textContent !== String(v)) el.textContent = v; }, html = (k, v) => { const el = q(k); if (el) el.innerHTML = v; };
    const winH = (q('spdS') && q('spdS').parentNode.clientHeight) || 220, half = winH / 2, air = faAir(st), ias = Math.round(air.ias);
    html('spdS', faTape(air.ias, 10, 20, 2.2, half)); set('spd', ias); html('band', faSpdBand(air.ias, air.vmax, air.vls, 2.2, half));
    q('spd').classList.toggle('warn', !st.onGround && (air.ias > air.vmax + 2 || (air.vls && air.ias < air.vls - 2)));
    set('tas', Math.round(air.tas)); set('gs', st.gs); set('mach', air.M >= 0.4 ? 'M ' + air.M.toFixed(2).slice(1) : '');
    html('altS', faTape(st.altFt, 100, 500, 0.16, half, v => v >= 18000 ? 'FL' + String(v / 100).padStart(3, '0') : v)); set('alt', Math.round(st.altFt / 10) * 10);
    const sel = faSelAlt(st); set('sel', sel === null ? '-----' : sel >= 18000 ? 'FL' + sel / 100 : sel); set('baro', faBaro(st));
    set('hdg', String(Math.round(st.track) % 360 || 360).padStart(3, '0'));
    set('crs', flyAlong.crs === null || flyAlong.crs === undefined ? '---' : String(Math.round(flyAlong.crs) % 360 || 360).padStart(3, '0'));
    const vs = Math.round(st.vs / 50) * 50; set('vs', (vs > 0 ? '+' : '') + vs);
    const vp = q('vsP'); if (vp) { vp.style.top = (50 - faVsPos(st.vs) * 50) + '%'; vp.textContent = Math.abs(vs) < 100 ? '0' : (vs > 0 ? '+' : '−') + (Math.abs(vs) / 1000).toFixed(1); }
    // engines: power follows the phase of flight, spooling up and down over a few seconds
    const now = performance.now(), dtE = Math.min(1, (now - (flyAlong.n1At || now)) / 1000) * flyAlong.speed; flyAlong.n1At = now;
    const tgt = faN1Target(st); flyAlong.n1 = flyAlong.n1 === undefined ? tgt : flyAlong.n1 + faClamp(tgt - flyAlong.n1, -dtE * 12, dtE * 9);
    const n1 = Math.max(0, flyAlong.n1), ang = (180 + 1.8 * Math.min(100, n1)) * D2R, ex = 50 + Math.cos(ang) * 38, ey = 50 + Math.sin(ang) * 38;
    set('n1', n1.toFixed(1) + '%');
    const arc = q('n1Arc'); if (arc) arc.setAttribute('d', `M12 50 A38 38 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`);
    const nd = q('n1N'); if (nd) { nd.setAttribute('x2', (50 + Math.cos(ang) * 34).toFixed(1)); nd.setAttribute('y2', (50 + Math.sin(ang) * 34).toFixed(1)); }
    // fuel on board: estimated from the remaining distance and the type's burn (the same model as the flight panel)
    const fob = typeof fuelOnBoard === 'function' ? fuelOnBoard(p, st.remain) : null, cap = typeof fuelSpec === 'function' ? fuelSpec(p)[1] : null;
    if (fob !== null && cap) {
        const pc = Math.round(fob / cap * 100), fb = q('fuelBar'); set('fuelP', pc + '%'); set('fuel', fob >= 10000 ? (fob / 1000).toFixed(1) + ' T' : fob.toLocaleString('en-US').replace(/,/g, ' ') + ' KG');
        if (fb) { fb.style.width = pc + '%'; fb.classList.toggle('low', pc < 12); }
    }
    // angle of attack: attitude minus the flight path
    const aoa = st.onGround ? 0 : faClamp(flyAlong.pitch - Math.atan2(st.vs, st.gs * 101.27) / D2R + (flyAlong.flap || 0) * 4, 0, 16);
    set('aoa', aoa.toFixed(1) + '°');
    const bars = q('aoaB'); if (bars) [...bars.children].forEach((b, i) => b.className = aoa >= (i + 1) * 1.6 ? (i >= 6 ? 'on r' : i >= 4 ? 'on a' : 'on') : '');
    // flaps and gear as they move
    const fl = faClamp((flyAlong.flap || 0) / 0.6, 0, 1), fp = q('flapP'); if (fp) fp.style.top = `calc(6.5px + ${fl.toFixed(3)} * (100% - 13px))`;
    set('flap', fl < 0.03 ? 'UP' : fl > 0.97 ? 'FULL' : String(Math.round(fl * 3 + 0.2)));
    const gr = flyAlong.gear || 0, gl = q('gearL');
    if (gl) [...gl.children].forEach(b => b.className = gr > 0.98 ? 'dn' : gr > 0.02 ? 'tr' : '');
    set('gear', gr > 0.98 ? (da ? 'NEDE' : 'DOWN') : gr > 0.02 ? (da ? 'I BEVÆGELSE' : 'IN TRANSIT') : (da ? 'OPPE' : 'UP'));
    set('eta', hhmm(Date.now() + st.remain / Math.max(60, st.gs) * 3600000 / flyAlong.speed));
    set('rem', `${Math.round(st.remain)} NM`);
    // navigation display: on the planned route, or how far off it (and to which side)
    const xtk = faDrawNav(q('nd'), st);
    set('ndR', `${flyAlong.ndShown} NM`); set('ndA', flyAlong.ndRange ? '' : ' AUTO');
    if (xtk !== null) {
        // near the airports the aircraft flies the departure / approach to the runway, not the plan's line to the airport
        const off = Math.abs(xtk), xs = q('xtkS'), enroute = st.ph === 'enroute';
        const phaseTxt = { roll: da ? 'Start' : 'Take-off', climb: da ? 'Udflyvning' : 'Departure', approach: da ? 'Indflyvning' : 'Approach', final: da ? 'Indflyvning' : 'Approach',
            rollout: da ? 'På jorden' : 'On the ground', taxi: da ? 'På jorden' : 'On the ground' }[st.ph];
        set('xtkS', !enroute && phaseTxt ? phaseTxt : off < 2 ? (da ? 'På ruten' : 'On route') : `${da ? 'Afviger' : 'Off route'} ${off < 10 ? off.toFixed(1) : Math.round(off)} NM ${xtk > 0 ? 'R' : 'L'}`);
        if (xs) { xs.classList.toggle('off', enroute && off >= 2); xs.classList.toggle('ph', !enroute); }
        flyAlong.xtk = xtk;
    }
    set('phase', faPhaseText(st));
    set('x', flyAlong.speed === 1 ? (da ? 'virkelig tid' : 'real time') : (da ? `${flyAlong.speed}× hurtigere` : `${flyAlong.speed}× speed`));
    const w = flyAlong.wind && (flyAlong.s < flyAlong.path.total / 2 ? flyAlong.wind.dep : flyAlong.wind.dest);
    faSoundButton();   // also follows the app's mute button
    if (flyAlong.day) set('day', `${faDayWord(flyAlong.day)} (${da ? 'sol' : 'sun'} ${Math.round(flyAlong.day.el)}°)`);
    const n = flyAlong.labels.length; set('tfc', n ? ` · ${n} ${da ? 'fly i nærheden' : 'aircraft nearby'}` : '');
    const T = st.ph === 'taxiout' ? flyAlong.path.taxiOut : flyAlong.path.taxi, onStand = st.ph === 'taxi' || st.ph === 'taxiout' || flyAlong.landedAt;
    set('flat', flyAlong.flat ? (da ? ' · fladt landskab (3D-terræn virker ikke på denne enhed)' : ' · flat landscape (3D terrain does not work on this device)') : '');
    set('taxi', onStand && T ? ` · ${T.sim ? (da ? 'taxivej og stand simuleret' : 'taxi route and stand simulated') : (da ? 'taxiveje fra OpenStreetMap' : 'taxiways from OpenStreetMap')}` : '');
    set('wx', (flyAlong.wx ? (da ? 'skyer fra vejrdata' : 'clouds from weather data') : (da ? 'skyer simuleret' : 'clouds simulated'))
        + (w ? ` · ${da ? 'vind' : 'wind'} ${String(Math.round(w.dir / 10) * 10 % 360 || 360).padStart(3, '0')}°/${Math.round(w.kt)} kt` : ''));
}

document.addEventListener('keydown', e => {
    if (!isFlyingAlong()) return;
    const tag = e.target && e.target.tagName;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); if (flyAlong.acarsOpen) toggleFlyAcars(false); else stopFlyAlong(); return; }
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = '12345'.indexOf(e.key);
    if (i >= 0) { e.stopImmediatePropagation(); e.preventDefault(); setFlyAlongView(FA_VIEWS[i]); }
    else if (e.key.toLowerCase() === 'c') { e.stopImmediatePropagation(); cycleFlyAlongView(); }
}, true);
