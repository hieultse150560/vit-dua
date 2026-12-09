'use strict';
// chaos-v12: chaos-v11 with four more games, the duel arena (two pilots play the same slot; the better one steals ground
// from the other) and the kì ngộ (the race's own rule, announced by the river god). lineup.plays carries every slot's play.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V11 = E.v11, V12 = E.v12;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 65;
const room = (n, seed, extra = {}) => ({ ...V12.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true), dodges: Array(n).fill(null), answers: Array(n).fill(null),
  riddles: Array(n).fill(null), plays: Array(n).fill(null), ...extra });
const race = (n, seed, extra) => V12.createRace(names(n), D, seed, room(n, seed, extra));
const duelOf = r => r.quizzes.filter(q => q.vs !== undefined);
const duelEvent = r => r.events.find(e => e.type === 'duel');
const playsFor = (n, map) => Array.from({ length: n }, (_, id) => map[id] || null);
// the first seed (from 1) whose duel is a quiz or a game, as asked
const seedWith = (n, wantQuiz, extra = {}) => {
  for (let seed = 1; seed < 200; seed++) { const d = duelOf(race(n, seed, extra)); if (d.length && (d[0].game === 'quiz') === wantQuiz) return seed; }
  throw new Error('no seed');
};

test('chaos-v12 adds four games, the duel tuning and the kì ngộ list; chaos-v11 stays as it was', () => {
  assert.equal(V12.version, 'chaos-v12');
  assert.deepEqual(V12.games, ['quiz', 'code', 'cups', 'frogs', 'throw', 'fish', 'balloon', 'catch', 'numbers']);
  assert.deepEqual(V12.tuning.duel, { steal: 2.5, stun: 0.6 });
  assert.equal(V12.kiNgo.length, 11);
  assert.deepEqual(V12.kiNgo.filter(k => k.big).map(k => k.id), ['reverse', 'points2', 'duel2', 'noskill', 'thriller']);
  assert.equal(V12.dayRules, V12.kiNgo);
  for (const k of V12.kiNgo) assert.ok(k.name && k.icon && k.description && k.says, k.id);
  assert.equal(V11.version, 'chaos-v11');
  assert.deepEqual(V11.games, ['quiz', 'code', 'cups', 'frogs', 'throw']);
  assert.equal(V11.tuning.duel, undefined);
});

test('one duel per race between two pilots: same time, question and game, and no solo slot for either', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = race(5, seed), duel = duelOf(r);
    assert.equal(duel.length, 2, `seed ${seed}`);
    const [a, b] = duel;
    assert.equal(a.vs, b.duck);
    assert.equal(b.vs, a.duck);
    assert.equal(a.duel, b.duel);
    assert.deepEqual([a.at, a.pick, a.right, a.game], [b.at, b.pick, b.right, b.game]);
    for (const id of [a.duck, b.duck]) assert.equal(r.quizzes.filter(q => q.duck === id).length, 1, 'a duelist plays only the duel');
    assert.equal(r.quizzes.length, 5, 'three others solo, two in the duel');
    assert.ok(V12.games.includes(a.game));
  }
  // only pilots fight; a single pilot never does
  const offline = [true, false, true, false, false];
  for (let seed = 1; seed <= 20; seed++) for (const q of duelOf(race(5, seed, { pilots: offline }))) assert.ok(offline[q.duck], `seed ${seed}`);
  for (let seed = 1; seed <= 10; seed++) assert.equal(duelOf(race(4, seed, { pilots: [false, true, false, false] })).length, 0);
});

test('the duel comes as a surprise: a random slot mid-race, never the first one', () => {
  const places = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const r = race(5, seed), times = [...new Set(r.quizzes.map(q => q.at))].sort((x, y) => x - y), at = duelOf(r)[0].at;
    assert.notEqual(at, times[0], `seed ${seed}: never the first slot`);
    places.add(times.indexOf(at));
  }
  assert.ok(places.size >= 3, `the duel moves around the order (${[...places]})`);
});

