// Steve and Varun Do America: Stunt Road. Driving, traffic, rules, controls and screens.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { makeSprite, makePortrait, loadArt, warm } from './art.js';
import { patch } from './patch.js';
import { engine, ENGINES, revs, wobble, smoke } from './rivals.js';
import { Road, buildWorld, dressRoad, rng, DS, EDGE } from './world.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, G = 9.81, MPH = 2.23694, LANE = 1.85;

// ---------- tuning ----------
const CARS = { // power is watts at the wheels, mu is tyre grip
  c199: { name: '199', who: 'Varun', half: 2.21, wide: .88, mass: 1400, power: 178000, launch: .58, mu: .98, brake: .95, spring: 95, damp: 11, fire: 3, wheelbase: 2.35 },
  elice: { name: 'Elicé', who: 'Steve', half: 1.86, wide: .86, mass: 830, power: 72000, launch: .55, mu: 1.03, brake: .95, spring: 130, damp: 12, fire: 2, wheelbase: 2.3 }
};
// The levels change help, traffic and the clock. The physics never changes.
const LEVELS = {
  easy: { name: 'Easy', assist: 1, calm: .2, auto: true, time: 1.75, gap: 330, wide: 160, cost: [3, 3] },
  normal: { name: 'Medium', assist: .75, calm: .17, auto: false, time: 1.28, gap: 255, wide: 145, cost: [4, 5] },
  hard: { name: 'Hard', assist: .35, calm: .12, auto: false, time: 1.06, gap: 205, wide: 125, cost: [5, 8] }
};
const GATES = 8;
// How the steering and camera feel. rate: how fast the wheel answers. slide: metres a second the car moves across the lane at once.
// calm and settle: how firmly the car straightens while steering and after letting go. span: thumb travel for full lock, in pixels.
const F = { rate: 14, slide: 1.5, calm: .8, settle: 2, span: 58, bend: 1.15, turn: .3, lean: 1.5, track: .5, aim: .36, fov: 30, base: 3, high: 1.62, back: 5.3, sway: .035, rush: .7, twist: true };

// ---------- boot ----------
let sel = { car: 'c199', dir: 'up', help: 'easy' }, best = {}, sound = true;
try { sel = { ...sel, ...JSON.parse(localStorage.stuntSel || '{}') }; best = JSON.parse(localStorage.stuntBest || '{}'); } catch { }
const save = () => { try { localStorage.stuntSel = JSON.stringify(sel); localStorage.stuntBest = JSON.stringify(best); } catch { } };
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .2, 9000), SUN = new THREE.Vector3(.45, .62, .64).normalize();
scene.fog = new THREE.Fog('#c3cdd0', 180, 5200);
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 p;uniform vec3 sun;void main(){vec3 d=normalize(p);float h=max(d.y,0.);vec3 c=mix(vec3(.62,.71,.74),vec3(.11,.31,.62),pow(h,.55));float s=max(dot(d,sun),0.);c+=vec3(1.,.8,.5)*(pow(s,600.)*6.+pow(s,9.)*.16);float w=sin(d.x*9.+d.z*4.)*sin(d.z*13.-d.x*3.)*.5+.5;c=mix(c,vec3(.95),smoothstep(.72,1.,w)*smoothstep(.08,.25,h)*.28);if(d.y<0.)c=mix(c,vec3(.33,.29,.2),min(1.,-d.y*6.));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
const sky = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 20), skyMat); sky.frustumCulled = false; scene.add(sky);
{ const e = new THREE.Scene(), m = skyMat.clone(); m.toneMapped = false; e.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), m)); scene.environment = new THREE.PMREMGenerator(renderer).fromScene(e, .01).texture; scene.environmentIntensity = .75; }
const sunLight = new THREE.DirectionalLight('#ffe9c8', 3.1); sunLight.castShadow = true; sunLight.shadow.mapSize.set(1024, 1024); Object.assign(sunLight.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 160 }); sunLight.shadow.bias = -.0006; sunLight.shadow.normalBias = .04; scene.add(sunLight, sunLight.target);

let ratio = Math.min(devicePixelRatio || 1, 2);
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const get = f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r.json(); });
let roads, world, run = null, mode = 'menu', zoom = 0;
const puffs = smoke(scene), garage = {}; // meshes are reused between runs
function mesh(key, i = 0) {
  const pool = garage[key] ??= []; let m = pool.find(o => !o.visible);
  if (!m) { m = key.startsWith('menu') ? makePortrait(key.slice(5)) : makeSprite(key, key in CARS, pool.length); pool.push(m); scene.add(m); }
  m.visible = true; return m;
}

async function start(old) {
  try {
    const [d, t, b] = await Promise.all([get('road.json'), get('terrain.json'), get('backdrop.json'), loadArt()]);
    roads = { down: new Road(d, false), up: new Road(d, true) }; world = buildWorld(scene, d, t, b);
    for (const k in roads) { const r = roads[k]; r.gates = Array.from({ length: GATES + 1 }, (_, i) => r.s0 + 30 + (r.s1 - r.s0 - 30) * i / GATES); r.dress = dressRoad(r, r.gates); r.dress.visible = false; scene.add(r.dress); r.par = parTimes(r); }
    document.fonts?.load('900 40px Overpass').catch(() => { });
    if (old?.sel) sel = old.sel;
    $('load').hidden = true; showMenu();
    if (old?.run) { newRun(old.run); pause(); }
    requestAnimationFrame(frame);
  } catch (e) { console.error(e); $('load').textContent = 'The road did not load. Check your connection and open the page again.'; }
}
// A tidy, legal reference drive sets the clock for every section.
function parTimes(r) {
  const n = r.n, v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(18.5, Math.sqrt(.45 * G / Math.max(1e-4, Math.abs(r.k[i]))));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 3 * DS)); for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 2.2 * DS));
  return Array.from({ length: GATES }, (_, g) => { let t = 0; for (let s = r.gates[g]; s < r.gates[g + 1]; s += DS) t += DS / Math.max(4, v[s / DS | 0]); return t; });
}

