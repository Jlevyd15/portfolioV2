// Puts the car in the tunnel, points the camera, and draws each frame.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildCar } from './car.js';
import { buildTunnel } from './tunnel.js';
import { frame, LEN } from './track.js';

const HEAD = 7, TAIL = 3;   // lamp brightness

export async function createScene(stage, stops, calm) {
  const quality = matchMedia('(pointer: coarse)').matches ? { dpr: 1.5, mirror: .5, cube: 512, msaa: 2 } : { dpr: 1.75, mirror: .75, cube: 1024, msaa: 4 };
  stops.forEach((q, i) => { q.s = 95 + i * (LEN - 60) / stops.length; });
  // the signs are drawn with the page's typeface, so wait for it, but not for long
  await Promise.race([Promise.all(['800 40px Overpass', '600 40px Overpass'].map((f) => document.fonts.load(f))).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality.dpr)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .1, 600);

  // What the car reflects: a live view of the tunnel from where it is, so the rings of light slide over the body.
  const cubeRT = new THREE.WebGLCubeRenderTarget(quality.cube, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cube = new THREE.CubeCamera(.6, 600, cubeRT); scene.add(cube);
  const world = buildTunnel(scene, stops, quality), C = await buildCar(cubeRT.texture), { car } = C; scene.add(car); C.glow.head.value = HEAD;
  stage.append(renderer.domElement);

  let face = 0;
  function reflect(faces) {
    cube.position.set(car.position.x, .75, car.position.z); cube.updateMatrixWorld(true);
    if (cube.coordinateSystem !== renderer.coordinateSystem) { cube.coordinateSystem = renderer.coordinateSystem; cube.updateCoordinateSystem(); }
    const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false; car.visible = world.floor.visible = false; world.plain.visible = true;
    for (let i = 0; i < faces; i++) { cubeRT.texture.generateMipmaps = i === faces - 1; renderer.setRenderTarget(cubeRT, face); renderer.render(scene, cube.children[face]); face = (face + 1) % 6; }
    renderer.setRenderTarget(null); renderer.toneMapping = tone; renderer.shadowMap.autoUpdate = true; car.visible = world.floor.visible = true; world.plain.visible = false;
  }

  // soft shadow under the car, and the headlights' pool of light
  { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.shadowColor = '#000'; x.shadowBlur = 24; x.shadowOffsetX = 512; x.fillRect(38 - 512, 32, 180, 64); x.fillRect(38 - 512, 32, 180, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.75).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: .8, depthWrite: false, toneMapped: false })); m.position.y = .012; car.add(m); }
  const beam = new THREE.SpotLight(0xe8f0ff, 60, 70, .5, .7, 1.6); beam.position.set(1.9, .7, 0); beam.target.position.set(16, -.4, 0); car.add(beam, beam.target);

  // flames from the exhausts: on boost, and a pop when it ends
  const flames = C.exhaust.map((at) => { const g = new THREE.Group(); g.position.copy(at); C.body.add(g);
    for (const [r, l, c, k] of [[.036, .62, 0x2a5cff, 2.2], [.024, .40, 0xffa040, 5], [.013, .24, 0xffffff, 8]]) g.add(new THREE.Mesh(new THREE.ConeGeometry(r, l, 14, 1, true).rotateZ(Math.PI / 2).translate(-l / 2, 0, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    g.visible = false; return g; });
  let heat = 0, pop = 0, was = false, flash = 0, shot = 0;

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality.msaa }));
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), .22, .5, 1.6)); composer.addPass(new OutputPass());
  function size() { renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); world.resize(innerWidth, innerHeight); }
  addEventListener('resize', size); size();

  // ---------- each frame ----------
  let time = 0, spin = 0, roll = 0, faces = 6, snap = true;
  function pose(dt, d) {
    const f = frame(d.s), g = frame(d.s + 3), bend = Math.atan2(f.t.z * g.t.x - f.t.x * g.t.z, f.t.dot(g.t)), ease = Math.min(1, dt * 5);
    car.position.copy(f.p).addScaledVector(f.r, d.lat); car.rotation.y = f.yaw - d.steer * .07;
    roll += (-bend * d.v * .028 + d.steer * d.v * .0009 - roll) * ease; C.body.rotation.set(THREE.MathUtils.clamp(-roll, -.03, .03), 0, -d.pitch);
    spin -= d.v / C.WR * dt; C.wheels.forEach(({ w, sd }) => { w.rotation.z = spin * sd; });
    C.steer.forEach((h, i) => { h.rotation.y = (i % 2 ? Math.PI : 0) + bend * .9 - d.steer * .22 + (d.mode === 'drive' ? 0 : .32); });   // parked with the wheels turned
    // flames
    if (was && !d.boosting && d.v > 8) pop = .5; was = d.boosting; pop = Math.max(0, pop - dt); heat += ((d.boosting ? 1 : 0) - heat) * Math.min(1, dt * 9);
    const burn = calm ? 0 : Math.max(heat, pop > 0 && Math.sin(pop * 46) > .1 ? .8 : 0); for (const g of flames) { g.visible = burn > .05; g.scale.set(burn * (.8 + Math.random() * .45), .7 + burn * .4, .7 + burn * .4); }
    // headlights: flash quickly when asked
    flash = Math.max(0, flash - dt); const on = flash > 0 && Math.sin(flash * 26) > 0 ? 3.2 : 1; C.glow.head.value = HEAD * on; beam.intensity = 60 * (on > 1 ? 6 : 1); world.tint(dt, time);
    const braking = d.mode !== 'drive' || d.pitch > .008 || d.key.brake; C.glow.tail.value += (TAIL * (braking ? 1.7 : .7) - C.glow.tail.value) * Math.min(1, dt * 12);
    world.follow(car.position); return f;
  }
  // Every shot is set relative to the car as (forward, up, right), then eased towards.
  const cam = { p: new THREE.Vector3(), l: new THREE.Vector3(), fov: 45, sx: 0, sy: 0 }, off = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  function shoot(dt, d, view, f) {
    const w = innerWidth, h = innerHeight, tall = w < 760, k = snap ? 1 : 1 - Math.exp(-dt * (d.mode === 'drive' ? (shot ? 5 : 2.6) : 2)), sway = calm ? 0 : 1; let fov, sx = 0, sy = 0;
    if (d.mode === 'intro') { const a = -.72 + Math.sin(time * .16) * .32 * sway + view.yaw, r = tall ? 9.4 : 7.1; off.set(Math.cos(a) * r, 1.05, Math.sin(a) * r); look.set(0, .72, 0); fov = tall ? 48 : 34; tall ? sy = -.16 : sx = .17; }
    else if (d.mode === 'stop') { const a = -1.08 + Math.sin(time * .25) * .035 * sway + view.yaw, r = tall ? 10 : 7.7; off.set(Math.cos(a) * r, .92, Math.sin(a) * r); look.set(-.35, 1.32, 0); fov = tall ? 63 : 40; if (tall) { sy = -.17; sx = -.1; } else sx = .16; }
    else if (shot === 1) { off.set(.42, 1.28, 0); look.set(14, .95, d.steer * 1.2); fov = tall ? 74 : 62; }          // over the hood
    else if (shot === 2) { off.set(1.4, .62, 4.6); look.set(-.1, .62, 0); fov = tall ? 66 : 50; }                      // alongside
    else if (shot === 3) { off.set(5.6, .55, -1.5); look.set(0, .75, 0); fov = tall ? 60 : 44; }                       // looking back at the nose
    else { const z = d.v / d.top; off.set(-6.5 - z * .7, 1.75 - z * .25, -d.steer * .5); look.set(6, .85, d.steer * .8); fov = (tall ? 62 : 46) + z * 15; if (tall) sy = -.04; }
    if (d.mode === 'drive') { fov += heat * 9; if (!calm) off.y += heat * Math.sin(time * 61) * .012; }
    off.z = THREE.MathUtils.clamp(off.z, -8.7 - d.lat, 8.7 - d.lat);   // stay inside the walls
    cam.p.lerp(off, k); cam.l.lerp(look, k); for (const [n, v] of [['fov', fov], ['sx', sx], ['sy', sy]]) cam[n] += (v - cam[n]) * k; snap = false;
    const put = (v, t) => t.copy(car.position).addScaledVector(f.t, v.x).addScaledVector(f.r, v.z).setY(v.y);
    put(cam.p, camera.position); camera.lookAt(put(cam.l, tmp));
    camera.fov = cam.fov; camera.aspect = w / h; camera.setViewOffset(w, h, -cam.sx * w, -cam.sy * h, w, h); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  { const d = { s: stops[0].s - 62, lat: 0, v: 0, steer: 0, pitch: 0, mode: 'intro', key: {} }; pose(0, d); reflect(6); scene.environment = new THREE.PMREMGenerator(renderer).fromCubemap(cubeRT.texture).texture; scene.environmentIntensity = .7; }

  // Slower machines first refresh reflections less often, then draw fewer pixels.
  let slow = .016, n = 0;
  function pace(dt) {
    if (dt > .5 || ++n < 40) return; slow = slow * .95 + dt * .05; if (slow < .026 || n < 100) return;
    n = 40; slow = .016; if (faces > 1) faces = faces === 6 ? 2 : 1; else if (renderer.getPixelRatio() > .8) { renderer.setPixelRatio(renderer.getPixelRatio() * .8); size(); }
  }
  return { length: LEN, pace, cut: () => { snap = true; }, recolour: world.recolour, flash: () => { flash = .72; },
    view() { shot = (shot + 1) % 4; snap = true; return ['Chase', 'Hood', 'Alongside', 'Front'][shot]; }, draw(dt, d, view) { time += dt; shoot(dt, d, view, pose(dt, d)); reflect(snap ? 6 : faces); composer.render(); },
    // one still frame from a chosen spot, given in the car's own directions (for checking the model)
    look([x, y, z, lx, ly, lz, fov]) { car.updateMatrixWorld(true); camera.position.set(x, y, z).applyMatrix4(car.matrixWorld); camera.lookAt(tmp.set(lx, ly, lz).applyMatrix4(car.matrixWorld)); camera.clearViewOffset(); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); reflect(6); composer.render(); } };
}
