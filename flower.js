import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const container = document.querySelector('#scene');
const status = document.querySelector('#status');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const letter = document.querySelector('#love-letter');
const letterButton = document.querySelector('#open-letter');
letterButton.addEventListener('click', () => { letter.scrollTop = 0; letter.showModal(); });
letter.addEventListener('close', () => letterButton.focus());
const percent = new Intl.NumberFormat('fa-IR', { style: 'percent', maximumFractionDigits: 0 });

const state = { bloom: 1, targetBloom: 1, tone: 'rose', playing: !reducedMotion.matches, frames: 0 };
const tones = { rose: ['#b9436e', '#f091b3'], ivory: ['#d3b675', '#fff9e9'], apricot: ['#d77c53', '#ffdab3'], lilac: ['#9271b3', '#e0c8ec'] };
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
} catch {
  status.textContent = 'مرورگرت نتوانست نمایش سه‌بعدی را فعال کند. شتاب‌دهی سخت‌افزاری مرورگر را روشن کن یا با مرورگر دیگری گلت را ببین.';
  throw new Error('WebGL is unavailable');
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.append(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', event => {
  event.preventDefault(); status.hidden = false;
  status.textContent = 'نمایش سه‌بعدی متوقف شد. صفحه را دوباره باز کن تا گلت برگردد.';
});
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.minDistance = 5;
controls.maxDistance = 17;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI * 0.74;
controls.autoRotateSpeed = 0.35;
scene.add(new THREE.HemisphereLight(0xfff5ed, 0xc1bfab, 1.8));
scene.add(new THREE.AmbientLight(0xffffff, 0.9));
const key = new THREE.DirectionalLight(0xfff1e5, 2.8);
key.position.set(-3, 7, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.1, far: 25 });
key.shadow.bias = -0.0006;
key.shadow.normalBias = 0.035;
key.shadow.radius = 4;
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 1.6);
rim.position.set(4, 4, -4);
scene.add(rim);
const flower = new THREE.Group();
scene.add(flower);
const head = new THREE.Group();
head.position.y = 1.18;
head.rotation.z = -0.09;
flower.add(head);
const petals = [];
const petalMaterials = [];

