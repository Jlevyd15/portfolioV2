// Turns the raw mesh from shape_car.py into the small file the site loads.
// Usage: python3 tools/shape_car.py /tmp/car.raw && node tools/pack_car.mjs /tmp/car.raw public/car.bin
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
await Promise.all([S.ready, E.ready]);
const [, , from, to] = process.argv, b = readFileSync(from), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const [nv, nt] = new Uint32Array(buf, 0, 2); let o = 8;
const pos = new Int16Array(buf, o, nv * 3); o += nv * 6; o += (4 - (o % 4)) % 4;
const idx = new Uint32Array(buf, o, nt * 3); o += nt * 12; const nor = new Int8Array(buf, o, nv * 3);
const p = Float32Array.from(pos, (v) => v / 32767), n = Float32Array.from(nor, (v) => v / 127);
const [slim, err] = S.simplifyWithAttributes(idx, p, 3, n, 3, [.35, .35, .35], null, Math.floor(nt * .5) * 3, .0012, []);
const out = new Uint32Array(slim), [remap, count] = E.reorderMesh(out, true, true);
const vb = new Uint8Array(count * 12), dv = new DataView(vb.buffer);
for (let i = 0; i < nv; i++) { const j = remap[i]; if (j === 0xffffffff) continue; for (let k = 0; k < 3; k++) { dv.setInt16(j * 12 + k * 2, pos[i * 3 + k], true); dv.setInt8(j * 12 + 8 + k, nor[i * 3 + k]); } }
const v = E.encodeVertexBufferLevel(vb, count, 12, 2, 0), x = E.encodeIndexBuffer(new Uint8Array(out.buffer), out.length, 4);
const head = new Uint32Array([count, out.length, v.length, x.length]);
writeFileSync(to, Buffer.concat([Buffer.from(head.buffer), v, x]));
console.log(`${nt} to ${out.length / 3} triangles (error ${err.toFixed(5)}), ${(16 + v.length + x.length) >> 10} KB`);
