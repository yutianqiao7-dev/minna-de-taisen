// ===== メニュー画面と起動 =====
'use strict';
const MENU_GAMES = [
  { id: 'tank', name: 'タンク・デュエル', desc: 'かべで はねる たまで 戦車バトル', col: '#ff9c3a' },
  { id: 'bomb', name: 'ボム・パニック', desc: 'ばくだんを しかけて ふきとばせ', col: '#ffd34a' },
  { id: 'soccer', name: 'ぷにぷにサッカー', desc: 'スライムで サッカー! 4人は2対2', col: '#6dff8a' },
  { id: 'sumo', name: 'おしだしアリーナ', desc: 'ぶつかって 溶岩に おとせ', col: '#ff6a3a' },
  { id: 'race', name: 'グランプリ・レース', desc: 'ドリフトと ニトロで 3周勝負', col: '#5ad0ff' },
  { id: 'hockey', name: 'エアホッケー', desc: 'パックを 打ちあう 2人用', col: '#c08aff' },
  { id: 'paint', name: 'ぬりぬりバトル', desc: 'ローラーで 床を ぬりまくれ', col: '#ff5aa8' },
  { id: 'gems', name: 'ジュエル・ラッシュ', desc: '洞くつで 宝石を あつめろ', col: '#5ef0d0' },
  { id: 'bike', name: 'ひかりのバイク', desc: '光のかべで 相手を とじこめろ', col: '#40e8ff' },
  { id: 'tiles', name: 'スカイ・パネル', desc: 'のった床が くずれる! 落ちるな', col: '#ffb070' },
  { id: 'tag', name: 'ばくだん おにごっこ', desc: 'ボムを タッチで おしつけろ', col: '#ff7a5a' },
  { id: 'snow', name: 'ゆきがっせん', desc: '雪玉を 投げあって たおせ', col: '#a8d8ff' },
];
const MCOLS = 4, MROWS = Math.ceil(MENU_GAMES.length / MCOLS);
// スマホ(タッチ・部屋あそび)のときは 大きな画面にする
function bigUI() { return online() || (typeof Phone !== 'undefined' && Phone.on) || (window.matchMedia && matchMedia('(pointer: coarse)').matches); }
const Menu = {
  sel: 0, n: 2, com: 0, row: 0, t: 0, sparks: new Particles(), hover: -1, mapSeed: 0, ed: null, sheet: null,
  enter() { this.t = 0; if (online()) { Room.compact(); this.syncHumans(); } },
  // スマホの 部屋: つながっている人数に 合わせる
  syncHumans() { const h = Room.humans(); if (h !== this._h) { this._h = h; this.n = clamp(h, 2, 4); } },
  counts(i) { return GAMES[MENU_GAMES[i].id].counts || [2]; },
  // 選んでいるゲームで実際に使う人数と COM の数
  eff(i = this.sel) {
    const cs = this.counts(i);
    const n = cs.includes(this.n) ? this.n : (cs.filter(c => c <= this.n).pop() || cs[0]);
    if (online()) return { n, com: Math.max(0, n - Room.humans()) };
    return { n, com: Math.min(this.com, n - 1) };
  },
  update(dt) {
    this.t += dt;
    const S = this.sparks; S.update(dt);
    if (Math.random() < dt * 30) {
      const p = randi(0, 3);
      S.add({ kind: 'glow', x: rand(0, W), y: H + 20, vx: rand(-40, 40), vy: rand(-220, -90), size: rand(4, 12), life: rand(2.5, 5), col: P_COL[p], alpha: 0.8 });
    }
    if (this.ed) { this.updateEditor(dt); mouse.moved = false; return; }
    if (this.sheet) { this.updateSheet(dt); mouse.moved = false; return; }
    const d = anyDir();
    if (d) {
      Audio2.sfx('move');
      if (this.row === 0) {
        const c = this.sel % MCOLS, r = Math.floor(this.sel / MCOLS);
        if (d === 'left') this.sel = r * MCOLS + (c + MCOLS - 1) % MCOLS;
        if (d === 'right') this.sel = r * MCOLS + (c + 1) % MCOLS;
        if (d === 'down') { if (r < MROWS - 1) this.sel = Math.min(MENU_GAMES.length - 1, this.sel + MCOLS); else this.row = 1; }
        if (d === 'up' && r > 0) this.sel -= MCOLS;
      } else {
        if (d === 'up') this.row--;
        if (d === 'down' && this.row < 3) this.row++;
        if (this.row === 1 && (d === 'left' || d === 'right')) this.n = clamp(this.n + (d === 'left' ? -1 : 1), 2, 4);
        if (this.row === 2 && !online() && (d === 'left' || d === 'right')) this.com = clamp(this.com + (d === 'left' ? -1 : 1), 0, this.eff().n - 1);
      }
    }
    this.com = Math.min(this.com, 3);
    // マウス・タッチ
    this.hover = -1;
    const mx = touch.any ? touch.tapPos[0] : mouse.x, my = touch.any ? touch.tapPos[1] : mouse.y;
    const inR = ([x, y, w, h]) => mx > x && mx < x + w && my > y && my < y + h;
    for (let i = 0; i < MENU_GAMES.length; i++) if (inR(this.cardRect(i))) this.hover = i;
    let nHover = -1, cHover = -1;
    const rHover = inR(this.rRect());
    for (let k = 0; k < 3; k++) if (inR(this.nRect(k))) nHover = k + 2;
    for (let k = 0; k < 4; k++) if (inR(this.cRect(k))) cHover = k;
    if (mouse.click || touch.any) {
      if (rHover) { this.row = 3; this.openEditor(); }
      else if (nHover > 0) { this.n = nHover; this.row = 1; Audio2.sfx('move'); }
      else if (cHover >= 0 && !online()) { if (cHover < this.eff().n) { this.com = cHover; this.row = 2; Audio2.sfx('move'); } }
      else if (this.hover >= 0) { this.row = 0; if (touch.any || bigUI()) this.openSheet(this.hover); else if (this.sel === this.hover) this.go(this.hover); else { this.sel = this.hover; Audio2.sfx('move'); } }
      touch.any = false;
    } else if (mouse.moved && this.hover >= 0 && this.hover !== this.sel) { this.sel = this.hover; Audio2.sfx('move'); }
    mouse.moved = false;
    if (anyPressed()) { if (this.row === 3) this.openEditor(); else this.go(this.sel); }
  },
  // ---- ゲームの案内画面(スマホで カードを タップしたとき): あそぶ / ルール ----
  openSheet(i) { this.sel = i; this.sheet = { i, t: 0, btn: 1 }; Audio2.sfx('ok'); touch.any = false; mouse.click = false; },
  closeSheet() { this.sheet = null; Audio2.sfx('move'); touch.any = false; },
  sheetL() { return { x: 160, y: 60, w: 1600, h: 960 }; },
  sheetBtn(k) { return k ? [900, 720, 800, 190] : [220, 720, 640, 190]; },
  sheetClose() { return [1620, 40, 160, 160]; },
  updateSheet(dt) {
    const S = this.sheet; S.t += dt;
    const back = pressedKeys.has('Escape') || pressedKeys.has('Backspace') || pads.some(p => p.pb || p.start);
    if (back && S.t > 0.2) { this.closeSheet(); return; }
    const d = anyDir();
    if (d === 'left' || d === 'right') { S.btn = d === 'left' ? 0 : 1; Audio2.sfx('move'); }
    const mx = touch.any ? touch.tapPos[0] : mouse.x, my = touch.any ? touch.tapPos[1] : mouse.y;
    const inR = ([x, y, w, h]) => mx > x && mx < x + w && my > y && my < y + h;
    if ((mouse.click || touch.any) && S.t > 0.25) {
      touch.any = false;
      if (inR(this.sheetClose())) { this.closeSheet(); return; }
      if (inR(this.sheetBtn(1))) { this.sheet = null; this.go(S.i); return; }
      if (inR(this.sheetBtn(0))) { this.openEditor(); return; }
      const L = this.sheetL();
      if (!inR([L.x, L.y, L.w, L.h])) { this.closeSheet(); return; }
    }
    if (anyPressed() && S.t > 0.25) { if (S.btn) { this.sheet = null; this.go(S.i); } else this.openEditor(); }
  },
  drawSheet(g) {
    const S = this.sheet, L = this.sheetL(), G = MENU_GAMES[S.i], t = this.t, a = Math.min(1, S.t * 6);
    const k = 0.92 + 0.08 * easeOutBack(Math.min(1, S.t * 4));
    g.save(); g.globalAlpha = a;
    g.fillStyle = 'rgba(3,4,10,0.8)'; g.fillRect(0, 0, W, H);
    g.translate(W / 2, H / 2); g.scale(k, k); g.translate(-W / 2, -H / 2);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 * a; g.drawImage(glowSprite(G.col), L.x - 120, L.y - 120, L.w + 240, L.h + 240); g.restore();
    panel(g, L.x, L.y, L.w, L.h, { r: 40, border: G.col, lw: 6, top: 'rgba(30,34,60,0.99)', bot: 'rgba(12,14,28,0.99)' });
    // 左: うごく 見本
    const px = L.x + 60, py = L.y + 60, pw = 760, ph = 480;
    g.save(); roundRect(g, px, py, pw, ph, 26); g.clip();
    const sc = ph / 330; g.translate(px, py); g.scale(sc, sc); this.preview(g, S.i, 0, 0, pw / sc, 330);
    g.restore();
    roundRect(g, px, py, pw, ph, 26); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke();
    // 右: なまえ と 説明 と 今の ルール
    const rx = L.x + 870, rw = L.w - 870 - 60;
    text(g, G.name, rx + rw / 2, py + 60, { size: 76, col: G.col, stroke: 10, strokeCol: '#0a0a14', maxW: rw });
    text(g, G.desc, rx + rw / 2, py + 150, { size: 40, col: '#fff', maxW: rw });
    const E = this.eff(S.i), cs = this.counts(S.i);
    const who = (cs.length === 1 ? cs[0] + '人用' : cs.join('・') + '人') + '    こんかい: ' + E.n + '人' + (E.com ? '(COM ' + E.com + '人)' : '');
    text(g, who, rx + rw / 2, py + 220, { size: 34, col: '#ffe9a8', maxW: rw });
    const R = loadRules(G.id), defs = ruleDefs(G.id).filter(d => d.key !== 'com').slice(0, 5);
    roundRect(g, rx, py + 262, rw, 218, 22); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fill();
    defs.forEach((d, j) => {
      const yy = py + 300 + j * 42, ch = R[d.key] !== d.def;
      text(g, d.label, rx + 26, yy, { size: 30, col: 'rgba(255,255,255,0.8)', align: 'left', maxW: rw * 0.6, shadow: false });
      text(g, ruleLabel(G.id, d.key, R[d.key]), rx + rw - 26, yy, { size: 32, col: ch ? '#ffd24a' : '#fff', align: 'right', maxW: rw * 0.36, shadow: false });
    });
    // 大きな ボタン
    [['⚙ ルールを きめる', '#5ab8ff', '#2a6cff', '#13348a'], ['▶ あそぶ!', '#fff3b0', '#ff9a1a', '#8a4a00']].forEach(([s, c1, c2, sh], b) => {
      const [x, y, w, h] = this.sheetBtn(b), on = S.btn === b;
      roundRect(g, x, y + 12, w, h, 60); g.fillStyle = sh; g.fill();
      roundRect(g, x, y, w, h, 60); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fill();
      g.lineWidth = on ? 7 : 4; g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,0.5)'; g.stroke();
      text(g, s, x + w / 2, y + h / 2 + 4, { size: b ? 84 : 62, col: b ? '#2a1600' : '#fff', shadow: !b, maxW: w - 40 });
    });
    // とじる
    const [cx, cy, cw] = this.sheetClose();
    g.beginPath(); g.arc(cx + cw / 2, cy + cw / 2, 58, 0, TAU); g.fillStyle = 'rgba(20,22,40,0.95)'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.stroke();
    text(g, '✕', cx + cw / 2, cy + cw / 2 + 3, { size: 64, col: '#fff', shadow: false });
    g.restore();
  },
  // ---- ルール設定の画面 ----
  openEditor() {
    const id = MENU_GAMES[this.sel].id;
    this.ed = { id, R: loadRules(id), row: 0, t: 0, btn: 1 };
    Audio2.sfx('ok'); touch.any = false; mouse.click = false;
  },
  closeEditor() { saveRules(this.ed.id, this.ed.R); this.ed = null; Audio2.sfx('ok'); touch.any = false; },
  edDefs() { return ruleDefs(this.ed.id); },
  edLayout() {
    const defs = this.edDefs();
    if (bigUI()) {
      // スマホ: 画面いっぱいに 2列で 大きく
      const x0 = 24, w = W - 48, y0 = 16, h = H - 32, per = Math.ceil(defs.length / 2);
      const avail = h - 118 - 160, rh = Math.min(200, avail / per), top = y0 + 118 + (avail - rh * per) / 2, colW = w / 2 - 70;
      const row = i => {
        const col = i < per ? 0 : 1, r = i % per, cx = x0 + 45 + col * (w / 2), ty = top + r * rh;
        return { lx: cx + 14, ly: ty + 38, ls: 44, lw: colW * 0.62, cx0: cx, cw: colW, cy: ty + rh * 0.62 + 6, ch: Math.min(108, rh * 0.5), hl: [cx - 16, ty + 4, colW + 32, rh - 8], note: [cx + colW, ty + 38], ns: 30, fs: 44, vs: 60 };
      };
      return { defs, big: true, x0, y0, w, h, row, btnY: y0 + h - 80 };
    }
    const rh = defs.length > 6 ? 80 : 88, h = 215 + defs.length * rh + 125, y0 = Math.max(8, (H - h) / 2), x0 = 250;
    const row = i => { const y = y0 + 205 + i * rh; return { lx: x0 + 70, ly: y, ls: 36, lw: 470, cx0: x0 + 560, cw: 656, cy: y, ch: 66, hl: [x0 + 30, y - 40, W - 560, 80], note: null, ns: 20, fs: 30, vs: 42 }; };
    return { defs, big: false, x0, y0, w: W - 500, h, row, btnY: y0 + h - 78 };
  },
  pillRect(i, k) {
    const L = this.edLayout(), R = L.row(i), n = L.defs[i].opts.length;
    if (!L.big) return [R.cx0 + k * 214, R.cy - 32, 200, 64];
    const pw = Math.min(280, (R.cw - 16 * (n - 1)) / n);
    return [R.cx0 + k * (pw + 16), R.cy - R.ch / 2, pw, R.ch];
  },
  // 数字の決まり: [−] 数字 [+]
  stepRect(i, s) {
    const L = this.edLayout(), R = L.row(i);
    if (!L.big) return [R.cx0 + (s > 0 ? 520 : 0), R.cy - 34, 136, 68];
    return [s > 0 ? R.cx0 + R.cw - 190 : R.cx0, R.cy - R.ch / 2, 190, R.ch];
  },
  stepBy(i, s) {
    const d = this.edDefs()[i], k = d.opts.findIndex(o => o[0] === this.ed.R[d.key]);
    const nk = clamp(k + s, 0, d.opts.length - 1);
    if (nk === k) { Audio2.sfx('clink'); return; }
    this.setRule(i, nk); this.ed.pop = { i, t: 0 };
  },
  edBtnRect(k) { const L = this.edLayout(); return L.big ? [W / 2 + (k ? 30 : -650), L.btnY - 58, 620, 116] : [W / 2 + (k ? 30 : -430), L.btnY - 40, 400, 80]; },
  setRule(i, k) {
    const E = this.ed, d = this.edDefs()[i], o = d.opts[k];
    if (!o || E.R[d.key] === o[0]) return;
    E.R[d.key] = o[0]; saveRules(E.id, E.R); Audio2.sfx('move');
  },
  edReset() { this.ed.R = defaultRules(this.ed.id); saveRules(this.ed.id, this.ed.R); Audio2.sfx('ok'); },
  updateEditor(dt) {
    const E = this.ed, defs = this.edDefs(), nr = defs.length + 1;
    E.t += dt; if (E.pop) { E.pop.t += dt; if (E.pop.t > 0.3) E.pop = null; }
    const back = pressedKeys.has('Escape') || pressedKeys.has('Backspace') || pads.some(p => p.pb || p.start);
    if (back && E.t > 0.2) { this.closeEditor(); return; }
    const d = anyDir();
    if (d) {
      if (d === 'up') { E.row = (E.row + nr - 1) % nr; Audio2.sfx('move'); }
      if (d === 'down') { E.row = (E.row + 1) % nr; Audio2.sfx('move'); }
      if (d === 'left' || d === 'right') {
        const s = d === 'left' ? -1 : 1;
        if (E.row < defs.length) {
          const df = defs[E.row], k = df.opts.findIndex(o => o[0] === E.R[df.key]);
          if (df.num) this.stepBy(E.row, s); else this.setRule(E.row, clamp(k + s, 0, df.opts.length - 1));
        } else { E.btn = s < 0 ? 0 : 1; Audio2.sfx('move'); }
      }
    }
    const mx = touch.any ? touch.tapPos[0] : mouse.x, my = touch.any ? touch.tapPos[1] : mouse.y;
    const inR = ([x, y, w, h]) => mx > x && mx < x + w && my > y && my < y + h;
    if ((mouse.click || touch.any) && E.t > 0.15) {
      touch.any = false;
      for (let i = 0; i < defs.length; i++) {
        if (defs[i].num) { for (const st of [-1, 1]) if (inR(this.stepRect(i, st))) { E.row = i; this.stepBy(i, st); return; } continue; }
        for (let k = 0; k < defs[i].opts.length; k++) if (inR(this.pillRect(i, k))) { E.row = i; this.setRule(i, k); return; }
      }
      if (inR(this.edBtnRect(0))) { E.row = defs.length; E.btn = 0; this.edReset(); return; }
      if (inR(this.edBtnRect(1))) { this.closeEditor(); return; }
      const L = this.edLayout();
      if (!inR([L.x0, L.y0, L.w, L.h])) { this.closeEditor(); return; }
    }
    if (anyPressed() && E.t > 0.2) {
      if (E.row < defs.length) { const df = defs[E.row], k = df.opts.findIndex(o => o[0] === E.R[df.key]); if (df.num) this.stepBy(E.row, 1); else this.setRule(E.row, (k + 1) % df.opts.length); }
      else if (E.btn === 0) this.edReset();
      else this.closeEditor();
    }
  },
  drawEditor(g) {
    const E = this.ed, L = this.edLayout(), G = MENU_GAMES[this.sel], t = this.t;
    const a = Math.min(1, E.t * 6);
    g.save(); g.globalAlpha = a;
    g.fillStyle = 'rgba(3,4,10,0.78)'; g.fillRect(0, 0, W, H);
    panel(g, L.x0, L.y0, L.w, L.h, { r: 30, border: G.col, lw: 4, top: 'rgba(28,32,56,0.98)', bot: 'rgba(12,14,28,0.98)' });
    if (L.big) text(g, G.name + ' の ルール', W / 2, L.y0 + 62, { size: 66, col: G.col, stroke: 9, strokeCol: '#0a0a14', maxW: L.w - 80 });
    else {
      text(g, G.name + ' の ルール', W / 2, L.y0 + 70, { size: 60, col: G.col, stroke: 8, strokeCol: '#0a0a14', maxW: L.w - 80 });
      text(g, '自分たちで 好きな決まりに かえられるよ(かえた決まりは おぼえておく)', W / 2, L.y0 + 138, { size: 26, col: 'rgba(255,255,255,0.7)', shadow: false });
    }
    L.defs.forEach((d, i) => {
      const R = L.row(i), on = E.row === i && !L.big;
      if (on) { const [hx, hy, hw, hh] = R.hl; roundRect(g, hx, hy, hw, hh, 22); g.fillStyle = 'rgba(255,230,120,0.10)'; g.fill(); g.strokeStyle = 'rgba(255,230,120,' + (0.55 + 0.35 * Math.sin(t * 6)) + ')'; g.lineWidth = 3; g.stroke(); }
      if (L.big) { const [hx, hy, hw, hh] = R.hl; roundRect(g, hx, hy, hw, hh, 26); g.fillStyle = 'rgba(255,255,255,0.04)'; g.fill(); }
      const changed = E.R[d.key] !== d.def;
      text(g, d.label, R.lx, R.ly, { size: R.ls, col: '#fff', align: 'left', maxW: R.lw });
      if (changed) { g.beginPath(); g.arc(R.lx - 18, R.ly, L.big ? 9 : 7, 0, TAU); g.fillStyle = '#ffd24a'; g.fill(); }
      if (R.note) text(g, 'ふだんは ' + ruleLabel(E.id, d.key, d.def), R.note[0], R.note[1], { size: R.ns, col: 'rgba(255,255,255,0.55)', align: 'right', shadow: false, maxW: R.cw * 0.36 });
      if (d.num) { this.drawStepper(g, d, i, E, G); return; }
      d.opts.forEach((o, k) => {
        const [x, yy, w, h] = this.pillRect(i, k), sel = E.R[d.key] === o[0];
        roundRect(g, x, yy, w, h, h / 2);
        g.fillStyle = sel ? G.col : 'rgba(255,255,255,0.07)'; g.fill();
        g.lineWidth = 3; g.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,0.25)'; g.stroke();
        text(g, o[1], x + w / 2, yy + h / 2 + 2, { size: R.fs, col: sel ? '#14101e' : '#fff', shadow: !sel, maxW: w - 20 });
        if (o[0] === d.def && !L.big) text(g, 'ふだん', x + w / 2, yy - 6, { size: 15, col: 'rgba(255,255,255,0.55)', shadow: false });
      });
    });
    ['ふだんの ルールに もどす', 'けってい'].forEach((s, k) => {
      const [x, y, w, h] = this.edBtnRect(k), on = E.row === L.defs.length && E.btn === k;
      const hi = on || (L.big && k === 1);
      roundRect(g, x, y, w, h, h / 2);
      g.fillStyle = hi ? (k ? '#ffd24a' : '#ff6a8a') : 'rgba(255,255,255,0.1)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = hi ? '#fff' : 'rgba(255,255,255,0.4)'; g.stroke();
      text(g, s, x + w / 2, y + h / 2 + 2, { size: L.big ? 48 : 34, col: hi ? '#1a1200' : '#fff', shadow: !hi, maxW: w - 30 });
    });
    g.restore();
    if (!L.big) text(g, '上下: えらぶ    左右 / F / Enter: かえる    G / Esc: もどる    マウス・タッチもOK', W / 2, 1056, { size: 22, col: 'rgba(255,255,255,0.55)', shadow: false });
  },
  drawStepper(g, d, i, E, G) {
    const L = this.edLayout(), Rw = L.row(i), v = E.R[d.key], k = d.opts.findIndex(o => o[0] === v), y = Rw.cy;
    for (const st of [-1, 1]) {
      const [x, yy, w, h] = this.stepRect(i, st), can = st < 0 ? k > 0 : k < d.opts.length - 1;
      roundRect(g, x, yy, w, h, h / 2);
      const gr = g.createLinearGradient(0, yy, 0, yy + h);
      gr.addColorStop(0, can ? '#ffffff' : 'rgba(255,255,255,0.12)'); gr.addColorStop(1, can ? G.col : 'rgba(255,255,255,0.06)');
      g.fillStyle = gr; g.fill(); g.lineWidth = 3; g.strokeStyle = can ? '#fff' : 'rgba(255,255,255,0.2)'; g.stroke();
      text(g, st < 0 ? '−' : '+', x + w / 2, yy + h / 2 + 2, { size: L.big ? 80 : 56, en: true, col: can ? '#14101e' : 'rgba(255,255,255,0.3)', shadow: false });
    }
    const cx = L.big ? Rw.cx0 + Rw.cw / 2 : Rw.cx0 + 328, vw = L.big ? Rw.cw - 420 : 340, vh = L.big ? Rw.ch : 68, pop = E.pop && E.pop.i === i ? 1 + 0.25 * Math.sin(Math.PI * E.pop.t / 0.3) : 1;
    roundRect(g, cx - vw / 2, y - vh / 2, vw, vh, vh / 2); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.stroke();
    g.save(); g.translate(cx, y + 2); g.scale(pop, pop);
    text(g, d.opts[k] ? d.opts[k][1] : String(v), 0, 0, { size: Rw.vs, col: v === d.def ? '#fff' : '#ffe27a', stroke: 6, strokeCol: '#0a0a14', maxW: vw - 20 });
    g.restore();
    if (!L.big) text(g, 'ふだんは ' + (d.opts.find(o => o[0] === d.def) || [0, d.def])[1], this.edLayout().x0 + 560 + 672, y + 2, { size: 20, col: 'rgba(255,255,255,0.5)', align: 'left', shadow: false, maxW: 168 });
  },
  go(i) {
    Audio2.sfx('ok');
    this.mapSeed++;
    const { n, com } = this.eff(i);
    App.startGame(MENU_GAMES[i].id, { n, com: Array.from({ length: n }, (_, p) => p >= n - com), mapSeed: this.mapSeed });
  },
  cardRect(i) { const w = 436, h = MROWS > 2 ? 226 : 330, gx = 24, gy = MROWS > 2 ? 12 : 24, x0 = (W - (w * MCOLS + gx * (MCOLS - 1))) / 2; return [x0 + (i % MCOLS) * (w + gx), (MROWS > 2 ? 168 : 178) + Math.floor(i / MCOLS) * (h + gy), w, h]; },
  nRect(k) { return [270 + k * 140, 900, 126, 76]; },
  cRect(k) { return [810 + k * 140, 900, 126, 76]; },
  rRect() { return [1440, 896, 420, 84]; },
  draw(g) {
    const t = this.t;
    if (IMG.title_bg) { g.drawImage(IMG.title_bg, 0, 0, W, H); g.fillStyle = 'rgba(5,6,14,0.55)'; g.fillRect(0, 0, W, H); }
    else { g.fillStyle = '#0b0a18'; g.fillRect(0, 0, W, H); }
    this.sparks.draw(g);
    const k = easeOutBack(Math.min(1, t * 1.5));
    g.save(); g.translate(W / 2, 92); g.scale(k, k); g.rotate(-0.015);
    text(g, 'みんなで たいせん!', 0, 0, { size: 104, grad: ['#ffffff', '#ffe9a0', '#ffb300', '#ff6a00'], stroke: 16, strokeCol: '#1a0b00', blur: 30, sy: 10 });
    g.restore();
    for (let i = 0; i < MENU_GAMES.length; i++) this.drawCard(g, i);
    // 人数と COM
    const E = this.eff(), cs = this.counts(this.sel);
    const rowGlow = (r, x, w) => { if (this.row === r) { roundRect(g, x, 888, w, 100, 30); g.strokeStyle = 'rgba(255,230,120,' + (0.55 + 0.35 * Math.sin(t * 6)) + ')'; g.lineWidth = 4; g.stroke(); } };
    rowGlow(1, 110, 580); rowGlow(2, 700, 690);
    text(g, 'にんずう', 185, 938, { size: 36, col: '#fff' });
    for (let k = 0; k < 3; k++) {
      const [x, y, w, h] = this.nRect(k), n = k + 2, ok = cs.includes(n), on = E.n === n, want = this.n === n;
      roundRect(g, x, y, w, h, 38); g.fillStyle = on ? '#ff4d8a' : want ? 'rgba(255,77,138,0.25)' : 'rgba(255,255,255,0.08)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,0.3)'; g.stroke();
      text(g, n + '人', x + w / 2, y + h / 2 + 2, { size: 38, col: '#fff', alpha: ok ? 1 : 0.3 });
    }
    if (online()) this.drawSlots(g, E);
    else text(g, 'COM', 752, 938, { size: 36, en: true, col: '#fff' });
    for (let k = 0; k < 4 && !online(); k++) {
      const [x, y, w, h] = this.cRect(k), ok = k < E.n, on = E.com === k;
      roundRect(g, x, y, w, h, 38); g.fillStyle = on ? '#7a4dff' : 'rgba(255,255,255,0.08)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,0.3)'; g.stroke();
      text(g, k ? k + '人' : 'なし', x + w / 2, y + h / 2 + 2, { size: 36, col: '#fff', alpha: ok ? 1 : 0.25 });
    }
    // ルール設定ボタン
    {
      const [x, y, w, h] = this.rRect(), on = this.row === 3, id = MENU_GAMES[this.sel].id, ch = changedRules(id, loadRules(id)).length;
      if (on) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.drawImage(glowSprite('#ffd24a'), x - 60, y - 60, w + 120, h + 120); g.restore(); }
      roundRect(g, x, y, w, h, 42); g.fillStyle = on ? '#ffd24a' : 'rgba(255,210,74,0.16)'; g.fill();
      g.lineWidth = on ? 4 : 3; g.strokeStyle = on ? '#fff' : 'rgba(255,210,74,0.7)'; g.stroke();
      text(g, '⚙ ルールを きめる', x + w / 2, y + h / 2 - (ch ? 10 : 0), { size: 36, col: on ? '#1a1200' : '#ffe9a8', shadow: !on });
      if (ch) text(g, ch + 'こ かえてあるよ', x + w / 2, y + h / 2 + 26, { size: 20, col: on ? '#3a2800' : '#ffd24a', shadow: false });
    }
    // だれが どのキーか
    if (online()) {
      this.drawRoom(g);
      text(g, 'スマホは よこむきで。左半分を なぞって いどう、右の A・B ボタンで こうげき', W / 2, 1020, { size: 30, col: 'rgba(255,255,255,0.85)', shadow: false, maxW: W - 80 });
      text(g, 'ゲームを タップで スタート(だれが おしても いいよ)    たりない人は COM が はいるよ', W / 2, 1058, { size: 26, col: 'rgba(255,255,255,0.6)', shadow: false, maxW: W - 80 });
    } else {
      const humans = E.n - E.com;
      const who = [];
      for (let p = 0; p < E.n; p++) who.push(p < humans ? `${P_NAME[p]}: ${KEY_LABEL[p].move} / ${KEY_LABEL[p].a} / ${KEY_LABEL[p].b}` : `${P_NAME[p]}: COM`);
      text(g, who.join('     '), W / 2, 1022, { size: 22, col: 'rgba(255,255,255,0.75)', shadow: false, maxW: W - 80 });
      text(g, '矢印・WASD: えらぶ    F / . / Enter: スタート    ゲームパッド・マウス・タッチもOK', W / 2, 1056, { size: 20, col: 'rgba(255,255,255,0.45)', shadow: false });
    }
    if (this.sheet) this.drawSheet(g);
    if (this.ed) this.drawEditor(g);
  },
  // スマホの 部屋: だれが あそぶか(1P〜4P)
  drawSlots(g, E) {
    text(g, 'あそぶ人', 752, 938, { size: 30, col: '#fff' });
    for (let k = 0; k < 4; k++) {
      const [x, y, w, h] = this.cRect(k), inGame = k < E.n, human = Room.isHuman(k);
      const col = human ? P_COL[k] : inGame ? '#7a4dff' : 'rgba(255,255,255,0.08)';
      roundRect(g, x, y, w, h, 24); g.fillStyle = col; g.globalAlpha = inGame ? 1 : 0.5; g.fill(); g.globalAlpha = 1;
      g.lineWidth = 3; g.strokeStyle = inGame ? '#fff' : 'rgba(255,255,255,0.3)'; g.stroke();
      text(g, P_NAME[k], x + w / 2, y + 24, { size: 28, en: true, col: '#fff', alpha: inGame || human ? 1 : 0.35, shadow: false });
      text(g, k === 0 ? 'おや' : human ? 'スマホ' : inGame ? 'COM' : 'ー', x + w / 2, y + 56, { size: 22, col: '#fff', alpha: inGame || human ? 1 : 0.35, shadow: false });
    }
  },
  // スマホの 部屋: あいことばと QR コード
  drawRoom(g) {
    const x = 1490, y = 10, w = 420, h = 160;
    panel(g, x, y, w, h, { r: 22, border: 'rgba(255,230,140,0.6)' });
    if (Room.qr) { g.fillStyle = '#fff'; roundRect(g, x + w - 152, y + 8, 144, 144, 12); g.fill(); g.drawImage(Room.qr, x + w - 146, y + 14, 132, 132); }
    const tx = x + (Room.qr ? 128 : w / 2);
    text(g, 'あいことば', tx, y + 30, { size: 24, col: '#ffe9a8', shadow: false });
    text(g, Room.code || '----', tx, y + 82, { size: 66, en: true, col: '#fff', stroke: 6, strokeCol: '#1a1030' });
    text(g, Room.err ? 'つながらない…' : Room.qr ? 'QRで さんか' : 'じゅんび中…', tx, y + 134, { size: 22, col: Room.err ? '#ff8a8a' : 'rgba(255,255,255,0.7)', shadow: false });
  },
  drawCard(g, i) {
    const [x, y, w, h] = this.cardRect(i), on = this.sel === i, G = MENU_GAMES[i], t = this.t;
    const appear = easeOutBack(clamp(t * 2 - i * 0.12, 0, 1));
    g.save();
    g.translate(x + w / 2, y + h / 2); const s = appear * (on ? 1.04 + 0.008 * Math.sin(t * 4) : 0.96); g.scale(s, s); g.translate(-w / 2, -h / 2);
    if (on) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55; g.drawImage(glowSprite(G.col), -100, -100, w + 200, h + 200); g.restore(); }
    panel(g, 0, 0, w, h, { r: 26, border: on ? '#fff' : 'rgba(255,255,255,0.2)', lw: on ? 5 : 3, top: 'rgba(28,32,54,0.96)', bot: 'rgba(10,12,24,0.96)' });
    const small = h < 300, ph = small ? 134 : 222, pw = w - 28;
    g.save(); roundRect(g, 14, 14, pw, ph, 18); g.clip();
    const sc = 222 / 330; g.translate(14, 14 - (222 - ph) / 2); g.scale(sc, sc);
    this.preview(g, i, 0, 0, pw / sc, 330);
    g.restore();
    roundRect(g, 14, 14, pw, ph, 18); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.stroke();
    // 人数バッジ
    const cs = this.counts(i), badge = cs.length === 1 ? cs[0] + '人' : cs.join('/') + '人';
    roundRect(g, w - 150, 24, 126, 40, 20); g.fillStyle = 'rgba(0,0,0,0.65)'; g.fill();
    text(g, badge, w - 87, 45, { size: 24, col: '#fff', shadow: false });
    const chg = changedRules(G.id, loadRules(G.id));
    if (chg.length) {
      roundRect(g, 24, 24, 200, 40, 20); g.fillStyle = 'rgba(255,210,74,0.92)'; g.fill();
      text(g, 'ルール かえてるよ', 124, 45, { size: 20, col: '#2a1a00', shadow: false });
    }
    text(g, G.name, w / 2, small ? 178 : 268, { size: small ? 36 : 42, col: on ? G.col : '#fff', maxW: w - 30 });
    text(g, G.desc, w / 2, small ? 210 : 308, { size: small ? 21 : 24, col: '#cdd6f0', shadow: false, maxW: w - 30 });
    g.restore();
  },
  preview(g, i, x, y, w, h) {
    const t = this.t;
    g.fillStyle = '#222'; g.fillRect(x, y, w, h);
    if (i === 0) {
      if (IMG.tank_ground) g.drawImage(IMG.tank_ground, 100, 200, 600, 400, x, y, w, h);
      g.fillStyle = 'rgba(10,10,20,0.25)'; g.fillRect(x, y, w, h);
      if (IMG.steel) { g.drawImage(IMG.steel, x + w / 2 - 35, y + 40, 70, 70); g.drawImage(IMG.crate, x + w / 2 - 35, y + 220, 70, 70); }
      for (let p = 0; p < 2; p++) {
        const im = IMG[p ? 'tank_blue' : 'tank_red']; if (!im) continue;
        g.save(); g.translate(x + (p ? w - 100 : 100), y + h / 2 + Math.sin(t * 2 + p) * 10); if (p) g.rotate(Math.PI);
        g.drawImage(tinted(im, '#000', 6), -60, -32, 150, 82); g.drawImage(im, -52, -26, 130, 130 * im.height / im.width); g.restore();
      }
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let p = 0; p < 2; p++) { const bx = x + w / 2 + (p ? 1 : -1) * (60 - ((t * 140) % 120)); g.drawImage(glowSprite(P_COL[p]), bx - 22, y + h / 2 - 22 + (p ? 30 : -30), 44, 44); }
      g.restore();
    } else if (i === 1) {
      const T = 64, TH = 46;
      for (let r = 0; r < 8; r++) for (let c = 0; c < Math.ceil(w / T) + 1; c++) { g.fillStyle = (r + c) % 2 ? '#5fae3c' : '#6bbd45'; g.fillRect(x + c * T - 20, y + r * TH - 10, T, TH); }
      if (IMG.grass) { g.save(); g.globalAlpha = 0.6; g.drawImage(IMG.grass, x, y, w, h); g.restore(); }
      const blocks = [[0, 0, 'stone'], [1, 0, 'brick'], [5, 0, 'stone'], [6, 0, 'brick'], [3, 2, 'stone'], [6, 4, 'stone'], [0, 4, 'brick'], [1, 5, 'stone'], [4, 5, 'brick']];
      const draws = [];
      for (const [c, r, k] of blocks) draws.push([r, () => IMG[k] && g.drawImage(IMG[k], x + c * T - 20, y + r * TH - 10 - 8, T, T * IMG[k].height / IMG[k].width)]);
      draws.push([2.5, () => { const im = IMG.r_front; if (im) { const b = Math.abs(Math.sin(t * 6)) * 8; g.drawImage(im, x + 90, y + 105 - b, 80, 102); } }]);
      draws.push([2.5, () => { const im = IMG.b_side; if (im) { const b = Math.abs(Math.sin(t * 6 + 1)) * 8; g.drawImage(im, x + 300, y + 120 - b, 66, 102); } }]);
      draws.push([3.5, () => { const im = IMG.bomb; if (im) { const s = 1 + 0.08 * Math.sin(t * 12); g.drawImage(im, x + 220 - 30 * s, y + 230 - 30 * s, 60 * s, 60 * s); } }]);
      draws.sort((a, b) => a[0] - b[0]).forEach(d => d[1]());
      g.save(); g.globalCompositeOperation = 'lighter'; const f = 0.7 + 0.3 * Math.sin(t * 20);
      for (let k = -2; k <= 2; k++) g.drawImage(glowSprite('#ff8a20'), x + 330 + k * 40 - 40 * f, y + 280 - 40 * f, 80 * f, 80 * f);
      g.restore();
    } else if (i === 2) {
      if (IMG.stadium) g.drawImage(IMG.stadium, 0, IMG.stadium.height * 0.25, IMG.stadium.width, IMG.stadium.height * 0.75, x, y, w, h);
      else { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#0b1b3a'); gr.addColorStop(0.7, '#1d3d6a'); gr.addColorStop(0.7, '#2f8a3a'); gr.addColorStop(1, '#1f6a2a'); g.fillStyle = gr; g.fillRect(x, y, w, h); }
      const gy = y + h - 40;
      for (let p = 0; p < 2; p++) {
        const sx = x + (p ? w - 120 : 120), j = Math.max(0, Math.sin(t * 3 + p * 2)) * 60;
        drawSlimeMini(g, sx, gy - j, 70, p, x + w / 2, y + 120);
      }
      const bx = x + w / 2 + Math.sin(t * 1.5) * 120, by = y + 120 - Math.abs(Math.cos(t * 3)) * 60;
      if (IMG.ball) { g.save(); g.translate(bx, by); g.rotate(t * 4); g.drawImage(IMG.ball, -26, -26, 52, 52); g.restore(); }
      else { g.fillStyle = '#fff'; g.beginPath(); g.arc(bx, by, 24, 0, TAU); g.fill(); }
    } else if (i === 3) {
      if (IMG.lava) g.drawImage(IMG.lava, 300, 200, 1100, 600, x, y, w, h);
      const cx = x + w / 2, cy = y + h / 2 + 10, r = 150;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6; g.drawImage(glowSprite('#ff6010'), cx - r * 1.3, cy - r * 1.3, r * 2.6, r * 2.6); g.restore();
      if (IMG.arena) g.drawImage(IMG.arena, cx - r, cy - r, r * 2, r * 2);
      const k = Math.sin(t * 2.2), hit = Math.max(0, 1 - Math.abs(k) * 6);
      for (let p = 0; p < 2; p++) {
        const im = IMG[['bump_red', 'bump_blue'][p]]; if (!im) continue;
        const bx = cx + (p ? 1 : -1) * (48 + Math.abs(k) * 70);
        g.save(); g.translate(bx, cy); g.rotate((p ? -1 : 1) * Math.PI / 2); g.drawImage(im, -50, -50, 100, 100); g.restore();
      }
      if (hit > 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = hit; g.drawImage(glowSprite('#ffe0a0'), cx - 60, cy - 60, 120, 120); g.restore(); }
    } else if (i === 4) {
      if (IMG.grass) { g.fillStyle = g.createPattern(IMG.grass, 'repeat'); g.fillRect(x, y, w, h); }
      const yy = y + h / 2 + 20;
      g.lineCap = 'butt';
      g.strokeStyle = '#f4f4f4'; g.lineWidth = 150; g.beginPath(); g.moveTo(x - 50, yy); g.bezierCurveTo(x + w * 0.3, yy - 160, x + w * 0.6, yy + 140, x + w + 50, yy - 40); g.stroke();
      g.save(); g.setLineDash([22, 22]); g.strokeStyle = '#e0262b'; g.stroke(); g.restore();
      g.strokeStyle = '#3b3e44'; g.lineWidth = 128; g.stroke();
      g.save(); g.setLineDash([30, 26]); g.lineDashOffset = -t * 300; g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 4; g.stroke(); g.restore();
      for (let p = 0; p < 4; p++) {
        const im = IMG[['car_red', 'car_blue', 'car_green', 'car_yellow'][p]]; if (!im) continue;
        const u = ((t * 0.18 + p * 0.09) % 1);
        const bx = x - 50 + (w + 100) * u, by = yy + Math.sin(u * Math.PI * 2 - 0.3) * -110 + (p % 2 ? 26 : -26);
        g.save(); g.translate(bx, by); g.rotate(Math.PI / 2 + Math.cos(u * Math.PI * 2 - 0.3) * -0.6); g.drawImage(im, -20, -40, 40, 80); g.restore();
      }
      if (IMG.tree_big) { g.drawImage(IMG.tree_big, x + 40, y + 10, 120, 120); g.drawImage(IMG.tree_small, x + w - 170, y + h - 120, 100, 100); }
    } else if (i === 5) {
      const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#f4f8ff'); gr.addColorStop(1, '#c9d6ea');
      g.fillStyle = '#151020'; g.fillRect(x, y, w, h);
      roundRect(g, x + 30, y + 30, w - 60, h - 60, 26); g.fillStyle = gr; g.fill();
      g.save(); g.shadowBlur = 18; g.lineWidth = 6; g.shadowColor = P_COL[0]; g.strokeStyle = P_COL[0]; g.beginPath(); g.rect(x, y, w / 2, h); g.clip(); roundRect(g, x + 22, y + 22, w - 44, h - 44, 30); g.stroke(); g.restore();
      g.save(); g.shadowBlur = 18; g.lineWidth = 6; g.shadowColor = P_COL[1]; g.strokeStyle = P_COL[1]; g.beginPath(); g.rect(x + w / 2, y, w / 2, h); g.clip(); roundRect(g, x + 22, y + 22, w - 44, h - 44, 30); g.stroke(); g.restore();
      g.strokeStyle = 'rgba(30,40,70,0.4)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + w / 2, y + 30); g.lineTo(x + w / 2, y + h - 30); g.stroke(); g.beginPath(); g.arc(x + w / 2, y + h / 2, 60, 0, TAU); g.stroke();
      const u = (t * 0.6) % 2, px = x + 140 + (w - 280) * (u < 1 ? u : 2 - u), py = y + h / 2 + Math.sin(t * 2.3) * 70;
      const my0 = y + h / 2 + Math.sin(t * 2.3 - 0.4) * 60, my1 = y + h / 2 + Math.sin(t * 2.3 + 0.4) * 60;
      if (IMG.mallet_red) { g.drawImage(IMG.mallet_red, x + 50, my0 - 50, 100, 100); g.drawImage(IMG.mallet_blue, x + w - 150, my1 - 50, 100, 100); }
      if (IMG.puck) g.drawImage(IMG.puck, px - 30, py - 30, 60, 60);
    } else if (i === 6) {
      if (IMG.paint_floor) g.drawImage(IMG.paint_floor, 300, 200, 1000, 550, x, y, w, h);
      // 2本の ペンキの すじが のびていく
      const u = (t * 0.22) % 1.25, cols = ['#ff3355', '#2f86ff'], im = ['roller_red', 'roller_blue'];
      for (let p = 0; p < 2; p++) {
        const path = s => [x + 40 + (w - 80) * s, y + h * (p ? 0.68 : 0.32) + Math.sin(s * 7 + p * 2) * 55];
        const end = Math.min(1, u);
        g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = cols[p]; g.lineWidth = 64; g.globalAlpha = 0.92;
        g.beginPath(); for (let k = 0; k <= 40; k++) { const s = end * k / 40, [px, py] = path(s); k ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); g.globalAlpha = 1;
        const [px, py] = path(end), [qx, qy] = path(Math.max(0, end - 0.01)), a = Math.atan2(py - qy, px - qx);
        if (IMG[im[p]] && u < 1.1) { g.save(); g.translate(px, py); g.rotate(a + Math.PI / 2); g.drawImage(IMG[im[p]], -60, -60, 120, 120); g.restore(); }
      }
      g.lineCap = 'butt';
      g.fillStyle = '#ff3355'; for (const [dx, dy, r] of [[0.8, 0.12, 26], [0.86, 0.2, 12], [0.74, 0.08, 10]]) { g.beginPath(); g.arc(x + w * dx, y + h * dy, r, 0, TAU); g.fill(); }
      g.fillStyle = '#2f86ff'; for (const [dx, dy, r] of [[0.18, 0.9, 28], [0.1, 0.82, 12], [0.26, 0.95, 10]]) { g.beginPath(); g.arc(x + w * dx, y + h * dy, r, 0, TAU); g.fill(); }
    } else if (i === 7) {
      if (IMG.cave_floor) g.drawImage(IMG.cave_floor, 380, 230, 1160, 640, x, y, w, h);
      g.save(); g.globalCompositeOperation = 'lighter';
      const gems = [['gem_r', 0.22, 0.3, '#ff4a6a'], ['gem_b', 0.5, 0.22, '#4a8cff'], ['gem_g', 0.78, 0.36, '#3ee07a'], ['gem_y', 0.66, 0.72, '#ffd84a']];
      for (const [, gx, gy, c] of gems) { g.globalAlpha = 0.5 + 0.2 * Math.sin(t * 4 + gx * 9); g.drawImage(glowSprite(c), x + w * gx - 60, y + h * gy - 60, 120, 120); }
      g.restore();
      for (const [k, gx, gy] of gems) if (IMG[k]) { const b = Math.sin(t * 3 + gx * 7) * 6; g.drawImage(IMG[k], x + w * gx - 30, y + h * gy - 30 - b, 60, 60); }
      if (IMG.chest) { const s = 1 + 0.05 * Math.sin(t * 5); g.drawImage(IMG.chest, x + w * 0.36 - 55 * s, y + h * 0.66 - 55 * s, 110 * s, 110 * s); }
      const mx = x + w * 0.5 + Math.cos(t * 0.9) * w * 0.3, my = y + h * 0.5 + Math.sin(t * 1.8) * h * 0.18, ma = Math.atan2(Math.cos(t * 1.8) * h * 0.36, -Math.sin(t * 0.9) * w * 0.3);
      if (IMG.miner_red) { g.save(); g.translate(mx, my); g.rotate(ma + Math.PI / 2); g.drawImage(IMG.miner_red, -55, -55, 110, 110); g.restore(); }
      if (IMG.miner_blue) { g.save(); g.translate(x + w * 0.86, y + h * 0.7); g.rotate(-Math.PI / 2 - 0.4 + Math.sin(t * 2) * 0.2); g.drawImage(IMG.miner_blue, -55, -55, 110, 110); g.restore(); }
    } else if (i === 8) {
      if (IMG.bike_floor) g.drawImage(IMG.bike_floor, 200, 300, 1500, 760, x, y, w, h);
      g.fillStyle = 'rgba(0,0,12,0.35)'; g.fillRect(x, y, w, h);
      // 2台の バイクが 光のかべを のばしていく
      const u = (t * 0.3) % 1.2, end = Math.min(1, u);
      const paths = [s => [x + 30 + (w - 60) * s, y + h * 0.3 + (s > 0.55 ? (s - 0.55) * h * 0.9 : 0)], s => [x + w - 30 - (w - 60) * s, y + h * 0.72 - (s > 0.6 ? (s - 0.6) * h * 0.8 : 0)]];
      const cols = ['#ff3b5c', '#3aa8ff'], bikes = ['bike_red', 'bike_blue'];
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let p = 0; p < 2; p++) for (const [lw, al] of [[22, 0.3], [8, 1]]) { g.globalAlpha = al; g.strokeStyle = cols[p]; g.lineWidth = lw; g.beginPath(); for (let k = 0; k <= 40; k++) { const [px, py] = paths[p](end * k / 40); k ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
      g.restore(); g.lineCap = 'butt';
      for (let p = 0; p < 2; p++) { const [px, py] = paths[p](end), [qx, qy] = paths[p](Math.max(0, end - 0.01)), im = IMG[bikes[p]]; if (im && u < 1.1) { g.save(); g.translate(px, py); g.rotate(Math.atan2(py - qy, px - qx) + Math.PI / 2); g.drawImage(im, -24, -60, 48, 120); g.restore(); } }
    } else if (i === 9) {
      if (IMG.sky) g.drawImage(IMG.sky, 200, 150, 1500, 800, x, y, w, h);
      const R = 46, HWp = Math.sqrt(3) * R;
      for (let r = -2; r <= 2; r++) for (let c = -4; c <= 4; c++) {
        const cx = x + w / 2 + (c + (r & 1 ? 0.5 : 0)) * HWp, cy = y + h / 2 + 20 + r * R * 1.5;
        const hole = (c * 7 + r * 13 + 40) % 9 === 0, falling = (c * 5 + r * 3 + 40) % 11 === 0;
        if (hole) continue;
        const k = falling ? (t * 0.8 + c * 0.1) % 1 : 0, im = IMG[falling ? 'hex2' : 'hex0'];
        if (!im) continue;
        g.save(); g.globalAlpha = 1 - k; g.translate(cx, cy + k * 120); g.scale(1 - k * 0.5, 1 - k * 0.5);
        g.drawImage(tinted(im, '#2a2016'), -R * 1.1, -R * 1.1 + 18, R * 2.2, R * 2.2); g.drawImage(im, -R * 1.1, -R * 1.1, R * 2.2, R * 2.2); g.restore();
      }
      const sl = [['slime_red', 0.3, 0.42], ['slime_green', 0.68, 0.62]];
      for (const [k, sx, sy] of sl) { const im = IMG[k]; if (!im) continue; const hop = Math.abs(Math.sin(t * 4 + sx * 9)) * 22, px = x + w * sx, py = y + h * sy - hop; g.drawImage(im, px - 50, py - 30, 100, 59); for (const e of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(px + e * 15, py - 2, 8, 10, 0, 0, TAU); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.ellipse(px + e * 15, py, 4, 5, 0, 0, TAU); g.fill(); } }
    } else if (i === 10) {
      if (IMG.playroom) g.drawImage(IMG.playroom, 300, 280, 1300, 700, x, y, w, h);
      if (IMG.crate) g.drawImage(IMG.crate, x + w * 0.46, y + h * 0.18, 90, 90);
      const runX = x + w * 0.64 + Math.sin(t * 2) * 60, chX = x + w * 0.3 + Math.sin(t * 2 - 0.6) * 60, fy = y + h * 0.8;
      const rb = IMG.b_side, rr = IMG.r_side;
      if (rb) { g.save(); g.translate(runX, fy); g.scale(-1, 1); g.drawImage(rb, -40, -120, 80, 120); g.restore(); }
      if (rr) { g.save(); g.translate(chX, fy + 4); g.scale(-1, 1); g.drawImage(rr, -40, -120, 80, 120); g.restore(); }
      if (IMG.bomb) { const p = 1 + 0.08 * Math.sin(t * 16); g.drawImage(IMG.bomb, chX - 30 * p, fy - 186, 60 * p, 60 * p); g.save(); g.globalCompositeOperation = 'lighter'; g.drawImage(glowSprite('#ffb030'), chX + 2, fy - 196, 34, 34); g.restore(); }
      text(g, Math.ceil(5 - (t % 5)) + '', chX + 52, fy - 160, { size: 40, en: true, col: '#fff', stroke: 7, strokeCol: '#3a0a00' });
    } else if (i === 11) {
      if (IMG.snow_floor) g.drawImage(IMG.snow_floor, 380, 200, 1160, 640, x, y, w, h);
      if (IMG.snowwall) { g.drawImage(IMG.snowwall, x + w * 0.38, y + h * 0.5, 160, 88); }
      if (IMG.snowman) g.drawImage(IMG.snowman, x + w * 0.82, y + h * 0.18, 80, 90);
      if (IMG.kid_red) { g.save(); g.translate(x + w * 0.2, y + h * 0.9); g.drawImage(IMG.kid_red, -55, -165, 110, 162); g.restore(); }
      if (IMG.kid_blue) { g.save(); g.translate(x + w * 0.78, y + h * 0.92); g.scale(-1, 1); g.drawImage(IMG.kid_blue, -55, -165, 110, 162); g.restore(); }
      const u = (t * 0.9) % 1, bx = lerp(x + w * 0.27, x + w * 0.72, u), by = y + h * 0.42 - Math.sin(u * Math.PI) * 50;
      if (IMG.snowball) g.drawImage(IMG.snowball, bx - 16, by - 16, 32, 32);
      g.fillStyle = '#fff'; for (let k = 0; k < 24; k++) { const fx = x + ((k * 97 + t * 20) % w), fy = y + ((k * 53 + t * (40 + k)) % h); g.globalAlpha = 0.8; g.beginPath(); g.arc(fx, fy, 2 + (k % 3), 0, TAU); g.fill(); } g.globalAlpha = 1;
    }
  },
};
// メニュー用の小さいスライム(本体は soccer.js の drawSlime)
function drawSlimeMini(g, x, y, r, p, lx, ly) {
  if (typeof drawSlime === 'function') { drawSlime(g, { x, y, r, p, sq: 1, lookX: lx, lookY: ly, blink: 0 }); return; }
  g.fillStyle = P_COL[p]; g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fill();
}

