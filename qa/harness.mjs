import { Window } from 'happy-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const site = resolve(import.meta.dirname, '../dist');

export function loadGame(saved = {}, options = {}) {
  const errors = [];
  const window = new Window({
    url: options.url || `http://localhost/?kingo=${process.env.QA_KINGO || 'comeback'}`, width: 1440, height: 1000, // ?kingo: a calm kì ngộ (chaos-v12) every race, so no test meets a random big rule (QA_KINGO=<id> runs another)
    settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true }
  });
  window.addEventListener('error', event => { errors.push(event.error || event.message); event.preventDefault(); });
  for (const [key, value] of Object.entries(saved)) window.localStorage.setItem(key, value);
  const sourceHtml = options.html ?? readFileSync(resolve(site, 'index.html'), 'utf8');
  const scripts = [...sourceHtml.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>[\s\S]*?<\/script>/gi)].map(match => match[1].split('?')[0]); // ?v=<build> only busts browser caches
  const html = sourceHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<link\b[^>]*>/gi, '');
  window.document.write(html);
  window.document.close();

  let now = options.now ?? 0, nextId = 1; // options.now: start on another page's clock (tabs share the wall clock)
  const raf = new Map(), timers = new Map(), observers = [];
  // happy-dom windows share Node's Performance object. Shadow it per window;
  // mutating its now() would reset another restored window's race clock.
  Object.defineProperty(window, 'performance', { configurable: true, value: Object.create(window.performance, { now: { configurable: true, value: () => now } }) });
  const origin = Date.parse('2026-11-04T05:00:00.000Z');
  const NativeDate = window.Date;
  window.Date = class extends NativeDate { static now() { return origin + now; } };
  window.requestAnimationFrame = fn => { const id = nextId++; raf.set(id, fn); return id; };
  window.cancelAnimationFrame = id => raf.delete(id);
  window.setTimeout = (fn, delay = 0, ...args) => { const id = nextId++; timers.set(id, { fn, due: now + Number(delay), args, interval: 0 }); return id; };
  window.setInterval = (fn, delay = 0, ...args) => { const id = nextId++; timers.set(id, { fn, due: now + Number(delay), args, interval: Math.max(1, Number(delay)) }); return id; };
  window.clearTimeout = window.clearInterval = id => timers.delete(id);
  window.ResizeObserver = class { constructor(callback) { this.callback = callback; } observe(target) { observers.push(() => this.callback([{ target }])); } unobserve() {} disconnect() {} };
  window.HTMLElement.prototype.getBoundingClientRect = function () { return { x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 500, width: 800, height: 500, toJSON() {} }; };
  window.HTMLElement.prototype.scrollIntoView = function () {};
  window.HTMLElement.prototype.scrollTo = function ({ top = 0 } = {}) { this.scrollTop = top; };
  if (window.HTMLDialogElement) {
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')); };
  }
  options.beforeScripts?.(window);
  for (const filename of scripts) {
    if (!/^[a-z0-9.-]+\.js$/i.test(filename)) throw Error(`Unexpected script path ${filename}`);
    // Tests never reach the real Firebase: without its config, rooms use the BroadcastChannel.
    const offline = filename === 'room-config.js' ? 'window.VIT_DUA_FIREBASE = null;' : null;
    window.eval(options.scripts?.[filename] ?? offline ?? readFileSync(resolve(site, filename), 'utf8'));
  }
  observers.forEach(fn => fn());

  const $ = id => window.document.getElementById(id);
  // frames = false: a background tab (time passes and timers run, but no animation frames).
  const advance = (milliseconds, step = 100, frames = true) => {
    const end = now + milliseconds;
    while (now < end) {
      now = Math.min(end, now + step);
      let guard = 1000;
      while (guard--) {
        const due = [...timers].filter(([, timer]) => timer.due <= now).sort((a, b) => a[1].due - b[1].due)[0];
        if (!due) break;
        const [id, timer] = due;
        if (timer.interval) timer.due += timer.interval; else timers.delete(id);
        if (typeof timer.fn === 'function') timer.fn(...timer.args); else window.eval(String(timer.fn));
      }
      if (guard < 0) throw Error('Timer loop did not settle.');
      if (!frames) continue;
      const callbacks = [...raf.values()]; raf.clear();
      callbacks.forEach(fn => fn(now));
    }
  };
  const click = selector => {
    const element = selector.startsWith('#') || selector.includes('[') || selector.includes('.') ? window.document.querySelector(selector) : $(selector);
    if (!element) throw Error(`Missing control ${selector}`);
    if (element.disabled) throw Error(`Disabled control ${selector}`);
    element.click();
    return element;
  };
  const fill = (id, value) => { const element = $(id); if (!element) throw Error(`Missing input ${id}`); element.value = value; element.dispatchEvent(new window.Event('input', { bubbles: true })); element.dispatchEvent(new window.Event('change', { bubbles: true })); };
  const storage = () => Object.fromEntries(Array.from({ length: window.localStorage.length }, (_, index) => { const key = window.localStorage.key(index); return [key, window.localStorage.getItem(key)]; }));
  return { window, $, click, fill, advance, errors, storage, raf, timers, now: () => now, close: () => window.happyDOM.abort() };
}

