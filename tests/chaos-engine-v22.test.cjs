'use strict';
// chaos-v22: chaos-v21 with the passive fixes from its final review (user 2026-12-22: "sửa luôn cho a"). Same 10
// passives, skills and kì ngộ; only when a passive fires, and what its label says, change.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const E = require('../dist/chaos-engine-v2.js');
const V21 = E.v21, V22 = E.v22;
const names = count => Array.from({ length: count }, (_, i) => `V${i}`);
const D = 55;
const room = (V, n, seed, extra = {}) => ({ ...V.deal(n, seed), casts: Array(n).fill(null), pilots: Array(n).fill(true),
  dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null), ...extra });
const race = (V, n, seed, extra) => V.createRace(names(n), D, seed, room(V, n, seed, extra));
const passives = (r, id) => r.events.filter(e => e.type === 'passive' && (id === undefined || e.actorId === id));
const all = (n, id) => Array(n).fill(id);

test('chaos-v22 keeps chaos-v21\'s passives, skills, tuning and kì ngộ (a lineup dealt by v21 still races)', () => {
  assert.equal(V22.version, 'chaos-v22');
  assert.equal(V22.traits, V21.traits);
  assert.equal(V22.tuning, V21.tuning);
  assert.equal(V22.kiNgo, V21.kiNgo);
  assert.deepEqual(V22.skills.map(s => s.id), V21.skills.map(s => s.id));
});

test('chaos-v21 races are untouched', () => {
  const out = [], push = r => out.push({ events: r.events, results: r.results });
  for (let seed = 1; seed <= 60; seed++) push(race(V21, 7, seed));
  for (let seed = 1; seed <= 20; seed++) push(race(V21, 7, seed, { rule: 'tuthuc' }));
  const skills = ['pirate', 'copycat', 'pickpocket', 'torpedo', 'kraken', 'coffee', 'bees'], traits = ['payback', 'carapace', 'charm', 'turtle', 'slingshot', 'burst', 'coin'];
  for (let seed = 1; seed <= 30; seed++) push(race(V21, 7, seed, { skills, traits, casts: [12, 14, 16, 18, 20, 22, 24] }));
  for (let seed = 1; seed <= 5; seed++) push(race(V21, 40, seed));
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(out)).digest('hex'), 'd83fc266752e2c09c5ec7a95fa19954b84d11177d7e40a515547771888767b97');
});

// 🪃 "nhắm thẳng vào mình": a broadside, or a copied or stolen area skill, is not aimed at one duck.
test('payback never answers a pirate broadside, nor a wave copied by the copycat', () => {
  const casts = [10, 13, 16, 19, 22, 25, 28];
  let v21Pirate = 0, v21Copy = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const pirate = { skills: all(7, 'pirate'), traits: all(7, 'payback'), casts };
    assert.equal(passives(race(V22, 7, seed, pirate)).length, 0, `pirate, seed ${seed}`);
    v21Pirate += passives(race(V21, 7, seed, pirate)).length;
    const copy = { skills: ['wave', 'copycat', 'wings', 'wings', 'wings', 'wings', 'wings'], traits: all(7, 'payback'), casts: [10, 12, null, null, null, null, null] };
    assert.equal(passives(race(V22, 7, seed, copy)).filter(e => e.targetId === 1).length, 0, `copycat, seed ${seed}`);
    v21Copy += passives(race(V21, 7, seed, copy)).filter(e => e.targetId === 1).length;
  }
  assert.ok(v21Pirate > 0 && v21Copy > 0, `the cases this test covers did fire in chaos-v21 (${v21Pirate}, ${v21Copy})`);
});

test('payback still answers a torpedo aimed at its duck', () => {
  let stunned = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const r = race(V22, 7, seed, { skills: ['wings', 'torpedo', 'wings', 'wings', 'wings', 'wings', 'wings'], traits: ['payback', ...all(6, 'burst')],
      casts: [null, 10, null, null, null, null, null], targets: [null, 0, null, null, null, null, null] });
    const [mine] = passives(r, 0);
    assert.equal(mine?.targetId, 1, `seed ${seed}`);
    if (mine.outcome === 'stunned') stunned++;
  }
  assert.ok(stunned > 20, `${stunned}`);
});

