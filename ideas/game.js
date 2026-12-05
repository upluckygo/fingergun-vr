import * as THREE from 'three';

// =====================================================================
//  말하면 생긴다 VR — 외친 단어가 섬에서 실제로 일어나는 서바이벌
// =====================================================================
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

// ---------- 저장 ----------
const SAVE_KEY = 'malhamyeon_vr_v1';
const save = (() => {
  const d = { cash: 0, found: {}, items: { undo: 0, double: 0 }, wins: 0 };
  try { Object.assign(d, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { }
  d.items = Object.assign({ undo: 0, double: 0 }, d.items || {});
  d.found = d.found || {};
  return d;
})();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } }

// ---------- 렌더러 ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const SKY = new THREE.Color(0x8fd6ff), SKY_DARK = new THREE.Color(0x060a16);
scene.background = SKY.clone();
scene.fog = new THREE.Fog(SKY.clone(), 45, 170);
const cam = new THREE.PerspectiveCamera(75, 1, 0.05, 400);
scene.add(cam);
const stereo = new THREE.StereoCamera();
stereo.aspect = 0.5; stereo.eyeSep = 0.064;

const hemi = new THREE.HemisphereLight(0xdff4ff, 0x6c8a4a, 2.2);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.position.set(30, 50, 20); scene.add(sun);

const MAT = {};
const lam = (c, extra = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, extra));
const basic = (c, extra = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, extra));

// ---------- 섬 ----------
const R = 24;                    // 섬 반지름(평지)
const SEA_BASE = -0.5;           // 평소 바다 높이
let waterY = SEA_BASE;           // 현재 물 높이(홍수 때 올라감)
const solids = [];               // {minX,maxX,minZ,maxZ,top}
const highSpots = [];            // AI가 대피하는 높은 곳

MAT.sand = lam(0xf0d698); MAT.grass = lam(0x7cc85a);
const islandBase = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 5, 2.4, 72, 1), MAT.sand);
islandBase.position.y = -1.2; scene.add(islandBase);
const grass = new THREE.Mesh(new THREE.CircleGeometry(R - 3, 72), MAT.grass);
grass.rotation.x = -Math.PI / 2; grass.position.y = 0.015; scene.add(grass);
const seaMat = lam(0x23aec7, { transparent: true, opacity: 0.86 });
const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), seaMat);
sea.rotation.x = -Math.PI / 2; sea.position.y = SEA_BASE; scene.add(sea);
const seaFoam = new THREE.Mesh(new THREE.RingGeometry(R + 0.2, R + 1.6, 72), basic(0xffffff, { transparent: true, opacity: 0.45, depthWrite: false }));
seaFoam.rotation.x = -Math.PI / 2; seaFoam.position.y = SEA_BASE + 0.02; scene.add(seaFoam);

function addBox(cx, cz, w, d, top, mat, solid = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, top, d), mat);
  m.position.set(cx, top / 2, cz); scene.add(m);
  if (solid) solids.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, top });
  return m;
}
// 가운데 탑 + 계단
MAT.tower = lam(0x9fb0c4); MAT.step = lam(0xc4d0dc); MAT.stepB = lam(0xaebccb);
addBox(0, 0, 3.2, 3.2, 5.2, MAT.tower);
for (let k = 0; k < 12; k++) addBox(1.6 + 0.4 + k * 0.8, 0, 0.8, 1.8, 5.2 - 0.4 * (k + 1), k % 2 ? MAT.step : MAT.stepB);
highSpots.push(V(0, 5.2, 0));
// 계단식 피라미드 4개
MAT.pyrA = lam(0xe0c99b); MAT.pyrB = lam(0xcdb281);
for (let i = 0; i < 4; i++) {
  const a = Math.PI / 4 + i * Math.PI / 2, cx = Math.cos(a) * 13, cz = Math.sin(a) * 13;
  for (let l = 0; l < 6; l++) { const s = 6.2 - l * 0.95; addBox(cx, cz, s, s, 0.4 * (l + 1), l % 2 ? MAT.pyrB : MAT.pyrA); }
  highSpots.push(V(cx, 2.4, cz));
}
// 크레인(장식, 막힘)
MAT.crane = lam(0xff8a1f);
{
  const cx = -6, cz = -17;
  addBox(cx, cz, 1, 1, 11, MAT.crane);
  const jib = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 0.6), MAT.crane); jib.position.set(cx + 4, 11.2, cz); scene.add(jib);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.4), lam(0xffd04d)); cab.position.set(cx, 10.3, cz); scene.add(cab);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.05, 6, 0.05), lam(0x333333)); cable.position.set(cx + 9, 8, cz); scene.add(cable);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), lam(0x555555)); hook.position.set(cx + 9, 4.6, cz); scene.add(hook);
}
// 야자수
MAT.trunk = lam(0x9a6b3f); MAT.leaf = lam(0x3fae4c);
for (const [x, z] of [[8, -6], [-9, 7], [-15, -4], [5, 16], [17, 3], [-3, 11], [-18, 12], [11, -17]]) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 4.2, 7), MAT.trunk); t.position.set(x, 2.1, z); t.rotation.z = 0.08; scene.add(t);
  for (let k = 0; k < 5; k++) { const l = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.6, 4), MAT.leaf); l.position.set(x + 0.2, 4.2, z); l.rotation.set(Math.PI / 2.4, k * TAU / 5, 0, 'YXZ'); l.rotateX(0); scene.add(l); }
  solids.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3, top: 4.2 });
}
// 구름
const cloudMat = lam(0xffffff, { emissive: 0x888888 });
for (let i = 0; i < 14; i++) {
  const g = new THREE.Group(); const a = rand(0, TAU), r = rand(40, 120);
  for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(rand(2.5, 4.5), 8, 6), cloudMat); s.position.set(k * 3 - 4.5, rand(-0.5, 0.8), rand(-1, 1)); g.add(s); }
  g.position.set(Math.cos(a) * r, rand(28, 45), Math.sin(a) * r); g.rotation.y = rand(0, TAU); scene.add(g);
}

function terrainY(x, z) {
  const r = Math.hypot(x, z);
  if (r <= R) return 0;
  if (r <= R + 5) return -(r - R) / 5 * 2.4;
  return -2.4;
}
function groundY(x, z, footY, rad = 0.25) {
  let g = terrainY(x, z);
  for (const b of solids) {
    if (b.top <= g || b.top > footY + 0.45) continue;
    if (x > b.minX - rad && x < b.maxX + rad && z > b.minZ - rad && z < b.maxZ + rad) g = b.top;
  }
  return g;
}

// ---------- 글자 텍스처 ----------
const FONT = '"Black Han Sans","Noto Sans KR",sans-serif';
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function labelSprite(text, color = '#ffffff', scale = 1) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = `36px ${FONT}`; const w = Math.min(248, x.measureText(text).width + 28);
  x.fillStyle = 'rgba(0,0,0,.55)'; rr(x, 128 - w / 2, 6, w, 52, 14); x.fill();
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 34, 236);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.scale.set(1.4 * scale, 0.35 * scale, 1); return s;
}

// ---------- 사운드 ----------
let actx = null;
function au() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } return actx; }
function volAt(pos) { return pos ? clamp(1 - pos.distanceTo(player.pos) / 45, 0.05, 1) : 1; }
function tone(f, d = 0.15, type = 'sine', v = 0.12, slide = 0, pos = null) {
  const a = au(); if (!a || a.state !== 'running') return;
  const o = a.createOscillator(), g = a.createGain(); const t = a.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(v * volAt(pos), t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.03);
}
let noiseBuf = null;
function noise(d = 0.5, v = 0.3, lp = 900, pos = null) {
  const a = au(); if (!a || a.state !== 'running') return;
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 1.5, a.sampleRate); const ch = noiseBuf.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; }
  const s = a.createBufferSource(); s.buffer = noiseBuf; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
  const g = a.createGain(); const t = a.currentTime; g.gain.setValueAtTime(v * volAt(pos), t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + d + 0.05);
}
const sfx = {
  turn() { tone(660, 0.12, 'triangle', 0.12); setTimeout(() => tone(990, 0.18, 'triangle', 0.12), 110); },
  myTurn() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'square', 0.07), i * 90)); },
  word() { tone(300, 0.35, 'sawtooth', 0.08, 500); },
  boom(p) { noise(0.7, 0.45, 700, p); tone(90, 0.5, 'sine', 0.25, -50, p); },
  zap(p) { noise(0.25, 0.4, 4000, p); tone(1200, 0.2, 'square', 0.06, -900, p); },
  hurt() { tone(180, 0.18, 'square', 0.1, -80); },
  die() { tone(400, 0.6, 'sawtooth', 0.1, -330); },
  pick() { tone(880, 0.08, 'sine', 0.1); },
  coin() { tone(988, 0.08, 'square', 0.06); setTimeout(() => tone(1319, 0.2, 'square', 0.06), 80); },
  jump() { tone(420, 0.12, 'sine', 0.05, 300); },
};
const opts = { tts: true, mode: 'vr', bots: 5, cam: true, steps: true, stepSens: 'high' };
function say(text) {
  if (!opts.tts || !window.speechSynthesis) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 1.15; u.pitch = 1.1; speechSynthesis.speak(u); } catch (e) { }
}

// ---------- 캐릭터 ----------
const BOT_NAMES = ['민지', '준호', '서연', '도윤', '하린', '지호', '유나', '시우'];
const BOT_COLORS = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x9775fa, 0x69db7c, 0xff922b, 0xf06595, 0x38d9a9];
const GRAV = 20, JUMPV = 7.2, STEP = 0.45, EYE = 1.6;

function makeAvatar(color, skin = 0xffd9b8) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.7, 4, 10), lam(color)); body.position.y = 0.68; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), lam(skin)); head.position.y = 1.42; g.add(head);
  const eyeM = basic(0x111111);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), eyeM); e.position.set(s * 0.1, 1.46, -0.24); g.add(e); }
  g.userData.body = body; g.userData.head = head;
  return g;
}

function makeChar(name, isPlayer, i) {
  const c = {
    name, isPlayer, isChar: true, pos: V(), vel: V(), move: V(), onGround: true, jump: false,
    r: 0.35, speed: 5.2, hp: 100, alive: true, invul: 0, yaw: 0, hurtT: 0, deadT: 0,
    mesh: null, label: null, skill: rand(0.45, 0.92), think: 0, target: null, stuckT: 0, lastPos: V(), sideT: 0, side: 1, laserJ: 0, dmgCause: '',
  };
  if (!isPlayer) {
    c.mesh = makeAvatar(BOT_COLORS[i % BOT_COLORS.length]);
    c.label = labelSprite(name, '#ffffff'); c.label.position.y = 2.05; c.mesh.add(c.label);
    scene.add(c.mesh);
  }
  return c;
}
const player = makeChar('나', true, 0);
let chars = [player];

// ---------- 공통 물리 ----------
function collideSolids(o) {
  const footY = o.pos.y;
  for (const b of solids) {
    if (b.top <= footY + STEP) continue;
    const cx = clamp(o.pos.x, b.minX, b.maxX), cz = clamp(o.pos.z, b.minZ, b.maxZ);
    let dx = o.pos.x - cx, dz = o.pos.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 >= o.r * o.r) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2), p = o.r - d; dx /= d; dz /= d;
      o.pos.x += dx * p; o.pos.z += dz * p;
      const vn = o.vel.x * dx + o.vel.z * dz; if (vn < 0) { o.vel.x -= vn * dx; o.vel.z -= vn * dz; }
      o.blocked = true;
    } else {
      const pl = o.pos.x - b.minX + o.r, pr = b.maxX - o.pos.x + o.r, pb = o.pos.z - b.minZ + o.r, pf = b.maxZ - o.pos.z + o.r;
      const m = Math.min(pl, pr, pb, pf);
      if (m === pl) o.pos.x = b.minX - o.r; else if (m === pr) o.pos.x = b.maxX + o.r; else if (m === pb) o.pos.z = b.minZ - o.r; else o.pos.z = b.maxZ + o.r;
      o.blocked = true;
    }
  }
}
function stepBody(o, dt) {
  const g = GRAV * (env.lowGrav ? 0.33 : 1);
  const inWater = waterY > o.pos.y + 0.25;
  let sp = o.speed * (o.isChar && env.speed ? 1.6 : 1) * (inWater ? 0.6 : 1) * (o.slow || 1);
  const ice = env.ice && o.isChar;
  const k = Math.min(1, (ice ? 1.6 : (o.onGround ? 13 : 3.5)) * dt);
  const wx = o.isChar ? env.wind.x : 0, wz = o.isChar ? env.wind.z : 0;
  o.vel.x += (o.move.x * sp + wx - o.vel.x) * k;
  o.vel.z += (o.move.z * sp + wz - o.vel.z) * k;
  if (o.isChar && o.pull) { o.vel.x += o.pull.x * dt; o.vel.y += o.pull.y * dt; o.vel.z += o.pull.z * dt; o.pull.set(0, 0, 0); }
  if (o.jump && o.onGround) { o.vel.y = JUMPV * (o.isChar && env.jump ? 1.6 : 1); o.onGround = false; if (o === player) sfx.jump(); }
  o.jump = false;
  o.vel.y -= g * dt; if (inWater) o.vel.y = Math.max(o.vel.y, -3);
  o.blocked = false;
  o.pos.x += o.vel.x * dt; o.pos.z += o.vel.z * dt;
  collideSolids(o);
  o.pos.y += o.vel.y * dt;
  const gy = groundY(o.pos.x, o.pos.z, Math.max(o.pos.y, o.pos.y - o.vel.y * dt), o.r * 0.6);
  if (o.pos.y <= gy) { o.pos.y = gy; if (o.vel.y < 0) o.vel.y = 0; o.onGround = true; }
  else o.onGround = o.pos.y - gy < 0.04;
  const rr2 = Math.hypot(o.pos.x, o.pos.z); if (rr2 > 60) { o.pos.x *= 60 / rr2; o.pos.z *= 60 / rr2; }
}

// ---------- 환경 ----------
const env = { ice: false, lowGrav: false, speed: false, jump: false, dark: 0, lava: 0, water: SEA_BASE, wind: V(), shake: 0 };
function resetEnv() { env.ice = env.lowGrav = env.speed = env.jump = false; env.dark = 0; env.lava = 0; env.water = SEA_BASE; env.wind.set(0, 0, 0); env.shake = 0; }

// ---------- 피해 ----------
let hurtFlash = 0;
function hurt(c, amt, cause, knock) {
  if (!c.alive || c.invul > 0 || G.state !== 'playing') return;
  c.hp -= amt; c.dmgCause = cause;
  if (knock) { c.vel.add(knock); if (knock.y > 0) c.onGround = false; }
  if (c === player) { hurtFlash = Math.min(1, hurtFlash + amt / 30); if (amt >= 6) { sfx.hurt(); try { navigator.vibrate && navigator.vibrate(Math.min(200, amt * 5)); } catch (e) { } } }
  if (c.hp <= 0) kill(c);
}
function kill(c) {
  if (!c.alive) return;
  c.alive = false; c.hp = 0; c.deadT = 0; c.rank = aliveChars().length + 1; if (c === player) player.surviveT = G.roundT;
  if (c === player) { sfx.die(); banner('탈락!', `${c.dmgCause || '재앙'} 때문에 쓰러졌어요 · 유령으로 구경 중`, '#ff5a4e', 3.5); }
  else msg(`${c.name} 탈락 (${c.dmgCause || '재앙'})`);
}
function knockFrom(src, c, power, up = 3) { const d = V(c.pos.x - src.x, 0, c.pos.z - src.z); const l = d.length() || 1; d.multiplyScalar(power / l); d.y = up; return d; }
function aliveChars() { return chars.filter(c => c.alive); }
function nearestChar(p, maxD = 999) { let best = null, bd = maxD; for (const c of chars) { if (!c.alive) continue; const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z); if (d < bd) { bd = d; best = c; } } return best; }
function randIslandPoint(rMax = R - 2) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * rMax; return V(Math.cos(a) * r, 0, Math.sin(a) * r); }

// ---------- 효과(엔티티) ----------
let ents = [];        // {owner, update(dt)->bool(살아있음), dispose(), dangerPos, dangerR}
const fxList = [];
function addEnt(e) { ents.push(e); return e; }
function removeEnt(e) { e.dispose && e.dispose(); }
function explosionFx(p, r = 3, color = 0xff8a1f) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), basic(color, { transparent: true, opacity: 0.9, depthWrite: false }));
  m.position.copy(p); m.scale.setScalar(0.2); scene.add(m);
  fxList.push({ t: 0, d: 0.45, upd(k) { m.scale.setScalar(0.2 + r * k); m.material.opacity = 0.9 * (1 - k); }, dispose() { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } });
}
function sparkleFx(p, color = 0x7dffa0) {
  const g = new THREE.Group(); const mat = basic(color, { transparent: true, depthWrite: false });
  for (let i = 0; i < 10; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), mat); s.position.set(rand(-0.5, 0.5), rand(0, 1.8), rand(-0.5, 0.5)); g.add(s); }
  g.position.copy(p); scene.add(g);
  fxList.push({ t: 0, d: 1.2, upd(k) { g.position.y = p.y + k * 1.2; mat.opacity = 1 - k; }, dispose() { scene.remove(g); mat.dispose(); } });
}
function explode(p, radius, dmg, cause, owner) {
  explosionFx(p, radius); sfx.boom(p);
  for (const c of chars) {
    if (!c.alive) continue;
    const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z, (c.pos.y + 0.8) - p.y);
    if (d < radius + 0.4) { const f = 1 - d / (radius + 0.4); hurt(c, dmg * (0.45 + 0.55 * f), cause, knockFrom(p, c, 7 * f + 2, 3 + 3 * f)); }
  }
  if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < radius * 4) env.shake = Math.max(env.shake, 0.6);
}

