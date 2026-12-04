import * as THREE from 'three';

/* ================= 도구 ================= */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const arr = v => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
const rotY = (v, a) => V(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a));
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const UP = V(0, 1, 0);
function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const POSE_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const PEER_JS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const RING = 2.55, EYE = 1.62, REACH = 1.35, ROUND_T = 60, BREAK_T = 6, DOWN_T = 5;
const DMG = { jab: 5, straight: 9, hook: 11, upper: 12 };
const COST = { jab: 5, straight: 8, hook: 10, upper: 10 };
const KIND_KO = { jab: '잽', straight: '스트레이트', hook: '훅', upper: '어퍼컷' };
const AI = { easy: { cd: 2.4, react: .2, dmg: .45, err: .24, spd: .8 }, normal: { cd: 1.8, react: .38, dmg: .65, err: .17, spd: 1 }, hard: { cd: 1.2, react: .58, dmg: .9, err: .1, spd: 1.15 } };

const G = { ctrl: 'mouse', online: false, isHost: false, myId: 'me', code: '', ai: AI.normal, t: 0, rounds: 3, running: false, vig: 0, shake: 0, knock: V(), netT: 0, matchT: 0, stats: { thrown: 0, landed: 0 } };
const M = { phase: 'menu', round: 1, tLeft: ROUND_T, phaseT: 0 };
let me = null, op = null;

/* ================= 장면 ================= */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07070a);
scene.fog = new THREE.Fog(0x07070a, 12, 40);
const cam = new THREE.PerspectiveCamera(75, 1, .03, 200);
cam.rotation.order = 'YXZ'; scene.add(cam);
function resize() { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}
const T = {
  canvas: canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#d9dde3'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20000; i++) { const v = Math.random() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * .06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(120,110,90,${rnd(.02, .07)})`; g.beginPath(); g.arc(rnd(0, w), rnd(0, h), rnd(10, 60), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(30,60,120,.25)'; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, h / 2, 200, 0, 7); g.stroke();
    g.fillStyle = 'rgba(30,60,120,.28)'; g.font = 'bold 110px "Black Han Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('핑거건 복싱', w / 2, h / 2);
    g.fillStyle = 'rgba(200,40,40,.5)'; g.fillRect(0, 0, 90, 90); g.fillStyle = 'rgba(40,80,200,.5)'; g.fillRect(w - 90, h - 90, 90, 90);
  }),
  apron: canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#15161c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f5c542'; g.font = 'bold 30px "Black Han Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FINGERGUN BOXING · 핑거건 복싱', w / 2, h / 2); }),
  floor: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#16161b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .03})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } })
};
T.floor.wrapS = T.floor.wrapT = THREE.RepeatWrapping; T.floor.repeat.set(20, 20);
T.apron.wrapS = THREE.RepeatWrapping;

scene.add(new THREE.HemisphereLight(0x8a96b8, 0x141018, .35));
const spot = new THREE.SpotLight(0xfff4e0, 160, 20, .62, .45, 1.6);
spot.position.set(0, 8, 0); spot.target.position.set(0, 0, 0); spot.castShadow = true;
spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -.0003; spot.shadow.camera.near = 2; spot.shadow.camera.far = 14;
scene.add(spot, spot.target);
for (const [x, z, c] of [[5, 5, 0xffe0c0], [-5, -5, 0xc0d8ff], [5, -5, 0xffffff], [-5, 5, 0xffffff]]) {
  const s = new THREE.SpotLight(c, 40, 22, .5, .6, 1.6); s.position.set(x, 7, z); s.target.position.set(0, 0, 0); scene.add(s, s.target);
}
{
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: T.floor, roughness: .9 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.1; floor.receiveShadow = true; scene.add(floor);
  const top = new THREE.Mesh(new THREE.BoxGeometry(7.4, .2, 7.4), [0, 0, new THREE.MeshStandardMaterial({ map: T.canvas, roughness: .85 }), 0, 0, 0].map(m => m || new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: .85 })));
  top.position.y = -.1; top.receiveShadow = true; scene.add(top);
  const skirtMat = new THREE.MeshStandardMaterial({ map: T.apron, roughness: .7 }); T.apron.repeat.set(2, 1);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(7.5, .95, 7.5), [skirtMat, skirtMat, new THREE.MeshStandardMaterial({ color: 0x15161c }), new THREE.MeshStandardMaterial({ color: 0x15161c }), skirtMat, skirtMat]);
  skirt.position.y = -.68; scene.add(skirt);
  const postMat = c => new THREE.MeshStandardMaterial({ color: c, roughness: .5, metalness: .2 });
  const corners = [[3.35, 3.35, 0xd33a30], [-3.35, -3.35, 0x2f63d1], [3.35, -3.35, 0xeeeeee], [-3.35, 3.35, 0xeeeeee]];
  for (const [x, z, c] of corners) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 1.55, 12), postMat(0x2a2a30)); p.position.set(x, .68, z); p.castShadow = true; scene.add(p); const pad = new THREE.Mesh(new THREE.BoxGeometry(.24, 1.1, .24), postMat(c)); pad.position.set(x, .72, z); pad.castShadow = true; scene.add(pad); }
  const ropeCols = [0xd33a30, 0xf2f2f2, 0x2f63d1];
  [.45, .85, 1.25].forEach((y, i) => {
    const m = new THREE.MeshStandardMaterial({ color: ropeCols[i], roughness: .45 });
    for (const [x, z, rot] of [[0, 3.35, 0], [0, -3.35, 0], [3.35, 0, 1], [-3.35, 0, 1]]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 6.7, 8), m); r.rotation.z = Math.PI / 2; if (rot) r.rotation.y = Math.PI / 2; r.position.set(x, y, z); r.castShadow = true; scene.add(r);
    }
  });
  // 조명 트러스
  const truss = new THREE.MeshStandardMaterial({ color: 0x333338, metalness: .6, roughness: .4 });
  for (const [x, z, w, d] of [[0, 3.8, 8, .2], [0, -3.8, 8, .2], [3.8, 0, .2, 8], [-3.8, 0, .2, 8]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, .2, d), truss); b.position.set(x, 7.5, z); scene.add(b); }
  // 관중
  const r = seeded(3), N = 900;
  const bodyG = new THREE.CylinderGeometry(.2, .24, .7, 6), headG = new THREE.SphereGeometry(.13, 8, 6);
  const bodies = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ roughness: 1 }), N);
  const heads = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ color: 0xb08a6a, roughness: 1 }), N);
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const side = i % 4, row = Math.floor(r() * 9), along = (r() - .5) * 18;
    const dist = 6 + row * .9, y = -1.1 + .35 + row * .45;
    let x = along, z = dist; if (side === 1) z = -dist; if (side === 2) { x = dist; z = along; } if (side === 3) { x = -dist; z = along; }
    mtx.makeTranslation(x, y, z); bodies.setMatrixAt(i, mtx);
    mtx.makeTranslation(x, y + .5, z); heads.setMatrixAt(i, mtx);
    bodies.setColorAt(i, col.setHSL(r(), .45, .2 + r() * .3));
  }
  scene.add(bodies, heads);
  const seats = new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 1 });
  for (let i = 0; i < 9; i++) for (const [x, z, w, d] of [[0, 1, 20, .6], [0, -1, 20, .6], [1, 0, .6, 20], [-1, 0, .6, 20]]) {
    const dist = 6 + i * .9, b = new THREE.Mesh(new THREE.BoxGeometry(w, .45 * (i + 1), d), seats);
    b.position.set(x * dist, -1.1 + .225 * (i + 1) - .2, z * dist); scene.add(b);
  }
}
// 관중석 카메라 플래시
const flashes = [];
for (let i = 0; i < 6; i++) { const s = new THREE.PointLight(0xffffff, 0, 6); scene.add(s); flashes.push(s); }

