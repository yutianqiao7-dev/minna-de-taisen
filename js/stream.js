// ===== スマホどうしで あそぶ: 親の描画を そのまま 子のスマホへ 送る =====
// 親(ホスト)は ゲームを動かし、Canvas への描画命令を記録して 子へ送る。子は それを 自分の画面に 描きなおすだけ。
// こうすると どのゲームも 作りなおさずに、全員が 同じ画面を 見られる。
'use strict';
// テスト用: ?bgraf=1 で、画面が かくれていても 1秒に 60回 うごかす
if (/[?&]bgraf=1/.test(location.search)) (() => {
  const w = new Worker(URL.createObjectURL(new Blob(['onmessage=()=>setTimeout(()=>postMessage(0),16);postMessage(0)'])));
  let q = [];
  w.onmessage = () => { const f = q; q = []; const t = performance.now(); for (const fn of f) { try { fn(t); } catch (e) { console.error(e); } } window.__ft = performance.now() - t; w.postMessage(0); };
  window.requestAnimationFrame = fn => { q.push(fn); return 1; };
})();
const Stream = (() => {
  const C2D = CanvasRenderingContext2D.prototype;
  const METHODS = ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'setLineDash'];
  const PROPS = ['fillStyle', 'strokeStyle', 'globalAlpha', 'globalCompositeOperation', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'lineDashOffset', 'font', 'textAlign', 'textBaseline', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'filter', 'imageSmoothingEnabled', 'imageSmoothingQuality', 'direction', 'letterSpacing'];
  const P0 = 64;
  const M_SAVE = 0, M_RESTORE = 1, M_SETTF = 6, M_RESETTF = 7;
  const OP_CTX = 0xF0, OP_SIZE = 0xF1, OP_FREE = 0xF2, OP_GRAD = 0xF3, OP_PAT = 0xF4, OP_CLROBJ = 0xF5, OP_CLRSTR = 0xF6, OP_FBEGIN = 0xF7, OP_FEND = 0xF8, OP_AUDIO = 0xF9, OP_META = 0xFA, OP_REP = 0xFB, OP_SKIP = 0xFC;
  const T_F32 = 1, T_I8 = 2, T_I16 = 3, T_Q = 4, T_S = 5, T_SD = 6, T_TRUE = 7, T_FALSE = 8, T_NULL = 9, T_ARR = 10, T_GRAD = 11, T_PAT = 12, T_IMG = 13, T_CNV = 14, T_Q2 = 15;

  const S = {
    role: 'local',      // 'local' | 'host' | 'client'
    recMain: false,     // このフレームの メイン画面を 記録中か
    clients: 0,         // つながっている子の数(親のとき)
    frameOps: [],       // メイン画面の命令 [op, args, op, args, ...]
    pending: [],        // 前に送ってから増えた 裏キャンバスの命令 [id, op, args, ...]
    audio: [],          // 前に送ってから鳴らした音
    logs: new Map(),    // 裏キャンバス id → { ref, ops }
    freed: [],
  };
  let cid = 0, liveCtx = 0;
  const fin = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(id => { S.logs.delete(id); if (S.clients) S.freed.push(id); }) : null;

  // ---------- 記録(親) ----------
  function rec(id, op, a) {
    if (id === 0) { if (S.recMain) S.frameOps.push(op, a); return; }
    const L = S.logs.get(id); if (!L) return;
    L.ops.push(op, a);
    if (S.clients) S.pending.push(id, op, a);
  }
  METHODS.forEach((name, i) => {
    const orig = C2D[name]; if (typeof orig !== 'function') return;
    C2D[name] = i === 28
      ? function (arr) { const id = this._sid; if (id !== undefined) rec(id, i, [Array.from(arr || [])]); return orig.call(this, arr); }
      : function (...a) { const id = this._sid; if (id !== undefined) rec(id, i, a); return orig.apply(this, a); };
  });
  PROPS.forEach((name, i) => {
    const d = Object.getOwnPropertyDescriptor(C2D, name); if (!d || !d.set) return;
    Object.defineProperty(C2D, name, { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { const id = this._sid; if (id !== undefined) rec(id, P0 + i, [v]); d.set.call(this, v); } });
  });
  // グラデーションと 模様は 中身を おぼえておき、子に 必要になったとき 送る
  for (const [name, t] of [['createLinearGradient', 0], ['createRadialGradient', 1], ['createConicGradient', 2]]) {
    const orig = C2D[name]; if (!orig) continue;
    C2D[name] = function (...a) { const gr = orig.apply(this, a); if (S.role !== 'client') gr._def = { t, a, stops: [] }; return gr; };
  }
  const addStop = CanvasGradient.prototype.addColorStop;
  CanvasGradient.prototype.addColorStop = function (o, c) { addStop.call(this, o, c); if (this._def) this._def.stops.push(o, c); };
  const createPat = C2D.createPattern;
  C2D.createPattern = function (src, rep) { const p = createPat.call(this, src, rep); if (p && S.role !== 'client') p._def = { src, rep }; return p; };
  // キャンバスに id を ふる(メイン画面は 0)
  const getCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...r) {
    const c = getCtx.call(this, type, ...r);
    if (type === '2d' && c && c._sid === undefined && S.role !== 'client') {
      if (this.id === 'game') c._sid = 0;
      else {
        const id = ++cid; c._sid = id; this._sid = id;
        S.logs.set(id, { ref: typeof WeakRef === 'function' ? new WeakRef(this) : { deref: () => this }, ops: [OP_SIZE, [this.width, this.height]] });
        if (fin) fin.register(this, id);
        if (S.clients) S.pending.push(id, OP_SIZE, [this.width, this.height]);
      }
    }
    return c;
  };
  for (const dim of ['width', 'height']) {
    const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, dim);
    Object.defineProperty(HTMLCanvasElement.prototype, dim, {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set(v) {
        d.set.call(this, v);
        const id = this._sid; if (!id) return;
        const L = S.logs.get(id); if (!L) return;
        L.ops = [OP_SIZE, [this.width, this.height]]; // 大きさを変えると 中身も 消える
        if (S.clients) S.pending.push(id, OP_SIZE, [this.width, this.height]);
      },
    });
  }

  // ---------- 書きこみ(親 → 子) ----------
  const te = new TextEncoder(), td = new TextDecoder();
  class Buf {
    constructor() { this.a = new Uint8Array(1 << 16); this.v = new DataView(this.a.buffer); this.n = 0; }
    need(k) { if (this.n + k <= this.a.length) return; let s = this.a.length * 2; while (s < this.n + k) s *= 2; const b = new Uint8Array(s); b.set(this.a.subarray(0, this.n)); this.a = b; this.v = new DataView(b.buffer); }
    u8(x) { this.need(1); this.a[this.n++] = x; }
    u16(x) { this.need(2); this.v.setUint16(this.n, x, true); this.n += 2; }
    i16(x) { this.need(2); this.v.setInt16(this.n, x, true); this.n += 2; }
    f32(x) { this.need(4); this.v.setFloat32(this.n, x, true); this.n += 4; }
    bytes(b) { this.need(b.length); this.a.set(b, this.n); this.n += b.length; }
    take() { const out = this.a.slice(0, this.n); this.n = 0; return out; }
  }
  // 子 1人ぶんの 書きこみ係(文字・グラデーションの 番号は 子ごとに ちがう)
  class Enc {
    constructor() { this.b = new Buf(); this.reset(); this.cur = -1; }
    reset() { this.str = new Map(); this.nstr = 0; this.obj = new WeakMap(); this.nobj = 0; this.clearStr = false; this.clearObj = false; }
    maint() { // 番号が ふえすぎたら 一度 わすれる
      if (this.nstr > 20000) { this.str = new Map(); this.nstr = 0; this.b.u8(OP_CLRSTR); this.prevOps = null; }
      if (this.nobj > 30000) { this.obj = new WeakMap(); this.nobj = 0; this.b.u8(OP_CLROBJ); this.prevOps = null; }
    }
    ctx(id) { if (this.cur !== id) { this.cur = id; this.b.u8(OP_CTX); this.b.u16(id); } }
    pre(v) { // 値の中の グラデーション・模様を 先に 送る
      if (v === null || typeof v !== 'object') return;
      if (Array.isArray(v)) { for (const x of v) this.pre(x); return; }
      if (v._def && !this.obj.has(v)) {
        const id = ++this.nobj, D = v._def, b = this.b;
        if (v instanceof CanvasGradient) {
          for (let i = 1; i < D.stops.length; i += 2) this.pre(D.stops[i]);
          this.obj.set(v, id);
          b.u8(OP_GRAD); b.u16(id); b.u8(D.t); this.val(D.a);
          b.u8(D.stops.length / 2); for (let i = 0; i < D.stops.length; i += 2) { b.f32(D.stops[i]); this.val(D.stops[i + 1]); }
        } else {
          this.obj.set(v, id);
          b.u8(OP_PAT); b.u16(id); this.val(D.src); this.val(D.rep);
        }
      }
    }
    val(v) {
      const b = this.b;
      switch (typeof v) {
        case 'number':
          if (Number.isInteger(v)) {
            if (v >= -128 && v <= 127) { b.u8(T_I8); b.need(1); b.v.setInt8(b.n++, v); return; }
            if (v >= -32768 && v <= 32767) { b.u8(T_I16); b.i16(v); return; }
          } else if (Math.abs(v) < 7.99) { b.u8(T_Q2); b.i16(Math.round(v * 4096)); return; }
          else if (Math.abs(v) < 4000) { b.u8(T_Q); b.i16(Math.round(v * 8)); return; }
          b.u8(T_F32); b.f32(v); return;
        case 'string': {
          const id = this.str.get(v);
          if (id !== undefined) { b.u8(T_S); b.u16(id); return; }
          const nid = this.nstr++; this.str.set(v, nid);
          const by = te.encode(v); b.u8(T_SD); b.u16(nid); b.u16(by.length); b.bytes(by); return;
        }
        case 'boolean': b.u8(v ? T_TRUE : T_FALSE); return;
        case 'object':
          if (v === null) break;
          if (Array.isArray(v)) { b.u8(T_ARR); b.u8(Math.min(255, v.length)); for (let i = 0; i < v.length && i < 255; i++) this.val(v[i]); return; }
          if (v instanceof HTMLImageElement) { b.u8(T_IMG); this.val(v.getAttribute('src') || v.src); return; }
          if (v instanceof HTMLCanvasElement) { if (v._sid) { b.u8(T_CNV); b.u16(v._sid); return; } break; }
          if (v._def) { const id = this.obj.get(v); if (id !== undefined) { b.u8(v instanceof CanvasGradient ? T_GRAD : T_PAT); b.u16(id); return; } }
          break;
      }
      b.u8(T_NULL);
    }
    op(op, a) {
      for (let i = 0; i < a.length; i++) this.pre(a[i]);
      const b = this.b; b.u8(op); b.u8(a.length);
      for (let i = 0; i < a.length; i++) this.val(a[i]);
    }
    // 裏キャンバスの命令 [id, op, args, ...]
    offscreen(list) { for (let i = 0; i < list.length; i += 3) { this.ctx(list[i]); this.op(list[i + 1], list[i + 2]); } }
  }
  function eqBytes(a, b) { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
  function u8cat(parts) { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; }

  // 子が つながったとき: 今ある 裏キャンバスを ぜんぶ 送る
  function encodeJoin(enc) {
    enc.maint();
    for (const [id, L] of S.logs) {
      if (!L.ref.deref()) { S.logs.delete(id); continue; }
      enc.ctx(id);
      for (let i = 0; i < L.ops.length; i += 2) enc.op(L.ops[i], L.ops[i + 1]);
    }
    return enc.b.take();
  }
  // 毎フレーム: 裏キャンバスの 変化 + 音 + 状態 + (送れるなら)メイン画面
  function encodeFrame(enc, withMain, meta) {
    enc.maint();
    const b = enc.b;
    for (const id of S.freed) { b.u8(OP_FREE); b.u16(id); }
    enc.offscreen(S.pending);
    for (const a of S.audio) { b.u8(OP_AUDIO); enc.val(a); }
    if (meta) { b.u8(OP_META); enc.val(meta); }
    if (withMain) {
      // 前に 送った フレームと 同じ 命令は「くりかえし」で すませる
      enc.ctx(0); b.u8(OP_FBEGIN);
      const F = S.frameOps, prev = enc.prevOps || [], cur = [];
      let run = 0, c = 0;
      const flush = () => { while (run > 0) { const k = Math.min(run, 65535); b.u8(OP_REP); b.u16(k); run -= k; } };
      const skip = k => { b.u8(OP_SKIP); b.u16(k); c += k; };
      const same = (pv, by) => pv && pv.length === by.length && eqBytes(pv, by);
      for (let i = 0; i < F.length; i += 2) {
        const p0 = b.n; for (const x of F[i + 1]) enc.pre(x);
        const st = b.n; enc.op(F[i], F[i + 1]);
        const bytes = b.a.slice(st, b.n); cur.push(bytes);
        if (st === p0) {
          if (same(prev[c], bytes)) { b.n = st; run++; c++; continue; }
          let k = 1; for (; k <= 48; k++) if (same(prev[c + k], bytes)) break;
          if (k <= 48) { b.n = st; flush(); skip(k); run = 1; c++; continue; }
        }
        b.n = st; flush(); b.bytes(bytes);
        if (prev[c] && prev[c][0] === bytes[0]) skip(1); // 中身だけ 変わった 命令
      }
      flush();
      b.u8(OP_FEND);
      enc.prevOps = cur;
    }
    return b.take();
  }
  // メイン画面の 記録の 始まり: 今の 線の色などを 先に 入れておく
  function beginMain(g) {
    S.frameOps.length = 0; S.recMain = true;
    for (let i = 0; i < PROPS.length; i++) { const v = g[PROPS[i]]; if (v !== undefined) S.frameOps.push(P0 + i, [v]); }
  }
  function endMain() { S.recMain = false; }
  function afterSend() { S.pending.length = 0; S.audio.length = 0; S.freed.length = 0; }

  // ---------- 読みとり(子) ----------
  class Dec {
    constructor(mainCtx) {
      this.main = mainCtx; this.str = []; this.obj = []; this.cnv = new Map(); this.img = new Map();
      this.cur = 0; this.frame = null; this.latest = null; this.meta = null; this.onAudio = null;
    }
    image(src) {
      let im = this.img.get(src);
      if (!im) { for (const k in IMG) if (IMG[k].getAttribute('src') === src) { im = IMG[k]; break; } }
      if (!im) { im = new Image(); im.src = src; }
      this.img.set(src, im); return im;
    }
    val() {
      const v = this.v, t = v.getUint8(this.p++);
      switch (t) {
        case T_F32: { const x = v.getFloat32(this.p, true); this.p += 4; return x; }
        case T_I8: return v.getInt8(this.p++);
        case T_I16: { const x = v.getInt16(this.p, true); this.p += 2; return x; }
        case T_Q: { const x = v.getInt16(this.p, true) / 8; this.p += 2; return x; }
        case T_Q2: { const x = v.getInt16(this.p, true) / 4096; this.p += 2; return x; }
        case T_S: { const x = this.str[v.getUint16(this.p, true)]; this.p += 2; return x; }
        case T_SD: { const id = v.getUint16(this.p, true), n = v.getUint16(this.p + 2, true); this.p += 4; const s = td.decode(this.u.subarray(this.p, this.p + n)); this.p += n; this.str[id] = s; return s; }
        case T_TRUE: return true;
        case T_FALSE: return false;
        case T_ARR: { const n = v.getUint8(this.p++), a = new Array(n); for (let i = 0; i < n; i++) a[i] = this.val(); return a; }
        case T_GRAD: case T_PAT: { const x = this.obj[v.getUint16(this.p, true)]; this.p += 2; return x || null; }
        case T_IMG: return this.image(this.val());
        case T_CNV: { const id = v.getUint16(this.p, true); this.p += 2; const c = this.cnv.get(id); return c ? c.c : null; }
      }
      return null;
    }
    feed(u8) {
      this.u = u8; this.v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.p = 0;
      const v = this.v, end = u8.length;
      while (this.p < end) {
        const op = v.getUint8(this.p++);
        if (op >= 0xF0 && op !== OP_SIZE) {
          switch (op) {
            case OP_CTX: this.cur = v.getUint16(this.p, true); this.p += 2; break;
            case OP_FREE: { const id = v.getUint16(this.p, true); this.p += 2; this.cnv.delete(id); break; }
            case OP_GRAD: {
              const id = v.getUint16(this.p, true); this.p += 2; const t = v.getUint8(this.p++); const a = this.val();
              const n = v.getUint8(this.p++); let gr = null;
              try { gr = t === 0 ? this.main.createLinearGradient(...a) : t === 1 ? this.main.createRadialGradient(...a) : this.main.createConicGradient(...a); } catch (e) { }
              for (let i = 0; i < n; i++) { const o = v.getFloat32(this.p, true); this.p += 4; const c = this.val(); try { gr && gr.addColorStop(o, c); } catch (e) { } }
              this.obj[id] = gr; break;
            }
            case OP_PAT: { const id = v.getUint16(this.p, true); this.p += 2; const src = this.val(), rep = this.val(); let p = null; try { if (src) p = this.main.createPattern(src, rep); } catch (e) { } this.obj[id] = p; break; }
            case OP_CLROBJ: this.obj = []; break;
            case OP_CLRSTR: this.str = []; break;
            case OP_FBEGIN: this.frame = []; this.prevF = this.latest || []; this.pc = 0; break;
            case OP_REP: { const k = v.getUint16(this.p, true); this.p += 2; const F = this.frame, P = this.prevF; if (!F) break; for (let i = 0; i < k; i++) { const at = this.pc * 2; F.push(P[at], P[at + 1]); this.pc++; } break; }
            case OP_SKIP: this.pc += v.getUint16(this.p, true); this.p += 2; break;
            case OP_FEND: this.latest = this.frame; this.frame = null; break;
            case OP_AUDIO: { const a = this.val(); if (this.onAudio) this.onAudio(a); break; }
            case OP_META: this.meta = this.val(); break;
          }
          continue;
        }
        const n = v.getUint8(this.p++), a = new Array(n);
        for (let i = 0; i < n; i++) a[i] = this.val();
        if (this.cur === 0) { if (this.frame) this.frame.push(op, a); }
        else this.off(this.cur, op, a);
      }
    }
    off(id, op, a) {
      if (op === OP_SIZE) {
        let C = this.cnv.get(id);
        if (!C) { const c = document.createElement('canvas'); C = { c, g: null }; this.cnv.set(id, C); }
        C.c.width = a[0]; C.c.height = a[1]; C.g = C.c.getContext('2d');
        return;
      }
      const C = this.cnv.get(id); if (!C) return;
      apply(C.g, op, a);
    }
    // いちばん新しい メイン画面を 描く(base = この端末の 拡大と ずらし)
    draw(g, base) {
      const F = this.latest; if (!F) return false;
      g.save(); g.setTransform(...base);
      let depth = 0;
      for (let i = 0; i < F.length; i += 2) {
        const op = F[i], a = F[i + 1];
        if (op === M_SAVE) depth++;
        else if (op === M_RESTORE) { if (depth <= 0) continue; depth--; }
        else if (op === M_SETTF) { g.setTransform(...base); g.transform(...a); continue; }
        else if (op === M_RESETTF) { g.setTransform(...base); continue; }
        apply(g, op, a);
      }
      while (depth-- > 0) g.restore();
      g.restore();
      return true;
    }
  }
  function apply(g, op, a) {
    try {
      if (op >= P0) { g[PROPS[op - P0]] = a[0]; return; }
      const name = METHODS[op];
      if (op === 27 && !a[0]) return; // 画像がない drawImage
      g[name](...a);
    } catch (e) { }
  }

  // ---------- 音も 子で 鳴らす ----------
  function hookAudio() {
    for (const k of ['sfx', 'bgm', 'engine', 'engineStop']) {
      const orig = Audio2[k];
      Audio2[k] = function (...a) { if (S.clients && S.role === 'host') S.audio.push([k, ...a.map(x => x === undefined ? null : x)]); return orig.apply(Audio2, a); };
      Audio2['_' + k] = orig;
    }
  }
  function playAudio(a) {
    const [k, ...args] = a; const f = Audio2['_' + k] || Audio2[k];
    if (typeof f === 'function') { try { f.apply(Audio2, args.map(x => x === null ? undefined : x)); } catch (e) { } }
  }

  return Object.assign(S, { Enc, Dec, encodeJoin, encodeFrame, beginMain, endMain, afterSend, hookAudio, playAudio, u8cat });
})();
