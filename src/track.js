// The line of the track, and helpers that place things along it. s = metres from the start, lat = metres to the right.
import * as THREE from 'three';

const N = 2400, P = [], T = [];
const curve = new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, i) => {
  const a = i / 48 * Math.PI * 2, r = 165 + 34 * Math.sin(2 * a + .4) + 17 * Math.cos(3 * a);
  return new THREE.Vector3(Math.cos(a) * r, 0, -Math.sin(a) * r);
}), true, 'centripetal');
curve.arcLengthDivisions = 4000;
export const LEN = curve.getLength();
for (let i = 0; i < N; i++) { P.push(curve.getPointAt(i / N)); T.push(curve.getTangentAt(i / N)); }
export const points = { P, T };
export const mod = (a, n) => ((a % n) + n) % n;
export function frame(s) {
  const f = mod(s, LEN) / LEN * N, i = Math.floor(f), k = f - i, j = (i + 1) % N;
  const p = P[i % N].clone().lerp(P[j], k), t = T[i % N].clone().lerp(T[j], k).normalize();
  return { p, t, r: new THREE.Vector3(-t.z, 0, t.x), yaw: Math.atan2(-t.z, t.x) };
}

// how sharply the track turns to the right at s, in radians per metre
export function bend(s) { const a = frame(s - 4), b = frame(s + 4); return b.t.clone().sub(a.t).dot(frame(s).r) / 8; }

// a ribbon that follows the track; prof = [[lateral, height], ...]
export function ribbon(prof, step = 2, flat = false) {
  const n = Math.round(LEN / step), m = prof.length, pos = [], uv = [], way = [], idx = [];
  for (let i = 0; i <= n; i++) { const at = i / n * LEN - (i === n ? 1e-4 : 0), f = frame(at), k = bend(at);
    prof.forEach(([l, y]) => { const x = f.p.x + f.r.x * l, z = f.p.z + f.r.z * l; flat ? pos.push(x, -z, y) : pos.push(x, y, z); uv.push(l, i / n * LEN); way.push(f.t.x, f.t.z, k); }); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// copies of one shape along the track; list = [[s, lateral, turn, scale, height], ...]
export function instances(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo.clone(), mat, list.length), o = new THREE.Object3D(), spot = new Float32Array(list.length * 2);
  list.forEach(([s, lat, turn = 0, sc = 1, y = 0], i) => { const f = frame(s); o.position.copy(f.p).addScaledVector(f.r, lat).setY(y); o.rotation.y = f.yaw + turn; o.scale.setScalar(sc); o.updateMatrix(); m.setMatrixAt(i, o.matrix); spot.set([s, lat], i * 2); });
  m.geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 2)); m.frustumCulled = false; return m;
}
export const every = (d, fn) => { const n = Math.round(LEN / d); return Array.from({ length: n }, (_, i) => fn(i * LEN / n, i)); };
