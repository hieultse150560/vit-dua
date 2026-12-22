const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../dist/tournament.js');
const completedAt = '2026-11-04T05:00:00.000Z';
const make = (count = 4, extra = {}) => T.createSession({ version: 2, names: Array.from({ length: count }, (_, i) => `Người ${i + 1}`), date: '2026-11-04', ...extra });
const picksFor = players => Object.fromEntries(players.map((player, index) => [player.id, index]));
const add = (session, order, id = `r${session.rounds.length + 1}`) => T.recordRound(session, { id, picks: picksFor(session.players), order, completedAt });

test('default daily tournament scores ten rounds exactly once and keeps past state unchanged', () => {
  let session = make(8);
  assert.equal(session.duration, 25);
  assert.equal(session.roundLimit, 10);
  const initial = session;
  for (let i = 0; i < 10; i++) {
    const prior = session;
    const order = Array.from({ length: 8 }, (_, index) => (index + i) % 8);
    session = add(session, order);
    assert.equal(prior.rounds.length, i);
    assert.equal(session.rounds[i].entries.reduce((sum, row) => sum + row.points, 0), 36);
  }
  assert.equal(initial.rounds.length, 0);
  const table = T.standings(session);
  assert.equal(table.reduce((sum, row) => sum + row.total, 0), 360);
  assert.ok(table.every(row => row.pointsByRound.length === 10));
  const repeated = T.recordRound(session, { id: 'r10' });
  assert.strictEqual(repeated, session);
  assert.throws(() => add(session, [0, 1, 2, 3, 4, 5, 6, 7], 'r11'));
  assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(session))), session);
});

test('picks must form one-to-one assignment; result order is a complete permutation', () => {
  const session = make(3);
  assert.equal(T.validatePicks(session.players, { p0: 2, p1: 0, p2: 1 }), true);
  for (const picks of [{ p0: 0, p1: 0, p2: 2 }, { p0: 0, p1: 1 }, { p0: 0, p1: 1, p2: 3 }, { p0: 0, p1: 1, p2: 2, p3: 3 }]) {
    assert.throws(() => T.validatePicks(session.players, picks));
  }
  for (const order of [[0, 0, 1], [0, 1], [0, 1, 3], [0, 1, ,]]) assert.throws(() => add(session, order));
  const result = T.recordRound(session, { id: 'one', picks: { p0: 2, p1: 0, p2: 1 }, order: [0, 1, 2], completedAt });
  assert.deepEqual(result.rounds[0].entries.map(row => [row.playerId, row.points]), [['p1', 3], ['p2', 2], ['p0', 1]]);
});

test('ordinary bottom two are resolved without a tiebreak and ties use competition ranks', () => {
  let session = make(4, { roundLimit: 2 });
  assert.equal(T.coffeeStatus(session).status, 'pending');
  session = add(session, [0, 1, 2, 3]);
  session = add(session, [0, 1, 3, 2]);
  assert.deepEqual(T.standings(session).map(row => row.rank), [1, 2, 3, 3]);
  assert.deepEqual(T.coffeeStatus(session), { status: 'resolved', coffeeIds: ['p2', 'p3'], tiedIds: [], slots: 0 });
  assert.throws(() => T.recordTiebreak(session, { id: 'tie', picks: { p2: 0, p3: 1 }, order: [0, 1], completedAt }));
});

test('all tied: bottom two of the extra race pay coffee without changing tournament points', () => {
  let session = make(3, { roundLimit: 3 });
  session = add(session, [0, 1, 2]);
  session = add(session, [1, 2, 0]);
  session = add(session, [2, 0, 1]);
  assert.deepEqual(T.coffeeStatus(session), { status: 'tie', coffeeIds: [], tiedIds: ['p0', 'p1', 'p2'], slots: 2 });
  const totals = T.standings(session);
  const prior = session;
  session = T.recordTiebreak(session, { id: 'tie1', picks: { p0: 1, p1: 2, p2: 0 }, order: [1, 2, 0], completedAt });
  assert.equal(prior.tiebreaks.length, 0);
  assert.deepEqual(T.coffeeStatus(session), { status: 'resolved', coffeeIds: ['p2', 'p1'], tiedIds: [], slots: 0 });
  assert.deepEqual(T.standings(session), totals);
  assert.ok(session.tiebreaks[0].entries.every(row => !Object.hasOwn(row, 'points')));
  assert.strictEqual(T.recordTiebreak(session, { id: 'tie1' }), session);
  assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(session))), session);
});