// ---- 起動 ----
const IMAGE_LIST = [
  'tank_red', 'tank_blue', ['tank_ground', 'tank_ground.jpg'], 'steel', 'crate', 'crate_dmg',
  'it_triple', 'it_missile', 'it_shield', 'it_speed', 'it_laser',
  'r_front', 'r_back', 'r_side', 'b_front', 'b_back', 'b_side', 'stone', 'brick', 'bomb', ['grass', 'grass.jpg'],
  'bi_fire', 'bi_bomb', 'bi_speed', 'bi_kick',
  ['stadium', 'stadium.jpg'], 'ball', 'goal', 'slime_red', 'slime_blue', 'slime_orange', 'slime_cyan', ['title_bg', 'title_bg.jpg'],
  'tank_green', 'tank_yellow', 'g_front', 'g_back', 'g_side', 'y_front', 'y_back', 'y_side',
  ['lava', 'lava.jpg'], 'arena', 'bump_red', 'bump_blue', 'bump_green', 'bump_yellow',
  'car_red', 'car_blue', 'car_green', 'car_yellow', 'tree_big', 'tree_small', 'tires', 'cone',
  'mallet_red', 'mallet_blue', 'puck',
  ['paint_floor', 'paint_floor.jpg'], 'roller_red', 'roller_blue', 'roller_green', 'roller_yellow', 'pi_can', 'pi_shoes', 'pi_brush',
  ['cave_floor', 'cave_floor.jpg'], 'miner_red', 'miner_blue', 'miner_green', 'miner_yellow', 'gem_r', 'gem_b', 'gem_g', 'gem_y', 'chest', 'rock',
  ['bike_floor', 'bike_floor.jpg'], 'bike_red', 'bike_blue', 'bike_green', 'bike_yellow',
  ['sky', 'sky.jpg'], 'hex0', 'hex1', 'hex2', 'slime_green', 'slime_yellow',
  ['playroom', 'playroom.jpg'],
  ['snow_floor', 'snow_floor.jpg'], 'kid_red', 'kid_blue', 'kid_green', 'kid_yellow', 'snowwall', 'snowman', 'snowball',
];
(async () => {
  await Promise.race([document.fonts ? document.fonts.load('900 40px "M PLUS Rounded 1c"').catch(() => { }) : 0, new Promise(r => setTimeout(r, 2500))]);
  await loadImages(IMAGE_LIST);
  document.getElementById('load').remove();
  Stream.hookAudio();
  const q = new URLSearchParams(location.search);
  const local = () => { App.toMenu(); requestAnimationFrame(frame); };
  if (q.get('game')) { App.toMenu(); App.startGame(q.get('game'), { n: +(q.get('n') || 2), cpu: q.get('cpu') === '1', demo: q.get('demo') === '1', mapSeed: +(q.get('map') || 1) }); requestAnimationFrame(frame); return; }
  const room = (q.get('room') || '').replace(/\D/g, '').slice(0, 4);
  const S = document.getElementById('start'), msg = document.getElementById('s-msg'), codeIn = document.getElementById('s-code');
  const join = code => {
    S.hidden = true; Phone.start(); Audio2.unlock();
    Room.join(code, err => { if (err && !Room.dec.latest) Room.status = err; });
  };
  if (/^\d{4}$/.test(room)) { codeIn.value = room; }
  S.hidden = false;
  document.getElementById('s-host').onclick = () => {
    S.hidden = true; Audio2.unlock(); wakeUp(); Phone.start();
    Room.onChange = () => { if (!App.match) Menu.syncHumans(); };
    Room.host(); local();
  };
  document.getElementById('s-join').onclick = () => {
    const c = codeIn.value.replace(/\D/g, '');
    if (!/^\d{4}$/.test(c)) { msg.textContent = 'あいことば(4けたの数字)を 入れてね'; codeIn.focus(); return; }
    wakeUp(); join(c);
  };
  codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('s-join').click(); });
  document.getElementById('s-local').onclick = () => { S.hidden = true; Audio2.unlock(); local(); };
})();
