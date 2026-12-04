// ===== ゲーム6: エアホッケー (2人用、7点先取) =====
'use strict';
GAMES.hockey = (() => {
  const X0 = 170, X1 = W - 170, Y0 = 190, Y1 = 1000, MX = W / 2, MY = (Y0 + Y1) / 2;
  const MR = 56, PR = 34;
  const MALLET_IMG = ['mallet_red', 'mallet_blue'];

  function create(opt) {
    const P = new Particles();
    let mal, puck, roundOver, goalT, scorer, layer, bg, railFlash, lastHit, serveSide;
    const RL = opt.rules || {}, GOAL_H = RL.goal || 165, PTS = RL.rounds || 7;
    const MAXV = [2100, 3000, 3800][RL.speed ?? 1], FRIC = [0.9, 0.3, 0.12][RL.speed ?? 1];
    const ais = opt.com.map(c => c ? comLevel(new HockeyAI(), RL.com) : null);

    const game = {
      title: 'エアホッケー', sub: 'マレットで パックを打って 相手のゴールへ!', rounds: PTS, bgm: 'hockey', introLen: 1.3, roundEndLen: 2.2,
      introSub: 'FACE OFF',
      rule: `先に${PTS}点取ったほうの勝ち!  かべに当てて ななめから ねらおう`,
      introLabel(M) { return `${M.score[0]} - ${M.score[1]}`; },
      roundLabel(w) { return 'GOAL!!'; },
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'マレットを動かす'], [K.a, 'スマッシュ(強く打つ)'], [K.b, 'おしている間 ゆっくり動く'], ['こつ', 'かべに はねかえして ねらおう']];
      },
      portrait(g, p, x, y) { const im = IMG[MALLET_IMG[p]]; if (im) g.drawImage(im, x - 60, y - 60, 120, 120); },
      resetRound(n) {
        mal = [0, 1].map(i => ({ i, x: i ? X1 - 150 : X0 + 150, y: MY, vx: 0, vy: 0, smashT: 0, smashCool: 0, hitT: 0 }));
        serveSide = scorer === null || scorer === undefined ? (n % 2) : 1 - scorer;
        puck = { x: serveSide ? MX + 300 : MX - 300, y: MY, vx: 0, vy: 0, a: 0, va: 0, trail: [], on: true, slowT: 0 };
        roundOver = null; goalT = 0; scorer = null; railFlash = []; lastHit = -1;
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); },
      updateIntro(dt) { P.update(dt); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };

    // ---- 背景と台を一度だけ描く ----
    bg = makeCanvas(W, H);
    (() => {
      const g = bg.getContext('2d');
      let gr = g.createRadialGradient(W / 2, H * 0.45, 100, W / 2, H / 2, 1200);
      gr.addColorStop(0, '#2a1d4a'); gr.addColorStop(0.6, '#120c24'); gr.addColorStop(1, '#05030c');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // ゲームセンターの ぼやけた光
      g.save(); g.filter = 'blur(18px)'; g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 70; i++) {
        const x = rand(0, W), y = rand(0, H * 0.55), r = rand(14, 70), col = pick(['#ff2a8a', '#2ad4ff', '#ffd02a', '#8a5cff', '#2aff9c', '#ff6a2a']);
        g.globalAlpha = rand(0.08, 0.3); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
      g.restore();
      // 床
      gr = g.createLinearGradient(0, H * 0.6, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.7)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // 台の本体(かげ→ふち)
      g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 60; g.shadowOffsetY = 30;
      roundRect(g, X0 - 60, Y0 - 60, X1 - X0 + 120, Y1 - Y0 + 120, 70);
      gr = g.createLinearGradient(0, Y0 - 60, 0, Y1 + 60); gr.addColorStop(0, '#4a4f5c'); gr.addColorStop(0.5, '#262a33'); gr.addColorStop(1, '#14161c');
      g.fillStyle = gr; g.fill(); g.restore();
      roundRect(g, X0 - 60, Y0 - 60, X1 - X0 + 120, Y1 - Y0 + 120, 70); g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 3; g.stroke();
      // 台の面
      layer = makeCanvas(W, H);
      const t = layer.getContext('2d');
      t.save(); roundRect(t, X0, Y0, X1 - X0, Y1 - Y0, 40); t.clip();
      gr = t.createLinearGradient(X0, Y0, X1, Y1); gr.addColorStop(0, '#f4f8ff'); gr.addColorStop(0.5, '#dfe8f6'); gr.addColorStop(1, '#c9d6ea');
      t.fillStyle = gr; t.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
      // 空気の穴
      t.fillStyle = 'rgba(40,60,90,0.22)';
      for (let y = Y0 + 18; y < Y1; y += 26) for (let x = X0 + 18 + ((y / 26) % 2) * 13; x < X1; x += 26) { t.beginPath(); t.arc(x, y, 1.8, 0, TAU); t.fill(); }
      // 線
      t.lineWidth = 6; t.strokeStyle = 'rgba(220,40,60,0.55)';
      t.beginPath(); t.arc(X0, MY, 210, -Math.PI / 2, Math.PI / 2); t.stroke();
      t.strokeStyle = 'rgba(30,110,230,0.55)';
      t.beginPath(); t.arc(X1, MY, 210, Math.PI / 2, Math.PI * 1.5); t.stroke();
      t.strokeStyle = 'rgba(30,40,70,0.45)'; t.lineWidth = 8; t.beginPath(); t.moveTo(MX, Y0); t.lineTo(MX, Y1); t.stroke();
      t.lineWidth = 5; t.beginPath(); t.arc(MX, MY, 130, 0, TAU); t.stroke();
      t.fillStyle = 'rgba(30,40,70,0.45)'; t.beginPath(); t.arc(MX, MY, 14, 0, TAU); t.fill();
      t.strokeStyle = 'rgba(220,40,60,0.35)'; t.lineWidth = 4; t.beginPath(); t.moveTo(X0 + 420, Y0); t.lineTo(X0 + 420, Y1); t.stroke();
      t.strokeStyle = 'rgba(30,110,230,0.35)'; t.beginPath(); t.moveTo(X1 - 420, Y0); t.lineTo(X1 - 420, Y1); t.stroke();
      // ふちの内がわのかげ
      gr = t.createLinearGradient(0, Y0, 0, Y0 + 40); gr.addColorStop(0, 'rgba(0,0,30,0.35)'); gr.addColorStop(1, 'rgba(0,0,30,0)'); t.fillStyle = gr; t.fillRect(X0, Y0, X1 - X0, 40);
      // 光のうつりこみ
      gr = t.createLinearGradient(X0, Y0, X0 + 700, Y1); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.4, 'rgba(255,255,255,0)'); t.fillStyle = gr; t.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
      t.restore();
      // ゴールの口
      for (const side of [0, 1]) {
        const x = side ? X1 : X0 - 26;
        roundRect(t, x, MY - GOAL_H, 26, GOAL_H * 2, 8); t.fillStyle = '#05060a'; t.fill();
      }
    })();

    // ---- 1フレーム ----
    function step(dt, ended) {
      P.update(dt);
      for (const f of railFlash) f.t += dt; railFlash = railFlash.filter(f => f.t < 0.4);
      for (const m of mal) {
        let inp = pads[m.i];
        if (ais[m.i]) inp = ais[m.i].think(dt, m, puck, { X0, X1, Y0, Y1, MX, MY, MR, PR, GOAL_H });
        if (ended) inp = { x: 0, y: 0, pa: false, pb: false, b: false };
        m.smashT = Math.max(0, m.smashT - dt); m.smashCool -= dt; m.hitT = Math.max(0, m.hitT - dt);
        if (inp.pa && m.smashCool <= 0) {
          m.smashT = 0.15; m.smashCool = 0.7; Audio2.sfx('smash', 0.1);
          let dx = inp.x, dy = inp.y; if (!dx && !dy) { dx = puck.x - m.x; dy = puck.y - m.y; }
          const l = Math.hypot(dx, dy) || 1; m.sdx = dx / l; m.sdy = dy / l;
        }
        let tvx = inp.x * (inp.b ? 600 : 1300), tvy = inp.y * (inp.b ? 600 : 1300);
        if (m.smashT > 0) { tvx = m.sdx * 2300; tvy = m.sdy * 2300; }
        const k = 1 - Math.exp(-(m.smashT > 0 ? 40 : 16) * dt);
        m.vx = lerp(m.vx, tvx, k); m.vy = lerp(m.vy, tvy, k);
        m.x += m.vx * dt; m.y += m.vy * dt;
        // 自分の半分の中だけ
        const xa = m.i ? MX + MR : X0 + MR, xb = m.i ? X1 - MR : MX - MR;
        if (m.x < xa) { m.x = xa; m.vx = Math.max(0, m.vx); } if (m.x > xb) { m.x = xb; m.vx = Math.min(0, m.vx); }
        if (m.y < Y0 + MR) { m.y = Y0 + MR; m.vy = Math.max(0, m.vy); } if (m.y > Y1 - MR) { m.y = Y1 - MR; m.vy = Math.min(0, m.vy); }
        if (m.smashT > 0 && Math.random() < 0.8) P.add({ kind: 'glow', x: m.x, y: m.y, size: 40, life: 0.18, col: P_COL[m.i], alpha: 0.6, layer: 0 });
      }
      if (puck.on) {
        const n = 8, h = dt / n;
        for (let k = 0; k < n; k++) puckStep(h, ended);
        puck.vx *= Math.exp(-FRIC * dt); puck.vy *= Math.exp(-FRIC * dt);
        puck.a += puck.va * dt; puck.va *= Math.exp(-0.8 * dt);
        puck.trail.push([puck.x, puck.y]); if (puck.trail.length > 12) puck.trail.shift();
        const sp = Math.hypot(puck.vx, puck.vy);
        if (sp > 1500 && Math.random() < 0.7) P.add({ kind: 'glow', x: puck.x, y: puck.y, size: 26, life: 0.25, col: lastHit >= 0 ? P_COL[lastHit] : '#ffffff', alpha: 0.6, layer: 0 });
      }
      if (goalT > 0) { goalT += dt; if (goalT > 1.0 && roundOver === null) roundOver = scorer; }
    }
    function puckStep(h, ended) {
      puck.x += puck.vx * h; puck.y += puck.vy * h;
      const inMouth = Math.abs(puck.y - MY) < GOAL_H - PR * 0.3;
      // 上下のかべ
      if (puck.y < Y0 + PR) { puck.y = Y0 + PR; if (puck.vy < 0) { puck.vy = -puck.vy * 0.9; wallHit(puck.x, Y0, puck.vy); } }
      if (puck.y > Y1 - PR) { puck.y = Y1 - PR; if (puck.vy > 0) { puck.vy = -puck.vy * 0.9; wallHit(puck.x, Y1, puck.vy); } }
      // 左右のかべとゴール
      if (puck.x < X0 + PR && !inMouth) { puck.x = X0 + PR; if (puck.vx < 0) { puck.vx = -puck.vx * 0.9; wallHit(X0, puck.y, puck.vx); } }
      if (puck.x > X1 - PR && !inMouth) { puck.x = X1 - PR; if (puck.vx > 0) { puck.vx = -puck.vx * 0.9; wallHit(X1, puck.y, puck.vx); } }
      // ゴールの角
      for (const cx of [X0, X1]) for (const cy of [MY - GOAL_H, MY + GOAL_H]) {
        const d = dist(puck.x, puck.y, cx, cy);
        if (d < PR && d > 0) { const nx = (puck.x - cx) / d, ny = (puck.y - cy) / d; puck.x = cx + nx * PR; puck.y = cy + ny * PR; const vn = puck.vx * nx + puck.vy * ny; if (vn < 0) { puck.vx -= 1.8 * vn * nx; puck.vy -= 1.8 * vn * ny; wallHit(cx, cy, vn); } }
      }
      if (scorer === null && !ended) {
        if (puck.x < X0 - PR * 0.4) goal(1);
        else if (puck.x > X1 + PR * 0.4) goal(0);
      }
      if (puck.x < X0 - 60 || puck.x > X1 + 60) { puck.vx = 0; puck.vy = 0; }
      // マレット
      for (const m of mal) {
        const d = dist(puck.x, puck.y, m.x, m.y);
        if (d < MR + PR && d > 0) {
          const nx = (puck.x - m.x) / d, ny = (puck.y - m.y) / d;
          puck.x = m.x + nx * (MR + PR + 0.5); puck.y = m.y + ny * (MR + PR + 0.5);
          const rvx = puck.vx - m.vx, rvy = puck.vy - m.vy, vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            puck.vx -= 1.92 * vn * nx; puck.vy -= 1.92 * vn * ny;
            puck.va += (rvx * -ny + rvy * nx) * 0.01;
            if (m.smashT > 0) { puck.vx += nx * 500; puck.vy += ny * 500; m.smashT = 0; }
            const sp = Math.hypot(puck.vx, puck.vy); if (sp > MAXV) { puck.vx *= MAXV / sp; puck.vy *= MAXV / sp; }
            lastHit = m.i; m.hitT = 0.12;
            const hx = m.x + nx * MR, hy = m.y + ny * MR, pw = -vn;
            if (pw > 150) {
              Audio2.sfx('puck', 0.04);
              P.add({ kind: 'ring', x: hx, y: hy, size: 10, grow: 160 + pw * 0.1, life: 0.25, col: P_COL_LIGHT[m.i], lw: 6 });
              for (let i = 0; i < 6 + pw / 200; i++) { const a = Math.atan2(ny, nx) + rand(-1, 1), v = rand(150, 400 + pw * 0.2); P.add({ kind: 'spark', x: hx, y: hy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 2.5, life: 0.25, col: P_COL_LIGHT[m.i] }); }
              if (pw > 1600) { FX.shake(8, 0.2); FX.slowmo(0.5, 0.08); }
            }
          }
        }
      }
    }
    function wallHit(x, y, v) {
      if (Math.abs(v) < 120) return;
      Audio2.sfx('puckWall', 0.04);
      railFlash.push({ x, y, t: 0, col: x < MX ? P_COL[0] : P_COL[1] });
      P.burst(x, y, 5, () => ({ kind: 'spark', vx: rand(-250, 250), vy: rand(-250, 250), size: 2, life: 0.2, col: '#ffffff' }));
    }
    function goal(s) {
      scorer = s; goalT = 0.001; puck.on = true;
      Audio2.sfx('horn'); Audio2.sfx('cheer'); FX.shake(14, 0.5); FX.flash(0.35, P_COL_LIGHT[s]); FX.slowmo(0.3, 0.6);
      const gx = s ? X0 : X1;
      for (let i = 0; i < 50; i++) { const a = rand(-1.2, 1.2) + (s ? 0 : Math.PI), v = rand(200, 1000); P.add({ kind: 'glow', x: gx, y: puck.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.05, size: rand(12, 26), life: rand(0.6, 1.2), col: P_COL[s] }); }
      for (let i = 0; i < 120; i++) P.add({ kind: 'confetti', x: rand(0, W), y: rand(-300, -20), vx: rand(-80, 80), vy: rand(150, 380), vr: rand(-8, 8), size: rand(12, 22), life: rand(2.5, 4), col: pick([P_COL[s], '#ffffff', '#ffd23a', P_COL_LIGHT[s]]), drag: 0.01 });
      P.add({ kind: 'ring', x: gx, y: puck.y, size: 30, grow: 1200, life: 0.6, col: '#fff', lw: 16 });
    }

    // ---- 描画 ----
    function draw(g) {
      g.drawImage(bg, 0, 0);
      // 光るふち(左は赤、右は青)
      const t = performance.now() / 1000;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const side of [0, 1]) {
        const col = P_COL[side], x = side ? MX : X0 - 30, w = X1 + 30 - MX;
        const pulse = 0.75 + 0.25 * Math.sin(t * 2 + side * 2);
        g.globalAlpha = 0.9 * pulse; g.strokeStyle = col; g.lineWidth = 7; g.shadowColor = col; g.shadowBlur = 25;
        g.save(); g.beginPath(); g.rect(x, Y0 - 80, w, Y1 - Y0 + 160); g.clip();
        roundRect(g, X0 - 30, Y0 - 30, X1 - X0 + 60, Y1 - Y0 + 60, 54); g.stroke(); g.restore();
      }
      g.shadowBlur = 0;
      for (const f of railFlash) { g.globalAlpha = 1 - f.t / 0.4; g.drawImage(glowSprite(f.col), f.x - 90, f.y - 90, 180, 180); }
      g.restore();
      g.drawImage(layer, 0, 0);
      // ゴールの中の光
      for (const side of [0, 1]) {
        const gx = side ? X1 + 13 : X0 - 13, col = P_COL[side];
        const k = scorer === 1 - side ? 1 : 0.35 + 0.15 * Math.sin(t * 3);
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; g.drawImage(glowSprite(col), gx - 60, MY - GOAL_H - 20, 120, GOAL_H * 2 + 40); g.restore();
      }
      P.draw(g, 0);
      // パック
      if (puck.on && !(scorer !== null && goalT > 0.15)) {
        const sp = Math.hypot(puck.vx, puck.vy);
        if (sp > 600) { g.save(); g.globalCompositeOperation = 'lighter'; puck.trail.forEach(([x, y], i) => { const k = i / puck.trail.length; g.globalAlpha = k * 0.4 * Math.min(1, sp / 2000); g.drawImage(glowSprite(lastHit >= 0 ? P_COL[lastHit] : '#9cf'), x - PR * k * 1.3, y - PR * k * 1.3, PR * 2.6 * k, PR * 2.6 * k); }); g.restore(); }
        g.save(); g.globalAlpha = 0.35; g.fillStyle = '#001030'; g.beginPath(); g.ellipse(puck.x + 6, puck.y + 9, PR, PR, 0, 0, TAU); g.fill(); g.restore();
        const im = IMG.puck;
        g.save(); g.translate(puck.x, puck.y); g.rotate(puck.a);
        if (im) g.drawImage(im, -PR * 1.06, -PR * 1.06, PR * 2.12, PR * 2.12); else { g.fillStyle = '#111'; g.beginPath(); g.arc(0, 0, PR, 0, TAU); g.fill(); }
        g.restore();
      }
      // マレット
      for (const m of mal) {
        const im = IMG[MALLET_IMG[m.i]], s = MR * 2.15;
        g.save(); g.globalAlpha = 0.4; g.fillStyle = '#001030'; g.beginPath(); g.ellipse(m.x + 10, m.y + 16, MR * 1.02, MR * 1.02, 0, 0, TAU); g.fill(); g.restore();
        if (im) g.drawImage(im, m.x - s / 2, m.y - s / 2, s, s); else { g.fillStyle = P_COL[m.i]; g.beginPath(); g.arc(m.x, m.y, MR, 0, TAU); g.fill(); }
        if (m.hitT > 0 && im) { g.save(); g.globalAlpha = m.hitT / 0.12 * 0.6; g.drawImage(tinted(im, '#fff'), m.x - s / 2, m.y - s / 2, s, s); g.restore(); }
        if (m.smashCool > 0) { g.save(); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 4; g.beginPath(); g.arc(m.x, m.y, MR + 10, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - m.smashCool / 0.7)); g.stroke(); g.restore(); }
        playerTag(g, m.i, m.x, m.y - MR - 10, game.match);
      }
      P.draw(g, 1);
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      panel(g, W / 2 - 250, 22, 500, 110, { r: 28, top: 'rgba(14,10,30,0.95)', bot: 'rgba(4,3,10,0.95)', border: 'rgba(255,255,255,0.25)' });
      for (let p = 0; p < 2; p++) {
        const x = W / 2 + (p ? 1 : -1) * 120, sc = M ? M.score[p] : 0;
        text(g, '' + sc, x, 80, { size: 84, en: true, col: P_COL_LIGHT[p], shadowCol: P_COL[p], blur: 24, sy: 0 });
        text(g, pname(opt, p), W / 2 + (p ? 1 : -1) * 390, 78, { size: 44, en: true, col: P_COL[p], stroke: 5, strokeCol: '#000' });
      }
      text(g, ':', W / 2, 74, { size: 64, en: true, col: '#fff' });
      text(g, `${game.rounds}点先取`, W / 2, 118, { size: 18, col: 'rgba(255,255,255,0.6)', shadow: false });
    }
    game.dbg = () => ({ mal, puck });
    game.resetRound(0);
    return game;
  }

  // ===== COM =====
  class HockeyAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false, b: false }; this.reset(); }
    reset() { this.re = 0; this.tx = 0; this.ty = 0; this.aimOff = rand(-1, 1); this.err = 0; this.errT = 0; }
    think(dt, me, pk, K) {
      const { X0, X1, Y0, Y1, MX, MY, MR, PR } = K, o = this.o; o.pa = false; o.pb = false; o.b = false;
      const side = me.i, dir = side ? -1 : 1; // せめる向き
      const ownX = side ? X1 : X0, homeX = ownX + dir * 150;
      const inMine = side ? pk.x > MX : pk.x < MX;
      const toward = pk.vx * dir < -150;
      this.re -= dt; this.errT -= dt;
      if (this.errT <= 0) { this.errT = rand(0.4, 1.0); this.err = rand(-1, 1) * rand(50, 150) * (this.strong ? 0.35 : 1); } // ときどき読みをまちがえる
      let tx, ty;
      if (toward) {
        // 守り: ゴール前の線で パックの来る場所を予想
        const lineX = ownX + dir * 120;
        let x = pk.x, y = pk.y, vx = pk.vx, vy = pk.vy;
        for (let i = 0; i < 120 && (x - lineX) * dir > 0; i++) { x += vx / 60; y += vy / 60; if (y < Y0 + PR) { y = 2 * (Y0 + PR) - y; vy = -vy; } if (y > Y1 - PR) { y = 2 * (Y1 - PR) - y; vy = -vy; } }
        tx = lineX; ty = clamp(y + this.err, MY - 220, MY + 220);
        if (inMine && Math.abs(pk.x - ownX) > Math.abs(me.x - ownX) + 40 && dist(pk.x, pk.y, me.x, me.y) < 260) { tx = pk.x; ty = pk.y; if (Math.random() < 0.08) o.pa = true; }
      } else if (inMine) {
        // せめ: パックの うしろに回りこんで 相手ゴールへ打つ
        if (this.re <= 0) { this.re = rand(0.8, 1.5); this.aimOff = pick([-1, 0, 0, 0, 1]); this.aimY = rand(-1, 1) * 120; }
        const gx = side ? X0 : X1;
        let gy = MY + (this.aimY || 0);
        if (this.aimOff) gy = this.aimOff < 0 ? (Y0 + PR) - (MY - Y0 - PR) / 0.9 : (Y1 - PR) + (Y1 - PR - MY) / 0.9; // かべに当てる(はねかえりで少し角度がかわる分も考える)
        // 少し先のパックの位置で考える
        const px = clamp(pk.x + pk.vx * 0.08, X0 + PR, X1 - PR), py = clamp(pk.y + pk.vy * 0.08, Y0 + PR, Y1 - PR);
        const ux = gx - px, uy = gy - py, ul = Math.hypot(ux, uy) || 1;
        const bx = px - ux / ul * (MR + PR + 14), by = py - uy / ul * (MR + PR + 14);
        const behind = (px - me.x) * dir > 10;
        if (dist(me.x, me.y, bx, by) < 24 && behind) { o.x = ux / ul; o.y = uy / ul; if (Math.random() < 0.5) o.pa = true; return o; }
        else if (!behind) { tx = px - dir * (MR + PR + 30); ty = py + (py < me.y ? 1 : -1) * (MR + PR + 20); }
        else { tx = bx; ty = by; }
      } else {
        tx = homeX; ty = MY + (pk.y - MY) * 0.45;
      }
      const dx = tx - me.x, dy = ty - me.y, d = Math.hypot(dx, dy);
      const k = Math.min(1, d / 50) * (this.strong ? 1 : 0.8);
      o.x = d ? dx / d * k : 0; o.y = d ? dy / d * k : 0;
      return o;
    }
  }
  return {
    create, name: 'エアホッケー', counts: [2],
    rules: [
      { key: 'rounds', label: '何点先取', opts: [[3, '3点'], [5, '5点'], [7, '7点'], [10, '10点']], def: 7 },
      { key: 'goal', label: 'ゴールの大きさ', opts: [[120, 'せまい'], [165, 'ふつう'], [230, 'ひろい']], def: 165 },
      { key: 'speed', label: 'パックの速さ', opts: [[0, 'ゆっくり'], [1, 'ふつう'], [2, 'はやい']], def: 1 },
    ],
  };
})();
