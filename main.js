import * as THREE from 'three';
import { CONFIG } from './config.js?v=15';
import { S, renderer, draw, resize, watchPerformance, loadAssets, Kit, mat, surface, makePerson } from './engine.js?v=15';
import { buildWorld } from './world.js?v=15';
import { buildOffices } from './office.js?v=15';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Ambience } from './audio.js?v=15';

const COMPANIES = CONFIG.companies;
const CURRENT_YEAR = new Date().getFullYear();

// ───────────────────────── layout constants ─────────────────────────
const START_X = -8;
const FIRST_X = 14;
const SPACING = 32;
const ROAD_Z = 4;          // where the character walks along the street
const FRONT_Z = -4;        // building front face
const INSIDE_Z = -7.6;     // how far the character walks into the building
const HEIGHTS = [17, 21, 27, 23, 19, 25];
const buildingX = COMPANIES.map((_, i) => FIRST_X + i * SPACING);
const HOUSE_X = buildingX[buildingX.length - 1] + SPACING;
const midX = (buildingX[0] + HOUSE_X) / 2;

// ───────────────────────── helpers ─────────────────────────
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
function rand(seed) { // tiny deterministic PRNG so the city looks the same every load
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const rnd = rand(42);
const yearsLabel = (from, to) => `${from} — ${to ?? 'Present'}`;

// ───────────────────────── load everything, then build the street ─────────────────────────
const loadingEl = document.getElementById('loading');
const rides = [...new Set([...COMPANIES.map((c) => c.arriveBy), CONFIG.homeArriveBy])].filter((m) => ['auto', 'hatchback', 'suv'].includes(m));   // only download vehicles that are used
const A = await loadAssets((p) => { loadingEl.textContent = `Loading the street… ${Math.round(p * 100)}%`; }, rides).catch((e) => {
  loadingEl.textContent = 'Could not load the 3D files. Check that the "assets" folder was uploaded next to index.html.';
  throw e;
});
const world = buildWorld(A, { ROAD_Z, FRONT_Z, START_X, buildingX, HOUSE_X, HEIGHTS }, CONFIG);
const { scene, buildings, me } = world;
const office = buildOffices(A, world, buildingX, CONFIG);
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.3, 520);
camera.position.set(START_X + 7, 4, 15);

// ───────────────────────── the globe (conference flights) ─────────────────────────
const CONFS = CONFIG.conferences || [];
const HOME = CONFIG.homeBase || CONFIG.home || { label: 'Home', lat: 20.6, lon: 78.9 };
const R = 10;
const DEG = Math.PI / 180;
const latLon = (lat, lon, r = R) => {
  const phi = (90 - lat) * DEG, theta = (lon + 180) * DEG;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
};

const globeScene = new THREE.Scene();
globeScene.background = new THREE.Color(0x060914);
const globeCam = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 500);
globeScene.add(new THREE.AmbientLight(0x8fa4d8, 0.35));
const sun = new THREE.DirectionalLight(0xfff3e0, 3.2);
globeScene.add(sun);
{ const rm = new THREE.PMREMGenerator(renderer); globeScene.environment = rm.fromScene(new RoomEnvironment(), 0.04).texture; globeScene.environmentIntensity = 0.12; }