// A duck lost in the fairy realm (Từ Thức) cannot move, so its passive waits instead of going off for nothing. Từ Thức
// brings it back after 3/4 of the race, when the window has closed: in practice the passive is simply never spent.
test('a duck away in the fairy realm spends no passive while it is away', () => {
  let found = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const r = race(V22, 7, seed, { rule: 'tuthuc', traits: all(7, 'burst') }), at = D * 0.6;
    if (!(r.awayAt <= at && r.backAt > at)) continue;
    const away = r.sample(at).find(s => s.away).id;
    assert.deepEqual(passives(r, away).filter(e => e.time >= r.awayAt - 1e-9), [], `seed ${seed}`);
    found++;
  }
  assert.ok(found > 20, `${found}`);
});

test('no passive is spent doing nothing in the fairy realm', () => {
  const traits = ['turtle', 'slingshot', 'burst', 'nap', 'coin', 'turtle', 'slingshot'];
  for (let seed = 1; seed <= 200; seed++) {
    const r = race(V22, 7, seed, { rule: 'tuthuc', traits });
    for (const e of passives(r)) assert.ok(e.outcome !== 'none' || e.passive === 'coin' && !e.heads && e.ranksBefore[e.actorId] === 7, `seed ${seed}: ${e.passive} at ${e.time}`);
  }
});

// 🐚 and 🍀 are kept for a hit that could hurt: a duck on coffee shrugs a stun off by itself.
test('carapace keeps its shell while its duck is immune, and blocks the next hit instead', () => {
  let blocked = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const r = race(V22, 7, seed, { skills: ['coffee', 'torpedo', 'torpedo', 'wings', 'wings', 'wings', 'wings'], traits: ['carapace', ...all(6, 'burst')],
      casts: [9, 10, 20, null, null, null, null], targets: [null, 0, 0, null, null, null, null] });
    const torp = id => r.events.find(e => e.type === 'skill' && e.skill === 'torpedo' && e.actorId === id), mine = passives(r, 0);
    assert.equal(torp(1).outcome, 'immune', `seed ${seed}`);
    assert.ok(mine.every(e => e.time > 13), `seed ${seed}: kept through the coffee`);
    // At 20 s the duck may be immune again (a lane thing just hit it): then the shell waits once more.
    if (torp(2).outcome === 'immune') continue;
    assert.equal(torp(2).guard, 'carapace', `seed ${seed}`);
    assert.ok(Math.abs(mine[0].time - torp(2).time) < 1e-9);
    blocked++;
  }
  assert.ok(blocked >= 10, `${blocked}`);
});

test('charm is not spent on a lane hit while its duck is on coffee', () => {
  let v21Spent = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const extra = { skills: ['coffee', ...all(6, 'wings')], traits: ['charm', ...all(6, 'burst')], casts: [8, null, null, null, null, null, null] };
    const during = r => passives(r, 0).filter(e => e.time >= 8 - 1e-9 && e.time < 12 - 1e-9).length;
    assert.equal(during(race(V22, 7, seed, extra)), 0, `seed ${seed}`);
    v21Spent += during(race(V21, 7, seed, extra));
  }
  assert.ok(v21Spent > 0, 'chaos-v21 did spend it then');
});

// The pop and the banner say what happened: a leader's hop is no "pass", a last duck's tails no "drop", a stun that
// could not land no "payback".
test('a passive label follows its outcome', () => {
  const seen = { hop: 0, none: 0 };
  for (let seed = 1; seed <= 300; seed++) {
    for (const e of passives(race(V22, 7, seed))) {
      if (e.outcome === 'hop') { seen.hop++; assert.doesNotMatch(e.label, /VƯỢT \d/, e.label); assert.match(e.label, /BỎ XA!$/); }
      if (e.outcome === 'none') { seen.none++; assert.doesNotMatch(e.label, /(VƯỢT|TỤT) \d/, e.label); }
      if (e.outcome === 'pass') assert.doesNotMatch(e.label, /BỎ XA|HỤT/, e.label);
    }
  }
  assert.ok(seen.hop > 0 && seen.none > 0, JSON.stringify(seen));
});

