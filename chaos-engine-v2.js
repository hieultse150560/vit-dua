(function (root) {
  'use strict';

  // Versioned replay contract, same rule as chaos-v1: never retune in place.
  // Saved races replay from (count, duration, seed); a rule change needs chaos-v3.
  const VERSION = 'chaos-v2';
  const UINT32 = 0x100000000;
  const HZ = 20;
  const AUTO_WINDUP = 1; // race room: seconds between the cast deadline and the first skill that casts itself
  const TIME_EXPONENT = 0.8; // phase density grows toward the finish
  const freeze = value => {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  // Percent values are % of the course; seconds are race seconds.
  const tuning = freeze({
    firstPhase: 2, minGap: 0.4, stunImmunity: 1,
    wings: { passMin: 2, passMax: 3, lead: 0.3, leaderHop: 2, flyTime: 0.8 },
    torpedo: { stun: 2 },
    wave: { push: 4, surge: 3, surgeTime: 1 },
    swap: { reachMin: 1, reachMax: 3 },
    rocket: { success: 0.7, boost: 1.5, time: 1.5, stun: 2 },
    mirror: { glareSlow: 0.5, glareTime: 1.5, reflectStun: 1.5 },
    hook: { lead: 0.3, selfPull: 3 },
    banana: { stun: 1.5 },
    buoy: { lead: 0.3, leaderHop: 2 },
    // chaos-v3 only
    magnet: { lead: 0.3, leaderHop: 2 }, lightning: { stun: 1.4 }, rewind: { seconds: 2 },
    reverse: { time: 1.5, factor: -0.7 }, freeze: { time: 1.7 },
    missile: { knock: 5, stun: 1 }, bees: { time: 2, slow: 0.4 }, blackhole: { behind: 1 }, ghost: { time: 2, pass: 2, lead: 0.3, leaderHop: 2, spookTime: 1.2, spookSlow: 0.5 }, balloon: { time: 1.5 },
    epic: { hookGap: 0.4, waveGap: 0.4, wavePush: 10, hookPull: 7, buoyPass: 2 }, // knockbacks: % of the course; buoyPass: ducks a v3 buoy bounce springs past
    tornado: { keep: 0.3, behind: 2, spin: 1.5 },
    bomb: { fuse: 2.5, knock: 5, stun: 1.2 }, dice: { leadBy: 0.3, leaderHop: 0.6, bustStun: 1 },
    lullaby: { range: 6, min: 2, time: 1.5 }, hex: { time: 2.4, slow: 0.45 }, giant: { time: 2, boost: 0.55, range: 5, max: 3, knock: 2, spin: 0.6 },
    mirrorV3: { glareTargets: 1, glareTime: 1.5, glareSlow: 0.5, reflectPass: 1, fallbackPass: 0 }, buoyV3: { fallbackPass: 1, blockPass: 0 }, swapV3: { daze: 0.8 },
    // The ten big-show skills (chaos-v3 only).
    kraken: { targets: 3, time: 1, pull: 2 }, dragon: { knock: 4, spin: 0.4, ride: 2, leaderHop: 2.5 }, meteor: { stun: 0.7, knock: 2 },
    whale: { pass: 3, lead: 0.3, leaderHop: 3, flyTime: 0.9, range: 3, max: 2, knock: 2, spin: 0.3 },
    ufo: { mistake: 0.25, lift: 1.5, selfLift: 0.5, behind: 0.3, lead: 0.3, leaderHop: 2 }, pirate: { shots: 3, knock: 8, spin: 0.3 },
    wheel: { jackpot: 0.42, flip: 0.25, freeze: 0.23, freezeTime: 0.8, bustStun: 1, lead: 0.3, leaderHop: 3 },
    anchor: { time: 1.2, factor: 0.5, pull: 0.8, pullTime: 1 }, volcano: { rocks: 3, upChance: 0.35, push: 2, knock: 3, spin: 0.3 }, fireworks: { rockets: 4, stun: 0.5 },
    // Duck traits (chaos-v3), dealt with the skills before the picks. Speeds are extra fractions of base speed.
    // Comeback luck (chaos-v3): per level, extra speed, a chance to escape bad river events, more weight for helpful ones.
    luck: { speed: 0.02, dodge: 0.3, help: 2, maxDodge: 0.75 },
    trait: { steady: 0.035, early: 0.3, earlyUntil: 0.25, late: 0.07, lateFrom: 0.8, catchup: 0.08, tough: 0.6, dodge: 0.3, lucky: 0.75, revengePush: 1.6, revengeTime: 1,
      draft: 0.07, draftGap: 2, leader: 0.09, sleepySlow: 0.1, sleepyFast: 0.06, gambleEvery: 4, gambleTime: 2, gambleUp: 0.2, gambleDown: 0.1,
      heavy: 0.5, grudgeTime: 2.5, grudgeSlow: 0.3, surfer: 2.5, surferHelp: 3, charge: 0.35, chargeTime: 2.5, runeWeight: 2, runeTime: 2 }, // chaos-v3: victims land from `behind` % past the last duck up to `keep` of their lead over it
    rune: { boost: 0.4, time: 1.5, slow: 0.6 },
    hazard: { countMin: 2, countMax: 4, rockStun: 1.5, rockLateWindow: 3, rockLateChance: 0.7, crocPull: 5, windPush: 6, whirlStun: 1.5, dolphinPush: 5, surgeTime: 1, finaleKnock: 0.6,
      hippoKnock: 3, hippoStun: 1, logTime: 1.5, logSlow: 0.1, frogHop: 3 }
  });
  const BASE_TUNING = tuning;
  const skills = freeze([
    { id: 'wings', name: 'Cánh vàng', icon: '🪽', description: 'Bay vượt lên 2–3 con phía trước.' },
    { id: 'torpedo', name: 'Thủy lôi', icon: '💣', description: 'Ném vào con đang dẫn đầu, làm nó lật thuyền 2 giây.' },
    { id: 'wave', name: 'Sóng thần', icon: '🌊', description: 'Đánh dạt top 3 lùi lại, còn mình lướt sóng tiến lên.' },
    { id: 'swap', name: 'Đổi đời', icon: '🔄', description: 'Đổi chỗ với một con đang hơn mình 1–3 bậc.' },
    { id: 'rocket', name: 'Tên lửa', icon: '🚀', description: '70% phóng cực mạnh, 30% nổ máy tự lật.' },
    { id: 'mirror', name: 'Gương phản đòn', icon: '🪞', description: 'Dội ngược đòn đầu tiên từ skill vịt khác; không bị đánh thì chiếu chói con phía trên.' },
    { id: 'hook', name: 'Móc câu', icon: '🎣', description: 'Kéo con ngay trên mình lùi lại và vượt lên.' },
    { id: 'tornado', name: 'Lốc xoáy', icon: '🌪️', description: 'Xáo trộn vị trí của 3 con ngẫu nhiên, có thể gồm cả mình.' },
    { id: 'banana', name: 'Vỏ chuối', icon: '🍌', description: 'Thả vỏ chuối, con bám ngay sau đạp phải sẽ trượt quay vòng.' },
    { id: 'buoy', name: 'Phao thần', icon: '🛟', description: 'Chặn đòn đầu tiên rồi bật lên vượt 1 con.' }
  ]);
  const v3Skills = freeze([
    { id: 'magnet', name: 'Nam châm', icon: '🧲', description: 'Hút mình lên ngay sau con dẫn đầu; đang nhì thì vọt lên dẫn luôn.' },
    { id: 'lightning', name: 'Sét đánh', icon: '⚡', description: 'Sét đánh trúng 2 con dẫn đầu, lật thuyền 1,4 giây.' },
    { id: 'flip', name: 'Lộn đầu đuôi', icon: '🔃', description: 'Con dẫn đầu và con chót đổi chỗ cho nhau.' },
    { id: 'rewind', name: 'Tua ngược', icon: '⏪', description: 'Mọi con khác bị tua lùi về chỗ của 2 giây trước.' },
    { id: 'reverse', name: 'Bơi ngược', icon: '↩️', description: 'Hai con dẫn đầu quay đầu bơi ngược chiều 1,5 giây.' },
    { id: 'freeze', name: 'Đóng băng', icon: '🧊', description: 'Cả sông đóng băng 1,7 giây, chỉ mình bơi.' },
    { id: 'missile', name: 'Tên lửa tầm nhiệt', icon: '🎯', description: 'Tên lửa bám đuôi con dẫn đầu, nổ tung hất nó lùi và lật thuyền.' },
    { id: 'bees', name: 'Đàn ong', icon: '🐝', description: 'Đàn ong đuổi 2 con dẫn đầu, chậm 60% trong 2 giây.' },
    { id: 'blackhole', name: 'Hố đen', icon: '🕳️', description: 'Hố đen mở ngay trên con dẫn đầu, nuốt chửng nó rồi nhả ra ở cuối đoàn.' },
    { id: 'ghost', name: 'Tàng hình', icon: '👻', description: 'Hóa ma lướt xuyên qua 2 con phía trước, hù chúng chậm lại, rồi tàng hình 2 giây: mọi đòn xuyên qua.' },
    { id: 'balloon', name: 'Bóng bay', icon: '🎈', description: 'Buộc bóng bay vào con dẫn đầu, nhấc nó lơ lửng khỏi mặt nước 1,5 giây.' },
    { id: 'bomb', name: 'Bom hẹn giờ', icon: '🧨', description: 'Gắn bom vào con dẫn đầu; ai vượt lên dẫn thì bom nhảy sang người đó. 2,5 giây sau nổ: hất lùi và lật thuyền.' },
    { id: 'copycat', name: 'Đạo chích', icon: '🦝', description: 'Học lỏm skill vừa được dùng gần nhất và tung lại ngay cho mình.' },
    { id: 'dice', name: 'Xúc xắc', icon: '🎲', description: 'Gieo 1–6: ra 1 tự lật thuyền, 2–5 vượt 1–4 con, ra 6 vọt lên dẫn đầu.' },
    { id: 'lullaby', name: 'Ru ngủ', icon: '💤', description: 'Hát ru: mọi con trong tầm 6% quanh mình (ít nhất 2 con gần nhất) ngủ gật 1,5 giây.' },
    { id: 'hex', name: 'Biến ếch', icon: '🪄', description: 'Biến con dẫn đầu thành ếch 2,4 giây, nhảy chậm còn 45%.' },
    { id: 'giant', name: 'Nấm khổng lồ', icon: '🍄', description: 'Hóa khổng lồ 2 giây, nhanh hơn 55%, giẫm văng tối đa 3 con ngay phía trước.' },
    { id: 'kraken', name: 'Bạch tuộc khổng lồ', icon: '🐙', description: 'Xúc tu trồi lên tóm 3 con dẫn đầu, kéo lùi 2% và giữ đứng im 1 giây.' },
    { id: 'dragon', name: 'Rồng nước', icon: '🐉', description: 'Rồng nước cõng mình lao lên, quật mọi con phía trước lùi 4% và quay mòng mòng.' },
    { id: 'meteor', name: 'Mưa sao băng', icon: '☄️', description: 'Sao băng trút xuống nửa đầu đoàn, con nào trúng bị hất lùi 2% và lật 0,7 giây.' },
    { id: 'whale', name: 'Cá voi phun nước', icon: '🐋', description: 'Cá voi trồi lên phun mình bay vượt 3 con; cú đáp tóe nước hất lùi 2 con gần nhất.' },
    { id: 'ufo', name: 'Đĩa bay', icon: '🛸', description: 'Tia sáng hút con dẫn đầu lên trời rồi thả ở nửa sau đoàn. 25% bắt nhầm chính mình, thả lên tốp đầu.' },
    { id: 'pirate', name: 'Tàu cướp biển', icon: '🏴‍☠️', description: 'Tàu cướp biển nã 3 phát đại bác vào 3 con ngay phía trước, mỗi con lùi 8% và quay mòng mòng.' },
    { id: 'wheel', name: 'Vòng quay may mắn', icon: '🎡', description: 'Quay ra: độc đắc (lên sát con dẫn đầu), lộn đầu đuôi, đóng băng tốp đầu, hoặc tự lật thuyền.' },
    { id: 'anchor', name: 'Mỏ neo', icon: '⚓', description: 'Quăng neo móc con dẫn đầu, kéo lê còn nửa tốc độ trong 1,2 giây; dây xích kéo mình lao lên.' },
    { id: 'volcano', name: 'Núi lửa phun', icon: '🌋', description: 'Đá nham thạch rơi trúng 3 con bất kỳ (kể cả mình): hên thì bị hất lên, xui thì lùi và quay.' },
    { id: 'fireworks', name: 'Pháo hoa', icon: '🎆', description: 'Bắn 4 quả pháo hoa rơi ngẫu nhiên, trúng con nào con đó lật 0,5 giây (mình cũng có thể dính).' }
  ]);
  // chaos-v4: ten more skills.
  const v4Skills = freeze([
    { id: 'pho', name: 'Tô phở', icon: '🍜', description: 'Dừng lại húp tô phở 0,6 giây, rồi no bụng bơi nhanh hơn 40% trong 4 giây.' },
    { id: 'coffee', name: 'Cà phê sữa đá', icon: '☕', description: 'Tỉnh như sáo 4 giây: hết choáng, không bị choáng hay làm chậm, không vấp chướng ngại, bơi nhanh hơn 18%.' },
    { id: 'cash', name: 'Rải tiền', icon: '💸', description: 'Ném tiền xuống trước mặt 2 con dẫn đầu: chúng dừng lại nhặt tiền 1,4 giây.' },
    { id: 'net', name: 'Lưới đánh cá', icon: '🕸️', description: 'Quăng lưới chụp con dẫn đầu, giữ đứng im 0,8 giây; dây lưới kéo mình lao lên.' },
    { id: 'kite', name: 'Diều gió', icon: '🪁', description: 'Thả diều bay lơ lửng 2,5 giây, nhanh hơn 35% và bay qua mọi chướng ngại.' },
    { id: 'cloud', name: 'Mây đen', icon: '⛈️', description: 'Mây đen bám theo con dẫn đầu 4 giây: mưa làm chậm 45%, cuối cùng sét đánh lật 1,3 giây.' },
    { id: 'hourglass', name: 'Đồng hồ cát', icon: '⏳', description: 'Dừng thời gian 2 giây với mọi con phía trước (đang dẫn đầu thì 2 con ngay sau).' },
    { id: 'loudspeaker', name: 'Loa phường', icon: '📣', description: 'Loa phát thanh bất ngờ: mọi con trong tầm 8% quanh mình (ít nhất 2 con gần nhất) giật mình khựng 1,2 giây.' },
    { id: 'portal', name: 'Cổng không gian', icon: '🌀', description: 'Chui vào cổng, trồi ra ở một hạng ngẫu nhiên từ hạng 1 tới hạng hiện tại.' },
    { id: 'xeom', name: 'Xe ôm', icon: '🛵', description: 'Gọi xe ôm chở vượt đúng 2 con phía trước.' }
  ]);
  const traits = freeze([
    { id: 'steady', name: 'Bền bỉ', icon: '💪', description: 'Nhanh hơn 3,5% suốt trận.' },
    { id: 'early', name: 'Xuất phát thần tốc', icon: '🏃', description: 'Nhanh hơn 30% trong 1/4 đầu trận.' },
    { id: 'late', name: 'Nước rút', icon: '🏁', description: 'Nhanh hơn 7% trong 1/5 cuối trận.' },
    { id: 'catchup', name: 'Bám đuổi', icon: '🔥', description: 'Nhanh hơn 8% khi đang ở nửa sau đoàn.' },
    { id: 'tough', name: 'Lì đòn', icon: '🦾', description: 'Bị lật, choáng, làm chậm ngắn hơn 40%.' },
    { id: 'dodgy', name: 'Né đòn', icon: '🤸', description: '30% né được đòn skill của vịt khác.' },
    { id: 'lucky', name: 'Tốt số', icon: '🍀', description: '75% thoát nạn sự kiện sông nước xấu.' },
    { id: 'revenge', name: 'Phục thù', icon: '😤', description: 'Hết bị choáng thì nổi giận lao lên thêm 1,6%.' },
    { id: 'draft', name: 'Hút gió', icon: '🌬️', description: 'Nhanh hơn 7% khi bám sát đuôi một con khác (cách dưới 2% đường đua).' },
    { id: 'leader', name: 'Đầu tàu', icon: '👑', description: 'Nhanh hơn 9% khi đang dẫn đầu.' },
    { id: 'sleepy', name: 'Ngủ nướng', icon: '😴', description: 'Chậm hơn 10% trong 1/3 đầu trận, nhanh hơn 6% trong 1/3 cuối.' },
    { id: 'gambler', name: 'Liều mạng', icon: '🎰', description: 'Cứ 4 giây tung đồng xu: 2 giây nhanh hơn 20% hoặc chậm đi 10%.' },
    { id: 'shell', name: 'Vỏ cứng', icon: '🐚', description: 'Miễn nhiễm bị làm chậm, biến ếch, ru ngủ, bơi ngược (đàn ong, gỗ trôi, gương chói, hộp xui…).' },
    { id: 'heavy', name: 'Nặng ký', icon: '🏋️', description: 'Bị hất, kéo, cuốn lùi chỉ mất một nửa quãng (đổi chỗ, hố đen, đĩa bay thì không).' },
    { id: 'grudge', name: 'Thù dai', icon: '😠', description: 'Con nào dùng skill nhắm thẳng vào mình mà trúng sẽ bị chậm 70% trong 2,5 giây (đòn diện rộng thì không).' },
    { id: 'surfer', name: 'Lướt sóng', icon: '🏄', description: 'Gió thuận, cá heo, ếch cõng đẩy mình xa gấp 2,5 lần, và hay chọn mình hơn.' },
    { id: 'charger', name: 'Sạc pin', icon: '🔋', description: 'Dùng skill xong thì nhanh hơn 35% trong 2,5 giây.' },
    { id: 'runner', name: 'Săn rune', icon: '🔮', description: 'Rune hay rơi vào mình gấp 3 lần, rune tăng tốc kéo dài gấp đôi.' }
  ]);
  const hazards = freeze([
    { id: 'rock', name: 'Vấp đá', icon: '🪨' },
    { id: 'croc', name: 'Cá sấu đớp', icon: '🐊' },
    { id: 'wind', name: 'Gió thuận', icon: '💨' },
    { id: 'whirlpool', name: 'Xoáy nước', icon: '🌀' },
    { id: 'dolphin', name: 'Cá heo cõng', icon: '🐬' }
  ]);
  const runeTypes = freeze([
    { id: 'speed', icon: '⚡', name: 'Nước tăng lực' },
    { id: 'bubble', icon: '🫧', name: 'Bong bóng bảo vệ' },
    { id: 'mystery', icon: '🎁', name: 'Hộp hên xui' }
  ]);
  const PASSIVE = new Set(['mirror', 'buoy']);
  // chaos-v4 race rooms: what lies across the river; `key` is how a duck gets past (up = jump over, down = dive under).
  const OBSTACLES = freeze([{ id: 'log', name: 'Khúc gỗ', icon: '🪵', key: 'up' }, { id: 'rock', name: 'Đá ngầm', icon: '🪨', key: 'up' },
    { id: 'branch', name: 'Cành cây thấp', icon: '🌿', key: 'down' }, { id: 'bird', name: 'Chim sà', icon: '🦅', key: 'down' }]);
  // chaos-v11 lanes: two more keys. left = brake for something that falls or crosses just ahead, right = dash away from
  // something coming from behind or below. Two kinds per key, so every key comes up as often.
  const OBSTACLES_V11 = freeze([...OBSTACLES, { id: 'fall', name: 'Vật rơi trước mặt', icon: '🥥', key: 'left' }, { id: 'cross', name: 'Ghe chạy ngang', icon: '🛶', key: 'left' },
    { id: 'whirl', name: 'Xoáy nước', icon: '🌀', key: 'right' }, { id: 'snap', name: 'Cá sấu đớp', icon: '🐊', key: 'right' }]);
  const DODGE_KEYS = freeze(['up', 'down', 'left', 'right']), DODGE_MARK = freeze({ up: 128, down: 256, left: 16384, right: 32768 });
  // A thing that falls on a duck (or one it jumps into) capsizes it; one from above, behind or below spins it.
  const hitBy = key => (key === 'up' || key === 'left' ? 'capsized' : 'spinning');
  // chaos-v5 lanes: runes lying in a lane too, jump (up) for one floating above the water, dive (down) for one down below.
  const LANE_RUNES = freeze([{ id: 'spark', name: 'Rune tốc độ', icon: '⚡', key: 'up', rune: 'speed' }, { id: 'pearl', name: 'Rune bong bóng', icon: '🫧', key: 'down', rune: 'bubble' }]);
  const OBSTACLE_LABEL = { dodged: 'NÉ ĐẸP!', lucky: 'MAY MẮN NÉ ĐƯỢC!', over: 'BAY QUA CHƯỚNG NGẠI!', smashed: 'GIẪM NÁT CHƯỚNG NGẠI!', hit: 'VẤP CHƯỚNG NGẠI!', immune: 'KHÔNG HỀ HẤN!',
    grabbed: 'ĂN RUNE!', luckyRune: 'MAY MẮN ĂN RUNE!', missed: 'HỤT RUNE!', boosted: 'DÍNH CỤC TĂNG TỐC!' };
  const MAX_DODGES = 60, MAX_PLAYS = 6;
  // Finish distance of a partial race (the display scale of a race room), keyed by what it races with (castScale's prefix
  // keys): a new key press only adds the newest prefix, so rebuilding stays cheap however many keys were pressed.
  const FINISH_CACHE = new Map();
  // Least recently used goes first, so a busy room keeps the prefixes it is still building on.
  function remember(key, make) {
    const value = FINISH_CACHE.has(key) ? FINISH_CACHE.get(key) : make();
    FINISH_CACHE.delete(key); FINISH_CACHE.set(key, value);
    if (FINISH_CACHE.size > 600) FINISH_CACHE.delete(FINISH_CACHE.keys().next().value);
    return value;
  }
  // Skills that hit the leader or scramble the order: the only ones chaos-v3 saves for the last quarter.
  // Self-boosting skills (wings, swap, magnet, rewind, wave, flip) stay mid-race: late, they would all but decide the winner.
  const PLOT_TWISTS = new Set(['torpedo', 'missile', 'lightning', 'blackhole', 'hook', 'bomb', 'hex', 'kraken', 'meteor', 'ufo', 'anchor', 'net', 'cash', 'cloud']);
  // chaos-v3 = chaos-v2 + one weather per race. Weather adds hazards and reweights them.
  // chaos-v2 never touches this table, so its replays stay identical.
  const v3Hazards = freeze([
    { id: 'hippo', name: 'Hà mã trồi lên', icon: '🦛' },
    { id: 'log', name: 'Khúc gỗ trôi', icon: '🪵' },
    { id: 'frog', name: 'Ếch bật nhảy', icon: '🐸' }
  ]);
  // Maps (chaos-v3): one per race, drawn from the seed. Scenery only: zones (fractions of a nominal course,
  // duration × MAP_COURSE) are where the app paints rapids, lotus beds, ice or bridges; `bend` is how the river winds on screen.
  const MAP_COURSE = 1.05;
  const maps = freeze([
    { id: 'jungle', name: 'Sông nhiệt đới', icon: '🌴', chance: 30, bend: { amp: 18, waves: 1.5 }, description: 'Khúc sông hiền hòa uốn nhẹ giữa rừng xanh.', zones: [] },
    { id: 'rapids', name: 'Thác ghềnh', icon: '🏞️', chance: 20, bend: { amp: 26, waves: 2 }, description: 'Sông uốn mạnh qua hai đoạn nước xiết trắng xóa.',
      zones: [{ kind: 'rapids', from: .28, to: .38 }, { kind: 'rapids', from: .6, to: .7 }] },
    { id: 'lotus', name: 'Đầm sen', icon: '🪷', chance: 18, bend: { amp: 12, waves: 1 }, description: 'Đầm nước lặng với hai bãi lá sen và hoa sen hồng.',
      zones: [{ kind: 'lotus', from: .22, to: .34 }, { kind: 'lotus', from: .55, to: .66 }] },
    { id: 'canal', name: 'Kênh phố cổ', icon: '🏯', chance: 16, bend: { amp: 0, waves: 0 }, description: 'Kênh thẳng tắp, bơi chui dưới 3 cây cầu đá.',
      zones: [{ kind: 'bridge', from: .25, to: .25 }, { kind: 'bridge', from: .5, to: .5 }, { kind: 'bridge', from: .75, to: .75 }] },
    { id: 'ice', name: 'Sông băng', icon: '❄️', chance: 16, bend: { amp: 16, waves: 2.5 }, description: 'Dòng sông lạnh với ba mặt băng lấp lánh.',
      zones: [{ kind: 'ice', from: .2, to: .3 }, { kind: 'ice', from: .48, to: .58 }, { kind: 'ice', from: .74, to: .82 }] }
  ]);

  const weathers = freeze([
    { id: 'sunny', name: 'Nắng đẹp', icon: '☀️', chance: 32, extra: 0, weights: {} },
    { id: 'rain', name: 'Mưa rào', icon: '🌧️', chance: 20, extra: 1, weights: { whirlpool: 2, croc: 2, frog: 2 } },
    { id: 'wind', name: 'Gió lớn', icon: '💨', chance: 16, extra: 1, weights: { wind: 5 } },
    { id: 'storm', name: 'Bão sông', icon: '⛈️', chance: 12, extra: 2, weights: { whirlpool: 2, croc: 2, hippo: 2 } },
    // Fog hides the rankings until the last 5 s (app side); night lights only the ducks.
    { id: 'fog', name: 'Sương mù', icon: '🌫️', chance: 10, extra: 1, weights: { log: 3, croc: 2 } },
    { id: 'night', name: 'Đêm trăng', icon: '🌙', chance: 10, extra: 1, weights: { frog: 3, hippo: 2, whirlpool: 2 } }
  ]);
  function weighted(list, weightOf, rng) {
    const total = list.reduce((sum, item) => sum + weightOf(item), 0);
    let roll = rng.integer(total);
    return list.find(item => (roll -= weightOf(item)) < 0);
  }

  // ponytail: helpers copied from chaos-v1 so v1 stays frozen.
  function newSeed() {
    let crypto = root.crypto;
    if (!crypto && typeof require === 'function') crypto = require('node:crypto').webcrypto;
    if (!crypto || !crypto.getRandomValues) throw new Error('Trình duyệt cần hỗ trợ Web Crypto để tạo cuộc đua.');
    return crypto.getRandomValues(new Uint32Array(1))[0];
  }
  function randomFor(seed, salt) {
    let state = (seed ^ salt) >>> 0;
    const uint = () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return (value ^ (value >>> 14)) >>> 0;
    };
    return {
      unit: () => uint() / UINT32,
      integer(limit) {
        const ceiling = UINT32 - UINT32 % limit;
        let value;
        do { value = uint(); } while (value >= ceiling);
        return value % limit;
      }
    };
  }
  function shuffled(values, rng) {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      const j = rng.integer(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function pulseIntegral(boost, time) {
    if (!boost || time <= boost.start) return 0;
    const span = boost.end - boost.start;
    const elapsed = Math.min(span, time - boost.start);
    return boost.strength * (elapsed / 2 - span * Math.sin(2 * Math.PI * elapsed / span) / (4 * Math.PI));
  }

  function cleanInput(names, durationSeconds, seed) {
    if (!Array.isArray(names) || names.length < 2 || names.length > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
    if (!Number.isInteger(durationSeconds) || durationSeconds < 10 || durationSeconds > 600) throw new RangeError('Thời gian đua phải từ 10 đến 600 giây nguyên.');
    if (!Number.isInteger(seed) || seed < 0 || seed >= UINT32) throw new RangeError('Seed phải là số nguyên uint32.');
    return Array.from(names, name => {
      if (typeof name !== 'string' || !name.trim()) throw new TypeError('Tên vịt không được để trống.');
      if (Array.from(name.trim()).length > 40) throw new RangeError('Tên vịt tối đa 40 ký tự.');
      return name.trim();
    });
  }

  // Twist slots: one per duck skill plus hazards, spread over the race with
  // density rising toward the finish, then spaced in whole ticks.
  // rules: chaos-v2 = V2_RULES (frozen by golden hashes); chaos-v3 makes last-second rock trips rarer.
  function planSlots(racers, duration, hazardRng, scheduleRng, weather, rules, finaleRng) {
    const H = tuning.hazard, count = racers.length;
    const slots = racers.map(r => ({ kind: 'skill', actorId: r.id, passive: PASSIVE.has(r.skill.id) }));
    // Retired day rule "double" (old races only): every active skill gets a second slot.
    if (rules.doubleSkill) racers.filter(r => !PASSIVE.has(r.skill.id)).forEach(r => slots.push({ kind: 'skill', actorId: r.id, passive: false }));
    const hazardCount = (H.countMin + hazardRng.integer(H.countMax - H.countMin + 1) + (weather?.extra || 0)) * Math.ceil(count / 7) * (rules.hazardScale || 1);
    const pickHazard = weather ? () => weighted(rules.hazards, h => weather.weights[h.id] || 1, hazardRng) : () => rules.hazards[hazardRng.integer(rules.hazards.length)];
    for (let i = 0; i < hazardCount; i++) slots.push({ kind: 'hazard', hazard: pickHazard() });
    // chaos-v6 race room: one more river event, the plot twist, spread late with the plot skill below (the owners fire
    // the skills, so the plot skill may come early; this one stays late whatever they cast).
    if (rules.plotHazard) slots.push({ kind: 'hazard', hazard: pickHazard(), plot: true });
    const first = tuning.firstPhase, last = duration - 0.2, minGap = rules.gap ?? tuning.minGap;
    let stride = minGap; // seconds between twists; chaos-v3 shrinks it only when the field is too big to fit
    if (!rules.midSpread) for (const slot of slots) {
      const lateRock = slot.hazard?.id === 'rock' && scheduleRng.unit() < rules.rockLateChance;
      const end = rules.finaleChance && slot.hazard?.id === 'rock' ? duration - H.rockLateWindow : duration;
      slot.time = lateRock
        ? duration - H.rockLateWindow + scheduleRng.unit() * (H.rockLateWindow - 0.3)
        : first + (end - first) * scheduleRng.unit() ** TIME_EXPONENT;
    }
    // chaos-v3 pacing: twists spread evenly from ~1/8 to ~3/4 (one equal stratum each, random order),
    // jittered only as far as keeps them `stride` apart, so no two ever overlap; the last quarter
    // keeps one order-changing skill (plus the finale rock in some races).
    if (rules.midSpread) {
      const active = slots.filter(sl => sl.kind === 'skill' && !sl.passive), plot = active.filter(sl => PLOT_TWISTS.has(racers[sl.actorId].skill.id));
      // With no plot skill dealt, any active skill may close the race, but never the tornado or the dragon (too decisive late).
      const pool = plot.length ? plot : active.filter(sl => !['tornado', 'dragon'].includes(racers[sl.actorId].skill.id));
      shuffled(pool, scheduleRng).slice(0, 1).forEach(sl => { sl.plot = true; });
      const ordinary = slots.filter(sl => !sl.plot), from = duration * .12, to = duration * .74;
      stride = Math.min(minGap, (to - from) / ordinary.length);
      const spread = (list, a, b) => { const w = (b - a) / list.length, slack = Math.max(0, w - stride);
        list.forEach((sl, i) => { sl.time = a + w * (i + .5) + (scheduleRng.unit() - .5) * slack; }); };
      // Passive slots (mirror, buoy) take the last strata, so they have most of the race to react
      // before their fallback fires (a used one just leaves a short calm before the last quarter).
      spread([...shuffled(ordinary.filter(sl => !sl.passive), scheduleRng), ...ordinary.filter(sl => sl.passive)], from, to);
      spread(slots.filter(sl => sl.plot), rules.calmEnd ? duration * (rules.calmEnd - .15) : duration * .8, rules.calmEnd ? duration * rules.calmEnd : duration - 1);
    }
    // chaos-v3 finale: a rock in the last 2 s that always trips the leader out of the win. chaos-v6 (tuning.finale): between
    // `from` and `to` of the race instead, before any duck gets to the line, so a duck seen at the line is never tripped.
    const F = rules.tuning?.finale;
    if (finaleRng && finaleRng.unit() < rules.finaleChance) slots.push({ kind: 'hazard', hazard: hazards[0], finale: true,
      time: F ? duration * (F.from + (F.to - F.from) * finaleRng.unit()) : duration - 0.6 - finaleRng.unit() * 1.4 });
    const visible = slot => slot.kind === 'hazard' || !slot.passive;
    const byTime = () => slots.sort((a, b) => a.time - b.time);
    byTime();
    // Late guarantee first: it may pull an early slot, which the early guarantee then refills.
    // (chaos-v3 skips both: its even spread already covers the start and the last quarter.)
    if (!rules.midSpread && !slots.some(s => visible(s) && s.time >= duration - 2)) {
      const late = [...slots].reverse();
      const pick = (rules.lateGuaranteePrefersRock ? late.find(s => s.hazard?.id === 'rock') : late.find(s => s.kind === 'hazard' && s.hazard.id !== 'rock'))
        || late.find(s => s.kind === 'hazard') || late.find(visible);
      pick.time = duration - 2 + scheduleRng.unit() * 1.7;
      byTime();
    }
    // Spacing can push a slot later by one gap per earlier (passive) slot, so the
    // early guarantee keeps that much margin before the first third ends.
    const earlyEnd = Math.max(first, duration / 3 - (slots.filter(s => !visible(s)).length + 1) * minGap - 0.05);
    if (!rules.midSpread && !slots.some(s => visible(s) && s.time < earlyEnd)) {
      slots.find(visible).time = first + scheduleRng.unit() * (earlyEnd - first);
      byTime();
    }
    // Whole-tick spacing keeps the gap exact after quantization.
    const firstTick = Math.round(first * HZ), lastTick = Math.round(last * HZ);
    const gap = Math.max(0, Math.min(Math.floor(stride * HZ + 1e-6), Math.floor((lastTick - firstTick) / slots.length)));
    slots.forEach(s => { s.tick = Math.min(lastTick, Math.max(firstTick, Math.round(s.time * HZ))); });
    for (let i = 1; i < slots.length; i++) slots[i].tick = Math.max(slots[i].tick, slots[i - 1].tick + gap);
    slots[slots.length - 1].tick = Math.min(slots[slots.length - 1].tick, lastTick);
    for (let i = slots.length - 2; i >= 0; i--) slots[i].tick = Math.min(slots[i].tick, slots[i + 1].tick - gap);
    // The finale takes the latest tick so no twist can undo it.
    const finale = slots.find(sl => sl.finale);
    if (finale) { const lastSlot = slots.reduce((a, b) => (b.tick >= a.tick ? b : a)); [finale.tick, lastSlot.tick] = [lastSlot.tick, finale.tick]; }
    return slots;
  }

  // Day rules (chaos-v3): the app draws a new one for every round; it rides in the lineup so a replay rebuilds the same race.
  const dayRules = freeze([
    { id: 'chaos', name: 'Vòng hỗn loạn', icon: '🌀', description: 'Sự kiện sông nước nhiều gấp đôi.' },
    { id: 'runes', name: 'Mưa rune', icon: '💎', description: 'Rune trên sông nhiều gấp đôi.' },
    { id: 'storm', name: 'Trời nổi giông', icon: '⛈️', description: 'Không có nắng đẹp: trận nào cũng mưa, gió, bão, sương mù hoặc đêm.' },
    { id: 'thriller', name: 'Về đích nghẹt thở', icon: '🎬', description: 'Trận nào cũng có cú vấp đá sát đích quật ngã con dẫn đầu.' },
    { id: 'comeback', name: 'Lội ngược dòng', icon: '🍀', description: 'Bùa may của người đang thua mạnh gấp đôi.' }
  ]);
  // Retired day rules: never drawn or shown again, kept only so races already played with them rebuild the same.
  const retiredRules = freeze([{ id: 'double', name: 'Skill kép', icon: '⚡', description: 'Mỗi vịt tung skill chủ động 2 lần (đã bỏ).' }]);
  const RULE_TWEAKS = { chaos: { hazardScale: 2 }, double: { doubleSkill: true }, runes: { runeScale: 2 }, storm: { noSun: true }, thriller: { finaleChance: 1 }, comeback: { luckScale: 2 },
    // chaos-v12 kì ngộ (the ids below are new; 'double' above is the retired skill rule, so points x2 is 'points2').
    dense: { laneScale: 1.5 }, games: { gamesEach: 2 }, duel2: { duels: 2 }, noskill: { noSkills: true }, reverse: { reverse: true, luckScale: 0 }, points2: {},
    // chaos-v14 kì ngộ: `wind` = extra speed for a duck within `gap`% of the course behind another; `carp` = extra speed of
    // the lineup's fast lanes; `quizScale` = how many times a game's reward and punishment; `toad` = when (share of the race)
    // the last duck may swap places with the leader.
    wind: { wind: { boost: 0.1, gap: 3 } }, carp: { carp: 0.1 }, trial: { quizScale: 2 }, toad: { toad: { from: 0.4, to: 0.6 } },
    // chaos-v18 kì ngộ: `sides` = the Thủy side's and the Sơn side's windows (shares of the race) and their extra speed;
    // `ogre` = when it chases (shares of the race), how far behind the last duck it starts (% of the course), how much
    // faster than the average duck it runs, its bite (push back %, hold s; once per duck) and its pause after a bite (s); `tuthuc` = when
    // the leader vanishes and when it returns (shares of the race). Ông Tơ and Chú Cuội leave the river alone.
    thread: {}, cuoi: {}, sides: { sides: { boost: 0.15, water: [0.3, 0.45], mountain: [0.55, 0.7] } },
    ogre: { ogre: { from: 0.25, to: 0.75, start: 3, speed: 0.12, push: 3, hold: 1, pause: 2.5 } },
    tuthuc: { tuthuc: { from: 0.4, to: 0.5, backFrom: 0.75, backTo: 0.85 } } };
  // chaos-v12: the day rule becomes the race's "kì ngộ", which a god announces at the start. Mild ones come up often; big
  // ones (`big`) rarely (the app draws them). `says` is what the god proclaims. Reversed scoring and double points are
  // counted by the day's scoring (tournament.js), not by the river.
  const KI_NGO = freeze([
    { id: 'chaos', name: 'Vòng hỗn loạn', icon: '🌀', description: 'Sự kiện sông nước nhiều gấp đôi.', says: 'Ta khuấy động dòng sông: sự kiện nhiều gấp đôi!' },
    { id: 'runes', name: 'Mưa rune', icon: '💎', description: 'Rune trên sông nhiều gấp đôi.', says: 'Ta rải rune khắp sông: nhặt cho kỹ!' },
    { id: 'storm', name: 'Trời nổi giông', icon: '⛈️', description: 'Không có nắng đẹp: mưa, gió, bão, sương mù hoặc đêm.', says: 'Ta gọi giông tố: hôm nay không có nắng đẹp!' },
    { id: 'comeback', name: 'Lội ngược dòng', icon: '🍀', description: 'Bùa may của người đang thua mạnh gấp đôi.', says: 'Ta phù hộ kẻ yếu: bùa may của người đang thua mạnh gấp đôi!' },
    { id: 'dense', name: 'Sông dày vật cản', icon: '🪨', description: 'Chướng ngại trong làn nhiều gấp rưỡi.', says: 'Ta thả thêm vật cản: né cho kỹ, chướng ngại nhiều gấp rưỡi!' },
    { id: 'games', name: 'Hội trò chơi', icon: '🎮', description: 'Mỗi người chơi hai mini game thay vì một.', says: 'Ta mở hội: mỗi người chơi hai trò thay vì một!' },
    { id: 'reverse', name: 'Vòng đảo ngược', icon: '🔄', big: true, description: 'Về chót được điểm nhất, về nhất bị điểm chót.', says: 'Ta đảo ngược trời đất: ai về chót được tính điểm nhất!' },
    { id: 'points2', name: 'Nhân đôi điểm', icon: '⭐', big: true, description: 'Điểm ván này nhân đôi cho tất cả; ai đã bật sao hy vọng thành x4.', says: 'Ta ban phúc: điểm ván này nhân đôi!' },
    { id: 'duel2', name: 'Đấu trường kép', icon: '⚔️', big: true, description: 'Hai trận đấu trường sinh tử trong một ván.', says: 'Ta mở hai đấu trường sinh tử trong ván này!' },
    { id: 'noskill', name: 'Cấm skill', icon: '🚫', big: true, description: 'Không ai được tung skill: chỉ còn né và mini game.', says: 'Ta phong ấn mọi skill: chỉ còn tài né và trò chơi!' },
    { id: 'thriller', name: 'Về đích nghẹt thở', icon: '🎬', big: true, description: 'Chắc chắn có đá ngầm sát đích quật ngã con dẫn đầu.', says: 'Ta đặt đá ngầm sát đích: con dẫn đầu coi chừng!' }
  ]);

  // smartTargets (chaos-v3): random picks lean toward the leading ducks.
  // epic (chaos-v3): hook reels in the leader, wave sweeps the top 3 behind the caster.
  // finaleChance (chaos-v3): share of races ending with a decisive rock trip.
  const V2_RULES = freeze({ skills, hazards, weather: false, rockLateChance: tuning.hazard.rockLateChance, lateGuaranteePrefersRock: true, smartTargets: false });
  // chaos-v2 skills that work differently in chaos-v3 get their own description there.
  const V3_TEXT = { tornado: 'Cuốn 3 con dẫn đầu lên trời, quăng văng về cuối đoàn, quay mòng mòng.',
    buoy: 'Chặn đòn đầu tiên, kể cả đòn diện rộng, rồi xẹp; không ai đánh thì đến giờ nảy vượt 1 con.',
    mirror: 'Dội ngược đòn đầu tiên và bật lên vượt 1 con; không ai đánh thì đến giờ chiếu chói con dẫn đầu (chậm 50% trong 1,5 giây).',
    swap: 'Đổi chỗ với một con đang hơn mình 1–3 bậc; con bị đổi choáng quay 0,8 giây.' };
  // Skill tiers (chaos-v3): S = big, race-turning effects; C = small or chancy ones. Tuned so S wins only a little more than C.
  const V3_TIER = { tornado: 'S', magnet: 'S', rewind: 'S', wave: 'S', blackhole: 'S', freeze: 'S',
    wings: 'A', lightning: 'A', hook: 'A', missile: 'A', giant: 'A', ghost: 'A',
    rocket: 'B', swap: 'B', torpedo: 'B', hex: 'B', dice: 'B', copycat: 'B', mirror: 'B', lullaby: 'B', buoy: 'B',
    balloon: 'C', reverse: 'C', bomb: 'C', flip: 'C', bees: 'C', banana: 'C',
    kraken: 'S', dragon: 'S', meteor: 'S', whale: 'A', ufo: 'A', pirate: 'A', wheel: 'B', anchor: 'B', volcano: 'C', fireworks: 'C' };
  const V3_RULES = freeze({ maps: true, skills: freeze([...skills, ...v3Skills].map(s => ({ ...s, ...(V3_TEXT[s.id] ? { description: V3_TEXT[s.id] } : {}), tier: V3_TIER[s.id] }))), hazards: freeze([...hazards, ...v3Hazards]), weather: true, rockLateChance: 0, lateGuaranteePrefersRock: false, smartTargets: true, epic: true, finaleChance: .4, midSpread: true, gap: 2, traits });
  // chaos-v4: the chaos-v3 rules plus ten skills, river obstacles in race rooms and retuned skills. It has its own
  // tuning, so chaos-v3 replays rebuild exactly as they were played.
  const V4_TIER = { pho: 'B', coffee: 'B', cash: 'A', net: 'B', kite: 'A', cloud: 'S', hourglass: 'S', loudspeaker: 'C', portal: 'C', xeom: 'A' };
  const V4_TUNE = {
    // lines across the course (one fewer below `longRace` s) between `from` and `to` of it; a key counts when pressed
    // `window` to `lead` s before the duck gets there; `luck` = share a duck nobody steers gets past; a jump/dive lasts `hop` s.
    obstacle: { lines: 4, longRace: 50, from: 0.18, to: 0.86, jitter: 0.5, window: 3, lead: 1, luck: 0.6, stun: 0.8, hop: 0.6 },
    pho: { eat: 0.6, boost: 0.4, time: 4 }, coffee: { time: 4, boost: 0.18 }, cash: { time: 1.4 }, net: { time: 0.8, pull: 1, pullTime: 1 },
    kite: { time: 2.5, boost: 0.35 }, cloud: { time: 4, slow: 0.45, stun: 1.3 }, hourglass: { time: 2, behind: 2 },
    loudspeaker: { range: 8, min: 2, time: 1.2 }, portal: { lead: 0.3, leaderHop: 2 }, xeom: { pass: 2, lead: 0.3, leaderHop: 2 },
    // Balance for 55 s races (win share within about ±10% of fair): knockbacks and passes trimmed, stuns lengthened.
    epic: { wavePush: 6.5 }, dragon: { knock: 2, ride: 1.5 }, rewind: { seconds: 1.6 }, tornado: { keep: 0.8, spin: 1 }, magnet: { to: 5 }, kraken: { pull: 1.5, time: 0.8 },
    wings: { passMax: 2 }, whale: { pass: 2 }, ghost: { pass: 1 }, ufo: { mistake: 0.2, lift: 0.6 }, lightning: { stun: 1.7 }, missile: { stun: 1.3 },
    torpedo: { stun: 3.5 }, hex: { time: 3.6 }, anchor: { time: 1.6 }, dice: { bustStun: 2 }, balloon: { time: 4.5 }, volcano: { knock: 5, selfUp: true },
    fireworks: { stun: 1.8 }, banana: { stun: 3.8 }, reverse: { time: 2.5 }, bees: { time: 4 }, bomb: { stun: 1.8, knock: 11 }
  };
  // Number tweaks above, in the card text.
  const V4_TEXT = { wings: 'Bay vượt lên 2 con phía trước.', magnet: 'Hút mình lên hạng 5 (đang hạng 3–6 thì lên thêm 1 bậc); đang nhì thì vọt lên dẫn luôn.',
    rewind: 'Mọi con khác bị tua lùi về chỗ của 1,6 giây trước.', lightning: 'Sét đánh trúng 2 con dẫn đầu, lật thuyền 1,7 giây.',
    torpedo: 'Ném vào con đang dẫn đầu, làm nó lật thuyền 3,5 giây.', reverse: 'Hai con dẫn đầu quay đầu bơi ngược chiều 2,5 giây.',
    bees: 'Đàn ong đuổi 2 con dẫn đầu, chậm 60% trong 4 giây.', balloon: 'Buộc bóng bay vào con dẫn đầu, nhấc nó lơ lửng khỏi mặt nước 4,5 giây.',
    hex: 'Biến con dẫn đầu thành ếch 3,6 giây, nhảy chậm còn 45%.', anchor: 'Quăng neo móc con dẫn đầu, kéo lê còn nửa tốc độ trong 1,6 giây; dây xích kéo mình lao lên.',
    whale: 'Cá voi trồi lên phun mình bay vượt 2 con; cú đáp tóe nước hất lùi 2 con gần nhất.',
    fireworks: 'Bắn 4 quả pháo hoa rơi ngẫu nhiên, trúng con nào con đó lật 1,8 giây (mình cũng có thể dính).',
    dragon: 'Rồng nước cõng mình lao lên, quật mọi con phía trước lùi 2% và quay mòng mòng.',
    ghost: 'Hóa ma lướt xuyên qua 1 con phía trước, hù nó chậm lại, rồi tàng hình 2 giây: mọi đòn xuyên qua.',
    kraken: 'Xúc tu trồi lên tóm 3 con dẫn đầu, kéo lùi 1,5% và giữ đứng im 0,8 giây.',
    volcano: 'Đá nham thạch rơi trúng 3 con bất kỳ: hên thì bị hất lên, xui thì lùi và quay; trúng chính mình thì luôn được hất lên.',
    ufo: 'Tia sáng hút con dẫn đầu lên trời rồi thả ở nửa sau đoàn. 20% bắt nhầm chính mình, thả lên tốp đầu.' };
  const merged = (base, over) => Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(over)])]
    .map(k => [k, base[k] && over[k] && typeof base[k] === 'object' ? { ...base[k], ...over[k] } : over[k] ?? base[k]]));
  const TUNING_V4 = freeze(merged(tuning, V4_TUNE));
  const V4_RULES = freeze({ ...V3_RULES, skills: freeze([...V3_RULES.skills.map(s => (V4_TEXT[s.id] ? { ...s, description: V4_TEXT[s.id] } : s)),
    ...v4Skills.map(s => ({ ...s, tier: V4_TIER[s.id] }))]), obstacles: true, tuning: TUNING_V4 });
  // chaos-v5: chaos-v4 with lanes (race rooms: each lane its own obstacles and runes at random spots, all in sight from
  // the start, instead of lines across the river) and a calm finish: no finale rock, twists `gap` s apart, casts by
  // `castBy` of the race, nothing after `calmEnd` of it. Its own tuning, so chaos-v4 races replay exactly.
  const V5_TUNE = {
    // per lane: `count` obstacles (one fewer below `longRace` s) and `runes` runes at random spots between `from` and `to`
    // of the course, at least `gap` of it apart (time to press for each); a key counts when pressed `window` to `lead` s
    // before the duck gets there; `luck` = share a duck nobody steers gets past (or grabs); a jump/dive lasts `hop` s.
    lane: { count: 4, runes: 2, longRace: 50, from: 0.15, to: 0.78, gap: 0.05, window: 3, lead: 1, luck: 0.6, stun: 0.8, hop: 0.6 },
    kite: { boost: 0.45 }, whale: { leaderHop: 2, knock: 1 } };
  const TUNING_V5 = freeze(merged(TUNING_V4, V5_TUNE));
  const V5_TEXT = { kite: 'Thả diều bay lơ lửng 2,5 giây, nhanh hơn 45% và bay qua mọi chướng ngại.' };
  const V5_RULES = freeze({ ...V4_RULES, skills: freeze(V4_RULES.skills.map(s => (V5_TEXT[s.id] ? { ...s, description: V5_TEXT[s.id] } : s))), lanes: true, tuning: TUNING_V5,
    finaleChance: 0, gap: 3, castBy: 0.45, calmEnd: 0.85 });
  // No finale rock in chaos-v5, so its day rule is no longer drawn (it stays known for the races played with it).
  const V5_DAY_RULES = freeze(dayRules.filter(r => r.id !== 'thriller')), V5_RETIRED_RULES = freeze([...retiredRules, ...dayRules.filter(r => r.id === 'thriller')]);
  // chaos-v6: chaos-v5 with the finale rock back (`finaleChance` of races, every race under the 🎬 day rule) and, in race
  // rooms, a plot twist the casts cannot move: one random river event between `calmEnd` - .15 and `calmEnd` of the race.
  // The calm stretch after it stays, so the last seconds hold at most the finale rock and the final sprint.
  // The finale rock trips the leader 5 s or so before the line (`from`–`to` of the race), before any duck gets there: the
  // line is where the winner ends, so a rock in the last 2 s could trip a duck already seen at the line out of the win.
  const TUNING_V6 = freeze(merged(TUNING_V5, { finale: { from: 0.88, to: 0.92, stun: 0.7, reach: 0.6 } }));
  const V6_RULES = freeze({ ...V5_RULES, tuning: TUNING_V6, finaleChance: 0.4, roomPlot: true });
  // chaos-v7: chaos-v6 with a longer time to cast. The skills nobody cast still cast themselves 3 s apart, from `autoFrom`
  // of the race, and each owner may cast until just before their own one (`castBy` only caps it at the calm finish).
  const V7_RULES = freeze({ ...V6_RULES, castBy: 0.85, autoFrom: 0.47 });
  // chaos-v8: chaos-v7 with a quiz for every duck in race rooms. Each meets one question at its own moment, spread between
  // `from` and `to` of the race, and has `time` s to pick one of three answers. Right (or, for a duck nobody steers, lucky
  // at `luck`): a speed rune. Wrong or too late: punished from the sky, one of three, drawn per quiz: lightning (capsized
  // `stun` s), a rain cloud (`slow` slower for `slowTime` s) or a wave (pushed back `knock`% and spun `spin` s). Its lane
  // keeps quiet from `quiet` s before until just after, so nobody has to dodge while answering.
  const TUNING_V8 = freeze(merged(TUNING_V6, { quiz: { from: 0.22, to: 0.66, time: 5, luck: 0.6, stun: 1.5, slow: 0.4, slowTime: 3, knock: 3, spin: 0.6, quiet: 1 } }));
  const V8_RULES = freeze({ ...V7_RULES, tuning: TUNING_V8, quiz: true });
  const QUIZ_PENALTIES = freeze(['lightning', 'cloud', 'wave']);
  const QUIZ_LABEL = { right: 'TRẢ LỜI ĐÚNG!', lucky: 'ĐOÁN BỪA MÀ TRÚNG!', pass: 'ĐẠT!', excellent: 'XUẤT SẮC!', lightning: 'TRỜI PHẠT: SÉT ĐÁNH!', cloud: 'TRỜI PHẠT: MÂY MƯA!', wave: 'TRỜI PHẠT: SÓNG ĐẨY LÙI!' };
  const QUIZ_ICON = { right: '✅', lucky: '🍀', pass: '👍', excellent: '🌟', lightning: '⚡', cloud: '🌧️', wave: '🌊' };
  // chaos-v11: what a mini game's grade (lineup.answers[duck][1]) means.
  const GAME_GRADES = freeze(['miss', 'pass', 'excellent']);
  // chaos-v9: chaos-v8 with six skills that bring new rules (traps in a rival's lane, a riddle that can backfire, a speed
  // camera, a pickpocket, a toll gate, an upside-down world), and ducks nobody steers get past lane things and quizzes
  // more often (`luck`), so a player who is not in the room is not left far behind.
  const v9Skills = freeze([
    { id: 'traps', name: 'Bẫy liên hoàn', icon: '🚧', description: 'Thả liền 3 chướng ngại vào làn con dẫn đầu, xen kẽ cao thấp: chủ vịt phải bấm né đủ cả 3, trượt cái nào vấp cái đó.' },
    { id: 'riddle', name: 'Đố mẹo', icon: '❓', description: 'Bắt con dẫn đầu giải gấp một câu đố trong 4 giây: sai hoặc hết giờ thì nó bị trời phạt; trả lời đúng thì đòn dội ngược vào mình.' },
    { id: 'camera', name: 'Camera phạt nguội', icon: '📸', description: 'Dựng camera 8 giây: con nào tung skill lúc đó bị tịch thu skill và phạt khựng 1 giây; tiền phạt đẩy mình lên.' },
    { id: 'pickpocket', name: 'Móc túi', icon: '🦹', description: 'Móc skill chưa dùng của con gần nhất phía trên mình và tung luôn cho mình; con đó mất skill. Không ai còn skill thì móc ví, lướt lên một đoạn.' },
    { id: 'toll', name: 'Trạm BOT', icon: '🚏', description: 'Dựng trạm thu phí ngay chỗ mình trong 6 giây: con nào phía sau bơi qua trạm bị thu 0,7% đường đua, tiền phí đẩy mình lên.' },
    { id: 'upside', name: 'Thế giới đảo ngược', icon: '🙃', description: 'Đảo ngược 4 giây: hạng càng thấp bơi càng nhanh, con chót nhanh hơn 60%, con dẫn đầu chậm đi 30%.' }
  ]);
  const V9_TIER = { traps: 'A', riddle: 'B', camera: 'B', pickpocket: 'A', toll: 'B', upside: 'A' };
  const TUNING_V9 = freeze(merged(TUNING_V8, {
    lane: { luck: 0.75 }, quiz: { luck: 0.75 },
    // `count` things in the target's lane, keys alternating, `every` s apart, the first met `first` s after the cast; harder
    // than the lane's own (`luck` for a duck nobody steers). Each trip pushes back `knock`% and spins `spin` s, stunned or
    // not, so every one missed costs ground
    traps: { count: 3, first: 3, every: 1.5, luck: 0.4, knock: 1.3, spin: 0.5 },
    // `time` s to answer; a duck nobody steers is right at `luck` (and the riddle backfires); punished as by a quiz
    riddle: { time: 4, luck: 0.4 },
    // for `time` s a skill cast by another duck is taken and its owner stopped `stun` s; each fine pushes the owner `fine`%
    camera: { time: 8, stun: 1, fine: 1.5 },
    // nothing left to steal: the purse, a `purse`% surge
    pickpocket: { purse: 2 },
    // for `time` s each duck that swims past pays `fee`% of the course, which pushes the owner on
    toll: { time: 6, fee: 0.7 },
    // for `time` s the last duck `fast` faster and the leader `slow` slower, the others in between by rank
    upside: { time: 4, fast: 0.6, slow: 0.3 }
  }));
  const V9_RULES = freeze({ ...V8_RULES, skills: freeze([...V8_RULES.skills, ...v9Skills.map(s => ({ ...s, tier: V9_TIER[s.id] }))]), tuning: TUNING_V9 });
  // chaos-v10: chaos-v9 without the speed camera (taken out of the deck on 2026-11-24). chaos-v9 races still rebuild with it.
  const V10_RULES = freeze({ ...V9_RULES, skills: freeze(V9_RULES.skills.filter(s => s.id !== 'camera')) });
  // chaos-v11: chaos-v10 with a mini game box and four-way lanes.
  // - Each duck's quiz slot holds one of `games`, dealt from a shuffled deck so a race mixes them; each lasts quiz.time s.
  //   The quiz keeps its question. For the others the player's page judges the play and sends a grade in lineup.answers
  //   (GAME_GRADES): excellent = a speed rune `excellent` times as long, pass = a speed rune, miss or late = the sky.
  // - Lanes hold things for four keys (OBSTACLES_V11), as many as fit: one per `every` s of the lane stretch, at least
  //   `gapTime` s apart, so a longer race meets more of them.
  const TUNING_V11 = freeze(merged(TUNING_V9, { quiz: { time: 6, excellent: 1.6 }, lane: { every: 5.5, gapTime: 3 } }));
  const V11_TRAPS = 'Thả liền 3 chướng ngại vào làn con dẫn đầu, mỗi cái một hướng né khác nhau: chủ vịt phải bấm né đủ cả 3, trượt cái nào vấp cái đó.';
  const V11_RULES = freeze({ ...V10_RULES, skills: freeze(V10_RULES.skills.map(s => (s.id === 'traps' ? { ...s, description: V11_TRAPS } : s))), tuning: TUNING_V11, games: freeze(['quiz', 'code', 'cups', 'frogs', 'throw']), laneKinds: OBSTACLES_V11 });
  // chaos-v12: chaos-v11 with four more games, the duel arena and the kì ngộ.
  // - The game deck adds fish, balloon, catch and numbers. A player's page sends each play in lineup.plays: a list per duck
  //   of [race time, value, score] (value: the quiz choice or the game's grade; score 0–1000, the finer measure a duel
  //   compares; 0 for a quiz).
  // - The duel arena: `duels` (1, or 2 with the kì ngộ) pairs of ducks whose owners steer (pilots), drawn from the seed, play
  //   the same quiz or game in one slot instead of their own. The better play wins (a right quiz answer or a higher grade,
  //   then a higher score, then the earlier one; a dead heat goes to the duck behind): the winner steals `steal`% of the
  //   course from the loser (who also flinches `stun` s). A miss or no play cannot win: if neither does better, the sky
  //   punishes both.
  // - The kì ngộ (KI_NGO) replaces the day rule; it may give each duck `gamesEach` slots, `duels` duels, `laneScale` times
  //   the lane things, no skills (`noSkills`), or reversed scoring (`reverse`: a duck nobody steers then gets past things
  //   on the opposite of its luck, so its absent owner is not hurt by a fast duck, and the day's luck boost is off).
  const TUNING_V12 = freeze(merged(TUNING_V11, { duel: { steal: 2.5, stun: 0.6 } }));
  const V12_GAMES = freeze(['quiz', 'code', 'cups', 'frogs', 'throw', 'fish', 'balloon', 'catch', 'numbers']);
  const V12_RULES = freeze({ ...V11_RULES, tuning: TUNING_V12, games: V12_GAMES, duel: true, kiNgo: KI_NGO });
  // chaos-v13: chaos-v12 where, under the reversed scoring (kì ngộ "reverse"), every lane thing is a speed pad: one met
  // undodged pushes its duck `boost`% of the course ahead over `boostTime` s (about what a trip costs elsewhere). The last
  // duck scores most, so nobody wants one: the keys dodge as usual, and a duck nobody steers gets past on its own luck
  // again (in chaos-v12 it got past on the opposite of its luck, as a trip helped it). Its kì ngộ text says so.
  const TUNING_V13 = freeze(merged(TUNING_V12, { lane: { boost: 1.3, boostTime: 1.2 } }));
  const KI_NGO_V13 = freeze(KI_NGO.map(r => r.id !== 'reverse' ? r : { ...r,
    description: 'Về chót được điểm nhất, về nhất bị điểm chót. Chướng ngại hóa cục tăng tốc: dính là bị đẩy lên trước, né cho kỹ!',
    says: 'Ta đảo ngược trời đất: ai về chót được tính điểm nhất, chướng ngại hóa cục tăng tốc, dính là bị đẩy lên!' }));
  const V13_RULES = freeze({ ...V12_RULES, tuning: TUNING_V13, kiNgo: KI_NGO_V13, speedPads: true });
  // chaos-v14: chaos-v13 with four more kì ngộ (their numbers in RULE_TWEAKS). The deal also names `fastLanes` ducks
  // (lineup.fast, kept secret until the race like the kì ngộ itself) whose lane runs fast in the kì ngộ "carp"; every other kì ngộ ignores them.
  const KI_NGO_V14 = freeze([...KI_NGO_V13,
    { id: 'wind', name: 'Gió lùa', icon: '🌬️', description: 'Vịt bám sát đuôi con phía trước được gió đẩy nhanh hơn.', says: 'Ta thổi gió lùa: con nào bám sát đuôi con phía trước được gió đẩy!' },
    { id: 'carp', name: 'Cá chép vượt Vũ Môn', icon: '🐟', description: 'Có làn nước xiết: vịt nào ở đó bơi nhanh hơn cả trận.', says: 'Ta khơi làn nước xiết: vịt nào ở đó bơi nhanh như cá chép vượt Vũ Môn!' },
    { id: 'trial', name: 'Đố hiểm', icon: '🎯', description: 'Mini game thưởng gấp đôi, phạt cũng gấp đôi.', says: 'Ta ra đề hiểm: chơi giỏi thưởng gấp đôi, chơi hỏng phạt gấp đôi!' },
    { id: 'toad', name: 'Cóc kiện trời', icon: '🐸', big: true, description: 'Giữa trận, con về chót đổi chỗ với con dẫn đầu (báo trước 3 giây).', says: 'Ta kiện trời cho kẻ đứng chót: giữa trận, con chót đổi chỗ con đầu!' }]);
  const V14_RULES = freeze({ ...V13_RULES, kiNgo: KI_NGO_V14, fastLanes: 2 });
  // chaos-v15: a duck nobody steers gets past its lane things (and grabs its runes) and passes its quizzes, mini games and
  // duels at `luck` 50% (75% since chaos-v9): a player who steers is ahead of one who does not.
  const TUNING_V15 = freeze(merged(TUNING_V13, { lane: { luck: 0.5 }, quiz: { luck: 0.5 } }));
  const V15_RULES = freeze({ ...V14_RULES, tuning: TUNING_V15 });
  // chaos-v16: four surprise score kì ngộ (big). Số đỏ, Lý Thông and Hũ nhân leave the river alone: the race draws their
  // hidden value (the red place, the thief's place 2..N, the jar factor; negative = divided), the day scores it.
  // Quà bất ngờ: players buy sealed boxes in a market at the start (lineup.gifts); each buyer's box comes from the seed and
  // their duck (giftBoxFor), a points box is scored by the day, a river box acts on the duck `gift.at` s after GO (🔀 at a
  // moment between `swapFrom` and `swapTo` of the race). `good`: null = either way. A river box is about one lane thing.
  const KI_NGO_V16 = freeze([...KI_NGO_V14,
    { id: 'gift', name: 'Quà bất ngờ', icon: '🎁', big: true, description: 'Lúc xuất phát mở chợ quà 8 giây: ai muốn thì bỏ 1 điểm mua một hộp quà bí mật, có thể tốt có thể xấu.', says: 'Ta mở kho phát quà: 1 điểm một hộp, hên xui tự chịu!' },
    { id: 'lucky', name: 'Số đỏ', icon: '🔴', big: true, description: 'Một hạng được chấm số đỏ bí mật, mở ở vạch đích: về đúng hạng đó điểm nhân ba.', says: 'Ta chấm số đỏ cho một hạng: về đúng hạng đó điểm nhân ba!' },
    { id: 'thief', name: 'Lý Thông cướp công', icon: '🦹', big: true, description: 'Một hạng bí mật (từ hạng 2 trở xuống) đổi điểm với con về nhất, mở ở vạch đích.', says: 'Ta núp ở một hạng bí mật: về đích xong, hạng đó cướp công con về nhất!' },
    { id: 'jar', name: 'Hũ nhân bí ẩn', icon: '🏺', big: true, description: 'Điểm cả ván nhân 1, 2, 3 hoặc chia 2, chia 3 (làm tròn lên), mở hũ ở vạch đích.', says: 'Ta niêm phong hũ nhân: điểm ván này nhân hay chia, mở hũ ở vạch đích mới biết!' }]);
  const GIFT_BOXES = freeze([
    { id: 'gold', name: 'Hũ vàng', icon: '💰', kind: 'points', good: true, weight: 8, says: '+6 điểm' },
    { id: 'lixi', name: 'Lì xì', icon: '🧧', kind: 'points', good: true, weight: 12, says: '+4 điểm' },
    { id: 'godluck', name: 'Bùa Thần Tài', icon: '💎', kind: 'points', good: true, weight: 8, says: 'điểm hạng nhân đôi' },
    { id: 'rocket', name: 'Vọt lên', icon: '🚀', kind: 'river', good: true, weight: 5, says: 'vọt lên trước' },
    { id: 'carp', name: 'Cưỡi cá chép', icon: '🐟', kind: 'river', good: true, weight: 5, says: 'lướt nhanh 3 giây' },
    { id: 'shield', name: 'Bùa hộ mệnh', icon: '🛡️', kind: 'river', good: true, weight: 6, says: 'chặn đòn đầu tiên' },
    { id: 'clover', name: 'Cỏ bốn lá', icon: '🍀', kind: 'river', good: true, weight: 5, says: 'qua 2 chướng ngại đầu' },
    { id: 'balloon', name: 'Bóng bay', icon: '🎈', kind: 'river', good: true, weight: 6, says: 'bay vượt 1 con' },
    { id: 'empty', name: 'Hộp rỗng', icon: '🪨', kind: 'points', good: false, weight: 10, says: 'không có gì' },
    { id: 'loss', name: 'Mất của', icon: '💸', kind: 'points', good: false, weight: 7, says: '−2 điểm nữa' },
    { id: 'doze', name: 'Ngủ gật', icon: '😴', kind: 'river', good: false, weight: 5, says: 'ngủ gật' },
    { id: 'bolt', name: 'Sét đánh', icon: '⚡', kind: 'river', good: false, weight: 6, says: 'bị sét đánh' },
    { id: 'turtle', name: 'Mai rùa', icon: '🐢', kind: 'river', good: false, weight: 5, says: 'bơi chậm 3 giây' },
    { id: 'hook', name: 'Lưỡi câu', icon: '🪝', kind: 'river', good: false, weight: 6, says: 'bị kéo lùi' },
    { id: 'swap', name: 'Đổi chỗ', icon: '🔀', kind: 'river', good: null, weight: 6, says: 'giữa trận đổi chỗ' }
  ]);
  // chaos-v20 (user, 2026-12-22: "bỏ đi những giá trị trung bình"): every box swings big, đổi đời or đi bụi. Points boxes are
  // fixed (a ×3 or "to 0" would be a middle box for a duck far back); river boxes act in the last stretch (lateBox).
  const GIFT_BOXES_V20 = freeze([
    { id: 'vault', name: 'Hũ vàng', icon: '💰', kind: 'points', good: true, weight: 20, says: '+8 điểm' },
    { id: 'fortune', name: 'Bùa Thần Tài', icon: '💎', kind: 'points', good: true, weight: 15, says: '+12 điểm' },
    { id: 'dragon', name: 'Rồng cõng', icon: '🐉', kind: 'river', good: true, weight: 15, says: 'chặng cuối được cõng lên dẫn đầu' },
    { id: 'swap', name: 'Đổi chỗ', icon: '🔀', kind: 'river', good: null, weight: 20, says: 'chặng cuối đổi chỗ với con nhất hoặc con chót' },
    { id: 'hook', name: 'Lưỡi câu', icon: '🪝', kind: 'river', good: false, weight: 15, says: 'chặng cuối bị kéo về chót' },
    { id: 'bust', name: 'Phá sản', icon: '💸', kind: 'points', good: false, weight: 15, says: '−4 điểm' }
  ]);
  // Each duck's box, by seed and duck only (its own stream per duck): who else buys never moves it.
  const boxPicker = table => (seed, duck) => weighted(table, b => b.weight, randomFor(seed, (0x47494654 + duck) >>> 0)).id;
  const giftBoxFor = boxPicker(GIFT_BOXES), giftBoxForV20 = boxPicker(GIFT_BOXES_V20);
  const LATE_ORDER = freeze({ swap: 0, hook: 1, dragon: 2 });
  const TUNING_V16 = freeze(merged(TUNING_V15, { gift: { at: 1, surge: 1.5, surgeTime: 1, carp: 0.25, carpTime: 3, turtle: 0.3, turtleTime: 3, doze: 1.2, bolt: 1,
    hook: 1.5, clover: 2, flyTime: 0.8, swapFrom: 0.4, swapTo: 0.6 } }));
  const V16_RULES = freeze({ ...V15_RULES, tuning: TUNING_V16, kiNgo: KI_NGO_V16, gifts: true });
  // The hidden value of a score kì ngộ, from its own stream. `jars`: the factors the jar can hold (chaos-v19 drops ×1).
  function scoreSecret(rule, seed, count, jars = [1, 2, 3, -2, -3]) {
    if (rule === 'lucky') return { luckyPlace: 1 + randomFor(seed, 0x4c55434b).integer(count) };
    if (rule === 'thief') return { thiefPlace: 2 + randomFor(seed, 0x54484946).integer(count - 1) };
    if (rule === 'jar') return { jarFactor: jars[randomFor(seed, 0x4a415252).integer(jars.length)] };
    // chaos-v18: Ông Tơ's groups (pairs, the last one a trio when the count is odd), the Thủy side (sorted duck ids).
    const all = Array.from({ length: count }, (_, id) => id);
    if (rule === 'thread') {
      const order = shuffled(all, randomFor(seed, 0x54485244)), groups = [];
      for (let i = 0; i + 1 < count; i += 2) groups.push(order.slice(i, i + 2));
      if (count % 2) groups[groups.length - 1].push(order[count - 1]);
      return { groups };
    }
    if (rule === 'sides') {
      const rng = randomFor(seed, 0x53494445), order = shuffled(all, rng), size = count % 2 && rng.unit() < 0.5 ? Math.ceil(count / 2) : Math.floor(count / 2);
      return { water: order.slice(0, size).sort((a, b) => a - b) };
    }
    return {};
  }
  // Skills and traits for each duck, dealt before the picks (chaos-v3); the same seed always deals the same lineup.
  function dealLineup(rules, count, seed) {
    const deckOf = (list, salt) => shuffled(Array.from({ length: Math.ceil(count / list.length) }, () => list).flat(), randomFor(seed, salt)).slice(0, count);
    const fast = rules.fastLanes ? { fast: shuffled(Array.from({ length: count }, (_, id) => id), randomFor(seed, 0x46415354)).slice(0, Math.min(rules.fastLanes, Math.floor(count / 2))).sort((a, b) => a - b) } : {};
    return { skills: deckOf(rules.skills, 0x534b4932).map(s => s.id), traits: deckOf(rules.traits, 0x54524954).map(t => t.id), ...fast };
  }
  function cleanLineup(rules, count, lineup) {
    const read = (ids, list, what) => {
      if (!Array.isArray(ids) || ids.length !== count) throw new RangeError(`Danh sách ${what} phải có đúng ${count} mục.`);
      return ids.map(id => list.find(item => item.id === id) || (() => { throw new RangeError(`${what} không hợp lệ: ${id}`); })());
    };
    if (!lineup || typeof lineup !== 'object') throw new TypeError('Đội hình skill không hợp lệ.');
    const luck = lineup.luck === undefined ? Array(count).fill(0) : lineup.luck;
    if (!Array.isArray(luck) || luck.length !== count || luck.some(l => !Number.isInteger(l) || l < 0 || l > 3)) throw new RangeError('Mức may mắn phải là số nguyên 0–3 cho từng vịt.');
    const rule = lineup.rule === undefined ? null : (rules.kiNgo || [...dayRules, ...retiredRules]).find(r => r.id === lineup.rule);
    if (rule === undefined) throw new RangeError(`Luật của ngày không hợp lệ: ${lineup.rule}`);
    // Race room: the race time each duck's owner cast its active skill (null = not yet). Absent = skills fire on their own.
    const casts = lineup.casts === undefined ? null : lineup.casts;
    if (casts !== null && (!Array.isArray(casts) || casts.length !== count || casts.some(t => t !== null && !(typeof t === 'number' && Number.isFinite(t) && t >= 0))))
      throw new RangeError('Thời điểm tung skill không hợp lệ.');
    // The rivals each duck's owner aimed its skill at, struck in that order (null = the skill picks as usual).
    // A replay from before multi-target aims holds a single duck number.
    const targets = lineup.targets === undefined ? null : lineup.targets, duck = t => Number.isInteger(t) && t >= 0 && t < count;
    if (targets !== null && (!Array.isArray(targets) || targets.length !== count
      || targets.some(t => t !== null && !duck(t) && !(Array.isArray(t) && t.length > 0 && t.every(duck) && new Set(t).size === t.length))))
      throw new RangeError('Mục tiêu skill không hợp lệ.');
    // Race room (chaos-v4): which ducks an owner steers through the obstacles from their own device (the rest get past on
    // luck), and the keys pressed per duck: [race time, 'up' | 'down'] ('left' | 'right' too since chaos-v11).
    const pilots = lineup.pilots === undefined ? null : lineup.pilots;
    if (pilots !== null && (!Array.isArray(pilots) || pilots.length !== count || pilots.some(p => typeof p !== 'boolean'))) throw new RangeError('Danh sách người lái không hợp lệ.');
    const dodges = lineup.dodges === undefined ? null : lineup.dodges;
    if (dodges !== null && (!Array.isArray(dodges) || dodges.length !== count || dodges.some(list => list !== null && (!Array.isArray(list) || list.length > MAX_DODGES
      || list.some(p => !Array.isArray(p) || p.length !== 2 || typeof p[0] !== 'number' || !Number.isFinite(p[0]) || p[0] < 0 || !(rules.laneKinds ? DODGE_KEYS : DODGE_KEYS.slice(0, 2)).includes(p[1]))))))
      throw new RangeError('Lệnh né chướng ngại không hợp lệ.');
    // Race room (chaos-v8): each duck's answer to its quiz, [race time, choice 0–2] (null = none yet). chaos-v12 uses plays.
    const answers = rules.duel || lineup.answers === undefined ? null : lineup.answers;
    if (answers !== null && (!Array.isArray(answers) || answers.length !== count || answers.some(a => a !== null && (!Array.isArray(a) || a.length !== 2
      || typeof a[0] !== 'number' || !Number.isFinite(a[0]) || a[0] < 0 || ![0, 1, 2].includes(a[1])))))
      throw new RangeError('Câu trả lời đố vui không hợp lệ.');
    // Race room (chaos-v9): each duck's answers to the riddles thrown at it, [race time, choice 0–2] each (null = none yet).
    const riddles = lineup.riddles === undefined ? null : lineup.riddles;
    if (riddles !== null && (!Array.isArray(riddles) || riddles.length !== count || riddles.some(list => list !== null && (!Array.isArray(list) || list.length > 12
      || list.some(a => !Array.isArray(a) || a.length !== 2 || typeof a[0] !== 'number' || !Number.isFinite(a[0]) || a[0] < 0 || ![0, 1, 2].includes(a[1]))))))
      throw new RangeError('Câu trả lời đố mẹo không hợp lệ.');
    // Race room (chaos-v12): each duck's plays in its slots (quiz, game or duel), [race time, value 0–2, score 0–1000] each.
    const plays = !rules.duel || lineup.plays === undefined ? null : lineup.plays;
    if (plays !== null && (!Array.isArray(plays) || plays.length !== count || plays.some(list => list !== null && (!Array.isArray(list) || list.length > MAX_PLAYS
      || list.some(a => !Array.isArray(a) || a.length !== 3 || typeof a[0] !== 'number' || !Number.isFinite(a[0]) || a[0] < 0 || ![0, 1, 2].includes(a[1])
        || !Number.isInteger(a[2]) || a[2] < 0 || a[2] > 1000)))))
      throw new RangeError('Kết quả trò chơi không hợp lệ.');
    // chaos-v14: the fast lanes (distinct ducks).
    const fast = lineup.fast === undefined ? null : lineup.fast;
    if (fast !== null && (!Array.isArray(fast) || fast.length > count || !fast.every(duck) || new Set(fast).size !== fast.length)) throw new RangeError('Làn nước xiết không hợp lệ.');
    // chaos-v16: who bought a box in the gift market, one boolean per duck.
    const gifts = !rules.gifts || lineup.gifts === undefined ? null : lineup.gifts;
    if (gifts !== null && (!Array.isArray(gifts) || gifts.length !== count || gifts.some(g => typeof g !== 'boolean'))) throw new RangeError('Danh sách mua quà không hợp lệ.');
    // chaos-v23 Chọi trâu: the duck each duck's owner challenged (null = none); nobody in two kèo, never oneself. The race
    // never reads it (the day scores it).
    const duels = !rules.duels || lineup.duels === undefined ? null : lineup.duels;
    if (duels !== null && (!Array.isArray(duels) || duels.length !== count || duels.some((t, d) => t !== null && (!duck(t) || t === d))
      || new Set(duels.flatMap((t, d) => (t === null ? [] : [d, t]))).size !== 2 * duels.filter(t => t !== null).length)) throw new RangeError('Danh sách chọi trâu không hợp lệ.');
    return { skills: read(lineup.skills, rules.skills, 'skill'), traits: read(lineup.traits, rules.traits, 'đặc tính'), luck, rule, casts, targets, pilots, dodges, answers, riddles, plays, fast, gifts, duels };
  }
  // Race room: the first moment from `earliest` that keeps `gap` from every busy moment. When the race is too full for
  // that before `limit`, the moment farthest from any of them (never before `earliest`, unless limit is earlier still).
  function freeSlot(earliest, gap, busy, limit) {
    const sorted = [...busy].sort((p, q) => p - q), clear = t => Math.min(Infinity, ...sorted.map(x => Math.abs(t - x)));
    let t = earliest;
    for (const x of sorted) if (Math.abs(t - x) < gap) t = x + gap;
    if (t > limit) t = [limit, ...sorted.flatMap((x, i) => [x - gap, x + gap, (x + (sorted[i + 1] ?? x)) / 2])].filter(c => c >= earliest && c <= limit)
      .reduce((best, c) => (clear(c) > clear(best) + 1e-9 ? c : best), Math.min(earliest, limit));
    return Math.round(t * 1000) / 1000;
  }
  // scaled = false: a partial race only measures its finish for the display scale of a race with casts.
  function createRaceFor(version, rules, names, durationSeconds = 25, seed = newSeed(), lineup = null, scaled = true) {
    const tuning = rules.tuning || BASE_TUNING;
    const cleanNames = cleanInput(names, durationSeconds, seed);
    const count = cleanNames.length, duration = durationSeconds;
    const ids = Array.from({ length: count }, (_, id) => id);
    // chaos-v3 deals skills and traits (or takes the lineup shown before the picks); chaos-v2 keeps its deck.
    const dealt = rules.traits ? cleanLineup(rules, count, lineup || dealLineup(rules, count, seed)) : null;
    // The day rule (if any) tweaks this race's rules; every random stream stays the same.
    const R = dealt?.rule ? { ...rules, ...RULE_TWEAKS[dealt.rule.id] } : rules;
    const motionRng = randomFor(seed, 0x4d4f5432);
    const skillRng = randomFor(seed, 0x534b4932);
    const scheduleRng = randomFor(seed, 0x53434832);
    const hazardRng = randomFor(seed, 0x48415a32);
    const weather = rules.weather ? weighted(weathers, w => (R.noSun && w.id === 'sunny' ? 0 : w.chance), randomFor(seed, 0x57544852)) : null;
    // chaos-v3 map (scenery only): its own random stream, so nothing else in the race shifts.
    const map = rules.maps ? weighted(maps, m => m.chance, randomFor(seed, 0x4d415031)) : null;
    const zones = map ? map.zones.map(z => ({ kind: z.kind, fromD: z.from * duration * MAP_COURSE, toD: z.to * duration * MAP_COURSE })) : [];
    const runeRng = randomFor(seed, 0x52554e32);
    const effectRng = randomFor(seed, 0x45464632);
    const finaleRng = R.finaleChance ? randomFor(seed, 0x46494e33) : null;
    const traitRng = rules.traits ? randomFor(seed, 0x54524e44) : null;
    const gambleRng = rules.traits ? randomFor(seed, 0x47414d42) : null; // own stream: a gambler never shifts other traits' draws
    const pct = value => value / 100 * duration;
    const sprintStart = duration - 5;
    const steps = duration * HZ;
    const segmentCount = Math.min(60, duration);
    const segmentLength = duration / segmentCount;
    const tick = time => Math.min(steps, Math.max(0, Math.round(time * HZ)));
    const tiePriority = [];
    shuffled(ids, motionRng).forEach((id, index) => { tiePriority[id] = index; });
    const compare = (a, b) => b.distance - a.distance || tiePriority[a.id] - tiePriority[b.id];
    const racers = ids.map(id => ({
      id, name: cleanNames[id], skill: null,
      speeds: Array.from({ length: segmentCount }, () => 0.65 + motionRng.unit() * 0.70),
      distance: 0, baseDistance: 0, boost: null, rocketUntil: 0, runeUntil: 0, surges: [],
      impairUntil: 0, impairKind: null, impairFactor: 1, immuneUntil: 0,
      guard: null, mirror: false, flyUntil: 0, swapUntil: 0, ghostUntil: 0, skillUsed: false, trait: null, giantUntil: 0, luck: 0, chargeUntil: 0, coins: null,
      // chaos-v4: extra speed windows, a stop, slowing windows that are not stuns, stun-proof time, a jump/dive, a rain cloud
      speedUps: [], holdUntil: 0, slowMods: [], awakeUntil: 0, dodgeUntil: 0, dodgeKey: null, cloudUntil: 0,
      charms: 0 // chaos-v16 🍀: lane things still to pass on their own
    }));
    const boostCount = 1 + motionRng.integer(Math.min(count - 1, Math.ceil(count * 0.55)));
    const boosts = shuffled(ids, motionRng).slice(0, boostCount).map(id => {
      const start = sprintStart + motionRng.unit() * 2.6;
      const end = Math.min(duration, start + 1.1 + motionRng.unit() * 2.3);
      const boost = { id, start, end, strength: 0.8 + motionRng.unit() * 3.7 };
      racers[id].boost = boost;
      return boost;
    });
    const deck = dealt ? dealt.skills : shuffled(Array.from({ length: Math.ceil(count / rules.skills.length) }, () => rules.skills).flat(), skillRng);
    racers.forEach((racer, index) => {
      racer.skill = deck[index];
      if (dealt) { racer.trait = dealt.traits[index]; racer.luck = dealt.luck[index] * (R.luckScale ?? 1); }
      if (racer.trait?.id === 'gambler') racer.coins = Array.from({ length: Math.ceil(duration / tuning.trait.gambleEvery) }, () => gambleRng.unit() < 0.5);
      if (racer.skill.id === 'mirror' && !R.noSkills) racer.mirror = true;
      if (racer.skill.id === 'buoy' && !R.noSkills) racer.guard = 'buoy';
    });
    // chaos-v21 passives: one per duck, fired at most once inside [from, to] of the race. Every duck flips its coin now,
    // from its own stream, so no passive ever shifts another duck's draw.
    const P = rules.passives ? tuning.passive : null;
    if (P) {
      const coinRng = randomFor(seed, 0x434f494e);
      racers.forEach(racer => {
        Object.assign(racer, { passiveUsed: false, coinHeads: coinRng.unit() < 0.5, lastSince: null, tail: null });
        if (racer.trait?.id === 'nap') racer.napUntil = P.napSleep; // 😴 sleeps through the start, drawn asleep
      });
    }

    // chaos-v5 race room: the lanes have their own rocks and runes, so the river throws in half as many hazards.
    const lanes = !!(rules.lanes && dealt?.casts);
    const schedule = planSlots(racers, duration, hazardRng, scheduleRng, weather, lanes ? { ...R, hazardScale: (R.hazardScale || 1) / 2, plotHazard: !!R.roomPlot } : R, finaleRng).map((slot, index) => ({ ...slot, index }));
    // Race room (chaos-v3): an active skill fires when its owner cast it. One nobody cast casts itself after the deadline
    // (castWindow.to), at a moment every page works out alone: fixed by the plan, never by the casts, so a new cast
    // only changes the race from its own time on. The plan is still drawn in full first, so every random stream stays the same.
    const castWindow = rules.midSpread ? { from: duration * .12, to: duration * (R.castBy ?? .55), gap: Math.min(R.gap ?? tuning.minGap, duration * .62 / Math.max(1, schedule.filter(sl => !sl.finale).length)) } : null;
    if (dealt?.casts) {
      const own = sl => sl.kind === 'skill' && !sl.passive, finale = schedule.find(sl => sl.finale);
      const busy = schedule.filter(sl => !own(sl)).map(sl => sl.tick / HZ);
      const limit = Math.min(R.calmEnd ? duration * R.calmEnd : duration - 1.5, finale ? finale.tick / HZ - castWindow.gap / 2 : Infinity);
      castWindow.auto = Array(count).fill(null);
      // chaos-v7: the skills that cast themselves start from `autoFrom` of the race while each owner may cast until just
      // before their own one (castWindow.to is later): longer to cast, and still spread out.
      const autoFrom = duration * (R.autoFrom ?? R.castBy ?? .55);
      for (const slot of schedule.filter(own)) { const t = freeSlot(autoFrom + AUTO_WINDUP, castWindow.gap, busy, limit); castWindow.auto[slot.actorId] ??= t; busy.push(t); }
      for (const slot of schedule.filter(own)) slot.tick = Math.max(1, tick(dealt.casts[slot.actorId] ?? castWindow.auto[slot.actorId]));
    }
    // chaos-v12 kì ngộ "cấm skill": no skill fires, active or passive (the plan is drawn in full first, so every random
    // stream stays the same).
    if (R.noSkills) for (let i = schedule.length - 1; i >= 0; i--) if (schedule[i].kind === 'skill') schedule.splice(i, 1);
    // Race room (chaos-v4): lines of obstacles across the river, each lane its own kind. Each duck meets a line at its own
    // time and gets past by its owner's key (or on luck). Drawn from their own stream, so nothing else in the race shifts.
    const O = rules.lanes ? tuning.lane : tuning.obstacle, obstacleRng = rules.obstacles && dealt?.casts ? randomFor(seed, 0x4f425354) : null;
    const lineCount = obstacleRng && !rules.lanes ? (duration >= O.longRace ? O.lines : O.lines - 1) : 0;
    const lines = Array.from({ length: lineCount }, (_, k) => ({
      at: (O.from + (O.to - O.from) * (k + .5 + (obstacleRng.unit() - .5) * O.jitter) / lineCount) * duration * MAP_COURSE,
      kinds: ids.map(() => OBSTACLES[obstacleRng.integer(OBSTACLES.length)]), luck: ids.map(() => obstacleRng.unit() < O.luck), met: ids.map(() => false)
    }));
    // Race room (chaos-v5): instead, each lane has its own obstacles and runes at random spots, all in sight from the start.
    // Each duck meets its own at its own time; its owner's key (or luck) gets it past or grabs the rune. They replace the
    // runes that pick themselves up. Same stream as the lines, so nothing else in the race shifts.
    const items = [], calmFrom = R.calmEnd ? duration * R.calmEnd : duration, laneKinds = rules.laneKinds || OBSTACLES, pads = !!(rules.speedPads && R.reverse);
    // chaos-v11: as many obstacles as fit the race (one per `every` s of the lane stretch), `gapTime` s apart at least.
    const laneCount = !rules.lanes ? 0 : O.every ? Math.max(O.count - 1, Math.round((O.to - O.from) * duration / O.every)) : duration >= O.longRace ? O.count : O.count - 1;
    const laneGap = !rules.lanes ? 0 : O.gapTime ? Math.min(O.gap, O.gapTime / duration) : O.gap;
    // chaos-v12 kì ngộ "sông dày vật cản": `laneScale` times as many, as many as still fit `laneGap` apart.
    const laneThings = !R.laneScale || !rules.lanes ? laneCount
      : Math.max(laneCount, Math.min(Math.round(laneCount * R.laneScale), Math.floor((O.to - O.from) / laneGap + 1e-9) + 1 - O.runes * (R.runeScale || 1)));
    if (obstacleRng && rules.lanes) for (const id of ids) {
      const kinds = shuffled([...Array.from({ length: laneThings }, () => laneKinds[obstacleRng.integer(laneKinds.length)]),
        ...Array.from({ length: O.runes * (R.runeScale || 1) }, () => LANE_RUNES[obstacleRng.integer(LANE_RUNES.length)])], obstacleRng);
      // Uniformly random spots `gap` apart: random points in what is left once the gaps are taken out, sorted, gaps put back.
      const free = O.to - O.from - (kinds.length - 1) * laneGap, spots = kinds.map(() => obstacleRng.unit() * free).sort((a, b) => a - b);
      kinds.forEach((kind, k) => items.push({ duck: id, kind, luck: (obstacleRng.unit() < O.luck) !== (!!R.reverse && !pads), met: false, at: (O.from + spots[k] + k * laneGap) * duration * MAP_COURSE }));
    }
    // Race room (chaos-v8): one quiz per duck at its own moment, spread out so they open one after another. `pick` chooses
    // the question (the app's bank), `right` where its right answer sits among the three. Its own stream: nothing shifts.
    // Every quiz settles before the calm finish (short races squeeze the window; none at all if nothing fits).
    const quizzes = [], riddles = [], QZ = tuning.quiz, QK = R.quizScale || 1, quizTo = QZ ? Math.min(QZ.to, (calmFrom - QZ.time - .5) / duration) : 0;
    if (lanes && rules.quiz && quizTo > QZ.from && rules.duel) {
      // chaos-v12: the first round's units are each duck's own slot, a duel pair sharing one at a random place in the
      // order. With `gamesEach` 2 a second round follows in the same order, so a duck's two slots lie about half the window
      // apart. Each slot takes the next game of the shuffled full sets (a duel's two sides the same one). Own streams.
      const quizRng = randomFor(seed, 0x5155495a), duelRng = randomFor(seed, 0x4455454c), gameRng = randomFor(seed, 0x47414d45);
      const pilots = ids.filter(id => dealt.pilots?.[id]);
      const fighters = shuffled(pilots, duelRng).slice(0, 2 * Math.min(R.duels || 1, Math.floor(pilots.length / 2)));
      const pairs = Array.from({ length: fighters.length / 2 }, (_, k) => [fighters[2 * k], fighters[2 * k + 1]]);
      const solo = shuffled(ids.filter(id => !fighters.includes(id)), quizRng).map(id => [id]), first = [...solo];
      // A duel lands at a random place in the order (never first while there is a solo slot), a surprise mid-race.
      pairs.forEach(pair => first.splice(first.length ? 1 + duelRng.integer(first.length) : 0, 0, pair));
      const units = (R.gamesEach || 1) > 1 ? [...first, ...first.flatMap(unit => unit.map(id => [id]))] : first;
      const deck = Array.from({ length: Math.ceil(units.length / rules.games.length) }, () => shuffled(rules.games, gameRng)).flat();
      units.forEach((unit, k) => {
        const at = tick(duration * (QZ.from + (quizTo - QZ.from) * (k + .2 + quizRng.unit() * .6) / units.length)) / HZ;
        const pick = quizRng.integer(1 << 30), right = quizRng.integer(3), duel = pairs.indexOf(unit);
        unit.forEach((id, side) => quizzes.push({ duck: id, at, pick, right, game: deck[k], luck: (quizRng.unit() < QZ.luck) !== !!R.reverse,
          penalty: QUIZ_PENALTIES[quizRng.integer(3)], done: false, ...(duel >= 0 ? { vs: unit[1 - side], duel } : {}) }));
      });
    } else if (lanes && rules.quiz && quizTo > QZ.from) {
      const quizRng = randomFor(seed, 0x5155495a), order = shuffled(ids, quizRng);
      order.forEach((id, k) => { quizzes[id] = { duck: id, at: tick(duration * (QZ.from + (quizTo - QZ.from) * (k + .2 + quizRng.unit() * .6) / count)) / HZ,
        pick: quizRng.integer(1 << 30), right: quizRng.integer(3), luck: quizRng.unit() < QZ.luck, penalty: QUIZ_PENALTIES[quizRng.integer(3)], done: false }; });
      // chaos-v11: which game each duck plays, dealt from full sets of them, each shuffled on its own, so a race of five
      // or more plays every game (its own stream: the quizzes stay put).
      if (rules.games) {
        const gameRng = randomFor(seed, 0x47414d45), deck = Array.from({ length: Math.ceil(count / rules.games.length) }, () => shuffled(rules.games, gameRng)).flat();
        ids.forEach((id, k) => { quizzes[id].game = deck[k]; });
      }
    }
    // A duck's quiz slots (one each before chaos-v12; up to `gamesEach` from then on).
    const quizzing = (id, after = .5) => quizzes.some(q => q.duck === id && now >= q.at - QZ.quiet - 1e-9 && now <= q.at + QZ.time + after + 1e-9)
      || riddles.some(q => q.duck === id && now >= q.at - 1e-9 && now <= q.at + tuning.riddle.time + .5 + 1e-9);
    // chaos-v11: a lane stays quiet a key window (O.window) after its duck's game, as the keys were the game's until it
    // ended (a riddle still only waits the usual .5 s).
    const laneQuiet = id => quizzing(id, rules.games ? O.window : .5);
    const runeCount = lanes ? 0 : Math.max(3, Math.ceil(count / 3)) * (R.runeScale || 1);
    for (let i = 0; i < runeCount; i++) {
      // chaos-v3: lucky ducks find runes more often (all weights 1 without luck: the same draw as before).
      const actorId = rules.traits ? weighted(racers, r => 1 + r.luck + (r.trait?.id === 'runner' ? tuning.trait.runeWeight : 0), runeRng).id : runeRng.integer(count), rune = runeTypes[runeRng.integer(runeTypes.length)];
      const spawnTick = tick(duration * (0.20 + 0.55 * ((i + 0.2 + runeRng.unit() * 0.6) / runeCount)));
      const pickupTick = Math.min(steps - HZ, spawnTick + 15);
      const runeData = { actorId, rune, runeId: `rune-${i + 1}`, pickupTick, good: runeRng.unit() < 0.5, index: schedule.length + i };
      schedule.push({ ...runeData, tick: spawnTick, kind: 'rune-spawn' }, { ...runeData, tick: pickupTick, kind: 'rune-pickup' });
    }
    const priority = { 'rune-spawn': 0, hazard: 1, skill: 2, 'rune-pickup': 3 };
    schedule.sort((a, b) => a.tick - b.tick || !!a.finale - !!b.finale || priority[a.kind] - priority[b.kind] || a.index - b.index);

    const events = [];
    let eventId = 0, currentStep = 0, now = 0;
    const emit = event => { const result = { id: `event-${++eventId}`, time: now, ...event }; events.push(result); return result; };
    const distances = new Float64Array((steps + 1) * count);
    const flags = new Uint16Array((steps + 1) * count);
    // chaos-v3 extra marks: 1 asleep, 2 hexed into a frog, 4 giant, 8 holds the bomb, 16 mirror ready.
    // chaos-v4 adds: 64 eating, 128 jumps, 256 dives, 512 under a rain cloud, 1024 wide awake, 2048 picking up money,
    // 4096 netted, 8192 startled.
    const marks = rules.traits ? new (rules.obstacles ? Uint16Array : Uint8Array)((steps + 1) * count) : null;
    const timers = [];
    // chaos-v14 kì ngộ "cóc kiện trời": once, at a moment drawn from its own stream, the last duck and the leader swap
    // places. Nothing blocks it; the app warns every page a few seconds ahead (race.toadAt).
    const toadAt = R.toad ? tick(duration * (R.toad.from + (R.toad.to - R.toad.from) * randomFor(seed, 0x544f4144).unit())) / HZ : null;
    if (toadAt !== null) timers.push({ at: toadAt, run: () => {
      const order = ranked(), first = order[0], last = order.at(-1), ranks = ranksNow(), before = snapshot([first, last]), lead = first.distance;
      jump(first, last.distance, true); jump(last, lead, true);
      emit({ type: 'toad', actorId: last.id, targetId: first.id, outcome: 'swapped', icon: '🐸', label: 'CÓC KIỆN TRỜI: CON CHÓT ĐỔI CHỖ CON ĐẦU!', ranksBefore: ranks, before, after: snapshot([first, last]) });
    } });
    // chaos-v16: a score kì ngộ's hidden value; under Quà bất ngờ each buyer's box, the river ones acting `gift.at` s after GO.
    const secret = rules.gifts && dealt?.rule ? scoreSecret(dealt.rule.id, seed, count, rules.jars) : {};
    const table = rules.giftTable || GIFT_BOXES, pickBox = rules.giftTable ? giftBoxForV20 : giftBoxFor, boxNamed = id => table.find(b => b.id === id);
    const boxes = rules.gifts && dealt?.rule?.id === 'gift' ? ids.map(id => (dealt.gifts?.[id] ? pickBox(seed, id) : null)) : null;
    let swapAt = null, lateAt = null;
    // chaos-v20: points boxes still show at `gift.at`; river boxes all act at one late moment around the sprint (own stream):
    // every 🔀 first, then 🪝, then 🐉 (each in duck order), so a swap never trades with a duck a dragon or hook just moved.
    if (rules.giftTable && boxes?.some(Boolean)) {
      const GF = tuning.gift, shown = ids.filter(id => boxes[id] && boxNamed(boxes[id]).kind === 'points'), late = ids.filter(id => boxes[id] && boxNamed(boxes[id]).kind === 'river')
        .sort((a, b) => LATE_ORDER[boxes[a]] - LATE_ORDER[boxes[b]] || a - b);
      if (shown.length) timers.push({ at: GF.at, run: () => { for (const id of shown) openBox(racers[id], boxNamed(boxes[id])); flush(); } });
      if (late.length) {
        const lateRng = randomFor(seed, 0x4c415445);
        lateAt = tick(duration * (GF.lateFrom + (GF.lateTo - GF.lateFrom) * lateRng.unit())) / HZ;
        timers.push({ at: lateAt, run: () => { for (const id of late) lateBox(racers[id], boxes[id], boxes[id] === 'swap' && lateRng.unit() < 0.5); flush(); } });
      }
    } else if (boxes?.some(Boolean)) {
      const GF = tuning.gift, opening = ids.filter(id => boxes[id]), swappers = opening.filter(id => boxes[id] === 'swap');
      timers.push({ at: GF.at, run: () => { for (const id of opening) openBox(racers[id], GIFT_BOXES.find(b => b.id === boxes[id])); flush(); } });
      if (swappers.length) {
        const swapRng = randomFor(seed, 0x53574150);
        swapAt = tick(duration * (GF.swapFrom + (GF.swapTo - GF.swapFrom) * swapRng.unit())) / HZ;
        timers.push({ at: swapAt, run: () => { for (const id of swappers) giftSwap(racers[id], swapRng.unit() < 0.5); } });
      }
    }
    // chaos-v18 Sơn Tinh – Thủy Tinh: the Thủy side (secret.water) swims faster in the water window, the Sơn side in the
    // mountain one; each window opens with a call.
    const sides = R.sides ? [R.sides.water, R.sides.mountain].map(([from, to]) => ({ from: tick(duration * from) / HZ, to: tick(duration * to) / HZ })) : null;
    const thuy = sides ? new Set(secret.water) : null;
    if (sides) sides.forEach((w, k) => timers.push({ at: w.from, run: () => emit({ type: 'sides', outcome: k ? 'mountain' : 'water', ids: ids.filter(id => thuy.has(id) === !k),
      icon: k ? '⛰️' : '🌊', label: k ? 'SƠN TINH DỰNG NÚI: PHE SƠN TINH BƠI NHANH!' : 'THỦY TINH DÂNG NƯỚC: PHE THỦY TINH BƠI NHANH!' }) }));
    // chaos-v18 Từ Thức: the leader vanishes into the fairy cave (`awayUntil`: still, untouchable, hidden: the sample's
    // `away`), and comes back at a place drawn from its own stream (1 = still leading, N = last).
    const TT = R.tuthuc, ttRng = TT ? randomFor(seed, 0x54555448) : null;
    const awayAt = TT ? tick(duration * (TT.from + (TT.to - TT.from) * ttRng.unit())) / HZ : null;
    const backAt = TT ? tick(duration * (TT.backFrom + (TT.backTo - TT.backFrom) * ttRng.unit())) / HZ : null;
    if (TT) {
      let gone = null;
      timers.push({ at: awayAt, run: () => {
        const ranks = ranksNow(); gone = ranked()[0]; gone.awayUntil = backAt;
        emit({ type: 'tuthuc', actorId: gone.id, outcome: 'vanished', icon: '⏳', label: 'LẠC VÀO TIÊN GIỚI, BIẾN MẤT KHỎI SÔNG!', ranksBefore: ranks, before: snapshot([gone]), after: snapshot([gone]) });
      } });
      timers.push({ at: backAt, run: () => {
        const ranks = ranksNow(), before = snapshot([gone]), others = ranked().filter(r => r !== gone), place = 1 + ttRng.integer(count);
        gone.awayUntil = 0;
        jump(gone, place === 1 ? others[0].distance + pct(0.5) : place === count ? others.at(-1).distance - pct(0.5) : (others[place - 2].distance + others[place - 1].distance) / 2, true);
        // it flew over these: landing must not hit them all in one tick
        for (const line of lines) if (line.at <= gone.distance) line.met[gone.id] = true;
        for (const item of items) if (item.duck === gone.id && item.at <= gone.distance) item.met = true;
        emit({ type: 'tuthuc', actorId: gone.id, outcome: 'returned', place, icon: '🌸', label: `TỪ TIÊN GIỚI TRỞ VỀ, ĐÁP XUỐNG HẠNG ${place}!`, ranksBefore: ranks, before, after: snapshot([gone]) });
      } });
    }
    // chaos-v18 Thạch Sanh: from `ogre.from` the ogre chases from behind the last duck, `speed` faster than the average
    // duck; it bites each duck it catches up with (pushed back, held; a duck spat out is never bitten again), then pauses. A
    // duck flying, ghosted or away is passed.
    // At `ogre.to` Thạch Sanh slays it: the duck nearest it is the hero (the day scores it). `ogreTrack`: its distance each
    // step (NaN while it is not on the river).
    const OG = R.ogre, ogreFrom = OG ? tick(duration * OG.from) / HZ : null, ogreTo = OG ? tick(duration * OG.to) / HZ : null;
    const ogreTrack = OG ? new Float64Array(steps + 1).fill(NaN) : null, ogre = OG ? { d: null, pauseUntil: 0, behind: new Set(), bitten: new Set() } : null;
    let hero = null;
    function tickOgre(segment) {
      if (now < ogreFrom - 1e-9 || hero !== null) return;
      if (ogre.d === null) ogre.d = Math.max(0, Math.min(...racers.map(r => r.distance)) - pct(OG.start));
      else if (now > ogre.pauseUntil) ogre.d += racers.reduce((sum, r) => sum + r.speeds[segment], 0) / count / HZ * (1 + OG.speed);
      for (const r of racers) if (r.distance > ogre.d) ogre.behind.delete(r.id); // got ahead again: it has to catch up anew
      for (const r of racers.filter(x => x.distance <= ogre.d && !ogre.behind.has(x.id)).sort((a, b) => b.distance - a.distance || a.id - b.id)) {
        ogre.behind.add(r.id);
        if (ogre.bitten.has(r.id) || now <= ogre.pauseUntil || now < r.flyUntil || now < r.ghostUntil || now < r.awayUntil) continue;
        ogre.bitten.add(r.id);
        const ranks = ranksNow(), before = snapshot([r]);
        jump(r, r.distance - pct(OG.push)); impair(r, 'grabbed', OG.hold);
        ogre.pauseUntil = tick(now + OG.pause) / HZ;
        emit({ type: 'ogre', actorId: r.id, outcome: 'bit', icon: '👹', label: 'CHẰN TINH ĐỚP VỊT, NHẢ LẠI PHÍA SAU!', ranksBefore: ranks, before, after: snapshot([r]) });
      }
      if (now < ogreTo - 1e-9) return;
      hero = [...racers].sort((a, b) => Math.abs(a.distance - ogre.d) - Math.abs(b.distance - ogre.d) || a.id - b.id)[0];
      emit({ type: 'ogre', actorId: hero.id, outcome: 'slain', icon: '🏹', label: 'THẠCH SANH DIỆT CHẰN TINH, GHI CÔNG CON VỊT GẦN NHẤT!', ranksBefore: ranksNow(), before: snapshot([hero]), after: snapshot([hero]) });
    }
    const bombs = [];
    const jumps = new Map();
    const ranked = () => [...racers].sort(compare);
    const ranksNow = () => { const ranks = []; ranked().forEach((r, index) => { ranks[r.id] = index + 1; }); return ranks; };
    const atRank = rank => ranked()[rank - 1];
    const snapshot = list => Object.fromEntries(list.map(r => [r.id, r.distance]));
    // chaos-v3 (smartTargets): stun-only attacks skip ducks already stunned or immune, so no hit is wasted.
    // A shell duck shrugs off slowing kinds, so for those it is never an open target either.
    const SHELL_KINDS = new Set(['slow', 'hex', 'asleep', 'reversed']);
    const open = (r, kind) => now >= r.impairUntil && now >= r.immuneUntil && !(kind && r.trait?.id === 'shell' && SHELL_KINDS.has(kind));
    // Race room: the rivals the actor's owner aimed at (any ducks but itself), struck first. An aim rides with a cast:
    // a skill that casts itself picks as usual.
    const aims = actor => { const t = actor && dealt?.casts?.[actor.id] != null ? dealt.targets?.[actor.id] : null;
      return t == null ? [] : [].concat(t).filter(id => id !== actor.id).map(id => racers[id]); };
    const aim = actor => aims(actor)[0] || null;
    // The aimed rivals first, then the usual picks (no aim: exactly the usual picks).
    const aimedFirst = (actor, usual, n) => { const aimed = aims(actor); return [...aimed, ...usual.filter(r => !aimed.includes(r))].slice(0, n); };
    const topRivals = (actor, n, kind) => {
      const order = ranked().filter(r => r !== actor);
      return aimedFirst(actor, rules.smartTargets ? [...order.filter(r => open(r, kind)), ...order.filter(r => !open(r, kind))] : order, n);
    };

    function jump(racer, distance, exact = false) {
      if (now < racer.awayUntil) return; // chaos-v18: lost in the fairy realm
      if (!jumps.has(currentStep)) jumps.set(currentStep, new Map());
      const before = jumps.get(currentStep);
      if (!before.has(racer.id)) before.set(racer.id, racer.distance);
      if (!exact && racer.trait?.id === 'heavy' && distance < racer.distance) distance = racer.distance - (racer.distance - distance) * tuning.trait.heavy;
      racer.distance = Math.max(0, distance);
    }
    function impair(racer, kind, seconds, factor = 0) {
      if (now < racer.impairUntil || now < racer.immuneUntil || now < racer.awakeUntil || now < racer.awayUntil) return 'immune';
      const T = tuning.trait, trait = racer.trait?.id;
      if (trait === 'shell' && SHELL_KINDS.has(kind)) return 'immune';
      racer.impairKind = kind;
      racer.impairFactor = factor;
      racer.impairUntil = tick(now + seconds * (trait === 'tough' ? T.tough : 1)) / HZ;
      racer.immuneUntil = tick(racer.impairUntil + tuning.stunImmunity) / HZ;
      // Revenge: once the duck recovers it charges ahead.
      if (trait === 'revenge') racer.surges.push({ from: racer.impairUntil, until: tick(racer.impairUntil + T.revengeTime) / HZ, rate: pct(T.revengePush) / T.revengeTime });
      return 'hit';
    }
    function surge(racer, amount, seconds) {
      racer.surges.push({ until: tick(now + seconds) / HZ, rate: amount / seconds });
    }
    // chaos-v16 Quà bất ngờ: a box opens on its duck (a points box only shows; the day scores it).
    function openBox(racer, box) {
      const GF = tuning.gift, ranks = ranksNow(), before = snapshot([racer]);
      let outcome = box.kind === 'points' ? 'points' : box.good ? 'boost' : 'hit';
      if (box.id === 'rocket') surge(racer, pct(GF.surge), GF.surgeTime);
      else if (box.id === 'carp') racer.speedUps.push({ from: now, until: tick(now + GF.carpTime) / HZ, extra: GF.carp });
      else if (box.id === 'shield') { if (racer.guard !== 'buoy') racer.guard = 'bubble'; outcome = 'shield'; }
      else if (box.id === 'clover') racer.charms = GF.clover;
      else if (box.id === 'balloon') { const rank = ranks[racer.id]; jump(racer, rank > 1 ? landAhead(rank - 1, tuning.buoy.lead) : racer.distance + pct(tuning.buoy.leaderHop)); racer.flyUntil = tick(now + GF.flyTime) / HZ; outcome = 'fly'; }
      else if (box.id === 'doze') outcome = impair(racer, 'asleep', GF.doze);
      else if (box.id === 'bolt') outcome = impair(racer, 'capsized', GF.bolt);
      else if (box.id === 'turtle') { if (racer.trait?.id === 'shell' || now < racer.awakeUntil) outcome = 'immune'; else racer.slowMods.push({ from: now, until: tick(now + GF.turtleTime) / HZ, factor: 1 - GF.turtle }); }
      else if (box.id === 'hook') jump(racer, racer.distance - pct(GF.hook));
      else if (box.id === 'swap') outcome = 'later';
      emit({ type: 'gift', box: box.id, actorId: racer.id, icon: box.icon, label: `MỞ QUÀ: ${box.name.toLocaleUpperCase('vi-VN')}!`, outcome, ranksBefore: ranks, before, after: snapshot([racer]) });
    }
    // 🔀: the buyer swaps places with the duck just above (up) or just below; the other way when there is none that side.
    function giftSwap(racer, up) {
      const order = ranked(), at = order.indexOf(racer), other = order[up ? at - 1 : at + 1] || order[up ? at + 1 : at - 1], ranks = ranksNow(), before = snapshot([racer, other]), from = racer.distance;
      jump(racer, other.distance, true); jump(other, from, true);
      emit({ type: 'gift', box: 'swap', actorId: racer.id, targetId: other.id, icon: '🔀', label: ranks[other.id] < ranks[racer.id] ? 'QUÀ ĐỔI CHỖ: VƯỢT LÊN!' : 'QUÀ ĐỔI CHỖ: TỤT XUỐNG!',
        outcome: 'swapped', ranksBefore: ranks, before, after: snapshot([racer, other]) });
    }
    // chaos-v20 river boxes, around the sprint: 🐉 lands `dragonLead` % ahead of the leader (of itself when leading), 🪝 `hookDrop` %
    // behind the last (nothing when already last), 🔀 trades places with the leader (up) or the last (the other end when that
    // one is the buyer) and lands that far past it. The gaps make the swing stick through the sprint (smaller ones wore off).
    function lateBox(racer, id, up) {
      const order = ranked(), ranks = ranksNow();
      if (id === 'swap') {
        const end = up ? order[0] : order.at(-1), other = end !== racer ? end : (up ? order.at(-1) : order[0]), before = snapshot([racer, other]), from = racer.distance;
        jump(racer, other === order[0] ? other.distance + pct(tuning.gift.dragonLead) : other.distance - pct(tuning.gift.hookDrop), true); jump(other, from, true);
        emit({ type: 'gift', box: 'swap', actorId: racer.id, targetId: other.id, icon: '🔀', label: ranks[other.id] < ranks[racer.id] ? 'QUÀ ĐỔI CHỖ: VƯỢT LÊN!' : 'QUÀ ĐỔI CHỖ: TỤT XUỐNG!',
          outcome: 'swapped', ranksBefore: ranks, before, after: snapshot([racer, other]) });
        return;
      }
      const before = snapshot([racer]), last = order.at(-1);
      let outcome = id === 'dragon' ? 'boost' : 'hit';
      if (id === 'dragon') jump(racer, Math.max(racer.distance, order[0].distance) + pct(tuning.gift.dragonLead));
      else if (last === racer) outcome = 'none';
      else jump(racer, last.distance - pct(tuning.gift.hookDrop), true);
      emit({ type: 'gift', box: id, actorId: racer.id, icon: id === 'dragon' ? '🐉' : '🪝', label: id === 'dragon' ? 'QUÀ RỒNG CÕNG: LÊN DẪN ĐẦU!' : 'QUÀ LƯỠI CÂU: BỊ KÉO VỀ CHÓT!',
        outcome, ranksBefore: ranks, before, after: snapshot([racer]) });
    }

    // chaos-v21 passives. "Passes n" lands just ahead of the duck n places up (a small hop when leading); "drops n" lands
    // just behind the duck n places down (nothing when last). A duck away in the fairy realm cannot move: outcome none.
    const canFire = racer => !!P && !racer.passiveUsed && now >= duration * P.from - 1e-9 && now <= duration * P.to + 1e-9 && !(rules.passiveFix && now < racer.awayUntil);
    // chaos-v22: 🐚/🍀 stay whole for a soft hit (one that only stuns or slows) while their duck is immune to it anyway
    // (stunned or slowed already, just up, or on coffee). A hit that moves the duck is still blocked.
    const hurtable = racer => !rules.passiveFix || !(now < racer.impairUntil || now < racer.immuneUntil || now < racer.awakeUntil);
    // chaos-v22: the label says what happened (a leader's hop, how many it really passed, a duck that stayed put, a payback that missed).
    const told = (label, outcome, passed) => !rules.passiveFix ? label : outcome === 'hop' ? label.replace(/VƯỢT \d+!$/, 'BỎ XA!')
      : outcome === 'pass' && passed > 0 ? label.replace(/VƯỢT \d+!$/, `VƯỢT ${passed}!`)
      : outcome === 'none' ? label.replace(/(VƯỢT|TỤT) \d+!$/, 'ĐỨNG YÊN!') : outcome === 'immune' ? 'TRẢ MIẾNG HỤT!' : label;
    function passBy(racer, n) {
      if (now < racer.awayUntil) return 'none';
      const rank = ranksNow()[racer.id];
      if (rank === 1) { jump(racer, racer.distance + pct(P.leaderHop)); return 'hop'; }
      jump(racer, landAhead(Math.max(1, rank - n), P.lead));
      return 'pass';
    }
    function dropBy(racer, n) {
      if (now < racer.awayUntil) return 'none';
      const order = ranked(), at = order.indexOf(racer), below = order[Math.min(order.length - 1, at + n)], next = order[at + n + 1];
      if (below === racer) return 'none';
      jump(racer, next ? Math.max(below.distance - pct(P.lead), (below.distance + next.distance) / 2) : below.distance - pct(P.lead), true);
      return 'drop';
    }
    // 🍀: the first bad thing becomes a gust that passes charmPass ducks; returns the passive event (not yet emitted).
    function charmGust(racer) {
      const ranks = ranksNow(), before = snapshot([racer]), outcome = passBy(racer, P.charmPass), passed = ranks[racer.id] - ranksNow()[racer.id];
      racer.passiveUsed = true;
      return { type: 'passive', passive: 'charm', actorId: racer.id, icon: racer.trait.icon, label: told(`CỎ BỐN LÁ: HÓA GIÓ, VƯỢT ${P.charmPass}!`, outcome, passed), outcome,
        ranksBefore: ranks, before, after: snapshot([racer]) };
    }
    function emitPassive(racer, outcome, label, ranksBefore, before, extra = {}) {
      racer.passiveUsed = true;
      return emit({ type: 'passive', passive: racer.trait.id, actorId: racer.id, icon: racer.trait.icon, label: told(label, outcome, ranksBefore[racer.id] - ranksNow()[racer.id]), outcome, ranksBefore, before, after: snapshot([racer]), ...extra });
    }
    // The passives that watch the clock or the pack, once per tick after everything else: fixed times in duck order,
    // 🐢 last for turtleLast s straight, 🌬️ on one duck's tail for slingTime s (both counted only inside the window).
    function tickPassives() {
      const open = now >= duration * P.from - 1e-9 && now <= duration * P.to + 1e-9, lost = r => rules.passiveFix && now < r.awayUntil;
      let last = null; // the last duck, sorted once per tick until a passive moves someone
      for (const racer of racers) {
        if (racer.passiveUsed) continue;
        if (lost(racer)) { racer.lastSince = null; racer.tail = null; continue; }
        const id = racer.trait?.id;
        if (id === 'burst' || id === 'nap' || id === 'coin') {
          if (now < duration * (id === 'burst' ? P.burstAt : id === 'nap' ? P.napAt : P.coinAt) - 1e-9 || !canFire(racer)) continue;
          const ranks = ranksNow(), before = snapshot([racer]);
          if (id === 'coin') {
            const heads = racer.coinHeads, outcome = heads ? passBy(racer, P.coinHeads) : dropBy(racer, P.coinTails);
            emitPassive(racer, outcome, heads ? `TUNG XU: NGỬA, VƯỢT ${P.coinHeads}!` : `TUNG XU: SẤP, TỤT ${P.coinTails}!`, ranks, before, { heads });
          } else if (id === 'burst') emitPassive(racer, passBy(racer, P.burstPass), `BỨT PHÁ, VƯỢT ${P.burstPass}!`, ranks, before);
          else emitPassive(racer, passBy(racer, P.napPass), `NGỦ DẬY, VƯỢT ${P.napPass}!`, ranks, before);
          last = null;
        } else if (id === 'turtle') {
          if (!open || (last ??= ranked().filter(r => !lost(r)).at(-1)) !== racer) { racer.lastSince = null; continue; }
          racer.lastSince ??= now;
          if (now - racer.lastSince < P.turtleLast - 1e-9) continue;
          const ranks = ranksNow(), before = snapshot([racer]);
          emitPassive(racer, passBy(racer, P.turtlePass), `RÙA THẦN CÕNG, VƯỢT ${P.turtlePass}!`, ranks, before);
          last = null;
        } else if (id === 'slingshot') {
          const gap = pct(P.slingGap);
          let ahead = null;
          if (open) for (const o of racers) if (o !== racer && !lost(o) && o.distance > racer.distance && o.distance - racer.distance <= gap && (!ahead || o.distance < ahead.distance)) ahead = o;
          if (!ahead) { racer.tail = null; continue; }
          if (racer.tail?.id !== ahead.id) racer.tail = { id: ahead.id, since: now };
          if (now - racer.tail.since < P.slingTime - 1e-9) continue;
          const ranks = ranksNow(), before = snapshot([racer]), away = now < racer.awayUntil;
          if (!away) jump(racer, landAhead(ranks[ahead.id], P.lead));
          emitPassive(racer, away ? 'none' : 'pass', 'ĐU BÁM, VỌT QUA!', ranks, before, { targetId: ahead.id });
          last = null;
        }
      }
    }

    // Defensive reactions (mirror, buoy) are their own activation events, emitted
    // right after the attack that triggered them.
    let reactions = [];
    // Grudge retaliations wait until the action has resolved, so they never cut into a skill's own reflect or self-effects.
    const grudges = [];
    // chaos-v21 🪃: the stun back waits for the action to resolve too.
    const paybacks = [];
    const flush = () => { const pending = reactions; reactions = []; pending.forEach(emit);
      for (const attacker of grudges.splice(0)) impair(attacker, 'slow', tuning.trait.grudgeTime, tuning.trait.grudgeSlow);
      for (const { attacker, victim } of paybacks.splice(0)) {
        // It cuts through stun immunity (a clear moment, not a fizzle); only coffee and the fairy realm still keep it off.
        if (!(now < attacker.awakeUntil) && !(now < attacker.awayUntil)) { attacker.impairUntil = 0; attacker.immuneUntil = 0; } // awayUntil is unset outside Từ Thức
        const ranks = ranksNow(), before = snapshot([victim]), outcome = impair(attacker, 'capsized', P.paybackStun) === 'hit' ? 'stunned' : 'immune';
        emitPassive(victim, outcome, 'ĂN MIẾNG TRẢ MIẾNG!', ranks, before, { targetId: attacker.id });
      } };
    const LABEL = {
      hit: 'LẬT THUYỀN!', immune: 'ĐANG MIỄN NHIỄM!', reflected: 'BỊ GƯƠNG DỘI NGƯỢC!',
      blocked: guard => guard === 'buoy' ? 'PHAO CHẶN ĐÒN!' : guard === 'ghost' ? 'TÀNG HÌNH, ĐÒN XUYÊN QUA!' : guard === 'dodge' ? 'NÉ ĐƯỢC ĐÒN!' : guard === 'lucky' ? 'TỐT SỐ, THOÁT NẠN!' : guard === 'carapace' ? 'VỎ CỨNG CHẶN ĐÒN!' : guard === 'charm' ? 'CỎ BỐN LÁ HÓA GIÓ!' : 'BONG BÓNG CHẶN ĐÒN!'
    };
    // Landing spot just ahead of the duck at `rank`, never past the duck above it.
    function landAhead(rank, lead) {
      const passed = atRank(rank), above = rank > 1 ? atRank(rank - 1) : null;
      const spot = passed.distance + pct(lead);
      return above ? Math.max(passed.distance, Math.min(spot, (passed.distance + above.distance) / 2)) : spot;
    }
    function bounce(holder, most = rules.epic ? tuning.epic.buoyPass : 1) {
      const ranks = ranksNow(), before = snapshot([holder]), rank = ranks[holder.id], pass = Math.min(most, rank - 1);
      jump(holder, rank > 1 ? landAhead(rank - pass, tuning.buoy.lead) : holder.distance + pct(tuning.buoy.leaderHop));
      return { ranksBefore: ranks, before, after: snapshot([holder]) };
    }
    function reflect(holder, attacker, effect) {
      holder.skillUsed = true;
      // chaos-v3: the mirror holder also springs ahead past two ducks.
      reactions.push({ type: 'skill', actorId: holder.id, skill: 'mirror', icon: '🪞', targetId: attacker.id, outcome: 'reflected', effect, label: 'GƯƠNG DỘI NGƯỢC!', activation: true, ...(rules.epic ? bounce(holder, tuning.mirrorV3.reflectPass) : {}) });
    }
    // Returns { outcome: 'blocked' | 'reflected', guard? } or null when the hit lands.
    // Only skill attacks from another duck can be reflected.
    // A guarded or ghosted duck sits out area effects (tornado, rewind, freeze, black hole).
    const shielded = r => !!r.guard || now < r.ghostUntil || now < r.awayUntil;
    // single: the skill aims at this one duck (chaos-v22 🪃 answers only that). soft: it can only stun or slow (chaos-v22 🐚/🍀
    // keep for it while the duck is immune anyway).
    function defend(victim, attacker, reflectable, single = false, soft = false) {
      if (now < victim.ghostUntil || now < victim.awayUntil) return { outcome: 'blocked', guard: 'ghost' };
      // Traits (chaos-v3): a dodgy duck slips some skill attacks, a lucky one some river events.
      const trait = victim.trait?.id, T = tuning.trait;
      if (trait === 'dodgy' && attacker && attacker !== victim && traitRng.unit() < T.dodge) return { outcome: 'blocked', guard: 'dodge' };
      if (trait === 'lucky' && !attacker && traitRng.unit() < T.lucky) return { outcome: 'blocked', guard: 'lucky' };
      // The cap only binds on a "comeback" day (doubled luck), so rule-less races rebuild exactly as before.
      if (victim.luck && !attacker && traitRng.unit() < Math.min(R.luckScale ? tuning.luck.maxDodge : Infinity, tuning.luck.dodge * victim.luck)) return { outcome: 'blocked', guard: 'lucky' };
      if (!attacker && victim.trait?.id === 'charm' && canFire(victim) && (!soft || hurtable(victim))) { reactions.push(charmGust(victim)); return { outcome: 'blocked', guard: 'charm' }; }
      if (victim.guard) {
        const guard = victim.guard;
        victim.guard = null;
        if (guard === 'buoy') {
          victim.skillUsed = true;
          reactions.push({ type: 'skill', actorId: victim.id, skill: 'buoy', icon: '🛟', targetId: attacker?.id, outcome: 'blocked', label: 'PHAO CHẶN ĐÒN, BẬT LÊN!', activation: true, ...bounce(victim, rules.epic ? tuning.buoyV3.blockPass : 1) });
        }
        return { outcome: 'blocked', guard };
      }
      // chaos-v21 🐚: the first skill from another duck that would land is blocked, and the shell breaks.
      if (attacker && attacker !== victim && victim.trait?.id === 'carapace' && canFire(victim) && (!soft || hurtable(victim))) {
        const ranks = ranksNow(), before = snapshot([victim]);
        victim.passiveUsed = true;
        reactions.push({ type: 'passive', passive: 'carapace', actorId: victim.id, icon: victim.trait.icon, targetId: attacker.id, outcome: 'blocked', label: 'VỎ CỨNG CHẶN ĐÒN!',
          ranksBefore: ranks, before, after: before });
        return { outcome: 'blocked', guard: 'carapace' };
      }
      if (reflectable && victim.mirror && attacker && attacker !== victim) {
        victim.mirror = false;
        return { outcome: 'reflected' };
      }
      if (trait === 'grudge' && attacker && attacker !== victim && !grudges.includes(attacker)) grudges.push(attacker);
      // chaos-v21 🪃: a single-target skill (not one of the multi-target AIMS) that gets through stuns its caster back (once).
      if (reflectable && trait === 'payback' && attacker && attacker !== victim && (rules.passiveFix ? single : !AIMS_V4[attacker.skill?.id]) && canFire(victim) && !paybacks.some(p => p.victim === victim)) paybacks.push({ attacker, victim });
      return null;
    }
    // Shared shape of single-target attacks: defend, reflect harm to attacker, or land.
    function strike(actor, target, land, reflectHarm, soft = false) {
      const defense = defend(target, actor, true, true, soft);
      if (!defense) return land();
      if (defense.outcome === 'blocked') return { outcome: 'blocked', guard: defense.guard, label: LABEL.blocked(defense.guard) };
      reflect(target, actor, reflectHarm());
      return { outcome: 'reflected', label: LABEL.reflected };
    }
    const traps = [];
    // chaos-v9: open speed cameras and toll gates.
    const cameras = [], tolls = [];
    // chaos-v9 traps: `count` lane things in a duck's lane, keys alternating, met `first`, `first + every`, … s from now at
    // its speed of the moment (a duck slowed or pushed meets them later, so it only gets longer to press).
    function layTraps(duck, owner) {
      // chaos-v11: the keys go round all four from a random one.
      const TR = tuning.traps, speed = duck.speeds[Math.min(segmentCount - 1, Math.floor(now / segmentLength))], first = effectRng.unit(), up = first < .5;
      for (let k = 0; k < TR.count; k++) {
        const key = rules.laneKinds ? DODGE_KEYS[(Math.floor(first * 4) + k) % 4] : (k % 2 === 0) === up ? 'up' : 'down', choices = laneKinds.filter(o => o.key === key);
        items.push({ duck: duck.id, kind: choices[effectRng.integer(choices.length)], luck: effectRng.unit() < TR.luck, met: false,
          at: duck.distance + speed * (TR.first + k * TR.every), trap: owner.id, from: now });
      }
    }
    // chaos-v9: a skill cast while another duck's speed camera is up is taken; its owner is stopped and fined.
    function confiscate(actor, camera) {
      const CM = tuning.camera, ranks = ranksNow(), before = snapshot([actor, camera.owner]);
      actor.skillUsed = true; actor.confiscated = true;
      const effect = impair(actor, 'startled', CM.stun);
      surge(camera.owner, pct(CM.fine), 1);
      emit({ type: 'skill', actorId: actor.id, skill: actor.skill.id, icon: actor.skill.icon, ranksBefore: ranks, activation: true, scheduled: true, outcome: 'confiscated', effect,
        cameraId: camera.owner.id, targetId: camera.owner.id, label: 'CAMERA PHẠT NGUỘI: TỊCH THU SKILL!', before, after: snapshot([actor, camera.owner]) });
      flush();
    }
    // chaos-v9 toll gates: a duck that was behind one when it opened pays once as it swims past (flying or ghosted: free).
    function tickTolls() {
      const TL = tuning.toll;
      for (const gate of [...tolls]) {
        if (now >= gate.until - 1e-9 || now > calmFrom + 1e-9) { tolls.splice(tolls.indexOf(gate), 1); continue; }
        for (const id of [...gate.behind]) {
          const r = racers[id];
          if (r.distance < gate.at) continue;
          gate.behind.delete(id);
          const ranks = ranksNow(), before = snapshot([r, gate.owner]), free = now < r.flyUntil || now < r.ghostUntil;
          if (!free) { jump(r, r.distance - pct(TL.fee)); surge(gate.owner, pct(TL.fee), 1); }
          emit({ type: 'toll', actorId: gate.owner.id, targetId: id, outcome: free ? 'free' : 'paid', icon: '🚏', label: free ? 'BAY QUA TRẠM, KHỎI TRẢ PHÍ!' : 'QUA TRẠM BOT, MẤT PHÍ!',
            ranksBefore: ranks, before, after: snapshot([r, gate.owner]) });
        }
      }
    }
    function slip(trap) {
      const { owner, victim } = trap;
      const result = strike(owner, victim,
        () => { const outcome = impair(victim, 'spinning', tuning.banana.stun); return { outcome, label: outcome === 'hit' ? 'TRƯỢT VỎ CHUỐI!' : LABEL.immune }; },
        () => impair(owner, 'spinning', tuning.banana.stun));
      emit({ type: 'skill', skill: 'banana', icon: '🍌', actorId: owner.id, targetId: victim.id, ...result });
      flush();
    }

    const skillEffects = {
      wings(actor, ranks) {
        const W = tuning.wings, rank = ranks[actor.id], before = snapshot([actor]);
        if (rank === 1) jump(actor, actor.distance + pct(W.leaderHop));
        else {
          const pass = Math.min(W.passMin + effectRng.integer(W.passMax - W.passMin + 1), rank - 1);
          jump(actor, landAhead(rank - pass, W.lead));
        }
        actor.flyUntil = tick(now + W.flyTime) / HZ;
        return { outcome: 'fly', label: rank === 1 ? 'BAY CAO HƠN!' : 'BAY LÊN!', before, after: snapshot([actor]) };
      },
      torpedo(actor) {
        const [target] = topRivals(actor, 1);
        const stun = tuning.torpedo.stun;
        return { targetId: target.id, ...strike(actor, target,
          () => { const outcome = impair(target, 'capsized', stun); return { outcome, label: outcome === 'hit' ? LABEL.hit : LABEL.immune }; },
          () => impair(actor, 'capsized', stun), true) };
      },
      wave(actor, ranks) {
        const V = tuning.wave, top = aimedFirst(actor, ranked().filter(r => r !== actor), AIMS.wave);
        const before = snapshot([actor, ...top]), outcomes = {};
        top.forEach((target, i) => {
          const defense = defend(target, actor, true);
          if (defense?.outcome === 'reflected') reflect(target, actor, 'hit');
          else if (!defense) jump(target, rules.epic ? Math.min(target.distance - pct(tuning.epic.wavePush), actor.distance - pct(tuning.epic.waveGap) * (i + 1)) : target.distance - pct(V.push));
          outcomes[target.id] = defense ? defense.outcome : 'hit';
        });
        const reflected = Object.values(outcomes).includes('reflected');
        if (reflected) jump(actor, actor.distance - pct(V.push));
        else if (!rules.epic) surge(actor, pct(V.surge), V.surgeTime); // the epic sweep is boost enough
        return { affectedIds: top.map(r => r.id), outcomes, outcome: reflected ? 'reflected' : 'hit', label: 'SÓNG THẦN!', before, after: snapshot([actor, ...top]) };
      },
      swap(actor, ranks) {
        const S = tuning.swap, rank = ranks[actor.id];
        const lo = rank === 1 ? rank + S.reachMin : Math.max(1, rank - S.reachMax);
        const hi = rank === 1 ? Math.min(count, rank + S.reachMax) : rank - S.reachMin;
        // Smart: the farther up (and the leader most of all), the likelier the target.
        const reach = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
        const target = aim(actor) || atRank(rules.smartTargets && rank !== 1 ? weighted(reach, r => rank - r + (r === 1 ? 2 : 0), effectRng) : lo + effectRng.integer(hi - lo + 1));
        // The swap harms whichever of the two is ahead (an aimed swap may well reach back down the field).
        const harmed = ranks[target.id] < rank ? target : actor, before = snapshot([actor, target]);
        const defense = aim(actor) && harmed === actor ? null : defend(harmed, actor, harmed !== actor, true); // aiming down the field: no guard of its own fights it
        let result;
        if (defense?.outcome === 'blocked') result = { outcome: 'blocked', guard: defense.guard, label: LABEL.blocked(defense.guard) };
        else if (defense) { reflect(target, actor, impair(actor, 'capsized', tuning.mirror.reflectStun)); result = { outcome: 'reflected', label: LABEL.reflected }; }
        else {
          const [a, b] = [actor.distance, target.distance];
          jump(actor, b, true); jump(target, a, true);
          actor.swapUntil = target.swapUntil = tick(now + 0.7) / HZ;
          // chaos-v3: the duck swapped down is left dizzy for a moment.
          if (rules.epic && harmed === target) impair(target, 'spinning', tuning.swapV3.daze);
          result = { outcome: 'swapped', label: 'ĐỔI ĐỜI!' };
        }
        return { targetId: target.id, ...result, before, after: snapshot([actor, target]) };
      },
      rocket(actor) {
        const R = tuning.rocket;
        if (effectRng.unit() < R.success) {
          actor.rocketUntil = tick(now + R.time) / HZ;
          return { outcome: 'boost', label: 'TÊN LỬA PHÓNG!' };
        }
        const defense = defend(actor, actor, false);
        if (defense) return { outcome: 'blocked', guard: defense.guard, label: LABEL.blocked(defense.guard) };
        const outcome = impair(actor, 'capsized', R.stun);
        return { outcome: outcome === 'hit' ? 'exploded' : 'immune', label: 'NỔ MÁY, TỰ LẬT!' };
      },
      mirror(actor, ranks) {
        const M = tuning.mirror, rank = ranks[actor.id];
        actor.mirror = false;
        if (rules.epic) {
          // chaos-v3 glare: blinds the top two rivals still able to be slowed, then springs ahead.
          const V = tuning.mirrorV3, top = topRivals(actor, V.glareTargets, 'slow'), outcomes = {};
          for (const target of top) {
            const defense = defend(target, actor, true, false, true);
            if (defense?.outcome === 'reflected') { reflect(target, actor, impair(actor, 'slow', V.glareTime, V.glareSlow)); outcomes[target.id] = 'reflected'; }
            else outcomes[target.id] = defense ? defense.outcome : impair(target, 'slow', V.glareTime, V.glareSlow);
          }
          return { targetId: top[0].id, affectedIds: top.map(r => r.id), outcomes, outcome: 'fallback', label: 'GƯƠNG CHIẾU CHÓI TỐP ĐẦU!', ...(V.fallbackPass ? bounce(actor, V.fallbackPass) : {}) };
        }
        const target = rules.smartTargets ? topRivals(actor, 1)[0] : atRank(rank === 1 ? 2 : rank - 1);
        const result = strike(actor, target,
          () => ({ outcome: 'fallback', effect: impair(target, 'slow', M.glareTime, M.glareSlow), label: 'GƯƠNG CHIẾU CHÓI!' }),
          () => impair(actor, 'slow', M.glareTime, M.glareSlow), true);
        return { targetId: target.id, effect: result.effect ?? result.outcome, ...result };
      },
      hook(actor, ranks) {
        const H = tuning.hook, rank = ranks[actor.id], before = snapshot([actor]);
        if (rank === 1 && !aim(actor)) {
          jump(actor, actor.distance + pct(H.selfPull));
          return { outcome: 'fallback', label: 'MÓC BỜ KÉO LÊN!', before, after: snapshot([actor]) };
        }
        if (rules.epic) {
          const leader = aim(actor) || atRank(1), leading = leader === atRank(1); // ranked before the pull drops it
          Object.assign(before, snapshot([leader]));
          const result = strike(actor, leader,
            () => { jump(leader, Math.min(leader.distance - pct(tuning.epic.hookPull), actor.distance - pct(tuning.epic.hookGap))); return { outcome: 'hit', label: leading ? 'CẦN CÂU GIẬT CON DẪN ĐẦU!' : 'CẦN CÂU GIẬT LÙI!' }; },
            () => impair(actor, 'capsized', tuning.mirror.reflectStun));
          return { targetId: leader.id, ...result, before, after: snapshot([actor, leader]) };
        }
        const target = atRank(rank - 1), spot = landAhead(rank - 1, H.lead);
        Object.assign(before, snapshot([target]));
        const result = strike(actor, target,
          () => { const old = actor.distance; jump(target, old); jump(actor, spot); return { outcome: 'hit', label: 'MÓC CÂU KÉO LÙI!' }; },
          () => impair(actor, 'capsized', tuning.mirror.reflectStun));
        return { targetId: target.id, ...result, before, after: snapshot([actor, target]) };
      },
      tornado(actor, ranks) {
        if (rules.epic) {
          // chaos-v3: the twister sweeps up the top 3 (never the caster) and flings each one into the
          // back part of the pack, spinning. Guarded and ghosted ducks are left out.
          const T = tuning.tornado, order = ranked(), victims = aimedFirst(actor, order.filter(r => r !== actor), AIMS.tornado);
          const tail = order[count - 1].distance - pct(T.behind), before = snapshot([actor, ...victims]), hit = victims.filter(r => !shielded(r));
          for (const r of hit) { jump(r, tail + (r.distance - tail) * T.keep * effectRng.unit()); impair(r, 'spinning', T.spin); }
          return { affectedIds: victims.map(r => r.id), protectedIds: victims.filter(shielded).map(r => r.id),
            outcome: hit.length ? 'shuffled' : 'none', label: 'LỐC XOÁY CUỐN BAY TỐP ĐẦU!', before, after: snapshot([actor, ...victims]) };
        }
        // Smart: weight (count - rank + 1)^2 makes the leaders the likeliest to be swept up.
        const pickTop = () => { const pool = [...racers], out = [];
          while (out.length < Math.min(3, count)) { const pick = weighted(pool, r => (count - ranks[r.id] + 1) ** 2, effectRng); out.push(pick); pool.splice(pool.indexOf(pick), 1); }
          return out; };
        const picked = rules.smartTargets ? pickTop() : shuffled(ids, effectRng).slice(0, 3).map(id => racers[id]);
        const movers = picked.filter(r => !shielded(r)), before = snapshot(picked);
        if (movers.length >= 2) {
          const values = movers.map(r => r.distance), shift = movers.length === 2 ? 1 : 1 + effectRng.integer(2);
          movers.forEach((r, i) => { jump(r, values[(i + shift) % movers.length]); r.swapUntil = tick(now + 0.7) / HZ; });
        }
        return { affectedIds: picked.map(r => r.id), protectedIds: picked.filter(shielded).map(r => r.id),
          outcome: movers.length >= 2 ? 'shuffled' : 'none', label: 'LỐC XOÁY XÁO TRỘN!', before, after: snapshot(picked) };
      },
      banana(actor, ranks) {
        const rank = ranks[actor.id], last = rank === count;
        const victim = atRank(last ? rank - 1 : rank + 1);
        traps.push({ owner: actor, victim, at: last ? victim.distance : actor.distance });
        return { targetId: victim.id, outcome: 'dropped', label: last ? 'NÉM VỎ CHUỐI!' : 'THẢ VỎ CHUỐI!' };
      },
      magnet(actor, ranks) {
        const G = tuning.magnet, rank = ranks[actor.id], before = snapshot([actor]);
        // `to`: the place it pulls up to from further back (chaos-v4: 3rd; 2nd before).
        jump(actor, rank === 1 ? actor.distance + pct(G.leaderHop) : rank === 2 ? atRank(1).distance + pct(G.lead) : landAhead(Math.min(rank - 1, G.to ?? 2), G.lead));
        return { outcome: 'pull', label: rank <= 2 ? 'NAM CHÂM HÚT LÊN DẪN ĐẦU!' : 'NAM CHÂM HÚT LÊN!', before, after: snapshot([actor]) };
      },
      lightning(actor) {
        const stun = tuning.lightning.stun, top = topRivals(actor, AIMS.lightning), outcomes = {};
        for (const target of top) {
          const defense = defend(target, actor, true, false, true);
          if (defense?.outcome === 'reflected') { reflect(target, actor, impair(actor, 'capsized', stun)); outcomes[target.id] = 'reflected'; }
          else outcomes[target.id] = defense ? defense.outcome : impair(target, 'capsized', stun);
        }
        const results = Object.values(outcomes);
        return { affectedIds: top.map(r => r.id), outcomes, label: 'SÉT ĐÁNH!',
          outcome: results.includes('hit') ? 'hit' : results.includes('reflected') ? 'reflected' : results[0] ?? 'none' };
      },
      flip(actor) {
        // Race room: the aimed rival trades places with the last duck (aiming at the last duck is the usual flip).
        const order = ranked(), last = order[count - 1], aimed = aim(actor);
        const top = aimed && aimed !== last ? aimed : order[0] === actor ? order[1] : order[0], before = snapshot([top, last]);
        let result;
        if (top === last) result = { outcome: 'none', label: 'LỘN ĐẦU ĐUÔI!' };
        else {
          const defense = defend(top, actor, true, true);
          if (defense?.outcome === 'blocked') result = { outcome: 'blocked', guard: defense.guard, label: LABEL.blocked(defense.guard) };
          else if (defense) { reflect(top, actor, impair(actor, 'capsized', tuning.mirror.reflectStun)); result = { outcome: 'reflected', label: LABEL.reflected }; }
          else {
            const [a, b] = [top.distance, last.distance];
            jump(top, b, true); jump(last, a, true);
            top.swapUntil = last.swapUntil = tick(now + 0.7) / HZ;
            result = { outcome: 'swapped', label: 'LỘN ĐẦU ĐUÔI!' };
          }
        }
        return { affectedIds: [top.id, last.id], ...result, before, after: snapshot([top, last]) };
      },
      reverse(actor) {
        const R = tuning.reverse, top = topRivals(actor, AIMS.reverse, 'reversed'), outcomes = {};
        for (const target of top) {
          const defense = defend(target, actor, true, false, true);
          if (defense?.outcome === 'reflected') { reflect(target, actor, impair(actor, 'reversed', R.time, R.factor)); outcomes[target.id] = 'reflected'; }
          else outcomes[target.id] = defense ? defense.outcome : impair(target, 'reversed', R.time, R.factor);
        }
        const results = Object.values(outcomes);
        return { affectedIds: top.map(r => r.id), outcomes, label: 'BƠI NGƯỢC CHIỀU!',
          outcome: results.includes('hit') ? 'hit' : results.includes('reflected') ? 'reflected' : results[0] ?? 'none' };
      },
      freeze(actor) {
        // Area effect: guarded ducks are left out (guard kept), like tornado and rewind.
        const others = racers.filter(r => r !== actor), outcomes = {};
        for (const r of others) outcomes[r.id] = shielded(r) ? 'protected' : impair(r, 'frozen', tuning.freeze.time);
        return { affectedIds: others.map(r => r.id), protectedIds: others.filter(shielded).map(r => r.id), outcomes,
          outcome: Object.values(outcomes).includes('hit') ? 'frozen' : 'none', label: 'ĐÓNG BĂNG CẢ SÔNG!' };
      },
      rewind(actor) {
        // Unguarded rivals jump back to where they were tuning.rewind.seconds ago (never forward).
        const back = Math.max(0, currentStep - Math.round(tuning.rewind.seconds * HZ));
        const others = racers.filter(r => r !== actor), before = snapshot([actor, ...others]);
        for (const r of others) if (!shielded(r)) jump(r, Math.min(r.distance, distances[back * count + r.id]));
        return { affectedIds: others.map(r => r.id), protectedIds: others.filter(shielded).map(r => r.id),
          outcome: 'rewound', label: 'TUA NGƯỢC THỜI GIAN!', before, after: snapshot([actor, ...others]) };
      },
      missile(actor, ranks) {
        const M = tuning.missile, target = aim(actor) || (ranks[actor.id] === 1 ? atRank(2) : atRank(1)), before = snapshot([actor, target]);
        // effect: whether the stun landed (a duck still in its immunity window only gets knocked back)
        const blast = duck => { jump(duck, duck.distance - pct(M.knock)); return impair(duck, 'capsized', M.stun); };
        const result = strike(actor, target, () => ({ outcome: 'hit', effect: blast(target), label: 'TÊN LỬA TẦM NHIỆT TRÚNG ĐÍCH!' }), () => blast(actor));
        return { targetId: target.id, ...result, before, after: snapshot([actor, target]) };
      },
      bees(actor) {
        const B = tuning.bees, top = topRivals(actor, AIMS.bees, 'slow'), outcomes = {};
        for (const target of top) {
          const defense = defend(target, actor, true, false, true);
          if (defense?.outcome === 'reflected') { reflect(target, actor, impair(actor, 'slow', B.time, B.slow)); outcomes[target.id] = 'reflected'; }
          else outcomes[target.id] = defense ? defense.outcome : impair(target, 'slow', B.time, B.slow);
        }
        const results = Object.values(outcomes);
        return { affectedIds: top.map(r => r.id), outcomes, label: 'ĐÀN ONG TẤN CÔNG!',
          outcome: results.includes('hit') ? 'hit' : results.includes('reflected') ? 'reflected' : results[0] ?? 'none' };
      },
      blackhole(actor) {
        // A black hole opens on the top rival, swallows it and spits it out behind the last duck.
        const target = aim(actor) || ranked().find(r => r !== actor), before = snapshot([actor, target]);
        const swallow = duck => { const tail = ranked().filter(r => r !== duck).at(-1); jump(duck, Math.min(duck.distance, tail.distance - pct(tuning.blackhole.behind)), true); return 'hit'; };
        const result = strike(actor, target, () => ({ outcome: swallow(target), label: 'HỐ ĐEN NUỐT CHỬNG!' }), () => swallow(actor));
        return { targetId: target.id, ...result, before, after: snapshot([actor, target]) };
      },
      ghost(actor, ranks) {
        // Turns into a ghost: glides through the (up to) 2 ducks ahead, spooking each one, then stays untouchable.
        // The leader hops ahead and spooks the duck right behind it.
        const G = tuning.ghost, rank = ranks[actor.id], before = snapshot([actor]);
        const pass = Math.min(G.pass, rank - 1), spooked = pass ? Array.from({ length: pass }, (_, i) => atRank(rank - 1 - i)) : [atRank(2)];
        jump(actor, pass ? landAhead(rank - pass, G.lead) : actor.distance + pct(G.leaderHop));
        const outcomes = {};
        for (const r of spooked) { const defense = defend(r, actor, false, false, true); outcomes[r.id] = defense ? defense.outcome : impair(r, 'slow', G.spookTime, G.spookSlow); }
        actor.ghostUntil = tick(now + G.time) / HZ;
        return { affectedIds: spooked.map(r => r.id), outcomes, outcome: 'ghost', label: 'BÓNG MA LƯỚT XUYÊN QUA!', before, after: snapshot([actor]) };
      },
      balloon(actor) {
        const [target] = topRivals(actor, 1), time = tuning.balloon.time;
        return { targetId: target.id, ...strike(actor, target,
          () => { const outcome = impair(target, 'lifted', time); return { outcome, label: outcome === 'hit' ? 'BÓNG BAY NHẤC BỔNG!' : LABEL.immune }; },
          () => impair(actor, 'lifted', time), true) };
      },
      bomb(actor) {
        // Hot potato: the bomb sits on whoever leads (see the main loop) and blows up when the fuse runs out.
        const target = ranked().find(r => r !== actor);
        // A short fuse near the end: it always goes off before the line.
        const until = tick(Math.max(now + 0.5, Math.min(now + tuning.bomb.fuse, duration - 0.3))) / HZ;
        bombs.push({ owner: actor, holder: target, until });
        return { targetId: target.id, outcome: 'armed', fuse: +(until - now).toFixed(2), label: 'GẮN BOM HẸN GIỜ!' };
      },
      copycat(actor, ranks) {
        // Copies the latest active skill another duck used (or a random one before anyone has) and casts it now.
        const last = [...events].reverse().find(e => e.type === 'skill' && e.scheduled && e.actorId !== actor.id && !PASSIVE.has(e.copied || e.skill));
        const pool = rules.skills.filter(sk => !PASSIVE.has(sk.id) && sk.id !== 'copycat');
        const copied = last ? (last.copied || last.skill) : pool[effectRng.integer(pool.length)].id;
        const skill = rules.skills.find(sk => sk.id === copied), effect = skillEffects[copied](actor, ranks);
        return { ...effect, copied, copiedName: skill.name, copiedIcon: skill.icon, label: `HỌC LỎM ${skill.name.toUpperCase()}: ${effect.label}` };
      },
      dice(actor, ranks) {
        const D = tuning.dice, roll = 1 + effectRng.integer(6), rank = ranks[actor.id], before = snapshot([actor]);
        if (roll === 1) return { roll, outcome: 'bust', effect: impair(actor, 'capsized', D.bustStun), label: 'XÚC XẮC RA 1: TỰ LẬT THUYỀN!', before, after: snapshot([actor]) };
        if (rank === 1) jump(actor, actor.distance + pct(D.leaderHop * roll));
        else if (roll === 6 || roll - 1 >= rank - 1) jump(actor, atRank(1).distance + pct(D.leadBy));
        else jump(actor, landAhead(rank - (roll - 1), D.leadBy));
        return { roll, outcome: 'roll', label: roll === 6 ? 'XÚC XẮC RA 6: VỌT LÊN DẪN ĐẦU!' : `XÚC XẮC RA ${roll}!`, before, after: snapshot([actor]) };
      },
      lullaby(actor) {
        const L = tuning.lullaby, gap = r => Math.abs(r.distance - actor.distance);
        const near = racers.filter(r => r !== actor).sort((a, b) => gap(a) - gap(b) || a.id - b.id), inRange = near.filter(r => gap(r) <= pct(L.range));
        const targets = inRange.length >= L.min ? inRange : near.slice(0, L.min), outcomes = {};
        for (const r of targets) outcomes[r.id] = shielded(r) ? 'protected' : impair(r, 'asleep', L.time);
        return { affectedIds: targets.map(r => r.id), protectedIds: targets.filter(shielded).map(r => r.id), outcomes,
          outcome: Object.values(outcomes).includes('hit') ? 'asleep' : 'none', label: 'RU NGỦ CẢ ĐÁM!' };
      },
      hex(actor) {
        const H = tuning.hex, [target] = topRivals(actor, 1, 'hex');
        return { targetId: target.id, ...strike(actor, target,
          () => { const outcome = impair(target, 'hex', H.time, H.slow); return { outcome, label: outcome === 'hit' ? 'BIẾN THÀNH ẾCH!' : LABEL.immune }; },
          () => impair(actor, 'hex', H.time, H.slow), true) };
      },
      giant(actor) {
        const G = tuning.giant;
        actor.giantUntil = tick(now + G.time) / HZ;
        const ahead = racers.filter(r => r !== actor && r.distance > actor.distance && r.distance - actor.distance <= pct(G.range))
          .sort((a, b) => a.distance - b.distance || a.id - b.id).slice(0, G.max), before = snapshot([actor, ...ahead]), outcomes = {};
        for (const r of ahead) {
          if (shielded(r)) { outcomes[r.id] = 'protected'; continue; }
          jump(r, r.distance - pct(G.knock)); impair(r, 'spinning', G.spin); outcomes[r.id] = 'hit';
        }
        return { affectedIds: ahead.map(r => r.id), protectedIds: ahead.filter(shielded).map(r => r.id), outcomes, outcome: 'giant', label: 'NẤM KHỔNG LỒ GIẪM NÁT!', before, after: snapshot([actor, ...ahead]) };
      },
      // ---- the ten big-show skills (chaos-v3) ----
      kraken(actor) {
        const K = tuning.kraken, top = topRivals(actor, AIMS.kraken), outcomes = {};
        for (const target of top) {
          const defense = defend(target, actor, true);
          if (defense?.outcome === 'reflected') { reflect(target, actor, impair(actor, 'grabbed', K.time)); outcomes[target.id] = 'reflected'; }
          else if (defense) outcomes[target.id] = defense.outcome;
          else { jump(target, target.distance - pct(K.pull)); outcomes[target.id] = impair(target, 'grabbed', K.time); }
        }
        const results = Object.values(outcomes);
        return { affectedIds: top.map(r => r.id), outcomes, label: 'BẠCH TUỘC TÓM GỌN TỐP ĐẦU!',
          outcome: results.includes('hit') ? 'grabbed' : results.includes('reflected') ? 'reflected' : results[0] ?? 'none' };
      },
      dragon(actor, ranks) {
        // Area effect: every duck ahead is swept back and spun; guarded ones sit it out. The leader rides it instead.
        const D = tuning.dragon, ahead = ranked().filter(r => r !== actor && ranks[r.id] < ranks[actor.id]), before = snapshot([actor, ...ahead]), outcomes = {};
        for (const r of ahead) { if (shielded(r)) { outcomes[r.id] = 'protected'; continue; } jump(r, r.distance - pct(D.knock)); outcomes[r.id] = impair(r, 'spinning', D.spin); }
        jump(actor, actor.distance + pct(ahead.length ? D.ride : D.leaderHop)); // the dragon carries its caster forward
        return { affectedIds: ahead.map(r => r.id), protectedIds: ahead.filter(shielded).map(r => r.id), outcomes, outcome: ahead.length ? 'swept' : 'boost',
          label: ahead.length ? 'RỒNG NƯỚC QUẬT TUNG MẶT SÔNG!' : 'RỒNG NƯỚC CÕNG BAY LÊN!', before, after: snapshot([actor, ...ahead]) };
      },
      meteor(actor) {
        // Rains on the front half (never on the caster). Mirrors can't send a meteor back.
        const top = ranked().slice(0, Math.ceil(count / 2)).filter(r => r !== actor), outcomes = {};
        if (!top.length) top.push(ranked().find(r => r !== actor));
        for (const target of top) { const defense = defend(target, actor, false); if (defense) { outcomes[target.id] = defense.outcome; continue; } jump(target, target.distance - pct(tuning.meteor.knock)); outcomes[target.id] = impair(target, 'capsized', tuning.meteor.stun); }
        const results = Object.values(outcomes);
        return { affectedIds: top.map(r => r.id), outcomes, label: 'MƯA SAO BĂNG TRÚT XUỐNG TỐP ĐẦU!', outcome: results.includes('hit') ? 'hit' : results[0] ?? 'none' };
      },
      whale(actor, ranks) {
        const W = tuning.whale, rank = ranks[actor.id], start = snapshot(racers), pass = Math.min(W.pass, rank - 1);
        jump(actor, pass ? landAhead(rank - pass, W.lead) : actor.distance + pct(W.leaderHop));
        actor.flyUntil = tick(now + W.flyTime) / HZ;
        const land = actor.distance, near = racers.filter(r => r !== actor && Math.abs(r.distance - land) <= pct(W.range))
          .sort((a, b) => Math.abs(a.distance - land) - Math.abs(b.distance - land) || a.id - b.id).slice(0, W.max), outcomes = {};
        for (const r of near) { if (shielded(r)) { outcomes[r.id] = 'protected'; continue; } jump(r, r.distance - pct(W.knock)); outcomes[r.id] = impair(r, 'spinning', W.spin); }
        const moved = [actor, ...near];
        return { affectedIds: near.map(r => r.id), protectedIds: near.filter(shielded).map(r => r.id), outcomes, outcome: 'fly', label: 'CÁ VOI PHUN BAY LÊN TRỜI!',
          before: Object.fromEntries(moved.map(r => [r.id, start[r.id]])), after: snapshot(moved) };
      },
      ufo(actor, ranks) {
        const U = tuning.ufo, half = Math.ceil(count / 2);
        if (effectRng.unit() < U.mistake) {
          // Beams up its own caster by mistake and drops it near the front.
          const before = snapshot([actor]), rank = ranks[actor.id];
          jump(actor, rank > 2 ? landAhead(2, U.lead) : actor.distance + pct(U.leaderHop));
          impair(actor, 'lifted', U.selfLift);
          return { targetId: actor.id, outcome: 'mistake', label: 'ĐĨA BAY BẮT NHẦM... THẢ LÊN TỐP ĐẦU!', before, after: snapshot([actor]) };
        }
        const target = aim(actor) || ranked().find(r => r !== actor), before = snapshot([actor, target]), leading = target === ranked().find(r => r !== actor);
        const drop = duck => { const pool = ranked().filter(r => r !== duck).slice(half - 1), spot = pool[effectRng.integer(pool.length)];
          jump(duck, Math.min(duck.distance, spot.distance - pct(U.behind)), true); return impair(duck, 'lifted', U.lift); }; // an abduction, not a knock-back: exact even for a heavy duck
        const result = strike(actor, target, () => ({ outcome: (drop(target), 'hit'), label: leading ? 'ĐĨA BAY BẮT CÓC CON DẪN ĐẦU!' : 'ĐĨA BAY BẮT CÓC!' }), () => drop(actor));
        return { targetId: target.id, ...result, before, after: snapshot([actor, target]) };
      },
      pirate(actor, ranks) {
        // Broadside at the ducks right ahead (the leader fires back at the ones right behind it).
        const P = tuning.pirate, rank = ranks[actor.id], order = ranked();
        const targets = rank === 1 ? order.slice(1, 1 + P.shots) : order.slice(Math.max(0, rank - 1 - P.shots), rank - 1);
        const before = snapshot([actor, ...targets]), outcomes = {};
        let backfire = null;
        for (const t of targets) {
          const defense = defend(t, actor, true);
          if (defense?.outcome === 'reflected') {
            if (!backfire) { jump(actor, actor.distance - pct(P.knock)); backfire = impair(actor, 'spinning', P.spin); }
            reflect(t, actor, backfire); outcomes[t.id] = 'reflected';
          } else if (defense) outcomes[t.id] = defense.outcome;
          else { jump(t, t.distance - pct(P.knock)); impair(t, 'spinning', P.spin); outcomes[t.id] = 'hit'; }
        }
        const results = Object.values(outcomes);
        return { affectedIds: targets.map(r => r.id), outcomes, label: 'TÀU CƯỚP BIỂN NÃ ĐẠI BÁC!',
          outcome: results.includes('hit') ? 'hit' : results.includes('reflected') ? 'reflected' : results[0] ?? 'none', before, after: snapshot([actor, ...targets]) };
      },
      wheel(actor, ranks) {
        const W = tuning.wheel, roll = effectRng.unit(), rank = ranks[actor.id];
        if (roll < W.jackpot) {
          const before = snapshot([actor]);
          jump(actor, rank > 2 ? landAhead(2, W.lead) : rank === 2 ? atRank(1).distance + pct(W.lead) : actor.distance + pct(W.leaderHop));
          return { segment: 'jackpot', outcome: 'jackpot', label: 'VÒNG QUAY: TRÚNG ĐỘC ĐẮC!', before, after: snapshot([actor]) };
        }
        if (roll < W.jackpot + W.flip) {
          const order = ranked(), top = order[0], last = order[count - 1], before = snapshot([top, last]);
          const [a, b] = [top.distance, last.distance]; jump(top, b, true); jump(last, a, true);
          top.swapUntil = last.swapUntil = tick(now + 0.7) / HZ;
          return { segment: 'flip', outcome: 'swapped', affectedIds: [top.id, last.id], label: 'VÒNG QUAY: LỘN ĐẦU ĐUÔI!', before, after: snapshot([top, last]) };
        }
        if (roll < W.jackpot + W.flip + W.freeze) {
          const top = ranked().filter(r => r !== actor).slice(0, 3), outcomes = {};
          for (const r of top) outcomes[r.id] = shielded(r) ? 'protected' : impair(r, 'frozen', W.freezeTime);
          return { segment: 'freeze', outcome: 'frozen', affectedIds: top.map(r => r.id), protectedIds: top.filter(shielded).map(r => r.id), outcomes, label: 'VÒNG QUAY: ĐÓNG BĂNG TỐP ĐẦU!' };
        }
        return { segment: 'bust', outcome: 'bust', effect: impair(actor, 'capsized', W.bustStun), label: 'VÒNG QUAY: TRƯỢT! TỰ LẬT THUYỀN!' };
      },
      anchor(actor) {
        const A = tuning.anchor, [target] = topRivals(actor, 1, 'slow'), before = snapshot([actor, target]);
        const result = strike(actor, target, () => {
          const outcome = impair(target, 'slow', A.time, A.factor);
          if (outcome === 'hit') surge(actor, pct(A.pull), A.pullTime);
          return { outcome, label: outcome === 'hit' ? 'MỎ NEO MÓC CHẶT, KÉO LÊ!' : LABEL.immune };
        }, () => impair(actor, 'slow', A.time, A.factor), true);
        return { targetId: target.id, ...result, before, after: snapshot([actor, target]) };
      },
      volcano(actor) {
        // Lava rocks land on random ducks, the caster included: a lucky one is tossed ahead, the rest knocked back and spun.
        const V = tuning.volcano, hits = shuffled(racers, effectRng).slice(0, Math.min(V.rocks, count)), before = snapshot(hits), outcomes = {};
        for (const r of hits) {
          if (shielded(r)) { outcomes[r.id] = 'protected'; continue; }
          if ((V.selfUp && r === actor) || effectRng.unit() < V.upChance) { jump(r, r.distance + pct(V.push)); outcomes[r.id] = 'boost'; } // chaos-v4: its own rock tosses the caster ahead
          else { jump(r, r.distance - pct(V.knock)); outcomes[r.id] = impair(r, 'spinning', V.spin); }
        }
        return { affectedIds: hits.map(r => r.id), protectedIds: hits.filter(shielded).map(r => r.id), outcomes, outcome: 'erupted', label: 'NÚI LỬA PHUN TRÀO!', before, after: snapshot(hits) };
      },
      fireworks(actor) {
        // Four shells pick distinct ducks; the caster is half as likely to be under one.
        const F = tuning.fireworks, pool = [...racers], picked = [], outcomes = {};
        while (picked.length < Math.min(F.rockets, count)) { const r = weighted(pool, x => (x === actor ? 1 : 2), effectRng); picked.push(r); pool.splice(pool.indexOf(r), 1); }
        for (const r of picked) {
          const defense = r === actor ? null : defend(r, actor, false, false, true);
          outcomes[r.id] = defense ? defense.outcome : impair(r, 'capsized', F.stun);
        }
        return { affectedIds: picked.map(r => r.id), outcomes, outcome: 'hit', label: 'PHÁO HOA RỰC TRỜI!' };
      },
      // ---- the ten chaos-v4 skills ----
      pho(actor) {
        const P = tuning.pho, until = tick(now + P.eat) / HZ;
        actor.holdUntil = until; actor.speedUps.push({ from: until, until: tick(until + P.time) / HZ, extra: P.boost });
        return { outcome: 'eat', label: 'HÚP PHỞ XONG, NO BỤNG BƠI NHANH!' };
      },
      coffee(actor) {
        const C = tuning.coffee, until = tick(now + C.time) / HZ;
        actor.impairUntil = Math.min(actor.impairUntil, now); // wakes a stunned duck up at once
        actor.awakeUntil = until; actor.speedUps.push({ from: now, until, extra: C.boost });
        return { outcome: 'awake', label: 'CÀ PHÊ SỮA ĐÁ, TỈNH NHƯ SÁO!' };
      },
      cash(actor) {
        const C = tuning.cash, top = topRivals(actor, AIMS_V4.cash, 'greedy'), outcomes = {};
        for (const target of top) {
          const defense = defend(target, actor, true, false, true);
          if (defense?.outcome === 'reflected') { reflect(target, actor, impair(actor, 'greedy', C.time)); outcomes[target.id] = 'reflected'; }
          else outcomes[target.id] = defense ? defense.outcome : impair(target, 'greedy', C.time);
        }
        const results = Object.values(outcomes);
        return { affectedIds: top.map(r => r.id), outcomes, label: 'RẢI TIỀN, TỐP ĐẦU DỪNG LẠI NHẶT!',
          outcome: results.includes('hit') ? 'hit' : results.includes('reflected') ? 'reflected' : results[0] ?? 'none' };
      },
      net(actor) {
        const N = tuning.net, [target] = topRivals(actor, 1), before = snapshot([actor, target]);
        const result = strike(actor, target, () => {
          const outcome = impair(target, 'netted', N.time);
          if (outcome === 'hit') surge(actor, pct(N.pull), N.pullTime);
          return { outcome, label: outcome === 'hit' ? 'LƯỚI CHỤP GỌN!' : LABEL.immune };
        }, () => impair(actor, 'netted', N.time), true);
        return { targetId: target.id, ...result, before, after: snapshot([actor, target]) };
      },
      kite(actor) {
        const K = tuning.kite, until = tick(now + K.time) / HZ;
        actor.flyUntil = Math.max(actor.flyUntil, until); actor.speedUps.push({ from: now, until, extra: K.boost });
        return { outcome: 'fly', label: 'DIỀU GIÓ CẤT CÁNH!' };
      },
      cloud(actor) {
        const C = tuning.cloud, [target] = topRivals(actor, 1, 'slow'), until = tick(now + C.time) / HZ;
        const result = strike(actor, target, () => { rain(target, actor, until); return { outcome: 'hit', label: 'MÂY ĐEN BÁM ĐẦU!' }; },
          () => { rain(actor, target, until); return 'hit'; });
        return { targetId: target.id, ...result };
      },
      hourglass(actor, ranks) {
        const H = tuning.hourglass, order = ranked(), rank = ranks[actor.id], outcomes = {};
        const hit = rank === 1 ? order.slice(1, 1 + H.behind) : order.slice(0, rank - 1);
        for (const r of hit) outcomes[r.id] = shielded(r) ? 'protected' : impair(r, 'frozen', H.time);
        return { affectedIds: hit.map(r => r.id), protectedIds: hit.filter(shielded).map(r => r.id), outcomes,
          outcome: Object.values(outcomes).includes('hit') ? 'frozen' : 'none', label: 'ĐỒNG HỒ CÁT: THỜI GIAN NGỪNG TRÔI!' };
      },
      loudspeaker(actor) {
        const L = tuning.loudspeaker, gap = r => Math.abs(r.distance - actor.distance);
        const near = racers.filter(r => r !== actor).sort((a, b) => gap(a) - gap(b) || a.id - b.id), inRange = near.filter(r => gap(r) <= pct(L.range));
        const targets = inRange.length >= L.min ? inRange : near.slice(0, L.min), outcomes = {};
        for (const r of targets) outcomes[r.id] = shielded(r) ? 'protected' : impair(r, 'startled', L.time);
        return { affectedIds: targets.map(r => r.id), protectedIds: targets.filter(shielded).map(r => r.id), outcomes,
          outcome: Object.values(outcomes).includes('hit') ? 'startled' : 'none', label: 'LOA PHƯỜNG LÀM CẢ ĐÁM GIẬT MÌNH!' };
      },
      portal(actor, ranks) {
        const P = tuning.portal, rank = ranks[actor.id], before = snapshot([actor]), to = 1 + effectRng.integer(rank);
        if (rank === 1) jump(actor, actor.distance + pct(P.leaderHop));
        else if (to < rank) jump(actor, landAhead(to, P.lead));
        return { outcome: 'teleport', rank: to, label: rank === 1 || to < rank ? `CỔNG KHÔNG GIAN: TRỒI RA HẠNG ${to}!` : 'CỔNG KHÔNG GIAN… TRỒI RA TẠI CHỖ!',
          before, after: snapshot([actor]) };
      },
      xeom(actor, ranks) {
        const X = tuning.xeom, rank = ranks[actor.id], before = snapshot([actor]), pass = Math.min(X.pass, rank - 1);
        jump(actor, pass ? landAhead(rank - pass, X.lead) : actor.distance + pct(X.leaderHop));
        return { outcome: 'ride', label: pass ? `XE ÔM CHỞ VƯỢT ${pass} CON!` : 'XE ÔM CHỞ VỌT LÊN!', before, after: snapshot([actor]) };
      },
      // ---- chaos-v9 ----
      traps(actor) {
        const [target] = topRivals(actor, 1);
        const result = strike(actor, target, () => { layTraps(target, actor); return { outcome: 'hit', label: 'BẪY LIÊN HOÀN CHẶN ĐƯỜNG!' }; },
          () => { layTraps(actor, actor); return 'hit'; });
        return { targetId: target.id, ...result };
      },
      riddle(actor) {
        // Never a duck answering already, or whose own quiz opens before this one would be over.
        const RD = tuning.riddle, busy = r => quizzing(r.id) || quizzes.some(q => q.duck === r.id && now >= q.at - RD.time - .5 - 1e-9 && now <= q.at + QZ.time + .5);
        const late = now + RD.time + .5 > calmFrom; // it would settle in the calm finish, where nothing knocks a duck back
        const target = late ? null : aimedFirst(actor, ranked().filter(r => r !== actor), count).find(r => !busy(r));
        if (!target) { const before = snapshot([actor]); surge(actor, pct(tuning.pickpocket.purse), 1); return { outcome: 'none', label: 'CẢ SÔNG ĐANG BẬN GIẢI ĐỐ!', before, after: snapshot([actor]) }; }
        const defense = defend(target, actor, true, true);
        if (defense?.outcome === 'blocked') return { targetId: target.id, outcome: 'blocked', guard: defense.guard, label: LABEL.blocked(defense.guard) };
        const reflected = defense?.outcome === 'reflected', solver = reflected ? actor : target;
        if (reflected) reflect(target, actor, 'riddle');
        if (reflected && busy(actor)) return { targetId: target.id, outcome: 'reflected', label: LABEL.reflected }; // the thrower is answering already: it fizzles
        riddles.push({ duck: solver.id, by: reflected ? target.id : actor.id, at: now, pick: effectRng.integer(1 << 30), right: effectRng.integer(3),
          luck: effectRng.unit() < RD.luck, penalty: QUIZ_PENALTIES[effectRng.integer(3)], done: false });
        return { targetId: target.id, solverId: solver.id, outcome: reflected ? 'reflected' : 'riddle', label: reflected ? LABEL.reflected : 'ĐỐ MẸO: 4 GIÂY ĐỂ TRẢ LỜI!' };
      },
      camera(actor) {
        const until = tick(now + tuning.camera.time) / HZ;
        cameras.push({ owner: actor, until });
        return { outcome: 'camera', until, label: 'CAMERA PHẠT NGUỘI ĐÃ BẬT!' };
      },
      pickpocket(actor, ranks) {
        // The aimed rival, else the nearest duck above, else the nearest below, that still holds an active skill.
        const order = ranked(), rank = ranks[actor.id], above = order.slice(0, rank - 1).reverse(), below = order.slice(rank);
        const holds = r => r !== actor && !r.skillUsed && !r.stolen && !PASSIVE.has(r.skill.id) && r.skill.id !== 'pickpocket';
        const victim = aimedFirst(actor, [...above, ...below], count).find(holds);
        if (!victim) { const before = snapshot([actor]); surge(actor, pct(tuning.pickpocket.purse), 1); return { outcome: 'purse', label: 'MÓC VÍ, LƯỚT LÊN!', before, after: snapshot([actor]) }; }
        victim.stolen = true; victim.skillUsed = true;
        const skill = victim.skill, effect = skillEffects[skill.id](actor, ranksNow());
        return { ...effect, victimId: victim.id, stolen: skill.id, stolenName: skill.name, stolenIcon: skill.icon, label: `MÓC TÚI ${skill.name.toUpperCase()}: ${effect.label}` };
      },
      toll(actor) {
        const until = tick(now + tuning.toll.time) / HZ;
        tolls.push({ owner: actor, at: actor.distance, until, behind: new Set(racers.filter(r => r !== actor && r.distance < actor.distance).map(r => r.id)) });
        return { outcome: 'toll', until, tollAt: actor.distance, label: 'TRẠM BOT MỌC GIỮA SÔNG!' };
      },
      upside(actor, ranks) {
        const U = tuning.upside, until = tick(now + U.time) / HZ, outcomes = {}, protectedIds = [];
        for (const r of racers) {
          const extra = -U.slow + (U.fast + U.slow) * (count > 1 ? (ranks[r.id] - 1) / (count - 1) : 1);
          if (extra >= 0) { if (extra > 0) r.speedUps.push({ from: now, until, extra }); outcomes[r.id] = 'faster'; }
          else if (r !== actor && shielded(r)) { outcomes[r.id] = 'protected'; protectedIds.push(r.id); }
          else if (now < r.awakeUntil || r.trait?.id === 'shell') outcomes[r.id] = 'immune';
          else { r.slowMods.push({ from: now, until, factor: 1 + extra }); outcomes[r.id] = 'slower'; }
        }
        return { affectedIds: racers.filter(r => r !== actor).map(r => r.id), protectedIds, outcomes, until, outcome: 'upside', label: 'THẾ GIỚI ĐẢO NGƯỢC: CON CHÓT BƠI NHANH NHẤT!' };
      },
      buoy(actor) {
        if (actor.guard === 'buoy') actor.guard = null;
        return { outcome: 'fallback', label: rules.epic ? 'PHAO NẢY TƯNG TƯNG!' : 'PHAO BƠM HƠI BẬT LÊN!', ...(rules.epic ? bounce(actor, tuning.buoyV3.fallbackPass) : bounce(actor)) };
      }
    };
    function applySkill(actor) {
      if (actor.skillUsed && PASSIVE.has(actor.skill.id)) return; // a passive skill already reacted earlier (active ones may fire twice on a "double" day)
      if (actor.stolen || actor.confiscated) return; // chaos-v9: a pickpocket took it before it fired, or a speed camera did
      const camera = PASSIVE.has(actor.skill.id) ? null : cameras.find(c => now < c.until - 1e-9 && c.owner !== actor);
      if (camera) { confiscate(actor, camera); return; }
      const ranks = ranksNow();
      const effect = skillEffects[actor.skill.id](actor, ranks);
      actor.skillUsed = true;
      // chaos-v3: a buoy that kept its duck out of an area effect is spent (it only ever stops one hit).
      if (rules.epic) for (const id of effect.protectedIds || []) {
        const r = racers[id];
        if (r.guard !== 'buoy') continue;
        r.guard = null; r.skillUsed = true;
        reactions.push({ type: 'skill', actorId: r.id, skill: 'buoy', icon: '🛟', targetId: actor.id, outcome: 'blocked', label: 'PHAO ĐỠ ĐÒN RỒI XẸP!', activation: true,
          ranksBefore: ranksNow(), before: snapshot([r]), after: snapshot([r]) });
      }
      if (actor.trait?.id === 'charger') actor.chargeUntil = tick(now + tuning.trait.chargeTime) / HZ;
      // Race room: an aim that reached past the leading rivals marks the event, and the label stops naming the leaders.
      const struck = effect.affectedIds ?? (Number.isInteger(effect.targetId) ? [effect.targetId] : []);
      const behind = id => ranks[id] - (ranks[actor.id] < ranks[id] ? 1 : 0) > struck.length;
      const aimed = aims(actor).length > 0 && struck.some(id => id !== actor.id && behind(id))
        ? { aimed: true, label: effect.label.replace(/ (TỐP ĐẦU|HAI CON DẪN ĐẦU|CON DẪN ĐẦU)!$/, '!') } : {};
      emit({ type: 'skill', actorId: actor.id, skill: actor.skill.id, icon: actor.skill.icon, ranksBefore: ranks, activation: true, scheduled: true, ...effect, ...aimed });
      flush();
      // chaos-v21 🔋: right after its own skill, the duck passes rechargePass.
      if (actor.trait?.id === 'recharge' && canFire(actor)) { const at = ranksNow(), before = snapshot([actor]); emitPassive(actor, passBy(actor, P.rechargePass), `SẠC ĐẦY, VƯỢT ${P.rechargePass}!`, at, before); }
    }
    // Each hazard picks its victim; harmful ones return `harm`, helpful ones `surge`.
    const HZD = tuning.hazard;
    const randomDuck = () => atRank(1 + hazardRng.integer(count));
    // A back-half duck for a helpful river event; chaos-v3 weights lucky ducks up (equal weights: the same draw).
    const helpedDuck = () => { const half = Math.ceil(count / 2), back = ranked().slice(half);
      return rules.traits ? weighted(back, r => 1 + r.luck * tuning.luck.help + (r.trait?.id === 'surfer' ? tuning.trait.surferHelp : 0), hazardRng) : back[hazardRng.integer(back.length)]; };
    const hazardEffects = {
      rock() {
        const [victim] = topRivals(null, 1);
        return { victim, label: !rules.finaleChance && now >= duration - HZD.rockLateWindow ? 'VẤP ĐÁ SÁT ĐÍCH!' : 'VẤP ĐÁ!', harm: () => impair(victim, 'capsized', HZD.rockStun), soft: true };
      },
      croc() {
        const victim = randomDuck();
        return { victim, label: 'CÁ SẤU ĐỚP, KÉO LÙI!', harm: () => { jump(victim, victim.distance - pct(HZD.crocPull)); return 'hit'; } };
      },
      wind: () => ({ victim: atRank(count), label: 'GIÓ THUẬN ĐẨY LÊN!', surge: pct(HZD.windPush) }),
      whirlpool() {
        const victim = randomDuck();
        return { victim, label: 'XOÁY NƯỚC QUAY TRÒN!', harm: () => impair(victim, 'spinning', HZD.whirlStun), soft: true };
      },
      hippo() {
        const victim = atRank(1 + hazardRng.integer(Math.ceil(count / 2)));
        const plan = { victim, label: 'HÀ MÃ TRỒI LÊN, HẤT VĂNG!', harm: () => { jump(victim, victim.distance - pct(HZD.hippoKnock)); plan.effect = impair(victim, 'capsized', HZD.hippoStun); return 'hit'; } };
        return plan;
      },
      log() {
        const [victim] = topRivals(null, 1, 'slow');
        return { victim, label: 'KHÚC GỖ CHẮN ĐƯỜNG!', harm: () => impair(victim, 'slow', HZD.logTime, HZD.logSlow), soft: true };
      },
      frog() {
        return { victim: helpedDuck(), label: 'ẾCH CÕNG NHẢY CÓC!', hop: pct(HZD.frogHop) };
      },
      dolphin() {
        return { victim: helpedDuck(), label: 'CÁ HEO CÕNG LÊN!', surge: pct(HZD.dolphinPush) };
      }
    };
    // Finale: unblockable; the leader falls behind 2nd place and stays capsized to the end (chaos-v6: for `finale.stun` s,
    // then swims on, untouchable to the line).
    function applyFinale(hazard) {
      const ranks = ranksNow(), victim = atRank(1), before = snapshot([victim]);
      // chaos-v6: a leader that far ahead (`reach` × the seconds left, about where the others will finish) may already be
      // at the line: no rock then, it wins clean.
      if (tuning.finale && victim.distance - atRank(2).distance > (duration - now) * tuning.finale.reach) return;
      jump(victim, Math.min(victim.distance, atRank(2).distance - pct(HZD.finaleKnock)), true);
      Object.assign(victim, { impairKind: 'capsized', impairFactor: 0, impairUntil: tuning.finale ? tick(now + tuning.finale.stun) / HZ : duration + 1, immuneUntil: duration + 1 });
      // Nobody may drift back past the fallen leader after this: end any backwards swimming.
      for (const r of racers) if (r !== victim && r.impairKind === 'reversed' && now < r.impairUntil) r.impairUntil = now;
      bombs.length = 0; // a late bomb would knock 2nd back past the fallen leader
      emit({ type: 'hazard', hazard: hazard.id, actorId: victim.id, icon: hazard.icon, label: 'VẤP ĐÁ SÁT ĐÍCH!', ranksBefore: ranks, scheduled: true, finale: true, outcome: 'hit', before, after: snapshot([victim]) });
    }
    function applyHazard(hazard) {
      const ranks = ranksNow(), plan = hazardEffects[hazard.id](), victim = plan.victim, before = snapshot([victim]);
      let result;
      const ride = victim.trait?.id === 'surfer' ? tuning.trait.surfer : 1;
      if (plan.surge) {
        surge(victim, plan.surge * ride, HZD.surgeTime);
        result = { outcome: 'boost', surge: plan.surge * ride };
      } else if (plan.hop) {
        jump(victim, victim.distance + plan.hop * ride);
        result = { outcome: 'boost', hop: plan.hop * ride };
      } else {
        const defense = defend(victim, null, false, false, !!plan.soft);
        if (defense) result = { outcome: 'blocked', guard: defense.guard, label: LABEL.blocked(defense.guard) };
        else result = plan.harm() === 'hit' ? { outcome: 'hit' } : { outcome: 'immune', label: LABEL.immune };
      }
      emit({ type: 'hazard', hazard: hazard.id, actorId: victim.id, icon: hazard.icon, label: plan.label, ranksBefore: ranks, scheduled: true, before, after: snapshot([victim]), ...result,
        ...(plan.effect ? { effect: plan.effect } : {}) });
      flush();
    }
    function runeEffect(actor, item) {
      const U = tuning.rune;
      if (item.rune.id === 'bubble') {
        if (actor.guard !== 'buoy') actor.guard = 'bubble';
        return { outcome: 'shield', label: 'Nhặt bong bóng bảo vệ' };
      }
      if (item.rune.id === 'speed' || item.good) {
        actor.runeUntil = Math.max(actor.runeUntil, tick(now + U.time * (actor.trait?.id === 'runner' ? tuning.trait.runeTime : 1)) / HZ);
        return { outcome: 'boost', label: 'Nhặt rune tăng tốc 40%' };
      }
      const defense = defend(actor, null, false, false, true);
      if (defense) return { outcome: 'blocked', guard: defense.guard, label: `Hộp hên xui: ${LABEL.blocked(defense.guard)}` };
      const outcome = impair(actor, 'slow', U.time, U.slow);
      return { outcome, label: outcome === 'hit' ? 'Hộp hên xui: trúng xỉn!' : `Hộp hên xui: ${LABEL.immune}` };
    }
    function applyRune(item) {
      const actor = racers[item.actorId];
      if (item.kind === 'rune-spawn') {
        emit({ type: 'rune-spawn', actorId: actor.id, runeId: item.runeId, rune: item.rune.id, icon: item.rune.icon, label: `${item.rune.name} xuất hiện`, pickupTime: item.pickupTick / HZ });
        return;
      }
      emit({ type: 'rune-pickup', actorId: actor.id, runeId: item.runeId, rune: item.rune.id, icon: item.rune.icon, ...runeEffect(actor, item) });
      flush();
    }
    // The bomb always sits on the current leader; when the fuse runs out it blows up there.
    function tickBombs() {
      for (const bomb of [...bombs]) {
        bomb.holder = ranked()[0];
        if (now < bomb.until) continue;
        bombs.splice(bombs.indexOf(bomb), 1);
        const B = tuning.bomb, victim = bomb.holder, ranks = ranksNow(), before = snapshot([victim]);
        const defense = defend(victim, victim === bomb.owner ? null : bomb.owner, false);
        let result;
        if (defense) result = { outcome: 'blocked', guard: defense.guard, label: LABEL.blocked(defense.guard) };
        else { jump(victim, victim.distance - pct(B.knock)); result = { outcome: 'hit', effect: impair(victim, 'capsized', B.stun), label: 'BOM NỔ TUNG!' }; }
        emit({ type: 'skill', skill: 'bomb', icon: '💥', actorId: bomb.owner.id, targetId: victim.id, ranksBefore: ranks, before, after: snapshot([victim]), ...result });
        flush();
      }
    }
    // chaos-v4 rain cloud: slows its duck (not a stun, so the closing bolt still lands), then strikes when it ends.
    function rain(duck, owner, until) {
      duck.cloudUntil = until;
      if (duck.trait?.id !== 'shell' && now >= duck.awakeUntil) duck.slowMods.push({ from: now, until, factor: 1 - tuning.cloud.slow }); // coffee: never slowed
      timers.push({ at: until, run: () => {
        const ranks = ranksNow(), before = snapshot([duck]), defense = defend(duck, owner === duck ? null : owner, false, false, true);
        const outcome = defense ? defense.outcome : impair(duck, 'capsized', tuning.cloud.stun) === 'hit' ? 'struck' : 'immune';
        emit({ type: 'skill', skill: 'cloud', icon: '⚡', actorId: owner.id, targetId: duck.id, outcome, label: outcome === 'struck' ? 'SÉT TỪ MÂY ĐEN!' : 'MÂY ĐEN TAN!',
          ranksBefore: ranks, before, after: snapshot([duck]) });
        flush();
      } });
    }
    // chaos-v4 obstacles: the key a duck's owner pressed for the obstacle it meets now (the latest one pressed from
    // O.window to O.lead s before), then whether it gets past.
    function pressFor(id) {
      let press = null;
      for (const p of dealt.dodges?.[id] || []) if (p[0] >= now - O.window - 1e-9 && p[0] <= now - O.lead + 1e-9 && (!press || p[0] >= press[0])) press = p;
      return press;
    }
    function crossObstacle(racer, index) {
      const line = lines[index], kind = line.kinds[racer.id], press = pressFor(racer.id), ranks = ranksNow();
      let outcome = now < racer.flyUntil || now < racer.ghostUntil ? 'over' : now < racer.giantUntil ? 'smashed'
        : press?.[1] === kind.key ? 'dodged' : !press && !dealt.pilots?.[racer.id] && line.luck[racer.id] ? 'lucky' : null;
      const gust = !outcome && racer.trait?.id === 'charm' && canFire(racer) && hurtable(racer); // chaos-v21 🍀
      if (gust) outcome = 'lucky';
      if (outcome === 'dodged' || outcome === 'lucky') { racer.dodgeUntil = tick(now + O.hop) / HZ; racer.dodgeKey = kind.key; }
      outcome ??= impair(racer, hitBy(kind.key), O.stun) === 'hit' ? 'hit' : 'immune';
      emit({ type: 'obstacle', actorId: racer.id, obstacle: kind.id, icon: kind.icon, key: kind.key, line: index, outcome, pressed: press ? press[1] : null,
        label: OBSTACLE_LABEL[outcome], ranksBefore: ranks });
      lanePassive(racer, outcome, gust);
    }
    // chaos-v21, after a lane thing: 🍀's gust, or 🎯 on the owner's first real dodge.
    function lanePassive(racer, outcome, gust) {
      if (gust) { emit(charmGust(racer)); return; }
      if (outcome !== 'dodged' || racer.trait?.id !== 'dodger' || !canFire(racer)) return;
      const ranks = ranksNow(), before = snapshot([racer]);
      emitPassive(racer, passBy(racer, P.dodgerPass), `NÉ THẦN, VƯỢT ${P.dodgerPass}!`, ranks, before);
    }
    // chaos-v5: a duck meets the next thing in its own lane; a rune is grabbed with the right key (or luck), else it floats by.
    function crossLane(racer, index) {
      const item = items[index], kind = item.kind, press = pressFor(racer.id), ranks = ranksNow(), lucky = !press && !dealt.pilots?.[racer.id] && item.luck;
      let outcome, gust = false;
      if (kind.rune) {
        outcome = press?.[1] === kind.key ? 'grabbed' : lucky ? 'lucky' : 'missed';
        if (outcome !== 'missed') { racer.dodgeUntil = tick(now + O.hop) / HZ; racer.dodgeKey = kind.key; runeEffect(racer, { rune: { id: kind.rune }, good: true }); }
      } else {
        outcome = now < racer.flyUntil || now < racer.ghostUntil ? 'over' : now < racer.giantUntil ? 'smashed' : press?.[1] === kind.key ? 'dodged' : lucky ? 'lucky' : null;
        if (!outcome && racer.charms > 0) { racer.charms--; outcome = 'lucky'; } // chaos-v16 🍀
        if (!outcome && racer.trait?.id === 'charm' && canFire(racer) && (!rules.passiveFix || !pads && (item.trap !== undefined || hurtable(racer)))) { outcome = 'lucky'; gust = true; } // chaos-v21 🍀
        if (outcome) { if (outcome === 'dodged' || outcome === 'lucky') { racer.dodgeUntil = tick(now + O.hop) / HZ; racer.dodgeKey = kind.key; } }
        else if (pads) { surge(racer, pct(O.boost), O.boostTime); outcome = 'boosted'; } // chaos-v13: a trap too
        else if (item.trap !== undefined) { jump(racer, racer.distance - pct(tuning.traps.knock)); impair(racer, 'spinning', tuning.traps.spin); outcome = 'hit'; }
        else outcome = impair(racer, hitBy(kind.key), O.stun) === 'hit' ? 'hit' : 'immune';
      }
      emit({ type: 'obstacle', ...(kind.rune ? { rune: kind.rune } : {}), ...(item.trap !== undefined ? { trap: item.trap } : {}), actorId: racer.id, obstacle: kind.id, icon: kind.icon, key: kind.key, line: index, outcome,
        pressed: press ? press[1] : null, label: OBSTACLE_LABEL[kind.rune && outcome === 'lucky' ? 'luckyRune' : outcome], ranksBefore: ranks });
      if (!kind.rune) lanePassive(racer, outcome, gust);
    }
    // chaos-v8: when its time is up, a quiz counts the answer given in time (else luck, for a duck nobody steers).
    // A quiz's (or riddle's) punishment from the sky: lightning, a rain cloud or a wave.
    // chaos-v14 kì ngộ "đố hiểm": a game's punishment (and reward) counts `quizScale` times (k).
    function skyPunish(racer, penalty, k = 1) {
      if (penalty === 'lightning') return impair(racer, 'capsized', QZ.stun * k);
      if (penalty === 'cloud') { const effect = now < racer.awakeUntil ? 'immune' : 'hit'; if (effect === 'hit') racer.slowMods.push({ from: now, until: tick(now + QZ.slowTime * k) / HZ, factor: 1 - QZ.slow }); return effect; }
      jump(racer, racer.distance - pct(QZ.knock * k)); return impair(racer, 'spinning', QZ.spin);
    }
    // chaos-v9: a riddle counts the earliest answer given while it was open. Right (or lucky, for a duck nobody steers): it
    // backfires on whoever threw it. Wrong or too late: the sky punishes the duck that had to answer.
    function settleRiddle(q) {
      const solver = racers[q.duck], thrower = racers[q.by], ranks = ranksNow(), T = tuning.riddle.time;
      const answer = (dealt?.riddles?.[q.duck] || []).filter(a => a[0] >= q.at - 1e-9 && a[0] <= q.at + T + 1e-9).sort((a, b) => a[0] - b[0])[0] || null;
      const outcome = answer ? (answer[1] === q.right ? 'right' : 'wrong') : !dealt?.pilots?.[q.duck] && q.luck ? 'lucky' : 'late';
      const good = outcome === 'right' || outcome === 'lucky', victim = good ? thrower : solver, before = snapshot([victim]);
      const effect = skyPunish(victim, q.penalty);
      emit({ type: 'riddle', actorId: q.duck, byId: q.by, victimId: victim.id, outcome, penalty: q.penalty, effect, choice: answer ? answer[1] : null, right: q.right,
        icon: good ? '🔁' : QUIZ_ICON[q.penalty], label: good ? `${QUIZ_LABEL[outcome]} ĐÒN DỘI NGƯỢC!` : QUIZ_LABEL[q.penalty], ranksBefore: ranks, before, after: snapshot([victim]) });
      flush();
    }
    // The play that counts in a slot: the answer given while it was open (chaos-v12: the earliest of the duck's plays then).
    const playOf = q => (rules.duel ? (dealt.plays?.[q.duck] || []).filter(a => a[0] >= q.at - 1e-9 && a[0] <= q.at + QZ.time + 1e-9).sort((a, b) => a[0] - b[0])[0]
      : (a => (a && a[0] >= q.at - 1e-9 && a[0] <= q.at + QZ.time + 1e-9 ? a : null))(dealt.answers?.[q.duck])) || null;
    // chaos-v11: a mini game (any but the quiz) counts the grade its player's page sent instead of a choice.
    function settleQuiz(q) {
      if (q.vs !== undefined) { settleDuel(q, quizzes.find(x => x.duel === q.duel && x.duck === q.vs)); return; }
      const racer = racers[q.duck], ranks = ranksNow(), before = snapshot([racer]), game = q.game && q.game !== 'quiz', answer = playOf(q);
      const outcome = answer ? (game ? GAME_GRADES[answer[1]] : answer[1] === q.right ? 'right' : 'wrong') : !dealt.pilots?.[q.duck] && q.luck ? (game ? 'pass' : 'lucky') : 'late';
      const good = ['right', 'lucky', 'pass', 'excellent'].includes(outcome), penalty = good ? null : q.penalty;
      let effect = null;
      if (good) racer.runeUntil = Math.max(racer.runeUntil, tick(now + tuning.rune.time * (outcome === 'excellent' ? QZ.excellent : 1) * QK) / HZ);
      else effect = skyPunish(racer, penalty, QK);
      emit({ type: 'quiz', ...(q.game ? { game: q.game } : {}), actorId: q.duck, outcome, penalty, effect, choice: answer ? answer[1] : null, right: q.right, icon: QUIZ_ICON[penalty || outcome],
        label: QUIZ_LABEL[penalty || outcome], ranksBefore: ranks, before, after: snapshot([racer]) });
      flush();
    }
    // chaos-v12: a duel settles both sides at once. A side's measure: grade (a right quiz answer 2, a wrong one 0; no play
    // -1), then score, then the earlier play. The better side wins only with a pass or better; a dead heat goes to the duck
    // behind. The winner steals ground from the loser; with no winner the sky punishes both.
    function settleDuel(qa, qb) {
      qb.done = true;
      const ranks = ranksNow(), game = qa.game && qa.game !== 'quiz', D = tuning.duel, sides = [qa, qb].map(q => racers[q.duck]);
      const measure = q => { const p = playOf(q); return p ? { play: p, grade: game ? p[1] : p[1] === q.right ? 2 : 0, score: game ? p[2] : 0, time: p[0] } : { play: null, grade: -1, score: 0, time: Infinity }; };
      const [A, B] = [measure(qa), measure(qb)], cmp = A.grade - B.grade || A.score - B.score || B.time - A.time || ranks[qa.duck] - ranks[qb.duck];
      const best = cmp > 0 ? 0 : 1, winner = [A, B][best].grade >= 1 ? sides[best] : null, loser = winner ? sides[1 - best] : null, before = snapshot(sides);
      let effects = null;
      if (winner) { jump(winner, winner.distance + pct(D.steal * QK), true); jump(loser, loser.distance - pct(D.steal * QK)); impair(loser, 'startled', D.stun); }
      else effects = [skyPunish(sides[0], qa.penalty, QK), skyPunish(sides[1], qb.penalty, QK)];
      emit({ type: 'duel', actorId: winner ? winner.id : qa.duck, targetId: winner ? loser.id : qb.duck, ids: [qa.duck, qb.duck], duel: qa.duel, game: qa.game, outcome: winner ? 'won' : 'missed',
        grades: [A.grade, B.grade], choices: game ? null : [A.play?.[1] ?? null, B.play?.[1] ?? null], right: qa.right, ...(effects ? { penalties: [qa.penalty, qb.penalty], effects } : {}),
        icon: winner ? '⚔️' : '💀', label: winner ? 'THẮNG ĐẤU TRƯỜNG, CƯỚP ĐÀ!' : 'ĐẤU TRƯỜNG: CẢ HAI CÙNG ĂN PHẠT!', ranksBefore: ranks, before, after: snapshot(sides) });
      flush();
    }
    function apply(item) {
      if (item.kind === 'skill') applySkill(racers[item.actorId]);
      else if (item.kind === 'hazard') (item.finale ? applyFinale : applyHazard)(item.hazard);
      else applyRune(item);
    }

    function record(step) {
      const time = step / HZ;
      for (const r of racers) {
        const index = step * count + r.id;
        const impaired = time < r.impairUntil;
        const boosting = time < r.rocketUntil || time < r.runeUntil || r.surges.some(s => time >= (s.from || 0) && time < s.until) || time < r.giantUntil
          || (r.boost && time >= r.boost.start && time < r.boost.end) || r.speedUps.some(b => time >= b.from && time < b.until);
        const raining = r.slowMods.some(m => time >= m.from && time < m.until);
        distances[index] = r.distance;
        flags[index] = (boosting ? 1 : 0) | ((impaired && r.impairKind === 'slow') || raining ? 2 : 0) | (r.guard ? 4 : 0)
          | (time < r.swapUntil ? 8 : 0) | (r.skillUsed ? 16 : 0) | (impaired && r.impairKind === 'capsized' ? 32 : 0)
          | (impaired && r.impairKind === 'spinning' ? 64 : 0) | (time < r.flyUntil ? 128 : 0)
          | (impaired && r.impairKind === 'reversed' ? 256 : 0) | (impaired && r.impairKind === 'frozen' ? 512 : 0)
          | (time < r.ghostUntil ? 1024 : 0) | (impaired && r.impairKind === 'lifted' ? 2048 : 0) | (time < r.awayUntil ? 4096 : 0);
        if (marks) marks[index] = (impaired && r.impairKind === 'asleep' || time < r.napUntil ? 1 : 0) | (impaired && r.impairKind === 'hex' ? 2 : 0)
          | (time < r.giantUntil ? 4 : 0) | (bombs.some(b => b.holder === r) ? 8 : 0) | (r.mirror ? 16 : 0) | (impaired && r.impairKind === 'grabbed' ? 32 : 0)
          | (time < r.holdUntil ? 64 : 0) | (time < r.dodgeUntil ? DODGE_MARK[r.dodgeKey] : 0) | (time < r.cloudUntil ? 512 : 0) | (time < r.awakeUntil ? 1024 : 0)
          | (impaired && r.impairKind === 'greedy' ? 2048 : 0) | (impaired && r.impairKind === 'netted' ? 4096 : 0) | (impaired && r.impairKind === 'startled' ? 8192 : 0);
      }
    }
    // Trait speed bonus (chaos-v3); `behind` holds the ids in the back half this tick.
    let behind = null, leaderId = -1, drafting = null;
    const needOrder = racers.some(r => r.trait?.id === 'catchup' || r.trait?.id === 'leader'), drafters = racers.filter(r => r.trait?.id === 'draft');
    // chaos-v14 kì ngộ: "carp" speeds up the lineup's fast lanes; "gió lùa" any duck close behind another (`windy`, this tick).
    const fastLanes = R.carp ? new Set(dealt.fast || []) : null;
    let windy = null;
    function traitBoost(racer, start) {
      const T = tuning.trait;
      switch (racer.trait?.id) {
        case 'steady': return T.steady;
        case 'early': return start < duration * T.earlyUntil ? T.early : 0;
        case 'late': return start >= duration * T.lateFrom ? T.late : 0;
        case 'catchup': return behind?.has(racer.id) ? T.catchup : 0;
        case 'leader': return leaderId === racer.id ? T.leader : 0;
        case 'draft': return drafting?.has(racer.id) ? T.draft : 0;
        case 'sleepy': return start < duration / 3 ? -T.sleepySlow : start >= duration * 2 / 3 ? T.sleepyFast : 0;
        case 'gambler': { const w = Math.floor(start / T.gambleEvery); return start - w * T.gambleEvery < T.gambleTime ? (racer.coins[w] ? T.gambleUp : -T.gambleDown) : 0; }
        case 'charger': return start < racer.chargeUntil ? T.charge : 0;
        default: return 0;
      }
    }
    function move(racer, start, end, segment) {
      const base = racer.speeds[segment];
      let extra = (start < racer.rocketUntil ? tuning.rocket.boost : 0) + (start < racer.runeUntil ? tuning.rune.boost : 0)
        + (racer.trait ? traitBoost(racer, start) + (start < racer.giantUntil ? tuning.giant.boost : 0) + racer.luck * tuning.luck.speed : 0);
      for (const b of racer.speedUps) if (start >= b.from && start < b.until) extra += b.extra;
      if (fastLanes?.has(racer.id)) extra += R.carp;
      if (windy?.has(racer.id)) extra += R.wind.boost;
      if (sides) { const w = sides[thuy.has(racer.id) ? 0 : 1]; if (start >= w.from && start < w.to) extra += R.sides.boost; }
      const pulse = pulseIntegral(racer.boost, end) - pulseIntegral(racer.boost, start);
      let movement = base / HZ * (1 + extra) + pulse;
      for (const s of racer.surges) if (start >= (s.from || 0) && start < s.until) movement += s.rate / HZ;
      if (start < racer.impairUntil) movement *= racer.impairFactor;
      if (start < racer.holdUntil || start < racer.awayUntil || start < racer.napUntil) movement = 0;
      for (const m of racer.slowMods) if (start >= m.from && start < m.until) movement *= m.factor;
      racer.distance = Math.max(0, racer.distance + movement); // reversed ducks swim backwards
      racer.baseDistance += base / HZ;
    }

    let cursor = 0;
    record(0);
    for (let step = 1; step <= steps; step++) {
      const start = (step - 1) / HZ, end = step / HZ;
      const segment = Math.min(segmentCount - 1, Math.floor((start + end) / 2 / segmentLength));
      if (needOrder) { const order = ranked(); behind = new Set(order.slice(Math.ceil(count / 2)).map(r => r.id)); leaderId = order[0].id; }
      if (drafters.length) { const gap = pct(tuning.trait.draftGap); drafting = new Set(drafters.filter(d => racers.some(o => o !== d && o.distance > d.distance && o.distance - d.distance <= gap)).map(d => d.id)); }
      // ponytail: O(n²) per tick, fine for a room's handful of ducks; sort by distance if 100-duck races ever matter.
      if (R.wind) { const gap = pct(R.wind.gap); windy = new Set(racers.filter(d => racers.some(o => o !== d && o.distance > d.distance && o.distance - d.distance <= gap)).map(d => d.id)); }
      for (const racer of racers) move(racer, start, end, segment);
      currentStep = step; now = end;
      for (const trap of [...traps]) if (trap.victim.distance >= trap.at) { traps.splice(traps.indexOf(trap), 1); slip(trap); }
      if (bombs.length) tickBombs();
      if (tolls.length) tickTolls();
      for (const timer of [...timers]) if (now >= timer.at - 1e-9) { timers.splice(timers.indexOf(timer), 1); timer.run(); }
      if (ogre) { tickOgre(segment); ogreTrack[step] = hero === null && ogre.d !== null ? ogre.d : NaN; }
      for (const r of racers) lines.forEach((line, i) => { if (!line.met[r.id] && r.distance >= line.at) { line.met[r.id] = true; crossObstacle(r, i); } });
      // A duck that only gets to its next one in the calm finish just swims past it (nothing happens then).
      // ... and so does one that gets to it around its quiz (chaos-v8).
      items.forEach((item, i) => { if (!item.met && racers[item.duck].distance >= item.at) { item.met = true; if (now <= calmFrom + 1e-9 && !laneQuiet(item.duck)) crossLane(racers[item.duck], i); } });
      for (const q of quizzes) if (!q.done && now >= q.at + QZ.time - 1e-9) { q.done = true; settleQuiz(q); }
      for (const q of riddles) if (!q.done && now >= q.at + tuning.riddle.time - 1e-9) { q.done = true; settleRiddle(q); }
      while (cursor < schedule.length && schedule[cursor].tick === step) apply(schedule[cursor++]);
      if (P) tickPassives();
      record(step);
    }
    const finalOrder = ranked();
    const finalRanks = [];
    finalOrder.forEach((r, index) => { finalRanks[r.id] = index + 1; });
    const finishDistance = finalOrder[0].distance;
    // Race room: the finish moves with every cast. So that a new cast never shifts the ducks already on screen, the
    // display scale keeps the finish of the race before each cast up to that cast, then drifts to the new one by the end.
    const scaleAt = dealt?.casts && scaled ? castScale() : () => finishDistance;
    const courseDistance = dealt?.casts && scaled ? scaleAt(0) : finishDistance; // scenery stays put across casts
    function castScale() {
      // j: where an input sits in its own list (a prefix's cache key below names it).
      const presses = (dealt.dodges || []).flatMap((list, id) => (list || []).map((press, j) => ({ time: press[0], id, press, j })));
      // An answer only acts when its quiz settles, so its leg starts then.
      const answered = (dealt.answers || []).flatMap((a, id) => (a ? [{ time: quizzes[id] ? quizzes[id].at + QZ.time : a[0], id, answer: a }] : []));
      // ... and a riddle's answer when its riddle settles (chaos-v9).
      const settles = (id, a) => { const q = riddles.find(x => x.duck === id && a[0] >= x.at - 1e-9 && a[0] <= x.at + tuning.riddle.time + 1e-9); return q ? q.at + tuning.riddle.time : a[0]; };
      const riddled = (dealt.riddles || []).flatMap((list, id) => (list || []).map((a, j) => ({ time: settles(id, a), id, riddle: a, j })));
      // ... and a play when its slot settles (chaos-v12).
      const slotEnd = (id, a) => { const q = quizzes.find(x => x.duck === id && a[0] >= x.at - 1e-9 && a[0] <= x.at + QZ.time + 1e-9); return q ? q.at + QZ.time : a[0]; };
      const played = (dealt.plays || []).flatMap((list, id) => (list || []).map((a, j) => ({ time: slotEnd(id, a), id, play: a, j })));
      const timed = [...dealt.casts.map((time, id) => ({ time, id })).filter(c => c.time !== null && c.time < duration && !PASSIVE.has(racers[c.id].skill.id)),
        ...presses.filter(p => p.time < duration), ...answered.filter(a => a.time < duration), ...riddled.filter(a => a.time < duration), ...played.filter(a => a.time < duration)]
        .sort((a, b) => a.time - b.time || a.id - b.id || !!a.press - !!b.press || !!a.answer - !!b.answer || !!a.riddle - !!b.riddle || !!a.play - !!b.play || (a.play && b.play ? a.play[0] - b.play[0] : 0));
      const isCast = c => !c.press && !c.answer && !c.riddle && !c.play;
      // Each prefix's cache key, grown one input at a time: the race without its inputs, then every input of the prefix in
      // order (what it is, whose, its place in its list, its value). It leaves out what a partial race never reads: the aim of
      // a duck that has not cast in it (an aim only rides with its cast) and whether an input list is empty or missing. So a
      // duck's first key, its first play or an aimed cast keeps every earlier prefix cached (keying the whole partial lineup
      // re-ran the race once per earlier input then: a freeze of a second or more on a slow page).
      const keys = [JSON.stringify([version, names, duration, seed,
        { ...lineup, casts: null, targets: null, dodges: !!lineup.dodges, answers: !!lineup.answers, riddles: !!lineup.riddles, plays: !!dealt.plays }])];
      for (const c of timed) keys.push(`${keys[keys.length - 1]}|${c.press ? `d${c.id}.${c.j}` : c.answer ? `a${c.id}` : c.riddle ? `r${c.id}.${c.j}` : c.play ? `p${c.id}.${c.j}` : `c${c.id}`}=`
        + JSON.stringify(c.press || c.answer || c.riddle || c.play || [c.time, lineup.targets?.[c.id] ?? null]));
      const finishWith = k => {
        if (k === timed.length) return finishDistance;
        return remember(keys[k], () => {
          const first = timed.slice(0, k), cast = new Set(first.filter(isCast).map(c => c.id)), pressed = new Set(first.filter(c => c.press).map(c => c.press));
          const told = new Set(first.filter(c => c.answer).map(c => c.id)), solved = new Set(first.filter(c => c.riddle).map(c => c.riddle)), playedNow = new Set(first.filter(c => c.play).map(c => c.play));
          const partial = { ...lineup, casts: lineup.casts.map((time, id) => (cast.has(id) ? time : null)),
            ...(lineup.dodges ? { dodges: lineup.dodges.map(list => list && list.filter(p => pressed.has(p))) } : {}),
            ...(lineup.answers ? { answers: lineup.answers.map((a, id) => (told.has(id) ? a : null)) } : {}),
            ...(lineup.riddles ? { riddles: lineup.riddles.map(list => list && list.filter(a => solved.has(a))) } : {}),
            ...(dealt.plays ? { plays: lineup.plays.map(list => list && list.filter(a => playedNow.has(a))) } : {}) };
          return createRaceFor(version, rules, names, duration, seed, partial, false).results[0].finalDistance;
        });
      };
      // The race being built is the next build's newest prefix: cache its finish now (only when every input of it is a leg,
      // so that prefix is exactly this race).
      if (dealt.casts.every((time, id) => time === null || timed.some(c => isCast(c) && c.id === id)) && (dealt.dodges || []).every(list => !list || list.every(p => p[0] < duration))
        && (dealt.answers || []).every(a => !a || a[0] < duration) && (dealt.riddles || []).every(list => !list || list.every(a => a[0] < duration))
        && (dealt.plays || []).every(list => !list || list.every(a => a[0] < duration)))
        remember(keys[timed.length], () => finishDistance);
      const legs = [];
      let from = finishWith(0);
      timed.forEach((c, k) => { const to = finishWith(k + 1), next = timed[k + 1]?.time ?? duration; legs.push({ at: c.time, from, to }); from += (to - from) * (next - c.time) / (duration - c.time); });
      const start = legs.length ? legs[0].from : finishDistance;
      return time => { for (let i = legs.length - 1; i >= 0; i--) { const l = legs[i]; if (l.at <= time) return l.from + (l.to - l.from) * (time - l.at) / (duration - l.at); } return start; };
    }
    events.forEach(event => {
      if (event.type === 'rune-spawn') event.progress = distances[tick(event.pickupTime) * count + event.actorId] / scaleAt(event.pickupTime);
      if (event.type === 'obstacle') event.progress = (rules.lanes ? items : lines)[event.line].at / scaleAt(event.time);
      if (event.tollAt !== undefined) event.gate = event.tollAt / scaleAt(event.time); // chaos-v9: where the toll gate stands
    });
    const publicRacer = racer => ({ id: racer.id, name: racer.name, skill: racer.skill, ...(racer.trait ? { trait: racer.trait } : {}), ...(racer.luck ? { luck: racer.luck } : {}) });
    const publicRacers = freeze(racers.map(publicRacer));
    const results = freeze(finalOrder.map(racer => ({ ...publicRacer(racer), rank: finalRanks[racer.id], baseDistance: racer.baseDistance, finalDistance: racer.distance })));
    return Object.freeze({
      version, seed, duration, sprintStart, ...(weather ? { weather } : {}), ...(dealt?.rule ? { rule: dealt.rule } : {}), ...(castWindow ? { castWindow } : {}),
      ...(toadAt !== null ? { toadAt } : {}), ...(fastLanes ? { fast: [...fastLanes] } : {}),
      ...secret, ...(boxes ? { gifts: freeze([...boxes]) } : {}), ...(swapAt !== null ? { swapAt } : {}), ...(lateAt !== null ? { lateAt } : {}),
      ...(sides ? { sides } : {}), ...(TT ? { awayAt, backAt } : {}),
      // chaos-v18 Thạch Sanh: where the ogre is (share of the course, like a duck's progress), null while it is not there.
      ...(ogreTrack ? { ogre: { from: ogreFrom, to: ogreTo }, hero: hero.id, ogreAt(elapsedSeconds) {
        const time = Math.max(0, Math.min(duration, elapsedSeconds)), at = time * HZ, left = Math.min(steps, Math.floor(at + 1e-9)), right = Math.min(steps, left + 1);
        const a = ogreTrack[left], b = ogreTrack[right];
        return Number.isNaN(a) ? null : (Number.isNaN(b) ? a : a + (b - a) * (at - left)) / scaleAt(time);
      } } : {}),
      ...(map ? { map: { id: map.id, name: map.name, icon: map.icon, description: map.description, bend: map.bend, zones: zones.map(z => ({ kind: z.kind, from: z.fromD / courseDistance, to: z.toD / courseDistance })) } } : {}),
      racers: publicRacers, results, boosts: freeze(boosts.map(b => ({ ...b }))), events: freeze(events),
      // chaos-v4 race rooms: where each obstacle line lies (share of the course) and what each lane meets there.
      ...(lines.length ? { obstacles: freeze(lines.map(l => ({ at: l.at / courseDistance, kinds: l.kinds.map(k => k.id) }))) } : {}),
      // chaos-v5 race rooms: what lies in each lane (obstacles and runes) and where; an obstacle event's `line` is its index
      // here. From `calmFrom` s on nothing happens any more.
      // chaos-v9: a trap also says who laid it and from when it is in the lane.
      ...(items.length ? { obstacles: freeze(items.map(it => freeze({ duck: it.duck, at: it.at / courseDistance, kind: it.kind.id, ...(it.trap !== undefined ? { trap: it.trap, from: it.from } : {}) }))), calmFrom } : {}),
      // chaos-v8 race rooms: each duck's quiz (when it opens, the question pick, where the right answer sits) and its time.
      // chaos-v11: and the game it is (`pick` also seeds the game's own layout on the player's page).
      // chaos-v12: a duck may have more than one; a duel's two sides share the time, pick and game, each naming the other (vs).
      ...(quizzes.length ? { quizzes: freeze(quizzes.map(q => freeze({ duck: q.duck, at: q.at, pick: q.pick, right: q.right, ...(q.game ? { game: q.game } : {}), ...(q.vs !== undefined ? { vs: q.vs, duel: q.duel } : {}) }))), quizTime: QZ.time } : {}),
      // chaos-v9: each riddle thrown (who answers it, who threw it, when it opens, the question pick, where the right answer sits).
      ...(riddles.length ? { riddles: freeze(riddles.map(q => freeze({ duck: q.duck, by: q.by, at: q.at, pick: q.pick, right: q.right }))), riddleTime: tuning.riddle.time } : {}),
      sample(elapsedSeconds) {
        if (!Number.isFinite(elapsedSeconds)) throw new TypeError('Thời gian đã chạy phải hữu hạn.');
        const time = Math.max(0, Math.min(duration, elapsedSeconds));
        const preciseStep = time * HZ;
        const left = Math.min(steps, Math.floor(preciseStep + 1e-9));
        const right = Math.min(steps, left + 1);
        const fraction = Math.max(0, preciseStep - left);
        const jump = jumps.get(right);
        const positions = racers.map(racer => {
          const first = distances[left * count + racer.id];
          // Jumps are instantaneous at their tick, never a glide toward them.
          const second = jump?.has(racer.id) ? jump.get(racer.id) : distances[right * count + racer.id];
          return { id: racer.id, distance: first + (second - first) * fraction };
        });
        const currentRanks = [];
        [...positions].sort(compare).forEach((racer, index) => { currentRanks[racer.id] = index + 1; });
        return racers.map(racer => {
          const state = flags[left * count + racer.id];
          let progress = positions[racer.id].distance / scaleAt(time);
          if (time < duration || finalRanks[racer.id] !== 1) progress = Math.min(progress, 1 - Number.EPSILON * finalRanks[racer.id]);
          const capsized = !!(state & 32), spinning = !!(state & 64), frozen = !!(state & 512), lifted = !!(state & 2048);
          const mark = marks ? marks[left * count + racer.id] : 0, asleep = !!(mark & 1), grabbed = !!(mark & 32), stopped = !!(mark & (2048 | 4096 | 8192));
          return { ...publicRacers[racer.id], rank: finalRanks[racer.id], currentRank: currentRanks[racer.id], progress,
            boosting: !!(state & 1), slowed: !!(state & 2), shielded: !!(state & 4), swapping: !!(state & 8), skillUsed: !!(state & 16),
            // Key order is part of the chaos-v2 golden hash: keep stunned, pose, flying.
            stunned: capsized || spinning || frozen || lifted || asleep || grabbed || stopped,
            pose: capsized ? 'capsized' : spinning ? 'spinning' : state & 256 ? 'reversed' : frozen ? 'frozen' : lifted ? 'lifted'
              : asleep ? 'asleep' : grabbed ? 'grabbed' : mark & 2048 ? 'greedy' : mark & 4096 ? 'netted' : mark & 8192 ? 'startled'
              : mark & 2 ? 'hex' : state & 1024 ? 'ghost' : mark & 4 ? 'giant' : mark & 64 ? 'eating' : null,
            flying: !!(state & 128),
            // chaos-v3 only (absent in chaos-v2, whose sample shape is pinned): who holds a bomb, whose mirror is up.
            ...(marks ? { bomb: !!(mark & 8), mirror: !!(mark & 16) } : {}),
            // chaos-v4 only: a jump ('up') or dive ('down') past an obstacle (chaos-v11: a brake 'left' or a dash 'right'),
            // a rain cloud overhead, wide awake on coffee.
            ...(rules.obstacles ? { dodge: DODGE_KEYS.find(k => mark & DODGE_MARK[k]) || null, clouded: !!(mark & 512), awake: !!(mark & 1024) } : {}),
            // chaos-v18 Từ Thức races only: lost in the fairy realm.
            ...(TT ? { away: !!(state & 4096) } : {}) };
        });
      }
    });
  }

  // Race room: skills whose owner may aim them at any rivals (lineup.targets), and how many ducks each strikes (1 if not listed).
  const TARGETED = freeze(['torpedo', 'swap', 'hook', 'lightning', 'reverse', 'missile', 'bees', 'blackhole', 'balloon', 'hex', 'kraken', 'ufo', 'anchor', 'wave', 'tornado', 'flip']);
  const AIMS = freeze({ lightning: 2, reverse: 2, bees: 2, kraken: tuning.kraken.targets, wave: 3, tornado: 3 });
  const TARGETED_V4 = freeze([...TARGETED, 'cash', 'net', 'cloud']);
  const AIMS_V4 = freeze({ ...AIMS, cash: 2 });
  const TARGETED_V9 = freeze([...TARGETED_V4, 'traps', 'riddle', 'pickpocket']);
  const v3 = Object.freeze({ version: 'chaos-v3', passive: freeze([...PASSIVE]), targeted: TARGETED, aims: AIMS, freeSlot, skills: V3_RULES.skills, hazards: V3_RULES.hazards, traits, runeTypes, tuning, weathers, maps, dayRules, retiredDayRules: retiredRules,
    // lineup: { skills: [id per duck], traits: [id per duck] } as shown before the picks; omitted = dealt from the seed.
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v3', V3_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V3_RULES, count, seed);
    } });
  // chaos-v4: what new races use. lineup also takes pilots and dodges (race rooms: the river obstacles).
  const v4 = Object.freeze({ version: 'chaos-v4', passive: v3.passive, targeted: TARGETED_V4, aims: AIMS_V4, obstacles: OBSTACLES, freeSlot, skills: V4_RULES.skills,
    hazards: V4_RULES.hazards, traits, runeTypes, tuning: TUNING_V4, weathers, maps, dayRules, retiredDayRules: retiredRules,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v4', V4_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V4_RULES, count, seed);
    } });
  // chaos-v5: race rooms get lanes (lineup.pilots and dodges as in chaos-v4) and a calm finish.
  const v5 = Object.freeze({ version: 'chaos-v5', passive: v3.passive, targeted: TARGETED_V4, aims: AIMS_V4, obstacles: freeze([...OBSTACLES, ...LANE_RUNES]), freeSlot, skills: V5_RULES.skills,
    hazards: V5_RULES.hazards, traits, runeTypes, tuning: TUNING_V5, weathers, maps, dayRules: V5_DAY_RULES, retiredDayRules: V5_RETIRED_RULES,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v5', V5_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V5_RULES, count, seed);
    } });
  // chaos-v6: chaos-v5 with the finale rock (and its day rule) back and a late plot twist in race rooms.
  const v6 = Object.freeze({ ...v5, version: 'chaos-v6', tuning: TUNING_V6, dayRules, retiredDayRules: retiredRules,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v6', V6_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V6_RULES, count, seed);
    } });
  // chaos-v7: chaos-v6 with each owner casting until just before their own skill would cast itself.
  const v7 = Object.freeze({ ...v6, version: 'chaos-v7',
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v7', V7_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V7_RULES, count, seed);
    } });
  // chaos-v8: chaos-v7 with a quiz for every duck in race rooms (lineup.answers).
  const v8 = Object.freeze({ ...v7, version: 'chaos-v8', tuning: TUNING_V8,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v8', V8_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V8_RULES, count, seed);
    } });
  // chaos-v9: chaos-v8 with six skills that bring new rules (lineup.riddles: answers to riddles) and luckier ducks nobody
  // steers.
  const v9 = Object.freeze({ ...v8, version: 'chaos-v9', targeted: TARGETED_V9, skills: V9_RULES.skills, tuning: TUNING_V9,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v9', V9_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V9_RULES, count, seed);
    } });
  // chaos-v10: chaos-v9 without the speed camera.
  const v10 = Object.freeze({ ...v9, version: 'chaos-v10', skills: V10_RULES.skills,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v10', V10_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V10_RULES, count, seed);
    } });
  // chaos-v11: what new races use. chaos-v10 with a mini game box (lineup.answers carries a game's grade) and four-way
  // lanes that fill longer races.
  const v11 = Object.freeze({ ...v10, version: 'chaos-v11', skills: V11_RULES.skills, tuning: TUNING_V11, obstacles: freeze([...OBSTACLES_V11, ...LANE_RUNES]), games: V11_RULES.games, keys: DODGE_KEYS,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v11', V11_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V11_RULES, count, seed);
    } });
  // chaos-v12: chaos-v11 with four more games, the duel arena (lineup.plays carries every slot's play)
  // and the kì ngộ (dayRules: KI_NGO, drawn by the app, big ones rarely).
  const v12 = Object.freeze({ ...v11, version: 'chaos-v12', tuning: TUNING_V12, games: V12_GAMES, dayRules: KI_NGO, kiNgo: KI_NGO, retiredDayRules: freeze([]), duel: true,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v12', V12_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V12_RULES, count, seed);
    } });
  // chaos-v13: chaos-v12 with speed pads for lane things in the reversed round.
  const v13 = Object.freeze({ ...v12, version: 'chaos-v13', tuning: TUNING_V13, dayRules: KI_NGO_V13, kiNgo: KI_NGO_V13,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v13', V13_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V13_RULES, count, seed);
    } });
  // chaos-v14: chaos-v13 with four more kì ngộ and the fast lanes in the deal.
  const v14 = Object.freeze({ ...v13, version: 'chaos-v14', dayRules: KI_NGO_V14, kiNgo: KI_NGO_V14,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v14', V14_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V14_RULES, count, seed);
    } });
  // chaos-v15: what new races use. chaos-v14 where a duck nobody steers gets through at 50%.
  const v15 = Object.freeze({ ...v14, version: 'chaos-v15', tuning: TUNING_V15,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v15', V15_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V15_RULES, count, seed);
    } });
  // chaos-v16: what new races use. chaos-v15 with the four surprise score kì ngộ and the gift market's boxes.
  const v16 = Object.freeze({ ...v15, version: 'chaos-v16', tuning: TUNING_V16, dayRules: KI_NGO_V16, kiNgo: KI_NGO_V16, giftBoxes: GIFT_BOXES, giftBoxFor,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v16', V16_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V16_RULES, count, seed);
    } });
  // chaos-v17: chaos-v16's races; Bà Chúa Kho's boxes cost `giftPrice` points (the day scores it) and open on a treasure
  // stage for `giftOpen` s before the 3-2-1 (the app's timeline). chaos-v16 has neither: 1 point, 3 s.
  const KI_NGO_V17 = freeze(KI_NGO_V16.map(r => r.id !== 'gift' ? r : freeze({ ...r,
    description: 'Lúc xuất phát mở chợ quà 8 giây: ai muốn thì bỏ 2 điểm mua một hộp quà bí mật, có thể tốt có thể xấu.',
    says: 'Ta mở kho phát quà: 2 điểm một hộp, hên xui tự chịu!' })));
  const V17_RULES = freeze({ ...V16_RULES, kiNgo: KI_NGO_V17 });
  const v17 = Object.freeze({ ...v16, version: 'chaos-v17', dayRules: KI_NGO_V17, kiNgo: KI_NGO_V17, giftPrice: 2, giftOpen: 8,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v17', V17_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V17_RULES, count, seed);
    } });
  // chaos-v18: chaos-v17 plus five kì ngộ that need no player (numbers in RULE_TWEAKS, hidden values in scoreSecret).
  const KI_NGO_V18 = freeze([...KI_NGO_V17,
    { id: 'thread', name: 'Ông Tơ se duyên', icon: '🧶', big: true, description: 'Đầu trận sợi chỉ đỏ buộc các vịt thành từng cặp (lẻ người thì có một nhóm ba). Về đích cả cặp cùng ăn điểm trung bình của cặp, làm tròn lên.', says: 'Ta se chỉ đỏ: cả cặp cùng ăn điểm trung bình, nhớ cổ vũ cả vịt của người ấy!' },
    { id: 'sides', name: 'Sơn Tinh – Thủy Tinh', icon: '⛰️', big: true, description: 'Đoàn chia hai phe. Giữa trận nước dâng giúp phe Thủy Tinh bơi nhanh, sau đó núi mọc giúp phe Sơn Tinh. Phe nào điểm trung bình cao hơn thì mỗi người trong phe được +2 điểm.', says: 'Sơn Tinh, Thủy Tinh lại giao tranh: phe nào điểm trung bình cao hơn, mỗi người được thêm 2 điểm!' },
    { id: 'cuoi', name: 'Chú Cuội nói dối', icon: '🌫️', description: 'Một phần ba cuối trận mây cây đa phủ kín sông, chỉ thấy rõ vịt của mình. Chú Cuội bình luận toàn chuyện bịa, về đích mây tan mới biết ai thắng.', says: 'Mây cây đa phủ sông rồi, nghe Cuội kể nhé... thật hay bịa thì về đích mới biết!' },
    { id: 'ogre', name: 'Thạch Sanh diệt chằn tinh', icon: '👹', big: true, description: 'Chằn tinh trồi lên đuổi từ cuối đoàn, đớp con nào thì nhả lại phía sau. Đến 3/4 trận Thạch Sanh chém chằn tinh: vịt gần nó nhất được ghi công +2 điểm.', says: 'Chằn tinh rình cuối đoàn! Bơi cho nhanh, ai ở gần lúc ta chém được ghi công +2 điểm!' },
    { id: 'tuthuc', name: 'Từ Thức lạc tiên giới', icon: '⏳', big: true, description: 'Giữa trận con dẫn đầu lạc vào động tiên, biến mất khỏi sông. Gần cuối trận nó trở về ở một chỗ bất ngờ: có khi vẫn dẫn, có khi về bét.', says: 'Động tiên mở cửa: con nào dẫn đầu giữa trận sẽ được mời vào chơi, về lúc nào ở đâu thì trời biết!' }]);
  const V18_RULES = freeze({ ...V17_RULES, kiNgo: KI_NGO_V18 });
  const v18 = Object.freeze({ ...v17, version: 'chaos-v18', dayRules: KI_NGO_V18, kiNgo: KI_NGO_V18,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v18', V18_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V18_RULES, count, seed);
    } });
  // chaos-v19: chaos-v18 where Táo Quân's jar never holds ×1 (user, 2026-12-21: "x1 thì có ý nghĩa gì").
  const KI_NGO_V19 = freeze(KI_NGO_V18.map(r => r.id !== 'jar' ? r : freeze({ ...r,
    description: 'Điểm cả ván nhân 2, nhân 3 hoặc chia 2, chia 3 (làm tròn lên), mở hũ ở vạch đích.' })));
  const V19_RULES = freeze({ ...V18_RULES, kiNgo: KI_NGO_V19, jars: freeze([2, 3, -2, -3]) });
  const v19 = Object.freeze({ ...v18, version: 'chaos-v19', dayRules: KI_NGO_V19, kiNgo: KI_NGO_V19,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v19', V19_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V19_RULES, count, seed);
    } });
  // chaos-v20: chaos-v19 where Bà Chúa Kho's boxes all swing big (GIFT_BOXES_V20), river ones in the last stretch.
  const KI_NGO_V20 = freeze(KI_NGO_V19.map(r => r.id !== 'gift' ? r : freeze({ ...r,
    description: 'Lúc xuất phát mở chợ quà 8 giây: ai muốn thì bỏ 2 điểm mua một hộp quà bí mật. Hộp nào cũng là đổi đời hoặc đi bụi, hộp trên sông nổ ở chặng cuối.' })));
  const TUNING_V20 = freeze(merged(TUNING_V16, { gift: { lateFrom: 0.88, lateTo: 0.95, dragonLead: 8, hookDrop: 8 } }));
  const V20_RULES = freeze({ ...V19_RULES, tuning: TUNING_V20, kiNgo: KI_NGO_V20, giftTable: GIFT_BOXES_V20 });
  const v20 = Object.freeze({ ...v19, version: 'chaos-v20', tuning: TUNING_V20, dayRules: KI_NGO_V20, kiNgo: KI_NGO_V20, giftBoxes: GIFT_BOXES_V20, giftBoxFor: giftBoxForV20,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v20', V20_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V20_RULES, count, seed);
    } });
  // chaos-v21: chaos-v20 where the 18 chaos-v3 traits become 10 passives ("nội tại") that each fire at most once, between
  // 12% and 3/4 of the race, as a visible moment (user 2026-12-22: "nhìn cho nó rõ ràng"). New ids: no old trait hook
  // (shell, lucky, charger, sleepy…) ever touches a v21 duck.
  const PASSIVES_V21 = freeze([
    { id: 'carapace', name: 'Vỏ cứng', icon: '🐚', description: 'Chặn trọn đòn skill đầu tiên nhắm vào mình, rồi vỡ vỏ.' },
    { id: 'payback', name: 'Ăn miếng trả miếng', icon: '🪃', description: 'Lần đầu trúng skill nhắm thẳng vào mình: kẻ ra đòn bị choáng 1,5 giây.' },
    { id: 'charm', name: 'Cỏ bốn lá', icon: '🍀', description: 'Lần đầu gặp nạn trên sông hoặc vấp vật cản: hóa gió, vượt 1 con.' },
    { id: 'turtle', name: 'Rùa thần cõng', icon: '🐢', description: 'Đứng chót liền 3 giây: rùa thần cõng vượt 2 con.' },
    { id: 'slingshot', name: 'Đu bám', icon: '🌬️', description: 'Bám sát đuôi một con 2 giây: vọt qua mặt nó.' },
    { id: 'burst', name: 'Bứt phá', icon: '🚀', description: 'Đúng 60% đường đua: vượt 1 con.' },
    { id: 'nap', name: 'Ngủ nướng', icon: '😴', description: 'Ngủ 3 giây đầu, giữa trận tỉnh dậy vượt 2 con.' },
    { id: 'recharge', name: 'Sạc pin', icon: '🔋', description: 'Vừa tung skill xong: vượt 1 con.' },
    { id: 'dodger', name: 'Né thần', icon: '🎯', description: 'Lần đầu tự bấm né trúng vật cản: vượt 1 con.' },
    { id: 'coin', name: 'Tung đồng xu', icon: '🪙', description: 'Giữa trận tung xu: ngửa vượt 2 con, sấp tụt 1 con.' }
  ].map(freeze));
  const TUNING_V21 = freeze(merged(TUNING_V20, { passive: { from: 0.12, to: 0.75, lead: 0.3, leaderHop: 2, turtleLast: 3, turtlePass: 2,
    slingGap: 2, slingTime: 2, burstAt: 0.6, burstPass: 1, napSleep: 3, napAt: 0.5, napPass: 2, coinAt: 0.5, coinHeads: 2, coinTails: 1,
    paybackStun: 1.5, charmPass: 1, rechargePass: 1, dodgerPass: 1 } }));
  const V21_RULES = freeze({ ...V20_RULES, tuning: TUNING_V21, traits: PASSIVES_V21, passives: true });
  const v21 = Object.freeze({ ...v20, version: 'chaos-v21', tuning: TUNING_V21, traits: PASSIVES_V21,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v21', V21_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V21_RULES, count, seed);
    } });
  // chaos-v22: chaos-v21 with its final review's passive fixes (user 2026-12-22: "sửa luôn cho a"). Same passives,
  // skills and tuning: 🪃 answers only a skill aimed at one duck (never a broadside, a copied or a stolen area skill),
  // 🐚/🍀 are kept while their duck is immune anyway, a duck lost in the fairy realm keeps its passive until it is back,
  // and a passive's label follows what it did.
  const V22_RULES = freeze({ ...V21_RULES, passiveFix: true });
  const v22 = Object.freeze({ ...v21, version: 'chaos-v22',
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v22', V22_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V22_RULES, count, seed);
    } });
  // chaos-v23: chaos-v22's races plus two big kì ngộ chosen in a market at the start, like Bà Chúa Kho's (user 2026-12-23).
  // Both only change the day's scoring, never the river: 🍈 Ăn khế (lineup.gifts: true = túi 12 gang) and 🐃 Chọi trâu
  // (lineup.duels: the duck each one challenged, one kèo per duck).
  const KI_NGO_V23 = freeze([...KI_NGO_V20,
    { id: 'khe', name: 'Ăn khế trả vàng', icon: '🍈', big: true, description: 'Lúc xuất phát chim thần cho chọn túi 8 giây: túi 3 gang thì điểm như thường +3; túi 12 gang thì về nửa trên được điểm ×3, nửa dưới rơi xuống biển, 0 điểm.', says: 'Ăn một quả, trả cục vàng, may túi ba gang mang đi mà đựng... ai tham túi mười hai gang thì liệu hồn!' },
    { id: 'buffalo', name: 'Chọi trâu', icon: '🐃', big: true, description: 'Lúc xuất phát mở hội 8 giây: ai muốn thì thách một người (mỗi người chỉ dính một kèo). Về đích ai đứng trên lấy 3 điểm của người kia.', says: 'Hội chọi trâu mở rồi! Muốn thách ai thì thách nhanh: về đích ai đứng trên lấy 3 điểm của kẻ thua!' }].map(freeze));
  const V23_RULES = freeze({ ...V22_RULES, kiNgo: KI_NGO_V23, duels: true });
  const v23 = Object.freeze({ ...v22, version: 'chaos-v23', dayRules: KI_NGO_V23, kiNgo: KI_NGO_V23,
    createRace: (names, duration, seed, lineup) => createRaceFor('chaos-v23', V23_RULES, names, duration, seed, lineup),
    deal: (count, seed = newSeed()) => {
      if (!Number.isInteger(count) || count < 2 || count > 100) throw new RangeError('Mỗi cuộc đua cần từ 2 đến 100 con vịt.');
      return dealLineup(V23_RULES, count, seed);
    } });
  const api = Object.freeze({ version: VERSION, skills, hazards, runeTypes, tuning, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12, v13, v14, v15, v16, v17, v18, v19, v20, v21, v22, v23,
    createRace: (names, duration, seed) => createRaceFor(VERSION, V2_RULES, names, duration, seed) });
  root.DuckChaosEngineV2 = api;
  root.DuckChaosEngineV3 = v3;
  root.DuckChaosEngineV4 = v4;
  root.DuckChaosEngineV5 = v5;
  root.DuckChaosEngineV6 = v6;
  root.DuckChaosEngineV7 = v7;
  root.DuckChaosEngineV8 = v8;
  root.DuckChaosEngineV9 = v9;
  root.DuckChaosEngineV10 = v10;
  root.DuckChaosEngineV11 = v11;
  root.DuckChaosEngineV12 = v12;
  root.DuckChaosEngineV13 = v13;
  root.DuckChaosEngineV14 = v14;
  root.DuckChaosEngineV15 = v15;
  root.DuckChaosEngineV16 = v16;
  root.DuckChaosEngineV17 = v17;
  root.DuckChaosEngineV18 = v18;
  root.DuckChaosEngineV19 = v19;
  root.DuckChaosEngineV20 = v20;
  root.DuckChaosEngineV21 = v21;
  root.DuckChaosEngineV22 = v22;
  root.DuckChaosEngineV23 = v23;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
