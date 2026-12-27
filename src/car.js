// A black 2019 GTI. The shape was measured from photos and built by tools/car; this file gives each part its material.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { lit, U, SQUEEZE } from './light.js';

const NOSE = 2.13, AXLE = { f: NOSE - .86, r: NOSE - 3.491 }, HUB = .317, TRACK = .768, RANGE = 2.5;   // metres
// part numbers, as in tools/car/build.py: +100 is on one side only, +200 turns with the wheel, +300 sits behind it
const [PAINT, GLASS, BLACK, SATIN, LENS, DARK, CHROME, RED, LED_WHITE, LED_RED, TAIL, MESH, RUBBER, AMBER, WHITE, REFLECTOR, SEAT, ALLOY, CALIPER, DISC] = Array(20).keys();

async function load() {
  const [res] = await Promise.all([fetch(import.meta.env.BASE_URL + 'car.bin'), MeshoptDecoder.ready]); if (!res.ok) throw new Error('car.bin: ' + res.status);
  const buf = await res.arrayBuffer(), n = new Uint32Array(buf, 0, 1)[0], parts = new Map(); let o = 4 + n;
  const indices = (count, len) => { const b = new Uint8Array(count * 4); if (count) MeshoptDecoder.decodeIndexBuffer(b, count, 4, new Uint8Array(buf, o, len)); o += len; return new Uint32Array(b.buffer); };
  for (const [id, nv, ni, vl, xl, nf, fl] of JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))) {
    const vb = new Uint8Array(nv * 12); MeshoptDecoder.decodeVertexBuffer(vb, nv, 12, new Uint8Array(buf, o, vl)); o += vl;
    parts.set(id, { q: new Int16Array(vb.buffer), idx: indices(ni, xl), few: indices(nf, fl) });
  }
  return parts;
}

// The file holds the right-hand half of the body; "both" adds its mirror image. The lighter triangles follow the full set.
function geometry({ q, idx, few }, both) {
  const nv = q.length / 6, k = both ? 2 : 1, p = new Int16Array(nv * 4 * k), w = new Int16Array(nv * k * 2), n = new Int16Array(nv * 4 * k), t = new Uint32Array((idx.length + few.length) * k);
  for (let i = 0; i < nv; i++) {
    let x = q[i * 6 + 4] / 32764, y = q[i * 6 + 5] / 32764, z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const l = 32767 / Math.hypot(x, y, z);
    for (let m = 0; m < k; m++) { const j = (m * nv + i) * 4, s = m ? -1 : 1; p.set([q[i * 6], q[i * 6 + 1], q[i * 6 + 2] * s, 0], j); w[j / 2] = q[i * 6 + 3]; n.set([x * l, y * l, z * l * s, 0], j); }
  }
  let o = 0; const put = (a) => { t.set(a, o); o += a.length; if (both) { for (let i = 0; i < a.length; i += 3) t.set([a[i] + nv, a[i + 2] + nv, a[i + 1] + nv], o + i); o += a.length; } }; put(idx); put(few);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 4, true)); g.setAttribute('open4', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(w, 2), 1, 0, true)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setIndex(new THREE.BufferAttribute(nv * k < 65536 ? new Uint16Array(t) : t, 1));
  g.userData = { all: idx.length * k, few: few.length * k }; return g;
}

