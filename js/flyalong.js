// Bingo Watch – flyalong.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// FLY ALONG: a flight-simulator style chase view. The camera sits just behind and above the selected
// aircraft, which is drawn as a 3D model (js/flyalong-3d.js) over satellite imagery, with clouds,
// contrails, navigation lights and simulator-style instruments (speed and altitude tapes, vertical speed,
// heading). The aircraft banks in turns and pitches up in the climb.
//
// Time: the map's aircraft move about 40 times faster than real aircraft. Flying along at that speed would be
// a blur, so the fly-along runs on its own clock from the aircraft's position: real time by default (1×),
// or 4× / 16×. Leaving returns to the map, where the aircraft is wherever the game has moved it to.
// Leave with the Exit button, Esc, or by dragging the map; it also ends when the aircraft reaches its destination.
// =====================================================================
const flyAlong = { num: null, p: null, saved: null, nm: 0, speed: 1, camBrg: 0, bank: 0, pitch: 0, last: 0, hudAt: 0, entering: false, fade: 0, t0: 0 };
const FA_MIN_ALT_M = 120;          // the map has no 3D airports, so keep a little height on the runway

function isFlyingAlong() { return flyAlong.num !== null; }

// Height drawn on screen: real up to 1,500 m, compressed above (cruise ≈ 3 km, like a sim at 10,000 ft), so the ground still shows detail
function faVisAlt(ft) { const m = ft * 0.3048; return Math.max(FA_MIN_ALT_M, m <= 1500 ? m : 1500 + (m - 1500) * 0.16); }
function faAngle(a) { return ((a % 360) + 540) % 360 - 180; }

// Flight state at a distance along the route: position, track, turn rate, altitude, vertical speed, ground speed
function faState(p, nm) {
    const r = p.route, tot = r.total, at = d => routePosAt(r, Math.max(0, Math.min(tot, d)));
    const pos = at(nm), a = at(nm - 0.25), b = at(nm + 0.25);
    const track = gBearing(a[1], a[0], b[1], b[0]);
    const before = at(nm - 1.5), after = at(nm + 1.5);
    const turn = faAngle(gBearing(pos[1], pos[0], after[1], after[0]) - gBearing(before[1], before[0], pos[1], pos[0]));   // degrees over 3 NM
    const altFt = altAtNm(p, nm), peak = Math.max(4000, flightProfile(p).peak);
    const gs = Math.round(Math.max(140, p.spd * (0.42 + 0.58 * Math.min(1, altFt / (peak * 0.8)))));
    const vs = (altAtNm(p, nm + 0.2) - altAtNm(p, Math.max(0, nm - 0.2))) / 0.4 * gs / 60;          // ft per minute
    const turnRate = turn / (3 / (gs / 3600));                                                          // degrees per second
    const bank = Math.max(-28, Math.min(28, Math.atan(gs * 0.5144 * turnRate * Math.PI / 180 / 9.81) * 180 / Math.PI));
    return { lon: pos[0], lat: pos[1], track, altFt, vs, gs, bank, remain: Math.max(0, tot - nm) };
}

function faFov() { return (map && map.transform && map.transform.fov ? map.transform.fov : 36.87) * Math.PI / 180; }

// MapLibre camera for the chase view: same position and direction as the 3D renderer's camera
function faCamera(st, camBrg) {
    const cv = map.getCanvas(), fr = FA3D.framing(flyAlong.p.ac ? flyAlong.p.ac.cat : 'narrow', cv.clientWidth / Math.max(1, cv.clientHeight), faFov());
    const camAlt = faVisAlt(st.altFt) + fr.H, c = gDest(st.lat, st.lon, camBrg + 180, fr.D / 1852);
    const ahead = 4000, t = gDest(c[0], c[1], camBrg, ahead / 1852);
    return map.calculateCameraOptionsFromTo(new maplibregl.LngLat(c[1], c[0]), camAlt, new maplibregl.LngLat(t[1], t[0]), camAlt - ahead * Math.tan(fr.down * Math.PI / 180));
}

