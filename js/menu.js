// ===== メニュー画面と起動 =====
'use strict';
const MENU_GAMES = [
  { id: 'tank', name: 'タンク・デュエル', desc: 'かべで はねる たまで 戦車バトル', col: '#ff9c3a' },
  { id: 'bomb', name: 'ボム・パニック', desc: 'ばくだんを しかけて ふきとばせ', col: '#ffd34a' },
  { id: 'soccer', name: 'ぷにぷにサッカー', desc: 'スライムで サッカー! 4人は2対2', col: '#6dff8a' },
  { id: 'sumo', name: 'おしだしアリーナ', desc: 'ぶつかって 溶岩に おとせ', col: '#ff6a3a' },
  { id: 'race', name: 'グランプリ・レース', desc: 'ドリフトと ニトロで 3周勝負', col: '#5ad0ff' },
  { id: 'hockey', name: 'エアホッケー', desc: 'パックを 打ちあう 2人用', col: '#c08aff' },
];
const Menu = {
  sel: 0, n: 2, com: 0, row: 0, t: 0, sparks: new Particles(), hover: -1, mapSeed: 0, ed: null,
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
    const d = anyDir();
    if (d) {
      Audio2.sfx('move');
      if (this.row === 0) {
        const c = this.sel % 3, r = Math.floor(this.sel / 3);
        if (d === 'left') this.sel = r * 3 + (c + 2) % 3;
        if (d === 'right') this.sel = r * 3 + (c + 1) % 3;
        if (d === 'down') { if (r === 0) this.sel += 3; else this.row = 1; }
        if (d === 'up' && r === 1) this.sel -= 3;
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
    for (let i = 0; i < 6; i++) if (inR(this.cardRect(i))) this.hover = i;
    let nHover = -1, cHover = -1;
    const rHover = inR(this.rRect());
    for (let k = 0; k < 3; k++) if (inR(this.nRect(k))) nHover = k + 2;
    for (let k = 0; k < 4; k++) if (inR(this.cRect(k))) cHover = k;
    if (mouse.click || touch.any) {
      if (rHover) { this.row = 3; this.openEditor(); }
      else if (nHover > 0) { this.n = nHover; this.row = 1; Audio2.sfx('move'); }
      else if (cHover >= 0 && !online()) { if (cHover < this.eff().n) { this.com = cHover; this.row = 2; Audio2.sfx('move'); } }
      else if (this.hover >= 0) { this.row = 0; if (this.sel === this.hover || touch.any) this.go(this.hover); else { this.sel = this.hover; Audio2.sfx('move'); } }
      touch.any = false;
    } else if (mouse.moved && this.hover >= 0 && this.hover !== this.sel) { this.sel = this.hover; Audio2.sfx('move'); }
    mouse.moved = false;
    if (anyPressed()) { if (this.row === 3) this.openEditor(); else this.go(this.sel); }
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
    const defs = this.edDefs(), rh = defs.length > 6 ? 80 : 88, h = 215 + defs.length * rh + 125, y0 = Math.max(8, (H - h) / 2);
    return { defs, rh, y0, h, x0: 250, w: W - 500, rowY: i => y0 + 205 + i * rh, btnY: y0 + h - 78 };
  },
  pillRect(i, k) { const L = this.edLayout(); return [L.x0 + 560 + k * 214, L.rowY(i) - 32, 200, 64]; },
  // 数字の決まり: [−] 数字 [+]
  stepRect(i, s) { const L = this.edLayout(); return [L.x0 + 560 + (s > 0 ? 520 : 0), L.rowY(i) - 34, 136, 68]; },
  stepBy(i, s) {
    const d = this.edDefs()[i], k = d.opts.findIndex(o => o[0] === this.ed.R[d.key]);
    const nk = clamp(k + s, 0, d.opts.length - 1);
    if (nk === k) { Audio2.sfx('clink'); return; }
    this.setRule(i, nk); this.ed.pop = { i, t: 0 };
  },
  edBtnRect(k) { const L = this.edLayout(); return [W / 2 + (k ? 30 : -430), L.btnY - 40, 400, 80]; },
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
    text(g, G.name + ' の ルール', W / 2, L.y0 + 70, { size: 60, col: G.col, stroke: 8, strokeCol: '#0a0a14', maxW: L.w - 80 });
    text(g, '自分たちで 好きな決まりに かえられるよ(かえた決まりは おぼえておく)', W / 2, L.y0 + 138, { size: 26, col: 'rgba(255,255,255,0.7)', shadow: false });
    L.defs.forEach((d, i) => {
      const y = L.rowY(i), on = E.row === i;
      if (on) { roundRect(g, L.x0 + 30, y - 40, L.w - 60, 80, 22); g.fillStyle = 'rgba(255,230,120,0.10)'; g.fill(); g.strokeStyle = 'rgba(255,230,120,' + (0.55 + 0.35 * Math.sin(t * 6)) + ')'; g.lineWidth = 3; g.stroke(); }
      const changed = E.R[d.key] !== d.def;
      text(g, d.label, L.x0 + 70, y, { size: 36, col: '#fff', align: 'left', maxW: 470 });
      if (changed) { g.beginPath(); g.arc(L.x0 + 52, y, 7, 0, TAU); g.fillStyle = '#ffd24a'; g.fill(); }
      if (d.num) { this.drawStepper(g, d, i, E, G); return; }
      d.opts.forEach((o, k) => {
        const [x, yy, w, h] = this.pillRect(i, k), sel = E.R[d.key] === o[0];
        roundRect(g, x, yy, w, h, 32);
        g.fillStyle = sel ? G.col : 'rgba(255,255,255,0.07)'; g.fill();
        g.lineWidth = 3; g.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,0.25)'; g.stroke();
        text(g, o[1] + (o[0] === d.def && !sel ? '' : ''), x + w / 2, yy + h / 2 + 2, { size: 30, col: sel ? '#14101e' : '#fff', shadow: !sel, maxW: w - 20 });
        if (o[0] === d.def) text(g, 'ふだん', x + w / 2, yy - 6, { size: 15, col: 'rgba(255,255,255,0.55)', shadow: false });
      });
    });
    ['ふだんの ルールに もどす', 'けってい'].forEach((s, k) => {
      const [x, y, w, h] = this.edBtnRect(k), on = E.row === L.defs.length && E.btn === k;
      roundRect(g, x, y, w, h, 40);
      g.fillStyle = on ? (k ? '#ffd24a' : '#ff6a8a') : 'rgba(255,255,255,0.1)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,0.4)'; g.stroke();
      text(g, s, x + w / 2, y + h / 2 + 2, { size: 34, col: on ? '#1a1200' : '#fff', shadow: !on });
    });
    g.restore();
    text(g, '上下: えらぶ    左右 / F / Enter: かえる    G / Esc: もどる    マウス・タッチもOK', W / 2, 1056, { size: 22, col: 'rgba(255,255,255,0.55)', shadow: false });
  },
  drawStepper(g, d, i, E, G) {
    const v = E.R[d.key], k = d.opts.findIndex(o => o[0] === v), y = this.edLayout().rowY(i);
    for (const st of [-1, 1]) {
      const [x, yy, w, h] = this.stepRect(i, st), can = st < 0 ? k > 0 : k < d.opts.length - 1;
      roundRect(g, x, yy, w, h, 34);
      const gr = g.createLinearGradient(0, yy, 0, yy + h);
      gr.addColorStop(0, can ? '#ffffff' : 'rgba(255,255,255,0.12)'); gr.addColorStop(1, can ? G.col : 'rgba(255,255,255,0.06)');
      g.fillStyle = gr; g.fill(); g.lineWidth = 3; g.strokeStyle = can ? '#fff' : 'rgba(255,255,255,0.2)'; g.stroke();
      text(g, st < 0 ? '−' : '+', x + w / 2, yy + h / 2 + 2, { size: 56, en: true, col: can ? '#14101e' : 'rgba(255,255,255,0.3)', shadow: false });
    }
    const cx = this.edLayout().x0 + 560 + 328, pop = E.pop && E.pop.i === i ? 1 + 0.25 * Math.sin(Math.PI * E.pop.t / 0.3) : 1;
    roundRect(g, cx - 170, y - 34, 340, 68, 34); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.stroke();
    g.save(); g.translate(cx, y + 2); g.scale(pop, pop);
    text(g, d.opts[k] ? d.opts[k][1] : String(v), 0, 0, { size: 42, col: v === d.def ? '#fff' : '#ffe27a', stroke: 6, strokeCol: '#0a0a14', maxW: 320 });
    g.restore();
    text(g, 'ふだんは ' + (d.opts.find(o => o[0] === d.def) || [0, d.def])[1], this.edLayout().x0 + 560 + 672, y + 2, { size: 20, col: 'rgba(255,255,255,0.5)', align: 'left', shadow: false, maxW: 168 });
  },
  go(i) {
    Audio2.sfx('ok');
    this.mapSeed++;
    const { n, com } = this.eff(i);
    App.startGame(MENU_GAMES[i].id, { n, com: Array.from({ length: n }, (_, p) => p >= n - com), mapSeed: this.mapSeed });
  },
  cardRect(i) { const w = 540, h = 330, gx = 40, x0 = (W - (w * 3 + gx * 2)) / 2; return [x0 + (i % 3) * (w + gx), 178 + Math.floor(i / 3) * (h + 24), w, h]; },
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
    for (let i = 0; i < 6; i++) this.drawCard(g, i);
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
    const ph = 222, pw = w - 28;
    g.save(); roundRect(g, 14, 14, pw, ph, 18); g.clip();
    const sc = ph / 330; g.translate(14, 14); g.scale(sc, sc);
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
    text(g, G.name, w / 2, 268, { size: 42, col: on ? G.col : '#fff', maxW: w - 30 });
    text(g, G.desc, w / 2, 308, { size: 24, col: '#cdd6f0', shadow: false, maxW: w - 30 });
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
