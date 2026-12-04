import * as THREE from 'three';

/* ================= 도구 ================= */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const arr = v => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const UP = V(0, 1, 0);
const rotY = (v, a) => V(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a));

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const PEER_JS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const LIM = 29, R = .3, HEADY = .36, GRAV = 9.8, MAX_HP = 100, ROUND_T = 150, ADV_T = 180, BANANAS = 40;
const FUR = [0x6b4423, 0x8a5a2b, 0x4e3220, 0x9c6b3c, 0x5e3b1e, 0x7a4f2a, 0x8b6b4a, 0x3e2b1f];
const ACC = [0x2f6fd6, 0xd63a2f, 0x2fa84f, 0xf2c12e, 0x8a3fd6, 0x23b5b8, 0xe05aa0, 0xf07b20];
const BOT_NAMES = ['바나나', '코코', '망고', '키키', '부부', '로로', '치치', '도도'];
const DIFF = { easy: { spd: .78, spread: .09, react: .9, rof: .7 }, normal: { spd: .92, spread: .05, react: .5, rof: .48 }, hard: { spd: 1.06, spread: .026, react: .25, rof: .32 } };
const MODE_NAME = { tag: '술래잡기', battle: '바나나 대전', adventure: '정글 모험' };
const GUN_FIRE = .38, GUN_COCK = .55;

const G = { mode: 'tag', ctrl: 'mouse', move: 'easy', running: false, demo: true, myId: 'me', isHost: false, online: false, code: '', diff: DIFF.normal, t: 0, vig: 0, shake: 0, netT: 0, boardT: 0, locked: false, pitch: -.05, jumpReady: 0, round: null, roundMsg: null, adv: null };
let me = null;

/* ================= 렌더러·장면 ================= */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb9cfb2, 28, 120);
const cam = new THREE.PerspectiveCamera(78, 1, .03, 600);
cam.rotation.order = 'YXZ';
scene.add(cam);
function resize() { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 v;void main(){float h=v.y;vec3 top=vec3(.30,.56,.82),hor=vec3(.76,.85,.74),low=vec3(.45,.55,.38);vec3 c=h>0.?mix(hor,top,pow(clamp(h,0.,1.),.6)):mix(hor,low,clamp(-h*5.,0.,1.));vec3 s=normalize(vec3(.5,.7,.3));float d=max(dot(v,s),0.);c+=vec3(1.,.95,.8)*pow(d,500.)*3.+vec3(1.,.9,.6)*pow(d,8.)*.2;gl_FragColor=vec4(c,1.);}'
}));
scene.add(sky);
scene.add(new THREE.HemisphereLight(0xe8ffe0, 0x3a4a22, 1.0));
const sun = new THREE.DirectionalLight(0xfff3d6, 2.2);
sun.position.set(30, 45, 18); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 140 });
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
scene.add(sun, sun.target);

/* ================= 텍스처 ================= */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}
const T = {
  grass: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#5b7a33'; g.fillRect(0, 0, w, h); for (let i = 0; i < 7000; i++) { g.fillStyle = `hsl(${rnd(70, 105)},${rnd(30, 50)}%,${rnd(20, 40)}%)`; g.fillRect(rnd(0, w), rnd(0, h), 1, rnd(2, 6)); } for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(90,70,40,${rnd(.08, .2)})`; g.beginPath(); g.arc(rnd(0, w), rnd(0, h), rnd(4, 14), 0, 7); g.fill(); } }),
  bark: canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#5b4330'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${rnd(20, 60)},${rnd(15, 40)},10,${rnd(.3, .6)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(2, 6), rnd(20, 90)); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(160,140,110,.15)'; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(10, 40)); } }),
  plank: canvasTex(256, 256, (g, w, h) => { for (let y = 0; y < h; y += 32) { g.fillStyle = `hsl(30,${rnd(35, 50)}%,${rnd(30, 40)}%)`; g.fillRect(0, y, w, 30); for (let i = 0; i < 25; i++) { g.fillStyle = 'rgba(50,30,10,.25)'; g.fillRect(rnd(0, w), y + rnd(0, 30), rnd(20, 90), 1); } g.fillStyle = '#2d1e10'; g.fillRect(0, y + 30, w, 2); g.fillRect(rnd(20, w - 20), y + 13, 4, 4); } }),
  rock: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#7d7a72'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const v = Math.random() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${rnd(0, .18)})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); } for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(70,100,40,.25)'; g.beginPath(); g.arc(rnd(0, w), rnd(0, h), rnd(4, 12), 0, 7); g.fill(); } }),
  leaf: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#4f7d2c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `hsl(${rnd(80, 120)},${rnd(35, 60)}%,${rnd(20, 42)}%)`; g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), rnd(3, 9), rnd(1.5, 4), rnd(0, 3), 0, 7); g.fill(); } }),
  fur: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { const v = rnd(150, 255) | 0; g.strokeStyle = `rgba(${v},${v},${v},.5)`; g.beginPath(); const x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); g.lineTo(x + rnd(-2, 2), y + rnd(3, 7)); g.stroke(); } })
};
function scaleUV(geo, sx, sy, sz, s) {
  const uv = geo.attributes.uv, dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / s, uv.getY(k) * dims[f][1] / s); }
}

/* ================= 정글 ================= */
const boxes = [], cyls = [], rayMeshes = [], piles = [], bananaSpots = [];
const M = {
  bark: new THREE.MeshStandardMaterial({ map: T.bark, roughness: 1 }),
  plank: new THREE.MeshStandardMaterial({ map: T.plank, roughness: .9 }),
  rock: new THREE.MeshStandardMaterial({ map: T.rock, roughness: .95, flatShading: true }),
  leaf: new THREE.MeshStandardMaterial({ map: T.leaf, roughness: .9, flatShading: true }),
  leaf2: new THREE.MeshStandardMaterial({ map: T.leaf, color: 0xb8d0a0, roughness: .9, flatShading: true }),
  vine: new THREE.MeshStandardMaterial({ color: 0x4d6b28, roughness: 1 }),
  coco: new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: .95, map: T.fur }),
  banana: new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x6b4a00, emissiveIntensity: .5, roughness: .5 })
};
function mesh(geo, mat, x, y, z, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; }
function boxCol(x, y, z, sx, sy, sz, mat, s = 1.5) {
  const geo = new THREE.BoxGeometry(sx, sy, sz); scaleUV(geo, sx, sy, sz, s);
  const m = mesh(geo, mat, x, y, z);
  boxes.push({ minx: x - sx / 2, maxx: x + sx / 2, miny: y - sy / 2, maxy: y + sy / 2, minz: z - sz / 2, maxz: z + sz / 2 });
  rayMeshes.push(m); return m;
}
function trunk(x, z, r, h) {
  const geo = new THREE.CylinderGeometry(r * .75, r, h, 12, 1);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * h / 2.5);
  const m = mesh(geo, M.bark, x, h / 2, z);
  cyls.push({ x, z, r, y0: 0, y1: h }); rayMeshes.push(m);
}
function vine(x, z, y0, y1) {
  const m = mesh(new THREE.CylinderGeometry(.045, .055, y1 - y0, 6), M.vine, x, (y0 + y1) / 2, z, false);
  for (let y = y0 + .5; y < y1; y += .7) { const l = mesh(new THREE.SphereGeometry(.12, 5, 4), M.leaf, x + rnd(-.08, .08), y, z + rnd(-.08, .08), false); l.scale.set(1, .4, 1.6); l.rotation.y = rnd(0, 6); }
  cyls.push({ x, z, r: .06, y0, y1, vine: true }); rayMeshes.push(m);
}
function canopy(x, z, y, s, r) {
  for (let i = 0; i < 5; i++) {
    const m = mesh(new THREE.IcosahedronGeometry(s * (.7 + r() * .5), 1), i % 2 ? M.leaf : M.leaf2, x + (r() - .5) * s * 1.6, y + (r() - .3) * s * .8, z + (r() - .5) * s * 1.6);
    m.rotation.set(r() * 3, r() * 3, 0);
  }
}
function pile(x, z) {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(COCO_GEO, M.coco); c.position.set(rnd(-.25, .25), .11 + (i > 3 ? .16 : 0), rnd(-.25, .25)); c.castShadow = true; g.add(c); }
  g.position.set(x, 0, z); scene.add(g); piles.push(V(x, .2, z));
}
const COCO_GEO = new THREE.SphereGeometry(.11, 12, 9);
{
  const r = seeded(42);
  const ground = mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: T.grass, roughness: 1 }), 0, 0, 0, false);
  T.grass.repeat.set(90, 90); ground.rotation.x = -Math.PI / 2;
  const BIG = [[0, 0], [-14, -14], [14, -14], [-14, 14], [14, 14], [0, -20], [0, 20], [-22, 0], [22, 0]];
  BIG.forEach(([x, z], i) => {
    trunk(x, z, .65, 11);
    canopy(x, z, 11, 3.2, r);
    boxCol(x, 3.2, z, 4, .25, 4, M.plank);
    if (i % 2 === 1) { boxCol(x, 6.4, z, 3, .25, 3, M.plank); bananaSpots.push(V(x + 1.1, 6.95, z + 1.1)); }
    for (const [dx, dz] of [[1.6, 1.6], [-1.6, -1.6]]) bananaSpots.push(V(x + dx, 3.75, z + dz));
  });
  boxCol(0, 3.2, -10, 1.3, .15, 16, M.plank); boxCol(0, 3.2, 10, 1.3, .15, 16, M.plank);
  boxCol(-11, 3.2, 0, 18, .15, 1.3, M.plank); boxCol(11, 3.2, 0, 18, .15, 1.3, M.plank);
  for (const p of [[0, -10], [0, 10], [-11, 0], [11, 0]]) bananaSpots.push(V(p[0], 3.7, p[1]));
  for (let i = 0; i < 12; i++) {
    let x, z; do { x = (r() - .5) * 52; z = (r() - .5) * 52; } while (BIG.some(([a, b]) => Math.hypot(a - x, b - z) < 4));
    trunk(x, z, .35, 6 + r() * 2); canopy(x, z, 6.5, 1.8, r);
    bananaSpots.push(V(x + .6, 1.2 + r() * 3, z));
  }
  for (let i = 0; i < 18; i++) {
    const a = r() * 6.28, d = 4 + r() * 22, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const top = 6 + r() * 3;
    vine(x, z, 1.1 + r() * .5, top);
    bananaSpots.push(V(x + .25, 2.2 + r() * 3, z));
  }
  for (let i = 0; i < 12; i++) {
    let x, z; do { x = (r() - .5) * 50; z = (r() - .5) * 50; } while (BIG.some(([a, b]) => Math.hypot(a - x, b - z) < 4) || Math.hypot(x, z) < 3);
    const sx = 1 + r() * 1.8, sy = .6 + r() * 1.4, sz = 1 + r() * 1.8;
    const m = mesh(new THREE.DodecahedronGeometry(.5, 0), M.rock, x, sy / 2, z); m.scale.set(sx * 1.1, sy * 1.1, sz * 1.1);
    boxes.push({ minx: x - sx / 2, maxx: x + sx / 2, miny: 0, maxy: sy, minz: z - sz / 2, maxz: z + sz / 2 }); rayMeshes.push(m);
    bananaSpots.push(V(x, sy + .35, z));
  }
  for (let i = 0; i < 5; i++) {
    const x = (r() - .5) * 44, z = (r() - .5) * 44, along = r() < .5;
    const m = mesh(new THREE.CylinderGeometry(.4, .45, 4.2, 10), M.bark, x, .42, z); m.rotation[along ? 'z' : 'x'] = Math.PI / 2;
    const sx = along ? 4.2 : .8, sz = along ? .8 : 4.2;
    boxes.push({ minx: x - sx / 2, maxx: x + sx / 2, miny: 0, maxy: .84, minz: z - sz / 2, maxz: z + sz / 2 }); rayMeshes.push(m);
  }
  for (const [x, z] of [[-12, -11.5], [12, 11.5], [-12, 11.5], [12, -11.5], [2.4, 2.4], [-2.4, -21]]) pile(x, z);
  for (let i = 0; i < 18; i++) bananaSpots.push(V((r() - .5) * 54, .3, (r() - .5) * 54));
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.28, d = 33 + r() * 30, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 7 + r() * 9;
    mesh(new THREE.CylinderGeometry(.3, .45, h, 7), M.bark, x, h / 2, z);
    mesh(new THREE.IcosahedronGeometry(2.4 + r() * 1.8, 1), r() < .5 ? M.leaf : M.leaf2, x, h, z);
  }
  for (let i = 0; i < 60; i++) { const a = r() * 6.28, d = 30 + r() * 3; const b = mesh(new THREE.IcosahedronGeometry(1 + r(), 1), M.leaf2, Math.cos(a) * d, .6, Math.sin(a) * d); b.scale.y = .7; }
}