// ---------- one shader for the whole car ----------
// uFlip is -1 while the car is drawn upside down for its mirror image in the road; the light is always worked out for the real one.
const VERT = `varying vec3 W,N,P; varying float open; uniform float uFlip,uRange; attribute float open4;
void main(){ vec4 w=modelMatrix*vec4(position.xyz*uRange,1.); open=open4; P=position.xyz*uRange; N=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; W=w.xyz; W.y*=uFlip; N.y*=uFlip; }`;
const FRAG = `varying vec3 W,N,P; varying float open; uniform float uFlip,rough,metal,tint; uniform vec3 colour,emit;
void main(){
  vec3 v=W-vec3(cameraPosition.x,cameraPosition.y*uFlip,cameraPosition.z); float far=length(v); v/=far; vec3 n=normalize(N); if(dot(n,v)>0.&&!gl_FrontFacing) n=-n;
  vec2 tt=uDir.xy,rr=vec2(-tt.y,tt.x),e=W.xz-uCar.xy;
  #define TRACK(a) vec3(dot(a.xz,rr),a.y,dot(a.xz,tt))
  #define WORLD(a) vec3(rr*a.x+tt*a.z,a.y).xzy
  vec3 o=vec3(uCar.w+dot(e,rr),W.y,uCar.z+dot(e,tt)),nt=TRACK(n),car=carSpace(W); float c=clamp(-dot(v,n),0.,1.),ao=clamp(open,0.,1.);
  #ifdef WHEEL
    ao*=mix(1.,.45,smoothstep(.10,.34,W.y-.30)*smoothstep(.80,.70,abs(car.z)))*smoothstep(-.1,.5,W.y+.18);   // darker up inside the arch
  #endif
  // how much of the scene one pixel of this curve sees
  vec3 dn=fwidth(n); float px1=far*uPx,bend2=min(length(dn)*1.1,.9);
  vec3 r=reflect(v,n); float F=pow(1.-c,5.)*(1.-min(bend2*1.6,.92));
  #if SCENE==2
    float sun=max(dot(n,SUN),0.)*smoothstep(.18,.55,ao); vec3 E=SUNLIGHT*sun+ambient(nt)*ao;
  #elif SCENE==1
    vec3 E=(flood(o,nt,1.)*smoothstep(.12,.6,ao)+ambient(nt)*ao);
  #else
    vec3 E=(ambient(nt)+direct(o,nt,1.))*ao;
  #endif
  // light seen in the surface
  #if defined(DULL)
    vec3 rf=(ambient(TRACK(r))*1.2)*ao;
  #else
    vec3 rt=TRACK(r); float sq=rough*rough; vec2 cone=vec2(uPx+bend2+sq*1.2); float soft=smoothstep(.02,.10,sq+bend2*.25); vec3 rf; float down=-rt.y;
    if(down>.0){   // the road, which mirrors the scene in turn
      float t=max(o.y,.02)/max(down,1e-3); vec3 q=along(o,rt,.5*uAt.x*rt.z*rt.z,min(t,60.)); vec3 under=ground(q); float near=contact(vec3(car.x,0.,car.z)+vec3(dot(r.xz,uDir.zw),0.,dot(r.xz,vec2(-uDir.w,uDir.z)))*min(t,60.));
      #ifndef CHEAP
        vec3 up=vec3(rt.x,down,rt.z); under+=trace(vec3(q.x,0.,q.z),up,WORLD(up),uAt.x,px1+t*cone.x,cone+GROUND_ROUGH,1.)*(.036+.964*pow(1.-down,5.))*GROUND_GLOSS;
      #endif
      vec3 h=vec3(rt.x,.02,rt.z); rf=under*near; if(down<.06+cone.x*.5) rf=mix(trace(o,h,WORLD(h),uAt.x,px1,cone,soft),rf,smoothstep(-cone.x*.5,.06+cone.x*.5,down));
    } else rf=trace(o,rt,r,uAt.x,px1,cone,soft);
    // recesses can't see out
    rf*=mix(smoothstep(.0,.55,ao+.12),1.,.10);
  #endif
  #ifdef CLEAR
    float k=.04+.96*F; vec3 col=colour*(tint*(E*2.+.02))+emit*tint+min(rf,vec3(60.))*k; float a=tint+(1.-tint)*k; gl_FragColor=vec4(squeeze(col),a);
  #else
    vec3 col;
    #ifdef COAT
      // clear coat over deep black pearl: a sharp reflection on top, a broad sheen beneath
      vec3 h=nt; vec3 sheen=ambient(normalize(TRACK(r)+nt*.6)); col=colour*E+sheen*ao*vec3(.017,.0175,.019)*(.35+.65*c)+rf*(.042+.958*F);
      #if SCENE==1
        for(int i=0;i<3;i++){ vec3 l=i<2?lampAt(o.z,i)-o:vec3(12.7,11.,(floor(o.z/LAMP)+.5)*LAMP)-o; float q=length(l); col+=WARM*ao*(.010+.05*F)*620./(q*q)*pow(max(dot(TRACK(r),l/q),0.),14.); }
      #elif SCENE==2
        col+=SUNLIGHT*sun*.020*pow(max(dot(r,SUN),0.),6.);
      #endif
    #else
      vec3 f0=mix(vec3(.04),colour,metal); col=colour*E*(1.-metal)+rf*(f0+(max(vec3(1.-rough),f0)-f0)*F)*(metal>.5?1.:1.-rough*.6);
    #endif
    col+=emit; gl_FragColor=vec4(squeeze(col),1.);
  #endif
}`;
const flip = { value: 1 }, range = { value: RANGE };
// [colour, roughness, metalness, own light]
function surface([hex, rough, metal = 0, emit = 0x000000, k = 1, x = {}], wheel) {
  const { tint, defines = {}, ...rest } = x;
  return lit(VERT, FRAG, { ...rest,
    uniforms: { uFlip: flip, uRange: range, rough: { value: rough }, metal: { value: metal }, tint: { value: tint ?? 1 }, colour: { value: new THREE.Color(hex) }, emit: { value: new THREE.Color(emit).multiplyScalar(k) } },
    defines: { ...(rough >= .5 ? { DULL: 1 } : rough > .25 ? { CHEAP: 1 } : {}), ...(wheel ? { WHEEL: 1 } : {}), ...defines } });
}
const pane = (tint, x = {}) => ({ tint, defines: { CLEAR: 1, ...x.defines }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
const LOOK = {
  [PAINT]: [0x020204, .02, 0, 0, 1, { defines: { COAT: 1 } }], [GLASS]: [0x010202, .02, 0, 0, 1, pane(.72)], [BLACK]: [0x030304, .10], [SATIN]: [0x0b0c0d, .5], [LENS]: [0x000000, .02, 0, 0, 1, pane(.05)], [DARK]: [0x040405, .85],
  [CHROME]: [0xdfe2e7, .10, 1, 0xc8ccd4, .045], [RED]: [0xc00510, .30, 0, 0x600004, .5], [TAIL]: [0x3d0006, .03, 0, 0x3d0006, .10, pane(.5)], [MESH]: [0x141517, .30], [RUBBER]: [0x0d0d0e, .82],
  [AMBER]: [0xb84a06, .25, 0, 0xff5a00, .12], [WHITE]: [0xc4b8b8, .28], [REFLECTOR]: [0x9c0208, .15, 0, 0x7a0004, .5], [SEAT]: [0x141416, .5], [ALLOY]: [0xd3d6da, .26, .86, 0xaab0ba, .015], [CALIPER]: [0xb00a12, .28], [DISC]: [0x85878c, .32, 1],
};
const lamp = (hex) => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(hex) }, uRange: range }, vertexShader: 'uniform float uRange; void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xyz*uRange,1.); }', fragmentShader: SQUEEZE + 'uniform vec3 c; void main(){ gl_FragColor=vec4(squeeze(c),1.); }' });

