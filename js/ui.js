// Bingo Watch – ui.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// --- CORE FUNCTIONS ---
function initResizeObserver() {
    const ro = new ResizeObserver(entries => {
        for(let entry of entries) {
            const h = entry.contentRect.height;
            const w = entry.contentRect.width;
            const fontSize = Math.min(w * 0.6, h * 0.6);
            const numEl = document.getElementById('currentNumber');
            if(numEl) numEl.style.fontSize = fontSize + 'px';
        }
    });
    const displayContainer = document.querySelector('#panel-control .display-container');
    if(displayContainer) ro.observe(displayContainer);
}

function toggleManualMode(checked) {
    manualMode = checked;
    document.querySelectorAll('#tab-general input[onchange^="toggleManualMode"]').forEach(c => c.checked = checked);
    showToast(manualMode ? (currentLang=='da'?"Manuel Mode Aktiveret":"Manual Mode ON") : (currentLang=='da'?"Manuel Mode Deaktiveret":"Manual Mode OFF"));
}

function printFlightLog() {
    const printWindow = window.open('', '', 'width=600,height=800');
    printWindow.document.write('<html><head><title>Flight Plan Export</title>');
    printWindow.document.write('<style>body{font-family:sans-serif;} table{width:100%;border-collapse:collapse;} th,td{border:1px solid #ccc;padding:8px;text-align:left;}</style>');
    printWindow.document.write('</head><body>');
    printWindow.document.write('<h1>BINGO WATCH - FLIGHT LOG</h1>');
    printWindow.document.write('<p>Time: ' + new Date().toLocaleString() + '</p>');
    printWindow.document.write('<table><tr><th>#</th><th>Code/Lingo</th></tr>');
    drawnNumbers.forEach(num => {
       const lingo = bingoLingoData[currentLang][num] || '-';
       printWindow.document.write(`<tr><td>${num}</td><td>${lingo}</td></tr>`);
    });
    printWindow.document.write('</table></body></html>');
    printWindow.document.close();
    printWindow.print();
}

// ---- small transitions (all of them step aside when the viewer asked for reduced motion) ----
const EASE_OUT = 'cubic-bezier(0.2, 0, 0, 1)';