/* ================= 복서 모델 ================= */
const SKIN = [0xe0b48f, 0xc68e64, 0x8d5a3b, 0xf0c8a6];
function sph(r, m, x, y, z, sx = 1, sy = 1, sz = 1) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; }
const LIMB = new THREE.CylinderGeometry(1, .85, 1, 10); LIMB.translate(0, .5, 0);
function limb(m, r) { const o = new THREE.Mesh(LIMB, m); o.castShadow = true; o.userData.r = r; return o; }
function poseLimb(o, a, b) { const d = b.clone().sub(a), l = Math.max(.02, d.length()); o.position.copy(a); o.scale.set(o.userData.r, l, o.userData.r); o.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); }
function ik(S, Hn, pole, a, b) {
  const d = Hn.clone().sub(S); const L = clamp(d.length(), .05, a + b - .001), dir = d.normalize();
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const pn = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return [S.clone().addScaledVector(dir, x).addScaledVector(pn, h), S.clone().addScaledVector(dir, L)];
}
function makeLabel(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 30px "Noto Sans KR", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.8)'; x.strokeText(text, 128, 32); x.fillStyle = '#fff'; x.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(1.3, .32, 1); s.position.y = 2.15; return s;
}
const HIT = new THREE.MeshBasicMaterial({ visible: false });
function makeBoxer(skinC, trunkC, gloveC, name) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: skinC, roughness: .65 });
  const trunks = new THREE.MeshStandardMaterial({ color: trunkC, roughness: .5, metalness: .1 });
  const glove = new THREE.MeshStandardMaterial({ color: gloveC, roughness: .3, metalness: .05 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: .6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: .9 });
  const torso = new THREE.Group(); torso.position.y = .95; g.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(.16, .32, 6, 14), skin); chest.scale.set(1.35, 1, .82); chest.position.y = .33; chest.castShadow = true; torso.add(chest);
  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .3, 16), trunks); shorts.position.y = -.02; shorts.castShadow = true; torso.add(shorts);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(.205, .205, .06, 16), new THREE.MeshStandardMaterial({ color: 0xffffff })); band.position.y = .14; torso.add(band);
  const head = new THREE.Group(); head.position.y = .72; torso.add(head);
  head.add(sph(.115, skin, 0, 0, 0, .92, 1.08, 1), sph(.12, dark, 0, .045, .01, .95, .7, 1.02), sph(.03, skin, 0, -.01, -.11), sph(.03, skin, -.11, 0, 0, .5, 1, 1), sph(.03, skin, .11, 0, 0, .5, 1, 1));
  for (const s of [-1, 1]) head.add(sph(.014, dark, s * .04, .02, -.105));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.055, .065, .12, 10), skin); neck.position.y = .6; torso.add(neck);
  const parts = { upper: [], fore: [], glove: [], thigh: [], shin: [], foot: [] };
  for (let i = 0; i < 2; i++) {
    const u = limb(skin, .055), f = limb(skin, .047); g.add(u, f); parts.upper.push(u); parts.fore.push(f);
    const gl = sph(.085, glove, 0, 0, 0, 1, 1.1, 1.3); g.add(gl); parts.glove.push(gl);
    const th = limb(skin, .075), sh = limb(skin, .055); g.add(th, sh); parts.thigh.push(th); parts.shin.push(sh);
    const ft = new THREE.Mesh(new THREE.BoxGeometry(.11, .09, .24), shoe); ft.castShadow = true; g.add(ft); parts.foot.push(ft);
  }
  const hbHead = new THREE.Mesh(new THREE.SphereGeometry(.15, 8, 6), HIT); head.add(hbHead);
  const label = makeLabel(name); g.add(label);
  return { g, torso, head, parts, label };
}

/* ================= 선수 ================= */
function makeFighter({ id, name, local, ai, skin, trunk, glove }) {
  const av = makeBoxer(skin, trunk, glove, name);
  scene.add(av.g);
  return { id, name, local, ai, av, pos: V(), netPos: V(), yaw: 0, netYaw: 0, head: V(), netHead: V(), knock: V(), gloves: [V(), V()], netGloves: [V(), V()], guard: false, hp: 100, st: 100, down: false, downUntil: 0, downs: 0, dmgTaken: 0, punches: [null, null], bob: rnd(0, 6), lastPos: V(), slipT: 0, slipDir: 1, guardT: 0, cd: 1.5, combo: [], circle: 1, circleT: 0, lastSeen: performance.now() };
}
function removeFighter(f) { if (f) scene.remove(f.av.g); }
function headWorld(f) { return f.local ? cam.position.clone() : f.av.head.getWorldPosition(V()); }
function chestWorld(f) { return V(f.pos.x, 1.2, f.pos.z); }
function toWorld(f, l) { return f.pos.clone().add(rotY(l, f.yaw)); }
function guardLocal(f, i) {
  const hy = f.head.y, hx = f.head.x;
  if (f.guard) return V((i ? .085 : -.085) + hx, 1.6 + hy, -.2);
  return V((i ? .14 : -.14) + hx * .6, 1.45 + hy * .8, i ? -.26 : -.32);
}
function punchExt(p) { const k = (G.t - p.t0) / p.dur; if (k < 0 || k > 1) return 0; return k < .4 ? Math.sin(k / .4 * Math.PI / 2) : 1 - (k - .4) / .6; }
function animBoxer(f, dt) {
  const av = f.av, g = av.g;
  const sp = Math.hypot(f.pos.x - f.lastPos.x, f.pos.z - f.lastPos.z) / Math.max(dt, 1e-3); f.lastPos.copy(f.pos);
  f.bob += dt * (6 + sp * 4);
  g.position.copy(f.pos); g.position.y = Math.abs(Math.sin(f.bob)) * .03;
  g.rotation.y = f.yaw;
  g.rotation.x += ((f.down ? -Math.PI / 2 + .1 : 0) - g.rotation.x) * Math.min(1, dt * 5);
  av.torso.position.set(f.head.x * .45, .95 + f.head.y * .55, 0);
  av.torso.rotation.z = -f.head.x * .6; av.torso.rotation.x = -f.head.y * .7 + f.knock.z * .4;
  av.head.position.set(f.head.x * .3 + f.knock.x * .3, .72 + f.knock.y * .2, f.knock.z * .25);
  g.updateMatrixWorld(true);
  const L = p => g.worldToLocal(p.clone());
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    const sh = L(av.torso.localToWorld(V(s * .23, .52, 0)));
    const [el, hd] = ik(sh, L(f.gloves[i]), V(s * .9, -1, .4), .29, .3);
    poseLimb(av.parts.upper[i], sh, el); poseLimb(av.parts.fore[i], el, hd);
    av.parts.glove[i].position.copy(hd);
    av.parts.glove[i].quaternion.setFromUnitVectors(V(0, 0, -1), hd.clone().sub(el).normalize());
    const hip = V(s * .1, .9, 0), foot = V(s * .17, .08, i ? .12 : -.12);
    const [kn, ft] = ik(hip, foot, V(0, 0, -1), .43, .43);
    poseLimb(av.parts.thigh[i], hip, kn); poseLimb(av.parts.shin[i], kn, ft);
    av.parts.foot[i].position.copy(ft).add(V(0, -.03, -.05));
  }
  f.knock.multiplyScalar(Math.exp(-dt * 7));
}

/* ================= 내 글러브 (1인칭) ================= */
const fp = { gloves: [], arms: [] };
{
  const gm = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: .3 }), wm = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: .5 });
  const am = new THREE.MeshStandardMaterial({ color: 0xd9a27a, roughness: .65 });
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const b = sph(.085, gm, 0, 0, 0, 1, 1.05, 1.3); g.add(b);
    const th = sph(.035, gm, (i ? -1 : 1) * .07, .02, -.03, 1, 1.4, 1); g.add(th);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.06, .065, .08, 14), wm); cuff.rotation.x = Math.PI / 2; cuff.position.z = -.1; cuff.scale.setScalar(.8); g.add(cuff);
    g.scale.setScalar(.85); scene.add(g); fp.gloves.push(g);
    const a = limb(am, .05); scene.add(a); fp.arms.push(a);
    g.visible = a.visible = false;
  }
}