function warnRing(p, r, color = 0xff3b30) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.18, r, 40), basic(color, { transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40), basic(color, { transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = fill.rotation.x = -Math.PI / 2; g.add(ring, fill);
  g.position.set(p.x, groundY(p.x, p.z, 50) + 0.06, p.z); scene.add(g);
  return { g, set(k) { fill.scale.setScalar(Math.max(0.01, k)); ring.material.opacity = 0.6 + 0.4 * Math.sin(performance.now() / 70); g.position.y = Math.max(groundY(p.x, p.z, 50), waterY) + 0.06; }, dispose() { scene.remove(g); ring.geometry.dispose(); fill.geometry.dispose(); ring.material.dispose(); fill.material.dispose(); } };
}

// 떨어지는 물체(운석·지진 바위·폭탄 투하)
function spawnFaller(owner, target, { r = 3, dmg = 40, time = 1.8, cause = '운석', size = 0.8, color = 0x6b4b3a, glow = 0xff5a00, ringCol = 0xff3b30, label = '' } = {}) {
  const ring = warnRing(target, r, ringCol);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), lam(color, { emissive: glow, emissiveIntensity: 0.9 }));
  if (label) { const lb = labelSprite(label, '#ffe066', 0.9); lb.position.y = size + 0.5; rock.add(lb); }
  const from = V(target.x + rand(-12, 12), 45, target.z + rand(-12, 12)); rock.position.copy(from); scene.add(rock);
  const gy = () => Math.max(groundY(target.x, target.z, 50), waterY);
  let t = 0;
  return addEnt({
    owner, dangerPos: target, dangerR: r + 0.8,
    update(dt) {
      t += dt; const k = Math.min(1, t / time); ring.set(k);
      rock.position.lerpVectors(from, V(target.x, gy() + size * 0.5, target.z), k * k); if (!label) { rock.rotation.x += dt * 5; rock.rotation.y += dt * 3; } else rock.rotation.y += dt * 2;
      if (k >= 1) { explode(V(target.x, gy() + 0.5, target.z), r, dmg, cause, owner); return false; }
      return true;
    },
    dispose() { ring.dispose(); scene.remove(rock); rock.geometry.dispose(); rock.material.dispose(); },
  });
}

// 몬스터 공통
function spawnMonster(owner, kind, p) {
  const m = { owner, kind, pos: p.clone(), vel: V(), move: V(), onGround: true, jump: false, r: 0.4, speed: 3, isChar: false, life: 24, hitCD: 0, dangerPos: null, dangerR: 4, mesh: new THREE.Group(), fly: false, dmg: 10, knock: 5, cause: kind, bob: rand(0, TAU) };
  m.dangerPos = m.pos;
  const g = m.mesh;
  if (kind === 'zombie') {
    const a = makeAvatar(0x4f7f3a, 0x8fc27a); g.add(a);
    for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.7), lam(0x8fc27a)); arm.position.set(s * 0.3, 1.1, -0.38); g.add(arm); }
    Object.assign(m, { speed: rand(2.2, 2.9), dmg: 14, cause: '좀비' });
  } else if (kind === 'dino') {
    const mat = lam(0x3f9b4a), belly = lam(0xc8e6a0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 2.8), mat); body.position.y = 2.2; g.add(body);
    const bel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 2.2), belly); bel.position.set(0, 1.5, 0); g.add(bel);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.5), mat); head.position.set(0, 3.3, -1.7); g.add(head);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 1.3), lam(0xd94848)); jaw.position.set(0, 2.75, -1.75); g.add(jaw);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), basic(0xffee55)); e.position.set(s * 0.4, 3.55, -2.3); g.add(e); const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.5, 0.6), mat); leg.position.set(s * 0.55, 0.75, 0.3); g.add(leg); }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.6, 6), mat); tail.rotation.x = Math.PI / 2.2; tail.position.set(0, 2.0, 2.4); g.add(tail);
    Object.assign(m, { r: 1.1, speed: 3.4, dmg: 35, knock: 11, cause: '공룡', life: 26 });
  } else if (kind === 'spider') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), lam(0x222222)); b.position.y = 0.35; b.scale.set(1, 0.7, 1.2); g.add(b);
    for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.05), lam(0x222222)); const s = i < 4 ? -1 : 1; l.position.set(s * 0.35, 0.3, -0.25 + (i % 4) * 0.17); l.rotation.z = s * 0.5; g.add(l); }
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), basic(0xff2222)); e.position.set(s * 0.1, 0.42, -0.36); g.add(e); }
    Object.assign(m, { r: 0.35, speed: rand(4.2, 5.2), dmg: 7, knock: 3, cause: '거미' });
  } else if (kind === 'bee') {
    const mat = lam(0xffcc00, { emissive: 0x553300 }), mat2 = basic(0x111111);
    m.bees = [];
    for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), i % 3 ? mat : mat2); g.add(b); m.bees.push({ m: b, o: V(rand(-1, 1), rand(-0.5, 0.5), rand(-1, 1)), ph: rand(0, TAU) }); }
    Object.assign(m, { fly: true, speed: 4.3, dmg: 9, knock: 0, cause: '벌 떼', r: 1.2 });
    m.pos.y = 1.2;
  } else if (kind === 'shark') {
    const mat = lam(0x7d8ea0), white = lam(0xf2f2f2);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), mat); body.scale.set(1, 0.9, 2.6); body.position.y = 0.6; g.add(body);
    const bel = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), white); bel.scale.set(0.9, 0.6, 2.3); bel.position.y = 0.42; g.add(bel);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 4), mat); fin.position.set(0, 1.35, 0.1); g.add(fin);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 4), mat); tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.7, 1.9); g.add(tail);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), basic(0x111111)); e.position.set(s * 0.35, 0.8, -1.2); g.add(e); }
    Object.assign(m, { r: 0.8, speed: 1.6, dmg: 25, knock: 6, cause: '상어' });
  } else if (kind === 'named') {
    const cfg = p.cfg || {}; const sz = cfg.size || 1;
    const col = new THREE.Color().setHSL(hueOf(p.nameText || '?'), 0.7, 0.6);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), lam(col)); b.position.y = 0.85; b.scale.y = 1.1; g.add(b);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), basic(0xffffff)); w.position.set(s * 0.3, 1.15, -0.72); g.add(w); const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), basic(0x111111)); p2.position.set(s * 0.3, 1.15, -0.9); g.add(p2); }
    const lb = labelSprite(m.nameText = p.nameText || '???', '#ffe066', 1.2); lb.position.y = 2.3; g.add(lb);
    g.scale.setScalar(sz); lb.scale.multiplyScalar(1 / Math.max(0.5, sz) * Math.max(1, sz * 0.7));
    Object.assign(m, { r: 0.85 * sz, speed: cfg.speed || rand(2, 3), dmg: cfg.dmg || 10, knock: 5 + 3 * sz, cause: p.nameText || '정체불명', life: cfg.life || 24 });
  }
  g.position.copy(m.pos); scene.add(g);
  m.update = dt => monsterUpdate(m, dt);
  m.dispose = () => { scene.remove(g); };
  return addEnt(m);
}
function monsterUpdate(m, dt) {
  m.life -= dt; m.hitCD -= dt;
  if (m.life <= 0) { sparkleFx(m.pos, 0xffffff); return false; }
  const target = nearestChar(m.pos, 60);
  if (m.kind === 'shark') {
    const swim = waterY > 0.4;
    if (swim) { m.speed = 5.2; m.fly = true; m.pos.y += ((waterY - 0.7) - m.pos.y) * Math.min(1, dt * 3); }
    else { m.speed = 1.2; m.fly = false; }
  }
  if (target) {
    const d = V(target.pos.x - m.pos.x, 0, target.pos.z - m.pos.z); const dist = d.length();
    if (dist > 0.01) d.multiplyScalar(1 / dist);
    m.move.copy(d);
    m.mesh.rotation.y = Math.atan2(-d.x, -d.z);
    const reach = m.r + 0.45;
    const yOk = m.fly ? Math.abs((target.pos.y + 0.8) - m.pos.y) < 1.6 : Math.abs(target.pos.y - m.pos.y) < (m.kind === 'dino' ? 3 : 1.3 * Math.max(1, m.r / 0.85));
    if (dist < reach && yOk) {
      if (m.kind === 'bee') hurt(target, m.dmg * dt, m.cause);
      else if (m.hitCD <= 0) { m.hitCD = 1; hurt(target, m.dmg, m.cause, knockFrom(m.pos, target, m.knock, 2.5)); if (m.kind === 'dino') { sfx.boom(m.pos); env.shake = Math.max(env.shake, 0.4); } else tone(140, 0.12, 'square', 0.08, -40, m.pos); }
    }
    if (m.blocked && m.onGround && !m.fly) m.jump = true;
  } else m.move.set(0, 0, 0);
  if (m.fly) {
    const sp = m.speed;
    m.pos.x += m.move.x * sp * dt; m.pos.z += m.move.z * sp * dt;
    if (m.kind === 'bee' && target) m.pos.y += ((target.pos.y + 1.1) - m.pos.y) * Math.min(1, dt * 2);
    if (m.kind === 'bee') for (const b of m.bees) { b.ph += dt * 9; b.m.position.set(b.o.x + Math.sin(b.ph) * 0.3, b.o.y + Math.cos(b.ph * 1.3) * 0.25, b.o.z + Math.cos(b.ph) * 0.3); }
  } else stepBody(m, dt);
  m.mesh.position.copy(m.pos);
  if (!m.fly && m.kind !== 'spider') { m.bob += dt * m.speed * 2.2; m.mesh.position.y += Math.abs(Math.sin(m.bob)) * 0.08; }
  if (m.kind === 'shark' && m.fly) m.mesh.position.y = m.pos.y + Math.sin(performance.now() / 300) * 0.1;
  return true;
}

// ---------- 단어 사전 ----------
// p: 세기(1 또는 두 배일 때 1.7)
const WORDS = [
  { k: 'meteor', n: '운석', e: '☄️', a: ['운석', '메테오', '유성', '별똥별', 'meteor', 'meteorite', '소행성'], tip: '빨간 원 밖으로 피하세요!', run: evMeteor },
  { k: 'flood', n: '홍수', e: '🌊', a: ['홍수', '물', '쓰나미', '해일', '파도', 'flood', 'water', 'tsunami', 'wave'], tip: '높은 곳으로 올라가세요!', run: (o, p) => evFlood(o, p, 2.0, '홍수') },
  { k: 'lava', n: '용암', e: '🌋', a: ['용암', '화산', '마그마', 'lava', 'volcano', '불바다'], tip: '땅이 녹아요! 블록 위로 올라가세요!', run: evLava },
  { k: 'lightning', n: '번개', e: '⚡', a: ['번개', '벼락', '천둥', '낙뢰', 'lightning', 'thunder'], tip: '노란 원이 생기면 바로 피하세요!', run: evLightning },
  { k: 'zombie', n: '좀비', e: '🧟', a: ['좀비', 'zombie', 'zombies', '시체', '언데드'], tip: '좀비에게서 도망치세요!', run: (o, p) => evMonsters(o, p, 'zombie', 6) },
  { k: 'dino', n: '공룡', e: '🦖', a: ['공룡', '티라노', '티라노사우루스', '렉스', 'dinosaur', 'dino', 'trex'], tip: '공룡이 쫓아와요! 탑 위가 안전해요!', run: (o, p) => evMonsters(o, p, 'dino', 1) },
  { k: 'spider', n: '거미', e: '🕷️', a: ['거미', '타란툴라', 'spider', 'spiders'], tip: '빠른 거미 떼! 계속 달리세요!', run: (o, p) => evMonsters(o, p, 'spider', 9) },
  { k: 'bee', n: '벌 떼', e: '🐝', a: ['벌', '꿀벌', '말벌', '벌떼', 'bee', 'bees', 'wasp'], tip: '벌 떼를 피해 도망치세요!', run: (o, p) => evMonsters(o, p, 'bee', 2) },
  { k: 'shark', n: '상어', e: '🦈', a: ['상어', '죠스', 'shark', 'sharks', 'jaws'], tip: '물이 차오르면 상어가 빨라져요!', run: (o, p) => evMonsters(o, p, 'shark', 3) },
  { k: 'tornado', n: '토네이도', e: '🌪️', a: ['토네이도', '회오리', '회오리바람', '태풍', '허리케인', 'tornado', 'hurricane', 'typhoon'], tip: '회오리에 빨려들지 마세요!', run: evTornado },
  { k: 'bomb', n: '폭탄', e: '💣', a: ['폭탄', '다이너마이트', '폭발', 'bomb', 'bombs', 'tnt', 'dynamite'], tip: '깜빡이는 폭탄에서 멀어지세요!', run: evBomb },
  { k: 'laser', n: '레이저', e: '🔴', a: ['레이저', '광선', '빔', 'laser', 'beam'], tip: '빨간 레이저가 오면 점프!', run: evLaser },
  { k: 'boulder', n: '바위', e: '🪨', a: ['바위', '돌', '돌멩이', '바윗돌', 'rock', 'rocks', 'boulder', 'stone'], tip: '굴러오는 바위를 옆으로 피하세요!', run: evBoulder },
  { k: 'ice', n: '얼음', e: '🧊', a: ['얼음', '빙판', '눈', '겨울', '빙하', 'ice', 'snow', 'freeze', 'frozen'], tip: '미끄러워요! 바다 쪽을 조심하세요!', run: evIce },
  { k: 'wind', n: '바람', e: '💨', a: ['바람', '강풍', '돌풍', 'wind', 'windy'], tip: '바람을 거슬러 걸으세요! 바다로 밀려나요!', run: evWind },
  { k: 'quake', n: '지진', e: '🏚️', a: ['지진', '땅울림', 'earthquake', 'quake'], tip: '떨어지는 돌을 조심하세요!', run: evQuake },
  { k: 'blackhole', n: '블랙홀', e: '🕳️', a: ['블랙홀', '구멍', '우주', 'blackhole', 'black hole', 'hole', 'space'], tip: '빨려 들어가지 않게 반대로 달리세요!', run: evBlackhole },
  { k: 'dark', n: '어둠', e: '🌑', a: ['어둠', '밤', '암흑', '깜깜', '정전', 'dark', 'darkness', 'night'], tip: '앞이 안 보여요… 소리에 집중!', run: evDark },
  { k: 'gravity', n: '저중력', e: '🌙', a: ['저중력', '중력', '무중력', '달', '우주인', 'gravity', 'moon', 'zero gravity'], tip: '몸이 가벼워졌어요! 높이 뛸 수 있어요!', run: (o, p) => evFlag(o, p, 'lowGrav', 20, '저중력') },
  { k: 'speed', n: '스피드', e: '👟', a: ['스피드', '속도', '빠르게', '달리기', '번개발', 'speed', 'fast', 'run'], tip: '모두 빨라졌어요!', run: (o, p) => evFlag(o, p, 'speed', 20, '스피드') },
  { k: 'jump', n: '슈퍼 점프', e: '🦘', a: ['점프', '슈퍼점프', '트램펄린', '캥거루', '스프링', 'jump', 'superjump', 'trampoline'], tip: '점프가 엄청 높아졌어요!', run: (o, p) => evFlag(o, p, 'jump', 20, '슈퍼 점프') },
  { k: 'heal', n: '회복', e: '💚', a: ['회복', '치유', '힐', '사과', '약', '포션', '밥', 'heal', 'health', 'potion', 'apple'], tip: '모두 체력이 회복됐어요!', run: evHeal, botW: 0.3 },
  { k: 'shield', n: '보호막', e: '🛡️', a: ['보호막', '방패', '쉴드', '무적', 'shield', 'barrier'], tip: '말한 사람이 잠깐 무적이 돼요!', run: evShield, botW: 0.4 },
  { k: 'rain', n: '소나기', e: '🌧️', a: ['비', '소나기', '폭우', '장마', 'rain', 'storm'], tip: '물이 조금 차올라요! 낮은 곳을 피하세요!', run: evRain },
];
const WORD_BY = Object.fromEntries(WORDS.map(w => [w.k, w]));
const META = [
  { k: 'undo', n: '되돌리기', e: '↩️', a: ['되돌리기', '되돌려', '취소', '없던일로', 'undo'] },
  { k: 'double', n: '두 배', e: '✖️2', a: ['두배', '두 배', '2배', '이배', '더블', 'double'] },
];

