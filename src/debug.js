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
