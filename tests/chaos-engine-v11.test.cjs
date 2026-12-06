'use strict';
// chaos-v11: chaos-v10 with a mini game box in each duck's quiz slot (lineup.answers carries a game's grade: 0 miss,
// 1 pass, 2 excellent) and four-way lanes (left = brake, right = dash) that fill longer races.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/chaos-engine-v2.js');
const V10 = E.v10, V11 = E.v11;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 65;
const room = (n, seed, extra = {}) => ({ ...V11.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true), dodges: Array(n).fill(null), answers: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const keyOf = id => V11.obstacles.find(o => o.id === id).key;
const quizEvents = race => race.events.filter(e => e.type === 'quiz');

test('chaos-v11 keeps chaos-v10 skills and adds the game box, the four keys and the lane fill', () => {
  assert.equal(V11.version, 'chaos-v11');
  assert.deepEqual(V11.skills.map(({ description, ...s }) => s), V10.skills.map(({ description, ...s }) => s), 'the same deck');
  assert.match(V11.skills.find(s => s.id === 'traps').description, /mỗi cái một hướng/);
  assert.deepEqual(V11.games, ['quiz', 'code', 'cups', 'frogs', 'throw']);
  assert.deepEqual(V11.keys, ['up', 'down', 'left', 'right']);
  assert.equal(V11.tuning.quiz.time, 6);
  assert.equal(V11.tuning.quiz.excellent, 1.6);
  assert.deepEqual([...new Set(V11.obstacles.filter(o => !o.rune).map(o => o.key))], ['up', 'down', 'left', 'right']);
  for (const key of V11.keys) assert.equal(V11.obstacles.filter(o => !o.rune && o.key === key).length, 2, `two kinds for ${key}`);
});

test('a longer race meets more lane things: about one per 5.5 s of the lane stretch, every key comes up', () => {
  const perLane = (d, seed) => { const race = V11.createRace(names(4), d, seed, room(4, seed)); return race.obstacles.filter(o => o.duck === 0 && !V11.obstacles.find(k => k.id === o.kind).rune).length; };
  assert.equal(perLane(65, 3), 7);
  assert.equal(perLane(55, 3), 6);
  assert.equal(perLane(120, 3), 14);
  const keys = new Set();
  for (let seed = 1; seed <= 20; seed++) for (const o of V11.createRace(names(6), D, seed, room(6, seed)).obstacles) keys.add(keyOf(o.kind));
  for (const key of V11.keys) assert.ok(keys.has(key), `${key} comes up`);
  // the things in a lane stay in order and in the lane stretch, before the calm finish
  for (let seed = 1; seed <= 20; seed++) {
    const race = V11.createRace(names(5), D, seed, room(5, seed));
    for (let duck = 0; duck < 5; duck++) {
      const at = race.obstacles.filter(o => o.duck === duck).map(o => o.at);
      assert.deepEqual(at, [...at].sort((a, b) => a - b));
      assert.ok(at[0] > 0.1 && at.at(-1) < 0.9, `seed ${seed}: ${at}`);
    }
  }
});

test('brake and dash: the right key gets past (shown as that dodge), a wrong one capsizes (left) or spins (right)', () => {
  let checked = 0;
  for (let seed = 1; seed <= 40 && checked < 12; seed++) {
    const base = V11.createRace(names(4), D, seed, room(4, seed));
    const meet = base.events.find(e => e.type === 'obstacle' && e.actorId === 0 && (e.key === 'left' || e.key === 'right') && e.outcome === 'hit');
    if (!meet || base.events.some(e => e.type === 'obstacle' && e.actorId === 0 && e.time < meet.time)) continue; // the first thing duck 0 meets
    const press = key => V11.createRace(names(4), D, seed, room(4, seed, { dodges: [[[Math.round((meet.time - 2) * 100) / 100, key]], null, null, null] }));
    const dodged = press(meet.key).events.find(e => e.type === 'obstacle' && e.actorId === 0 && e.line === meet.line);
    assert.equal(dodged.outcome, 'dodged', `seed ${seed}`);
    const right = press(meet.key);
    assert.equal(right.sample(dodged.time + 0.2)[0].dodge, meet.key, 'the duck shows the brake or the dash');
    const wrong = meet.key === 'left' ? 'right' : 'left', hit = press(wrong).events.find(e => e.type === 'obstacle' && e.actorId === 0 && e.line === meet.line);
    assert.equal(hit.outcome, 'hit');
    assert.equal(press(wrong).sample(hit.time + 0.2)[0].pose, meet.key === 'left' ? 'capsized' : 'spinning');
    checked++;
  }
  assert.ok(checked >= 6, `enough lanes checked (${checked})`);
});

test('each duck plays one game from a shuffled deck: a race of five or more has all five', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const n = 3 + seed % 6, race = V11.createRace(names(n), D, seed, room(n, seed));
    assert.equal(race.quizzes.length, n);
    assert.equal(race.quizTime, 6);
    for (const q of race.quizzes) assert.ok(V11.games.includes(q.game), `seed ${seed}: ${q.game}`);
    const seen = new Set(race.quizzes.map(q => q.game));
    assert.equal(seen.size, Math.min(n, 5), `seed ${seed}: ${[...seen]}`);
  }
  // no game without a room, as before
  assert.equal(V11.createRace(names(4), D, 3, V11.deal(4, 3)).quizzes, undefined);
});

