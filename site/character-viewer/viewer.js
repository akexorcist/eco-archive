import * as THREE from 'three';
import { OrbitControls } from './lib/OrbitControls.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
import { ALONE, poseNumber, writeCode, readCode, writeGroup, readGroup } from './look-code.js';
import { effectFiles, openData } from './data.js';
import { asset, picture as art, resources } from './resources.js';
import { playEffect } from './effects.js';

// on the published page: https://eco-assets.akexorcist.dev/viewer/
const HOME = document.documentElement.dataset.home || '', ASSETS = document.documentElement.dataset.assets || `${HOME}assets/`;
const RACES = ['Emil', 'Titania', 'Dominion', 'DEM'];
// a DEM in Machina form wears parts in slots of their own; its clothes stay, unseen, until it is back in its normal form
const DEM_SLOTS = [['dhead', 'Head'], ['dbody', 'Body'], ['darm', 'Arm'], ['dleg', 'Leg'], ['dback', 'Back']];
const DEM_ORDER = ['dbody', 'dleg', 'darm', 'dhead', 'dback'];
// chr_act_tbl.csv rows of a Machina DEM: bare hands, and the hover rows 11 after the two-legged ones
const MACHINA_HANDS = 87, HOVER_STEP = 11, LEGS = 3;
const SLOTS = [['head', 'Head'], ['face', 'Face'], ['neck', 'Neck'], ['upper', 'Top'], ['lower', 'Bottom'], ['socks', 'Socks'], ['shoes', 'Shoes'],
  ['back', 'Back'], ['right', 'Right hand'], ['left', 'Left hand'], ['effect', 'Effect']];
// possession seats of a mount, by the game's numbers
const SEAT_NAMES = { 1: 'Right hand', 2: 'Left hand', 3: 'Chest', 4: 'Armor' };
const WEAR_ORDER = ['socks', 'lower', 'upper', 'shoes', 'neck', 'back', 'left', 'right', 'face', 'head'];
// the room: any wall with any floor; `first` is the id that share codes count from, so a number never moves
const ROOM = { wall: { name: 'Wall', first: 30040000, start: 30040001 }, floor: { name: 'Floor', first: 30050100, start: 30050101 } };
const ROOM_HALF = 4.66, WALL_GAP = 2, RIDE_GAP = 1.2, SKY = 0xa9cbe6;
const DEM_BIT = 50111700, DEM_COL_ARM = 39;
const BODY = { 36: 1, 37: 1, 38: 1 }, HAIR = 6, FACE = 5, TAIL = 23, TIGHTS = 33, SCALE = 0.01, OUTLINE = 0.0049, SLOT_FIRST = 5;
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/* ---------- loading (every file once) ---------- */
let pending = 0, bytes = 0;
const cache = new Map();
function once(key, make) {
  if (!cache.has(key)) {
    busy(1, key);
    const p = make().finally(() => busy(-1, key));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key);
}
// the loading bar: shapes and motions are the first part, their textures (known only once the shapes are here) the rest
const load = { on: true, from: 0, at: 0, since: 0, leave: 0, all: { shape: 0, tex: 0 }, done: { shape: 0, tex: 0 } };
function busy(d, key) {
  pending += d;
  if (!load.on) return;
  const kind = key.startsWith('tex/') ? 'tex' : 'shape', { all, done } = load;
  if (d > 0) all[kind]++; else done[kind] = Math.min(all[kind], done[kind] + 1);
  const part = 0.4 * done.shape / Math.max(1, all.shape) + 0.6 * done.tex / Math.max(1, all.tex, all.shape);
  progress(load.from + (1 - load.from) * part);
}
function progress(to) { load.at = Math.max(load.at, Math.min(1, to)); $('loading').style.setProperty('--at', load.at.toFixed(3)); }
function loadStart() {
  if (load.on) return;
  clearTimeout(load.leave);
  Object.assign(load, { on: true, from: 0, at: 0, since: performance.now(), all: { shape: 0, tex: 0 }, done: { shape: 0, tex: 0 } });
  // back to empty at once, not sliding backwards
  const box = $('loading');
  box.classList.add('reset');
  progress(0);
  box.offsetWidth;
  box.classList.remove('reset');
  box.classList.add('on');
}
// the bar fills up and is seen full before the box goes; a box that never showed goes at once
function loadEnd() {
  progress(1);
  load.on = false;
  clearTimeout(load.leave);
  load.leave = setTimeout(() => $('loading').classList.remove('on'), performance.now() - load.since > 180 ? 450 : 0);
}
async function fetchBin(path, base = ASSETS, heard) {
  const r = await (base === ASSETS ? asset(base + path) : fetch(base + path));
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  const b = await (heard && r.body ? new Response(r.body.pipeThrough(new TransformStream({ transform(part, out) { heard(part.byteLength); out.enqueue(part); } }))) : r).arrayBuffer();
  bytes += b.byteLength;
  return b;
}
// shapes and textures are kept only while they are in recent use: the full lists would fill a phone's memory
const KEEP = { 'tex/': 260, 'geo/': 160 };
function trim(kind) {
  const keys = [...cache.keys()].filter((k) => k.startsWith(kind)), over = keys.length - KEEP[kind];
  if (over < 40) return;
  const worn = new Set(shown ? allParts(shown).flatMap((p) => ['geo/' + p.name, ...Object.values(p.tex).map((t) => 'tex/' + t.name)]).concat(allFigures(shown).flatMap((f) => (f.parts.effect ? f.parts.effect.files : []))) : []);
  for (const key of keys.slice(0, over)) {
    if (worn.has(key)) continue;
    cache.get(key).then((x) => {
      if (kind === 'geo/') { for (const m of x.meshes) { m.geometry.dispose(); m.edge.dispose(); } return; }
      const name = key.slice(4), made = mats.get(name);
      if (made && made[0].map === x) { for (const m of made) m.dispose(); mats.delete(name); }
      x.dispose();
    }, () => {});
    cache.delete(key);
  }
}
// moves an entry to the recent end
function touch(key) { const p = cache.get(key); if (p) { cache.delete(key); cache.set(key, p); } return p; }
const VIEW = { f4: Float32Array, i2: Int16Array, u2: Uint16Array, i1: Int8Array, u1: Uint8Array };
async function readPack(path) {
  const buf = await fetchBin(path), n = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const get = (k) => { const v = head.b[k]; return v && new VIEW[v[2]](buf, 4 + n + v[0], v[1]); };
  return { head, get };
}

const loadTexture = (name) => touch('tex/' + name) || once('tex/' + name, async () => {
  const blob = new Blob([await fetchBin(`${M.file('tex/' + name)}.webp`)], { type: 'image/webp' });
  const t = new THREE.Texture(await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
});

const loadGeo = (name) => touch('geo/' + name) || once('geo/' + name, async () => {
  const { head, get } = await readPack(`${M.file('geo/' + name)}.bin`), bind = get('bind');
  const bones = head.bones.map((n, i) => ({ name: n, parent: head.parents[i], bind: new THREE.Matrix4().fromArray(bind, i * 16) }));
  for (const b of bones) {
    b.inv = b.bind.clone().invert();
    b.rest = b.parent < 0 ? b.bind : bones[b.parent].bind.clone().invert().multiply(b.bind);
  }
  const meshes = head.meshes.map((m) => {
    const open = (q, [lo, span], w) => { const f = new Float32Array(q.length); for (let i = 0; i < f.length; i++) f[i] = lo[i % w] + q[i] / 65535 * span[i % w]; return f; };
    const g = new THREE.BufferGeometry(), n = m.k, count = get('p' + n).length / 3, skinned = !!get('j' + n);
    g.setAttribute('position', new THREE.BufferAttribute(open(get('p' + n), m.p, 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(get('n' + n), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(open(get('u' + n), m.u, 2), 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(get('j' + n) || new Uint8Array(count * 4), 4));
    let w = get('w' + n);
    if (!w) { w = new Uint8Array(count * 4); for (let i = 0; i < count; i++) w[i * 4] = 255; }
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true));
    g.setIndex(new THREE.BufferAttribute(get('i' + n), 1));
    // the outline uses normals averaged over hard edges, so its hull has no cracks
    const edge = g.clone();
    for (const [k, a] of Object.entries(g.attributes)) edge.setAttribute(k, a);
    edge.setIndex(g.index);
    edge.setAttribute('normal', new THREE.BufferAttribute(get('e' + n), 3, true));
    return { name: m.n, geometry: g, edge, skinned };
  });
  return { bones, meshes, used: head.used };
});

const loadAnim = (name) => once('anim/' + name, async () => {
  const { head, get } = await readPack(`${M.file('anim/' + name)}.bin`), K = head.t.length, raw = { T: get('T'), R: get('R'), S: get('S') };
  const at = { T: 0, R: 0, S: 0 };
  const tracks = head.bones.map((_, i) => {
    const tr = {};
    for (const [c, w] of [['T', 3], ['R', 4], ['S', 3]]) {
      const moves = head[c][i] === '1', len = (moves ? K : 1) * w;
      tr[c] = { d: raw[c].subarray(at[c], at[c] + len), moves };
      at[c] += len;
    }
    return tr;
  });
  return { name, times: head.t, length: head.t[K - 1], index: new Map(head.bones.map((n, i) => [n, i])), tracks,
    local: head.bones.map(() => new THREE.Matrix4()), at: -1 };
});

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), s0 = new THREE.Vector3(), s1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
function sample(a, ms) {
  const t = a.length ? ms % a.length : 0;
  if (a.at === t) return a;
  a.at = t;
  let k = 0;
  while (k < a.times.length - 2 && a.times[k + 1] <= t) k++;
  const next = Math.min(k + 1, a.times.length - 1), span = a.times[next] - a.times[k], f = span > 0 ? (t - a.times[k]) / span : 0;
  a.tracks.forEach((tr, i) => {
    const { T, R, S } = tr;
    v0.fromArray(T.d, T.moves ? k * 3 : 0); if (T.moves) v0.lerp(v1.fromArray(T.d, next * 3), f);
    s0.fromArray(S.d, S.moves ? k * 3 : 0); if (S.moves) s0.lerp(s1.fromArray(S.d, next * 3), f);
    q0.fromArray(R.d, R.moves ? k * 4 : 0).normalize(); if (R.moves) q0.slerp(q1.fromArray(R.d, next * 4).normalize(), f);
    a.local[i].compose(v0, q0, s0);
  });
  return a;
}

/* ---------- stage ---------- */
const canvas = $('view');
canvas.parentElement.addEventListener('contextmenu', (e) => e.preventDefault());
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, minDistance: 0.5, maxDistance: 7.5, minAzimuthAngle: 0, maxAzimuthAngle: 0, enableRotate: false });
scene.add(new THREE.AmbientLight(0xffffff, Math.PI * 0.84));
const sun = new THREE.DirectionalLight(0xffffff, Math.PI * 0.34);
sun.position.set(-2.5, 6, 3.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -2.5, near: 0.5, far: 14 });
sun.shadow.bias = -0.0006;
sun.shadow.radius = 3;
scene.add(sun);
const plain = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.28 }));
plain.receiveShadow = true;
scene.add(plain);
const actor = new THREE.Group();
actor.scale.setScalar(SCALE);
scene.add(actor);
const outline = { value: OUTLINE };