const norm = s => (s || '').toLowerCase().replace(/[\s.,!?~'"“”‘’…·\-]/g, '');
function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 1) return 9; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
function matchIn(text, list) {
  const t = norm(text); if (!t) return null;
  for (const w of list) for (const a of w.a) if (norm(a) === t) return w;
  let best = null, bl = 0;
  for (const w of list) for (const a of w.a) { const na = norm(a); if (na.length >= 2 && t.includes(na) && na.length > bl) { best = w; bl = na.length; } }
  if (best) return best;
  for (const w of list) for (const a of w.a) { const na = norm(a); if (na.length >= 3 && lev(t, na) <= 1) return w; }
  return null;
}

// ---------- 이벤트 ----------
let events = [];   // {key,name,t,dur,update(dt),end(),owner}
function addEvent(key, name, dur, update, end) {
  const ev = { key, name, t: 0, dur, update: update || (() => { }), end: end || (() => { }) };
  events.push(ev); return ev;
}
function endEvent(ev) {
  ev.end();
  for (const e of ents) if (e.owner === ev) { e.dead = true; removeEnt(e); }
  ents = ents.filter(e => !e.dead);
  events = events.filter(x => x !== ev);
}
const islandTarget = () => Math.random() < 0.55 && aliveChars().length ? (() => { const c = pick(aliveChars()); return V(c.pos.x + rand(-1.5, 1.5), 0, c.pos.z + rand(-1.5, 1.5)); })() : randIslandPoint();

function evMeteor(_, p) {
  let acc = 0; const ev = addEvent('meteor', '운석', 9 * p, dt => { acc += dt; const every = 0.65 / p; while (acc > every) { acc -= every; spawnFaller(ev, islandTarget(), { r: 3, dmg: 38, cause: '운석' }); } });
}
function evFlood(_, p, level, name) {
  const lv = level + (p > 1 ? 0.3 : 0);
  addEvent('flood', name, 16 * (p > 1 ? 1.3 : 1), () => { env.water = Math.max(env.water, lv); });
}
function evRain(o, p) {
  evFlood(o, p, 1.0, '소나기');
  const N = 500, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xbfdfff, transparent: true, opacity: 0.6 })); lines.frustumCulled = false; scene.add(lines);
  const drops = Array.from({ length: N }, () => V(rand(-15, 15), rand(0, 18), rand(-15, 15)));
  addEvent('rainfx', '', 16, dt => {
    const c = player.pos;
    drops.forEach((d, i) => { d.y -= 22 * dt; if (d.y < -1) { d.y = 18; d.x = rand(-15, 15); d.z = rand(-15, 15); } const x = c.x + d.x, z = c.z + d.z; pos.set([x, d.y + c.y, z, x + 0.05, d.y + c.y + 0.6, z], i * 6); });
    geo.attributes.position.needsUpdate = true;
  }, () => { scene.remove(lines); geo.dispose(); });
}
function evLava(_, p) {
  addEvent('lava', '용암', 3 + 12 * (p > 1 ? 1.4 : 1), function () { env.lava = Math.max(env.lava, this.t < 3 ? 1 : 2); });
}
function evLightning(_, p) {
  let acc = 0.5; const ev = addEvent('lightning', '번개', 10 * p, dt => {
    acc += dt; const every = 0.85 / p;
    while (acc > every) {
      acc -= every; const tg = islandTarget(); const ring = warnRing(tg, 2.2, 0xffe14d); let t = 0;
      addEnt({
        owner: ev, dangerPos: tg, dangerR: 3,
        update(dt2) {
          t += dt2; ring.set(Math.min(1, t / 1.2));
          if (t >= 1.2) {
            const gy = Math.max(groundY(tg.x, tg.z, 50), waterY);
            const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.25, 60, 0.25), basic(0xfffbe0)); bolt.position.set(tg.x, gy + 30, tg.z); scene.add(bolt);
            fxList.push({ t: 0, d: 0.25, upd(k) { bolt.visible = Math.random() > 0.3; }, dispose() { scene.remove(bolt); bolt.geometry.dispose(); bolt.material.dispose(); } });
            explosionFx(V(tg.x, gy + 0.3, tg.z), 2.2, 0xfff27a); sfx.zap(tg); flashSky = 1;
            for (const c of chars) if (c.alive && Math.hypot(c.pos.x - tg.x, c.pos.z - tg.z) < 2.4) hurt(c, 34, '번개', knockFrom(tg, c, 4, 4));
            // 물에 떨어지면 물속 전체에 감전
            if (waterY > 0.3 && gy <= waterY + 0.01) for (const c of chars) if (c.alive && c.pos.y < waterY - 0.2 && Math.hypot(c.pos.x - tg.x, c.pos.z - tg.z) < 9) hurt(c, 15, '감전');
            return false;
          }
          return true;
        },
        dispose() { ring.dispose(); },
      });
    }
  });
}
function evMonsters(_, p, kind, n) {
  const count = Math.max(1, Math.round(n * p));
  const ev = addEvent(kind, WORD_BY[kind] ? WORD_BY[kind].n : kind, 24, () => { });
  for (let i = 0; i < count; i++) {
    const a = rand(0, TAU), r = kind === 'shark' ? R - 1 : rand(R - 5, R - 1);
    const pos = V(Math.cos(a) * r, 0, Math.sin(a) * r); pos.y = groundY(pos.x, pos.z, 50);
    spawnMonster(ev, kind, pos);
  }
}
function evNamed(_, p, text) {
  const ev = addEvent('named', text, 24, () => { });
  const count = p > 1 ? 3 : 2;
  for (let i = 0; i < count; i++) { const pos = randIslandPoint(R - 4); pos.y = groundY(pos.x, pos.z, 50) + 6; pos.nameText = text; spawnMonster(ev, 'named', pos); }
}
function evTornado(_, p) {
  const ev = addEvent('tornado', '토네이도', 16, () => { });
  for (let i = 0; i < (p > 1 ? 2 : 1); i++) {
    const g = new THREE.Group(); const mat = lam(0xc9d2d9, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    for (let k = 0; k < 8; k++) { const r0 = 0.4 + k * 0.45; const m = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 0.45, r0, 1.3, 14, 1, true), mat); m.position.y = k * 1.25 + 0.6; g.add(m); }
    const pos = randIslandPoint(R - 6); g.position.copy(pos); scene.add(g);
    let dir = rand(0, TAU), t = 0;
    addEnt({
      owner: ev, dangerPos: pos, dangerR: 7,
      update(dt) {
        t += dt; const tg = nearestChar(pos, 50);
        if (tg) { const want = Math.atan2(tg.pos.z - pos.z, tg.pos.x - pos.x); let df = ((want - dir + Math.PI * 3) % TAU) - Math.PI; dir += clamp(df, -0.7 * dt, 0.7 * dt); }
        pos.x += Math.cos(dir) * 3.3 * dt; pos.z += Math.sin(dir) * 3.3 * dt;
        const rr2 = Math.hypot(pos.x, pos.z); if (rr2 > R - 3) { dir += Math.PI; pos.x *= (R - 3) / rr2; pos.z *= (R - 3) / rr2; }
        g.position.set(pos.x, Math.max(0, waterY), pos.z); g.rotation.y += dt * 6;
        g.children.forEach((m, k) => { m.position.x = Math.sin(t * 3 + k) * 0.15 * k; });
        for (const c of chars) {
          if (!c.alive) continue; const dx = pos.x - c.pos.x, dz = pos.z - c.pos.z, d = Math.hypot(dx, dz);
          if (d < 7) { c.pull = c.pull || V(); const f = (1 - d / 7) * 14; c.pull.x += dx / (d || 1) * f - dz / (d || 1) * f * 0.6; c.pull.z += dz / (d || 1) * f + dx / (d || 1) * f * 0.6; }
          if (d < 2) { c.pull.y += 32; hurt(c, 12 * dt, '토네이도'); }
        }
        if (Math.random() < dt * 3) noise(0.4, 0.06, 500, pos);
        return true;
      },
      dispose() { scene.remove(g); mat.dispose(); },
    });
  }
}
function evBomb(_, p) {
  let n = Math.round(11 * p), acc = 0;
  const ev = addEvent('bomb', '폭탄', 9, dt => {
    acc += dt;
    while (n > 0 && acc > 0.5) {
      acc -= 0.5; n--;
      const tg = islandTarget(); const bomb = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lam(0x222222, { emissive: 0x000000 })); ball.position.y = 0.42; bomb.add(ball);
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 5), lam(0xc8a46a)); fuse.position.y = 0.95; bomb.add(fuse);
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), basic(0xffcc33)); spark.position.y = 1.1; bomb.add(spark);
      bomb.position.set(tg.x, 25, tg.z); scene.add(bomb);
      let t = 0, vy = 0; const ring = warnRing(tg, 3.2);
      addEnt({
        owner: ev, dangerPos: tg, dangerR: 4,
        update(dt2) {
          t += dt2; ring.set(Math.min(1, t / 3));
          const gy = Math.max(groundY(tg.x, tg.z, 50), waterY - 0.3);
          if (bomb.position.y > gy) { vy -= 25 * dt2; bomb.position.y = Math.max(gy, bomb.position.y + vy * dt2); }
          const blink = Math.sin(t * (4 + t * 6)) > 0; ball.material.emissive.setHex(blink ? 0xaa0000 : 0x000000); spark.visible = blink;
          if (t > 3) { explode(V(tg.x, bomb.position.y + 0.4, tg.z), 3.2, 45, '폭탄', ev); return false; }
          return true;
        },
        dispose() { ring.dispose(); scene.remove(bomb); ball.material.dispose(); },
      });
    }
  });
}
function evLaser(_, p) {
  const ev = addEvent('laser', '레이저', 14 * (p > 1 ? 1.3 : 1), () => { });
  const count = p > 1 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    let base; do { base = randIslandPoint(9); } while (Math.abs(base.x) < 2.6 && Math.abs(base.z) < 2.6);
    base.y = groundY(base.x, base.z, 50);
    const g = new THREE.Group(); g.position.copy(base);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), basic(0xff2a2a)); orb.position.y = 0.7; g.add(orb);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 0.7, 8), lam(0x333333)); stand.position.y = 0.35; g.add(stand);
    const L = 30;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, L, 8), basic(0xff3030, { transparent: true, opacity: 0.9 }));
    beam.rotation.z = Math.PI / 2; beam.position.set(L / 2, 0.7, 0);
    const arm = new THREE.Group(); arm.add(beam); g.add(arm); scene.add(g);
    let ang = rand(0, TAU); const w = (i % 2 ? -1 : 1) * 1.25; const hitCD = new Map();
    addEnt({
      owner: ev, laser: { base, get ang() { return ang; }, w, y: base.y + 0.7 }, dangerPos: base, dangerR: 1.5,
      update(dt) {
        ang += w * dt; arm.rotation.y = -ang; orb.scale.setScalar(1 + Math.sin(performance.now() / 80) * 0.1);
        const dx = Math.cos(ang), dz = Math.sin(ang);
        for (const c of chars) {
          if (!c.alive) continue;
          const rx = c.pos.x - base.x, rz = c.pos.z - base.z, along = rx * dx + rz * dz, perp = Math.abs(rx * dz - rz * dx);
          const by = base.y + 0.7;
          if (along > 0 && along < L && perp < c.r + 0.12 && c.pos.y < by + 0.1 && c.pos.y + 1.7 > by - 0.1) {
            const last = hitCD.get(c) || 0;
            if (performance.now() - last > 700) { hitCD.set(c, performance.now()); hurt(c, 28, '레이저', V(-dz * w * 3, 3, dx * w * 3)); tone(900, 0.15, 'sawtooth', 0.08, -400, c.pos); }
          }
        }
        return true;
      },
      dispose() { scene.remove(g); },
    });
  }
}
function evBoulder(_, p) {
  let n = Math.round(7 * p), acc = 0.3;
  const ev = addEvent('boulder', '바위', 10, dt => {
    acc += dt;
    while (n > 0 && acc > 0.9) {
      acc -= 0.9; n--;
      const a = rand(0, TAU), start = V(Math.cos(a) * (R + 1), 0, Math.sin(a) * (R + 1));
      const tgt = islandTarget(); const dir = V(tgt.x - start.x, 0, tgt.z - start.z).normalize();
      const rad = 1.3; const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), lam(0x8a8079)); scene.add(rock);
      const pos = start.clone(); let t = 0;
      const e = addEnt({
        owner: ev, dangerPos: pos, dangerR: 3.5, boulderDir: dir,
        update(dt2) {
          t += dt2; pos.addScaledVector(dir, 8 * dt2);
          const gy = Math.max(terrainY(pos.x, pos.z), groundY(pos.x, pos.z, pos.y + 0.6, 0.8));
          pos.y += (gy - pos.y) * Math.min(1, dt2 * 10);
          rock.position.set(pos.x, pos.y + rad, pos.z); rock.rotateOnWorldAxis(V(dir.z, 0, -dir.x), 8 * dt2 / rad);
          for (const c of chars) if (c.alive && Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z) < rad + c.r && c.pos.y < pos.y + rad * 1.6) { if (!e.hit.has(c)) { e.hit.add(c); hurt(c, 36, '바위', V(dir.x * 9, 4, dir.z * 9)); noise(0.3, 0.3, 300, pos); } }
          return t < 9 && Math.hypot(pos.x, pos.z) < R + 4;
        },
        dispose() { scene.remove(rock); rock.geometry.dispose(); rock.material.dispose(); },
      });
      e.hit = new Set();
    }
  });
}
function evIce(_, p) { addEvent('ice', '얼음', 18 * (p > 1 ? 1.4 : 1), () => { env.ice = true; }); }
function evWind(_, p) {
  const a = rand(0, TAU), mag = 3.6 * (p > 1 ? 1.45 : 1);
  const N = 120, geo = new THREE.BufferGeometry(), arr = new Float32Array(N * 6); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })); lines.frustumCulled = false; scene.add(lines);
  const st = Array.from({ length: N }, () => V(rand(-18, 18), rand(0.2, 6), rand(-18, 18)));
  addEvent('wind', '바람', 14, dt => {
    env.wind.x += Math.cos(a) * mag; env.wind.z += Math.sin(a) * mag;
    const c = player.pos, dx = Math.cos(a), dz = Math.sin(a);
    st.forEach((s, i) => { s.x += dx * 18 * dt; s.z += dz * 18 * dt; if (Math.abs(s.x) > 18 || Math.abs(s.z) > 18) { s.x = rand(-18, 18) - dx * 16; s.z = rand(-18, 18) - dz * 16; } const x = c.x + s.x, z = c.z + s.z, y = c.y + s.y; arr.set([x, y, z, x + dx * 1.4, y, z + dz * 1.4], i * 6); });
    geo.attributes.position.needsUpdate = true;
    if (Math.random() < dt * 2) noise(0.8, 0.05, 400);
  }, () => { scene.remove(lines); geo.dispose(); });
}
function evQuake(_, p) {
  let acc = 0; const ev = addEvent('quake', '지진', 10 * (p > 1 ? 1.4 : 1), dt => {
    env.shake = Math.max(env.shake, 0.35); acc += dt;
    if (Math.random() < dt * 3) noise(0.5, 0.15, 200);
    const every = 0.45 / p;
    while (acc > every) { acc -= every; spawnFaller(ev, islandTarget(), { r: 1.8, dmg: 22, time: 1.3, cause: '지진', size: 0.5, color: 0x7d7368, glow: 0x000000, ringCol: 0xff8a1f }); }
  });
}
function evBlackhole(_, p) {
  const ev = addEvent('blackhole', '블랙홀', 14, () => { });
  const pos = randIslandPoint(14); pos.y = 1.6;
  const g = new THREE.Group(); g.position.copy(pos);
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 14), basic(0x000000)); g.add(core);
  const ringM = basic(0xb46bff, { transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.6, 40), ringM); ring.rotation.x = -Math.PI / 2.4; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.2, 40), ringM); ring2.rotation.x = -Math.PI / 2.4; g.add(ring2);
  scene.add(g);
  const pw = p > 1 ? 1.5 : 1;
  addEnt({
    owner: ev, dangerPos: pos, dangerR: 11,
    update(dt) {
      ring.rotation.z += dt * 3; ring2.rotation.z -= dt * 2; core.scale.setScalar(1 + Math.sin(performance.now() / 200) * 0.06);
      for (const c of chars) {
        if (!c.alive) continue; const dx = pos.x - c.pos.x, dz = pos.z - c.pos.z, dy = pos.y - (c.pos.y + 0.8), d = Math.hypot(dx, dz, dy);
        if (d < 13) { c.pull = c.pull || V(); const f = (1 - d / 13) * 26 * pw + 3; c.pull.x += dx / d * f; c.pull.z += dz / d * f; c.pull.y += dy / d * f * 0.6; }
        if (d < 1.8) hurt(c, 34 * dt, '블랙홀');
      }
      if (Math.random() < dt * 2) tone(rand(60, 90), 0.5, 'sine', 0.05, 0, pos);
      return true;
    },
    dispose() { scene.remove(g); ringM.dispose(); },
  });
}
function evDark(_, p) { addEvent('dark', '어둠', 20 * (p > 1 ? 1.4 : 1), function () { env.dark = Math.max(env.dark, Math.min(1, this.t / 1.5, (this.dur - this.t) / 1.5)); }); }
function evFlag(_, p, flag, dur, name) { addEvent(flag, name, dur * (p > 1 ? 1.5 : 1), () => { env[flag] = true; }); }
function evHeal(_, p) { for (const c of chars) if (c.alive) { c.hp = Math.min(100, c.hp + 40 * p); sparkleFx(c.pos, 0x7dffa0); } tone(784, 0.3, 'sine', 0.1, 400); }
function evShield(writer, p) {
  const dur = 10 * p; writer.invul = Math.max(writer.invul, dur);
  if (writer.mesh) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), basic(0x66ccff, { transparent: true, opacity: 0.25, depthWrite: false })); s.position.y = 0.9; writer.mesh.add(s);
    addEvent('shieldfx', '', dur, () => { }, () => { writer.mesh.remove(s); s.material.dispose(); });
  }
}

