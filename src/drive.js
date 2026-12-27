// How the car moves: no drawing here, so it can be tested on its own.
const TOP = 40, PULL = 9.5, BOOST = { top: 64, pull: 21, use: .3, refill: .16 }, STOPPING = 11, BRAKE = 14, IDLE = 2.5;   // metres and seconds
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Drive {
  constructor(stops, length) {
    Object.assign(this, { stops, length, s: stops[0] - 62, lat: 0, v: 0, steer: 0, pitch: 0, next: 0, at: -1, mode: 'intro', auto: false, idle: 0, fuel: 1, boosting: false, key: { gas: 0, brake: 0, left: 0, right: 0, boost: 0 } });
  }
  get top() { return TOP; }
  get fastest() { return BOOST.top; }
  distance() { const d = ((this.stops[this.next] - this.s) % this.length + this.length) % this.length; return d > this.length - 6 ? 0 : d; }
  // set off for the next stop; the car drives itself until a key takes over
  go() { if (this.mode === 'stop') this.next = (this.at + 1) % this.stops.length; Object.assign(this, { at: -1, mode: 'drive', auto: true, idle: 0 }); }
  park(i) { Object.assign(this, { s: this.stops[i], lat: 0, v: 0, next: i, at: i, mode: 'stop', auto: false }); }

  // returns true on the step that reaches a stop
  step(dt) {
    if (this.mode !== 'drive') { this.boosting = false; this.fuel = Math.min(1, this.fuel + BOOST.refill * dt); this.pitch -= this.pitch * Math.min(1, dt * 4); this.steer *= Math.exp(-dt * 5); return false; }
    const { key } = this, far = this.distance();
    this.idle = this.v < .1 && !this.auto && !key.brake ? this.idle + dt : 0;
    if (this.idle > IDLE) this.auto = true;                               // left standing: roll on by itself
    // boost runs until the tank is empty, then needs a moment before it can start again
    this.boosting = !!key.boost && !key.brake && this.fuel > (this.boosting ? 0 : .12) && far > this.v ** 2 / (2 * STOPPING) + 4;
    this.fuel = Math.min(1, Math.max(0, this.fuel + (this.boosting ? -BOOST.use : BOOST.refill) * dt));
    let a = -1.2;
    if (key.gas || this.auto) a = Math.max(PULL * (1 - this.v / TOP) + .4, -3);
    if (this.boosting) a = BOOST.pull * (1 - this.v / BOOST.top) + 1;
    if (key.brake) { a = -BRAKE; this.auto = false; }
    let v = Math.max(0, this.v + a * dt); const limit = Math.sqrt(2 * STOPPING * Math.max(far - .02, 0));
    if (v > limit) { v = limit; a = -STOPPING; }
    this.v = v; this.s = (this.s + v * dt) % this.length;
    // near a stop the car lines up with the bay, taking over from the driver little by little
    const home = v > 1 ? clamp((38 - far) / 24, 0, 1) : 0, want = (key.right - key.left) * (1 - home) + clamp(-this.lat * .8, -1, 1) * home;
    this.steer += (want - this.steer) * Math.min(1, dt * 11);
    this.lat = clamp(this.lat + this.steer * Math.min(v * .35, 7.5) * dt, -5, 5);
    this.lat *= Math.exp(-dt * 1.6 * home);
    this.pitch += (-a / 14 * .022 - this.pitch) * Math.min(1, dt * 5);
    if (far < .12 && v < 1.2) { this.v = 0; this.at = this.next; this.mode = 'stop'; this.auto = false; return true; }
    return false;
  }
}