/* ================= 충돌 ================= */
function collideBody(e, skipBoxes = false) {
  let onG = false;
  const p = e.pos, v = e.vel;
  if (p.y < R) { p.y = R; if (v.y < 0) v.y = 0; onG = true; }
  if (!skipBoxes) for (const b of boxes) {
    const cx = clamp(p.x, b.minx, b.maxx), cy = clamp(p.y, b.miny, b.maxy), cz = clamp(p.z, b.minz, b.maxz);
    const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= R * R) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k;
      const nx = dx / d, ny = dy / d, nz = dz / d, vn = v.x * nx + v.y * ny + v.z * nz;
      if (vn < 0) { v.x -= vn * nx; v.y -= vn * ny; v.z -= vn * nz; }
      if (ny > .6) onG = true;
    } else { p.y = b.maxy + R; v.y = Math.max(0, v.y); onG = true; }
  }
  for (const c of cyls) {
    if (c.vine || p.y < c.y0 - R || p.y > c.y1 + R) continue;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + R;
    if (d < m && d > 1e-6) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; const nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; } }
  }
  p.x = clamp(p.x, -LIM, LIM); p.z = clamp(p.z, -LIM, LIM);
  e.onGround = onG;
}
function surfaceHit(p) {
  if (p.y < .02) return { pt: V(p.x, .02, p.z), n: V(0, 1, 0) };
  for (const b of boxes) {
    if (p.x > b.minx && p.x < b.maxx && p.y > b.miny && p.y < b.maxy && p.z > b.minz && p.z < b.maxz) {
      const o = [p.x - b.minx, b.maxx - p.x, p.y - b.miny, b.maxy - p.y, p.z - b.minz, b.maxz - p.z], i = o.indexOf(Math.min(...o));
      const pt = p.clone(), n = V();
      if (i === 0) { pt.x = b.minx; n.x = -1; } else if (i === 1) { pt.x = b.maxx; n.x = 1; } else if (i === 2) { pt.y = b.miny; n.y = -1; } else if (i === 3) { pt.y = b.maxy; n.y = 1; } else if (i === 4) { pt.z = b.minz; n.z = -1; } else { pt.z = b.maxz; n.z = 1; }
      return { pt, n };
    }
  }
  for (const c of cyls) {
    if (c.vine || p.y < c.y0 || p.y > c.y1) continue;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
    if (d < c.r) { const n = d > 1e-6 ? V(dx / d, 0, dz / d) : V(1, 0, 0); return { pt: V(c.x + n.x * c.r, p.y, c.z + n.z * c.r), n }; }
  }
  return null;
}
function grabHit(p) {
  const s = surfaceHit(p); if (s) return s;
  let best = null, bd = .3;
  for (const c of cyls) {
    if (p.y < c.y0 - .1 || p.y > c.y1 + .1) continue;
    const dx = p.x - c.x, dz = p.z - c.z, k = Math.hypot(dx, dz) || 1, d = k - c.r;
    if (d < bd) { bd = d; const n = V(dx / k, 0, dz / k); best = { pt: V(c.x + n.x * c.r, clamp(p.y, c.y0, c.y1), c.z + n.z * c.r), n }; }
  }
  for (const b of boxes) {
    const cx = clamp(p.x, b.minx, b.maxx), cy = clamp(p.y, b.miny, b.maxy), cz = clamp(p.z, b.minz, b.maxz);
    const d = Math.hypot(p.x - cx, p.y - cy, p.z - cz);
    if (d < bd) { bd = d; best = { pt: V(cx, cy, cz), n: d > 1e-6 ? V(p.x - cx, p.y - cy, p.z - cz).divideScalar(d) : V(0, 1, 0) }; }
  }
  if (!best && p.y < .28) best = { pt: V(p.x, .02, p.z), n: V(0, 1, 0) };
  return best;
}
function clampOut(p) { const s = surfaceHit(p); return s ? s.pt : p; }
const ray = new THREE.Raycaster();
function los(a, b) {
  const d = a.distanceTo(b); if (d < .01) return true;
  ray.set(a, b.clone().sub(a).divideScalar(d)); ray.far = d;
  const ok = ray.intersectObjects(rayMeshes, false).length === 0; ray.far = Infinity; return ok;
}

/* ================= 원숭이 모델 ================= */
const FACE = new THREE.MeshStandardMaterial({ color: 0xe6bf94, roughness: .85 });
const WHITE = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3 });
const BLACK = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .2 });
const HIT = new THREE.MeshBasicMaterial({ visible: false });
const HB_BODY = new THREE.SphereGeometry(.36, 8, 6), HB_HEAD = new THREE.SphereGeometry(.25, 8, 6);
const ARM_GEO = new THREE.CylinderGeometry(.055, .065, 1, 8); ARM_GEO.translate(0, .5, 0);
const HAND_GEO = new THREE.SphereGeometry(.085, 12, 9);
function sph(r, m, x, y, z, sx = 1, sy = 1, sz = 1) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; }
function makeLabel(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 30px "Noto Sans KR", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(text, 128, 32); x.fillStyle = '#fff'; x.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(1.4, .35, 1); s.position.y = .95; return s;
}
function makeMonkey(color, accent, name) {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color, map: T.fur, roughness: 1 });
  g.add(sph(.3, fur, 0, 0, 0, 1, 1.05, .9), sph(.2, FACE, 0, -.03, -.15, 1, 1.15, .55));
  for (const s of [-1, 1]) g.add(sph(.12, fur, s * .14, -.24, -.02, 1, 1.2, 1.1));
  const head = new THREE.Group(); head.position.y = .4; g.add(head);
  head.add(sph(.22, fur, 0, 0, 0), sph(.17, FACE, 0, -.02, -.12, 1, .85, .6), sph(.1, FACE, 0, -.08, -.2, 1.2, .8, .9));
  for (const s of [-1, 1]) { head.add(sph(.045, WHITE, s * .075, .035, -.19), sph(.026, BLACK, s * .075, .035, -.228), sph(.08, FACE, s * .22, .02, 0, .5, 1, 1)); }
  const band = new THREE.Mesh(new THREE.TorusGeometry(.215, .03, 8, 24), new THREE.MeshStandardMaterial({ color: accent, roughness: .6 }));
  band.rotation.x = Math.PI / 2; band.position.y = .08; head.add(band);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -.12, .24), V(0, -.1, .5), V(0, .15, .65), V(0, .42, .55), V(0, .5, .4)]), 20, .035, 6), fur);
  tail.castShadow = true; g.add(tail);
  const arms = [], hands = [];
  for (let i = 0; i < 2; i++) {
    const a = new THREE.Mesh(ARM_GEO, fur); a.castShadow = true; g.add(a); arms.push(a);
    const h = new THREE.Mesh(HAND_GEO, FACE); h.castShadow = true; g.add(h); hands.push(h);
  }
  const hb = new THREE.Mesh(HB_BODY, HIT), hh = new THREE.Mesh(HB_HEAD, HIT); hh.position.y = .4; hh.userData.head = true;
  [hb, hh].forEach(h => { h.userData.isHit = true; g.add(h); });
  const label = makeLabel(name); g.add(label);
  return { g, fur, arms, hands, hit: [hb, hh], label, base: new THREE.Color(color) };
}
const SHOULDER = [V(-.25, .12, -.05), V(.25, .12, -.05)];
function poseArm(arm, from, to) {
  const d = to.clone().sub(from), len = Math.max(.05, d.length());
  arm.position.copy(from); arm.scale.set(1, len, 1); arm.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
}

/* ================= 1인칭 손 ================= */
const fp = { arms: [], hands: [], guns: [] };
{
  const fur = new THREE.MeshStandardMaterial({ color: 0x7a4f2a, map: T.fur, roughness: 1 });
  const gunM = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: .4, emissive: 0x332200 });
  for (let i = 0; i < 2; i++) {
    const a = new THREE.Mesh(ARM_GEO, fur); a.scale.x = a.scale.z = 1.3; scene.add(a); fp.arms.push(a);
    const h = new THREE.Mesh(HAND_GEO, new THREE.MeshStandardMaterial({ color: 0xe6bf94, roughness: .8, emissive: 0x000000 })); scene.add(h); fp.hands.push(h);
    const gun = new THREE.Group(); gun.add(new THREE.Mesh(new THREE.BoxGeometry(.06, .07, .26), gunM));
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(.025, .02, .1, 8), new THREE.MeshStandardMaterial({ color: 0x3a2a10 })); tip.rotation.x = Math.PI / 2; tip.position.z = .17; gun.add(tip);
    gun.visible = false; scene.add(gun); fp.guns.push(gun);
    a.visible = h.visible = false;
  }
}