// ---------- AI 단어 분석 → 소환 ----------
// 사전에 없는 단어를 뜻(동물·탈것·음식·사람·불 …)과 꾸밈말(거대한·떼·비 …)로 분석해 알맞은 재앙을 만든다.
// 크롬 내장 AI(Gemini Nano)가 켜진 기기에서는 모르는 단어를 그 AI에게도 물어본다.
function hashStr(t) { let h = 2166136261; for (const ch of t) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const hueOf = t => (hashStr(t) % 360) / 360;
const LEX = {
  giant: ['코끼리', '고래', '곰', '하마', '코뿔소', '기린', '고릴라', '킹콩', '용', '드래곤', '괴물', '괴수', '고질라', '거인', '트롤', '매머드', '빅풋', '예티', '크라켄', '문어', '오징어', 'elephant', 'whale', 'bear', 'hippo', 'gorilla', 'kingkong', 'dragon', 'monster', 'godzilla', 'giant', 'troll', 'octopus'],
  beast: ['고양이', '강아지', '개', '멍멍이', '쥐', '토끼', '닭', '병아리', '오리', '펭귄', '원숭이', '햄스터', '다람쥐', '여우', '늑대', '돼지', '양', '염소', '뱀', '개구리', '새', '비둘기', '까마귀', '박쥐', '사자', '호랑이', '치타', '표범', '악어', '하이에나', '말', '소', '젖소', '캥거루', '판다', '너구리', '고슴도치', '거북이', '공작', '독수리', '부엉이', '앵무새', '수달', '유니콘', 'cat', 'dog', 'puppy', 'rat', 'mouse', 'rabbit', 'chicken', 'duck', 'penguin', 'monkey', 'hamster', 'fox', 'wolf', 'pig', 'sheep', 'goat', 'snake', 'frog', 'bird', 'bat', 'lion', 'tiger', 'crocodile', 'horse', 'cow', 'panda', 'turtle', 'eagle', 'owl', 'unicorn'],
  swarm: ['모기', '파리', '개미', '나비', '메뚜기', '바퀴벌레', '벌레', '곤충', '지렁이', '애벌레', '무당벌레', '잠자리', '반딧불', '진드기', '세균', '바이러스', 'mosquito', 'fly', 'ant', 'ants', 'butterfly', 'bug', 'bugs', 'insect', 'cockroach', 'worm', 'virus', 'germ'],
  person: ['선생님', '쌤', '경찰', '도둑', '닌자', '해적', '군인', '의사', '엄마', '아빠', '교장', '교장선생님', '학생', '친구', '공주', '왕', '여왕', '기사', '마법사', '마녀', '광대', '산타', '할머니', '할아버지', '아기', '형', '누나', '언니', '오빠', '동생', '유튜버', '아이돌', '복서', '축구선수', '요리사', 'teacher', 'police', 'thief', 'ninja', 'pirate', 'soldier', 'doctor', 'mom', 'dad', 'princess', 'king', 'queen', 'knight', 'wizard', 'witch', 'clown', 'santa', 'baby'],
  robot: ['로봇', '안드로이드', '터미네이터', '기계', '사이보그', '외계인', '에일리언', '좀비왕', '해골', '유령', '귀신', '뱀파이어', '미라', 'robot', 'android', 'cyborg', 'alien', 'skeleton', 'ghost', 'vampire', 'mummy'],
  vehicle: ['자동차', '차', '트럭', '버스', '기차', '열차', '지하철', 'ktx', '탱크', '오토바이', '자전거', '택시', '구급차', '소방차', '경찰차', '롤러코스터', '불도저', '포크레인', '굴착기', '레이싱카', '스쿨버스', '카트', 'car', 'truck', 'bus', 'train', 'subway', 'tank', 'bike', 'motorcycle', 'taxi', 'ambulance', 'bulldozer'],
  missile: ['미사일', '로켓', '포탄', '대포', '수류탄', '총알', '폭격', '비행기', '전투기', '헬리콥터', '드론', '유에프오', 'ufo', '우주선', '인공위성', 'missile', 'rocket', 'cannon', 'grenade', 'plane', 'jet', 'helicopter', 'drone', 'spaceship'],
  food: ['피자', '햄버거', '치킨', '라면', '떡볶이', '김밥', '케이크', '사탕', '초콜릿', '아이스크림', '수박', '바나나', '도넛', '빵', '과자', '우유', '콜라', '사이다', '감자', '고구마', '당근', '양파', '토마토', '딸기', '포도', '귤', '오렌지', '복숭아', '떡', '만두', '짜장면', '짬뽕', '스파게티', '핫도그', '쿠키', '젤리', '마카롱', '팝콘', '계란', '달걀', '치즈', '소시지', '삼겹살', 'pizza', 'burger', 'hamburger', 'chicken', 'ramen', 'cake', 'candy', 'chocolate', 'icecream', 'watermelon', 'banana', 'donut', 'bread', 'cookie', 'potato', 'egg', 'cheese', 'jelly', 'popcorn'],
  object: ['피아노', '냉장고', '책상', '의자', '모루', '금고', '볼링공', '축구공', '공', '책', '벽돌', '컴퓨터', '노트북', '핸드폰', '휴대폰', 'tv', '텔레비전', '세탁기', '침대', '소파', '시계', '자판기', '변기', '가방', '신발', '우산', '연필', '지우개', '교과서', '시험지', '숙제', '상자', '박스', '통', '항아리', '화분', '선물', '돈', '금', '다이아몬드', '보석', 'piano', 'fridge', 'desk', 'chair', 'anvil', 'safe', 'ball', 'book', 'brick', 'computer', 'phone', 'box', 'toilet', 'money', 'gold', 'diamond'],
  fire: ['불', '화재', '불꽃', '화염', '불길', '태양', '해', '더위', '폭염', '용가리', '불덩이', '불새', '피닉스', '지옥', 'fire', 'flame', 'sun', 'heat', 'hell', 'phoenix', 'inferno'],
  poison: ['독', '독가스', '가스', '방사능', '산성', '산성비', '오염', '쓰레기', '방귀', '똥', '스컹크', '늪', '슬라임', 'poison', 'gas', 'acid', 'toxic', 'radiation', 'trash', 'fart', 'slime', 'swamp'],
  nuke: ['핵', '핵폭탄', '원자폭탄', '수소폭탄', '대폭발', '빅뱅', '종말', '멸망', 'nuke', 'nuclear', 'atomic', 'apocalypse', 'bigbang'],
  good: ['사랑', '행복', '음악', '노래', '꽃', '무지개', '천사', '하트', '평화', '희망', '웃음', '응원', '박수', '친절', 'love', 'happy', 'music', 'song', 'flower', 'rainbow', 'angel', 'heart', 'peace', 'hope'],
};
const SIZE_UP = ['거대한', '거대', '초거대', '왕', '큰', '대왕', '슈퍼', '메가', '킹', '자이언트', 'giant', 'big', 'mega', 'super', 'huge', 'king'];
const SIZE_DN = ['작은', '미니', '아기', '꼬마', '쪼꼬미', '꼬꼬마', 'tiny', 'mini', 'baby', 'little', 'small'];
const MANY = ['떼', '들', '무리', '군단', '부대', '천마리', '백마리', '대군', '가족', 'army', 'swarm', 'horde', 'herd'];
const RAIN = ['비', '폭풍', '소나기', '폭우', '우박', '눈', 'rain', 'storm', 'shower'];
const BOOM = ['폭탄', 'bomb'];
const CAT_INFO = {
  giant: { d: '거대 생물', tip: '큰 놈이 쫓아와요! 높은 곳으로!' },
  beast: { d: '동물 떼', tip: '동물들이 몰려와요! 도망치세요!' },
  swarm: { d: '벌레 떼', tip: '작고 빠른 떼가 몰려와요!' },
  person: { d: '사람들', tip: '저 사람들한테 잡히면 아파요!' },
  robot: { d: '괴상한 녀석들', tip: '빠르게 쫓아와요! 계속 달리세요!' },
  vehicle: { d: '돌진하는 탈것', tip: '옆으로 피하세요!' },
  missile: { d: '하늘에서 폭격', tip: '빨간 원 밖으로!' },
  food: { d: '음식 비', tip: '떨어지는 음식에 맞지 마세요!' },
  object: { d: '물건이 떨어짐', tip: '빨간 원 밖으로 피하세요!' },
  fire: { d: '불바다', tip: '불붙은 자리를 피하세요!' },
  poison: { d: '독 웅덩이', tip: '초록 웅덩이에 들어가지 마세요!' },
  nuke: { d: '초대형 폭발', tip: '최대한 멀리 도망쳐요!!' },
  good: { d: '좋은 기운', tip: '모두 체력이 조금 회복됐어요' },
};
const CATS = Object.keys(CAT_INFO);
function lexFind(core) {
  const n = norm(core); if (!n) return null;
  for (const c of CATS) for (const w of LEX[c]) if (norm(w) === n) return c;
  let best = null, bl = 0;
  for (const c of CATS) for (const w of LEX[c]) { const nw = norm(w); if (nw.length >= 2 && n.includes(nw) && nw.length > bl) { best = c; bl = nw.length; } }
  return best;
}
// 꾸밈말 떼어내기: "거대한 고양이 떼" → 크기↑, 수↑, 핵심 '고양이'
function analyzeWord(raw) {
  let t = norm(raw), size = 1, many = 1, rain = false, boom = false;
  for (let k = 0; k < 3; k++) {
    let hit = false;
    for (const m of SIZE_UP) if (t.startsWith(norm(m)) && t.length > norm(m).length) { size *= 1.8; t = t.slice(norm(m).length); hit = true; break; }
    for (const m of SIZE_DN) if (t.startsWith(norm(m)) && t.length > norm(m).length) { size *= 0.6; t = t.slice(norm(m).length); hit = true; break; }
    for (const m of MANY) if (t.endsWith(norm(m)) && t.length > norm(m).length + 1) { many *= 2.2; t = t.slice(0, -norm(m).length); hit = true; break; }
    for (const m of RAIN) if (t.endsWith(norm(m)) && t.length > norm(m).length + 1) { rain = true; t = t.slice(0, -norm(m).length); hit = true; break; }
    for (const m of BOOM) if (t.endsWith(norm(m)) && t.length > norm(m).length + 1) { boom = true; t = t.slice(0, -norm(m).length); hit = true; break; }
    if (!hit) break;
  }
  // 꾸밈말을 떼고 나니 원래 사전 단어라면 그 단어로 (예: "거대한 운석" → 운석 ×2)
  const lx = CATS.find(c => LEX[c].some(w => norm(w) === t)) || null;
  const known = lx ? null : matchIn(t, WORDS);
  let cat = lx || (known ? null : lexFind(t)), guessed = false;
  if (!known && !cat) { cat = ['beast', 'object', 'vehicle', 'giant', 'person'][hashStr(t) % 5]; guessed = true; }
  if (rain && cat && !['fire', 'poison', 'nuke', 'good'].includes(cat)) cat = cat === 'food' ? 'food' : 'object_rain';
  if (boom) cat = 'missile';
  return { core: t || norm(raw), known, cat, size, many, rain, boom, guessed };
}
async function aiClassify(text) {
  try {
    const LM = window.LanguageModel || (window.ai && window.ai.languageModel); if (!LM) return null;
    if (LM.availability && (await LM.availability()) !== 'available') return null;
    const s = await LM.create();
    const q = `게임에서 플레이어가 "${text}"라고 외쳤어. 이게 어떤 종류인지 다음 중 딱 하나만 영어 소문자로 답해: ${CATS.join(', ')}`;
    const r = await Promise.race([s.prompt(q), new Promise(res => setTimeout(() => res(''), 2500))]);
    try { s.destroy(); } catch (e) { }
    const low = String(r).toLowerCase(); return CATS.find(c => low.includes(c)) || null;
  } catch (e) { return null; }
}

function evCreatures(text, p, { n = 3, size = 1, speed = 3, dmg = 10, life = 24 }) {
  const ev = addEvent('named', text, life, () => { });
  const count = clamp(Math.round(n * p), 1, 18);
  for (let i = 0; i < count; i++) {
    const pos = Math.random() < 0.5 ? randIslandPoint(R - 4) : (() => { const a = rand(0, TAU); return V(Math.cos(a) * (R - 3), 0, Math.sin(a) * (R - 3)); })();
    pos.y = groundY(pos.x, pos.z, 50) + 5; pos.nameText = text; pos.cfg = { size, speed: speed * rand(0.85, 1.15), dmg, life };
    spawnMonster(ev, 'named', pos);
  }
}
function evRainOf(text, p, { n = 12, r = 2.4, dmg = 25, size = 0.8 }) {
  let left = Math.round(n * p), acc = 0; const hue = hueOf(text);
  const ev = addEvent('named', text, 12, dt => {
    acc += dt; const every = 7 / Math.max(1, Math.round(n * p));
    while (left > 0 && acc > every) { acc -= every; left--; spawnFaller(ev, islandTarget(), { r, dmg, cause: text, size, color: new THREE.Color().setHSL(hue, 0.6, 0.55).getHex(), glow: 0x000000, label: text }); }
  });
}
function evCharge(text, p, { n = 5, size = 1.3, speed = 11, dmg = 36 }) {
  let left = Math.round(n * p), acc = 0.3; const hue = hueOf(text);
  const ev = addEvent('named', text, 12, dt => {
    acc += dt;
    while (left > 0 && acc > 1.1) {
      acc -= 1.1; left--;
      const a = rand(0, TAU), start = V(Math.cos(a) * (R + 2), 0, Math.sin(a) * (R + 2));
      const tgt = islandTarget(); const dir = V(tgt.x - start.x, 0, tgt.z - start.z).normalize();
      const g = new THREE.Group(); const mat = lam(new THREE.Color().setHSL(hue, 0.65, 0.5));
      const body = new THREE.Mesh(new THREE.BoxGeometry(size * 1.4, size, size * 2.6), mat); body.position.y = size * 0.8; g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(size * 1.1, size * 0.6, size * 1.2), lam(0xcfe8ff)); top.position.set(0, size * 1.55, size * 0.2); g.add(top);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.35, size * 0.35, 0.25, 10), lam(0x222222)); w.rotation.z = Math.PI / 2; w.position.set(sx * size * 0.75, size * 0.35, sz * size * 0.9); g.add(w); }
      const lb = labelSprite(text, '#ffe066', 1.1); lb.position.y = size * 2.4; g.add(lb);
      g.rotation.y = Math.atan2(-dir.x, -dir.z); scene.add(g);
      const pos = start.clone(); let t = 0;
      const e = addEnt({
        owner: ev, dangerPos: pos, dangerR: 3.5, boulderDir: dir,
        update(dt2) {
          t += dt2; pos.addScaledVector(dir, speed * dt2);
          const gy = Math.max(terrainY(pos.x, pos.z), groundY(pos.x, pos.z, pos.y + 0.6, 0.8)); pos.y += (gy - pos.y) * Math.min(1, dt2 * 10);
          g.position.copy(pos);
          for (const c of chars) if (c.alive && Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z) < size * 1.2 + c.r && c.pos.y < pos.y + size * 1.8) { if (!e.hit.has(c)) { e.hit.add(c); hurt(c, dmg, text, V(dir.x * 10, 5, dir.z * 10)); tone(220, 0.25, 'square', 0.1, -120, pos); } }
          if (Math.random() < dt2 * 4) tone(rand(300, 360), 0.12, 'sawtooth', 0.03, 0, pos);
          return t < 9 && Math.hypot(pos.x, pos.z) < R + 5;
        },
        dispose() { scene.remove(g); mat.dispose(); },
      });
      e.hit = new Set();
    }
  });
}
function evZones(text, p, { n = 6, color = 0xff6a00, dps = 20, r = 2.6 }) {
  const ev = addEvent('named', text, 15, () => { });
  for (let i = 0; i < Math.round(n * p); i++) {
    const c0 = islandTarget(); const gy = groundY(c0.x, c0.z, 50);
    const g = new THREE.Group(); g.position.set(c0.x, gy + 0.05, c0.z);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 28), basic(color, { transparent: true, opacity: 0.55, depthWrite: false })); disc.rotation.x = -Math.PI / 2; g.add(disc);
    const flames = [];
    for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 6), basic(color, { transparent: true, opacity: 0.8 })); const a = rand(0, TAU), rr0 = rand(0, r * 0.8); f.position.set(Math.cos(a) * rr0, 0.6, Math.sin(a) * rr0); g.add(f); flames.push(f); }
    scene.add(g); let t = 0;
    addEnt({
      owner: ev, dangerPos: V(c0.x, 0, c0.z), dangerR: r + 0.5,
      update(dt) {
        t += dt; flames.forEach((f, k) => { f.scale.y = 0.7 + Math.abs(Math.sin(t * 6 + k)) * 0.8; });
        for (const c of chars) if (c.alive && Math.hypot(c.pos.x - c0.x, c.pos.z - c0.z) < r && c.pos.y < gy + 1) hurt(c, dps * dt, text);
        return true;
      },
      dispose() { scene.remove(g); },
    });
  }
}
function runCategory(a, text, p) {
  const s = a.size, m = a.many;
  switch (a.cat) {
    case 'giant': return evCreatures(text, p, { n: 1 * m, size: 2.3 * s, speed: 3.2, dmg: 32 });
    case 'beast': return evCreatures(text, p, { n: 4 * m, size: 0.75 * s, speed: 4.2, dmg: 10 });
    case 'swarm': return evCreatures(text, p, { n: 12 * m, size: 0.32 * s, speed: 5, dmg: 4 });
    case 'person': return evCreatures(text, p, { n: 3 * m, size: 1 * s, speed: 3.6, dmg: 14 });
    case 'robot': return evCreatures(text, p, { n: 3 * m, size: 1.05 * s, speed: 5, dmg: 16 });
    case 'vehicle': return evCharge(text, p, { n: 5 * m, size: 1.3 * s, speed: 11, dmg: 38 });
    case 'missile': return evRainOf(text, p, { n: 10 * m, r: 3.4 * Math.sqrt(s), dmg: 40, size: 0.7 * s });
    case 'food': return evRainOf(text, p, { n: 16 * m, r: 2 * Math.sqrt(s), dmg: 16, size: 0.9 * s });
    case 'object': case 'object_rain': return evRainOf(text, p, { n: (a.cat === 'object_rain' ? 18 : 12) * m, r: 2.4 * Math.sqrt(s), dmg: 26, size: 0.8 * s });
    case 'fire': return evZones(text, p, { n: 6 * m, color: 0xff6a00, dps: 22 });
    case 'poison': return evZones(text, p, { n: 7 * m, color: 0x5cd65c, dps: 15 });
    case 'nuke': { const ev = addEvent('named', text, 6, () => { }); spawnFaller(ev, randIslandPoint(10), { r: 9 * Math.sqrt(s), dmg: 80, time: 4.5, cause: text, size: 1.6, label: text }); return; }
    case 'good': for (const c of chars) if (c.alive) { c.hp = Math.min(100, c.hp + 20 * p); sparkleFx(c.pos, 0xff8ad8); } tone(988, 0.3, 'sine', 0.1, 300); return;
  }
}
// 사전에 없는 단어 소환 (writer가 말한 원문 text)
async function summonUnknown(writer, text, power) {
  const p = power > 1 ? 1.7 : 1;
  const a = analyzeWord(text);
  if (a.known) { const pw = (a.size > 1 ? 2 : power); applyWord(writer, a.known, a.known.n, pw); return; }
  if (a.guessed) {
    msg(`🤖 '${text}' 분석 중…`);
    const c = await aiClassify(text); if (c) { a.cat = c; a.guessed = false; a.viaAI = true; }
    if (G.state !== 'playing') return;
  }
  const before = events.length;
  runCategory(a, text, p);
  lastUserEvents = events.slice(before).filter(e => e.name);
  const info = CAT_INFO[a.cat === 'object_rain' ? 'object' : a.cat] || CAT_INFO.beast;
  const mods = [a.size > 1.2 ? '거대' : a.size < 0.8 ? '꼬마' : '', a.many > 1 ? '떼' : '', power > 1 ? '×2' : ''].filter(Boolean).join(' · ');
  banner(`${writer === player ? '나' : writer.name}: 🤖 ${text}`, `AI 분석 → ${a.cat === 'object_rain' ? `${text} 비` : info.d}${mods ? ` (${mods})` : ''}${a.guessed ? ' · 추측' : ''} · ${info.tip}`, '#ffc83d', 3.2);
  sfx.word();
  if (writer !== player) say(`${writer.name}, ${text}`);
}

