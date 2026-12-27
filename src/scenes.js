// What stands around the track in each scene. The light itself, and every reflection of it, is in light.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LEN, mod, frame, ribbon, instances, every, points } from './track.js';
import { LINE } from './race.js';
import { U, LAMP, PLACE, SQUEEZE, SUN, lit } from './light.js';

export const SCENES = [
  { id: 'tunnel', name: 'Light tunnel', exposure: 1.1, bloom: .085, shadow: .8 },
  { id: 'night', name: 'Night circuit', exposure: 1.5, bloom: .09, shadow: .9 },
  { id: 'coast', name: 'Sunset coast', exposure: .92, bloom: .06, shadow: .8 },
];

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// tiling noise: rg = slope, b = fine grain, a = broad patches
function noiseTexture(size = 512) {
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, rnd); return (x, y) => { const u = x / size * cells, v = y / size * cells, i = u | 0, j = v | 0, a = u - i, b = v - j, s = (t) => t * t * (3 - 2 * t), q = (p, r) => g[(p % cells) + (r % cells) * cells]; const A = s(a), B = s(b); return (q(i, j) * (1 - A) + q(i + 1, j) * A) * (1 - B) + (q(i, j + 1) * (1 - A) + q(i + 1, j + 1) * A) * B; }; };
  const fine = [layer(256), layer(128), layer(64)], big = [layer(4), layer(8), layer(16), layer(32)], h = new Float32Array(size * size), d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = fine[0](x, y) * .6 + fine[1](x, y) * .3 + fine[2](x, y) * .1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, e = h[y * size + (x + 1) % size] - h[i], f = h[((y + 1) % size) * size + x] - h[i]; let b = 0, w = .5; for (const l of big) { b += l(x, y) * w; w *= .55; } d.set([128 - e * 200, 128 - f * 200, h[i] * 255, b * 235], i * 4); }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2; t.needsUpdate = true; return t;
}

const AROUND = PLACE + 'void main(){ place(); }', IN = 'varying vec3 Q,W,T,N;\n';
// directions in track space for the point being drawn
const HERE = `vec2 tt=normalize(T.xy),rr=vec2(-tt.y,tt.x); vec3 v=W-cameraPosition; float far=length(v); v/=far; vec3 d=vec3(dot(v.xz,rr),v.y,dot(v.xz,tt)); float pw=far*uPx;
  #define WORLD(a) vec3(rr*a.x+tt*a.z,a.y).xzy
`;

