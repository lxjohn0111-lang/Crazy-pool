// Ball-behaviour mutators: explosions, clones, glass, freeze, links, skins with gameplay twists.
import { THREE, R, HX, HY, glow, glowT, physMat, sprite, disc, ring, at, radialImpulse, pull, isObj, isCue, MATS, tinted, emojiTex, eyeTex, groupColor } from './helpers.js';
import { makeCanvasTexture } from '../render/textures.js';
import { groupOf } from '../game/rules.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export default [
  {
    id: 'phantom_cue',
    name: 'Phantom Cue',
    icon: '👻',
    rarity: 'rare',
    tags: ['skin'],
    desc: 'The cue ball is a ghost — it passes straight through every ball except your targets.',
    apply(c) {
      c.on('aimStart', () => (c.match.world.data.ghostTargets = c.match.rules.targets(c.match.world, c.match.current)));
      c.match.world.data.ghostTargets = c.match.rules.targets(c.match.world, c.match.current);
      c.hook('canCollide', (w, a, b) => {
        const cue = a.num === 0 ? a : b.num === 0 ? b : null;
        if (!cue) return true;
        const o = cue === a ? b : a;
        if (o.num <= 0) return true;
        const t = w.data.ghostTargets;
        return !t || t.includes(o.num);
      });
      c.skin(isCue, () => MATS.ghost('#d6f3ff'));
      c.trail(0, { color: '#bfe8ff', width: R * 1.6, length: 36, alpha: 0.5 });
      c.on('frame', (dt) => {
        const cue = c.world.cue();
        if (cue?.onTable && Math.random() < dt * 20) c.fx.emit({ x: cue.x, y: cue.y, z: cue.r, color: '#e0f7ff', count: 1, speed: 0.1, life: 0.9, size: 0.03, sizeEnd: 0.05, gravity: -0.3, alpha: 0.4, radius: cue.r });
      });
    },
  },
  {
    id: 'invisible',
    name: 'Now You See Me',
    icon: '🫥',
    rarity: 'rare',
    tags: ['skin'],
    desc: 'Object balls turn invisible while they move. Where did they go?!',
    apply(c) {
      const mats = new Map();
      c.skin(isObj, (b) => {
        const m = tinted(c.r, b, { transparent: true });
        mats.set(b.id, m);
        return m;
      });
      c.on('frame', () => {
        for (const b of c.world.balls) {
          const m = mats.get(b.id);
          if (!m) continue;
          const s = Math.hypot(b.vx, b.vy);
          const target = s > 0.15 ? 0.03 : 1;
          m.opacity += (target - m.opacity) * 0.15;
          m.depthWrite = m.opacity > 0.9;
        }
      });
    },
  },
  {
    id: 'glass_cannon',
    name: 'Glass Cannon',
    icon: '🥂',
    rarity: 'epic',
    tags: ['skin'],
    desc: 'Object balls are made of glass. Smash one HARD enough and it shatters — counts as potted!',
    apply(c) {
      c.skin((b) => b.num > 0 && b.num !== 8, (b) => tinted(c.r, b, { transmission: 0.55, thickness: 0.03, roughness: 0.02, ior: 1.5, transparent: true }));
      c.hook('collide', (w, a, b, s) => {
        if (s < 2.3) return;
        for (const x of [a, b]) {
          if (x.num <= 0 || x.num === 8 || !x.onTable) continue;
          let best = null;
          let bd = Infinity;
          for (const p of w.spec.pockets) {
            const d = (p.x - x.x) ** 2 + (p.y - x.y) ** 2;
            if (d < bd) {
              bd = d;
              best = p;
            }
          }
          const fx = x.x;
          const fy = x.y;
          w.pocketBall(x, { ...best, silent: true, id: best.id });
          if (!w.isSim) {
            c.fx.emit({ x: fx, y: fy, color: ['#ffffff', '#cdefff', groupColor(x.num)], count: 50, speed: 1.6, life: 0.9, size: 0.012, sizeEnd: 0.006, gravity: 5, up: 1.5, bounce: true });
            c.fx.shockwave(fx, fy, '#cdefff', 0.18, 0.35);
            c.audio.glass();
            c.fx.text(fx, fy, 'SHATTERED!');
            c.fx.shake(0.01);
          }
        }
      });
      c.on('pot', (b) => {
        const it = c.r.balls.items.get(b.id);
        if (it && it.drop && c.world.balls.find((x) => x.id === b.id)?.pocketed) {
          /* normal drop anim */
        }
      });
    },
  },
  {
    id: 'freeze_ray',
    name: 'Freeze Ray',
    icon: '❄️',
    rarity: 'rare',
    tags: [],
    desc: 'Any ball the cue ball touches is frozen solid in place for the rest of the round.',
    apply(c) {
      c.hook('collide', (w, a, b) => {
        const cue = a.num === 0 ? a : b.num === 0 ? b : null;
        if (!cue) return;
        const o = cue === a ? b : a;
        if (o.num <= 0 || o.frozen) return;
        // freeze after impulse resolution: zero velocity next step
        (w.data.toFreeze ||= []).push(o.id);
      });
      c.hook('step', (w) => {
        const list = w.data.toFreeze;
        if (!list || !list.length) return;
        for (const id of list) {
          const o = w.ball(id);
          if (!o) continue;
          o.frozen = true;
          o.vx = o.vy = o.vz = o.wx = o.wy = o.wz = 0;
          if (!w.isSim) {
            c.audio.tone(2400, 0.4, { type: 'sine', vol: 0.1, slide: 800 });
            c.fx.emit({ x: o.x, y: o.y, color: ['#ffffff', '#9fe0ff'], count: 26, speed: 0.6, life: 0.6, size: 0.015 });
            c.r.balls.setOverride(o.id, MATS.ice());
          }
        }
        w.data.toFreeze = [];
      });
      c.onDispose(() => {
        for (const b of c.match.world.balls) {
          if (b.frozen) {
            b.frozen = false;
            c.r.balls.setOverride(b.id, null);
          }
        }
      });
    },
  },
  {
    id: 'sticky_balls',
    name: 'Velcro Balls',
    icon: '🩹',
    rarity: 'epic',
    tags: [],
    desc: 'Balls that collide stick together with gooey strands, forming wobbling clumps.',
    apply(c) {
      c.hook('collide', (w, a, b, s) => {
        if (s < 0.2 || a.num < 0 || b.num < 0) return;
        const links = (w.data.links ||= []);
        if (links.length >= 9) return;
        if (links.some(([x, y]) => (x === a.id && y === b.id) || (x === b.id && y === a.id))) return;
        links.push([a.id, b.id]);
      });
      c.force((w, b, h) => {
        const links = w.data.links;
        if (!links) return;
        for (const [ia, ib] of links) {
          if (b.id !== ia && b.id !== ib) continue;
          const o = w.ball(b.id === ia ? ib : ia);
          if (!o || !o.onTable || !b.onTable) continue;
          const dx = o.x - b.x;
          const dy = o.y - b.y;
          const d = Math.hypot(dx, dy) || 1e-4;
          const rest = b.r + o.r + 0.002;
          if (d > rest) {
            const k = (d - rest) * 60;
            b.vx += (dx / d) * k * h;
            b.vy += (dy / d) * k * h;
            const rvx = o.vx - b.vx;
            const rvy = o.vy - b.vy;
            b.vx += rvx * 4 * h;
            b.vy += rvy * 4 * h;
          }
          if (d > 0.4) w.data.links = links.filter((l) => !(l[0] === ia && l[1] === ib));
        }
      });
      c.on('frame', () => {
        const links = c.world.data.links;
        if (!links) return;
        for (const [ia, ib] of links) {
          const a = c.world.ball(ia);
          const b = c.world.ball(ib);
          if (!a || !b || !a.onTable || !b.onTable) continue;
          c.fx.beam(
            [
              { x: a.x, y: a.y, z: a.r + a.z },
              { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: a.r * 0.6 },
              { x: b.x, y: b.y, z: b.r + b.z },
            ],
            { color: '#7dff7a', width: 0.008, life: 0.001, intensity: 1.2, flicker: false }
          );
        }
      });
      c.on('collide', (a, b, s) => s > 0.2 && c.audio.tone(160, 0.12, { type: 'sine', vol: 0.15, slide: 90 }));
    },
  },
  {
    id: 'chain_gang',
    name: 'Chain Gang',
    icon: '⛓️',
    rarity: 'rare',
    tags: [],
    desc: 'Three pairs of balls are chained together. Move one — drag the other.',
    apply(c) {
      const obs = c.objectBalls().filter((b) => b.num !== 8).sort(() => Math.random() - 0.5);
      const pairs = [];
      for (let i = 0; i + 1 < obs.length && pairs.length < 3; i += 2) pairs.push([obs[i].id, obs[i + 1].id]);
      c.world.data.chains = pairs;
      const L = 0.3;
      c.force((w, b, h) => {
        for (const [ia, ib] of w.data.chains || []) {
          if (b.id !== ia && b.id !== ib) continue;
          const o = w.ball(b.id === ia ? ib : ia);
          if (!o || !o.onTable || !b.onTable) continue;
          const dx = o.x - b.x;
          const dy = o.y - b.y;
          const d = Math.hypot(dx, dy) || 1e-4;
          if (d > L) {
            const k = (d - L) * 90;
            b.vx += (dx / d) * k * h;
            b.vy += (dy / d) * k * h;
          }
        }
      });
      c.on('frame', () => {
        for (const [ia, ib] of c.world.data.chains || []) {
          const a = c.world.ball(ia);
          const b = c.world.ball(ib);
          if (!a || !b || !a.onTable || !b.onTable) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          const sag = Math.max(0, (L - d) * 0.3);
          const pts = [];
          for (let k = 0; k <= 8; k++) {
            const f = k / 8;
            pts.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: R * 1.2 - Math.sin(f * Math.PI) * sag });
          }
          c.fx.beam(pts, { color: '#c0c6d0', width: 0.006, life: 0.001, intensity: 0.9, flicker: false });
        }
      });
    },
  },
  {
    id: 'yo_yo',
    name: 'Yo-Yo',
    icon: '🪀',
    rarity: 'rare',
    tags: [],
    desc: 'The cue ball is tied to a rubber band. It snaps back toward where you shot from!',
    apply(c) {
      c.hook('strike', (w, b) => {
        if (b.num === 0) w.data.anchor = { x: b.x, y: b.y };
      });
      c.force((w, b, h, fs) => {
        if (b.num !== 0 || !w.data.anchor) return;
        const a = w.data.anchor;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.3) {
          const k = (d - 0.3) * 9 * fs;
          b.vx += (dx / d) * k * h;
          b.vy += (dy / d) * k * h;
        }
      });
      c.on('frame', () => {
        const a = c.world.data.anchor;
        const b = c.world.cue();
        if (!a || !b?.onTable || !c.world.shotActive) return;
        c.fx.beam(
          [
            { x: a.x, y: a.y, z: 0.01 },
            { x: b.x, y: b.y, z: b.r },
          ],
          { color: '#ff5f9e', width: 0.005, life: 0.001, intensity: 1.4, flicker: false }
        );
      });
    },
  },
  {
    id: 'decoys',
    name: 'Doppelgängers',
    icon: '🎭',
    rarity: 'rare',
    tags: [],
    desc: 'Four fake balls that look EXACTLY like real ones appear. Which is which?',
    apply(c) {
      const real = c.objectBalls().filter((b) => b.num !== 8);
      for (let i = 0; i < 4 && real.length; i++) {
        const src = real[Math.floor(Math.random() * real.length)];
        const sp = c.randomSpot(R, 0.1);
        const mat = c.r.balls.materialFor(src.num);
        c.ball(-1, sp.x, sp.y, { tag: 'decoy', mat, r: R, m: 1 });
      }
      c.on('pot', (b) => {
        if (b.tag !== 'decoy') return;
        c.fx.smoke(b.x, b.y, '#bbbbbb', 14, 0.12);
        c.fx.text(b.x, b.y, 'DECOY!');
        c.audio.pop();
      });
      c.on('collide', (a, b) => {
        for (const x of [a, b])
          if (x.tag === 'decoy' && Math.random() < 0.3) c.fx.emit({ x: x.x, y: x.y, color: '#d58bff', count: 6, speed: 0.4, life: 0.5, size: 0.012 });
      });
    },
  },
  {
    id: 'bubble_balls',
    name: 'Bubble Wrap',
    icon: '🫧',
    rarity: 'rare',
    tags: ['size'],
    desc: 'Every object ball is sealed in a big bubble. The first hit POPS it.',
    apply(c) {
      for (const b of c.objectBalls()) {
        b.r = R * 1.35;
        b.tag = 'bubble';
      }
      for (const b of c.objectBalls()) {
        const sp = c.world.findFreeSpot(b.x, b.y, b.r, b.id);
        b.x = sp.x;
        b.y = sp.y;
      }
      c.hook('collide', (w, a, b, s) => {
        if (s < 0.15) return;
        for (const x of [a, b]) {
          if (x.tag !== 'bubble') continue;
          x.tag = null;
          x.r = R;
          if (!w.isSim) {
            c.audio.pop();
            c.fx.emit({ x: x.x, y: x.y, z: R, color: ['#ffffff', '#bfe8ff', '#ffd0f0'], count: 22, speed: 0.8, life: 0.4, size: 0.01 });
          }
        }
      });
      const shellGeo = new THREE.SphereGeometry(R, 32, 20);
      const shellMat = physMat({ color: '#ffffff', roughness: 0, transmission: 0.9, thickness: 0.002, iridescence: 1, iridescenceIOR: 1.3, transparent: true, opacity: 0.35, depthWrite: false });
      const shells = new Map();
      c.on('frame', () => {
        for (const b of c.world.balls) {
          let s = shells.get(b.id);
          if (b.tag === 'bubble' && b.onTable) {
            if (!s) {
              s = c.add(new THREE.Mesh(shellGeo, shellMat));
              shells.set(b.id, s);
            }
            s.visible = true;
            s.position.set(b.x, b.z + b.r, -b.y);
            s.scale.setScalar((b.r / R) * (1 + 0.03 * Math.sin(c.time * 5 + b.id)));
            const it = c.r.balls.items.get(b.id);
            if (it) it.mesh.scale.setScalar(1);
          } else if (s) s.visible = false;
        }
      });
      c.onDispose(() => c.match.world.balls.forEach((b) => b.tag === 'bubble' && ((b.tag = null), (b.r = R))));
    },
  },
  {
    id: 'eyeballs',
    name: 'Eyeballs',
    icon: '👁️',
    rarity: 'rare',
    tags: ['skin', 'music'],
    desc: 'The balls are eyeballs… and they are all watching the cue ball. They slowly creep toward it.',
    apply(c) {
      c.skin(isObj, (b) => physMat({ map: eyeTex(groupColor(b.num)), roughness: 0.15, clearcoat: 1, color: b.num >= 9 ? '#ffd7d7' : '#ffffff' }));
      c.force((w, b, h, fs) => {
        if (b.num <= 0) return;
        const cue = w.cue();
        if (!cue?.onTable) return;
        pull(b, cue.x, cue.y, 0.0035 * fs, h, { range: 0.7, soft: 0.02 });
      });
      c.music('spooky');
      c.mood({ color: '#e0c8ff', intensity: 0.85 });
      const q = new THREE.Quaternion();
      const m4 = new THREE.Matrix4();
      c.on('frame', () => {
        const cue = c.world.cue();
        if (!cue) return;
        const target = new THREE.Vector3(cue.x, cue.r, -cue.y);
        for (const b of c.world.balls) {
          if (b.num <= 0 || !b.onTable) continue;
          const it = c.r.balls.items.get(b.id);
          if (!it) continue;
          const pos = it.mesh.position;
          m4.lookAt(target, pos, new THREE.Vector3(0, 1, 0));
          q.setFromRotationMatrix(m4);
          it.mesh.quaternion.slerp(q, 0.2);
        }
      });
    },
  },
  {
    id: 'emoji_balls',
    name: 'Emoji Party',
    icon: '😂',
    rarity: 'common',
    tags: ['skin'],
    desc: 'Every ball becomes an emoji. Solids are 😃, stripes are 😎, the 8 is 💀.',
    apply(c) {
      const solid = emojiTex('😃', '#ffd23f');
      const stripe = emojiTex('😎', '#ff9f1c');
      const eight = emojiTex('💀', '#2a2a2a');
      const cue = emojiTex('🙂', '#ffffff');
      c.skin(() => true, (b) => physMat({ map: b.num === 0 ? cue : b.num === 8 ? eight : b.num <= 7 ? solid : stripe, roughness: 0.25, clearcoat: 1 }));
      c.on('collide', (a, b, s) => s > 1.5 && c.fx.text(a.x, a.y, ['😵', '😱', '🤯', '😤'][Math.floor(Math.random() * 4)]));
    },
  },
  {
    id: 'hamster',
    name: 'Hamster Ball',
    icon: '🐹',
    rarity: 'common',
    tags: ['skin'],
    desc: 'A hamster lives in your cue ball. After the shot it keeps running for a bit!',
    apply(c) {
      c.skin(isCue, () => physMat({ color: '#ffffff', roughness: 0, transmission: 0.95, thickness: 0.005, transparent: true, opacity: 0.6, clearcoat: 1 }));
      const ham = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(R * 0.55, 16, 12), physMat({ color: '#e0a060', roughness: 0.8, sheen: 1, sheenColor: new THREE.Color('#fff0d0') }));
      body.scale.set(1.25, 0.9, 0.9);
      const head = new THREE.Mesh(new THREE.SphereGeometry(R * 0.32, 12, 10), body.material);
      head.position.x = R * 0.55;
      head.position.y = R * 0.12;
      const earL = new THREE.Mesh(new THREE.SphereGeometry(R * 0.1, 8, 6), physMat({ color: '#ffb0b0' }));
      earL.position.set(R * 0.55, R * 0.42, R * 0.15);
      const earR = earL.clone();
      earR.position.z = -R * 0.15;
      ham.add(body, head, earL, earR);
      c.add(ham);
      c.hook('strike', (w, b) => b.num === 0 && (w.data.hamT = 2.4));
      c.force((w, b, h) => {
        if (b.num !== 0 || !(w.data.hamT > 0)) return;
        w.data.hamT -= h;
        const s = Math.hypot(b.vx, b.vy);
        if (s > 0.02 && s < 0.6) {
          b.vx += (b.vx / s) * 0.35 * h;
          b.vy += (b.vy / s) * 0.35 * h;
        }
      });
      c.on('frame', () => {
        const b = c.world.cue();
        ham.visible = !!b?.onTable;
        if (!b) return;
        ham.position.set(b.x, b.r * 0.62, -b.y);
        const s = Math.hypot(b.vx, b.vy);
        if (s > 0.02) ham.rotation.y = Math.atan2(b.vy, b.vx);
        ham.position.y += Math.abs(Math.sin(c.time * 20)) * 0.004 * Math.min(1, s * 3);
      });
    },
  },
  {
    id: 'superstar',
    name: 'Superstar',
    icon: '⭐',
    rarity: 'legendary',
    tags: ['skin', 'music'],
    desc: 'INVINCIBLE! Your cue ball cannot scratch and hits 40% harder. Rainbow power!',
    apply(c) {
      c.hook('pot', (w, b, p) => {
        if (b.num !== 0) return;
        b.x = p.x - p.dirX * 0.12;
        b.y = p.y - p.dirY * 0.12;
        const sp = w.findFreeSpot(b.x, b.y, b.r, b.id);
        b.x = sp.x;
        b.y = sp.y;
        b.vx = -b.vx * 0.6;
        b.vy = -b.vy * 0.6;
        if (!w.isSim) {
          c.fx.burst(b.x, b.y, '#ffe600', 30, 1);
          c.audio.boing();
          c.fx.text(b.x, b.y, 'INVINCIBLE!');
        }
        return false;
      });
      c.hook('collide', (w, a, b) => {
        const cue = a.num === 0 ? a : b.num === 0 ? b : null;
        if (!cue) return;
        const o = cue === a ? b : a;
        o.vx *= 1.4;
        o.vy *= 1.4;
      });
      const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1, roughness: 0.2 });
      c.skin(isCue, () => mat);
      c.trail(0, { rainbow: true, width: R * 2, length: 50 });
      c.music('retro');
      c.bloom(0.8, 1.15);
      c.on('frame', (dt) => {
        mat.emissive.setHSL((c.time * 1.5) % 1, 1, 0.5);
        const b = c.world.cue();
        if (b?.onTable && Math.random() < dt * 30) c.fx.emit({ x: b.x, y: b.y, z: b.r, color: ['#ffe600', '#ff2bd6', '#00e5ff'], count: 1, speed: 0.4, life: 0.5, size: 0.015, gravity: 0, radius: b.r });
      });
    },
  },
  {
    id: 'stun_gun',
    name: 'Stun Gun',
    icon: '⚡',
    rarity: 'common',
    tags: [],
    desc: 'The cue ball stops DEAD on its first contact. Perfect stop shots, zap!',
    apply(c) {
      c.hook('strike', (w) => (w.data.stunned = false));
      c.hook('collide', (w, a, b) => {
        if (w.data.stunned) return;
        const cue = a.num === 0 ? a : b.num === 0 ? b : null;
        if (!cue) return;
        w.data.stunned = true;
        cue.vx = cue.vy = cue.wx = cue.wy = cue.wz = 0;
        if (!w.isSim) {
          c.audio.zap();
          c.fx.lightning(cue.x - 0.08, cue.y, R, cue.x + 0.08, cue.y, R, '#9fe8ff', 8, 0.04, 0.2, 0.006);
          c.fx.burst(cue.x, cue.y, '#9fe8ff', 20, 0.8);
        }
      });
    },
  },
  {
    id: 'split_shot',
    name: 'Split Shot',
    icon: '🔱',
    rarity: 'epic',
    tags: [],
    desc: 'On first contact your cue ball splits into three plasma balls that fan out!',
    apply(c) {
      c.hook('strike', (w) => (w.data.split = false));
      c.hook('collide', (w, a, b) => {
        if (w.data.split) return;
        const cue = a.num === 0 ? a : b.num === 0 ? b : null;
        if (!cue) return;
        w.data.split = true;
        const s = Math.max(1.2, Math.hypot(cue.vx, cue.vy) + 1.2);
        const base = Math.atan2(cue.vy, cue.vx) + Math.PI;
        for (const d of [-0.5, 0.5]) {
          const ang = base + d;
          const x = cue.x + Math.cos(ang) * cue.r * 2.3;
          const y = cue.y + Math.sin(ang) * cue.r * 2.3;
          if (!w.isFree(x, y, R * 0.8)) continue;
          const nb = w.addBall(-1, x, y, { tag: 'clone', temp: true, r: R * 0.8, m: 0.8, color: '#7df9ff' });
          nb.vx = Math.cos(ang) * s;
          nb.vy = Math.sin(ang) * s;
        }
        if (!w.isSim) {
          c.audio.laser();
          c.fx.burst(cue.x, cue.y, '#7df9ff', 30, 1.2);
        }
      });
      c.on('frame', () => {
        for (const b of c.world.balls) if (b.tag === 'clone' && !c.fx.trails.has(b.id)) c.fx.trail(b.id, { color: '#7df9ff', width: R * 1.2, length: 28 });
      });
      c.on('shotEnd', () => {
        const w = c.match.world;
        for (const b of w.balls.filter((x) => x.tag === 'clone')) {
          c.fx.removeTrail(b.id);
          if (b.onTable) c.fx.burst(b.x, b.y, '#7df9ff', 12, 0.5);
          w.removeBall(b.id);
        }
      });
      c.onDispose(() => {
        const w = c.match.world;
        w.balls = w.balls.filter((x) => x.tag !== 'clone');
      });
    },
  },
  {
    id: 'multiball',
    name: 'Multiball',
    icon: '🎱',
    rarity: 'legendary',
    tags: [],
    desc: 'THREE cue balls fire at once! The plasma twins vanish after the shot (no fouls for them).',
    apply(c) {
      c.hook('strike', (w, b) => {
        if (b.num !== 0) return;
        const s = Math.hypot(b.vx, b.vy) || 1;
        const px = -b.vy / s;
        const py = b.vx / s;
        for (const side of [-1, 1]) {
          const x = b.x + px * side * R * 2.4;
          const y = b.y + py * side * R * 2.4;
          if (!w.isFree(x, y, R)) continue;
          const nb = w.addBall(-1, x, y, { tag: 'clone', temp: true, color: side < 0 ? '#ff4fd8' : '#2ee6ff' });
          nb.vx = b.vx;
          nb.vy = b.vy;
        }
      });
      c.on('frame', () => {
        for (const b of c.world.balls) if (b.tag === 'clone' && !c.fx.trails.has(b.id)) c.fx.trail(b.id, { color: b.color, width: R * 1.4, length: 30 });
      });
      c.on('shot', () => {
        c.audio.laser();
        c.fx.flash('#ffffff', 0.15);
      });
      c.on('shotEnd', () => {
        const w = c.match.world;
        for (const b of w.balls.filter((x) => x.tag === 'clone')) {
          c.fx.removeTrail(b.id);
          if (b.onTable) c.fx.burst(b.x, b.y, b.color, 14, 0.6);
          w.removeBall(b.id);
        }
      });
      c.onDispose(() => {
        const w = c.match.world;
        w.balls = w.balls.filter((x) => x.tag !== 'clone');
      });
    },
  },
  {
    id: 'dynamite_cue',
    name: 'Dynamite Cue',
    icon: '🧨',
    rarity: 'epic',
    tags: [],
    desc: 'Your cue ball EXPLODES on its first hit, blasting nearby balls everywhere.',
    apply(c) {
      c.hook('strike', (w) => (w.data.boom = false));
      c.hook('collide', (w, a, b) => {
        if (w.data.boom) return;
        const cue = a.num === 0 ? a : b.num === 0 ? b : null;
        if (!cue) return;
        w.data.boom = true;
        radialImpulse(w, cue.x, cue.y, 0.42, 2.1, { except: cue.id, up: 0.4 });
        cue.vx *= 0.2;
        cue.vy *= 0.2;
        if (!w.isSim) {
          c.fx.explosion(cue.x, cue.y, 1);
          c.audio.boom(1);
          c.match.app.haptic(120);
        }
      });
      const fuse = c.add(sprite('#ffb000', 0.05, 1));
      c.on('frame', () => {
        const cue = c.world.cue();
        fuse.visible = !!cue?.onTable && !c.world.data.boom;
        if (cue) fuse.position.set(cue.x, cue.r * 2.1 + cue.z, -cue.y);
        fuse.scale.setScalar(0.04 + Math.random() * 0.03);
        if (fuse.visible && Math.random() < 0.5) c.fx.emit({ x: cue.x, y: cue.y, z: cue.r * 2.1, color: '#ffcc55', count: 1, speed: 0.3, life: 0.3, size: 0.006, gravity: 2, up: 1 });
      });
      c.skin(isCue, () => physMat({ color: '#d4161c', roughness: 0.4, clearcoat: 0.6 }));
    },
  },
  {
    id: 'chain_reaction',
    name: 'Chain Reaction',
    icon: '🎆',
    rarity: 'legendary',
    tags: [],
    desc: 'EVERY hard collision triggers a firework explosion. One shot, total mayhem.',
    apply(c) {
      c.hook('collide', (w, a, b, s) => {
        if (s < 1.1) return;
        const cd = (w.data.crCd ||= {});
        const key = `${Math.min(a.id, b.id)}_${Math.max(a.id, b.id)}`;
        if ((cd[key] ?? -9) > w.time - 0.4) return;
        cd[key] = w.time;
        const x = (a.x + b.x) / 2;
        const y = (a.y + b.y) / 2;
        radialImpulse(w, x, y, 0.2, 0.75, { up: 0.25 });
        if (!w.isSim) {
          const col = ['#ff2bd6', '#00e5ff', '#ffe600', '#7dff1a', '#ff6a00'][Math.floor(Math.random() * 5)];
          c.fx.emit({ x, y, z: 0.05, color: [col, '#ffffff'], count: 50, speed: 1.6, life: 0.9, size: 0.014, sizeEnd: 0.004, gravity: 2, up: 2, intensity: 1.8 });
          c.fx.shockwave(x, y, col, 0.22, 0.4);
          c.audio.boom(0.35);
          c.fx.shake(0.008);
        }
      });
    },
  },
  {
    id: 'bomb_ball',
    name: 'Ticking Bomb',
    icon: '💣',
    rarity: 'rare',
    tags: [],
    desc: 'A bomb ball sits on the table. Touch it and it detonates one second later!',
    apply(c) {
      const sp = c.randomSpot(R, 0.25);
      const bomb = c.ball(-1, sp.x, sp.y, { tag: 'bomb', m: 1.5, mat: physMat({ color: '#141414', roughness: 0.3, clearcoat: 1, metalness: 0.4 }) });
      const bid = bomb.id;
      c.hook('collide', (w, a, b) => {
        if (w.data.bombT != null) return;
        if (a.id === bid || b.id === bid) w.data.bombT = w.time + 1;
      });
      c.hook('step', (w) => {
        if (w.data.bombT == null || w.data.bombDone) return;
        if (w.time >= w.data.bombT) {
          w.data.bombDone = true;
          const bb = w.ball(bid);
          if (!bb || !bb.onTable) return;
          radialImpulse(w, bb.x, bb.y, 0.5, 2.6, { except: bid, up: 0.5 });
          bb.onTable = false;
          if (!w.isSim) {
            c.fx.explosion(bb.x, bb.y, 1.3);
            c.audio.boom(1.2);
            c.match.app.haptic(150);
          }
        }
      });
      const fuse = c.add(sprite('#ffb000', 0.06, 1));
      c.on('frame', () => {
        const b = c.world.ball(bid);
        fuse.visible = !!b?.onTable;
        if (!b) return;
        fuse.position.set(b.x, b.r * 2.2 + b.z, -b.y);
        const lit = c.world.data.bombT != null;
        fuse.scale.setScalar((lit ? 0.09 : 0.04) + Math.random() * 0.03);
        if (lit && Math.random() < 0.6) {
          c.fx.emit({ x: b.x, y: b.y, z: b.r * 2.2, color: '#ffcc55', count: 2, speed: 0.5, life: 0.3, size: 0.008, gravity: 2, up: 1 });
          if (Math.random() < 0.15) c.audio.tick(2);
        }
      });
    },
  },
  {
    id: 'golden_ball',
    name: 'Golden Ball',
    icon: '🥇',
    rarity: 'rare',
    tags: [],
    desc: 'A golden ball appears. Pot it to instantly sink one of YOUR balls — plus bonus coins!',
    apply(c) {
      const sp = c.randomSpot(R, 0.2);
      const gb = c.ball(-1, sp.x, sp.y, { tag: 'gold', mat: physMat({ color: '#ffcc33', metalness: 1, roughness: 0.15, clearcoat: 1, emissive: '#3a2400', emissiveIntensity: 0.5 }) });
      const halo = c.add(sprite('#ffd23f', 0.14, 0.7));
      c.on('frame', (dt) => {
        const b = c.world.ball(gb.id);
        halo.visible = !!b?.onTable;
        if (!b?.onTable) return;
        halo.position.set(b.x, b.r + b.z, -b.y);
        if (Math.random() < dt * 15) c.fx.emit({ x: b.x, y: b.y, z: b.r, color: ['#fff2a8', '#ffd23f'], count: 1, speed: 0.2, life: 0.6, size: 0.01, gravity: -0.4, radius: b.r });
      });
      c.on('pot', (b, pk) => {
        if (b.tag !== 'gold') return;
        const m = c.match;
        const g = m.rules.groups[m.current];
        const mine = c.world.balls.filter((x) => x.onTable && x.num > 0 && x.num !== 8 && (!g || groupOf(x.num) === g));
        c.fx.confetti(pk.x, pk.y, 60);
        c.audio.levelUp();
        m.stats[m.current].style += 60;
        if (!m.players[m.current].isAI) m.app.progression.addCoinsSilent(60);
        c.fx.text(pk.x, pk.y, 'GOLDEN! +60');
        if (mine.length) {
          const t = mine[Math.floor(Math.random() * mine.length)];
          c.fx.lightning(pk.x, pk.y, 0.3, t.x, t.y, R, '#ffd23f', 10, 0.04, 0.4, 0.012);
          setTimeout(() => m.forcePot(t), 300);
        }
      });
    },
  },
  {
    id: 'pucks',
    name: 'Air Hockey',
    icon: '🏒',
    rarity: 'rare',
    tags: ['skin', 'felt'],
    desc: 'Balls become air hockey pucks gliding on a cushion of air. Zero friction, bouncy rails.',
    apply(c) {
      c.param('slide', 0.02);
      c.param('roll', 0.002);
      c.param('drag', 0.18);
      c.param('cushionE', 0.92);
      c.param('maxShotTime', 10);
      const geo = new THREE.CylinderGeometry(R, R, R * 0.9, 32);
      geo.translate(0, -R * 0.55, 0);
      c.geometry(() => true, geo);
      const tex = makeCanvasTexture(512, 256, (g, w, h) => {
        g.fillStyle = '#e8f4ff';
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(40,80,140,0.25)';
        for (let x = 8; x < w; x += 16) for (let y = 8; y < h; y += 16) {
          g.beginPath();
          g.arc(x, y, 2.2, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = '#d4161c';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(w / 2, 0);
        g.lineTo(w / 2, h);
        g.stroke();
        g.strokeStyle = '#1a4fd4';
        g.beginPath();
        g.arc(w / 2, h / 2, 60, 0, Math.PI * 2);
        g.stroke();
      });
      c.feltMaterial(physMat({ map: tex, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }));
      // keep pucks flat: cancel rolling rotation
      c.on('frame', () => {
        for (const it of c.r.balls.items.values()) {
          const b = c.world.ball(it.id);
          if (!b) continue;
          it.mesh.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (it.yaw = (it.yaw || 0) + b.wz * 0.002));
        }
      });
    },
  },
];
