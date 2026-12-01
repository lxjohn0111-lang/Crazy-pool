// Debug/test harness (only loaded with ?debug). Not part of the normal game flow.
import { Match } from './game/match.js';
import { MUTATORS } from './mutators/index.js';
import { HEAD_X, FOOT_X } from './physics/table.js';

export async function testMutators(app, opts = {}) {
  const ids = opts.ids || MUTATORS.slice(opts.from ?? 0, opts.to ?? 999).map((m) => m.id);
  const results = [];
  const errors = [];
  const origErr = console.error;
  console.error = (...a) => {
    errors.push(a.map(String).join(' '));
    origErr(...a);
  };
  const onErr = (e) => errors.push(String(e.message || e));
  window.addEventListener('error', onErr);
  app.paused = true;
  if (app.match) app.match.abort();
  for (const id of ids) {
    const def = MUTATORS.find((m) => m.id === id);
    errors.length = 0;
    const t0 = performance.now();
    let m;
    let info = '';
    try {
      m = new Match(app, { mode: 'ai', opponent: null, players: [app.playerProfile(), { ...app.playerProfile(), isAI: true, name: 'Bot' }] });
      m.setup();
      app.match = m;
      app.input.match = m;
      // simulate some potted balls for rules mutators
      if (opts.groups) {
        m.rules.groups = ['solids', 'stripes'];
        m.rules.breakShot = false;
        m.rules.pottedOrder = [3, 11];
        for (const n of [3, 11]) {
          const b = m.world.balls.find((x) => x.num === n);
          b.onTable = false;
          b.pocketed = true;
        }
      }
      m.mutators.apply([def]);
      m.state = 'aim';
      m.current = 0;
      m.mutators.emit('visitStart', 0);
      m.mutators.emit('aimStart', 0);
      for (let i = 0; i < 6; i++) {
        m.update(1 / 60);
        if (i % 3 === 0) app.renderer.render(1 / 60);
      }
      const cue = m.world.cue();
      cue.x = HEAD_X;
      cue.y = 0.02;
      m.aim.angle = Math.atan2(0 - cue.y, FOOT_X - cue.x);
      m.aim.power = opts.power ?? 0.85;
      m.ballInHand = false;
      m.requestShoot();
      let frames = 0;
      while (frames < 1500 && m.state !== 'settled') {
        m.update(1 / 60);
        if (m.state === 'midAim') m.tap(0, 0);
        if (frames === 30 || frames === 200) app.renderer.render(1 / 60);
        frames++;
      }
      const res = m.rules.evaluate(m.world, m.rec, m.ruleMods);
      info = `frames=${frames} pots=${m.rec.potted.join('/')} foul=${res.foul ? res.reason : '-'} state=${m.state}`;
      m.mutators.clear();
      for (let i = 0; i < 3; i++) m.update(1 / 60);
      app.renderer.render(1 / 60);
    } catch (e) {
      errors.push('THROW ' + (e.stack || e.message));
    }
    const ms = Math.round(performance.now() - t0);
    // leaks: remaining mutator objects
    const leftovers = app.renderer.mutatorGroup.children.length;
    results.push({ id, ok: errors.length === 0 && leftovers === 0, ms, info, leftovers, errors: errors.slice(0, 3) });
    app.renderer.fx.clearAll();
    app.renderer.resetPost();
    await new Promise((r) => setTimeout(r, 0));
  }
  console.error = origErr;
  window.removeEventListener('error', onErr);
  return results;
}

export function enableAutoplay(app) {
  app.autoplay = true;
}

// ---------------------------------------------------------------- video director
// Deterministic, scripted scenes for promo videos. Driven frame-by-frame by an external
// recorder (fake clock + screenshots), so the result is perfectly smooth regardless of speed.
import { OPPONENTS } from './meta/opponents.js';
import { HX, HY, R } from './physics/table.js';

const def = (id) => MUTATORS.find((m) => m.id === id);

export class Director {
  constructor(app) {
    this.app = app;
    app.manualLoop = true;
    app.renderer.quality.auto = false;
    app.progression.data.tutorial.done = true;
    app.progression.data.settings.haptics = false;
    this.frame = 0;
    this.script = null;
  }

  newMatch({ seed = 1, opp = 7, round = 3, muts = [], groups = false }) {
    const app = this.app;
    if (app.match) app.match.abort();
    app.menus.closeAll();
    app.renderer.fx.clearAll();
    const o = OPPONENTS[opp];
    const m = new Match(app, { mode: 'ai', opponent: o, seed, players: [{ ...app.playerProfile(), isAI: false, name: 'You' }, { name: o.name, avatar: o.avatar, color: o.color, isAI: true }] });
    m.setup();
    app.match = m;
    app.input.match = m;
    app.hud.setupMatch(m);
    m.round = round;
    app.hud.setRound(round);
    m.current = 0;
    app.hud.setTurn(0);
    m.ballInHand = false;
    if (groups) {
      m.rules.groups = ['solids', 'stripes'];
      m.rules.breakShot = false;
    }
    app.renderer.resetPost();
    app.renderer.camMods.orbitSpeed = 0;
    app.renderer.rig.smooth = 3;
    app.renderer.setTopView(true);
    if (muts.length) this.applyMuts(muts);
    m.state = 'aim';
    m.cueAnim.fade = 1;
    m.aim.power = 0;
    return m;
  }

  applyMuts(ids) {
    const m = this.app.match;
    const defs = ids.map(def);
    m.mutators.apply(defs);
    m.activeDefs = defs;
    this.app.hud.setMutators(defs, 0);
  }

