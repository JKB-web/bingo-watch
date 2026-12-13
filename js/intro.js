// Bingo Watch – intro.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.
//
// A short intro animation made of the game's own parts: the map comes up with its dashed range rings, flights
// cross it with their callsign tags, a glass card grows in, the big number rolls and lands – and that number
// takes off as a new flight. It follows the light or dark theme.
// It plays when "Start" on the welcome card is pressed; the evening's steps open when it is over (or skipped).
// When an evening starts, the game's parts animate in instead (revealGame).
// It never blocks anything: it takes no clicks, and any click or key fades it out at once.
// Off for "reduce motion", and it can be turned off under Settings → Appearance.

let introOn = true;
try { introOn = localStorage.getItem('bingoIntro') !== '0'; } catch (e) { /* private mode */ }
let introRun = null;   // the intro on screen: { el, raf, timer }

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
const INTRO_LOGO = '<svg viewBox="0 0 24 24"><path d="M21,16V14L13,9V3.5A1.5,1.5 0 0,0 11.5,2A1.5,1.5 0 0,0 10,3.5V9L2,14V16L10,13.5V19L8,20.5V22L11.5,21L15,22V20.5L13,19V13.5L21,16Z" transform="rotate(45 12 12)"/></svg>';

// a flight like the ones on the map: the ringed plane and its callsign tag
function introPlaneEl(code, cat) {
    const ac = { code, cat }, ic = typeof acIcon === 'function' ? acIcon(ac) : { svg: '', size: 18 };
    const w = document.createElement('div');
    w.className = 'radar-plane intro-plane';
    w.innerHTML = `<div class="plane-rotator"><svg class="plane-icon ac-${cat}" viewBox="0 0 24 24" style="--ac-size:${ic.size}px">${ic.svg}</svg></div><div class="plane-info-box"></div>`;
    return w;
}

