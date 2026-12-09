(function (root) {
  'use strict';
  // chaos-v11 mini games, played on a player's own page in their duck's quiz slot. The race says which game, its `pick`
  // (which seeds the layout here: the same on every page) and how long it lasts. The page judges the play and hands one
  // grade to `onGrade(grade, score)` (0 miss, 1 pass, 2 excellent); the engine turns it into a speed rune or the sky's
  // punishment. The score (an integer 0–1000, higher is better, from the play alone) breaks an equal grade in a duel.
  // The clock is the race's own (seconds since the game opened), so slow motion slows a game down too.
  const GAMES = Object.freeze({
    quiz: { name: 'Đố vui', icon: '🧠', doing: 'đang giải đố', how: 'chọn đúng để tăng tốc, sai là trời phạt' },
    code: { name: 'Mã Audition', icon: '💃', doing: 'đang gõ mã Audition', how: 'gõ đúng dãy mũi tên, rồi bấm SPACE khi kim vào ô PERFECT' },
    cups: { name: 'Tráo ly', icon: '🥚', doing: 'đang dò ly tìm ngọc', how: 'nhớ ly có ngọc, nhìn theo lúc tráo rồi chọn ly (1, 2, 3)' },
    frogs: { name: 'Đập ếch', icon: '🐸', doing: 'đang đập ếch', how: 'chạm vào ếch khi nó nhô lên: 6 con là xuất sắc' },
    throw: { name: 'Ném phao', icon: '🛟', doing: 'đang ném phao', how: 'giữ SPACE hoặc giữ nút để lấy lực, thả ra khi vạch vào ô xanh' },
    fish: { name: 'Câu cá giật cần', icon: '🎣', doing: 'đang câu cá', how: 'phao chìm hẳn mới giật (SPACE hoặc nút Giật!), giật sớm là hụt' },
    balloon: { name: 'Bơm bóng bay', icon: '🎈', doing: 'đang bơm bóng bay', how: 'bơm (SPACE / nút Bơm) rồi chốt (Enter / nút Chốt) trước khi bóng nổ' },
    catch: { name: 'Hứng dừa', icon: '🥥', doing: 'đang hứng dừa', how: 'dời rổ bằng ← → hoặc chạm hai bên, hứng dừa ngon, né dừa thối' },
    numbers: { name: 'Tìm số 1→9', icon: '🔢', doing: 'đang tìm số', how: 'chạm số theo thứ tự 1 → 9; bàn phím: Q W E / A S D / Z X C theo ô' }
  });
  // A game ends GRACE s before its slot settles, so its grade reaches the host over the network first. Sent at the very
  // end, the host would settle the slot (or duel) as a miss, then flip it when the grade landed. The app hands each game
  // `time` = the slot minus GRACE (the quiz keeps the whole slot: a click can come any time).
  const GRACE = 1;
  // Seeded stream (mulberry32).
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const ease = f => (f < .5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);
  // 0 → 1 → 0 → … every `period` s each way.
  const sweep = (t, period) => { const x = (Math.max(0, t) / period) % 2; return x < 1 ? x : 2 - x; };

  // Audition: 5 or 6 arrows, a wrong one starts over; a marker sweeps to and fro all along, and SPACE once the code is
  // in grades where it is: within `perfect` of the middle excellent, within `great` a pass.
  const ARROWS = ['up', 'down', 'left', 'right'], ARROW_ICON = { up: '⬆', down: '⬇', left: '⬅', right: '➡' };
  const KEY_ARROW = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const CODE = Object.freeze({ sweep: 0.9, perfect: 0.07, great: 0.2 });
  const codePlan = pick => { const r = rng(pick); return { arrows: Array.from({ length: r() < .5 ? 5 : 6 }, () => ARROWS[Math.floor(r() * 4)]) }; };
  const codeMarker = t => sweep(t, CODE.sweep);
  const gradeCode = pos => { const d = Math.abs(pos - .5); return d <= CODE.perfect ? 2 : d <= CODE.great ? 1 : 0; };

  // Cups: the pearl shows under its cup for `show` s, then `swaps` swaps of two cups, `swap` s each; then pick a place.
  const CUPS = Object.freeze({ show: 1, swap: 0.4, swaps: 6 }), CUPS_PICK = CUPS.show + CUPS.swap * CUPS.swaps;
  function cupsPlan(pick) {
    const r = rng(pick), pearl = Math.floor(r() * 3);
    return { pearl, swaps: Array.from({ length: CUPS.swaps }, () => { const a = Math.floor(r() * 3); return [a, (a + 1 + Math.floor(r() * 2)) % 3]; }) };
  }
  // Where each cup is t s in (cup i starts in place i; between places while it moves).
  function cupPlaces(plan, t) {
    const at = Math.max(0, (t - CUPS.show) / CUPS.swap), done = Math.min(plan.swaps.length, Math.floor(at));
    let place = [0, 1, 2];
    for (let i = 0; i < done; i++) { const [a, b] = plan.swaps[i]; place = place.map(p => (p === a ? b : p === b ? a : p)); }
    if (done === plan.swaps.length) return place;
    const [a, b] = plan.swaps[done], f = ease(at - done);
    return place.map(p => (p === a ? a + (b - a) * f : p === b ? b + (a - b) * f : p));
  }
  const gradeCups = (plan, place) => (cupPlaces(plan, Infinity)[plan.pearl] === place ? 1 : 0);

  // Frogs: `count` frogs on a 3×3 pond, one every `every` s from `first`, each up for `up` s.
  const FROGS = Object.freeze({ count: 7, first: 0.4, every: 0.55, up: 0.95, excellent: 6, pass: 3 });
  function frogsPlan(pick) {
    const r = rng(pick), frogs = [];
    for (let i = 0; i < FROGS.count; i++) {
      const at = FROGS.first + i * FROGS.every + (r() - .5) * .2, busy = frogs.filter(f => f.at + FROGS.up > at).map(f => f.cell);
      let cell = Math.floor(r() * 9);
      while (busy.includes(cell)) cell = (cell + 1) % 9;
      frogs.push({ at, cell });
    }
    return frogs;
  }
  const NUMPAD = ['7', '8', '9', '4', '5', '6', '1', '2', '3'];
  const frogsEnd = plan => Math.max(...plan.map(f => f.at)) + FROGS.up;
  const gradeFrogs = hits => (hits >= FROGS.excellent ? 2 : hits >= FROGS.pass ? 1 : 0);

  // Ring throw: held, the power sweeps 0 → 1 → 0 every `cycle` s each way; released within `green` of the post
  // excellent, within `yellow` a pass. The post stands somewhere new each time.
  const THROW = Object.freeze({ cycle: 1.3, green: 0.05, yellow: 0.15 });
  const throwPlan = pick => ({ post: 0.62 + rng(pick)() * 0.22 });
  const throwPower = held => sweep(held, THROW.cycle);
  const gradeThrow = (plan, power) => { const d = Math.abs(power - plan.post); return d <= THROW.green ? 2 : d <= THROW.yellow ? 1 : 0; };

  // Duel scores of the games above: how near a hit is to its aim (0.5 off or more: 0), the right cup, frogs hit.
  const nearness = d => Math.round(1000 * (1 - Math.min(1, d / .5)));
  const scoreCode = pos => nearness(Math.abs(pos - .5));
  const scoreCups = (plan, place) => gradeCups(plan, place) * 1000;
  const scoreFrogs = hits => hits * 100;
  const scoreThrow = (plan, power) => nearness(Math.abs(power - plan.post));

  // Fishing: the float twitches 1–3 times (a dip of `dip`, `twitch` s long, `spacing` apart, from `calm` s and ending
  // `gap` before the bite), then sinks hard at the bite (fully under in `sink` s). A pull within `fast` of the bite is
  // excellent, within `slow` a pass, later a miss; a pull before the bite misses at once. The fish lets go `slow` after.
  const FISH = Object.freeze({ biteFrom: 1.6, biteTo: 4.2, calm: 0.5, twitch: 0.3, spacing: 0.5, gap: 0.35, dip: 0.22, sink: 0.12, fast: 0.35, slow: 0.7 });
  function fishPlan(pick) {
    const r = rng(pick), bite = FISH.biteFrom + r() * (FISH.biteTo - FISH.biteFrom);
    const room = bite - FISH.gap - FISH.twitch - FISH.calm, n = Math.min(1 + Math.floor(r() * 3), Math.floor(room / FISH.spacing) + 1);
    const slack = room - (n - 1) * FISH.spacing;
    return { bite, twitches: Array.from({ length: n }, () => r() * slack).sort((a, b) => a - b).map((x, k) => FISH.calm + x + k * FISH.spacing) };
  }
  // How far under the float is t s in: 0 afloat, up to `dip` in a twitch, 1 while the fish has it.
  function fishDip(plan, t) {
    if (t >= plan.bite) return t < plan.bite + FISH.slow ? Math.min(1, (t - plan.bite) / FISH.sink) : 0;
    const s = plan.twitches.find(at => t >= at && t < at + FISH.twitch);
    return s === undefined ? 0 : FISH.dip * Math.sin(Math.PI * (t - s) / FISH.twitch);
  }
  // rt: when the pull came after the bite (negative: before it).
  const gradeFish = rt => (rt < 0 ? 0 : rt <= FISH.fast ? 2 : rt <= FISH.slow ? 1 : 0);
  const scoreFish = rt => (rt < 0 ? 0 : Math.max(0, Math.round(1000 - rt * 1000)));

  // Balloon: each pump adds `step` of the gauge; it pops once it reaches its hidden `pop` size (a full gauge always
  // pops). Kept at `excellent` of the gauge or more excellent, at `pass` or more a pass.
  const BALLOON = Object.freeze({ step: 0.06, popFrom: 0.4, popTo: 1, excellent: 0.8, pass: 0.5 });
  const balloonPlan = pick => ({ pop: BALLOON.popFrom + rng(pick)() * (BALLOON.popTo - BALLOON.popFrom) });
  const balloonSize = pumps => Math.min(1, pumps * BALLOON.step);
  const balloonPops = (plan, size) => size >= plan.pop;
  const gradeBalloon = (plan, size) => (balloonPops(plan, size) ? 0 : size >= BALLOON.excellent ? 2 : size >= BALLOON.pass ? 1 : 0);
  const scoreBalloon = (plan, size) => (balloonPops(plan, size) ? 0 : Math.round(size * 1000));

  // Coconuts: `good` ones and 1–2 rotten ones (never the first) land one at a time, spread evenly from `first` to `last`
  // s with a little jitter, each after falling `fall` s down one of 3 lanes. Caught: a good one +1, a rotten one −1.
  const CATCH = Object.freeze({ good: 8, first: 1.25, last: 4.4, jitter: 0.02, fall: 1.15, linger: 0.15, excellent: 6, pass: 3 });
  function catchPlan(pick) {
    const r = rng(pick), n = CATCH.good + 1 + Math.floor(r() * 2), step = (CATCH.last - CATCH.first) / (n - 1), rotten = new Set();
    while (rotten.size < n - CATCH.good) rotten.add(1 + Math.floor(r() * (n - 1)));
    return Array.from({ length: n }, (_, i) => ({ at: CATCH.first + i * step + (r() - .5) * 2 * CATCH.jitter, lane: Math.floor(r() * 3), rotten: rotten.has(i) }));
  }
  const catchEnd = plan => Math.max(...plan.map(c => c.at)) + CATCH.linger;
  // lanes[i]: the basket's lane when coconut i landed (undefined: not yet). Never below 0.
  const catchTally = (plan, lanes) => plan.reduce((n, c, i) => (lanes[i] !== c.lane ? n : c.rotten ? Math.max(0, n - 1) : n + 1), 0);
  const gradeCatch = caught => (caught >= CATCH.excellent ? 2 : caught >= CATCH.pass ? 1 : 0);
  const scoreCatch = caught => caught * 100;

  // Numbers: 1–9 shuffled on a 3×3 grid, found in order; all nine by `excellent` s excellent, by the end a pass.
  // Keys pick a cell by its place (Q W E the top row), not by its number.
  const NUMBERS = Object.freeze({ excellent: 4 });
  function numbersPlan(pick) {
    const r = rng(pick), grid = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = grid.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [grid[i], grid[j]] = [grid[j], grid[i]]; }
    return { grid };
  }
  const CELL_CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'], CELL_KEYS = 'qweasdzxc';
  // doneAt: when the ninth was found.
  const gradeNumbers = (found, doneAt) => (found < 9 ? 0 : doneAt <= NUMBERS.excellent ? 2 : 1);
  const scoreNumbers = found => found * 100;

  const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (cls, text, label) => { const b = node('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };
  const pct = x => `${(x * 100).toFixed(2)}%`;
  // A band `half` either side of `mid` on a 0–1 bar.
  const zone = (cls, mid, half) => { const z = node('i', `mg-zone ${cls}`); z.style.left = pct(Math.max(0, mid - half)); z.style.width = pct(Math.min(1, mid + half) - Math.max(0, mid - half)); return z; };
  // A tap acts on the pointer going down (no click delay); a keyboard click on the focused button still counts.
  const tap = (b, fn) => { b.onpointerdown = e => { e.preventDefault(); fn(); }; b.onclick = e => { b.blur(); if (e.detail === 0) fn(); }; };

  // One game for one player: its element, render(t) each frame, key/keyup(e, t) (true when the game took the key) and
  // the grade and score once given. `given` (a grade already sent, e.g. before a reload) shows the game as played; its
  // score is unknown then (null).
  function create(game, pick, { time, given = null, onGrade }) {
    let result = given, points = null, lastT = 0;
    const grade = (g, score) => { if (result !== null) return; result = g; points = score; onGrade(g, score); };
    const open = () => result === null && lastT < time;
    const el = node('div', `mini-game mg-${game}`), feedback = node('div', 'mg-feedback', given === null ? '' : 'Đã gửi kết quả.');
    const make = { code: codeGame, cups: cupsGame, frogs: frogsGame, throw: throwGame, fish: fishGame, balloon: balloonGame, catch: catchGame, numbers: numbersGame }[game];
    if (!make) throw new RangeError(`Trò chơi không hợp lệ: ${game}`);
    const play = make();
    el.append(feedback); el.dataset.pick = String(pick);
    return {
      el,
      get result() { return result; },
      get score() { return points; },
      render(t) { lastT = t; play.render(t); },
      key(e, t) { lastT = t; return play.key ? play.key(e) : false; },
      keyup(e, t) { lastT = t; return play.keyup ? play.keyup(e) : false; }
    };

    function say(text, tone) { if (feedback.textContent !== text) feedback.textContent = text; feedback.dataset.tone = tone || ''; }
    function codeGame() {
      const plan = codePlan(pick), row = node('div', 'mg-arrows'), cells = plan.arrows.map(a => row.appendChild(node('span', 'mg-arrow', ARROW_ICON[a])));
      const bar = node('div', 'mg-sweep'), marker = node('i', 'mg-marker');
      bar.append(zone('great', .5, CODE.great), zone('perfect', .5, CODE.perfect), marker);
      const pad = node('div', 'mg-pad');
      for (const a of ARROWS) { const b = button('mg-key', ARROW_ICON[a], a); b.onclick = () => { b.blur(); press(a); }; pad.append(b); }
      const space = button('mg-key space', 'SPACE'); space.onclick = () => { space.blur(); hit(); }; pad.append(space);
      el.append(row, bar, pad);
      let typed = 0, wrongAt = -9, hitAt = null;
      function press(a) {
        if (!open() || typed >= plan.arrows.length) return;
        if (a === plan.arrows[typed]) typed++; else { typed = 0; wrongAt = lastT; say('Sai phím, gõ lại từ đầu!', 'bad'); }
        if (typed === plan.arrows.length) say('Mã chuẩn! Bấm SPACE khi kim vào ô PERFECT', 'good');
      }
      function hit() {
        if (!open() || typed < plan.arrows.length) return; // SPACE before the code is in does nothing
        hitAt = lastT; const at = codeMarker(hitAt), g = gradeCode(at); say(['MISS!', 'GREAT!', 'PERFECT!'][g], g ? 'good' : 'bad'); grade(g, scoreCode(at));
      }
      return {
        render(t) {
          cells.forEach((c, i) => { c.classList.toggle('ok', i < typed); c.classList.toggle('next', i === typed && result === null); });
          row.classList.toggle('wrong', t - wrongAt < .35);
          el.classList.toggle('ready', typed === plan.arrows.length);
          marker.style.left = pct(codeMarker(hitAt ?? t)); // stops where SPACE was hit
        },
        key(e) {
          const a = KEY_ARROW[e.key];
          if (a) { if (!e.repeat) press(a); return true; }
          if (e.code === 'Space') { if (!e.repeat) hit(); return true; }
          return false;
        }
      };
    }
    function cupsGame() {
      const plan = cupsPlan(pick), stage = node('div', 'mg-stage'), pearl = node('i', 'mg-pearl');
      const cups = [0, 1, 2].map(() => stage.appendChild(node('span', 'mg-cup')));
      stage.append(pearl);
      const picks = node('div', 'mg-picks'), places = [0, 1, 2].map(k => { const b = button('mg-key', String(k + 1), `Ly số ${k + 1}`); b.onclick = () => { b.blur(); choose(k); }; return picks.appendChild(b); });
      el.append(stage, picks);
      let chosen = null;
      function choose(k) {
        if (!open() || lastT < CUPS_PICK) return;
        chosen = k; const g = gradeCups(plan, k); say(g ? 'Đúng ly có ngọc!' : 'Sai ly rồi!', g ? 'good' : 'bad'); grade(g, scoreCups(plan, k));
      }
      return {
        render(t) {
          const place = cupPlaces(plan, t), shown = t < CUPS.show || result !== null;
          cups.forEach((c, i) => { c.style.left = pct((place[i] + .5) / 3); c.classList.toggle('up', shown && (t < CUPS.show ? i === plan.pearl : true)); });
          pearl.style.left = pct((place[plan.pearl] + .5) / 3); pearl.hidden = !shown;
          const ready = t >= CUPS_PICK && result === null;
          places.forEach((b, k) => { b.disabled = !ready; b.classList.toggle('chosen', chosen === k); });
          if (result === null) say(t < CUPS.show ? 'Nhớ kỹ ngọc nằm ở đâu…' : t < CUPS_PICK ? 'Đang tráo…' : 'Chọn ly đi!');
        },
        key(e) { const k = ['1', '2', '3'].indexOf(e.key); if (k < 0) return false; if (!e.repeat) choose(k); return true; }
      };
    }
    function frogsGame() {
      const plan = frogsPlan(pick), end = frogsEnd(plan), hitList = new Set(), pond = node('div', 'mg-pond');
      const pads = Array.from({ length: 9 }, (_, cell) => {
        const b = button('mg-lily', '', `Lá sen ${cell + 1}`); b.append(node('i', 'mg-frog', '🐸'));
        tap(b, () => whack(cell));
        return pond.appendChild(b);
      });
      const score = node('div', 'mg-score', `🐸 0/${FROGS.count}`);
      el.append(pond, score);
      const upAt = (cell, t) => plan.findIndex((f, i) => f.cell === cell && !hitList.has(i) && t >= f.at && t < f.at + FROGS.up);
      function whack(cell) {
        if (!open()) return;
        const i = upAt(cell, lastT); if (i < 0) return;
        hitList.add(i); pads[cell].classList.add('bonk'); setTimeout(() => pads[cell].classList.remove('bonk'), 250);
        score.textContent = `🐸 ${hitList.size}/${FROGS.count}`;
      }
      return {
        render(t) {
          pads.forEach((p, cell) => p.classList.toggle('up', upAt(cell, t) >= 0 && result === null));
          if (result === null && (t >= end || hitList.size === FROGS.count)) {
            const g = gradeFrogs(hitList.size); say(`Đập trúng ${hitList.size}/${FROGS.count} con ếch!`, g ? 'good' : 'bad'); grade(g, scoreFrogs(hitList.size));
          }
        },
        // Keys 1–9 as on a number pad: 7 8 9 the top row.
        key(e) { const cell = NUMPAD.indexOf(e.key); if (cell < 0) return false; if (!e.repeat) whack(cell); return true; }
      };
    }
    function throwGame() {
      const plan = throwPlan(pick), field = node('div', 'mg-field'), post = node('i', 'mg-post'), ring = node('i', 'mg-ring', '🛟');
      const meter = node('div', 'mg-meter'), fill = node('i', 'mg-fill');
      post.style.left = pct(plan.post); meter.append(zone('great', plan.post, THROW.yellow), zone('perfect', plan.post, THROW.green), fill); field.append(post, ring);
      const hold = button('mg-key hold', 'Giữ để lấy lực');
      hold.onpointerdown = e => { e.preventDefault(); try { hold.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ } start(); };
      for (const ev of ['pointerup', 'pointercancel']) hold.addEventListener(ev, () => release());
      el.append(field, meter, hold);
      let heldFrom = null, power = null;
      function start() { if (open() && heldFrom === null) { heldFrom = lastT; say('Thả ra khi vạch vào ô xanh!'); } }
      function release() {
        if (heldFrom === null || result !== null) return;
        power = throwPower(lastT - heldFrom); const g = gradeThrow(plan, power);
        say(['Rơi xuống nước rồi!', 'Phao rơi sát cọc!', 'Trúng cọc!'][g], g ? 'good' : 'bad'); grade(g, scoreThrow(plan, power));
      }
      return {
        render(t) {
          if (heldFrom !== null && result === null && t >= time - .05) release(); // out of time while holding: it flies
          const now = power ?? (heldFrom === null ? 0 : throwPower(t - heldFrom));
          fill.style.width = pct(now); ring.style.left = pct(power ?? 0.04); el.classList.toggle('thrown', power !== null);
          hold.disabled = result !== null;
        },
        key(e) { if (e.code !== 'Space') return false; if (!e.repeat) start(); return true; },
        keyup(e) { if (e.code !== 'Space') return false; release(); return true; }
      };
    }
    function fishGame() {
      const plan = fishPlan(pick), water = node('div', 'mg-water'), bob = node('i', 'mg-bobber');
      water.append(node('i', 'mg-ripple'), bob, node('i', 'mg-surface'), node('i', 'mg-fishy', '🐟'));
      const pull = button('mg-key pull', 'Giật!');
      tap(pull, () => yank());
      el.append(water, pull);
      let pulledAt = null;
      function yank() {
        if (!open()) return;
        pulledAt = lastT; const rt = pulledAt - plan.bite, g = gradeFish(rt);
        say(rt < 0 ? 'Giật hụt! Cá chưa cắn câu.' : `${['Chậm quá, cá chạy mất!', 'Dính cá!', 'Cá to dính câu!'][g]} (${rt.toFixed(2)} s)`, g ? 'good' : 'bad');
        grade(g, scoreFish(rt));
      }
      return {
        render(t) {
          const gone = t >= plan.bite + FISH.slow; // the fish let go
          bob.style.translate = `0 ${pulledAt === null ? (fishDip(plan, t) * 30).toFixed(1) : -16}px`; // pulled: up out of the water
          el.classList.toggle('bite', pulledAt === null && t >= plan.bite && !gone);
          el.classList.toggle('pulled', pulledAt !== null);
          el.classList.toggle('caught', pulledAt !== null && result > 0);
          pull.disabled = result !== null;
          if (result === null) say(gone ? 'Cá chạy mất rồi…' : 'Phao chìm hẳn mới giật nhé!', gone ? 'bad' : '');
        },
        key(e) { if (e.code !== 'Space') return false; if (!e.repeat) yank(); return true; }
      };
    }
    function balloonGame() {
      const plan = balloonPlan(pick), { pass, excellent } = BALLOON, sky = node('div', 'mg-sky'), ball = node('i', 'mg-ball');
      sky.append(ball, node('i', 'mg-boom', '💥'));
      const meter = node('div', 'mg-meter'), fill = node('i', 'mg-fill'), popMark = node('i', 'mg-popmark'), marks = node('div', 'mg-marks');
      meter.append(zone('great', (pass + excellent) / 2, (excellent - pass) / 2), zone('perfect', (excellent + 1) / 2, (1 - excellent) / 2), fill, popMark);
      for (const m of [pass, excellent]) marks.appendChild(node('span', '', `${Math.round(m * 100)}%`)).style.left = pct(m);
      const pad = node('div', 'mg-pad'), pumpKey = button('mg-key pump', 'Bơm'), keepKey = button('mg-key keep', 'Chốt');
      tap(pumpKey, () => pump()); tap(keepKey, () => { if (open()) keep(); });
      pad.append(pumpKey, keepKey); el.append(sky, meter, marks, pad);
      let pumps = 0, popped = false;
      function pump() {
        if (!open()) return;
        pumps++;
        if (balloonPops(plan, balloonSize(pumps))) { popped = true; say('Bùm! Bóng nổ rồi!', 'bad'); grade(0, 0); }
      }
      // Keeps the size reached (also when time runs out with some air in it).
      function keep() {
        if (result !== null || !pumps) return;
        const size = balloonSize(pumps), g = gradeBalloon(plan, size);
        say(`${['Bóng còn bé xíu…', 'Bóng vừa đẹp!', 'Bóng to tròn quá!'][g]} (${Math.round(size * 100)}%)`, g ? 'good' : 'bad'); grade(g, scoreBalloon(plan, size));
      }
      return {
        render(t) {
          if (t >= time - .05) keep(); // out of time: it keeps what it has
          const size = balloonSize(pumps);
          ball.style.scale = (.3 + .7 * size).toFixed(3); fill.style.width = pct(size);
          el.classList.toggle('popped', popped);
          if (popped) popMark.style.left = pct(plan.pop); // the pop size shows only once it popped
          pumpKey.disabled = result !== null; keepKey.disabled = result !== null || !pumps;
          if (result === null) say(pumps ? `${Math.round(size * 100)}%: bơm tiếp hay chốt?` : 'Bơm bóng đi, coi chừng nổ!');
        },
        key(e) {
          if (e.code === 'Space') { if (!e.repeat) pump(); return true; }
          if (e.key === 'Enter') { if (!e.repeat && open()) keep(); return true; }
          return false;
        }
      };
    }
    function catchGame() {
      const plan = catchPlan(pick), end = catchEnd(plan), beach = node('div', 'mg-beach'), basket = node('i', 'mg-basket', '🧺');
      const nuts = plan.map(c => { const n = beach.appendChild(node('i', `mg-nut${c.rotten ? ' rotten' : ''}`)); n.style.left = pct((c.lane + .5) / 3); return n; });
      beach.append(basket);
      beach.onpointerdown = e => { e.preventDefault(); const box = beach.getBoundingClientRect(); move(e.clientX < box.left + box.width / 2 ? -1 : 1); };
      const pad = node('div', 'mg-pad'), left = button('mg-key', '⬅', 'Rổ sang trái'), right = button('mg-key', '➡', 'Rổ sang phải');
      tap(left, () => move(-1)); tap(right, () => move(1));
      const counter = node('div', 'mg-score');
      pad.append(left, right); el.append(beach, counter, pad);
      const landed = []; // the basket's lane as each coconut landed
      let lane = 1, moved = false, yuckAt = -9, gotAt = -9;
      // Only while coconuts still fall; a basket never moved did not play (it grades nothing).
      function move(d) { if (!open() || lastT >= end) return; lane = Math.max(0, Math.min(2, lane + d)); moved = true; }
      return {
        render(t) {
          if (open()) plan.forEach((c, i) => { if (landed[i] !== undefined || t < c.at) return; landed[i] = lane; if (lane === c.lane) { if (c.rotten) yuckAt = t; else gotAt = t; } });
          const caught = catchTally(plan, landed);
          nuts.forEach((n, i) => {
            const c = plan[i], y = 1 - (c.at - t) / CATCH.fall, missed = landed[i] !== undefined && landed[i] !== c.lane; // y: 0 at the top, 1 in the basket
            n.classList.toggle('on', y >= 0 && (landed[i] === undefined ? y < 1.3 : missed && t - c.at < .4));
            n.classList.toggle('missed', missed); n.style.top = pct(Math.min(1.1, y) * .7);
          });
          basket.style.left = pct((lane + .5) / 3); basket.classList.toggle('yuck', t - yuckAt < .35); basket.classList.toggle('got', t - gotAt < .2);
          counter.textContent = `🧺 ${caught}/${CATCH.good}`;
          left.disabled = right.disabled = result !== null;
          if (result === null && moved && t >= end) { const g = gradeCatch(caught); say(`Hứng được ${caught} quả dừa ngon!`, g ? 'good' : 'bad'); grade(g, scoreCatch(caught)); }
          else if (result === null) say(t - yuckAt < .8 ? 'Ối, dừa thối! −1' : 'Hứng dừa ngon, né dừa thối!', t - yuckAt < .8 ? 'bad' : '');
        },
        key(e) { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return false; if (!e.repeat) move(d); return true; }
      };
    }
    function numbersGame() {
      const plan = numbersPlan(pick), grid = node('div', 'mg-grid'), counter = node('div', 'mg-score'), wrongAt = plan.grid.map(() => -9);
      const cells = plan.grid.map((n, cell) => {
        const b = button('mg-num', String(n), `Số ${n}`); b.append(node('small', 'mg-hint', CELL_KEYS[cell].toUpperCase()));
        tap(b, () => choose(cell));
        return grid.appendChild(b);
      });
      el.append(grid, counter);
      let found = 0, touched = false;
      function choose(cell) {
        if (!open()) return;
        touched = true;
        if (plan.grid[cell] !== found + 1) { if (plan.grid[cell] > found) wrongAt[cell] = lastT; return; } // a found one does nothing
        if (++found === 9) finish();
      }
      function finish() {
        const g = gradeNumbers(found, lastT);
        say(found < 9 ? `Hết giờ: tìm được ${found}/9 số` : `${g === 2 ? 'Nhanh như chớp!' : 'Xong cả 9 số!'} (${lastT.toFixed(1)} s)`, g ? 'good' : 'bad');
        grade(g, scoreNumbers(found));
      }
      return {
        render(t) {
          if (result === null && touched && t >= time - .05) finish(); // out of time: what was found
          cells.forEach((b, cell) => { b.classList.toggle('done', plan.grid[cell] <= found); b.classList.toggle('wrong', t - wrongAt[cell] < .35); b.disabled = result !== null; });
          counter.textContent = found < 9 ? `Tìm số ${found + 1} · ${found}/9` : '🔢 9/9';
          if (result === null) say(found ? '' : 'Chạm 1 → 9 thật nhanh!');
        },
        // By place, not by digit: Q W E / A S D / Z X C.
        key(e) {
          const cell = e.code ? CELL_CODES.indexOf(e.code) : CELL_KEYS.indexOf(String(e.key).toLowerCase());
          if (cell < 0) return false; if (!e.repeat) choose(cell); return true;
        }
      };
    }
  }

  const api = Object.freeze({
    games: GAMES, create, rng, grace: GRACE,
    codePlan, codeMarker, gradeCode, scoreCode, cupsPlan, cupPlaces, gradeCups, scoreCups, CUPS_PICK, frogsPlan, frogsEnd, gradeFrogs, scoreFrogs,
    throwPlan, throwPower, gradeThrow, scoreThrow, fishPlan, fishDip, gradeFish, scoreFish, balloonPlan, balloonSize, balloonPops, gradeBalloon, scoreBalloon,
    catchPlan, catchEnd, catchTally, gradeCatch, scoreCatch, numbersPlan, gradeNumbers, scoreNumbers,
    tuning: Object.freeze({ CODE, CUPS, FROGS, THROW, FISH, BALLOON, CATCH, NUMBERS })
  });
  root.DuckMiniGames = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
