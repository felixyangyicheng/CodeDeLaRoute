// three-scenes.js — Code de la Route : scènes 3D procédurales (Three.js r188, self-hosted).
// Chaque scène simule visuellement une situation d'examen du code de la route.
// API : create(canvasId, type, options) -> id  |  dispose(id)
import * as THREE from '../lib/three/three.module.js';

/* ---------- palette ---------- */
const C = {
    sky: 0xbcd9ff, dusk: 0xffb27a, night: 0x101726, rain: 0x8f9aa8,
    asphalt: 0x3a3f4a, asphaltDark: 0x2c313a, line: 0xf2f2f2,
    grass: 0x74a059, curb: 0x9aa0a8, sidewalk: 0xc9c4b8,
    building: [0xc96f4a, 0xd9a566, 0x8aa3b8, 0xb8b2a7, 0x7d8ca3],
    tree: 0x3f7d43, trunk: 0x6d4c33,
    car: [0xd64545, 0x3b82c4, 0xe0b74a, 0x4caf7d, 0x7e57c2],
    moto: 0xe65c00, signWhite: 0xffffff, signRed: 0xd02020,
    signBlue: 0x1e56c8, signYellow: 0xf2c524, metal: 0x8d949c,
    skin: 0xe8b98c, clothes: 0x2f6db3,
};

/* ---------- shared helpers ---------- */
function makeRenderer(canvas) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;   // PCFSoftShadowMap a été retiré dans r188
    return r;
}

function skyScene(scene, skyColor, fogNear = 40, fogFar = 220) {
    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.Fog(skyColor, fogNear, fogFar);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 0.9);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d6, 1.6);
    sun.position.set(18, 30, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -40; sun.shadow.camera.right = 40;
    sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40;
    scene.add(sun);
    return sun;
}

function ground(scene, color = C.grass, size = 400) {
    const g = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshStandardMaterial({ color }));
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    scene.add(g);
}

function roadStrip(scene, w, len, x = 0, z = 0, rotY = 0, color = C.asphalt) {
    const r = new THREE.Mesh(
        new THREE.PlaneGeometry(w, len),
        new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
    r.rotation.x = -Math.PI / 2;
    r.rotation.z = rotY;
    r.position.set(x, 0.02, z);
    r.receiveShadow = true;
    scene.add(r);
    return r;
}

function dashedCenter(scene, len, x = 0, z = 0, rotY = 0, color = C.line, dash = 1.2, gap = 1.8, w = 0.14) {
    const mat = new THREE.MeshBasicMaterial({ color });
    const geo = new THREE.PlaneGeometry(w, dash);
    const count = Math.floor(len / (dash + gap));
    for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = rotY;
        const off = -len / 2 + dash / 2 + i * (dash + gap);
        m.position.set(x + Math.sin(rotY) * off, 0.05, z + Math.cos(rotY) * off);
        scene.add(m);
    }
}

