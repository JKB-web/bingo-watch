/* =====================================================================
   LIGHT MODE ("Let tilstand") – for weaker computers
   Solid surfaces instead of glass blur and refraction, aircraft moved at
   30 fps, route lines refreshed once a second, the map drawn at 1x pixel
   ratio, fewer flow particles and no falling season particles.
   Setting in localStorage 'bingoLite': '1' on, '0' off, 'a' turned on by the
   automatic check, missing = not decided yet (checked once: cores, memory and
   a short frame-rate measurement).
   ===================================================================== */
let liteSetting = (() => { try { return localStorage.getItem('bingoLite'); } catch (e) { return null; } })();
let liteOn = liteSetting === '1' || liteSetting === 'a';
const LITE_FRAME_MS = 1000 / 30;          // aircraft frame budget in light mode
const LITE_ROUTE_MS = 1000;               // route line refresh in light mode
let liteAuto = null;                      // last automatic check { cores, mem, fps, slow, reason }

function isLite() { return liteOn; }

function applyLite() {
    const root = document.documentElement;
    root.classList.toggle('lite', liteOn);
    // the refraction filter is the most expensive surface: only outside light mode, and only in Chromium
    if (liteOn) root.classList.remove('lg-refract');
    else if (window.__lgRefract) root.classList.add('lg-refract');
    if (typeof map !== 'undefined' && map && typeof map.setPixelRatio === 'function') {
        try { map.setPixelRatio(liteOn ? 1 : (window.devicePixelRatio || 1)); } catch (e) {}
    }
    // falling season particles go; they come back when light mode is turned off
    if (typeof season !== 'undefined' && typeof SEASONS !== 'undefined' && SEASONS[season] && season !== 'none') {
        if (liteOn) { if (typeof stopSnow === 'function') stopSnow(); }
        else if (typeof startSnow === 'function') startSnow(SEASONS[season].particles);
    }
    // the wind flow keeps running if it is on, with fewer particles
    if (typeof flow !== 'undefined' && flow.on && typeof flowReset === 'function') { try { flowReset(); } catch (e) {} }
    document.querySelectorAll('.lite-toggle').forEach(i => { i.checked = liteOn; });
}

function setLiteEnabled(on, auto) {
    liteOn = !!on;
    liteSetting = auto ? 'a' : (on ? '1' : '0');
    try { localStorage.setItem('bingoLite', liteSetting); } catch (e) {}
    applyLite();
}

// Decide from what the computer reports and from measured frame times (ms between frames).
// Pure, so tests can feed it numbers.
function liteVerdict({ cores, mem, frames }) {
    if (cores && cores <= 2) return { slow: true, reason: 'cores' };
    if (mem && mem <= 2) return { slow: true, reason: 'memory' };
    const f = (frames || []).filter(ms => ms > 0 && ms < 250).sort((a, b) => a - b);   // gaps over 250 ms are pauses, not frames
    if (f.length < 30) return { slow: false, reason: 'too-few-frames' };
    const median = f[Math.floor(f.length / 2)];
    const fps = Math.round(1000 / median);
    return { slow: fps < 35, reason: 'fps', fps };
}

// Measure frame times for a few seconds while the page is visible
function measureFrames(ms = 3000) {
    return new Promise(resolve => {
        const out = []; let last = 0; const t0 = performance.now();
        const step = (now) => {
            if (document.visibilityState === 'visible' && last) out.push(now - last);
            last = now;
            if (now - t0 < ms) requestAnimationFrame(step); else resolve(out);
        };
        requestAnimationFrame(step);
    });
}

async function liteAutoCheck(opts = {}) {
    const frames = opts.frames || await measureFrames(opts.ms || 3000);
    const v = liteVerdict({ cores: opts.cores !== undefined ? opts.cores : navigator.hardwareConcurrency,
                            mem: opts.mem !== undefined ? opts.mem : navigator.deviceMemory, frames });
    liteAuto = { ...v, frames: frames.length };
    if (v.slow && !liteOn && liteSetting === null) {
        setLiteEnabled(true, true);
        if (typeof showToast === 'function') showToast(bT('Let tilstand er slået til, så spillet kører glat på denne computer. Kan slås fra i Indstillinger.',
                                                          'Light mode is on so the game runs smoothly on this computer. You can turn it off in Settings.'));
    }
    return liteAuto;
}

if (window.__lgRefract === undefined) window.__lgRefract = document.documentElement.classList.contains('lg-refract');
applyLite();
document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('.lite-toggle').forEach(i => { i.checked = liteOn; }));
// The automatic check runs once, a few seconds after loading, when nobody has chosen yet.
// Automated browsers (tests) skip it; they call liteAutoCheck() themselves.
window.addEventListener('load', () => {
    if (liteSetting !== null || navigator.webdriver) return;
    setTimeout(() => liteAutoCheck(), 4000);
});
