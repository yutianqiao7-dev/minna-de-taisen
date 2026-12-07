// ===== ゲーム10: スカイ・パネル (のった床が くずれていく。空に 最後まで のこった人の勝ち) =====
'use strict';
GAMES.tiles = (() => {
  const HR = 58, HW = Math.sqrt(3) * HR, ROWH = HR * 1.5;     // 六角形(とがった方が 上下)
  const CX = W / 2, CY = 600;
  const PR = 32, ACC = 2300, MAXV = 380, JUMP_LEN = 0.55, JUMP_H = 90, POUND_COOL = 4;
  const SLIME = ['slime_red', 'slime_blue', 'slime_green', 'slime_yellow'];
  const START = { 2: [[-0.55, 0], [0.55, 0]], 3: [[-0.55, -0.3], [0.55, -0.3], [0, 0.55]], 4: [[-0.55, -0.45], [0.55, 0.45], [-0.55, 0.45], [0.55, -0.45]] };

  function create(opt) {
    const P = new Particles();
    const N = opt.n;
    const RL = opt.rules || {}, WINS = RL.rounds || 3, LIVES = RL.lives || 1, CT = [0, 2.2, 1.6, 1.1][RL.crumble || 2], SIZE = RL.size || 2;
    const RX = [0, 640, 800, 900][SIZE], RY = [0, 340, 410, 440][SIZE];
    const ais = opt.com.map(c => c ? comLevel(new TileAI(), RL.com) : null);
    let tiles, grid, pl, roundT, roundOver, endT, autoT, cloudT = 0;

    const game = {
      title: 'スカイ・パネル', sub: 'のった床は くずれる! 最後まで 空に のこれ', rounds: WINS, bgm: 'tiles',
      rule: `のったパネルは すぐ くずれるよ。止まらずに うごこう。最後まで のこった人がラウンドの勝ち。先に${WINS}ラウンド取った人の優勝` + (LIVES > 1 ? `  残機${LIVES}` : ''),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'いどう'], [K.a, 'ジャンプ(あなを とびこえる)'], [K.b, 'ドスン!(近くの相手を ふっとばす)'], ['こつ', 'ドスンで 相手を あなへ おとそう']];
      },
      portrait(g, p, x, y) { const im = IMG[SLIME[p]]; if (im) g.drawImage(im, x - 64, y - 30, 128, 75); drawEyes(g, x, y - 2, 30, 1, 0, 0); },
      resetRound() {
        tiles = []; grid = new Map();
        for (let r = -8; r <= 8; r++) for (let c = -10; c <= 10; c++) {
          const x = CX + (c + (r & 1 ? 0.5 : 0)) * HW, y = CY + r * ROWH;
          if (((x - CX) / RX) ** 2 + ((y - CY) / RY) ** 2 > 1) continue;
          const t = { r, c, x, y, st: 0, t: 0, fall: 0, vy: 0, rot: 0, shake: 0, id: tiles.length };
          tiles.push(t); grid.set(r * 100 + c, t);
        }
        pl = Array.from({ length: N }, (_, i) => {
          const [u, v] = START[N][i], x = CX + u * RX, y = CY + v * RY;
          return { i, x, y, vx: 0, vy: 0, face: u < 0 ? 1 : -1, lx: u < 0 ? 1 : -1, ly: 0, alive: true, fallT: 0, lives: LIVES, respawnT: 0, ghost: 0,
            jumpT: 0, jumpLen: JUMP_LEN, pound: false, knockT: 0, poundCool: 0, hop: 0, sq: 1, blink: 0, hitT: 0, dropT: 0 };
        });
        for (const p of pl) { const t = tileAt(p.x, p.y); if (t) { p.x = t.x; p.y = t.y; } }
        roundT = 0; roundOver = null; endT = 0; autoT = 0;
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); cloudT += dt; for (const p of pl) idleAnim(p, dt); },
      updateIntro(dt) { P.update(dt); cloudT += dt; for (const p of pl) idleAnim(p, dt); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };
    function idleAnim(p, dt) { p.hop += dt * 3; p.blink -= dt; if (p.blink < -2.5 - Math.random() * 2) p.blink = 0.12; }

    // ---- パネル ----
    function tileAt(x, y) {
      const r0 = Math.round((y - CY) / ROWH);
      let best = null, bd = 1e9;
      for (let r = r0 - 1; r <= r0 + 1; r++) {
        const c0 = Math.round((x - CX) / HW - (r & 1 ? 0.5 : 0));
        for (let c = c0 - 1; c <= c0 + 1; c++) { const t = grid.get(r * 100 + c); if (!t) continue; const d = dist(x, y, t.x, t.y); if (d < bd) { bd = d; best = t; } }
      }
      return best && bd < HR * 1.02 ? best : null;
    }
    const solidAt = (x, y) => { const t = tileAt(x, y); return t && t.st < 3 ? t : null; };
    game.solidAt = solidAt;
    function touch(t, fast) {
      if (!t || t.st >= 3) return;
      if (t.st === 0) { t.st = 1; t.t = 0; }
      if (fast) t.t = Math.max(t.t, CT * 0.72);
    }
    function dropTile(t) {
      t.st = 3; t.fall = 0.0001; t.vy = rand(-40, 40); t.rot = 0; t.vr = rand(-1.2, 1.2);
      if (Math.random() < 0.35) Audio2.sfx('crumble', 0.3);
      const im = IMG.hex2;
      if (im) for (let k = 0; k < 4; k++) P.add({ kind: 'debris', x: t.x + rand(-30, 30), y: t.y + rand(-30, 30), vx: rand(-80, 80), vy: rand(-40, 60), g: 600, vr: rand(-6, 6), size: rand(14, 26), life: rand(0.6, 1), img: im, sx: rand(40, 220), sy: rand(40, 220), sw: 50, sh: 50, layer: 0 });
      P.add({ kind: 'smoke', x: t.x, y: t.y, vx: rand(-20, 20), vy: rand(-20, 20), size: 40, grow: 60, life: 0.7, col: '#e8e0d0', alpha: 0.5, layer: 0 });
    }

    function step(dt, ended) {
      if (!ended) roundT += dt;
      cloudT += dt;
      P.update(dt);
      // パネルが くずれていく
      for (const t of tiles) {
        if (t.st >= 1 && t.st < 3) {
          t.t += dt;
          const k = t.t / CT; t.st = k < 0.4 ? 1 : 2;
          if (k >= 1) dropTile(t);
        } else if (t.st === 3) { t.fall += dt; t.vy += 1400 * dt; t.y += t.vy * dt; t.rot += t.vr * dt; }
      }
      // 30秒を すぎたら 外がわから 自然に くずれる
      if (!ended && roundT > 30) {
        autoT -= dt;
        if (autoT <= 0) {
          autoT = Math.max(0.12, 0.6 - (roundT - 30) * 0.01);
          let far = null, fd = -1;
          for (let k = 0; k < 8; k++) { const t = pick(tiles); if (t.st !== 0) continue; const d = ((t.x - CX) / RX) ** 2 + ((t.y - CY) / RY) ** 2 + rand(0, 0.15); if (d > fd) { fd = d; far = t; } }
          if (far) touch(far);
        }
      }
      for (const p of pl) {
        idleAnim(p, dt);
        p.hitT = Math.max(0, p.hitT - dt); p.knockT = Math.max(0, p.knockT - dt); p.ghost = Math.max(0, p.ghost - dt); p.poundCool -= dt; p.dropT = Math.max(0, p.dropT - dt);
        if (!p.alive) {
          if (p.fallT > 0) { p.fallT += dt; p.vy += 900 * dt; p.y += p.vy * dt * 0.3; p.x += p.vx * dt * 0.3; }
          if (p.respawnT > 0 && !ended) { p.respawnT -= dt; if (p.respawnT <= 0) respawn(p); }
          continue;
        }
        let inp = pads[p.i];
        if (ais[p.i]) inp = ais[p.i].think(dt, p, { pl, game, tiles, CT });
        if (ended) inp = { x: 0, y: 0, pa: false, pb: false };
        const air = p.jumpT > 0;
        // スティックの 向きへ すばやく 向きを かえる(空中と ふっとび中は ききにくい)
        const m = Math.min(1, Math.hypot(inp.x, inp.y)), ia = Math.atan2(inp.y, inp.x);
        const wx = m > 0.1 ? Math.cos(ia) * m * MAXV : 0, wy = m > 0.1 ? Math.sin(ia) * m * MAXV : 0;
        const resp = p.knockT > 0 ? 1.2 : air ? 3 : 9;
        if (!(air && m < 0.1) && !(p.knockT > 0 && m < 0.1)) { p.vx += (wx - p.vx) * Math.min(1, dt * resp); p.vy += (wy - p.vy) * Math.min(1, dt * resp); }
        if (p.knockT > 0) { const f = Math.exp(-2.5 * dt); p.vx *= f; p.vy *= f; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (Math.abs(inp.x) > 0.2) p.face = Math.sign(inp.x);
        if (Math.hypot(inp.x, inp.y) > 0.2) { p.lx = inp.x; p.ly = inp.y; }
        p.sq = lerp(p.sq, 1, Math.min(1, dt * 10));
        // ジャンプ
        if (inp.pa && !air && !ended) { p.jumpT = JUMP_LEN; p.jumpLen = JUMP_LEN; p.pound = false; Audio2.sfx('jump'); p.sq = 0.7; }
        // ドスン
        if (inp.pb && p.poundCool <= 0 && !ended) {
          p.poundCool = POUND_COOL; p.pound = true;
          if (!air) { p.jumpT = 0.32; p.jumpLen = 0.32; } else p.jumpT = Math.min(p.jumpT, 0.12);
          Audio2.sfx('charge', 0.05);
        }
        if (air) {
          p.jumpT -= dt;
          if (p.jumpT <= 0) {
            p.jumpT = 0; p.sq = 1.35;
            if (p.pound) poundAt(p); else Audio2.sfx('land', 0.05);
            p.pound = false;
          }
        }
        // 足もと
        if (p.jumpT <= 0 && p.dropT <= 0) {
          const t = solidAt(p.x, p.y);
          if (!t) { startFall(p); continue; }
          touch(t);
        }
      }
      // ぶつかり(おしあい)
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = pl[i], b = pl[j];
        if (!a.alive || !b.alive || a.ghost > 0 || b.ghost > 0) continue;
        if ((a.jumpT > 0) !== (b.jumpT > 0)) continue;
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= PR * 2 || d < 0.01) continue;
        const nx = dx / d, ny = dy / d, pen = PR * 2 - d;
        a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2;
        const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (vn > 0) { const im = vn * 1.25; a.vx -= im * nx; a.vy -= im * ny; b.vx += im * nx; b.vy += im * ny; a.sq = b.sq = 0.75; if (vn > 250) a.knockT = b.knockT = 0.18; if (vn > 150) { Audio2.sfx('boing', 0.05); P.add({ kind: 'ring', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: 10, grow: 200, life: 0.25, col: '#fff', lw: 6 }); } }
      }
      if (roundOver === null && !ended) {
        const live = pl.filter(p => p.alive || p.respawnT > 0);
        if (live.length <= 1) { endT += dt; if (endT > 1.5) roundOver = live.length ? live[0].i : -1; }
      }
    }
    function poundAt(p) {
      Audio2.sfx('bigboom', 0.05); FX.shake(10, 0.3);
      P.add({ kind: 'ring', x: p.x, y: p.y, size: 60, grow: 620, life: 0.4, col: '#fff6e0', lw: 14 });
      for (let k = 0; k < 14; k++) { const a = rand(0, TAU), v = rand(150, 420); P.add({ kind: 'smoke', x: p.x + Math.cos(a) * 40, y: p.y + Math.sin(a) * 30, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, drag: 0.08, size: rand(20, 34), grow: 40, life: rand(0.5, 0.8), col: '#f0e8d8', alpha: 0.7 }); }
      // 近くの 相手を ふっとばして、その 足もとの パネルを こわす
      for (const o of pl) if (o !== p && o.alive && o.jumpT <= 0 && o.ghost <= 0) {
        const d = dist(o.x, o.y, p.x, p.y);
        if (d < 210) {
          const a = Math.atan2(o.y - p.y, o.x - p.x), f = (1 - d / 210) * 420 + 200;
          o.vx += Math.cos(a) * f; o.vy += Math.sin(a) * f; o.hitT = 0.25; o.sq = 0.6; o.knockT = 0.3;
          const t = tileAt(o.x, o.y); if (t) touch(t, true);
        }
      }
    }
    function startFall(p) {
      p.alive = false; p.fallT = 0.0001; p.lives--; p.respawnT = p.lives > 0 ? 2.4 : 0;
      Audio2.sfx('fall', 0.05);
    }
    function respawn(p) {
      let best = null, bs = -1e9;
      for (let k = 0; k < 40; k++) {
        const t = pick(tiles); if (t.st !== 0) continue;
        let n = 0; for (const u of tiles) if (u.st === 0 && dist(u.x, u.y, t.x, t.y) < HW * 2.2) n++;
        const foe = Math.min(1e9, ...pl.filter(o => o !== p && o.alive).map(o => dist(o.x, o.y, t.x, t.y)));
        const s = n * 30 + Math.min(foe, 500) * 0.3;
        if (s > bs) { bs = s; best = t; }
      }
      if (!best) best = tiles.find(t => t.st < 2);
      if (!best) return;
      Object.assign(p, { x: best.x, y: best.y, vx: 0, vy: 0, alive: true, fallT: 0, ghost: 1.6, dropT: 0.45, jumpT: 0, pound: false });
      Audio2.sfx('land');
      P.add({ kind: 'ring', x: p.x, y: p.y, size: 30, grow: 260, life: 0.4, col: P_COL_LIGHT[p.i], lw: 10 });
    }

    // ---- 描画 ----
    function drawEyes(g, x, y, s, face, lx, ly, blink) {
      for (const side of [-1, 1]) {
        const ex = x + side * s * 0.36 + face * s * 0.12, ey = y;
        const er = s * 0.2, ery = er * (blink ? 0.12 : 1.2);
        g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = s * 0.04;
        g.beginPath(); g.ellipse(ex, ey, er, ery, 0, 0, TAU); g.fill(); g.stroke();
        if (!blink) {
          const px = ex + clamp(lx, -1, 1) * er * 0.4, py = ey + clamp(ly, -1, 1) * er * 0.4;
          g.fillStyle = '#111'; g.beginPath(); g.ellipse(px, py, er * 0.52, er * 0.62, 0, 0, TAU); g.fill();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(px + er * 0.18, py - er * 0.24, er * 0.17, 0, TAU); g.fill();
        }
      }
    }
    function drawTile(g, t) {
      const im = IMG['hex' + Math.min(2, t.st === 3 ? 2 : t.st)]; if (!im) return;
      const s = HR * 2.2;
      let x = t.x, y = t.y, sc = 1, a = 1;
      if (t.st === 2 || (t.st === 1 && t.t / CT > 0.25)) { const k = t.t / CT; x += Math.sin(t.t * 70) * 3 * k; y += Math.cos(t.t * 53) * 2 * k; }
      if (t.st === 3) { sc = Math.max(0.2, 1 - t.fall * 1.1); a = Math.max(0, 1 - t.fall * 1.8); if (a <= 0) return; }
      g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(t.rot || 0); g.scale(sc, sc);
      // あつみ
      g.drawImage(tinted(im, '#5a4a30'), -s / 2, -s / 2 + 16, s, s);
      g.drawImage(tinted(im, '#2a2016'), -s / 2, -s / 2 + 24, s, s);
      g.drawImage(im, -s / 2, -s / 2, s, s);
      if (t.st === 2 && t.st < 3) { g.globalAlpha = a * (0.25 + 0.25 * Math.sin(t.t * 30)); g.drawImage(tinted(im, '#ff5030'), -s / 2, -s / 2, s, s); }
      g.restore();
    }
    function drawSlimeP(g, p) {
      const im = IMG[SLIME[p.i]]; if (!im) return;
      const air = p.jumpT > 0 ? Math.sin((1 - p.jumpT / p.jumpLen) * Math.PI) : 0;
      let h = (p.pound && p.jumpT > 0 ? 0.7 : 1) * JUMP_H * air;
      const moving = Math.hypot(p.vx, p.vy) > 40;
      const hop = !air && moving ? Math.abs(Math.sin(p.hop * 3.2)) * 10 : 0;
      let w = 104 / Math.sqrt(p.sq), hh = 62 * p.sq, alpha = 1, sc = 1;
      if (!p.alive) { const k = Math.min(1, p.fallT / 0.9); sc = 1 - k * 0.75; alpha = 1 - k; h = -p.fallT * 260; }
      if (p.alive && p.dropT > 0) h += p.dropT / 0.45 * 300;
      if (p.alive && p.ghost > 0 && Math.floor(p.ghost * 12) % 2 === 0) alpha = 0.45;
      if (alpha <= 0) return;
      // かげ
      if (p.alive) { g.save(); g.globalAlpha = 0.35 * (1 - air * 0.5); g.fillStyle = '#000'; g.beginPath(); g.ellipse(p.x, p.y + 4, 46 * (1 - air * 0.3), 15 * (1 - air * 0.3), 0, 0, TAU); g.fill(); g.restore(); }
      const y = p.y - h - hop + 8;
      g.save(); g.globalAlpha = alpha; g.translate(p.x, y); g.scale(sc, sc);
      g.drawImage(im, -w / 2, -hh, w, hh);
      if (p.hitT > 0) { g.globalAlpha = alpha * p.hitT / 0.25; g.drawImage(tinted(im, '#fff'), -w / 2, -hh, w, hh); g.globalAlpha = alpha; }
      drawEyes(g, 0, -hh * 0.55, 46, p.face, p.lx, p.ly, p.blink > 0 || !p.alive);
      g.restore();
      // ドスンの たまり具合
      if (p.alive) {
        g.save(); g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(p.x, p.y + 4, 54, 20, 0, 0, TAU); g.stroke();
        g.strokeStyle = P_COL[p.i]; g.beginPath(); g.ellipse(p.x, p.y + 4, 54, 20, 0, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - p.poundCool / POUND_COOL, 0, 1)); g.stroke(); g.restore();
      }
    }
    function draw(g) {
      // 空
      if (IMG.sky) g.drawImage(IMG.sky, 0, 0, W, H); else { g.fillStyle = '#f0a070'; g.fillRect(0, 0, W, H); }
      // ゆっくり ながれる 雲
      for (let k = 0; k < 6; k++) { const x = ((cloudT * (18 + k * 6) + k * 420) % (W + 600)) - 300, y = 260 + k * 140; g.save(); g.globalAlpha = 0.22; g.drawImage(smokeSprite('#fff4ea'), x - 260, y - 90, 520, 180); g.restore(); }
      P.draw(g, 0);
      // 落ちていく 人(パネルより 下)
      for (const p of pl) if (!p.alive) drawSlimeP(g, p);
      const order = tiles.slice().sort((a, b) => (a.st === 3) - (b.st === 3) || a.y - b.y);
      for (const t of order) if (t.st === 3) drawTile(g, t);
      for (const t of order) if (t.st !== 3) drawTile(g, t);
      const ps = pl.filter(p => p.alive).sort((a, b) => a.y - b.y);
      for (const p of ps) drawSlimeP(g, p);
      P.draw(g, 1);
      for (const p of ps) playerTag(g, p.i, p.x, p.y - 90, game.match);
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      const gr = g.createLinearGradient(0, 0, 0, 110); gr.addColorStop(0, 'rgba(30,14,30,0.85)'); gr.addColorStop(1, 'rgba(30,14,30,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 110);
      const slots = N === 2 ? [40, W - 420] : N === 3 ? [40, 680, W - 420] : [40, 500, W - 880, W - 420];
      for (let p = 0; p < N; p++) {
        const c = pl[p], x = slots[p], live = c.alive || c.respawnT > 0;
        g.globalAlpha = live ? 1 : 0.4;
        const im = IMG[SLIME[p]]; if (im) { g.drawImage(im, x, 22, 76, 45); drawEyes(g, x + 38, 46, 30, 1, 0.5, 0); }
        if (LIVES > 1 && live) { roundRect(g, x + 34, 62, 50, 28, 14); g.fillStyle = 'rgba(0,0,0,0.75)'; g.fill(); g.strokeStyle = P_COL[p]; g.lineWidth = 2; g.stroke(); text(g, '×' + Math.max(0, c.lives), x + 59, 77, { size: 22, en: true, col: '#fff', shadow: false }); }
        text(g, pname(opt, p), x + 92, 32, { size: 34, en: true, col: P_COL[p], align: 'left', maxW: 140 });
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => x + 104 + i * 34, 72, 11);
        if (!live) text(g, 'OUT', x + 270, 44, { size: 34, en: true, col: '#ff8040' });
        g.globalAlpha = 1;
      }
      const left = tiles.filter(t => t.st < 3).length;
      roundRect(g, W / 2 - 130, H - 58, 260, 46, 23); g.fillStyle = 'rgba(30,14,30,0.7)'; g.fill();
      text(g, 'のこり ' + left + 'まい', W / 2, H - 35, { size: 30, col: left < tiles.length * 0.3 ? '#ffb070' : '#fff', shadow: false });
    }
    game.dbg = () => ({ pl, tiles, roundT, ais });
    game.resetRound(0);
    return game;
  }

  // ===== COM: くずれていない パネルが 多い ところへ。あなは ジャンプで こえる =====
  class TileAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false }; this.reset(); }
    reset() { this.re = 0; this.tx = null; this.ty = 0; this.wob = rand(0, TAU); }
    think(dt, me, K) {
      const o = this.o; o.pa = false; o.pb = false; this.re -= dt; this.wob += dt;
      const G = K.game;
      if (this.re <= 0 || this.tx === null || dist(me.x, me.y, this.tx, this.ty) < 40) {
        this.re = rand(0.35, 0.7);
        let bs = -1e9;
        for (let k = 0; k < 30; k++) {
          const t = pick(K.tiles); if (t.st !== 0) continue;
          const d = dist(me.x, me.y, t.x, t.y); if (d < 70 || d > 420) continue;
          let n = 0; for (const u of K.tiles) if (u.st === 0 && dist(u.x, u.y, t.x, t.y) < 220) n++;
          // まっすぐ 行けるか
          let gaps = 0; for (let s = 0.15; s < 1; s += 0.15) if (!G.solidAt(lerp(me.x, t.x, s), lerp(me.y, t.y, s))) gaps++;
          const sc = n * 4 - d * 0.03 - gaps * 12 + rand(0, 6);
          if (sc > bs) { bs = sc; this.tx = t.x; this.ty = t.y; }
        }
        if (this.tx === null) { this.tx = me.x; this.ty = me.y; }
      }
      const dx = this.tx - me.x, dy = this.ty - me.y, d = Math.hypot(dx, dy) || 1, ga = Math.atan2(dy, dx);
      // 行きたい方へ 近くて、足もとが しっかりした 向きを えらぶ
      const safe = (x, y) => { const t = G.solidAt(x, y); return !t ? -3 : t.st === 0 ? 1 : t.st === 1 && t.t < K.CT * 0.4 ? 0.3 : -1; };
      let best = null, bs = -1e9;
      for (let k = 0; k < 16; k++) {
        const a = k * TAU / 16;
        const s0 = safe(me.x + Math.cos(a) * 42, me.y + Math.sin(a) * 42), s1 = safe(me.x + Math.cos(a) * 85, me.y + Math.sin(a) * 85), s2 = safe(me.x + Math.cos(a) * 150, me.y + Math.sin(a) * 150);
        const sc = Math.cos(angDiff(a, ga)) * 1.2 + Math.min(s0, 0) * 3 + s1 * 2 + s2 * 1.2;
        if (sc > bs) { bs = sc; best = a; }
      }
      o.x = Math.cos(best) + Math.cos(this.wob * 2) * 0.1; o.y = Math.sin(best) + Math.sin(this.wob * 1.6) * 0.1;
      if (me.jumpT <= 0) {
        // まわりに 安全な 所が なければ、あなの むこうへ ジャンプ
        const here = G.solidAt(me.x, me.y);
        const danger = bs < 0 || (here && here.st === 2 && here.t > K.CT * 0.8);
        if (danger) {
          let ja = null, js = -1e9;
          for (let k = 0; k < 16; k++) { const a = k * TAU / 16, t = G.solidAt(me.x + Math.cos(a) * 190, me.y + Math.sin(a) * 190); if (t && t.st === 0) { const sc = Math.cos(angDiff(a, ga)) + rand(0, 0.3); if (sc > js) { js = sc; ja = a; } } }
          if (ja !== null) {
            o.x = Math.cos(ja); o.y = Math.sin(ja);
            // いまの いきおいで とんだ 着地点に 床が あれば ジャンプ
            const sp = Math.hypot(me.vx, me.vy), lx = me.x + me.vx * 0.5, ly = me.y + me.vy * 0.5, lt = G.solidAt(lx, ly);
            if (sp > 200 && lt && lt.st === 0) o.pa = true;
          }
        }
        // 相手が 少し はなれた所に いれば ドスン
        if (me.poundCool <= 0) for (const f of K.pl) { const fd = f !== me && f.alive ? dist(f.x, f.y, me.x, me.y) : 0; if (fd > 60 && fd < 190 && Math.random() < dt * (this.strong ? 1.5 : 0.5)) o.pb = true; }
      }
      return o;
    }
  }
  return {
    create, name: 'スカイ・パネル', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 3 },
      { key: 'lives', label: '残機(ふっかつ できる)', num: [1, 9], unit: 'き', def: 1 },
      { key: 'crumble', label: 'くずれる速さ', opts: [[1, 'ゆっくり'], [2, 'ふつう'], [3, 'はやい']], def: 2 },
      { key: 'size', label: '床の 広さ', opts: [[1, 'せまい'], [2, 'ふつう'], [3, 'ひろい']], def: 2 },
    ],
  };
})();