/* canvas-texture sign faces */
function signTexture(kind, opt = {}) {
    const s = 256, cv = document.createElement('canvas');
    cv.width = cv.height = s;
    const x = cv.getContext('2d');
    const cx = s / 2, cy = s / 2, rad = s * 0.42;
    x.clearRect(0, 0, s, s);
    const poly = (n, rot, fn) => {
        x.beginPath();
        for (let i = 0; i < n; i++) {
            const a = rot + i * 2 * Math.PI / n;
            const px = cx + rad * Math.cos(a), py = cy + rad * Math.sin(a);
            i ? x.lineTo(px, py) : x.moveTo(px, py);
        }
        x.closePath(); fn();
    };
    switch (kind) {
        case 'speed':
            x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
            x.lineWidth = s * 0.14; x.strokeStyle = '#c1121f';
            x.beginPath(); x.arc(cx, cy, rad * 0.88, 0, 7); x.stroke();
            x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
            x.font = `900 ${s * 0.36}px Arial`; x.fillText(String(opt.value ?? 50), cx, cy + 4);
            break;
        case 'stop':
            x.fillStyle = '#c1121f';
            poly(8, Math.PI / 8, () => x.fill());
            x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
            x.font = `900 ${s * 0.24}px Arial`; x.fillText('STOP', cx, cy);
            break;
        case 'yield':
            x.fillStyle = '#fff';
            poly(3, Math.PI / 2, () => x.fill());          // sommet vers le bas
            x.strokeStyle = '#c1121f'; x.lineWidth = s * 0.13;
            poly(3, Math.PI / 2, () => x.stroke());
            break;
        case 'priority':
            x.fillStyle = '#f2c524';
            poly(4, -Math.PI / 2, () => x.fill());
            x.strokeStyle = '#111'; x.lineWidth = s * 0.05;
            poly(4, -Math.PI / 2, () => x.stroke());
            break;
        case 'manditory': {                                  // rond bleu + flèche
            x.fillStyle = '#1e56c8'; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
            x.strokeStyle = '#fff'; x.lineWidth = s * 0.07;
            x.beginPath(); x.moveTo(cx - rad * 0.45, cy); x.lineTo(cx + rad * 0.4, cy); x.stroke();
            x.beginPath();
            x.moveTo(cx + rad * 0.4, cy); x.lineTo(cx + rad * 0.15, cy - rad * 0.28);
            x.moveTo(cx + rad * 0.4, cy); x.lineTo(cx + rad * 0.15, cy + rad * 0.28);
            x.stroke();
            break;
        }
        case 'pedestrian': {                                 // carré bleu + passant
            x.fillStyle = '#1e56c8'; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
            x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = s * 0.05;
            x.beginPath(); x.arc(cx + 14, cy - 52, 16, 0, 7); x.fill();
            x.beginPath(); x.moveTo(cx + 10, cy - 32); x.lineTo(cx - 6, cy + 6); x.stroke();
            x.beginPath(); x.moveTo(cx - 6, cy + 6); x.lineTo(cx - 26, cy + 52); x.stroke();
            x.beginPath(); x.moveTo(cx - 6, cy + 6); x.lineTo(cx + 16, cy + 48); x.stroke();
            x.beginPath(); x.moveTo(cx + 8, cy - 24); x.lineTo(cx - 26, cy - 4); x.stroke();
            break;
        }
        default:
            x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function sign(scene, kind, x, z, opt = {}) {
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 2.6, 10),
        new THREE.MeshStandardMaterial({ color: C.metal }));
    pole.position.y = 1.3; pole.castShadow = true;
    grp.add(pole);
    const face = new THREE.Mesh(
        new THREE.CircleGeometry(0.75, 40),
        new THREE.MeshBasicMaterial({ map: signTexture(kind, opt), transparent: true }));
    face.position.y = 2.6;
    face.userData.isSignFace = true;
    grp.add(face);
    grp.position.set(x, 0, z);
    scene.add(grp);
    return grp;
}

/* vehicles (low-poly, procedural) */
function makeCar(color = C.car[0]) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.6, 3.6),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.35 }));
    body.position.y = 0.62; body.castShadow = true; g.add(body);
    const cab = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.5, 1.9),
        new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.2, metalness: 0.1 }));
    cab.position.set(0, 1.12, -0.15); cab.castShadow = true; g.add(cab);
    const wGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 16);
    const wMat = new THREE.MeshStandardMaterial({ color: 0x15181c });
    for (const [wx, wz] of [[-0.85, 1.2], [0.85, 1.2], [-0.85, -1.2], [0.85, -1.2]]) {
        const w = new THREE.Mesh(wGeo, wMat);
        w.rotation.z = Math.PI / 2; w.position.set(wx, 0.35, wz); w.castShadow = true;
        g.add(w);
    }
    const lights = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.14, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xfff3b0, emissiveIntensity: 0.9 }));
    lights.position.set(0, 0.7, 1.81); g.add(lights);
    return g;
}

function makeMoto(color = C.moto) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x15181c });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 1.5), mat);
    frame.position.y = 0.6; frame.castShadow = true; g.add(frame);
    const wGeo = new THREE.TorusGeometry(0.3, 0.07, 10, 24);
    for (const wz of [0.8, -0.8]) {
        const w = new THREE.Mesh(wGeo, dark);
        w.rotation.y = Math.PI / 2; w.position.set(0, 0.3, wz); g.add(w);
    }
    const rider = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.5, 4, 10), new THREE.MeshStandardMaterial({ color: 0x2b2f36 }));
    rider.position.set(0, 1.15, -0.1); rider.castShadow = true; g.add(rider);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf5f5f5 }));
    helmet.position.set(0, 1.62, -0.05); g.add(helmet);
    return g;
}

