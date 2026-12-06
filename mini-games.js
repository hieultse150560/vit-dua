(function (root) {
  'use strict';
  // chaos-v11 mini games, played on a player's own page in their duck's quiz slot. The race says which game, its `pick`
  // (which seeds the layout here: the same on every page) and how long it lasts. The page judges the play and hands one
  // grade to `onGrade` (0 miss, 1 pass, 2 excellent); the engine turns it into a speed rune or the sky's punishment.
  // The clock is the race's own (seconds since the game opened), so slow motion slows a game down too.
  const GAMES = Object.freeze({
    quiz: { name: 'Đố vui', icon: '🧠', doing: 'đang giải đố', how: 'chọn đúng để tăng tốc, sai là trời phạt' },
    code: { name: 'Mã Audition', icon: '💃', doing: 'đang gõ mã Audition', how: 'gõ đúng dãy mũi tên, rồi bấm SPACE khi kim vào ô PERFECT' },
    cups: { name: 'Tráo ly', icon: '🥚', doing: 'đang dò ly tìm ngọc', how: 'nhớ ly có ngọc, nhìn theo lúc tráo rồi chọn ly (1, 2, 3)' },
    frogs: { name: 'Đập ếch', icon: '🐸', doing: 'đang đập ếch', how: 'chạm vào ếch khi nó nhô lên: 6 con là xuất sắc' },
    throw: { name: 'Ném phao', icon: '🛟', doing: 'đang ném phao', how: 'giữ SPACE hoặc giữ nút để lấy lực, thả ra khi vạch vào ô xanh' }
  });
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
  const CUPS = Object.freeze({ show: 1, swap: 0.42, swaps: 6 }), CUPS_PICK = CUPS.show + CUPS.swap * CUPS.swaps;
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
  const FROGS = Object.freeze({ count: 7, first: 0.4, every: 0.68, up: 0.95, excellent: 6, pass: 3 });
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

  const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (cls, text, label) => { const b = node('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };
  const pct = x => `${(x * 100).toFixed(2)}%`;
  // A band `half` either side of `mid` on a 0–1 bar.
  const zone = (cls, mid, half) => { const z = node('i', `mg-zone ${cls}`); z.style.left = pct(Math.max(0, mid - half)); z.style.width = pct(Math.min(1, mid + half) - Math.max(0, mid - half)); return z; };

  // One game for one player: its element, render(t) each frame, key/keyup(e, t) (true when the game took the key) and
  // the grade once given. `given` (a grade already sent, e.g. before a reload) shows the game as played.
  function create(game, pick, { time, given = null, onGrade }) {
    let result = given, lastT = 0;
    const grade = g => { if (result !== null) return; result = g; onGrade(g); };
    const open = () => result === null && lastT < time;
    const el = node('div', `mini-game mg-${game}`), feedback = node('div', 'mg-feedback', given === null ? '' : 'Đã gửi kết quả.');
    const make = { code: codeGame, cups: cupsGame, frogs: frogsGame, throw: throwGame }[game];
    if (!make) throw new RangeError(`Trò chơi không hợp lệ: ${game}`);
    const play = make();
    el.append(feedback); el.dataset.pick = String(pick);
    return {
      el,
      get result() { return result; },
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
        hitAt = lastT; const g = gradeCode(codeMarker(hitAt)); say(['MISS!', 'GREAT!', 'PERFECT!'][g], g ? 'good' : 'bad'); grade(g);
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
        chosen = k; const g = gradeCups(plan, k); say(g ? 'Đúng ly có ngọc!' : 'Sai ly rồi!', g ? 'good' : 'bad'); grade(g);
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
        b.onpointerdown = e => { e.preventDefault(); whack(cell); };
        b.onclick = e => { b.blur(); if (e.detail === 0) whack(cell); }; // a keyboard click (a pointer one already whacked)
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
            const g = gradeFrogs(hitList.size); say(`Đập trúng ${hitList.size}/${FROGS.count} con ếch!`, g ? 'good' : 'bad'); grade(g);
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
        say(['Rơi xuống nước rồi!', 'Phao rơi sát cọc!', 'Trúng cọc!'][g], g ? 'good' : 'bad'); grade(g);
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
  }

  const api = Object.freeze({ games: GAMES, create, rng, codePlan, codeMarker, gradeCode, cupsPlan, cupPlaces, gradeCups, CUPS_PICK, frogsPlan, frogsEnd, gradeFrogs, throwPlan, throwPower, gradeThrow, tuning: Object.freeze({ CODE, CUPS, FROGS, THROW }) });
  root.DuckMiniGames = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