/* ================= 소리 ================= */
let ac = null, noiseBuf = null, crowdGain = null;
function initAudio() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    if (!noiseBuf) {
      const len = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, len, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = .5;
      crowdGain = ac.createGain(); crowdGain.gain.value = .025; src.connect(f); f.connect(crowdGain); crowdGain.connect(ac.destination); src.start();
    }
  } catch (e) { ac = null; }
}
function noise(freq, dur, vol, type = 'lowpass') {
  if (!ac || !noiseBuf) return;
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t, Math.random(), dur + .05);
}
function tone(f, d, v = .05, type = 'sine', to = 0) {
  if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d);
}
const SND = {
  thud: (big) => { noise(big ? 380 : 520, .18, big ? .9 : .6); tone(big ? 90 : 120, .12, .25, 'sine', 50); },
  block: () => { noise(1400, .08, .35, 'bandpass'); tone(260, .06, .06, 'triangle'); },
  whiff: () => noise(1800, .2, .12, 'bandpass'),
  bell: () => { for (const [f, v] of [[1180, .12], [2360, .05], [3540, .03]]) tone(f, 1.6, v); },
  cheer: (v = .12) => { if (!ac || !crowdGain) return; const t = ac.currentTime; crowdGain.gain.cancelScheduledValues(t); crowdGain.gain.setValueAtTime(crowdGain.gain.value, t); crowdGain.gain.linearRampToValueAtTime(v, t + .1); crowdGain.gain.linearRampToValueAtTime(.025, t + 2.2); }
};

/* ================= 효과 ================= */
const fx = [];
function addFx(obj, life, upd) { scene.add(obj); fx.push({ obj, life, max: life, upd }); }
function updateFx(dt) { for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.life -= dt; if (f.upd) f.upd(f, dt, Math.max(0, f.life / f.max)); if (f.life <= 0) { scene.remove(f.obj); f.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); fx.splice(i, 1); } } }
function spark(p, color = 0xfff2c0, n = 18, sp = 3) {
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) vel.push(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(.4, 1) * sp));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: .035, transparent: true, depthWrite: false })); pts.position.copy(p);
  addFx(pts, .35, (f, dt, k) => { const a = geo.attributes.position; vel.forEach((v, j) => { v.y -= 6 * dt; a.array[j * 3] += v.x * dt; a.array[j * 3 + 1] += v.y * dt; a.array[j * 3 + 2] += v.z * dt; }); a.needsUpdate = true; pts.material.opacity = k; });
}

/* ================= 펀치 ================= */
const pending = [];
function launch(f, i, kind, aim) {
  // aim: { part: 'head'|'body'|null, point: Vector3 }
  if (M.phase !== 'fight' || f.down) return false;
  if (f.punches[i] && G.t - f.punches[i].t0 < .28) return false;
  let pow = 1;
  if (f.local) { if (f.st < COST[kind]) pow = .4; f.st = Math.max(0, f.st - COST[kind]); G.stats.thrown++; }
  f.punches[i] = { t0: G.t, dur: .32, kind, part: aim.part, target: aim.point.clone() };
  SND.whiff();
  const target = f === me ? op : me;
  if (!target) return true;
  if (f.local && G.online) { netSend({ t: 'punch', kind, part: aim.part, aim: arr(aim.point), pow, i }); return true; }
  if (target.ai) aiReact(target, aim.part);
  pending.push({ at: G.t + .13, att: f, vic: target, kind, part: aim.part, aim: aim.point.clone(), pow });
  return true;
}
function resolveHit(vic, att, kind, part, aim, pow) {
  if (!vic || vic.down || M.phase !== 'fight') return { res: 'miss' };
  if (!part) return { res: 'miss' };
  let res = 'hit', dmg = DMG[kind] * (part === 'head' ? 1.2 : .9) * pow * (att && att.ai ? G.ai.dmg : 1);
  if (part === 'head') {
    const hw = headWorld(vic);
    if (hw.distanceTo(aim) > .28) res = 'miss';
    else if (vic.guard) { res = 'block'; dmg *= .12; }
  } else {
    const d = att ? Math.hypot(att.pos.x - vic.pos.x, att.pos.z - vic.pos.z) : 0;
    if (d > 1.45) res = 'miss';
  }
  if (res === 'miss') return { res };
  dmg = Math.round(dmg * 10) / 10;
  vic.hp = Math.max(0, vic.hp - dmg); vic.dmgTaken += dmg;
  if (part === 'body' && res === 'hit') vic.st = Math.max(0, vic.st - dmg * 1.5);
  const dir = att ? vic.pos.clone().sub(att.pos).setY(0).normalize() : V(0, 0, 1);
  const local = rotY(dir, -vic.yaw);
  vic.knock.add(V(local.x, part === 'head' && kind === 'upper' ? .6 : 0, local.z).multiplyScalar(res === 'hit' ? (kind === 'jab' ? .25 : .5) : .08));
  if (vic.local) {
    if (res === 'hit') { G.vig = Math.min(1, G.vig + dmg / 14); G.shake = Math.max(G.shake, dmg / 25); G.knock.add(V(rnd(-.04, .04), part === 'head' ? .03 : -.02, .05).multiplyScalar(dmg / 5)); SND.thud(dmg > 9); if (part === 'head') flashWhite(dmg / 40); }
    else SND.block();
  }
  if (vic.hp <= 0 && !vic.down) knockDown(vic, att);
  return { res, dmg, part, kind };
}
function feedback(r, f, aimPoint) {
  // 공격자 쪽 화면 효과
  if (r.res === 'hit') {
    G.stats.landed++;
    spark(aimPoint, 0xfff2c0, r.dmg > 9 ? 30 : 16, r.dmg > 9 ? 4 : 2.5);
    SND.thud(r.dmg > 9); if (r.dmg > 10) SND.cheer(.1);
    pop(r.part === 'head' ? `${KIND_KO[r.kind]}!` : '바디!', aimPoint);
  } else if (r.res === 'block') { SND.block(); pop('막힘', aimPoint); spark(aimPoint, 0xaad4ff, 8, 1.5); }
  else pop('빗나감', aimPoint);
}
function processPending() {
  for (let i = pending.length - 1; i >= 0; i--) {
    const p = pending[i]; if (G.t < p.at) continue; pending.splice(i, 1);
    const r = resolveHit(p.vic, p.att, p.kind, p.part, p.aim, p.pow);
    if (p.att.local) feedback(r, p.att, p.aim);
    else if (p.vic.local && r.res === 'miss' && p.part === 'head') pop('피했다!', cam.position.clone().add(rotY(V(0, -.15, -.8), me.yaw)));
  }
}
function knockDown(f, by) {
  f.down = true; f.downs++; f.downUntil = G.t + DOWN_T; f.hp = 0; f.punches = [null, null];
  SND.cheer(.18); banner(f === me ? '다운!' : `${f.name} 다운!`, 1500);
  if (f.local && G.online) netSend({ t: 'down', downs: f.downs });
  if (f.downs >= 3) { const w = f === me ? op : me; setTimeout(() => endMatch(w, 'KO'), 1200); if (f.local && G.online) netSend({ t: 'ko' }); }
}
function getUp(f) { f.down = false; f.hp = 45; f.st = Math.max(f.st, 50); f.knock.set(0, 0, 0); if (f.local && G.online) netSend({ t: 'up' }); }