// A message arrives softly and leaves faster than it came (CSS); a new one while it shows swaps its text
let toastTimer = 0;
function showToast(msg) {
    const t = document.getElementById('toast');
    if (t.classList.contains('show')) swapText(t, msg); else { t.innerText = msg; t.dataset.swap = msg; t._swapHtml = t.innerHTML; }
    t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

// Text that changes fades in from a soft blur instead of jumping. The text is set at once, only the look eases.
function swapText(el, content, isHtml) {
    if (!el) return;
    // what we set last time, unless other code has changed the element since
    const prev = el.dataset.swap !== undefined && el._swapHtml === el.innerHTML ? el.dataset.swap : (isHtml ? el.innerHTML : el.textContent);
    if (prev === String(content)) return;
    el.dataset.swap = content;
    if (isHtml) el.innerHTML = content; else el.textContent = content;
    el._swapHtml = el.innerHTML;
    if (!prev || prefersReducedMotion() || !el.animate) return;
    el.animate([{ opacity: 0, filter: 'blur(4px)' }, { opacity: 1, filter: 'blur(0px)' }], { duration: 280, easing: EASE_OUT });
}

// A counter: only the digits that change roll in, left to right with a small stagger
function setDigits(el, value) {
    if (!el) return;
    const txt = String(value), old = el.textContent;
    if (txt === old) return;
    if (!old || prefersReducedMotion()) { el.textContent = txt; return; }
    const L = Math.max(txt.length, old.length), a = old.padStart(L), b = txt.padStart(L);
    let k = 0, html = '';
    for (let i = 0; i < L; i++) {
        if (b[i] === ' ') continue;
        html += b[i] === a[i] ? b[i] : `<span class="dg-in" style="animation-delay:${(k++) * 45}ms">${b[i]}</span>`;
    }
    el.innerHTML = html;
}

// A window opens out of the button that opened it
function growFrom(win, from) {
    if (!win || prefersReducedMotion() || !win.animate) return;
    const w = win.getBoundingClientRect(); let o = '50% 0%';
    if (from && from.offsetParent) { const r = from.getBoundingClientRect(); o = `${Math.round(r.left + r.width / 2 - w.left)}px ${Math.round(r.top + r.height / 2 - w.top)}px`; }
    win.animate([{ opacity: 0, transform: 'scale(0.94)', transformOrigin: o }, { opacity: 1, transform: 'none', transformOrigin: o }], { duration: 260, easing: EASE_OUT });
}

// Something that is cleared dissolves: a copy of it blurs away on top while the real one is already empty
function dissolveAway(el) {
    if (!el || prefersReducedMotion() || !el.animate || !el.offsetParent || !el.parentNode) return;
    const c = el.cloneNode(true);
    c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    c.classList.add('dissolving'); c.setAttribute('aria-hidden', 'true');
    Object.assign(c.style, { position: 'absolute', left: el.offsetLeft + 'px', top: el.offsetTop + 'px', width: el.offsetWidth + 'px', height: el.offsetHeight + 'px', margin: '0', pointerEvents: 'none', zIndex: 5 });
    el.parentNode.insertBefore(c, el.nextSibling);
    const done = () => c.remove();
    c.animate([{ opacity: 1, filter: 'blur(0px)', transform: 'none' }, { opacity: 0, filter: 'blur(6px)', transform: 'scale(0.98)' }], { duration: 280, easing: 'cubic-bezier(0.4, 0, 1, 1)' }).finished.then(done, done);
}
// The text in a field dissolves letter by letter when it is cleared
function dissolveInput(inp) {
    if (!inp || !inp.value || prefersReducedMotion() || !inp.offsetParent || !inp.parentNode) return;
    const cs = getComputedStyle(inp), s = document.createElement('span');
    s.className = 'dissolving dissolve-text'; s.setAttribute('aria-hidden', 'true');
    Object.assign(s.style, { position: 'absolute', left: inp.offsetLeft + 'px', top: inp.offsetTop + 'px', width: inp.offsetWidth + 'px', height: inp.offsetHeight + 'px',
        paddingLeft: (parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth)) + 'px', font: cs.font, color: cs.color, letterSpacing: cs.letterSpacing });
    s.innerHTML = [...inp.value].map((ch, i) => `<i style="animation-delay:${i * 18}ms">${ch === ' ' ? '&nbsp;' : ch.replace(/[<&]/g, m => m === '<' ? '&lt;' : '&amp;')}</i>`).join('');
    inp.parentNode.insertBefore(s, inp.nextSibling);
    inp.classList.add('ph-hide');                                       // the hint waits until the old text is gone
    setTimeout(() => { s.remove(); inp.classList.remove('ph-hide'); }, 320 + inp.value.length * 18);
}
// A check mark that draws itself
const DRAW_CHECK = '<svg class="draw-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7.5"/></svg>';
// A chevron that opens into an arrow on hover
const OPEN_ARROW = '<svg class="open-arrow" viewBox="0 0 16 16" aria-hidden="true"><path class="oa-shaft" d="M2.5 8h9"/><path class="oa-head" d="M7.5 4l4 4-4 4"/></svg>';

function toggleMute() { 
    isMuted = !isMuted; 
    const icon = document.getElementById('masterMuteIcon'); 
    icon.innerText = isMuted ? 'volume_off' : 'volume_up';
    showToast(currentLang === 'da' ? (isMuted ? "Lyd fra" : "Lyd til") : (isMuted ? "Mute" : "Sound On"));
}

function setMasterVolume(val) { masterVolume = val / 100; }

function showTab(tabName) {
    document.querySelectorAll('#panel-settings .tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('#panel-settings .tab-btn').forEach(el => el.classList.remove('active'));
    document.getElementById('tab-' + tabName).classList.add('active');
    const btns = document.querySelectorAll('#panel-settings .tab-btn');
    if(tabName === 'general') btns[0].classList.add('active');
    if(tabName === 'audio') btns[1].classList.add('active');
    if(tabName === 'visual') btns[2].classList.add('active');
    if(tabName === 'shortcuts') btns[3].classList.add('active');
}

function setCustomColor(varName, value) { document.documentElement.style.setProperty(varName, value); }

function toggleLightDarkQuick() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    applyThemePreset(isDark ? 'default' : 'dark');
}

function applyThemePreset(preset) {
    const root = document.documentElement;
    const icon = document.getElementById('quickThemeIcon');
    const sel = document.getElementById('themeSelectDropdown');
    if (sel) sel.value = preset;

    currentThemeMode = preset;
    if (preset === 'default') {
        root.removeAttribute('data-theme');
        root.style.cssText = '';
        if (icon) icon.innerText = 'dark_mode';
    } else if (preset === 'dark') {
        root.setAttribute('data-theme', 'dark');
        root.style.cssText = '';
        if (icon) icon.innerText = 'light_mode';
    } else if (preset === 'matrix') {
        root.setAttribute('data-theme', 'dark');
        root.style.setProperty('--primary-blue', '#00ff00');
        root.style.setProperty('--accent-orange', '#00ff00');
        root.style.setProperty('--bg-color', '#000000');
        root.style.setProperty('--window-bg', '#001000');
        root.style.setProperty('--window-bg-alpha', 'rgba(0, 20, 0, 0.92)');
        root.style.setProperty('--text-main', '#00ff00');
        root.style.setProperty('--text-muted', '#009900');
    }

    if (map) {
        map.setStyle(buildOccMapStyle(preset), { diff: false });
        map.once('styledata', () => {
            setTimeout(() => syncAllMapLayersAndProjection(), 150);
        });
    }
}

