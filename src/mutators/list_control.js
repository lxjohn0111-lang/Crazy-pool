// Aiming / shot / interactive mutators.
import { THREE, R, HX, HY, glow, glowT, physMat, sprite, at, radialImpulse, pull, isCue } from './helpers.js';
import { powerToSpeed } from '../game/match.js';
import { groupOf } from '../game/rules.js';

function aiTurn(c) {
  return c.match.players[c.match.current].isAI;
}

export default [
  {
    id: 'blindfolded',
    name: 'Blindfolded',
    icon: '🙈',
    rarity: 'common',
    tags: ['control'],
    desc: 'No aiming guide this round. Trust your instincts!',
    apply(c) {
      c.aim({ hideGuide: true });
      c.post('uVignette', 0.7);
    },
  },
  {
    id: 'oracle',
    name: 'Oracle Vision',
    icon: '🔮',
    rarity: 'common',
    tags: ['control'],
    desc: 'See the future: the full predicted path of your shot is drawn on the table.',
    apply(c) {
      let t = 0;
      let lastKey = '';
      c.on('frame', (dt) => {
        const m = c.match;
        if (m.state !== 'aim' || !m.isHumanTurn) {
          if (lastKey) c.r.aim.showPaths(null);
          lastKey = '';
          return;
        }
        t += dt;
        const p = m.aim.power > 0.02 ? m.aim.power : 0.45;
        const key = `${m.aim.angle.toFixed(3)}_${p.toFixed(2)}_${m.aim.spinX.toFixed(2)}_${m.aim.spinY.toFixed(2)}_${m.world.cue().x.toFixed(3)}`;
        if (t < 0.12 || key === lastKey) return;
        t = 0;
        lastKey = key;
        const sim = m.world.clone();
        const cue = sim.cue();
        const sp = powerToSpeed(p, m.rules.breakShot) * (m.aimMods.powerMul || 1);
        sim.strike(cue, Math.cos(m.aim.angle), Math.sin(m.aim.angle), sp, m.aim.spinX * 0.5 * (m.aimMods.spinMul || 1), m.aim.spinY * 0.5 * (m.aimMods.spinMul || 1));
        const cuePath = [{ x: cue.x, y: cue.y }];
        let firstId = null;
        const objPath = [];
        for (let i = 0; i < 360; i++) {
          sim.step(1 / 120);
          for (const e of sim.events) {
            if (e.t === 'collide' && firstId == null && (e.a === cue.id || e.b === cue.id)) firstId = e.a === cue.id ? e.b : e.a;
          }
          sim.events.length = 0;
          if (i % 3 === 0) {
            if (cue.onTable) cuePath.push({ x: cue.x, y: cue.y });
            if (firstId != null) {
              const o = sim.ball(firstId);
              if (o && o.onTable) objPath.push({ x: o.x, y: o.y });
            }
          }
          if (sim.isSettled()) break;
        }
        c.r.aim.showPaths([cuePath, objPath]);
      });
      c.onDispose(() => c.r.aim.showPaths(null));
    },
  },
  {
    id: 'wild_power',
    name: 'Wild Power',
    icon: '🎲',
    rarity: 'common',
    tags: ['control'],
    desc: 'Your shot power is randomized between 45% and 155% of what you chose.',
    apply(c) {
      c.aim({ randomPower: true });
    },
  },
  {
    id: 'shot_clock',
    name: 'Shot Clock',
    icon: '⏰',
    rarity: 'common',
    tags: ['control'],
    desc: 'Only 6 seconds per shot! Hesitate and the cue fires on its own.',
    apply(c) {
      const el = c.dom('<div class="shot-clock"><span>6</span></div>');
      el.style.display = 'none';
      let t = 6;
      c.on('aimStart', () => (t = 6));
      c.on('frame', (dt) => {
        const m = c.match;
        const on = m.state === 'aim' && m.isHumanTurn;
        el.style.display = on ? '' : 'none';
        if (!on) return;
        const prev = Math.ceil(t);
        t -= dt;
        const now = Math.max(0, Math.ceil(t));
        el.firstChild.textContent = now;
        el.classList.toggle('urgent', t < 2.5);
        if (now !== prev) c.audio.tick(now);
        if (t <= 0) {
          if (m.aim.power < 0.25) m.aim.power = 0.55;
          c.audio.alarm();
          m.requestShoot();
        }
      });
    },
  },
  {
    id: 'mirror',
    name: 'Mirror Controls',
    icon: '🪞',
    rarity: 'common',
    tags: ['control'],
    desc: 'Your aim is mirrored left-to-right. Your brain will hate this.',
    apply(c) {
      c.aim({ invert: true });
      c.post('uHue', 0.6);
    },
  },
  {
    id: 'jelly_cue',
    name: 'Jelly Cue',
    icon: '🍬',
    rarity: 'common',
    tags: ['control'],
    desc: 'Your cue is made of jelly. It wobbles constantly — time your shot!',
    apply(c) {
      c.aim({ wobble: 0.04 });
      const cm = c.r.cue.mat;
      const saved = { color: cm.color.clone(), t: cm.transmission, tr: cm.transparent, op: cm.opacity, map: cm.map };
      cm.color.set('#7dff7a');
      cm.transmission = 0.6;
      cm.map = null;
      cm.needsUpdate = true;
      c.onDispose(() => {
        cm.color.copy(saved.color);
        cm.transmission = saved.t;
        cm.map = saved.map;
        cm.needsUpdate = true;
      });
    },
  },
  {
    id: 'full_send',
    name: 'Full Send',
    icon: '💯',
    rarity: 'common',
    tags: ['control'],
    desc: 'Every shot fires at 100% power. No finesse. Only SEND.',
    apply(c) {
      c.aim({ fixedPower: true });
      c.on('shot', () => {
        c.match.hud.toast('FULL SEND!', 'mut');
        c.fx.shake(0.015);
      });
      c.trail(0, { color: '#ff6a00', width: R * 1.6, length: 30 });
    },
  },
  {
    id: 'rocket_cue',
    name: 'Rocket Cue',
    icon: '🚀',
    rarity: 'epic',
    tags: [],
    desc: 'The cue ball has a rocket booster that keeps firing for a second after the shot.',
    apply(c) {
      c.force((w, b, h) => {
        if (b.num !== 0 || !w.shotActive || w.shotTime > 1.1) return;
        const s = Math.hypot(b.vx, b.vy);
        if (s < 0.05) return;
        b.vx += (b.vx / s) * 5 * h;
        b.vy += (b.vy / s) * 5 * h;
      });
      c.on('frame', () => {
        const w = c.world;
        const b = w.cue();
        if (!b?.onTable || !w.shotActive || w.shotTime > 1.1) return;
        const s = Math.hypot(b.vx, b.vy);
        if (s < 0.05) return;
        const dx = -b.vx / s;
        const dy = -b.vy / s;
        c.fx.emit({ x: b.x + dx * b.r, y: b.y + dy * b.r, z: b.r, dir: [dx, dy], spread: 0.25, color: ['#ffffff', '#ffd23f', '#ff6a00'], count: 6, speed: 1.2, life: 0.25, size: 0.025, sizeEnd: 0.004, gravity: 0, intensity: 2 });
        c.fx.smoke(b.x + dx * b.r * 2, b.y + dy * b.r * 2, '#777', 1, 0.06);
      });
      c.on('shot', () => c.audio.noise(1.1, { freq: 600, q: 0.5, vol: 0.4, attack: 0.02 }));
    },
  },
  {
    id: 'rc_cue',
    name: 'Remote Control',
    icon: '🎮',
    rarity: 'legendary',
    tags: ['control'],
    desc: 'After you shoot, STEER the cue ball for 4 seconds — it chases your pointer!',
    apply(c) {
      c.force((w, b, h) => {
        if (b.num !== 0 || !w.data.rc || !w.shotActive || w.shotTime > 4) return;
        const dx = w.data.rc.x - b.x;
        const dy = w.data.rc.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.02) return;
        b.vx += (dx / d) * 3.6 * h;
        b.vy += (dy / d) * 3.6 * h;
      });
      const ant = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.07), physMat({ color: '#222', metalness: 1, roughness: 0.3 }));
      pole.position.y = 0.035;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), glow('#ff3a3a', 4));
      tip.position.y = 0.072;
      ant.add(pole, tip);
      c.add(ant);
      const target = c.add(at(sprite('#ff3a3a', 0.08, 0.9), 0, 0, 0.01));
      const el = c.dom('<div class="rc-hint">🎮 STEER! Move your pointer</div>');
      el.style.display = 'none';
      c.on('shot', () => delete c.match.world.data.rc);
      c.on('frame', () => {
        const m = c.match;
        const w = m.world;
        const b = w.cue();
        ant.visible = !!b?.onTable;
        if (b) ant.position.set(b.x, b.r * 2 + b.z, -b.y);
        const active = m.state === 'rolling' && w.shotTime < 4 && b?.onTable;
        el.style.display = active && m.isHumanTurn ? '' : 'none';
        target.visible = !!active;
        if (!active) return;
        let p;
        if (m.isHumanTurn) p = m.app.input.pointer;
        else {
          // AI steers toward its nearest target ball
          const tg = m.rules.targets(w, m.current);
          let best = null;
          let bd = 9;
          for (const n of tg) {
            const o = w.balls.find((x) => x.num === n && x.onTable);
            if (!o) continue;
            const d = Math.hypot(o.x - b.x, o.y - b.y);
            if (d < bd) {
              bd = d;
              best = o;
            }
          }
          p = best ? { x: best.x, y: best.y } : null;
        }
        if (p) {
          w.data.rc = { x: p.x, y: p.y };
          target.position.set(p.x, 0.01, -p.y);
        }
        if (Math.random() < 0.3) c.audio.tone(120, 0.05, { type: 'sawtooth', vol: 0.03, filter: { freq: 600 } });
      });
    },
  },
  {
    id: 'air_brake',
    name: 'Emergency Brake',
    icon: '🛑',
    rarity: 'rare',
    tags: ['control'],
    desc: 'TAP during your shot to slam the brakes — the cue ball stops instantly. Once per shot.',
    apply(c) {
      let used = false;
      const el = c.dom('<div class="tap-hint">TAP TO BRAKE! 🛑</div>');
      el.style.display = 'none';
      const brake = () => {
        const w = c.match.world;
        const b = w.cue();
        if (used || !b?.onTable) return;
        used = true;
        c.fx.emit({ x: b.x, y: b.y, color: ['#ffffff', '#aaaaaa'], count: 20, speed: 0.6, life: 0.4, size: 0.02, additive: false, alpha: 0.6 });
        c.audio.scratch();
        b.vx = b.vy = b.wx = b.wy = b.wz = 0;
        c.match.hud.worldText(b.x, b.y, 'SCREEEECH!', 'comic');
      };
      c.on('shot', () => (used = false));
      c.on('tap', (p) => {
        if (!c.match.players[p.by].isAI) brake();
      });
      c.on('frame', () => {
        const m = c.match;
        el.style.display = m.state === 'rolling' && !used && m.isHumanTurn ? '' : 'none';
        if (m.state === 'rolling' && aiTurn(c) && !used) {
          const b = m.world.cue();
          if (!b?.onTable) return;
          for (const pk of m.world.spec.pockets) {
            const dx = pk.x - b.x;
            const dy = pk.y - b.y;
            const d = Math.hypot(dx, dy);
            const s = Math.hypot(b.vx, b.vy);
            if (d < 0.25 && s > 0.1 && (dx * b.vx + dy * b.vy) / (d * s) > 0.85) brake();
          }
        }
      });
    },
  },
  {
    id: 'double_tap',
    name: 'Double Tap',
    icon: '👆',
    rarity: 'epic',
    tags: ['control', 'time'],
    desc: 'When the cue ball slows down, time freezes — aim and TAP to shoot it AGAIN!',
    apply(c) {
      const st = { used: false, t: 0 };
      const fire = () => {
        const m = c.match;
        if (m.state !== 'midAim') return;
        const w = m.world;
        const cue = w.cue();
        w.strike(cue, Math.cos(m.aim.angle), Math.sin(m.aim.angle), 4.2, 0, 0);
        m.state = 'rolling';
        c.r.aim.hide();
        c.audio.cueHit(0.7);
        c.fx.shockwave(cue.x, cue.y, '#7df9ff', 0.2, 0.3);
        c.r.fxU.uSat.value = 1.08;
      };
      c.on('shot', () => {
        st.used = false;
        st.t = 0;
      });
      c.on('tap', () => c.match.isHumanTurn && fire());
      c.on('frame', (dt) => {
        const m = c.match;
        const w = m.world;
        if (m.state === 'rolling' && !st.used && w.shotTime > 0.4) {
          const cue = w.cue();
          const s = Math.hypot(cue.vx, cue.vy);
          if (cue.onTable && s < 0.8) {
            st.used = true;
            st.t = 0;
            m.state = 'midAim';
            c.r.fxU.uSat.value = 0.3;
            c.audio.whoosh(false);
            m.hud.toast(m.isHumanTurn ? 'DOUBLE TAP! Aim & tap to fire!' : 'DOUBLE TAP!', 'mut');
          }
        }
        if (m.state === 'midAim') {
          st.t += dt;
          const cue = w.cue();
          const dx = Math.cos(m.aim.angle);
          const dy = Math.sin(m.aim.angle);
          const cast = w.castBall(cue, dx, dy);
          c.r.aim.show({ cue, cast, dx, dy, legal: true });
          if (!m.isHumanTurn && st.t > 0.7) {
            const tg = m.rules.targets(w, m.current);
            const o = w.balls.find((x) => tg.includes(x.num) && x.onTable);
            if (o) m.aim.angle = Math.atan2(o.y - cue.y, o.x - cue.x);
            fire();
          }
          if (st.t > 3.5) fire();
        }
      });
      c.onDispose(() => (c.r.fxU.uSat.value = 1.08));
    },
  },
  {
    id: 'force_push',
    name: 'Force Push',
    icon: '🖐️',
    rarity: 'rare',
    tags: ['control'],
    desc: 'TAP anywhere during your shot to unleash a shockwave of force. Once per shot.',
    apply(c) {
      let used = false;
      const el = c.dom('<div class="tap-hint">TAP TO FORCE PUSH! 🖐️</div>');
      el.style.display = 'none';
      const push = (x, y) => {
        if (used) return;
        used = true;
        radialImpulse(c.match.world, x, y, 0.4, 1.9, { up: 0.3 });
        c.fx.shockwave(x, y, '#7df9ff', 0.4, 0.5);
        c.fx.shockwave(x, y, '#ffffff', 0.25, 0.35);
        c.fx.flash('#bff6ff', 0.15);
        c.audio.boom(0.4);
        c.r.chroma = 1;
      };
      c.on('shot', () => (used = false));
      c.on('tap', (p) => !c.match.players[p.by].isAI && push(p.x, p.y));
      c.on('frame', () => {
        const m = c.match;
        el.style.display = m.state === 'rolling' && !used && m.isHumanTurn ? '' : 'none';
        if (m.state === 'rolling' && aiTurn(c) && !used && m.world.shotTime > 1.2) {
          const tg = m.rules.targets(m.world, m.current);
          const o = m.world.balls.find((x) => tg.includes(x.num) && x.onTable);
          if (o) {
            const pk = m.nearestPocket(o.x, o.y);
            push(o.x - (pk.x - o.x) * 0.3, o.y - (pk.y - o.y) * 0.3);
          } else used = true;
        }
      });
    },
  },
  {
    id: 'tractor_tap',
    name: 'Gravity Gun',
    icon: '🌀',
    rarity: 'rare',
    tags: ['control'],
    desc: 'TAP during your shot to create a gravity well that sucks nearby balls toward it.',
    apply(c) {
      let used = false;
      const el = c.dom('<div class="tap-hint">TAP FOR GRAVITY WELL! 🌀</div>');
      el.style.display = 'none';
      const go = (x, y) => {
        if (used) return;
        used = true;
        c.match.world.data.gwell = { x, y, until: c.match.world.time + 1.2 };
        c.fx.shockwave(x, y, '#b388ff', 0.4, 1);
        c.audio.tone(200, 1, { type: 'sawtooth', vol: 0.08, slide: 60, filter: { freq: 800 } });
      };
      c.force((w, b, h) => {
        const g = w.data.gwell;
        if (!g || w.time > g.until) return;
        pull(b, g.x, g.y, 0.05, h, { range: 0.5, soft: 0.004 });
      });
      c.on('shot', () => {
        used = false;
        delete c.match.world.data.gwell;
      });
      c.on('tap', (p) => !c.match.players[p.by].isAI && go(p.x, p.y));
      c.on('frame', (dt) => {
        const m = c.match;
        el.style.display = m.state === 'rolling' && !used && m.isHumanTurn ? '' : 'none';
        const g = m.world.data.gwell;
        if (g && m.world.time < g.until && Math.random() < dt * 60) {
          const a = Math.random() * 6.28;
          c.fx.emit({ x: g.x + Math.cos(a) * 0.3, y: g.y + Math.sin(a) * 0.3, z: 0.01, dir: [-Math.cos(a), -Math.sin(a)], spread: 0, color: '#b388ff', count: 1, speed: 0.8, life: 0.35, size: 0.012, gravity: 0, drag: 0 });
        }
        if (m.state === 'rolling' && aiTurn(c) && !used && m.world.shotTime > 1) used = true;
      });
    },
  },
  {
    id: 'time_freeze',
    name: 'Time Stop',
    icon: '⏸️',
    rarity: 'epic',
    tags: ['control', 'post'],
    desc: 'TAP during your shot to FREEZE every object ball for 1.5s while the cue ball keeps moving.',
    apply(c) {
      let used = false;
      const el = c.dom('<div class="tap-hint">TAP TO STOP TIME! ⏸️</div>');
      el.style.display = 'none';
      const freeze = () => {
        if (used) return;
        used = true;
        const w = c.match.world;
        const vel = {};
        for (const b of w.balls) {
          if (b.num === 0 || !b.onTable || b.frozen) continue;
          vel[b.id] = [b.vx, b.vy, b.wx, b.wy, b.wz];
          b.frozen = true;
          b.vx = b.vy = 0;
        }
        w.data.tf = { until: w.time + 1.5, vel };
        c.r.fxU.uInvert.value = 1;
        c.audio.tone(80, 1.2, { type: 'sawtooth', vol: 0.12, slide: 40, filter: { freq: 600 } });
        c.fx.shockwave(w.cue().x, w.cue().y, '#ffffff', 1.5, 0.8);
        setTimeout(() => (c.r.fxU.uInvert.value = 0), 120);
        c.r.fxU.uSat.value = 0.15;
      };
      c.hook('step', (w) => {
        const tf = w.data.tf;
        if (!tf || w.time < tf.until) return;
        for (const [id, v] of Object.entries(tf.vel)) {
          const b = w.ball(+id);
          if (!b) continue;
          b.frozen = false;
          [b.vx, b.vy, b.wx, b.wy, b.wz] = v;
        }
        delete w.data.tf;
        if (!w.isSim) {
          c.r.fxU.uSat.value = 1.08;
          c.audio.whoosh(true);
        }
      });
      c.on('shot', () => (used = false));
      c.on('tap', (p) => !c.match.players[p.by].isAI && freeze());
      c.on('frame', () => {
        const m = c.match;
        el.style.display = m.state === 'rolling' && !used && m.isHumanTurn ? '' : 'none';
        if (m.state === 'rolling' && aiTurn(c) && !used && m.world.shotTime > 0.35) freeze();
      });
      c.onDispose(() => {
        const w = c.match.world;
        if (w.data.tf) {
          for (const id of Object.keys(w.data.tf.vel)) {
            const b = w.ball(+id);
            if (b) b.frozen = false;
          }
          delete w.data.tf;
        }
        c.r.fxU.uSat.value = 1.08;
      });
    },
  },
  {
    id: 'jump_shot',
    name: 'Jump Shot',
    icon: '🦘',
    rarity: 'rare',
    tags: ['control'],
    desc: 'Every shot launches the cue ball into the air — leap right over blocking balls!',
    apply(c) {
      c.aim({ jump: 0.22 });
      c.on('shot', () => {
        const b = c.world.cue();
        c.fx.smoke(b.x, b.y, '#bbbbbb', 10, 0.08);
        c.audio.boing();
      });
    },
  },
  {
    id: 'time_machine',
    name: 'Time Machine',
    icon: '⏪',
    rarity: 'legendary',
    tags: ['control'],
    desc: "Don't like how your shot turned out? REWIND time and take it again (once per turn).",
    apply(c) {
      c.aim({ rewind: true });
    },
  },
  {
    id: 'body_swap',
    name: 'Body Swap',
    icon: '🔄',
    rarity: 'rare',
    tags: [],
    desc: 'When the cue ball hits its first ball, they instantly swap places!',
    apply(c) {
      c.hook('strike', (w) => (w.data.swapped = false));
      c.hook('collide', (w, a, b) => {
        if (w.data.swapped) return;
        const cue = a.num === 0 ? a : b.num === 0 ? b : null;
        if (!cue) return;
        const o = cue === a ? b : a;
        if (o.num <= 0) return;
        w.data.swapped = true;
        const ox = o.x;
        const oy = o.y;
        o.x = cue.x;
        o.y = cue.y;
        cue.x = ox;
        cue.y = oy;
        if (!w.isSim) {
          c.fx.emit({ x: cue.x, y: cue.y, color: '#ff4fd8', count: 20, speed: 0.6, life: 0.4, size: 0.015 });
          c.fx.emit({ x: o.x, y: o.y, color: '#2ee6ff', count: 20, speed: 0.6, life: 0.4, size: 0.015 });
          c.audio.tone(1200, 0.2, { type: 'sine', vol: 0.12, slide: 300 });
        }
      });
    },
  },
];

export { groupOf, HX, HY, isCue };
