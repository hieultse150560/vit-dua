'use strict';
// chaos-v11 mini games (judged on the player's page): seeded layouts and how a play is graded (0 miss, 1 pass, 2 excellent).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../dist/mini-games.js');
const TIME = 6 - G.grace; // the app gives a game its 6 s slot minus the grace, so the grade reaches the host in time

test('every game but the quiz has a name, an icon and how to play it', () => {
  assert.deepEqual(Object.keys(G.games), ['quiz', 'code', 'cups', 'frogs', 'throw', 'fish', 'balloon', 'catch', 'numbers']);
  for (const g of Object.values(G.games)) assert.ok(g.name && g.icon && g.doing && g.how);
});

test('the same pick lays out the same game; different picks vary', () => {
  for (const plan of [G.codePlan, G.cupsPlan, G.frogsPlan, G.throwPlan, G.fishPlan, G.balloonPlan, G.catchPlan, G.numbersPlan]) {
    assert.deepEqual(plan(1234), plan(1234));
    assert.ok(new Set(Array.from({ length: 30 }, (_, k) => JSON.stringify(plan(k * 7919)))).size > 20);
  }
});

test('Audition: 5–6 arrows; the marker sweeps 0–1; PERFECT in the middle, GREAT around it, else MISS', () => {
  for (let pick = 0; pick < 200; pick++) {
    const { arrows } = G.codePlan(pick);
    assert.ok(arrows.length === 5 || arrows.length === 6);
    assert.ok(arrows.every(a => ['up', 'down', 'left', 'right'].includes(a)));
  }
  for (let t = 0; t < TIME; t += 0.01) { const m = G.codeMarker(t); assert.ok(m >= 0 && m <= 1); }
  assert.equal(G.gradeCode(0.5), 2);
  assert.equal(G.gradeCode(0.5 + G.tuning.CODE.perfect + 0.01), 1);
  assert.equal(G.gradeCode(0.5 - G.tuning.CODE.great - 0.01), 0);
  assert.equal(G.gradeCode(0), 0);
  // the middle comes round more than once in a game, so there is time to hit it after typing
  const passes = Array.from({ length: 600 }, (_, k) => G.codeMarker(k / 100)).filter((m, k, all) => k && (all[k - 1] - 0.5) * (m - 0.5) <= 0).length;
  assert.ok(passes >= 5, `${passes}`);
});

test('cups: the shuffle ends before the pick, places stay a permutation, and only the pearl cup is right', () => {
  assert.ok(G.CUPS_PICK < TIME - 1.5, 'at least 1.5 s to pick');
  for (let pick = 0; pick < 200; pick++) {
    const plan = G.cupsPlan(pick), end = G.cupPlaces(plan, Infinity);
    assert.deepEqual([...end].sort(), [0, 1, 2]);
    assert.deepEqual(G.cupPlaces(plan, G.CUPS_PICK), end);
    assert.deepEqual(G.cupPlaces(plan, 0), [0, 1, 2]);
    for (let t = 0; t < TIME; t += 0.05) assert.ok(G.cupPlaces(plan, t).every(p => p >= 0 && p <= 2));
    assert.deepEqual([0, 1, 2].map(k => G.gradeCups(plan, k)).sort(), [0, 0, 1]);
    assert.equal(G.gradeCups(plan, end[plan.pearl]), 1);
    for (const [a, b] of plan.swaps) assert.notEqual(a, b, 'a swap moves two cups');
  }
});

test('frogs: seven frogs, never two on one lily pad at once, all gone before time is up; 6+ excellent, 3–5 pass', () => {
  for (let pick = 0; pick < 200; pick++) {
    const plan = G.frogsPlan(pick), up = G.tuning.FROGS.up;
    assert.equal(plan.length, 7);
    assert.ok(G.frogsEnd(plan) < TIME - 0.2, `pick ${pick}: ends ${G.frogsEnd(plan)}`);
    for (const f of plan) {
      assert.ok(f.cell >= 0 && f.cell < 9 && f.at > 0);
      assert.ok(!plan.some(g => g !== f && g.cell === f.cell && g.at < f.at + up && f.at < g.at + up), `pick ${pick}: pad ${f.cell} shared`);
    }
  }
  assert.deepEqual([0, 2, 3, 5, 6, 7].map(G.gradeFrogs), [0, 0, 1, 1, 2, 2]);
});