// ---------- 단어 적용 ----------
let lastUserEvents = [];
function applyWord(writer, word, text, power = 1) {
  if (!word) { summonUnknown(writer, text, power); return; }
  const before = events.length;
  const p = power > 1 ? 1.7 : 1;
  if (word) { word.run(writer, p); if (!save.found[word.k]) { save.found[word.k] = 1; if (writer === player || player.alive) { save.cash += 15; sfx.coin(); msg(`📖 도감 등록! ${word.e} ${word.n} +15코인`); } persist(); } }
  else evNamed(writer, p, text);
  lastUserEvents = events.slice(before).filter(e => e.name);
  const label = word ? `${word.e} ${word.n}${power > 1 ? ' ×2' : ''}` : `❓ ${text}`;
  banner(`${writer === player ? '나' : writer.name}: ${label}`, word ? word.tip : `정체불명의 '${text}'이(가) 나타났다!`, '#ffc83d', 3);
  sfx.word();
  if (writer !== player) say(`${writer.name}, ${word ? word.n : text}`);
}
function undoLast() {
  const live = events.filter(e => e.name && e.key !== 'shieldfx');
  const last = live[live.length - 1];
  if (!last) { banner('↩️ 되돌리기', '없앨 재앙이 없어요', '#9be7ff', 2.2); return; }
  // 같은 단어가 만든 부가 효과도 함께 정리
  const linked = lastUserEvents.includes(last) ? lastUserEvents : [last];
  for (const e of linked) if (events.includes(e)) endEvent(e);
  if (last.key === 'rainfx' || last.key === 'flood') for (const e of events.filter(x => x.key === 'rainfx')) endEvent(e);
  banner('↩️ 되돌리기!', `'${last.name}'을(를) 없앴어요`, '#9be7ff', 2.5); tone(523, 0.25, 'sine', 0.1, -260);
}

// ---------- HUD (3D 안에 그려서 고글에서도 보임) ----------
const hudC = document.createElement('canvas'); hudC.width = 1024; hudC.height = 576; const hx = hudC.getContext('2d');
const hudTex = new THREE.CanvasTexture(hudC); hudTex.colorSpace = THREE.SRGBColorSpace;
const hud = new THREE.Mesh(new THREE.PlaneGeometry(1, 576 / 1024), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false, depthWrite: false }));
hud.renderOrder = 1000; hud.position.z = -1; cam.add(hud);
// 피해 비네트
const vigC = document.createElement('canvas'); vigC.width = vigC.height = 256; { const x = vigC.getContext('2d'); const gr = x.createRadialGradient(128, 128, 50, 128, 128, 128); gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(1, 'rgba(255,0,0,1)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); }
const vigTex = new THREE.CanvasTexture(vigC);
const vig = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ map: vigTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
vig.renderOrder = 999; vig.position.z = -0.6; cam.add(vig);
// 시선 조준점
const retC = document.createElement('canvas'); retC.width = retC.height = 128; const rx = retC.getContext('2d');
const retTex = new THREE.CanvasTexture(retC);
const ret = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshBasicMaterial({ map: retTex, transparent: true, depthTest: false, depthWrite: false }));
ret.renderOrder = 1001; ret.position.z = -1; cam.add(ret);
let retLast = -1;
function drawRet(k) {
  const q = Math.round(k * 40); if (q === retLast) return; retLast = q;
  rx.clearRect(0, 0, 128, 128);
  rx.lineWidth = 10; rx.strokeStyle = 'rgba(0,0,0,.5)'; rx.beginPath(); rx.arc(64, 64, 26, 0, TAU); rx.stroke();
  rx.lineWidth = 6; rx.strokeStyle = '#fff'; rx.beginPath(); rx.arc(64, 64, 26, 0, TAU); rx.stroke();
  if (k > 0) { rx.lineWidth = 14; rx.strokeStyle = '#ffc83d'; rx.beginPath(); rx.arc(64, 64, 44, -Math.PI / 2, -Math.PI / 2 + TAU * k); rx.stroke(); }
  retTex.needsUpdate = true;
}
drawRet(0);

let bannerS = null, msgs = [];
function banner(text, sub = '', color = '#ffffff', dur = 2.5) { bannerS = { text, sub, color, t: dur, d: dur }; hudDirty = true; }
function msg(text) { msgs.push({ text, t: 3.5 }); if (msgs.length > 3) msgs.shift(); hudDirty = true; }
let hudDirty = true, hudT = 0;
function drawHUD() {
  const x = hx; x.clearRect(0, 0, 1024, 576);
  x.textBaseline = 'middle';
  const panel = (px, py, w, h, a = 0.55) => { x.fillStyle = `rgba(6,18,26,${a})`; rr(x, px, py, w, h, 16); x.fill(); };
  if (G.state === 'playing' || G.state === 'result') {
    // 체력
    panel(16, 14, 300, 64);
    x.fillStyle = '#fff'; x.font = `26px ${FONT}`; x.textAlign = 'left';
    x.fillText(player.alive ? (player.invul > 0 ? '🛡️ 무적' : '체력') : '👻 유령', 30, 34);
    x.fillStyle = 'rgba(255,255,255,.15)'; rr(x, 30, 52, 270, 16, 8); x.fill();
    const hp = clamp(player.hp / 100, 0, 1);
    x.fillStyle = hp > 0.5 ? '#5ce07a' : hp > 0.25 ? '#ffc83d' : '#ff5a4e'; if (hp > 0) { rr(x, 30, 52, Math.max(16, 270 * hp), 16, 8); x.fill(); }
    x.fillStyle = '#fff'; x.font = `22px ${FONT}`; x.textAlign = 'right'; x.fillText(Math.ceil(player.hp), 300, 34);
    // 라운드·단어
    panel(372, 14, 280, 64);
    x.textAlign = 'center'; x.fillStyle = '#ffc83d'; x.font = `28px ${FONT}`;
x.fillText(`생존 ${aliveChars().length} / ${chars.length}명`, 512, 36);
    x.fillStyle = '#fff'; x.font = `19px ${FONT}`; x.fillText(`${G.round}라운드 · 단어 ${G.turn}개째${G.turn >= FRENZY ? ' · 🔥폭주' : ''}`, 512, 62);
    // 진행 중 재앙
    const act = [...new Set(events.filter(e => e.name).map(e => { const w = WORDS.find(q => q.n === e.name); return `${w ? w.e : '🤖'} ${e.name}`; }))];
    if (act.length) {
      panel(708, 14, 300, 30 + Math.min(4, act.length) * 30);
      x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = `22px ${FONT}`;
      act.slice(0, 4).forEach((s, i) => x.fillText(s, 724, 40 + i * 30, 270));
    }
  }
  // 배너
  if (bannerS && !KB.open) {
    const a = clamp(bannerS.t / 0.4, 0, 1) * clamp((bannerS.d - bannerS.t) / 0.15 + 0.3, 0, 1);
    x.globalAlpha = a;
    x.textAlign = 'center'; x.font = `60px ${FONT}`;
    x.lineWidth = 10; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(bannerS.text, 512, 170, 980);
    x.fillStyle = bannerS.color; x.fillText(bannerS.text, 512, 170, 980);
    if (bannerS.sub) { x.font = `28px ${FONT}`; x.lineWidth = 7; x.strokeText(bannerS.sub, 512, 222, 960); x.fillStyle = '#fff'; x.fillText(bannerS.sub, 512, 222, 960); }
    x.globalAlpha = 1;
  }
  // 알림
  x.textAlign = 'center'; x.font = `22px ${FONT}`;
  msgs.forEach((m, i) => { x.globalAlpha = clamp(m.t, 0, 1); x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.7)'; x.strokeText(m.text, 512, 352 + i * 30); x.fillStyle = '#e6f7ff'; x.fillText(m.text, 512, 352 + i * 30); });
  x.globalAlpha = 1;
  // 내 차례 / 남의 차례
  if (G.state === 'playing' && G.phase === 'writing') {
    if (G.writer === player) {
      panel(232, 88, 560, 74, 0.8);
      x.fillStyle = '#ffc83d'; x.font = `28px ${FONT}`;
      x.fillText(`⌨️ 단어를 쓰거나 외치세요! ${Math.ceil(G.phaseT)}`, 512, 110);
      x.fillStyle = '#fff'; x.font = `19px ${FONT}`;
      const line = voice.heard ? `들린 말: "${voice.heard}"` : (voice.listening ? '🎤 듣고 있어요 · 아래 키보드로 써도 돼요' : '아래 키보드에서 엄지+검지를 붙여 누르세요');
      x.fillText(line, 512, 143, 540);
    } else if (G.writer) {
      panel(312, 470, 400, 60, 0.6);
      x.fillStyle = '#fff'; x.font = `26px ${FONT}`; x.fillText(`✍️ ${G.writer.name}이(가) 생각 중…`, 512, 500);
    }
  } else if (G.state === 'playing' && G.phase === 'gap' && G.turn > 0) {
    const nx = Math.ceil(G.phaseT);
    x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `20px ${FONT}`; x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.6)';
    x.strokeText(`다음 단어까지 ${nx}초`, 512, 545); x.fillText(`다음 단어까지 ${nx}초`, 512, 545);
  }
  // 결과
  if (G.state === 'result' && G.result) {
    const r = G.result;
    panel(222, 250, 580, 280, 0.88);
    x.textAlign = 'center'; x.fillStyle = r.win ? '#ffc83d' : '#ff8a80'; x.font = `52px ${FONT}`;
    x.fillText(r.title, 512, 300, 540);
    x.fillStyle = '#fff'; x.font = `26px ${FONT}`;
    r.lines.forEach((l, i) => x.fillText(l, 512, 352 + i * 34, 540));
    x.fillStyle = '#9be7ff'; x.font = `22px ${FONT}`; x.fillText(`다음 라운드 ${Math.ceil(G.phaseT)}초 뒤`, 512, 505);
  }
  hudTex.needsUpdate = true; hudDirty = false;
}

// ---------- 가상 키보드 (뒷카메라 손 인식 + 시선 + 터치) ----------
const cardGroup = new THREE.Group(); scene.add(cardGroup);
let cardYaw = 0;
const raycaster = new THREE.Raycaster();

// 한글 조합
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const VCOMB = { 'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ' };
const CCOMB = { 'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ', 'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ' };
const VSPLIT = Object.fromEntries(Object.entries(VCOMB).map(([k, v]) => [v, k]));
const CSPLIT = Object.fromEntries(Object.entries(CCOMB).map(([k, v]) => [v, k]));
const isVowel = j => JUNG.includes(j);
function hangulCompose(seq) {
  let out = '', cur = null;
  const flush = () => {
    if (!cur) return;
    const jong = cur.jong ? (cur.jong.length > 1 ? CCOMB[cur.jong.join('')] : cur.jong[0]) : '';
    if (cur.cho && cur.jung) out += String.fromCharCode(0xAC00 + (CHO.indexOf(cur.cho) * 21 + JUNG.indexOf(cur.jung)) * 28 + JONG.indexOf(jong));
    else out += (cur.cho || '') + (cur.jung || '') + jong;
    cur = null;
  };
  for (const j of seq) {
    if (j === ' ') { flush(); out += ' '; continue; }
    if (!isVowel(j)) {
      if (!cur) cur = { cho: j };
      else if (!cur.jung) { flush(); cur = { cho: j }; }
      else if (!cur.cho) { flush(); cur = { cho: j }; }
      else if (!cur.jong) { if (JONG.includes(j)) cur.jong = [j]; else { flush(); cur = { cho: j }; } }
      else if (cur.jong.length === 1 && CCOMB[cur.jong[0] + j]) cur.jong.push(j);
      else { flush(); cur = { cho: j }; }
    } else {
      if (!cur) cur = { jung: j };
      else if (!cur.jung) cur.jung = j;
      else if (!cur.jong) { if (VCOMB[cur.jung + j]) cur.jung = VCOMB[cur.jung + j]; else { flush(); cur = { jung: j }; } }
      else { const mv = cur.jong.pop(); if (!cur.jong.length) cur.jong = null; flush(); cur = { cho: mv, jung: j }; }
    }
  }
  flush(); return out;
}
function jamoSplit(str) {
  let o = '';
  for (const ch of str) {
    const c = ch.charCodeAt(0);
    if (c >= 0xAC00 && c <= 0xD7A3) {
      const s = c - 0xAC00, cho = CHO[Math.floor(s / 588)], jung = JUNG[Math.floor((s % 588) / 28)], jong = JONG[s % 28];
      o += cho + (VSPLIT[jung] || jung) + (CSPLIT[jong] || jong);
    } else o += VSPLIT[ch] || CSPLIT[ch] || ch;
  }
  return o.replace(/\s/g, '');
}

const KW = 1024, KH = 660;
const kbC = document.createElement('canvas'); kbC.width = KW; kbC.height = KH; const kx = kbC.getContext('2d');
const kbTex = new THREE.CanvasTexture(kbC); kbTex.colorSpace = THREE.SRGBColorSpace;
const KB_W = 1.5;
const kbMesh = new THREE.Mesh(new THREE.PlaneGeometry(KB_W, KB_W * KH / KW), new THREE.MeshBasicMaterial({ map: kbTex, transparent: true, depthTest: false, depthWrite: false }));
kbMesh.renderOrder = 900; kbMesh.position.set(0, -0.5, -1.45); kbMesh.rotation.x = -0.35; cardGroup.add(kbMesh); cardGroup.visible = false;
const KB = { open: false, jamo: [], shift: false, keys: [], base: [], hover: null, hand: null, handSeen: 0, pinch: false, gazeKey: null, gazeT: 0, flash: null, flashT: 0, dirty: true };
const SHIFT = { 'ㅂ': 'ㅃ', 'ㅈ': 'ㅉ', 'ㄷ': 'ㄸ', 'ㄱ': 'ㄲ', 'ㅅ': 'ㅆ', 'ㅐ': 'ㅒ', 'ㅔ': 'ㅖ' };
function kbLayout() {
  const keys = []; const gap = 8, x0 = 16, wAll = KW - 32;
  const rowY = [214, 318, 422, 526], h = 96;
  const r1 = 'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', r2 = 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ', r3 = 'ㅋㅌㅊㅍㅠㅜㅡ';
  const kw = (wAll - 9 * gap) / 10;
  [...r1].forEach((j, i) => keys.push({ x: x0 + i * (kw + gap), y: rowY[0], w: kw, h, j }));
  [...r2].forEach((j, i) => keys.push({ x: x0 + kw / 2 + i * (kw + gap), y: rowY[1], w: kw, h, j }));
  const sw = kw * 1.5 + gap / 2;
  keys.push({ x: x0, y: rowY[2], w: sw, h, act: 'shift', label: '⇧ 쌍' });
  [...r3].forEach((j, i) => keys.push({ x: x0 + sw + gap + i * (kw + gap), y: rowY[2], w: kw, h, j }));
  keys.push({ x: KW - 16 - sw, y: rowY[2], w: sw, h, act: 'bs', label: '⌫' });
  keys.push({ x: x0, y: rowY[3], w: 230, h, act: 'clear', label: '전부 지우기' });
  keys.push({ x: x0 + 238, y: rowY[3], w: wAll - 238, h, act: 'ok', label: '확인 ✔' });
  return keys;
}
const KEYS = kbLayout();
function kbText() { return hangulCompose(KB.jamo); }
function kbSuggestions() {
  const t = kbText(); const list = [];
  if (!t) KB.base.forEach(w => list.push({ w }));
  else {
    const q = jamoSplit(t);
    for (const w of WORDS) { if (list.length >= 4) break; if (w.a.some(a => /[가-힣]/.test(a) && jamoSplit(a).startsWith(q))) list.push({ w }); }
  }
  if (save.items.undo > 0) list.push({ meta: 'undo', w: META[0] });
  if (save.items.double > 0 && !G.doubleNext) list.push({ meta: 'double', w: META[1] });
  return list.slice(0, 6);
}
function kbChips() {
  const s = kbSuggestions(); const n = Math.max(1, s.length), gap = 8, w = (KW - 32 - (n - 1) * gap) / n;
  return s.map((c, i) => ({ x: 16 + i * (w + gap), y: 112, w, h: 88, chip: c }));
}
function drawKB() {
  const x = kx; x.clearRect(0, 0, KW, KH);
  x.fillStyle = 'rgba(6,18,26,.9)'; rr(x, 0, 0, KW, KH, 28); x.fill();
  x.textAlign = 'left'; x.textBaseline = 'middle';
  // 입력칸
  x.fillStyle = 'rgba(255,255,255,.1)'; rr(x, 16, 16, KW - 32, 84, 16); x.fill();
  const t = kbText();
  x.font = `52px ${FONT}`; x.fillStyle = t ? '#fff' : 'rgba(255,255,255,.45)';
  x.fillText(t || (KB.handSeen > performance.now() - 800 ? '엄지+검지를 붙여서 누르기' : '손을 카메라 앞에 들어 주세요'), 36, 60, 640);
  if (t && Math.floor(performance.now() / 450) % 2) { const w = Math.min(640, x.measureText(t).width); x.fillStyle = '#ffc83d'; x.fillRect(40 + w, 30, 5, 58); }
  x.textAlign = 'right'; x.font = `24px ${FONT}`;
  const handOk = KB.handSeen > performance.now() - 800;
  x.fillStyle = handOk ? '#5ce07a' : camS.on ? '#ffc83d' : '#9be7ff';
  x.fillText(handOk ? '✋ 손 인식 중' : camS.model ? '✋ 손이 안 보여요' : camS.on ? '✋ 손 인식 준비 중' : '👀 바라보면 눌려요', KW - 36, 60);
  // 추천 단어
  const chips = kbChips(); KB.chips = chips;
  for (const c of [...chips, ...KEYS]) {
    const hov = KB.hover === c, fl = KB.flash === c && KB.flashT > 0;
    const isChip = !!c.chip, special = c.act === 'ok' ? '#ffc83d' : c.act ? '#4a6272' : null;
    x.fillStyle = fl ? '#ffffff' : isChip ? (c.chip.meta ? 'rgba(155,231,255,.2)' : 'rgba(255,200,61,.18)') : special && c.act === 'ok' ? 'rgba(255,200,61,.85)' : c.act === 'shift' && KB.shift ? 'rgba(155,231,255,.55)' : special ? 'rgba(74,98,114,.9)' : 'rgba(255,255,255,.14)';
    rr(x, c.x, c.y, c.w, c.h, 14); x.fill();
    if (hov) { x.lineWidth = 6; x.strokeStyle = '#ffc83d'; rr(x, c.x, c.y, c.w, c.h, 14); x.stroke(); }
    x.textAlign = 'center'; x.fillStyle = fl ? '#000' : c.act === 'ok' ? '#2a1d00' : '#fff';
    if (isChip) { x.font = `34px ${FONT}`; x.fillText(`${c.chip.w.e} ${c.chip.w.n}`, c.x + c.w / 2, c.y + c.h / 2 + 2, c.w - 16); }
    else if (c.j) { x.font = `46px ${FONT}`; x.fillText(KB.shift && SHIFT[c.j] ? SHIFT[c.j] : c.j, c.x + c.w / 2, c.y + c.h / 2 + 2); }
    else { x.font = `34px ${FONT}`; x.fillText(c.label, c.x + c.w / 2, c.y + c.h / 2 + 2); }
  }
  // 손 커서
  if (KB.hand && handOk) {
    const hx2 = KB.hand.x * KW, hy2 = KB.hand.y * KH;
    x.lineWidth = 6; x.strokeStyle = '#000'; x.beginPath(); x.arc(hx2, hy2, 20, 0, TAU); x.stroke();
    x.fillStyle = KB.pinch ? '#ffc83d' : 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(hx2, hy2, 18, 0, TAU); x.fill();
    x.lineWidth = 4; x.strokeStyle = '#fff'; x.beginPath(); x.arc(hx2, hy2, 18, 0, TAU); x.stroke();
  }
  kbTex.needsUpdate = true; KB.dirty = false;
}
function keyAt(u, v) {
  const px = u * KW, py = v * KH;
  for (const c of [...(KB.chips || []), ...KEYS]) if (px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h) return c;
  return null;
}
function pressKey(c) {
  if (!c || !KB.open) return;
  KB.flash = c; KB.flashT = 0.18; KB.dirty = true; sfx.pick();
  try { navigator.vibrate && navigator.vibrate(15); } catch (e) { }
  if (c.chip) { if (c.chip.meta) submitMeta(c.chip.meta); else submitWord(c.chip.w, c.chip.w.n); return; }
  if (c.j) { KB.jamo.push(KB.shift && SHIFT[c.j] ? SHIFT[c.j] : c.j); KB.shift = false; if (KB.jamo.length > 24) KB.jamo.length = 24; }
  else if (c.act === 'shift') KB.shift = !KB.shift;
  else if (c.act === 'bs') KB.jamo.pop();
  else if (c.act === 'clear') KB.jamo = [];
  else if (c.act === 'ok') { const t = kbText().trim(); if (t) onSpoken([t]); else msg('먼저 글자를 쓰거나 위의 추천 단어를 고르세요'); }
}
function openKeyboard() {
  KB.open = true; KB.jamo = []; KB.shift = false; KB.hover = null; KB.gazeKey = null; KB.gazeT = 0; KB.pinch = false;
  KB.base = WORDS.slice().sort(() => Math.random() - 0.5).slice(0, 4);
  cardYaw = headYaw(); cardGroup.visible = true; KB.dirty = true;
}
function closeKeyboard() { KB.open = false; cardGroup.visible = false; KB.hover = null; drawRet(0); }
function rayKey(ndcX, ndcY) {
  raycaster.setFromCamera({ x: ndcX, y: ndcY }, cam);
  const hit = raycaster.intersectObject(kbMesh, false)[0];
  return hit && hit.uv ? keyAt(hit.uv.x, 1 - hit.uv.y) : null;
}
function kbTapAt(ndcX, ndcY) { if (!KB.open) return false; const k = rayKey(ndcX, ndcY); if (k) { pressKey(k); return true; } return false; }
function updateKeyboard(dt) {
  if (!KB.open) return;
  cardGroup.position.copy(cam.position); cardGroup.rotation.set(0, cardYaw, 0);
  scene.updateMatrixWorld();
  KB.flashT -= dt;
  trackHand();
  const handOk = KB.handSeen > performance.now() - 800;
  let hov = null;
  if (handOk && KB.hand) hov = keyAt(KB.hand.x, KB.hand.y);
  else {
    // 손이 없으면 시선으로 1.1초 바라보기
    hov = rayKey(0, 0);
    if (hov && hov === KB.gazeKey) { KB.gazeT += dt; drawRet(clamp(KB.gazeT / 1.1, 0, 1)); if (KB.gazeT >= 1.1) { KB.gazeT = 0; KB.gazeKey = null; pressKey(hov); } }
    else { KB.gazeKey = hov; KB.gazeT = 0; drawRet(0); }
  }
  if (hov !== KB.hover) { KB.hover = hov; KB.dirty = true; }
  KB.redrawT = (KB.redrawT || 0) - dt;
  if (KB.dirty || KB.redrawT <= 0) { KB.redrawT = 0.06; if (KB.open) drawKB(); }
}

// ---------- 뒷카메라 손 인식 (MediaPipe) ----------
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const camS = { on: false, loading: false, model: null, video: null, err: '', lastVT: -1, lastRun: 0 };
async function startCamera(statusEl) {
  if (camS.on || camS.loading) return camS.on;
  camS.loading = true; const say2 = t => { if (statusEl) statusEl.textContent = t; };
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('이 브라우저에서는 카메라를 쓸 수 없어요');
    say2('카메라 권한을 허용해 주세요…');
    const size = { width: { ideal: 640 }, height: { ideal: 480 } };
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { ...size, facingMode: { exact: 'environment' } }, audio: false }); }
    catch (e) {
      if (e.name === 'NotAllowedError') throw e;
      stream = await navigator.mediaDevices.getUserMedia({ video: { ...size, facingMode: 'environment' }, audio: false });
    }
    const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.setAttribute('playsinline', '');
    v.srcObject = stream; await v.play(); camS.video = v; camS.on = true;
    loadHandModel(say2);
  } catch (e) {
    camS.err = e.name === 'NotAllowedError' ? '카메라 권한이 막혀 있어요 (주소창 자물쇠에서 허용)' : (e.message || '카메라를 켜지 못했어요');
    say2(`⚠️ ${camS.err} — 시선으로 바라보면 키를 누를 수 있어요`);
  } finally { camS.loading = false; }
  return camS.on;
}
async function loadHandModel(say2) {
  try {
    say2('손 인식 모델 불러오는 중… (처음엔 10~20초)');
    const Vn = await import(MP + '/vision_bundle.mjs');
    const files = await Vn.FilesetResolver.forVisionTasks(MP + '/wasm');
    for (const delegate of ['GPU', 'CPU']) {
      try { camS.model = await Vn.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: HAND_URL, delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5 }); break; }
      catch (err) { if (delegate === 'CPU') throw err; }
    }
    say2('✅ 뒷카메라 손 인식 준비 완료!');
  } catch (e) { camS.err = '손 인식 모델을 불러오지 못했어요'; say2(`⚠️ ${camS.err} — 시선으로 바라보면 키를 누를 수 있어요`); }
}
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function trackHand() {
  const v = camS.video; if (!camS.model || !v || v.readyState < 2) return;
  const now = performance.now(); if (now - camS.lastRun < 45 || v.currentTime === camS.lastVT) return;
  camS.lastRun = now; camS.lastVT = v.currentTime;
  let res; try { res = camS.model.detectForVideo(v, now); } catch (e) { return; }
  const hands = (res && res.landmarks) || []; if (!hands.length) return;
  // 이전 커서와 가장 가까운 손 사용(두 손이 보여도 흔들리지 않게)
  let best = hands[0];
  if (KB.hand && hands.length > 1) { let bd = 9; for (const lm of hands) { const p = { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 }; const d = Math.hypot(p.x - KB.rawX, p.y - KB.rawY); if (d < bd) { bd = d; best = lm; } } }
  const lm = best;
  const px = (lm[4].x + lm[8].x) / 2, py = (lm[4].y + lm[8].y) / 2; KB.rawX = px; KB.rawY = py;
  // 화면 가운데 76%·위아래 60% 범위를 키보드 전체에 대응 (뒷카메라라 좌우 반전 없음)
  const u = clamp((px - 0.12) / 0.76, 0, 1), vv = clamp((py - 0.28) / 0.6, 0, 1);
  if (!KB.hand) KB.hand = { x: u, y: vv };
  const k = KB.pinch ? 0.25 : 0.55; KB.hand.x += (u - KB.hand.x) * k; KB.hand.y += (vv - KB.hand.y) * k;
  KB.handSeen = now; KB.dirty = true;
  const palm = dist2(lm[0], lm[9]) || 0.1, ratio = dist2(lm[4], lm[8]) / palm;
  if (!KB.pinch && ratio < 0.3) { KB.pinch = true; pressKey(keyAt(KB.hand.x, KB.hand.y)); }
  else if (KB.pinch && ratio > 0.45) KB.pinch = false;
}