function renderDock() {
    const container = document.getElementById('dockContainer');
    let items = defaultDockItems;
    
    let savedOrder = null;
    try { savedOrder = JSON.parse(localStorage.getItem('bingoDockOrder')); } catch (e) { console.warn('Dock order unavailable (localStorage blocked?)', e); }
    if(savedOrder && Array.isArray(savedOrder)) {
        const orderedItems = [];
        savedOrder.forEach(id => {
            const found = items.find(i => i.id === id);
            if(found) orderedItems.push(found);
        });
        items.forEach(i => {
            if(!orderedItems.find(o => o.id === i.id)) orderedItems.push(i);
        });
        items = orderedItems;
    }

    container.innerHTML = '';
    items.forEach(item => {
        const btn = document.createElement('div');
        btn.className = 'dock-btn';
        btn.setAttribute('onclick', item.id === 'manual' ? 'openManual()' : `toggleWindow('${item.id}')`);
        btn.setAttribute('draggable', 'true');
        btn.dataset.itemId = item.id; btn.dataset.itemIcon = item.icon; btn.dataset.itemLabel = item.label;
        btn.id = 'dock-btn-' + item.id;
        btn.title = item.label;
        
        let label = item.label;
        if(item.id === 'panel-control') label = translations[currentLang].flightDeck;
        if(item.id === 'panel-grid') label = translations[currentLang].navGrid;
        if(item.id === 'panel-prizes') label = translations[currentLang].prizeTitle;
        if(item.id === 'panel-metar') label = translations[currentLang].weatherTitle;
        if(item.id === 'panel-log') label = translations[currentLang].flightLog;
        if(item.id === 'panel-settings') label = translations[currentLang].settings;
        if(item.id === 'panel-gen') label = translations[currentLang].genTitle;
        if(item.id === 'panel-verify') label = translations[currentLang].verifyTitle;
        if(item.id === 'panel-tie') label = translations[currentLang].tieShort;
        if(item.id === 'panel-winners') label = translations[currentLang].winnersTitle;
        if(item.id === 'manual') label = translations[currentLang].manualLabel;

        btn.title = label;
        btn.innerHTML = `<span class="material-icons-outlined dock-icon">${item.icon}</span><span class="dock-label">${label}</span>`;
        btn.addEventListener('dragstart', handleDragStart); btn.addEventListener('dragover', handleDragOver); btn.addEventListener('drop', handleDrop); btn.addEventListener('dragenter', handleDragEnter); btn.addEventListener('dragleave', handleDragLeave); btn.addEventListener('dragend', handleDragEnd);
        container.appendChild(btn);
    });
}

