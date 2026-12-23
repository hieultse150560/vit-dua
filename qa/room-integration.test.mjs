import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadGame, playMiniGame, sizeRiver } from './harness.mjs';

// Two pages talk through Node's BroadcastChannel, the same transport room.js uses between tabs.
const KEY = 'vit-dua-seasons-v3';
// unref(): an open channel must not keep the test process alive.
class Channel extends globalThis.BroadcastChannel { constructor(name) { super(name); this.unref(); } }
const withChannel = { beforeScripts(window) { window.BroadcastChannel = Channel; } };
const settle = () => new Promise(resolve => setTimeout(resolve, 30)); // real time: channel messages hop the event loop
const state = game => JSON.parse(game.storage()[KEY]);
const current = game => { const store = state(game); return store.sessions.find(entry => entry.session.id === store.currentId); };
const submit = (game, id) => game.$(id).dispatchEvent(new game.window.Event('submit', { bubbles: true, cancelable: true }));
const duck = (game, id) => game.window.document.querySelector(`#duck-grid [data-duck-id="${id}"]`);
// Every duck deals the heat-seeking missile: an active skill that aims, so the cast tests never depend on the deal.
const engine = readFileSync(new URL('../dist/chaos-engine-v2.js', import.meta.url), 'utf8');
const missileDeal = 'return dealLineup(V23_RULES, count, seed);';
if (!engine.includes(missileDeal)) throw Error('the engine changed: update missileDeal');
const dealing = skill => ({ ...withChannel, scripts: { 'chaos-engine-v2.js': engine.replace(missileDeal, `return { ...dealLineup(V23_RULES, count, seed), skills: Array(count).fill('${skill}') };`) } });
const missiles = dealing('missile');
const key = (game, code, name = code) => game.window.document.body.dispatchEvent(new game.window.KeyboardEvent('keydown', { code, key: name, bubbles: true }));
const order = game => [...game.window.document.querySelectorAll('#result-content tbody tr')].map(r => r.children[1].textContent);
// A random duck for whoever's turn it is (none once all are in: the last duck is dealt on its own).
const pickRandom = game => { if (!game.$('random-picks').disabled) game.click('random-picks'); };
async function sync(host, viewer, ms = 200) { host.advance(ms, 50); viewer?.advance(ms, 50); await settle(); host.advance(50, 50); viewer?.advance(50, 50); await settle(); }