function outlineMaterial(map) {
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, map, alphaTest: 0.5, side: THREE.BackSide });
  // the game's edge pass: back faces pushed out along the screen-space normal by a fixed width in the world, so it scales with zoom like the model
  m.onBeforeCompile = (s) => {
    s.uniforms.edge = outline;
    s.vertexShader = 'uniform float edge;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec2 dir = -normalize(transformedNormal).xy;
      gl_Position.xy += (length(dir) > 1e-4 ? normalize(dir) : vec2(0.0)) * edge * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
      gl_Position.z += 0.00004 * gl_Position.w;`);
  };
  return m;
}
const mats = new Map();
function materials(texName, map) {
  // the texture may have been dropped and loaded again since
  if (!mats.has(texName) || mats.get(texName)[0].map !== map) mats.set(texName, [new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide }), outlineMaterial(map)]);
  return mats.get(texName);
}

/* ---------- character: same joining rules as our picture renderer ---------- */
let M, shown = null, clock = 0, playing = true, duration = 1, buildId = 0;
const charOf = (s) => M.chars.find((c) => c.race === s.race && c.gender === s.gender);
const eyeOf = (id) => { for (const f of M.faces) for (const e of f.eyes) if (e[0] === id) return e; };
// a DEM in its normal form is drawn with its own model (06, 07), everyone else with the shared one of their gender
const modelOf = (s) => charOf(s).model;
// the race's own version of a starting face (face ids stay those of the Emil ones): [part, eye colour]
const faceLook = (s, id = s.face) => (M.raceFaces[s.race] || {})[id] || eyeOf(id).slice(1);
const canWear = (it, s) => it.races[s.race] && it.genders[s.gender];

// like the game, a DEM in Machina form has no mount or partner out (they are kept for its normal form)
const rideOf = (s) => (s.machina ? undefined : M.rides[s.wear.ride]);
// a partner walks beside the character; like the game, a character has either a mount or a partner
const petOf = (s) => (s.machina ? undefined : M.pets[s.wear.pet]);
const PETS = ['pet', 'ride'];
// the partner alone, with its character hidden
const isAlone = (s) => !!(s.alone && petOf(s));
function withPet(s, slot, id) { const was = isAlone(s); for (const x of PETS) delete s.wear[x]; if (id) s.wear[slot] = id; s.alone = was && !!petOf(s); }
const keepPet = (from, to) => { for (const x of PETS) if (from[x]) to[x] = from[x]; return to; };
const seatsOf = (s) => (rideOf(s) ? Object.keys(rideOf(s).seats).map(Number) : []);
// passengers are kept in order, so they stay when another mount has other seats: [seat, passenger or undefined]
const seated = (s) => seatsOf(s).map((n, i) => [n, s.party[i]]);
// a character without its mount or partner, passengers, room and pose
function personOf({ race, gender, machina, hair, tail, hue, face, wear }) { const { ride, pet, ...worn } = wear; return { race, gender, machina: !!machina, hair, tail, hue, face, wear: worn }; }
// Run while a back familiar's Ignition skill works: only for the familiars that have it, each with its own motion
const RUN = 7, IGNITION = 60;
const ignited = (s) => { const it = !s.machina && M.items[s.wear.back]; return (it && M.poses.find((p) => p.n === IGNITION).by[it.motion]) || null; };
// on a mount the pose is a column of the game's motion table; every attack looks the same there, and emotes are not possible
const RIDE_COLS = [1, 4, 6, 7, 26];
const rideCol = (s) => { const p = M.poses[s.pose]; return !p.by ? 1 : p.n === IGNITION ? RUN : RIDE_COLS.includes(p.n) ? p.n : p.n === 27 || p.n === 28 ? 26 : 1; };
// the game puts weapons away for the riding motions
const handsFree = (m) => (m >= 800 && m < 900) || (m >= 2000 && m < 2500) || m >= 8000;
const isHover = (s) => { const leg = M.items[s.wear.dleg]; return !!leg && leg.look[LEGS] === 'null'; };
// Machina form: a slot with no part shows the starting Ogul or Orco part (the bare arm, nothing on the back)
function machinaCodes(s) {
  const look = {}, base = charOf(s).machina;
  for (const slot of DEM_ORDER) if (!M.items[s.wear[slot]]) Object.assign(look, base[slot]);
  for (const slot of DEM_ORDER) {
    const it = M.items[s.wear[slot]];
    if (it) for (const [col, v] of Object.entries(it.look)) { if (v === 'null') delete look[col]; else look[col] = v; }
  }
  return Object.entries(look).map(([col, v]) => [+col, v.split('_').length === 3 ? `${modelOf(s)}_${v}` : v]).sort((a, b) => a[0] - b[0]);
}
function lookCodes(s, motion) {
  if (s.machina) return machinaCodes(s);
  const c = charOf(s), look = { ...c.look }, two = (n) => String(n).padStart(2, '0'), model = c.model;
  look[HAIR] = `03_${two(s.hair)}_${two(s.hue)}`;
  if (s.tail >= 0) look[TAIL] = `04_${two(s.tail)}_${two(s.hue)}`;
  look[FACE] = faceLook(s)[0];
  for (const slot of WEAR_ORDER) {
    const it = M.items[s.wear[slot]];
    if (!it || (motion && (slot === 'right' || slot === 'left') && it.type !== 'ACCESORY_FINGER' && handsFree(+motion))) continue;
    for (const [col, v] of Object.entries(it.look)) {
      if (v === 'null') delete look[col];
      // two pairs of trousers have no male legs in the game's files: the legs stay as they were
      else if (!BODY[col] || M.part(`${model}_${v}`)) look[col] = v;
    }
  }
  // hats that bring their own hair, and ears and veils in the wearer's hair colour
  for (const col in look) if (M.tinted(look[col])) look[col] = look[col].slice(0, -2) + two(s.hue);
  if (look[TIGHTS]) {
    for (const col in BODY) {
      // a leg shape that has no version in this colour keeps its own
      const socks = look[col] && look[col].replace(/_[^_]+$/, '_' + two(+look[TIGHTS]));
      if (socks && M.part(`${model}_${socks}`)) look[col] = socks;
    }
    delete look[TIGHTS];
  }
  return Object.entries(look).map(([col, v]) => [+col, v.split('_').length === 3 ? `${model}_${v}` : v]).sort((a, b) => a[0] - b[0]);
}
// the arm part's row of the motion table, its hover row on legs that float; dem_act_tbl.csv stands in for motions a Machina DEM lacks
// the motion of pose i in Machina form, or nothing when the Machina form has no such motion (dem_act_tbl.csv puts most emotes back to standing)
function machinaPick(s, i) {
  const p = M.poses[i], arm = M.items[s.wear.darm], hover = isHover(s), type = arm && p.by && p.by[arm.motion] ? arm.motion : MACHINA_HANDS, still = hover ? '900' : '111';
  if (p.n === IGNITION) return null;
  let m = p.m || p.by[hover && p.by[type + HOVER_STEP] ? type + HOVER_STEP : type];
  const alt = M.demActs[m];
  if (hover ? !/^9\d\d$/.test(m) : !M.moves('00_30', m)) { m = alt && alt[+hover]; if (m === still) return null; }
  return m && M.moves('00_30', m) ? m : null;
}
const machinaMotion = (s) => machinaPick(s, s.pose) || (isHover(s) ? '900' : '111');
// a Machina DEM stands when its pose has no Machina motion; the normal-form pose comes back with the normal form if the pose was left alone
function settlePose(s) {
  if (s.machina) {
    if (!machinaPick(s, s.pose)) { if (s.wasPose === undefined) s.wasPose = s.pose; s.pose = 0; }
  } else if (s.wasPose !== undefined) {
    if (s.pose === 0) s.pose = s.wasPose;
    delete s.wasPose;
  }
  if (M.poses[s.pose].n === IGNITION && !ignited(s)) s.pose = M.poses.findIndex((p) => p.n === RUN);
  return s;
}
function motionId(s) {
  if (rideOf(s)) return rideOf(s).by[rideCol(s)];
  if (s.machina) return machinaMotion(s);
  const p = M.poses[s.pose];
  if (p.m) return p.m;
  if (p.n === IGNITION) return ignited(s);
  const held = M.items[s.wear.right];
  const id = p.by[held ? held.motion : 0] || p.by[0];
  return M.moves(`0${s.gender}_00`, id) ? id : p.by[0];
}
// bodies of partners (02 to 07) borrow the motions they lack from the character of the same gender
const plainBody = (as) => `0${+as.slice(0, 2) % 2}_00`;
// a part borrowed from the shared set keeps that part's own motions (a hair's sway) where the race has none of its own
const ownAs = (p) => (p.from ? [p.as, p.from] : [p.as]);
// in Machina form everything moves with the Machina skeleton (00_30)
const animName = (p, m, machina) => { const from = [...ownAs(p), ...(machina ? ['00_30'] : [p.as.slice(0, 2) + '_00', plainBody(p.as)])].find((x) => M.moves(x, m)); return from ? `${from}_${m}` : null; };

const loadTextures = (tex) => Promise.all(Object.entries(tex).map(async ([mesh, [name, line]]) => [mesh, { name, line, map: await loadTexture(name) }]));
async function loadMount(s) {
  const ride = rideOf(s);
  if (!ride) return null;
  const [geo, tex, anim] = await Promise.all([loadGeo(ride.geo), loadTextures(ride.tex), loadAnim(ride.moves[rideCol(s)] || ride.moves[1])]);
  return { col: 0, code: ride.geo, name: ride.geo, geo, tex: Object.fromEntries(tex), anim, used: true, noSkirt: false, scale: ride.scale, middle: ride.middle };
}
async function loadPet(s) {
  const pet = petOf(s);
  if (!pet) return null;
  // some partners, such as a Catty, float at the character's shoulder; everyone else stands beside it
  const alone = isAlone(s), worn = pet.worn && !alone, { scale } = pet, middle = worn ? [0, 0] : pet.middle, stand = worn || alone ? [0, 0] : pet.stand;
  // some partners are dressed characters
  if (pet.look) return Object.assign(await loadJoined(pet.look, pet.by[rideCol(s)], `${plainBody(pet.look[0][1])}_00`), { scale, middle, stand });
  const [geo, tex, anim] = await Promise.all([loadGeo(pet.geo), loadTextures(pet.tex), loadAnim(pet.moves[rideCol(s)] || pet.moves[1])]);
  return Object.assign([{ col: 0, code: pet.geo, name: pet.geo, geo, tex: Object.fromEntries(tex), anim, used: true, noSkirt: false }], { scale, middle, stand });
}
async function loadParts(s) {
  const ride = rideOf(s), sitting = seated(s).filter(([, who]) => who);
  const [list, mount, pet, ...party] = await Promise.all([(ride && ride.hidden) || isAlone(s) ? [] : loadBody(s, ride && motionId(s)), loadMount(s), loadPet(s), ...sitting.map(([n, who]) => loadBody(who, ride.seats[n][rideCol(s)]))]);
  list.mount = mount;
  list.pet = pet;
  list.party = sitting.map(([n], i) => ({ seat: SEAT + n, list: party[i] }));
  return list;
}
// `riding` is the motion a seat gives
async function loadBody(s, riding) {
  const codes = lookCodes(s, riding), [list, effect] = await Promise.all([loadJoined(codes, riding || motionId(s), bareOf(s, codes), s.machina), loadEffect(s)]);
  return Object.assign(list, { effect });
}
// like its clothes, a DEM's effect waits for its normal form
async function loadEffect(s) {
  const it = !s.machina && M.items[s.wear.effect];
  if (!it) return null;
  const tree = M.effects[it.motion], [geos, texs] = effectFiles(tree), all = (names, load) => Promise.all(names.map(async (n) => [n, await load(n)]));
  const [geo, tex] = await Promise.all([all(geos, loadGeo), all(texs, loadTexture)]);
  return { tree, geo: new Map(geo), tex: new Map(tex), files: [...geos.map((n) => 'geo/' + n), ...texs.map((n) => 'tex/' + n)] };
}
// the shape whose attachment points heads and bags use: the bare body, or in Machina form the body part (else the arm, else any part)
function bareOf(s, codes) {
  if (!s.machina) return `${modelOf(s)}_00_00`;
  const at = (col) => (codes.find(([c]) => c === col) || [])[1], code = at(2) || at(DEM_COL_ARM) || (codes[0] || [])[1];
  return code ? M.part(code).geo : null;
}
// `plain` is the bare body whose attachment points are used
async function loadJoined(codes, motion, bare, machina = false) {
  const list = await Promise.all(codes.filter(([, code]) => M.part(code) || console.warn('no part', code)).map(async ([col, code]) => {
    const p = M.part(code), [geo, tex] = await Promise.all([loadGeo(p.geo),
      loadTextures(p.tex)]);
    let anim = null;
    // a shape held by its attachment point alone, like most swords, only follows that point
    const used = geo.used.some((n) => !/^s\d\d$/.test(n)), main = animName(p, motion, machina), stand = animName(p, '111', machina);
    if (used || geo.bones.length > 1) {
      anim = main || stand ? await loadAnim(main || stand) : null;
      // a motion that keys none of this part's bones: it keeps its standing shape
      if (used && anim && stand && main !== stand && !geo.bones.some((b) => anim.index.has(b.name))) anim = await loadAnim(stand);
    }
    return { col, code, name: p.geo, geo, tex: Object.fromEntries(tex), anim, used, noSkirt: (M.skirtKept[p.geo] || []).includes(anim && anim.name) };
  }));
  // the body's motion also moves bones named like those of faces, hair and other attached parts, but measured from the body:
  // an attached part without its own version of the motion keeps its own standing one
  const body = bonesOf(skeletonOf(list));
  await Promise.all(list.map(async (p) => {
    const own = ownAs(M.part(p.code));
    if (!p.used || !p.anim || own.some((x) => p.anim.name.startsWith(x + '_')) || !attached(p, body)) return;
    const still = own.find((x) => M.moves(x, '111'));
    p.anim = still ? await loadAnim(`${still}_111`) : null;
  }));
  list.bare = bare ? (await loadGeo(bare)).bones : null;
  return list;
}
const skeletonOf = (list) => list.reduce((a, p) => (p.geo.bones.length > 1 && p.anim && (!a || p.geo.bones.length > a.geo.bones.length) ? p : a), null);
const bonesOf = (part) => new Set(part ? part.geo.bones.map((b) => b.name) : []);
const joined = (p, body) => p.used && p.geo.used.every((n) => body.has(n));
const attached = (p, body) => !joined(p, body) && p.col >= SLOT_FIRST;
// joins loaded parts into one character inside `group`
function assemble(list, group) {
  const skel = skeletonOf(list), body = bonesOf(skel);
  for (const p of list) {
    p.body = joined(p, body);
    p.slot = attached(p, body) ? `s${String(p.col - SLOT_FIRST).padStart(2, '0')}` : null;
    p.world = p.geo.bones.map(() => new THREE.Matrix4());
    p.bones = p.geo.bones.map(() => new THREE.Bone());
    p.root = new THREE.Bone();
    p.objects = [];
    const skinned = new THREE.Skeleton(p.bones, p.geo.bones.map((b) => b.inv)), rigid = new THREE.Skeleton([p.root], [new THREE.Matrix4()]);
    for (const m of p.geo.meshes) {
      const t = p.tex[m.name];
      if (!t) continue;
      const [skin, edge] = materials(t.name, t.map);
      for (const mat of t.line ? [skin, edge] : [skin]) {
        const o = new THREE.SkinnedMesh(mat === edge ? m.edge : m.geometry, mat);
        o.bindMode = THREE.DetachedBindMode;
        o.bind(m.skinned ? skinned : rigid, new THREE.Matrix4());
        o.frustumCulled = false;
        o.castShadow = mat === skin;
        o.receiveShadow = false;
        if (mat === edge) o.userData.edge = true;
        group.add(o);
        p.objects.push(o);
      }
    }
  }
  const mount = list.mount && assemble([list.mount], group);
  if (mount) Object.assign(mount, { scale: list.mount.scale, middle: list.mount.middle });
  const pet = list.pet && assemble(list.pet, group);
  if (pet) Object.assign(pet, { scale: list.pet.scale, middle: list.pet.middle, stand: list.pet.stand });
  // where heads, hats and bags attach: always the bare body's points. Clothes and shoes carry their own copies, at other heights
  const points = !skel || !list.bare ? [] : list.bare.filter((b) => /^s\d\d$/.test(b.name) && b.parent >= 0)
    .map((b) => ({ name: b.name, on: skel.geo.bones.findIndex((x) => x.name === list.bare[b.parent].name), bind: b.bind })).filter((x) => x.on >= 0);
  return { parts: list, skel, points, mount, pet, effect: list.effect && playEffect(list.effect, group), party: (list.party || []).map((p) => ({ seat: p.seat, figure: assemble(p.list, group) })) };
}
const allFigures = (f) => [f, ...(f.mount ? [f.mount] : []), ...(f.pet ? [f.pet] : []), ...f.party.map((p) => p.figure)];
const allParts = (f) => allFigures(f).flatMap((x) => x.parts);
function takeApart(figure) {
  for (const p of allParts(figure)) for (const o of p.objects) { o.removeFromParent(); o.skeleton.dispose(); }
  for (const f of allFigures(figure)) if (f.effect) f.effect.end();
}
async function build(s) {
  const id = ++buildId, list = await loadParts(s);
  if (id !== buildId) return;
  if (shown) takeApart(shown);
  shown = assemble(list, actor);
  const last = duration;
  const lead = (shown.mount || shown).skel;
  duration = lead ? lead.anim.length : 1;
  if (last !== duration) clock %= duration;
  trim('tex/');
  trim('geo/');
  $('seek').max = duration;
}

// effects run on their own time: a new pose doesn't start them again. They begin a few seconds in, when everything of them is out
let glowing = 4000;
const slotAt = new THREE.Matrix4(), tmp = new THREE.Matrix4(), ORIGIN = new THREE.Matrix4();
// like the character's own attachment points, the seat is stored relative to the bone it hangs on
const SEAT = 's_chara';
// an extra root some model files carry; motions are made without it
const FILE_ROOT = 'Fbx_Root', NONE = new THREE.Matrix4();
function pose(ms, figure = shown, from = ORIGIN) {
  if (!figure) return;
  if (figure.mount) {
    // the middle of the mount stands on the turning point, so a long one fits closer to the camera
    const { scale, middle: [x, z] } = figure.mount;
    pose(ms, figure.mount, new THREE.Matrix4().makeScale(scale, scale, scale).setPosition(-x, 0, -z));
    // the rider follows the mount's seat
    const { skel } = figure.mount, at = (name) => { const i = skel.geo.bones.findIndex((b) => b.name === name); return i < 0 ? from : skel.bones[i].matrixWorld; };
    for (const p of figure.party) pose(ms, p.figure, at(p.seat));
    from = at(SEAT);
  }
  if (figure.pet) {
    // side by side, with the middle of both on the turning point
    const { scale, middle: [x, z], stand: [own, its] } = figure.pet;
    pose(ms, figure.pet, new THREE.Matrix4().makeScale(scale, scale, scale).setPosition(its - x, 0, -z));
    from = new THREE.Matrix4().makeTranslation(own, 0, 0);
  }
  if (!figure.skel) return;
  const { parts, skel } = figure;
  const slots = new Map();
  const walk = (p, forSlots) => {
    const a = p.anim && sample(p.anim, ms);
    p.geo.bones.forEach((b, i) => {
      let k = a ? a.index.get(b.name) : undefined;
      if (p.noSkirt && !forSlots && b.name.startsWith('Bone_sk')) k = undefined;
      const local = k !== undefined ? a.local[k] : (forSlots && /^s\d\d$/.test(b.name)) || b.name.startsWith(SEAT) ? b.bind : b.name === FILE_ROOT ? NONE : b.rest;
      if (b.parent < 0) p.world[i].copy(local); else p.world[i].multiplyMatrices(p.world[b.parent], local);
      if (forSlots) slots.set(b.name, p.world[i].clone());
    });
  };
  walk(skel, true);
  for (const { name, on, bind } of figure.points) {
    const k = skel.anim.index.get(name);
    slots.set(name, new THREE.Matrix4().multiplyMatrices(skel.world[on], k === undefined ? bind : skel.anim.local[k]));
  }
  for (const p of parts) {
    if (p.used) walk(p, false);
    const at = p.slot ? slots.get(p.slot) : null;
    const seen = !p.slot || at;
    slotAt.copy(from);
    if (at) slotAt.multiply(at);
    for (const o of p.objects) o.visible = !!seen;
    p.root.matrixWorld.copy(slotAt);
    // parts with no motion stay in their modelled pose
    p.bones.forEach((b, i) => b.matrixWorld.multiplyMatrices(slotAt, p.used && p.anim ? p.world[i] : tmp.copy(p.geo.bones[i].bind)));
  }
  if (figure.effect) figure.effect.at(glowing, slots, from);
}

/* ---------- room ---------- */
let world = null, sceneId = 0;
const loadRoom = (id) => once('room/' + id, async () => {
  const g = await new GLTFLoader().parseAsync(await fetchBin(`${M.file('room/' + id)}.glb`), '');
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    o.material = new THREE.MeshLambertMaterial({ map: m.map, color: m.color, vertexColors: m.vertexColors, alphaTest: m.alphaTest, transparent: m.transparent,
      opacity: m.opacity, depthWrite: m.depthWrite, side: m.side });
    o.receiveShadow = !m.transparent;
  });
  return g.scene;
});
const loadRooms = (s) => (s.bare ? [] : Promise.all([loadRoom(s.wall), loadRoom(s.floor)]));
// the character stands the same distance from the thickest part of every wall
// how much room a look needs: the circle it turns in and its height
const sizeOf = (s) => (isAlone(s) ? petOf(s).alone : (rideOf(s) || petOf(s) || { size: [0, 0] }).size);
// a wide mount also needs its own space to the wall, and the largest a bigger room, so the camera stays inside it
function roomFit(s) {
  const [wide] = sizeOf(s), gap = petOf(s) ? Math.max(WALL_GAP, wide + RIDE_GAP) : wide ? Math.max(WALL_GAP, wide) + RIDE_GAP : WALL_GAP, thick = M.rooms.wall.find((w) => w.id === s.wall).depth || 0;
  const scale = wide ? Math.max(1, (VIEWS.front[2] * frameOf(s, 1).k + gap) / (2 * ROOM_HALF - thick)) : 1;
  return { scale, z: (ROOM_HALF - thick) * scale - gap };
}
function placeRoom(room, s) {
  const { scale, z } = roomFit(s);
  room.scale.setScalar(scale);
  room.position.z = z;
}
async function setRoom(s) {
  const id = ++sceneId, parts = await loadRooms(s);
  if (id !== sceneId) return;
  if (world) world.removeFromParent();
  world = parts.length ? new THREE.Group() : null;
  if (world) {
    world.add(...parts);
    placeRoom(world, s);
    scene.add(world);
  }
  plain.visible = !world;
  scene.background = world ? new THREE.Color(SKY) : null;
}

/* ---------- camera ---------- */
// left-right turns the character and the scene stays still; up-down moves the camera from straight above down to just over the floor
// same width and query as the container rule in viewer.css: a short landscape screen keeps the panel beside the view
const NARROW = { get matches() { return document.querySelector('.vapp').parentElement.clientWidth <= 860; } };
const SHORT = matchMedia('(orientation: landscape) and (max-height: 500px)');
const STACKED = { get matches() { return NARROW.matches && !SHORT.matches; } };
const VIEWS = { front: [0, 82, 4.3], left: [90, 82, 4.3], right: [-90, 82, 4.3], back: [180, 82, 4.3], game: [0, 52, 7] }, FLOOR_GAP = 0.15;
let glide = null, yaw = 0;
const REACH = controls.maxDistance;
// the view aims at the height of the middle of what is drawn; mounts and partners already stand centred on the turning point
const centre = new THREE.Vector3(0, 0.86, 0), bounds = new THREE.Box3(), at = new THREE.Vector3();
let measured = null, middle = 0.86;
// measured once a look, in the first frame of its pose, so the view doesn't sway with the motion
function measure() {
  measured = shown;
  pose(0);
  bounds.makeEmpty();
  for (const o of actor.children) {
    if (!o.visible || o.userData.edge) continue;
    for (let i = 0, n = o.geometry.attributes.position.count; i < n; i++) bounds.expandByPoint(o.getVertexPosition(i, at));
  }
  if (!bounds.isEmpty()) middle = (bounds.min.y + bounds.max.y) / 2 * SCALE;
}
function follow() {
  if (!shown) return;
  if (measured !== shown) measure();
  const by = new THREE.Vector3(0, middle - centre.y, 0);
  centre.y = middle;
  if (glide) { glide.target.add(by); glide.to.add(by); } else { controls.target.add(by); camera.position.add(by); }
}
// a mount and its rider fill the view as the character alone does: a longer distance, and for the preset cards a higher aim
function frameOf(s, aspect = camera.aspect) {
  const [wide, tall, low] = s ? sizeOf(s) : [0, 0], half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  if (s && isAlone(s)) {
    // a partner alone fills the view as the character does, even a very small one
    const own = tall - low;
    return { aim: (tall + low) / 2 + own * 0.09, k: Math.max(0.2, Math.max(own * 0.92 / half, wide * 1.12 / half / Math.min(1.5, aspect) + wide * 0.6) / VIEWS.front[2]) };
  }
  const need = Math.max(tall * 0.74 / half, wide * 1.12 / half / Math.min(1.5, aspect)) + wide * 0.6;
  return { aim: Math.max(0.86, tall * 0.52), k: tall ? Math.max(1, need / VIEWS.front[2]) : 1 };
}
const near = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// the angle chip names the preset in view until the user turns or tilts away from it
const VIEW_NAMES = { front: 'Front', left: 'Left', right: 'Right', back: 'Back', game: 'In-game' };
let viewName = 'front';
function showView() {
  $('anglename').textContent = VIEW_NAMES[viewName] || 'Custom';
  for (const b of $('anglemenu').children) b.setAttribute('aria-checked', b.dataset.view === viewName);
}
function leaveView() { if (viewName) { viewName = null; showView(); } }
function look(name, now) {
  tilt = 0; slid.set(0, 0);
  viewName = VIEW_NAMES[name] ? name : null;
  showView();
  const { k } = frameOf(state), [turn, ph, near_] = VIEWS[name], r = near_ * k, target = centre.clone(), want = -THREE.MathUtils.degToRad(turn);
  const fit = k > 1 ? 1 : Math.max(1, 0.62 / camera.aspect);
  const to = new THREE.Vector3().setFromSphericalCoords(Math.min(r * fit, controls.maxDistance), THREE.MathUtils.degToRad(ph), 0).add(target);
  if (now) { glide = null; camera.position.copy(to); controls.target.copy(target); actor.rotation.y = yaw = want; controls.update(); } else glide = { to, target, t: 0, from: camera.position.clone(), aim: controls.target.clone(), yaw: actor.rotation.y, turn: near(want - actor.rotation.y) };
}
// another mount: same angle, new distance
function reframe(old) {
  const was = frameOf(old), now = frameOf(state), seat = centre.clone();
  controls.maxDistance = REACH * Math.max(1, now.k);
  const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  s.radius = Math.min(s.radius / was.k * now.k, controls.maxDistance);
  s.makeSafe();
  glide = { to: new THREE.Vector3().setFromSpherical(s).add(seat), target: seat, t: 0, from: camera.position.clone(), aim: controls.target.clone(), yaw: actor.rotation.y, turn: near(yaw - actor.rotation.y) };
  const half = Math.max(2.5, sizeOf(state)[0] + 0.8, sizeOf(state)[1]);
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half + 0.5, bottom: -half });
  sun.shadow.camera.updateProjectionMatrix();
}
// how far the view may move from the character: part of it always stays on screen
function reach() {
  const [wide, tall] = sizeOf(state), high = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(controls.target);
  // the old look's middle until the new one is drawn, so a mount still loading doesn't push the view down
  return { side: Math.max(0.4, wide) + high * Math.min(1, camera.aspect) * 0.5, top: Math.max(centre.y, (isAlone(state) ? tall : Math.max(1.45, tall)) + high * 0.4) };
}
// the same limit for every way to move: arrows, two fingers or a right-drag
function keepNear() {
  if (glide || !state) return;
  const { side, top } = reach(), at = controls.target, by = new THREE.Vector3(THREE.MathUtils.clamp(at.x, -side, side) - at.x, Math.min(0, top - at.y), THREE.MathUtils.clamp(at.z, -side, side) - at.z);
  at.add(by); camera.position.add(by);
}
function limitCamera() {
  controls.target.y = Math.max(controls.target.y, FLOOR_GAP);
  const d = camera.position.distanceTo(controls.target);
  controls.maxPolarAngle = Math.acos(THREE.MathUtils.clamp((FLOOR_GAP - controls.target.y) / d, -1, 1));
}
function nudge(turn, tilt, zoom) {
  glide = null;
  if (turn || tilt) leaveView();
  yaw += turn;
  const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  s.radius = THREE.MathUtils.clamp(s.radius * zoom, controls.minDistance, controls.maxDistance);
  s.phi = THREE.MathUtils.clamp(s.phi + tilt, 0.001, controls.maxPolarAngle);
  camera.position.setFromSpherical(s).add(controls.target);
}
controls.addEventListener('start', () => { if (glide) yaw = actor.rotation.y; glide = null; });
// one drag does one thing: the first few pixels choose turning (left-right) or tilting (up-down) until release
const fingers = new Map(), AXIS_AFTER = 5;
let axis = null, tilt = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  axis = fingers.size > 1 ? 'none' : null;
});
canvas.addEventListener('pointermove', (e) => {
  const from = fingers.get(e.pointerId);
  // two fingers zoom and move; a drag with a modifier key moves
  if (!from || axis === 'none' || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const dx = e.clientX - from.x, dy = e.clientY - from.y;
  if (!axis) {
    if (Math.hypot(dx, dy) < AXIS_AFTER) return;
    axis = Math.abs(dx) >= Math.abs(dy) ? 'turn' : 'tilt';
    if (glide) { yaw = actor.rotation.y; glide = null; }
    leaveView();
  }
  const angle = 2 * Math.PI / canvas.clientHeight;
  if (axis === 'turn') yaw += dx * angle; else tilt -= dy * angle;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
// the arrows move the camera their way: a part of the view's height at a time, eased
const slid = new THREE.Vector2();
function slide(x, y) {
  if (glide) { yaw = actor.rotation.y; glide = null; }
  const tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(controls.target);
  slid.x += x * tall; slid.y += y * tall;
}
function easeSlide(dt) {
  if (slid.lengthSq() < 1e-8) return;
  const step = slid.clone().multiplyScalar(1 - Math.exp(-dt / 45)), by = new THREE.Vector3(step.x, 0, 0).add(new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1).multiplyScalar(step.y));
  slid.sub(step);
  const to = controls.target.clone().add(by), { side, top } = reach();
  if (Math.abs(to.x) > side && to.x * by.x > 0) by.x = slid.x = 0;
  if ((to.y < FLOOR_GAP && by.y < 0) || (to.y > top && by.y > 0)) by.y = by.z = slid.y = 0;
  camera.position.add(by); controls.target.add(by);
}
function easeTilt(dt) {
  if (Math.abs(tilt) < 1e-5) return;
  const step = tilt * (1 - Math.exp(-dt / 45)), s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  const want = s.phi + step;
  s.phi = THREE.MathUtils.clamp(want, 0.001, Math.max(0.001, controls.maxPolarAngle));
  // at a limit the rest of the push is dropped, so dragging back responds at once
  tilt = s.phi === want ? tilt - step : 0;
  camera.position.setFromSpherical(s).add(controls.target);
}
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => fingers.delete(e.pointerId));

/* ---------- frame ---------- */
function size() {
  const w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
    renderer.setPixelRatio(r);
    renderer.setSize(w, h, false);
  }
  frameCamera();
}
function frameCamera() {
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
}
let prev = performance.now();
function frame(now) {
  const dt = Math.min(now - prev, 100);
  prev = now;
  size();
  if (glide) {
    glide.t = Math.min(1, glide.t + dt / 350);
    const e = 1 - (1 - glide.t) ** 3;
    controls.target.lerpVectors(glide.aim, glide.target, e);
    const a = new THREE.Spherical().setFromVector3(glide.from.clone().sub(glide.aim)), b = new THREE.Spherical().setFromVector3(glide.to.clone().sub(glide.target));
    camera.position.setFromSphericalCoords(a.radius + (b.radius - a.radius) * e, a.phi + (b.phi - a.phi) * e, 0).add(controls.target);
    actor.rotation.y = yaw = glide.yaw + glide.turn * e;
    if (glide.t === 1) glide = null;
  }
  actor.rotation.y += (yaw - actor.rotation.y) * (1 - Math.exp(-dt / 45));
  easeSlide(dt);
  limitCamera();
  easeTilt(dt);
  controls.update();
  keepNear();
  if (playing) {
    clock += dt;
    glowing += dt;
    $('seek').value = clock % duration;
  }
  $('seek').style.setProperty('--at', $('seek').value / $('seek').max);
  drawNextCard();
  follow();
  pose(clock);
  if (!$('pane-export').hidden) drawPreview();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// leaves only the character; gives back the function that restores the rest
function hideScene() {
  const keep = [scene.background, scene.fog, plain.visible, world], shown = world && world.visible;
  scene.background = scene.fog = null;
  plain.visible = false;
  if (world) world.visible = false;
  return () => { [scene.background, scene.fog, plain.visible] = keep; if (keep[3]) keep[3].visible = shown; };
}
// the picture keeps its own shape whatever the panel's width: same camera and height, more or less of the scene at the sides
function shapeCamera(W, H) {
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}
// what Download would save right now, drawn in a corner of the main canvas just before the main picture covers it
const PREVIEW_TALL = 320;
function drawPreview() {
  const box = $('preview'), shot = box.firstElementChild, ratio = renderer.getPixelRatio(), pane = $('pane-export');
  // a short panel: small enough that the Shape row shows under it without scrolling
  const below = $('shape').parentElement.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
  const room = pane.clientHeight - parseFloat(getComputedStyle(pane).paddingTop) - below - 12;
  const tall = Math.min(PREVIEW_TALL, box.clientWidth / picture.shape, Math.max(120, room)), W = Math.round(tall * picture.shape), H = Math.round(tall);
  // a view smaller than the preview: draw smaller, show at the same size
  const less = Math.min(1, canvas.clientWidth / W, canvas.clientHeight / H), w = Math.floor(W * less), h = Math.floor(H * less), pw = Math.floor(w * ratio), ph = Math.floor(h * ratio), ink = shot.getContext('2d');
  if (shot.width !== pw || shot.height !== ph) { shot.width = pw; shot.height = ph; }
  Object.assign(shot.style, { width: `${W}px`, height: `${H}px` });
  const restore = seeThrough() && hideScene();
  shapeCamera(W, H);
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, w, h);
  renderer.setViewport(0, 0, w, h);
  renderer.render(scene, camera);
  ink.clearRect(0, 0, pw, ph);
  ink.drawImage(canvas, 0, canvas.height - ph, pw, ph, 0, 0, pw, ph);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, canvas.width / ratio, canvas.height / ratio);
  if (restore) restore();
  frameCamera();
}
async function exportImage(long, clear, type = 'image/png') {
  const W = Math.round(long * Math.min(1, picture.shape)), H = Math.round(long / Math.max(1, picture.shape));
  const restore = clear && hideScene();
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  shapeCamera(W, H);
  renderer.render(scene, camera);
  // toBlob takes its copy at once, so the scene can come back before the file is ready
  const blob = new Promise((ok) => canvas.toBlob(ok, type, 1));
  if (restore) restore();
  canvas.width = 0;
  size();
  return blob;
}

/* ---------- preset cards: drawn live, only when they scroll into view ---------- */
const SHOT = 320, drawn = new Map(), ready = [];
const cardCamera = (aspect, from, to, fov = 35) => { const c = new THREE.PerspectiveCamera(fov, aspect, 0.05, 50); c.position.set(...from); c.lookAt(...to); c.userData.reach = c.position.distanceTo(new THREE.Vector3(...to)); return c; };
// how each kind of card is taken; hair and face cards have no floor and no wall
const TAKES = {
  preset: { wide: SHOT, tall: SHOT, camera: cardCamera(1, [0, 1.25, 3.2], [0, 0.95, 0]) },
  hair: { wide: 200, tall: 240, plain: true, camera: cardCamera(200 / 240, [0.45, 1.36, 2.1], [0, 1.2, 0], 20) },
  person: { wide: 200, tall: 240, plain: true, camera: cardCamera(200 / 240, [0.35, 1.1, 5.2], [0, 0.86, 0], 22) },
  face: { wide: 200, tall: 200, plain: true, camera: cardCamera(1, [0, 1.22, 1.12], [0, 1.19, 0], 20) },
};
// a preset card steps back for a mount
function cardFor(s) {
  const { aim, k } = frameOf(s);
  return k === 1 && !rideOf(s) && !petOf(s) ? TAKES.preset.camera : cardCamera(1, [0, aim + 0.3 * k, 3.4 * k], [0, aim, 0]);
}
let seen = null;
function watchCards() {
  if (seen) seen.disconnect();
  seen = new IntersectionObserver((all) => { for (const e of all) { e.target.dataset.near = e.isIntersecting ? 1 : ''; if (e.isIntersecting) loadCard(e.target); } }, { root: $('pane-preset'), rootMargin: '120px 0px' });
  for (const pic of $('presets').querySelectorAll('.vpic')) if (!pic.querySelector('canvas')) seen.observe(pic);
}
async function loadCard(pic) {
  if (pic.dataset.busy) return;
  pic.dataset.busy = 1;
  let again = false;
  // cards that only fly past in a quick scroll load nothing
  await new Promise((r) => setTimeout(r, 70));
  if (!pic.isConnected || !pic.dataset.near) { delete pic.dataset.busy; return; }
  try {
    const key = pic.dataset.key, look = pic.look ? pic.look() : decode(pic.dataset.code).state, [list, rooms] = await Promise.all([loadParts(look), loadRooms(look)]);
    // scrolled away or redrawn while it loaded
    if (pic.isConnected && pic.dataset.near && pic.dataset.key === key) ready.push({ pic, key, look, list, rooms });
    else if (pic.isConnected && pic.dataset.near) again = true;
  } catch (e) { console.error(e); }
  delete pic.dataset.busy;
  if (again) loadCard(pic);
}
// one card a frame, in a corner of the main canvas just before the main picture covers it
function drawNextCard() {
  let next;
  do next = ready.shift(); while (next && (!next.pic.isConnected || !next.pic.dataset.near || next.pic.dataset.key !== next.key));
  if (!next) return;
  const { pic, look, list, rooms } = next, take = TAKES[pic.dataset.take || 'preset'], ratio = renderer.getPixelRatio(), less = Math.min(1, canvas.width / take.wide, canvas.height / take.tall), W = Math.floor(take.wide * less), H = Math.floor(take.tall * less), was = [scene.background, plain.visible, world && world.visible, outline.value];
  const group = new THREE.Group(), room = new THREE.Group();
  group.scale.setScalar(SCALE);
  const figure = assemble(list, group);
  pose(0, figure);
  for (const x of rooms) room.add(x.clone());
  placeRoom(room, look);
  actor.visible = false;
  if (world) world.visible = false;
  plain.visible = look.bare && !take.plain;
  scene.background = look.bare ? null : new THREE.Color(SKY);
  scene.add(group, room);
  const shot = take.plain ? take.camera : cardFor(look);
  // cards keep their thin line of about a pixel whatever their camera's distance
  outline.value = 2.2 / H * shot.userData.reach * Math.tan(THREE.MathUtils.degToRad(shot.fov / 2));
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, W / ratio, H / ratio);
  renderer.setViewport(0, 0, W / ratio, H / ratio);
  renderer.render(scene, shot);
  const card = el('canvas', { width: W, height: H }), ink = card.getContext('2d');
  if (!take.plain) { ink.fillStyle = getComputedStyle(document.querySelector('.vstage')).backgroundColor; ink.fillRect(0, 0, W, H); }
  ink.drawImage(canvas, 0, canvas.height - H, W, H, 0, 0, W, H);
  group.removeFromParent();
  room.removeFromParent();
  takeApart(figure);
  actor.visible = true;
  [scene.background, plain.visible] = was;
  if (world) world.visible = was[2];
  outline.value = was[3];
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, canvas.width / ratio, canvas.height / ratio);
  (take.plain ? drawnHeads : drawn).set(pic.dataset.key, card);
  if (drawnHeads.size > 160) drawnHeads.delete(drawnHeads.keys().next().value);
  card.className = 'new';
  card.onanimationend = () => { card.className = ''; };
  pic.replaceChildren(card);
  if (!ready.length) { trim('tex/'); trim('geo/'); }
  if (!take.plain) seen.unobserve(pic);
}

/* ---------- state, undo, presets ---------- */
// the starting hair and face: share codes without a head open with these, so they must never change
const START_HEAD = [{ hair: 0, tail: -1, hue: 51, face: 1000 }, { hair: 40, tail: -1, hue: 51, face: 1000 }];
const headOf = (s) => ({ hair: s.hair, tail: s.tail, hue: s.hue, face: s.face });
const startHead = (s) => JSON.stringify(headOf(s)) === JSON.stringify(START_HEAD[s.gender]);
const hasHair = (s) => M.hairs[s.gender].some(([h, t]) => h === s.hair && t === s.tail);
const fresh = (race = 0, gender = 1) => ({ race, gender, machina: false, ...START_HEAD[gender], wear: starter(gender, race), party: [], alone: false, pose: 0, bare: false, wall: ROOM.wall.start, floor: ROOM.floor.start });
function starter(gender, race = 0) {
  const wear = {};
  for (const id of charOf({ race, gender }).start) wear[M.items[id].slot] = String(id);
  return wear;
}
// the same items, in any order
const sameWear = (a, b) => { const k = (w) => JSON.stringify(Object.entries(w).sort()); return k(a) === k(b); };
let state, past = [], future = [], built = null, roomed = null;
const copy = (s) => ({ ...s, wear: { ...s.wear }, party: [...s.party] });
function change(edit) {
  const next = copy(state);
  edit(next);
  settlePose(next);
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  past.push(state);
  if (past.length > 100) past.shift();
  future = [];
  apply(next);
}
// what decides the room's size and the camera's distance
const framedBy = (s) => (s ? `${PETS.map((x) => (s.machina ? '' : s.wear[x] || ''))} ${isAlone(s)}` : `${PETS.map(() => '')} false`);
function apply(next) {
  const old = state;
  state = next;
  if (!old || old.bare !== next.bare || old.wall !== next.wall || old.floor !== next.floor || framedBy(old) !== framedBy(next)) { roomed = setRoom(next); roomed.catch(fail); }
  if (!old || old.pose !== next.pose) clock = 0;
  if (framedBy(old) !== framedBy(next)) { reframe(old); clock = 0; if (!old) look('front', true); }
  const body = build(next);
  body.catch(fail);
  built = Promise.all([body, roomed]);
  const note = built;
  loadStart();
  built.catch(() => {}).then(() => { if (note === built) loadEnd(); });
  draw();
  // the address always opens the look on screen; browsers may refuse very frequent updates
  if (old) try { history.replaceState(null, '', '#' + encode(next)); } catch { /* the next change catches up */ }
}
function step(from, to) { if (from.length) { to.push(state); apply(from.pop()); } }
function fail(e) { console.error(e); if (!M) loadEnd(); say('Some files did not load. Check your connection and try again.'); }

function wearItem(s, id) {
  const it = M.items[id];
  for (const [slot, other] of Object.entries(s.wear)) {
    const o = M.items[other];
    if ((it.covers || []).includes(slot) || (o.covers || []).includes(it.slot)) delete s.wear[slot];
  }
  s.wear[it.slot] = id;
}
function clean(s) { for (const [slot, id] of Object.entries(s.wear)) if (!M.items[id] || !canWear(M.items[id], s)) delete s.wear[slot]; return s; }

// undefined: a code from before the rooms, which gets the starting room; 0: no room
function roomOf(wall, floor) {
  const pick = (kind, n) => { const id = n + ROOM[kind].first - 1; return M.rooms[kind].some((x) => x.id === id) ? id : ROOM[kind].start; };
  return { bare: wall === 0, wall: pick('wall', wall), floor: pick('floor', floor) };
}
const whoCode = (s) => ({ race: s.race, gender: s.gender, ...(s.machina && { machina: true }), items: Object.values(s.wear).map(Number), ...(!startHead(s) && { head: headOf(s) }) });
const encode = (s) => writeGroup({ ...whoCode(s), pose: isAlone(s) ? ALONE + rideCol(s) : M.poses[s.pose].n, wall: s.bare ? 0 : s.wall - ROOM.wall.first + 1, floor: s.bare ? 0 : s.floor - ROOM.floor.first + 1 },
  seated(s).filter(([, who]) => who).map(([seat, who]) => ({ seat, ...whoCode(who) })));
// takes a link, a bare code or the name of a saved picture
function decode(text) {
  const code = text.trim().replace(/^.*#(look=)?/, '').replace(/^.*eco_/, '').replace(/( ?\(\d+\))?\.(png|jpe?g|webp)$/i, '');
  if (code.startsWith('WzE')) try { return decodeOld(code); } catch { /* a new code can start the same way */ }
  const { look, party } = readGroup(code), pose = poseNumber(look.pose), alone = pose >= ALONE, s = { ...whoFrom(look), alone, pose: Math.max(0, M.poses.findIndex((x) => x.n === pose - (alone ? ALONE : 0))), ...roomOf(look.wall, look.floor), party: [] };
  s.alone = isAlone(s);
  settlePose(s);
  delete s.wasPose;
  const seats = seatsOf(s);
  for (const p of party) if (seats.includes(p.seat)) s.party[seats.indexOf(p.seat)] = personOf(whoFrom(p));
  // no gaps: an empty seat is null, as it is after a passenger is removed
  s.party = Array.from(s.party, (p) => p || null);
  return { state: s, name: '' };
}
function whoFrom({ race, gender, machina, items, head }) {
  const s = { race, gender, machina: race === 3 && !!machina, ...START_HEAD[gender], wear: {} };
  if (head && hasHair({ gender, ...head })) Object.assign(s, { hair: head.hair, tail: head.tail });
  if (head && M.hues.some(([h]) => h === head.hue)) s.hue = head.hue;
  if (head && eyeOf(head.face)) s.face = head.face;
  // as it was made: no item pushes out another here, so a code never changes when the rules for picking items do
  for (const n of items) { const id = M.same[n] || n; if (M.items[id]) s.wear[M.items[id].slot] = String(id); }
  clean(s);
  return s;
}
// codes made before the short form kept the list position, when the list began Stand, Battle stance, Walk, Run, and three attacks (idle-right, blow, slash)
const OLD_POSE = [1, 4, 6, 7, 26, 26, 27];
function decodeOld(code) {
  const a = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
  const int = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0);
  if (!Array.isArray(a) || a[0] !== 1 || !Array.isArray(a[5])) throw new Error('bad code');
  const s = { race: int(a[1], 4), gender: int(a[2], 2), machina: false, ...START_HEAD[int(a[2], 2)], pose: a[3] in OLD_POSE ? M.poses.findIndex((p) => p.n === OLD_POSE[a[3]]) : int(a[3] + M.poses.findIndex((p) => !p.by) - OLD_POSE.length, M.poses.length), ...roomOf(a[4] ? undefined : 0), wear: {}, party: [], alone: false };
  for (const n of a[5].slice(0, 20)) { const id = M.same[n] || n; if (M.items[id]) wearItem(s, String(id)); }
  clean(s);
  return { state: s, name: String(a[6] || '').slice(0, NAME_MAX) };
}
const KEY = 'eco-viewer-presets';
// { id, name, code }; kept in memory, `opened` is the id of the one on screen
let presets = [], opened = null;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function readPresets() {
  let list;
  try { list = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or damaged: start empty */ }
  presets = (Array.isArray(list) ? list : []).filter((p) => p && typeof p.code === 'string' && typeof p.name === 'string').map(({ id, name, code }) => ({ id: id || newId(), name, code }));
}
function writePresets() {
  try { localStorage.setItem(KEY, JSON.stringify(presets)); } catch { say('Your browser is blocking storage, so presets can\'t be saved.'); }
  drawPresets();
}
const sameLook = (code, look = state) => { try { return encode(decode(code).state) === encode(look); } catch { return false; } };
const findOpened = () => { opened = (presets.find((p) => sameLook(p.code)) || {}).id || null; };
const nameTaken = (name, id) => presets.some((p) => p.id !== id && p.name.trim().toLowerCase() === name.trim().toLowerCase());
function freeName(base, from) { let n = from; while (nameTaken(`${base} ${n}`)) n++; return `${base} ${n}`; }
function addPreset(name) {
  const p = { id: newId(), name, code: encode(state) };
  presets.push(p);
  opened = p.id;
  writePresets();
  $('presets').lastChild.scrollIntoView({ block: 'nearest' });
}

/* ---------- panels ---------- */
function removeButton(it, act) {
  const b = el('button', { type: 'button', className: 'vremove', title: `Remove ${it.name}`, onclick: act });
  b.setAttribute('aria-label', b.title);
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  return b;
}
// the worn item that also takes this slot, such as a dress for Bottom or a two-handed weapon for Left hand
const coveredIn = (s, slot) => Object.values(s.wear).find((id) => (M.items[id].covers || []).includes(slot));
const coveredBy = (slot) => coveredIn(state, slot);
let slotShown = 'upper', sayTimer;
function say(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(sayTimer); sayTimer = setTimeout(() => { $('toast').hidden = true; }, 3500); }
// the game's own race and gender marks, at twice their pixel size
function mark(name) {
  const [w, h] = M.marks[name];
  return art(el('img', { alt: '', className: 'vmark', width: w * 2, height: h * 2 }), `${ASSETS}icon/${name}.webp`);
}
function chips(box, items, active, pick) {
  box.replaceChildren(...items.map(([v, label, icon]) => { const b = el('button', { type: 'button', className: 'vchip', textContent: label }); if (icon) b.prepend(mark(icon)); b.setAttribute('aria-pressed', v === active); b.onclick = () => pick(v); return b; }));
}
let posesDrawn = null;
function drawPoses() {
  // on a mount, or a partner alone: only the poses it has itself
  const alone = isAlone(state), riding = !!rideOf(state) || alone, own = alone && petOf(state).moves, has = (p) => p.by && RIDE_COLS.includes(p.n) && (!own || !!own[p.n]);
  const machina = state.machina && M.poses.map((p, i) => !!machinaPick(state, i)), kind = riding ? M.poses.filter(has).map((p) => p.n).join() : machina ? 'm' + machina.map(Number).join('') : ignited(state) ? 'ignited' : 'all';
  if (posesDrawn !== kind) {
    posesDrawn = kind;
    const groups = new Map(), rank = (g) => `${['Basic', 'Emotes'].indexOf(g) < 0 ? 2 : ['Basic', 'Emotes'].indexOf(g)} ${g}`;
    M.poses.forEach((p, i) => {
      if ((riding && !has(p)) || (machina && !machina[i]) || (p.n === IGNITION && !ignited(state))) return;
      if (!groups.has(p.group)) groups.set(p.group, []);
      const o = el('div', { className: 'vopt', tabIndex: -1, textContent: riding ? p.name.replace(' (Blow)', '') : p.name });
      o.setAttribute('role', 'option');
      o.dataset.value = i;
      groups.get(p.group).push(o);
    });
    $('posemenu').replaceChildren(...(riding ? groups.get('Basic') : [...groups].sort((a, b) => order.compare(rank(a[0]), rank(b[0]))).map(([name, opts], g) => {
      const head = el('div', { className: 'vgroup', id: `posegroup-${g}`, textContent: name }), box = el('div', {}, head, ...opts);
      head.setAttribute('role', 'presentation');
      box.setAttribute('role', 'group');
      box.setAttribute('aria-labelledby', head.id);
      return box;
    })));
  }
  poseAt = riding ? Math.max(0, M.poses.findIndex((p) => has(p) && p.n === rideCol(state))) : state.pose;
  poseText();
}
const still = matchMedia('(prefers-reduced-motion: reduce)');
// text too long for its box runs on like a ticker, stopping each time the name is back at the start
function roll(box, text) {
  unroll(box);
  if (text.scrollWidth - text.clientWidth < 1 || !text.clientWidth || still.matches) return;
  // the copy is hidden from screen readers and selection, so the name is read and copied once
  const copy = el('span', { className: 'vdup', textContent: text.textContent });
  copy.setAttribute('aria-hidden', 'true');
  text.append(copy);
  box.classList.add('run');
  const lap = copy.getBoundingClientRect().left - text.getBoundingClientRect().left, hold = 1.5, all = lap / 35 + hold;
  box.roll = text.animate([
    { offset: 0, transform: 'none' },
    { offset: hold / all, transform: 'none' },
    { offset: 1, transform: `translateX(${-lap}px)` },
  ], { duration: all * 1000, iterations: Infinity });
}
function unroll(box) {
  box.roll?.cancel();
  box.roll = null;
  box.querySelector('.vdup')?.remove();
  box.classList.remove('run');
}
let poseAt = 0;
function poseText() {
  let name = '';
  for (const o of $('posemenu').querySelectorAll('[role="option"]')) { const on = +o.dataset.value === poseAt; o.setAttribute('aria-selected', on); if (on) name = o.textContent; }
  const text = $('posetext');
  $('pose').setAttribute('aria-label', name ? `Pose: ${name}` : 'Pose');
  unroll(text.parentElement);
  if (text.textContent !== name) text.textContent = name;
  roll(text.parentElement, text);
}
// a chip's choices open above it, or below when the room above is short, one menu at a time: arrows, Home/End, PageUp/PageDown and first letters move, Enter picks, Esc or a tap outside closes
const menus = [];
function popMenu({ button, menu, root, items, current, pick }) {
  let typed = '', typedAt = 0;
  const place = () => placeMenu(button, menu), layer = 'showPopover' in menu;
  // the top layer keeps the menu above the panel and out of the 3D view's clipping
  if (layer) menu.popover = 'manual';
  let shown = false, motion = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const animate = (on) => {
    const from = motion ? getComputedStyle(menu) : null, up = menu.dataset.side === 'above';
    if (motion) { motion.onfinish = null; motion.cancel(); }
    const rest = { opacity: 1, transform: 'none' }, away = still.matches ? { opacity: 0, transform: 'none' } : { opacity: 0, transform: `translateY(${up ? 6 : -6}px) scale(0.96)` };
    const start = from ? { opacity: from.opacity, transform: from.transform } : on ? away : rest;
    motion = menu.animate([start, on ? rest : away], { duration: still.matches ? 100 : on ? 170 : 120, easing: on ? 'cubic-bezier(0.05, 0.7, 0.1, 1)' : 'cubic-bezier(0.3, 0, 1, 1)', fill: on ? 'none' : 'forwards' });
    const done = motion;
    done.onfinish = () => {
      motion = null;
      if (on) return;
      done.cancel();
      menu.hidden = true;
      if (layer && menu.matches(':popover-open')) menu.hidePopover();
    };
  };
  const open = (on, focus) => {
    if (on) for (const m of menus) if (m !== open) m(false);
    if (on === shown) return;
    shown = on;
    menu.inert = !on;
    button.setAttribute('aria-expanded', on);
    if (on) {
      menu.hidden = false;
      if (layer && !menu.matches(':popover-open')) menu.showPopover();
      place();
      const x = button.getBoundingClientRect().left - parseFloat(menu.style.left);
      menu.style.transformOrigin = `${Math.max(0, Math.min(x, menu.offsetWidth))}px ${menu.dataset.side === 'above' ? '100%' : '0'}`;
      const all = items(), b = all.find(current) || all[0];
      if (b) {
        b.focus({ preventScroll: true });
        menu.scrollTop = b.offsetTop - (menu.clientHeight - b.offsetHeight) / 2;
      }
    } else if (focus) button.focus();
    animate(on);
  };
  menus.push(open);
  button.onclick = () => open(!shown);
  button.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); open(true); } });
  menu.addEventListener('click', (e) => { const b = e.target.closest('[role="option"], [role="menuitemradio"]'); if (b) { open(false, true); pick(b); } });
  // a tap on a group name keeps the focus on the chosen row
  menu.addEventListener('mousedown', (e) => { if (!e.target.closest('[role="option"], [role="menuitemradio"]')) e.preventDefault(); });
  menu.addEventListener('keydown', (e) => {
    const all = items(), i = all.indexOf(document.activeElement), page = Math.max(1, Math.floor(menu.clientHeight / 44) - 1);
    if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); open(false, true); return; }
    let to = { ArrowDown: (i + 1) % all.length, ArrowUp: (i - 1 + all.length) % all.length, Home: 0, End: all.length - 1, PageDown: Math.min(i + page, all.length - 1), PageUp: Math.max(i - page, 0) }[e.key];
    if (to === undefined && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.key === ' ' && !typed)) {
      typed = (e.timeStamp - typedAt < 700 ? typed : '') + e.key.toLowerCase();
      typedAt = e.timeStamp;
      const from = typed.length === 1 ? i + 1 : Math.max(i, 0);
      for (let k = 0; k < all.length; k++) { const b = all[(from + k) % all.length]; if (b.textContent.toLowerCase().startsWith(typed)) { to = (from + k) % all.length; break; } }
      e.preventDefault();
    } else if ((e.key === 'Enter' || e.key === ' ') && i >= 0) { e.preventDefault(); all[i].click(); return; }
    if (to === undefined) return;
    e.preventDefault();
    all[to].focus();
  });
  addEventListener('pointerdown', (e) => { if (shown && !root.contains(e.target)) open(false); });
  addEventListener('resize', () => { if (shown) place(); });
  addEventListener('scroll', (e) => { if (shown && e.target !== menu) place(); }, true);
  new ResizeObserver(() => { if (shown) place(); }).observe(button.closest('.vstage'));
  return open;
}
// as wide as its names need, inside the window and below the site header; above the chip when it fits there or has the most room
function placeMenu(button, menu) {
  const edge = 8, gap = 8, at = button.getBoundingClientRect(), head = document.querySelector('.topbar');
  const width = document.documentElement.clientWidth, height = document.documentElement.clientHeight;
  const top = Math.max(0, head?.getClientRects().length ? head.getBoundingClientRect().bottom : 0) + edge;
  Object.assign(menu.style, { left: '0px', top: '0px', minWidth: `${at.width}px`, maxWidth: `${width - edge * 2}px`, maxHeight: 'none' });
  // offset sizes, as the open and close motion scales the menu
  const natural = menu.offsetHeight, above = at.top - gap - top, below = height - edge - at.bottom - gap;
  const up = above >= Math.min(natural, 320) || above >= below, room = Math.max(0, Math.floor(up ? above : below));
  menu.style.maxHeight = `${room}px`;
  const h = menu.offsetHeight, w = menu.offsetWidth;
  menu.style.top = `${up ? at.top - gap - h : at.bottom + gap}px`;
  menu.style.left = `${Math.max(edge, Math.min(at.left, width - edge - w))}px`;
  menu.dataset.side = up ? 'above' : 'below';
}
// every list name that does not fit rolls while in sight, except while the list moves or its text is being selected
const inView = new Set(), watched = new Set();
let moving = false, calm = 0, selected = null;
const inSight = new IntersectionObserver((all) => { for (const { target, isIntersecting } of all) { if (isIntersecting) inView.add(target); else inView.delete(target); rowRoll(target); } });
function rowRoll(b, again) {
  const box = b.querySelector('.vroll'), on = b.isConnected && inView.has(b) && !moving && b !== selected;
  if (!box) return;
  if (!on || again) { if (b.rolling) unroll(box); b.rolling = false; }
  if (on && !b.rolling) { b.rolling = true; roll(box, box.firstChild); }
}
function watchRows(list) {
  for (const b of watched) if (!b.isConnected) { watched.delete(b); inView.delete(b); inSight.unobserve(b); }
  for (const b of list.querySelectorAll('.vpick')) if (!watched.has(b) && b.querySelector('.vroll')) { watched.add(b); inSight.observe(b); }
}
function stir() {
  if (!moving) { moving = true; for (const b of inView) rowRoll(b); }
  clearTimeout(calm);
  calm = setTimeout(() => { moving = false; for (const b of inView) rowRoll(b, true); }, 600);
}
const rollAll = () => { for (const b of inView) rowRoll(b, true); };
function rowRolls(list) {
  let width = 0;
  new ResizeObserver(([e]) => { if (e.contentRect.width !== width) { width = e.contentRect.width; stir(); } }).observe(list);
}
// a div, not a button: a long press on its name selects the text for the system copy menu
function pickRow(className, ...kids) {
  const b = el('div', { className: `${className} vpick`, tabIndex: 0 }, ...kids);
  b.setAttribute('role', 'button');
  b.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); b.click(); } };
  return b;
}
const selectedRow = () => { const s = getSelection(), n = s.rangeCount && !s.isCollapsed ? s.anchorNode : null; return n ? (n.nodeType === 1 ? n : n.parentElement).closest('.vpick') : null; };
document.addEventListener('scroll', stir, { capture: true, passive: true });
document.addEventListener('selectionchange', () => { const b = selectedRow(), was = selected; if (b === was) return; selected = b; if (was) rowRoll(was); if (b) rowRoll(b); });
document.addEventListener('click', (e) => { const b = e.target.closest?.('.vpick'); if (b && selectedRow() === b) { e.stopPropagation(); e.preventDefault(); } }, true);
function draw() {
  chips($('race'), RACES.map((r, i) => [i, r, `race-${i}`]), state.race, (v) => change((s) => {
    const { ride, pet, ...worn } = s.wear, was = sameWear(starter(s.gender, s.race), worn);
    s.race = v;
    if (v !== 3) s.machina = false;
    if (was) s.wear = keepPet({ ride, pet }, starter(s.gender, v));
    clean(s);
    // a DEM wears its Bit unless something else is on its face
    if (v === 3 && !s.wear.face && !coveredIn(s, 'face')) wearItem(s, String(DEM_BIT));
  }));
  chips($('gender'), [[0, 'Male', 'gender-0'], [1, 'Female', 'gender-1']], state.gender, (v) => change((s) => {
    const { ride, pet, ...worn } = s.wear, was = sameWear(starter(s.gender, s.race), worn);
    const plainHair = s.hair === START_HEAD[s.gender].hair && s.tail === START_HEAD[s.gender].tail;
    s.gender = v;
    if (plainHair || !hasHair(s)) Object.assign(s, { hair: START_HEAD[v].hair, tail: START_HEAD[v].tail });
    if (was) s.wear = keepPet({ ride, pet }, starter(v, s.race));
    clean(s);
  }));
  $('formbox').hidden = state.race !== 3;
  // a Machina DEM has no mount or partner: the Pet tab is away until the normal form
  $('tab-ride').hidden = !!state.machina;
  if (state.machina && $('tab-ride').getAttribute('aria-selected') === 'true') $('tab-character').click();
  chips($('form'), [[false, 'Normal'], [true, 'Machina']], !!state.machina, (v) => change((s) => { s.machina = v; }));
  drawPoses();
  drawHeads();
  drawRoom();
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
  drawGear();
  drawRide();
  markPresets();
}
const icon = (it) => (!it.icon ? el('span', { className: 'vnoicon' }) : art(el('img', { alt: '', width: 32, height: 32, loading: 'lazy' }), `${ASSETS}${M.file('icon/' + it.icon)}.webp`));
// scrolls back up to where the list starts if the tab is further down
function toList(list) {
  const view = list.closest('.vpane');
  if (!list.offsetParent) return;
  view.scrollTop = Math.min(view.scrollTop, list.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop);
}
// the open inner tab tapped again: glides to the chosen item, building rows up to it first
function toPicked(list) {
  let item;
  while (!(item = list.querySelector('[aria-pressed=true]')) && list.more && list.more());
  if (!item) return;
  const view = list.closest('.vpane'), box = view.getBoundingClientRect(), at = item.getBoundingClientRect();
  // too tall for the space: its top edge shows, not its middle
  const by = at.height > box.height ? at.top - box.top - 6 : (at.top + at.bottom) / 2 - (box.top + box.bottom) / 2;
  view.scrollTo({ top: view.scrollTop + by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
/* ---------- hair and face: cards drawn live in the chosen colour ---------- */
const PARTS = [['body', 'Body', 'Race and gender'], ['hair', 'Hair', 'Hair style'], ['dye', 'Dye', 'Hair color'], ['face', 'Face', 'Face'], ['eyes', 'Eyes', 'Eye color']], drawnHeads = new Map();
let partShown = 'body', headsDrawn = '', headsSeen = null;
const thumbs = {};
// neighbouring colours sit together: by hue, then the greys from dark to light
function hueOrder(c) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255), hsl = new THREE.Color(r, g, b).getHSL({}, THREE.LinearSRGBColorSpace);
  return hsl.s < 0.17 ? 10 + hsl.l : (hsl.h + 0.06) % 1;
}
const faceOf = (id) => M.faces.find((f) => f.eyes.some((e) => e[0] === id));
// the same eye colour on another face; faces with fewer colours get the closest one
function eyeAt(f, id) {
  const now = faceOf(id), at = now.eyes.findIndex((e) => e[0] === id);
  if (now.eyes.length === f.eyes.length) return f.eyes[at][0];
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), a = rgb(now.eyes[at][2]);
  const far = (e) => rgb(e[2]).reduce((sum, v, i) => sum + (v - a[i]) ** 2, 0);
  return f.eyes.reduce((best, e) => (far(e) < far(best) ? e : best))[0];
}
function headCard(pic, key) {
  if (pic.dataset.key === key) return;
  // the last picture stays until the new one is ready
  pic.dataset.key = key;
  headsSeen.unobserve(pic);
  headsSeen.observe(pic);
}
function copyOf(from) {
  const to = el('canvas', { width: from.width, height: from.height });
  to.getContext('2d').drawImage(from, 0, 0);
  return to;
}
// a canvas can only be in one place: a second card of the same character gets a copy
function showKept(pic, kept) { pic.replaceChildren(kept.isConnected && kept.parentElement !== pic ? copyOf(kept) : kept); }
// in view: its kept picture, or a new one. Out of view: lets go of it, so hundreds of cards don't fill the memory
function headSeen(all) {
  for (const { target: pic, isIntersecting } of all) {
    pic.dataset.near = isIntersecting ? 1 : '';
    if (!isIntersecting) { pic.replaceChildren(); continue; }
    const kept = drawnHeads.get(pic.dataset.key);
    if (kept) showKept(pic, kept); else loadCard(pic);
  }
}
function drawParts() {
  const base = { ...fresh(state.race, state.gender), bare: true }, eye = faceLook(state)[1], hue = M.hues.find(([h]) => h === state.hue)[2];
  if (!$('parts').children.length) {
    headsSeen = new IntersectionObserver(headSeen, { root: $('pane-character'), rootMargin: '120px 0px' });
    $('parts').replaceChildren(...PARTS.map(([k, label, title]) => {
      const pic = el('span', { className: { hair: 'vthumb vpic', face: 'vthumb vpic', dye: 'vdot', eyes: 'vdot' }[k] || 'vrace' });
      if (k === 'hair' || k === 'face') pic.dataset.take = k;
      thumbs[k] = pic;
      const b = el('button', { type: 'button', className: 'vpart', title, onclick: () => { if (partShown === k) { toPicked($({ body: 'body', dye: 'hues', eyes: 'hues' }[k] || 'heads')); return; } partShown = k; drawHeads(); $('pane-character').scrollTop = 0; } }, pic, el('span', { textContent: label }));
      b.setAttribute('aria-label', title);
      return b;
    }));
  }
  // a Machina DEM has no hair or face to choose
  if (state.machina) partShown = 'body';
  PARTS.forEach(([k], i) => { const b = $('parts').children[i]; b.setAttribute('aria-pressed', k === partShown); b.hidden = state.machina && k !== 'body'; });
  thumbs.body.replaceChildren(mark(`race-${state.race}`));
  thumbs.dye.style.setProperty('--c', hue);
  thumbs.eyes.style.setProperty('--c', eye);
  for (const k of ['hair', 'face']) {
    const now = headOf(state);
    thumbs[k].look = () => ({ ...base, ...now });
    headCard(thumbs[k], `${k} now ${state.race} ${state.gender} ${Object.values(now).join(' ')}`);
  }
}
function drawHues() {
  const dye = partShown === 'dye', field = dye ? 'hue' : 'face';
  const colours = dye ? M.hues.map(([h, name, c]) => [h, name, c]).sort((a, b) => hueOrder(a[2]) - hueOrder(b[2])) : faceOf(state.face).eyes.map(([id], i) => [id, `Eye color ${i + 1}`, faceLook(state, id)[1]]);
  const held = document.activeElement.parentElement === $('hues') ? [...$('hues').children].indexOf(document.activeElement) : -1;
  const named = (name) => { $('huename').textContent = name; }, now = () => named(colours.find(([v]) => v === state[field])[1]);
  $('huename').hidden = !dye;
  now();
  $('hues').setAttribute('aria-label', dye ? 'Hair color' : 'Eye color');
  $('hues').replaceChildren(...colours.map(([v, name, c]) => {
    const b = el('button', { type: 'button', className: 'vhue', title: dye ? '' : name, onclick: () => change((s) => { s[field] = v; }) });
    b.onpointerenter = (e) => { if (e.pointerType === 'mouse') named(name); };
    b.onpointerleave = now;
    b.setAttribute('aria-label', name);
    b.setAttribute('aria-pressed', state[field] === v);
    b.style.setProperty('--c', c);
    return b;
  }));
  if (held >= 0 && $('hues').children[held]) $('hues').children[held].focus({ preventScroll: true });
}
function drawHeads() {
  drawParts();
  const hair = partShown === 'hair', cards = hair || partShown === 'face', hues = partShown === 'dye' || partShown === 'eyes';
  $('body').hidden = partShown !== 'body';
  $('huebox').hidden = !hues;
  $('heads').hidden = !cards;
  $('hairbox').hidden = !hair;
  if (hues) drawHues();
  if (!cards) return;
  const q = hair ? $('findhair').value.trim().toLowerCase() : '', key = `${partShown} ${state.race} ${state.gender} ${q}`;
  $('unfindhair').hidden = !$('findhair').value;
  if (headsDrawn !== key) {
    headsDrawn = key;
    for (const b of $('heads').children) if (b.now) headsSeen.unobserve(b.firstChild);
    const base = { ...fresh(state.race, state.gender), bare: true };
    $('heads').className = `vheads ${partShown}`;
    const named = (x, i) => [x, (hair ? x[2] : x.name) || `${hair ? 'Hair' : 'Face'} ${i + 1}`, hair ? x[2] : x.name];
    const rows = (hair ? M.hairs[state.gender] : M.faces).map(named).filter(([, name]) => name.toLowerCase().includes(q));
    fill($('heads'), rows, ([x, name, shown]) => {
      // an empty caption keeps unnamed tiles as tall as the named ones
      const pic = el('span', { className: 'vpic' }), cap = el('span', { textContent: shown || '' }), b = pickRow('vlook', pic, el('span', { className: 'vroll vcap' }, cap));
      b.title = shown ? '' : name;
      if (shown) b.onpointerenter = () => { b.title = cut(cap) ? shown : ''; };
      b.setAttribute('aria-label', name);
      pic.dataset.take = partShown;
      if (hair) {
        b.now = () => state.hair === x[0] && state.tail === x[1];
        pic.keyNow = () => `h${state.race} ${state.gender} ${x[0]} ${x[1]} ${state.hue}`;
        pic.look = () => ({ ...base, hair: x[0], tail: x[1], hue: state.hue, face: state.face });
        b.onclick = () => change((s) => { s.hair = x[0]; s.tail = x[1]; });
      } else {
        const own = () => eyeAt(x, state.face);
        b.now = () => x === faceOf(state.face);
        pic.keyNow = () => `f${state.race} ${state.gender} ${own()} ${state.hair} ${state.tail} ${state.hue}`;
        pic.look = () => ({ ...base, ...headOf(state), face: own() });
        b.onclick = () => change((s) => { s.face = own(); });
      }
      headCard(pic, pic.keyNow());
      return b;
    });
    if (!rows.length) $('heads').append(el('p', { className: 'vnone', textContent: 'No hair styles found.' }));
  }
  for (const b of $('heads').children) {
    if (!b.now) continue;
    b.setAttribute('aria-pressed', b.now());
    headCard(b.firstChild, b.firstChild.keyNow());
  }
  watchRows($('heads'));
}
/* ---------- pet: a partner beside the character, or a mount and who sits on it ---------- */
// 'partner', 'mount', 'rider' or the place of a passenger in state.party
let seatShown = 'partner', ridesDrawn = '', ridersSeen = null;
const PETS_AT = { partner: { slot: 'pet', label: 'Partner', many: 'partners', all: () => M.pets }, mount: { slot: 'ride', label: 'Riding', many: 'riding pets', all: () => M.rides } };
const whoKey = (who) => writeCode({ ...whoCode(who), pose: 0, wall: 0, floor: 0 });
const standing = (who) => ({ ...who, party: [], pose: 0, bare: true, wall: ROOM.wall.start, floor: ROOM.floor.start });
function whoPicture(who, take) {
  const pic = el('span', { className: take === 'hair' ? 'vthumb vpic' : 'vpic' });
  pic.dataset.take = take;
  pic.look = () => standing(who);
  const key = `${take} ${whoKey(who)}`, kept = drawnHeads.get(key);
  pic.dataset.key = key;
  if (kept) showKept(pic, kept);
  ridersSeen.observe(pic);
  return pic;
}
function sit(s, who, at) {
  if (at === 'rider') { const own = s.wear; Object.assign(s, copy({ ...who, party: s.party })); keepPet(own, s.wear); return; }
  while (s.party.length < at) s.party.push(null);
  s.party[at] = who;
}
// shows or hides the character beside its partner
function selfTile(label) {
  const on = !isAlone(state), eye = el('span', { className: 'veye' }), b = el('button', { type: 'button', className: 'vslotopen', title: on ? 'Hide character' : 'Show character' }, whoPicture(personOf(state), 'hair'), el('span', { textContent: label }));
  eye.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.5"/>${on ? '' : '<path d="M4 4l16 16"/>'}</svg>`;
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-checked', on);
  b.setAttribute('aria-label', 'Show character');
  b.onclick = () => change((s) => { s.alone = !isAlone(s); });
  return el('div', { className: `vslot ${on ? 'worn' : 'vaway'}` }, b, eye);
}
function drawRide() {
  if ($('pane-ride').hidden) return;
  if (!ridersSeen) ridersSeen = new IntersectionObserver(headSeen, { root: $('pane-ride'), rootMargin: '120px 0px' });
  const ride = rideOf(state), tiles = Object.entries(PETS_AT).map(([k, { label }]) => [k, label]), itemAt = (k) => PETS_AT[k] && M.items[state.wear[PETS_AT[k].slot]];
  if (ride && !ride.hidden) tiles.push(['rider', 'Rider']);
  if (petOf(state)) tiles.push(['self', 'Character']);
  seated(state).forEach(([n], i) => tiles.push([i, SEAT_NAMES[n]]));
  if (!tiles.some(([k]) => k === seatShown)) seatShown = petOf(state) ? 'partner' : 'mount';
  const slid = $('seats').scrollLeft, clear = $('unride'), cleared = document.activeElement === clear, focused = [...$('seats').querySelectorAll('.vslot')].findIndex((x) => x.contains(document.activeElement));
  const boxes = tiles.map(([k, label]) => {
    if (k === 'self') return selfTile(label);
    const pet = PETS_AT[k], it = itemAt(k), who = k === 'rider' ? personOf(state) : pet ? null : state.party[k], full = !!(it || who);
    const open = el('button', { type: 'button', className: 'vslotopen', title: it ? it.name : '' },
      who ? whoPicture(who, 'hair') : it ? icon(it) : el('span', { className: 'vslotmark', textContent: pet ? '–' : '+' }), el('span', { textContent: label }));
    open.setAttribute('aria-pressed', k === seatShown);
    open.setAttribute('aria-label', `${label}${full ? (it ? `: ${it.name}` : '') : ': empty'}`);
    open.onclick = () => { if (seatShown === k && !$('findride').value) { toPicked($(pet ? 'rides' : 'riders')); return; } seatShown = k; $('findride').value = ''; drawRide(); const now = $('seats').querySelectorAll('.vslot')[tiles.findIndex(([x]) => x === k)]; now.firstChild.focus({ preventScroll: true }); slideTo($('seats'), now); toList($(pet ? 'rides' : 'riders')); };
    const box = el('div', { className: `vslot${full ? ' worn' : ''}${k === 0 ? ' vnewrow' : ''}` }, open);
    if (full && k !== 'rider') box.append(removeButton({ name: it ? it.name : `passenger: ${label}` }, () => change((s) => { if (it) withPet(s); else s.party[k] = null; })));
    return box;
  }), first = tiles.filter(([k]) => typeof k === 'string').length;
  $('seats').replaceChildren(...boxes.slice(0, first), clear, ...boxes.slice(first));
  $('seats').scrollLeft = slid;
  clear.disabled = !ride && !petOf(state);
  if (focused >= 0) boxes[Math.min(focused, boxes.length - 1)].firstChild.focus({ preventScroll: true });
  else if (cleared) (clear.disabled ? boxes[0].firstChild : clear).focus({ preventScroll: true });
  const pets = PETS_AT[seatShown];
  // the search stays in its place and looks through the list below it
  const what = pets ? pets.many : 'presets';
  $('findride').placeholder = `Search ${what}`;
  $('findride').setAttribute('aria-label', `Search ${what} by name`);
  $('findride').disabled = !pets && !presets.length;
  $('unfindride').hidden = !$('findride').value;
  $('seatcount').hidden = seatShown !== 'mount';
  $('rides').hidden = !pets;
  $('riders').hidden = pets || !presets.length;
  $('noriders').hidden = pets || !!presets.length;
  if (pets) drawPets(pets); else drawRiders();
}
function drawPets({ slot, many: kind, all }) {
  const q = $('findride').value.trim().toLowerCase(), list = all(), many = slot === 'ride' ? +$('seatcount').value : 0, key = JSON.stringify([slot, q, many, state.race, state.gender]);
  if (key !== ridesDrawn) {
    ridesDrawn = key;
    const count = (id) => 1 + Object.keys(list[id].seats || {}).length;
    const rows = Object.keys(list).map((id) => [id, M.items[id]]).filter(([id, it]) => it.find.includes(q) && canWear(it, state) && (!many || count(id) === many)).sort((a, b) => order.compare(a[1].name, b[1].name));
    fill($('rides'), rows, ([id, it]) => {
      const name = el('span', { textContent: it.name }), b = pickRow('vitem', icon(it), el('span', { className: 'vroll' }, name));
      if (count(id) > 1) b.append(el('span', { className: 'vseats', textContent: `${count(id)} seats` }));
      b.onpointerenter = () => { b.title = cut(name) ? it.name : ''; };
      b.now = () => state.wear[slot] === id;
      b.onclick = () => change((s) => withPet(s, slot, s.wear[slot] === id ? null : id));
      return b;
    });
    if (!rows.length) $('rides').append(el('p', { className: 'vnone', textContent: `No ${kind} found.` }));
  }
  for (const b of $('rides').children) if (b.now) b.setAttribute('aria-pressed', b.now());
  watchRows($('rides'));
}
function drawRiders() {
  const now = seatShown === 'rider' ? personOf(state) : state.party[seatShown], at = seatShown, key = now && whoKey(now), listed = new Set(), q = $('findride').value.trim().toLowerCase();
  const held = [...$('riders').children].indexOf(document.activeElement);
  $('riders').replaceChildren(...presets.flatMap((p) => {
    if (!p.name.toLowerCase().includes(q)) return [];
    let who;
    try { who = personOf(decode(p.code).state); } catch { return []; }
    // a seat takes only the character: presets that differ in mount, passengers, room or pose are one choice, named after the first
    const id = whoKey(who);
    if (listed.has(id)) return [];
    listed.add(id);
    const on = id === key, name = el('span', { className: 'vname', textContent: p.name }), b = el('button', { type: 'button', className: 'vlook' }, whoPicture(who, 'person'), name);
    b.onpointerenter = () => { b.title = cut(name) ? p.name : ''; };
    b.setAttribute('aria-pressed', on);
    // like equipment: choosing the same one again takes it off, except the rider
    b.onclick = () => change((s) => { if (!on) sit(s, who, at); else if (at !== 'rider') s.party[at] = null; });
    return b;
  }));
  if (!$('riders').children.length) $('riders').append(el('p', { className: 'vnone', textContent: 'No presets found.' }));
  if (held >= 0 && $('riders').children[held]) $('riders').children[held].focus({ preventScroll: true });
}
let roomKind = 'wall', roomDrawn = '';
function drawRoom() {
  const off = state.bare;
  let opened = false;
  $('bare').setAttribute('aria-checked', !off);
  chips($('roomkind'), Object.entries(ROOM).map(([k, x]) => [k, x.name]), roomKind, (v) => { if (v === roomKind) toPicked($('rooms')); else { roomKind = v; drawRoom(); } });
  // the pictures stay in place while only the choice changes
  if (roomDrawn !== roomKind) {
    roomDrawn = roomKind;
    $('rooms').replaceChildren(...M.rooms[roomKind].map((x) => {
      const b = el('button', { type: 'button', className: 'vroom' }, art(el('img', { alt: '', width: 240, height: 160, loading: 'lazy' }), `${ASSETS}${M.file('room/' + x.id)}.webp`), el('span', { textContent: x.name }));
      b.dataset.id = x.id;
      b.onclick = () => change((s) => { s[roomKind] = x.id; });
      return b;
    }));
    opened = true;
  }
  for (const b of $('rooms').children) { b.disabled = off; b.setAttribute('aria-pressed', !off && +b.dataset.id === state[roomKind]); }
  for (const b of $('roomkind').children) { b.disabled = off; if (off) b.setAttribute('aria-pressed', false); }
  // a new list opens from its first row, never scrolled to the chosen one
  if (opened) toList($('rooms'));
}
let gearDrawn = '';
const order = new Intl.Collator('en', { numeric: true });
// long lists: builds the first rows, then more each time the end of them comes near
const STEP = 90, more = new Map();
function fill(list, rows, make) {
  const end = el('i', { className: 'vend' });
  let last = 0;
  if (more.has(list)) more.get(list).disconnect();
  const down = (to) => { end.before(...rows.slice(last, to).map((row) => { const b = make(row); b.setAttribute('aria-pressed', b.now()); return b; })); last = to; if (last >= rows.length) end.remove(); watchRows(list); };
  const watch = new IntersectionObserver((all) => {
    for (const { isIntersecting } of all) {
      if (!isIntersecting || !end.isConnected) continue;
      down(last + STEP);
      // still in sight after adding: look again
      if (end.isConnected) { watch.unobserve(end); watch.observe(end); }
    }
  }, { root: list.closest('.vpane'), rootMargin: '900px 0px' });
  more.set(list, watch);
  list.more = () => { if (!end.isConnected) return false; down(last + STEP); return true; };
  list.replaceChildren(end);
  down(STEP);
  if (end.isConnected) watch.observe(end);
}
// the slots of the form on show
const slotsOf = (s) => (s.machina ? DEM_SLOTS : SLOTS);
let slotsDrawn = null;
function drawGear() {
  const slid = $('slots').scrollLeft;
  const strip = $('strip'), SLOTS = slotsOf(state);
  if (!SLOTS.some(([k]) => k === slotShown)) slotShown = state.machina ? 'dbody' : 'upper';
  // another form: its row starts from the left
  const again = slotsDrawn === SLOTS;
  slotsDrawn = SLOTS;
  $('slots').replaceChildren(...SLOTS.map(([slot, name]) => {
    const id = state.wear[slot], from = id ? null : coveredBy(slot), it = M.items[id || from];
    const open = el('button', { type: 'button', className: 'vslotopen', title: it ? (from ? `Part of ${it.name}` : it.name) : '' }, it ? (it.icon ? icon(it) : el('span', { className: 'vslotmark', textContent: '✓' })) : el('span', { className: 'vslotmark', textContent: '–' }), el('span', { textContent: name }));
    open.setAttribute('aria-pressed', slot === slotShown);
    open.setAttribute('aria-label', it ? `${name}: ${from ? 'part of ' : ''}${it.name}` : `${name}: empty`);
    open.onclick = () => { if (slotShown === slot && !$('find').value) { toPicked($('gear')); return; } slotShown = slot; $('find').value = ''; drawGear(); const now = $('slots').children[SLOTS.findIndex(([k]) => k === slot)]; now.firstChild.focus({ preventScroll: true }); slideTo($('slots'), now); toList($('gear')); };
    const box = el('div', { className: 'vslot' }, open);
    if (from) box.classList.add('covered');
    if (id) {
      box.classList.add('worn');
      const off = removeButton(it, () => { change((s) => { delete s.wear[slot]; }); $('slots').children[SLOTS.findIndex(([k]) => k === slot)].firstChild.focus({ preventScroll: true }); });
      box.append(off);
    }
    return box;
  }), strip);
  strip.disabled = !SLOTS.some(([slot]) => state.wear[slot]);
  $('slots').scrollLeft = again ? slid : 0;
  const q = $('find').value.trim().toLowerCase(), job = $('job').value;
  $('unfind').hidden = !$('find').value;
  // drawn when its tab opens
  if ($('pane-equipment').hidden) return;
  // a covered slot lists the item that covers it first, so its name and a way to take it off are there too
  const cover = q ? null : coveredBy(slotShown), key = JSON.stringify([q || slotShown, job, state.race, state.gender, !!state.machina, cover]);
  if (key !== gearDrawn) {
    gearDrawn = key;
    const rows = Object.entries(M.items).filter(([id, it]) => (q ? SLOTS.some(([k]) => k === it.slot) && it.find.includes(q) : it.slot === slotShown) && id !== cover && canWear(it, state) && (!job || it.jobs[0] === 'ALL' || it.jobs.includes(job)))
      .sort((a, b) => order.compare(a[1].name, b[1].name));
    if (cover) rows.unshift([cover, M.items[cover]]);
    fill($('gear'), rows, ([id, it]) => {
      const name = el('span', { textContent: it.name }), b = pickRow('vitem', icon(it), el('span', { className: 'vroll' }, name));
      b.onpointerenter = () => { b.title = cut(name) ? it.name : ''; };
      b.now = () => state.wear[it.slot] === id;
      b.onclick = () => change((s) => { if (state.wear[it.slot] === id) delete s.wear[it.slot]; else wearItem(s, id); });
      return b;
    });
    if (!rows.length) $('gear').append(el('p', { className: 'vnone', textContent: 'No items found.' }));
  }
  for (const b of $('gear').children) if (b.now) b.setAttribute('aria-pressed', b.now());
  watchRows($('gear'));
}
// is this name cut with …? asked on hover, because the panel's width decides
const cut = (name) => name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight + 1;
const NAME_MAX = 100;
// one dialog for every question: gives the typed text ('' without a text box), or null when closed; `check` returns what is wrong
function ask({ title, yes, text, hint = '', max = NAME_MAX, danger = false, readOnly = false, swap, check = () => '' }) {
  const box = $('ask'), input = $('asktext'), typed = text !== undefined;
  $('asktitle').textContent = title;
  Object.assign($('askyes'), { textContent: yes, disabled: false });
  $('askyes').classList.toggle('danger', danger);
  $('askno').hidden = readOnly;
  $('askwrong').textContent = '';
  $('askswap').hidden = !swap;
  $('askswap').replaceChildren(...(swap ? swap.map(lookPicture) : []));
  Object.assign(input, { hidden: !typed, value: text || '', placeholder: hint, readOnly });
  if (max) input.maxLength = max; else input.removeAttribute('maxlength');
  const ready = () => { $('askwrong').textContent = ''; $('askyes').disabled = typed && !input.value.trim(); };
  // the box grows with the text; Enter answers instead of starting a new line
  const grow = () => { input.style.height = 'auto'; input.style.height = `${input.scrollHeight + 2}px`; };
  input.oninput = () => { if (/[\r\n]/.test(input.value)) input.value = input.value.replace(/[\r\n]+/g, max ? ' ' : ''); ready(); grow(); };
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('askyes').click(); } };
  ready();
  return new Promise((done) => {
    let answer = null;
    box.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const value = typed ? input.value.trim() : '', wrong = typed && !value ? ' ' : check(value);
      if (wrong) { $('askwrong').textContent = wrong; input.focus(); return; }
      answer = value;
      box.close();
    };
    $('askno').onclick = () => box.close();
    let outside = false;
    box.onpointerdown = (e) => { outside = e.target === box; };
    box.onclick = (e) => { if (outside && e.target === box) box.close(); };
    box.onclose = () => done(answer);
    box.showModal();
    if (typed) { grow(); input.focus(); input.select(); } else $('askno').focus();
  });
}
// a picture of a look for the dialog: a copy of its card if there is one, otherwise drawn now
function lookPicture([label, code]) {
  const pic = el('span', { className: 'vpic' }), key = [...drawn.keys()].find((k) => k.endsWith(` ${code}`));
  if (key) {
    pic.append(copyOf(drawn.get(key)));
  } else {
    Object.assign(pic.dataset, { code, key: `ask ${code}`, near: 1 });
    // loads once the dialog is on the page
    setTimeout(() => loadCard(pic));
  }
  return el('figure', {}, pic, el('figcaption', { textContent: label }));
}
const askName = (title, text, id) => ask({ title, text, yes: 'Save', hint: 'Preset name', check: (n) => (nameTaken(n, id) ? 'You already have a preset with this name.' : '') });
const PRESET_ICONS = {
  Update: 'M4.5 6a1.5 1.5 0 0 1 1.5-1.5h10l3.5 3.5v10a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18zM8 4.5v4.5h7V4.5M7.5 19.5v-6h9v6',
  Rename: 'M4.5 19.5l1-4.2L16.2 4.6a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.7 18.5zM14 6.8l3.2 3.2',
  Share: 'M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4L12 18.4',
  Delete: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 10.5v5.5M14 10.5v5.5',
};
function drawPresets() {
  const at = document.activeElement.closest('.vpreset'), part = at && document.activeElement.className.split(' ').pop(), was = at && at.dataset.id;
  $('presets').replaceChildren(...presets.map((p) => {
    const act = (name, title, run) => {
      const b = el('button', { type: 'button', className: `vact ${name.toLowerCase()}`, title, onclick: run });
      b.setAttribute('aria-label', `${title}: ${p.name}`);
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PRESET_ICONS[name]}"/></svg>`;
      return b;
    };
    const pic = el('span', { className: 'vpic' });
    pic.dataset.code = p.code;
    pic.dataset.key = `${p.id} ${p.code}`;
    if (drawn.has(pic.dataset.key)) pic.append(drawn.get(pic.dataset.key));
    else pic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0z"/></svg>';
    const name = el('span', { className: 'vname', textContent: p.name });
    const open = el('button', { type: 'button', className: 'vopen' }, pic, name);
    open.onpointerenter = () => { open.title = cut(name) ? p.name : ''; };
    open.onclick = () => {
      let look;
      try { look = decode(p.code).state; } catch { say('This preset can\'t be read.'); return; }
      opened = p.id;
      change((s) => Object.assign(s, look));
      markPresets();
    };
    const row = el('li', { className: 'vpreset' }, open, el('span', { className: 'vacts' },
      act('Update', 'Replace with the current look', async () => {
        if (await ask({ title: `Replace ${p.name} with the current look?`, yes: 'Replace', swap: [['Before', p.code], ['After', encode(state)]] }) === null) return;
        p.code = encode(state);
        opened = p.id;
        writePresets();
        focusPreset(p.id);
      }),
      act('Rename', 'Rename', async () => { const n = await askName('Rename preset', p.name, p.id); if (n) { p.name = n; writePresets(); focusPreset(p.id); } }),
      act('Share', 'Copy link', (e) => share(encode(decode(p.code).state), e.currentTarget)),
      act('Delete', 'Delete', async () => {
        if (await ask({ title: `Delete ${p.name}?`, yes: 'Delete', danger: true }) === null) return;
        presets = presets.filter((x) => x.id !== p.id);
        if (opened === p.id) opened = null;
        writePresets();
        $('keep').focus({ preventScroll: true });
      })));
    row.dataset.id = p.id;
    return row;
  }));
  drawRide();
  if (!presets.length) $('presets').append(el('li', { className: 'vnone', textContent: 'No presets yet.' }));
  for (const key of drawn.keys()) if (!presets.some((p) => key === `${p.id} ${p.code}`)) drawn.delete(key);
  watchCards();
  markPresets();
  // the rows are new: put the keyboard back where it was
  if (was) { const row = [...$('presets').children].find((x) => x.dataset.id === was), b = row && row.querySelector('.' + part); if (b && !b.hidden) b.focus({ preventScroll: true }); }
}
function focusPreset(id) { const row = [...$('presets').children].find((x) => x.dataset.id === id); if (row) row.firstChild.focus({ preventScroll: true }); }
// green for the opened preset; every preset that differs from the current look can be replaced with it
function markPresets() {
  for (const row of $('presets').querySelectorAll('.vpreset')) {
    const p = presets.find((x) => x.id === row.dataset.id), on = p.id === opened;
    row.classList.toggle('on', on);
    row.firstChild.setAttribute('aria-pressed', on);
    row.querySelector('.update').hidden = sameLook(p.code);
  }
}
// a short answer right above the button that was pressed
let tipTimer;
function tell(button, text) {
  const tip = $('tip'), hide = () => { clearTimeout(tipTimer); tip.classList.remove('on'); removeEventListener('scroll', hide, true); removeEventListener('resize', hide); };
  hide();
  tip.textContent = text;
  const at = button.getBoundingClientRect(), wide = tip.offsetWidth, left = Math.min(innerWidth - wide - 8, Math.max(8, at.left + at.width / 2 - wide / 2));
  Object.assign(tip.style, { left: `${left}px`, top: `${Math.max(8, at.top - tip.offsetHeight - 10)}px` });
  tip.style.setProperty('--point', `${at.left + at.width / 2 - left}px`);
  tip.classList.add('on');
  addEventListener('scroll', hide, true);
  addEventListener('resize', hide);
  tipTimer = setTimeout(hide, 1800);
}
// the button's icon turns into a tick for as long as the answer shows
const ticks = new WeakMap();
function tick(button) {
  clearTimeout(ticks.get(button));
  button.querySelector('.vtick')?.remove();
  button.insertAdjacentHTML('beforeend', '<svg class="vtick" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>');
  button.classList.add('done');
  ticks.set(button, setTimeout(() => { button.classList.remove('done'); ticks.set(button, setTimeout(() => button.querySelector('.vtick')?.remove(), 200)); }, 1800));
}
async function share(code, button) {
  const link = location.href.split('#')[0] + '#' + code;
  try { await navigator.clipboard.writeText(link); tell(button, 'Link copied'); tick(button); } catch { ask({ title: 'Copy this link', text: link, yes: 'Close', max: 0, readOnly: true }); }
}