test('one fixed coffee payer plus a tie at cutoff chooses only the last tied racer', () => {
  let session = make(4, { roundLimit: 3 });
  session = add(session, [0, 1, 2, 3]);
  session = add(session, [1, 2, 0, 3]);
  session = add(session, [2, 0, 1, 3]);
  assert.deepEqual(T.coffeeStatus(session), { status: 'tie', coffeeIds: ['p3'], tiedIds: ['p0', 'p1', 'p2'], slots: 1 });
  session = T.recordTiebreak(session, { id: 'tie1', picks: { p0: 0, p1: 1, p2: 2 }, order: [2, 0, 1], completedAt });
  assert.deepEqual(T.coffeeStatus(session), { status: 'resolved', coffeeIds: ['p3', 'p1'], tiedIds: [], slots: 0 });
  assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(session))), session);
});

test('restoration rebuilds valid records and rejects altered scores, picks, ranks and duplicate rounds', () => {
  let session = make(4, { roundLimit: 3 });
  session = add(session, [0, 1, 2, 3]);
  const clone = () => JSON.parse(JSON.stringify(session));
  for (const alter of [
    data => { data.rounds[0].entries[0].points = 99; },
    data => { data.rounds[0].entries[0].duckId = data.rounds[0].entries[1].duckId; },
    data => { data.rounds[0].entries[0].rank = 2; },
    data => { data.players[0].id = 'unknown'; },
    data => { delete data.duration; },
    data => { data.rounds[0].completedAt = '2026-02-30T05:00:00.000Z'; },
    data => { data.rounds.push({ ...data.rounds[0], number: 2 }); },
    data => { data.rounds[0].number = 2; },
    data => { data.tiebreaks = [{ id: 'bad', number: 1, entries: [], completedAt }]; }
  ]) { const data = clone(); alter(data); assert.throws(() => T.validateSession(data)); }
  const data = clone(); data.unknown = 'discard';
  assert.deepEqual(T.validateSession(data), session);
});

test('setup validation rejects ambiguous names and invalid calendar/settings values', () => {
  assert.throws(() => T.createSession({ names: ['Phú', 'phú', 'An'], date: '2026-11-04' }));
  assert.throws(() => T.createSession({ names: ['Phú', 'Phu\u0301', 'An'], date: '2026-11-04' }));
  for (const options of [{ date: '2026-02-30' }, { roundLimit: 0 }, { roundLimit: 1.5 }, { duration: 9 }, { duration: 25.5 }]) assert.throws(() => make(3, options));
  assert.throws(() => make(2));
  assert.throws(() => make(101));
  assert.equal(make(100, { duration: 600, roundLimit: 100 }).players.length, 100);
  assert.equal(make(3, { date: '2028-02-29' }).date, '2028-02-29');
});

test('version 5 is the default (hope stars double any rank); unique daily last places owe 60k and 40k', () => {
  const created = T.createSession({ names: ['Phú', 'An', 'Bình'], date: '2026-11-04' });
  assert.equal(created.version, 5);
  let session = make(4, { version: 3, roundLimit: 1 });
  assert.deepEqual(T.coffeeStatus(session), { status: 'pending', coffeeIds: [], tiedIds: [], slots: 2, contributions: [] });
  session = add(session, [0, 1, 2, 3]);
  assert.deepEqual(T.coffeeStatus(session), {
    status: 'resolved', coffeeIds: ['p3', 'p2'], tiedIds: [], slots: 0,
    contributions: [
      { playerId: 'p3', amount: 60000, position: 'last' },
      { playerId: 'p2', amount: 40000, position: 'penultimate' }
    ]
  });
  assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(session))), session);
});

test('version 3 exactly two tied bottom players must race to decide 60k versus 40k', () => {
  let session = make(4, { version: 3, roundLimit: 2 });
  session = add(session, [0, 1, 2, 3]);
  session = add(session, [0, 1, 3, 2]);
  assert.deepEqual(T.coffeeStatus(session), { status: 'tie', coffeeIds: [], tiedIds: ['p2', 'p3'], slots: 2, contributions: [] });
  const totals = T.standings(session);
  assert.deepEqual(T.selectionOrder(session, 'tie'), ['p2', 'p3']);
  session = T.recordTiebreak(session, { id: 'cash-tie', picks: { p2: 0, p3: 1 }, order: [0, 1], completedAt });
  assert.deepEqual(T.coffeeStatus(session).contributions, [
    { playerId: 'p3', amount: 60000, position: 'last' },
    { playerId: 'p2', amount: 40000, position: 'penultimate' }
  ]);
  assert.deepEqual(T.selectionOrder(session, 'tie'), ['p2', 'p3']);
  assert.deepEqual(T.standings(session), totals);
  assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(session))), session);
  const legacy = { ...session, version: 2, tiebreaks: [] };
  assert.equal(T.coffeeStatus(legacy).status, 'resolved');
  assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(legacy))), legacy);
});

