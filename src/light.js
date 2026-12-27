// The light in each scene, worked out in the shader instead of drawn into textures. A ray from any glossy surface is
// followed to the ring, lamp, wall or sky it hits, so reflections stay sharp at any size and cost no extra drawing.
// Track space throughout: x = metres right of the centre line, y = up, z = metres along the track.
import * as THREE from 'three';
import { LEN, frame, bend } from './track.js';

export const RING = LEN / Math.round(LEN / 9), LAMP = LEN / Math.round(LEN / 38);
export const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 7), THREE.MathUtils.degToRad(68));

// shared by every material
export const U = {
  tN: { value: null }, tSign: { value: null }, uStop: { value: 0 }, uL: { value: new THREE.Color(1, 1, 1) }, uPx: { value: .001 }, uTime: { value: 0 },
  uCar: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector4(1, 0, 1, 0) },   // car: x z s lat; its bend; the track's direction, then the car's own
  uHead: { value: 7 }, uTail: { value: 3 },
};
// where the car is, for everything that lights or reflects it
export function follow(car, s, lat, yaw) {
  const f = frame(s); U.uCar.value.set(car.x, car.z, s, lat); U.uAt.value.x = bend(s); U.uDir.value.set(f.t.x, f.t.z, Math.cos(yaw), -Math.sin(yaw));
}

const f = (x) => x.toFixed(4), v3 = (v) => `vec3(${[v.x, v.y, v.z].map(f)})`;

// The scene target holds colour squeezed into 0-1, so edges of very bright things are smoothed like any other edge.
export const SQUEEZE = `vec3 squeeze(vec3 c){ c=max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); } vec3 unsqueeze(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.012); }`;

