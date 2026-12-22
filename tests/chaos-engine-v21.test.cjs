'use strict';
// chaos-v21: chaos-v20 where the 18 chaos-v3 traits become 10 passives ("nội tại"). Each fires at most once, between 12%
// and 3/4 of the race, as a visible moment (user 2026-12-22: "nhìn cho nó rõ ràng").
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const E = require('../dist/chaos-engine-v2.js');
const V20 = E.v20, V21 = E.v21;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 55, HZ = 1 / 20;
const room = (V, n, seed, extra = {}) => ({ ...V.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (n, seed, extra) => V21.createRace(names(n), D, seed, room(V21, n, seed, extra));
// One duck holds `passive`; every other duck holds 🔋 in a no-skill round, so it never fires.
const solo = (n, seed, passive, duck = 0, extra = {}) => race(n, seed, { rule: 'noskill', traits: Array.from({ length: n }, (_, i) => i === duck ? passive : 'recharge'), ...extra });
const order = (r, t) => [...r.sample(t)].sort((a, b) => b.progress - a.progress).map(s => s.id);
const rankAt = (r, t, id) => order(r, t).indexOf(id) + 1;
const passives = (r, id) => r.events.filter(e => e.type === 'passive' && (id === undefined || e.actorId === id));
const IDS = ['carapace', 'payback', 'charm', 'turtle', 'slingshot', 'burst', 'nap', 'recharge', 'dodger', 'coin'];

test('chaos-v21 is chaos-v20 plus 10 passives', () => {
  assert.equal(V21.version, 'chaos-v21');
  assert.deepEqual(V21.traits.map(t => t.id), IDS);
  for (const t of V21.traits) assert.ok(t.name && t.icon && t.description, t.id);
  assert.equal(V21.traits.find(t => t.id === 'charm').name, 'Cỏ bốn lá');
  assert.equal(V21.kiNgo, V20.kiNgo);
  assert.equal(V21.tuning.passive.from, 0.12);
  assert.equal(V21.tuning.passive.to, 0.75);
  for (let seed = 1; seed <= 20; seed++) for (const r of race(7, seed).results) assert.ok(IDS.includes(r.trait.id), r.trait.id);
});

test('burst fires once at 60% of the race and passes one duck', () => {
  let checked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = solo(7, seed, 'burst'), all = passives(r);
    assert.equal(all.length, 1, `seed ${seed}`);
    const e = all[0];
    assert.equal(e.actorId, 0); assert.equal(e.passive, 'burst');
    assert.ok(Math.abs(e.time - D * 0.6) <= HZ + 1e-9, `${e.time}`);
    const before = e.ranksBefore[0];
    if (before > 1) { assert.equal(e.outcome, 'pass'); assert.equal(rankAt(r, e.time, 0), before - 1, `seed ${seed}`); checked++; }
    else assert.equal(e.outcome, 'hop');
  }
  assert.ok(checked > 20, `${checked}`);
});

test('nap sleeps 3 s then passes two at half', () => {
  let checked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = solo(7, seed, 'nap'), [e] = passives(r, 0);
    assert.equal(r.sample(2.9).find(s => s.id === 0).progress, 0, `seed ${seed}`);
    assert.ok(r.sample(3.5).find(s => s.id === 0).progress > 0);
    assert.ok(Math.abs(e.time - D / 2) <= HZ + 1e-9, `${e.time}`);
    const before = e.ranksBefore[0];
    if (before > 1) { assert.equal(rankAt(r, e.time, 0), Math.max(1, before - 2), `seed ${seed}`); checked++; }
  }
  assert.ok(checked > 20);
});

// Final review: the 3 s nap is drawn as sleep (💤), not as eating phở (🍜), and the duck still stays put.
test('a napping duck is drawn asleep, not eating, while it sleeps', () => {
  const r = solo(7, 3, 'nap');
  for (const t of [0.5, 1.5, 2.9]) { const s = r.sample(t)[0]; assert.equal(s.pose, 'asleep', `at ${t} s`); assert.equal(s.progress, 0, `still at ${t} s`); }
  assert.notEqual(r.sample(3.5)[0].pose, 'asleep', 'awake after 3 s');
});

