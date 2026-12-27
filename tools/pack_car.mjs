// Turns the raw parts from tools/car/export.py into the small file the site loads.
// Usage: (cd tools/car && python3 export.py -f /tmp/car.raw) && node tools/pack_car.mjs /tmp/car.raw public/car.bin
// File: a JSON list of parts, its length first, then each part's packed vertices, triangles, and a lighter set of triangles for its mirror image in the road.
// A vertex is six 16-bit numbers: position, how open it is to the light around it, and its direction folded onto a square.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
await Promise.all([S.ready, E.ready]);
const [, , from, to] = process.argv, b = readFileSync(from), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const RANGE = 2.5, KEEP = { 0: .62, 5: .2, 16: .5 };   // paint, dark linings and seats can lose triangles unseen
const NOSE = 2.13, HUB = .317, TRACK = .768, AXLES = [NOSE - .86, NOSE - 3.491];
const raw = []; let o = 4;
for (let i = new Uint32Array(buf, 0, 1)[0]; i > 0; i--) {
  const [mat, nv, nt] = new Uint32Array(buf, o, 3); o += 12;
  const pos = new Float32Array(buf, o, nv * 3); o += nv * 12; const nor = new Float32Array(buf, o, nv * 3); o += nv * 12; const idx = new Uint32Array(buf, o, nt * 3); o += nt * 12;
  raw.push({ mat, nv, pos, nor, idx, open: new Float32Array(nv), sum: new Float32Array(nv) });
}

// ---------- how open each point is: look at the car from many directions and see which points are hidden ----------
const CLEAR = [1, 4, 10], VIEWS = 128, PX = 860, SPAN = 4.7;   // glass and lamp covers let light through
function openness(blockers, points, views, span) {
  const depth = new Float32Array(PX * PX), bias = span * .0022;
  for (let k = 0; k < views; k++) {
    const y = 1 - 2 * (k + .5) / views, r = Math.sqrt(1 - y * y), a = k * 2.39996, d = [r * Math.cos(a), y, r * Math.sin(a)];   // towards the light
    const ul = Math.hypot(d[0], d[2]) || 1, u = [d[2] / ul, 0, -d[0] / ul], v = [d[1] * u[2], d[2] * u[0] - d[0] * u[2], -d[1] * u[0]], s = PX / span; depth.fill(-1e9);
    for (const { pos, idx } of blockers) {
      const n = pos.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; X[i] = (x * u[0] + z * u[2]) * s + PX / 2; Y[i] = (x * v[0] + y * v[1] + z * v[2]) * s + PX / 2; Z[i] = x * d[0] + y * d[1] + z * d[2]; }
      for (let t = 0; t < idx.length; t += 3) {
        const A = idx[t], B = idx[t + 1], C = idx[t + 2], ax = X[A], ay = Y[A], bx = X[B] - ax, by = Y[B] - ay, cx = X[C] - ax, cy = Y[C] - ay, det = bx * cy - by * cx; if (Math.abs(det) < 1e-6) continue;
        const x0 = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - .5)), x1 = Math.min(PX - 1, Math.floor(ax + Math.max(0, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(ay + Math.min(0, by, cy) - .5)), y1 = Math.min(PX - 1, Math.floor(ay + Math.max(0, by, cy) - .5));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5 - ax, py = y + .5 - ay, f = (px * cy - py * cx) / det, g = (bx * py - by * px) / det; if (f < 0 || g < 0 || f + g > 1) continue; const z = Z[A] + f * (Z[B] - Z[A]) + g * (Z[C] - Z[A]), i = y * PX + x; if (z > depth[i]) depth[i] = z; }
      }
    }
    for (const q of points) for (let i = 0; i < q.nv; i++) {
      const w = q.nor[i * 3] * d[0] + q.nor[i * 3 + 1] * d[1] + q.nor[i * 3 + 2] * d[2]; if (w <= .02) continue;
      const x = q.pos[i * 3] + q.nor[i * 3] * .004, y = q.pos[i * 3 + 1] + q.nor[i * 3 + 1] * .004, z = q.pos[i * 3 + 2] + q.nor[i * 3 + 2] * .004;
      const X = Math.floor((x * u[0] + z * u[2]) * s + PX / 2), Y = Math.floor((x * v[0] + y * v[1] + z * v[2]) * s + PX / 2); q.sum[i] += w; if (X < 0 || Y < 0 || X >= PX || Y >= PX || depth[Y * PX + X] < x * d[0] + y * d[1] + z * d[2] + bias) q.open[i] += w;
    }
  }
}
const moved = (q, sx, sz, x, y, z) => { const p = new Float32Array(q.pos.length); for (let i = 0; i < p.length; i += 3) { p[i] = q.pos[i] * sx + x; p[i + 1] = q.pos[i + 1] + y; p[i + 2] = q.pos[i + 2] * sz + z; } return { pos: p, idx: q.idx }; };
const body = raw.filter((q) => q.mat < 200), wheel = raw.filter((q) => q.mat >= 200), solid = (q) => !CLEAR.includes(q.mat % 100), LOW = .75;
openness([...body.filter(solid).flatMap((q) => (q.mat < 100 ? [moved(q, 1, 1, 0, -LOW, 0), moved(q, 1, -1, 0, -LOW, 0)] : [moved(q, 1, 1, 0, -LOW, 0)])),
  ...wheel.filter(solid).flatMap((q) => AXLES.flatMap((x) => [moved(q, 1, 1, x, HUB - LOW, TRACK), moved(q, -1, -1, x, HUB - LOW, -TRACK)]))], body.map((q) => ({ ...q, pos: moved(q, 1, 1, 0, -LOW, 0).pos })), VIEWS, SPAN);
