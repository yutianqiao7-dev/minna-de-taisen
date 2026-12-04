// ===== スマホどうしの つながり(部屋)と、スマホの 画面ボタン =====
'use strict';
const PEER_PRE = 'minna-taisen-v1-';
const NET_VER = 3; // 送り方を 変えたら ふやす(親と子で ちがうと 画面が こわれる)

// ---------- スマホの 画面ボタン(左: どこでも スティック / 右: A・B) ----------
const Phone = {
  on: false, slot: 0, mode: 'tap', col: P_COL[0], playing: true,
  stick: null, aId: null, bId: null, a: false, b: false,
  ev: { pa: false, pb: false, dp: null, st: false, tap: null, mute: false },
  lastDir: null, flashPause: 0,
  bounds() { const [x0, y0] = toLogical(0, 0), [x1, y1] = toLogical(innerWidth, innerHeight); return { x0, y0, x1, y1 }; },
  layout() {
    const B = this.bounds(), r = 108;
    return {
      B,
      A: { x: B.x1 - 175, y: B.y1 - 205, r },
      Bb: { x: B.x1 - 395, y: B.y1 - 110, r: 84 },
      stick: { x: B.x0 + 240, y: B.y1 - 230, r: 120 },
      pause: { x: B.x0 + 64, y: B.y0 + 58, r: 46 },
      mute: { x: B.x1 - 64, y: B.y0 + 58, r: 42 },
    };
  },
  padMode() { return this.mode === 'pad' && this.playing; },
  start() {
    if (this.on) return; this.on = true;
    const h = e => this.onTouch(e);
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(t => canvas.addEventListener(t, h, { passive: false }));
    // パソコンで ためすとき用(マウスで タップ)
    canvas.addEventListener('mousedown', e => { if (!this.on) return; const [x, y] = toLogical(e.clientX, e.clientY); this.press(x, y, 'mouse'); });
    addEventListener('mouseup', () => { if (this.on) this.release('mouse'); });
    canvas.addEventListener('mousemove', e => { if (this.on && this.stick && this.stick.id === 'mouse') { const [x, y] = toLogical(e.clientX, e.clientY); this.stick.x = x; this.stick.y = y; } });
  },
  onTouch(e) {
    e.preventDefault(); Audio2.unlock(); wakeUp();
    for (const t of e.changedTouches) {
      const [x, y] = toLogical(t.clientX, t.clientY);
      if (e.type === 'touchstart') this.press(x, y, t.identifier);
      else if (e.type === 'touchmove') { if (this.stick && this.stick.id === t.identifier) { this.stick.x = x; this.stick.y = y; } }
      else this.release(t.identifier);
    }
  },
  press(x, y, id) {
    const L = this.layout();
    if (dist(x, y, L.mute.x, L.mute.y) < L.mute.r + 20) { this.ev.mute = true; return; }
    if (this.padMode()) {
      if (dist(x, y, L.pause.x, L.pause.y) < L.pause.r + 24) { this.ev.st = true; this.flashPause = 0.25; return; }
      if (x < (L.B.x0 + L.B.x1) / 2) { this.stick = { id, cx: x, cy: y, x, y }; return; }
      if (dist(x, y, L.Bb.x, L.Bb.y) < L.Bb.r * 1.3) { this.bId = id; this.b = true; this.ev.pb = true; return; }
      this.aId = id; this.a = true; this.ev.pa = true; return;
    }
    this.ev.tap = [x, y];
  },
  release(id) {
    if (this.stick && this.stick.id === id) this.stick = null;
    if (this.aId === id) { this.aId = null; this.a = false; }
    if (this.bId === id) { this.bId = null; this.b = false; }
  },
  // 今の 入力(edges は 読んだら 消す)
  read() {
    let x = 0, y = 0;
    const st = this.stick;
    if (st && this.padMode()) {
      let dx = (st.x - st.cx) / 100, dy = (st.y - st.cy) / 100; const m = Math.hypot(dx, dy);
      if (m > 1) { dx /= m; dy /= m; st.cx = st.x - dx * 100; st.cy = st.y - dy * 100; } // 指に ついていく
      if (m > 0.18) { x = dx; y = dy; }
    }
    const dir = y < -0.6 ? 'up' : y > 0.6 ? 'down' : x < -0.6 ? 'left' : x > 0.6 ? 'right' : null;
    let dp = null; if (dir && dir !== this.lastDir) dp = dir; this.lastDir = dir;
    const E = this.ev, out = { x, y, a: this.padMode() && this.a, b: this.padMode() && this.b, pa: E.pa, pb: E.pb, dp, st: E.st, tap: E.tap };
    E.pa = E.pb = E.st = false; E.tap = null;
    if (!this.padMode()) { this.a = this.b = false; this.aId = this.bId = null; this.stick = null; }
    return out;
  },
  takeMute() { const m = this.ev.mute; this.ev.mute = false; return m; },
  draw(g, muted) {
    const L = this.layout(), col = this.col;
    g.save();
    // 音
    g.globalAlpha = 0.55; g.fillStyle = '#000'; g.beginPath(); g.arc(L.mute.x, L.mute.y, L.mute.r, 0, TAU); g.fill(); g.globalAlpha = 1;
    text(g, muted ? '🔇' : '🔊', L.mute.x, L.mute.y + 2, { size: 40, shadow: false });
    if (this.padMode()) {
      // 一時停止
      g.globalAlpha = this.flashPause > 0 ? 0.9 : 0.55; g.fillStyle = '#000'; g.beginPath(); g.arc(L.pause.x, L.pause.y, L.pause.r, 0, TAU); g.fill();
      g.globalAlpha = 0.9; g.fillStyle = '#fff'; g.fillRect(L.pause.x - 13, L.pause.y - 17, 9, 34); g.fillRect(L.pause.x + 4, L.pause.y - 17, 9, 34);
      // スティック
      const st = this.stick, cx = st ? st.cx : L.stick.x, cy = st ? st.cy : L.stick.y;
      g.globalAlpha = st ? 0.42 : 0.26; g.fillStyle = '#000'; g.beginPath(); g.arc(cx, cy, L.stick.r, 0, TAU); g.fill();
      g.globalAlpha = st ? 0.85 : 0.5; g.strokeStyle = col; g.lineWidth = 5; g.stroke();
      const kx = st ? clamp(st.x - st.cx, -100, 100) : 0, ky = st ? clamp(st.y - st.cy, -100, 100) : 0;
      g.globalAlpha = st ? 0.9 : 0.55; g.fillStyle = col; g.beginPath(); g.arc(cx + kx, cy + ky, 54, 0, TAU); g.fill();
      g.globalAlpha = 0.5; g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
      // A / B
      for (const [k, P, on, c] of [['A', L.A, this.a, col], ['B', L.Bb, this.b, '#8a93a8']]) {
        g.globalAlpha = on ? 0.92 : 0.5; g.fillStyle = c; g.beginPath(); g.arc(P.x, P.y, P.r * (on ? 0.94 : 1), 0, TAU); g.fill();
        g.globalAlpha = on ? 1 : 0.7; g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke();
        g.globalAlpha = 1; text(g, k, P.x, P.y + 3, { size: P.r * 0.85, en: true, col: '#fff', alpha: on ? 1 : 0.85 });
      }
    }
    g.restore();
    this.flashPause = Math.max(0, this.flashPause - 1 / 60);
  },
};

