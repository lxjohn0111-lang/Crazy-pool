// Rule-twisting mutators.
import { THREE, R, HX, HY, glow, physMat, sprite, at, groupColor } from './helpers.js';
import { groupOf, SOLIDS, STRIPES } from '../game/rules.js';
import { rackPositions, HEAD_X, FOOT_X } from '../physics/table.js';

export default [
  {
    id: 'switcheroo',
    name: 'Switcheroo',
    icon: '🔀',
    rarity: 'legendary',
    tags: ['rules'],
    desc: 'SOLIDS AND STRIPES SWAP OWNERS! Your balls are now theirs — and theirs are yours.',
    available: (m) => !m.rules.open,
    apply(c) {
      const m = c.match;
      if (!m.rules.swapGroups()) return;
      m.hud.updateBalls(m);
      m.hud.banner('SWITCHEROO!', `You are now ${m.rules.groups[0].toUpperCase()}`, 'assign', 2.4);
      c.audio.magic();
      c.fx.flash('#ffffff', 0.4);
      for (const b of c.objectBalls()) {
        c.fx.emit({ x: b.x, y: b.y, z: b.r, color: [groupColor(b.num), '#ffffff'], count: 12, speed: 0.6, life: 0.6, size: 0.014, up: 1.5 });
        c.fx.shockwave(b.x, b.y, groupColor(b.num), 0.08, 0.5);
      }
    },
  },
  {
    id: 'necromancer',
    name: 'Necromancer',
    icon: '🧟',
    rarity: 'epic',
    tags: ['rules'],
    desc: 'The dead rise! Each player’s most recently potted ball returns to the table.',
    available: (m) => !m.rules.open && m.rules.pottedOrder.some((n) => n !== 8),
    apply(c) {
      const m = c.match;
      const order = m.rules.pottedOrder;
      const revived = [];
      for (const g of ['solids', 'stripes']) {
        for (let i = order.length - 1; i >= 0; i--) {
          const n = order[i];
          if (groupOf(n) !== g) continue;
          const b = m.world.balls.find((x) => x.num === n);
          if (b && !b.onTable) {
            const sp = c.randomSpot(R, 0.15);
            const rb = m.reviveBall(n, sp.x, sp.y);
            if (rb) revived.push(rb);
            break;
          }
        }
      }
      c.audio.tone(110, 1.4, { type: 'sawtooth', vol: 0.1, slide: 55, filter: { freq: 700 }, rev: true });
      c.mood({ color: '#c8ffb0', intensity: 0.75 });
      for (const b of revived) {
        c.fx.emit({ x: b.x, y: b.y, z: 0.01, color: ['#7dff7a', '#3a1a5a'], count: 40, speed: 0.4, life: 1.2, size: 0.04, sizeEnd: 0.08, gravity: -0.4, additive: false, alpha: 0.6 });
        c.fx.shockwave(b.x, b.y, '#7dff7a', 0.15, 0.7);
        c.fx.text(b.x, b.y, 'RISEN!');
      }
    },
  },
  {
    id: 'double_down',
    name: 'Double Down',
    icon: '✌️',
    rarity: 'rare',
    tags: ['rules'],
    desc: 'Every ball you pot drags a second ball of the same group in with it!',
    apply(c) {
      let busy = false;
      c.on('pot', (b, pk) => {
        if (busy || b.num <= 0 || b.num === 8) return;
        const m = c.match;
        const g = groupOf(b.num);
        const mine = m.rules.groups[m.current];
        if (mine && mine !== g) return;
        const others = m.world.balls.filter((x) => x.onTable && x.num > 0 && x.num !== 8 && groupOf(x.num) === g);
        if (others.length < 2) return;
        const t = others[Math.floor(Math.random() * others.length)];
        busy = true;
        c.fx.lightning(pk.x, pk.y, 0.25, t.x, t.y, R, '#ffe27a', 12, 0.05, 0.4, 0.012);
        c.fx.text(t.x, t.y, 'DOUBLE DOWN!');
        c.audio.zap();
        setTimeout(() => {
          m.forcePot(t);
          busy = false;
        }, 280);
      });
    },
  },
  {
    id: 'shuffle',
    name: 'Shuffle',
    icon: '🃏',
    rarity: 'rare',
    tags: ['rules'],
    desc: 'Every object ball teleports to a brand new random spot. Fresh table!',
    apply(c) {
      const w = c.world;
      const list = c.objectBalls();
      for (const b of list) {
        c.fx.emit({ x: b.x, y: b.y, color: '#d58bff', count: 10, speed: 0.5, life: 0.4, size: 0.014 });
        b.x = 99;
        b.y = 99;
      }
      for (const b of list) {
        const sp = w.randomFreeSpot(b.r, 0.12, c.rng);
        b.x = sp.x;
        b.y = sp.y;
        c.fx.emit({ x: b.x, y: b.y, color: '#ffffff', count: 10, speed: 0.5, life: 0.4, size: 0.014 });
      }
      c.audio.magic();
      c.fx.flash('#d58bff', 0.25);
    },
  },
  {
    id: 're_rack',
    name: 'RE-RACK!',
    icon: '🔺',
    rarity: 'mythic',
    tags: ['rules'],
    desc: 'All remaining balls get racked up again in a fresh triangle. Groups stay the same. BREAK IT!',
    available: (m) => m.world.balls.filter((b) => b.onTable && b.num > 0).length >= 4,
    apply(c) {
      const m = c.match;
      const w = m.world;
      const list = c.objectBalls().sort((a, b) => (a.num === 8 ? -1 : b.num === 8 ? 1 : 0));
      const pos = rackPositions();
      const order = [4, 0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
      list.forEach((b, i) => {
        c.fx.emit({ x: b.x, y: b.y, color: groupColor(b.num), count: 10, speed: 0.5, life: 0.5, size: 0.014 });
        const p = pos[order[i]];
        b.x = p.x;
        b.y = p.y;
        b.vx = b.vy = b.wx = b.wy = b.wz = 0;
      });
      const cue = w.cue();
      const sp = w.findFreeSpot(HEAD_X - 0.05, 0, cue.r, cue.id);
      cue.x = sp.x;
      cue.y = sp.y;
      m.ballInHand = 'kitchen';
      c.fx.shockwave(FOOT_X, 0, '#ff3d6e', 0.6, 0.7);
      c.fx.flash('#ff3d6e', 0.35);
      c.audio.boom(0.6);
      m.hud.banner('RE-RACK!', 'Break them up again — ball in hand behind the line', 'assign', 2.2);
    },
  },
  {
    id: 'amnesty',
    name: 'Amnesty',
    icon: '🕊️',
    rarity: 'common',
    tags: ['rules'],
    desc: 'All fouls are forgiven this round. Go wild — scratches cost nothing!',
    apply(c) {
      c.rules({ noFouls: true });
    },
  },
  {
    id: 'lucky_eight',
    name: 'Lucky Eight',
    icon: '🍀',
    rarity: 'rare',
    tags: ['rules'],
    desc: 'Sinking the 8-ball early won’t lose the game this round — it just gets respotted.',
    apply(c) {
      c.rules({ eightSafe: true });
      const e = c.world.balls.find((b) => b.num === 8);
      const halo = c.add(sprite('#7dff7a', 0.15, 0.7));
      c.on('frame', () => {
        const b = c.world.balls.find((x) => x.num === 8);
        halo.visible = !!b?.onTable;
        if (b) halo.position.set(b.x, b.r + b.z, -b.y);
      });
      void e;
    },
  },
  {
    id: 'free_for_all',
    name: 'Free For All',
    icon: '🎉',
    rarity: 'rare',
    tags: ['rules'],
    desc: 'Hit ANY ball first without fouling, and potting any ball keeps your turn going.',
    apply(c) {
      c.rules({ anyBallFirst: true, potAnyContinues: true });
    },
  },
  {
    id: 'triple_chaos',
    name: 'TRIPLE CHAOS',
    icon: '☢️',
    rarity: 'mythic',
    tags: ['meta'],
    meta: 'triple',
    desc: 'Three extra mutators stack on top of each other. Pure, unfiltered mayhem.',
    apply() {},
  },
];

export { SOLIDS, STRIPES, THREE, HX, HY, glow, physMat, at };