// A curved surface, not a flat sprite: t runs root-to-tip and u edge-to-edge.
function botanicalGeometry(length, width, isLeaf = false) {
  const rows = 42, columns = 22;
  const positions = [], colors = [], indices = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const profile = Math.pow(Math.sin(Math.PI * t), isLeaf ? 0.85 : 0.62);
    for (let j = 0; j <= columns; j++) {
      const u = j / columns * 2 - 1;
      const x = u * width * profile;
      const y = isLeaf
        ? 0.23 * Math.sin(t * Math.PI) + 0.16 * t - 0.13 * u * u * profile
        : 0.24 * Math.sin(t * Math.PI) + 0.12 * t * t + 0.10 * u * u * profile + 0.12 * u * profile;
      positions.push(x, y, t * length);
      const vein = isLeaf ? 0 : 0.025 * Math.sin(u * 36 + t * 4);
      const shade = isLeaf ? 0.7 + 0.22 * (1 - Math.abs(u)) : 0.68 + 0.30 * t + vein;
      colors.push(shade, shade, shade);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
    const a = i * (columns + 1) + j, b = a + columns + 1;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
// All variation is seeded: rotation and reloads must not regenerate a different flower.
function petalVariation(seed, channel) {
  const value = Math.sin(seed * 127.1 + channel * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function createPetalNormalMap() {
  const width = 256, height = 512;
  const heights = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const t = 1 - y / (height - 1);
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1) * 2 - 1;
      // Fine, slightly branching veins follow the petal's root-to-edge fan.
      const flow = u * 10 + 0.15 * Math.sin(t * 5 + u * 3);
      const veins = Math.pow(0.5 + 0.5 * Math.cos(flow * Math.PI * 2), 10);
      const fineVeins = Math.pow(0.5 + 0.5 * Math.cos((flow * 2.1 + t * 0.45) * Math.PI * 2), 12);
      heights[y * width + x] = (veins * 0.65 + fineVeins * 0.18) * Math.sin(Math.PI * t * 0.85);
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const left = heights[y * width + Math.max(0, x - 1)];
    const right = heights[y * width + Math.min(width - 1, x + 1)];
    const up = heights[Math.max(0, y - 1) * width + x];
    const down = heights[Math.min(height - 1, y + 1) * width + x];
    const nx = (left - right) * 1.8, ny = (down - up) * 1.8;
    const inverseLength = 1 / Math.hypot(nx, ny, 1);
    const offset = (y * width + x) * 4;
    pixels.data[offset] = Math.round((nx * inverseLength * 0.5 + 0.5) * 255);
    pixels.data[offset + 1] = Math.round((ny * inverseLength * 0.5 + 0.5) * 255);
    pixels.data[offset + 2] = Math.round((inverseLength * 0.5 + 0.5) * 255);
    pixels.data[offset + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

const petalBase = 0.18;
function createPetalGeometry(length, width, seed, layer, count) {
  const rows = 44, columns = 32;
  const positions = [], budPositions = [], colors = [], uvs = [], indices = [];
  const phase = petalVariation(seed, 1) * Math.PI * 2;
  const asymmetry = (petalVariation(seed, 2) - 0.5) * 0.11;
  const curl = 0.085 + petalVariation(seed, 3) * 0.065;
  const cup = 0.11 + petalVariation(seed, 4) * 0.055;
  for (let i = 0; i <= rows; i++) {
    // A fan domain gives a genuinely rounded outer lip, rather than a collapsed tip.
    const t = Math.max(0.0005, i / rows);
    for (let j = 0; j <= columns; j++) {
      const u = j / columns * 2 - 1;
      const angle = u * Math.PI * 0.5;
      const edge = Math.pow(t, 4);
      const notch = 0.042 * Math.exp(-65 * u * u);
      const scallop = 1 + (0.023 * Math.sin(angle * 5 + phase) - notch) * edge;
      const x = width * Math.sin(angle) * Math.pow(t, 1.12) * (1 + asymmetry * u) * scallop;
      const longitudinal = t * (0.51 + 0.49 * Math.cos(angle));
      const z = length * longitudinal * scallop + asymmetry * x * t;
      const tip = THREE.MathUtils.smoothstep(longitudinal, 0.62, 1);
      const bowl = 0.26 * longitudinal * longitudinal - 0.04 * Math.sin(longitudinal * Math.PI);
      const raisedEdge = cup * Math.pow(Math.abs(u), 2.5) * Math.pow(t, 1.7);
      const roll = -curl * tip * tip * (1.55 - layer * 0.21);
      const ruffle = 0.024 * (Math.sin(angle * 4 + phase) + 0.3 * Math.sin(angle * 9 - phase)) * edge;
      const twist = (0.045 + asymmetry) * u * t * t;
      const y = bowl + raisedEdge + roll + ruffle + twist;
      positions.push(x, y, z);
      // In the bud, each petal wraps an angular sector of a tapered ellipsoid.
      // Rotating an open spoon upright instead would make the petals cut across one another.
      const budAngle = u * Math.PI / count * 1.9;
      const envelope = Math.pow(Math.sin(Math.PI * longitudinal), 0.72);
      const radius = (0.38 - layer * 0.065) * envelope * (1 - 0.12 * longitudinal);
      const budHeight = (1.72 - layer * 0.085) * longitudinal;
      // Keep the throat open around the stamens; only the tips meet at the axis.
      const throat = petalBase * (1 - THREE.MathUtils.smoothstep(longitudinal, 0.48, 1));
      budPositions.push(Math.sin(budAngle) * radius, budHeight,
        Math.cos(budAngle) * radius + throat - petalBase);
      uvs.push(j / columns, i / rows);
      // A deeper base and softly lit edges suggest thin, unevenly pigmented tissue.
      const root = THREE.MathUtils.smoothstep(longitudinal, 0.02, 0.72);
      const pigment = 0.025 * Math.sin(longitudinal * 8 + phase + u * 2);
      const veinFlow = u * 6 + 0.12 * Math.sin(longitudinal * 5 + u * 3);
      const veinPigment = 0.016 * Math.pow(0.5 + 0.5 * Math.cos(veinFlow * Math.PI * 2), 8) * Math.sin(Math.PI * t * 0.85);
      const rim = Math.pow(t, 12);
      const shade = 0.56 + root * 0.42 + pigment + rim * 0.16 - veinPigment;
      colors.push(shade, shade * (0.74 + root * 0.26 + rim * 0.12), shade * (0.9 + root * 0.1 + rim * 0.08));
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
    const a = i * (columns + 1) + j, b = a + columns + 1;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const budGeometry = new THREE.BufferGeometry();
  budGeometry.setIndex(indices);
  budGeometry.setAttribute('position', new THREE.Float32BufferAttribute(budPositions, 3));
  budGeometry.computeVertexNormals();
  geometry.morphAttributes.position = [budGeometry.getAttribute('position')];
  geometry.morphAttributes.normal = [budGeometry.getAttribute('normal')];
  geometry.computeBoundingBox();
  return geometry;
}

const petalNormalMap = createPetalNormalMap();
for (let layer = 0; layer < 4; layer++) {
  const count = [11, 10, 8, 6][layer];
  const length = [1.9, 1.62, 1.28, 0.88][layer];
  const width = [0.69, 0.61, 0.51, 0.39][layer];
  const material = new THREE.MeshPhysicalMaterial({
    color: '#ef9eb3', side: THREE.DoubleSide, roughness: 0.83,
    emissive: new THREE.Color('#ef9eb3'), emissiveIntensity: 0.45,
    metalness: 0, sheen: 0.28, sheenColor: new THREE.Color('#fff0ef'),
    sheenRoughness: 0.95, vertexColors: true,
    normalMap: petalNormalMap, normalScale: new THREE.Vector2(0.55, 0.35),
  });
  petalMaterials.push(material);
  for (let i = 0; i < count; i++) {
    const seed = 1 + layer * 19 + i;
    const pivot = new THREE.Group();
    const angle = i / count * Math.PI * 2 + layer * 0.53 + (petalVariation(seed, 5) - 0.5) * 0.095;
    pivot.rotation.y = angle;
    pivot.position.set(Math.sin(angle) * petalBase, layer * 0.085 + (petalVariation(seed, 6) - 0.5) * 0.026, Math.cos(angle) * petalBase);
    const geometry = createPetalGeometry(
      length * (0.95 + petalVariation(seed, 7) * 0.10),
      width * (0.93 + petalVariation(seed, 8) * 0.14), seed, layer, count,
    );
    const petal = new THREE.Mesh(geometry, material);
    petal.rotation.z = 0.055 + (petalVariation(seed, 9) - 0.5) * 0.10;
    petal.castShadow = true;
    // Thin overlapping tissue should not develop hard self-shadow stripes.
    petal.receiveShadow = false;
    pivot.add(petal);
    head.add(pivot);
    petals.push({ petal, rollAngle: petal.rotation.z, openAngle: -0.08 - layer * 0.055 + (petalVariation(seed, 10) - 0.5) * 0.065, layer });
  }
}
const petalSurfaceSummary = {
  uniqueGeometries: new Set(petals.map(({ petal }) => petal.geometry)).size,
  hasFiniteSurfaces: petals.every(({ petal }) =>
    ['position', 'normal', 'uv'].every(name => petal.geometry.getAttribute(name).array.every(Number.isFinite)) &&
    ['position', 'normal'].every(name => petal.geometry.morphAttributes[name][0].array.every(Number.isFinite))),
  veinMapSize: [petalNormalMap.image.width, petalNormalMap.image.height],
  sizes: petals.map(({ petal }) => petal.geometry.boundingBox.getSize(new THREE.Vector3()).toArray()),
};
const green = new THREE.MeshStandardMaterial({ color: '#496c38', roughness: 0.85, side: THREE.DoubleSide, vertexColors: true });
const stemMaterial = new THREE.MeshStandardMaterial({ color: '#4f6e3b', roughness: 0.78 });
const stemCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.06, -2.6, 0), new THREE.Vector3(-0.15, -1.4, 0.04),
  new THREE.Vector3(0.12, -0.15, -0.06), new THREE.Vector3(0, 1.20, 0),
]);
const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 56, 0.047, 10, false), stemMaterial);
stem.castShadow = true;
flower.add(stem);
const stemVertices = stem.geometry.attributes.position;
const rest = stemVertices.array.slice();
const leaves = [];
for (const [height, angle, length] of [[-1.15, 1.6, 1.55], [-0.35, 4.4, 1.3], [-1.85, 3.6, 0.85]]) {
  const leaf = new THREE.Group();
  const blade = new THREE.Mesh(botanicalGeometry(length, length * 0.24, true), green);
  const stalk = new THREE.CatmullRomCurve3([
    new THREE.Vector3(), new THREE.Vector3(0, 0.018, 0.105), new THREE.Vector3(0, 0.075, 0.22),
  ]);
  const petiole = new THREE.Mesh(new THREE.TubeGeometry(stalk, 12, 0.026, 8), stemMaterial);
  blade.position.copy(stalk.getPoint(1));
  leaf.add(petiole, blade);
  // Match each attachment to the actual curve, not a fixed horizontal offset.
  let low = 0, high = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (stemCurve.getPoint(mid).y < height) low = mid; else high = mid;
  }
  leaf.position.copy(stemCurve.getPoint(high));
  leaves.push({ leaf, anchor: leaf.position.clone(), length });
  leaf.rotation.set(-0.38, angle, 0.12, 'YXZ');
  blade.castShadow = blade.receiveShadow = petiole.castShadow = true;
  flower.add(leaf);
  const veinCurve = new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => {
    const t = i / 20;
    return new THREE.Vector3(0, 0.23 * Math.sin(t * Math.PI) + 0.16 * t + 0.008, t * length);
  }));
  const vein = new THREE.Mesh(new THREE.TubeGeometry(veinCurve, 20, 0.008, 4, false), stemMaterial);
  blade.add(vein);
}
const calyx = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 12), stemMaterial);
calyx.position.y = -0.06; calyx.scale.y = 0.45; head.add(calyx);
// Every petal layer and the central disk share one continuous receptacle.
const receptacle = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.30, 32), petalMaterials[3]);
receptacle.geometry.setAttribute('color', new THREE.Float32BufferAttribute(
  new Float32Array(receptacle.geometry.attributes.position.count * 3).fill(1), 3));
