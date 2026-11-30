// Match orchestration: rounds -> mutator spin -> P1 visit -> P2 visit (same mutator) -> next round.
import { World } from '../physics/world.js';
import { buildTableSpec, rackPositions, rackOrder, HEAD_X, FOOT_X, HX, HY, R } from '../physics/table.js';
import { Rules, SOLIDS, STRIPES, groupOf } from './rules.js';
import { MutatorManager, RARITY } from '../mutators/manager.js';
import { MUTATORS } from '../mutators/index.js';
import { AIPlayer } from './ai.js';
import { RNG, clamp, lerp, angleDiff } from '../util/math.js';
import { randomLine } from '../meta/opponents.js';

const STEP = 1 / 240;
export const MAX_SPEED = 7.6;
export const BREAK_SPEED = 10.5;
export const powerToSpeed = (p, brk) => (brk ? BREAK_SPEED : MAX_SPEED) * (0.035 + 0.965 * Math.pow(p, 1.35));

export class Match {
  constructor(app, cfg) {
    this.app = app;
    this.cfg = cfg;
    this.rng = new RNG(cfg.seed ?? (Math.random() * 1e9) >>> 0);
    this.spec = buildTableSpec(1);
    this.pocketScale = 1;
    this.world = new World(this.spec);
    this.world.fx = app.renderer.fx;
    this.world.rng = new RNG((this.rng.next() * 1e9) >>> 0);
    this.rules = new Rules();
    this.mutators = new MutatorManager(this, MUTATORS);
    this.players = cfg.players;
    this.order = cfg.breaker === 1 ? [1, 0] : [0, 1];
    this.round = 0;
    this.current = this.order[0];
    this.state = 'intro';
    this.time = 0;
    this.mutTimeScale = 1;
    this.dramaScale = 1;
    this.slowmo = 1;
    this.aimMods = {};
    this.ruleMods = {};
    this.aim = { angle: 0, power: 0, spinX: 0, spinY: 0, wobble: 0 };
    this.ballInHand = 'kitchen';
    this.waiters = [];
    this.acc = 0;
    this.over = false;
    this.aborted = false;
    this.winner = null;
    this.visitShots = 0;
    this.stats = [0, 1].map(() => ({ pots: 0, fouls: 0, tricks: 0, style: 0, maxRun: 0, run: 0, bank: 0, combos: 0, shots: 0, chaosPots: 0, legend: 0 }));
    this.ai = [0, 1].map((i) => (this.players[i].isAI ? new AIPlayer(this, i, i === 1 ? cfg.opponent : { aimErr: 1.2, powerErr: 0.08, breadth: 0.7 }) : null));
    this.replay = [];
    this.cueAnim = { pull: 0, strikeT: 0, fade: 1 };
    this.lastChaos = false;
    this.maxBehind = [0, 0];
  }

  get hud() {
    return this.app.hud;
  }
  get r() {
    return this.app.renderer;
  }
  get audio() {
    return this.app.audio;
  }
  get isHumanTurn() {
    return !this.players[this.current].isAI;
  }

  // ---------------------------------------------------------------- setup
  setup() {
    const w = this.world;
    w.balls = [];
    const pos = rackPositions();
    const ord = rackOrder(this.rng);
    pos.forEach((p, i) => w.addBall(ord[i], p.x + (this.rng.next() - 0.5) * 0.0004, p.y + (this.rng.next() - 0.5) * 0.0004, { id: ord[i] }));
    w.addBall(0, HEAD_X - 0.05, (this.rng.next() - 0.5) * 0.3, { id: 0 });
    this.r.table.build(this.spec);
    this.r.balls.clear();
    this.r.fx.clearAll();
    this.r.resetPost();
    this.r.room.applyMood({});
    this.aim.angle = Math.atan2(-w.cue().y, FOOT_X - w.cue().x);
  }

  setPocketScale(s) {
    this.pocketScale = s;
    const open = this.spec.pockets.map((p) => p.open);
    this.spec = buildTableSpec(s);
    this.spec.pockets.forEach((p, i) => (p.open = open[i]));
    this.world.spec = this.spec;
    this.r.table.build(this.spec);
  }

  // ---------------------------------------------------------------- timing helpers
  wait(sec) {
    return new Promise((res) => this.waiters.push({ t: this.time + sec, res }));
  }
  waitUntil(pred) {
    return new Promise((res) => this.waiters.push({ pred, res }));
  }
  tickWaiters() {
    for (let i = this.waiters.length - 1; i >= 0; i--) {
      const w = this.waiters[i];
      if (this.aborted || (w.t != null && this.time >= w.t) || (w.pred && w.pred())) {
        this.waiters.splice(i, 1);
        w.res(!this.aborted);
      }
    }
  }

  // ---------------------------------------------------------------- main flow
  async run() {
    this.setup();
    this.hud.setupMatch(this);
    await this.intro();
    while (!this.over && !this.aborted) {
      await this.runRound();
    }
  }