/* ================= 소리 ================= */
let ac = null, noiseBuf = null;
function initAudio() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    if (!noiseBuf) { const len = ac.sampleRate; noiseBuf = ac.createBuffer(1, len, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
  } catch (e) { ac = null; }
}
function beep(f, d, v = .05, type = 'square', to = 0) {
  if (!ac) return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d);
}
function vol(pos) { return pos ? clamp(1 - pos.distanceTo(cam.position) / 45, 0, 1) : 1; }
function pew(pos) { const v = vol(pos); if (v > .02) beep(900, .12, .05 * v, 'square', 380); }
function bonk(pos) { const v = vol(pos); if (v > .02) beep(220, .12, .09 * v, 'triangle', 120); }
function ook(pos) { const v = vol(pos); if (v > .02) { beep(420, .12, .05 * v, 'sawtooth', 700); setTimeout(() => beep(520, .14, .05 * v, 'sawtooth', 900), 130); } }
function whoosh() { if (!ac || !noiseBuf) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(1800, t + .25); g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t, 0, .3); }

/* ================= 효과 ================= */
const fx = [];
function addFx(obj, life, upd) { scene.add(obj); fx.push({ obj, life, max: life, upd }); }
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt; if (f.upd) f.upd(f, dt, Math.max(0, f.life / f.max));
    if (f.life <= 0) { scene.remove(f.obj); f.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); fx.splice(i, 1); }
  }
}
function particles(p, n, color, speed, size, life, grav = -9) {
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) vel.push(V(rnd(-1, 1), rnd(-.2, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(.3, 1) * speed));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false })); pts.position.copy(p);
  addFx(pts, life, (f, dt, k) => { const a = geo.attributes.position; vel.forEach((v, j) => { v.y += grav * dt; a.array[j * 3] += v.x * dt; a.array[j * 3 + 1] += v.y * dt; a.array[j * 3 + 2] += v.z * dt; }); a.needsUpdate = true; pts.material.opacity = k; });
}
function tracer(a, b) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true }));
  addFx(l, .08, (f, dt, k) => { l.material.opacity = k; });
  particles(a, 5, 0xffe066, 1.5, .08, .08, 0);
}

/* ================= 원숭이 개체 ================= */
const ents = new Map();
function hashIdx(id, n) { let h = 0; for (const c of String(id)) h = h * 31 + c.charCodeAt(0) | 0; return Math.abs(h) % n; }
function makeEnt({ id, owner, name, kind, fur, acc, local }) {
  const av = makeMonkey(fur, acc, name);
  const e = { id, owner, name, kind, fur, acc, local, av, pos: V(0, R, 0), vel: V(), netPos: V(0, R, 0), yaw: 0, netYaw: 0, onGround: true, hands: [V(), V()], netHands: [V(), V()], hp: MAX_HP, alive: true, it: false, immune: 0, k: 0, d: 0, sc: 0, respawnAt: 0, lastSeen: performance.now(), fireT: 0, ai: null, phase: rnd(0, 6), lastPos: V() };
  av.g.traverse(o => { o.userData.ent = e; });
  scene.add(av.g); ents.set(id, e); return e;
}
function removeEnt(e) { scene.remove(e.av.g); ents.delete(e.id); }
const SPAWNS = [[-26, -26], [26, 26], [-26, 26], [26, -26], [0, -27], [0, 27], [-27, 0], [27, 0], [-8, -8], [8, 8]];
function respawn(e) {
  let best = SPAWNS[0], bs = -1;
  for (const s of SPAWNS) { let m = 1e9; for (const o of ents.values()) if (o !== e && o.alive) m = Math.min(m, Math.hypot(o.pos.x - s[0], o.pos.z - s[1])); m += Math.random() * 8; if (m > bs) { bs = m; best = s; } }
  e.pos.set(best[0], R, best[1]); e.netPos.copy(e.pos); e.vel.set(0, 0, 0); e.yaw = Math.atan2(best[0], best[1]);
  e.hp = MAX_HP; e.alive = true; e.av.g.rotation.z = 0;
  if (e.ai) Object.assign(e.ai, { target: null, wp: null, climb: null, seen: 0 });
  if (e.local) { $('dead').classList.add('hidden'); releaseAll(); }
}
const IT_COL = new THREE.Color(0xd8431c);
function setItLook(e) {
  e.av.fur.color.copy(e.it ? IT_COL : e.av.base);
  e.av.fur.emissive.setHex(e.it ? 0x7a1800 : 0x000000);
}
function animMonkey(e, dt) {
  const g = e.av.g;
  const sp = Math.hypot(e.pos.x - e.lastPos.x, e.pos.z - e.lastPos.z) / Math.max(dt, 1e-3);
  e.lastPos.copy(e.pos);
  g.position.copy(e.pos); g.position.y += Math.abs(Math.sin(e.phase * 2)) * .04 * clamp(sp / 4, 0, 1);
  g.rotation.y = e.yaw;
  g.rotation.z += ((e.alive ? 0 : Math.PI / 2) - g.rotation.z) * Math.min(1, dt * 6);
  g.updateMatrixWorld(true);
  for (let i = 0; i < 2; i++) {
    const hl = g.worldToLocal(e.hands[i].clone());
    if (hl.length() > 1.6) hl.setLength(1.6);
    e.av.hands[i].position.copy(hl);
    poseArm(e.av.arms[i], SHOULDER[i], hl);
  }
  e.av.label.visible = e.alive;
  e.av.label.material.color.setHex(e.it ? 0xff8a5c : 0xffffff);
}
function moveTowardVel(e, dx, dz, speed, dt) {
  const accel = e.onGround ? 9 : 2;
  e.vel.x += (dx * speed - e.vel.x) * Math.min(1, accel * dt);
  e.vel.z += (dz * speed - e.vel.z) * Math.min(1, accel * dt);
}

/* ================= 코코넛·바나나 ================= */
const cocos = [];
function spawnCoco(by, p, v, local = true) {
  const m = new THREE.Mesh(COCO_GEO, M.coco); m.castShadow = true; m.position.copy(p); scene.add(m);
  const c = { by, m, v: v.clone(), life: 8, hit: new Set(), held: null };
  cocos.push(c); return c;
}
function throwCoco(e, c, v) {
  c.held = null; c.v.copy(v); c.by = e.id; c.life = 8; c.hit.clear();
  if (G.online) netSend({ t: 'coco', by: e.id, p: arr(c.m.position), v: arr(v) });
  whoosh();
}
function updateCocos(dt) {
  for (let i = cocos.length - 1; i >= 0; i--) {
    const c = cocos[i], p = c.m.position;
    if (c.held) continue;
    const prev = p.clone();
    c.v.y -= GRAV * dt; p.addScaledVector(c.v, dt);
    const s = surfaceHit(p);
    if (s) {
      p.copy(s.pt).addScaledVector(s.n, .11);
      const vn = c.v.dot(s.n); if (vn < 0) c.v.addScaledVector(s.n, -1.45 * vn);
      c.v.multiplyScalar(.7);
      if (Math.abs(vn) > 3) bonk(p);
    }
    if (p.y < .11) { p.y = .11; if (c.v.y < 0) c.v.y *= -.4; c.v.x *= .8; c.v.z *= .8; }
    if (Math.abs(p.x) > LIM + 1) { p.x = prev.x; c.v.x *= -.5; } if (Math.abs(p.z) > LIM + 1) { p.z = prev.z; c.v.z *= -.5; }
    c.m.rotation.x += c.v.length() * dt * 4;
    const speed = c.v.length();
    if (speed > 4 && G.mode === 'battle') {
      for (const e of ents.values()) {
        if (e.owner !== G.myId || !e.alive || e.id === c.by || c.hit.has(e.id)) continue;
        if (p.distanceTo(e.pos) < .45 || p.distanceTo(V(e.pos.x, e.pos.y + .4, e.pos.z)) < .3) { c.hit.add(e.id); bonk(p); particles(p, 12, 0x6a4a2a, 3, .07, .4); applyDamage(e, 45, c.by); c.v.multiplyScalar(-.3); }
      }
    }
    c.life -= dt;
    if (c.life <= 0) { scene.remove(c.m); cocos.splice(i, 1); }
  }
}
const bananas = [];
const BANANA_GEO = (() => { const g = new THREE.TorusGeometry(.16, .045, 8, 16, Math.PI * .8); g.rotateZ(Math.PI * .1); return g; })();
function setupBananas() {
  for (const b of bananas) scene.remove(b.m); bananas.length = 0;
  const spots = [...bananaSpots].sort(() => Math.random() - .5).slice(0, BANANAS);
  for (const p of spots) { const m = mesh(BANANA_GEO, M.banana, p.x, p.y, p.z, true); bananas.push({ m, p: p.clone(), got: false }); }
}

/* ================= 전투 (대전) ================= */
function traceShot(shooter, origin, dir) {
  ray.set(origin, dir); ray.far = 120;
  const targets = [...rayMeshes];
  for (const e of ents.values()) if (e !== shooter && e.alive) targets.push(...e.av.hit);
  const h = ray.intersectObjects(targets, false)[0]; ray.far = Infinity;
  const end = h ? h.point.clone() : origin.clone().addScaledVector(dir, 80);
  const target = h && h.object.userData.isHit ? h.object.userData.ent : null;
  return { end, target, head: !!(target && h.object.userData.head) };
}
function fire(e, origin, dir, muzzle) {
  const r = traceShot(e, origin, dir);
  tracer(muzzle, r.end); pew(muzzle);
  if (G.online) netSend({ t: 'shot', a: arr(muzzle), b: arr(r.end) });
  if (r.target) {
    const dmg = r.head ? 50 : 25;
    if (e.local) hitMarker(r.target.hp - dmg <= 0);
    particles(r.end, 8, 0xffe066, 2, .07, .35);
    dealHit(r.target, dmg, e.id);
  } else particles(r.end, 6, 0xffe066, 1.5, .06, .3);
}
function dealHit(t, dmg, by) { if (t.owner === G.myId) applyDamage(t, dmg, by); else netSend({ t: 'hit', id: t.id, dmg, by }); }
function applyDamage(e, dmg, by) {
  if (!e.alive || G.mode !== 'battle') return;
  e.hp = Math.max(0, e.hp - dmg);
  if (e.ai) e.ai.lastAttacker = by;
  if (e.local) { G.vig = 1; beep(150, .15, .06, 'sawtooth', 80); }
  if (e.hp <= 0) { e.alive = false; e.d++; e.respawnAt = G.t + 3.5; const m = { t: 'kill', victim: e.id, by }; onKill(m); netSend(m); }
}
function onKill(m) {
  const v = ents.get(m.victim), k = ents.get(m.by);
  const vn = v ? v.name : '?', kn = k ? k.name : '?';
  feed(`${kn}  ▶  ${vn}`);
  if (k && m.by !== m.victim && k.owner === G.myId) k.k++;
  if (me && m.victim === me.id) { $('deadby').textContent = `${kn}에게 맞았어요`; $('dead').classList.remove('hidden'); }
  if (me && m.by === me.id && m.victim !== me.id) { banner('명중! 기절시켰어요', 900); ook(); }
}