let dragSrcEl = null;
function handleDragStart(e) { this.style.opacity = '0.4'; dragSrcEl = this; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/html', this.innerHTML); }
function handleDragOver(e) { if (e.preventDefault) e.preventDefault(); e.dataTransfer.dropEffect = 'move'; return false; }
function handleDragEnter() { this.classList.add('over'); }
function handleDragLeave() { this.classList.remove('over'); }
function handleDrop(e) {
    if (e.stopPropagation) e.stopPropagation();
    if (dragSrcEl !== this) {
        const container = document.getElementById('dockContainer');
        const allItems = [...container.querySelectorAll('.dock-btn')];
        const srcIndex = allItems.indexOf(dragSrcEl);
        const targetIndex = allItems.indexOf(this);
        if(srcIndex < targetIndex) { this.after(dragSrcEl); } else { this.before(dragSrcEl); }
        saveDockOrder();
    }
    return false;
}
function handleDragEnd() { this.style.opacity = '1'; document.querySelectorAll('.dock-btn').forEach(item => item.classList.remove('over')); }

function saveDockOrder() { 
    const container = document.getElementById('dockContainer');
    const items = Array.from(container.children).map(btn => btn.dataset.itemId);
    try { localStorage.setItem('bingoDockOrder', JSON.stringify(items)); } catch (e) { console.warn('Could not save dock order', e); }
}

// --- WINDOW DRAG & RESIZE ---
const GRID_SIZE = 10;
const windows = document.querySelectorAll('.window');
let activeWindow = null;
let isResizing = false;
let startX, startY, startW, startH, startL, startT;
let dragPointer = null;                   // the one pointer (mouse, pen or finger) moving a window

// Pointer events, so a finger on a touchscreen computer moves and resizes windows like the mouse does
function startWindowGesture(e, win, resizing) {
    if (e.button > 0 || (dragPointer !== null && activeWindow)) return;   // main button only, one gesture at a time
    if (isMobileUI()) return;             // phones show the windows as fixed sheets: nothing to move
    activeWindow = win; isResizing = resizing; dragPointer = e.pointerId;
    windows.forEach(w => w.style.zIndex = 100); win.style.zIndex = 500;
    startX = e.clientX; startY = e.clientY;
    if (resizing) { startW = win.offsetWidth; startH = win.offsetHeight; }
    else { startL = win.offsetLeft; startT = win.offsetTop; }
    document.addEventListener('pointermove', onMove); document.addEventListener('pointerup', onUp); document.addEventListener('pointercancel', onUp);
}
windows.forEach(win => {
    const header = win.querySelector('.window-header');
    header.addEventListener('pointerdown', (e) => {
        if (e.target.classList.contains('close-btn')) return;
        startWindowGesture(e, win, false);
    });
    win.addEventListener('pointerdown', () => { windows.forEach(w => w.style.zIndex = 100); win.style.zIndex = 500; });

    const resizer = win.querySelector('.window-resizer');
    if (resizer) resizer.addEventListener('pointerdown', (e) => { e.stopPropagation(); startWindowGesture(e, win, true); });
});

function onMove(e) {
    if (!activeWindow || e.pointerId !== dragPointer) return;
    e.preventDefault();
    if(isResizing) {
        let newW = startW + (e.clientX - startX);
        let newH = startH + (e.clientY - startY);
        newW = Math.round(newW / GRID_SIZE) * GRID_SIZE;
        newH = Math.round(newH / GRID_SIZE) * GRID_SIZE;
        activeWindow.style.width = Math.max(200, newW) + 'px';
        activeWindow.style.height = Math.max(100, newH) + 'px';
    } else {
        let newL = startL + (e.clientX - startX);
        let newT = startT + (e.clientY - startY);
        newL = Math.max(0, Math.round(newL / GRID_SIZE) * GRID_SIZE);
        newT = Math.max(0, Math.round(newT / GRID_SIZE) * GRID_SIZE);
        activeWindow.style.left = newL + 'px';
        activeWindow.style.top = newT + 'px';
        activeWindow.style.right = 'auto';
    }
}
function onUp(e) {
    if (e && e.pointerId !== dragPointer) return;
    activeWindow = null; dragPointer = null;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
}
// Remember whether the last press was a finger: a tap leaves :hover behind, so hover tooltips are hidden then
document.addEventListener('pointerdown', (e) => document.documentElement.classList.toggle('touch-input', e.pointerType === 'touch'), { capture: true, passive: true });

function toggleDock() {
    document.body.classList.toggle('sidebar-is-open');
    setTimeout(() => { if (map) map.resize(); }, 280);
}
function toggleWindow(id) {
    if (isMobileUI()) { const open = document.getElementById(id).style.display !== 'none'; mobileSetTab(open ? 'map' : id); return; }
    const win = document.getElementById(id); const btn = document.querySelector(`.dock-btn[data-item-id="${id}"]`);
    if (win.style.display === 'none') { win.style.display = 'flex'; windows.forEach(w => w.style.zIndex = 100); win.style.zIndex = 500; if(btn) btn.classList.add('active'); growFrom(win, btn); } 
    else { win.style.display = 'none'; if(btn) btn.classList.remove('active'); }
}
function closeWindow(id) {
    if (isMobileUI()) { mobileSetTab('map'); return; }
    const win = document.getElementById(id); const btn = document.querySelector(`.dock-btn[data-item-id="${id}"]`);
    win.style.display = 'none'; if(btn) btn.classList.remove('active');
}
function resetPositions() {
    ensureInitialPositions();
}

function toggleFullscreen() { if (!document.fullscreenElement) { document.documentElement.requestFullscreen(); } else { if (document.exitFullscreen) { document.exitFullscreen(); } } }
function toggleSoundSetting(type, isEnabled) { soundConfig[type] = isEnabled; }
function updateApSpeed() { if(autopilotInterval) { toggleAutopilot(); toggleAutopilot(); } }
function toggleAutopilot() {
    const btn = document.getElementById('fab-auto'); 
    const speedInput = document.getElementById('apSpeed');
    let speed = parseInt(speedInput.value); if(speed < 1) speed = 1;
    if(autopilotInterval) { 
        clearInterval(autopilotInterval); autopilotInterval = null; 
        btn.classList.remove('active'); 
    } else { 
        drawNumber(); autopilotInterval = setInterval(drawNumber, speed * 1000); 
        btn.classList.add('active'); 
    }
}

function updateStats() {
    if(!startTime) return;
    const now = new Date(); const diff = Math.floor((now - startTime) / 1000);
    const m = Math.floor(diff / 60).toString().padStart(2,'0'); const s = (diff % 60).toString().padStart(2,'0');
    document.getElementById('flightTime').innerText = `${m}:${s}`;
}

document.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    if (e.key === 'Escape' && document.body.classList.contains('manual-open')) { closeManual(); return; }   // also from the search field
    if (document.querySelector('#gameSetup.open')) { if (e.key === 'Escape') closeEvening(); return; }   // the evening's steps are open: no shortcuts
    if(tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return; // FIX: also ignore SELECT/TEXTAREA
    if(e.key === ' ' && tag === 'BUTTON') return; 

    if (document.body.classList.contains('manual-open')) { const k = e.key.toLowerCase(); if (k === 'escape' || k === 'h') closeManual(); return; }
    switch(e.key.toLowerCase()) {
        case 'h': openManual(); break;
        case ' ': e.preventDefault(); drawNumber(); break;
        case 'b': e.preventDefault(); bankoCalled(); break;   // no 'b' in the field it focuses
        case 'a': toggleAutopilot(); break;
        case 'm': toggleMute(); break;
        case 'r': confirmNewGame(); break;
        case 'p': toggleStage(); break;
        case 'o': openCallerWindow(); break;
        case 'escape': if (document.body.classList.contains('stage-open')) toggleStage(false); break;
        case 'l': resetPositions(); break;
        case 'f': toggleFullscreen(); break;
    }
});


