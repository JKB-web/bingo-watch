// Bingo Watch – flyalong-3d.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// FLY ALONG 3D: a small WebGL renderer drawn on its own transparent canvas on top of the map while flying along.
// It draws the aircraft as a real 3D model (built here from simple shapes: a shape per category, adjusted to each type),
// the clouds around it, contrails at cruise and the navigation lights. The map underneath is MapLibre, with the
// camera placed exactly where this renderer's camera is, so the two line up.
//
// Frame used everywhere below: metres, origin in the aircraft's centre, x = right, y = forward (the camera's
// heading), z = up. The aircraft's own yaw/pitch/bank are applied on top of that frame.
// =====================================================================
const FA3D = (() => {
    // ---------- tiny matrix helpers (column-major, like WebGL) ----------
    const M4 = {
        mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
        persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
        lookAt(e, c, u) {
            let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
            let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
            const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
            return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
        },
        rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
        rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
        rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
        trans(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); },
        apply(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; }
    };

    // ---------- aircraft shapes per category (metres; roughly the real types) ----------
    // L length, R fuselage radius, span, wing root/tip chord, sweep (deg), dihedral (deg), wing height (fraction of R, + = high wing),
    // engines: list of [spanFraction] under the wing, or 'rear' for engines on the tail; T-tail; fin height; winglets
    const SHAPES = {
        narrow: { L: 38, R: 2.0, span: 35, root: 6.4, tip: 1.6, sweep: 26, dih: 5, wz: -0.55, eng: [0.34], er: 1.05, el: 4.6, fin: 6.2, stab: 12.4, tt: false, winglet: 1.8 },
        wide:   { L: 62, R: 2.95, span: 60, root: 11, tip: 2.4, sweep: 31, dih: 6, wz: -0.55, eng: [0.32], er: 1.75, el: 7.2, fin: 9.6, stab: 20, tt: false, winglet: 0, tipKind: 'raked' },
        quad:   { L: 70, R: 3.3, span: 66, root: 13, tip: 3.2, sweep: 33, dih: 5, wz: -0.55, eng: [0.3, 0.6], er: 1.45, el: 6.6, fin: 11, stab: 22, tt: false, winglet: 2.6 },
        rj:     { L: 34, R: 1.55, span: 27, root: 4.8, tip: 1.3, sweep: 26, dih: 4, wz: -0.6, eng: 'rear', er: 0.85, el: 4.4, fin: 5.2, stab: 9, tt: true, winglet: 1.4 },
        biz:    { L: 29, R: 1.3, span: 28, root: 4.6, tip: 1.2, sweep: 30, dih: 3, wz: -0.6, eng: 'rear', er: 0.75, el: 4.2, fin: 4.6, stab: 9, tt: true, winglet: 1.6 },
        prop:   { L: 27, R: 1.4, span: 27, root: 2.6, tip: 1.5, sweep: 2, dih: 1, wz: 0.95, eng: [0.3], er: 0.62, el: 5.2, fin: 5.4, stab: 7.4, tt: true, winglet: 0, prop: true }
    };
    // ---------- the individual types (ICAO code) on top of their category: real size and the parts you can tell them apart by ----------
    // base: another category's shape (Embraer E-jets are built like small airliners, not like the CRJ); hump: 747 upper deck (fraction of L);
    // deck2: A380 double deck; tipKind: fence | blended | sharklet | split (737 MAX) | winglet | raked | none; flat: 737 flattened engine intakes;
    // nose: nose length (fraction of L) and roundness; bogie3: 6-wheel main gear (777); gearNac: main gear in the engine nacelles (Dash 8);
    // sponson: main gear in fairings on the fuselage (ATR); winBig: big oval windows (787, business jets); doors: passenger doors per side.
    const TYPES = {
        A320: { L: 37.6, R: 1.98, span: 34.1, tipKind: 'fence', winglet: 1.0, er: 1.0, el: 4.4, nose: [0.13, 2.3] },
        A321: { L: 44.5, R: 1.98, span: 34.1, tipKind: 'fence', winglet: 1.0, er: 1.0, el: 4.4, nose: [0.13, 2.3], doors: 4 },
        A20N: { L: 37.6, R: 1.98, span: 35.8, tipKind: 'sharklet', winglet: 2.4, er: 1.12, el: 5.0, nose: [0.13, 2.3] },
        B738: { L: 39.5, R: 1.88, span: 35.8, tipKind: 'blended', winglet: 2.5, er: 0.92, el: 4.0, flat: 0.8, nose: [0.15, 1.9] },
        B38M: { L: 39.5, R: 1.88, span: 35.9, tipKind: 'split', winglet: 2.6, er: 1.05, el: 4.7, flat: 0.88, nose: [0.15, 1.9] },
        E190: { base: 'narrow', L: 36.2, R: 1.5, span: 28.7, root: 5.2, tip: 1.3, sweep: 24, er: 0.82, el: 3.6, fin: 6.0, stab: 10, tipKind: 'blended', winglet: 1.5, nose: [0.14, 2.0] },
        E75L: { base: 'narrow', L: 31.7, R: 1.5, span: 26.0, root: 4.9, tip: 1.2, sweep: 24, er: 0.78, el: 3.4, fin: 5.8, stab: 9.6, tipKind: 'blended', winglet: 1.4, nose: [0.15, 2.0] },
        CRJ9: { L: 36.2, R: 1.35, span: 24.9, er: 0.8, el: 4.2, tipKind: 'blended', winglet: 1.2, nose: [0.15, 1.8] },
        GLEX: { L: 30.3, R: 1.35, span: 28.7, winBig: true, tipKind: 'blended', winglet: 1.4, nose: [0.2, 1.7] },
        GLF6: { L: 30.4, R: 1.3, span: 30.4, winBig: true, tipKind: 'blended', winglet: 1.5, nose: [0.2, 1.6] },
        C68A: { L: 18.9, R: 0.98, span: 22.1, root: 3.6, tip: 1.0, er: 0.6, el: 3.2, fin: 3.8, stab: 7, winBig: true, tipKind: 'blended', winglet: 1.0, nose: [0.22, 1.6] },
        AT76: { L: 27.2, R: 1.4, span: 27.1, sponson: true, nose: [0.1, 2.4] },
        AT45: { L: 22.7, R: 1.4, span: 24.6, sponson: true, nose: [0.11, 2.4] },
        DH8D: { L: 32.8, R: 1.35, span: 28.4, er: 0.75, el: 7.0, gearNac: true, nose: [0.12, 2.0] },
        B789: { L: 62.8, R: 2.9, span: 60.1, tipKind: 'raked', er: 1.8, el: 7.4, winBig: true, nose: [0.11, 1.9] },
        A359: { L: 66.8, R: 2.98, span: 64.75, tipKind: 'sharklet', winglet: 3.2, er: 1.75, el: 7.0, nose: [0.11, 2.0] },
        B77W: { L: 73.9, R: 3.1, span: 64.8, tipKind: 'raked', er: 2.05, el: 8.0, bogie3: true, nose: [0.1, 2.1] },
        A333: { L: 63.7, R: 2.82, span: 60.3, tipKind: 'winglet', winglet: 2.7, er: 1.55, el: 6.6, nose: [0.11, 2.2] },
        B77L: { L: 63.7, R: 3.1, span: 64.8, tipKind: 'raked', er: 2.0, el: 7.8, bogie3: true, nose: [0.11, 2.1] },
        B763: { L: 54.9, R: 2.52, span: 47.6, root: 9.0, tip: 2.2, sweep: 31.5, tipKind: 'none', er: 1.45, el: 6.0, fin: 9.2, stab: 18.6, nose: [0.12, 2.0] },
        A332: { L: 58.8, R: 2.82, span: 60.3, tipKind: 'winglet', winglet: 2.7, er: 1.55, el: 6.6, nose: [0.12, 2.2] },
        A388: { L: 72.7, R: 3.55, span: 79.8, root: 17.5, tip: 4.0, sweep: 33.5, deck2: true, tipKind: 'fence', winglet: 1.8, eng: [0.28, 0.56], er: 1.55, el: 7.0, fin: 14.2, stab: 30.4, nose: [0.1, 2.6], doors: 5 },
        B748: { L: 76.3, R: 3.25, span: 68.4, hump: 0.3, tipKind: 'raked', er: 1.5, el: 6.8, nose: [0.12, 2.1], doors: 5 },
        B744: { L: 70.7, R: 3.25, span: 64.4, hump: 0.25, tipKind: 'winglet', winglet: 1.9, er: 1.45, el: 6.6, nose: [0.12, 2.1], doors: 5 },
        B748F: { L: 76.3, R: 3.25, span: 68.4, hump: 0.15, tipKind: 'raked', er: 1.5, el: 6.8, nose: [0.12, 2.1] },
        B744F: { L: 70.7, R: 3.25, span: 64.4, hump: 0.15, tipKind: 'winglet', winglet: 1.9, er: 1.45, el: 6.6, nose: [0.12, 2.1] }
    };
    // Main-deck cargo door of the freighter versions (left side): [distance of its centre from the nose as a share of the length,
    // width in metres, nose door]. The 777F has it behind the wing, the 767F and A330F in front; the 747F also opens its nose.
    const CARGO_DOOR = { B77L: [0.7, 3.7], B763: [0.2, 3.4], A332: [0.21, 3.6], B748: [0.72, 3.4, 1], B744: [0.72, 3.4, 1] };
    // Shape for a model key: 'cat' or 'cat:CODE' (a freighter's code may end in F). Wing, fin and tail grow with the type's size.
    const shapeCache = {};
    function shapeOf(key) {
        if (shapeCache[key]) return shapeCache[key];
        const [cat0, code0] = String(key || 'narrow').split(':'), cat = SHAPES[cat0] ? cat0 : 'narrow';
        const T = TYPES[code0] || TYPES[(code0 || '').replace(/F$/, '')] || {};
        const B = SHAPES[T.base || cat], S = { ...B, cat, code: code0 || '' };
        const ks = (T.span || B.span) / B.span, kl = (T.L || B.L) / B.L;
        if (T.span) { S.root = B.root * ks; S.tip = B.tip * ks; S.stab = B.stab * ks; }
        if (T.L) S.fin = B.fin * kl;
        Object.assign(S, T); delete S.base;
        return (shapeCache[key] = S);
    }

    // Parts (used by the shader to colour the model)
    const P_BODY = 0, P_WING = 1, P_FIN = 2, P_ENG = 3, P_DARK = 4, P_STAB = 5, P_METAL = 6, P_STRUT = 7, P_FLAP = 8, P_WHEEL = 9;
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

    function buildMesh(key) {
        const S = shapeOf(key), cat = S.cat, pos = [], nrm = [], aux = [], idx = [];
        // Loft a list of closed rings (each the same number of points) into a smooth surface; caps close the ends.
        function loft(rings, part, auxOf, capStart, capEnd) {
            const base = pos.length / 3, n = rings[0].length, startIdx = idx.length;
            rings.forEach((ring, ri) => ring.forEach((p, k) => { pos.push(p[0], p[1], p[2]); nrm.push(0, 0, 0); const a = auxOf ? auxOf(ri, k, p) : [0, 0]; aux.push(a.length === 3 ? a[0] : part, a[a.length - 2], a[a.length - 1]); }));
            for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < n; k++) {
                const a = base + r * n + k, b = base + r * n + (k + 1) % n, c = base + (r + 1) * n + k, d = base + (r + 1) * n + (k + 1) % n;
                idx.push(a, c, b, b, c, d);
            }
            const cap = (ring, ri, flip) => {
                const ctr = [0, 0, 0]; ring.forEach(p => { ctr[0] += p[0] / n; ctr[1] += p[1] / n; ctr[2] += p[2] / n; });
                const ci = pos.length / 3; pos.push(...ctr); nrm.push(0, 0, 0); const a = auxOf ? auxOf(ri, -1, ctr) : [0, 0]; aux.push(a.length === 3 ? a[0] : part, a[a.length - 2], a[a.length - 1]);
                for (let k = 0; k < n; k++) { const u = base + ri * n + k, v = base + ri * n + (k + 1) % n; if (flip) idx.push(ci, v, u); else idx.push(ci, u, v); }
            };
            if (capStart) cap(rings[0], 0, false);
            if (capEnd) cap(rings[rings.length - 1], rings.length - 1, true);
            // smooth normals for this part only
            for (let i = startIdx; i < idx.length; i += 3) {
                const ia = idx[i] * 3, ib = idx[i + 1] * 3, ic = idx[i + 2] * 3;
                const ux = pos[ib] - pos[ia], uy = pos[ib + 1] - pos[ia + 1], uz = pos[ib + 2] - pos[ia + 2];
                const vx = pos[ic] - pos[ia], vy = pos[ic + 1] - pos[ia + 1], vz = pos[ic + 2] - pos[ia + 2];
                const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
                [ia, ib, ic].forEach(j => { nrm[j] += nx; nrm[j + 1] += ny; nrm[j + 2] += nz; });
            }
        }
        const ring = (cx, cy, cz, rx, rz, n, from) => Array.from({ length: n }, (_, k) => { const a = (from || 0) + k / n * Math.PI * 2; return [cx + Math.sin(a) * rx, cy, cz + Math.cos(a) * rz]; });
        const bump = u => Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, u)))), 0.55);   // 0 at both ends, round in between

        // --- fuselage: tail cone rises, rounded nose; 747 hump and A380 upper deck raise the top half ---
        const L = S.L, R = S.R, NR = 28, fus = [], ts = [];
        const [noseF, noseP] = S.nose || [0.14, 2.2], NOSE_DROOP = S.prop ? 0.3 : 0.36;
        for (let i = 0; i <= 40; i++) { const u = i / 40; ts.push(u < 0.5 ? 0.5 * Math.pow(u * 2, 1.25) : 1 - 0.5 * Math.pow((1 - u) * 2, 1.6)); }
        const bodyAt = t => {               // t: 0 = tail, 1 = nose
            let r = R, zc = 0, top = 1;
            if (t < 0.24) { const s = t / 0.24, e = s * s * (3 - 2 * s); r = R * (0.16 + 0.84 * e); zc = R * 0.62 * (1 - e); }
            // nose: the underside stays fairly flat while the top slopes down to a radome below the centre line (a real airliner nose)
            if (t > 1 - noseF) { const s = (t - 1 + noseF) / noseF; r = R * Math.sqrt(Math.max(0, 1 - Math.pow(s, noseP))); zc = -(R - r) * NOSE_DROOP; }
            if (S.hump) top = 1 + 0.42 * sm(1 - S.hump - 0.07, 1 - S.hump, t) * (1 - 0.85 * sm(0.94, 1, t));
            if (S.deck2) top = 1 + 0.3 * sm(0.05, 0.3, t) * (1 - 0.6 * sm(0.92, 1, t));
            return { r: Math.max(r, 0.02), zc, top };
        };
        const bodyRing = (y, b) => Array.from({ length: NR }, (_, k) => { const a = k / NR * Math.PI * 2, c = Math.cos(a); return [Math.sin(a) * b.r, y, b.zc + c * b.r * 1.04 * (c > 0 ? b.top : 1)]; });
        ts.forEach(t => fus.push(bodyRing(-L / 2 + t * L, bodyAt(t))));
        loft(fus, P_BODY, (ri, k, p) => [p[1], k < 0 ? 0 : (() => { let a = k / NR * Math.PI * 2; if (a > Math.PI) a -= Math.PI * 2; return a; })()], true, true);
        loft([ring(0, -L / 2 - 0.02, bodyAt(0).zc, R * 0.13, R * 0.13, 10), ring(0, -L / 2 - 0.35, bodyAt(0).zc, R * 0.09, R * 0.09, 10)], P_METAL, null, false, true);   // APU exhaust

        // --- airfoil helper: a closed ring around a chord, thickness along dir ---
        const NA = 18;
        const foil = (le, chord, tc, thickDir) => {
            const pts = [];
            for (let k = 0; k < NA; k++) {
                const th = k / NA * Math.PI * 2, u = (1 - Math.cos(th)) / 2, upper = th <= Math.PI;
                const t = 5 * tc * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) * chord * (upper ? 1 : 0.7);
                const s = upper ? 1 : -1;
                pts.push([le[0] + thickDir[0] * t * s, le[1] - u * chord, le[2] + thickDir[2] * t * s]);
            }
            return pts;
        };
        // --- wings (both sides) with the type's wingtip ---
        const half = S.span / 2, wz = R * S.wz, x0 = R * 0.7, tanS = Math.tan(S.sweep * Math.PI / 180), tanD = Math.tan(S.dih * Math.PI / 180);
        const yRootLE = L * (S.prop ? 0.1 : 0.06) + S.root * 0.5;
        const tipK = S.tipKind || (S.winglet ? 'blended' : 'none'), raked = tipK === 'raked';
        // the wing stops short by whatever the tip adds outward, so the overall span matches the real type
        const tipOut = { sharklet: 0.5, winglet: 0.26, blended: 0.32, split: 0.32 }[tipK] * (S.winglet || 0) || (tipK === 'fence' ? 0.12 : 0);
        const wingEnd = raked ? half - S.span * 0.035 : half - tipOut;   // raked tips add the last few metres
        const wingSec = s => { const x = x0 + s * (wingEnd - x0); return { x, le: yRootLE - (x - x0) * tanS, z: wz + (x - x0) * tanD, c: S.root + (S.tip - S.root) * Math.pow(s, 0.85), tc: 0.13 - 0.04 * s }; };
        const wt = wingSec(1), h = S.winglet || 0, deg = Math.PI / 180;
        let tipPt = [wt.x + 0.3, wt.le - wt.c * 0.5, wt.z];
        [1, -1].forEach(side => {
            const rings = [];
            for (let i = 0; i <= 8; i++) { const w = wingSec(i / 8); rings.push(foil([side * w.x, w.le, w.z], w.c, w.tc, [0, 0, 1])); }
            if (raked) {                                  // the tip sweeps back sharply and gets thin (787, 777, 747-8)
                const ext = half - wt.x;
                [[0.5, 0.55, 0.3], [1, 0.22, 0.75]].forEach(([f, cf, back]) => rings.push(foil([side * (wt.x + ext * f), wt.le - wt.c * back, wt.z + ext * f * tanD], wt.c * cf, 0.08, [0, 0, 1])));
                tipPt = [half + 0.1, wt.le - wt.c * 0.85, wt.z + (half - wt.x) * tanD];
            } else if (h && (tipK === 'blended' || tipK === 'sharklet' || tipK === 'split' || tipK === 'winglet')) {
                // the wing curves up into the winglet: [outward (× height), up (× height), thickness direction (deg), chord, back]
                const prof = tipK === 'sharklet' ? [[0.22, 0.1, 30, 0.72, 0.12], [0.42, 0.38, 62, 0.55, 0.3], [0.5, 1, 82, 0.28, 0.75]]
                    : tipK === 'winglet' ? [[0.08, 0.08, 40, 0.68, 0.1], [0.14, 0.3, 72, 0.6, 0.22], [0.26, 1, 80, 0.32, 0.6]]
                        : [[0.14, 0.12, 38, 0.7, 0.12], [0.25, 0.42, 66, 0.52, 0.32], [0.32, 1, 84, 0.3, 0.7]];
                prof.forEach(([xo, zf, th, cf, back]) => rings.push(foil([side * (wt.x + xo * h), wt.le - wt.c * back, wt.z + zf * h], wt.c * cf, 0.09, [side * Math.sin(th * deg), 0, Math.cos(th * deg)])));
                tipPt = [wt.x + 0.32 * h + 0.2, wt.le - wt.c * 0.7, wt.z + h];
            }
            // chord position and span (+ upper / - lower surface) for the panel lines the shader draws (slats, spoilers, ailerons)
            loft(rings, P_WING, (ri, k) => k < 0 ? [0, 0] : [(1 - Math.cos(k / NA * Math.PI * 2)) / 2, (ri / 8 + 0.001) * (k <= NA / 2 ? 1 : -1)], true, true);
            if (tipK === 'split' && h) loft([foil([side * (wt.x + 0.1), wt.le - wt.c * 0.15, wt.z - 0.05], wt.c * 0.6, 0.08, [1, 0, 0]),
                foil([side * (wt.x + 0.2 * h), wt.le - wt.c * 0.55, wt.z - h * 0.42], wt.c * 0.22, 0.06, [1, 0, 0])], P_WING, null, true, true);   // MAX: lower blade
            if (tipK === 'fence' && h) loft([foil([side * (wt.x + 0.12), wt.le + 0.1, wt.z - h * 0.5], wt.c * 0.7, 0.07, [1, 0, 0]),
                foil([side * (wt.x + 0.12), wt.le - wt.c * 0.15, wt.z], wt.c * 0.85, 0.07, [1, 0, 0]),
                foil([side * (wt.x + 0.12), wt.le - wt.c * 0.55, wt.z + h], wt.c * 0.3, 0.06, [1, 0, 0])], P_WING, null, true, true);           // A320/A380: tip fence
        });
        if (tipK === 'fence') tipPt = [wt.x + 0.3, wt.le - wt.c * 0.5, wt.z];
        // --- wing-to-body fairing under the wing root; high wings (ATR, Dash 8) get one on top instead ---
        {
            const y0 = yRootLE + S.root * 0.3, y1 = yRootLE - S.root * 1.2, high = S.wz > 0, rings = [];
            for (let i = 0; i <= 8; i++) {
                const u = i / 8, b = bump(u) * 0.92 + 0.08, y = y0 + (y1 - y0) * u;
                rings.push(high ? ring(0, y, R * 0.8, R * 0.62 * b, R * 0.38 * b, 16) : ring(0, y, -R * 0.5, R * 0.86 * b, R * 0.62 * b, 16));
            }
            if (!(cat === 'biz' && !high)) loft(rings, P_BODY, (ri, k, p) => [p[1], high ? 0 : Math.PI], true, true);
        }
        // --- ATR: main gear fairings (sponsons) low on the fuselage ---
        const mainY = yRootLE - S.root * (S.prop ? 0.55 : 0.68);
        if (S.sponson) [1, -1].forEach(side => {
            const rings = []; for (let i = 0; i <= 6; i++) { const u = i / 6, b = bump(u) * 0.9 + 0.1; rings.push(ring(side * R * 0.72, mainY + 2.6 - 5.2 * u, -R * 0.62, R * 0.5 * b, R * 0.48 * b, 14)); }
            loft(rings, P_BODY, () => [0, 1.95], true, true);
        });
        // --- horizontal stabiliser and fin (with a fillet where the fin meets the body) ---
        const tailY = -L / 2 + L * 0.08;
        const finRoot = bodyAt(0.1), finZ0 = finRoot.zc + finRoot.r * 0.85, finC = S.fin * 1.05, finSweep = Math.tan(38 * Math.PI / 180);
        const finRings = [];
        for (let i = 0; i <= 4; i++) { const f = i / 4, z = finZ0 + f * S.fin; finRings.push(foil([0, tailY + finC - f * S.fin * finSweep * 0.5 + 0.4, z], finC * (1 - 0.55 * f), 0.11, [1, 0, 0])); }
        loft(finRings, P_FIN, null, true, true);
        loft([foil([0, tailY + finC * 1.55, finZ0 - 0.15], finC * 0.6, 0.06, [1, 0, 0]), foil([0, tailY + finC * 1.05 + 0.4, finZ0 + S.fin * 0.12], finC * 0.12, 0.08, [1, 0, 0])], P_FIN, null, true, true);   // dorsal fillet
        const stabZ = S.tt ? finZ0 + S.fin * 0.98 : finRoot.zc + 0.1, stabY = S.tt ? tailY + finC - S.fin * finSweep * 0.5 - 0.1 : tailY + finC * 0.7;
        [1, -1].forEach(side => {
            const rings = [];
            for (let i = 0; i <= 3; i++) { const f = i / 3, x = (S.tt ? 0.1 : finRoot.r * 0.6) + f * (S.stab / 2); rings.push(foil([side * x, stabY - f * S.stab * 0.32, stabZ + f * 0.4], S.root * 0.42 * (1 - 0.5 * f), 0.1, [0, 0, 1])); }
            loft(rings, P_STAB, null, true, true);
        });
        // --- engines: nacelle with a metal lip, fan and spinner, exhaust cone; 737 intakes are flattened underneath ---
        const flat = S.flat || 1;
        const nacelle = (cx, cy, cz, r, l, withPylon) => {
            const prof = [[0.04, 0.97], [0.18, 1], [0.6, 0.93], [0.9, 0.72], [1, 0.6]];
            const nr = (f, k) => { const rz = r * k * flat; return ring(cx, cy - f * l, cz + (r * k - rz) * 0.6, r * k, rz, 20); };
            loft([nr(0, 0.82), nr(0.04, 0.97)], P_METAL, null, false, false);                     // intake lip
            loft(prof.map(([f, k]) => nr(f, k)), P_ENG, null, false, false);
            loft([nr(0, 0.8).map(p => [p[0], cy + 0.02, p[2]]), ring(cx, cy - 0.5, cz, r * 0.7, r * 0.7 * flat, 20), ring(cx, cy - 0.6, cz, 0.05, 0.05, 20)], P_DARK, null, true, false);   // fan
            loft([ring(cx, cy - 0.12, cz, r * 0.26, r * 0.26, 12), ring(cx, cy + 0.05, cz, r * 0.12, r * 0.12, 12), ring(cx, cy + 0.12, cz, 0.02, 0.02, 12)], P_METAL, null, true, false);   // spinner
            loft([ring(cx, cy - l, cz, r * 0.5, r * 0.5, 16), ring(cx, cy - l - r * 0.9, cz, 0.05, 0.05, 16)], P_METAL, null, false, false);       // exhaust cone
            if (withPylon && withPylon.v) {          // vertical pylon up to the wing
                loft([cz + r * 0.6, withPylon.v].map(z => foil([cx, cy - l * 0.1, z], l * 0.72, 0.18, [1, 0, 0])), P_METAL, null, true, true);
            } else if (withPylon && withPylon.h) {   // horizontal pylon in to the fuselage
                loft([cx - Math.sign(cx) * r * 0.6, withPylon.h].map(x => foil([x, cy - l * 0.2, cz], l * 0.6, 0.2, [0, 0, 1])), P_METAL, null, true, true);
            }
        };
        const engines = [];
        if (S.eng === 'rear') {
            const t = 0.2, b = bodyAt(t), y = -L / 2 + L * 0.27;
            [1, -1].forEach(side => { const cx = side * (b.r + S.er * 1.35), cz = b.zc + b.r * 0.35; nacelle(cx, y, cz, S.er, S.el, { h: side * b.r * 0.6 }); engines.push([cx, y - S.el, cz]); });
        } else {
            S.eng.forEach(f => [1, -1].forEach(side => {
                const w = wingSec(f), cx = side * w.x, high = S.wz > 0;
                const cz = high ? w.z - S.er * 0.15 : w.z - S.er * 1.25, cy = w.le + (high ? S.el * 0.55 : S.el * 0.62);
                nacelle(cx, cy, cz, S.er, S.el, high ? null : { v: w.z });
                engines.push([cx, cy - S.el, cz]);
                if (S.prop) loft([ring(cx, cy + 0.7, cz, 0.05, 0.05, 14), ring(cx, cy + 0.25, cz, S.er * 0.42, S.er * 0.42, 14), ring(cx, cy, cz, S.er * 0.55, S.er * 0.55, 14)], P_METAL, null, true, false);
            }));
        }
        // --- flap track fairings under the trailing edge (airliners) ---
        const ftf = cat === 'biz' || S.prop ? [] : cat === 'wide' || cat === 'quad' ? [0.22, 0.4, 0.58, 0.74] : [0.3, 0.5, 0.68];
        ftf.forEach(s => [1, -1].forEach(side => {
            const w = wingSec(s), k = S.root / 6.4, ya = w.le - w.c * 0.5, yb = w.le - w.c * 1.16, rings = [];
            for (let i = 0; i <= 5; i++) { const u = i / 5, b = Math.max(0.06, Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.6)); rings.push(ring(side * w.x, ya + (yb - ya) * u, w.z - 0.16 * k - 0.08 * k * u, 0.2 * k * b, 0.24 * k * b, 10)); }
            loft(rings, P_WING, null, true, true);
        }));
        // --- flaps: plates hinged at the trailing edge; the shader slides them out (Fowler) and turns them down ---
        [1, -1].forEach(side => {
            const rings = [], meta = [], s0 = S.prop ? 0.1 : 0.08, s1 = S.prop ? 0.78 : 0.62;
            for (let i = 0; i <= 4; i++) {
                const w = wingSec(s0 + (s1 - s0) * i / 4), fc = w.c * 0.3, hy = w.le - w.c * 0.96, hz = w.z - 0.02;
                rings.push(foil([side * w.x, hy, hz], fc, 0.07, [0, 0, 1])); meta.push([P_FLAP + fc * 0.01, hy, hz]);
            }
            loft(rings, P_FLAP, ri => meta[ri], true, true);
        });
        // --- landing gear (drawn last so it can be left out when retracted); the shader folds it up towards its top ---
        const gearIdx = idx.length;
        const G = { narrow: [1.55, 0.58], wide: [2.1, 0.66], quad: [2.4, 0.66], rj: [1.15, 0.48], biz: [0.95, 0.4], prop: [0.95, 0.45] }[cat] || [1.5, 0.55];
        const lowEng = S.eng === 'rear' ? 0 : Math.min(0, ...engines.map(e => e[2] - S.er * 1.02));
        const groundZ = Math.min(-R - G[0], lowEng - 0.45), wr = G[1];                       // engines always clear the ground
        const ringZ = (cx, cy, cz, r, n) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return [cx + Math.sin(a) * r, cy + Math.cos(a) * r, cz]; });
        const ringX = (cx, cy, cz, r, n) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return [cx, cy + Math.sin(a) * r, cz + Math.cos(a) * r]; });
        const wheel = (x, y, r, w, top) => {
            loft([ringX(x - w / 2, y, groundZ + r, r, 16), ringX(x + w / 2, y, groundZ + r, r, 16)], P_WHEEL, () => [P_WHEEL, top, 0], true, true);
            const o = Math.sign(x || 1) * (w / 2 + 0.01);                                     // hub
            loft([ringX(x + o, y, groundZ + r, r * 0.48, 10), ringX(x + o * 1.08, y, groundZ + r, r * 0.3, 10)], P_STRUT, () => [P_STRUT, top, 0], false, true);
        };
        const leg = (x, y, top, r, twinGap, axles) => {
            loft([ringZ(x, y, top, 0.13, 8), ringZ(x, y, groundZ + r, 0.11, 8)], P_STRUT, () => [P_STRUT, top, 0], false, false);
            loft([ringZ(x + 0.12, y - 0.45, top - 0.2, 0.05, 6), ringZ(x + 0.12, y - 0.05, groundZ + r * 1.6, 0.05, 6)], P_STRUT, () => [P_STRUT, top, 0], false, false);   // side brace
            const dys = axles === 3 ? [-2.3, 0, 2.3] : axles === 2 ? [-1.15, 1.15] : [0];
            if (axles > 1) loft([ring(x, y + dys[0] * r - r * 0.3, groundZ + r, 0.09, 0.09, 6), ring(x, y + dys[dys.length - 1] * r + r * 0.3, groundZ + r, 0.09, 0.09, 6)], P_STRUT, () => [P_STRUT, top, 0], true, true);   // bogie beam
            dys.forEach(dy => [-1, 1].forEach(dx => wheel(x + dx * twinGap, y + dy * r, r, r * 0.55, top)));
        };
        const noseT = 1 - noseF * 1.15, nb = bodyAt(noseT);
        const axles = S.bogie3 ? 3 : cat === 'wide' || cat === 'quad' ? 2 : 1;
        const engX = engines.length ? Math.abs(engines[0][0]) : R;
        const mains = S.gearNac ? [[engX, engines[0][2] - S.er * 0.5]] : S.prop ? [[R * 0.75, -R * 0.62]] : cat === 'quad' ? [[R * 0.55, -R * 0.8], [R + 2.4, wz]] : cat === 'wide' ? [[R + 2.0, wz]] : [[R * 0.95 + (S.span > 30 ? 0.9 : 0.4), wz]];
        const mainWheels = [];
        mains.forEach(([x, top], li) => [1, -1].forEach(side => { leg(side * x, mainY - li * 2.5, top, wr, wr * 0.62, axles); mainWheels.push([side * x, mainY - li * 2.5, groundZ]); }));
        leg(0, -L / 2 + noseT * L, nb.zc - nb.r * 0.6, wr * 0.75, wr * 0.48, 1);
        // normalise normals
        for (let i = 0; i < nrm.length; i += 3) { const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1; nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l; }
        // where the shader paints doors, windows, the windscreen and the titles (metres along the body, angle around it)
        const ck = bodyAt(1 - noseF * 0.5), upper = S.hump || S.deck2, cd = CARGO_DOOR[S.code.replace(/F$/, '')];
        // Cockpit windows: a horizontal band (sill and top heights) cut out of the nose. Where the band crosses the sloping top of the nose it
        // gives the forward-facing windscreen; on the sides it gives the side windows. The A-pillar sits at a fixed angle around the nose.
        const zTopMax = R * 1.04 * bodyAt(1 - noseF).top;
        const [wsSill, wsTop] = S.hump ? [zTopMax - R * 0.72, zTopMax - R * 0.36] : S.deck2 ? [R * 0.4, R * 0.74] : [R * 0.3, R * 0.64];
        const aPil = S.hump ? 0.6 : S.deck2 ? 0.8 : 0.76;
        const zAt = (t, a) => { const b = bodyAt(t), c = Math.cos(a); return b.zc + c * b.r * 1.04 * (c > 0 ? b.top : 1); };
        const yWhere = (a, z) => { for (let i = 0; i <= 400; i++) { const t = 1 - i / 400 * noseF * 1.2; if (zAt(t, a) >= z) return -L / 2 + t * L; } return L / 2 - L * noseF; };
        const yPilSill = yWhere(aPil, wsSill), yPilTop = yWhere(aPil, wsTop), wsLen = Math.min(R * 1.0, L * noseF * 0.7);
        const yFront = L / 2 - L * noseF - 1.4, yRear = -L / 2 + L * 0.19;
        const nDoors = S.doors || (L < 26 ? 1 : cat === 'quad' ? 5 : cat === 'wide' ? 4 : 2), doorA = Math.min(0.62, 0.95 / R);
        const deckY0 = S.hump ? L / 2 - L * S.hump + 1.5 : -L * 0.33, deckY1 = S.hump ? L / 2 - L * noseF - 1.5 : L * 0.36;
        const titleY1 = Math.min(L * 0.34, (S.hump ? deckY0 - 1.5 : yFront - 1.4)), titleY0 = Math.max(L * 0.04 - (S.hump ? L * 0.2 : 0), titleY1 - L * 0.3);
        const shade = {
            winP: S.winBig ? [L < 22 ? 0.85 : 1.0, 0.45, 0.12, 1.3] : [0.53, 0.52, S.code === 'B789' ? 0.1 : 0.075, S.deck2 ? 1.42 : 1.28],
            deck: upper ? [deckY0, deckY1, S.deck2 ? 0.98 : 0.74, 1] : [0, 0, 0, 0],
            title: S.deck2 ? [titleY0, titleY1, 0.42, 0.78] : [titleY0, titleY1, 0.56, 1.08],
            doors: [yFront, yRear, nDoors, R > 2.5 ? 0.55 : 0.48], doorA: [S.deck2 ? 1.42 : 1.32, doorA],
            // [rear end of the side windows, divider between the two side windows, sill height, top height],
            // [y of the A-pillar at the top edge, A-pillar angle, how much the top edge drops towards the rear (m per m), frame width (m)]
            ws: [yPilSill - wsLen, yPilSill - wsLen * 0.48, wsSill, wsTop], ws2: [yPilTop, aPil, 0.22, Math.max(0.05, R * 0.03)],
            // freighter: [door centre y, half width, centre angle (negative = left side), half height as angle], nose-door seam y (0 = none)
            cdoor: cd ? [L / 2 - cd[0] * L, cd[1] / 2, -1.25, 1.45 / R] : [0, 0, 0, 0], ndoor: cd && cd[2] ? L / 2 - L * noseF * 0.55 : 0
        };
        return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), aux: new Float32Array(aux), idx: new Uint16Array(idx), S, shade,
            engines, props: S.prop ? engines.map(e => [e[0], e[1] + S.el + 0.25, e[2]]) : [],
            tips: { r: tipPt, l: [-tipPt[0], tipPt[1], tipPt[2]] },
            tail: [0, -L / 2 + 0.2, bodyAt(0).zc], top: [0, L * 0.05, R * 1.04 * (S.deck2 ? 1.3 : 1)], belly: [0, L * 0.02, -R * 1.04],
            gearIdx, gearDrop: -groundZ, mainWheels, lights: [[R * 1.4, yRootLE + 0.3, wz], [-R * 1.4, yRootLE + 0.3, wz], [0, -L / 2 + noseT * L + 0.3, nb.zc - nb.r * 0.75]],
            // camera points: the pilot's eye, a cabin window behind the left wing and the part of the wing seen from it
            cockpit: [0, L / 2 - L * noseF * 0.75, ck.zc + R * 0.32 + (S.hump ? R * 0.42 : S.deck2 ? R * 0.1 : 0)], window: [-R * 1.12, yRootLE - S.root * (S.prop ? 1.6 : 1.3), R * 0.28],
            windowLook: [-wingSec(0.62).x - 6, wingSec(0.62).le - wingSec(0.62).c * 0.5, wingSec(0.62).z - 5],
            fin: { y: tailY + finC * 0.45, z: finZ0 + S.fin * 0.5, h: S.fin, c: finC } };
    }

    // ---------- shaders ----------
    const VS_MESH = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aAux;
