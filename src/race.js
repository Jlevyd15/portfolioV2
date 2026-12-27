// One lap against the clock. No drawing here, so it can be tested on its own.
// The car follows the road, and steering moves it across. A bend carries it outwards: a little when the tyres hold, more and more past their limit.
// Everything here changes gradually with speed. Steering always works, just less so the faster the corner is taken.
const TOP = 40, PULL = 10.5, COAST = -2.5, BRAKE = 13, BOOST = { top: 62, pull: 19, use: .3, refill: .13 };   // metres and seconds
const GRIP = 10.5;            // most sideways acceleration the tyres can hold
const ACROSS = 7.5, TURN = 8; // sideways speed at full steering, and how fast the car takes it up
const LEAN = 1.6, WIDE = 6.5; // how fast a bend carries the car outwards: at the limit of grip, and on top of that when well past it
const FADE = 7, LEFT = .6;    // how far past the limit "well past" is, and the share of steering that is left there
const SCRUB = 22, COOL = .4;  // speed lost to sliding tyres, and how fast they recover
const ROAD = 6.2, WALL = 8.3; // from the middle to where the car leaves the road, and to where it touches the wall
const STEP = 1 / 120, COUNT = 2.4;
export const LINE = 470, GRID = 14;   // where the lap starts and ends, and how far behind it the car waits
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Race {
  // bend(s) = how sharply the road turns to the right, in radians per metre
  constructor(length, bend, key) {
    const n = Math.round(length / 2); Object.assign(this, { length, key });
    this.bends = Float32Array.from({ length: n }, (_, i) => { let k = 0; for (let j = -4; j <= 4; j++) k += bend((i + j) * length / n); return k / 9; });   // evened out over 16 metres
    this.line();
  }
  get top() { return TOP; }
  get number() { return Math.max(1, Math.ceil(this.wait / COUNT * 3)); }
  bend(s) { const n = this.bends.length, f = s / this.length * n, i = Math.floor(f); return this.bends[i % n] + (this.bends[(i + 1) % n] - this.bends[i % n]) * (f - i); }
  // back to the grid, with the countdown running
  line() { Object.assign(this, { mode: 'count', s: LINE - GRID, gone: 0, lat: 0, across: 0, v: 0, steer: 0, pitch: 0, nose: 0, slide: 0, scrub: 0, off: false, hit: 0, hits: 0, touching: false, fuel: 1, boosting: false, wait: COUNT, time: 0, spare: 0 }); }

  // Fixed steps, so a lap is the same on a slow phone and a fast laptop. Returns 'go' or 'done' when that happens.
  step(dt) {
    let news = null; this.hit = 0; this.spare += dt;
    while (this.spare >= STEP) { this.spare -= STEP; news = this.tick(STEP) || news; }
    return news;
  }
  tick(dt) {
    if (this.mode === 'count') { this.wait -= dt; if (this.wait > 0) return null; this.mode = 'race'; return 'go'; }
    const { key } = this, racing = this.mode === 'race', k = this.bend(this.s), v = this.v;
    // along the road
    this.boosting = racing && !!key.boost && !key.brake && this.fuel > (this.boosting ? 0 : .12);
    this.fuel = clamp(this.fuel + (this.boosting ? -BOOST.use : BOOST.refill) * dt, 0, 1);
    let a = COAST;
    if (racing && key.gas) a = Math.max(PULL * (1 - v / TOP) + .4, COAST);
    if (this.boosting) a = BOOST.pull * (1 - v / BOOST.top) + 1;
    if (!racing) a = -8; else if (key.brake) a = -BRAKE;
    this.off = Math.abs(this.lat) > ROAD;
    if (this.off) a -= v * .1;
    a -= this.scrub * SCRUB;
    // across it: the bend asks for more sideways grip with the square of the speed
    const want = racing ? key.right - key.left : clamp(-this.lat * .5, -1, 1), rate = v / (1 - k * this.lat), need = k * v * rate;
    this.steer += (want - this.steer) * Math.min(1, dt * (want ? 12 : 16));
    const grip = GRIP * (key.brake ? .85 : 1) * (this.off ? .75 : 1), load = Math.abs(need) / grip;
    this.slide += (clamp((load - 1) * grip / FADE, 0, 1) - this.slide) * Math.min(1, dt * 8);
    this.scrub += (this.slide - this.scrub) * Math.min(1, dt * (this.slide > this.scrub ? 8 : COOL));   // sliding costs speed, and for a moment afterwards
    const push = racing ? -Math.sign(need) * (LEAN * Math.min(load, 1) + WIDE * this.slide) : 0;
    this.across += (this.steer * Math.min(ACROSS, v * .35) * (1 - (1 - LEFT) * this.slide) + push - this.across) * Math.min(1, dt * TURN);
    this.v = Math.max(0, v + a * dt); this.lat += this.across * dt;
    // the walls: a knock costs speed, and so does leaning on them
    const side = Math.sign(this.lat);
    if (Math.abs(this.lat) >= WALL) {
      const into = Math.max(0, this.across * side); this.lat = side * WALL;
      if (into > .8) { this.hit = Math.max(this.hit, into); if (!this.touching) this.hits++; this.v *= 1 - Math.min(.45, .14 + into * .04); this.touching = true; }
      this.across = -side * into * .3; this.v = Math.max(Math.min(this.v, 14), this.v - 9 * dt);
    } else if (Math.abs(this.lat) < WALL - .6) this.touching = false;
    if (this.v < .5) this.across *= Math.exp(-dt * 8);
    this.pitch += (-a / 14 * .022 - this.pitch) * Math.min(1, dt * 5);
    this.nose += (Math.atan2(this.across, Math.max(v, 6)) - this.nose) * Math.min(1, dt * 14);
    // the inside of a bend is the shorter way round
    const move = rate * dt, before = this.gone; this.gone += move; this.s = (this.s + move) % this.length;
    if (!racing) return null;
    const end = this.length + GRID;
    if (this.gone >= end) { this.time += dt * (end - before) / move; this.mode = 'done'; this.boosting = false; return 'done'; }
    this.time += dt; return null;
  }
}

export const clock = (seconds, digits = 3) => { const unit = 10 ** digits, n = Math.floor(seconds * unit + 1e-6), m = Math.floor(n / unit / 60); return `${m}:${((n - m * 60 * unit) / unit).toFixed(digits).padStart(digits + 3, '0')}`; };

// The visitor's own best laps, kept in their browser. Without storage they last until the page closes.
export class Laps {
  constructor(store, keep = 5) {
    Object.assign(this, { store, keep, list: [] });
    try { const a = JSON.parse(store.getItem('laps')); if (Array.isArray(a)) this.list = a.filter((t) => Number.isFinite(t) && t > 0).sort((x, y) => x - y).slice(0, keep); } catch (e) {}
  }
  get best() { return this.list[0] ?? null; }
  // returns the place it took (0 = best), or -1 if it missed the list, and the best time before it
  add(seconds) {
    const time = Math.floor(seconds * 1000) / 1000, before = this.best, at = this.list.filter((t) => t <= time).length;
    this.list.splice(at, 0, time); this.list.length = Math.min(this.list.length, this.keep);
    try { this.store.setItem('laps', JSON.stringify(this.list)); } catch (e) {}
    return { time, before, place: at < this.keep ? at : -1 };
  }
}
