// Stunt Road itself: geometry built from surveyed data (road.json, terrain.json, backdrop.json).
// road.json has one record per 2 m, from Saddle Peak (top) to Mulholland (bottom):
// [x, height, z, crossfall, reachLeft, 5 ground heights left, reachRight, 5 ground heights right]
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

export const DS = 2, EDGE = 3.9, FIRST = 24, LAST = 3225; // FIRST and LAST: the stations where Stunt Road begins and ends
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
export function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function smooth(a, r, times = 2) { let s = a; for (let k = 0; k < times; k++) { const o = new Float32Array(s.length); for (let i = 0; i < s.length; i++) { let t = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(s.length - 1, i + r); j++) { t += s[j]; n++; } o[i] = t / n; } s = o; } return s; }

// The road as seen by someone driving it. s is metres travelled, d is metres right of the centre line.
export class Road {
  constructor(data, up) {
    const D = up ? data.slice().reverse() : data, n = this.n = D.length, f = () => new Float32Array(n);
    this.up = up; this.len = (n - 1) * DS; this.x = f(); this.y = f(); this.z = f(); this.bank = f();
    D.forEach((r, i) => { this.x[i] = r[0]; this.y[i] = r[1]; this.z[i] = r[2]; this.bank[i] = up ? -r[3] : r[3]; });
    const h = f(), g = f(); let prev = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let t = Math.atan2(this.z[b] - this.z[a], this.x[b] - this.x[a]);
      while (t - prev > Math.PI) t -= Math.PI * 2; while (t - prev < -Math.PI) t += Math.PI * 2; h[i] = prev = t;
    }
    this.h = smooth(h, 1); const ys = smooth(this.y, 2), k = f(), v = f();
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); g[i] = (ys[b] - ys[a]) / ((b - a) * DS); k[i] = (this.h[b] - this.h[a]) / ((b - a) * DS); }
    this.grade = g; this.k = smooth(k, 2); // k > 0 bends right
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2); v[i] = (g[b] - g[a]) / ((b - a) * DS); }
    this.kv = v;
    this.s0 = (up ? n - 1 - LAST : FIRST) * DS; this.s1 = (up ? n - 1 - FIRST : LAST) * DS;
    const side = up ? 4 : 10; // ground on the driver's right
    this.drop = Float32Array.from(D, r => r[side + 3]);
    this.turnout = Uint8Array.from(D, (r, i) => Math.abs(this.k[i]) < .014 && !railed(r, side));
  }
  at(a, s) { const t = clamp(s / DS, 0, this.n - 1.001), i = t | 0; return a[i] + (a[i + 1] - a[i]) * (t - i); }
  pos(s, d, out) {
    const h = this.at(this.h, s);
    return out.set(this.at(this.x, s) - Math.sin(h) * d, this.at(this.y, s) + this.at(this.bank, s) * clamp(d, -EDGE, EDGE), this.at(this.z, s) + Math.cos(h) * d);
  }
}
const railed = (r, o) => r[o + 3] < -4.2 || r[o + 2] < -2.6; // a real drop beyond the shoulder