// ---------- a run ----------
function newRun(from) {
  clearRun(); const road = roads[sel.dir], L = LEVELS[sel.help], car = CARS[sel.car], gate = from?.gate ?? 0;
  roads.up.dress.visible = sel.dir === 'up'; roads.down.dress.visible = sel.dir === 'down';
  run = {
    road, L, car, gate, time: from?.time ?? 0, handicap: from?.handicap ?? 0, points: from?.points ?? 0, crossings: from?.crossings ?? 0, clean: 0, mult: 1, clock: road.par[gate] * L.time + (gate ? 4 : 6), count: 3.2, over: null, cars: [], plan: [], shield: 0,
    p: { s: road.gates[gate] - 7, d: LANE, psi: 0, v: 0, st: 0, ax: 0, ay: 0, slip: 0, y: 0, vy: 0, pitch: 0, roll: 0, spin: 0, gear: 1, rpm: 900, load: 1, gas: 0 }, mesh: mesh(sel.car), yellow: 0, seed: (Math.random() * 1e9) | 0
  };
  run.next = run.seed % FAST.length; warm(sel.car, t => renderer.initTexture(t));
  run.p.y = road.at(road.y, run.p.s); const R = run.rand = rng(run.seed);
  // deal the traffic: every kind turns up, in a shuffled order
  let bag = []; for (let s = run.p.s + 190; s < road.s1 - 190; s += L.gap * (.8 + R() * .4)) { if (!bag.length) bag = ['bike', 'wide', 'van', 'on', 'pass', 'bike', 'pair', 'wide', 'on', 'pass'].map(k => [R(), k]).sort((a, b) => a[0] - b[0]).map(a => a[1]); run.plan.push({ s, kind: bag.pop() }); }
  if (!gate && run.plan.length > 3) { run.plan[0].kind = 'bike'; run.plan[1].kind = 'van'; run.plan[2].kind = 'wide'; run.plan[3].kind = 'pass'; }
  mode = 'drive'; for (const id of ['menu', 'over']) $(id).hidden = true; $('hud').hidden = false; $('gas').hidden = !!L.auto; $('brake').style.right = L.auto ? '18px' : ''; $('wait').hidden = true; say(''); camReady = false; audio.on();
}
function clearRun() { puffs.clear(); for (const k in garage) for (const m of garage[k]) m.visible = false; run = null; }
function addCar(key, o) { const c = { key, s: 0, d: LANE, v: 10, dir: 1, half: key === 'bike' ? .9 : 2.35, wide: key === 'bike' ? .3 : key.startsWith('van') ? .96 : .94, spin: 0, crank: 0, ...o }; c.mesh = mesh(key); run.cars.push(c); return c; }
function removeCar(c) { c.mesh.visible = false; run.cars.splice(run.cars.indexOf(c), 1); }
const VANS = ['van', 'van2', 'van3'], FAST = [['vortecce', 'Vorteccè'], ['rt100', 'RT/100']];

function spawn(kind) {
  const { road, p, rand: R } = run, up = sel.dir === 'up', f = FAST[(kind === 'pass' || kind === 'wide' ? run.next++ : 0) % FAST.length], ahead = p.s + 175, busy = run.cars.some(c => (c.role === 'pass' && !(c.state === 2 && c.s - p.s > 110)) || c.role === 'wide');
  if (kind === 'bike' || kind === 'pair') for (let i = 0; i < (kind === 'pair' ? 2 : 1); i++) addCar('bike', { role: 'bike', s: ahead + i * 7, d: 2.8, v: up ? 3.6 : 7.5 });
  if (kind === 'van') { if (run.cars.some(c => c.role === 'van')) return; addCar(VANS[R() * 3 | 0], { role: 'van', s: ahead, v: up ? 9 : 9.5, base: up ? 9 : 9.5, calm: 0 }); }
  if (kind === 'on') { addCar(VANS[R() * 3 | 0], { role: 'on', dir: -1, s: p.s + 260, d: -1.95, v: 13 }); if (R() < .5) addCar('bike', { role: 'bikeOn', dir: -1, s: p.s + 225, d: -3.45, v: up ? 8 : 4 }); }
  if (kind === 'wide' && !busy) { const v = addCar(VANS[R() * 3 | 0], { role: 'on', dir: -1, s: p.s + 262, d: -2.3, v: 9.5 }); addCar(f[0], { role: 'wide', name: f[1], dir: -1, s: p.s + 277, d: -1.95, v: 12, van: v, state: 0 }); }
  if (kind === 'pass' && !busy) addCar(f[0], { role: 'pass', name: f[1], s: Math.max(4, p.s - 75), d: LANE, v: p.v + 9, state: 0, t: 0 });
}

const input = { steer: 0, gas: 0, brake: 0, keys: {} };
let msg = 0;
function say(text, sub = '', cls = '', secs = 2) { const e = $('say'); if (!text) { e.className = ''; return; } e.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); } e.className = 'on ' + cls; msg = secs; }
function penalty(title, clock, handicap) { const r = run; r.clock -= clock; r.handicap += handicap; r.clean = 0; r.mult = 1; r.crossings++; say(title, `${clock} seconds off the clock, ${handicap} added at the finish`, 'bad', 2.4); audio.buzz(); }
function reward(title, pts) { run.points += pts * run.mult; say(title, `+${pts * run.mult} points`, 'good', 1.7); audio.ding(1.2); }