receptacle.position.y = 0.13;
head.add(receptacle);
const gold = new THREE.MeshStandardMaterial({ color: '#d6a645', roughness: 0.72 });
const filamentMaterial = new THREE.MeshStandardMaterial({ color: '#eedb9b', roughness: 0.8 });
const seedCenter = new THREE.Group();
head.add(seedCenter);
seedCenter.position.y = 0.28;
const center = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 12), gold);
center.scale.y = 0.55; seedCenter.add(center);
const pollenGeometry = new THREE.SphereGeometry(0.029, 8, 6);
for (let i = 0; i < 67; i++) {
  const angle = i * 2.3999632297;
  const radius = 0.015 * Math.sqrt(i);
  const height = 0.23 + 0.10 * Math.sin(i * 7.7);
  const filament = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, height, 5), filamentMaterial);
  const axis = new THREE.Vector3(Math.cos(angle) * radius * 2.8, 1, Math.sin(angle) * radius * 2.8).normalize();
  filament.position.set(Math.cos(angle) * radius, 0.012, Math.sin(angle) * radius).addScaledVector(axis, height / 2);
  filament.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  seedCenter.add(filament);
  const pollen = new THREE.Mesh(pollenGeometry, gold);
  pollen.position.set(0, height / 2, 0);
  pollen.scale.set(1, 0.75, 1); filament.add(pollen);
}
// Transparent shadow receiver lets the page color show through, without a horizon.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.10 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -2.65; floor.receiveShadow = true; scene.add(floor);

