import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadGame } from './harness.mjs';

const require = createRequire(import.meta.url);
const T = require('../dist/tournament.js');
const S = require('../dist/seasons.js');
const KEY = 'vit-dua-seasons-v3';
const OLD_KEY = 'vit-dua-club-v2';
const state = game => JSON.parse(game.storage()[KEY]);
const current = game => { const store = state(game); return store.sessions.find(entry => entry.session.id === store.currentId); };
const noErrors = game => assert.deepEqual(game.errors.map(String), []);
const plain = value => JSON.parse(JSON.stringify(value));
const submit = (game, id) => game.$(id).dispatchEvent(new game.window.Event('submit', { bubbles: true, cancelable: true }));

function setup(game, rounds = 10, date = '2026-11-04') {
  assert.equal(game.$('setup-dialog').open, true);
  if (game.$('setup-season-name')) game.fill('setup-season-name', 'Mùa thử nghiệm');
  if (game.$('season-name')) game.fill('season-name', 'Mùa thử nghiệm');
  game.fill('setup-names', 'Phú\nAn\nBình');
  game.fill('setup-date', date);
  game.fill('setup-rounds', String(rounds));
  game.fill('setup-duration', '55');
  submit(game, 'setup-form');
  assert.equal(game.$('setup-error').textContent, '');
  assert.equal(game.$('setup-dialog').open, false);
  assert.equal(state(game).version, 3);
  assert.equal(current(game).session.version, 5);
}

const duck = (game, id) => game.window.document.querySelector(`#duck-grid [data-duck-id="${id}"]`);
const player = (game, id) => game.window.document.querySelector(`#players [data-player-id="${id}"]`);

function chooseAll(game) {
  const envelope = current(game);
  const order = game.window.DuckTournament.selectionOrder(envelope.session, envelope.type);
  for (const id of order) {
    if (current(game).picks[id] !== undefined) continue;
    const selected = game.window.document.querySelector('#players .selected');
    assert.equal(selected?.dataset.playerId, id, 'only the next queued player is active');
    const available = [...game.$('duck-grid').querySelectorAll('button')].find(button => !button.disabled && !button.classList.contains('claimed'));
    assert.ok(available, `an unclaimed duck exists for ${id}`);
    available.click();
    assert.notEqual(current(game).picks[id], undefined);
  }
  assert.equal(game.$('start').disabled, false);
}

function runRound(game) { game.click('start'); game.advance(120000, 50); }
function completeDay(game, rounds) {
  for (let i = 0; i < rounds; i++) {
    chooseAll(game); runRound(game);
    assert.equal(current(game).session.rounds.length, i + 1);
    if (i < rounds - 1) game.click('result-next');
  }
  if (game.window.DuckTournament.coffeeStatus(current(game).session).status === 'tie') {
    game.click('result-next'); chooseAll(game); runRound(game);
  }
  assert.equal(game.window.DuckTournament.coffeeStatus(current(game).session).status, 'resolved');
}

test('selection queue cannot be skipped; random chooses one turn, undo reverses one choice, F5 preserves prefix', async () => {
  const game = loadGame(); let restored;
  try {
    setup(game);
    assert.equal(player(game, 'p0').disabled, false);
    assert.equal(player(game, 'p1').disabled, true);
    assert.equal(player(game, 'p2').disabled, true);
    player(game, 'p2').dispatchEvent(new game.window.MouseEvent('click', { bubbles: true }));
    assert.equal(game.window.document.querySelector('#players .selected')?.dataset.playerId, 'p0');
    duck(game, 0).click();
    assert.deepEqual(current(game).picks, { p0: 0 });
    game.click('random-picks');
    assert.equal(Object.keys(current(game).picks).length, 3, 'random chooses only the current player, then the last duck is dealt');
    const undo = game.$('undo-pick') || game.$('undo-last-pick');
    assert.ok(undo && !undo.disabled);
    undo.click();
    assert.deepEqual(current(game).picks, { p0: 0 });
    restored = loadGame(game.storage());
    assert.deepEqual(current(restored).picks, { p0: 0 });
    assert.equal(restored.window.document.querySelector('#players .selected')?.dataset.playerId, 'p1');
    chooseAll(restored); runRound(restored);
    const lastRound = current(restored).session.rounds[0];
    const expected = [...lastRound.entries].sort((a,b) => b.rank - a.rank).map(e => e.playerId);
    restored.click('result-next');
    const rendered = [...restored.$('players').querySelectorAll('[data-player-id]')].map(e => e.dataset.playerId);
    assert.deepEqual(rendered, expected);
    assert.equal(restored.window.document.querySelector('#players .selected')?.dataset.playerId, expected[0]);
    assert.equal(player(restored, expected.at(-1)).disabled, true, 'prior winner must wait until everyone else chooses');
    noErrors(game); noErrors(restored);
  } finally { await game.close(); if (restored) await restored.close(); }
});

