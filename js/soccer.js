// ===== ゲーム3: ぷにぷにサッカー (真横から見たスライムのサッカー) =====
'use strict';
const SOC = { GROUND: 968, GOAL_X: 196, GOAL_TOP: 700, R: 92, BR: 34 };
const SLIME_IMG = ['slime_red', 'slime_blue', 'slime_orange', 'slime_cyan'];
const SLIME_COL = ['#ff4b4b', '#3c9dff', '#ff9a2a', '#30d8e0'];

// スライムを描く(メニューでも使う)
function drawSlime(g, s) {
  const im = IMG[SLIME_IMG[s.p]];
  const r = s.r, sq = s.sq || 1;
  const w = r * 2.08 / Math.sqrt(sq), h = r * 1.22 * sq;
  // 影
  if (s.shadowY !== undefined) {
    const k = clamp(1 - (s.shadowY - s.y) / 500, 0.3, 1);
    g.save(); g.globalAlpha = 0.4 * k; g.fillStyle = '#000'; g.beginPath(); g.ellipse(s.x, s.shadowY + 4, r * 1.0 * k, 12 * k, 0, 0, TAU); g.fill(); g.restore();
  }
  if (s.glow) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = s.glow; g.drawImage(glowSprite(s.p % 2 ? '#60c0ff' : '#ff7050'), s.x - r * 1.8, s.y - r * 1.9, r * 3.6, r * 3.2); g.restore(); }
  if (im) g.drawImage(im, s.x - w / 2, s.y - h + 2, w, h);
  else { g.fillStyle = P_COL[s.p]; g.beginPath(); g.ellipse(s.x, s.y, w / 2, h, 0, Math.PI, 0); g.fill(); }
  // 目(ボールを見る)
  const face = s.face !== undefined ? s.face : Math.sign((s.lookX ?? s.x + 1) - s.x) || 1;
  const ex = s.x + face * r * 0.38, ey = s.y - h * 0.62;
  const er = r * 0.2, ery = er * (s.blink > 0 ? 0.12 : 1.15);
  g.save();
  g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = r * 0.035;
  g.beginPath(); g.ellipse(ex, ey, er, ery, 0, 0, TAU); g.fill(); g.stroke();
  if (!(s.blink > 0)) {
    const a = Math.atan2((s.lookY ?? ey) - ey, (s.lookX ?? ex + face) - ex);
    const px = ex + Math.cos(a) * er * 0.45, py = ey + Math.sin(a) * er * 0.5;
    g.fillStyle = '#111'; g.beginPath(); g.ellipse(px, py, er * 0.5, er * 0.58, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px + er * 0.18, py - er * 0.22, er * 0.17, 0, TAU); g.fill();
  }
  g.restore();
}