// 画面が 消えないように する
let _wake = null, _wakeT = 0;
function wakeUp() {
  const now = Date.now(); if (now - _wakeT < 5000) return; _wakeT = now;
  try { if (navigator.wakeLock && (!_wake || _wake.released)) navigator.wakeLock.request('screen').then(w => _wake = w).catch(() => { }); } catch (e) { }
  try { const d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen && matchMedia('(pointer: coarse)').matches) d.requestFullscreen({ navigationUI: 'hide' }).catch(() => { }); } catch (e) { }
}

// 長い データは 小分けにして 送る(1つ 16KB まで)
function sendBin(conn, u8) {
  const CH = 15000;
  try {
    if (u8.length < CH) { const m = new Uint8Array(u8.length + 1); m[0] = 1; m.set(u8, 1); conn.send(m.buffer); return; }
    for (let i = 0; i < u8.length; i += CH) {
      const part = u8.subarray(i, i + CH), m = new Uint8Array(part.length + 1);
      m[0] = i + CH >= u8.length ? 3 : 2; m.set(part, 1); conn.send(m.buffer);
    }
  } catch (e) { }
}
function sendJSON(conn, o) { try { if (conn && conn.open) conn.send(JSON.stringify(o)); } catch (e) { } }
function buffered(conn) { const dc = conn.dataChannel; return (dc ? dc.bufferedAmount : 0) + (conn.bufferSize || 0) * 16000; }

