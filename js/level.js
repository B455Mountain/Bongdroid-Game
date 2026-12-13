/* ============ level.js — three stage layouts + parallax city data ============ */
'use strict';

const KILL_Y = 700;      // fall below this = lose a life
const GROUND_Y = 460;    // top of standard ground

/* ---------- parallax city generator (per-stage palette/seed) ---------- */
function buildCity(opts) {
  const rng = mulberry32(opts.seed);
  const far = [];
  let fx = -100;
  while (fx < opts.farSpan) {
    const w = 60 + rng() * 130;
    const h = 90 + rng() * 240;
    far.push({ x: fx, w, h });
    fx += w + 8 + rng() * 40;
  }
  const mid = [];
  let mx = -80;
  while (mx < opts.midSpan) {
    const w = 90 + rng() * 160;
    const h = 150 + rng() * 260;
    mid.push({ x: mx, w, h, tank: rng() < 0.35, antenna: rng() < 0.5 });
    mx += w + 30 + rng() * 90;
  }
  const stars = [];
  for (let i = 0; i < 90; i++) {
    stars.push({ x: rng() * 2400, y: rng() * 300, r: 0.6 + rng() * 1.3, tw: rng() * 6.28 });
  }
  const fg = [];
  for (let i = 0; i < opts.fgCount; i++) {
    fg.push({ x: 300 + i * (opts.W / opts.fgCount) + rng() * 300, y: -40, w: 26, h: 640 });
  }
  return { far, mid, stars, fg, signs: opts.signs };
}

/* ---------- shared base ---------- */
function stageBase(over) {
  return Object.assign({
    W: 7000,
    GROUND_Y, KILL_Y,
    spawn: { x: 80, y: GROUND_Y - 46 },
    platforms: [], movers: [], spikes: [], saws: [], lasers: [],
    enemies: [], orbs: [], hearts: [], checkpoints: [], hints: [],
    goal: null, boss: null,
  }, over);
}

