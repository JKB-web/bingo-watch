// Bingo Watch – intro.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.
//
// The intro is the game's own radar coming on: one slow sweep around the selected airport. It is drawn from the
// game's live data, so it lands exactly on the game underneath when it fades:
//   - the same dashed 50/100/200 NM rings and cross, and the airports, in the same places;
//   - today's precipitation radar (the radar layer's own tiles), shown where the beam has been;
//   - the evening's flights (only when an evening is under way – a new evening has none yet), each flying in
//     along its own heading to where it is on the map;
//   - the light or dark theme.
// When the sweep is done the radar fades and the game is there under it: the weather, rings, airports and
// flights stay in place, only the background and the beam go.
// When it plays: a new evening – when the evening starts ("Start game 1" in its steps); an evening under way –
// when "Start" on the welcome card is pressed. With the intro off, the game's parts animate in instead (revealGame).
// It never blocks anything: it takes no clicks, and any click or key fades it out at once.
// Off for "reduce motion", and it can be turned off under Settings → Appearance.

let introOn = true;
try { introOn = localStorage.getItem('bingoIntro') !== '0'; } catch (e) { /* private mode */ }
let introRun = null;   // the intro on screen: { el, raf, timer, onDone }

function setIntroEnabled(on) {
    introOn = !!on;
    try { localStorage.setItem('bingoIntro', introOn ? '1' : '0'); } catch (e) {}
    document.querySelectorAll('.intro-toggle').forEach(i => { i.checked = introOn; });
    if (!introOn) stopIntro(true);
}

const introEase = {
    out: x => 1 - Math.pow(1 - x, 3),
    inOut: x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
    clamp: x => Math.max(0, Math.min(1, x)),
};
// seconds: the beam turns once from SWEEP0 to SWEEP1, then the radar fades from FADE0 (and the flights arrive at FADE1)
const INTRO_T = { SWEEP0: 0.3, SWEEP1: 3.9, FADE0: 4.7, FADE1: 5.4 };
const INTRO_PLANE_SPEED = 14;   // px a second, along each flight's own heading

// the radar layer's tiles for the current view, as the map uses them (raster, 256 px, rounded zoom)
function introRadarTiles() {
    if (!map || isGlobeMode || !liveWeatherState.radar || !cachedRainViewerData) return [];
    const past = cachedRainViewerData.radar && cachedRainViewerData.radar.past;
    if (!past || !past.length) return [];
    const host = cachedRainViewerData.host || 'https://tilecache.rainviewer.com';
    const tmpl = `${host}${past[past.length - 1].path}/256/{z}/{x}/{y}/2/1_1.png`;
    const z = Math.max(0, Math.min(7, Math.round(map.getZoom() + 1))), n = 2 ** z;
    const b = map.getBounds(), lonX = lon => Math.floor((lon + 180) / 360 * n);
    const latY = lat => { const r = Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
    const x0 = lonX(b.getWest()), x1 = lonX(b.getEast()), y0 = Math.max(0, latY(b.getNorth())), y1 = Math.min(n - 1, latY(b.getSouth()));
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 120) return [];   // a very wide view: not worth it
    const tileLon = x => x / n * 360 - 180, tileLat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
    const tiles = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const img = new Image(); img.crossOrigin = 'anonymous'; img.src = tmpl.replace('{z}', z).replace('{x}', ((x % n) + n) % n).replace('{y}', y);
        tiles.push({ img, nw: [tileLon(x), tileLat(y)], se: [tileLon(x + 1), tileLat(y + 1)] });
    }
    return tiles;
}

