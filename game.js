import * as THREE from 'three';

/* ================= 기본 도구 ================= */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const arr = v => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const POSE_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const PEER_JS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const ARENA = 34, EYE = 1.62, CROUCH_EYE = 1.05, SPEED = 5, MAX_HP = 100, MAG = 15, NADES = 3;
const GAIN = 1.8, FIRE_T = 0.38, COCK_T = 0.55;
const COLORS = [0x2f6fd6, 0xc8362b, 0x2f9a4c, 0xd19a22, 0x7b44c9, 0x23a5a8, 0xd0559a, 0x6d6d6d];
const BOT_NAMES = ['알파', '브라보', '찰리', '델타', '에코', '폭스트롯', '골프', '호텔'];
const DIFF = { easy: { spread: .08, react: .9, rof: .7 }, normal: { spread: .045, react: .5, rof: .45 }, hard: { spread: .022, react: .25, rof: .3 } };
const SPAWNS = [[-30, -30], [30, 30], [-30, 30], [30, -30], [0, -31], [0, 31], [-31, 0], [31, 0]];

const G = { mode: null, ctrl: 'mouse', running: false, myId: 'me', isHost: false, code: '', diff: DIFF.normal, autoFire: false, t: 0, eye: EYE, shake: 0, vig: 0, netT: 0, boardT: 0, jumpReq: false, locked: false, hold: false, recoil: 0, flashT: 0 };
let me = null;

/* ================= 렌더러·장면 ================= */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcdd7e0, 50, 190);
const cam = new THREE.PerspectiveCamera(72, 1, 0.05, 700);
cam.rotation.order = 'YXZ';
scene.add(cam);
function resize() { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 v;void main(){float h=v.y;vec3 top=vec3(.24,.48,.82),hor=vec3(.80,.86,.91),low=vec3(.60,.63,.60);vec3 c=h>0.?mix(hor,top,pow(clamp(h,0.,1.),.55)):mix(hor,low,clamp(-h*5.,0.,1.));vec3 s=normalize(vec3(.6,.67,.37));float d=max(dot(v,s),0.);c+=vec3(1.,.92,.75)*pow(d,500.)*3.+vec3(1.,.85,.6)*pow(d,8.)*.18;gl_FragColor=vec4(c,1.);}'
}));
sky.renderOrder = -1;
scene.add(sky);

scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x5c5446, 0.9));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
sun.position.set(42, 47, 26);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 170 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