const globe = new THREE.Group();
globeScene.add(globe);
const sunDirView = { value: new THREE.Vector3(1, 0, 0) };
{ // the Earth: satellite colour, relief, shiny oceans, and city lights on the dark side
  const m = new THREE.MeshStandardMaterial({ map: A.earth_day, bumpMap: A.earth_brc, bumpScale: 3, roughness: 1, metalness: 0, emissiveMap: A.earth_night, emissive: 0xffc98a, emissiveIntensity: 1.6 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSun = sunDirView; sh.uniforms.uBrc = { value: A.earth_brc };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun; uniform sampler2D uBrc;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.32, 1., smoothstep(.1, .6, texture2D(uBrc, vMapUv).g));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= 1. - smoothstep(-.12, .18, dot(normalize(vNormal), uSun));');
  };
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), m));
  const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, depthWrite: false, roughness: 1 });
  cm.onBeforeCompile = (sh) => { sh.uniforms.uBrc = { value: A.earth_brc };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCu;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vCu = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uBrc; varying vec2 vCu;').replace('#include <map_fragment>', 'diffuseColor.a = smoothstep(.25, 1., texture2D(uBrc, vCu).b) * .55;'); };
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 96, 64), cm); clouds.renderOrder = 1; globe.add(clouds); globe.userData.clouds = clouds;
  const air = (r, side, body) => globe.add(new THREE.Mesh(new THREE.SphereGeometry(r, 96, 64), new THREE.ShaderMaterial({
    uniforms: { uSun: sunDirView }, side, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN, vP; void main(){ vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position,1.); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec3 vN, vP; uniform vec3 uSun; void main(){ vec3 n = normalize(vN), v = normalize(-vP); float d = smoothstep(-.35, .6, dot(n, uSun)); ${body} }`,
  })));
  air(R * 1.011, THREE.FrontSide, 'float f = pow(1. - max(dot(n, v), 0.), 3.2); gl_FragColor = vec4(vec3(.32,.58,1.) * f * d * .9, 1.);');
  air(R * 1.045, THREE.BackSide, 'float f = pow(clamp(-dot(n, v) * 2.6, 0., 1.), 2.4); gl_FragColor = vec4(vec3(.25,.52,1.) * f * d * .75, 1.);');
}
// background stars for the globe scene
{
  const n = 1500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(150 + rnd() * 80);
    p.set([v.x, v.y, v.z], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  globeScene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 0.35 })));
}

function makePin(color, height = 1.1) {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, height, 6), new THREE.MeshBasicMaterial({ color: c }));
  stem.position.y = height / 2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: c }));
  head.position.y = height;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.4, 32), new THREE.MeshBasicMaterial({ color: c, transparent: true, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
  g.add(stem, head, ring);
  g.userData.ring = ring;
  return g;
}
function placeOnGlobe(obj, lat, lon) {
  const p = latLon(lat, lon, R);
  obj.position.copy(p);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
  globe.add(obj);
}

const labelsEl = document.getElementById('globe-labels');
const globeLabels = [];
function addLabel(text, lat, lon, cls, height) {
  const el = document.createElement('div');
  el.className = `glabel ${cls}`;
  el.textContent = text;
  labelsEl.appendChild(el);
  const item = { el, pos: latLon(lat, lon, R + height + 0.3), visible: true };
  globeLabels.push(item);
  return item;
}

const homePin = makePin(0x38f2c4, 0.9);
placeOnGlobe(homePin, HOME.lat, HOME.lon);
addLabel(HOME.label, HOME.lat, HOME.lon, 'home', 0.9);

// one pin + arc per unique destination/trip
const trips = CONFS.map((k, idx) => {
  const color = k.color || '#facc15';
  const pin = makePin(color, 1.3);
  placeOnGlobe(pin, k.lat, k.lon);
  const label = addLabel(`${k.name} ${k.year}`, k.lat, k.lon, 'conf', 1.3 + (idx % 2) * 0.9);
  // great-circle route with altitude that peaks mid-flight
  const a = latLon(HOME.lat, HOME.lon, 1), b = latLon(k.lat, k.lon, 1);
  const ang = a.angleTo(b);
  const axis = new THREE.Vector3().crossVectors(a, b).normalize();
  const lift = R * (0.04 + ang * 0.12);
  const routePts = [];
  for (let j = 0; j <= 64; j++) {
    const f = j / 64;
    routePts.push(a.clone().applyAxisAngle(axis, ang * f).multiplyScalar(R + 0.1 + lift * Math.sin(Math.PI * f)));
  }
  const curve = new THREE.CatmullRomCurve3(routePts);
  const TS = 120, RS = 6;
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, TS, 0.03, RS, false),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  globe.add(tube);
  return { k, pin, label, curve, tube, TS, RS, color: new THREE.Color(color) };
});

const plane = new THREE.Group();   // the jet model points along +x; lookAt() needs +z forward
{ const p = A.plane.scene; p.rotation.y = -Math.PI / 2; p.scale.setScalar(0.085); p.traverse((o) => { if (o.isMesh) o.material.envMapIntensity = 6; }); plane.add(p); }
globeScene.add(plane);

const globeCamPos = new THREE.Vector3();
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// ───────────────────────── home interior ─────────────────────────
const CVES = CONFIG.cves || [];
const CERTS = CONFIG.certifications || [];
const TOOLS = CONFIG.tools || [];
const POSTER_SEV = { Critical: '#ef4444', High: '#f97316', Medium: '#facc15', Low: '#22c55e' };
const VENDOR_COLORS = { cisco: '#38bdf8', solarwinds: '#f97316', manageengine: '#facc15', mozilla: '#f472b6' };
const cveColor = (c) => c.color || POSTER_SEV[c.severity] || VENDOR_COLORS[(c.vendor || '').toLowerCase().replace(/\s+/g, '')] || '#94a3b8';

const homeScene = new THREE.Scene();
homeScene.background = new THREE.Color(0x0b0a09);
{ const rm = new THREE.PMREMGenerator(renderer); homeScene.environment = rm.fromScene(new RoomEnvironment(), 0.03).texture; homeScene.environmentIntensity = 0.32; }
const homeCam = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.2, 120);
const RW = 22, RD = 16, RH = 10.5;
const CVE_CX = -2.6;

const HS = 1.86;   // units per metre indoors
function homeSpot(x, y, z, tx, ty, tz, power, angle, color = 0xffdfb8, shadow = false) {
  const l = new THREE.SpotLight(color, power, 0, angle, 0.65, 1.6);
  l.position.set(x, y, z); l.target.position.set(tx, ty, tz);
  if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0003; l.shadow.normalBias = 0.03; l.shadow.radius = 5; l.shadow.camera.near = 1; l.shadow.camera.far = 40; }
  homeScene.add(l, l.target); return l;
}
homeSpot(3.5, RH - 0.4, 6.5, 7.2, 0, -2.5, 210, 0.75, 0xffe2c0, true);           // over the desk
homeSpot(7.6, 7.2, -RD / 2 - 5, 3, 0, 3, 0, 0.7, 0xffc890);
for (const dx of [-5, 0, 5]) homeSpot(CVE_CX + dx, RH - 0.5, -2.6, CVE_CX + dx, 4.6, -RD / 2, 62, 0.62, 0xfff0dc);
for (const dz of [-4.2, 0.6]) homeSpot(-5.4, RH - 0.5, dz, -RW / 2, 5.2, dz, 60, 0.62, 0xfff0dc);
const deskGlow = new THREE.PointLight(0xa8d4ff, 9, 9, 1.8);
deskGlow.position.set(RW / 2 - 2.2, 3.1, -2);
homeScene.add(deskGlow);

const hbox = (w, h, d, m, x, y, z) => {
  const r = Math.min(w, h, d) * 0.22;
  const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, 0.05)), m);
  o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; homeScene.add(o); return o;
};
const hplane = (w, h, m, x, y, z, ry = 0, rx = 0) => {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.receiveShadow = true; homeScene.add(o); return o;
};
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function fitFont(g, text, weight, size, family, maxW) {
  do { g.font = `${weight} ${size}px ${family}`; size -= 2; } while (g.measureText(text).width > maxW && size > 10);
}
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const SERIF = 'Georgia, "Times New Roman", serif';
function neon(text, color, w, h) {
  return new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(1024, 160, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    fitFont(g, text, 800, 96, SANS, 960);
    g.shadowColor = color; g.shadowBlur = 30; g.fillStyle = color; g.fillText(text, 512, 84);
    g.shadowBlur = 8; g.fillStyle = '#ffffff'; g.fillText(text, 512, 84);
  }) });
}

// room shell: oak floor, plaster walls, skirting, ceiling with track lights
const uvPlane = (o, w, h) => { const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); return o; };
const HM = {
  floor: surface(A.wood_c, null, 5, { color: 0xb98d66, roughness: 0.42 }),
  wall: surface(A.plaster_c, A.plaster_n, 4, { color: 0xcfc8bc, roughness: 0.92, normalStrength: 0.35 }),
  feature: surface(A.plaster_c, A.plaster_n, 4, { color: 0x4c545a, roughness: 0.9, normalStrength: 0.45 }),
  white: mat(0xeeeae2, { roughness: 0.6 }), oak: surface(A.wood_c, null, 3, { color: 0x9c7350, roughness: 0.5 }),
  black: mat(0x17181a, { roughness: 0.5, metalness: 0.4 }), plastic: mat(0x1b1c1f, { roughness: 0.55 }), metal: mat(0xa7abb0, { roughness: 0.3, metalness: 0.95 }),
  fabric: mat(0x2d3036, { roughness: 0.95 }), rug: mat(0x7c7468, { roughness: 1 }),
};
HM.floor.map.repeat.set(1 / 5, 1 / 2.5);
uvPlane(hplane(RW, RD, HM.floor, 0, 0, 0, 0, -Math.PI / 2), RW, RD);
uvPlane(hplane(RW, RH, HM.feature, 0, RH / 2, -RD / 2), RW, RH);
uvPlane(hplane(RD, RH, HM.wall, -RW / 2, RH / 2, 0, Math.PI / 2), RD, RH);
uvPlane(hplane(RD, RH, HM.wall, RW / 2, RH / 2, 0, -Math.PI / 2), RD, RH);
hplane(RW, RD, HM.white, 0, RH, 0, 0, Math.PI / 2);
hbox(RW, 0.28, 0.07, HM.white, 0, 0.14, -RD / 2 + 0.04); hbox(0.07, 0.28, RD, HM.white, -RW / 2 + 0.04, 0.14, 0); hbox(0.07, 0.28, RD, HM.white, RW / 2 - 0.04, 0.14, 0);
{ // woven rug
  const t = canvasTex(512, 512, (g) => { g.fillStyle = '#8d857a'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 26000; i++) { const v = 105 + rnd() * 70; g.fillStyle = `rgba(${v + 14},${v + 5},${v - 8},.35)`; g.fillRect(rnd() * 512, rnd() * 512, 3, 1.4); } g.strokeStyle = '#4e4a45'; g.lineWidth = 9; g.strokeRect(22, 22, 468, 468); g.lineWidth = 2; g.strokeRect(38, 38, 436, 436); });
  const o = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.05, 6.2), [HM.rug, HM.rug, mat(0xffffff, { map: t, roughness: 1 }), HM.rug, HM.rug, HM.rug]); o.position.set(0.5, 0.03, 1.2); o.receiveShadow = true; homeScene.add(o);
}
{ // track lights
  hbox(13, 0.09, 0.12, HM.black, CVE_CX, RH - 0.1, -2.6); hbox(0.12, 0.09, 8, HM.black, -5.4, RH - 0.1, -1.8);
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff3dd });
  const can = (x, z, rx, rz) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 20), HM.black); const e = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), glow); e.rotation.x = Math.PI / 2; e.position.y = -0.255; g.add(b, e); g.position.set(x, RH - 0.45, z); g.rotation.set(rx, 0, rz); homeScene.add(g); };
  for (const dx of [-5, 0, 5]) can(CVE_CX + dx, -2.6, 0.75, 0); for (const dz of [-4.2, 0.6]) can(-5.4, dz, 0, -0.8);
}
// window over the garden, with linen curtains
hplane(4.4, 4.6, new THREE.MeshBasicMaterial({ map: A.view, color: 0xe8e2da }), 7.7, 5.4, -RD / 2 + 0.03);
for (const [w, h, x, y] of [[4.8, 0.22, 7.7, 7.75], [4.8, 0.22, 7.7, 3.05], [0.2, 4.8, 5.45, 5.4], [0.2, 4.8, 9.95, 5.4], [0.1, 4.6, 7.7, 5.4], [4.6, 0.1, 7.7, 6.4]]) hbox(w, h, 0.24, HM.white, x, y, -RD / 2 + 0.1);
hbox(5.2, 0.14, 0.6, HM.oak, 7.7, 2.95, -RD / 2 + 0.3); hbox(7.2, 0.07, 0.07, HM.black, 7.7, 8.35, -RD / 2 + 0.45);
for (const sx of [-1, 1]) {
  const g = new THREE.PlaneGeometry(1.5, 8.2, 60, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 19) * 0.11 + Math.sin(p.getX(i) * 7) * 0.04); g.computeVertexNormals();
  const c = new THREE.Mesh(g, mat(0xd8cfbf, { roughness: 0.95, side: THREE.DoubleSide })); c.position.set(7.7 + sx * 2.75, 4.25, -RD / 2 + 0.42); c.castShadow = c.receiveShadow = true; homeScene.add(c);
}

// CVE wall
hplane(6.4, 1.0, neon('HALL OF CVEs', '#ff6a5e'), CVE_CX, 9.7, -RD / 2 + 0.05);
CVES.forEach((cve, n) => {
  const cols = 5, c = n % cols, r = Math.floor(n / cols);
  const x = CVE_CX + (c - 2) * 2.6, y = 7.75 - r * 2.95;
  const sev = cveColor(cve);
  const tex = canvasTex(400, 520, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#18203a'); gr.addColorStop(1, '#0a0e1a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = sev; g.fillRect(0, 0, w, 16);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 170px ${SANS}`; g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillText('CVE', w / 2, 175);
    g.font = `700 24px ${MONO}`; g.fillStyle = sev; g.fillText('▲ VULNERABILITY', w / 2, 66);
    const id = cve.id.replace(/^CVE-/i, '');
    fitFont(g, id, 800, 64, MONO, w - 40); g.fillStyle = '#ffffff'; g.fillText(id, w / 2, 160);
    g.font = `600 22px ${MONO}`; g.fillStyle = '#7c87a8'; g.fillText('CVE', w / 2, 116);
    const prod = cve.product || cve.vendor || '';
    fitFont(g, prod, 600, 30, SANS, w - 40); g.fillStyle = '#e2e8f0'; g.fillText(prod, w / 2, 232);
    const label = cve.severity ? cve.severity.toUpperCase() : String(cve.year || '');
    g.font = `800 22px ${MONO}`;
    const pw = g.measureText(label).width + 36;
    g.fillStyle = sev; g.beginPath(); g.roundRect(w / 2 - pw / 2, 276, pw, 40, 20); g.fill();
    g.fillStyle = '#0a0e1a'; g.fillText(label, w / 2, 297);
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 400); g.lineTo(w - 40, 400); g.stroke();
    g.font = `600 17px ${MONO}`; g.fillStyle = '#7c87a8'; g.fillText('DISCOVERED BY', w / 2, 432);
    fitFont(g, CONFIG.name, 700, 34, SANS, w - 40); g.fillStyle = '#ffffff'; g.fillText(CONFIG.name, w / 2, 475);
  });
  hbox(2.2, 2.8, 0.12, HM.black, x, y, -RD / 2 + 0.05);
  hplane(2.0, 2.6, new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12, roughness: 0.28 }), x, y, -RD / 2 + 0.115);
});

