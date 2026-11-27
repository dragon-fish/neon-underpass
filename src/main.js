import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildWorld, BRIDGE } from './world.js';
import { glowUniforms, createRain, createSplashes, createPuddles, createWaterfalls } from './water.js';
import { createSky, createCity, createTraffic, createLightning, FOG } from './sky.js';
import { createFire, createSteam } from './fx.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(FOG, 0.03);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 1200);

/* ---------- environment for wet/metal reflections ---------- */
{
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide })));
  const panel = (c, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  panel(new THREE.Color(3, 0.4, 1.5), 20, 5, 10, 10, 6);
  panel(new THREE.Color(0.2, 2, 3), -20, 6, -8, 12, 5);
  panel(new THREE.Color(3, 1.4, 0.4), 5, 3, -20, 8, 4);
  panel(new THREE.Color(0.6, 0.3, 2), -10, 12, 18, 10, 6);
  panel(new THREE.Color(0.25, 0.12, 0.25), 0, 30, 0, 60, 60);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.04).texture;
  scene.environmentIntensity = 0.45;
}
scene.add(new THREE.HemisphereLight(0x2a2440, 0x0a0a10, 0.6));

/* ---------- world ---------- */
const world = buildWorld(scene);
const glow = glowUniforms(world);
const sky = createSky(scene);
const city = createCity(scene);
const traffic = createTraffic(scene);
const fire = createFire(scene, world.firePosition);
world.glowLights.push(fire.glow);
const steamPot = createSteam(scene, world.potPosition, { count: 30, spread: 0.15, rise: 0.6, life: 4, size: 0.9, color: [0.55, 0.45, 0.5] });
const steamVent = createSteam(scene, new THREE.Vector3(6.5, 0.05, 9.0), { count: 45, spread: 0.35, rise: 0.9, life: 5, size: 1.8, color: [0.14, 0.12, 0.17], alpha: 0.25 });
const smoke = createSteam(scene, world.firePosition.clone().add(new THREE.Vector3(0, 1.0, 0)), { count: 24, spread: 0.15, rise: 1.1, life: 4, size: 0.8, color: [0.05, 0.045, 0.05] });
const rain = createRain(scene, glow);
const splashes = createSplashes(scene, glow);
const puddles = createPuddles(scene, world, renderer);
const waterfalls = createWaterfalls(scene, glow);

let audio = null;
const lightning = createLightning(scene, sky.mat, d => audio?.thunder(d));
renderer.shadowMap.needsUpdate = true;

