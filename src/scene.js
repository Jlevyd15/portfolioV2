// Puts the car on the track, points the camera, and draws each frame.
import * as THREE from 'three';
import { buildCar } from './car.js';
import { buildScenes, SCENES } from './scenes.js';
import { SQUEEZE, U, follow, setLight } from './light.js';
import { Post } from './post.js';
import { bend as bendAt, frame, LEN } from './track.js';

const HEAD = 7, TAIL = 3;   // lamp brightness

const moving = (d) => d.mode === 'drive' || d.mode === 'race' || d.mode === 'count';

export async function createScene(stage, stops, calm) {
  const phone = matchMedia('(pointer: coarse)').matches, quality = phone ? { dpr: 2, msaa: 4, grass: 3500, land: 120 } : { dpr: 2, msaa: 4, grass: 9000, land: 200 };
  stops.forEach((q, i) => { q.s = 95 + i * (LEN - 60) / stops.length; });
  // the signs are drawn with the page's typeface, so wait for it, but not for long
  await Promise.race([Promise.all(['800 40px Overpass', '600 40px Overpass'].map((f) => document.fonts.load(f))).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);

  const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); renderer.setClearColor(0x000000, 0); renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .1, 5000), post = new Post(renderer, quality.msaa);
  const world = buildScenes(scene, stops, quality), C = await buildCar(), { car } = C; scene.add(car); scene.matrixAutoUpdate = false;
  const image = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); world.mirror.tM.value = image.texture;
  stage.append(renderer.domElement); stops.forEach((q) => renderer.initTexture(q.map)); renderer.initTexture(world.line.userData.map);

  // flames from the exhausts: on boost, and a pop when it ends
  const flames = C.exhaust.map((at) => { const g = new THREE.Group(); g.position.copy(at); C.body.add(g);
    for (const [r, l, c, k] of [[.036, .62, 0x2a5cff, 2.2], [.024, .40, 0xffa040, 5], [.013, .24, 0xffffff, 8]]) g.add(new THREE.Mesh(new THREE.ConeGeometry(r, l, 14, 1, true).rotateZ(Math.PI / 2).translate(-l / 2, 0, 0), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c).multiplyScalar(k * .75) } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SQUEEZE + 'uniform vec3 c; void main(){ gl_FragColor=vec4(squeeze(c),1.); }' })));
    g.visible = false; return g; });
  let heat = 0, pop = 0, was = false, flash = 0, shot = 0, shake = 0;

  let scale = 1;
  function size() {
    const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio, quality.dpr) * scale, W = Math.round(w * k), H = Math.round(h * k), m = phone ? .5 : .6;
    renderer.setPixelRatio(1); renderer.setSize(W, H, false); Object.assign(renderer.domElement.style, { width: w + 'px', height: h + 'px' }); post.resize(W, H); image.setSize(Math.round(W * m), Math.round(H * m)); world.mirror.uInv.value.set(1 / W, 1 / H); world.mirror.uLevel.value = Math.log2(H * m / 700);
  }
  addEventListener('resize', size); size();

  // ---------- each frame ----------
  let time = 0, spin = 0, roll = 0, tail = TAIL, snap = true, setting = 0, racing = false;
  function pose(dt, d) {
    const f = frame(d.s), g = frame(d.s + 3), bend = Math.atan2(f.t.z * g.t.x - f.t.x * g.t.z, f.t.dot(g.t)), ease = Math.min(1, dt * 5);
    car.position.copy(f.p).addScaledVector(f.r, d.lat); car.rotation.y = f.yaw - (d.nose ?? d.steer * .08);
    roll += (-bend * d.v * .028 + d.steer * d.v * .0009 - roll) * ease; C.body.rotation.set(THREE.MathUtils.clamp(-roll, -.03, .03), 0, -d.pitch);
    spin -= d.v / C.WR * dt; C.wheels.forEach(({ w, sd }) => { w.rotation.z = spin * sd; });
    C.steer.forEach((h, i) => { h.rotation.y = (i % 2 ? Math.PI : 0) + bend * .9 - d.steer * .22 + (moving(d) ? 0 : .32); });   // parked with the wheels turned
    // flames
    if (was && !d.boosting && d.v > 8) pop = .5; was = d.boosting; pop = Math.max(0, pop - dt); heat += ((d.boosting ? 1 : 0) - heat) * Math.min(1, dt * 9);
    const burn = calm ? 0 : Math.max(heat, pop > 0 && Math.sin(pop * 46) > .1 ? .8 : 0); for (const g of flames) { g.visible = burn > .05; g.scale.set(burn * (.8 + Math.random() * .45), .7 + burn * .4, .7 + burn * .4); }
    // headlights: flash quickly when asked
    flash = Math.max(0, flash - dt); const on = flash > 0 && Math.sin(flash * 26) > 0 ? 3.2 : 1, braking = !moving(d) || d.pitch > .008 || d.key.brake;
    tail += (TAIL * (braking ? 1.7 : .7) - tail) * Math.min(1, dt * 12); C.lamps(HEAD * on, tail); world.tint(dt, time); world.nearest(d.s); U.uTime.value = time;
    follow(car.position, d.s, d.lat, car.rotation.y); return f;
  }
  // Every shot is set relative to the car as (forward, up, right), then eased towards.
  const cam = { p: new THREE.Vector3(), l: new THREE.Vector3(), fov: 45, sx: 0, sy: 0 }, off = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  function shoot(dt, d, view, f) {
    const w = innerWidth, h = innerHeight, tall = w < 760, k = snap ? 1 : 1 - Math.exp(-dt * (moving(d) ? (shot ? 5 : 2.6) : 2)), sway = calm ? 0 : 1; let fov, sx = 0, sy = 0;
    if (d.mode === 'intro') { const a = -.72 + Math.sin(time * .16) * .32 * sway + view.yaw, r = tall ? 9.4 : 7.1; off.set(Math.cos(a) * r, 1.05, Math.sin(a) * r); look.set(0, .72, 0); fov = tall ? 48 : 34; tall ? sy = -.16 : sx = .17; }
    else if (d.mode === 'stop' || d.mode === 'done') { const a = -1.08 + Math.sin(time * .25) * .035 * sway + view.yaw, r = tall ? 10 : 7.7; off.set(Math.cos(a) * r, .92, Math.sin(a) * r); look.set(-.35, 1.32, 0); fov = tall ? 63 : 40; if (tall) { sy = -.17; sx = -.1; } else sx = .16; }
    else if (shot === 1) { off.set(.5, 1.6, 0); look.set(9, .3, d.steer * .8); fov = tall ? 74 : 62; }          // over the hood
    else if (shot === 2) { off.set(1.4, .62, 4.6); look.set(-.1, .62, 0); fov = tall ? 66 : 50; }                      // alongside
    else if (shot === 3) { off.set(5.6, .55, -1.5); look.set(0, .75, 0); fov = tall ? 60 : 44; }                       // looking back at the nose
    else { const z = d.v / d.top; off.set(-6.5 - z * .7, 1.75 - z * .25, -d.steer * .5); look.set(6, .85, d.steer * .8); fov = (tall ? 62 : 46) + z * 15; if (tall) sy = -.04; }
    if (d.hit && !calm) shake = Math.min(.16, .03 + d.hit * .02); shake *= Math.exp(-dt * 7); off.y += Math.sin(time * 71) * shake; off.z += Math.sin(time * 53) * shake;
    if (moving(d)) { fov += heat * 9; if (!calm) off.y += heat * Math.sin(time * 61) * .012; }
    off.z = THREE.MathUtils.clamp(off.z, -8.7 - d.lat, 8.7 - d.lat);   // stay inside the walls
    cam.p.lerp(off, k); cam.l.lerp(look, k); for (const [n, v] of [['fov', fov], ['sx', sx], ['sy', sy]]) cam[n] += (v - cam[n]) * k; snap = false;
    const put = (v, t) => t.copy(car.position).addScaledVector(f.t, v.x).addScaledVector(f.r, v.z).setY(v.y);
    put(cam.p, camera.position); camera.lookAt(put(cam.l, tmp));
    camera.fov = cam.fov; camera.aspect = w / h; camera.setViewOffset(w, h, -cam.sx * w, -cam.sy * h, w, h); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  // the part of the picture that holds the car's mirror image
  const corner = new THREE.Vector3();
  function outline() {
    const b = world.mirror.uBox.value.set(1, 1, 0, 0);
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? 2.3 : -2.3, i & 2 ? -.02 : -1.55, i & 4 ? 1.1 : -1.1).applyMatrix4(car.matrixWorld).applyMatrix4(camera.matrixWorldInverse); if (corner.z > -.2) { b.set(0, 0, 1, 1); return; }
      corner.applyMatrix4(camera.projectionMatrix); const x = corner.x * .5 + .5, y = corner.y * .5 + .5; b.set(Math.min(b.x, x), Math.min(b.y, y), Math.max(b.z, x), Math.max(b.w, y));
    }
    b.x -= .02; b.y -= .03; b.z += .02; b.w += .03;
  }
  function render() {
    outline();
    U.uPx.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / post.main.height * 1.1;
    C.upended(true); renderer.setRenderTarget(image); renderer.render(car, camera); C.upended(false);
    renderer.setRenderTarget(post.main); renderer.render(scene, camera); post.finish();
  }
  function dress(i) { setting = i; world.show(i); setLight(i); const { uniforms: u } = post.last; u.exposure.value = SCENES[i].exposure; u.bloom.value = SCENES[i].bloom; }
  // compile ahead of time so that nothing stutters later
  const ready = () => renderer.compileAsync(scene, camera).catch(() => {});
  dress(0); await ready();

  // Phones and slow machines: if frames run late, draw fewer pixels, but only while that really makes them faster.
  // (A browser can also hold a page to 30 frames a second by itself. Then fewer pixels would only blur it.)
  const recent = []; let settle = 30, before = 0, done = false;
  function pace(dt) {
    if (done || dt > .25) return; if (settle > 0) { settle--; return; } recent.push(dt); if (recent.length < 50) return;
    const typical = recent.sort((a, b) => a - b)[25]; recent.length = 0;
    if (before && typical > before * .88) { scale = Math.min(1, scale / .82); size(); done = true; return; }   // no real gain: put the pixels back
    before = 0; if (typical > .0215 && scale > .56) { before = typical; scale *= .82; size(); settle = 12; }
  }
  return { length: LEN, bend: bendAt, pace, race(on) { world.line.visible = on; racing = on; if (on && shot > 1) shot = 0; }, cut: () => { snap = true; }, recolour: world.recolour, flash: () => { flash = .72; },
    scenes: SCENES, get setting() { return setting; }, async dress(i) { dress(i); await ready(); },
    view() { shot = (shot + 1) % (racing ? 2 : 4); snap = true; return ['Chase', 'Hood', 'Alongside', 'Front'][shot]; }, draw(dt, d, view) { time += dt; shoot(dt, d, view, pose(dt, d)); render(); },
    // one still frame from a chosen spot, given in the car's own directions (for checking the model)
    look([x, y, z, lx, ly, lz, fov]) { car.updateMatrixWorld(true); camera.position.set(x, y, z).applyMatrix4(car.matrixWorld); camera.lookAt(tmp.set(lx, ly, lz).applyMatrix4(car.matrixWorld)); camera.clearViewOffset(); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); render(); } };
}