// certificate wall (left)
hplane(6, 0.94, neon('CERTIFIED', '#f5c76a'), -RW / 2 + 0.05, 9.1, -1.3, Math.PI / 2);
const certSlots = [[-4.6, 6.8], [-1.3, 6.8], [2.0, 6.8], [-2.95, 4.2], [0.35, 4.2], [3.65, 4.2], [-4.6, 1.6]];
CERTS.forEach((cert, n) => {
  const [z, y] = certSlots[n % certSlots.length];
  const tex = canvasTex(700, 500, (g, w, h) => {
    g.fillStyle = '#f4eedc'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b08a3c'; g.lineWidth = 12; g.strokeRect(18, 18, w - 36, h - 36);
    g.lineWidth = 2; g.strokeRect(36, 36, w - 72, h - 72);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    fitFont(g, (cert.issuer || '').toUpperCase(), 600, 24, SERIF, w - 120); g.fillStyle = '#7a6438'; g.fillText((cert.issuer || '').toUpperCase(), w / 2, 86);
    fitFont(g, cert.code, 800, 104, SERIF, w - 120); g.fillStyle = '#1c2433'; g.fillText(cert.code, w / 2, 178);
    fitFont(g, cert.name, 500, 28, SERIF, w - 120); g.fillStyle = '#3a3a3a'; g.fillText(cert.name, w / 2, 246);
    g.font = `italic 22px ${SERIF}`; g.fillStyle = '#7a6438'; g.fillText('— awarded to —', w / 2, 310);
    fitFont(g, CONFIG.name, 700, 42, SERIF, w - 200); g.fillStyle = '#1c2433'; g.fillText(CONFIG.name, w / 2, 360);
    g.fillStyle = '#c9a24c'; g.beginPath(); g.arc(w - 110, h - 100, 44, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff7e0'; g.font = `700 40px ${SERIF}`; g.fillText('★', w - 110, h - 98);
  });
  const x = -RW / 2;
  hbox(0.13, 2.25, 3.07, HM.oak, x + 0.06, y, z);
  hplane(2.9, 2.07, new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05, roughness: 0.25 }), x + 0.13, y, z, Math.PI / 2);
});

// desk + monitors (right wall): one screen per tool, plus one for the blog
const BLOGS = CONFIG.blogs || [];
const SCREENS = [
  ...TOOLS.map((tool) => ({ kind: 'tool', tool })),
  ...(BLOGS.length ? [{ kind: 'blogs', tool: { name: 'blog', tagline: 'Latest writeups', color: '#fbbf24' } }] : []),
];
const NS = SCREENS.length;
const MON_X = RW / 2 - 0.75;
const MON_Z = SCREENS.map((_, j) => -2 + (j - (NS - 1) / 2) * 2.35);
const deskLen = Math.max(4, NS * 2.35 + 1.2);
const DESK_Y = 0.74 * HS;
hbox(2.5, 0.09, deskLen, HM.oak, RW / 2 - 1.4, DESK_Y, -2);
for (const dz of [-1, 1]) for (const dx of [-0.95, 0.95]) hbox(0.12, DESK_Y, 0.12, HM.black, RW / 2 - 1.4 + dx, DESK_Y / 2, -2 + dz * (deskLen / 2 - 0.35));
for (const dz of [-1, 1]) hbox(2.0, 0.1, 0.1, HM.black, RW / 2 - 1.4, DESK_Y - 0.12, -2 + dz * (deskLen / 2 - 0.35));
hbox(1.5, 1.0, 0.85, HM.white, RW / 2 - 1.3, 0.62, -2 + deskLen / 2 - 1.0); for (let i = 0; i < 3; i++) hbox(0.03, 0.27, 0.78, HM.white, RW / 2 - 2.07, 0.32 + i * 0.31, -2 + deskLen / 2 - 1.0);
hplane(4.4, 0.69, neon('~/tools', '#5fe3c4'), RW / 2 - 0.05, 5.6, -2, -Math.PI / 2);
{ // keyboard, mouse, desk mat, mug, books, plant, lamp
  const top = DESK_Y + 0.045, KX = RW / 2 - 2.05;
  hbox(0.75, 0.015, 1.9, mat(0x26282c, { roughness: 0.95 }), KX, top + 0.008, -2.1);
  hbox(0.27, 0.045, 0.82, HM.plastic, KX, top + 0.035, -2);
  const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.043, 0.022, 0.046, 1, 0.006), mat(0x3a3d42, { roughness: 0.6 }), 70), o = new THREE.Object3D();
  for (let i = 0; i < 70; i++) { o.position.set(KX - 0.1 + Math.floor(i / 14) * 0.05, top + 0.066, -2.36 + (i % 14) * 0.0545); o.updateMatrix(); keys.setMatrixAt(i, o.matrix); } homeScene.add(keys);
  const ms = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), HM.plastic); ms.scale.set(1.05, 0.38, 0.62); ms.position.set(KX, top + 0.04, -1.38); ms.castShadow = true; homeScene.add(ms);
  const mugM = mat(0xe9e4da, { roughness: 0.3 }), mug = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.085, 0], [0.09, 0.01], [0.09, 0.2], [0.08, 0.2], [0.078, 0.03], [0, 0.03]].map((p) => new THREE.Vector2(...p)), 28), mugM); mug.position.set(KX - 0.05, top, -3.35); mug.castShadow = true;
  const ear = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 8, 20), mugM); ear.position.set(KX - 0.05, top + 0.1, -3.47); ear.rotation.y = Math.PI / 2; homeScene.add(mug, ear);
  let by = top; for (const [w, h, c] of [[0.5, 0.07, 0x7b3b2e], [0.46, 0.09, 0x2f4a5c], [0.42, 0.06, 0xc9b26a]]) { by += h / 2; const b = hbox(w, h, 0.36, mat(c, { roughness: 0.8 }), RW / 2 - 1.2, by, -2 + deskLen / 2 - 0.5); b.rotation.y = (rnd() - 0.5) * 0.4; by += h / 2; }
}

const MON_Y = DESK_Y + 1.02;
const screens = SCREENS.map((item, j) => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 384;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const z = MON_Z[j];
  hbox(0.06, 0.62, 0.14, HM.metal, MON_X + 0.12, DESK_Y + 0.34, z); hbox(0.42, 0.03, 0.55, HM.metal, MON_X + 0.08, DESK_Y + 0.06, z);
  hbox(0.07, 1.36, 2.18, HM.plastic, MON_X, MON_Y, z);
  const scrMat = new THREE.MeshBasicMaterial({ map: tex });
  hplane(2.06, 1.24, scrMat, MON_X - 0.05, MON_Y, z, -Math.PI / 2);
  const tool = item.tool;
  const slug = tool.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const lines = item.kind === 'blogs' ? [] : (tool.terminal || [
    `$ cd ~/tools/${slug}`, '$ git pull origin main', `$ ./${slug} --target ./samples`,
    '[*] loading modules…', `[*] ${tool.tagline || 'running'}`, '[+] analysis complete', `[✓] ${tool.name} ready`,
  ]);
  const sc = { c, g: c.getContext('2d'), tex, mat: scrMat, item, tool, lines };
  drawScreen(sc, lines.length, false);
  return sc;
});
function wrapLines(g, text, maxW, maxLines) {
  const words = text.split(' '); const out = []; let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t;
  }
  if (cur) out.push(cur);
  if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/.{0,2}$/, '…'); }
  return out;
}
function drawScreen(sc, n, cursor) {
  const { g, tool } = sc, w = 640, h = 384, col = tool.color || '#38f2c4';
  g.fillStyle = '#04070d'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#111827'; g.fillRect(0, 0, w, 44);
  ['#ef4444', '#facc15', '#22c55e'].forEach((cc, i) => { g.fillStyle = cc; g.beginPath(); g.arc(22 + i * 22, 22, 7, 0, Math.PI * 2); g.fill(); });
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.font = `700 22px ${MONO}`; g.fillStyle = col; g.fillText(tool.name, 96, 23);
  fitFont(g, tool.tagline || '', 500, 18, MONO, w - 40); g.fillStyle = '#8b95b7'; g.fillText(tool.tagline || '', 20, 70);
  if (sc.item.kind === 'blogs') {
    let y = 112;
    BLOGS.slice(0, 3).forEach((b, i) => {
      if (i >= n) return;
      g.font = `700 21px ${SANS}`; g.fillStyle = '#f1f5f9';
      for (const ln of wrapLines(g, b.title, w - 60, 2)) { g.fillText(ln, 20, y); y += 27; }
      g.font = `500 16px ${MONO}`; g.fillStyle = col; g.fillText(`${b.date || ''}  ·  read →`, 20, y); y += 40;
    });
  } else {
    g.font = `500 19px ${MONO}`;
    let y = 110;
    sc.lines.slice(0, n).forEach((ln) => {
      g.fillStyle = ln.startsWith('$') ? '#7dd3fc' : ln.startsWith('[+]') || ln.startsWith('[✓]') ? '#4ade80' : ln.startsWith('[!]') ? '#facc15' : '#cbd5e1';
      g.fillText(ln, 20, y); y += 34;
    });
    if (cursor) { g.fillStyle = col; g.fillRect(20, y - 12, 12, 22); }
  }
  sc.tex.needsUpdate = true;
}
const screenLen = (sc) => (sc.item.kind === 'blogs' ? Math.min(3, BLOGS.length) : sc.lines.length);

