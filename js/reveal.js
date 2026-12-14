// Bingo Watch – reveal.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// When an evening starts ("Start game 1"), or an evening under way is opened with Start, the game's parts come in
// one after the other: the top bar, the side bar, the windows in reading order, then the instruments on the map. Only the look moves – everything is usable at once.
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
