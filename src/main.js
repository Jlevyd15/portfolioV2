import { Drive } from './drive.js';
import { Sound } from './sound.js';

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)], root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stops = $$('[data-stop]').sort((a, b) => a.dataset.stop - b.dataset.stop).map((el) => ({ el, sign: el.dataset.sign, short: el.dataset.short, years: el.querySelector('.yrs').textContent }));

// If the drive can't start for any reason, the readable page takes over.
if (root.classList.contains('drive')) start().catch((e) => { console.error(e); root.classList.remove('drive'); $('#list').inert = false; });

async function start() {
  $('#list').inert = true;
  const { createScene } = await import('./scene.js'), scene = await createScene($('#stage'), stops, calm);
  const car = new Drive(stops.map((q) => q.s), scene.length), { key } = car, view = { yaw: 0 };

  // ---------- page ----------
  const reading = () => document.body.classList.contains('reading');
  const read = (on) => { document.body.classList.toggle('reading', on); $('#list').inert = !on; $('#ui').inert = on; if (on) { $('#back').focus(); sound.drive(null); } };
  const route = stops.map((q, i) => { const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('span'); b.type = 'button'; name.textContent = q.short; b.append(document.createElement('i'), name); b.addEventListener('click', () => { if (car.at !== i) jump(i); }); li.append(b); $('#route ol').append(li); return b; });
  function show() {
    const { mode, at, next } = car; document.body.dataset.mode = mode;
    $('#intro').hidden = mode !== 'intro'; $('#card').hidden = mode !== 'stop'; $('#dash').hidden = $('#pedals').hidden = mode !== 'drive'; $('[data-do=view]').hidden = mode !== 'drive';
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
  const go = () => { view.yaw = 0; menu(false); if (calm) return jump(car.mode === 'intro' ? 0 : (car.at + 1) % stops.length); car.go(); show(); };   // no motion wanted: cut from stop to stop

  $('#go').addEventListener('click', go); $('#on').addEventListener('click', go); $('#back').addEventListener('click', () => read(false));
  $$('[data-list]').forEach((b) => b.addEventListener('click', () => read(true)));

  // ---------- controls ----------
  const keys = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'boost', ShiftRight: 'boost' };
  const press = (k) => { key[k] = 1; if (k === 'gas') car.auto = false; };
  const sound = new Sound(); let hush = 0; const say = (t) => { $('#say').textContent = t; $('#say').classList.add('on'); clearTimeout(hush); hush = setTimeout(() => $('#say').classList.remove('on'), 1400); };
  const extras = {
    horn: () => sound.horn(), flash: () => scene.flash(), lights: () => say(`Lights: ${scene.recolour()}`),
    view: () => { if (car.mode === 'drive') say(`Camera: ${scene.view()}`); },
    sound: () => { const on = sound.toggle(); $('[data-do=sound]').setAttribute('aria-pressed', on); say(`Engine sound ${on ? 'on' : 'off'}`); },
  }, shortcuts = { KeyH: 'horn', KeyF: 'flash', KeyC: 'view', KeyL: 'lights', KeyM: 'sound' };
  const act = (name) => { if (!$(`[data-do=${name}]`).hidden) extras[name](); };
  $$('[data-do]').forEach((b) => b.addEventListener('click', () => act(b.dataset.do)));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!$('#menu').hidden) { menu(false); $('#open').focus(); } else read(false); return; }
    if (reading() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyK') { if (!e.repeat) menu($('#menu').hidden); return; }
    if (/^(Digit|Numpad)[123]$/.test(e.code)) return dress(+e.code.at(-1) - 1);
    if (shortcuts[e.code]) { if (!e.repeat) act(shortcuts[e.code]); return; }
    const k = keys[e.code]; if (!k) return;
    e.preventDefault(); if (k === 'gas' && car.mode !== 'drive' && !e.repeat) go(); press(k);
  });
  addEventListener('keyup', (e) => { if (keys[e.code]) key[keys[e.code]] = 0; });
  addEventListener('blur', () => { for (const k in key) key[k] = 0; });
  $$('[data-key]').forEach((b) => {
    const k = b.dataset.key, up = () => { key[k] = 0; b.classList.remove('down'); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); press(k); b.classList.add('down'); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  let from = null; const stage = $('#stage');
  stage.addEventListener('pointerdown', (e) => { from = e.clientX; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => { if (from === null || car.mode === 'drive') return; const m = car.mode === 'stop' ? .7 : 3; view.yaw = Math.min(m, Math.max(-m, view.yaw + (e.clientX - from) * .006)); from = e.clientX; });
  for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, () => { from = null; });

  // ---------- run ----------
  const frame = (dt) => { if (car.step(dt)) show(); scene.draw(dt, car, view); sound.drive(car); $('#mph').textContent = Math.round(car.v * 2.237); $('#tank i').style.transform = `scaleX(${car.fuel.toFixed(3)})`; $('#dash').classList.toggle('hot', car.boosting); };
  show(); frame(.001); document.body.classList.add('ready');
  if (import.meta.env.DEV && location.hash === '#still') { window.still = { car, frame, jump, scene }; return; }   // for screenshots
  let last = performance.now(), even = .016;   // frame times are evened out, so that a late frame doesn't show as a jump
  requestAnimationFrame(function loop(t) { const gap = Math.min(Math.max((t - last) / 1000, .001), .05), dt = even += (gap - even) * .3; scene.pace((t - last) / 1000); last = t; if (!reading()) frame(dt); requestAnimationFrame(loop); });
}