  async intro() {
    this.state = 'intro';
    this.r.setCinematic(-0.6, 3.2, 1.6, undefined, 40);
    this.r.rig.curPos.set(-3.5, 2.8, 3.5);
    this.r.rig.smooth = 1.6;
    const opp = this.cfg.opponent;
    this.hud.versus(this.players, this.cfg);
    if (opp) setTimeout(() => !this.aborted && this.hud.say(1, randomLine(opp, 'start')), 900);
    await this.wait(this.cfg.quickIntro ? 1.2 : 2.2);
    this.r.rig.smooth = 3;
    this.r.setTopView();
  }

  async runRound() {
    if (this.aborted) return;
    this.round++;
    this.app.progression.data.stats.rounds++;
    this.app.progression.questProgress('round', 1);
    this.state = 'spin';
    this.hud.setRound(this.round);
    const forced = this.cfg.forcedMutators?.[this.round - 1] || (this.cfg.firstEver && this.round === 1 ? [this.cfg.starter] : null);
    const picks = this.mutators.roll(this.round, { forced });
    this.lastChaos = picks.length > 1;
    this.r.setTopView();
    await this.app.spinner.spin(picks, { round: this.round, chaos: picks.length > 1 });
    if (this.aborted) return;
    // discovery & codex
    let newOnes = 0;
    for (const p of picks) {
      const isNew = this.app.progression.seeMutator(p.id);
      if (isNew) newOnes++;
      if (p.rarity === 'legendary' || p.rarity === 'mythic') {
        this.app.progression.data.stats.legendaries++;
        this.app.progression.questProgress('legend', 1);
        this.app.progression.unlockAch(p.rarity === 'mythic' ? 'mythic' : 'legend');
        this.app.sdk.happytime();
      }
    }
    this.mutators.apply(picks);
    this.activeDefs = picks;
    this.hud.setMutators(picks, newOnes);
    if (newOnes) {
      this.stats[0].style += 25 * newOnes;
      this.hud.toast(`NEW MUTATOR DISCOVERED! +${25 * newOnes} XP`, 'discover');
    }
    const opp = this.cfg.opponent;
    if (opp && Math.random() < 0.45) setTimeout(() => !this.aborted && this.hud.say(1, randomLine(opp, 'mutator')), 600);
    await this.wait(0.5);
    for (const p of this.order) {
      if (this.over || this.aborted) break;
      await this.runVisit(p);
    }
    this.mutators.clear();
    this.r.fx.clearTrails();
    this.r.aim.showPaths(null);
    if (this.pocketScale !== 1) this.setPocketScale(1);
    for (const pk of this.spec.pockets) pk.open = true;
    this.aimMods = {};
    this.ruleMods = {};
    this.mutTimeScale = 1;
  }

  async runVisit(p) {
    this.current = p;
    this.visitShots = 0;
    this.rewindUsed = false;
    this.stats[p].run = 0;
    this.hud.setTurn(p, this.ballInHand);
    this.mutators.emit('visitStart', p);
    const human = !this.players[p].isAI;
    const label = this.cfg.mode === 'local' ? `${this.players[p].name.toUpperCase()}'S TURN` : human ? 'YOUR TURN' : `${this.players[p].name.toUpperCase()}`;
    this.hud.turnBanner(label, this.players[p].color, this.ballInHand ? 'BALL IN HAND' : '');
    await this.wait(0.65);
    let cont = true;
    while (cont && !this.over && !this.aborted) {
      const ok = await this.takeShot(p);
      if (!ok) return;
      cont = await this.resolveShot();
      this.visitShots++;
      if (cont && !this.over) {
        this.hud.toast(this.stats[p].run >= 2 ? `ON FIRE ×${this.stats[p].run}! SHOOT AGAIN` : 'SHOOT AGAIN!', 'again');
        await this.wait(0.35);
      }
    }
  }

  // ---------------------------------------------------------------- shot
  async takeShot(p) {
    this.prepareCueBall();
    this.cueAnim.fade = 1;
    this.mutators.emit('aimStart', p);
    this.state = 'aim';
    this.aim.power = 0;
    this.aimStartTime = this.time;
    this.hud.setAiming(true, this.ballInHand);
    this.app.sdk.gameplayStart();
    const human = !this.players[p].isAI;
    if (human) {
      this.app.input.beginAim(this);
    } else {
      this.aiPlan = null;
      this.ai[p].start();
    }
    await this.waitUntil(() => this.state === 'rolling' || this.aborted);
    this.hud.setAiming(false);
    if (this.aborted) return false;
    await this.waitUntil(() => this.state === 'settled' || this.aborted);
    if (this.aborted) return false;
    // time machine: offer a rewind
    if (this.aimMods.rewind && !this.rewindUsed) {
      const want = human ? await this.hud.askRewind() : this.ai[p].wantsRewind();
      if (want && !this.aborted) {
        this.rewindUsed = true;
        await this.playRewind();
        return this.takeShot(p);
      }
    }
    return true;
  }