uniform mat4 uMVP; uniform mat4 uModel; uniform float uGear; uniform float uFlap; uniform float uFlapExt;
varying vec3 vN; varying vec3 vAux; varying vec3 vP; varying vec3 vW;
void main() {
  vec3 p = aPos; vec3 n = aNrm;
  if ((aAux.x > 6.5 && aAux.x < 7.5) || aAux.x > 8.5) p.z = aAux.y + (p.z - aAux.y) * uGear;   // gear folds up
  else if (aAux.x > 7.5 && aAux.x < 8.5) {                                                       // flap slides out, turns down
    float fc = (aAux.x - 8.0) * 100.0; vec2 d = p.yz - aAux.yz; d.x += fc * (1.0 - uFlapExt);
    float c = cos(uFlap), s = sin(uFlap);
    p.yz = aAux.yz + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
    n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
  }
  vN = mat3(uModel) * n; vAux = aAux; vP = p; vW = (uModel * vec4(p, 1.0)).xyz; gl_Position = uMVP * vec4(p, 1.0);
}`;
    // Livery: colours and patterns per flight (see LIVERIES); titles and registration come from a small text texture
    const FS_MESH = `
precision mediump float;
varying vec3 vN; varying vec3 vAux; varying vec3 vP; varying vec3 vW;
uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uEye; uniform vec3 uSky; uniform vec3 uGround; uniform float uL; uniform float uR; uniform float uDim;
uniform vec3 uBody; uniform vec3 uBelly; uniform vec3 uTail; uniform vec3 uTail2; uniform vec3 uCheat; uniform vec3 uEng; uniform vec3 uTitle;
uniform float uStyle; uniform float uFinStyle; uniform vec4 uFin; uniform float uWin; uniform float uText; uniform sampler2D uTexT;
uniform vec4 uWinP; uniform vec4 uDeck; uniform vec4 uTitleB; uniform vec4 uDoors; uniform vec2 uDoorA; uniform vec4 uWS; uniform vec4 uWS2; uniform vec4 uCDoor; uniform float uNDoor;
uniform float uShadowA;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  if (uShadowA > 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, uShadowA); return; }   // the aircraft's shadow on the ground
  int part = int(vAux.x + 0.5);
  vec3 base = vec3(0.93, 0.94, 0.95); float spec = 0.35;
  if (part == 0) {                                   // fuselage
    float a = vAux.z; float y = vAux.y; float aa = abs(a);
    base = uBody;
    if (aa > 2.05) base = uBelly;
    if (uStyle < 0.5) {                              // cheat line along the windows, tail cone in colour
      if (aa > 1.33 && aa < 1.40 && y > -uL * 0.36 && y < uL * 0.4) base = uCheat;
      if (y < -uL * 0.4 && vP.z > uR * 0.2) base = uTail;
    } else if (uStyle < 1.5) {                       // colour sweeping up the rear fuselage into the fin
      float f = (-y / uL - 0.02) * 5.5;
      if (aa > 2.9 - f) base = uTail; else if (aa > 2.75 - f) base = uTail2;
    } else {                                         // coloured belly with a thin line
      if (aa > 1.78) base = uTail; else if (aa > 1.70 && y < uL * 0.42) base = uTail2;
    }
    // passenger doors (outlined), cabin windows (main deck, and the upper deck of the 747 and A380), windscreen with frames
    bool door = false;
    for (int i = 0; i < 6; i++) {
      if (float(i) >= uDoors.z) break;
      float yd = uDoors.z > 1.5 ? mix(uDoors.x, uDoors.y, float(i) / (uDoors.z - 1.0)) : uDoors.x;
      float dy = abs(y - yd), da = abs(aa - uDoorA.x);
      if (dy < uDoors.w && da < uDoorA.y) { door = true; if (dy > uDoors.w - 0.07 || da > uDoorA.y - 0.035) base *= 0.62; }
    }
    if (uWin < 0.5 && uCDoor.y > 0.0) {             // freighter: the big main-deck cargo door on the left, hinged at the top
      float dy = abs(y - uCDoor.x), da = abs(a - uCDoor.z);
      if (dy < uCDoor.y && da < uCDoor.w) { door = true; base *= 0.97;
        if (dy > uCDoor.y - 0.12 || da * uR > uCDoor.w * uR - 0.12) base *= 0.55;
        if (abs(a - (uCDoor.z + uCDoor.w * 0.62)) * uR < 0.04) base *= 0.82; }
    }
    if (uWin < 0.5 && uNDoor != 0.0 && abs(y - uNDoor) < 0.05 && aa > 0.95) base *= 0.62;   // 747F: seam of the nose cargo door
    float side = abs(aa - uWinP.w), wf = fract(y / uWinP.x);
    if (!door && uWin > 0.5 && side < uWinP.z && y > -uL * 0.33 && y < uDoors.x - uDoors.w - 0.15 && wf < uWinP.y) { base = vec3(0.06, 0.08, 0.11); spec = 0.9; }
    if (uWin > 0.5 && uDeck.w > 0.5 && abs(aa - uDeck.z) < uWinP.z * 0.9 && y > uDeck.x && y < uDeck.y && wf < uWinP.y) { base = vec3(0.06, 0.08, 0.11); spec = 0.9; }
    if (y > uWS.x - 0.2 && vP.z > uWS.z - 0.2) {      // cockpit: a band cut out of the nose; two windscreen panes in front, two side windows
      float fw = uWS2.w, zt = uWS.w - uWS2.z * max(0.0, uWS2.x - y);           // the top edge drops a little over the side windows
      float dz = min(vP.z - uWS.z, zt - vP.z), dy = y - uWS.x;                     // distance inside the band (m)
      float dp = (aa - uWS2.y) * uR, ds = abs(y - uWS.y), dc = abs(vP.x);          // from the A-pillar, the side-window divider, the centre post
      float inner = min(dz, dy);
      if (aa < uWS2.y) inner = min(dz, min(-dp, dc));                              // windscreen pane: bounded by the A-pillar and the centre post
      else inner = min(inner, min(dp, ds));                                        // side window: A-pillar in front, divider in the middle
      if (inner > fw * 0.5) {
        float g = clamp((vP.z - uWS.z) / max(0.1, uWS.w - uWS.z), 0.0, 1.0);
        base = mix(vec3(0.025, 0.03, 0.045), vec3(0.10, 0.13, 0.18), g); spec = 1.0;
      } else if (inner > -fw * 0.5) base *= 0.5;                                  // rubber seal and frame around each pane
    }
    if (uText > 0.5 && aa > uTitleB.z && aa < uTitleB.w) {    // titles (front) and registration (rear); mirrored so both sides read correctly
      float v = (aa - uTitleB.z) / (uTitleB.w - uTitleB.z), y0 = uTitleB.x, y1 = uTitleB.y, r0 = -uL * 0.39, r1 = -uL * 0.27;
      if (y > y0 && y < y1) { float u = (y - y0) / (y1 - y0); if (a < 0.0) u = 1.0 - u; base = mix(base, uTitle, texture2D(uTexT, vec2(u, v * 0.5)).a); }
      if (y > r0 && y < r1) { float u = (y - r0) / (r1 - r0); if (a < 0.0) u = 1.0 - u; base = mix(base, vec3(0.15, 0.17, 0.2), texture2D(uTexT, vec2(u, 0.5 + v * 0.5)).a); }
    }
    // panel seams: frames around the fuselage and a lap joint along it (very faint, like a real skin)
    if (abs(fract(y / 2.55) - 0.5) > 0.493 || abs(aa - 1.05) < 0.006) base *= 0.94;
    // skin: every sheet reflects a little differently (a real airframe is never one even colour)
    float pv = hash(vec2(floor(y / 2.55), floor(vP.z / (uR * 0.55)) + (vP.x < 0.0 ? 17.0 : 0.0)));
    base *= 0.975 + 0.05 * pv; spec *= 0.8 + 0.4 * pv;
    // the belly behind the wing collects a grey film, streaked backwards by the airflow; the tail cone gets APU soot
    float grime = smoothstep(-uR * 0.45, -uR * 0.95, vP.z) * smoothstep(uL * 0.12, -uL * 0.02, y) * smoothstep(-uL * 0.48, -uL * 0.22, y);
    grime *= 0.55 + 0.45 * hash(vec2(floor(vP.x / 0.22), 5.0));
    grime += smoothstep(-uL * 0.44, -uL * 0.5, y) * 0.7;
    base = mix(base, base * vec3(0.74, 0.73, 0.71), grime * 0.55); spec *= 1.0 - grime * 0.5;
  } else if (part == 1) {                           // wing: slat line, spoiler panels and the aileron on the upper surface
    base = vec3(0.80, 0.82, 0.85); spec = 0.55;
    float u = vAux.y, sp = vAux.z;
    if (u < 0.045 && abs(sp) > 0.03) { base = vec3(0.70, 0.72, 0.75); spec = 1.1; }   // bare metal leading edge (slats, de-icing strip)
    if (sp < 0.0) base *= 0.94;                                                       // underside: a shade darker, less polished
    float wv = hash(vec2(floor(abs(sp) * 14.0), floor(u * 5.0) + (vP.x < 0.0 ? 9.0 : 0.0)));
    base *= 0.988 + 0.02 * wv; spec *= 0.85 + 0.3 * wv;                               // panels
    if (sp > 0.0 && sp < 1.0) {
      if (sp < 0.96 && abs(u - 0.12) < 0.006) base *= 0.84;
      if (sp > 0.1 && sp < 0.62 && (abs(u - 0.7) < 0.006 || (u > 0.7 && fract(sp * 10.0) < 0.05))) base *= 0.8;
      if (sp > 0.66 && sp < 0.94 && (abs(u - 0.76) < 0.007 || (u > 0.76 && (abs(sp - 0.66) < 0.006 || abs(sp - 0.94) < 0.006)))) base *= 0.78;
      if (sp > 0.06 && sp < 0.3 && u > 0.3 && u < 0.62) base *= 0.96;   // walkway
    }
  }
  else if (part == 2) {                              // fin
    base = uTail; spec = 0.4;
    float dy = vP.y - uFin.x, dz = vP.z - uFin.y, h = uFin.z;
    if (uFinStyle < 0.5) { if (dz > h * 0.26) base = uTail2; }
    else if (uFinStyle < 1.5) { if (abs(dz + dy * 0.85) < h * 0.11) base = uTail2; }
    else { float d = length(vec2(dy * 0.85, dz)); if (d < h * 0.25 && d > h * 0.13) base = uTail2; else if (d < h * 0.08) base = uTail2; }
  }
  else if (part == 3) { base = uEng; spec = 0.6; }
  else if (part == 4) { base = vec3(0.07, 0.08, 0.10); spec = 0.2; }
  else if (part == 5) { base = vec3(0.82, 0.84, 0.87); spec = 0.5; }
  else if (part == 6) { base = vec3(0.55, 0.57, 0.60); spec = 0.8; }
  else if (part == 7) { base = vec3(0.62, 0.64, 0.66); spec = 0.9; }
  else if (part == 8) { base = vec3(0.76, 0.78, 0.81); spec = 0.5; }
  else if (part == 9) { base = vec3(0.09, 0.09, 0.10); spec = 0.15; }
  vec3 n = normalize(vN); vec3 v = normalize(uEye - vW);
  if (dot(n, v) < 0.0) n = -n;
  float dif = max(dot(n, uSun), 0.0);
  vec3 amb = mix(uGround, uSky, n.z * 0.5 + 0.5);
  vec3 h = normalize(uSun + v); float sp = pow(max(dot(n, h), 0.0), 48.0) * spec;
  float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  // glossy paint mirrors the sky above and the ground below (strongest at grazing angles); a broad sheen besides the sharp highlight
  vec3 r = reflect(-v, n); vec3 env = mix(uGround * 1.1, uSky * 1.15, smoothstep(-0.25, 0.35, r.z));
  float sheen = pow(max(dot(n, h), 0.0), 8.0) * 0.12 * spec;
  float ao = mix(0.82, 1.0, smoothstep(-0.9, 0.2, n.z));            // the underside sits in its own shade
  vec3 col = base * (amb * 0.6 * ao + dif * uSunCol * 0.8) + uSunCol * (sp + sheen) + env * (0.08 + 0.32 * fres) * (0.4 + spec * 0.6);
  gl_FragColor = vec4(col * uDim, 1.0);
}`;
    const VS_SPR = `
