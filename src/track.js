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
export const mod = (a, n) => ((a % n) + n) % n;
export function frame(s) {
  const f = mod(s, LEN) / LEN * N, i = Math.floor(f), k = f - i, j = (i + 1) % N;
  const p = P[i % N].clone().lerp(P[j], k), t = T[i % N].clone().lerp(T[j], k).normalize();
  return { p, t, r: new THREE.Vector3(-t.z, 0, t.x), yaw: Math.atan2(-t.z, t.x) };
}

// a ribbon that follows the track; prof = [[lateral, height], ...]
export function ribbon(prof, step = 2, flat = false) {
  const n = Math.round(LEN / step), m = prof.length, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const f = frame(i / n * LEN - (i === n ? 1e-4 : 0));
    prof.forEach(([l, y]) => { const x = f.p.x + f.r.x * l, z = f.p.z + f.r.z * l; flat ? pos.push(x, -z, y) : pos.push(x, y, z); uv.push(l, i / n * LEN); }); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function instances(geo, mat, list) { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.frustumCulled = false; return m; }
export const place = (s, lat, y = 0, turn = 0, sc = null) => { const f = frame(s); const o = new THREE.Object3D(); o.position.copy(f.p).addScaledVector(f.r, lat).setY(y); o.rotation.y = f.yaw + turn; if (sc) o.scale.set(...sc); o.updateMatrix(); return o.matrix.clone(); };
export const every = (d, fn) => { const n = Math.round(LEN / d); return Array.from({ length: n }, (_, i) => fn(i * LEN / n, i)); };
