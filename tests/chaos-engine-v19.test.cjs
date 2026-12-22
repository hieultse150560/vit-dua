'use strict';
// chaos-v19: chaos-v18 where Táo Quân's jar never holds ×1.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V18 = E.v18, V19 = E.v19;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const room = (E, n, seed, extra = {}) => ({ ...E.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (E, n, seed, extra) => E.createRace(names(n), 65, seed, room(E, n, seed, extra));

test('chaos-v19 is chaos-v18 with only the jar text changed', () => {
  assert.equal(V19.version, 'chaos-v19');
  assert.deepEqual(V19.kiNgo.map(r => r.id), V18.kiNgo.map(r => r.id));
  assert.equal(V19.dayRules, V19.kiNgo);
  for (const r of V19.kiNgo) if (r.id !== 'jar') assert.equal(r, V18.kiNgo.find(x => x.id === r.id), r.id);
  const jar = V19.kiNgo.find(r => r.id === 'jar');
  assert.ok(jar.big && !jar.description.includes('nhân 1'), jar.description);
  assert.equal(V19.giftPrice, 2);
  assert.equal(V19.giftOpen, 8);
  for (const n of [3, 7]) assert.deepEqual(V19.deal(n, 11), V18.deal(n, 11));
});

test('chaos-v19 races run exactly as chaos-v18, the jar included', () => {
  for (const [n, seed, extra] of [[3, 7, {}], [5, 42, { rule: 'jar' }], [7, 1234, { rule: 'lucky' }], [6, 9, { rule: 'sides' }]]) {
    const a = race(V18, n, seed, extra), b = race(V19, n, seed, extra);
    assert.equal(b.version, 'chaos-v19');
    assert.deepEqual(b.results, a.results);
    assert.deepEqual(b.events.map(e => [e.type, e.time, e.actorId]), a.events.map(e => [e.type, e.time, e.actorId]));
  }
});

test('the chaos-v19 jar holds ×2, ×3, ÷2 or ÷3 from the seed; chaos-v18 jars replay as before, ×1 included', () => {
  const v19 = new Set(), v18 = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    const r = race(V19, 5, seed, { rule: 'jar' });
    v19.add(r.jarFactor);
    assert.equal(race(V19, 5, seed, { rule: 'jar', casts: [9, null, null, null, null] }).jarFactor, r.jarFactor, 'a cast never moves it');
    v18.add(race(V18, 5, seed, { rule: 'jar' }).jarFactor);
  }
  assert.deepEqual([...v19].sort((a, b) => a - b), [-3, -2, 2, 3]);
  assert.deepEqual([...v18].sort((a, b) => a - b), [-3, -2, 1, 2, 3]);
});
