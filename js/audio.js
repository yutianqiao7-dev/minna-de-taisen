// ===== 音: WebAudio で合成する効果音とBGM =====
'use strict';
const Audio2 = (() => {
  let ac = null, master, sfxBus, musicBus, comp, noiseBuf, verb;
  let muted = false;
  function init() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
    master = ac.createGain(); master.gain.value = 0.8;
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.9;
    musicBus = ac.createGain(); musicBus.gain.value = 0.42;
    // 簡易リバーブ
    verb = ac.createConvolver();
    const len = ac.sampleRate * 1.6, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    verb.buffer = ir;
    const vg = ac.createGain(); vg.gain.value = 0.22;
    sfxBus.connect(comp); musicBus.connect(comp);
    sfxBus.connect(verb); musicBus.connect(verb); verb.connect(vg); vg.connect(comp);
    comp.connect(master); master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function unlock() { init(); if (ac.state === 'suspended') ac.resume(); if (pendingBgm !== undefined) { const b = pendingBgm; pendingBgm = undefined; bgm(b); } }

  // --- 部品 ---
  function env(g, t, a, d, peak = 1, sus = 0) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + d);
  }
  function osc(type, f0, f1, t, dur, vol, bus = sfxBus, a = 0.004) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, a, dur, vol); o.connect(g); g.connect(bus); o.start(t); o.stop(t + a + dur + 0.05);
    return o;
  }
  function noise(t, dur, vol, ftype = 'lowpass', f0 = 2000, f1 = 300, q = 0.8, bus = sfxBus, a = 0.003) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rand(0.9, 1.1);
    const f = ac.createBiquadFilter(); f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain(); env(g, t, a, dur, vol);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }
  const lastPlay = {};
  const SFX = {
    shoot(t) { noise(t, 0.12, 0.5, 'bandpass', 3000, 600, 1.2); osc('square', 520, 140, t, 0.1, 0.18); osc('sine', 160, 50, t, 0.14, 0.5); },
    shoot2(t) { osc('sawtooth', 900, 200, t, 0.12, 0.15); noise(t, 0.08, 0.3, 'highpass', 4000, 1500); },
    bounce(t) { osc('triangle', 1400, 700, t, 0.06, 0.18); },
    clink(t) { osc('square', 2200, 1800, t, 0.05, 0.08); osc('sine', 3300, 3100, t, 0.08, 0.08); },
    hit(t) { noise(t, 0.25, 0.7, 'lowpass', 3000, 200); osc('square', 300, 60, t, 0.2, 0.3); },
    boom(t) { noise(t, 0.9, 1.0, 'lowpass', 1800, 60, 0.7); osc('sine', 120, 30, t, 0.7, 0.9); noise(t, 0.2, 0.5, 'highpass', 5000, 2000); },
    bigboom(t) { noise(t, 1.6, 1.2, 'lowpass', 2400, 40, 0.7); osc('sine', 90, 22, t, 1.3, 1.0); osc('sawtooth', 70, 30, t, 0.6, 0.3); noise(t + 0.05, 0.4, 0.6, 'bandpass', 1500, 300); },
    crate(t) { noise(t, 0.3, 0.7, 'bandpass', 900, 250, 2); osc('triangle', 180, 90, t, 0.15, 0.3); },
    pickup(t) { [0, 4, 7, 12].forEach((n, i) => osc('square', 660 * Math.pow(2, n / 12), 0, t + i * 0.055, 0.12, 0.12)); osc('sine', 1320, 2640, t, 0.3, 0.1); },
    power(t) { osc('sawtooth', 200, 1200, t, 0.35, 0.12); osc('sine', 400, 2400, t, 0.35, 0.15); },
    laser(t) { osc('sawtooth', 1800, 80, t, 0.6, 0.25); osc('square', 900, 60, t, 0.55, 0.15); noise(t, 0.5, 0.4, 'bandpass', 4000, 800, 3); },
    charge(t) { osc('sine', 200, 1600, t, 0.4, 0.2); },
    missile(t) { noise(t, 0.4, 0.5, 'bandpass', 1500, 4000, 2); osc('sawtooth', 300, 600, t, 0.3, 0.08); },
    shield(t) { osc('sine', 600, 1200, t, 0.3, 0.2); osc('triangle', 900, 1800, t + 0.05, 0.3, 0.12); },
    place(t) { osc('sine', 300, 150, t, 0.1, 0.4); noise(t, 0.05, 0.2, 'lowpass', 1500, 400); },
    fuse(t) { noise(t, 0.08, 0.08, 'highpass', 6000, 4000); },
    kick(t) { osc('sine', 180, 60, t, 0.15, 0.6); noise(t, 0.06, 0.4, 'bandpass', 2500, 800, 1.5); },
    powerkick(t) { osc('sine', 220, 40, t, 0.3, 0.9); noise(t, 0.3, 0.8, 'bandpass', 3000, 400, 1); osc('sawtooth', 800, 100, t, 0.2, 0.2); },
    jump(t) { osc('sine', 260, 620, t, 0.12, 0.25); },
    land(t) { osc('sine', 120, 60, t, 0.08, 0.3); noise(t, 0.06, 0.15, 'lowpass', 800, 200); },
    boing(t) { osc('sine', 300, 180, t, 0.18, 0.3); osc('triangle', 600, 300, t, 0.15, 0.1); },
    post(t) { osc('triangle', 1500, 1450, t, 0.6, 0.2); osc('sine', 2300, 2250, t, 0.5, 0.12); osc('sine', 600, 590, t, 0.3, 0.2); },
    whistle(t) { const o = osc('square', 2300, 2300, t, 0.5, 0.1); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 28; lg.gain.value = 120; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.6); },
    whistleLong(t) { [0, 0.3, 0.6].forEach((d, i) => { const o = osc('square', 2300, 2300, t + d, i === 2 ? 0.8 : 0.2, 0.09); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 30; lg.gain.value = 140; l.connect(lg); lg.connect(o.frequency); l.start(t + d); l.stop(t + d + 1); }); },
    cheer(t) { for (let i = 0; i < 4; i++) noise(t + i * 0.1, 2.4, 0.35, 'bandpass', rand(900, 1400), rand(700, 1100), 0.6, sfxBus, 0.25); },
    goal(t) { this.cheer(t); [0, 4, 7, 12, 16].forEach((n, i) => osc('sawtooth', 523 * Math.pow(2, n / 12), 0, t + i * 0.07, 0.25, 0.08)); },
    count(t) { osc('square', 880, 880, t, 0.12, 0.15); osc('sine', 880, 880, t, 0.2, 0.2); },
    go(t) { osc('square', 1760, 1760, t, 0.35, 0.15); osc('sine', 1760, 1760, t, 0.5, 0.2); osc('sawtooth', 880, 880, t, 0.3, 0.06); },
    ok(t) { osc('square', 880, 0, t, 0.06, 0.12); osc('square', 1320, 0, t + 0.06, 0.12, 0.12); },
    move(t) { osc('triangle', 700, 0, t, 0.05, 0.15); },
    death(t) { osc('sawtooth', 800, 60, t, 0.8, 0.25); this.boom(t + 0.05); },
    roundwin(t) { [0, 4, 7, 12].forEach((n, i) => osc('square', 523 * Math.pow(2, n / 12), 0, t + i * 0.1, i === 3 ? 0.5 : 0.12, 0.1)); },
    draw(t) { [7, 4, 0].forEach((n, i) => osc('triangle', 440 * Math.pow(2, n / 12), 0, t + i * 0.15, 0.2, 0.15)); },
    fanfare(t) {
      const seq = [[0, 0.12], [0, 0.12], [0, 0.12], [5, 0.36], [9, 0.36], [7, 0.24], [9, 0.12], [12, 0.8]]; let tt = t;
      for (const [n, d] of seq) { osc('square', 523 * Math.pow(2, n / 12), 0, tt, d, 0.1); osc('sawtooth', 261 * Math.pow(2, n / 12), 0, tt, d, 0.05); tt += d; }
    },
    warn(t) { osc('square', 1200, 1200, t, 0.08, 0.08); },
    fall(t) { noise(t, 0.25, 0.6, 'lowpass', 600, 80); osc('sine', 90, 40, t, 0.2, 0.6); },
    dash(t) { noise(t, 0.2, 0.4, 'bandpass', 1200, 3500, 1.5); },
    // おしだしアリーナ
    bump(t) { osc('sine', 140, 50, t, 0.22, 0.8); osc('triangle', 420, 160, t, 0.14, 0.25); noise(t, 0.08, 0.35, 'lowpass', 1800, 300); },
    bumpSmall(t) { osc('sine', 200, 90, t, 0.1, 0.35); osc('triangle', 600, 300, t, 0.07, 0.08); },
    splash(t) { noise(t, 1.1, 0.9, 'lowpass', 900, 60, 0.8); osc('sine', 70, 25, t, 0.9, 0.8); noise(t + 0.1, 0.8, 0.4, 'bandpass', 600, 200, 1.5); for (let i = 0; i < 6; i++) osc('sine', rand(200, 500), rand(80, 150), t + 0.2 + i * 0.09, 0.08, 0.15); },
    brace(t) { osc('square', 110, 80, t, 0.12, 0.12); osc('sine', 220, 110, t, 0.2, 0.3); },
    crumble(t) { noise(t, 0.6, 0.5, 'lowpass', 500, 80, 0.7); osc('sine', 60, 35, t, 0.5, 0.4); },
    // レース
    lap(t) { [0, 7, 12].forEach((n, i) => osc('square', 784 * Math.pow(2, n / 12), 0, t + i * 0.08, 0.14, 0.12)); },
    finalLap(t) { [0, 4, 7, 12, 7, 12].forEach((n, i) => osc('sawtooth', 659 * Math.pow(2, n / 12), 0, t + i * 0.09, 0.14, 0.1)); },
    nitro(t) { noise(t, 0.7, 0.6, 'bandpass', 600, 3000, 1.2); osc('sawtooth', 120, 400, t, 0.5, 0.15); },
    pad(t) { osc('sine', 500, 1500, t, 0.18, 0.2); noise(t, 0.2, 0.3, 'highpass', 3000, 6000); },
    crash(t) { noise(t, 0.25, 0.6, 'lowpass', 2500, 300); osc('square', 180, 60, t, 0.15, 0.2); osc('triangle', 900, 500, t, 0.08, 0.08); },
    skid(t) { noise(t, 0.22, 0.12, 'bandpass', 2600, 2000, 4); },
    finish(t) { this.cheer(t); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => osc('square', 523 * Math.pow(2, n / 12), 0, t + i * 0.06, 0.2, 0.08)); },
    // エアホッケー
    puck(t) { osc('triangle', 1800, 900, t, 0.05, 0.35); noise(t, 0.04, 0.5, 'highpass', 5000, 2500); osc('sine', 500, 250, t, 0.06, 0.3); },
    puckWall(t) { osc('triangle', 1100, 700, t, 0.05, 0.25); noise(t, 0.05, 0.3, 'bandpass', 3000, 1500, 2); },
    horn(t) { [0, 0.02].forEach(d => { osc('sawtooth', 220 + d * 1000, 0, t + d, 0.9, 0.12); osc('square', 330, 0, t + d, 0.9, 0.06); }); noise(t, 0.6, 0.3, 'lowpass', 1500, 400); },
    smash(t) { noise(t, 0.12, 0.5, 'bandpass', 2000, 5000, 1.5); osc('sine', 300, 900, t, 0.1, 0.15); },
  };
  function sfx(name, minGap = 0.03) {
    if (!ac || muted) return;
    const now = ac.currentTime;
    if (lastPlay[name] && now - lastPlay[name] < minGap) return;
    lastPlay[name] = now;
    SFX[name] && SFX[name](now + 0.005);
  }

  // --- BGM: 小さなシーケンサー ---
  const N = s => { // 'C4' -> 周波数
    const m = /^([A-G])(#|b)?(\d)$/.exec(s); if (!m) return 0;
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * Math.pow(2, (base + (parseInt(m[3]) + 1) * 12 - 69) / 12);
  };
  const SONGS = {
    menu: { bpm: 112, bars: 4, chords: [['C3', 'E3', 'G3', 'B3'], ['A2', 'C3', 'E3', 'G3'], ['F2', 'A2', 'C3', 'E3'], ['G2', 'B2', 'D3', 'F3']],
      lead: ['E5', '', 'G5', '', 'B5', '', 'A5', 'G5', 'E5', '', '', '', 'C5', '', 'D5', '', 'E5', '', 'C5', '', 'A4', '', 'C5', 'E5', 'D5', '', '', '', '', '', '', '', 'F5', '', 'E5', '', 'C5', '', 'A4', '', 'C5', '', 'D5', '', 'E5', '', 'G5', '', 'F5', '', 'D5', '', 'B4', '', 'D5', 'F5', 'G5', '', '', '', '', '', '', ''],
      drums: 'soft', lead2: 'triangle' },
    tank: { bpm: 138, bars: 4, chords: [['D2', 'A2', 'D3', 'F3'], ['D2', 'A2', 'D3', 'F3'], ['Bb1', 'F2', 'Bb2', 'D3'], ['C2', 'G2', 'C3', 'E3']],
      lead: ['D5', '', 'D5', 'F5', '', 'D5', 'A5', '', 'G5', '', 'F5', '', 'E5', '', 'F5', '', 'D5', '', '', '', '', '', 'A4', '', 'C5', '', 'D5', '', '', '', '', '', 'Bb4', '', 'Bb4', 'D5', '', 'F5', 'Bb5', '', 'A5', '', 'G5', '', 'F5', '', 'E5', '', 'C5', '', 'E5', '', 'G5', '', 'C6', '', 'Bb5', '', 'A5', '', 'G5', '', 'E5', ''],
      drums: 'rock', bassPat: 'eighth', lead2: 'sawtooth' },
    bomb: { bpm: 150, bars: 4, chords: [['F2', 'A2', 'C3', 'E3'], ['G2', 'B2', 'D3', 'F3'], ['E2', 'G#2', 'B2', 'D3'], ['A2', 'C3', 'E3', 'G3']],
      lead: ['C5', '', 'A4', 'C5', 'F5', '', 'E5', 'C5', 'D5', '', '', 'B4', '', 'G4', '', '', 'B4', '', 'G4', 'B4', 'D5', '', 'F5', 'D5', 'E5', '', '', '', '', '', '', '', 'E5', '', 'D5', 'E5', 'G#5', '', 'B5', 'G#5', 'E5', '', 'D5', '', 'B4', '', 'G#4', '', 'A4', '', 'C5', '', 'E5', '', 'A5', '', 'G5', '', 'E5', '', 'C5', '', 'B4', ''],
      drums: 'bouncy', bassPat: 'bounce', lead2: 'square' },
    soccer: { bpm: 128, bars: 4, chords: [['G2', 'B2', 'D3', 'F#3'], ['E2', 'G2', 'B2', 'D3'], ['C2', 'E2', 'G2', 'B2'], ['D2', 'F#2', 'A2', 'C3']],
      lead: ['B4', '', 'D5', '', 'G5', '', 'F#5', 'G5', 'A5', '', 'G5', '', 'D5', '', '', '', 'E5', '', 'G5', '', 'B5', '', 'A5', 'G5', 'E5', '', '', '', '', '', 'D5', '', 'C5', '', 'E5', '', 'G5', '', 'B5', '', 'A5', '', 'G5', '', 'E5', '', 'G5', '', 'F#5', '', 'A5', '', 'D6', '', 'C6', '', 'A5', '', 'F#5', '', 'D5', '', 'E5', 'F#5'],
      drums: 'samba', bassPat: 'eighth', lead2: 'square' },
    sumo: { bpm: 118, bars: 4, chords: [['E2', 'B2', 'E3', 'G3'], ['C2', 'G2', 'C3', 'E3'], ['D2', 'A2', 'D3', 'F#3'], ['B1', 'F#2', 'B2', 'D#3']],
      lead: ['E5', '', '', 'G5', '', 'F#5', 'E5', '', 'B4', '', '', '', 'E5', '', 'G5', '', 'C5', '', '', 'E5', '', 'G5', 'C6', '', 'B5', '', 'G5', '', 'E5', '', '', '', 'D5', '', '', 'F#5', '', 'A5', 'D6', '', 'C6', '', 'A5', '', 'F#5', '', 'D5', '', 'D#5', '', 'F#5', '', 'B5', '', 'A5', '', 'F#5', '', 'D#5', '', 'B4', '', '', ''],
      drums: 'taiko', bassPat: 'eighth', lead2: 'sawtooth' },
    race: { bpm: 156, bars: 4, chords: [['A2', 'E3', 'A3', 'C4'], ['F2', 'C3', 'F3', 'A3'], ['G2', 'D3', 'G3', 'B3'], ['E2', 'B2', 'E3', 'G#3']],
      lead: ['A5', '', 'E5', 'A5', '', 'C6', 'B5', 'A5', 'G5', '', 'E5', '', 'C5', '', 'E5', '', 'F5', '', 'C5', 'F5', '', 'A5', 'G5', 'F5', 'E5', '', 'C5', '', 'A4', '', 'C5', '', 'D5', '', 'G4', 'D5', '', 'G5', 'F5', 'D5', 'B4', '', 'D5', '', 'G5', '', 'B5', '', 'G#5', '', 'E5', '', 'B4', '', 'E5', '', 'G#5', '', 'B5', '', 'E6', '', 'D6', ''],
      drums: 'rock', bassPat: 'eighth', lead2: 'square' },
    hockey: { bpm: 122, bars: 4, chords: [['C3', 'G3', 'C4', 'Eb4'], ['Ab2', 'Eb3', 'Ab3', 'C4'], ['Bb2', 'F3', 'Bb3', 'D4'], ['G2', 'D3', 'G3', 'B3']],
      lead: ['G5', '', 'Eb5', '', 'C5', '', 'Eb5', 'G5', '', '', 'C6', '', 'Bb5', '', 'G5', '', 'Ab5', '', 'Eb5', '', 'C5', '', 'Eb5', 'Ab5', '', '', 'C6', '', 'Eb6', '', 'D6', '', 'Bb5', '', 'F5', '', 'D5', '', 'F5', 'Bb5', '', '', 'D6', '', 'C6', '', 'Bb5', '', 'B5', '', 'G5', '', 'D5', '', 'G5', '', 'B5', '', 'D6', '', 'F6', '', 'D6', ''],
      drums: 'disco', bassPat: 'bounce', lead2: 'sawtooth' },
    paint: { bpm: 132, bars: 4, chords: [['F2', 'A2', 'C3', 'E3'], ['D2', 'F2', 'A2', 'C3'], ['Bb1', 'D2', 'F2', 'A2'], ['C2', 'E2', 'G2', 'Bb2']],
      lead: ['A5', '', 'C6', 'A5', 'F5', '', 'G5', 'A5', '', 'C6', '', 'A5', 'G5', '', 'F5', '', 'F5', '', 'A5', 'F5', 'D5', '', 'E5', 'F5', '', 'A5', '', 'F5', 'E5', '', 'D5', '', 'D5', '', 'F5', 'D5', 'Bb4', '', 'C5', 'D5', '', 'F5', '', 'D5', 'C5', '', 'Bb4', '', 'C5', '', 'E5', 'G5', 'C6', '', 'Bb5', 'G5', 'E5', '', 'G5', '', 'C6', '', 'E6', ''],
      drums: 'bouncy', bassPat: 'bounce', lead2: 'square' },
    gems: { bpm: 126, bars: 4, chords: [['A2', 'C3', 'E3', 'G3'], ['F2', 'A2', 'C3', 'E3'], ['G2', 'B2', 'D3', 'F3'], ['E2', 'G#2', 'B2', 'D3']],
      lead: ['E5', '', 'A5', '', 'C6', '', 'B5', 'A5', 'G5', '', 'E5', '', 'C5', '', 'D5', 'E5', 'F5', '', 'A5', '', 'C6', '', 'A5', '', 'G5', '', 'F5', '', 'E5', '', 'C5', '', 'D5', '', 'G5', '', 'B5', '', 'D6', 'C6', 'B5', '', 'G5', '', 'F5', '', 'D5', '', 'E5', '', 'G#5', '', 'B5', '', 'E6', '', 'D6', '', 'B5', '', 'G#5', '', 'E5', ''],
      drums: 'samba', bassPat: 'eighth', lead2: 'triangle' },
    bike: { bpm: 140, bars: 4, chords: [['E2', 'B2', 'E3', 'G3'], ['C2', 'G2', 'C3', 'E3'], ['D2', 'A2', 'D3', 'F#3'], ['B1', 'F#2', 'B2', 'D3']],
      lead: ['E5', 'G5', 'B5', 'E6', 'B5', 'G5', 'E5', 'G5', 'B5', '', 'A5', '', 'G5', '', 'F#5', '', 'E5', 'G5', 'C6', 'E6', 'C6', 'G5', 'E5', 'G5', 'C6', '', 'B5', '', 'G5', '', 'E5', '', 'D5', 'F#5', 'A5', 'D6', 'A5', 'F#5', 'D5', 'F#5', 'A5', '', 'G5', '', 'F#5', '', 'D5', '', 'B4', 'D5', 'F#5', 'B5', 'F#5', 'D5', 'B4', 'D5', 'F#5', '', 'A5', '', 'B5', '', 'D6', ''],
      drums: 'disco', bassPat: 'eighth', lead2: 'sawtooth' },
    tiles: { bpm: 120, bars: 4, chords: [['D3', 'F#3', 'A3', 'C#4'], ['B2', 'D3', 'F#3', 'A3'], ['G2', 'B2', 'D3', 'F#3'], ['A2', 'C#3', 'E3', 'G3']],
      lead: ['F#5', '', 'A5', '', 'D6', '', 'C#6', '', 'A5', '', 'F#5', '', 'E5', '', '', '', 'D5', '', 'F#5', '', 'B5', '', 'A5', '', 'F#5', '', 'D5', '', 'C#5', '', '', '', 'B4', '', 'D5', '', 'G5', '', 'F#5', '', 'D5', '', 'B4', '', 'D5', '', 'E5', '', 'C#5', '', 'E5', '', 'A5', '', 'G5', '', 'E5', '', 'C#5', '', 'A4', '', '', ''],
      drums: 'soft', bassPat: 'bounce', lead2: 'triangle' },
    tag: { bpm: 160, bars: 4, chords: [['C3', 'E3', 'G3', 'Bb3'], ['F2', 'A2', 'C3', 'Eb3'], ['C3', 'E3', 'G3', 'Bb3'], ['G2', 'B2', 'D3', 'F3']],
      lead: ['C5', 'E5', 'G5', '', 'Bb5', '', 'G5', '', 'C6', '', 'Bb5', 'G5', 'E5', '', 'G5', '', 'F5', 'A5', 'C6', '', 'Eb6', '', 'C6', '', 'A5', '', 'F5', '', 'Eb5', '', 'C5', '', 'C5', 'E5', 'G5', '', 'Bb5', '', 'G5', '', 'E5', '', 'C5', '', 'E5', '', 'G5', '', 'B5', '', 'D6', '', 'B5', '', 'G5', '', 'F5', '', 'D5', '', 'B4', '', 'G4', ''],
      drums: 'bouncy', bassPat: 'bounce', lead2: 'square' },
    snow: { bpm: 116, bars: 4, chords: [['G2', 'B2', 'D3', 'G3'], ['E2', 'G2', 'B2', 'D3'], ['C2', 'E2', 'G2', 'C3'], ['D2', 'F#2', 'A2', 'D3']],
      lead: ['D6', '', 'B5', '', 'G5', '', 'B5', '', 'D6', '', 'G6', '', 'F#6', '', 'D6', '', 'B5', '', 'G5', '', 'E5', '', 'G5', '', 'B5', '', 'E6', '', 'D6', '', 'B5', '', 'C6', '', 'G5', '', 'E5', '', 'G5', '', 'C6', '', 'E6', '', 'D6', '', 'C6', '', 'A5', '', 'F#5', '', 'D5', '', 'F#5', '', 'A5', '', 'D6', '', 'C6', '', 'A5', ''],
      drums: 'soft', bassPat: 'eighth', lead2: 'triangle' },
  };
  let cur = null, nextT = 0, step = 0, timer = null, pendingBgm;
  function bgm(name) {
    if (!ac) { pendingBgm = name; return; }
    if (cur === name) return;
    cur = name; step = 0; nextT = ac.currentTime + 0.1;
    if (timer) clearInterval(timer); timer = null;
    if (!name) return;
    timer = setInterval(schedule, 50);
  }
  function hat(t, v) { noise(t, 0.04, v, 'highpass', 8000, 6000, 0.7, musicBus); }
  function kick(t, v = 0.9) { osc('sine', 150, 40, t, 0.18, v, musicBus); }
  function snare(t, v = 0.45) { noise(t, 0.16, v, 'bandpass', 2200, 1200, 0.8, musicBus); osc('triangle', 220, 160, t, 0.08, 0.25, musicBus); }
  function schedule() {
    if (!cur || muted) { if (ac) nextT = ac.currentTime + 0.1; return; }
    const S = SONGS[cur], sd = 60 / S.bpm / 4;
    while (nextT < ac.currentTime + 0.2) {
      const t = nextT, i = step % (S.bars * 16), bar = Math.floor(i / 16), s = i % 16;
      const ch = S.chords[bar % S.chords.length];
      // ベース
      const bp = S.bassPat || 'quarter';
      const bassOn = bp === 'eighth' ? s % 2 === 0 : bp === 'bounce' ? [0, 3, 6, 8, 10, 14].includes(s) : s % 4 === 0;
      if (bassOn) { const f = N(ch[0]) * (bp === 'bounce' && s % 4 === 2 ? 2 : 1); osc('sawtooth', f, 0, t, sd * 1.6, 0.16, musicBus); osc('sine', f, 0, t, sd * 1.8, 0.3, musicBus); }
      // コード(パッド)
      if (s === 0) for (const n of ch.slice(1)) { const o = osc('triangle', N(n) * 2, 0, t, sd * 15, 0.035, musicBus, 0.08); }
      if (S.drums !== 'soft' && (s === 4 || s === 12 || s === 7)) for (const n of ch.slice(1)) osc('square', N(n) * 2, 0, t, sd * 0.8, 0.02, musicBus);
      // メロディ
      const ln = S.lead[i % S.lead.length];
      if (ln) { let len = 1; while (len < 8 && !S.lead[(i + len) % S.lead.length]) len++; osc(S.lead2 || 'square', N(ln), 0, t, sd * len * 0.9, 0.07, musicBus, 0.01); osc('sine', N(ln) * 2, 0, t, sd * len * 0.6, 0.03, musicBus, 0.01); }
      // ドラム
      const D = S.drums;
      if (D === 'soft') { if (s % 4 === 0) kick(t, 0.4); if (s % 2 === 1) hat(t, 0.05); }
      else if (D === 'rock') { if (s === 0 || s === 8 || s === 10) kick(t); if (s === 4 || s === 12) snare(t); hat(t, s % 2 ? 0.06 : 0.12); }
      else if (D === 'bouncy') { if (s % 4 === 0) kick(t, 0.8); if (s === 4 || s === 12) snare(t, 0.4); if (s % 2 === 1) hat(t, 0.1); }
      else if (D === 'taiko') { if (s === 0 || s === 3 || s === 8 || s === 10) { kick(t, 1.0); osc('triangle', 110, 70, t, 0.25, 0.25, musicBus); } if (s === 4 || s === 12) snare(t, 0.4); if (s % 4 === 2) hat(t, 0.07); }
      else if (D === 'disco') { if (s % 4 === 0) kick(t, 0.85); if (s === 4 || s === 12) snare(t, 0.38); hat(t, s % 4 === 2 ? 0.14 : 0.04); }
      else if (D === 'samba') { if (s === 0 || s === 6 || s === 8 || s === 14) kick(t, 0.7); if (s === 4 || s === 12) snare(t, 0.35); if ([2, 3, 7, 10, 11, 15].includes(s)) hat(t, 0.08); else hat(t, 0.04); }
      nextT += sd; step++;
    }
  }
  // レースのエンジン音(車ごとに1本ずつ鳴らしっぱなしにして高さを変える)
  const engines = [];
  function engine(i, speed, vol) {
    if (!ac || muted) return;
    let e = engines[i];
    if (!e) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(sfxBus); o.start(); o2.start();
      e = engines[i] = { o, o2, f, g };
    }
    const now = ac.currentTime, fr = 45 + speed * 0.22 + i * 3;
    e.o.frequency.setTargetAtTime(fr, now, 0.05); e.o2.frequency.setTargetAtTime(fr * 0.502, now, 0.05);
    e.f.frequency.setTargetAtTime(400 + speed * 2, now, 0.05);
    e.g.gain.setTargetAtTime(vol, now, 0.08);
  }
  function engineStop() { if (!ac) return; for (const e of engines) if (e) e.g.gain.setTargetAtTime(0, ac.currentTime, 0.1); }
  function setMute(m) { if (m) engineStop(); muted = m; if (master) master.gain.value = m ? 0 : 0.8; }
  return { unlock, sfx, bgm, setMute, engine, engineStop, get ctx() { return ac; } };
})();