function drive(dt) { // the player's car
  const { p, road, car, L } = run, held = run.count > 0 || run.over;
  let gas = held ? 0 : input.gas, brake = run.over ? .8 : run.count > 0 ? 1 : input.brake, k = road.at(road.k, p.s), grade = road.at(road.grade, p.s);
  if (L.auto && !held) { // easy: gas by itself, slows for bends and for whatever is directly in front
    let want = 20; for (let a = 0; a < 70; a += 5) want = Math.min(want, Math.sqrt(.5 * car.mu * G / Math.max(1e-4, Math.abs(road.at(road.k, p.s + a))) + 2 * 3.2 * a));
    for (const c of run.cars) if (c.dir > 0 && c.role === 'van' && Math.abs(c.d - p.d) < 1.7) { const gap = c.s - c.half - p.s - car.half; if (gap > -2) want = Math.min(want, Math.max(0, c.v + (gap - 11) * .45)); }
    gas = input.brake ? 0 : clamp((want - p.v) * .5 + grade * 2.2 + .12, 0, 1); if (p.v > want + .8 && !input.brake) brake = clamp((p.v - want) * .28, 0, .8);
  }
  p.st += clamp(input.steer - p.st, -dt * F.rate, dt * F.rate);
  const off = Math.abs(p.d) + car.wide * .5 > EDGE + .25, surf = off ? .62 : 1, bump = p.vy;
  p.load = clamp(1 + (p.v * p.v * road.at(road.kv, p.s) + (p.lift || 0)) / G, .35, 1.6); const grip = car.mu * G * surf * p.load;
  // forward forces: engine, brakes, slope, air, rolling. Uphill steals pull and shortens stops; downhill does the opposite.
  const pull = gas * Math.min(car.launch * G * surf, car.power / (car.mass * Math.max(p.v, 3))), stop = brake * Math.min(car.brake * G * p.load * surf, grip), coast = gas < .05 ? .55 : 0;
  let ax = pull - G * grade - .00042 * p.v * p.v - (p.v > .3 ? .14 + coast + (off ? 1.6 : 0) : 0) - (p.v > .15 ? stop : 0);
  // sideways: a chosen curvature, limited by what the tyres have left after braking or accelerating
  const reachK = Math.min(.065, 1.15 * car.mu * G / Math.max(9, p.v * p.v)); let want = L.assist * k / Math.max(.4, 1 - p.d * k) + p.st * reachK - Math.sin(p.psi) * L.calm * (Math.abs(p.st) < .06 ? F.settle : F.calm);
  const used = clamp((stop + pull) / (car.mu * G), 0, .95), side = grip * Math.sqrt(1 - used * used * .8), tilt = -G * road.at(road.bank, p.s); let ay = p.v * p.v * want; const need = ay - tilt; p.slip = Math.max(0, Math.abs(need) - side); ay = clamp(need, -side, side) + tilt; if (p.slip > .2) ax -= Math.min(2.5, p.slip * .35);
  if (p.v < .15 && brake > .2) { p.v = 0; ax = 0; }
  p.v = Math.max(0, p.v + ax * dt); const yaw = p.v > .4 ? ay / p.v : 0, ds = p.v * Math.cos(p.psi) / Math.max(.3, 1 - p.d * k);
  p.psi += (yaw - k * ds) * dt; if (Math.abs(p.psi) > .9) p.psi *= .97; p.s = Math.min(p.s + ds * dt, road.len - 12); p.d += (p.v * Math.sin(p.psi) + p.st * F.slide * clamp(p.v / 12, 0, 1)) * dt; p.ax = mix(p.ax, ax + G * grade, 1 - Math.exp(-dt * 9)); p.ay = mix(p.ay, ay, 1 - Math.exp(-dt * 9)); p.brk = brake > .05; p.yaw = yaw;
  // rail on the drop side, bank on the hill side
  const lim = 5.25 - car.wide; if (Math.abs(p.d) > lim) { p.d = Math.sign(p.d) * lim; if (Math.sign(p.psi) === Math.sign(p.d)) p.psi *= -.25; p.v *= 1 - dt * 1.6; if (!run.scrape) { run.scrape = 1; run.clean = 0; run.mult = 1; audio.thump(.5); } } else run.scrape = 0;
  // body on springs over the surveyed surface
  const target = road.at(road.y, p.s) + road.at(road.bank, p.s) * p.d, tv = grade * ds, acc = (target - p.y) * car.spring + (tv - p.vy) * car.damp; p.vy += acc * dt; p.y += p.vy * dt; if (Math.abs(p.y - target) > .16) p.y = target + Math.sign(p.y - target) * .16; p.lift = clamp(acc - p.v * p.v * road.at(road.kv, p.s), -5, 5) * .5;
  p.pitch = mix(p.pitch, clamp(p.ax * .0065, -.06, .05), 1 - Math.exp(-dt * 8)); p.roll = mix(p.roll, clamp(p.ay * .006, -.055, .055), 1 - Math.exp(-dt * 7)); p.spin += p.v * dt / .325;
  const top = [0, 14, 22, 31, 40, 52]; if (p.v > top[p.gear] && p.gear < 5) p.gear++; else if (p.gear > 1 && p.v < top[p.gear - 1] * .72) p.gear--; p.rpm = mix(p.rpm, 1100 + 5600 * clamp(p.v / top[p.gear], 0, 1) + gas * 350, 1 - Math.exp(-dt * 10)); p.gas = gas;
}