// ---------- the road, polished in the tunnel, damp at night, dry on the coast ----------
const ROAD = IN + `uniform sampler2D tM; uniform vec2 uInv; uniform vec4 uBox; uniform float uLevel;
void main(){ ${HERE}
  vec2 R=Q.xz; float a=abs(R.x),c=max(-v.y,.001),bay=wrap(R.y-uStop,LEN); vec3 car=carSpace(W); float near=contact(car); vec2 fw=max(fwidth(R),1e-4);
  vec4 g1=texture2D(tN,R*.55),g2=texture2D(tN,R*.021+.3),g3=texture2D(tN,R*vec2(.16,.012)); vec2 bump=g1.rg*2.-1.; vec3 col,E; float rough,gloss=1.,soft;
  #if SCENE==0
    float joint=1.-.7*px(wrap(R.y,RING*.5),-.012,.012,fw.y)-.7*px(abs(R.x),3.188,3.212,fw.x);
    rough=.004+.013*smoothstep(.35,.75,g2.a)+.005*g3.a; bump*=.0022; soft=.45; gloss=joint; col=vec3(1.)*(.8+.4*g1.b)*joint;
    float line=px(abs(bay),2.96,3.04,fw.y)*step(a,3.2)+px(a,3.12,3.2,fw.x)*step(abs(bay),3.);
    E=ground(vec3(R.x,0.,R.y))*near; vec3 light=beams(car)+brakes(car); col=col*(E+vec3(.012)*light)+vec3(.30)*min(line,1.)*(uL*.22+light*.6)*near;
  #else
    float tyre=exp(-pow((a-1.)/.55,2.)),wear=.70+.30*g1.b,edge=px(a,6.02,6.18,fw.x); 
    col=vec3(.032,.033,.036)*(.45+g1.b*1.1)*(.75+.5*g3.a)*(1.-.28*tyre); col=mix(col,vec3(.55)*wear,edge*.9);
    float line=px(abs(bay),2.88,3.06,fw.y)*step(a,5.9)+px(a,1.3,1.4,fw.x)*step(abs(bay),2.9); col=mix(col,vec3(.55)*wear,min(line,1.)*.85);
    float off=smoothstep(6.5,6.56,a);
    #if SCENE==1
      float grass=smoothstep(9.45,9.7,a+.25*g1.b); vec4 g4=texture2D(tN,R*.03);
      col=mix(col,vec3(.05,.052,.056)*(.5+g1.b),off); col=mix(col,vec3(.018,.030,.010)*(.3+g1.b*1.2)*(.5+g4.a),grass);
      float puddle=smoothstep(.44,.62,g2.a+.10*g3.a),wet=mix(.40,1.,puddle)*(1.-.7*off)*(1.-grass); rough=mix(.30,.012,wet*wet); bump*=mix(.11,.004,wet); gloss=wet*(1.-.25*edge); soft=1.; col*=mix(1.,.45,wet);
      vec3 l=lampAt(R.y,0)-Q; float sh=mix(1.,shade(car,normalize(vec3(dot(WORLD(l).xz,uDir.zw),l.y,dot(WORLD(l).xz,vec2(-uDir.w,uDir.z))))),step(length(car.xz),14.));
      E=flood(Q,vec3(0.,1.,0.),sh)+vec3(.02,.022,.03);
    #else
      col=mix(col*1.9,vec3(.17,.13,.085)*(.5+g1.b*.9),off); rough=.22; bump*=.10; soft=1.; gloss=.55*(1.-.8*off);
      float sh=shade(car,vec3(dot(SUN.xz,uDir.zw),SUN.y,dot(SUN.xz,vec2(-uDir.w,uDir.z)))); E=SUNLIGHT*SUN.y*2.6*mix(1.,sh,.96)*(.75+.5*g1.b)+vec3(.17,.20,.33); gloss*=mix(.35,1.,sh);
    #endif
    col*=(E+beams(car)*(SCENE==1?3.:1.))*near+brakes(car);
  #endif
  if(gloss>.02){
    vec3 n=normalize(vec3(bump.x,1.,bump.y)); vec3 r=reflect(d,n); r.y=max(r.y,.004); r=normalize(r); vec2 cone=uPx+rough*vec2(max(c*1.5,SCENE==0?.4:.2),1.);
    vec3 rf=trace(vec3(R.x,0.,R.y),r,WORLD(r),T.z,pw,cone,soft);
    // the car, from its own small mirror image, softer the rougher the road
    vec2 at=gl_FragCoord.xy*uInv+bump*vec2(.35,1.)*.5; if(at.x>uBox.x&&at.y>uBox.y&&at.x<uBox.z&&at.y<uBox.w){
      float spread=.0015+rough*.10,lod=uLevel+log2(1.+rough*60.); vec4 m=textureLod(tM,at,lod)*.42+(textureLod(tM,at-vec2(0.,spread*1.4),lod)+textureLod(tM,at+vec2(0.,spread*1.4),lod))*.29;
      rf=mix(rf,unsqueeze(m.rgb/max(m.a,.01)),clamp(m.a,0.,1.)); }
    float F=(.036+.964*pow(1.-c,5.))*(1.-min(rough*1.6,.7)); col+=rf*F*gloss*(SCENE==1?1.25:1.1)*mix(near,1.,.45);
  }
  #if SCENE==0
    col=fog(col,far);
  #elif SCENE==1
    col=fog(col,far);
  #else
    col=fog(col,v,far);
  #endif
  gl_FragColor=vec4(squeeze(col),1.); }`;