openness(wheel.filter(solid), wheel, VIEWS, .72);

const fold = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s; z /= s; return z >= 0 ? [x, y] : [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; };
const parts = [], blobs = []; let total = 0, light = 0;
for (const { mat, nv, pos, nor, idx, open, sum } of raw) {
  // join vertices that came out identical
  const q = new Int16Array(nv * 6), seen = new Map(), to_ = new Uint32Array(nv), nn = new Float32Array(nv * 3); let n = 0;
  for (let v = 0; v < nv; v++) { const w = [0, 1, 2].map((k) => Math.round(pos[v * 3 + k] / RANGE * 32767)), [f, g] = fold(...nor.subarray(v * 3, v * 3 + 3)); w.push(Math.round((sum[v] ? open[v] / sum[v] : 1) * 127) * 256, Math.round(f * 8191) * 4, Math.round(g * 8191) * 4);
    const key = w[0] + ',' + w[1] + ',' + w[2] + ',' + w[4] + ',' + w[5]; let j = seen.get(key); if (j === undefined) { seen.set(key, j = n++); q.set(w, j * 6); nn.set(nor.subarray(v * 3, v * 3 + 3), j * 3); } to_[v] = j; }
  const tri = []; for (let t = 0; t < idx.length; t += 3) { const [x, y, z] = [to_[idx[t]], to_[idx[t + 1]], to_[idx[t + 2]]]; if (x !== y && y !== z && z !== x) tri.push(x, y, z); }
  let out = Uint32Array.from(tri);
  const points = (m, q) => { const p = new Float32Array(m * 3); for (let v = 0; v < m; v++) for (let k = 0; k < 3; k++) p[v * 3 + k] = q[v * 6 + k] / 32767 * RANGE; return p; };
  if (KEEP[mat]) { const w = mat ? .05 : .6; [out] = S.simplifyWithAttributes(out, points(n, q), 3, nn.subarray(0, n * 3), 3, [w, w, w], null, Math.floor(out.length / 3 * KEEP[mat]) * 3, mat ? .01 : .0006, ['LockBorder']); }
  const [remap, count] = E.reorderMesh(out, true, true), vb = new Int16Array(count * 6);
  for (let v = 0; v < n; v++) if (remap[v] !== 0xffffffff) vb.set(q.subarray(v * 6, v * 6 + 6), remap[v] * 6);
  const [few] = S.simplify(out, points(count, vb), 3, Math.floor(out.length * .22 / 3) * 3, .012), enc = (x) => E.encodeIndexBuffer(new Uint8Array(x.buffer, x.byteOffset, x.byteLength), x.length, 4);
  const ev = E.encodeVertexBufferLevel(new Uint8Array(vb.buffer), count, 12, 2, 0), ex = enc(out), el = few.length ? enc(few) : new Uint8Array(0);
  parts.push([mat, count, out.length, ev.length, ex.length, few.length, el.length]); blobs.push(Buffer.from(ev), Buffer.from(ex), Buffer.from(el)); total += out.length / 3; light += few.length / 3;
}
const text = JSON.stringify(parts), head = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4)), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
const file = Buffer.concat([len, head, ...blobs]); writeFileSync(to, file); console.log(`${parts.length} parts, ${total} triangles (${light} in the mirror), ${file.length >> 10} KB`);
