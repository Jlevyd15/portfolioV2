import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, Laps, clock, LINE } from '../src/race.js';
import { LEN, bend } from '../src/track.js';

const keys = () => ({ gas: 0, brake: 0, left: 0, right: 0, boost: 0 });
const lap = (drive, hz = 60) => { const key = keys(), r = new Race(LEN, bend, key); for (let i = 0; i < hz * 200; i++) { drive(r, key); if (r.step(1 / hz) === 'done') return r; } assert.fail('never finished'); };
const aim = (r, key, lat) => { const e = (lat - r.lat) * .3 - r.across * .08; key.right = Math.min(1, Math.max(0, e)); key.left = Math.min(1, Math.max(0, -e)); };
// slows for what is coming, and boosts where there is room
const skilled = (r, key) => {
  let most = 99; for (let d = 0; d < 140; d += 4) most = Math.min(most, Math.sqrt(1.6 * 10.5 / Math.max(Math.abs(r.bend(r.s + d)), 1e-4) + 18 * d));
  key.brake = +(r.v > most + 1.5); key.gas = +(r.v < most); key.boost = +(r.v > 15 && r.v < most - (r.boosting ? .5 : 4)); aim(r, key, Math.sign(r.bend(r.s + 25)) * 5.5);
};
const flatOut = (r, key) => { key.gas = key.boost = 1; aim(r, key, 0); };

test('the countdown holds the car and the clock', () => {
  const key = keys(); key.gas = key.boost = 1; const r = new Race(LEN, bend, key); r.step(1); assert.equal(r.v, 0); assert.equal(r.time, 0); assert.equal(r.mode, 'count');
});
test('a lap ends on the line, and the car then rolls to a stop on the road', () => {
  const r = lap(skilled); assert.ok(Math.abs(r.s - LINE) < 1); const t = r.time; for (let i = 0; i < 900; i++) r.step(1 / 60);
  assert.equal(r.v, 0); assert.equal(r.time, t); assert.ok(Math.abs(r.lat) < 1);
});
test('driving well beats holding everything down', () => {
  const good = lap(skilled), rough = lap(flatOut); assert.equal(good.hits, 0); assert.ok(good.time < rough.time - .5, `${good.time} against ${rough.time}`);
});
test('the car needs steering, but a lap with none still finishes', () => { const r = lap((r, key) => { key.gas = 1; }); assert.ok(r.time > lap(skilled).time * 1.3); assert.ok(r.time < 90); });
test('steering answers quickly', () => {
  const key = keys(), r = new Race(LEN, () => 0, key); r.step(3); Object.assign(r, { v: 25, lat: 0, across: 0 }); key.right = key.gas = 1; r.step(.36); assert.ok(r.lat > 1);
});
test('steering harder turns harder', () => {
  const across = (k) => { const key = keys(), r = new Race(LEN, () => 0, key); r.step(3); Object.assign(r, { v: 25, lat: 0, across: 0 }); key.right = k; for (let i = 0; i < 30; i++) r.step(1 / 60); return r.lat; };
  assert.ok(across(.3) > .2); assert.ok(across(.6) > across(.3) * 1.5); assert.ok(across(1) > across(.6) * 1.3);
});
test('the frame rate does not change a lap', () => {
  const steady = (r, key) => { key.gas = 1; key.left = .3; }, a = lap(steady, 20).time, b = lap(steady, 60).time, c = lap(steady, 144).time;
  assert.ok(Math.abs(a - b) < .001 && Math.abs(b - c) < .001);
});
test('best laps are kept in order, five at most, and survive a reload', () => {
  const saved = {}, store = { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } }, laps = new Laps(store);
  assert.deepEqual(laps.add(35), { time: 35, before: null, place: 0 }); assert.equal(laps.add(34).place, 0); for (const t of [36, 37, 38]) laps.add(t);
  assert.equal(laps.add(50).place, -1); assert.equal(laps.add(34.5).place, 1); assert.deepEqual(new Laps(store).list, [34, 34.5, 35, 36, 37]);
});
test('missing or damaged storage is not a problem', () => {
  const none = new Laps(null); none.add(40); assert.equal(none.best, 40);
  assert.deepEqual(new Laps({ getItem: () => '{oops' }).list, []); assert.deepEqual(new Laps({ getItem: () => '["x",31,null]' }).list, [31]);
});
test('times read as minutes and seconds', () => { assert.equal(clock(35.4129), '0:35.412'); assert.equal(clock(5.09, 1), '0:05.0'); assert.equal(clock(61.5), '1:01.500'); assert.equal(clock(59.999, 1), '0:59.9'); });
test('in a bend, steering in always pulls the car in, and the nose never points the other way', () => {
  for (const v of [20, 27, 32, 34, 37, 42]) {
    const settle = (left) => { const key = keys(), r = new Race(LEN, () => -1 / 95, key); r.step(3); key.left = left; for (let i = 0; i < 60; i++) { Object.assign(r, { v, lat: 0 }); r.step(1 / 120); } return r; };
    const [none, half, full] = [0, .5, 1].map(settle), at = `${v} m/s`;
    assert.ok(none.across > 0, at); assert.ok(none.across - half.across > 1.8, at); assert.ok(half.across - full.across > 1.8, at);
    for (const r of [none, half, full]) if (Math.abs(r.across) > .5) assert.equal(Math.sign(r.nose), Math.sign(r.across), at);
  }
});
test('handling changes smoothly as speed rises through the limit of grip', () => {
  let last = null; for (let v = 20; v < 45; v += .5) { const key = keys(), r = new Race(LEN, () => -1 / 95, key); r.step(3); key.left = 1; for (let i = 0; i < 60; i++) { Object.assign(r, { v, lat: 0 }); r.step(1 / 120); } if (last !== null) assert.ok(Math.abs(r.across - last) < 1, `${v} m/s`); last = r.across; }
});
test('nothing but the brake, lifting off or a wall slows the car', () => {
  for (const v of [15, 25, 32, 38]) { const key = keys(), r = new Race(LEN, () => -1 / 80, key); r.step(3); Object.assign(r, { v, lat: -3 }); key.gas = 1; key.left = .7; let last = v; for (let i = 0; i < 240 && !r.touching; i++) { r.step(1 / 120); if (!r.touching) assert.ok(r.v >= last - 1e-9, `${v} m/s`); last = r.v; } }
});
