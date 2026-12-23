(function (root) {
  'use strict';

  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const fail = message => { throw new Error(message); };
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function identifier(value, label) {
    if (typeof value !== 'string' || !value.trim() || value.length > 128) fail(`${label} không hợp lệ.`);
    return value;
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Ngày thi đấu không hợp lệ.');
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) fail('Ngày thi đấu không hợp lệ.');
    return value;
  }

  function timestamp(value) {
    if (typeof value !== 'string' || value.length > 64 || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) {
      fail('Thời điểm hoàn tất không hợp lệ.');
    }
    validDate(value.slice(0, 10));
    return value;
  }

  function newId() {
    let crypto = root.crypto;
    if (!crypto && typeof require === 'function') crypto = require('node:crypto').webcrypto;
    if (crypto?.randomUUID) return crypto.randomUUID();
    if (crypto?.getRandomValues) return Array.from(crypto.getRandomValues(new Uint32Array(4)), x => x.toString(16).padStart(8, '0')).join('');
    fail('Trình duyệt cần hỗ trợ Web Crypto để tạo giải đua.');
  }

  function createSession({ names, date, duration = 25, roundLimit = 10, version = 5 } = {}) {
    if (![2, 3, 4, 5].includes(version)) fail('Phiên bản luật thi đấu không hợp lệ.');
    if (!Array.isArray(names) || names.length < 3 || names.length > 100) fail('Ngày đua cần từ 3 đến 100 người chơi.');
    const normalized = names.map(name => {
      if (typeof name !== 'string' || !name.trim()) fail('Tên người chơi không được để trống.');
      const clean = name.trim().normalize('NFC');
      if (Array.from(clean).length > 40) fail('Mỗi tên tối đa 40 ký tự.');
      return clean;
    });
    if (new Set(normalized.map(name => name.toLocaleLowerCase('vi-VN'))).size !== normalized.length) {
      fail('Tên người chơi không được trùng nhau. Thêm biệt danh để phân biệt.');
    }
    if (!Number.isInteger(duration) || duration < 10 || duration > 600) fail('Thời gian mỗi lượt phải từ 10 đến 600 giây.');
    if (!Number.isInteger(roundLimit) || roundLimit < 1 || roundLimit > 100) fail('Số lượt đua phải từ 1 đến 100.');
    return {
      version,
      id: newId(),
      date: validDate(date),
      players: normalized.map((name, index) => ({ id: `p${index}`, name })),
      duration,
      roundLimit,
      rounds: [],
      tiebreaks: []
    };
  }

  function validatePicks(players, picks) {
    if (!Array.isArray(players) || players.length < 2 || players.length > 100 || new Set(players.map(player => player.id)).size !== players.length) {
      fail('Danh sách người chọn vịt không hợp lệ.');
    }
    if (!object(picks) || Object.keys(picks).length !== players.length) fail('Mỗi người phải chọn đúng một con vịt.');
    const selected = new Set();
    for (const player of players) {
      if (!has(picks, player.id) || !Number.isInteger(picks[player.id]) || picks[player.id] < 0 || picks[player.id] >= players.length) {
        fail('Mỗi người phải chọn đúng một con vịt trong lượt này.');
      }
      if (selected.has(picks[player.id])) fail('Một con vịt chỉ được một người chọn.');
      selected.add(picks[player.id]);
    }
    return true;
  }

  function validateOrder(order, count) {
    if (!Array.isArray(order) || order.length !== count || new Set(order).size !== count || Array.from(order).some(id => !Number.isInteger(id) || id < 0 || id >= count)) {
      fail('Thứ hạng phải chứa đủ các con vịt, mỗi con một lần.');
    }
  }

  function standings(session) {
    const table = session.players.map(player => {
      const pointsByRound = session.rounds.map(round => {
        const entry = round.entries.find(result => result.playerId === player.id);
        if (!entry) fail('Kết quả lượt đua thiếu người chơi.');
        return entry.points;
      });
      return { playerId: player.id, name: player.name, total: pointsByRound.reduce((sum, points) => sum + points, 0), pointsByRound, rank: 0 };
    }).sort((a, b) => b.total - a.total);
    table.forEach((row, index) => { row.rank = index && table[index - 1].total === row.total ? table[index - 1].rank : index + 1; });
    return table;
  }

  // Comeback luck: from the second round on, the bottom half of the day's standings gets luck 1 and the
  // bottom quarter luck 2 (ties share a rank, so tied players share a level). The race engine turns it into a small edge.
  function luckLevels(session) {
    const levels = Object.fromEntries(session.players.map(player => [player.id, 0]));
    if (!session.rounds.length) return levels;
    const count = session.players.length, quarter = count - Math.ceil(count / 4);
    for (const row of standings(session)) levels[row.playerId] = row.rank > quarter ? 2 : row.rank > count / 2 ? 1 : 0;
    return levels;
  }

  // Hope star: version 5 doubles the round's points at any rank; version 4 (older days, kept so their
  // saved scores still validate) doubles only the top half. Never subtracts.
  // Kì ngộ twist (a round's own rule, chaos-v12 on): 'reverse' scores the finish backwards (the last duck gets the top
  // points, and the star's top-half test reads that place), 'points2' doubles every points, on top of a star.
  const STAR_VERSIONS = new Set([4, 5]);
  // chaos-v16 adds four, each with a hidden value from the race seed kept in the round: 'lucky' (Số đỏ) scores the red
  // `place` x3; 'thief' (Lý Thông) swaps the points of 1st and the thief's `place`, places stay; 'jar' (Hũ nhân) multiplies
  // or divides (negative: ÷, rounded up) every points by `jar`; 'gift' (Quà bất ngờ) charges each buyer GIFT_PRICE and adds
  // their box's points (💎 godluck: their race points again). Stars double after the twist, never a box. chaos-v17
  // boxes cost 2: the round keeps that `price` (a gift round with none is a v16 one, at GIFT_PRICE), and there a star
  // doubles the whole round, box and price included. chaos-v20 adds 💰 vault +8, 💎 fortune +12, 💸 bust −4 and 🐉 dragon (a
  // river box: no points of its own), at price 2.
  // chaos-v18 adds three whose points need the other ducks too: 'thread' (Ông Tơ) gives every duck of a group (`groups`, duck
  // ids) the rounded-up average of the group's points; 'sides' (Sơn Tinh – Thủy Tinh) gives each duck of the side with the
  // higher average points SIDE_BONUS (`water`: the Thủy side's duck ids, the rest is Sơn; a tie: nobody); 'ogre' (Thạch
  // Sanh) gives the `hero` duck HERO_BONUS. The star doubles the whole round, bonus included.
  // chaos-v23 adds two chosen in a market at the start: 'khe' (Ăn khế trả vàng) scores a duck in `bags` (túi 12 gang)
  // BAG_TIMES in the top half and 0 below, any other duck +SAFE_BAG (túi 3 gang); 'buffalo' (Chọi trâu): in each of `bouts`
  // ([challenger, target] duck pairs, nobody twice) the duck finishing higher takes BOUT_STAKE points from the other.
  const TWISTS = new Set(['reverse', 'points2', 'lucky', 'thief', 'jar', 'gift', 'thread', 'sides', 'ogre', 'khe', 'buffalo']);
  const SIDE_BONUS = 2, HERO_BONUS = 2, SAFE_BAG = 3, BAG_TIMES = 3, BOUT_STAKE = 3;
  const GIFT_PRICE = 1, GIFT_PRICES = new Set([1, 2]), GIFT_POINTS = { gold: 6, lixi: 4, empty: 0, loss: -2, vault: 8, fortune: 12, bust: -4 }, JARS = new Set([1, 2, 3, -2, -3]);
  const GIFT_BOX_IDS = Object.freeze(['gold', 'lixi', 'godluck', 'rocket', 'carp', 'shield', 'clover', 'balloon', 'empty', 'loss', 'doze', 'bolt', 'turtle', 'hook', 'swap', 'vault', 'fortune', 'dragon', 'bust']);
  function roundPoints(count, rank, star, version, twist = null, { place = null, jar = null, gift = null, price = null, mates = null, bonus = 0, bag = false } = {}) {
    const finish = twist === 'reverse' ? count - rank + 1 : twist === 'thief' && rank === 1 ? place : twist === 'thief' && rank === place ? 1 : rank;
    let base = (count - finish + 1) * (twist === 'points2' ? 2 : 1) * (twist === 'lucky' && rank === place ? 3 : 1);
    if (twist === 'jar') base = jar > 0 ? base * jar : Math.ceil(base / -jar);
    if (twist === 'thread' && mates) base = Math.ceil(mates.reduce((sum, r) => sum + count - r + 1, 0) / mates.length);
    if (twist === 'khe') base = !bag ? base + SAFE_BAG : finish <= Math.floor(count / 2) ? base * BAG_TIMES : 0;
    base += bonus;
    const doubled = star && (version >= 5 || finish <= Math.floor(count / 2));
    const box = gift ? (gift === 'godluck' ? base : GIFT_POINTS[gift] ?? 0) - (price ?? GIFT_PRICE) : 0;
    // chaos-v17 (a round with its own price): the star doubles the whole round, box and price included, below zero too.
    return price !== null ? (base + box) * (doubled ? 2 : 1) : (doubled ? base * 2 : base) + box;
  }
  // The hidden value a twist needs, and only that: a place (lucky 1..count, thief 2..count), a jar factor or a gift price
  // other than 1.
  function twistExtra(twist, count, { place = null, jar = null, price = null, groups = null, water = null, hero = null, bags = null, bouts = null } = {}) {
    const placed = twist === 'lucky' || twist === 'thief';
    const duck = id => Number.isInteger(id) && id >= 0 && id < count, all = list => list.every(duck) && new Set(list).size === list.length;
    // Ông Tơ: groups of 2, one of 3 when the count is odd, every duck once.
    const grouped = Array.isArray(groups) && groups.every(g => Array.isArray(g) && (g.length === 2 || g.length === 3)) && groups.filter(g => g.length === 3).length === count % 2
      && all(groups.flat()) && groups.flat().length === count;
    if (twist === 'thread' ? !grouped : groups !== null) fail('Kì ngộ của lượt đua không hợp lệ.');
    const sided = Array.isArray(water) && all(water) && (water.length === Math.floor(count / 2) || water.length === Math.ceil(count / 2));
    if (twist === 'sides' ? !sided : water !== null) fail('Kì ngộ của lượt đua không hợp lệ.');
    if (twist === 'ogre' ? !duck(hero) : hero !== null) fail('Kì ngộ của lượt đua không hợp lệ.');
    if (twist === 'khe' ? !(Array.isArray(bags) && all(bags)) : bags !== null) fail('Kì ngộ của lượt đua không hợp lệ.');
    const paired = Array.isArray(bouts) && bouts.every(b => Array.isArray(b) && b.length === 2) && all(bouts.flat());
    if (twist === 'buffalo' ? !paired : bouts !== null) fail('Kì ngộ của lượt đua không hợp lệ.');
    if (placed ? !(Number.isInteger(place) && place >= (twist === 'thief' ? 2 : 1) && place <= count) : place !== null) fail('Kì ngộ của lượt đua không hợp lệ.');
    if (twist === 'jar' ? !JARS.has(jar) : jar !== null) fail('Kì ngộ của lượt đua không hợp lệ.');
    if (twist === 'gift' ? !(price === null || GIFT_PRICES.has(price)) : price !== null) fail('Kì ngộ của lượt đua không hợp lệ.');
    return { ...(placed ? { place } : {}), ...(twist === 'jar' ? { jar } : {}), ...(twist === 'gift' && price !== null && price !== GIFT_PRICE ? { price } : {}),
      ...(twist === 'thread' ? { groups: groups.map(g => [...g]) } : {}), ...(twist === 'sides' ? { water: [...water] } : {}), ...(twist === 'ogre' ? { hero } : {}),
      ...(twist === 'khe' ? { bags: [...bags] } : {}), ...(twist === 'buffalo' ? { bouts: bouts.map(b => [...b]) } : {}) };
  }
  // chaos-v18: what a duck's points need from the others (`rankOf`: duck id -> rank): its group's ranks or its bonus.
  function share(twist, { groups = null, water = null, hero = null, bags = null, bouts = null }, rankOf, count, duckId) {
    if (twist === 'thread') return { mates: (groups.find(g => g.includes(duckId)) ?? fail('Kì ngộ của lượt đua không hợp lệ.')).map(id => rankOf(id)) };
    if (twist === 'ogre') return { bonus: duckId === hero ? HERO_BONUS : 0 };
    if (twist === 'khe') return { bag: bags.includes(duckId) };
    if (twist === 'buffalo') {
      const bout = bouts.find(b => b.includes(duckId)), rival = bout?.find(id => id !== duckId);
      return { bonus: bout ? (rankOf(duckId) < rankOf(rival) ? BOUT_STAKE : -BOUT_STAKE) : 0 };
    }
    if (twist !== 'sides') return {};
    const mean = list => list.reduce((sum, id) => sum + count - rankOf(id) + 1, 0) / list.length;
    const thuy = mean(water), son = mean([...Array(count).keys()].filter(id => !water.includes(id)));
    return { bonus: thuy !== son && water.includes(duckId) === thuy > son ? SIDE_BONUS : 0 };
  }
  // The same for a saved round (the app's sums).
  const shareFor = (record, duckId) => share(record.twist ?? null, record, id => record.entries.find(e => e.duckId === id).rank, record.entries.length, duckId);
  const validBox = (twist, box) => { if (twist !== 'gift' || !GIFT_BOX_IDS.includes(box)) fail('Quà bất ngờ của lượt đua không hợp lệ.'); return box; };
  function validGifts(twist, players, gifts = {}) {
    if (!object(gifts)) fail('Quà bất ngờ của lượt đua không hợp lệ.');
    for (const [id, box] of Object.entries(gifts)) if (!players.some(player => player.id === id) || !validBox(twist, box)) fail('Quà bất ngờ của lượt đua không hợp lệ.');
    return gifts;
  }

  function starAvailable(session, playerId) {
    return STAR_VERSIONS.has(session.version) && !session.rounds.some(round => round.entries.some(entry => entry.playerId === playerId && entry.star === true));
  }

  // The day's last regular round spends every star still unused.
  function starForced(session, playerId) {
    return starAvailable(session, playerId) && session.rounds.length === session.roundLimit - 1;
  }

  function validateStars(session, stars) {
    if (!Array.isArray(stars) || new Set(stars).size !== stars.length) fail('Danh sách ngôi sao hy vọng không hợp lệ.');
    if (stars.length && !STAR_VERSIONS.has(session.version)) fail('Ngày đua này không dùng ngôi sao hy vọng.');
    for (const id of stars) {
      if (!session.players.some(player => player.id === id)) fail('Ngôi sao hy vọng phải thuộc một người chơi.');
      if (!starAvailable(session, id)) fail('Mỗi người chỉ được dùng một ngôi sao hy vọng mỗi ngày.');
    }
    return new Set(stars);
  }

  function resultEntries(players, picks, order, awardPoints, stars = new Set(), version = 5, twist = null, extra = {}, gifts = {}) {
    validatePicks(players, picks);
    validateOrder(order, players.length);
    const owners = new Map(players.map(player => [picks[player.id], player.id])), rankOf = id => order.indexOf(id) + 1;
    return order.map((duckId, index) => {
      const playerId = owners.get(duckId), star = stars.has(playerId), gift = has(gifts, playerId) ? gifts[playerId] : null;
      return {
        playerId,
        duckId,
        rank: index + 1,
        ...(awardPoints ? { points: roundPoints(players.length, index + 1, star, version, twist, { ...extra, gift, ...share(twist, extra, rankOf, players.length, duckId) }) } : {}),
        ...(star ? { star: true } : {}),
        ...(gift ? { gift } : {})
      };
    });
  }

  function recordRound(session, { id, picks, order, completedAt, stars = [], twist = null, place = null, jar = null, price = null, groups = null, water = null, hero = null, bags = null, bouts = null, gifts = {} } = {}) {
    identifier(id, 'Mã lượt đua');
    if (twist !== null && !TWISTS.has(twist)) fail('Kì ngộ của lượt đua không hợp lệ.');
    if (session.rounds.some(round => round.id === id)) return session;
    if (session.tiebreaks.some(round => round.id === id)) fail('Mã lượt đua đã được sử dụng.');
    if (session.rounds.length >= session.roundLimit) fail('Đã hoàn tất số lượt của giải đua.');
    const extra = twistExtra(twist, session.players.length, { place, jar, price, groups, water, hero, bags, bouts }), given = validGifts(twist, session.players, gifts);
    const entries = resultEntries(session.players, picks, order, true, validateStars(session, stars), session.version, twist, extra, given);
    const round = { id, number: session.rounds.length + 1, entries, completedAt: timestamp(completedAt), ...(twist ? { twist } : {}), ...extra };
    return { ...session, rounds: [...session.rounds, round] };
  }

  function legacyCoffeeStatus(session) {
    if (session.rounds.length < session.roundLimit) return { status: 'pending', coffeeIds: [], tiedIds: [], slots: 2 };
    const ascending = standings(session).sort((a, b) => a.total - b.total);
    const cutoff = ascending[1].total;
    const fixed = ascending.filter(player => player.total < cutoff).map(player => player.playerId);
    const tied = ascending.filter(player => player.total === cutoff).map(player => player.playerId);
    const slots = 2 - fixed.length;
    if (tied.length === slots) return { status: 'resolved', coffeeIds: [...fixed, ...tied], tiedIds: [], slots: 0 };
    if (session.tiebreaks.length) {
      const entries = session.tiebreaks[session.tiebreaks.length - 1].entries;
      const selected = [...entries].sort((a, b) => b.rank - a.rank).slice(0, slots).map(entry => entry.playerId);
      return { status: 'resolved', coffeeIds: [...fixed, ...selected], tiedIds: [], slots: 0 };
    }
    return { status: 'tie', coffeeIds: fixed, tiedIds: tied, slots };
  }

  function coffeeStatus(session) {
    // Preserve the old equal-coffee rule for saved version-2 games. Do not
    // retroactively assign cash amounts or require another tiebreak there.
    if (session.version === 2) return legacyCoffeeStatus(session);
    const result = (status, coffeeIds, tiedIds = [], slots = 0) => ({
      status, coffeeIds, tiedIds, slots,
      contributions: coffeeIds.map((playerId, index) => ({
        playerId,
        amount: index === 0 ? 60000 : 40000,
        position: index === 0 ? 'last' : 'penultimate'
      }))
    });
    if (session.rounds.length < session.roundLimit) return result('pending', [], [], 2);
    const ascending = standings(session).sort((a, b) => a.total - b.total);
    const bottomGroup = ascending.filter(row => row.total === ascending[0].total).map(row => row.playerId);
    // Tied last two still need a race: their contributions now differ.
    const fixed = bottomGroup.length === 1 ? bottomGroup : [];
    const tied = fixed.length
      ? ascending.filter(row => row.total === ascending[1].total).map(row => row.playerId)
      : bottomGroup;
    const slots = 2 - fixed.length;
    if (fixed.length && tied.length === 1) return result('resolved', [...fixed, ...tied]);
    if (session.tiebreaks.length) {
      const finalEntries = session.tiebreaks[session.tiebreaks.length - 1].entries;
      const selected = [...finalEntries].sort((a, b) => b.rank - a.rank).slice(0, slots).map(row => row.playerId);
      return result('resolved', [...fixed, ...selected]);
    }
    return result('tie', fixed, tied, slots);
  }

  function selectionOrder(session, type = 'regular') {
    if (!['regular', 'tie'].includes(type)) fail('Loại lượt chọn vịt không hợp lệ.');
    const previous = session.rounds[session.rounds.length - 1];
    const order = previous
      ? [...previous.entries].sort((a, b) => (previous.twist === 'reverse' ? a.rank - b.rank : b.rank - a.rank)).map(row => row.playerId)
      : session.players.map(player => player.id);
    if (type === 'regular') return order;
    const status = coffeeStatus(session);
    const ids = status.status === 'tie'
      ? status.tiedIds
      : (session.tiebreaks[session.tiebreaks.length - 1]?.entries.map(row => row.playerId) || []);
    if (ids.length < 2) fail('Không có nhóm đồng điểm cần chọn vịt.');
    return order.filter(id => ids.includes(id));
  }

  function selectionState(session, type = 'regular', picks = {}) {
    if (!object(picks)) fail('Lựa chọn vịt không hợp lệ.');
    const order = selectionOrder(session, type), keys = Object.keys(picks), ids = new Set(order), ducks = new Set();
    for (const id of keys) {
      const duck = picks[id];
      if (!ids.has(id) || !Number.isInteger(duck) || duck < 0 || duck >= order.length || ducks.has(duck)) {
        fail('Mỗi người chỉ được chọn một vịt còn trống trong lượt này.');
      }
      ducks.add(duck);
    }
    if (session.version !== 2 && order.slice(0, keys.length).some(id => !has(picks, id))) {
      fail('Phải chọn theo thứ tự: vị trí thấp ở vòng trước chọn trước.');
    }
    return { order, nextPlayerId: order.find(id => !has(picks, id)) || null, chosenCount: keys.length };
  }

  function recordTiebreak(session, { id, picks, order, completedAt } = {}) {
    identifier(id, 'Mã lượt phân định');
    if (session.tiebreaks.some(round => round.id === id)) return session;
    if (session.rounds.some(round => round.id === id)) fail('Mã lượt phân định đã được sử dụng.');
    const status = coffeeStatus(session);
    if (status.status !== 'tie') fail('Giải đua không cần lượt phân định.');
    const players = session.players.filter(player => status.tiedIds.includes(player.id));
    const entries = resultEntries(players, picks, order, false);
    const round = { id, number: session.tiebreaks.length + 1, entries, completedAt: timestamp(completedAt) };
    return { ...session, tiebreaks: [...session.tiebreaks, round] };
  }

  function decodeRecord(record, players, awardPoints, expectedNumber, version) {
    if (!object(record) || record.number !== expectedNumber || !Array.isArray(record.entries) || record.entries.length !== players.length) {
      fail('Dữ liệu lượt đua đã lưu không hợp lệ.');
    }
    const twist = has(record, 'twist') ? record.twist : null;
    if (twist !== null && (!awardPoints || !TWISTS.has(twist))) fail('Dữ liệu kì ngộ đã lưu không hợp lệ.');
    const kept = key => (has(record, key) ? record[key] : null);
    const extra = twistExtra(twist, players.length, { place: kept('place'), jar: kept('jar'), price: kept('price'), groups: kept('groups'), water: kept('water'), hero: kept('hero'), bags: kept('bags'), bouts: kept('bouts') });
    const playerIds = new Set(players.map(player => player.id));
    const seen = new Set();
    const picks = Object.create(null), order = new Array(players.length);
    for (const entry of record.entries) {
      if (!object(entry) || !playerIds.has(entry.playerId) || seen.has(entry.playerId) || !Number.isInteger(entry.rank) || entry.rank < 1 || entry.rank > players.length || has(order, entry.rank - 1)) {
        fail('Dữ liệu thứ hạng đã lưu không hợp lệ.');
      }
      if (has(entry, 'star') && (entry.star !== true || !awardPoints || !STAR_VERSIONS.has(version))) fail('Dữ liệu ngôi sao hy vọng đã lưu không hợp lệ.');
      if (has(entry, 'gift')) validBox(twist, entry.gift);
      if (!awardPoints && has(entry, 'points')) fail('Dữ liệu điểm đã lưu không khớp thứ hạng.');
      seen.add(entry.playerId);
      picks[entry.playerId] = entry.duckId;
      order[entry.rank - 1] = entry.duckId;
    }
    // Points once every rank is known (chaos-v18 shares read the other ducks' ranks).
    const rankOf = id => order.indexOf(id) + 1;
    if (awardPoints) for (const entry of record.entries) {
      const gift = has(entry, 'gift') ? entry.gift : null, more = order.includes(entry.duckId) ? share(twist, extra, rankOf, players.length, entry.duckId) : {};
      if (entry.points !== roundPoints(players.length, entry.rank, entry.star === true, version, twist, { ...extra, gift, ...more })) fail('Dữ liệu điểm đã lưu không khớp thứ hạng.');
    }
    const stars = record.entries.filter(entry => entry.star === true).map(entry => entry.playerId);
    const gifts = Object.fromEntries(record.entries.filter(entry => has(entry, 'gift')).map(entry => [entry.playerId, entry.gift]));
    return { id: identifier(record.id, 'Mã lượt đua'), picks, order, completedAt: timestamp(record.completedAt), stars, ...(twist ? { twist } : {}), ...extra, gifts };
  }

  function validateSession(data) {
    if (!object(data) || ![2, 3, 4, 5].includes(data.version) || !Array.isArray(data.players) || data.players.length < 3 || data.players.length > 100 || !Array.isArray(data.rounds) || !Array.isArray(data.tiebreaks) || !has(data, 'duration') || !has(data, 'roundLimit')) {
      fail('Dữ liệu giải đua đã lưu không hợp lệ.');
    }
    if (data.players.some((player, index) => !object(player) || player.id !== `p${index}`)) fail('Danh sách người chơi đã lưu không hợp lệ.');
    let rebuilt = createSession({ names: data.players.map(player => player.name), date: data.date, duration: data.duration, roundLimit: data.roundLimit, version: data.version });
    rebuilt.id = identifier(data.id, 'Mã giải đua');
    if (data.players.some((player, index) => player.name !== rebuilt.players[index].name)) fail('Tên người chơi đã lưu không hợp lệ.');
    if (data.rounds.length > rebuilt.roundLimit || data.tiebreaks.length > 1) fail('Số lượt đã lưu không hợp lệ.');
    const ids = new Set();
    for (let index = 0; index < data.rounds.length; index++) {
      const input = decodeRecord(data.rounds[index], rebuilt.players, true, index + 1, data.version);
      if (ids.has(input.id)) fail('Dữ liệu đã lưu bị trùng lượt đua.');
      ids.add(input.id);
      rebuilt = recordRound(rebuilt, input);
    }
    for (let index = 0; index < data.tiebreaks.length; index++) {
      const status = coffeeStatus(rebuilt);
      if (status.status !== 'tie') fail('Dữ liệu phân định đã lưu không hợp lệ.');
      const players = rebuilt.players.filter(player => status.tiedIds.includes(player.id));
      const { stars, twist, gifts, ...input } = decodeRecord(data.tiebreaks[index], players, false, index + 1, data.version);
      if (ids.has(input.id)) fail('Dữ liệu đã lưu bị trùng lượt đua.');
      ids.add(input.id);
      rebuilt = recordTiebreak(rebuilt, input);
    }
    return rebuilt;
  }

  const api = Object.freeze({ createSession, validatePicks, standings, recordRound, coffeeStatus, recordTiebreak, validateSession, selectionOrder, selectionState, starAvailable, starForced, luckLevels, roundPoints, shareFor, giftBoxIds: GIFT_BOX_IDS });
  root.DuckTournament = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
