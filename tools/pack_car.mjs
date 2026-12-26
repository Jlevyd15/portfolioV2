// Turns the raw parts from tools/car/export.py into the small file the site loads.
// Usage: (cd tools/car && python3 export.py -f /tmp/car.raw) && node tools/pack_car.mjs /tmp/car.raw public/car.bin
// File: a JSON list of parts, its length first, then each part's packed vertices and triangles.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
await Promise.all([S.ready, E.ready]);
const [, , from, to] = process.argv, b = readFileSync(from), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const RANGE = 2.5, KEEP = { 0: .62, 5: .2, 16: .5 };   // paint, dark linings and seats can lose triangles unseen
const parts = [], blobs = []; let o = 4, total = 0;
for (let i = new Uint32Array(buf, 0, 1)[0]; i > 0; i--) {
  const [mat, nv, nt] = new Uint32Array(buf, o, 3); o += 12;
  const pos = new Float32Array(buf, o, nv * 3); o += nv * 12; const nor = new Float32Array(buf, o, nv * 3); o += nv * 12; let idx = new Uint32Array(buf, o, nt * 3); o += nt * 12;
  // join vertices that came out identical
  const q = new Int16Array(nv * 6), seen = new Map(), to_ = new Uint32Array(nv); let n = 0;
  for (let v = 0; v < nv; v++) { const w = []; for (let k = 0; k < 3; k++) { w[k] = Math.round(pos[v * 3 + k] / RANGE * 32767); w[k + 3] = Math.round(nor[v * 3 + k] * 4095) * 8; } const key = w.join(); let j = seen.get(key); if (j === undefined) { seen.set(key, j = n++); q.set(w, j * 6); } to_[v] = j; }
  let tri = []; for (let t = 0; t < idx.length; t += 3) { const [x, y, z] = [to_[idx[t]], to_[idx[t + 1]], to_[idx[t + 2]]]; if (x !== y && y !== z && z !== x) tri.push(x, y, z); }
  let out = Uint32Array.from(tri);
  if (KEEP[mat]) {
    const p = new Float32Array(n * 3), m = new Float32Array(n * 3); for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { p[v * 3 + k] = q[v * 6 + k] / 32767 * RANGE; m[v * 3 + k] = q[v * 6 + 3 + k] / 32760; }
    const w = mat ? .05 : .6; [out] = S.simplifyWithAttributes(out, p, 3, m, 3, [w, w, w], null, Math.floor(out.length / 3 * KEEP[mat]) * 3, mat ? .01 : .0006, ['LockBorder']);
  }
  const [remap, count] = E.reorderMesh(out, true, true), vb = new Int16Array(count * 6);
  for (let v = 0; v < n; v++) if (remap[v] !== 0xffffffff) vb.set(q.subarray(v * 6, v * 6 + 6), remap[v] * 6);
  const ev = E.encodeVertexBufferLevel(new Uint8Array(vb.buffer), count, 12, 2, 0), ex = E.encodeIndexBuffer(new Uint8Array(out.buffer, out.byteOffset, out.byteLength), out.length, 4);
  parts.push([mat, count, out.length, ev.length, ex.length]); blobs.push(Buffer.from(ev), Buffer.from(ex)); total += out.length / 3;
}
const head = Buffer.from(JSON.stringify(parts).padEnd(Math.ceil(JSON.stringify(parts).length / 4) * 4)), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
const file = Buffer.concat([len, head, ...blobs]); writeFileSync(to, file); console.log(`${parts.length} parts, ${total} triangles, ${file.length >> 10} KB`);
