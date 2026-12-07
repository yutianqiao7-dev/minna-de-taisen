// ===== 共通の土台: 画面・入力・画像・パーティクル・試合の流れ =====
'use strict';
const W = 1920, H = 1080;
const TAU = Math.PI * 2;
const P_COL = ['#ff4b4b', '#3c9dff', '#3fd85a', '#ffc21f'];
const P_COL_LIGHT = ['#ffb0a8', '#a8d4ff', '#b4f5be', '#ffe7a0'];
const P_NAME = ['1P', '2P', '3P', '4P'];
const MAXP = 4;
// プレイヤーの名前(COM のときは COM)
function pname(opt, p) { return opt && opt.com && opt.com[p] ? (opt.com.filter(Boolean).length > 1 ? 'COM' + (p + 1) : 'COM') : P_NAME[p]; }
const FONT = '"M PLUS Rounded 1c","Hiragino Maru Gothic ProN","Yu Gothic UI","Meiryo",sans-serif';
const FONT_EN = '"Russo One","M PLUS Rounded 1c","Arial Black",sans-serif';

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const easeOutBack = t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---------- 画面 ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let VIEW = { s: 1, ox: 0, oy: 0, dpr: 1 };
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px';
  const s = Math.min(canvas.width / W, canvas.height / H);
  VIEW = { s, ox: (canvas.width - W * s) / 2, oy: (canvas.height - H * s) / 2, dpr };
}
addEventListener('resize', resize); resize();

