// Spin-aware billiards physics. Pure JS, cloneable for AI look-ahead simulations.
import { R, HX, HY, CUSHION_H, CUSHION_W, RAIL_W, buildTableSpec } from './table.js';
import { RNG } from '../util/math.js';

export const DEFAULT_PARAMS = {
  g: 9.81, // gravity used for cloth friction
  gz: 9.81, // vertical gravity for airborne balls
  slide: 0.2, // sliding friction coefficient
  roll: 0.012, // rolling resistance
  spin: 0.028, // vertical-axis spin decay
  drag: 0.07, // linear drag 1/s
  ballE: 0.94,
  cushionE: 0.78,
  cushionFric: 0.2,
  tableE: 0.42,
  maxSpeed: 14,
  swerve: 0,
  spinMul: 1,
  collideHop: 0,
  cushionHop: 0,
  forceScale: 1,
  forceFadeStart: 6,
  forceFadeEnd: 9,
  maxShotTime: 16,
  cushionBoost: 1,
};

// Any method call on NULL_FX is a no-op. Used inside AI simulations.
export const NULL_FX = new Proxy(
  {},
  {
    get: () => () => {},
  }
);

export class Ball {
  constructor(id, num) {
    this.id = id;
    this.num = num; // 0 = cue, 1..15 object balls, -1 = mutator extra
    this.kind = num === 0 ? 'cue' : num > 0 ? 'object' : 'extra';
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.wx = 0;
    this.wy = 0;
    this.wz = 0;
    this.r = R;
    this.m = 1;
    this.onTable = true;
    this.pocketed = false;
    this.offTable = false;
    this.pocketId = -1;
    this.ghost = false; // collides with no balls
    this.frozen = false; // immovable (infinite mass)
    this.e = null;
    this.fric = 1;
    this.tag = null; // mutator tag (string)
    this.temp = false; // removed at round end
    this.noPocket = false;
    this.lastCushionT = -1;
    this.portalCd = 0;
  }
  clone() {
    const b = new Ball(this.id, this.num);
    Object.assign(b, this);
    return b;
  }
  get speed() {
    return Math.hypot(this.vx, this.vy);
  }
}

export class World {
  constructor(spec) {
    this.spec = spec || buildTableSpec(1);
    this.balls = [];
    this.params = { ...DEFAULT_PARAMS };
    this.forces = []; // (w, ball, h, scale) => void
    this.hooks = {
      collide: [], // (w, a, b, speed, nx, ny)
      cushion: [], // (w, ball, speed, seg)
      pot: [], // (w, ball, pocket) => false cancels
      step: [], // (w, h)
      canCollide: [], // (w, a, b) => false disables
      obstacle: [], // (w, ball, obstacle, speed)
      oob: [], // (w, ball) => true if handled
      strike: [], // (w, ball)
    };
    this.circles = [];
    this.walls = [];
    this.extraPockets = [];
    this.data = {};
    this.rng = new RNG();
    this.time = 0;
    this.shotTime = 0;
    this.shotActive = false;
    this.events = [];
    this.isSim = false;
    this.fx = NULL_FX;
    this.nextId = 100;
    this.wrap = false;
  }

  setSpec(spec) {
    this.spec = spec;
  }

  get pockets() {
    return this.extraPockets.length ? this.spec.pockets.concat(this.extraPockets) : this.spec.pockets;
  }

  clone() {
    const w = new World(this.spec);
    w.balls = this.balls.map((b) => b.clone());
    w.params = { ...this.params };
    w.forces = this.forces;
    w.hooks = this.hooks;
    w.circles = this.circles.map((c) => ({ ...c }));
    w.walls = this.walls.map((s) => ({ ...s }));
    w.extraPockets = this.extraPockets.map((p) => ({ ...p }));
    w.data = JSON.parse(JSON.stringify(this.data));
    w.rng = new RNG(this.rng.s);
    w.time = this.time;
    w.shotTime = this.shotTime;
    w.shotActive = this.shotActive;
    w.isSim = true;
    w.fx = NULL_FX;
    w.nextId = this.nextId + 5000;
    w.wrap = this.wrap;
    w.specPocketOpen = this.spec.pockets.map((p) => p.open);
    return w;
  }

