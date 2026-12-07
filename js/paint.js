// ===== ゲーム7: ぬりぬりバトル (ペンキローラーで 床を 自分の色に ぬって、広く ぬった人の勝ち) =====
'use strict';
GAMES.paint = (() => {
  const AX = 50, AY = 124, AW = W - 100, AH = H - AY - 36;   // ぬれる 床のはんい
  const CELL = 20, GC = Math.floor(AW / CELL), GR = Math.floor(AH / CELL);
  const PR = 46, ACC = 2400, MAXV = 430, DASH_V = 900, DASH_COOL = 1.25;
  const INK_MAX = 100, BOMB_INK = 55;
  const ROLLER = ['roller_red', 'roller_blue', 'roller_green', 'roller_yellow'];
  const PAINT = ['#ff3355', '#2f86ff', '#2fd05a', '#ffc21a'];
  const PAINT_D = ['#c01a36', '#1b5cc4', '#1c9a3e', '#d08f00'];
  const START = { 2: [[0.15, 0.5], [0.85, 0.5]], 3: [[0.15, 0.3], [0.85, 0.3], [0.5, 0.82]], 4: [[0.15, 0.25], [0.85, 0.75], [0.15, 0.75], [0.85, 0.25]] };
  const ITEMS = ['can', 'shoes', 'brush'];
  const ITEM_NAME = { can: 'ペンキ どばっ', shoes: 'スピードアップ', brush: 'ふとローラー' };

  function create(opt) {
    const P = new Particles();
    const N = opt.n;
    const RL = opt.rules || {}, WINS = RL.rounds || 2, TIME = RL.time || 60, ITEMS_ON = RL.items ?? 1, BOMBS_ON = RL.bombs ?? 1;
    const ais = opt.com.map(c => c ? comLevel(new PaintAI(), RL.com) : null);
    let pl, grid, count, layer, lg, bombs, items, itemT, roundT, roundOver, tally, lastTen;

    const game = {
      title: 'ぬりぬりバトル', sub: 'ペンキローラーで 床を 自分の色に ぬりまくれ!', rounds: WINS, bgm: 'paint', roundEndLen: 5.6, roundTextDelay: 2.9,
      rule: `${TIME}秒で いちばん広く ぬった人が ラウンドの勝ち!  先に${WINS}ラウンド取った人の優勝` + (BOMBS_ON ? '  ペンキだんで 遠くも ぬれる' : ''),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'いどう(とおった所を ぬる)'], [K.a, 'ダッシュ(ぶつけると 目が回る)'], [K.b, BOMBS_ON ? 'ペンキだんを 投げる' : '(つかわない)'], ['こつ', '自分の色の上は はやく走れる']];
      },
      portrait(g, p, x, y) { const im = IMG[ROLLER[p]]; if (im) g.drawImage(im, x - 62, y - 62, 124, 124); },
      resetRound() {
        grid = new Int8Array(GC * GR).fill(-1); count = [0, 0, 0, 0];
        layer = makeCanvas(AW, AH); lg = layer.getContext('2d'); lg.lineCap = 'round'; lg.lineJoin = 'round';
        pl = Array.from({ length: N }, (_, i) => {
          const [u, v] = START[N][i], x = AX + AW * u, y = AY + AH * v;
          return { i, x, y, vx: 0, vy: 0, a: u < 0.5 ? 0 : Math.PI, dashT: 0, dashCool: 0, stun: 0, spin: 0, ink: INK_MAX, speedT: 0, brushT: 0, lx: x, ly: y, bob: rand(0, TAU), hitT: 0, pick: null, trail: [] };
        });
        for (const p of pl) splat(p.i, p.x, p.y, 110, 10);
        bombs = []; items = []; itemT = 6; roundT = 0; roundOver = null; tally = null; lastTen = -1;
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); for (const p of pl) p.bob += dt * 3; },
      updateIntro(dt) { P.update(dt); for (const p of pl) p.bob += dt * 3; },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };

    // ---- ぬる ----
    function owner(cx, cy) { return grid[cy * GC + cx]; }
    function setCell(k, c) { const o = grid[k]; if (o === c) return; if (o >= 0) count[o]--; grid[k] = c; count[c]++; }
    function markCircle(c, x, y, r) {
      const x0 = Math.max(0, Math.floor((x - AX - r) / CELL)), x1 = Math.min(GC - 1, Math.floor((x - AX + r) / CELL));
      const y0 = Math.max(0, Math.floor((y - AY - r) / CELL)), y1 = Math.min(GR - 1, Math.floor((y - AY + r) / CELL));
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const px = AX + (cx + 0.5) * CELL, py = AY + (cy + 0.5) * CELL;
        if ((px - x) * (px - x) + (py - y) * (py - y) <= r * r) setCell(cy * GC + cx, c);
      }
    }
    // ローラーの すじ(前の位置から 今の位置まで 太い線)
    function stroke(c, x0, y0, x1, y1, r) {
      lg.lineWidth = r * 2;
      lg.strokeStyle = PAINT[c]; lg.beginPath(); lg.moveTo(x0 - AX, y0 - AY); lg.lineTo(x1 - AX, y1 - AY); lg.stroke();
      const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (CELL * 0.8)));
      for (let k = 1; k <= n; k++) markCircle(c, lerp(x0, x1, k / n), lerp(y0, y1, k / n), r);
    }
    // べちゃっと はねた形(まるに しずくを 足す)
    function splat(c, x, y, r, drops = 14) {
      const ds = Array.from({ length: drops }, () => { const a = rand(0, TAU), d = rand(r * 0.55, r * 1.15); return [Math.cos(a) * d, Math.sin(a) * d, rand(r * 0.12, r * 0.3)]; });
      for (const [col, ox, oy, gr] of [[PAINT_D[c], 1, 4, 2], [PAINT[c], 0, 0, 0]]) {
        lg.fillStyle = col;
        lg.beginPath(); lg.arc(x - AX + ox, y - AY + oy, r * 0.82 + gr, 0, TAU); lg.fill();
        for (const [dx, dy, s] of ds) { lg.beginPath(); lg.arc(x - AX + dx + ox, y - AY + dy + oy, s + gr, 0, TAU); lg.fill(); }
      }
      // つやの 点
      lg.fillStyle = 'rgba(255,255,255,0.35)'; lg.beginPath(); lg.arc(x - AX - r * 0.3, y - AY - r * 0.35, r * 0.16, 0, TAU); lg.fill();
      markCircle(c, x, y, r * 0.95);
    }
    function speedAt(p) {
      const cx = Math.floor((p.x - AX) / CELL), cy = Math.floor((p.y - AY) / CELL);
      if (cx < 0 || cy < 0 || cx >= GC || cy >= GR) return 1;
      const o = owner(cx, cy);
      return o === p.i ? 1.18 : o >= 0 ? 0.82 : 1;
    }

    function step(dt, ended) {
      if (!ended) roundT += dt;
      P.update(dt);
      const rem = TIME - roundT;
      if (!ended && rem <= 10 && Math.ceil(rem) !== lastTen && rem > 0) { lastTen = Math.ceil(rem); Audio2.sfx(rem <= 3.5 ? 'count' : 'warn'); }
      // アイテム
      if (ITEMS_ON && !ended) {
        itemT -= dt;
        if (itemT <= 0 && items.length < 2) {
          itemT = ITEMS_ON > 1 ? rand(3.5, 5.5) : rand(7, 10);
          items.push({ k: pick(ITEMS), x: rand(AX + 140, AX + AW - 140), y: rand(AY + 120, AY + AH - 120), t: 0 });
          Audio2.sfx('pad', 0.1);
        }
      }
      for (const it of items) it.t += dt;
      // プレイヤー
      for (const p of pl) {
        p.bob += dt * 3; p.hitT = Math.max(0, p.hitT - dt);
        p.stun = Math.max(0, p.stun - dt); p.dashT = Math.max(0, p.dashT - dt); p.dashCool -= dt;
        p.speedT = Math.max(0, p.speedT - dt); p.brushT = Math.max(0, p.brushT - dt);
        p.ink = Math.min(INK_MAX, p.ink + dt * 13);
        if (p.pick) { p.pick.t += dt; if (p.pick.t > 1.2) p.pick = null; }
        for (const t of p.trail) t.t += dt; p.trail = p.trail.filter(t => t.t < 0.25);
        let inp = pads[p.i];
        if (ais[p.i]) inp = ais[p.i].think(dt, p, { pl, grid, GC, GR, CELL, AX, AY, AW, AH, items, ink: p.ink, BOMB_INK, BOMBS_ON });
        if (ended || p.stun > 0) inp = { x: 0, y: 0, pa: false, pb: false };
        const k = speedAt(p) * (p.speedT > 0 ? 1.35 : 1);
        p.vx += inp.x * ACC * dt; p.vy += inp.y * ACC * dt;
        if (inp.pa && p.dashCool <= 0) {
          let dx = inp.x, dy = inp.y; if (!dx && !dy) { dx = Math.cos(p.a); dy = Math.sin(p.a); }
          const m = Math.hypot(dx, dy); dx /= m; dy /= m;
          p.vx = dx * DASH_V; p.vy = dy * DASH_V; p.dashT = 0.32; p.dashCool = DASH_COOL; Audio2.sfx('dash');
          for (let i = 0; i < 8; i++) P.add({ kind: 'glow', x: p.x - dx * 30, y: p.y - dy * 30, vx: -dx * rand(100, 300) + rand(-60, 60), vy: -dy * rand(100, 300) + rand(-60, 60), drag: 0.08, size: rand(10, 18), life: 0.35, col: PAINT[p.i] });
        }
        if (inp.pb && BOMBS_ON && p.ink >= BOMB_INK) {
          p.ink -= BOMB_INK;
          const sp = Math.hypot(p.vx, p.vy), dx = Math.cos(p.a), dy = Math.sin(p.a), d = 360 + sp * 0.35;
          bombs.push({ c: p.i, x0: p.x, y0: p.y, x1: clamp(p.x + dx * d, AX + 40, AX + AW - 40), y1: clamp(p.y + dy * d, AY + 40, AY + AH - 40), t: 0, len: 0.55 });
          Audio2.sfx('shoot2');
        }
        const lim = (p.dashT > 0 ? DASH_V : MAXV * k), sp = Math.hypot(p.vx, p.vy);
        if (sp > lim) { p.vx *= lim / sp; p.vy *= lim / sp; }
        const f = Math.exp(-(p.dashT > 0 ? 1.2 : 4.2) * dt); if (!inp.x && !inp.y) { p.vx *= f; p.vy *= f; } else { p.vx *= Math.exp(-1.2 * dt); p.vy *= Math.exp(-1.2 * dt); }
        p.x += p.vx * dt; p.y += p.vy * dt;
        // かべ
        if (p.x < AX + PR) { p.x = AX + PR; p.vx = Math.abs(p.vx) * 0.4; }
        if (p.x > AX + AW - PR) { p.x = AX + AW - PR; p.vx = -Math.abs(p.vx) * 0.4; }
        if (p.y < AY + PR) { p.y = AY + PR; p.vy = Math.abs(p.vy) * 0.4; }
        if (p.y > AY + AH - PR) { p.y = AY + AH - PR; p.vy = -Math.abs(p.vy) * 0.4; }
        if (p.stun > 0) p.spin += dt * 16;
        else if (Math.hypot(p.vx, p.vy) > 40) p.a += clamp(angDiff(p.a, Math.atan2(p.vy, p.vx)), -11 * dt, 11 * dt);
        if (p.dashT > 0) p.trail.push({ x: p.x, y: p.y, a: p.a, t: 0 });
        // ローラーで ぬる(体の前の ローラーの位置)
        const rx = p.x + Math.cos(p.a) * 30, ry = p.y + Math.sin(p.a) * 30;
        if (!ended && p.stun <= 0) {
          const r = (p.brushT > 0 ? 62 : 36) * (p.dashT > 0 ? 1.15 : 1);
          if (Math.hypot(rx - p.lx, ry - p.ly) > 2) stroke(p.i, p.lx, p.ly, rx, ry, r);
          if (Math.random() < dt * 6 * (Math.hypot(p.vx, p.vy) / MAXV)) P.add({ kind: 'glow', x: rx + rand(-20, 20), y: ry + rand(-20, 20), vx: rand(-40, 40), vy: rand(-40, 40), size: rand(5, 10), life: 0.4, col: PAINT[p.i], alpha: 0.7, layer: 0 });
        }
        p.lx = rx; p.ly = ry;
        // アイテムを とる
        for (const it of items) if (!it.got && dist(p.x, p.y, it.x, it.y) < PR + 34) {
          it.got = true; Audio2.sfx('pickup'); p.pick = { s: ITEM_NAME[it.k], t: 0 };
          if (it.k === 'can') { splat(p.i, p.x, p.y, 190, 22); FX.shake(8, 0.25); for (let i = 0; i < 24; i++) { const a = rand(0, TAU), v = rand(200, 600); P.add({ kind: 'glow', x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.07, size: rand(10, 20), life: rand(0.4, 0.8), col: PAINT[p.i] }); } }
          if (it.k === 'shoes') p.speedT = 6;
          if (it.k === 'brush') p.brushT = 7;
        }
      }
      items = items.filter(it => !it.got && it.t < 14);
      // ぶつかる(ダッシュで当てると 相手は目が回る)
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = pl[i], b = pl[j];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= PR * 2 || d < 0.01) continue;
        const nx = dx / d, ny = dy / d, pen = PR * 2 - d;
        a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2;
        const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (vn > 0) { a.vx -= vn * nx * 0.9; a.vy -= vn * ny * 0.9; b.vx += vn * nx * 0.9; b.vy += vn * ny * 0.9; }
        for (const [s, t, sg] of [[a, b, 1], [b, a, -1]]) {
          if (s.dashT > 0 && t.stun <= 0 && !ended) {
            t.stun = 1.1; t.hitT = 0.2; t.vx += nx * sg * 600; t.vy += ny * sg * 600; s.dashT = 0;
            splat(s.i, t.x, t.y, 85, 12);
            Audio2.sfx('bump'); FX.shake(10, 0.25);
            P.add({ kind: 'ring', x: t.x, y: t.y, size: 30, grow: 400, life: 0.35, col: '#fff', lw: 10 });
            for (let k = 0; k < 16; k++) { const an = rand(0, TAU), v = rand(200, 600); P.add({ kind: 'spark', x: t.x, y: t.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, size: 3, life: rand(0.2, 0.4), col: PAINT[s.i] }); }
          }
        }
      }
      // ペンキだん
      for (const b of bombs) {
        b.t += dt;
        if (b.t >= b.len && !b.done) {
          b.done = true; splat(b.c, b.x1, b.y1, 125, 18); Audio2.sfx('splash', 0.05); FX.shake(5, 0.15);
          P.add({ kind: 'ring', x: b.x1, y: b.y1, size: 30, grow: 380, life: 0.35, col: PAINT[b.c], lw: 12 });
          for (let k = 0; k < 18; k++) { const an = rand(0, TAU), v = rand(150, 500); P.add({ kind: 'glow', x: b.x1, y: b.y1, vx: Math.cos(an) * v, vy: Math.sin(an) * v, drag: 0.08, size: rand(8, 18), life: rand(0.3, 0.6), col: PAINT[b.c] }); }
          for (const p of pl) if (p.i !== b.c && dist(p.x, p.y, b.x1, b.y1) < 110 && p.stun <= 0) { p.stun = 0.6; p.hitT = 0.2; }
        }
      }
      bombs = bombs.filter(b => !b.done);
      // 時間切れ
      if (!ended && roundT >= TIME && roundOver === null) {
        const sc = count.slice(0, N), best = Math.max(...sc), win = sc.filter(s => s === best).length > 1 ? -1 : sc.indexOf(best);
        tally = { t: 0, sc, win }; roundOver = win; Audio2.sfx('whistle');
      }
      if (tally) tally.t += dt;
    }

    // ---- 描画 ----
    // 床は 1まいに まとめておく(毎コマ 1回 描くだけ)
    let floorC = null;
    function drawFloor(g) {
      if (!floorC && IMG.paint_floor) {
        floorC = makeCanvas(W, H); const f = floorC.getContext('2d');
        f.drawImage(IMG.paint_floor, 0, 0, W, H);
        f.fillStyle = 'rgba(30,20,10,0.38)';
        f.fillRect(0, 0, W, AY); f.fillRect(0, AY + AH, W, H - AY - AH); f.fillRect(0, AY, AX, AH); f.fillRect(AX + AW, AY, W - AX - AW, AH);
        f.save(); f.shadowColor = 'rgba(0,0,0,0.45)'; f.shadowBlur = 18; roundRect(f, AX, AY, AW, AH, 18); f.lineWidth = 6; f.strokeStyle = 'rgba(255,255,255,0.75)'; f.stroke(); f.restore();
      }
      if (floorC) g.drawImage(floorC, 0, 0); else { g.fillStyle = '#e9dfcc'; g.fillRect(0, 0, W, H); }
    }
    function drawPaint(g) { g.drawImage(layer, AX, AY); }
    function drawItem(g, it) {
      const im = IMG['pi_' + it.k], b = Math.sin(it.t * 4) * 6, s = 84 * Math.min(1, it.t * 4);
      const blink = it.t > 11 && Math.floor(it.t * 8) % 2 === 0;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55; g.drawImage(glowSprite('#fff6c0'), it.x - 70, it.y - 70 + b, 140, 140); g.restore();
      g.save(); g.globalAlpha = 0.3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(it.x, it.y + 38, 34, 10, 0, 0, TAU); g.fill(); g.restore();
      if (im && !blink) g.drawImage(im, it.x - s / 2, it.y - s / 2 + b, s, s * im.height / im.width);
    }
    function drawBomb(g, b) {
      const u = b.t / b.len, x = lerp(b.x0, b.x1, u), y = lerp(b.y0, b.y1, u), h = Math.sin(u * Math.PI) * 140;
      g.save(); g.globalAlpha = 0.3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, y, 22 * (1 - u * 0.2), 9, 0, 0, TAU); g.fill(); g.restore();
      // ねらった場所
      g.save(); g.globalAlpha = 0.5 + 0.3 * Math.sin(b.t * 30); g.strokeStyle = PAINT[b.c]; g.lineWidth = 5; g.setLineDash([14, 10]);
      g.beginPath(); g.arc(b.x1, b.y1, 110, 0, TAU); g.stroke(); g.restore();
      const gr = g.createRadialGradient(x - 8, y - h - 8, 2, x, y - h, 26); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, PAINT[b.c]); gr.addColorStop(1, PAINT_D[b.c]);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y - h, 24, 0, TAU); g.fill();
    }
    function drawPlayer(g, p) {
      const im = IMG[ROLLER[p.i]]; if (!im) return;
      const s = 128, bob = Math.sin(p.bob) * 2;
      for (const t of p.trail) { g.save(); g.globalAlpha = 0.3 * (1 - t.t / 0.25); g.translate(t.x, t.y); g.rotate(t.a + Math.PI / 2); g.drawImage(tinted(im, PAINT[p.i]), -s / 2, -s / 2, s, s); g.restore(); }
      g.save(); g.globalAlpha = 0.4; g.drawImage(tinted(im, '#000', 6), p.x - s / 2 + 6, p.y - s / 2 + 12, s, s); g.restore();
      g.save(); g.translate(p.x, p.y + bob); g.rotate(p.a + Math.PI / 2 + (p.stun > 0 ? Math.sin(p.spin) * 0.6 : 0));
      if (p.brushT > 0) g.scale(1.18, 1.18);
      g.drawImage(im, -s / 2, -s / 2, s, s);
      if (p.hitT > 0) { g.globalAlpha = p.hitT / 0.2; g.drawImage(tinted(im, '#fff'), -s / 2, -s / 2, s, s); }
      g.restore();
      // 目が回っている
      if (p.stun > 0) for (let k = 0; k < 3; k++) { const a = performance.now() / 160 + k * TAU / 3; text(g, '★', p.x + Math.cos(a) * 40, p.y - 56 + Math.sin(a) * 12, { size: 26, col: '#ffe066', shadow: false }); }
      // 色リング と ペンキだんの たまり具合
      g.save(); g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(p.x, p.y, PR + 16, 0, TAU); g.stroke();
      g.strokeStyle = PAINT[p.i]; g.beginPath(); g.arc(p.x, p.y, PR + 16, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - p.dashCool / DASH_COOL, 0, 1)); g.stroke();
      if (BOMBS_ON) { const full = p.ink >= BOMB_INK; g.lineWidth = 5; g.strokeStyle = full ? '#fff' : 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(p.x, p.y, PR + 26, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 0.5 * (p.ink / INK_MAX)); g.stroke(); }
      g.restore();
      if (p.pick) text(g, p.pick.s + '!', p.x, p.y - 90 - p.pick.t * 30, { size: 30, col: '#fff', stroke: 7, strokeCol: PAINT_D[p.i], alpha: 1 - p.pick.t / 1.2 });
    }
    function draw(g) {
      drawFloor(g); drawPaint(g);
      P.draw(g, 0);
      for (const it of items) drawItem(g, it);
      for (const p of pl) drawPlayer(g, p);
      for (const b of bombs) drawBomb(g, b);
      P.draw(g, 1);
      for (const p of pl) playerTag(g, p.i, p.x, p.y - PR - 30, game.match);
      drawHud(g);
      if (tally) drawTally(g);
      const rem = TIME - roundT;
      if (rem <= 10 && rem > 0 && !tally) {
        const k = rem % 1;
        text(g, Math.ceil(rem) + '', W / 2, H / 2, { size: 220 * (1 + k * 0.25), en: true, col: '#fff', stroke: 14, strokeCol: '#5a1030', alpha: 0.35 + 0.4 * k });
      }
    }
    function drawHud(g) {
      const M = game.match, total = GC * GR;
      g.fillStyle = 'rgba(14,10,24,0.9)'; g.fillRect(0, 0, W, 108);
      // みんなの ぬった割合の 帯
      const bx = 520, bw = W - 1040, by = 62;
      roundRect(g, bx, by, bw, 30, 15); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fill();
      g.save(); roundRect(g, bx, by, bw, 30, 15); g.clip();
      let x = bx; for (let p = 0; p < N; p++) { const w = bw * count[p] / total; g.fillStyle = PAINT[p]; g.fillRect(x, by, w, 30); x += w; }
      g.restore();
      const rem = Math.max(0, TIME - roundT);
      text(g, Math.ceil(rem) + '', W / 2, 32, { size: 44, en: true, col: rem <= 10 ? '#ff6070' : '#fff' });
      const slots = N === 2 ? [30, W - 500] : N === 3 ? [30, W - 500, -1] : [30, W - 500, 30, W - 500];
      for (let p = 0; p < N; p++) {
        let x0 = slots[p], y0 = N > 2 && p >= 2 ? 56 : 8;
        if (N === 3 && p === 2) { x0 = 30; y0 = 56; }
        const im = IMG[ROLLER[p]], h = N > 2 ? 44 : 90;
        if (im) g.drawImage(im, x0, y0, h, h);
        const pct = Math.round(100 * count[p] / total);
        text(g, pname(opt, p), x0 + h + 12, y0 + h / 2 - (N > 2 ? 0 : 16), { size: N > 2 ? 26 : 32, en: true, col: P_COL[p], align: 'left', maxW: 110 });
        text(g, pct + '%', x0 + h + (N > 2 ? 140 : 12), y0 + h / 2 + (N > 2 ? 0 : 20), { size: N > 2 ? 30 : 40, en: true, col: '#fff', align: 'left' });
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => x0 + h + 240 + i * 28, y0 + h / 2, 10, 5);
      }
    }
    // 時間切れの あとの 集計
    function drawTally(g) {
      const k = Math.min(1, tally.t * 1.6, Math.max(0, (3.1 - tally.t) * 2.5)), total = GC * GR;
      if (k <= 0) return;
      g.save(); g.globalAlpha = k;
      g.fillStyle = `rgba(8,6,16,${0.55 * k})`; g.fillRect(0, 0, W, H);
      const bw = 1100, x0 = (W - bw) / 2, rowH = 110, y0 = H / 2 - (N * rowH) / 2 + 40;
      text(g, 'しゅうけい', W / 2, y0 - 90, { size: 70, col: '#fff', stroke: 10, strokeCol: '#301040', alpha: k });
      const maxS = Math.max(1, ...tally.sc);
      for (let p = 0; p < N; p++) {
        const y = y0 + p * rowH, grow = clamp((tally.t - 0.3) / 1.2, 0, 1), w = (bw - 260) * (tally.sc[p] / maxS) * easeOutCubic(grow);
        const im = IMG[ROLLER[p]]; if (im) g.drawImage(im, x0, y - 45, 90, 90);
        roundRect(g, x0 + 110, y - 30, bw - 260, 60, 30); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fill();
        if (w > 2) { roundRect(g, x0 + 110, y - 30, Math.max(60, w), 60, 30); const gr = g.createLinearGradient(0, y - 30, 0, y + 30); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, PAINT[p]); gr.addColorStop(1, PAINT_D[p]); g.fillStyle = gr; g.fill(); }
        text(g, Math.round(100 * tally.sc[p] / total * easeOutCubic(grow)) + '%', x0 + bw - 70, y, { size: 52, en: true, col: tally.win === p && grow >= 1 ? '#ffe066' : '#fff' });
        if (tally.win === p && grow >= 1) text(g, '👑', x0 + 45, y - 62, { size: 46, shadow: false });
      }
      g.restore();
    }
    game.dbg = () => ({ pl, count, grid, items, bombs, roundT });
    game.resetRound(0);
    return game;
  }

  // ===== COM: まだ自分の色でない 近い所を ねらって ぬる =====
  class PaintAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false }; this.reset(); }
    reset() { this.re = 0; this.tx = 0; this.ty = 0; this.wob = rand(0, TAU); }
    think(dt, me, K) {
      const o = this.o; o.pa = false; o.pb = false;
      this.re -= dt; this.wob += dt;
      const { grid, GC, GR, CELL, AX, AY, items } = K;
      if (this.re <= 0 || dist(me.x, me.y, this.tx, this.ty) < 50) {
        this.re = rand(0.7, 1.4);
        let best = -1e9;
        for (let k = 0; k < 60; k++) {
          const cx = randi(1, GC - 2), cy = randi(1, GR - 2), ow = grid[cy * GC + cx];
          if (ow === me.i) continue;
          const x = AX + (cx + 0.5) * CELL, y = AY + (cy + 0.5) * CELL;
          // まわりも ぬれていない所ほど よい
          let free = 0; for (let dy = -2; dy <= 2; dy += 2) for (let dx = -2; dx <= 2; dx += 2) { const c2 = clamp(cx + dx, 0, GC - 1), r2 = clamp(cy + dy, 0, GR - 1); if (grid[r2 * GC + c2] !== me.i) free++; }
          const sc = free * 0.6 + (ow >= 0 ? 1.2 : 0) - dist(me.x, me.y, x, y) / (this.strong ? 260 : 220) + rand(0, 1.5);
          if (sc > best) { best = sc; this.tx = x; this.ty = y; }
        }
        for (const it of items) if (dist(me.x, me.y, it.x, it.y) < 500) { this.tx = it.x; this.ty = it.y; }
      }
      const dx = this.tx - me.x, dy = this.ty - me.y, d = Math.hypot(dx, dy) || 1;
      o.x = dx / d + Math.cos(this.wob * 2.1) * 0.25; o.y = dy / d + Math.sin(this.wob * 1.7) * 0.25;
      if (d > 380 && me.dashCool <= 0 && Math.random() < dt * 2) o.pa = true;
      for (const f of K.pl) if (f !== me && f.stun <= 0 && dist(f.x, f.y, me.x, me.y) < 220 && me.dashCool <= 0 && Math.random() < dt * (this.strong ? 6 : 2.5)) {
        const a = Math.atan2(f.y - me.y, f.x - me.x); o.x = Math.cos(a); o.y = Math.sin(a); o.pa = true;
      }
      if (K.BOMBS_ON && K.ink >= K.BOMB_INK && Math.random() < dt * (this.strong ? 1.2 : 0.5)) o.pb = true;
      return o;
    }
  }
  return {
    create, name: 'ぬりぬりバトル', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 2 },
      { key: 'time', label: '1ラウンドの時間', num: [20, 180, 10], unit: '秒', def: 60 },
      { key: 'bombs', label: 'ペンキだん', opts: [[0, 'なし'], [1, 'あり']], def: 1 },
      { key: 'items', label: 'アイテム', opts: [[0, 'なし'], [1, 'ふつう'], [2, 'たくさん']], def: 1 },
    ],
  };
})();