GAMES.soccer = (() => {
  const { GROUND, GOAL_X, GOAL_TOP, R, BR } = SOC;
  const G_SLIME = 3200, SPEED = 640;

  function create(opt) {
    const P = new Particles();
    let sl, ball, roundOver, goalT, scorer, flashes, netShake, kickoffT, lastTouch;
    const N = opt.n, team = i => i % 2;
    const RL = opt.rules || {}, CAMP_LIMIT = RL.camp ?? 2.2, G_BALL = RL.ball || 1750, JUMP = RL.jump || 1180, PTS = RL.rounds || 5;
    SOC.GB = G_BALL;
    const ais = opt.com.map(c => c ? comLevel(new SoccerAI(), RL.com) : null);
    const KEYS_MOVE = ['A D', '← →', 'J L', 'テンキー4 6'], KEYS_JUMP = ['W', '↑', 'I', 'テンキー8'];
    const crowdFlashes = [];

    const game = {
      sides: 2, pcol: p => SLIME_COL[p],
      sideName: s => N > 2 ? ['赤チーム', '青チーム'][s] : pname(opt, s),
      title: 'ぷにぷにサッカー', sub: 'ジャンプとキックで ボールを相手のゴールへ!', rounds: PTS, bgm: 'soccer', introLen: 1.6, roundEndLen: 2.6,
      rule: (N > 2 ? '1P・3P(赤) 対 2P・4P(青)! ' : '') + `先に${PTS}点取ったほうの勝ち!` + (CAMP_LIMIT ? `  自分のゴールに${Math.floor(CAMP_LIMIT)}秒以上いると相手の点` : ''),
      introLabel(M) { return `${M.score[0]} - ${M.score[1]}`; },
      roundLabel(w) { return w < 0 ? 'NO GOAL' : 'GOAL!!'; },
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[KEYS_MOVE[p], 'いどう'], [KEYS_JUMP[p], 'ジャンプ'], [K.a, 'パワーキック(ボールに当てる)'], [K.b, 'ダッシュ']];
      },
      portrait(g, p, x, y) { const f = p % 2 ? -1 : 1; drawSlime(g, { x, y: y + 40, r: 60, p, lookX: x + f * 100, lookY: y, face: f }); },
      resetRound(n) {
        const startX = N > 2 ? [360, W - 360, 660, W - 660] : [480, W - 480];
        sl = Array.from({ length: N }, (_, i) => ({ i, t: team(i), x: startX[i], y: GROUND, vx: 0, vy: 0, ground: true, sq: 1, kick: 0, kickCool: 0, dash: 0, dashCool: 0, camp: 0, face: i % 2 ? -1 : 1, blink: 0, blinkT: rand(1, 4), trail: [] }));
        const toward = scorer === 0 ? 1 : scorer === 1 ? 0 : (n % 2);
        ball = { x: W / 2, y: 330, vx: 0, vy: 0, spin: 0, a: 0, trail: [], fire: 0, held: true };
        ball.toward = toward;
        roundOver = null; goalT = 0; scorer = null; netShake = [0, 0]; kickoffT = 0; lastTouch = -1;
        P.clear();
      },
      updateIdle(dt) { P.update(dt); idle(dt); },
      updateIntro(dt) { P.update(dt); idle(dt); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };
    function idle(dt) {
      for (const s of sl) { s.blinkT -= dt; if (s.blinkT < 0) { s.blink = 0.12; s.blinkT = rand(2, 5); } s.blink -= dt; s.sq = lerp(s.sq, 1 + Math.sin(performance.now() / 260 + s.i) * 0.03, 0.2); }
      ball.a += dt * 0.5;
    }

    function step(dt, ended) {
      P.update(dt); idle(dt);
      for (const f of crowdFlashes) f.t += dt;
      if (Math.random() < dt * (goalT > 0 ? 40 : 3)) crowdFlashes.push({ x: rand(0, W), y: rand(250, 560), t: 0 });
      while (crowdFlashes.length && crowdFlashes[0].t > 0.15) crowdFlashes.shift();
      netShake[0] *= Math.pow(0.02, dt); netShake[1] *= Math.pow(0.02, dt);
      // ボールを落とす(キックオフ)
      if (ball.held) { kickoffT += dt; if (kickoffT > 0.15) { ball.held = false; ball.vx = (ball.toward ? 1 : -1) * 120; ball.vy = -200; Audio2.sfx('whistle'); } }
      // スライム
      for (const s of sl) {
        let inp = pads[s.i];
        if (ais[s.i]) inp = ais[s.i].think(dt, s, sl.filter(o => o !== s && o.t === s.t), ball);
        if (ended) inp = { x: 0, y: 0, pa: false, pb: false, dirPressed: null };
        const ix = Math.abs(inp.x) > 0.3 ? Math.sign(inp.x) : 0;
        const target = ix * SPEED;
        if (s.dash > 0) { s.dash -= dt; if (Math.random() < 0.8) s.trail.push({ x: s.x, y: s.y, t: 0 }); }
        else s.vx = lerp(s.vx, target, Math.min(1, dt * (s.ground ? 18 : 9)));
        if (ix) s.face = ix;
        const wantJump = inp.y < -0.5 || inp.jump;
        if (wantJump && s.ground) { s.vy = -JUMP; s.ground = false; s.sq = 1.18; Audio2.sfx('jump'); for (let i = 0; i < 6; i++) P.add({ kind: 'smoke', x: s.x + rand(-R, R), y: GROUND, vx: rand(-80, 80), vy: rand(-60, -10), size: rand(10, 18), grow: 30, life: 0.5, col: '#9fd88a', alpha: 0.5 }); }
        // 下を押すと早く落ちる
        if (!s.ground && inp.y > 0.5) s.vy += 2400 * dt;
        if (inp.pa && s.kickCool <= 0) { s.kick = 0.22; s.kickCool = 0.9; Audio2.sfx('power', 0.05); }
        if (inp.pb && s.dashCool <= 0) { s.dash = 0.17; s.dashCool = 1.1; s.vx = (ix || s.face) * 1500; Audio2.sfx('dash'); }
        s.kick -= dt; s.kickCool -= dt; s.dashCool -= dt;
        s.vy += G_SLIME * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.y >= GROUND) { if (!s.ground && s.vy > 400) { s.sq = 0.78; Audio2.sfx('land', 0.08); for (let i = 0; i < 5; i++) P.add({ kind: 'smoke', x: s.x + rand(-R, R), y: GROUND, vx: rand(-120, 120), vy: rand(-40, 0), size: rand(10, 16), grow: 30, life: 0.45, col: '#9fd88a', alpha: 0.45 }); } s.y = GROUND; s.vy = 0; s.ground = true; }
        else if (s.y < GROUND - 0.5) s.ground = false;
        s.x = clamp(s.x, R * 0.55, W - R * 0.55);
        // ゴールの屋根
        for (const side of [0, 1]) roofSlime(s, side);
        s.sq = lerp(s.sq, s.ground ? 1 : 1.06, Math.min(1, dt * 10));
        for (const t of s.trail) t.t += dt; s.trail = s.trail.filter(t => t.t < 0.25);
        // 自分のゴールに居すわり
        const inOwn = s.t === 0 ? s.x < GOAL_X - 10 : s.x > W - GOAL_X + 10;
        if (inOwn && !ended && CAMP_LIMIT) { s.camp += dt; if (s.camp > CAMP_LIMIT && roundOver === null && scorer === null) { scorer = 1 - s.t; goalT = 0.001; penalty(s); } }
        else s.camp = Math.max(0, s.camp - dt * 2);
      }
      // スライムどうし
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        let a = sl[i], b = sl[j];
        if (b.x < a.x) [a, b] = [b, a];
        const dx = b.x - a.x, overlapX = R * 1.9 - Math.abs(dx);
        if (overlapX > 0 && Math.abs(a.y - b.y) < R * 0.9) {
          if (Math.abs(a.y - b.y) > R * 0.5) { // 上に乗った
            const top = a.y < b.y ? a : b, bot = top === a ? b : a;
            if (top.vy > 0) { top.y = bot.y - R * 0.9; top.vy = -300; top.ground = false; Audio2.sfx('boing'); }
          } else { a.x -= overlapX / 2; b.x += overlapX / 2; const avx = a.vx; a.vx = Math.min(a.vx, b.vx) * 0.5; b.vx = Math.max(avx, b.vx) * 0.5; a.x = clamp(a.x, R * 0.55, W - R * 0.55); b.x = clamp(b.x, R * 0.55, W - R * 0.55); }
        }
      }
      // ボール
      if (!ball.held) {
        const n = 4, h = dt / n;
        for (let k = 0; k < n; k++) ballStep(h, ended);
      }
      ball.a += ball.spin * dt;
      ball.trail.push([ball.x, ball.y]); if (ball.trail.length > 14) ball.trail.shift();
      ball.fire = Math.max(0, ball.fire - dt);
      // ゴールの屋根の上にボールが のりつづけたら、場内へ転がす
      const onRoof = (ball.x < GOAL_X || ball.x > W - GOAL_X) && ball.y < GOAL_TOP;
      ball.roofT = onRoof ? (ball.roofT || 0) + dt : 0;
      if (ball.roofT > 1.5) { ball.vx += (ball.x < W / 2 ? 1 : -1) * 900 * dt; }
      if (ball.fire > 0 && Math.random() < 0.9) P.add({ kind: 'glow', x: ball.x + rand(-10, 10), y: ball.y + rand(-10, 10), vx: -ball.vx * 0.1, vy: -ball.vy * 0.1 - 40, size: rand(18, 30), life: 0.35, col: pick(['#ff7020', '#ffb030', '#ff4010']) });
      // ゴール!
      if (scorer === null && !ended) {
        if (ball.y > GOAL_TOP + BR * 0.3 && ball.x < GOAL_X - BR) { scorer = 1; goalT = 0.001; goalFx(0); }
        else if (ball.y > GOAL_TOP + BR * 0.3 && ball.x > W - GOAL_X + BR) { scorer = 0; goalT = 0.001; goalFx(1); }
      }
      if (goalT > 0) { goalT += dt; if (goalT > 0.9 && roundOver === null) roundOver = scorer; }
    }
    function penalty(s) {
      Audio2.sfx('whistleLong'); FX.flash(0.3, '#ffdd00');
      P.add({ kind: 'ring', x: s.x, y: s.y - 40, size: 30, grow: 400, life: 0.6, col: '#ffdd30', lw: 12 });
      game.penaltyText = { t: 0, p: s.i };
    }
    function goalFx(side) {
      Audio2.sfx('goal'); Audio2.sfx('boom'); FX.shake(16, 0.6); FX.flash(0.45, '#ffffff'); FX.slowmo(0.25, 1.0);
      netShake[side] = 1;
      const gx = side ? W - GOAL_X / 2 : GOAL_X / 2, col = P_COL[1 - side];
      for (let i = 0; i < 40; i++) { const a = rand(0, TAU), v = rand(200, 900); P.add({ kind: 'glow', x: gx, y: ball.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.05, size: rand(12, 26), life: rand(0.6, 1.2), col }); }
      for (let i = 0; i < 160; i++) P.add({ kind: 'confetti', x: rand(0, W), y: rand(-300, -20), vx: rand(-80, 80), vy: rand(150, 380), vr: rand(-8, 8), size: rand(12, 22), life: rand(2.5, 4), col: pick([col, '#ffffff', '#ffd23a', P_COL_LIGHT[1 - side]]), drag: 0.01 });
      P.add({ kind: 'ring', x: gx, y: ball.y, size: 30, grow: 1400, life: 0.6, col: '#fff', lw: 16 });
    }
    function roofSlime(s, side) {
      // 屋根の線分 (x0..x1, y=GOAL_TOP) とスライムの半円
      const x0 = side ? W - GOAL_X : 0, x1 = side ? W : GOAL_X;
      const cx = clamp(s.x, x0, x1), cy = GOAL_TOP;
      const ddx = s.x - cx, ddy = s.y - cy, d = Math.hypot(ddx, ddy);
      if (d < R && cy <= s.y + 1) {
        if (s.y > GOAL_TOP && s.y - R < GOAL_TOP && Math.abs(ddx) < 1) { // 下から頭をぶつけた
          s.y = GOAL_TOP + R; if (s.vy < 0) s.vy = 0; return;
        }
        if (s.y > GOAL_TOP) { if (d > 0) { s.x += ddx / d * (R - d); } return; }
      }
      // 上に乗る
      if (s.x > x0 && s.x < x1 && s.vy >= 0 && s.y >= GOAL_TOP && s.y - s.vy / 60 <= GOAL_TOP + 4) { s.y = GOAL_TOP; s.vy = 0; s.ground = true; }
    }
    function ballStep(h, ended) {
      ball.vy += G_BALL * h; ball.vx *= Math.pow(0.985, h * 60 / 4 * 0.25);
      const sp = Math.hypot(ball.vx, ball.vy); if (sp > 2600) { ball.vx *= 2600 / sp; ball.vy *= 2600 / sp; }
      ball.x += ball.vx * h; ball.y += ball.vy * h;
      // 地面
      if (ball.y > GROUND - BR) { ball.y = GROUND - BR; if (ball.vy > 120) { Audio2.sfx('land', 0.08); dust(ball.x, GROUND, Math.min(1, ball.vy / 1200)); } ball.vy = -ball.vy * 0.72; ball.vx *= 0.97; ball.spin = ball.vx / BR; if (Math.abs(ball.vy) < 60) ball.vy = 0; }
      // 天井・壁
      if (ball.y < BR - 300) { ball.y = BR - 300; ball.vy = Math.abs(ball.vy) * 0.6; }
      if (ball.x < BR) { ball.x = BR; ball.vx = Math.abs(ball.vx) * 0.75; }
      if (ball.x > W - BR) { ball.x = W - BR; ball.vx = -Math.abs(ball.vx) * 0.75; }
      // ゴールの屋根とバーの先
      for (const side of [0, 1]) {
        const x0 = side ? W - GOAL_X : 0, x1 = side ? W : GOAL_X;
        const tipX = side ? W - GOAL_X : GOAL_X;
        if (ball.x > x0 && ball.x < x1 && Math.abs(ball.y - GOAL_TOP) < BR + 5) {
          if (ball.y < GOAL_TOP) { ball.y = GOAL_TOP - BR - 5; if (ball.vy > 0) { ball.vy = -ball.vy * 0.55; ball.vx += side ? -60 : 60; if (Math.abs(ball.vy) > 100) { Audio2.sfx('post', 0.1); netShake[side] = Math.max(netShake[side], 0.3); } } }
          else { ball.y = GOAL_TOP + BR + 5; if (ball.vy < 0) { ball.vy = -ball.vy * 0.5; Audio2.sfx('post', 0.1); } }
        }
        const d = dist(ball.x, ball.y, tipX, GOAL_TOP);
        if (d < BR + 8) {
          const nx = (ball.x - tipX) / d, ny = (ball.y - GOAL_TOP) / d;
          ball.x = tipX + nx * (BR + 8); ball.y = GOAL_TOP + ny * (BR + 8);
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) { ball.vx -= 1.7 * vn * nx; ball.vy -= 1.7 * vn * ny; if (-vn > 150) { Audio2.sfx('post', 0.1); FX.shake(4, 0.15); P.burst(tipX, GOAL_TOP, 8, () => ({ kind: 'spark', vx: rand(-300, 300), vy: rand(-300, 300), size: 2.5, life: 0.25, col: '#fff' })); } }
        }
      }
      // スライムとの衝突
      for (const s of sl) {
        const ddx = ball.x - s.x, ddy = ball.y - s.y;
        if (ddy <= 0) {
          const d = Math.hypot(ddx, ddy);
          if (d < R + BR && d > 0) {
            const nx = ddx / d, ny = ddy / d;
            ball.x = s.x + nx * (R + BR + 0.5); ball.y = s.y + ny * (R + BR + 0.5);
            const rvx = ball.vx - s.vx, rvy = ball.vy - s.vy, vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              ball.vx -= 1.85 * vn * nx; ball.vy -= 1.85 * vn * ny;
              // 少しだけ押し出す力
              ball.vx += nx * 140; ball.vy += ny * 140;
              ball.spin = (ball.vx) / BR;
              if (s.kick > 0) {
                ball.vx += nx * 1150 + s.face * 250; ball.vy += ny * 1000 - 150; s.kick = 0; ball.fire = 0.9;
                Audio2.sfx('powerkick'); FX.shake(10, 0.25); FX.slowmo(0.45, 0.12);
                P.add({ kind: 'ring', x: ball.x, y: ball.y, size: 20, grow: 500, life: 0.3, col: '#ffd070', lw: 12 });
                for (let i = 0; i < 18; i++) { const a = Math.atan2(ny, nx) + rand(-0.9, 0.9), v = rand(300, 900); P.add({ kind: 'spark', x: ball.x, y: ball.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 3, life: 0.35, col: '#ffe0a0', drag: 0.05 }); }
              } else if (-vn > 200) { Audio2.sfx('kick', 0.06); P.add({ kind: 'ring', x: ball.x - nx * BR, y: ball.y - ny * BR, size: 6, grow: 200, life: 0.2, col: '#ffffff', lw: 5 }); }
              s.sq = 0.88; lastTouch = s.i;
            }
          }
        } else if (Math.abs(ddx) < R * 0.98 && ddy < BR) {
          // スライムの平らな底の下
          ball.y = s.y + BR; if (ball.vy < s.vy + 150) ball.vy = s.vy + 150;
        }
      }
    }
    function dust(x, y, k) { for (let i = 0; i < 4 + k * 6; i++) P.add({ kind: 'smoke', x: x + rand(-20, 20), y, vx: rand(-90, 90) * k, vy: rand(-60, -10), size: rand(8, 14) * (0.6 + k), grow: 30, life: 0.5, col: '#a8dc90', alpha: 0.45 }); }

    // ---- 描画 ----
    function drawGoal(g, side, front) {
      const im = IMG.goal; if (!im) return;
      const sc = (GROUND - GOAL_TOP) / 425, w = im.width * sc, h = im.height * sc;
      const shake = Math.sin(performance.now() / 30) * netShake[side] * 8;
      g.save();
      if (side) { g.translate(W, 0); g.scale(-1, 1); }
      const x = GOAL_X - 360 * sc, y = GOAL_TOP - 10 * sc;
      if (!front) {
        // 奥側: ネットだけ(ポストの手前はあとで重ねる)
        g.save(); g.beginPath(); g.rect(x - 20, y - 20, GOAL_X - 8 - x + 20, h + 40); g.clip();
        g.translate(shake * 0.5, 0); g.drawImage(im, x, y, w, h); g.restore();
      } else {
        // 手前: 前のポストとクロスバー
        g.save(); g.beginPath(); g.rect(GOAL_X - 12, y - 20, 200, h + 40); g.clip(); g.drawImage(im, x, y, w, h); g.restore();
        g.fillStyle = 'rgba(255,255,255,0.0)';
      }
      g.restore();
    }
    function drawBall(g) {
      const im = IMG.ball;
      const sp = Math.hypot(ball.vx, ball.vy);
      // 影
      const hgt = GROUND - ball.y, k = clamp(1 - hgt / 700, 0.25, 1);
      g.save(); g.globalAlpha = 0.45 * k; g.fillStyle = '#000'; g.beginPath(); g.ellipse(ball.x, GROUND + 4, BR * 1.2 * k, 9 * k, 0, 0, TAU); g.fill(); g.restore();
      // 軌跡
      if (sp > 900 || ball.fire > 0) {
        g.save(); g.globalCompositeOperation = 'lighter';
        ball.trail.forEach(([x, y], i) => { const kk = i / ball.trail.length; g.globalAlpha = kk * (ball.fire > 0 ? 0.8 : 0.35); g.drawImage(glowSprite(ball.fire > 0 ? '#ff8030' : '#ffffff'), x - BR * kk, y - BR * kk, BR * 2 * kk, BR * 2 * kk); });
        g.restore();
      }
      g.save(); g.translate(ball.x, ball.y); g.rotate(ball.a);
      if (im) g.drawImage(im, -BR - 1, -BR - 1, BR * 2 + 2, BR * 2 + 2); else { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, BR, 0, TAU); g.fill(); }
      g.restore();
      if (ball.y < -BR) { // 画面の上に消えたら矢印
        g.save(); g.fillStyle = '#fff'; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(ball.x, 12); g.lineTo(ball.x - 16, 40); g.lineTo(ball.x + 16, 40); g.fill(); g.restore();
      }
    }
    function draw(g) {
      if (IMG.stadium) g.drawImage(IMG.stadium, 0, 0, W, H); else { g.fillStyle = '#123'; g.fillRect(0, 0, W, H); }
      // 観客のフラッシュ
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const f of crowdFlashes) { g.globalAlpha = 1 - f.t / 0.15; g.drawImage(glowSprite('#ffffff'), f.x - 14, f.y - 14, 28, 28); }
      g.restore();
      // 手前の暗がり(キャラを目立たせる)
      const vg = g.createLinearGradient(0, GROUND - 40, 0, H); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = vg; g.fillRect(0, GROUND - 40, W, H);
      // ラインとセンター
      g.save(); g.globalAlpha = 0.55; g.fillStyle = '#fff'; g.fillRect(0, GROUND, W, 5); g.fillRect(W / 2 - 3, GROUND - 2, 6, H - GROUND); g.restore();
      drawGoal(g, 0, false); drawGoal(g, 1, false);
      P.draw(g, 0);
      // スライム
      for (const s of sl) {
        for (const t of s.trail) { g.save(); g.globalAlpha = 0.35 * (1 - t.t / 0.25); drawSlime(g, { x: t.x, y: t.y, r: R, p: s.i, sq: s.sq, face: s.face, lookX: ball.x, lookY: ball.y }); g.restore(); }
        const glow = s.kick > 0 ? 0.9 : 0;
        drawSlime(g, { x: s.x, y: s.y, r: R, p: s.i, sq: s.sq, face: Math.sign(ball.x - s.x) || s.face, lookX: ball.x, lookY: ball.y, blink: s.blink, shadowY: GROUND, glow });
        // パワーキックのたまり具合
        if (s.kickCool > 0) { g.save(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 5; g.beginPath(); g.arc(s.x, s.y - R * 1.45, 14, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - s.kickCool / 0.9)); g.stroke(); g.restore(); }
        if (s.camp > 0.3) { const k = s.camp / CAMP_LIMIT; g.save(); roundRect(g, s.x - 60, s.y - R * 1.7, 120, 16, 8); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill(); roundRect(g, s.x - 60, s.y - R * 1.7, 120 * Math.min(1, k), 16, 8); g.fillStyle = k > 0.7 ? '#ff4040' : '#ffd040'; g.fill(); g.restore(); text(g, 'ゴールから出て!', s.x, s.y - R * 1.7 - 28, { size: 26, col: '#ffe060' }); }
      }
      drawBall(g);
      drawGoal(g, 0, true); drawGoal(g, 1, true);
      P.draw(g, 1);
      for (const s of sl) playerTag(g, s.i, s.x, s.y - R * 1.3, game.match);
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      panel(g, W / 2 - 230, 18, 460, 110, { r: 26 });
      for (let p = 0; p < 2; p++) {
        const x = W / 2 + (p ? 1 : -1) * 120;
        text(g, '' + (M ? M.score[p] : 0), x, 74, { size: 78, en: true, col: P_COL[p], stroke: 6, strokeCol: '#000' });
        if (N > 2) {
          const xx = W / 2 + (p ? 1 : -1) * 360;
          text(g, game.sideName(p), xx, 56, { size: 34, col: P_COL_LIGHT[p] });
          text(g, pname(opt, p) + ' ・ ' + pname(opt, p + 2), xx, 98, { size: 26, en: true, col: '#fff', maxW: 240 });
        } else text(g, pname(opt, p), W / 2 + (p ? 1 : -1) * 330, 74, { size: 40, en: true, col: '#fff' });
      }
      text(g, '-', W / 2, 70, { size: 60, en: true, col: '#fff' });
      text(g, `${game.rounds}点先取`, W / 2, 152, { size: 26, col: 'rgba(255,255,255,0.75)' });
      if (game.penaltyText) {
        const t = game.penaltyText; t.t += 1 / 60;
        if (t.t < 2) text(g, 'ゴールにいすわったので相手の点!', W / 2, 300, { size: 54, col: '#ffe040', stroke: 8, strokeCol: '#000', alpha: Math.min(1, 2 - t.t) });
        else game.penaltyText = null;
      }
    }
    game.dbg = () => ({ sl, ball });
    game.resetRound(0);
    return game;
  }

  // ===== COM =====
  class SoccerAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false, jump: false }; this.react = 0; this.tx = W - 500; }
    think(dt, me, mates, ball) {
      const o = this.o; o.pa = false; o.pb = false; o.jump = false; o.y = 0;
      this.react -= dt;
      // ボールの落ちてくる場所を予想
      let x = ball.x, y = ball.y, vx = ball.vx, vy = ball.vy, t = 0;
      const hitY = SOC.GROUND - SOC.R - 20;
      while (t < 1.2) { vy += (SOC.GB || 1750) / 60; x += vx / 60; y += vy / 60; t += 1 / 60; if (x < 34 || x > W - 34) vx = -vx * 0.75; if (y > hitY && vy > 0) break; }
      const dir = me.t ? -1 : 1; // せめる向き
      // 味方のほうがボールに近ければ、自分は守り(ゴール前で待つ)
      const mate = mates[0];
      const defend = mate && Math.abs(mate.x - x) + 40 < Math.abs(me.x - x) && !ball.held;
      if (this.react <= 0) {
        this.react = this.strong ? 0.04 : 0.08;
        // ボールの うしろがわに回りこんで、相手ゴールの方へ打つ
        let target = x - dir * 48;
        if ((ball.x - me.x) * dir < -20 && ball.y > SOC.GROUND - 300) target = ball.x - dir * 95; // ボールが自分の後ろ→回りこむ
        if (ball.held) target = W / 2 - dir * (mate && me.i > 1 ? 420 : 160);
        if (defend) { const home = me.t ? W - 520 : 520; target = (ball.x - home) * dir < 0 ? x - dir * 60 : lerp(home, x, 0.35); }
        target = me.t ? Math.min(target, W - SOC.GOAL_X - 10) : Math.max(target, SOC.GOAL_X + 10);
        this.tx = target;
      }
      const d = this.tx - me.x;
      o.x = Math.abs(d) > 14 ? Math.sign(d) : 0;
      const bx = ball.x - me.x, by = ball.y - me.y;
      if (Math.abs(bx) < 150 && by > -330 && by < -120 && ball.vy > -200 && me.ground && (bx * dir > -25 || Math.abs(me.x - (me.t ? W - SOC.GOAL_X : SOC.GOAL_X)) < 260)) o.jump = true;
      if (Math.hypot(bx, by) < 190 && bx * dir > -30 && Math.random() < (this.strong ? 0.5 : 0.3)) o.pa = true;
      if (Math.abs(d) > 500 && Math.random() < 0.02) o.pb = true;
      return o;
    }
  }
  return {
    create, name: 'ぷにぷにサッカー', counts: [2, 4],
    rules: [
      { key: 'rounds', label: '何点先取', opts: [[3, '3点'], [5, '5点'], [7, '7点'], [10, '10点']], def: 5 },
      { key: 'camp', label: 'ゴールにいられる時間', opts: [[2.2, '2秒'], [5, '5秒'], [0, 'せいげんなし']], def: 2.2 },
      { key: 'ball', label: 'ボールのおもさ', opts: [[1150, 'かるい'], [1750, 'ふつう'], [2400, 'おもい']], def: 1750 },
      { key: 'jump', label: 'ジャンプ力', opts: [[1000, 'ひくい'], [1180, 'ふつう'], [1380, 'たかい']], def: 1180 },
    ],
  };
})();
