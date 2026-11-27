import * as THREE from 'three';

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, { srgb = true, repeat = null } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function speckle(ctx, w, h, r, n, alpha, light = false) {
  for (let i = 0; i < n; i++) {
    const v = light ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    const s = 1 + r() * 3;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}

function streaks(ctx, w, h, r, n, color, maxLen = 1) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h * 0.3, len = h * (0.2 + r() * 0.8) * maxLen, wid = 2 + r() * 10;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, color(0.35 * r()));
    g.addColorStop(1, color(0));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, wid, len);
  }
}

export function concreteTexture(seed = 3, tint = [92, 92, 98], graffiti = false) {
  const [c, ctx] = makeCanvas(512, 512);
  const r = rng(seed);
  ctx.fillStyle = `rgb(${tint.join(',')})`;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    const g = ctx.createRadialGradient(r() * 512, r() * 512, 0, r() * 512, r() * 512, 40 + r() * 120);
    const d = r() < 0.5 ? 0 : 255;
    g.addColorStop(0, `rgba(${d},${d},${d},${0.06 * r()})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  }
  speckle(ctx, 512, 512, r, 6000, 0.25);
  speckle(ctx, 512, 512, r, 2000, 0.12, true);
  streaks(ctx, 512, 512, r, 40, a => `rgba(20,22,20,${a})`);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  for (let i = 0; i < 6; i++) {
    ctx.lineWidth = 0.5 + r() * 1.5;
    ctx.beginPath();
    let x = r() * 512, y = r() * 512;
    ctx.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 60; y += r() * 40; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  if (graffiti) drawGraffiti(ctx, r);
  return toTexture(c);
}

const TAGS = ['活下去', 'NO GODS', '义体≠灵魂', 'KWL-9', '雨不会停', 'RUN', '断网', 'ZERO', '黑市', '我们还在'];
function drawGraffiti(ctx, r) {
  const colors = ['#ff3d9a', '#29e0ff', '#ffe23d', '#7dff4a', '#ff6a2b', '#b07dff', '#ffffff'];
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(40 + r() * 400, 120 + r() * 340);
    ctx.rotate((r() - 0.5) * 0.4);
    const col = colors[Math.floor(r() * colors.length)];
    ctx.font = `900 ${34 + r() * 40}px "PingFang SC", "Arial Black", sans-serif`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(10,10,10,0.8)';
    const text = TAGS[Math.floor(r() * TAGS.length)];
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.75;
    ctx.fillText(text, 0, 0);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(r() * 60, 4, 3, 20 + r() * 40);
    ctx.restore();
  }
}

export function asphaltTexture() {
  const [c, ctx] = makeCanvas(1024, 1024);
  const r = rng(11);
  ctx.fillStyle = '#1d1e21';
  ctx.fillRect(0, 0, 1024, 1024);
  speckle(ctx, 1024, 1024, r, 30000, 0.35);
  speckle(ctx, 1024, 1024, r, 12000, 0.08, true);
  for (let i = 0; i < 40; i++) {
    const g = ctx.createRadialGradient(r() * 1024, r() * 1024, 0, r() * 1024, r() * 1024, 50 + r() * 150);
    g.addColorStop(0, `rgba(0,0,0,${0.25 * r()})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 1024);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  for (let i = 0; i < 25; i++) {
    ctx.lineWidth = 1 + r() * 2;
    ctx.beginPath();
    let x = r() * 1024, y = r() * 1024;
    ctx.moveTo(x, y);
    for (let k = 0; k < 10; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return toTexture(c, { repeat: [6, 6] });
}

/* Puddle mask in ground space; also reused (inverted) as the ground roughness map. */
export function puddleMask(size, seed = 5) {
  const [c, ctx] = makeCanvas(512, 512);
  const r = rng(seed);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 512, 512);
  ctx.filter = 'blur(6px)';
  for (let i = 0; i < 140; i++) {
    const x = r() * 512, y = r() * 512, rad = 3 + r() * 22;
    ctx.fillStyle = `rgba(255,255,255,${0.6 + r() * 0.4})`;
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      ctx.ellipse(x + (r() - 0.5) * rad * 1.5, y + (r() - 0.5) * rad * 1.5, rad * (0.5 + r()), rad * (0.3 + r() * 0.6), r() * 3, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  // gutter puddle lines where waterfalls hit
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(0, 512 * (0.5 + 6.6 / size) - 10, 512, 20);
  ctx.fillRect(0, 512 * (0.5 - 6.6 / size) - 10, 512, 20);
  ctx.filter = 'none';
  const tex = toTexture(c, { srgb: false });
  const [c2, ctx2] = makeCanvas(512, 512);
  ctx2.drawImage(c, 0, 0);
  const img = ctx2.getImageData(0, 0, 512, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const m = img.data[i] / 255;
    const rough = 0.55 * (1 - m) + 0.04;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = rough * 255;
  }
  ctx2.putImageData(img, 0, 0);
  return { mask: tex, roughness: toTexture(c2, { srgb: false }) };
}

export function corrugatedTexture(seed, base) {
  const [c, ctx] = makeCanvas(256, 256);
  const r = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    const g = ctx.createLinearGradient(x, 0, x + 8, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.35)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 8, 256);
  }
  for (let i = 0; i < 18; i++) {
    const g = ctx.createRadialGradient(r() * 256, r() * 256, 0, r() * 256, r() * 256, 10 + r() * 50);
    g.addColorStop(0, `rgba(${110 + r() * 40},${45 + r() * 20},${15},${0.6 * r()})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  streaks(ctx, 256, 256, r, 20, a => `rgba(70,30,10,${a})`);
  speckle(ctx, 256, 256, r, 1500, 0.3);
  return toTexture(c);
}

export function containerTexture(seed, base, label) {
  const [c, ctx] = makeCanvas(512, 256);
  const r = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, 0, 4, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x + 8, 0, 3, 256);
  }
  ctx.font = '900 54px "Arial Black", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText(label, 30, 90);
  for (let i = 0; i < 26; i++) {
    const g = ctx.createRadialGradient(r() * 512, r() * 256, 0, r() * 512, r() * 256, 10 + r() * 60);
    g.addColorStop(0, `rgba(${100 + r() * 50},${40 + r() * 20},10,${0.7 * r()})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
  }
  streaks(ctx, 512, 256, r, 30, a => `rgba(60,25,8,${a})`);
  return toTexture(c);
}

export function tarpTexture(seed, base) {
  const [c, ctx] = makeCanvas(128, 128);
  const r = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  speckle(ctx, 128, 128, r, 800, 0.3);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 128; i += 6) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 128); ctx.stroke(); }
  return toTexture(c);
}

