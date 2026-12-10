'use strict';
// chaos-v14: chaos-v13 with four more kì ngộ (gió lùa, cá chép vượt Vũ Môn, đố hiểm, cóc kiện trời) and the fast lanes in
// the deal. Every chaos-v13 kì ngộ races exactly as in chaos-v13.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V13 = E.v13, V14 = E.v14;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 65;
const room = (E, n, seed, extra = {}) => ({ ...E.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true), dodges: Array(n).fill(null),
  plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (E, n, seed, extra) => E.createRace(names(n), D, seed, room(E, n, seed, extra));
const NEW = ['wind', 'carp', 'trial', 'toad'];

test('chaos-v14 adds four kì ngộ (only cóc kiện trời is big) and deals the fast lanes', () => {
  assert.equal(V14.version, 'chaos-v14');
  assert.deepEqual(V14.kiNgo.map(k => k.id), [...V13.kiNgo.map(k => k.id), ...NEW]);
  assert.deepEqual(V14.kiNgo.filter(k => NEW.includes(k.id) && k.big).map(k => k.id), ['toad']);
  assert.ok(V14.kiNgo.every(k => k.name && k.icon && k.description && k.says));
  assert.equal(V14.dayRules, V14.kiNgo);
  for (const n of [2, 3, 4, 7]) {
    const deal = V14.deal(n, 11), old = V13.deal(n, 11);
    assert.deepEqual([deal.skills, deal.traits], [old.skills, old.traits], 'the same skills and traits as chaos-v13');
    assert.equal(deal.fast.length, Math.min(2, Math.floor(n / 2)));
    assert.ok(deal.fast.every(id => Number.isInteger(id) && id >= 0 && id < n) && new Set(deal.fast).size === deal.fast.length);
    assert.deepEqual(V14.deal(n, 11).fast, deal.fast, 'the same seed deals the same fast lanes');
    assert.equal(old.fast, undefined);
  }
  assert.throws(() => race(V14, 4, 1, { fast: [1, 1] }), /nước xiết/);
  assert.throws(() => race(V14, 4, 1, { fast: [4] }), /nước xiết/);
});

test('every chaos-v13 kì ngộ, and no kì ngộ at all, races exactly as in chaos-v13', () => {
  for (const rule of [undefined, ...V13.kiNgo.map(k => k.id)]) for (const seed of [2, 9]) {
    const extra = rule ? { rule } : {}, a = race(V13, 5, seed, extra), b = race(V14, 5, seed, extra);
    assert.deepEqual(b.results.map(r => [r.id, r.finalDistance]), a.results.map(r => [r.id, r.finalDistance]), `${rule} seed ${seed}`);
    assert.deepEqual(b.events.map(e => [e.type, e.time, e.actorId, e.outcome]), a.events.map(e => [e.type, e.time, e.actorId, e.outcome]), `${rule} seed ${seed}`);
    assert.equal(b.toadAt, undefined);
  }
});

const winShare = (rule, n = 6, runs = 120) => {
  let fastWins = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const r = race(V14, n, seed, { ...(rule ? { rule } : {}), pilots: Array(n).fill(false) });
    if (V14.deal(n, seed).fast.includes(r.results[0].id)) fastWins++;
  }
  return fastWins / runs / (2 / n);
};

test('cá chép vượt Vũ Môn: the fast lanes win clearly more often, and only under that kì ngộ', () => {
  const carp = winShare('carp'), plain = winShare(null);
  assert.ok(carp > 1.4 && carp < 2.4, `fast lanes win ${carp.toFixed(2)}x their fair share`);
  assert.ok(plain < 1.3, `without it ${plain.toFixed(2)}x`);
  const r = race(V14, 6, 5, { rule: 'carp' });
  assert.deepEqual(r.fast, V14.deal(6, 5).fast);
  assert.equal(race(V14, 6, 5, { rule: 'wind' }).fast, undefined);
});

test('gió lùa: ducks close behind are pushed, so the pack stays closer mid-race', () => {
  const packed = rule => {
    let share = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const s = race(V14, 6, seed, { ...(rule ? { rule } : {}), pilots: Array(6).fill(false) }).sample(D * .6), top = Math.max(...s.map(x => x.progress));
      share += s.filter(x => top - x.progress < .05).length / 6;
    }
    return share / 80;
  };
  const wind = packed('wind'), plain = packed(null);
  assert.ok(wind > plain + .05, `pack share ${wind.toFixed(2)} vs ${plain.toFixed(2)}`);
});

test('đố hiểm: a missed game knocks a duck back twice as far, a good one keeps its boost twice as long', () => {
  const firstQuiz = r => r.events.find(e => e.type === 'quiz');
  let checked = 0;
  for (let seed = 1; seed <= 40 && checked < 3; seed++) {
    const plain = firstQuiz(race(V14, 4, seed)), hard = firstQuiz(race(V14, 4, seed, { rule: 'trial' }));
    if (plain?.penalty !== 'wave' || plain.effect !== 'hit') continue;
    const id = plain.actorId, r = race(V14, 4, seed);
    if (r.racers[id].trait?.id === 'heavy') continue;
    assert.equal(hard.time, plain.time);
    const lost = e => e.before[id] - e.after[id];
    assert.ok(Math.abs(lost(hard) - 2 * lost(plain)) < 1e-9, `seed ${seed}: ${lost(hard)} vs ${lost(plain)}`);
    checked++;
  }
  assert.equal(checked, 3);
  // A right answer: the rune boost (tuning.rune.time) lasts twice as long.
  const seed = 4, base = race(V14, 4, seed), q = base.quizzes[0], game = q.game && q.game !== 'quiz';
  const plays = Array(4).fill(null); plays[q.duck] = [[q.at + 1, game ? 2 : q.right, 900]];
  const boosted = rule => race(V14, 4, seed, { plays, ...(rule ? { rule } : {}) });
  const settle = firstQuiz(boosted(null)), t = settle.time + V14.tuning.rune.time * 1.6 * 1.3;
  const at = r => r.sample(t).find(x => x.id === q.duck).boosting;
  assert.ok(['right', 'excellent'].includes(settle.outcome));
  assert.equal(at(boosted('trial')), true, 'still boosted under đố hiểm');
  assert.equal(at(boosted(null)), false, 'the usual boost is over');
});

test('cóc kiện trời: once mid-race the last duck and the leader swap places, at a time the inputs never move', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const r = race(V14, 5, seed, { rule: 'toad' }), toads = r.events.filter(e => e.type === 'toad');
    assert.equal(toads.length, 1, `seed ${seed}`);
    const e = toads[0];
    assert.ok(r.toadAt >= D * .4 && r.toadAt <= D * .6 && Math.abs(e.time - r.toadAt) < 1e-9);
    assert.equal(e.ranksBefore[e.actorId], 5);
    assert.equal(e.ranksBefore[e.targetId], 1);
    assert.equal(e.after[e.actorId], e.before[e.targetId]);
    assert.equal(e.after[e.targetId], e.before[e.actorId]);
    const steered = race(V14, 5, seed, { rule: 'toad', casts: [1, null, null, null, null], dodges: [[[3, 'up']], null, null, null, null] });
    assert.equal(steered.toadAt, r.toadAt);
  }
  assert.ok(NEW.filter(id => id !== 'toad').every(rule => !race(V14, 5, 3, { rule }).events.some(e => e.type === 'toad')));
});