  prepareCueBall() {
    const cue = this.world.cue();
    if (!cue.onTable) {
      cue.onTable = true;
      cue.pocketed = false;
      cue.offTable = false;
      cue.vx = cue.vy = cue.vz = cue.wx = cue.wy = cue.wz = 0;
      cue.z = 0;
      const sp = this.world.findFreeSpot(HEAD_X, 0, cue.r);
      cue.x = sp.x;
      cue.y = sp.y;
      this.r.balls.revive(cue);
    }
  }

  requestShoot() {
    if (this.state !== 'aim') return false;
    if (this.aim.power < 0.02) return false;
    this.state = 'strike';
    this.cueAnim.strikeT = 0;
    this.cueAnim.startPull = this.cueAnim.pull;
    this.app.input.endAim();
    return true;
  }

  doStrike() {
    const w = this.world;
    const cue = w.cue();
    this.snapshot = w.clone();
    this.replay = [];
    const brk = this.rules.breakShot;
    let power = this.aimMods.fixedPower ? 1 : this.aim.power;
    if (this.aimMods.randomPower) {
      power = clamp(power * (0.45 + Math.random() * 1.1), 0.05, 1);
      this.hud.toast(`WILD POWER: ${Math.round(power * 100)}%`, 'mut');
    }
    let speed = powerToSpeed(power, brk) * (this.aimMods.powerMul || 1);
    const ang = this.shotAngle();
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    this.rec = {
      shooter: this.current,
      firstContact: null,
      potted: [],
      cuePotted: false,
      cueOff: false,
      offTable: [],
      targetsBefore: this.ruleMods.anyBallFirst ? null : this.rules.targets(w, this.current),
      firstHitBy: {},
      cushAfterHit: {},
      cueCushionsBefore: 0,
      startPos: Object.fromEntries(w.balls.map((b) => [b.id, { x: b.x, y: b.y }])),
      nearMiss: {},
      potEvents: [],
      breakShot: brk,
    };
    const jump = this.aimMods.jump ? speed * this.aimMods.jump : 0;
    w.strike(cue, dx, dy, speed, this.aim.spinX * 0.5 * (this.aimMods.spinMul || 1), this.aim.spinY * 0.5 * (this.aimMods.spinMul || 1), { jump });
    this.shotInfo = { power, angle: ang, speed, dx, dy, brk };
    this.mutators.emit('shot', this.shotInfo);
    this.audio.cueHit(power);
    if (brk && power > 0.6) {
      this.r.fx.shake(0.012);
      this.app.haptic(30);
    }
    this.stats[this.current].shots++;
    this.state = 'rolling';
    this.rollTime = 0;
    this.app.tutorialShot?.();
  }

  shotAngle() {
    let a = this.aim.angle;
    if (this.aimMods.wobble) a += Math.sin(this.time * 2.7) * this.aimMods.wobble;
    return a;
  }

  // ---------------------------------------------------------------- per-frame
  update(dt) {
    this.time += dt;
    this.tickWaiters();
    const w = this.world;
    const st = this.state;
    if (st === 'aim' || st === 'strike') this.updateAimVisuals(dt);
    if (st === 'aim' && !this.isHumanTurn && this.ai[this.current]) this.ai[this.current].update(dt);
    if (st === 'strike') {
      const ca = this.cueAnim;
      ca.strikeT += dt;
      const dur = 0.07 + (1 - this.aim.power) * 0.08;
      const k = Math.min(1, ca.strikeT / dur);
      ca.pull = ca.startPull * (1 - k * k);
      if (k >= 1) {
        ca.pull = -0.012;
        this.doStrike();
      }
    }
    if (st === 'rolling' || st === 'midAim') this.updateRolling(dt);
    else {
      // idle simulation for mutators with ambient motion (moving obstacles)
      for (const c of w.circles) if (c.update) c.update(w, c);
      for (const p of w.extraPockets) if (p.update) p.update(w, p);
      if (!w.shotActive) w.time += dt;
    }
    if (st !== 'rolling' && st !== 'strike' && st !== 'aim') this.cueAnim.fade = Math.max(0, this.cueAnim.fade - dt * 3);
    this.r.balls.update(w, dt, this.lastSimDt || 0, this.time);
    this.lastSimDt = 0;
    this.r.fx.feedTrails(w, this.time);
    this.mutators.emit('frame', dt, st);
    this.updateCueVisual(dt);
  }