test('coin: heads passes two, tails drops one, from its own stream', () => {
  const seen = { pass: 0, drop: 0 };
  let lastTails = null;
  for (let seed = 1; seed <= 3000 && (lastTails === null || seed <= 200); seed++) {
    const r = solo(7, seed, 'coin'), [e] = passives(r, 0);
    assert.ok(Math.abs(e.time - D / 2) <= HZ + 1e-9);
    assert.equal(typeof e.heads, 'boolean');
    if (e.heads) { if (e.ranksBefore[0] > 1) { assert.equal(e.outcome, 'pass'); assert.equal(rankAt(r, e.time, 0), Math.max(1, e.ranksBefore[0] - 2)); seen.pass++; } }
    else if (e.ranksBefore[0] === 7) { assert.equal(e.outcome, 'none'); lastTails = seed; }
    else { assert.equal(e.outcome, 'drop'); assert.equal(rankAt(r, e.time, 0), e.ranksBefore[0] + 1, `seed ${seed}`); seen.drop++; }
    if (seed <= 50) {
      const other = race(7, seed, { rule: 'noskill', traits: ['coin', 'burst', 'recharge', 'recharge', 'recharge', 'recharge', 'recharge'] });
      assert.equal(passives(other, 0)[0].heads, e.heads, 'duck 1 never changes duck 0\'s coin');
    }
  }
  assert.ok(seen.pass > 20 && seen.drop > 20, JSON.stringify(seen));
  assert.notEqual(lastTails, null, 'a last duck flipping tails stays put');
});

test('turtle fires after 3 s last inside the window, never before 12%', () => {
  let fired = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const r = solo(7, seed, 'turtle'), all = passives(r, 0);
    assert.ok(all.length <= 1);
    if (!all.length) continue;
    const e = all[0];
    fired++;
    assert.ok(e.time >= D * 0.12 + 3 - HZ - 1e-9, `${e.time}`);
    assert.equal(e.ranksBefore[0], 7);
    for (let t = e.time - 3 + HZ; t < e.time; t += 0.25) assert.equal(order(r, t).at(-1), 0, `last all along (seed ${seed}, ${t})`);
    assert.ok(rankAt(r, e.time, 0) <= 5, `seed ${seed}`);
  }
  assert.ok(fired > 10, `${fired}`);
});

test('slingshot fires after 2 s on one tail and lands past that duck', () => {
  let fired = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const r = solo(7, seed, 'slingshot'), all = passives(r, 0);
    assert.ok(all.length <= 1);
    if (!all.length) continue;
    const e = all[0], at = r.sample(e.time);
    fired++;
    assert.ok(Number.isInteger(e.targetId) && e.targetId !== 0);
    assert.ok(e.time >= D * 0.12 + 2 - HZ - 1e-9, `${e.time}`);
    assert.ok(at.find(s => s.id === 0).progress > at.find(s => s.id === e.targetId).progress, `past its duck (seed ${seed})`);
  }
  assert.ok(fired > 20, `${fired}`);
});

test('no passive fires outside 12%–75%, none fires twice', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = race(7, seed), count = {};
    for (const e of passives(r)) {
      assert.ok(e.time >= D * 0.12 - 1e-9 && e.time <= D * 0.75 + 1e-9, `${e.passive} at ${e.time} (seed ${seed})`);
      count[e.actorId] = (count[e.actorId] || 0) + 1;
      assert.equal(count[e.actorId], 1, `${e.passive} twice (seed ${seed})`);
    }
  }
});

test('two ducks with the same fixed-time passive both fire in id order', () => {
  const traits = Array(10).fill('recharge'); traits[3] = 'coin'; traits[8] = 'coin';
  for (let seed = 1; seed <= 10; seed++) {
    const all = passives(race(10, seed, { rule: 'noskill', traits }));
    assert.deepEqual(all.map(e => e.actorId), [3, 8]);
    assert.ok(all.every(e => Math.abs(e.time - D / 2) <= HZ + 1e-9));
  }
});

