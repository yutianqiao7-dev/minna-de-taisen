// ===== ゲーム2: ボム・パニック (マス目で爆弾をしかけ合う) =====
'use strict';
GAMES.bomb = (() => {
  const COLS = 15, ROWS = 11, TW = 112, TH = 72, OX = (W - COLS * TW) / 2, OY = 206;
  const FUSE = 2.5, FLAME_T = 0.6;
  const ITEM_KINDS = ['fire', 'bomb', 'speed', 'kick'];
  const ITEM_COL = { fire: '#ff5a2a', bomb: '#4a8cff', speed: '#ffd23a', kick: '#b45cff' };
  const ITEM_NAME = { fire: '火力アップ', bomb: 'ボム+1', speed: 'スピード', kick: 'キック' };

  function create(opt) {
    const P = new Particles();
    let grid, items, bombs, flames, players, roundT, roundOver, endT, sudden, fallQ, fallT, falling, floorLayer;
    const N = opt.n, PRE = ['r_', 'b_', 'g_', 'y_'];
    const R = opt.rules || {}, SUDDEN_AT = R.sudden ?? 90, ITEMS_ON = R.items ?? 1, LIVES = R.lives || 1;
    const ais = opt.com.map(c => c ? comLevel(new BombAI(), R.com) : null);
    const nearestFoe = me => { let best = null, bd = 1e9; for (const o of players) { if (o === me || !o.alive) continue; const d = Math.abs(o.x - me.x) + Math.abs(o.y - me.y); if (d < bd) { bd = d; best = o; } } return best || me; };

    // ---- 床(芝生)を一度だけ描く ----
    floorLayer = makeCanvas(W, H);
    (() => {
      const g = floorLayer.getContext('2d');
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#16243a'); bg.addColorStop(1, '#0a111d');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      if (IMG.grass) { g.fillStyle = g.createPattern(IMG.grass, 'repeat'); g.fillRect(OX, OY, COLS * TW, ROWS * TH); }
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        g.fillStyle = (r + c) % 2 ? 'rgba(10,40,0,0.16)' : 'rgba(255,255,200,0.05)'; g.fillRect(OX + c * TW, OY + r * TH, TW, TH);
      }
      // 芝の細かい葉
      for (let i = 0; i < 9000; i++) {
        const x = OX + Math.random() * COLS * TW, y = OY + Math.random() * ROWS * TH;
        const l = rand(3, 8), a = rand(-0.5, 0.5) - Math.PI / 2;
        g.strokeStyle = `hsla(${rand(85, 115)},${rand(45, 65)}%,${rand(30, 60)}%,${rand(0.2, 0.5)})`; g.lineWidth = rand(1, 2);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      // まわりを少し暗く
      const vg = g.createRadialGradient(W / 2, OY + ROWS * TH / 2, 300, W / 2, OY + ROWS * TH / 2, 1000);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)'); g.fillStyle = vg; g.fillRect(OX, OY, COLS * TW, ROWS * TH);
      // 外まわりのふち
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 8; g.strokeRect(OX - 4, OY - 4, COLS * TW + 8, ROWS * TH + 40);
    })();

    const game = {
      title: 'ボム・パニック', sub: 'ばくだんで ブロックをこわして、相手をふきとばせ!', rounds: R.rounds || 3, bgm: 'bomb',
      rule: (N > 2 ? '最後まで のこった人がラウンドの勝ち。' : '') + `先に${R.rounds || 3}ラウンド取った人の勝ち!` + (SUDDEN_AT ? `  ${SUDDEN_AT}秒たつと ブロックが ふってくる` : '') + (LIVES > 1 ? `  残機${LIVES}(${LIVES - 1}回 ふっかつ できる)` : ''),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, 'いどう'], [K.a, 'ばくだんを おく'], [K.b, 'ばくだんを ける(キック)'], ['アイテム', '火力・ボム数・足・キック']];
      },
      portrait(g, p, x, y) { const im = IMG[PRE[p] + 'front']; if (im) g.drawImage(im, x - 45, y - 58, 90, 115); },
      resetRound(n) {
        grid = []; items = []; bombs = []; flames = []; P.clear();
        for (let r = 0; r < ROWS; r++) { grid.push([]); for (let c = 0; c < COLS; c++) {
          let k = null;
          if (r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1 || (r % 2 === 0 && c % 2 === 0)) k = 'stone';
          else if (Math.random() < 0.64) k = 'brick';
          grid[r].push(k ? { k, item: null, burn: 0 } : null);
        } }
        const spawns = [[1, 1], [COLS - 2, ROWS - 2], [1, ROWS - 2], [COLS - 2, 1]].slice(0, N);
        for (const [c, r] of spawns) for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]]) {
          const cc = c + dc, rr = r + dr; if (grid[rr] && grid[rr][cc] && grid[rr][cc].k === 'brick') grid[rr][cc] = null;
        }
        // アイテムをブロックの下にかくす(左右で同じ数になるように点対称に)
        const bricks = [];
        for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) if (grid[r][c] && grid[r][c].k === 'brick') bricks.push([c, r]);
        const want = N > 2 ? { fire: 9, bomb: 9, speed: 6, kick: 3 } : { fire: 7, bomb: 7, speed: 5, kick: 2 };
        for (const k in want) want[k] = Math.round(want[k] * [0, 1, 1.8][ITEMS_ON]);
        if (R.kick) want.kick = 0;
        const pool = []; for (const k in want) for (let i = 0; i < want[k]; i++) pool.push(k);
        bricks.sort(() => Math.random() - 0.5);
        for (const [c, r] of bricks) { if (!pool.length) break; if (!grid[r][c].item) grid[r][c].item = pool.pop(); }
        players = Array.from({ length: N }, (_, i) => ({ i, x: spawns[i][0] + 0.5, y: spawns[i][1] + 0.5, alive: true, range: R.fire || 2, max: R.bombs || 1, speed: 3.6, kick: !!R.kick, dir: i ? 'left' : 'right', walk: 0, moving: false, deadT: 0, inv: 0, pick: null, lives: LIVES, respawnT: 0 }));
        players.forEach(p => p.dir = (p.i === 0 || p.i === 3) ? 'down' : 'up');
        roundT = 0; roundOver = null; endT = 0; sudden = false; fallQ = spiralOrder(); fallT = 0; falling = [];
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); },
      updateIntro(dt) { P.update(dt); for (const p of players) p.walk += dt * 2; },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };
    function spiralOrder() {
      const out = []; let c0 = 1, r0 = 1, c1 = COLS - 2, r1 = ROWS - 2;
      while (c0 <= c1 && r0 <= r1) {
        for (let c = c0; c <= c1; c++) out.push([c, r0]);
        for (let r = r0 + 1; r <= r1; r++) out.push([c1, r]);
        if (r0 < r1) for (let c = c1 - 1; c >= c0; c--) out.push([c, r1]);
        if (c0 < c1) for (let r = r1 - 1; r > r0; r--) out.push([c0, r]);
        c0++; r0++; c1--; r1--;
      }
      return out.filter(([c, r]) => !(r % 2 === 0 && c % 2 === 0));
    }

    // ---- ヘルパー ----
    const sx = c => OX + c * TW, sy = r => OY + r * TH;
    const blockAt = (c, r) => (c < 0 || r < 0 || c >= COLS || r >= ROWS) ? { k: 'stone' } : grid[r][c];
    const bombAt = (c, r) => bombs.find(b => b.c === c && b.r === r && !b.slide) || bombs.find(b => b.c === c && b.r === r);
    function solidFor(p, c, r) {
      if (blockAt(c, r)) return true;
      const b = bombAt(c, r); if (b && !(p && b.pass.has(p.i))) return true;
      return false;
    }
    const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

    // ---- 移動(マスの通路にそって、角ではすべるように曲がる) ----
    function moveAxis(p, dx, dy, amt) {
      if (dx) {
        const c = Math.floor(p.x), r = Math.floor(p.y), off = p.y - (r + 0.5);
        const front = solidFor(p, c + dx, r);
        const beforeCenter = dx > 0 ? p.x < c + 0.5 - 1e-6 : p.x > c + 0.5 + 1e-6;
        if (!front || beforeCenter) {
          const al = Math.min(Math.abs(off), amt); p.y -= Math.sign(off) * al; let rest = amt - al;
          if (Math.abs(p.y - (r + 0.5)) > 1e-4) rest = Math.min(rest, Math.abs(c + 0.5 - p.x));
          let nx = p.x + dx * (rest + (al > 0 && rest === 0 ? 0 : 0));
          if (front) nx = dx > 0 ? Math.min(nx, c + 0.5) : Math.max(nx, c + 0.5);
          p.x = nx; return rest > 0 || al > 0;
        }
        if (tryKick(p, c + dx, r, dx, 0)) return false;
        if (off > 0.08 && !solidFor(p, c + dx, r + 1) && !solidFor(p, c, r + 1)) { p.y += Math.min(amt, 0.5 - off + 0.01); return true; }
        if (off < -0.08 && !solidFor(p, c + dx, r - 1) && !solidFor(p, c, r - 1)) { p.y -= Math.min(amt, 0.5 + off + 0.01); return true; }
        // 中心にそろえる
        if (Math.abs(off) > 0) { p.y -= Math.sign(off) * Math.min(Math.abs(off), amt); }
        return false;
      } else {
        const c = Math.floor(p.x), r = Math.floor(p.y), off = p.x - (c + 0.5);
        const front = solidFor(p, c, r + dy);
        const beforeCenter = dy > 0 ? p.y < r + 0.5 - 1e-6 : p.y > r + 0.5 + 1e-6;
        if (!front || beforeCenter) {
          const al = Math.min(Math.abs(off), amt); p.x -= Math.sign(off) * al; let rest = amt - al;
          if (Math.abs(p.x - (c + 0.5)) > 1e-4) rest = Math.min(rest, Math.abs(r + 0.5 - p.y));
          let ny = p.y + dy * rest;
          if (front) ny = dy > 0 ? Math.min(ny, r + 0.5) : Math.max(ny, r + 0.5);
          p.y = ny; return rest > 0 || al > 0;
        }
        if (tryKick(p, c, r + dy, 0, dy)) return false;
        if (off > 0.08 && !solidFor(p, c + 1, r + dy) && !solidFor(p, c + 1, r)) { p.x += Math.min(amt, 0.5 - off + 0.01); return true; }
        if (off < -0.08 && !solidFor(p, c - 1, r + dy) && !solidFor(p, c - 1, r)) { p.x -= Math.min(amt, 0.5 + off + 0.01); return true; }
        if (Math.abs(off) > 0) { p.x -= Math.sign(off) * Math.min(Math.abs(off), amt); }
        return false;
      }
    }
    function tryKick(p, c, r, dx, dy) {
      if (!p.kick) return false;
      const b = bombAt(c, r); if (!b || b.slide) return false;
      if (blockAt(c + dx, r + dy) || bombAt(c + dx, r + dy)) return false;
      b.slide = [dx, dy]; b.fx = c + 0.5; b.fy = r + 0.5; Audio2.sfx('kick');
      P.add({ kind: 'ring', x: sx(c + 0.5), y: sy(r + 0.5), size: 10, grow: 160, life: 0.25, col: '#fff', lw: 5 });
      return true;
    }

    // ---- 爆弾 ----
    function placeBomb(p) {
      const c = Math.floor(p.x), r = Math.floor(p.y);
      if (bombs.filter(b => b.owner === p.i).length >= p.max) return;
      if (bombAt(c, r) || blockAt(c, r)) return;
      const pass = new Set(); for (const q of players) if (q.alive && Math.floor(q.x) === c && Math.floor(q.y) === r) pass.add(q.i);
      bombs.push({ c, r, t: FUSE, owner: p.i, range: p.range, pass, slide: null, fx: c + 0.5, fy: r + 0.5, born: 0 });
      Audio2.sfx('place');
    }
    function explode(b) {
      if (b.done) return; b.done = true;
      bombs = bombs.filter(x => x !== b);
      const c = Math.floor(b.fx), r = Math.floor(b.fy);
      addFlame(c, r, 'center');
      const x = sx(c + 0.5), y = sy(r + 0.5);
      for (const [dname, [dx, dy]] of Object.entries(DIRS)) {
        for (let i = 1; i <= b.range; i++) {
          const cc = c + dx * i, rr = r + dy * i;
          const bl = blockAt(cc, rr);
          if (bl && bl.k === 'stone') break;
          if (bl && bl.k === 'brick') { if (!bl.burn) breakBrick(cc, rr); addFlame(cc, rr, 'end', dname); break; }
          const it = items.find(t => t.c === cc && t.r === rr);
          if (it && it.t > 0.4) { items = items.filter(t => t !== it); burnItem(it); addFlame(cc, rr, 'end', dname); break; }
          const ob = bombs.find(o => Math.floor(o.fx) === cc && Math.floor(o.fy) === rr);
          if (ob) { ob.t = Math.min(ob.t, 0.06); }
          addFlame(cc, rr, i === b.range ? 'end' : 'arm', dname);
        }
      }
      Audio2.sfx('boom', 0.06); FX.shake(10, 0.3);
      P.add({ kind: 'glow', x, y, size: 160, life: 0.25, col: '#ffcf70' });
      P.add({ kind: 'ring', x, y, size: 20, grow: 600, life: 0.35, col: '#ffd090', lw: 12 });
      for (let i = 0; i < 12; i++) { const a = rand(0, TAU), v = rand(40, 160); P.add({ kind: 'smoke', x, y: y - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 40, drag: 0.04, size: rand(26, 44), grow: 40, life: rand(1, 1.8), col: '#3a3430', alpha: 0.6, fadeIn: 0.2 }); }
    }
    function addFlame(c, r, type, dir) {
      const ex = flames.find(f => f.c === c && f.r === r);
      if (ex) { ex.t = FLAME_T; if (type === 'center' || ex.type === 'end') { ex.type = type === 'center' ? 'center' : ex.type; } if (ex.dir && dir && ex.dir !== dir && ((DIRS[ex.dir][0] !== 0) !== (DIRS[dir][0] !== 0))) ex.type = 'center'; return; }
      flames.push({ c, r, t: FLAME_T, type, dir });
    }
    function breakBrick(c, r) {
      const bl = grid[r][c]; bl.burn = 0.5;
      const im = IMG.brick, x = sx(c + 0.5), y = sy(r + 0.5);
      for (let i = 0; i < 14; i++) P.add({ kind: 'debris', x: x + rand(-40, 40), y: y + rand(-30, 20), vx: rand(-300, 300), vy: rand(-520, -120), g: 1500, floor: y + rand(20, 40), drag: 0.02, vr: rand(-14, 14), size: rand(12, 26), life: rand(0.8, 1.3), img: im, sx: rand(0, 220), sy: rand(0, 180), sw: 50, sh: 28 });
    }
    function burnItem(it) {
      const x = sx(it.c + 0.5), y = sy(it.r + 0.5);
      for (let i = 0; i < 10; i++) P.add({ kind: 'spark', x, y, vx: rand(-300, 300), vy: rand(-400, 0), g: 600, size: 3, life: 0.5, col: ITEM_COL[it.k] });
    }
    function killPlayer(p, force) {
      if (!p.alive || (p.inv > 0 && !force)) return; p.alive = false; p.deadT = 0;
      p.lives--; p.respawnT = p.lives > 0 ? 2.4 : 0;
      Audio2.sfx('death'); FX.shake(18, 0.5); FX.slowmo(0.35, 0.8); FX.flash(0.35, '#fff');
      const x = sx(p.x), y = sy(p.y);
      for (let i = 0; i < 30; i++) { const a = rand(0, TAU), v = rand(100, 600); P.add({ kind: 'glow', x, y: y - 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.06, size: rand(10, 22), life: rand(0.5, 1), col: P_COL[p.i] }); }
      P.add({ kind: 'ring', x, y: y - 40, size: 30, grow: 500, life: 0.5, col: P_COL_LIGHT[p.i], lw: 12 });
    }

    // 残機があれば あいている 安全なマスに もどってくる(しばらく むてき)
    function respawnPlayer(p) {
      const foes = players.filter(o => o !== p && o.alive), soon = new Set(fallQ.slice(0, 30).map(([c, r]) => c + ',' + r));
      for (const f of falling) soon.add(f.c + ',' + f.r);
      let best = null, bs = -1e9;
      for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) {
        if (grid[r][c] || soon.has(c + ',' + r) || flames.some(f => f.c === c && f.r === r)) continue;
        let danger = false;
        for (const b of bombs) { const bc = Math.floor(b.fx), br = Math.floor(b.fy); if ((bc === c && Math.abs(br - r) <= b.range + 1) || (br === r && Math.abs(bc - c) <= b.range + 1)) danger = true; }
        if (danger) continue;
        const free = Object.values(DIRS).filter(([dc, dr]) => !grid[r + dr][c + dc]).length;
        const d = foes.length ? Math.min(...foes.map(o => Math.abs(o.x - c - 0.5) + Math.abs(o.y - r - 0.5))) : 0;
        const sc = Math.min(d, 9) + free * 1.5 + Math.random() * 0.5;
        if (sc > bs) { bs = sc; best = [c, r]; }
      }
      if (!best) { p.respawnT = 0.5; return; }
      Object.assign(p, { x: best[0] + 0.5, y: best[1] + 0.5, alive: true, deadT: 0, respawnT: 0, inv: 2.5, moving: false, dir: 'down' });
      Audio2.sfx('power');
      const x = sx(p.x), y = sy(p.y);
      P.add({ kind: 'ring', x, y: y - 40, size: 130, grow: -110, life: 0.45, col: P_COL_LIGHT[p.i], lw: 10 });
      P.add({ kind: 'glow', x, y: y - 40, size: 170, life: 0.4, col: P_COL[p.i] });
      p.pick = { s: 'ふっかつ', t: 0, col: P_COL[p.i] };
    }

    // ---- 1フレーム ----
    function step(dt, ended) {
      roundT += dt; P.update(dt);
      // ブロックがふってくる
      if (!ended && SUDDEN_AT && roundT > SUDDEN_AT) {
        if (!sudden) { sudden = true; Audio2.sfx('warn'); FX.flash(0.25, '#ff2020'); }
        fallT -= dt;
        if (fallT <= 0 && fallQ.length) {
          fallT = 0.22; const [c, r] = fallQ.shift();
          falling.push({ c, r, t: 0 });
        }
      }
      for (const f of falling) {
        f.t += dt;
        if (f.t >= 0.55 && !f.landed) {
          f.landed = true; grid[f.r][f.c] = { k: 'stone', item: null, burn: 0 };
          items = items.filter(it => !(it.c === f.c && it.r === f.r));
          for (const b of bombs) if (Math.floor(b.fx) === f.c && Math.floor(b.fy) === f.r) b.t = 0;
          for (const p of players) if (p.alive && Math.floor(p.x) === f.c && Math.floor(p.y) === f.r) killPlayer(p, true);
          Audio2.sfx('fall', 0.05); FX.shake(5, 0.15);
          for (let i = 0; i < 6; i++) P.add({ kind: 'smoke', x: sx(f.c + 0.5) + rand(-50, 50), y: sy(f.r + 1), vx: rand(-80, 80), vy: rand(-30, 0), size: rand(16, 28), grow: 30, life: 0.8, col: '#bbb', alpha: 0.5 });
        }
      }
      falling = falling.filter(f => f.t < 0.7);
      // こわれ中のブロック
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const bl = grid[r][c];
        if (bl && bl.burn > 0) { bl.burn -= dt; if (bl.burn <= 0) { grid[r][c] = null; if (bl.item) items.push({ c, r, k: bl.item, t: 0 }); } }
      }
      for (const it of items) it.t += dt;
      // プレイヤー
      for (const p of players) {
        p.inv = Math.max(0, p.inv - dt);
        if (!p.alive && p.respawnT > 0 && !ended) { p.respawnT -= dt; if (p.respawnT <= 0) respawnPlayer(p); }
        if (!p.alive) { p.deadT += dt; continue; }
        let inp = pads[p.i];
        if (ais[p.i]) inp = ais[p.i].think(dt, p, nearestFoe(p), api);
        if (ended) inp = { x: 0, y: 0, pa: false, pb: false };
        let dx = 0, dy = 0;
        if (Math.abs(inp.x) > 0.35 || Math.abs(inp.y) > 0.35) {
          if (Math.abs(inp.x) >= Math.abs(inp.y)) dx = Math.sign(inp.x); else dy = Math.sign(inp.y);
          // 2方向おしているときは、通れる方を優先
          if (Math.abs(inp.x) > 0.35 && Math.abs(inp.y) > 0.35) {
            const c = Math.floor(p.x), r = Math.floor(p.y);
            const hx = Math.sign(inp.x), vy = Math.sign(inp.y);
            if (dx && solidFor(p, c + hx, r) && Math.abs(p.x - c - 0.5) < 0.05 && !solidFor(p, c, r + vy)) { dx = 0; dy = vy; }
            else if (dy && solidFor(p, c, r + vy) && Math.abs(p.y - r - 0.5) < 0.05 && !solidFor(p, c + hx, r)) { dy = 0; dx = hx; }
          }
        }
        p.moving = false;
        if (dx || dy) {
          p.dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
          p.moving = moveAxis(p, dx, dy, p.speed * dt);
          if (p.moving) { p.walk += dt * p.speed * 2.6; if (Math.random() < dt * 6) P.add({ kind: 'smoke', x: sx(p.x) + rand(-10, 10), y: sy(p.y) + 22, vx: -dx * 40, vy: -10, size: 8, grow: 20, life: 0.5, col: '#cfe8b0', alpha: 0.4, layer: 0 }); }
        }
        if (inp.pa) placeBomb(p);
        if (inp.pb && p.kick) {
          const [ddx, ddy] = DIRS[p.dir]; const c = Math.floor(p.x), r = Math.floor(p.y);
          const b = bombAt(c + ddx, r + ddy) || bombAt(c, r);
          if (b && !b.slide) { const bc = Math.floor(b.fx), br = Math.floor(b.fy); if (!blockAt(bc + ddx, br + ddy) && !bombAt(bc + ddx, br + ddy)) { b.slide = [ddx, ddy]; b.pass.clear(); Audio2.sfx('kick'); } }
        }
        // 爆弾の上から出たら、もう通れない
        for (const b of bombs) if (b.pass.has(p.i)) { if (Math.abs(p.x - (Math.floor(b.fx) + 0.5)) > 0.75 || Math.abs(p.y - (Math.floor(b.fy) + 0.5)) > 0.75) b.pass.delete(p.i); }
        // アイテム
        const c = Math.floor(p.x), r = Math.floor(p.y);
        for (const it of items) if (it.c === c && it.r === r && it.t > 0.1) {
          it.got = true; Audio2.sfx('pickup');
          if (it.k === 'fire') p.range = Math.min(8, p.range + 1);
          if (it.k === 'bomb') p.max = Math.min(8, p.max + 1);
          if (it.k === 'speed') p.speed = Math.min(6, p.speed + 0.5);
          if (it.k === 'kick') p.kick = true;
          p.pick = { s: ITEM_NAME[it.k], t: 0, col: ITEM_COL[it.k] };
          const x = sx(c + 0.5), y = sy(r + 0.5);
          P.add({ kind: 'ring', x, y, size: 10, grow: 260, life: 0.35, col: ITEM_COL[it.k], lw: 8 });
          for (let i = 0; i < 14; i++) P.add({ kind: 'glow', x: x + rand(-30, 30), y: y + rand(-20, 20), vy: rand(-260, -80), size: rand(8, 14), life: 0.6, col: ITEM_COL[it.k] });
        }
        items = items.filter(it => !it.got);
        if (p.pick) { p.pick.t += dt; if (p.pick.t > 1.2) p.pick = null; }
      }
      // 爆弾
      for (const b of [...bombs]) {
        b.born += dt;
        if (b.slide) {
          const [dx, dy] = b.slide, sp = 9 * dt;
          const c = Math.floor(b.fx), r = Math.floor(b.fy);
          const nc = c + dx, nr = r + dy;
          const atCenter = dx ? (dx > 0 ? b.fx >= c + 0.5 : b.fx <= c + 0.5) : (dy > 0 ? b.fy >= r + 0.5 : b.fy <= r + 0.5);
          const blocked = blockAt(nc, nr) || bombs.some(o => o !== b && Math.floor(o.fx) === nc && Math.floor(o.fy) === nr) || players.some(p => p.alive && Math.floor(p.x) === nc && Math.floor(p.y) === nr) || items.some(it => it.c === nc && it.r === nr);
          if (atCenter && blocked) { b.slide = null; b.fx = c + 0.5; b.fy = r + 0.5; Audio2.sfx('land'); }
          else { b.fx += dx * sp; b.fy += dy * sp; }
          b.c = Math.floor(b.fx); b.r = Math.floor(b.fy);
        }
        b.t -= dt;
        if (Math.random() < dt * 30) { const x = sx(b.fx) + 16, y = sy(b.fy) - 46; P.add({ kind: 'spark', x, y, vx: rand(-120, 120), vy: rand(-200, -40), g: 400, size: 2, life: 0.25, col: '#ffd060' }); }
        if (b.t <= 0) explode(b);
      }
      // 炎
      for (const f of flames) {
        f.t -= dt;
        if (Math.random() < dt * 22) P.add({ kind: 'glow', x: sx(f.c + 0.5) + rand(-35, 35), y: sy(f.r + 0.5) + rand(-25, 25), vy: rand(-120, -40), size: rand(14, 30), life: rand(0.2, 0.45), col: pick(['#ff7a1a', '#ffb43a', '#ff5010']) });
        for (const p of players) if (p.alive && Math.floor(p.x) === f.c && Math.floor(p.y) === f.r && f.t > 0.08) killPlayer(p);
      }
      flames = flames.filter(f => f.t > 0);
      // 勝ち負け
      if (roundOver === null && !ended) {
        const alive = players.filter(p => p.alive || p.respawnT > 0);
        if (alive.length <= 1) { endT += dt; if (endT > 1.6) roundOver = alive.length === 0 ? -1 : alive[0].i; }
      }
    }
    const api = { get grid() { return grid; }, get bombs() { return bombs; }, get flames() { return flames; }, get items() { return items; }, COLS, ROWS, FUSE, blockAt, DIRS };

    // ---- 描画 ----
    function drawPlayer(g, p) {
      const pre = PRE[p.i];
      const im = IMG[pre + (p.dir === 'up' ? 'back' : p.dir === 'down' ? 'front' : 'side')]; if (!im) return;
      const x = sx(p.x), y = sy(p.y) + 22;
      const h = 108, w = h * im.width / im.height;
      let bob = p.moving ? Math.abs(Math.sin(p.walk * Math.PI)) * 9 : Math.sin(performance.now() / 300 + p.i) * 1.5;
      let tilt = p.moving ? Math.sin(p.walk * Math.PI) * 0.07 : 0;
      let sc = 1, alpha = 1;
      if (!p.alive) { const k = Math.min(1, p.deadT / 0.8); tilt = p.deadT * 14; sc = 1 + k * 0.4; alpha = 1 - k; bob = k * 60; }
      if (alpha <= 0) return;
      if (p.alive && p.inv > 0 && Math.floor(p.inv * 12) % 2 === 0) alpha = 0.45;
      // 影
      g.save(); g.globalAlpha = 0.35 * alpha; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, y, Math.max(4, 34 - bob * 0.3), 11, 0, 0, TAU); g.fill(); g.restore();
      // 足もとのリング
      g.save(); g.globalAlpha = 0.9 * alpha; g.strokeStyle = P_COL[p.i]; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, 40, 14, 0, 0, TAU); g.stroke(); g.restore();
      g.save(); g.globalAlpha = alpha; g.translate(x, y - bob); g.rotate(tilt); g.scale(p.dir === 'right' ? -sc : sc, sc * (1 - (p.moving ? 0.04 * Math.cos(p.walk * TAU) : 0)));
      g.drawImage(im, -w / 2, -h, w, h);
      if (!p.alive) { g.globalAlpha = Math.min(1, p.deadT * 3) * alpha; g.drawImage(tinted(im, '#fff'), -w / 2, -h, w, h); }
      g.restore();
      if (p.pick) text(g, p.pick.s + '!', x, y - 130 - p.pick.t * 30, { size: 30, col: '#fff', stroke: 7, strokeCol: p.pick.col, alpha: 1 - p.pick.t / 1.2 });
    }
    function drawBomb(g, b) {
      const im = IMG.bomb; if (!im) return;
      const x = sx(b.fx), y = sy(b.fy) + 10;
      const urgency = 1 - b.t / FUSE, pulse = 1 + Math.sin(b.born * (8 + urgency * 26)) * (0.05 + urgency * 0.08);
      const app = Math.min(1, easeOutBack(Math.min(1, b.born * 5)));
      const s = 78 * pulse * app;
      g.save(); g.globalAlpha = 0.35; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, y + 22, 30, 10, 0, 0, TAU); g.fill(); g.restore();
      g.drawImage(im, x - s / 2, y - s * 0.62, s, s);
      if (urgency > 0.3) { g.save(); g.globalAlpha = (urgency - 0.3) * 0.9 * (0.5 + 0.5 * Math.sin(b.born * 30)); g.drawImage(tinted(im, '#ff3020'), x - s / 2, y - s * 0.62, s, s); g.restore(); }
      g.save(); g.globalCompositeOperation = 'lighter'; const f = 0.8 + Math.random() * 0.4;
      g.drawImage(glowSprite('#ffb030'), x + s * 0.2 - 18 * f, y - s * 0.6 - 18 * f, 36 * f, 36 * f); g.restore();
    }
    function drawFlame(g, f) {
      const x = sx(f.c + 0.5), y = sy(f.r + 0.5), k = f.t / FLAME_T, a = Math.min(1, k * 2.5);
      const fl = 0.85 + Math.random() * 0.3;
      g.globalAlpha = a * 0.62;
      const horiz = f.dir === 'left' || f.dir === 'right';
      if (f.type === 'center') {
        g.drawImage(glowSprite('#ff6a10'), x - 90 * fl, y - 80 * fl, 180 * fl, 160 * fl);
        g.drawImage(glowSprite('#ffd060'), x - 55 * fl, y - 50 * fl, 110 * fl, 100 * fl);
      } else {
        const n = 3;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n - 0.5;
          const px = x + (horiz ? t * TW : 0), py = y + (horiz ? 0 : t * TH);
          const shrink = f.type === 'end' && ((f.dir === 'right' && t > 0.2) || (f.dir === 'left' && t < -0.2) || (f.dir === 'down' && t > 0.2) || (f.dir === 'up' && t < -0.2)) ? 0.6 : 1;
          const s = 60 * fl * shrink;
          g.drawImage(glowSprite('#ff5a00'), px - s, py - s * 0.85, s * 2, s * 1.7);
          g.globalAlpha = a * 0.45; g.drawImage(glowSprite('#ffd060'), px - s * 0.45, py - s * 0.4, s * 0.9, s * 0.8); g.globalAlpha = a * 0.62;
        }
      }
      g.globalAlpha = 1;
    }
    function drawItem(g, it) {
      {
        const im = IMG['bi_' + it.k], x = sx(it.c + 0.5), y = sy(it.r + 0.5), bob = Math.sin(it.t * 4 + it.c) * 4;
        const s = 70 * Math.min(1, easeOutBack(Math.min(1, it.t * 3)));
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45 + 0.15 * Math.sin(it.t * 6); g.drawImage(glowSprite(ITEM_COL[it.k]), x - 60, y - 50, 120, 100); g.restore();
        g.save(); g.globalAlpha = 0.3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, y + 22, 26, 8, 0, 0, TAU); g.fill(); g.restore();
        if (im) g.drawImage(im, x - s / 2, y - s / 2 - 8 + bob, s, s);
      }
    }
    function draw(g) {
      g.drawImage(floorLayer, 0, 0);
      P.draw(g, 0);
      // ブロック・爆弾・人を 行ごとに奥から
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const bl = grid[r][c]; if (!bl) continue;
          const im = IMG[bl.k]; if (!im) continue;
          const h = TW * im.height / im.width;
          let x = sx(c), y = sy(r);
          if (bl.burn > 0) {
            const k = 1 - bl.burn / 0.5;
            g.save(); g.globalAlpha = 1 - k; g.translate(x + TW / 2, y + h / 2); g.scale(1 + k * 0.15, 1 - k * 0.5); g.drawImage(im, -TW / 2, -h / 2, TW, h);
            g.globalAlpha = (1 - k) * 0.8; g.drawImage(tinted(im, '#ff8030'), -TW / 2, -h / 2, TW, h); g.restore();
            continue;
          }
          // 手前に落ちる影
          if (r < ROWS - 1 && !grid[r + 1][c]) { const gr = g.createLinearGradient(0, y + h - 4, 0, y + h + 22); gr.addColorStop(0, 'rgba(0,0,0,0.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x + 4, y + h - 4, TW - 4, 26); }
          g.drawImage(im, x, y, TW, h);
        }
        for (const it of items) if (it.r === r) drawItem(g, it);
        for (const b of bombs) if (Math.floor(b.fy) === r) drawBomb(g, b);
        for (const p of players) if (Math.floor(p.y) === r) drawPlayer(g, p);
      }
      // 落ちてくるブロック
      for (const f of falling) {
        const im = IMG.stone; if (!im) continue;
        const h = TW * im.height / im.width, k = Math.min(1, f.t / 0.55), x = sx(f.c), y = sy(f.r) - (1 - k * k) * 700;
        g.save(); g.globalAlpha = 0.25 + 0.4 * k; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x + TW / 2, sy(f.r) + TH / 2, TW * 0.45 * k + 10, TH * 0.4 * k + 5, 0, 0, TAU); g.fill(); g.restore();
        if (!f.landed) g.drawImage(im, x, y, TW, h);
      }
      // 炎(光を足す)
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const f of flames) drawFlame(g, f);
      g.restore();
      P.draw(g, 1);
      for (const p of players) if (p.alive) playerTag(g, p.i, sx(p.x), sy(p.y) - 100, game.match);
      drawHud(g);
    }
    function drawHud(g) {
      const M = game.match;
      const gr = g.createLinearGradient(0, 0, 0, 190); gr.addColorStop(0, 'rgba(6,10,22,0.96)'); gr.addColorStop(1, 'rgba(6,10,22,0.0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 190);
      if (N > 2) { drawHudMulti(g, M); return; }
      for (let p = 0; p < 2; p++) {
        const pl = players[p], left = p === 0, x0 = left ? 70 : W - 70, dir = left ? 1 : -1;
        const im = IMG[PRE[p] + 'front'];
        if (im) { g.save(); g.translate(x0, 98); if (!left) g.scale(-1, 1); g.drawImage(im, -52, -66, 104, 132); g.restore(); }
        const name = pname(opt, p);
        text(g, name, x0 + dir * 80, 58, { size: 44, en: true, col: P_COL[p], align: left ? 'left' : 'right' });
        const stats = [['bi_fire', pl.range], ['bi_bomb', pl.max], ['bi_speed', Math.round((pl.speed - 3.6) / 0.5) + 1]];
        if (pl.kick) stats.push(['bi_kick', '']);
        if (LIVES > 1) stats.unshift([PRE[p] + 'front', Math.max(0, pl.lives)]);
        stats.forEach(([k, v], i) => {
          const xx = x0 + dir * (80 + i * 110) + (left ? 0 : -46);
          const ic = IMG[k], iw = ic ? Math.min(46, 46 * ic.width / ic.height) : 46;
          if (ic) g.drawImage(ic, xx + (46 - iw) / 2, 100, iw, 46);
          if (v !== '') text(g, '' + v, xx + 54, 124, { size: 32, en: true, align: 'left' });
        });
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => W / 2 + (left ? -1 : 1) * (170 + i * 40), 70, 13);
      }
      const rem = Math.max(0, SUDDEN_AT - roundT);
      if (sudden) text(g, 'ブロックが ふってくる!', W / 2, 72, { size: 40, col: Math.floor(roundT * 4) % 2 ? '#ff4040' : '#ffd040', stroke: 6, strokeCol: '#000' });
      else if (SUDDEN_AT) text(g, `${Math.floor(rem / 60)}:${String(Math.floor(rem % 60)).padStart(2, '0')}`, W / 2, 72, { size: 56, en: true, col: rem < 10 ? '#ff5050' : '#fff' });
    }
    function drawHudMulti(g, M) {
      const xs = [30, 455, W / 2 + 150, W / 2 + 575];
      for (let p = 0; p < N; p++) {
        const pl = players[p], x = xs[p];
        g.globalAlpha = pl.alive || pl.respawnT > 0 ? 1 : 0.4;
        const im = IMG[PRE[p] + 'front'];
        if (im) g.drawImage(im, x, 40, 74, 95);
        text(g, pname(opt, p), x + 86, 52, { size: 34, en: true, col: P_COL[p], align: 'left', maxW: 110 });
        roundPips(g, game.rounds, M ? M.score[p] : 0, P_COL[p], i => x + 220 + i * 32, 52, 10);
        const stats = [['bi_fire', pl.range], ['bi_bomb', pl.max], ['bi_speed', Math.round((pl.speed - 3.6) / 0.5) + 1]];
        if (pl.kick) stats.push(['bi_kick', '']);
        if (LIVES > 1) stats.unshift([PRE[p] + 'front', Math.max(0, pl.lives)]);
        const stp = stats.length > 4 ? 64 : 74;
        stats.forEach(([k, v], i) => {
          const xx = x + 86 + i * stp;
          const ic = IMG[k], iw = ic ? Math.min(38, 38 * ic.width / ic.height) : 38;
          if (ic) g.drawImage(ic, xx + (38 - iw) / 2, 92, iw, 38);
          if (v !== '') text(g, '' + v, xx + 42, 112, { size: 26, en: true, align: 'left' });
        });
        g.globalAlpha = 1;
      }
      const rem = Math.max(0, SUDDEN_AT - roundT);
      if (sudden) text(g, 'ふってくる!', W / 2, 72, { size: 34, col: Math.floor(roundT * 4) % 2 ? '#ff4040' : '#ffd040', stroke: 6, strokeCol: '#000' });
      else if (SUDDEN_AT) text(g, `${Math.floor(rem / 60)}:${String(Math.floor(rem % 60)).padStart(2, '0')}`, W / 2, 72, { size: 52, en: true, col: rem < 10 ? '#ff5050' : '#fff' });
    }
    game.dbg = () => ({ players, bombs, items, flames, grid });
    game.resetRound(0);
    return game;
  }

  // ===== COM の頭脳 =====
  class BombAI {
    reset() { this.goal = null; this.cool = 0; this.think_t = 0; this.out = { x: 0, y: 0, pa: false, pb: false }; this.plan = null; }
    constructor() { this.reset(); }
    // 各マスに炎が来るまでの時間(来ないなら Infinity)
    danger(api, extra) {
      const { COLS, ROWS, blockAt, DIRS } = api;
      const D = Array.from({ length: ROWS }, () => new Array(COLS).fill(Infinity));
      for (const f of api.flames) D[f.r][f.c] = 0;
      const bs = api.bombs.map(b => ({ c: Math.floor(b.fx), r: Math.floor(b.fy), t: b.t, range: b.range }));
      if (extra) bs.push(extra);
      // 連鎖: 何回か回して時間を伝える
      for (let it = 0; it < 4; it++) for (const b of bs) for (const [dx, dy] of Object.values(DIRS)) for (let i = 1; i <= b.range; i++) {
        const c = b.c + dx * i, r = b.r + dy * i; if (blockAt(c, r)) break;
        for (const o of bs) if (o.c === c && o.r === r && o.t > b.t) o.t = b.t;
      }
      for (const b of bs) {
        D[b.r][b.c] = Math.min(D[b.r][b.c], b.t);
        for (const [dx, dy] of Object.values(DIRS)) for (let i = 1; i <= b.range; i++) {
          const c = b.c + dx * i, r = b.r + dy * i; const bl = blockAt(c, r); if (bl) break;
          D[r][c] = Math.min(D[r][c], b.t);
        }
      }
      return D;
    }
    bfs(api, sc, sr, me, D, speed) {
      const { COLS, ROWS, blockAt, DIRS } = api;
      const dist = Array.from({ length: ROWS }, () => new Array(COLS).fill(-1)), prev = {};
      const q = [[sc, sr]]; dist[sr][sc] = 0;
      while (q.length) {
        const [c, r] = q.shift();
        for (const [dx, dy] of Object.values(DIRS)) {
          const nc = c + dx, nr = r + dy;
          if (blockAt(nc, nr) || dist[nr][nc] >= 0) continue;
          if (api.bombs.some(b => Math.floor(b.fx) === nc && Math.floor(b.fy) === nr)) continue;
          const t = (dist[r][c] + 1) / speed;
          // 通るときに炎がある/来るマスはさける
          if (D[nr][nc] < t + 0.45 && D[nr][nc] > t - 0.7) continue;
          if (D[nr][nc] === 0) continue;
          dist[nr][nc] = dist[r][c] + 1; prev[nr * COLS + nc] = [c, r]; q.push([nc, nr]);
        }
      }
      return { dist, prev };
    }
    firstStep(api, prev, sc, sr, gc, gr) {
      let cur = [gc, gr], k = gr * api.COLS + gc;
      while (prev[k] && !(prev[k][0] === sc && prev[k][1] === sr)) { cur = prev[k]; k = cur[1] * api.COLS + cur[0]; }
      return cur;
    }
    think(dt, me, foe, api) {
      const o = this.out; o.pa = false; o.pb = false;
      this.cool -= dt; this.think_t -= dt;
      const c = Math.floor(me.x), r = Math.floor(me.y);
      if (this.think_t > 0 && this.plan) return this.steer(me, o);
      this.think_t = this.strong ? 0.06 : 0.12;
      const D = this.danger(api);
      const { COLS, ROWS, blockAt, DIRS } = api;
      const B = this.bfs(api, c, r, me, D, me.speed);
      const safe = (cc, rr) => D[rr][cc] === Infinity;
      // 危ないならにげる
      if (!safe(c, r)) {
        let best = null, bd = 1e9;
        for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) if (B.dist[rr][cc] >= 0 && safe(cc, rr) && B.dist[rr][cc] < bd) { bd = B.dist[rr][cc]; best = [cc, rr]; }
        this.plan = best ? this.firstStep(api, B.prev, c, r, best[0], best[1]) : null;
        return this.steer(me, o);
      }
      // 爆弾をおくか考える
      const blastHits = (bc, br, range) => {
        let bricks = 0, foeHit = false;
        for (const [dx, dy] of Object.values(DIRS)) for (let i = 1; i <= range; i++) {
          const cc = bc + dx * i, rr = br + dy * i; const bl = blockAt(cc, rr);
          if (bl) { if (bl.k === 'brick' && !bl.burn) bricks++; break; }
          if (Math.floor(foe.x) === cc && Math.floor(foe.y) === rr && foe.alive) foeHit = true;
        }
        if (Math.floor(foe.x) === bc && Math.floor(foe.y) === br) foeHit = true;
        return { bricks, foeHit };
      };
      const canEscape = (bc, br) => {
        const D2 = this.danger(api, { c: bc, r: br, t: 2.5, range: me.range });
        const B2 = this.bfs(api, c, r, me, D2, me.speed);
        for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) if (B2.dist[rr][cc] >= 0 && D2[rr][cc] === Infinity && B2.dist[rr][cc] <= 6) return true;
        return false;
      };
      const mine = api.bombs.filter(b => b.owner === me.i).length;
      const atCenter = Math.abs(me.x - c - 0.5) < 0.2 && Math.abs(me.y - r - 0.5) < 0.2;
      if (mine < me.max && this.cool <= 0 && atCenter) {
        const h = blastHits(c, r, me.range);
        const fd = Math.abs(Math.floor(foe.x) - c) + Math.abs(Math.floor(foe.y) - r);
        if ((h.foeHit || h.bricks > 0 || (fd <= 2 && Math.random() < 0.5)) && canEscape(c, r)) { o.pa = true; this.cool = 0.5; this.think_t = 0; return o; }
      }
      // 目的地をえらぶ: アイテム > 相手を狙える場所 > ブロックをこわせる場所
      let best = null, bs = -1e9;
      for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) {
        const d = B.dist[rr][cc]; if (d < 0 || !safe(cc, rr)) continue;
        let s = -d * 1.0;
        if (api.items.some(it => it.c === cc && it.r === rr)) s += 12;
        const h = blastHits(cc, rr, me.range);
        s += h.bricks * 2.5; if (h.foeHit) s += 7;
        if (s > bs) { bs = s; best = [cc, rr]; }
      }
      if (!best || (best[0] === c && best[1] === r)) { this.plan = null; return this.steer(me, o); }
      this.plan = this.firstStep(api, B.prev, c, r, best[0], best[1]);
      return this.steer(me, o);
    }
    steer(me, o) {
      o.x = 0; o.y = 0;
      if (!this.plan) { const c = Math.floor(me.x), r = Math.floor(me.y); const dx = c + 0.5 - me.x, dy = r + 0.5 - me.y; if (Math.abs(dx) > 0.05) o.x = Math.sign(dx); else if (Math.abs(dy) > 0.05) o.y = Math.sign(dy); return o; }
      const [tc, tr] = this.plan; const dx = tc + 0.5 - me.x, dy = tr + 0.5 - me.y;
      if (Math.abs(dx) < 0.06 && Math.abs(dy) < 0.06) { this.plan = null; this.think_t = 0; return o; }
      if (Math.abs(dx) > Math.abs(dy)) o.x = Math.sign(dx); else o.y = Math.sign(dy);
      return o;
    }
  }
  return {
    create, name: 'ボム・パニック', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何ラウンド先取', num: [1, 9], unit: 'ラウンド', def: 3 },
      { key: 'lives', label: '残機(ふっかつ できる)', num: [1, 9], unit: 'き', def: 1 },
      { key: 'fire', label: 'さいしょの火力', num: [1, 9], def: 2 },
      { key: 'bombs', label: 'さいしょのボムの数', num: [1, 8], unit: 'こ', def: 1 },
      { key: 'kick', label: 'さいしょからキック', opts: [[0, 'なし'], [1, 'あり']], def: 0 },
      { key: 'items', label: 'アイテム', opts: [[0, 'なし'], [1, 'ふつう'], [2, 'たくさん']], def: 1 },
      { key: 'sudden', label: 'ブロックがふってくる', opts: [[60, '60秒'], [90, '90秒'], [120, '120秒'], [0, 'なし']], def: 90 },
    ],
  };
})();