// office chair + the person at the desk
const CHAIR_X = RW / 2 - 3.05;
{
  const c = new THREE.Group(); const part = (g, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; c.add(o); };
  part(new RoundedBoxGeometry(0.98, 0.17, 0.98, 5, 0.08), HM.fabric, 0, 0.80, 0);
  part(new RoundedBoxGeometry(0.13, 1.25, 0.9, 5, 0.06), HM.fabric, -0.56, 1.62, 0, 0, 0.14); part(new RoundedBoxGeometry(0.06, 0.8, 0.12, 2, 0.02), HM.black, -0.62, 1.05, 0, 0, 0.12);
  for (const s of [-1, 1]) { part(new RoundedBoxGeometry(0.55, 0.06, 0.13, 3, 0.03), HM.plastic, 0.02, 1.28, s * 0.56); part(new RoundedBoxGeometry(0.07, 0.5, 0.05, 2, 0.02), HM.black, -0.05, 1.03, s * 0.56); }
  part(new THREE.CylinderGeometry(0.055, 0.07, 0.55, 14), HM.metal, 0, 0.45, 0);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const l = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.06, 0.09, 2, 0.025), HM.black); l.position.set(Math.cos(a) * 0.29, 0.17, Math.sin(a) * 0.29); l.rotation.y = -a; l.castShadow = true; c.add(l); part(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 14), HM.plastic, Math.cos(a) * 0.56, 0.07, Math.sin(a) * 0.56, Math.PI / 2); }
  c.position.set(CHAIR_X, 0, -2); homeScene.add(c);
}
{ const homeBag = A.props.scene.getObjectByName('backpack').clone(true); homeBag.scale.setScalar(HS); homeBag.position.set(CHAIR_X - 0.9, 0.46, -3.7); homeBag.rotation.set(0.1, 0.35, 0); homeBag.traverse((o) => { o.castShadow = o.receiveShadow = true; }); homeScene.add(homeBag); }
const homeMe = makePerson(A.me, HS);
homeScene.add(homeMe.root);
homeMe.root.position.set(CHAIR_X - 0.08, -0.04, -2);
homeMe.root.rotation.y = Math.PI / 2;
homeMe.root.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });

{ // a tree in a pot, a low bookcase, a floor lamp
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 1.0, 28), mat(0xd9d3c7, { roughness: 0.75 })); pot.position.set(4.6, 0.5, -6.7); pot.castShadow = pot.receiveShadow = true; homeScene.add(pot);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.04, 28), mat(0x2e241c, { roughness: 1 })); soil.position.set(4.6, 0.98, -6.7); homeScene.add(soil);
  const src = A.trees.scene.getObjectByName('Bush_1'); const g = src.clone(true); g.scale.setScalar(0.095); g.position.set(4.6, 0.95, -6.7);
  g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = false; if (/leaves/.test(o.name)) { o.material.alphaTest = 0.45; o.material.side = THREE.DoubleSide; } o.material.color.set(/leaves/.test(o.name) ? 0x7f9a58 : 0xffffff); o.material.metalness = 0; o.castShadow = true; } }); homeScene.add(g);
}

const homeCamPos = new THREE.Vector3(), homeCamLook = new THREE.Vector3();
const screenIndex = (s) => (s.view === 'blogs' ? NS - 1 : s.view === 'tool' ? s.tool : -1);
function homeView(s, narrow) {
  if (s.view === 'cves') return narrow
    ? { pos: new THREE.Vector3(CVE_CX, 6.4, 14), look: new THREE.Vector3(CVE_CX, 3.6, -8) }
    : { pos: new THREE.Vector3(CVE_CX + 3.6, 5.6, 8.4), look: new THREE.Vector3(CVE_CX + 3.4, 5.4, -8) };
  if (s.view === 'certs') return narrow
    ? { pos: new THREE.Vector3(7.5, 5.6, -0.6), look: new THREE.Vector3(-11, 4.2, -0.6) }
    : { pos: new THREE.Vector3(3.2, 5.6, -0.4), look: new THREE.Vector3(-11, 5.3, -4.6) };
  // desk: one steady three-quarter view of him at the desk; it only leans toward the active screen
  const z = MON_Z[screenIndex(s)] ?? -2;
  return narrow
    ? { pos: new THREE.Vector3(RW / 2 - 6.0, 4.3, 5.2), look: new THREE.Vector3(RW / 2 - 1.2, 1.5, lerp(-2, z, 0.5) - 0.4) }
    : { pos: new THREE.Vector3(RW / 2 - 6.4, 3.7, 3.5 + Math.max(0, z + 1) * 0.35), look: new THREE.Vector3(MON_X - 0.3, 2.05, lerp(-2, z, 0.5) + 0.55 + Math.max(0, z) * 0.75) };
}
let screenTick = 0, typingScreen = -1;
function homeFrame(s, u, dt, time, narrow, entering) {
  const v = homeView(s, narrow);
  if (entering) { homeCamPos.copy(v.pos); homeCamLook.copy(v.look); }
  homeCamPos.lerp(v.pos, Math.min(1, dt * 1.8));
  homeCamLook.lerp(v.look, Math.min(1, dt * 1.8));
  homeCam.position.copy(homeCamPos);
  homeCam.lookAt(homeCamLook);

  homeMe.update(dt, 'desk', 0.6);   // sitting still, just breathing

  const active = screenIndex(s);
  if (typingScreen !== active && typingScreen >= 0) drawScreen(screens[typingScreen], screenLen(screens[typingScreen]), false);
  typingScreen = active;
  screens.forEach((sc, j) => sc.mat.color.setScalar(active < 0 || j === active ? 1 : 0.4));
  screenTick += dt;
  if (active >= 0 && screenTick > 0.1) {
    screenTick = 0;
    const sc = screens[active], n = screenLen(sc);
    drawScreen(sc, 1 + Math.floor(clamp(u * 1.6, 0, 1) * (n - 1)), Math.sin(time * 8) > 0);
  }
  const key = `h-${s.view}-${s.tool ?? ''}`;
  if (cardKey !== key) { fillHomeCard(s); cardKey = key; }
  draw(homeScene, homeCam, { exposure: 1.0, bloomAmount: 0.16 });
}

// ───────────────────────── vehicles ─────────────────────────
const vehicles = [];
const vehicleByMode = {};
function vehicleFor(mode, startX) {
  if (vehicleByMode[mode]) return vehicleByMode[mode];
  const v = world.makeVehicle(mode);
  Object.assign(v, { idx: vehicles.length, drives: [], startX, lastX: startX, parkedX: startX });
  v.group.position.x = startX;
  vehicles.push(v); vehicleByMode[mode] = v;
  return v;
}
function vehicleX(v, t) {
  let x = v.startX;
  for (const d of v.drives) {
    if (t < d.t0) break;
    x = lerp(d.a[0], d.b[0], easeInOut(clamp((t - d.t0) / d.w, 0, 1)));
  }
  return x;
}