/* ================= 술래잡기 ================= */
function newRound() {
  const list = [...ents.values()];
  if (list.length < 2) return;
  const prev = G.roundMsg && G.roundMsg.it;
  const pool = list.filter(e => e.id !== prev);
  const pick = pool[Math.random() * pool.length | 0] || list[0];
  const m = { t: 'round', it: pick.id, n: (G.roundMsg ? G.roundMsg.n : 0) + 1 };
  applyRound(m); netSend(m);
}
function applyRound(m) {
  G.roundMsg = m;
  G.round = { start: G.t, over: false, overAt: 0, lastTagged: null };
  for (const e of ents.values()) if (e.owner === G.myId) { e.it = e.id === m.it; e.immune = G.t + 2.5; }
  const it = ents.get(m.it);
  if (!G.demo) banner(it ? (it === me ? '내가 술래! 모두 잡아요' : `${it.name}이(가) 술래!`) : '새 라운드!', 2200);
  if (it === me) ook();
}
function onTag(m) {
  const v = ents.get(m.id), b = ents.get(m.by);
  if (v) { v.it = true; setItLook(v); }
  if (G.round) G.round.lastTagged = m.id;
  if (G.demo) return;
  feed(`${b ? b.name : '?'}  ✋  ${v ? v.name : '?'}`);
  if (v === me) { banner('잡혔어요! 이제 나도 술래', 1600); G.vig = .8; }
  else if (b === me) { banner('잡았다!', 900); ook(); }
  else beep(660, .1, .03, 'triangle', 990);
}
function checkTags() {
  for (const e of ents.values()) {
    if (e.owner !== G.myId || e.it || G.t < e.immune) continue;
    const head = V(e.pos.x, e.pos.y + .4, e.pos.z);
    for (const o of ents.values()) {
      if (o === e || !o.it) continue;
      let touch = o.pos.distanceTo(e.pos) < .95;
      if (!touch) for (const h of o.hands) if (h.distanceTo(e.pos) < .6 || h.distanceTo(head) < .42) { touch = true; break; }
      if (touch) { e.it = true; const m = { t: 'tag', id: e.id, by: o.id }; onTag(m); netSend(m); break; }
    }
  }
}
function roundTick() {
  const r = G.round; if (!r) return;
  const list = [...ents.values()];
  if (!(G.isHost || !G.online)) return;
  if (r.over) { if (G.t > r.overAt) newRound(); return; }
  const free = list.filter(e => !e.it);
  if (list.length >= 2 && free.length === 0) {
    r.over = true; r.overAt = G.t + 4;
    const w = ents.get(r.lastTagged), m = { t: 'win', text: w ? `${w.name} 최후의 생존자!` : '모두 잡혔어요!' };
    onWin(m); netSend(m);
  } else if (G.t - r.start > ROUND_T) {
    r.over = true; r.overAt = G.t + 4;
    const m = { t: 'win', text: `시간 끝! 생존자 ${free.length}마리 승리` };
    onWin(m); netSend(m);
  }
}
function onWin(m) { if (!G.demo) { banner(String(m.text).slice(0, 40), 3500); ook(); } }

/* ================= AI 원숭이 ================= */
function makeBot(i) {
  const e = makeEnt({ id: G.myId + ':b' + i, owner: G.myId, name: BOT_NAMES[i % 8], kind: 'bot', fur: FUR[(i + 1) % FUR.length], acc: ACC[(i + 1) % ACC.length], local: false });
  e.ai = { target: null, think: 0, wp: null, climb: null, strafe: 1, strafeT: 0, seen: 0, lastP: V(), stuck: 0, cocoCool: rnd(5, 10), lastAttacker: null };
  respawn(e); return e;
}
function nearestClimb(p, minTop) {
  let best = null, bd = 9;
  for (const c of cyls) { if (c.y1 < minTop) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } }
  return best;
}
function updateAI(e, dt) {
  const a = e.ai, dif = G.diff;
  a.think -= dt;
  let dx = 0, dz = 0, speed = 0, faceTo = null;
  if (a.think <= 0) {
    a.think = .3;
    if (e.pos.distanceTo(a.lastP) < .2 && !a.climb) { a.stuck++; if (a.stuck > 2 && e.onGround) { e.vel.y = 5.5; a.wp = null; a.stuck = 0; } } else a.stuck = 0;
    a.lastP.copy(e.pos);
  }
  if (a.climb) {
    const c = a.climb, hd = Math.hypot(e.pos.x - c.x, e.pos.z - c.z);
    if (hd > c.r + R + .25) { dx = (c.x - e.pos.x) / hd; dz = (c.z - e.pos.z) / hd; speed = 4; }
    else {
      e.vel.set(0, 2.8, 0);
      if (e.pos.y >= a.climbTo || e.pos.y > c.y1 - .4) {
        a.climb = null;
        const t = a.target; const to = t ? t.pos.clone().sub(e.pos) : V(rnd(-1, 1), 0, rnd(-1, 1));
        to.y = 0; to.normalize(); e.vel.set(to.x * 4.5, 3.2, to.z * 4.5);
      }
      e.pos.addScaledVector(e.vel, dt); collideBody(e, true);
      animHands(e, dt, 0, true); return;
    }
  }
  if (G.mode === 'tag' || G.mode === 'adventure') {
    if (e.it) {
      let best = null, bd = 1e9;
      for (const o of ents.values()) if (o !== e && !o.it && o.alive) { const d = o.pos.distanceTo(e.pos); if (d < bd) { bd = d; best = o; } }
      a.target = best;
      if (best) {
        const to = best.pos.clone().sub(e.pos), hd = Math.hypot(to.x, to.z);
        if (to.y > 1 && hd < 5 && !a.climb && e.onGround) { const c = nearestClimb(e.pos, best.pos.y); if (c) { a.climb = c; a.climbTo = best.pos.y + .5; } else e.vel.y = 6; }
        if (hd > .01) { dx = to.x / hd; dz = to.z / hd; }
        speed = 5.3 * dif.spd;
        if (hd < 2.2 && to.y > .3 && e.onGround && Math.random() < dt * 3) e.vel.y = 5;
        faceTo = best.pos;
      }
    } else {
      let it = null, bd = 13;
      for (const o of ents.values()) if (o !== e && o.it) { const d = o.pos.distanceTo(e.pos); if (d < bd) { bd = d; it = o; } }
      if (it) {
        let fx = e.pos.x - it.pos.x, fz = e.pos.z - it.pos.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
        if (Math.abs(e.pos.x) > 22) fx -= Math.sign(e.pos.x) * .9; if (Math.abs(e.pos.z) > 22) fz -= Math.sign(e.pos.z) * .9;
        a.strafeT -= dt; if (a.strafeT <= 0) { a.strafe = Math.random() < .5 ? -1 : 1; a.strafeT = rnd(.6, 1.6); }
        fx += -fz * .5 * a.strafe; fz += fx * .5 * a.strafe;
        const l2 = Math.hypot(fx, fz) || 1; dx = fx / l2; dz = fz / l2; speed = 4.9 * dif.spd;
        if (bd < 3.5 && e.onGround && Math.random() < dt * 2) e.vel.y = 5.8;
      } else {
        if (!a.wp || Math.hypot(a.wp.x - e.pos.x, a.wp.z - e.pos.z) < 1.5) a.wp = V(rnd(-26, 26), 0, rnd(-26, 26));
        const to = a.wp.clone().sub(e.pos), hd = Math.hypot(to.x, to.z) || 1; dx = to.x / hd; dz = to.z / hd; speed = 2.6;
      }
    }
  } else if (G.mode === 'battle') {
    if (a.think === .3) {
      let best = null, bd = 1e9;
      const eye = V(e.pos.x, e.pos.y + .4, e.pos.z);
      for (const o of ents.values()) { if (o === e || !o.alive) continue; const d = o.pos.distanceTo(e.pos) * (o.id === a.lastAttacker ? .5 : 1); if (d < bd && d < 45 && los(eye, o.pos)) { bd = d; best = o; } }
      if (best !== a.target) { a.target = best; a.seen = 0; }
      if (!best && (!a.wp || Math.hypot(a.wp.x - e.pos.x, a.wp.z - e.pos.z) < 2)) a.wp = V(rnd(-26, 26), 0, rnd(-26, 26));
    }
    const t = a.target;
    if (t && t.alive) {
      const to = t.pos.clone().sub(e.pos), d = to.length(), hd = Math.hypot(to.x, to.z) || 1;
      faceTo = t.pos;
      const f = d > 14 ? 1 : d < 6 ? -.8 : 0;
      a.strafeT -= dt; if (a.strafeT <= 0) { a.strafe = Math.random() < .2 ? 0 : (Math.random() < .5 ? -1 : 1); a.strafeT = rnd(.6, 1.8); if (e.onGround && Math.random() < .3) e.vel.y = 5; }
      const fx = to.x / hd, fz = to.z / hd;
      dx = fx * f - fz * a.strafe; dz = fz * f + fx * a.strafe; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; speed = 4.2 * dif.spd;
      a.seen += dt; e.fireT -= dt;
      if (a.seen > dif.react && e.fireT <= 0 && Math.abs(angDiff(e.yaw, Math.atan2(-to.x, -to.z))) < .35) {
        const eye = V(e.pos.x, e.pos.y + .35, e.pos.z), aim = t.pos.clone(); if (Math.random() < .15) aim.y += .4;
        const dir = aim.sub(eye).normalize(), sp = dif.spread * (1 + d / 50);
        dir.x += rnd(-sp, sp); dir.y += rnd(-sp, sp) * .7; dir.z += rnd(-sp, sp); dir.normalize();
        fire(e, eye, dir, e.hands[1].clone());
        e.fireT = dif.rof * rnd(.7, 1.3);
      }
      a.cocoCool -= dt;
      if (a.cocoCool <= 0 && d > 5 && d < 16) {
        const T2 = 1.1, h = V(to.x, 0, to.z).normalize();
        const c = spawnCoco(e.id, e.hands[0].clone(), V());
        throwCoco(e, c, h.multiplyScalar(hd / T2).setY(5.4 + to.y / T2));
        a.cocoCool = rnd(6, 12);
      }
    } else if (a.wp) { const to = a.wp.clone().sub(e.pos), hd = Math.hypot(to.x, to.z) || 1; dx = to.x / hd; dz = to.z / hd; speed = 3.4; }
  }
  moveTowardVel(e, dx, dz, speed, dt);
  if (e.onGround && speed > 3.5 && Math.random() < dt * 1.5) e.vel.y = 3.2;
  e.vel.y -= GRAV * dt;
  e.pos.addScaledVector(e.vel, dt);
  collideBody(e);
  const want = faceTo ? Math.atan2(-(faceTo.x - e.pos.x), -(faceTo.z - e.pos.z)) : (speed > .5 ? Math.atan2(-dx, -dz) : e.yaw);
  e.yaw += clamp(angDiff(e.yaw, want), -dt * 6, dt * 6);
  const reach = G.mode === 'tag' && e.it && a.target && a.target.pos.distanceTo(e.pos) < 2.2;
  animHands(e, dt, Math.hypot(e.vel.x, e.vel.z), false, reach ? a.target : null);
}
function animHands(e, dt, sp, climbing, reachT) {
  e.phase += dt * (2 + sp * 2.2);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    let l;
    if (climbing) l = V(s * .22, .35 + Math.sin(e.phase * 2 + i * Math.PI) * .2, -.3);
    else if (reachT) l = V(s * .15, .1, -.75);
    else if (G.mode === 'battle') l = i ? V(.22, .15, -.45) : V(-.28, -.15 + Math.sin(e.phase) * .1, -.2);
    else l = V(s * .3, -.12 + Math.sin(e.phase + i * Math.PI) * .25 * clamp(sp / 3, .1, 1), -.15 + Math.cos(e.phase + i * Math.PI) * .25 * clamp(sp / 3, 0, 1));
    e.hands[i].copy(e.pos).add(rotY(l, e.yaw));
  }
}