function traffic(dt) {
  const { p, road, L, car, cars } = run, up = sel.dir === 'up'; let following = null;
  while (run.plan.length && run.plan[0].s < p.s + 150) spawn(run.plan.shift().kind);
  for (const c of cars.slice()) {
    const gap = c.s - p.s, slow = Math.sqrt(.32 * G / Math.max(.002, Math.abs(road.at(road.k, c.s + c.dir * 8)))); let v = c.v, d = c.d; c.brk = false;
    if (c.role === 'bike' || c.role === 'bikeOn') { v = c.base ??= c.v; d = (c.role === 'bike' ? sel.help === 'easy' ? 2.8 : 2.7 : -3.35) + Math.sin(c.s * .21) * .1; if (c.role === 'bike' && !c.said && gap < 75 && gap > 0) { c.said = 1; if ((run.hints = (run.hints || 0) + 1) < 4) say('Cyclist ahead', 'Slide left a little to give room', '', 2.2); } if (c.role === 'bike' && !c.met && p.s - car.half > c.s + 1) { c.met = 1; const room = (c.d - c.wide) - (p.d + car.wide); if (room >= .5) reward('Nice wide pass!', 100); else { run.points += 25; say('Close! Give bikes more room', '', '', 1.5); } } }
    if (c.role === 'van') {
      v = Math.min(c.base, slow * .8); const behind = gap - c.half - car.half;
      if (c.state === 2) { d = 4.75; v = gap < -12 ? c.v : Math.max(0, c.v - 3.2 * dt * 60 * .02); c.brk = true; if (Math.abs(c.d - 4.75) < .4) v = 0; if (!c.paid && gap < -5) { c.paid = 1; reward('Patience pays off!', 250); } }
      else {
        if (behind > 0 && behind < 32 && run.count <= 0) { following = c; if (behind > 4 && p.d > .5) c.calm += dt; } if (c.calm > 5) { c.state = 1; following = c; let ok = 1; for (let a = 12; a < 40; a += 6) if (!road.turnout[(c.s + a) / DS | 0]) ok = 0; c.look = (c.look || 0) + dt; if (ok || c.look > 9) { c.state = 2; following = null; say('The minivan is pulling over', 'Go ahead, stay in your lane', 'good', 2.6); } }
        if (gap < -1 && !c.paid) { c.paid = 1; penalty('Illegal pass!', L.cost[0] * 2, L.cost[1] * 2); }
      }
      if (v < c.v - .3) c.brk = true;
    }
    if (c.role === 'on') v = Math.min(c.base ??= c.v, slow);
    if (ENGINES[c.key]) { if (c.role === 'wide') c.t = (c.t || 0) + dt; c.st = c.was === c.state ? (c.st || 0) + dt : 0; c.was = c.state; }
    if (c.role === 'wide') {
      const lead = c.van && cars.includes(c.van) ? c.van : null;
      if (c.state === 0) { v = lead ? lead.v : 14; if (gap < L.wide) { c.state = 1; c.flash = 1; say(`${c.name} is over the line!`, 'Keep right and slow down', 'bad', 2.2); audio.horn(); } }
      if (c.state === 1) { d = .3; v = 19; if ((lead && c.s < lead.s - 6.5) || gap < 32) c.state = 2; }
      if (c.state === 2) { d = -1.95; v = Math.min(18, slow); if (lead && Math.abs(lead.s - c.s) < 6) lead.base = Math.min(lead.base, 4); }
      if (gap < -5 && !c.paid) { c.paid = 1; if (p.d > 0) reward('Nice save!', 150); }
    }
    if (c.role === 'pass') {
      c.t += dt; c.flash = c.state === 0;
      if (c.state === 0) { const want = -11 - car.half; v = clamp(p.v + (want - gap) * .9, 0, 34); d = clamp(p.d, 1.2, 2.2) + Math.sin(c.t * 3) * .12; if (!c.said && gap > -32) { c.said = 1; c.key === 'rt100' ? say('RT/100 wants to pass', 'You can hear why. Hold your line', '', 2.6) : say('Look out, it\'s the Vorteccè', 'The driver is all over the road. Hold your line', '', 2.6); audio.horn(); } const clear = !cars.some(o => o.dir < 0 && o.s > p.s - 8 && o.s < p.s + 170); if (gap > -17 && (c.tail = (c.tail || 0) + dt) > 1.8 && clear) c.state = 1; }
      if (c.state === 1) { d = -1.95; v = Math.max(p.v + 9, 17); const front = Math.max(p.s, ...cars.filter(o => o.role === 'van' && o.state !== 2 && Math.abs(o.s - p.s) < 45).map(o => o.s)); if (c.d > -1.2 && gap > -7) v = p.v; if (c.s > front + 9) { c.state = 2; if (p.d - car.wide > -.12) reward('You held your line!', 150); } }
      if (c.state === 2) { d = LANE; v = c.key === 'vortecce' ? c.st < 4 ? p.v + 5 : 24 : 29; }
    }
    if (c.key === 'vortecce') { const [off, tail] = wobble(c), side = c.dir > 0 ? 1 : -1; d += off; c.fish = tail * side; if (Math.abs(tail) > .15 && Math.sin(c.t * 9) > .3) c.brk = true; }
    c.v += clamp(v - c.v, -8 * dt, (c.role === 'pass' || c.role === 'wide' ? 9 : 3) * dt); if (c.role === 'van' && c.state === 2 && v === 0) c.v = Math.max(0, c.v - 4 * dt);
    const od = c.d; c.d += clamp(d - c.d, -1, 1) * Math.min(1, dt * (c.role === 'wide' || c.role === 'pass' ? 3.4 : 1.6)); c.yaw = clamp((c.d - od) / dt / Math.max(4, c.v), -.3, .3) * c.dir; c.s += c.v * c.dir * dt; c.spin += c.v * dt / .33; c.crank += dt * (up ? 6.5 : c.dir > 0 ? 3 : 6.5);
    if (gap < -110 || gap > 420 || c.s < 4 || c.s > road.len - 14) { removeCar(c); continue; }
    // contact
    if (run.shield <= 0 && !run.over && Math.abs(c.s - p.s) < c.half + car.half - .2 && Math.abs(c.d - p.d) < c.wide + car.wide - .07) {
      if (c.role.startsWith('bike')) { jail(c); return; }
      p.v = Math.min(p.v * .25, c.dir > 0 ? c.v * .6 : 2); run.shield = 3.2; p.d = Math.max(p.d, LANE); p.psi = 0; audio.thump(1); penalty('Crash!', L.cost[0] * 2, L.cost[1] * 2); if (c.role !== 'van') { c.d = c.dir > 0 ? c.d : -2; if (c.role === 'pass' || c.role === 'wide') c.state = 2; } else p.s = Math.min(p.s, c.s - c.half - car.half - 3);
    }
  }
  $('wait').hidden = !following; if (following) $('wait').querySelector('i').style.width = Math.min(100, following.calm / 5 * 100) + '%';
}

function step(dt) {
  const r = run, { p, road, car, L } = r;
  if (r.count > 0) { const a = Math.ceil(r.count); r.count -= dt; if (a !== Math.ceil(r.count)) audio.ding(r.count <= 0 ? 1.6 : .8); if (r.count > 0) say(r.count > 3 ? 'Ready' : String(Math.ceil(r.count)), '', '', .3); else say('Go!', '', 'good', .8); }
  drive(dt); if (r.over) { r.over.t -= dt; if (r.over.t <= 0) r.over.done(); return traffic2(dt); }
  if (r.count > 0) return; r.time += dt; r.clock -= dt; r.shield -= dt; traffic(dt); if (r.over) return;
  // the double yellow
  if (p.d - car.wide < -.14 && r.shield <= 0) { if (r.yellow <= 0) { r.yellow = 2.6; penalty('You crossed the yellow!', ...L.cost); } r.yellow -= dt; } else r.yellow = Math.min(r.yellow, .0);
  // smooth driving earns points faster
  const calm = Math.abs(p.ay) < 6.5 && p.slip < .4 && Math.abs(p.d - LANE) < 1.25 && p.v > 6; if (calm) r.clean += dt; else if (p.slip > 1.2) r.clean = Math.max(0, r.clean - dt * 6); r.mult = 1 + Math.min(4, r.clean / 9 | 0); if (p.d - car.wide > -.14) r.points += p.v * dt * .5 * r.mult;
  if (p.s >= road.gates[r.gate + 1]) {
    r.gate++;
    if (r.gate === GATES) { r.over = { t: 2.2, done: finish }; say('Finish!', '', 'good', 2); audio.ding(1.6); }
    else { const add = road.par[r.gate] * L.time; r.clock = Math.min(r.clock, 15) + add; r.points += 200; say(`Checkpoint ${r.gate} of ${GATES - 1}`, `+${Math.round(add)} seconds`, 'good', 1.8); audio.ding(1.3); }
  } else if (r.clock <= 0) { r.clock = 0; r.over = { t: 1.6, done: () => failed('time') }; say('Out of time', '', 'bad', 2); audio.buzz(); }
}
function traffic2(dt) { for (const c of run.cars) { c.s += c.v * c.dir * dt * (c.down ? 0 : 1); c.spin += c.v * dt / .33; } }
function jail(c) { const r = run; c.v = 0; c.down = 1; r.p.v *= .3; r.over = { t: 1.8, done: () => failed('jail') }; say('You hit a cyclist!', 'They are OK. You are in trouble.', 'bad', 3); audio.thump(1); audio.siren(); }