/* ---------- panel size: width beside the viewer, height below it on small screens ---------- */
const SIZE_KEY = 'eco-viewer-panel';
const LIMITS = { wide: { viewer: 420, side: 460 }, stacked: { viewer: 180, side: 200 }, short: { viewer: 300, side: 280 } };
let sideShare = {};
try { sideShare = JSON.parse(localStorage.getItem(SIZE_KEY)) || {}; } catch { /* storage blocked: the size lasts for this visit */ }
function splitter() {
  const app = document.querySelector('.vapp'), bar = $('split'), panel = document.querySelector('.vpanel');
  const mode = () => (STACKED.matches ? 'stacked' : NARROW.matches ? 'short' : 'wide');
  const room = () => (STACKED.matches ? app.clientHeight - bar.offsetHeight : app.clientWidth - bar.offsetWidth);
  const now = () => (STACKED.matches ? panel.offsetHeight : panel.offsetWidth);
  const range = () => {
    const { viewer, side } = LIMITS[mode()], all = room();
    // a window too small for both minimums is shared in the same proportion
    return all < viewer + side ? [all * side / (viewer + side), all * side / (viewer + side)] : [side, all - viewer];
  };
  const put = () => {
    app.style.removeProperty('--side');
    const share = sideShare[mode()], [lo, hi] = range(), want = share > 0 && share < 1 ? share * room() : now();
    app.style.setProperty('--side', `${Math.round(Math.min(hi, Math.max(lo, want)))}px`);
    bar.setAttribute('aria-orientation', STACKED.matches ? 'horizontal' : 'vertical');
    bar.setAttribute('aria-valuemin', Math.round(lo));
    bar.setAttribute('aria-valuemax', Math.round(hi));
    bar.setAttribute('aria-valuenow', now());
  };
  const keep = () => { try { localStorage.setItem(SIZE_KEY, JSON.stringify(sideShare)); } catch { /* as above */ } };
  const set = (px) => { const [lo, hi] = range(); sideShare[mode()] = Math.min(hi, Math.max(lo, px)) / room(); put(); };
  let from = null;
  bar.onpointerdown = (e) => {
    if (e.button !== 0) return;
    from = { at: STACKED.matches ? e.clientY : e.clientX, px: now(), id: e.pointerId };
    bar.setPointerCapture(e.pointerId);
    bar.classList.add('held');
    app.classList.add('sizing');
  };
  bar.onpointermove = (e) => { if (from && e.pointerId === from.id) set(from.px + from.at - (STACKED.matches ? e.clientY : e.clientX)); };
  bar.onpointerup = bar.onpointercancel = () => { if (!from) return; from = null; bar.classList.remove('held'); app.classList.remove('sizing'); keep(); };
  bar.ondblclick = () => { delete sideShare[mode()]; put(); keep(); };
  bar.onkeydown = (e) => {
    const step = { ArrowLeft: 24, ArrowUp: 24, ArrowRight: -24, ArrowDown: -24 }[e.key];
    if (step) { e.preventDefault(); set(now() + step); keep(); }
  };
  new ResizeObserver(put).observe(app);
  put();
}

