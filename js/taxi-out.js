// Bingo Watch – taxi-out.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// TAXI OUT: a newly drawn flight starts at a stand at its departure airport and taxis to the take-off runway
// before it takes off – on the map and in Fly along (which uses the same route, so both show the same thing).
//
// Taxiways and stands come from OpenStreetMap (Overpass API; the network is shared with the taxi-in of Fly along
// in js/flyalong.js and kept per airport). A new flight waits at the gate for them (up to 12 s); if they do not
// arrive in time (or the airport has none) the taxi route is simulated – and labelled "simuleret".
//
// After the taxi the take-off roll starts on the runway, and for the first few NM the map's aircraft follows the
// runway heading before it blends onto the route line (the route itself starts at the airport's reference point).
//
// Flights restored from a saved game start in the air as before (no taxi).
// =====================================================================
const TAXI_KT = 16;                 // taxi speed (real knots; the game runs it at its own pace)
const TAXI_WAIT_MS = 12000;         // how long a new flight waits at the gate for the real taxiways (Overpass can be slow)
const TAXI_LINEUP_M = 60;           // the take-off roll starts this far down the runway, after lining up
const TAXI_BLEND_NM = 5;            // after lift-off: runway heading first, onto the route line by this distance
const taxiQ = { busy: false, list: [], failed: {} };

function isTaxiingOut(p) { return !!(p && p.taxiOut && p.taxiOut.state !== 'done'); }

// One Overpass request at a time (the free servers allow two per user); an airport that failed is left alone for 10 minutes
function taxiQueueFetch(ap) {
    if (typeof faTaxiNets === 'undefined' || faTaxiNets[ap.code] !== undefined) return;     // known, or on its way
    if (taxiQ.failed[ap.code] && Date.now() - taxiQ.failed[ap.code] < 600000) return;
    if (!taxiQ.list.some(a => a.code === ap.code)) taxiQ.list.push(ap);
    taxiQueuePump();
}
function taxiQueuePump() {
    if (taxiQ.busy || !taxiQ.list.length) return;
    const ap = taxiQ.list.shift();
    if (faTaxiNets[ap.code] !== undefined) return taxiQueuePump();
    taxiQ.busy = true;
    faFetchTaxi(ap).then(net => { if (!net && faTaxiNets[ap.code] === undefined) taxiQ.failed[ap.code] = Date.now(); },
        () => { taxiQ.failed[ap.code] = Date.now(); })
        .finally(() => { taxiQ.busy = false; taxiQueuePump(); });
}
// The taxiways of an airport have arrived (or there are none / they could not be fetched)
function taxiNetSettled(code) {
    const n = faTaxiNets[code];
    return n === false || (!!n && typeof n.then !== 'function') || (n === undefined && !!taxiQ.failed[code]);
}

// Take-off runway: towards the route, the same choice Fly along makes
function taxiDepRunway(p) {
    const r = p.route, a = routePosAt(r, Math.min(10, r.total * 0.3));
    return faPickRunway(p.depAirport, gBearing(p.depAirport.lat, p.depAirport.lon, a[1], a[0]));
}

// A new flight: at the gate (shown at the airport, faded) while it waits for the taxiways
function taxiOutStart(p) {
    if (!p || !p.route || typeof faPickRunway !== 'function') return;
    p.taxiOut = { state: 'wait', t0: performance.now(), rw: taxiDepRunway(p), done: 0 };
    taxiQueueFetch(p.depAirport);
    if (p.el) p.el.classList.add('taxi-wait');
}

// Simulated: a stand on the apron beside the runway, along a parallel taxiway to the holding point, onto the runway
function taxiOutSim(rw, ap) {
    const thr = rw.thr, toAp = faAngle(gBearing(thr[0], thr[1], ap.lat, ap.lon) - rw.hdg), side = toAp >= 0 ? 1 : -1;
    const H = gDest(thr[0], thr[1], rw.hdg + side * 90, 180 / 1852);                 // holding point beside the threshold
    const B = gDest(H[0], H[1], rw.hdg, Math.min(900, rw.len * 0.35) / 1852);        // along the parallel taxiway
    const S = gDest(B[0], B[1], rw.hdg + side * 90, 220 / 1852);                      // the stand on the apron
    return { pts: [S, B, H, thr], ref: '', sim: true };
}
// The route from a stand to the runway: [[lat, lon] ...] every ~10 m, ending lined up on the centre line
function taxiOutRoute(p, rw) {
    const net = faTaxiNets[p.depAirport.code];
    let T = net && typeof net.then !== 'function' ? faTaxiRoute(net, rw.thr, rw.hdg, (p.num || 1) * 0.618 + 0.29) : null;
    if (T) T = { ...T, pts: T.pts.slice().reverse() };                 // the stand first, the runway last
    else T = taxiOutSim(rw, p.depAirport);
    const lineUp = gDest(rw.thr[0], rw.thr[1], rw.hdg, TAXI_LINEUP_M / 1852);
    const pts = faResample(faSmooth([...T.pts, lineUp], 3), 10);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + gHav(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
    return { pts, cum, len: cum[cum.length - 1], ref: T.ref || '', sim: T.sim };
}
// Leave the gate: the stand and route are fixed from here on
function taxiOutBegin(p) {
    const T = p.taxiOut;
    Object.assign(T, taxiOutRoute(p, T.rw), { state: 'taxi', done: 0 });
    if (p.el) p.el.classList.remove('taxi-wait');
    const q = taxiOutPos(p); p.lat = q.lat; p.lon = q.lon;
}
// Position and heading on the taxi route
function taxiOutPos(p, done) {
    const T = p.taxiOut, d = faClamp(done === undefined ? T.done : done, 0, T.len);
    let lo = 0, hi = T.cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T.cum[m] <= d) lo = m; else hi = m; }
    const A = T.pts[lo], B = T.pts[hi], t = T.cum[hi] > T.cum[lo] ? (d - T.cum[lo]) / (T.cum[hi] - T.cum[lo]) : 0;
    return { lat: A[0] + (B[0] - A[0]) * t, lon: A[1] + (B[1] - A[1]) * t };
}
function taxiOutHeading(p) {
    const T = p.taxiOut, d0 = Math.max(0, Math.min(T.done, T.len - 0.015)), a = taxiOutPos(p, d0), b = taxiOutPos(p, d0 + 0.015);
    return gHav(a.lat, a.lon, b.lat, b.lon) > 1e-5 ? gBearing(a.lat, a.lon, b.lat, b.lon) : T.rw.hdg;
}