/* ======================= STAGE 1 — CHILL FACTORY ======================= */
const STAGE1 = stageBase({
  name: 'CHILL FACTORY',
  W: 7200,
  spawn: { x: 80, y: GROUND_Y - 46 },
  platforms: [
    { x: 0,    y: GROUND_Y, w: 700,  h: 260 },
    { x: 740,  y: 400, w: 120,  h: 22 },
    { x: 820,  y: GROUND_Y, w: 800,  h: 260 },
    { x: 1620, y: GROUND_Y, w: 530,  h: 260 },
    { x: 2150, y: GROUND_Y, w: 300,  h: 260 },
    /* pit 2450..3060 — vertical movers */
    { x: 3060, y: GROUND_Y, w: 1140, h: 260 },
    { x: 4200, y: GROUND_Y, w: 320,  h: 260 },
    /* pit 4520..5200 — stair platforms */
    { x: 4580, y: 400, w: 120, h: 20 },
    { x: 4760, y: 330, w: 120, h: 20 },
    { x: 4940, y: 270, w: 120, h: 20 },
    { x: 5200, y: GROUND_Y, w: 500,  h: 260 },
    /* pit 5700..6500 — final gauntlet movers */
    { x: 6500, y: GROUND_Y, w: 700,  h: 260 },
  ],
  movers: [
    { x: 2510, y: 420, w: 110, h: 18, axis: 'y', range: 110, speed: 90,  phase: 0 },
    { x: 2730, y: 390, w: 110, h: 18, axis: 'y', range: 130, speed: 110, phase: 2.1 },
    { x: 2950, y: 420, w: 110, h: 18, axis: 'y', range: 100, speed: 80,  phase: 4.2 },
    { x: 5770, y: 430, w: 120, h: 18, axis: 'x', range: 150, speed: 120, phase: 0 },
    { x: 6070, y: 400, w: 120, h: 18, axis: 'x', range: 150, speed: 140, phase: 3.1 },
    { x: 6340, y: 430, w: 120, h: 18, axis: 'x', range: 100, speed: 100, phase: 1.5 },
  ],
  spikes: [
    { x: 1300, y: GROUND_Y - 22, w: 70, h: 22 },
    { x: 1420, y: GROUND_Y - 22, w: 70, h: 22 },
  ],
  saws: [
    { x: 1870, y: 434, r: 26, axis: 'x', range: 180, speed: 130, phase: 0 },
    { x: 4690, y: 340, r: 24, axis: 'y', range: 95,  speed: 150, phase: 1.0 },
  ],
  lasers: [
    { x: 3300, y1: 160, y2: GROUND_Y, period: 2.4, onDur: 1.05, phase: 0 },
    { x: 3500, y1: 160, y2: GROUND_Y, period: 2.4, onDur: 1.05, phase: 1.2 },
    { x: 3700, y1: 160, y2: GROUND_Y, period: 2.4, onDur: 1.05, phase: 0.6 },
  ],
  enemies: [
    { kind: 'walker', x: 880,  minX: 860,  maxX: 1220, speed: 70 },
    { kind: 'walker', x: 3760, minX: 3760, maxX: 4120, speed: 85 },
    { kind: 'hopper', x: 1700, minX: 1640, maxX: 2100, speed: 80 },
    { kind: 'hopper', x: 5450, minX: 5220, maxX: 5660, speed: 85 },
    { kind: 'turret', x: 3880, dir: -1 },
    { kind: 'turret', x: 6560, dir: -1 },
    { kind: 'drone',  x: 2730, y: 290, ampX: 120, ampY: 50, speed: 1.4 },
    { kind: 'drone',  x: 4870, y: 200, ampX: 90,  ampY: 40, speed: 1.7 },
    { kind: 'drone',  x: 6180, y: 280, ampX: 130, ampY: 60, speed: 1.6 },
    { kind: 'drone',  x: 1050, y: 240, ampX: 100, ampY: 45, speed: 1.5 },
    { kind: 'hopper', x: 3300, minX: 3100, maxX: 3600, speed: 85 },
    { kind: 'turret', x: 4350, dir: -1 },
  ],
  orbs: [
    { x: 260, y: 390 }, { x: 300, y: 370 }, { x: 340, y: 390 },
    { x: 800, y: 350 },
    { x: 1335, y: 380 }, { x: 1455, y: 380 },
    { x: 1780, y: 330 }, { x: 1870, y: 310 }, { x: 1960, y: 330 },
    { x: 2565, y: 330 }, { x: 2785, y: 290 }, { x: 3005, y: 340 },
    { x: 3400, y: 380 }, { x: 3600, y: 380 },
    { x: 4640, y: 350 }, { x: 4820, y: 280 }, { x: 5000, y: 220 },
    { x: 5350, y: 380 }, { x: 5390, y: 360 }, { x: 5430, y: 380 },
    { x: 5550, y: 330 },
    { x: 5830, y: 380 }, { x: 5980, y: 340 }, { x: 6130, y: 350 },
    { x: 6280, y: 370 }, { x: 6400, y: 380 },
    { x: 6650, y: 390 }, { x: 6720, y: 370 },
  ],
  hearts: [
    { x: 3120, y: 400 },  // hop reward right after the vertical lift chain
    { x: 5040, y: 190 },  // above the top stair of the pit crossing
  ],
  checkpoints: [
    { x: 2250, y: GROUND_Y },
    { x: 4260, y: GROUND_Y },
    { x: 5300, y: GROUND_Y },
  ],
  hints: [
    { x: 150,  y: 330, text: 'A / D · MOVE' },
    { x: 400,  y: 330, text: 'SPACE · JUMP' },
    { x: 640,  y: 300, text: 'F / RIGHT CLICK · BLAST!' },
    { x: 3230, y: 240, text: 'LASER TIMING!' },
    { x: 5720, y: 300, text: 'STAGE 2 AHEAD →' },
  ],
  goal: { x: 6900, y: GROUND_Y, triggerX: 6800 },
  bg: buildCity({
    seed: 1337, farSpan: 2600, midSpan: 4200, W: 7200, fgCount: 9,
    signs: [
      { x: 700,  y: 210, text: 'CHILL FACTORY',  color: '#ff2244' },
      { x: 1900, y: 170, text: 'BONGDROID™',     color: '#59ff8a' },
      { x: 3050, y: 230, text: 'REUNION DIST.',  color: '#ff2244' },
      { x: 3900, y: 190, text: 'SMOKE & CO.',    color: '#c9ced6' },
    ],
  }),
});

