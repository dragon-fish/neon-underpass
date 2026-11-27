import * as THREE from 'three';
import { rng } from './textures.js';

const FOG = new THREE.Color(0x0d0b16);

export function createSky(scene) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uBoltDir: { value: new THREE.Vector3(1, 0.3, 0).normalize() } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uFlash; uniform vec3 uBoltDir;
      varying vec3 vDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.0);
        vec3 col = mix(vec3(0.16, 0.06, 0.13), vec3(0.012, 0.012, 0.03), smoothstep(0.0, 0.45, y));
        vec2 cp = d.xz / (y + 0.12) * 0.9 + vec2(uTime * 0.01, uTime * 0.004);
        float c = fbm(cp);
        float cloud = smoothstep(0.35, 0.85, c);
        vec3 cityGlow = vec3(0.55, 0.18, 0.35) * (1.0 - smoothstep(0.0, 0.35, y));
        col += cloud * (cityGlow * 0.9 + vec3(0.03, 0.03, 0.05));
        float near = pow(max(dot(d, uBoltDir), 0.0), 6.0);
        col += uFlash * (vec3(0.5, 0.55, 0.8) * (0.25 + cloud * 1.6) + vec3(0.8, 0.85, 1.0) * near * cloud * 3.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), mat);
  dome.renderOrder = -1;
  scene.add(dome);
  return { mat, dome };
}