  ball(id) {
    for (const b of this.balls) if (b.id === id) return b;
    return null;
  }
  cue() {
    for (const b of this.balls) if (b.num === 0) return b;
    return null;
  }

  addBall(num, x, y, opts = {}) {
    const b = new Ball(opts.id ?? this.nextId++, num);
    b.x = x;
    b.y = y;
    Object.assign(b, opts);
    this.balls.push(b);
    return b;
  }

  removeBall(id) {
    const i = this.balls.findIndex((b) => b.id === id);
    if (i >= 0) this.balls.splice(i, 1);
  }

  // ---------------------------------------------------------------- shot
  strike(ball, dx, dy, speed, side = 0, vert = 0, opts = {}) {
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    speed = Math.min(speed, this.params.maxSpeed);
    ball.vx = dx * speed;
    ball.vy = dy * speed;
    const k = ((2.5 * speed) / ball.r) * this.params.spinMul;
    ball.wx = -dy * k * vert;
    ball.wy = dx * k * vert;
    ball.wz = -k * side;
    if (opts.jump) ball.vz = opts.jump;
    this.shotTime = 0;
    this.shotActive = true;
    for (const h of this.hooks.strike) h(this, ball);
  }

  // ---------------------------------------------------------------- step
  step(dt) {
    let vmax = 0;
    let rmin = R;
    for (const b of this.balls) {
      if (!b.onTable) continue;
      const s = Math.abs(b.vx) + Math.abs(b.vy);
      if (s > vmax) vmax = s;
      if (b.r < rmin) rmin = b.r;
    }
    for (const c of this.circles) {
      const s = Math.abs(c.vx || 0) + Math.abs(c.vy || 0) + Math.abs(c.spinSpeed || 0);
      if (s > vmax) vmax = s;
    }
    const n = Math.max(1, Math.min(48, Math.ceil((vmax * dt) / (0.3 * rmin))));
    const h = dt / n;
    for (let i = 0; i < n; i++) this.substep(h);
  }

  forceScaleNow() {
    const p = this.params;
    let f = p.forceScale;
    if (this.shotActive && this.shotTime > p.forceFadeStart) {
      f *= Math.max(0, 1 - (this.shotTime - p.forceFadeStart) / Math.max(0.01, p.forceFadeEnd - p.forceFadeStart));
    }
    return f;
  }

