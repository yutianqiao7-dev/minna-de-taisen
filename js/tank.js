// ===== ゲーム1: タンク・デュエル (真上から見た戦車の撃ち合い) =====
'use strict';
GAMES.tank = (() => {
  const T = 80, COLS = 22, ROWS = 12, OX = 80, OY = 104;
  const AW = COLS * T, AH = ROWS * T;
  const TANK_R = 30, BULLET_R = 7;
  // 左半分(11列)だけ書き、右半分は点対称で作る。 #=鋼鉄 c=木箱 1=1Pの出発点
  const MAPS = [
    ['...........',
     '.1.........',
     '....##..c..',
     '....#...c..',
     '..c.....##.',
     '..c........',
     '.....cc....',
     '.##........',
     '.....#..c..',
     '.c...#..c..',
     '.c.........',
     '...........'],
    ['...........',
     '.1...c.....',
     '.....c..#..',
     '..##....#..',
     '..#...cc...',
     '.......c..#',
     'cc.#.......',
     '...#..cc...',
     '...........',
     '.c...##...c',
     '.c...c.....',
     '.....c.....'],
    ['....c......',
     '.1..c..#...',
     '....c..#...',
     '#.........c',
     '..cc.##....',
     '.......c...',
     '..#....c...',
     '..#..c...##',
     '.....c.....',
     '.ccc....c..',
     '........c..',
     '...#.......'],
    ['...........',
     '.1...#.....',
     '.....#.cc..',
     '..c.......#',
     '..c..ccc..#',
     '.....c.....',
     '###........',
     '......##...',
     '..c.....c..',
     '..c..#..c..',
     '.....#.....',
     '...........'],
  ];
  const TANK_IMG = ['tank_red', 'tank_blue', 'tank_green', 'tank_yellow'];
  function buildMap(m, n) {
    const grid = [], spawns = [];
    for (let r = 0; r < ROWS; r++) {
      grid.push([]);
      for (let c = 0; c < COLS; c++) {
        let ch = c < 11 ? m[r][c] : m[ROWS - 1 - r][COLS - 1 - c];
        if (ch === '1') { spawns[c < 11 ? 0 : 1] = [c, r]; ch = '.'; }
        grid[r].push(ch === '#' ? { k: 'steel' } : ch === 'c' ? { k: 'crate', hp: 2 } : null);
      }
    }
    if (n > 2) {
      // 3P は左下、4P は右上。まわりのブロックをどける(点対称なので両方まとめて)
      spawns[2] = [1, ROWS - 2]; spawns[3] = [COLS - 2, 1];
      for (const [c0, r0] of [spawns[2], spawns[3]]) for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) if (r >= 0 && c >= 0 && r < ROWS && c < COLS) grid[r][c] = null;
    }
    return { grid, spawns };
  }
  const ITEMS = ['triple', 'missile', 'shield', 'speed', 'laser'];
  const ITEM_COL = { triple: '#ffa030', missile: '#ff4040', shield: '#5ee0ff', speed: '#ffe040', laser: '#c070ff' };
  const ITEM_NAME = { triple: '3WAY', missile: 'ミサイル', shield: 'シールド', speed: 'スピード', laser: 'レーザー' };

  function create(opt) {
    const P = new Particles();
    let map, spawnPts, tanks, bullets, missiles, items, beams, decal, decalG, staticLayer, itemTimer, roundT, sudden, roundOver, endT;
    const N = opt.n;
    const R = opt.rules || {}, HPMAX = R.hp || 3, BOUNCE = R.bounce ?? 2, ITEMS_ON = R.items ?? 1, SUDDEN_T = R.sudden ?? 75, LIVES = R.lives || 1;
    const ais = opt.com.map(c => c ? comLevel(new TankAI(), R.com) : null);
    const nearestFoe = (t, needSight) => { let best = null, bd = 1e9; for (const o of tanks) { if (o === t || !o.alive) continue; let d = dist(t.x, t.y, o.x, o.y); if (needSight && !lineClear(t.x, t.y, o.x, o.y, 16)) d += 900; if (d < bd) { bd = d; best = o; } } return best; };

    // ---- 背景を一度だけ描く ----
    staticLayer = makeCanvas(W, H);
    (() => {
      const g = staticLayer.getContext('2d');
      g.fillStyle = '#1b1d22'; g.fillRect(0, 0, W, H);
      if (IMG.tank_ground) {
        const pat = g.createPattern(IMG.tank_ground, 'repeat');
        g.save(); g.translate(OX, OY); g.scale(0.62, 0.62); g.fillStyle = pat; g.fillRect(0, 0, AW / 0.62, AH / 0.62); g.restore();
      }
      // 少し暗くして光を目立たせる
      g.fillStyle = 'rgba(20,18,30,0.28)'; g.fillRect(OX, OY, AW, AH);
      const vg = g.createRadialGradient(OX + AW / 2, OY + AH / 2, AH * 0.35, OX + AW / 2, OY + AH / 2, AW * 0.62);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      g.fillStyle = vg; g.fillRect(OX, OY, AW, AH);
      // 外わくの鋼鉄
      if (IMG.steel) {
        const s = 40;
        for (let x = OX - s; x < OX + AW + s; x += s) { g.drawImage(IMG.steel, x, OY - s, s, s); g.drawImage(IMG.steel, x, OY + AH, s, s); }
        for (let y = OY; y < OY + AH; y += s) { g.drawImage(IMG.steel, OX - s, y, s, s); g.drawImage(IMG.steel, OX + AW, y, s, s); }
      }
      // わくの内側の影
      const sh = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); return gr; };
      g.fillStyle = sh(0, OY, 0, OY + 30); g.fillRect(OX, OY, AW, 30);
      g.fillStyle = sh(OX, 0, OX + 24, 0); g.fillRect(OX, OY, 24, AH);
    })();

    const game = {
      title: 'タンク・デュエル', sub: BOUNCE ? `戦車でうちあう!たまは かべで${BOUNCE}回はねかえる` : '戦車でうちあう!たまは かべで消える', rounds: R.rounds || 3, bgm: 'tank',
      rule: (N > 2 ? '最後まで のこった戦車がラウンドの勝ち。' : '') + `先に${R.rounds || 3}ラウンド取った人の勝ち!` + (ITEMS_ON ? '  アイテムで とくしゅ攻撃' : '  アイテムなし') + (LIVES > 1 ? `  残機${LIVES}(${LIVES - 1}回 ふっかつ できる)` : ''),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'いどう(向きをかえる)'], [K.a, 'たまをうつ'], [K.b, 'アイテムの とくしゅ攻撃'], ['こつ', 'かべで はねかえして当てよう']];
      },
      portrait(g, p, x, y) { const im = IMG[TANK_IMG[p]]; if (im) { g.save(); g.translate(x, y); g.rotate(-Math.PI / 2 + (p ? 0 : 0)); g.drawImage(im, -im.width * 0.2, -im.height * 0.2, im.width * 0.4, im.height * 0.4); g.restore(); } },
      resetRound(n) {
        const m = buildMap(MAPS[n === 0 ? 0 : (opt.mapSeed + n - 1) % MAPS.length], N);
        map = m.grid; spawnPts = m.spawns.filter(Boolean);
        tanks = Array.from({ length: N }, (_, i) => {
          const [c, r] = m.spawns[i];
          return { i, x: OX + (c + 0.5) * T, y: OY + (r + 0.5) * T, a: i % 2 === 0 ? 0 : Math.PI, vx: 0, vy: 0, hp: HPMAX, inv: 0, cool: 0, sp: null, shield: 0, shieldT: 0, speedT: 0, alive: true, flash: 0, trackD: 0, charge: 0, smokeT: 0, recoil: 0, deadT: 0, lives: LIVES, respawnT: 0 };
        });
        bullets = []; missiles = []; items = []; beams = []; P.clear();
        decal = makeCanvas(AW, AH); decalG = decal.getContext('2d');
        itemTimer = 5; roundT = 0; sudden = false; roundOver = null; endT = 0;
      },
      updateIdle(dt) { P.update(dt); },
      updateIntro(dt) { P.update(dt); for (const t of tanks) t.flash = Math.max(0, t.flash - dt); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };

    // ---- マップ ----
    const cellAt = (x, y) => { const c = Math.floor((x - OX) / T), r = Math.floor((y - OY) / T); if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return { k: 'wall' }; return map[r][c]; };
    const cellRC = (x, y) => [Math.floor((x - OX) / T), Math.floor((y - OY) / T)];
    function solidAt(c, r) { if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true; return !!map[r][c]; }
    function damageCrate(c, r, n = 1) {
      const cell = map[r] && map[r][c]; if (!cell || cell.k !== 'crate') return false;
      cell.hp -= n; cell.shake = 0.2;
      const cx = OX + (c + 0.5) * T, cy = OY + (r + 0.5) * T;
      Audio2.sfx('crate');
      for (let i = 0; i < 6; i++) P.add({ kind: 'debris', x: cx + rand(-25, 25), y: cy + rand(-25, 25), vx: rand(-260, 260), vy: rand(-260, 260), drag: 0.08, vr: rand(-12, 12), size: rand(10, 22), life: rand(0.5, 0.9), img: IMG.crate, sx: rand(0, 200), sy: rand(0, 200), sw: 50, sh: 20 });
      if (cell.hp <= 0) {
        map[r][c] = null;
        for (let i = 0; i < 18; i++) P.add({ kind: 'debris', x: cx + rand(-30, 30), y: cy + rand(-30, 30), vx: rand(-420, 420), vy: rand(-420, 420), drag: 0.07, vr: rand(-15, 15), size: rand(14, 34), life: rand(0.6, 1.2), img: IMG.crate, sx: rand(0, 200), sy: rand(0, 200), sw: 56, sh: 22 });
        for (let i = 0; i < 6; i++) P.add({ kind: 'smoke', x: cx + rand(-20, 20), y: cy + rand(-20, 20), vx: rand(-40, 40), vy: rand(-40, 40), size: rand(30, 50), grow: 40, life: rand(0.7, 1.2), col: '#8a7a60', alpha: 0.7 });
        // 床に木くずのあと
        decalG.globalAlpha = 0.35; decalG.fillStyle = '#5b4426';
        for (let i = 0; i < 14; i++) { decalG.save(); decalG.translate(cx - OX + rand(-32, 32), cy - OY + rand(-32, 32)); decalG.rotate(rand(0, TAU)); decalG.fillRect(-6, -2, 12, 4); decalG.restore(); }
        decalG.globalAlpha = 1;
        if (ITEMS_ON && Math.random() < (ITEMS_ON > 1 ? 0.6 : 0.35)) spawnItem(c, r);
        return true;
      }
      return false;
    }
    function spawnItem(c, r) {
      if (c === undefined) {
        for (let tries = 0; tries < 60; tries++) {
          const cc = randi(1, COLS - 2), rr = randi(0, ROWS - 1);
          if (map[rr][cc]) continue;
          const x = OX + (cc + 0.5) * T, y = OY + (rr + 0.5) * T;
          if (tanks.some(t => dist(t.x, t.y, x, y) < 220) || items.some(it => dist(it.x, it.y, x, y) < 200)) continue;
          c = cc; r = rr; break;
        }
        if (c === undefined) return;
      }
      const k = pick(ITEMS);
      const it = { k, x: OX + (c + 0.5) * T, y: OY + (r + 0.5) * T, t: 0, life: 14 };
      items.push(it);
      P.add({ kind: 'ring', x: it.x, y: it.y, size: 10, grow: 160, life: 0.5, col: ITEM_COL[k], lw: 6 });
      for (let i = 0; i < 12; i++) P.add({ kind: 'glow', x: it.x + rand(-30, 30), y: it.y + rand(-30, 30), vy: rand(-120, -40), size: rand(6, 14), life: rand(0.4, 0.8), col: ITEM_COL[k] });
    }

    // ---- 当たり判定 ----
    function collideCircle(o, r) {
      const c0 = Math.floor((o.x - r - OX) / T), c1 = Math.floor((o.x + r - OX) / T);
      const r0 = Math.floor((o.y - r - OY) / T), r1 = Math.floor((o.y + r - OY) / T);
      let hit = false;
      for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
        if (!solidAt(cc, rr)) continue;
        const bx = OX + cc * T, by = OY + rr * T;
        const nx = clamp(o.x, bx, bx + T), ny = clamp(o.y, by, by + T);
        const dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy);
        if (d < r && d > 0.0001) { o.x += dx / d * (r - d); o.y += dy / d * (r - d); hit = true; }
        else if (d <= 0.0001) {
          // 中心がかべの中: いちばん近い、となりが空いている辺から外へ出す
          const opts = [[o.x - bx, -1, 0], [bx + T - o.x, 1, 0], [o.y - by, 0, -1], [by + T - o.y, 0, 1]]
            .filter(([, dc, dr]) => !solidAt(cc + dc, rr + dr)).sort((p, q) => p[0] - q[0]);
          const [pen, dc, dr] = opts[0] || [0, 0, 0];
          o.x += dc * (pen + r); o.y += dr * (pen + r); hit = true;
        }
      }
      o.x = clamp(o.x, OX + r, OX + AW - r); o.y = clamp(o.y, OY + r, OY + AH - r);
      return hit;
    }
    function lineClear(x0, y0, x1, y1, step = 20) {
      const d = dist(x0, y0, x1, y1), n = Math.ceil(d / step);
      for (let i = 1; i < n; i++) { const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n); if (cellAt(x, y)) return false; }
      return true;
    }

    // ---- うつ ----
    function muzzle(t, off = 64) { return [t.x + Math.cos(t.a) * off, t.y + Math.sin(t.a) * off]; }
    function fire(t, ang, kind = 'normal') {
      // 銃口がかべにめりこんでいたら、かべの手前から出す
      let mx = t.x, my = t.y;
      for (let d = 0; d <= 64; d += 4) { const x = t.x + Math.cos(t.a) * d, y = t.y + Math.sin(t.a) * d; if (cellAt(x, y)) break; mx = x; my = y; }
      bullets.push({ x: mx, y: my, vx: Math.cos(ang) * 640, vy: Math.sin(ang) * 640, owner: t.i, bounces: 0, life: 4.5, trail: [], safe: 0.08 });
      muzzleFx(t, ang);
    }
    function muzzleFx(t, ang, col = '#ffcf6a') {
      const [mx, my] = muzzle(t, 70);
      P.add({ kind: 'glow', x: mx, y: my, size: 46, life: 0.12, col });
      for (let i = 0; i < 8; i++) { const a = ang + rand(-0.4, 0.4), s = rand(200, 600); P.add({ kind: 'spark', x: mx, y: my, vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: 3, life: rand(0.1, 0.25), col: '#ffd890', drag: 0.1 }); }
      for (let i = 0; i < 4; i++) P.add({ kind: 'smoke', x: mx, y: my, vx: Math.cos(ang) * rand(40, 120) + rand(-30, 30), vy: Math.sin(ang) * rand(40, 120) + rand(-30, 30), size: rand(12, 22), grow: 60, life: rand(0.4, 0.7), col: '#cfc8bb', alpha: 0.5, drag: 0.05 });
      t.recoil = 1; t.vx -= Math.cos(ang) * 90; t.vy -= Math.sin(ang) * 90;
    }
    function useSpecial(t) {
      const s = t.sp; if (!s) return;
      if (s.k === 'triple') {
        for (const d of [-0.24, 0, 0.24]) fire(t, t.a + d);
        Audio2.sfx('shoot'); Audio2.sfx('shoot2');
      } else if (s.k === 'missile') {
        const [mx, my] = muzzle(t);
        missiles.push({ x: mx, y: my, a: t.a, sp: 300, owner: t.i, life: 4, smokeT: 0 });
        muzzleFx(t, t.a, '#ff8040'); Audio2.sfx('missile');
      } else if (s.k === 'laser') {
        t.charge = 0.5; Audio2.sfx('charge'); return; // ためてから発射
      }
      s.n--; if (s.n <= 0) t.sp = null;
    }
    function fireLaser(t) {
      const pts = []; let x = t.x + Math.cos(t.a) * 50, y = t.y + Math.sin(t.a) * 50, dx = Math.cos(t.a), dy = Math.sin(t.a);
      pts.push([x, y]); let refl = 0; const hitTanks = new Set(); let len = 0;
      while (len < 5000 && refl <= 3) {
        const nx = x + dx * 6, ny = y + dy * 6; len += 6;
        const cell = cellAt(nx, ny);
        if (cell && cell.k === 'crate') { const [c, r] = cellRC(nx, ny); damageCrate(c, r, 9); }
        else if (cell) {
          // 反射の向きを決める
          const cx = cellAt(nx, y), cy = cellAt(x, ny);
          if (cx && cx.k !== 'crate') dx = -dx; if (cy && cy.k !== 'crate') dy = -dy;
          if (!(cx && cx.k !== 'crate') && !(cy && cy.k !== 'crate')) { dx = -dx; dy = -dy; }
          pts.push([x, y]); refl++;
          P.burst(x, y, 6, () => ({ kind: 'spark', vx: rand(-400, 400), vy: rand(-400, 400), size: 3, life: 0.3, col: '#e0b0ff' }));
          continue;
        }
        x = nx; y = ny;
        for (const o of tanks) {
          if (!o.alive || hitTanks.has(o.i)) continue;
          if (o.i === t.i && refl === 0) continue;
          if (dist(o.x, o.y, x, y) < TANK_R + 6) { hitTanks.add(o.i); }
        }
      }
      pts.push([x, y]);
      beams.push({ pts, t: 0, life: 0.55, owner: t.i });
      for (const i of hitTanks) damageTank(tanks[i], 2, Math.atan2(dy, dx));
      FX.shake(10, 0.3); FX.flash(0.25, '#d9b3ff'); Audio2.sfx('laser');
      t.vx -= Math.cos(t.a) * 300; t.vy -= Math.sin(t.a) * 300;
    }

    // ---- ダメージと爆発 ----
    function damageTank(t, n, ang) {
      if (!t.alive || t.inv > 0 || roundOver !== null) return;
      if (t.shield > 0) {
        t.shield--; t.inv = 0.4; Audio2.sfx('shield');
        P.add({ kind: 'ring', x: t.x, y: t.y, size: 50, grow: 120, life: 0.4, col: '#7af0ff', lw: 10 });
        return;
      }
      t.hp -= n; t.inv = 0.7; t.flash = 0.25;
      t.vx += Math.cos(ang) * 320; t.vy += Math.sin(ang) * 320;
      Audio2.sfx('hit'); FX.shake(9, 0.25);
      P.burst(t.x, t.y, 14, () => { const a = ang + rand(-1, 1), s = rand(150, 500); return { kind: 'spark', vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: 3, life: rand(0.2, 0.45), col: '#ffd070', drag: 0.06 }; });
      P.add({ kind: 'glow', x: t.x, y: t.y, size: 70, life: 0.2, col: '#ff9a40' });
      if (t.hp <= 0) killTank(t);
    }
    function killTank(t) {
      t.alive = false; t.hp = 0; t.deadT = 0;
      t.lives--; t.respawnT = t.lives > 0 ? 2.4 : 0;
      explosion(t.x, t.y, 1.8, null);
      Audio2.sfx('bigboom'); FX.shake(26, 0.8); FX.flash(0.5, '#ffe0b0'); FX.slowmo(0.3, 0.9);
      const im = IMG[TANK_IMG[t.i]];
      for (let i = 0; i < 24; i++) P.add({ kind: 'debris', x: t.x, y: t.y, vx: rand(-600, 600), vy: rand(-600, 600), drag: 0.05, vr: rand(-20, 20), size: rand(16, 40), life: rand(1, 1.8), img: im, sx: rand(0, im ? im.width - 60 : 0), sy: rand(0, im ? im.height - 40 : 0), sw: 60, sh: 40 });
    }
    // 残機があれば 敵から いちばん遠い スタート地点に もどってくる
    function respawnTank(t) {
      const foes = tanks.filter(o => o !== t && o.alive);
      let best = spawnPts[t.i] || spawnPts[0], bd = -1;
      for (const [c, r] of spawnPts) {
        const x = OX + (c + 0.5) * T, y = OY + (r + 0.5) * T;
        const d = foes.length ? Math.min(...foes.map(o => dist(o.x, o.y, x, y))) : 0;
        if (d > bd) { bd = d; best = [c, r]; }
      }
      const x = OX + (best[0] + 0.5) * T, y = OY + (best[1] + 0.5) * T;
      Object.assign(t, { x, y, vx: 0, vy: 0, hp: sudden ? 1 : HPMAX, inv: 2.2, flash: 0.25, alive: true, deadT: 0, respawnT: 0, sp: null, shield: 0, shieldT: 0, speedT: 0, charge: 0, cool: 0.4 });
      t.a = x < W / 2 ? 0 : Math.PI;
      Audio2.sfx('shield');
      P.add({ kind: 'ring', x, y, size: 120, grow: -100, life: 0.45, col: P_COL_LIGHT[t.i], lw: 10 });
      P.add({ kind: 'glow', x, y, size: 160, life: 0.4, col: P_COL[t.i] });
      t.pickText = { s: 'ふっかつ', t: 0 };
    }
    function explosion(x, y, s = 1, owner) {
      P.add({ kind: 'glow', x, y, size: 160 * s, life: 0.25, col: '#ffdd88' });
      P.add({ kind: 'ring', x, y, size: 20, grow: 700 * s, life: 0.35, col: '#ffcc77', lw: 14 });
      for (let i = 0; i < 26 * s; i++) { const a = rand(0, TAU), v = rand(60, 420) * s; P.add({ kind: 'glow', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.08, size: rand(20, 46) * s, grow: -20, life: rand(0.3, 0.7), col: pick(['#ff7a20', '#ffb040', '#ff5010']) }); }
      for (let i = 0; i < 18 * s; i++) { const a = rand(0, TAU), v = rand(30, 200) * s; P.add({ kind: 'smoke', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.05, size: rand(30, 60) * s, grow: 50, life: rand(1, 2), col: '#2b2622', alpha: 0.75, fadeIn: 0.15 }); }
      for (let i = 0; i < 26 * s; i++) { const a = rand(0, TAU), v = rand(300, 900) * s; P.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.05, size: 3.5, life: rand(0.3, 0.8), col: '#ffe0a0' }); }
      // 焦げあと
      const g = decalG, dx = x - OX, dy = y - OY, r = 70 * s;
      const gr = g.createRadialGradient(dx, dy, 0, dx, dy, r); gr.addColorStop(0, 'rgba(10,8,6,0.55)'); gr.addColorStop(0.6, 'rgba(20,16,10,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(dx, dy, r, 0, TAU); g.fill();
    }

    // ---- 1フレーム ----
    function step(dt, ended) {
      roundT += dt;
      P.update(dt);
      for (const b of beams) b.t += dt; beams = beams.filter(b => b.t < b.life);
      if (!sudden && SUDDEN_T && roundT > SUDDEN_T && !ended) {
        sudden = true; for (const t of tanks) if (t.alive) t.hp = 1;
        Audio2.sfx('warn'); FX.flash(0.3, '#ff3030');
      }
      // アイテムが出てくる
      itemTimer -= dt;
      if (ITEMS_ON && itemTimer <= 0 && !ended) { itemTimer = ITEMS_ON > 1 ? rand(2.5, 4) : rand(6, 9); if (items.length < (ITEMS_ON > 1 ? N + 2 : Math.max(2, N - 1))) spawnItem(); }
      for (const it of items) it.t += dt;
      items = items.filter(it => it.t < it.life);

      for (const t of tanks) {
        t.inv = Math.max(0, t.inv - dt); t.flash = Math.max(0, t.flash - dt); t.cool -= dt; t.recoil = Math.max(0, t.recoil - dt * 6);
        if (t.shieldT > 0) { t.shieldT -= dt; if (t.shieldT <= 0) t.shield = 0; }
        t.speedT = Math.max(0, t.speedT - dt);
        if (!t.alive && t.respawnT > 0 && !ended) { t.respawnT -= dt; if (t.respawnT <= 0) respawnTank(t); }
        if (!t.alive) { t.deadT += dt; if (Math.random() < dt * 14) P.add({ kind: 'smoke', x: t.x + rand(-20, 20), y: t.y + rand(-20, 20), vx: rand(-20, 20), vy: rand(-60, -20), size: rand(20, 36), grow: 30, life: rand(1, 2), col: '#222', alpha: 0.6 }); if (Math.random() < dt * 8) P.add({ kind: 'glow', x: t.x + rand(-20, 20), y: t.y + rand(-20, 20), size: rand(14, 26), life: 0.3, col: '#ff7020' }); continue; }
        let inp = pads[t.i];
        if (ais[t.i]) inp = ais[t.i].think(dt, t, nearestFoe(t, true) || t, { map, bullets, items, cellAt, lineClear, solidAt, OX, OY, T, COLS, ROWS });
        if (ended) inp = { x: 0, y: 0, a: false, pa: false, pb: false };
        // 移動
        const spd = 250 * (t.speedT > 0 ? 1.55 : 1);
        if (t.charge > 0) {
          t.charge -= dt;
          if (Math.random() < 0.6) { const [mx, my] = muzzle(t, 66); const a = rand(0, TAU); P.add({ kind: 'glow', x: mx + Math.cos(a) * 40, y: my + Math.sin(a) * 40, vx: -Math.cos(a) * 160, vy: -Math.sin(a) * 160, size: 10, life: 0.25, col: '#c080ff' }); }
          if (inp.x || inp.y) t.a += clamp(angDiff(t.a, Math.atan2(inp.y, inp.x)), -3 * dt, 3 * dt);
          if (t.charge <= 0) { fireLaser(t); t.sp.n--; if (t.sp.n <= 0) t.sp = null; }
        } else if (inp.x || inp.y) {
          const ta = Math.atan2(inp.y, inp.x), d = angDiff(t.a, ta);
          const turn = 7.5 * dt;
          t.a += clamp(d, -turn, turn);
          const f = Math.max(0, Math.cos(angDiff(t.a, ta))) ** 2 * Math.min(1, Math.hypot(inp.x, inp.y));
          const mx = Math.cos(t.a) * spd * f * dt, my = Math.sin(t.a) * spd * f * dt;
          t.x += mx; t.y += my;
          t.trackD += Math.hypot(mx, my) + Math.abs(clamp(d, -turn, turn)) * 20;
          if (t.trackD > 9) { t.trackD = 0; treadMark(t); }
          if (t.speedT > 0 && Math.random() < 0.5) P.add({ kind: 'glow', x: t.x - Math.cos(t.a) * 40, y: t.y - Math.sin(t.a) * 40, size: 16, life: 0.25, col: '#ffe060', vx: -Math.cos(t.a) * 80, vy: -Math.sin(t.a) * 80 });
          if (Math.random() < dt * 10 * f) P.add({ kind: 'smoke', x: t.x - Math.cos(t.a) * 36 + rand(-12, 12), y: t.y - Math.sin(t.a) * 36 + rand(-12, 12), vx: rand(-20, 20), vy: rand(-20, 20), size: rand(10, 18), grow: 30, life: 0.7, col: '#b8a98c', alpha: 0.35 });
        }
        t.x += t.vx * dt; t.y += t.vy * dt; t.vx *= Math.pow(0.0008, dt); t.vy *= Math.pow(0.0008, dt);
        collideCircle(t, TANK_R);
        // うつ
        if ((inp.pa || (inp.a && t.cool <= -0.12)) && t.cool <= 0 && t.charge <= 0) {
          const mine = bullets.filter(b => b.owner === t.i).length;
          if (mine < 4) { fire(t, t.a); t.cool = 0.26; Audio2.sfx('shoot'); }
        }
        if (inp.pb && t.sp && t.charge <= 0 && t.cool <= 0) { useSpecial(t); t.cool = 0.3; }
        // 弱っているときの煙
        if (t.hp === 1 && Math.random() < dt * 9) P.add({ kind: 'smoke', x: t.x + rand(-14, 14), y: t.y + rand(-14, 14), vx: rand(-10, 10), vy: rand(-50, -20), size: rand(12, 22), grow: 36, life: rand(0.8, 1.4), col: '#333', alpha: 0.55 });
        // アイテムを拾う
        for (const it of items) {
          if (it.t > 0.3 && dist(t.x, t.y, it.x, it.y) < 52) {
            it.t = 999; Audio2.sfx('pickup');
            if (it.k === 'shield') { t.shield = 2; t.shieldT = 12; Audio2.sfx('shield'); }
            else if (it.k === 'speed') { t.speedT = 8; }
            else t.sp = { k: it.k, n: it.k === 'triple' ? 4 : it.k === 'missile' ? 3 : 1 };
            P.add({ kind: 'ring', x: it.x, y: it.y, size: 20, grow: 300, life: 0.4, col: ITEM_COL[it.k], lw: 8 });
            for (let i = 0; i < 16; i++) { const a = rand(0, TAU); P.add({ kind: 'glow', x: it.x, y: it.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, drag: 0.1, size: 12, life: 0.5, col: ITEM_COL[it.k] }); }
            t.pickText = { s: ITEM_NAME[it.k], t: 0 };
          }
        }
        if (t.pickText) { t.pickText.t += dt; if (t.pickText.t > 1.2) t.pickText = null; }
      }
      // 戦車どうし
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = tanks[i], b = tanks[j];
        if (!a.alive || !b.alive) continue;
        const d = dist(a.x, a.y, b.x, b.y);
        if (d < TANK_R * 2 && d > 0) { const push = (TANK_R * 2 - d) / 2, nx = (a.x - b.x) / d, ny = (a.y - b.y) / d; a.x += nx * push; a.y += ny * push; b.x -= nx * push; b.y -= ny * push; collideCircle(a, TANK_R); collideCircle(b, TANK_R); }
      }
      // たま
      for (const bl of bullets) {
        bl.life -= dt; bl.safe -= dt;
        bl.trail.push([bl.x, bl.y]); if (bl.trail.length > 10) bl.trail.shift();
        const n = 4;
        for (let s = 0; s < n && bl.life > 0; s++) {
          const sx = bl.vx * dt / n, sy = bl.vy * dt / n;
          let bounced = false;
          bl.x += sx;
          let c = cellAt(bl.x, bl.y);
          if (c) { if (c.k === 'crate') { const [cc, rr] = cellRC(bl.x, bl.y); damageCrate(cc, rr); bl.life = 0; break; } bl.x -= sx; bl.vx = -bl.vx; bounced = true; }
          bl.y += sy;
          c = cellAt(bl.x, bl.y);
          if (c) { if (c.k === 'crate') { const [cc, rr] = cellRC(bl.x, bl.y); damageCrate(cc, rr); bl.life = 0; break; } bl.y -= sy; bl.vy = -bl.vy; bounced = true; }
          if (bounced) {
            bl.bounces++; bl.safe = 0;
            if (bl.bounces > BOUNCE) { bl.life = 0; P.burst(bl.x, bl.y, 8, () => ({ kind: 'spark', vx: rand(-300, 300), vy: rand(-300, 300), size: 2.5, life: 0.25, col: P_COL_LIGHT[bl.owner] })); P.add({ kind: 'glow', x: bl.x, y: bl.y, size: 30, life: 0.15, col: P_COL[bl.owner] }); Audio2.sfx('clink'); break; }
            Audio2.sfx('bounce');
            P.burst(bl.x, bl.y, 5, () => ({ kind: 'spark', vx: rand(-250, 250), vy: rand(-250, 250), size: 2.5, life: 0.2, col: '#fff2c0' }));
          }
          for (const t of tanks) {
            if (!t.alive) continue;
            if (t.i === bl.owner && bl.bounces === 0) continue;
            if (dist(t.x, t.y, bl.x, bl.y) < TANK_R + BULLET_R) { damageTank(t, 1, Math.atan2(bl.vy, bl.vx)); bl.life = 0; break; }
          }
        }
      }
      // たまどうしの相殺
      for (let i = 0; i < bullets.length; i++) for (let j = i + 1; j < bullets.length; j++) {
        const p = bullets[i], q = bullets[j];
        if (p.life > 0 && q.life > 0 && dist(p.x, p.y, q.x, q.y) < BULLET_R * 2.4) {
          p.life = q.life = 0; const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
          P.add({ kind: 'glow', x, y, size: 50, life: 0.2, col: '#ffffff' }); P.add({ kind: 'ring', x, y, size: 8, grow: 200, life: 0.25, col: '#fff', lw: 4 });
          P.burst(x, y, 12, () => ({ kind: 'spark', vx: rand(-400, 400), vy: rand(-400, 400), size: 2.5, life: 0.3, col: '#fff' })); Audio2.sfx('clink');
        }
      }
      bullets = bullets.filter(b => b.life > 0);
      // ミサイル
      for (const m of missiles) {
        m.life -= dt; m.sp = Math.min(560, m.sp + 500 * dt);
        if (!m.tgt || !m.tgt.alive) m.tgt = nearestFoe(tanks[m.owner], false);
        const tgt = m.tgt;
        if (tgt && tgt.alive && m.life < 3.8) { const d = angDiff(m.a, Math.atan2(tgt.y - m.y, tgt.x - m.x)); m.a += clamp(d, -3.2 * dt, 3.2 * dt); }
        m.x += Math.cos(m.a) * m.sp * dt; m.y += Math.sin(m.a) * m.sp * dt;
        m.smokeT -= dt; if (m.smokeT <= 0) { m.smokeT = 0.02; P.add({ kind: 'smoke', x: m.x - Math.cos(m.a) * 16, y: m.y - Math.sin(m.a) * 16, vx: rand(-15, 15), vy: rand(-15, 15), size: rand(8, 13), grow: 30, life: 0.8, col: '#ddd', alpha: 0.5 }); P.add({ kind: 'glow', x: m.x - Math.cos(m.a) * 16, y: m.y - Math.sin(m.a) * 16, size: 14, life: 0.1, col: '#ff8030' }); }
        let boom = m.life <= 0 || !!cellAt(m.x, m.y);
        for (const t of tanks) if (t.alive && (t.i !== m.owner || m.life < 3.6) && dist(t.x, t.y, m.x, m.y) < TANK_R + 10) boom = true;
        if (boom) {
          m.life = 0; explosion(m.x, m.y, 0.8, m.owner); Audio2.sfx('boom'); FX.shake(12, 0.3);
          for (const t of tanks) if (t.alive && dist(t.x, t.y, m.x, m.y) < 95) damageTank(t, 1, Math.atan2(t.y - m.y, t.x - m.x));
          const [c0, r0] = cellRC(m.x, m.y);
          for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) { if (dist(OX + (c + 0.5) * T, OY + (r + 0.5) * T, m.x, m.y) < 100) damageCrate(c, r, 2); }
        }
      }
      missiles = missiles.filter(m => m.life > 0);
      // 勝ち負け
      if (roundOver === null && !ended) {
        const alive = tanks.filter(t => t.alive || t.respawnT > 0);
        if (alive.length <= 1) { endT += dt; if (endT > 1.4) { const al = tanks.filter(t => t.alive || t.respawnT > 0); roundOver = al.length ? al[0].i : -1; } } else endT = 0;
      }
    }
    function treadMark(t) {
      const g = decalG, c = Math.cos(t.a), s = Math.sin(t.a);
      g.save(); g.translate(t.x - OX, t.y - OY); g.rotate(t.a); g.fillStyle = 'rgba(40,30,20,0.12)';
      g.fillRect(-30, -27, 8, 10); g.fillRect(-30, 17, 8, 10); g.restore();
    }

    // ---- 描画 ----
    function drawTank(g, t) {
      const im = IMG[TANK_IMG[t.i]]; if (!im) return;
      const w = 132, h = w * im.height / im.width, px = w * 0.4;
      const rk = t.recoil * 5;
      g.save(); g.translate(t.x, t.y); g.rotate(t.a);
      // 影
      const sh = tinted(im, '#000', 6);
      g.globalAlpha = 0.5; g.drawImage(sh, -px - sh.pad * w / im.width + 7, -h / 2 - sh.pad * h / im.height + 9, sh.width * w / im.width, sh.height * h / im.height);
      g.globalAlpha = t.alive ? 1 : 0;
      if (!t.alive) { g.restore(); return; }
      if (t.inv > 0 && Math.floor(t.inv * 20) % 2 === 0) g.globalAlpha = 0.55;
      g.drawImage(im, -px - rk, -h / 2, w, h);
      if (t.flash > 0) { g.globalAlpha = t.flash / 0.25; g.drawImage(tinted(im, '#fff'), -px - rk, -h / 2, w, h); }
      g.restore();
      // シールド
      if (t.shield > 0) {
        const k = 0.6 + 0.4 * Math.sin(performance.now() / 120);
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(t.x, t.y, 40, t.x, t.y, 64); gr.addColorStop(0, 'rgba(80,220,255,0)'); gr.addColorStop(0.8, `rgba(80,220,255,${0.35 * k})`); gr.addColorStop(1, 'rgba(80,220,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(t.x, t.y, 64, 0, TAU); g.fill();
        g.strokeStyle = `rgba(160,240,255,${0.6 * k})`; g.lineWidth = 2;
        for (let i = 0; i < 6; i++) { const a = performance.now() / 600 + i * TAU / 6; g.beginPath(); g.arc(t.x, t.y, 58, a, a + 0.6); g.stroke(); }
        g.restore();
      }
      // 足もとの色リング
      g.save(); g.globalAlpha = 0.85; g.strokeStyle = P_COL[t.i]; g.lineWidth = 4;
      g.beginPath(); g.arc(t.x, t.y, 50, t.a + 0.6, t.a + TAU - 0.6); g.stroke(); g.restore();
      // 体力の点
      for (let i = 0; i < HPMAX; i++) {
        const sp = Math.min(22, 170 / HPMAX), x = t.x - (HPMAX - 1) * sp / 2 + i * sp, y = t.y - 62;
        g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fillStyle = i < t.hp ? P_COL[t.i] : 'rgba(0,0,0,0.45)'; g.fill();
        g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
      }
      if (t.pickText) text(g, t.pickText.s + '!', t.x, t.y - 90 - t.pickText.t * 30, { size: 30, col: '#fff', stroke: 6, strokeCol: '#000', alpha: 1 - t.pickText.t / 1.2 });
      if (t.charge > 0) { g.save(); g.globalCompositeOperation = 'lighter'; const [mx, my] = muzzle(t, 66); g.globalAlpha = 1 - t.charge / 0.5; g.drawImage(glowSprite('#c070ff'), mx - 40, my - 40, 80, 80); g.restore(); }
    }
    function draw(g) {
      g.drawImage(staticLayer, 0, 0);
      g.drawImage(decal, OX, OY);
      // ブロックの影
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const cell = map[r][c]; if (!cell) continue;
        const im = IMG[cell.k === 'steel' ? 'steel' : 'crate']; if (!im) continue;
        const sh = tinted(im, '#000', 8), x = OX + c * T, y = OY + r * T;
        g.globalAlpha = 0.45; g.drawImage(sh, x - 8 * T / im.width * 2 + 10, y - 8 * T / im.height * 2 + 12, sh.width * T / im.width, sh.height * T / im.height); g.globalAlpha = 1;
      }
      // アイテム
      for (const it of items) {
        const im = IMG['it_' + it.k], bob = Math.sin(it.t * 4) * 5, fade = it.life - it.t < 2 ? (Math.floor(it.t * 10) % 2 ? 0.4 : 1) : 1;
        const sc = Math.min(1, easeOutBack(Math.min(1, it.t * 3)));
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * fade; g.drawImage(glowSprite(ITEM_COL[it.k]), it.x - 55, it.y - 55, 110, 110); g.restore();
        g.save(); g.globalAlpha = 0.35 * fade; g.fillStyle = '#000'; g.beginPath(); g.ellipse(it.x + 6, it.y + 26, 24, 8, 0, 0, TAU); g.fill(); g.restore();
        if (im) { g.save(); g.globalAlpha = fade; g.translate(it.x, it.y - 6 + bob); g.scale(sc * Math.cos(it.t * 2) * 0.15 + sc * 0.85, sc); g.drawImage(im, -32, -32, 64, 64); g.restore(); }
      }
      for (const t of tanks) if (!t.alive) drawTank(g, t);
      P.draw(g, 0);
      for (const t of tanks) if (t.alive) drawTank(g, t);
      // ブロック
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const cell = map[r][c]; if (!cell) continue;
        let im = cell.k === 'steel' ? IMG.steel : cell.hp < 2 ? IMG.crate_dmg : IMG.crate; if (!im) continue;
        let x = OX + c * T, y = OY + r * T;
        if (cell.shake > 0) { cell.shake -= 1 / 60; x += rand(-3, 3); y += rand(-3, 3); }
        g.drawImage(im, x, y, T, T);
      }
      // たま
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const b of bullets) {
        const col = P_COL[b.owner];
        for (let i = 0; i < b.trail.length; i++) { const [x, y] = b.trail[i], k = i / b.trail.length; g.globalAlpha = k * 0.5; g.drawImage(glowSprite(col), x - 14 * k, y - 14 * k, 28 * k, 28 * k); }
        g.globalAlpha = 1; g.drawImage(glowSprite(col), b.x - 26, b.y - 26, 52, 52);
        g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, 5, 0, TAU); g.fill();
      }
      // ミサイル
      for (const m of missiles) {
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        g.save(); g.translate(m.x, m.y); g.rotate(m.a);
        g.fillStyle = '#ddd'; roundRect(g, -14, -5, 26, 10, 5); g.fill(); g.fillStyle = '#e33'; g.beginPath(); g.moveTo(12, -5); g.lineTo(20, 0); g.lineTo(12, 5); g.fill();
        g.fillStyle = '#888'; g.fillRect(-15, -8, 6, 16);
        g.restore();
        g.globalCompositeOperation = 'lighter'; g.drawImage(glowSprite('#ff7020'), m.x - Math.cos(m.a) * 18 - 22, m.y - Math.sin(m.a) * 18 - 22, 44, 44);
      }
      // レーザー
      for (const b of beams) {
        const k = 1 - b.t / b.life;
        for (const [lw, col, al] of [[34 * k, '#8030ff', 0.35], [16 * k, '#c080ff', 0.7], [6 * k, '#ffffff', 1]]) {
          g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round';
          g.beginPath(); b.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
        }
      }
      g.restore();
      P.draw(g, 1);
      for (const t of tanks) if (t.alive) playerTag(g, t.i, t.x, t.y - 70, game.match);
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      // 上のバー
      const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, 'rgba(8,10,16,0.95)'); gr.addColorStop(1, 'rgba(8,10,16,0.75)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 60);
      if (N > 2) { drawHudMulti(g, M); return; }
      for (let p = 0; p < 2; p++) {
        const t = tanks[p], left = p === 0;
        const x0 = left ? 30 : W - 30, dir = left ? 1 : -1;
        const name = pname(opt, p);
        text(g, name, x0, 31, { size: 34, en: true, col: P_COL[p], align: left ? 'left' : 'right' });
        let hx0 = 110;
        if (LIVES > 1) { livesBadge(g, x0 + dir * 100, 30, left, IMG[TANK_IMG[p]], Math.max(0, t.lives), P_COL_LIGHT[p]); hx0 += 100; }
        const hearts = HPMAX > 5 ? 1 : HPMAX;
        for (let i = 0; i < hearts; i++) {
          const hx = x0 + dir * (hx0 + i * 40);
          g.save(); g.translate(hx, 30); g.scale(1, 1);
          g.fillStyle = i < t.hp ? P_COL[p] : 'rgba(255,255,255,0.12)';
          g.beginPath(); g.moveTo(0, 12); g.bezierCurveTo(-26, -6, -10, -22, 0, -9); g.bezierCurveTo(10, -22, 26, -6, 0, 12); g.fill();
          g.restore();
        }
        if (HPMAX > 5) text(g, t.hp + '/' + HPMAX, x0 + dir * (hx0 + 28), 31, { size: 28, en: true, align: left ? 'left' : 'right' });
        const sx = x0 + dir * (hx0 + 40 + (HPMAX > 5 ? 110 : HPMAX * 40));
        if (t.sp) { const im = IMG['it_' + t.sp.k]; if (im) g.drawImage(im, sx - 22, 8, 44, 44); text(g, '×' + t.sp.n, sx + dir * 40, 31, { size: 28, en: true, align: left ? 'left' : 'right' }); }
        if (t.shield > 0) { const im = IMG.it_shield; if (im) g.drawImage(im, sx + dir * 100 - 18, 12, 36, 36); }
        if (t.speedT > 0) { const im = IMG.it_speed; if (im) g.drawImage(im, sx + dir * 145 - 18, 12, 36, 36); }
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => W / 2 + (left ? -1 : 1) * (150 + i * 34), 30, 11);
      }
      const rem = Math.max(0, SUDDEN_T - roundT);
      if (SUDDEN_T) text(g, sudden ? 'サドンデス!' : Math.ceil(rem) + '', W / 2, 31, { size: sudden ? 30 : 40, en: !sudden, col: sudden || rem < 10 ? '#ff5050' : '#fff' });
    }
    // 3〜4人のときの上のバー: 左から順に並べ、残り時間は右はし
    function drawHudMulti(g, M) {
      const sw = (W - 220) / N;
      for (let p = 0; p < N; p++) {
        const t = tanks[p], x0 = 24 + p * sw;
        g.globalAlpha = t.alive || t.respawnT > 0 ? 1 : 0.4;
        roundRect(g, x0 - 8, 6, sw - 24, 48, 14); g.fillStyle = P_COL[p] + '22'; g.fill(); g.strokeStyle = P_COL[p] + '88'; g.lineWidth = 2; g.stroke();
        text(g, pname(opt, p), x0 + 8, 31, { size: 28, en: true, col: P_COL[p], align: 'left', maxW: 96 });
        const hs = HPMAX > 3 ? 20 : 30, hearts = HPMAX > 5 ? 1 : HPMAX;
        for (let i = 0; i < hearts; i++) {
          g.save(); g.translate(x0 + 128 + i * hs, 30); g.scale(hs / 40, hs / 40);
          g.fillStyle = i < t.hp ? P_COL[p] : 'rgba(255,255,255,0.12)';
          g.beginPath(); g.moveTo(0, 12); g.bezierCurveTo(-26, -6, -10, -22, 0, -9); g.bezierCurveTo(10, -22, 26, -6, 0, 12); g.fill(); g.restore();
        }
        let ix = x0 + 138 + hearts * hs;
        if (HPMAX > 5) { text(g, '' + t.hp, ix - 4, 31, { size: 22, en: true, align: 'left' }); ix += 30; }
        if (LIVES > 1) { livesBadge(g, ix - 14, 30, true, IMG[TANK_IMG[p]], Math.max(0, t.lives), P_COL_LIGHT[p]); ix += 78; }
        if (t.sp) { const im = IMG['it_' + t.sp.k]; if (im) g.drawImage(im, ix - 18, 12, 36, 36); text(g, '×' + t.sp.n, ix + 22, 31, { size: 22, en: true, align: 'left' }); ix += 60; }
        if (t.shield > 0 && IMG.it_shield) { g.drawImage(IMG.it_shield, ix - 15, 15, 30, 30); ix += 34; }
        const rn = game.rounds <= 3 ? game.rounds : 3;
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => x0 + sw - 50 - (rn - 1 - i) * 24, 30, 8, 3);
        g.globalAlpha = 1;
      }
      const rem = Math.max(0, SUDDEN_T - roundT);
      if (SUDDEN_T) text(g, sudden ? 'サドンデス!' : Math.ceil(rem) + '', W - 100, 31, { size: sudden ? 28 : 40, en: !sudden, col: sudden || rem < 10 ? '#ff5050' : '#fff', maxW: 180 });
    }
    game.dbg = () => ({ tanks, bullets, items, missiles });
    game.resetRound(0);
    return game;
  }

  // ===== COM の頭脳 =====
  class TankAI {
    constructor() { this.out = { x: 0, y: 0, a: false, pa: false, pb: false }; this.re = 0; this.path = null; this.dodge = 0; this.dodgeDir = 1; this.wander = 0; this.aimJitter = 0; }
    think(dt, me, foe, W_) {
      const o = this.out; o.pa = false; o.pb = false; o.x = 0; o.y = 0;
      const { cellAt, lineClear, solidAt, OX, OY, T, COLS, ROWS, bullets, items, map } = W_;
      this.re -= dt;
      // よける
      for (const b of bullets) {
        if (b.owner === me.i && b.bounces === 0) continue;
        const rx = me.x - b.x, ry = me.y - b.y, v = Math.hypot(b.vx, b.vy);
        const along = (rx * b.vx + ry * b.vy) / v; if (along < 0 || along > 330) continue;
        const perp = (rx * b.vy - ry * b.vx) / v;
        if (Math.abs(perp) < 48) { this.dodge = 0.35; this.dodgeDir = perp > 0 ? 1 : -1; this.dodgeVec = [b.vy / v * this.dodgeDir, -b.vx / v * this.dodgeDir]; }
      }
      if (this.dodge > 0) { this.dodge -= dt; o.x = this.dodgeVec[0]; o.y = this.dodgeVec[1]; }
      const see = foe.alive && lineClear(me.x, me.y, foe.x, foe.y, 16);
      if (see && this.dodge <= 0) {
        const ang = Math.atan2(foe.y - me.y, foe.x - me.x) + this.aimJitter;
        const d = angDiff(me.a, ang);
        const dd = dist(me.x, me.y, foe.x, foe.y);
        // 向きを合わせる(遠すぎたら近づく)
        o.x = Math.cos(ang) * (Math.abs(d) > 0.5 ? 1 : 0.15); o.y = Math.sin(ang) * (Math.abs(d) > 0.5 ? 1 : 0.15);
        if (dd > 520) { o.x = Math.cos(ang); o.y = Math.sin(ang); }
        if (Math.abs(d) < 0.12 && this.re <= 0) { o.pa = true; this.re = this.strong ? rand(0.16, 0.32) : rand(0.3, 0.6); this.aimJitter = this.strong ? rand(-0.02, 0.02) : rand(-0.08, 0.08); if (me.sp && Math.random() < 0.5) o.pb = true; }
        return o;
      }
      if (this.dodge > 0) return o;
      // 道をさがす(木箱も通れるものとして、ふさがっていたら撃つ)
      const [mc, mr] = [Math.floor((me.x - OX) / T), Math.floor((me.y - OY) / T)];
      let goal = [Math.floor((foe.x - OX) / T), Math.floor((foe.y - OY) / T)];
      const near = items.filter(it => dist(it.x, it.y, me.x, me.y) < 420)[0];
      if (near) goal = [Math.floor((near.x - OX) / T), Math.floor((near.y - OY) / T)];
      const prev = new Map(), q = [[goal[0], goal[1]]]; prev.set(goal[1] * COLS + goal[0], null);
      while (q.length) {
        const [c, r] = q.shift(); if (c === mc && r === mr) break;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
          const cell = map[nr][nc]; if (cell && cell.k === 'steel') continue;
          const k = nr * COLS + nc; if (prev.has(k)) continue; prev.set(k, [c, r]); q.push([nc, nr]);
        }
      }
      const nx = prev.get(mr * COLS + mc);
      if (nx) {
        const tx = OX + (nx[0] + 0.5) * T, ty = OY + (nx[1] + 0.5) * T;
        const ang = Math.atan2(ty - me.y, tx - me.x);
        o.x = Math.cos(ang); o.y = Math.sin(ang);
        const cell = map[nx[1]][nx[0]];
        if (cell && cell.k === 'crate') { const d = angDiff(me.a, ang); o.x *= 0.2; o.y *= 0.2; if (Math.abs(d) < 0.15 && this.re <= 0) { o.pa = true; this.re = 0.35; } }
      } else { o.x = Math.cos(me.a); o.y = Math.sin(me.a); }
      return o;
    }
  }
  return {
    create, name: 'タンク・デュエル', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 3 },
      { key: 'lives', label: '残機(ふっかつ できる)', num: [1, 9], unit: 'き', def: 1 },
      { key: 'hp', label: '体力', num: [1, 10], def: 3 },
      { key: 'bounce', label: 'たまが はねる回数', num: [0, 6], unit: '回', zero: 'なし', def: 2 },
      { key: 'items', label: 'アイテム', opts: [[0, 'なし'], [1, 'ふつう'], [2, 'たくさん']], def: 1 },
      { key: 'sudden', label: 'サドンデス', opts: [[45, '45秒'], [75, '75秒'], [120, '120秒'], [0, 'なし']], def: 75 },
    ],
  };
})();
