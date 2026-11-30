// Physics-bending mutators.
import { THREE, R, HX, HY, glow, glowT, physMat, sprite, disc, ring, at, radialImpulse, pull, isObj, isCue, MATS, tinted, starsTex, skySphere, plane } from './helpers.js';
import { makeCanvasTexture, makeCausticsTexture } from '../render/textures.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export default [
  {
    id: 'ice_rink',
    name: 'Ice Rink',
    icon: '⛸️',
    rarity: 'common',
    tags: ['felt', 'mood'],
    desc: 'The felt freezes over. Almost zero friction — balls glide forever.',
    apply(c) {
      c.param('roll', 0.0025);
      c.param('slide', 0.05);
      c.param('drag', 0.06);
      c.param('maxShotTime', 11);
      const m = c.feltColor('#a8dcff');
      m.roughness = 0.18;
      m.clearcoat = 1;
      m.clearcoatRoughness = 0.15;
      m.sheen = 0;
      c.mood({ color: '#d6efff', intensity: 1.05, env: 1.4 });
      c.on('frame', (dt) => {
        if (Math.random() < dt * 14) c.fx.emit({ x: rnd(-HX, HX), y: rnd(-HY, HY), z: 0.01, color: '#e8f8ff', count: 1, speed: 0.03, life: 2.5, size: 0.08, sizeEnd: 0.2, gravity: -0.01, additive: false, alpha: 0.18 });
      });
      c.on('collide', (a, b, s) => s > 1 && c.fx.emit({ x: a.x, y: a.y, color: ['#ffffff', '#bfe8ff'], count: 14, speed: s * 0.3, life: 0.5, size: 0.012, gravity: 4, bounce: true }));
    },
  },
  {
    id: 'molasses',
    name: 'Honey Trap',
    icon: '🍯',
    rarity: 'common',
    tags: ['felt'],
    desc: 'The table is drenched in honey. Super sticky — hit it HARD (power boosted).',
    apply(c) {
      c.param('roll', 0.09);
      c.param('slide', 0.45);
      c.aim({ powerMul: 1.9 });
      const m = c.feltColor('#c27a08');
      m.roughness = 0.3;
      m.clearcoat = 1;
      m.clearcoatRoughness = 0.1;
      m.sheen = 0;
      for (const b of c.world.balls) c.trail(b.id, { color: '#ffb300', width: R * 1.4, additive: false, alpha: 0.55, length: 60, h: 0.0012 });
    },
  },
  {
    id: 'flubber',
    name: 'Flubber Cushions',
    icon: '🟣',
    rarity: 'rare',
    tags: ['table'],
    desc: 'Cushions GAIN energy. Every bounce makes balls faster!',
    apply(c) {
      c.param('cushionBoost', 1.42);
      c.param('maxSpeed', 9);
      c.param('maxShotTime', 10);
      c.cushionMaterial((m) => {
        m.color.set('#ff4fd8').multiplyScalar(1.4);
        m.emissive.set('#ff2bd6');
        m.emissiveIntensity = 0.35;
      });
      c.on('cushion', (b, s) => {
        if (s < 0.4) return;
        c.audio.boing();
        c.fx.shockwave(b.x, b.y, '#ff4fd8', 0.12, 0.35);
        c.fx.emit({ x: b.x, y: b.y, color: '#ff8af0', count: 8, speed: 0.6, life: 0.4, size: 0.015 });
      });
    },
  },
  {
    id: 'velcro_rails',
    name: 'Velcro Rails',
    icon: '🧲',
    rarity: 'common',
    tags: ['table'],
    desc: 'Cushions are fuzzy velcro. Balls barely bounce off them.',
    apply(c) {
      c.param('cushionE', 0.2);
      c.param('cushionFric', 0.5);
      c.cushionMaterial((m) => {
        m.color.set('#ff9a2e');
        m.emissive.set('#000000');
      });
      c.on('cushion', (b, s) => s > 0.6 && c.fx.emit({ x: b.x, y: b.y, color: '#ffb35a', count: 6, speed: 0.3, life: 0.6, size: 0.01, additive: false }));
    },
  },
  {
    id: 'bowling_ball',
    name: 'Bowling Ball',
    icon: '🎳',
    rarity: 'common',
    tags: ['size'],
    desc: 'Your cue ball is a 16-pound bowling ball. STRIKE!',
    apply(c) {
      const cue = c.world.cue();
      cue.r = R * 1.3;
      cue.m = 4;
      c.onDispose(() => {
        const b = c.match.world.cue();
        b.r = R;
        b.m = 1;
      });
      const tex = makeCanvasTexture(512, 256, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, w, h);
        grd.addColorStop(0, '#1a0b3d');
        grd.addColorStop(0.5, '#4a1aa6');
        grd.addColorStop(1, '#0b0520');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 30; i++) {
          g.strokeStyle = `rgba(${150 + Math.random() * 100},${60 + Math.random() * 80},255,0.25)`;
          g.lineWidth = 3 + Math.random() * 6;
          g.beginPath();
          g.moveTo(Math.random() * w, Math.random() * h);
          g.bezierCurveTo(Math.random() * w, Math.random() * h, Math.random() * w, Math.random() * h, Math.random() * w, Math.random() * h);
          g.stroke();
        }
        g.fillStyle = '#05020c';
        for (const [x, y, r] of [
          [w * 0.25, h * 0.3, 14],
          [w * 0.29, h * 0.42, 12],
          [w * 0.21, h * 0.42, 12],
        ]) {
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
        }
      });
      c.skin(isCue, () => physMat({ map: tex, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }));
      c.on('collide', (a, b, s) => {
        if ((a.num === 0 || b.num === 0) && s > 1.2) {
          c.fx.shake(0.006 * s);
          c.fx.shockwave(a.x, a.y, '#b388ff', 0.2, 0.4);
        }
      });
    },
  },
  {
    id: 'ping_pong',
    name: 'Ping Pong',
    icon: '🏓',
    rarity: 'common',
    tags: ['size'],
    desc: 'Your cue ball is a feather-light ping pong ball. Good luck moving anything.',
    apply(c) {
      const cue = c.world.cue();
      cue.r = R * 0.85;
      cue.m = 0.25;
      cue.e = 1;
      c.aim({ powerMul: 1.25 });
      c.onDispose(() => {
        const b = c.match.world.cue();
        b.r = R;
        b.m = 1;
        b.e = null;
      });
      c.skin(isCue, () => physMat({ color: '#ff8a1a', roughness: 0.75 }));
      c.on('collide', (a, b) => (a.num === 0 || b.num === 0) && c.audio.tone(1900, 0.05, { vol: 0.2, type: 'triangle' }));
    },
  },
  {
    id: 'mega_cue',
    name: 'Mega Cue Ball',
    icon: '⚪',
    rarity: 'common',
    tags: ['size'],
    desc: 'The cue ball is TWICE the size. Bulldoze the table.',
    apply(c) {
      const cue = c.world.cue();
      cue.r = R * 2;
      cue.m = 3;
      const sp = c.world.findFreeSpot(cue.x, cue.y, cue.r, cue.id);
      cue.x = sp.x;
      cue.y = sp.y;
      c.onDispose(() => {
        const b = c.match.world.cue();
        b.r = R;
        b.m = 1;
      });
    },
  },
  {
    id: 'tiny_balls',
    name: 'Honey, I Shrunk the Balls',
    icon: '🔬',
    rarity: 'common',
    tags: ['size'],
    desc: 'All object balls shrink to 60%. Harder to hit — easier to sink.',
    apply(c) {
      for (const b of c.objectBalls()) {
        b.r = R * 0.6;
        b.m = 0.45;
      }
      c.onDispose(() => c.match.world.balls.forEach((b) => b.num > 0 && ((b.r = R), (b.m = 1))));
      c.fx.flash('#a0ffcf', 0.3);
      c.audio.zap();
    },
  },
  {
    id: 'beach_balls',
    name: 'Beach Party',
    icon: '🏖️',
    rarity: 'rare',
    tags: ['size', 'gravity'],
    desc: 'Object balls inflate into floaty beach balls that bounce around.',
    apply(c) {
      for (const b of c.objectBalls()) {
        b.r = R * 1.4;
        b.m = 0.35;
      }
      for (const b of c.objectBalls()) {
        const sp = c.world.findFreeSpot(b.x, b.y, b.r, b.id);
        b.x = sp.x;
        b.y = sp.y;
      }
      c.param('collideHop', 0.12);
      c.param('gz', 4);
      c.param('railCatch', true);
      c.param('drag', 0.25);
      c.onDispose(() => c.match.world.balls.forEach((b) => b.num > 0 && ((b.r = R), (b.m = 1))));
      c.skin(isObj, (b) => tinted(c.r, b, { roughness: 0.45, clearcoat: 0.3 }));
      c.mood({ color: '#fff3c9', intensity: 1.1 });
    },
  },
  {
    id: 'moon_gravity',
    name: 'Moon Gravity',
    icon: '🌙',
    rarity: 'rare',
    tags: ['gravity', 'mood'],
    desc: 'One-sixth gravity. Collisions launch balls into slow-motion orbit — they fly over each other!',
    apply(c) {
      c.param('gz', 1.62);
      c.param('railCatch', true);
      c.param('hopMax', 0.9);
      c.param('collideHop', 0.22);
      c.param('cushionHop', 0.12);
      c.hideRoom();
      c.add(skySphere(starsTex(2000)));
      const earth = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 32), physMat({ color: '#2a6bd6', roughness: 0.6, emissive: '#0a2a6a', emissiveIntensity: 0.5 }));
      earth.position.set(-6, -2.5, -9);
      c.add(earth);
      c.mood({ color: '#cfe2ff', intensity: 0.95, fill: 0.2 });
      c.music('space');
    },
  },
  {
    id: 'popcorn',
    name: 'Popcorn',
    icon: '🍿',
    rarity: 'rare',
    tags: ['gravity'],
    desc: 'Every collision POPS balls into the air like popcorn kernels.',
    apply(c) {
      c.param('collideHop', 0.45);
      c.param('hopMax', 1.3);
      c.param('railCatch', true);
      c.on('collide', (a, b, s) => {
        if (s < 0.4) return;
        c.audio.pop();
        c.fx.emit({ x: a.x, y: a.y, z: 0.05, color: ['#fff8dc', '#ffe08a', '#ffffff'], count: 16, speed: 1, life: 1.2, size: 0.03, sizeEnd: 0.035, gravity: 4, up: 1.6, bounce: true, additive: false });
      });
    },
  },
  {
    id: 'bouncy_castle',
    name: 'Bouncy Castle',
    icon: '🏰',
    rarity: 'epic',
    tags: ['gravity', 'felt'],
    desc: 'The table is an inflatable bouncy castle. Everything BOINGS!',
    apply(c) {
      c.param('tableE', 0.82);
      c.param('railCatch', true);
      c.param('hopMax', 1.2);
      c.param('collideHop', 0.3);
      c.param('cushionHop', 0.3);
      c.hook('strike', (w, b) => (b.vz = Math.max(b.vz, 0.8)));
      const tex = makeCanvasTexture(1024, 512, (g, w, h) => {
        const cols = ['#ff3b3b', '#ffd23f', '#3fa9ff', '#3bd16f'];
        for (let i = 0; i < 16; i++) {
          g.fillStyle = cols[i % 4];
          g.fillRect((i * w) / 16, 0, w / 16 + 1, h);
        }
        g.fillStyle = 'rgba(255,255,255,0.18)';
        for (let i = 0; i < 16; i++) g.fillRect((i * w) / 16 + 8, 0, 6, h);
      });
      const m = physMat({ map: tex, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2, sheen: 0.5 });
      c.feltMaterial(m);
      c.on('frame', () => {
        m.normalScale = new THREE.Vector2(0, 0);
      });
      c.on('collide', (a, b, s) => s > 0.5 && c.audio.boing());
    },
  },
  {
    id: 'heavy_metal',
    name: 'Heavy Metal',
    icon: '🤘',
    rarity: 'rare',
    tags: ['skin', 'music'],
    desc: 'All balls turn to solid steel. Sparks fly on every hit. 🤘',
    apply(c) {
      c.param('slide', 0.26);
      c.param('ballE', 0.88);
      c.skin(() => true, (b) => tinted(c.r, b, { metalness: 0.75, roughness: 0.18, clearcoat: 1 }));
      c.music('action');
      c.on('collide', (a, b, s) => {
        c.fx.sparks((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffd27a', 10 + s * 8, 1 + s * 0.6);
        if (s > 1) c.audio.tone(320 + Math.random() * 200, 0.3, { type: 'square', vol: 0.05, filter: { freq: 2000 } });
      });
    },
  },
  {
    id: 'rubber_room',
    name: 'Rubber Room',
    icon: '🫧',
    rarity: 'common',
    tags: [],
    desc: 'Perfectly elastic balls and cushions. Nothing loses energy. Squishy!',
    apply(c) {
      c.param('ballE', 1);
      c.param('cushionE', 0.96);
      c.param('maxShotTime', 11);
      c.on('collide', (a, b, s) => {
        for (const x of [a, b]) {
          const it = c.r.balls.items.get(x.id);
          if (it) it.squash = Math.min(1, s * 0.4);
        }
      });
      c.on('cushion', (b, s) => {
        const it = c.r.balls.items.get(b.id);
        if (it) it.squash = Math.min(1, s * 0.4);
      });
    },
  },
  {
    id: 'featherweight',
    name: 'Featherweight',
    icon: '🪶',
    rarity: 'common',
    tags: [],
    desc: 'Object balls weigh almost nothing. A tap sends them flying.',
    apply(c) {
      for (const b of c.objectBalls()) b.m = 0.3;
      c.onDispose(() => c.match.world.balls.forEach((b) => b.num > 0 && (b.m = 1)));
      c.on('collide', (a, b, s) => s > 0.8 && c.fx.emit({ x: a.x, y: a.y, color: '#ffffff', count: 5, speed: 0.4, life: 1.6, size: 0.03, gravity: 0.3, additive: false, alpha: 0.7, up: 1.4 }));
    },
  },
  {
    id: 'banana_spin',
    name: 'Banana Spin',
    icon: '🍌',
    rarity: 'rare',
    tags: ['control'],
    desc: 'Side spin is 3× stronger and balls CURVE like crazy. Use the spin control!',
    apply(c) {
      c.param('swerve', 3.2);
      c.aim({ spinMul: 1.9 });
      c.trail(0, { color: '#ffe135', width: R * 1.2, length: 50 });
      c.on('shot', () => c.fx.text(c.world.cue().x, c.world.cue().y, '🍌'));
    },
  },
  {
    id: 'hyperdrive',
    name: 'Hyperdrive',
    icon: '🚀',
    rarity: 'rare',
    tags: ['post'],
    desc: 'Shot power doubled. Balls hit warp speed.',
    apply(c) {
      c.aim({ powerMul: 1.9 });
      c.param('maxSpeed', 14);
      c.param('ballE', 0.97);
      c.post('uChroma', 0);
      c.bloom(0.7, 0.85);
      for (const b of c.world.balls) c.trail(b.id, { color: b.num === 0 ? '#9ff3ff' : '#7aa8ff', width: R * 1.3, length: 24 });
      c.on('shot', () => {
        c.r.chroma = 1.2;
        c.fx.shake(0.02);
        c.audio.whoosh(true);
      });
    },
  },
  {
    id: 'bullet_time',
    name: 'Bullet Time',
    icon: '⏱️',
    rarity: 'rare',
    tags: ['time', 'post'],
    desc: 'Everything moves in dramatic slow motion. Savor every collision.',
    apply(c) {
      c.timeScale(0.38);
      c.post('uSat', 0.55);
      c.post('uTint', new THREE.Vector3(0.9, 1.05, 1.0));
      c.lowpass(1800);
      c.on('frame', (dt, st) => {
        if (st !== 'rolling') return;
        for (const b of c.world.balls) {
          if (!b.onTable) continue;
          const s = Math.hypot(b.vx, b.vy);
          if (s > 0.8 && Math.random() < dt * 8) c.fx.shockwave(b.x, b.y, '#ccffee', R * 3, 0.5, 0.01);
        }
      });
    },
  },
  {
    id: 'fast_forward',
    name: 'Fast Forward',
    icon: '⏩',
    rarity: 'common',
    tags: ['time', 'post'],
    desc: 'The tape is stuck on ▶▶. Everything plays at double speed.',
    apply(c) {
      c.timeScale(2.2);
      c.post('uCRT', 0.6);
      c.post('uChroma', 0.25);
      c.dom('<div class="vhs-ff">▶▶ ×2</div>');
    },
  },
  {
    id: 'tilted',
    name: 'Tilted Table',
    icon: '📐',
    rarity: 'rare',
    tags: ['gravity', 'table'],
    desc: 'Someone kicked a table leg. Everything rolls downhill.',
    apply(c) {
      const ang = c.rng.next() * Math.PI * 2;
      const gx = Math.cos(ang) * 0.32;
      const gy = Math.sin(ang) * 0.32;
      c.force((w, b, h, fs) => {
        if (b.z > 0.001) return;
        b.vx += gx * h * fs;
        b.vy += gy * h * fs;
      });
      const tilt = c.tableTilt();
      tilt(-gy * 0.09, -gx * 0.09);
      const arrowTex = makeCanvasTexture(256, 256, (g) => {
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.beginPath();
        g.moveTo(40, 90);
        g.lineTo(150, 90);
        g.lineTo(150, 50);
        g.lineTo(230, 128);
        g.lineTo(150, 206);
        g.lineTo(150, 166);
        g.lineTo(40, 166);
        g.fill();
      });
      for (let i = 0; i < 3; i++) {
        const m = plane(0.22, 0.22, new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, opacity: 0.25, depthWrite: false }), 0.002);
        at(m, (i - 1) * 0.6, 0, 0.002);
        m.rotation.y = ang;
        c.add(m);
      }
    },
  },
  {
    id: 'high_seas',
    name: 'High Seas',
    icon: '🌊',
    rarity: 'epic',
    tags: ['gravity', 'table', 'camera'],
    desc: 'The table is on a ship in a storm. It rocks back and forth!',
    apply(c) {
      const tilt = c.tableTilt();
      c.force((w, b, h, fs) => {
        if (b.z > 0.001) return;
        const s = Math.sin(w.time * 1.9);
        b.vy += s * 0.45 * h * fs;
        b.vx += Math.sin(w.time * 0.9) * 0.15 * h * fs;
      });
      c.cam({ sway: 1.2 });
      c.mood({ color: '#cfe7ff', intensity: 0.9 });
      c.on('frame', () => {
        const w = c.world;
        tilt(Math.sin(w.time * 1.9) * 0.05, -Math.sin(w.time * 0.9) * 0.02);
      });
    },
  },
  {
    id: 'earthquake',
    name: 'Earthquake',
    icon: '🌋',
    rarity: 'rare',
    tags: [],
    desc: 'Magnitude 9! The table shakes violently during every shot.',
    apply(c) {
      c.physicsEvery(0.42, (w) => {
        for (const b of w.balls) {
          if (!b.onTable || b.frozen) continue;
          b.vx += (w.rng.next() - 0.5) * 0.5;
          b.vy += (w.rng.next() - 0.5) * 0.5;
        }
        if (!w.isSim) {
          c.fx.shake(0.02);
          c.audio.rumble(0.4);
          for (let i = 0; i < 3; i++) c.fx.smoke(rnd(-HX, HX), rnd(-HY, HY), '#8a7a6a', 3, 0.1, 0.01);
        }
      }, -0.3);
    },
  },
  {
    id: 'hurricane',
    name: 'Hurricane',
    icon: '🌪️',
    rarity: 'rare',
    tags: [],
    desc: 'Gale-force winds blow across the table. Aim into the wind!',
    apply(c) {
      const ang = c.rng.next() * Math.PI * 2;
      const wx = Math.cos(ang);
      const wy = Math.sin(ang);
      c.force((w, b, h, fs) => {
        const gust = 0.55 + 0.25 * Math.sin(w.time * 3);
        b.vx += wx * gust * h * fs;
        b.vy += wy * gust * h * fs;
      });
      c.on('frame', (dt) => {
        for (let i = 0; i < 3; i++)
          if (Math.random() < dt * 30)
            c.fx.emit({ x: -wx * 1.4 + rnd(-0.6, 0.6), y: -wy * 0.8 + rnd(-0.6, 0.6), z: rnd(0.02, 0.3), dir: [wx, wy], spread: 0.05, color: '#ffffff', count: 1, speed: 3.5, life: 0.8, size: 0.01, sizeEnd: 0.01, gravity: 0, drag: 0, alpha: 0.5 });
        if (Math.random() < dt * 3) c.fx.emit({ x: -wx * 1.3, y: rnd(-0.5, 0.5), z: 0.05, dir: [wx, wy], spread: 0.2, color: ['#c96a1a', '#8a3a10', '#d9a41a'], count: 1, speed: 2, life: 1.4, size: 0.03, gravity: 0.2, additive: false });
      });
      c.dom(`<div class="wind-ind" style="transform:rotate(${(-ang * 180) / Math.PI}deg)">➜</div>`);
    },
  },
  {
    id: 'gravity_flip',
    name: 'Gravity Flip',
    icon: '🔃',
    rarity: 'epic',
    tags: ['gravity', 'table'],
    desc: 'Downhill flips direction every 1.5 seconds. Chaos physics!',
    apply(c) {
      const tilt = c.tableTilt();
      c.force((w, b, h, fs) => {
        const dir = Math.floor(w.time / 1.5) % 2 ? 1 : -1;
        b.vx += dir * 0.4 * h * fs;
      });
      const el = c.dom('<div class="grav-ind">⬅</div>');
      let last = 0;
      c.on('frame', () => {
        const dir = Math.floor(c.world.time / 1.5) % 2 ? 1 : -1;
        tilt(0, -dir * 0.035);
        if (dir !== last) {
          last = dir;
          el.firstChild.textContent = dir > 0 ? '➡' : '⬅';
          el.firstChild.classList.remove('flip');
          void el.offsetWidth;
          el.firstChild.classList.add('flip');
        }
      });
    },
  },
  {
    id: 'spin_doctor',
    name: 'Spin Doctor',
    icon: '🌀',
    rarity: 'common',
    tags: ['control'],
    desc: 'Spin is 3× stronger. Massive draw, follow and english. Use the spin ball!',
    apply(c) {
      c.aim({ spinMul: 2.4 });
      c.param('spinMul', 1.25);
      c.trail(0, { color: '#7df9ff', width: R, length: 40 });
    },
  },
  {
    id: 'magnetism',
    name: 'Magnetism',
    icon: '🧲',
    rarity: 'rare',
    tags: [],
    desc: 'All balls attract each other. Watch the electric arcs!',
    apply(c) {
      c.force((w, b, h, fs) => {
        for (const o of w.balls) {
          if (o === b || !o.onTable) continue;
          pull(b, o.x, o.y, 0.012 * fs, h, { range: 0.5, soft: 0.006 });
        }
      });
      c.on('frame', () => {
        const bs = c.world.balls.filter((b) => b.onTable);
        for (let i = 0; i < bs.length; i++)
          for (let j = i + 1; j < bs.length; j++) {
            const d = Math.hypot(bs[i].x - bs[j].x, bs[i].y - bs[j].y);
            if (d < 0.22 && Math.random() < 0.25) c.fx.lightning(bs[i].x, bs[i].y, R + bs[i].z, bs[j].x, bs[j].y, R + bs[j].z, '#8fd3ff', 6, 0.03, 0.08, 0.004);
          }
      });
    },
  },
  {
    id: 'magnetic_cue',
    name: 'Magnetic Cue',
    icon: '🧿',
    rarity: 'rare',
    tags: [],
    desc: 'The cue ball is a super-magnet pulling nearby balls toward it.',
    apply(c) {
      c.force((w, b, h, fs) => {
        if (b.num === 0) return;
        const cue = w.cue();
        if (!cue || !cue.onTable) return;
        pull(b, cue.x, cue.y, 0.03 * fs, h, { range: 0.6, soft: 0.008 });
      });
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const m = ring(R * 1.6, R * 1.75, glowT('#ff3d6e', 1.6, 0.6));
        rings.push(c.add(m));
      }
      c.on('frame', () => {
        const cue = c.world.cue();
        rings.forEach((m, i) => {
          const t = (c.time * 0.8 + i / 3) % 1;
          m.position.set(cue.x, 0.003, -cue.y);
          m.scale.setScalar(1 + t * 5);
          m.material.opacity = 0.6 * (1 - t);
        });
      });
    },
  },
  {
    id: 'force_field',
    name: 'Force Field',
    icon: '🛡️',
    rarity: 'rare',
    tags: [],
    desc: 'Every ball has a repulsion shield. They push each other away before touching.',
    apply(c) {
      c.force((w, b, h, fs) => {
        for (const o of w.balls) {
          if (o === b || !o.onTable) continue;
          const dx = b.x - o.x;
          const dy = b.y - o.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.13 || d < 1e-4) continue;
          const k = (0.13 - d) * 22 * fs;
          b.vx += (dx / d) * k * h;
          b.vy += (dy / d) * k * h;
        }
      });
      const mat = glowT('#3fd0ff', 1.2, 0.18);
      const geo = new THREE.SphereGeometry(R * 1.9, 20, 14);
      const shells = new Map();
      c.on('frame', () => {
        for (const b of c.world.balls) {
          let s = shells.get(b.id);
          if (!s) {
            s = c.add(new THREE.Mesh(geo, mat));
            shells.set(b.id, s);
          }
          s.visible = b.onTable;
          s.position.set(b.x, b.z + b.r, -b.y);
          s.scale.setScalar((b.r / R) * (1 + 0.05 * Math.sin(c.time * 6 + b.id)));
        }
      });
    },
  },
  {
    id: 'galaxy_swirl',
    name: 'Galaxy Swirl',
    icon: '🌌',
    rarity: 'epic',
    tags: ['felt', 'mood'],
    desc: 'The table becomes a spiral galaxy. Balls orbit the galactic core.',
    apply(c) {
      c.force((w, b, h, fs) => {
        const dx = b.x;
        const dy = b.y;
        const d = Math.hypot(dx, dy) + 0.05;
        const k = (0.38 / d) * fs;
        b.vx += (-dy / d) * k * h - (dx / d) * 0.05 * h;
        b.vy += (dx / d) * k * h - (dy / d) * 0.05 * h;
      });
      const tex = makeCanvasTexture(1024, 512, (g, w, h) => {
        g.fillStyle = '#05020f';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 2600; i++) {
          const arm = i % 3;
          const t = Math.random();
          const a = t * 9 + (arm * Math.PI * 2) / 3;
          const r = t * 260 + Math.random() * 20;
          const x = w / 2 + Math.cos(a) * r * 1.8;
          const y = h / 2 + Math.sin(a) * r;
          g.fillStyle = `hsla(${260 + t * 80},90%,${55 + Math.random() * 40}%,${0.4 + Math.random() * 0.6})`;
          g.beginPath();
          g.arc(x, y, Math.random() * 2.2, 0, Math.PI * 2);
          g.fill();
        }
        const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, 90);
        grd.addColorStop(0, 'rgba(255,230,200,0.9)');
        grd.addColorStop(1, 'rgba(255,120,200,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, h);
      });
      const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 1.1, roughness: 0.9 });
      c.feltMaterial(m);
      c.mood({ intensity: 0.5, color: '#b8a8ff', env: 0.6 });
      c.bloom(0.8, 0.7);
      c.music('space');
      c.on('frame', () => {
        if (c.r.table.felt) c.r.table.felt.material.map.rotation = 0;
      });
    },
  },
  {
    id: 'snowball',
    name: 'Snowball Effect',
    icon: '☃️',
    rarity: 'epic',
    tags: ['felt', 'size'],
    desc: 'Fresh snow on the table! Rolling balls pick up snow and GROW.',
    apply(c) {
      c.hook('step', (w, h) => {
        for (const b of w.balls) {
          if (!b.onTable || b.z > 0.001) continue;
          const s = Math.hypot(b.vx, b.vy);
          if (s < 0.05) continue;
          const maxR = R * 1.65;
          if (b.r < maxR) {
            b.r = Math.min(maxR, b.r + s * h * 0.006);
            b.m = (b.r / R) ** 3;
          }
        }
      });
      c.onDispose(() => c.match.world.balls.forEach((b) => ((b.r = R), (b.m = 1))));
      const m = c.feltColor('#f2f6ff');
      m.roughness = 1;
      m.sheen = 1;
      m.sheenColor = new THREE.Color('#ffffff');
      c.mood({ color: '#eaf4ff', intensity: 1 });
      c.on('frame', (dt) => {
        for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) c.fx.emit({ x: rnd(-HX - 0.3, HX + 0.3), y: rnd(-HY - 0.3, HY + 0.3), z: 1.2, color: '#ffffff', count: 1, speed: 0.1, life: 4, size: 0.018, gravity: 0.25, drag: 0.5, additive: false, alpha: 0.9 });
      });
      for (const b of c.world.balls) c.trail(b.id, { color: '#c9d6e8', width: R * 1.3, additive: false, alpha: 0.6, length: 80, h: 0.0012 });
    },
  },
  {
    id: 'shrink_ray',
    name: 'Shrink Ray',
    icon: '🔫',
    rarity: 'rare',
    tags: ['size'],
    desc: 'Every collision zaps both balls smaller. Keep hitting and they vanish to marbles!',
    apply(c) {
      c.hook('collide', (w, a, b, s) => {
        if (s < 0.3) return;
        for (const x of [a, b]) {
          x.r = Math.max(R * 0.5, x.r * 0.88);
          x.m = (x.r / R) ** 3;
        }
        if (!w.isSim) {
          c.audio.zap();
          c.fx.emit({ x: a.x, y: a.y, color: '#7dff7a', count: 14, speed: 0.8, life: 0.4, size: 0.012 });
        }
      });
      c.onDispose(() => c.match.world.balls.forEach((b) => ((b.r = R), (b.m = 1))));
    },
  },
  {
    id: 'inflation',
    name: 'Inflation',
    icon: '🎈',
    rarity: 'rare',
    tags: ['size'],
    desc: 'Each time the cue ball hits something, it inflates bigger and heavier.',
    apply(c) {
      c.hook('collide', (w, a, b) => {
        const cue = a.num === 0 ? a : b.num === 0 ? b : null;
        if (!cue) return;
        cue.r = Math.min(R * 2.3, cue.r * 1.16);
        cue.m = (cue.r / R) ** 2;
        if (!w.isSim) {
          c.audio.tone(500 + (cue.r / R) * 200, 0.2, { type: 'sine', vol: 0.15, slide: 900 });
          c.fx.shockwave(cue.x, cue.y, '#ff8ad8', cue.r * 2, 0.3);
        }
      });
      c.onDispose(() => {
        const cue = c.match.world.cue();
        cue.r = R;
        cue.m = 1;
      });
    },
  },
  {
    id: 'underwater',
    name: 'Under the Sea',
    icon: '🐠',
    rarity: 'epic',
    tags: ['mood', 'felt', 'post'],
    desc: 'The table sinks to the ocean floor. Water drag slows everything — hit hard.',
    apply(c) {
      c.param('drag', 1.05);
      c.param('roll', 0.004);
      c.aim({ powerMul: 1.7 });
      c.fog('#04304a', 0.2);
      c.mood({ color: '#7fd8ff', intensity: 1.05, env: 0.6 });
      c.post('uTint', new THREE.Vector3(0.75, 1.0, 1.15));
      c.post('uWobble', 0.25);
      c.lowpass(900);
      const caus = makeCausticsTexture();
      const spot = c.r.room.spots.find((s) => s.castShadow) || c.r.room.spots[1];
      const oldMap = spot.map;
      spot.map = caus;
      c.onDispose(() => (spot.map = oldMap));
      const m = c.feltColor('#1a7a8a');
      void m;
      // fish
      const fish = [];
      for (let i = 0; i < 7; i++) {
        const g = new THREE.Group();
        const col = ['#ff8a1a', '#ffd23f', '#3fd0ff', '#ff4fd8'][i % 4];
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), physMat({ color: col, roughness: 0.3, clearcoat: 1 }));
        body.scale.set(1.6, 1, 0.5);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 8), physMat({ color: col }));
        tail.rotation.z = Math.PI / 2;
        tail.position.x = -0.08;
        g.add(body, tail);
        fish.push({ g: c.add(g), r: 0.6 + Math.random() * 0.9, sp: 0.2 + Math.random() * 0.3, ph: Math.random() * 6, h: 0.25 + Math.random() * 0.4 });
      }
      c.on('frame', (dt) => {
        caus.offset.x = c.time * 0.03;
        caus.offset.y = c.time * 0.02;
        fish.forEach((f) => {
          const a = c.time * f.sp + f.ph;
          f.g.position.set(Math.cos(a) * f.r * 1.5, f.h + Math.sin(a * 3) * 0.02, Math.sin(a) * f.r * 0.7);
          f.g.rotation.y = -a - Math.PI / 2;
        });
        for (const b of c.world.balls) {
          if (b.onTable && Math.hypot(b.vx, b.vy) > 0.3 && Math.random() < dt * 12) c.fx.emit({ x: b.x, y: b.y, z: b.r, color: '#d0f4ff', count: 1, speed: 0.05, life: 1.6, size: 0.012, sizeEnd: 0.018, gravity: -0.4, drag: 0.5, alpha: 0.7 });
        }
        if (Math.random() < dt * 4) c.fx.emit({ x: rnd(-HX, HX), y: rnd(-HY, HY), z: 0.01, color: '#d0f4ff', count: 1, speed: 0.02, life: 3, size: 0.01, sizeEnd: 0.016, gravity: -0.3, alpha: 0.6 });
      });
      c.music('space');
    },
  },
  {
    id: 'ricochet',
    name: 'Ricochet',
    icon: '💥',
    rarity: 'common',
    tags: [],
    desc: 'Every cushion hit ACCELERATES the ball by 25%. Sparks guaranteed.',
    apply(c) {
      c.hook('cushion', (w, b, s) => {
        const sp = Math.hypot(b.vx, b.vy);
        if (sp < 0.2) return;
        const k = Math.min(1.25, 8.5 / sp);
        b.vx *= k;
        b.vy *= k;
      });
      c.param('maxShotTime', 10);
      c.on('cushion', (b, s) => s > 0.3 && c.fx.sparks(b.x, b.y, '#ffb347', 14, 1.5));
    },
  },
  {
    id: 'heavy_eight',
    name: 'Heavy Eight',
    icon: '⚫',
    rarity: 'common',
    tags: [],
    desc: 'The 8-ball is made of neutron star matter. Six times heavier.',
    apply(c) {
      const e = c.world.balls.find((b) => b.num === 8);
      if (!e) return;
      e.m = 6;
      e.r = R * 1.12;
      c.onDispose(() => {
        const b = c.match.world.balls.find((x) => x.num === 8);
        if (b) {
          b.m = 1;
          b.r = R;
        }
      });
      c.skin((b) => b.num === 8, (b) => tinted(c.r, b, { metalness: 0.6, roughness: 0.08, emissive: '#3a0a5a', emissiveIntensity: 0.6 }));
      const halo = c.add(sprite('#b06bff', 0.18, 0.5));
      c.on('frame', () => {
        const b = c.world.balls.find((x) => x.num === 8);
        halo.visible = !!b?.onTable;
        if (b) halo.position.set(b.x, b.r, -b.y);
      });
    },
  },
  {
    id: 'on_fire',
    name: 'On Fire',
    icon: '🔥',
    rarity: 'rare',
    tags: [],
    desc: 'Fast balls burst into flames — burning balls roll faster and farther.',
    apply(c) {
      c.force((w, b) => {
        const s = Math.hypot(b.vx, b.vy);
        b.fric = s > 0.7 ? 0.35 : 1;
      });
      c.onDispose(() => c.match.world.balls.forEach((b) => (b.fric = 1)));
      c.on('frame', (dt) => {
        for (const b of c.world.balls) {
          if (!b.onTable) continue;
          const s = Math.hypot(b.vx, b.vy);
          if (s > 0.7 && Math.random() < dt * 60)
            c.fx.emit({ x: b.x, y: b.y, z: b.z + b.r, color: ['#ffdd55', '#ff6a00', '#ff2200'], count: 2, speed: 0.15, life: 0.45, size: 0.035, sizeEnd: 0.005, gravity: -1.5, radius: b.r * 0.5, intensity: 1.6 });
        }
      });
      c.mood({ color: '#ffd2a8' });
    },
  },
];