test('the duel winner steals ground from the loser, who is startled', () => {
  const seed = seedWith(4, false), r0 = race(4, seed), [a, b] = duelOf(r0);
  const r = race(4, seed, { plays: playsFor(4, { [a.duck]: [[a.at + 2, 1, 400]] }) });
  const e = duelEvent(r), steal = V12.tuning.duel.steal / 100 * D;
  assert.equal(e.outcome, 'won');
  assert.equal(e.actorId, a.duck);
  assert.equal(e.targetId, b.duck);
  assert.deepEqual(e.ids, [a.duck, b.duck]);
  assert.deepEqual(e.grades, [1, -1]);
  assert.equal(e.label, 'THẮNG ĐẤU TRƯỜNG, CƯỚP ĐÀ!');
  assert.ok(Math.abs(e.after[a.duck] - e.before[a.duck] - steal) < 1e-6, 'the winner jumps ahead by the steal');
  assert.ok(e.before[b.duck] - e.after[b.duck] > 0, 'the loser drops back');
  assert.equal(r.events.filter(x => x.type === 'quiz' && (x.actorId === a.duck || x.actorId === b.duck)).length, 0, 'no solo verdict for a duelist');
});

test('a duel: the higher grade wins, then the higher score, then the faster play; a miss by both punishes both', () => {
  const seed = seedWith(4, false), [a, b] = duelOf(race(4, seed));
  const duel = map => duelEvent(race(4, seed, { plays: playsFor(4, map) }));
  assert.equal(duel({ [a.duck]: [[a.at + 1, 1, 900]], [b.duck]: [[a.at + 5, 2, 100]] }).actorId, b.duck, 'excellent beats pass');
  assert.equal(duel({ [a.duck]: [[a.at + 4, 2, 800]], [b.duck]: [[a.at + 1, 2, 700]] }).actorId, a.duck, 'same grade: the higher score');
  assert.equal(duel({ [a.duck]: [[a.at + 4, 2, 700]], [b.duck]: [[a.at + 1, 2, 700]] }).actorId, b.duck, 'same score: the faster');
  const both = duel({ [a.duck]: [[a.at + 1, 0, 50]] });
  assert.equal(both.outcome, 'missed');
  assert.equal(both.effects.length, 2);
  assert.equal(both.label, 'ĐẤU TRƯỜNG: CẢ HAI CÙNG ĂN PHẠT!');
  assert.equal(duel({}).outcome, 'missed', 'nobody played');
});

test('a quiz duel: the first right answer wins, a wrong one loses even if faster', () => {
  const seed = seedWith(4, true), [a, b] = duelOf(race(4, seed)), wrong = (a.right + 1) % 3;
  const duel = map => duelEvent(race(4, seed, { plays: playsFor(4, map) }));
  assert.equal(duel({ [a.duck]: [[a.at + 3, a.right, 0]], [b.duck]: [[a.at + 1, a.right, 0]] }).actorId, b.duck);
  assert.equal(duel({ [a.duck]: [[a.at + 4, a.right, 0]], [b.duck]: [[a.at + 1, wrong, 0]] }).actorId, a.duck);
  assert.equal(duel({ [a.duck]: [[a.at + 1, wrong, 0]], [b.duck]: [[a.at + 2, wrong, 0]] }).outcome, 'missed');
  assert.deepEqual(duel({ [a.duck]: [[a.at + 1, wrong, 0]], [b.duck]: [[a.at + 2, a.right, 0]] }).choices, [wrong, a.right]);
});