// 🪃 cuts through stun immunity; only coffee or the fairy realm keep the attacker out of reach. A duck lost there can
// still cast; the payback then misses, and says so.
test('payback on an attacker lost in the fairy realm misses, and says so', () => {
  let found = 0;
  for (let seed = 1; seed <= 300 && found < 3; seed++) {
    const probe = race(V22, 7, seed, { rule: 'tuthuc' });
    if (!(probe.backAt - probe.awayAt > 1.5)) continue;
    const at = Math.round((probe.awayAt + 0.5) * 20) / 20;
    for (let duck = 0; duck < 7; duck++) {
      const casts = Array(7).fill(null), targets = Array(7).fill(null);
      casts[duck] = at; targets[duck] = (duck + 1) % 7;
      const r = race(V22, 7, seed, { rule: 'tuthuc', skills: all(7, 'torpedo'), traits: all(7, 'payback'), casts, targets });
      if (!r.sample(at).find(s => s.id === duck)?.away) continue;
      const back = passives(r).find(e => e.targetId === duck && Math.abs(e.time - at) < 0.06);
      if (!back) continue;
      assert.equal(back.outcome, 'immune', `seed ${seed}`);
      assert.match(back.label, /HỤT/, back.label);
      found++;
      break;
    }
  }
  assert.ok(found > 0, 'found an attacker in the fairy realm');
});

// ---------- final review of chaos-v22 ----------
// 🐚/🍀 are kept only for a hit that could do nothing but stun or slow; a hit that moves the duck is still blocked.
test('carapace still blocks a hit that moves its duck while it is on coffee', () => {
  for (const skill of ['hook', 'flip']) {
    let blocked = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = race(V22, 7, seed, { skills: ['coffee', skill, ...all(5, 'wings')], traits: ['carapace', ...all(6, 'burst')],
        casts: [9, 10, null, null, null, null, null], targets: [null, 0, null, null, null, null, null] });
      const hit = r.events.find(e => e.type === 'skill' && e.skill === skill && e.actorId === 1);
      if (hit.guard === 'carapace') blocked++;
    }
    assert.ok(blocked >= 15, `${skill}: ${blocked}/20`);
  }
});

test('a turtle can still fire while the duck lost in the fairy realm sinks to last', () => {
  let behind = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const r = race(V22, 7, seed, { rule: 'tuthuc', traits: all(7, 'turtle') }), lost = r.sample(r.awayAt + 0.1).find(s => s.away)?.id;
    for (const e of passives(r)) if (e.time > r.awayAt && e.ranksBefore[lost] === 7) behind++; // it fired with the lost duck last behind it
  }
  assert.ok(behind > 10, `${behind}`);
});

test('a "VƯỢT n" label counts the ducks it really passed', () => {
  let checked = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = race(V22, 7, seed);
    for (const e of passives(r).filter(x => x.outcome === 'pass')) {
      const n = e.label.match(/VƯỢT (\d+)!$/)?.[1];
      if (!n || r.events.some(x => x !== e && Math.abs(x.time - e.time) < 1e-9)) continue; // alone on its tick: the sample shows its own move only
      const after = [...r.sample(e.time)].sort((a, b) => b.progress - a.progress).findIndex(s => s.id === e.actorId) + 1;
      assert.equal(e.ranksBefore[e.actorId] - after, +n, `seed ${seed}: ${e.label}`);
      checked++;
    }
  }
  assert.ok(checked > 200, `${checked}`);
});

test('charm is not spent on a speed pad of the reverse round', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const r = race(V22, 7, seed, { rule: 'reverse', skills: all(7, 'wings'), traits: all(7, 'charm') });
    for (const e of passives(r)) {
      const lane = r.events.find(x => x.type === 'obstacle' && x.actorId === e.actorId && Math.abs(x.time - e.time) < 1e-9);
      assert.ok(!lane || lane.outcome !== 'lucky' || lane.trap !== undefined, `seed ${seed}: a pad is no harm`);
    }
  }
});
