// Bingo Watch – fa-gltf.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// AIRCRAFT AS glTF: turns an aircraft model built by FA3D (js/flyalong-3d.js) into a glTF 2.0 asset, so that other
// 3D engines (CesiumJS, see lab/cesium.html) can draw the same aircraft with their own PBR lighting and shadows.
//
// The coordinates are kept in FA3D's own frame (metres, origin in the aircraft's centre, x = right, y = forward,
// z = up) rather than glTF's usual y-up: load the asset with "up = Z, forward = Y" (Cesium: upAxis Z, forwardAxis X
// and a model matrix whose columns are right / forward / up). Colours come from the livery as vertex colours.
// The landing gear is its own node ("gear"), so it can be hidden in the air.
// =====================================================================
function faGltf(key, Lv) {
    const m = FA3D.buildMesh(key), n = m.pos.length / 3;
    const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    const lin = c => c.map(v => Math.pow(v, 2.2));                     // glTF vertex colours are linear
    const L = Lv || FA3D.LIVERIES[0];
    const C = {
        body: lin(hx(L.body)), belly: lin(hx(L.belly)), tail: lin(hx(L.tail)), eng: lin(hx(L.eng)),
        parts: [null, [0.82, 0.84, 0.87], null, null, [0.07, 0.08, 0.10], [0.82, 0.84, 0.87], [0.55, 0.57, 0.60], [0.62, 0.64, 0.66], [0.76, 0.78, 0.81], [0.09, 0.09, 0.10]].map(c => c && lin(c))
    };
    const col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        const part = Math.round(m.aux[i * 3]);
        let c = C.parts[part] || C.body;
        if (part === 0) c = Math.abs(m.aux[i * 3 + 2]) > 2.05 ? C.belly : C.body;
        else if (part === 2) c = C.tail;
        else if (part === 3) c = C.eng;
        col.set([c[0], c[1], c[2], 1], i * 4);
    }
    // two index ranges: the airframe, then the landing gear
    const frame = m.idx.slice(0, m.gearIdx), gear = m.idx.slice(m.gearIdx);
    const pad4 = b => b.byteLength % 4 ? b.byteLength + 4 - b.byteLength % 4 : b.byteLength;
    const parts = [m.pos, m.nrm, col, frame, gear], offs = [];
    let len = 0;
    parts.forEach(a => { offs.push(len); len += pad4(a); });
    const bin = new Uint8Array(len);
    parts.forEach((a, i) => bin.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), offs[i]));
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = m.pos[i * 3 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
    let b64 = '';
    for (let i = 0; i < bin.length; i += 0x8000) b64 += String.fromCharCode.apply(null, bin.subarray(i, i + 0x8000));
    const view = (i, target) => ({ buffer: 0, byteOffset: offs[i], byteLength: parts[i].byteLength, target });
    const attrs = { POSITION: 0, NORMAL: 1, COLOR_0: 2 };
    return {
        asset: { version: '2.0', generator: 'Bingo Watch fa-gltf' },
        scene: 0, scenes: [{ nodes: [0, 1] }],
        nodes: [{ name: 'airframe', mesh: 0 }, { name: 'gear', mesh: 1 }],
        meshes: [{ name: 'airframe', primitives: [{ attributes: attrs, indices: 3, material: 0 }] },
                 { name: 'gear', primitives: [{ attributes: attrs, indices: 4, material: 0 }] }],
        // painted aluminium: a little metallic, fairly glossy; both sides so the winding of the source mesh does not matter
        materials: [{ name: 'paint', doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0.25, roughnessFactor: 0.32 } }],
        accessors: [
            { bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min, max },
            { bufferView: 1, componentType: 5126, count: n, type: 'VEC3' },
            { bufferView: 2, componentType: 5126, count: n, type: 'VEC4' },
            { bufferView: 3, componentType: 5123, count: frame.length, type: 'SCALAR' },
            { bufferView: 4, componentType: 5123, count: gear.length, type: 'SCALAR' }
        ],
        bufferViews: [view(0, 34962), view(1, 34962), view(2, 34962), view(3, 34963), view(4, 34963)],
        buffers: [{ byteLength: bin.length, uri: 'data:application/octet-stream;base64,' + btoa(b64) }],
        extras: { L: m.S.L, span: m.S.span, gearDrop: m.gearDrop, cockpit: m.cockpit }
    };
}
