'use strict';
// chaos-v23: two score-only big kì ngộ chosen in a market at the start (user 2026-12-23): 🍈 Ăn khế trả vàng (túi 3 gang
// +3, túi 12 gang ×3 in the top half else 0) and 🐃 Chọi trâu (one kèo per person, the higher duck takes 3 points).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const T = require('../dist/tournament.js');
const E = require('../dist/chaos-engine-v2.js');
const completedAt = '2026-12-23T05:00:00.000Z';
const make = count => T.createSession({ version: 5, names: Array.from({ length: count }, (_, i) => `Người ${i + 1}`), date: '2026-12-23' });
const picksFor = players => Object.fromEntries(players.map((player, index) => [player.id, index]));
const round = (s, order, twist, extra = {}, stars = []) => T.recordRound(s, { id: `r${s.rounds.length + 1}`, picks: picksFor(s.players), order, completedAt, stars, twist, ...extra });
const pointsOf = (s, duck) => s.rounds.at(-1).entries.find(e => e.duckId === duck).points;
const roundTrip = s => assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(s))), s);
const ORDER7 = [0, 1, 2, 3, 4, 5, 6];

test('Ăn khế: túi 12 gang scores ×3 in the top half (7 players: top 3) and 0 below, túi 3 gang +3', () => {
  const s = round(make(7), ORDER7, 'khe', { bags: [0, 2, 3] });
  assert.equal(pointsOf(s, 0), 21, '1st, 12 gang: 7×3');
  assert.equal(pointsOf(s, 2), 15, '3rd, 12 gang: 5×3');
  assert.equal(pointsOf(s, 3), 0, '4th, 12 gang: fell into the sea');
  assert.equal(pointsOf(s, 1), 9, '2nd, 3 gang: 6+3');
  assert.equal(pointsOf(s, 6), 4, '7th, 3 gang: 1+3');
  assert.deepEqual(s.rounds[0].bags, [0, 2, 3]);
  roundTrip(s);
});

test('Ăn khế: the star doubles the whole round (1st with 12 gang and a star: 42)', () => {
  const s = round(make(7), ORDER7, 'khe', { bags: [0] }, ['p0', 'p6']);
  assert.equal(pointsOf(s, 0), 42);
  assert.equal(pointsOf(s, 6), 8, '(1+3)×2');
  roundTrip(s);
});

test('Ăn khế with nobody greedy is a valid round: everyone +3', () => {
  const s = round(make(4), [3, 2, 1, 0], 'khe', { bags: [] });
  assert.deepEqual(s.rounds[0].entries.map(e => e.points), [7, 6, 5, 4]);
  roundTrip(s);
});

test('Chọi trâu: in a kèo the higher duck takes 3 points from the other, others score as usual', () => {
  const s = round(make(7), ORDER7, 'buffalo', { bouts: [[6, 1], [2, 4]] });
  assert.equal(pointsOf(s, 1), 9, '2nd beat its challenger: 6+3');
  assert.equal(pointsOf(s, 6), -2, 'last lost its own challenge: 1−3');
  assert.equal(pointsOf(s, 2), 8, '3rd beat the 5th: 5+3');
  assert.equal(pointsOf(s, 4), 0, '5th lost: 3−3');
  assert.equal(pointsOf(s, 0), 7, 'no kèo: plain 1st');
  assert.deepEqual(s.rounds[0].bouts, [[6, 1], [2, 4]]);
  roundTrip(s);
});

test('Chọi trâu: the star doubles the whole round, below zero too', () => {
  const s = round(make(7), ORDER7, 'buffalo', { bouts: [[6, 0]] }, ['p6']);
  assert.equal(pointsOf(s, 6), -4, '(1−3)×2');
  assert.equal(pointsOf(s, 0), 10);
  roundTrip(s);
});

test('Chọi trâu with no kèo is a valid round', () => {
  const s = round(make(3), [2, 1, 0], 'buffalo', { bouts: [] });
  assert.deepEqual(s.rounds[0].entries.map(e => e.points), [3, 2, 1]);
  roundTrip(s);
});

