'use strict';
// chaos-v20: chaos-v19 where every Bà Chúa Kho box swings big (đổi đời or đi bụi, user 2026-12-22: no middle boxes), and the
// river boxes act at one moment from the seed between 88% and 95% of the race (around the sprint), with gaps that stick.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V19 = E.v19, V20 = E.v20;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 65;
const room = (E, n, seed, extra = {}) => ({ ...E.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (E, n, seed, extra) => E.createRace(names(n), D, seed, room(E, n, seed, extra));
const only = (n, ...ducks) => Array.from({ length: n }, (_, i) => ducks.includes(i));
// Duck ids from first to last at `t`.
const order = (r, t) => [...r.sample(t)].sort((a, b) => b.progress - a.progress).map(s => s.id);
// The first seed where every listed duck draws its box (and `test` holds, if given).
const seedWhere = (wanted, ok = () => true, n = 6) => {
  for (let seed = 1; seed < 200000; seed++) if (Object.entries(wanted).every(([d, b]) => V20.giftBoxFor(seed, +d) === b) && ok(seed)) return seed;
  throw Error(JSON.stringify(wanted));
};

test('chaos-v20 is chaos-v19 apart from the gift', () => {
  assert.equal(V20.version, 'chaos-v20');
  assert.deepEqual(V20.kiNgo.map(r => r.id), V19.kiNgo.map(r => r.id));
  assert.equal(V20.dayRules, V20.kiNgo);
  for (const r of V20.kiNgo) if (r.id !== 'gift') assert.equal(r, V19.kiNgo.find(x => x.id === r.id), r.id);
  assert.match(V20.kiNgo.find(r => r.id === 'gift').description, /đổi đời/);
  assert.equal(V20.giftPrice, 2);
  assert.equal(V20.giftOpen, 8);
  assert.deepEqual(V20.giftBoxes.map(b => [b.id, b.icon, b.kind, b.good, b.weight]), [
    ['vault', '💰', 'points', true, 20], ['fortune', '💎', 'points', true, 15], ['dragon', '🐉', 'river', true, 15],
    ['swap', '🔀', 'river', null, 20], ['hook', '🪝', 'river', false, 15], ['bust', '💸', 'points', false, 15]]);
  for (const n of [3, 7]) assert.deepEqual(V20.deal(n, 11), V19.deal(n, 11));
  for (const [n, seed, extra] of [[3, 7, {}], [5, 42, { rule: 'jar' }], [6, 9, { rule: 'gift', gifts: only(6) }]]) {
    const a = race(V19, n, seed, extra), b = race(V20, n, seed, extra);
    assert.equal(b.version, 'chaos-v20');
    assert.deepEqual(b.results, a.results);
    assert.deepEqual(b.events.map(e => [e.type, e.time, e.actorId]), a.events.map(e => [e.type, e.time, e.actorId]));
  }
});

test('every chaos-v20 box shows up and nothing else does', () => {
  const tally = {};
  for (let seed = 1; seed <= 2000; seed++) { const id = V20.giftBoxFor(seed, seed % 7); tally[id] = (tally[id] || 0) + 1; }
  assert.deepEqual(Object.keys(tally).sort(), V20.giftBoxes.map(b => b.id).sort());
  assert.ok(tally.vault > tally.bust, JSON.stringify(tally));
  assert.equal(V19.giftBoxFor(77, 3), E.v16.giftBoxFor(77, 3), 'older engines keep their own table');
});

test('chaos-v20 points boxes show at second 1 and leave the river alone', () => {
  for (const box of ['vault', 'fortune', 'bust']) {
    const seed = seedWhere({ 0: box }), bought = race(V20, 6, seed, { rule: 'gift', gifts: only(6, 0) }), unbought = race(V20, 6, seed, { rule: 'gift', gifts: only(6) });
    assert.deepEqual(bought.events.filter(e => e.type === 'gift').map(e => [e.time, e.actorId, e.box, e.outcome]), [[1, 0, box, 'points']], box);
    assert.deepEqual(bought.results.map(r => r.finalDistance), unbought.results.map(r => r.finalDistance), box);
    assert.equal(bought.lateAt, undefined);
  }
});

test('chaos-v20 river boxes act once in the last stretch: the dragon carries to the lead, the hook drags to the back, the swap trades with the first or the last', () => {
  for (const box of ['dragon', 'hook', 'swap']) {
    // a buyer in the middle of the pack at the late moment, so every box visibly moves it
    const seed = seedWhere({ 0: box }, s => { const r = race(V20, 6, s, { rule: 'gift', gifts: only(6, 0) }), o = order(r, r.lateAt - 0.05); return o[0] !== 0 && o.at(-1) !== 0; });
    const r = race(V20, 6, seed, { rule: 'gift', gifts: only(6, 0) }), gifts = r.events.filter(e => e.type === 'gift');
    assert.ok(r.lateAt >= D * 0.88 && r.lateAt <= D * 0.95, `${box} at ${r.lateAt}`);
    assert.deepEqual(gifts.map(e => [e.time, e.actorId, e.box]), [[r.lateAt, 0, box]], `${box}: nothing at second 1`);
    const before = order(r, r.lateAt - 0.05), after = order(r, r.lateAt + 0.05);
    if (box === 'dragon') assert.equal(after[0], 0, 'the dragon carries it to the lead');
    if (box === 'hook') assert.equal(after.at(-1), 0, 'the hook drags it to the back');
    if (box === 'swap') {
      const other = gifts[0].targetId;
      assert.ok(other === before[0] || other === before.at(-1), `swaps with the first or the last, not ${other}`);
      assert.equal(after.indexOf(0), before.indexOf(other));
    }
  }
});

test('chaos-v20 late boxes at the edges: already leading or last, two buyers at once', () => {
  const dragonLead = seedWhere({ 0: 'dragon' }, s => { const r = race(V20, 6, s, { rule: 'gift', gifts: only(6, 0) }); return order(r, r.lateAt - 0.05)[0] === 0; });
  const lead = race(V20, 6, dragonLead, { rule: 'gift', gifts: only(6, 0) });
  assert.equal(order(lead, lead.lateAt + 0.05)[0], 0, 'a leader stays in the lead');
  const hookLast = seedWhere({ 0: 'hook' }, s => { const r = race(V20, 6, s, { rule: 'gift', gifts: only(6, 0) }); return order(r, r.lateAt - 0.05).at(-1) === 0; });
  const last = race(V20, 6, hookLast, { rule: 'gift', gifts: only(6, 0) });
  assert.equal(last.events.find(e => e.type === 'gift').outcome, 'none', 'the last one has nowhere to fall');
  const two = seedWhere({ 0: 'dragon', 1: 'dragon' }), both = race(V20, 6, two, { rule: 'gift', gifts: only(6, 0, 1) });
  assert.deepEqual(both.events.filter(e => e.type === 'gift').map(e => e.actorId), [0, 1]);
  assert.equal(order(both, both.lateAt + 0.05)[0], 1, 'the later dragon lands ahead of the earlier one');
});

test('chaos-v20 late boxes always land before anyone finishes, and the race still ends in order', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = race(V20, 6, seed, { rule: 'gift', gifts: only(6, 0, 1, 2, 3, 4, 5) });
    assert.deepEqual(r.results.map(x => x.id).sort(), [0, 1, 2, 3, 4, 5]);
    if (r.lateAt === undefined) continue;
    assert.ok(Math.max(...r.sample(r.lateAt).map(s => s.progress)) < 1, `seed ${seed}: someone finished before ${r.lateAt}`);
  }
});

