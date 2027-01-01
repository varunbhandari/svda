// The cars are pictures in cars/, ray traced from solid models: one picture for every angle the game needs.
// tools/car-models holds the models and the script that renders them. Cyclists are drawn here.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const INK = '#1c2026';
const make = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

function pen(g) {
  const p = {
    g, fill(d, c) { g.fillStyle = c; g.fill(new Path2D(d)); return p; },
    line(d, c = INK, w = 4) { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(new Path2D(d)); return p; },
    oval(x, y, a, b, c, edge, w = 4, r = 0) { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); if (c) { g.fillStyle = c; g.fill(); } if (edge) { g.strokeStyle = edge; g.lineWidth = w; g.stroke(); } return p; },
    box(x, y, w, h, r, c, edge, lw = 4) { g.beginPath(); g.roundRect(x, y, w, h, r); if (c) { g.fillStyle = c; g.fill(); } if (edge) { g.strokeStyle = edge; g.lineWidth = lw; g.stroke(); } return p; },
    both(f) { f(1); g.save(); g.scale(-1, 1); f(-1); g.restore(); return p; },
    inside(d, f) { g.save(); g.clip(new Path2D(d)); f(); g.restore(); return p; },
    text(s, x, y, size, c, w) { g.fillStyle = c; g.font = `900 ${size}px Overpass, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y + size * .06, w); return p; }
  }; return p;
}

// ---------- car pictures ----------
// w, h: metres covered by one picture. foot: room under the tyres. far, eye: where the picture was taken from.
// far, eye: where the picture was taken from. Slightly lower than the chase camera, so the tyres show; game.js nudges the card to match.
// Pictures run left to right, cols to a row, and a sheet holds a fixed number of them.
const turns = (n, step) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
const HERO = { w: 4, h: 1.6, foot: .25, far: 4.5, eye: 1.35, step: 2.5, degs: turns(25, 2.5), cols: 3, sheet: 9 }, TRAFFIC = { w: 5.4, h: 2.15, foot: .08, far: 10, eye: 1.6, step: 4.5, degs: turns(17, 4.5), cols: 4, sheet: 17 };
const HEROES = ['c199', 'elice'], OTHERS = ['vortecce', 'rt100', 'van', 'van2', 'van3'];
// lamps: metres from the centre line, metres above the road, radius, colour
const van = { rear: [[.9, 1.02, .13, 'r']], front: [[.73, .78, .14, 'w']], signal: [[.9, .83, .1, 'o']] };
const LAMPS = { c199: { rear: [[.64, .65, .16, 'r']] }, elice: { rear: [[.447, .61, .075, 'r']] }, vortecce: { rear: [[.46, .69, .09, 'r'], [.7, .69, .09, 'r']], front: [[.67, .61, .13, 'w']] }, rt100: { rear: [[.67, .675, .14, 'r']], front: [[.72, .635, .13, 'w']] }, van, van2: van, van3: van };
const ART = {};
const load = n => new Promise((ok, no) => { const i = new Image(); i.onload = () => { ART[n] = i; ok(); }; i.onerror = () => no(Error(n)); i.src = `cars/${n}.webp`; });
export const loadArt = () => Promise.all([...HEROES.flatMap(k => [`${k}_0`, `${k}_1`, `${k}_2`, `${k}_side`, `${k}_wheels`, `${k}_rim`]), ...OTHERS.flatMap(k => [`${k}_rear_0`, `${k}_front_0`, `${k}_rear_wheels`, `${k}_front_wheels`, `${k}_rim`])].map(load));
function frame(key, i, front) {
  const hero = HEROES.includes(key), F = hero ? HERO : TRAFFIC, sheet = `${hero ? key : key + (front ? '_front' : '_rear')}_${i / F.sheet | 0}`;
  return matFor(`${sheet}/${i}`, () => { const img = ART[sheet], n = i % F.sheet, w = img.width / F.cols, h = Math.round(w * F.h / F.w), c = make(w, h); c.getContext('2d').drawImage(img, n % F.cols * w, (n / F.cols | 0) * h, w, h, 0, 0, w, h); return c; });
}
export function warm(key, upload) { HERO.degs.forEach((_, i) => { upload(frame(key, i).map); upload(wheelMap(key, i)); }); } // have every angle ready before the run starts

// ---------- turning wheels ----------
// A wheel map says, for every point of the picture, which point of the wheel shows there. Turning that point about the hub turns the
// wheel, with the bodywork, the angle and the light still right. Top half: place on the wheel and brightness. Bottom half: how much rim and tread show.
const wheelMaps = {}, rims = {};
function wheelMap(key, i, front) {
  const hero = HEROES.includes(key), name = hero ? `${key}_wheels` : `${key}_${front ? 'front' : 'rear'}_wheels`, cols = hero ? 5 : 4, n = hero ? 25 : 17;
  return wheelMaps[`${name}/${i}`] ??= (() => { const img = ART[name], w = img.width / cols, h = img.height / Math.ceil(n / cols), c = make(w, h); c.getContext('2d').drawImage(img, i % cols * w, (i / cols | 0) * h, w, h, 0, 0, w, h); const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; })();
}
const rimTex = key => rims[key] ??= (() => { const i = ART[key + '_rim'], c = make(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); return tex(c); })();
const wheelMat = key => new THREE.ShaderMaterial({
  uniforms: { map: { value: null }, rim: { value: rimTex(key) }, spin: { value: 0 }, blur: { value: 0 } }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D map, rim; uniform float spin, blur; varying vec2 at;
    void main() {
      vec2 show = texture2D(map, vec2(at.x, at.y * .5)).rg; if (show.r + show.g < .02) discard;
      vec3 m = texture2D(map, vec2(at.x, .5 + at.y * .5)).rgb; vec2 p = m.rg * 2. - 1.; vec3 c = vec3(0.);
      for (int i = 0; i < 6; i++) { float a = spin - blur * float(i) / 6., s = sin(a), k = cos(a); c += texture2D(rim, vec2(p.x * k + p.y * s, p.y * k - p.x * s) * .5 + .5).rgb; }
      float block = smoothstep(-.3, .3, sin(10. * (atan(p.y, p.x) - spin))); // tread blocks catching the light
      gl_FragColor = vec4(c / 6. * m.b * 2. * show.r + vec3(.013, .0125, .012) * block * show.g, show.r);
      #include <colorspace_fragment>
    }` });