// ---------- 部屋 ----------
const Room = {
  role: 'local', code: '', peer: null, err: '', status: '',
  slots: [null, null, null, null], // 親: slots[0] = 'host', 子は { conn, enc, live, inp, name }
  joins: [], lastSend: 0, qr: null, onChange: null, stat: { bytes: 0, frames: 0, skip: 0 },
  url() { return location.origin + location.pathname + '?room=' + this.code; },
  humans() { let n = 0; for (const s of this.slots) if (s) n++; return n; },
  isHuman(p) { return !!this.slots[p]; },
  live() { let n = 0; for (const s of this.slots) if (s && s !== 'host' && s.live) n++; return n; },

  // ===== 親 =====
  host(onReady) {
    this.role = 'host'; Stream.role = 'host'; this.slots[0] = 'host';
    phoneLabels();
    if (!window.Peer) { this.err = 'つなぐための 部品が よみこめませんでした(インターネットに つながっているか 確かめてね)'; onReady && onReady(false); return; }
    const open = tries => {
      let code = ''; try { code = sessionStorage.getItem('taisen_room') || ''; } catch (e) { }
      if (!/^\d{4}$/.test(code) || tries > 0) code = String(1000 + Math.floor(Math.random() * 9000));
      try { sessionStorage.setItem('taisen_room', code); } catch (e) { }
      this.code = code;
      const peer = new Peer(PEER_PRE + code); this.peer = peer;
      peer.on('open', () => { this.err = ''; this.makeQR(); onReady && onReady(true); onReady = null; this.changed(); });
      peer.on('connection', c => this.accept(c));
      peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) { try { peer.reconnect(); } catch (e) { } } }, 1500));
      peer.on('error', e => {
        if (e.type === 'unavailable-id' && tries < 6) { peer.destroy(); open(tries + 1); return; }
        if (e.type === 'peer-unavailable') return;
        this.err = 'つながりに 問題が おきました(' + e.type + ')'; this.changed();
        if (onReady) { onReady(false); onReady = null; }
      });
    };
    open(0);
    setInterval(() => this.keepAlive(), 2000);
  },
  makeQR() {
    if (!window.QRCode) return;
    const div = document.createElement('div'); div.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(div);
    try { new QRCode(div, { text: this.url(), width: 220, height: 220, colorDark: '#10122a', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M }); } catch (e) { }
    this.qr = div.querySelector('canvas');
  },
  accept(conn) {
    conn.on('open', () => {
      let slot = -1;
      for (let i = 1; i < 4; i++) if (!this.slots[i]) { slot = i; break; }
      if (slot < 0) { sendJSON(conn, { t: 'full' }); setTimeout(() => conn.close(), 800); return; }
      const C = { conn, enc: new Stream.Enc(), live: false, inp: { x: 0, y: 0, a: false, b: false, pa: false, pb: false, dp: null, st: false, tap: null }, last: Date.now() };
      this.slots[slot] = C;
      sendJSON(conn, { t: 'slot', slot, code: this.code, v: NET_VER });
      this.joins.push(C);
      conn.on('data', d => this.fromClient(C, d));
      const gone = () => { const i = this.slots.indexOf(C); if (i > 0) { this.slots[i] = null; Stream.clients = this.live(); this.changed(); Audio2.sfx('draw'); } };
      conn.on('close', gone); conn.on('error', gone);
      Audio2.sfx('ok'); this.changed();
    });
  },
  fromClient(C, d) {
    C.last = Date.now();
    if (typeof d !== 'string') return;
    let m; try { m = JSON.parse(d); } catch (e) { return; }
    if (m.t === 'in') {
      const I = C.inp;
      I.x = +m.x || 0; I.y = +m.y || 0; I.a = !!m.a; I.b = !!m.b;
      if (m.pa) I.pa = true; if (m.pb) I.pb = true; if (m.dp) I.dp = m.dp; if (m.st) I.st = true;
      if (m.tap) I.tap = m.tap;
    }
  },
  changed() {
    // メニューにいる間は 番号を つめる(1P 2P 3P …)
    if (this.role === 'host' && !App.match) this.compact();
    if (this.onChange) this.onChange();
  },
  compact() {
    const list = this.slots.filter(s => s && s !== 'host');
    const before = this.slots.slice();
    this.slots = ['host', list[0] || null, list[1] || null, list[2] || null];
    this.slots.forEach((s, i) => { if (s && s !== 'host' && before.indexOf(s) !== i) sendJSON(s.conn, { t: 'slot', slot: i, code: this.code }); });
  },
  // 親の pads に 子の 入力を まぜる
  mergeInput() {
    for (let i = 1; i < 4; i++) {
      const C = this.slots[i]; if (!C || C === 'host') continue;
      const I = C.inp, P = pads[i];
      if (I.x || I.y) { P.x = I.x; P.y = I.y; }
      P.a = P.a || I.a; P.b = P.b || I.b;
      if (I.pa) P.pa = true; if (I.pb) P.pb = true; if (I.dp) P.dirPressed = P.dirPressed || I.dp; if (I.st) P.start = true;
      if (I.tap) { touch.any = true; touch.tapPos = I.tap; }
      I.pa = I.pb = I.st = false; I.dp = null; I.tap = null;
    }
  },
  // 子に 見せる 状態: [ボタンの出し方, 人数, COMか(1P〜4P)]
  meta() {
    const M = App.match;
    const mode = App.paused || !M || M.state === 'result' ? 'tap' : 'pad';
    const n = M ? M.opt.n : 4, com = [0, 1, 2, 3].map(p => M ? (M.opt.com[p] ? 1 : 0) : 0);
    return [mode, n, com];
  },
  // 1フレームの 終わり(親)
  tick(now, sending) {
    if (this.role !== 'host') return;
    if (sending) {
      const meta = this.meta();
      for (let i = 1; i < 4; i++) {
        const C = this.slots[i]; if (!C || !C.live || !C.conn.open) continue;
        const withMain = buffered(C.conn) < 180000;
        const data = Stream.encodeFrame(C.enc, withMain, meta); sendBin(C.conn, data);
        this.stat.bytes += data.length; this.stat.frames++; if (!withMain) this.stat.skip++;
      }
      Stream.afterSend(); this.lastSend = now;
    }
    // 新しく 来た子に 今の 裏キャンバスを 送る(送ったばかりの ときだけ。二重に ならないように)
    if (this.joins.length && (sending || !Stream.clients)) {
      for (const C of this.joins) {
        if (!C.conn.open || this.slots.indexOf(C) < 0) continue;
        sendBin(C.conn, Stream.encodeJoin(C.enc)); C.live = true;
      }
      this.joins.length = 0; Stream.clients = this.live();
    }
  },
  keepAlive() {
    const now = Date.now();
    for (let i = 1; i < 4; i++) {
      const C = this.slots[i]; if (!C || C === 'host') continue;
      if (now - C.last > 12000) { try { C.conn.close(); } catch (e) { } this.slots[i] = null; Stream.clients = this.live(); this.changed(); }
    }
  },

  // ===== 子 =====
  join(code, ui) {
    this.role = 'client'; Stream.role = 'client'; this.code = code; phoneLabels();
    const dec = new Stream.Dec(ctx); this.dec = dec;
    dec.onAudio = a => Stream.playAudio(a);
    if (!window.Peer) { ui('つなぐための 部品が よみこめませんでした'); return; }
    this.status = 'つないでいます…';
    let conn = null, chunks = [], gotSlot = false;
    const peer = new Peer(); this.peer = peer;
    const dial = () => {
      if (peer.destroyed) return;
      if (peer.disconnected) { try { peer.reconnect(); } catch (e) { } setTimeout(dial, 2000); return; }
      if (conn) { try { conn.close(); } catch (e) { } }
      conn = peer.connect(PEER_PRE + code, { reliable: true, serialization: 'raw' }); this.conn = conn;
      conn.on('open', () => { this.status = ''; this.lastRecv = Date.now(); });
      conn.on('data', d => {
        this.lastRecv = Date.now();
        if (typeof d === 'string') {
          let m; try { m = JSON.parse(d); } catch (e) { return; }
          if (m.v !== undefined && m.v !== NET_VER) { this.status = '親と 子で ページの 新しさが ちがいます。両方の ページを 読みこみなおしてね'; this.full = true; try { conn.close(); } catch (e) { } return; }
          if (m.t === 'slot') { Phone.slot = m.slot; Phone.col = P_COL[m.slot]; if (!gotSlot) { gotSlot = true; ui(null); } }
          if (m.t === 'full') { this.status = 'この部屋は もう いっぱいです(4人まで)'; this.full = true; }
          return;
        }
        const u = new Uint8Array(d instanceof ArrayBuffer ? d : d.buffer || d);
        const k = u[0];
        if (k === 1) dec.feed(u.subarray(1));
        else { chunks.push(u.slice(1)); if (k === 3) { dec.feed(Stream.u8cat(chunks)); chunks = []; } }
      });
      const gone = () => {
        if (this.conn !== conn || this.full) return;
        this.status = '親の スマホとの つながりが 切れました。つなぎなおしています…';
        chunks = []; dec.latest = null; dec.cnv.clear(); dec.str = []; dec.obj = [];
        if (!this.full) setTimeout(dial, 2500);
      };
      conn.on('close', gone); conn.on('error', gone);
    };
    peer.on('open', dial);
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') { this.status = 'へや「' + code + '」が 見つかりません。あいことばを 確かめてね(さがしつづけます…)'; if (!gotSlot) ui('へや「' + code + '」が 見つかりません。あいことばを 確かめてね'); setTimeout(dial, 3000); return; }
      this.status = 'つながりに 問題が おきました(' + e.type + ')';
    });
    setInterval(() => { if (conn && conn.open && Date.now() - this.lastRecv > 12000) { try { conn.close(); } catch (e) { } } }, 3000);
    this.lastIn = 0; this.lastInStr = '';
    requestAnimationFrame(t => this.clientFrame(t));
  },
  clientFrame(now) {
    requestAnimationFrame(t => this.clientFrame(t));
    const dec = this.dec, meta = dec.meta;
    if (meta) { Phone.mode = meta[0]; Phone.playing = Phone.slot < meta[1] && !meta[2][Phone.slot]; }
    if (Phone.takeMute()) { App.muted = !App.muted; Audio2.setMute(App.muted); }
    // 入力を 親へ(変わったときと、0.1秒ごと)
    const I = Phone.read();
    if (this.conn && this.conn.open) {
      const s = JSON.stringify({ t: 'in', x: +I.x.toFixed(3), y: +I.y.toFixed(3), a: I.a, b: I.b, pa: I.pa, pb: I.pb, dp: I.dp, st: I.st, tap: I.tap && [Math.round(I.tap[0]), Math.round(I.tap[1])] });
      if (s !== this.lastInStr || now - this.lastIn > 100) { this.conn.send(s); this.lastInStr = s; this.lastIn = now; }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const base = [VIEW.s, 0, 0, VIEW.s, VIEW.ox, VIEW.oy];
    const ok = dec.draw(ctx, base);
    ctx.setTransform(...base);
    if (ok) Phone.draw(ctx, App.muted);
    // 自分が 何P か
    if (ok && Phone.padMode()) {
      const L = Phone.layout();
      const bx = L.pause.x, by = L.pause.y + 92;
      ctx.globalAlpha = 0.85; roundRect(ctx, bx - 46, by - 24, 92, 48, 24); ctx.fillStyle = Phone.col; ctx.fill(); ctx.globalAlpha = 1;
      ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
      text(ctx, P_NAME[Phone.slot], bx, by + 2, { size: 32, en: true, col: '#fff', shadow: false });
    }
    if (!ok || this.status) {
      if (!ok) { ctx.fillStyle = '#0b0a18'; ctx.fillRect(-400, -200, W + 800, H + 400); }
      text(ctx, this.status || 'つないでいます…', W / 2, ok ? 120 : H / 2, { size: 46, col: '#fff', stroke: 8, strokeCol: '#000', maxW: W - 100 });
      if (!ok && !this.status) text(ctx, 'へや ' + this.code, W / 2, H / 2 + 90, { size: 36, col: '#ffe9a8' });
    }
  },
};

// スマホでは キーの 名前の かわりに 画面ボタンの 名前を 出す
function phoneLabels() {
  for (let p = 0; p < 4; p++) KEY_LABEL[p] = { move: 'スティック', a: 'A', b: 'B' };
}