test('kì ngộ: double duel, games for everyone twice, denser lanes, no skills', () => {
  for (let seed = 1; seed <= 10; seed++) {
    assert.equal(duelOf(race(6, seed, { rule: 'duel2' })).length, 4, 'two duels with six pilots');
    assert.equal(duelOf(race(3, seed, { rule: 'duel2' })).length, 2, 'only one fits three pilots');
    const twice = race(4, seed, { rule: 'games' });
    for (let id = 0; id < 4; id++) {
      const mine = twice.quizzes.filter(q => q.duck === id).sort((x, y) => x.at - y.at);
      assert.equal(mine.length, 2, `seed ${seed} duck ${id}`);
      assert.ok(mine[1].at >= mine[0].at + twice.quizTime, 'one slot after the other');
    }
    const lane = r => r.obstacles.filter(o => o.duck === 0).length;
    assert.ok(lane(race(4, seed, { rule: 'dense' })) > lane(race(4, seed)), `seed ${seed}: more things`);
    const calm = race(4, seed, { rule: 'noskill', casts: [10, 12, 14, 16] });
    assert.equal(calm.events.filter(e => e.type === 'skill').length, 0);
  }
});

test('plays settle each slot: a duck with two slots gets two verdicts, a late play counts for nothing', () => {
  const seed = 3, base = race(4, seed, { rule: 'games' }), solo = base.quizzes.filter(q => q.duck === 0 && q.vs === undefined);
  const plays = solo.map(q => [q.at + 1, 2, 900]);
  const r = race(4, seed, { rule: 'games', plays: playsFor(4, { 0: plays }) });
  const mine = r.events.filter(e => e.type === 'quiz' && e.actorId === 0);
  assert.equal(mine.length, solo.length);
  for (const e of mine) assert.ok(['excellent', 'right'].includes(e.outcome), e.outcome);
  const late = race(4, seed, { plays: playsFor(4, { 0: [[64, 2, 900]] }) });
  const verdicts = x => x.events.filter(e => e.type === 'quiz' || e.type === 'duel').map(e => [e.type, e.actorId, e.outcome]);
  assert.deepEqual(verdicts(late), verdicts(race(4, seed)), 'a play outside every slot changes nothing');
});

test('the display steps through plays and stays with the full race; bad plays are refused; each version ignores the inputs of the other', () => {
  const seed = seedWith(4, false), [a, b] = duelOf(race(4, seed));
  const r = race(4, seed, { plays: playsFor(4, { [a.duck]: [[a.at + 2, 2, 600]], [b.duck]: [[a.at + 3, 1, 300]] }) });
  assert.deepEqual(r.events, race(4, seed, { plays: playsFor(4, { [a.duck]: [[a.at + 2, 2, 600]], [b.duck]: [[a.at + 3, 1, 300]] }) }).events, 'the same every time');
  for (let t = 0; t <= D; t += 0.5) for (const s of r.sample(t)) assert.ok(Number.isFinite(s.progress), `t ${t}`);
  // until the duel settles the screen shows exactly the race without the plays, so nothing jumps when they arrive
  const base = race(4, seed), settle = a.at + r.quizTime;
  for (let t = 0; t < settle - 0.05; t += 0.5) assert.deepEqual(r.sample(t).map(s => s.progress), base.sample(t).map(s => s.progress), `t ${t}`);
  assert.notDeepEqual(r.sample(settle + 1).map(s => s.progress), base.sample(settle + 1).map(s => s.progress));
  for (const bad of [[[1, 3, 0]], [[1, 1, 1001]], [[1, 1, 2.5]], [[-1, 1, 0]], [[1, 1]], Array(7).fill([1, 1, 0])])
    assert.throws(() => race(4, seed, { plays: playsFor(4, { 0: bad }) }), RangeError, JSON.stringify(bad));
  const v11 = V11.createRace(names(4), D, seed, { ...V11.deal(4, seed), casts: Array(4).fill(null), pilots: Array(4).fill(true), plays: [[[1, 9, 9]], null, null, null] });
  assert.equal(v11.version, 'chaos-v11');
  assert.ok(v11.quizzes.every(q => q.vs === undefined));
  assert.throws(() => race(4, seed, { rule: 'double' }), RangeError, 'the old day rules are gone');
  const quizzed = race(4, seed, { answers: [[a.at + 1, 2], [b.at + 1, 0], null, null] });
  assert.deepEqual(quizzed.events, base.events, 'chaos-v12 ignores the old answers (plays carry every slot)');
});