/* ================= AI ================= */
function aiReact(a, part) {
  if (Math.random() > G.ai.react) return;
  setTimeout(() => {
    if (part === 'head') { if (Math.random() < .5) a.guardT = .55; else { a.slipT = .45; a.slipDir = Math.random() < .5 ? -1 : 1; } }
    else if (part === 'body' && Math.random() < .5) a.backT = .35;
  }, 40 + Math.random() * 40);
}
function updateAI(a, dt) {
  const t = me;
  if (a.down) { if (G.t > a.downUntil && a.downs < 3) getUp(a); return; }
  const to = t.pos.clone().sub(a.pos).setY(0), d = to.length() || 1, fwd = to.clone().divideScalar(d), side = V(-fwd.z, 0, fwd.x);
  a.yaw = Math.atan2(-fwd.x, -fwd.z);
  a.circleT -= dt; if (a.circleT <= 0) { a.circle = Math.random() < .3 ? 0 : (Math.random() < .5 ? -1 : 1); a.circleT = rnd(1, 2.5); }
  let f = clamp((d - .95) * 2.2, -1, 1);
  a.backT = Math.max(0, (a.backT || 0) - dt); if (a.backT > 0) f = -1.2;
  const sp = 1.4 * G.ai.spd;
  if (M.phase === 'fight') a.pos.addScaledVector(fwd, f * sp * dt).addScaledVector(side, a.circle * .5 * sp * dt);
  // 머리 움직임
  a.slipT = Math.max(0, a.slipT - dt); a.guardT = Math.max(0, a.guardT - dt);
  const weave = V(Math.sin(G.t * 1.7 + a.bob) * .06, Math.sin(G.t * 2.3) * .02 - .02, 0);
  if (a.slipT > 0) weave.set(a.slipDir * .3, -.12, 0);
  a.head.lerp(weave, Math.min(1, dt * 12));
  const hp = a.hp / 100;
  a.guard = a.guardT > 0 || (M.phase === 'fight' && Math.sin(G.t * .9 + 1) > (.3 + hp * .3) && a.slipT <= 0);
  // 공격
  a.cd -= dt;
  if (M.phase === 'fight' && !t.down && a.cd <= 0 && d < 1.3 && !a.combo.length) {
    const n = 1 + (Math.random() < .4) + (G.ai.cd < 1.5 && Math.random() < .3);
    for (let k = 0; k < n; k++) a.combo.push(G.t + k * .32 + rnd(0, .08));
    a.cd = G.ai.cd * rnd(.7, 1.4);
  }
  if (a.combo.length && G.t >= a.combo[0]) {
    a.combo.shift();
    const i = Math.random() < .55 ? 0 : 1;
    const kind = i === 0 ? (Math.random() < .7 ? 'jab' : 'hook') : (['straight', 'straight', 'hook', 'upper'])[Math.random() * 4 | 0];
    const body = Math.random() < .3;
    const point = body ? chestWorld(t).add(V(rnd(-.1, .1), -.1, 0)) : cam.position.clone().add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(G.ai.err));
    a.guard = false; a.guardT = 0;
    launch(a, i, kind, { part: body ? 'body' : 'head', point });
  }
  aiGloves(a);
  if (a.st < 100) a.st = Math.min(100, a.st + 12 * dt);
}
function aiGloves(f) {
  for (let i = 0; i < 2; i++) {
    const base = toWorld(f, guardLocal(f, i));
    const p = f.punches[i], e = p ? punchExt(p) : 0;
    if (p && e > 0) {
      let tgt = p.target.clone();
      const sh = toWorld(f, V((i ? .23 : -.23), 1.45, 0)), dd = tgt.clone().sub(sh);
      if (dd.length() > .62) tgt = sh.add(dd.setLength(.62));
      if (p.kind === 'hook') base.add(rotY(V(i ? .25 : -.25, 0, .05), f.yaw));
      if (p.kind === 'upper') base.add(V(0, -.2, 0));
      f.gloves[i].copy(base.lerp(tgt, e));
    } else f.gloves[i].copy(base);
  }
}

/* ================= 카메라 인식 ================= */
const vid = $('vid'), ov = $('ov'), octx = ov.getContext('2d');
let handsModel = null, poseModel = null, handRes = null, poseRes = null, lastVT = -1, frame = 0;
const calib = { n: 0, need: 40, palm: 0, palmN: 0, mx: 0, sw: 0, nrel: 0, ny: 0, poseN: 0 };
const HS = [0, 1].map(() => ({ vis: false, seen: 0, sx: .5, sy: .45, vx: 0, vy: 0, rs: 1, vr: 0, ready: true, lastPunch: 0, px: .5, py: .45 }));
const inp = { fwd: 0, side: 0, guard: false };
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
  const make = async (Cls, url, extra) => { for (const delegate of ['GPU', 'CPU']) { try { return await Cls.createFromOptions(files, { baseOptions: { modelAssetPath: url, delegate }, runningMode: 'VIDEO', ...extra }); } catch (err) { if (delegate === 'CPU') throw err; } } };
  handsModel = await make(Vn.HandLandmarker, HAND_URL, { numHands: 2, minHandDetectionConfidence: .45, minTrackingConfidence: .45 });
  try { poseModel = await make(Vn.PoseLandmarker, POSE_URL, { numPoses: 1 }); } catch (e) { poseModel = null; }
  $('cam').style.display = 'block';
}
function recal() { Object.assign(calib, { n: 0, palm: 0, palmN: 0, mx: 0, sw: 0, nrel: 0, ny: 0, poseN: 0 }); }
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function track(dt) {
  if (!handsModel || vid.readyState < 2) return;
  const now = performance.now();
  if (vid.currentTime === lastVT) return;
  const fdt = Math.max(dt, 1 / 60);
  lastVT = vid.currentTime; frame++;
  try { handRes = handsModel.detectForVideo(vid, now); if (poseModel && frame % 2 === 0) poseRes = poseModel.detectForVideo(vid, now); } catch (e) { /* 무시 */ }
  const pl = poseRes && poseRes.landmarks && poseRes.landmarks[0];
  // 손
  const list = (handRes && handRes.landmarks || []).map(lm => ({ palm: (d2(lm[0], lm[5]) + d2(lm[0], lm[17]) + d2(lm[5], lm[17])) / 3, sx: 1 - (lm[0].x + lm[9].x) / 2, sy: (lm[0].y + lm[9].y) / 2 })).sort((a, b) => a.sx - b.sx);
  if (list.length === 1) { const h = list[0]; list.length = 0; list[h.sx < .5 ? 0 : 1] = h; }
  const calibrating = calib.n < calib.need;
  if (calibrating) {
    for (const h of list) if (h) { calib.palm += h.palm; calib.palmN++; }
    if (pl) { calib.mx += (pl[11].x + pl[12].x) / 2; calib.sw += Math.abs(pl[11].x - pl[12].x); calib.nrel += pl[0].x - (pl[11].x + pl[12].x) / 2; calib.ny += pl[0].y; calib.poseN++; }
    calib.n++;
  }
  const base = calib.palmN ? calib.palm / calib.palmN : .1;
  HS.forEach((h, i) => {
    const d = list[i];
    if (!d) { if (now - h.seen > 250) h.vis = false; return; }
    h.vis = true; h.seen = now;
    const r = d.palm / base, prevRs = h.rs;
    h.rs += (r - h.rs) * .6;
    h.vr += ((h.rs - prevRs) / fdt - h.vr) * .6;
    h.vx += ((d.sx - h.sx) / fdt - h.vx) * .5; h.vy += ((d.sy - h.sy) / fdt - h.vy) * .5;
    h.sx = d.sx; h.sy = d.sy;
    if (!h.ready && (h.rs < 1.1 || G.t - h.lastPunch > .7)) h.ready = true;
    if (!calibrating && h.ready && h.vr > 1.8 && h.rs > 1.12) {
      const kind = h.vy < -1.3 ? 'upper' : Math.abs(h.vx) > 1.4 ? 'hook' : (i === 0 ? 'jab' : 'straight');
      if (playerPunch(i, kind)) { h.ready = false; h.lastPunch = G.t; }
    }
  });
  // 가드
  if (pl) {
    const nx = 1 - pl[0].x, ny = pl[0].y;
    inp.guard = HS.every(h => h.vis && h.sy < ny + .17 && Math.abs(h.sx - nx) < .2 && h.rs < 1.3);
  } else inp.guard = HS.every(h => h.vis && h.sy < .5 && Math.abs(h.sx - .5) < .22 && h.rs < 1.3);
  // 몸 (피하기·스텝)
  if (pl && !calibrating && calib.poseN > 5) {
    const mx0 = calib.mx / calib.poseN, sw0 = calib.sw / calib.poseN, nrel0 = calib.nrel / calib.poseN, ny0 = calib.ny / calib.poseN;
    const mx = (pl[11].x + pl[12].x) / 2, sw = Math.abs(pl[11].x - pl[12].x), nrel = pl[0].x - mx;
    G.headT.x = clamp(-(nrel - nrel0) * 3, -.35, .35);
    G.headT.y = -clamp((pl[0].y - ny0) * 2.2, 0, .45);
    const sx = -(mx - mx0); inp.side = Math.sign(sx) * clamp((Math.abs(sx) - .06) / .1, 0, 1);
    const ratio = sw / Math.max(sw0, .01); inp.fwd = ratio > 1.1 ? clamp((ratio - 1.1) / .15, 0, 1) : ratio < .9 ? -clamp((.9 - ratio) / .12, 0, 1) : 0;
  } else if (!pl) { inp.fwd = inp.side = 0; }
  drawOverlay(pl);
}
function drawOverlay(pl) {
  octx.clearRect(0, 0, 640, 480);
  if (pl) {
    octx.strokeStyle = '#f5c542'; octx.lineWidth = 5;
    for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]]) { octx.beginPath(); octx.moveTo(pl[a].x * 640, pl[a].y * 480); octx.lineTo(pl[b].x * 640, pl[b].y * 480); octx.stroke(); }
    octx.beginPath(); octx.arc(pl[0].x * 640, pl[0].y * 480, 16, 0, 7); octx.stroke();
  }
  octx.fillStyle = '#ff5b5b';
  for (const lm of (handRes && handRes.landmarks) || []) for (const p of lm) { octx.beginPath(); octx.arc(p.x * 640, p.y * 480, 3.5, 0, 7); octx.fill(); }
  const m = [];
  if (inp.guard) m.push('가드'); if (Math.abs(G.headT.x) > .12) m.push('피하기'); if (G.headT.y < -.12) m.push('숙이기');
  if (inp.fwd > .1) m.push('전진'); if (inp.fwd < -.1) m.push('후진'); if (Math.abs(inp.side) > .1) m.push('옆 스텝');
  $('camtxt').textContent = `주먹 ${HS.filter(h => h.vis).length}개` + (m.length ? ' · ' + m.join(' ') : '');
}
G.headT = V();

