/* ============ entities.js — characters, bots, hazards, pickups ============ */
'use strict';

/* ---------- small draw helpers ---------- */
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHeart(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y - s * 0.3, x - s, y - s * 0.3, x - s, y + s * 0.15);
  ctx.bezierCurveTo(x - s, y + s * 0.6, x, y + s * 0.85, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.85, x + s, y + s * 0.6, x + s, y + s * 0.15);
  ctx.bezierCurveTo(x + s, y - s * 0.3, x, y - s * 0.3, x, y + s * 0.3);
  ctx.closePath();
}

/* ---------- PLAYER: Bongdroid ---------- */
class Player {
  constructor(x, y) {
    this.x = x; this.y = y; this.w = 34; this.h = 46;
    this.vx = 0; this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.groundMover = null;
    this.coyote = 0; this.jumpBuf = 0;
    this.invuln = 0;
    this.animT = 0; this.wobbleT = rand(0, 10);
    this.blinkT = rand(2, 5); this.blink = 0;
    this.energy = 100; this.maxEnergy = 100;
    this.fireFlash = 0;
    this.squash = 0; this.stretch = 0;
    this.smokeT = 0;
    this.giggleT = rand(4.5, 9);
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  updateTimers(dt) {
    this.animT += dt;
    this.wobbleT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.fireFlash = Math.max(0, this.fireFlash - dt);
    this.squash = Math.max(0, this.squash - dt * 4);
    this.stretch = Math.max(0, this.stretch - dt * 4);
    this.coyote = Math.max(0, this.coyote - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    // blinking
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 0.14; this.blinkT = rand(2.2, 5.5); }
    this.blink = Math.max(0, this.blink - dt);
    // ambient smoke wisps from head vent
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = rand(0.25, 0.5);
      Game.spawnSmoke(this.cx + rand(-6, 6) - this.facing * 8, this.y + 4);
    }
  }

  /* the whole stoned wobble: rotation + drift applied at draw time */
  wobbleOffsets(t) {
    const idle = this.grounded && Math.abs(this.vx) < 20 ? 1 : 0.45;
    return {
      rot: Math.sin(t * 1.7 + this.wobbleT) * 0.055 * idle + clamp(this.vx, -300, 300) * 0.00012,
      dx: Math.sin(t * 2.3 + this.wobbleT * 1.4) * 2.2 * idle,
      dy: Math.sin(t * 3.1 + this.wobbleT) * 1.1 * idle,
    };
  }