// ---------- tunnel walls: the same function the reflections use, plus their own soft reflections ----------
const WALLS = IN + `void main(){ ${HERE} float best=1e4; int id=0; for(int i=0;i<6;i++){ float g=abs(WALL[i].z-WALL[i].x*Q.x-WALL[i].y*Q.y); if(g<best){best=g;id=i;} }
  vec3 n=-vec3(WALL[id].xy,0.); float c=max(-dot(d,n),.001); vec2 w=vec2(length(vec2(dFdx(Q.z),dFdy(Q.z))),length(id==2||id==3||id==4?vec2(dFdx(Q.x),dFdy(Q.x)):vec2(dFdx(Q.y),dFdy(Q.y))));
  vec3 col=shell(Q,id,max(w,1e-4),0.); vec4 g=texture2D(tN,(id==3?Q.xz:Q.yz)*vec2(.35,.05)); col*=.86+.28*g.b;
  gl_FragColor=vec4(squeeze(fog(col,far)),1.); }`;

// ---------- anything solid ----------
const SOLID = IN + `uniform vec3 colour; uniform float rough,metal; void main(){ ${HERE} vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.); vec3 m=vec3(dot(n.xz,rr),n.y,dot(n.xz,tt)); vec3 col=colour;
  #if SCENE==2
    vec3 E=SUNLIGHT*max(dot(n,SUN),0.)+ambient(m);
  #elif SCENE==1
    vec3 E=flood(Q,m,1.)+ambient(m);
  #else
    vec3 E=ambient(m);
  #endif
  vec3 r=reflect(d,m); vec3 rf=metal>.5&&r.y>0.?trace(Q+m*.05,r,WORLD(r),T.z,pw,vec2(rough,rough),1.):ambient(r); float F=pow(1.-max(-dot(d,m),0.),5.);
  col=col*E*(1.-metal)+rf*mix(vec3(.04+.5*F*(1.-rough)),colour,metal);
  #if SCENE==2
    col=fog(col,v,far);
  #else
    col=fog(col,far);
  #endif
  gl_FragColor=vec4(squeeze(col),1.); }`;
const solid = (hex, rough = .7, metal = 0) => lit(AROUND, SOLID, { uniforms: { colour: { value: new THREE.Color(hex) }, rough: { value: rough }, metal: { value: metal } }, side: THREE.DoubleSide });

// ---------- things that glow, or are simply one colour ----------
const plain = (hex, k = 1, map = null) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(hex).multiplyScalar(k) }, uL: { value: new THREE.Color(1, 1, 1) }, t: { value: map } }, defines: map ? { MAP: 1 } : {},
  vertexShader: `varying vec2 u; void main(){ u=uv; vec4 p=vec4(position,1.);
    #ifdef USE_INSTANCING
      p=instanceMatrix*p;
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*p; }`,
  fragmentShader: SQUEEZE + `varying vec2 u; uniform vec3 c,uL; uniform sampler2D t; void main(){ vec3 q=c*uL;
    #ifdef MAP
      q*=texture2D(t,u).rgb;
    #endif
    gl_FragColor=vec4(squeeze(q),1.); }` });
const glow = (hex, k) => { const m = plain(hex, k); m.uniforms.uL = U.uL; return m; };

