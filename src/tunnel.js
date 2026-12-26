// The light tunnel: glossy floor, rings of light, and a sign at each stop.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LEN, mod, frame, ribbon, instances, place, every } from './track.js';

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// tiling noise: rg = normal, b = fine grain, a = broad patches
function noiseTexture(size = 512) {
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, rnd); return (x, y) => { const u = x / size * cells, v = y / size * cells, i = u | 0, j = v | 0, a = u - i, b = v - j, s = (t) => t * t * (3 - 2 * t), q = (p, r) => g[(p % cells) + (r % cells) * cells]; const A = s(a), B = s(b); return (q(i, j) * (1 - A) + q(i + 1, j) * A) * (1 - B) + (q(i, j + 1) * (1 - A) + q(i + 1, j + 1) * A) * B; }; };
  const fine = [layer(256), layer(128), layer(64)], big = [layer(4), layer(8), layer(16), layer(32)], h = new Float32Array(size * size), d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = fine[0](x, y) * .6 + fine[1](x, y) * .3 + fine[2](x, y) * .1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, e = h[y * size + (x + 1) % size] - h[i], f = h[((y + 1) % size) * size + x] - h[i]; let b = 0, w = .5; for (const l of big) { b += l(x, y) * w; w *= .55; }
    d.set([128 - e * 200, 128 - f * 200, h[i] * 255, b / 1.0 * 235], i * 4); }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const glow = (hex, k, x = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), ...x });
const std = (c, r = .6, m = 0, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });

