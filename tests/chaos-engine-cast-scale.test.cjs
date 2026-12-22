'use strict';
// A race room's display scale (castScale) caches each input prefix's finish distance under a key grown one input at a
// time. A page fills that cache in whatever order its inputs arrive; a page that just opened fills it cold. Both must
// show the same river at every moment, so no key may leave out something a partial race reads (a page drops a pending
// key the host refused, so one place in a duck's list can hold another key later).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const FILE = path.resolve(__dirname, '../dist/chaos-engine-v2.js');
const warm = require(FILE);
const fresh = () => { delete require.cache[FILE]; const engine = require(FILE); delete require.cache[FILE]; return engine; };
const D = 65, names = n => Array.from({ length: n }, (_, i) => `V${i}`);
const view = race => JSON.stringify({ results: race.results, river: Array.from({ length: D * 2 + 1 }, (_, i) => race.sample(i / 2).map(r => [r.id, r.progress, r.currentRank])) });

for (const [ver, rule] of [['v15'], ['v15', 'toad'], ['v15', 'games'], ['v18', 'ogre'], ['v18', 'tuthuc'], ['v18', 'sides'], ['v19', 'jar']]) test(`a page whose cache grew input by input shows the same river as a fresh page (${ver}${rule ? `, ${rule}` : ''})`, () => {
  let s = 20261214 + (rule ? rule.length : 0); const rnd = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 2 ** 32; };
  const pick = list => list[Math.floor(rnd() * list.length)], n = 5, seed = 4242, V = warm[ver];
  let lineup = { ...V.deal(n, seed), ...(rule ? { rule } : {}), casts: Array(n).fill(null), pilots: Array(n).fill(true), dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null) };
  let t = 2, inputs = 0, checks = 0;
  while (t < D - 3) {
    t += rnd() * .8; const id = Math.floor(rnd() * n), r = rnd(), at = Math.round((rnd() < .15 ? Math.max(.5, t - rnd() * 1.5) : t) * 100) / 100; // now and then a late one
    const set = (key, value) => ({ ...lineup, [key]: lineup[key].map((x, i) => i === id ? value : x) });
    const keys = lineup.dodges[id] || [], drop = Math.floor(rnd() * keys.length);
    // a pending key the host refused: the page drops it and the duck's later keys move up a place
    const next = r < .08 && keys.length > 1 ? set('dodges', keys.filter((_, j) => j !== drop))
      : r < .7 ? set('dodges', [...keys, [at, pick(['up', 'down', 'left', 'right'])]])
      : r < .8 && lineup.casts[id] === null ? { ...set('casts', at), targets: (lineup.targets || Array(n).fill(null)).map((x, i) => i === id ? pick([0, 1, 2, 3, 4].filter(j => j !== id)) : x) }
      : r < .9 ? set('plays', [...(lineup.plays[id] || []), [at, Math.floor(rnd() * 3), Math.floor(rnd() * 1001)]])
      : set('riddles', [...(lineup.riddles[id] || []), [at, Math.floor(rnd() * 3)]]);
    let race; try { race = V.createRace(names(n), D, seed, next); } catch { continue; } // an input the race refuses never joins
    lineup = next; inputs++;
    if (inputs % 10) continue;
    assert.equal(view(race), view(fresh()[ver].createRace(names(n), D, seed, lineup)), `after ${inputs} inputs`); checks++;
  }
  assert.ok(checks >= 5, `compared ${checks} times over ${inputs} inputs`);
});

test('a play replaced in place (same duck, same place in its list) re-runs the partial races that hold it', () => {
  // A page's pending play, refused by the host, gives way to another one: the same key name must not bring back the
  // finish of the old one.
  const n = 4, seed = 4242, V = warm.v15, base = { ...V.deal(n, seed), rule: 'games', casts: Array(n).fill(null), pilots: Array(n).fill(true), dodges: Array(n).fill(null), plays: Array(n).fill(null), riddles: Array(n).fill(null) };
  const quiz = V.createRace(names(n), D, seed, base).quizzes.find(q => q.vs === undefined), later = quiz.at + 12; // a key after its slot keeps the play's prefix in the middle
  const withPlay = play => ({ ...base, plays: base.plays.map((x, i) => (i === quiz.duck ? [play] : x)), dodges: base.dodges.map((x, i) => (i === (quiz.duck + 1) % n ? [[later, 'up']] : x)) });
  const good = withPlay([quiz.at + 2, 2, 1000]), bad = withPlay([quiz.at + 2, 0, 0]);
  assert.notEqual(view(fresh().v15.createRace(names(n), D, seed, good)), view(fresh().v15.createRace(names(n), D, seed, bad)), 'the two plays race apart');
  V.createRace(names(n), D, seed, good);
  assert.equal(view(V.createRace(names(n), D, seed, bad)), view(fresh().v15.createRace(names(n), D, seed, bad)));
});