test('a duck away in the fairy realm spends its fixed-time passive with outcome none', () => {
  let found = 0;
  for (let seed = 1; seed <= 400 && found < 3; seed++) {
    const r = race(7, seed, { rule: 'tuthuc', traits: Array(7).fill('burst') }), at = D * 0.6;
    if (!(r.awayAt <= at && r.backAt > at)) continue;
    const away = r.sample(at).find(s => s.away).id, e = passives(r, away)[0];
    assert.equal(e.outcome, 'none', `seed ${seed}`);
    found++;
  }
  assert.ok(found > 0);
});

test('chaos-v20 races are untouched', () => {
  const out = [];
  for (let seed = 1; seed <= 50; seed++) {
    const r = V20.createRace(names(7), D, seed, room(V20, 7, seed));
    out.push({ events: r.events, results: r.results });
  }
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(out)).digest('hex'), 'f384b99e2e6e759ddf64897f737759b3b8ca5a04a406e6102cc9f98986d6a26a');
});

// ---------- reaction passives (Task 2) ----------
const skillsOf = (n, map) => Array.from({ length: n }, (_, i) => map[i] ?? 'wings');
const traitsOf = (n, map, rest = 'burst') => Array.from({ length: n }, (_, i) => map[i] ?? rest);
const skillEvents = (r, actor, skill) => r.events.filter(e => e.type === 'skill' && e.actorId === actor && e.skill === skill);

test('carapace blocks the first skill from another duck, then breaks', () => {
  let checked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = race(7, seed, { skills: skillsOf(7, { 1: 'torpedo', 2: 'torpedo' }), traits: traitsOf(7, { 0: 'carapace' }),
      casts: [null, 10, 14, null, null, null, null], targets: [null, 0, 0, null, null, null, null] });
    const [first] = skillEvents(r, 1, 'torpedo'), [second] = skillEvents(r, 2, 'torpedo'), mine = passives(r, 0);
    assert.equal(first.targetId, 0, `seed ${seed}`);
    assert.equal(first.outcome, 'blocked'); assert.equal(first.guard, 'carapace');
    assert.equal(mine.length, 1);
    assert.deepEqual([mine[0].passive, mine[0].outcome, mine[0].targetId], ['carapace', 'blocked', 1]);
    assert.ok(Math.abs(mine[0].time - first.time) < 1e-9);
    assert.equal(second.targetId, 0); assert.notEqual(second.outcome, 'blocked', `seed ${seed}: the shell broke`);
    checked++;
  }
  assert.equal(checked, 40);
});

test('payback stuns the attacker 1.5 s after a targeted hit, never after an area skill', () => {
  let stunned = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = race(7, seed, { skills: skillsOf(7, { 1: 'torpedo' }), traits: traitsOf(7, { 0: 'payback' }),
      casts: [null, 10, null, null, null, null, null], targets: [null, 0, null, null, null, null, null] });
    const [hit] = skillEvents(r, 1, 'torpedo'), mine = passives(r, 0);
    assert.equal(hit.targetId, 0);
    assert.equal(mine.length, 1, `seed ${seed}`);
    assert.equal(mine[0].targetId, 1);
    assert.ok(['stunned', 'immune'].includes(mine[0].outcome));
    if (mine[0].outcome === 'stunned') { assert.equal(r.sample(mine[0].time + 0.5).find(s => s.id === 1).stunned, true, `seed ${seed}`); stunned++; }
    const area = race(7, seed, { skills: skillsOf(7, { 1: 'wave' }), traits: traitsOf(7, { 0: 'payback' }),
      casts: [null, 10, null, null, null, null, null], targets: [null, 0, null, null, null, null, null] });
    assert.equal(passives(area, 0).length, 0, `seed ${seed}: wave is not targeted`);
  }
  assert.ok(stunned > 30, `${stunned}`);
});

test('charm turns the first bad river hazard into a gust that passes one', () => {
  let found = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = V21.createRace(names(7), D, seed, { ...V21.deal(7, seed), skills: skillsOf(7, {}), traits: traitsOf(7, { 0: 'charm' }) });
    const saved = r.events.filter(e => e.type === 'hazard' && e.actorId === 0 && e.guard === 'charm'), mine = passives(r, 0);
    assert.ok(saved.length <= 1);
    if (!saved.length) continue;
    assert.equal(mine.length, 1);
    assert.equal(mine[0].passive, 'charm');
    assert.ok(Math.abs(mine[0].time - saved[0].time) < 1e-9);
    assert.ok(['pass', 'hop'].includes(mine[0].outcome));
    found++;
  }
  assert.ok(found >= 5, `${found}`);
});