test('ring throw: the post stands in the upper power range; released on it excellent, near it pass, far off miss', () => {
  for (let pick = 0; pick < 200; pick++) {
    const plan = G.throwPlan(pick);
    assert.ok(plan.post >= 0.62 && plan.post <= 0.84);
    assert.equal(G.gradeThrow(plan, plan.post), 2);
    assert.equal(G.gradeThrow(plan, plan.post - 0.1), 1);
    assert.equal(G.gradeThrow(plan, 0.2), 0);
  }
  for (let t = 0; t < 5; t += 0.01) { const p = G.throwPower(t); assert.ok(p >= 0 && p <= 1); }
  assert.ok(G.throwPower(G.tuning.THROW.cycle * 0.75) > 0.7, 'full power is reached within a sweep');
});

test('duel scores of the first four games: nearness to the aim, the right cup, frogs hit', () => {
  assert.equal(G.scoreCode(0.5), 1000);
  assert.equal(G.scoreCode(0.25), 500);
  assert.equal(G.scoreCode(0.75), 500);
  assert.equal(G.scoreCode(0), 0);
  assert.equal(G.scoreCode(1), 0);
  const cups = G.cupsPlan(7), right = G.cupPlaces(cups, Infinity)[cups.pearl];
  assert.deepEqual([0, 1, 2].map(k => G.scoreCups(cups, k)).sort((a, b) => a - b), [0, 0, 1000]);
  assert.equal(G.scoreCups(cups, right), 1000);
  assert.deepEqual([0, 3, 7].map(G.scoreFrogs), [0, 300, 700]);
  const plan = { post: 0.7 };
  assert.equal(G.scoreThrow(plan, 0.7), 1000);
  assert.equal(G.scoreThrow(plan, 0.6), 800);
  assert.equal(G.scoreThrow(plan, 0.1), 0);
  for (let p = 0; p <= 1; p += 0.01) for (const s of [G.scoreCode(p), G.scoreThrow(plan, p)]) assert.ok(Number.isInteger(s) && s >= 0 && s <= 1000);
});

test('fish: 1–3 twitches, all calm and over before the bite; the bite lands 1.6–4.2 s and sinks the float far deeper', () => {
  const { FISH } = G.tuning;
  for (let pick = 0; pick < 500; pick++) {
    const plan = G.fishPlan(pick * 7919 + 3);
    assert.ok(plan.bite >= 1.6 && plan.bite <= 4.2, `pick ${pick}: bite ${plan.bite}`);
    assert.ok(plan.twitches.length >= 1 && plan.twitches.length <= 3);
    plan.twitches.forEach((s, k) => {
      assert.ok(s >= FISH.calm && s + FISH.twitch <= plan.bite - FISH.gap + 1e-9, `pick ${pick}: twitch ${s} vs bite ${plan.bite}`);
      if (k) assert.ok(s - plan.twitches[k - 1] >= FISH.spacing - 1e-9, 'twitches apart');
    });
    for (let t = 0; t < plan.bite; t += 0.01) assert.ok(G.fishDip(plan, t) <= FISH.dip + 1e-9, 'a twitch is a small dip');
    assert.ok(G.fishDip(plan, plan.bite + FISH.sink + 0.01) === 1 && G.fishDip(plan, plan.bite + FISH.slow - 0.01) === 1, 'the bite pulls it all the way under');
    assert.equal(G.fishDip(plan, plan.bite + FISH.slow + 0.01), 0, 'then the fish lets go');
  }
});

test('fish: a pull within 0.35 s of the bite is excellent, within 0.7 s a pass; early or slower misses; score 1000 − rt × 1000', () => {
  assert.deepEqual([0, 0.35, 0.36, 0.7, 0.71, 2].map(G.gradeFish), [2, 2, 1, 1, 0, 0]);
  assert.equal(G.gradeFish(-0.01), 0, 'pulled on a twitch / before the bite');
  assert.deepEqual([0, 0.35, 0.36, 0.7, 0.71, 1.2].map(G.scoreFish), [1000, 650, 640, 300, 290, 0]);
  assert.equal(G.scoreFish(-0.5), 0);
});

