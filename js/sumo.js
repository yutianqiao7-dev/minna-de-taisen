// ===== ゲーム4: おしだしアリーナ (溶岩の上の丸いリングで バンパーカーをぶつけ合う) =====
'use strict';
GAMES.sumo = (() => {
  const CX = W / 2, CY = H / 2 + 46, R_MIN = 190, CR = 50;
  const SHRINK_LEN = 40;
  const ACC = 1300, DRAG = 2.6, DASH_V = 920, DASH_COOL = 1.1;
  const CAR_IMG = ['bump_red', 'bump_blue', 'bump_green', 'bump_yellow'];
  const START_ANG = { 2: [Math.PI, 0], 3: [Math.PI * 7 / 6, -Math.PI / 6, Math.PI / 2], 4: [Math.PI, 0, -Math.PI / 2, Math.PI / 2] };

  function create(opt) {
    const P = new Particles();
    const N = opt.n;
    let cars, roundT, roundOver, endT, ringR, warned, lavaBlobs, crumbleT;
    const RL = opt.rules || {}, R0 = RL.ring || 440, SHRINK_AT = RL.shrink ?? 22, POWER = RL.power || 1, WINS = RL.rounds || 3, LIVES = RL.lives || 1;
    const ais = opt.com.map(c => c ? comLevel(new SumoAI(), RL.com) : null);

    // 溶岩の光のかたまり(ゆっくり動く)
    lavaBlobs = Array.from({ length: 14 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(120, 300), ph: rand(0, TAU), sp: rand(0.4, 1.1) }));

    const game = {
      title: 'おしだしアリーナ', sub: 'バンパーカーで ぶつかって、相手を溶岩に おとせ!', rounds: WINS, bgm: 'sumo',
      rule: (N > 2 ? '最後まで リングに のこった人がラウンドの勝ち。' : '') + `先に${WINS}ラウンド取った人の勝ち!` + (SHRINK_AT ? '  とちゅうでリングが ちぢむよ' : '') + (LIVES > 1 ? `  残機${LIVES}(${LIVES - 1}回 ふっかつ できる)` : ''),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'いどう(すべるよ!)'], [K.a, 'ダッシュで 体あたり'], [K.b, 'おす間 どっしり'], ['こつ', '内がわから 外へ おしだそう']];
      },
      portrait(g, p, x, y) { const im = IMG[CAR_IMG[p]]; if (im) g.drawImage(im, x - 60, y - 60, 120, 120); },
      resetRound() {
        const angs = START_ANG[N];
        cars = Array.from({ length: N }, (_, i) => ({
          i, x: CX + Math.cos(angs[i]) * 250, y: CY + Math.sin(angs[i]) * 250, vx: 0, vy: 0,
          rot: angs[i] + Math.PI / 2 + Math.PI, alive: true, fallT: 0, dashT: 0, dashCool: 0, brace: false, braceG: 1,
          sq: 0, sqAng: 0, hitT: 0, lastHitBy: -1, trail: [], edgeT: 0, lives: LIVES, respawnT: 0, ghost: 0, dropT: 0,
        }));
        roundT = 0; roundOver = null; endT = 0; ringR = R0; warned = false; crumbleT = 0;
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); },
      updateIntro(dt) { P.update(dt); ambient(dt); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };

    function ambient(dt) {
      // 溶岩のあわ
      if (Math.random() < dt * 9) {
        let x, y; do { x = rand(0, W); y = rand(80, H); } while (dist(x, y, CX, CY) < ringR + 40);
        P.add({ kind: 'glow', x, y, size: rand(10, 26), grow: 30, life: rand(0.4, 0.9), col: pick(['#ff6a10', '#ffb030', '#ff4000']), alpha: 0.8, layer: 0 });
        if (Math.random() < 0.4) P.add({ kind: 'smoke', x, y, vx: rand(-10, 10), vy: rand(-40, -15), size: rand(20, 40), grow: 40, life: rand(1, 2), col: '#3a2418', alpha: 0.35, layer: 0 });
      }
      // 火の粉
      if (Math.random() < dt * 14) P.add({ kind: 'glow', x: rand(0, W), y: H + 10, vx: rand(-30, 30), vy: rand(-160, -60), size: rand(3, 7), life: rand(2, 4), col: '#ffb060', alpha: 0.9, layer: 1 });
    }

    function step(dt, ended) {
      roundT += dt;
      P.update(dt); ambient(dt);
      // リングがちぢむ
      if (SHRINK_AT && roundT > SHRINK_AT && !ended) {
        if (!warned) { warned = true; Audio2.sfx('warn'); Audio2.sfx('crumble'); FX.shake(8, 0.5); game.warnT = 0; }
        const k = clamp((roundT - SHRINK_AT) / SHRINK_LEN, 0, 1);
        const nr = lerp(R0, R_MIN, k);
        if (nr < ringR - 0.01) {
          crumbleT -= dt;
          if (crumbleT <= 0) {
            crumbleT = 0.06;
            const a = rand(0, TAU), ex = CX + Math.cos(a) * ringR, ey = CY + Math.sin(a) * ringR;
            const im = IMG.arena;
            for (let i = 0; i < 3; i++) P.add({ kind: 'debris', x: ex + rand(-20, 20), y: ey + rand(-20, 20), vx: Math.cos(a) * rand(40, 140), vy: Math.sin(a) * rand(40, 140), drag: 0.04, vr: rand(-6, 6), size: rand(14, 30), life: rand(0.5, 0.9), img: im, sx: rand(100, 800), sy: rand(100, 800), sw: 60, sh: 40, layer: 0 });
            P.add({ kind: 'glow', x: ex, y: ey, size: rand(30, 60), life: 0.5, col: '#ff7020', layer: 0 });
            if (Math.random() < 0.15) Audio2.sfx('crumble', 0.4);
          }
        }
        ringR = nr;
      }
      if (game.warnT !== undefined) game.warnT += dt;

      for (const c of cars) {
        c.hitT = Math.max(0, c.hitT - dt); c.sq = Math.max(0, c.sq - dt * 4);
        for (const t of c.trail) t.t += dt; c.trail = c.trail.filter(t => t.t < 0.3);
        c.ghost = Math.max(0, c.ghost - dt); c.dropT = Math.max(0, c.dropT - dt);
        if (!c.alive && c.respawnT > 0 && !ended) { c.respawnT -= dt; if (c.respawnT <= 0) respawnCar(c); }
        if (!c.alive) { if (c.fallT > 0) fallStep(c, dt); continue; }
        let inp = pads[c.i];
        if (ais[c.i]) inp = ais[c.i].think(dt, c, cars, ringR, { CX, CY, CR });
        if (ended) inp = { x: 0, y: 0, pa: false, pb: false, b: false };
        // どっしり
        const wantBrace = inp.b && c.braceG > 0.05;
        if (wantBrace && !c.brace) Audio2.sfx('brace');
        c.brace = wantBrace;
        if (c.brace) c.braceG = Math.max(0, c.braceG - dt * 0.8); else c.braceG = Math.min(1, c.braceG + dt * 0.35);
        const acc = ACC * (c.brace ? 0.3 : 1);
        c.vx += inp.x * acc * dt; c.vy += inp.y * acc * dt;
        // ダッシュ
        c.dashCool -= dt; c.dashT = Math.max(0, c.dashT - dt);
        if (inp.pa && c.dashCool <= 0 && !c.brace) {
          let dx = inp.x, dy = inp.y;
          if (!dx && !dy) { const sp = Math.hypot(c.vx, c.vy); if (sp > 20) { dx = c.vx / sp; dy = c.vy / sp; } else { dx = Math.cos(c.rot - Math.PI / 2); dy = Math.sin(c.rot - Math.PI / 2); } }
          const m = Math.hypot(dx, dy); dx /= m; dy /= m;
          c.vx = c.vx * 0.3 + dx * DASH_V; c.vy = c.vy * 0.3 + dy * DASH_V;
          c.dashT = 0.3; c.dashCool = DASH_COOL; Audio2.sfx('dash');
          for (let i = 0; i < 10; i++) P.add({ kind: 'smoke', x: c.x - dx * 40 + rand(-15, 15), y: c.y - dy * 40 + rand(-15, 15), vx: -dx * rand(60, 200), vy: -dy * rand(60, 200), size: rand(14, 24), grow: 50, life: 0.5, col: '#cdbfa8', alpha: 0.45 });
        }
        const drag = c.dashT > 0 ? 0.9 : DRAG * (c.brace ? 2.2 : 1);
        const f = Math.exp(-drag * dt); c.vx *= f; c.vy *= f;
        c.x += c.vx * dt; c.y += c.vy * dt;
        const sp = Math.hypot(c.vx, c.vy);
        if (sp > 30) c.rot += clamp(angDiff(c.rot, Math.atan2(c.vy, c.vx) + Math.PI / 2), -8 * dt, 8 * dt);
        if (c.dashT > 0 || sp > 600) c.trail.push({ x: c.x, y: c.y, rot: c.rot, t: 0 });
        // ふちの近く: ぐらぐら
        const d = dist(c.x, c.y, CX, CY);
        if (d > ringR - CR * 0.4) { c.edgeT += dt; if (Math.random() < dt * 20) P.add({ kind: 'spark', x: c.x + rand(-30, 30), y: c.y + rand(-30, 30), vx: rand(-200, 200), vy: rand(-200, 200), size: 2.5, life: 0.25, col: '#ffcf80' }); }
        else c.edgeT = 0;
        if (d > ringR + CR * 0.15 && !ended) startFall(c);
      }
      // ぶつかる
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = cars[i], b = cars[j]; if (!a.alive || !b.alive || a.ghost > 0 || b.ghost > 0) continue;
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= CR * 2 || d < 0.01) continue;
        const nx = dx / d, ny = dy / d;
        const ma = a.brace ? 4 : 1, mb = b.brace ? 4 : 1;
        const pen = CR * 2 - d;
        a.x -= nx * pen * mb / (ma + mb); a.y -= ny * pen * mb / (ma + mb);
        b.x += nx * pen * ma / (ma + mb); b.y += ny * pen * ma / (ma + mb);
        const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (vn <= 0) continue;
        let J = 1.7 * POWER * vn / (1 / ma + 1 / mb);
        const pa = a.dashT > 0 ? 1.3 : 1, pb = b.dashT > 0 ? 1.3 : 1;
        a.vx -= J / ma * nx * pb; a.vy -= J / ma * ny * pb;
        b.vx += J / mb * nx * pa; b.vy += J / mb * ny * pa;
        a.lastHitBy = b.i; b.lastHitBy = a.i;
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, power = vn / 600;
        a.sq = b.sq = Math.min(1, 0.4 + power * 0.6); a.sqAng = b.sqAng = Math.atan2(ny, nx);
        a.hitT = b.hitT = 0.15;
        if (vn > 380) {
          Audio2.sfx('bump'); FX.shake(Math.min(22, 4 + vn / 60), 0.3);
          if (vn > 800) FX.slowmo(0.35, 0.12);
          P.add({ kind: 'ring', x: cx, y: cy, size: 20, grow: 300 + vn * 0.4, life: 0.35, col: '#fff2c0', lw: 10 });
          P.add({ kind: 'glow', x: cx, y: cy, size: 60 + vn * 0.05, life: 0.2, col: '#ffe0a0' });
          for (let k = 0; k < 10 + vn / 60; k++) { const an = Math.atan2(ny, nx) + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1) + rand(-0.6, 0.6), v = rand(200, 700); P.add({ kind: 'spark', x: cx, y: cy, vx: Math.cos(an) * v, vy: Math.sin(an) * v, size: 3, life: rand(0.2, 0.45), col: pick(['#fff6d0', '#ffd070', P_COL_LIGHT[a.i], P_COL_LIGHT[b.i]]), drag: 0.06 }); }
          for (let k = 0; k < 4; k++) P.add({ kind: 'glow', x: cx + rand(-20, 20), y: cy + rand(-20, 20), vx: rand(-200, 200), vy: rand(-200, 200), drag: 0.1, size: rand(14, 24), life: 0.4, col: pick(['#ffc040', '#ffffff']) });
        } else if (vn > 120) Audio2.sfx('bumpSmall', 0.06);
      }
      // 勝ち負け
      if (roundOver === null && !ended) {
        const alive = cars.filter(c => c.alive || c.respawnT > 0);
        if (alive.length <= 1) { endT += dt; if (endT > 1.6) roundOver = alive.length ? alive[0].i : -1; }
      }
    }
    function startFall(c) {
      c.alive = false; c.fallT = 0.0001; Audio2.sfx('death', 0.1);
      c.lives--; c.respawnT = c.lives > 0 ? 2.3 : 0;
      const a = Math.atan2(c.y - CY, c.x - CX);
      c.vx = c.vx * 0.5 + Math.cos(a) * 120; c.vy = c.vy * 0.5 + Math.sin(a) * 120;
    }
    // 残機があれば リングの上に 空から おりてくる(しばらく すりぬけ)
    function respawnCar(c) {
      const foes = cars.filter(o => o !== c && o.alive);
      let best = [CX, CY], bd = -1;
      for (let k = 0; k < 24; k++) {
        const a = rand(0, TAU), rr = rand(0, Math.max(0, ringR * 0.55)), x = CX + Math.cos(a) * rr, y = CY + Math.sin(a) * rr;
        const d = foes.length ? Math.min(...foes.map(o => Math.hypot(o.x - x, o.y - y))) : 0;
        if (d > bd) { bd = d; best = [x, y]; }
      }
      Object.assign(c, { x: best[0], y: best[1], vx: 0, vy: 0, alive: true, fallT: 0, splashed: false, respawnT: 0, ghost: 1.8, dropT: 0.45, dashT: 0, dashCool: 0.5, brace: false, braceG: 1, edgeT: 0, trail: [] });
      c.rot = Math.atan2(CY - c.y, CX - c.x) + Math.PI / 2;
      Audio2.sfx('land');
      P.add({ kind: 'ring', x: c.x, y: c.y, size: 30, grow: 260, life: 0.4, col: P_COL_LIGHT[c.i], lw: 10 });
    }
    function fallStep(c, dt) {
      c.fallT += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= Math.exp(-2 * dt); c.vy *= Math.exp(-2 * dt); c.rot += dt * 6;
      if (c.fallT > 0.75 && !c.splashed) {
        c.splashed = true; Audio2.sfx('splash'); FX.shake(16, 0.5); FX.flash(0.25, '#ff8020');
        P.add({ kind: 'ring', x: c.x, y: c.y, size: 30, grow: 500, life: 0.6, col: '#ffb040', lw: 14 });
        P.add({ kind: 'glow', x: c.x, y: c.y, size: 220, life: 0.4, col: '#ff7010' });
        for (let i = 0; i < 40; i++) { const a = rand(0, TAU), v = rand(100, 650); P.add({ kind: 'glow', x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 100, g: 600, drag: 0.03, size: rand(10, 24), life: rand(0.5, 1.1), col: pick(['#ff5a00', '#ffa020', '#ffd060']) }); }
        for (let i = 0; i < 20; i++) { const a = rand(0, TAU), v = rand(20, 160); P.add({ kind: 'smoke', x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, drag: 0.04, size: rand(30, 60), grow: 60, life: rand(1.2, 2.2), col: '#2a1e18', alpha: 0.7, fadeIn: 0.1 }); }
      }
    }

    // ---- 描画 ----
    function drawLava(g) {
      if (IMG.lava) g.drawImage(IMG.lava, 0, 0, W, H); else { g.fillStyle = '#300'; g.fillRect(0, 0, W, H); }
      const t = performance.now() / 1000;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const b of lavaBlobs) {
        const k = 0.5 + 0.5 * Math.sin(t * b.sp + b.ph);
        g.globalAlpha = 0.16 + 0.22 * k;
        const x = b.x + Math.sin(t * 0.2 + b.ph) * 40, y = b.y + Math.cos(t * 0.17 + b.ph) * 30;
        g.drawImage(glowSprite('#ff5a10'), x - b.r, y - b.r, b.r * 2, b.r * 2);
      }
      g.restore();
      // 熱で暗いふち
      const vg = g.createRadialGradient(CX, CY, 300, CX, CY, 1150); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    function drawRing(g) {
      const r = ringR;
      // 溶岩に落ちる かげ と、下からの赤い照りかえし
      g.save();
      let gr = g.createRadialGradient(CX + 18, CY + 30, r * 0.9, CX + 18, CY + 30, r * 1.22);
      gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(CX + 18, CY + 30, r * 1.22, 0, TAU); g.fill();
      g.globalCompositeOperation = 'lighter';
      const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 300);
      gr = g.createRadialGradient(CX, CY, r * 0.96, CX, CY, r * 1.14);
      gr.addColorStop(0, 'rgba(255,90,10,0)'); gr.addColorStop(0.35, `rgba(255,110,20,${0.55 * pulse})`); gr.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(CX, CY, r * 1.14, 0, TAU); g.fill();
      g.restore();
      const im = IMG.arena, d = r * 2 * 1.035;
      if (im) g.drawImage(im, CX - d / 2, CY - d / 2, d, d);
      else { g.fillStyle = '#887'; g.beginPath(); g.arc(CX, CY, r, 0, TAU); g.fill(); }
      // ふちを暗く(立体感)
      gr = g.createRadialGradient(CX - r * 0.2, CY - r * 0.25, r * 0.2, CX, CY, r);
      gr.addColorStop(0, 'rgba(255,240,210,0.10)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,10,0,0.35)');
      g.fillStyle = gr; g.beginPath(); g.arc(CX, CY, r, 0, TAU); g.fill();
      // ちぢんでいる最中は ふちが赤く光る
      if (SHRINK_AT && roundT > SHRINK_AT && ringR > R_MIN + 1) {
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,120,30,${0.35 + 0.25 * Math.sin(performance.now() / 90)})`; g.lineWidth = 8;
        g.beginPath(); g.arc(CX, CY, r - 4, 0, TAU); g.stroke(); g.restore();
      }
    }
    function drawCar(g, c) {
      const im = IMG[CAR_IMG[c.i]]; if (!im) return;
      let s = CR * 2.22, alpha = 1, dark = 0;
      if (!c.alive) { if (c.splashed) return; const k = Math.min(1, c.fallT / 0.75); s *= 1 - k * 0.55; dark = k; }
      if (c.alive && c.dropT > 0) s *= 1 + (c.dropT / 0.45) * 0.9;
      if (c.alive && c.ghost > 0) alpha = Math.floor(c.ghost * 10) % 2 ? 0.45 : 0.8;
      // 影
      if (c.alive) { g.save(); g.globalAlpha = 0.45; g.drawImage(tinted(im, '#000', 6), c.x - s / 2 + 8, c.y - s / 2 + 14, s * 1.05, s * 1.05); g.restore(); }
      // 残像
      for (const t of c.trail) { g.save(); g.globalAlpha = 0.28 * (1 - t.t / 0.3); g.translate(t.x, t.y); g.rotate(t.rot); g.drawImage(tinted(im, P_COL_LIGHT[c.i]), -s / 2, -s / 2, s, s); g.restore(); }
      g.save(); g.translate(c.x, c.y);
      // ぶつかったときの つぶれ
      if (c.sq > 0) { g.rotate(c.sqAng); g.scale(1 - c.sq * 0.16, 1 + c.sq * 0.1); g.rotate(-c.sqAng); }
      if (c.edgeT > 0 && c.alive) g.rotate(Math.sin(performance.now() / 35) * 0.08);
      g.rotate(c.rot);
      g.globalAlpha = alpha;
      g.drawImage(im, -s / 2, -s / 2, s, s);
      if (dark > 0) { g.globalAlpha = dark * 0.85; g.drawImage(tinted(im, '#ff5a10'), -s / 2, -s / 2, s, s); }
      if (c.hitT > 0) { g.globalAlpha = c.hitT / 0.15 * 0.8; g.drawImage(tinted(im, '#fff'), -s / 2, -s / 2, s, s); }
      g.restore();
      if (!c.alive) return;
      // どっしり中: 地面にくいこむ光の輪
      if (c.brace) {
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(160,220,255,0.7)'; g.lineWidth = 6;
        for (let i = 0; i < 4; i++) { const a = performance.now() / 200 + i * TAU / 4; g.beginPath(); g.arc(c.x, c.y, CR + 12, a, a + 0.9); g.stroke(); }
        g.restore();
      }
      // 色リングとダッシュの たまり具合
      g.save(); g.strokeStyle = P_COL[c.i]; g.globalAlpha = 0.9; g.lineWidth = 5;
      g.beginPath(); g.arc(c.x, c.y, CR + 20, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - c.dashCool / DASH_COOL, 0, 1)); g.stroke();
      if (c.braceG < 1) { g.strokeStyle = '#9fdcff'; g.lineWidth = 4; g.globalAlpha = 0.8; g.beginPath(); g.arc(c.x, c.y, CR + 28, Math.PI / 2 - Math.PI * 0.4 * c.braceG, Math.PI / 2 + Math.PI * 0.4 * c.braceG); g.stroke(); }
      g.restore();
    }
    function draw(g) {
      drawLava(g);
      P.draw(g, 0);
      drawRing(g);
      // 落ちていく車は リングの下に
      for (const c of cars) if (!c.alive) drawCar(g, c);
      for (const c of cars) if (c.alive) drawCar(g, c);
      P.draw(g, 1);
      for (const c of cars) if (c.alive) playerTag(g, c.i, c.x, c.y - CR - 34, game.match);
      if (game.warnT !== undefined && game.warnT < 2.2) {
        const a = Math.min(1, (2.2 - game.warnT) * 2);
        text(g, 'リングが ちぢむ!', W / 2, 200, { size: 64 * (1 + 0.1 * Math.sin(game.warnT * 12)), col: '#ffe070', stroke: 9, strokeCol: '#5a1000', alpha: a });
      }
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      const gr = g.createLinearGradient(0, 0, 0, 110); gr.addColorStop(0, 'rgba(10,4,2,0.92)'); gr.addColorStop(1, 'rgba(10,4,2,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 110);
      const slots = N === 2 ? [40, W - 420] : N === 3 ? [40, 680, W - 420] : [40, 470, W - 850, W - 420];
      for (let p = 0; p < N; p++) {
        const c = cars[p], x = slots[p];
        const live = c.alive || c.respawnT > 0;
        g.globalAlpha = live ? 1 : 0.4;
        const im = IMG[CAR_IMG[p]]; if (im) g.drawImage(im, x, 8, 70, 70);
        if (LIVES > 1 && live) { roundRect(g, x + 34, 56, 50, 28, 14); g.fillStyle = 'rgba(0,0,0,0.75)'; g.fill(); g.strokeStyle = P_COL[p]; g.lineWidth = 2; g.stroke(); text(g, '×' + Math.max(0, c.lives), x + 59, 71, { size: 22, en: true, col: '#fff', shadow: false }); }
        text(g, pname(opt, p), x + 84, 32, { size: 34, en: true, col: P_COL[p], align: 'left', maxW: 140 });
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => x + 98 + i * 34, 66, 11);
        if (!live) text(g, 'OUT', x + 260, 44, { size: 34, en: true, col: '#ff8040' });
        g.globalAlpha = 1;
      }
      const rem = Math.max(0, SHRINK_AT - roundT);
      if (!SHRINK_AT) { }
      else if (rem > 0) text(g, Math.ceil(rem) + '', W / 2, 46, { size: 46, en: true, col: rem < 5 ? '#ff7040' : '#fff' });
      else text(g, 'リング しゅくしょう中', W / 2, 46, { size: 32, col: '#ffb060' });
    }
    game.dbg = () => ({ cars, ringR, roundT });
    game.resetRound(0);
    return game;
  }

  // ===== COM =====
  class SumoAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false, b: false }; this.reset(); }
    reset() { this.re = rand(0.2, 0.5); this.tgt = null; this.wob = rand(0, TAU); }
    think(dt, me, cars, R, K) {
      const o = this.o; o.pa = false; o.pb = false; o.b = false;
      const { CX, CY, CR } = K;
      this.re -= dt; this.wob += dt;
      const myD = dist(me.x, me.y, CX, CY);
      const foes = cars.filter(c => c !== me && c.alive);
      // 1) ふちに近いなら まず中へ
      if (myD > R - 120) {
        const ax = (CX - me.x) / myD, ay = (CY - me.y) / myD;
        o.x = ax; o.y = ay;
        const out = (me.vx * -ax + me.vy * -ay);
        if (myD > R - 70 && out > 80 && me.dashCool <= 0) o.pa = true;
        // 体あたりされそうなら どっしり
        for (const f of foes) if (f.dashT > 0 && dist(f.x, f.y, me.x, me.y) < 260) o.b = true;
        return o;
      }
      if (!foes.length) { o.x = (CX - me.x) / 300; o.y = (CY - me.y) / 300; return o; }
      if (!this.tgt || !this.tgt.alive || this.re <= 0) {
        this.re = rand(0.8, 1.6);
        // ふちに近い相手をねらう
        this.tgt = foes.slice().sort((a, b) => (dist(b.x, b.y, CX, CY) - dist(me.x, me.y, b.x, b.y) * 0.5) - (dist(a.x, a.y, CX, CY) - dist(me.x, me.y, a.x, a.y) * 0.5))[0];
      }
      const f = this.tgt;
      const fd = dist(f.x, f.y, CX, CY) || 1;
      const ux = (f.x - CX) / fd, uy = (f.y - CY) / fd; // 相手を外へおしたい向き
      // 相手の「中心がわ」に回りこむ
      const px = f.x - ux * (CR * 2 + 40), py = f.y - uy * (CR * 2 + 40);
      const toF = Math.atan2(f.y - me.y, f.x - me.x), push = Math.atan2(uy, ux);
      const aligned = Math.abs(angDiff(toF, push)) < 0.6;
      let tx = aligned ? f.x : px, ty = aligned ? f.y : py;
      const dx = tx - me.x, dy = ty - me.y, d = Math.hypot(dx, dy) || 1;
      o.x = dx / d; o.y = dy / d;
      // 少しゆらす
      o.x += Math.cos(this.wob * 1.7) * 0.15; o.y += Math.sin(this.wob * 1.3) * 0.15;
      const fdist = dist(f.x, f.y, me.x, me.y);
      if (aligned && fdist < 300 && me.dashCool <= 0 && Math.random() < dt * (this.strong ? 9 : 4)) { o.pa = true; o.x = Math.cos(toF); o.y = Math.sin(toF); }
      for (const ff of foes) if (ff.dashT > 0 && dist(ff.x, ff.y, me.x, me.y) < 220 && myD > R * 0.45 && me.braceG > 0.3) o.b = true;
      return o;
    }
  }
  return {
    create, name: 'おしだしアリーナ', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 3 },
      { key: 'lives', label: '残機(ふっかつ できる)', num: [1, 9], unit: 'き', def: 1 },
      { key: 'ring', label: 'リングの大きさ', opts: [[340, 'せまい'], [440, 'ふつう'], [480, 'ひろい']], def: 440 },
      { key: 'shrink', label: 'リングがちぢむ', opts: [[10, '10秒後'], [22, '22秒後'], [40, '40秒後'], [0, 'ちぢまない']], def: 22 },
      { key: 'power', label: 'ぶつかる強さ', opts: [[0.8, 'やさしい'], [1, 'ふつう'], [1.35, 'はげしい']], def: 1 },
    ],
  };
})();