function plates() {   // black and gold like the real car's, with a made-up number, front and rear
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#2b2b2d'; x.lineWidth = 10; x.strokeRect(9, 9, 494, 238);
  x.fillStyle = '#e8a21c'; x.textAlign = 'center'; x.font = '700 40px "Arial Narrow", Arial, sans-serif'; x.fillText('CALIFORNIA', 256, 62); x.font = '700 142px "Arial Narrow", Arial, sans-serif'; x.fillText('J LEVY', 256, 204);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = lit('varying vec2 u; varying vec3 N; void main(){ u=uv; N=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', `varying vec2 u; varying vec3 N; uniform sampler2D t; void main(){ vec3 n=normalize(N); vec3 E=ambient(vec3(dot(n.xz,vec2(-uDir.y,uDir.x)),n.y,dot(n.xz,uDir.xy)));
    #if SCENE==2
      E+=SUNLIGHT*max(dot(n,SUN),0.);
    #else
      E+=.35;
    #endif
    gl_FragColor=vec4(squeeze(texture2D(t,u).rgb*E*1.3),1.); }`, { uniforms: { t: { value: t } } });
  const edge = new THREE.MeshBasicMaterial({ color: 0x050505 }), sides = [m, m, edge, edge, edge, edge];   // lettering on the faces only
  const g = new THREE.Group(), rear = new THREE.Mesh(new THREE.BoxGeometry(.008, .152, .305), sides), front = new THREE.Mesh(new THREE.BoxGeometry(.012, .160, .318), sides); rear.position.set(NOSE - 4.243, .508, 0); front.position.set(NOSE + .012, .432, 0); g.add(rear, front); return g;
}