/* ================= 텍스처 (직접 그림) ================= */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
function speckle(g, w, h, n, a) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() < .5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}
const T = {
  ground: canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#77756f'; g.fillRect(0, 0, w, h); speckle(g, w, h, 12000, .22);
    for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(40,38,34,${rnd(.04, .1)})`; g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), rnd(30, 90), rnd(20, 60), rnd(0, 3), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(30,30,30,.4)'; g.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) { g.beginPath(); let x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); for (let j = 0; j < 7; j++) { x += rnd(-28, 28); y += rnd(-28, 28); g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = 'rgba(25,25,25,.55)'; g.lineWidth = 4; g.strokeRect(0, 0, w, h);
  }),
  grass: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5d7438'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { g.fillStyle = `hsl(${rnd(70, 100)},${rnd(25, 45)}%,${rnd(22, 40)}%)`; g.fillRect(rnd(0, w), rnd(0, h), 1, rnd(2, 5)); }
  }),
  concrete: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a8a59f'; g.fillRect(0, 0, w, h); speckle(g, w, h, 6000, .2);
    g.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 12; i++) g.fillRect(rnd(0, w), rnd(0, h * .2) + h * .8, rnd(2, 5), rnd(20, 50));
    g.strokeStyle = 'rgba(40,40,40,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(0, 1); g.lineTo(w, 1); g.moveTo(w / 2, 0); g.lineTo(w / 2, h / 2); g.moveTo(1, h / 2); g.lineTo(1, h); g.stroke();
  }),
  metal: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d8d8d6'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, 'rgba(0,0,0,.25)'); gr.addColorStop(.3, 'rgba(255,255,255,.25)'); gr.addColorStop(.7, 'rgba(0,0,0,.05)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = gr; g.fillRect(x, 0, 32, h); }
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(110,55,20,${rnd(.05, .3)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 8)); }
  }),
  wood: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#9b7146'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) { g.fillStyle = `hsl(30,${rnd(30, 45)}%,${rnd(32, 42)}%)`; g.fillRect(0, y, w, 30); for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(60,35,15,.25)'; g.fillRect(rnd(0, w), y + rnd(0, 30), rnd(20, 80), 1); } }
    g.strokeStyle = '#5c3e22'; g.lineWidth = 22; g.strokeRect(11, 11, w - 22, h - 22);
    g.lineWidth = 18; g.beginPath(); g.moveTo(20, 20); g.lineTo(w - 20, h - 20); g.stroke();
  }),
  windows: canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#8f9399'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1500, .15);
    for (let y = 10; y < h; y += 32) for (let x = 8; x < w; x += 30) { g.fillStyle = Math.random() < .2 ? '#c9c2a4' : `rgb(${rnd(45, 70)},${rnd(60, 80)},${rnd(80, 100)})`; g.fillRect(x, y, 18, 20); }
  })
};

function scaleUV(geo, sx, sy, sz, s) {
  const uv = geo.attributes.uv, dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / s, uv.getY(k) * dims[f][1] / s); }
}

/* ================= 경기장 ================= */
const walls = [], wallMeshes = [];
const matCache = {};
const getMat = (k, make) => matCache[k] || (matCache[k] = make());
function addBox(type, x, z, sx, sy, sz, color, solid = true) {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  scaleUV(geo, sx, sy, sz, type === 'crate' ? sx : type === 'bld' ? 10 : 2.6);
  let m;
  if (type === 'con') m = getMat('con' + color, () => new THREE.MeshStandardMaterial({ map: T.metal, color, roughness: .55, metalness: .35 }));
  else if (type === 'crate') m = getMat('crate', () => new THREE.MeshStandardMaterial({ map: T.wood, roughness: .85 }));
  else if (type === 'bld') m = getMat('bld' + color, () => new THREE.MeshStandardMaterial({ map: T.windows, color, roughness: .8 }));
  else m = getMat('wall', () => new THREE.MeshStandardMaterial({ map: T.concrete, roughness: .92 }));
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, sy / 2, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  if (solid) { wallMeshes.push(mesh); walls.push({ minx: x - sx / 2, maxx: x + sx / 2, minz: z - sz / 2, maxz: z + sz / 2, h: sy }); }
  return mesh;
}
{
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2 + 2, ARENA * 2 + 2), new THREE.MeshStandardMaterial({ map: T.ground, roughness: .95 }));
  T.ground.repeat.set((ARENA * 2 + 2) / 4, (ARENA * 2 + 2) / 4);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ map: T.grass, roughness: 1 }));
  T.grass.repeat.set(200, 200);
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.02; grass.receiveShadow = true; scene.add(grass);

  const W = ARENA + 0.5, L = ARENA * 2 + 2;
  addBox('wall', 0, -W, L, 3.5, 1); addBox('wall', 0, W, L, 3.5, 1);
  addBox('wall', -W, 0, 1, 3.5, L); addBox('wall', W, 0, 1, 3.5, L);
  const C = [0x8a3b2a, 0x2d5d8a, 0x3d6b3a, 0x9a7a2a];
  const LAYOUT = [
    ['con', 0, 0, 8, 2.6, 2.4, C[0]], ['con', -22, 0, 2.4, 2.6, 8, C[1]], ['con', 22, 0, 2.4, 2.6, 8, C[2]],
    ['con', 0, -24, 8, 2.6, 2.4, C[3]], ['con', 0, 24, 8, 2.6, 2.4, C[1]],
    ['wall', -12, -10, 6, 2.2, .6], ['wall', 12, 10, 6, 2.2, .6], ['wall', -12, 10, .6, 2.2, 6], ['wall', 12, -10, .6, 2.2, 6],
    ['wall', -20, -22, 4, 1.2, .6], ['wall', 20, 22, 4, 1.2, .6], ['wall', -20, 22, 4, 1.2, .6], ['wall', 20, -22, 4, 1.2, .6],
    ['wall', -28, -12, .6, 2.2, 6], ['wall', 28, 12, .6, 2.2, 6], ['wall', 6, -5, 3.5, 1.2, .6], ['wall', -6, 5, 3.5, 1.2, .6],
    ['crate', -5, -16, 1.6, 1.6, 1.6], ['crate', -3.4, -16, 1.6, 1.6, 1.6], ['crate', 5, 16, 1.6, 1.6, 1.6], ['crate', 6.6, 16, 1.6, 1.6, 1.6],
    ['crate', -8, 4, 1.6, 1.6, 1.6], ['crate', 8, -4, 1.6, 1.6, 1.6], ['crate', 15, -18, 1.6, 1.6, 1.6], ['crate', -15, 18, 1.6, 1.6, 1.6],
    ['crate', 26, 26, 1.6, 1.6, 1.6], ['crate', -26, -26, 1.6, 1.6, 1.6], ['crate', 26, -26, 1.2, 1.2, 1.2], ['crate', -26, 26, 1.2, 1.2, 1.2]
  ];
  for (const [t, x, z, sx, sy, sz, c] of LAYOUT) addBox(t, x, z, sx, sy, sz, c);

  const r = seeded(7);
  for (let i = 0; i < 28; i++) {
    const a = r() * Math.PI * 2, d = 70 + r() * 90, w = 10 + r() * 14, h = 12 + r() * 40;
    const tint = new THREE.Color().setHSL(.08 + r() * .5, .08, .55 + r() * .25).getHex();
    addBox('bld', Math.cos(a) * d, Math.sin(a) * d, w, h, w * (.7 + r() * .6), tint, false);
  }
  const trunk = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 }), leaf = new THREE.MeshStandardMaterial({ color: 0x3f6b2f, roughness: .9, flatShading: true });
  const tg = new THREE.CylinderGeometry(.18, .25, 2.4, 7), lg = new THREE.ConeGeometry(1.8, 5, 8);
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, d = 40 + r() * 25, s = .8 + r() * .7;
    const t = new THREE.Mesh(tg, trunk), l = new THREE.Mesh(lg, leaf);
    t.position.set(Math.cos(a) * d, 1.2 * s, Math.sin(a) * d); t.scale.setScalar(s);
    l.position.set(t.position.x, (2.4 + 2.3) * s, t.position.z); l.scale.setScalar(s);
    t.castShadow = l.castShadow = true; scene.add(t, l);
  }
}

function groundAt(x, z, y) {
  let h = 0;
  for (const w of walls) if (x > w.minx - .05 && x < w.maxx + .05 && z > w.minz - .05 && z < w.maxz + .05 && w.h <= y + .35) h = Math.max(h, w.h);
  return h;
}
function collide(p, r = .4) {
  p.x = clamp(p.x, -ARENA + r, ARENA - r); p.z = clamp(p.z, -ARENA + r, ARENA - r);
  for (const w of walls) {
    if (p.y >= w.h - .05) continue;
    const cx = clamp(p.x, w.minx, w.maxx), cz = clamp(p.z, w.minz, w.maxz), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
    else {
      const o = [p.x - w.minx, w.maxx - p.x, p.z - w.minz, w.maxz - p.z], i = o.indexOf(Math.min(...o));
      if (i === 0) p.x = w.minx - r; else if (i === 1) p.x = w.maxx + r; else if (i === 2) p.z = w.minz - r; else p.z = w.maxz + r;
    }
  }
}
const ray = new THREE.Raycaster();
function los(a, b) {
  const d = a.distanceTo(b); if (d < .01) return true;
  ray.set(a, b.clone().sub(a).divideScalar(d)); ray.far = d;
  const ok = ray.intersectObjects(wallMeshes, false).length === 0;
  ray.far = Infinity; return ok;
}

/* ================= 병사 모델 ================= */
const AV = {
  skin: new THREE.MeshStandardMaterial({ color: 0xd4a27c, roughness: .8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: .55, metalness: .4 }),
  vest: new THREE.MeshStandardMaterial({ color: 0x3b3f33, roughness: .9 }),
  boot: new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: .9 }),
  pants: new THREE.MeshStandardMaterial({ color: 0x4d5244, roughness: .95 }),
  hit: new THREE.MeshBasicMaterial({ visible: false })
};
const HB_BODY = new THREE.BoxGeometry(.64, 1.5, .5), HB_HEAD = new THREE.BoxGeometry(.36, .36, .36);
function box(w, h, d, m, x, y, z) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; }
function makeLabel(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = 'bold 30px "Noto Sans KR", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(text, 128, 32); x.fillStyle = '#fff'; x.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(1.5, .375, 1); s.position.y = 2.2;
  return s;
}
function makeAvatar(color, name) {
  const g = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color, roughness: .85 });
  const leg = x => { const p = new THREE.Group(); p.position.set(x, .92, 0); p.add(box(.19, .82, .22, AV.pants, 0, -.41, 0), box(.2, .12, .3, AV.boot, 0, -.86, -.04)); g.add(p); return p; };
  const legL = leg(-.12), legR = leg(.12);
  g.add(box(.5, .62, .3, cloth, 0, 1.24, 0), box(.55, .38, .36, AV.vest, 0, 1.33, 0), box(.44, .1, .3, AV.dark, 0, .97, 0), box(.1, .08, .1, AV.skin, 0, 1.58, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), AV.skin); head.position.y = 1.7; head.castShadow = true;
  const helm = new THREE.Mesh(new THREE.SphereGeometry(.152, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), cloth); helm.position.y = 1.72; helm.castShadow = true;
  g.add(head, helm);
  const arm = (x, rx, rz) => { const p = new THREE.Group(); p.position.set(x, 1.5, 0); p.rotation.set(rx, 0, rz); p.add(box(.13, .32, .13, cloth, 0, -.16, 0), box(.11, .3, .11, AV.skin, 0, -.45, 0)); g.add(p); return p; };
  arm(.31, 1.35, -.3); arm(-.31, 1.3, .55);
  const gun = new THREE.Group();
  gun.add(box(.07, .11, .55, AV.dark, 0, 0, 0), box(.05, .15, .07, AV.dark, 0, -.11, .1), box(.06, .14, .05, AV.dark, 0, -.1, -.08));
  gun.position.set(.08, 1.42, -.55); g.add(gun);
  const muzzle = new THREE.Object3D(); muzzle.position.z = -.3; gun.add(muzzle);
  const hb = new THREE.Mesh(HB_BODY, AV.hit); hb.position.y = .75;
  const hh = new THREE.Mesh(HB_HEAD, AV.hit); hh.position.y = 1.7; hh.userData.head = true;
  [hb, hh].forEach(h => { h.userData.isHit = true; g.add(h); });
  const label = makeLabel(name); g.add(label);
  return { g, legL, legR, muzzle, hit: [hb, hh], label };
}

/* ================= 1인칭 총 ================= */
const fpGun = new THREE.Group();
{
  const m = new THREE.MeshStandardMaterial({ color: 0x3b3e45, roughness: .45, metalness: .5 });
  const b = (w, h, d, x, y, z, mm = m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mm); o.position.set(x, y, z); fpGun.add(o); };
  b(.07, .1, .34, 0, 0, .02); b(.05, .13, .07, 0, -.1, -.06); b(.06, .12, .05, 0, -.09, .1); b(.04, .04, .14, 0, .07, -.02);
  b(.09, .09, .12, 0, -.13, -.1, AV.skin);
  const br = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .24, 10), m); br.rotation.x = Math.PI / 2; br.position.z = .3; fpGun.add(br);
}
const fpMuzzle = new THREE.Object3D(); fpMuzzle.position.z = .43; fpGun.add(fpMuzzle);
const fpFlash = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
fpFlash.scale.setScalar(.16); fpFlash.visible = false; fpMuzzle.add(fpFlash);
fpGun.position.set(.2, -.19, -.5);
fpGun.scale.setScalar(.7);
fpGun.visible = false;
cam.add(fpGun);

/* ================= 소리 ================= */
let ac = null, noiseBuf = null;
function initAudio() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    if (!noiseBuf) { const len = ac.sampleRate * 1.6; noiseBuf = ac.createBuffer(1, len, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
  } catch (e) { ac = null; }
}
function beep(f, d, v = .05, type = 'square', to = 0) {
  if (!ac) return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d);
}
function play(kind, pos) {
  if (!ac || !noiseBuf) return;
  const dist = pos ? pos.distanceTo(cam.position) : 0, vol = clamp(1 - dist / 90, 0, 1);
  if (vol < .02) return;
  const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; f.type = 'lowpass';
  if (kind === 'shot') { f.frequency.value = 3200 - dist * 25; g.gain.setValueAtTime(.55 * vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); src.start(t, Math.random(), .25); }
  else { f.frequency.value = 420; g.gain.setValueAtTime(1.3 * vol, t); g.gain.exponentialRampToValueAtTime(.001, t + 1.4); src.start(t, 0, 1.5); }
  src.connect(f); f.connect(g); g.connect(ac.destination);
}

/* ================= 효과 ================= */
const fx = [];
function addFx(obj, life, upd) { scene.add(obj); fx.push({ obj, life, max: life, upd }); }
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt;
    if (f.upd) f.upd(f, dt, Math.max(0, f.life / f.max));
    if (f.life <= 0) { scene.remove(f.obj); f.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); fx.splice(i, 1); }
  }
}
function particles(p, n, color, speed, size, life, grav = -9, up = .2) {
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) vel.push(V(rnd(-1, 1), rnd(-up, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(.3, 1) * speed));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false }));
  pts.position.copy(p);
  addFx(pts, life, (f, dt, k) => {
    const a = geo.attributes.position;
    vel.forEach((v, j) => { v.y += grav * dt; v.multiplyScalar(1 - dt * 1.5); a.array[j * 3] += v.x * dt; a.array[j * 3 + 1] += v.y * dt; a.array[j * 3 + 2] += v.z * dt; });
    a.needsUpdate = true; pts.material.opacity = k;
  });
}
function tracer(a, b, flash = true) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xffe7a3, transparent: true }));
  addFx(l, .07, (f, dt, k) => { l.material.opacity = k; });
  if (flash) particles(a, 6, 0xffc66b, 2, .18, .07, 0);
}
function explosionFx(p) {
  particles(p, 80, 0xffa040, 11, .35, .7, -6);
  particles(p, 50, 0x3a3836, 3, 1.4, 1.8, 1.2, -.2);
  particles(p, 30, 0x6b5a45, 7, .15, 1, -12);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.6, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true }));
  ball.position.copy(p);
  addFx(ball, .35, (f, dt, k) => { ball.scale.setScalar(1 + (1 - k) * 5); ball.material.opacity = k; });
  const light = new THREE.PointLight(0xffa860, 60, 28, 2); light.position.copy(p).add(V(0, 1, 0));
  addFx(light, .4, (f, dt, k) => { light.intensity = 60 * k; });
}

/* ================= 개체 ================= */
const ents = new Map();
function colorFor(id) { let h = 0; for (const c of String(id)) h = h * 31 + c.charCodeAt(0) | 0; return COLORS[Math.abs(h) % COLORS.length]; }
function makeEnt({ id, owner, name, kind, color, local }) {
  const av = makeAvatar(color, name);
  const e = { id, owner, name, kind, color, local, av, pos: V(), netPos: V(), lastPos: V(), ry: 0, netRy: 0, pitch: 0, vy: 0, onGround: true, crouch: false, hp: MAX_HP, alive: true, k: 0, d: 0, respawnAt: 0, walk: 0, lastSeen: performance.now(), ammo: MAG, reloadT: 0, nades: NADES, nadeT: 0, nadeReady: 0, fireT: 0, bot: null };
  av.g.traverse(o => { o.userData.ent = e; });
  scene.add(av.g); ents.set(id, e);
  return e;
}
function removeEnt(e) { scene.remove(e.av.g); ents.delete(e.id); }
function respawn(e) {
  let best = SPAWNS[0], bs = -1;
  for (const s of SPAWNS) {
    let m = 1e9;
    for (const o of ents.values()) if (o !== e && o.alive) m = Math.min(m, Math.hypot(o.pos.x - s[0], o.pos.z - s[1]));
    m += Math.random() * 8;
    if (m > bs) { bs = m; best = s; }
  }
  e.pos.set(best[0], 0, best[1]); e.netPos.copy(e.pos); e.lastPos.copy(e.pos);
  e.ry = Math.atan2(best[0], best[1]); e.pitch = 0; e.vy = 0;
  Object.assign(e, { hp: MAX_HP, alive: true, ammo: MAG, reloadT: 0, nades: NADES, crouch: false });
  e.av.g.rotation.x = 0;
  if (e.bot) Object.assign(e.bot, { target: null, wp: null, seen: 0 });
  if (e.local) $('dead').classList.add('hidden');
}
function moveEnt(e, f, s, speed, dt) {
  const len = Math.hypot(f, s); if (len > 1) { f /= len; s /= len; }
  const sn = Math.sin(e.ry), cs = Math.cos(e.ry);
  e.pos.x += (-sn * f + cs * s) * speed * dt;
  e.pos.z += (-cs * f - sn * s) * speed * dt;
  e.vy -= 14 * dt; e.pos.y += e.vy * dt;
  const gh = groundAt(e.pos.x, e.pos.z, e.pos.y);
  if (e.pos.y <= gh) { e.pos.y = gh; e.vy = 0; e.onGround = true; } else e.onGround = false;
  collide(e.pos);
}
function animAvatar(e, dt) {
  const g = e.av.g;
  g.position.copy(e.pos); g.rotation.y = e.ry;
  const sp = Math.hypot(e.pos.x - e.lastPos.x, e.pos.z - e.lastPos.z) / Math.max(dt, 1e-3);
  e.lastPos.copy(e.pos);
  e.walk += dt * sp * 2.2;
  const amt = clamp(sp / 4, 0, 1);
  e.av.legL.rotation.x = Math.sin(e.walk) * .7 * amt;
  e.av.legR.rotation.x = -Math.sin(e.walk) * .7 * amt;
  g.scale.y += ((e.crouch ? .68 : 1) - g.scale.y) * Math.min(1, dt * 12);
  g.rotation.x += ((e.alive ? 0 : -Math.PI / 2) - g.rotation.x) * Math.min(1, dt * 6);
  e.av.label.visible = e.alive;
}
function eyeOf(e) { return V(e.pos.x, e.pos.y + (e.crouch ? 1.0 : 1.55), e.pos.z); }
function chestOf(e) { return V(e.pos.x, e.pos.y + (e.crouch ? .75 : 1.15), e.pos.z); }

/* ================= 전투 ================= */
function traceShot(shooter, origin, dir) {
  ray.set(origin, dir); ray.far = 200;
  const targets = [...wallMeshes];
  for (const e of ents.values()) if (e !== shooter && e.alive) targets.push(...e.av.hit);
  const h = ray.intersectObjects(targets, false)[0];
  ray.far = Infinity;
  const end = h ? h.point.clone() : origin.clone().addScaledVector(dir, 150);
  const target = h && h.object.userData.isHit ? h.object.userData.ent : null;
  return { end, target, head: !!(target && h.object.userData.head), wall: !!(h && !target) };
}
function fire(e, origin, dir, muzzle) {
  const r = traceShot(e, origin, dir);
  tracer(muzzle, r.end);
  if (r.wall) particles(r.end, 10, 0x9a948a, 3, .08, .45, -8, -.2);
  play('shot', muzzle);
  netSend({ t: 'shot', a: arr(muzzle), b: arr(r.end) });
  if (r.target) {
    const dmg = r.head ? 45 : 20;
    if (e.local) hitMarker(r.target.hp - dmg <= 0);
    particles(r.end, 8, 0x8a1010, 2, .07, .4, -9);
    dealHit(r.target, dmg, e.id);
  }
}
function dealHit(target, dmg, by) {
  if (target.owner === G.myId) applyDamage(target, dmg, by);
  else netSend({ t: 'hit', id: target.id, dmg, by });
}
function applyDamage(e, dmg, by) {
  if (!e.alive) return;
  e.hp = Math.max(0, e.hp - dmg);
  if (e.bot) e.bot.lastAttacker = by;
  if (e.local) { G.vig = 1; beep(140, .15, .06, 'sawtooth', 70); }
  if (e.hp <= 0) {
    e.alive = false; e.d++; e.respawnAt = G.t + 3.5;
    const m = { t: 'kill', victim: e.id, by };
    onKill(m); netSend(m);
  }
}
function onKill(m) {
  const v = ents.get(m.victim), k = ents.get(m.by);
  const vn = v ? v.name : '?', kn = k ? k.name : '?';
  feed(m.by === m.victim ? `${vn} — 자기 수류탄` : `${kn}  ▶  ${vn}`);
  if (k && m.by !== m.victim && k.owner === G.myId) k.k++;
  if (me && m.victim === me.id) { $('deadby').textContent = m.by === m.victim ? '자기 수류탄에 휘말렸어요' : `${kn}에게 당했어요`; $('dead').classList.remove('hidden'); }
  if (me && m.by === me.id && m.victim !== me.id) { banner('처치!', 700); beep(880, .12, .05, 'triangle', 1320); }
}
function startReload(e) {
  if (e.reloadT > 0 || e.ammo === MAG) return;
  e.reloadT = 1.6;
  if (e.local) beep(300, .08, .04, 'square', 200);
}

/* ================= 수류탄 ================= */
const nades = [];
const nadeGeo = new THREE.SphereGeometry(.09, 12, 8), nadeMat = new THREE.MeshStandardMaterial({ color: 0x3d4a2c, roughness: .6, metalness: .3 });
function throwNade(e, origin, v) {
  e.nades--; e.nadeT = 0;
  spawnNade(e.id, origin, v);
  netSend({ t: 'nade', by: e.id, p: arr(origin), v: arr(v) });
}
function spawnNade(by, p, v) {
  const m = new THREE.Mesh(nadeGeo, nadeMat); m.castShadow = true; m.position.copy(p); scene.add(m);
  nades.push({ by, m, v: v.clone(), fuse: 2.2 });
}
function updateNades(dt) {
  for (let i = nades.length - 1; i >= 0; i--) {
    const n = nades[i], p = n.m.position, prev = p.clone();
    n.v.y -= 9.8 * dt; p.addScaledVector(n.v, dt);
    for (const w of walls) {
      if (p.x > w.minx && p.x < w.maxx && p.z > w.minz && p.z < w.maxz && p.y < w.h) {
        if (prev.y >= w.h) { p.y = w.h + .09; n.v.y *= -.3; n.v.x *= .6; n.v.z *= .6; }
        else if (prev.x <= w.minx || prev.x >= w.maxx) { p.x = prev.x; n.v.x *= -.45; }
        else { p.z = prev.z; n.v.z *= -.45; }
      }
    }
    if (Math.abs(p.x) > ARENA - .1) { p.x = prev.x; n.v.x *= -.45; }
    if (Math.abs(p.z) > ARENA - .1) { p.z = prev.z; n.v.z *= -.45; }
    if (p.y < .09) { p.y = .09; n.v.y *= -.3; n.v.x *= .65; n.v.z *= .65; }
    n.m.rotation.x += n.v.length() * dt * 3;
    n.fuse -= dt;
    if (n.fuse <= 0) { scene.remove(n.m); nades.splice(i, 1); explode(p.clone(), n.by); }
  }
}
function explode(p, by) {
  explosionFx(p); play('boom', p);
  const dl = cam.position.distanceTo(p);
  if (dl < 25) G.shake = Math.max(G.shake, (1 - dl / 25) * .7);
  const src = p.clone(); src.y += .3;
  for (const e of ents.values()) {
    if (e.owner !== G.myId || !e.alive) continue;
    const c = chestOf(e), d = c.distanceTo(p);
    if (d < 7 && los(src, c)) applyDamage(e, Math.round(115 * (1 - d / 7)), by);
  }
}

/* ================= AI 병사 ================= */
function makeBot(i) {
  const e = makeEnt({ id: G.myId + ':b' + i, owner: G.myId, name: BOT_NAMES[i % 8] + ' AI', kind: 'bot', color: COLORS[(i + 1) % COLORS.length], local: false });
  e.bot = { target: null, think: 0, strafe: 1, strafeT: 0, seen: 0, wp: null, nadeCool: rnd(6, 12), crouchT: 0, lastP: V(), lastAttacker: null };
  respawn(e);
  return e;
}
function updateBot(e, dt) {
  const b = e.bot;
  b.think -= dt;
  if (b.think <= 0) {
    b.think = .35;
    let best = null, bd = 1e9;
    for (const o of ents.values()) {
      if (o === e || !o.alive) continue;
      const d = o.pos.distanceTo(e.pos) * (o.id === b.lastAttacker ? .5 : 1);
      if (d < bd && d < 60 && los(eyeOf(e), chestOf(o))) { bd = d; best = o; }
    }
    if (best !== b.target) { b.target = best; b.seen = 0; }
    if (e.pos.distanceTo(b.lastP) < .25 && !best) { b.wp = null; if (e.onGround && Math.random() < .3) e.vy = 5; }
    b.lastP.copy(e.pos);
    if (!best && (!b.wp || e.pos.distanceTo(b.wp) < 2)) b.wp = V(rnd(-29, 29), 0, rnd(-29, 29));
  }
  let f = 0, s = 0, want = e.ry;
  const t = b.target;
  if (t && t.alive) {
    const to = t.pos.clone().sub(e.pos), d = to.length();
    want = Math.atan2(-to.x, -to.z);
    f = d > 17 ? 1 : d < 7 ? -.8 : 0;
    b.strafeT -= dt;
    if (b.strafeT <= 0) { b.strafe = Math.random() < .2 ? 0 : (Math.random() < .5 ? -1 : 1); b.strafeT = rnd(.7, 2); b.crouchT = Math.random() < .25 ? rnd(1, 2.5) : 0; }
    s = b.strafe;
    b.crouchT -= dt; e.crouch = b.crouchT > 0;
    b.seen += dt; e.fireT -= dt;
    if (b.seen > G.diff.react && e.fireT <= 0 && e.reloadT <= 0 && Math.abs(angDiff(e.ry, want)) < .3) {
      const eye = eyeOf(e), aim = chestOf(t); if (Math.random() < .15) aim.y += .45;
      const dir = aim.sub(eye).normalize(), sp = G.diff.spread * (1 + d / 50);
      dir.x += rnd(-sp, sp); dir.y += rnd(-sp, sp) * .7; dir.z += rnd(-sp, sp); dir.normalize();
      fire(e, eye, dir, e.av.muzzle.getWorldPosition(V()));
      e.fireT = G.diff.rof * rnd(.7, 1.3);
      if (--e.ammo <= 0) startReload(e);
    }
    b.nadeCool -= dt;
    if (b.nadeCool <= 0 && e.nades > 0 && d > 9 && d < 22) {
      const h = V(to.x, 0, to.z).normalize(), T = 1.25;
      throwNade(e, eyeOf(e), h.multiplyScalar(d / T).setY(6.1));
      b.nadeCool = rnd(9, 16);
    }
  } else {
    e.crouch = false;
    if (b.wp) { const to = b.wp.clone().sub(e.pos); want = Math.atan2(-to.x, -to.z); f = 1; }
  }
  e.ry += clamp(angDiff(e.ry, want), -dt * 5, dt * 5);
  moveEnt(e, f, s, e.crouch ? 2.2 : 4.3, dt);
}

/* ================= 내 병사 ================= */
const key = {};
const inp = { fwd: 0, strafe: 0, turn: 0, pitch: 0, crouch: false };
function updatePlayer(dt) {
  const e = me;
  if (!e || !e.alive) return;
  const f = clamp((key.KeyW || key.ArrowUp ? 1 : 0) - (key.KeyS || key.ArrowDown ? 1 : 0) + inp.fwd, -1, 1);
  const s = clamp((key.KeyD ? 1 : 0) - (key.KeyA ? 1 : 0) + inp.strafe, -1, 1);
  e.ry -= (inp.turn + ((key.ArrowRight ? 1 : 0) - (key.ArrowLeft ? 1 : 0)) * 2.2) * dt;
  e.pitch = clamp(e.pitch + inp.pitch * dt, -1.35, 1.35);
  e.crouch = !!(key.KeyC || key.ControlLeft || inp.crouch);
  if (G.jumpReq && e.onGround && !e.crouch) e.vy = 5.4;
  G.jumpReq = false;
  moveEnt(e, f, s, SPEED * (e.crouch ? .45 : 1), dt);
  if (G.hold && G.ctrl === 'mouse' && G.locked) playerShoot(null);
}
function playerShoot(g) {
  const e = me;
  if (!G.running || !e || !e.alive || e.reloadT > 0 || G.t < e.fireT) return;
  if (e.ammo <= 0) { startReload(e); return; }
  e.ammo--; e.fireT = G.t + .12;
  const ndc = g ? new THREE.Vector2(g.x / innerWidth * 2 - 1, -(g.y / innerHeight * 2 - 1)) : new THREE.Vector2(0, 0);
  ray.setFromCamera(ndc, cam);
  const origin = ray.ray.origin.clone(), dir = ray.ray.direction.clone();
  const sp = Math.hypot(e.pos.x - e.lastPos.x, e.pos.z - e.lastPos.z) > .02 ? .012 : .004;
  dir.x += rnd(-sp, sp); dir.y += rnd(-sp, sp); dir.normalize();
  G.hmAt = g ? [g.x, g.y] : [innerWidth / 2, innerHeight / 2];
  fire(e, origin, dir, fpMuzzle.getWorldPosition(V()));
  G.recoil = 1; G.flashT = .05;
  if (G.ctrl === 'mouse') e.pitch = clamp(e.pitch + .012, -1.35, 1.35);
  if (e.ammo === 0) startReload(e);
}
function playerThrow() {
  const e = me;
  if (!G.running || !e || !e.alive || e.nades <= 0 || G.t < e.nadeReady) return;
  e.nadeReady = G.t + 1;
  const dir = V(); cam.getWorldDirection(dir);
  const origin = cam.position.clone().addScaledVector(dir, .6);
  throwNade(e, origin, dir.multiplyScalar(16).add(V(0, 4, 0)));
  beep(500, .2, .03, 'sine', 200);
  note('수류탄 투척!');
}

/* ================= 카메라 인식 ================= */
const vid = $('vid'), ov = $('ov'), octx = ov.getContext('2d');
let hands = null, pose = null, handRes = null, poseRes = null, lastVT = -1, frame = 0;
const calib = { n: 0, need: 40, mx: 0, sw: 0, ny: 0 };
const throwSt = [{ wind: 0, hist: [] }, { wind: 0, hist: [] }];
let jumpLatch = false;
const guns = [0, 1].map(i => ({ el: $('xh' + i), x: innerWidth / 2, y: innerHeight / 2, active: false, cocked: true, seen: 0, auto: 0, trig: 0 }));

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
  st.textContent = '인식 모델 불러오는 중… (처음엔 10~20초)';
  const Vn = await import(MP + '/vision_bundle.mjs');
  const files = await Vn.FilesetResolver.forVisionTasks(MP + '/wasm');
  const make = async (Cls, url, extra) => {
    for (const delegate of ['GPU', 'CPU']) {
      try { return await Cls.createFromOptions(files, { baseOptions: { modelAssetPath: url, delegate }, runningMode: 'VIDEO', ...extra }); }
      catch (err) { if (delegate === 'CPU') throw err; }
    }
  };
  hands = await make(Vn.HandLandmarker, HAND_URL, { numHands: 2, minHandDetectionConfidence: .5, minTrackingConfidence: .5 });
  pose = await make(Vn.PoseLandmarker, POSE_URL, { numPoses: 1 });
  $('cam').style.display = 'block';
}
function recalibrate() { Object.assign(calib, { n: 0, mx: 0, sw: 0, ny: 0 }); }
function trackCam(dt) {
  if (!hands || vid.readyState < 2) return;
  const now = performance.now();
  if (vid.currentTime !== lastVT) {
    lastVT = vid.currentTime; frame++;
    try {
      handRes = hands.detectForVideo(vid, now);
      if (pose && frame % 2 === 0) { poseRes = pose.detectForVideo(vid, now); processPose(now); }
    } catch (err) { /* 한 프레임 실패는 무시 */ }
    drawOverlay();
  }
  const list = (handRes && handRes.landmarks || []).map(lm => {
    const sc = Math.hypot(lm[0].x - lm[5].x, lm[0].y - lm[5].y) || .1;
    const tx = lm[8].x + (lm[8].x - lm[5].x) * 1.2, ty = lm[8].y + (lm[8].y - lm[5].y) * 1.2;
    return { sx: clamp(.5 + ((1 - tx) - .5) * GAIN, 0, 1), sy: clamp(.5 + (ty - .5) * GAIN, 0, 1), d: Math.hypot(lm[4].x - lm[6].x, lm[4].y - lm[6].y) / sc };
  }).sort((a, b) => a.sx - b.sx);
  let bx = 0, by = 0;
  guns.forEach((g, i) => {
    const h = list[i];
    if (h) {
      const k = 1 - Math.pow(.001, dt);
      g.x += (h.sx * innerWidth - g.x) * k; g.y += (h.sy * innerHeight - g.y) * k;
      g.active = true; g.seen = now;
      g.trig = clamp((COCK_T + .1 - h.d) / (COCK_T + .1 - FIRE_T), 0, 1);
      if (G.autoFire) { g.auto -= dt; if (g.auto <= 0) { playerShoot(g); g.auto = .3; } }
      else if (g.cocked && h.d < FIRE_T) { playerShoot(g); g.cocked = false; }
      else if (h.d > COCK_T) g.cocked = true;
    } else if (now - g.seen > 300) g.active = false;
    if (g.active) {
      const nx = g.x / innerWidth - .5, ny = g.y / innerHeight - .5;
      if (Math.abs(nx) > Math.abs(bx)) bx = nx;
      if (Math.abs(ny) > Math.abs(by)) by = ny;
    }
  });
  inp.turn = Math.sign(bx) * clamp((Math.abs(bx) - .3) / .17, 0, 1) * 2.4;
  inp.pitch = -Math.sign(by) * clamp((Math.abs(by) - .33) / .15, 0, 1) * 1.1;
}
function processPose(now) {
  const pl = poseRes && poseRes.landmarks && poseRes.landmarks[0];
  if (!pl) { inp.fwd = inp.strafe = 0; inp.crouch = false; return; }
  const mx = (pl[11].x + pl[12].x) / 2, sw = Math.abs(pl[11].x - pl[12].x), ny = pl[0].y;
  if (calib.n < calib.need) {
    calib.mx += mx; calib.sw += sw; calib.ny += ny; calib.n++;
    if (calib.n === calib.need) { calib.mx /= calib.n; calib.sw /= calib.n; calib.ny /= calib.n; }
    inp.fwd = inp.strafe = 0; inp.crouch = false;
    return;
  }
  const dx = -(mx - calib.mx);
  inp.strafe = Math.sign(dx) * clamp((Math.abs(dx) - .05) / .1, 0, 1);
  const r = sw / Math.max(calib.sw, .01);
  inp.fwd = r > 1.1 ? clamp((r - 1.1) / .15, 0, 1) : r < .9 ? -clamp((.9 - r) / .12, 0, 1) : 0;
  const dy = ny - calib.ny;
  inp.crouch = dy > .12;
  if (dy < -.07 && !jumpLatch) { G.jumpReq = true; jumpLatch = true; }
  if (dy > -.03) jumpLatch = false;
  [[15, 11], [16, 12]].forEach(([wi, si], k) => {
    const w = pl[wi], sh = pl[si], st = throwSt[k];
    if ((w.visibility ?? 1) < .4) return;
    st.hist.push({ t: now, y: w.y });
    while (st.hist.length > 1 && now - st.hist[0].t > 160) st.hist.shift();
    if (w.y < pl[0].y - .03) st.wind = now;
    const o = st.hist[0], vy = o && now > o.t ? (w.y - o.y) / ((now - o.t) / 1000) : 0;
    if (st.wind && now - st.wind < 900 && w.y > sh.y && vy > 1.1) { st.wind = 0; playerThrow(); }
  });
}
function drawOverlay() {
  octx.clearRect(0, 0, 640, 480);
  const pl = poseRes && poseRes.landmarks && poseRes.landmarks[0];
  if (pl) {
    octx.strokeStyle = '#ffae1a'; octx.lineWidth = 5;
    for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]]) {
      octx.beginPath(); octx.moveTo(pl[a].x * 640, pl[a].y * 480); octx.lineTo(pl[b].x * 640, pl[b].y * 480); octx.stroke();
    }
    octx.beginPath(); octx.arc(pl[0].x * 640, pl[0].y * 480, 16, 0, 7); octx.stroke();
  }
  octx.fillStyle = '#5fe1ff';
  for (const lm of (handRes && handRes.landmarks) || []) lm.forEach((p, i) => { octx.beginPath(); octx.arc(p.x * 640, p.y * 480, i === 8 || i === 4 ? 8 : 4, 0, 7); octx.fill(); });
  const mv = [];
  if (inp.fwd > .1) mv.push('전진'); if (inp.fwd < -.1) mv.push('후진');
  if (inp.strafe > .1) mv.push('오른쪽'); if (inp.strafe < -.1) mv.push('왼쪽');
  if (inp.crouch) mv.push('앉기');
  const hn = (handRes && handRes.landmarks || []).length;
  $('camtxt').textContent = (pl ? '몸 인식' : '몸이 안 보여요') + ' · 손 ' + hn + (mv.length ? ' · ' + mv.join(' ') : ' · 정지');
}

/* ================= 온라인 (PeerJS) ================= */
const net = { peer: null, conns: [], host: null };
function loadPeerLib() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = PEER_JS; s.onload = res; s.onerror = () => rej(new Error('온라인 모듈을 불러오지 못했어요.')); document.head.appendChild(s); });
}
function genCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.random() * A.length | 0]; return s; }
function hostRoom() {
  return new Promise((res, rej) => {
    const code = genCode(), peer = new Peer('fgvr-' + code);
    let opened = false;
    peer.on('open', id => { opened = true; G.myId = id; G.code = code; G.isHost = true; net.peer = peer; res(); });
    peer.on('error', err => { if (!opened) { peer.destroy(); rej(err); } else if (err.type === 'network' || err.type === 'server-error') note('온라인 서버 연결이 불안정해요'); });
    peer.on('connection', conn => {
      conn.on('open', () => { net.conns.push(conn); feed('새 플레이어가 들어왔어요'); });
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
      const conn = peer.connect('fgvr-' + code, { reliable: true });
      conn.on('open', () => { clearTimeout(to); net.host = conn; net.peer = peer; G.code = code; res(); });
      conn.on('data', d => onNet(d));
      conn.on('close', () => { for (const e of [...ents.values()]) if (e.owner !== G.myId) removeEnt(e); banner('방이 닫혔어요', 2500); $('room').textContent = '방이 닫혔어요 — 나가기를 눌러 주세요'; });
    });
    peer.on('error', err => { clearTimeout(to); peer.destroy(); rej(err.type === 'peer-unavailable' ? new Error('그 코드의 방을 찾을 수 없어요.') : err); });
  });
}
function netSend(m) {
  if (G.mode !== 'online') return;
  if (G.isHost) { for (const c of net.conns) if (c.open) c.send(m); }
  else if (net.host && net.host.open) net.host.send(m);
}
function relay(m, src) { for (const c of net.conns) if (c !== src && c.open) c.send(m); }
function dropOwner(owner) { for (const e of [...ents.values()]) if (e.owner === owner) removeEnt(e); }
const num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d;
const vec = a => Array.isArray(a) ? V(num(a[0]), num(a[1]), num(a[2])) : V();
function onNet(m) {
  if (!m || typeof m !== 'object' || !G.running) return;
  if (m.t === 'st' && Array.isArray(m.e)) {
    const now = performance.now();
    for (const s of m.e) {
      if (!s || typeof s.id !== 'string' || s.o === G.myId) continue;
      let e = ents.get(s.id);
      if (!e) { e = makeEnt({ id: s.id, owner: String(s.o), name: String(s.n || '?').slice(0, 14), kind: s.k === 'bot' ? 'bot' : 'human', color: num(s.c, 0x888888), local: false }); e.pos.copy(vec(s.p)); }
      e.netPos.copy(vec(s.p)); e.netRy = num(s.r); e.crouch = !!s.cr; e.hp = num(s.h, 100); e.k = num(s.K); e.d = num(s.D);
      if (!s.a && e.alive) e.alive = false;
      else if (s.a && !e.alive) { e.alive = true; e.pos.copy(e.netPos); e.av.g.rotation.x = 0; }
      e.lastSeen = now;
    }
  } else if (m.t === 'hit') {
    const e = ents.get(m.id);
    if (e && e.owner === G.myId) applyDamage(e, clamp(num(m.dmg), 0, 120), String(m.by));
  } else if (m.t === 'kill') onKill({ victim: String(m.victim), by: String(m.by) });
  else if (m.t === 'shot') { const a = vec(m.a); tracer(a, vec(m.b)); play('shot', a); }
  else if (m.t === 'nade') spawnNade(String(m.by), vec(m.p), vec(m.v));
  else if (m.t === 'leave') dropOwner(String(m.owner));
}
function netTick(dt) {
  if (G.mode !== 'online') return;
  G.netT -= dt; if (G.netT > 0) return; G.netT = 1 / 15;
  const e = [];
  for (const x of ents.values()) if (x.owner === G.myId) e.push({ id: x.id, o: x.owner, n: x.name, k: x.kind, c: x.color, p: arr(x.pos), r: +x.ry.toFixed(3), cr: x.crouch, h: x.hp, a: x.alive, K: x.k, D: x.d });
  netSend({ t: 'st', e });
}

/* ================= 진행 ================= */
function updateEnts(dt) {
  const now = performance.now();
  for (const e of [...ents.values()]) {
    if (e.owner === G.myId) {
      if (!e.alive) { if (G.t > e.respawnAt) respawn(e); }
      else if (e.bot) updateBot(e, dt);
      if (e.reloadT > 0) { e.reloadT -= dt; if (e.reloadT <= 0) { e.reloadT = 0; e.ammo = MAG; } }
      if (e.nades < NADES) { e.nadeT += dt; if (e.nadeT > 12) { e.nades++; e.nadeT = 0; } }
    } else {
      if (now - e.lastSeen > 5000) { removeEnt(e); continue; }
      if (e.pos.distanceTo(e.netPos) > 6) e.pos.copy(e.netPos); else e.pos.lerp(e.netPos, 1 - Math.pow(.0005, dt));
      e.ry += angDiff(e.ry, e.netRy) * Math.min(1, dt * 12);
    }
    if (!e.local) animAvatar(e, dt); else e.lastPos.copy(e.pos);
  }
}
const aimRay = new THREE.Raycaster();
function updateCamera(dt) {
  if (me) {
    G.eye += ((me.crouch ? CROUCH_EYE : EYE) - G.eye) * Math.min(1, dt * 10);
    const y = me.alive ? me.pos.y + G.eye : me.pos.y + .4;
    cam.position.set(me.pos.x, y, me.pos.z);
    cam.rotation.set(me.alive ? me.pitch : -.2, me.ry, me.alive ? 0 : .5);
    if (G.shake > 0) { cam.position.x += rnd(-1, 1) * G.shake * .15; cam.position.y += rnd(-1, 1) * G.shake * .15; G.shake = Math.max(0, G.shake - dt * 1.5); }
    fpGun.visible = me.alive;
    const g = G.ctrl === 'cam' && guns[0].active ? guns[0] : null;
    const ndc = g ? new THREE.Vector2(g.x / innerWidth * 2 - 1, -(g.y / innerHeight * 2 - 1)) : new THREE.Vector2(0, 0);
    cam.updateMatrixWorld();
    aimRay.setFromCamera(ndc, cam);
    G.recoil = Math.max(0, G.recoil - dt * 8);
    fpGun.position.set(.2 + ndc.x * .12, -.19 + ndc.y * .08, -.5 + G.recoil * .04);
    fpGun.lookAt(aimRay.ray.at(30, V()));
    G.flashT -= dt; fpFlash.visible = G.flashT > 0; fpFlash.material.rotation = Math.random() * 6;
  } else {
    cam.position.set(Math.sin(G.t * .05) * 30, 9, Math.cos(G.t * .05) * 30);
    cam.lookAt(0, 1, 0);
  }
  sky.position.copy(cam.position);
}

/* ================= 화면 표시 ================= */
function banner(t, ms = 1400) { const b = $('banner'); b.textContent = t; b.style.opacity = 1; clearTimeout(banner.h); banner.h = setTimeout(() => b.style.opacity = 0, ms); }
function note(t) { $('note').textContent = t; clearTimeout(note.h); note.h = setTimeout(() => $('note').textContent = '', 1500); }
function feed(t) {
  const f = $('feed'), d = document.createElement('div'); d.textContent = t; f.prepend(d);
  while (f.children.length > 5) f.lastChild.remove();
  setTimeout(() => d.remove(), 5000);
}
function hitMarker(kill) {
  const h = $('hm'); h.classList.toggle('kill', kill); h.style.opacity = 1;
  const [x, y] = G.hmAt || [innerWidth / 2, innerHeight / 2];
  h.style.transform = `translate(${x}px,${y}px)`;
  beep(kill ? 1200 : 1800, .05, .04, 'square');
  clearTimeout(hitMarker.h); hitMarker.h = setTimeout(() => h.style.opacity = 0, 140);
}
function renderBoard() {
  const list = [...ents.values()].sort((a, b) => b.k - a.k || a.d - b.d);
  const t = document.createElement('table');
  t.innerHTML = '<thead><tr><th>병사</th><th>처치</th><th>쓰러짐</th></tr></thead>';
  const tb = document.createElement('tbody');
  for (const e of list) {
    const tr = document.createElement('tr');
    if (e === me) tr.className = 'me'; else if (!e.alive) tr.className = 'dead';
    const n = document.createElement('td'), dot = document.createElement('span');
    dot.className = 'dot'; dot.style.background = '#' + new THREE.Color(e.color).getHexString();
    n.append(dot, document.createTextNode(e.name));
    const k = document.createElement('td'); k.textContent = e.k;
    const d = document.createElement('td'); d.textContent = e.d;
    tr.append(n, k, d); tb.append(tr);
  }
  t.append(tb);
  $('board').replaceChildren(t);
}
function updateHud(dt) {
  G.vig = Math.max(0, G.vig - dt * 1.8);
  $('vig').style.opacity = me ? Math.max(G.vig, me.alive ? clamp((40 - me.hp) / 60, 0, .5) : .6) : 0;
  if (!me) return;
  $('hpfill').style.width = me.hp + '%';
  $('hpfill').style.background = me.hp > 50 ? '' : me.hp > 25 ? 'linear-gradient(90deg,#e0a020,#f5d060)' : 'linear-gradient(90deg,#c62828,#ff6b5b)';
  $('hpv').textContent = me.hp;
  $('ammo').textContent = me.reloadT > 0 ? '재장전…' : `${me.ammo} / ${MAG}`;
  $('nades').textContent = '●'.repeat(me.nades) + '○'.repeat(NADES - me.nades);
  G.boardT -= dt; if (G.boardT <= 0) { G.boardT = .25; renderBoard(); }
  const camMode = G.ctrl === 'cam';
  guns.forEach((g, i) => {
    let show = me.alive && (camMode ? g.active : i === 0 && G.locked);
    if (!camMode && i === 0) { g.x = innerWidth / 2; g.y = innerHeight / 2; }
    g.el.style.display = show ? 'block' : 'none';
    g.el.style.transform = `translate(${g.x}px,${g.y}px)`;
    g.el.classList.toggle('cocked', g.cocked);
    g.el.style.setProperty('--t', (camMode && !G.autoFire ? g.trig * 100 : 0) + '%');
  });
  $('calmsg').classList.toggle('hidden', !(camMode && poseRes && poseRes.landmarks && poseRes.landmarks[0] && calib.n < calib.need));
}

/* ================= 입력 ================= */
addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') return;
  key[ev.code] = true;
  if (!G.running || !me) return;
  if (ev.code === 'KeyR') startReload(me);
  if (ev.code === 'KeyG') playerThrow();
  if (ev.code === 'Space') { ev.preventDefault(); G.jumpReq = true; }
});
addEventListener('keyup', ev => { key[ev.code] = false; });
addEventListener('blur', () => { for (const k in key) key[k] = false; G.hold = false; });
canvas.addEventListener('click', () => {
  if (G.running && G.ctrl === 'mouse' && !G.locked) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
});
document.addEventListener('pointerlockchange', () => {
  G.locked = document.pointerLockElement === canvas;
  $('lockmsg').classList.toggle('hidden', !G.running || G.ctrl !== 'mouse' || G.locked);
});
addEventListener('mousemove', ev => {
  if (!G.locked || !me || !me.alive) return;
  me.ry -= ev.movementX * .0022;
  me.pitch = clamp(me.pitch - ev.movementY * .0022, -1.35, 1.35);
});
addEventListener('mousedown', ev => {
  if (!G.locked) return;
  if (ev.button === 0) { G.hold = true; playerShoot(null); }
  if (ev.button === 2) playerThrow();
});
addEventListener('mouseup', ev => { if (ev.button === 0) G.hold = false; });
addEventListener('contextmenu', ev => { if (G.running) ev.preventDefault(); });
$('bCal').addEventListener('click', recalibrate);
$('bQuit').addEventListener('click', () => location.reload());

/* ================= 시작 ================= */
try { $('name').value = localStorage.getItem('fga-name') || '병사' + (Math.random() * 90 + 10 | 0); } catch (e) { $('name').value = '병사' + (Math.random() * 90 + 10 | 0); }
const startBtns = ['bAI', 'bHost', 'bJoin'].map($);
function errMsg(e) {
  if (!e) return '시작하지 못했어요.';
  if (e.name === 'NotAllowedError') return '카메라 권한이 거부됐어요. 주소창의 카메라 아이콘에서 허용해 주세요.';
  if (e.name === 'NotFoundError') return '카메라를 찾지 못했어요. 키보드·마우스로 해 보세요.';
  if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') return '온라인 서버에 연결하지 못했어요. 잠시 후 다시 해 보세요.';
  if (e.type === 'browser-incompatible') return '이 브라우저는 온라인 대전을 지원하지 않아요. 크롬으로 열어 주세요.';
  return e.message || '시작하지 못했어요.';
}
async function start(kind) {
  if (G.starting) return;
  G.starting = true; startBtns.forEach(b => b.disabled = true);
  const st = $('status'); st.textContent = '';
  const name = ($('name').value.trim() || '병사').slice(0, 10);
  try { localStorage.setItem('fga-name', name); } catch (e) {}
  G.ctrl = document.querySelector('input[name=ctrl]:checked').value;
  G.autoFire = $('auto').checked;
  G.diff = DIFF[$('diff').value] || DIFF.normal;
  initAudio();
  try {
    if (kind === 'join') { const c = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) throw new Error('방 코드 4글자를 입력해 주세요.'); }
    if (G.ctrl === 'cam' && !hands) await startCam(st);
    if (kind !== 'ai') { st.textContent = '온라인 서버에 연결하는 중…'; await loadPeerLib(); }
    if (kind === 'host') {
      for (let i = 0; ; i++) { try { await hostRoom(); break; } catch (e) { if (e.type !== 'unavailable-id' || i >= 3) throw e; } }
    } else if (kind === 'join') await joinRoom($('code').value.trim().toUpperCase());
  } catch (e) {
    st.textContent = errMsg(e);
    G.starting = false; startBtns.forEach(b => b.disabled = false);
    return;
  }
  for (const e of [...ents.values()]) removeEnt(e);
  for (const n of nades) scene.remove(n.m); nades.length = 0;
  G.mode = kind === 'ai' ? 'ai' : 'online';
  if (kind === 'ai') G.myId = 'me';
  me = makeEnt({ id: G.myId + ':p', owner: G.myId, name, kind: 'human', color: kind === 'ai' ? COLORS[0] : colorFor(G.myId), local: true });
  me.av.g.visible = false;
  respawn(me);
  const nb = kind === 'ai' ? +$('bots').value : kind === 'host' ? +$('obots').value : 0;
  for (let i = 0; i < nb; i++) makeBot(i);
  $('start').classList.add('hidden'); $('hud').classList.remove('hidden');
  $('room').textContent = kind === 'ai' ? 'AI 대전' : kind === 'host' ? `방 코드 ${G.code} · 친구에게 알려 주세요` : `방 ${G.code} 참가 중`;
  if (G.ctrl === 'mouse') $('lockmsg').classList.remove('hidden');
  if (G.ctrl === 'cam') recalibrate();
  G.running = true; G.starting = false;
  banner('전투 시작!');
}
$('bAI').addEventListener('click', () => start('ai'));
$('bHost').addEventListener('click', () => start('host'));
$('bJoin').addEventListener('click', () => start('join'));
$('code').addEventListener('keydown', ev => { if (ev.key === 'Enter') start('join'); });

/* 메뉴 뒤 배경: AI끼리 교전 */
for (let i = 0; i < 4; i++) makeBot(i);

/* ================= 메인 루프 ================= */
let last = performance.now();
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (t - last) / 1000); last = t; G.t += dt;
  if (G.running && G.ctrl === 'cam') trackCam(dt);
  updatePlayer(dt);
  updateEnts(dt);
  updateNades(dt);
  if (G.running) netTick(dt);
  updateFx(dt);
  updateCamera(dt);
  updateHud(dt);
  renderer.render(scene, cam);
}
requestAnimationFrame(loop);
window.__game = { G, ents, get me() { return me; } };