/* ---------- post ---------- */
const size = renderer.getDrawingBufferSize(new THREE.Vector2());
const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.9, 0.6, 0.85);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFlash: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uFlash; varying vec2 vUv;
    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      vec2 off = d * r2 * 0.012;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * vec3(0.8, 0.95, 1.25), smoothstep(0.25, 0.0, l) * 0.6);
      col += uFlash * vec3(0.06, 0.07, 0.1);
      col *= 1.0 - smoothstep(0.1, 0.6, r2 * 1.8) * 0.7;
      float g = fract(sin(dot(vUv * vec2(1931.0, 1087.0) + fract(uTime) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
      col *= 1.0 + (g - 0.5) * 0.08;
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(grade);
composer.addPass(new OutputPass());

/* ---------- player ---------- */
const controls = new PointerLockControls(camera, document.body);
const overlay = document.getElementById('overlay');
camera.position.set(3.2, 1.7, -3.6);
camera.lookAt(-1.5, 3.2, 10);
const keys = {};
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyL') lightning.trigger(clock.getElapsed()); });
addEventListener('keyup', e => { keys[e.code] = false; });
overlay.addEventListener('click', () => {
  controls.lock();
  if (!audio) {
    audio = createAudio({
      waterfalls: [
        { pos: new THREE.Vector3(-1.25, 1, 7.3), strength: 1 }, { pos: new THREE.Vector3(9.25, 1, -7.3), strength: 0.7 },
        { pos: new THREE.Vector3(-18.5, 1, 7.2), strength: 0.3 }, { pos: new THREE.Vector3(16.4, 1, 7.2), strength: 0.3 },
        { pos: new THREE.Vector3(-10.6, 1, -7.2), strength: 0.3 },
      ],
      fire: world.firePosition, buzzPos: new THREE.Vector3(3, 3, 12.4),
    });
  }
  audio.ac.resume();
});
controls.addEventListener('lock', () => overlay.classList.add('hidden'));
controls.addEventListener('unlock', () => overlay.classList.remove('hidden'));

const vel = new THREE.Vector3();
const RADIUS = 0.35;
let bobPhase = 0, lastStep = 0;
function movePlayer(dt) {
  const fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const speed = keys.ShiftLeft || keys.ShiftRight ? 6.0 : 3.0;
  const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
  const r = new THREE.Vector3(-f.z, 0, f.x);
  const want = f.multiplyScalar(fwd).add(r.multiplyScalar(side));
  if (want.lengthSq() > 0) want.normalize().multiplyScalar(speed);
  vel.lerp(want, 1 - Math.exp(-dt * 10));
  const p = camera.position;
  p.x += vel.x * dt; p.z += vel.z * dt;
  for (const c of world.colliders) {
    const cx = THREE.MathUtils.clamp(p.x, c.minX, c.maxX), cz = THREE.MathUtils.clamp(p.z, c.minZ, c.maxZ);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < RADIUS * RADIUS) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * RADIUS; p.z = cz + dz / d * RADIUS; }
      else { p.x += RADIUS; }
    }
  }
  p.x = THREE.MathUtils.clamp(p.x, -22, 22);
  p.z = THREE.MathUtils.clamp(p.z, -11.2, 11.0);
  const sp = Math.hypot(vel.x, vel.z);
  bobPhase += sp * dt * 2.2;
  p.y = 1.7 + Math.sin(bobPhase * 2) * 0.035 * Math.min(1, sp / 3);
  const stepIdx = Math.floor(bobPhase / Math.PI);
  if (sp > 0.8 && stepIdx !== lastStep) { lastStep = stepIdx; audio?.step(Math.abs(p.z) > BRIDGE.zHalf || Math.random() < 0.3); }
}

if (import.meta.env.DEV) Object.assign(window, { __scene: scene, __bloom: bloom, __grade: grade });

/* ---------- loop ---------- */
const clock = new THREE.Timer();
clock.connect(document);
function frame() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsed() + (SHOT ? Number(params.get('t') || 0) : 0);
  if (controls.isLocked) movePlayer(dt);

  lightning.update(t);
  const flash = lightning.flash;
  for (const u of world.updaters) u(t, dt);
  glow.update();
  sky.dome.position.copy(camera.position);
  city(t);
  traffic(t, dt);
  fire.update(t, camera.position);
  steamPot(t); steamVent(t); smoke(t);
  rain(t, camera.position, flash);
  splashes(t, camera.position, flash);
  waterfalls(t, flash);
  puddles.update(t);
  grade.uniforms.uTime.value = t;
  grade.uniforms.uFlash.value = flash;
  audio?.update(camera, { underBridge: Math.abs(camera.position.z) < BRIDGE.zHalf, buzzLevel: world.brokenSignLevel ?? 0 });

  composer.render();
  requestAnimationFrame(frame);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  puddles.resize(s.x, s.y);
});

/* Headless screenshot presets: ?shot=1..4 places the camera; ?flash=1 forces a strike. */
if (SHOT) {
  overlay.classList.add('hidden');
  const shots = {
    1: [[3.2, 1.7, -3.6], [-1.5, 3.2, 10]],
    2: [[-6, 1.7, 9.5], [4, 3.5, -12]],
    3: [[12, 1.7, 3], [-10, 2.5, -3]],
    4: [[-14, 1.7, -8.5], [10, 6, 8]],
    5: [[-9, 1.7, 10.5], [2, 4, -4]],
  };
  const [p, l] = shots[SHOT] || shots[1];
  camera.position.set(...p);
  camera.lookAt(...l);
  lightning.hold();
  if (params.get('flash')) setTimeout(() => lightning.trigger(clock.getElapsed() + Number(params.get('t') || 0) - 0.05), 1500);
}
frame();