// ---------- 움직임 감지 (제자리걸음 = 걷기, 폴짝 = 점프) ----------
// 위아래 흔들림(중력 방향 성분)만 골라내고, 사람마다 다른 걸음 세기에 맞춰 기준을 자동 조절
const STEP_MIN = { low: 1.1, mid: 0.55, high: 0.3 };   // 최소 기준(m/s²)
const stepS = { gv: V(0, 9.8, 0), v: 0, amp: 0.6, above: false, lastStep: 0, walkT: 0, cadence: 1.6, lowT: 0, lastJump: 0, lastEv: 0, told: false, count: 0, events: 0, meter: 0 };
function stepsActive() { return opts.steps && inGame(); }
const _acc = V(), _lin = V();
addEventListener('devicemotion', e => {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const now = performance.now(); const dtm = Math.min(100, now - (stepS.lastEv || now)); stepS.lastEv = now; stepS.events++;
  _acc.set(a.x, a.y, a.z);
  const m = _acc.length();
  // 중력 방향 추정: 처음엔 바로 잡고, 휴대폰 방향이 크게 바뀌면(고글 착용·고개 숙임) 빨리 따라감
  if (!stepS.gInit) { stepS.gv.copy(_acc); stepS.gInit = true; }
  else stepS.gv.lerp(_acc, _acc.angleTo(stepS.gv) > 0.35 ? 0.25 : 0.015);
  const gdir = stepS.gv.clone().normalize();
  const lin = e.acceleration && e.acceleration.x != null ? _lin.set(e.acceleration.x, e.acceleration.y, e.acceleration.z) : _lin.copy(_acc).sub(stepS.gv);
  const vert = lin.dot(gdir);                         // 위아래 흔들림
  stepS.v += (vert - stepS.v) * 0.45;                 // 잔떨림 제거
  stepS.amp = clamp(Math.max(stepS.amp * Math.pow(0.8, dtm / 1000), Math.abs(stepS.v)), 0.3, 3);
  stepS.meter = Math.max(stepS.meter * 0.9, Math.abs(stepS.v));
  const menuTest = G.state === 'menu' || G.paused;
  if (!stepsActive() && !menuTest) return;
  const thr = Math.max(STEP_MIN[opts.stepSens] || 0.55, stepS.amp * 0.3);
  if (!stepS.above && stepS.v > thr && now - stepS.lastStep > 240) {
    stepS.above = true; const gapMs = now - stepS.lastStep; stepS.lastStep = now; stepS.count++;
    stepS.cadence = gapMs < 1600 ? 1000 / gapMs : 1.6;
    if (!menuTest) { stepS.walkT = 1.0; if (!stepS.told) { stepS.told = true; msg('👣 걸음 인식! 제자리걸음으로 앞으로 가요'); } }
  }
  if (stepS.above && stepS.v < thr * 0.15) stepS.above = false;
  // 몸이 붕 뜨면(자유낙하) 점프
  if (!menuTest) {
    if (m < 4) { stepS.lowT += dtm; if (stepS.lowT > 50 && now - stepS.lastJump > 700) { stepS.lastJump = now; input.wantJump = true; } }
    else stepS.lowT = 0;
  }
});
// 메뉴의 '움직임 테스트' 표시
setInterval(() => {
  const out = $('stepOut'); if (!out || (G.state !== 'menu' && !G.paused)) return;
  if (!stepS.events) { out.textContent = '움직임 센서 신호가 아직 없어요 — 아래 버튼을 눌러 주세요 (아이폰은 권한 허용 필요)'; return; }
  const bar = '▮'.repeat(Math.min(12, Math.round(stepS.meter * 4))).padEnd(12, '▯');
  out.textContent = `흔들림 ${bar}  ·  인식된 걸음 ${stepS.count}걸음`;
}, 150);