/* ================= 내 펀치·움직임 ================= */
const mouse = { x: innerWidth / 2, y: innerHeight * .45 };
const key = {};
function gloveScreen(i) {
  if (G.ctrl === 'mouse') return { sx: mouse.x / innerWidth + (i ? .07 : -.07), sy: mouse.y / innerHeight };
  return { sx: HS[i].sx, sy: HS[i].sy };
}
function trackedGloveLocal(i) {
  const s = gloveScreen(i), vis = G.ctrl === 'mouse' || HS[i].vis;
  if (!vis) return V((i ? .18 : -.18) + me.head.x, 1.2, -.35);
  const ext = G.ctrl === 'cam' ? clamp((HS[i].rs - 1) / .55, 0, 1) : 0;
  return V((s.sx - .5) * .95 + (i ? .05 : -.05) + me.head.x, EYE - .2 + me.head.y + (.42 - s.sy) * .8, -(.4 + ext * .35));
}
function playerPunch(i, kind) {
  if (!me || !G.running) return false;
  const gl = toWorld(me, trackedGloveLocal(i));
  const dir = gl.clone().add(rotY(V(0, 0, -.6), me.yaw)).sub(cam.position).normalize();
  const aim = aimPart(cam.position, dir);
  const ok = launch(me, i, kind, aim);
  return ok;
}
function aimPart(origin, dir) {
  if (!op || op.down) return { part: null, point: origin.clone().addScaledVector(dir, REACH) };
  const hc = headWorld(op);
  const best = [];
  const test = (c, r, part) => { const oc = c.clone().sub(origin), t = oc.dot(dir); if (t < 0 || t > REACH) return; const dd = oc.clone().sub(dir.clone().multiplyScalar(t)).length(); if (dd < r) best.push({ t, part, point: origin.clone().addScaledVector(dir, t) }); };
  test(hc, .2, 'head');
  for (const y of [1.3, 1.12]) test(V(op.pos.x, y, op.pos.z), .25, 'body');
  best.sort((a, b) => a.t - b.t);
  if (best.length) { const b = best[0]; if (b.part === 'head') b.point = hc.clone().lerp(b.point, .4); return b; }
  return { part: null, point: origin.clone().addScaledVector(dir, REACH) };
}
function updateMe(dt) {
  if (!me) return;
  if (me.down) { if (G.t > me.downUntil && me.downs < 3) getUp(me); return; }
  const kb = G.ctrl === 'mouse';
  let fwd = inp.fwd, side = inp.side;
  if (kb) {
    fwd = (key.KeyW ? 1 : 0) - (key.KeyS ? 1 : 0); side = (key.KeyD ? 1 : 0) - (key.KeyA ? 1 : 0);
    G.headT.set((key.KeyX ? .3 : 0) - (key.KeyZ ? .3 : 0), key.KeyC ? -.35 : 0, 0);
  }
  me.head.lerp(G.headT, Math.min(1, dt * 14));
  me.guard = M.phase === 'fight' && (kb ? !!key.Space : inp.guard);
  if (M.phase === 'fight') {
    const tgt = op ? op.pos : V(0, 0, -1);
    const to = tgt.clone().sub(me.pos).setY(0), d = to.length() || 1, fw = to.divideScalar(d), sd = V(-fw.z, 0, fw.x);
    me.pos.addScaledVector(fw, fwd * 1.5 * dt).addScaledVector(sd, side * 1.3 * dt);
  }
  if (op) { const to = op.pos.clone().sub(me.pos); me.yaw = Math.atan2(-to.x, -to.z); }
  me.st = Math.min(100, me.st + (me.guard ? 8 : 16) * dt);
  for (let i = 0; i < 2; i++) {
    const tr = toWorld(me, trackedGloveLocal(i));
    const p = me.punches[i], e = p ? punchExt(p) : 0;
    if (p && e > 0) {
      let tgt = p.target.clone(); const sh = toWorld(me, V(i ? .2 : -.2, 1.42, 0)), dd = tgt.clone().sub(sh);
      if (dd.length() > .66) tgt = sh.add(dd.setLength(.66));
      me.gloves[i].copy(tr.lerp(tgt, e * .9));
    } else me.gloves[i].lerp(tr, Math.min(1, dt * 20));
  }
}
function separate() {
  for (const f of [me, op]) if (f) { f.pos.x = clamp(f.pos.x, -RING, RING); f.pos.z = clamp(f.pos.z, -RING, RING); f.pos.y = 0; }
  if (me && op) {
    const d = me.pos.clone().sub(op.pos).setY(0), l = d.length();
    if (l < .62 && l > 1e-4) { const push = d.setLength((.62 - l) / 2); me.pos.add(push); if (!G.online) op.pos.sub(push); }
  }
}