function setTone(tone) {
  const [dark, light] = tones[tone];
  state.tone = tone;
  petalMaterials.forEach((material, i) => {
    material.color.copy(new THREE.Color(light).lerp(new THREE.Color(dark), 0.08 + i * 0.23));
    // A small tissue-colored fill approximates light scattered through thin petals.
    material.emissive.copy(material.color);
  });
  document.querySelectorAll('[data-tone]').forEach(button => {
    const selected = button.dataset.tone === tone;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}
function syncMotion() {
  controls.autoRotate = state.playing;
  document.querySelector('#motion').setAttribute('aria-pressed', String(state.playing));
  document.querySelector('#motion-icon').textContent = state.playing ? 'Ⅱ' : '▷';
  document.querySelector('#motion-text').textContent = state.playing ? 'توقف' : 'ادامه';
}
function resetCamera() {
  camera.position.set(4.8, 8.5, 9.2);
  controls.target.set(0, -0.05, 0);
  // Flush residual orbit damping so Reset really restores the original viewpoint.
  const damping = controls.enableDamping;
  controls.enableDamping = false; controls.update();
  camera.position.set(4.8, 8.5, 9.2); controls.update();
  controls.enableDamping = damping;
}
function resize() {
  const { innerWidth: width, innerHeight: height } = window;
  const mobile = width <= 760;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.fov = mobile ? (height < 720 ? 64 : 60) : 36;
  camera.clearViewOffset();
  // Shift the specimen into the open side of the editorial composition.
  camera.setViewOffset(width, height, mobile ? width * 0.02 : width * 0.15, mobile ? -height * (height < 720 ? 0.075 : 0.135) : height * 0.015, width, height);
  camera.updateProjectionMatrix();
}
const slider = document.querySelector('#bloom');
slider.addEventListener('input', () => {
  state.targetBloom = Number(slider.value) / 100;
  document.querySelector('#bloom-value').value = percent.format(state.targetBloom);
});
document.querySelectorAll('[data-tone]').forEach(button => button.addEventListener('click', () => setTone(button.dataset.tone)));
document.querySelector('#motion').addEventListener('click', () => { state.playing = !state.playing; syncMotion(); });
document.querySelector('#reset').addEventListener('click', () => {
  state.targetBloom = 1; slider.value = '100'; document.querySelector('#bloom-value').value = percent.format(1);
  resetBend();
  state.playing = !reducedMotion.matches; flower.rotation.set(0, 0, 0); setTone('rose'); syncMotion(); resetCamera();
});
container.addEventListener('keydown', event => {
  const offsets = { ArrowLeft: [-0.5, 0, 0], ArrowRight: [0.5, 0, 0], ArrowUp: [0, 0.5, 0], ArrowDown: [0, -0.5, 0] };
  if (offsets[event.key]) { event.preventDefault(); camera.position.add(new THREE.Vector3(...offsets[event.key])); controls.update(); }
  if (event.key === '+' || event.key === '-') {
    event.preventDefault();
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * (event.key === '+' ? 0.9 : 1.1), controls.minDistance, controls.maxDistance));
    camera.position.copy(controls.target).add(offset); controls.update();
  }
});
let lastMotionPreference = reducedMotion.matches;
window.addEventListener('resize', resize);
let lastTime = performance.now();
let elapsed = 0;
let bend = 0, velocity = 0;
function resetBend() {
  elapsed = bend = velocity = 0;
  poseStem();
}