  substep(h) {
    const p = this.params;
    this.time += h;
    if (this.shotActive) this.shotTime += h;

    for (const c of this.circles) if (c.update) c.update(this, c);
    for (const s of this.walls) if (s.update) s.update(this, s);
    for (const pk of this.extraPockets) if (pk.update) pk.update(this, pk);
    for (const fn of this.hooks.step) fn(this, h);

    const fs = this.forceScaleNow();
    const g = p.g;
    const overtime = this.shotActive ? this.shotTime - p.maxShotTime : -1;
    const extraDrag = overtime > 0 ? 2 + overtime * 2 : 0;

    for (const b of this.balls) {
      if (!b.onTable || b.frozen) continue;
      if (fs > 0 && this.forces.length) for (const f of this.forces) f(this, b, h, fs);

      const r = b.r;
      const airborne = b.z > 1e-6 || b.vz > 1e-5;
      if (!airborne) {
        b.z = 0;
        if (b.vz < 0) b.vz = 0;
      }
      if (airborne) {
        b.vz -= p.gz * h;
        b.z += b.vz * h;
        if (b.z <= 0) {
          b.z = 0;
          if (-b.vz > 0.35) {
            b.vz = -b.vz * p.tableE;
            this.events.push({ t: 'land', b: b.id, speed: Math.abs(b.vz) });
          } else b.vz = 0;
        }
        // slight air drag
        const ad = 1 - 0.05 * h;
        b.vx *= ad;
        b.vy *= ad;
      } else {
        const fric = b.fric;
        const ux = b.vx - r * b.wy;
        const uy = b.vy + r * b.wx;
        const us = Math.hypot(ux, uy);
        const muS = p.slide * fric;
        let rolling = true;
        if (us > 2e-3 && muS > 0) {
          const dU = 3.5 * muS * g * h;
          if (us <= dU) {
            b.vx -= ux / 3.5;
            b.vy -= uy / 3.5;
          } else {
            rolling = false;
            const ax = (-muS * g * ux) / us;
            const ay = (-muS * g * uy) / us;
            b.vx += ax * h;
            b.vy += ay * h;
            b.wx += ((2.5 * ay) / r) * h;
            b.wy += ((-2.5 * ax) / r) * h;
          }
          if (p.swerve && b.wz) {
            const k = p.swerve * 0.004 * b.wz;
            const vx = b.vx;
            b.vx += -b.vy * k * h;
            b.vy += vx * k * h;
          }
        }
        if (rolling) {
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > 0) {
            // extra low-speed resistance so balls settle crisply (arcade feel)
            const dec = p.roll * fric * g * h * (sp < 0.22 ? 1 + (0.22 - sp) * 9 : 1);
            const ns = Math.max(0, sp - dec);
            const k = ns / sp;
            b.vx *= k;
            b.vy *= k;
          }
          if (p.swerve && b.wz) {
            const k = p.swerve * 0.0025 * b.wz;
            const vx = b.vx;
            b.vx += -b.vy * k * h;
            b.vy += vx * k * h;
          }
          b.wy = b.vx / r;
          b.wx = -b.vy / r;
        }
        // vertical-axis spin decay
        if (b.wz) {
          const d = ((5 * p.spin * g) / (2 * r)) * h;
          b.wz = Math.abs(b.wz) <= d ? 0 : b.wz - Math.sign(b.wz) * d;
        }
        const sp2 = b.vx * b.vx + b.vy * b.vy;
        if (sp2 < 0.0000081 && (rolling || us < 0.01)) {
          b.vx = b.vy = 0;
          b.wx = b.wy = 0;
        }
      }
      // linear drag
      const dragK = 1 - Math.min(0.9, (p.drag + extraDrag) * h);
      b.vx *= dragK;
      b.vy *= dragK;
      b.wx *= dragK;
      b.wy *= dragK;
      if (extraDrag) b.wz *= dragK;
      // speed cap
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > p.maxSpeed) {
        const k = p.maxSpeed / sp;
        b.vx *= k;
        b.vy *= k;
      }
      b.x += b.vx * h;
      b.y += b.vy * h;
      if (b.portalCd > 0) b.portalCd -= h;
    }

    this.collideBalls();
    this.collideSegments(this.spec.segments, false);
    if (this.walls.length) this.collideSegments(this.walls, true);
    if (this.circles.length) this.collideCircles();
    this.checkPockets();

    if (overtime > 4) {
      for (const b of this.balls) {
        b.vx = b.vy = b.wx = b.wy = b.wz = 0;
        if (b.z > 0) b.vz = Math.min(b.vz, 0);
      }
    }
  }

  canCollide(a, b) {
    if (a.ghost || b.ghost) return false;
    for (const fn of this.hooks.canCollide) if (fn(this, a, b) === false) return false;
    return true;
  }

  collideBalls() {
    const balls = this.balls;
    const n = balls.length;
    const p = this.params;
    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (!a.onTable) continue;
      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (!b.onTable) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.r + b.r;
        if (dx > minD || dx < -minD || dy > minD || dy < -minD) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD || d2 < 1e-14) continue;
        if (Math.abs(a.z - b.z) > minD * 0.9) continue;
        if (!this.canCollide(a, b)) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const invA = a.frozen ? 0 : 1 / a.m;
        const invB = b.frozen ? 0 : 1 / b.m;
        const invSum = invA + invB;
        if (invSum <= 0) continue;
        const overlap = minD - d;
        const corr = overlap / invSum;
        a.x -= nx * corr * invA;
        a.y -= ny * corr * invA;
        b.x += nx * corr * invB;
        b.y += ny * corr * invB;
        const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (vn > 0) {
          const e = Math.min(a.e ?? p.ballE, b.e ?? p.ballE);
          const J = ((1 + e) * vn) / invSum;
          a.vx -= J * invA * nx;
          a.vy -= J * invA * ny;
          b.vx += J * invB * nx;
          b.vy += J * invB * ny;
          // tiny collision-induced throw to make spin matter visually
          const tx = -ny;
          const ty = nx;
          const vt = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty;
          const throwJ = Math.max(-0.03 * J, Math.min(0.03 * J, (vt * 0.5) / invSum)) * 0.4;
          a.vx -= throwJ * invA * tx;
          a.vy -= throwJ * invA * ty;
          b.vx += throwJ * invB * tx;
          b.vy += throwJ * invB * ty;
          if (p.collideHop && vn > 0.25) {
            const hop = Math.min(p.hopMax || 1.6, p.collideHop * Math.min(vn, 6));
            if (!a.frozen) a.vz = Math.max(a.vz, hop * (0.7 + 0.6 * this.rng.next()));
            if (!b.frozen) b.vz = Math.max(b.vz, hop * (0.7 + 0.6 * this.rng.next()));
          }
          this.events.push({ t: 'collide', a: a.id, b: b.id, speed: vn, x: a.x + nx * a.r, y: a.y + ny * a.r });
          for (const fn of this.hooks.collide) fn(this, a, b, vn, nx, ny);
        }
      }
    }
  }

  collideSegments(segs, dynamic) {
    const p = this.params;
    for (const s of segs) {
      if (s.enabled === false) continue;
      if (this.wrap && s.kind === 'nose') continue;
      const sx = s.bx - s.ax;
      const sy = s.by - s.ay;
      const len2 = sx * sx + sy * sy || 1e-9;
      for (const b of this.balls) {
        if (!b.onTable || b.frozen) continue;
        if (b.z > (s.h ?? CUSHION_H) && !(p.railCatch && !dynamic)) continue;
        if (s.filter && !s.filter(this, b)) continue;
        // closest point
        let t = ((b.x - s.ax) * sx + (b.y - s.ay) * sy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = s.ax + sx * t;
        const py = s.ay + sy * t;
        const dx = b.x - px;
        const dy = b.y - py;
        const d2 = dx * dx + dy * dy;
        const rr = b.r + (s.thick || 0);
        if (d2 >= rr * rr || d2 < 1e-14) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        b.x += nx * (rr - d);
        b.y += ny * (rr - d);
        // segment velocity at contact
        let svx = s.vx || 0;
        let svy = s.vy || 0;
        if (s.angVel) {
          svx += -s.angVel * (py - s.py);
          svy += s.angVel * (px - s.px);
        }
        const rvx = b.vx - svx;
        const rvy = b.vy - svy;
        const vn = rvx * nx + rvy * ny;
        if (vn >= 0) continue;
        const e = (s.e ?? (b.e != null ? Math.max(b.e - 0.15, 0.3) : p.cushionE)) * (s.kind === 'nose' || s.kind === 'jaw' ? p.cushionBoost : 1);
        const tx = -ny;
        const ty = nx;
        // normal impulse (per unit mass)
        const jn = -(1 + e) * vn;
        // tangential friction with side spin (english)
        const ut = rvx * tx + rvy * ty - b.r * b.wz;
        let jt = -ut / 3.5;
        const maxJt = p.cushionFric * jn;
        if (jt > maxJt) jt = maxJt;
        if (jt < -maxJt) jt = -maxJt;
        // rolling spin reflected with the velocity so rolling balls keep rolling
        const rollVx = b.r * b.wy;
        const rollVy = -b.r * b.wx;
        const rn = rollVx * nx + rollVy * ny;
        const rvx2 = rollVx - (1 + e) * rn * nx;
        const rvy2 = rollVy - (1 + e) * rn * ny;
        b.vx += jn * nx + jt * tx;
        b.vy += jn * ny + jt * ty;
        b.wy = rvx2 / b.r;
        b.wx = -rvy2 / b.r;
        b.wz += (-2.5 * jt) / b.r;
        if (s.kick) {
          b.vx += nx * s.kick;
          b.vy += ny * s.kick;
        }
        if (p.cushionHop && !dynamic && -vn > 0.3) b.vz = Math.max(b.vz, Math.min(p.hopMax || 1.6, p.cushionHop * Math.min(-vn, 5)));
        const speed = -vn;
        if (dynamic) {
          this.events.push({ t: 'obstacle', b: b.id, o: s.id, speed, x: px, y: py });
          if (s.onHit) s.onHit(this, b, s, speed);
          for (const fn of this.hooks.obstacle) fn(this, b, s, speed);
        } else {
          this.events.push({ t: s.kind === 'jaw' ? 'jaw' : 'cushion', b: b.id, speed, x: px, y: py });
          for (const fn of this.hooks.cushion) fn(this, b, speed, s);
        }
      }
    }
  }

  collideCircles() {
    const p = this.params;
    for (const c of this.circles) {
      if (c.enabled === false) continue;
      for (const b of this.balls) {
        if (!b.onTable || b.frozen) continue;
        if (b.z > (c.h ?? 0.08)) continue;
        if (c.filter && !c.filter(this, b)) continue;
        const dx = b.x - c.x;
        const dy = b.y - c.y;
        const rr = b.r + c.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 < 1e-14) continue;
        if (c.sensor) {
          if (c.onHit) c.onHit(this, b, c, 0);
          continue;
        }
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        b.x = c.x + nx * rr;
        b.y = c.y + ny * rr;
        const cvx = c.vx || 0;
        const cvy = c.vy || 0;
        const vn = (b.vx - cvx) * nx + (b.vy - cvy) * ny;
        if (vn >= 0) continue;
        const e = c.e ?? p.cushionE;
        b.vx -= (1 + e) * vn * nx;
        b.vy -= (1 + e) * vn * ny;
        if (c.kick) {
          b.vx += nx * c.kick;
          b.vy += ny * c.kick;
        }
        b.wx *= 0.5;
        b.wy *= 0.5;
        this.events.push({ t: 'obstacle', b: b.id, o: c.id, speed: -vn, x: c.x + nx * c.r, y: c.y + ny * c.r });
        if (c.onHit) c.onHit(this, b, c, -vn);
        for (const fn of this.hooks.obstacle) fn(this, b, c, -vn);
      }
    }
  }

  checkPockets() {
    const pockets = this.pockets;
    for (const b of this.balls) {
      if (!b.onTable || b.noPocket) continue;
      if (b.z > 0.03) {
        // flying: check if it left the table entirely
        const ox = Math.abs(b.x) - (HX + CUSHION_W + RAIL_W * 0.7);
        const oy = Math.abs(b.y) - (HY + CUSHION_W + RAIL_W * 0.7);
        if ((ox > 0 || oy > 0) && b.z < 0.25) this.offTable(b);
        continue;
      }
      let captured = null;
      for (const pk of pockets) {
        if (!pk.open) continue;
        const dx = b.x - pk.x;
        const dy = b.y - pk.y;
        const cr = pk.hole ? pk.r - b.r * 0.35 : pk.r;
        if (cr > 0 && dx * dx + dy * dy < cr * cr) {
          captured = pk;
          break;
        }
      }
      if (!captured) {
        const ex = Math.abs(b.x) - HX;
        const ey = Math.abs(b.y) - HY;
        if (ex > b.r * 0.85 || ey > b.r * 0.85) {
          let handled = false;
          for (const fn of this.hooks.oob) if (fn(this, b)) handled = true;
          if (handled) continue;
          if (this.wrap) {
            this.doWrap(b);
            continue;
          }
          // nearest open pocket captures it
          let best = null;
          let bd = Infinity;
          for (const pk of this.spec.pockets) {
            const d = (b.x - pk.x) ** 2 + (b.y - pk.y) ** 2;
            if (d < bd) {
              bd = d;
              best = pk;
            }
          }
          if (best && best.open && bd < 0.04) captured = best;
          else {
            // pushed out of bounds by something: clamp back in
            b.x = Math.max(-HX + b.r, Math.min(HX - b.r, b.x));
            b.y = Math.max(-HY + b.r, Math.min(HY - b.r, b.y));
            if (Math.abs(b.x) >= HX - b.r - 1e-6) b.vx = -b.vx * 0.6;
            if (Math.abs(b.y) >= HY - b.r - 1e-6) b.vy = -b.vy * 0.6;
          }
        }
      }
      if (captured) this.pocketBall(b, captured);
    }
  }

  doWrap(b) {
    if (Math.abs(b.x) > HX + b.r * 0.85) b.x = -Math.sign(b.x) * (HX - b.r * 0.2);
    if (Math.abs(b.y) > HY + b.r * 0.85) b.y = -Math.sign(b.y) * (HY - b.r * 0.2);
    this.events.push({ t: 'wrap', b: b.id });
  }

  pocketBall(b, pk) {
    for (const fn of this.hooks.pot) if (fn(this, b, pk) === false) return;
    b.onTable = false;
    b.pocketed = true;
    b.pocketId = pk.id;
    this.events.push({ t: 'pot', b: b.id, p: pk.id, vx: b.vx, vy: b.vy, x: b.x, y: b.y });
  }

  offTable(b) {
    b.onTable = false;
    b.offTable = true;
    this.events.push({ t: 'off', b: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, vz: b.vz, z: b.z });
  }

  isSettled() {
    for (const b of this.balls) {
      if (!b.onTable || b.frozen) continue;
      if (b.z > 1e-4 || Math.abs(b.vz) > 1e-3) return false;
      if (b.vx * b.vx + b.vy * b.vy > 0.000016) return false;
      const ux = b.vx - b.r * b.wy;
      const uy = b.vy + b.r * b.wx;
      if (ux * ux + uy * uy > 0.0004) return false;
    }
    for (const c of this.circles) if (c.blocking && c.active) return false;
    return true;
  }

  settle() {
    for (const b of this.balls) {
      if (!b.onTable) continue;
      b.vx = b.vy = b.vz = 0;
      b.wx = b.wy = b.wz = 0;
      b.z = 0;
    }
    this.shotActive = false;
  }

  // ---------------------------------------------------------------- placement helpers
  isFree(x, y, r, ignoreId = -1) {
    if (Math.abs(x) > HX - r || Math.abs(y) > HY - r) return false;
    for (const b of this.balls) {
      if (!b.onTable || b.id === ignoreId) continue;
      const rr = r + b.r + 0.001;
      if ((b.x - x) ** 2 + (b.y - y) ** 2 < rr * rr) return false;
    }
    for (const c of this.circles) {
      if (c.enabled === false || c.sensor) continue;
      const rr = r + c.r + 0.002;
      if ((c.x - x) ** 2 + (c.y - y) ** 2 < rr * rr) return false;
    }
    for (const pk of this.pockets) {
      if (!pk.open) continue;
      const rr = pk.r + r * 0.6;
      if ((pk.x - x) ** 2 + (pk.y - y) ** 2 < rr * rr) return false;
    }
    for (const s of this.walls) {
      if (s.enabled === false) continue;
      if (distToSeg(x, y, s) < r + (s.thick || 0) + 0.002) return false;
    }
    return true;
  }

  findFreeSpot(x, y, r, ignoreId = -1) {
    if (this.isFree(x, y, r, ignoreId)) return { x, y };
    for (let ring = 1; ring < 60; ring++) {
      const rad = ring * r * 0.7;
      const steps = 8 + ring * 4;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2 + ring;
        const px = x + Math.cos(a) * rad;
        const py = y + Math.sin(a) * rad;
        if (this.isFree(px, py, r, ignoreId)) return { x: px, y: py };
      }
    }
    return { x: 0, y: 0 };
  }

  randomFreeSpot(r = R, margin = 0.08, rng = this.rng) {
    for (let i = 0; i < 200; i++) {
      const x = rng.range(-HX + margin, HX - margin);
      const y = rng.range(-HY + margin, HY - margin);
      if (this.isFree(x, y, r + 0.01)) return { x, y };
    }
    return this.findFreeSpot(0, 0, r);
  }

  // ---------------------------------------------------------------- ray casting for aim
  castBall(ball, dx, dy, maxT = 6) {
    const r = ball.r;
    let best = { t: maxT, kind: 'none' };
    const ox = ball.x;
    const oy = ball.y;
    for (const b of this.balls) {
      if (!b.onTable || b.id === ball.id || b.ghost) continue;
      if (Math.abs(b.z - ball.z) > r + b.r) continue;
      let ok = true;
      for (const fn of this.hooks.canCollide) if (fn(this, ball, b) === false) ok = false;
      if (!ok) continue;
      const t = rayCircle(ox, oy, dx, dy, b.x, b.y, r + b.r);
      if (t !== null && t < best.t) best = { t, kind: 'ball', target: b };
    }
    for (const c of this.circles) {
      if (c.enabled === false || c.sensor) continue;
      const t = rayCircle(ox, oy, dx, dy, c.x, c.y, r + c.r);
      if (t !== null && t < best.t) best = { t, kind: 'circle', target: c };
    }
    const segLists = this.wrap ? [this.spec.segments.filter((s) => s.kind !== 'nose'), this.walls] : [this.spec.segments, this.walls];
    for (const list of segLists) {
      for (const s of list) {
        if (s.enabled === false) continue;
        const res = rayCapsule(ox, oy, dx, dy, s, r + (s.thick || 0));
        if (res && res.t < best.t) best = { t: res.t, kind: 'cushion', target: s, nx: res.nx, ny: res.ny };
      }
    }
    best.x = ox + dx * best.t;
    best.y = oy + dy * best.t;
    if (best.kind === 'ball' || best.kind === 'circle') {
      const tg = best.target;
      const nx = tg.x - best.x;
      const ny = tg.y - best.y;
      const nl = Math.hypot(nx, ny) || 1;
      best.nx = nx / nl;
      best.ny = ny / nl;
    }
    return best;
  }
}