function startFlyAlong(num) {
    const p = activePlaneMarkers[num];
    if (!map || !p || p.landed || !p.route || isFlyingAlong()) return;
    const c = map.getCenter();
    flyAlong.saved = { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(),
        maxPitch: map.getMaxPitch(), globe: isGlobeMode, padding: map.getPadding() };
    if (trackedFlightNum !== null) releaseTracking(true);           // the fly-along has its own camera and clock
    Object.assign(flyAlong, { num, p, nm: p.flownDistNm, last: 0, fade: 0, t0: performance.now() });
    const st = faState(p, flyAlong.nm);
    flyAlong.camBrg = st.track; flyAlong.bank = st.bank; flyAlong.pitch = 0;
    if (isGlobeMode) { isGlobeMode = false; applyCurrentProjection(); }   // the chase view is drawn on the flat map
    map.setMaxPitch(89);
    map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    setFlyAlongSky(true);
    setFlyAlongImagery(true);
    document.body.classList.add('fly-along');
    FA3D.init(map.getContainer());
    renderFlyHud(p, true);
    // swoop down into position (aimed at where the aircraft will be when the swoop ends), then fly frame by frame
    flyAlong.entering = true;
    const leadNm = Math.min(p.route.total, flyAlong.nm + st.gs / 3600 * 2.6 * flyAlong.speed);
    const lead = faState(p, leadNm);
    map.stop();
    map.flyTo({ ...faCamera(lead, lead.track), duration: 2600, essential: true });
    map.once('moveend', () => { flyAlong.entering = false; });
    showToast(currentLang === 'da' ? `Flyver med ${p.flightNo} – Esc for at stoppe` : `Flying along with ${p.flightNo} – Esc to stop`);
}

