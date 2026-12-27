// The horn, and an optional engine note. Everything is made in the browser; there are no audio files, and nothing plays until asked.
const GEARS = [0, 7, 14, 23, 33, 45, 70];   // metres per second at each shift

export class Sound {
  on = false;
  start() {
    if (!this.ctx) { const c = this.ctx = new AudioContext(), out = this.out = c.createDynamicsCompressor(); out.connect(c.destination); }
    this.ctx.resume(); return this.ctx;
  }
  // two notes a third apart, like a car's twin horns
  horn() {
    const c = this.start(), t = c.currentTime, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = .6; g.connect(f).connect(this.out);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.32, t + .015); g.gain.setValueAtTime(.32, t + .34); g.gain.linearRampToValueAtTime(0, t + .4);
    for (const hz of [405, 505]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(g); o.start(t); o.stop(t + .42); }
  }
  // the race: countdown pips, and a thud against the wall. Only while the sound is on.
  beep(high) { if (!this.on) return; const c = this.start(), t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.value = high ? 880 : 440; g.gain.setValueAtTime(.2, t); g.gain.setTargetAtTime(0, t + (high ? .3 : .1), .04); o.connect(g).connect(this.out); o.start(t); o.stop(t + .7); }
  knock(k) { if (!this.on) return; const c = this.start(), t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(38, t + .2); g.gain.setValueAtTime(Math.min(.8, .3 + k * .08), t); g.gain.exponentialRampToValueAtTime(.001, t + .28); o.connect(g).connect(this.out); o.start(t); o.stop(t + .3); }
  toggle() {
    this.on = !this.on; const c = this.start();
    if (this.on && !this.engine) {
      const level = c.createGain(), tone = c.createBiquadFilter(); level.gain.value = 0; tone.type = 'lowpass'; tone.frequency.value = 400; tone.connect(level).connect(this.out);
      const notes = [[1, .5, 'sawtooth'], [2, .35, 'square'], [.5, .4, 'triangle']].map(([k, v, type]) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = v; o.connect(g).connect(tone); o.start(); return { o, k }; });
      const hiss = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const band = c.createBiquadFilter(), turbo = c.createGain(); band.type = 'bandpass'; band.frequency.value = 2600; band.Q.value = 3; turbo.gain.value = 0; const rub = c.createBiquadFilter(), tyres = c.createGain(); rub.type = 'bandpass'; rub.frequency.value = 950; rub.Q.value = 7; tyres.gain.value = 0; hiss.connect(rub).connect(tyres).connect(level); hiss.buffer = b; hiss.loop = true; hiss.connect(band).connect(turbo).connect(level); hiss.start();
      this.engine = { level, tone, notes, turbo, tyres };
    }
    return this.on;
  }
  // follow the car: revs rise through each gear and drop at the shift. null = silence
  drive(car) {
    if (!this.engine) return; const { level, tone, notes, turbo, tyres } = this.engine, t = this.ctx.currentTime, v = car ? car.v : 0;
    let i = 1; while (v > GEARS[i] && i < GEARS.length - 1) i++;
    const revs = 27 + (v < .3 ? 0 : 38 + 62 * (v - GEARS[i - 1]) / (GEARS[i] - GEARS[i - 1])), work = car && (car.mode === 'drive' || car.mode === 'race') ? (car.boosting ? 1 : .55) : .2;
    for (const { o, k } of notes) o.frequency.setTargetAtTime(revs * k, t, .05);
    tone.frequency.setTargetAtTime(240 + revs * 6 * work, t, .08); turbo.gain.setTargetAtTime(car?.boosting ? .5 : .02, t, .12); tyres.gain.setTargetAtTime((car?.slide ?? 0) * 2.5, t, .06); level.gain.setTargetAtTime(this.on && car ? .1 + .12 * work : 0, t, .08);
  }
}
