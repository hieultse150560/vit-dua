'use strict';
// chaos-v16: chaos-v15 with four surprise score kì ngộ. Quà bất ngờ (gift): players buy sealed boxes in a market at the
// start (lineup.gifts); each buyer's box comes from the race seed and their duck, and a river box acts on the duck right
// after GO. Số đỏ (lucky), Lý Thông (thief) and Hũ nhân (jar) leave the river alone: the race only draws their hidden value
// (the red place, the thief's place, the jar factor), which the day scores (tournament.js).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V15 = E.v15, V16 = E.v16;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 65;
const room = (E, n, seed, extra = {}) => ({ ...E.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (E, n, seed, extra) => E.createRace(names(n), D, seed, room(E, n, seed, extra));
const NEW = ['gift', 'lucky', 'thief', 'jar'];

test('chaos-v16 keeps chaos-v15 and adds four big kì ngộ', () => {
  assert.equal(V16.version, 'chaos-v16');
  for (const n of [2, 5, 7]) assert.deepEqual(V16.deal(n, 11), V15.deal(n, 11));
  assert.deepEqual(V16.kiNgo.slice(0, V15.kiNgo.length), [...V15.kiNgo]);
  assert.deepEqual(V16.kiNgo.slice(V15.kiNgo.length).map(r => [r.id, r.big]), NEW.map(id => [id, true]));
  for (const r of V16.kiNgo.slice(V15.kiNgo.length)) assert.ok(r.name && r.icon && r.description && r.says, r.id);
  assert.equal(V16.dayRules, V16.kiNgo);
  assert.deepEqual(V16.giftBoxes.map(b => b.id), ['gold', 'lixi', 'godluck', 'rocket', 'carp', 'shield', 'clover', 'balloon', 'empty', 'loss', 'doze', 'bolt', 'turtle', 'hook', 'swap']);
});

test('races without the new kì ngộ run exactly as in chaos-v15', () => {
  for (const rule of [undefined, ...V15.kiNgo.map(k => k.id)]) for (const seed of [3, 8]) {
    const extra = rule ? { rule } : {}, a = race(V15, 5, seed, extra), b = race(V16, 5, seed, extra);
    assert.deepEqual(b.results.map(r => [r.id, r.finalDistance]), a.results.map(r => [r.id, r.finalDistance]), `${rule} seed ${seed}`);
    assert.deepEqual(b.events.map(e => [e.type, e.time, e.actorId, e.outcome]), a.events.map(e => [e.type, e.time, e.actorId, e.outcome]), `${rule} seed ${seed}`);
  }
});

test('Số đỏ, Lý Thông and Hũ nhân leave the river alone and draw their hidden value from the seed', () => {
  const seen = { lucky: new Set(), thief: new Set(), jar: new Set() }, valueOf = r => r.luckyPlace ?? r.thiefPlace ?? r.jarFactor;
  for (let seed = 1; seed <= 80; seed++) {
    const plain = race(V16, 5, seed, { rule: 'points2' }); // points2 leaves the river alone too
    assert.equal(valueOf(plain), undefined);
    for (const rule of ['lucky', 'thief', 'jar']) {
      const r = race(V16, 5, seed, { rule });
      if (seed <= 6) assert.deepEqual(r.results.map(x => [x.id, x.finalDistance]), plain.results.map(x => [x.id, x.finalDistance]), `${rule} seed ${seed}`);
      seen[rule].add(valueOf(r));
      assert.equal(valueOf(race(V16, 5, seed, { rule, casts: [9, null, null, null, null] })), valueOf(r), 'a cast never moves it');
    }
  }
  assert.deepEqual([...seen.lucky].sort(), [1, 2, 3, 4, 5]);
  assert.deepEqual([...seen.thief].sort(), [2, 3, 4, 5]);
  assert.deepEqual([...seen.jar].sort((a, b) => a - b), [-3, -2, 1, 2, 3]);
});

test('a box depends only on the seed and the duck', () => {
  const tally = {};
  for (let seed = 1; seed <= 2000; seed++) { const id = V16.giftBoxFor(seed, seed % 7); tally[id] = (tally[id] || 0) + 1; }
  assert.deepEqual(Object.keys(tally).sort(), V16.giftBoxes.map(b => b.id).sort(), 'every box shows up');
  const good = V16.giftBoxes.filter(b => b.good === true).reduce((s, b) => s + tally[b.id], 0), bad = V16.giftBoxes.filter(b => b.good === false).reduce((s, b) => s + tally[b.id], 0);
  const share = good / (good + bad);
  assert.ok(share > 0.5 && share < 0.62, `good share ${share}`);
  for (const seed of [5, 9]) {
    const one = race(V16, 6, seed, { rule: 'gift', gifts: [true, false, false, false, false, false] });
    const all = race(V16, 6, seed, { rule: 'gift', gifts: Array(6).fill(true) });
    assert.equal(one.gifts[0], all.gifts[0], 'another buyer never moves my box');
    assert.equal(one.gifts[0], V16.giftBoxFor(seed, 0));
    assert.deepEqual(one.gifts.slice(1), [null, null, null, null, null]);
  }
});

// The first seed whose duck 0 draws `box`.
const seedFor = box => { for (let seed = 1; seed < 100000; seed++) if (V16.giftBoxFor(seed, 0) === box) return seed; throw Error(box); };
// Duck `id`'s progress over the others' mean: the display scale (each race's own finish) cancels out.
const at = (r, t, id) => { const s = r.sample(t), others = s.filter(x => x.id !== id); return s.find(x => x.id === id).progress / (others.reduce((a, x) => a + x.progress, 0) / others.length); };

test('river boxes act on the buyer right after GO, points boxes leave the river alone', () => {
  const ahead = ['rocket', 'carp', 'balloon'], behind = ['doze', 'bolt', 'turtle', 'hook'];
  for (const box of V16.giftBoxes.map(b => b.id)) {
    const seed = seedFor(box), bought = race(V16, 6, seed, { rule: 'gift', gifts: [true, false, false, false, false, false] });
    const unbought = race(V16, 6, seed, { rule: 'gift', gifts: Array(6).fill(false) });
    const opened = bought.events.filter(e => e.type === 'gift');
    if (box === 'swap') { assert.ok(bought.swapAt > D * 0.39 && bought.swapAt < D * 0.61, `swap at ${bought.swapAt}`); assert.equal(opened.at(-1).box, 'swap'); continue; }
    assert.deepEqual(opened.map(e => [e.time, e.actorId, e.box]), [[1, 0, box]], box);
    assert.ok(Math.abs(at(bought, 0.9, 0) - at(unbought, 0.9, 0)) < 1e-9, `${box}: nothing before the box opens`);
    const kind = V16.giftBoxes.find(b => b.id === box).kind;
    if (kind === 'points') assert.deepEqual(bought.results.map(r => r.finalDistance), unbought.results.map(r => r.finalDistance), `${box}: a points box leaves the river alone`);
    if (ahead.includes(box)) assert.ok(at(bought, 1.9, 0) > at(unbought, 1.9, 0), `${box} pushes ahead`);
    if (behind.includes(box)) assert.ok(at(bought, 1.9, 0) < at(unbought, 1.9, 0), `${box} holds back`);
  }
  assert.equal(race(V16, 6, 4, { rule: 'chaos', gifts: Array(6).fill(true) }).gifts, undefined, 'boxes only open under Quà bất ngờ');
});

test('the shield blocks the first hit, the clover passes the first two lane things', () => {
  const shield = race(V16, 6, seedFor('shield'), { rule: 'gift', gifts: [true, false, false, false, false, false] });
  assert.equal(shield.sample(2).find(s => s.id === 0).shielded, true);
  const seed = seedFor('clover'), clover = race(V16, 6, seed, { rule: 'gift', gifts: [true, false, false, false, false, false], pilots: Array(6).fill(true) });
  const met = clover.events.filter(e => e.type === 'obstacle' && e.actorId === 0 && !e.rune);
  assert.ok(met.length >= 2);
  assert.deepEqual(met.slice(0, 2).map(e => e.outcome), ['lucky', 'lucky'], 'a pilot who pressed nothing still gets past the first two');
});

test('a gifts list must hold one boolean per duck', () => {
  assert.throws(() => race(V16, 5, 1, { rule: 'gift', gifts: [true] }), /quà/i);
  assert.throws(() => race(V16, 5, 1, { rule: 'gift', gifts: [1, 0, 0, 0, 0] }), /quà/i);
  assert.doesNotThrow(() => race(V15, 5, 1, { gifts: [true] }), 'older engines never read it');
});