// Long river: happy-dom lays nothing out, so give the river a view and the strip map a width (clientWidth), the world a width (offsetWidth) and,
// optionally, the runway a rect width. The stubs land on HTMLElement.prototype, which happy-dom shares between windows:
// call the returned restore once the pages are closed.
export function sizeRiver(window, { view = 800, world = 2080, runway = 0, map = view - 24 } = {}) {
  const P = window.HTMLElement.prototype, saved = ['offsetWidth', 'clientWidth'].map(k => [k, Object.getOwnPropertyDescriptor(P, k)]);
  Object.defineProperty(P, 'offsetWidth', { configurable: true, get() { return this.classList?.contains('river-world') ? world : 0; } });
  Object.defineProperty(P, 'clientWidth', { configurable: true, get() { return this.id === 'river' ? view : this.classList?.contains('race-map') ? map : 0; } });
  if (runway) { const rect = P.getBoundingClientRect; P.getBoundingClientRect = function () { const r = rect.call(this); return this.classList?.contains('runway') ? { ...r, width: runway, right: r.left + runway } : r; }; }
  return () => saved.forEach(([k, d]) => d ? Object.defineProperty(P, k, d) : delete P[k]);
}

// chaos-v11: a player at the mini game open on their page, playing one step of it, sometimes well and sometimes not:
// arrows and SPACE for the Audition code, 1–3 for the cups, taps on the frogs, SPACE held then let go for the throw.
// Returns false when no game is open there.
const ARROW_OF = { '⬆': 'ArrowUp', '⬇': 'ArrowDown', '⬅': 'ArrowLeft', '➡': 'ArrowRight' };
export function playMiniGame(game, rnd) {
  const doc = game.window.document, card = doc.getElementById('quiz-card'), el = card && !card.hidden && card.querySelector('.mini-game');
  if (!el) return false;
  const press = (code, key, type = 'keydown') => doc.body.dispatchEvent(new game.window.KeyboardEvent(type, { code, key, bubbles: true }));
  if (el.classList.contains('mg-code')) {
    const next = el.querySelector('.mg-arrow.next');
    if (next && rnd() < .5) { const k = rnd() < .85 ? ARROW_OF[next.textContent] : 'ArrowLeft'; press(k, k); }
    else if (el.classList.contains('ready') && rnd() < .2) press('Space', ' ');
  } else if (el.classList.contains('mg-cups')) {
    if (el.querySelector('.mg-picks .mg-key:not(:disabled)') && rnd() < .3) { const d = String(1 + Math.floor(rnd() * 3)); press(`Digit${d}`, d); }
  } else if (el.classList.contains('mg-frogs')) {
    for (const pad of el.querySelectorAll('.mg-lily.up')) if (rnd() < .6) pad.dispatchEvent(new game.window.Event('pointerdown', { bubbles: true, cancelable: true }));
  } else if (el.classList.contains('mg-throw') && rnd() < .3) press('Space', ' ', rnd() < .5 ? 'keydown' : 'keyup');
  // chaos-v12's games: yank on a bite, pump and stop, walk the basket, tap the numbers in turn
  else if (el.classList.contains('mg-fish')) { if (el.classList.contains('bite') && rnd() < .5) press('Space', ' '); }
  else if (el.classList.contains('mg-balloon') && rnd() < .3) press('Space', ' ', rnd() < .5 ? 'keydown' : 'keyup');
  else if (el.classList.contains('mg-catch') && rnd() < .3) { const k = rnd() < .5 ? 'ArrowLeft' : 'ArrowRight'; press(k, k); }
  else if (el.classList.contains('mg-numbers') && rnd() < .5) {
    const found = el.querySelectorAll('.mg-num.done').length, b = [...el.querySelectorAll('.mg-num')].find(x => x.firstChild?.textContent === String(found + 1));
    b?.dispatchEvent(new game.window.Event('pointerdown', { bubbles: true, cancelable: true }));
  }
  return true;
}