  updateAimVisuals() {
    const w = this.world;
    const cue = w.cue();
    if (!cue || !cue.onTable) {
      this.r.aim.hide();
      return;
    }
    const ang = this.shotAngle();
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const showGuide = !this.aimMods.hideGuide && (this.isHumanTurn || this.cfg.mode === 'local' || this.app.showAIGuide) && this.state === 'aim';
    if (showGuide) {
      const cast = w.castBall(cue, dx, dy);
      let legal = true;
      if (cast.kind === 'ball' && cast.target.num > 0 && !this.ruleMods.anyBallFirst) legal = this.rules.isTarget(w, this.current, cast.target.num);
      this.r.aim.show({ cue, cast, dx, dy, legal, lengthMul: this.aimMods.longGuide ? 2.2 : 1 });
    } else this.r.aim.hide();
  }

  updateCueVisual(dt) {
    const w = this.world;
    const cue = w.cue();
    const cv = this.r.cue;
    const st = this.state;
    if (!cue || !cue.onTable || st === 'intro' || st === 'spin' || st === 'over') {
      cv.setOpacity(0);
      return;
    }
    if (st === 'aim') {
      this.cueAnim.pull = lerp(this.cueAnim.pull, 0.02 + this.aim.power * 0.28, 1 - Math.exp(-dt * 18));
      cv.setOpacity(Math.min(1, (this.cueAnim.fade += dt * 4)));
    } else if (st === 'rolling') {
      this.cueAnim.pull = lerp(this.cueAnim.pull, -0.03, dt * 4);
      this.cueAnim.fade = Math.max(0, this.cueAnim.fade - dt * 1.8);
      cv.setOpacity(this.cueAnim.fade);
    } else if (st !== 'strike') {
      cv.setOpacity(Math.max(0, this.cueAnim.fade));
    }
    if (this.cueAnim.fade <= 0 && st !== 'aim' && st !== 'strike') return;
    const ang = st === 'rolling' && this.shotInfo ? this.shotInfo.angle : this.shotAngle();
    const bx = st === 'rolling' && this.shotInfo ? this.cueStrikePos?.x ?? cue.x : cue.x;
    const by = st === 'rolling' && this.shotInfo ? this.cueStrikePos?.y ?? cue.y : cue.y;
    if (st !== 'rolling') this.cueStrikePos = { x: cue.x, y: cue.y };
    cv.wobble = this.aimMods.wobble ? 1 : 0;
    cv.pose(bx, by, cue.z, cue.r, Math.cos(ang), Math.sin(ang), Math.max(-0.02, this.cueAnim.pull), this.aim.spinX, this.aim.spinY, 4 + Math.max(0, this.aim.spinY) * 0 + (this.aim.spinY < 0 ? 4 : 0));
  }