function makeWalker() {
    const g = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), new THREE.MeshStandardMaterial({ color: C.skin }));
    head.position.y = 1.62; head.castShadow = true; g.add(head);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.55, 4, 10), new THREE.MeshStandardMaterial({ color: C.clothes }));
    body.position.y = 1.1; body.castShadow = true; g.add(body);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x33393f });
    const legGeo = new THREE.CapsuleGeometry(0.07, 0.5, 4, 8);
    const l1 = new THREE.Mesh(legGeo, legMat); l1.position.set(-0.09, 0.45, 0);
    const l2 = new THREE.Mesh(legGeo, legMat); l2.position.set(0.09, 0.45, 0);
    g.add(l1, l2);
    g.userData.legs = [l1, l2];
    return g;
}

function trafficLight(scene, x, z) {
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 10), new THREE.MeshStandardMaterial({ color: C.metal }));
    pole.position.y = 1.7; grp.add(pole);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.5, 0.35), new THREE.MeshStandardMaterial({ color: 0x1c1f24 }));
    box.position.y = 3.6; grp.add(box);
    const mk = (color, y) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10),
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 }));
        b.position.set(0, y, 0.2); grp.add(b); return b;
    };
    const red = mk(0xff2d2d, 4.05), amber = mk(0xffb300, 3.6), green = mk(0x35d46c, 3.15);
    grp.position.set(x, 0, z);
    grp.userData.lights = { red, amber, green };
    scene.add(grp);
    return grp;
}

function cycleLight(tl, t) {
    const { red, amber, green } = tl.userData.lights;
    const phase = t % 8;
    const set = (l, on) => { l.material.emissiveIntensity = on ? 1.6 : 0.12; };
    set(red, phase < 3.2); set(amber, phase >= 3.2 && phase < 4);
    set(green, phase >= 4 && phase < 7); set(amber, phase >= 7);
}

function buildings(scene, side = 1, zFrom = -80, zTo = 80, xBase = 12) {
    let z = zFrom;
    while (z < zTo) {
        const w = 5 + Math.random() * 4, h = 5 + Math.random() * 11, d = 6 + Math.random() * 4;
        const color = C.building[Math.floor(Math.random() * C.building.length)];
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
        b.position.set(side * (xBase + Math.random() * 4), h / 2, z + d / 2);
        b.castShadow = true; b.receiveShadow = true;
        scene.add(b);
        z += d + 2 + Math.random() * 3;
    }
}

function trees(scene, xs, zs) {
    for (const [x, z] of xs.map((v, i) => [v, zs[i]])) {
        const t = new THREE.Group();
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.2, 8), new THREE.MeshStandardMaterial({ color: C.trunk }));
        tr.position.y = 0.6; t.add(tr);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 8), new THREE.MeshStandardMaterial({ color: C.tree }));
        crown.position.y = 2.2; crown.castShadow = true; t.add(crown);
        t.position.set(x, 0, z);
        scene.add(t);
    }
}

function zebra(scene, x, z, w = 6, rotY = 0) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 6; i++) {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(0.6, w), mat);
        s.rotation.x = -Math.PI / 2; s.rotation.z = rotY;
        const off = -w / 2 + 0.5 + i * (w / 6);
        s.position.set(x + Math.cos(rotY) * off, 0.06, z + Math.sin(rotY) * off);
        scene.add(s);
    }
}

/* ---------- interactive camera (drag orbit) ---------- */
function attachOrbit(camera, canvas, def) {
    const state = { theta: def.theta, phi: def.phi, r: def.r, target: new THREE.Vector3(...def.target), dragging: false, px: 0, py: 0 };
    const apply = () => {
        camera.position.set(
            state.target.x + state.r * Math.sin(state.phi) * Math.sin(state.theta),
            state.target.y + state.r * Math.cos(state.phi),
            state.target.z + state.r * Math.sin(state.phi) * Math.cos(state.theta));
        camera.lookAt(state.target);
    };
    apply();
    const down = e => { state.dragging = true; state.px = e.clientX; state.py = e.clientY; };
    const move = e => {
        if (!state.dragging) return;
        state.theta -= (e.clientX - state.px) * 0.008;
        state.phi = Math.min(Math.max(state.phi - (e.clientY - state.py) * 0.006, 0.25), 1.45);
        state.px = e.clientX; state.py = e.clientY;
        apply();
    };
    const up = () => { state.dragging = false; };
    canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return { apply, state, cleanup: () => { canvas.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); } };
}