// ───────────────────────── journey timeline ─────────────────────────
// Durations are in seconds of autoplay.
const WALK_SPEED = 3.9;     // world units / second: a brisk, purposeful walk
const DRIVE_SPEED = 15;     // cruising speed for rides between offices
const PICKUP_AHEAD = 6.6;   // waiting cars park this far past an office
const DROP_BEHIND = 5;      // and drop you this far before the next one
// one leg of the journey: on foot, or board a vehicle → drive → get out
function addLeg(fromX, toX, mode, extra) {
  if (!mode || mode === 'walk') {
    add({ phase: 'travel', a: [fromX, ROAD_Z], b: [toX, ROAD_Z], w: Math.abs(toX - fromX) / WALK_SPEED, ...extra });
    return;
  }
  // a fresh vehicle waits just past the office; a reused one is wherever it last parked.
  // it drops you just before the next office, leaving room for the car waiting there.
  const v = vehicleFor(mode, fromX + PICKUP_AHEAD);
  const pick = v.parkedX, drop = toX - DROP_BEHIND, K = world.KERB_Z, isNew = v.kind !== 'auto' && !v.drives.length;
  const legs = (path) => path.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
  const walk = (phase, path, o = {}) => add({ phase, path, a: path[0], b: path[path.length - 1], w: legs(path) / WALK_SPEED, veh: v.idx, isNew, ...extra, ...o });
  const DX = v.kind === 'auto' ? -0.75 * S : -0.45 * S;                     // where you stand to get in: just behind the swing of the door
  const SX = v.kind === 'auto' ? DX : 0.05 * S;                             // the seat
  const doorOut = v.kind === 'auto' ? K : v.doorZ;
  let from = [fromX, ROAD_Z];
  if (isNew) {                                                              // the keys to a new car
    walk('collect', [from, [fromX + 1.5, ROAD_Z + 0.1]]);
    from = [fromX + 1.5, ROAD_Z + 0.1];
    add({ phase: 'keys', a: from, b: from, w: 2.6, veh: v.idx, isNew, ...extra });
  }
  walk('board', v.kind === 'auto' ? [from, [pick + DX, K]] : pick > from[0]
    ? [from, [pick - 4.4, K + 0.6], [pick - 4.3, doorOut - 0.4], [pick - 3.4, doorOut], [pick + DX, doorOut]]                                  // car ahead: round the back
    : [from, [pick + 4.5, K + 0.5], [pick + 4.4, doorOut], [pick + 3.2, doorOut + 1.0], [pick + DX - 0.2, doorOut + 1.0], [pick + DX, doorOut]]);
  add({ phase: 'getin', a: [pick + DX, doorOut], b: [pick + SX, v.kind === 'auto' ? K + 0.8 : v.seatZ + 0.5], w: 0.9, veh: v.idx, isNew, ...extra });
  const d = { phase: 'drive', a: [pick, K], b: [drop, K], w: Math.abs(drop - pick) / DRIVE_SPEED + 1.5, veh: v.idx, isNew, ...extra };
  add(d); v.drives.push(segments[segments.length - 1]); // the stored copy gets t0 later
  v.parkedX = drop;
  add({ phase: 'getout', a: [drop + SX, v.kind === 'auto' ? K + 0.8 : v.seatZ + 0.5], b: [drop + DX, doorOut], w: 0.9, veh: v.idx, ...extra });
  walk('alight', v.kind === 'auto' ? [[drop + DX, K], [toX, ROAD_Z]] : [[drop + DX, doorOut], [drop + DX - 0.2, doorOut + 1.0], [drop + 3.2, doorOut + 1.0], [drop + 4.4, doorOut - 0.6], [drop + 4.4, K + 0.4], [toX, ROAD_Z]]);
}
const FLY_OUT = 3.6, AT_CONF = 4.8, FLY_HOME = 2.2;
const endYear = (c) => c.to ?? Math.max(c.from, CURRENT_YEAR);
const segments = [];
const add = (o) => segments.push({ scene: 'street', bi: o.i, ...o });
add({ phase: 'intro', a: [START_X, ROAD_Z], b: [START_X, ROAD_Z], w: 1.2, i: -1 });
let px = START_X;
let tripSeq = 0;
COMPANIES.forEach((c, i) => {
  const bx = buildingX[i];
  const P = [bx, INSIDE_Z];
  addLeg(px, bx, c.arriveBy, { i });
  add({ phase: 'enter', a: [bx, ROAD_Z], b: P, w: (ROAD_Z - INSIDE_Z) / WALK_SPEED, i });
  const mine = CONFS.map((k, ki) => ({ k, ki }))
    .filter(({ k }) => k.during === c.name || k.during === c.short)
    .sort((x, y) => x.k.year - y.k.year);
  let yPrev = c.from, first = true;
  for (const { k, ki } of mine) {
    const yt = clamp(k.year, yPrev, endYear(c));
    add({ phase: 'inside', scene: 'office', a: P, b: P, w: clamp(2.6 + (yt - yPrev) * 1.4, first ? 4.2 : 2.8, 6), i, y0: yPrev, y1: yt, last: false, first });
    add({ phase: 'flyout', scene: 'globe', a: P, b: P, w: FLY_OUT, i, k: ki, seq: tripSeq });
    add({ phase: 'conf', scene: 'globe', a: P, b: P, w: AT_CONF, i, k: ki, seq: tripSeq });
    add({ phase: 'flyhome', scene: 'globe', a: P, b: P, w: FLY_HOME, i, k: ki, seq: tripSeq });
    tripSeq++;
    yPrev = yt; first = false;
  }
  add({ phase: 'inside', scene: 'office', a: P, b: P, w: clamp(2.6 + (endYear(c) - yPrev) * 1.4, first ? 4.6 : 3, 7), i, y0: yPrev, y1: endYear(c), last: true, first });
  add({ phase: 'exit', a: P, b: [bx, ROAD_Z], w: (ROAD_Z - INSIDE_Z) / WALK_SPEED, i });
  px = bx;
});
{ // walk home, go inside, then the outro
  const LAST = COMPANIES.length - 1, HOUSE_I = COMPANIES.length;
  const PH = [HOUSE_X, INSIDE_Z];
  const h = { house: true, i: LAST, bi: HOUSE_I };
  addLeg(px, HOUSE_X, CONFIG.homeArriveBy, h);
  add({ phase: 'enter', a: [HOUSE_X, ROAD_Z], b: PH, w: (ROAD_Z - INSIDE_Z) / WALK_SPEED, ...h });
  const homeSeg = (o) => add({ phase: 'home', scene: 'home', a: PH, b: PH, ...h, ...o });
  if (CVES.length) homeSeg({ view: 'cves', w: 6.5 });
  if (CERTS.length) homeSeg({ view: 'certs', w: 5.5 });
  TOOLS.forEach((_, j) => homeSeg({ view: 'tool', tool: j, w: 5 }));
  if (BLOGS.length) homeSeg({ view: 'blogs', w: 5.5 });
  add({ phase: 'outro', a: PH, b: PH, w: 3.5, ...h });
}

let acc = 0;
for (const s of segments) { s.t0 = acc; acc += s.w; }
const TOTAL = acc;
// a car exists only while it's yours: it arrives when you buy it and goes when you trade it in
for (const v of vehicles) {
  const first = v.drives[0].t0, last = v.drives[v.drives.length - 1].t0, offices = segments.filter((s) => s.scene === 'office');
  v.from = Math.max(-1, ...offices.filter((s) => s.t0 < first).map((s) => s.t0));
  v.until = offices.find((s) => s.t0 > last)?.t0 ?? Infinity;
}
function pathAt(path, u) {
  const L = []; let total = 0;
  for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); L.push(l); total += l; }
  let d = u * total;
  for (let i = 0; i < L.length; i++) { if (d <= L[i] || i === L.length - 1) { const k = clamp(d / (L[i] || 1), 0, 1); return [lerp(path[i][0], path[i + 1][0], k), lerp(path[i][1], path[i + 1][1], k)]; } d -= L[i]; }
}
const sceneSwitches = segments.filter((s, j) => j > 0 && s.scene !== segments[j - 1].scene).map((s) => s.t0);

function sample(t) {
  t = clamp(t, 0, TOTAL);
  for (const s of segments) {
    if (t < s.t0 + s.w || s === segments[segments.length - 1]) return { s, u: clamp((t - s.t0) / s.w, 0, 1) };
  }
}

// chapters = places the Next / Prev buttons stop at
const chapters = [];
segments.forEach((s) => {
  if (s.phase === 'inside' && s.first) {
    const c = COMPANIES[s.i];
    chapters.push({ t: s.t0 + 0.01, label: `${c.from} · ${c.short || c.name}`, color: c.color, kind: 'job' });
  } else if (s.phase === 'home' && (s.view !== 'tool' || s.tool === 0)) { // one chapter per spot
    const label = s.view === 'cves' ? `Home · ${CVES.length} CVEs` : s.view === 'certs' ? 'Home · Certifications' : s.view === 'blogs' ? 'Home · Blogs' : 'Home · Tools';
    chapters.push({ t: s.t0 + 0.01, label, color: '#38f2c4', kind: 'home' });
  } else if (s.phase === 'conf') {
    const k = CONFS[s.k];
    chapters.push({ t: s.t0 + 0.01, label: `${k.year} · ${k.name}`, color: k.color || '#facc15', kind: 'conf' });
  }
});
chapters.push({ t: segments[segments.length - 1].t0 + segments[segments.length - 1].w, label: 'Contact', color: '#38f2c4', kind: 'end' });

// ───────────────────────── UI wiring ─────────────────────────
const $ = (sel) => document.querySelector(sel);
document.title = `${CONFIG.name} — Career Journey`;
$('#brand-name').textContent = CONFIG.name;
$('#intro-name').textContent = CONFIG.name;
$('#intro-tagline').textContent = CONFIG.tagline;
$('#outro-text').textContent = CONFIG.outroText;
for (const target of [$('#links'), $('#outro-links')]) {
  for (const l of CONFIG.links) {
    const a = document.createElement('a');
    a.href = l.url; a.textContent = l.label;
    if (!l.url.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; }
    target.appendChild(a);
  }
}

// playback state
let t = 0;
let playing = false;
let seekTarget = null;
let rate = 1;
const playBtn = $('#btn-play');
function setPlaying(p) {
  playing = p;
  playBtn.textContent = p ? '❚❚' : '▶';
  playBtn.setAttribute('aria-label', p ? 'Pause' : 'Play');
  document.body.classList.add('started');
}
function seek(target) { seekTarget = clamp(target, 0, TOTAL); document.body.classList.add('started'); }
const currentChapter = () => {
  const ref = seekTarget ?? t;
  let idx = -1;
  chapters.forEach((c, j) => { if (c.t <= ref + 0.05) idx = j; });
  return idx;
};
function next() {
  const ref = seekTarget ?? t;
  const c = chapters.find((ch) => ch.t > ref + 0.1);
  if (c) seek(c.t);
}
function prev() {
  const ref = seekTarget ?? t;
  const before = chapters.filter((ch) => ch.t < ref - 1.5);
  seek(before.length ? before[before.length - 1].t : 0);
}
function togglePlay() {
  if (!playing && t >= TOTAL - 0.01) { t = 0; seekTarget = null; }
  setPlaying(!playing);
}