// setting: the switch under Settings → Sound that this sound follows. A season swaps the draw sound and the
// Banko fanfare for its own, and those still follow "Ding-dong" and "Banko fanfare".
function playSound(type, setting = type) {
    if(isMuted) return;
    if(!soundConfig[setting] || !soundConfig[type]) return;
    
    try {
        if(audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const masterGain = audioCtx.createGain();
        masterGain.gain.value = masterVolume;
        masterGain.connect(audioCtx.destination);

        if (type === 'tick') {
            const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
            osc.connect(gain); gain.connect(masterGain);
            osc.type = 'square'; osc.frequency.setValueAtTime(600, now);
            gain.gain.setValueAtTime(0.05, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            osc.start(now); osc.stop(now + 0.05);

        } else if (type === 'chime') {
            const o1 = audioCtx.createOscillator(); const g1 = audioCtx.createGain();
            o1.connect(g1); g1.connect(masterGain);
            o1.type = 'sine'; o1.frequency.setValueAtTime(600, now);
            g1.gain.setValueAtTime(0, now); g1.gain.linearRampToValueAtTime(0.3, now+0.05); g1.gain.exponentialRampToValueAtTime(0.001, now+1.2);
            o1.start(now); o1.stop(now+1.2);
            const o2 = audioCtx.createOscillator(); const g2 = audioCtx.createGain();
            o2.connect(g2); g2.connect(masterGain);
            o2.type = 'sine'; o2.frequency.setValueAtTime(450, now+0.6);
            g2.gain.setValueAtTime(0, now+0.6); g2.gain.linearRampToValueAtTime(0.3, now+0.65); g2.gain.exponentialRampToValueAtTime(0.001, now+2.0);
            o2.start(now+0.6); o2.stop(now+2.0);
        } else if (type === 'jingle') {
            // sleigh bells: short bright metallic hits in a shake rhythm + a soft two-note bell
            const hit = (t, f, v) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'triangle';
                o.frequency.setValueAtTime(f, t); o.connect(g); g.connect(masterGain);
                g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16); o.start(t); o.stop(t + 0.18); };
            [0, 0.07, 0.14, 0.28, 0.35, 0.42].forEach((d, i) => { hit(now + d, 2600 + (i % 3) * 420, 0.09); hit(now + d + 0.012, 3900 + (i % 2) * 300, 0.05); });
            [[1318.5, 0.55], [1046.5, 0.8]].forEach(([f, d]) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'sine';
                o.frequency.setValueAtTime(f, now + d); o.connect(g); g.connect(masterGain); g.gain.setValueAtTime(0, now + d);
                g.gain.linearRampToValueAtTime(0.22, now + d + 0.02); g.gain.exponentialRampToValueAtTime(0.001, now + d + 1.2); o.start(now + d); o.stop(now + d + 1.25); });
        } else if (type === 'gadss-caution' || type === 'gadss-warning') {
            const warn = type === 'gadss-warning', notes = warn ? [[784, 0], [587, 0.2]] : [[740, 0], [988, 0.18]];
            notes.forEach(([f, t]) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(masterGain);
                g.gain.setValueAtTime(0, now + t); g.gain.linearRampToValueAtTime(0.07, now + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, now + t + 0.35); o.start(now + t); o.stop(now + t + 0.36); });
        } else if (type === 'pop') {
            // firework / balloon pop: filtered noise burst + a little crackle
            const len = 0.35, buf = audioCtx.createBuffer(1, audioCtx.sampleRate * len, audioCtx.sampleRate), d = buf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
            const src = audioCtx.createBufferSource(), f = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
            f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.8; src.buffer = buf; src.connect(f); f.connect(g); g.connect(masterGain); g.gain.value = 0.9; src.start(now);
            [0.18, 0.24, 0.31, 0.36].forEach(t => { const o = audioCtx.createOscillator(), gg = audioCtx.createGain(); o.type = 'square'; o.frequency.value = 3000 + Math.random() * 2500;
                o.connect(gg); gg.connect(masterGain); gg.gain.setValueAtTime(0.04, now + t); gg.gain.exponentialRampToValueAtTime(0.0005, now + t + 0.03); o.start(now + t); o.stop(now + t + 0.04); });
        } else if (type === 'chirp') {
            [0, 0.14].forEach((t, k) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'sine';
                o.frequency.setValueAtTime(1800 + k * 300, now + t); o.frequency.exponentialRampToValueAtTime(3200 + k * 400, now + t + 0.09);
                o.connect(g); g.connect(masterGain); g.gain.setValueAtTime(0, now + t); g.gain.linearRampToValueAtTime(0.18, now + t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.12); o.start(now + t); o.stop(now + t + 0.13); });
        } else if (type === 'spooky' || type === 'spooky-fanfare') {
            const notes = type === 'spooky' ? [[220, 0, 0.9]] : [[220, 0, 0.5], [261.6, 0.45, 0.5], [311.1, 0.9, 0.5], [369.9, 1.35, 1.4]];
            notes.forEach(([f, t, len]) => { const o = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), lfo = audioCtx.createOscillator(), lg = audioCtx.createGain(), g = audioCtx.createGain();
                o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 1.5; lfo.frequency.value = 6; lg.gain.value = 6;
                lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
                const flt = audioCtx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 900;
                o.connect(flt); o2.connect(flt); flt.connect(g); g.connect(masterGain);
                g.gain.setValueAtTime(0, now + t); g.gain.linearRampToValueAtTime(0.12, now + t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, now + t + len);
                [o, o2, lfo].forEach(x => { x.start(now + t); x.stop(now + t + len + 0.05); }); });
        } else if (type === 'newyear-fanfare') {
            const notes = [[523.25, 0], [659.25, 0.15], [783.99, 0.3], [1046.5, 0.45], [783.99, 0.75], [1046.5, 0.9]];
            notes.forEach(([f, t]) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(masterGain);
                g.gain.setValueAtTime(0, now + t); g.gain.linearRampToValueAtTime(0.25, now + t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.6); o.start(now + t); o.stop(now + t + 0.65); });
            setTimeout(() => playSound('pop', 'fanfare'), 1150); setTimeout(() => playSound('pop', 'fanfare'), 1450);
        } else if (type === 'jingle-fanfare') {
            playSound('fanfare-xmas', 'fanfare');
        } else if (type === 'fanfare-xmas') {
            // "Jingle Bells" opening phrase (public-domain melody, 1857)
            const E = 659.25, G = 783.99, C = 523.25, D = 587.33, q = 0.22;
            const notes = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4]];
            let t = now;
            notes.forEach(([f, len]) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'triangle';
                o.frequency.setValueAtTime(f, t); o.connect(g); g.connect(masterGain); g.gain.setValueAtTime(0, t);
                g.gain.linearRampToValueAtTime(0.25, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + len * q + 0.25); o.start(t); o.stop(t + len * q + 0.3); t += len * q; });
        } else if (type === 'fanfare') {
            playWinFanfare(now, masterGain);
        }
    } catch(e) {
        console.warn("Audio failed", e);
    }
}