/* ---------- scenes ---------- */
function sceneRoad(eng, options) {
    const { scene } = eng.scene;
    const atm = options.atmosphere || 'day';
    const sky = atm === 'dusk' ? C.dusk : atm === 'night' ? C.night : atm === 'rain' ? C.rain : C.sky;
    // skyScene installe fond + brouillard + lumière hémisphérique + soleil.
    // (Oublier cet éclairage rendait les matériaux Standard quasi noirs → « animation trop sombre ».)
    const sun = skyScene(scene, sky, 30, 160);
    if (atm === 'dusk') { sun.intensity = 2.1; sun.color.set(new THREE.Color(0xffdca8)); }
    else if (atm === 'night') { sun.intensity = 0.55; sun.color.set(new THREE.Color(0xa9bdff)); }
    ground(scene, atm === 'night' ? 0x27351f : C.grass);
    roadStrip(scene, 8, 300);
    dashedCenter(scene, 300);
    buildings(scene, 1); buildings(scene, -1);
    trees(scene, [-7, 7, -8, 8], [-40, -10, 30, 70]);
    if (options.limit) sign(scene, 'speed', 6, 6, { value: options.limit });
    else sign(scene, 'manditory', -6, 26);
    const car = makeCar(C.car[0]); scene.add(car);
    const other = makeCar(C.car[1]); other.rotation.y = Math.PI; other.position.set(2, 0, -60); scene.add(other);
    eng.focus = car;
    let rain = null;
    if (atm === 'rain') {
        const n = 900, pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 60; pos[i * 3 + 1] = Math.random() * 25; pos[i * 3 + 2] = (Math.random() - 0.5) * 60; }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        rain = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xaac6dd, size: 0.08, transparent: true, opacity: 0.8 }));
        scene.add(rain);
    }
    let t = 0;
    eng.tick = dt => {
        t += dt;
        car.position.z = ((t * 16 + 80) % 240) - 120;
        car.position.x = -1.9 + Math.sin(t * 1.3) * 0.05;
        other.position.z = ((t * 13) % 240) - 120;
        if (!eng.orbit.state.dragging) { eng.orbit.state.theta += dt * 0.08; eng.orbit.apply(); }
        if (rain) {
            const p = rain.geometry.attributes.position;
            for (let i = 0; i < p.count; i++) { p.setY(i, p.getY(i) - dt * 22); if (p.getY(i) < 0) p.setY(i, 25); }
            p.needsUpdate = true;
        }
    };
    return { sun };
}

function sceneSpeed(eng, options) {
    const scene = eng.scene.scene;
    skyScene(scene, C.sky, 30, 170);
    ground(scene);
    roadStrip(scene, 14, 300);
    dashedCenter(scene, 300, 0, 0, 0, C.line, 3, 2);
    const limits = [130, 110, 80, 50];
    const zPos = [-100, -40, 20, 80];
    const signs = limits.map((v, i) => {
        const s = sign(scene, 'speed', 8.5, zPos[i], { value: v });
        s.userData.speedValue = v;
        return s;
    });
    const glow = new THREE.Mesh(
        new THREE.RingGeometry(0.92, 1.22, 40),
        new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.95 }));
    scene.add(glow);
    const hi = signs.find(s => Number(options.limit) === s.userData.speedValue) || null;
    const car = makeCar(C.car[3]); scene.add(car);
    eng.focus = car;
    let t = 0;
    eng.tick = dt => {
        t += dt;
        car.position.set(-1.9, 0, ((t * 22) % 260) - 130);
        const target = hi || signs[Math.floor(t / 2.5) % signs.length];
        glow.visible = true;
        glow.scale.setScalar(1 + 0.12 * Math.sin(t * 4));
        glow.position.set(target.position.x - 0.18, 2.6, target.position.z);
        glow.lookAt(eng.camera.position);
        if (!eng.orbit.state.dragging) { eng.orbit.state.theta = 0.3 + 0.08 * Math.sin(t * 0.3); eng.orbit.apply(); }
    };
}