test('balloon: a hidden pop size 40–100% of the gauge; popped scores 0; kept: 80% excellent, 50% pass; score = size × 1000', () => {
  for (let pick = 0; pick < 500; pick++) {
    const plan = G.balloonPlan(pick);
    assert.ok(plan.pop >= 0.4 && plan.pop < 1);
    assert.ok(G.balloonPops(plan, G.balloonSize(99)), 'a full gauge always pops');
  }
  assert.equal(G.balloonSize(1), G.tuning.BALLOON.step);
  assert.equal(G.balloonSize(100), 1);
  const safe = { pop: 0.99 };
  assert.deepEqual([0.49, 0.5, 0.79, 0.8, 0.96].map(s => G.gradeBalloon(safe, s)), [0, 1, 1, 2, 2]);
  assert.deepEqual([0.49, 0.5, 0.8].map(s => G.scoreBalloon(safe, s)), [490, 500, 800]);
  const risky = { pop: 0.55 };
  assert.equal(G.balloonPops(risky, 0.54), false);
  assert.equal(G.gradeBalloon(risky, 0.54), 1);
  assert.equal(G.balloonPops(risky, 0.55), true);
  assert.equal(G.gradeBalloon(risky, 0.6), 0);
  assert.equal(G.scoreBalloon(risky, 0.6), 0);
  assert.equal(G.gradeBalloon(safe, G.balloonSize(14)), 2, '14 pumps reach the excellent mark');
  assert.equal(G.gradeBalloon(safe, G.balloonSize(9)), 1, '9 pumps the pass mark');
});

test('coconuts: 8 good and 1–2 rotten, one at a time (never two at once in different lanes), all down before time is up', () => {
  for (let pick = 0; pick < 500; pick++) {
    const plan = G.catchPlan(pick * 104729 + 11);
    assert.equal(plan.filter(c => !c.rotten).length, G.tuning.CATCH.good);
    assert.ok([1, 2].includes(plan.filter(c => c.rotten).length));
    assert.equal(plan[0].rotten, false, 'it starts with a good one');
    for (const c of plan) assert.ok(c.lane >= 0 && c.lane <= 2 && c.at - G.tuning.CATCH.fall > 0, `pick ${pick}`);
    for (let i = 1; i < plan.length; i++) assert.ok(plan[i].at - plan[i - 1].at >= 0.3, `pick ${pick}: landings ${plan[i - 1].at} and ${plan[i].at}`);
    assert.ok(G.catchEnd(plan) < TIME - 0.3, `pick ${pick}: ends ${G.catchEnd(plan)}`);
  }
});

test('coconuts: a good one caught +1, a rotten one −1 (never below 0); 6+ excellent, 3–5 pass; score = caught × 100', () => {
  const plan = [{ lane: 0 }, { lane: 1, rotten: true }, { lane: 2 }, { lane: 2 }, { lane: 0, rotten: true }, { lane: 1 }].map((c, i) => ({ at: 1 + i / 2, rotten: false, ...c }));
  assert.equal(G.catchTally(plan, plan.map(c => c.lane)), 2, 'all caught: 4 good − 2 rotten');
  assert.equal(G.catchTally(plan, [0, 0, 2, 2, 1, 1]), 4, 'rotten ones dodged');
  assert.equal(G.catchTally(plan, [1, 1, 1]), 0, 'a rotten one never takes the count below 0');
  assert.equal(G.catchTally(plan, []), 0, 'nothing landed yet');
  assert.deepEqual([0, 2, 3, 5, 6, 8].map(G.gradeCatch), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual([0, 6, 8].map(G.scoreCatch), [0, 600, 800]);
});

test('numbers: a shuffle of 1–9; all nine by 4 s excellent, by the end a pass, unfinished a miss; score = found × 100', () => {
  for (let pick = 0; pick < 200; pick++) assert.deepEqual([...G.numbersPlan(pick).grid].sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(G.gradeNumbers(9, 3.2), 2);
  assert.equal(G.gradeNumbers(9, 4), 2);
  assert.equal(G.gradeNumbers(9, 4.01), 1);
  assert.equal(G.gradeNumbers(9, 5.9), 1);
  assert.equal(G.gradeNumbers(8, 5.95), 0);
  assert.equal(G.gradeNumbers(0, 5.95), 0);
  assert.deepEqual([0, 4, 9].map(G.scoreNumbers), [0, 400, 900]);
});
