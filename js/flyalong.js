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
// Leave with the Exit button, Esc, or by dragging the map; it also ends a little after landing.
// =====================================================================
const flyAlong = { num: null, p: null, saved: null, path: null, s: 0, speed: 1, camBrg: 0, bank: 0, pitch: 0, last: 0, hudAt: 0,
    entering: false, fade: 0, t0: 0, ground: null, gear: 0, flap: 0, flapExt: 0, touchAt: -1, landedAt: 0, calls: {},
    wx: null, wxVer: 0, wxTried: 0, wxBusy: false, wind: null, hidden: null, bg: null, mist: 0 };
// [rotate speed, approach speed] in knots
const FA_V = { prop: [110, 105], rj: [135, 128], biz: [125, 118], narrow: [145, 138], wide: [155, 145], quad: [160, 150] };
const FA_GLIDE = 318;              // 3° glide path: feet per NM

function isFlyingAlong() { return flyAlong.num !== null; }
function faAngle(a) { return ((a % 360) + 540) % 360 - 180; }
const faClamp = (v, a, b) => Math.max(a, Math.min(b, v));
function faCat() { return flyAlong.p && flyAlong.p.ac && FA_V[flyAlong.p.ac.cat] ? flyAlong.p.ac.cat : 'narrow'; }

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
    // take-off roll and climb-out on the runway heading
    const liftM = Math.min(depR.len * (heavy ? 0.62 : 0.5), heavy ? 2700 : 1800);
    for (let d = 0; d <= liftM; d += 25) push(gDest(depR.thr[0], depR.thr[1], depR.hdg, d / 1852), 'roll', 0);
    const iLift = pts.length - 1;
    for (let d = liftM / 1852 + 0.1; d <= 4; d += 0.1) push(gDest(depR.thr[0], depR.thr[1], depR.hdg, d), 'climb', 0);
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
    const touchM = 330, stopM = Math.min(arrR.len * 0.8, 2300);
    for (let m = 0; m <= stopM; m += 25) push(gDest(arrR.thr[0], arrR.thr[1], arrR.hdg, m / 1852), m < touchM ? 'final' : 'rollout', tot);
    // distances
    pts[0].s = 0;
    for (let i = 1; i < pts.length; i++) pts[i].s = pts[i - 1].s + gHav(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
    const iTouch = pts.findIndex(q => q.ph === 'rollout');
    const P = { pts, depR, arrR, liftM, sLift: pts[iLift].s, sJ1: pts[iJ1].s, sJ2: pts[iJ2].s, sFAF: pts[iFAF].s, sTouch: pts[iTouch].s, total: pts[pts.length - 1].s, J1, J2, tot };
    // altitudes (feet above sea level)
    const eD = depR.elevFt, eA = arrR.elevFt, A = Math.max(eD + 1500, altAtNm(p, J1)), B = Math.max(eA + 3000, altAtNm(p, J2));
    const F = eA + (P.sTouch - P.sFAF) * FA_GLIDE;
    const ease = u => u * u * (3 - 2 * u);
    pts.forEach(q => {
        if (q.ph === 'roll') q.alt = eD;
        else if (q.ph === 'climb') { const u = faClamp((q.s - P.sLift) / Math.max(0.1, P.sJ1 - P.sLift), 0, 1); q.alt = eD + (A - eD) * (1 - Math.pow(1 - u, 1.8)); }
        else if (q.ph === 'enroute') q.alt = Math.max(altAtNm(p, q.nm), Math.min(A, B));
        else if (q.ph === 'approach') { const u = faClamp((q.s - P.sJ2) / Math.max(0.1, P.sFAF - P.sJ2), 0, 1); q.alt = B + (F - B) * ease(u); }
        else if (q.ph === 'final') q.alt = eA + Math.max(0, P.sTouch - q.s) * FA_GLIDE;
        else q.alt = eA;
    });
    return P;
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
    if (nm <= 0.3) return 0;
    if (nm <= P.J1) return P.sLift + (P.sJ1 - P.sLift) * nm / P.J1;
    if (nm >= P.J2) return P.sJ2 + (P.sTouch - P.sJ2) * faClamp((nm - P.J2) / Math.max(0.1, P.tot - P.J2), 0, 1);
    const i = P.pts.findIndex(q => q.ph === 'enroute' && q.nm >= nm);
    return i >= 0 ? P.pts[i].s : P.sJ2;
}