function sceneIntersection(eng, options) {
    const scene = eng.scene.scene;
    skyScene(scene, C.sky, 25, 150);
    ground(scene);
    roadStrip(scene, 7, 200);                       // axe nord-sud (notre route)
    roadStrip(scene, 7, 200, 0, 0, Math.PI / 2);    // axe est-ouest (route prioritaire)
    const kind = options.sign || 'yield';
    const ourSign = sign(scene, kind, 4.6, 6);
    const carUs = makeCar(C.car[0]); carUs.position.set(-1.7, 0, -60); scene.add(carUs);
    const carCross = makeCar(C.car[1]); carCross.rotation.y = -Math.PI / 2; carCross.position.set(60, 0, 1.7); scene.add(carCross);
    eng.focus = carUs;
    let t = 0;
    const LEN = 14;                                  // distance d'arrêt
    eng.tick = dt => {
        t += dt;
        const cyc = t % 10;
        // voiture transversale (prioritaire) passe en premier
        carCross.position.x = 60 - ((cyc * 14 + 30) % 140);
        // notre voiture : s'arrête à la ligne si cédez/stop, repart quand la voie est libre
        let z;
        if (cyc < 3.2) z = Math.max(-LEN, -60 + cyc * 18);
        else if (cyc < 5.6) z = -LEN;
        else z = Math.min(70, -LEN + (cyc - 5.6) * 22);
        carUs.position.z = z;
        ourSign.children[1].rotation.y = Math.sin(t) * 0.12;
        if (!eng.orbit.state.dragging) { eng.orbit.state.theta += dt * 0.05; eng.orbit.apply(); }
    };
}

function sceneRoundabout(eng) {
    const scene = eng.scene.scene;
    skyScene(scene, C.sky, 25, 150);
    ground(scene);
    const R = 9;
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(4.6, 13.8, 48),
        new THREE.MeshStandardMaterial({ color: C.asphalt, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.receiveShadow = true; scene.add(ring);
    const island = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.5, 36), new THREE.MeshStandardMaterial({ color: C.grass }));
    island.position.y = 0.25; scene.add(island);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 8), new THREE.MeshStandardMaterial({ color: C.tree }));
    crown.position.y = 1.5; island.add(crown);
    // 4 branches d'accès (nord / est / sud / ouest)
    for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        roadStrip(scene, 7, 46, Math.sin(a) * (R + 19), Math.cos(a) * (R + 19), a);
    }
    sign(scene, 'yield', 4.8, -(R + 6));
    const cars = [0, 1, 2].map(i => { const c = makeCar(C.car[i + 1]); scene.add(c); return c; });
    const us = makeCar(C.car[0]); scene.add(us);
    eng.focus = us;
    let t = 0;
    const ringPos = (car, a, radius) => {
        car.position.set(Math.sin(a) * radius, 0, Math.cos(a) * radius);
        car.rotation.y = Math.atan2(Math.cos(a), -Math.sin(a));
    };
    eng.tick = dt => {
        t += dt;
        cars.forEach((c, i) => {
            ringPos(c, -(t * 0.6 + i * 2 * Math.PI / 3), 11.5);   // file extérieure, priorité au rond-point
        });
        const cyc = t % 14;
        if (cyc < 3) {                       // approche (voie de droite, x = +1.7)
            us.position.set(1.7, 0, -(R + 34) + cyc * 7);
            us.rotation.y = 0;
        } else if (cyc < 5) {                // marque le cédez-le-passage
            us.position.set(1.7, 0, -(R + 13));
            us.rotation.y = 0;
        } else if (cyc < 11) {               // s'engage et fait demi-tour du giratoire
            ringPos(us, Math.PI + ((cyc - 5) / 6) * Math.PI, 11.5);
        } else {                             // sort au nord
            us.position.set(1.7, 0, 11.5 + (cyc - 11) * 13);
            us.rotation.y = 0;
        }
        if (!eng.orbit.state.dragging) { eng.orbit.state.phi = 0.85; eng.orbit.state.theta += dt * 0.1; eng.orbit.apply(); }
    };
}