test('version 3 all tied uses reverse extra-race places; unique last only ties for 40k', () => {
  let all = make(3, { version: 3, roundLimit: 3 });
  all = add(all, [0, 1, 2]); all = add(all, [1, 2, 0]); all = add(all, [2, 0, 1]);
  assert.equal(T.coffeeStatus(all).slots, 2);
  all = T.recordTiebreak(all, { id: 'all', picks: { p0: 0, p1: 1, p2: 2 }, order: [1, 0, 2], completedAt });
  assert.deepEqual(T.coffeeStatus(all).contributions.map(row => [row.playerId, row.amount]), [['p2', 60000], ['p0', 40000]]);
  let cutoff = make(4, { version: 3, roundLimit: 3 });
  cutoff = add(cutoff, [0, 1, 2, 3]); cutoff = add(cutoff, [1, 2, 0, 3]); cutoff = add(cutoff, [2, 0, 1, 3]);
  assert.deepEqual(T.coffeeStatus(cutoff), {
    status: 'tie', coffeeIds: ['p3'], tiedIds: ['p0', 'p1', 'p2'], slots: 1,
    contributions: [{ playerId: 'p3', amount: 60000, position: 'last' }]
  });
  assert.deepEqual(T.selectionOrder(cutoff, 'tie'), ['p1', 'p0', 'p2']);
  cutoff = T.recordTiebreak(cutoff, { id: 'cutoff', picks: { p0: 0, p1: 1, p2: 2 }, order: [2, 0, 1], completedAt });
  assert.deepEqual(T.coffeeStatus(cutoff).contributions.map(row => [row.playerId, row.amount]), [['p3', 60000], ['p1', 40000]]);
  assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(cutoff))), cutoff);
});

test('selection follows last round worst to best, not accumulated scores', () => {
  let session = make(4, { version: 3, roundLimit: 4 });
  assert.deepEqual(T.selectionOrder(session), ['p0', 'p1', 'p2', 'p3']);
  session = add(session, [0, 1, 2, 3]);
  session = add(session, [0, 1, 2, 3]);
  session = add(session, [3, 2, 1, 0]);
  assert.equal(T.standings(session)[0].playerId, 'p0');
  assert.deepEqual(T.selectionOrder(session), ['p0', 'p1', 'p2', 'p3']);
  assert.deepEqual(T.selectionState(session, 'regular', {}), { order: ['p0', 'p1', 'p2', 'p3'], nextPlayerId: 'p0', chosenCount: 0 });
  assert.equal(T.selectionState(session, 'regular', { p0: 3, p1: 1 }).nextPlayerId, 'p2');
  assert.equal(T.selectionState(session, 'regular', { p0: 3, p1: 1, p2: 0, p3: 2 }).nextPlayerId, null);
  for (const picks of [{ p1: 0 }, { p0: 0, p2: 1 }, { p0: 0, p1: 0 }, { p0: 4 }, { p9: 0 }]) assert.throws(() => T.selectionState(session, 'regular', picks));
  const legacy = { ...session, version: 2 };
  assert.equal(T.selectionState(legacy, 'regular', { p3: 0 }).nextPlayerId, 'p0');
  assert.throws(() => T.selectionOrder(session, 'invalid'));
});

// ---- Ngôi sao hy vọng (session version 4) ----
const people = count => Array.from({ length: count }, (_, i) => `Người ${i + 1}`);
const v4 = (count, extra = {}) => T.createSession({ names: people(count), date: '2026-11-04', version: 4, ...extra });
const v5 = (count, extra = {}) => T.createSession({ names: people(count), date: '2026-11-04', ...extra });
const starRound = (session, order, stars, id = `r${session.rounds.length + 1}`) => T.recordRound(session, { id, picks: picksFor(session.players), order, completedAt, stars });

test('new sessions default to v5', () => {
  assert.equal(v5(3).version, 5);
  assert.throws(() => v5(3, { version: 6 }));
});

test('v5: a hope star doubles the round points at any rank', () => {
  const s = starRound(v5(7), [0, 1, 2, 3, 4, 5, 6], ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  assert.deepEqual(s.rounds[0].entries.map(e => e.points), [14, 12, 10, 8, 6, 4, 2]);
  const three = starRound(v5(3), [0, 1, 2], ['p2']);
  assert.deepEqual(three.rounds[0].entries.map(e => e.points), [3, 2, 2], 'even last place doubles');
  assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(s))), s, 'saved v5 stars round-trip');
  assert.ok(T.starAvailable(v5(3), 'p0'));
});