  updateRolling(dt) {
    const w = this.world;
    const scale = this.mutTimeScale * this.dramaScale * this.slowmo * (this.state === 'midAim' ? 0.06 : 1);
    const simDt = Math.min(dt, 1 / 20) * scale;
    this.acc += simDt;
    let steps = 0;
    while (this.acc >= STEP && steps < 24) {
      w.step(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps >= 24) this.acc = 0;
    this.lastSimDt = steps * STEP;
    this.rollTime += dt;
    this.processEvents();
    this.updateDrama(dt);
    // rolling sound
    let tot = 0;
    for (const b of w.balls) if (b.onTable && b.z < 0.002) tot += Math.hypot(b.vx, b.vy);
    this.audio.setRolling(tot * scale);
    this.replay.push(w.balls.map((b) => [b.id, b.x, b.y, b.z, b.onTable ? 1 : 0]));
    if (this.replay.length > 1800) this.replay.splice(0, this.replay.length - 1800);
    if (this.state === 'rolling' && (w.isSettled() || this.rollTime > 40)) {
      w.settle();
      this.audio.setRolling(0);
      this.dramaScale = 1;
      if (this.r.rig.mode !== 'top') this.r.setTopView();
      this.mutators.emit('shotEnd');
      this.processEvents();
      this.state = 'settled';
    }
  }

  processEvents() {
    const w = this.world;
    const evs = w.events;
    if (!evs.length) return;
    w.events = [];
    const rec = this.rec;
    const A = this.audio;
    const fx = this.r.fx;
    for (const e of evs) {
      if (e.t === 'collide') {
        const a = w.ball(e.a);
        const b = w.ball(e.b);
        if (!a || !b) continue;
        A.clack(e.speed);
        if (e.speed > 2.4) {
          fx.sparks(e.x, e.y, '#fff7e0', Math.min(18, e.speed * 3), e.speed * 0.25);
          if (e.speed > 4.5) {
            fx.shake(0.004 * e.speed);
            this.app.haptic(15);
          }
        }
        if (rec) {
          const cueA = a.num === 0;
          const cueB = b.num === 0;
          if (rec.firstContact == null && (cueA || cueB)) {
            const other = cueA ? b : a;
            if (other.num > 0) rec.firstContact = other.num;
            else if (other.num < 0 && other.countsAs) rec.firstContact = other.countsAs;
          }
          if (a.num > 0 && rec.firstHitBy[a.num] == null) rec.firstHitBy[a.num] = b.num;
          if (b.num > 0 && rec.firstHitBy[b.num] == null) rec.firstHitBy[b.num] = a.num;
        }
        this.mutators.emit('collide', a, b, e.speed);
      } else if (e.t === 'cushion' || e.t === 'jaw') {
        const b = w.ball(e.b);
        if (!b) continue;
        if (e.t === 'jaw') A.jawRattle(e.speed);
        else A.cushion(e.speed);
        if (rec && b.num > 0 && rec.firstHitBy[b.num] != null) rec.cushAfterHit[b.num] = (rec.cushAfterHit[b.num] || 0) + 1;
        if (rec && b.num === 0 && rec.firstContact == null) rec.cueCushionsBefore++;
        if (rec && e.t === 'jaw' && b.num > 0 && e.speed > 0.25) rec.nearMiss[b.num] = { x: e.x, y: e.y };
        this.mutators.emit('cushion', b, e.speed);
      } else if (e.t === 'pot') {
        const b = w.ball(e.b);
        if (!b) continue;
        const pk = w.pockets.find((p) => p.id === e.p) || { x: e.x, y: e.y };
        this.r.balls.startPocketAnim(b, pk);
        if (!pk.silent) A.pocket(Math.hypot(e.vx, e.vy));
        if (rec) {
          if (b.num === 0) rec.cuePotted = true;
          else if (b.num > 0) rec.potted.push(b.num);
          rec.potEvents.push({ num: b.num, pocket: pk, x: e.x, y: e.y });
          delete rec.nearMiss[b.num];
        }
        if (b.num > 0) this.onPotFX(b, pk);
        this.mutators.emit('pot', b, pk);
        this.hud.updateBalls(this);
      } else if (e.t === 'off') {
        const b = w.ball(e.b);
        if (!b) continue;
        this.r.balls.startOffTableAnim(b);
        A.thud(0.4);
        if (rec) {
          if (b.num === 0) rec.cueOff = true;
          else if (b.num > 0) rec.offTable.push(b.num);
        }
        this.hud.worldText(e.x, e.y, 'OFF THE TABLE!', 'bad');
      } else if (e.t === 'land') {
        A.thud(Math.min(0.5, e.speed * 0.15));
      } else if (e.t === 'obstacle') {
        this.mutators.emit('obstacle', w.ball(e.b), e.o, e.speed);
      }
    }
  }

  onPotFX(b, pk) {
    const fx = this.r.fx;
    const shooter = this.current;
    const g = this.rules.groups[shooter];
    const mine = this.rules.open ? b.num !== 8 : groupOf(b.num) === g || (b.num === 8 && this.rules.onEight(this.world, shooter));
    const color = mine ? '#7dffb0' : b.num === 8 ? '#ff4d6d' : '#ffd36b';
    fx.shockwave(pk.x, pk.y, color, 0.16, 0.45);
    fx.emit({ x: pk.x, y: pk.y, z: 0.02, color: [color, '#ffffff'], count: 26, speed: 0.9, life: 0.6, size: 0.02, sizeEnd: 0.004, gravity: 1, up: 1.4 });
    fx.glow(pk.x, pk.y, color, 0.22, 0.4, 0.02);
    if (mine) {
      this.app.haptic(20);
      this.audio.goodPot(this.stats[shooter].run);
    }
  }

  // slow motion + pocket cam when the deciding ball heads into a pocket
  updateDrama(dt) {
    const w = this.world;
    let critical = null;
    const p = this.current;
    if (!this.rules.open && this.rules.onEight(w, p)) critical = w.balls.find((b) => b.num === 8 && b.onTable);
    if (!critical) {
      this.dramaScale = lerp(this.dramaScale, 1, Math.min(1, dt * 6));
      if (this.r.rig.mode === 'focus') this.r.setTopView();
      return;
    }
    const b = critical;
    const sp = Math.hypot(b.vx, b.vy);
    let heading = null;
    if (sp > 0.12) {
      for (const pk of w.spec.pockets) {
        if (!pk.open) continue;
        const dx = pk.x - b.x;
        const dy = pk.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.4) continue;
        const along = (dx * b.vx + dy * b.vy) / sp;
        if (along <= 0) continue;
        const perp = Math.abs(dx * b.vy - dy * b.vx) / sp;
        const reach = (sp * sp) / (2 * 0.2) + 0.05;
        if (perp < pk.r * 0.9 && along < reach) heading = pk;
      }
    }
    if (heading) {
      this.dramaScale = lerp(this.dramaScale, 0.28, Math.min(1, dt * 8));
      if (this.r.rig.mode !== 'focus') {
        this.r.focusOn(heading.x * 0.85, heading.y * 0.85, 0.9, 0.75, 34);
        this.audio.heartbeat();
      }
    } else {
      this.dramaScale = lerp(this.dramaScale, 1, Math.min(1, dt * 4));
    }
  }