// The win sound: a short rising whoosh, a two-step brass "ta-daa" (G major, then a held C major) with a soft boom under it,
// and a sparkle of bells on top – all synthesized, through a small generated room reverb and a compressor.
let winImpulseBuf = null;
function winImpulse(A = audioCtx) {
    if (winImpulseBuf && winImpulseBuf.sampleRate === A.sampleRate) return winImpulseBuf;
    const len = Math.floor(A.sampleRate * 2), buf = A.createBuffer(2, len, A.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    return (winImpulseBuf = buf);
}
function playWinFanfare(now, out, A = audioCtx) {   // A: another context (e.g. offline) for tests
    const comp = A.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 4; comp.connect(out);
    const bus = A.createGain(); bus.gain.value = 1; bus.connect(comp);
    const verb = A.createConvolver(); verb.buffer = winImpulse(A); const wet = A.createGain(); wet.gain.value = 0.32; bus.connect(verb); verb.connect(wet); wet.connect(comp);
    const env = (g, t, peak, attack, hold, release) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack);
        g.gain.setValueAtTime(peak, t + attack + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release); };
    // whoosh: filtered noise sweeping up into the first chord
    const nb = A.createBuffer(1, Math.floor(A.sampleRate * 0.5), A.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const ns = A.createBufferSource(), bp = A.createBiquadFilter(), ng = A.createGain(); ns.buffer = nb; bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(300, now); bp.frequency.exponentialRampToValueAtTime(6000, now + 0.2);
    ns.connect(bp); bp.connect(ng); ng.connect(bus); env(ng, now, 0.14, 0.16, 0, 0.08); ns.start(now); ns.stop(now + 0.3);
    // brass: two detuned saws per note through a lowpass that opens on the attack
    const brass = (t, freqs, hold, peak) => freqs.forEach(f => [-8, 7].forEach(det => {
        const o = A.createOscillator(), lp = A.createBiquadFilter(), g = A.createGain();
        o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        lp.type = 'lowpass'; lp.Q.value = 0.8; lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(3600, t + 0.05); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.05 + hold);
        o.connect(lp); lp.connect(g); g.connect(bus); env(g, t, peak, 0.02, hold, 0.35);
        o.start(t); o.stop(t + 0.02 + hold + 0.4); }));
    const t1 = now + 0.17, t2 = now + 0.34;
    brass(t1, [392.0, 493.9, 587.3], 0.08, 0.035);                 // ta-
    brass(t2, [261.6, 523.3, 659.3, 784.0, 1046.5], 1.0, 0.036);   // daa
    // soft boom under the long chord
    const k = A.createOscillator(), kg = A.createGain(); k.type = 'sine'; k.frequency.setValueAtTime(120, t2); k.frequency.exponentialRampToValueAtTime(45, t2 + 0.4);
    k.connect(kg); kg.connect(comp); env(kg, t2, 0.45, 0.005, 0, 0.5); k.start(t2); k.stop(t2 + 0.6);
    // bells: a quick arpeggio up over the chord (a sine with a bell-like partial)
    [1046.5, 1318.5, 1568.0, 2093.0, 2637.0].forEach((f, i) => { const t = t2 + 0.1 + i * 0.07;
        [[f, 0.07], [f * 2.76, 0.018]].forEach(([fr, pk]) => { const o = A.createOscillator(), g = A.createGain(); o.type = 'sine'; o.frequency.value = fr;
            o.connect(g); g.connect(bus); env(g, t, pk, 0.004, 0, 0.9); o.start(t); o.stop(t + 1); }); });
}