test('v4 (older days): star doubles top-half points only and never subtracts', () => {
  const s = starRound(v4(7), [0, 1, 2, 3, 4, 5, 6], ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  assert.deepEqual(s.rounds[0].entries.map(e => e.points), [14, 12, 10, 4, 3, 2, 1]);
  assert.ok(s.rounds[0].entries.every(e => e.star === true));
  const plain = starRound(v4(7), [0, 1, 2, 3, 4, 5, 6], []);
  assert.ok(plain.rounds[0].entries.every(e => !('star' in e)));
});

test('v4 three players: only rank 1 doubles', () => {
  const s = starRound(v4(3), [0, 1, 2], ['p0', 'p1', 'p2']);
  assert.deepEqual(s.rounds[0].entries.map(e => e.points), [6, 2, 1]);
});

test('one star per player per day', () => {
  let s = v4(4);
  assert.equal(T.starAvailable(s, 'p0'), true);
  s = starRound(s, [0, 1, 2, 3], ['p0']);
  assert.equal(T.starAvailable(s, 'p0'), false);
  assert.equal(T.starAvailable(s, 'p1'), true);
  assert.throws(() => starRound(s, [0, 1, 2, 3], ['p0']), /sao/i);
  assert.throws(() => starRound(s, [0, 1, 2, 3], ['p1', 'p1']), /sao/i);
  assert.throws(() => starRound(s, [0, 1, 2, 3], ['p9']), /sao/i);
});

test('the last regular round forces every unused star', () => {
  let s = T.createSession({ names: ['A', 'B', 'C', 'D'], date: '2026-11-04', duration: 30, roundLimit: 3 });
  const order = [0, 1, 2, 3], picks = Object.fromEntries(s.players.map((p, i) => [p.id, i]));
  const play = stars => { s = T.recordRound(s, { id: `r${s.rounds.length + 1}`, picks, order, completedAt: '2026-11-04T05:00:00.000Z', stars }); };
  assert.equal(T.starForced(s, 'p0'), false, 'round 1 of 3: free choice');
  play(['p0']);
  assert.equal(T.starForced(s, 'p1'), false, 'round 2 of 3: free choice');
  play([]);
  assert.equal(T.starForced(s, 'p1'), true, 'last round: unused star is forced');
  assert.equal(T.starForced(s, 'p0'), false, 'already spent');
  assert.equal(T.starForced(T.createSession({ version: 3, names: ['A', 'B', 'C'], date: '2026-11-04', duration: 30, roundLimit: 1 }), 'p0'), false, 'v3 days have no stars');
});

test('v3 session rejects stars and keeps old points', () => {
  const s = T.createSession({ version: 3, names: people(3), date: '2026-11-04' });
  assert.equal(T.starAvailable(s, 'p0'), false);
  assert.throws(() => starRound(s, [0, 1, 2], ['p0']), /sao/i);
  assert.deepEqual(starRound(s, [0, 1, 2], []).rounds[0].entries.map(e => e.points), [3, 2, 1]);
});

test('saved v4 session with stars round-trips through validateSession', () => {
  const s = starRound(starRound(v4(4), [0, 1, 2, 3], ['p1']), [3, 2, 1, 0], ['p3']);
  const saved = JSON.parse(JSON.stringify(s));
  assert.deepEqual(T.validateSession(saved), s);
  const badPoints = JSON.parse(JSON.stringify(s)); badPoints.rounds[0].entries[1].points = 3;
  assert.throws(() => T.validateSession(badPoints));
  const badFlag = JSON.parse(JSON.stringify(s)); badFlag.rounds[0].entries[1].star = 'yes';
  assert.throws(() => T.validateSession(badFlag));
  const twice = JSON.parse(JSON.stringify(s)); twice.rounds[1].entries.find(e => e.playerId === 'p1').star = true;
  assert.throws(() => T.validateSession(twice));
  const v3 = T.createSession({ version: 3, names: people(3), date: '2026-11-04' });
  const v3Saved = JSON.parse(JSON.stringify(starRound(v3, [0, 1, 2], []))); v3Saved.rounds[0].entries[0].star = true; v3Saved.rounds[0].entries[0].points = 6;
  assert.throws(() => T.validateSession(v3Saved));
});

test('tiebreak cannot carry stars', () => {
  const base = starRound(v4(4, { roundLimit: 2 }), [0, 1, 2, 3], []);
  const level = starRound(base, [1, 0, 3, 2], []);
  assert.equal(T.coffeeStatus(level).status, 'tie');
  const ids = T.coffeeStatus(level).tiedIds;
  const players = level.players.filter(p => ids.includes(p.id));
  const picks = Object.fromEntries(players.map((p, i) => [p.id, i]));
  const done = T.recordTiebreak(level, { id: 't1', picks, order: players.map((_, i) => i), completedAt, stars: [players[0].id] });
  assert.ok(done.tiebreaks[0].entries.every(e => !('star' in e)));
  const saved = JSON.parse(JSON.stringify(done)); saved.tiebreaks[0].entries[0].star = true;
  assert.throws(() => T.validateSession(saved));
});

test('stars change who pays, and doubled totals can force a tiebreak', () => {
  const r1 = [1, 0, 2, 3], r2 = [3, 2, 1, 0];
  const plain = starRound(starRound(v4(4, { roundLimit: 2 }), r1, []), r2, []);
  assert.deepEqual(T.standings(plain).map(r => [r.playerId, r.total]).sort(), [['p0', 4], ['p1', 6], ['p2', 5], ['p3', 5]]);
  assert.ok(T.coffeeStatus(plain).coffeeIds.includes('p0'));
  const starred = starRound(starRound(v4(4, { roundLimit: 2 }), r1, ['p0']), r2, []);
  assert.equal(T.standings(starred).find(r => r.playerId === 'p0').total, 7);
  const status = T.coffeeStatus(starred);
  assert.ok(!status.coffeeIds.includes('p0'));
  assert.equal(status.status, 'tie');
  assert.deepEqual([...status.tiedIds].sort(), ['p2', 'p3']);
});

test('comeback luck: from round 2, the bottom half gets luck 1 and the bottom quarter luck 2; ties share a level', () => {
  let s = v5(7);
  assert.deepEqual(Object.values(T.luckLevels(s)), [0, 0, 0, 0, 0, 0, 0], 'no luck before any round');
  s = starRound(s, [0, 1, 2, 3, 4, 5, 6], []);
  assert.deepEqual(T.luckLevels(s), { p0: 0, p1: 0, p2: 0, p3: 1, p4: 1, p5: 2, p6: 2 });
  let tied = v5(4, { roundLimit: 3 });
  tied = T.recordRound(tied, { id: 'a', picks: picksFor(tied.players), order: [0, 1, 2, 3], completedAt });
  tied = T.recordRound(tied, { id: 'b', picks: picksFor(tied.players), order: [3, 2, 1, 0], completedAt });
  assert.deepEqual(Object.values(T.luckLevels(tied)), [0, 0, 0, 0], 'everyone tied: nobody trails');
});

test('kì ngộ twist: a reverse round scores the finish backwards, points2 doubles, both survive a save', () => {
  let session = make(4, { version: 5 });
  const twisted = (s, order, twist, stars = []) => T.recordRound(s, { id: `r${s.rounds.length + 1}`, picks: picksFor(s.players), order, completedAt, stars, twist });
  session = twisted(session, [0, 1, 2, 3], 'reverse');
  assert.equal(session.rounds[0].twist, 'reverse');
  assert.deepEqual(session.rounds[0].entries.map(e => [e.rank, e.points]), [[1, 1], [2, 2], [3, 3], [4, 4]], 'the last duck gets the top points');
  assert.deepEqual(T.selectionOrder(session), ['p0', 'p1', 'p2', 'p3'], 'the fewest points pick first: the duck that came first');
  session = twisted(session, [3, 2, 1, 0], 'points2', ['p0']);
  assert.deepEqual(session.rounds[1].entries.map(e => e.points), [8, 6, 4, 2 * 2], 'every points doubled; the star doubles again');
  assert.equal(T.roundPoints(4, 1, false, 5, 'reverse'), 1);
  assert.equal(T.roundPoints(4, 4, true, 4, 'reverse'), 8, 'a version-4 star reads the reversed place');
  const saved = JSON.parse(JSON.stringify(session));
  assert.deepEqual(T.validateSession(saved).rounds.map(r => r.twist), ['reverse', 'points2']);
  assert.throws(() => T.validateSession({ ...saved, rounds: [{ ...saved.rounds[0], twist: 'points2' }, saved.rounds[1]] }), /điểm/);
  assert.throws(() => T.validateSession({ ...saved, rounds: [{ ...saved.rounds[0], twist: 'chaos' }, saved.rounds[1]] }), /kì ngộ/i);
  assert.throws(() => twisted(session, [0, 1, 2, 3], 'chaos'), /kì ngộ/i);
  assert.equal(add(make(4, { version: 5 }), [0, 1, 2, 3]).rounds[0].twist, undefined, 'a plain round has none');
});

// chaos-v16 surprise score kì ngộ: the hidden value (place, jar factor, boxes) rides in the round record.
const v16Round = (s, order, twist, extra = {}, stars = []) => T.recordRound(s, { id: `r${s.rounds.length + 1}`, picks: picksFor(s.players), order, completedAt, stars, twist, ...extra });
const points = s => s.rounds.at(-1).entries.map(e => e.points);
const roundTrip = s => assert.deepEqual(T.validateSession(JSON.parse(JSON.stringify(s))), s);

test('Số đỏ: the red place scores x3, a star doubles it again', () => {
  let s = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'lucky', { place: 3 });
  assert.deepEqual(points(s), [5, 4, 9, 2, 1]);
  assert.equal(s.rounds[0].place, 3);
  s = v16Round(s, [0, 1, 2, 3, 4], 'lucky', { place: 3 }, ['p2']);
  assert.deepEqual(points(s), [5, 4, 18, 2, 1]);
  roundTrip(s);
  assert.equal(T.roundPoints(5, 1, false, 5, 'lucky', { place: 1 }), 15);
});