  // ---------------------------------------------------------------- result
  async resolveShot() {
    const w = this.world;
    const rec = this.rec;
    const p = this.current;
    const o = 1 - p;
    const groupsBefore = [...this.rules.groups];
    const res = this.rules.evaluate(w, rec, this.ruleMods);
    this.lastResult = res;
    const st = this.stats[p];
    const opp = this.cfg.opponent;
    const potsMine = rec.potted.filter((n) => n !== 8 && (this.rules.groups[p] ? groupOf(n) === this.rules.groups[p] : true));

    // respots
    for (const n of res.respot) this.respot(n);
    if (rec.cuePotted || rec.cueOff) this.prepareCueBall();

    // ---- style & trick shots
    const tricks = [];
    for (const n of rec.potted) {
      if (n === 8 && res.winner !== p) continue;
      const own = n === 8 || !this.rules.groups[p] || groupOf(n) === this.rules.groups[p];
      if (!own) continue;
      const hitBy = rec.firstHitBy[n];
      if ((rec.cushAfterHit[n] || 0) >= 1) tricks.push({ t: 'BANK SHOT!', pts: 60, k: 'bank' });
      if (hitBy != null && hitBy !== 0 && hitBy > 0) tricks.push({ t: 'COMBO!', pts: 50, k: 'combo' });
      const sp = rec.startPos[n];
      const pe = rec.potEvents.find((e) => e.num === n);
      if (sp && pe && Math.hypot(pe.x - sp.x, pe.y - sp.y) > 1.5) tricks.push({ t: 'LONG POT!', pts: 40, k: 'long' });
    }
    if (rec.cueCushionsBefore > 0 && potsMine.length && !res.foul) tricks.push({ t: 'KICK SHOT!', pts: 50, k: 'kick' });
    if (potsMine.length >= 2 && !res.foul) tricks.push({ t: potsMine.length >= 3 ? 'TRIPLE POT!!' : 'DOUBLE POT!', pts: potsMine.length >= 3 ? 150 : 80, k: 'multi' });
    if (!res.foul && potsMine.length && this.activeDefs?.some((d) => d.rarity === 'legendary' || d.rarity === 'mythic')) tricks.push({ t: 'CHAOS MASTER!', pts: 40, k: 'chaos' });
    if (!res.foul && !this.players[p].isAI) {
      const prog = this.app.progression;
      if (potsMine.length) {
        prog.questProgress('pot', potsMine.length);
        prog.data.stats.pots += potsMine.length;
        if (prog.data.stats.pots >= 100) prog.unlockAch('pot100');
        if (prog.data.stats.pots >= 1000) prog.unlockAch('pot1000');
        if (this.lastChaos) prog.questProgress('chaosPot', potsMine.length);
        if (potsMine.length >= 3) prog.unlockAch('multi3');
      }
      for (const t of tricks) {
        prog.questProgress('trick', 1);
        if (t.k === 'bank') {
          prog.questProgress('bank', 1);
          prog.unlockAch('bank');
        }
      }
    }
    // pot points
    if (!res.foul) {
      st.pots += potsMine.length;
      st.style += potsMine.length * 20;
      if (this.lastChaos) st.chaosPots += potsMine.length;
    }
    for (const t of tricks) {
      st.tricks++;
      st.style += t.pts;
      if (t.k === 'bank') st.bank++;
    }
    let delay = 0;
    tricks.slice(0, 3).forEach((t, i) => {
      setTimeout(() => !this.aborted && this.hud.trick(t.t, `+${t.pts}`), i * 380);
      delay = i * 0.38 + 0.4;
    });
    if (tricks.length) this.audio.chime();

    // near misses (positive frustration)
    if (!potsMine.length) {
      const nm = Object.entries(rec.nearMiss).find(([n]) => {
        const num = +n;
        return this.rules.groups[p] ? groupOf(num) === this.rules.groups[p] : num !== 8;
      });
      if (nm) this.hud.worldText(nm[1].x, nm[1].y, 'SO CLOSE!', 'close');
    }

    // ---- outcome messaging
    if (res.winner != null) {
      await this.wait(delay);
      await this.finish(res.winner, res);
      return false;
    }
    if (res.eightRespot) this.hud.toast(res.eightSaved ? '8-BALL SAVED BY THE MUTATOR!' : '8-BALL RESPOTTED', 'info');
    if (res.forgiven) this.hud.toast(`${res.forgiven} …FORGIVEN!`, 'info');
    if (res.assigned) {
      const g = this.rules.groups[p];
      const who = this.players[p].isAI ? this.players[p].name : this.cfg.mode === 'local' ? this.players[p].name : 'YOU';
      this.hud.banner(`${who} ${this.players[p].isAI || this.cfg.mode === 'local' ? 'IS' : 'ARE'} ${g.toUpperCase()}`, g === 'solids' ? 'Pot balls 1–7, then the 8' : 'Pot balls 9–15, then the 8', 'assign');
      this.audio.magic();
    }
    void groupsBefore;
    if (res.foul) {
      st.fouls++;
      st.run = 0;
      this.ballInHand = 'anywhere';
      this.hud.banner(`FOUL: ${res.reason}`, `${this.cfg.mode === 'local' ? this.players[o].name : this.players[o].isAI ? this.players[o].name : 'You'} ${this.players[o].isAI || this.cfg.mode === 'local' ? 'gets' : 'get'} ball in hand`, 'foul');
      this.audio.foul();
      if (opp && p === 1) setTimeout(() => !this.aborted && this.hud.say(1, randomLine(opp, 'foul')), 500);
      if (!this.players[p].isAI) this.app.progression.data.stats.fouls++;
    } else this.ballInHand = false;

    if (res.continueTurn) {
      st.run += potsMine.length || 1;
      st.maxRun = Math.max(st.maxRun, st.run);
      if (!this.players[p].isAI) {
        this.app.progression.questProgress('runMax', st.run);
        if (st.run >= 4) this.app.progression.unlockAch('run4');
      }
      if (opp && p === 1 && Math.random() < 0.5) this.hud.say(1, randomLine(opp, 'pot'));
      if (opp && p === 0 && Math.random() < 0.3) this.hud.say(1, randomLine(opp, 'oppPot'));
    } else if (!res.foul && opp) {
      if (p === 1 && Math.random() < 0.35) this.hud.say(1, randomLine(opp, 'miss'));
    }
    // comeback tracking
    const remain = (i) => (this.rules.groups[i] ? this.rules.remaining(w, this.rules.groups[i]).length : 7);
    this.maxBehind[0] = Math.max(this.maxBehind[0], remain(0) - remain(1));
    this.maxBehind[1] = Math.max(this.maxBehind[1], remain(1) - remain(0));
    this.hud.updateBalls(this);
    this.updateMusicIntensity();
    await this.wait(Math.max(0.5, delay) + (res.foul ? 0.6 : 0.2));
    return res.continueTurn;
  }

