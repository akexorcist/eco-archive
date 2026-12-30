// Plays the Effect items (tools/viewer_effects.py): glows, bubbles, speech bubbles and small companions around a character.
// Everything is worked out from the time alone, so a paused view, a preset card and a saved picture need nothing remembered.
import * as THREE from 'three';

const FPS = 30, RAD = Math.PI / 180;
// what a node can do, by the game's numbers
const COLOUR = 1, TURN = 2, SIZE = 3, PARTICLES = 4, PATH = 6, PULL = 8, PLACE = 10, FLIGHT = 12;
// how a node faces (n.m): nothing the camera, 4 its own way, 5 its own way on the point that holds it
const ON_POINT = 5;
// places on the character that are not named points, in cm above its feet
const TOP = 150, MIDDLE = 75;
// sprites are drawn this much nearer to the camera than they are, unless a node says otherwise
const NEARER = 50;
const ADD = 1, CUT = 0;

const quads = `attribute vec3 corner; attribute vec4 tint; uniform float facing; uniform float nearer; varying vec2 at; varying vec4 colour;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  float unit = length(modelMatrix[0].xyz), away = length(p.xyz);
  p.xyz -= p.xyz / away * min(nearer * unit, away * 0.6);
  p.xyz += facing > 0.5 ? corner * unit : mat3(modelViewMatrix) * corner;
  at = uv; colour = tint;
  gl_Position = projectionMatrix * p;
}`;
const shape = `uniform vec4 tint; varying vec2 at; varying vec4 colour;
void main() { at = uv; colour = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// colours are mixed as the game mixes them, on the screen's own values
const paint = `uniform sampler2D map; uniform float cut; uniform float glow; uniform float solid; varying vec2 at; varying vec4 colour;
void main() {
  vec4 t = texture2D(map, at);
  if (t.a < cut) discard;
  float a = mix(t.a, 1.0, solid) * colour.a;
  vec3 c = min(linearToOutputTexel(vec4(t.rgb, 1.0)).rgb * colour.rgb, 1.0) * a;
  gl_FragColor = vec4(c, mix(a, max(c.r, max(c.g, c.b)), glow));
}`;
const material = (vertexShader, map, { glow = false, cut = 0, solid = false }, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: paint,
  uniforms: { map: { value: map }, cut: { value: cut }, glow: { value: +glow }, solid: { value: +solid }, ...uniforms },
  transparent: true, depthWrite: cut > 0, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: glow ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });

// always the same number between 0 and 1 for the same particle
function chance(a, b, c) {
  let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  h = Math.imul(h ^ h >>> 16, 2246822519);
  return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
const mix = (a, b, f) => a + (b - a) * f;
const euler = new THREE.Euler(), matrix = new THREE.Matrix4(), other = new THREE.Matrix4(), point = new THREE.Vector3();
// the game turns by z, then x, then y
const turned = (x, y, z, to) => to.makeRotationFromEuler(euler.set(x, y, z, 'YXZ'));
// the game's z axis points the other way
const MIRROR = new THREE.Matrix4().makeScale(1, 1, -1);

// a node at frame `t` of its parent's time; null while it is not there
function stateOf(n, t, parent, points) {
  if ((n.o || !parent) && n.l > 0) t %= n.l;
  if (t < n.f || t > n.l) return null;
  const s = { t, at: parent ? [...parent.at] : [0, 0, 0], turn: [0, 0, 0], size: [1, 1, 1], colour: [1, 1, 1, 1], nearer: NEARER, play: 0, held: null };
  for (const k of n.t || []) {
    const [kind, first, last, ...w] = k;
    // a finished colour, turn or size stays; a finished movement gives way to the next one
    if (t < first || (t >= last && last < n.l && (kind === PATH || kind === PLACE || kind === FLIGHT))) continue;
    const ran = Math.min(t, last) - first, f = last > first ? ran / (last - first) : 0;
    if (kind === COLOUR) s.colour = [mix(w[2], w[3], f), mix(w[4], w[5], f), mix(w[6], w[7], f), mix(w[0], w[1], f)];
    else if (kind === TURN) for (let i = 0; i < 3; i++) s.turn[i] = w[i] + w[i + 3] * ran;
    else if (kind === SIZE) { const g = Math.min(1, Math.max(0, mix(w[0], w[1], f))); for (let i = 0; i < 3; i++) s.size[i] = mix(w[i + 2], w[i + 5], g); }
    else if (kind === PATH) {
      const g = w[0] + w[1] * ran;
      point.set(mix(w[2], w[5], g), mix(w[3], w[6], g), mix(w[4], w[7], g)).applyMatrix4(turned(w[8] + w[11] * ran, w[9] + w[12] * ran, w[10] + w[13] * ran, matrix));
      s.at[0] += point.x; s.at[1] += point.y; s.at[2] += point.z;
    } else if (kind === PULL) { if (w[0] === 1) s.nearer = w[1]; }
    else if (kind === PLACE) {
      s.play = w[1];
      if (w[0] !== 2 && w[0] !== 3) continue;
      const held = w[3] === 4 && points.get(w[4].toLowerCase());
      if (held) { s.held = held; const e = held.elements; s.at = [e[12], e[13], -e[14]]; }
      else if (w[3] !== 4) s.at = [0, w[3] === 1 ? TOP : w[3] === 2 ? MIDDLE : 0, 0];
    } else if (kind === FLIGHT) {
      const g = mix(w[0], w[1], f);
      for (let i = 0; i < 3; i++) s.at[i] += w[i + 2] * g;
      s.at[1] += Math.sin(Math.PI * g) * w[5];
    }
  }
  if (n.p) {
    point.fromArray(n.p);
    if (n.r && parent) point.applyMatrix4(turned(...parent.turn, matrix));
    s.at[0] += point.x; s.at[1] += point.y; s.at[2] += point.z;
  }
  return s;
}
// the node's own turn, as three.js sees it, on the point that holds it
function facing(n, s, to) {
  to.copy(MIRROR).multiply(turned(...s.turn, other)).multiply(MIRROR);
  if (s.held && (n.m === ON_POINT || n.g)) to.premultiply(other.extractRotation(s.held));
  return to;
}

function quadMesh(n, map, many) {
  const g = new THREE.BufferGeometry(), index = new Uint16Array(many * 6);
  for (let i = 0; i < many; i++) index.set([0, 2, 1, 1, 2, 3].map((x) => x + i * 4), i * 6);
  for (const [name, w] of [['position', 3], ['corner', 3], ['uv', 2], ['tint', 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(many * 4 * w), w).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  const m = new THREE.Mesh(g, material(quads, map, { glow: n.s[4] === ADD }, { facing: { value: 1 }, nearer: { value: NEARER } }));
  m.frustumCulled = false;
  return m;
}
const CORNERS = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]];
// one picture: its middle, its sides, turn, frame and colour
function setQuad(mesh, i, [x, y, z], w, h, turn, picture, frame, colour) {
  const { position, corner, uv, tint } = mesh.geometry.attributes, [, wide, , frames, kind] = picture, edge = 0.5 / wide;
  CORNERS.forEach(([a, b], c) => {
    const v = i * 4 + c;
    position.setXYZ(v, x, y, -z);
    point.set(a * w, b * h, 0).applyMatrix4(turn);
    corner.setXYZ(v, point.x, point.y, point.z);
    uv.setXY(v, (frame + (a < 0 ? edge : 1 - edge)) / frames, 0.5 - b);
    // a plain picture keeps its own colours
    if (kind === 0) tint.setXYZW(v, 1, 1, 1, colour[3]); else tint.setXYZW(v, ...colour);
  });
}
function show(mesh, count) {
  mesh.visible = count > 0;
  mesh.geometry.setDrawRange(0, count * 6);
  if (count) for (const a of Object.values(mesh.geometry.attributes)) a.needsUpdate = true;
}

/** puts a loaded effect ({ tree, geo: name -> shape, tex: name -> texture }) into `group`; `at` draws it for a time and the character's points */
export function playEffect({ tree, geo, tex }, group) {
  const box = new THREE.Group(), drawn = [];
  // not part of the figure's size, and never outlined
  box.userData.edge = true;
  box.matrixAutoUpdate = false;
  group.add(box);
  const turn = new THREE.Matrix4(), cameraTurn = new THREE.Quaternion(), place = new THREE.Vector3(), size = new THREE.Vector3(), rotation = new THREE.Quaternion();
  const add = (n, way) => {
    const emit = (n.t || []).find(([k]) => k === PARTICLES), self = [...way, n];
    if (n.s && tex.get(n.s[0])) {
      const many = emit ? Math.ceil(emit[3 + 18] + 2) * Math.max(1, emit[3 + 16]) : 1, mesh = quadMesh(n, tex.get(n.s[0]), many);
      drawn.push({ n, way: self, emit, mesh, many, seed: drawn.length });
      box.add(mesh);
    } else if (n.g && geo.get(n.g[0]) && !emit) {
      const holder = new THREE.Group();
      holder.matrixAutoUpdate = false;
      for (const m of geo.get(n.g[0]).meshes) {
        const look = n.g[1][m.name];
        if (!look || !tex.get(look[0])) continue;
        const mesh = new THREE.Mesh(m.geometry, material(shape, tex.get(look[0]), { glow: look[1] === 1, solid: look[1] === 1, cut: look[1] === CUT ? 0.25 : 0 }, { tint: { value: new THREE.Vector4(1, 1, 1, 1) } }));
        mesh.userData.light = look[2];
        mesh.frustumCulled = false;
        // a shape that always faces the camera is turned for each camera that draws it
        if (!n.m) mesh.onBeforeRender = (r, s, camera) => {
          holder.matrixWorld.decompose(place, rotation, size);
          const whole = holder.parent.getWorldScale(new THREE.Vector3());
          mesh.matrixWorld.copy(holder.userData.turn).scale(holder.userData.size).premultiply(matrix.makeRotationFromQuaternion(camera.getWorldQuaternion(cameraTurn))).scale(whole).setPosition(place);
        };
        holder.add(mesh);
      }
      drawn.push({ n, way: self, holder });
      box.add(holder);
    }
    for (const c of n.c || []) add(c, self);
  };
  for (const n of tree) add(n, []);
  const walk = (way, t, points) => { let s = null; for (const n of way) { s = stateOf(n, s ? s.t : t, s, points); if (!s) return null; } return s; };

  function particles({ n, way, emit, mesh, many, seed }, now, points) {
    const [, first, last, form, radius, height, side, spin0, spin1, fall, vx0, vy0, vz0, vx1, vy1, vz1, ax, ay, az, count, life0, life1, tint] = emit;
    let used = 0;
    const colour = [(tint >> 16 & 255) / 255, (tint >> 8 & 255) / 255, (tint & 255) / 255, 1];
    for (let born = Math.max(0, Math.ceil(now - life1)); born <= now; born++) {
      const s = walk(way, born, points);
      if (!s || s.t < first || s.t > last) continue;
      for (let i = 0; i < count && used < many; i++) {
        const r = (k) => chance(born * count + i, seed, k), life = mix(life0, life1, r(0)), age = now - born;
        if (age >= life) continue;
        const at = [...s.at], round = r(1) * Math.PI * 2;
        if (form === 3) {
          const up = r(2) * 2 - 1, flat = Math.sqrt(1 - up * up), far = radius * Math.cbrt(r(3));
          at[0] += Math.cos(round) * flat * far; at[1] += up * far; at[2] += Math.sin(round) * flat * far;
        } else if (form) {
          const far = radius * Math.sqrt(r(3));
          at[0] += Math.cos(round) * far; at[2] += Math.sin(round) * far;
          if (form === 2) at[1] += r(2) * height;
        }
        const sum = age * (age + 1) / 2;
        at[0] += mix(vx0, vx1, r(4)) * age + ax * sum;
        at[1] += mix(vy0, vy1, r(5)) * age + (ay + fall) * sum;
        at[2] += mix(vz0, vz1, r(6)) * age + az * sum;
        const done = age / life * 100;
        colour[3] = done < 20 ? done * 0.05 : done < 60 ? 1 : (100 - done) * 0.025;
        setQuad(mesh, used++, at, side, side, turn.makeRotationZ(mix(spin0, spin1, r(7)) * age * RAD), n.s, Math.floor(age) % n.s[3], colour);
      }
    }
    mesh.material.uniforms.nearer.value = 0;
    show(mesh, used);
  }

  return {
    at(ms, points, from) {
      const now = ms / 1000 * FPS;
      // it follows where the character is, not how a seat tilts it
      box.matrix.makeTranslation(place.setFromMatrixPosition(from));
      box.matrixWorldNeedsUpdate = true;
      for (const d of drawn) {
        if (d.emit) { particles(d, now, points); continue; }
        const { n, mesh, holder } = d, s = walk(d.way, now, points);
        if (!s) { (mesh || holder).visible = false; continue; }
        if (mesh) {
          const [, w, h, frames] = n.s, ran = Math.floor(s.t - n.f);
          mesh.material.uniforms.facing.value = +(!n.m);
          mesh.material.uniforms.nearer.value = s.nearer;
          setQuad(mesh, 0, s.at, w * s.size[0], h * s.size[1], !n.m ? turned(...s.turn, turn) : facing(n, s, turn), n.s, s.play === 1 ? Math.min(ran, frames - 1) : ran % frames, s.colour);
          show(mesh, 1);
          continue;
        }
        holder.visible = true;
        facing(n, s, turn);
        holder.userData = { turn: turn.clone(), size: new THREE.Vector3(...s.size) };
        holder.matrix.copy(turn).scale(holder.userData.size).setPosition(s.at[0], s.at[1], -s.at[2]);
        holder.matrixWorldNeedsUpdate = true;
        for (const m of holder.children) { const [r, g, b, a] = s.colour, by = m.userData.light; m.material.uniforms.tint.value.set(r * by, g * by, b * by, a); }
      }
    },
    end() {
      box.removeFromParent();
      for (const { mesh, holder } of drawn) {
        if (mesh) { mesh.geometry.dispose(); mesh.material.dispose(); } else for (const m of holder.children) m.material.dispose();
      }
    },
  };
}
