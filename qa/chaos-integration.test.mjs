import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadGame } from './harness.mjs';

const require = createRequire(import.meta.url);
const T = require('../dist/tournament.js');
const S = require('../dist/seasons.js');
const Legacy = require('../dist/race-engine.js');
const A = require('../dist/duck-art.js');
const KEY = 'vit-dua-seasons-v3';
const OLD_KEY = 'vit-dua-club-v2';
const names = ['Phú', 'Hiếu', 'An', 'Bình', 'Chi', 'Dũng', 'Lan'];
const plain = value => JSON.parse(JSON.stringify(value));
const state = game => JSON.parse(game.storage()[KEY]);
const current = game => { const s = state(game); return s.sessions.find(e => e.session.id === s.currentId); };
const noErrors = game => assert.deepEqual(game.errors.map(String), []);

function setup(game, rounds = 10) {
  game.fill('setup-season-name', 'Mùa thiên phú');
  game.fill('setup-names', names.join('\n'));
  game.fill('setup-date', '2026-11-04');
  game.fill('setup-rounds', String(rounds));
  game.fill('setup-duration', '55');
  game.$('setup-form').dispatchEvent(new game.window.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(game.$('setup-error').textContent, '');
  assert.equal(game.$('setup-dialog').open, false);
}

function chooseAll(game) {
  const e = current(game);
  for (const id of T.selectionOrder(e.session, e.type)) {
    if (current(game).picks[id] !== undefined) continue;
    const selected = game.window.document.querySelector('#players .selected');
    assert.equal(selected?.dataset.playerId, id);
    const card = [...game.$('duck-grid').querySelectorAll('button')].find(b => !b.disabled);
    assert.ok(card);
    card.click();
  }
  assert.equal(game.$('start').disabled, false);
}

// Slow-motion twists stretch a 25 s race in real time; 60 s always covers it.
function runRound(game) { game.click('start'); game.advance(120000, 50); }
function activeFixture({ version = 3, engine, elapsed = 8, seed = 24680, roundLimit = 2 } = {}) {
  const session = T.createSession({ version, names, date: '2026-11-04', duration: 25, roundLimit });
  const season = version === 3 ? S.createSeason({ name: 'Trận đang dở', names, date: session.date }) : null;
  const envelope = {
    seasonId: season?.id ?? null, session, type: 'regular', stage: 'picking',
    picks: Object.fromEntries(session.players.map((p, i) => [p.id, i])),
    active: { id: `active-${version}`, seed, elapsed, countdownLeft: 0, ...(engine ? { engine } : {}) }
  };
  return { version: 3, currentId: session.id, currentSeasonId: season?.id ?? null, seasons: season ? [season] : [], sessions: [envelope] };
}

test('duck cards show the skill and trait dealt for this round; the race uses exactly that lineup', async () => {
  const game = loadGame(); let restored;
  try {
    setup(game);
    const cards = [...game.$('duck-grid').querySelectorAll('button')];
    assert.equal(cards.length, 7);
    const lineup = current(game).lineup, V3 = game.window.DuckChaosEngineV20;
    for (let id = 0; id < cards.length; id++) {
      assert.ok(cards[id].querySelector('.skill-tag').textContent.includes(V3.skills.find(s => s.id === lineup.skills[id]).name));
      assert.ok(cards[id].querySelector('.talent-tag').textContent.includes(V3.traits.find(t => t.id === lineup.traits[id]).name));
    }
    assert.equal(game.$('skill-reveal').querySelectorAll('[data-skill-id]').length, 0);
    assert.equal(current(game).active, null);
    cards[0].click(); cards[1].click();
    const shown = [...game.$('duck-grid').querySelectorAll('.skill-tag')].map(n => n.textContent);
    restored = loadGame(game.storage());
    assert.deepEqual(current(restored).picks, { p0: 0, p1: 1 });
    assert.deepEqual([...restored.$('duck-grid').querySelectorAll('.skill-tag')].map(n => n.textContent), shown, 'a reload shows the same deal');
    assert.equal(restored.$('skill-reveal').querySelectorAll('[data-skill-id]').length, 0);
    assert.equal(restored.$('start').disabled, true);
    chooseAll(restored); restored.click('start');
    assert.equal(current(restored).active.engine, 'chaos-v20');
    assert.equal(restored.$('selection').hidden, true);
    assert.equal(restored.$('track').hidden, false);
    const revealed = [...restored.$('skill-reveal').querySelectorAll('[data-skill-id]')];
    assert.equal(revealed.length, 7);
    const active = current(restored).active;
    assert.deepEqual(revealed.map(n => n.dataset.skillId), plain(lineup.skills), 'the race reveals the skills that were on the cards');
    noErrors(game); noErrors(restored);
  } finally { await game.close(); if (restored) await restored.close(); }
});

test('F5 mid-race preserves revealed skills, event chronology, result and one-time scoring', async () => {
  const game = loadGame(); let restored, after;
  try {
    setup(game); chooseAll(game); game.click('start'); game.advance(11500, 50);
    const saved = game.storage(), original = current(game).active;
    const originalSkills = [...game.$('skill-reveal').querySelectorAll('[data-skill-id]')].map(n => n.dataset.skillId);
    restored = loadGame(saved);
    assert.equal(restored.$('resume-overlay').hidden, false);
    assert.deepEqual(current(restored).active, original);
    assert.deepEqual([...restored.$('skill-reveal').querySelectorAll('[data-skill-id]')].map(n => n.dataset.skillId), originalSkills);
    const visible = [...restored.$('event-history').querySelectorAll('[data-event-time]')];
    assert.ok(visible.every(n => Number(n.dataset.eventTime) <= original.elapsed + 1e-8), `future events must not be exposed (at ${original.elapsed}: ${visible.filter(n => Number(n.dataset.eventTime) > original.elapsed).map(n => n.dataset.eventTime + ' ' + n.textContent).join(' | ')})`);
    const ids = visible.map(n => n.dataset.eventId);
    assert.equal(new Set(ids).size, ids.length, 'restoration must not duplicate prior events');
    game.advance(100000, 50); restored.click('resume-overlay');
    assert.match(restored.$('arena-label').textContent, /ĐANG ĐUA/, 'resuming an in-flight race restores its running heading');
    assert.doesNotMatch(restored.$('sprint-label').textContent, /TẠM DỪNG/, 'resuming clears the paused race caption');
    assert.equal(restored.$('restore-notice').hidden, true, 'the resume notice disappears once racing resumes');
    restored.advance(100000, 50);
    const round = current(restored).session.rounds[0];
    assert.deepEqual(round.entries, current(game).session.rounds[0].entries);
    assert.deepEqual(round.entries.map(e => e.points), [7, 6, 5, 4, 3, 2, 1]);
    assert.equal(current(restored).raceReplays.length, 1);
    assert.deepEqual(current(restored).raceReplays[0], { id: round.id, seed: original.seed, engine: 'chaos-v20', lineup: original.lineup });
    restored.advance(100000);
    assert.equal(current(restored).session.rounds.length, 1);
    after = loadGame(restored.storage());
    assert.deepEqual(current(after).session.rounds[0].entries, round.entries);
    assert.equal(T.standings(current(after).session).reduce((sum, row) => sum + row.total, 0), 28);
    const expectedQueue = [...round.entries].reverse().map(e => e.playerId);
    restored.click('result-next');
    assert.deepEqual([...restored.$('players').querySelectorAll('[data-player-id]')].map(n => n.dataset.playerId), expectedQueue);
    assert.equal(restored.$('skill-reveal').querySelectorAll('[data-skill-id]').length, 0, 'next picking phase does not retain former skill assignments');
    noErrors(game); noErrors(restored); noErrors(after);
  } finally { await game.close(); if (restored) await restored.close(); if (after) await after.close(); }
});

test('pre-update active season race keeps legacy simulation, then next round opts into new mechanics', async () => {
  const fixture = activeFixture();
  const expected = Legacy.createRace(names.map((_, id) => A.name(id)), 25, fixture.sessions[0].active.seed);
  const game = loadGame({ [KEY]: JSON.stringify(fixture) });
  try {
    assert.equal(current(game).active.engine, undefined);
    assert.equal(game.$('skill-reveal').querySelectorAll('[data-skill-id]').length, 0);
    game.click('resume-overlay'); game.advance(100000, 50);
    assert.deepEqual(current(game).session.rounds[0].entries.map(e => e.duckId), expected.results.map(r => r.id));
    assert.equal(current(game).raceReplays?.length ?? 0, 0);
    game.click('result-next'); chooseAll(game); game.click('start');
    assert.equal(current(game).active.engine, 'chaos-v20');
    noErrors(game);
  } finally { await game.close(); }
});

test('old coffee v2 session retains legacy engine for new rounds and original storage backup', async () => {
  const fixture = activeFixture({ version: 2 });
  const old = { version: 2, currentId: fixture.currentId, sessions: fixture.sessions.map(({ seasonId, ...e }) => e) };
  const encoded = JSON.stringify(old), game = loadGame({ [OLD_KEY]: encoded });
  try {
    game.click('resume-overlay'); game.advance(100000, 50);
    game.click('result-next'); chooseAll(game); game.click('start');
    assert.equal(current(game).active.engine, undefined);
    assert.equal(game.$('skill-reveal').querySelectorAll('[data-skill-id]').length, 0);
    assert.equal(game.storage()[OLD_KEY], encoded);
    assert.equal(state(game).seasons.length, 0);
    noErrors(game);
  } finally { await game.close(); }
});

test('unsupported in-flight engine version is not silently rerolled or overwritten', async () => {
  const fixture = activeFixture({ engine: 'chaos-v999' }), encoded = JSON.stringify(fixture);
  const game = loadGame({ [KEY]: encoded });
  try {
    assert.equal(game.$('storage-warning').hidden, false);
    assert.equal(game.storage()[KEY], encoded);
    assert.equal(game.$('setup-dialog').open, true);
    noErrors(game);
  } finally { await game.close(); }
});

test('ten seven-player chaos rounds retain daily points and only assess60k/40k after resolution', async () => {
  const game = loadGame();
  try {
    setup(game);
    for (let round = 0; round < 10; round++) {
      chooseAll(game); runRound(game);
      assert.equal(current(game).session.rounds.length, round + 1);
      assert.equal(current(game).raceReplays.length, round + 1);
      const s = state(game), summary = S.summary(s.seasons[0], [current(game).session]);
      if (round < 9) {
        assert.equal(summary.assessed, 0);
        game.click('result-next');
      }
    }
    if (T.coffeeStatus(current(game).session).status === 'tie') {
      game.click('result-next'); chooseAll(game); runRound(game);
      assert.equal(current(game).session.tiebreaks.length, 1);
    }
    const e = current(game), s = state(game), status = T.coffeeStatus(e.session);
    assert.equal(status.status, 'resolved');
    // 10 rounds × 28, plus the last round's forced stars doubling everyone's points (v5 stars double any rank).
    assert.equal(T.standings(e.session).reduce((sum, row) => sum + row.total, 0), 280 + 28);
    assert.deepEqual(status.contributions.map(c => c.amount), [60000, 40000]);
    const summary = S.summary(s.seasons[0], [e.session]);
    assert.equal(summary.assessed, 100000);
    assert.equal(summary.paid, 0);
    assert.equal(summary.outstanding, 100000);
    const again = loadGame(game.storage());
    try {
      assert.deepEqual(current(again).raceReplays, e.raceReplays);
      assert.equal(S.summary(state(again).seasons[0], [current(again).session]).assessed, 100000);
      noErrors(again);
    } finally { await again.close(); }
    noErrors(game);
  } finally { await game.close(); }
});

// The draw keeps two cycles (user, 2026-12-21): the score kì ngộ come in about 40% of the regular rounds and cycle among
// themselves; the rest cycle on their own. Inside a family a rule comes back only once every other rule of that family
// that could come in that race has come since the cycle began. A tiebreak (mild only) may repeat early, which starts the
// family's next cycle. No room here, so no gift. At most 3 regular rounds a day get a mild kì ngộ (user, 2026-12-22);
// once a day has 3, a mild one can't come in its regular rounds.
const SCORE = ['gift', 'jar', 'points2', 'lucky', 'thief'];
function checkCycles(game, days) {
  const rules = game.window.DuckChaosEngineV20.dayRules.filter(r => r.id !== 'ogre' && r.id !== 'gift');
  const live = rules.map(r => r.id), mild = new Set(rules.filter(r => !r.big).map(r => r.id));
  const seen = { true: new Set(), false: new Set() }, order = days.flatMap(d => d.races.map(r => r.lineup.rule)).join(',');
  let previous = null;
  for (const { races, last = null, ties = new Set() } of days) {
    let reversed = false, mildToday = 0;
    for (const r of races) {
      const id = r.lineup.rule, score = SCORE.includes(id), family = seen[score], tie = ties.has(r.id), capped = !tie && mildToday >= 3;
      assert.ok(!(capped && mild.has(id)), `a 4th mild kì ngộ in a day: ${order}`);
      if (family.has(id)) {
        const could = live.filter(x => SCORE.includes(x) === score && x !== previous && !(x === 'reverse' && reversed) && !(r.id === last && ['points2', 'jar'].includes(x)) && !(capped && mild.has(x)));
        assert.ok(tie || could.every(x => family.has(x)), `${id} came back early: ${order}`);
        family.clear();
      }
      family.add(id); previous = id; if (id === 'reverse') reversed = true; if (!tie && mild.has(id)) mildToday++;
    }
  }
}
const lastRoundId = day => day.session.rounds.length === day.session.roundLimit ? day.session.rounds.at(-1).id : null;

test('a day draws the score kì ngộ and the rest from their own cycles: none repeats while fresh ones of its kind could come', async () => {
  const game = loadGame({}, { url: 'http://localhost/' }); // no ?kingo: the host draws each race's kì ngộ
  try {
    setup(game);
    for (let round = 0; round < 10; round++) { chooseAll(game); runRound(game); if (round < 9) game.click('result-next'); }
    const day = current(game);
    assert.equal(day.raceReplays.length, 10);
    checkCycles(game, [{ races: day.raceReplays, last: lastRoundId(day) }]);
    noErrors(game);
  } finally { await game.close(); }
});

test('the kì ngộ cycle runs across the season\'s days: none repeats until every one that can come has come', async () => {
  const game = loadGame({}, { url: 'http://localhost/' });
  try {
    setup(game);
    for (let round = 0; round < 10; round++) { chooseAll(game); runRound(game); game.click('result-next'); }
    if (current(game).type === 'tie') { chooseAll(game); runRound(game); game.click('result-next'); }
    const day1 = current(game);
    game.click('new-day'); game.fill('setup-date', '2026-11-05');
    game.$('setup-form').dispatchEvent(new game.window.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(game.$('setup-error').textContent, '');
    for (let round = 0; round < 8; round++) { chooseAll(game); runRound(game); if (round < 7) game.click('result-next'); }
    const day2 = current(game);
    checkCycles(game, [
      { races: day1.raceReplays, last: lastRoundId(day1), ties: new Set(day1.session.tiebreaks.map(t => t.id)) },
      { races: day2.raceReplays, last: lastRoundId(day2) }
    ]);
    assert.ok(![...day1.raceReplays, ...day2.raceReplays].some(r => r.lineup.rule === 'gift'), 'no room: no gift');
    noErrors(game);
  } finally { await game.close(); }
});

// chaos-v16: Số đỏ, Lý Thông and Hũ nhân score the round from the race's hidden value, which the round keeps.
for (const [rule, key] of [['lucky', 'place'], ['thief', 'place'], ['jar', 'jar']]) {
  test(`kì ngộ ${rule}: the round records its hidden value and scores by it`, async () => {
    const game = loadGame({}, { url: `http://localhost/?kingo=${rule}` });
    try {
      setup(game, 3);
      chooseAll(game); runRound(game);
      const e = current(game), round = e.session.rounds[0], replay = e.raceReplays.at(-1);
      assert.equal(replay.engine, 'chaos-v20');
      assert.equal(replay.lineup.rule, rule);
      assert.equal(round.twist, rule);
      assert.ok(round[key] !== undefined, `${key} kept`);
      for (const entry of round.entries) assert.equal(entry.points, T.roundPoints(round.entries.length, entry.rank, !!entry.star, e.session.version, rule, { place: round.place ?? null, jar: round.jar ?? null }));
      assert.ok(T.validateSession(plain(e.session)));
      const shown = game.$('result-content').textContent, kids = [...game.$('result-content').children].map(c => c.className);
      assert.ok(kids.indexOf('twist-reveal') >= 0 && kids.indexOf('twist-reveal') < kids.indexOf('result-table-wrap'), `the god's reveal comes before the table (after a photo finish card): ${kids}`);
      if (rule === 'lucky') assert.ok(shown.includes(`Ông Địa chấm số đỏ: hạng ${round.place}`), shown);
      if (rule === 'thief') assert.ok(shown.includes(`Lý Thông núp ở hạng ${round.place}`), shown);
      if (rule === 'jar') assert.ok(shown.includes(`Táo Quân mở hũ: ${round.jar > 0 ? `×${round.jar}` : `÷${-round.jar}`}`), shown);
      if (rule === 'jar') assert.ok([2, 3, -2, -3].includes(round.jar), `chaos-v19: the jar never holds ×1 (${round.jar})`);
      const marked = [...game.window.document.querySelectorAll('#result-content tbody tr.twist-row')].length;
      assert.equal(marked, rule === 'lucky' ? 1 : rule === 'thief' ? 2 : 0, 'the rows the god touched light up');
      const top = Math.max(...round.entries.map(x => x.points)), winner = round.entries.find(x => x.points === top);
      assert.equal(game.$('result-title').textContent, names[Number(winner.playerId.slice(1))], 'the title names the round\'s top scorer');
      noErrors(game);
    } finally { await game.close(); }
  });
}

test('jar and double points never come in the last round, the gift market never without a room', async () => {
  const game = loadGame({}, { url: 'http://localhost/' });
  try {
    setup(game);
    const rules = [];
    for (let round = 0; round < 10; round++) { rules.push(current(game).rule); chooseAll(game); runRound(game); if (round < 9) game.click('result-next'); }
    assert.ok(!['jar', 'points2'].includes(rules[9]), rules.join(','));
    assert.ok(!rules.includes('gift'), rules.join(','));
    noErrors(game);
  } finally { await game.close(); }
});

test('saved chaos-v1 active race restores with chaos-v1 and keeps its recap', async () => {
  const C1 = require('../dist/chaos-engine.js');
  const fixture = activeFixture({ engine: 'chaos-v1', roundLimit: 3 }), envelope = fixture.sessions[0];
  const ducks = names.map((_, id) => A.name(id));
  const done = C1.createRace(ducks, 25, 1357);
  envelope.session = T.recordRound(envelope.session, { id: 'v1-done', picks: envelope.picks, order: done.results.map(r => r.id), completedAt: '2026-11-04T05:00:00.000Z' });
  envelope.raceReplays = [{ id: 'v1-done', seed: 1357, engine: 'chaos-v1' }];
  const expected = C1.createRace(ducks, 25, envelope.active.seed);
  const game = loadGame({ [KEY]: JSON.stringify(fixture) });
  try {
    assert.equal(current(game).active.engine, 'chaos-v1');
    game.click('resume-overlay'); game.advance(100000, 50);
    const rounds = current(game).session.rounds;
    assert.deepEqual(rounds[1].entries.map(e => e.duckId), expected.results.map(r => r.id));
    assert.deepEqual(current(game).raceReplays.map(r => r.engine), ['chaos-v1', 'chaos-v1']);
    assert.ok(game.$('result-content').querySelector('.race-recap'), 'fresh v1 result keeps its recap');
    game.window.document.querySelector('#round-progress button').click();
    const recap = game.$('result-content').querySelector('.race-recap');
    assert.ok(recap, 'older v1 replay still opens');
    assert.ok(recap.textContent.includes(C1.talentFor(0).name), 'v1 recap still lists talents');
    game.click('result-next'); game.click('next'); chooseAll(game); game.click('start');
    assert.equal(current(game).active.engine, 'chaos-v20');
    noErrors(game);
  } finally { await game.close(); }
});

test('new races carry a weather that the river shows', async () => {
  const game = loadGame();
  try {
    setup(game); chooseAll(game); game.click('start');
    const active = current(game).active;
    assert.equal(active.engine, 'chaos-v20');
    const race = game.window.DuckChaosEngineV20.createRace(names.map((_, id) => A.name(id)), 55, active.seed, active.lineup); // the lineup carries the day rule, which can change the weather
    assert.ok(game.$('weather-label').textContent.includes(race.weather.name));
    assert.ok(game.window.document.querySelector('.race-water').classList.contains(`weather-${race.weather.id}`));
    assert.ok(game.$('map-name').textContent.includes(race.map.name.toUpperCase()), 'the river header names the map');
    assert.ok(game.window.document.querySelector('.race-water').classList.contains(`map-${race.map.id}`));
    noErrors(game);
  } finally { await game.close(); }
});

test('the end-of-day summary hands out titles from the day\'s races', async () => {
  const game = loadGame();
  try {
    setup(game, 2);
    for (let round = 0; round < 2; round++) { chooseAll(game); runRound(game); if (round === 0) game.click('result-next'); }
    if (T.coffeeStatus(current(game).session).status === 'tie') { game.click('result-next'); chooseAll(game); runRound(game); }
    game.click('result-next');
    const awards = game.$('result-content').querySelector('.day-awards');
    assert.ok(awards, 'summary has a titles section');
    const cards = [...awards.querySelectorAll('.award-card')];
    assert.ok(cards.length >= 1);
    assert.ok(cards.every(card => names.some(n => card.textContent.includes(n))), 'each title names a player');
    noErrors(game);
  } finally { await game.close(); }
});

// chaos-v14 cá chép vượt Vũ Môn: a picking round saved before the fast lanes existed gets a fresh deal, so the kì ngộ
// is not announced over a river without them (only while nobody has picked yet).
test('a carp round saved with an older lineup (no fast lanes) is dealt again before anyone picks', async () => {
  const game = loadGame({}, { url: 'http://localhost/?kingo=carp' }); let restored;
  try {
    setup(game);
    assert.equal(current(game).rule, 'carp');
    assert.equal(current(game).lineup.fast.length, 2);
    const s = state(game), e = s.sessions.find(x => x.session.id === s.currentId); delete e.lineup.fast;
    restored = loadGame({ ...game.storage(), [KEY]: JSON.stringify(s) }, { url: 'http://localhost/?kingo=carp' });
    assert.equal(current(restored).lineup.fast.length, 2, 'dealt again with its fast lanes');
    assert.equal(restored.window.document.querySelectorAll('.duck-card.fast').length, 0, 'not on the cards: the kì ngộ is a secret until the start');
    noErrors(game); noErrors(restored);
  } finally { await game.close(); if (restored) await restored.close(); }
});

// Sơn Tinh – Thủy Tinh (user, 2026-12-22: "a cũng k biết phe nào khi đua"): every duck wears its side the whole race, on
// its name tag, its lane and its dot on the strip map, not only while its side's window is open.
test('Sơn Tinh – Thủy Tinh: each duck shows its side on its name tag, its lane and its map dot for the whole race', async () => {
  const game = loadGame({}, { url: 'http://localhost/?kingo=sides' });
  try {
    setup(game, 3);
    chooseAll(game); game.click('start'); game.advance(16000, 50);
    const doc = game.window.document, water = current(game).active && game.window.DuckChaosEngineV20.createRace(names.map((_, i) => `V${i}`), 25, current(game).active.seed, current(game).active.lineup).water;
    assert.ok(Array.isArray(water) && water.length, 'a sides race');
    const racers = [...doc.querySelectorAll('#lanes .racer')], lanes = [...doc.querySelectorAll('#lanes .lane')], dots = [...doc.querySelectorAll('.race-map .map-dot')];
    racers.forEach((r, id) => {
      const thuy = water.includes(id), label = r.querySelector('.racer-label').textContent;
      assert.ok(label.startsWith(thuy ? '🌊' : '⛰️'), `duck ${id}'s tag shows its side: ${label}`);
      assert.ok(lanes[id].classList.contains(thuy ? 'side-thuy' : 'side-son'), `duck ${id}'s lane`);
      assert.ok(dots[id].classList.contains(thuy ? 'side-thuy' : 'side-son'), `duck ${id}'s map dot`);
    });
    const bar = game.$('rule-label').textContent;
    assert.ok(bar.includes('🌊 Thủy Tinh: ') && bar.includes('⛰️ Sơn Tinh: '), `the bar names both teams all race: ${bar}`);
    noErrors(game);
  } finally { await game.close(); }
});