// the star and halo a bright lamp makes in a lens
function flares() {
  const spots = [[1.93, .665, .60, 1], [1.93, .665, -.60, 1], [-2.02, .885, .66, -1], [-2.02, .885, -.66, -1]], g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4)); g.instanceCount = 4;
  const m = new THREE.ShaderMaterial({ uniforms: { uHead: U.uHead, uTail: U.uTail }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 at; varying vec2 p; varying vec3 c; uniform float uHead,uTail; void main(){ p=position.xy*2.; vec4 w=modelMatrix*vec4(at.xyz,1.); vec3 to=cameraPosition-w.xyz; float far=length(to); to/=far; float face=dot(to,mat3(modelMatrix)*vec3(at.w,0.,0.)),s; 
      if(at.w>0.){ s=smoothstep(.15,1.,face); c=vec3(.80,.90,1.)*s*s*min(uHead/7.,3.)*.55; s=1.5; } else { s=smoothstep(.2,1.,face); c=vec3(1.,.03,.03)*s*uTail*.075; s=1.0; }
      vec4 v=viewMatrix*w; v.xyz*=1.-.35/far; v.xy+=position.xy*s*(1.+far*.03); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec2 p; varying vec3 c; void main(){ float r=length(p),e=smoothstep(1.,.2,r); vec2 a=abs(p),b=abs(vec2(p.x+p.y,p.x-p.y))*.7071; float star=exp(-a.y*46.)*exp(-a.x*3.2)+.35*exp(-a.x*60.)*exp(-a.y*5.)+.22*(exp(-b.x*70.)*exp(-b.y*7.)+exp(-b.y*70.)*exp(-b.x*7.)); gl_FragColor=vec4(c*e*(.10*exp(-r*r*14.)+.018*exp(-r*2.6)+star*.36),1.); }` });
  const f = new THREE.Mesh(g, m); f.frustumCulled = false; f.renderOrder = 5; return f;
}

export async function buildCar() {
  const parts = await load(), M = new Map(), material = (id) => { const wheel = id >= 200, k = (id % 100) + (wheel ? 100 : 0); if (!M.has(k)) M.set(k, surface(LOOK[id % 100], wheel)); return M.get(k); };
  const white = lamp(0xeaf1ff), red = lamp(0xff0a12); for (const k of [0, 100]) M.set(LED_WHITE + k, white).set(LED_RED + k, red);
  const car = new THREE.Group(), body = new THREE.Group(), wheels = [], steer = [], meshes = []; car.add(body);
  const mesh = (id, both) => { const m = new THREE.Mesh(geometry(parts.get(id), both), material(id)); m.frustumCulled = false; if ([GLASS, LENS, TAIL].includes(id)) m.renderOrder = 4; return m; };
  for (const id of parts.keys()) if (id < 200) body.add(mesh(id, id < 100));
  const extra = flares(); body.add(plates(), extra); const floor = new THREE.Mesh(new THREE.BoxGeometry(3.5, .05, 1.35), new THREE.MeshBasicMaterial({ color: 0x000000 })); floor.position.set(.17, .21, 0);
  const back = new THREE.Mesh(new THREE.BoxGeometry(.02, .235, .9), floor.material); back.position.set(NOSE - 3.98, .3425, 0); body.add(floor, back);   // behind the rear honeycomb

  const turning = [...parts.keys()].filter((id) => id >= 200 && id < 300).map((id) => mesh(id)), still = [...parts.keys()].filter((id) => id >= 300).map((id) => mesh(id));
  for (const [x, front] of [[AXLE.f, 1], [AXLE.r, 0]]) for (const sd of [1, -1]) {
    const hold = new THREE.Group(), w = new THREE.Group(), brake = new THREE.Group(); hold.position.set(x, HUB, sd * TRACK); if (sd < 0) hold.rotation.y = Math.PI;
    turning.forEach((m) => w.add(m.clone())); still.forEach((m) => brake.add(m.clone())); w.rotation.z = .3 * x;
    brake.rotation.z = (front === 1) === (sd > 0) ? Math.PI - .25 : .25;   // calipers face the middle of the car
    hold.add(w, brake); car.add(hold); wheels.push({ w, sd }); if (front) steer.push(hold);
  }
  car.traverse((m) => { if (m.geometry?.userData.all) meshes.push(m); });
  // draw the car upside down, with fewer triangles, for its image in the road
  const upended = (on) => { flip.value = on ? -1 : 1; car.scale.y = flip.value; extra.visible = !on; for (const { geometry: g } of meshes) on ? g.setDrawRange(g.userData.all, g.userData.few) : g.setDrawRange(0, g.userData.all); car.updateMatrixWorld(true); };
  const bright = [white, red].map((m) => m.uniforms.c.value.clone()), lamps = (head, tail) => { U.uHead.value = head; U.uTail.value = tail; white.uniforms.c.value.copy(bright[0]).multiplyScalar(head); red.uniforms.c.value.copy(bright[1]).multiplyScalar(tail); };
  return { car, body, wheels, steer, upended, lamps, WR: HUB, exhaust: [new THREE.Vector3(NOSE - 4.2, .283, .531), new THREE.Vector3(NOSE - 4.2, .283, -.531)] };
}