// Flight state at path distance s
function faState(s) {
    const P = flyAlong.path, p = flyAlong.p, q = faPathAt(P, s), onGround = q.ph === 'roll' || q.ph === 'rollout';
    const w = onGround ? 0.03 : 0.2, a = faPathAt(P, s - w), b = faPathAt(P, s + w);
    const track = gBearing(a.lat, a.lon, b.lat, b.lon);
    const V = FA_V[faCat()], peak = Math.max(4000, flightProfile(p).peak);
    const cruiseGs = alt => Math.max(170, p.spd * (0.42 + 0.58 * Math.min(1, alt / (peak * 0.8))));
    const dT = P.sTouch - s;
    let gs;
    if (q.ph === 'roll') gs = Math.max(6, V[0] * Math.sqrt(Math.max(0, s * 1852) / P.liftM));
    else if (q.ph === 'rollout') gs = V[1] * Math.sqrt(Math.max(0, 1 - (s - P.sTouch) / Math.max(0.05, P.total - P.sTouch) * 0.97));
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
    return faVis(st.altFt * 0.3048) + corr + FA3D.gearDrop(faCat());
}

// MapLibre camera for the chase view: same position and direction as the 3D renderer's camera
function faCamera(st, camBrg, visAlt) {
    const cv = map.getCanvas(), fr = FA3D.framing(faCat(), cv.clientWidth / Math.max(1, cv.clientHeight), faFov());
    const camAlt = visAlt + fr.H, c = gDest(st.lat, st.lon, camBrg + 180, fr.D / 1852);
    // aim point: shorter near the ground (less clipping); high up further out, so MapLibre loads tiles matching the real distance to the ground
    const agl = camAlt - (flyAlong.ground || 0), ahead = Math.max(faClamp(agl * 6, 600, 4000), agl * 2), t = gDest(c[0], c[1], camBrg, ahead / 1852);
    return map.calculateCameraOptionsFromTo(new maplibregl.LngLat(c[1], c[0]), camAlt, new maplibregl.LngLat(t[1], t[0]), camAlt - ahead * Math.tan(fr.down * Math.PI / 180));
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
    if (trackedFlightNum !== null) releaseTracking(true);           // the fly-along has its own camera and clock
    const r = p.route, tot = r.total, a = routePosAt(r, Math.min(10, tot * 0.3)), b = routePosAt(r, Math.max(0, tot - 10));
    const depR = faPickRunway(p.depAirport, gBearing(p.depAirport.lat, p.depAirport.lon, a[1], a[0]));
    const arrR = faPickRunway(p.destAirport, gBearing(b[1], b[0], p.destAirport.lat, p.destAirport.lon));
    Object.assign(flyAlong, { num, p, path: faBuildPath(p, depR, arrR), last: 0, fade: 0, t0: performance.now(), ground: null, touchAt: -1, landedAt: 0,
        calls: {}, wx: null, wind: null, wxTried: 0, mist: 0 });
    flyAlong.s = faSForNm(flyAlong.path, p.flownDistNm);
    const st = faState(flyAlong.s);
    faSnap(st);
    if (isGlobeMode) { isGlobeMode = false; applyCurrentProjection(); }   // the chase view is drawn on the flat map
    map.setMaxPitch(89);
    map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    setFlyAlongSky(true);
    setFlyAlongImagery(true);
    document.body.classList.add('fly-along');
    FA3D.init(map.getContainer());
    faMist();
    renderFlyHud(p, true);
    // swoop down into position (aimed at where the aircraft will be when the swoop ends), then fly frame by frame
    flyAlong.entering = true;
    faUpdateGround(st, 0, true);
    const lead = faState(Math.min(flyAlong.path.total, flyAlong.s + st.gs / 3600 * 2.6 * flyAlong.speed));
    map.stop();
    map.flyTo({ ...faCamera(lead, lead.track, faPlaneVis(lead)), duration: 2600, essential: true });
    map.once('moveend', () => { flyAlong.entering = false; if (isFlyingAlong()) setFlyAlongTerrain(true); });
    faFetchWx(st.lat, st.lon);
    faFetchWind(p, num);
    showToast(currentLang === 'da' ? `Flyver med ${p.flightNo} – Esc for at stoppe` : `Flying along with ${p.flightNo} – Esc to stop`);
}

