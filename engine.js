// Renderer, photographic lighting, post-processing and asset loading.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const S = 1.4;                       // world units per metre
const MOBILE = window.innerWidth < 760 || /Android|iPhone|iPad/i.test(navigator.userAgent);

const canvas = document.getElementById('scene');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

// ── post-processing: contact shadows (GTAO) → bloom → tone mapping ──
const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
const gtao = new GTAOPass(new THREE.Scene(), new THREE.PerspectiveCamera(), 4, 4);
gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 10, screenSpaceRadius: false });
gtao.blendIntensity = 0.9;
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.55, 1.0);
{ const full = gtao.setSize.bind(gtao); gtao.setSize = (w, h) => full(Math.round(w / 2), Math.round(h / 2)); }   // contact shadows at half size: much cheaper, looks the same
composer.addPass(renderPass); composer.addPass(gtao); composer.addPass(bloom); composer.addPass(new OutputPass());

// quality level: 2 = everything, 1 = no contact shadows, 0 = also lower resolution
let quality = MOBILE ? 1 : 2;
const forced = new URLSearchParams(location.search).get('quality');
if (forced !== null) quality = Math.max(0, Math.min(2, Number(forced) || 0));
export function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, quality === 2 ? 1.5 : quality === 1 ? 1.25 : 1);
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  gtao.enabled = quality === 2;
}
resize();

let drawn = 0, lastScene = null;
export function draw(scene, camera, { exposure = 1, ao = true, bloomAmount = 0.22 } = {}) {
  if (window.__skipDraw) return;                    // used by automated tests
  renderPass.scene = gtao.scene = scene;
  renderPass.camera = gtao.camera = camera;
  if (gtao.enabled) {
    const u = gtao.gtaoMaterial.uniforms;
    u.cameraNear.value = camera.near; u.cameraFar.value = camera.far;
  }
  gtao.blendIntensity = ao ? 0.9 : 0;
  bloom.strength = bloomAmount;
  // refreshing shadows every other frame is invisible and saves a full scene pass
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = lastScene !== scene || (++drawn % 2 === 0); lastScene = scene;
  renderer.toneMappingExposure = exposure;
  composer.render();
}
// step the quality down if this device can't keep up
let slow = 0, warm = 0;
export function watchPerformance(dt) {
  if (forced !== null || document.hidden || ++warm < 90) return;
  slow = dt > 1 / 28 ? slow + dt : Math.max(0, slow - dt * 2);
  if (slow > 1.6 && quality > 0) { quality--; slow = 0; warm = 0; resize(); }
}

// ── assets ──
const texLoader = new THREE.TextureLoader();
function tex(url, srgb = false, repeat = true) {
  return texLoader.loadAsync(url).then((t) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = MAX_ANISO;
    return t;
  });
}
export async function loadAssets(onProgress, rides = []) {
  const gl = new GLTFLoader();
  const a = 'assets/';
  const jobs = {
    sky: new RGBELoader().loadAsync(a + 'sky.hdr'),
    font: new FontLoader().loadAsync(a + 'font.json'),
    view: tex(a + 'view.webp', true, false),
  };
  for (const n of ['me', 'driver', ...rides, 'plane', 'trees', 'colleague', 'suit', 'props']) jobs[n] = gl.loadAsync(`${a}${n}.glb`);
  for (const n of ['asphalt', 'paver', 'brick', 'plaster']) { jobs[n + '_c'] = tex(`${a}${n}_c.webp`, true); jobs[n + '_n'] = tex(`${a}${n}_n.webp`); }
  for (const n of ['grass_c', 'wood_c', 'earth_day', 'earth_night']) jobs[n] = tex(`${a}${n}.webp`, true);
  jobs.earth_brc = tex(a + 'earth_brc.webp');
  const keys = Object.keys(jobs);
  let done = 0;
  const out = {};
  await Promise.all(keys.map(async (k) => { out[k] = await jobs[k]; onProgress(++done / keys.length); }));
  return out;
}

// ── small modelling kit ──
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
/** PBR material from a colour + normal map; geometry UVs are in world units, `size` = units per tile */
export function surface(map, normal, size, { normalStrength = 1, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const rep = (t) => { if (!t) return null; const c = t.clone(); c.repeat.set(1 / size, 1 / size); c.needsUpdate = true; return c; };
  m.map = rep(map); m.normalMap = rep(normal);
  m.normalScale.setScalar(normalStrength);
  return m;
}
/** Collects boxes per material and merges them into one mesh each (few draw calls). UVs are world-sized. */
export class Kit {
  constructor() { this.lists = new Map(); }
  box(material, w, h, d, x, y, z, rot) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      const px = p.getX(i) + x, py = p.getY(i) + y, pz = p.getZ(i) + z;
      if (nx > 0.5) uv.setXY(i, pz, py); else if (ny > 0.5) uv.setXY(i, px, pz); else uv.setXY(i, px, py);
    }
    if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
    g.translate(x, y, z);
    return this.geo(material, g);
  }
  geo(material, g) {
    if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.lists.has(material)) this.lists.set(material, []);
    this.lists.get(material).push(g);
    return this;
  }
  cyl(material, r1, r2, h, x, y, z, seg = 14, rot) {
    const g = new THREE.CylinderGeometry(r1, r2, h, seg);
    if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
    g.translate(x, y, z);
    return this.geo(material, g);
  }
  build(parent, cast = true) {
    for (const [m, list] of this.lists) {
      const mesh = new THREE.Mesh(mergeGeometries(list), m);
      mesh.castShadow = cast && !m.transparent; mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.lists.clear();
  }
}

