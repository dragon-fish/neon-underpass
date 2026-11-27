import * as THREE from 'three';

/* Everything is synthesized from noise and oscillators; no audio files. */
export function createAudio({ waterfalls, fire, buzzPos }) {
  const ac = new AudioContext();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  const master = ac.createGain();
  master.gain.value = 0.9;
  comp.connect(master).connect(ac.destination);

  const noiseBuf = ac.createBuffer(2, ac.sampleRate * 4, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = noiseBuf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const brownBuf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
  {
    const d = brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  }
  const loop = (buf, rate = 1) => {
    const s = ac.createBufferSource();
    s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    s.loopStart = Math.random(); s.start(0, Math.random() * 3);
    return s;
  };
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };
  const biquad = (type, f, Q = 0.7) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; return b; };
  const gain = v => { const g = ac.createGain(); g.gain.value = v; return g; };

  // rain bed: hiss + low roar
  const rainLP = biquad('lowpass', 7000);
  const rainGain = gain(0.35);
  chain(loop(noiseBuf), biquad('highpass', 400), rainLP, rainGain, comp);
  const roarGain = gain(0.5);
  chain(loop(brownBuf), biquad('lowpass', 400), roarGain, comp);

  // waterfalls: positional band-limited noise
  const falls = waterfalls.map(w => {
    const g = gain(0), pan = ac.createStereoPanner();
    chain(loop(noiseBuf, 0.8 + Math.random() * 0.2), biquad('bandpass', 500 + Math.random() * 300, 0.4), biquad('lowpass', 3000), g, pan, comp);
    const g2 = gain(0);
    chain(loop(brownBuf), biquad('lowpass', 250), g2, pan);
    return { pos: w.pos, strength: w.strength, g, g2, pan };
  });

  // neon buzz
  const buzzOsc = ac.createOscillator();
  buzzOsc.type = 'sawtooth'; buzzOsc.frequency.value = 120;
  const buzzGain = gain(0), buzzPan = ac.createStereoPanner();
  chain(buzzOsc, biquad('lowpass', 1100), buzzGain, buzzPan, comp);
  buzzOsc.start();

  // fire crackle
  const firePan = ac.createStereoPanner();
  const fireGain = gain(0);
  chain(fireGain, firePan, comp);
  chain(loop(brownBuf, 1.5), biquad('lowpass', 600), gain(0.4), fireGain);
  let nextCrackle = 0;
  const crackle = (when, level) => {
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    const g = gain(0);
    g.gain.setValueAtTime(level * (0.3 + Math.random() * 0.7), when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.02 + Math.random() * 0.05);
    chain(s, biquad('highpass', 1500 + Math.random() * 3000), g, fireGain);
    s.start(when, Math.random() * 3, 0.1);
  };

  const thunder = (distance) => {
    const t0 = ac.currentTime + 0.15 + distance * 2.2;
    const loud = 1.3 - distance * 0.7;
    if (distance < 0.55) {
      const s = ac.createBufferSource(); s.buffer = noiseBuf;
      const g = gain(0);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(loud * 0.9, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.6);
      chain(s, biquad('highpass', 900), g, comp);
      s.start(t0, Math.random());
    }
    const dur = 6 + Math.random() * 3;
    for (const [f, lvl] of [[120, 1.0], [400, 0.4]]) {
      const s = ac.createBufferSource(); s.buffer = brownBuf; s.loop = true;
      const g = gain(0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(loud * lvl * 2.2, t0 + 0.12 + distance * 0.3);
      let tt = t0 + 0.4;
      while (tt < t0 + dur) {
        const env = Math.exp(-(tt - t0) * 0.55);
        g.gain.linearRampToValueAtTime(loud * lvl * 2.2 * env * (0.35 + Math.random() * 0.65), tt);
        tt += 0.12 + Math.random() * 0.25;
      }
      g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
      chain(s, biquad('lowpass', f * (1.4 - distance * 0.6)), g, comp);
      s.start(t0); s.stop(t0 + dur + 0.1);
    }
  };

  const step = (wet) => {
    const t0 = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const g = gain(0);
    g.gain.setValueAtTime(wet ? 0.22 : 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + (wet ? 0.18 : 0.08));
    chain(s, biquad('bandpass', wet ? 1400 : 600 + Math.random() * 300, wet ? 0.8 : 1.5), g, comp);
    s.start(t0, Math.random() * 3, 0.3);
  };

  const right = new THREE.Vector3(), tmp = new THREE.Vector3();
  const place = (camPos, src, panNode) => {
    tmp.subVectors(src, camPos);
    const d = tmp.length();
    panNode.pan.setTargetAtTime(THREE.MathUtils.clamp(tmp.normalize().dot(right), -1, 1) * 0.85, ac.currentTime, 0.05);
    return d;
  };

  return {
    ac, thunder, step,
    update(camera, { underBridge, buzzLevel }) {
      if (ac.state === 'suspended') return;
      const now = ac.currentTime;
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      const cp = camera.position;
      rainLP.frequency.setTargetAtTime(underBridge ? 1600 : 7000, now, 0.3);
      rainGain.gain.setTargetAtTime(underBridge ? 0.22 : 0.4, now, 0.3);
      for (const f of falls) {
        const d = place(cp, f.pos, f.pan);
        const v = f.strength * Math.min(1, 6 / (d * d + 1)) + f.strength * 0.03;
        f.g.gain.setTargetAtTime(v * 0.9, now, 0.1);
        f.g2.gain.setTargetAtTime(v * 1.2, now, 0.1);
      }
      const bd = place(cp, buzzPos, buzzPan);
      buzzGain.gain.setTargetAtTime(buzzLevel > 0.5 ? 0.05 * Math.min(1, 9 / (bd * bd + 1)) : 0, now, 0.01);
      const fd = place(cp, fire, firePan);
      const fv = Math.min(1, 6 / (fd * fd + 1));
      fireGain.gain.setTargetAtTime(fv * 0.5, now, 0.1);
      if (now > nextCrackle) { crackle(now + 0.01, 0.6); nextCrackle = now + Math.random() * 0.18; }
    },
  };
}