// onDone: called once when the intro has gone (played to the end, skipped, or removed)
function playIntro(onDone) {
    if (!introOn || prefersReducedMotion() || !map) return false;
    stopIntro(true);
    const { out, inOut, clamp } = introEase, T = INTRO_T;
    const el = document.createElement('div');
    el.id = 'intro'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<canvas class="intro-base"></canvas><div class="intro-planes"></div><canvas class="intro-beam"></canvas>';
    document.body.appendChild(el);
    const base = el.querySelector('.intro-base'), bctx = base.getContext('2d');
    const beam = el.querySelector('.intro-beam'), mctx = beam.getContext('2d'), layer = el.querySelector('.intro-planes');

    // the game's colours, as the map draws them (js/map.js)
    const css = getComputedStyle(document.documentElement);
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const bg = css.getPropertyValue('--bg-color').trim() || (dark ? '#0c0d10' : '#eceef1');
    const accent = (css.getPropertyValue('--accent-rgb') || '30, 58, 110').trim();
    const lineCol = currentThemeMode === 'matrix' ? '#00ff00' : (dark ? '#388bfd' : '#1b365d');
    const showRings = liveWeatherState.rings;
    const rings = [50, 100, 200].map(nm => createGeoCircle(currentLon, currentLat, nm));
    const cross = [[[currentLon - 6, currentLat], [currentLon + 6, currentLat]], [[currentLon, currentLat - 3.5], [currentLon, currentLat + 3.5]]];
    const tiles = introRadarTiles();

    // the evening's flights: a copy of each marker, which flies in to where the real one is
    const flights = Object.values(activePlaneMarkers).filter(p => p.el && !p.landed && p.el.isConnected).map(p => {
        const c = p.el.cloneNode(true); c.removeAttribute('id'); c.classList.add('intro-plane'); c.classList.remove('selected-plane');
        layer.appendChild(c); return { p, el: c };
    });

    const t0 = performance.now(), lite = isLite();
    const run = { el, raf: 0, timer: 0, onDone };
    introRun = run;
    const frame = () => {
        if (!run.el.isConnected) return;
        const t = (performance.now() - t0) / 1000;
        const dpr = lite ? 1 : Math.min(2, window.devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight;
        [base, beam].forEach(c => { if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } });
        // everything in screen pixels, from the live map
        const o = map.getContainer().getBoundingClientRect();
        const P = ll => { const q = map.project(ll); return [q.x + o.left, q.y + o.top]; };
        const [cx, cy] = P([currentLon, currentLat]), far = Math.hypot(W, H);
        const ang = (x, y) => ((Math.atan2(y - cy, x - cx) * 180 / Math.PI + 90) % 360 + 360) % 360;   // 0 = north, clockwise
        const sweep = 360 * inOut(clamp((t - T.SWEEP0) / (T.SWEEP1 - T.SWEEP0)));
        const ringPts = rings.map(r => r.map(P));
        const r200 = ringPts[2].reduce((m, [x, y]) => Math.max(m, Math.hypot(x - cx, y - cy)), 0) || Math.min(W, H) * 0.3;

        // the radar: background, today's weather where the beam has been, the rings, cross and airports
        const g = bctx; g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        if (tiles.length && sweep > 0) {
            g.save(); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, far, -Math.PI / 2, (sweep - 90) * Math.PI / 180); g.closePath(); g.clip();
            g.globalAlpha = 0.65; g.imageSmoothingEnabled = true;
            tiles.forEach(tl => { if (!tl.img.complete || !tl.img.naturalWidth) return; const [x0, y0] = P(tl.nw), [x1, y1] = P(tl.se); g.drawImage(tl.img, x0, y0, x1 - x0, y1 - y0); });
            g.restore();
        }
        if (showRings) {
            g.save(); g.setLineDash([4, 4]); g.strokeStyle = lineCol;
            ringPts.forEach((pts, i) => { const k = out(clamp((t - 0.05 * i) / 0.6)); if (k <= 0) return;
                g.globalAlpha = (dark ? 0.7 : 0.45) * k; g.lineWidth = 1.1; g.beginPath();
                pts.forEach(([x, y], j) => { const X = cx + (x - cx) * (0.85 + 0.15 * k), Y = cy + (y - cy) * (0.85 + 0.15 * k); j ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); });
            g.globalAlpha = (dark ? 0.7 : 0.45) * out(clamp(t / 0.7)); g.lineWidth = 0.7;
            cross.forEach(([a, b]) => { const [x0, y0] = P(a), [x1, y1] = P(b); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); });
            g.setLineDash([]); g.lineWidth = 1; g.strokeStyle = dark ? '#101820' : '#ffffff';
            AIRPORT_DB.forEach(ap => { const prim = ap.code === currentICAO, [x, y] = P([ap.lon, ap.lat]); if (x < -10 || x > W + 10 || y < -10 || y > H + 10) return;
                const since = sweep - ang(x, y); if (since < 0 && !prim) return;
                const k = prim ? out(clamp(t / 0.7)) : out(clamp(since / 20));
                g.globalAlpha = 0.85 * k; g.fillStyle = prim ? '#2f5aa8' : lineCol;
                g.beginPath(); g.arc(x, y, (prim ? 5 : 3) * (1.8 - 0.8 * k), 0, Math.PI * 2); g.fill(); g.stroke(); });
            g.restore();
        }

        // the flights: hidden until the beam finds them, then flying in along their heading; a ring where each was found
        const at = flights.map(f => {                                   // where each aircraft is drawn now (read all first)
            const icon = (f.p.rot || f.p.el.querySelector('.plane-rotator') || f.p.el).getBoundingClientRect(), r = f.p.el.getBoundingClientRect();
            return icon.width ? [r.left, r.top] : null; });   // the marker's own point; a hidden marker has no size
        flights.forEach((f, i) => {
            if (!at[i]) { f.el.style.opacity = 0; return; }
            const [x1, y1] = at[i], moving = !(f.p.el.classList.contains('taxi-wait'));
            const h = (f.p.headingDeg || 0) * Math.PI / 180, back = moving ? INTRO_PLANE_SPEED * Math.max(0, T.FADE1 - t) : 0;
            const x = x1 - Math.sin(h) * back, y = y1 + Math.cos(h) * back, since = sweep - ang(x, y);
            if (since < 0 || x < -200 || x > W + 200 || y < -80 || y > H + 80) { f.el.style.opacity = 0; return; }
            const k = out(clamp(since / 18)), pp = clamp(since / 45);
            f.el.style.opacity = k.toFixed(3);
            f.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(0.7 + 0.3 * k).toFixed(3)})`;
            if (pp < 1) { g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.strokeStyle = `rgba(${accent}, ${((1 - pp) * 0.75).toFixed(3)})`; g.lineWidth = 1.5;
                g.beginPath(); g.arc(x, y, 10 + 18 * pp, 0, Math.PI * 2); g.stroke(); g.restore(); }
        });

        // the beam: bright inside the 200 NM ring, faint out to the edge; it fades when the turn is done
        const m = mctx; m.setTransform(dpr, 0, 0, dpr, 0, 0); m.clearRect(0, 0, W, H);
        const sweepA = 1 - clamp((t - T.SWEEP1) / 0.35);
        if (sweepA > 0 && t > T.SWEEP0 - 0.2) {
            const steps = lite ? 12 : 26, step = 41.6 / steps;
            for (let k = 0; k < steps; k++) { const a1 = (sweep - k * step - 90) * Math.PI / 180, a0 = (sweep - (k + 1) * step - 90) * Math.PI / 180, q = (1 - k / steps) * sweepA;
                m.fillStyle = `rgba(${accent}, ${(0.15 * q).toFixed(3)})`; m.beginPath(); m.moveTo(cx, cy); m.arc(cx, cy, r200, a0, a1); m.closePath(); m.fill();
                m.fillStyle = `rgba(${accent}, ${(0.06 * q).toFixed(3)})`; m.beginPath(); m.arc(cx, cy, far, a0, a1); m.arc(cx, cy, r200, a1, a0, true); m.closePath(); m.fill(); }
            const a = (sweep - 90) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); m.lineWidth = 2;
            m.strokeStyle = `rgba(${accent}, ${(0.7 * sweepA).toFixed(3)})`; m.beginPath(); m.moveTo(cx, cy); m.lineTo(cx + ca * r200, cy + sa * r200); m.stroke();
            m.strokeStyle = `rgba(${accent}, ${(0.25 * sweepA).toFixed(3)})`; m.beginPath(); m.moveTo(cx + ca * r200, cy + sa * r200); m.lineTo(cx + ca * far, cy + sa * far); m.stroke();
        }
        beam.style.transformOrigin = `${cx.toFixed(0)}px ${cy.toFixed(0)}px`;
        // the fade: slow at the end of the sweep (the beam also zooms out a little and goes soft), quick on a skip
        if (run.fade) {
            const f = clamp((performance.now() - run.fade.at) / run.fade.ms), e = run.fade.slow ? inOut(f) : f;
            el.style.opacity = (1 - e).toFixed(3);
            if (run.fade.slow) { beam.style.transform = `scale(${(1 + 0.06 * e).toFixed(4)})`; if (!lite) beam.style.filter = `blur(${(6 * e).toFixed(2)}px)`; }
            else if (!lite) el.style.filter = `blur(${(4 * e).toFixed(2)}px)`;
        }
        run.raf = requestAnimationFrame(frame);
    };
    run.raf = requestAnimationFrame(frame);
    run.timer = setTimeout(() => stopIntro(false, true), T.FADE0 * 1000);
    window.addEventListener('pointerdown', introSkip, true);
    window.addEventListener('keydown', introSkip, true);
    return true;
}
function introSkip() { stopIntro(); }

// fade out and remove; instant: remove at once. At the end of the sweep (ended) it fades slowly, so the game
// comes up under the radar; a skip fades it quicker.
function stopIntro(instant, ended) {
    const run = introRun; if (!run) return;
    introRun = null;
    window.removeEventListener('pointerdown', introSkip, true);
    window.removeEventListener('keydown', introSkip, true);
    clearTimeout(run.timer);
    // after the click or key that skipped it has been handled, so that key does not land in what opens next
    if (run.onDone) setTimeout(run.onDone, ended ? 720 : 120);
    const gone = () => { cancelAnimationFrame(run.raf); run.el.remove(); };
    if (instant) return gone();
    run.fade = { at: performance.now(), ms: ended ? 700 : 340, slow: !!ended };   // drawn by the intro's own frames
    run.el.classList.add('out');
    setTimeout(gone, ended ? 720 : 380);
}

document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('.intro-toggle').forEach(i => { i.checked = introOn; }));

// When an evening starts the game's parts come in one after the other: the top bar, the side bar, the windows
// in reading order, then the instruments on the map. Only the look moves – everything is usable at once.
function revealGame() {
    if (prefersReducedMotion() || !document.body.animate) return 0;
    const shown = el => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';   // fixed parts have no offsetParent
    const parts = [];
    const add = (els, from) => els.filter(shown).forEach(el => parts.push({ el, from }));
    add([document.querySelector('header')], 'translateY(-10px)');
    add([document.getElementById('sidebar'), document.getElementById('m-nav')], 'translateY(0) translateX(-12px)');
    const wins = [...document.querySelectorAll('.content-wrapper > .window')].filter(w => w.style.display !== 'none')
        .sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.left - rb.left) || (ra.top - rb.top); });
    add(wins, 'translateY(14px) scale(0.98)');
    add([...document.querySelectorAll('.ops-right-toolbar, #hud-stats, .coord-pill')], 'translateY(10px)');
    add([...document.querySelectorAll('.fab-btn')], 'scale(0.7)');
    const soft = !isLite();                   // blur is costly on weaker computers
    parts.forEach((p, i) => {
        const base = getComputedStyle(p.el).transform, to = base && base !== 'none' ? base : 'none';   // keep e.g. a centring translate
        p.el.animate([{ opacity: 0, transform: (to === 'none' ? '' : to + ' ') + p.from, ...(soft ? { filter: 'blur(6px)' } : {}) }, { opacity: 1, transform: to, ...(soft ? { filter: 'blur(0px)' } : {}) }],
            { duration: 460, delay: 80 + i * 55, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' });
    });
    return parts.length;
}