  place(num, x, y) {
    const b = this.app.match.world.balls.find((q) => q.num === num);
    Object.assign(b, { x, y, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, onTable: true, pocketed: false });
    return b;
  }
  remove(nums) {
    for (const b of this.app.match.world.balls) if (nums.includes(b.num)) Object.assign(b, { onTable: false, pocketed: true });
  }
  aimAt(x, y) {
    const m = this.app.match;
    const c = m.world.cue();
    m.aim.angle = Math.atan2(y - c.y, x - c.x);
  }

  // standard break from the head string straight at the apex
  breakSetup(cy = 0.06) {
    const m = this.app.match;
    const c = m.world.cue();
    c.x = -HX + 2 * HX * 0.25 - 0.08;
    c.y = cy;
    const apex = m.world.balls.filter((b) => b.num > 0).sort((a, b) => a.x - b.x)[0];
    this.aimAt(apex.x, apex.y + (Math.random() - 0.5) * 0.004);
  }

  // pull the cue back over `pull` frames then fire
  shootPlan(at, power, spinY = 0) {
    return { at, power, spinY, pull: 12 };
  }

  scene(name) {
    const app = this.app;
    this.frame = 0;
    this.resolved = false;
    this.name = name;
    const S = {
      dynamite: () => {
        this.newMatch({ seed: 11, opp: 9, round: 2, muts: ['dynamite_cue', 'chain_reaction'] });
        this.breakSetup(0.05);
        return { frames: 75, shot: this.shootPlan(12, 1) };
      },
      spin: () => {
        this.newMatch({ seed: 3, opp: 7, round: 4 });
        app.match.state = 'spin';
        app.match.cueAnim.fade = 0;
        app.hud.setRound(4);
        app.spinner.spin([def('black_hole'), def('meteor_shower')], { round: 4, chaos: true });
        return { frames: 90 };
      },
      blackhole: () => {
        // find a seed that drops the black hole between the cue ball and the rack
        let m;
        for (let seed = 1; seed < 300; seed++) {
          m = this.newMatch({ seed, opp: 7, round: 4, muts: ['black_hole'] });
          const bh = m.world.extraPockets[0];
          if (bh && bh.x > 0.0 && bh.x < 0.35 && Math.abs(bh.y) > 0.12 && Math.abs(bh.y) < 0.3) break;
        }
        this.breakSetup(-0.04);
        return { frames: 90, shot: this.shootPlan(10, 0.92) };
      },
      meteor: () => {
        this.newMatch({ seed: 5, opp: 8, round: 5, muts: ['meteor_shower'] });
        this.breakSetup(0.08);
        return { frames: 84, shot: this.shootPlan(8, 0.85) };
      },
      lightcycles: () => {
        const m = this.newMatch({ seed: 21, opp: 10, round: 6, muts: ['light_cycles'], groups: true });
        const rng = m.rng;
        for (const b of m.world.balls) {
          if (b.num <= 0) continue;
          b.x = 99;
        }
        for (const b of m.world.balls) {
          if (b.num <= 0) continue;
          const sp = m.world.randomFreeSpot(R, 0.15, rng);
          b.x = sp.x;
          b.y = sp.y;
        }
        const c = this.place(0, -0.85, -0.4);
        void c;
        this.aimAt(0.6, 0.45);
        return { frames: 75, shot: this.shootPlan(8, 0.95) };
      },
      disco: () => {
        const m = this.newMatch({ seed: 8, opp: 3, round: 7, muts: ['disco'], groups: true });
        this.remove([1, 2, 5, 9, 10, 13]);
        // a clean cut into the top-right corner
        const pk = m.world.spec.pockets[3];
        const ob = this.place(3, pk.x - 0.42, pk.y - 0.3);
        const dx = pk.x - ob.x;
        const dy = pk.y - ob.y;
        const d = Math.hypot(dx, dy);
        const gx = ob.x - (dx / d) * 2 * R;
        const gy = ob.y - (dy / d) * 2 * R;
        this.place(0, gx - 0.55, gy - 0.12);
        this.aimAt(gx, gy);
        return { frames: 66, shot: this.shootPlan(8, 0.6) };
      },
      victory: () => {
        const m = this.newMatch({ seed: 2, opp: 11, round: 9, muts: ['heavy_metal'], groups: true });
        this.remove([1, 2, 3, 4, 5, 6, 7, 9, 11, 14]);
        const pk = m.world.spec.pockets[1]; // bottom-right corner
        const e = this.place(8, pk.x - 0.48, pk.y + 0.3);
        const dx = pk.x - e.x;
        const dy = pk.y - e.y;
        const d = Math.hypot(dx, dy);
        this.place(0, e.x - (dx / d) * 0.6, e.y - (dy / d) * 0.6);
        this.aimAt(e.x, e.y);
        app.hud.updateBalls(m);
        return { frames: 120, shot: this.shootPlan(8, 0.5, -0.55), resolve: true };
      },
    };
    this.script = S[name]();
    return this.script.frames;
  }

  step(dt = 1 / 30, render = true) {
    const app = this.app;
    const m = app.match;
    const sh = this.script.shot;
    if (sh && m) {
      const f = this.frame;
      if (f < sh.at) {
        app.hud.showControls(true, false, 'mouse');
        const k = Math.min(1, f / sh.at);
        m.aim.power = sh.power * (k * k * (3 - 2 * k));
        m.aim.spinY = sh.spinY;
        app.hud.setPower(m.aim.power);
      } else if (f === sh.at) {
        m.aim.power = sh.power;
        m.requestShoot();
      }
      if (this.script.resolve && m.state === 'settled' && !this.resolved) {
        this.resolved = true;
        m.resolveShot();
      }
    }
    app.stepFrame(dt, render);
    this.frame++;
  }
}