/* ================= 경기 진행 ================= */
const authority = () => !G.online || G.isHost;
function setPhase(ph) {
  const prev = M.phase; M.phase = ph; M.phaseT = G.t;
  if (ph === 'break') { for (const f of [me, op]) if (f && (f.local || f.ai)) { f.hp = Math.min(100, f.hp + 20); f.st = 100; } banner(`${M.round}라운드 종료`, 2000); SND.bell(); }
  if (ph === 'intro') { banner(`${M.round}라운드`, 1800); }
  if (ph === 'fight' && prev === 'intro') { banner('파이트!', 900); SND.bell(); SND.cheer(.12); }
  if (authority() && G.online) sendMatch();
}
function sendMatch() { netSend({ t: 'match', ph: M.phase, rd: M.round, tl: +M.tLeft.toFixed(1), rs: G.rounds }); }
function matchTick(dt) {
  if (M.phase === 'end' || M.phase === 'menu') return;
  const anyDown = (me && me.down) || (op && op.down);
  if (!authority()) return;
  if (M.phase === 'wait') { if (op) { M.round = 1; M.tLeft = ROUND_T; setPhase('intro'); } return; }
  if (M.phase === 'intro' && G.t - M.phaseT > 2.4) setPhase('fight');
  else if (M.phase === 'fight') {
    if (anyDown) { setPhase('down'); return; }
    M.tLeft -= dt;
    if (M.tLeft <= 0) {
      if (M.round < G.rounds) setPhase('break');
      else decide();
    }
  } else if (M.phase === 'down') { if (!anyDown) setPhase('fight'); }
  else if (M.phase === 'break' && G.t - M.phaseT > BREAK_T) { M.round++; M.tLeft = ROUND_T; setPhase('intro'); }
  G.matchT -= dt; if (G.online && G.matchT <= 0) { G.matchT = .5; sendMatch(); }
}
function decide() {
  if (!op) return;
  const w = Math.abs(me.dmgTaken - op.dmgTaken) < 3 ? null : (me.dmgTaken < op.dmgTaken ? me : op);
  if (G.online) netSend({ t: 'end', winner: w ? w.id : null, reason: '판정' });
  endMatch(w, '판정');
}
function endMatch(w, reason) {
  if (M.phase === 'end') return;
  M.phase = 'end'; SND.bell(); SND.cheer(.2);
  if (G.online && authority() && reason === 'KO') netSend({ t: 'end', winner: w ? w.id : null, reason });
  const win = w === me, draw = !w;
  banner(draw ? '무승부!' : win ? (reason === 'KO' ? 'KO 승리!' : '판정승!') : (reason === 'KO' ? 'KO 패배' : '판정패'), 2500);
  setTimeout(() => {
    $('endt').textContent = draw ? '무승부' : win ? '승리!' : '패배';
    $('ends').textContent = reason === 'KO' ? 'KO' : `${Math.round(op ? op.dmgTaken : 0)} : ${Math.round(me.dmgTaken)}`;
    const acc = G.stats.thrown ? Math.round(G.stats.landed / G.stats.thrown * 100) : 0;
    $('endl').textContent = `펀치 ${G.stats.thrown}개 중 ${G.stats.landed}개 명중 (${acc}%) · 준 피해 ${Math.round(op ? op.dmgTaken : 0)} · 받은 피해 ${Math.round(me.dmgTaken)}`;
    $('endp').classList.remove('hidden');
  }, 2600);
}
function resetMatch() {
  for (const f of [me, op]) if (f) Object.assign(f, { hp: 100, st: 100, down: false, downs: 0, dmgTaken: 0, punches: [null, null] });
  if (me) me.pos.set(0, 0, G.online && !G.isHost ? -1.1 : 1.1);
  if (op && !G.online) op.pos.set(0, 0, -1.1);
  G.stats = { thrown: 0, landed: 0 };
  M.round = 1; M.tLeft = ROUND_T; $('endp').classList.add('hidden');
  if (authority()) setPhase(op ? 'intro' : 'wait'); else M.phase = 'wait';
}

/* ================= 온라인 ================= */
const net = { peer: null, conn: null };
function loadPeerLib() { if (window.Peer) return Promise.resolve(); return new Promise((res, rej) => { const s = document.createElement('script'); s.src = PEER_JS; s.onload = res; s.onerror = () => rej(new Error('온라인 모듈을 불러오지 못했어요.')); document.head.appendChild(s); }); }
function genCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.random() * A.length | 0]; return s; }
function bindConn(conn) {
  conn.on('data', onNet);
  conn.on('close', () => { if (net.conn === conn) { net.conn = null; removeFighter(op); op = null; banner('상대가 나갔어요', 2200); if (G.isHost && M.phase !== 'end') { M.phase = 'wait'; } else if (!G.isHost) $('room').textContent = '방이 닫혔어요 — 나가기를 눌러 주세요'; } });
}
function hostRoom() {
  return new Promise((res, rej) => {
    const code = genCode(), peer = new Peer('box-' + code); let opened = false;
    peer.on('open', id => { opened = true; G.myId = id; G.code = code; G.isHost = true; net.peer = peer; res(); });
    peer.on('error', err => { if (!opened) { peer.destroy(); rej(err); } });
    peer.on('connection', conn => {
      conn.on('open', () => {
        if (net.conn && net.conn.open) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
        net.conn = conn; bindConn(conn); conn.send({ t: 'hello', rs: G.rounds });
      });
    });
  });
}
function joinRoom(code) {
  return new Promise((res, rej) => {
    const peer = new Peer();
    const to = setTimeout(() => { peer.destroy(); rej(new Error('연결 시간이 초과됐어요. 코드와 네트워크를 확인해 주세요.')); }, 15000);
    peer.on('open', id => {
      G.myId = id;
      const conn = peer.connect('box-' + code, { reliable: true });
      conn.on('data', d => {
        if (d && d.t === 'full') { clearTimeout(to); rej(new Error('이미 두 명이 경기 중인 방이에요.')); return; }
        if (d && d.t === 'hello' && !net.conn) { clearTimeout(to); net.conn = conn; net.peer = peer; G.code = code; G.rounds = clamp(+d.rs || 3, 1, 5); bindConn(conn); res(); }
      });
    });
    peer.on('error', err => { clearTimeout(to); peer.destroy(); rej(err.type === 'peer-unavailable' ? new Error('그 코드의 방을 찾을 수 없어요.') : err); });
  });
}
function netSend(m) { if (G.online && net.conn && net.conn.open) net.conn.send(m); }
const num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d;
const vec = a => Array.isArray(a) ? V(num(a[0]), num(a[1]), num(a[2])) : V();
function onNet(m) {
  if (!m || typeof m !== 'object' || !G.running) return;
  if (m.t === 'st') {
    if (!op) {
      op = makeFighter({ id: 'op', name: String(m.n || '상대').slice(0, 10), local: false, ai: false, skin: SKIN[num(m.sk) % 4], trunk: 0x2f63d1, glove: 0x2f63d1 });
      op.pos.copy(vec(m.p)); $('nOp').textContent = op.name; op.av.label.visible = false; SND.cheer(.12);
    }
    op.netPos.copy(vec(m.p)); op.netYaw = num(m.y); op.netHead.copy(vec(m.h));
    if (Array.isArray(m.g)) { op.netGloves[0].set(num(m.g[0]), num(m.g[1]), num(m.g[2])); op.netGloves[1].set(num(m.g[3]), num(m.g[4]), num(m.g[5])); }
    op.guard = !!m.gd; op.hp = num(m.hp, 100); op.st = num(m.st, 100); op.downs = num(m.ds); op.dmgTaken = num(m.dt); op.down = !!m.dn; op.lastSeen = performance.now();
  } else if (m.t === 'punch') {
    if (!op || !me) return;
    const kind = DMG[m.kind] ? m.kind : 'jab', part = m.part === 'head' || m.part === 'body' ? m.part : null, aim = vec(m.aim);
    const i = m.i === 1 ? 1 : 0;
    op.punches[i] = { t0: G.t, dur: .32, kind, part, target: aim };
    const r = resolveHit(me, op, kind, part, aim, clamp(num(m.pow, 1), .3, 1));
    netSend({ t: 'res', res: r.res, dmg: r.dmg || 0, part: r.part || part, kind, aim: arr(aim) });
  } else if (m.t === 'res') {
    if (!op) return;
    const r = { res: ['hit', 'block', 'miss'].includes(m.res) ? m.res : 'miss', dmg: num(m.dmg), part: m.part, kind: DMG[m.kind] ? m.kind : 'jab' };
    const aim = vec(m.aim);
    if (r.res === 'hit') { const dir = rotY(op.pos.clone().sub(me.pos).setY(0).normalize(), -op.yaw); op.knock.add(V(dir.x, r.kind === 'upper' ? .6 : 0, dir.z).multiplyScalar(r.kind === 'jab' ? .25 : .5)); }
    feedback(r, me, aim);
  } else if (m.t === 'down') { if (op) { op.down = true; op.downUntil = G.t + DOWN_T; op.downs = num(m.downs, op.downs + 1); SND.cheer(.18); banner(`${op.name} 다운!`, 1500); } }
  else if (m.t === 'up') { if (op) op.down = false; }
  else if (m.t === 'ko') { if (op) setTimeout(() => endMatch(me, 'KO'), 1200); }
  else if (m.t === 'match' && !G.isHost) {
    const ph = ['wait', 'intro', 'fight', 'break', 'down', 'end'].includes(m.ph) ? m.ph : M.phase;
    M.round = num(m.rd, 1); M.tLeft = num(m.tl, ROUND_T); G.rounds = num(m.rs, G.rounds);
    if (ph !== M.phase && M.phase !== 'end') setPhase(ph);
  } else if (m.t === 'end') {
    const w = m.winner === G.myId + ':me' ? me : m.winner ? op : null;
    endMatch(w, m.reason === 'KO' ? 'KO' : '판정');
  } else if (m.t === 'rematch') { resetMatch(); }
}
function netTick(dt) {
  if (!G.online || !me) return;
  G.netT -= dt; if (G.netT > 0) return; G.netT = 1 / 20;
  netSend({ t: 'st', n: me.name, sk: 0, p: arr(me.pos), y: +me.yaw.toFixed(3), h: arr(me.head), g: [...arr(me.gloves[0]), ...arr(me.gloves[1])], gd: me.guard, hp: me.hp, st: Math.round(me.st), ds: me.downs, dt: me.dmgTaken, dn: me.down });
}
function updateRemote(dt) {
  if (!op || op.ai) return;
  if (performance.now() - op.lastSeen > 6000) { removeFighter(op); op = null; return; }
  const k = 1 - Math.pow(.0002, dt);
  op.pos.lerp(op.netPos, k); op.yaw += angDiff(op.yaw, op.netYaw) * k; op.head.lerp(op.netHead, k);
  for (let i = 0; i < 2; i++) op.gloves[i].lerp(op.netGloves[i], 1 - Math.pow(.00002, dt));
}