test('ten rounds score once, daily contributions total100k, reload retains totals and same in-flight outcome', async () => {
  const game = loadGame(); let restored;
  try {
    setup(game); chooseAll(game); game.click('start'); game.advance(10500, 50);
    const saved = game.storage(); restored = loadGame(saved);
    assert.equal(restored.$('resume-overlay').hidden, false);
    assert.equal(current(restored).active.seed, current(game).active.seed);
    game.advance(100000, 50); restored.click('resume-overlay'); restored.advance(100000, 50);
    assert.deepEqual(current(restored).session.rounds[0].entries, current(game).session.rounds[0].entries);
    restored.click('result-next');
    for (let round = 1; round < 10; round++) {
      chooseAll(restored); runRound(restored);
      assert.equal(current(restored).session.rounds.length, round + 1);
      restored.advance(5000);
      assert.equal(current(restored).session.rounds.length, round + 1);
      if (round < 9) restored.click('result-next');
    }
    if (restored.window.DuckTournament.coffeeStatus(current(restored).session).status === 'tie') {
      restored.click('result-next'); chooseAll(restored); runRound(restored);
    }
    const session = current(restored).session;
    // 10 rounds × 6, plus the last round's forced stars doubling everyone's points.
    assert.equal(restored.window.DuckTournament.standings(session).reduce((sum, r) => sum + r.total, 0), 60 + 6);
    const status = restored.window.DuckTournament.coffeeStatus(session);
    assert.equal(status.status, 'resolved');
    assert.deepEqual(plain(status.contributions.map(c => c.amount).sort((a,b) => a-b)), [40000,60000]);
    const again = loadGame(restored.storage());
    try {
      assert.deepEqual(plain(again.window.DuckTournament.coffeeStatus(current(again).session).contributions), plain(status.contributions));
      noErrors(again);
    } finally { await again.close(); }
    noErrors(game); noErrors(restored);
  } finally { await game.close(); if (restored) await restored.close(); }
});

test('legacy v2 active race migrates without changing seed, awarding money, or overwriting original backup', async () => {
  const session = T.createSession({ version: 2, names: ['Phú','An','Bình'], date: '2026-11-04', duration: 25, roundLimit: 1 });
  assert.equal(session.version, 2);
  const legacy = { version: 2, currentId: session.id, sessions: [{ session, type: 'regular', stage: 'picking', picks: {p0:0,p1:1,p2:2}, active: {id:'legacy-running',seed:24680,elapsed:7,countdownLeft:0} }] };
  const original = JSON.stringify(legacy), game = loadGame({[OLD_KEY]:original});
  try {
    assert.equal(game.storage()[OLD_KEY], original);
    assert.equal(current(game).seasonId, null);
    assert.equal(current(game).active.seed, 24680);
    assert.equal(game.$('resume-overlay').hidden, false);
    game.click('resume-overlay'); game.advance(100000,50);
    assert.equal(current(game).session.rounds.length, 1);
    assert.equal(game.storage()[OLD_KEY], original);
    assert.equal(state(game).seasons.length, 0);
    noErrors(game);
  } finally { await game.close(); }
});

