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
