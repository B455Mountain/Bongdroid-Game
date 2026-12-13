/* ============ game.js — state machine, world update/render, stages, boss, cutscene, scores ============ */
'use strict';

const CFG = {
  GRAV: 2300,
  FLOAT: 0.82,        // gravity multiplier while rising & holding jump (the stoned float)
  JUMP_V: 760,
  MOVE_ACC: 2400,
  AIR_ACC: 1700,
  MAX_SPD: 270,
  FRICTION: 2000,
  TERM_VY: 1150,
  COYOTE: 0.10,
  BUFFER: 0.14,
  IFRAMES: 1.5,
  MAX_LIVES: 5,      // heart pickups can raise lives up to this cap
  SHOT_COST: 15,
  SHOT_REGEN: 22,     // energy per second
  MAX_SHOTS: 8,
};

const Game = {
  /* ---------- state ---------- */
  state: 'title',          // title | playing | paused | stageclear | cutscene | gameover | results
  t: 0, last: 0,
  cam: { x: 0, y: 0 },
  shake: 0,
  player: null, blunt: null,
  stageIdx: 0,
  walkers: [], drones: [], hoppers: [], turrets: [], orbs: [], hearts: [], cps: [],
  saws: [], lasers: [], movers: [], shots: [], eShots: [], boss: null, party: [],
  particles: [], popups: [],
  score: 0, orbsGot: 0, orbsStage: 0, lives: 3, giggles: 0, stomps: 0, botKills: 0, elapsed: 0,
  totalOrbs: 0, fullHeartCd: 0,
  respawn: { x: 0, y: 0 },
  cut: { t: 0, table: 0, hugged: false },
  clearT: 0,
  goT: 0,
  gateWarned: false,
  lastWin: false,
  finalScore: 0,
  lastEntry: null,
  els: {},

  /* ---------- boot ---------- */
  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    Input.init(this.canvas);
    this.totalOrbs = LEVELS.reduce((s, L) => s + L.orbs.length, 0);

    const $ = (id) => document.getElementById(id);
    this.els = {
      title: $('screen-title'), pause: $('screen-pause'), results: $('screen-results'), board: $('screen-board'),
      rTitle: $('results-title'), rSub: $('results-sub'), rStats: $('results-stats'), rFinal: $('results-final'),
      name: $('player-name'), submit: $('btn-submit'), status: $('submit-status'), submitRow: $('submit-row'),
      boardList: $('board-list'), boardMode: $('board-mode'),
    };

    const click = (id, fn) => $(id).addEventListener('click', () => { Sfx.ensure(); Sfx.select(); fn(); });
    click('btn-start', () => this.startRun());
    click('btn-board-title', () => this.openBoard());
    click('btn-resume', () => this.resume());
    click('btn-restart-pause', () => this.startRun());
    click('btn-quit', () => this.toTitle());
    click('btn-again', () => this.startRun());
    click('btn-board-results', () => this.openBoard());
    click('btn-board-close', () => this.closeBoard());
    click('btn-submit', () => this.submitScore());
    this.els.name.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.submitScore(); e.stopPropagation(); });

    this.loadStage(0);
    this.showScreen('title');
    this.last = performance.now();
    requestAnimationFrame(this.loop.bind(this));
  },

  showScreen(name) {
    for (const k of ['title', 'pause', 'results', 'board']) {
      this.els[k].classList.toggle('hidden', k !== name);
    }
    if (!name) for (const k of ['title', 'pause', 'results', 'board']) this.els[k].classList.add('hidden');
  },

  /* ---------- world setup ---------- */
  loadStage(i) {
    this.stageIdx = i;
    LEVEL = LEVELS[i];
    const L = LEVEL;
    this.player = new Player(L.spawn.x, L.spawn.y);
    this.blunt = new Bluntborg(L.goal.x, L.goal.y);
    this.walkers = L.enemies.filter(e => e.kind === 'walker').map(e => new Walker(e));
    this.drones = L.enemies.filter(e => e.kind === 'drone').map(e => new Drone(e));
    this.hoppers = L.enemies.filter(e => e.kind === 'hopper').map(e => new Hopper(e));
    this.turrets = L.enemies.filter(e => e.kind === 'turret').map(e => new Turret(e));
    this.orbs = L.orbs.map(o => new Orb(o.x, o.y));
    this.hearts = L.hearts.map(h => new Heart(h));
    this.cps = L.checkpoints.map(c => new Checkpoint(c));
    this.saws = L.saws.map(makeSaw);
    this.lasers = L.lasers.map(makeLaser);
    this.movers = L.movers.map(makeMover);
    this.shots = []; this.eShots = [];
    this.boss = L.boss ? new Boss(L.boss) : null;
    this.party = [];
    this.particles = []; this.popups = [];
    this.respawn = { x: L.spawn.x, y: L.spawn.y };
    this.orbsStage = 0; // per-stage orb counter for the HUD (orbsGot stays cumulative)
    this.cut = { t: 0, table: 0, hugged: false };
    this.gateWarned = false;
    this.fullHeartCd = 0;
    this.cam.x = clamp(this.player.cx - 480, 0, L.W - 960);
    this.cam.y = 0;
  },

  startRun() {
    Sfx.ensure();
    if (this.els.name) this.els.name.blur(); // release the name field so Space jumps, not types
    this.score = 0; this.orbsGot = 0; this.lives = 3;
    this.giggles = 0; this.stomps = 0; this.botKills = 0; this.elapsed = 0;
    this.loadStage(0);
    this.state = 'playing';
    this.showScreen(null);
    Sfx.startMusic();
  },

  toTitle() {
    Sfx.stopMusic();
    this.score = 0; this.orbsGot = 0; this.lives = 3;
    this.giggles = 0; this.stomps = 0; this.botKills = 0; this.elapsed = 0;
    this.loadStage(0);
    this.state = 'title';
    this.showScreen('title');
  },

  pause() { if (this.state === 'playing') { this.state = 'paused'; this.showScreen('pause'); } },
  resume() { if (this.state === 'paused') { this.state = 'playing'; this.showScreen(null); } },

  /* ---------- main loop ---------- */
  loop(now) {
    requestAnimationFrame(this.loop.bind(this));
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0) || dt > 0.05) dt = Math.min(0.05, dt || 0.016);
    this.t += dt;
    Input.update();
    this.handleKeys();
    this.update(dt);
    this.render();
    Input.mousePressed = false;
    Input.firePressed = false; // right-click is a one-shot per click, not held fire
  },

  handleKeys() {
    if (Input.pressed('mute')) Sfx.toggleMute();
    switch (this.state) {
      case 'title':
        if (Input.pressed('confirm') || Input.jumpPressed()) this.startRun();
        break;
      case 'playing':
        if (Input.pressed('pause')) this.pause();
        else if (Input.pressed('restart')) this.startRun();
        break;
      case 'paused':
        if (Input.pressed('pause')) this.resume();
        break;
      case 'results':
        if (Input.pressed('confirm') && document.activeElement !== this.els.name) this.startRun();
        break;
    }
  },

  /* ---------- update dispatch ---------- */
  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 1.6);
    switch (this.state) {
      case 'title':
        this.blunt.update(dt);
        this.player.updateTimers(dt);
        this.updateParticles(dt);
        this.updateCamera(dt);
        break;
      case 'playing':
        this.updatePlaying(dt);
        break;
      case 'stageclear':
        this.updateStageClear(dt);
        break;
      case 'cutscene':
        this.updateCutscene(dt);
        break;
      case 'gameover':
        this.updateGameover(dt);
        break;
      case 'results':
        // keep the party alive behind the panel
        this.blunt.update(dt);
        this.player.updateTimers(dt);
        for (const pb of this.party) pb.update(dt, true);
        if (this.lastWin && Math.random() < dt * 6) this.spawnPartyBubble();
        this.updateParticles(dt);
        this.updateCamera(dt);
        break;
    }
  },

  /* ---------- playing ---------- */
  solidList() {
    const list = [];
    for (const p of LEVEL.platforms) list.push({ x: p.x, y: p.y, w: p.w, h: p.h, ref: null });
    for (const m of this.movers) list.push({ x: m.x, y: m.y, w: m.w, h: m.h, ref: m });
    return list;
  },

  updatePlaying(dt) {
    this.elapsed += dt;
    const p = this.player;

    // entities tick
    for (const m of this.movers) m.update(dt);
    for (const w of this.walkers) w.update(dt);
    for (const d of this.drones) d.update(dt);
    for (const h of this.hoppers) h.update(dt, p);
    for (const tr of this.turrets) tr.update(dt, p);
    if (this.boss) this.boss.update(dt, p);
    for (const s of this.saws) s.update(dt);
    for (const l of this.lasers) l.update(dt);
    for (const o of this.orbs) o.update(dt);
    for (const h of this.hearts) h.update(dt);
    for (const c of this.cps) c.update(dt);
    this.blunt.update(dt);
    this.walkers = this.walkers.filter(w => !w.dead);
    this.drones = this.drones.filter(d => !d.dead);
    this.hoppers = this.hoppers.filter(h => !h.dead);
    this.turrets = this.turrets.filter(tr => !tr.dead);

    // ride moving platforms
    if (p.groundMover && typeof p.groundMover.dx === 'number') {
      p.x += p.groundMover.dx;
      p.y += p.groundMover.dy;
    }

    this.playerPhysics(dt);
    p.updateTimers(dt);

    // energy blaster
    p.energy = Math.min(p.maxEnergy, p.energy + CFG.SHOT_REGEN * dt);
    if (Input.firePressedFrame() && p.energy >= CFG.SHOT_COST && this.shots.length < CFG.MAX_SHOTS) {
      p.energy -= CFG.SHOT_COST;
      p.fireFlash = 0.12;
      this.shots.push(makeShot(p.cx + p.facing * 26, p.y + 29, p.facing));
      Sfx.zap();
    }
    for (const sh of this.shots) {
      sh.update(dt);
      if (sh.x < -40 || sh.x > LEVEL.W + 40) sh.dead = true;
    }
    this.shots = this.shots.filter(sh => !sh.dead);

    // enemy shots
    for (const es of this.eShots) {
      es.t += dt; es.x += es.vx * dt; es.y += es.vy * dt;
      if (es.t > 4.5 || es.x < -60 || es.x > LEVEL.W + 60) es.dead = true;
      else if (aabb(p, { x: es.x - es.r, y: es.y - es.r, w: es.r * 2, h: es.r * 2 })) {
        es.dead = true;
        this.hurt(es);
      }
    }
    this.eShots = this.eShots.filter(es => !es.dead);

    // giggles — involuntary, stoned, chaotic
    p.giggleT -= dt;
    if (p.giggleT <= 0) {
      p.giggleT = rand(4.5, 9);
      if (p.grounded) {
        p.vy = -190;
        p.grounded = false;
        this.giggles++;
        Sfx.giggle();
        this.popup(p.cx, p.y - 14, Math.random() < 0.5 ? 'HA!' : 'hee hee', '#59ff8a');
        this.spawnBurst(p.cx, p.y + 6, '#59ff8a', 5);
      }
    }

    // ----- shots vs enemies -----
    for (const sh of this.shots) {
      if (sh.dead) continue;
      const hb = sh.hitbox();
      for (const w of this.walkers) {
        if (w.state === 'alive' && aabb(hb, w)) {
          sh.dead = true; w.squashKill(); this.onBotBusted(w.x + w.w / 2, w.y, 'shot'); break;
        }
      }
      if (sh.dead) continue;
      for (const d of this.drones) {
        if (!d.dead && aabb(hb, d)) {
          sh.dead = true; d.dead = true; this.onBotBusted(d.x + d.w / 2, d.y, 'shot'); break;
        }
      }
      if (sh.dead) continue;
      for (const h of this.hoppers) {
        if (h.state === 'alive' && aabb(hb, h)) {
          sh.dead = true; h.squashKill(); this.onBotBusted(h.x + h.w / 2, h.y, 'shot'); break;
        }
      }
      if (sh.dead) continue;
      for (const tr of this.turrets) {
        if (!tr.dead && aabb(hb, tr)) {
          sh.dead = true; tr.hit();
          if (tr.dead) this.onBotBusted(tr.x + tr.w / 2, tr.y, 'shot'); // pay only on the kill, not each hit
          break;
        }
      }
      if (sh.dead) continue;
      if (this.boss && !this.boss.dead && aabb(hb, this.boss)) {
        sh.dead = true;
        this.boss.hit(1);
        this.score += 50;
        this.popup(sh.x, sh.y - 8, '+50', '#59ff8a');
        this.spawnBurst(sh.x, sh.y, '#ff8fa3', 6);
        if (this.boss.hp <= 0 && this.boss.dead) this.onBossDown();
      }
    }
    this.shots = this.shots.filter(sh => !sh.dead);

    // ----- collisions: shop-bots -----
    for (const w of this.walkers) {
      if (w.state !== 'alive') continue;
      if (!aabb(p, w)) continue;
      if (p.vy > 130 && (p.y + p.h - w.y) < 26) {
        this.stompKill(w, 100);
      } else {
        this.hurt(w);
      }
    }
    for (const d of this.drones) {
      if (d.dead || !aabb(p, d)) continue;
      if (p.vy > 130 && (p.y + p.h - d.y) < 22) {
        d.dead = true; this.stompKill(d.x + d.w / 2, 100, d.x + d.w / 2, d.y);
      } else {
        this.hurt(d);
      }
    }
    for (const h of this.hoppers) {
      if (h.state !== 'alive' || !aabb(p, h)) continue;
      if (p.vy > 130 && (p.y + p.h - h.y) < 26) {
        h.squashKill(); this.stompKill(h.x + h.w / 2, 100);
      } else {
        this.hurt(h);
      }
    }
    for (const tr of this.turrets) {
      if (tr.dead || !aabb(p, tr)) continue;
      if (p.vy > 130 && (p.y + p.h - tr.y) < 26) {
        tr.hit(99); tr.dead = true; this.stompKill(tr.x + tr.w / 2, 100, tr.x + tr.w / 2, tr.y);
        Sfx.stomp(); this.shake = Math.max(this.shake, 0.25);
        this.spawnBurst(tr.x + tr.w / 2, tr.y + 8, '#c9ced6', 12);
      } else {
        this.hurt(tr);
      }
    }

    // ----- boss -----
    if (this.boss && !this.boss.dead && aabb(p, this.boss)) {
      if (p.vy > 130 && (p.y + p.h - this.boss.y) < 30) {
        // STOMP THE HEAD
        p.vy = -560;
        p.stretch = 1;
        this.boss.hit(2);
        this.score += 50;
        this.stomps++;
        Sfx.stomp();
        this.shake = Math.max(this.shake, 0.45);
        this.popup(this.boss.cx, this.boss.y - 8, 'CRUNCH +50', '#ff5d78');
        this.spawnBurst(p.cx, this.boss.y, '#c9ced6', 12);
        if (this.boss.hp <= 0) this.onBossDown();
      } else {
        this.hurt(this.boss);
      }
    }

    for (const s of this.saws) if (aabb(p, s.hitbox())) this.hurt(s);
    for (const l of this.lasers) if (l.active() && aabb(p, l.hitbox())) this.hurt(l);
    for (const sp of LEVEL.spikes) if (aabb(p, sp)) this.hurt(sp);

    // ----- pickups -----
    for (const o of this.orbs) {
      if (o.taken) continue;
      const dx = p.cx - o.x, dy = p.cy - o.y;
      if (dx * dx + dy * dy < 28 * 28) {
        o.taken = true;
        this.orbsGot++;
        this.orbsStage++;
        this.score += 10;
        Sfx.pickup();
        this.popup(o.x, o.y - 12, '+10', '#59ff8a');
        this.spawnBurst(o.x, o.y, '#59ff8a', 8);
      }
    }

    // ----- spare-life hearts (capped at MAX_LIVES) -----
    if (this.fullHeartCd > 0) this.fullHeartCd -= dt;
    for (const h of this.hearts) {
      if (h.taken) continue;
      const dx = p.cx - h.x, dy = p.cy - h.y;
      if (dx * dx + dy * dy < 30 * 30) {
        if (this.lives >= CFG.MAX_LIVES) {
          if (this.fullHeartCd <= 0) {
            this.fullHeartCd = 2;
            this.popup(h.x, h.y - 14, 'LIVES FULL', '#c9ced6');
          }
          continue;
        }
        h.taken = true;
        this.lives++;
        Sfx.pickup();
        this.popup(h.x, h.y - 12, '+1 LIFE', '#ff2244');
        this.spawnBurst(h.x, h.y, '#ff2244', 12);
      }
    }

    // ----- checkpoints -----
    for (const c of this.cps) {
      if (!c.activated && p.cx > c.x) {
        c.activated = true;
        this.score += 250;
        this.respawn = { x: c.x - 12, y: c.y - 70 };
        Sfx.checkpoint();
        this.popup(c.x, c.y - 96, 'CHECKPOINT +250', '#59ff8a');
        this.spawnBurst(c.x, c.y - 80, '#59ff8a', 14);
      }
    }

    // ----- pit -----
    if (p.y > LEVEL.KILL_Y) {
      this.lives--;
      Sfx.hurt();
      this.shake = 0.5;
      if (this.lives <= 0) { this.beginGameOver(); return; }
      p.x = this.respawn.x; p.y = this.respawn.y;
      p.vx = 0; p.vy = 0; p.invuln = 2;
      this.popup(p.cx, p.y - 16, 'BACK ONLINE', '#ff5d78');
    }

    // ----- goal! -----
    if (this.state === 'playing' && p.cx > LEVEL.goal.triggerX) {
      if (this.stageIdx < LEVELS.length - 1) {
        this.beginStageClear();
        return;
      }
      if (LEVEL.goal.boss && !(this.boss && this.boss.dead)) {
        // energy wall — CORE-9000 must fall first
        p.x = LEVEL.goal.triggerX - 40 - p.w;
        p.vx = 0;
        if (!this.gateWarned) {
          this.gateWarned = true;
          this.popup(p.cx, p.y - 20, 'DESTROY CORE-9000 FIRST!', '#ff2244');
          this.shake = Math.max(this.shake, 0.3);
        }
      } else {
        this.startCutscene();
        return;
      }
    }

    this.updateParticles(dt);
    this.updateCamera(dt);
  },

  onBotBusted(x, y, how) {
    const pts = 75;
    this.score += pts;
    this.botKills++;
    Sfx.stomp();
    this.popup(x, y - 8, '+75', '#ff5d78');
    this.spawnBurst(x, y + 6, '#c9ced6', 10);
    this.shake = Math.max(this.shake, 0.2);
  },

  stompKill(bot, pts, px, py) {
    this.stomps++;
    this.score += pts;
    Sfx.stomp();
    this.shake = Math.max(this.shake, 0.25);
    this.popup(px || bot.x + bot.w / 2, (py || bot.y) - 8, '+' + pts, '#ff5d78');
    this.spawnBurst(px || bot.x + bot.w / 2, (py || bot.y) + 8, '#c9ced6', 10);
  },

  onBossDown() {
    this.score += 5000;
    this.botKills++;
    this.shake = 1.2;
    Sfx.boom();
    this.popup(this.boss.cx, this.boss.y - 20, 'CORE-9000 DOWN! +5000', '#ff2244');
    for (let i = 0; i < 5; i++) {
      this.spawnBurst(this.boss.cx + rand(-60, 60), this.boss.y + rand(10, 150), i % 2 ? '#ff2244' : '#ffb36b', 24);
    }
  },

  playerPhysics(dt) {
    const p = this.player;
    let ax = 0;
    if (Input.held('left')) { ax -= 1; p.facing = -1; }
    if (Input.held('right')) { ax += 1; p.facing = 1; }

    const acc = p.grounded ? CFG.MOVE_ACC : CFG.AIR_ACC;
    if (ax !== 0) {
      p.vx += ax * acc * dt;
    } else {
      const f = (p.grounded ? CFG.FRICTION : 320) * dt;
      if (Math.abs(p.vx) <= f) p.vx = 0;
      else p.vx -= Math.sign(p.vx) * f;
    }
    p.vx = clamp(p.vx, -CFG.MAX_SPD, CFG.MAX_SPD);

    // jump (buffered + coyote)
    if (Input.jumpPressed()) p.jumpBuf = CFG.BUFFER;
    if (p.jumpBuf > 0 && (p.grounded || p.coyote > 0)) {
      p.vy = -CFG.JUMP_V;
      p.grounded = false; p.coyote = 0; p.jumpBuf = 0;
      p.stretch = 1;
      Sfx.jump();
      this.spawnDust(p.cx, p.y + p.h);
    }

    // gravity: floaty while rising with jump held (he's... elevated), fast-fall with down
    let g = CFG.GRAV;
    if (p.vy < 0 && Input.held('jump')) g *= CFG.FLOAT;
    if (Input.held('down') && !p.grounded) g *= 1.55;
    p.vy = Math.min(p.vy + g * dt, CFG.TERM_VY);

    const solids = this.solidList();
    const wasGrounded = p.grounded;

    // horizontal
    p.x += p.vx * dt;
    for (const s of solids) {
      // Moving platforms are thin one-way platforms: you land on top of them and
      // ride them — they are never walls. Resolving them sideways lets a neighbor
      // shuttle (staggered height) belly-overlap the rider and teleport them off
      // the edge into the pit (~1-in-10 landings). Only static geometry blocks
      // horizontal movement; the vertical pass below still lands/rides movers.
      if (s.ref) continue;
      if (aabb(p, s)) {
        if (p.vx > 0) p.x = s.x - p.w;
        else if (p.vx < 0) p.x = s.x + s.w;
        p.vx = 0;
      }
    }
    p.x = clamp(p.x, 0, LEVEL.W - p.w);

    // vertical
    const prevBottom = p.y + p.h;
    p.y += p.vy * dt;
    p.grounded = false;
    p.groundMover = null;
    for (const s of solids) {
      if (!aabb(p, s)) continue;
      if (p.vy >= 0 && prevBottom <= s.y + 16) {
        p.y = s.y - p.h;
        p.vy = 0;
        p.grounded = true;
        p.groundMover = s.ref;
        if (!wasGrounded) {
          p.squash = 1;
          Sfx.land();
          this.spawnDust(p.cx, p.y + p.h);
        }
      } else if (p.vy < 0) {
        p.y = s.y + s.h;
        p.vy = 0;
      }
    }
    if (p.grounded) p.coyote = CFG.COYOTE;
  },

  hurt(source) {
    const p = this.player;
    if (p.invuln > 0 || this.state !== 'playing') return;
    this.lives--;
    Sfx.hurt();
    this.shake = 0.5;
    p.invuln = CFG.IFRAMES;
    const sx = source ? source.x + (source.w || 20) / 2 : p.cx - p.facing * 30;
    p.vx = (p.cx < sx ? -1 : 1) * 300;
    p.vy = -430;
    this.spawnBurst(p.cx, p.cy, '#ff2244', 14);
    this.popup(p.cx, p.y - 12, 'OUCH -1', '#ff5d78');
    if (this.lives <= 0) this.beginGameOver();
  },

  beginGameOver() {
    this.state = 'gameover';
    this.goT = 0;
    Sfx.stopMusic();
    Sfx.gameover();
  },

  updateGameover(dt) {
    this.goT += dt;
    const p = this.player;
    p.vy += CFG.GRAV * dt;
    p.y += p.vy * dt;
    p.x += p.vx * dt * 0.4;
    p.vx *= 0.99;
    for (const w of this.walkers) w.update(dt);
    for (const d of this.drones) d.update(dt);
    for (const h of this.hoppers) h.update(dt, p);
    this.updateParticles(dt);
    this.updateCamera(dt);
    if (this.goT > 1.25) this.showResults(false);
  },

  /* ---------- stage clear ---------- */
  beginStageClear() {
    this.state = 'stageclear';
    this.clearT = 0;
    this.score += 500;
    Sfx.fanfare();
  },

  updateStageClear(dt) {
    this.clearT += dt;
    this.blunt.update(dt);
    this.player.updateTimers(dt);
    this.updateParticles(dt);
    if (this.clearT > 2.8) {
      this.loadStage(this.stageIdx + 1);
      this.state = 'playing';
      Sfx.startMusic();
    }
  },

  /* ---------- finale cutscene ---------- */
  startCutscene() {
    this.state = 'cutscene';
    this.cut = { t: 0, table: 0, hugged: false, party: false };
    this.score += 2500;
    // the party crew: curvy party bots with chili dogs, gathered round
    this.party = [];
    const gx = LEVEL.goal.x;
    for (let i = 0; i < 5; i++) {
      this.party.push(new PartyBot(gx - 250 - i * 64, LEVEL.GROUND_Y, i * 1.7 + 0.4));
    }
    Sfx.fanfare();
    this.popup(this.player.cx, this.player.y - 24, 'BLUNTBORG!', '#ff5d78');
  },

  updateCutscene(dt) {
    const c = this.cut, p = this.player, b = this.blunt;
    c.t += dt;
    p.updateTimers(dt);
    b.update(dt);
    for (const pb of this.party) pb.update(dt, c.t > 4.2);
    this.updateParticles(dt);

    const T = c.t;
    if (T < 1.5) {
      // Bongdroid wobbles over for the embrace
      const targetX = b.x - 56;
      p.x = lerp(p.x, targetX, Math.min(1, dt * 3.2));
      p.y = LEVEL.GROUND_Y - p.h;
      p.facing = 1;
      p.animT += dt * 1.5;
      b.armsOpen = Math.min(1, b.armsOpen + dt * 2.2);
      if (Math.random() < dt * 8) this.spawnHeart(p.cx + rand(-20, 20), p.y - rand(0, 20));
    } else if (T < 3.0) {
      // the hug
      b.armsOpen = 1;
      b.lean = lerp(b.lean, -0.07, dt * 4);
      p.x = lerp(p.x, b.x - 34, dt * 5);
      p.y = LEVEL.GROUND_Y - p.h;
      if (!c.hugged) {
        c.hugged = true;
        for (let i = 0; i < 26; i++) this.spawnHeart(b.x + rand(-30, 60), b.y + rand(-40, 30));
        this.popup(b.x + 10, b.y - 40, '♥ ♥ ♥', '#ff5d78');
        Sfx.pickup();
      }
      if (Math.random() < dt * 10) this.spawnHeart(b.x + rand(-10, 40), b.y + rand(-30, 10));
    } else if (T < 4.2) {
      // the bong table rises between them
      c.table = Math.min(1, c.table + dt * 1.8);
      b.lean = lerp(b.lean, 0, dt * 3);
    } else if (T < 11.6) {
      // FULL PARTY: bubbles, confetti, disco, fireworks, chili crumb shower
      c.table = 1;
      if (Math.random() < dt * 18) this.spawnPartyBubble();
      if (Math.random() < dt * 30) this.spawnConfetti();
      if (Math.random() < dt * 2.4) this.spawnFirework();
      if (Math.random() < dt * 1.8) Sfx.bubble();
      if (!c.party) {
        c.party = true;
        this.popup(b.x, b.y - 90, 'THE PARTY BOT CREW ARRIVES!', '#ff8fa3');
        for (let i = 0; i < 30; i++) this.spawnConfetti();
      }
      // both robots sway to the beat
      const sway = Math.sin(this.t * 4.2);
      p.x = lerp(p.x, b.x - 62 - 40 + sway * 4, dt * 3);
      b.lean = sway * 0.05;
    } else {
      this.showResults(true);
    }
    this.updateCamera(dt);
  },

  spawnFirework() {
    const x = this.cam.x + rand(120, 840);
    const y = this.cam.y + rand(30, 220);
    const colors = ['#ff2244', '#59ff8a', '#ff8fa3', '#c9ced6', '#ffd166'];
    const col = colors[irand(0, colors.length - 1)];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const s = rand(90, 210);
      this.addParticle({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rand(1.6, 3), color: col, t: 0, life: rand(0.5, 1.0) });
    }
    this.shake = Math.max(this.shake, 0.12);
  },

  bongX() { return this.blunt.x - 62; },

  /* ---------- results & scores ---------- */
  showResults(win) {
    this.lastWin = win;
    this.state = 'results';
    Sfx.stopMusic();

    const timeBonus = win ? Math.max(0, Math.round((360 - this.elapsed))) * 10 : 0;
    this.finalScore = this.score + timeBonus;
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

    this.els.rTitle.textContent = win ? 'REUNION OF THE CENTURY!' : 'SYSTEMS DOWN';
    this.els.rSub.textContent = win
      ? 'CORE-9000 scrapped, Bluntborg found, chili dogs on. Absolute legend status.'
      : 'The factory claims another dreamer. Bluntborg still waits...';

    const rows = [
      ['Chill cells', `${this.orbsGot} / ${this.totalOrbs}`],
      ['Bots busted', this.stomps + this.botKills],
      ['Giggles', this.giggles],
      ['CORE-9000', this.boss && this.boss.dead ? 'SCRAPPED' : 'still standing'],
      ['Time', fmt(this.elapsed)],
    ];
    if (win) {
      rows.push(['Reunion bonus', '+2500']);
      rows.push(['Time bonus', '+' + timeBonus]);
    }
    this.els.rStats.innerHTML = rows
      .map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`)
      .join('') + `<tr class="total"><td></td><td></td></tr>`;
    this.els.rFinal.textContent = this.finalScore.toLocaleString();

    this.els.submitRow.classList.remove('hidden');
    this.els.submit.disabled = false;
    this.els.submit.textContent = 'SUBMIT';
    this.els.status.textContent = '';
    this.els.status.classList.remove('ok');
    this.showScreen('results');
    this.els.name.focus();
  },

  async submitScore() {
    if (this.els.submit.disabled) return;
    const name = (this.els.name.value.trim() || 'ANON').slice(0, 14).toUpperCase();
    const entry = { name, score: this.finalScore, ts: Date.now() };
    this.els.submit.disabled = true;
    this.els.submit.textContent = '...';
    this.els.status.textContent = 'transmitting to the mothership...';

    let mode = 'local';
    try {
      const ctrl = ('AbortSignal' in window && AbortSignal.timeout) ? AbortSignal.timeout(2500) : undefined;
      const r = await fetch('api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
        signal: ctrl,
      });
      if (r.ok) mode = 'server';
    } catch (e) { /* no server — fall back to local */ }

    // always mirror to localStorage so the board works offline too
    try {
      const local = JSON.parse(localStorage.getItem('bongdroid.scores.v1') || '[]');
      local.push(entry);
      local.sort((a, b) => b.score - a.score);
      localStorage.setItem('bongdroid.scores.v1', JSON.stringify(local.slice(0, 50)));
    } catch (e) { /* private mode etc. */ }

    this.lastEntry = entry;
    this.els.submit.textContent = 'SUBMITTED';
    this.els.status.textContent = mode === 'server'
      ? '✓ on the global leaderboard'
      : '✓ saved locally — run "node leaderboard/server.js" for a shared board';
    this.els.status.classList.add('ok');
  },

  async openBoard() {
    this.showScreen('board');
    this.els.boardList.innerHTML = '<li class="board-empty">LOADING...</li>';
    let rows = null, mode = 'local';
    try {
      const ctrl = ('AbortSignal' in window && AbortSignal.timeout) ? AbortSignal.timeout(2500) : undefined;
      const r = await fetch('api/scores', { signal: ctrl });
      if (r.ok) { rows = await r.json(); mode = 'server'; }
    } catch (e) { /* offline */ }
    if (!Array.isArray(rows)) {
      try { rows = JSON.parse(localStorage.getItem('bongdroid.scores.v1') || '[]'); }
      catch (e) { rows = []; }
    }
    this.els.boardMode.textContent = mode === 'server'
      ? 'GLOBAL — shared by everyone playing on this server'
      : 'LOCAL — scores saved in this browser only';
    rows = rows.slice(0, 10);
    if (!rows.length) {
      this.els.boardList.innerHTML = '<li class="board-empty">NO RUNS YET — BE THE FIRST legend</li>';
      return;
    }
    this.els.boardList.innerHTML = rows.map(r => {
      const me = this.lastEntry && r.ts === this.lastEntry.ts && r.name === this.lastEntry.name;
      const safe = String(r.name).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
      return `<li class="${me ? 'me' : ''}"><span class="b-name ${me ? 'b-me' : ''}">${safe}</span><span class="b-score">${Number(r.score).toLocaleString()}</span></li>`;
    }).join('');
  },

  closeBoard() {
    // return to wherever we came from
    if (this.state === 'results') this.showScreen('results');
    else if (this.state === 'playing') this.showScreen(null);
    else this.showScreen('title');
  },

  /* ---------- camera ---------- */
  updateCamera(dt, snap = false) {
    const p = this.player;
    let tx, ty;
    if (this.state === 'title') {
      tx = 240 + Math.sin(this.t * 0.13) * 170;
      ty = 100;
    } else if (this.state === 'cutscene' || (this.state === 'results' && this.lastWin)) {
      tx = (p.cx + this.blunt.x + 22) / 2 - 480;
      ty = 130;
    } else {
      tx = p.cx - 480 + p.facing * 90;
      ty = p.cy - 310;
    }
    tx = clamp(tx, 0, LEVEL.W - 960);
    ty = clamp(ty, -150, 150);
    if (snap) { this.cam.x = tx; this.cam.y = ty; return; }
    const k = 1 - Math.pow(0.0015, dt);
    this.cam.x = lerp(this.cam.x, tx, k);
    this.cam.y = lerp(this.cam.y, ty, k * 0.85);
  },

  /* ---------- particles & popups ---------- */
  addParticle(pt) { if (this.particles.length < 420) this.particles.push(pt); },

  spawnSmoke(x, y) {
    this.addParticle({ type: 'smoke', x, y, vx: rand(-8, 8), vy: rand(-34, -18), r: rand(2.5, 5), t: 0, life: rand(1.2, 2.2) });
  },
  spawnDust(x, y) {
    for (let i = 0; i < 6; i++) this.addParticle({ type: 'dust', x: x + rand(-8, 8), y, vx: rand(-60, 60), vy: rand(-30, -6), r: rand(1.5, 3.5), t: 0, life: rand(0.3, 0.6) });
  },
  spawnBurst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(60, 240);
      this.addParticle({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, r: rand(1.5, 3), color, t: 0, life: rand(0.35, 0.7) });
    }
  },
  spawnHeart(x, y) {
    this.addParticle({ type: 'heart', x, y, vx: rand(-24, 24), vy: rand(-70, -30), r: rand(4, 8), t: 0, life: rand(0.9, 1.6) });
  },
  spawnPartyBubble() {
    const bx = this.bongX();
    this.addParticle({ type: 'bubble', x: bx + rand(-6, 6), y: LEVEL.GROUND_Y - 46, vx: rand(-10, 10), vy: rand(-60, -30), r: rand(2.5, 6), t: 0, life: rand(1.4, 2.6), ph: rand(0, 6) });
  },
  spawnConfetti() {
    this.addParticle({
      type: 'confetti', x: this.cam.x + rand(0, 960), y: this.cam.y - 10,
      vx: rand(-30, 30), vy: rand(40, 110), r: rand(2.5, 4.5),
      color: ['#ff2244', '#c9ced6', '#59ff8a', '#ff8fa3'][irand(0, 3)],
      rot: rand(0, 6), vr: rand(-6, 6), t: 0, life: rand(2, 3.4),
    });
  },

  popup(x, y, text, color) {
    this.popups.push({ x, y, text, color, t: 0, life: 1.15 });
  },

  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.t += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.type === 'spark') pt.vy += 500 * dt;
      if (pt.type === 'smoke' || pt.type === 'bubble') { pt.vy *= 0.995; pt.x += Math.sin(pt.t * 3 + (pt.ph || 0)) * 12 * dt; }
      if (pt.type === 'confetti') { pt.rot += pt.vr * dt; pt.x += Math.sin(pt.t * 4) * 20 * dt; }
    }
    this.particles = this.particles.filter(pt => pt.t < pt.life);
    for (const pp of this.popups) pp.t += dt;
    this.popups = this.popups.filter(pp => pp.t < pp.life);
  },

  /* ---------- render ---------- */
  render() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawSky(ctx);
    this.drawParallax(ctx);

    const shx = (Math.random() - 0.5) * this.shake * 16;
    const shy = (Math.random() - 0.5) * this.shake * 16;
    ctx.save();
    ctx.translate(-Math.round(this.cam.x + shx), -Math.round(this.cam.y + shy));

    this.drawHints(ctx);
    for (const pl of LEVEL.platforms) this.drawPlatform(ctx, pl);
    for (const m of this.movers) m.draw(ctx);
    for (const c of this.cps) c.draw(ctx);
    for (const sp of LEVEL.spikes) this.drawSpikes(ctx, sp);
    for (const l of this.lasers) l.draw(ctx, this.t);
    for (const o of this.orbs) o.draw(ctx);
    for (const h of this.hearts) h.draw(ctx);
    for (const s of this.saws) s.draw(ctx);
    this.blunt.draw(ctx, this.t);
    for (const pb of this.party) pb.draw(ctx, this.t);
    for (const w of this.walkers) w.draw(ctx);
    for (const d of this.drones) d.draw(ctx);
    for (const h of this.hoppers) h.draw(ctx);
    for (const tr of this.turrets) tr.draw(ctx);
    if (this.boss && (!this.boss.dead || this.boss.deathT > 0)) this.boss.draw(ctx, this.t);

    if (this.cut.table > 0 || (this.state === 'results' && this.lastWin)) this.drawBongTable(ctx);
    this.player.draw(ctx, this.t);

    // blaster bolts
    for (const sh of this.shots) sh.draw(ctx);
    // enemy fire
    for (const es of this.eShots) {
      ctx.save();
      ctx.fillStyle = '#ff2244';
      ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(es.x, es.y, es.r, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,200,210,0.9)';
      ctx.beginPath(); ctx.arc(es.x - es.r * 0.25, es.y - es.r * 0.25, es.r * 0.4, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    if (this.state === 'cutscene' || (this.state === 'results' && this.lastWin)) this.drawDisco(ctx);

    this.drawParticles(ctx);
    this.drawPopups(ctx);
    ctx.restore();

    this.drawForeground(ctx);
    if (this.state !== 'title') this.drawHUD(ctx);
    if (this.state === 'stageclear') this.drawStageClear(ctx);
    this.drawVignette(ctx);
  },

  drawSky(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, '#08080f');
    g.addColorStop(0.62, '#12101c');
    g.addColorStop(1, '#1c0e16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 960, 540);
    // red horizon glow
    const r = ctx.createRadialGradient(480, 500 - this.cam.y * 0.2, 40, 480, 500 - this.cam.y * 0.2, 560);
    r.addColorStop(0, 'rgba(255,34,68,0.14)');
    r.addColorStop(1, 'rgba(255,34,68,0)');
    ctx.fillStyle = r;
    ctx.fillRect(0, 0, 960, 540);
  },

  drawParallax(ctx) {
    const bg = LEVEL.bg;
    // stars
    ctx.save();
    ctx.translate(-this.cam.x * 0.05, -this.cam.y * 0.04);
    for (const s of bg.stars) {
      const a = 0.35 + Math.sin(this.t * 1.4 + s.tw) * 0.3;
      ctx.fillStyle = `rgba(201,206,214,${a})`;
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.restore();

    // far skyline
    ctx.save();
    ctx.translate(-this.cam.x * 0.15, -this.cam.y * 0.09 + 30);
    for (const b of bg.far) {
      ctx.fillStyle = '#101019';
      ctx.fillRect(b.x, 470 - b.h, b.w, b.h);
      // sparse windows
      ctx.fillStyle = 'rgba(255,34,68,0.4)';
      for (let i = 0; i < 4; i++) {
        const wx = b.x + 8 + ((b.x * 13 + i * 37) % Math.max(1, b.w - 14));
        const wy = 470 - b.h + 12 + ((b.x * 7 + i * 53) % Math.max(1, b.h - 24));
        if ((b.x + i * 3) % 7 !== 0) ctx.fillRect(wx, wy, 2.5, 2.5);
      }
    }
    ctx.restore();

    // mid towers + neon signs
    ctx.save();
    ctx.translate(-this.cam.x * 0.4, -this.cam.y * 0.24 + 55);
    for (const tw of bg.mid) {
      ctx.fillStyle = '#181824';
      ctx.fillRect(tw.x, 470 - tw.h, tw.w, tw.h);
      ctx.fillStyle = 'rgba(201,206,214,0.08)';
      ctx.fillRect(tw.x, 470 - tw.h, 3, tw.h);
      if (tw.tank) {
        ctx.fillStyle = '#14141e';
        ctx.beginPath(); ctx.arc(tw.x + tw.w / 2, 470 - tw.h - 10, 14, 0, 7); ctx.fill();
      }
      if (tw.antenna) {
        ctx.strokeStyle = '#2a2a38'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(tw.x + tw.w * 0.7, 470 - tw.h); ctx.lineTo(tw.x + tw.w * 0.7, 470 - tw.h - 26); ctx.stroke();
        const blink = Math.sin(this.t * 2 + tw.x) > 0.55;
        ctx.fillStyle = blink ? '#ff2244' : '#3a1018';
        ctx.beginPath(); ctx.arc(tw.x + tw.w * 0.7, 470 - tw.h - 28, 2.6, 0, 7); ctx.fill();
      }
    }
    for (const s of bg.signs) {
      let a = 0.75 + Math.sin(this.t * 9 + s.x) * 0.12;
      if ((this.t * 0.4 + s.x) % 9 < 0.18) a *= 0.25; // occasional flicker-out
      ctx.font = '700 21px "Segoe UI", Arial';
      ctx.textAlign = 'center';
      ctx.fillStyle = s.color;
      ctx.globalAlpha = a;
      ctx.shadowColor = s.color; ctx.shadowBlur = 16;
      ctx.fillText(s.text, s.x, 470 - 190 - (s.x % 60));
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  },

  drawForeground(ctx) {
    ctx.save();
    ctx.translate(-this.cam.x * 1.25, -this.cam.y * 0.6);
    ctx.globalAlpha = 0.75;
    for (const g of LEVEL.bg.fg) {
      ctx.fillStyle = '#0b0b12';
      ctx.fillRect(g.x, g.y, g.w, g.h);
      ctx.fillStyle = '#16161f';
      for (let y = g.y + 20; y < g.y + g.h; y += 46) ctx.fillRect(g.x + 4, y, g.w - 8, 5);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  },

  drawPlatform(ctx, pl) {
    const g = ctx.createLinearGradient(0, pl.y, 0, pl.y + Math.min(pl.h, 120));
    g.addColorStop(0, '#9aa0a8');
    g.addColorStop(0.12, '#7d838d');
    g.addColorStop(1, '#23262e');
    ctx.fillStyle = g;
    ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
    // top highlight + neon red strip
    ctx.fillStyle = '#dfe4ea';
    ctx.fillRect(pl.x, pl.y, pl.w, 2);
    ctx.fillStyle = '#ff2244';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 7;
    ctx.fillRect(pl.x + 2, pl.y + 2, pl.w - 4, 1.6);
    ctx.shadowBlur = 0;
    // panel seams
    ctx.strokeStyle = 'rgba(15,16,22,0.5)';
    ctx.lineWidth = 1;
    for (let x = pl.x + 90; x < pl.x + pl.w - 20; x += 90) {
      ctx.beginPath(); ctx.moveTo(x, pl.y + 8); ctx.lineTo(x, pl.y + Math.min(pl.h, 90)); ctx.stroke();
    }
  },

  drawSpikes(ctx, sp) {
    ctx.save();
    const n = Math.floor(sp.w / 14);
    for (let i = 0; i < n; i++) {
      const x = sp.x + i * (sp.w / n);
      const w = sp.w / n;
      const g = ctx.createLinearGradient(0, sp.y, 0, sp.y + sp.h);
      g.addColorStop(0, '#ff5d78');
      g.addColorStop(0.4, '#9aa0a8');
      g.addColorStop(1, '#4c515a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, sp.y + sp.h);
      ctx.lineTo(x + w / 2, sp.y);
      ctx.lineTo(x + w, sp.y + sp.h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#2a2d34';
    ctx.fillRect(sp.x - 3, sp.y + sp.h - 3, sp.w + 6, 4);
    ctx.restore();
  },

  drawHints(ctx) {
    ctx.save();
    ctx.font = '600 13px "Segoe UI", Arial';
    ctx.textAlign = 'center';
    for (const h of LEVEL.hints) {
      const y = h.y + Math.sin(this.t * 1.6 + h.x) * 4;
      const w = ctx.measureText(h.text).width + 26;
      ctx.fillStyle = 'rgba(12,12,20,0.55)';
      rr(ctx, h.x - w / 2, y - 14, w, 26, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(255,34,68,0.5)';
      ctx.lineWidth = 1;
      rr(ctx, h.x - w / 2, y - 14, w, 26, 6); ctx.stroke();
      ctx.fillStyle = 'rgba(201,206,214,0.9)';
      ctx.fillText(h.text, h.x, y + 4);
    }
    ctx.restore();
  },

  drawBongTable(ctx) {
    const t = this.cut.table;
    const x = this.bongX();
    const gy = LEVEL.GROUND_Y;
    const rise = (1 - t) * 70;
    ctx.save();
    ctx.globalAlpha = t;
    ctx.translate(0, rise);

    // table
    ctx.fillStyle = '#5b6068';
    rr(ctx, x - 26, gy - 18, 52, 8, 3); ctx.fill();
    ctx.fillStyle = '#3c4048';
    ctx.fillRect(x - 4, gy - 10, 8, 10);
    ctx.fillRect(x - 14, gy - 2, 28, 3);

    // bong: base + bulb + tube, neon green glow
    const glow = 0.7 + Math.sin(this.t * 3) * 0.3;
    ctx.shadowColor = '#59ff8a'; ctx.shadowBlur = 16 * glow;
    ctx.fillStyle = 'rgba(120,220,160,0.35)';
    ctx.beginPath(); ctx.ellipse(x, gy - 34, 12, 15, 0, 0, 7); ctx.fill(); // bulb
    ctx.fillRect(x - 3, gy - 62, 6, 20);                                   // tube
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(201,206,214,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x, gy - 34, 12, 15, 0, 0, 7); ctx.stroke();
    ctx.strokeRect(x - 3, gy - 62, 6, 20);
    // glowing herb chamber
    ctx.fillStyle = `rgba(89,255,138,${0.55 * glow})`;
    ctx.beginPath(); ctx.ellipse(x, gy - 36, 7, 9, 0, 0, 7); ctx.fill();
    // mouthpiece
    ctx.fillStyle = '#8a919c';
    rr(ctx, x + 8, gy - 60, 10, 5, 2); ctx.fill();
    ctx.restore();
  },

  drawDisco(ctx) {
    if (this.cut.t < 3.2 && this.state === 'cutscene') return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const colors = ['rgba(255,34,68,0.05)', 'rgba(201,206,214,0.045)', 'rgba(89,255,138,0.04)'];
    for (let i = 0; i < 3; i++) {
      const a = this.t * 0.7 + (i * Math.PI * 2) / 3;
      const cx = 480 + this.cam.x, cy = this.cam.y - 60;
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - 0.16) * 1400, cy + Math.sin(a - 0.16) * 1400);
      ctx.lineTo(cx + Math.cos(a + 0.16) * 1400, cy + Math.sin(a + 0.16) * 1400);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },

  drawParticles(ctx) {
    for (const pt of this.particles) {
      const k = 1 - pt.t / pt.life;
      ctx.save();
      switch (pt.type) {
        case 'smoke':
          ctx.globalAlpha = k * 0.3;
          ctx.fillStyle = '#9fb8a8';
          ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (1 + pt.t * 1.4), 0, 7); ctx.fill();
          break;
        case 'dust':
          ctx.globalAlpha = k * 0.5;
          ctx.fillStyle = '#8a919c';
          ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 7); ctx.fill();
          break;
        case 'spark':
          ctx.globalAlpha = k;
          ctx.fillStyle = pt.color;
          ctx.shadowColor = pt.color; ctx.shadowBlur = 6;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * k + 0.6, 0, 7); ctx.fill();
          break;
        case 'heart':
          ctx.globalAlpha = k;
          ctx.fillStyle = '#ff5d78';
          ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 8;
          drawHeart(ctx, pt.x, pt.y, pt.r * (0.6 + k * 0.4));
          ctx.fill();
          break;
        case 'bubble':
          ctx.globalAlpha = k * 0.55;
          ctx.fillStyle = 'rgba(89,255,138,0.5)';
          ctx.strokeStyle = 'rgba(180,255,205,0.6)';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (1 + pt.t * 0.5), 0, 7);
          ctx.fill(); ctx.stroke();
          break;
        case 'confetti':
          ctx.globalAlpha = Math.min(1, k * 2);
          ctx.fillStyle = pt.color;
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillRect(-pt.r, -pt.r / 2, pt.r * 2, pt.r);
          break;
      }
      ctx.restore();
    }
  },

  drawPopups(ctx) {
    ctx.save();
    ctx.font = '800 16px "Segoe UI", Arial';
    ctx.textAlign = 'center';
    for (const pp of this.popups) {
      const k = 1 - pp.t / pp.life;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.fillStyle = pp.color;
      ctx.shadowColor = pp.color; ctx.shadowBlur = 8;
      ctx.fillText(pp.text, pp.x, pp.y - pp.t * 42);
    }
    ctx.restore();
  },

  drawHUD(ctx) {
    ctx.save();
    ctx.textAlign = 'left';
    // score
    ctx.font = '600 11px "Segoe UI", Arial';
    ctx.fillStyle = '#8a919c';
    ctx.fillText('SCORE', 20, 24);
    ctx.font = '800 24px "Segoe UI", Arial';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 10;
    ctx.fillText(this.score.toLocaleString(), 20, 48);
    ctx.shadowBlur = 0;
    // orbs
    ctx.font = '600 13px "Segoe UI", Arial';
    ctx.fillStyle = '#59ff8a';
    ctx.beginPath(); ctx.arc(27, 68, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9ced6';
    ctx.fillText(`× ${this.orbsStage} / ${LEVEL.orbs.length}`, 38, 72);

    // hearts (MAX_LIVES slots — earn extras with heart pickups)
    for (let i = 0; i < CFG.MAX_LIVES; i++) {
      const hx = 828 + i * 26, hy = 26;
      const filled = i < this.lives;
      ctx.fillStyle = filled ? '#ff2244' : 'rgba(255,34,68,0.15)';
      if (filled) { ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 8; }
      drawHeart(ctx, hx, hy, 8);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // blaster energy bar under the hearts
    const ex = 852, ey = 44, ew = 86, eh = 7;
    ctx.fillStyle = 'rgba(201,206,214,0.15)';
    rr(ctx, ex, ey, ew, eh, 3); ctx.fill();
    const eFrac = this.player.energy / this.player.maxEnergy;
    const low = eFrac * 100 < CFG.SHOT_COST;
    ctx.fillStyle = low ? 'rgba(89,255,138,0.45)' : '#59ff8a';
    ctx.shadowColor = '#59ff8a'; ctx.shadowBlur = low ? 0 : 6;
    if (eFrac > 0.02) { rr(ctx, ex, ey, Math.max(4, ew * eFrac), eh, 3); ctx.fill(); }
    ctx.shadowBlur = 0;
    ctx.font = '700 8px "Segoe UI", Arial';
    ctx.fillStyle = '#8a919c';
    ctx.textAlign = 'right';
    ctx.fillText('ENERGY', ex - 6, ey + 7);
    ctx.textAlign = 'left';

    // stage label
    ctx.font = '700 10px "Segoe UI", Arial';
    ctx.fillStyle = '#8a919c';
    ctx.textAlign = 'center';
    ctx.fillText(`STAGE ${this.stageIdx + 1} / ${LEVELS.length}`, 480, 12);
    ctx.font = '700 11px "Segoe UI", Arial';
    ctx.fillStyle = '#c9ced6';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 6;
    ctx.fillText(LEVEL.name, 480, 46);
    ctx.shadowBlur = 0;

    // progress bar to Bluntborg
    const bx0 = 330, bx1 = 630, by = 22;
    const prog = clamp(this.player.cx / LEVEL.goal.triggerX, 0, 1);
    ctx.fillStyle = 'rgba(201,206,214,0.15)';
    rr(ctx, bx0, by - 2, bx1 - bx0, 4, 2); ctx.fill();
    const pg = ctx.createLinearGradient(bx0, 0, bx1, 0);
    pg.addColorStop(0, '#7d1225'); pg.addColorStop(1, '#ff2244');
    ctx.fillStyle = pg;
    rr(ctx, bx0, by - 2, Math.max(4, (bx1 - bx0) * prog), 4, 2); ctx.fill();
    // marker: tiny bongdroid head
    const mx = bx0 + (bx1 - bx0) * prog;
    ctx.fillStyle = '#c9ced6';
    rr(ctx, mx - 5, by - 8, 10, 9, 3); ctx.fill();
    ctx.fillStyle = '#14161c';
    ctx.fillRect(mx - 3.5, by - 5.5, 7, 3.5);
    // goal heart
    ctx.fillStyle = '#ff5d78';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 8;
    drawHeart(ctx, bx1 + 14, by - 6, 6);
    ctx.fill();
    ctx.shadowBlur = 0;

    // boss HP bar
    if (this.boss && !this.boss.dead) {
      const bw = 300, bhx = 480 - bw / 2, bhy = 56;
      ctx.font = '800 11px "Segoe UI", Arial';
      ctx.fillStyle = '#ff5d78';
      ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 8;
      ctx.fillText('CORE-9000', 480, bhy - 5);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(201,206,214,0.12)';
      rr(ctx, bhx, bhy, bw, 9, 4); ctx.fill();
      const frac = this.boss.hp / this.boss.maxHp;
      const bg2 = ctx.createLinearGradient(bhx, 0, bhx + bw, 0);
      bg2.addColorStop(0, '#7d1225'); bg2.addColorStop(1, '#ff2244');
      ctx.fillStyle = bg2;
      ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 10;
      if (frac > 0.01) { rr(ctx, bhx, bhy, Math.max(6, bw * frac), 9, 4); ctx.fill(); }
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(201,206,214,0.35)';
      ctx.lineWidth = 1;
      rr(ctx, bhx, bhy, bw, 9, 4); ctx.stroke();
    }

    if (Sfx.muted) {
      ctx.font = '600 11px "Segoe UI", Arial';
      ctx.fillStyle = '#565d6b';
      ctx.textAlign = 'right';
      ctx.fillText('MUTED (M)', 940, 528);
    }
    ctx.restore();
  },

  drawStageClear(ctx) {
    const k = Math.min(1, this.clearT / 0.4);
    ctx.save();
    ctx.fillStyle = `rgba(6,6,12,${0.62 * k})`;
    ctx.fillRect(0, 0, 960, 540);
    ctx.textAlign = 'center';
    const bounce = Math.abs(Math.sin(this.clearT * 3)) * 6;
    ctx.font = '900 52px "Segoe UI", Arial';
    ctx.fillStyle = '#59ff8a';
    ctx.shadowColor = '#59ff8a'; ctx.shadowBlur = 24;
    ctx.fillText('STAGE CLEAR!', 480, 230 - bounce);
    ctx.shadowBlur = 0;
    ctx.font = '700 20px "Segoe UI", Arial';
    ctx.fillStyle = '#ff5d78';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 12;
    ctx.fillText('+500 STAGE BONUS', 480, 282);
    ctx.shadowBlur = 0;
    ctx.font = '600 15px "Segoe UI", Arial';
    ctx.fillStyle = '#c9ced6';
    const next = LEVELS[this.stageIdx + 1];
    if (next) ctx.fillText(`NEXT STOP: ${next.name}`, 480, 322);
    ctx.restore();
  },

  drawVignette(ctx) {
    const g = ctx.createRadialGradient(480, 270, 260, 480, 270, 620);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 960, 540);
    // damage flash
    if (this.player && this.player.invuln > 1.2 && this.state === 'playing') {
      ctx.fillStyle = `rgba(255,34,68,${(this.player.invuln - 1.2) * 0.55})`;
      ctx.fillRect(0, 0, 960, 540);
    }
  },
};

window.addEventListener('DOMContentLoaded', () => Game.init());