'use strict';
// Lane things drawn by lane-art.js: the height of the drawing always matches the key (low things to jump over, high
// things to dive under, things landing ahead to brake for, things rising behind to dash from), and each key's pool is
// drawn from.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Art = require('../dist/lane-art.js');
const { v6 } = require('../dist/chaos-engine-v2.js');

const TIER = { up: 'low', down: 'high', left: 'ahead', right: 'behind' };
const inPool = (key, look) => Art.pools[key].some(p => p.look === look);

test('every obstacle is drawn at the height of its key, from its pool; runes keep their own look', () => {
  for (const kind of v6.obstacles) {
    const seen = new Set();
    for (let pick = 0; pick < 40; pick++) {
      const thing = Art.look(kind, pick);
      if (kind.rune) { assert.equal(thing.look, kind.rune === 'speed' ? 'spark' : 'pearl'); continue; }
      assert.equal(thing.tier, TIER[kind.key], `${kind.id} ${pick}`);
      assert.ok(inPool(kind.key, thing.look));
      assert.ok(thing.name && thing.said && thing.icon && thing.chips, `${thing.look} has a name, a spoken name, an icon, a chip colour`);
      assert.deepEqual(Art.look(kind, pick), thing, 'the same pick draws the same thing');
      seen.add(thing.look);
    }
    if (!kind.rune) assert.equal(seen.size, Art.pools[kind.key].length, `${kind.id}: every drawing of its pool shows up`);
  }
});

test('all four keys have a pool; every look in it has a drawing, a name, an icon, a spoken name and a chip colour', () => {
  assert.deepEqual(Object.keys(Art.pools).sort(), ['down', 'left', 'right', 'up']);
  // Old looks keep their place (a race's pick draws the same old thing), new ones come after.
  assert.deepEqual(Art.pools.up.map(p => p.look), ['rock', 'log', 'hyacinth', 'turtle', 'barrel', 'float', 'sandal', 'basket']);
  assert.deepEqual(Art.pools.down.map(p => p.look), ['gull', 'kingfisher', 'branch', 'hat', 'laundry', 'paperkite', 'monkeybridge']);
  assert.deepEqual(Art.pools.left.map(p => p.look), ['coconut', 'ferry', 'castnet', 'leapfish']);
  assert.deepEqual(Art.pools.right.map(p => p.look), ['whirlpool', 'croc', 'chasewave', 'dragnet']);
  for (const [key, pool] of Object.entries(Art.pools)) for (const p of pool) {
    assert.ok(Art.looks.includes(p.look), `${key}/${p.look} has a drawing`);
    for (const field of ['name', 'icon', 'said']) assert.ok(typeof p[field] === 'string' && p[field].length, `${p.look}.${field}`);
    assert.match(p.chips, /^#[0-9a-f]{6}$/i, `${p.look}.chips`);
  }
});

test('look() gives each key its tier and walks its whole pool', () => {
  for (const [key, tier] of Object.entries(TIER)) {
    const kind = { id: `test-${key}`, key }, pool = Art.pools[key];
    for (let pick = 0; pick < pool.length * 2; pick++) {
      const thing = Art.look(kind, pick);
      assert.equal(thing.tier, tier, `${key} ${pick}`);
      assert.equal(thing.look, pool[pick % pool.length].look);
    }
    assert.equal(Art.look(kind, -1).look, pool[1 % pool.length].look, 'a negative pick still lands in the pool');
  }
});

test('each drawing is an SVG; high things and the floating rune cast a shadow, brake things a landing ring, dash things a swirl, the pearl a ring on the water', () => {
  for (const look of Art.looks) {
    const html = Art.html(look);
    assert.match(html, /<svg class="thing-art"/);
    assert.equal(html.includes('thing-shadow'), inPool('down', look) || look === 'spark', look);
    assert.equal(html.includes('thing-landing'), inPool('left', look), look);
    assert.equal(html.includes('thing-swirl'), inPool('right', look), look);
    assert.equal(html.includes('thing-surface'), look === 'pearl', look);
  }
  for (const look of Art.looks) for (const [, id] of Art.html(look).matchAll(/url\(#([\w-]+)\)/g)) assert.ok(Art.defs.includes(`id="${id}"`), `${look} uses #${id}`);
});
