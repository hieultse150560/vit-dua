'use strict';
// chaos-v15: chaos-v14 where a duck nobody steers gets past its lane things, grabs its runes and passes its quizzes, mini
// games and duels at 50% (75% since chaos-v9): a player who steers is ahead of one who does not. Ducks their owners
// steer race exactly as in chaos-v14.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V14 = E.v14, V15 = E.v15;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 65;
const room = (E, n, seed, steered, extra = {}) => ({ ...E.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(steered),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (E, n, seed, steered, extra) => E.createRace(names(n), D, seed, room(E, n, seed, steered, extra));

test('chaos-v15 keeps every chaos-v14 kì ngộ, deal and setting but the luck of a duck nobody steers', () => {
  assert.equal(V15.version, 'chaos-v15');
  assert.equal(V15.kiNgo, V14.kiNgo);
  assert.equal(V15.dayRules, V14.dayRules);
  for (const n of [2, 5, 7]) assert.deepEqual(V15.deal(n, 11), V14.deal(n, 11));
  assert.deepEqual([V15.tuning.lane.luck, V15.tuning.quiz.luck], [0.5, 0.5]);
  assert.deepEqual([V14.tuning.lane.luck, V14.tuning.quiz.luck], [0.75, 0.75], 'chaos-v14 itself is untouched');
  const rest = t => ({ ...t, lane: { ...t.lane, luck: null }, quiz: { ...t.quiz, luck: null } });
  assert.deepEqual(rest(V15.tuning), rest(V14.tuning));
});

test('ducks their owners steer race exactly as in chaos-v14', () => {
  for (const rule of [undefined, ...V14.kiNgo.map(k => k.id)]) for (const seed of [2, 9]) {
    const extra = rule ? { rule } : {}, a = race(V14, 5, seed, true, extra), b = race(V15, 5, seed, true, extra);
    assert.deepEqual(b.results.map(r => [r.id, r.finalDistance]), a.results.map(r => [r.id, r.finalDistance]), `${rule} seed ${seed}`);
    assert.deepEqual(b.events.map(e => [e.type, e.time, e.actorId, e.outcome]), a.events.map(e => [e.type, e.time, e.actorId, e.outcome]), `${rule} seed ${seed}`);
  }
});

// Shares a duck nobody steers gets through, over many races: lane things passed, runes grabbed, games and quizzes won.
function shares(E, rule) {
  const tally = { thing: [0, 0], rune: [0, 0], game: [0, 0] }, add = (k, ok) => { tally[k][0] += ok ? 1 : 0; tally[k][1]++; };
  for (let seed = 1; seed <= 60; seed++) for (const e of race(E, 6, seed, false, rule ? { rule } : {}).events) {
    if (e.type === 'obstacle' && e.trap === undefined) e.rune ? add('rune', e.outcome !== 'missed') : add('thing', e.outcome !== 'hit');
    if (e.type === 'quiz') add('game', ['right', 'lucky', 'pass', 'excellent'].includes(e.outcome));
  }
  return Object.fromEntries(Object.entries(tally).map(([k, [ok, all]]) => [k, ok / all]));
}

test('a duck nobody steers gets through about half the time (three in four in chaos-v14)', () => {
  const v14 = shares(V14), v15 = shares(V15);
  for (const k of ['thing', 'rune', 'game']) {
    assert.ok(v14[k] > 0.7, `chaos-v14 ${k}: ${v14[k].toFixed(2)}`);
    assert.ok(v15[k] > 0.43 && v15[k] < 0.6, `chaos-v15 ${k}: ${v15[k].toFixed(2)}`);
  }
  // The reversed round flips a game's luck (winning one helps the wrong way): still a coin toss.
  const reverse = shares(V15, 'reverse');
  assert.ok(reverse.game > 0.4 && reverse.game < 0.6, `reverse game: ${reverse.game.toFixed(2)}`);
});