/* ================= 손 인식 ================= */
const vid = $('vid'), ov = $('ov'), octx = ov.getContext('2d');
let handsModel = null, handRes = null, lastVT = -1;
const calib = { n: 0, need: 25, palm: 0 };
const H = [0, 1].map(i => ({ el: $('xh' + i), vis: false, seen: 0, pose: 'open', cand: 'open', candN: 0, off: V(i ? .28 : -.28, -.25, -.42), offS: V(i ? .28 : -.28, -.25, -.42), world: V(), prevWorld: V(), vel: V(), anchor: null, an: null, grab: false, held: null, sy: .5, vyS: 0, sx: .5, gx: 0, gy: 0, trig: 0, cocked: true }));
async function openCamera(st) {
  const back = (document.querySelector('input[name=facing]:checked') || {}).value === 'back';
  const size = { width: 640, height: 480 };
  if (!back) return navigator.mediaDevices.getUserMedia({ video: { ...size, facingMode: 'user' }, audio: false });
  try { return await navigator.mediaDevices.getUserMedia({ video: { ...size, facingMode: { exact: 'environment' } }, audio: false }); }
  catch (e) {
    if (e.name !== 'OverconstrainedError' && e.name !== 'NotFoundError') throw e;
    st.textContent = '뒷카메라를 찾지 못해 기본 카메라로 켰어요';
    return navigator.mediaDevices.getUserMedia({ video: size, audio: false });
  }
}
async function startCam(st) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('이 브라우저에서는 카메라를 쓸 수 없어요. 크롬으로 열어 주세요.');
  st.textContent = '카메라 권한을 허용해 주세요…';
  const stream = await openCamera(st);
  vid.srcObject = stream; await vid.play();
  st.textContent = '손 인식 모델 불러오는 중… (처음엔 10~20초)';
  const Vn = await import(MP + '/vision_bundle.mjs');
  const files = await Vn.FilesetResolver.forVisionTasks(MP + '/wasm');
  for (const delegate of ['GPU', 'CPU']) {
    try { handsModel = await Vn.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: HAND_URL, delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minTrackingConfidence: .5 }); break; }
    catch (err) { if (delegate === 'CPU') throw err; }
  }
  $('cam').style.display = 'block';
}
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function classify(lm) {
  const w = lm[0], ext = f => d2(lm[f * 4 + 4], w) > d2(lm[f * 4 + 1], w) * 1.55;
  const e = [ext(1), ext(2), ext(3), ext(4)], n = e.filter(Boolean).length;
  if (e[0] && !e[1] && !e[2] && !e[3]) return 'gun';
  if (n <= 1) return 'fist';
  if (n >= 3) return 'open';
  return null;
}
function readHands(dt) {
  if (!handsModel || vid.readyState < 2) return;
  const now = performance.now();
  if (vid.currentTime !== lastVT) {
    lastVT = vid.currentTime;
    try { handRes = handsModel.detectForVideo(vid, now); } catch (err) { /* 한 프레임 실패 무시 */ }
    const list = (handRes && handRes.landmarks || []).map(lm => {
      const palm = (d2(lm[0], lm[5]) + d2(lm[0], lm[17]) + d2(lm[5], lm[17])) / 3;
      return { lm, palm, sx: 1 - (lm[0].x + lm[9].x) / 2, sy: (lm[0].y + lm[9].y) / 2, pose: classify(lm) };
    }).sort((a, b) => a.sx - b.sx);
    if (list.length === 1) { const h = list[0]; list.length = 0; list[h.sx < .5 ? 0 : 1] = h; }
    if (list.length && calib.n < calib.need) { calib.palm += list.filter(Boolean).reduce((s, h) => s + h.palm, 0) / list.filter(Boolean).length; calib.n++; if (calib.n === calib.need) calib.palm /= calib.n; }
    const cp = calib.n >= calib.need ? calib.palm : .12;
    H.forEach((h, i) => {
      const d = list[i];
      if (!d) return;
      h.seen = now; h.vis = true;
      if (d.pose && d.pose !== h.cand) { h.cand = d.pose; h.candN = 0; }
      if (d.pose === h.cand && ++h.candN >= 2) h.pose = h.cand;
      const fdt = Math.max(dt, 1 / 60);
      const vy = (d.sy - h.sy) / fdt; h.vyS += (vy - h.vyS) * .35; h.sy = d.sy; h.sx = d.sx;
      const r = d.palm / cp;
      h.off.set((d.sx - .5) * 1.7, (.42 - d.sy) * 2.1, -clamp(.45 + (r - 1) * 1.3, .12, .95));
      const lm = d.lm, sc = d2(lm[0], lm[5]) || .1;
      const tx = lm[8].x + (lm[8].x - lm[5].x) * 1.2, ty = lm[8].y + (lm[8].y - lm[5].y) * 1.2;
      h.gx = clamp(.5 + ((1 - tx) - .5) * 1.8, 0, 1) * innerWidth; h.gy = clamp(.5 + (ty - .5) * 1.8, 0, 1) * innerHeight;
      const td = d2(lm[4], lm[6]) / sc;
      h.trig = clamp((GUN_COCK + .1 - td) / (GUN_COCK + .1 - GUN_FIRE), 0, 1);
      if (h.pose === 'gun' && G.mode === 'battle') {
        if (h.cocked && td < GUN_FIRE) { playerShoot(h); h.cocked = false; } else if (td > GUN_COCK) h.cocked = true;
      }
    });
    drawOverlay();
  }
  H.forEach(h => { if (h.vis && now - h.seen > 280) { h.vis = false; h.vyS = 0; } });
}
function drawOverlay() {
  octx.clearRect(0, 0, 640, 480);
  for (const lm of (handRes && handRes.landmarks) || []) {
    octx.strokeStyle = '#ffd23f'; octx.lineWidth = 3;
    for (const f of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]]) { octx.beginPath(); f.forEach((k, j) => j ? octx.lineTo(lm[k].x * 640, lm[k].y * 480) : octx.moveTo(lm[k].x * 640, lm[k].y * 480)); octx.stroke(); }
  }
  const nm = { open: '손바닥', fist: '주먹', gun: '총' };
  const txt = H.map((h, i) => `${i ? '오른손' : '왼손'} ${h.vis ? (h.anchor ? (h.grab ? '잡는 중' : '짚는 중') : nm[h.pose]) : '안 보임'}`).join(' · ');
  $('camtxt').textContent = txt;
}