test('Lý Thông: the thief place swaps round points with the winner, stars after the swap', () => {
  let s = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'thief', { place: 4 });
  assert.deepEqual(points(s), [2, 4, 3, 5, 1]);
  s = v16Round(s, [0, 1, 2, 3, 4], 'thief', { place: 4 }, ['p0']);
  assert.deepEqual(points(s), [4, 4, 3, 5, 1], 'the winner\'s star doubles the stolen-down points');
  assert.deepEqual(T.selectionOrder(s), ['p4', 'p3', 'p2', 'p1', 'p0'], 'the pick order still follows places');
  roundTrip(s);
});

test('Hũ nhân: x1, x2, x3 or ÷2, ÷3 rounded up, stars after the jar', () => {
  const jar = (f, stars = []) => points(v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'jar', { jar: f }, stars));
  assert.deepEqual(jar(1), [5, 4, 3, 2, 1]);
  assert.deepEqual(jar(2), [10, 8, 6, 4, 2]);
  assert.deepEqual(jar(3), [15, 12, 9, 6, 3]);
  assert.deepEqual(jar(-2), [3, 2, 2, 1, 1]);
  assert.deepEqual(jar(-3), [2, 2, 1, 1, 1]);
  assert.deepEqual(jar(-2, ['p0']), [6, 2, 2, 1, 1]);
  roundTrip(v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'jar', { jar: -3 }));
});