test("a game counts its player's grade: excellent = a longer speed rune, pass = a rune, miss or late = the sky", () => {
  const seen = { excellent: 0, pass: 0, miss: 0, late: 0 };
  for (let seed = 1; seed <= 30; seed++) {
    const base = V11.createRace(names(5), D, seed, room(5, seed));
    const answers = base.quizzes.map(q => (q.game === 'quiz' ? null : [Math.round((q.at + 3) * 100) / 100, q.duck % 3]));
    const race = V11.createRace(names(5), D, seed, room(5, seed, { answers }));
    for (const e of quizEvents(race)) {
      const q = race.quizzes[e.actorId];
      assert.equal(e.game, q.game);
      if (q.game === 'quiz') { assert.equal(e.outcome, 'late'); continue; }
      const outcome = ['miss', 'pass', 'excellent'][answers[e.actorId][1]];
      assert.equal(e.outcome, outcome);
      seen[outcome]++;
      if (outcome === 'miss') assert.ok(['lightning', 'cloud', 'wave'].includes(e.penalty));
      else assert.equal(e.penalty, null);
    }
    for (const e of quizEvents(base)) { assert.equal(e.outcome, 'late', 'a steered duck that never played is late'); seen.late++; }
  }
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 0, `${k} comes up`);
  // excellent boosts for longer than pass: the same race, one grade apart
  for (let seed = 1; seed <= 30; seed++) {
    const base = V11.createRace(names(4), D, seed, room(4, seed)), q = base.quizzes.find(x => x.game !== 'quiz');
    if (!q) continue;
    const play = grade => V11.createRace(names(4), D, seed, room(4, seed, { answers: base.quizzes.map(x => (x === q ? [Math.round((x.at + 2) * 100) / 100, grade] : null)) }));
    const boostEnd = race => { const t0 = q.at + 6; let t = t0; while (t < D && race.sample(t)[q.duck].boosting) t += 0.05; return t - t0; };
    assert.ok(boostEnd(play(2)) > boostEnd(play(1)) + 0.5, `seed ${seed}: excellent lasts longer`);
    break;
  }
});

