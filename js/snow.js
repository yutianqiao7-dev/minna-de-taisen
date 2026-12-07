// ===== ゲーム12: ゆきがっせん (雪玉を 投げあう。雪のかべに かくれて、体力が なくなったら アウト) =====
'use strict';
GAMES.snow = (() => {
  const AX = 200, AY = 150, AW = W - 400, AH = H - AY - 60;
  const PR = 36, MAXV = 360, THROW_COOL = 0.42, BALL_V = 1050, BALL_RANGE = 820, MAKE_T = 0.38, AMMO_MAX = 5, DODGE_COOL = 1.6;
  const KID = ['kid_red', 'kid_blue', 'kid_green', 'kid_yellow'];
  const START = { 2: [[0.1, 0.5], [0.9, 0.5]], 3: [[0.1, 0.25], [0.9, 0.25], [0.5, 0.92]], 4: [[0.08, 0.15], [0.92, 0.85], [0.08, 0.85], [0.92, 0.15]] };
  // 雪のかべ(よこ長の 四角) と 雪だるま(まる)
  const WALLS = [[0.27, 0.5], [0.73, 0.5], [0.5, 0.2], [0.5, 0.8], [0.3, 0.17], [0.7, 0.83]];
  const MEN = [[0.5, 0.5], [0.16, 0.5], [0.84, 0.5]];

  function create(opt) {
    const P = new Particles();
    const N = opt.n;
    const RL = opt.rules || {}, WINS = RL.rounds || 3, LIVES = RL.lives || 1, HP = RL.hp || 3, WALLS_ON = RL.walls ?? 1;
    const ais = opt.com.map(c => c ? comLevel(new SnowAI(), RL.com) : null);
    let pl, balls, walls, men, roundT, roundOver, endT, flakes;
    flakes = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(2, 5), v: rand(30, 80), ph: rand(0, TAU) }));

    const game = {
      title: 'ゆきがっせん', sub: '雪玉を ぶつけあえ! かべに かくれろ!', rounds: WINS, bgm: 'snow',
      rule: `雪玉が ${HP}回 当たったら アウト。最後まで のこった人がラウンドの勝ち。先に${WINS}ラウンド取った人の優勝` + (LIVES > 1 ? `  残機${LIVES}` : '') + '  雪玉が なくなったら つくろう',
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'いどう(向いた方へ 投げる)'], [K.a, '雪玉を 投げる'], [K.b, 'おしっぱなしで 雪玉を つくる'], ['こつ', 'かべに かくれながら 投げよう']];
      },
      portrait(g, p, x, y) { const im = IMG[KID[p]]; if (im) g.drawImage(im, x - 44, y - 64, 88, 130); },
      resetRound() {
        pl = Array.from({ length: N }, (_, i) => {
          const [u, v] = START[N][i], x = AX + AW * u, y = AY + AH * v;
          const a = Math.atan2(AY + AH / 2 - y, AX + AW / 2 - x);
          return { i, x, y, vx: 0, vy: 0, fx: Math.cos(a), fy: Math.sin(a), walk: 0, moving: false, hp: HP, alive: true, deadT: 0, lives: LIVES, respawnT: 0, ghost: 0,
            ammo: 3, makeT: 0, making: false, throwCool: 0, hitT: 0, stun: 0, dodgeT: 0, dodgeCool: 0 };
        });
        balls = [];
        walls = WALLS_ON ? WALLS.map(([u, v]) => ({ x: AX + AW * u, y: AY + AH * v, w: 190, h: 58, hp: 5, max: 5, down: 0, shake: 0 })) : [];
        men = MEN.map(([u, v]) => ({ x: AX + AW * u, y: AY + AH * v, r: 40, hit: 0 }));
        roundT = 0; roundOver = null; endT = 0;
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); snowfall(dt); },
      updateIntro(dt) { P.update(dt); snowfall(dt); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };
    function snowfall(dt) { for (const f of flakes) { f.y += f.v * dt; f.ph += dt; if (f.y > H + 10) { f.y = -10; f.x = rand(0, W); } } }

    // ---- あたり判定 ----
    const wallHit = (wl, x, y, r) => wl.hp > 0 && Math.abs(x - wl.x) < wl.w / 2 + r && Math.abs(y - wl.y) < wl.h / 2 + r;
    function blockedLine(x0, y0, x1, y1) {
      const d = dist(x0, y0, x1, y1), n = Math.ceil(d / 20);
      for (let k = 1; k < n; k++) { const x = lerp(x0, x1, k / n), y = lerp(y0, y1, k / n); if (walls.some(w => wallHit(w, x, y, 6)) || men.some(m => dist(m.x, m.y, x, y) < m.r)) return true; }
      return false;
    }
    game.blockedLine = blockedLine;
    function pushOut(p) {
      for (const wl of walls) {
        if (!wallHit(wl, p.x, p.y, PR * 0.8)) continue;
        const ox = wl.w / 2 + PR * 0.8 - Math.abs(p.x - wl.x), oy = wl.h / 2 + PR * 0.8 - Math.abs(p.y - wl.y);
        if (ox < oy) { p.x += Math.sign(p.x - wl.x) * ox; p.vx = 0; } else { p.y += Math.sign(p.y - wl.y) * oy; p.vy = 0; }
      }
      for (const m of men) { const d = dist(p.x, p.y, m.x, m.y), mn = m.r + PR * 0.8; if (d < mn && d > 0.01) { p.x = m.x + (p.x - m.x) / d * mn; p.y = m.y + (p.y - m.y) / d * mn; } }
    }
    function burst(x, y, n, big) {
      for (let k = 0; k < n; k++) { const a = rand(0, TAU), v = rand(80, big ? 520 : 320); P.add({ kind: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, g: 700, drag: 0.03, vr: rand(-8, 8), size: rand(8, big ? 22 : 14), life: rand(0.4, 0.8), img: IMG.snowball, sx: 0, sy: 0, sw: 209, sh: 206 }); }
      P.add({ kind: 'smoke', x, y, vx: 0, vy: -20, size: big ? 50 : 30, grow: 70, life: 0.5, col: '#ffffff', alpha: 0.8 });
    }

    function step(dt, ended) {
      if (!ended) roundT += dt;
      P.update(dt); snowfall(dt);
      for (const wl of walls) { wl.shake = Math.max(0, wl.shake - dt); if (wl.hp <= 0) { wl.down += dt; if (wl.down > 14 && !pl.some(p => p.alive && wallHit(wl, p.x, p.y, PR))) { wl.hp = wl.max; wl.down = 0; P.add({ kind: 'smoke', x: wl.x, y: wl.y, size: 60, grow: 80, life: 0.6, col: '#ffffff', alpha: 0.8 }); } } }
      for (const m of men) m.hit = Math.max(0, m.hit - dt);
      for (const p of pl) {
        p.hitT = Math.max(0, p.hitT - dt); p.ghost = Math.max(0, p.ghost - dt); p.stun = Math.max(0, p.stun - dt); p.throwCool -= dt;
        if (!p.alive) { p.deadT += dt; if (p.respawnT > 0 && !ended) { p.respawnT -= dt; if (p.respawnT <= 0) respawn(p); } continue; }
        let inp = pads[p.i];
        if (ais[p.i]) inp = ais[p.i].think(dt, p, { pl, balls, walls, men, game, AX, AY, AW, AH });
        if (ended || p.stun > 0) inp = { x: 0, y: 0, pa: false, pb: false, b: false };
        const m = Math.min(1, Math.hypot(inp.x, inp.y));
        if (m > 0.15) { const a = Math.atan2(inp.y, inp.x); p.fx = Math.cos(a); p.fy = Math.sin(a); }
        // 雪玉を つくる(B を おしている間)
        p.making = !!inp.b && p.ammo < AMMO_MAX && !ended;
        if (p.making) { p.makeT += dt; if (p.makeT >= MAKE_T) { p.makeT = 0; p.ammo++; Audio2.sfx('pad', 0.1); P.add({ kind: 'smoke', x: p.x + rand(-20, 20), y: p.y + 30, vx: rand(-40, 40), vy: -30, size: 18, grow: 30, life: 0.4, col: '#ffffff', alpha: 0.8, layer: 0 }); } }
        else p.makeT = 0;
        const vmax = MAXV * (p.making ? 0.15 : 1);
        const wx = m > 0.15 ? p.fx * m * vmax : 0, wy = m > 0.15 ? p.fy * m * vmax : 0;
        const k = Math.min(1, dt * 7);   // 雪の上で 少し すべる
        p.vx += (wx - p.vx) * k; p.vy += (wy - p.vy) * k;
        // 投げる
        if (inp.pa && p.throwCool <= 0 && !ended) {
          if (p.ammo > 0) {
            p.ammo--; p.throwCool = THROW_COOL; p.throwAnim = 0.18;
            const ax = inp.ax ?? p.fx, ay = inp.ay ?? p.fy;
            balls.push({ from: p.i, x: p.x + ax * 40, y: p.y - 10 + ay * 40, vx: ax * BALL_V, vy: ay * BALL_V, d: 0, h: 50 });
            Audio2.sfx('shoot2', 0.1);
          } else { p.throwCool = 0.3; Audio2.sfx('clink', 0.1); p.noAmmo = 0.8; }
        }
        p.throwAnim = Math.max(0, (p.throwAnim || 0) - dt); p.noAmmo = Math.max(0, (p.noAmmo || 0) - dt);
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.x = clamp(p.x, AX + PR, AX + AW - PR); p.y = clamp(p.y, AY + PR, AY + AH - PR);
        pushOut(p);
        const sp = Math.hypot(p.vx, p.vy); p.moving = sp > 40; if (p.moving) p.walk += dt * sp / 80;
        if (p.moving && Math.random() < dt * 6) P.add({ kind: 'smoke', x: p.x + rand(-14, 14), y: p.y + 40, vx: -p.vx * 0.1, vy: -10, size: rand(8, 14), grow: 20, life: 0.4, col: '#ffffff', alpha: 0.6, layer: 0 });
      }
      // 人どうし
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = pl[i], b = pl[j]; if (!a.alive || !b.alive) continue;
        const d = dist(a.x, a.y, b.x, b.y); if (d >= PR * 2 || d < 0.01) continue;
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, pen = PR * 2 - d;
        a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2;
      }
      // 雪玉
      for (const b of balls) {
        const sx = b.vx * dt, sy = b.vy * dt; b.x += sx; b.y += sy; b.d += Math.hypot(sx, sy);
        b.h = 50 - (b.d / BALL_RANGE) ** 2 * 50;
        if (b.d > BALL_RANGE || b.x < AX - 40 || b.x > AX + AW + 40 || b.y < AY - 40 || b.y > AY + AH + 40) { b.dead = true; burst(b.x, b.y, 5); continue; }
        const wl = walls.find(w => wallHit(w, b.x, b.y, 8));
        if (wl) { b.dead = true; wl.hp--; wl.shake = 0.2; burst(b.x, b.y, 7); Audio2.sfx('crate', 0.1); if (wl.hp <= 0) { Audio2.sfx('crumble'); burst(wl.x, wl.y, 20, true); } continue; }
        const mn = men.find(m => dist(m.x, m.y, b.x, b.y) < m.r + 8);
        if (mn) { b.dead = true; mn.hit = 0.25; burst(b.x, b.y, 6); Audio2.sfx('bounce', 0.1); continue; }
        for (const p of pl) {
          if (p.i === b.from || !p.alive || p.ghost > 0) continue;
          if (dist(p.x, p.y - 20, b.x, b.y) < PR + 12) { hitPlayer(p, b); b.dead = true; break; }
        }
      }
      balls = balls.filter(b => !b.dead);
      if (roundOver === null && !ended) {
        const live = pl.filter(p => p.alive || p.respawnT > 0);
        if (live.length <= 1) { endT += dt; if (endT > 1.6) roundOver = live.length ? live[0].i : -1; }
      }
    }
    function hitPlayer(p, b) {
      p.hp--; p.hitT = 0.25; p.stun = 0.25;
      const m = Math.hypot(b.vx, b.vy) || 1; p.vx += b.vx / m * 380; p.vy += b.vy / m * 380;
      burst(b.x, b.y, 12, true); FX.shake(7, 0.2); Audio2.sfx('hit');
      P.add({ kind: 'ring', x: p.x, y: p.y - 30, size: 20, grow: 220, life: 0.3, col: '#ffffff', lw: 8 });
      if (p.hp <= 0) {
        p.alive = false; p.deadT = 0; p.lives--; p.respawnT = p.lives > 0 ? 2.4 : 0;
        Audio2.sfx('death', 0.1); FX.shake(14, 0.35); burst(p.x, p.y - 30, 24, true);
      }
    }
    function respawn(p) {
      let best = null, bs = -1;
      for (let k = 0; k < 40; k++) {
        const x = rand(AX + 80, AX + AW - 80), y = rand(AY + 80, AY + AH - 80);
        if (walls.some(w => wallHit(w, x, y, PR + 10)) || men.some(m => dist(m.x, m.y, x, y) < m.r + PR + 10)) continue;
        const d = Math.min(...pl.filter(o => o !== p && o.alive).map(o => dist(o.x, o.y, x, y)), 1e9);
        if (d > bs) { bs = d; best = [x, y]; }
      }
      Object.assign(p, { x: best[0], y: best[1], vx: 0, vy: 0, alive: true, deadT: 0, ghost: 1.8, hp: HP, ammo: 3, stun: 0 });
      Audio2.sfx('land'); P.add({ kind: 'ring', x: p.x, y: p.y, size: 30, grow: 260, life: 0.4, col: P_COL_LIGHT[p.i], lw: 10 });
    }

    // ---- 描画 ----
    let floorC = null;
    function drawFloor(g) {
      if (!floorC && IMG.snow_floor) {
        floorC = makeCanvas(W, H); const f = floorC.getContext('2d');
        f.drawImage(IMG.snow_floor, 0, 0, W, H);
        f.fillStyle = 'rgba(20,30,60,0.28)';
        f.fillRect(0, 0, W, AY); f.fillRect(0, AY + AH, W, H - AY - AH); f.fillRect(0, AY, AX, AH); f.fillRect(AX + AW, AY, W - AX - AW, AH);
        f.save(); f.setLineDash([22, 14]); roundRect(f, AX, AY, AW, AH, 20); f.lineWidth = 5; f.strokeStyle = 'rgba(90,140,220,0.7)'; f.stroke(); f.restore();
      }
      if (floorC) g.drawImage(floorC, 0, 0); else { g.fillStyle = '#eef4ff'; g.fillRect(0, 0, W, H); }
    }
    function drawWall(g, wl) {
      const im = IMG.snowwall; if (!im) return;
      const w = wl.w * 1.18, h = w * im.height / im.width;
      if (wl.hp <= 0) { g.save(); g.globalAlpha = 0.5; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(wl.x, wl.y + 8, wl.w * 0.5, 18, 0, 0, TAU); g.fill(); g.restore(); return; }
      const k = 0.55 + 0.45 * wl.hp / wl.max, sh = wl.shake > 0 ? Math.sin(wl.shake * 80) * 4 : 0;
      g.save(); g.globalAlpha = 0.13; g.fillStyle = '#20304a'; g.beginPath(); g.ellipse(wl.x + 12, wl.y + 24, wl.w * 0.5, 16, 0, 0, TAU); g.fill(); g.restore();
      g.drawImage(im, 0, im.height * (1 - k), im.width, im.height * k, wl.x - w / 2 + sh, wl.y + 26 - h * k, w, h * k);
    }
    function drawMan(g, m) {
      const im = IMG.snowman; if (!im) return;
      const h = 150, w = h * im.width / im.height, sh = m.hit > 0 ? Math.sin(m.hit * 60) * 4 : 0;
      g.save(); g.globalAlpha = 0.15; g.fillStyle = '#20304a'; g.beginPath(); g.ellipse(m.x + 8, m.y + 24, 40, 12, 0, 0, TAU); g.fill(); g.restore();
      g.drawImage(im, m.x - w / 2 + sh, m.y + 28 - h, w, h);
    }
    function drawKid(g, p) {
      const im = IMG[KID[p.i]]; if (!im) return;
      const h = 152, w = h * im.width / im.height;
      let bob = p.moving ? Math.abs(Math.sin(p.walk * Math.PI)) * 7 : 0, tilt = p.moving ? Math.sin(p.walk * Math.PI) * 0.06 : 0, alpha = 1, sq = 1;
      if (p.throwAnim > 0) tilt -= 0.25 * (p.fx < 0 ? -1 : 1) * Math.sin(p.throwAnim / 0.18 * Math.PI);
      if (p.making) { sq = 0.82; bob = 0; }
      if (!p.alive) { const k = Math.min(1, p.deadT / 0.6); tilt = k * 1.4 * (p.fx < 0 ? 1 : -1); alpha = p.deadT > 1.6 ? Math.max(0, 1 - (p.deadT - 1.6) * 2) : 1; }
      if (alpha <= 0) return;
      if (p.alive && p.ghost > 0 && Math.floor(p.ghost * 12) % 2 === 0) alpha = 0.45;
      const x = p.x, y = p.y + 40;
      g.save(); g.globalAlpha = 0.3 * alpha; g.fillStyle = '#20304a'; g.beginPath(); g.ellipse(x + 4, y, 40, 13, 0, 0, TAU); g.fill(); g.restore();
      if (p.alive) { g.save(); g.globalAlpha = 0.9; g.strokeStyle = P_COL[p.i]; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, 46, 16, 0, 0, TAU); g.stroke(); g.restore(); }
      g.save(); g.globalAlpha = alpha; g.translate(x, y - bob); g.rotate(tilt); g.scale(p.fx < -0.1 ? -1 : 1, sq);
      g.drawImage(im, -w / 2, -h, w, h);
      if (p.hitT > 0) { g.globalAlpha = alpha * p.hitT / 0.25; g.drawImage(tinted(im, '#ffffff'), -w / 2, -h, w, h); }
      g.restore();
      if (!p.alive) return;
      // ねらう 向きの しるし
      g.save(); g.globalAlpha = 0.55; g.fillStyle = P_COL[p.i]; g.translate(x + p.fx * 70, y - 16 + p.fy * 40); g.rotate(Math.atan2(p.fy, p.fx)); g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -10); g.lineTo(-8, 10); g.closePath(); g.fill(); g.restore();
      // 体力の ハート と 雪玉の 数
      for (let k = 0; k < HP && HP <= 6; k++) text(g, k < p.hp ? '♥' : '♡', x - (HP - 1) * 13 + k * 26, y - h - 18, { size: 26, col: k < p.hp ? '#ff4060' : 'rgba(255,255,255,0.7)', shadow: false });
      if (HP > 6) text(g, '♥' + p.hp, x, y - h - 18, { size: 28, en: true, col: '#ff4060' });
      if (IMG.snowball) for (let k = 0; k < p.ammo; k++) g.drawImage(IMG.snowball, x - (p.ammo - 1) * 9 + k * 18 - 8, y + 12, 16, 16);
      if (p.making) { g.save(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y - h / 2, 36, -Math.PI / 2, -Math.PI / 2 + TAU * p.makeT / MAKE_T); g.stroke(); g.restore(); }
      if (p.noAmmo > 0) text(g, '雪玉が ない! B で つくろう', x, y - h - 56, { size: 26, col: '#fff', stroke: 6, strokeCol: '#2050a0', alpha: Math.min(1, p.noAmmo * 3) });
    }
    function drawBall(g, b) {
      const im = IMG.snowball; if (!im) return;
      g.save(); g.globalAlpha = 0.25; g.fillStyle = '#20304a'; g.beginPath(); g.ellipse(b.x, b.y + 30, 14, 5, 0, 0, TAU); g.fill(); g.restore();
      g.drawImage(im, b.x - 16, b.y - 16 - b.h + 30, 32, 32);
    }
    function draw(g) {
      drawFloor(g);
      P.draw(g, 0);
      const items = [...walls.map(w => ({ y: w.y, d: () => drawWall(g, w) })), ...men.map(m => ({ y: m.y, d: () => drawMan(g, m) })), ...pl.map(p => ({ y: p.y + 4, d: () => drawKid(g, p) }))].sort((a, b) => a.y - b.y);
      for (const it of items) it.d();
      for (const b of balls) drawBall(g, b);
      P.draw(g, 1);
      // ふる雪
      g.save(); g.fillStyle = '#ffffff'; for (const f of flakes) { g.globalAlpha = 0.75; g.beginPath(); g.arc(f.x + Math.sin(f.ph) * 12, f.y, f.s, 0, TAU); g.fill(); } g.restore();
      for (const p of pl) if (p.alive) playerTag(g, p.i, p.x, p.y - 130, game.match);
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      const gr = g.createLinearGradient(0, 0, 0, 120); gr.addColorStop(0, 'rgba(14,24,50,0.9)'); gr.addColorStop(1, 'rgba(14,24,50,0.3)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 120);
      const slots = N === 2 ? [40, W - 420] : N === 3 ? [40, 680, W - 420] : [40, 500, W - 880, W - 420];
      for (let p = 0; p < N; p++) {
        const c = pl[p], x = slots[p], live = c.alive || c.respawnT > 0;
        g.globalAlpha = live ? 1 : 0.4;
        const im = IMG[KID[p]]; if (im) g.drawImage(im, x, 6, 64, 94);
        if (LIVES > 1 && live) { roundRect(g, x + 34, 74, 50, 28, 14); g.fillStyle = 'rgba(0,0,0,0.75)'; g.fill(); g.strokeStyle = P_COL[p]; g.lineWidth = 2; g.stroke(); text(g, '×' + Math.max(0, c.lives), x + 59, 89, { size: 22, en: true, col: '#fff', shadow: false }); }
        text(g, pname(opt, p), x + 92, 36, { size: 34, en: true, col: P_COL[p], align: 'left', maxW: 140 });
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => x + 104 + i * 34, 80, 11);
        if (!live) text(g, 'OUT', x + 270, 44, { size: 34, en: true, col: '#ff8040' });
        g.globalAlpha = 1;
      }
    }
    game.dbg = () => ({ pl, balls, walls, roundT, ais });
    game.resetRound(0);
    return game;
  }

  // ===== COM: ちょうどいい きょりを たもって、見えたら 投げる。雪玉が なければ かくれて つくる =====
  class SnowAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false, b: false, ax: undefined, ay: undefined }; this.reset(); }
    reset() { this.re = 0; this.side = 1; this.wob = rand(0, TAU); this.cover = null; }
    think(dt, me, K) {
      const o = this.o; o.pa = false; o.pb = false; o.b = false; o.ax = undefined; o.ay = undefined; this.wob += dt; this.re -= dt;
      const G = K.game, foes = K.pl.filter(p => p !== me && p.alive);
      let tgt = null, td = 1e9;
      for (const f of foes) { const d = dist(f.x, f.y, me.x, me.y); if (d < td) { td = d; tgt = f; } }
      let wx = 0, wy = 0;
      if (this.re <= 0) { this.re = rand(0.7, 1.5); this.side = Math.random() < 0.5 ? -1 : 1; }
      if (me.ammo === 0 || (me.ammo < 2 && me.making)) {
        // かくれて 雪玉を つくる: 相手から 見えない かべの うら
        if (tgt && !G.blockedLine(tgt.x, tgt.y, me.x, me.y) && td < 700) {
          let best = null, bs = 1e9;
          for (const wl of K.walls) { if (wl.hp <= 0) continue; const dx = wl.x - tgt.x, dy = wl.y - tgt.y, dd = Math.hypot(dx, dy) || 1; const cx = wl.x + dx / dd * 80, cy = wl.y + dy / dd * 80; const c = dist(me.x, me.y, cx, cy); if (c < bs) { bs = c; best = [cx, cy]; } }
          if (best && bs > 30) { wx = best[0] - me.x; wy = best[1] - me.y; }
          else o.b = true;
        } else o.b = true;
        if (me.ammo < 4 && o.b === false && (!tgt || td > 650)) o.b = true;
      } else if (tgt) {
        const want = this.strong ? 430 : 480;
        const dx = tgt.x - me.x, dy = tgt.y - me.y, d = td || 1;
        const k = (d - want) / 200;
        wx = dx / d * k - dy / d * this.side * 0.8; wy = dy / d * k + dx / d * this.side * 0.8;
        // ねらって 投げる
        const lead = d / 1050 * (this.strong ? 1 : 0.5);
        const ax = tgt.x + tgt.vx * lead - me.x, ay = tgt.y - 20 + tgt.vy * lead - (me.y - 10), am = Math.hypot(ax, ay) || 1;
        if (d < 760 && me.throwCool <= 0 && !G.blockedLine(me.x, me.y - 10, tgt.x, tgt.y - 20) && Math.random() < dt * (this.strong ? 5 : 2.4)) { o.pa = true; o.ax = ax / am; o.ay = ay / am; }
        // ひまなときは 雪玉を ふやす
        if (me.ammo < 3 && G.blockedLine(me.x, me.y, tgt.x, tgt.y) && Math.random() < 0.5) { o.b = true; }
      }
      // 飛んでくる 雪玉を よける
      for (const b of K.balls) {
        if (b.from === me.i) continue;
        const rx = me.x - b.x, ry = me.y - b.y, bv = Math.hypot(b.vx, b.vy) || 1;
        const along = (rx * b.vx + ry * b.vy) / bv; if (along < 0 || along > 360) continue;
        const perp = (rx * b.vy - ry * b.vx) / bv;
        if (Math.abs(perp) < 70) { const s = perp >= 0 ? 1 : -1; wx += b.vy / bv * s * 2.5; wy += -b.vx / bv * s * 2.5; o.b = false; }
      }
      // はしに よりすぎない
      const ex = clamp((K.AX + 120 - me.x) / 120, 0, 1) - clamp((me.x - (K.AX + K.AW - 120)) / 120, 0, 1), ey = clamp((K.AY + 120 - me.y) / 120, 0, 1) - clamp((me.y - (K.AY + K.AH - 120)) / 120, 0, 1);
      wx += ex * 1.5; wy += ey * 1.5;
      const m = Math.hypot(wx, wy);
      if (o.b && m < 0.6) { o.x = 0; o.y = 0; }
      else if (m > 0.05) { o.x = wx / m; o.y = wy / m; o.b = false; } else { o.x = 0; o.y = 0; }
      if (o.pa) { o.x = o.ax * 0.2; o.y = o.ay * 0.2; }
      return o;
    }
  }
  return {
    create, name: 'ゆきがっせん', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 3 },
      { key: 'lives', label: '残機(ふっかつ できる)', num: [1, 9], unit: 'き', def: 1 },
      { key: 'hp', label: '体力(当たっていい回数)', num: [1, 10], unit: '', def: 3 },
      { key: 'walls', label: '雪のかべ', opts: [[0, 'なし'], [1, 'あり']], def: 1 },
    ],
  };
})();