/* ======================= STAGE 2 — TOXIC PIPEWORKS ======================= */
const STAGE2 = stageBase({
  name: 'TOXIC PIPEWORKS',
  W: 6600,
  spawn: { x: 80, y: GROUND_Y - 46 },
  platforms: [
    { x: 0,    y: GROUND_Y, w: 640, h: 260 },   // start pad
    /* pit 640..820 — small hop platform */
    { x: 680,  y: 410, w: 90,  h: 18 },
    { x: 820,  y: GROUND_Y, w: 780, h: 260 },   // turret street
    /* pit 1600..2050 — sky platforms */
    { x: 1660, y: 380, w: 110, h: 18 },
    { x: 1860, y: 340, w: 110, h: 18 },
    { x: 2050, y: GROUND_Y, w: 850, h: 260 },   // spikes + vertical saw
    /* pit 2900..3450 — vertical movers */
    { x: 3450, y: GROUND_Y, w: 950, h: 260 },   // laser alley
    /* pit 4400..5150 — stairs */
    { x: 4460, y: 380, w: 110, h: 18 },
    { x: 4640, y: 320, w: 110, h: 18 },
    { x: 4820, y: 260, w: 110, h: 18 },
    { x: 5000, y: 320, w: 110, h: 18 },
    { x: 5150, y: GROUND_Y, w: 750, h: 260 },   // turret gauntlet
    /* pit 5900..6300 — horizontal shuttles */
    { x: 6300, y: GROUND_Y, w: 300, h: 260 },   // exit pad
  ],
  movers: [
    { x: 2960, y: 420, w: 110, h: 18, axis: 'y', range: 115, speed: 95,  phase: 0 },
    { x: 3160, y: 390, w: 110, h: 18, axis: 'y', range: 135, speed: 115, phase: 2.3 },
    { x: 3350, y: 420, w: 110, h: 18, axis: 'y', range: 105, speed: 85,  phase: 4.1 },
    { x: 5960, y: 430, w: 120, h: 18, axis: 'x', range: 140, speed: 125, phase: 0 },
    { x: 6170, y: 400, w: 120, h: 18, axis: 'x', range: 110, speed: 140, phase: 2.6 },
  ],
  spikes: [
    { x: 2380, y: GROUND_Y - 22, w: 70, h: 22 },
    { x: 2500, y: GROUND_Y - 22, w: 70, h: 22 },
    { x: 2620, y: GROUND_Y - 22, w: 70, h: 22 },
  ],
  saws: [
    { x: 2760, y: 400, r: 25, axis: 'y', range: 100, speed: 140, phase: 0.5 },
    { x: 4720, y: 200, r: 22, axis: 'y', range: 80,  speed: 160, phase: 2.2 },
  ],
  lasers: [
    { x: 3550, y1: 160, y2: GROUND_Y, period: 2.2, onDur: 1.0, phase: 0 },
    { x: 3720, y1: 160, y2: GROUND_Y, period: 2.2, onDur: 1.0, phase: 1.1 },
    { x: 3890, y1: 160, y2: GROUND_Y, period: 2.2, onDur: 1.0, phase: 0.5 },
    { x: 4060, y1: 160, y2: GROUND_Y, period: 2.2, onDur: 1.0, phase: 1.6 },
  ],
  enemies: [
    { kind: 'walker', x: 950,  minX: 930,  maxX: 1480, speed: 75 },
    { kind: 'walker', x: 3950, minX: 3940, maxX: 4330, speed: 90 },
    { kind: 'walker', x: 5250, minX: 5230, maxX: 5820, speed: 80 },
    { kind: 'hopper', x: 2200, minX: 2070, maxX: 2860, speed: 85 },
    { kind: 'hopper', x: 4250, minX: 4150, maxX: 4380, speed: 95 },
    { kind: 'hopper', x: 5550, minX: 5350, maxX: 5870, speed: 90 },
    { kind: 'turret', x: 1300, dir: -1 },
    { kind: 'turret', x: 2560, dir: 1 },
    { kind: 'turret', x: 5750, dir: -1 },
    { kind: 'drone',  x: 1250, y: 250, ampX: 110, ampY: 45, speed: 1.5 },
    { kind: 'drone',  x: 1830, y: 220, ampX: 95,  ampY: 55, speed: 1.6 },
    { kind: 'drone',  x: 3100, y: 260, ampX: 120, ampY: 50, speed: 1.5 },
    { kind: 'drone',  x: 4750, y: 170, ampX: 100, ampY: 45, speed: 1.8 },
    { kind: 'drone',  x: 5450, y: 260, ampX: 125, ampY: 55, speed: 1.6 },
    { kind: 'drone',  x: 6050, y: 290, ampX: 90,  ampY: 40, speed: 1.7 },
    { kind: 'drone',  x: 5850, y: 240, ampX: 100, ampY: 45, speed: 1.6 },
  ],
  orbs: [
    { x: 240, y: 380 }, { x: 290, y: 360 },
    { x: 720, y: 360 },
    { x: 1100, y: 350 }, { x: 1300, y: 320 }, { x: 1500, y: 360 },
    { x: 1715, y: 330 }, { x: 1915, y: 290 },
    { x: 2415, y: 370 }, { x: 2535, y: 370 }, { x: 2655, y: 370 },
    { x: 2760, y: 300 },
    { x: 3015, y: 330 }, { x: 3215, y: 290 }, { x: 3405, y: 340 },
    { x: 3630, y: 380 }, { x: 3800, y: 380 }, { x: 3975, y: 380 },
    { x: 4515, y: 330 }, { x: 4695, y: 270 }, { x: 4875, y: 210 },
    { x: 5055, y: 270 },
    { x: 5350, y: 370 }, { x: 5500, y: 340 }, { x: 5650, y: 370 },
    { x: 6020, y: 380 }, { x: 6220, y: 360 },
    { x: 6400, y: 390 },
  ],
  hearts: [
    { x: 4965, y: 200 },  // above the stair gap — rewards a precise hop
    { x: 6330, y: 395 },  // exit-pad treat just before the goal
  ],
  checkpoints: [
    { x: 2120, y: GROUND_Y },
    { x: 3520, y: GROUND_Y },
    { x: 5220, y: GROUND_Y },
  ],
  hints: [
    { x: 170,  y: 320, text: 'STAGE 2 · TOXIC PIPEWORKS' },
    { x: 1240, y: 290, text: 'TURRETS BITE — BLAST THEM (F)' },
    { x: 2150, y: 300, text: 'WATCH THE SAW!' },
    { x: 3480, y: 240, text: 'LASER ALLEY →' },
    { x: 5170, y: 300, text: 'FINAL GAUNTLET →' },
  ],
  goal: { x: 6450, y: GROUND_Y, triggerX: 6370 },
  bg: buildCity({
    seed: 4242, farSpan: 2200, midSpan: 3800, W: 6600, fgCount: 10,
    signs: [
      { x: 600,  y: 200, text: 'TOXIC PIPEWORKS', color: '#59ff8a' },
      { x: 1650, y: 170, text: 'SLUDGE & CO.',    color: '#ff2244' },
      { x: 2900, y: 230, text: 'DO NOT INHALE',   color: '#c9ced6' },
      { x: 3600, y: 190, text: 'MUNICIPAL GRIME', color: '#59ff8a' },
    ],
  }),
});

