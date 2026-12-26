// A black 2019 GTI. The shape was measured from photos and built by tools/car; this file gives each part its material.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const NOSE = 2.13, AXLE = { f: NOSE - .86, r: NOSE - 3.491 }, HUB = .317, TRACK = .768, RANGE = 2.5;   // metres
// part numbers, as in tools/car/build.py: +100 is on one side only, +200 turns with the wheel, +300 sits behind it
const [PAINT, GLASS, BLACK, SATIN, LENS, DARK, CHROME, RED, LED_WHITE, LED_RED, TAIL, MESH, RUBBER, AMBER, WHITE, REFLECTOR, SEAT, ALLOY, CALIPER, DISC] = Array(20).keys();

async function load() {
  const [res] = await Promise.all([fetch(import.meta.env.BASE_URL + 'car.bin'), MeshoptDecoder.ready]); if (!res.ok) throw new Error('car.bin: ' + res.status);
  const buf = await res.arrayBuffer(), n = new Uint32Array(buf, 0, 1)[0], parts = new Map(); let o = 4 + n;
  for (const [id, nv, ni, vl, xl] of JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))) {
    const vb = new Uint8Array(nv * 12), ib = new Uint8Array(ni * 4);
    MeshoptDecoder.decodeVertexBuffer(vb, nv, 12, new Uint8Array(buf, o, vl)); o += vl; MeshoptDecoder.decodeIndexBuffer(ib, ni, 4, new Uint8Array(buf, o, xl)); o += xl;
    parts.set(id, { q: new Int16Array(vb.buffer), idx: new Uint32Array(ib.buffer) });
  }
  return parts;
}

// The file holds the right-hand half of the body; "both" adds its mirror image.
function geometry({ q, idx }, both) {
  const nv = q.length / 6, k = both ? 2 : 1, p = new Float32Array(nv * 3 * k), n = new Float32Array(nv * 3 * k), t = new Uint32Array(idx.length * k);
  for (let m = 0; m < k; m++) for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) { const j = (m * nv + i) * 3 + a, s = m && a === 2 ? -1 : 1; p[j] = q[i * 6 + a] / 32767 * RANGE * s; n[j] = q[i * 6 + 3 + a] / 32760 * s; }
  t.set(idx); if (both) for (let i = 0; i < idx.length; i += 3) { t[idx.length + i] = idx[i] + nv; t[idx.length + i + 1] = idx[i + 2] + nv; t[idx.length + i + 2] = idx[i + 1] + nv; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(new THREE.BufferAttribute(t, 1)); return g;
}

// Tightly curved edges squeeze the whole tunnel into a few pixels, so take a blurrier copy there: no sparkle as the car moves.
const REFLECTED = `uniform samplerCube tCube;
  vec3 reflected(vec3 q, float lod) { float spread = length(fwidth(q)) * float(textureSize(tCube, 0).x) * .6; return min(textureLod(tCube, q, max(lod, log2(max(spread, 1e-4)))).rgb, vec3(60.)); }`;

