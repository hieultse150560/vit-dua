'use strict';
// chaos-v13: chaos-v12 where, in the reversed round (kì ngộ "reverse"), every lane thing is a speed pad: met undodged, it
// pushes the duck ahead (the last duck scores most, so nobody wants one). Every other kì ngộ races exactly as in chaos-v12.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V12 = E.v12, V13 = E.v13;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 65;
const room = (E, n, seed, extra = {}) => ({ ...E.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true), dodges: Array(n).fill(null),
  plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (E, n, seed, extra) => E.createRace(names(n), D, seed, room(E, n, seed, extra));
const things = r => r.events.filter(e => e.type === 'obstacle' && !e.rune);

test('chaos-v13 is chaos-v12 with the speed pad tuning and the reversed round saying so', () => {
  assert.equal(V13.version, 'chaos-v13');
  assert.deepEqual([V13.tuning.lane.boost, V13.tuning.lane.boostTime], [1.3, 1.2]);
  assert.equal(V12.tuning.lane.boost, undefined);
  assert.deepEqual(V13.kiNgo.map(k => k.id), V12.kiNgo.map(k => k.id));
  assert.match(V13.kiNgo.find(k => k.id === 'reverse').says, /tăng tốc/);
  assert.doesNotMatch(V12.kiNgo.find(k => k.id === 'reverse').says, /tăng tốc/);
  assert.equal(V13.dayRules, V13.kiNgo);
});

test('reversed round: a lane thing met undodged pushes its duck ahead instead of tripping it', () => {
  let boosted = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = race(V13, 4, seed, { rule: 'reverse' }), met = things(r);
    assert.ok(met.length > 0, `seed ${seed}`);
    assert.ok(!met.some(e => e.outcome === 'hit' || e.outcome === 'immune'), `seed ${seed}: no trips in the reversed round`);
    for (const e of met.filter(e => e.outcome === 'boosted')) {
      boosted++;
      assert.equal(e.label, 'DÍNH CỤC TĂNG TỐC!');
      const at = r.sample(e.time + .6).find(x => x.id === e.actorId);
      assert.ok(at.boosting, `seed ${seed}: the duck surges ahead`);
    }
  }
  assert.ok(boosted > 20, `pads were met: ${boosted}`);
});

test('reversed round: a pad met costs the duck its lead, so the right key keeps it back', () => {
  const seed = 3, plain = race(V13, 4, seed, { rule: 'reverse' }), first = things(plain).find(e => e.actorId === 0 && e.outcome === 'boosted');
  assert.ok(first, 'duck 0 meets a pad');
  const dodged = race(V13, 4, seed, { rule: 'reverse', dodges: [[[first.time - 1.5, first.key]], null, null, null] });
  const again = things(dodged).find(e => e.actorId === 0 && e.line === first.line);
  assert.equal(again.outcome, 'dodged');
  const at = t => r => r.sample(t).find(x => x.id === 0).progress;
  assert.ok(at(first.time + 2)(plain) > at(first.time + 2)(dodged), 'the pad pushed the duck ahead of where a dodge leaves it');
});

test('reversed round: a duck nobody steers gets past pads on its own luck (most of the time), not on the opposite', () => {
  let lucky = 0, all = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const r = race(V13, 4, seed, { rule: 'reverse', pilots: Array(4).fill(false) });
    for (const e of things(r)) { all++; if (e.outcome === 'lucky') lucky++; }
  }
  assert.ok(lucky / all > .6, `lucky ${lucky}/${all}`);
});

test('every other kì ngộ, and no kì ngộ at all, races exactly as in chaos-v12', () => {
  for (const rule of [undefined, ...V12.kiNgo.map(k => k.id).filter(id => id !== 'reverse')]) for (const seed of [1, 7]) {
    const extra = rule ? { rule } : {}, a = race(V12, 5, seed, extra), b = race(V13, 5, seed, extra);
    assert.deepEqual(b.results.map(r => r.id), a.results.map(r => r.id), `${rule} seed ${seed}`);
    assert.deepEqual(b.events.map(e => [e.type, e.time, e.outcome]), a.events.map(e => [e.type, e.time, e.outcome]), `${rule} seed ${seed}`);
  }
});

test('chaos-v12 reversed rounds still replay as they were: things trip, never boost', () => {
  for (let seed = 1; seed <= 6; seed++) assert.ok(!things(race(V12, 4, seed, { rule: 'reverse' })).some(e => e.outcome === 'boosted'));
});