  updateMusicIntensity() {
    const w = this.world;
    let tension = 0.4;
    for (const i of [0, 1]) if (this.rules.onEight(w, i)) tension += 0.3;
    this.audio.music?.setIntensity(Math.min(1, tension + Math.min(0.2, this.round * 0.015)));
  }

  respot(num) {
    const w = this.world;
    const b = w.balls.find((x) => x.num === num);
    if (!b) return;
    const sp = w.findFreeSpot(FOOT_X, 0, b.r);
    b.x = sp.x;
    b.y = sp.y;
    b.z = 0;
    b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0;
    b.onTable = true;
    b.pocketed = false;
    b.offTable = false;
    this.r.balls.revive(b);
    this.r.fx.shockwave(b.x, b.y, '#8fd3ff', 0.15, 0.4);
  }

  // revive a potted ball (used by mutators)
  reviveBall(num, x, y) {
    const w = this.world;
    const b = w.balls.find((q) => q.num === num);
    if (!b || b.onTable) return null;
    const sp = w.findFreeSpot(x ?? FOOT_X, y ?? 0, b.r);
    Object.assign(b, { x: sp.x, y: sp.y, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, onTable: true, pocketed: false, offTable: false });
    this.r.balls.revive(b);
    this.hud.updateBalls(this);
    return b;
  }