// ---------- screens ----------
const fmt = t => `${t / 60 | 0}:${(t % 60).toFixed(1).padStart(4, '0')}`;
function button(text, cls, fn) { const b = document.createElement('button'); b.className = cls; b.textContent = text; b.onclick = fn; return b; }
function card(html, ...buttons) { mode = 'card'; $('over').hidden = false; $('card').innerHTML = html; $('card').append(...buttons); $('hud').hidden = true; audio.quiet(); }
function mugshot(steve) {
  const skin = steve ? '#e9b793' : '#a8714a', hair = steve ? '#5b4230' : '#17120f';
  return `<svg viewBox="0 0 400 220" role="img" aria-label="${steve ? 'Steve' : 'Varun'} behind bars"><rect width="400" height="220" fill="#8f9a9c"/><path d="M0 40h400M0 90h400M0 140h400M60 0v40M160 0v40M280 0v40M110 40v50M220 40v50M330 40v50M60 90v50M170 90v50M290 90v50" stroke="#7a8587" stroke-width="3"/><path d="M110 220q8-62 90-62t90 62z" fill="#f28c1b"/><rect x="182" y="132" width="36" height="36" rx="10" fill="${skin}"/><ellipse cx="200" cy="98" rx="42" ry="50" fill="${skin}"/><circle cx="158" cy="102" r="9" fill="${skin}"/><circle cx="242" cy="102" r="9" fill="${skin}"/>
${steve ? `<path d="M156 92q-6-54 44-54t44 50q-10-26-34-28-34 0-54 32z" fill="${hair}"/><path d="M176 122q12-10 24-2 12-8 24 2-12 6-24 2-12 4-24-2z" fill="${hair}"/>` : `<path d="M158 104q0 50 42 50t42-50q-6 18-20 16-22-6-44 0-14 2-20-16z" fill="${hair}"/><path d="M150 100q-10-20 4-38-2-18 18-20 10-16 30-8 20-8 30 8 20 2 18 22 12 18 0 36-4-20-18-26-14 8-28-2-16 12-34 4-14 8-20 24z" fill="${hair}"/>`}
<circle cx="184" cy="96" r="5" fill="#111"/><circle cx="216" cy="96" r="5" fill="#111"/><path d="M174 82q10-2 18 4M226 82q-10-2-18 4" stroke="${hair}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M186 137q14-9 28 0" stroke="#5b2a1c" stroke-width="4" fill="none" stroke-linecap="round"/><g fill="#33383b">${[18, 78, 138, 252, 312, 372].map(x => `<rect x="${x}" width="13" height="220"/>`).join('')}<rect y="14" width="400" height="13"/><rect y="198" width="400" height="13"/></g><circle cx="146" cy="176" r="15" fill="${skin}"/><circle cx="257" cy="176" r="15" fill="${skin}"/></svg>`;
}
function failed(why) {
  const r = run, steve = sel.car === 'elice', again = { gate: r.gate, time: r.time, handicap: r.handicap + 30, points: Math.floor(r.points / 2), crossings: r.crossings };
  card(why === 'jail' ? `<h2>Go to jail!</h2>${mugshot(steve)}<p>The cyclist is fine. ${steve ? 'Steve' : 'Varun'} is not going anywhere for a while.</p>` : `<h2>Out of time</h2><p>You got ${r.gate ? 'past checkpoint ' + r.gate : 'close to the first checkpoint'} with ${Math.floor(r.points).toLocaleString()} points.</p>`,
    button(why === 'jail' ? 'Post bail (+30 seconds)' : 'Keep going (+30 seconds)', 'go', () => newRun(again)), button('Start over', 'alt', () => newRun()), button('Menu', 'alt', showMenu));
}
function finish() { // no penalties at all wins the embroidered patch
  const r = run, good = !r.handicap, { who, name } = r.car, total = r.time + r.handicap, par = r.road.par.reduce((a, b) => a + b, 0), key = `${sel.car}-${sel.dir}-${sel.help}`, old = best[key], stars = total < par * 1.12 ? 3 : total < par * 1.35 ? 2 : 1, record = !old || total < old.time;
  if (record) best[key] = { time: total, points: Math.floor(r.points) }; save();
  card(`<h2>${good ? 'Clean run' : ['', 'You made it', 'Smooth driving', 'Canyon legend'][stars]}, ${who}!</h2>${good ? '<div id="patch"></div>' : ''}<svg viewBox="0 0 300 74" style="max-height:${good ? 44 : 80}px" role="img" aria-label="${stars} of 3 stars">${[0, 1, 2].map(i => `<path transform="translate(${60 + i * 90} 37)" d="M0-33 10-11 34-9 16 8 21 32 0 19-21 32-16 8-34-9-10-11z" fill="${i < stars ? '#f7b500' : '#ddd2b8'}"/>`).join('')}</svg>
<table>${good ? '' : `<tr><td>Driving time</td><td>${fmt(r.time)}</td></tr><tr><td>Handicap (${r.crossings} ${r.crossings === 1 ? 'penalty' : 'penalties'})</td><td>+${r.handicap}</td></tr>`}<tr><td>Final time</td><td>${fmt(total)}</td></tr><tr><td>Points</td><td>${Math.floor(r.points).toLocaleString()}</td></tr></table><p>${record ? 'New best time for this car and direction.' : 'Best so far: ' + fmt(old.time) + '.'}${good ? '' : ` Finish with no penalties to win the ${name} patch.`}</p>`,
    button('Drive again', 'go', () => newRun()), button(sel.dir === 'up' ? 'Now drive it downhill' : 'Now drive it uphill', 'alt', () => { sel.dir = sel.dir === 'up' ? 'down' : 'up'; save(); newRun(); }), button('Menu', 'alt', showMenu));
  if (good) award();
}
function award() { const c = patch(sel.car, CARS[sel.car], sel.dir); $('patch').append(c); audio.ding(1.5); }
function pause() { if (mode !== 'drive' || run?.over) return; card('<h2>Paused</h2>', button('Keep driving', 'go', () => { $('over').hidden = true; $('hud').hidden = false; mode = 'drive'; audio.on(); }), button('Start over', 'alt', () => newRun()), button('Menu', 'alt', showMenu)); }
let show = null;
function showMenu() {
  clearRun(); mode = 'menu'; $('over').hidden = $('hud').hidden = true; $('menu').hidden = false; roads.up.dress.visible = roads.down.dress.visible = false;
  for (const [id, k] of [['pCar', 'car'], ['pDir', 'dir'], ['pHelp', 'help']]) for (const b of $(id).children) { b.setAttribute('aria-pressed', sel[k] === b.dataset.v); b.onclick = () => { sel[k] = b.dataset.v; save(); showMenu(); }; }
  const b = best[`${sel.car}-${sel.dir}-${sel.help}`]; $('best').textContent = b ? `Best time ${fmt(b.time)}, ${b.points.toLocaleString()} points` : `${(6402 / 1609.34).toFixed(1)} miles, 1,323 feet ${sel.dir === 'up' ? 'up' : 'down'}. No time set yet.`;
  show = mesh('menu ' + sel.car); audio.quiet();
}
$('start').onclick = () => newRun();  $('pause').onclick = pause; $('snd').onclick = () => { sound = !sound; $('snd').style.opacity = sound ? 1 : .45; audio.on(); }; $('map').onclick = () => { zoom = (zoom + 1) % 3; };
document.addEventListener('visibilitychange', () => document.hidden && pause());