function stopFlyAlong(quiet) {
    if (!isFlyingAlong()) return;
    const s = flyAlong.saved, num = flyAlong.num;
    flyAlong.num = null; flyAlong.p = null; flyAlong.entering = false;
    document.body.classList.remove('fly-along');
    renderFlyHud(null);
    FA3D.clear();
    setFlyAlongSky(false);
    setFlyAlongImagery(false);
    if (!map || !s) return;
    map.stop();
    if (typeof endFollowCamera === 'function') endFollowCamera();
    const p = activePlaneMarkers[num];
    const center = p && !p.landed ? [p.lon, p.lat] : s.center;
    map.flyTo({ center, zoom: Math.min(s.zoom, 6), pitch: 0, bearing: 0, duration: 1600, essential: true });
    map.once('moveend', () => {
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

// One frame (called from the aircraft animation loop)
function flyAlongFrame(now) {
    const p = flyAlong.p;
    if (!p || !p.route) return stopFlyAlong(true);
    const dt = flyAlong.last ? Math.min(0.1, (now - flyAlong.last) / 1000) : 0; flyAlong.last = now;
    let st = faState(p, flyAlong.nm);
    flyAlong.nm += st.gs / 3600 * dt * flyAlong.speed;
    if (flyAlong.nm >= p.route.total - 0.3) return stopFlyAlong();
    st = faState(p, flyAlong.nm);
    // the camera turns with the aircraft a little later than the aircraft itself (you see it yaw and bank in turns)
    const k = 1 - Math.exp(-dt * flyAlong.speed / 1.6), kb = 1 - Math.exp(-dt * Math.max(1, flyAlong.speed) / 0.9);
    flyAlong.camBrg = (flyAlong.camBrg + faAngle(st.track - flyAlong.camBrg) * k + 360) % 360;
    flyAlong.bank += (st.bank - flyAlong.bank) * kb;
    const attitude = Math.atan2(st.vs, st.gs * 101.27) * 180 / Math.PI + 2.2;
    flyAlong.pitch += (attitude - flyAlong.pitch) * kb;
    if (flyAlong.entering) { renderFly3D(st, now); return; }        // the swoop down is still running
    if (map.handlers && map.handlers.isMoving()) return stopFlyAlong();   // the user took the map
    map._moving = true;                                             // smooth, not pixel-snapped (see followCamera)
    map.jumpTo(faCamera(st, flyAlong.camBrg));
    if (typeof map.redraw === 'function') map.redraw();
    flyAlong.fade = Math.min(1, flyAlong.fade + dt / 0.5);
    renderFly3D(st, now);
    if (now - flyAlong.hudAt > 80) { flyAlong.hudAt = now; renderFlyHud(p, false, st); }
}

function renderFly3D(st, now) {
    if (!FA3D.ok) return;
    FA3D.render({ cat: flyAlong.p.ac ? flyAlong.p.ac.cat : 'narrow', lat: st.lat, lon: st.lon, visAlt: faVisAlt(st.altFt), altFt: st.altFt,
        camBrg: flyAlong.camBrg, relYaw: faAngle(st.track - flyAlong.camBrg) * Math.PI / 180, pitch: flyAlong.pitch * Math.PI / 180,
        bank: flyAlong.bank * Math.PI / 180, dark: typeof wxIsDark === 'function' && wxIsDark(), t: (now - flyAlong.t0) / 1000,
        fovy: faFov(), opacity: flyAlong.entering ? 0 : flyAlong.fade });
    const cv = FA3D.canvas; if (cv) cv.style.opacity = flyAlong.entering ? 0 : flyAlong.fade;
}

// Satellite imagery on the ground while flying along (the monochrome OCC basemap is almost empty that close up).
// Esri World Imagery – same provider as the basemap; drawn just above it, below routes and weather.
function setFlyAlongImagery(on) {
    if (!map) return;
    try {
        // the grey OCC basemap would show through (with mirrored place names) where imagery is still loading: hide it meanwhile
        // and everything drawn on top of the map (routes, airspace, weather, labels) – it looks wrong this close to the ground
        if (map.getLayer('occ-background')) {      // while imagery loads, show a neutral landscape tone instead of the light map background
            if (on) { flyAlong.bg = map.getPaintProperty('occ-background', 'background-color'); map.setPaintProperty('occ-background', 'background-color', '#4a5a56'); }
            else if (flyAlong.bg) { map.setPaintProperty('occ-background', 'background-color', flyAlong.bg); flyAlong.bg = null; }
        }
        if (on) {
            flyAlong.hidden = map.getStyle().layers.filter(l => l.type !== 'background' && l.id !== 'flyalong-sat' && (l.layout || {}).visibility !== 'none').map(l => l.id);
            flyAlong.hidden.forEach(id => map.setLayoutProperty(id, 'visibility', 'none'));
        } else {
            (flyAlong.hidden || []).forEach(id => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible'); });
            flyAlong.hidden = null;
        }
        const badge = document.getElementById('cartoAttributionBadge');   // the imagery must be credited while it is shown
        if (badge) {
            let im = badge.querySelector('.fa-credit');
            if (on && !im) { im = document.createElement('span'); im.className = 'fa-credit'; im.textContent = ' · Imagery © Esri, Maxar, Earthstar Geographics'; badge.appendChild(im); }
            if (!on && im) im.remove();
        }
        if (!on) { if (map.getLayer('flyalong-sat')) map.removeLayer('flyalong-sat'); if (map.getSource('flyalong-sat')) map.removeSource('flyalong-sat'); return; }
        if (!map.getSource('flyalong-sat')) map.addSource('flyalong-sat', { type: 'raster', tileSize: 256, maxzoom: 13,
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
        if (!map.getLayer('flyalong-sat')) {
            const dk = typeof wxIsDark === 'function' && wxIsDark();   // night: darker ground under the night sky
            const layers = map.getStyle().layers, i = layers.findIndex(l => l.id === 'occ-osm-layer');
            const before = i >= 0 && layers[i + 1] ? layers[i + 1].id : undefined;
            map.addLayer({ id: 'flyalong-sat', type: 'raster', source: 'flyalong-sat', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 1200 },
                'raster-saturation': dk ? -0.3 : 0.1, 'raster-contrast': 0.1, 'raster-brightness-min': dk ? 0 : 0.06, 'raster-brightness-max': dk ? 0.42 : 1 } }, before);
            requestAnimationFrame(() => { if (map.getLayer('flyalong-sat')) map.setPaintProperty('flyalong-sat', 'raster-opacity', 1); });
        }
    } catch (e) { console.warn('Fly-along imagery failed', e); }
}
function setFlyAlongSky(on) {
    if (!map || typeof map.setSky !== 'function') return;
    try {
        const dk = typeof wxIsDark === 'function' && wxIsDark();
        if (on) map.setSky({ 'sky-color': dk ? '#0b1526' : '#4f86c6', 'horizon-color': dk ? '#2a3d58' : '#cfe0f0', 'sky-horizon-blend': 0.55,
            'fog-color': dk ? '#1a2536' : '#dde7f1', 'fog-ground-blend': 0.55, 'horizon-fog-blend': 0.75, 'atmosphere-blend': 0 });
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
function renderFlyHud(p, build, st) {
    let hud = document.getElementById('fly-hud');
    if (!p) { if (hud) hud.remove(); return; }
    const da = currentLang === 'da';
    if (!hud || build) {
        if (hud) hud.remove();
        hud = document.createElement('div'); hud.id = 'fly-hud'; hud.setAttribute('role', 'status');
        hud.innerHTML = `
            <div class="fh-bar">
                <div class="fh-id"><b>${p.flightNo}</b><span>${p.ac ? p.ac.name || p.ac.code : ''} · ${p.depAirport.code} → ${p.destAirport.code}</span></div>
                <div class="fh-kv"><small>ETA</small><b data-h="eta"></b></div><div class="fh-kv"><small>${da ? 'Tilbage' : 'To go'}</small><b data-h="rem"></b></div>
                <div class="fh-x" role="group" aria-label="${da ? 'Tid' : 'Time'}">${[1, 4, 16].map(x => `<button type="button" data-x="${x}" class="${flyAlong.speed === x ? 'on' : ''}" onclick="setFlyAlongSpeed(${x})">${x}×</button>`).join('')}</div>
                <button type="button" class="fh-exit" onclick="stopFlyAlong()"><span class="material-icons-outlined">close_fullscreen</span>${da ? 'Afslut' : 'Exit'}</button>
            </div>
            <div class="fh-hdg"><div class="fh-scale" data-h="hdgS"></div><b class="fh-box" data-h="hdg"></b></div>
            <div class="fh-tape fh-spd"><small>GS KT</small><div class="fh-win"><div class="fh-scale" data-h="spdS"></div><b class="fh-box" data-h="spd"></b></div></div>
            <div class="fh-tape fh-alt"><small>ALT FT</small><div class="fh-win"><div class="fh-scale" data-h="altS"></div><b class="fh-box" data-h="alt"></b></div></div>
            <div class="fh-vs"><small>VS</small><div class="fh-vsbar"><i data-h="vsBar"></i></div><b data-h="vs"></b></div>
            <div class="fh-note">${da ? 'Simuleret flyvning' : 'Simulated flight'} · <span data-h="x"></span></div>`;
        document.body.appendChild(hud);
    }
    st = st || faState(p, flyAlong.nm);
    const q = k => hud.querySelector(`[data-h="${k}"]`), set = (k, v) => { const el = q(k); if (el) el.textContent = v; }, html = (k, v) => { const el = q(k); if (el) el.innerHTML = v; };
    const winH = (q('spdS') && q('spdS').parentNode.clientHeight) || 220, half = winH / 2;
    html('spdS', faTape(st.gs, 10, 20, 2.2, half)); set('spd', st.gs);
    html('altS', faTape(st.altFt, 100, 500, 0.16, half, v => v >= 18000 ? 'FL' + String(v / 100).padStart(3, '0') : v)); set('alt', Math.round(st.altFt / 10) * 10);
    const hw = (q('hdgS') && q('hdgS').clientWidth) || 320;
    html('hdgS', faHdgTape(flyAlong.camBrg, 5, hw / 2)); set('hdg', String(Math.round(st.track) % 360 || 360).padStart(3, '0') + '°');
    const vs = Math.round(st.vs / 50) * 50; set('vs', (vs > 0 ? '+' : '') + vs);
    const bar = q('vsBar'); if (bar) { const f = Math.max(-1, Math.min(1, st.vs / 3000)); bar.style.height = Math.abs(f) * 50 + '%'; bar.style.top = f > 0 ? (50 - f * 50) + '%' : '50%'; }
    set('eta', hhmm(Date.now() + st.remain / st.gs * 3600000 / flyAlong.speed));
    set('rem', `${Math.round(st.remain)} NM`);
    set('x', flyAlong.speed === 1 ? (da ? 'virkelig tid' : 'real time') : (da ? `${flyAlong.speed}× hurtigere` : `${flyAlong.speed}× speed`));
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isFlyingAlong()) { e.stopImmediatePropagation(); stopFlyAlong(); }
}, true);