/** Office glass: reflects the sky and shows a furnished room behind each pane (interior mapping). */
export function windowGlass({ room = [4, 4, 6], origin = [0, 0], tint = 0x6f8791, lit = 0.55, warmth = 1, reflect = 1, desks = true }) {
  const m = new THREE.MeshStandardMaterial({ color: tint, metalness: 1, roughness: 0.06, envMapIntensity: reflect });
  const u = m.userData.u = {
    uLit: { value: lit }, uGlow: { value: 1 }, uRoom: { value: new THREE.Vector3(...room) },
    uOrigin: { value: new THREE.Vector2(...origin) }, uWarm: { value: warmth },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIT; varying vec2 vIU; uniform vec2 uOrigin;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        { vec3 N = normalize(mat3(modelMatrix) * objectNormal); vec3 T = normalize(cross(vec3(0.,1.,0.), N));
          vec3 wp = (modelMatrix * vec4(transformed, 1.)).xyz; vec3 V = wp - cameraPosition;
          vIT = vec3(dot(V, T), V.y, -dot(V, N)); vIU = vec2(dot(wp, T) - uOrigin.x * T.x, wp.y - uOrigin.y); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vIT; varying vec2 vIU; uniform float uLit, uGlow, uWarm; uniform vec3 uRoom;
        float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        vec3 interior() {
          vec2 c = floor(vIU / uRoom.xy); vec3 p = vec3(fract(vIU / uRoom.xy) * uRoom.xy, 0.); vec3 d = normalize(vIT); d.z = max(d.z, .02); d += vec3(lessThan(abs(d), vec3(1e-3))) * 2e-3;
          vec3 tt = (step(0., d) * uRoom - p) / (d + vec3(1e-6)); float t = clamp(min(tt.z, min(tt.x, tt.y)), 0., 60.); vec3 q = p + d * t;
          float a = h1(c), b = h1(c + 7.7), on = step(a, uLit);
          vec3 wall = mix(vec3(.62,.60,.56), vec3(.45,.50,.56), b); vec3 col;
          if (tt.y <= t) { if (d.y > 0.) { vec2 g = fract(q.xz / vec2(1.7, 2.2)); float pan = step(.25, g.x) * step(g.x, .75) * step(.2, g.y) * step(g.y, .8); col = vec3(.5) + pan * vec3(2.6); } else col = vec3(.20,.18,.17); }
          else if (tt.z <= t) { col = wall; float sh = step(q.y, uRoom.y * (.35 + .4 * b)) * step(.25, fract(q.x / 1.6 + b)); col = mix(col, vec3(.25,.20,.17) * (1. + a), sh * .75); }
          else col = wall * .75;
          // a row of desks and screens part-way in
          float zd = uRoom.z * .45; float td = zd / d.z; vec3 k = p + d * td;
          if (${desks} && td < t && k.y < 1.75 && k.x > 0. && k.x < uRoom.x) { float cell = fract(k.x / 1.45 + b); if (k.y < 1.05) col = vec3(.22,.21,.21); else if (cell > .22 && cell < .78) col = mix(vec3(.05), vec3(.35,.55,.75), step(.4, h1(c + floor(k.x / 1.45))) * on); }
          vec3 light = mix(vec3(1.), vec3(1., .80, .55), uWarm * (.4 + .6 * b));
          float fall = mix(1., .55, q.z / uRoom.z);
          col = clamp(col, 0., 3.2);
          return col * light * (on * .62 * uGlow + .045) * fall * .9;
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += interior();');
  };
  return m;
}

/** A rigged person with cross-fading motion-captured clips. */
export function makePerson(gltf, height = S) {
  const root = new THREE.Group();
  const body = cloneSkinned(gltf.scene);
  body.scale.setScalar(height);
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    if (o.material.name.includes('opacity')) { o.material.transparent = false; o.material.alphaTest = 0.4; o.material.side = THREE.DoubleSide; }
    o.material.envMapIntensity = 0.9;
  });
  root.add(body);
  const mixer = new THREE.AnimationMixer(body);
  const actions = {};
  for (const c of gltf.animations) { actions[c.name] = mixer.clipAction(c); actions[c.name].play().setEffectiveWeight(0); }
  const weights = {};
  let first = true;
  return {
    root, body, mixer, actions,
    /** ease toward the named clip; speed scales playback */
    update(dt, name, speed = 1) {
      for (const [n, a] of Object.entries(actions)) {
        const want = n === name ? 1 : 0;
        weights[n] = first ? want : (weights[n] ?? 0) + (want - (weights[n] ?? 0)) * Math.min(1, dt * 7);
        a.setEffectiveWeight(weights[n]);
        if (n === name) a.setEffectiveTimeScale(speed);
      }
      first = false;
      mixer.update(dt);
    },
  };
}