test('exactly two tied last-place players must race to distinguish60k and40k before ledger accrual', async () => {
  const season = S.createSeason({name:'Hai người đồng điểm', names:['Phú','An','Bình'], date:'2026-11-04'});
  let session = T.createSession({names:['Phú','An','Bình'], date:'2026-11-04', duration:25, roundLimit:2});
  const picks = {p0:0,p1:1,p2:2};
  session = T.recordRound(session,{id:'tie-r1',picks,order:[0,1,2],completedAt:'2026-11-04T05:00:00.000Z'});
  session = T.recordRound(session,{id:'tie-r2',picks,order:[0,2,1],completedAt:'2026-11-04T05:01:00.000Z'});
  const fixture = {version:3,currentId:session.id,currentSeasonId:season.id,seasons:[season],sessions:[{seasonId:season.id,session,type:'regular',stage:'result',picks,active:null}]};
  const game = loadGame({[KEY]:JSON.stringify(fixture)});
  try {
    assert.equal(game.window.DuckTournament.coffeeStatus(current(game).session).status,'tie');
    assert.equal(game.window.DuckSeasons.summary(state(game).seasons[0],[current(game).session]).assessed,0);
    game.click('final-summary');
    assert.equal(game.$('players').querySelectorAll('button').length,2);
    chooseAll(game); runRound(game);
    const result = current(game).session;
    assert.equal(result.rounds.length,2);
    assert.equal(result.tiebreaks.length,1);
    assert.deepEqual(T.standings(result).map(row=>row.total),[6,3,3]);
    const contributions = T.coffeeStatus(result).contributions;
    assert.equal(contributions[0].playerId,result.tiebreaks[0].entries.at(-1).playerId);
    assert.equal(contributions[0].amount,60000);
    assert.equal(contributions[1].amount,40000);
    assert.equal(game.window.DuckSeasons.summary(state(game).seasons[0],[result]).assessed,100000);
    noErrors(game);
  } finally {await game.close();}
});

test('two days accumulate a season fund, paid receipts persist, close starts a clean new season and archives remain accessible', async () => {
  let game = loadGame();
  try {
    setup(game, 1);
    assert.equal(game.$('new-day').disabled,true);
    assert.equal(game.$('close-season').disabled,true);
    const firstSeasonId = state(game).seasons[0].id;
    completeDay(game,1); game.click('result-close');
    const firstDayId = current(game).session.id;
    assert.equal(game.$('new-day').disabled,false);
    assert.equal(game.$('close-season').disabled,false);
    assert.equal(game.$('season-assessed').textContent,'100.000đ');
    assert.equal(game.$('season-paid').textContent,'0đ');
    assert.equal(game.$('season-outstanding').textContent,'100.000đ');
    game.click('season-fund');
    let receipt = game.$('fund-content').querySelector('input[data-receipt-key]');
    const receiptKey = receipt.dataset.receiptKey;
    assert.equal(receipt.checked,false);
    const summary = () => {const saved=state(game);return S.summary(saved.seasons.find(s=>s.id===firstSeasonId),saved.sessions.filter(e=>e.seasonId===firstSeasonId).map(e=>e.session));};
    const receiptAmount = summary().items.find(i=>i.key===receiptKey).amount;
    receipt.checked=true;receipt.dispatchEvent(new game.window.Event('change',{bubbles:true}));
    assert.equal(summary().paid,receiptAmount);
    assert.equal(summary().outstanding,100000-receiptAmount);
    receipt=game.$('fund-content').querySelector(`[data-receipt-key="${receiptKey}"]`);
    receipt.checked=false;receipt.dispatchEvent(new game.window.Event('change',{bubbles:true}));
    assert.equal(summary().paid,0);
    receipt=game.$('fund-content').querySelector(`[data-receipt-key="${receiptKey}"]`);
    receipt.checked=true;receipt.dispatchEvent(new game.window.Event('change',{bubbles:true}));
    game.click('fund-close');
    const saved = game.storage(); await game.close(); game=loadGame(saved);
    assert.equal(summary().paid,receiptAmount);
    assert.equal(summary().assessed,100000);
    game.click('new-day');
    assert.equal(game.$('setup-dialog').open,true);
    assert.equal(game.$('setup-names').disabled,true);
    assert.equal(game.$('setup-rounds').value,'10');
    assert.equal(game.$('setup-duration').value,'65'); // chaos-v11: new days default to 65 s
    game.fill('setup-date','2026-11-04');submit(game,'setup-form');
    assert.match(game.$('setup-error').textContent,/không được trùng|phải sau/);
    assert.equal(state(game).sessions.length,1);
    game.fill('setup-date','2026-11-05');game.fill('setup-rounds','1');submit(game,'setup-form');
    assert.equal(game.$('setup-dialog').open,false);
    assert.equal(game.$('setup-error').textContent,'','corrected submission clears stale validation error');
    assert.equal(current(game).session.date,'2026-11-05');
    assert.equal(current(game).session.rounds.length,0);
    assert.deepEqual(current(game).session.players.map(p=>p.name),['Phú','An','Bình']);
    assert.equal(summary().assessed,100000,'unfinished new day does not accrue money');
    assert.equal(game.$('close-season').disabled,true);
    completeDay(game,1);game.click('result-close');
    assert.equal(summary().assessed,200000);
    assert.equal(summary().daysComplete,2);
    assert.equal(summary().paid,receiptAmount);
    assert.equal(game.$('season-assessed').textContent,'200.000đ');
    game.click('close-season');
    assert.equal(game.$('close-season-dialog').open,true);
    game.click('confirm-close-season');
    assert.ok(state(game).seasons.find(s=>s.id===firstSeasonId).closedAt);
    assert.equal(game.$('setup-dialog').open,true);
    game.fill('setup-season-name','Mùa kế tiếp');game.fill('setup-date','2026-11-06');game.fill('setup-rounds','1');submit(game,'setup-form');
    assert.equal(game.$('setup-error').textContent,'');
    assert.equal(state(game).seasons.length,2);
    assert.equal(state(game).sessions.length,3);
    const nextSeasonId=current(game).seasonId;
    assert.notEqual(nextSeasonId,firstSeasonId);
    assert.equal(game.$('season-assessed').textContent,'0đ');
    assert.equal(game.$('season-paid').textContent,'0đ');
    assert.equal(summary().assessed,200000);
    game.click('saved-games');
    assert.equal(game.$('sessions-list').querySelectorAll('[data-session-id]').length,3);
    game.click(`[data-session-id="${firstDayId}"]`);
    assert.equal(current(game).seasonId,firstSeasonId);
    assert.equal(game.$('new-day').disabled,true);
    assert.equal(game.$('close-season').disabled,true);
    assert.equal(game.$('start').hidden,true);
    assert.equal(game.$('season-assessed').textContent,'200.000đ');
    game.click('season-fund');
    assert.equal(game.$('fund-content').querySelector(`[data-receipt-key="${receiptKey}"]`).checked,true);
    noErrors(game);
  } finally {await game.close();}
});