// Collects coloured parts and bakes them into one mesh, to keep draw calls low on phones.
class Baker {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    const c = new THREE.Color(color), a = g.attributes.position.array, b = g.attributes.normal.array;
    for (let i = 0; i < a.length; i += 3) {
      this.p.push(a[i], a[i + 1], a[i + 2]); this.n.push(b[i], b[i + 1], b[i + 2]); this.c.push(c.r, c.g, c.b);
    }
    return this;
  }
  tube(a, b, r, color, seg = 8) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(new THREE.CylinderGeometry(r, r, l, seg), color, A.add(B).multiplyScalar(.5).toArray(), [e.x, e.y, e.z]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
  mesh(opt = {}) {
    const m = new THREE.Mesh(this.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .1, ...opt }));
    m.castShadow = true; return m;
  }
}
function canvasTexture(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// Leaf cards: do not flip the normal on back faces, so a bush is lit as one round shape.
const lightBothFaces = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, '')); };
function buildGeometry(P, C, I, U) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals(); return g;
}
export function sign(kind, text) {
  const t = canvasTexture(256, 256, (g, w) => {
    g.translate(128, 128); g.save(); g.rotate(Math.PI / 4); g.fillStyle = '#111'; g.fillRect(-88, -88, 176, 176); g.fillStyle = '#f7b500'; g.fillRect(-82, -82, 164, 164); g.restore();
    g.strokeStyle = g.fillStyle = '#111'; g.lineWidth = 17; g.lineJoin = 'round';
    if (text) { g.font = '900 40px Overpass, Arial'; g.textAlign = 'center'; text.split('\n').forEach((l, i, a) => g.fillText(l, 0, (i - (a.length - 1) / 2) * 42 + 14)); }
    else { if (kind < 0) g.scale(-1, 1); g.beginPath(); g.moveTo(-22, 62); g.lineTo(-22, 8); g.quadraticCurveTo(-22, -22, 8, -22); g.lineTo(26, -22); g.stroke(); g.beginPath(); g.moveTo(20, -52); g.lineTo(62, -22); g.lineTo(20, 8); g.fill(); }
  }, false);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, side: THREE.DoubleSide, roughness: .7 })); return m;
}

