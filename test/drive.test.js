import test from 'node:test';
import assert from 'node:assert/strict';
import { Drive } from '../src/drive.js';

const make = () => new Drive([95, 250, 400], 600);
const run = (d, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) if (d.step(1 / 60)) return true; return false; };

test('drives itself to every stop, then round to the first again', () => {
  const d = make();
  for (const want of [0, 1, 2, 0]) { d.go(); assert.ok(run(d, 30)); assert.equal(d.at, want); assert.ok(Math.abs(d.s - d.stops[want]) < .2); assert.equal(d.v, 0); }
});
test('stops in the right place at a low frame rate', () => {
  const d = make(); d.go(); let there = false; for (let i = 0; i < 600 && !there; i++) there = d.step(.05);
  assert.ok(there); assert.ok(Math.abs(d.s - 95) < .6);
});
test('steering stays on the road and lines up again before a stop', () => {
  const d = make(); d.go(); run(d, 30); d.go(); d.key.right = 1; let most = 0;
  while (!d.step(1 / 60)) most = Math.max(most, d.lat);
  assert.ok(most > 2 && most <= 5); assert.ok(Math.abs(d.lat) < .3);
});
test('braking holds the car, and letting go lets it carry on', () => {
  const d = make(); d.go(); run(d, 2); d.key.brake = 1; run(d, 4); assert.equal(d.v, 0); assert.equal(d.mode, 'drive');
  d.key.brake = 0; assert.ok(run(d, 30)); assert.equal(d.at, 0);
});
test('boost goes faster, runs out, refills, and still stops in the right place', () => {
  const d = new Drive([95, 1400], 2000); d.go(); run(d, 30); d.go(); d.key.boost = 1; let most = 0, empty = false;
  while (!d.step(1 / 60)) { most = Math.max(most, d.v); empty ||= !d.boosting && d.fuel < .15; }
  assert.ok(most > d.top * 1.25 && most <= d.fastest + 1); assert.ok(empty); assert.equal(d.at, 1); assert.ok(Math.abs(d.s - 1400) < .3);
  d.key.boost = 0; run(d, 7); assert.equal(d.fuel, 1);
});
test('boost does nothing under braking', () => { const d = make(); d.go(); d.key.boost = d.key.brake = 1; run(d, 1); assert.equal(d.boosting, false); });