export { setup, chooseAll, runRound, completeDay, state, current, noErrors, submit };

test('each duck shows its dealt skill and trait before the picks; the race, a reload and the replay keep that lineup', async () => {
  const game = loadGame();
  try {
    setup(game, 2);
    const lineup = current(game).lineup;
    assert.equal(lineup.skills.length, 3); assert.equal(lineup.traits.length, 3);
    const V3 = game.window.DuckChaosEngineV21;
    for (let id = 0; id < 3; id++) {
      const card = duck(game, id), sk = V3.skills.find(s => s.id === lineup.skills[id]), tr = V3.traits.find(t => t.id === lineup.traits[id]);
      assert.ok(card.querySelector('.skill-tag').textContent.includes(sk.name), 'skill on the card');
      assert.ok(card.querySelector('.talent-tag').textContent.includes(tr.name), 'trait on the card');
      assert.equal(card.querySelector('.secret-skill'), null, 'no more secret skills');
    }
    const restored = loadGame(game.storage());
    try { assert.deepEqual(current(restored).lineup, lineup, 'a reload keeps the same lineup while picking'); } finally { await restored.close(); }
    chooseAll(game); game.click('start');
    const raced = { ...lineup, rule: current(game).rule }; // the day rule rides along with the lineup
    assert.deepEqual(current(game).active.lineup, raced, 'the race uses the lineup that was shown');
    const racers = [...game.window.document.querySelectorAll('.racer')];
    racers.forEach((r, id) => assert.ok(r.querySelector('.racer-passive'), `duck ${id} wears its passive`)); // chaos-v21: the trait badge became the passive badge
    runRound(game);
    const replay = current(game).raceReplays.at(-1);
    assert.deepEqual(replay.lineup, raced, 'the replay remembers the lineup');
    game.click('result-next');
    assert.notDeepEqual(current(game).lineup, undefined);
    assert.equal(current(game).lineup.skills.length, 3, 'a fresh deal for the next round');
    noErrors(game);
  } finally { await game.close(); }
});

