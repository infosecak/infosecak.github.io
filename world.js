// The street: road, offices, house, trees, people and vehicles.
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { S, Kit, mat, surface, windowGlass, makePerson } from './engine.js?v=15';

const rand = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };

export function buildWorld(A, L, CONFIG) {
  const { ROAD_Z, FRONT_Z, START_X, buildingX, HOUSE_X, HEIGHTS } = L;
  const COMPANIES = CONFIG.companies;
  const rnd = rand(42);
  const scene = new THREE.Scene();
  A.sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = scene.background = A.sky;
  const TURN = 3.2;                                  // which part of the sky sits behind the buildings
  scene.backgroundRotation.set(0, TURN, 0); scene.environmentRotation.set(0, TURN, 0);
  scene.backgroundIntensity = 0.8; scene.environmentIntensity = 0.95;
  scene.fog = new THREE.Fog(0xb9b9c0, 70, 330);

  const sun = new THREE.DirectionalLight(0xffd2a0, 4.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 40, bottom: -30, near: 1, far: 170 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const { props } = A;
  const SUN_DIR = new THREE.Vector3(-0.62, 0.52, 0.60).normalize();
  function aimSun(x, z) {
    const sx = Math.round(x * 2) / 2;                // snap so shadows don't shimmer
    sun.target.position.set(sx, 0, z); sun.position.set(sx, 0, z).addScaledVector(SUN_DIR, 80);
  }

  // ── materials ──
  const M = {
    asphalt: surface(A.asphalt_c, A.asphalt_n, 6, { roughness: 0.92, normalStrength: 0.7 }),
    paver: surface(A.paver_c, A.paver_n, 3.4, { roughness: 0.88 }),
    curb: surface(A.plaster_c, A.plaster_n, 2, { color: 0xa9a69f, roughness: 0.9 }),
    grass: surface(A.grass_c, null, 9, { color: 0xb7b08a, roughness: 1 }),
    brick: surface(A.brick_c, A.brick_n, 5.2, { color: 0xc9b8ae, roughness: 0.92 }),
    concrete: surface(A.plaster_c, A.plaster_n, 4, { color: 0xb8b4ac, roughness: 0.88 }),
    stone: surface(A.plaster_c, A.plaster_n, 3, { color: 0xd8d2c6, roughness: 0.75 }),
    white: surface(A.plaster_c, A.plaster_n, 5, { color: 0xf1efe9, roughness: 0.7, normalStrength: 0.5 }),
    wood: surface(A.wood_c, null, 3.2, { color: 0xc99a6c, roughness: 0.55 }),
    alu: mat(0x8d9297, { metalness: 0.9, roughness: 0.38 }),
    dark: mat(0x1c1f23, { metalness: 0.6, roughness: 0.45 }),
    bronze: mat(0x4b4037, { metalness: 0.75, roughness: 0.42 }),
    roof: mat(0x55585a, { roughness: 0.95 }),
    paint: mat(0xd9d5c4, { roughness: 0.75 }),
    yellow: mat(0xc99a2a, { roughness: 0.7 }),
    soil: mat(0x3b2f26, { roughness: 1 }),
  };

  // ── ground ──
  const x0 = START_X - 90, x1 = HOUSE_X + 90, len = x1 - x0, mid = (x0 + x1) / 2;
  const CURB = ROAD_Z + 1.1, FAR = CURB + 9.4, DROP = 0.17;
  {
    const k = new Kit();
    k.box(M.asphalt, len, 0.1, FAR - CURB, mid, -DROP - 0.05, (CURB + FAR) / 2);
    k.box(M.curb, len, DROP + 0.12, 0.24, mid, -DROP / 2 - 0.03, CURB - 0.02);
    k.box(M.curb, len, DROP + 0.12, 0.24, mid, -DROP / 2 - 0.03, FAR + 0.02);
    k.box(M.paver, len, 0.1, CURB - 0.14 - (ROAD_Z - 2.3), mid, -0.05, (CURB - 0.14 + ROAD_Z - 2.3) / 2);
    k.box(M.paver, len, 0.1, 3.2, mid, -0.05, FAR + 1.74);
    k.box(M.curb, len, 0.14, 0.16, mid, -0.02, ROAD_Z - 2.36);
    const zc = (CURB + FAR) / 2;
    for (let x = x0; x < x1; x += 6) k.box(M.paint, 2.8, 0.012, 0.15, x, -DROP + 0.006, zc);
    for (const z of [CURB + 0.42, FAR - 0.42]) k.box(M.yellow, len, 0.012, 0.13, mid, -DROP + 0.006, z);
    // drain covers + zebra crossings between offices
    for (let x = x0 + 9; x < x1; x += 21) { k.box(M.dark, 1.0, 0.014, 0.42, x, -DROP + 0.007, CURB + 0.36); }
    // forecourts and entrance paths
    for (const bx of [...buildingX]) k.box(M.paver, 20, 0.1, ROAD_Z - 2.44 - FRONT_Z, bx, -0.045, (ROAD_Z - 2.44 + FRONT_Z) / 2);
    k.box(M.stone, 4, 0.1, ROAD_Z - 2.44 - FRONT_Z, HOUSE_X, -0.045, (ROAD_Z - 2.44 + FRONT_Z) / 2);
    k.build(scene, false);
    for (const [w, d, z] of [[len, 170, ROAD_Z - 2.44 - 85], [len, 90, FAR + 3.34 + 45]]) {
      const g = new THREE.PlaneGeometry(w, d); const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
      const m = new THREE.Mesh(g, M.grass); m.rotation.x = -Math.PI / 2; m.position.set(mid, -0.03, z); m.receiveShadow = true; scene.add(m);
    }
  }

  // ── street lamps, benches, bins ──
  const lampX = [];
  for (let x = buildingX[0] - 32; x < HOUSE_X + 40; x += 32) lampX.push(x - 13.2);
  {
    const k = new Kit();
    const bulb = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 3 });
    for (const x of lampX) {
      const z = CURB - 0.5;
      k.cyl(M.dark, 0.16, 0.2, 0.5, x, 0.25, z).cyl(M.dark, 0.07, 0.11, 8.4, x, 4.4, z, 12);
      for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI / 2; k.cyl(M.dark, 0.055, 0.055, 0.36, x, 8.55 + Math.sin(a) * 0.8, z + (1 - Math.cos(a)) * 1.5, 8, [Math.atan2(Math.sin(a) * 1.5, Math.cos(a) * 0.8), 0, 0]); }
      k.box(M.dark, 0.34, 0.12, 1.2, x, 9.36, z + 1.9); k.box(bulb, 0.24, 0.03, 0.8, x, 9.29, z + 1.95);
    }
    const slat = M.wood;
    for (const bx of buildingX) {
      const x = bx + 15.8, z = ROAD_Z - 1.75;
      for (let i = 0; i < 4; i++) k.box(slat, 2.6, 0.06, 0.13, x, 0.66, z - 0.28 + i * 0.17);
      for (let i = 0; i < 3; i++) k.box(slat, 2.6, 0.13, 0.05, x, 0.86 + i * 0.17, z - 0.42 - i * 0.04);
      for (const s of [-1, 1]) { k.box(M.dark, 0.07, 0.64, 0.5, x + s * 1.05, 0.32, z - 0.05); k.box(M.dark, 0.06, 0.75, 0.06, x + s * 1.05, 0.95, z - 0.46, null); }
      k.cyl(M.dark, 0.3, 0.27, 1.05, x + 2.3, 0.53, z, 20); k.cyl(M.alu, 0.31, 0.31, 0.06, x + 2.3, 1.08, z, 20);
    }
    k.build(scene);
  }

  // ── trees and shrubs (instanced) ──
  const kinds = {};
  A.trees.scene.updateMatrixWorld(true);
  for (const g of ['Ash_Medium', 'Oak_Medium', 'Aspen_Medium', 'Bush_1'].map((n) => A.trees.scene.getObjectByName(n))) {
    kinds[g.name] = []; const b = new THREE.Box3().setFromObject(g);
    g.traverse((o) => { if (o.isMesh) {
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const leaf = o.material.alphaTest > 0 || o.material.transparent || /leaves/.test(o.name + o.parent.name);
      const m = o.material.clone(); m.roughness = 0.95; m.metalness = 0;
      if (leaf) { m.transparent = false; m.alphaTest = 0.45; m.side = THREE.DoubleSide; m.color.set(/Aspen/.test(g.name) ? 0xdcd68a : 0xd2dc9c); }
      kinds[g.name].push({ geo, m, h: b.max.y });
    } });
  }
  const placed = {};
  const plant = (kind, x, z, h, y = 0) => { (placed[kind] ??= []).push([x, y, z, h, rnd() * 6.28]); };
  const gaps = [buildingX[0] - 16, ...buildingX.map((b) => b + 16)];
  for (const gx of gaps) {
    plant(rnd() < 0.5 ? 'Ash_Medium' : 'Oak_Medium', gx - 3.4 + rnd(), -1.2 - rnd() * 2, 10 + rnd() * 2.5);
    plant('Aspen_Medium', gx + 2.6 + rnd(), -5 - rnd() * 4, 10 + rnd() * 3);
    plant('Oak_Medium', gx - 1 + rnd() * 2, -13 - rnd() * 5, 12 + rnd() * 3);
    plant('Ash_Medium', gx + 3 - rnd() * 5, -23 - rnd() * 5, 13 + rnd() * 3);
    for (let i = 0; i < 5; i++) plant('Bush_1', gx - 5 + i * 2.4 + rnd(), 0.2 - rnd() * 0.8, 1.2 + rnd() * 0.5);
  }
  for (let x = x0 + 10; x < x1; x += 7) {
    if (x < gaps[0] - 6 || x > HOUSE_X + 12) { plant(rnd() < 0.5 ? 'Ash_Medium' : 'Aspen_Medium', x + rnd() * 3, -3 - rnd() * 14, 10 + rnd() * 4); }
    plant('Aspen_Medium', x + rnd() * 4, -36 - rnd() * 12, 12 + rnd() * 5);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) plant('Bush_1', HOUSE_X + s * (3.4 + i * 1.7), FRONT_Z + 0.9 + rnd() * 0.5, 1.3 + rnd() * 0.5);
  plant('Aspen_Medium', HOUSE_X - 9.6, -2.5, 11);

  // ── offices ──
  const planters = new Kit();
  const makeOffice = (company, x, h, i) => {
    const group = new THREE.Group(); scene.add(group);
    const accent = new THREE.Color(company.color);
    const style = [
      { pier: M.concrete, span: M.concrete, bay: 4.25, pierW: 0.55, pierD: 0.55, spanH: 1.35, spanD: 0.42, sub: 3, tint: 0x5f7580, frame: M.dark },
      { pier: M.brick, span: M.brick, bay: 3.4, pierW: 1.25, pierD: 0.5, spanH: 1.45, spanD: 0.44, sub: 2, tint: 0x66767c, frame: M.stone },
      { pier: M.dark, span: M.dark, bay: 1.7, pierW: 0.13, pierD: 0.26, spanH: 0.5, spanD: 0.12, sub: 1, tint: 0x6a8b9d, frame: M.alu },
      { pier: M.white, span: M.alu, bay: 2.125, pierW: 0.24, pierD: 0.95, spanH: 0.62, spanD: 0.22, sub: 1, tint: 0x6d8a90, frame: M.alu },
    ][i % 4];
    const W = 17, D = 14, G = 5.4, FH = 4.0;
    const floors = Math.max(3, Math.round((h - G) / FH)), top = G + floors * FH;
    const k = new Kit();
    const glass = windowGlass({ room: [4.25, FH, 7], origin: [x - W / 2, G], tint: style.tint, lit: 0.62 });
    const lobby = windowGlass({ room: [W, G, 9], origin: [x - W / 2, 0], tint: 0x55666c, lit: 1, reflect: 0.8 });
    const pane = (m, w, hh, px, py, pz, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), m); p.position.set(px, py, pz); p.rotation.y = ry; p.receiveShadow = true; group.add(p); };
    pane(glass, W, top - G, x, (top + G) / 2, FRONT_Z);
    for (const s of [-1, 1]) pane(glass, D, top - G, x + s * W / 2, (top + G) / 2, FRONT_Z - D / 2, s * Math.PI / 2);
    // solid core (upper floors + behind the lobby) keeps light out and casts the shadow
    k.box(M.roof, W - 0.1, top - G - 0.05, D - 0.1, x, (top + G) / 2, FRONT_Z - D / 2 - 0.03);
    k.box(M.roof, W - 0.1, G, D - 6.2, x, G / 2, FRONT_Z - 6.1 - (D - 6.2) / 2);
    // façade grid on three sides
    const side = (n, w, place) => {
      const bays = Math.round(w / style.bay), bw = w / bays;
      for (let b = 0; b <= bays; b++) place(style.pier, style.pierW * (b === 0 || b === bays ? 1.25 : 1), top - G, style.pierD, -w / 2 + b * bw, (top + G) / 2);
      for (let f = 0; f <= floors; f++) place(style.span, w, f === floors ? style.spanH * 0.8 : style.spanH, style.spanD, 0, G + f * FH + (f === floors ? -0.2 : 0));
      if (style.sub > 1) for (let b = 0; b < bays; b++) for (let q = 1; q < style.sub; q++) place(M.dark, 0.08, top - G, 0.12, -w / 2 + b * bw + (bw * q) / style.sub, (top + G) / 2);
      if (style.frame === M.stone) for (let b = 0; b < bays; b++) for (let f = 0; f < floors; f++) {
        place(M.stone, bw - style.pierW + 0.16, 0.16, 0.66, -w / 2 + (b + 0.5) * bw, G + f * FH + 0.78); place(M.stone, bw - style.pierW + 0.3, 0.3, 0.56, -w / 2 + (b + 0.5) * bw, G + (f + 1) * FH - 0.86);
      }
      if (i % 4 === 2) for (let f = 0; f < floors; f++) place(M.dark, w, 0.09, 0.16, 0, G + f * FH + 1.3);
    };
    side(0, W, (m, w, hh, d, px, py) => k.box(m, w, hh, d, x + px, py, FRONT_Z + d / 2 - 0.05));
    for (const s of [-1, 1]) side(1, D, (m, w, hh, d, px, py) => k.box(m, d, hh, w, x + s * (W / 2 + d / 2 - 0.05), py, FRONT_Z - D / 2 + px));
    // ground floor: glazed lobby either side of the entrance
    const DW = 3.4, DH = 4.0;
    for (const s of [-1, 1]) {
      const w = (W - DW) / 2; pane(lobby, w, G - 0.5, x + s * (DW / 2 + w / 2), (G - 0.5) / 2 + 0.1, FRONT_Z - 0.35);
      pane(lobby, D, G - 0.5, x + s * W / 2, (G - 0.5) / 2 + 0.1, FRONT_Z - D / 2, s * Math.PI / 2);
      for (let b = 0; b <= 4; b++) { k.box(M.dark, 0.1, G, 0.18, x + s * (DW / 2 + (w * b) / 4), G / 2, FRONT_Z - 0.3); k.box(style.pier === M.dark ? M.stone : style.pier, 0.7, G, 0.8, x + s * (W / 2 - 0.1), G / 2, FRONT_Z - 0.6 - (b * (D - 1)) / 4); }
      k.box(M.stone, 0.3, 0.5, D, x + s * W / 2, 0.25, FRONT_Z - D / 2); for (let b = 0; b < 12; b++) k.box(M.dark, 0.12, G, 0.09, x + s * W / 2, G / 2, FRONT_Z - 1 - b * 1.15);
      k.box(style.pier === M.dark ? M.stone : style.pier, 0.9, G, 0.9, x + s * (W / 2 - 0.4), G / 2, FRONT_Z - 0.2);
      k.box(M.stone, w, 0.32, 0.3, x + s * (DW / 2 + w / 2), 0.16, FRONT_Z - 0.28);
    }
    k.box(M.dark, W, 0.5, 0.5, x, G - 0.2, FRONT_Z - 0.2);
    // walk-in lobby
    const wallL = mat(0xded8cc, { roughness: 0.85, emissive: 0xffe2b8, emissiveIntensity: 0.16 });
    k.box(M.stone, DW, 0.06, 6, x, 0.0, FRONT_Z - 3.2); k.box(wallL, 0.1, G, 5.9, x - DW / 2 - 0.05, G / 2, FRONT_Z - 3.3); k.box(wallL, 0.1, G, 5.9, x + DW / 2 + 0.05, G / 2, FRONT_Z - 3.3);
    k.box(M.wood, DW, G, 0.1, x, G / 2, FRONT_Z - 6.05); k.box(wallL, DW, 0.1, 6, x, G - 0.55, FRONT_Z - 3.3);
    const strip = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe6c4, emissiveIntensity: 2.4 });
    for (const s of [-1, 1]) k.box(strip, 0.12, 0.04, 5, x + s * 0.9, G - 0.62, FRONT_Z - 3.2);
    k.box(M.stone, 2.3, 1.5, 0.7, x, 0.75, FRONT_Z - 5.2);
    const accentMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.6 });
    k.box(accentMat, 2.32, 0.07, 0.05, x, 1.2, FRONT_Z - 4.83);
    // door frame, transom, sliding leaves
    for (const s of [-1, 1]) k.box(M.dark, 0.16, DH, 0.3, x + s * (DW / 2), DH / 2, FRONT_Z - 0.2);
    k.box(M.dark, DW, 0.18, 0.3, x, DH, FRONT_Z - 0.2);
    const leafGlass = new THREE.MeshStandardMaterial({ color: 0x9db3b8, metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.28 });
    const leaves = [-1, 1].map((s) => {
      const g = new THREE.Group(), lk = new Kit(); lk.box(leafGlass, 1.6, DH - 0.2, 0.05, 0, DH / 2, 0);
      for (const e of [-1, 1]) lk.box(M.alu, 0.08, DH - 0.1, 0.09, e * 0.78, DH / 2, 0); lk.box(M.alu, 1.6, 0.14, 0.09, 0, 0.12, 0); lk.box(M.alu, 1.6, 0.1, 0.09, 0, DH - 0.14, 0);
      lk.cyl(M.alu, 0.035, 0.035, 1.3, -s * 0.6, 1.5, 0.12, 10); lk.build(g); g.position.set(x + s * 0.82, 0, FRONT_Z - 0.18); group.add(g); return { g, s };
    });
    // canopy with downlights
    k.box(M.dark, DW + 4, 0.22, 2.9, x, G - 0.35, FRONT_Z + 1.35); k.box(accentMat, DW + 4, 0.06, 0.04, x, G - 0.35, FRONT_Z + 2.82);
    for (const s of [-1, 0, 1]) k.cyl(strip, 0.11, 0.11, 0.03, x + s * 2, G - 0.47, FRONT_Z + 1.5, 16);
    // sign: raised letters on a fascia
    k.box(M.dark, 13, 2.5, 0.35, x, 7.05, FRONT_Z + 0.75); k.box(M.alu, 13.1, 0.05, 0.4, x, 8.32, FRONT_Z + 0.75);
    const face = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e6, emissiveIntensity: 1.15 });
    const edge = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.55, roughness: 0.5 });
    const words = (txt, size, maxW, y, m) => {
      const g = new TextGeometry(txt, { font: A.font, size, depth: 0.14, curveSegments: 6, bevelEnabled: false });
      g.computeBoundingBox(); const w = g.boundingBox.max.x - g.boundingBox.min.x, sc = Math.min(1, maxW / w);
      const o = new THREE.Mesh(g, m); o.scale.set(sc, sc, 1); o.position.set(x - (w * sc) / 2 - g.boundingBox.min.x * sc, y, FRONT_Z + 0.93); o.castShadow = true; group.add(o);
    };
    words(company.name, 1.0, 11.6, company.sub ? 7.02 : 7.0, [face, edge]);
    words(company.sub || `${company.from} – ${company.to ?? 'Present'}`, 0.4, 10, 6.18, [edge, edge]);
    // roof: parapet, plant
    k.box(style.span === M.dark ? M.dark : style.pier, W + 0.9, 0.9, 0.35, x, top + 0.5, FRONT_Z + 0.2); for (const s of [-1, 1]) k.box(style.span === M.dark ? M.dark : style.pier, 0.35, 0.9, D, x + s * (W / 2 + 0.25), top + 0.5, FRONT_Z - D / 2);
    k.box(M.roof, 5, 2.4, 4, x + 2.5, top + 1.2, FRONT_Z - 8); k.box(M.alu, 2.4, 1.5, 2, x - 4, top + 0.75, FRONT_Z - 6); k.box(M.alu, 2.4, 1.5, 2, x - 4, top + 0.75, FRONT_Z - 9.5); k.cyl(M.alu, 0.05, 0.07, 5, x + 4, top + 4.5, FRONT_Z - 8, 8);
    // planters
    for (const s of [-1, 1]) { planters.box(M.concrete, 2.8, 0.9, 1.05, x + s * 5.4, 0.45, FRONT_Z + 1.9); planters.box(M.soil, 2.6, 0.04, 0.85, x + s * 5.4, 0.9, FRONT_Z + 1.9); for (const d of [-0.75, 0.1, 0.85]) plant('Bush_1', x + s * 5.4 + d, FRONT_Z + 1.9, 1.0 + rnd() * 0.3, 0.85); }
    k.build(group);
    const lamp = new THREE.PointLight(0xffd6a0, 20, 13, 1.8); lamp.position.set(x, G - 0.9, FRONT_Z + 1.2); group.add(lamp);
    return { group, x, h: Math.min(top, 24), leaves, glass, lobby, lamp, accentMat, face, active: 0, open: 0 };
  };

  const makeHouse = (x) => {
    const group = new THREE.Group(); scene.add(group);
    const k = new Kit(), W = 15, D = 12, H1 = 4.6, H2 = 4.3;
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc97a, emissiveIntensity: 0.8 });
    const glass = windowGlass({ room: [5, 4.4, 6], origin: [x - W / 2, 0.2], tint: 0x5d6f74, lit: 1, warmth: 1.4, reflect: 0.8, desks: false });
    const pane = (w, hh, px, py, pz, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), glass); p.position.set(px, py, pz); p.rotation.y = ry; group.add(p); };
    const F = FRONT_Z;
    // ground floor white plaster (split around the hall), timber-clad upper volume that overhangs
    k.box(M.white, W / 2 - 1.75, H1, D, x - W / 4 - 0.875, H1 / 2, F - D / 2); k.box(M.white, W / 2 - 1.75, H1, D, x + W / 4 + 0.875, H1 / 2, F - D / 2); k.box(M.white, 3.5, 0.6, D, x, H1 - 0.3, F - D / 2); k.box(M.white, 3.5, H1, D - 6, x, H1 / 2, F - 6 - (D - 6) / 2);
    k.box(M.white, W * 0.62, H2, D - 1, x + 2.2, H1 + H2 / 2 + 0.25, F - D / 2 + 1.0);
    for (let i = 0; i < 26; i++) k.box(M.wood, 0.17, H2 + 0.1, 0.12, x + 2.2 - W * 0.31 + 0.1 + i * 0.185, H1 + H2 / 2 + 0.25, F + 1.56);
    k.box(M.concrete, W + 1.4, 0.28, D + 2.6, x, H1 + 0.14, F - D / 2 + 0.8); k.box(M.concrete, W * 0.62 + 1.4, 0.26, D + 0.6, x + 2.2, H1 + H2 + 0.45, F - D / 2 + 1.1);
    // windows
    const win = (w, hh, px, py, pz) => { pane(w, hh, px, py, pz + 0.03); for (const s of [-1, 1]) { k.box(M.dark, 0.1, hh + 0.1, 0.18, px + s * w / 2, py, pz + 0.05); k.box(M.dark, w + 0.1, 0.1, 0.18, px, py + s * hh / 2, pz + 0.05); } k.box(M.dark, 0.07, hh, 0.12, px, py, pz + 0.05); };
    win(3.6, 2.9, x - 4.7, 2.1, F); win(3.6, 2.9, x + 4.7, 2.1, F); win(3.5, 2.6, x + 4.7, H1 + 2.5, F + 1.5); pane(D - 3, 2.4, x + 2.2 + W * 0.31 + 0.02, H1 + 2.5, F - 4, Math.PI / 2);
    // terrace rail
    const railGlass = new THREE.MeshStandardMaterial({ color: 0xa9bcc0, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.3 });
    k.box(railGlass, W * 0.38, 1.3, 0.05, x - W / 2 + W * 0.19 - 0.3, H1 + 0.95, F + 1.8); k.box(M.alu, W * 0.38, 0.07, 0.1, x - W / 2 + W * 0.19 - 0.3, H1 + 1.63, F + 1.8);
    pane(4.2, 2.8, x - 4.6, H1 + 1.8, F - 3.4); k.box(M.white, 5.6, H2, 5, x - 4.4, H1 + H2 / 2 + 0.2, F - 6);
    // hall
    const wallL = mat(0xe9e2d4, { roughness: 0.85, emissive: 0xffd9a4, emissiveIntensity: 0.22 });
    k.box(M.wood, 3.5, 0.06, 6, x, 0, F - 3); k.box(wallL, 0.06, H1, 6, x - 1.72, H1 / 2, F - 3); k.box(wallL, 0.06, H1, 6, x + 1.72, H1 / 2, F - 3); k.box(wallL, 3.5, H1, 0.06, x, H1 / 2, F - 5.95); k.box(M.wood, 1.7, 1.2, 0.5, x, 0.6, F - 5.6);
    for (const s of [-1, 1]) k.box(M.dark, 0.14, 4, 0.3, x + s * 1.7, 2, F - 0.02); k.box(M.dark, 3.5, 0.14, 0.3, x, 4, F - 0.02); k.box(wallL, 1.3, 3.9, 0.1, x + 1.0, 1.95, F - 0.1);
    const door = new THREE.Group(), dk = new Kit(); dk.box(M.wood, 2.0, 3.85, 0.13, 1.0, 1.95, 0); for (let i = 0; i < 5; i++) dk.box(M.bronze, 1.7, 0.03, 0.15, 1.0, 0.7 + i * 0.65, 0); dk.cyl(M.alu, 0.04, 0.04, 1.5, 1.8, 1.9, 0.14, 10); dk.build(door); door.position.set(x - 1.65, 0, F - 0.05); group.add(door);
    k.cyl(accentMat, 0.12, 0.12, 0.45, x + 2.15, 3.0, F + 0.18, 14); k.cyl(accentMat, 0.12, 0.12, 0.45, x - 2.15, 3.0, F + 0.18, 14);
    for (const s of [-1, 0, 1]) k.cyl(accentMat, 0.1, 0.1, 0.03, x + s * 3, H1 - 0.01, F + 1.1, 14);
    // name plate on a garden wall, mailbox
    const gz = ROAD_Z - 2.7; for (const s of [-1, 1]) { k.box(M.stone, 6.2, 1.15, 0.35, x + s * 5.6, 0.57, gz); k.box(M.concrete, 6.4, 0.1, 0.5, x + s * 5.6, 1.18, gz); }
    k.box(M.dark, 0.1, 1.3, 0.1, x + 2.0, 0.65, gz + 0.1); k.box(M.dark, 0.5, 0.42, 0.75, x + 2.0, 1.45, gz + 0.1);
    const face = new THREE.MeshStandardMaterial({ color: 0x2a2522, metalness: 0.7, roughness: 0.4 });
    const g = new TextGeometry(CONFIG.name.toUpperCase(), { font: A.font, size: 0.34, depth: 0.05, curveSegments: 5 }); g.computeBoundingBox(); const o = new THREE.Mesh(g, face); o.position.set(x - 5.6 - g.boundingBox.max.x / 2, 0.45, gz + 0.18); group.add(o);
    k.build(group);
    const lamp = new THREE.PointLight(0xffc27a, 20, 14, 1.8); lamp.position.set(x, 3.7, F + 1.3); group.add(lamp);
    return { group, x, h: 13, door, glass, lamp, accentMat, active: 0, open: 0 };
  };

  const buildings = COMPANIES.map((c, i) => makeOffice(c, buildingX[i], HEIGHTS[i % HEIGHTS.length], i));
  buildings.push(makeHouse(HOUSE_X));
  planters.build(scene);

  // instances are grouped in blocks along the street so off-screen ones are skipped; background trees cast no shadow
  for (const [name, all] of Object.entries(placed)) {
    const blocks = new Map();
    for (const p of all) { const far = p[2] < -10, key = `${far ? 'f' : 'n'}${Math.floor(p[0] / 26)}`; if (!blocks.has(key)) blocks.set(key, { far, list: [] }); blocks.get(key).list.push(p); }
    for (const { far, list } of blocks.values()) for (const { geo, m, h } of kinds[name]) {
      const im = new THREE.InstancedMesh(geo, m, list.length); const o = new THREE.Object3D();
      list.forEach(([x, y, z, th, ry], i) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(th / h); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      im.castShadow = !far; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
    }
  }

  // ── distant city ──
  {
    // four façade types: ribbon windows, punched windows, curtain wall, balconies
    const facade = (base, win, seed, type) => {
      const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = rand(seed);
      g.fillStyle = base; g.fillRect(0, 0, 512, 512);
      const rows = 8, cols = type === 2 ? 10 : type === 1 ? 6 : 5, rh = 512 / rows, cw = 512 / cols;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const lit = r() < 0.14, v = 0.8 + r() * 0.4, [mx, my, h] = type === 0 ? [1.5, rh * 0.3, 0.52] : type === 1 ? [cw * 0.24, rh * 0.24, 0.58] : type === 2 ? [2, 3, 0.9] : [cw * 0.12, rh * 0.16, 0.72];
        const q = g.createLinearGradient(0, y * rh, 0, (y + 1) * rh); const w = new THREE.Color(win).multiplyScalar(v);
        q.addColorStop(0, lit ? '#d9b27c' : `#${w.clone().multiplyScalar(0.62).getHexString()}`); q.addColorStop(1, lit ? '#f1cf98' : `#${w.getHexString()}`);
        g.fillStyle = q; g.fillRect(x * cw + mx, y * rh + my, cw - mx * 2, rh * h);
        if (type === 3) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x * cw + 4, y * rh + rh * 0.68, cw - 8, rh * 0.2); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x * cw + 4, y * rh + rh * 0.88, cw - 8, 5); }
        if (type === 1 || type === 3) { g.fillStyle = 'rgba(20,24,28,.6)'; g.fillRect(x * cw + cw / 2 - 1.5, y * rh + my, 3, rh * h); }
      }
      if (type !== 1) { g.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < rows; y++) g.fillRect(0, y * rh, 512, 3); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
    };
    const ms = [facade('#a9a49b', '#5c7181', 5, 0), facade('#b5876c', '#4f5f69', 9, 1), facade('#5d6f7b', '#7d9bab', 13, 2), facade('#cfc6b6', '#566874', 17, 3), facade('#7f8a90', '#5a7688', 21, 0), facade('#46545f', '#6a8698', 25, 2)].map((map, i) => new THREE.MeshStandardMaterial({ map, roughness: i === 2 || i === 5 ? 0.25 : 0.7, metalness: i === 2 || i === 5 ? 0.6 : 0.05 }));
    const k = new Kit();
    for (let i = 0; i < 95; i++) {
      const w = 11 + rnd() * 15, h = 16 + rnd() * rnd() * 62, d = 11 + rnd() * 9, x = x0 - 30 + rnd() * (len + 60), z = -58 - rnd() * 110;
      const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * Math.max(1, Math.round(w / 16)), uv.getY(q) * (h / 30)); g.translate(x, h / 2, z); k.geo(ms[i % 6], g);
      if (rnd() < 0.5) k.box(M.roof, w * 0.4, 3, d * 0.4, x, h + 1.5, z);
    }
    k.build(scene, false);
  }

  // ── people ──
  const me = makePerson(A.me); scene.add(me.root);
  {
    // company ID badge clipped to the jacket; its strip takes each employer's colour
    const strip = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.4 }); me.badgeMat = strip;
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.095, 0.004), mat(0xf4f4f2, { roughness: 0.35 })); const top = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.03, 0.005), strip); top.position.y = 0.033; card.add(top);
    me.update(0, 'idle'); me.root.position.set(0, 0, 0); me.root.updateMatrixWorld(true);
    const bone = me.body.getObjectByName('Bip01_Spine2');
    if (bone) { card.scale.setScalar(S); card.position.set(0.085 * S, 1.17 * S, 0.175 * S); scene.add(card); card.updateMatrixWorld(true); bone.attach(card); }
  }
  const pack = props.scene.getObjectByName('backpack').clone(true);
  { const bone = me.body.getObjectByName('Bip01_Spine2');
    pack.scale.setScalar(S); pack.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    pack.position.set(0, 1.265 * S, -0.125 * S); scene.add(pack); pack.updateMatrixWorld(true); bone.attach(pack); }
  const walkers = [];
  for (const [x, z, dir, v] of [[buildingX[0] + 22, FAR + 1.6, 1, 1.9], [buildingX[2] + 8, ROAD_Z - 1.0, -1, 1.9], [HOUSE_X - 6, FAR + 1.9, -1, 1.85]]) {
    const p = makePerson(A.driver); p.root.position.set(x, 0, z); p.root.rotation.y = dir * Math.PI / 2; scene.add(p.root); walkers.push({ p, dir, v, off: rnd() });
  }
  function updateWalkers(dt) {
    for (const w of walkers) { w.p.root.visible = Math.abs(w.p.root.position.x - me.root.position.x) < 60; w.p.root.position.x += w.dir * w.v * dt; if (w.p.root.position.x > HOUSE_X + 50) w.p.root.position.x = START_X - 40; if (w.p.root.position.x < START_X - 50) w.p.root.position.x = HOUSE_X + 40; w.p.update(dt, 'walk', w.v / (1.402 * S)); }
  }

  // ── vehicles ──
  const LANE_Z = CURB + 1.75;
  const VCFG = CONFIG.vehicles || {};
  function makeVehicle(mode) {
    const kind = mode === 'auto' ? 'auto' : mode === 'suv' ? 'suv' : 'hatchback';
    const cfg = VCFG[kind] || {};
    const group = new THREE.Group(), body = new THREE.Group(); group.add(body); group.scale.setScalar(S);
    const model = A[kind].scene; const wheels = [];
    for (const o of [...model.children]) { if (o.name.startsWith('wheel')) { group.add(o); o.userData.r = o.position.y * S; wheels.push(o); } else body.add(o); }
    const base = new THREE.Color({ hatchback: '#1f4fa3', suv: '#c6cacf' }[kind] || '#ffffff'), wanted = new THREE.Color(cfg.color || base);
    group.traverse((o) => { if (!o.isMesh) return; o.castShadow = !/glass/.test(o.material.name); o.receiveShadow = true;
      const m = o.material; if (/glass/.test(m.name)) { m.envMapIntensity = 1.2; m.roughness = 0.24; m.depthWrite = false; }
      if (m.name === 'car_paint') { m.alphaTest = 0.5; m.transparent = false; m.shadowSide = THREE.DoubleSide; }
      if (m.name === 'car_paint_plain') m.color.copy(wanted);
      if (m.name === 'car_paint' && !wanted.equals(base)) m.onBeforeCompile = (sh) => { sh.uniforms.uB = { value: base }; sh.uniforms.uW = { value: wanted }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uB, uW;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(uW, diffuseColor.rgb, smoothstep(.02, .12, distance(diffuseColor.rgb, uB)));'); };
    });
    const seat = (gltf, clip, x, y, z, sc) => { const p = makePerson(gltf, sc); p.root.position.set(x, y, z); p.root.rotation.y = Math.PI / 2; p.clip = clip; body.add(p.root); p.root.traverse((o) => { o.castShadow = false; }); return p; };
    let rider; const crew = [];
    if (kind === 'auto') { rider = seat(A.me, 'sit', -0.74, 0.25, 0, 0.94); crew.push(seat(A.driver, 'drive', 0.18, 0.25, 0, 0.94)); }
    else if (kind === 'suv') rider = seat(A.me, 'drive', 0.0, 0.0, 0.36, 0.97);
    else rider = seat(A.me, 'drive', 0.0, -0.09, 0.36, 0.95);
    rider.root.visible = false;
    // driver's door: the same body shell, clipped to the door outline and hung on its hinge
    let door = null, lamps = null;
    if (kind !== 'auto') {
      const D = { hatchback: { hinge: [0.88, 0.82], poly: [[0.78, 0.33], [0.89, 0.7], [0.86, 0.935], [0.638, 1.002], [0.557, 1.064], [0.476, 1.122], [0.395, 1.186], [0.315, 1.243], [0.234, 1.284], [0.153, 1.32], [0.072, 1.335], [-0.008, 1.348], [-0.089, 1.358], [-0.17, 1.365], [-0.19, 0.33]] },
        suv: { hinge: [0.84, 0.865], poly: [[0.74, 0.39], [0.85, 0.7], [0.82, 1.045], [0.618, 1.134], [0.545, 1.207], [0.471, 1.276], [0.397, 1.348], [0.323, 1.405], [0.249, 1.442], [0.175, 1.477], [0.102, 1.498], [0.028, 1.511], [-0.046, 1.522], [-0.12, 1.529], [-0.14, 0.39]] } }[kind];
      const n = D.poly.length, uOpen = { value: 0 };
      const clip = (m, inside) => { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.uniforms.uOpen = uOpen; sh.uniforms.uPoly = { value: D.poly.map((p) => new THREE.Vector2(...p)) };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDoor;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vDoor = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vDoor; uniform float uOpen; uniform vec2 uPoly[${n}];
          bool inDoor(vec2 p) { bool c = false; for (int i = 0; i < ${n}; i++) { vec2 a = uPoly[i], b = uPoly[(i + ${n - 1}) % ${n}]; if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n { bool d = vDoor.z > .35 && inDoor(vDoor.xy); if (${inside ? '!d' : 'uOpen > .001 && d'}) discard; }`); };
        m.customProgramCacheKey = () => kind + (inside ? 'door' : 'shell'); };
      const pivot = new THREE.Group(); pivot.position.set(D.hinge[0], 0, D.hinge[1]);
      const extra = body.getObjectByName('door'); const panels = new THREE.Group();
      const shells = []; body.traverse((o) => { if (o.isMesh && /^(car_paint|car_glass)$/.test(o.material.name)) shells.push(o); });
      for (const o of shells) { const c = new THREE.Mesh(o.geometry, o.material.clone()); c.material.onBeforeCompile = o.material.onBeforeCompile; clip(c.material, true); clip(o.material, false); c.position.set(-D.hinge[0], 0, -D.hinge[1]); c.castShadow = o.castShadow; c.receiveShadow = true; panels.add(c); if (o.material.name === 'car_paint') lamps = [o.material, c.material]; }
      body.add(pivot); pivot.add(panels); if (extra) { pivot.add(extra); extra.position.set(0, 0, 0); }
      panels.visible = false;
      door = (k) => { uOpen.value = k; panels.visible = k > 0.001; pivot.rotation.y = k * 1.12; /* swings outward */ };
    }
    const flash = (k) => { if (lamps) for (const m of lamps) m.emissiveIntensity = 1 + k * 7; };
    // his bag rides on the seat beside him
    const luggage = props.scene.getObjectByName('backpack').clone(true); luggage.visible = false; luggage.traverse((o) => { o.castShadow = false; });
    if (kind === 'auto') { luggage.position.set(-0.86, 0.97, -0.36); luggage.rotation.set(-0.16, Math.PI / 2, 0); } else { luggage.position.set(-0.22, kind === 'suv' ? 0.72 : 0.60, -0.36); luggage.rotation.set(-0.2, Math.PI / 2, 0); } body.add(luggage);
    // a new car comes with a ribbon
    let bow = null;
    if (kind !== 'auto') {
      bow = new THREE.Group(); const red = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide });
      const hood = kind === 'suv' ? 1.115 : 0.975; const ribbon = (g, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh(g, red); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; bow.add(o); };
      for (const s of [-1, 1]) {
        const l = new THREE.TorusGeometry(0.15, 0.042, 12, 32); l.scale(0.72, 1.25, 1.5); ribbon(l, 0, 0.13, s * 0.19, Math.PI / 2 - s * 0.55, 0, 0);
        const l2 = new THREE.TorusGeometry(0.10, 0.034, 12, 28); l2.scale(0.8, 1.2, 1.5); ribbon(l2, 0.07, 0.2, s * 0.10, Math.PI / 2 - s * 0.95, 0, 0);
        ribbon(new THREE.BoxGeometry(0.10, 0.012, 0.52), 0.14, 0.02, s * 0.24, 0.04 * s, 0.6 * s, -0.12);
      }
      ribbon(new THREE.BoxGeometry(0.12, 0.012, 1.36), -0.02, 0.012, 0, 0, 0, 0); ribbon(new THREE.BoxGeometry(0.86, 0.012, 0.12), 0.02, 0.012, 0, 0, 0, 0);
      ribbon(new THREE.SphereGeometry(0.08, 18, 14), 0, 0.12, 0, 0, 0, 0); bow.position.set(1.32, hood - 0.012, 0); bow.rotation.z = -0.13; body.add(bow);
    }
    group.position.set(0, -DROP, LANE_Z); scene.add(group);
    const info = { auto: ['🛺', 'Auto', 92], hatchback: ['🚗', 'Hatchback', 70], suv: ['🚙', 'SUV', 58] }[kind];
    return { group, body, wheels, rider, crew, door, flash, luggage, bow, doorZ: LANE_Z + (kind === 'suv' ? 1.79 : 1.7) * S / 2 + 0.75, seatZ: LANE_Z + 0.36 * S, kind, icon: info[0], label: cfg.label || info[1], hum: info[2] };
  }
  // the person handing over the keys to a new car
  const rep = makePerson(A.suit); rep.root.rotation.y = -Math.PI / 2; rep.root.visible = false; scene.add(rep.root);
  const groundY = (z) => (z > CURB - 0.1 && z < FAR ? -DROP : 0);
  return { scene, aimSun, buildings, me, pack, rep, groundY, makeVehicle, updateWalkers, KERB_Z: CURB - 0.35 };
}
