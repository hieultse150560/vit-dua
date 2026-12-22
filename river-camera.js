(function (root) {
  'use strict';
  // Long river (display only): the world is LENGTH views wide. A player page keeps its own duck at OWN of the view; the
  // host page, and every page from the sprint, keeps the leader at LEAD so all watch the finish.
  const LENGTH = 2.6, OWN = .4, LEAD = .62, RATE = 2.4, MAX_DT = .1;
  const finite = (...xs) => xs.every(Number.isFinite);
  // Where the camera wants its left edge, in world px, clamped to the world. Unknown sizes keep it at the start.
  function target({ ownX, leadX, sprint, view, world }) {
    const lead = sprint || !Number.isFinite(ownX), x = lead ? leadX : ownX;
    if (!finite(x, view, world)) return 0;
    return Math.max(0, Math.min(Math.max(0, world - view), x - view * (lead ? LEAD : OWN)));
  }
  // Calm, frame-rate independent easing; no time passed (paused), no move.
  const ease = (cam, goal, dt) => dt > 0 ? cam + (goal - cam) * (1 - Math.exp(-RATE * Math.min(dt, MAX_DT))) : cam;
  // Painted tiles needed to cover the world (one spare for the 1px overlaps).
  const tiles = (worldWidth, tileWidth) => tileWidth > 0 && Number.isFinite(worldWidth) ? Math.ceil(worldWidth / tileWidth) + 1 : 0;
  const api = Object.freeze({ LENGTH, OWN, LEAD, target, ease, tiles });
  root.DuckRiverCamera = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