test('after a round, trailing players get comeback luck on their pick; only last place shows the clover', async () => {
  const game = loadGame();
  try {
    setup(game, 3);
    chooseAll(game); runRound(game); game.click('result-next');
    const session = current(game).session, levels = game.window.DuckTournament.luckLevels(session);
    assert.ok(Object.values(levels).some(Boolean), 'someone trails after round 1');
    const table = game.window.DuckTournament.standings(session), worst = Math.max(...table.map(r => r.rank));
    const last = new Set(table.filter(r => r.rank === worst).map(r => r.playerId));
    for (const id of Object.keys(levels)) assert.equal(player(game, id).textContent.includes('🍀'), last.has(id), `only last place shows a clover (${id})`);
    chooseAll(game); game.click('start');
    const { picks, active } = current(game);
    for (const [id, duckId] of Object.entries(picks)) assert.equal(active.lineup.luck[duckId], levels[id], `duck of ${id} carries its owner's luck, shown or not`);
    const racers = game.window.document.querySelectorAll('.racer');
    for (const [id, duckId] of Object.entries(picks)) assert.equal(!!racers[duckId].querySelector('.racer-luck'), last.has(id), `clover on the race duck only for last place (${id})`);
    noErrors(game);
  } finally { await game.close(); }
});

test('each round draws its own rule: kept secret at the picks, announced at the start, carried into the race, its replay and a reload', async () => {
  const game = loadGame({}, { url: 'http://localhost/' }); let restored; // no ?kingo: the kì ngộ is drawn
  try {
    setup(game, 2);
    const rules = game.window.DuckChaosEngineV21.dayRules, rule = current(game).rule;
    assert.ok(rules.some(r => r.id === rule), `rule ${rule}`);
    assert.equal(game.$('day-rule'), null, 'no kì ngộ line at the picks');
    assert.ok(!game.window.document.querySelector('.intro').textContent.includes('Kì ngộ'));
    chooseAll(game); game.click('start');
    assert.equal(current(game).active.lineup.rule, rule);
    assert.ok(game.$('god-card').textContent.includes(rules.find(r => r.id === rule).name), 'its god announces it at the start');
    assert.ok(game.$('rule-label').textContent.includes(rules.find(r => r.id === rule).name), 'the river header names the rule during the race');
    game.advance(120000, 50);
    assert.equal(current(game).raceReplays.at(-1).lineup.rule, rule);
    restored = loadGame(game.storage());
    assert.equal(current(restored).rule, rule, 'the rule survives a reload');
    game.click('result-next');
    const next = current(game).rule;
    assert.ok(rules.some(r => r.id === next) && next !== rule, `the next round draws another rule (${rule} -> ${next})`);
    chooseAll(game); game.click('start');
    assert.equal(current(game).active.lineup.rule, next, "the new rule rides with that round's race");
    noErrors(game); noErrors(restored);
  } finally { await game.close(); await restored?.close(); }
});

// chaos-v12 kì ngộ that change the points: the reverse pays the last duck most, points2 doubles everyone. Their mascot
// (Tề Thiên, Thần Tài) says which before the 3-2-1, and the round keeps its twist through a reload.
for (const [twist, name, points, god] of [['reverse', 'Vòng đảo ngược', [1, 2, 3], /TỀ THIÊN ĐẠI THÁNH GIÁNG THẾ/], ['points2', 'Nhân đôi điểm', [6, 4, 2], /THẦN TÀI GÕ CỬA/]]) {
  test(`kì ngộ "${name}": its mascot announces it, and the round scores it`, async () => {
    const game = loadGame({}, { url: `http://localhost/?kingo=${twist}` }); let restored;
    try {
      setup(game, 3); chooseAll(game); game.click('start');
      assert.equal(current(game).active.lineup.rule, twist);
      assert.ok(!game.$('god-card').hidden && game.$('god-card').classList.contains('big'), 'the mascot, with a big rule');
      assert.match(game.$('god-card').textContent, new RegExp(name));
      assert.match(game.$('god-card').textContent, god);
      game.advance(120000, 50);
      const round = current(game).session.rounds[0];
      assert.equal(round.twist, twist);
      assert.deepEqual(round.entries.map(e => e.points), points);
      const top = twist === 'reverse' ? round.entries.at(-1) : round.entries[0];
      assert.equal(game.$('result-title').textContent, current(game).session.players.find(p => p.id === top.playerId).name, 'the result names the top scorer');
      if (twist === 'reverse') assert.match(game.$('result-subtitle').textContent, /về chót/);
      assert.match(game.$('result-content').textContent, twist === 'reverse' ? /Vòng đảo ngược: về chót được 3 điểm/ : /Nhân đôi điểm: nhất 6 điểm/);
      restored = loadGame(game.storage());
      assert.equal(current(restored).session.rounds[0].twist, twist, 'the twist survives a reload');
      noErrors(game); noErrors(restored);
    } finally { await game.close(); await restored?.close(); }
  });
}

