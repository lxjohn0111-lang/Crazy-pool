// AI opponent: geometric shot generation + physics look-ahead simulation (mutator-aware), with human-like error.
import { Rules, groupOf } from './rules.js';
import { HEAD_X, HX, HY } from '../physics/table.js';
import { powerToSpeed } from './match.js';
import { clamp, angleDiff } from '../util/math.js';

function gauss() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export class AIPlayer {
  constructor(match, idx, profile) {
    this.m = match;
    this.idx = idx;
    this.p = profile || { aimErr: 1.5, powerErr: 0.1, breadth: 0.6 };
    this.phase = 'idle';
  }

  start() {
    this.phase = 'think';
    this.t = 0;
    this.plan = null;
    this.gen = this.planGen();
    this.sweep = this.m.aim.angle;
    this.minThink = 0.7 + Math.random() * 0.9;
  }

  update(dt) {
    const m = this.m;
    this.t += dt;
    if (this.phase === 'think') {
      const t0 = performance.now();
      let res;
      while (performance.now() - t0 < 7) {
        res = this.gen.next();
        if (res.done) break;
      }
      // idle cue movement while thinking
      if (this.peek != null) m.aim.angle += angleDiff(m.aim.angle, this.peek) * Math.min(1, dt * 3);
      if (res && res.done) {
        this.plan = res.value;
        this.phase = 'waitThink';
      }
    }
    if (this.phase === 'waitThink' && this.t > this.minThink) {
      this.phase = this.plan.place ? 'place' : 'aim';
      this.t = 0;
      this.from = { x: m.world.cue().x, y: m.world.cue().y };
    }
    if (this.phase === 'place') {
      const k = Math.min(1, this.t / 0.55);
      const e = k * k * (3 - 2 * k);
      const pl = this.plan.place;
      m.placeCue(this.from.x + (pl.x - this.from.x) * e, this.from.y + (pl.y - this.from.y) * e);
      if (k >= 1) {
        m.placeCue(pl.x, pl.y);
        this.phase = 'aim';
        this.t = 0;
      }
    }
    if (this.phase === 'aim') {
      const target = this.plan.angle;
      m.aim.angle += angleDiff(m.aim.angle, target) * Math.min(1, dt * 5);
      m.aim.spinX += (this.plan.spinX - m.aim.spinX) * Math.min(1, dt * 4);
      m.aim.spinY += (this.plan.spinY - m.aim.spinY) * Math.min(1, dt * 4);
      if (this.t > 0.75 && Math.abs(angleDiff(m.aim.angle, target)) < 0.002) {
        m.aim.angle = target;
        this.phase = 'power';
        this.t = 0;
      }
    }
    if (this.phase === 'power') {
      const k = Math.min(1, this.t / 0.5);
      m.aim.power = this.plan.power * (k < 0.7 ? k / 0.7 : 1);
      m.aim.angle = this.plan.angle;
      if (this.t > 0.75) {
        m.aim.power = this.plan.power;
        this.phase = 'idle';
        m.requestShoot();
      }
    }
  }

  // ---------------------------------------------------------------- planning
  *planGen() {
    const m = this.m;
    const w = m.world;
    const idx = this.idx;
    const rules = m.rules;
    const cue = w.cue();
    const anyFirst = !!m.ruleMods.anyBallFirst;
    let targets = anyFirst ? w.balls.filter((b) => b.onTable && b.num > 0 && b.num !== 8).map((b) => b.num) : rules.targets(w, idx);
    if (!targets.length) targets = [8];
    const tBalls = targets.map((n) => w.balls.find((b) => b.num === n && b.onTable)).filter(Boolean);
    const pockets = w.pockets.filter((p) => p.open);
    const breadth = this.p.breadth;
    const brk = rules.breakShot;

    // ---- break shot: aim at the rack apex with high power
    if (brk) {
      const apex = w.balls.filter((b) => b.num > 0 && b.onTable).sort((a, b) => a.x - b.x)[0];
      let place = null;
      let cx = cue.x;
      let cy = cue.y;
      if (m.ballInHand) {
        cy = (Math.random() - 0.5) * 0.3;
        cx = HEAD_X - 0.05;
        place = { x: cx, y: cy };
      }
      const ang = Math.atan2(apex.y - cy + (Math.random() - 0.5) * 0.01, apex.x - cx);
      return { angle: ang, power: 0.85 + Math.random() * 0.15, spinX: 0, spinY: 0.1, place };
    }

    // ---- cue ball placements to consider
    const places = [null];
    if (m.ballInHand) {
      places.length = 0;
      for (const t of tBalls) {
        for (const p of pockets) {
          const dx = p.x - t.x;
          const dy = p.y - t.y;
          const d = Math.hypot(dx, dy) || 1;
          for (const back of [0.18, 0.32]) {
            const x = t.x - (dx / d) * (t.r * 2 + back);
            const y = t.y - (dy / d) * (t.r * 2 + back);
            if (m.ballInHand === 'kitchen' && x > HEAD_X) continue;
            if (Math.abs(x) > HX - cue.r || Math.abs(y) > HY - cue.r) continue;
            if (!w.isFree(x, y, cue.r, cue.id)) continue;
            places.push({ x, y, pre: d });
          }
        }
      }
      places.sort((a, b) => a.pre - b.pre);
      places.splice(Math.max(3, Math.round(4 + breadth * 5)));
      if (!places.length) {
        const sp = w.findFreeSpot(m.ballInHand === 'kitchen' ? HEAD_X - 0.2 : 0, 0, cue.r, cue.id);
        places.push({ x: sp.x, y: sp.y });
      }
    }

    // ---- candidate generation
    const cands = [];
    for (const place of places) {
      const cx = place ? place.x : cue.x;
      const cy = place ? place.y : cue.y;
      for (const t of tBalls) {
        for (const p of pockets) {
          const dx = p.x - t.x;
          const dy = p.y - t.y;
          const dtp = Math.hypot(dx, dy) || 1;
          const ux = dx / dtp;
          const uy = dy / dtp;
          const gx = t.x - ux * (t.r + cue.r);
          const gy = t.y - uy * (t.r + cue.r);
          const ax = gx - cx;
          const ay = gy - cy;
          const dcg = Math.hypot(ax, ay) || 1;
          const cosCut = (ax * ux + ay * uy) / dcg;
          if (cosCut < 0.2) continue;
          // obstruction checks (cheap)
          let blocked = 0;
          for (const o of w.balls) {
            if (!o.onTable || o.id === t.id || o.id === cue.id || o.ghost) continue;
            if (segDist(o.x, o.y, cx, cy, gx, gy) < o.r + cue.r - 0.002) blocked++;
            if (segDist(o.x, o.y, t.x, t.y, p.x, p.y) < o.r + t.r - 0.002) blocked++;
          }
          const score = (cosCut * cosCut) / (1 + dcg * 0.6 + dtp * 0.9) / (1 + blocked * 3);
          // power estimate: object ball needs to travel dtp
          const vObj = Math.sqrt(2 * 0.25 * (dtp + 0.15)) + 0.3;
          const vCue = vObj / Math.max(0.3, cosCut) / 0.9 + dcg * 0.25;
          const power = clamp(speedToPower(vCue * (m.aimMods.powerMul ? 1 / m.aimMods.powerMul : 1)), 0.12, 1);
          cands.push({ angle: Math.atan2(ay, ax), power, score, place, spinX: 0, spinY: 0 });
        }
      }
      yield;
    }
    cands.sort((a, b) => b.score - a.score);
    const K = Math.round(5 + breadth * 11);
    const top = cands.slice(0, K);
    // fallback / safety: direct hits on target balls
    for (const t of tBalls.slice(0, 5)) {
      const place = places[0];
      const cx = place ? place.x : cue.x;
      const cy = place ? place.y : cue.y;
      top.push({ angle: Math.atan2(t.y - cy, t.x - cx), power: 0.35 + Math.random() * 0.25, score: 0, place, spinX: 0, spinY: 0, safety: true });
    }
    // ---- simulate
    let best = null;
    let bestScore = -Infinity;
    for (const c of top) {
      const variants = c.safety ? [{ dp: 0, sy: 0 }] : [{ dp: 0, sy: 0 }, { dp: 0.12, sy: -0.3 }, { dp: -0.06, sy: 0.25 }];
      for (const v of variants.slice(0, breadth > 0.6 ? 3 : 2)) {
        const shot = { ...c, power: clamp(c.power + v.dp, 0.08, 1), spinY: v.sy };
        this.peek = shot.angle;
        const s = this.simulate(shot);
        if (s > bestScore) {
          bestScore = s;
          best = shot;
        }
        yield;
      }
    }
    if (!best) best = { angle: m.aim.angle, power: 0.5, spinX: 0, spinY: 0, place: places[0] };
    // ---- human error
    const err = (this.p.aimErr * Math.PI) / 180;
    const ang = best.angle + gauss() * err * (0.6 + Math.random() * 0.6);
    const pow = clamp(best.power * (1 + gauss() * this.p.powerErr), 0.06, 1);
    return { ...best, angle: ang, power: pow, place: best.place ? { x: best.place.x, y: best.place.y } : null };
  }

  simulate(shot) {
    const m = this.m;
    const sim = m.world.clone();
    const idx = this.idx;
    const cue = sim.cue();
    if (shot.place) {
      cue.x = shot.place.x;
      cue.y = shot.place.y;
    }
    const rules = new Rules();
    rules.groups = [...m.rules.groups];
    rules.breakShot = m.rules.breakShot;
    const targetsBefore = m.ruleMods.anyBallFirst ? null : rules.targets(sim, idx);
    const speed = powerToSpeed(shot.power, rules.breakShot) * (m.aimMods.powerMul || 1);
    sim.strike(cue, Math.cos(shot.angle), Math.sin(shot.angle), speed, shot.spinX * 0.5, shot.spinY * 0.5, { jump: m.aimMods.jump ? speed * m.aimMods.jump : 0 });
    const rec = { shooter: idx, firstContact: null, potted: [], cuePotted: false, cueOff: false, offTable: [], targetsBefore };
    let t = 0;
    const dt = 1 / 120;
    while (t < 12) {
      sim.step(dt);
      t += dt;
      for (const e of sim.events) {
        if (e.t === 'collide' && rec.firstContact == null) {
          const a = sim.ball(e.a);
          const b = sim.ball(e.b);
          if (a && b && (a.num === 0 || b.num === 0)) {
            const o = a.num === 0 ? b : a;
            if (o.num > 0) rec.firstContact = o.num;
          }
        } else if (e.t === 'pot') {
          const b = sim.ball(e.b);
          if (b?.num === 0) rec.cuePotted = true;
          else if (b?.num > 0) rec.potted.push(b.num);
        } else if (e.t === 'off') {
          const b = sim.ball(e.b);
          if (b?.num === 0) rec.cueOff = true;
          else if (b?.num > 0) rec.offTable.push(b.num);
        }
      }
      sim.events.length = 0;
      if (t > 0.2 && sim.isSettled()) break;
    }
    const res = rules.evaluate(sim, rec, m.ruleMods);
    let score = 0;
    if (res.winner === idx) score += 5000;
    else if (res.winner != null) score -= 5000;
    if (res.foul) score -= 220;
    const g = rules.groups[idx];
    const own = rec.potted.filter((n) => n !== 8 && (!g || groupOf(n) === g)).length;
    const theirs = rec.potted.filter((n) => n !== 8 && g && groupOf(n) !== g).length;
    score += own * 130 - theirs * 50;
    if (res.continueTurn) {
      score += 120;
      // position: distance from cue to nearest remaining target
      const tg = rules.targets(sim, idx);
      const c = sim.cue();
      let md = 3;
      for (const n of tg) {
        const b = sim.balls.find((x) => x.num === n && x.onTable);
        if (b && c) md = Math.min(md, Math.hypot(b.x - c.x, b.y - c.y));
      }
      score += Math.max(0, 40 - md * 30);
    }
    if (rec.firstContact != null && !res.foul) score += 15;
    return score + Math.random() * 4;
  }

  wantsRewind() {
    const m = this.m;
    const rec = m.rec;
    if (!rec) return false;
    const rules = new Rules();
    rules.groups = [...m.rules.groups];
    rules.breakShot = rec.breakShot;
    const res = rules.evaluate(m.world, rec, m.ruleMods);
    if (res.winner === this.idx) return false;
    return res.foul || !res.continueTurn;
  }
}

function speedToPower(v) {
  // invert powerToSpeed (non-break)
  const max = powerToSpeed(1, false);
  const k = clamp((v / max - 0.035) / 0.965, 0, 1);
  return Math.pow(k, 1 / 1.35);
}

function segDist(px, py, ax, ay, bx, by) {
  const sx = bx - ax;
  const sy = by - ay;
  const l2 = sx * sx + sy * sy || 1e-9;
  let t = ((px - ax) * sx + (py - ay) * sy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + sx * t), py - (ay + sy * t));
}