  // pot a ball programmatically (mutators): goes through normal pot handling
  forcePot(b, pocket) {
    if (!b || !b.onTable) return;
    const pk = pocket || this.nearestPocket(b.x, b.y);
    this.world.pocketBall(b, pk);
  }
  nearestPocket(x, y) {
    let best = null;
    let bd = Infinity;
    for (const p of this.world.spec.pockets) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- rewind
  async playRewind() {
    this.state = 'rewind';
    this.audio.rewind();
    const r = this.r;
    r.fxU.uCRT.value = 1;
    r.fxU.uGlitch.value = 0.6;
    r.fxU.uSat.value = 0.5;
    this.hud.toast('⏪ REWINDING TIME…', 'mut');
    const frames = this.replay;
    const w = this.world;
    const total = 1.2;
    const t0 = this.time;
    await this.waitUntil(() => {
      const k = Math.min(1, (this.time - t0) / total);
      const idx = Math.max(0, Math.floor((frames.length - 1) * (1 - k)));
      const f = frames[idx];
      if (f) {
        for (const [id, x, y, z, on] of f) {
          const b = w.ball(id);
          if (!b) continue;
          b.x = x;
          b.y = y;
          b.z = z;
          if (on) {
            b.onTable = true;
            this.r.balls.revive(b);
          }
        }
      }
      return k >= 1;
    });
    this.restoreSnapshot(this.snapshot);
    r.fxU.uCRT.value = 0;
    r.fxU.uGlitch.value = 0;
    r.fxU.uSat.value = 1.08;
    this.hud.updateBalls(this);
  }

  restoreSnapshot(s) {
    const w = this.world;
    w.balls = s.balls.map((b) => b.clone());
    w.data = JSON.parse(JSON.stringify(s.data));
    w.time = s.time;
    w.shotTime = 0;
    w.shotActive = false;
    w.rng.s = s.rng.s;
    w.events = [];
    const fix = (cur, snap) =>
      snap.map((sc) => {
        const ex = cur.find((c) => c.id === sc.id);
        return ex ? Object.assign(ex, sc) : { ...sc };
      });
    w.circles = fix(w.circles, s.circles);
    w.walls = fix(w.walls, s.walls);
    w.extraPockets = fix(w.extraPockets, s.extraPockets);
    for (const b of w.balls) {
      if (b.onTable) this.r.balls.revive(b);
    }
    this.rules.breakShot = this.rec?.breakShot ?? this.rules.breakShot;
    this.r.fx.clearTrails();
    this.mutators.emit('rewind');
  }

  // ---------------------------------------------------------------- end
  async finish(winner, res) {
    this.over = true;
    this.winner = winner;
    this.state = 'over';
    this.audio.setRolling(0);
    const human = this.cfg.mode === 'ai' ? 0 : winner;
    const won = this.cfg.mode === 'local' || winner === 0;
    const opp = this.cfg.opponent;
    this.r.setCinematic(Math.PI * 0.35, 2.4, 1.2, undefined, 42);
    this.r.rig.smooth = 1.2;
    this.r.camMods.orbitSpeed = 0;
    if (won) {
      this.r.fx.confetti(0, 0, 160);
      this.r.fx.confetti(-0.6, 0.2, 80);
      this.r.fx.confetti(0.6, -0.2, 80);
      this.audio.fanfare(true);
      this.app.sdk.happytime();
    } else this.audio.fanfare(false);
    if (opp) setTimeout(() => !this.aborted && this.hud.say(1, randomLine(opp, winner === 1 ? 'win' : 'lose')), 400);
    const title = this.cfg.mode === 'local' ? `${this.players[winner].name.toUpperCase()} WINS!` : winner === 0 ? 'VICTORY!' : 'DEFEAT';
    this.hud.banner(title, res?.lossReason || (winner === 0 ? 'The table bows to you.' : ''), winner === 0 || this.cfg.mode === 'local' ? 'victory' : 'defeat', 3.2);
    void human;
    await this.wait(3.4);
    this.mutators.clear();
    this.r.rig.smooth = 3;
    this.app.onMatchEnd(this, { winner, res });
  }

  abort() {
    this.aborted = true;
    this.over = true;
    this.mutators.clear();
    this.app.input.endAim();
    this.audio.setRolling(0);
    this.tickWaiters();
  }

  // ---------------------------------------------------------------- input API
  setAimAngle(a) {
    if (this.state !== 'aim') return;
    if (this.aimMods.invert) a = Math.PI - a;
    this.aim.angle = a;
  }
  aimAtPoint(x, y) {
    const cue = this.world.cue();
    if (!cue) return;
    const dx = x - cue.x;
    const dy = y - cue.y;
    if (dx * dx + dy * dy < 0.0004) return;
    let a = Math.atan2(dy, dx);
    if (this.aimMods.invert) a = Math.atan2(dy, -dx);
    this.aim.angle = a;
  }
  canPlaceCue(x, y) {
    const cue = this.world.cue();
    if (!this.ballInHand) return false;
    if (this.ballInHand === 'kitchen' && x > HEAD_X) return false;
    return this.world.isFree(x, y, cue.r, cue.id);
  }
  placeCue(x, y) {
    const cue = this.world.cue();
    if (!this.ballInHand || this.state !== 'aim') return false;
    x = clamp(x, -HX + cue.r, this.ballInHand === 'kitchen' ? HEAD_X : HX - cue.r);
    y = clamp(y, -HY + cue.r, HY - cue.r);
    if (!this.world.isFree(x, y, cue.r, cue.id)) {
      const sp = this.world.findFreeSpot(x, y, cue.r, cue.id);
      if (this.ballInHand === 'kitchen' && sp.x > HEAD_X) return false;
      x = sp.x;
      y = sp.y;
    }
    cue.x = x;
    cue.y = y;
    return true;
  }
  tap(x, y) {
    if (this.state === 'rolling' || this.state === 'midAim') this.mutators.emit('tap', { x, y, by: this.current });
  }
}

export { angleDiff, SOLIDS, STRIPES, R, RARITY };
