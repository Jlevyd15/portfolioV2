import { Drive } from './drive.js';
import { Sound } from './sound.js';
import { Race, Laps, clock } from './race.js';

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)], root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stops = $$('[data-stop]').sort((a, b) => a.dataset.stop - b.dataset.stop).map((el) => ({ el, sign: el.dataset.sign, short: el.dataset.short, years: el.querySelector('.yrs').textContent }));

// If the drive can't start for any reason, the readable page takes over.
if (root.classList.contains('drive')) start().catch((e) => { console.error(e); root.classList.remove('drive'); $('#list').inert = false; });

async function start() {
  $('#list').inert = true;
  const { createScene } = await import('./scene.js'), scene = await createScene($('#stage'), stops, calm);
  const car = new Drive(stops.map((q) => q.s), scene.length), { key } = car, view = { yaw: 0 };
  let store = null; try { store = localStorage; } catch (e) {}
  const race = new Race(scene.length, scene.bend, key), laps = new Laps(store);
  let now = car;   // what is being driven: the tour, or the race

  // ---------- page ----------
  const reading = () => document.body.classList.contains('reading');
  const read = (on) => { document.body.classList.toggle('reading', on); $('#list').inert = !on; $('#ui').inert = on; let_go(); if (on) { $('#back').focus(); sound.drive(null); } };
  const route = stops.map((q, i) => { const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('span'); b.type = 'button'; name.textContent = q.short; b.append(document.createElement('i'), name); b.addEventListener('click', () => { if (car.at !== i) jump(i); }); li.append(b); $('#route ol').append(li); return b; });
  function show() {
    const { at, next } = car, { mode } = now, racing = now === race, driving = mode === 'drive' || mode === 'race' || mode === 'count'; document.body.dataset.mode = mode;
    $('#result').hidden = mode !== 'done'; $('#lap').hidden = mode !== 'race'; $('#quit').hidden = !racing || mode === 'done'; $('#count').hidden = mode !== 'count'; $('#dash span').hidden = $('footer').hidden = racing;
    $('#intro').hidden = mode !== 'intro'; $('#card').hidden = mode !== 'stop'; $('#dash').hidden = $('#touch').hidden = $('#keys').hidden = !driving; $('[data-do=view]').hidden = !driving;
    if (mode === 'stop') { $('#card div').replaceChildren(...[...stops[at].el.children].map((c) => c.cloneNode(true))); $('#card').scrollTop = 0; $('#on').textContent = at === stops.length - 1 ? 'Another lap' : `Drive to ${stops[at + 1].short}`; }
    $('#to').textContent = stops[next].short;
    route.forEach((b, i) => { b.classList.toggle('done', mode !== 'intro' && (i < next || i === at)); b.classList.toggle('here', i === next); mode === 'stop' && i === at ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  }
  const fade = (then) => { $('#fade').classList.add('on'); setTimeout(() => { then(); $('#fade').classList.remove('on'); }, calm ? 0 : 260); };

  // ---------- controls menu and scenes ----------
  const menu = (on) => { $('#menu').hidden = !on; $('#open').setAttribute('aria-expanded', on); };
  $('#open').addEventListener('click', () => menu($('#menu').hidden));
  document.addEventListener('pointerdown', (e) => { if (!$('#menu').hidden && !e.target.closest('#menu, #open')) menu(false); });
  const marks = () => { $$('[data-scene]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.scene === scene.setting)); $('[data-do=lights]').hidden = scene.setting === 2; };
  let busy = false;
  async function dress(i) {
    if (busy || i === scene.setting) return; busy = true;
    $('#fade').classList.add('on'); await new Promise((r) => setTimeout(r, calm ? 0 : 260)); await scene.dress(i); scene.cut(); marks(); $('#fade').classList.remove('on'); busy = false;
  }
  for (const box of $$('[data-scenes]')) scene.scenes.forEach(({ name }, i) => { const b = document.createElement('button'), k = document.createElement('kbd'); b.type = 'button'; b.dataset.scene = i; k.textContent = i + 1; b.append(name, k); b.addEventListener('click', () => dress(i)); box.append(b); });
  marks();

  // ---------- setting off ----------
  const jump = (i) => fade(() => { car.park(i); view.yaw = 0; scene.cut(); show(); });
  let told = false;
  const go = () => { view.yaw = 0; menu(false); if (calm) return jump(car.mode === 'intro' ? 0 : (car.at + 1) % stops.length); car.go(); show(); if (!told && root.classList.contains('touch')) { told = true; say('Left thumb steers. Push further to turn harder.', 3200); } };   // no motion wanted: cut from stop to stop

  $('#go').addEventListener('click', go); $('#on').addEventListener('click', go); $('#back').addEventListener('click', () => read(false));
  $$('[data-list]').forEach((b) => b.addEventListener('click', () => read(true)));

  // ---------- the race ----------
  const line = () => { menu(false); fade(() => { now = race; race.line(); view.yaw = 0; scene.race(true); scene.cut(); $('#lap span').textContent = laps.best ? `Best ${clock(laps.best)}` : 'First lap'; $('#count p').textContent = root.classList.contains('touch') ? 'Left thumb steers. Push further to turn harder.' : 'Steer into the bends, and slow down for the tight ones.'; show(); }); };
  const leave = () => fade(() => { now = car; view.yaw = 0; scene.race(false); scene.cut(); show(); });
  $$('[data-race]').forEach((b) => b.addEventListener('click', line)); $$('[data-leave]').forEach((b) => b.addEventListener('click', leave)); $('#again').addEventListener('click', line);
  function finish() {
    const { time, before, place } = laps.add(race.time), gap = before === null ? 0 : Math.abs(time - before).toFixed(3), knocks = race.hits ? ` You touched the wall ${['', 'once', 'twice'][race.hits] ?? `${race.hits} times`}.` : ' You kept off the walls.';
    $('#time').textContent = clock(time);
    $('#verdict').textContent = (before === null ? 'That’s the time to beat.' : time < before ? `A new best, by ${gap} seconds.` : time === before ? 'Level with your best.' : `${gap} seconds off your best.`) + knocks;
    $('#result ol').replaceChildren(...laps.list.map((t, i) => { const li = document.createElement('li'); li.textContent = clock(t); if (i === place) li.setAttribute('aria-current', 'true'); return li; }));
    show(); $('#again').focus({ preventScroll: true });
  }

  // ---------- controls ----------
  // the on-screen controls follow whatever was used last: a thumb pad for touch, key caps for a keyboard and mouse
  const touching = (on) => root.classList.toggle('touch', on); touching(matchMedia('(pointer: coarse)').matches);
  addEventListener('pointerdown', (e) => touching(e.pointerType === 'touch'), true);
  const keys = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'boost', ShiftRight: 'boost' };
  const down = new Map(), pad = { left: 0, right: 0 };   // what is held, by key or by pointer
  function update() {
    for (const k in key) key[k] = pad[k] || 0;
    for (const k of down.values()) key[k] = 1;
    if (key.gas) car.auto = false;
    $$('[data-key]').forEach((b) => b.classList.toggle('down', key[b.dataset.key] > 0));
  }
  function let_go() { down.clear(); steer(0); }
  // the pad steers by how far it is pushed, gently near the middle
  function steer(x) {
    const far = Math.max(0, (Math.abs(x) - .06) / .94), k = Math.min(1, far) ** 1.35; pad.left = x < 0 ? k : 0; pad.right = x > 0 ? k : 0;
    $('#pad').style.setProperty('--left', pad.left.toFixed(3)); $('#pad').style.setProperty('--right', pad.right.toFixed(3)); update();
  }
  {
    const el = $('#pad'); let id = null;
    const move = (e) => { const b = el.getBoundingClientRect(), r = b.width / 2, reach = r * .62; let x = (e.clientX - b.left - r) / reach, y = (e.clientY - b.top - r) / reach; const far = Math.hypot(x, y); steer(Math.min(1, Math.max(-1, x))); if (far > 1) { x /= far; y /= far; } el.style.setProperty('--x', `${x * reach}px`); el.style.setProperty('--y', `${y * reach}px`); };
    const up = (e) => { if (e.pointerId !== id) return; id = null; el.classList.remove('held'); el.style.setProperty('--x', '0px'); el.style.setProperty('--y', '0px'); steer(0); };
    el.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); el.classList.add('held'); move(e); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const sound = new Sound(); let hush = 0; const say = (t, ms = 1400) => { $('#say').textContent = t; $('#say').classList.add('on'); clearTimeout(hush); hush = setTimeout(() => $('#say').classList.remove('on'), ms); };
  const extras = {
    horn: () => sound.horn(), flash: () => scene.flash(), lights: () => say(`Lights: ${scene.recolour()}`),
    view: () => { if (now.mode !== 'done') say(`Camera: ${scene.view()}`); },
    sound: () => { const on = sound.toggle(); $('[data-do=sound]').setAttribute('aria-pressed', on); say(`Engine sound ${on ? 'on' : 'off'}`); },
  }, shortcuts = { KeyH: 'horn', KeyF: 'flash', KeyC: 'view', KeyL: 'lights', KeyM: 'sound' };
  const act = (name) => { if (!$(`[data-do=${name}]`).hidden) extras[name](); };
  $$('[data-do]').forEach((b) => b.addEventListener('click', () => act(b.dataset.do)));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!$('#menu').hidden) { menu(false); $('#open').focus(); } else read(false); return; }
    if (reading() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyK') { if (!e.repeat) menu($('#menu').hidden); return; }
    if (/^(Digit|Numpad)[123]$/.test(e.code)) return dress(+e.code.at(-1) - 1);
    if (e.code === 'KeyR') { if (!e.repeat) line(); return; }
    if (shortcuts[e.code]) { if (!e.repeat) act(shortcuts[e.code]); return; }
    const k = keys[e.code]; if (!k) return;
    e.preventDefault(); if (e.repeat) return; touching(false); if (k === 'gas' && now === car && car.mode !== 'drive') go(); down.set(e.code, k); update();
  });
  addEventListener('keyup', (e) => { if (down.delete(e.code)) update(); });
  addEventListener('blur', let_go);
  $$('[data-key]').forEach((b) => {
    const up = (e) => { if (down.delete(e.pointerId)) update(); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); down.set(e.pointerId, b.dataset.key); update(); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  let from = null; const stage = $('#stage');
  stage.addEventListener('pointerdown', (e) => { from = e.clientX; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => { if (from === null || !['intro', 'stop', 'done'].includes(now.mode)) return; const m = now.mode === 'stop' ? .7 : 3; view.yaw = Math.min(m, Math.max(-m, view.yaw + (e.clientX - from) * .006)); from = e.clientX; });
  for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, () => { from = null; });

  // ---------- run ----------
  const frame = (dt) => {
    const held = now === race && (busy || !$('#menu').hidden), news = held ? null : now.step(dt);   // the menu stops the clock
    if (news === 'done') finish(); else if (news) show();
    if (now === race) {
      if (news === 'go') { sound.beep(true); say('Go'); } if (race.hit) sound.knock(race.hit);
      const n = race.number; if (race.mode === 'count') { if ($('#count b').textContent !== `${n}`) { $('#count b').textContent = n; sound.beep(false); } } else $('#count b').textContent = '';
      $('#lap b').textContent = clock(race.time, 1); $('#dash').classList.toggle('slide', race.slide > .25 || race.off);
    }
    scene.draw(dt, now, view); sound.drive(now); $('#mph').textContent = Math.round(now.v * 2.237); $('#tank i').style.transform = `scaleX(${now.fuel.toFixed(3)})`; $('#dash').classList.toggle('hot', now.boosting);
  };
  show(); frame(.001); document.body.classList.add('ready');
  if (import.meta.env.DEV && location.hash === '#still') { window.still = { car, race, frame, jump, scene }; return; }   // for screenshots
  let last = performance.now(), even = .016;   // frame times are evened out, so that a late frame doesn't show as a jump
  requestAnimationFrame(function loop(t) { const gap = Math.min(Math.max((t - last) / 1000, .001), .05), dt = even += (gap - even) * .3; scene.pace((t - last) / 1000); last = t; if (!reading()) frame(dt); requestAnimationFrame(loop); });
}