// a row that scrolls sideways when it does not fit: swipe, wheel or mouse drag, with a fade where there is more
function slider(row) {
  row.classList.add('vslide');
  const edges = () => {
    row.classList.toggle('before', row.scrollLeft > 1);
    row.classList.toggle('after', row.scrollLeft < row.scrollWidth - row.clientWidth - 1);
  };
  row.addEventListener('scroll', edges, { passive: true });
  new ResizeObserver(edges).observe(row);
  new MutationObserver(edges).observe(row, { childList: true });
  row.addEventListener('wheel', (e) => {
    if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    e.preventDefault();
    row.scrollLeft += e.deltaY;
  }, { passive: false });
  let from = null;
  row.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) from = { x: e.clientX, left: row.scrollLeft, moved: false }; });
  row.addEventListener('pointermove', (e) => {
    if (!from) return;
    if (!from.moved && Math.abs(e.clientX - from.x) < 5) return;
    // capturing only once it moves keeps a plain click on the button
    if (!from.moved) { from.moved = true; row.setPointerCapture(e.pointerId); }
    row.scrollLeft = from.left - (e.clientX - from.x);
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { from = null; });
  edges();
}
function slideTo(row, item) {
  const a = row.getBoundingClientRect(), b = item.getBoundingClientRect();
  row.scrollTo({ left: row.scrollLeft + b.left + b.width / 2 - a.left - a.width / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

const FORMATS = { png: { name: 'PNG', type: 'image/png', alpha: true }, jpg: { name: 'JPG', type: 'image/jpeg', alpha: false }, webp: { name: 'WebP', type: 'image/webp', alpha: true } };
// a browser that cannot write WebP (Safari) would hand back a PNG
if (!document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')) delete FORMATS.webp;
const SHAPES = [[1, '1:1', 'Square'], [3 / 4, '3:4', 'Portrait'], [4 / 3, '4:3', 'Landscape'], [16 / 9, '16:9', 'Wide']];
// a file name has a limit of 255: a very long group code leaves the passengers out
const fileCode = () => { const code = encode(state); return code.length > 240 ? code.split('-')[0] : code; };
const picture = { shape: 1, size: 1000, format: 'png', clear: false };
const seeThrough = () => picture.clear && FORMATS[picture.format].alpha;
function drawExport() {
  chips($('shape'), SHAPES.map(([v, label]) => [v, label]), picture.shape, (v) => { picture.shape = v; drawExport(); });
  for (const [i, b] of [...$('shape').children].entries()) { b.title = SHAPES[i][2]; b.setAttribute('aria-label', `${SHAPES[i][2]} ${SHAPES[i][1]}`); }
  chips($('px'), [[1000, '1000 px'], [2000, '2000 px']], picture.size, (v) => { picture.size = v; drawExport(); });
  chips($('format'), Object.entries(FORMATS).map(([k, f]) => [k, f.name]), picture.format, (v) => { picture.format = v; drawExport(); });
  chips($('backdrop'), [[false, 'Scene'], [true, 'Transparent']], seeThrough(), (v) => { picture.clear = v; drawExport(); });
  $('backdrop').lastChild.disabled = !FORMATS[picture.format].alpha;
  $('preview').classList.toggle('solid', !FORMATS[picture.format].alpha);
}

function tabs() {
  const all = [...document.querySelectorAll('[role=tab]')];
  const show = (t) => {
    const again = t.getAttribute('aria-selected') === 'true';
    for (const x of all) {
      x.setAttribute('aria-selected', x === t);
      x.tabIndex = x === t ? 0 : -1;
      $(x.getAttribute('aria-controls')).hidden = x !== t;
    }
    const list = { 'tab-character': 'heads', 'tab-equipment': 'gear', 'tab-ride': 'rides', 'tab-scenes': 'rooms' }[t.id];
    if (list === 'gear') drawGear();
    // opens at the kind that is out
    if (list === 'rides') { if (PETS_AT[seatShown]) seatShown = rideOf(state) ? 'mount' : petOf(state) ? 'partner' : seatShown; drawRide(); }
    // the open tab tapped again glides back to the top; another tab opens at its top at once
    $(t.getAttribute('aria-controls')).scrollTo({ top: 0, behavior: again && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  };
  for (const t of all) {
    t.onclick = () => show(t);
    t.onkeydown = (e) => {
      const shown = all.filter((x) => !x.hidden), at = shown.indexOf(t);
      const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: shown.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = shown[(to + shown.length) % shown.length];
      show(next);
      next.focus();
    };
  }
  slider($('slots'));
  slider($('seats'));
  show(all[0]);
}

function wire() {
  splitter();
  tabs();
  drawExport();
  popMenu({ button: $('pose'), menu: $('posemenu'), root: $('pose').parentElement, items: () => [...$('posemenu').querySelectorAll('[role="option"]')], current: (o) => o.getAttribute('aria-selected') === 'true', pick: (o) => { poseAt = +o.dataset.value; poseText(); change((s) => { s.pose = poseAt; delete s.wasPose; }); } });
  let poseWidth = 0;
  new ResizeObserver(([e]) => { if (e.contentRect.width !== poseWidth) { poseWidth = e.contentRect.width; poseText(); } }).observe($('posetext').parentElement);
  still.onchange = () => { poseText(); rollAll(); };
  document.fonts?.ready.then(() => { poseText(); rollAll(); });
  rowRolls($('gear'));
  rowRolls($('rides'));
  rowRolls($('heads'));
  $('bare').onclick = () => change((s) => { s.bare = !s.bare; });
  $('find').oninput = () => { drawGear(); toList($('gear')); };
  $('job').append(...Object.entries(M.jobNames).sort((a, b) => order.compare(a[1], b[1])).map(([value, textContent]) => el('option', { value, textContent })));
  $('job').onchange = () => { $('job').classList.toggle('on', !!$('job').value); drawGear(); toList($('gear')); };
  $('findhair').oninput = () => { drawHeads(); toList($('heads')); };
  $('unfindhair').onclick = () => { $('findhair').value = ''; drawHeads(); toList($('heads')); $('findhair').focus({ preventScroll: true }); };
  $('unfind').onclick = () => { $('find').value = ''; drawGear(); toList($('gear')); $('find').focus({ preventScroll: true }); };
  $('unride').onclick = () => { if (!PETS_AT[seatShown]) seatShown = 'mount'; change((s) => { withPet(s); s.party = []; }); };
  // takes off what the form on show wears, and keeps the rest
  $('strip').onclick = () => change((s) => { const keep = new Set(slotsOf(s).map(([k]) => k)); s.wear = Object.fromEntries(Object.entries(s.wear).filter(([k]) => !keep.has(k))); });
  $('findride').oninput = () => { drawRide(); toList($(PETS_AT[seatShown] ? 'rides' : 'riders')); };
  $('unfindride').onclick = () => { $('findride').value = ''; drawRide(); toList($(PETS_AT[seatShown] ? 'rides' : 'riders')); $('findride').focus({ preventScroll: true }); };
  $('seatcount').onchange = () => { $('seatcount').classList.toggle('on', !!$('seatcount').value); drawRide(); toList($('rides')); };
  $('keepride').onclick = () => $('keep').onclick();
  const root = document.documentElement, full = $('full');
  const showFull = (on) => {
    root.classList.toggle('vfull', on);
    full.classList.toggle('on', on);
    full.title = on ? 'Exit full screen' : 'Full screen';
    full.setAttribute('aria-label', full.title);
    full.setAttribute('aria-pressed', on);
  };
  full.onclick = async () => {
    if (root.classList.contains('vfull')) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      showFull(false);
      return;
    }
    showFull(true);
    // refused or missing (iPhone Safari): the class still fills the window
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) showFull(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('vfull') && !document.fullscreenElement && !document.querySelector('dialog[open]')) showFull(false); });
  $('undo').onclick = () => step(past, future);
  $('redo').onclick = () => step(future, past);
  const setPlay = (on) => { playing = on; $('play').setAttribute('aria-label', on ? 'Pause' : 'Play'); $('play').classList.toggle('on', on); $('player').classList.toggle('paused', !on); };
  $('play').onclick = () => setPlay(!playing);
  $('seek').oninput = (e) => { setPlay(false); clock = +e.target.value; };
  setPlay(true);
  popMenu({ button: $('angle'), menu: $('anglemenu'), root: $('angles'), items: () => [...$('anglemenu').children], current: (b) => b.getAttribute('aria-checked') === 'true', pick: (b) => look(b.dataset.view) });
  const showCamera = (on) => {
    $('camera').classList.toggle('off', !on);
    $('camtoggle').classList.toggle('on', on);
    $('camtoggle').title = on ? 'Hide camera buttons' : 'Show camera buttons';
    $('camtoggle').setAttribute('aria-label', $('camtoggle').title);
  };
  let cameraShown = false;
  try { cameraShown = localStorage.getItem('eco-viewer-camera') === 'on'; } catch { /* storage blocked: hidden */ }
  showCamera(cameraShown);
  // both bottom bars fold away to show the whole character
  const showBars = (on) => {
    $('bars').classList.toggle('low', !on);
    for (const id of ['player', 'angles']) $(id).inert = !on;
    if (!on) for (const m of menus) m(false);
    const b = $('barstoggle');
    b.title = on ? 'Hide controls' : 'Show controls';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-expanded', on);
    b.classList.toggle('on', on);
  };
  let barsShown = false;
  try { barsShown = localStorage.getItem('eco-viewer-bars') === 'on'; } catch { /* storage blocked: folded */ }
  showBars(barsShown);
  $('barstoggle').onclick = () => {
    $('barstoggle').classList.add('live');
    const on = $('bars').classList.contains('low');
    showBars(on);
    try { localStorage.setItem('eco-viewer-bars', on ? 'on' : 'off'); } catch { /* lasts for this visit */ }
  };
  $('camtoggle').onclick = () => {
    const on = $('camera').classList.contains('off');
    $('camera').classList.add('moving');
    $('camtoggle').classList.add('live');
    showCamera(on);
    try { localStorage.setItem('eco-viewer-camera', on ? 'on' : 'off'); } catch { /* lasts for this visit */ }
  };
  // the arrows turn the character or move the camera
  let sliding = false;
  const ARROWS = { up: ['Look from higher', 'Move up'], left: ['Turn left', 'Move left'], right: ['Turn right', 'Move right'], down: ['Look from lower', 'Move down'] };
  const slides = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };
  const showMode = () => {
    $('cammode').classList.toggle('move', sliding);
    $('cammode').title = sliding ? 'Switch arrows to turn' : 'Switch arrows to move';
    $('cammode').setAttribute('aria-label', $('cammode').title);
    for (const [k, names] of Object.entries(ARROWS)) { const b = document.querySelector(`[data-move="${k}"]`); b.title = names[+sliding]; b.setAttribute('aria-label', b.title); }
  };
  showMode();
  $('cammode').onclick = () => { sliding = !sliding; showMode(); };
  const moves = { left: [-0.2, 0, 1], right: [0.2, 0, 1], up: [0, -0.07, 1], down: [0, 0.07, 1], in: [0, 0, 0.88], out: [0, 0, 1.14] };
  for (const b of document.querySelectorAll('[data-move]')) {
    let timer;
    const stop = () => clearInterval(timer), part = (n) => (sliding && slides[b.dataset.move] ? slide(...slides[b.dataset.move].map((v) => v * 0.06 / n)) : nudge(...moves[b.dataset.move].map((v, i) => (i === 2 ? v ** (1 / n) : v / n)))), go = () => part(4);
    b.onpointerdown = () => { stop(); go(); timer = setInterval(go, 33); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
    b.onclick = (e) => { if (e.detail === 0) part(1); };
  }
  $('save').onclick = async () => {
    const blob = await exportImage(picture.size, seeThrough(), FORMATS[picture.format].type), a = el('a', { href: URL.createObjectURL(blob), download: `eco_${fileCode()}.${picture.format}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  $('keep').onclick = async () => { const n = await askName('Save preset', freeName('Preset', presets.length + 1)); if (n) addPreset(n); };
  $('sharenow').onclick = () => share(encode(state), $('sharenow'));
  // the clipboard only takes PNG
  $('copyimage').hidden = !(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write);
  $('copyimage').onclick = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': exportImage(picture.size, seeThrough()) })]); tell($('copyimage'), 'Image copied'); tick($('copyimage')); } catch (e) { console.error(e); tell($('copyimage'), 'Couldn\'t copy the image'); }
  };
  $('load').onclick = async () => {
    const c = await ask({ title: 'Import', text: '', yes: 'Import', hint: 'Link or code', max: 0, check: (v) => { try { decode(v); return ''; } catch { return 'That code can\'t be read.'; } } });
    if (!c) return;
    const d = decode(c);
    const had = presets.find((p) => sameLook(p.code, d.state));
    let name;
    if (!had) {
      name = await askName('Save preset', d.name ? (nameTaken(d.name) ? freeName(d.name.slice(0, NAME_MAX - 4), 2) : d.name) : freeName('Preset', presets.length + 1));
      if (!name) return;
    }
    change((s) => Object.assign(s, d.state));
    if (had) { opened = had.id; markPresets(); } else addPreset(name);
    const card = [...$('presets').children].find((x) => x.dataset.id === opened);
    card.scrollIntoView({ block: 'nearest' });
    focusPreset(opened);
    // after the scroll has settled, which would close the answer
    requestAnimationFrame(() => requestAnimationFrame(() => tell(card, had ? 'Already in your presets' : 'Preset imported')));
  };
  addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.target.matches('input, textarea')) return;
    e.preventDefault();
    if (e.shiftKey) step(future, past); else step(past, future);
  });
}

async function start() {
  // outside the viewer's own box, so it is placed by the window
  document.body.append($('tip'));
  // the lists always come with the page itself: R2 sends one large file slowly
  // they are about 2.8 MB and take the first part of the loading bar
  let got = 0;
  M = openData(JSON.parse(new TextDecoder().decode(await fetchBin(document.documentElement.dataset.look, `${HOME}assets/`, (n) => { got += n; progress(0.35 * Math.min(1, got / 2.8e6)); }))));
  load.from = load.at;
  wire();
  resources({ M, ASSETS, sizesFile: `${HOME}assets/${document.documentElement.dataset.sizes}`, slots: SLOTS, demSlots: DEM_SLOTS, say });
  size();
  look('front', true);
  let first = fresh();
  if (location.hash.length > 1) try { first = decode(location.hash).state; } catch { say('That share link can\'t be read.'); }
  readPresets();
  apply(first);
  findOpened();
  drawPresets();
  addEventListener('storage', (e) => { if (e.key === KEY) { readPresets(); drawPresets(); } });
  addEventListener('hashchange', () => { try { const d = decode(location.hash); change((s) => Object.assign(s, d.state)); findOpened(); markPresets(); } catch { say('That share link can\'t be read.'); } });
  requestAnimationFrame(frame);
}
// for automated checks
window.viewer = { change, look, exportImage, encode, decode, fresh, codes: (s = state) => lookCodes(s), anims: () => shown && shown.parts.map((x) => `${x.code}:${x.anim && x.anim.name}${x.slot ? '@' + x.slot : ''}`), get state() { return state; }, get bytes() { return bytes; }, get pending() { return pending; }, get M() { return M; },
  // the size of every drawn part of a look, in game units
  async probe(s, ms = 0) {
    const figure = assemble(await loadParts(s), new THREE.Group()), v = new THREE.Vector3(), out = [];
    pose(ms, figure);
    for (const p of allParts(figure)) {
      const box = new THREE.Box3(), meshes = p.objects.filter((o) => o.visible && !o.userData.edge);
      for (const o of meshes) for (let i = 0, n = o.geometry.attributes.position.count; i < n; i += 1 + (n >> 7)) box.expandByPoint(o.applyBoneTransform(i, v.fromBufferAttribute(o.geometry.attributes.position, i)));
      out.push({ col: p.col, code: p.code, meshes: meshes.length, wanted: p.geo.meshes.length, box: meshes.length ? [...box.min.toArray(), ...box.max.toArray()].map(Math.round) : null });
    }
    takeApart(figure);
    trim('tex/');
    trim('geo/');
    return out;
  },
  freeze(ms) { $('seek').value = ms; $('seek').oninput({ target: { value: ms } }); }, turn(deg) { VIEWS.test = [deg, 78, 4.3]; look('test', true); }, get duration() { return duration; }, get cam() { return { y: camera.position.y, z: camera.position.z, up: 90 - THREE.MathUtils.radToDeg(controls.getPolarAngle()), yaw: THREE.MathUtils.radToDeg(actor.rotation.y) }; } };
start().catch(fail);