test('Quà bất ngờ: a box costs 1, points boxes add theirs, the star never doubles a box', () => {
  const gifts = { p4: 'loss', p0: 'godluck', p1: 'gold', p2: 'doze' };
  const s = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'gift', { gifts }, ['p0']);
  assert.deepEqual(points(s), [10 + 5 - 1, 4 + 6 - 1, 3 - 1, 2, 1 - 1 - 2]);
  assert.deepEqual(s.rounds[0].entries.map(e => e.gift ?? null), ['godluck', 'gold', 'doze', null, 'loss']);
  roundTrip(s);
  assert.equal(T.roundPoints(5, 5, false, 5, 'gift', { gift: 'loss' }), -2, 'a round can go below zero');
  assert.deepEqual(T.giftBoxIds.slice(0, 15), ['gold', 'lixi', 'godluck', 'rocket', 'carp', 'shield', 'clover', 'balloon', 'empty', 'loss', 'doze', 'bolt', 'turtle', 'hook', 'swap'], 'every chaos-v16 box still scores');
});

test('Quà bất ngờ chaos-v20: 💰 +8, 💎 +12, 💸 −4 at price 2, river boxes score nothing themselves, the star doubles the whole round', () => {
  assert.equal(T.roundPoints(5, 5, false, 5, 'gift', { gift: 'vault', price: 2 }), 1 - 2 + 8);
  assert.equal(T.roundPoints(5, 5, true, 5, 'gift', { gift: 'fortune', price: 2 }), (1 - 2 + 12) * 2);
  assert.equal(T.roundPoints(5, 5, false, 5, 'gift', { gift: 'bust', price: 2 }), 1 - 2 - 4);
  assert.equal(T.roundPoints(5, 1, false, 5, 'gift', { gift: 'dragon', price: 2 }), 5 - 2);
  assert.equal(T.giftBoxIds.length, 19);
  const s = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'gift', { gifts: { p0: 'dragon', p1: 'vault', p3: 'fortune', p4: 'bust' }, price: 2 });
  assert.deepEqual(points(s), [5 - 2, 4 - 2 + 8, 3, 2 - 2 + 12, 1 - 2 - 4]);
  roundTrip(s);
});