test('charm turns the first lane hit into a gust that passes one', () => {
  let found = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const r = race(7, seed, { skills: skillsOf(7, {}), traits: traitsOf(7, { 0: 'charm' }) }), [mine] = passives(r, 0);
    if (!mine) continue;
    const lane = r.events.find(e => e.type === 'obstacle' && e.actorId === 0 && !e.rune && Math.abs(e.time - mine.time) < 1e-9);
    if (!lane) continue;
    assert.equal(lane.outcome, 'lucky', `seed ${seed}`);
    assert.ok(!r.events.some(e => e.type === 'obstacle' && e.actorId === 0 && !e.rune && e.time < mine.time && e.time >= D * 0.12 && e.outcome === 'hit'), 'no earlier hit in the window');
    found++;
  }
  assert.ok(found >= 10, `${found}`);
});

test('recharge passes one right after its owner\'s skill, never in a no-skill round', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = race(7, seed, { skills: skillsOf(7, {}), traits: traitsOf(7, { 0: 'recharge' }), casts: [10, null, null, null, null, null, null] });
    const [cast] = skillEvents(r, 0, 'wings'), mine = passives(r, 0);
    assert.equal(mine.length, 1, `seed ${seed}`);
    assert.ok(mine[0].time >= cast.time - 1e-9 && mine[0].time <= cast.time + HZ + 1e-9);
    assert.equal(passives(race(7, seed, { rule: 'noskill', traits: traitsOf(7, { 0: 'recharge' }) }), 0).length, 0);
  }
});

test('dodger passes one on the first real dodge only', () => {
  let found = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const base = { skills: skillsOf(7, {}), traits: traitsOf(7, { 0: 'dodger' }) };
    const first = race(7, seed, base).events.find(e => e.type === 'obstacle' && e.actorId === 0 && !e.rune && e.time >= D * 0.12 + 2);
    if (!first) continue;
    const dodges = [[[Math.round((first.time - 2) * 100) / 100, first.key]], null, null, null, null, null, null];
    const r = race(7, seed, { ...base, dodges }), met = r.events.find(e => e.type === 'obstacle' && e.actorId === 0 && e.line === first.line && !e.rune);
    if (met?.outcome !== 'dodged') continue;
    const mine = passives(r, 0);
    assert.equal(mine.length, 1, `seed ${seed}`);
    assert.ok(Math.abs(mine[0].time - met.time) < 1e-9);
    const loose = race(7, seed, { ...base, pilots: [false, true, true, true, true, true, true] });
    assert.ok(!passives(loose, 0).length || loose.events.some(e => e.type === 'obstacle' && e.actorId === 0 && e.outcome === 'dodged'), 'luck never counts');
    found++;
  }
  assert.ok(found >= 15, `${found}`);
});

test('noskill rounds never fire carapace, payback or recharge', () => {
  const traits = ['carapace', 'payback', 'recharge', 'carapace', 'payback', 'recharge', 'burst'];
  for (let seed = 1; seed <= 200; seed++) assert.deepEqual(passives(race(7, seed, { rule: 'noskill', traits })).map(e => e.passive).filter(p => p !== 'burst'), [], `seed ${seed}`);
});

// ~3 minutes, so only on demand (BENCH=1): chaos-v21 is released and frozen, its 20,000-race bench is in the README.
test('chaos-v21 passives are balanced: each wins 0.7–1.3 × 1/7', { skip: !process.env.BENCH && 'set BENCH=1 to run' }, () => {
  const table = require('./bench-passives-v21.cjs').simulate(1500), text = Object.entries(table).map(([id, x]) => `${id} ${x.share.toFixed(2)}`).join(', ');
  for (const x of Object.values(table)) assert.ok(x.share >= 0.7 && x.share <= 1.3, text);
});