const JERSEY = ['#e8432e', '#1f7ae0', '#f2c21a', '#e052a0'], SKIN = ['#e3ad87', '#8d5a3a', '#c98f66'];
export function cyclist(i, frame, facing) { // 1.2 m wide, 2 m tall, 160 pixels per metre
  const c = make(192, 320), g = c.getContext('2d'), p = pen(g), j = JERSEY[i % 4], s = SKIN[i % 3], a = frame / 8 * 6.283, ly = Math.cos(a) * 17, sway = Math.sin(a) * 2.5; g.translate(96, 0);
  p.box(-5, 196, 10, 116, 5, '#1a1b1e'); if (facing) p.line('M0 120V210', '#f2f2ee', 9);
  for (const [sd, k] of [[-1, -ly], [1, ly]]) { p.line(`M${sd * 13} 172L${sd * 19} ${218 + k * .6}`, INK, 25).line(`M${sd * 13} 172L${sd * 19} ${218 + k * .6}`, '#24262b', 20).line(`M${sd * 19} ${222 + k * .6}L${sd * 14} ${266 + k}`, INK, 19).line(`M${sd * 19} ${222 + k * .6}L${sd * 14} ${266 + k}`, s, 14).box(sd * 14 - 9, 264 + k, 18, 13, 5, '#f5f5f5', INK, 3); }
  g.translate(sway, 0); for (const sd of [-1, 1]) p.line(`M${sd * 24} 84L${sd * 41} 118L${sd * 33} 146`, INK, 19).line(`M${sd * 24} 84L${sd * 41} 118`, j, 14).line(`M${sd * 41} 118L${sd * 33} 146`, s, 12); p.line('M-36 148H36', '#1a1b1e', 7);
  const t = 'M-30 82C-34 66 34 66 30 82L24 160C22 182 -22 182 -24 160Z'; p.fill(t, j).inside(t, () => p.fill('M-40 116H40V132H-40Z', '#fff')).line(t, INK, 5); if (!facing) p.box(-18, 140, 36, 20, 4, null, INK, 3).oval(0, 188, 7, 7, '#ff2a2a', INK, 3);
  p.oval(0, 50, 17, 21, s, INK, 4); if (facing) p.box(-15, 44, 30, 10, 5, '#111').line('M-6 62Q0 67 6 62', '#5b2a1c', 3); const h = 'M-23 46C-25 14 25 14 23 46Q0 38 -23 46Z'; p.fill(h, i % 2 ? '#fff' : j).line(h, INK, 4).line('M-9 24V38M9 24V38M0 22V38', INK, 3); return c;
}
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const soft = c => { const t = tex(c); t.premultiplyAlpha = true; return t; }; // smooth edges, with no dark or light rim
const mats = {}, matFor = (id, draw) => mats[id] ??= new THREE.MeshBasicMaterial({ map: soft(draw()), transparent: true, alphaTest: .02, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, toneMapped: false });
const glow = { r: '#ff2418', w: '#fff3c0', o: '#ff9410' }, glowTex = (() => { const c = make(64, 64), g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return tex(c); })();
const shadeTex = (() => { const c = make(256, 128), g = c.getContext('2d'); g.fillStyle = 'rgba(255,255,255,.085)'; for (let i = 0; i < 24; i++) { g.beginPath(); g.roundRect(12 + i * 1.7, 8 + i * 1.7, 232 - i * 3.4, 112 - i * 3.4, 26); g.fill(); } return tex(c); })();
const tyreMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#020305', transparent: true, opacity: .95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
const blobMat = new THREE.MeshBasicMaterial({ map: shadeTex, color: '#04050a', transparent: true, opacity: .86, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), unseen = new THREE.MeshBasicMaterial({ shadowSide: THREE.DoubleSide, colorWrite: false, depthWrite: false });
const SIZE = { c199: [4.43, 1.77, 1.3], elice: [3.73, 1.72, 1.1], vortecce: [4.56, 1.87, 1.2], rt100: [4.45, 1.92, 1.1], van: [4.85, 1.95, 1.8], bike: [1.6, .5, 1.6] };


// A standing picture: turn() picks the frame that suits the angle it is seen from.
export function makeSprite(key, hero = false, seed = 0) {
  const root = new THREE.Group(), card = new THREE.Group(), bike = key === 'bike', size = SIZE[bike ? 'bike' : key.startsWith('van') ? 'van' : key], F = hero ? HERO : TRAFFIC, w = bike ? 1.2 : F.w, h = bike ? 2 : F.h, geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2 - (bike ? .05 : F.foot), 0);
  const pic = new THREE.Mesh(geo); card.add(pic); root.add(card);
  const wheels = bike ? null : new THREE.Mesh(geo, wheelMat(key)); if (wheels) { wheels.position.z = .02; wheels.renderOrder = 1; card.add(wheels); }
  const ground = new THREE.Group(), blob = new THREE.Mesh(new THREE.PlaneGeometry(size[0] * 1.38, size[1] * 1.5).rotateX(-Math.PI / 2), blobMat); blob.position.y = .02; ground.add(blob); blob.renderOrder = -2;
  if (!bike) for (const u of [-.285, .27]) for (const z of [-.41, .41]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(.78, .5).rotateX(-Math.PI / 2), tyreMat); t.position.set(u * size[0], .025, z * size[1]); t.renderOrder = -1; ground.add(t); }
  for (const [l, hh, y] of bike ? [[1, 1.5, .8]] : key.startsWith('van') ? [[.95, 1.75, .9]] : [[.94, .78, .42], [.42, .4, 1]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(size[0] * l, hh, size[1] * (l < .9 ? .7 : .9)), unseen); m.position.y = y; m.castShadow = true; ground.add(m); } root.add(ground);
  const sets = {}, half = size[0] / 2; let now = -1, face = 0;
  const lights = f => sets[f] ??= (f ? ['front'] : ['rear', 'signal']).flatMap(n => (LAMPS[key]?.[n] || []).flatMap(([x, y, r, c]) => [1, -1].map(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 3.4, r * 3.4), new THREE.MeshBasicMaterial({ map: glowTex, color: glow[c], transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: !hero, toneMapped: false })); m.visible = false; m.renderOrder = 3; m.userData = { n, x: s * x, y }; card.add(m); return m; })));
  root.userData = {
    half, card, ground, far: F.far, eye: F.eye, tyre: bike ? 0 : half * .46, // tyre: how far past the bumper the near tyres touch the road
    turn(angle, front, crank = 0) { // angle: how far the car points right of our line of sight, in radians
      if (bike) { const f = Math.floor((crank / 6.283 % 1 + 1) % 1 * 8); pic.material = matFor(`b${seed % 12}/${f}/${+front}`, () => cyclist(seed, f, front)); return; }
      const d = angle * 57.3 / F.step + (F.degs.length - 1) / 2; if (now < 0 || face !== front || Math.abs(d - now) > .6) now = Math.max(0, Math.min(F.degs.length - 1, Math.round(d))); face = front; pic.material = frame(key, now, front); wheels.material.uniforms.map.value = wheelMap(key, now, front);
    },
    // Turn the wheels for so many metres of road. They are geared down five to one: at true speed a screen can't keep up, and wheels seem to stop or run backwards.
    roll(metres) { const u = wheels?.material.uniforms; if (!u) return; const a = metres / .325 / 5; u.spin.value = (u.spin.value + a) % 6.28318; u.blur.value = Math.min(.3, a * .6); },
    light({ brake, signal, flash, front }) { // the glow sits on the lamps wherever this angle has put them
      const t = performance.now(), a = F.degs[Math.max(0, now)] / 57.3, sn = Math.sin(a), cs = Math.cos(a);
      for (const f of [0, 1]) { if (!sets[f] && !(brake || signal || flash)) continue; if (f !== +!!front) { sets[f]?.forEach(m => m.visible = false); continue; }
        for (const m of lights(f)) { const { n, x, y } = m.userData; m.visible = n === 'signal' ? !!signal && t % 700 < 350 : f ? !!flash && t % 260 < 130 : !!brake; const k = F.far / (F.far + half - x * sn - half * cs); m.position.set((x * cs - half * sn) * k, F.eye + (y - F.eye) * k, .05); m.scale.set(cs, 1, 1); } }
    }
  };
  return root;
}
// Side-on picture for the menu.
export function makePortrait(key) {
  const w = 5.16, h = 1.8, geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2 - .02, 0);
  const root = new THREE.Group(), m = new THREE.Mesh(geo, matFor('side/' + key, () => { const i = ART[key + '_side'], c = make(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); return c; })), size = SIZE[key]; root.add(m);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(size[0] * 1.2, 2.3).rotateX(-Math.PI / 2), blobMat); blob.position.set(0, .04, -.3); root.add(blob); return root;
}