test('Quà bất ngờ chaos-v17: a box costs 2, the star doubles the whole round (below zero too); a round with no price is a v16 one', () => {
  const gifts = { p4: 'loss', p0: 'godluck', p1: 'gold', p2: 'doze' };
  const s = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'gift', { gifts, price: 2 }, ['p0']);
  assert.deepEqual(points(s), [(5 - 2 + 5) * 2, 4 - 2 + 6, 3 - 2, 2, 1 - 2 - 2]);
  assert.equal(s.rounds[0].price, 2);
  roundTrip(s);
  assert.equal(T.roundPoints(5, 5, false, 5, 'gift', { gift: 'loss', price: 2 }), -3);
  assert.equal(T.roundPoints(5, 5, true, 5, 'gift', { gift: 'loss', price: 2 }), -6, 'a starred round below zero doubles too');
  assert.equal(T.roundPoints(5, 2, true, 5, 'gift', { gift: 'gold', price: 2 }), (4 - 2 + 6) * 2);
  assert.equal(T.roundPoints(5, 2, true, 5, 'gift', { gift: null, price: 2 }), 8, 'no box: the star doubles as always');
  const neg = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'gift', { gifts, price: 2 }, ['p4']);
  assert.equal(points(neg)[4], -6);
  roundTrip(neg);
  const one = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'gift', { gifts, price: 1 });
  assert.ok(!('price' in one.rounds[0]), 'price 1 is the v16 default and is not stored');
  assert.deepEqual(points(one), points(v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'gift', { gifts })));
  const base = make(5, { version: 5 }), order = [0, 1, 2, 3, 4];
  assert.throws(() => v16Round(base, order, 'gift', { gifts, price: 3 }), /kì ngộ/i);
  assert.throws(() => v16Round(base, order, 'lucky', { place: 2, price: 2 }), /kì ngộ/i);
  const saved = JSON.parse(JSON.stringify(s));
  assert.throws(() => T.validateSession({ ...saved, rounds: [{ ...saved.rounds[0], price: 1 }] }), /điểm|kì ngộ/i, 'the price is part of the score');
});

test('chaos-v18 Ông Tơ: each group scores the rounded-up average of its points, the star doubles its own share', () => {
  const s = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'thread', { groups: [[0, 3], [1, 2, 4]] }, ['p0']);
  assert.deepEqual(points(s), [Math.ceil((5 + 2) / 2) * 2, 3, 3, 4, 3]);
  assert.deepEqual(s.rounds[0].groups, [[0, 3], [1, 2, 4]]);
  roundTrip(s);
  assert.equal(T.roundPoints(5, 1, false, 5, 'thread', { mates: [1, 4] }), 4);
  assert.deepEqual(T.shareFor(s.rounds[0], 4), { mates: [2, 3, 5] });
  const pairs = v16Round(make(4, { version: 5 }), [3, 2, 1, 0], 'thread', { groups: [[0, 1], [2, 3]] });
  assert.deepEqual(points(pairs), [4, 4, 2, 2], 'ducks 3 and 2 took 1st and 2nd: 4 and 3 share ⌈3.5⌉');
});

test('chaos-v18 Sơn Tinh – Thủy Tinh: the side with the higher average gets +2 each, a tie gets nothing', () => {
  const won = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'sides', { water: [0, 1] }, ['p1']);
  assert.deepEqual(points(won), [5 + 2, (4 + 2) * 2, 3, 2, 1]);
  roundTrip(won);
  const sonWins = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'sides', { water: [3, 4] });
  assert.deepEqual(points(sonWins), [7, 6, 5, 2, 1], 'Sơn (5+4+3)/3 = 4 beats Thủy (2+1)/2');
  const tie = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'sides', { water: [1, 3] });
  assert.deepEqual(points(tie), [5, 4, 3, 2, 1], '(4+2)/2 = (5+3+1)/3: no bonus');
  assert.deepEqual(T.shareFor(won.rounds[0], 0), { bonus: 2 });
  assert.deepEqual(T.shareFor(won.rounds[0], 4), { bonus: 0 });
});

test('chaos-v18 Thạch Sanh: the hero gets +2, the star doubles it', () => {
  const s = v16Round(make(5, { version: 5 }), [0, 1, 2, 3, 4], 'ogre', { hero: 3 }, ['p3']);
  assert.deepEqual(points(s), [5, 4, 3, (2 + 2) * 2, 1]);
  assert.equal(s.rounds[0].hero, 3);
  roundTrip(s);
  assert.deepEqual(T.shareFor(s.rounds[0], 3), { bonus: 2 });
  assert.deepEqual(T.shareFor(s.rounds[0], 0), { bonus: 0 });
});

