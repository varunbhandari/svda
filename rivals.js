// What makes the two bad drivers obnoxious: the RT/100's engine, and the Vorteccè's wild driving, squeals and smoke.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

// ---------- engines ----------
// An engine heard from outside. perRev: how many cylinders fire each turn. lope: how uneven it sounds.
export function engine(c, out, { perRev, lope, growl, loud }) {
  const gain = c.createGain(), drive = c.createWaveShaper(), low = c.createBiquadFilter(), body = c.createBiquadFilter(), parts = [];
  drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * growl)); low.type = 'lowpass'; low.Q.value = .8; body.type = 'peaking'; body.frequency.value = 230; body.gain.value = 9; body.Q.value = .9; gain.gain.value = 0;
  for (const [k, type, g] of [[1, 'sawtooth', .5], [.5, 'sawtooth', .42], [1 / perRev, 'square', lope], [2.01, 'sawtooth', .16]]) { const o = c.createOscillator(), a = c.createGain(); o.type = type; a.gain.value = g; o.connect(a).connect(drive); o.start(); parts.push([o, k]); }
  drive.connect(low).connect(body).connect(gain).connect(out);
  return {
    // rpm, throttle 0 to 1, distance in metres, closing: metres a second it is coming towards us
    set(rpm, throttle, distance, closing, on) {
      const t = c.currentTime, f = rpm / 60 * perRev * 340 / (340 - Math.max(-60, Math.min(60, closing))); for (const [o, k] of parts) o.frequency.setTargetAtTime(f * k, t, .035);
      low.frequency.setTargetAtTime(500 + f * 3 + throttle * 1500, t, .05); gain.gain.setTargetAtTime(on ? loud * (.45 + throttle * .55) / (1 + (distance / 13) ** 2) : 0, t, on ? .06 : .1);
    }
  };
}
export const ENGINES = { rt100: { perRev: 5, lope: .5, growl: 3.2, loud: .36 }, vortecce: { perRev: 4, lope: .3, growl: 2, loud: .2 } };
// How hard each car is revving, from what it is doing. state: 0 tailgating, 1 going past, 2 back in lane.
export function revs(c) {
  if (c.key === 'rt100') { // blips the throttle behind you, then goes by flat out through the gears
    if (c.role === 'pass' && c.state === 0) { const b = Math.max(0, Math.sin(c.t * 5.2)) ** 2; return [1900 + 3300 * b, b]; }
    const g = (c.st || 0) % 1.5; return [3300 + 1900 * g, g > 1.38 ? .1 : 1];
  }
  const w = Math.abs(c.fish || 0) * 3; return [2300 + Math.min(1, w) * 2600 + c.v * 30, .35 + Math.min(.65, w)]; // wheelspin whenever it slides
}

// ---------- the Vorteccè's driver ----------
// Returns how far off its line the car is (metres) and how far its tail is hanging out (radians).
export function wobble(c) {
  const t = c.t || 0, s = c.st || 0;
  if (c.role === 'wide') return [Math.sin(t * 3.1) * .22, Math.cos(t * 3.1) * .2];
  if (c.state === 0) return [Math.sin(t * 2.3) * .55, Math.cos(t * 2.3) * .13];
  if (c.state === 1) return [Math.sin(t * 2.9) * .42, Math.cos(t * 2.9) * .26];
  const k = Math.exp(-s * .32); return [Math.sin(s * 3.1) * 1.15 * k, Math.cos(s * 3.1) * .42 * k]; // the big save after cutting in
}

// ---------- smoke and dust ----------
const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,.75)'); q.addColorStop(.5, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
export function smoke(scene, n = 36) {
  const all = Array.from({ length: n }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); m.visible = false; m.renderOrder = 2; scene.add(m); return { m, t: 1, life: 1 }; }); let i = 0;
  return {
    puff(at, dust) { const p = all[i = (i + 1) % n]; p.t = 0; p.life = dust ? 1.3 : .9; p.dust = dust; p.m.position.copy(at); p.m.position.y += .18; p.m.material.color.set(dust ? '#b79a68' : '#d9dbde'); p.m.visible = true; },
    update(dt) { for (const p of all) { if (p.t >= 1) { p.m.visible = false; continue; } p.t += dt / p.life; const s = .5 + p.t * (p.dust ? 2.6 : 1.9); p.m.scale.set(s, s * .8, 1); p.m.position.y += dt * .55; p.m.material.opacity = (1 - p.t) * .62; } },
    clear() { for (const p of all) { p.t = 1; p.m.visible = false; } }
  };
}