/* ================= 내 원숭이 ================= */
const key = {};
function releaseAll() { G.sClimb = null; for (const h of H) { h.anchor = null; h.grab = false; if (h.held) { dropHeld(h); } } }
function dropHeld(h) { const c = h.held; h.held = null; if (c) { c.held = null; c.v.set(0, 0, 0); } }
function pickCoco(p) {
  let best = null, bd = .45;
  for (const c of cocos) { if (c.held) continue; const d = c.m.position.distanceTo(p); if (d < bd) { bd = d; best = c; } }
  if (best) return best;
  if (G.mode === 'adventure' || G.mode === 'battle' || G.mode === 'tag') for (const q of piles) if (q.distanceTo(p) < .75) return spawnCoco(me.id, p, V());
  return null;
}
function updateLocal(dt) {
  const e = me;
  if (!e || !e.alive) return;
  const kb = G.ctrl === 'mouse';
  if (kb) {
    for (let i = 0; i < 2; i++) { const h = H[i]; h.vis = true; h.pose = key.KeyF ? 'fist' : 'open'; h.off.set(i ? .28 : -.28, -.22, -.42); }
  }
  // 손 오프셋 부드럽게
  const k = 1 - Math.pow(.0004, dt);
  for (const h of H) h.offS.lerp(h.off, k);
  const shoulder = V(0, HEADY - .12, 0);
  const W = H.map(h => rotY(h.offS, e.yaw));
  const raw = W.map(w => e.pos.clone().add(shoulder).add(w));
  let sum = V(), n = 0;
  H.forEach((h, i) => {
    if (!h.vis) { if (h.anchor) { h.anchor = null; h.grab = false; } return; }
    if (h.anchor) {
      let rel = false;
      if (h.grab) { if (h.pose !== 'fist') rel = true; }
      else if (raw[i].clone().sub(h.anchor).dot(h.an) > .05) rel = true;
      if (raw[i].distanceTo(h.anchor) > 1.1) rel = true;
      if (rel) { h.anchor = null; h.grab = false; }
    }
    if (!h.anchor && !kb && G.move !== 'simple') {
      if (h.pose === 'fist') {
        if (!h.held) {
          const c = pickCoco(raw[i]);
          if (c && !h.lastFist) { h.held = c; c.held = h; beep(500, .06, .04, 'triangle'); }
          else { const g = grabHit(raw[i]); if (g) { h.anchor = g.pt; h.an = g.n; h.grab = true; } }
        }
      } else if (h.pose === 'open' && G.move === 'gorilla') {
        const s = surfaceHit(raw[i]); if (s) { h.anchor = s.pt; h.an = s.n; h.grab = false; }
      }
      if (h.held && h.pose !== 'fist') { const c = h.held; h.held = null; throwCoco(e, c, h.vel.clone().multiplyScalar(1.5).add(e.vel).clampLength(0, 22)); }
    }
    h.lastFist = h.pose === 'fist';
    if (h.anchor) { sum.add(h.anchor.clone().sub(W[i]).sub(shoulder)); n++; }
  });
  // 키보드 오르기
  let kbClimb = false;
  if (kb && key.KeyF) { const c = nearestClimb(e.pos, e.pos.y); if (c && Math.hypot(c.x - e.pos.x, c.z - e.pos.z) < c.r + R + .45) kbClimb = true; }
  const simClimb = !kb && G.move === 'simple' && simpleControls(e, dt);
  if (n) {
    const target = sum.divideScalar(n), move = target.sub(e.pos);
    const ml = move.length(), mx = 11 * dt; if (ml > mx) move.multiplyScalar(mx / ml);
    e.vel.lerp(move.clone().divideScalar(dt), .5);
    e.pos.add(move); e.anchored = true;
  } else if (kbClimb) {
    e.vel.set(0, (key.KeyW ? 2.6 : 0) - (key.KeyS ? 2.6 : 0), 0); e.pos.addScaledVector(e.vel, dt); e.anchored = true;
    if (G.jumpReq) { const f = rotY(V(0, 0, 1), e.yaw); e.vel.set(f.x * 4, 4.5, f.z * 4); e.anchored = false; }
  } else if (simClimb) {
    e.pos.addScaledVector(e.vel, dt); e.anchored = true;
  } else {
    if (e.anchored) { e.vel.multiplyScalar(1.2).clampLength(0, 11); }
    e.anchored = false;
    // 이동 입력
    let fwd = 0, side = 0;
    if (kb) { fwd = (key.KeyW ? 1 : 0) - (key.KeyS ? 1 : 0); side = (key.KeyD ? 1 : 0) - (key.KeyA ? 1 : 0); }
    else if (G.move === 'simple') fwd = G.simpleRun ? 1 : 0;
    else if (G.move === 'easy') {
      const sw = H.filter(h => h.vis && h.pose !== 'gun').map(h => Math.abs(h.vyS));
      const swing = sw.length ? sw.reduce((a, b) => a + b, 0) / sw.length : 0;
      fwd = clamp((swing - .35) * 2.2, 0, 1);
    }
    if (fwd || side) {
      const f = rotY(V(side, 0, -fwd), e.yaw), sp = kb ? 5 : G.move === 'simple' ? 5.2 : 6.5;
      moveTowardVel(e, f.x, f.z, sp, dt);
    } else if (e.onGround) { const fr = Math.exp(-(G.move === 'gorilla' && !kb ? 4 : 10) * dt); e.vel.x *= fr; e.vel.z *= fr; }
    // 점프
    const both = H.every(h => h.vis && h.vyS < -2.4 && h.sy < .45);
    if (e.onGround && G.t > G.jumpReady && ((kb && G.jumpReq) || (!kb && G.move !== 'simple' && both) || (!kb && G.move === 'simple' && G.simpleJump))) { e.vel.y = 6.2; G.jumpReady = G.t + .6; whoosh(); }
    e.vel.y -= GRAV * dt;
    e.pos.addScaledVector(e.vel, dt);
  }
  G.jumpReq = false;
  collideBody(e, kbClimb || simClimb);
  // 방향 돌리기 (두 손을 같은 쪽 가장자리로)
  if (!kb && G.move !== 'simple') {
    const vis = H.filter(h => h.vis && !h.anchor && h.pose !== 'gun');
    let tx = 0;
    if (vis.length === 2) { const a = vis[0].sx - .5, b = vis[1].sx - .5; if (Math.sign(a) === Math.sign(b)) tx = Math.abs(a) < Math.abs(b) ? a : b; }
    else if (vis.length === 1) tx = vis[0].sx - .5;
    e.yaw -= Math.sign(tx) * clamp((Math.abs(tx) - .2) / .15, 0, 1) * 2.2 * dt;
    const climbing = H.some(h => h.anchor && h.grab) && e.vel.y > .3;
    G.pitch += ((climbing ? .3 : -.05) - G.pitch) * Math.min(1, dt * 2);
  }
  // 손 월드 위치
  H.forEach((h, i) => {
    h.prevWorld.copy(h.world);
    h.world.copy(h.anchor ? h.anchor : clampOut(e.pos.clone().add(shoulder).add(rotY(h.offS, e.yaw))));
    const v = h.world.clone().sub(h.prevWorld).divideScalar(Math.max(dt, 1e-3));
    h.vel.lerp(v, .4);
    if (h.held) h.held.m.position.copy(h.world);
    e.hands[i].copy(h.world);
  });
  // 키보드: E로 코코넛
  if (kb && G.eReq) {
    G.eReq = false; const h = H[1];
    if (h.held) { const c = h.held; h.held = null; const dir = V(); cam.getWorldDirection(dir); throwCoco(e, c, dir.multiplyScalar(15).add(V(0, 3, 0))); }
    else { const p = e.pos.clone(); let c = null, bd = 1.6; for (const q of cocos) if (!q.held && q.m.position.distanceTo(p) < bd) { bd = q.m.position.distanceTo(p); c = q; } if (!c) for (const q of piles) if (q.distanceTo(p) < 1.8) { c = spawnCoco(e.id, h.world, V()); break; } if (c) { h.held = c; c.held = h; beep(500, .06, .04, 'triangle'); } }
  }
  if (G.ctrl === 'mouse' && G.hold && G.mode === 'battle') playerShoot(null);
  // 바나나 수집
  if (G.mode === 'adventure' && G.adv && !G.adv.done) {
    for (const b of bananas) {
      if (b.got) continue;
      if (b.p.distanceTo(e.pos) < .6 || H.some(h => h.vis && b.p.distanceTo(h.world) < .45)) {
        b.got = true; scene.remove(b.m); G.adv.got++; particles(b.p, 16, 0xffd23f, 2.5, .08, .6, -4); beep(1046, .08, .05, 'triangle'); setTimeout(() => beep(1568, .1, .05, 'triangle'), 80);
        if (G.adv.got >= BANANAS) endAdventure();
      }
    }
  }
}
/* 아주 쉬움 조작: 손바닥 = 달리기, 손 위치 = 방향, 주먹 = 자동 오르기·코코넛, 손 휙 = 점프 */
function nearClimbable(p, range) {
  let best = null, bd = range;
  for (const c of cyls) { if (p.y < c.y0 - 1 || p.y > c.y1 + .5) continue; const d = Math.hypot(c.x - p.x, c.z - p.z) - c.r - R; if (d < bd) { bd = d; best = c; } }
  return best;
}
function aimAt(maxAng = .35) {
  const dir = V(); cam.getWorldDirection(dir);
  let best = null, ba = maxAng;
  for (const o of ents.values()) {
    if (o === me || !o.alive) continue;
    const to = o.pos.clone().sub(cam.position), a = to.angleTo(dir);
    if (a < ba && to.length() < 30 && los(cam.position, o.pos)) { ba = a; best = o; }
  }
  return best;
}
function lobVel(from, to) {
  const d = to.clone().sub(from), hd = Math.hypot(d.x, d.z) || 1, T = clamp(hd / 14, .3, 1.3);
  return V(d.x / T, (d.y + .5 * GRAV * T * T) / T, d.z / T);
}
function simpleControls(e, dt) {
  const vis = H.filter(h => h.vis);
  for (const h of H) if (h.pose !== 'fist') h.sFist = false;
  if (vis.length) {
    const ax = vis.reduce((s, h) => s + h.sx, 0) / vis.length - .5;
    const t = Math.sign(ax) * clamp((Math.abs(ax) - .07) / .26, 0, 1);
    if (!G.sClimb) e.yaw -= t * 2.3 * dt;
  }
  G.simpleJump = vis.some(h => h.vyS < -1.8 && h.pose !== 'gun');
  const fistH = vis.find(h => h.pose === 'fist');
  G.simpleRun = !fistH && vis.some(h => h.pose === 'open' || h.pose === 'gun');
  for (const h of H) if (h.held && h.pose !== 'fist') {
    const c = h.held; h.held = null;
    const tgt = aimAt(.4), dir = V(); cam.getWorldDirection(dir);
    throwCoco(e, c, tgt ? lobVel(c.m.position, tgt.pos) : dir.multiplyScalar(15).add(V(0, 3, 0)));
  }
  if (!fistH) {
    if (G.sClimb) { const c = G.sClimb, o = V(e.pos.x - c.x, 0, e.pos.z - c.z).normalize(); e.vel.set(o.x * 2.6, 3.2, o.z * 2.6); G.sClimb = null; }
    return false;
  }
  if (fistH.held) return false;
  if (!fistH.sFist) {
    fistH.sFist = true;
    if (!G.sClimb) {
      let c = null, bd = 1.7;
      for (const q of cocos) if (!q.held && q.m.position.distanceTo(e.pos) < bd) { bd = q.m.position.distanceTo(e.pos); c = q; }
      if (!c) for (const q of piles) if (Math.hypot(q.x - e.pos.x, q.z - e.pos.z) < 1.9) { c = spawnCoco(e.id, fistH.world, V()); break; }
      if (c) { fistH.held = c; c.held = fistH; beep(500, .06, .04, 'triangle'); return false; }
    }
  }
  let c = G.sClimb;
  if (!c) { c = nearClimbable(e.pos, 1.7); if (c) { G.sClimb = c; beep(330, .08, .04, 'triangle', 500); } }
  if (!c) return false;
  const dx = e.pos.x - c.x, dz = e.pos.z - c.z, d = Math.hypot(dx, dz) || 1, want = c.r + R + .05;
  const k = Math.min(1, dt * 8);
  e.pos.x += (c.x + dx / d * want - e.pos.x) * k; e.pos.z += (c.z + dz / d * want - e.pos.z) * k;
  e.yaw += angDiff(e.yaw, Math.atan2(dx, dz)) * k;
  e.vel.set(0, e.pos.y < c.y1 - .5 ? 2.8 : 0, 0);
  G.pitch += (.35 - G.pitch) * Math.min(1, dt * 3);
  return true;
}
function playerShoot(h) {
  const e = me;
  if (!G.running || !e || !e.alive || G.mode !== 'battle' || G.t < e.fireT) return;
  e.fireT = G.t + .14;
  const ndc = h ? new THREE.Vector2(h.gx / innerWidth * 2 - 1, -(h.gy / innerHeight * 2 - 1)) : new THREE.Vector2(0, 0);
  ray.setFromCamera(ndc, cam);
  const origin = ray.ray.origin.clone(); let dir = ray.ray.direction.clone();
  if (G.ctrl === 'cam') {
    let best = null, ba = .12;
    for (const o of ents.values()) { if (o === e || !o.alive) continue; const to = o.pos.clone().sub(origin), a = to.angleTo(dir); if (a < ba && los(origin, o.pos)) { ba = a; best = o; } }
    if (best) dir = best.pos.clone().sub(origin).normalize();
  }
  G.hmAt = h ? [h.gx, h.gy] : [innerWidth / 2, innerHeight / 2];
  const gi = h ? H.indexOf(h) : 1;
  fire(e, origin, dir, fp.guns[gi].localToWorld(V(0, 0, .2)));
}