test('a duck nobody steers passes its game about 75% of the time; the quiz keeps right and wrong', () => {
  let pass = 0, total = 0;
  for (let seed = 1; seed <= 60; seed++) for (const e of quizEvents(V11.createRace(names(6), D, seed, room(6, seed, { pilots: Array(6).fill(false) })))) {
    if (e.game === 'quiz') { assert.ok(['lucky', 'late'].includes(e.outcome)); continue; }
    total++; if (e.outcome === 'pass') pass++; else assert.equal(e.outcome, 'late');
  }
  assert.ok(pass / total > 0.62 && pass / total < 0.88, `about 75% (${pass}/${total})`);
  for (let seed = 1; seed <= 20; seed++) {
    const base = V11.createRace(names(5), D, seed, room(5, seed)), q = base.quizzes.find(x => x.game === 'quiz');
    if (!q) continue;
    const race = V11.createRace(names(5), D, seed, room(5, seed, { answers: base.quizzes.map(x => (x === q ? [x.at + 1, x.right] : null)) }));
    assert.equal(quizEvents(race).find(e => e.actorId === q.duck).outcome, 'right');
  }
});

test("a duck's lane stays quiet from 1 s before its game until a key window after it (its keys were the game's)", () => {
  let checked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const race = V11.createRace(names(5), D, seed, room(5, seed)), win = V11.tuning.lane.window;
    for (const q of race.quizzes) {
      const met = race.events.filter(e => e.type === 'obstacle' && e.actorId === q.duck && !e.trap);
      assert.ok(!met.some(e => e.time >= q.at - 1 + 0.01 && e.time <= q.at + race.quizTime + win - 0.01), `seed ${seed} duck ${q.duck}: ${met.map(e => e.time.toFixed(2))} vs game ${q.at}`);
      checked++;
    }
  }
  assert.ok(checked > 100);
});

test('a riddle aimed at a duck just after its game still lands: only the lane waits a key window longer', () => {
  let found = 0;
  for (let seed = 1; seed <= 40 && found < 6; seed++) {
    const q = V11.createRace(names(3), D, seed, room(3, seed)).quizzes[1];
    if (q.at + 7 > D * 0.7) continue;
    const race = V11.createRace(names(3), D, seed, room(3, seed, { skills: ['riddle', 'pho', 'pho'], casts: [q.at + 7, null, null], targets: [[1], null, null] }));
    assert.ok(race.riddles?.some(r => r.duck === 1), `seed ${seed}: ${JSON.stringify(race.events.filter(e => e.type === 'skill' && e.actorId === 0).map(e => e.outcome))}`);
    found++;
  }
  assert.ok(found >= 3, `checked ${found}`);
});

test('trap skill: its three lane things go round the four keys', () => {
  let found = 0;
  for (let seed = 1; seed <= 30 && found < 5; seed++) {
    const lineup = room(4, seed, { skills: ['traps', 'pho', 'pho', 'pho'], casts: [14, null, null, null] });
    const traps = V11.createRace(names(4), D, seed, lineup).obstacles.filter(o => o.trap === 0);
    if (traps.length !== 3) continue;
    const keys = traps.map(o => keyOf(o.kind)), start = V11.keys.indexOf(keys[0]);
    assert.deepEqual(keys, [0, 1, 2].map(k => V11.keys[(start + k) % 4]), `seed ${seed}`);
    found++;
  }
  assert.ok(found >= 3, `traps laid (${found})`);
});

test('older races are untouched: a chaos-v10 race has no games and two keys', () => {
  const lineup = { ...V10.deal(4, 5), casts: Array(4).fill(null), pilots: Array(4).fill(true), dodges: Array(4).fill(null), answers: Array(4).fill(null), riddles: Array(4).fill(null) };
  const race = V10.createRace(names(4), 55, 5, lineup);
  assert.ok(race.quizzes.every(q => q.game === undefined));
  assert.ok(race.obstacles.every(o => ['up', 'down'].includes(V10.obstacles.find(k => k.id === o.kind).key)));
  assert.equal(race.obstacles.filter(o => o.duck === 0).length, 6, '4 obstacles and 2 runes, as before');
});