attribute vec3 aC; attribute vec2 aCorner; attribute float aSize; attribute vec4 aCol; attribute float aTex;
uniform mat4 uVP; uniform vec3 uRight; uniform vec3 uUp;
varying vec2 vUV; varying vec4 vCol; varying float vTex;
void main() { vUV = aCorner * 0.5 + 0.5; vCol = aCol; vTex = aTex;
  vec3 p = aC + (uRight * aCorner.x + uUp * aCorner.y) * aSize; gl_Position = uVP * vec4(p, 1.0); }`;
    const FS_SPR = `
precision mediump float;
varying vec2 vUV; varying vec4 vCol; varying float vTex; uniform sampler2D uTex;
void main() {
  int t = int(vTex + 0.5);
  vec4 tx = texture2D(uTex, vec2((vUV.x + floor(vTex + 0.5)) / 7.0, 1.0 - vUV.y));
  float a = tx.a;
  vec3 c = vCol.rgb;
  if (t <= 3 || t == 6) c *= tx.rgb;                  // clouds: shading baked into the puff (lobes lit from above)
  gl_FragColor = vec4(c * a * vCol.a, a * vCol.a * (t == 4 ? 0.0 : 1.0));   // glows are additive
}`;
    // Texture atlas, 7 slots: [cumulus puff ×3 | puff with a flat base | glow | propeller blur | cirrus streak]
    // A puff is a cauliflower of round lobes with ragged edges; each lobe is shaded as a ball lit from above and in front.
    const TX = { glow: 4, prop: 5, cirrus: 6 };
    function atlas() {
        const N = 128, S = 7, cv = document.createElement('canvas'); cv.width = N * S; cv.height = N;
        const g = cv.getContext('2d'), img = g.createImageData(N * S, N), rnd = typeof mulberry32 === 'function' ? mulberry32(7) : Math.random;
        const grid = Array.from({ length: 17 * 17 }, () => rnd()), vn = (x, y) => {
            const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, s = t => t * t * (3 - 2 * t);
            const at = (i, j) => grid[((j % 16) + 16) % 16 * 17 + ((i % 16) + 16) % 16];
            return (at(xi, yi) * (1 - s(xf)) + at(xi + 1, yi) * s(xf)) * (1 - s(yf)) + (at(xi, yi + 1) * (1 - s(xf)) + at(xi + 1, yi + 1) * s(xf)) * s(yf);
        };
        const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3) * 0.2;
        const put = (slot, x, y, sh, a) => { const i = (y * N * S + x + slot * N) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(Math.min(1, sh) * 255); img.data[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255); };
        const Lx = 0.25, Ly = 0.72, Lz = 0.65, Ll = Math.hypot(Lx, Ly, Lz);
        for (let v = 0; v < 4; v++) {
            const flat = v === 3, lobes = [{ x: 0, y: flat ? 0.02 : 0, r: 0.5 }];
            for (let k = 0; k < 7; k++) {
                const ang = rnd() * Math.PI * 2, d = 0.18 + rnd() * 0.24, ly = Math.sin(ang) * d;
                lobes.push({ x: Math.cos(ang) * d, y: flat ? Math.abs(ly) * 0.9 + 0.04 : ly, r: 0.26 + rnd() * 0.16 });
            }
            for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
                const px = (x - N / 2) / (N / 2), py = -(y - N / 2) / (N / 2), n = fbm(x / 12 + v * 5, y / 12 + v * 3);
                let a = 0, best = -9, sh = 0.75;
                for (const l of lobes) {
                    const d = Math.hypot(px - l.x, py - l.y) / l.r, dn = d + (n - 0.5) * 0.42 * (0.6 + 0.4 * d);
                    a = Math.max(a, Math.min(1, (1 - dn) * 1.9));
                    if (d < 1) { const nz = Math.sqrt(1 - d * d), front = l.r * nz + l.y * 0.25;
                        if (front > best) { best = front; const nx = (px - l.x) / l.r, ny = (py - l.y) / l.r; sh = 0.8 + 0.3 * Math.max(0, (nx * Lx + ny * Ly + nz * Lz) / Ll); } }
                }
                if (flat) { a *= Math.min(1, Math.max(0, (py + 0.3) / 0.12)); sh *= 0.86 + 0.14 * Math.min(1, Math.max(0, (py + 0.3) / 0.5)); }
                a *= 1 - Math.min(1, Math.max(0, (Math.hypot(px, py) - 0.88) / 0.12));
                put(v, x, y, sh * (0.94 + n * 0.08), a);
            }
        }
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const dx = (x - N / 2) / (N / 2), dy = (y - N / 2) / (N / 2), d = Math.hypot(dx, dy);
            const glow = Math.max(0, 1 - d), prop = d < 1 ? (0.18 + 0.12 * Math.cos(Math.atan2(dy, dx) * 6)) * (d > 0.15 ? 1 : 0) * (1 - Math.pow(d, 8)) : 0;
            put(TX.glow, x, y, 1, glow * glow * glow); put(TX.prop, x, y, 1, prop);
            const streak = Math.exp(-Math.pow(dy * 2.6 + (vn(x / 20, 3) - 0.5) * 0.8, 2)) * Math.pow(fbm(x / 26, y / 3.5), 1.6) * 1.8 * (1 - Math.pow(Math.min(1, Math.abs(dx)), 3));
            put(TX.cirrus, x, y, 0.96 + 0.04 * fbm(x / 9, y / 9), streak * (d < 1.35 ? 1 : 0));
        }
        g.putImageData(img, 0, 0);
        return cv;
    }

    let canvas = null, gl = null, progM = null, progS = null, tex = null, sprBuf = null, sprIdx = null, minmax = null, lastShadow = 0;
    const meshes = {};
    function compile(vs, fs) {
        const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
        const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        p.loc = n => (p['_' + n] !== undefined ? p['_' + n] : (p['_' + n] = n[0] === 'a' ? gl.getAttribLocation(p, n) : gl.getUniformLocation(p, n)));
        return p;
    }
    function init(parent) {
        if (canvas) { if (canvas.parentNode !== parent) parent.appendChild(canvas); return !!gl; }
        canvas = document.createElement('canvas'); canvas.id = 'fly-3d'; canvas.setAttribute('aria-hidden', 'true');
        parent.appendChild(canvas);
        try {
            gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, depth: true });
            if (!gl) return false;
            progM = compile(VS_MESH, FS_MESH); progS = compile(VS_SPR, FS_SPR); minmax = gl.getExtension('EXT_blend_minmax');
            tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas());
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            sprBuf = gl.createBuffer(); sprIdx = gl.createBuffer();
        } catch (e) { console.warn('Fly-along 3D unavailable', e); gl = null; }
        return !!gl;
    }
    function mesh(key) {
        if (meshes[key]) return meshes[key];
        const m = buildMesh(key), b = k => { const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, m[k], gl.STATIC_DRAW); return buf; };
        m.bPos = b('pos'); m.bNrm = b('nrm'); m.bAux = b('aux');
        m.bIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.bIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
        return (meshes[key] = m);
    }

    // Camera framing for the aircraft (distance behind and height above it), so it fills about 40 % of the width.
    function framing(cat, aspect, fovy) {
        const S = shapeOf(cat), tanH = Math.tan(fovy / 2) * Math.min(aspect, 1.8);
        const D = Math.max(S.span, S.L * 0.8) / ((aspect < 1 ? 0.7 : 0.46) * tanH * 2), H = D * Math.tan((5.5 + 2.6) * Math.PI / 180);
        return { D, H, down: 2.6 };
    }

    // ---------- clouds: three layers anchored to the ground, generated from the position (same clouds every time) ----------
    // How cloudy each layer is comes from the weather (cloud cover low/mid/high, 0–100 %) when known, otherwise simulated.
    // Heights are metres above the ground: low cumulus, mid-level banks, high thin cirrus.
    // Each cloud is built from many puffs: a flat, darker base and a dome of sunlit lobes on top (cumulus); mid-level clouds are
    // wider and flatter, the high ones thin streaks of cirrus.
    const LAYERS = [
        { k: 'low', cell: 0.06, range: 8, base: [650, 1600], size: [300, 650], n: [12, 30], vs: 1.0, alpha: 0.95, kind: 'cu', sim: (i, j) => 0.12 + 0.55 * hash(Math.floor(i / 9), Math.floor(j / 9), 3) },
        { k: 'mid', cell: 0.12, range: 5, base: [3300, 5200], size: [800, 1500], n: [8, 16], vs: 0.28, alpha: 0.78, kind: 'sc', sim: (i, j) => 0.1 * hash(Math.floor(i / 5), Math.floor(j / 5), 8) },
        { k: 'high', cell: 0.2, range: 3, base: [8400, 10400], size: [2000, 3800], n: [3, 6], vs: 0.05, alpha: 0.42, kind: 'ci', sim: (i, j) => 0.3 * hash(Math.floor(i / 3), Math.floor(j / 3), 9) }
    ];
    const cloudCache = new Map(); let cloudVer = null;
    function hash(i, j, k) { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    // puffs: { lat, lon, ox, oy (m east/north of the cloud's centre), z (m above ground), s (half size), a, hi, tex, hf (0 base … 1 top), d: direction from the cloud's middle }
    function cellClouds(L, li, i, j, wx) {
        const key = li + ':' + i + ',' + j; let c = cloudCache.get(key); if (c) return c;
        c = [];
        const latc = (j + 0.5) * L.cell, lonc = (i + 0.5) * L.cell / Math.max(0.3, Math.cos(latc * Math.PI / 180));
        const w = wx ? wx(latc, lonc) : null, cover = w ? Math.max(0, Math.min(1, w[L.k] / 100)) : L.sim(i, j);
        if (hash(i, j, 1 + li * 97) < Math.pow(cover, 0.85)) {
            const h = k => hash(i, j, k + li * 131);
            const lat = (j + h(2)) * L.cell, lon = (i + h(4)) * L.cell / Math.max(0.3, Math.cos(lat * Math.PI / 180));
            const base = L.base[0] + h(5) * (L.base[1] - L.base[0]), size = L.size[0] + h(6) * (L.size[1] - L.size[0]);
            const n = Math.round((L.n[0] + h(7) * (L.n[1] - L.n[0])) * (0.6 + cover * 0.8)), spread = size * (1.1 + cover * 0.7), top = size * (0.5 + 1.1 * L.vs);
            for (let k = 0; k < n; k++) {
                const ang = h(10 + k) * Math.PI * 2, r = Math.sqrt(h(30 + k)) * spread, dome = 1 - r / spread, ox = Math.cos(ang) * r, oy = Math.sin(ang) * r;
                if (L.kind === 'ci') { c.push({ lat, lon, ox: ox * 1.6, oy: oy * 1.6, z: base + h(50 + k) * 300, s: size * (0.8 + 0.5 * h(70 + k)), a: L.alpha, hi: true, tex: TX.cirrus, hf: 1, d: [0, 0, 1] }); continue; }
                const zr = L.kind === 'cu' ? size * 0.12 + dome * top * (0.35 + 0.65 * h(50 + k)) : h(50 + k) * top * 0.5;
                const s = size * (L.kind === 'cu' ? 0.55 + 0.45 * dome : 0.6) * (0.8 + 0.4 * h(70 + k)), hf = Math.min(1, zr / (top * 0.9));
                const dz = zr - top * 0.4, dl = Math.hypot(ox, oy, dz) || 1;
                c.push({ lat, lon, ox, oy, z: base + zr, s, a: L.alpha, hi: false, tex: hf < 0.22 ? 3 : Math.floor(h(90 + k) * 3), hf, d: [ox / dl, oy / dl, dz / dl] });
            }
            c.sort((p, q) => p.z - q.z);
        }
        if (cloudCache.size > 6000) cloudCache.clear();
        cloudCache.set(key, c); return c;
    }

    // ---------- liveries (fictional; one per flight, freighters have their own) ----------
    const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    // style: 0 cheat line, 1 colour sweeping up the rear fuselage, 2 coloured belly · fin: 0 band at the top, 1 diagonal stripe, 2 ring
    const LIVERIES = [
        { name: 'Navy',     body: '#eef0f2', belly: '#b8bec6', tail: '#1e3a6e', tail2: '#e9b44c', cheat: '#1e3a6e', eng: '#1e3a6e', title: '#1e3a6e', style: 0, fin: 0 },
        { name: 'Lagoon',   body: '#eef0f2', belly: '#c3c9cf', tail: '#0f6e74', tail2: '#a8c94a', cheat: '#0f6e74', eng: '#eef0f2', title: '#0f6e74', style: 1, fin: 1 },
        { name: 'Coral',    body: '#f2f2f0', belly: '#c9cbcd', tail: '#d4513e', tail2: '#f2f2f0', cheat: '#d4513e', eng: '#d4513e', title: '#d4513e', style: 0, fin: 2 },
        { name: 'Forest',   body: '#eef0ee', belly: '#24513a', tail: '#24513a', tail2: '#e8dcb5', cheat: '#24513a', eng: '#24513a', title: '#24513a', style: 2, fin: 2 },
        { name: 'Sky',      body: '#dfe7f0', belly: '#aab6c4', tail: '#3a7cc4', tail2: '#173057', cheat: '#3a7cc4', eng: '#dfe7f0', title: '#173057', style: 1, fin: 0 },
        { name: 'Plum',     body: '#f0eef2', belly: '#bdb8c4', tail: '#5b2a63', tail2: '#ef8a3a', cheat: '#5b2a63', eng: '#5b2a63', title: '#5b2a63', style: 0, fin: 1 },
        { name: 'Graphite', body: '#3a3f46', belly: '#2a2e33', tail: '#2a2e33', tail2: '#d8453a', cheat: '#d8453a', eng: '#3a3f46', title: '#f2f2f2', style: 2, fin: 1 },
        { name: 'Sunflower', body: '#f2f1ec', belly: '#c6c4bd', tail: '#f0b72f', tail2: '#1e3a6e', cheat: '#1e3a6e', eng: '#f0b72f', title: '#1e3a6e', style: 1, fin: 2 }
    ];
    const CARGO = { name: 'Cargo', body: '#eef0f2', belly: '#9aa1a9', tail: '#d9661f', tail2: '#5b636c', cheat: '#d9661f', eng: '#5b636c', title: '#d9661f', style: 0, fin: 0, cargo: true };
    function livery(num, cargo) { return cargo ? CARGO : LIVERIES[Math.abs(Math.round(hash(num || 0, 17, 5) * 1e6)) % LIVERIES.length]; }

    // Titles along the front fuselage and the registration at the back (alpha mask; colour comes from the livery)
    let texT = null, titleKey = '';
    function titles(title, reg) {
        const key = title + '|' + reg; if (key === titleKey || !gl) return; titleKey = key;
        const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.setTransform(0.7, 0, 0, 1, 512 * 0.3, 0);        // the band is stretched along the fuselage: draw narrower
        g.font = '800 94px Inter, "Segoe UI", Arial, sans-serif'; g.fillText(title.split('').join(' '), 512, 66);
        g.font = '600 70px "JetBrains Mono", ui-monospace, monospace'; g.fillText(reg, 512, 194);
        if (!texT) texT = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    // ---------- daylight from the sun's elevation (degrees): day, sunset/sunrise, night ----------
    const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const LIGHT = {   // [sunset, day, night]
        sunCol: [[1, 0.6, 0.36], [1, 0.97, 0.92], [0.2, 0.24, 0.34]], sky: [[0.58, 0.5, 0.58], [0.62, 0.74, 0.9], [0.1, 0.13, 0.2]],
        gnd: [[0.3, 0.24, 0.22], [0.36, 0.38, 0.36], [0.04, 0.05, 0.06]], cloud: [[1, 0.8, 0.68], [1, 1, 1], [0.26, 0.29, 0.36]],
        fog: [[0.93, 0.72, 0.58], [0.87, 0.9, 0.94], [0.08, 0.1, 0.15]]
    };
    function light(el) {
        const day = smooth(-1, 14, el), night = 1 - smooth(-11, -2, el), o = { day, night, el };
        Object.keys(LIGHT).forEach(k => { const [d, D, N] = LIGHT[k]; o[k] = d.map((v, i) => { const a = v + (D[i] - v) * day; return a + (N[i] - a) * night; }); });
        return o;
    }
    // fixed stars (azimuth, elevation in degrees, brightness)
    const STARS = Array.from({ length: 320 }, (_, i) => ({ az: hash(i, 3, 1) * 360, el: 4 + Math.asin(hash(i, 5, 2)) * 180 / Math.PI * 0.95, b: 0.3 + 0.7 * Math.pow(hash(i, 7, 3), 3) }));

    // ---------- one frame ----------
    // st: { cat, lat, lon, visAlt (m), altFt, camBrg, relYaw, pitch, bank (radians), t (s), opacity, gear, flap, flapExt, lights, touch, gsMs,
    //       wx, wxVer, groundM, toVis, eye, look, near, noModel, sunDir (frame), sunEl (deg), livery, titles, traffic: [{ num, cat, x, y, z, yaw, livery, cruise, ground }] }
    function setLivery(Lv, text) {
        const u = (n, v) => gl.uniform3fv(progM.loc(n), hx(v));
        u('uBody', Lv.body); u('uBelly', Lv.belly); u('uTail', Lv.tail); u('uTail2', Lv.tail2); u('uCheat', Lv.cheat); u('uEng', Lv.eng); u('uTitle', Lv.title);
        gl.uniform1f(progM.loc('uStyle'), Lv.style); gl.uniform1f(progM.loc('uFinStyle'), Lv.fin); gl.uniform1f(progM.loc('uWin'), Lv.cargo ? 0 : 1);
        gl.uniform1f(progM.loc('uText'), text && texT ? 1 : 0);
    }
    function drawMesh(m, vp, model, eye, gear, flap, flapExt, Lv, text, shadowA) {
        const attr = (n, buf, size) => { const l = progM.loc(n); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); };
        attr('aPos', m.bPos, 3); attr('aNrm', m.bNrm, 3); attr('aAux', m.bAux, 3);
        gl.uniformMatrix4fv(progM.loc('uMVP'), false, M4.mul(vp, model)); gl.uniformMatrix4fv(progM.loc('uModel'), false, model);
        gl.uniform3fv(progM.loc('uEye'), eye); gl.uniform1f(progM.loc('uL'), m.S.L); gl.uniform1f(progM.loc('uR'), m.S.R);
        gl.uniform4fv(progM.loc('uFin'), [m.fin.y, m.fin.z, m.fin.h, m.fin.c]);
        const sh = m.shade;
        gl.uniform4fv(progM.loc('uWinP'), sh.winP); gl.uniform4fv(progM.loc('uDeck'), sh.deck); gl.uniform4fv(progM.loc('uTitleB'), sh.title);
        gl.uniform4fv(progM.loc('uDoors'), Lv.cargo ? [sh.doors[0], sh.doors[1], 1, sh.doors[3]] : sh.doors); gl.uniform2fv(progM.loc('uDoorA'), sh.doorA); gl.uniform4fv(progM.loc('uWS'), sh.ws); gl.uniform4fv(progM.loc('uWS2'), sh.ws2); gl.uniform4fv(progM.loc('uCDoor'), sh.cdoor); gl.uniform1f(progM.loc('uNDoor'), sh.ndoor);
        setLivery(Lv, text);
        gl.uniform1f(progM.loc('uGear'), gear); gl.uniform1f(progM.loc('uFlap'), flap); gl.uniform1f(progM.loc('uFlapExt'), flapExt);
        gl.uniform1f(progM.loc('uShadowA'), shadowA || 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.bIdx); gl.drawElements(gl.TRIANGLES, gear > 0.03 ? m.idx.length : m.gearIdx, gl.UNSIGNED_SHORT, 0);
        ['aPos', 'aNrm', 'aAux'].forEach(n => { const l = progM.loc(n); if (l >= 0) gl.disableVertexAttribArray(l); });
    }
    function render(st) {
        if (!gl) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2), cw = canvas.clientWidth, chh = canvas.clientHeight, w = Math.round(cw * dpr), h = Math.round(chh * dpr);
        if (!w || !h) return;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (st.opacity <= 0) return { mist: 0, labels: [] };
        const m = mesh(st.cat), fovy = st.fovy, asp = w / h, fr = framing(st.cat, asp, fovy), dn = fr.down * Math.PI / 180;
        const eye = st.eye || [0, -fr.D, fr.H], proj = M4.persp(fovy, asp, st.near || 2, 160000);
        const view = M4.lookAt(eye, st.look || [0, -fr.D + Math.cos(dn) * 100, fr.H - Math.sin(dn) * 100], [0, 0, 1]), vp = M4.mul(proj, view);
        const model = M4.mul(M4.rotZ(-st.relYaw), M4.mul(M4.rotX(st.pitch), M4.rotY(st.bank)));
        const Lt = light(st.sunEl === undefined ? 45 : st.sunEl), night = Lt.night;
        const sd0 = st.sunDir || [-0.45, 0.55, 0.7];
        const sun = (() => { const v = Lt.el > -3 ? [sd0[0], sd0[1], Math.max(sd0[2], 0.06)] : [-0.3, 0.5, 0.8], l = Math.hypot(...v); return v.map(x => x / l); })();
        const Lv = st.livery || LIVERIES[0];
        if (st.titles) titles(st.titles[0], st.titles[1]);

        // aircraft: our own (unless we sit in its cockpit) and the traffic around us
        gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
        gl.useProgram(progM);
        gl.uniform3fv(progM.loc('uSun'), sun); gl.uniform3fv(progM.loc('uSunCol'), Lt.sunCol); gl.uniform3fv(progM.loc('uSky'), Lt.sky); gl.uniform3fv(progM.loc('uGround'), Lt.gnd);
        gl.uniform1f(progM.loc('uDim'), 1);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texT || tex); gl.uniform1i(progM.loc('uTexT'), 1); gl.activeTexture(gl.TEXTURE0);
        const gear = st.gear === undefined ? 0 : st.gear;
        if (!st.noModel) drawMesh(m, vp, model, eye, gear, st.flap || 0, st.flapExt || 0, Lv, !!st.titles);
        // shadow on the ground near the runway: the model squashed onto the ground along the sun's rays, drawn once (depth test keeps overlaps from darkening)
        const zg = Math.min((st.toVis || (z => z))(st.groundM || 0) - st.visAlt, -m.gearDrop), sz = Math.max(0.2, sun[2]), shA = 0.42 * Math.max(0, 1 - (-zg - m.gearDrop) / 250) * smooth(3, 12, Lt.el) * (1 - night);
        // (alpha = max of what is there and the shadow, so overlapping parts of the model never darken twice)
        lastShadow = !st.noModel && minmax ? shA : 0;
        if (!st.noModel && shA > 0.01 && minmax) {
            const S = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, -sun[0] / sz, -sun[1] / sz, 0, 0, sun[0] / sz * zg, sun[1] / sz * zg, zg + 0.05, 1]);
            gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.FUNC_ADD, minmax.MAX_EXT); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
            drawMesh(m, M4.mul(vp, S), model, eye, gear, st.flap || 0, st.flapExt || 0, Lv, false, shA);
            gl.blendEquation(gl.FUNC_ADD); gl.depthMask(true); gl.disable(gl.BLEND);
        }
        const labels = [], tfc = [];
        (st.traffic || []).forEach(t => {
            const dist = Math.hypot(t.x - eye[0], t.y - eye[1], t.z - eye[2]);
            const c = M4.apply(vp, [t.x, t.y, t.z]), wq = vp[3] * t.x + vp[7] * t.y + vp[11] * t.z + vp[15];
            if (wq > 0) labels.push({ num: t.num, x: (c[0] / wq * 0.5 + 0.5) * cw, y: (0.5 - c[1] / wq * 0.5) * chh, dist });
            const tm = M4.mul(M4.trans(t.x, t.y, t.z), M4.mul(M4.rotZ(-t.yaw), M4.rotX(t.pitch || 0)));
            if (dist < 150000) drawMesh(mesh(t.cat), vp, tm, eye, t.ground ? 1 : 0, 0, 0, t.livery || LIVERIES[0], false);   // gear down on the ground
            tfc.push({ t, tm, dist });
        });

        // sprites: clouds (world), contrails + lights + propellers (aircraft), sun and stars
        const spr = [];   // [x,y,z,size,r,g,b,a,tex,dist]
        const cb = st.camBrg * Math.PI / 180, cosL = Math.cos(st.lat * Math.PI / 180);
        const fogC = Lt.fog, cloudC = Lt.cloud;
        if (cloudVer !== st.wxVer) { cloudCache.clear(); cloudVer = st.wxVer; }
        let mist = 0;
        const ground = st.groundM || 0, toVis = st.toVis || (z => z);
        const sunEN = [sun[0] * Math.cos(cb) + sun[1] * Math.sin(cb), -sun[0] * Math.sin(cb) + sun[1] * Math.cos(cb), sun[2]], SHADE = [0.74, 0.78, 0.86];
        LAYERS.forEach((Ly, li) => {
            const ci = Math.floor(st.lon * cosL / Ly.cell), cj = Math.floor(st.lat / Ly.cell), R = Ly.range;
            for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
                for (const c of cellClouds(Ly, li, i, j, st.wx)) {
                    const ex = (c.lon - st.lon) * 111320 * cosL + c.ox, ny = (c.lat - st.lat) * 110540 + c.oy, z = toVis(ground + c.z) - st.visAlt;
                    const fx = ex * Math.cos(cb) - ny * Math.sin(cb), fy = ex * Math.sin(cb) + ny * Math.cos(cb);
                    const dx = fx - eye[0], dy = fy - eye[1], dz = z - eye[2], dist = Math.hypot(dx, dy, dz);
                    if (c.a > 0.5) mist = Math.max(mist, 1 - dist / (c.s * 0.85));
                    if (dist > 60000 || (dx * view[2] + dy * view[6] + dz * view[10]) > c.s) continue;      // behind the camera
                    const far = Math.min(1, Math.max(0, (dist - 18000) / 36000)), near = Math.min(1, Math.max(0, (dist - c.s * 0.6) / (c.s * 1.2)));
                    // sunlit side and top bright, base and shadow side blue-grey (from the sky colour)
                    const lit = c.d[0] * sunEN[0] + c.d[1] * sunEN[1] + c.d[2] * sunEN[2], f = Math.max(0, Math.min(1, 0.4 + 0.5 * c.hf + 0.3 * lit));
                    const col = cloudC.map((v, k) => { const sh = v * SHADE[k] * 0.8 + Lt.sky[k] * 0.2 * v, x = c.hi ? v : sh + (v - sh) * f; return x * (1 - far * 0.7) + fogC[k] * far * 0.7; });
                    spr.push([fx, fy, z, c.s, ...col, c.a * (1 - far) * near, c.tex, dist]);
                }
            }
        });
        const sd = p => Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
        const contrail = (mm, mat, n, len, w0, a0) => mm.engines.forEach(e => {
            for (let k = 0; k < n; k++) {
                const f = k / n, d = 6 + f * len, p = M4.apply(mat, [e[0], e[1] - d, e[2]]);
                spr.push([p[0], p[1], p[2], w0 + d * 0.007, ...cloudC, Math.min(1, k / 6) * a0 * Math.pow(1 - f, 1.5), 0, sd(p)]);
            }
        });
        if (st.altFt > 26000 && !st.noModel) contrail(m, model, 140, Math.min(fr.D * 0.4, 70), 0.45, 0.22);
        const blink = (period, on, ofs) => ((st.t + ofs) % period) < on;
        const glowK = 1 + night * 0.9;
        const lights = (mm, mat, scale, own) => {
            const L = (p, size, c, a) => { const q = M4.apply(mat, p); spr.push([q[0], q[1], q[2], size * scale * glowK, ...c, a, TX.glow, sd(q)]); };
            // in daylight the position lights are small points and the strobes short sharp flashes, not big halos
            const nav = 0.3 + 0.7 * night, flash = 0.45 + 0.55 * night;
            L(mm.tips.r, 1.6 * nav, [0.2, 1, 0.35], 1); L(mm.tips.l, 1.6 * nav, [1, 0.15, 0.12], 1); L(mm.tail, 1.3 * nav, [1, 1, 1], 0.9);
            if (blink(1.2, 0.08, own ? 0 : 0.37)) { L(mm.tips.r, 4.2 * flash, [1, 1, 1], 1); L(mm.tips.l, 4.2 * flash, [1, 1, 1], 1); }
            if (blink(1.0, 0.15, own ? 0.5 : 0.11)) { L(mm.top, 2.6 * flash, [1, 0.12, 0.08], 1); L(mm.belly, 2.6 * flash, [1, 0.12, 0.08], 1); }
            return L;
        };
        if (!st.noModel) {
            m.props.forEach(pp => { const p = M4.apply(model, pp); spr.push([p[0], p[1], p[2], m.S.er * 2.4, 0.15, 0.16, 0.18, 0.75, TX.prop, sd(p)]); });
            const L = lights(m, model, 1, true);
            if (st.lights) m.lights.forEach(p => L(p, 1.5 * (1 + night * 1.5), [1, 0.97, 0.9], 0.9));     // landing lights
            if (st.touch >= 0 && st.touch < 2.5) m.mainWheels.forEach(wp => {                          // tyre smoke at touchdown, left behind on the runway
                for (let k = 0; k < 8; k++) {
                    const age = st.touch - k * 0.1; if (age <= 0) continue;
                    const p = M4.apply(model, [wp[0], wp[1] - age * (st.gsMs || 65), wp[2] + 0.4 + age * 0.6]);
                    spr.push([p[0], p[1], p[2], 0.8 + age * 3.2, 0.85, 0.85, 0.86, 0.55 * (1 - age / 2.5), 0, sd(p)]);
                }
            });
        }
        // traffic: lights grow with distance so they stay visible as points; contrails at cruise
        tfc.forEach(({ t, tm, dist }) => { const mm = mesh(t.cat); lights(mm, tm, Math.max(1, dist / 900), false); if (t.cruise) contrail(mm, tm, 26, 1600, 3, 0.35); });
        // sun glint on water: the sun mirrored in the sea, where the reflected ray from the camera meets the water
        if (st.glint && st.sunDir && Lt.el > 2) {
            const zg = toVis(ground) - st.visAlt, l = Math.hypot(sd0[0], sd0[1], sd0[2]), r = [sd0[0] / l, sd0[1] / l, -sd0[2] / l];
            if (r[2] < -0.02 && zg < eye[2]) {
                const t = (zg - eye[2]) / r[2], p = [eye[0] + r[0] * t, eye[1] + r[1] * t, zg + 2], a = Lt.day * smooth(2, 10, Lt.el);
                spr.push([...p, t * 0.05, ...Lt.sunCol, 0.9 * a, TX.glow, t]);
                spr.push([...p, t * 0.2, ...Lt.sunCol.map(v => v * 0.8), 0.32 * a, TX.glow, t + 1]);
            }
        }
        // the sun (a glow in the sky) and stars at night, far away in the direction they are seen
        if (Lt.el > -2 && st.sunDir) {
            const R = 120000, p = [eye[0] + sd0[0] * R, eye[1] + sd0[1] * R, eye[2] + sd0[2] * R], a = smooth(-2, 1, Lt.el);
            spr.push([...p, 5200, 1, 0.95 - (1 - Lt.day) * 0.3, 0.85 - (1 - Lt.day) * 0.5, a, TX.glow, R]);
            spr.push([...p, 26000, 1, 0.85 - (1 - Lt.day) * 0.25, 0.6 - (1 - Lt.day) * 0.35, a * 0.35, TX.glow, R + 1]);
        }
        if (night > 0.05) STARS.forEach(s => {
            const az = (s.az - st.camBrg) * Math.PI / 180, e = s.el * Math.PI / 180, R = 140000;
            spr.push([eye[0] + Math.sin(az) * Math.cos(e) * R, eye[1] + Math.cos(az) * Math.cos(e) * R, eye[2] + Math.sin(e) * R, 330 + s.b * 260, 0.9, 0.93, 1, night * s.b, TX.glow, R + 2]);
        });
        if (!spr.length) return { mist, labels };
        spr.sort((a, b) => b[9] - a[9]);
        if (spr.length > 15000) spr.splice(0, spr.length - 15000);   // keep the nearest (index buffer is 16-bit)
        const N = spr.length, data = new Float32Array(N * 4 * 11), ind = new Uint16Array(N * 6), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        spr.forEach((s, i) => {
            corners.forEach((c, k) => { data.set([s[0], s[1], s[2], c[0], c[1], s[3], s[4], s[5], s[6], s[7], s[8]], (i * 4 + k) * 11); });
            ind.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
        });
        gl.useProgram(progS); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        gl.bindBuffer(gl.ARRAY_BUFFER, sprBuf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sprIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ind, gl.DYNAMIC_DRAW);
        const F = 4, a = (n, size, off) => { const l = progS.loc(n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 11 * F, off * F); };
        a('aC', 3, 0); a('aCorner', 2, 3); a('aSize', 1, 5); a('aCol', 4, 6); a('aTex', 1, 10);
        // billboard axes = camera right / up
        gl.uniformMatrix4fv(progS.loc('uVP'), false, vp);
        gl.uniform3fv(progS.loc('uRight'), [view[0], view[4], view[8]]); gl.uniform3fv(progS.loc('uUp'), [view[1], view[5], view[9]]);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(progS.loc('uTex'), 0);
        gl.drawElements(gl.TRIANGLES, N * 6, gl.UNSIGNED_SHORT, 0);
        ['aC', 'aCorner', 'aSize', 'aCol', 'aTex'].forEach(n => gl.disableVertexAttribArray(progS.loc(n)));
        gl.depthMask(true); gl.disable(gl.BLEND);
        return { mist, labels };
    }
    // Model key for an aircraft of the game: its category and ICAO type (freighters marked with F)
    function modelKey(ac) { return ac && SHAPES[ac.cat] ? ac.cat + ':' + ac.code + (ac.cargo && TYPES[ac.code + 'F'] ? 'F' : '') : 'narrow'; }
    function clear() { if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
    function gearDrop(cat) { return gl ? mesh(cat).gearDrop : 2.5; }
    // A point of the aircraft (aircraft coordinates, or a mesh key) in the camera frame, for the cockpit and window cameras
    function bodyPoint(cat, key, relYaw, pitch, bank) {
        const S = shapeOf(cat), pt = Array.isArray(key) ? key : gl ? mesh(cat)[key] : [0, S.L * 0.43, S.R * 0.3];
        return M4.apply(M4.mul(M4.rotZ(-relYaw), M4.mul(M4.rotX(pitch), M4.rotY(bank))), pt);
    }
    // size of a model (vertices must stay below 65536: the index buffer is 16-bit)
    function stats(key) {
        const m = buildMesh(key), S = m.S, ws = m.shade.ws, ws2 = m.shade.ws2, noseY = S.L / 2 - S.L * (S.nose || [0.14])[0];
        let half = 0; for (let i = 0; i < m.pos.length; i += 3) half = Math.max(half, Math.abs(m.pos[i]));
        // the cockpit windows: sill below the top, all of them on the nose, well behind the radome
        const cockpitOk = ws[2] < ws[3] && ws[0] < ws[1] && Math.max(ws[1], ws2[0]) < S.L / 2 - S.R * 0.5 && ws[0] > noseY - S.R * 1.2;
        return { verts: m.pos.length / 3, tris: m.idx.length / 3, L: S.L, span: S.span, meshSpan: half * 2, cockpitOk, gearDrop: m.gearDrop, cargoDoor: m.shade.cdoor[1] > 0, noseDoor: m.shade.ndoor !== 0 };
    }
    // the puffs of one cloud cell (layer 0 low, 1 mid, 2 high), with a fixed cloud cover 0–100 % – for checking the cloud shapes
    function cloudCell(li, i, j, cover) { const L = LAYERS[li]; return cellClouds(L, li + 10, i, j, () => ({ [L.k]: cover })); }
    return { init, render, clear, framing, gearDrop, bodyPoint, light, livery, LIVERIES, SHAPES, TYPES, shapeOf, modelKey, stats, cloudCell, TX, buildMesh,
        get canvas() { return canvas; }, get ok() { return !!gl; }, get shadow() { return lastShadow; } };
})();