// Glossy surfaces reflect the live view of the tunnel instead of the still, blurred one.
function live(m, cube, coat) {
  m.onBeforeCompile = (s) => {
    s.uniforms.tCube = { value: cube };
    const seen = (n, lod) => `reflected(inverseTransformDirection(reflect(-geometryViewDir, ${n}), viewMatrix), ${lod})`;
    let c = THREE.ShaderChunk.lights_fragment_maps;
    c = coat ? c.replace(/clearcoatRadiance \+= getIBLRadiance\([^;]*;/, `clearcoatRadiance += ${seen('geometryClearcoatNormal', '1.2')};`) : c.replace(/radiance \+= getIBLRadiance\([^;]*;/, `radiance += ${seen('geometryNormal', '1. + material.roughness * 9.')};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + REFLECTED).replace('#include <lights_fragment_maps>', c);
  };
  return m;
}

// Clear or tinted glass: what is behind it is dimmed by the tint, and the reflection sits on top at full strength.
const glass = (cube, tint, colour = 0x000000, glow = 0) => new THREE.ShaderMaterial({
  uniforms: { tCube: { value: cube }, tint: { value: tint }, colour: { value: new THREE.Color(colour) }, glow: { value: glow } }, transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'varying vec3 P; varying vec3 N; void main() { vec4 w = modelMatrix * vec4(position, 1.); P = w.xyz; N = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: REFLECTED + `uniform float tint, glow; uniform vec3 colour; varying vec3 P; varying vec3 N;
    void main() { vec3 v = normalize(P - cameraPosition), n = normalize(N); float f = .04 + .96 * pow(1. - abs(dot(v, n)), 5.);
      gl_FragColor = vec4(colour * (tint + glow) + reflected(reflect(v, n), 1.) * f, tint + (1. - tint) * f); }`,
});

function plate() {   // Pennsylvania-style: blue band, white field, yellow band. Rear only, as the state requires.
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#dcdcd4'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#1b3a7a'; x.fillRect(0, 0, 512, 52); x.fillStyle = '#d9b52c'; x.fillRect(0, 214, 512, 42);
  x.fillStyle = '#16264d'; x.textAlign = 'center'; x.font = '700 128px "Arial Narrow", Arial, sans-serif'; x.fillText('J LEVY', 256, 180);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.BoxGeometry(.008, .152, .305), new THREE.MeshStandardMaterial({ map: t, roughness: .5 })); m.rotation.y = 0; m.position.set(NOSE - 4.243, .508, 0); return m;
}

export async function buildCar(cube) {
  const parts = await load(), std = (color, roughness, metalness = 0, x = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...x }), lamp = (hex) => new THREE.MeshBasicMaterial({ color: hex });
  const paint = live(new THREE.MeshPhysicalMaterial({ color: 0x020203, roughness: .34, clearcoat: 1, clearcoatRoughness: .02 }), cube, true);
  const white = lamp(0xeaf1ff), red = lamp(0xff0a12), amber = std(0xb84a06, .25, 0, { emissive: 0xff5a00, emissiveIntensity: .16 });
  const M = {
    [PAINT]: paint, [GLASS]: glass(cube, .74, 0x010202), [BLACK]: live(std(0x030304, .08), cube), [SATIN]: std(0x0b0c0d, .5), [LENS]: glass(cube, .05), [DARK]: std(0x040405, .85, 0, { envMapIntensity: .35 }),
    [CHROME]: std(0xe6e8ec, .2, 1, { envMapIntensity: 1.7 }), [RED]: std(0xc00510, .3, 0, { emissive: 0x600004, emissiveIntensity: .8 }), [LED_WHITE]: white, [LED_RED]: red, [TAIL]: glass(cube, .42, 0x5a0004, .06), [MESH]: std(0x141517, .34),
    [RUBBER]: std(0x0c0c0d, .82), [AMBER]: amber, [WHITE]: std(0xb9a9a9, .3), [REFLECTOR]: std(0x9c0208, .15, 0, { emissive: 0x7a0004, emissiveIntensity: .6 }), [SEAT]: std(0x17181b, .95),
    [ALLOY]: std(0xc4c7cc, .42, .75, { envMapIntensity: 1.6 }), [CALIPER]: std(0xb00a12, .3), [DISC]: std(0x85878c, .3, 1),
  };
  // cloth like the GTI's: grey and red checks
  M[SEAT].onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP;').replace('#include <begin_vertex>', '#include <begin_vertex>\noP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 oP;').replace('#include <map_fragment>', `
      { vec2 q = vec2(oP.z, oP.y + oP.x * .5) / .09, a = abs(fract(q) - .5); vec3 c = vec3(.012) + .05 * (step(.3, a.x) + step(.3, a.y)); c = mix(c, vec3(.35, .01, .015), max(step(a.x, .035), step(a.y, .035))); diffuseColor.rgb = c; }`);
  };

  const car = new THREE.Group(), body = new THREE.Group(), wheels = [], steer = []; car.add(body);
  const mesh = (id, both) => { const m = new THREE.Mesh(geometry(parts.get(id), both), M[id % 100]); m.castShadow = [PAINT, RUBBER, ALLOY].includes(id % 100); if ([GLASS, LENS, TAIL].includes(id)) m.renderOrder = 2; return m; };
  for (const id of parts.keys()) if (id < 200) body.add(mesh(id, id < 100));
  body.add(plate()); const floor = new THREE.Mesh(new THREE.BoxGeometry(3.9, .05, 1.35), M[DARK]); floor.position.set(0, .2, 0); body.add(floor);

  const turning = [...parts.keys()].filter((id) => id >= 200 && id < 300).map((id) => mesh(id)), still = [...parts.keys()].filter((id) => id >= 300).map((id) => mesh(id));
  for (const [x, front] of [[AXLE.f, 1], [AXLE.r, 0]]) for (const sd of [1, -1]) {
    const hold = new THREE.Group(), w = new THREE.Group(), brake = new THREE.Group(); hold.position.set(x, HUB, sd * TRACK); if (sd < 0) hold.rotation.y = Math.PI;
    turning.forEach((m) => w.add(m.clone())); still.forEach((m) => brake.add(m.clone())); w.rotation.z = .3 * x;
    brake.rotation.z = (front === 1) === (sd > 0) ? Math.PI - .25 : .25;   // calipers face the middle of the car
    hold.add(w, brake); car.add(hold); wheels.push({ w, sd }); if (front) steer.push(hold);
  }
  const base = { head: white.color.clone(), tail: red.color.clone() };
  const dimmer = (m, c, v = 1) => ({ get value() { return v; }, set value(x) { v = x; m.color.copy(c).multiplyScalar(x); } });
  return { car, body, wheels, steer, paint, glow: { head: dimmer(white, base.head), tail: dimmer(red, base.tail) }, WR: HUB, exhaust: [new THREE.Vector3(NOSE - 4.2, .262, .536), new THREE.Vector3(NOSE - 4.2, .262, -.536)] };
}