test('a race room: each player picks on their own turn from their own page and watches the race there', async () => {
  const host = loadGame({}, withChannel); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    assert.equal(host.$('room-dialog').open, true, 'a new day opens the room with everyone\'s link');
    const code = host.storage()['vit-dua-room'];
    assert.match(code, /^[A-Z0-9]{6}$/);
    assert.match(host.$('room-open').textContent, new RegExp(code));
    assert.ok(host.$('room-content').textContent.includes(`phong=${code}&ten=An`), 'the host lists a link per player');
    host.click('room-close');
    assert.equal(host.$('skills-dialog').open, true, 'then the skill table'); host.click('skills-close');

    viewer = loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=an` });
    await sync(host, viewer);
    assert.ok(viewer.window.document.body.classList.contains('viewer'));
    assert.match(viewer.$('viewer-pill').textContent, /Bạn là An/);
    assert.equal(viewer.$('setup-dialog').open, false, 'a player never sees the tournament setup');

    // Phú picks first (on the host); An cannot jump the queue.
    duck(viewer, 2).click(); await sync(host, viewer);
    assert.deepEqual(current(host).picks, {});
    assert.equal(viewer.$('star-toggle').hidden, true, "nobody can spend another player's star");
    duck(host, 0).click(); await sync(host, viewer);
    assert.match(viewer.$('viewer-pill').textContent, /ĐẾN LƯỢT BẠN/);
    assert.equal(duck(viewer, 1).disabled, false);
    assert.equal(viewer.$('star-toggle').hidden, false, 'on their turn a player can use their own hope star');
    viewer.click('star-toggle'); duck(viewer, 1).click(); await sync(host, viewer);
    assert.deepEqual(current(host).picks, { p0: 0, p1: 1, p2: 2 }, "An's pick reached the host through the queue (and Bình was dealt the last duck)");
    assert.deepEqual(current(host).stars, ['p1'], 'with their star');
    duck(host, 2).click(); await sync(host, viewer);

    host.click('start'); await sync(host, viewer, 100);
    assert.equal(viewer.$('track').hidden, false, "the race plays on the player's page");
    assert.ok(viewer.window.document.querySelector('.racer.mine'), 'their own duck glows');
    for (let i = 0; i < 30; i++) { host.advance(4000, 50); viewer.advance(4000, 50); await settle(); }
    assert.equal(current(host).session.rounds.length, 1, 'the host scored the round');
    assert.equal(current(host).session.rounds[0].entries.find(e => e.playerId === 'p1').star, true, "An's points were doubled");
    assert.equal(viewer.$('result-dialog').open, true, 'the player sees the result');
    assert.equal(viewer.storage()[KEY], undefined, "a player's page never writes the tournament");
    assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

test('with a room open, a player who does not pick within 10 s gets a random duck', async () => {
  const host = loadGame({}, withChannel); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    viewer = loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    host.advance(6000, 100); viewer.advance(6000, 100); await settle(); // both pages share one wall clock
    assert.equal(Object.keys(current(host).picks).length, 0, 'no clock while the host still shares the links');
    assert.equal(host.$('pick-clock').hidden, true);
    host.click('room-close'); host.click('skills-close'); await sync(host, viewer);
    assert.equal(host.$('pick-clock').hidden, false);
    assert.match(viewer.$('pick-clock').textContent, /⏱ (10|9|8)s/, 'the player sees the countdown too');
    host.advance(10200, 100); await settle();
    assert.equal(Object.keys(current(host).picks).length, 1, "Phú's turn ran out: a random duck");
    assert.ok(current(host).picks.p0 !== undefined);
    host.advance(10200, 100); await settle();
    assert.equal(Object.keys(current(host).picks).length, 3, "then An's, and Bình is dealt the last duck");
    assert.equal(host.$('pick-clock').hidden, true, 'no clock for a duck dealt');
    assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

test("a player's page follows the host: a paused race's totals, the next pick round, the day summary", async () => {
  const host = loadGame({}, withChannel); let viewer;
  const pickAll = async () => { for (let i = 0; i < 5 && host.$('start').disabled; i++) pickRandom(host); await sync(host, viewer); };
  const race = async () => { for (let i = 0; i < 30 && !host.$('result-dialog').open; i++) { host.advance(4000, 50); viewer.advance(4000, 50); await settle(); } await sync(host, viewer); };
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);

    await pickAll();
    host.click('start'); await sync(host, viewer);
    for (let i = 0; i < 3; i++) { host.advance(4000, 50); viewer.advance(4000, 50); await settle(); }
    host.click('pause'); await sync(host, viewer); host.click('pause'); await sync(host, viewer); // the pause snapshot reaches the player mid-race
    await race();
    assert.equal(viewer.$('result-dialog').open, true);
    const totals = game => [...game.window.document.querySelectorAll('#result-content tbody tr')].map(r => r.lastElementChild.textContent);
    assert.deepEqual(totals(viewer), totals(host), "the player's totals match the host's after a paused race");
    assert.ok(viewer.$('result-content').querySelector('.race-recap'), 'the player gets the recap too');
    const cheer = game => game.$('result-content').querySelector('.cheer-card')?.textContent;
    assert.equal(cheer(host) ?? cheer(viewer), undefined, 'no poem after a round: it waits for the day summary');

    host.click('result-next'); await sync(host, viewer);
    assert.equal(viewer.$('result-dialog').open, false, "the host's next pick round closes the player's result, so they can pick");

    while (current(host).stage !== 'complete') {
      await pickAll(); host.click('start'); await sync(host, viewer);
      await race(); host.click('result-next'); await sync(host, viewer);
    }
    assert.equal(viewer.$('result-dialog').open, true, 'the player sees the day summary');
    assert.match(viewer.$('result-label').textContent, /TỔNG KẾT NGÀY/);
    assert.match(host.$('result-label').textContent, /TỔNG KẾT NGÀY/);
    assert.ok(cheer(host) && cheer(host) === cheer(viewer), 'host and player get the same poem in the day summary');
    const payers = [...host.$('result-content').querySelectorAll('.final-coffee strong')].map(s => s.textContent.split(' · ')[0]);
    assert.ok(payers.length && payers.every(name => cheer(host).includes(name)), `it names whoever pays: ${payers} / ${cheer(host)}`);
    assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

test('in a room each player casts their own skill from their page, aimed at any rival; the host casts for others; a skill nobody cast casts itself', async () => {
  const host = loadGame({}, missiles); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...missiles, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    const [phuDuck, anDuck] = [0, 1];
    duck(host, phuDuck).click(); await sync(host, viewer);
    duck(viewer, anDuck).click(); await sync(host, viewer);
    pickRandom(host); await sync(host, viewer);
    const binhDuck = current(host).picks.p2;
    assert.equal(binhDuck, 2);

    host.click('slow-fx'); await sync(host, viewer); // the host switches to fast effects
    assert.equal(viewer.$('slow-fx').getAttribute('aria-pressed'), 'false', "players play at the host's effect speed, so their race clocks stay together");
    host.click('start'); await sync(host, viewer);
    assert.deepEqual(current(host).active.lineup.casts, [null, null, null], 'a race started with the room open waits for every cast');
    assert.equal(viewer.$('cast').hidden, false, 'the player sees their skill button');
    assert.equal(viewer.$('cast').disabled, true);
    assert.match(viewer.$('cast').textContent, /mở sau/, 'locked for the first seconds');
    assert.equal(viewer.$('cast-targets').hidden, true, 'no aiming while it is locked');
    assert.match(viewer.$('skill-mode').textContent, /Chủ vịt tự bấm/); assert.match(host.$('skill-mode').textContent, /bấm ô để tung hộ/);

    for (let i = 0; i < 40 && viewer.$('cast').disabled; i++) await sync(host, viewer, 500);
    assert.match(viewer.$('cast').textContent, /TUNG .* → .* còn \d+s/, 'the button names the duck it aims at');
    assert.equal(viewer.$('cast-targets').hidden, false, 'a skill that aims lists the rivals');
    const targets = () => [...viewer.window.document.querySelectorAll('#cast-targets .cast-target')];
    const aimed = () => targets().filter(b => b.getAttribute('aria-checked') === 'true').map(b => Number(b.dataset.duckId));
    assert.equal(targets().length, 2, 'any rival can be aimed at');
    assert.equal(aimed().length, 1);
    assert.match(targets().find(b => b.classList.contains('on')).textContent, /🥇|🥈/, 'the top rival is suggested');
    // An clicks the other rival and Space casts. Since chaos-v11 ←→ are dodge keys: they leave the aim alone.
    const button = targets().find(b => !b.classList.contains('on')), other = Number(button.dataset.duckId);
    button.click(); assert.deepEqual(aimed(), [other]);
    key(viewer, 'ArrowRight'); assert.deepEqual(aimed(), [other], 'an arrow does not move the aim');
    const at = current(host).active.elapsed;
    key(viewer, 'Space', ' '); await sync(host, viewer);
    const cast = current(host).active.lineup.casts[anDuck];
    assert.ok(Number.isFinite(cast) && cast >= at && cast <= at + 5, `An's cast lands ahead of the race clock, within a wind-up and 3 s of the press (the host's saved clock lags up to .5 s, An's page may run ahead) (${cast} vs ${at})`);
    assert.deepEqual(Array.from(current(host).active.lineup.targets[anDuck]), [other], 'aimed where An chose');
    await sync(host, viewer); // the host's snapshot hops back to the player
    assert.match(viewer.$('cast').textContent, /Đang gồng|Đã tung/, "the player's page follows");
    assert.equal(viewer.$('cast-targets').hidden, true);
    assert.equal(viewer.window.document.querySelector(`#skill-reveal [data-duck-id="${anDuck}"]`).dataset.cast, 'charging');

    // The host casts Phú's skill by clicking its chip (Phú plays on the host's screen). Nobody casts Bình's.
    host.click(`#skill-reveal [data-duck-id="${phuDuck}"]`); await sync(host, viewer);
    assert.ok(Number.isFinite(current(host).active.lineup.casts[phuDuck]), "the host cast Phú's skill");
    for (let i = 0; i < 40 && !host.$('result-dialog').open; i++) { host.advance(4000, 50); viewer.advance(4000, 50); await settle(); }
    await sync(host, viewer);

    const replay = current(host).raceReplays.at(-1), skills = replay.lineup.skills;
    assert.equal(replay.lineup.casts[binhDuck], null, "Bình's skill was never cast by hand");
    const race = host.window.DuckChaosEngineV23.createRace(skills.map((_, i) => host.window.DuckArt.name(i)), 55, replay.seed, replay.lineup);
    const fired = id => race.events.filter(e => e.type === 'skill' && e.activation && e.actorId === id);
    assert.ok(Math.abs(fired(anDuck)[0].time - cast) < 0.06, "the replay fires An's skill when An cast it");
    assert.equal(fired(anDuck)[0].targetId, other, 'at the rival An aimed at');
    assert.equal(fired(binhDuck).length, 1, "Bình's skill cast itself after the deadline");
    assert.ok(Math.abs(fired(binhDuck)[0].time - race.castWindow.auto[binhDuck]) < 0.06 && fired(binhDuck)[0].time > 55 * 0.45);
    assert.deepEqual(current(host).session.rounds[0].entries.map(e => e.duckId), Array.from(race.results, r => r.id), 'the replay rebuilds the scored race');
    assert.deepEqual(order(viewer), order(host), 'the player saw the same race');
    assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

test('when nobody casts, every skill casts itself after the deadline, spread out and before the calm finish', async () => {
  const host = loadGame({}, withChannel);
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'A\nB\nC\nD\nE\nF\nG\nH'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    host.click('room-close'); host.click('skills-close');
    for (let i = 0; i < 8; i++) pickRandom(host);
    host.click('start');
    for (let i = 0; i < 40 && !host.$('result-dialog').open; i++) host.advance(4000, 50);
    const replay = current(host).raceReplays.at(-1), skills = replay.lineup.skills;
    assert.ok(replay.lineup.casts.every(c => c === null), 'nobody cast by hand');
    const race = host.window.DuckChaosEngineV23.createRace(skills.map((_, i) => host.window.DuckArt.name(i)), 55, replay.seed, replay.lineup);
    const active = skills.map((s, i) => i).filter(i => !['mirror', 'buoy'].includes(skills[i]));
    const fired = race.events.filter(e => e.type === 'skill' && e.activation && e.scheduled && active.includes(e.actorId));
    const robbed = race.events.filter(e => e.stolen).map(e => e.victimId); // chaos-v9: a pickpocket's victim casts nothing
    assert.deepEqual(Array.from(fired, e => e.actorId).sort(), active.filter(i => !robbed.includes(i)), 'every active skill fired, once');
    const twists = race.events.filter(e => e.scheduled).map(e => e.time);
    // The calm finish: after the casts and the plot twist nothing happens until the line, but for the finale rock (some races).
    assert.ok(race.events.filter(e => e.scheduled && e.time > 55 * 0.85 + 1e-6).every(e => e.finale), 'only the finale rock after the calm starts');
    assert.ok(race.events.some(e => e.scheduled && e.type === 'hazard' && !e.finale && e.time >= 55 * 0.7 - 1e-6 && e.time <= 55 * 0.85 + 1e-6), 'a late plot twist on the river');
    for (const e of fired) {
      assert.ok(e.time >= 55 * 0.47 + 1 - 1e-6, `after its owner's own deadline (${e.time})`);
      assert.ok(e.time <= 55 * 0.85 + 1e-6, `before the calm finish (${e.time})`);
      assert.equal(twists.filter(x => Math.abs(x - e.time) < 0.25).length, 1, `no twist on top of the cast at ${e.time}`);
    }
    assert.deepEqual(host.errors.map(String), []);
  } finally { await host.close(); }
});

test('every page reads its race clock off the room: a tab back from the background lands on the same moment, and all pages score one result', async () => {
  const host = loadGame({}, withChannel); let viewer;
  const same = what => assert.equal(viewer.$('timer').textContent, host.$('timer').textContent, `the same race second on both pages ${what}`);
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=An`, now: host.now() }); // tabs share the wall clock
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer);
    duck(viewer, 1).click(); await sync(host, viewer);
    pickRandom(host); await sync(host, viewer);
    host.click('start'); await sync(host, viewer);
    for (let i = 0; i < 20; i++) { host.advance(500, 50); viewer.advance(500, 50); await settle(); }
    same('on screen');
    // The player's tab sits in the background for 15 s (time passes, no frames), while the host's plays the twists' slow motion.
    for (let i = 0; i < 30; i++) { host.advance(500, 50); viewer.advance(500, 50, false); await settle(); }
    host.advance(50, 50); viewer.advance(50, 50); await settle();
    same('after the player comes back');
    // Then the host's tab.
    for (let i = 0; i < 20; i++) { host.advance(500, 50, false); viewer.advance(500, 50); await settle(); }
    host.advance(50, 50); viewer.advance(50, 50); await settle();
    same('after the host comes back');
    for (let i = 0; i < 80 && !(host.$('result-dialog').open && viewer.$('result-dialog').open); i++) { host.advance(1000, 50); viewer.advance(1000, 50); await settle(); }
    await sync(host, viewer);
    assert.deepEqual(order(viewer), order(host), 'one result on every page');
    assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

test("with the host's tab in the background (its race clock stopped), a player's cast still lands where they pressed and every skill still fires on their page", async () => {
  const host = loadGame({}, missiles); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...missiles, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer);
    duck(viewer, 1).click(); await sync(host, viewer);
    pickRandom(host); await sync(host, viewer);
    host.click('start'); await sync(host, viewer);
    // From here only the player's page runs frames: the browser runs none in a background tab.
    for (let i = 0; i < 40 && viewer.$('cast').disabled; i++) { viewer.advance(500, 50); await settle(); }
    viewer.click('cast'); await settle(); await settle(); viewer.advance(100, 50); // the request hops to the host, its answer hops back
    const cast = current(host).active.lineup.casts[1];
    assert.ok(Number.isFinite(cast) && cast >= 55 * 0.12 + 1 - 1e-9 && cast <= 55 * 0.12 + 5, `placed from the player's own race time (${cast})`);
    assert.match(viewer.$('cast').textContent, /Đang gồng/, "the player's page has it before the wind-up ends");
    let missilesFired = 0; // the race log, read until the result clears it
    for (let i = 0; i < 120 && !viewer.$('result-dialog').open; i++) {
      missilesFired = [...viewer.window.document.querySelectorAll('#event-history > *')].filter(e => e.textContent.includes('🎯')).length;
      viewer.advance(1000, 50); await settle();
    }
    assert.equal(viewer.$('result-dialog').open, true);
    assert.equal(missilesFired, 3, "An's cast and both skills nobody cast all fired on An's page");
    // The host's tab comes back: it plays the rest of the race and scores the same result.
    for (let i = 0; i < 30 && !host.$('result-dialog').open; i++) { host.advance(4000, 50); await settle(); }
    assert.deepEqual(order(viewer), order(host));
    assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

test('a multi-target skill lets its owner pick that many rivals: the top ones are suggested, a click picks or drops one', async () => {
  const bees = dealing('bees'), host = loadGame({}, bees); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình\nChi'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...bees, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer);
    duck(viewer, 1).click(); await sync(host, viewer);
    pickRandom(host); await sync(host, viewer); pickRandom(host); await sync(host, viewer);
    host.click('start'); await sync(host, viewer);
    for (let i = 0; i < 40 && viewer.$('cast').disabled; i++) await sync(host, viewer, 500);
    const targets = () => [...viewer.window.document.querySelectorAll('#cast-targets .cast-target')];
    const aimed = () => targets().filter(b => b.getAttribute('aria-checked') === 'true').map(b => Number(b.dataset.duckId));
    const at = id => targets().find(b => Number(b.dataset.duckId) === id);
    assert.equal(targets().length, 3);
    assert.match(viewer.$('cast-targets').textContent, /Nhắm 2 con/);
    const rankOf = id => { const t = at(id).textContent; return ['🥇', '🥈', '🥉'].indexOf([...t][0]) + 1 || Number(t.match(/#(\d+)/)[1]); };
    const top = aimed().sort((p, q) => rankOf(p) - rankOf(q)); // the buttons sit in lane order; the pick goes by rank
    assert.equal(top.length, 2, 'the bees strike two: the top two rivals are suggested');
    const other = targets().map(b => Number(b.dataset.duckId)).find(id => !top.includes(id));
    at(other).click(); assert.deepEqual(aimed().sort(), [top[0], other].sort(), 'a third pick keeps the leader and drops the other suggestion');
    at(top[0]).click(); assert.deepEqual(aimed().sort(), [top[0], other].sort(), 'always two lit: what is lit is what gets struck');
    at(top[1]).click(); assert.deepEqual(aimed().sort(), [top[0], top[1]].sort(), 'the leader was clicked last, so the older pick drops');
    const name = id => at(id).textContent.replace(/^\S+ /, '');
    assert.ok(viewer.$('cast').textContent.includes(`→ ${name(top[0])}, ${name(top[1])}!`), 'the button names both, leaders first');
    key(viewer, 'Space', ' '); await sync(host, viewer);
    assert.deepEqual(Array.from(current(host).active.lineup.targets[1]), [top[0], top[1]], 'both rivals reach the host, in the order picked');
    assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

test('lane obstacles and runes: in sight from the start; a player steers their own duck with ↑ ↓ ← → from their page; the host gets the key', async () => {
  const host = loadGame({}, withChannel); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer);
    duck(viewer, 1).click(); await sync(host, viewer);
    pickRandom(host); await sync(host, viewer);
    host.click('start'); await sync(host, viewer);
    const lineup = () => current(host).active.lineup, pad = viewer.$('dodge-pad');
    assert.equal(current(host).active.engine, 'chaos-v23');
    assert.deepEqual(lineup().pilots, [false, true, false], 'only the player who picked on their own page steers');
    assert.equal(pad.hidden, false, 'the player gets the pad');
    assert.equal(host.$('dodge-pad').hidden, true, 'the host does not');
    await sync(host, viewer, 150);
    assert.equal(viewer.window.document.querySelectorAll('.obstacle-marker').length, 0, 'nothing in sight at the start: the first things lie 15% down the course');
    for (let i = 0; i < 160 && pad.dataset.state !== 'reveal'; i++) await sync(host, viewer, 150);
    assert.equal(pad.dataset.state, 'reveal', viewer.$('dodge-status').textContent);
    const shown = [...viewer.window.document.querySelectorAll('.obstacle-marker[data-state="shown"]')];
    assert.ok(new Set(shown.map(m => m.parentElement)).size === shown.length, 'one thing per lane at a time');
    const mine = shown.find(m => m.classList.contains('mine'));
    assert.ok(mine, "the player's own next thing is in sight");
    assert.ok(mine.querySelector('svg.thing-art') && mine.textContent.trim() === '', 'drawn as the real thing, not an icon');
    assert.equal(pad.dataset.keys, '4', 'chaos-v11: four keys on the pad');
    const KEYS = ['up', 'down', 'left', 'right'], WORD = { up: 'nhảy ⬆️', down: 'lặn ⬇️', left: 'phanh ⬅️', right: 'lướt ➡️' } /* with the arrow: a thing's name may hold a key word (Cá nhảy vọt is a brake thing) */, ARROW = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
    const wanted = KEYS.find(k => viewer.$('dodge-status').textContent.includes(WORD[k])), name = ARROW[wanted];
    const TIERS = { up: ['low', 'spark'], down: ['high', 'pearl'], left: ['ahead'], right: ['behind'] };
    assert.ok(TIERS[wanted].some(tier => mine.classList.contains(tier)), `its look matches the key (${wanted}: ${mine.className})`);
    assert.ok(host.window.document.querySelectorAll('.obstacle-marker').length > 0, 'the host shows them too');
    for (const m of shown.filter(m => m.classList.contains('behind'))) assert.ok(parseFloat(m.style.getPropertyValue('--chase')) > 0, 'a dash thing rides behind its duck, closing in');
    // A change of mind: the wrong key, then at once the right one, before the host echoes either. The latest counts.
    const wrong = ARROW[KEYS[(KEYS.indexOf(wanted) + 1) % 4]];
    key(viewer, wrong, wrong); viewer.advance(60, 30); key(viewer, name, name); await sync(host, viewer, 50);
    assert.equal(pad.dataset.state, 'pressed', viewer.$('dodge-status').textContent);
    assert.equal(lineup().dodges[1]?.length, 2, 'the host has both keys');
    assert.equal(lineup().dodges[1].at(-1)[1], wanted);
    for (let i = 0; i < 40 && !['pass', 'hit'].includes(pad.dataset.state); i++) await sync(host, viewer, 100);
    assert.equal(pad.dataset.state, 'pass', viewer.$('dodge-status').textContent);
    assert.ok(![...viewer.$('event-history').children].some(li => /chướng ngại|NÉ ĐẸP|RUNE/i.test(li.textContent)), 'lane moments stay out of the race log');
  } finally { await host.close(); await viewer?.close(); }
});

// The commentator takes turns: a line is read to the end, then a short rest, then the next (skills first; a waiting line
// goes stale). Only the opening line may be cut short. Lane moments are read per person: a player's page reads their own
// duck's trips and runes, the host's page none.
test("commentator lines take turns, and each player hears their own duck's lane moments", async () => {
  const host = loadGame({}, withChannel); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer);
    duck(viewer, 1).click(); await sync(host, viewer);
    pickRandom(host); await sync(host, viewer);
    host.click('start'); await sync(host, viewer);
    const heard = { host: [], viewer: [] }, clock = { t: 0 };
    const listen = (game, list) => { const text = game.$('commentary').textContent.replace(/^🎙️\s*/, ''); if (text && text !== list.at(-1)?.text) list.push({ t: clock.t, text }); };
    for (; clock.t < 150000 && !viewer.$('result-dialog').open; clock.t += 250) { await sync(host, viewer, 200); listen(host, heard.host); listen(viewer, heard.viewer); }
    for (const [page, said] of Object.entries(heard)) {
      const inRace = said.slice(said[0]?.text.includes('! Ta ') ? 2 : 1, -2); // past the kì ngộ's mascot (chaos-v12) and the opening line, short of the photo-finish call and the winner's line
      assert.ok(inRace.length >= 3, `${page}: the commentator talks through the race (${said.map(s => s.text).join(' | ')})`);
      for (let i = 1; i < inRace.length; i++) {
        const prev = inRace[i - 1], need = (1 + prev.text.length * 0.065) * 1000 + 1200;
        assert.ok(inRace[i].t - prev.t >= need - 300, `${page}: "${inRace[i].text}" came ${inRace[i].t - prev.t} ms after "${prev.text}" (needs ${Math.round(need)})`);
      }
    }
    // Lines only An's page read are An's own lane moments (the host's page reads none).
    const own = heard.viewer.slice(1, -2).filter(s => !heard.host.some(h => h.text === s.text));
    assert.ok(own.length >= 1 && own.every(s => s.text.includes('An')), `An hears their own duck's lane moments (${own.map(s => s.text).join(' | ')})`);
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

// chaos-v12: every slot holds the game given here instead of the one dealt.
const gameDeal = 'game: deck[k], luck: (quizRng.unit()';
if (!engine.includes(gameDeal)) throw Error('the engine changed: update gameDeal');
const playing = game => ({ ...withChannel, scripts: { 'chaos-engine-v2.js': engine.replace(gameDeal, `game: '${game}', luck: (quizRng.unit()`) } });
// chaos-v12: a duck's first play (lineup.plays[duck]: [time, choice or grade, score] per slot).
const firstPlay = game => current(game).active.lineup.plays?.[1]?.[0];

// chaos-v8: each player gets one quiz on their own page (keys 1–3); the answer goes to the host like a dodge key,
// the host's page (the shared screen) shows the open question and then how it went.
test("a player answers their own quiz from their page; the host gets the answer and shows the outcome", async () => {
  const host = loadGame({}, playing('quiz')); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-23'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...playing('quiz'), url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer);
    duck(viewer, 1).click(); await sync(host, viewer);
    pickRandom(host); await sync(host, viewer);
    host.click('start'); await sync(host, viewer);
    assert.equal(current(host).active.engine, 'chaos-v23');
    const card = () => viewer.$('quiz-card'), board = () => host.$('quiz-board');
    let sawBoard = false;
    for (let i = 0; i < 320 && card()?.hidden !== false; i++) { await sync(host, viewer, 150); if (board()?.hidden === false && /An đang giải đố/.test(board().textContent)) sawBoard = true; }
    assert.equal(card()?.hidden, false, 'the question opens on the player page');
    assert.equal(card().querySelectorAll('.quiz-answer').length, 3);
    assert.match(viewer.$('dodge-status').textContent, /giải đố/, 'the pad says so');
    key(viewer, 'Digit2', '2'); await sync(host, viewer, 100);
    const sent = firstPlay(host);
    assert.ok(Array.isArray(sent) && sent[1] === 1, `the host has the answer (${JSON.stringify(sent)})`);
    assert.ok(card().querySelectorAll('.quiz-answer:disabled').length === 3 && card().querySelector('.quiz-verdict').textContent.length > 0, 'answered: right or wrong at once');
    const answeredAt = current(host).active.elapsed;
    for (let i = 0; i < 80 && card().hidden === false; i++) await sync(host, viewer, 100); // a twist's slow motion may stretch it
    assert.equal(card().hidden, true, `the card closes soon after the answer (answered at ${answeredAt.toFixed(2)} s, now ${current(host).active?.elapsed?.toFixed(2)} s)`);
    assert.ok(current(host).active.elapsed - answeredAt < 2, `well before the slot ends (${(current(host).active.elapsed - answeredAt).toFixed(2)} s)`);
    for (let i = 0; i < 60 && !/An:/.test(board()?.textContent || ''); i++) { await sync(host, viewer, 150); if (/An đang giải đố/.test(board()?.textContent || '')) sawBoard = true; }
    assert.ok(sawBoard, 'the host showed An\'s open question');
    assert.match(board().textContent, /An: (TRẢ LỜI ĐÚNG|TRỜI PHẠT)/, 'then how it went');
    assert.ok(![...viewer.$('event-history').children].some(li => /TRỜI PHẠT|TRẢ LỜI ĐÚNG/.test(li.textContent)), 'quizzes stay out of the race log');
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

// chaos-v11: each game played on the player's own page; the grade goes to the host like a quiz answer, and the host's
// page shows who is playing what, then how it went. The plays aim for a pass or better.
const keyup = (game, code, name = code) => game.window.document.body.dispatchEvent(new game.window.KeyboardEvent('keyup', { code, key: name, bubbles: true }));
const PLAYS = {
  async code(viewer, step) {
    const icons = { '⬆': ['ArrowUp'], '⬇': ['ArrowDown'], '⬅': ['ArrowLeft'], '➡': ['ArrowRight'] };
    for (const cell of viewer.window.document.querySelectorAll('#quiz-card .mg-arrow')) { const [k] = icons[cell.textContent]; key(viewer, k, k); await step(20); }
    assert.ok(viewer.window.document.querySelector('#quiz-card .mini-game.ready'), 'the code is in');
    const at = () => parseFloat(viewer.window.document.querySelector('#quiz-card .mg-marker').style.left);
    for (let i = 0; i < 200 && Math.abs(at() - 50) > 4; i++) await step(10);
    key(viewer, 'Space', ' ');
  },
  async cups(viewer, step) {
    const doc = viewer.window.document, ready = () => doc.querySelector('#quiz-card .mg-picks .mg-key:not(:disabled)');
    for (let i = 0; i < 300 && !ready(); i++) await step(20);
    assert.ok(ready(), 'the cups stop and the places open');
    const G = viewer.window.DuckMiniGames, pick = Number(doc.querySelector('#quiz-card .mini-game').dataset.pick);
    const plan = G.cupsPlan(pick), place = G.cupPlaces(plan, Infinity)[plan.pearl];
    key(viewer, `Digit${place + 1}`, String(place + 1));
  },
  async frogs(viewer, step) {
    const doc = viewer.window.document;
    for (let i = 0; i < 400 && !doc.querySelector('#quiz-card .mg-feedback[data-tone]:not([data-tone=""])'); i++) {
      for (const pad of doc.querySelectorAll('#quiz-card .mg-lily.up')) pad.dispatchEvent(new viewer.window.Event('pointerdown', { bubbles: true, cancelable: true }));
      await step(20);
    }
  },
  async numbers(viewer, step) { // chaos-v12: taps 1 → 9 in order, all within the 4 s of an excellent
    const doc = viewer.window.document;
    for (let n = 1; n <= 9; n++) { doc.querySelector(`#quiz-card .mg-num[aria-label="Số ${n}"]`).dispatchEvent(new viewer.window.Event('pointerdown', { bubbles: true, cancelable: true })); await step(20); }
  },
  async throw(viewer, step) {
    const doc = viewer.window.document, zone = doc.querySelector('#quiz-card .mg-zone.perfect'), mid = parseFloat(zone.style.left) + parseFloat(zone.style.width) / 2;
    key(viewer, 'Space', ' ');
    const fill = () => parseFloat(doc.querySelector('#quiz-card .mg-fill').style.width) || 0;
    for (let i = 0; i < 200 && fill() < mid - 3; i++) await step(10);
    keyup(viewer, 'Space', ' ');
  }
};
for (const [game, play] of Object.entries(PLAYS)) {
  test(`chaos-v12 ${game}: a player plays their own game; the host gets the grade and shows how it went`, async () => {
    const host = loadGame({}, playing(game)); let viewer;
    try {
      host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-12-06'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '65');
      submit(host, 'setup-form'); await settle();
      const code = host.storage()['vit-dua-room'];
      host.click('room-close'); host.click('skills-close');
      viewer = loadGame({}, { ...playing(game), url: `http://localhost/?phong=${code}&ten=An` });
      await sync(host, viewer);
      duck(host, 0).click(); await sync(host, viewer);
      duck(viewer, 1).click(); await sync(host, viewer);
      pickRandom(host); await sync(host, viewer);
      host.click('start'); await sync(host, viewer);
      assert.equal(current(host).active.engine, 'chaos-v23');
      const card = () => viewer.$('quiz-card'), board = () => host.$('quiz-board'), name = host.window.DuckMiniGames.games[game].name;
      let sawBoard = false;
      for (let i = 0; i < 500 && card()?.hidden !== false; i++) { await sync(host, viewer, 150); if (/An đang/.test(board()?.textContent || '')) sawBoard = true; } // slow motion stretches the race: a late slot needs the longer wait
      const slotOf = () => { const a = current(host).active; return a && host.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 65, a.seed, a.lineup).quizzes.filter(q => q.duck === 1).map(q => q.at); };
      assert.equal(card()?.hidden, false, `the game opens on the player page (race at ${current(host).active?.elapsed?.toFixed(1)} s, An's slots ${JSON.stringify(slotOf())})`);
      assert.ok(card().querySelector(`.mini-game.mg-${game}`), `the card holds ${game}`);
      assert.match(viewer.$('dodge-status').textContent, new RegExp(`Đang chơi ${name}`), 'the pad says so');
      await play(viewer, ms => sync(host, viewer, ms));
      for (let i = 0; i < 10 && !firstPlay(host); i++) await sync(host, viewer, 50);
      const sent = firstPlay(host);
      assert.ok(Array.isArray(sent) && sent[1] >= 1 && Number.isInteger(sent[2]) && sent[2] >= 0 && sent[2] <= 1000, `the host has a pass or better, with its score (${JSON.stringify(sent)})`);
      for (let i = 0; i < 80 && !/An:/.test(board()?.textContent || ''); i++) { await sync(host, viewer, 150); if (/An đang/.test(board()?.textContent || '')) sawBoard = true; }
      assert.ok(sawBoard, 'the host showed An playing');
      assert.match(board().textContent, new RegExp(`An: ${name} · (ĐẠT|XUẤT SẮC)!`), 'then how it went');
      assert.equal(card().hidden, true, 'the player card closed soon after the result, so the race goes on in sight');
      assert.doesNotMatch(viewer.$('dodge-status').textContent, /Đang chơi/, 'and the pad is back on the lane');
      assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
    } finally { await host.close(); await viewer?.close(); }
  });
}

// chaos-v12: before the 3-2-1, the kì ngộ's mascot (Ông Bụt for "lội ngược dòng") rises on every page and announces the race's kì ngộ and its duel. The two players who
// steer meet in the arena: the same question opens on both pages, the faster right answer steals ground from the other,
// and every page agrees who won, then ends on the host's race and result.
test('chaos-v12: the mascot of the kì ngộ announces the rule on every page (never the duel), then two players duel in the arena mid-race and every page agrees who won', async () => {
  const host = loadGame({}, playing('quiz')), pages = [];
  try {
    host.fill('setup-season-name', 'Mùa đấu trường'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-12-09'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    for (const name of ['An', 'Bình']) pages.push(loadGame({}, { ...playing('quiz'), url: `http://localhost/?phong=${code}&ten=${name}` }));
    const [an, binh] = pages, all = [host, an, binh];
    const step = async (ms = 200) => { for (const g of all) g.advance(ms, 50); await settle(); };
    const steps = async n => { for (let i = 0; i < n; i++) await step(); };
    await steps(5);
    duck(host, 0).click(); await steps(3); duck(an, 1).click(); await steps(3); duck(binh, 2).click(); await steps(3);
    host.click('start'); await steps(3); // the players' pages pick the race up
    for (const g of all) {
      const god = g.$('god-card');
      assert.ok(god && !god.hidden, 'the mascot rises over the river');
      assert.match(god.textContent, /ÔNG BỤT HIỆN LÊN/, 'each kì ngộ has its own mascot');
      assert.match(god.textContent, /Lội ngược dòng/, 'naming the kì ngộ');
      assert.doesNotMatch(god.textContent, /Đấu trường/, 'but not the duel: that is a surprise');
      assert.equal(g.$('overlay-number').hidden, true, 'no number yet');
    }
    assert.match(host.$('commentary').textContent, /Ông Bụt hiện lên!/);
    assert.doesNotMatch(host.$('commentary').textContent, /Đấu trường/);
    for (let i = 0; i < 32; i++) await step(); // 7 s in: past the 6 s of the god, into the 3-2-1
    for (const g of all) assert.ok(g.$('god-card').hidden && !g.$('overlay-number').hidden, 'then the 3-2-1');
    const a = current(host).active, duel = host.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 55, a.seed, a.lineup).quizzes.filter(q => q.vs !== undefined);
    assert.deepEqual([...duel].map(q => q.duck).sort(), [1, 2], 'An and Bình are the ones who steer');
    const card = g => g.$('quiz-card'), board = () => host.$('quiz-board');
    let called = false;
    for (let i = 0; i < 400 && !(card(an)?.hidden === false && card(binh)?.hidden === false); i++) { await step(150); if (/Đấu trường sinh tử sắp mở/.test(board()?.textContent || '')) called = true; }
    assert.ok(called, 'the host called the duel a few seconds ahead');
    for (const [g, rival] of [[an, 'Bình'], [binh, 'An']]) {
      assert.ok(card(g).classList.contains('duel'), 'a duel card');
      assert.match(card(g).querySelector('.quiz-head').textContent, new RegExp(`Đấu trường với ${rival}`));
      assert.equal(card(g).querySelectorAll('.quiz-answer').length, 3, 'the same question on both pages');
    }
    assert.match(board().textContent, /ĐẤU TRƯỜNG: (An ⚔ Bình|Bình ⚔ An)/, 'the shared screen shows the duel');
    const right = duel[0].right, wrong = (right + 1) % 3;
    key(binh, `Digit${wrong + 1}`, String(wrong + 1)); await step(100); // Bình is faster, but wrong
    for (let i = 0; i < 10 && !/Bình đã xong/.test(card(an).querySelector('.quiz-verdict').textContent); i++) await step(50); // via the host
    assert.match(card(an).querySelector('.quiz-verdict').textContent, /Bình đã xong/, "An sees their rival is done");
    key(an, `Digit${right + 1}`, String(right + 1)); await step(100);
    for (let i = 0; i < 10 && !current(host).active.lineup.plays[1]; i++) await step(50);
    assert.ok(current(host).active.lineup.plays[1]?.length === 1 && current(host).active.lineup.plays[2]?.length === 1, 'the host has both plays');
    for (let i = 0; i < 240 && !/thắng đấu trường/.test(board()?.textContent || ''); i++) await step(100); // slow motion stretches the race clock
    assert.match(board().textContent, /An thắng đấu trường, cướp đà của Bình!/, 'the right answer wins');
    for (let i = 0; i < 10 && !(/Bạn thắng/.test(card(an).textContent) && /An thắng, bạn bị cướp đà/.test(card(binh).textContent)); i++) await step(50);
    assert.match(card(an).textContent, /Bạn thắng đấu trường, cướp đà!/, "An's page says so");
    assert.match(card(binh).textContent, /An thắng, bạn bị cướp đà!/, "and Bình's");
    for (let i = 0; i < 60 && !(card(an).hidden && card(binh).hidden); i++) await step(100); // 1.2 s of race time, slow motion or not
    assert.ok(card(an).hidden && card(binh).hidden, 'both cards close soon after the verdict');
    for (let i = 0; i < 400 && !all.every(g => g.$('result-dialog').open); i++) await step();
    for (let i = 0; i < 20; i++) await step();
    const replay = current(host).raceReplays.at(-1), sig = l => JSON.stringify([l?.casts, l?.targets, l?.dodges, l?.answers, l?.riddles, l?.plays, l?.gifts, l?.duels]), rows = g => [...g.window.document.querySelectorAll('#result-content tbody tr')].map(r => r.textContent);
    for (const g of pages) {
      assert.equal(g.$('river').dataset.ended, sig(replay.lineup), "the player's race ended on the host's inputs");
      assert.deepEqual(rows(g), rows(host), "and shows the host's ranks and points");
    }
    assert.ok([...host.window.document.querySelectorAll('#result-content .recap-events li')].some(li => /An → Bình: THẮNG ĐẤU TRƯỜNG, CƯỚP ĐÀ!/.test(li.textContent)), "the duel is in the round's recap");
    assert.deepEqual([...host.errors, ...pages.flatMap(g => g.errors)].map(String), []);
  } finally { await host.close(); for (const g of pages) await g.close(); }
});

// Keys on their way: a player page drops what the host never took, and follows every change of the host's race.
// `lost` makes the page's channel lose what it sends (requests) or what it gets (the host's snapshots).
const lossy = { beforeScripts(window) {
  window.BroadcastChannel = class extends Channel {
    postMessage(data) { if (window.lost?.requests && data?.kind === 'request') return; super.postMessage(data); }
    set onmessage(fn) { super.onmessage = fn && (event => { if (window.lost?.states && event.data?.kind === 'state') return; fn(event); }); }
    get onmessage() { return super.onmessage; }
  };
} };
async function roomRace(viewerOptions, deal = withChannel) {
  const host = loadGame({}, deal);
  host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-23'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
  submit(host, 'setup-form'); await settle();
  const code = host.storage()['vit-dua-room'];
  host.click('room-close'); host.click('skills-close');
  const viewer = loadGame({}, { ...viewerOptions, ...(deal.scripts ? { scripts: deal.scripts } : {}), url: `http://localhost/?phong=${code}&ten=An` });
  await sync(host, viewer);
  duck(host, 0).click(); await sync(host, viewer);
  duck(viewer, 1).click(); await sync(host, viewer);
  pickRandom(host); await sync(host, viewer);
  host.click('start'); await sync(host, viewer);
  return { host, viewer };
}

test("a player's page keeps the host's race: a key the host echoed stays, a key that never got there leaves after its wait", async () => {
  const { host, viewer } = await roomRace(lossy);
  try {
    const shown = () => JSON.parse(viewer.$('river').dataset.lineup)[2][1], hostKeys = () => current(host).active.lineup.dodges[1];
    for (let i = 0; i < 45; i++) await sync(host, viewer, 200); // past the mascot and the 3-2-1
    key(viewer, 'ArrowUp'); await sync(host, viewer, 100);
    assert.equal(hostKeys()?.length, 1, 'the host has the first key');
    for (let i = 0; i < 30; i++) await sync(host, viewer, 200); // longer than a key waits for the host
    viewer.window.lost = { requests: true };
    key(viewer, 'ArrowDown'); await sync(host, viewer, 100);
    assert.equal(hostKeys().length, 1, 'the second key never got to the host');
    assert.deepEqual(shown().map(p => p[1]), ['up', 'down'], "the player's race keeps the key the host echoed and adds the one on its way");
    for (let i = 0; i < 30; i++) await sync(host, viewer, 200);
    assert.deepEqual(shown(), hostKeys(), "once its wait is over the lost key leaves: the page shows exactly the host's race");
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer.close(); }
});

test("a player who mashes past the 60 keys a race keeps, while the host's echo is late, still follows the host's race to the end", async () => {
  // The host keeps 60 keys a duck. An echo later than a key's wait (a busy host, a slow line) let the page forget keys the
  // host had, so it let more through; the host refused those, and the page merged them into every host race after that
  // (61 keys), refused them all and drifted on its own to the end: other dodges, other verdicts on its river.
  const { host, viewer } = await roomRace(lossy, missiles);
  try {
    const hostSig = () => sigOf(current(host).active.lineup), keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    for (let i = 0; i < 45; i++) await sync(host, viewer, 200); // past the mascot and the 3-2-1
    key(viewer, 'ArrowUp'); await sync(host, viewer); // a first key, echoed
    viewer.window.lost = { states: true }; // then the host's echoes are late: the page hears nothing for a while
    for (let i = 0; i < 90; i++) { key(viewer, keys[i % 4]); await sync(host, viewer, 100); }
    assert.equal(current(host).active.lineup.dodges[1].length, 60, "the host's list is full");
    viewer.window.lost = null;
    for (let i = 0; i < 40 && host.window.document.querySelector('#skill-reveal [data-duck-id="0"]')?.dataset.cast !== 'ready'; i++) { key(viewer, keys[i % 4]); await sync(host, viewer, 250); } // still mashing
    host.click('#skill-reveal [data-duck-id="0"]'); await sync(host, viewer); // the host casts for Phú
    assert.ok(Number.isFinite(current(host).active.lineup.casts[0]), 'the host cast for Phú');
    for (let i = 0; i < 4; i++) { key(viewer, 'ArrowLeft'); await sync(host, viewer, 250); }
    assert.equal(viewer.$('river').dataset.lineup, hostSig(), "the player's page runs exactly the host's race (Phú's cast included)");
    for (let i = 0; i < 80 && !viewer.$('result-dialog').open; i++) await sync(host, viewer, 1000);
    assert.equal(viewer.$('river').dataset.ended, sigOf(current(host).raceReplays.at(-1).lineup), "the page's race ended on the host's race");
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer.close(); }
});

test('no key counts in the calm finish (nothing is met there): a press then is not sent, so none is still on its way when the race ends', async () => {
  const { host, viewer } = await roomRace(withChannel);
  try {
    const race = () => viewer.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 55, current(host).active.seed, current(host).active.lineup);
    const calm = race().calmFrom, keys = () => current(host).active.lineup.dodges[1]?.length || 0;
    assert.ok(calm > 40 && calm < 55, `the calm finish starts at ${calm}`);
    for (let i = 0; i < 400 && !(current(host).active.elapsed > calm - 3); i++) await sync(host, viewer, 250);
    key(viewer, 'ArrowUp'); await sync(host, viewer);
    assert.equal(keys(), 1, 'a key before the calm finish counts');
    for (let i = 0; i < 40 && !(current(host).active.elapsed > calm + .5); i++) await sync(host, viewer, 250);
    key(viewer, 'ArrowDown'); await sync(host, viewer);
    assert.equal(keys(), 1, 'a key in the calm finish does not');
    assert.equal(viewer.$('river').dataset.lineup, sigOf(current(host).active.lineup), "the page's race is the host's");
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer.close(); }
});

test("the host's result decides: a player page that missed the host's casts shows the host's order, even when the host's record came first", async () => {
  // Rooms until one where the casts the page missed change the order (blackholes: a leader drops to the back).
  let decisive = false;
  for (let attempt = 0; attempt < 10 && !decisive; attempt++) {
    const { host, viewer } = await roomRace(lossy, dealing('blackhole'));
    try {
      viewer.window.lost = { states: true }; // from here the page hears nothing from the host until the end
      for (let i = 0; i < 40 && host.window.document.querySelector('#skill-reveal [data-duck-id="0"]')?.dataset.cast !== 'ready'; i++) await sync(host, viewer, 500);
      host.click('#skill-reveal [data-duck-id="0"]'); host.click('#skill-reveal [data-duck-id="2"]'); await sync(host, viewer);
      const a = current(host).active, E = host.window.DuckChaosEngineV23, run = lineup => E.createRace(['a', 'b', 'c'], 55, a.seed, lineup).results.map(r => r.id).join();
      assert.ok([0, 2].every(d => Number.isFinite(a.lineup.casts[d])), 'the host cast for Phú and Bình');
      decisive = run(a.lineup) !== run({ ...a.lineup, casts: a.lineup.casts.map(() => null) });
      if (!decisive) continue;
      for (let i = 0; i < 30; i++) await sync(host, viewer, 1000);
      viewer.window.lost = null;
      for (let i = 0; i < 60 && !host.$('result-dialog').open; i++) { host.advance(2000, 50); await settle(); } // the host ends first
      assert.equal(host.$('result-dialog').open, true, 'the host ended');
      for (let i = 0; i < 60 && !viewer.$('result-dialog').open; i++) { viewer.advance(2000, 50); await settle(); }
      await sync(host, viewer);
      assert.equal(viewer.$('result-dialog').open, true, 'the player page ended');
      assert.deepEqual(order(viewer), order(host), "the player sees the host's order");
      assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
    } finally { await host.close(); await viewer.close(); }
  }
  assert.ok(decisive, 'found a room where the missed casts change the order');
});

test("the host's result decides the points too: a player page that never heard of a ⭐ still shows the host's points, not just its order", async () => {
  // The page never hears of any star (stripped from every snapshot), so its own record of the round has the same order
  // as the host's but other points. The host's record must replace it all the same.
  const starless = { beforeScripts(window) {
    window.BroadcastChannel = class extends Channel {
      set onmessage(fn) { super.onmessage = fn && (event => fn(event.data?.kind === 'state' && event.data.state ? { data: { ...event.data, state: { ...event.data.state, stars: [] } } } : event)); }
      get onmessage() { return super.onmessage; }
    };
  } };
  const host = loadGame({}, withChannel);
  host.fill('setup-season-name', 'Mùa sao'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-23'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
  submit(host, 'setup-form'); await settle();
  const code = host.storage()['vit-dua-room'];
  host.click('room-close'); host.click('skills-close');
  const viewer = loadGame({}, { ...starless, url: `http://localhost/?phong=${code}&ten=An` });
  try {
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer);
    viewer.click('star-toggle'); duck(viewer, 1).click(); await sync(host, viewer); // An spends the star from their page
    pickRandom(host); await sync(host, viewer);
    assert.equal(current(host).stars.length, 1, "the host has An's star");
    host.click('start'); await sync(host, viewer);
    for (let i = 0; i < 120 && !(host.$('result-dialog').open && viewer.$('result-dialog').open); i++) await sync(host, viewer, 1000);
    for (let i = 0; i < 5; i++) await sync(host, viewer);
    assert.ok(tableOf(host).some(r => r.includes('An') && r.includes('⭐')), `the host doubled An's points: ${tableOf(host).join(' / ')}`);
    assert.deepEqual(tableOf(viewer), tableOf(host), "the player sees the host's points");
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer.close(); }
});

test('every page of a room runs one build: index.html stamps it on each file; a player page on an older build reloads once', async () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8'), app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  const build = /const BUILD='([^']+)'/.exec(app)[1];
  const files = [...html.matchAll(/(?:src|href)="([a-z0-9.-]+\.(?:js|css))(\?v=[^"]*)?"/g)];
  assert.ok(files.length >= 16, `${files.length} files`);
  for (const [, file, stamp] of files) assert.equal(stamp, `?v=${build}`, file);
  const old = app.replace(`const BUILD='${build}'`, "const BUILD='20000101-01'");
  const page = { beforeScripts(window) { withChannel.beforeScripts(window); window.location.replace = url => { window.reloadedTo = url; }; }, scripts: { 'app.js': old } };
  const { host, viewer } = await roomRace(page).catch(e => { throw e; });
  try {
    const to = new URL(viewer.window.reloadedTo);
    assert.equal(to.searchParams.get('v'), build, 'it reloads at a new address, so the browser fetches the new files');
    assert.equal(to.searchParams.get('ten'), 'An', 'back into the same room');
    assert.equal(viewer.window.sessionStorage.getItem('vit-dua-reload'), build, 'once: a page still on the old build after that says so instead');
  } finally { await host.close(); await viewer.close(); }
});

// A page still on an older build after its one reload cannot rebuild a race from a newer engine: it tells its player to
// reload (never a raw error), and shows no race of its own, so no result of its own either.
test('a player page stuck on an older build is told to reload when the host races a newer engine', async () => {
  const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8'), build = /const BUILD='([^']+)'/.exec(app)[1];
  const old = app.replace(`const BUILD='${build}'`, "const BUILD='20000101-01'").replace(/C3=DuckChaosEngineV\d+/, 'C3=DuckChaosEngineV14');
  assert.ok(old.includes('C3=DuckChaosEngineV14') && !app.includes('C3=DuckChaosEngineV14,'), 'the app races a newer engine than chaos-v14: update this test');
  const host = loadGame({}, withChannel); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa bản cũ'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-12-11'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { beforeScripts(window) { withChannel.beforeScripts(window); window.location.replace = () => {}; window.sessionStorage.setItem('vit-dua-reload', build); },
      scripts: { 'app.js': old }, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer); duck(host, 1).click(); await sync(host, viewer);
    host.click('start'); await sync(host, viewer); await sync(host, viewer, 1000);
    assert.ok(current(host).active, 'the host races');
    assert.match(viewer.$('toast').textContent, /chưa tải được bản mới.*Ctrl\+F5/);
    assert.doesNotMatch(viewer.$('toast').textContent, /Cannot read|null/);
    assert.equal(viewer.window.document.body.classList.contains('race-active'), false, 'no race of its own');
    assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

// ---- chaos-v9/v10 skills in a room: Phú (the host's duck 0) uses them on An (the player's duck 1) ----
// `traits` (optional) fixes the traits too, so no dealt trait (a dodgy duck slipping the skill) decides the test.
const dealingList = (skills, traits) => ({ ...withChannel, scripts: { 'chaos-engine-v2.js': engine.replace(missileDeal, `return { ...dealLineup(V23_RULES, count, seed), skills: ${JSON.stringify(skills)}.slice(0, count)${traits ? `, traits: ${JSON.stringify(traits)}.slice(0, count)` : ''} };`) } });
const chipOf = (game, id) => game.window.document.querySelector(`#skill-reveal [data-duck-id="${id}"]`);
const raceTime = host => current(host).active?.elapsed ?? 0;

test('chaos-v10: a riddle one player aims at another opens on that page; the answer reaches the host and how it went shows on both', async () => {
  // Bình (a second player page) throws the riddle at An.
  const deal = dealingList(['pho', 'pho', 'riddle'], ['burst', 'coin', 'turtle']), host = loadGame({}, deal); const pages = [];
  try {
    host.fill('setup-season-name', 'Mùa phòng'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-23'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    for (const name of ['An', 'Bình']) pages.push(loadGame({}, { ...deal, url: `http://localhost/?phong=${code}&ten=${name}` }));
    const [an, binh] = pages, sync3 = async (ms = 200) => { for (const g of [host, ...pages]) g.advance(ms, 50); await settle(); for (const g of [host, ...pages]) g.advance(50, 50); await settle(); };
    await sync3();
    for (let i = 0; i < 6 && host.$('start').disabled; i++) {
      const next = current(host).session.players.find(p => current(host).picks?.[p.id] === undefined);
      if (next?.name === 'An') duck(an, 1).click(); else if (next?.name === 'Bình') duck(binh, 2).click(); else duck(host, 0).click();
      await sync3();
    }
    await sync3(); // Bình was dealt the last duck: her page's "here" reaches the host (she steers it)
    host.click('start'); await sync3();
    assert.equal(current(host).active.engine, 'chaos-v23');
    assert.deepEqual(current(host).active.lineup.pilots, [false, true, true]);
    for (let i = 0; i < 40 && binh.$('cast').disabled; i++) await sync3(500);
    // Bình throws it while An is clear of their own quiz (a duck about to answer one is skipped).
    const a = current(host).active, quizAt = host.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 55, a.seed, a.lineup).quizzes[1].at;
    if (quizAt <= 20) for (let i = 0; i < 80 && raceTime(host) < quizAt + 7.5; i++) await sync3(250); // the slot lasts 6 s (chaos-v11), clear .5 s after
    [...binh.window.document.querySelectorAll('#cast-targets .cast-target')].find(b => Number(b.dataset.duckId) === 1).click();
    binh.click('cast'); await sync3();
    const card = () => an.$('quiz-card');
    for (let i = 0; i < 60 && !card()?.classList.contains('riddle'); i++) await sync3(150);
    const dbg = () => { const A2 = current(host).active, R2 = host.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 55, A2.seed, A2.lineup); return JSON.stringify({ quizAt, slot: R2.quizzes[1], cast: A2.lineup.casts, now: raceTime(host), riddles: R2.riddles, skill: R2.events.filter(e => e.type === 'skill' && e.actorId === 2).map(e => ({ t: e.time, o: e.outcome, s: e.skill, tg: e.targetId, g: e.guard })), trait: R2.racers[1].trait?.id, seed: A2.seed, card: card()?.className, hidden: card()?.hidden, key: card()?.dataset.key }); };
    assert.ok(card().classList.contains('riddle') && card().hidden === false, `the riddle opens on An's page ${dbg()}`);
    assert.match(card().textContent, /Đố mẹo của Bình/);
    assert.match(an.$('dodge-status').textContent, /giải đố/);
    const binhCard = binh.$('quiz-card'); // Bình may be in their own game or quiz just then, never in An's riddle
    assert.ok(binhCard?.hidden !== false || !binhCard.classList.contains('riddle'), 'not on the thrower\'s page');
    key(an, 'Digit2', '2'); await sync3(100);
    const sent = current(host).active.lineup.riddles[1];
    assert.ok(Array.isArray(sent) && sent.length === 1 && sent[0][1] === 1, `the host has the answer (${JSON.stringify(sent)})`);
    for (let i = 0; i < 60 && !/An:/.test(host.$('quiz-board')?.textContent || ''); i++) await sync3(150);
    assert.match(host.$('quiz-board').textContent, /An: (TRẢ LỜI ĐÚNG|TRỜI PHẠT)/, 'the shared screen shows how it went');
    assert.equal(card().querySelectorAll('.quiz-answer:disabled').length, 3);
    assert.deepEqual([...host.errors, ...an.errors, ...binh.errors].map(String), []);
  } finally { await host.close(); for (const g of pages) await g.close(); }
});

test('chaos-v10: a pickpocket leaves its victim with nothing', async () => {
  const { host, viewer } = await roomRace(withChannel, dealingList(['pickpocket', 'missile', 'mirror']));
  try {
    for (let i = 0; i < 40 && chipOf(host, 0)?.dataset.cast !== 'ready'; i++) await sync(host, viewer, 500);
    host.click('#skill-reveal [data-duck-id="0"]');
    for (let i = 0; i < 40 && !/móc mất/.test(viewer.$('cast').textContent); i++) await sync(host, viewer, 200);
    assert.match(viewer.$('cast').textContent, /bị móc mất rồi/, "An's missile is gone");
    assert.equal(viewer.$('cast').disabled, true);
    assert.equal(chipOf(host, 1).dataset.cast, 'stolen');
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer.close(); }
});

test('chaos-v10: a toll gate stands across every lane while it is open, and the upside-down world turns the ducks over', async () => {
  const { host, viewer } = await roomRace(withChannel, dealingList(['toll', 'pho', 'upside']));
  try {
    for (let i = 0; i < 40 && chipOf(host, 0)?.dataset.cast !== 'ready'; i++) await sync(host, viewer, 500);
    host.click('#skill-reveal [data-duck-id="0"]');
    for (let i = 0; i < 40 && !viewer.window.document.querySelector('.toll-gate'); i++) await sync(host, viewer, 200);
    assert.equal(viewer.window.document.querySelectorAll('.toll-gate').length, 3, 'one bar per lane');
    assert.equal(host.window.document.querySelectorAll('.toll-gate').length, 3);
    for (let i = 0; i < 60 && host.window.document.querySelector('.toll-gate'); i++) await sync(host, viewer, 200);
    assert.equal(host.window.document.querySelectorAll('.toll-gate').length, 0, 'gone when it closes');
    host.click('#skill-reveal [data-duck-id="2"]');
    for (let i = 0; i < 40 && !viewer.$('river').classList.contains('upside'); i++) await sync(host, viewer, 200);
    assert.ok(viewer.$('river').classList.contains('upside') && host.$('river').classList.contains('upside'));
    for (let i = 0; i < 40 && viewer.$('river').classList.contains('upside'); i++) await sync(host, viewer, 200);
    assert.ok(!viewer.$('river').classList.contains('upside'), 'for 4 s');
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer.close(); }
});

// ---- A slow network: every page ends every round on exactly the host's race and result ----
// Each message hops with 40–260 ms of real delay, in order per page (like Firebase): with pages stepping 100 ms of race
// time per 25 ms of real time, that is about 0.2–1 s of race time on the way. The players press keys, answer their
// quizzes and riddles and cast their skills; the host casts for its own duck.
const LAG = Number(process.env.QA_LAG) || 220; // QA_LAG=<ms>: up to that much more delay on each message
const slowNet = (rnd, lag = LAG) => ({ beforeScripts(window) {
  // In order, as Firebase and a real BroadcastChannel deliver: one timer per message could fire two with the same due
  // time the other way round (a busy machine), and an older snapshot would land after a newer one.
  let line = Promise.resolve();
  window.BroadcastChannel = class extends Channel {
    postMessage(data) {
      const due = Date.now() + 40 + Math.floor(rnd() * lag), send = () => { try { super.postMessage(data); } catch {} };
      line = line.then(() => new Promise(r => setTimeout(r, due - Date.now()))).then(send);
    }
  };
} });
const tableOf = game => [...game.window.document.querySelectorAll('#result-content tbody tr')].map(r => r.textContent.replace(/\s+/g, ' ').trim());
const sigOf = l => JSON.stringify([l?.casts, l?.targets, l?.dodges, l?.answers, l?.riddles, l?.plays, l?.gifts, l?.duels]);
// Where two race sigs differ, in short: per part, per duck, what only the page has and what only the host has.
const sigDiff = (page, host) => { const P = JSON.parse(page || 'null') || [], H = JSON.parse(host), parts = ['casts', 'targets', 'dodges', 'answers', 'riddles', 'plays', 'gifts'];
  return parts.flatMap((name, i) => { if (JSON.stringify(P[i]) === JSON.stringify(H[i])) return [];
    if (!Array.isArray(P[i]) || !Array.isArray(H[i]) || !Array.isArray(H[i][0] ?? [])) return [`${name}: page ${JSON.stringify(P[i])} host ${JSON.stringify(H[i])}`];
    return H[i].flatMap((h, d) => { const p = P[i][d] || [], hs = (h || []).map(x => JSON.stringify(x)), ps = p.map(x => JSON.stringify(x));
      return JSON.stringify(ps) === JSON.stringify(hs) ? [] : [`${name}[${d}] (${ps.length}/${hs.length}): only page ${ps.filter(x => !hs.includes(x)).join(',')} only host ${hs.filter(x => !ps.includes(x)).join(',')}`]; }); }).join(' | '); };

test('over a slow network, with players pressing (and mashing), answering, casting and switching stars on blind, every page ends every round on the host\'s race and result', async () => {
  // QA_SEED=<number> replays the test with other presses and delays.
  let seed = Number(process.env.QA_SEED) || 20261124; const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 32; };
  const host = loadGame({}, slowNet(rnd)), pages = []; let grades = 0, sideKeys = 0, duels = 0;
  try {
    host.fill('setup-season-name', 'Mùa mạng chậm'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-24'); host.fill('setup-rounds', '3'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    for (const name of ['An', 'Bình']) pages.push(loadGame({}, { ...slowNet(rnd), url: `http://localhost/?phong=${code}&ten=${name}` }));
    const all = [host, ...pages], wait = ms => new Promise(r => setTimeout(r, ms));
    const step = async (ms = 100) => { for (const g of all) g.advance(ms, 50); await wait(25); };
    for (let i = 0; i < 20; i++) await step();
    for (let round = 0; round < 3; round++) {
      // picks in turn: An and Bình on their own pages, Phú (and anyone left) on the host
      for (let i = 0; i < 40 && host.$('start').disabled; i++) {
        // whose turn it is: the host's highlighted player (the queue goes by standings after the first round)
        const turn = host.window.document.querySelector('#players .player.selected')?.dataset.playerId, next = current(host).session.players.find(p => p.id === turn);
        const page = pages.find((g, k) => next?.name === ['An', 'Bình'][k]);
        const free = g => [...g.window.document.querySelectorAll('#duck-grid [data-duck-id]')].find(b => !b.disabled);
        // now and then a star switched on blind (the kì ngộ is a secret until the start: on double points it makes x4)
        const picker = page || (next ? host : null), star = picker?.$('star-toggle');
        if (star && !star.hidden && !star.disabled && star.getAttribute('aria-pressed') !== 'true' && rnd() < .4) star.click();
        if (picker) free(picker)?.click();
        for (let k = 0; k < 6; k++) await step();
      }
      host.click('start');
      const id = current(host).active.id;
      assert.equal(current(host).active.engine, 'chaos-v23');
      for (let i = 0; i < 1400 && !all.every(g => g.$('result-dialog').open); i++) {
        for (const g of pages) {
          const doc = g.window.document, pad = doc.getElementById('dodge-pad');
          const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], WORDS = ['nhảy ⬆️', 'lặn ⬇️', 'phanh ⬅️', 'lướt ➡️'];
          if (rnd() < .3) key(g, ARROWS[Math.floor(rnd() * 4)]); // some players mash the keys (past the 60 a race the host keeps)
          if (pad?.dataset.state === 'reveal' && rnd() < .5) { const w = WORDS.findIndex(x => doc.getElementById('dodge-status').textContent.includes(x)); key(g, rnd() < .8 && w >= 0 ? ARROWS[w] : 'ArrowUp'); }
          if (playMiniGame(g, rnd)) {} // chaos-v11: their game, played well or not, its grade sent over the slow line
          else if (doc.getElementById('quiz-card')?.hidden === false && !doc.querySelector('#quiz-card .quiz-answer:disabled') && rnd() < .3) { const d = String(1 + Math.floor(rnd() * 3)); key(g, 'Digit' + d, d); }
          const cast = doc.getElementById('cast');
          if (cast && !cast.hidden && !cast.disabled && rnd() < .04) cast.click();
          const buy = doc.getElementById('gift-buy'); // chaos-v16 (QA_KINGO=gift): buying and un-buying in the market, up to its close
          if (buy && rnd() < .08) buy.click();
          const picks = [...doc.querySelectorAll('#god-card .duel-pick:not(:disabled)')]; // chaos-v23 (QA_KINGO=buffalo): challenge, switch, call off
          if (picks.length && rnd() < .08) picks[Math.floor(rnd() * picks.length)].click();
        }
        const chip = host.window.document.querySelector('#skill-reveal [data-duck-id][data-cast="ready"]');
        if (chip && rnd() < .02) chip.click();
        await step();
      }
      for (let i = 0; i < 40; i++) await step(); // the host's record reaches every page
      assert.ok(all.every(g => g.$('result-dialog').open), `round ${round + 1}: every page shows the result`);
      const replay = current(host).raceReplays.find(r => r.id === id), table = tableOf(host);
      assert.ok(table.length === 3, table.join(' / '));
      pages.forEach((g, k) => {
        assert.deepEqual(tableOf(g), table, `round ${round + 1}: ${['An', 'Bình'][k]} sees the host's ranks and points`);
        assert.equal(g.$('river').dataset.ended, sigOf(replay.lineup), `round ${round + 1}: ${['An', 'Bình'][k]}'s race ended on the host's inputs (${sigDiff(g.$('river').dataset.ended, sigOf(replay.lineup))})`);
      });
      const plays = replay.lineup.plays.flatMap((list, duck) => (list || []).map(p => ({ duck, p })));
      const inputs = replay.lineup.dodges.filter(Boolean).flat().length + plays.length + replay.lineup.casts.filter(c => c !== null).length;
      assert.ok(inputs > 0, `round ${round + 1}: the players did something (${inputs} inputs)`);
      const raced = host.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 55, replay.seed, replay.lineup), slots = raced.quizzes;
      grades += plays.filter(({ duck, p }) => slots.find(q => q.duck === duck && p[0] >= q.at - 1e-6 && p[0] <= q.at + raced.quizTime + 1e-6)?.game !== 'quiz').length;
      duels += raced.events.filter(e => e.type === 'duel').length; // chaos-v12: when An and Bình both picked on their pages, they meet in the arena
      sideKeys += replay.lineup.dodges.filter(Boolean).flat().filter(p => p[1] === 'left' || p[1] === 'right').length;
      if (round < 2) { host.click('result-next'); for (let i = 0; i < 10; i++) await step(); }
    }
    assert.ok(grades >= 2, `mini game grades went through the slow line (${grades})`);
    assert.ok(duels >= 1, `the two players met in the arena, over the slow line too (${duels})`);
    assert.ok(sideKeys > 0, `brake and dash keys went through too (${sideKeys})`);
    assert.deepEqual([...host.errors, ...pages.flatMap(g => g.errors)].map(String), []);
  } finally { await host.close(); for (const g of pages) await g.close(); }
});

// The last player has no choice left: their duck is dealt at once. Their page tells the host they are there (so they steer
// it: duels and keys count for them), and they can still switch their own star on from it until the start.
test('a room deals the last player the duck left: their page says they are here to steer it, and their star stays theirs to switch', async () => {
  const host = loadGame({}, withChannel), pages = [];
  try {
    host.fill('setup-season-name', 'Mùa vịt cuối'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-12-10'); host.fill('setup-rounds', '3'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    for (const name of ['An', 'Bình']) pages.push(loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=${name}` }));
    const [an, binh] = pages, all = [host, an, binh];
    const step = async (ms = 200) => { for (const g of all) g.advance(ms, 50); await settle(); };
    for (let i = 0; i < 4; i++) await step();
    duck(host, 0).click(); for (let i = 0; i < 3; i++) await step();
    assert.equal(binh.$('star-toggle').hidden, true, 'not her turn yet');
    duck(an, 1).click(); for (let i = 0; i < 4; i++) await step();
    assert.deepEqual(current(host).picks, { p0: 0, p1: 1, p2: 2 }, 'Bình got the last duck without a click');
    assert.ok(current(host).pilots.includes('p2'), "her page told the host she is here: she steers it");
    assert.match(binh.window.document.querySelector('#players [data-player-id="p2"]').textContent, /vịt còn lại/);
    assert.equal(binh.$('star-toggle').hidden, false, 'her star is still hers to play');
    assert.equal(an.$('star-toggle').hidden, true, "nobody else's");
    binh.click('star-toggle'); for (let i = 0; i < 3; i++) await step();
    assert.deepEqual(current(host).stars, ['p2'], 'switched on from her page');
    assert.equal(binh.$('star-toggle').getAttribute('aria-pressed'), 'true');
    host.click('start'); for (let i = 0; i < 3; i++) await step();
    assert.equal(current(host).active.lineup.pilots[2], true, 'the race counts her as steering');
    for (const g of all) assert.deepEqual(g.errors.map(String), []);
  } finally { await host.close(); for (const p of pages) await p.close(); }
});

// chaos-v13: in the reversed round every lane thing is a speed pad (the last duck scores most, so nobody wants one):
// drawn with a ⚡ glow, and met undodged it pushes the duck ahead instead of tripping it.
test('chaos-v13 reversed round: lane things are speed pads on every page, and a duck that meets one surges ahead', async () => {
  const host = loadGame({}, { ...withChannel, url: 'http://localhost/?kingo=reverse' }); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa đảo ngược'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-12-10'); host.fill('setup-rounds', '3'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    viewer = loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=An` });
    await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer); duck(viewer, 1).click(); await sync(host, viewer);
    host.click('start'); await sync(host, viewer);
    assert.equal(current(host).active.engine, 'chaos-v23');
    assert.match(host.$('god-card').textContent, /TỀ THIÊN ĐẠI THÁNH/);
    assert.match(host.$('god-card').textContent, /tăng tốc/);
    let pads = 0;
    for (let i = 0; i < 160 && !viewer.$('result-dialog').open; i++) { await sync(host, viewer, 250); pads = Math.max(pads, viewer.window.document.querySelectorAll('.obstacle-marker.pad').length); }
    assert.ok(pads > 0, 'the player sees speed pads in the lanes');
    const a = current(host).raceReplays?.at(-1) || current(host).active, r = host.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 55, a.seed, a.lineup);
    const met = r.events.filter(e => e.type === 'obstacle' && !e.rune);
    assert.ok(met.some(e => e.outcome === 'boosted'), 'nobody pressed a key: pads were met');
    assert.ok(!met.some(e => e.outcome === 'hit'), 'and nothing trips in the reversed round');
    assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
  } finally { await host.close(); await viewer?.close(); }
});

// chaos-v14: cá chép vượt Vũ Môn keeps its fast lane secret at the picks, like every kì ngộ, and shows it in the race on
// every page; cóc kiện trời warns every
// page before the last duck and the leader swap places, and every page's race ends on the host's.
test('chaos-v14 kì ngộ in a room: the fast lane shows in the race on every page, and the toad swap is called ahead and lands the same everywhere', async () => {
  for (const [kingo, mascot] of [['carp', /CÁ CHÉP VƯỢT VŨ MÔN/], ['toad', /CẬU CÓC KIỆN TRỜI/]]) {
    const host = loadGame({}, { ...withChannel, url: `http://localhost/?kingo=${kingo}` }); let viewer;
    try {
      host.fill('setup-season-name', 'Mùa kì ngộ mới'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-12-10'); host.fill('setup-rounds', '3'); host.fill('setup-duration', '55');
      submit(host, 'setup-form'); await settle();
      const code = host.storage()['vit-dua-room'];
      host.click('room-close'); host.click('skills-close');
      viewer = loadGame({}, { ...withChannel, url: `http://localhost/?phong=${code}&ten=An` });
      await sync(host, viewer);
      const fast = current(host).lineup.fast, cards = g => [...g.window.document.querySelectorAll('.duck-card.fast')].map(b => Number(b.dataset.duckId));
      assert.equal(fast.length, 1, 'three ducks: one fast lane');
      for (const g of [host, viewer]) assert.deepEqual(cards(g), [], `${kingo}: no fast lane on the pick cards`);
      duck(host, 0).click(); await sync(host, viewer); duck(viewer, 1).click(); await sync(host, viewer);
      host.click('start'); await sync(host, viewer);
      assert.equal(current(host).active.engine, 'chaos-v23');
      for (const g of [host, viewer]) assert.match(g.$('god-card').textContent, mascot);
      let warned = false, lanes = [];
      const swapped = new Set();
      for (let i = 0; i < 400 && !viewer.$('result-dialog').open; i++) {
        await sync(host, viewer, 250);
        warned ||= !viewer.$('toast').hidden && /Cậu Cóc sắp kiện trời/.test(viewer.$('toast').textContent);
        for (const [name, g] of [['host', host], ['viewer', viewer]]) if (/CÓC KIỆN TRỜI/.test(g.$('event-history').textContent)) swapped.add(name);
        if (!lanes.length) lanes = [...viewer.window.document.querySelectorAll('.lane.fast-lane')].map(l => [...l.parentElement.children].indexOf(l));
      }
      assert.ok(viewer.$('result-dialog').open, 'the race ended');
      const replay = current(host).raceReplays.at(-1);
      assert.equal(viewer.$('river').dataset.ended, sigOf(replay.lineup), "the player's race ended on the host's");
      if (kingo === 'carp') assert.deepEqual(lanes, fast, 'the fast lane runs fast in the race too');
      else {
        assert.ok(warned, 'the player heard the swap coming');
        assert.deepEqual([...swapped].sort(), ['host', 'viewer'], 'every page shows the swap');
      }
      assert.deepEqual(host.errors.map(String), []); assert.deepEqual(viewer.errors.map(String), []);
    } finally { await host.close(); await viewer?.close(); }
  }
});

// chaos-v16 Quà bất ngờ: Bà Chúa Kho's market opens after her words; players buy (and un-buy) from their pages until it
// closes on the room clock, and every page opens the same boxes and scores the same round.
async function giftRoom(net = withChannel) {
  const host = loadGame({}, { ...net, url: 'http://localhost/?kingo=gift' }), pages = [];
  host.fill('setup-season-name', 'Mùa quà'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-12-15'); host.fill('setup-rounds', '3'); host.fill('setup-duration', '55');
  submit(host, 'setup-form'); await settle();
  const code = host.storage()['vit-dua-room'];
  host.click('room-close'); host.click('skills-close');
  for (const name of ['An', 'Bình']) pages.push(loadGame({}, { ...net, url: `http://localhost/?phong=${code}&ten=${name}` }));
  const all = [host, ...pages], step = async (ms = 100) => { for (const g of all) g.advance(ms, 50); await new Promise(r => setTimeout(r, 25)); };
  for (let i = 0; i < 10; i++) await step();
  for (let i = 0; i < 40 && !duck(host, 0) ; i++) await step();
  duck(host, 0).click(); for (let i = 0; i < 40 && duck(pages[0], 1)?.disabled !== false; i++) await step();
  duck(pages[0], 1).click(); for (let i = 0; i < 60 && host.$('start').disabled; i++) await step();
  host.click('start');
  for (let i = 0; i < 60 && !all.every(g => g.$('god-card')); i++) await step();
  return { host, pages, all, step };
}
const buyButton = g => g.$('gift-buy');
const giftsOf = host => current(host).active.lineup.gifts;

test('chaos-v21 gift market: players buy and un-buy until it closes, and every page opens the same boxes on the treasure stage and scores the same round at 2 points', async () => {
  const { host, pages, all, step } = await giftRoom();
  try {
    assert.equal(current(host).active.engine, 'chaos-v23');
    assert.deepEqual(giftsOf(host), [false, false, false]);
    for (const g of all) assert.match(g.$('god-card').textContent, /BÀ CHÚA KHO MỞ KHO/);
    assert.equal(buyButton(pages[0]), null, 'no market while the god speaks');
    for (let i = 0; i < 90 && !pages.every(buyButton); i++) await step(); // past the god's words: the market is open
    for (const g of pages) assert.ok(buyButton(g), 'each player has the buy button');
    assert.equal(buyButton(host), null, 'the host only counts');
    buyButton(pages[0]).click(); buyButton(pages[1]).click();
    for (let i = 0; i < 5; i++) await step();
    assert.match(buyButton(pages[0]).textContent, /Đã mua/);
    buyButton(pages[1]).click(); for (let i = 0; i < 5; i++) await step(); // Bình un-buys …
    assert.deepEqual(giftsOf(host), [false, true, false]);
    key(pages[1], 'KeyG', 'g'); for (let i = 0; i < 5; i++) await step(); // … and buys again with G
    assert.deepEqual(giftsOf(host), [false, true, true]);
    assert.match(host.$('god-card').textContent, /2 người đã mua quà/);
    assert.match(buyButton(pages[0]).textContent, /Đã mua/);
    const seed = current(host).active.seed, V = host.window.DuckChaosEngineV23, boxes = [1, 2].map(d => V.giftBoxes.find(b => b.id === V.giftBoxFor(seed, d)));
    const opened = g => g.window.document.querySelectorAll('#god-card .gift-slot.open').length;
    for (let i = 0; i < 80 && !all.every(g => g.$('god-card').querySelector('.gift-stage')); i++) await step(); // the market closes: the stage
    for (const g of all) assert.equal(g.window.document.querySelectorAll('#god-card .gift-slot').length, 2, 'one sealed box per buyer');
    assert.equal(opened(host), 0, 'they open one by one, not at once');
    for (let i = 0; i < 80 && !all.every(g => opened(g) === 2); i++) await step(); // the boxes open
    for (const g of all) for (const b of boxes) assert.ok(g.$('god-card').textContent.includes(b.name), `${b.name} opens on every page`);
    const mine = pages[0].window.document.querySelectorAll('#god-card .gift-slot');
    assert.ok(mine[1].classList.contains('mine') && mine[1].textContent.includes(boxes[0].name), 'An\'s own box is ringed and opens last on An\'s page');
    assert.ok(all.every(g => g.$('god-card').hidden === false), 'all open before the 3-2-1');
    for (let i = 0; i < 1400 && !all.every(g => g.$('result-dialog').open); i++) await step();
    for (let i = 0; i < 20; i++) await step();
    const round = current(host).session.rounds[0], replay = current(host).raceReplays.at(-1);
    assert.equal(round.twist, 'gift');
    const an = round.entries.find(e => e.playerId === 'p1'), binh = round.entries.find(e => e.playerId === 'p2'), phu = round.entries.find(e => e.playerId === 'p0');
    assert.deepEqual([phu.gift, an.gift, binh.gift], [undefined, boxes[0].id, boxes[1].id]);
    assert.equal(round.price, 2);
    for (const e of round.entries) assert.equal(e.points, host.window.DuckTournament.roundPoints(3, e.rank, !!e.star, 5, 'gift', { gift: e.gift ?? null, price: 2 }));
    for (const g of all) assert.ok([...g.window.document.querySelectorAll('#result-content tbody tr')].some(tr => tr.textContent.includes(' = ') && tr.textContent.includes('−2')), 'the table shows the box buyer\'s sum');
    const table = tableOf(host);
    for (const g of all) { assert.match(g.$('result-content').textContent, /Bà Chúa Kho phát quà/); for (const b of boxes) assert.ok(g.$('result-content').textContent.includes(b.name)); }
    pages.forEach((g, k) => { assert.deepEqual(tableOf(g), table, `${['An', 'Bình'][k]} sees the host's table`); assert.equal(g.$('river').dataset.ended, sigOf(replay.lineup)); });
    assert.deepEqual([...host.errors, ...pages.flatMap(g => g.errors)].map(String), []);
  } finally { for (const g of all) await g.close(); }
});

test('chaos-v21 gift market over a slow line: a buy the host gets before the close counts everywhere, one that arrives after is refused and its page says so', async () => {
  const late = { beforeScripts(window) { // every message takes 600 ms, in order
    let line = Promise.resolve();
    window.BroadcastChannel = class extends Channel { postMessage(data) { const due = Date.now() + 600; line = line.then(() => new Promise(r => setTimeout(r, due - Date.now()))).then(() => { try { super.postMessage(data); } catch {} }); } };
  } };
  const { host, pages, all, step } = await giftRoom(late);
  try {
    const a = () => current(host).active;
    for (let i = 0; i < 400 && !(a() && buyButton(pages[0]) && buyButton(pages[1])); i++) await step();
    const closeAt = a().startAt - (3 + host.window.DuckChaosEngineV23.giftOpen) * 1000, nowOf = g => g.window.Date.now();
    while (nowOf(pages[1]) < closeAt - 2500) await step();
    buyButton(pages[1]).click(); // Bình: well before the close
    while (nowOf(pages[0]) < closeAt - 300) await step();
    buyButton(pages[0]).click(); // An: 300 ms before the close, 600 ms on the way
    for (let i = 0; i < 60; i++) await step();
    assert.deepEqual(giftsOf(host), [false, false, true], 'only the buy that arrived in time counts');
    assert.match(pages[0].$('god-card').textContent, /Chợ đóng trước khi máy chủ nhận/);
    for (let i = 0; i < 1400 && !all.every(g => g.$('result-dialog').open); i++) await step();
    for (let i = 0; i < 30; i++) await step();
    const table = tableOf(host), round = current(host).session.rounds[0];
    assert.deepEqual(round.entries.filter(e => e.gift).map(e => e.playerId), ['p2']);
    pages.forEach(g => assert.deepEqual(tableOf(g), table));
    assert.deepEqual([...host.errors, ...pages.flatMap(g => g.errors)].map(String), []);
  } finally { for (const g of all) await g.close(); }
});

// chaos-v23: 🍈 Ăn khế and 🐃 Chọi trâu open a market like Bà Chúa Kho's (user 2026-12-23). The host's player picks duck 0
// on the host page, the other players in turn on theirs (the last one is dealt).
// Firebase keeps no null field: a request pushed with `target: null` reaches the host without `target`.
const likeFirebase = { beforeScripts(window) { window.BroadcastChannel = class extends Channel { postMessage(data) { super.postMessage(data?.kind === 'request' ? JSON.parse(JSON.stringify(data, (k, v) => (v === null ? undefined : v))) : data); } }; } };
async function marketRoom(kingo, names) {
  const host = loadGame({}, { ...withChannel, url: `http://localhost/?kingo=${kingo}` }), pages = [];
  host.fill('setup-season-name', 'Mùa hội'); host.fill('setup-names', names.join('\n')); host.fill('setup-date', '2026-12-23'); host.fill('setup-rounds', '3'); host.fill('setup-duration', '55');
  submit(host, 'setup-form'); await settle();
  const code = host.storage()['vit-dua-room'];
  host.click('room-close'); host.click('skills-close');
  for (const name of names.slice(1)) pages.push(loadGame({}, { ...likeFirebase, url: `http://localhost/?phong=${code}&ten=${name}` }));
  const all = [host, ...pages], step = async (ms = 100) => { for (const g of all) g.advance(ms, 50); await new Promise(r => setTimeout(r, 25)); };
  for (let i = 0; i < 10; i++) await step();
  for (let i = 0; i < 40 && !duck(host, 0); i++) await step();
  duck(host, 0).click();
  for (let k = 0; k < pages.length - 1; k++) { for (let i = 0; i < 40 && duck(pages[k], k + 1)?.disabled !== false; i++) await step(); duck(pages[k], k + 1).click(); }
  for (let i = 0; i < 60 && host.$('start').disabled; i++) await step();
  host.click('start');
  for (let i = 0; i < 60 && !all.every(g => g.$('god-card')); i++) await step();
  return { host, pages, all, step };
}
const labelOf = (g, d) => g.window.document.querySelectorAll('#lanes .racer')[d].textContent;
const finish = async (all, step) => { for (let i = 0; i < 1600 && !all.every(g => g.$('result-dialog').open); i++) await step(); for (let i = 0; i < 20; i++) await step(); };

test('chaos-v23 Ăn khế: players switch to túi 12 gang until the market closes, every page shows the bags and scores the same round', async () => {
  const { host, pages, all, step } = await marketRoom('khe', ['Phú', 'An', 'Bình']);
  try {
    assert.equal(current(host).active.engine, 'chaos-v23');
    assert.deepEqual(giftsOf(host), [false, false, false], 'everyone starts with túi 3 gang');
    for (const g of all) assert.match(g.$('god-card').textContent, /CHIM THẦN/);
    assert.equal(buyButton(pages[0]), null, 'no market while the bird speaks');
    for (let i = 0; i < 90 && !pages.every(buyButton); i++) await step();
    assert.match(buyButton(pages[0]).textContent, /Túi 3 gang/);
    buyButton(pages[0]).click(); key(pages[1], 'KeyG', 'g');
    for (let i = 0; i < 5; i++) await step();
    assert.deepEqual(giftsOf(host), [false, true, true]);
    buyButton(pages[1]).click(); for (let i = 0; i < 5; i++) await step(); // Bình goes back to 3 gang …
    assert.deepEqual(giftsOf(host), [false, true, false]);
    buyButton(pages[1]).click(); for (let i = 0; i < 5; i++) await step(); // … and greedy again
    assert.deepEqual(giftsOf(host), [false, true, true]);
    assert.match(buyButton(pages[0]).textContent, /Túi 12 gang/);
    assert.match(host.$('god-card').textContent, /2 người may túi 12 gang/);
    assert.equal(buyButton(host), null, 'the host only counts');
    for (let i = 0; i < 80 && !all.every(g => /Chim thần cất cánh/.test(g.$('god-card').textContent)); i++) await step();
    for (const g of all) { assert.match(g.$('god-card').textContent, /Túi 12 gang: An, Bình/); for (const d of [1, 2]) assert.match(labelOf(g, d), /💰/); assert.doesNotMatch(labelOf(g, 0), /💰/); }
    assert.equal(buyButton(pages[0]), null, 'closed: no more switching');
    await finish(all, step);
    const round = current(host).session.rounds[0], replay = current(host).raceReplays.at(-1);
    assert.equal(round.twist, 'khe'); assert.deepEqual(round.bags, [1, 2]);
    for (const e of round.entries) assert.equal(e.points, host.window.DuckTournament.roundPoints(3, e.rank, !!e.star, 5, 'khe', { bag: e.duckId > 0 }));
    const table = tableOf(host);
    for (const g of all) assert.match(g.$('result-content').textContent, /Túi 12 gang/);
    pages.forEach(g => { assert.deepEqual(tableOf(g), table); assert.equal(g.$('river').dataset.ended, sigOf(replay.lineup)); });
    assert.deepEqual([...host.errors, ...pages.flatMap(g => g.errors)].map(String), []);
  } finally { for (const g of all) await g.close(); }
});

test('chaos-v23 Ăn khế: a page that draws no frame (a tab in the background) still tags the duck that took túi 12 gang', async () => {
  const { host, pages, all, step } = await marketRoom('khe', ['Phú', 'An', 'Bình']);
  const [an, binh] = pages, awake = async () => { for (const g of [host, an]) g.advance(100, 50); await new Promise(r => setTimeout(r, 25)); };
  try {
    for (let i = 0; i < 90 && !buyButton(an); i++) await step();
    buyButton(an).click(); // from here Bình's page only hears the host
    for (let i = 0; i < 20 && !giftsOf(host)[1]; i++) await awake();
    assert.deepEqual(giftsOf(host), [false, true, false]);
    for (let i = 0; i < 10 && !/💰/.test(labelOf(binh, 1)); i++) await settle();
    assert.match(labelOf(binh, 1), /💰 An/, "Bình's page tags An's duck");
    assert.doesNotMatch(labelOf(binh, 2), /💰/);
  } finally { for (const g of all) await g.close(); }
});
const duelsOf = host => current(host).active.lineup.duels;
const pickFor = (g, d) => g.window.document.querySelector(`#god-card .duel-pick[data-duck="${d}"]`);
test('chaos-v23 Chọi trâu: one kèo per person, first come first served, switch or cancel until the close, and the higher duck takes 3 points', async () => {
  const { host, pages, all, step } = await marketRoom('buffalo', ['Phú', 'An', 'Bình', 'Chi']);
  const [an, binh, chi] = pages;
  try {
    assert.equal(current(host).active.engine, 'chaos-v23');
    assert.deepEqual(duelsOf(host), [null, null, null, null]);
    for (const g of all) assert.match(g.$('god-card').textContent, /MỞ HỘI/);
    for (let i = 0; i < 90 && !pickFor(an, 2); i++) await step();
    assert.equal(pickFor(an, 1), null, 'nobody challenges themselves');
    assert.equal(pickFor(host, 2), null, 'the host only shows the kèo');
    pickFor(an, 2).click(); pickFor(chi, 2).click(); // An and Chi both go for Bình at once
    for (let i = 0; i < 8; i++) await step();
    const d = duelsOf(host), winner = d[1] === 2 ? 1 : 3, loser = winner === 1 ? 3 : 1, wPage = winner === 1 ? an : chi, lPage = winner === 1 ? chi : an;
    assert.equal(d[winner], 2, 'one of them got Bình'); assert.equal(d[loser], null, 'the other was refused: Bình is in one kèo only');
    assert.equal(pickFor(binh, 0), null, 'Bình is challenged: no buttons on their page');
    assert.match(binh.$('god-card').textContent, /đã thách bạn/);
    assert.equal(pickFor(lPage, 2).disabled, true, 'Bình shows as taken');
    pickFor(lPage, 0).click(); for (let i = 0; i < 5; i++) await step(); // the other one challenges Phú
    assert.equal(duelsOf(host)[loser], 0);
    assert.equal(pickFor(wPage, 0).disabled, true, 'Phú is taken now');
    pickFor(wPage, 2).click(); for (let i = 0; i < 5; i++) await step(); // a second tap cancels …
    assert.equal(duelsOf(host)[winner], null);
    pickFor(wPage, 2).click(); for (let i = 0; i < 5; i++) await step(); // … and a third takes Bình again
    assert.deepEqual(duelsOf(host), winner === 1 ? [null, 2, null, 0] : [null, 0, null, 2]);
    for (let i = 0; i < 80 && !all.every(g => /Hội đóng/.test(g.$('god-card').textContent)); i++) await step();
    for (const g of all) for (let k = 0; k < 4; k++) assert.match(labelOf(g, k), /🐃/, `duck ${k} shows its kèo`);
    assert.equal(pickFor(an, 0), null, 'closed: no more challenges');
    await finish(all, step);
    const round = current(host).session.rounds[0], replay = current(host).raceReplays.at(-1);
    assert.equal(round.twist, 'buffalo');
    assert.deepEqual(round.bouts, winner === 1 ? [[1, 2], [3, 0]] : [[1, 0], [3, 2]]);
    const rankOf = id => round.entries.find(e => e.duckId === id).rank;
    for (const e of round.entries) {
      const bout = round.bouts.find(b => b.includes(e.duckId)), rival = bout.find(x => x !== e.duckId);
      assert.equal(e.points, (4 - e.rank + 1 + (e.rank < rankOf(rival) ? 3 : -3)) * (e.star ? 2 : 1));
    }
    const table = tableOf(host);
    for (const g of all) assert.match(g.$('result-content').textContent, /thắng kèo/);
    pages.forEach(g => { assert.deepEqual(tableOf(g), table); assert.equal(g.$('river').dataset.ended, sigOf(replay.lineup)); });
    assert.deepEqual([...host.errors, ...pages.flatMap(g => g.errors)].map(String), []);
  } finally { for (const g of all) await g.close(); }
});

test('chaos-v23: the host page reloads in the middle of a market (chợ quà, Ăn khế, Chọi trâu) and goes on with the same race', async () => {
  for (const kingo of ['gift', 'khe', 'buffalo']) {
    const { host, pages, step } = await marketRoom(kingo, ['Phú', 'An', 'Bình']);
    let again = null, closed = false;
    try {
      for (let i = 0; i < 10; i++) await step(); // 1 s into the market
      const before = current(host).active;
      assert.ok(before.countdownLeft > 9, `${kingo}: still in the market (${before.countdownLeft})`);
      const saved = host.storage(); await host.close(); closed = true;
      again = loadGame(saved, { ...withChannel, url: 'http://localhost/' }); await settle();
      assert.equal(again.$('storage-warning').hidden, true, `${kingo}: ${again.$('storage-warning').textContent}`);
      assert.equal(current(again).active.id, before.id, `${kingo}: the same race`);
      assert.deepEqual(again.errors.map(String), []);
    } finally { if (!closed) await host.close(); for (const g of [again, ...pages]) await g?.close(); }
  }
});

// Long river (display only): pages sized like a laptop (view 800 px, world 2080 px, runway 1900 px).
const unsizes = []; // one per page (each stubs the shared prototype); undone last-first
const sizedRoom = { beforeScripts(window) { window.BroadcastChannel = Channel; unsizes.push(sizeRiver(window, { runway: 1900 })); } };
const shiftOf = el => parseFloat(/translate3d\((-?[\d.]+)px/.exec(el?.style.transform || '')?.[1] ?? 'NaN');
const camOf = game => -shiftOf(game.window.document.querySelector('.river-world'));
const framed = (x, share) => Math.max(0, Math.min(2080 - 800, x - 800 * share));

test("long river: a player's camera follows their own duck, the host's the leader, and from the sprint every page the leader", async () => {
  const host = loadGame({}, sizedRoom); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle(); host.click('room-close'); host.click('skills-close');
    const code = host.storage()['vit-dua-room'];
    viewer = loadGame({}, { ...sizedRoom, url: `http://localhost/?phong=${code}&ten=an` }); await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer); duck(viewer, 1).click(); await sync(host, viewer);
    host.click('start'); await sync(host, viewer, 100);
    const elapsed = () => current(host).active?.elapsed ?? 0, a = current(host).active;
    const sprint = host.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 55, a.seed, a.lineup).sprintStart;
    for (let i = 0; i < 400 && elapsed() < 20; i++) await sync(host, viewer, 500);
    const doc = page => page.window.document, lead = page => doc(page).querySelector('.racer.leading');
    const mine = doc(viewer).querySelector('.racer.mine');
    assert.ok(mine && lead(host) && lead(viewer));
    // The strip: one dot per duck on every page, the own one marked only on the player's page.
    const dots = page => [...doc(page).querySelectorAll('.race-map .map-dot')];
    for (const page of [host, viewer]) { assert.equal(doc(page).querySelector('.race-map').hidden, false); assert.equal(dots(page).length, 3); }
    assert.deepEqual(dots(viewer).map(d => d.classList.contains('mine')), [false, true, false], 'the player sees their own dot');
    assert.equal(dots(host).filter(d => d.classList.contains('mine')).length, 0, 'the host has no own dot');
    assert.ok(dots(viewer).every(d => /^translate3d\(-?[\d.]+px/.test(d.style.transform)), 'every dot placed');
    assert.ok(Math.abs(camOf(viewer) - framed(shiftOf(mine), .4)) < 40, `player: own duck at 40% (cam ${camOf(viewer)}, duck ${shiftOf(mine)})`);
    assert.ok(Math.abs(camOf(host) - framed(shiftOf(lead(host)), .62)) < 40, `host: leader at 62% (cam ${camOf(host)}, leader ${shiftOf(lead(host))})`);
    for (let i = 0; i < 400 && elapsed() < sprint + 2; i++) await sync(host, viewer, 250);
    assert.ok(elapsed() < 55, 'still racing');
    // (a round that drew Chú Cuội keeps the own duck framed through the sprint — see the next test)
    const fogged = doc(viewer).querySelector('.race-water').classList.contains('cuoi-fog');
    const want = fogged ? framed(shiftOf(mine), .4) : framed(shiftOf(lead(viewer)), .62);
    assert.ok(Math.abs(camOf(viewer) - want) < 40, `sprint: the player follows the ${fogged ? 'own duck in the fog' : 'leader'} (cam ${camOf(viewer)}, want ${want}, leader ${shiftOf(lead(viewer))}, rule ${current(host).active?.lineup?.rule})`);
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer?.close(); while (unsizes.length) unsizes.pop()(); }
});

// Review (long river): Chú Cuội's fog runs through the sprint, and in it the own duck must stay in view — so in the fog the
// sprint does not switch a player's camera to the (hidden) leader.
test("long river: in Chú Cuội's fog the sprint keeps a player's camera on their own duck", async () => {
  const host = loadGame({}, { ...sizedRoom, url: 'http://localhost/?kingo=cuoi' }); let viewer;
  try {
    host.fill('setup-season-name', 'Mùa'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-11-04'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle(); host.click('room-close'); host.click('skills-close');
    const code = host.storage()['vit-dua-room'];
    viewer = loadGame({}, { ...sizedRoom, url: `http://localhost/?phong=${code}&ten=an` }); await sync(host, viewer);
    duck(host, 0).click(); await sync(host, viewer); duck(viewer, 1).click(); await sync(host, viewer);
    host.click('start'); await sync(host, viewer, 100);
    const elapsed = () => current(host).active?.elapsed ?? 0, a = current(host).active;
    const sprint = host.window.DuckChaosEngineV23.createRace(['a', 'b', 'c'], 55, a.seed, a.lineup).sprintStart;
    for (let i = 0; i < 600 && elapsed() < sprint + 2; i++) await sync(host, viewer, 250);
    const doc = viewer.window.document, mine = doc.querySelector('.racer.mine');
    assert.ok(elapsed() < 55, 'still racing');
    assert.ok(doc.querySelector('.race-water').classList.contains('cuoi-fog'), "Chú Cuội's fog is up");
    assert.ok(Math.abs(camOf(viewer) - framed(shiftOf(mine), .4)) < 40, `fog sprint: the player still frames their own duck (cam ${camOf(viewer)}, duck ${shiftOf(mine)})`);
    assert.deepEqual([...host.errors, ...viewer.errors].map(String), []);
  } finally { await host.close(); await viewer?.close(); while (unsizes.length) unsizes.pop()(); }
});

// chaos-v21 (final review): a cast that reaches a page late swaps its race for one where a passive already fired in the
// page's past. The page still greys that duck's badge, so every screen shows the same spent passives as the host.
test('chaos-v21 on a slow line: every page greys the same passive badges as the host, even for casts that reach it late', async () => {
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 32; };
  const { scripts } = dealingList(['wings', 'wings', 'wings'], ['recharge', 'recharge', 'recharge']);
  const host = loadGame({}, { ...slowNet(rnd, 1200), scripts }), pages = []; // up to 1.2 s a message
  try {
    host.fill('setup-season-name', 'Mùa nội tại'); host.fill('setup-names', 'Phú\nAn\nBình'); host.fill('setup-date', '2026-12-22'); host.fill('setup-rounds', '2'); host.fill('setup-duration', '55');
    submit(host, 'setup-form'); await settle();
    const code = host.storage()['vit-dua-room'];
    host.click('room-close'); host.click('skills-close');
    for (const name of ['An', 'Bình']) pages.push(loadGame({}, { ...slowNet(rnd, 1200), scripts, url: `http://localhost/?phong=${code}&ten=${name}` }));
    const all = [host, ...pages], wait = ms => new Promise(r => setTimeout(r, ms));
    const step = async (ms = 100) => { for (const g of all) g.advance(ms, 50); await wait(25); };
    for (let i = 0; i < 20; i++) await step();
    for (let i = 0; i < 40 && host.$('start').disabled; i++) {
      const turn = host.window.document.querySelector('#players .player.selected')?.dataset.playerId, next = current(host).session.players.find(p => p.id === turn);
      const picker = pages.find((g, k) => next?.name === ['An', 'Bình'][k]) || host;
      [...picker.window.document.querySelectorAll('#duck-grid [data-duck-id]')].find(b => !b.disabled)?.click();
      for (let k = 0; k < 6; k++) await step();
    }
    host.click('start');
    const elapsed = () => current(host).active?.elapsed ?? 0;
    // Everyone casts between 8 s and 24 s; nothing else fires 🔋 after that (all three have cast before the auto-casts).
    for (let i = 0; i < 2000 && elapsed() < 38; i++) {
      if (elapsed() > 8 && elapsed() < 24) {
        for (const g of pages) { const cast = g.$('cast'); if (cast && !cast.hidden && !cast.disabled && rnd() < .1) cast.click(); }
        const chip = host.window.document.querySelector('#skill-reveal [data-duck-id][data-cast="ready"]');
        if (chip && rnd() < .1) chip.click();
      }
      await step();
    }
    const used = g => [...g.window.document.querySelectorAll('#lanes .racer-passive')].map(b => b.classList.contains('used'));
    assert.deepEqual(used(host), [true, true, true], 'every duck cast, so every 🔋 is spent on the host');
    for (const [k, g] of pages.entries()) assert.deepEqual(used(g), used(host), `${['An', 'Bình'][k]}'s page greys the same badges`);
    for (const g of all) assert.deepEqual(g.errors.map(String), []);
  } finally { await host.close(); for (const g of pages) await g.close(); }
});
