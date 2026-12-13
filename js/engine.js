/* ============ engine.js — helpers, input, audio ============ */
'use strict';

/* ---------- math helpers ---------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const aabb = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/* deterministic RNG for backgrounds / decorations */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- input: keyboard + mouse + gamepad ---------- */
const Input = {
  keys: new Set(),
  mouseDown: false,
  mousePressed: false,
  firePressed: false,
  gp: { left: false, right: false, down: false, jump: false, fire: false, pause: false, restart: false },
  gpPrev: {},
  gpConnected: false,

  /* action -> keyboard codes */
  MAP: {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    jump: ['Space', 'KeyW', 'ArrowUp'],
    down: ['ArrowDown', 'KeyS'],
    fire: ['KeyF', 'KeyJ'],
    pause: ['KeyP', 'Escape'],
    restart: ['KeyR'],
    mute: ['KeyM'],
    confirm: ['Enter'],
  },

  init(canvas) {
    const gameCodes = new Set([].concat(...Object.values(this.MAP)));
    window.addEventListener('keydown', (e) => {
      if (gameCodes.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space' || e.code === 'Enter') this.mousePressed = true; // keyboard "click"
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; this.firePressed = false; });

    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouseDown = true; this.mousePressed = true; }
      if (e.button === 2) { this.firePressed = true; } // right click = blaster
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseDown = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('gamepadconnected', (e) => {
      this.gpConnected = true;
      const el = document.getElementById('gp-indicator');
      if (el) el.classList.remove('hidden');
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gpConnected = false;
      const el = document.getElementById('gp-indicator');
      if (el) el.classList.add('hidden');
    });
  },

  /* call once per frame BEFORE reading state */
  update() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads) if (p && p.connected) { pad = p; break; }

    const g = this.gp;
    g.left = g.right = g.down = g.jump = g.fire = g.pause = g.restart = false;
    if (pad) {
      const ax = pad.axes[0] || 0;
      const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      g.left = ax < -0.35 || b(14);
      g.right = ax > 0.35 || b(15);
      g.down = (pad.axes[1] || 0) > 0.5 || b(13);
      g.jump = b(0);            // A / Cross
      g.fire = b(2) || b(4) || b(7); // X / Square / trigger
      g.pause = b(9);           // Start
      g.restart = b(1);         // B
    }
  },

  held(action) {
    const codes = this.MAP[action];
    if (codes) for (const c of codes) if (this.keys.has(c)) return true;
    if (action in this.gp) return this.gp[action];
    return false;
  },

  /* edge-triggered: true only on the frame the action starts */
  pressed(action) {
    const codes = this.MAP[action];
    let now = false;
    if (codes) for (const c of codes) if (this.keys.has(c)) { now = true; break; }
    if (!now && action in this.gp) now = this.gp[action];
    const was = !!this['_prev_' + action];
    this['_prev_' + action] = now;
    return now && !was;
  },

  /* mouse click also counts as jump / confirm press this frame */
  jumpPressed() {
    const jp = this.pressed('jump') || this.mousePressed;
    return jp;
  },

  /* blaster fired this frame (F/J keys, right click, or pad X) */
  firePressedFrame() {
    return this.pressed('fire') || this.firePressed;
  },
};

/* ---------- audio: everything synthesized, no asset files ---------- */
const Sfx = {
  ctx: null,
  master: null,
  musicGain: null,
  muted: false,
  musicTimer: null,
  musicStep: 0,
  nextNoteTime: 0,

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  },

  /* one enveloped oscillator */
  tone({ freq = 440, to = null, dur = 0.12, type = 'square', vol = 0.2, when = 0, dest = null }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },

  /* filtered noise burst */
  noise({ dur = 0.15, vol = 0.25, freq = 800, q = 1, when = 0, type = 'lowpass' }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  },

  jump()      { this.tone({ freq: 240, to: 520, dur: 0.12, type: 'square', vol: 0.14 }); },
  land()      { this.noise({ dur: 0.06, vol: 0.08, freq: 300 }); },
  stomp()     { this.noise({ dur: 0.1, vol: 0.22, freq: 500 }); this.tone({ freq: 160, to: 60, dur: 0.14, type: 'triangle', vol: 0.25 }); },
  pickup()    { this.tone({ freq: 880, dur: 0.07, type: 'sine', vol: 0.16 }); this.tone({ freq: 1318, dur: 0.1, type: 'sine', vol: 0.16, when: 0.06 }); },
  hurt()      { this.tone({ freq: 130, to: 55, dur: 0.28, type: 'sawtooth', vol: 0.22 }); this.noise({ dur: 0.2, vol: 0.12, freq: 250 }); },
  /* giggles: the stoned fit of the hee-hee's */
  giggle() {
    const base = rand(620, 760);
    for (let i = 0; i < 4; i++) {
      this.tone({ freq: base + i * 90, to: base + i * 90 + 160, dur: 0.06, type: 'square', vol: 0.1, when: i * 0.07 });
    }
  },
  /* energy blaster */
  zap() {
    this.tone({ freq: 1150, to: 190, dur: 0.13, type: 'sawtooth', vol: 0.16 });
    this.noise({ dur: 0.07, vol: 0.1, freq: 2400, type: 'highpass' });
  },
  boom() {
    this.noise({ dur: 0.5, vol: 0.3, freq: 220 });
    this.tone({ freq: 90, to: 32, dur: 0.55, type: 'sawtooth', vol: 0.26 });
  },
  turretShot() { this.tone({ freq: 500, to: 220, dur: 0.1, type: 'square', vol: 0.08 }); },
  checkpoint(){ [523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'triangle', vol: 0.16, when: i * 0.09 })); },
  select()    { this.tone({ freq: 660, dur: 0.06, type: 'square', vol: 0.1 }); },
  bubble()    { this.tone({ freq: rand(200, 420), to: rand(600, 900), dur: 0.09, type: 'sine', vol: 0.1 }); },
  fanfare()   {
    [392, 523, 659, 784, 1046].forEach((f, i) =>
      this.tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.18, when: i * 0.11 }));
  },
  gameover()  {
    [330, 262, 208, 156].forEach((f, i) =>
      this.tone({ freq: f, dur: 0.3, type: 'sawtooth', vol: 0.12, when: i * 0.18 }));
  },

  /* --- tiny background sequencer: moody minor arpeggio + bass pulse --- */
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.musicStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    const SPB = 60 / 96;            // 96 BPM, one step per eighth
    const bass = [55, 55, 65.4, 49];           // A1 A1 C2 G1
    const arp  = [220, 261.6, 329.6, 392, 329.6, 261.6]; // A minor feel
    this.musicTimer = setInterval(() => {
      if (!this.ctx) return;
      while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
        // tab was backgrounded (setInterval throttled): resync instead of dumping a burst of late notes
        if (this.nextNoteTime < this.ctx.currentTime) this.nextNoteTime = this.ctx.currentTime;
        const s = this.musicStep;
        const when = this.nextNoteTime - this.ctx.currentTime;
        if (s % 4 === 0) this.tone({ freq: bass[(s >> 2) % 4], dur: 0.3, type: 'triangle', vol: 0.5, when, dest: this.musicGain });
        if (s % 2 === 1) this.tone({ freq: arp[(s >> 1) % 6] * (s % 16 >= 8 ? 1.5 : 1), dur: 0.12, type: 'sine', vol: 0.18, when, dest: this.musicGain });
        this.nextNoteTime += SPB / 2;
        this.musicStep++;
      }
    }, 90);
  },
  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  },
};