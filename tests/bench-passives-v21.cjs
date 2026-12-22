'use strict';
// chaos-v21 passive balance bench (not part of the suite: `node tests/bench-passives-v21.cjs 20000`; another engine with
// `BENCH_ENGINE=v22`).
// Room races, 7 ducks × 55 s, every duck steered; each owner's skill goes off at the engine's own cast time; each lane
// thing is pressed right with p = 0.6 (a pre-pass race lists the meets; a press that no longer lines up just misses).
const E = require('../dist/chaos-engine-v2.js');
const V21 = E[process.env.BENCH_ENGINE || 'v21'], N = 7, D = 55, RIGHT = 0.6;
const names = Array.from({ length: N }, (_, i) => `V${i}`);
// ponytail: mulberry32, the engine's randomFor is internal.
const rng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const room = seed => ({ ...V21.deal(N, seed * 7919 + 1), casts: Array(N).fill(null), pilots: Array(N).fill(true),
  dodges: Array(N).fill(null), plays: Array(N).fill(null), riddles: Array(N).fill(null) });

function playRace(seed) {
  const lineup = room(seed), pre = V21.createRace(names, D, seed, lineup), coin = rng(seed ^ 0x42454e43), dodges = Array(N).fill(null);
  for (const e of pre.events) if (e.type === 'obstacle' && coin() < RIGHT && e.time >= 2) (dodges[e.actorId] ??= []).push([Math.round((e.time - 2) * 100) / 100, e.key]);
  return V21.createRace(names, D, seed, { ...lineup, dodges });
}

// Win share per passive (wins / held × N; 1 = fair), with fired = how often it went off.
function simulate(races, from = 1) {
  const held = {}, wins = {}, fired = {};
  for (let seed = from; seed < from + races; seed++) {
    const r = playRace(seed);
    for (const x of r.results) { held[x.trait.id] = (held[x.trait.id] || 0) + 1; if (x.rank === 1) wins[x.trait.id] = (wins[x.trait.id] || 0) + 1; }
    for (const e of r.events) if (e.type === 'passive') fired[e.passive] = (fired[e.passive] || 0) + 1;
  }
  return Object.fromEntries(V21.traits.map(({ id }) => {
    const p = (wins[id] || 0) / held[id];
    return [id, { share: p * N, err: 2 * Math.sqrt(p * (1 - p) / held[id]) * N, fired: (fired[id] || 0) / held[id] }];
  }));
}

module.exports = { simulate };
if (require.main === module) {
  const races = +process.argv[2] || 20000, t = Date.now(), table = simulate(races);
  for (const [id, x] of Object.entries(table)) console.log(`${id.padEnd(10)} ${x.share.toFixed(3)} ± ${x.err.toFixed(3)}  fired ${(x.fired * 100).toFixed(0)}%`);
  console.log(`${races} races, ${((Date.now() - t) / 1000).toFixed(0)} s`);
}