function sceneTrafficLight(eng) {
    const scene = eng.scene.scene;
    skyScene(scene, C.sky, 25, 150);
    ground(scene);
    roadStrip(scene, 9, 220);
    zebra(scene, 0, 2, 9);
    const tl = trafficLight(scene, 6, 8);
    const tl2 = trafficLight(scene, -6, -4); tl2.rotation.y = Math.PI;
    const car = makeCar(C.car[2]); scene.add(car);
    const walker = makeWalker(); scene.add(walker);
    eng.focus = car;
    let t = 0;
    const st = { carZ: -60 };
    eng.tick = dt => {
        t += dt;
        cycleLight(tl, t); cycleLight(tl2, t);
        const phase = t % 8;
        // véhicule : stop au rouge (phases 0-3.2 et 7-8), passe au vert (4-7)
        const carHalted = phase < 3.2 || phase >= 7;
        st.carZ += dt * (carHalted ? (st.carZ < 4 ? 16 : 0) : 26);
        if (st.carZ > 4 && carHalted) st.carZ = 4;
        if (st.carZ > 80) st.carZ = -60;
        car.position.set(-2.2, 0, st.carZ);
        // piéton : traverse pendant la phase rouge du véhicule
        const walking = phase < 3.2;
        const wx = walking ? -6.5 + (phase / 3.2) * 13 : (phase < 4 ? 6.9 : -7.5);
        walker.position.set(wx, 0, 2);
        walker.rotation.y = Math.PI / 2;
        const l = walker.userData.legs;
        const gait = walking ? Math.sin(t * 9) * 0.55 : 0;
        l[0].rotation.x = gait; l[1].rotation.x = -gait;
        if (!eng.orbit.state.dragging) { eng.orbit.state.theta = 0.35 * Math.sin(t * 0.2); eng.orbit.apply(); }
    };
}

function scenePedestrian(eng) {
    const scene = eng.scene.scene;
    skyScene(scene, C.sky, 25, 150);
    ground(scene);
    roadStrip(scene, 8, 220);
    dashedCenter(scene, 220, 0, 60, 0, C.line, 1.2, 1.8);
    zebra(scene, 0, -10, 8);
    sign(scene, 'pedestrian', 5.6, -10);
    const car = makeCar(C.car[4]); scene.add(car);
    const walker = makeWalker(); scene.add(walker);
    eng.focus = car;
    let t = 0;
    eng.tick = dt => {
        t += dt;
        const cyc = t % 9;
        // scénario : le piéton s'engage, la voiture s'arrête avant le passage puis repart
        let carZ;
        if (cyc < 2) carZ = -70 + cyc * 27;                 // approche, freine
        else if (cyc < 6) carZ = -16;                       // arrêt devant le passage
        else carZ = -16 + (cyc - 6) * 22;                   // repart
        car.position.set(-1.9, 0, carZ);
        let wx, walking = false;
        if (cyc < 1.5) wx = -6.8;
        else if (cyc < 5.5) { wx = -6 + ((cyc - 1.5) / 4) * 12.6; walking = true; }
        else wx = 6.9;
        walker.position.set(wx, 0, -10);
        walker.rotation.y = Math.PI / 2;
        const l = walker.userData.legs;
        const gait = walking ? Math.sin(t * 9) * 0.55 : 0;
        l[0].rotation.x = gait; l[1].rotation.x = -gait;
        if (!eng.orbit.state.dragging) { eng.orbit.state.theta += dt * 0.06; eng.orbit.apply(); }
    };
}

function sceneInterfile(eng) {
    const scene = eng.scene.scene;
    skyScene(scene, C.sky, 25, 150);
    ground(scene);
    roadStrip(scene, 12, 260);
    dashedCenter(scene, 260, -3, 0, 0, C.line, 2, 2);
    dashedCenter(scene, 260, 3, 0, 0, C.line, 2, 2);
    const carsL = [], carsR = [];
    for (let i = 0; i < 5; i++) {
        const a = makeCar(C.car[i % C.car.length]); a.position.set(-4.4, 0, -90 + i * 18); scene.add(a); carsL.push(a);
        const b = makeCar(C.car[(i + 2) % C.car.length]); b.position.set(4.4, 0, -84 + i * 18); scene.add(b); carsR.push(b);
    }
    const moto = makeMoto(); scene.add(moto);
    eng.focus = moto;
    let t = 0;
    eng.tick = dt => {
        t += dt;
        carsL.forEach(c => c.position.z += dt * 1.2);
        carsR.forEach(c => c.position.z += dt * 1.0);
        carsL.forEach(c => { if (c.position.z > 90) c.position.z = -100; });
        carsR.forEach(c => { if (c.position.z > 90) c.position.z = -100; });
        moto.position.z = ((t * 9) % 220) - 110;
        moto.position.x = Math.sin(moto.position.z * 0.16) * 3.0;
        moto.rotation.y = Math.cos(moto.position.z * 0.16) * 0.28;
        if (!eng.orbit.state.dragging) { eng.orbit.state.theta = -0.25 + 0.1 * Math.sin(t * 0.3); eng.orbit.apply(); }
    };
}