function stopFlyAlong(quiet) {
    if (!isFlyingAlong()) return;
    const s = flyAlong.saved, num = flyAlong.num;
    flyAlong.num = null; flyAlong.p = null; flyAlong.entering = false;
    document.body.classList.remove('fly-along');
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
    const p = activePlaneMarkers[num];
    const center = p && !p.landed ? [p.lon, p.lat] : s.center;
    map.flyTo({ center, zoom: Math.min(s.zoom, 6), pitch: 0, bearing: 0, duration: 1600, essential: true });
    map.once('moveend', () => {
        map.jumpTo({ elevation: 0 });                                // the chase camera aimed at a point in the air; back on the ground
        map.setMaxPitch(s.maxPitch);
        if (s.globe && !isGlobeMode) { isGlobeMode = true; applyCurrentProjection(); }
        if (typeof applyFocusPadding === 'function' && focusedFlightNum !== null) applyFocusPadding(false);
    });
    if (!quiet) showToast(currentLang === 'da' ? 'Tilbage til kortet' : 'Back to the map');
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
// Jump to the take-off roll or to about 20 NM before touchdown
function flyAlongJump(where) {
    if (!isFlyingAlong()) return;
    const P = flyAlong.path;
    flyAlong.s = where === 'takeoff' ? 0 : Math.max(P.sJ1, P.sTouch - 20);
    flyAlong.touchAt = -1; flyAlong.landedAt = 0; flyAlong.calls = {};
    const st = faState(flyAlong.s);
    faSnap(st); faUpdateGround(st, 0, true);
    flyAlong.wxTried = 0; faFetchWx(st.lat, st.lon);
}

// Gear and flaps for the phase of flight: { gear 0/1, flap (radians), ext 0..1 }
function faConfig(st) {
    const P = flyAlong.path, s = flyAlong.s;
    if (st.ph === 'roll' || (s < P.sJ1 && st.agl < 1500)) return { gear: st.ph === 'roll' || st.agl < 300 ? 1 : 0, flap: 0.17, ext: 0.55 };
    if (st.ph === 'rollout') return { gear: 1, flap: 0.6, ext: 1 };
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
}
function faCallouts(st) {
    const da = currentLang === 'da', P = flyAlong.path, V = FA_V[faCat()];
    if (st.ph === 'roll' && st.gs > V[0] * 0.85) faCallout('v1', 'V1');
    if (st.ph === 'climb' && st.agl < 60 && flyAlong.s < P.sJ1) faCallout('rot', da ? 'Rotate' : 'Rotate');
    if (st.ph === 'climb' && st.agl > 150 && flyAlong.s < P.sJ1) faCallout('pos', da ? 'Positive rate – hjul op' : 'Positive rate – gear up');
    if (st.dT < 8.2 && st.dT > 7 && !st.onGround) faCallout('loc', (da ? 'Etableret på final, bane ' : 'Established on final, runway ') + P.arrR.id);
    if (st.dT < 11 && st.dT > 0.5) faCallout('gear', da ? 'Hjul ned, flaps ud' : 'Gear down, flaps');
    if (st.dT > 0 && st.dT < 6) [1000, 500, 100, 50, 30, 10].forEach(h => { if (st.agl < h && st.agl > h - 60) faCallout('a' + h, String(h)); });
    if (st.ph === 'rollout' && flyAlong.touchAt >= 0) faCallout('td', da ? 'Touchdown' : 'Touchdown');
}

// One frame (called from the aircraft animation loop)
function flyAlongFrame(now) {
    const p = flyAlong.p, P = flyAlong.path;
    if (!p || !P) return stopFlyAlong(true);
    const dt = flyAlong.last ? Math.min(0.25, (now - flyAlong.last) / 1000) : 0; flyAlong.last = now;
    let st = faState(flyAlong.s);
    if (!flyAlong.landedAt) {
        flyAlong.s += Math.max(st.gs, st.ph === 'rollout' ? 0 : 8) / 3600 * dt * flyAlong.speed;
        if (flyAlong.s >= P.total - 0.005 || (st.ph === 'rollout' && st.gs < 14)) {
            flyAlong.landedAt = now;
            faCallout('welcome', (currentLang === 'da' ? 'Velkommen til ' : 'Welcome to ') + p.destAirport.name);
        }
    } else if (now - flyAlong.landedAt > 9000) return stopFlyAlong();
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
    const vis = faPlaneVis(st);
    if (flyAlong.entering) { renderFly3D(st, now, vis); return; }   // the swoop down is still running
    if (map.handlers && map.handlers.isMoving()) return stopFlyAlong();   // the user took the map
    map._moving = true;                                             // smooth, not pixel-snapped (see followCamera)
    map.jumpTo(faCamera(st, flyAlong.camBrg, vis));
    if (typeof map.redraw === 'function') map.redraw();
    flyAlong.fade = Math.min(1, flyAlong.fade + dt / 0.5);
    renderFly3D(st, now, vis);
    faCallouts(st);
    if (!flyAlong.wx || Math.abs(flyAlong.wx.lat - st.lat) > 0.4 || Math.abs(flyAlong.wx.lon - st.lon) > 0.4 / Math.max(0.3, Math.cos(st.lat * Math.PI / 180))) faFetchWx(st.lat, st.lon);
    if (now - flyAlong.hudAt > 80) { flyAlong.hudAt = now; renderFlyHud(p, false, st); }
}

function renderFly3D(st, now, vis) {
    if (!FA3D.ok) return;
    const res = FA3D.render({ cat: faCat(), lat: st.lat, lon: st.lon, visAlt: vis, altFt: st.altFt,
        camBrg: flyAlong.camBrg, relYaw: faAngle(st.track - flyAlong.camBrg) * Math.PI / 180, pitch: flyAlong.pitch * Math.PI / 180,
        bank: flyAlong.bank * Math.PI / 180, dark: typeof wxIsDark === 'function' && wxIsDark(), t: (now - flyAlong.t0) / 1000,
        fovy: faFov(), opacity: flyAlong.entering ? 0 : flyAlong.fade,
        gear: flyAlong.gear, flap: flyAlong.flap, flapExt: flyAlong.flapExt, lights: st.altFt < 10000 || st.dT < 30,
        touch: flyAlong.touchAt >= 0 ? (now - flyAlong.touchAt) / 1000 * flyAlong.speed : -1, gsMs: st.gs * 0.5144,
        wx: flyAlong.wx ? faCloudCover : null, wxVer: flyAlong.wxVer, groundM: flyAlong.ground || 0, toVis: faVis });
    const cv = FA3D.canvas; if (cv) cv.style.opacity = flyAlong.entering ? 0 : flyAlong.fade;
    flyAlong.mist += ((res ? res.mist : 0) - flyAlong.mist) * 0.15;
    faMist(flyAlong.entering ? 0 : flyAlong.mist);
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
            if (on && !im) { im = document.createElement('span'); im.className = 'fa-credit'; im.textContent = ' · Imagery © Esri, Maxar, Earthstar Geographics · Terrain: Mapzen/AWS Terrain Tiles · Runways: OurAirports · Weather: Open-Meteo'; badge.appendChild(im); }
            if (!on && im) im.remove();
        }
        if (!on) {
            ['flyalong-hillshade', 'flyalong-sat'].forEach(id => { if (map.getLayer(id)) map.removeLayer(id); });
            ['flyalong-sat', 'flyalong-hs'].forEach(id => { if (map.getSource(id)) map.removeSource(id); });
            return;
        }
        if (!map.getSource('flyalong-sat')) map.addSource('flyalong-sat', { type: 'raster', tileSize: 256, maxzoom: 16,
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
        const layers = map.getStyle().layers, i = layers.findIndex(l => l.id === 'occ-osm-layer');
        const before = i >= 0 && layers[i + 1] ? layers[i + 1].id : undefined;
        const dk = typeof wxIsDark === 'function' && wxIsDark();   // night: darker ground under the night sky
        if (!map.getLayer('flyalong-sat')) {
            map.addLayer({ id: 'flyalong-sat', type: 'raster', source: 'flyalong-sat', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 1200 },
                'raster-saturation': dk ? -0.3 : 0.1, 'raster-contrast': 0.1, 'raster-brightness-min': dk ? 0 : 0.06, 'raster-brightness-max': dk ? 0.42 : 1 } }, before);
            requestAnimationFrame(() => { if (map.getLayer('flyalong-sat')) map.setPaintProperty('flyalong-sat', 'raster-opacity', 1); });
        }
        if (!map.getSource('flyalong-hs')) map.addSource('flyalong-hs', { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 12,
            tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] });
        if (!map.getLayer('flyalong-hillshade')) map.addLayer({ id: 'flyalong-hillshade', type: 'hillshade', source: 'flyalong-hs', paint: {
            'hillshade-exaggeration': 0.3, 'hillshade-shadow-color': dk ? 'rgba(0,0,0,0.5)' : 'rgba(25,35,45,0.45)',
            'hillshade-highlight-color': 'rgba(255,255,255,0.12)', 'hillshade-accent-color': 'rgba(0,0,0,0)', 'hillshade-illumination-direction': 315 } }, before);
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
        const dk = typeof wxIsDark === 'function' && wxIsDark();
        // Google Earth-like: deep blue overhead, pale haze at the horizon, distant ground fading into it
        if (on) map.setSky({ 'sky-color': dk ? '#0b1526' : '#3f7cc8', 'horizon-color': dk ? '#2a3d58' : '#d6e4f1', 'sky-horizon-blend': 0.6,
            'fog-color': dk ? '#1a2536' : '#d9e3ee', 'fog-ground-blend': 0.35, 'horizon-fog-blend': 0.8, 'atmosphere-blend': 0 });
        else if (typeof applySunSky === 'function') applySunSky();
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
function faHdgTape(hdg, pxPer, half) {
    let h = '';
    for (let d = Math.ceil((hdg - half / pxPer) / 5) * 5; d <= hdg + half / pxPer; d += 5) {
        const x = half + (d - hdg) * pxPer, n = ((d % 360) + 360) % 360, big = n % 10 === 0;
        const lab = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] || String(n / 10).padStart(2, '0');
        h += `<i class="${big ? 'b' : ''}" style="left:${x.toFixed(1)}px"></i>` + (big ? `<em style="left:${x.toFixed(1)}px">${lab}</em>` : '');
    }
    return h;
}
function faPhaseText(st) {
    const da = currentLang === 'da', P = flyAlong.path;
    if (flyAlong.landedAt) return da ? 'Landet' : 'Landed';
    if (st.ph === 'roll') return (da ? 'Start · bane ' : 'Take-off · runway ') + P.depR.id;
    if (st.ph === 'rollout') return (da ? 'Landing · bane ' : 'Landing · runway ') + P.arrR.id;
    if (st.ph === 'final' || st.dT < 8.2) return (da ? 'Final · bane ' : 'Final · runway ') + P.arrR.id;
    if (st.dT < 25) return da ? 'Indflyvning' : 'Approach';
    if (st.vs > 300) return da ? 'Stigning' : 'Climb';
    if (st.vs < -300) return da ? 'Nedstigning' : 'Descent';
    return da ? 'Marchhøjde' : 'Cruise';
}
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
                <div class="fh-jump"><button type="button" onclick="flyAlongJump('takeoff')" title="${da ? 'Fra start' : 'From take-off'}"><span class="material-icons-outlined">flight_takeoff</span><span class="fh-l">${da ? 'Start' : 'Take-off'}</span></button>
                    <button type="button" onclick="flyAlongJump('landing')" title="${da ? 'Til landing' : 'To landing'}"><span class="material-icons-outlined">flight_land</span><span class="fh-l">${da ? 'Landing' : 'Landing'}</span></button></div>
                <div class="fh-x" role="group" aria-label="${da ? 'Tid' : 'Time'}">${[1, 4, 16].map(x => `<button type="button" data-x="${x}" class="${flyAlong.speed === x ? 'on' : ''}" onclick="setFlyAlongSpeed(${x})">${x}×</button>`).join('')}</div>
                <button type="button" class="fh-exit" onclick="stopFlyAlong()"><span class="material-icons-outlined">close_fullscreen</span>${da ? 'Afslut' : 'Exit'}</button>
            </div>
            <div class="fh-hdg"><div class="fh-scale" data-h="hdgS"></div><b class="fh-box" data-h="hdg"></b></div>
            <div class="fh-phase" data-h="phase"></div></div>
            <div class="fh-tape fh-spd"><small>GS KT</small><div class="fh-win"><div class="fh-scale" data-h="spdS"></div><b class="fh-box" data-h="spd"></b></div></div>
            <div class="fh-tape fh-alt"><small>ALT FT</small><div class="fh-win"><div class="fh-scale" data-h="altS"></div><b class="fh-box" data-h="alt"></b></div></div>
            <div class="fh-vs"><small>VS</small><div class="fh-vsbar"><i data-h="vsBar"></i></div><b data-h="vs"></b></div>
            <div class="fh-note">${da ? 'Simuleret flyvning' : 'Simulated flight'} · <span data-h="x"></span> · <span data-h="wx"></span></div>`;
        document.body.appendChild(hud);
    }
    if (!flyAlong.path) return;
    st = st || faState(flyAlong.s);
    const q = k => hud.querySelector(`[data-h="${k}"]`), set = (k, v) => { const el = q(k); if (el && el.textContent !== String(v)) el.textContent = v; }, html = (k, v) => { const el = q(k); if (el) el.innerHTML = v; };
    const winH = (q('spdS') && q('spdS').parentNode.clientHeight) || 220, half = winH / 2;
    html('spdS', faTape(st.gs, 10, 20, 2.2, half)); set('spd', st.gs);
    html('altS', faTape(st.altFt, 100, 500, 0.16, half, v => v >= 18000 ? 'FL' + String(v / 100).padStart(3, '0') : v)); set('alt', Math.round(st.altFt / 10) * 10);
    const hw = (q('hdgS') && q('hdgS').clientWidth) || 320;
    html('hdgS', faHdgTape(flyAlong.camBrg, 5, hw / 2)); set('hdg', String(Math.round(st.track) % 360 || 360).padStart(3, '0') + '°');
    const vs = Math.round(st.vs / 50) * 50; set('vs', (vs > 0 ? '+' : '') + vs);
    const bar = q('vsBar'); if (bar) { const f = Math.max(-1, Math.min(1, st.vs / 3000)); bar.style.height = Math.abs(f) * 50 + '%'; bar.style.top = f > 0 ? (50 - f * 50) + '%' : '50%'; }
    set('eta', hhmm(Date.now() + st.remain / Math.max(60, st.gs) * 3600000 / flyAlong.speed));
    set('rem', `${Math.round(st.remain)} NM`);
    set('phase', faPhaseText(st));
    set('x', flyAlong.speed === 1 ? (da ? 'virkelig tid' : 'real time') : (da ? `${flyAlong.speed}× hurtigere` : `${flyAlong.speed}× speed`));
    const w = flyAlong.wind && (flyAlong.s < flyAlong.path.total / 2 ? flyAlong.wind.dep : flyAlong.wind.dest);
    set('wx', (flyAlong.wx ? (da ? 'skyer fra vejrdata' : 'clouds from weather data') : (da ? 'skyer simuleret' : 'clouds simulated'))
        + (w ? ` · ${da ? 'vind' : 'wind'} ${String(Math.round(w.dir / 10) * 10 % 360 || 360).padStart(3, '0')}°/${Math.round(w.kt)} kt` : ''));
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isFlyingAlong()) { e.stopImmediatePropagation(); stopFlyAlong(); }
}, true);