/* ======================= STAGE 3 — CRIMSON CORE ======================= */
const STAGE3 = stageBase({
  name: 'CRIMSON CORE',
  W: 5400,
  spawn: { x: 80, y: GROUND_Y - 46 },
  platforms: [
    { x: 0,    y: GROUND_Y, w: 900,  h: 260 },   // landing
    /* pit 900..1320 — horizontal shuttles */
    { x: 1320, y: GROUND_Y, w: 780,  h: 260 },   // turret lane
    /* pit 2100..2500 — stairs */
    { x: 2160, y: 390, w: 110, h: 18 },
    { x: 2330, y: 330, w: 110, h: 18 },
    { x: 2500, y: GROUND_Y, w: 800,  h: 260 },   // laser yard
    /* pit 3300..3700 — vertical movers */
    { x: 3700, y: GROUND_Y, w: 1700, h: 260 },   // arena + finale plaza
  ],
  movers: [
    { x: 970,  y: 430, w: 120, h: 18, axis: 'x', range: 130, speed: 125, phase: 0 },
    { x: 1190, y: 400, w: 120, h: 18, axis: 'x', range: 120, speed: 140, phase: 3.2 },
    { x: 3380, y: 420, w: 110, h: 18, axis: 'y', range: 110, speed: 100, phase: 0.7 },
    { x: 3560, y: 390, w: 110, h: 18, axis: 'y', range: 130, speed: 120, phase: 2.9 },
  ],
  spikes: [],
  saws: [
    { x: 3180, y: 434, r: 24, axis: 'x', range: 120, speed: 150, phase: 0 },
  ],
  lasers: [
    { x: 2820, y1: 160, y2: GROUND_Y, period: 2.2, onDur: 1.0, phase: 0 },
    { x: 2960, y1: 160, y2: GROUND_Y, period: 2.2, onDur: 1.0, phase: 1.1 },
  ],
  enemies: [
    { kind: 'turret', x: 1800, dir: -1 },
    { kind: 'turret', x: 3150, dir: 1 },
    { kind: 'hopper', x: 2680, minX: 2560, maxX: 3260, speed: 95 },
    { kind: 'walker', x: 2560, minX: 2540, maxX: 3240, speed: 95 },
    { kind: 'drone',  x: 1600, y: 250, ampX: 110, ampY: 50, speed: 1.6 },
    { kind: 'drone',  x: 2270, y: 200, ampX: 90,  ampY: 45, speed: 1.8 },
    { kind: 'drone',  x: 3050, y: 260, ampX: 100, ampY: 50, speed: 1.7 },
    { kind: 'walker', x: 1450, minX: 1340, maxX: 2060, speed: 90 },
    { kind: 'drone',  x: 3470, y: 240, ampX: 110, ampY: 50, speed: 1.7 },
    { kind: 'turret', x: 3850, dir: -1 },
  ],
  orbs: [
    { x: 250, y: 380 }, { x: 300, y: 360 }, { x: 350, y: 380 },
    { x: 1030, y: 380 }, { x: 1250, y: 360 },
    { x: 1500, y: 350 }, { x: 1700, y: 310 }, { x: 1900, y: 360 },
    { x: 2215, y: 340 }, { x: 2385, y: 280 },
    { x: 2700, y: 370 }, { x: 2890, y: 380 }, { x: 3080, y: 370 },
    { x: 3435, y: 330 }, { x: 3615, y: 300 },
    { x: 3820, y: 380 }, { x: 3900, y: 360 },
    { x: 5220, y: 390 }, { x: 5290, y: 370 },
  ],
  hearts: [
    { x: 1380, y: 395 },  // landing reward after the shuttle gauntlet
    { x: 3980, y: 395 },  // boss-arena entrance — earn it before CORE-9000
  ],
  checkpoints: [
    { x: 2560, y: GROUND_Y },
    { x: 3760, y: GROUND_Y },
  ],
  hints: [
    { x: 170,  y: 320, text: 'STAGE 3 · CRIMSON CORE' },
    { x: 2600, y: 290, text: 'ALMOST THERE →' },
    { x: 3820, y: 300, text: '⚠ CORE-9000 AHEAD ⚠' },
  ],
  boss: { x: 4300, hp: 16, minX: 3900, maxX: 4560 },
  goal: { x: 5000, y: GROUND_Y, triggerX: 4900, boss: true },
  bg: buildCity({
    seed: 9001, farSpan: 2000, midSpan: 3300, W: 5400, fgCount: 7,
    signs: [
      { x: 500,  y: 200, text: 'CRIMSON CORE',    color: '#ff2244' },
      { x: 1500, y: 170, text: 'CORE-9000',       color: '#ff5d78' },
      { x: 2600, y: 220, text: 'DANGER · DANGER', color: '#ff2244' },
      { x: 3400, y: 180, text: 'REUNION AHEAD',   color: '#59ff8a' },
    ],
  }),
});

/* ---------- stage list + mutable active-stage pointer ---------- */
const LEVELS = [STAGE1, STAGE2, STAGE3];
let LEVEL = STAGE1;