export function buildTunnel(scene, stops, quality) {
  const U = { tN: { value: noiseTexture() }, tM: { value: null }, mM: { value: null }, uStops: { value: stops.map((q) => q.s) } };

  // ---------- floor: a real mirror image, blurred and faded by angle like polished resin ----------
  const surface = (mirror) => {
    const m = std(0xffffff, .16, 0, { side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = '#define USE_UV\n' + s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 R; varying vec4 M; uniform mat4 mM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nR=uv; M=mM*vec4(position,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 R; varying vec4 M; uniform sampler2D tN,tM; uniform float uStops[${stops.length}]; vec2 bump;
        float band(float x,float c,float w){return 1.-smoothstep(w-.02,w+.02,abs(x-c));}`)
        .replace('#include <map_fragment>', `
        vec4 g=texture2D(tN,R*.55); bump=(g.rg*2.-1.)*.05; vec3 col=vec3(.012)*(.9+.2*g.b);
        for(int i=0;i<${stops.length};i++) col=mix(col,vec3(.5),band(R.y-uStops[i],3.,.05)*step(abs(R.x),3.2)*.6);
        diffuseColor.rgb=col*.5;`)
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(bump.x*.35,1.,-bump.y*.35,0.)).xyz);')
        .replace('#include <opaque_fragment>', `${mirror ? `{ float c=max(dot(normalize(vViewPosition),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)),0.);
          vec2 q=M.xy/M.w+bump*.004*(1.-.6*c); vec3 rf=vec3(0.); float tot=0.;
          for(int i=-2;i<=2;i++){ float k=exp(-float(i*i)*.4); rf+=k*textureLod(tM,q+vec2(0.,float(i)*.0045),1.2).rgb; tot+=k; }
          outgoingLight+=min(rf/tot,vec3(30.))*(.035+.965*pow(1.-c,5.))*1.15; }` : ''}
        #include <opaque_fragment>`);
    };
    return m;
  };
  const floorGeo = ribbon([[-9.6, 0], [0, 0], [9.6, 0], [11.9, 0]], 2, true), k = quality.mirror;
  const floor = new Reflector(floorGeo, { textureWidth: innerWidth * k, textureHeight: innerHeight * k, clipBias: .002, multisample: 0 });
  const rt = floor.getRenderTarget(); rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  U.tM.value = rt.texture; U.mM.value = floor.material.uniforms.textureMatrix.value;
  floor.material = surface(true); floor.receiveShadow = true;
  // the same floor without its mirror, for the view reflected in the paint
  const plain = new THREE.Mesh(floorGeo, surface(false)); plain.visible = false;
  for (const f of [floor, plain]) { f.rotation.x = -Math.PI / 2; f.frustumCulled = false; scene.add(f); }

  // ---------- signs at each stop ----------
  const signs = new THREE.Group(); scene.add(signs);
  stops.forEach((q) => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 560; const x = c.getContext('2d');
    x.fillStyle = '#050608'; x.fillRect(0, 0, 2048, 560); x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
    let h = 330; x.textAlign = 'right'; do { x.font = `800 ${h}px Overpass, "Helvetica Neue", Arial, sans-serif`; h -= 6; } while (x.measureText(q.sign).width > 1440);
    x.fillText(q.sign, 1968, 330); x.font = '600 104px Overpass, "Helvetica Neue", Arial, sans-serif'; x.fillStyle = '#ff2a30'; x.fillText(q.years, 1964, 482);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const g = new THREE.Group(), f = frame(q.s - 5.5); g.position.copy(f.p).addScaledVector(f.r, 11.2); g.rotation.y = f.yaw + Math.PI;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.65), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5) })); scr.position.set(0, 4.5, .14); g.add(scr);
    const box = new THREE.Mesh(new THREE.BoxGeometry(17.3, 4.95, .26), std(0x0a0b0d, .5, .6)); box.position.y = 4.5; g.add(box);
    for (const sx of [-6.5, 6.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.28, 2.2, .24), std(0x15171a, .5, .7)); p.position.set(sx, 1.05, -.02); g.add(p); }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(17.3, .05, .06), glow(0xff0008, 1.7)); bar.position.set(0, 1.97, .16); g.add(bar);
    signs.add(g);
  });

  // ---------- walls and light ----------
  const tunnel = new THREE.Group(); scene.add(tunnel);
  const H = 8.4, W = 9.4; const shell = new THREE.Mesh(ribbon([[-W, 0], [-W - .1, 4.2], [-W + 1.6, H - .5], [-5, H], [5, H], [W + 1, H], [W + 2.4, H - 1], [W + 2.4, 0]], 3), std(0x08090b, .42, .3, { side: THREE.DoubleSide })); tunnel.add(shell);
  // ribs of light, one every 9 m, dimmed near a stop so the sign leads
  const near = (s) => stops.some((q) => Math.abs(mod(s - q.s + 5 + LEN / 2, LEN) - LEN / 2) < 11);
  const pts = [[-W + .08, .5], [-W, 5.6], [-W + 2, H - .9], [-5, H - .1], [5, H - .1], [W + 1, H - .1], [W + 2.3, H - 1.05]];
  const rib = mergeGeometries(pts.slice(1).map((b, i) => { const a = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return new THREE.BoxGeometry(.16, .05, l + .05).rotateX(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); }));
  const ribs = every(9, (s) => s); tunnel.add(instances(rib, glow(0xf2f6ff, 7), ribs.map((s) => place(s, 0))));
  const post = new THREE.BoxGeometry(.16, 6.8, .05).translate(0, 3.9, 0); tunnel.add(instances(post, glow(0xf2f6ff, 7), ribs.filter((s) => !near(s)).map((s) => place(s, W + 2.2))));
  // long softboxes overhead: the clean highlights along the roof and shoulders
  tunnel.add(new THREE.Mesh(ribbon([[-3.3, H - .16], [-2.6, H - .16]], 3), glow(0xffffff, 5, { side: THREE.DoubleSide })));
  tunnel.add(new THREE.Mesh(ribbon([[2.6, H - .16], [3.3, H - .16]], 3), glow(0xffffff, 5, { side: THREE.DoubleSide })));
  tunnel.add(new THREE.Mesh(ribbon([[-W + .12, 1.9], [-W + .1, 2.35]], 3), glow(0xf2f6ff, 3.2, { side: THREE.DoubleSide })));
  for (const s of [-1, 1]) tunnel.add(new THREE.Mesh(ribbon([[s * (W - .15), .22], [s * (W - .15), .28]], 3), glow(0xff0008, 1.7, { side: THREE.DoubleSide })));

  // light colours the visitor can switch between; "Party" keeps changing
  const lights = [], base = new THREE.Color(0xf2f6ff); tunnel.traverse((o) => { if (o.material?.isMeshBasicMaterial) { const c = o.material.color, k = Math.max(c.r, c.g, c.b); if (c.g > c.r * .3 && !lights.some((l) => l.m === o.material)) lights.push({ m: o.material, k }); } });
  const COLOURS = [['White', 0xf2f6ff], ['Red', 0xff1420], ['Blue', 0x2a7bff], ['Violet', 0xa440ff], ['Party', null]]; let colour = 0; const want = new THREE.Color(base), now = new THREE.Color(base);
  const tint = (dt, t) => { if (COLOURS[colour][1] === null) want.setHSL(t * .12 % 1, 1, .5); if (now.equals(want)) return; now.lerp(want, Math.min(1, dt * 5)); for (const { m, k } of lights) m.color.copy(now).multiplyScalar(k); };
  const recolour = () => { colour = (colour + 1) % COLOURS.length; if (COLOURS[colour][1] !== null) want.set(COLOURS[colour][1]); return COLOURS[colour][0]; };

  scene.add(new THREE.HemisphereLight(0x9aa6bc, 0x101114, .45));
  const top = new THREE.DirectionalLight(0xf2f6ff, .8); top.castShadow = true; top.shadow.mapSize.set(1024, 1024); Object.assign(top.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 }); top.shadow.bias = -.0004; top.shadow.normalBias = .02; top.shadow.radius = 4;
  scene.add(top, top.target); scene.fog = new THREE.FogExp2(0x050607, .009); scene.background = new THREE.Color(0x000000);

  return { floor, plain, tint, recolour, follow: (p) => { top.position.copy(p).setY(30); top.target.position.copy(p); }, resize: (w, h) => rt.setSize(w * k, h * k) };
}