// ---------- 画像 ----------
const IMG = {};
function loadImages(names) {
  return Promise.all(names.map(n => new Promise(res => {
    const [key, file] = Array.isArray(n) ? n : [n, n + '.png'];
    const im = new Image(); im.onload = () => { IMG[key] = im; res(); }; im.onerror = () => { console.warn('画像なし', file); res(); };
    im.src = 'img/' + file;
  })));
}
// 画像を1色で塗りつぶしたもの(影・被弾の白など)
const _tintCache = new Map();
function tinted(img, color, blur = 0) {
  const k = img.src + color + blur;
  if (_tintCache.has(k)) return _tintCache.get(k);
  const pad = blur * 2;
  const c = document.createElement('canvas'); c.width = img.width + pad * 2; c.height = img.height + pad * 2;
  const g = c.getContext('2d');
  if (blur) g.filter = `blur(${blur}px)`;
  g.drawImage(img, pad, pad);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  c.pad = pad;
  _tintCache.set(k, c); return c;
}
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------- 入力 ----------
const KEYMAP = [
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], a: ['KeyF', 'Space'], b: ['KeyG'] },
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], a: ['Period', 'Enter'], b: ['Slash', 'IntlRo'] },
  { up: ['KeyI'], down: ['KeyK'], left: ['KeyJ'], right: ['KeyL'], a: ['KeyU'], b: ['KeyO'] },
  { up: ['Numpad8'], down: ['Numpad5', 'Numpad2'], left: ['Numpad4'], right: ['Numpad6'], a: ['Numpad0'], b: ['NumpadDecimal', 'NumpadEnter'] },
];
const KEY_LABEL = [
  { move: 'W A S D', a: 'F', b: 'G' },
  { move: '↑ ← ↓ →', a: '.', b: '/' },
  { move: 'I J K L', a: 'U', b: 'O' },
  { move: 'テンキー8456', a: 'テンキー0', b: 'テンキー.' },
];
const keys = new Set();
const pressedKeys = new Set();
addEventListener('keydown', e => {
  if (!e.repeat) pressedKeys.add(e.code);
  keys.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote'].includes(e.code) || e.code.startsWith('Numpad')) e.preventDefault();
  Audio2.unlock();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// タッチ(タブレット用の画面ボタン)
const touch = { on: false, sticks: [null, null, null, null], btn: [0, 1, 2, 3].map(() => ({ a: false, b: false })), ids: new Map(), any: false };
function toLogical(x, y) { return [(x * VIEW.dpr - VIEW.ox) / VIEW.s, (y * VIEW.dpr - VIEW.oy) / VIEW.s]; }
const TOUCH_LAYOUT2 = [
  { stick: [190, 860], a: [520, 930], b: [430, 800] },
  { stick: [1730, 860], a: [1400, 930], b: [1490, 800] },
];
// 3〜4人のときは四すみ(1P 左下・2P 右下・3P 左上・4P 右上)
const TOUCH_LAYOUT4 = [
  { stick: [170, 880], a: [470, 960], b: [400, 840] },
  { stick: [1750, 880], a: [1450, 960], b: [1520, 840] },
  { stick: [170, 200], a: [470, 120], b: [400, 240] },
  { stick: [1750, 200], a: [1450, 120], b: [1520, 240] },
];
function touchLayout() { const n = App.match ? App.match.opt.n : 2; return n > 2 ? TOUCH_LAYOUT4 : TOUCH_LAYOUT2; }
function touchHit(x, y) {
  const LS = touchLayout();
  for (let p = 0; p < LS.length; p++) {
    const L = LS[p];
    if (dist(x, y, L.a[0], L.a[1]) < 75) return { p, kind: 'a' };
    if (dist(x, y, L.b[0], L.b[1]) < 62) return { p, kind: 'b' };
    if (dist(x, y, L.stick[0], L.stick[1]) < 190) return { p, kind: 'stick' };
  }
  return null;
}
function onTouch(e) {
  e.preventDefault(); if (typeof Phone !== 'undefined' && Phone.on) return;
  touch.on = true; Audio2.unlock();
  for (const t of e.changedTouches) {
    const [x, y] = toLogical(t.clientX, t.clientY);
    if (e.type === 'touchstart') {
      const h = touchHit(x, y);
      touch.any = true; touch.tapPos = [x, y];
      if (!h) continue;
      touch.ids.set(t.identifier, h);
      if (h.kind === 'stick') touch.sticks[h.p] = { cx: touchLayout()[h.p].stick[0], cy: touchLayout()[h.p].stick[1], x, y };
      else { touch.btn[h.p][h.kind] = true; touch.btnPressed = touch.btnPressed || []; touch.btnPressed.push([h.p, h.kind]); }
    } else {
      const h = touch.ids.get(t.identifier); if (!h) continue;
      if (e.type === 'touchmove') { if (h.kind === 'stick' && touch.sticks[h.p]) { touch.sticks[h.p].x = x; touch.sticks[h.p].y = y; } }
      else { touch.ids.delete(t.identifier); if (h.kind === 'stick') touch.sticks[h.p] = null; else touch.btn[h.p][h.kind] = false; }
    }
  }
}
['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(t => canvas.addEventListener(t, onTouch, { passive: false }));
let mouse = { x: 0, y: 0, click: false, moved: false };
canvas.addEventListener('mousemove', e => { const [x, y] = toLogical(e.clientX, e.clientY); mouse.x = x; mouse.y = y; mouse.moved = true; });
canvas.addEventListener('mousedown', e => { const [x, y] = toLogical(e.clientX, e.clientY); mouse.x = x; mouse.y = y; mouse.click = true; Audio2.unlock(); });

class Pad {
  constructor(i) { this.i = i; this.x = 0; this.y = 0; this.a = false; this.b = false; this.pa = false; this.pb = false; this.prev = {}; this.cpu = null; this.dirPressed = null; this.start = false; }
}
const pads = [new Pad(0), new Pad(1), new Pad(2), new Pad(3)];
let _gpPrev = [{}, {}, {}, {}];
function pollInput() {
  const gps = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(g => g && g.connected);
  for (let i = 0; i < MAXP; i++) {
    const P = pads[i], K = KEYMAP[i];
    const kd = arr => arr.some(k => keys.has(k));
    const kp = arr => arr.some(k => pressedKeys.has(k));
    let x = (kd(K.right) ? 1 : 0) - (kd(K.left) ? 1 : 0);
    let y = (kd(K.down) ? 1 : 0) - (kd(K.up) ? 1 : 0);
    let a = kd(K.a), b = kd(K.b);
    let pa = kp(K.a), pb = kp(K.b), start = false;
    let dp = null;
    if (kp(K.up)) dp = 'up'; else if (kp(K.down)) dp = 'down'; else if (kp(K.left)) dp = 'left'; else if (kp(K.right)) dp = 'right';
    const g = gps[i];
    if (g) {
      const bt = n => g.buttons[n] && g.buttons[n].pressed;
      let gx = g.axes[0] || 0, gy = g.axes[1] || 0;
      if (Math.hypot(gx, gy) < 0.25) { gx = 0; gy = 0; }
      if (bt(14)) gx = -1; if (bt(15)) gx = 1; if (bt(12)) gy = -1; if (bt(13)) gy = 1;
      if (gx || gy) { x = gx; y = gy; }
      const ga = bt(0) || bt(7), gb = bt(1) || bt(2) || bt(6);
      const prev = _gpPrev[i];
      if (ga && !prev.a) pa = true; if (gb && !prev.b) pb = true;
      if (bt(9) && !prev.st) start = true;
      const ddir = gy < -0.5 ? 'up' : gy > 0.5 ? 'down' : gx < -0.5 ? 'left' : gx > 0.5 ? 'right' : null;
      if (ddir && ddir !== prev.dir) dp = dp || ddir;
      _gpPrev[i] = { a: ga, b: gb, st: bt(9), dir: ddir };
      a = a || ga; b = b || gb;
    }
    const st = touch.sticks[i];
    if (st) {
      let dx = (st.x - st.cx) / 90, dy = (st.y - st.cy) / 90;
      const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
      if (m > 0.2) { x = dx; y = dy; }
    }
    if (touch.btn[i].a) a = true; if (touch.btn[i].b) b = true;
    if (touch.btnPressed) for (const [p, k] of touch.btnPressed) if (p === i) { if (k === 'a') pa = true; else pb = true; }
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    Object.assign(P, { x, y, a, b, pa, pb, dirPressed: dp, start });
  }
  touch.btnPressed = null;
  // スマホ: 親は 自分の 画面ボタンを 1P に、子の スマホの 入力を 2P〜4P に まぜる
  if (typeof Phone !== 'undefined' && Phone.on && Room.role !== 'client') {
    const I = Phone.read(), P = pads[0];
    if (I.x || I.y) { P.x = I.x; P.y = I.y; }
    P.a = P.a || I.a; P.b = P.b || I.b;
    if (I.pa) P.pa = true; if (I.pb) P.pb = true; if (I.dp) P.dirPressed = P.dirPressed || I.dp; if (I.st) P.start = true;
    if (I.tap) { touch.any = true; touch.tapPos = I.tap; }
  }
  if (typeof Room !== 'undefined' && Room.role === 'host') Room.mergeInput();
}
// タップ(またはクリック)した場所
function tapAt() { return touch.any ? touch.tapPos : mouse.click ? [mouse.x, mouse.y] : null; }
const inRect = (pt, [x, y, w, h]) => pt && pt[0] > x && pt[0] < x + w && pt[1] > y && pt[1] < y + h;
const online = () => typeof Room !== 'undefined' && Room.role !== 'local';
function anyPressed() { return pads.some(p => p.pa) || pressedKeys.has('Enter') || pressedKeys.has('Space'); }
function anyDir() { for (const p of pads) if (p.dirPressed) return p.dirPressed; return null; }

// ---------- 画面効果 ----------
const FX = {
  shakeT: 0, shakeA: 0, flashA: 0, flashCol: '#fff', slow: 1, slowT: 0,
  shake(a, t = 0.35) { if (a > this.shakeA * (this.shakeT > 0 ? 1 : 0)) { this.shakeA = a; } this.shakeT = Math.max(this.shakeT, t); },
  flash(a = 0.6, col = '#fff') { this.flashA = Math.max(this.flashA, a); this.flashCol = col; },
  slowmo(f, t) { this.slow = f; this.slowT = t; },
  update(dt) {
    this.shakeT = Math.max(0, this.shakeT - dt); if (this.shakeT <= 0) this.shakeA = 0;
    this.flashA = Math.max(0, this.flashA - dt * 2.2);
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 1; }
  },
  offset() { if (!this.shakeT) return [0, 0]; const a = this.shakeA * Math.min(1, this.shakeT / 0.35); return [rand(-a, a), rand(-a, a)]; },
};

// ---------- パーティクル ----------
// kind: 'glow'(加算の光) 'smoke'(煙) 'spark'(線の火花) 'debris'(破片・画像の切れ端) 'ring'(衝撃の輪) 'confetti'
class Particles {
  constructor() { this.list = []; }
  add(o) {
    const p = Object.assign({ x: 0, y: 0, vx: 0, vy: 0, life: 1, t: 0, size: 10, grow: 0, col: '#fff', kind: 'glow', drag: 0, g: 0, rot: 0, vr: 0, alpha: 1, layer: 1 }, o);
    p.max = p.life; this.list.push(p); return p;
  }
  burst(x, y, n, f) { for (let i = 0; i < n; i++) this.add(Object.assign({ x, y }, f(i))); }
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const d = Math.pow(1 - p.drag, dt * 60);
      p.vx *= d; p.vy *= d; p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.size += p.grow * dt;
      if (p.floor !== undefined && p.y > p.floor) { p.y = p.floor; p.vy *= -0.4; p.vx *= 0.7; p.vr *= 0.6; }
    }
  }
  draw(g, layer = 1) {
    for (const p of this.list) {
      if (p.layer !== layer) continue;
      const k = 1 - p.t / p.max; const a = p.alpha * (p.fadeIn ? Math.min(1, p.t / p.fadeIn) : 1);
      const s = Math.max(0.1, p.size);
      if (p.kind === 'glow') {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = a * k;
        g.drawImage(glowSprite(p.col), p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.kind === 'smoke') {
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = a * k * k;
        g.drawImage(smokeSprite(p.col), p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.kind === 'spark') {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = a * k; g.strokeStyle = p.col; g.lineWidth = s * k + 0.5; g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); g.stroke();
      } else if (p.kind === 'ring') {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = a * k; g.strokeStyle = p.col; g.lineWidth = (p.lw || 8) * k;
        g.beginPath(); g.arc(p.x, p.y, s, 0, TAU); g.stroke();
      } else if (p.kind === 'debris' || p.kind === 'confetti') {
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = a * Math.min(1, k * 3);
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        if (p.kind === 'confetti') g.scale(1, Math.cos(p.t * 9 + p.size));
        if (p.img) g.drawImage(p.img, p.sx, p.sy, p.sw, p.sh, -s / 2, -s / 2, s, s * p.sh / p.sw);
        else { g.fillStyle = p.col; g.fillRect(-s / 2, -s / 3, s, s * 0.66); }
        g.restore();
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  clear() { this.list.length = 0; }
}
const _glowCache = {}, _smokeCache = {};
const hex6 = c => /^#[0-9a-f]{3}$/i.test(c) ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c;
function glowSprite(col) {
  if (_glowCache[col]) return _glowCache[col];
  const key = col; col = hex6(col);
  const c = makeCanvas(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, col); gr.addColorStop(0.5, col + '55'); gr.addColorStop(1, col + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return _glowCache[key] = c;
}
function smokeSprite(col) {
  if (_smokeCache[col]) return _smokeCache[col];
  const key = col; col = hex6(col);
  const c = makeCanvas(128, 128), g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = 64 + rand(-22, 22), y = 64 + rand(-22, 22), r = rand(18, 38);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col + 'aa'); gr.addColorStop(1, col + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  return _smokeCache[key] = c;
}

// ---------- 文字 ----------
function text(g, s, x, y, o = {}) {
  g.save();
  g.font = `${o.weight || 900} ${o.size || 40}px ${o.en ? FONT_EN : FONT}`;
  g.textAlign = o.align || 'center'; g.textBaseline = o.base || 'middle';
  if (o.alpha !== undefined) g.globalAlpha = o.alpha;
  if (o.maxW) { const mw = g.measureText(s).width; if (mw > o.maxW) g.font = `${o.weight || 900} ${(o.size || 40) * o.maxW / mw}px ${o.en ? FONT_EN : FONT}`; }
  if (o.shadow !== false) { g.shadowColor = o.shadowCol || 'rgba(0,0,0,0.55)'; g.shadowBlur = o.blur ?? 10; g.shadowOffsetY = o.sy ?? 4; }
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.stroke; g.strokeStyle = o.strokeCol || '#000'; g.strokeText(s, x, y); g.shadowColor = 'transparent'; }
  if (o.grad) { const gr = g.createLinearGradient(0, y - (o.size || 40) / 2, 0, y + (o.size || 40) / 2); o.grad.forEach((c, i) => gr.addColorStop(i / (o.grad.length - 1), c)); g.fillStyle = gr; }
  else g.fillStyle = o.col || '#fff';
  g.fillText(s, x, y);
  g.restore();
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function panel(g, x, y, w, h, o = {}) {
  g.save();
  roundRect(g, x, y, w, h, o.r ?? 22);
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, o.top || 'rgba(30,36,58,0.92)'); gr.addColorStop(1, o.bot || 'rgba(12,14,26,0.92)');
  g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
  g.lineWidth = o.lw || 3; g.strokeStyle = o.border || 'rgba(255,255,255,0.16)'; g.stroke();
  g.restore();
}

// ラウンドの始めに頭上へ出す目印
function playerTag(g, p, x, y, M) {
  if (!M || !(M.state === 'intro' || (M.state === 'play' && M.t < 1.5) || M.state === 'ready')) return;
  const a = M.state === 'play' ? 1 - M.t / 1.5 : 1, bob = Math.sin(performance.now() / 150) * 6;
  const name = pname(M.opt, p), w = name.length > 3 ? 130 : 104;
  g.save(); g.globalAlpha = a;
  roundRect(g, x - w / 2, y - 70 + bob, w, 50, 25); g.fillStyle = (M.game.pcol ? M.game.pcol(p) : P_COL[p]); g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
  g.beginPath(); g.moveTo(x - 12, y - 22 + bob); g.lineTo(x + 12, y - 22 + bob); g.lineTo(x, y - 6 + bob); g.closePath(); g.fillStyle = '#fff'; g.fill();
  g.restore();
  text(g, name, x, y - 45 + bob, { size: 30, en: true, col: '#fff', alpha: a, shadow: false });
}

// ---------- 試合の流れ(準備OK → ラウンド → 結果) ----------
// game は { title, rounds(勝利に必要な数), help:[[1P用の文],...], resetRound(), updatePlay(dt), drawWorld(g), drawHud(g), roundWinner() } を持つ
class Match {
  constructor(game, opt) {
    this.game = game; this.opt = opt; this.n = opt.n;
    this.sides = game.sides || opt.n;
    this.score = new Array(this.sides).fill(0); this.round = 0;
    this.state = 'ready'; this.t = 0; this.ready = opt.com.slice(0, opt.n); this.winner = -1; this.menuSel = 0;
  }
  sideCol(s) { return this.game.sideCol ? this.game.sideCol(s) : P_COL[s]; }
  sideLight(s) { return this.game.sideLight ? this.game.sideLight(s) : P_COL_LIGHT[s]; }
  sideName(s) { return this.game.sideName ? this.game.sideName(s) : pname(this.opt, s); }
  update(dt) {
    this.t += dt;
    const G = this.game;
    if (this.state === 'ready') {
      for (let i = 0; i < this.n; i++) if (pads[i].pa && !this.ready[i]) { this.ready[i] = true; Audio2.sfx('ok'); }
      // スマホの 部屋で ぬけた人は 待たない
      if (online()) for (let i = 1; i < this.n; i++) if (!this.ready[i] && !Room.isHuman(i)) this.ready[i] = true;
      if (this.ready.every(Boolean) && this.t > 0.3) { this.state = 'readyGo'; this.t = 0; }
      G.updateIdle && G.updateIdle(dt);
    } else if (this.state === 'readyGo') {
      if (this.t > 0.6) this.startRound();
    } else if (this.state === 'intro') {
      const L = G.introLen || 3;
      if (L === 3) { const n = Math.floor(this.t); if (n !== this._lastN && n <= 3) { this._lastN = n; Audio2.sfx(n < 3 ? 'count' : 'go'); } }
      G.updateIntro ? G.updateIntro(dt) : null;
      if (this.t >= L) { this.state = 'play'; this.t = 0; if (L !== 3) Audio2.sfx('go'); }
    } else if (this.state === 'play') {
      G.updatePlay(dt);
      const w = G.roundWinner();
      if (w !== null) { this.roundWin = w; this.state = 'roundEnd'; this.t = 0; if (w >= 0) this.score[w]++; Audio2.sfx(w >= 0 ? 'roundwin' : 'draw'); }
    } else if (this.state === 'roundEnd') {
      G.updatePlay(dt, true);
      if (this.t > (G.roundEndLen || 3.2)) {
        const need = G.rounds, w = this.score.findIndex(s => s >= need);
        if (w >= 0) { this.state = 'result'; this.t = 0; this.winner = w; Audio2.bgm(null); Audio2.sfx('fanfare'); }
        else this.startRound();
      }
    } else if (this.state === 'result') {
      G.updateResult ? G.updateResult(dt) : G.updatePlay(dt, true);
      if (this.t > 1.2) {
        if (anyDir()) { this.menuSel ^= 1; Audio2.sfx('move'); }
        const tp = tapAt();
        for (let i = 0; i < 2; i++) if (inRect(tp, [W / 2 + (i === 0 ? -230 : 230) - 190, 930 - 46, 380, 92])) { this.menuSel = i; pads[0].pa = true; }
        if (pads.some(p => p.pa)) { Audio2.sfx('ok'); if (this.menuSel === 0) App.startGame(this.opt.id, this.opt); else App.toMenu(); }
      }
    }
  }
  startRound() {
    this.round++; this.state = 'intro'; this.t = 0; this._lastN = -1;
    this.game.resetRound(this.round);
    if (this.round === 1) Audio2.bgm(this.game.bgm);
  }
  draw(g) {
    const G = this.game, t = this.t;
    if (this.state === 'ready' || this.state === 'readyGo') this.drawReady(g);
    else if (this.state === 'intro' && G.introLen) {
      const k = easeOutBack(Math.min(1, t * 3)), a = Math.min(1, (G.introLen - t) * 3);
      text(g, G.introLabel ? G.introLabel(this) : 'ROUND ' + this.round, W / 2, H / 2 - 40, { size: 150 * k, en: true, col: '#fff', stroke: 14, strokeCol: '#123', alpha: a });
      text(g, G.introSub || 'KICK OFF', W / 2, H / 2 + 90, { size: 60 * k, en: true, grad: ['#e9ffd0', '#6dff6a', '#00b84a'], stroke: 8, strokeCol: '#002a10', alpha: a });
    }
    else if (this.state === 'intro') {
      const n = Math.floor(t), f = t - n;
      if (n === 0 && f < 0.95) {
        const label = this.score.every(s => s === G.rounds - 1) ? 'FINAL ROUND' : 'ROUND ' + this.round;
        const k = easeOutBack(Math.min(1, f * 3));
        g.save(); g.fillStyle = 'rgba(0,0,0,' + 0.35 * (1 - f) + ')'; g.fillRect(0, 0, W, H); g.restore();
        text(g, label, W / 2, H / 2, { size: 150 * k, en: true, grad: ['#fff6c8', '#ffb238', '#ff6a00'], stroke: 14, strokeCol: '#2a1200', alpha: Math.min(1, (1 - f) * 4) });
      } else if (n >= 1 && n < 3) {
        if (n === 1) text(g, 'READY?', W / 2, H / 2, { size: 130 * (1 + 0.15 * (1 - f)), en: true, col: '#fff', stroke: 12, strokeCol: '#123', alpha: 1 - f * 0.5 });
        if (n === 2 && f > 0.6) text(g, 'GO!', W / 2, H / 2, { size: 200 * easeOutBack(Math.min(1, (f - 0.6) * 4)), en: true, grad: ['#e9ffd0', '#6dff6a', '#00b84a'], stroke: 16, strokeCol: '#002a10' });
      }
    } else if (this.state === 'play' && t < 0.6) {
      text(g, 'GO!', W / 2, H / 2, { size: 200 + t * 300, en: true, grad: ['#e9ffd0', '#6dff6a', '#00b84a'], stroke: 16, strokeCol: '#002a10', alpha: 1 - t / 0.6 });
    } else if (this.state === 'roundEnd') {
      const w = this.roundWin, d0 = G.roundTextDelay || 0.5;
      if (t > d0) {
        const a = Math.min(1, (t - d0) * 3);
        g.save(); g.globalAlpha = a * 0.8;
        const gr = g.createLinearGradient(0, H / 2 - 140, 0, H / 2 + 140);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, H / 2 - 140, W, 280); g.restore();
        const s = G.roundLabel ? G.roundLabel(w) : w < 0 ? 'DRAW' : this.sideName(w) + ' WIN!';
        text(g, s, W / 2, H / 2 - 10, { size: 140 * easeOutBack(Math.min(1, (t - d0) * 2.5)), en: true, col: w < 0 ? '#ddd' : '#fff', stroke: 14, strokeCol: w < 0 ? '#333' : this.sideCol(w), alpha: a, maxW: W - 100 });
        this.drawScorePips(g, W / 2, H / 2 + 95, a);
      }
    } else if (this.state === 'result') this.drawResult(g);
  }
  drawScorePips(g, x, y, a = 1) {
    const need = this.game.rounds;
    g.save(); g.globalAlpha = a;
    const pip = (px, s, on) => {
      g.beginPath(); g.arc(px, y, 15, 0, TAU);
      g.fillStyle = on ? this.sideCol(s) : 'rgba(255,255,255,0.15)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.stroke();
      if (on) { g.globalCompositeOperation = 'lighter'; g.drawImage(glowSprite(this.sideCol(s)), px - 34, y - 34, 68, 68); g.globalCompositeOperation = 'source-over'; }
    };
    if (need > 6) {
      // 点数が多いときは まるの かわりに 数字で
      if (this.sides === 2) {
        for (let p = 0; p < 2; p++) text(g, '' + this.score[p], x + (p === 0 ? -110 : 110), y, { size: 64, en: true, col: this.sideCol(p), stroke: 6, strokeCol: '#0a0a14' });
        text(g, 'VS', x, y, { size: 36, en: true, col: '#fff' });
      } else {
        const gw = 220, tw = this.sides * gw;
        for (let s = 0; s < this.sides; s++) {
          const gx = x - tw / 2 + s * gw;
          text(g, this.sideName(s), gx + 60, y, { size: 30, en: true, col: this.sideCol(s), maxW: 100 });
          text(g, '' + this.score[s], gx + 150, y, { size: 50, en: true, col: '#fff', stroke: 5, strokeCol: this.sideCol(s) });
        }
      }
      text(g, need + (this.game.unit || 'ラウンド') + ' 先取', x, y + 56, { size: 26, col: 'rgba(255,255,255,0.75)' });
    } else if (this.sides === 2) {
      for (let p = 0; p < 2; p++) for (let i = 0; i < need; i++) pip(x + (p === 0 ? -1 : 1) * (60 + i * 46), p, i < this.score[p]);
      text(g, 'VS', x, y, { size: 36, en: true, col: '#fff' });
    } else {
      const gw = 100 + need * 40, gap = 40, tw = this.sides * gw + (this.sides - 1) * gap;
      for (let s = 0; s < this.sides; s++) {
        const gx = x - tw / 2 + s * (gw + gap);
        text(g, this.sideName(s), gx + 40, y, { size: 30, en: true, col: this.sideCol(s), maxW: 84 });
        for (let i = 0; i < need; i++) pip(gx + 100 + i * 40, s, i < this.score[s]);
      }
    }
    g.restore();
  }
  drawReady(g) {
    const G = this.game, n = this.n;
    g.save(); g.fillStyle = 'rgba(5,8,18,0.72)'; g.fillRect(0, 0, W, H); g.restore();
    text(g, G.title, W / 2, 130, { size: 92, grad: ['#ffffff', '#ffe28a', '#ffb000'], stroke: 12, strokeCol: '#2b1600' });
    text(g, G.sub || '', W / 2, 215, { size: 34, col: '#dfe8ff' });
    const gap = n === 2 ? 100 : 36, w = n === 2 ? 720 : (W - 140 - gap * (n - 1)) / n, x0 = (W - (w * n + gap * (n - 1))) / 2, sc = w / 720;
    for (let p = 0; p < n; p++) {
      const x = x0 + p * (w + gap), y = 280, h = 560;
      const col = G.pcol ? G.pcol(p) : P_COL[p];
      panel(g, x, y, w, h, { border: col + 'cc', lw: 4 });
      const cpu = this.opt.com[p];
      text(g, pname(this.opt, p), x + 40 * sc + 20, y + 58, { size: 56 * Math.max(0.75, sc), en: true, col, align: 'left' });
      if (G.portrait) { g.save(); g.translate(x + w - 100 * sc - 20, y + 70); g.scale(Math.max(0.7, sc), Math.max(0.7, sc)); G.portrait(g, p, 0, 0); g.restore(); }
      const lines = G.help(p, cpu);
      let yy = y + 150;
      const kw = Math.max(150, 210 * sc), step = n === 2 ? 78 : 70;
      for (const [k, v] of lines) {
        roundRect(g, x + 24, yy - 28, kw, 56, 14); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fill();
        text(g, k, x + 24 + kw / 2, yy, { size: 28, col: '#fff', shadow: false, maxW: kw - 12 });
        text(g, v, x + 40 + kw, yy, { size: n === 2 ? 32 : 26, col: '#e8eeff', align: 'left', shadow: false, maxW: w - kw - 56 });
        yy += step;
      }
      const ok = this.ready[p];
      const bx = x + w / 2, by = y + h - 56, bw = Math.min(460, w - 40);
      roundRect(g, bx - bw / 2, by - 34, bw, 68, 34);
      g.fillStyle = ok ? col : 'rgba(255,255,255,0.08)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = ok ? '#fff' : 'rgba(255,255,255,0.4)'; g.stroke();
      const blink = 0.6 + 0.4 * Math.sin(performance.now() / 200);
      text(g, ok ? (cpu ? 'COM 準備OK' : '準備OK!') : `${KEY_LABEL[p].a} で準備OK`, bx, by, { size: 32, col: '#fff', alpha: ok ? 1 : blink, maxW: bw - 24 });
    }
    text(g, G.rule || '', W / 2, 920, { size: 34, col: '#ffe9a8', maxW: W - 120 });
    text(g, online() ? 'みんな 自分の スマホの A ボタンで 準備OK    左上の Ⅱ: メニューに もどる' : 'ゲームパッドは Aボタンで準備OK    Esc: メニューにもどる    M: 音のオン/オフ', W / 2, 1010, { size: online() ? 32 : 26, col: 'rgba(255,255,255,0.6)' });
  }
  drawResult(g) {
    const t = this.t, w = this.winner, col = this.sideCol(w), light = this.sideLight(w);
    g.save(); g.globalAlpha = Math.min(1, t * 2) * 0.82; g.fillStyle = '#05060c'; g.fillRect(0, 0, W, H); g.restore();
    g.save(); g.globalCompositeOperation = 'lighter';
    const a0 = Math.min(1, t * 1.5);
    g.globalAlpha = a0 * 0.9; g.drawImage(glowSprite(col), W / 2 - 620, 430 - 520, 1240, 1040);
    g.globalAlpha = a0 * 0.5; g.drawImage(glowSprite('#ffffff'), W / 2 - 260, 430 - 260, 520, 520);
    for (let i = 0; i < 3; i++) {
      const rr = ((t * 160 + i * 230) % 700) + 60;
      g.globalAlpha = a0 * 0.35 * (1 - rr / 760); g.strokeStyle = light; g.lineWidth = 6;
      g.beginPath(); g.arc(W / 2, 430, rr, 0, TAU); g.stroke();
    }
    g.restore();
    if (!this.conf) this.conf = new Particles();
    if (Math.random() < 0.9) for (let i = 0; i < 3; i++) this.conf.add({ kind: 'confetti', x: rand(0, W), y: -20, vx: rand(-60, 60), vy: rand(160, 340), vr: rand(-8, 8), size: rand(12, 22), life: 5, col: pick([col, light, '#ffffff', '#ffd23a']), drag: 0.01 });
    this.conf.update(1 / 60); this.conf.draw(g);
    const k = easeOutBack(Math.min(1, t * 1.6));
    if (this.game.portrait) { g.save(); g.translate(W / 2, 420); g.scale(k * 2.2, k * 2.2); (this.game.sidePortrait || this.game.portrait)(g, w, 0, 0); g.restore(); }
    text(g, this.sideName(w) + ' の勝ち!', W / 2, 660, { size: 130 * k, grad: ['#fff', light, col], stroke: 14, strokeCol: '#0a0a14', maxW: W - 120 });
    this.drawScorePips(g, W / 2, 790, Math.min(1, t * 2));
    if (t > 1.2) {
      const items = ['もう一回', 'メニューへ'];
      items.forEach((s, i) => {
        const x = W / 2 + (i === 0 ? -230 : 230), y = 930, sel = this.menuSel === i;
        roundRect(g, x - 190, y - 46, 380, 92, 46);
        g.fillStyle = sel ? '#ffd24a' : 'rgba(255,255,255,0.1)'; g.fill();
        g.lineWidth = 3; g.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,0.4)'; g.stroke();
        text(g, s, x, y, { size: 42, col: sel ? '#2a1a00' : '#fff', shadow: !sel });
      });
    }
  }
}

// ---------- 自分たちで決めるルール ----------
// 各ゲームは rules: [{ key, label, opts: [[値, '表示'], ...], def }] を持つ。全ゲーム共通で COM の強さもある。
const COMMON_RULES = [{ key: 'com', label: 'COMの強さ', opts: [[0, 'よわい'], [1, 'ふつう'], [2, 'つよい']], def: 1 }];
// 数字の決まりは { key, label, num: [さいしょう, さいだい, きざみ], unit: '点', zero: 'なし', def } と書く。＋−で えらべる
const _ruleDefsCache = {};
function ruleDefs(id) {
  if (_ruleDefsCache[id]) return _ruleDefsCache[id];
  const defs = ((GAMES[id] && GAMES[id].rules) || []).concat(COMMON_RULES);
  for (const d of defs) if (d.num && !d.opts) {
    const [a, b, st] = d.num; d.opts = [];
    for (let v = a; v <= b + 1e-9; v = Math.round((v + (st || 1)) * 1000) / 1000) d.opts.push([v, v === 0 && d.zero ? d.zero : v + (d.unit || '')]);
  }
  if (GAMES[id]) _ruleDefsCache[id] = defs;
  return defs;
}
// ラウンドの まる(n が多いときは「2/7」の数字にする)。cx(i) は i 番目の まるの x
function roundPips(g, n, got, col, cx, y, r, max = 6) {
  if (n <= max) {
    for (let i = 0; i < n; i++) { g.beginPath(); g.arc(cx(i), y, r, 0, TAU); g.fillStyle = i < got ? col : 'rgba(255,255,255,0.14)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.stroke(); }
    return;
  }
  g.beginPath(); g.arc(cx(0), y, r, 0, TAU); g.fillStyle = got ? col : 'rgba(255,255,255,0.14)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.stroke();
  text(g, got + '/' + n, cx(1.9), y + 1, { size: r * 2.3, en: true, col: '#fff' });
}
// 残機(のこりの いのち): 小さな絵 と ×のこり
function livesBadge(g, x, y, left, im, n, col) {
  const w = 34, h = im ? w * im.height / im.width : w;
  if (im) g.drawImage(im, left ? x : x - w, y - h / 2, w, h);
  text(g, '×' + n, left ? x + w + 4 : x - w - 4, y + 1, { size: 26, en: true, col: col || '#fff', align: left ? 'left' : 'right' });
}
function defaultRules(id) { const R = {}; for (const d of ruleDefs(id)) R[d.key] = d.def; return R; }
const _rulesCache = {};
function loadRules(id) {
  if (_rulesCache[id]) return Object.assign({}, _rulesCache[id]);
  const R = defaultRules(id);
  try {
    const s = JSON.parse(localStorage.getItem('taisen_rules_' + id) || '{}');
    for (const d of ruleDefs(id)) if (d.opts.some(o => o[0] === s[d.key])) R[d.key] = s[d.key];
  } catch (e) { }
  _rulesCache[id] = Object.assign({}, R);
  return R;
}
function saveRules(id, R) { _rulesCache[id] = Object.assign({}, R); try { localStorage.setItem('taisen_rules_' + id, JSON.stringify(R)); } catch (e) { } }
function ruleLabel(id, key, v) { const d = ruleDefs(id).find(d => d.key === key); const o = d && d.opts.find(o => o[0] === v); return o ? o[1] : String(v); }
// 決まりが ふだんと ちがうものだけ の 一覧(メニューのカードに出す)
function changedRules(id, R) { return ruleDefs(id).filter(d => R[d.key] !== d.def).map(d => d.label + ': ' + ruleLabel(id, d.key, R[d.key])); }
// COM の強さ: よわい は 反応を おそくして 動きを にぶくする。つよい は ai.strong を立て、各 AI が 手かげんを やめる
function comLevel(ai, lv) {
  if (!ai) return ai;
  if (lv >= 2) { ai.strong = true; return ai; }
  if (lv !== 0) return ai;
  const think = ai.think.bind(ai), q = [], out = { x: 0, y: 0, a: false, b: false, pa: false, pb: false, jump: false };
  let t = 0;
  ai.think = (dt, ...rest) => {
    t += dt;
    q.push([t, Object.assign({}, think(dt, ...rest))]);
    let cur = null;
    while (q.length && q[0][0] <= t - 0.2) cur = q.shift()[1];
    out.pa = false; out.pb = false; out.jump = false;
    if (cur) {
      Object.assign(out, cur);
      out.x *= 0.72; out.y *= 0.72;
      if (out.pa && Math.random() < 0.4) out.pa = false;
    }
    return out;
  };
  return ai;
}

// ---------- アプリ本体 ----------
const GAMES = {};
const App = {
  scene: null, match: null, t: 0, muted: false,
  fade: 1,
  toMenu() { Audio2.engineStop(); Audio2.bgm('menu'); this.match = null; this.scene = Menu; Menu.enter(); FX.slow = 1; this.fade = 1; touch.any = false; },
  startGame(id, opt) {
    opt = Object.assign({}, opt);
    const info = GAMES[id];
    opt.n = clamp(opt.n || 2, 2, MAXP);
    if (info.counts && !info.counts.includes(opt.n)) opt.n = info.counts.filter(c => c <= opt.n).pop() || info.counts[0];
    if (!opt.com || opt.com.length < opt.n) opt.com = Array.from({ length: opt.n }, (_, p) => !!(opt.demo || (opt.cpu && p > 0)));
    opt.com = opt.com.slice(0, opt.n);
    opt.rules = Object.assign(loadRules(id), opt.rules || {});
    const game = GAMES[id].create(opt);
    this.match = new Match(game, Object.assign({}, opt, { id }));
    game.match = this.match;
    this.scene = { update: dt => this.match.update(dt), draw: g => { game.draw(g); this.match.draw(g); } };
    Audio2.bgm(null); Audio2.engineStop(); this.fade = 1;
  },
};
let last = performance.now();
const PAUSE_BTN = [[W / 2 - 430, 640, 400, 110], [W / 2 + 30, 640, 400, 110]];
function frame(now) {
  requestAnimationFrame(frame);
  let dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  const phone = typeof Phone !== 'undefined' && Phone.on;
  if (phone) { const m = Room.meta(); Phone.mode = m[0]; Phone.playing = true; }
  pollInput();
  if (pressedKeys.has('KeyM') || (phone && Phone.takeMute())) { App.muted = !App.muted; Audio2.setMute(App.muted); }
  const tp = App.paused ? tapAt() : null;
  if (pressedKeys.has('Escape') || pads.some(p => p.start) || inRect(tp, PAUSE_BTN[1])) {
    if (App.match) { if (App.paused || App.match.state === 'ready' || App.match.state === 'result') { App.paused = false; App.toMenu(); } else { App.paused = true; Audio2.sfx('move'); } }
  } else if (App.paused && (pads.some(p => p.pa) || inRect(tp, PAUSE_BTN[0]))) { App.paused = false; Audio2.sfx('ok'); pads.forEach(p => p.pa = false); touch.any = false; }
  FX.update(dt);
  const gdt = dt * FX.slow;
  if (App.scene && !App.paused) App.scene.update(gdt, dt);
  else if (App.paused) Audio2.engineStop();
  pressedKeys.clear(); mouse.click = false; if (App.match) touch.any = false;

  // 子の スマホへ 送るフレーム(多くても 1秒に 60回)
  const sending = typeof Room !== 'undefined' && Room.role === 'host' && Stream.clients > 0 && now - Room.lastSend >= 15;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(VIEW.s, 0, 0, VIEW.s, VIEW.ox, VIEW.oy);
  if (sending) Stream.beginMain(ctx);
  const [sx, sy] = FX.offset();
  ctx.save(); ctx.translate(sx, sy);
  ctx.save(); ctx.beginPath(); ctx.rect(-40, -40, W + 80, H + 80); ctx.clip();
  try { if (App.scene) App.scene.draw(ctx); } catch (e) { console.error(e); }
  ctx.restore();
  if (App.fade > 0) { ctx.fillStyle = `rgba(0,0,0,${App.fade})`; ctx.fillRect(-10, -10, W + 20, H + 20); App.fade = Math.max(0, App.fade - dt * 3); }
  if (FX.flashA > 0) { ctx.globalAlpha = FX.flashA; ctx.fillStyle = FX.flashCol; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  ctx.restore();
  if (App.paused && App.match) drawPause(ctx);
  if (sending) Stream.endMain();
  // ここから下は この端末だけ
  if (phone) Phone.draw(ctx, App.muted);
  else {
    if (touch.on && App.match) drawTouchUI(ctx);
    if (App.muted) text(ctx, '🔇', W - 40, 40, { size: 30 });
  }
  if (typeof Room !== 'undefined') Room.tick(now, sending);
}
function drawPause(g) {
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(-400, -200, W + 800, H + 400);
  text(g, 'ポーズ中', W / 2, H / 2 - 120, { size: 110, col: '#fff', stroke: 10, strokeCol: '#000' });
  text(g, online() ? 'A ボタンか「つづける」で もどる' : '攻撃ボタン(F . U テンキー0 / Aボタン)でつづける     Esc でメニューにもどる', W / 2, H / 2 - 10, { size: 36, col: '#ffe9a8' });
  ['つづける', 'メニューへ'].forEach((s, i) => {
    const [x, y, w, h] = PAUSE_BTN[i];
    roundRect(g, x, y, w, h, 55); g.fillStyle = i ? 'rgba(255,255,255,0.12)' : '#ffd24a'; g.fill();
    g.lineWidth = 3; g.strokeStyle = i ? 'rgba(255,255,255,0.5)' : '#fff'; g.stroke();
    text(g, s, x + w / 2, y + h / 2 + 2, { size: 46, col: i ? '#fff' : '#2a1a00', shadow: !!i });
  });
}
function drawTouchUI(g) {
  g.save();
  const LS = touchLayout();
  for (let p = 0; p < App.match.opt.n; p++) {
    if (App.match.opt.com[p]) continue;
    const L = LS[p], st = touch.sticks[p];
    g.globalAlpha = 0.35; g.fillStyle = '#000'; g.beginPath(); g.arc(L.stick[0], L.stick[1], 110, 0, TAU); g.fill();
    g.globalAlpha = 0.6; g.strokeStyle = P_COL[p]; g.lineWidth = 4; g.stroke();
    const kx = st ? clamp(st.x - st.cx, -90, 90) : 0, ky = st ? clamp(st.y - st.cy, -90, 90) : 0;
    g.fillStyle = P_COL[p]; g.beginPath(); g.arc(L.stick[0] + kx, L.stick[1] + ky, 48, 0, TAU); g.fill();
    for (const [k, r] of [['a', 75], ['b', 62]]) {
      g.globalAlpha = touch.btn[p][k] ? 0.85 : 0.45; g.fillStyle = k === 'a' ? P_COL[p] : '#666';
      g.beginPath(); g.arc(L[k][0], L[k][1], r, 0, TAU); g.fill();
      text(g, k.toUpperCase(), L[k][0], L[k][1], { size: 44, en: true, shadow: false });
    }
  }
  g.restore();
}