/* Lit windows for shack fronts: color map + emissive map. */
export function shackWindowsTexture(seed) {
  const [c, ctx] = makeCanvas(256, 256);
  const r = rng(seed);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 256, 256);
  const warm = ['#ffb35c', '#ffd28a', '#7fe8ff', '#ff6fb5', '#b9ff9c'];
  for (let i = 0; i < 3; i++) {
    if (r() < 0.35) continue;
    const x = 20 + r() * 170, y = 40 + r() * 120, w = 40 + r() * 40, h = 30 + r() * 30;
    const col = warm[Math.floor(r() * warm.length)];
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(40,20,10,1)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(x + w / 2 - 1, y, 3, h);
    ctx.fillRect(x, y + h / 2 - 1, w, 3);
    for (let k = 0; k < 4; k++) ctx.fillRect(x + r() * w, y, 2, h * r());
  }
  return toTexture(c);
}

/* Neon sign: glowing tube lettering on transparent background. */
export function neonTexture(text, color, { vertical = false, font = '"PingFang SC", "Hiragino Sans GB", sans-serif', weight = 600, border = true } = {}) {
  const chars = [...text];
  const fs = 120;
  const pad = 40;
  const w = vertical ? fs + pad * 2 : Math.max(256, chars.length * fs * (/[一-鿿]/.test(text) ? 1.05 : 0.68) + pad * 2);
  const h = vertical ? chars.length * fs * 1.05 + pad * 2 : fs + pad * 2;
  const [c, ctx] = makeCanvas(Math.ceil(w), Math.ceil(h));
  ctx.font = `${weight} ${fs}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const draw = (blur, lw, style, fill) => {
    ctx.shadowBlur = blur;
    ctx.shadowColor = color;
    ctx.lineWidth = lw;
    ctx.strokeStyle = style;
    ctx.fillStyle = style;
    if (vertical) chars.forEach((ch, i) => (fill ? ctx.fillText(ch, w / 2, pad + fs * 0.55 + i * fs * 1.05) : ctx.strokeText(ch, w / 2, pad + fs * 0.55 + i * fs * 1.05)));
    else fill ? ctx.fillText(text, w / 2, h / 2) : ctx.strokeText(text, w / 2, h / 2);
  };
  if (border) {
    ctx.shadowBlur = 20; ctx.shadowColor = color; ctx.strokeStyle = color; ctx.lineWidth = 5;
    ctx.strokeRect(12, 12, w - 24, h - 24);
  }
  draw(30, 10, color, false);
  draw(10, 5, '#ffffff', false);
  draw(0, 0, color, true);
  ctx.globalAlpha = 0.6;
  draw(0, 0, '#ffffff', true);
  const t = toTexture(c);
  return { tex: t, aspect: w / h };
}

export function vendingTexture(seed, hue) {
  const [c, ctx] = makeCanvas(256, 512);
  const r = rng(seed);
  ctx.fillStyle = '#0b0f14';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = hue;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(16, 16, 224, 300);
  ctx.globalAlpha = 1;
  const cols = ['#ff4b6e', '#3cf', '#fe3', '#7f6', '#f80', '#c6f', '#fff'];
  for (let row = 0; row < 5; row++) for (let i = 0; i < 6; i++) {
    ctx.fillStyle = cols[Math.floor(r() * cols.length)];
    ctx.fillRect(28 + i * 35, 30 + row * 56, 22, 40);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(30 + i * 35, 32 + row * 56, 4, 34);
  }
  ctx.fillStyle = '#111'; ctx.fillRect(16, 340, 224, 60);
  ctx.fillStyle = '#3f6'; ctx.font = 'bold 30px monospace'; ctx.fillText('¥ 3.50', 40, 380);
  ctx.fillStyle = '#222'; ctx.fillRect(40, 420, 176, 60);
  return toTexture(c);
}

export function billboardTexture() {
  const [c, ctx] = makeCanvas(1024, 512);
  return { canvas: c, ctx, tex: toTexture(c) };
}

export function softDotTexture() {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return toTexture(c, { srgb: false });
}

export function smokeTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  const r = rng(77);
  for (let i = 0; i < 30; i++) {
    const x = 64 + (r() - 0.5) * 50, y = 64 + (r() - 0.5) * 50, rad = 15 + r() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  return toTexture(c, { srgb: false });
}