const audio = new Ambience();
let soundPref = true;
try { soundPref = localStorage.getItem('music') !== 'off'; } catch (e) { /* storage unavailable */ }
const soundBtn = $('#btn-sound');
function setSound(on) {
  soundPref = on;
  audio.setOn(on);
  soundBtn.textContent = on ? '🔊' : '🔇';
  soundBtn.setAttribute('aria-label', on ? 'Mute sound' : 'Turn sound on');
  try { localStorage.setItem('music', on ? 'on' : 'off'); } catch (e) { /* ignore */ }
}
soundBtn.addEventListener('click', () => setSound(!soundPref));
// browsers allow audio only after a user gesture: start it on the first one
const firstGesture = () => { if (soundPref) setSound(true); };
for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, firstGesture, { once: true, passive: true });
soundBtn.textContent = soundPref ? '🔊' : '🔇'; // audio itself waits for the first click / key / tap

const speedBtn = $('#btn-speed');
speedBtn.addEventListener('click', () => { rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; speedBtn.textContent = `${rate}×`; });
$('#btn-start').addEventListener('click', () => setPlaying(true));
playBtn.addEventListener('click', togglePlay);
$('#btn-next').addEventListener('click', next);
$('#btn-prev').addEventListener('click', prev);
$('#replay').addEventListener('click', () => { t = 0; seekTarget = null; setPlaying(true); });

