// ===== ゲーム8: ジュエル・ラッシュ (洞くつで 宝石を あつめる。体あたりで 相手の 宝石を こぼさせる) =====
'use strict';
GAMES.gems = (() => {
  const CX = 962, CY = 566, RX = 640, RY = 360;          // 動ける だ円
  const PR = 42, ACC = 2600, MAXV = 420, DASH_V = 950, DASH_COOL = 1.2, JUMP_LEN = 0.5, JUMP_COOL = 1.4;
  const MINER = ['miner_red', 'miner_blue', 'miner_green', 'miner_yellow'];
  const GEM = ['gem_r', 'gem_b', 'gem_g', 'gem_y'];
  const GEM_COL = ['#ff4a6a', '#4a8cff', '#3ee07a', '#ffd84a'];
  const START = { 2: [Math.PI, 0], 3: [Math.PI * 7 / 6, -Math.PI / 6, Math.PI / 2], 4: [Math.PI, 0, -Math.PI / 2, Math.PI / 2] };
  const inside = (x, y, m = 0) => ((x - CX) / (RX - m)) ** 2 + ((y - CY) / (RY - m)) ** 2 <= 1;
  function randIn(m) { for (;;) { const x = rand(CX - RX, CX + RX), y = rand(CY - RY, CY + RY); if (inside(x, y, m)) return [x, y]; } }

  function create(opt) {
    const P = new Particles();
    const N = opt.n;
    const RL = opt.rules || {}, WINS = RL.rounds || 2, TIME = RL.time || 60, ROCKS = RL.rocks ?? 1, AMOUNT = RL.amount ?? 1;
    const ais = opt.com.map(c => c ? comLevel(new GemAI(), RL.com) : null);
    let pl, gems, rocks, roundT, roundOver, spawnT, rockT, chestT, tally, lastTen, rushShown, motes;
    motes = Array.from({ length: 40 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(1.5, 4), sp: rand(6, 20), ph: rand(0, TAU) }));

    const game = {
      title: 'ジュエル・ラッシュ', sub: '洞くつで 宝石を あつめろ! 体あたりで 相手の 宝石を こぼさせよう', rounds: WINS, bgm: 'gems', roundEndLen: 5.6, roundTextDelay: 2.9,
      rule: `${TIME}秒で いちばん 多く 宝石を もっている人が ラウンドの勝ち!  先に${WINS}ラウンド取った人の優勝` + (ROCKS ? '  落石に 注意!' : ''),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'いどう'], [K.a, 'ダッシュで 体あたり(宝石を こぼす)'], [K.b, 'ジャンプで よける'], ['こつ', '宝箱は 宝石 5こぶん!']];
      },
      portrait(g, p, x, y) { const im = IMG[MINER[p]]; if (im) g.drawImage(im, x - 62, y - 62, 124, 124); },
      resetRound() {
        pl = Array.from({ length: N }, (_, i) => {
          const a = START[N][i], x = CX + Math.cos(a) * RX * 0.62, y = CY + Math.sin(a) * RY * 0.62;
          return { i, x, y, vx: 0, vy: 0, a: Math.atan2(CY - y, CX - x), gems: 0, dashT: 0, dashCool: 0, jumpT: 0, jumpCool: 0, stun: 0, spin: 0, hitT: 0, inv: 0, bob: rand(0, TAU), pick: null, trail: [], walk: 0 };
        });
        gems = []; rocks = []; roundT = 0; roundOver = null; spawnT = 0; rockT = 6; chestT = rand(14, 22); tally = null; lastTen = -1; rushShown = false;
        for (let k = 0; k < 6 + N * 2; k++) addGem(...randIn(90), randi(0, 3), 0);
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); ambient(dt); },
      updateIntro(dt) { P.update(dt); ambient(dt); for (const gm of gems) gm.t += dt; },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };

    // 宝石: k=0〜3 は 1こぶん、k=4 は 宝箱(5こぶん)。from が あれば そこから とびだす
    function addGem(x, y, k, delay = 0.25, from) {
      const gm = { x, y, k, t: 0, wait: delay, h: 0, vh: 0, sx: x, sy: y, fly: 0 };
      if (from) { gm.sx = from[0]; gm.sy = from[1]; gm.fly = 0.5; gm.h = 0; }
      gems.push(gm); return gm;
    }
    function scatter(p, n) {
      n = Math.min(n, p.gems); if (n <= 0) return;
      p.gems -= n;
      for (let k = 0; k < n; k++) {
        let x, y, tries = 0;
        do { const a = rand(0, TAU), d = rand(90, 220); x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d; } while (!inside(x, y, 50) && ++tries < 20);
        if (!inside(x, y, 50)) [x, y] = randIn(80);
        addGem(x, y, randi(0, 3), 0.55, [p.x, p.y]);
      }
      p.pick = { s: '-' + n, t: 0, col: '#ff6070' };
      Audio2.sfx('clink');
    }
    function ambient(dt) {
      for (const m of motes) { m.y -= m.sp * dt; m.x += Math.sin(performance.now() / 1000 + m.ph) * 6 * dt; if (m.y < -10) { m.y = H + 10; m.x = rand(0, W); } }
    }

    function step(dt, ended) {
      if (!ended) roundT += dt;
      P.update(dt); ambient(dt);
      const rem = TIME - roundT, rush = rem <= 15;
      if (!ended && rem <= 10 && rem > 0 && Math.ceil(rem) !== lastTen) { lastTen = Math.ceil(rem); Audio2.sfx(rem <= 3.5 ? 'count' : 'warn'); }
      if (!ended && rush && !rushShown && ROCKS) { rushShown = true; game.rushT = 0; Audio2.sfx('crumble'); FX.shake(10, 0.6); }
      if (game.rushT !== undefined) game.rushT += dt;
      // 宝石が わいてくる
      if (!ended) {
        spawnT -= dt;
        const want = [5, 9, 14][AMOUNT] + N * 2;
        if (spawnT <= 0 && gems.length < want) {
          spawnT = [1.3, 0.75, 0.4][AMOUNT];
          const [x, y] = randIn(70); addGem(x, y, randi(0, 3), 0.5);
          P.add({ kind: 'glow', x, y, size: 60, life: 0.5, col: '#fff2c0' });
        }
        chestT -= dt;
        if (chestT <= 0) { chestT = rand(16, 24); const [x, y] = randIn(140); addGem(x, y, 4, 0.9); game.chestMsg = 0; Audio2.sfx('power'); }
      }
      if (game.chestMsg !== undefined) game.chestMsg += dt;
      // 落石
      if (ROCKS && !ended) {
        rockT -= dt;
        if (rockT <= 0) {
          rockT = (rush ? rand(0.35, 0.7) : rand(1.6, 3.2)) / (ROCKS > 1 ? 1.8 : 1);
          let x, y;
          if (Math.random() < 0.45 && pl.length) { const t = pick(pl); x = t.x + rand(-140, 140); y = t.y + rand(-100, 100); if (!inside(x, y, 30)) [x, y] = randIn(60); }
          else [x, y] = randIn(60);
          rocks.push({ x, y, t: 0, len: 1.25, r: rand(62, 82), rot: rand(0, TAU) });
        }
      }
      for (const r of rocks) {
        r.t += dt;
        if (r.t >= r.len && !r.hit) {
          r.hit = true; Audio2.sfx('fall'); FX.shake(9, 0.25);
          for (let k = 0; k < 14; k++) { const a = rand(0, TAU), v = rand(100, 420); P.add({ kind: 'debris', x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.06, vr: rand(-10, 10), size: rand(12, 26), life: rand(0.5, 0.9), img: IMG.rock, sx: rand(0, 100), sy: rand(0, 100), sw: 60, sh: 50 }); }
          for (let k = 0; k < 8; k++) P.add({ kind: 'smoke', x: r.x + rand(-30, 30), y: r.y + rand(-30, 30), vx: rand(-90, 90), vy: rand(-90, 90), drag: 0.05, size: rand(30, 55), grow: 50, life: rand(0.7, 1.2), col: '#6a5a48', alpha: 0.6 });
          for (const p of pl) if (p.jumpT <= 0 && p.inv <= 0 && dist(p.x, p.y, r.x, r.y) < r.r + PR * 0.6 && !ended) {
            p.stun = 1.3; p.hitT = 0.25; p.inv = 2; Audio2.sfx('hit');
            scatter(p, Math.ceil(p.gems * 0.4));
          }
        }
      }
      rocks = rocks.filter(r => r.t < r.len + 0.35);
      // プレイヤー
      for (const p of pl) {
        p.bob += dt * 3; p.hitT = Math.max(0, p.hitT - dt); p.inv = Math.max(0, p.inv - dt);
        p.stun = Math.max(0, p.stun - dt); p.dashT = Math.max(0, p.dashT - dt); p.dashCool -= dt;
        p.jumpT = Math.max(0, p.jumpT - dt); p.jumpCool -= dt;
        if (p.pick) { p.pick.t += dt; if (p.pick.t > 1.1) p.pick = null; }
        for (const t of p.trail) t.t += dt; p.trail = p.trail.filter(t => t.t < 0.25);
        let inp = pads[p.i];
        if (ais[p.i]) inp = ais[p.i].think(dt, p, { pl, gems, rocks, CX, CY, RX, RY });
        if (ended || p.stun > 0) inp = { x: 0, y: 0, pa: false, pb: false };
        p.vx += inp.x * ACC * dt; p.vy += inp.y * ACC * dt;
        if (inp.pa && p.dashCool <= 0 && p.jumpT <= 0) {
          let dx = inp.x, dy = inp.y; if (!dx && !dy) { dx = Math.cos(p.a); dy = Math.sin(p.a); }
          const m = Math.hypot(dx, dy); dx /= m; dy /= m;
          p.vx = dx * DASH_V; p.vy = dy * DASH_V; p.dashT = 0.3; p.dashCool = DASH_COOL; Audio2.sfx('dash');
          for (let i = 0; i < 8; i++) P.add({ kind: 'smoke', x: p.x - dx * 30 + rand(-12, 12), y: p.y - dy * 30 + rand(-12, 12), vx: -dx * rand(60, 200), vy: -dy * rand(60, 200), size: rand(14, 24), grow: 40, life: 0.5, col: '#9a8468', alpha: 0.5 });
        }
        if (inp.pb && p.jumpCool <= 0 && p.jumpT <= 0) { p.jumpT = JUMP_LEN; p.jumpCool = JUMP_COOL; Audio2.sfx('jump'); }
        const lim = p.dashT > 0 ? DASH_V : MAXV * (p.jumpT > 0 ? 1.1 : 1), sp = Math.hypot(p.vx, p.vy);
        if (sp > lim) { p.vx *= lim / sp; p.vy *= lim / sp; }
        if (!inp.x && !inp.y) { const f = Math.exp(-5 * dt); p.vx *= f; p.vy *= f; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        // だ円の かべ
        const ex = (p.x - CX) / (RX - PR), ey = (p.y - CY) / (RY - PR), e = Math.hypot(ex, ey);
        if (e > 1) {
          p.x = CX + ex / e * (RX - PR); p.y = CY + ey / e * (RY - PR);
          const nx = ex / (RX - PR), ny = ey / (RY - PR), nm = Math.hypot(nx, ny), ux = nx / nm, uy = ny / nm, vn = p.vx * ux + p.vy * uy;
          if (vn > 0) { p.vx -= vn * ux * 1.4; p.vy -= vn * uy * 1.4; }
        }
        if (p.stun > 0) p.spin += dt * 14;
        else if (Math.hypot(p.vx, p.vy) > 40) p.a += clamp(angDiff(p.a, Math.atan2(p.vy, p.vx)), -12 * dt, 12 * dt);
        p.walk += Math.hypot(p.vx, p.vy) * dt * 0.03;
        if (p.dashT > 0) p.trail.push({ x: p.x, y: p.y, a: p.a, t: 0 });
        if (p.jumpT > 0 && p.jumpT < dt * 1.5) { Audio2.sfx('land'); P.add({ kind: 'ring', x: p.x, y: p.y, size: 30, grow: 160, life: 0.25, col: '#e8d8b8', lw: 6 }); }
        // 宝石を ひろう(ジャンプ中は ひろえない)
        if (p.jumpT <= 0 && p.stun <= 0 && !ended) for (const gm of gems) {
          if (gm.got || gm.wait > 0 || gm.fly > 0) continue;
          if (dist(p.x, p.y, gm.x, gm.y) < PR + (gm.k === 4 ? 46 : 30)) {
            gm.got = true; const v = gm.k === 4 ? 5 : 1; p.gems += v;
            p.pick = { s: '+' + v, t: 0, col: gm.k === 4 ? '#ffcc33' : GEM_COL[gm.k] };
            Audio2.sfx(gm.k === 4 ? 'pickup' : 'clink');
            const c = gm.k === 4 ? '#ffd24a' : GEM_COL[gm.k];
            for (let k = 0; k < (gm.k === 4 ? 26 : 9); k++) { const a = rand(0, TAU), s = rand(80, 320); P.add({ kind: 'spark', x: gm.x, y: gm.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: 3, life: rand(0.25, 0.5), col: c }); }
            P.add({ kind: 'glow', x: gm.x, y: gm.y, size: gm.k === 4 ? 130 : 60, life: 0.3, col: c });
          }
        }
      }
      for (const gm of gems) { gm.t += dt; if (gm.wait > 0) gm.wait -= dt; if (gm.fly > 0) gm.fly = Math.max(0, gm.fly - dt); }
      gems = gems.filter(gm => !gm.got);
      // ぶつかる(ダッシュで 当てると 宝石を こぼす)
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = pl[i], b = pl[j];
        if (a.jumpT > 0 || b.jumpT > 0) continue;
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= PR * 2 || d < 0.01) continue;
        const nx = dx / d, ny = dy / d, pen = PR * 2 - d;
        a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2;
        const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (vn > 0) { a.vx -= vn * nx * 0.9; a.vy -= vn * ny * 0.9; b.vx += vn * nx * 0.9; b.vy += vn * ny * 0.9; }
        for (const [s, t, sg] of [[a, b, 1], [b, a, -1]]) {
          if (s.dashT > 0 && t.stun <= 0 && t.inv <= 0 && !ended) {
            t.stun = 0.9; t.hitT = 0.2; t.inv = 1.4; t.vx += nx * sg * 650; t.vy += ny * sg * 650; s.dashT = 0;
            Audio2.sfx('bump'); FX.shake(10, 0.25);
            P.add({ kind: 'ring', x: t.x, y: t.y, size: 30, grow: 380, life: 0.35, col: '#fff2c0', lw: 10 });
            scatter(t, Math.max(1, Math.ceil(t.gems * 0.3)));
          }
        }
      }
      // 時間切れ
      if (!ended && roundT >= TIME && roundOver === null) {
        const sc = pl.map(p => p.gems), best = Math.max(...sc), win = sc.filter(s => s === best).length > 1 ? -1 : sc.indexOf(best);
        tally = { t: 0, sc, win }; roundOver = win; Audio2.sfx('whistle');
      }
      if (tally) tally.t += dt;
    }

    // ---- 描画 ----
    function drawBg(g) {
      if (IMG.cave_floor) g.drawImage(IMG.cave_floor, 0, 0, W, H); else { g.fillStyle = '#2a2018'; g.fillRect(0, 0, W, H); }
      // 水晶の ゆらめく光
      const t = performance.now() / 1000;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const [x, y, c, ph] of [[340, 290, '#8a7aff', 0], [1470, 160, '#7ab8ff', 1], [300, 820, '#9a8aff', 2], [1610, 860, '#b08aff', 3], [1150, 140, '#7ac8ff', 4], [750, 1040, '#8aa0ff', 5]]) {
        g.globalAlpha = 0.18 + 0.1 * Math.sin(t * 1.3 + ph); g.drawImage(glowSprite(c), x - 170, y - 170, 340, 340);
      }
      g.restore();
      for (const m of motes) { g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 2 + m.ph); g.fillStyle = '#ffe2b0'; g.fillRect(m.x, m.y, m.s, m.s); }
      g.globalAlpha = 1;
    }
    function drawGem(g, gm) {
      const im = IMG[gm.k === 4 ? 'chest' : GEM[gm.k]]; if (!im) return;
      let x = gm.x, y = gm.y, h = 0;
      if (gm.fly > 0) { const u = 1 - gm.fly / 0.5; x = lerp(gm.sx, gm.x, u); y = lerp(gm.sy, gm.y, u); h = Math.sin(u * Math.PI) * 90; }
      const app = gm.k === 4 ? easeOutBack(Math.min(1, gm.t * 2)) : Math.min(1, gm.t * 4);
      const s = (gm.k === 4 ? 116 : 66) * app, bob = Math.sin(gm.t * 3 + gm.x) * 4 + h;
      const blink = gm.wait > 0 && gm.fly <= 0 && Math.floor(gm.wait * 14) % 2 === 0;
      g.save(); g.globalAlpha = 0.4; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, y + s * 0.38, s * 0.42, s * 0.13, 0, 0, TAU); g.fill(); g.restore();
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45 + 0.2 * Math.sin(gm.t * 5); const c = gm.k === 4 ? '#ffd24a' : GEM_COL[gm.k];
      g.drawImage(glowSprite(c), x - s, y - s - bob, s * 2, s * 2); g.restore();
      if (!blink) g.drawImage(im, x - s / 2, y - s / 2 - bob, s, s * im.height / im.width);
      // きらっ
      const tw = (gm.t * 0.7 + gm.x * 0.01) % 1.6;
      if (tw < 0.25) { const k = Math.sin(tw / 0.25 * Math.PI); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; g.drawImage(glowSprite('#ffffff'), x + s * 0.18 - 14, y - s * 0.25 - bob - 14, 28, 28); g.restore(); }
    }
    function drawRock(g, r) {
      const u = Math.min(1, r.t / r.len);
      if (!r.hit) {
        // 落ちてくる場所の かげ
        g.save(); g.globalAlpha = 0.25 + 0.45 * u; g.fillStyle = '#000';
        g.beginPath(); g.ellipse(r.x, r.y, r.r * (0.4 + 0.6 * u), r.r * 0.55 * (0.4 + 0.6 * u), 0, 0, TAU); g.fill(); g.restore();
        g.save(); g.globalAlpha = 0.5 + 0.5 * Math.sin(r.t * 22); g.strokeStyle = '#ff5040'; g.lineWidth = 4; g.setLineDash([12, 8]);
        g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * 0.55, 0, 0, TAU); g.stroke(); g.restore();
        if (u > 0.55) { const im = IMG.rock, k = (u - 0.55) / 0.45, s = r.r * 1.9 * (1.6 - 0.6 * k), y = r.y - 700 * (1 - k) * (1 - k); if (im) { g.save(); g.translate(r.x, y - r.r * 0.3); g.rotate(r.rot + k); g.drawImage(im, -s / 2, -s / 2, s, s); g.restore(); } }
      } else {
        const k = (r.t - r.len) / 0.35, im = IMG.rock, s = r.r * 1.9;
        if (im) { g.save(); g.globalAlpha = 1 - k; g.translate(r.x, r.y - r.r * 0.3); g.rotate(r.rot + 1); g.drawImage(im, -s / 2, -s / 2, s, s); g.restore(); }
      }
    }
    function drawPlayer(g, p) {
      const im = IMG[MINER[p.i]]; if (!im) return;
      const jh = p.jumpT > 0 ? Math.sin((1 - p.jumpT / JUMP_LEN) * Math.PI) * 70 : 0;
      const s = 140 * (1 + jh / 400);
      for (const t of p.trail) { g.save(); g.globalAlpha = 0.3 * (1 - t.t / 0.25); g.translate(t.x, t.y); g.rotate(t.a + Math.PI / 2); g.drawImage(tinted(im, P_COL_LIGHT[p.i]), -s / 2, -s / 2, s, s); g.restore(); }
      g.save(); g.globalAlpha = 0.45 * (1 - jh / 140); g.fillStyle = '#000'; g.beginPath(); g.ellipse(p.x + 4, p.y + 10, 44 - jh * 0.15, 32 - jh * 0.1, 0, 0, TAU); g.fill(); g.restore();
      // ヘルメットの ライトの 光
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.22; g.translate(p.x, p.y - jh); g.rotate(p.a);
      const gr = g.createRadialGradient(40, 0, 0, 120, 0, 150); gr.addColorStop(0, 'rgba(255,240,190,0.9)'); gr.addColorStop(1, 'rgba(255,240,190,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(30, 0); g.arc(30, 0, 220, -0.42, 0.42); g.closePath(); g.fill(); g.restore();
      g.save(); g.translate(p.x, p.y - jh); g.rotate(p.a + Math.PI / 2 + (p.stun > 0 ? Math.sin(p.spin) * 0.7 : Math.sin(p.walk) * 0.06));
      if (p.inv > 0 && p.stun <= 0 && Math.floor(p.inv * 12) % 2 === 0) g.globalAlpha = 0.5;
      g.drawImage(im, -s / 2, -s / 2, s, s);
      if (p.hitT > 0) { g.globalAlpha = p.hitT / 0.25; g.drawImage(tinted(im, '#fff'), -s / 2, -s / 2, s, s); }
      g.restore();
      if (p.stun > 0) for (let k = 0; k < 3; k++) { const a = performance.now() / 160 + k * TAU / 3; text(g, '★', p.x + Math.cos(a) * 38, p.y - 60 + Math.sin(a) * 12, { size: 26, col: '#ffe066', shadow: false }); }
      // 色リング と 持っている数
      g.save(); g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(p.x, p.y, PR + 14, 0, TAU); g.stroke();
      g.strokeStyle = P_COL[p.i]; g.beginPath(); g.arc(p.x, p.y, PR + 14, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - p.dashCool / DASH_COOL, 0, 1)); g.stroke(); g.restore();
      roundRect(g, p.x - 34, p.y + PR + 12, 68, 34, 17); g.fillStyle = 'rgba(10,8,6,0.75)'; g.fill(); g.lineWidth = 2; g.strokeStyle = P_COL[p.i]; g.stroke();
      text(g, '' + p.gems, p.x, p.y + PR + 30, { size: 26, en: true, col: '#fff', shadow: false });
      if (p.pick) text(g, p.pick.s, p.x, p.y - 80 - p.pick.t * 40 - jh, { size: 40, en: true, col: '#fff', stroke: 7, strokeCol: p.pick.col, alpha: 1 - p.pick.t / 1.1 });
    }
    function draw(g) {
      drawBg(g);
      P.draw(g, 0);
      const list = [];
      for (const gm of gems) list.push([gm.y, () => drawGem(g, gm)]);
      for (const p of pl) list.push([p.y, () => drawPlayer(g, p)]);
      for (const r of rocks) list.push([r.hit ? r.y : 9999, () => drawRock(g, r)]);
      list.sort((a, b) => a[0] - b[0]).forEach(d => d[1]());
      P.draw(g, 1);
      for (const p of pl) playerTag(g, p.i, p.x, p.y - PR - 34, game.match);
      // 落石ラッシュ / 宝箱の しらせ
      if (game.rushT !== undefined && game.rushT < 2.2) text(g, '落石ラッシュ!', W / 2, 230, { size: 70 * (1 + 0.08 * Math.sin(game.rushT * 14)), col: '#ffd070', stroke: 10, strokeCol: '#4a1a00', alpha: Math.min(1, (2.2 - game.rushT) * 2) });
      if (game.chestMsg !== undefined && game.chestMsg < 1.8 && !tally) text(g, '宝箱が 出た!', W / 2, 300, { size: 56, col: '#ffe9a0', stroke: 9, strokeCol: '#5a3400', alpha: Math.min(1, (1.8 - game.chestMsg) * 2) });
      drawHud(g);
      if (tally) drawTally(g);
      const rem = TIME - roundT;
      if (rem <= 10 && rem > 0 && !tally) { const k = rem % 1; text(g, Math.ceil(rem) + '', W / 2, H / 2, { size: 220 * (1 + k * 0.25), en: true, col: '#fff', stroke: 14, strokeCol: '#3a2000', alpha: 0.3 + 0.4 * k }); }
    }
    function drawHud(g) {
      const M = game.match;
      const gr = g.createLinearGradient(0, 0, 0, 120); gr.addColorStop(0, 'rgba(8,6,4,0.95)'); gr.addColorStop(1, 'rgba(8,6,4,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 120);
      const rem = Math.max(0, TIME - roundT);
      text(g, Math.ceil(rem) + '', W / 2, 44, { size: 50, en: true, col: rem <= 10 ? '#ff6050' : '#fff' });
      const slots = N === 2 ? [40, W - 440] : N === 3 ? [40, 560, W - 440] : [30, 450, W - 860, W - 440];
      for (let p = 0; p < N; p++) {
        const x = slots[p], im = IMG[MINER[p]];
        if (im) g.drawImage(im, x, 6, 76, 76);
        text(g, pname(opt, p), x + 86, 28, { size: 30, en: true, col: P_COL[p], align: 'left', maxW: 110 });
        const gi = IMG[GEM[p]]; if (gi) g.drawImage(gi, x + 86, 48, 34, 34);
        text(g, '' + pl[p].gems, x + 126, 66, { size: 38, en: true, col: '#fff', align: 'left' });
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => x + 230 + i * 28, 30, 10, 5);
      }
    }
    function drawTally(g) {
      const k = Math.min(1, tally.t * 1.6, Math.max(0, (3.1 - tally.t) * 2.5)); if (k <= 0) return;
      g.save(); g.globalAlpha = k;
      g.fillStyle = 'rgba(8,6,4,0.6)'; g.fillRect(0, 0, W, H);
      const bw = 1100, x0 = (W - bw) / 2, rowH = 110, y0 = H / 2 - (N * rowH) / 2 + 40;
      text(g, 'しゅうけい', W / 2, y0 - 90, { size: 70, col: '#ffe9a0', stroke: 10, strokeCol: '#3a2000' });
      const maxS = Math.max(1, ...tally.sc);
      for (let p = 0; p < N; p++) {
        const y = y0 + p * rowH, grow = clamp((tally.t - 0.3) / 1.2, 0, 1), w = (bw - 260) * (tally.sc[p] / maxS) * easeOutCubic(grow);
        const im = IMG[MINER[p]]; if (im) g.drawImage(im, x0, y - 45, 90, 90);
        roundRect(g, x0 + 110, y - 30, bw - 260, 60, 30); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fill();
        if (w > 2) { roundRect(g, x0 + 110, y - 30, Math.max(60, w), 60, 30); const gg = g.createLinearGradient(0, y - 30, 0, y + 30); gg.addColorStop(0, '#fff'); gg.addColorStop(0.25, P_COL[p]); gg.addColorStop(1, '#222'); g.fillStyle = gg; g.fill(); }
        text(g, Math.round(tally.sc[p] * easeOutCubic(grow)) + 'こ', x0 + bw - 70, y, { size: 52, en: true, col: tally.win === p && grow >= 1 ? '#ffe066' : '#fff' });
        if (tally.win === p && grow >= 1) text(g, '👑', x0 + 45, y - 62, { size: 46, shadow: false });
      }
      g.restore();
    }
    game.dbg = () => ({ pl, gems, rocks, roundT });
    game.resetRound(0);
    return game;
  }

  // ===== COM: 近くて 値うちの ある 宝石を ねらう。落石は よける =====
  class GemAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false }; this.reset(); }
    reset() { this.re = 0; this.tgt = null; this.wob = rand(0, TAU); }
    think(dt, me, K) {
      const o = this.o; o.pa = false; o.pb = false;
      this.re -= dt; this.wob += dt;
      // 落石の かげの中なら にげる / まにあわなければ ジャンプ
      for (const r of K.rocks) if (!r.hit && dist(me.x, me.y, r.x, r.y) < r.r + 50) {
        const left = r.len - r.t;
        if (left < 0.3 && me.jumpCool <= 0) { o.pb = true; }
        const a = Math.atan2(me.y - r.y, me.x - r.x); o.x = Math.cos(a); o.y = Math.sin(a); return o;
      }
      if (this.re <= 0 || !this.tgt || this.tgt.got) {
        this.re = rand(0.3, 0.7);
        let best = -1e9; this.tgt = null;
        for (const gm of K.gems) {
          const v = gm.k === 4 ? 5 : 1, d = dist(me.x, me.y, gm.x, gm.y);
          let near = 0; for (const f of K.pl) if (f !== me && dist(f.x, f.y, gm.x, gm.y) < d * 0.7) near++;
          const sc = v * 400 / (d + 120) - near * 0.6 + rand(0, 0.3);
          if (sc > best) { best = sc; this.tgt = gm; }
        }
      }
      let tx = K.CX, ty = K.CY;
      if (this.tgt) { tx = this.tgt.x; ty = this.tgt.y; }
      // 宝石を たくさん 持っている相手が 近ければ 体あたり
      for (const f of K.pl) if (f !== me && f.gems >= 3 && f.stun <= 0 && f.inv <= 0 && f.jumpT <= 0) {
        const d = dist(f.x, f.y, me.x, me.y);
        if (d < 260 && me.dashCool <= 0 && Math.random() < dt * (this.strong ? 7 : 3)) { const a = Math.atan2(f.y - me.y, f.x - me.x); o.x = Math.cos(a); o.y = Math.sin(a); o.pa = true; return o; }
        // ダッシュで 来られたら ジャンプで よける
        if (f.dashT > 0 && d < 200 && me.jumpCool <= 0 && Math.random() < (this.strong ? 0.6 : 0.25)) o.pb = true;
      }
      const dx = tx - me.x, dy = ty - me.y, d = Math.hypot(dx, dy) || 1;
      o.x = dx / d + Math.cos(this.wob * 2.3) * 0.15; o.y = dy / d + Math.sin(this.wob * 1.9) * 0.15;
      if (d > 420 && me.dashCool <= 0 && Math.random() < dt * 1.5) o.pa = true;
      return o;
    }
  }
  return {
    create, name: 'ジュエル・ラッシュ', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 2 },
      { key: 'time', label: '1ラウンドの時間', num: [20, 180, 10], unit: '秒', def: 60 },
      { key: 'amount', label: '宝石の 出る量', opts: [[0, 'すくない'], [1, 'ふつう'], [2, 'たくさん']], def: 1 },
      { key: 'rocks', label: '落石', opts: [[0, 'なし'], [1, 'ふつう'], [2, 'たくさん']], def: 1 },
    ],
  };
})();