test('chaos-v18 records refuse groups, sides or a hero that do not fit the round', () => {
  const base = make(5, { version: 5 }), order = [0, 1, 2, 3, 4];
  for (const groups of [[[0, 1], [2, 3]], [[0, 1, 2, 3, 4]], [[0, 1], [2], [3, 4]], [[0, 1], [1, 2, 3, 4]], [[0, 1], [2, 3, 5]], [[0, 1], [2, 3], [4]], 'x'])
    assert.throws(() => v16Round(base, order, 'thread', { groups }), /kì ngộ/i, JSON.stringify(groups));
  assert.throws(() => v16Round(make(4, { version: 5 }), [0, 1, 2, 3], 'thread', { groups: [[0, 1, 2], [3]] }), /kì ngộ/i);
  assert.throws(() => v16Round(make(4, { version: 5 }), [0, 1, 2, 3], 'thread', { groups: [[0, 1, 2], [3, 0]] }), /kì ngộ/i);
  for (const water of [[], [0], [0, 1, 2, 3], [0, 0], [5, 1], null])
    assert.throws(() => v16Round(base, order, 'sides', { water }), /kì ngộ/i, JSON.stringify(water));
  for (const hero of [5, -1, 1.5, null]) assert.throws(() => v16Round(base, order, 'ogre', { hero }), /kì ngộ/i, String(hero));
  assert.throws(() => v16Round(base, order, 'thread', { groups: [[0, 1], [2, 3, 4]], hero: 1 }), /kì ngộ/i);
  assert.throws(() => v16Round(base, order, 'points2', { water: [0, 1] }), /kì ngộ/i);
  const saved = JSON.parse(JSON.stringify(v16Round(base, order, 'thread', { groups: [[0, 3], [1, 2, 4]] })));
  assert.throws(() => T.validateSession({ ...saved, rounds: [{ ...saved.rounds[0], groups: [[0, 1], [2, 3, 4]] }] }), /điểm/, 'the groups are part of the score');
  const stray = { ...saved.rounds[0], entries: saved.rounds[0].entries.map((e, i) => (i ? e : { ...e, duckId: 99 })) };
  assert.throws(() => T.validateSession({ ...saved, rounds: [stray] }), err => !(err instanceof TypeError), 'a duck outside the groups is refused, not a crash');
  const hero = JSON.parse(JSON.stringify(v16Round(base, order, 'ogre', { hero: 3 })));
  assert.throws(() => T.validateSession({ ...hero, rounds: [{ ...hero.rounds[0], hero: 2 }] }), /điểm/);
});

test('surprise score records refuse values out of range or tampered', () => {
  const base = make(5, { version: 5 }), order = [0, 1, 2, 3, 4];
  assert.throws(() => v16Round(base, order, 'lucky', { place: 0 }), /kì ngộ/i);
  assert.throws(() => v16Round(base, order, 'lucky', { place: 6 }), /kì ngộ/i);
  assert.throws(() => v16Round(base, order, 'thief', { place: 1 }), /kì ngộ/i);
  assert.throws(() => v16Round(base, order, 'jar', { jar: 4 }), /kì ngộ/i);
  assert.throws(() => v16Round(base, order, 'gift', { gifts: { p0: 'ruby' } }), /quà/i);
  assert.throws(() => v16Round(base, order, 'gift', { gifts: { p9: 'gold' } }), /quà/i);
  assert.throws(() => v16Round(base, order, 'points2', { gifts: { p0: 'gold' } }), /quà/i);
  assert.throws(() => v16Round(base, order, 'jar', { jar: 2, place: 3 }), /kì ngộ/i);
  const saved = JSON.parse(JSON.stringify(v16Round(base, order, 'gift', { gifts: { p0: 'gold' } })));
  const tampered = { ...saved, rounds: [{ ...saved.rounds[0], entries: saved.rounds[0].entries.map((e, i) => i === 0 ? { ...e, points: e.points + 1 } : e) }] };
  assert.throws(() => T.validateSession(tampered), /điểm/);
  const moved = { ...saved, rounds: [{ ...saved.rounds[0], entries: saved.rounds[0].entries.map((e, i) => i === 1 ? { ...e, gift: 'gold', points: 4 + 6 - 1 } : e) }] };
  assert.ok(T.validateSession(moved), 'a second buyer is just another valid box');
  const stray = JSON.parse(JSON.stringify(v16Round(base, order, 'lucky', { place: 2 })));
  assert.throws(() => T.validateSession({ ...stray, rounds: [{ ...stray.rounds[0], entries: stray.rounds[0].entries.map((e, i) => i === 0 ? { ...e, gift: 'gold' } : e) }] }), /quà/i);
});