// ---------- 음성 인식 ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const voice = { ok: !!SR, rec: null, listening: false, heard: '', want: false };
function startListen() {
  if (!SR || voice.listening) return;
  voice.want = true;
  try {
    const rec = new SR(); voice.rec = rec;
    rec.lang = 'ko-KR'; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false;
    rec.onstart = () => { voice.listening = true; lastListenAt = performance.now(); hudDirty = true; };
    rec.onresult = e => {
      const r = e.results[e.results.length - 1]; voice.heard = r[0].transcript.trim(); hudDirty = true;
      if (r.isFinal) { const alts = []; for (let i = 0; i < r.length; i++) alts.push(r[i].transcript); onSpoken(alts); }
    };
    rec.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { voice.ok = false; voice.want = false; } };
    rec.onend = () => { voice.listening = false; lastListenAt = performance.now(); hudDirty = true; if (voice.want && G.phase === 'writing' && G.writer === player) setTimeout(startListen, 150); };
    rec.start();
  } catch (e) { voice.listening = false; }
}
function stopListen() { voice.want = false; try { voice.rec && voice.rec.abort(); } catch (e) { } voice.listening = false; }
function onSpoken(alts) {
  if (!(G.state === 'playing' && G.phase === 'writing' && G.writer === player)) return;
  for (const a of alts) { const m = matchIn(a, META); if (m) { submitMeta(m.k); return; } }
  // 사전 단어와 정확히 같으면 바로, 아니면 AI 분석기로 (예: '핵폭탄'은 폭탄이 아니라 초대형 폭발)
  for (const a of alts) { const w = WORDS.find(q => q.a.some(x => norm(x) === norm(a))); if (w) { submitWord(w, a); return; } }
  const text = (alts[0] || '').trim().replace(/\s+/g, ' ').slice(0, 12);
  if (text) submitWord(null, text);
}
function submitMeta(k) {
  if (!(G.phase === 'writing' && G.writer === player)) return;
  if ((save.items[k] || 0) <= 0) { msg(`${k === 'undo' ? '되돌리기' : '두 배'} 아이템이 없어요 (메뉴에서 구매)`); return; }
  save.items[k]--; persist();
  if (k === 'double') { G.doubleNext = true; banner('✖️2 두 배 준비!', '이제 단어를 쓰거나 말하세요', '#9be7ff', 2); KB.dirty = true; voice.heard = ''; return; }
  undoLast(); finishTurn();
}
function submitWord(w, text) {
  if (!(G.phase === 'writing' && G.writer === player)) return;
  applyWord(player, w, w ? w.n : text, G.doubleNext ? 2 : 1); G.doubleNext = false; finishTurn();
}

// ---------- 게임 진행 ----------
const FRENZY = 10;
const G = { sinceMine: 1, state: 'menu', round: 0, turn: 0, phase: 'idle', phaseT: 0, writer: null, result: null, paused: false, doubleNext: false, roundT: 0, myTurns: 0 };
function clearAll() {
  for (const e of [...events]) endEvent(e);
  for (const e of ents) removeEnt(e); ents = [];
  for (const f of fxList) f.dispose(); fxList.length = 0;
  closeKeyboard(); resetEnv();
}
function setupChars() {
  for (const c of chars) if (c.mesh) { scene.remove(c.mesh); }
  chars = [player];
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  for (let i = 0; i < opts.bots; i++) chars.push(makeChar(names[i % names.length], false, i));
}
function spawnAll() {
  const n = chars.length;
  chars.forEach((c, i) => {
    let p; let tries = 0;
    do { const a = i / n * TAU + rand(-0.3, 0.3), r = rand(6, 17); p = V(Math.cos(a) * r, 0, Math.sin(a) * r); tries++; } while (groundY(p.x, p.z, 100, 0.8) > 0.01 && tries < 40);
    c.pos.copy(p); c.vel.set(0, 0, 0); c.rank = 0; c.surviveT = 0; c.hp = 100; c.alive = true; c.invul = 0; c.deadT = 0; c.onGround = true; c.dmgCause = '';
    c.yaw = Math.atan2(p.x, p.z);
    if (c.mesh) { c.mesh.visible = true; c.mesh.rotation.set(0, c.yaw, 0); c.mesh.traverse(o => { if (o.material && o.material.opacity !== undefined && !o.isSprite) { o.material.transparent = false; o.material.opacity = 1; } }); }
  });
}
function startRound() {
  clearAll(); G.round++; G.turn = 0; G.roundT = 0; G.myTurns = 0; G.doubleNext = false;
  spawnAll(); waterY = SEA_BASE;
  G.state = 'playing'; G.phase = 'gap'; G.phaseT = 4; G.writer = null; G.result = null; G.sinceMine = 1;
  recenter(player.yaw);
  banner(`${G.round}라운드`, '단어 차례가 돌아가요. 끝까지 살아남으세요!', '#ffc83d', 3.2);
}
function nextTurn() {
  G.turn++;
  const alive = aliveChars();
  let w = pick(alive);
  // 내 차례가 너무 오래 안 오지 않게: 살아있는 인원만큼 지나면 내 차례
  if (player.alive && G.sinceMine >= Math.min(4, alive.length)) w = player;
  G.sinceMine = w === player ? 0 : G.sinceMine + 1;
  if (G.turn === FRENZY) banner('🔥 폭주 시작!', '이제부터 모든 단어가 두 배로 세져요', '#ff5a4e', 2.5);
  G.writer = w; G.phase = 'announce'; G.phaseT = 1.6;
  if (w === player) { G.myTurns++; banner('내 차례!', '허공 키보드에 쓰거나 단어를 외치세요', '#ffc83d', 1.8); sfx.myTurn(); try { navigator.vibrate && navigator.vibrate([60, 60, 60]); } catch (e) { } }
  else { banner(`${w.name}의 차례`, '', '#ffffff', 1.6); sfx.turn(); }
}
function beginWriting() {
  G.phase = 'writing';
  if (G.writer === player) {
    G.phaseT = 25; voice.heard = ''; openKeyboard(); if (window.speechSynthesis) speechSynthesis.cancel();
    if (voice.ok) startListen();
    if (opts.mode === 'screen') { $('typebox').classList.remove('hidden'); }
  } else G.phaseT = rand(1.4, 3.2);
  hudDirty = true;
}
function botPick() {
  const tot = WORDS.reduce((s, w) => s + (w.botW ?? 1), 0); let r = Math.random() * tot;
  for (const w of WORDS) { r -= (w.botW ?? 1); if (r <= 0) return w; }
  return WORDS[0];
}
function finishTurn() {
  stopListen(); closeKeyboard(); $('typebox').classList.add('hidden'); $('typeIn').blur();
  G.phase = 'gap'; G.phaseT = player.alive ? Math.max(4.5, 9 - G.turn * 0.3) : 3; hudDirty = true;
}
function writingTimeout() {
  if (G.writer === player) { const w = pick(WORDS); msg('시간 초과! 무작위 단어'); applyWord(player, w, w.n, G.doubleNext ? 2 : 1); G.doubleNext = false; }
  else if (G.writer.alive || true) {
    if (Math.random() < 0.3) { const odd = pick(['고양이 떼', '피자비', '선생님', '거대한 감자', '유니콘', '로봇', '펭귄', '햄버거', '코끼리', '버스', '미사일', '냉장고', '방귀', '불', '모기', '경찰차', '닌자', '거대한 닭', '수박폭탄', '핵폭탄', '무지개', '외계인', '기차', '피아노']); applyWord(G.writer, null, odd, G.turn >= FRENZY ? 2 : 1); }
    else applyWord(G.writer, botPick(), null, G.turn >= FRENZY ? 2 : 1);
  }
  finishTurn();
}
function endRound() {
  stopListen(); closeKeyboard(); $('typebox').classList.add('hidden');
  const survivors = aliveChars();
  const win = player.alive;
  const solo = win;
  const rank = win ? 1 : (player.rank || chars.length);
  let coins = Math.min(80, Math.floor((player.surviveT || G.roundT) * 0.8)) + Math.max(0, (chars.length - rank) * 10);
  if (win) coins += 100;
  save.cash += coins; if (win) save.wins++; persist(); refreshMenu();
  if (coins > 0) sfx.coin();
  G.result = {
    win, title: win ? '🏆 최후의 생존자!' : survivors[0] ? `👑 ${survivors[0].name} 우승` : '💀 전멸…',
    lines: [win ? `${chars.length}명 중 끝까지 살아남았어요` : `${rank}등 · ${player.dmgCause || '재앙'} 때문에 탈락`, `+${coins} 코인 (총 ${save.cash})`, `단어 ${G.turn}개를 버텼어요`],
  };
  G.state = 'result'; G.phase = 'result'; G.phaseT = 8; hudDirty = true;
  say(G.result.title.replace(/[^\p{L}\p{N}\s!…]/gu, ''));
}

// ---------- AI ----------
function botThink(b, dt) {
  b.think -= dt;
  const steer = V();
  const highNeed = env.lava > 0 || env.water > 0.2 || (waterY > 0.1);
  if (highNeed) {
    let best = null, bd = 1e9;
    for (const h of highSpots) { if (h.y < env.water + 0.3 && env.lava === 0) continue; const d = Math.hypot(h.x - b.pos.x, h.z - b.pos.z) + (h === highSpots[0] ? 6 : 0); if (d < bd) { bd = d; best = h; } }
    if (best) b.target = best;
  } else if (b.think <= 0 || !b.target || Math.hypot(b.target.x - b.pos.x, b.target.z - b.pos.z) < 1.2) {
    b.think = rand(2, 5); b.target = Math.random() < 0.25 ? pick(highSpots.slice(1)) : randIslandPoint(R - 6);
  }
  if (b.target) {
    const d = V(b.target.x - b.pos.x, 0, b.target.z - b.pos.z); const l = d.length();
    if (l > 0.6) steer.addScaledVector(d, 1 / l);
    // 탑은 계단 쪽으로 돌아서 올라가기
    if (b.target === highSpots[0] && b.pos.y < 4.5) { const ds = V(11.9 - b.pos.x, 0, -b.pos.z); if (b.pos.x < 1.8 || Math.abs(b.pos.z) > 0.75) steer.set(0, 0, 0).addScaledVector(ds, 1 / (ds.length() || 1)); else steer.set(-1, 0, 0); }
  }
  // 위험 회피
  const sense = 2 + b.skill * 5;
  for (const e of ents) {
    if (!e.dangerPos) continue;
    const dx = b.pos.x - e.dangerPos.x, dz = b.pos.z - e.dangerPos.z, d = Math.hypot(dx, dz);
    const R0 = (e.dangerR || 3) + sense * 0.5;
    if (d < R0 && d > 0.01) { const f = (1 - d / R0) * 3 * (0.5 + b.skill); steer.x += dx / d * f; steer.z += dz / d * f; }
    if (e.boulderDir && d < 9) { const side = Math.sign(dx * e.boulderDir.z - dz * e.boulderDir.x) || 1; steer.x += e.boulderDir.z * side * 2 * b.skill; steer.z += -e.boulderDir.x * side * 2 * b.skill; }
    if (e.laser && b.onGround && b.laserJ <= 0) {
      const L = e.laser, ax = b.pos.x - L.base.x, az = b.pos.z - L.base.z, ab = Math.atan2(az, ax);
      let diff = (ab - L.ang) * Math.sign(L.w); diff = ((diff % TAU) + TAU) % TAU;
      const tt = diff / Math.abs(L.w);
      if (tt < 0.28 && b.pos.y < L.y + 0.1) { b.laserJ = 0.8; if (Math.random() < 0.35 + b.skill * 0.6) b.jump = true; }
    }
  }
  b.laserJ -= dt;
  // 바람 거스르기, 가장자리 피하기
  if (env.wind.lengthSq() > 0) steer.addScaledVector(env.wind, -0.15 * b.skill);
  const rr2 = Math.hypot(b.pos.x, b.pos.z); if (rr2 > R - 4) { steer.x -= b.pos.x / rr2 * 2; steer.z -= b.pos.z / rr2 * 2; }
  if (b.sideT > 0) { b.sideT -= dt; steer.set(-steer.z * b.side, 0, steer.x * b.side).add(steer.clone().multiplyScalar(0.3)); }
  const l = steer.length(); if (l > 0.05) b.move.copy(steer.multiplyScalar(1 / Math.max(1, l))); else b.move.set(0, 0, 0);
  // 막힘 감지 → 옆으로 돌기 + 점프
  b.stuckT += dt;
  if (b.stuckT > 0.8) { const moved = Math.hypot(b.pos.x - b.lastPos.x, b.pos.z - b.lastPos.z); if (moved < 0.4 && b.move.lengthSq() > 0.1) { b.sideT = 0.7; b.side = Math.random() < 0.5 ? 1 : -1; if (b.onGround) b.jump = true; } b.stuckT = 0; b.lastPos.copy(b.pos); }
  if (b.blocked && b.onGround && Math.random() < dt * 3) b.jump = true;
  if (env.lowGrav && Math.random() < dt * 0.3) b.jump = true;
}

// ---------- 입력 ----------
const input = { keys: new Set(), joy: V(), holdWalk: false, lookYaw: 0, lookPitch: 0, wantJump: false, gp: V(), gpTurn: 0 };
let devQ = new THREE.Quaternion(), rawQ = new THREE.Quaternion(), lastOrient = null, hasGyro = false, gyroSeen = 0, yawOffset = 0;
const zee = V(0, 0, 1), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), eul = new THREE.Euler();
window.addEventListener('deviceorientation', e => {
  if (e.alpha == null && e.beta == null) return;
  const D = THREE.MathUtils.DEG2RAD; const orient = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * D;
  eul.set((e.beta || 0) * D, (e.alpha || 0) * D, -(e.gamma || 0) * D, 'YXZ');
  rawQ.setFromEuler(eul); rawQ.multiply(q1); rawQ.multiply(q0.setFromAxisAngle(zee, -orient));
  // 화면 방향이 바뀐 순간(가로↔세로, 가로 뒤집기) 시야가 홱 돌지 않게 바라보던 방향을 유지
  if (lastOrient !== null && orient !== lastOrient && hasGyro) { const keep = headYaw(); devQ.copy(rawQ); yawOffset = keep - devYaw(); }
  else if (!hasGyro || devQ.angleTo(rawQ) > 0.5) devQ.copy(rawQ);
  else devQ.slerp(rawQ, 0.6);   // 손떨림 줄이기
  lastOrient = orient;
  hasGyro = true; gyroSeen = performance.now();
});
const qYaw = new THREE.Quaternion(), Y = V(0, 1, 0);
function useGyro() { return opts.mode === 'vr' && hasGyro && performance.now() - gyroSeen < 1500; }
function devYaw() { return yawOfQ(devQ); }
function recenter(target) { if (useGyro()) yawOffset = target - devYaw(); else { input.lookYaw = target; input.lookPitch = 0; } }
function yawOfQ(q) {
  // 위·아래를 거의 수직으로 볼 때도 방향이 튀지 않게: 앞 벡터가 수직이면 위쪽 벡터로 방향을 잡음
  const f = V(0, 0, -1).applyQuaternion(q);
  if (Math.hypot(f.x, f.z) < 0.35) { const u = V(0, 1, 0).applyQuaternion(q); if (f.y < 0) f.copy(u); else f.copy(u).negate(); }
  return Math.atan2(-f.x, -f.z);
}
function headYaw() { return yawOfQ(cam.quaternion); }
function updateHead() {
  if (useGyro()) { yawOffset += input.gpTurn; qYaw.setFromAxisAngle(Y, yawOffset); cam.quaternion.copy(qYaw).multiply(devQ); }
  else { input.lookYaw += input.gpTurn; cam.quaternion.setFromEuler(new THREE.Euler(input.lookPitch, input.lookYaw, 0, 'YXZ')); }
  input.gpTurn = 0;
}

addEventListener('keydown', e => {
  if (document.activeElement === $('typeIn')) return;
  input.keys.add(e.code);
  if (e.code === 'Space') { input.wantJump = true; e.preventDefault(); }
  if (e.code === 'Enter' && G.phase === 'writing' && G.writer === player) { $('typebox').classList.remove('hidden'); $('typeIn').focus(); e.preventDefault(); }
  if (e.code === 'Escape' && G.state !== 'menu') openMenu();
});
addEventListener('keyup', e => input.keys.delete(e.code));