// ---------- controls ----------
{
  const zone = $('steer'), knob = $('knob'); let id = null, x0 = 0; const set = v => { input.touch = v; knob.style.transform = `translateX(${v * 78}px)`; };
  zone.addEventListener('pointerdown', e => { id = e.pointerId; x0 = e.clientX; zone.setPointerCapture(id); set(0); e.preventDefault(); });
  zone.addEventListener('pointermove', e => { if (e.pointerId === id) set(clamp((e.clientX - x0) / F.span, -1, 1)); }); for (const n of ['pointerup', 'pointercancel']) zone.addEventListener(n, e => { if (e.pointerId === id) { id = null; set(0); } });
  for (const k of ['gas', 'brake']) { const b = $(k), f = on => e => { input['t' + k] = on; b.classList.toggle('on', !!on); e.preventDefault(); }; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); f(1)(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, f(0)); }
  addEventListener('contextmenu', e => e.preventDefault()); addEventListener('blur', () => { input.keys = {}; });
  addEventListener('keydown', e => { input.keys[e.code] = 1; if (/Arrow|Space/.test(e.code) && mode === 'drive') e.preventDefault(); if (e.code === 'Escape' || e.code === 'KeyP') mode === 'card' && $('card').querySelector('h2')?.textContent === 'Paused' ? $('card').querySelector('.go').click() : pause(); }); addEventListener('keyup', e => { delete input.keys[e.code]; });
}
function readInput() {
  const k = input.keys; let s = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), t = input.touch || 0, gas = k.ArrowUp || k.KeyW || input.tgas ? 1 : 0, brake = k.ArrowDown || k.KeyS || k.Space || input.tbrake ? 1 : 0;
  try { const g = [...navigator.getGamepads()].find(Boolean); if (g) { if (Math.abs(g.axes[0]) > .08) t = g.axes[0]; gas = Math.max(gas, g.buttons[7]?.value || g.buttons[0]?.value || 0); brake = Math.max(brake, g.buttons[6]?.value || g.buttons[1]?.value || 0); } } catch { }
  t = Math.sign(t) * Math.abs(t) ** F.bend; input.steer = clamp(s * (F.twist ? .9 : .75) + t, -1, 1); input.gas = gas; input.brake = brake;
}

// ---------- sound, all made on the fly ----------
const audio = (() => {
  let c, out, squeal, voices = {}, o1, o2, eg, lp, wind, sq, wl; const tone = (f, t, type = 'sine', g = .16, to = f) => { if (!c || !sound) return; const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, c.currentTime); o.frequency.exponentialRampToValueAtTime(to, c.currentTime + t); a.gain.setValueAtTime(g, c.currentTime); a.gain.exponentialRampToValueAtTime(.001, c.currentTime + t); o.connect(a).connect(out); o.start(); o.stop(c.currentTime + t); };
  function init() {
    c = new (window.AudioContext || window.webkitAudioContext)(); out = c.createGain(); out.gain.value = .8; const soft = c.createDynamicsCompressor(); soft.threshold.value = -14; soft.ratio.value = 6; out.connect(soft).connect(c.destination); for (const k in ENGINES) voices[k] = engine(c, out, ENGINES[k]); lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; eg = c.createGain(); eg.gain.value = 0; o1 = c.createOscillator(); o2 = c.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; const g2 = c.createGain(); g2.gain.value = .45; o1.connect(lp); o2.connect(g2).connect(lp); lp.connect(eg).connect(out); o1.start(); o2.start();
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const noise = (type, f, q) => { const n = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); n.buffer = b; n.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = 0; n.connect(l).connect(g).connect(out); n.start(); return [g, l]; }; [wind, wl] = noise('lowpass', 420, .4);[sq] = noise('bandpass', 1050, 7);[squeal] = noise('bandpass', 1500, 11);
  }
  return {
    on() { try { if (!c) init(); c.resume(); } catch { c = null; } }, quiet() { if (c) { for (const g of [eg, wind, sq, squeal]) g.gain.setTargetAtTime(0, c.currentTime, .08); for (const k in voices) voices[k].set(1500, 0, 99, 0, false); } },
    rivals(cars, p) { if (!c) return; let slide = 0; for (const k in voices) { const q = cars.filter(o => o.key === k).sort((a, b) => Math.abs(a.s - p.s) - Math.abs(b.s - p.s))[0]; if (!q) { voices[k].set(1500, 0, 99, 0, false); continue; } const gap = q.s - p.s, far = Math.hypot(gap, q.d - p.d), [rpm, gas] = revs(q); voices[k].set(rpm, gas, far, -Math.sign(gap) * Math.min(1, Math.abs(gap) / 4) * (q.v * q.dir - p.v), sound); if (k === 'vortecce') slide = Math.max(0, Math.abs(q.fish || 0) - .1) * 1.6 / (1 + (far / 14) ** 2); } squeal.gain.setTargetAtTime(sound ? slide : 0, c.currentTime, .05); },
    drive(p, car) { if (!c) return; const t = c.currentTime, on = sound ? 1 : 0, f = p.rpm / 60 * car.fire; o1.frequency.setTargetAtTime(f / 2, t, .03); o2.frequency.setTargetAtTime(f / 4 * (car.fire === 3 ? 1.003 : 2.005), t, .03); lp.frequency.setTargetAtTime(260 + f * 2.2 + p.gas * 700, t, .05); eg.gain.setTargetAtTime(on * (.05 + p.gas * .075), t, .05); wind.gain.setTargetAtTime(on * clamp(p.v / 34, 0, 1) * .3, t, .1); wl.frequency.setTargetAtTime(280 + p.v * 26, t, .1); sq.gain.setTargetAtTime(on * clamp(p.slip * .1, 0, .22), t, .05); },
    ding: k => { tone(660 * k, .16, 'triangle', .2); setTimeout(() => tone(990 * k, .28, 'triangle', .2), 90); }, buzz: () => tone(170, .45, 'sawtooth', .13, 95), thump: g => tone(120, .3, 'square', .28 * g, 34), horn: () => { for (const f of [392, 494]) tone(f, .5, 'sawtooth', .06); }, siren: () => { for (let i = 0; i < 4; i++) setTimeout(() => tone(i % 2 ? 640 : 900, .42, 'triangle', .16, i % 2 ? 900 : 640), i * 420); }
  };
})();