export const LIGHT = `
#define LEN ${f(LEN)}
#define RING ${f(RING)}
#define LAMP ${f(LAMP)}
#define SUN ${v3(SUN)}
#define BOARD (SCENE==2?1.9:1.6)
uniform sampler2D tN,tSign; uniform float uStop,uPx,uTime,uHead,uTail; uniform vec3 uL,uAt; uniform vec4 uCar,uDir;
${SQUEEZE}
// how much of the band a..b a soft-edged pixel of width w sees
float px(float x,float a,float b,float w){ w=max(w*1.5,1e-4); return smoothstep(-.5,.5,(x-a)/w)-smoothstep(-.5,.5,(x-b)/w); }
float wrap(float x,float n){ return mod(x+n*.5,n)-n*.5; }
// put a light over a surface: sharp edges blend as the eye sees them, blurred ones by amount of light
vec3 over(vec3 a,vec3 b,float k,float soft){ return mix(unsqueeze(mix(squeeze(a),squeeze(b),k)),mix(a,b,k),soft); }
float hash(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
// distance along a ray to a wall, following the bend of the track
float reach(vec3 o,vec3 d,float k,vec3 n){ float g=n.z-n.x*o.x-n.y*o.y,b=n.x*d.x+n.y*d.y,q=b*b-4.*n.x*k*g; if(q<0.||g<0.) return 1e5; q=b+sqrt(q); return q>1e-4?2.*g/q:1e5; }
// the patch of wall a blurred ray covers: metres along the track, and across it
vec2 foot(vec3 d,vec3 n,vec2 s){ float f=n.x*d.x+n.y*d.y; f=f<0.?min(f,-.04):max(f,.04); vec2 h=vec2(d.z,-d.x)/max(length(d.xz),1e-3); float a=n.x*h.x/f,b=n.y/f;
  return vec2(s.x*abs(h.y-d.z*a)+s.y*abs(d.z*b),s.x*length(vec2(h.x-d.x*a,d.y*a))+s.y*length(vec2(d.x*b,1.-d.y*b))); }
vec3 along(vec3 o,vec3 d,float k,float t){ return vec3(o.x+d.x*t-k*t*t,o.y+d.y*t,o.z+d.z*t); }

// ---------- the car's own light and shadow on what is around it. p = metres ahead, up, right of the car ----------
float slab(vec2 p,vec2 h,float r){ vec2 q=abs(p)-h; float d=length(max(q,0.))+min(max(q.x,q.y),0.); return 1.-smoothstep(-r,r,d); }
vec3 carSpace(vec3 w){ vec2 e=w.xz-uCar.xy; return vec3(dot(e,uDir.zw),w.y,dot(e,vec2(-uDir.w,uDir.z))); }
float contact(vec3 p){ float body=slab(p.xz,vec2(1.95,.72),.55),t=0.; vec2 q=vec2(min(abs(p.x-1.27),abs(p.x+1.361)),abs(p.z)-.77); t=1.-smoothstep(.0,1.,length(q*vec2(3.2,4.6))); return (1.-.93*body)*(1.-.8*t); }
float box(vec3 p,vec3 l,vec3 c,vec3 h){ vec3 i=1./(l+vec3(1e-4)),a=(c-p)*i,b=abs(h*i),n=a-b,f=a+b; float t0=max(max(n.x,n.y),n.z),t1=min(min(f.x,f.y),f.z); return smoothstep(0.,.22+max(t0,0.)*.10,t1-max(t0,0.)); }
float shade(vec3 p,vec3 l){   // the shadow a light at direction l throws: body, windows and roof
  return 1.-max(max(box(p,l,vec3(0.,.55,0.),vec3(2.08,.39,.87)),box(p,l,vec3(-.62,1.05,0.),vec3(1.30,.19,.70))),box(p,l,vec3(-.80,1.30,0.),vec3(.98,.14,.60))); }
vec3 beams(vec3 p){ if(p.x<1.6) return vec3(0.); float x=p.x-2.; vec2 z=(abs(vec2(p.z-.62,p.z+.62)))/(.55+.20*max(x,0.)); vec2 e=exp(-z*z); return vec3(.86,.93,1.)*uHead*.16*(e.x+e.y)*smoothstep(-.2,3.5,x)*exp(-max(x,0.)*.055)*(1.+.7*exp(-pow((x-13.)/7.,2.))); }
vec3 brakes(vec3 p){ float x=-p.x-2.05; return vec3(1.,.02,.03)*uTail*.075*smoothstep(-.25,.35,x)*exp(-x*x*.35-p.z*p.z*.55); }

vec3 board(vec3 q,float w){ float s=wrap(q.z-uStop,LEN)+5.5; vec2 t=vec2(.5-s/17.,(q.y-2.175)/4.65); t=clamp(t,.004,.996); return textureLod(tSign,t,log2(max(w*120.,1.))).rgb*BOARD; }
float boardArea(vec3 q,float w){ return px(wrap(q.z-uStop,LEN)+5.5,-8.5,8.5,w)*px(q.y,2.17,6.83,w); }

#if SCENE==0
// ---------- light tunnel ----------
const vec3 WALL[6]=vec3[6](vec3(-.9997,-.0238,9.3972),vec3(-.9087,.4175,10.3860),vec3(-.1758,.9845,9.1489),vec3(0.,1.,8.4),vec3(.5812,.8137,12.8796),vec3(1.,0.,11.8));
vec3 fog(vec3 c,float t){ t*=.0085; return mix(vec3(.0035,.0038,.0046)+uL*.004,c,exp(-t*t)); }
vec3 shell(vec3 q,int id,vec2 w,float soft){
  float d=wrap(q.z,RING),a=abs(d),dark=1.; float quiet=id==5?1.-step(abs(wrap(q.z-uStop,LEN)+5.),11.):1.;
  // satin panels with open joints, a little different from one to the next
  float cell=RING*.5,j=wrap(q.z+cell*.5,cell),row=id==3?floor((q.x+20.)/2.6):floor(q.y/1.4),jr=id==3?wrap(q.x+20.,2.6):wrap(q.y,1.4);
  float tone=.78+.44*mix(hash(vec2(floor((q.z+cell*.5)/cell),row+float(id)*17.)),.5,smoothstep(1.,6.,w.x));
  tone*=(1.-.85*px(j,-.018,.018,w.x))*(1.-.85*px(jr,-.014,.014,w.y));
  vec3 c=vec3(.0052,.0056,.0066)*tone;
  c+=uL*tone*quiet*(.20*exp(-a*2.6)+.075*exp(-a*.62))*(id==3?.7:1.);                    // each ring washes the panels beside it
  c+=uL*tone*(id==3?.05*exp(-abs(abs(q.x)-2.95)*1.3):id==0?.06*exp(-abs(q.y-2.12)*1.7):0.);
  c+=vec3(1.,.01,.015)*tone*(id==0||id==5?.05*exp(-abs(q.y-.25)*3.):0.);
  c*=1.-.8*px(a,.08,.19,w.x)*quiet;                                                     // the dark channel each ring sits in
  float ring=px(d,-.08,.08,w.x)*smoothstep(.5-w.y,.5+w.y+.02,q.y)*quiet; c=over(c,uL*7.,ring,soft);
  if(id==3) c=over(c,uL*5.,px(abs(q.x),2.6,3.3,w.y),soft);
  if(id==0){ c=over(c,uL*3.2,px(q.y,1.9,2.35,w.y),soft); c=over(c,vec3(1.7,.004,.008),px(q.y,.20,.27,w.y),soft); }
  return c; }
vec3 trace(vec3 o,vec3 d,vec3 dw,float bd,float w0,vec2 cone,float soft){
  float k=.5*bd*d.z*d.z,t=1e4; int id=3,from=d.x-k*min(45./max(abs(d.z),.05),90.)>0.?3:0;   // only the side the ray leans to
  for(int i=0;i<3;i++){ float h=reach(o,d,k,WALL[i+from]); if(h<t){t=h;id=i+from;} } if(from==0){ float h=reach(o,d,k,WALL[3]); if(h<t){t=h;id=3;} }
  if(t>9e3) for(int i=0;i<6;i++){ float h=reach(o,d,k,WALL[i]); if(h<t){t=h;id=i;} }
  if(t>9e3) return fog(vec3(0.),200.);
  vec3 q=along(o,d,k,t),n=WALL[id]; vec2 w=foot(vec3(d.x-2.*k*t,d.yz),n,w0+t*cone);
  w=min(w,vec2(RING*.62,6.));
  vec3 c=shell(q,id,w,soft);
  if(id==5){ float bw=max(w.x,w.y); c=mix(c,board(q,bw),boardArea(q,bw)); }
  if(d.x>0.){ float h=reach(o,d,k,vec3(1.,0.,9.25)); if(h<t) c=over(c,vec3(1.7,.004,.008),px(o.y+d.y*h,.22,.28,w0+h*cone.y),soft); }
  return fog(c,t); }
vec3 ambient(vec3 n){ return uL*(.10+.17*smoothstep(-.3,1.,n.y)+.09*n.x*n.x); }
vec3 direct(vec3 q,vec3 n,float sh){ return uL*.30*max(n.y,0.)*sh; }
#define GROUND_ROUGH .02
#define GROUND_GLOSS 1.
vec3 ground(vec3 q){ return vec3(.0065)*(.35+uL*exp(-abs(wrap(q.z,RING))*.5)*smoothstep(3.,9.,abs(q.x))*1.4+uL*.35); }

#elif SCENE==1
// ---------- night circuit ----------
#define GROUND_ROUGH .09
#define GROUND_GLOSS .7
#define WARM (uL*vec3(1.,.90,.76))
vec3 fog(vec3 c,float t){ t*=.0032; return mix(vec3(.0040,.0044,.0065),c,exp(-t*t)); }
vec3 sky(vec3 d){ float y=max(d.y,0.); vec3 c=mix(vec3(.018,.015,.017),vec3(.0036,.0052,.011),smoothstep(0.,.16,y)); c=mix(c,vec3(.0008,.0012,.0032),smoothstep(.1,.7,y));
  return c+vec3(.12,.066,.036)*exp(-y*13.)*(.6+.4*sin(atan(d.z,d.x)*3.)); }
vec3 lampAt(float z,int i){ return vec3(-11.3,11.,(floor(z/LAMP+.5)+float(i))*LAMP); }
vec3 flood(vec3 q,vec3 n,float sh){ vec3 far=vec3(12.7,11.,(floor(q.z/LAMP)+.5)*LAMP)-q; float fr=dot(far,far); vec3 e=vec3(0.); for(int i=-1;i<2;i++){ vec3 l=lampAt(q.z,i)-q; float r=dot(l,l); e+=max(dot(n,l),0.)/(r*sqrt(r))*(i==0?sh:1.); } e+=max(dot(n,far),0.)/(fr*sqrt(fr))*.6; return WARM*e*760.; }
// the pit wall: lit garages under a light line
vec3 pits(vec3 q,vec2 w,float soft){ float m=wrap(q.z,6.),n=floor(q.z/6.+.5); vec3 c=vec3(.018,.020,.024)*(1.-.7*px(abs(m),2.93,3.1,w.x))*(flood(q,vec3(1.,0.,0.),1.)+WARM*1.6*exp(-abs(q.y-2.95)*2.2));
  float bay=px(m,-2.2,2.2,w.x)*px(q.y,-1.,2.45,w.y),open=step(.25,hash(vec2(n,3.))); float back=.35+.65*smoothstep(0.,2.4,q.y)+.5*px(q.y,2.05,2.2,w.y)*px(abs(m),.3,1.7,w.x)*4.; back*=1.-.6*px(wrap(m+.4*n,1.7),-.16,.16,w.x)*smoothstep(1.7,1.2,q.y);
  c=mix(c,mix(vec3(.02,.021,.024)*(1.+.4*sin(q.y*40.)*smoothstep(.1,.02,w.y)),WARM*vec3(.95,.97,1.)*1.7*back,open),bay); return over(c,WARM*5.,px(q.y,2.8,3.02,w.y),soft); }
vec3 ground(vec3 q){ float a=abs(q.x); vec3 c=a<6.4?vec3(.020,.021,.023):a<9.6?vec3(.030,.031,.034):vec3(.008,.014,.005); return c*(flood(vec3(q.x,0.,q.z),vec3(0.,1.,0.),1.)+.02); }
vec3 trace(vec3 o,vec3 d,vec3 dw,float bd,float w0,vec2 cone,float soft){
  float k=.5*bd*d.z*d.z,h; vec2 s; vec3 q,c=sky(dw);
  if(d.x<0.){
    h=reach(o,d,k,vec3(-1.,0.,13.6)); if(h<9e3){ q=along(o,d,k,h); s=w0+h*cone; if(q.y<3.3+s.y){ vec3 w=pits(q,vec2(min(s.x/max(abs(d.x),.05),20.),s.y),soft); c=mix(c,fog(w,h),px(q.y,-9.,3.3,s.y)); } }
    h=reach(o,d,k,vec3(-1.,0.,11.4)); if(h<9e3){ q=along(o,d,k,h); s=w0+h*cone; float m=wrap(q.z,LAMP),wz=min(s.x/max(abs(d.x),.08),30.); float on=px(m,-1.22,1.22,wz)*px(q.y,10.8,11.2,s.y); if(wz<.3) on*=1.-px(wrap(m+.25,.5),-.05,.05,wz)*.9; c=over(c,WARM*46.,on,max(soft,.35)); c*=1.-.8*px(m,-.1,.1,wz)*px(q.y,0.,10.7,s.y); }
  } else {
    h=reach(o,d,k,vec3(1.,0.,12.6)); if(h<9e3){ q=along(o,d,k,h); s=w0+h*cone; float m=wrap(q.z+LAMP*.5,LAMP),wz=min(s.x/max(abs(d.x),.08),30.); float on=px(m,-1.22,1.22,wz)*px(q.y,10.8,11.2,s.y); if(wz<.3) on*=1.-px(wrap(m+.25,.5),-.05,.05,wz)*.9; c=over(c,WARM*46.,on,max(soft,.35)); c*=1.-.8*px(m,-.1,.1,wz)*px(q.y,0.,10.7,s.y); }
    h=reach(o,d,k,vec3(1.,0.,11.06)); if(h<9e3){ q=along(o,d,k,h); s=w0+h*cone; float bw=max(s.x/max(d.x,.1),s.y); c=mix(c,fog(board(q,bw),h),boardArea(q,bw)); } }
  h=reach(o,d,k,vec3(sign(d.x),0.,9.85)); if(h<9e3){ q=along(o,d,k,h); s=w0+h*cone; float y=(q.y-.42)/.33; c=mix(c,vec3(.16,.165,.17)*(.25+.75*abs(sin(y*6.283)))*(flood(q,vec3(-sign(d.x),.3,0.),1.)*.45+.03),px(q.y,.42,.75,s.y)); c=over(c,WARM*3.4,px(q.y,.80,.85,s.y),soft); }
  return c; }
vec3 ambient(vec3 n){ return mix(vec3(.018,.017,.016),vec3(.020,.024,.036),n.y*.5+.5)+WARM*.05*abs(n.x); }
vec3 direct(vec3 q,vec3 n,float sh){ return flood(q,n,sh)*.32; }

#else
// ---------- sunset coast ----------
#define GROUND_ROUGH .30
#define GROUND_GLOSS .35
#define SUNLIGHT vec3(3.1,1.42,.55)
vec3 skyBase(vec3 d){ float y=max(d.y,0.),m=max(dot(d,SUN),0.),az=max(dot(normalize(d.xz+1e-4),normalize(SUN.xz)),0.);
  vec3 low=mix(vec3(.34,.20,.24),vec3(1.25,.52,.18),pow(az,2.5)),c=mix(low,mix(vec3(.17,.20,.36),vec3(.42,.30,.32),az*az),smoothstep(0.,.24,y)); c=mix(c,vec3(.045,.085,.22),smoothstep(.12,.85,y));
  return c+vec3(1.5,.66,.22)*(.55*pow(m,12.)+1.6*pow(m,90.)); }
vec3 sky(vec3 d,float w){ vec3 c=skyBase(d); float m=max(dot(d,SUN),0.); c+=vec3(1.,.62,.30)*(9.*pow(m,1400.)+70.*smoothstep(.99975-w*.02,.99990,m)/(1.+w*60.));
  if(d.y>.005){ vec2 u=d.xz/(d.y+.10); float lod=log2(1.+w*220.),a=textureLod(tN,u*vec2(.018,.050)+uTime*.0004,lod).a*.65+textureLod(tN,u*vec2(.055,.16)+.37,lod).a*.35; float k=smoothstep(.50,.74,a)*smoothstep(.005,.10,d.y);
    c=mix(c,mix(vec3(.30,.20,.27),vec3(1.7,.72,.34),.25+.75*pow(m,2.))*(1.25-.55*smoothstep(.55,.85,a)),k*.72); }
  return c; }
vec3 fog(vec3 c,vec3 d,float t){ return mix(skyBase(normalize(vec3(d.x,.03,d.z)))*.8,c,exp(-t*.0011)); }
vec3 ground(vec3 q){ float a=abs(q.x); return (a<9.6?vec3(.060,.058,.060):vec3(.13,.098,.045))*(SUNLIGHT*SUN.y*1.6+vec3(.16,.19,.30)); }
vec3 trace(vec3 o,vec3 d,vec3 dw,float bd,float w0,vec2 cone,float soft){
  float k=.5*bd*d.z*d.z,h,e=max(cone.x,cone.y); vec2 s; vec3 q,c=sky(dw,e);
  if(d.x<0.){ float az=atan(dw.z,dw.x),r=(.17+.055*sin(az*5.+1.)+.030*sin(az*13.)+.012*sin(az*37.))*smoothstep(0.,.45,-d.x); float g=textureLod(tN,vec2(az*1.4,dw.y*1.8),log2(1.+e*400.)).b; c=mix(c,fog(vec3(.150,.110,.055)*(.45+g)*(.32+1.5*max(-SUN.x*d.x-SUN.z*d.z,0.)),dw,120.),1.-smoothstep(-e-.003,e+.003,dw.y-r)); }
  else { h=reach(o,d,k,vec3(1.,0.,11.06)); if(h<9e3){ q=along(o,d,k,h); s=w0+h*cone; float bw=max(s.x/max(d.x,.1),s.y); c=mix(c,board(q,bw),boardArea(q,bw)); } }
  h=reach(o,d,k,vec3(sign(d.x),0.,9.85)); if(h<9e3){ q=along(o,d,k,h); s=w0+h*cone; float y=(q.y-.42)/.33; c=mix(c,vec3(.36,.33,.34)*(.4+.6*abs(sin(y*6.283))),px(q.y,.42,.75,s.y)); }
  return c; }
vec3 ambient(vec3 n){ return mix(vec3(.13,.095,.075),vec3(.19,.22,.36),n.y*.5+.5); }
vec3 direct(vec3 q,vec3 n,float sh){ return vec3(0.); }
#endif
`;

// Vertex side: Q = track space, T = direction of the track and its bend, W = world
export const PLACE = `
varying vec3 Q,W,T,N; attribute vec3 way;
#ifdef USE_INSTANCING
attribute vec2 spot;
#endif
void place(){
  #ifdef USE_INSTANCING
    vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); T=vec3(normalize(instanceMatrix[0].xz),0.); Q=vec3(spot.y+position.z,w.y,spot.x+position.x); N=mat3(modelMatrix)*mat3(instanceMatrix)*normal;
  #else
    vec4 w=modelMatrix*vec4(position,1.); T=way; Q=vec3(uv.x,w.y,uv.y); N=mat3(modelMatrix)*normal;
  #endif
  W=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

const made = new Set(); let current = 0;
// A material that knows the scene's light. It is compiled again when the scene changes.
export function lit(vertexShader, fragmentShader, { uniforms = {}, defines = {}, ...rest } = {}) {
  const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader: LIGHT + fragmentShader, uniforms: { ...U, ...uniforms }, defines: { SCENE: current, ...defines }, ...rest });
  if (defines.SCENE === undefined) made.add(m); return m;
}
export function setLight(scene) { current = scene; for (const m of made) { m.defines.SCENE = scene; m.needsUpdate = true; } }
