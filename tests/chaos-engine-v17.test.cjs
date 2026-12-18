'use strict';
// chaos-v17: chaos-v16's races, with Bà Chúa Kho's boxes at 2 points (giftPrice) and a longer opening (giftOpen s).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V16 = E.v16, V17 = E.v17;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const room = (E, n, seed, extra = {}) => ({ ...E.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (E, n, seed, extra) => E.createRace(names(n), 65, seed, room(E, n, seed, extra));

test('chaos-v17 is chaos-v16 with gift boxes at 2 points and an 8 s opening', () => {
  assert.equal(V17.version, 'chaos-v17');
  assert.equal(V17.giftPrice, 2);
  assert.equal(V17.giftOpen, 8);
  assert.equal(V16.giftPrice, undefined, 'chaos-v16 stays as released (price 1, 3 s)');
  assert.deepEqual(V17.kiNgo.map(r => r.id), V16.kiNgo.map(r => r.id));
  assert.equal(V17.dayRules, V17.kiNgo);
  const gift = V17.kiNgo.find(r => r.id === 'gift');
  assert.match(gift.description, /2 điểm/);
  assert.match(gift.says, /2 điểm/);
  assert.equal(V17.giftBoxes, V16.giftBoxes);
  for (const n of [3, 7]) assert.deepEqual(V17.deal(n, 11), V16.deal(n, 11));
});

test('chaos-v17 races run exactly as chaos-v16 for the same seed and lineup', () => {
  for (const [n, seed, extra] of [[3, 7, {}], [5, 42, { rule: 'gift', gifts: [true, false, true, true, false] }], [7, 1234, { rule: 'lucky' }]]) {
    const a = race(V16, n, seed, extra), b = race(V17, n, seed, extra);
    assert.equal(b.version, 'chaos-v17');
    assert.deepEqual(b.results, a.results);
    assert.deepEqual(b.gifts ?? null, a.gifts ?? null);
  }
});