export function buildScenes(scene, stops, quality) {
  U.tN.value = noiseTexture();
  const mirror = { tM: { value: null }, uInv: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector4() }, uLevel: { value: 0 } }, groups = SCENES.map(() => new THREE.Group()), [tunnel, night, coast] = groups; scene.add(...groups);
  const add = (g, geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 1; g.add(m); return m; };
  const road = add(scene, ribbon([[-60, -.05], [-11.9, 0], [-9.6, 0], [-3, 0], [3, 0], [9.6, 0], [11.9, 0], [60, -.05]], 2), lit(AROUND, ROAD, { uniforms: mirror, side: THREE.DoubleSide }));

  // ---------- signs at each stop ----------
  const signs = new THREE.Group(), post = plain(0x15171a, .25), box = plain(0x0a0b0d, .5), bar = plain(0xff0008, 1.7); scene.add(signs);
  stops.forEach((q) => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 560; const x = c.getContext('2d');
    x.fillStyle = '#050608'; x.fillRect(0, 0, 2048, 560); x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
    let h = 330; x.textAlign = 'right'; do { x.font = `800 ${h}px Overpass, "Helvetica Neue", Arial, sans-serif`; h -= 6; } while (x.measureText(q.sign).width > 1440);
    x.fillText(q.sign, 1968, 330); x.font = '600 104px Overpass, "Helvetica Neue", Arial, sans-serif'; x.fillStyle = '#ff2a30'; x.fillText(q.years, 1964, 482);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; q.map = t;
    const g = new THREE.Group(), f = frame(q.s - 5.5); g.position.copy(f.p).addScaledVector(f.r, 11.2); g.rotation.y = f.yaw + Math.PI;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.65), plain(0xffffff, 1.6, t)); face.position.set(0, 4.5, .14); g.add(face);
    const back = new THREE.Mesh(new THREE.BoxGeometry(17.3, 4.95, .26), box); back.position.y = 4.5; g.add(back);
    for (const sx of [-6.5, 6.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.28, 2.2, .24), post); p.position.set(sx, 1.05, -.02); g.add(p); }
    const b = new THREE.Mesh(new THREE.BoxGeometry(17.3, .05, .06), bar); b.position.set(0, 1.97, .16); g.add(b); signs.add(g);
  });

  // ---------- the start and finish line, and the edges of the road: only there for a race ----------
  const line = new THREE.Group(); line.visible = false; scene.add(line);
  { const c = document.createElement('canvas'); c.width = 2048; c.height = 192; const x = c.getContext('2d');
    x.fillStyle = '#050608'; x.fillRect(0, 0, 2048, 192); x.fillStyle = '#fff';
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) for (const at of [0, 2048 - 576]) x.fillRect(at + i * 48, j * 48, 48, 48);
    x.font = '800 128px Overpass, "Helvetica Neue", Arial, sans-serif'; x.textAlign = 'center'; x.fillText('Start / Finish', 1024, 142);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; line.userData.map = t;
    const g = new THREE.Group(), f = frame(LINE); g.position.copy(f.p); g.rotation.y = f.yaw - Math.PI / 2; line.add(g);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(18.2, 1.7), plain(0xffffff, 1.3, t)); face.position.set(0, 6, .2); g.add(face);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(18.6, 1.9, .3), box); beam.position.y = 6; g.add(beam);
    for (const k of [-9.2, 9.2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.3, 7, .3), post); p.position.set(k, 3.5, 0); g.add(p); }
    const tile = new THREE.PlaneGeometry(.62, .62).rotateX(-Math.PI / 2), tiles = []; for (let i = 0; i < 20; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) tiles.push(tile.clone().translate((i - 9.5) * .62, .02, (j - 1) * .62));
    g.add(new THREE.Mesh(mergeGeometries(tiles), plain(0xffffff, .5)));
    for (const k of [-1, 1]) add(line, ribbon([[k * 6.1, .02], [k * 6.24, .02]], 3), plain(0xff0008, 1.1)); }

  // ---------- light tunnel ----------
  const W = 9.4, H = 8.4;
  add(tunnel, ribbon([[-W, 0], [-W - .1, 4.2], [-W + 1.6, H - .5], [-5, H], [5, H], [W + 1, H], [W + 2.4, H - 1], [W + 2.4, 0]], 1.5), lit(AROUND, WALLS, { side: THREE.DoubleSide }));
  add(tunnel, ribbon([[W - .15, .22], [W - .15, .28]], 3), plain(0xff0008, 1.7));

  // ---------- night circuit ----------
  const SKY = 'varying vec3 D; void main(){ D=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', dome = new THREE.SphereGeometry(10, 48, 24);
  const heaven = (g, n, body) => { const m = add(g, dome, lit(SKY, body, { defines: { SCENE: n }, side: THREE.BackSide, depthWrite: false })); m.renderOrder = 2; };
  heaven(night, 1, `varying vec3 D; float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    void main(){ vec3 d=normalize(D),c=sky(d),g=d*170.,i=floor(g); float s=step(.9965,h3(i)),r=length(fract(g)-.5); c+=s*(.4+h3(i+7.))*.55*vec3(.85,.92,1.)*smoothstep(.45,.0,r)*smoothstep(.06,.35,d.y); gl_FragColor=vec4(squeeze(c),1.); }`);
  { const s = every(LAMP, (q) => [q, -11.5]), heads = mergeGeometries([-1, -.5, 0, .5, 1].map((x) => new THREE.BoxGeometry(.4, .36, .1).rotateX(.55).translate(x, 11, .14)));
    night.add(instances(new THREE.CylinderGeometry(.08, .15, 11, 10).translate(0, 5.5, 0), solid(0x2a2d31, .5), s), instances(new THREE.BoxGeometry(2.6, .5, .14).translate(0, 11, 0), solid(0x101113, .5), s), instances(heads, glow(0xffeeda, 42), s));
    const o = every(LAMP, (q) => [q + LAMP / 2, 12.7, Math.PI]); night.add(...[...night.children].filter((m) => m.isInstancedMesh).map((m) => instances(m.geometry, m.material, o)));
    for (const k of [-1, 1]) add(night, ribbon([[k * 9.86, .80], [k * 9.86, .85]], 3), glow(0xffe6c2, 3.4));
    add(night, ribbon([[-13.6, 0], [-13.6, 3.3]], 3), lit(AROUND, IN + `void main(){ ${HERE} vec4 g=texture2D(tN,Q.zy*vec2(.12,.5)); vec3 c=pits(Q,max(fwidth(Q.zy),1e-4),0.)*(.8+.4*g.b); gl_FragColor=vec4(squeeze(fog(c,far)),1.); }`, { side: THREE.DoubleSide }));
    const kerb = lit(AROUND, IN + `void main(){ ${HERE} float e=fract(Q.z/3.),w=fwidth(Q.z)/3.; vec3 c=mix(vec3(.42,.012,.014),vec3(.55),px(e,.5,1.,w)); vec4 g=texture2D(tN,Q.xz*.5); vec3 car=carSpace(W); c*=(.6+.6*g.b)*(flood(Q,vec3(0.,1.,0.),1.)*.8+.02+beams(car)); gl_FragColor=vec4(squeeze(fog(c,far)),1.); }`, { side: THREE.DoubleSide });
    for (const k of [-1, 1]) add(night, ribbon([[k * 6.45, 0], [k * 6.7, .035], [k * 7.35, .05], [k * 7.5, 0]], 2), kerb);
    // a low line of distant lights
    const pts = [], cl = []; for (let i = 0; i < 900; i++) { const a = rnd() * 6.283, r = 520 + rnd() * 260, y = 1 + rnd() ** 3 * 30; pts.push(Math.cos(a) * r, y, Math.sin(a) * r); const w = rnd(); cl.push(...(w < .7 ? [1.6, 1, .5] : w < .93 ? [1.2, 1.3, 1.5] : [1.8, .1, .08])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
    const far = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { size: mirror.uLevel }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 color; varying vec3 c; void main(){ c=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=4.; }', fragmentShader: 'varying vec3 c; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(c*.45*smoothstep(.5,.1,r),1.); }' })); far.frustumCulled = false; far.renderOrder = 3; night.add(far); }

  // ---------- sunset coast ----------
  heaven(coast, 2, 'varying vec3 D; void main(){ gl_FragColor=vec4(squeeze(sky(normalize(D),uPx)),1.); }');
  { // hills inside the lap, a bluff down to the sea outside it
    const { P, T } = points, N = P.length, n = quality.land, g = new THREE.PlaneGeometry(900, 900, n, n).rotateX(-Math.PI / 2), p = g.attributes.position, col = [], sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const roll = (x, z) => Math.sin(x * .021 + 1.3 * Math.sin(z * .017)) * .5 + Math.sin(z * .029 + 1.7 * Math.sin(x * .013 + 2)) * .35 + Math.sin(x * .071 + z * .053) * .15;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); let best = 1e9, bi = 0; for (let j = 0; j < N; j += 12) { const d = (P[j].x - x) ** 2 + (P[j].z - z) ** 2; if (d < best) best = d, bi = j; }
      const lat = (x - P[bi].x) * -T[bi].z + (z - P[bi].z) * T[bi].x, d = Math.sqrt(best), k = roll(x, z); let y = -.45 + sm(12, 26, d) * (k * .8 + .3);
      if (lat < 0) y += sm(16, 95, d) * (26 + k * 24) + sm(16, 60, d) * Math.sin(x * .16) * Math.sin(z * .14) * 1.2; else y -= sm(20, 46, d + k * 6) * 26;
      p.setY(i, y); const t = .75 + .35 * Math.sin(x * .4) * Math.sin(z * .37) + k * .2, rock = sm(-1, -6, y); col.push((.17 * (1 - rock) + .13 * rock) * t, (.125 * (1 - rock) + .095 * rock) * t, (.050 * (1 - rock) + .07 * rock) * t); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const world = 'varying vec3 W,N,C; attribute vec3 color; void main(){ vec4 w=modelMatrix*vec4(position,1.); W=w.xyz; N=normal; C=color; gl_Position=projectionMatrix*viewMatrix*w; }';
    add(coast, g, lit(world, `varying vec3 W,N,C; void main(){ vec3 v=W-cameraPosition; float far=length(v); v/=far; vec4 q=texture2D(tN,W.xz*.13),q2=texture2D(tN,W.xz*.017),q3=texture2D(tN,W.xz*.55); vec3 n=normalize(normalize(N)+vec3(q.r-.5,0.,q.g-.5)*1.5+vec3(q3.r-.5,0.,q3.g-.5)*.8);
      vec3 c=C*(.30+1.0*q.b)*(.55+.9*q2.a)*(.7+.6*q3.b)*mix(vec3(.62,.86,.62),vec3(1.12,1.,.9),smoothstep(.35,.62,q2.b*.5+q2.a*.5)); c*=SUNLIGHT*max(dot(n,SUN)*.85+.1,0.)*1.25+ambient(n)*.8; c+=C*SUNLIGHT*.35*pow(max(dot(v,SUN),0.),4.)*q.b; gl_FragColor=vec4(squeeze(fog(c,v,far)),1.); }`, { defines: { SCENE: 2 } }));
    const sea = add(coast, new THREE.CircleGeometry(3000, 96).rotateX(-Math.PI / 2), lit(world.replace(' attribute vec3 color;', '').replace('C=color;', 'C=vec3(0.);'), `varying vec3 W,N,C; void main(){ vec3 v=W-cameraPosition; float far=length(v); v/=far; float k=clamp(1.-far/1500.,.12,1.);
      vec2 a=texture2D(tN,W.xz*.012+uTime*.006).rg+texture2D(tN,W.xz*.0043-uTime*.003).rg-1.,b=texture2D(tN,W.xz*.0011+uTime*.0011).rg-.5; vec3 n=normalize(vec3((a*.75+b*.9)*k,1.).xzy); float f=.02+.98*pow(1.-max(-dot(n,v),0.),5.); vec3 r=reflect(v,n); r.y=abs(r.y);
      vec3 c=mix(vec3(.010,.035,.050),skyBase(r)*.85,min(f,.8)); c+=SUNLIGHT*7.*pow(max(dot(r,SUN),0.),260.); gl_FragColor=vec4(squeeze(fog(c,v,far)),1.); }`, { defines: { SCENE: 2 } })); sea.position.y = -14;
    // dry grass
    const blade = mergeGeometries(Array.from({ length: 11 }, () => { const b = new THREE.BufferGeometry(), a = rnd() * 6.28, r = rnd() * .16, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .22 + rnd() * .3, w = .012, lx = (rnd() - .5) * .3, lz = (rnd() - .5) * .3; b.setAttribute('position', new THREE.Float32BufferAttribute([x - w, 0, z, x + w, 0, z, x + lx, h, z + lz], 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return b; }));
    const tufts = Array.from({ length: quality.grass }, () => [rnd() * LEN, (rnd() < .5 ? -1 : 1) * (10.6 + rnd() ** 1.6 * 11), rnd() * 6, .7 + rnd() * 1.1, -.42]);
    coast.add(instances(blade, lit(AROUND.replace('void main(){', 'varying float up; void main(){ up=position.y;'), IN + 'varying float up; void main(){ vec3 v=W-cameraPosition; float far=length(v); v/=far; vec3 c=vec3(.30,.21,.085)*(.35+up*1.9)*(SUNLIGHT*(.35+.9*pow(max(dot(v,SUN),0.),3.))+ambient(vec3(0.,1.,0.))); gl_FragColor=vec4(squeeze(fog(c,v,far)),1.); }', { defines: { SCENE: 2 }, side: THREE.DoubleSide }), tufts)); }

  // steel barrier, shared by night and coast
  const rail = new THREE.Group(), steel = solid(0x9a9ea3, .22, 1); scene.add(rail);
  for (const k of [-1, 1]) add(rail, ribbon([[k * 9.9, .42], [k * 9.82, .47], [k * 9.82, .53], [k * 9.94, .58], [k * 9.82, .63], [k * 9.82, .70], [k * 9.9, .75]], 3), steel);
  rail.add(instances(new THREE.BoxGeometry(.1, .8, .14).translate(0, .3, 0), solid(0x55585c, .6), [...every(4, (s) => [s, 10.05]), ...every(4, (s) => [s, -10.05])]));

  // light colours the visitor can switch between; "Party" keeps changing
  const COLOURS = [['White', 0xf2f6ff], ['Red', 0xff1420], ['Blue', 0x2a7bff], ['Violet', 0xa440ff], ['Party', null]], now = U.uL.value.set(COLOURS[0][1]), want = now.clone(); let colour = 0;
  const tint = (dt, t) => { if (COLOURS[colour][1] === null) want.setHSL(t * .12 % 1, 1, .5); if (!now.equals(want)) now.lerp(want, Math.min(1, dt * 5)); };
  const recolour = () => { colour = (colour + 1) % COLOURS.length; if (COLOURS[colour][1] !== null) want.set(COLOURS[colour][1]); return COLOURS[colour][0]; };
  // only the nearest sign can be seen in a reflection
  let at = -1; const nearest = (s) => { let b = 0, d = 1e9; stops.forEach((q, i) => { const e = Math.abs(mod(s + 12 - q.s + LEN / 2, LEN) - LEN / 2); if (e < d) d = e, b = i; }); if (b !== at) { at = b; U.uStop.value = stops[b].s; U.tSign.value = stops[b].map; } };
  return { mirror, road, line, tint, recolour, nearest, show: (i) => { groups.forEach((g, j) => { g.visible = i === j; }); rail.visible = i > 0; } };
}