// onDone: called once when the intro has gone (played to the end, skipped, or removed)
function playIntro(onDone) {
    if (!introOn || prefersReducedMotion()) return false;
    stopIntro(true);
    const da = currentLang === 'da';
    const DUR = 3.8;                                         // seconds on screen before it fades
    const n = 1 + Math.floor(Math.random() * 90);            // the number that lands and takes off
    const el = document.createElement('div');
    el.id = 'intro'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<canvas></canvas><div class="intro-planes"></div>
        <div class="intro-card"><div class="intro-brand"><span class="brand-logo-circle">${INTRO_LOGO}</span><span>Bingo Watch</span></div>
        <div class="intro-num">--</div><div class="intro-lingo"></div><div class="intro-sub"></div></div>`;
    el.querySelector('.intro-sub').textContent = da ? 'Hvert tal bliver et fly på kortet' : 'Every number becomes a plane on the map';
    document.body.appendChild(el);

    const cv = el.querySelector('canvas'), ctx = cv.getContext('2d'), layer = el.querySelector('.intro-planes');
    const card = el.querySelector('.intro-card'), numEl = el.querySelector('.intro-num'), lingoEl = el.querySelector('.intro-lingo');
    const css = getComputedStyle(document.documentElement);
    const accent = (css.getPropertyValue('--accent-rgb') || '30, 58, 110').trim();
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';

    // flights crossing the map, each on a gentle curve (fractions of the screen), and the one the number becomes
    const types = [['A320', 'narrow'], ['B738', 'narrow'], ['AT76', 'prop'], ['E190', 'rj'], ['B789', 'wide'], ['A321', 'narrow']];
    const pick = () => types[Math.floor(Math.random() * types.length)];
    const cs = () => 'BNG' + String(1 + Math.floor(Math.random() * 90)).padStart(3, '0');
    const flights = [
        { t0: 0.15, dur: 3.6, p: [[-0.06, 0.78], [0.25, 0.7], [0.55, 0.92], [1.06, 0.84]], fl: [80, 140] },
        { t0: 0.3,  dur: 3.4, p: [[1.06, 0.2], [0.72, 0.1], [0.4, 0.26], [-0.06, 0.12]], fl: [310, 330] },
        { t0: 0.5,  dur: 3.2, p: [[0.12, 1.06], [0.16, 0.7], [0.06, 0.4], [0.02, -0.06]], fl: [40, 120] },
        { t0: 1.75, dur: 2.2, launch: true, p: [[0.5, 0.5], [0.62, 0.42], [0.8, 0.26], [1.08, 0.02]], fl: [0, 90] },
    ].map(f => { const [code, cat] = pick(); f.code = code; f.cs = f.launch ? 'BNG' + String(n).padStart(3, '0') : cs();
        f.el = introPlaneEl(code, cat); f.tag = f.el.querySelector('.plane-info-box'); f.rot = f.el.querySelector('.plane-rotator'); layer.appendChild(f.el); return f; });

    // the airports on the map, as faint dots
    const dots = Array.from({ length: 70 }, () => [Math.random(), Math.random(), Math.random()]);

    // the number rolls, slowing down, and lands
    const rolls = []; for (let k = 0, at = 0.75; at < 1.6; k++) { rolls.push(at); at += 0.045 + k * 0.007; }
    let shown = -1;

    const t0 = performance.now();
    const run = { el, raf: 0, timer: 0, onDone };
    introRun = run;
    const frame = () => {
        if (!run.el.isConnected) return;
        const t = (performance.now() - t0) / 1000;
        const dpr = Math.min(2, window.devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight;
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        drawIntroMap(ctx, W, H, t, dots, accent, dark);
        flights.forEach(f => moveIntroFlight(ctx, f, W, H, t, accent));
        // the number: roll, then land with the same pop as the real draw
        let k = -1; rolls.forEach((at, i) => { if (t >= at) k = i; });
        if (k !== shown && k >= 0) {
            shown = k; const last = k === rolls.length - 1;
            numEl.textContent = last ? n : 1 + Math.floor(Math.random() * 90);
            if (last) { numEl.classList.add('landed'); swapText(lingoEl, typeof lingoFor === 'function' ? lingoFor(n) : ''); }
        }
        if (t < DUR + 0.6) run.raf = requestAnimationFrame(frame);
    };
    run.raf = requestAnimationFrame(frame);
    run.timer = setTimeout(() => stopIntro(), DUR * 1000);
    window.addEventListener('pointerdown', introSkip, true);
    window.addEventListener('keydown', introSkip, true);
    return true;
}
function introSkip() { stopIntro(); }

// fade out (quicker than it came) and remove; instant: remove at once
function stopIntro(instant) {
    const run = introRun; if (!run) return;
    introRun = null;
    window.removeEventListener('pointerdown', introSkip, true);
    window.removeEventListener('keydown', introSkip, true);
    clearTimeout(run.timer);
    // after the click or key that skipped it has been handled, so that key does not land in what opens next
    if (run.onDone) setTimeout(run.onDone, 120);
    const gone = () => { cancelAnimationFrame(run.raf); run.el.remove(); };
    if (instant) return gone();
    run.el.classList.add('out');                              // it keeps drawing while it fades
    setTimeout(gone, 380);
}

// the map under it all: faint airports, the dashed range rings and their cross, drawn open from the middle
function drawIntroMap(ctx, W, H, t, dots, accent, dark) {
    const { out, clamp } = introEase, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.46;
    const fade = out(clamp(t / 0.5));
    ctx.fillStyle = `rgba(${accent}, ${(dark ? 0.55 : 0.4) * fade})`;
    dots.forEach(([x, y, s]) => { ctx.beginPath(); ctx.arc(x * W, y * H, 1.2 + s, 0, Math.PI * 2); ctx.fill(); });
    ctx.setLineDash([4, 4]); ctx.lineWidth = 1.1;
    [0.3, 0.62, 1].forEach((f, i) => {
        const p = out(clamp((t - 0.1 - i * 0.12) / 0.9)); if (p <= 0) return;
        ctx.strokeStyle = `rgba(${accent}, ${(dark ? 0.35 : 0.25) * p})`;
        ctx.beginPath(); ctx.arc(cx, cy, R * f, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); ctx.stroke();
    });
    const pc = out(clamp((t - 0.35) / 0.8));
    if (pc > 0) {
        ctx.lineWidth = 0.7; ctx.strokeStyle = `rgba(${accent}, ${(dark ? 0.3 : 0.2) * pc})`;
        ctx.beginPath(); ctx.moveTo(cx - R * pc, cy); ctx.lineTo(cx + R * pc, cy); ctx.moveTo(cx, cy - R * pc); ctx.lineTo(cx, cy + R * pc); ctx.stroke();
    }
    ctx.setLineDash([]);
}

// one flight: its flown track on the map, the plane turned along its way, and the tag with a climbing flight level
function moveIntroFlight(ctx, f, W, H, t, accent) {
    const { out, inOut, clamp } = introEase;
    const pr = clamp((t - f.t0) / f.dur);
    if (pr <= 0) { f.el.style.opacity = 0; return; }
    const u = f.launch ? out(pr) * 0.98 : inOut(pr) * 0.98 + 0.01;
    const P = f.p.map(([x, y]) => [x * W, y * H]);
    const bz = (s, i) => { const v = 1 - s; return v * v * v * P[0][i] + 3 * v * v * s * P[1][i] + 3 * v * s * s * P[2][i] + s * s * s * P[3][i]; };
    const dz = (s, i) => { const v = 1 - s; return 3 * v * v * (P[1][i] - P[0][i]) + 6 * v * s * (P[2][i] - P[1][i]) + 3 * s * s * (P[3][i] - P[2][i]); };
    // flown track, like the map's: solid and fading out behind the plane
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    const from = Math.max(0, u - 0.45);
    for (let k = 0; k < 20; k++) {
        const s1 = from + (u - from) * (k / 20), s2 = from + (u - from) * ((k + 1) / 20);
        ctx.strokeStyle = `rgba(${accent}, ${0.5 * ((k + 1) / 20)})`;
        ctx.beginPath(); ctx.moveTo(bz(s1, 0), bz(s1, 1)); ctx.lineTo(bz(s2, 0), bz(s2, 1)); ctx.stroke();
    }
    const x = bz(u, 0), y = bz(u, 1), hdg = Math.atan2(dz(u, 0), -dz(u, 1)) * 180 / Math.PI;   // a bearing: 0 = up
    const appear = out(clamp((t - f.t0) / 0.35));
    f.el.style.opacity = appear;
    f.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(0.6 + 0.4 * appear).toFixed(3)})`;
    f.rot.style.transform = `rotate(${hdg.toFixed(1)}deg)`;
    const fl = Math.round((f.fl[0] + (f.fl[1] - f.fl[0]) * pr) / 10) * 10;
    f.tag.textContent = `${f.cs} ${f.code} FL${String(fl).padStart(3, '0')}`;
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