/* ================= 온라인 ================= */
const net = { peer: null, conns: [], host: null };
function loadPeerLib() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = PEER_JS; s.onload = res; s.onerror = () => rej(new Error('온라인 모듈을 불러오지 못했어요.')); document.head.appendChild(s); });
}
function genCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.random() * A.length | 0]; return s; }
function hostRoom() {
  return new Promise((res, rej) => {
    const code = genCode(), peer = new Peer('mkjg-' + code); let opened = false;
    peer.on('open', id => { opened = true; G.myId = id; G.code = code; G.isHost = true; net.peer = peer; res(); });
    peer.on('error', err => { if (!opened) { peer.destroy(); rej(err); } else if (err.type === 'network' || err.type === 'server-error') note('온라인 서버 연결이 불안정해요'); });
    peer.on('connection', conn => {
      conn.on('open', () => { net.conns.push(conn); conn.send({ t: 'hello', mode: G.mode, round: G.roundMsg }); feed('새 원숭이가 들어왔어요'); });
      conn.on('data', d => { onNet(d); relay(d, conn); });
      conn.on('close', () => { net.conns = net.conns.filter(c => c !== conn); dropOwner(conn.peer); relay({ t: 'leave', owner: conn.peer }, null); });
    });
  });
}
function joinRoom(code) {
  return new Promise((res, rej) => {
    const peer = new Peer();
    const to = setTimeout(() => { peer.destroy(); rej(new Error('연결 시간이 초과됐어요. 코드와 네트워크를 확인해 주세요.')); }, 15000);
    peer.on('open', id => {
      G.myId = id;
      const conn = peer.connect('mkjg-' + code, { reliable: true });
      conn.on('data', d => {
        if (d && d.t === 'hello' && !net.host) { clearTimeout(to); net.host = conn; net.peer = peer; G.code = code; G.mode = ['tag', 'battle'].includes(d.mode) ? d.mode : 'tag'; G.pendingRound = d.round; res(); return; }
        onNet(d);
      });
      conn.on('close', () => { for (const e of [...ents.values()]) if (e.owner !== G.myId) removeEnt(e); banner('방이 닫혔어요', 2500); $('room').textContent = '방이 닫혔어요 — 나가기를 눌러 주세요'; });
    });
    peer.on('error', err => { clearTimeout(to); peer.destroy(); rej(err.type === 'peer-unavailable' ? new Error('그 코드의 방을 찾을 수 없어요.') : err); });
  });
}
function netSend(m) {
  if (!G.online) return;
  if (G.isHost) { for (const c of net.conns) if (c.open) c.send(m); } else if (net.host && net.host.open) net.host.send(m);
}
function relay(m, src) { for (const c of net.conns) if (c !== src && c.open) c.send(m); }
function dropOwner(o) { for (const e of [...ents.values()]) if (e.owner === o) removeEnt(e); }
const num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d;
const vec = a => Array.isArray(a) ? V(num(a[0]), num(a[1]), num(a[2])) : V();
function onNet(m) {
  if (!m || typeof m !== 'object' || !G.running) return;
  if (m.t === 'st' && Array.isArray(m.e)) {
    const now = performance.now();
    for (const s of m.e) {
      if (!s || typeof s.id !== 'string' || s.o === G.myId) continue;
      let e = ents.get(s.id);
      if (!e) { e = makeEnt({ id: s.id, owner: String(s.o), name: String(s.n || '?').slice(0, 14), kind: s.k === 'bot' ? 'bot' : 'human', fur: num(s.f, FUR[0]), acc: num(s.c, ACC[0]), local: false }); e.pos.copy(vec(s.p)); }
      e.netPos.copy(vec(s.p)); e.netYaw = num(s.y);
      if (Array.isArray(s.h)) { e.netHands[0].set(num(s.h[0]), num(s.h[1]), num(s.h[2])); e.netHands[1].set(num(s.h[3]), num(s.h[4]), num(s.h[5])); }
      e.hp = num(s.hp, 100); e.k = num(s.K); e.d = num(s.D); e.sc = num(s.S);
      if (!!s.it !== e.it) { e.it = !!s.it; setItLook(e); }
      if (!s.a && e.alive) e.alive = false; else if (s.a && !e.alive) { e.alive = true; e.pos.copy(e.netPos); e.av.g.rotation.z = 0; }
      e.lastSeen = now;
    }
  } else if (m.t === 'hit') { const e = ents.get(m.id); if (e && e.owner === G.myId) applyDamage(e, clamp(num(m.dmg), 0, 100), String(m.by)); }
  else if (m.t === 'kill') onKill({ victim: String(m.victim), by: String(m.by) });
  else if (m.t === 'shot') { const a = vec(m.a); tracer(a, vec(m.b)); pew(a); }
  else if (m.t === 'coco') { const c = spawnCoco(String(m.by), vec(m.p), vec(m.v)); c.by = String(m.by); whoosh(); }
  else if (m.t === 'tag') onTag({ id: String(m.id), by: String(m.by) });
  else if (m.t === 'round') applyRound({ t: 'round', it: String(m.it), n: num(m.n) });
  else if (m.t === 'win') onWin(m);
  else if (m.t === 'leave') dropOwner(String(m.owner));
}
function netTick(dt) {
  if (!G.online) return;
  G.netT -= dt; if (G.netT > 0) return; G.netT = 1 / 15;
  const list = [];
  for (const x of ents.values()) if (x.owner === G.myId) list.push({ id: x.id, o: x.owner, n: x.name, k: x.kind, f: x.fur, c: x.acc, p: arr(x.pos), y: +x.yaw.toFixed(3), h: [...arr(x.hands[0]), ...arr(x.hands[1])], hp: x.hp, a: x.alive, it: x.it, K: x.k, D: x.d, S: Math.round(x.sc) });
  netSend({ t: 'st', e: list });
}

/* ================= 진행 ================= */
function updateEnts(dt) {
  const now = performance.now();
  for (const e of [...ents.values()]) {
    if (e.owner === G.myId) {
      if (!e.alive) { if (G.t > e.respawnAt) respawn(e); }
      else if (e.ai) updateAI(e, dt);
      if (G.mode === 'tag' && G.round && !G.round.over && !e.it) e.sc += dt;
    } else {
      if (now - e.lastSeen > 5000) { removeEnt(e); continue; }
      if (e.pos.distanceTo(e.netPos) > 6) e.pos.copy(e.netPos); else e.pos.lerp(e.netPos, 1 - Math.pow(.0005, dt));
      e.yaw += angDiff(e.yaw, e.netYaw) * Math.min(1, dt * 12);
      for (let i = 0; i < 2; i++) e.hands[i].lerp(e.netHands[i], 1 - Math.pow(.0005, dt));
    }
    setItLook(e);
    animMonkey(e, dt);
  }
  if (G.mode === 'tag') { checkTags(); roundTick(); }
}
const aimRay = new THREE.Raycaster();
function updateCamera(dt) {
  if (me) {
    cam.position.set(me.pos.x, me.pos.y + (me.alive ? HEADY : .05), me.pos.z);
    cam.rotation.set(me.alive ? G.pitch : -.1, me.yaw, me.alive ? 0 : .6);
    if (G.shake > 0) { cam.position.x += rnd(-1, 1) * G.shake * .1; cam.position.y += rnd(-1, 1) * G.shake * .1; G.shake = Math.max(0, G.shake - dt * 1.5); }
    cam.updateMatrixWorld();
    const camMode = G.ctrl === 'cam';
    for (let i = 0; i < 2; i++) {
      const h = H[i], show = me.alive && h.vis;
      fp.hands[i].visible = fp.arms[i].visible = show;
      const gunOn = show && G.mode === 'battle' && (camMode ? h.pose === 'gun' : i === 1);
      fp.guns[i].visible = gunOn;
      if (!show) continue;
      const sh = cam.localToWorld(V(i ? .26 : -.26, -.38, .1));
      poseArm(fp.arms[i], sh, h.world);
      fp.hands[i].position.copy(h.world);
      const mat = fp.hands[i].material;
      if (h.anchor) mat.emissive.setHex(h.grab ? 0x5a4200 : 0x0a2a5a); else mat.emissive.setHex(0);
      if (h.pose === 'fist') fp.hands[i].scale.set(.95, .95, .95); else fp.hands[i].scale.set(1.15, .7, 1.3);
      fp.hands[i].quaternion.copy(cam.quaternion);
      if (gunOn) {
        const ndc = camMode ? new THREE.Vector2(h.gx / innerWidth * 2 - 1, -(h.gy / innerHeight * 2 - 1)) : new THREE.Vector2(0, 0);
        aimRay.setFromCamera(ndc, cam);
        fp.guns[i].position.copy(h.world);
        fp.guns[i].lookAt(aimRay.ray.at(30, V()));
        fp.guns[i].updateMatrixWorld();
      }
    }
  } else {
    cam.position.set(Math.sin(G.t * .05) * 24, 7, Math.cos(G.t * .05) * 24);
    cam.lookAt(0, 2, 0);
  }
  sky.position.copy(cam.position);
}