test('records refuse bags or bouts that do not fit the round', () => {
  const s = make(4), order = [0, 1, 2, 3];
  for (const bags of [null, [0, 0], [4], [-1], ['0'], 3]) assert.throws(() => round(s, order, 'khe', { bags }), /kì ngộ/i, JSON.stringify(bags));
  for (const bouts of [null, [[0, 0]], [[0, 1], [1, 2]], [[0, 1], [2, 0]], [[0, 4]], [[0]], [[0, 1, 2]], [0, 1]])
    assert.throws(() => round(s, order, 'buffalo', { bouts }), /kì ngộ/i, JSON.stringify(bouts));
  assert.throws(() => round(s, order, 'gift', { bags: [0] }), /kì ngộ/i);
  assert.throws(() => round(s, order, 'khe', { bags: [0], bouts: [[0, 1]] }), /kì ngộ/i);
  assert.throws(() => round(s, order, null, { bouts: [[0, 1]] }), /kì ngộ/i);
});

test('a saved khe or buffalo round with tampered points or a tampered list is refused', () => {
  const khe = JSON.parse(JSON.stringify(round(make(4), [0, 1, 2, 3], 'khe', { bags: [1] })));
  khe.rounds[0].entries[1].points += 1;
  assert.throws(() => T.validateSession(khe), /không khớp/);
  const bull = JSON.parse(JSON.stringify(round(make(4), [0, 1, 2, 3], 'buffalo', { bouts: [[3, 0]] })));
  bull.rounds[0].bouts = [[3, 3]];
  assert.throws(() => T.validateSession(bull), /kì ngộ/i);
});

// ---- the engine ----
const V22 = E.v22, V23 = E.v23, names = n => Array.from({ length: n }, (_, i) => `V${i}`), D = 25;
const room = (V, n, seed, extra = {}) => ({ ...V.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const strip = r => JSON.stringify({ results: r.results, events: r.events, sprintStart: r.sprintStart });

test('chaos-v23 adds both kì ngộ (big) and keeps chaos-v22\'s skills, passives and tuning', () => {
  assert.equal(V23.version, 'chaos-v23');
  assert.equal(V23.skills, V22.skills); assert.equal(V23.traits, V22.traits); assert.equal(V23.tuning, V22.tuning);
  for (const id of ['khe', 'buffalo']) assert.equal(V23.kiNgo.find(r => r.id === id)?.big, true, id);
  assert.deepEqual(V23.kiNgo.filter(r => !['khe', 'buffalo'].includes(r.id)), [...V22.kiNgo]);
  assert.equal(V23.dayRules, V23.kiNgo);
  assert.equal(globalThis.DuckChaosEngineV23, V23);
});

test('a chaos-v23 race is chaos-v22\'s race for the same seed and lineup', () => {
  for (const rule of [undefined, 'gift', 'tuthuc', 'reverse', 'chaos', 'jar']) for (const seed of [1, 7, 42, 1234]) {
    const n = 7, extra = { ...(rule ? { rule } : {}), ...(rule === 'gift' ? { gifts: [true, false, true, false, false, true, false] } : {}) };
    assert.equal(strip(V23.createRace(names(n), D, seed, room(V22, n, seed, extra))), strip(V22.createRace(names(n), D, seed, room(V22, n, seed, extra))), `${rule} ${seed}`);
  }
});

test('the khế and chọi trâu kì ngộ leave the river alone: same race as no kì ngộ', () => {
  for (const seed of [3, 11, 99]) {
    const n = 7, plain = strip(V23.createRace(names(n), D, seed, room(V23, n, seed)));
    assert.equal(strip(V23.createRace(names(n), D, seed, room(V23, n, seed, { rule: 'khe', gifts: [true, false, false, true, false, false, false] }))), plain);
    assert.equal(strip(V23.createRace(names(n), D, seed, room(V23, n, seed, { rule: 'buffalo', duels: [3, null, 5, null, null, null, null] }))), plain);
  }
});

test('lineup.duels: one target or null per duck, nobody twice, never oneself', () => {
  const ok = duels => V23.createRace(names(3), D, 5, room(V23, 3, 5, { rule: 'buffalo', duels }));
  ok([2, null, null]); ok([null, null, null]);
  for (const duels of [[1, 0, null], [0, null, null], [3, null, null], [1, null, 1], [1, 2, null], [null, null], ['1', null, null], [1.5, null, null]])
    assert.throws(() => ok(duels), RangeError, JSON.stringify(duels));
});