test('chaos-v20 river boxes swing the finish, not just a moment: 🐉 mostly wins, 🪝 mostly ends last, 🔀 mostly ends at one end', () => {
  const n = 8, ends = { dragon: [0, 0], hook: [0, 0], swap: [0, 0] };
  for (let seed = 1; seed <= 600; seed++) {
    const box = V20.giftBoxFor(seed, 0);
    if (!ends[box]) continue;
    const rank = race(V20, n, seed, { rule: 'gift', gifts: only(n, 0) }).results.find(r => r.id === 0).rank;
    ends[box][0]++; ends[box][1] += box === 'dragon' ? rank === 1 : box === 'hook' ? rank === n : rank === 1 || rank === n;
  }
  for (const [box, [all, hit]] of Object.entries(ends)) assert.ok(hit / all >= 0.8, `${box}: ${hit}/${all}`);
});

test('chaos-v20 late boxes of one moment never undo each other: 🔀 goes first, then 🪝, then 🐉', () => {
  for (const [mine, theirs, check] of [['dragon', 'swap', o => o[0] === 0], ['hook', 'swap', o => o.at(-1) === 0], ['dragon', 'hook', o => o[0] === 0]]) {
    let tried = 0;
    for (let seed = 1; seed < 200000 && tried < 25; seed++) {
      if (V20.giftBoxFor(seed, 0) !== mine || V20.giftBoxFor(seed, 1) !== theirs) continue;
      tried++;
      const r = race(V20, 6, seed, { rule: 'gift', gifts: only(6, 0, 1) });
      assert.ok(check(order(r, r.lateAt + 0.05)), `seed ${seed}: duck 0's ${mine} undone by duck 1's ${theirs}`);
    }
    assert.equal(tried, 25);
  }
});
