// The glare around bright light, and the final colour. The glare is gathered over a chain of ever smaller copies, which is cheap and has no visible steps.
import * as THREE from 'three';
import { SQUEEZE } from './light.js';

const V = 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', LEVELS = 6;
const pass = (fragmentShader, uniforms, x = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 u;\n' + SQUEEZE + fragmentShader, uniforms, depthTest: false, depthWrite: false, ...x });

export class Post {
  constructor(renderer, samples) {
    this.renderer = renderer; this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.quad.frustumCulled = false;
    this.main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples }); this.main.texture.generateMipmaps = false;
    this.chain = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    const at = () => ({ t: { value: null }, e: { value: new THREE.Vector2() } });
    this.first = pass('uniform sampler2D t; uniform vec2 e; vec3 g(vec2 o){ return texture2D(t,u+o*e).rgb; } void main(){ vec3 c=unsqueeze((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25); gl_FragColor=vec4(min(c,vec3(24.)),1.); }', at());
    this.down = pass('uniform sampler2D t; uniform vec2 e; vec3 g(float x,float y){ return texture2D(t,u+vec2(x,y)*e).rgb; } void main(){ gl_FragColor=vec4(g(0.,0.)*.125+(g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))*.125+(g(-2.,0.)+g(2.,0.)+g(0.,-2.)+g(0.,2.))*.0625+(g(-2.,-2.)+g(2.,-2.)+g(-2.,2.)+g(2.,2.))*.03125,1.); }', at());
    this.up = pass('uniform sampler2D t; uniform vec2 e; vec3 g(float x,float y){ return texture2D(t,u+vec2(x,y)*e).rgb; } void main(){ gl_FragColor=vec4((g(0.,0.)*4.+(g(-1.,0.)+g(1.,0.)+g(0.,-1.)+g(0.,1.))*2.+g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))/16.,1.); }', at(), { blending: THREE.AdditiveBlending });
    this.last = pass(`uniform sampler2D t,b; uniform float bloom,exposure,edge; uniform vec2 size;
      vec3 film(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*(c*exposure/.6); vec3 a=c*(c+.0245786)-.000090537,d=c*(.983729*c+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/d),0.,1.); }
      void main(){ vec3 c=unsqueeze(texture2D(t,u).rgb),g=texture2D(b,u).rgb/6.; c=mix(c,g,bloom); vec2 q=u-.5; c*=1.-edge*dot(q,q); c=film(c); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
        float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); gl_FragColor=vec4(c+(n-.5)/255.,1.); }`,
      { t: { value: null }, b: { value: null }, bloom: { value: .08 }, exposure: { value: 1.1 }, edge: { value: .55 }, size: { value: new THREE.Vector2() } });
  }
  resize(w, h) { this.main.setSize(w, h); for (const c of this.chain) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); c.setSize(w, h); } }
  run(m, from, to, clear = true) { this.quad.material = m; m.uniforms.t.value = from.texture; m.uniforms.e?.value.set(1 / from.width, 1 / from.height); const { renderer: r } = this; r.setRenderTarget(to); r.autoClear = clear; r.render(this.quad, this.camera); r.autoClear = true; }
  finish() {
    const { chain } = this; this.run(this.first, this.main, chain[0]);
    for (let i = 1; i < LEVELS; i++) this.run(this.down, chain[i - 1], chain[i]);
    for (let i = LEVELS - 1; i > 0; i--) this.run(this.up, chain[i], chain[i - 1], false);
    this.last.uniforms.b.value = chain[0].texture; this.run(this.last, this.main, null);
  }
}