export function distToSeg(x, y, s) {
  const sx = s.bx - s.ax;
  const sy = s.by - s.ay;
  const len2 = sx * sx + sy * sy || 1e-9;
  let t = ((x - s.ax) * sx + (y - s.ay) * sy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (s.ax + sx * t), y - (s.ay + sy * t));
}

export function rayCircle(ox, oy, dx, dy, cx, cy, rr) {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = fx * dx + fy * dy;
  const c = fx * fx + fy * fy - rr * rr;
  if (c < 0) return b < 0 ? 0 : null; // already inside
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}

function rayCapsule(ox, oy, dx, dy, s, r) {
  let best = null;
  const sx = s.bx - s.ax;
  const sy = s.by - s.ay;
  const len = Math.hypot(sx, sy) || 1e-9;
  const ux = sx / len;
  const uy = sy / len;
  for (const sgn of [-1, 1]) {
    const nx = -uy * sgn;
    const ny = ux * sgn;
    const ax = s.ax + nx * r;
    const ay = s.ay + ny * r;
    const den = dx * nx + dy * ny;
    if (den >= -1e-9) continue; // moving away from this face
    const t = ((ax - ox) * nx + (ay - oy) * ny) / den;
    if (t < 0) continue;
    const hx = ox + dx * t - ax;
    const hy = oy + dy * t - ay;
    const proj = hx * ux + hy * uy;
    if (proj < 0 || proj > len) continue;
    if (!best || t < best.t) best = { t, nx, ny };
  }
  for (const [px, py] of [
    [s.ax, s.ay],
    [s.bx, s.by],
  ]) {
    const t = rayCircle(ox, oy, dx, dy, px, py, r);
    if (t !== null && t > 0 && (!best || t < best.t)) {
      const hx = ox + dx * t - px;
      const hy = oy + dy * t - py;
      const l = Math.hypot(hx, hy) || 1;
      best = { t, nx: hx / l, ny: hy / l };
    }
  }
  return best;
}
