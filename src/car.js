// A stand-in 2019 GTI: a sculpted body (car.bin) with lamps, glass and trim painted on by projection, plus built wheels.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const NOSE = 2.13;                       // x of the nose; s = distance back from it
const AX = { f: NOSE - 0.86, r: NOSE - 3.49 }, WY = 0.318, TRACK = 0.775;

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// Three views (front, rear, side). kind: r = glass or lens, g = matt black, b = bright metal. glow: what lights up.
function paintViews() {
  const S = 760, out = {};
  const view = (name, wM, x0, draw) => {
    const k = canvas(Math.round(wM * S), 1.6 * S), e = canvas(k.width >> 1, k.height >> 1);
    const kc = k.getContext('2d'), ec = e.getContext('2d');
    for (const [c, s] of [[kc, S], [ec, S / 2]]) { c.fillStyle = '#000'; c.fillRect(0, 0, 9999, 9999); c.setTransform(s, 0, 0, -s, -x0 * s, 1.6 * s); c.lineJoin = c.lineCap = 'round'; }
    draw(kc, ec);
    const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return t; };
    out[name] = { kind: tex(k), glow: tex(e) };
    out[name].glow.colorSpace = THREE.SRGBColorSpace;
  };
  const poly = (c, pts, r = 0.012) => {            // rounded polygon
    c.beginPath();
    const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    c.moveTo(...mid(pts[n - 1], pts[0]));
    for (let i = 0; i < n; i++) c.arcTo(...pts[i], ...mid(pts[i], pts[(i + 1) % n]), r), c.lineTo(...mid(pts[i], pts[(i + 1) % n]));
    c.closePath();
  };
  const fill = (c, col, pts, r) => { c.fillStyle = col; poly(c, pts, r); c.fill(); };
  const line = (c, col, w, pts) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); };
  const both = (f) => { f(1); f(-1); };
  const flip = (pts, m) => pts.map(([a, b]) => [a * m, b]);
  const text = (c, s, x, y, h, col, font = '700', mirror = 1) => { c.save(); c.translate(x, y); c.scale(mirror * h / 100, -h / 100); c.fillStyle = col; c.font = `${font} 100px "Arial Narrow", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 4); c.restore(); };
  const comb = (c, pts, step) => {                // honeycomb mesh inside a shape
    c.save(); poly(c, pts, 0.02); c.clip(); c.strokeStyle = '#a03060'; c.lineWidth = 0.004;
    for (let y = 0.1, r = 0; y < 0.8; y += step * 0.86, r++) for (let x = -1; x < 1; x += step) {
      c.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; c.lineTo(x + (r % 2) * step / 2 + Math.cos(a) * step * .56, y + Math.sin(a) * step * .56); } c.closePath(); c.stroke();
    } c.restore();
  };
  const LENS = '#ff0000', MATT = '#00ff00', METAL = '#0000ff', GAP = '#00ff00';

  view('front', 2.2, -1.1, (k, e) => {
    fill(k, LENS, [[-.70, 1.0], [-.555, 1.375], [.555, 1.375], [.70, 1.0]], .05);
    line(k, MATT, .012, [[-.60, 1.005], [-.1, 1.03], [-.02, 1.02]]); line(k, MATT, .012, [[-.02, 1.0], [.5, 1.02]]);
    const band = [[-.42, .632], [-.42, .70], [.42, .70], [.42, .632]];
    fill(k, MATT, band, .01); comb(k, band, .03);
    both((m) => {
      fill(k, LENS, flip([[.405, .625], [.41, .705], [.60, .745], [.90, .815], [.92, .74], [.80, .655], [.60, .628]], m), .02);
      line(e, '#eaf2ff', .010, flip([[.45, .652], [.60, .655], [.665, .672], [.69, .718]], m));
      line(e, '#eaf2ff', .010, flip([[.725, .735], [.735, .69], [.80, .70], [.87, .75]], m));
      for (const [x, y] of [[.555, .69], [.785, .728]]) { e.fillStyle = '#ffffff'; e.beginPath(); e.arc(x * m, y, .02, 0, 7); e.fill(); }
      const fin = [[.585, .30], [.60, .425], [.83, .45], [.85, .40], [.80, .31]];
      fill(k, MATT, flip(fin, m), .02);
      for (const y of [.335, .372, .409]) line(k, '#402000', .007, flip([[.61, y], [.82, y + .012]], m));
      line(k, GAP, .005, flip([[.44, .72], [.60, .762], [.80, .80]], m));
    });
    const low = [[-.53, .245], [-.50, .395], [.50, .395], [.53, .245]];
    fill(k, MATT, low, .03); comb(k, low, .036);
    k.fillStyle = MATT; k.fillRect(-1.1, 0, 2.2, .205);
    line(k, '#ff0000', .008, [[-.42, .632], [.42, .632]]); line(e, '#d00008', .008, [[-.80, .652], [-.60, .636], [-.40, .632], [.40, .632], [.60, .636], [.80, .652]]);
    k.fillStyle = METAL; k.beginPath(); k.arc(0, .678, .062, 0, 7); k.fill(); k.fillStyle = LENS; k.beginPath(); k.arc(0, .678, .052, 0, 7); k.fill();
    text(k, 'GTI', -.27, .668, .042, METAL, '900 italic'); text(e, 'GTI', -.27, .668, .042, '#7a0004', '900 italic');
  });

  view('rear', 2.2, -1.1, (k, e) => {
    fill(k, LENS, [[-.655, 1.01], [-.565, 1.30], [.565, 1.30], [.655, 1.01]], .06);
    line(k, MATT, .013, [[.02, 1.03], [-.12, 1.045], [-.42, 1.075]]);
    both((m) => {
      const L = [[.335, .895], [.36, .945], [.60, .965], [.92, .975], [.93, .85], [.62, .815], [.40, .86]];
      fill(k, LENS, flip(L, m), .02);
      e.save(); poly(e, flip(L, m), .02); e.clip(); fill(e, '#2a0003', flip(L, m), .02);
      line(e, '#ff0a12', .013, flip([[.40, .925], [.58, .943], [.585, .90], [.45, .885]], m));
      line(e, '#ff0a12', .016, flip([[.95, .955], [.655, .95], [.645, .865], [.95, .872]], m));
      line(e, '#ff0a12', .010, flip([[.95, .913], [.70, .91]], m)); e.restore();
      line(k, GAP, .006, flip([[.625, 1.0], [.622, .965]], m)); line(k, GAP, .006, flip([[.618, .82], [.60, .735], [.55, .70]], m));
      fill(k, LENS, flip([[.56, .345], [.57, .372], [.86, .40], [.86, .375]], m), .008); fill(e, '#3c0003', flip([[.56, .345], [.57, .372], [.86, .40], [.86, .375]], m), .008);
    });
    line(k, GAP, .006, [[-.55, .70], [.55, .70]]);
    line(k, '#000030', .007, [[-.62, .688], [.62, .688]]);
    k.fillStyle = MATT; k.fillRect(-1.1, 0, 2.2, .275); fill(k, MATT, [[-.70, .2], [-.62, .315], [.62, .315], [.70, .2]], .03);
    for (const x of [-.24, -.08, .08, .24]) line(k, '#208000', .012, [[x, .21], [x * .95, .30]]);
    k.fillStyle = METAL; k.beginPath(); k.arc(0, .905, .060, 0, 7); k.fill(); k.fillStyle = LENS; k.beginPath(); k.arc(0, .905, .050, 0, 7); k.fill();
    text(k, 'GTI', -.40, .775, .045, METAL, '900 italic'); text(e, 'GTI', -.40, .775, .045, '#a00006', '900 italic');
    e.fillStyle = '#7d7a66'; e.fillRect(-.155, .505, .31, .14); e.fillStyle = '#16306e'; e.fillRect(-.155, .615, .31, .03); e.fillStyle = '#a88a1c'; e.fillRect(-.155, .505, .31, .022);
    text(e, 'JLEVY', 0, .568, .072, '#10204a'); k.fillStyle = MATT; k.fillRect(-.17, .495, .34, .16);
  });

  view('side', 4.3, 0, (k, e) => {
    const win = [[1.53, .995], [1.72, 1.13], [2.02, 1.325], [2.30, 1.375], [2.80, 1.375], [3.22, 1.345], [3.33, 1.27], [3.44, 1.045], [3.40, 1.02], [2.4, 1.0]];
    fill(k, LENS, win, .03); k.strokeStyle = '#00a0a0'; k.lineWidth = .008; poly(k, win, .03); k.stroke();
    fill(k, '#c04000', [[2.40, 1.0], [2.44, 1.375], [2.53, 1.375], [2.51, 1.0]], .002); line(k, MATT, .016, [[3.09, 1.01], [3.06, 1.36]]); line(k, MATT, .010, [[1.80, 1.0], [1.80, 1.17]]);
    line(k, GAP, .006, [[1.50, .985], [1.47, .80], [1.475, .30], [1.52, .235]]);
    line(k, GAP, .006, [[2.475, 1.0], [2.47, .30], [2.45, .235]]);
    line(k, GAP, .006, [[3.40, 1.02], [3.34, .80], [3.16, .60], [3.05, .42], [2.98, .235]]);
    line(k, GAP, .005, [[1.52, .235], [2.98, .235]]); line(k, GAP, .005, [[.62, .845], [1.10, .925], [1.45, .968]]);
    line(k, GAP, .005, [[.30, .60], [.56, .62], [.60, .66]]); line(k, GAP, .005, [[3.86, .60], [4.05, .70]]);
    line(k, GAP, .005, [[3.58, .80], [3.58, .93], [3.74, .94], [3.76, .81], [3.58, .80]]);
    k.fillStyle = MATT; k.fillRect(0, 0, 4.3, .195);
    fill(k, LENS, [[.05, .68], [.10, .74], [.40, .80], [.66, .835], [.50, .735], [.30, .67]], .015); line(e, '#dfeaff', .010, [[.10, .70], [.34, .725], [.52, .775]]);
    fill(k, LENS, [[3.80, .925], [3.86, .965], [4.3, .975], [4.3, .85], [4.0, .84]], .02); fill(e, '#2a0003', [[3.80, .925], [3.86, .965], [4.3, .975], [4.3, .85], [4.0, .84]], .02);
    line(e, '#ff0a12', .015, [[4.3, .952], [3.90, .945], [4.0, .868], [4.3, .872]]);
    fill(k, LENS, [[.36, .56], [.52, .575], [.50, .59], [.37, .58]], .004); fill(e, '#5a2500', [[.36, .56], [.52, .575], [.50, .59], [.37, .58]], .004);
  });
  return out;
}

function bodyMaterial(v) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x020203, metalness: 0.0, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.018, envMapIntensity: 1 });
  m.userData.u = { head: { value: 1 }, tail: { value: 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { kF: { value: v.front.kind }, eF: { value: v.front.glow }, kR: { value: v.rear.kind }, eR: { value: v.rear.glow }, kS: { value: v.side.kind }, eS: { value: v.side.glow }, uHead: m.userData.u.head, uTail: m.userData.u.tail });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP; varying vec3 oN;').replace('#include <begin_vertex>', '#include <begin_vertex>\noP=position; oN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 oP; varying vec3 oN; uniform sampler2D kF,eF,kR,eR,kS,eS; uniform float uHead,uTail; vec3 K; vec3 E;`)
      .replace('#include <map_fragment>', `
      { vec3 n=normalize(oN); float s=${NOSE.toFixed(2)}-oP.x; float y=oP.y/1.6;
        vec2 uf=vec2((oP.z+1.1)/2.2,y), us=vec2(s/4.3,y);
        vec3 kf=texture2D(kF,uf).rgb, ef=texture2D(eF,uf).rgb, kr=texture2D(kR,uf).rgb, er=texture2D(eR,uf).rgb, ks=texture2D(kS,us).rgb, es=texture2D(eS,us).rgb;
        float side=smoothstep(-.02,.02,abs(n.z)-abs(n.x)*1.05); float fwd=step(0.,n.x);
        float up=(1.-smoothstep(.80,.86,n.y))*((oP.y>.93||s<.72||s>3.78)?1.:0.);
        bool mirror=abs(oP.z)>.86&&oP.y>.93; 
        vec3 kx=mix(kr,kf,fwd)*up, ex=mix(er,ef,fwd)*up;
        K=mix(kx,ks*step(n.y,.86),side); E=mix(ex,es,side);
        if(mirror){K=n.x<-.75?vec3(1.,0.,0.):vec3(0.);E=vec3(0.);}
        float rf=min(distance(oP.xy,vec2(${AX.f.toFixed(3)},${WY})),distance(oP.xy,vec2(${AX.r.toFixed(3)},${WY})));
        if(rf<.351&&abs(oP.z)<.93&&oP.y>.0){K=vec3(0.,1.,0.);E=vec3(0.);}
        if(oP.y<.17){K=vec3(0.,1.,0.);E=vec3(0.);}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004,.005,.006),K.r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006),K.g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75),K.b);
        E*= side>.5 ? (s<2.?uHead:uTail) : (fwd>.5?uHead:uTail); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(mix(roughness,.05,K.r),.62,K.g),.12,K.b);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=K.b;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-K.g;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=E;');
  };
  return m;
}

function wheel(mats) {
  const g = new THREE.Group(), R = 0.318, r = 0.232, W = 0.225;
  const pts = [[r - .012, -W * .42], [r + .012, -W * .5], [R - .028, -W * .5], [R - .006, -W * .40], [R, -W * .26], [R, W * .26], [R - .006, W * .40], [R - .028, W * .5], [r + .012, W * .5], [r - .012, W * .42]].map(([a, b]) => new THREE.Vector2(a, b));
  const lathe = (p, m, n = 72) => { const q = new THREE.Mesh(new THREE.LatheGeometry(p, n), m); q.rotation.x = Math.PI / 2; g.add(q); return q; };
  lathe(pts, mats.tyre);
  lathe([[r - .004, -W * .42], [r - .03, -W * .30], [r - .035, W * .28], [r - .012, W * .40], [r + .003, W * .45]].map(([a, b]) => new THREE.Vector2(a, b)), mats.rimDark);
  // five twin spokes: dark casting with a machined face
  const twin = (w0, w1, off0, off1, z, mat, depth) => {
    for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) {
      const s = new THREE.Shape(); const a = off0 * sd, b = off1 * sd;
      s.moveTo(a - w0, .05); s.lineTo(a + w0, .05); s.quadraticCurveTo((a + b) / 2 + w1 * .8, .13, b + w1, r - .008); s.lineTo(b - w1, r - .008); s.quadraticCurveTo((a + b) / 2 - w1 * .8, .13, a - w0, .05);
      const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: .003, bevelThickness: .004, bevelSegments: 2, curveSegments: 8 });
      const m = new THREE.Mesh(geo, mat); m.rotation.z = i * Math.PI * .4; m.position.z = z; g.add(m);
    }
  };
  twin(.013, .014, .016, .047, W * .30, mats.rimDark, .026); twin(.007, .009, .016, .047, W * .30 + .0275, mats.rimFace, .0015);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.058, .064, .04, 40), mats.rimDark); hub.rotation.x = Math.PI / 2; hub.position.z = W * .30 + .016; g.add(hub);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .008, 32), mats.rimFace); cap.rotation.x = Math.PI / 2; cap.position.z = W * .30 + .039; g.add(cap);
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .01, 6), mats.rimFace); const a = i * Math.PI * .4 + .3; b.rotation.x = Math.PI / 2; b.position.set(Math.cos(a) * .046, Math.sin(a) * .046, W * .30 + .037); g.add(b); }
  return g;
}

export async function buildCar() {
  const [res] = await Promise.all([fetch(import.meta.env.BASE_URL + 'car.bin'), MeshoptDecoder.ready]); if (!res.ok) throw new Error('car.bin: ' + res.status);
  const buf = await res.arrayBuffer(), [nv, ni, vl, xl] = new Uint32Array(buf, 0, 4);
  const vb = new Uint8Array(nv * 12), ib = new Uint8Array(ni * 4);
  MeshoptDecoder.decodeVertexBuffer(vb, nv, 12, new Uint8Array(buf, 16, vl)); MeshoptDecoder.decodeIndexBuffer(ib, ni, 4, new Uint8Array(buf, 16 + vl, xl));
  const idx = new Uint32Array(ib.buffer), pos = new Int16Array(vb.buffer), nor = new Int8Array(nv * 3), p = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { p[i * 3 + k] = pos[i * 6 + k] / 32767 * 2.5; nor[i * 3 + k] = vb[i * 12 + 8 + k] << 24 >> 24; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const car = new THREE.Group(), paint = bodyMaterial(paintViews());
  const body = new THREE.Group(); body.add(new THREE.Mesh(geo, paint)); car.add(body);
  const std = (c, r, m, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
  const mats = { tyre: std(0x0b0b0c, .82, 0), rimDark: std(0x15161a, .28, .85), rimFace: std(0xb9bcc2, .2, 1), disc: std(0x7b7d82, .32, 1), red: std(0x9c0a10, .35, .1), chrome: std(0xd6d8dc, .09, 1), black: std(0x050505, .6, 0), glossy: new THREE.MeshPhysicalMaterial({ color: 0x020203, roughness: .3, clearcoat: 1, clearcoatRoughness: .02 }) };
  const wheels = [], steer = [];
  for (const [x, f] of [[AX.f, 1], [AX.r, 0]]) for (const sd of [1, -1]) {
    const hold = new THREE.Group(); hold.position.set(x, WY, sd * TRACK); if (sd < 0) hold.rotation.y = Math.PI;
    const w = wheel(mats); hold.add(w); wheels.push({ w, sd });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(.168, .168, .024, 48), mats.disc); disc.rotation.x = Math.PI / 2; disc.position.z = .015; hold.add(disc);
    const cal = new THREE.Mesh(new THREE.TorusGeometry(.142, .034, 8, 16, 1.0), mats.red); cal.scale.z = 1.1; cal.rotation.z = (f ? 2.6 : -.5); cal.position.z = .018; if (sd < 0) cal.rotation.z = Math.PI - cal.rotation.z - 1.0; hold.add(cal);
    car.add(hold); if (f) steer.push(hold);
  }
  const cap = (x, y, z, l, r, m, ry = 0) => { const q = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 12), m); q.rotation.z = Math.PI / 2; const h = new THREE.Group(); h.add(q); h.position.set(x, y, z); h.rotation.y = ry; h.scale.z = .75; body.add(h); };
  for (const sd of [1, -1]) {
    cap(NOSE - 2.27, .835, sd * .862, .15, .017, mats.glossy); cap(NOSE - 3.06, .850, sd * .866, .15, .017, mats.glossy);
    for (const dz of [0]) { const t = new THREE.Mesh(new THREE.TorusGeometry(.040, .006, 12, 32), mats.chrome); t.rotation.y = Math.PI / 2; t.position.set(NOSE - 4.225, .245, sd * (.52 + dz)); body.add(t);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.039, .039, .12, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 1, roughness: .35, side: THREE.DoubleSide })); pipe.rotation.z = Math.PI / 2; pipe.position.set(NOSE - 4.165, .245, sd * .52); body.add(pipe); }
  }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(3.6, .05, 1.35), mats.black); floor.position.set(0, .19, 0); body.add(floor);
  car.traverse((q) => { if (q.isMesh) q.castShadow = true; });
  return { car, body, wheels, steer, paint, glow: paint.userData.u, WR: .318 };
}