window.addEventListener('keydown', (e) => {
  if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); prev(); }
  else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
});
let wheelAcc = 0, wheelLock = 0;
window.addEventListener('wheel', (e) => {
  if (e.target.closest && e.target.closest('#card')) return;
  e.preventDefault();
  const now = performance.now();
  if (now < wheelLock) return;
  wheelAcc += e.deltaY;
  if (Math.abs(wheelAcc) > 60) {
    wheelAcc > 0 ? next() : prev();
    wheelAcc = 0; wheelLock = now + 900;
  }
}, { passive: false });
let touchStart = null;
window.addEventListener('touchstart', (e) => { touchStart = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
window.addEventListener('touchend', (e) => {
  if (!touchStart) return;
  const dx = e.changedTouches[0].clientX - touchStart[0], dy = e.changedTouches[0].clientY - touchStart[1];
  const d = Math.abs(dx) > Math.abs(dy) ? -dx : -dy;
  if (Math.abs(d) > 50) d > 0 ? next() : prev();
  touchStart = null;
}, { passive: true });

const timelineEl = $('#timeline');
const tlButtons = chapters.map((ch) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = ch.kind;
  b.style.setProperty('--c', ch.color);
  b.innerHTML = `<span class="lbl">${ch.label}</span><span class="pip">${ch.kind === 'conf' ? '✈' : ''}</span>`;
  b.addEventListener('click', () => seek(ch.t));
  timelineEl.appendChild(b);
  return b;
});

const card = $('#card');
let cardKey = '';
let hoverHold = false; // pause the journey while someone reads / clicks the card
card.addEventListener('mouseenter', () => { hoverHold = !!card.querySelector('.links a, a.chip, .roles a'); });   // only cards with something to click
card.addEventListener('mouseleave', () => { hoverHold = false; });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const linkButtons = (links) => (links || []).filter((l) => l.url)
  .map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('');
function resetCard(kind, color) {
  card.className = card.classList.contains('show') ? `show ${kind}` : kind;
  card.style.setProperty('--c', color);
  for (const sel of ['.sub', '.desc', '.roles', '.chips', '.highlights', '.links']) card.querySelector(sel).innerHTML = '';
  card.querySelector('.roles').classList.remove('plain');
}
function fillCompanyCard(i) {
  const c = COMPANIES[i];
  resetCard('job', c.color);
  card.style.setProperty('--c', c.color);
  card.querySelector('.period').textContent = yearsLabel(c.from, c.to);
  card.querySelector('.company').textContent = c.name;
  card.querySelector('.sub').textContent = c.sub || '';
  card.querySelector('.roles').innerHTML = c.roles.map((r) =>
    `<li><span class="title">${r.title}</span><span class="when">${yearsLabel(r.from, r.to)}</span></li>`).join('');
  card.querySelector('.highlights').innerHTML = (c.highlights || []).map((h) => `<li>${h}</li>`).join('');
}
function fillConfCard(ki) {
  const k = CONFS[ki];
  resetCard('conf', k.color || '#facc15');
  card.querySelector('.period').textContent = `Presented · ${k.year}`;
  card.querySelector('.company').textContent = k.name;
  card.querySelector('.sub').textContent = `📍 ${k.city}`;
  if (k.talk) card.querySelector('.desc').textContent = k.talk;
  card.querySelector('.links').innerHTML = linkButtons(k.links);
}
const SEV = { Critical: '#ef4444', High: '#f97316', Medium: '#facc15', Low: '#22c55e' };
function fillHomeCard(s) {
  const q = (sel) => card.querySelector(sel);
  if (s.view === 'cves') {
    resetCard('home', '#ef4444');
    q('.period').textContent = 'Home · Hall of CVEs';
    q('.company').textContent = `${CVES.length} CVEs`;
    const vendors = [...new Set(CVES.map((c) => c.vendor).filter(Boolean))];
    q('.sub').textContent = 'Found & responsibly disclosed';
    q('.desc').textContent = vendors.join(' · ');
    q('.chips').innerHTML = CVES.map((c) => {
      const real = /^CVE-\d{4}-\d{4,}$/.test(c.id);
      const url = c.link || (real ? `https://nvd.nist.gov/vuln/detail/${c.id}` : '');
      const tag = url ? `a href="${esc(url)}" target="_blank" rel="noopener"` : 'span';
      return `<${tag} class="chip" style="--s:${cveColor(c)}" title="${esc([c.vendor, c.product, c.year].filter(Boolean).join(' · '))}">${esc(c.id)}</${tag.split(' ')[0]}>`;
    }).join('');
  } else if (s.view === 'certs') {
    resetCard('home', '#d4a64a');
    q('.period').textContent = 'Home · Certifications';
    q('.company').textContent = 'Certified';
    q('.roles').classList.add('plain');
    q('.roles').innerHTML = CERTS.map((c) =>
      `<li class="active"><span class="title">${esc(c.code)}</span><span class="when">${esc(c.name)} · ${esc(c.issuer)}</span></li>`).join('');
  } else if (s.view === 'blogs') {
    resetCard('home', '#fbbf24');
    q('.period').textContent = 'Home · Writing';
    q('.company').textContent = 'Blogs';
    q('.sub').textContent = 'Writeups & research notes';
    q('.roles').classList.add('plain');
    q('.roles').innerHTML = BLOGS.map((b) =>
      `<li class="active"><a class="title" href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.title)}</a><span class="when">${esc(b.date || '')}</span></li>`).join('');
    q('.links').innerHTML = linkButtons(CONFIG.blogLinks);
  } else {
    const tl = TOOLS[s.tool];
    resetCard('home', tl.color || '#38f2c4');
    q('.period').textContent = 'Home · Building tools';
    q('.company').textContent = tl.name;
    q('.sub').textContent = tl.tagline || '';
    q('.desc').textContent = tl.description || '';
    q('.chips').innerHTML = (tl.tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join('');
    q('.links').innerHTML = linkButtons(tl.links);
  }
}

// ───────────────────────── animation loop ─────────────────────────
let meY = 0, walkPhase = 0, walkAmp = 0, yaw = 0, pace = 0;
const lastPos = new THREE.Vector2(START_X, ROAD_Z);
const camPos = new THREE.Vector3().copy(camera.position);
const camLook = new THREE.Vector3(START_X, 2, 0);
const badgeColor = new THREE.Color(0x777777);
const tmpColor = new THREE.Color();
const tmpV = new THREE.Vector3();
const yearEl = $('#year .value');
const progressEl = $('#progress span');
const introEl = $('#intro');
const outroEl = $('#outro');
const fadeEl = $('#fade');
const flightEl = $('#flight-label');
let lastYearText = '';
let lastScene = 'street';
let lastChapter = null;

const clock = new THREE.Clock();
function frame() {
  const rawDt = clock.getDelta();
  const step_ = Math.min(rawDt, 0.25) * (playing ? rate : 1);   // real time: a slow computer skips frames instead of slowing down
  const dt = Math.min(step_, 0.1);
  const time = clock.elapsedTime;
  watchPerformance(rawDt);

  // advance the timeline
  if (seekTarget !== null) {
    const rem = seekTarget - t;
    const step = rem * Math.min(1, dt * 2.6) + Math.sign(rem) * dt * 2;
    t = Math.abs(step) >= Math.abs(rem) ? seekTarget : t + step;
    if (t === seekTarget) seekTarget = null;
  } else if (playing && !hoverHold) {
    t += step_;
    if (t >= TOTAL) { t = TOTAL; setPlaying(false); }
  }

  const { s, u } = sample(t);
  const narrow = window.innerWidth < 760;
  let year = COMPANIES[0].from;
  let showCard = false;

  if (s.scene === 'street') {
    const riding = s.phase === 'drive';
    const at = s.path ? pathAt(s.path, u) : [lerp(s.a[0], s.b[0], u), lerp(s.a[1], s.b[1], u)];
    const x = riding ? vehicleX(vehicles[s.veh], t) : at[0], z = at[1];
    const seated = riding || (s.phase === 'getin' && u > 0.45) || (s.phase === 'getout' && u < 0.5);

    // vehicles: position, wheel spin, who's inside
    for (const v of vehicles) {
      const vx = vehicleX(v, t);
      const dxv = vx - v.lastX; v.lastX = vx;
      v.group.position.x = vx;
      for (const w of v.wheels) w.rotation.z -= dxv / w.userData.r;
      const mine = s.veh === v.idx, inThis = seated && mine;
      v.group.visible = t >= v.from && t < v.until;
      v.rider.root.visible = inThis; v.luggage.visible = inThis;
      if (v.door) {
        const k = !mine ? 0 : s.phase === 'board' ? smooth(clamp((u - 0.86) / 0.14, 0, 1)) : s.phase === 'getin' ? 1 - smooth(clamp((u - 0.5) / 0.45, 0, 1)) : s.phase === 'getout' ? smooth(clamp(u / 0.4, 0, 1)) : s.phase === 'alight' ? 1 - smooth(clamp(u / 0.14, 0, 1)) : 0;
        v.door(k);
        // key fob: two blinks and a beep to unlock, one to lock
        const w = mine && s.phase === 'board' ? u * s.w : mine && s.phase === 'alight' ? u * s.w - 0.9 : -1;
        const on = (w > 0.15 && w < 0.32) || (w > 0.5 && w < 0.67 && s.phase === 'board');
        v.flash(on ? 1 : 0); if (on && !v.wasOn) audio.beep(s.phase === 'board'); v.wasOn = on;
        const ribbon = t < v.drives[0].t0 ? 1 - smooth(clamp((t - (v.drives[0].t0 - 0.9)) / 0.6, 0, 1)) : 0; v.bow.visible = ribbon > 0.01; v.bow.scale.setScalar(Math.max(0.01, ribbon));
      }
      if (inThis) v.rider.update(dt, v.rider.clip, 0.5);
      for (const p of v.crew) p.update(dt, p.clip, 0.5);
      v.body.position.y = Math.abs(dxv) > 1e-3 ? Math.sin(time * (v.kind === 'auto' ? 22 : 12)) * (v.kind === 'auto' ? 0.012 : 0.004) : 0;
    }
    if (riding) {
      const v = vehicles[s.veh];
      const sp = Math.abs(easeInOut(clamp(u + 0.02, 0, 1)) - easeInOut(u)) * 50;
      audio.drive(0.18 + sp * 0.12, v.hum * (1 + sp * 0.6));
      const dest = s.house ? 'home' : COMPANIES[s.i].short || COMPANIES[s.i].name;
      flightEl.textContent = v.kind === 'auto' ? `${v.icon}  Auto ride to ${dest}` : `${v.icon}  Driving my new car`;
      flightEl.classList.toggle('show', (v.kind === 'auto' || s.isNew) && u > 0.05 && u < 0.92);   // no caption on later drives in the same car
    } else {
      audio.drive(0, 60);
      const v = vehicles[s.veh], cfg = v && ((CONFIG.vehicles || {})[v.kind] || {});
      const note = !v ? '' : s.phase === 'keys' || s.phase === 'collect' ? `🔑  ${cfg.handover || `Picking up my new ${v.label}`}` : s.phase === 'board' ? (v.kind === 'auto' ? '🛺  My auto is here' : `${v.icon}  Unlocking my new car`) : '';
      if (note) flightEl.textContent = note;
      flightEl.classList.toggle('show', !!note);
    }
    { // the salesperson waits by a new car, hands over the keys, and sees you off
      const nx = segments.find((q) => q.phase === 'keys' && t < q.t0 + q.w + 9 && t > q.t0 - 6);
      world.rep.root.visible = !!nx;
      if (nx) { world.rep.root.position.set(nx.a[0] + 1.55, 0, nx.a[1]); world.rep.update(dt, t > nx.t0 - 0.4 && t < nx.t0 + nx.w ? 'talk' : 'idle', 1); }
    }

    const dx = x - lastPos.x, dz = z - lastPos.y;
    const moved = Math.hypot(dx, dz);
    const prevStep = Math.sin(walkPhase);
    if (moved < 3) walkPhase += moved * 2.99;   // half a stride = 1.05 units, so steps match the feet
    if (!seated && walkAmp > 0.35 && Math.sign(Math.sin(walkPhase)) !== Math.sign(prevStep)) audio.step();
    walkAmp += ((seated ? 0 : clamp(moved / (dt * 1.5 + 1e-6), 0, 1)) - walkAmp) * Math.min(1, dt * 8);
    lastPos.set(x, z);

    let targetYaw = yaw;
    if (moved > 1e-3 && moved < 3) targetYaw = Math.atan2(dx, dz);
    else if (s.phase === 'keys') targetYaw = Math.PI / 2;
    else if (walkAmp < 0.05) targetYaw = 0.35;
    let dy = targetYaw - yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    yaw += dy * Math.min(1, dt * 7);

    meY += (world.groundY(z) - meY) * Math.min(1, dt * 14);
    me.root.position.set(x, meY, z);
    me.root.rotation.y = yaw;
    me.root.visible = !seated && s.phase !== 'outro';
    pace += (clamp(dt > 0 ? moved / dt : 0, 0, 8) - pace) * Math.min(1, dt * 10);
    if (walkAmp > 0.12) me.update(dt, 'brisk', clamp(pace / (1.495 * S), 0.6, 2.6)); else me.update(dt, 'idle', 1);
    world.updateWalkers(dt);

    let joined = -1;
    if (['inside', 'outro', 'exit'].includes(s.phase)) joined = s.i;
    else if (['travel', 'collect', 'keys', 'board', 'getin', 'drive', 'getout', 'alight'].includes(s.phase)) joined = s.house ? s.i : s.i - 1;
    else if (s.phase === 'enter') joined = s.house || u > 0.7 ? s.i : s.i - 1;
    tmpColor.set(joined >= 0 ? COMPANIES[joined].color : 0x777777);
    badgeColor.lerp(tmpColor, Math.min(1, dt * 4));
    me.badgeMat.color.copy(badgeColor);

    buildings.forEach((b, i) => {
      const near = Math.abs(x - b.x) < 2 && z < ROAD_Z - 1.5 && z > FRONT_Z - 2;
      b.open += ((near ? 1 : 0) - b.open) * Math.min(1, dt * 5);
      if (b.leaves) for (const l of b.leaves) l.g.position.x = b.x + l.s * (0.82 + b.open * 1.45); else b.door.rotation.y = b.open * 1.35;
      const isActive = s.bi === i && (s.phase === 'inside' || s.phase === 'outro' || (s.phase === 'enter' && u > 0.6) || (s.phase === 'exit' && u < 0.4));
      b.active += ((isActive ? 1 : 0) - b.active) * Math.min(1, dt * 3);
      b.glass.userData.u.uGlow.value = 0.85 + b.active * 0.9;
      b.accentMat.emissiveIntensity = 0.6 + b.active * 1.6;
      if (b.face) b.face.emissiveIntensity = 1.0 + b.active * 0.6;
      b.lamp.intensity = 18 + b.active * 26;
    });

    // camera
    const focus = s.phase === 'inside' || s.phase === 'outro' ? 1
      : s.phase === 'enter' ? smooth(clamp((u - 0.35) / 0.65, 0, 1))
      : s.phase === 'exit' ? 1 - smooth(clamp(u / 0.65, 0, 1)) : 0;
    const follow = new THREE.Vector3(x + 5.5, 3.5, ROAD_Z + (narrow ? 14.5 : 11.5));
    const followLook = new THREE.Vector3(x + 1.2, 2.7, Math.max(z, FRONT_Z) - 2);
    if (riding) { follow.z += 1.5; followLook.y = 1.75; }
    else if (s.veh !== undefined && s.phase !== 'alight') { follow.x += 1.2; follow.z += 2.2; followLook.x += 1.6; followLook.y = 2.0; }   // keep the wheels above the playback buttons
    let wantPos = follow, wantLook = followLook;
    if (s.bi >= 0 && focus > 0) {
      const b = buildings[s.bi];
      const off = narrow ? 0 : 7;
      const orbit = Math.sin(time * 0.25) * 2.5;
      const fPos = new THREE.Vector3(b.x + off * 0.6 + orbit, b.h * 0.30 + 1.2, ROAD_Z + b.h * 0.9 + (narrow ? 20 : 14));
      const fLook = new THREE.Vector3(b.x + off, b.h * 0.42, FRONT_Z - 2);
      wantPos = follow.clone().lerp(fPos, focus);
      wantLook = followLook.clone().lerp(fLook, focus);
    }
    if (s.phase === 'outro') {
      const o = smooth(u);
      wantPos = wantPos.clone().lerp(new THREE.Vector3(midX, 20, 66), o);
      wantLook = wantLook.clone().lerp(new THREE.Vector3(midX, 9, -6), o);
    }
    if (s.phase === 'intro') {
      const o = 1 - smooth(u);
      wantPos = wantPos.clone().lerp(new THREE.Vector3(START_X + 3.4, 2.3, ROAD_Z + 8), o);
      wantLook = wantLook.clone().lerp(new THREE.Vector3(START_X + 1.6, 2.75, ROAD_Z - 1), o);
    }
    if (lastScene !== 'street') { camPos.copy(wantPos); camLook.copy(wantLook); }
    const camRate = riding ? 5 : 2.6;
    camPos.lerp(wantPos, Math.min(1, dt * camRate));
    camLook.lerp(wantLook, Math.min(1, dt * camRate));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    world.aimSun(camLook.x, -4);


    if (s.i >= 0) year = s.house || s.phase === 'exit' ? endYear(COMPANIES[s.i]) : s.phase === 'outro' ? endYear(COMPANIES[s.i]) : COMPANIES[s.i].from;
    draw(scene, camera, { exposure: 0.95 });
  } else if (s.scene === 'office') {
    audio.drive(0, 60); flightEl.classList.remove('show');
    const c = COMPANIES[s.i];
    showCard = true;
    if (cardKey !== `c${s.i}`) { fillCompanyCard(s.i); cardKey = `c${s.i}`; }
    year = Math.min(s.y1, Math.floor(lerp(s.y0, s.y1 + (s.last ? 0.999 : 0), u)));
    card.querySelectorAll('.roles li').forEach((li, ri) => {
      const r = c.roles[ri];
      li.classList.toggle('active', year >= r.from && (year < (r.to ?? Infinity) || ri === c.roles.length - 1));
    });
    office.update(s.i, dt, time, narrow, u);
    draw(office.scene, office.camera, { exposure: 0.92, bloomAmount: 0.14 });
  } else if (s.scene === 'home') {
    audio.drive(0, 60);
    year = endYear(COMPANIES[s.i]);
    showCard = true;
    flightEl.classList.remove('show');
    homeFrame(s, u, dt, time, narrow, lastScene !== 'home');
  } else {
    // ── globe ──
    audio.drive(0, 60);
    const trip = trips[s.k];
    const k = trip.k;
    year = k.year;
    trips.forEach((tr, j) => {
      const seqOf = segments.find((sg) => sg.k === j && sg.phase === 'flyout')?.seq ?? 999;
      const done = seqOf < s.seq, current = j === s.k;
      const seen = done || current;
      tr.pin.visible = seen;
      tr.label.visible = seen;
      tr.tube.visible = seen;
      tr.tube.material.opacity = current ? 0.95 : 0.35;
      if (!current || s.phase !== 'flyout') tr.tube.geometry.setDrawRange(0, Infinity);
      const ring = tr.pin.userData.ring;
      const pulse = current && s.phase === 'conf' ? (time * 1.2) % 1 : 0;
      ring.scale.setScalar(1 + pulse * 3);
      ring.material.opacity = current && s.phase === 'conf' ? 1 - pulse : 0.6;
    });
    // tracks that share a destination draw over each other — fine.

    let focusPt;
    if (s.phase === 'conf') {
      plane.visible = false;
      focusPt = latLon(k.lat, k.lon);
      showCard = true;
      if (cardKey !== `k${s.k}`) { fillConfCard(s.k); cardKey = `k${s.k}`; }
      flightEl.classList.remove('show');
    } else {
      const e = easeInOut(u);
      const along = s.phase === 'flyout' ? e : 1 - e;
      if (s.phase === 'flyout') {
        trip.tube.geometry.setDrawRange(0, Math.ceil(e * trip.TS) * trip.RS * 6);
      }
      const p = trip.curve.getPointAt(along);
      const tan = trip.curve.getTangentAt(along).multiplyScalar(s.phase === 'flyout' ? 1 : -1);
      plane.visible = true;
      plane.position.copy(p);
      plane.up.copy(p).normalize();
      plane.lookAt(tmpV.copy(p).add(tan));
      focusPt = p;
      flightEl.textContent = s.phase === 'flyout' ? `✈  Flying to ${k.city}` : '✈  Heading home';
      flightEl.classList.toggle('show', s.phase === 'flyout' ? u < 0.9 : u > 0.05 && u < 0.95);
    }

    const dist = narrow ? 40 : 29;
    const want = focusPt.clone().normalize().add(new THREE.Vector3(0, 0.35, 0)).normalize().multiplyScalar(dist);
    if (!narrow && s.phase === 'conf') { // nudge globe left so the card fits on the right
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), want).normalize();
      want.addScaledVector(right, 6).setLength(dist);
    }
    if (lastScene !== 'globe') globeCamPos.copy(latLon(HOME.lat, HOME.lon).normalize().add(new THREE.Vector3(0, 0.35, 0)).normalize().multiplyScalar(dist));
    globeCamPos.lerp(want, Math.min(1, dt * 2)).setLength(dist);
    globeCam.position.copy(globeCamPos);
    globeCam.lookAt(0, narrow ? -R * 0.45 : 0, 0); // on phones, lift the globe above the card
    sun.position.copy(globeCamPos).normalize().multiplyScalar(30).add(new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), globeCamPos).normalize().multiplyScalar(-24)).add(new THREE.Vector3(0, 12, 0));
    homePin.userData.ring.scale.setScalar(1 + ((time * 0.8) % 1) * 1.5);

    // project HTML labels
    const camDir = globeCam.position.clone().normalize();
    for (const l of globeLabels) {
      const facing = l.pos.clone().normalize().dot(camDir);
      if (!l.visible || facing < 0.2) { l.el.style.opacity = 0; continue; }
      const sp = l.pos.clone().project(globeCam);
      l.el.style.opacity = Math.min(1, (facing - 0.2) * 4);
      l.el.style.transform = `translate(-50%, -100%) translate(${(sp.x * 0.5 + 0.5) * window.innerWidth}px, ${(-sp.y * 0.5 + 0.5) * window.innerHeight}px)`;
    }
    globe.userData.clouds.rotation.y = time * 0.004;
    globeCam.updateMatrixWorld();
    sunDirView.value.copy(sun.position).normalize().transformDirection(globeCam.matrixWorldInverse);
    draw(globeScene, globeCam, { exposure: 1.05, ao: false, bloomAmount: 0.3 });
  }
  lastScene = s.scene;
  audio.setScene(s.scene);
  document.body.classList.toggle('globe', s.scene === 'globe');

  // fade at scene switches
  let fade = 0;
  for (const b of sceneSwitches) fade = Math.max(fade, 1 - Math.abs(t - b) / 0.6);
  fadeEl.style.opacity = clamp(fade, 0, 1);

  card.classList.toggle('show', showCard);
  document.body.classList.toggle('card-open', showCard);
  const yt = String(year);
  if (yt !== lastYearText) { yearEl.textContent = yt; lastYearText = yt; }

  const ci = currentChapter();
  if (ci !== lastChapter) { if (ci >= 0 && lastChapter !== null) audio.chime(); lastChapter = ci; }
  tlButtons.forEach((b, j) => {
    b.classList.toggle('active', j === ci);
    b.classList.toggle('visited', j < ci);
  });
  progressEl.style.width = `${(t / TOTAL) * 100}%`;
  introEl.classList.toggle('hidden', !(s.phase === 'intro' && !document.body.classList.contains('started')));
  outroEl.classList.toggle('hidden', !(s.phase === 'outro' && u > 0.55));

  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  for (const cam of [camera, globeCam, homeCam, office.camera]) {
    cam.aspect = window.innerWidth / window.innerHeight;
    cam.updateProjectionMatrix();
  }
  resize();
});

