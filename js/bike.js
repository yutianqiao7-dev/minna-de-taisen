// ===== ゲーム9: ひかりのバイク (走ったあとに 光のかべが のこる。かべに ぶつかったら アウト) =====
'use strict';
GAMES.bike = (() => {
  const AX = 40, AY = 122, AW = W - 80, AH = H - AY - 30;     // 走れる はんい
  const CELL = 8, GC = Math.ceil(AW / CELL), GR = Math.ceil(AH / CELL);
  const TURN = 4.4, BOOST_K = 1.75, BOOST_LEN = 0.9, BOOST_COOL = 3.2, JUMP_LEN = 0.5, JUMP_COOL = 3.6;
  const BIKE = ['bike_red', 'bike_blue', 'bike_green', 'bike_yellow'];
  const NEON = ['#ff3b5c', '#3aa8ff', '#3dff7a', '#ffd23a'];
  const NEON_L = ['#ffc0cb', '#c4e6ff', '#c6ffd8', '#fff2b8'];
  // 出発の 位置(はんいの 割合) と 向き
  const START = {
    2: [[0.1, 0.25, 0], [0.9, 0.75, Math.PI]],
    3: [[0.1, 0.18, 0], [0.9, 0.22, Math.PI / 2], [0.55, 0.88, Math.PI]],
    4: [[0.1, 0.15, 0], [0.9, 0.85, Math.PI], [0.08, 0.82, -Math.PI / 2], [0.92, 0.18, Math.PI / 2]],
  };

  function create(opt) {
    const P = new Particles();
    const N = opt.n;
    const RL = opt.rules || {}, WINS = RL.rounds || 3, LIVES = RL.lives || 1, SPD = [0, 300, 360, 430][RL.speed || 2], JUMP_ON = RL.jump ?? 1;
    const ais = opt.com.map(c => c ? comLevel(new BikeAI(), RL.com) : null);
    let pl, own, ownT, roundT, roundOver, endT, now, trail, tl, fadeC, fl, fadeT, segs;

    const game = {
      title: 'ひかりのバイク', sub: '光のかべで 相手を とじこめろ!', rounds: WINS, bgm: 'bike',
      rule: '走ったあとに 光のかべが のこる。かべや まわりに ぶつかったら アウト。' + `最後まで のこった人が ラウンドの勝ち。先に${WINS}ラウンド取った人の優勝` + (LIVES > 1 ? `  残機${LIVES}` : ''),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'ハンドル(行きたい方へ まがる)'], [K.a, 'ブースト(いっしゅん 速くなる)'], [K.b, JUMP_ON ? 'ジャンプ(かべを とびこえる)' : '(つかわない)'], ['こつ', '相手の 前に まわりこもう']];
      },
      portrait(g, p, x, y) { const im = IMG[BIKE[p]]; if (im) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); const h = 130, w = h * im.width / im.height; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); } },
      resetRound() {
        own = new Uint8Array(GC * GR); ownT = new Float32Array(GC * GR);
        if (!trail) { trail = makeCanvas(AW, AH); tl = trail.getContext('2d'); fadeC = makeCanvas(AW, AH); fl = fadeC.getContext('2d'); for (const L of [tl, fl]) { L.lineCap = 'round'; L.lineJoin = 'round'; } }
        tl.clearRect(0, 0, AW, AH); fl.clearRect(0, 0, AW, AH); fadeT = 0; segs = Array.from({ length: N }, () => []);
        pl = Array.from({ length: N }, (_, i) => {
          const [u, v, a] = START[N][i];
          const x = AX + AW * u, y = AY + AH * v;
          return { i, x, y, a, tx: x - Math.cos(a) * 30, ty: y - Math.sin(a) * 30, alive: true, deadT: 0, lives: LIVES, respawnT: 0, ghost: 0,
            boostT: 0, boostCool: 0, jumpT: 0, jumpCool: 0, lean: 0, spd: 0 };
        });
        roundT = 0; roundOver = null; endT = 0; now = 0;
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); },
      updateIntro(dt) { P.update(dt); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };

    // ---- かべ(マス目) ----
    const cellOf = (x, y) => { const cx = Math.floor((x - AX) / CELL), cy = Math.floor((y - AY) / CELL); return cx < 0 || cy < 0 || cx >= GC || cy >= GR ? -1 : cy * GC + cx; };
    function markSeg(c, x0, y0, x1, y1) {
      const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / 3));
      for (let k = 0; k <= n; k++) {
        const x = lerp(x0, x1, k / n), y = lerp(y0, y1, k / n);
        for (const [ox, oy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const id = cellOf(x + ox, y + oy); if (id >= 0) { own[id] = c + 1; ownT[id] = now; } }
      }
      segs[c].push([x0 - AX, y0 - AY, x1 - AX, y1 - AY]);
      strokeSegs(tl, c, [segs[c][segs[c].length - 1]]);
    }
    // 光のすじを 描く(太い うすい光 → 色 → 白い しん)
    function strokeSegs(L, c, list) {
      for (const [lw, al, col] of [[18, 0.3, NEON[c]], [7, 1, NEON[c]], [2.5, 1, NEON_L[c]]]) {
        L.globalAlpha = al; L.strokeStyle = col; L.lineWidth = lw; L.beginPath();
        for (const [a, b, x, y] of list) { L.moveTo(a, b); L.lineTo(x, y); }
        L.stroke();
      }
      L.globalAlpha = 1;
    }
    function clearOwner(c) { for (let k = 0; k < own.length; k++) if (own[k] === c + 1) own[k] = 0; }
    // その場所に ぶつかるか
    function blocked(p, x, y) {
      if (x < AX + 4 || y < AY + 4 || x > AX + AW - 4 || y > AY + AH - 4) return true;
      const id = cellOf(x, y); if (id < 0) return true;
      const o = own[id]; if (!o) return false;
      if (o === p.i + 1 && now - ownT[id] < 0.35) return false;
      return true;
    }
    game.free = (x, y) => { if (x < AX + 4 || y < AY + 4 || x > AX + AW - 4 || y > AY + AH - 4) return false; const id = cellOf(x, y); return id >= 0 && !own[id]; };

    function crash(p) {
      p.alive = false; p.deadT = 0; p.lives--; p.respawnT = p.lives > 0 ? 2.4 : 0;
      // その人の かべは 点めつして 消える
      if (fadeT <= 0) fl.clearRect(0, 0, AW, AH);
      strokeSegs(fl, p.i, segs[p.i]); fadeT = 1; segs[p.i] = []; clearOwner(p.i);
      tl.clearRect(0, 0, AW, AH); for (let c = 0; c < N; c++) if (segs[c].length) strokeSegs(tl, c, segs[c]);
      Audio2.sfx('boom'); FX.shake(14, 0.35);
      P.add({ kind: 'ring', x: p.x, y: p.y, size: 20, grow: 520, life: 0.45, col: NEON[p.i], lw: 14 });
      P.add({ kind: 'glow', x: p.x, y: p.y, size: 160, life: 0.35, col: NEON[p.i] });
      for (let k = 0; k < 46; k++) { const a = rand(0, TAU), v = rand(150, 900); P.add({ kind: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.04, size: rand(2, 5), life: rand(0.4, 0.9), col: pick([NEON[p.i], NEON_L[p.i], '#ffffff']) }); }
      const im = IMG[BIKE[p.i]];
      if (im) for (let k = 0; k < 7; k++) { const a = rand(0, TAU), v = rand(150, 420); P.add({ kind: 'debris', x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.05, vr: rand(-12, 12), size: rand(16, 30), life: rand(0.6, 1), img: im, sx: rand(0, im.width - 60), sy: rand(0, im.height - 60), sw: 50, sh: 50 }); }
    }
    function respawn(p) {
      // いちばん ひろい 場所を さがす
      let best = null, bs = -1;
      for (let k = 0; k < 60; k++) {
        const x = rand(AX + 150, AX + AW - 150), y = rand(AY + 120, AY + AH - 120), a = rand(0, TAU);
        let s = 0; for (let d = 20; d < 500; d += 20) { if (!game.free(x + Math.cos(a) * d, y + Math.sin(a) * d)) break; s++; }
        let room = 0; for (let j = 0; j < 8; j++) { const b = j * TAU / 8; for (let d = 30; d < 150; d += 30) if (game.free(x + Math.cos(b) * d, y + Math.sin(b) * d)) room++; }
        const sc = s * 2 + room - (pl.some(o => o !== p && o.alive && dist(o.x, o.y, x, y) < 250) ? 40 : 0);
        if (sc > bs) { bs = sc; best = [x, y, a]; }
      }
      Object.assign(p, { x: best[0], y: best[1], a: best[2], alive: true, deadT: 0, ghost: 1.6, boostT: 0, jumpT: 0, boostCool: 0.5, jumpCool: 0.5 });
      p.tx = p.x - Math.cos(p.a) * 30; p.ty = p.y - Math.sin(p.a) * 30;
      Audio2.sfx('land');
      P.add({ kind: 'ring', x: p.x, y: p.y, size: 30, grow: 300, life: 0.4, col: NEON[p.i], lw: 10 });
    }

    function step(dt, ended) {
      now += dt; if (!ended) roundT += dt;
      P.update(dt);
      if (fadeT > 0) fadeT = Math.max(0, fadeT - dt * 1.2);
      const speedUp = 1 + Math.min(0.35, Math.max(0, roundT - 25) * 0.008);
      for (const p of pl) {
        if (!p.alive) { p.deadT += dt; if (p.respawnT > 0 && !ended) { p.respawnT -= dt; if (p.respawnT <= 0) respawn(p); } continue; }
        p.boostT = Math.max(0, p.boostT - dt); p.boostCool -= dt; p.jumpCool -= dt; p.ghost = Math.max(0, p.ghost - dt);
        const wasJump = p.jumpT > 0; p.jumpT = Math.max(0, p.jumpT - dt);
        if (wasJump && p.jumpT <= 0) { Audio2.sfx('land'); P.add({ kind: 'ring', x: p.x, y: p.y, size: 20, grow: 200, life: 0.25, col: NEON_L[p.i], lw: 6 }); p.tx = p.x - Math.cos(p.a) * 30; p.ty = p.y - Math.sin(p.a) * 30; }
        let inp = pads[p.i];
        if (ais[p.i]) inp = ais[p.i].think(dt, p, { pl, game, JUMP_ON, SPD });
        if (ended) inp = { x: 0, y: 0, pa: false, pb: false };
        // ハンドル: スティックの 向きへ まがる
        let turn = 0;
        if (Math.hypot(inp.x, inp.y) > 0.3) turn = clamp(angDiff(p.a, Math.atan2(inp.y, inp.x)) * 6, -1, 1);
        p.a += turn * TURN * dt; p.lean = lerp(p.lean, turn, Math.min(1, dt * 10));
        if (inp.pa && p.boostCool <= 0 && !ended) { p.boostT = BOOST_LEN; p.boostCool = BOOST_COOL; Audio2.sfx('nitro'); }
        if (inp.pb && JUMP_ON && p.jumpCool <= 0 && p.jumpT <= 0 && !ended) { p.jumpT = JUMP_LEN; p.jumpCool = JUMP_COOL; Audio2.sfx('jump'); }
        p.spd = (ended ? 0 : SPD * speedUp * (p.boostT > 0 ? BOOST_K : 1));
        const nx = p.x + Math.cos(p.a) * p.spd * dt, ny = p.y + Math.sin(p.a) * p.spd * dt;
        // ぶつかるか しらべる(はな先)
        if (!ended) {
          const d = Math.hypot(nx - p.x, ny - p.y), n = Math.max(1, Math.ceil(d / 3));
          let hit = false;
          for (let k = 1; k <= n && !hit; k++) {
            const x = lerp(p.x, nx, k / n) + Math.cos(p.a) * 22, y = lerp(p.y, ny, k / n) + Math.sin(p.a) * 22;
            const wall = x < AX + 4 || y < AY + 4 || x > AX + AW - 4 || y > AY + AH - 4;
            if (wall || (p.jumpT <= 0 && p.ghost <= 0 && blocked(p, x, y))) { hit = true; p.why = wall ? 'wall' : own[cellOf(x, y)] - 1; }
          }
          if (hit) { crash(p); continue; }
        }
        p.x = nx; p.y = ny;
        // 光のかべを のこす(バイクの うしろ)
        const tx = p.x - Math.cos(p.a) * 30, ty = p.y - Math.sin(p.a) * 30;
        if (p.jumpT <= 0 && !ended) markSeg(p.i, p.tx, p.ty, tx, ty);
        p.tx = tx; p.ty = ty;
        if (p.boostT > 0 && Math.random() < dt * 40) P.add({ kind: 'glow', x: tx + rand(-6, 6), y: ty + rand(-6, 6), vx: -Math.cos(p.a) * 200 + rand(-50, 50), vy: -Math.sin(p.a) * 200 + rand(-50, 50), size: rand(10, 18), life: 0.3, col: NEON[p.i] });
        if (!ended && Math.random() < dt * 10) P.add({ kind: 'spark', x: tx, y: ty, vx: -Math.cos(p.a) * rand(80, 200) + rand(-60, 60), vy: -Math.sin(p.a) * rand(80, 200) + rand(-60, 60), size: 2, life: 0.25, col: NEON_L[p.i] });
      }
      // 正面しょうとつ(バイク どうし)
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = pl[i], b = pl[j];
        if (!a.alive || !b.alive || a.jumpT > 0 || b.jumpT > 0 || a.ghost > 0 || b.ghost > 0 || ended) continue;
        if (dist(a.x, a.y, b.x, b.y) < 44) { crash(a); crash(b); }
      }
      // 勝ち負け
      if (roundOver === null && !ended) {
        const live = pl.filter(p => p.alive || p.respawnT > 0);
        if (live.length <= 1) { endT += dt; if (endT > 1.4) roundOver = live.length ? live[0].i : -1; }
      }
    }

    // ---- 描画 ----
    let floorC = null;
    function drawFloor(g) {
      if (!floorC && IMG.bike_floor) {
        floorC = makeCanvas(W, H); const f = floorC.getContext('2d');
        f.drawImage(IMG.bike_floor, 0, 0, W, H);
        f.fillStyle = 'rgba(0,0,10,0.55)';
        f.fillRect(0, 0, W, AY); f.fillRect(0, AY + AH, W, H - AY - AH); f.fillRect(0, AY, AX, AH); f.fillRect(AX + AW, AY, W - AX - AW, AH);
        f.save(); f.shadowColor = '#40e0ff'; f.shadowBlur = 24; f.strokeStyle = '#7ff0ff'; f.lineWidth = 5; roundRect(f, AX, AY, AW, AH, 10); f.stroke(); f.restore();
      }
      if (floorC) g.drawImage(floorC, 0, 0); else { g.fillStyle = '#060a1c'; g.fillRect(0, 0, W, H); }
    }
    function drawBike(g, p) {
      const im = IMG[BIKE[p.i]]; if (!im) return;
      const jh = p.jumpT > 0 ? Math.sin((1 - p.jumpT / JUMP_LEN) * Math.PI) : 0;
      const h = 124 * (1 + jh * 0.35), w = h * im.width / im.height;
      let alpha = 1; if (p.ghost > 0 && Math.floor(p.ghost * 12) % 2 === 0) alpha = 0.4;
      // かげ
      g.save(); g.globalAlpha = 0.5 * alpha * (1 - jh * 0.5); g.translate(p.x + 6 + jh * 30, p.y + 10 + jh * 40); g.rotate(p.a + Math.PI / 2); g.drawImage(tinted(im, '#000', 4), -w / 2, -h / 2, w, h); g.restore();
      // 下の 光
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * alpha; g.drawImage(glowSprite(NEON[p.i]), p.x - 80, p.y - 80, 160, 160); g.restore();
      g.save(); g.globalAlpha = alpha; g.translate(p.x, p.y - jh * 30); g.rotate(p.a + Math.PI / 2); g.scale(1 - Math.abs(p.lean) * 0.12, 1);
      g.drawImage(im, -w / 2, -h / 2, w, h);
      if (p.boostT > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6 * alpha; g.drawImage(glowSprite(NEON_L[p.i]), -24, h / 2 - 20, 48, 70); }
      g.restore();
      // ブースト/ジャンプの たまり具合
      const r = 70;
      g.save(); g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(p.x, p.y, r, Math.PI * 0.6, Math.PI * 1.4); g.stroke();
      g.strokeStyle = NEON[p.i]; g.beginPath(); g.arc(p.x, p.y, r, Math.PI * 0.6, Math.PI * 0.6 + Math.PI * 0.8 * clamp(1 - p.boostCool / BOOST_COOL, 0, 1)); g.stroke();
      if (JUMP_ON) { g.strokeStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(p.x, p.y, r, -Math.PI * 0.4, Math.PI * 0.4); g.stroke(); g.strokeStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, r, -Math.PI * 0.4, -Math.PI * 0.4 + Math.PI * 0.8 * clamp(1 - p.jumpCool / JUMP_COOL, 0, 1)); g.stroke(); }
      g.restore();
    }
    function draw(g) {
      drawFloor(g);
      g.drawImage(trail, AX, AY);
      if (fadeT > 0) { g.save(); g.globalAlpha = fadeT * (0.55 + 0.45 * Math.sin(fadeT * 40)); g.drawImage(fadeC, AX, AY); g.restore(); }
      P.draw(g, 0);
      for (const p of pl) if (p.alive) drawBike(g, p);
      P.draw(g, 1);
      for (const p of pl) if (p.alive) playerTag(g, p.i, p.x, p.y - 64, game.match);
      // 出発前の 向きの やじるし
      const M = game.match;
      if (M && (M.state === 'intro' || M.state === 'ready')) for (const p of pl) {
        const k = (performance.now() / 600) % 1;
        for (let j = 0; j < 3; j++) { const d = 70 + j * 34 + k * 34; text(g, '›', p.x + Math.cos(p.a) * d, p.y + Math.sin(p.a) * d, { size: 54, en: true, col: NEON[p.i], alpha: 0.9 - j * 0.25, shadow: false }); }
      }
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      const gr = g.createLinearGradient(0, 0, 0, 112); gr.addColorStop(0, 'rgba(2,4,16,0.95)'); gr.addColorStop(1, 'rgba(2,4,16,0.7)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 112);
      const slots = N === 2 ? [40, W - 420] : N === 3 ? [40, 680, W - 420] : [40, 500, W - 880, W - 420];
      for (let p = 0; p < N; p++) {
        const c = pl[p], x = slots[p], live = c.alive || c.respawnT > 0;
        g.globalAlpha = live ? 1 : 0.4;
        const im = IMG[BIKE[p]];
        if (im) { g.save(); g.translate(x + 36, 52); g.rotate(Math.PI / 2); const h = 92, w = h * im.width / im.height; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); }
        if (LIVES > 1 && live) { roundRect(g, x + 34, 66, 50, 28, 14); g.fillStyle = 'rgba(0,0,0,0.75)'; g.fill(); g.strokeStyle = NEON[p]; g.lineWidth = 2; g.stroke(); text(g, '×' + Math.max(0, c.lives), x + 59, 81, { size: 22, en: true, col: '#fff', shadow: false }); }
        text(g, pname(opt, p), x + 92, 34, { size: 34, en: true, col: NEON[p], align: 'left', maxW: 140 });
        roundPips(g, game.rounds, M ? M.score[p] : 0, NEON[p], i => x + 104 + i * 34, 76, 11);
        if (!live) text(g, 'OUT', x + 270, 44, { size: 34, en: true, col: '#ff8040' });
        g.globalAlpha = 1;
      }
      const t = Math.floor(roundT);
      text(g, Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'), W / 2, 50, { size: 40, en: true, col: '#bff4ff' });
    }
    game.dbg = () => ({ pl, roundT });
    game.resetRound(0);
    return game;
  }

  // ===== COM: 前と 左右の あいている長さを しらべて、いちばん ひろい方へ =====
  class BikeAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false }; this.reset(); }
    reset() { this.re = 0; this.bias = rand(-0.3, 0.3); this.ang = null; }
    think(dt, me, K) {
      const o = this.o; o.pa = false; o.pb = false;
      const G = K.game;
      const foes = K.pl.filter(f => f !== me && f.alive);
      const near = (x, y) => foes.some(f => { for (let s = 0; s <= 1; s += 0.5) { const fx = f.x + Math.cos(f.a) * f.spd * s * 0.5, fy = f.y + Math.sin(f.a) * f.spd * s * 0.5; if ((fx - x) ** 2 + (fy - y) ** 2 < 70 * 70) return true; } return false; });
      const probe = (a, max) => { let d = 0; for (d = 12; d < max; d += 12) { const x = me.x + Math.cos(a) * (d + 22), y = me.y + Math.sin(a) * (d + 22); if (!G.free(x, y) || (d < 260 && near(x, y))) break; } return d; };
      // いくつかの 向きを ためす(ときどき だけ。ふらつかないように)
      this.re -= dt;
      const look = this.strong ? 620 : 460;
      if (this.ang !== null && this.re > 0 && probe(me.a, 120) >= 110) { o.x = Math.cos(this.ang); o.y = Math.sin(this.ang); return this.extra(dt, me, K, probe); }
      this.re = this.strong ? 0.1 : 0.16;
      let best = me.a, bs = -1e9;
      for (const da of [-1.4, -1, -0.6, -0.3, 0, 0.3, 0.6, 1, 1.4]) {
        const a = me.a + da;
        let s = probe(a, look) + (da === 0 ? 30 : 0) - Math.abs(da) * 20 + (this.ang !== null && Math.abs(angDiff(a, this.ang)) < 0.35 ? 45 : 0);
        // まわりの ひろさ
        const ex = me.x + Math.cos(a) * 150, ey = me.y + Math.sin(a) * 150;
        let room = 0; for (let j = 0; j < 6; j++) { const b = j * TAU / 6; if (G.free(ex + Math.cos(b) * 90, ey + Math.sin(b) * 90)) room++; }
        s += room * 25;
        // 強いCOMは 相手の 前に まわりこむ
        if (this.strong) for (const f of K.pl) if (f !== me && f.alive) {
          const px = f.x + Math.cos(f.a) * 260, py = f.y + Math.sin(f.a) * 260;
          if (dist(me.x, me.y, px, py) < 600) s += 60 * Math.cos(angDiff(a, Math.atan2(py - me.y, px - me.x)));
        }
        if (s > bs) { bs = s; best = a; }
      }
      this.ang = best; o.x = Math.cos(best); o.y = Math.sin(best);
      return this.extra(dt, me, K, probe, bs);
    }
    extra(dt, me, K, probe, bs = 0) {
      const o = this.o, G = K.game;
      const front = probe(me.a, 200);
      if (front < 50 && K.JUMP_ON && me.jumpCool <= 0) {
        // とびこえた 先が あいていれば ジャンプ
        const sp = K.SPD * 0.5 + 60;
        if (G.free(me.x + Math.cos(me.a) * (sp + 40), me.y + Math.sin(me.a) * (sp + 40))) o.pb = true;
      }
      if (probe(me.a, 500) > 450 && me.boostCool <= 0 && Math.random() < dt * (this.strong ? 1.5 : 0.6)) o.pa = true;
      return o;
    }
  }
  return {
    create, name: 'ひかりのバイク', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 3 },
      { key: 'lives', label: '残機(ふっかつ できる)', num: [1, 9], unit: 'き', def: 1 },
      { key: 'speed', label: 'スピード', opts: [[1, 'ゆっくり'], [2, 'ふつう'], [3, 'はやい']], def: 2 },
      { key: 'jump', label: 'ジャンプ', opts: [[0, 'なし'], [1, 'あり']], def: 1 },
    ],
  };
})();