test('cancelling the open season mid-day deletes its days and fund, then opens a fresh season with the same roster', async () => {
  const game = loadGame();
  try {
    setup(game, 3);
    chooseAll(game); runRound(game); game.click('result-next');
    assert.equal(game.$('cancel-season').disabled, false);
    game.click('cancel-season');
    assert.equal(game.$('cancel-season-dialog').open, true);
    assert.ok(game.$('cancel-season-summary').textContent.includes('Mùa thử nghiệm'));
    game.click('confirm-cancel-season');
    assert.equal(game.$('cancel-season-dialog').open, false);
    assert.deepEqual(state(game).seasons, []);
    assert.deepEqual(state(game).sessions, []);
    assert.equal(game.$('setup-dialog').open, true);
    assert.equal(game.$('setup-names').value, 'Phú\nAn\nBình');
    assert.equal(game.$('setup-season-name').value, 'Mùa giải 1');
    assert.equal(game.window.document.querySelector('main').hidden, true, 'the deleted season is not left on screen');
    setup(game);
    assert.equal(game.window.document.querySelector('main').hidden, false);
    assert.equal(state(game).seasons.length, 1);
    assert.equal(current(game).session.rounds.length, 0);
    noErrors(game);
  } finally { await game.close(); }
});

test('the skill table lists every skill by tier, every trait and the day rules; duck cards show each skill tier', async () => {
  const game = loadGame();
  try {
    setup(game, 2);
    const V3 = game.window.DuckChaosEngineV21, lineup = current(game).lineup;
    for (let id = 0; id < 3; id++) assert.equal(duck(game, id).querySelector('.skill-tag .tier')?.textContent, V3.skills.find(s => s.id === lineup.skills[id]).tier);
    game.click('open-skills');
    assert.equal(game.$('skills-dialog').open, true);
    const content = game.$('skills-content'), text = content.textContent;
    for (const item of [...V3.skills, ...V3.traits, ...V3.dayRules.filter(r => r.id !== 'ogre')]) assert.ok(text.includes(item.name), item.name);
    assert.ok(!text.includes('Thạch Sanh'), 'Thạch Sanh is retired: never drawn, not in the rule book');
    assert.equal(content.querySelectorAll('h3 .tier').length, 4, 'one heading per tier');
    assert.ok(!text.includes('vòng này'), "this round's kì ngộ is not marked: a secret until the start");
    game.click('skills-close');
    assert.equal(game.$('skills-dialog').open, false);
    game.click('open-skills-inline');
    assert.equal(game.$('skills-dialog').open, true);
    noErrors(game);
  } finally { await game.close(); }
});

test('a saved day that drew the retired "double" rule still loads: the day draws a kì ngộ, finished races keep their replays', async () => {
  const game = loadGame(); let restored;
  try {
    setup(game, 2);
    chooseAll(game); runRound(game);
    const saved = state(game), envelope = saved.sessions.find(e => e.session.id === saved.currentId);
    envelope.rule = 'double'; Object.assign(envelope.raceReplays.at(-1), { engine: 'chaos-v11' }); envelope.raceReplays.at(-1).lineup.rule = 'double'; envelope.raceReplays.at(-1).lineup.traits = envelope.raceReplays.at(-1).lineup.traits.map(() => 'steady'); // a chaos-v11 race, with chaos-v11 traits
    restored = loadGame({ [KEY]: JSON.stringify(saved) });
    const kiNgo = restored.window.DuckChaosEngineV21.dayRules;
    assert.equal(restored.$('storage-warning').hidden, true, 'the save is not rejected');
    restored.click('next'); // moves on to the next round, which saves
    assert.equal(current(restored).stage, 'picking');
    assert.ok(kiNgo.some(r => r.id === current(restored).rule), `the day keeps drawing kì ngộ (${current(restored).rule})`);
    assert.equal(current(restored).raceReplays.at(-1).lineup.rule, 'double', 'the finished race keeps what it was played with');
    noErrors(restored);
  } finally { await game.close(); await restored?.close(); }
});
