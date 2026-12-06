'use strict';
// chaos-v11 mini games (judged on the player's page): seeded layouts and how a play is graded (0 miss, 1 pass, 2 excellent).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../dist/mini-games.js');
const TIME = 6;

test('every game but the quiz has a name, an icon and how to play it', () => {
  assert.deepEqual(Object.keys(G.games), ['quiz', 'code', 'cups', 'frogs', 'throw']);
  for (const g of Object.values(G.games)) assert.ok(g.name && g.icon && g.doing && g.how);
});

test('the same pick lays out the same game; different picks vary', () => {
  for (const plan of [G.codePlan, G.cupsPlan, G.frogsPlan, G.throwPlan]) {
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
