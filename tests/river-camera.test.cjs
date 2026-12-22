'use strict';
// Long river: where the camera looks (own duck at 40% of the view, the leader at 62%) and how it eases there.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../dist/river-camera.js');

test('the camera frames the own duck at 40%, the leader at 62%, inside the world', () => {
  assert.equal(C.target({ ownX: 1000, leadX: 1500, sprint: false, view: 800, world: 2080 }), 680);
  assert.equal(C.target({ ownX: 1000, leadX: 1500, sprint: true, view: 800, world: 2080 }), 1004);
  assert.equal(C.target({ ownX: undefined, leadX: 1500, sprint: false, view: 800, world: 2080 }), 1004, 'no own duck: the leader');
  assert.equal(C.target({ ownX: 50, leadX: 60, sprint: false, view: 800, world: 2080 }), 0);
  assert.equal(C.target({ ownX: 2050, leadX: 2060, sprint: true, view: 800, world: 2080 }), 1280);
  assert.equal(C.target({ ownX: 10, leadX: 10, sprint: false, view: 0, world: 0 }), 0);
  assert.equal(C.target({ ownX: NaN, leadX: NaN, sprint: false, view: 800, world: 2080 }), 0);
});

test('the camera eases toward its goal, holds still with no time, never overshoots', () => {
  assert.equal(C.ease(0, 100, 0), 0);
  assert.equal(C.ease(0, 100, -1), 0);
  assert.ok(Math.abs(C.ease(0, 100, .05) - 100 * (1 - Math.exp(-.12))) < 1e-9);
  assert.equal(C.ease(0, 100, 5), C.ease(0, 100, .1), 'a long frame is capped');
  assert.ok(C.ease(0, 100, .1) < 100);
});

test('enough painted tiles cover the world', () => {
  assert.equal(C.tiles(2080, 1240), 3);
  assert.equal(C.tiles(2080, 0), 0);
  assert.equal(C.tiles(NaN, 1240), 0);
  assert.equal(C.LENGTH, 2.6);
});