// 터치·마우스
let lastTaps = [], pointers = new Map();
function inGame() { return (G.state === 'playing' || G.state === 'result') && !G.paused; }
canvas.addEventListener('pointerdown', e => {
  if (!inGame()) return;
  au() && actx.state === 'suspended' && actx.resume();
  const p = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), type: 'look' };
  if (opts.mode === 'vr') {
    p.type = 'vr'; input.holdWalk = true;
    const now = performance.now(); lastTaps = lastTaps.filter(t => now - t < 650); lastTaps.push(now);
    if (lastTaps.length >= 3) { recenter(headYaw()); lastTaps = []; msg('정면을 다시 맞췄어요'); }
    else if (lastTaps.length === 2 && now - lastTaps[0] < 350) input.wantJump = true;
  } else if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45) {
    p.type = 'joy'; const j = $('joy'); j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; j.classList.remove('hidden');
  }
  pointers.set(e.pointerId, p);
  try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
});
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (p.type === 'look' || (p.type === 'vr' && !useGyro())) {
    if (p.type === 'vr') input.holdWalk = Math.hypot(p.x - p.sx, p.y - p.sy) < 12;
    input.lookYaw -= dx * 0.005; input.lookPitch = clamp(input.lookPitch - dy * 0.005, -1.3, 1.3);
  } else if (p.type === 'joy') {
    const jx = clamp((p.x - p.sx) / 50, -1, 1), jy = clamp((p.y - p.sy) / 50, -1, 1);
    input.joy.set(jx, 0, jy); $('joy').firstElementChild.style.transform = `translate(${jx * 34}px,${jy * 34}px)`;
  }
});
function endPointer(e) {
  const p = pointers.get(e.pointerId); if (!p) return; pointers.delete(e.pointerId);
  if (p.type === 'vr') input.holdWalk = [...pointers.values()].some(q => q.type === 'vr');
  if (p.type === 'joy') { input.joy.set(0, 0, 0); $('joy').classList.add('hidden'); $('joy').firstElementChild.style.transform = ''; }
  if (p.type === 'look' && Math.hypot(p.x - p.sx, p.y - p.sy) < 10 && performance.now() - p.t < 400) {
    kbTapAt(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  }
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
$('bJump').addEventListener('pointerdown', e => { e.preventDefault(); input.wantJump = true; });
$('typebox').addEventListener('submit', e => {
  e.preventDefault(); const v = $('typeIn').value.trim(); $('typeIn').value = '';
  if (!v || !(G.phase === 'writing' && G.writer === player)) return;
  onSpoken([v]);
});

function pollGamepad() {
  const gps = navigator.getGamepads ? navigator.getGamepads() : []; let gp = null;
  for (const g of gps) if (g && g.connected) { gp = g; break; }
  input.gp.set(0, 0, 0); if (!gp) return;
  const dz = v => Math.abs(v) < 0.18 ? 0 : v;
  input.gp.set(dz(gp.axes[0] || 0), 0, dz(gp.axes[1] || 0));
  input.gpTurn = -dz(gp.axes[2] || 0) * 0.04;
  const b = gp.buttons; const a = b[0] && b[0].pressed;
  if (a && !pollGamepad.a) input.wantJump = true; pollGamepad.a = a;
  // 십자키도 이동
  if (b[12] && b[12].pressed) input.gp.z = -1; if (b[13] && b[13].pressed) input.gp.z = 1;
  if (b[14] && b[14].pressed) input.gp.x = -1; if (b[15] && b[15].pressed) input.gp.x = 1;
}

function playerControl(dt) {
  const yaw = headYaw();
  const fwd = V(-Math.sin(yaw), 0, -Math.cos(yaw)), right = V(Math.cos(yaw), 0, -Math.sin(yaw));
  let mx = 0, mz = 0;
  const k = input.keys;
  if (k.has('KeyW') || k.has('ArrowUp')) mz += 1; if (k.has('KeyS') || k.has('ArrowDown')) mz -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) mx += 1; if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
  mx += input.joy.x + input.gp.x; mz += -input.joy.z - input.gp.z;
  if (input.holdWalk && opts.mode === 'vr') mz += 1;
  if (stepS.walkT > 0) { stepS.walkT -= dt; mz += clamp(stepS.cadence / 1.8, 0.7, 1); }
  if (stepsActive() && G.roundT > 3 && !stepS.events && !stepS.warned) { stepS.warned = true; msg('⚠️ 이 기기에서 움직임 센서를 못 읽어요 · 화면을 누르고 있으면 걸어요'); }
  const mv = V().addScaledVector(fwd, mz).addScaledVector(right, mx); if (mv.length() > 1) mv.normalize();
  if (player.alive) {
    player.move.copy(mv);
    if (input.wantJump) player.jump = true;
  } else {
    // 유령: 보는 방향(위아래 포함)으로 날아다니기
    const look = V(0, 0, -1).applyQuaternion(cam.quaternion);
    const fly = V().addScaledVector(look, mz).addScaledVector(right, mx);
    player.pos.addScaledVector(fly, 7 * dt); player.pos.y = clamp(player.pos.y, 0.3, 30);
    if (input.wantJump) player.pos.y += 1.5;
  }
  input.wantJump = false;
}

// ---------- 메인 루프 ----------
let lastT = performance.now(), flashSky = 0, orbitA = 0;
const tmpCol = new THREE.Color();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  pollGamepad();
  const running = G.state !== 'menu' && !G.paused;
  if (running) step(dt);
  else if (G.state === 'menu') { orbitA += dt * 0.08; cam.position.set(Math.sin(orbitA) * 36, 16, Math.cos(orbitA) * 36); cam.lookAt(0, 1, 0); }
  // 물·환경 연출
  const tw = env.water;
  waterY += clamp(tw - waterY, -0.6 * dt, 0.45 * dt);
  sea.position.y = waterY + Math.sin(now / 900) * 0.04; seaFoam.position.y = sea.position.y + 0.02; seaFoam.visible = waterY < 0;
  const lavaOn = env.lava === 2 ? 1 : env.lava === 1 ? (Math.sin(now / 90) > 0 ? 0.5 : 0) : 0;
  MAT.grass.color.setHex(env.ice ? 0xd8f0ff : 0x7cc85a); MAT.sand.color.setHex(env.ice ? 0xeaf6ff : 0xf0d698);
  MAT.grass.emissive.setHex(0xff3300).multiplyScalar(lavaOn); MAT.sand.emissive.setHex(0xff4400).multiplyScalar(lavaOn * 0.9);
  if (lavaOn === 1) MAT.grass.color.setHex(0x5a1a0a);
  const dark = env.dark; flashSky = Math.max(0, flashSky - dt * 4);
  tmpCol.copy(SKY).lerp(SKY_DARK, dark); if (flashSky > 0) tmpCol.lerp(new THREE.Color(0xffffff), flashSky * 0.7);
  scene.background.copy(tmpCol); scene.fog.color.copy(tmpCol);
  scene.fog.near = 45 - 41 * dark; scene.fog.far = 170 - 150 * dark;
  hemi.intensity = 2.2 - 1.9 * dark + flashSky * 2; sun.intensity = 2.4 - 2.3 * dark;
  render();
}
function step(dt) {
  if (G.state === 'playing') G.roundT += dt;
  // 환경 플래그는 매 프레임 이벤트가 다시 켬
  resetEnv();
  for (const ev of [...events]) { ev.t += dt; ev.update.call(ev, dt); if (ev.t >= ev.dur) endEvent(ev); }
  ents = ents.filter(e => { if (e.dead) return false; const ok = e.update(dt); if (!ok) { removeEnt(e); return false; } return true; });
  for (let i = fxList.length - 1; i >= 0; i--) { const f = fxList[i]; f.t += dt; f.upd(Math.min(1, f.t / f.d)); if (f.t >= f.d) { f.dispose(); fxList.splice(i, 1); } }

  updateHead();
  playerControl(dt);
  for (const c of chars) {
    c.invul = Math.max(0, c.invul - dt);
    if (!c.alive) {
      if (c.mesh) { c.deadT += dt; c.mesh.rotation.x = Math.max(-Math.PI / 2, -c.deadT * 4); if (c.deadT > 2.5) c.mesh.visible = false; }
      continue;
    }
    if (!c.isPlayer && G.state === 'playing') botThink(c, dt);
    if (G.state === 'result') c.move.set(0, 0, 0);
    stepBody(c, dt);
    // 환경 피해
    if (env.lava === 2 && c.onGround && c.pos.y < 0.2 && Math.hypot(c.pos.x, c.pos.z) < R + 1) hurt(c, 26 * dt, '용암', c.onGround && Math.random() < dt * 2 ? V(0, 3, 0) : null);
    if (waterY - c.pos.y > 1.25) hurt(c, 15 * dt, waterY > 0 ? '물에 잠김' : '바다');
    if (c.mesh) {
      c.mesh.position.copy(c.pos);
      const sp = Math.hypot(c.vel.x, c.vel.z);
      if (sp > 0.3) { const want = Math.atan2(-c.vel.x, -c.vel.z); let d = ((want - c.mesh.rotation.y + Math.PI * 3) % TAU) - Math.PI; c.mesh.rotation.y += d * Math.min(1, dt * 10); }
      c.mesh.userData.body.position.y = 0.68 + (c.onGround ? Math.abs(Math.sin(G.roundT * 12 + c.pos.x)) * 0.06 * Math.min(1, sp / 3) : 0);
      c.mesh.userData.body.material.emissive && c.mesh.userData.body.material.emissive.setHex(c.invul > 0 ? 0x224466 : 0x000000);
    }
  }
  // 카메라
  const shake = env.shake * (opts.mode === 'vr' ? 0.25 : 1);
  cam.position.set(player.pos.x + rand(-1, 1) * shake * 0.08, player.pos.y + EYE + rand(-1, 1) * shake * 0.08, player.pos.z);
  updateKeyboard(dt);
  ret.visible = opts.mode === 'vr' || KB.open || !!document.pointerLockElement;
  // 단계 진행
  if (G.state === 'playing') {
    G.phaseT -= dt;
    if (G.phase === 'gap' && G.phaseT <= 0) nextTurn();
    else if (G.phase === 'announce' && G.phaseT <= 0) beginWriting();
    else if (G.phase === 'writing') { if (G.writer !== player && !G.writer.alive && G.phaseT > 0.5) G.phaseT = 0.5; if (G.phaseT <= 0) writingTimeout(); }
    if (G.state === 'playing') {
      const alive = aliveChars().length;
      if (alive === 0 || (alive === 1 && chars.length > 1)) { G.phaseT = 0; endRound(); }
    }
    if (Math.floor(G.phaseT * 4) !== Math.floor((G.phaseT + dt) * 4)) hudDirty = true;
  } else if (G.state === 'result') {
    G.phaseT -= dt; if (Math.floor(G.phaseT) !== Math.floor(G.phaseT + dt)) hudDirty = true;
    if (G.phaseT <= 0) startRound();
  }
  // HUD
  hurtFlash = Math.max(0, hurtFlash - dt * 1.6); vig.material.opacity = Math.max(hurtFlash, player.alive && player.hp < 30 ? 0.25 + Math.sin(performance.now() / 250) * 0.1 : 0);
  if (bannerS) { bannerS.t -= dt; if (bannerS.t <= 0) bannerS = null; hudDirty = true; }
  msgs = msgs.filter(m => (m.t -= dt) > 0); if (msgs.length) hudDirty = true;
  hudT -= dt; if (hudT <= 0) { hudT = 0.1; hudDirty = true; }
  if (hudDirty) drawHUD();
}

// ---------- 렌더 ----------
const size = { w: 1, h: 1 };
function resize() {
  size.w = innerWidth; size.h = innerHeight;
  renderer.setSize(size.w, size.h, false);
  const vr = isVR();
  cam.fov = vr ? 88 : 75; cam.aspect = size.w / size.h; cam.updateProjectionMatrix();
  // HUD 크기: 고글은 가운데에 모아서, 화면 모드는 꽉 차게
  const eyeAsp = vr ? (size.w / 2) / size.h : size.w / size.h;
  const vh = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), vw = vh * eyeAsp;
  const w = vr ? Math.min(1.25, vw * 0.7) : Math.min(vw * 0.94, vh * 0.94 * 1024 / 576);
  hud.scale.set(w, w, 1);
  $('rotate').classList.toggle('hidden', !(vr && size.h > size.w));
  $('vrline').classList.toggle('hidden', !vr);
}
// 화면을 돌리면 브라우저마다 크기가 늦게 바뀌어 화면이 찌그러지던 문제 → 여러 번 다시 맞춤
function resizeSoon() { resize(); for (const t of [100, 300, 700]) setTimeout(resize, t); }
addEventListener('resize', resizeSoon);
addEventListener('orientationchange', resizeSoon);
if (screen.orientation) screen.orientation.addEventListener('change', resizeSoon);
if (window.visualViewport) visualViewport.addEventListener('resize', resizeSoon);
function isVR() { return opts.mode === 'vr' && G.state !== 'menu' && !G.paused; }
function render() {
  const vr = isVR();
  hud.visible = vig.visible = G.state !== 'menu';
  if (G.state === 'menu') ret.visible = false;
  if (vr) {
    scene.updateMatrixWorld(); stereo.update(cam);
    const w = size.w / 2, h = size.h;
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, w, h); renderer.setViewport(0, 0, w, h); renderer.render(scene, stereo.cameraL);
    renderer.setScissor(w, 0, w, h); renderer.setViewport(w, 0, w, h); renderer.render(scene, stereo.cameraR);
    renderer.setScissorTest(false);
  } else {
    renderer.setViewport(0, 0, size.w, size.h); renderer.render(scene, cam);
  }
}

// ---------- 메뉴 ----------
function refreshMenu() {
  $('cash').textContent = save.cash;
  $('nUndo').textContent = save.items.undo; $('nDouble').textContent = save.items.double;
  $('buyUndo').disabled = save.cash < 150; $('buyDouble').disabled = save.cash < 100;
  const n = WORDS.filter(w => save.found[w.k]).length; $('dexN').textContent = n; $('dexT').textContent = WORDS.length;
  $('dex').innerHTML = WORDS.map(w => save.found[w.k] ? `<span><i>${w.e}</i>${w.n}</span>` : `<span class="no"><i>❔</i>???</span>`).join('');
}
$('buyUndo').onclick = () => { if (save.cash >= 150) { save.cash -= 150; save.items.undo++; persist(); refreshMenu(); } };
$('buyDouble').onclick = () => { if (save.cash >= 100) { save.cash -= 100; save.items.double++; persist(); refreshMenu(); } };
$('bMic').onclick = () => {
  if (!SR) { $('micOut').textContent = '이 브라우저는 음성 인식이 안 돼요 — 카드로 고르면 됩니다 (안드로이드 Chrome 추천)'; return; }
  $('micOut').textContent = '말해 보세요… (예: "운석")';
  try {
    const rec = new SR(); rec.lang = 'ko-KR'; rec.interimResults = false; rec.maxAlternatives = 3;
    rec.onresult = e => { const r = e.results[0]; const alts = []; for (let i = 0; i < r.length; i++) alts.push(r[i].transcript); const w = matchIn(alts[0], WORDS) || alts.map(a => matchIn(a, WORDS)).find(Boolean); $('micOut').textContent = w ? `"${alts[0]}" → ${w.e} ${w.n} 인식 성공!` : `"${alts[0]}" → 모르는 단어라 그 이름의 생물이 나와요`; voice.ok = true; };
    rec.onerror = e => { $('micOut').textContent = e.error === 'not-allowed' ? '마이크 권한이 막혀 있어요 — 주소창 왼쪽 자물쇠에서 허용해 주세요' : `못 들었어요 (${e.error}) — 다시 눌러 보세요`; };
    rec.start();
  } catch (e) { $('micOut').textContent = '음성 인식을 시작하지 못했어요'; }
};
function readOpts() {
  opts.mode = document.querySelector('input[name=mode]:checked').value;
  opts.bots = +$('bots').value; opts.tts = $('tts').checked;
  opts.cam = $('useCam').checked; opts.steps = $('useSteps').checked; opts.stepSens = $('stepSens').value;
}
async function enterPlay() {
  const a = au(); if (a && a.state === 'suspended') a.resume();
  // 카메라 권한 창은 전체 화면 전에 띄움 (모델은 뒤에서 계속 불러옴)
  if (opts.cam && !camS.on && !camS.loading) await startCamera($('camOut'));
  if (opts.mode === 'vr') {
    try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch (e) { }
    try { if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission(); } catch (e) { }
    try { if (document.documentElement.requestFullscreen && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { }
    try { await screen.orientation.lock('landscape'); } catch (e) { }
  }
  try { if (navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { }
  $('menu').classList.add('hidden'); $('bPause').classList.remove('hidden');
  $('touch').classList.toggle('hidden', opts.mode !== 'screen' || !matchMedia('(pointer:coarse)').matches);
  if (opts.tts && window.speechSynthesis) { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) { } }
}
let wakeLock = null;
$('bStart').onclick = async () => {
  readOpts(); G.round = 0;
  setupChars();
  await enterPlay();
  G.paused = false; G.state = 'playing'; resize(); startRound();
  setTimeout(() => recenter(player.yaw), 600);
};
$('bResume').onclick = async () => {
  const prevMode = opts.mode; readOpts();
  await enterPlay(); G.paused = false; resize();
  if (G.phase === 'writing' && G.writer === player && voice.ok) startListen();
  if (prevMode !== opts.mode) setTimeout(() => recenter(headYaw()), 300);
};
function openMenu() {
  G.paused = true; stopListen(); refreshMenu();
  $('menu').classList.remove('hidden'); $('bResume').classList.remove('hidden'); $('bStart').textContent = '처음부터 다시';
  $('touch').classList.add('hidden'); $('typebox').classList.add('hidden'); $('bPause').classList.add('hidden');
  input.holdWalk = false; pointers.clear();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
  if (document.pointerLockElement) document.exitPointerLock();
  resize();
}
$('bPause').onclick = openMenu;
// 뒤로가기로 전체 화면이 풀리면 일시정지 (단, 음성 인식 중에 풀린 경우는 제외)
let lastListenAt = 0;
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && opts.mode === 'vr' && G.state !== 'menu' && !G.paused && performance.now() - lastListenAt > 2000) openMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state !== 'menu' && !G.paused) openMenu(); });
// 데스크톱 화면 모드: 클릭하면 마우스 잠금
canvas.addEventListener('click', () => { if (inGame() && opts.mode === 'screen' && matchMedia('(pointer:fine)').matches && !KB.open && canvas.requestPointerLock) canvas.requestPointerLock(); });
addEventListener('mousemove', e => { if (document.pointerLockElement === canvas) { input.lookYaw -= e.movementX * 0.0025; input.lookPitch = clamp(input.lookPitch - e.movementY * 0.0025, -1.3, 1.3); } });
addEventListener('mousedown', e => { if (document.pointerLockElement === canvas && KB.open) kbTapAt(0, 0); });

// 시작
refreshMenu(); resize();
document.fonts && document.fonts.load(`40px "Black Han Sans"`).then(() => { hudDirty = true; }).catch(() => { });
requestAnimationFrame(frame);

// 테스트용 훅
window.__game = { analyzeWord, summonUnknown, hangulCompose, jamoSplit, KB, KEYS, pressKey, stepS, G, get chars() { return chars; }, player, get events() { return events; }, WORDS, applyWord: (k, text) => applyWord(player, WORD_BY[k] || null, text || k), env, get ents() { return ents; }, opts };

$('bCam').onclick = () => { readOpts(); startCamera($('camOut')); };

$('bStepTest').onclick = async () => {
  try { if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission(); } catch (e) { }
  readOpts(); stepS.count = 0; $('stepOut').textContent = '휴대폰을 얼굴 앞에 들고 제자리걸음 해 보세요…';
};