export function buildWorld(scene, data, terrain, backdrop) {
  const n = data.length, R = rng(7), down = new Road(data, false), group = new THREE.Group(); scene.add(group);
  const v = new THREE.Vector3(), col = new THREE.Color();
  const ROCK = [new THREE.Color('#b8895a'), new THREE.Color('#d0a878'), new THREE.Color('#9d7550')], BRUSH = [new THREE.Color('#4a5230'), new THREE.Color('#5d6138'), new THREE.Color('#7f7747')], DIRT = new THREE.Color('#ab9470');
  const noise = (x, z) => (Math.sin(x * .031 + Math.sin(z * .023) * 2) + Math.sin(z * .041 + Math.sin(x * .017) * 3) + Math.sin((x + z) * .11) * .5 + Math.sin(x * .23 - z * .19) * .4) / 2.9;
  const ground = (slope, x, z, dirt = 0) => { // colour from steepness
    const w = noise(x, z), r = clamp((slope - .75 + w * .25) * 2.6, 0, 1);
    col.copy(BRUSH[0]).lerp(BRUSH[w > 0 ? 2 : 1], Math.abs(w)); const rock = ROCK[(Math.abs(x * .13 + z * .21) | 0) % 3];
    return col.lerp(rock, r).lerp(DIRT, dirt);
  };
  const grain = canvasTexture(256, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let i = 0; i < im.data.length; i += 4) { const k = 178 + R() * 77; im.data[i] = im.data[i + 1] = im.data[i + 2] = k; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); g.globalAlpha = .09; for (let i = 0; i < 240; i++) { g.fillStyle = i % 2 ? '#fff' : '#555'; g.beginPath(); g.ellipse(R() * w, R() * h, 2 + R() * 11, 2 + R() * 7, R() * 3, 0, 7); g.fill(); } });
  const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 1, side: THREE.DoubleSide });

  // --- pavement: patched grey asphalt, double yellow, white edge lines
  const PX = 512, asphalt = canvasTexture(PX, PX, (g, w, h) => {
    g.fillStyle = '#77756f'; g.fillRect(0, 0, w, h); const im = g.getImageData(0, 0, w, h); for (let i = 0; i < im.data.length; i += 4) { const k = (R() - .5) * 46; for (let c = 0; c < 3; c++) im.data[i + c] += k; } g.putImageData(im, 0, 0);
    const X = m => (m / EDGE + 1) / 2 * w; g.globalAlpha = .1; g.fillStyle = '#1b1b1b'; for (const c of [-2.6, -1.1, 1.1, 2.6]) g.fillRect(X(c - .28), 0, X(.56) - X(0), h);
    g.globalAlpha = .4; g.strokeStyle = '#3a3936'; g.lineWidth = 2; for (let i = 0; i < 7; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 7; j++) g.lineTo(x += (R() - .5) * 50, y += R() * 34); g.stroke(); }
    g.globalAlpha = .95; g.fillStyle = '#e9ab10'; for (const c of [-.19, .07]) g.fillRect(X(c), 0, X(.12) - X(0), h); g.fillStyle = '#ecebe4'; for (const c of [-3.62, 3.5]) g.fillRect(X(c), 0, X(.12) - X(0), h);
  });
  const roadMat = new THREE.MeshStandardMaterial({ map: asphalt, vertexColors: true, roughness: .93, side: THREE.DoubleSide });
  const reach = (r, sd, j) => { const o = sd ? 10 : 4, e = r[o], O = [5.6, 7.5, 10.5, 14.5, 19][j]; return e > 5.6 ? 5.6 + (O - 5.6) * (e - 5.6) / 13.4 : O * e / 19; };
  const CH = 60, bushGeo = cards => { // chaparral: a few leafy cards crossed around a stem
    const P = [], N = [], U = [], I = [];
    for (let c = 0; c < cards; c++) {
      const a = c * Math.PI / cards + .2, w = 1.15, ca = Math.cos(a), sa = Math.sin(a), b = P.length / 3;
      for (const [u, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { P.push(u * w * ca, y * 1.85 - .3, u * w * sa); N.push(u * ca * .5, .55 + y * .5, u * sa * .5); U.push((u + 1) / 2, y); }
      I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }
    const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(I); return g;
  }, bushNear = bushGeo(4), bushFar = bushGeo(2);
  const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = .75 + .4 * Math.abs(Math.sin(p.getX(i) * 4.1 + p.getY(i) * 5.7 + p.getZ(i) * 3.3)); p.setXYZ(i, p.getX(i) * k * 1.2, p.getY(i) * k * .8, p.getZ(i) * k); } g.computeVertexNormals(); return g; })();
  const leaves = canvasTexture(256, 256, (g, w, h) => {
    const blobs = Array.from({ length: 11 }, (_, i) => [w * (.25 + .5 * R()), h * (.3 + .4 * R()), w * (.12 + .09 * R())]); blobs.push([w * .5, h * .6, w * .27]);
    g.strokeStyle = '#4a4238'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(w / 2 + (R() - .5) * 20, h); g.lineTo(w * (.2 + .6 * R()), h * .5); g.stroke(); }
    for (let pass = 0; pass < 3; pass++) for (const [x, y, r] of blobs) for (let i = 0; i < 150; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * r * (1.12 - pass * .13), X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d * .95, lit = clamp(1 - (Y / h) * .75 + (R() - .5) * .34 + pass * .08 - .04, .3, 1), k = 250 * lit | 0;
      g.fillStyle = `rgb(${k},${k},${k * .88 | 0})`; g.beginPath(); g.ellipse(X, Y, 2.2 + R() * 3.4, 1.3 + R() * 1.7, R() * 3.14, 0, 7); g.fill();
    }
  }, false);
  const bushMat = new THREE.MeshStandardMaterial({ map: leaves, alphaTest: .42, side: THREE.DoubleSide, roughness: 1, onBeforeCompile: lightBothFaces }), rockMat = new THREE.MeshStandardMaterial({ roughness: .95, flatShading: true }), railMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .4, side: THREE.DoubleSide });

  // --- landscape grid (12 m), dropped out of sight under the detailed roadside strips
  const [G, gx, gz, nx, nz] = terrain[0], H = terrain.slice(1), low = H.map(r => r.slice()), near = H.map(r => new Float32Array(r.length).fill(99));
  for (let i = 0; i < n; i++) {
    const r = data[i], c0 = Math.floor((r[0] - gx) / G), r0 = Math.floor((r[2] - gz) / G), min = r[1] + Math.min(0, ...r.slice(5, 10), ...r.slice(11, 16)) - 3;
    for (let a = -2; a <= 3; a++) for (let b = -2; b <= 3; b++) { const y = r0 + a, x = c0 + b; if (!H[y] || H[y][x] == null) continue; const d = Math.hypot(gx + x * G - r[0], gz + y * G - r[2]); if (d < near[y][x]) near[y][x] = d; if (d < 13) low[y][x] = Math.min(low[y][x], min); }
  }
  for (let y = 0; y < nz; y++) for (let x = 0; x < nx; x++) if (near[y][x] >= 13 && near[y][x] < 21) low[y][x] = Math.min(low[y][x], H[y][x] - 2);
  const height = (x, z) => { const a = clamp((x - gx) / G, 0, nx - 1.01), b = clamp((z - gz) / G, 0, nz - 1.01), i = a | 0, j = b | 0; return mix(mix(H[j][i], H[j][i + 1], a - i), mix(H[j + 1][i], H[j + 1][i + 1], a - i), b - j); };
  const T = 28;
  for (let j0 = 0; j0 < nz - 1; j0 += T) for (let i0 = 0; i0 < nx - 1; i0 += T) {
    const P = [], C = [], U = [], I = [], w = Math.min(T, nx - 1 - i0), h = Math.min(T, nz - 1 - j0);
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      const a = i0 + i, b = j0 + j, x = gx + a * G, z = gz + b * G; P.push(x, low[b][a], z); U.push(x / 9, z / 9);
      const sl = Math.hypot(H[b][Math.min(nx - 1, a + 1)] - H[b][Math.max(0, a - 1)], H[Math.min(nz - 1, b + 1)][a] - H[Math.max(0, b - 1)][a]) / (2 * G), c = ground(sl, x, z); C.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + w + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const m = new THREE.Mesh(buildGeometry(P, C, I, U), landMat); m.receiveShadow = true; group.add(m);
  }
  { // the rest of the Santa Monica Mountains, and the Pacific
    const [g, x0, z0, w, h] = backdrop[0], B = backdrop.slice(1), P = [], C = [], U = [], I = [], x1 = gx + nx * G, z1 = gz + nz * G, sea = new THREE.Color('#5b8aa3');
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + i * g, z = z0 + j * g, y = B[j][i], inside = x > gx + 60 && x < x1 - 60 && z > gz + 60 && z < z1 - 60; P.push(x, y - (inside ? 60 : 5), z); U.push(x / 60, z / 60); const sl = Math.hypot((B[j][i + 1] ?? y) - y, (B[j + 1]?.[i] ?? y) - y) / g, c = y < 2 ? sea : ground(sl * 1.6, x, z); C.push(c.r, c.g, c.b); }
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + w; I.push(a, b, a + 1, a + 1, b, b + 1); }
    group.add(new THREE.Mesh(buildGeometry(P, C, I, U), landMat));
  }

  // --- the road, chunk by chunk, with everything that stands beside it
  const lod = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  for (let c = 0; c < n - 1; c += CH) {
    const end = Math.min(n - 1, c + CH), P = [], C = [], U = [], I = [], SP = [], SC = [], SU = [], SI = [], rail = new Baker(), bush = [], rock = [];
    for (let i = c; i <= end; i++) {
      const r = data[i], s = i * DS, hd = down.h[i], sx = -Math.sin(hd), cz = Math.cos(hd), b = (i - c) * 3, shade = .86 + .12 * Math.sin(i * .031) * Math.sin(i * .011 + 2) + (i % 97 < 9 ? -.13 : 0);
      for (const d of [-EDGE, 0, EDGE]) { P.push(r[0] + sx * d, r[1] + r[3] * d, r[2] + cz * d); U.push((d / EDGE + 1) / 2, s / 7.8); C.push(shade, shade, shade); }
      if (i < end) for (const k of [0, 1]) I.push(b + k, b + k + 1, b + k + 3, b + k + 3, b + k + 1, b + k + 4);
      for (const sd of [0, 1]) {
        const g = sd ? 1 : -1, o = sd ? 10 : 4, pts = [[EDGE - .05, r[3] * g * EDGE - .02]]; for (let j = 0; j < 5; j++) pts.push([reach(r, sd, j), r[o + 1 + j]]); pts.push([pts[5][0] + 1, pts[5][1] - 7]);
        const base = SP.length / 3;
        pts.forEach(([d, y], j) => { const x = r[0] + sx * d * g, z = r[2] + cz * d * g, a = pts[Math.max(0, j - 1)], f = pts[Math.min(5, j + 1)], sl = Math.abs((f[1] - a[1]) / (f[0] - a[0] || 1)); SP.push(x, r[1] + y, z); SU.push(s / 9, d / 9); const k = ground(sl * 1.15, x, z, j < 2 ? .85 : j === 2 ? .3 : 0); SC.push(k.r, k.g, k.b); });
        if (i < end) for (let j = 0; j < 6; j++) { const a = base + j, f = a + 14; SI.push(a, a + 1, f, f, a + 1, f + 1); }
        // guard rail where the ground really falls away
        if (i < end && railed(r, o) && railed(data[Math.min(n - 1, i + 3)], o) && i > 6 && i < n - 8) {
          const p0 = down.pos(s, 5.35 * g, new THREE.Vector3()), p1 = down.pos(s + DS, 5.35 * g, new THREE.Vector3()); p0.y = r[1] + r[o + 1]; p1.y = data[i + 1][1] + data[i + 1][o + 1];
          for (const [y0, y1, k, l] of [[.42, .53, '#8d9296', .05], [.53, .6, '#c9cdd0', 0], [.6, .71, '#a3a8ac', .05]]) { const a = p0.toArray(), f = p1.toArray(), quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([a[0], a[1] + y0, a[2], f[0], f[1] + y0, f[2], a[0], a[1] + y1, a[2], a[0], a[1] + y1, a[2], f[0], f[1] + y0, f[2], f[0], f[1] + y1, f[2]], 3)); quad.computeVertexNormals(); rail.add(quad, k); }
          if (i % 2 === 0) rail.add(new THREE.BoxGeometry(.13, .95, .13), '#6d5742', [p0.x + sx * .12 * g, p0.y + .25, p0.z + cz * .12 * g]);
          if (!railed(data[Math.max(0, i - 1)], o)) for (let k = 0; k < 6; k++) rail.add(new THREE.BoxGeometry(.06, .13, .5), k % 2 ? '#f2b400' : '#151515', [p0.x, p0.y + .3 + k * .13, p0.z], [0, -hd + Math.PI / 2, 0]);
        } else if (i % 24 === 5 && r[o + 2] < -.4) { down.pos(s, 5.1 * g, v); rail.add(new THREE.BoxGeometry(.03, 1.1, .1), '#f5f5f0', [v.x, r[1] + r[o + 1] + .55, v.z], [0, -hd + Math.PI / 2, 0]); }
        // planting
        for (let t = 0; t < 5; t++) {
          const far = R(), d = t < 1 ? 6.6 + R() * 5 : t < 3 ? 9 + far * 20 : 20 + far * far * 110; v.set(r[0] + sx * d * g + (R() - .5) * 2, 0, r[2] + cz * d * g + (R() - .5) * 2);
          if (d > 9) { let ok = true; for (let k = 0; k < n; k += 6) if (Math.abs(k - i) > 8) { const D = data[k]; if (Math.hypot(D[0] - v.x, D[2] - v.z) < 10) { ok = false; break; } } if (!ok) continue; }
          let y, sl = 0; const lim = reach(r, sd, 4);
          if (d < lim) { let j = 0; while (j < 4 && reach(r, sd, j) < d) j++; const a = j ? reach(r, sd, j - 1) : EDGE, f = reach(r, sd, j), ya = j ? r[o + j] : 0, yb = r[o + 1 + j]; y = r[1] + mix(ya, yb, clamp((d - a) / (f - a), 0, 1)); sl = Math.abs(yb - ya) / (f - a); } else y = height(v.x, v.z);
          if (sl > 1.3 && R() < .75) continue;
          const size = d < 9 ? .3 + R() * .5 : .8 + R() * 1.5 + (d > 30 ? 1.4 : 0) + (R() < .05 ? 1.8 : 0); if (d - size < 5.7) continue;
          bush.push([v.x, y - .15 * size, v.z, size, R()]);
        }
        if (R() < .07) { const d = 6.7 + R() * 5, sz = .25 + R() * R() * 1.1; if (d < reach(r, sd, 3)) { down.pos(s, d * g, v); let j = 0; while (j < 3 && reach(r, sd, j) < d) j++; rock.push([v.x, r[1] + r[o + 1 + j], v.z, sz, R()]); } }
      }
    }
    // extra ring so chunks meet without a crack
    const rm = new THREE.Mesh(buildGeometry(P, C, I, U), roadMat), sm = new THREE.Mesh(buildGeometry(SP, SC, SI, SU), landMat); rm.receiveShadow = sm.receiveShadow = true; group.add(rm, sm);
    if (rail.p.length) { const m = new THREE.Mesh(rail.geometry(), railMat); m.castShadow = true; group.add(m); }
    for (const [list, geo, mat, tint] of [[bush, bushNear, bushMat, t => t < .5 ? col.set('#59683a').lerp(BRUSH[0], t) : t < .82 ? col.set('#7d8656') : col.set('#a8925a')], [rock, rockGeo, rockMat, t => col.copy(ROCK[1]).lerp(ROCK[2], t)]]) {
      if (!list.length) continue; const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, s, t], i) => { e.set(0, t * 40, 0); m4.compose(v.set(x, y, z), q.setFromEuler(e), sc.set(s * 1.25, s, s * 1.25)); im.setMatrixAt(i, m4); im.setColorAt(i, tint(t)); });
      im.computeBoundingSphere(); im.castShadow = true; group.add(im); let far = null;
      if (list === bush) { far = new THREE.InstancedMesh(bushFar, mat, 1); far.instanceMatrix = im.instanceMatrix; far.instanceColor = im.instanceColor; far.count = list.length; far.boundingSphere = im.boundingSphere; group.add(far); }
      lod.push({ near: im, far, c: im.boundingSphere.center, r: im.boundingSphere.radius });
    }
  }
  // Speed cues: reflective dots down the centre and grass tufts along both edges, close enough to rush past.
  const rush = new THREE.Group(); group.add(rush); {
    const tuft = (() => { const P = [], C = [], I = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, x = Math.cos(a) * .1, z = Math.sin(a) * .1, b = P.length / 3, h = .2 + (i % 4) * .07; P.push(x - .025, 0, z, x + .025, 0, z, x * 2.6, h, z * 2.6); C.push(.45, .42, .25, .45, .42, .25, 1, .9, .6); I.push(b, b + 1, b + 2); } return buildGeometry(P, C, I); })(), tm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: '#b7a66c' }), dot = new THREE.BoxGeometry(.1, .03, .1), dm = new THREE.MeshBasicMaterial({ color: '#ffd23c' });
    for (let c = 0; c < n - 1; c += CH) {
      const T = [], D = []; for (let i = c; i < Math.min(n - 1, c + CH); i++) { for (let j = 0; j < 8; j++) { const g = R() < .5 ? 1 : -1, d = 3.98 + R() * R() * 1.5; down.pos(i * DS + R() * DS, d * g, v); const r = data[i], o = g > 0 ? 11 : 5; T.push([v.x, r[1] + mix(r[3] * g * EDGE, r[o], clamp((d - EDGE) / 1.7, 0, 1)) - .02, v.z, .45 + R() * .6, R() * 6]); } if (i % 4 === 0) { down.pos(i * DS, 0, v); D.push([v.x, v.y + .01, v.z, 1, 0]); } }
      for (const [L, geo, mat] of [[T, tuft, tm], [D, dot, dm]]) { const im = new THREE.InstancedMesh(geo, mat, L.length); L.forEach(([x, y, z, k, a], i) => im.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, a, 0)), sc.set(k, k, k)))); im.computeBoundingSphere(); rush.add(im); lod.push({ near: im, far: null, c: im.boundingSphere.center, r: im.boundingSphere.radius, max: 90 }); }
    }
  }
  // full planting close by, simple planting further out, none beyond the haze
  const update = cam => { for (const l of lod) { const d = cam.distanceTo(l.c) - l.r; l.near.visible = d < (l.max || (l.far ? 90 : 140)); if (l.far) l.far.visible = !l.near.visible && d < 650; } };
  return { group, height, update, rush };
}

