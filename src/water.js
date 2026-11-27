import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GROUND_SIZE, BRIDGE } from './world.js';

const MAX_GLOW = 16;

const HASH = /* glsl */`
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
`;
// 1 in open rain, 0 under the bridge deck
const RAIN_AMOUNT = /* glsl */`
  float rainAmount(vec3 w){ return smoothstep(${(BRIDGE.zHalf - 0.3).toFixed(2)}, ${(BRIDGE.zHalf + 0.6).toFixed(2)}, abs(w.z)); }
`;

export function glowUniforms(ctx) {
  const pos = [], col = [];
  for (let i = 0; i < MAX_GLOW; i++) { pos.push(new THREE.Vector3(0, -100, 0)); col.push(new THREE.Color(0, 0, 0)); }
  const u = { uGlowPos: { value: pos }, uGlowCol: { value: col } };
  const update = () => {
    ctx.glowLights.slice(0, MAX_GLOW).forEach((g, i) => { pos[i].copy(g.pos); col[i].copy(g.color).multiplyScalar(g.level); });
  };
  return { u, update };
}

/* ---------- rain streaks: GPU-wrapped box around the camera ---------- */
export function createRain(scene, glow) {
  const COUNT = 26000;
  const base = new THREE.PlaneGeometry(1, 1);
  base.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('uv', base.getAttribute('uv'));
  const off = new Float32Array(COUNT * 3), spd = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) { off[i * 3] = Math.random(); off[i * 3 + 1] = Math.random(); off[i * 3 + 2] = Math.random(); spd[i] = 0.75 + Math.random() * 0.5; }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
  geo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(spd, 1));
  geo.instanceCount = COUNT;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uFlash: { value: 0 }, ...glow.u },
    vertexShader: /* glsl */`
      uniform float uTime, uFlash; uniform vec3 uCam;
      uniform vec3 uGlowPos[${MAX_GLOW}]; uniform vec3 uGlowCol[${MAX_GLOW}];
      attribute vec3 aOffset; attribute float aSpeed;
      varying vec2 vUv; varying vec3 vCol; varying float vA;
      ${RAIN_AMOUNT}
      void main(){
        const vec3 BOX = vec3(36.0, 24.0, 36.0);
        vec3 vel = vec3(1.2, -22.0, 0.5) * aSpeed;
        vec3 p = aOffset * BOX + vel * uTime;
        p.y = mod(p.y, BOX.y);
        p.xz = uCam.xz + mod(p.xz - uCam.xz, BOX.xz) - BOX.xz * 0.5;
        vec3 dir = normalize(vel);
        vec3 toCam = normalize(uCam - p);
        vec3 side = normalize(cross(dir, toCam));
        float len = 0.55 * aSpeed;
        float wid = 0.012 + 0.004 * length(p - uCam);
        vec3 w = p + side * (position.x * wid) - dir * (position.y * len);
        vec3 lit = vec3(0.16, 0.18, 0.24) + vec3(0.8, 0.85, 1.0) * uFlash * 1.5;
        for (int i = 0; i < ${MAX_GLOW}; i++) {
          vec3 d = uGlowPos[i] - p;
          lit += uGlowCol[i] * 1.6 / (1.0 + dot(d, d) * 0.35);
        }
        vCol = lit;
        float distFade = 1.0 - smoothstep(10.0, 18.0, length(p.xz - uCam.xz));
        vA = rainAmount(p) * step(p.y, ${BRIDGE.bottom.toFixed(1)}) + step(${BRIDGE.top.toFixed(1)}, p.y);
        vA *= distFade;
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vCol; varying float vA;
      void main(){
        if (vA < 0.01) discard;
        float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float along = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
        gl_FragColor = vec4(vCol * across * along * vA * 0.7, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.noReflect = true;
  scene.add(mesh);
  return (t, cam, flash) => { mat.uniforms.uTime.value = t; mat.uniforms.uCam.value.copy(cam); mat.uniforms.uFlash.value = flash; };
}

/* ---------- impact rings on the ground ---------- */
export function createSplashes(scene, glow) {
  const COUNT = 2200;
  const base = new THREE.PlaneGeometry(1, 1);
  base.rotateX(-Math.PI / 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('uv', base.getAttribute('uv'));
  const seed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) seed[i] = Math.random() * 1000;
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  geo.instanceCount = COUNT;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uFlash: { value: 0 }, ...glow.u },
    vertexShader: /* glsl */`
      uniform float uTime, uFlash; uniform vec3 uCam;
      uniform vec3 uGlowPos[${MAX_GLOW}]; uniform vec3 uGlowCol[${MAX_GLOW}];
      attribute float aSeed;
      varying vec2 vUv; varying float vPhase; varying vec3 vCol; varying float vA;
      ${HASH}
      ${RAIN_AMOUNT}
      void main(){
        float rate = 1.6 + fract(aSeed * 7.13);
        float cyc = uTime * rate + aSeed;
        float id = floor(cyc);
        vPhase = fract(cyc);
        vec2 r = hash22(vec2(aSeed, id));
        vec3 c = vec3(uCam.x + (r.x - 0.5) * 30.0, 0.02, uCam.z + (r.y - 0.5) * 30.0);
        float size = 0.06 + vPhase * 0.22;
        vec3 w = c + position * size;
        vec3 lit = vec3(0.12, 0.14, 0.18) + vec3(0.8, 0.85, 1.0) * uFlash;
        for (int i = 0; i < ${MAX_GLOW}; i++) { vec3 d = uGlowPos[i] - c; lit += uGlowCol[i] * 0.8 / (1.0 + dot(d, d) * 0.3); }
        vCol = lit;
        vA = rainAmount(c);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vPhase; varying vec3 vCol; varying float vA;
      void main(){
        if (vA < 0.01) discard;
        float r = length(vUv - 0.5) * 2.0;
        float ring = smoothstep(0.75, 0.9, r) * smoothstep(1.0, 0.92, r);
        float dot0 = (1.0 - smoothstep(0.0, 0.35, r)) * smoothstep(0.25, 0.0, vPhase) * 2.0;
        float a = (ring + dot0) * (1.0 - vPhase) * vA;
        gl_FragColor = vec4(vCol * a * 0.6, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.noReflect = true;
  scene.add(mesh);
  return (t, cam, flash) => { mat.uniforms.uTime.value = t; mat.uniforms.uCam.value.copy(cam); mat.uniforms.uFlash.value = flash; };
}

/* ---------- wet ground reflection: planar mirror, masked to puddles and rippled by rain ---------- */
export function createPuddles(scene, ctx, renderer) {
  const shader = {
    name: 'PuddleShader',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tMask: { value: ctx.puddleMask }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      uniform mat4 textureMatrix;
      varying vec4 vUv; varying vec3 vWorld;
      void main(){
        vUv = textureMatrix * vec4(position, 1.0);
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse, tMask; uniform float uTime;
      varying vec4 vUv; varying vec3 vWorld;
      ${HASH}
      ${RAIN_AMOUNT}
      vec2 ripples(vec2 p, float t){
        vec2 acc = vec2(0.0);
        p *= 2.5;
        vec2 cell = floor(p);
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 c = cell + vec2(i, j);
          vec2 h = hash22(c);
          float tt = fract(t * (0.8 + h.y * 0.6) + h.x);
          vec2 d = p - (c + 0.5 + (h - 0.5) * 0.7);
          float r = length(d);
          float ring = tt * 1.3;
          float x = (r - ring) / 0.12;
          float wave = (abs(x) < 1.0 ? sin(x * 3.14159) : 0.0) * (1.0 - tt) * (1.0 - tt);
          acc += (r > 0.001 ? d / r : vec2(0.0)) * wave;
        }
        return acc;
      }
      void main(){
        vec2 muv = vec2(vWorld.x / ${GROUND_SIZE.toFixed(1)} + 0.5, -vWorld.z / ${GROUND_SIZE.toFixed(1)} + 0.5);
        float puddle = texture2D(tMask, muv).r;
        float wet = mix(0.08, 1.0, puddle);
        vec2 n = ripples(vWorld.xz, uTime) * rainAmount(vWorld) * (0.35 + puddle);
        n += (vec2(vnoise(vWorld.xz * 3.0), vnoise(vWorld.xz * 3.0 + 17.0)) - 0.5) * (1.0 - puddle) * 0.8;
        vec4 uv = vUv;
        uv.xy += n * 0.035 * uv.w;
        vec3 refl = texture2DProj(tDiffuse, uv).rgb;
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = 0.04 + 0.96 * pow(1.0 - abs(V.y), 5.0);
        gl_FragColor = vec4(refl * wet * mix(0.35, 1.0, fres) * 0.85, 1.0);
      }`,
  };
  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);
  const reflector = new Reflector(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), {
    shader, clipBias: 0.003, textureWidth: size.x * 0.5, textureHeight: size.y * 0.5, multisample: 0,
  });
  reflector.material.transparent = true;
  reflector.material.blending = THREE.AdditiveBlending;
  reflector.material.depthWrite = false;
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.012;
  reflector.renderOrder = 1;
  // screen-space-ish effects (rain streaks, splash rings, particles) look wrong when mirrored; hide them for the reflection pass
  const mirrorPass = reflector.onBeforeRender;
  const hidden = [];
  reflector.onBeforeRender = function (...args) {
    scene.traverseVisible(o => { if (o.userData.noReflect) hidden.push(o); });
    for (const o of hidden) o.visible = false;
    mirrorPass.apply(this, args);
    for (const o of hidden) o.visible = true;
    hidden.length = 0;
  };
  scene.add(reflector);
  return {
    update: t => { reflector.material.uniforms.uTime.value = t; },
    resize: (w, h) => reflector.getRenderTarget().setSize(w * 0.5, h * 0.5),
  };
}

/* ---------- waterfalls pouring off the bridge edges ---------- */
export function createWaterfalls(scene, glow) {
  const updaters = [];
  const mat = (density, brightness) => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uDensity: { value: density }, uBright: { value: brightness }, ...glow.u },
    vertexShader: /* glsl */`
      uniform vec3 uGlowPos[${MAX_GLOW}]; uniform vec3 uGlowCol[${MAX_GLOW}];
      uniform float uFlash;
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vLit;
      void main(){
        vUv = uv;
        vec3 p = position;
        float fall = 1.0 - uv.y;            // 0 at the lip, 1 at the ground
        p.z += sqrt(fall) * 0.9;             // water leaves the lip forward, then drops
        vec4 w = modelMatrix * vec4(p, 1.0);
        vWorld = w.xyz;
        vec3 lit = vec3(0.05, 0.06, 0.08) + vec3(0.8, 0.85, 1.0) * uFlash * 0.8;
        for (int i = 0; i < ${MAX_GLOW}; i++) { vec3 d = uGlowPos[i] - w.xyz; lit += uGlowCol[i] * 0.7 / (1.0 + dot(d, d) * 0.3); }
        vLit = lit;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uDensity, uBright;
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vLit;
      ${HASH}
      void main(){
        // long vertical strands: high frequency across, low frequency along the fall
        float fallen = 1.0 - vUv.y;
        float y = fallen * 3.0 - uTime * 1.6;
        float x = vWorld.x + vWorld.z;
        float s1 = vnoise(vec2(x * 11.0, y * 1.2));
        float s2 = vnoise(vec2(x * 27.0 + 5.0, y * 2.5 - uTime * 0.7));
        float n = max(s1, s2 * 0.9);
        float sheet = vnoise(vec2(x * 1.7, y * 0.35));
        float a = smoothstep(1.0 - uDensity * 0.45, 1.0, n) * (0.4 + sheet);
        a += smoothstep(1.0 - uDensity * 0.15, 1.0, s2) * 0.8;
        a *= smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
        a *= smoothstep(0.0, 0.04, vUv.y);
        float foam = smoothstep(0.12, 0.0, vUv.y);
        gl_FragColor = vec4((vLit + vec3(0.04, 0.05, 0.07)) * (a * uBright + foam * 0.3) * 0.6, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const fall = (x0, x1, side, density, bright, layers = 2) => {
    for (let l = 0; l < layers; l++) {
      const m = mat(density, bright);
      const geo = new THREE.PlaneGeometry(x1 - x0, BRIDGE.bottom + 0.4, Math.max(2, Math.round((x1 - x0) * 2)), 24);
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set((x0 + x1) / 2, (BRIDGE.bottom + 0.4) / 2, side * (BRIDGE.zHalf + 0.05 + l * 0.18));
      if (side < 0) mesh.rotation.y = Math.PI;
      mesh.userData.noReflect = false;
      scene.add(mesh);
      updaters.push((t, flash) => { m.uniforms.uTime.value = t + l * 3.1; m.uniforms.uFlash.value = flash; });
    }
  };
  fall(-4.5, 2.0, 1, 0.75, 1.3, 3);      // the big one, broken drain on the north edge
  fall(8.0, 10.5, -1, 0.6, 1.1, 2);
  fall(-19, -18, 1, 0.5, 1.0, 1);
  fall(16, 16.8, 1, 0.5, 1.0, 1);
  fall(-11, -10.2, -1, 0.5, 1.0, 1);
  fall(-40, 40, 1, 0.12, 0.8, 1);        // thin drip curtain along both edges
  fall(-40, 40, -1, 0.12, 0.8, 1);
  return (t, flash) => updaters.forEach(u => u(t, flash));
}