function createGrid() {
    const grid = document.getElementById('grid'); grid.innerHTML = '';
    for (let i = 1; i <= maxNumber; i++) {
        const cell = document.createElement('div'); cell.className = 'grid-cell'; cell.id = 'cell-' + i; cell.textContent = i;
        cell.onclick = function() {
            if (!manualMode || isSpinning) return;              // never two numbers at once
            if (!drawnNumbers.includes(i)) {
                if (!startTime) { startTime = new Date(); statsInterval = setInterval(updateStats, 1000); }
                finalize(i);
            } else if (confirm(currentLang === 'da' ? `Fjern tallet ${i} fra spillet?` : `Remove number ${i} from the game?`)) removeNumber(i);
        };
        grid.appendChild(cell);
    }
}

// --- the BANKO celebration: a card with what was won, a confetti burst on a canvas and the win sound ---
// info (optional): { game, round, who } – shown under the word. A click anywhere closes the card at once.
const CELEBRATE_COLORS = { xmas: ['#c8102e', '#0b7a3e', '#f4c542', '#ffffff'], newyear: ['#f4c542', '#fff1b8', '#c9b6ff', '#ff9ad5'],
    easter: ['#ffc8dd', '#ffe57a', '#bde0a6', '#cdb4ff'], halloween: ['#ff7a1a', '#8b5cf6', '#ffd23f', '#3fbf3f'],
    party: ['#ff5d73', '#ffcd3c', '#4cc9f0', '#7bd389', '#b388ff'] };