// Cantilever deflection under a tip load: zero displacement and slope at the root.
function displacement(y) {
  const t = THREE.MathUtils.clamp((y + 2.6) / 3.8, 0, 1);
  return bend * t * t * (3 - t) / 2;
}
function poseStem() {
  for (let i = 0; i < rest.length; i += 3) {
    stemVertices.array[i] = rest[i] + displacement(rest[i + 1]);
  }
  stemVertices.needsUpdate = true;
  stem.geometry.computeVertexNormals();
  head.position.x = bend;
  head.rotation.z = -0.09 - Math.atan(1.5 * bend / 3.8) - velocity * 0.055;
  for (const { leaf, anchor, length } of leaves) {
    leaf.position.x = anchor.x + displacement(anchor.y);
    leaf.rotation.z = 0.12 - (bend - velocity * length * 0.18) * 0.26;
    leaf.rotation.x = -0.38 + 0.035 * length * Math.sin(elapsed * 2.1 + anchor.y) * Math.min(elapsed, 1);
  }
}
function advanceBend(delta) {
  // Short integration steps keep the damped spring stable on slow phones.
  for (let remaining = delta; remaining > 0; remaining -= 1 / 120) {
    const dt = Math.min(remaining, 1 / 120);
    elapsed += dt;
    const wind = 0.115 * Math.sin(elapsed * 1.24) + 0.038 * Math.sin(elapsed * 2.73);
    const load = wind * (0.55 + 0.45 * state.bloom) + 0.045 * state.bloom;
    velocity += (22 * (load - bend) - 5.2 * velocity) * dt;
    bend += velocity * dt;
  }
  poseStem();
}
function animate(now) {
  const delta = Math.min((now - lastTime) / 1000, 0.05); lastTime = now;
  if (document.hidden) return;
  if (lastMotionPreference !== reducedMotion.matches) {
    lastMotionPreference = reducedMotion.matches;
    state.playing = !lastMotionPreference;
    resetBend();
    syncMotion();
  }
  state.bloom = reducedMotion.matches ? state.targetBloom : THREE.MathUtils.damp(state.bloom, state.targetBloom, 4.8, delta);
  if (state.playing) advanceBend(delta);
  let clearance = 1;
  for (const { petal, openAngle, rollAngle, layer } of petals) {
    // The outer whorl opens first, leaving the inner petals protected by a coherent cup.
    const direction = petal.parent.rotation.y;
    const delay = 0.024 * Math.sin(direction * 2 + layer);
    const opening = THREE.MathUtils.smoothstep(state.bloom, 0.03 + layer * 0.07 + delay, 0.78 + layer * 0.06 + delay);
    petal.morphTargetInfluences[0] = 1 - opening;
    clearance = Math.min(clearance, opening);
    const flex = (1 - layer * 0.22) * (0.055 * opening + 0.085 * velocity * Math.sin(direction));
    petal.rotation.x = (openAngle + flex) * opening;
    petal.rotation.z = rollAngle * opening;
  }
  const spread = THREE.MathUtils.lerp(0.42, 1, THREE.MathUtils.smoothstep(clearance, 0.6, 1));
  seedCenter.scale.set(spread, 0.65 + 0.35 * clearance, spread);
  controls.update(delta);
  renderer.render(scene, camera);
  state.frames++;
}
setTone('rose'); syncMotion(); resetCamera(); resize();
renderer.setAnimationLoop(animate);
status.hidden = true;
container.dataset.ready = 'true';
// Read-only diagnostics support rendering and interaction regression tests.
window.flowerDiagnostics = () => ({
  ...state, petalCount: petals.length, meshes: renderer.info.render.calls,
  triangles: renderer.info.render.triangles, camera: camera.position.toArray(),
  distance: camera.position.distanceTo(controls.target),
  petalAngle: petals[0].petal.rotation.x,
  tipOffset: head.position.x, rootOffset: displacement(-2.6),
  petalClosure: petals[0].petal.morphTargetInfluences[0],
  petalSurfaces: { ...petalSurfaceSummary, veinMapSize: [...petalSurfaceSummary.veinMapSize], sizes: petalSurfaceSummary.sizes.map(size => [...size]) },
});