/* ================= 화면 ================= */
function banner(t, ms = 1400) { const b = $('banner'); b.textContent = t; b.style.opacity = 1; clearTimeout(banner.h); banner.h = setTimeout(() => b.style.opacity = 0, ms); }
function note(t) { $('note').textContent = t; clearTimeout(note.h); note.h = setTimeout(() => $('note').textContent = '', 1600); }
function feed(t) { const f = $('feed'), d = document.createElement('div'); d.textContent = t; f.prepend(d); while (f.children.length > 5) f.lastChild.remove(); setTimeout(() => d.remove(), 5000); }
function hitMarker(kill) {
  const h = $('hm'); h.classList.toggle('kill', kill); h.style.opacity = 1;
  const [x, y] = G.hmAt || [innerWidth / 2, innerHeight / 2]; h.style.transform = `translate(${x}px,${y}px)`;
  beep(kill ? 1200 : 1800, .05, .04); clearTimeout(hitMarker.h); hitMarker.h = setTimeout(() => h.style.opacity = 0, 140);
}
const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function renderBoard() {
  const list = [...ents.values()];
  const tag = G.mode === 'tag';
  list.sort(tag ? (a, b) => b.sc - a.sc : (a, b) => b.k - a.k || a.d - b.d);
  const t = document.createElement('table');
  t.innerHTML = tag ? '<thead><tr><th>원숭이</th><th>상태</th><th>생존</th></tr></thead>' : '<thead><tr><th>원숭이</th><th>명중</th><th>기절</th></tr></thead>';
  const tb = document.createElement('tbody');
  for (const e of list) {
    const tr = document.createElement('tr');
    tr.className = (e === me ? 'me ' : '') + (tag && e.it ? 'it' : '');
    const n = document.createElement('td'), dot = document.createElement('span');
    dot.className = 'dot'; dot.style.background = '#' + new THREE.Color(e.acc).getHexString();
    n.append(dot, document.createTextNode(e.name));
    const a = document.createElement('td'), b = document.createElement('td');
    if (tag) { a.textContent = e.it ? '술래' : '도망'; b.textContent = Math.round(e.sc) + '초'; } else { a.textContent = e.k; b.textContent = e.d; }
    tr.append(n, a, b); tb.append(tr);
  }
  t.append(tb); $('board').replaceChildren(t);
}
function updateHud(dt) {
  G.vig = Math.max(0, G.vig - dt * 1.8);
  $('vig').style.opacity = me ? (G.mode === 'battle' && !me.alive ? .6 : G.vig) : 0;
  if (!me || G.demo) return;
  const big = $('big'), sub = $('sub');
  $('hpwrap').classList.toggle('hidden', G.mode !== 'battle');
  if (G.mode === 'tag') {
    big.className = me.it ? 'it' : 'safe';
    big.textContent = me.it ? '술래! 잡으러 가요' : '도망쳐요!';
    const r = G.round;
    sub.textContent = r ? (r.over ? '다음 라운드 준비 중' : `라운드 남은 시간 ${fmtT(Math.max(0, ROUND_T - (G.t - r.start)))} · 생존 ${Math.round(me.sc)}초`) : '다른 원숭이를 기다리는 중';
  } else if (G.mode === 'battle') {
    big.className = ''; big.textContent = `체력 ${me.hp}`;
    $('hpfill').style.width = me.hp + '%';
    sub.textContent = H.some(h => h.held) ? '코코넛을 들고 있어요' : '코코넛 더미에서 주먹으로 집기';
  } else if (G.adv) {
    big.className = ''; big.textContent = `바나나 ${G.adv.got} / ${BANANAS}`;
    sub.textContent = `남은 시간 ${fmtT(Math.max(0, G.adv.end - G.t))}`;
    if (!G.adv.done && G.t > G.adv.end) endAdventure();
  }
  $('board').classList.toggle('hidden', G.mode === 'adventure');
  G.boardT -= dt; if (G.boardT <= 0 && G.mode !== 'adventure') { G.boardT = .25; renderBoard(); }
  const camMode = G.ctrl === 'cam';
  H.forEach((h, i) => {
    const show = me.alive && G.mode === 'battle' && (camMode ? h.vis && h.pose === 'gun' : i === 0 && G.locked);
    const x = camMode ? h.gx : innerWidth / 2, y = camMode ? h.gy : innerHeight / 2;
    h.el.style.display = show ? 'block' : 'none';
    h.el.style.transform = `translate(${x}px,${y}px)`;
    h.el.style.setProperty('--t', (camMode ? h.trig * 100 : 0) + '%');
  });
  $('calmsg').classList.toggle('hidden', !(camMode && G.move !== 'simple' && calib.n < calib.need));
  const gd = $('guide');
  gd.classList.toggle('hidden', !(camMode && G.move === 'simple' && me.alive));
  if (camMode && G.move === 'simple') {
    const vis = H.filter(h => h.vis).length;
    const now = !vis ? '손이 안 보여요 — 손바닥을 카메라에 보여 주세요' : G.sClimb ? '나무 오르는 중 — 손을 펴면 뛰어내려요' : H.some(h => h.held) ? '코코넛 들고 있음 — 손을 펴면 던져요' : G.simpleRun ? '달리는 중' : '멈춤';
    gd.textContent = now + '  ·  ✋ 달리기  ✊ 멈춤·오르기·줍기  ↔ 손 옮겨 방향  ☝ 휙 올려 점프';
  }
}
function endAdventure() {
  G.adv.done = true; G.running = false;
  let best = 0; try { best = +localStorage.getItem('mk-best') || 0; if (G.adv.got > best) { localStorage.setItem('mk-best', G.adv.got); } } catch (e) {}
  $('endscore').textContent = `바나나 ${G.adv.got}개`;
  $('endline').textContent = G.adv.got >= BANANAS ? `전부 모았어요! 걸린 시간 ${fmtT(G.t - G.adv.start)}` : `최고 기록 ${Math.max(best, G.adv.got)}개`;
  $('endp').classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

/* ================= 입력 ================= */
addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') return;
  key[ev.code] = true;
  if (!G.running) return;
  if (ev.code === 'Space') { ev.preventDefault(); G.jumpReq = true; }
  if (ev.code === 'KeyE') G.eReq = true;
});
addEventListener('keyup', ev => { key[ev.code] = false; });
addEventListener('blur', () => { for (const k in key) key[k] = false; G.hold = false; });
canvas.addEventListener('click', () => { if (G.running && G.ctrl === 'mouse' && !G.locked) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } });
document.addEventListener('pointerlockchange', () => { G.locked = document.pointerLockElement === canvas; $('lockmsg').classList.toggle('hidden', !G.running || G.ctrl !== 'mouse' || G.locked); });
addEventListener('mousemove', ev => { if (!G.locked || !me) return; me.yaw -= ev.movementX * .0022; G.pitch = clamp(G.pitch - ev.movementY * .0022, -1.3, 1.3); });
addEventListener('mousedown', ev => { if (!G.locked) return; if (ev.button === 0) { G.hold = true; playerShoot(null); } if (ev.button === 2) G.eReq = true; });
addEventListener('mouseup', ev => { if (ev.button === 0) G.hold = false; });
addEventListener('contextmenu', ev => { if (G.running) ev.preventDefault(); });
$('bCal').addEventListener('click', () => { calib.n = 0; calib.palm = 0; });
$('bQuit').addEventListener('click', () => location.reload());
$('bMenu').addEventListener('click', () => location.reload());
$('bRetry').addEventListener('click', () => { $('endp').classList.add('hidden'); beginAdventure(); });

/* ================= 시작 ================= */
try { $('name').value = localStorage.getItem('mk-name') || '원숭이' + (Math.random() * 90 + 10 | 0); } catch (e) { $('name').value = '원숭이' + (Math.random() * 90 + 10 | 0); }
const startBtns = ['bAI', 'bHost', 'bJoin'].map($);
function syncModeUI() { const adv = document.querySelector('input[name=mode]:checked').value === 'adventure'; $('bHost').disabled = adv; $('bJoin').disabled = adv; }
document.querySelectorAll('input[name=mode]').forEach(r => r.addEventListener('change', syncModeUI)); syncModeUI();
function errMsg(e) {
  if (!e) return '시작하지 못했어요.';
  if (e.name === 'NotAllowedError') return '카메라 권한이 거부됐어요. 주소창의 카메라 아이콘에서 허용해 주세요.';
  if (e.name === 'NotFoundError') return '카메라를 찾지 못했어요. 키보드·마우스로 해 보세요.';
  if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') return '온라인 서버에 연결하지 못했어요. 잠시 후 다시 해 보세요.';
  if (e.type === 'browser-incompatible') return '이 브라우저는 온라인을 지원하지 않아요. 크롬으로 열어 주세요.';
  return e.message || '시작하지 못했어요.';
}
function clearWorld() {
  for (const e of [...ents.values()]) removeEnt(e);
  for (const c of cocos) scene.remove(c.m); cocos.length = 0;
  for (const h of H) { h.anchor = null; h.held = null; }
}
function beginAdventure() {
  clearWorld();
  me = makeEnt({ id: 'me:p', owner: 'me', name: G.name, kind: 'human', fur: FUR[0], acc: ACC[0], local: true });
  me.av.g.visible = false; respawn(me); me.pos.set(0, R, 6); me.yaw = 0;
  setupBananas();
  G.adv = { got: 0, start: G.t, end: G.t + ADV_T, done: false };
  G.running = true;
  banner('황금 바나나 40개를 모아요!', 2200);
}
async function start(kind) {
  if (G.starting) return;
  G.starting = true; startBtns.forEach(b => b.disabled = true);
  const st = $('status'); st.textContent = '';
  G.name = ($('name').value.trim() || '원숭이').slice(0, 10);
  try { localStorage.setItem('mk-name', G.name); } catch (e) {}
  G.ctrl = document.querySelector('input[name=ctrl]:checked').value;
  G.move = document.querySelector('input[name=move]:checked').value;
  G.diff = DIFF[$('diff').value] || DIFF.normal;
  const mode = document.querySelector('input[name=mode]:checked').value;
  initAudio();
  try {
    if (kind === 'join') { const c = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) throw new Error('방 코드 4글자를 입력해 주세요.'); }
    if (G.ctrl === 'cam' && !handsModel) await startCam(st);
    if (kind !== 'ai') { st.textContent = '온라인 서버에 연결하는 중…'; await loadPeerLib(); }
    if (kind === 'host') { G.mode = mode; for (let i = 0; ; i++) { try { await hostRoom(); break; } catch (e) { if (e.type !== 'unavailable-id' || i >= 3) throw e; } } }
    else if (kind === 'join') await joinRoom($('code').value.trim().toUpperCase());
  } catch (e) { st.textContent = errMsg(e); G.starting = false; startBtns.forEach(b => b.disabled = false); syncModeUI(); return; }
  G.demo = false; G.round = null; G.roundMsg = null;
  if (kind === 'ai') { G.mode = mode; G.myId = 'me'; }
  G.online = kind !== 'ai';
  calib.n = 0; calib.palm = 0;
  $('start').classList.add('hidden'); $('hud').classList.remove('hidden');
  if (G.ctrl === 'mouse') $('lockmsg').classList.remove('hidden');
  G.starting = false;
  if (G.mode === 'adventure') { $('room').textContent = '정글 모험'; beginAdventure(); return; }
  clearWorld();
  me = makeEnt({ id: G.myId + ':p', owner: G.myId, name: G.name, kind: 'human', fur: kind === 'ai' ? FUR[0] : FUR[hashIdx(G.myId, FUR.length)], acc: kind === 'ai' ? ACC[0] : ACC[hashIdx(G.myId + 'a', ACC.length)], local: true });
  me.av.g.visible = false; respawn(me);
  const nb = kind === 'ai' ? +$('bots').value : kind === 'host' ? +$('obots').value : 0;
  for (let i = 0; i < nb; i++) makeBot(i);
  $('room').textContent = kind === 'ai' ? MODE_NAME[G.mode] : kind === 'host' ? `${MODE_NAME[G.mode]} · 방 코드 ${G.code}` : `${MODE_NAME[G.mode]} · 방 ${G.code} 참가 중`;
  G.running = true;
  if (G.mode === 'tag') { if (kind === 'join') { if (G.pendingRound) applyRound(G.pendingRound); } else if (ents.size >= 2) newRound(); else banner('친구가 들어오면 술래잡기가 시작돼요', 2500); }
  else banner('바나나 대전 시작!');
}
$('bAI').addEventListener('click', () => start('ai'));
$('bHost').addEventListener('click', () => start('host'));
$('bJoin').addEventListener('click', () => start('join'));
$('code').addEventListener('keydown', ev => { if (ev.key === 'Enter') start('join'); });

/* 메뉴 뒤 배경: AI 원숭이들의 술래잡기 */
G.mode = 'tag';
for (let i = 0; i < 6; i++) makeBot(i);
newRound();

/* ================= 루프 ================= */
let last = performance.now();
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (t - last) / 1000); last = t; G.t += dt;
  if (G.running || G.demo) {
    if (G.running && G.ctrl === 'cam') readHands(dt);
    if (G.running) updateLocal(dt);
    updateEnts(dt);
    updateCocos(dt);
    if (G.running) netTick(dt);
    if (G.online && G.isHost && G.mode === 'tag' && !G.round && ents.size >= 2) newRound();
  }
  for (const b of bananas) if (!b.got) { b.m.rotation.y += dt * 2; b.m.position.y = b.p.y + Math.sin(G.t * 2 + b.p.x) * .06; }
  updateFx(dt);
  updateCamera(dt);
  updateHud(dt);
  renderer.render(scene, cam);
}
requestAnimationFrame(loop);
window.__mk = { G, ents, H, get me() { return me; } };
