// ===== ゲーム5: グランプリ・レース (真上から見たレース、3周で先にゴール) =====
'use strict';
GAMES.race = (() => {
  const ROAD = 150, HALF = ROAD / 2, CAR_R = 25, STEP = 8;
  const CAR_IMG = ['car_red', 'car_blue', 'car_green', 'car_yellow'];
  // コースの中心線(なめらかな曲線でつなぐ点)
  const TRACKS = [
    [[300, 250], [900, 205], [1500, 230], [1760, 430], [1700, 770], [1450, 935], [1110, 860], [900, 690], [650, 880], [330, 915], [170, 650], [190, 400]],
    [[960, 200], [1500, 205], [1760, 380], [1520, 560], [1760, 760], [1500, 950], [960, 860], [420, 950], [160, 760], [400, 560], [160, 380], [420, 205]],
    [[280, 230], [760, 200], [980, 380], [1210, 200], [1660, 230], [1775, 520], [1560, 660], [1720, 900], [1240, 955], [930, 760], [620, 950], [240, 900], [150, 620], [430, 520], [170, 400]],
  ];

  function catmull(pts) {
    const out = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (let k = 0; k < 40; k++) {
        const t = k / 40, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    // 等間隔に並べなおす
    const res = [[out[0][0], out[0][1]]]; let acc = 0;
    for (let i = 1; i <= out.length; i++) {
      const a = out[i - 1], b = out[i % out.length]; let seg = dist(a[0], a[1], b[0], b[1]), t0 = 0;
      while (acc + seg * (1 - t0) >= STEP) { const need = STEP - acc; t0 += need / seg; res.push([lerp(a[0], b[0], t0), lerp(a[1], b[1], t0)]); acc = 0; if (t0 >= 1) break; }
      acc += seg * (1 - t0);
    }
    if (dist(res[0][0], res[0][1], res[res.length - 1][0], res[res.length - 1][1]) < STEP * 0.5) res.pop();
    const n2 = res.length;
    return res.map((p, i) => { const a = res[(i - 2 + n2) % n2], b = res[(i + 2) % n2]; const ang = Math.atan2(b[1] - a[1], b[0] - a[0]); return { x: p[0], y: p[1], a: ang, nx: -Math.sin(ang), ny: Math.cos(ang) }; });
  }

  function create(opt) {
    const P = new Particles();
    const N = opt.n;
    let track, S, cars, roundT, roundOver, endT, layer, decal, decalG, obstacles, pads, finishOrder, finalLapShown, leaderLap, bannerT, bannerS;
    const RL = opt.rules || {}, LAPS = RL.laps || 3, WINS = RL.rounds || 2, NITRO = RL.nitro ?? 1, COURSE = RL.course || 0;
    const ais = opt.com.map(c => c ? comLevel(new RaceAI(), RL.com) : null);
    const asphalt = (() => {
      const c = makeCanvas(256, 256), g = c.getContext('2d');
      g.fillStyle = '#3b3e44'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 9000; i++) { const v = randi(30, 95); g.fillStyle = `rgba(${v},${v},${v + 4},${rand(0.25, 0.7)})`; g.fillRect(rand(0, 256), rand(0, 256), rand(1, 2.6), rand(1, 2.6)); }
      for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(0,0,0,${rand(0.03, 0.08)})`; g.beginPath(); g.arc(rand(0, 256), rand(0, 256), rand(10, 40), 0, TAU); g.fill(); }
      return c;
    })();

    const game = {
      title: 'グランプリ・レース', sub: `${LAPS}周を さきに走りきった人の勝ち!`, rounds: WINS, bgm: 'race',
      rule: (WINS > 1 ? `${WINS}レース先に勝った人の優勝!` : '1レース勝負!') + (NITRO ? '  ドリフトで ニトロを ためよう' : '  ニトロなし'),
      help(p, cpu) {
        if (cpu) return [['COM', 'コンピューターが相手']];
        const K = KEY_LABEL[p];
        return [[K.move, '行きたい向きへ 走る'], [K.a, 'ニトロで 加速'], [K.b, 'おして曲がると ドリフト'], ['こつ', 'ドリフトで ニトロがたまる']];
      },
      portrait(g, p, x, y) { const im = IMG[CAR_IMG[p]]; if (im) { g.save(); g.translate(x, y); g.rotate(Math.PI / 2); g.drawImage(im, -im.width * 0.32, -im.height * 0.32, im.width * 0.64, im.height * 0.64); g.restore(); } },
      resetRound(n) {
        track = COURSE ? TRACKS[COURSE - 1] : TRACKS[(opt.mapSeed + Math.max(0, n - 1)) % TRACKS.length];
        S = catmull(track);
        buildLayer();
        // スタート位置: ゴールラインの少し手前に2列
        cars = Array.from({ length: N }, (_, i) => {
          const back = 46 + Math.floor(i / 2) * 9 + (i % 2) * 4, idx = (S.length - back) % S.length, s = S[idx];
          const side = (i % 2 ? 1 : -1) * 36;
          return { i, x: s.x + s.nx * side, y: s.y + s.ny * side, a: s.a, vx: 0, vy: 0, idx, lap: 0, nitro: [0, 1, 3][NITRO], nitroT: 0, drift: false, driftT: 0, padT: 0, offT: 0, wrongT: 0, done: false, place: i + 1, hitT: 0, stuckT: 0, flash: 0 };
        });
        roundT = 0; roundOver = null; endT = 0; finishOrder = []; finalLapShown = false; leaderLap = 0; bannerT = 0; bannerS = '';
        P.clear();
        for (const a of ais) if (a) a.reset();
      },
      updateIdle(dt) { P.update(dt); },
      updateIntro(dt) { P.update(dt); for (const c of cars) Audio2.engine(c.i, 60 + Math.random() * 40, opt.com[c.i] ? 0.015 : 0.03); },
      updatePlay(dt, ended) { step(dt, ended); },
      roundWinner() { return roundOver; },
      draw(g) { draw(g); },
    };

    // ---- コースを一枚の絵にする ----
    function nearestDist(x, y) { let best = 1e9; for (let i = 0; i < S.length; i += 2) { const d = (S[i].x - x) ** 2 + (S[i].y - y) ** 2; if (d < best) best = d; } return Math.sqrt(best); }
    function curvature(i, span = 12) { const a = S[(i - span + S.length) % S.length].a, b = S[(i + span) % S.length].a; return angDiff(a, b); }
    function path(g, off = 0) { g.beginPath(); S.forEach((s, i) => { const x = s.x + s.nx * off, y = s.y + s.ny * off; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); }
    function buildLayer() {
      layer = makeCanvas(W, H); const g = layer.getContext('2d');
      decal = makeCanvas(W, H); decalG = decal.getContext('2d');
      // 芝生
      if (IMG.grass) { g.fillStyle = g.createPattern(IMG.grass, 'repeat'); g.fillRect(0, 0, W, H); } else { g.fillStyle = '#3d7a2c'; g.fillRect(0, 0, W, H); }
      g.fillStyle = 'rgba(20,40,10,0.18)'; g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 120) { g.fillStyle = (x / 120) % 2 ? 'rgba(255,255,220,0.04)' : 'rgba(0,30,0,0.05)'; g.fillRect(x, 0, 120, H); }
      g.lineJoin = 'round'; g.lineCap = 'round';
      // 道のかげ
      g.save(); g.filter = 'blur(10px)'; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = ROAD + 46; path(g); g.translate(6, 10); g.stroke(); g.restore();
      // 砂利のふち
      g.strokeStyle = '#8b8068'; g.lineWidth = ROAD + 40; path(g); g.stroke();
      // 縁石(赤白)
      g.strokeStyle = '#f4f4f4'; g.lineWidth = ROAD + 22; path(g); g.stroke();
      g.save(); g.setLineDash([26, 26]); g.strokeStyle = '#e0262b'; path(g); g.stroke(); g.restore();
      // アスファルト
      g.strokeStyle = g.createPattern(asphalt, 'repeat'); g.lineWidth = ROAD; path(g); g.stroke();
      // 走ったあとの すこし暗い道すじ
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = ROAD * 0.45; path(g); g.stroke();
      // 白線
      // 白線(道の幅で重ねて描くと、きついカーブでも折れない)
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = ROAD - 12; path(g); g.stroke();
      g.strokeStyle = g.createPattern(asphalt, 'repeat'); g.lineWidth = ROAD - 20; path(g); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = ROAD * 0.45; path(g); g.stroke();
      g.save(); g.setLineDash([34, 30]); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 4; path(g); g.stroke(); g.restore();
      // スタート・ゴールライン(チェッカー)
      const s0 = S[0];
      g.save(); g.translate(s0.x, s0.y); g.rotate(s0.a);
      const sq = 12.5;
      for (let r = 0; r < ROAD / sq; r++) for (let c = 0; c < 2; c++) { g.fillStyle = (r + c) % 2 ? '#111' : '#fff'; g.fillRect(-sq + c * sq, -HALF + r * sq, sq, sq); }
      g.restore();
      // スタートの並ぶ位置
      for (let i = 0; i < 4; i++) {
        const back = 46 + Math.floor(i / 2) * 9 + (i % 2) * 4, s = S[(S.length - back) % S.length], side = (i % 2 ? 1 : -1) * 36;
        g.save(); g.translate(s.x + s.nx * side, s.y + s.ny * side); g.rotate(s.a); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(34, -20); g.lineTo(40, -20); g.lineTo(40, 20); g.lineTo(34, 20); g.stroke(); g.restore();
      }
      // ブーストパネル(まっすぐな所に2つ)
      pads = [];
      const cand = [];
      for (let i = 60; i < S.length - 60; i += 4) cand.push([Math.abs(curvature(i, 30)), i]);
      cand.sort((a, b) => a[0] - b[0]);
      for (const [, i] of cand) { if (pads.every(p => Math.min(Math.abs(p.idx - i), S.length - Math.abs(p.idx - i)) > S.length / 3)) pads.push({ idx: i, side: (pads.length % 2 ? 1 : -1) * 34 }); if (pads.length >= 2) break; }
      // 木・タイヤ・コーン(道の外だけ)
      obstacles = [];
      const place = (k, x, y, r, minD) => {
        if (x < 40 || y < 110 || x > W - 40 || y > H - 30) return false;
        if (nearestDist(x, y) < minD) return false;
        if (obstacles.some(o => dist(o.x, o.y, x, y) < o.r + r + 20)) return false;
        obstacles.push({ k, x, y, r, rot: rand(0, TAU), s: rand(0.9, 1.15) }); return true;
      };
      // カーブの外がわにタイヤ
      for (let i = 0; i < S.length; i += 6) {
        const cv = curvature(i, 16); if (Math.abs(cv) < 0.75) continue;
        const s = S[i], side = cv > 0 ? -1 : 1;
        place('tires', s.x + s.nx * side * (HALF + 70), s.y + s.ny * side * (HALF + 70), 30, HALF + 50);
      }
      let tries = 0;
      while (tries++ < 2500 && obstacles.filter(o => o.k.startsWith('tree')).length < 30) {
        const big = Math.random() < 0.55;
        place(big ? 'tree_big' : 'tree_small', rand(40, W - 40), rand(120, H - 30), big ? 52 : 36, HALF + (big ? 120 : 95));
      }
      for (let i = 0; i < 6; i++) { const s = S[(i * 9 + 3) % S.length], side = i % 2 ? 1 : -1; place('cone', s.x + s.nx * side * (HALF + 34), s.y + s.ny * side * (HALF + 34), 12, HALF + 22); }
      // かげは床の絵に描いておく
      for (const o of obstacles) {
        const im = IMG[o.k]; if (!im) continue;
        const d = o.r * 2.5 * o.s * (o.k === 'cone' ? 1.6 : 1);
        g.save(); g.globalAlpha = 0.5; g.translate(o.x + 14, o.y + 18); g.rotate(o.rot); const sh = tinted(im, '#000', 8); g.drawImage(sh, -d / 2, -d / 2, d * sh.width / im.width, d * sh.height / im.height); g.restore();
      }
      // 外がわのかげ
      const vg = g.createRadialGradient(W / 2, H / 2, 500, W / 2, H / 2, 1200); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }

    // ---- 1フレーム ----
    function findIdx(c) {
      let best = c.idx, bd = 1e18;
      for (let k = -12; k <= 40; k++) { const i = (c.idx + k + S.length) % S.length, s = S[i], d = (s.x - c.x) ** 2 + (s.y - c.y) ** 2; if (d < bd) { bd = d; best = i; } }
      return [best, Math.sqrt(bd)];
    }
    const progress = c => c.done ? 1e9 - c.finishRank : c.lap * S.length + ((c.idx + 60) % S.length);
    function step(dt, ended) {
      roundT += dt; P.update(dt); bannerT += dt;
      for (const c of cars) {
        c.hitT = Math.max(0, c.hitT - dt); c.flash = Math.max(0, c.flash - dt);
        let inp = pads_(c);
        if (ended || c.done) inp = { x: c.done ? Math.cos(c.a) * 0.4 : 0, y: c.done ? Math.sin(c.a) * 0.4 : 0, pa: false, pb: false, b: false };
        const fx = Math.cos(c.a), fy = Math.sin(c.a);
        let fwd = c.vx * fx + c.vy * fy, lat = -c.vx * fy + c.vy * fx;
        const [idx, off] = findIdx(c);
        const prevIdx = c.idx; c.idx = idx;
        const onRoad = off < HALF + 8;
        const m = Math.hypot(inp.x, inp.y);
        c.drift = !!inp.b && fwd > 240 && m > 0.2;
        // ハンドル
        if (m > 0.2) {
          const ta = Math.atan2(inp.y, inp.x), d = angDiff(c.a, ta);
          const rate = (c.drift ? 4.6 : 3.3) * clamp(Math.abs(fwd) / 220, 0.35, 1);
          c.a += clamp(d, -rate * dt, rate * dt);
          var thr = m * clamp(0.3 + 0.7 * Math.cos(d), 0.15, 1);
        } else var thr = 0;
        // ニトロ
        c.nitroT = Math.max(0, c.nitroT - dt); c.padT = Math.max(0, c.padT - dt);
        if (inp.pa && c.nitro >= 1 && c.nitroT <= 0 && !c.done) { c.nitro -= 1; c.nitroT = 1.3; Audio2.sfx('nitro'); c.flash = 0.2; FX.shake(5, 0.2); }
        const boost = c.nitroT > 0 || c.padT > 0;
        const vmax = (onRoad ? 600 : 250) * (boost ? 1.45 : 1) * (ais[c.i] ? (ais[c.i].strong ? 1 : ais[c.i].speedK) : 1);
        const acc = boost ? 1500 : 820;
        fwd += acc * thr * dt;
        if (fwd > vmax) fwd = lerp(fwd, vmax, 1 - Math.exp(-(onRoad ? 2.5 : 5) * dt));
        fwd *= Math.exp(-(thr > 0 ? 0.15 : 0.9) * dt);
        lat *= Math.exp(-(c.drift ? 2.2 : onRoad ? 10 : 5) * dt);
        c.vx = fx * fwd - fy * lat; c.vy = fy * fwd + fx * lat;
        c.x += c.vx * dt; c.y += c.vy * dt;
        // ドリフトでニトロがたまる
        if (c.drift && Math.abs(lat) > 60) {
          c.driftT += dt; c.nitro = Math.min(3, c.nitro + dt * [0, 0.42, 0.84][NITRO]);
          if (Math.random() < 0.6) for (const sd of [-1, 1]) P.add({ kind: 'spark', x: c.x - fx * 26 + fy * sd * 14, y: c.y - fy * 26 - fx * sd * 14, vx: -c.vx * 0.3 + rand(-80, 80), vy: -c.vy * 0.3 + rand(-80, 80), size: 2.5, life: 0.25, col: c.driftT > 1 ? '#7ac8ff' : '#ffd070' });
          skid(c, 0.08);
          if (Math.random() < dt * 6) Audio2.sfx('skid', 0.12);
        } else c.driftT = 0;
        // 芝生の上
        if (!onRoad && Math.hypot(c.vx, c.vy) > 80 && Math.random() < 0.5) P.add({ kind: 'smoke', x: c.x - fx * 28 + rand(-10, 10), y: c.y - fy * 28 + rand(-10, 10), vx: -c.vx * 0.15 + rand(-30, 30), vy: -c.vy * 0.15 + rand(-30, 30), size: rand(10, 18), grow: 40, life: 0.6, col: '#8a7a50', alpha: 0.45, layer: 0 });
        if (boost && Math.random() < 0.9) {
          P.add({ kind: 'glow', x: c.x - fx * 38, y: c.y - fy * 38, vx: -fx * 200 + rand(-40, 40), vy: -fy * 200 + rand(-40, 40), size: rand(14, 24), life: 0.25, col: c.padT > 0 ? '#60e0ff' : pick(['#ff9030', '#ffd060', '#ff5010']) });
        }
        // ブーストパネル
        for (const pd of pads) { const s = S[pd.idx]; if (dist(c.x, c.y, s.x + s.nx * pd.side, s.y + s.ny * pd.side) < 50 && c.padT < 0.5) { c.padT = 0.9; Audio2.sfx('pad', 0.1); P.add({ kind: 'ring', x: c.x, y: c.y, size: 20, grow: 220, life: 0.3, col: '#80eaff', lw: 6 }); } }
        // ぶつかる物
        for (const o of obstacles) {
          if (o.k === 'cone' && o.hit) continue;
          const d = dist(c.x, c.y, o.x, o.y), rr = o.r * (o.k === 'cone' ? 1 : 0.75) + CAR_R;
          if (d < rr && d > 0) {
            const nx = (c.x - o.x) / d, ny = (c.y - o.y) / d;
            if (o.k === 'cone') { o.hit = true; o.vx = c.vx * 0.8; o.vy = c.vy * 0.8; Audio2.sfx('bumpSmall'); continue; }
            c.x = o.x + nx * rr; c.y = o.y + ny * rr;
            const vn = c.vx * nx + c.vy * ny;
            if (vn < 0) { c.vx -= 1.5 * vn * nx; c.vy -= 1.5 * vn * ny; c.vx *= 0.6; c.vy *= 0.6; if (-vn > 150) { Audio2.sfx('crash', 0.1); FX.shake(6, 0.2); c.hitT = 0.15; P.burst(c.x - nx * CAR_R, c.y - ny * CAR_R, 10, () => ({ kind: 'debris', vx: rand(-200, 200), vy: rand(-200, 200), drag: 0.08, vr: rand(-10, 10), size: rand(8, 16), life: 0.6, col: o.k === 'tires' ? '#222' : '#3d6b2a' })); } }
          }
        }
        // 画面のはし
        if (c.x < CAR_R) { c.x = CAR_R; c.vx = Math.abs(c.vx) * 0.4; } if (c.x > W - CAR_R) { c.x = W - CAR_R; c.vx = -Math.abs(c.vx) * 0.4; }
        if (c.y < 90 + CAR_R) { c.y = 90 + CAR_R; c.vy = Math.abs(c.vy) * 0.4; } if (c.y > H - CAR_R) { c.y = H - CAR_R; c.vy = -Math.abs(c.vy) * 0.4; }
        // 周回
        if (prevIdx > S.length * 0.8 && idx < S.length * 0.2) lapUp(c);
        else if (prevIdx < S.length * 0.2 && idx > S.length * 0.8) c.lap--;
        // ぎゃくそう
        const t = S[idx], along = c.vx * Math.cos(t.a) + c.vy * Math.sin(t.a);
        c.wrongT = along < -80 ? c.wrongT + dt : 0;
        // うごけなくなったCOM用
        c.stuckT = Math.hypot(c.vx, c.vy) < 40 ? c.stuckT + dt : 0;
        Audio2.engine(c.i, Math.hypot(c.vx, c.vy) * (boost ? 1.2 : 1), ended ? 0 : opt.com[c.i] ? 0.014 : 0.03);
      }
      // くるまどうし
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = cars[i], b = cars[j]; const d = dist(a.x, a.y, b.x, b.y);
        if (d >= CAR_R * 2 || d < 0.01) continue;
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, pen = CAR_R * 2 - d;
        a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2;
        const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (vn > 0) {
          const J = vn * 0.85; a.vx -= J * nx; a.vy -= J * ny; b.vx += J * nx; b.vy += J * ny;
          if (vn > 120) { Audio2.sfx('crash', 0.08); a.hitT = b.hitT = 0.12; P.burst((a.x + b.x) / 2, (a.y + b.y) / 2, 8, () => ({ kind: 'spark', vx: rand(-300, 300), vy: rand(-300, 300), size: 2.5, life: 0.25, col: '#fff0c0' })); }
        }
      }
      // コーンが転がる
      for (const o of obstacles) if (o.k === 'cone' && o.hit) { o.x += (o.vx || 0) * dt; o.y += (o.vy || 0) * dt; o.vx *= Math.exp(-3 * dt); o.vy *= Math.exp(-3 * dt); o.rot += Math.hypot(o.vx, o.vy) * dt * 0.05; }
      // 順位
      const order = cars.slice().sort((a, b) => progress(b) - progress(a));
      order.forEach((c, k) => c.place = k + 1);
      const lead = order[0];
      if (lead.lap === LAPS && !finalLapShown) { finalLapShown = true; banner('FINAL LAP!'); Audio2.sfx('finalLap'); }
      if (roundOver === null && !ended && finishOrder.length) {
        endT += dt;
        if (endT > (N > 2 ? 3 : 2) || finishOrder.length === N) roundOver = finishOrder[0];
      }
      if (ended) Audio2.engineStop();
    }
    function pads_(c) { return ais[c.i] ? ais[c.i].think(1 / 60, c, { S, cars, curvature, HALF }) : pads[c.i]; }
    function lapUp(c) {
      c.lap++;
      if (c.lap > LAPS && !c.done) {
        c.done = true; c.finishRank = finishOrder.length; finishOrder.push(c.i);
        Audio2.sfx(finishOrder.length === 1 ? 'finish' : 'lap');
        if (finishOrder.length === 1) {
          FX.flash(0.35, '#ffffff'); FX.slowmo(0.4, 0.6);
          for (let i = 0; i < 120; i++) P.add({ kind: 'confetti', x: rand(0, W), y: rand(-200, -10), vx: rand(-80, 80), vy: rand(150, 360), vr: rand(-8, 8), size: rand(12, 20), life: rand(2.5, 4), col: pick([P_COL[c.i], '#ffffff', '#111111', P_COL_LIGHT[c.i]]), drag: 0.01 });
          banner(pname(opt, c.i) + ' ゴール!');
        }
      } else if (c.lap >= 2 && c.lap <= LAPS && !opt.com[c.i]) Audio2.sfx('lap', 0.2);
    }
    function banner(s) { bannerS = s; bannerT = 0; }
    function skid(c, a) {
      const fx = Math.cos(c.a), fy = Math.sin(c.a);
      decalG.fillStyle = `rgba(20,20,20,${a})`;
      for (const sd of [-1, 1]) { decalG.beginPath(); decalG.arc(c.x - fx * 22 + fy * sd * 14, c.y - fy * 22 - fx * sd * 14, 3.5, 0, TAU); decalG.fill(); }
    }

    // ---- 描画 ----
    function draw(g) {
      g.drawImage(layer, 0, 0);
      g.drawImage(decal, 0, 0);
      // ブーストパネル
      const t = performance.now() / 1000;
      for (const pd of pads) {
        const s = S[pd.idx];
        g.save(); g.translate(s.x + s.nx * pd.side, s.y + s.ny * pd.side); g.rotate(s.a);
        roundRect(g, -40, -24, 80, 48, 8); g.fillStyle = 'rgba(10,40,70,0.85)'; g.fill(); g.strokeStyle = '#7ee6ff'; g.lineWidth = 2; g.stroke();
        g.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) {
          const ph = ((t * 2.5 - k * 0.33) % 1 + 1) % 1;
          g.globalAlpha = 0.25 + 0.75 * (1 - ph); g.strokeStyle = '#7ee6ff'; g.lineWidth = 6; g.lineCap = 'round';
          const x = -22 + k * 18; g.beginPath(); g.moveTo(x, -14); g.lineTo(x + 12, 0); g.lineTo(x, 14); g.stroke();
        }
        g.restore();
      }
      P.draw(g, 0);
      for (const c of cars) drawCar(g, c);
      // 木などは車より上に
      for (const o of obstacles) {
        const im = IMG[o.k]; if (!im) continue;
        const d = o.r * 2.5 * o.s * (o.k === 'cone' ? 1.6 : 1);
        g.save(); g.translate(o.x, o.y); g.rotate(o.rot + (o.k.startsWith('tree') ? Math.sin(t * 0.8 + o.x) * 0.02 : 0)); g.drawImage(im, -d / 2, -d / 2, d, d); g.restore();
      }
      P.draw(g, 1);
      for (const c of cars) {
        playerTag(g, c.i, c.x, c.y - 40, game.match);
        if (c.wrongT > 0.8 && !c.done) text(g, 'ぎゃくそう!', c.x, c.y - 56, { size: 28, col: '#ff5040', stroke: 5, strokeCol: '#000' });
        if (c.done) text(g, c.finishRank + 1 + '位', c.x, c.y - 52, { size: 30, col: c.finishRank === 0 ? '#ffd23a' : '#fff', stroke: 5, strokeCol: '#000' });
      }
      drawSignal(g);
      if (bannerS && bannerT < 2) {
        const k = easeOutBack(Math.min(1, bannerT * 3)), a = Math.min(1, (2 - bannerT) * 2);
        text(g, bannerS, W / 2, H / 2 - 60, { size: 110 * k, en: /^[A-Z !]+$/.test(bannerS), grad: ['#ffffff', '#ffe070', '#ff9a10'], stroke: 12, strokeCol: '#201000', alpha: a, maxW: W - 200 });
      }
      drawHud(g);
    }
    function drawCar(g, c) {
      const im = IMG[CAR_IMG[c.i]]; if (!im) return;
      const L = 82, w = L * im.width / im.height;
      g.save(); g.translate(c.x, c.y); g.rotate(c.a + Math.PI / 2);
      const sh = tinted(im, '#000', 5); g.globalAlpha = 0.45; g.drawImage(sh, -w / 2 - sh.pad * w / im.width + 5, -L / 2 - sh.pad * L / im.height + 8, sh.width * w / im.width, sh.height * L / im.height);
      g.globalAlpha = 1;
      if (c.nitroT > 0 || c.padT > 0) { g.save(); g.globalCompositeOperation = 'lighter'; const f = 0.8 + Math.random() * 0.4; g.drawImage(glowSprite(c.padT > 0 ? '#60d8ff' : '#ff8020'), -18 * f, L / 2 - 10, 36 * f, 46 * f); g.restore(); }
      g.drawImage(im, -w / 2, -L / 2, w, L);
      if (c.hitT > 0 || c.flash > 0) { g.globalAlpha = 0.7; g.drawImage(tinted(im, '#fff'), -w / 2, -L / 2, w, L); }
      g.restore();
      // 色の丸
      g.save(); g.globalAlpha = 0.85; g.strokeStyle = P_COL[c.i]; g.lineWidth = 3; g.beginPath(); g.arc(c.x, c.y, 46, 0, TAU); g.stroke(); g.restore();
    }
    function drawSignal(g) {
      const M = game.match; if (!M || !(M.state === 'intro' || (M.state === 'play' && M.t < 1))) return;
      const n = M.state === 'intro' ? Math.floor(M.t) : 3, a = M.state === 'play' ? 1 - M.t : 1;
      g.save(); g.globalAlpha = a;
      panel(g, W / 2 - 170, 120, 340, 110, { r: 30, top: 'rgba(20,20,24,0.95)', bot: 'rgba(5,5,8,0.95)' });
      for (let i = 0; i < 3; i++) {
        const x = W / 2 - 100 + i * 100, on = n >= 3 ? true : i <= n - 0 && i < n + 1;
        const col = n >= 3 ? '#40ff70' : i <= n ? '#ff3030' : '#401010';
        g.beginPath(); g.arc(x, 175, 34, 0, TAU); g.fillStyle = col; g.fill();
        if (n >= 3 || i <= n) { g.globalCompositeOperation = 'lighter'; g.drawImage(glowSprite(col), x - 70, 175 - 70, 140, 140); g.globalCompositeOperation = 'source-over'; }
      }
      g.restore();
    }
    function drawHud(g) {
      const M = game.match;
      const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, 'rgba(6,10,16,0.95)'); gr.addColorStop(1, 'rgba(6,10,16,0.7)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 86);
      const sw = (W - 40) / N;
      for (let p = 0; p < N; p++) {
        const c = cars[p], x = 20 + p * sw;
        roundRect(g, x + 4, 8, sw - 16, 70, 16); g.fillStyle = P_COL[p] + '22'; g.fill(); g.strokeStyle = P_COL[p] + '99'; g.lineWidth = 2; g.stroke();
        text(g, c.place + '', x + 46, 44, { size: 50, en: true, col: c.place === 1 ? '#ffd23a' : '#fff', stroke: 5, strokeCol: '#000' });
        text(g, ['st', 'nd', 'rd', 'th'][c.place - 1], x + 78, 54, { size: 20, en: true, col: '#ddd', align: 'left' });
        text(g, pname(opt, p), x + 112, 30, { size: 28, en: true, col: P_COL[p], align: 'left', maxW: 110 });
        text(g, c.done ? 'GOAL' : `LAP ${clamp(c.lap, 1, LAPS)}/${LAPS}`, x + 112, 62, { size: 24, en: true, col: '#fff', align: 'left' });
        // ニトロ
        const nx = x + 250;
        if (NITRO) text(g, 'N2O', nx, 28, { size: 16, en: true, col: '#9cc' , align: 'left' });
        for (let k = 0; k < (NITRO ? 3 : 0); k++) {
          const f = clamp(c.nitro - k, 0, 1);
          roundRect(g, nx + k * 30, 42, 24, 26, 5); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fill();
          if (f > 0) { roundRect(g, nx + k * 30, 42 + 26 * (1 - f), 24, 26 * f, 5); g.fillStyle = f >= 1 ? '#ff8a20' : '#a05a20'; g.fill(); }
        }
        for (let i = 0; i < game.rounds; i++) {
          g.beginPath(); g.arc(x + sw - 40 - i * 28, 44, 9, 0, TAU); g.fillStyle = M && i < M.score[p] ? P_COL[p] : 'rgba(255,255,255,0.14)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.stroke();
        }
      }
    }
    game.dbg = () => ({ cars, S, finishOrder, obstacles });
    game.resetRound(0);
    return game;
  }

  // ===== COM =====
  class RaceAI {
    constructor() { this.o = { x: 0, y: 0, pa: false, pb: false, b: false }; this.reset(); }
    reset() { this.lane = rand(-30, 30); this.laneT = rand(2, 5); this.unstuck = 0; this.speedK = rand(0.93, 0.98); }
    think(dt, me, K) {
      const { S, curvature } = K, o = this.o; o.pa = false; o.pb = false; o.b = false;
      this.laneT -= dt; if (this.laneT < 0) { this.laneT = rand(2, 5); this.lane = rand(-35, 35); }
      const sp = Math.hypot(me.vx, me.vy);
      const ahead = 12 + Math.floor(sp / 40);
      const s = S[(me.idx + ahead) % S.length];
      const cv = curvature((me.idx + ahead + 10) % S.length, 22);
      // カーブの内がわを走る
      const lane = clamp(this.lane - Math.sign(cv) * Math.min(40, Math.abs(cv) * 30), -50, 50);
      let tx = s.x + s.nx * lane, ty = s.y + s.ny * lane;
      if (this.unstuck > 0) { this.unstuck -= dt; tx = me.x - Math.cos(me.a) * 100 + Math.cos(me.a + 1.6) * 200; ty = me.y - Math.sin(me.a) * 100 + Math.sin(me.a + 1.6) * 200; }
      else if (me.stuckT > 1.2) { this.unstuck = 0.6; me.stuckT = 0; }
      const dx = tx - me.x, dy = ty - me.y, d = Math.hypot(dx, dy) || 1;
      o.x = dx / d; o.y = dy / d;
      if (Math.abs(cv) > 1.0 && sp > 380) { o.b = true; }
      if (Math.abs(cv) > 1.5 && sp > 470) { o.x *= 0.5; o.y *= 0.5; }
      // まっすぐが続くならニトロ
      if (me.nitro >= 1 && me.nitroT <= 0) {
        let straight = true; for (let k = 10; k < 90; k += 10) if (Math.abs(curvature((me.idx + k) % S.length, 14)) > 0.45) { straight = false; break; }
        if (straight && Math.random() < 0.05) o.pa = true;
      }
      return o;
    }
  }
  return {
    create, name: 'グランプリ・レース', counts: [2, 3, 4],
    rules: [
      { key: 'rounds', label: '何レース先取', opts: [[1, '1'], [2, '2'], [3, '3']], def: 2 },
      { key: 'laps', label: '何周', opts: [[1, '1周'], [2, '2周'], [3, '3周'], [5, '5周']], def: 3 },
      { key: 'course', label: 'コース', opts: [[0, 'じゅんばん'], [1, 'コース1'], [2, 'コース2'], [3, 'コース3']], def: 0 },
      { key: 'nitro', label: 'ニトロ', opts: [[0, 'なし'], [1, 'ふつう'], [2, 'たっぷり']], def: 1 },
    ],
  };
})();