// ---------- picture ----------
const A = new THREE.Vector3(), B = new THREE.Vector3(), camPos = new THREE.Vector3(), camAim = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YZX'); let camReady = false;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Stand a drawing on the road at the bumper nearest the camera, facing us, with its shadow lying on the road.
function stand(m, road, s, d, o = {}) {
  const u = m.userData, near = s - u.half, h = road.at(road.h, s) + (o.yaw || 0), bank = Math.abs(d) < EDGE ? road.at(road.bank, s) : 0;
  road.pos(s, d, A); u.ground.position.copy(A); eul.set(-Math.atan(bank), -h - (o.turn || 0), Math.atan(road.at(road.grade, s))); u.ground.quaternion.setFromEuler(eul);
  road.pos(near, d, A); u.card.position.copy(A); const dx = A.x - camera.position.x, dz = A.z - camera.position.z;
  // the picture was taken from one distance; nudge it so the near tyres touch the road from this distance too
  const ahead = Math.cos(h) * dx + Math.sin(h) * dz, across = -Math.sin(h) * dx + Math.cos(h) * dz, high = camera.position.y - A.y + ahead * road.at(road.grade, s) + across * bank, away = Math.hypot(dx, dz);
  u.card.position.y += (o.lift || 0) + (u.tyre ? clamp(u.tyre * (high / (away + u.tyre) - u.eye / (u.far + u.tyre)), -.15, .3) : 0);
  u.card.rotation.set(0, Math.atan2(-dx, -dz), Math.atan(bank) + (o.roll || 0), 'YXZ'); u.card.scale.y = 1 + (o.squat || 0); u.turn(wrap(h - Math.atan2(dz, dx)) + (o.turn || 0), !!o.front, o.crank);
}
function draw(dt) {
  const r = run, { p, road } = r, tall = innerHeight > innerWidth, fast = clamp(p.v / 32, 0, 1);
  // the camera always follows behind, along the road, so it never ends up inside a hillside
  const across = k => LANE + (p.d - LANE) * k; road.pos(p.s - F.back - fast * (F.rush ? .3 : 1.1), F.twist ? across(F.track) : p.d * F.track - Math.sin(p.psi) * 3, A); A.y = Math.max(A.y + F.high, p.y + F.high - .4 - road.at(road.grade, p.s) * 4); if (!calmMotion && mode !== 'card') for (const c of r.cars) if (c.key === 'rt100' && c.role === 'pass') A.y += Math.sin(performance.now() * .09) * .022 / (1 + ((c.s - p.s) / 7) ** 2); if (F.rush) A.y += Math.sin(p.s * 1.9) * .012 * fast + Math.sin(p.s * 4.3) * .008 * fast; road.pos(p.s + 9, F.twist ? across(F.aim) : p.d * F.aim + .1, B); B.y += .95;
  if (!camReady) { camPos.copy(A); camAim.copy(B); camReady = true; } const k = 1 - Math.exp(-dt * 11); camPos.x = mix(camPos.x, A.x, k); camPos.z = mix(camPos.z, A.z, k); camPos.y = mix(camPos.y, A.y, 1 - Math.exp(-dt * 16)); camAim.lerp(B, 1 - Math.exp(-dt * 9)); if (p.v > 15) camPos.addScaledVector(B.subVectors(A, camPos), .35);
  camera.position.copy(camPos); camera.lookAt(camAim); camera.rotateZ(-p.roll * .35 - p.st * F.sway); const fov = (tall ? 70 : 56) + F.base + fast * F.fov; if (Math.abs(camera.fov - fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const drift = p.slip > .5 ? clamp(p.slip * .03, 0, .2) * Math.sign(p.ay) : 0;
  stand(r.mesh, road, p.s, p.d, { yaw: p.psi, turn: (r.swing = mix(r.swing || 0, p.st, 1 - Math.exp(-dt * 16))) * F.turn + drift * (F.twist ? 1.6 : 1), swing: F.twist ? 1 : 0, lift: p.y - road.at(road.y, p.s) - road.at(road.bank, p.s) * p.d, roll: p.roll * F.lean + (F.twist ? r.swing * .025 : 0), squat: -p.pitch * .4 }); if (mode !== 'card') r.mesh.userData.roll(p.v * dt); r.mesh.userData.light({ brake: p.brk }); r.mesh.visible = r.shield <= 0 || r.shield > 3 || performance.now() % 240 < 170;
  for (const c of r.cars) { const front = c.dir < 0; stand(c.mesh, road, c.s, c.d, { yaw: (c.yaw || 0) * c.dir + (c.fish || 0), front, crank: c.crank, roll: c.down ? -1.35 : 0, lift: c.down ? .2 : 0 }); if (mode !== 'card') c.mesh.userData.roll(c.v * dt); c.mesh.userData.light({ brake: c.brk, signal: c.role === 'van' && c.state >= 1, flash: c.flash, front }); }
  for (const c of r.cars) if (c.key === 'vortecce' && mode !== 'card') { // dust from the verge, smoke from the tyres
    const off = Math.abs(c.d) + c.wide > EDGE; c.puff = (c.puff || 0) + dt * (off ? 26 : Math.abs(c.fish || 0) > .14 ? 15 : 0); while (c.puff > 1) { c.puff -= 1; road.pos(c.s - c.dir * (c.half + .15), c.d + (off ? Math.sign(c.d) : Math.random() < .5 ? -1 : 1) * .75, B); puffs.puff(B, off); }
  } puffs.update(dt);
  streaks(dt, p); road.pos(p.s, p.d, A); light(A); if (mode !== 'card') { audio.drive(p, r.car); audio.rivals(r.cars, p); } hud();
}
// Thin lines rushing out from the vanishing point, only at speed.
const lines = Array.from({ length: 34 }, (_, i) => ({ a: i * 2.399, t: (i * .37) % 1, k: .6 + (i % 5) * .15 })), calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function streaks(dt, p) {
  const c = $('lines'), W = innerWidth, H = innerHeight; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d'); g.clearRect(0, 0, W, H); const k = calmMotion ? 0 : F.rush * clamp((p.v - 11) / 13, 0, 1); if (!k) return;
  const x0 = W / 2, y0 = H * .42, R = Math.hypot(W, H) / 2; g.lineCap = 'round';
  for (const l of lines) { l.t += dt * p.v * .06 * l.k; if (l.t > 1) { l.t -= 1; l.a += 1.7; } const far = .5 + l.t * .65, e = far + .05 + .1 * l.t, x = Math.cos(l.a), y = Math.sin(l.a); g.strokeStyle = `rgba(255,255,255,${.34 * k * Math.sin(l.t * Math.PI)})`; g.lineWidth = 1 + l.t * 2; g.beginPath(); g.moveTo(x0 + x * R * far, y0 + y * R * far); g.lineTo(x0 + x * R * e, y0 + y * R * e); g.stroke(); }
}
function light(at) { sunLight.target.position.copy(at); sunLight.position.copy(at).addScaledVector(SUN, 80); sky.position.copy(camera.position); }
const last = {}; const put = (id, v) => { if (last[id] !== v) { last[id] = v; return true; } };
function hud() {
  const r = run, { p, road } = r, mph = Math.round(p.v * MPH), g = Math.round(road.at(road.grade, p.s) * 100), pts = Math.floor(r.points), ck = r.clock.toFixed(1);
  if (put('v', mph)) $('speed').firstChild.data = mph; if (put('g', g)) $('grade').textContent = g > 0 ? `Climbing ${g}%` : g < 0 ? `Descending ${-g}%` : 'Level'; if (put('p', pts)) $('pts').firstChild.data = pts.toLocaleString() + ' points '; if (put('m', r.mult)) $('mult').textContent = r.mult > 1 ? `×${r.mult} smooth` : '';
  if (put('c', ck)) { $('clock').children[0].textContent = ck; $('clock').className = r.clock < 8 ? 'low' : ''; } const t = r.gate === GATES - 1 ? 'to the finish' : `to checkpoint ${r.gate + 1}`; if (put('t', t)) $('clock').children[1].textContent = t;
  if (put('h', r.car.who)) $('score').textContent = `${r.car.who} in the ${r.car.name}`;
  if (put('map', (p.s / 3 | 0) + '/' + zoom + r.cars.length)) drawMap();
}
function drawMap() {
  const r = run, { p, road } = r, g = $('map').getContext('2d'), W = 224, sc = [.62, .3, 0][zoom]; g.clearRect(0, 0, W, W); g.save();
  let X, Y; const h = road.at(road.h, p.s); road.pos(p.s, 0, A);
  if (sc) { const c = Math.cos(-h - Math.PI / 2), s = Math.sin(-h - Math.PI / 2); X = (x, z) => W / 2 + ((x - A.x) * c - (z - A.z) * s) * sc; Y = (x, z) => W * .74 + ((x - A.x) * s + (z - A.z) * c) * sc; }
  else { const b = road.box ??= [Math.min(...road.x), Math.max(...road.x), Math.min(...road.z), Math.max(...road.z)], f = 190 / Math.max(b[1] - b[0], b[3] - b[2]); X = x => W / 2 + (x - (b[0] + b[1]) / 2) * f; Y = (x, z) => W / 2 + (z - (b[2] + b[3]) / 2) * f; }
  const i0 = sc ? Math.max(0, p.s / DS - 90 / sc / 2 | 0) : 0, i1 = sc ? Math.min(road.n, p.s / DS + 190 / sc / 2 | 0) : road.n; g.lineJoin = g.lineCap = 'round';
  for (const [w, c] of [[sc ? 15 : 7, '#000'], [sc ? 9 : 4, '#fffaf0']]) { g.beginPath(); for (let i = i0; i < i1; i += 3) g[i === i0 ? 'moveTo' : 'lineTo'](X(road.x[i], road.z[i]), Y(road.x[i], road.z[i])); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
  const dot = (s, d, c, R) => { road.pos(s, d, B); g.beginPath(); g.arc(X(B.x, B.z), Y(B.x, B.z), R, 0, 7); g.fillStyle = c; g.fill(); }; for (const s of road.gates.slice(1)) if (s > p.s) dot(s, 0, '#f7b500', 8); if (sc) for (const c of r.cars) dot(c.s, 0, c.role.startsWith('bike') ? '#4db4ff' : '#e5322d', 6);
  dot(p.s, 0, '#111', 11); dot(p.s, 0, '#2fd07a', 8); g.restore();
}
function drawMenu(t) { // the car parked side-on in the turnout, like Varun's photo
  const road = roads.down, h = road.at(road.h, MENU_S), tall = innerHeight > innerWidth, small = innerHeight <= 520, far = tall ? 10.5 : 8.6; road.pos(MENU_S, MENU_D, A); show.position.copy(A); show.position.y += .07; show.rotation.set(0, Math.atan2(Math.sin(h), -Math.cos(h)), -Math.atan(road.at(road.grade, MENU_S)), 'YXZ'); const y = A.y;
  road.pos(MENU_S + Math.sin(t * .3) * .7, MENU_D - far, B); camera.position.set(B.x, y + 1.35, B.z); camera.lookAt(A.x, y + (tall ? -1.6 : .75), A.z); if (!tall) camera.rotateY(small ? -.37 : .3); camera.fov = tall ? 56 : small ? 40 : 44; camera.updateProjectionMatrix(); light(A);
}
let MENU_S = 5000, MENU_D = 2.7, then = 0, bank = 0, slowN = 0, frames = 0, tick = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - then) / 1000 || .016); then = now;
  if (mode === 'drive') { readInput(); bank += dt; while (bank > 1 / 120) { bank -= 1 / 120; if (mode === 'drive') step(1 / 120); } if (msg > 0 && (msg -= dt) <= 0) say(''); }
  if (run) draw(dt); else if (show) drawMenu(now / 1000);
  world.update(camera.position); renderer.render(scene, camera);
  // drop the resolution a notch on slower phones
  frames++; tick += dt; if (tick > 1.5) { const f = frames / tick; frames = tick = 0; slowN = f < 42 && mode === 'drive' ? slowN + 1 : 0; if (slowN >= 2 && ratio > 1) { ratio = Math.max(1, ratio - .35); slowN = 0; resize(); if (ratio === 1) sunLight.shadow.mapSize.set(512, 512); } }
}
window.stunt = { add: (k, o) => addCar(k, o), get run() { return run; }, step, input, newRun, roads: () => roads, sel, finish, menu(s, d) { MENU_S = s; MENU_D = d; }, render(t = .016) { draw(t); world.update(camera.position); renderer.render(scene, camera); }, stop() { mode = 'test'; }, info: () => renderer.info.render };
window.claude?.hot?.snapshot(() => ({ sel, run: run && !run.over && mode === 'drive' ? { gate: run.gate, time: run.time, handicap: run.handicap, points: run.points, crossings: run.crossings } : null }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