/* ---------- engine ---------- */
const DEFAULTS = {
    road: { theta: 0.55, phi: 1.15, r: 34, target: [0, 1, -20] },
    speed: { theta: 0.35, phi: 1.2, r: 40, target: [4, 2, 10] },
    intersection: { theta: 0.6, phi: 1.05, r: 30, target: [0, 0, 0] },
    roundabout: { theta: 0.4, phi: 0.9, r: 42, target: [0, 1, 0] },
    trafficlight: { theta: -0.7, phi: 1.1, r: 26, target: [0, 1, 0] },
    pedestrian: { theta: 0.9, phi: 1.15, r: 28, target: [0, 1, -10] },
    interfile: { theta: 0.1, phi: 1.1, r: 34, target: [0, 1, 0] },
};

const SCENES = {
    road: sceneRoad, speed: sceneSpeed, intersection: sceneIntersection,
    roundabout: sceneRoundabout, trafficlight: sceneTrafficLight,
    pedestrian: scenePedestrian, interfile: sceneInterfile,
};

const registry = new Map();
let nextId = 1;

export function create(canvasId, type, options = {}) {
    // Respecte « préférence : animations réduites » (accessibilité + économie mobile)
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return -1;
    const canvas = document.getElementById(canvasId);
    if (!canvas) return -1;
    const factory = SCENES[type] || sceneRoad;
    const renderer = makeRenderer(canvas);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);

    const eng = { scene: { scene, sun: null }, renderer, camera, canvas, tick: null, orbit: null, raf: 0, ro: null };
    eng.orbit = attachOrbit(camera, canvas, DEFAULTS[type] || DEFAULTS.road);

    // faces de panneaux orientées vers la caméra
    const faceBillboards = [];
    factory(eng, options);

    scene.traverse(o => { if (o.userData && o.userData.isSignFace) faceBillboards.push(o); });

    const resize = () => {
        const w = canvas.clientWidth || 640, h = canvas.clientHeight || 300;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    eng.ro = ro;

    const clock = new THREE.Timer();
    const loop = () => {
        eng.raf = requestAnimationFrame(loop);
        clock.update();
        const dt = Math.min(clock.getDelta(), 0.05);
        if (eng.tick) eng.tick(dt);
        const camPos = camera.position;
        for (const f of faceBillboards) f.parent && f.parent.lookAt(camPos.x, f.getWorldPosition(new THREE.Vector3()).y, camPos.z);
        renderer.render(scene, camera);
    };
    loop();

    const id = nextId++;
    registry.set(id, eng);
    return id;
}

/**
 * Retour de réponse : dôme pulsant au-dessus du véhicule "sujet" de la scène.
 * outcome = 'correct' (vert) | 'wrong' (rouge) | 'none' (masque)
 */
export function setOutcome(id, outcome) {
    const eng = registry.get(id);
    if (!eng) return;
    if (!outcome || outcome === 'none') { eng.outcome = null; if (eng.dome) eng.dome.visible = false; return; }
    if (!eng.dome) {
        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(1.9, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0x00c853, transparent: true, opacity: 0.45, depthWrite: false }));
        dome.visible = false;
        eng.scene.scene.add(dome);
        eng.dome = dome;
        const baseTick = eng.tick;
        eng.tick = dt => {
            if (baseTick) baseTick(dt);
            const d = eng.dome;
            if (eng.outcome && eng.focus) {
                eng.outcomeT += dt;
                d.visible = true;
                d.position.set(eng.focus.position.x, 0.05, eng.focus.position.z);
                const pulse = 1 + 0.10 * Math.sin(eng.outcomeT * 6);
                d.scale.setScalar(pulse);
                d.material.opacity = 0.32 + 0.18 * Math.sin(eng.outcomeT * 6);
            } else {
                d.visible = false;
            }
        };
    }
    eng.outcome = outcome;
    eng.outcomeT = 0;
    eng.dome.material.color.set(new THREE.Color(outcome === 'wrong' ? 0xff3b30 : 0x00c853));
}

export function dispose(id) {
    const eng = registry.get(id);
    if (!eng) return;
    registry.delete(id);
    cancelAnimationFrame(eng.raf);
    eng.ro && eng.ro.disconnect();
    eng.orbit && eng.orbit.cleanup();
    eng.scene.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
        }
    });
    eng.renderer.dispose();
}