  draw(ctx, t) {
    const w = this.wobbleOffsets(t);
    ctx.save();
    ctx.translate(this.cx + w.dx, this.y + this.h + w.dy);
    ctx.rotate(w.rot);
    const sq = this.squash * 0.35, st = this.stretch * 0.25;
    ctx.scale(1 + sq - st * 0.5, 1 - sq + st);
    ctx.translate(-this.cx, -(this.y + this.h));

    if (this.invuln > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.35;

    const bx = this.x, by = this.y; // bounding box
    const face = this.facing;

    /* ----- legs (piston步) ----- */
    const step = this.grounded && Math.abs(this.vx) > 20 ? Math.sin(this.animT * 13) * 4 : 0;
    ctx.fillStyle = '#3c4048';
    rr(ctx, bx + 6,  by + 36 - Math.max(0, step),  8, 10 + Math.max(0, step), 3); ctx.fill();
    rr(ctx, bx + 20, by + 36 - Math.max(0, -step), 8, 10 + Math.max(0, -step), 3); ctx.fill();
    ctx.fillStyle = '#23262c';
    rr(ctx, bx + 4,  by + 43 - Math.max(0, step),  12, 5, 2); ctx.fill();
    rr(ctx, bx + 18, by + 43 - Math.max(0, -step), 12, 5, 2); ctx.fill();

    /* ----- torso: matte silver ----- */
    let g = ctx.createLinearGradient(bx, by + 14, bx + 34, by + 40);
    g.addColorStop(0, '#b9bfc9'); g.addColorStop(0.5, '#8a919c'); g.addColorStop(1, '#5b6068');
    ctx.fillStyle = g;
    rr(ctx, bx + 3, by + 16, 28, 24, 6); ctx.fill();
    // sheen streak
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    rr(ctx, bx + 6, by + 18, 5, 18, 2); ctx.fill();
    // chest core: neon red
    ctx.fillStyle = '#ff2244';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(bx + 17, by + 28, 4, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    // panel line
    ctx.strokeStyle = 'rgba(20,22,28,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx + 8, by + 35); ctx.lineTo(bx + 26, by + 35); ctx.stroke();

    /* ----- forearm energy blaster ----- */
    const gunX = face === 1 ? bx + 27 : bx - 9;
    g = ctx.createLinearGradient(gunX, by + 24, gunX, by + 34);
    g.addColorStop(0, '#9aa0a8'); g.addColorStop(1, '#565b63');
    ctx.fillStyle = g;
    rr(ctx, gunX, by + 25, 16, 8, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, gunX + 2, by + 26, 10, 2, 1); ctx.fill();
    if (this.fireFlash > 0) {
      ctx.fillStyle = 'rgba(89,255,138,0.95)';
      ctx.shadowColor = '#59ff8a'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(gunX + (face === 1 ? 17 : -1), by + 29, 4.5, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    }

    /* ----- head ----- */
    g = ctx.createLinearGradient(bx, by, bx + 30, by + 18);
    g.addColorStop(0, '#c9ced6'); g.addColorStop(1, '#7d838d');
    ctx.fillStyle = g;
    rr(ctx, bx + 2, by + 2, 30, 17, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rr(ctx, bx + 5, by + 4, 8, 4, 2); ctx.fill();

    /* visor */
    ctx.fillStyle = '#14161c';
    rr(ctx, bx + 5, by + 6, 24, 11, 4); ctx.fill();

    /* swirl eyes — permanently baked */
    const ex1 = bx + 11 + face * 1, ex2 = bx + 23 + face * 1, ey = by + 11.5;
    ctx.strokeStyle = '#ff5d78';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 5;
    if (this.blink > 0) {
      ctx.beginPath(); ctx.moveTo(ex1 - 3, ey); ctx.lineTo(ex1 + 3, ey); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex2 - 3, ey); ctx.lineTo(ex2 + 3, ey); ctx.stroke();
    } else {
      for (const ex of [ex1, ex2]) {
        ctx.beginPath();
        const dir = ex === ex1 ? 1 : -1;
        for (let a = 0; a < Math.PI * 4.6; a += 0.35) {
          const r = 0.6 + a * 0.42;
          const px = ex + Math.cos(a * dir + t * 1.3) * r;
          const py = ey + Math.sin(a * dir + t * 1.3) * r * 0.8;
          a === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;

    /* mouth grille — loose jazz hands equivalent */
    ctx.strokeStyle = '#3c4048'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) { ctx.moveTo(bx + 12 + i * 4, by + 19.5); ctx.lineTo(bx + 12 + i * 4, by + 22); }
    ctx.stroke();

    /* ----- antenna with leaf-light ----- */
    const sway = Math.sin(t * 3 + this.wobbleT) * 3;
    ctx.strokeStyle = '#8a919c'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + 24, by + 3);
    ctx.quadraticCurveTo(bx + 26 + sway * 0.4, by - 6, bx + 25 + sway, by - 10);
    ctx.stroke();
    ctx.fillStyle = '#59ff8a';
    ctx.shadowColor = '#59ff8a'; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(bx + 25 + sway, by - 11, 3, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  }
}

/* ---------- WALKER BOT: patrols, stompable ---------- */
class Walker {
  constructor(spec) {
    this.x = spec.x; this.y = LEVEL.GROUND_Y - 30;
    this.w = 40; this.h = 30;
    this.minX = spec.minX; this.maxX = spec.maxX;
    this.speed = spec.speed;
    this.dir = 1;
    this.t = rand(0, 10);
    this.state = 'alive'; this.squashT = 0;
  }
  update(dt) {
    this.t += dt;
    if (this.state === 'alive') {
      this.x += this.dir * this.speed * dt;
      if (this.x <= this.minX) { this.x = this.minX; this.dir = 1; }
      if (this.x + this.w >= this.maxX) { this.x = this.maxX - this.w; this.dir = -1; }
    } else {
      this.squashT -= dt;
    }
  }
  squashKill() { this.state = 'squashed'; this.squashT = 0.6; }
  get dead() { return this.state === 'squashed' && this.squashT <= 0; }

  draw(ctx) {
    ctx.save();
    if (this.state === 'squashed') {
      ctx.globalAlpha = clamp(this.squashT / 0.6, 0, 1);
      ctx.translate(this.x, this.y + this.h - 10);
      ctx.scale(1.25, 0.33);
      ctx.translate(-this.x, -(this.y + this.h));
    }
    const bx = this.x, by = this.y;
    // treads
    ctx.fillStyle = '#23262c';
    rr(ctx, bx + 2, by + 20, 36, 10, 5); ctx.fill();
    ctx.fillStyle = '#4a4f58';
    for (let i = 0; i < 4; i++) {
      const px = bx + 8 + ((i * 9 + Math.floor(this.t * 40) * this.dir) % 30);
      ctx.beginPath(); ctx.arc(px, by + 25, 2.4, 0, 7); ctx.fill();
    }
    // body
    const g = ctx.createLinearGradient(bx, by, bx, by + 22);
    g.addColorStop(0, '#aab0ba'); g.addColorStop(1, '#666c76');
    ctx.fillStyle = g;
    rr(ctx, bx + 4, by + 4, 32, 18, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, bx + 7, by + 6, 6, 12, 2); ctx.fill();
    // scanning eye
    const scan = Math.sin(this.t * 4) * 8;
    ctx.fillStyle = '#ff2244';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(bx + 20 + scan * this.dir * 0.4, by + 12, 3.4, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    // antenna
    ctx.strokeStyle = '#8a919c'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(bx + 30, by + 4); ctx.lineTo(bx + 33, by - 4); ctx.stroke();
    ctx.fillStyle = '#ff5d78';
    ctx.beginPath(); ctx.arc(bx + 33, by - 5, 2, 0, 7); ctx.fill();
    ctx.restore();
  }
}

/* ---------- DRONE BOT: hover hazard, not stompable ---------- */
class Drone {
  constructor(spec) {
    this.baseX = spec.x; this.baseY = spec.y;
    this.ampX = spec.ampX; this.ampY = spec.ampY; this.speed = spec.speed;
    this.w = 34; this.h = 26;
    this.x = spec.x; this.y = spec.y;
    this.t = rand(0, 10); this.rotor = 0;
    this.dead = false;
  }
  update(dt) {
    this.t += dt; this.rotor += dt * 40;
    this.x = this.baseX + Math.sin(this.t * this.speed) * this.ampX - this.w / 2;
    this.y = this.baseY + Math.sin(this.t * this.speed * 2.1) * this.ampY - this.h / 2;
  }
  draw(ctx) {
    const bx = this.x, by = this.y;
    ctx.save();
    // rotor blur
    ctx.strokeStyle = 'rgba(201,206,214,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(bx + 17, by + 3, 16 + Math.sin(this.rotor) * 3, 3, 0, 0, 7);
    ctx.stroke();
    // body
    const g = ctx.createLinearGradient(bx, by + 6, bx, by + 24);
    g.addColorStop(0, '#9aa0a8'); g.addColorStop(1, '#4c515a');
    ctx.fillStyle = g;
    rr(ctx, bx + 3, by + 7, 28, 15, 7); ctx.fill();
    // eye
    ctx.fillStyle = '#ff2244';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 9;
    ctx.beginPath(); ctx.arc(bx + 17, by + 14, 3.6, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    // side lights blink
    const on = Math.floor(this.t * 3) % 2 === 0;
    ctx.fillStyle = on ? '#59ff8a' : '#1d332a';
    ctx.beginPath(); ctx.arc(bx + 7, by + 14, 1.8, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(bx + 27, by + 14, 1.8, 0, 7); ctx.fill();
    ctx.restore();
  }
}

/* ---------- CHILL CELL (score orb) ---------- */
class Orb {
  constructor(x, y) { this.x = x; this.y = y; this.r = 9; this.taken = false; this.t = rand(0, 6); }
  update(dt) { this.t += dt; }
  draw(ctx) {
    if (this.taken) return;
    const y = this.y + Math.sin(this.t * 3) * 4;
    const pulse = 0.75 + Math.sin(this.t * 5) * 0.25;
    ctx.save();
    // halo
    ctx.fillStyle = `rgba(89,255,138,${0.12 * pulse})`;
    ctx.beginPath(); ctx.arc(this.x, y, this.r + 8 + pulse * 3, 0, 7); ctx.fill();
    // core
    const g = ctx.createRadialGradient(this.x - 2, y - 3, 1, this.x, y, this.r);
    g.addColorStop(0, '#eafff0'); g.addColorStop(0.5, '#59ff8a'); g.addColorStop(1, '#1db954');
    ctx.fillStyle = g;
    ctx.shadowColor = '#59ff8a'; ctx.shadowBlur = 12 * pulse;
    ctx.beginPath(); ctx.arc(this.x, y, this.r, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    // sparkle cross
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
    const s = 3 + pulse * 2;
    ctx.beginPath();
    ctx.moveTo(this.x - s, y); ctx.lineTo(this.x + s, y);
    ctx.moveTo(this.x, y - s); ctx.lineTo(this.x, y + s);
    ctx.stroke();
    ctx.restore();
  }
}

/* ---------- SPARE LIFE (heart pickup) ---------- */
class Heart {
  constructor(spec) { this.x = spec.x; this.y = spec.y; this.taken = false; this.t = rand(0, 6); }
  update(dt) { this.t += dt; }
  draw(ctx) {
    if (this.taken) return;
    const y = this.y + Math.sin(this.t * 2.6) * 5;
    const beat = 1 + Math.max(0, Math.sin(this.t * 4.5)) * 0.12;
    ctx.save();
    // soft halo
    ctx.fillStyle = 'rgba(255,34,68,0.10)';
    ctx.beginPath(); ctx.arc(this.x, y + 4, 17 + beat * 3, 0, 7); ctx.fill();
    // heart
    ctx.fillStyle = '#ff2244';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 14;
    drawHeart(ctx, this.x, y - 4, 10 * beat);
    ctx.fill();
    ctx.shadowBlur = 0;
    // shine
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(this.x - 4, y - 1, 2.2, 0, 7); ctx.fill();
    ctx.restore();
  }
}

/* ---------- CHECKPOINT ---------- */
class Checkpoint {
  constructor(spec) { this.x = spec.x; this.y = spec.y; this.activated = false; this.t = rand(0, 6); }
  update(dt) { this.t += dt; }
  draw(ctx) {
    const x = this.x, gy = this.y;
    ctx.save();
    // pole
    ctx.fillStyle = '#5b6068';
    rr(ctx, x - 3, gy - 74, 6, 74, 3); ctx.fill();
    ctx.fillStyle = '#3c4048';
    rr(ctx, x - 10, gy - 6, 20, 6, 2); ctx.fill();
    // light
    const c = this.activated ? '#59ff8a' : '#ff2244';
    const pulse = this.activated ? 0.8 + Math.sin(this.t * 6) * 0.2 : 0.5;
    ctx.fillStyle = c;
    ctx.shadowColor = c; ctx.shadowBlur = 14 * pulse;
    ctx.beginPath(); ctx.arc(x, gy - 80, 6, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    if (this.activated) {
      // rising ring
      const ring = (this.t % 1.6) / 1.6;
      ctx.strokeStyle = `rgba(89,255,138,${(1 - ring) * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, gy - 80, 8 + ring * 26, 0, 7); ctx.stroke();
    }
    ctx.restore();
  }
}

/* ---------- BLUNTBORG ---------- */
class Bluntborg {
  constructor(x, gy) {
    this.x = x; this.y = gy - 64;
    this.w = 44; this.h = 64;
    this.t = rand(0, 6);
    this.armsOpen = 0;   // 0..1 animated during cutscene
    this.lean = 0;
  }
  update(dt) { this.t += dt; }
  draw(ctx, t) {
    const bx = this.x, by = this.y;
    const bob = Math.sin(this.t * 2) * 2;
    const beat = 0.8 + Math.sin(t * 4) * 0.2;
    ctx.save();
    ctx.translate(0, bob);
    ctx.translate(bx + 22, by + 64);
    ctx.rotate(this.lean);
    ctx.translate(-(bx + 22), -(by + 64));

    /* legs */
    ctx.fillStyle = '#3c4048';
    rr(ctx, bx + 10, by + 50, 9, 14, 3); ctx.fill();
    rr(ctx, bx + 25, by + 50, 9, 14, 3); ctx.fill();

    /* curvy torso — warm silver */
    let g = ctx.createLinearGradient(bx, by + 16, bx + 44, by + 52);
    g.addColorStop(0, '#d4c9cd'); g.addColorStop(0.5, '#a89aa0'); g.addColorStop(1, '#6e6268');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx + 8, by + 52);
    ctx.quadraticCurveTo(bx - 2, by + 34, bx + 8, by + 20);
    ctx.quadraticCurveTo(bx + 22, by + 10, bx + 36, by + 20);
    ctx.quadraticCurveTo(bx + 46, by + 34, bx + 36, by + 52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, bx + 10, by + 22, 6, 20, 3); ctx.fill();

    /* heart chest light */
    ctx.fillStyle = '#ff2244';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 14 * beat;
    drawHeart(ctx, bx + 22, by + 30, 6 * beat);
    ctx.fill();
    ctx.shadowBlur = 0;

    /* arms */
    ctx.strokeStyle = '#8a7d83'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    const open = this.armsOpen;
    ctx.beginPath(); // left arm
    ctx.moveTo(bx + 8, by + 28);
    ctx.quadraticCurveTo(bx - 4 - open * 8, by + 36 - open * 14, bx - 6 - open * 14, by + 40 - open * 26);
    ctx.stroke();
    ctx.beginPath(); // right arm
    ctx.moveTo(bx + 36, by + 28);
    ctx.quadraticCurveTo(bx + 48 + open * 8, by + 36 - open * 14, bx + 50 + open * 14, by + 40 - open * 26);
    ctx.stroke();

    /* head */
    g = ctx.createLinearGradient(bx + 8, by, bx + 36, by + 18);
    g.addColorStop(0, '#e0d5d9'); g.addColorStop(1, '#94868c');
    ctx.fillStyle = g;
    rr(ctx, bx + 9, by + 2, 26, 17, 7); ctx.fill();
    ctx.fillStyle = '#14161c';
    rr(ctx, bx + 12, by + 6, 20, 10, 4); ctx.fill();
    /* happy eyes: ^ ^ */
    ctx.strokeStyle = '#ff8fa3'; ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 5;
    ctx.beginPath(); ctx.arc(bx + 18, by + 12, 2.6, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(bx + 26, by + 12, 2.6, Math.PI, 0); ctx.stroke();
    ctx.shadowBlur = 0;
    /* smile */
    ctx.strokeStyle = '#ff8fa3'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(bx + 22, by + 13, 3.4, 0.3, Math.PI - 0.3); ctx.stroke();

    /* twin heart antennae */
    for (const s of [-1, 1]) {
      const sway = Math.sin(this.t * 2.4 + s) * 2.5;
      ctx.strokeStyle = '#8a7d83'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx + 22 + s * 8, by + 3);
      ctx.quadraticCurveTo(bx + 22 + s * 12 + sway, by - 8, bx + 22 + s * 11 + sway, by - 13);
      ctx.stroke();
      ctx.fillStyle = '#ff5d78';
      ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 7;
      drawHeart(ctx, bx + 22 + s * 11 + sway, by - 17, 3.4);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}

/* ---------- SAW (factory-factory) ---------- */
function makeSaw(spec) {
  const s = {
    spec, t: rand(0, 6), rot: 0,
    x: spec.x, y: spec.y,
    update(dt) {
      this.t += dt; this.rot += dt * 11;
      const off = Math.sin(this.t * (this.spec.speed / this.spec.range) + this.spec.phase) * this.spec.range;
      if (this.spec.axis === 'x') this.x = this.spec.x + off;
      else this.y = this.spec.y + off;
    },
    hitbox() { return { x: this.x - this.spec.r + 5, y: this.y - this.spec.r + 5, w: (this.spec.r - 5) * 2, h: (this.spec.r - 5) * 2 }; },
    draw(ctx) {
      const sp = this.spec; const x = this.x, y = this.y, r = sp.r;
      ctx.save();
      // rail
      ctx.strokeStyle = 'rgba(90,96,104,0.55)'; ctx.lineWidth = 4;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      if (sp.axis === 'x') { ctx.moveTo(sp.x - sp.range - r, y); ctx.lineTo(sp.x + sp.range + r, y); }
      else { ctx.moveTo(x, sp.y - sp.range - r); ctx.lineTo(x, sp.y + sp.range + r); }
      ctx.stroke();
      ctx.setLineDash([]);
      // blade
      ctx.translate(x, y); ctx.rotate(this.rot);
      ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 12;
      ctx.fillStyle = '#aab0ba';
      ctx.beginPath();
      const teeth = 9;
      for (let i = 0; i < teeth; i++) {
        const a0 = (i / teeth) * Math.PI * 2;
        const a1 = ((i + 0.5) / teeth) * Math.PI * 2;
        const a2 = ((i + 1) / teeth) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
        ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
        ctx.lineTo(Math.cos(a1) * (r + 7), Math.sin(a1) * (r + 7));
        ctx.lineTo(Math.cos(a2) * r, Math.sin(a2) * r);
      }
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      // hub
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.6);
      g.addColorStop(0, '#ff5d78'); g.addColorStop(1, '#7d1225');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, 7); ctx.fill();
      ctx.fillStyle = '#23262c';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, 7); ctx.fill();
      ctx.restore();
    },
  };
  return s;
}

/* ---------- LASER GATE ---------- */
function makeLaser(spec) {
  const l = {
    spec, t: rand(0, 6),
    update(dt) { this.t += dt; },
    phase() { return (this.t + this.spec.phase) % this.spec.period; },
    active() { return this.phase() < this.spec.onDur; },
    warning() { const p = this.phase(); return p > this.spec.period - 0.4; },
    hitbox() { return { x: this.spec.x - 5, y: this.spec.y1, w: 10, h: this.spec.y2 - this.spec.y1 }; },
    draw(ctx, t) {
      const sp = this.spec;
      ctx.save();
      // emitters
      for (const ey of [sp.y1 - 10, sp.y2]) {
        ctx.fillStyle = '#5b6068';
        rr(ctx, sp.x - 8, ey, 16, 10, 3); ctx.fill();
        ctx.fillStyle = this.active() ? '#ff2244' : (this.warning() ? '#7d1225' : '#33333f');
        ctx.beginPath(); ctx.arc(sp.x, ey + 5, 3, 0, 7); ctx.fill();
      }
      if (this.active()) {
        const flick = 0.85 + Math.sin(t * 60) * 0.15;
        // glow
        const g = ctx.createLinearGradient(sp.x - 9, 0, sp.x + 9, 0);
        g.addColorStop(0, 'rgba(255,34,68,0)');
        g.addColorStop(0.5, `rgba(255,34,68,${0.5 * flick})`);
        g.addColorStop(1, 'rgba(255,34,68,0)');
        ctx.fillStyle = g;
        ctx.fillRect(sp.x - 9, sp.y1, 18, sp.y2 - sp.y1);
        // core
        ctx.fillStyle = `rgba(255,220,228,${0.95 * flick})`;
        ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 14;
        ctx.fillRect(sp.x - 1.6, sp.y1, 3.2, sp.y2 - sp.y1);
        ctx.shadowBlur = 0;
      } else if (this.warning()) {
        // pre-fire flicker
        if (Math.floor(t * 16) % 2 === 0) {
          ctx.strokeStyle = 'rgba(255,34,68,0.4)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 8]);
          ctx.beginPath(); ctx.moveTo(sp.x, sp.y1); ctx.lineTo(sp.x, sp.y2); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.restore();
    },
  };
  return l;
}

/* ---------- MOVING PLATFORM ---------- */
function makeMover(spec) {
  const m = {
    spec, t: rand(0, 6),
    baseX: spec.x, baseY: spec.y,
    x: spec.x, y: spec.y, w: spec.w, h: spec.h,
    dx: 0, dy: 0,
    update(dt) {
      this.t += dt;
      const px = this.x, py = this.y;
      const off = Math.sin(this.t * (this.spec.speed / this.spec.range) + this.spec.phase) * this.spec.range;
      if (this.spec.axis === 'x') this.x = this.baseX + off;
      else this.y = this.baseY + off;
      this.dx = this.x - px; this.dy = this.y - py;
    },
    draw(ctx) {
      ctx.save();
      // track
      const sp = this.spec;
      ctx.strokeStyle = 'rgba(90,96,104,0.4)'; ctx.lineWidth = 3;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      if (sp.axis === 'x') { ctx.moveTo(this.baseX - sp.range + sp.w / 2, this.baseY + sp.h / 2); ctx.lineTo(this.baseX + sp.range + sp.w / 2, this.baseY + sp.h / 2); }
      else { ctx.moveTo(this.baseX + sp.w / 2, this.baseY - sp.range + sp.h / 2); ctx.lineTo(this.baseX + sp.w / 2, this.baseY + sp.range + sp.h / 2); }
      ctx.stroke();
      ctx.setLineDash([]);
      // platform
      const g = ctx.createLinearGradient(this.x, this.y, this.x, this.y + sp.h);
      g.addColorStop(0, '#c9ced6'); g.addColorStop(1, '#666c76');
      ctx.fillStyle = g;
      rr(ctx, this.x, this.y, sp.w, sp.h, 4); ctx.fill();
      // neon edge
      ctx.fillStyle = '#ff2244';
      ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 8;
      ctx.fillRect(this.x + 3, this.y + sp.h - 3, sp.w - 6, 2);
      ctx.shadowBlur = 0;
      // thruster glow
      const moving = Math.abs(sp.axis === 'x' ? this.dx : this.dy) > 0.2;
      if (moving) {
        ctx.fillStyle = 'rgba(89,255,138,0.25)';
        ctx.beginPath();
        ctx.ellipse(this.x + sp.w / 2, this.y + sp.h + 5, sp.w * 0.32, 4, 0, 0, 7);
        ctx.fill();
      }
      ctx.restore();
    },
  };
  return m;
}

/* ---------- ENERGY BLASTER SHOT ---------- */
function makeShot(x, y, dir) {
  return {
    x, y, dir, w: 16, h: 6, vx: dir * 760, t: 0, dead: false,
    update(dt) { this.t += dt; this.x += this.vx * dt; },
    hitbox() { return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h }; },
    draw(ctx) {
      ctx.save();
      // trail
      const tl = this.dir * 18;
      const g = ctx.createLinearGradient(this.x - tl, this.y, this.x + tl, this.y);
      g.addColorStop(0, 'rgba(89,255,138,0)');
      g.addColorStop(1, 'rgba(89,255,138,0.7)');
      ctx.strokeStyle = g; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(this.x - tl, this.y); ctx.lineTo(this.x + this.dir * 6, this.y); ctx.stroke();
      // bolt
      ctx.fillStyle = '#eafff0';
      ctx.shadowColor = '#59ff8a'; ctx.shadowBlur = 10;
      rr(ctx, this.x - 8, this.y - 3, 16, 6, 3); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    },
  };
}

/* ---------- HOPPER BOT: bouncy patrol, ambushes you up close ---------- */
class Hopper {
  constructor(spec) {
    this.x = spec.x; this.w = 30; this.h = 28;
    this.y = LEVEL.GROUND_Y - this.h;
    this.minX = spec.minX; this.maxX = spec.maxX;
    this.vx = 0; this.vy = 0;
    this.speed = spec.speed || 80;
    this.dir = 1; this.t = rand(0, 10);
    this.hopT = rand(0.4, 1.2);
    this.state = 'alive'; this.squashT = 0;
    this.dead = false;
  }
  update(dt, player) {
    this.t += dt;
    if (this.state !== 'alive') { this.squashT -= dt; if (this.squashT <= 0) this.dead = true; return; }
    const gy = LEVEL.GROUND_Y - this.h;
    // gravity + vertical integration ALWAYS (a hop must be able to leave the ground)
    this.vy += 1900 * dt;
    this.y += this.vy * dt;
    let grounded = false;
    if (this.y >= gy) {
      this.y = gy;
      if (this.vy > 200) this.vx *= 0.55; // landing skid
      if (this.vy > 0) this.vy = 0;
      grounded = true;
    }
    this.x += this.vx * dt;
    if (this.x <= this.minX) { this.x = this.minX; this.dir = 1; this.vx = Math.abs(this.vx) * 0.5 + 20; }
    if (this.x + this.w >= this.maxX) { this.x = this.maxX - this.w; this.dir = -1; this.vx = -Math.abs(this.vx) * 0.5 - 20; }
    if (grounded && Math.abs(this.vx) < 15) this.vx = 0;
    // hop logic
    this.hopT -= dt;
    if (grounded && this.hopT <= 0) {
      const mid = this.x + this.w / 2;
      const near = player && Math.abs(player.cx - mid) < 260 && player.cy > gy - 120;
      this.hopT = near ? rand(0.6, 1.1) : rand(1.1, 2.1);
      this.vy = -rand(360, 500);
      const target = near ? Math.sign(player.cx - mid) || this.dir : this.dir;
      this.vx = target * rand(130, 210);
    }
  }
  squashKill() { this.state = 'squashed'; this.squashT = 0.5; this.vy = 0; }
  draw(ctx) {
    ctx.save();
    if (this.state === 'squashed') {
      ctx.globalAlpha = clamp(this.squashT / 0.5, 0, 1);
      ctx.translate(this.x, this.y + this.h - 8);
      ctx.scale(1.3, 0.3);
      ctx.translate(-this.x, -(this.y + this.h));
    }
    const bx = this.x, by = this.y;
    const crouch = this.vy === 0 && this.y >= LEVEL.GROUND_Y - this.h - 0.5;
    // spring leg
    ctx.strokeStyle = '#565b63'; ctx.lineWidth = 3;
    const coils = crouch ? 2 : 4;
    ctx.beginPath();
    for (let i = 0; i <= coils; i++) {
      const yy = by + this.h - 3 - i * (crouch ? 2 : 3.4);
      const xx = bx + this.w / 2 + (i % 2 === 0 ? -6 : 6);
      i === 0 ? ctx.moveTo(bx + this.w / 2, by + this.h - 2) : ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    // body pod
    const g = ctx.createLinearGradient(bx, by, bx, by + 16);
    g.addColorStop(0, '#b3b9c3'); g.addColorStop(1, '#5b6068');
    ctx.fillStyle = g;
    rr(ctx, bx + 2, by, 26, 15, 7); ctx.fill();
    // big mischievous eye
    ctx.fillStyle = '#ff2244';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 8;
    const look = this.vx === 0 ? 0 : Math.sign(this.vx) * 2.5;
    ctx.beginPath(); ctx.arc(bx + 15 + look, by + 7, 4, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#eafff0';
    ctx.beginPath(); ctx.arc(bx + 16 + look, by + 5.6, 1.3, 0, 7); ctx.fill();
    ctx.restore();
  }
}

/* ---------- TURRET BOT: rooted, shoots aimed blobs ---------- */
class Turret {
  constructor(spec) {
    this.w = 34; this.h = 26;
    this.x = spec.x; this.y = LEVEL.GROUND_Y - this.h;
    this.dir = spec.dir || -1;
    this.hp = 2; this.cool = rand(0.6, 1.6);
    this.t = rand(0, 10); this.flash = 0;
    this.dead = false;
  }
  update(dt, player) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.cool -= dt;
    if (this.cool > 0) return;
    const mid = this.x + this.w / 2;
    const inRange = player &&
      Math.abs(player.cx - mid) < 560 &&
      Math.abs(player.cy - (this.y + 10)) < 220;
    if (inRange) {
      this.cool = 2.1;
      const dx = player.cx - mid, dy = player.cy - (this.y + 8);
      const d = Math.hypot(dx, dy) || 1;
      Game.eShots.push({ x: mid + (dx / d) * 16, y: this.y + 8 + (dy / d) * 10, vx: (dx / d) * 270, vy: (dy / d) * 270, r: 5, t: 0, dead: false });
      Sfx.turretShot();
    } else {
      this.cool = 0.35;
    }
  }
  hit(dmg = 1) {
    this.hp -= dmg; this.flash = 0.15;
    if (this.hp <= 0) this.dead = true;
  }
  draw(ctx) {
    const bx = this.x, by = this.y;
    ctx.save();
    if (this.flash > 0) ctx.globalAlpha = 0.7;
    // base
    ctx.fillStyle = '#3c4048';
    rr(ctx, bx + 3, by + 16, 28, 10, 4); ctx.fill();
    // dome
    const g = ctx.createLinearGradient(bx, by, bx, by + 18);
    g.addColorStop(0, '#aab0ba'); g.addColorStop(1, '#565b63');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(bx + 17, by + 16, 14, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(bx + 12, by + 8, 4, 0, 7); ctx.fill();
    // barrel
    ctx.fillStyle = '#23262c';
    rr(ctx, bx + 17 + this.dir * 8 - 8, by + 8, 16, 6, 3); ctx.fill();
    ctx.fillStyle = this.cool < 0.5 ? '#ff2244' : '#59ff8a';
    ctx.shadowColor = this.cool < 0.5 ? '#ff2244' : '#59ff8a'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(bx + 17 + this.dir * 14, by + 11, 2.2, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }
}

/* ---------- BOSS: CORE-9000, the big scary robot ---------- */
class Boss {
  constructor(spec) {
    this.w = 130; this.h = 160;
    this.x = spec.x; this.y = LEVEL.GROUND_Y - this.h;
    this.maxHp = spec.hp || 16; this.hp = this.maxHp;
    this.minX = spec.minX; this.maxX = spec.maxX;
    this.t = 0; this.dir = -1;
    this.vy = 0; this.onGround = true;
    this.shootT = 1.8; this.jumpT = 4.5;
    this.hitFlash = 0;
    this.dead = false; this.deathT = 0;
    this.smokeT = 0;
  }
  get cx() { return this.x + this.w / 2; }
  hit(dmg) {
    if (this.dead) return;
    this.hp -= dmg;
    this.hitFlash = 0.18;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.deathT = 2.4; Sfx.boom(); }
  }
  update(dt, player) {
    this.t += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.dead) {
      this.deathT -= dt;
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.08;
        Game.spawnBurst(this.cx + rand(-50, 50), this.y + rand(10, 140), rand(0, 1) < 0.5 ? '#ff2244' : '#ffb36b', 6);
        Game.shake = Math.max(Game.shake, 0.25);
      }
      return;
    }
    const phase2 = this.hp <= this.maxHp / 2;
    const spd = phase2 ? 125 : 78;
    const pcx = player ? player.cx : this.cx;
    this.dir = pcx < this.cx ? -1 : 1;
    if (this.onGround) this.x += this.dir * spd * dt;
    this.x = clamp(this.x, this.minX, this.maxX - this.w);

    if (!this.onGround) {
      this.vy += 2200 * dt;
      this.y += this.vy * dt;
      if (this.y >= LEVEL.GROUND_Y - this.h) {
        this.y = LEVEL.GROUND_Y - this.h;
        this.vy = 0; this.onGround = true;
        Game.shake = Math.max(Game.shake, 0.6);
        Sfx.stomp();
        // landing shockwaves
        Game.eShots.push({ x: this.cx - 60, y: LEVEL.GROUND_Y - 10, vx: -330, vy: 0, r: 7, t: 0, dead: false, wave: true });
        Game.eShots.push({ x: this.cx + 60, y: LEVEL.GROUND_Y - 10, vx: 330, vy: 0, r: 7, t: 0, dead: false, wave: true });
      }
    }
    this.jumpT -= dt;
    if (this.jumpT <= 0 && this.onGround) {
      this.jumpT = phase2 ? 3.2 : 4.8;
      this.vy = -640; this.onGround = false;
      this.x += this.dir * 70;
    }
    this.shootT -= dt;
    if (this.shootT <= 0) {
      this.shootT = phase2 ? 1.5 : 2.3;
      const n = phase2 ? 5 : 3;
      const bx = this.cx + this.dir * 55, by = this.y + 62;
      const aim = player ? Math.atan2(player.cy - by, player.cx - bx) : (this.dir > 0 ? 0 : Math.PI);
      for (let i = 0; i < n; i++) {
        const a = aim + (i - (n - 1) / 2) * 0.24;
        Game.eShots.push({ x: bx, y: by, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, r: 6, t: 0, dead: false });
      }
      Sfx.zap();
    }
  }
  draw(ctx, t) {
    const bx = this.x, by = this.y;
    ctx.save();
    if (this.dead) {
      ctx.globalAlpha = clamp(this.deathT / 2.4, 0, 1);
      ctx.translate(bx + this.w / 2, by + this.h);
      ctx.rotate(Math.sin(t * 9) * 0.03);
      ctx.translate(-(bx + this.w / 2), -(by + this.h));
    }
    const stompy = this.onGround ? Math.abs(Math.sin(this.t * 6)) * 3 : 0;

    /* legs */
    ctx.fillStyle = '#2e3138';
    rr(ctx, bx + 18, by + 108 - stompy, 34, 52 + stompy, 8); ctx.fill();
    rr(ctx, bx + 78, by + 108 + stompy, 34, 52 - stompy, 8); ctx.fill();
    ctx.fillStyle = '#23262c';
    rr(ctx, bx + 10, by + 148, 50, 12, 5); ctx.fill();
    rr(ctx, bx + 70, by + 148, 50, 12, 5); ctx.fill();

    /* torso — scarred gunmetal */
    let g = ctx.createLinearGradient(bx, by + 34, bx + this.w, by + 116);
    g.addColorStop(0, '#8d939d'); g.addColorStop(0.5, '#5d636d'); g.addColorStop(1, '#383c44');
    ctx.fillStyle = g;
    rr(ctx, bx + 12, by + 36, 106, 80, 12); ctx.fill();
    // scar plate lines
    ctx.strokeStyle = 'rgba(15,17,22,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + 30, by + 44); ctx.lineTo(bx + 44, by + 70);
    ctx.moveTo(bx + 92, by + 48); ctx.lineTo(bx + 80, by + 74);
    ctx.stroke();
    /* chest core — glows green as it takes damage */
    const hurt = 1 - this.hp / this.maxHp;
    const core = hurt > 0.6 ? '#59ff8a' : '#ff2244';
    ctx.fillStyle = core;
    ctx.shadowColor = core; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.arc(bx + 65, by + 78, 13 + Math.sin(t * 6) * 2, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(bx + 61, by + 74, 4, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;

    /* shoulder spikes */
    ctx.fillStyle = '#4c515a';
    for (const sx of [bx + 4, bx + 96]) {
      rr(ctx, sx, by + 28, 30, 22, 6); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx + 4, by + 30); ctx.lineTo(sx + 10, by + 12); ctx.lineTo(sx + 16, by + 30);
      ctx.moveTo(sx + 14, by + 30); ctx.lineTo(sx + 20, by + 14); ctx.lineTo(sx + 26, by + 30);
      ctx.closePath(); ctx.fill();
    }

    /* arm cannon */
    ctx.fillStyle = '#23262c';
    const gunY = by + 66;
    const gunX = this.dir === 1 ? bx + 108 : bx - 26;
    rr(ctx, gunX, gunY, 48, 20, 8); ctx.fill();
    ctx.fillStyle = '#ff2244';
    ctx.beginPath(); ctx.arc(gunX + (this.dir === 1 ? 44 : 4), gunY + 10, 5, 0, 7); ctx.fill();

    /* head */
    g = ctx.createLinearGradient(bx + 40, by, bx + 90, by + 34);
    g.addColorStop(0, '#a7adb7'); g.addColorStop(1, '#4c515a');
    ctx.fillStyle = g;
    rr(ctx, bx + 38, by + 2, 54, 32, 8); ctx.fill();
    ctx.fillStyle = '#14161c';
    rr(ctx, bx + 44, by + 10, 42, 16, 5); ctx.fill();
    /* two glowing eyes, angrier in phase 2 */
    const eye = this.hp <= this.maxHp / 2 ? '#ff2244' : '#ff5d78';
    ctx.fillStyle = eye;
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 12;
    const lid = this.hp <= this.maxHp / 2 ? 2 : 0;
    rr(ctx, bx + 50, by + 14 + lid, 12, 8 - lid, 2); ctx.fill();
    rr(ctx, bx + 68, by + 14 + lid, 12, 8 - lid, 2); ctx.fill();
    ctx.shadowBlur = 0;
    /* jaw grille */
    ctx.strokeStyle = '#565b63'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) { ctx.moveTo(bx + 50 + i * 8, by + 28); ctx.lineTo(bx + 50 + i * 8, by + 33); }
    ctx.stroke();

    /* hit flash */
    if (this.hitFlash > 0) {
      ctx.globalAlpha = this.hitFlash * 3;
      ctx.fillStyle = '#ffffff';
      rr(ctx, bx + 8, by, 114, 160, 12); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}

/* ---------- CHILI DOG (for the finale crew) ---------- */
function drawChiliDog(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.25);
  // bun
  ctx.fillStyle = '#d9a05b';
  rr(ctx, -10 * s, -4 * s, 20 * s, 8 * s, 4 * s); ctx.fill();
  // chili
  ctx.fillStyle = '#b23b2a';
  rr(ctx, -9 * s, -5.4 * s, 18 * s, 5 * s, 2.5 * s); ctx.fill();
  // mustard squiggle
  ctx.strokeStyle = '#e8c93e'; ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(-8 * s, -3.4 * s);
  for (let i = 0; i < 4; i++) ctx.quadraticCurveTo((-6 + i * 4) * s, (-6 + (i % 2 ? -1.4 : 0.6)) * s, (-4 + i * 4) * s, -3.4 * s);
  ctx.stroke();
  ctx.restore();
}

/* ---------- PARTY-BOT: curvy celebration robot with a chili dog ---------- */
class PartyBot {
  constructor(x, gy, seed) {
    this.x = x; this.y = gy - 92;
    this.w = 44; this.h = 92;
    this.seed = seed;
    this.t = rand(0, 8);
    this.munchT = rand(0.5, 2);
    this.crumbT = 0;
  }
  update(dt, partying) {
    this.t += dt;
    if (partying) {
      this.crumbT -= dt;
      if (this.crumbT <= 0) {
        this.crumbT = rand(0.6, 1.4);
        Game.spawnBurst(this.x + 30, this.y + 18, '#d9a05b', 3);
      }
    }
  }
  draw(ctx, t) {
    const bx = this.x, by = this.y;
    const bob = Math.sin(t * 4 + this.seed) * 2.5;
    const sway = Math.sin(t * 3.2 + this.seed * 2) * 0.07;
    ctx.save();
    ctx.translate(bx + 22, by + 92);
    ctx.rotate(sway);
    ctx.translate(-(bx + 22), -(by + 92));
    ctx.translate(0, bob);

    /* legs */
    ctx.fillStyle = '#3c4048';
    rr(ctx, bx + 14, by + 76, 7, 16, 3); ctx.fill();
    rr(ctx, bx + 24, by + 76, 7, 16, 3); ctx.fill();

    /* curvy hourglass torso — rose silver */
    let g = ctx.createLinearGradient(bx, by + 24, bx + 44, by + 76);
    g.addColorStop(0, '#d8ccd2'); g.addColorStop(0.5, '#ab9aa3'); g.addColorStop(1, '#6f6169');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx + 10, by + 76);
    ctx.quadraticCurveTo(bx + 2, by + 58, bx + 12, by + 44);   // hip in
    ctx.quadraticCurveTo(bx + 6, by + 34, bx + 14, by + 26);   // waist
    ctx.quadraticCurveTo(bx + 22, by + 20, bx + 30, by + 26);
    ctx.quadraticCurveTo(bx + 38, by + 34, bx + 32, by + 44);
    ctx.quadraticCurveTo(bx + 42, by + 58, bx + 34, by + 76);
    ctx.closePath(); ctx.fill();

    /* big chest plates with glowing hearts (the star attractions) */
    const beat = 0.85 + Math.sin(t * 4 + this.seed) * 0.15;
    for (const s of [-1, 1]) {
      const px = bx + 22 + s * 11, py = by + 36;
      g = ctx.createRadialGradient(px - 2, py - 3, 1, px, py, 11);
      g.addColorStop(0, '#f0e4ea'); g.addColorStop(1, '#8f7f88');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(px, py, 10, 11, s * 0.15, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff5d78';
      ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 12 * beat;
      drawHeart(ctx, px, py - 2, 5 * beat);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    /* arms: one waving, one holding the chili dog up */
    ctx.strokeStyle = '#8f7f88'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    const wave = Math.sin(t * 5 + this.seed) * 6;
    ctx.beginPath(); // wave arm
    ctx.moveTo(bx + 12, by + 32);
    ctx.quadraticCurveTo(bx + 2, by + 18, bx - 2, by + 8 + wave);
    ctx.stroke();
    ctx.beginPath(); // chili arm
    ctx.moveTo(bx + 32, by + 32);
    ctx.quadraticCurveTo(bx + 44, by + 24, bx + 42, by + 12);
    ctx.stroke();
    drawChiliDog(ctx, bx + 42, by + 8, 1);

    /* head */
    g = ctx.createLinearGradient(bx + 10, by, bx + 34, by + 20);
    g.addColorStop(0, '#e6dade'); g.addColorStop(1, '#95848d');
    ctx.fillStyle = g;
    rr(ctx, bx + 10, by + 2, 24, 18, 7); ctx.fill();
    ctx.fillStyle = '#14161c';
    rr(ctx, bx + 13, by + 6, 18, 10, 4); ctx.fill();
    /* heart eyes + lashes */
    ctx.fillStyle = '#ff8fa3';
    ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 5;
    drawHeart(ctx, bx + 19, by + 8, 2.6); ctx.fill();
    drawHeart(ctx, bx + 26, by + 8, 2.6); ctx.fill();
    ctx.shadowBlur = 0;
    /* open munching mouth */
    const munch = Math.abs(Math.sin(t * 6 + this.seed)) > 0.5 ? 3.4 : 1.6;
    ctx.fillStyle = '#ff8fa3';
    ctx.beginPath(); ctx.ellipse(bx + 22, by + 18.5, 3.4, munch, 0, 0, 7); ctx.fill();

    /* bouffant antenna hair */
    for (const s of [-1, 1]) {
      ctx.strokeStyle = '#95848d'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx + 22 + s * 9, by + 3);
      ctx.quadraticCurveTo(bx + 22 + s * 14, by - 8, bx + 22 + s * 10 + Math.sin(t * 2 + s) * 2, by - 12);
      ctx.stroke();
      ctx.fillStyle = '#ff5d78';
      ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(bx + 22 + s * 10 + Math.sin(t * 2 + s) * 2, by - 14, 2.6, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}