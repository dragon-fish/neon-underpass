import * as THREE from 'three';
import { smokeTexture, softDotTexture } from './textures.js';

const NOISE = /* glsl */`
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n(p); p *= 2.1; a *= 0.5; } return s; }
`;

/* Fire in the barrel: camera-facing quad with an fbm flame, a flickering light, sparks. */
export function createFire(scene, pos) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec2 vUv;
      ${NOISE}
      void main(){
        vec2 uv = vUv;
        float noise = fbm(vec2(uv.x * 4.0, uv.y * 3.0 - uTime * 3.5));
        float shape = (1.0 - abs(uv.x - 0.5) * 2.2) * (1.0 - uv.y * 0.9);
        float f = smoothstep(0.15, 0.7, shape * 1.1 + noise * 0.75 - uv.y * 0.6);
        vec3 col = mix(vec3(1.2, 0.18, 0.02), vec3(3.5, 2.0, 0.6), f * f);
        col = mix(col, vec3(4.0, 3.5, 2.5), smoothstep(0.85, 1.0, f));
        gl_FragColor = vec4(col * f * 0.8, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.4), mat);
  flame.position.copy(pos).y += 0.55;
  scene.add(flame);
  const light = new THREE.PointLight(0xff6a1a, 40, 12, 1.6);
  light.position.copy(pos).y += 0.8;
  light.castShadow = false;
  scene.add(light);

  const sparks = particleSystem(scene, {
    count: 70, origin: pos.clone().add(new THREE.Vector3(0, 0.3, 0)), spread: 0.25, life: 1.6, rise: 2.2, drift: 0.7,
    size: 0.06, color: new THREE.Vector3(4, 1.6, 0.4), tex: softDotTexture(), additive: true, grow: -0.5,
  });

  const glow = { pos: light.position.clone(), color: new THREE.Color(1, 0.45, 0.12), level: 1 };
  return {
    glow,
    update: (t, cam) => {
      mat.uniforms.uTime.value = t;
      flame.lookAt(cam.x, flame.position.y, cam.z);
      const fl = 0.75 + 0.25 * Math.sin(t * 13) * Math.sin(t * 7.3 + 1) + Math.random() * 0.1;
      light.intensity = 40 * fl;
      glow.level = fl * 1.3;
      sparks(t);
    },
  };
}

/* Steam / smoke: soft sprites rising and spreading. */
export function createSteam(scene, origin, o0 = {}) {
  const { count = 40, color = [0.5, 0.5, 0.55], spread = 0.3, rise = 0.7, life = 5, size = 1.4 } = o0;
  return particleSystem(scene, {
    count, origin, spread, life, rise, drift: 0.35, size, color: new THREE.Vector3(...color), tex: smokeTexture(), additive: false, grow: 1.6, alpha: o0.alpha ?? 0.35,
  });
}

function particleSystem(scene, o) {
  const seeds = new Float32Array(o.count);
  for (let i = 0; i < o.count; i++) seeds[i] = Math.random() * 100;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.count * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uOrigin: { value: o.origin }, uTex: { value: o.tex }, uColor: { value: o.color },
      uSpread: { value: o.spread }, uLife: { value: o.life }, uRise: { value: o.rise }, uDrift: { value: o.drift },
      uSize: { value: o.size }, uGrow: { value: o.grow }, uAlpha: { value: o.alpha ?? 1 }, uPx: { value: window.innerHeight },
    },
    vertexShader: /* glsl */`
      uniform float uTime, uSpread, uLife, uRise, uDrift, uSize, uGrow, uPx; uniform vec3 uOrigin;
      attribute float aSeed; varying float vAge; varying float vRot;
      float h(float x){ return fract(sin(x * 91.7) * 43758.5453); }
      void main(){
        float c = uTime / uLife + aSeed;
        float id = floor(c);
        float age = fract(c);
        vAge = age;
        vRot = h(aSeed + id) * 6.28;
        vec3 start = uOrigin + vec3(h(aSeed + id * 1.3) - 0.5, 0.0, h(aSeed * 2.1 + id) - 0.5) * uSpread * 2.0;
        float t = age * uLife;
        vec3 p = start + vec3(sin(t * 1.7 + aSeed) * uDrift * age, uRise * t, cos(t * 1.3 + aSeed * 3.0) * uDrift * age);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (1.0 + uGrow * age) * uPx / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex; uniform vec3 uColor; uniform float uAlpha;
      varying float vAge; varying float vRot;
      void main(){
        vec2 uv = gl_PointCoord - 0.5;
        float s = sin(vRot), c = cos(vRot);
        uv = mat2(c, -s, s, c) * uv + 0.5;
        float a = texture2D(uTex, uv).a * smoothstep(0.0, 0.1, vAge) * (1.0 - vAge) * uAlpha;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true, depthWrite: false,
    blending: o.additive ? THREE.AdditiveBlending : THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.noReflect = true;
  scene.add(pts);
  return t => { mat.uniforms.uTime.value = t; mat.uniforms.uPx.value = window.innerHeight * Math.min(window.devicePixelRatio, 2) * 0.71; };
}
