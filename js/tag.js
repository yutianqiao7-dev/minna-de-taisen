// ===== ゲーム11: ばくだん おにごっこ (ボムを タッチで わたしあう。ばくはつした時に もっていた人が アウト) =====
'use strict';
GAMES.tag = (() => {
  const AX = 112, AY = 150, AW = W - 224, AH = H - AY - 68;     // マットの上だけ 走れる
  const PR = 38, MAXV = 400, DASH_V = 900, DASH_COOL = 2, JUMP_LEN = 0.5, JUMP_COOL = 1.6, THROW_COOL = 2.2;
  const PRE = ['r_', 'b_', 'g_', 'y_'];
  const START = { 2: [[0.2, 0.5], [0.8, 0.5]], 3: [[0.2, 0.3], [0.8, 0.3], [0.5, 0.85]], 4: [[0.15, 0.2], [0.85, 0.8], [0.15, 0.8], [0.85, 0.2]] };
  // じゃまもの(まるい かべ)
  const OBST = [['crate', 0.32, 0.3, 56], ['crate', 0.68, 0.7, 56], ['tires', 0.68, 0.28, 50], ['tires', 0.32, 0.72, 50], ['cone', 0.5, 0.5, 30]];

  function create(opt) {
    const P = new Particles();
    const N = opt.n;
    const RL = opt.rules || {}, WINS = RL.rounds || 3, LIVES = RL.lives || 1, FUSE = RL.fuse || 15, THROW_ON = RL.throwb ?? 1;
    const ais = opt.com.map(c => c ? comLevel(new TagAI(), RL.com) : null);
    const obst = OBST.map(([k, u, v, r]) => ({ k, x: AX + AW * u, y: AY + AH * v, r }));
    let pl, bomb, roundT, roundOver, endT, msg, nextBombT;

    const game = {
      title: 'ばくだん おにごっこ', sub: 'ボムを タッチで おしつけろ!', rounds: WINS, bgm: 'tag',
      rule: `ボムを もっている人は 相手に タッチすると わたせる。${FUSE}秒で ばくはつ! その時 もっていた人が アウト。最後まで のこった人がラウンドの勝ち。先に${WINS}ラウンド取った人の優勝` + (LIVES > 1 ? `  残機${LIVES}` : ''),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'いどう'], [K.a, 'ダッシュ'], [K.b, THROW_ON ? 'ボムを なげる / ジャンプ' : 'ジャンプ'], ['こつ', 'ボムを もったら すぐ タッチ!']];
      },
      portrait(g, p, x, y) { const im = IMG[PRE[p] + 'front']; if (im) g.drawImage(im, x - 45, y - 58, 90, 115); },
      resetRound() {
        pl = Array.from({ length: N }, (_, i) => {
          const [u, v] = START[N][i];
          return { i, x: AX + AW * u, y: AY + AH * v, vx: 0, vy: 0, dir: v > 0.5 ? 'up' : 'down', walk: 0, moving: false, alive: true, deadT: 0, lives: LIVES, respawnT: 0, ghost: 0,
            dashT: 0, dashCool: 0, jumpT: 0, jumpCool: 0, throwCool: 0, noCatch: 0, hitT: 0, fx: 0, fy: 1 };
        });
        bomb = { holder: -1, fuse: FUSE, fly: null, ground: null, pass: 0 };
        roundT = 0; roundOver = null; endT = 0; msg = null; nextBombT = 0.6;
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); },
      updateIntro(dt) { P.update(dt); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };

    function giveBomb(i, why) {
      bomb.holder = i; bomb.fly = null; bomb.ground = null; bomb.pass = 0.25;
      const p = pl[i]; p.noCatch = 0;
      if (why === 'start') { msg = { s: pname(opt, i) + ' が ボムを もった!', t: 0, col: P_COL[i] }; Audio2.sfx('fuse'); }
      else { Audio2.sfx('pickup'); P.add({ kind: 'ring', x: p.x, y: p.y - 60, size: 20, grow: 240, life: 0.3, col: '#ffcf60', lw: 8 }); }
    }
    function startBomb() {
      const live = pl.filter(p => p.alive);
      if (live.length < 2) return;
      bomb.fuse = FUSE * (roundT > 0.5 ? 0.85 : 1);
      giveBomb(pick(live).i, 'start');
    }
    function explode(x, y, victim) {
      Audio2.sfx('bigboom'); FX.shake(24, 0.5); FX.slowmo && FX.slowmo(0.3, 0.2);
      P.add({ kind: 'glow', x, y, size: 300, life: 0.4, col: '#ffcf60' });
      P.add({ kind: 'ring', x, y, size: 40, grow: 900, life: 0.5, col: '#fff0c0', lw: 18 });
      for (let k = 0; k < 40; k++) { const a = rand(0, TAU), v = rand(200, 900); P.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.04, size: rand(3, 6), life: rand(0.4, 0.9), col: pick(['#fff4c0', '#ffb030', '#ff6020']) }); }
      for (let k = 0; k < 18; k++) { const a = rand(0, TAU), v = rand(80, 360); P.add({ kind: 'smoke', x: x + rand(-30, 30), y: y + rand(-30, 30), vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.06, size: rand(40, 80), grow: 80, life: rand(0.8, 1.4), col: '#3a3030', alpha: 0.7 }); }
      if (victim) {
        victim.alive = false; victim.deadT = 0; victim.lives--; victim.respawnT = victim.lives > 0 ? 2.4 : 0;
        msg = { s: pname(opt, victim.i) + ' ドカーン!', t: 0, col: P_COL[victim.i] };
      }
      bomb.holder = -1; bomb.fly = null; bomb.ground = null;
      nextBombT = 1.8;
    }
    function respawn(p) {
      let best = null, bs = -1;
      for (let k = 0; k < 30; k++) {
        const x = rand(AX + 80, AX + AW - 80), y = rand(AY + 80, AY + AH - 80);
        if (obst.some(o => dist(o.x, o.y, x, y) < o.r + 60)) continue;
        const d = Math.min(...pl.filter(o => o !== p && o.alive).map(o => dist(o.x, o.y, x, y)), 1e9);
        if (d > bs) { bs = d; best = [x, y]; }
      }
      Object.assign(p, { x: best[0], y: best[1], vx: 0, vy: 0, alive: true, deadT: 0, ghost: 1.6, dashT: 0, jumpT: 0 });
      Audio2.sfx('land'); P.add({ kind: 'ring', x: p.x, y: p.y, size: 30, grow: 260, life: 0.4, col: P_COL_LIGHT[p.i], lw: 10 });
    }
    // ボムを もつ人の 位置(なげている時は 空中)
    game.bombPos = () => bomb.holder >= 0 ? [pl[bomb.holder].x, pl[bomb.holder].y] : bomb.fly ? [bomb.fly.x, bomb.fly.y] : null;

    function step(dt, ended) {
      if (!ended) roundT += dt;
      P.update(dt);
      if (msg) { msg.t += dt; if (msg.t > 2) msg = null; }
      // ボムの じゅんび
      if (!ended && bomb.holder < 0 && !bomb.fly && !bomb.ground) { nextBombT -= dt; if (nextBombT <= 0 && roundOver === null) startBomb(); }
      // 導火線
      if (!ended && (bomb.holder >= 0 || bomb.fly || bomb.ground)) {
        const before = bomb.fuse; bomb.fuse -= dt; bomb.pass = Math.max(0, bomb.pass - dt);
        if (bomb.fuse <= 5 && Math.ceil(bomb.fuse) !== Math.ceil(before)) Audio2.sfx(bomb.fuse < 3 ? 'count' : 'warn', 0.05);
        if (bomb.fuse <= 0) {
          if (bomb.holder >= 0) { const v = pl[bomb.holder]; explode(v.x, v.y - 40, v); }
          else { const b = bomb.fly || bomb.ground; explode(b.x, b.y, pl[b.from]); }
        }
      }
      for (const p of pl) {
        p.hitT = Math.max(0, p.hitT - dt); p.ghost = Math.max(0, p.ghost - dt); p.dashT = Math.max(0, p.dashT - dt);
        p.dashCool -= dt; p.jumpCool -= dt; p.throwCool -= dt; p.noCatch = Math.max(0, p.noCatch - dt);
        if (!p.alive) { p.deadT += dt; if (p.respawnT > 0 && !ended) { p.respawnT -= dt; if (p.respawnT <= 0) respawn(p); } continue; }
        let inp = pads[p.i];
        if (ais[p.i]) inp = ais[p.i].think(dt, p, { pl, bomb, obst, game, AX, AY, AW, AH, THROW_ON });
        if (ended) inp = { x: 0, y: 0, pa: false, pb: false };
        const has = bomb.holder === p.i;
        const vmax = MAXV * (has ? 1.1 : 1);
        const m = Math.min(1, Math.hypot(inp.x, inp.y));
        if (m > 0.15) { const a = Math.atan2(inp.y, inp.x); p.fx = Math.cos(a); p.fy = Math.sin(a); }
        if (p.dashT <= 0) {
          const wx = m > 0.15 ? p.fx * m * vmax : 0, wy = m > 0.15 ? p.fy * m * vmax : 0, k = Math.min(1, dt * (p.jumpT > 0 ? 3 : 10));
          p.vx += (wx - p.vx) * k; p.vy += (wy - p.vy) * k;
        }
        if (inp.pa && p.dashCool <= 0 && !ended) { p.dashT = 0.22; p.dashCool = DASH_COOL; p.vx = p.fx * DASH_V; p.vy = p.fy * DASH_V; Audio2.sfx('dash'); for (let k = 0; k < 6; k++) P.add({ kind: 'smoke', x: p.x, y: p.y, vx: -p.fx * rand(60, 200) + rand(-40, 40), vy: -p.fy * rand(60, 200) + rand(-40, 40), size: rand(14, 22), grow: 30, life: 0.4, col: '#e8e0f0', alpha: 0.6, layer: 0 }); }
        if (inp.pb && !ended) {
          if (has && THROW_ON && p.throwCool <= 0 && bomb.pass <= 0) {
            // ボムを なげる
            p.throwCool = THROW_COOL;
            const d = 430;
            bomb.fly = { from: p.i, x0: p.x, y0: p.y - 40, x1: clamp(p.x + p.fx * d, AX + 20, AX + AW - 20), y1: clamp(p.y + p.fy * d, AY + 20, AY + AH - 20), t: 0, len: 0.55, x: p.x, y: p.y, h: 0 };
            bomb.holder = -1; p.noCatch = 0.6; Audio2.sfx('shoot2');
          } else if (!has && p.jumpCool <= 0 && p.jumpT <= 0) { p.jumpT = JUMP_LEN; p.jumpCool = JUMP_COOL; Audio2.sfx('jump'); }
        }
        if (p.jumpT > 0) { p.jumpT -= dt; if (p.jumpT <= 0) Audio2.sfx('land', 0.05); }
        p.x += p.vx * dt; p.y += p.vy * dt;
        // かべ と じゃまもの
        if (p.x < AX + PR) { p.x = AX + PR; p.vx = Math.abs(p.vx) * 0.3; } if (p.x > AX + AW - PR) { p.x = AX + AW - PR; p.vx = -Math.abs(p.vx) * 0.3; }
        if (p.y < AY + PR) { p.y = AY + PR; p.vy = Math.abs(p.vy) * 0.3; } if (p.y > AY + AH - PR) { p.y = AY + AH - PR; p.vy = -Math.abs(p.vy) * 0.3; }
        for (const o of obst) { const d = dist(p.x, p.y, o.x, o.y), mn = o.r + PR; if (d < mn && d > 0.01) { const nx = (p.x - o.x) / d, ny = (p.y - o.y) / d; p.x = o.x + nx * mn; p.y = o.y + ny * mn; const vn = p.vx * nx + p.vy * ny; if (vn < 0) { p.vx -= vn * nx; p.vy -= vn * ny; } } }
        const sp = Math.hypot(p.vx, p.vy);
        p.moving = sp > 40;
        if (p.moving) { p.walk += dt * sp / 90; p.dir = Math.abs(p.vx) > Math.abs(p.vy) ? (p.vx > 0 ? 'right' : 'left') : (p.vy > 0 ? 'down' : 'up'); }
      }
      // タッチ と ぶつかり
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = pl[i], b = pl[j];
        if (!a.alive || !b.alive || a.ghost > 0 || b.ghost > 0) continue;
        const d = dist(a.x, a.y, b.x, b.y);
        if (d >= PR * 2 + 6) continue;
        if (!ended && bomb.holder >= 0 && bomb.pass <= 0 && (a.jumpT > 0) === (b.jumpT > 0)) {
          const h = bomb.holder === i ? a : bomb.holder === j ? b : null, o = h === a ? b : a;
          if (h && o.noCatch <= 0) {
            giveBomb(o.i); h.noCatch = 0.6; FX.shake(6, 0.15);
            const nx = (o.x - h.x) / (d || 1), ny = (o.y - h.y) / (d || 1);
            o.vx += nx * 300; o.vy += ny * 300; h.vx -= nx * 200; h.vy -= ny * 200;
            P.add({ kind: 'ring', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30, size: 10, grow: 300, life: 0.3, col: '#ffe080', lw: 10 });
            continue;
          }
        }
        if (d < PR * 2 && d > 0.01 && (a.jumpT > 0) === (b.jumpT > 0)) {
          const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, pen = PR * 2 - d;
          a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2;
        }
      }
      // なげた ボム
      if (bomb.fly) {
        const f = bomb.fly; f.t += dt; const u = Math.min(1, f.t / f.len);
        f.x = lerp(f.x0, f.x1, u); f.y = lerp(f.y0 + 40, f.y1, u); f.h = Math.sin(u * Math.PI) * 120 + (1 - u) * 40;
        // 空中で 当たった人が もつ(ジャンプ中は よけられる)
        for (const p of pl) if (p.alive && p.i !== f.from && p.jumpT <= 0 && p.ghost <= 0 && dist(p.x, p.y, f.x, f.y) < PR + 30 && f.h < 110) { giveBomb(p.i); p.hitT = 0.2; FX.shake(8, 0.2); Audio2.sfx('bump'); break; }
        if (bomb.fly && u >= 1) { bomb.ground = { from: f.from, x: f.x1, y: f.y1, t: 0 }; bomb.fly = null; Audio2.sfx('land', 0.05); }
      }
      // ゆかに おちた ボム: なげた人が ひろいに いく(ほかの人が さわっても その人の もの)
      if (bomb.ground) {
        const gb = bomb.ground; gb.t += dt;
        for (const p of pl) if (p.alive && dist(p.x, p.y, gb.x, gb.y) < PR + 26 && p.ghost <= 0 && (p.i === gb.from ? gb.t > 0.15 : true)) { giveBomb(p.i); break; }
      }
      if (roundOver === null && !ended) {
        const live = pl.filter(p => p.alive || p.respawnT > 0);
        if (live.length <= 1) { endT += dt; if (endT > 1.6) roundOver = live.length ? live[0].i : -1; }
      }
    }

    // ---- 描画 ----
    let floorC = null;
    function drawFloor(g) {
      if (!floorC && IMG.playroom) {
        floorC = makeCanvas(W, H); const f = floorC.getContext('2d');
        f.drawImage(IMG.playroom, 0, 0, W, H);
        f.fillStyle = 'rgba(20,14,30,0.42)';
        f.fillRect(0, 0, W, AY); f.fillRect(0, AY + AH, W, H - AY - AH); f.fillRect(0, AY, AX, AH); f.fillRect(AX + AW, AY, W - AX - AW, AH);
        f.save(); f.shadowColor = 'rgba(0,0,0,0.4)'; f.shadowBlur = 14; roundRect(f, AX, AY, AW, AH, 16); f.lineWidth = 6; f.strokeStyle = 'rgba(255,255,255,0.85)'; f.stroke(); f.restore();
      }
      if (floorC) g.drawImage(floorC, 0, 0); else { g.fillStyle = '#f3e6c8'; g.fillRect(0, 0, W, H); }
    }
    function drawObst(g, o) {
      const im = IMG[o.k]; if (!im) return;
      const s = o.r * 2.3;
      g.save(); g.globalAlpha = 0.35; g.fillStyle = '#000'; g.beginPath(); g.ellipse(o.x + 8, o.y + 12, o.r * 1.05, o.r * 0.8, 0, 0, TAU); g.fill(); g.restore();
      g.drawImage(im, o.x - s / 2, o.y - s / 2 - 6, s, s);
    }
    function drawBombIcon(g, x, y, s, fuse, t) {
      const im = IMG.bomb; if (!im) return;
      const urg = clamp(1 - fuse / 6, 0, 1), pulse = 1 + Math.sin(t * (8 + urg * 30)) * (0.04 + urg * 0.1);
      const S = s * pulse;
      g.drawImage(im, x - S / 2, y - S * 0.62, S, S);
      if (urg > 0) { g.save(); g.globalAlpha = urg * (0.45 + 0.45 * Math.sin(t * 30)); g.drawImage(tinted(im, '#ff3020'), x - S / 2, y - S * 0.62, S, S); g.restore(); }
      g.save(); g.globalCompositeOperation = 'lighter'; const f = 0.8 + Math.random() * 0.4; g.drawImage(glowSprite('#ffb030'), x + S * 0.2 - 20 * f, y - S * 0.62 - 20 * f, 40 * f, 40 * f); g.restore();
      if (Math.random() < 0.5) P.add({ kind: 'spark', x: x + S * 0.2, y: y - S * 0.6, vx: rand(-90, 90), vy: rand(-160, -40), size: 2, life: 0.25, col: '#ffe080' });
      if (fuse <= 5.99) text(g, Math.ceil(fuse) + '', x, y - S * 0.95, { size: 46 + urg * 14, en: true, col: fuse < 3 ? '#ff5040' : '#fff', stroke: 7, strokeCol: '#2a0a00' });
    }
    function drawPlayer(g, p) {
      const im = IMG[PRE[p.i] + (p.dir === 'up' ? 'back' : p.dir === 'down' ? 'front' : 'side')]; if (!im) return;
      const jh = p.jumpT > 0 ? Math.sin((1 - p.jumpT / JUMP_LEN) * Math.PI) * 70 : 0;
      const h = 132, w = h * im.width / im.height;
      let bob = p.moving ? Math.abs(Math.sin(p.walk * Math.PI)) * 8 : Math.sin(performance.now() / 300 + p.i) * 1.5;
      let tilt = p.moving ? Math.sin(p.walk * Math.PI) * 0.07 : 0, alpha = 1, sc = 1;
      if (!p.alive) { const k = Math.min(1, p.deadT / 0.9); tilt = p.deadT * 14; sc = 1 + k * 0.5; alpha = 1 - k; bob = k * 160; }
      if (alpha <= 0) return;
      if (p.alive && p.ghost > 0 && Math.floor(p.ghost * 12) % 2 === 0) alpha = 0.45;
      const x = p.x, y = p.y + 30;
      g.save(); g.globalAlpha = 0.35 * alpha; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, y, 36 - jh * 0.15, 12 - jh * 0.05, 0, 0, TAU); g.fill(); g.restore();
      g.save(); g.globalAlpha = 0.9 * alpha; g.strokeStyle = P_COL[p.i]; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, 42, 15, 0, 0, TAU); g.stroke(); g.restore();
      if (bomb.holder === p.i) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 + 0.2 * Math.sin(performance.now() / 90); g.drawImage(glowSprite('#ff5020'), x - 90, y - 150, 180, 180); g.restore(); }
      g.save(); g.globalAlpha = alpha; g.translate(x, y - bob - jh); g.rotate(tilt); g.scale(p.dir === 'right' ? -sc : sc, sc);
      g.drawImage(im, -w / 2, -h, w, h);
      if (p.hitT > 0) { g.globalAlpha = alpha * p.hitT / 0.2; g.drawImage(tinted(im, '#fff'), -w / 2, -h, w, h); }
      g.restore();
      if (bomb.holder === p.i && p.alive) drawBombIcon(g, x, y - bob - jh - h - 6, 70, bomb.fuse, performance.now() / 1000);
      // ダッシュの たまり具合
      if (p.alive) { g.save(); g.lineWidth = 5; g.strokeStyle = P_COL_LIGHT[p.i]; g.beginPath(); g.ellipse(x, y, 50, 19, 0, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - p.dashCool / DASH_COOL, 0, 1)); g.stroke(); g.restore(); }
    }
    function draw(g) {
      drawFloor(g);
      P.draw(g, 0);
      if (bomb.ground) { const b = bomb.ground; g.save(); g.globalAlpha = 0.35; g.fillStyle = '#000'; g.beginPath(); g.ellipse(b.x, b.y + 10, 28, 10, 0, 0, TAU); g.fill(); g.restore(); drawBombIcon(g, b.x, b.y + 6, 64, bomb.fuse, performance.now() / 1000); }
      const items = [...obst.map(o => ({ y: o.y, d: g2 => drawObst(g2, o) })), ...pl.map(p => ({ y: p.y + (p.alive ? 0 : 500), d: g2 => drawPlayer(g2, p) }))].sort((a, b) => a.y - b.y);
      for (const it of items) it.d(g);
      if (bomb.fly) {
        const f = bomb.fly;
        g.save(); g.globalAlpha = 0.3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(f.x, f.y + 8, 24, 9, 0, 0, TAU); g.fill(); g.restore();
        g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#ff5040'; g.lineWidth = 4; g.setLineDash([10, 8]); g.beginPath(); g.ellipse(f.x1, f.y1, 46, 18, 0, 0, TAU); g.stroke(); g.restore();
        drawBombIcon(g, f.x, f.y - f.h, 62, bomb.fuse, performance.now() / 1000);
      }
      P.draw(g, 1);
      for (const p of pl) if (p.alive) playerTag(g, p.i, p.x, p.y - 120, game.match);
      if (msg) { const a = Math.min(1, msg.t * 5, (2 - msg.t) * 2); text(g, msg.s, W / 2, 205, { size: 56, col: '#fff', stroke: 10, strokeCol: msg.col, alpha: a }); }
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      const gr = g.createLinearGradient(0, 0, 0, 120); gr.addColorStop(0, 'rgba(20,12,30,0.92)'); gr.addColorStop(1, 'rgba(20,12,30,0.5)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 120);
      const slots = N === 2 ? [40, W - 420] : N === 3 ? [40, 680, W - 420] : [40, 500, W - 880, W - 420];
      for (let p = 0; p < N; p++) {
        const c = pl[p], x = slots[p], live = c.alive || c.respawnT > 0;
        g.globalAlpha = live ? 1 : 0.4;
        const im = IMG[PRE[p] + 'front']; if (im) g.drawImage(im, x, 8, 68, 87);
        if (bomb.holder === p && IMG.bomb) g.drawImage(IMG.bomb, x + 44, 50, 46, 46);
        if (LIVES > 1 && live) { roundRect(g, x + 34, 74, 50, 28, 14); g.fillStyle = 'rgba(0,0,0,0.75)'; g.fill(); g.strokeStyle = P_COL[p]; g.lineWidth = 2; g.stroke(); text(g, '×' + Math.max(0, c.lives), x + 59, 89, { size: 22, en: true, col: '#fff', shadow: false }); }
        text(g, pname(opt, p), x + 96, 36, { size: 34, en: true, col: P_COL[p], align: 'left', maxW: 140 });
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => x + 108 + i * 34, 80, 11);
        if (!live) text(g, 'OUT', x + 270, 44, { size: 34, en: true, col: '#ff8040' });
        g.globalAlpha = 1;
      }
    }
    game.dbg = () => ({ pl, bomb, roundT, ais });
    game.resetRound(0);
    return game;
  }

  // ===== COM: ボムを もったら 近い相手を おいかける。もっていなければ にげる =====
  class TagAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false }; this.reset(); }
    reset() { this.wob = rand(0, TAU); this.re = 0; this.ang = 0; }
    think(dt, me, K) {
      const o = this.o; o.pa = false; o.pb = false; this.wob += dt;
      const { pl, bomb, obst, AX, AY, AW, AH } = K;
      const foes = pl.filter(p => p !== me && p.alive);
      const has = bomb.holder === me.i;
      let wx = 0, wy = 0;
      if (has || (bomb.ground && bomb.ground.from === me.i)) {
        if (bomb.ground && !has) { wx = bomb.ground.x - me.x; wy = bomb.ground.y - me.y; }
        else {
          let tgt = null, td = 1e9;
          for (const f of foes) { if (f.ghost > 0) continue; const d = dist(f.x, f.y, me.x, me.y); if (d < td) { td = d; tgt = f; } }
          if (tgt) {
            // 少し 先を ねらう
            const lead = this.strong ? 0.35 : 0.15;
            wx = tgt.x + tgt.vx * lead - me.x; wy = tgt.y + tgt.vy * lead - me.y;
            if (td < 230 && me.dashCool <= 0 && Math.random() < dt * (this.strong ? 6 : 3)) o.pa = true;
            if (K.THROW_ON && me.throwCool <= 0 && td > 240 && td < 470 && Math.random() < dt * (this.strong ? 1.6 : 0.6) * (bomb.fuse < 6 ? 3 : 1)) {
              o.x = wx / (Math.hypot(wx, wy) || 1); o.y = wy / (Math.hypot(wx, wy) || 1); o.pb = true; return o;
            }
          }
        }
      } else {
        // にげる: ボムから はなれて、すみに 追いつめられないように
        const bp = K.game.bombPos();
        if (bp) {
          const dx = me.x - bp[0], dy = me.y - bp[1], d = Math.hypot(dx, dy) || 1;
          const k = clamp(1.3 - d / 700, 0.2, 1.3);
          wx += dx / d * k; wy += dy / d * k;
          // まんなかへ 少し ひっぱる
          const cx = AX + AW / 2 - me.x, cy = AY + AH / 2 - me.y, cd = Math.hypot(cx, cy) || 1;
          const edge = Math.min(me.x - AX, AX + AW - me.x, me.y - AY, AY + AH - me.y);
          wx += cx / cd * clamp(1 - edge / 260, 0, 1) * 1.4; wy += cy / cd * clamp(1 - edge / 260, 0, 1) * 1.4;
          // よこへ にげる(まっすぐ にげると 追いつかれる)
          this.re -= dt; if (this.re <= 0) { this.re = rand(0.8, 1.6); this.side = Math.random() < 0.5 ? -1 : 1; }
          wx += -dy / d * this.side * 0.45; wy += dx / d * this.side * 0.45;
          if (d < 190 && me.dashCool <= 0 && Math.random() < dt * (this.strong ? 6 : 2.5)) o.pa = true;
          if (bomb.fly && dist(bomb.fly.x, bomb.fly.y, me.x, me.y) < 160 && me.jumpCool <= 0 && Math.random() < (this.strong ? 0.5 : 0.15)) o.pb = true;
        } else { wx = Math.cos(this.wob * 0.7); wy = Math.sin(this.wob * 0.9); }
      }
      // じゃまものを よける
      for (const ob of obst) { const dx = me.x - ob.x, dy = me.y - ob.y, d = Math.hypot(dx, dy) || 1; if (d < ob.r + 110) { const k = (ob.r + 110 - d) / 110 * 1.6; wx += dx / d * k; wy += dy / d * k; } }
      const m = Math.hypot(wx, wy) || 1;
      o.x = wx / m; o.y = wy / m;
      return o;
    }
  }
  return {
    create, name: 'ばくだん おにごっこ', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 3 },
      { key: 'lives', label: '残機(ふっかつ できる)', num: [1, 9], unit: 'き', def: 1 },
      { key: 'fuse', label: 'ばくはつまでの 時間', num: [5, 60, 5], unit: '秒', def: 15 },
      { key: 'throwb', label: 'ボムを なげる', opts: [[0, 'なし'], [1, 'あり']], def: 1 },
    ],
  };
})();