/* Distant towers: windows generated procedurally from world position so every instance tiles correctly. */
export function createCity(scene) {
  const r = rng(404);
  const towers = [];
  for (let i = 0; i < 220; i++) {
    const a = r() * Math.PI * 2, d = 85 + r() * 200;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(z) < 14) continue;
    const w = 8 + r() * 16, dd = 8 + r() * 16, hgt = 15 + r() * r() * 120 + (d > 120 ? 30 : 0);
    towers.push({ x, z, w, d: dd, h: hgt, rot: r() * 0.4 });
  }
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uFlash: { value: 0 }, uFog: { value: FOG }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vWorld; varying vec3 vN; varying float vSeed;
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        vSeed = float(gl_InstanceID);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uFlash, uTime; uniform vec3 uFog;
      varying vec3 vWorld; varying vec3 vN; varying float vSeed;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(vN);
        vec3 col = vec3(0.012, 0.013, 0.02);
        if (abs(n.y) < 0.5) {
          float u = abs(n.x) > 0.5 ? vWorld.z : vWorld.x;
          vec2 cell = vec2(floor(u / 1.6), floor(vWorld.y / 2.4));
          vec2 f = vec2(fract(u / 1.6), fract(vWorld.y / 2.4));
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.75);
          float lit = step(0.62, h(cell + vSeed * 13.1));
          vec3 wc = mix(vec3(1.0, 0.7, 0.4), vec3(0.5, 0.8, 1.0), h(cell * 1.7 + vSeed));
          if (h(cell + vSeed) > 0.985) wc = vec3(1.0, 0.2, 0.6);
          col += win * lit * wc * 0.55;
          float band = step(0.93, h(vec2(floor(vWorld.y / 2.4), vSeed)));
          col += band * vec3(0.0, 0.9, 1.0) * 0.4 * step(0.5, fract(vWorld.y / 2.4));
        }
        col += uFlash * vec3(0.12, 0.13, 0.18);
        float dist = length(vWorld.xz - cameraPosition.xz);
        float fog = 1.0 - exp(-dist * 0.011);
        gl_FragColor = vec4(mix(col, uFog * 2.2, fog * 0.92), 1.0);
      }`,
  });
  const inst = new THREE.InstancedMesh(geo, mat, towers.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  towers.forEach((t, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot);
    m.compose(p.set(t.x, 0, t.z), q, s.set(t.w, t.h, t.d));
    inst.setMatrixAt(i, m);
  });
  inst.frustumCulled = false;
  scene.add(inst);

  // aircraft warning lights on rooftops
  const beacons = new THREE.BufferGeometry();
  const bp = [];
  towers.filter(t => t.h > 50).forEach(t => bp.push(t.x, t.h + 1, t.z));
  beacons.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  const beaconMat = new THREE.PointsMaterial({ color: new THREE.Color(4, 0.2, 0.2), size: 3, sizeAttenuation: true, fog: false });
  scene.add(new THREE.Points(beacons, beaconMat));

  return t => {
    mat.uniforms.uTime.value = t;
    beaconMat.opacity = 1;
    beaconMat.color.setRGB(4, 0.2, 0.2).multiplyScalar(Math.sin(t * 2.5) > 0.2 ? 1 : 0.08);
  };
}

/* Distant elevated highway with streaming head/tail lights, plus a few flying cars. */
export function createTraffic(scene) {
  const roadZ = 55, roadY = 16;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(600, 1.4, 12), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.8 }));
  deck.position.set(0, roadY - 0.8, roadZ);
  scene.add(deck);
  for (let x = -280; x <= 280; x += 30) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(2, roadY, 2), new THREE.MeshStandardMaterial({ color: 0x15161a }));
    p.position.set(x, roadY / 2 - 1, roadZ);
    scene.add(p);
  }
  const N = 160;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 3);
  const cars = [];
  for (let i = 0; i < N; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    cars.push({ x: Math.random() * 600 - 300, dir, lane: (dir > 0 ? -2.5 : 2.5) + (Math.random() - 0.5) * 1.2, speed: 25 + Math.random() * 15 });
    const c = dir > 0 ? [5, 4.6, 3.6] : [5, 0.25, 0.15];
    for (let k = 0; k < 2; k++) col.set(c, (i * 2 + k) * 3);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.9, vertexColors: true, sizeAttenuation: true }));
  pts.frustumCulled = false;
  scene.add(pts);

  const flyers = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(4, 0.8, 1.8), new THREE.MeshStandardMaterial({ color: 0x1b1d22, metalness: 0.8, roughness: 0.3 }));
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 2 ? 0.2 : 1.5, i % 2 ? 1.5 : 0.3, i % 2 ? 2.5 : 1.2).multiplyScalar(2) });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.12, 1.9), glowMat);
    strip.position.y = -0.35;
    const blink = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.3) }));
    blink.position.set(-2, 0.5, 0);
    g.add(body, strip, blink);
    scene.add(g);
    flyers.push({ g, blink, r: 70 + Math.random() * 90, h: 28 + Math.random() * 40, speed: (0.03 + Math.random() * 0.04) * (Math.random() < 0.5 ? -1 : 1), a: Math.random() * Math.PI * 2 });
  }

  return (t, dt) => {
    cars.forEach((c, i) => {
      c.x += c.dir * c.speed * dt;
      if (c.x > 300) c.x -= 600;
      if (c.x < -300) c.x += 600;
      pos.set([c.x, roadY + 0.4, roadZ + c.lane - 0.5], i * 6);
      pos.set([c.x, roadY + 0.4, roadZ + c.lane + 0.5], i * 6 + 3);
    });
    geo.attributes.position.needsUpdate = true;
    for (const f of flyers) {
      f.a += f.speed * dt;
      const x = Math.cos(f.a) * f.r, z = Math.sin(f.a) * f.r;
      f.g.position.set(x, f.h + Math.sin(t * 0.5 + f.r) * 2, z);
      f.g.rotation.y = -f.a + (f.speed > 0 ? -Math.PI / 2 : Math.PI / 2);
      f.blink.visible = Math.sin(t * 6 + f.r) > 0.6;
    }
  };
}

/* Lightning: schedules strikes, drives a flash envelope, and draws a jagged bolt in the sky. */
export function createLightning(scene, skyMat, onStrike) {
  const moon = new THREE.DirectionalLight(0x8090c0, 0.25);
  moon.position.set(8, 60, 3);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, near: 10, far: 140 });
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.05;
  scene.add(moon);

  const boltMat = new THREE.LineBasicMaterial({ color: new THREE.Color(6, 6.5, 9), fog: false, transparent: true });
  let bolt = null;
  let next = 4, flashes = [], flash = 0;

  const makeBolt = (dir) => {
    const pts = [];
    const start = dir.clone().multiplyScalar(260).setY(150);
    const end = dir.clone().multiplyScalar(240).setY(10);
    const segs = 40;
    for (let i = 0; i <= segs; i++) {
      const p = start.clone().lerp(end, i / segs);
      if (i > 0 && i < segs) { p.x += (Math.random() - 0.5) * 18; p.z += (Math.random() - 0.5) * 18; p.y += (Math.random() - 0.5) * 4; }
      pts.push(p);
    }
    for (let b = 0; b < 3; b++) {
      let p = pts[5 + Math.floor(Math.random() * 25)].clone();
      for (let k = 0; k < 8; k++) { const q = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, -6 - Math.random() * 6, (Math.random() - 0.5) * 16)); pts.push(p, q); p = q; }
    }
    const main = pts.slice(0, segs + 1);
    const segPairs = [];
    for (let i = 0; i < segs; i++) segPairs.push(main[i], main[i + 1]);
    for (let i = segs + 1; i < pts.length; i++) segPairs.push(pts[i]);
    const g = new THREE.BufferGeometry().setFromPoints(segPairs);
    if (bolt) { scene.remove(bolt); bolt.geometry.dispose(); }
    bolt = new THREE.LineSegments(g, boltMat);
    bolt.frustumCulled = false;
    scene.add(bolt);
  };

  const strike = (t) => {
    const a = Math.random() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    skyMat.uniforms.uBoltDir.value.set(dir.x, 0.35, dir.z).normalize();
    makeBolt(dir);
    flashes = [];
    let tt = t;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) { flashes.push({ t: tt, peak: i === 0 ? 1 : 0.5 + Math.random() * 0.6 }); tt += 0.06 + Math.random() * 0.14; }
    const distance = 0.3 + Math.random() * 0.7;
    onStrike(distance);
  };

  return {
    moon,
    get flash() { return flash; },
    trigger: (t) => strike(t),
    hold: () => { next = Infinity; },
    update: (t) => {
      if (t > next) { strike(t); next = t + 7 + Math.random() * 12; }
      flash = 0;
      for (const f of flashes) {
        const d = t - f.t;
        if (d >= 0) flash = Math.max(flash, f.peak * Math.exp(-d * 9));
      }
      skyMat.uniforms.uFlash.value = flash;
      moon.intensity = 0.25 + flash * 6;
      moon.color.setRGB(0.5 + flash * 0.5, 0.56 + flash * 0.44, 0.75 + flash * 0.25);
      if (bolt) { bolt.visible = flash > 0.15; boltMat.opacity = Math.min(1, flash * 2); }
    },
  };
}

export { FOG };
