import * as THREE from 'three';
import {
  rng, concreteTexture, asphaltTexture, puddleMask, corrugatedTexture, containerTexture, tarpTexture,
  shackWindowsTexture, neonTexture, vendingTexture, billboardTexture,
} from './textures.js';

export const GROUND_SIZE = 60;
export const BRIDGE = { zHalf: 6.5, bottom: 9.0, top: 10.6, x: 90 };

/*
 * ctx collects what other modules need from the static world:
 *  colliders: xz AABBs the player cannot enter
 *  updaters: per-frame callbacks (t, dt)
 *  glowLights: positions/colors that tint the rain streaks
 */
export function buildWorld(scene) {
  const ctx = { scene, colliders: [], updaters: [], glowLights: [], neonLights: [] };
  const R = rng(2087);

  const tex = (t, rx, ry) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  const concrete = concreteTexture(3);
  const concreteDark = concreteTexture(4, [70, 72, 78]);
  const mats = {
    deck: new THREE.MeshStandardMaterial({ map: tex(concreteDark, 30, 3), roughness: 0.9 }),
    girder: new THREE.MeshStandardMaterial({ map: tex(concrete, 20, 1), roughness: 0.85 }),
    pillar: (seed) => new THREE.MeshStandardMaterial({ map: concreteTexture(seed, [88, 88, 94], true), roughness: 0.7 }),
    wetConcrete: new THREE.MeshStandardMaterial({ map: tex(concrete, 2, 2), roughness: 0.45 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.4, metalness: 0.8 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x5a2e18, roughness: 0.8, metalness: 0.4 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.7 }),
  };

  const add = (mesh, { cast = true, receive = true } = {}) => { mesh.castShadow = cast; mesh.receiveShadow = receive; scene.add(mesh); return mesh; };
  const collideBox = (x, z, w, d) => ctx.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  const box = (w, h, d, mat, x, y, z, opt = {}) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), opt);
    m.position.set(x, y, z);
    if (opt.rotY) m.rotation.y = opt.rotY;
    if (opt.collide) {
      const swap = opt.rotY && Math.abs(Math.sin(opt.rotY)) > 0.5;
      collideBox(x, z, swap ? d : w, swap ? w : d);
    }
    return m;
  };

  /* ---------- ground ---------- */
  const { mask, roughness } = puddleMask(GROUND_SIZE);
  ctx.puddleMask = mask;
  const groundMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughnessMap: roughness, roughness: 1, metalness: 0.0, color: 0x9a9aa0 });
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), groundMat), { cast: false });
  ground.rotation.x = -Math.PI / 2;
  const farGround = add(new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.3 })), { cast: false });
  farGround.rotation.x = -Math.PI / 2;
  farGround.position.y = -0.02;

  // curbs / gutters along the bridge edge drip lines
  for (const s of [-1, 1]) box(GROUND_SIZE, 0.12, 0.5, mats.wetConcrete, 0, 0.06, s * 7.4, { cast: false });

  /* ---------- bridge ---------- */
  const { zHalf, bottom, top } = BRIDGE;
  box(BRIDGE.x * 2, top - bottom, zHalf * 2, mats.deck, 0, (top + bottom) / 2, 0);
  for (const s of [-1, 1]) {
    box(BRIDGE.x * 2, 1.2, 0.35, mats.deck, 0, top + 0.6, s * (zHalf - 0.2));
    box(BRIDGE.x * 2, 0.35, 0.5, mats.girder, 0, bottom - 0.15, s * (zHalf - 0.25));
  }
  for (const z of [-4.2, -1.4, 1.4, 4.2]) box(BRIDGE.x * 2, 0.9, 0.55, mats.girder, 0, bottom - 0.45, z);
  for (let x = -BRIDGE.x; x <= BRIDGE.x; x += 7) box(0.45, 0.7, zHalf * 2 - 0.4, mats.girder, x, bottom - 0.35, 0);
  for (const [px, seed] of [[-15, 21], [13, 22], [41, 23], [-43, 24]]) {
    for (const pz of [-3.3, 3.3]) box(1.8, bottom - 1.3, 1.8, mats.pillar(seed + pz), px, (bottom - 1.3) / 2, pz, { collide: true });
    box(2.4, 1.3, zHalf * 2 - 1, mats.girder, px, bottom - 0.65, 0);
  }
  // bridge-top lamp posts, seen from outside the underpass
  for (let x = -80; x <= 80; x += 16) for (const s of [-1, 1]) {
    box(0.15, 4, 0.15, mats.metal, x, top + 2, s * (zHalf - 0.2), { cast: false });
    const head = box(0.9, 0.12, 0.3, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.2).multiplyScalar(6) }), x, top + 4, s * (zHalf - 0.6), { cast: false });
  }
  // drain pipes under the deck
  const pipe = (from, to, r = 0.18) => {
    const dir = new THREE.Vector3().subVectors(to, from);
    const m = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 10), mats.rust));
    m.position.copy(from).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return m;
  };
  pipe(new THREE.Vector3(-40, bottom - 0.3, 5.6), new THREE.Vector3(40, bottom - 0.3, 5.6));
  pipe(new THREE.Vector3(-40, bottom - 0.5, -5.4), new THREE.Vector3(40, bottom - 0.5, -5.4), 0.12);
  pipe(new THREE.Vector3(-13.6, bottom - 0.3, 5.6), new THREE.Vector3(-13.6, 1.2, 5.6), 0.14);

  /* ---------- neon signs ---------- */
  const signs = [];
  const sign = (text, color, x, y, z, { rotY = 0, h = 1, vertical = false, mode = 'steady', light = 14, board = true, intensity = 2.2 } = {}) => {
    const { tex: t, aspect } = neonTexture(text, color, { vertical });
    const w = h * aspect;
    const col = new THREE.Color(color);
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: col.clone().multiplyScalar(0).addScalar(intensity), side: THREE.DoubleSide });
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    plane.position.z = 0.06;
    g.add(plane);
    if (board) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.96, 0.08), mats.dark);
      b.castShadow = true;
      g.add(b);
    }
    scene.add(g);
    let pl = null;
    if (light) {
      pl = new THREE.PointLight(col, light, 14, 1.6);
      pl.position.set(0, 0, 0.9);
      g.add(pl);
      ctx.neonLights.push(pl);
    }
    const wp = new THREE.Vector3(0, 0, 0.9).applyMatrix4(new THREE.Matrix4().makeRotationY(rotY)).add(g.position);
    const glow = { pos: wp, color: col, level: 1 };
    ctx.glowLights.push(glow);
    signs.push({ mat, pl, base: intensity, baseLight: light, mode, glow, seed: R() * 100, state: 1, next: 0 });
    return g;
  };
  ctx.updaters.push((t) => {
    for (const s of signs) {
      let lvl = 1;
      if (s.mode === 'steady') lvl = 0.94 + 0.06 * Math.sin(t * 50 + s.seed);
      else if (s.mode === 'flicker') {
        if (t > s.next) { s.state = R() < 0.82 ? 1 : R() * 0.3; s.next = t + (s.state === 1 ? 0.5 + R() * 3 : 0.03 + R() * 0.12); }
        lvl = s.state;
      } else if (s.mode === 'broken') {
        if (t > s.next) { s.state = R() < 0.45 ? 1 : 0.05; s.next = t + (s.state === 1 ? 0.04 + R() * 0.25 : 0.05 + R() * 1.2); }
        lvl = s.state;
      }
      s.mat.color.setScalar(s.base * lvl);
      if (s.pl) s.pl.intensity = s.baseLight * lvl;
      s.glow.level = lvl;
      if (s.mode === 'broken') ctx.brokenSignLevel = lvl;
    }
  });

  /* ---------- light cones (fake volumetrics) ---------- */
  const coneMat = (color, strength) => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength }, uTime: { value: 0 }, uLevel: { value: 1 } },
    vertexShader: `
      varying float vY; varying vec3 vN; varying vec3 vView; varying vec3 vWorld;
      void main(){
        vY = uv.y;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uStrength, uTime, uLevel;
      varying float vY; varying vec3 vN; varying vec3 vView; varying vec3 vWorld;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        // pow() of a slightly negative interpolant is NaN on real GPUs, and bloom smears one NaN pixel into giant black blocks
        float edge = pow(clamp(abs(dot(normalize(vN), vView)), 0.0, 1.0), 2.0);
        float fall = pow(clamp(vY, 0.0, 1.0), 1.6);
        float streak = 0.75 + 0.25 * h(vec2(floor(vWorld.x * 40.0 + vWorld.z * 40.0), floor(vWorld.y * 3.0 + uTime * 30.0)));
        gl_FragColor = vec4(max(uColor * edge * fall * uStrength * uLevel * streak, 0.0), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const cones = [];
  const lightCone = (x, y, z, radius, height, color, strength, level = () => 1) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, radius, height, 32, 1, true), coneMat(color, strength));
    m.position.set(x, y - height / 2, z);
    m.userData.noReflect = true;
    scene.add(m);
    cones.push({ m, level });
    return m;
  };
  ctx.updaters.push((t) => { for (const c of cones) { c.m.material.uniforms.uTime.value = t; c.m.material.uniforms.uLevel.value = c.level(); } });

  /* ---------- shacks ---------- */
  const metalColors = ['#3d5a63', '#6b3b2a', '#4c4f57', '#2f4d3a', '#5b5340', '#30384f'];
  const shack = (x, z, w, h, d, rotY, seed) => {
    const r = rng(seed);
    const wall = new THREE.MeshStandardMaterial({ map: corrugatedTexture(seed, metalColors[Math.floor(r() * metalColors.length)]), roughness: 0.45, metalness: 0.5 });
    const win = shackWindowsTexture(seed + 1);
    const front = new THREE.MeshStandardMaterial({ map: corrugatedTexture(seed + 2, metalColors[Math.floor(r() * metalColors.length)]), emissiveMap: win, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.45, metalness: 0.4 });
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wall, wall, wall, wall, front, wall]);
    body.position.y = h / 2;
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.08, d + 1.0), new THREE.MeshStandardMaterial({ map: corrugatedTexture(seed + 3, '#4a4038'), roughness: 0.35, metalness: 0.6 }));
    roof.position.set(0, h + 0.15, 0.2);
    roof.rotation.x = 0.12;
    roof.castShadow = roof.receiveShadow = true;
    g.add(roof);
    if (r() < 0.7) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.45), new THREE.MeshStandardMaterial({ color: 0x8c8f8a, roughness: 0.6 }));
      ac.position.set((r() - 0.5) * (w - 1), h * (0.4 + r() * 0.4), d / 2 + 0.25);
      ac.castShadow = true;
      g.add(ac);
    }
    scene.add(g);
    const swap = Math.abs(Math.sin(rotY)) > 0.5;
    collideBox(x, z, swap ? d : w, swap ? w : d);
    return g;
  };

  /* north side (z > bridge), rain zone */
  shack(-16, 13.5, 5, 3.2, 3.5, Math.PI, 31);
  shack(-10.5, 14, 4.5, 4.2, 3.5, Math.PI, 32);
  shack(-5.5, 13.5, 4, 3.0, 3.2, Math.PI, 33);
  shack(-5.5, 13.5, 3.6, 2.6, 3.0, Math.PI, 34).position.y = 3.25;
  shack(3, 14.2, 5.5, 3.6, 3.5, Math.PI, 35);
  shack(18, 12, 4, 3.4, 4.5, -Math.PI / 2, 36);
  sign('当铺', '#ffb000', -10.5, 3.5, 12.15, { rotY: Math.PI, h: 1.1, mode: 'steady' });
  sign('电脑维修', '#00e5ff', -16, 2.9, 11.65, { rotY: Math.PI, h: 0.7, mode: 'flicker' });
  sign('酒', '#ff2d95', -5.5, 4.4, 11.9, { rotY: Math.PI, h: 1.3, vertical: true, mode: 'steady', light: 18 });
  sign('OPEN 24H', '#39ff14', 3, 3.0, 12.4, { rotY: Math.PI, h: 0.6, mode: 'broken', light: 8 });
  sign('义体诊所', '#a64dff', 9.5, 6.4, 10.9, { rotY: Math.PI, h: 1.0, mode: 'steady', light: 20 });

  const contColors = ['#7a2a1d', '#1f4e6e', '#2f5c35', '#8a6a1c'];
  const container = (x, y, z, rotY, seed, label) => {
    const t = containerTexture(seed, contColors[seed % contColors.length], label);
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.6 });
    const m = box(6.1, 2.6, 2.44, mat, x, y + 1.3, z, { rotY, collide: y === 0 });
    return m;
  };
  container(9.5, 0, 12.3, 0, 1, 'KWLU 220871');
  container(9.2, 2.6, 12.1, 0.05, 2, 'NEOX 993012');
  container(16, 0, 4.5 + 13, Math.PI / 2, 3, 'HKSU 870122');
  container(-21, 0, 9.5, Math.PI / 2, 4, 'TRIX 101010');

  // broken street lamp with a rain-filled light cone
  box(0.18, 5.5, 0.18, mats.metal, -1.5, 2.75, 10.3, { collide: true });
  box(1.4, 0.12, 0.12, mats.metal, -0.85, 5.45, 10.3);
  box(0.6, 0.15, 0.35, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.6, 0.25).multiplyScalar(5) }), -0.3, 5.35, 10.3);
  const lamp = new THREE.SpotLight(0xff9a40, 60, 14, 0.75, 0.6, 1.5);
  lamp.position.set(-0.3, 5.3, 10.3);
  lamp.target.position.set(-0.1, 0, 10.4);
  scene.add(lamp, lamp.target);
  let lampLevel = 1, lampNext = 0;
  ctx.updaters.push(t => {
    if (t > lampNext) { lampLevel = R() < 0.9 ? 1 : 0.15; lampNext = t + (lampLevel === 1 ? 1 + R() * 5 : 0.05 + R() * 0.15); }
    lamp.intensity = 60 * lampLevel;
  });
  lightCone(-0.3, 5.3, 10.3, 2.6, 5.3, 0xffa050, 0.22, () => lampLevel);
  ctx.glowLights.push({ pos: new THREE.Vector3(-0.3, 4.0, 10.3), color: new THREE.Color(0xff9a40), get level() { return lampLevel * 1.4; } });

  /* south side (z < bridge): stacked tenement with hotel sign */
  shack(-12, -13.5, 6, 3.4, 4, 0, 41);
  shack(-12, -13.5, 5.4, 3.0, 3.6, 0, 42).position.y = 3.55;
  shack(-5, -14, 5, 3.8, 4, 0, 43);
  shack(2, -13.2, 4.5, 3.2, 3.8, 0, 44);
  shack(2, -13.2, 4.2, 2.8, 3.4, 0, 45).position.y = 3.35;
  shack(9, -14, 5, 4.4, 4, 0, 46);
  shack(-19, -9, 4, 3.4, 4.5, Math.PI / 2, 47);
  sign('旅馆', '#ff3030', -8.7, 5.2, -11.0, { rotY: Math.PI / 2, h: 1.0, vertical: true, mode: 'flicker', light: 18 });
  sign('HOTEL', '#ff3030', -12, 7.1, -11.6, { h: 0.7, mode: 'steady', light: 8 });
  sign('茶餐厅', '#00e5ff', -5, 4.3, -11.9, { h: 0.8, mode: 'steady' });
  sign('黑市芯片', '#ff2d95', 2, 6.8, -11.2, { h: 0.65, mode: 'broken', light: 10 });
  sign('VR 网吧', '#a64dff', 9, 4.9, -11.9, { h: 0.9, mode: 'steady' });

  /* ---------- under the bridge ---------- */
  // noodle stall
  const stall = new THREE.Group();
  stall.position.set(-8, 0, -3.6);
  scene.add(stall);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 1.0), new THREE.MeshStandardMaterial({ map: corrugatedTexture(51, '#6b2a22'), roughness: 0.5, metalness: 0.3 }));
  counter.position.set(0, 0.525, 0.6);
  counter.castShadow = counter.receiveShadow = true;
  stall.add(counter);
  const top2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 1.2), new THREE.MeshStandardMaterial({ color: 0xaab0b4, metalness: 0.9, roughness: 0.25 }));
  top2.position.set(0, 1.08, 0.6);
  stall.add(top2);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.05, 2.2), new THREE.MeshStandardMaterial({ map: tarpTexture(52, '#b0262f'), roughness: 0.8, side: THREE.DoubleSide }));
  awning.position.set(0, 2.55, 0.5);
  awning.rotation.x = 0.18;
  awning.castShadow = true;
  stall.add(awning);
  for (const sx of [-1.95, 1.95]) for (const sz of [-0.4, 1.5]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6), mats.metal);
    p.position.set(sx, 1.3, sz);
    stall.add(p);
  }
  for (const sx of [-1.1, 0, 1.1]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.7, 12), new THREE.MeshStandardMaterial({ color: 0xc23b3b, roughness: 0.5 }));
    stool.position.set(sx, 0.35, 1.6);
    stool.castShadow = true;
    stall.add(stool);
  }
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 0.45, 20), new THREE.MeshStandardMaterial({ color: 0x9ea3a8, metalness: 1, roughness: 0.3 }));
  pot.position.set(-0.9, 1.33, 0.4);
  stall.add(pot);
  const lantern = (x, y, z, parent) => {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.25, 0.12).multiplyScalar(4) }));
    l.scale.y = 1.25;
    l.position.set(x, y, z);
    parent.add(l);
  };
  for (const lx of [-1.5, -0.5, 0.5, 1.5]) lantern(lx, 2.15, 1.45, stall);
  const stallLight = new THREE.PointLight(0xff7a3a, 25, 9, 1.5);
  stallLight.position.set(0, 2.0, 1.2);
  stall.add(stallLight);
  collideBox(-8, -3.0, 3.6, 1.4);
  sign('拉面', '#ff2d95', -8, 3.25, -3.75, { h: 0.85, mode: 'steady', light: 16 });
  ctx.potPosition = new THREE.Vector3(-8.9, 1.6, -3.2);

  // fluorescent tube bolted to the bridge underside, flickering
  const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1, 0.85).multiplyScalar(5) });
  box(2.2, 0.08, 0.12, tubeMat, 2, bottom - 0.95, -1.4, { cast: false });
  const tubeLight = new THREE.PointLight(0xc8ffe0, 30, 14, 1.4);
  tubeLight.position.set(2, bottom - 1.3, -1.4);
  scene.add(tubeLight);
  let tubeLevel = 1, tubeNext = 0;
  ctx.updaters.push(t => {
    if (t > tubeNext) { tubeLevel = R() < 0.75 ? 1 : (R() < 0.5 ? 0 : 0.4); tubeNext = t + (tubeLevel === 1 ? 0.3 + R() * 4 : 0.02 + R() * 0.1); }
    tubeMat.color.setRGB(0.75, 1, 0.85).multiplyScalar(5 * tubeLevel + 0.05);
    tubeLight.intensity = 30 * tubeLevel;
  });
  lightCone(2, bottom - 1.0, -1.4, 3.2, bottom - 1.0, 0xc8ffe0, 0.08, () => tubeLevel);

  // vending machines
  const vend = (x, z, rotY, seed, hue, light) => {
    const t = vendingTexture(seed, hue);
    const front = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.2 });
    const side = new THREE.MeshStandardMaterial({ color: 0x1b2a38, roughness: 0.4, metalness: 0.6 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.8), [side, side, side, side, front, side]);
    m.position.set(x, 1.0, z);
    m.rotation.y = rotY;
    m.castShadow = true;
    scene.add(m);
    collideBox(x, z, 1.1, 0.9);
    const pl = new THREE.PointLight(light, 10, 6, 1.6);
    pl.position.set(x, 1.3, z + 0.9);
    scene.add(pl);
  };
  vend(9.6, -5.2, 0, 61, '#1e88ff', 0x3fa0ff);
  vend(10.8, -5.2, 0, 62, '#ff3b6b', 0xff5080);

  // burning barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.95, 20, 1, true), new THREE.MeshStandardMaterial({ map: corrugatedTexture(71, '#4a2412'), roughness: 0.8, metalness: 0.4, side: THREE.DoubleSide }));
  barrel.position.set(4.5, 0.475, 1.8);
  barrel.castShadow = true;
  scene.add(barrel);
  collideBox(4.5, 1.8, 0.8, 0.8);
  ctx.firePosition = new THREE.Vector3(4.5, 0.95, 1.8);
  // seating around the fire
  box(1.6, 0.45, 0.5, new THREE.MeshStandardMaterial({ color: 0x3a3f2c, roughness: 0.9 }), 4.4, 0.225, 3.3, { collide: true });
  box(0.6, 0.6, 0.6, new THREE.MeshStandardMaterial({ map: tarpTexture(72, '#6d5a3a'), roughness: 0.9 }), 6.2, 0.3, 1.2, { collide: true });

  // tent / squat under the west pillar
  const tent = new THREE.Mesh(new THREE.ConeGeometry(1.8, 2.2, 4, 1, true), new THREE.MeshStandardMaterial({ map: tarpTexture(81, '#1d5d8c'), roughness: 0.85, side: THREE.DoubleSide }));
  tent.position.set(-15.5, 1.1, 0);
  tent.rotation.y = Math.PI / 4;
  tent.castShadow = true;
  scene.add(tent);
  collideBox(-15.5, 0, 2.6, 2.6);
  const tentGlow = new THREE.PointLight(0xffc070, 4, 4, 2);
  tentGlow.position.set(-15.5, 0.6, 0);
  scene.add(tentGlow);

  // crates and junk
  const crateMat = new THREE.MeshStandardMaterial({ map: tarpTexture(91, '#5b4630'), roughness: 0.9 });
  for (const [x, z, s] of [[-12, 4.5, 0.8], [-11.2, 4.7, 0.6], [-11.6, 4.5, 0.5], [15, -4.6, 0.9], [16, -4.2, 0.7], [-3, 4.8, 0.7]]) {
    box(s, s, s, crateMat, x, s / 2 + (s === 0.5 ? 0.8 : 0), z, { collide: s !== 0.5, rotY: R() * 0.6 });
  }
  for (const [x, z] of [[-17, 8.2], [7.8, -8.5], [14.5, 8.4]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 16), new THREE.MeshStandardMaterial({ color: [0x1f4b8a, 0x8a2d1f, 0x2c6b3a][Math.floor(R() * 3)], roughness: 0.4, metalness: 0.5 }));
    b.position.set(x, 0.45, z);
    b.castShadow = true;
    scene.add(b);
    collideBox(x, z, 0.7, 0.7);
  }

  // big animated billboard hung on the east pillar pair
  const bb = billboardTexture();
  const bbMat = new THREE.MeshBasicMaterial({ map: bb.tex, color: new THREE.Color(2.2, 2.2, 2.2) });
  const bbMesh = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), bbMat);
  bbMesh.position.set(13 - 0.95, 5.2, 0);
  bbMesh.rotation.y = -Math.PI / 2;
  scene.add(bbMesh);
  box(0.15, 3.3, 6.3, mats.dark, 13 - 0.85, 5.2, 0);
  const bbLight = new THREE.PointLight(0x40c8ff, 30, 14, 1.5);
  bbLight.position.set(10, 5.2, 0);
  scene.add(bbLight);
  const bbGlow = { pos: new THREE.Vector3(10.5, 5.2, 0), color: new THREE.Color(0x40c8ff), level: 1 };
  ctx.glowLights.push(bbGlow);
  const ADS = [
    { bg: ['#120024', '#ff2d95'], title: '合成肉', sub: '每斤 ¥9.9 · 比真的还真', col: '#ffe23d' },
    { bg: ['#001a24', '#00e5ff'], title: '睡不着?', sub: 'DREAMLINK 梦境订阅 · 首月免费', col: '#ffffff' },
    { bg: ['#1a0d00', '#ffb000'], title: '义眼 X-9', sub: '看清这座城市 · 分期 0 利息', col: '#ff2d95' },
  ];
  let bbAd = 0, bbLast = -1;
  ctx.updaters.push(t => {
    const frame = Math.floor(t * 15);
    if (frame === bbLast) return;
    bbLast = frame;
    bbAd = Math.floor(t / 6) % ADS.length;
    const ad = ADS[bbAd], c = bb.ctx, k = (t % 6) / 6;
    const g = c.createLinearGradient(0, 0, 1024, 512);
    g.addColorStop(0, ad.bg[0]); g.addColorStop(1, ad.bg[1]);
    c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 12; i++) {
      c.strokeStyle = `rgba(255,255,255,${0.08 + 0.05 * Math.sin(t * 3 + i)})`;
      c.lineWidth = 2;
      c.beginPath(); c.arc(820, 256, 30 + i * 26 + (t * 40) % 26, 0, Math.PI * 2); c.stroke();
    }
    c.fillStyle = ad.col;
    c.font = '900 170px "PingFang SC", sans-serif';
    c.fillText(ad.title, 60 - Math.max(0, (0.1 - k) * 3000), 230);
    c.fillStyle = '#fff';
    c.font = '500 46px "PingFang SC", sans-serif';
    c.fillText(ad.sub, 64, 330);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = (frame * 3) % 6; y < 512; y += 6) c.fillRect(0, y, 1024, 2);
    if (Math.random() < 0.08) { const y = Math.random() * 512; c.drawImage(bb.canvas, 0, y, 1024, 30, (Math.random() - 0.5) * 60, y, 1024, 30); }
    bb.tex.needsUpdate = true;
    bbLight.color.set(ad.bg[1]);
    bbGlow.color.set(ad.bg[1]);
  });

  // hologram projector: wireframe shapes spinning above a street speaker
  box(0.7, 0.9, 0.7, mats.metal, -2.5, 0.45, -4.6, { collide: true });
  const holoMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.6, 0.8), wireframe: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const holo = new THREE.Group();
  holo.position.set(-2.5, 2.3, -4.6);
  const ico = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), holoMat);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.01, 6, 64), holoMat);
  const ring2 = ring1.clone();
  ring1.rotation.x = Math.PI / 2;
  holo.add(ico, ring1, ring2);
  scene.add(holo);
  lightCone(-2.5, 1.7, -4.6, 0.9, 0.8, 0x40e0ff, 0.15).rotation.x = Math.PI;
  ctx.updaters.push(t => {
    ico.rotation.set(t * 0.7, t * 1.1, 0);
    ring2.rotation.set(Math.sin(t) * 0.8, t * 2, 0);
    holo.position.y = 2.3 + Math.sin(t * 1.5) * 0.08;
    holoMat.opacity = Math.random() < 0.04 ? 0.2 : 0.85;
  });

  /* ---------- hanging cables with bulbs ---------- */
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.7, 0.35).multiplyScalar(5) });
  const cable = (a, b, sag, bulbs = 0) => {
    const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.018, 5), mats.cable);
    scene.add(m);
    for (let i = 1; i <= bulbs; i++) {
      const p = curve.getPoint(i / (bulbs + 1));
      const bm = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bulbMat);
      bm.position.copy(p).y -= 0.08;
      scene.add(bm);
    }
  };
  cable(new THREE.Vector3(-14, 7.5, -2.4), new THREE.Vector3(12, 7.5, -2.4), 2.5, 14);
  cable(new THREE.Vector3(-14, 7.0, 2.4), new THREE.Vector3(12, 7.2, 2.4), 2.0, 12);
  cable(new THREE.Vector3(-14, 6.5, 3.3), new THREE.Vector3(-8, 2.6, -3.3), 0.5);
  for (let i = 0; i < 10; i++) {
    const x = -20 + R() * 40;
    cable(new THREE.Vector3(x, 8.6, 6.4), new THREE.Vector3(x + (R() - 0.5) * 8, 3 + R() * 3, 12 + R() * 2), 1 + R() * 1.5);
    const x2 = -20 + R() * 40;
    cable(new THREE.Vector3(x2, 8.6, -6.4), new THREE.Vector3(x2 + (R() - 0.5) * 8, 3 + R() * 3.5, -12 - R() * 1.5), 1 + R() * 1.5);
  }
  for (let i = 0; i < 5; i++) {
    const x = -18 + R() * 30;
    cable(new THREE.Vector3(x, 3.6 + R() * 2, -11.6), new THREE.Vector3(x + (R() - 0.5) * 4, 3.4 + R() * 2.5, 11.8), 2.5 + R(), 0);
  }

  return ctx;
}
