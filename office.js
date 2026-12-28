// Inside the offices: the same floor, dressed differently for each employer.
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderer, mat, surface, makePerson, windowGlass, Kit } from './engine.js?v=15';

const U = 1.7;                                  // units per metre in here
const W = 26, D = 19, H = 5.6, BACK = -D / 2;

export function buildOffices(A, world, buildingX, CONFIG) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fb0c2);
  { const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55; }
  const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.2, 120);

  // daylight through the windows + warm ceiling light
  const sun = new THREE.DirectionalLight(0xffdcb0, 2.6);
  sun.position.set(9, 9, BACK - 9); sun.target.position.set(-2, 0, 1); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 45 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 4; scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8b8279, 0.9));
  const key = new THREE.SpotLight(0xffeeda, 95, 0, 0.8, 0.8, 1.6); key.position.set(-0.5, H - 0.1, 6.5); key.target.position.set(-4.6, 1.4, 1.8); scene.add(key, key.target);

  // the view: a snapshot of our own city taken from an upper floor
  const views = buildingX.map((x) => {
    const rt = new THREE.WebGLRenderTarget(1024, 384, { type: THREE.HalfFloatType });
    const c = new THREE.PerspectiveCamera(38, 1024 / 384, 1, 520); c.position.set(x + 9, 30, 6); c.lookAt(x + 13, 27, -120);
    renderer.setRenderTarget(rt); renderer.render(world.scene, c); renderer.setRenderTarget(null); return rt.texture;
  });
  const viewMat = new THREE.MeshBasicMaterial({ map: views[0], color: new THREE.Color(1.7, 1.65, 1.6) });
  const view = new THREE.Mesh(new THREE.PlaneGeometry(46, 17.2), viewMat); view.position.set(4, 5.0, BACK - 7); scene.add(view);

  const M = {
    white: mat(0xeceae5, { roughness: 0.75 }), ceil: mat(0xf4f3f0, { roughness: 0.95 }), dark: mat(0x23262a, { roughness: 0.5, metalness: 0.5 }), plastic: mat(0x1a1b1e, { roughness: 0.55 }),
    metal: mat(0xaeb2b7, { roughness: 0.3, metalness: 0.95 }), oak: surface(A.wood_c, null, 3, { color: 0xc09468, roughness: 0.5 }), top: mat(0xe9e6df, { roughness: 0.45 }), fabric: mat(0x363b43, { roughness: 0.95 }),
    light: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6ea, emissiveIntensity: 1.7 }),
  };
  const carpet = (c) => { const k = document.createElement('canvas'); k.width = k.height = 256; const g = k.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } g.strokeStyle = 'rgba(0,0,0,.12)'; g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.4, 0.4); t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); };
  const oakFloor = surface(A.wood_c, null, 5, { color: 0xbf9871, roughness: 0.4 });
  const themes = [
    { floor: carpet('#6b7078'), wall: surface(A.plaster_c, A.plaster_n, 4, { color: 0xd9d4ca }) },
    { floor: oakFloor, wall: surface(A.brick_c, A.brick_n, 5, { color: 0xb9a89e }) },
    { floor: carpet('#4b525c'), wall: surface(A.wood_c, null, 4, { color: 0x8c6a4e, roughness: 0.55 }) },
    { floor: oakFloor, wall: surface(A.plaster_c, A.plaster_n, 4, { color: 0xe6e9ec }) },
  ];

  // shell
  const flat = (w, h, m, x, y, z, rx, ry) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.receiveShadow = true; scene.add(o); return o; };
  const floor = flat(W, D, themes[0].floor, 0, 0, 0, -Math.PI / 2, 0);
  const LEFT = 9.4;                              // solid feature wall on the left, glazing on the right
  const feature = flat(LEFT, H, themes[0].wall, -W / 2 + LEFT / 2, H / 2, BACK, 0, 0);
  const side = flat(D, H, M.white, -W / 2, H / 2, 0, 0, Math.PI / 2);
  flat(D, H, M.white, W / 2, H / 2, 0, 0, -Math.PI / 2); flat(W, D, M.ceil, 0, H, 0, Math.PI / 2, 0);
  const k = new Kit();
  for (let i = 0; i <= 5; i++) k.box(M.dark, 0.13, H, 0.2, -W / 2 + LEFT + (i * (W - LEFT)) / 5, H / 2, BACK);
  k.box(M.dark, W - LEFT, 0.12, 0.2, -W / 2 + LEFT + (W - LEFT) / 2, 0.55, BACK); k.box(M.white, W - LEFT, 0.5, 0.35, -W / 2 + LEFT + (W - LEFT) / 2, 0.25, BACK + 0.05); k.box(M.dark, W - LEFT, 0.25, 0.25, -W / 2 + LEFT + (W - LEFT) / 2, H - 0.1, BACK);
  for (const [x, z] of [[-W / 2 + LEFT, BACK + 0.4], [6.5, -3.2]]) k.box(M.white, 0.75, H, 0.75, x, H / 2, z);
  for (let x = -10; x <= 11; x += 4.2) for (const z of [-6.4, -1.6, 3.2]) { k.box(M.light, 2.4, 0.04, 0.28, x, H - 0.02, z); }
  for (let x = -W / 2 + 0.7; x < W / 2; x += 1.4) k.box(M.ceil, 0.03, 0.03, D, x, H - 0.015, 0);
  k.box(M.white, 0.06, 0.2, D, -W / 2 + 0.03, 0.1, 0);
  // low cabinets with books and plants under the sign
  k.box(M.oak, 6.4, 1.15, 0.75, -W / 2 + 4.4, 0.6, BACK + 0.45); for (let i = 0; i < 4; i++) k.box(M.dark, 0.02, 1.0, 0.77, -W / 2 + 1.9 + i * 1.6, 0.6, BACK + 0.45);
  [0x8c3b2e, 0x2f4a5c, 0xc9b26a, 0x3d5a45, 0x8a8f96].forEach((c, i) => k.box(mat(c), 0.1 + 0.02 * (i % 3), 0.5 - 0.05 * (i % 2), 0.36, -W / 2 + 2.1 + i * 0.15, 1.43, BACK + 0.45));

  // furniture helpers
  const group = () => { const g = new THREE.Group(); scene.add(g); return g; };
  const add = (g, geo, m, x, y, z, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const RB = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
  const DY = 0.74 * U;
  const chairGeo = { seat: RB(0.86, 0.15, 0.86, 0.07), back: RB(0.11, 1.05, 0.8, 0.05), leg: new THREE.CylinderGeometry(0.05, 0.06, 0.55, 12), foot: RB(0.5, 0.05, 0.08, 0.02) };
  const chair = (parent, x, z, ry) => { const c = new THREE.Group(); add(c, chairGeo.seat, M.fabric, 0, 0.73, 0); add(c, chairGeo.back, M.fabric, -0.48, 1.42, 0, 0, 0.13); add(c, chairGeo.leg, M.metal, 0, 0.4, 0); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; add(c, chairGeo.foot, M.plastic, Math.cos(a) * 0.25, 0.1, Math.sin(a) * 0.25, -a); } c.position.set(x, 0, z); c.rotation.y = ry; parent.add(c); };
  const scr = (seed) => { const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d'); g.fillStyle = '#0d1420'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#18222f'; g.fillRect(0, 0, 512, 24); g.fillRect(0, 24, 96, 264); let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 14; i++) { let x = 112 + Math.floor(r() * 3) * 16; for (let j = 0; j < 1 + r() * 4; j++) { const w = 20 + r() * 70; g.fillStyle = ['#7dd3fc', '#e2e8f0', '#4ade80', '#fbbf24', '#94a3b8', '#c084fc'][Math.floor(r() * 6)]; g.fillRect(x, 38 + i * 17, w, 7); x += w + 9; } g.fillStyle = '#516074'; g.fillRect(12, 40 + i * 17, 30 + r() * 44, 5); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t }); };
  const screenMats = [11, 47, 93].map(scr);
  const monitor = (parent, x, z, ry, i) => { const g = new THREE.Group(); add(g, RB(0.05, 0.72, 1.2, 0.02), M.plastic, 0, DY + 0.72, 0); const p = add(g, new THREE.PlaneGeometry(1.14, 0.65), screenMats[i % 3], -0.032, DY + 0.72, 0, -Math.PI / 2); p.castShadow = false; add(g, RB(0.05, 0.4, 0.09, 0.02), M.metal, 0.08, DY + 0.24, 0); add(g, RB(0.32, 0.025, 0.42, 0.01), M.metal, 0.05, DY + 0.05, 0); add(g, RB(0.2, 0.03, 0.62, 0.012), M.plastic, -0.55, DY + 0.055, 0); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g); };
  const desk = (parent, x, z, len, dep = 1.45) => { add(parent, RB(dep, 0.07, len, 0.025), M.top, x, DY, z); for (const a of [-1, 1]) for (const b of [-1, 1]) add(parent, RB(0.08, DY, 0.08, 0.01), M.metal, x + a * (dep / 2 - 0.1), DY / 2, z + b * (len / 2 - 0.12)); };
  const laptop = (parent, x, z, ry, m) => { const g = A.props.scene.getObjectByName('laptop').clone(true), s = A.props.scene.getObjectByName('screen').clone(true); for (const o of [g, s]) { o.position.set(x, DY + 0.036, z); o.rotation.y = ry; o.scale.setScalar(U); o.traverse((q) => { if (q.isMesh) { q.castShadow = o === g; if (o === s) q.material = m; } }); parent.add(o); } };
  const person = (parent, gltf, clip, x, z, ry, y = 0) => { const p = makePerson(gltf, U); p.clip = clip; p.root.position.set(x, y, z); p.root.rotation.y = ry; parent.add(p.root); p.update(Math.random() * 4, clip); return p; };
  const plant = (parent, x, z, h) => { add(parent, new THREE.CylinderGeometry(0.42, 0.33, 0.75, 22), M.white, x, 0.38, z); const g = A.trees.scene.getObjectByName('Bush_1').clone(true); g.scale.setScalar(h / 27); g.position.set(x, 0.72, z); g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.metalness = 0; o.material.transparent = false; if (/leaves/.test(o.name)) { o.material.alphaTest = 0.45; o.material.side = THREE.DoubleSide; o.material.color.set(0x8fae66); } o.castShadow = true; } }); parent.add(g); };

  // ── open-plan team area (always there) ──
  const team = group(); const crowd = [];
  desk(team, 0.4, -4.6, 5.0, 2.9); desk(team, 7.6, -5.6, 4.4, 2.9);
  add(team, RB(0.06, 0.55, 4.8, 0.02), M.fabric, 0.4, DY + 0.32, -4.6); add(team, RB(0.06, 0.55, 4.2, 0.02), M.fabric, 7.6, DY + 0.32, -5.6);
  [[0.12, -5.8, 0], [0.12, -3.4, 1], [7.32, -6.6, 2], [7.32, -4.6, 0]].forEach(([x, z, i]) => { monitor(team, x, z, 0, i); chair(team, x - 1.75, z, 0); });
  [[0.68, -5.8, 1], [0.68, -3.4, 2], [7.88, -6.6, 0]].forEach(([x, z, i]) => { monitor(team, x, z, Math.PI, i); chair(team, x + 1.75, z, Math.PI); });
  crowd.push(person(team, A.colleague, 'desk', -1.68, -5.8, Math.PI / 2), person(team, A.driver, 'desk', 2.48, -3.4, -Math.PI / 2), person(team, A.suit, 'desk', 5.52, -4.6, Math.PI / 2));
  plant(team, -W / 2 + 0.95, -4.8, 2.7); plant(team, 4.4, BACK + 1.0, 2.4);

  // ── his own desk ──
  const own = group();
  desk(own, -3.75, 1.9, 3.5, 1.55); chair(own, -5.05, 1.9, 0);
  const lapCanvas = document.createElement('canvas'); lapCanvas.width = 640; lapCanvas.height = 400; const lapTex = new THREE.CanvasTexture(lapCanvas); lapTex.colorSpace = THREE.SRGBColorSpace;
  const lapMat = new THREE.MeshBasicMaterial({ map: lapTex });
  laptop(own, -3.85, 1.9, 0, lapMat); monitor(own, -3.35, 0.75, -0.28, 1);
  add(own, new THREE.CylinderGeometry(0.075, 0.07, 0.17, 20), mat(0xf2efe8, { roughness: 0.3 }), -3.9, DY + 0.12, 2.85); add(own, RB(0.42, 0.03, 0.3, 0.01), mat(0x20242a), -3.9, DY + 0.05, 3.3);
  const bag = A.props.scene.getObjectByName('backpack').clone(true); bag.scale.setScalar(U); bag.position.set(-5.3, 0.42, 3.25); bag.rotation.set(0.12, 0.5, 0); bag.traverse((o) => { o.castShadow = true; }); own.add(bag);
  const me = person(own, A.me, 'desk', -5.1, 1.9, Math.PI / 2, -0.02);

  // ── leading a team meeting ──
  const meet = group(); const attendees = [];
  add(meet, RB(4.6, 0.08, 2.0, 0.03), M.oak, -2.6, DY, 1.7); for (const x of [-4.2, -1.0]) add(meet, RB(0.12, DY, 1.3, 0.02), M.dark, x, DY / 2, 1.7);
  for (const [g, x, z, ry] of [[A.colleague, -3.4, 0.05, 0], [A.suit, -1.7, 0.05, 0], [A.driver, 0.55, 1.7, -Math.PI / 2]]) { chair(meet, x, z, ry - Math.PI / 2); attendees.push(person(meet, g, 'desk', x, z, ry)); }
  laptop(meet, -4.1, 2.3, 0.25, lapMat); add(meet, RB(0.42, 0.02, 0.3, 0.01), M.white, -1.7, DY + 0.05, 1.05); add(meet, RB(0.42, 0.02, 0.3, 0.01), M.white, -0.6, DY + 0.05, 1.7);
  const tvC = document.createElement('canvas'); tvC.width = 960; tvC.height = 540; const tvT = new THREE.CanvasTexture(tvC); tvT.colorSpace = THREE.SRGBColorSpace;
  { const tv = new THREE.Group(); add(tv, RB(0.08, 1.75, 3.0, 0.03), M.plastic, 0, 2.5, 0); add(tv, new THREE.PlaneGeometry(2.9, 1.63), new THREE.MeshBasicMaterial({ map: tvT }), 0.046, 2.5, 0, Math.PI / 2).castShadow = false; for (const s of [-1, 1]) add(tv, RB(0.09, 1.8, 0.09, 0.02), M.metal, -0.08, 0.95, s * 0.7); add(tv, RB(0.9, 0.06, 1.9, 0.02), M.metal, -0.05, 0.05, 0); tv.position.set(-8.6, 0, -0.6); tv.rotation.y = -0.5; meet.add(tv); }
  const lead = person(meet, A.me, 'present', -6.4, 1.4, Math.PI / 2 - 0.45);

  // ── one sign per company ──
  const signs = CONFIG.companies.map((c) => {
    const g = group(), col = new THREE.Color(c.color);
    const face = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.4 }), edge = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.7 });
    const t = new TextGeometry(c.short || c.name, { font: A.font, size: 0.72, depth: 0.12, curveSegments: 6 }); t.computeBoundingBox(); const w = t.boundingBox.max.x, s = Math.min(1, 6.6 / w);
    add(g, RB(7.4, 1.65, 0.1, 0.03), M.dark, -W / 2 + 4.5, 3.75, BACK + 0.08);
    const o = add(g, t, [face, edge], -W / 2 + 4.5 - (w * s) / 2, 3.52, BACK + 0.14); o.scale.set(s, s, 1); add(g, RB(7.4, 0.05, 0.05, 0.01), edge, -W / 2 + 4.5, 2.95, BACK + 0.14); return g;
  });

  const MONO = 'ui-monospace, Menlo, Consolas, monospace', SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  let shown = -1;
  function enter(i) {
    if (shown === i) return; shown = i;
    const c = CONFIG.companies[i], th = themes[i % 4], meeting = c.office === 'meeting';
    floor.material = th.floor; feature.material = th.wall; viewMat.map = views[i]; signs.forEach((g, j) => { g.visible = i === j; });
    own.visible = !meeting; meet.visible = meeting;
    const g = lapCanvas.getContext('2d'); g.fillStyle = '#0a0f18'; g.fillRect(0, 0, 640, 400); g.fillStyle = '#151d2a'; g.fillRect(0, 0, 640, 40); ['#ef4444', '#facc15', '#22c55e'].forEach((q, n) => { g.fillStyle = q; g.beginPath(); g.arc(24 + n * 24, 20, 7, 0, 7); g.fill(); });
    g.font = `600 21px ${MONO}`; ['$ whoami', 'abhinav.khanna', '$ nmap -sV staging.local', '[*] 3 services found', '$ ./run-tests --owasp', '[+] report.md written', '$ _'].forEach((l, n) => { g.fillStyle = l[0] === '$' ? '#7dd3fc' : l[0] === '[' ? '#4ade80' : '#e2e8f0'; g.fillText(l, 26, 84 + n * 44); }); lapTex.needsUpdate = true;
    const q = tvC.getContext('2d'); q.fillStyle = '#f7f8fa'; q.fillRect(0, 0, 960, 540); q.fillStyle = c.color; q.fillRect(0, 0, 960, 14); q.fillStyle = '#17202c'; q.font = `800 54px ${SANS}`; q.fillText('Security team stand-up', 56, 118); [['Yesterday', 'Reviews closed, retests done'], ['Today', 'Threat model, pentest kick-off'], ['Blockers', 'None']].forEach(([a, b], n) => { q.fillStyle = c.color; q.fillRect(56, 190 + n * 108, 10, 74); q.fillStyle = '#17202c'; q.font = `700 36px ${SANS}`; q.fillText(a, 88, 222 + n * 108); q.fillStyle = '#5b6675'; q.font = `500 30px ${SANS}`; q.fillText(b, 88, 260 + n * 108); }); tvT.needsUpdate = true;
  }
  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  return {
    scene, camera,
    update(i, dt, time, narrow, progress) {
      enter(i);
      const meeting = meet.visible, dx = (progress - 0.5) * 1.2;
      if (meeting) { if (narrow) { pos.set(-1.4 + dx, 3.5, 11.8); look.set(-5.7, 0.9, 0); } else { pos.set(1.6 + dx, 3.0, 9.0); look.set(-2.3, 1.75, -0.6); } }
      else if (narrow) { pos.set(0.4 + dx, 3.3, 9.0); look.set(-5.0, 0.9, 0.6); } else { pos.set(0.7 + dx, 2.75, 7.9); look.set(-2.75, 1.65, -0.8); }
      camera.position.copy(pos); camera.lookAt(look);
      for (const p of crowd) p.update(dt, p.clip, 0.6);
      if (meeting) { lead.update(dt, 'present', 1); for (const p of attendees) p.update(dt, p.clip, 0.5); } else me.update(dt, 'desk', 0.7);
    },
  };
}