/* ================= 화면 ================= */
function banner(t, ms = 1400) { const b = $('banner'); b.textContent = t; b.style.opacity = 1; clearTimeout(banner.h); banner.h = setTimeout(() => b.style.opacity = 0, ms); }
function pop(text, p) {
  const v = p.clone().project(cam); const el = $('pop');
  el.textContent = text; el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - v.y) / 2 * innerHeight - 30) + 'px';
  el.style.transition = 'none'; el.style.opacity = 1; el.style.transform = 'translate(-50%,-50%) scale(1.2)';
  requestAnimationFrame(() => { el.style.transition = 'opacity .6s, transform .6s'; el.style.opacity = 0; el.style.transform = 'translate(-50%,-90%) scale(1)'; });
}
function flashWhite(a) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = clamp(a, 0, .5); requestAnimationFrame(() => { f.style.transition = 'opacity .3s'; f.style.opacity = 0; }); }
const fmt = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.ceil(s) % 60)).padStart(2, '0')}`;
function updateHud(dt) {
  G.vig = Math.max(0, G.vig - dt * 1.5);
  $('vig').style.opacity = me ? Math.max(G.vig, me.down ? .7 : clamp((35 - me.hp) / 60, 0, .45)) : 0;
  if (!me || M.phase === 'menu') return;
  $('hpMe').firstChild.style.width = me.hp + '%'; $('stMe').firstChild.style.width = me.st + '%';
  $('dMe').textContent = me.downs ? '다운 ' + '●'.repeat(me.downs) : '';
  if (op) { $('hpOp').firstChild.style.width = op.hp + '%'; $('stOp').firstChild.style.width = op.st + '%'; $('dOp').textContent = op.downs ? '●'.repeat(op.downs) + ' 다운' : ''; }
  $('time').textContent = M.phase === 'wait' ? '--:--' : fmt(Math.max(0, M.tLeft));
  $('rnd').textContent = M.phase === 'wait' ? '상대를 기다리는 중' : M.phase === 'break' ? '쉬는 시간' : `${M.round} / ${G.rounds}라운드`;
  const downF = me.down ? me : op && op.down ? op : null;
  const c = $('count');
  if (downF && M.phase !== 'end') { c.classList.remove('hidden'); c.textContent = Math.max(1, Math.ceil(downF.downUntil - G.t)); if (!op || !op.local) { /* 원격 다운 카운트는 대략 */ } }
  else c.classList.add('hidden');
  const camMode = G.ctrl === 'cam';
  $('guide').classList.toggle('hidden', M.phase === 'end');
  $('guide').textContent = camMode ? '👊 주먹 뻗기 = 펀치  ·  두 주먹 얼굴 앞 = 가드  ·  고개 옆으로/숙이기 = 피하기  ·  몸 앞뒤 = 스텝' : '클릭 잽 · 오른쪽 클릭 스트레이트 · Q/E 훅 · F 어퍼컷 · Space 가드 · Z/X 피하기 · C 숙이기 · WASD';
  $('calmsg').classList.toggle('hidden', !(camMode && calib.n < calib.need));
}
function updateCamera(dt) {
  if (me && M.phase !== 'menu') {
    G.knock.multiplyScalar(Math.exp(-dt * 8));
    const h = me.down ? V(0, .35 - EYE, .2) : V(me.head.x, me.head.y, 0);
    cam.position.copy(toWorld(me, V(h.x + G.knock.x, EYE + h.y + G.knock.y, h.z + G.knock.z)));
    if (G.shake > 0) { cam.position.x += rnd(-1, 1) * G.shake * .03; cam.position.y += rnd(-1, 1) * G.shake * .03; G.shake = Math.max(0, G.shake - dt * 3); }
    cam.rotation.set(-.04 + G.knock.y * 2 + (me.down ? .5 : 0), me.yaw + G.knock.x * 1.5, -me.head.x * .25 + (me.down ? .4 : 0));
    cam.updateMatrixWorld();
    for (let i = 0; i < 2; i++) {
      const show = !me.down && (G.ctrl === 'mouse' || HS[i].vis || (me.punches[i] && punchExt(me.punches[i]) > 0));
      fp.gloves[i].visible = fp.arms[i].visible = show;
      if (!show) continue;
      fp.gloves[i].position.copy(me.gloves[i]);
      fp.gloves[i].lookAt(me.gloves[i].clone().add(me.gloves[i].clone().sub(cam.position)));
      poseLimb(fp.arms[i], cam.localToWorld(V(i ? .22 : -.22, -.42, .15)), me.gloves[i].clone().sub(me.gloves[i].clone().sub(cam.position).setLength(.15)));
    }
  } else {
    cam.position.set(Math.sin(G.t * .08) * 6.5, 2.6, Math.cos(G.t * .08) * 6.5); cam.lookAt(0, 1, 0);
    for (const g of fp.gloves) g.visible = false; for (const a of fp.arms) a.visible = false;
  }
}

/* ================= 입력 ================= */
addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') return;
  key[ev.code] = true;
  if (ev.code === 'Space' && G.running) ev.preventDefault();
  if (!G.running || G.ctrl !== 'mouse' || ev.repeat) return;
  if (ev.code === 'KeyQ') playerPunch(0, 'hook');
  if (ev.code === 'KeyE') playerPunch(1, 'hook');
  if (ev.code === 'KeyF') playerPunch(1, 'upper');
});
addEventListener('keyup', ev => { key[ev.code] = false; });
addEventListener('blur', () => { for (const k in key) key[k] = false; });
addEventListener('mousemove', ev => { mouse.x = ev.clientX; mouse.y = ev.clientY; });
canvas.addEventListener('mousedown', ev => { if (!G.running || G.ctrl !== 'mouse') return; if (ev.button === 0) playerPunch(0, 'jab'); if (ev.button === 2) playerPunch(1, 'straight'); });
addEventListener('contextmenu', ev => { if (G.running) ev.preventDefault(); });
$('bCal').addEventListener('click', recal);
$('bQuit').addEventListener('click', () => location.reload());
$('bMenu').addEventListener('click', () => location.reload());
$('bAgain').addEventListener('click', () => { if (G.online) netSend({ t: 'rematch' }); resetMatch(); });

/* ================= 시작 ================= */
try { $('name').value = localStorage.getItem('bx-name') || '복서' + (Math.random() * 90 + 10 | 0); } catch (e) { $('name').value = '복서' + (Math.random() * 90 + 10 | 0); }
const btns = ['bAI', 'bHost', 'bJoin'].map($);
function errMsg(e) {
  if (!e) return '시작하지 못했어요.';
  if (e.name === 'NotAllowedError') return '카메라 권한이 거부됐어요. 주소창의 카메라 아이콘에서 허용해 주세요.';
  if (e.name === 'NotFoundError') return '카메라를 찾지 못했어요. 키보드·마우스로 해 보세요.';
  if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') return '온라인 서버에 연결하지 못했어요. 잠시 후 다시 해 보세요.';
  return e.message || '시작하지 못했어요.';
}
async function start(kind) {
  if (G.starting) return; G.starting = true; btns.forEach(b => b.disabled = true);
  const st = $('status'); st.textContent = '';
  const name = ($('name').value.trim() || '복서').slice(0, 10);
  try { localStorage.setItem('bx-name', name); } catch (e) {}
  G.ctrl = document.querySelector('input[name=ctrl]:checked').value;
  G.ai = AI[$('diff').value] || AI.normal;
  G.rounds = +$('rounds').value || 3;
  initAudio();
  try {
    if (kind === 'join') { const c = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) throw new Error('방 코드 4글자를 입력해 주세요.'); }
    if (G.ctrl === 'cam' && !handsModel) await startCam(st);
    if (kind !== 'ai') { st.textContent = '온라인 서버에 연결하는 중…'; await loadPeerLib(); }
    if (kind === 'host') { for (let i = 0; ; i++) { try { await hostRoom(); break; } catch (e) { if (e.type !== 'unavailable-id' || i >= 3) throw e; } } }
    else if (kind === 'join') await joinRoom($('code').value.trim().toUpperCase());
  } catch (e) { st.textContent = errMsg(e); G.starting = false; btns.forEach(b => b.disabled = false); return; }
  G.online = kind !== 'ai';
  removeFighter(demoA); removeFighter(demoB);
  me = makeFighter({ id: G.myId + ':me', name, local: true, ai: false, skin: SKIN[0], trunk: 0xc62828, glove: 0xc62828 });
  me.av.g.visible = false;
  if (kind === 'ai') {
    const dn = { easy: '신인 김주먹', normal: '프로 박강펀', hard: '챔피언 최강타' }[$('diff').value] || 'AI 복서';
    op = makeFighter({ id: 'ai', name: dn, local: false, ai: true, skin: SKIN[1 + (Math.random() * 3 | 0)], trunk: 0x2f63d1, glove: 0x2f63d1 });
    $('nOp').textContent = op.name; op.av.label.visible = false;
  } else $('nOp').textContent = '상대 기다리는 중';
  $('nMe').textContent = name;
  $('start').classList.add('hidden'); $('hud').classList.remove('hidden');
  $('room').textContent = kind === 'ai' ? 'AI 대결' : kind === 'host' ? `방 코드 ${G.code} — 친구에게 알려 주세요` : `방 ${G.code} 참가 중`;
  if (G.ctrl === 'cam') recal();
  G.running = true; G.starting = false;
  M.phase = 'menu';
  resetMatch();
  if (!G.isHost && G.online) M.phase = 'wait';
}
$('bAI').addEventListener('click', () => start('ai'));
$('bHost').addEventListener('click', () => start('host'));
$('bJoin').addEventListener('click', () => start('join'));
$('code').addEventListener('keydown', ev => { if (ev.key === 'Enter') start('join'); });

// 메뉴 배경: 두 복서가 링에서 스파링
const demoA = makeFighter({ id: 'dA', name: '', local: false, ai: true, skin: SKIN[0], trunk: 0xc62828, glove: 0xc62828 });
const demoB = makeFighter({ id: 'dB', name: '', local: false, ai: true, skin: SKIN[2], trunk: 0x2f63d1, glove: 0x2f63d1 });
demoA.av.label.visible = demoB.av.label.visible = false;
function demoTick(dt) {
  const t = G.t;
  demoA.pos.set(Math.sin(t * .4) * .5, 0, .55 + Math.sin(t * .7) * .1); demoB.pos.set(Math.sin(t * .4) * .5 + Math.sin(t * .9) * .1, 0, -.55);
  demoA.yaw = Math.atan2(-(demoB.pos.x - demoA.pos.x), -(demoB.pos.z - demoA.pos.z)); demoB.yaw = Math.atan2(-(demoA.pos.x - demoB.pos.x), -(demoA.pos.z - demoB.pos.z));
  for (const [f, o, k] of [[demoA, demoB, 0], [demoB, demoA, 1.3]]) {
    f.head.set(Math.sin(t * 1.6 + k) * .08, -.03, 0);
    const ph = (t * .9 + k) % 2.2;
    f.punches[0] = ph < .32 ? { t0: t - ph, dur: .32, kind: 'jab', target: o.av.head.getWorldPosition(V()) } : null;
    f.punches[1] = ph > 1.1 && ph < 1.42 ? { t0: t - (ph - 1.1), dur: .32, kind: 'straight', target: o.av.head.getWorldPosition(V()) } : null;
    f.guard = ph > 1.6; aiGloves(f); animBoxer(f, dt);
  }
}

/* ================= 루프 ================= */
let last = performance.now();
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (t - last) / 1000); last = t; G.t += dt;
  if (G.running) {
    if (G.ctrl === 'cam') track(dt);
    updateMe(dt);
    if (op && op.ai) updateAI(op, dt); else updateRemote(dt);
    separate();
    processPending();
    matchTick(dt);
    netTick(dt);
    if (op) animBoxer(op, dt);
  } else demoTick(dt);
  if (Math.random() < dt * 1.2) { const f = flashes[Math.random() * flashes.length | 0]; const a = Math.random() * 6.28, d = 7 + Math.random() * 6; f.position.set(Math.cos(a) * d, 1 + Math.random() * 3, Math.sin(a) * d); f.intensity = 30; }
  for (const f of flashes) f.intensity *= Math.exp(-dt * 25);
  updateFx(dt);
  updateCamera(dt);
  updateHud(dt);
  renderer.render(scene, cam);
}
requestAnimationFrame(loop);
window.__bx = { G, M, get me() { return me; }, get op() { return op; }, HS, playerPunch };
