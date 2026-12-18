'use strict';
// chaos-v18: chaos-v17 plus five seed-only kì ngộ (Ông Tơ, Sơn Tinh – Thủy Tinh, Chú Cuội, Thạch Sanh, Từ Thức).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V17 = E.v17, V18 = E.v18;
const NEW = ['thread', 'sides', 'cuoi', 'ogre', 'tuthuc'];
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const room = (E, n, seed, extra = {}) => ({ ...E.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (E, n, seed, extra) => E.createRace(names(n), 65, seed, room(E, n, seed, extra));
const SEEDS = [3, 17, 42, 99, 1234, 777];

test('chaos-v18 is chaos-v17 with five more kì ngộ', () => {
  assert.equal(V18.version, 'chaos-v18');
  assert.deepEqual(V18.kiNgo.map(r => r.id), [...V17.kiNgo.map(r => r.id), ...NEW]);
  assert.equal(V18.dayRules, V18.kiNgo);
  assert.deepEqual(V18.kiNgo.filter(r => NEW.includes(r.id) && r.big).map(r => r.id), ['thread', 'sides', 'ogre', 'tuthuc']);
  for (const r of V18.kiNgo.filter(r => NEW.includes(r.id))) assert.ok(r.name && r.icon && r.description && r.says, r.id);
  assert.equal(V18.giftPrice, 2);
  assert.equal(V18.giftOpen, 8);
  for (const n of [3, 7]) assert.deepEqual(V18.deal(n, 11), V17.deal(n, 11));
  assert.throws(() => race(V17, 4, 1, { rule: 'ogre' }), /Luật/, 'chaos-v17 knows none of them');
});

test('chaos-v18 races under the old kì ngộ run exactly as chaos-v17', () => {
  for (const [n, seed, extra] of [[3, 7, {}], [5, 42, { rule: 'gift', gifts: [true, false, true, true, false] }], [7, 1234, { rule: 'lucky' }], [6, 9, { rule: 'toad' }]]) {
    const a = race(V17, n, seed, extra), b = race(V18, n, seed, extra);
    assert.equal(b.version, 'chaos-v18');
    assert.deepEqual(b.results, a.results);
    assert.deepEqual(b.events.map(e => [e.type, e.time, e.actorId]), a.events.map(e => [e.type, e.time, e.actorId]));
    assert.deepEqual(b.sample(30), a.sample(30), 'the sample keeps its shape');
  }
});

test('Ông Tơ and Chú Cuội leave the river alone: same race as a score-only kì ngộ', () => {
  for (const seed of SEEDS) {
    const plain = race(V18, 5, seed, { rule: 'points2' });
    for (const rule of ['thread', 'cuoi']) assert.deepEqual(race(V18, 5, seed, { rule }).results, plain.results, `${rule} ${seed}`);
  }
});

test('Ông Tơ ties the ducks in pairs from the seed, one group of 3 when the count is odd', () => {
  for (const n of [2, 3, 4, 5, 7, 8]) for (const seed of SEEDS) {
    const r = race(V18, n, seed, { rule: 'thread' });
    assert.deepEqual(r.groups.flat().sort((a, b) => a - b), [...Array(n).keys()], `${n} ${seed}`);
    assert.ok(r.groups.every(g => g.length === 2 || g.length === 3));
    assert.equal(r.groups.filter(g => g.length === 3).length, n % 2);
    assert.deepEqual(race(V18, n, seed, { rule: 'thread' }).groups, r.groups, 'same seed, same groups');
  }
  assert.ok(new Set(SEEDS.map(seed => JSON.stringify(race(V18, 6, seed, { rule: 'thread' }).groups))).size > 1, 'the seed decides');
  assert.equal(race(V18, 5, 3, { rule: 'points2' }).groups, undefined);
});

test('Sơn Tinh – Thủy Tinh splits the ducks in two sides; each side swims faster in its own window', () => {
  let thuyGain = 0, sonGain = 0;
  for (const seed of SEEDS) for (const n of [4, 5, 7]) {
    const r = race(V18, n, seed, { rule: 'sides' }), thuy = new Set(r.water);
    assert.ok(r.water.length === Math.floor(n / 2) || r.water.length === Math.ceil(n / 2));
    assert.deepEqual([...r.water].sort((a, b) => a - b), r.water, 'kept sorted');
    const calls = r.events.filter(e => e.type === 'sides');
    assert.deepEqual(calls.map(e => e.outcome), ['water', 'mountain']);
    assert.deepEqual(calls[0].ids, r.water);
    assert.deepEqual(calls[1].ids, [...Array(n).keys()].filter(id => !thuy.has(id)));
    const [w, m] = r.sides;
    assert.ok(w.from < w.to && w.to <= m.from && m.from < m.to && m.to < r.duration);
    // In the Thủy window the Thủy side gains on the Sơn side (relative to the same seed with no river kì ngộ).
    const plain = race(V18, n, seed, { rule: 'points2' }), gain = (x, at, ids) => ids.reduce((s, id) => s + x.sample(at)[id].progress, 0) / ids.length;
    const son = [...Array(n).keys()].filter(id => !thuy.has(id));
    thuyGain += (gain(r, w.to, r.water) - gain(r, w.from, r.water)) - (gain(plain, w.to, r.water) - gain(plain, w.from, r.water));
    sonGain += (gain(r, w.to, son) - gain(r, w.from, son)) - (gain(plain, w.to, son) - gain(plain, w.from, son));
  }
  assert.ok(thuyGain > sonGain, `Thủy ${thuyGain} vs Sơn ${sonGain}`);
});

test('Thạch Sanh: the ogre chases from the back, bites ducks it reaches, and is slain; the hero is the duck nearest it then', () => {
  let bites = 0;
  for (const seed of SEEDS) for (const n of [4, 6]) {
    const r = race(V18, n, seed, { rule: 'ogre' }), O = r.ogre;
    assert.ok(O.from > 0 && O.from < O.to && O.to < r.duration);
    assert.equal(r.ogreAt(O.from - 0.5), null);
    assert.equal(r.ogreAt(O.to + 0.5), null);
    const start = r.ogreAt(O.from + 0.05);
    assert.ok(start < Math.min(...r.sample(O.from + 0.05).map(x => x.progress)), 'it starts behind every duck');
    const slain = r.events.filter(e => e.type === 'ogre' && e.outcome === 'slain');
    assert.equal(slain.length, 1);
    assert.ok(Math.abs(slain[0].time - O.to) < 0.06);
    assert.equal(slain[0].actorId, r.hero);
    const at = r.ogreAt(O.to - 0.05), near = r.sample(O.to - 0.05).map(x => Math.abs(x.progress - at));
    assert.ok(near[r.hero] <= Math.min(...near) + 0.01, 'the hero is (about) the nearest');
    const bitten = r.events.filter(e => e.type === 'ogre' && e.outcome === 'bit').map(e => e.actorId);
    assert.equal(new Set(bitten).size, bitten.length, 'a duck spat out is never bitten again');
    for (const e of r.events.filter(e => e.type === 'ogre' && e.outcome === 'bit')) {
      bites++;
      assert.ok(e.time > O.from && e.time < O.to);
      assert.ok(e.after[e.actorId] < e.before[e.actorId], 'a bite pushes the duck back');
    }
  }
  assert.ok(bites > 0, 'it does bite');
  assert.equal(race(V18, 5, 3, { rule: 'points2' }).ogre, undefined);
});

test('Từ Thức: the leader vanishes mid-race (still, untouchable) and returns at a drawn place', () => {
  const places = new Set();
  for (const seed of SEEDS) for (const n of [4, 6]) {
    const r = race(V18, n, seed, { rule: 'tuthuc' }), [gone, back] = r.events.filter(e => e.type === 'tuthuc');
    assert.equal(gone.outcome, 'vanished');
    assert.equal(back.outcome, 'returned');
    assert.equal(gone.actorId, back.actorId);
    assert.ok(gone.time >= 0.4 * 65 - 0.06 && gone.time <= 0.5 * 65 + 0.06);
    assert.ok(back.time >= 0.75 * 65 - 0.06 && back.time <= 0.85 * 65 + 0.06);
    const who = gone.actorId;
    assert.equal(gone.ranksBefore[who], 1, 'the leader goes');
    const mid = (gone.time + back.time) / 2;
    assert.equal(r.sample(mid)[who].away, true);
    assert.equal(r.sample(gone.time - 1)[who].away, false);
    assert.equal(r.sample(back.time + 0.2)[who].away, false);
    assert.equal(r.sample(gone.time + 1)[who].progress * 1, r.sample(back.time - 0.2)[who].progress * 1, 'it stays still while away');
    assert.ok(Number.isInteger(back.place) && back.place >= 1 && back.place <= n);
    assert.equal(r.sample(back.time + 0.05)[who].currentRank, back.place);
    const landing = r.events.filter(e => e.type === 'obstacle' && e.actorId === who && Math.abs(e.time - back.time) < 0.06);
    assert.deepEqual(landing, [], 'it lands past the obstacles it flew over, not on all of them at once');
    places.add(back.place);
  }
  assert.ok(places.size > 2, 'it can come back anywhere');
  assert.equal(race(V18, 5, 3, { rule: 'points2' }).sample(30)[0].away, undefined, 'other races keep their sample shape');
});