// draw every scene once behind the loading screen, so nothing stutters the first time it appears
me.update(0, 'idle');
if (!window.__skipWarm) {
  const pause = () => new Promise((r) => setTimeout(r, 0));
  const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  const spots = [...buildingX, HOUSE_X];
  for (const [i, x] of spots.entries()) { loadingEl.textContent = `Preparing the scenes… ${Math.round((i / (spots.length + COMPANIES.length + 2)) * 100)}%`; world.aimSun(x, -4); camera.position.set(x + 4, 9, 40); camera.lookAt(x, 5, -6); draw(scene, camera); await pause(); }
  for (const o of hidden) o.visible = false;
  for (let i = 0; i < COMPANIES.length; i++) { office.update(i, 0.01, 0, false, 0.5); draw(office.scene, office.camera); await pause(); }
  homeCam.position.set(0, 5, 8); homeCam.lookAt(2, 3, -8); draw(homeScene, homeCam); homeCam.position.set(-4, 5, 4); homeCam.lookAt(10, 2, -4); draw(homeScene, homeCam); await pause();
  globeCam.position.set(12, 10, 24); globeCam.lookAt(0, 0, 0); draw(globeScene, globeCam);
  camera.position.copy(camPos); clock.getDelta();
}
loadingEl.classList.add('done');
requestAnimationFrame(frame);

// tiny hook for automated screenshots / debugging
window.__journey = { frame, office, scene, camera, renderer, world, seekTo: (x) => { t = x; seekTarget = null; }, segments, get t() { return t; }, TOTAL };