// Where the map's aircraft is at route distance nm: on the runway heading just after the take-off of a flight that
// taxied out, blending onto the route line by TAXI_BLEND_NM; otherwise simply on the route
function planeRoutePos(p, nm) {
    const q = routePosAt(p.route, nm), T = p.taxiOut;
    if (!T || T.state !== 'done' || !T.rw || nm >= TAXI_BLEND_NM || p.route.total < TAXI_BLEND_NM * 3) return q;
    const r = gDest(T.rw.thr[0], T.rw.thr[1], T.rw.hdg, TAXI_LINEUP_M / 1852 + nm);
    const u = faClamp((nm - 1.2) / (TAXI_BLEND_NM - 1.2), 0, 1), w = u * u * (3 - 2 * u);
    return [r[1] + (q[0] - r[1]) * w, r[0] + (q[1] - r[0]) * w];
}

// One frame of the game loop for a flight that has not taken off yet. Returns true while it is still on the ground
// (the route takes over the frame it reaches the runway).
function taxiOutFrame(p, dtSec, timeScale) {
    const T = p.taxiOut, fa = typeof isFlyingAlong === 'function' && isFlyingAlong() && flyAlong.num === p.num;
    if (T.state === 'wait') {
        if (!fa && !taxiNetSettled(p.depAirport.code) && performance.now() - T.t0 < TAXI_WAIT_MS) return true;
        taxiOutBegin(p);
    }
    if (fa) {                                         // the aircraft flown along is where the fly-along is
        const P = flyAlong.path;
        T.done = P && P.sRoll > 0 && flyAlong.s < P.sRoll ? flyAlong.s : T.len;
    } else T.done += TAXI_KT / CONSTANT_GROUND_SPEED_KT * CONSTANT_NM_PER_SECOND * dtSec * timeScale;
    if (T.done >= T.len) {                            // lined up: take-off
        T.state = 'done'; T.done = T.len; p.flownDistNm = 0;
        return false;
    }
    const q = taxiOutPos(p); p.lat = q.lat; p.lon = q.lon;
    p.marker.setLngLat([q.lon, q.lat]);
    p.headingDeg = taxiOutScreenHeading(p);
    setPlaneRotation(p, p.headingDeg);
    return true;
}
// Heading on screen (the map may be rotated)
function taxiOutScreenHeading(p) {
    const h = taxiOutHeading(p);
    if (map && typeof map.project === 'function') {
        const a = map.project([p.lon, p.lat]), b2 = gDest(p.lat, p.lon, h, 0.05), b = map.project([b2[1], b2[0]]);
        if (Math.hypot(b.x - a.x, b.y - a.y) > 0.001) return ((Math.atan2(b.x - a.x, -(b.y - a.y)) * 180 / Math.PI) + 360) % 360;
    }
    return h;
}

// Text on the map label and in the flight panel
function taxiOutLabel(p) {
    const T = p.taxiOut, da = currentLang === 'da';
    if (T.state === 'wait') return da ? 'Ved gaten' : 'At the gate';
    return (da ? 'Taxi til bane ' : 'Taxi to runway ') + T.rw.id + (T.ref ? (da ? ` fra stand ${T.ref}` : ` from stand ${T.ref}`) : '') + (T.sim ? (da ? ' (simuleret)' : ' (simulated)') : '');
}
// The rest of the taxi route as a line on the map
function taxiOutFeature(p) {
    const T = p.taxiOut; if (!T || T.state !== 'taxi') return null;
    const i = T.cum.findIndex(c => c > T.done);
    if (i < 0) return null;
    const coords = [[p.lon, p.lat], ...T.pts.slice(i).map(q => [q[1], q[0]])];
    return coords.length >= 2 ? { type: 'Feature', properties: { kind: 'taxi', num: p.num, sim: T.sim ? 1 : 0 }, geometry: { type: 'LineString', coordinates: coords } } : null;
}