// Signs that only matter in one direction, plus the checkpoint banners.
export function dressRoad(road, gates) {
  const g = new THREE.Group(), v = new THREE.Vector3(), poles = new Baker(), stand = (m, s, d, y) => { road.pos(s, d, v); m.position.set(v.x, v.y + y, v.z); m.rotation.y = -road.at(road.h, s) - Math.PI / 2; g.add(m); poles.add(new THREE.CylinderGeometry(.04, .04, y + .5, 6), '#8b8f92', [v.x, v.y + y / 2 - .3, v.z]); };
  let last = -200;
  for (let i = 40; i < road.n - 30; i++) { const s = i * DS; if (Math.abs(road.k[i]) > 1 / 55 && s - last > 130) { stand(sign(road.k[i]), s - 55, 5.75, 1.9); last = s; } else if (Math.abs(road.k[i]) > 1 / 55) last = Math.max(last, s - 60); }
  let di = 0; for (let i = 60; i < road.n - 60; i++) if (road.kv[i] > road.kv[di]) di = i; stand(sign(0, 'DIP'), di * DS - 75, 5.75, 1.9);
  gates.forEach((s, i) => {
    const end = i === gates.length - 1, start = i === 0, txt = start ? 'START' : end ? 'FINISH' : 'CHECKPOINT ' + i;
    const t = canvasTexture(1024, 128, (c, w, h) => { c.fillStyle = end ? '#111' : start ? '#0b6b3a' : '#f7b500'; c.fillRect(0, 0, w, h); if (end) for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y += 32) if ((x + y) / 32 % 2) { c.fillStyle = '#fff'; c.fillRect(x, y, 32, 32); } c.fillStyle = end ? '#111' : start ? '#fff' : '#111'; if (end) { c.fillStyle = '#e5322d'; c.fillRect(270, 10, 484, 108); c.fillStyle = '#fff'; } c.font = '900 92px Overpass, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 7); }, false);
    const b = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.35, .12), new THREE.MeshStandardMaterial({ map: t, roughness: .8, emissive: '#fff', emissiveMap: t, emissiveIntensity: .25 })); road.pos(s, 0, v); b.position.set(v.x, v.y + 5.3, v.z); b.rotation.y = -road.at(road.h, s) - Math.PI / 2; b.castShadow = true; g.add(b);
    for (const d of [-5.6, 5.6]) { road.pos(s, d, v); poles.add(new THREE.CylinderGeometry(.13, .16, 7.6, 10), '#e9e6dc', [v.x, v.y + 2.2, v.z]); }
  });
  g.add(poles.mesh()); return g;
}