const CELEBRATE_DEFAULT = ['#1e3a6e', '#6f93d6', '#30a46c', '#f4c542', '#e5484d', '#ffffff'];
function triggerConfetti(info) {
    if (autopilotInterval) {
        clearInterval(autopilotInterval); autopilotInterval = null; document.getElementById('fab-auto').classList.remove('active');
    }
    playSound(season !== 'none' ? SEASONS[season].fanfare : 'fanfare', 'fanfare');   // a season's own fanfare follows the Banko fanfare switch
    const overlay = document.getElementById('banko-overlay');
    const da = currentLang === 'da';
    const sub = info ? [info.game ? (da ? 'Spil ' : 'Game ') + info.game : '', info.round ? roundName(info.round) : '', info.who || ''].filter(Boolean).join(' · ') : '';
    const word = da ? 'BANKO!' : 'BINGO!';
    overlay.innerHTML = `<div class="bk-card"><div class="bk-rings"><i></i><i></i></div>
        <div class="banko-text" aria-label="${word}">${[...word].map((c, k) => `<span style="--k:${k}">${c}</span>`).join('')}</div>
        ${sub ? `<div class="bk-sub">${sub.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])}</div>` : ''}
        <div class="bk-hint">${da ? 'Klik for at lukke' : 'Click to close'}</div></div>`;
    overlay.classList.remove('show'); void overlay.offsetWidth;
    overlay.style.display = 'flex'; overlay.classList.add('show');
    clearTimeout(triggerConfetti.timer);
    triggerConfetti.timer = setTimeout(() => { overlay.style.display = 'none'; overlay.classList.remove('show'); }, 3200);
    if (!prefersReducedMotion()) confettiBurst(CELEBRATE_COLORS[season] || CELEBRATE_DEFAULT);
}
// Confetti on one canvas: two cannons from the lower corners and a pop from the middle; paper strips that flip as they fall
function confettiBurst(colors) {
    let cv = document.getElementById('confetti-canvas');
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'confetti-canvas'; document.body.appendChild(cv); }
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.display = 'block';
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = W < 700 ? 110 : 190, parts = cv._parts = [];
    const add = (x, y, ang, spread, speed, count) => { for (let i = 0; i < count; i++) {
        const a = ang + (Math.random() - 0.5) * spread, v = speed * (0.55 + Math.random() * 0.6);
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 6, h: 10 + Math.random() * 10, r: Math.random() * 6.28,
            vr: (Math.random() - 0.5) * 0.35, flip: Math.random() * 6.28, vf: 0.08 + Math.random() * 0.18, c: colors[i % colors.length], round: Math.random() < 0.25, life: 0 }); } };
    const sp = Math.min(W, H) * 0.034;
    add(0, H, -Math.PI / 3, 0.7, sp * 1.15, n * 0.4);                 // lower left, up and right
    add(W, H, -Math.PI * 2 / 3, 0.7, sp * 1.15, n * 0.4);             // lower right, up and left
    add(W / 2, H * 0.42, -Math.PI / 2, Math.PI * 2, sp * 0.7, n * 0.2); // a pop around the word
    cancelAnimationFrame(cv._raf);
    const t0 = performance.now(); let last = t0;
    const step = now => {
        const dt = Math.min(2.5, (now - last) / 16.7); last = now;
        ctx.clearRect(0, 0, W, H);
        let alive = 0;
        for (const p of parts) {
            p.life += dt; p.vx *= Math.pow(0.985, dt); p.vy = p.vy * Math.pow(0.985, dt) + 0.32 * dt;
            p.x += p.vx * dt + Math.sin((p.life + p.flip) * 0.08) * 0.6; p.y += p.vy * dt; p.r += p.vr * dt; p.flip += p.vf * dt;
            if (p.y > H + 30) continue;
            alive++;
            const fade = Math.max(0, Math.min(1, (260 - p.life) / 40));
            ctx.save(); ctx.globalAlpha = fade; ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.cos(p.flip));
            ctx.fillStyle = p.c;
            if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w * 0.45, 0, 6.28); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
        }
        if (alive && now - t0 < 6000) cv._raf = requestAnimationFrame(step);
        else { ctx.clearRect(0, 0, W, H); cv.style.display = 'none'; }
    };
    cv._raf = requestAnimationFrame(step);
}
