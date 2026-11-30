// Table, zone, obstacle and pocket mutators.
import { THREE, R, HX, HY, glow, glowT, physMat, sprite, disc, ring, plane, at, radialImpulse, pull, inRect, zoneTex, chevronTex, MATS } from './helpers.js';
import { makeCanvasTexture } from '../render/textures.js';
import { CUSHION_H } from '../physics/table.js';

const rnd = (a, b) => a + Math.random() * (b - a);

function bumperMesh(color) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.03, 32), physMat({ color: '#e8e8f0', metalness: 0.8, roughness: 0.2 }));
  base.position.y = 0.015;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.04, 32), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2, roughness: 0.3 }));
  cap.position.y = 0.045;
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.04, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), physMat({ color: '#ffffff', roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.8 }));
  top.position.y = 0.065;
  top.scale.y = 0.5;
  g.add(base, cap, top);
  g.userData.cap = cap;
  return g;
}

function barrierMesh(c, x1, y1, x2, y2, color = '#ff2d55') {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.07), glowT(color, 1.8, 0.55));
  m.position.set((x1 + x2) / 2, 0.035, -(y1 + y2) / 2);
  m.rotation.y = Math.atan2(y2 - y1, x2 - x1);
  return c.add(m);
}

export default [
  {
    id: 'pac_table',
    name: 'Pac-Table',
    icon: '👾',
    rarity: 'legendary',
    tags: ['table', 'felt', 'mood'],
    desc: 'The cushions are gone! Balls that leave one side warp to the opposite side.',
    apply(c) {
      c.world.wrap = true;
      c.onDispose(() => (c.match.world.wrap = false));
      const tex = makeCanvasTexture(1024, 512, (g, w, h) => {
        g.fillStyle = '#05050f';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffcf9e';
        for (let x = 40; x < w; x += 48) for (let y = 40; y < h; y += 48) g.fillRect(x - 3, y - 3, 6, 6);
        g.strokeStyle = '#2346ff';
        g.lineWidth = 6;
        g.strokeRect(14, 14, w - 28, h - 28);
      });
      c.feltMaterial(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.8 }));
      c.cushionMaterial((m) => {
        m.color.set('#0b1450');
        m.emissive.set('#2346ff');
        m.emissiveIntensity = 1.4;
      });
      c.mood({ intensity: 0.5, color: '#9fb4ff' });
      c.bloom(0.9, 1.05);
      c.music('retro');
      c.hook('oob', () => false);
      c.on('frame', () => {
        const evs = c.world.events;
        void evs;
      });
      let lastWrap = 0;
      c.hook('step', (w) => {
        if (w.isSim) return;
        for (const e of w.events) if (e.t === 'wrap' && c.time - lastWrap > 0.15) {
          lastWrap = c.time;
          c.audio.tone(600, 0.08, { type: 'square', vol: 0.06 });
          c.audio.tone(450, 0.08, { type: 'square', vol: 0.06, delay: 0.08 });
          const b = w.ball(e.b);
          if (b) c.fx.burst(b.x, b.y, '#ffe600', 16, 0.8);
        }
      });
    },
  },
  {
    id: 'blink_rails',
    name: 'Blink Rails',
    icon: '✨',
    rarity: 'rare',
    tags: [],
    desc: 'Any ball that touches a cushion teleports to a random spot — same speed, same direction.',
    apply(c) {
      c.hook('cushion', (w, b, s) => {
        if (s < 0.25 || b.frozen) return;
        const ox = b.x;
        const oy = b.y;
        const sp = w.randomFreeSpot(b.r, 0.15, w.rng);
        b.x = sp.x;
        b.y = sp.y;
        if (!w.isSim) {
          c.fx.emit({ x: ox, y: oy, color: '#d58bff', count: 20, speed: 0.6, life: 0.5, size: 0.015 });
          c.fx.emit({ x: b.x, y: b.y, color: '#ffffff', count: 20, speed: 0.6, life: 0.5, size: 0.015 });
          c.fx.shockwave(b.x, b.y, '#d58bff', 0.1, 0.3);
          c.audio.tone(1400, 0.15, { type: 'sine', vol: 0.12, slide: 400 });
        }
      });
    },
  },
  {
    id: 'conveyor',
    name: 'Conveyor Belts',
    icon: '🏭',
    rarity: 'rare',
    tags: [],
    desc: 'Two factory conveyor belts drag balls in opposite directions.',
    apply(c) {
      const belts = [
        { y: 0.24, v: 0.9 },
        { y: -0.24, v: -0.9 },
      ];
      const bw = 0.2;
      c.force((w, b, h, fs) => {
        if (b.z > 0.002) return;
        for (const bt of belts) {
          if (Math.abs(b.y - bt.y) < bw / 2) {
            b.vx += (bt.v - b.vx) * 2.2 * h * fs;
          }
        }
      });
      const tex = chevronTex('#ffd23f');
      for (const bt of belts) {
        const t = tex.clone();
        t.repeat.set(14, 1);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.needsUpdate = true;
        const base = plane(2 * HX, bw, new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.6, metalness: 0.4 }), 0.0009);
        at(base, 0, bt.y, 0.0009);
        c.add(base);
        const m = plane(2 * HX, bw, new THREE.MeshBasicMaterial({ map: t, transparent: true, color: new THREE.Color(1.4, 1.2, 0.4), depthWrite: false }), 0.0016);
        at(m, 0, bt.y, 0.0016);
        if (bt.v < 0) m.rotation.y = Math.PI;
        c.add(m);
        c.on('frame', (dt) => (t.offset.x -= dt * 0.9 * 7 / (2 * HX)));
      }
    },
  },
  {
    id: 'black_ice',
    name: 'Black Ice & Bunkers',
    icon: '🧊',
    rarity: 'common',
    tags: [],
    desc: 'Slippery ice patches and sticky sand bunkers are scattered across the felt.',
    apply(c) {
      const zones = [];
      for (let i = 0; i < 5; i++) {
        const sp = c.randomSpot(0.12, 0.2);
        zones.push({ x: sp.x, y: sp.y, r: 0.1 + Math.random() * 0.06, ice: i < 3 });
      }
      c.force((w, b) => {
        let f = 1;
        for (const z of zones) if ((b.x - z.x) ** 2 + (b.y - z.y) ** 2 < z.r * z.r) f = z.ice ? 0.06 : 5;
        b.fric = f;
      });
      c.onDispose(() => c.match.world.balls.forEach((b) => (b.fric = 1)));
      for (const z of zones) {
        const tex = z.ice ? zoneTex('rgba(210,240,255,0.75)', 'rgba(150,210,255,0.55)', 'rgba(255,255,255,0.9)') : zoneTex('rgba(230,200,140,0.95)', 'rgba(200,165,100,0.9)', 'rgba(160,120,70,0.9)');
        const m = disc(z.r, new THREE.MeshPhysicalMaterial({ map: tex, transparent: true, roughness: z.ice ? 0.05 : 1, clearcoat: z.ice ? 1 : 0, depthWrite: false }));
        at(m, z.x, z.y, 0.0012);
        c.add(m);
      }
    },
  },
  {
    id: 'boost_pads',
    name: 'Boost Pads',
    icon: '⚡',
    rarity: 'rare',
    tags: [],
    desc: 'Glowing speed pads launch any ball that rolls over them. Nyoom!',
    apply(c) {
      const pads = [];
      for (let i = 0; i < 4; i++) {
        const sp = c.randomSpot(0.1, 0.2);
        const a = Math.random() * Math.PI * 2;
        pads.push({ x: sp.x, y: sp.y, a, dx: Math.cos(a), dy: Math.sin(a), s: 0.16 });
      }
      c.force((w, b, h, fs) => {
        if (b.z > 0.002) return;
        for (const p of pads) {
          const lx = (b.x - p.x) * p.dx + (b.y - p.y) * p.dy;
          const ly = -(b.x - p.x) * p.dy + (b.y - p.y) * p.dx;
          if (Math.abs(lx) < p.s / 2 && Math.abs(ly) < p.s * 0.35) {
            const along = b.vx * p.dx + b.vy * p.dy;
            if (along < 3.2) {
              b.vx += p.dx * 22 * h * fs;
              b.vy += p.dy * 22 * h * fs;
            }
          }
        }
      });
      const tex = chevronTex('#00e5ff');
      pads.forEach((p) => {
        const t = tex.clone();
        t.needsUpdate = true;
        t.repeat.set(2, 1);
        const base = plane(p.s, p.s * 0.7, new THREE.MeshBasicMaterial({ color: '#06202a', transparent: true, opacity: 0.85, depthWrite: false }), 0.0011);
        const m = plane(p.s, p.s * 0.7, new THREE.MeshBasicMaterial({ map: t, transparent: true, color: new THREE.Color(0.4, 1.8, 2.2), depthWrite: false, blending: THREE.AdditiveBlending }), 0.0018);
        for (const x of [base, m]) {
          at(x, p.x, p.y, x.position.y);
          x.rotation.y = p.a;
          c.add(x);
        }
        c.on('frame', (dt) => (t.offset.x -= dt * 1.5));
      });
      const inside = new Set();
      c.on('frame', () => {
        for (const b of c.world.balls) {
          if (!b.onTable) continue;
          const on = pads.some((p) => Math.abs((b.x - p.x) * p.dx + (b.y - p.y) * p.dy) < p.s / 2 && Math.abs(-(b.x - p.x) * p.dy + (b.y - p.y) * p.dx) < p.s * 0.35);
          if (on && !inside.has(b.id)) {
            c.audio.whoosh(true);
            c.fx.emit({ x: b.x, y: b.y, color: '#00e5ff', count: 16, speed: 0.8, life: 0.4, size: 0.015 });
          }
          if (on) inside.add(b.id);
          else inside.delete(b.id);
        }
      });
    },
  },
  {
    id: 'trampolines',
    name: 'Trampolines',
    icon: '🤸',
    rarity: 'rare',
    tags: [],
    desc: 'Trampolines on the table fling balls high into the air — over other balls!',
    apply(c) {
      c.param('railCatch', true);
      const pads = [];
      for (let i = 0; i < 3; i++) {
        const sp = c.randomSpot(0.09, 0.25);
        pads.push({ x: sp.x, y: sp.y, r: 0.075 });
      }
      c.hook('step', (w) => {
        for (const b of w.balls) {
          if (!b.onTable || b.z > 0.001 || b.vz > 0) continue;
          const s = Math.hypot(b.vx, b.vy);
          if (s < 0.25) continue;
          for (const p of pads) {
            if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < p.r * p.r) {
              b.vz = 1.1 + s * 0.25;
              if (!w.isSim) {
                c.audio.boing();
                c.fx.shockwave(p.x, p.y, '#7dff7a', 0.12, 0.3);
              }
            }
          }
        }
      });
      for (const p of pads) {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.TorusGeometry(p.r, 0.008, 12, 48), physMat({ color: '#1fd17a', metalness: 0.3, roughness: 0.3 }));
        frame.rotation.x = Math.PI / 2;
        frame.position.y = 0.008;
        const mat = new THREE.Mesh(new THREE.CircleGeometry(p.r, 40).rotateX(-Math.PI / 2), physMat({ color: '#111', roughness: 0.6 }));
        mat.position.y = 0.006;
        g.add(frame, mat);
        at(g, p.x, p.y, 0);
        c.add(g);
      }
    },
  },
  {
    id: 'portals',
    name: 'Portals',
    icon: '🌀',
    rarity: 'epic',
    tags: [],
    desc: 'Two linked portals. Roll into orange, pop out of blue — with all your speed.',
    apply(c) {
      const a = c.randomSpot(0.06, 0.25);
      let b = c.randomSpot(0.06, 0.25);
      for (let i = 0; i < 20 && Math.hypot(a.x - b.x, a.y - b.y) < 0.8; i++) b = c.randomSpot(0.06, 0.25);
      const P = [
        { x: a.x, y: a.y, col: '#ff8a1a' },
        { x: b.x, y: b.y, col: '#1aa3ff' },
      ];
      const pr = 0.05;
      c.hook('step', (w) => {
        for (const ball of w.balls) {
          if (!ball.onTable || ball.portalCd > 0 || ball.z > 0.02) continue;
          for (let i = 0; i < 2; i++) {
            const p = P[i];
            if ((ball.x - p.x) ** 2 + (ball.y - p.y) ** 2 < (pr * 0.8) ** 2) {
              const q = P[1 - i];
              const s = Math.hypot(ball.vx, ball.vy) || 1;
              ball.x = q.x + (ball.vx / s) * (pr + ball.r + 0.005);
              ball.y = q.y + (ball.vy / s) * (pr + ball.r + 0.005);
              ball.portalCd = 0.35;
              if (!w.isSim) {
                c.audio.tone(900, 0.25, { type: 'sine', vol: 0.12, slide: 200 });
                c.fx.emit({ x: q.x, y: q.y, color: q.col, count: 24, speed: 0.9, life: 0.5, size: 0.016 });
                c.fx.shockwave(q.x, q.y, q.col, 0.12, 0.35);
              }
              break;
            }
          }
        }
      });
      for (const p of P) {
        const g = new THREE.Group();
        const hole = disc(pr, new THREE.MeshBasicMaterial({ color: '#000' }), 0.0012);
        const r1 = ring(pr, pr + 0.012, glowT(p.col, 2.4, 0.95), 0.002);
        const swirl = new THREE.Mesh(
          new THREE.CircleGeometry(pr, 48).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            map: makeCanvasTexture(256, 256, (g2, w2, h2) => {
              g2.translate(w2 / 2, h2 / 2);
              for (let i = 0; i < 200; i++) {
                g2.rotate(0.15);
                g2.fillStyle = `${p.col}${Math.floor(Math.random() * 180 + 60).toString(16)}`;
                g2.fillRect(i * 0.5, 0, 4, 2);
              }
            }),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        swirl.position.y = 0.0016;
        g.add(hole, r1, swirl);
        at(g, p.x, p.y, 0);
        c.add(g);
        const s = sprite(p.col, 0.25, 0.6);
        s.position.set(p.x, 0.03, -p.y);
        c.add(s);
        c.on('frame', (dt) => {
          swirl.rotation.y -= dt * 4;
          if (Math.random() < dt * 20) c.fx.emit({ x: p.x, y: p.y, z: 0.005, color: p.col, count: 1, speed: 0.3, life: 0.6, size: 0.012, gravity: -0.6, radius: pr });
        });
      }
    },
  },
  {
    id: 'black_hole',
    name: 'Black Hole',
    icon: '🕳️',
    rarity: 'legendary',
    tags: ['post'],
    desc: 'A black hole opens on the table. It pulls everything in — swallowed balls count as potted!',
    apply(c) {
      const sp = c.randomSpot(0.1, 0.32);
      const bh = c.pocket({ x: sp.x, y: sp.y, r: 0.048, hole: true, kind: 'blackhole' });
      c.force((w, b, h, fs) => pull(b, bh.x, bh.y, 0.05 * fs, h, { range: 0.85, soft: 0.002 }));
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.046, 32, 16), new THREE.MeshBasicMaterial({ color: '#000' }));
      core.position.y = 0.022;
      core.renderOrder = 4;
      const diskTex = makeCanvasTexture(512, 512, (g2, w, h) => {
        const grd = g2.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        grd.addColorStop(0, 'rgba(0,0,0,0)');
        grd.addColorStop(0.2, 'rgba(0,0,0,0)');
        grd.addColorStop(0.235, 'rgba(255,250,235,1)');
        grd.addColorStop(0.3, 'rgba(255,190,110,0.9)');
        grd.addColorStop(0.5, 'rgba(255,90,30,0.45)');
        grd.addColorStop(0.75, 'rgba(150,30,140,0.18)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g2.fillStyle = grd;
        g2.fillRect(0, 0, w, h);
        g2.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 70; i++) {
          g2.strokeStyle = `rgba(0,0,0,${Math.random() * 0.6})`;
          g2.lineWidth = Math.random() * 6;
          g2.beginPath();
          g2.arc(w / 2, h / 2, w * (0.25 + Math.random() * 0.25), Math.random() * 6, Math.random() * 6);
          g2.stroke();
        }
      });
      const diskMat = new THREE.MeshBasicMaterial({ map: diskTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(1.3, 1.05, 0.95) });
      const disk = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36).rotateX(-Math.PI / 2), diskMat);
      disk.position.y = 0.018;
      const disk2 = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), diskMat);
      disk2.position.y = 0.02;
      g.add(core, disk, disk2);
      at(g, bh.x, bh.y, 0);
      c.add(g);
      c.add(at(sprite('#7a2bff', 0.34, 0.18), bh.x, bh.y, 0.01));
      c.bloom(0.6, 1.3);
      c.audio.rumble(1.5);
      c.fx.shake(0.03);
      c.post('uWarp', new THREE.Vector4(0.5, 0.5, 1, 0.05));
      c.on('frame', (dt) => {
        disk.rotation.y += dt * 2.2;
        disk2.lookAt(c.r.camera.position);
        disk2.rotation.z += dt;
        const p = c.r.project(bh.x, bh.y, 0.02);
        c.r.fxU.uWarp.value.set(p.x / c.r.width, 1 - p.y / c.r.height, 1, 0.045);
        if (Math.random() < dt * 40) {
          const a = Math.random() * Math.PI * 2;
          const rr = 0.25 + Math.random() * 0.2;
          c.fx.emit({ x: bh.x + Math.cos(a) * rr, y: bh.y + Math.sin(a) * rr, z: 0.01, dir: [-Math.sin(a) - Math.cos(a) * 0.8, Math.cos(a) - Math.sin(a) * 0.8], spread: 0.05, color: ['#ffb060', '#ff5fd0'], count: 1, speed: 0.5, life: 0.7, size: 0.012, gravity: 0, drag: 0 });
        }
      });
      c.on('pot', (b, pk) => {
        if (pk !== bh && pk.id !== bh.id) return;
        c.fx.shockwave(bh.x, bh.y, '#ff9a3a', 0.5, 0.6);
        c.fx.flash('#ffffff', 0.25);
        c.audio.boom(0.6);
        c.fx.text(bh.x, bh.y, 'SPAGHETTIFIED!');
      });
    },
  },
  {
    id: 'white_hole',
    name: 'White Hole',
    icon: '☀️',
    rarity: 'rare',
    tags: [],
    desc: 'A white hole in the centre blasts every ball outward.',
    apply(c) {
      c.force((w, b, h, fs) => {
        const d2 = b.x * b.x + b.y * b.y + 0.01;
        const d = Math.sqrt(d2);
        if (d > 0.9) return;
        const k = (0.035 / d2) * fs;
        b.vx += (b.x / d) * k * h;
        b.vy += (b.y / d) * k * h;
      });
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.04, 24, 16), glow('#ffffff', 6));
      core.position.y = 0.06;
      c.add(core);
      c.add(at(sprite('#fff6d0', 0.8, 0.6), 0, 0, 0.06));
      c.bloom(1.0, 1.05);
      c.on('frame', (dt) => {
        if (Math.random() < dt * 40) {
          const a = Math.random() * Math.PI * 2;
          c.fx.emit({ x: Math.cos(a) * 0.05, y: Math.sin(a) * 0.05, z: 0.02, dir: [Math.cos(a), Math.sin(a)], spread: 0.05, color: '#fff3c0', count: 1, speed: 1.2, life: 0.6, size: 0.012, gravity: 0, drag: 0 });
        }
      });
    },
  },
  {
    id: 'tornado',
    name: 'Tornado',
    icon: '🌪️',
    rarity: 'epic',
    tags: [],
    desc: 'A tornado touches down mid-table, whipping balls around in a vortex.',
    apply(c) {
      const T = { x: c.rng.range(-0.4, 0.4), y: c.rng.range(-0.15, 0.15) };
      c.force((w, b, h, fs) => {
        const tx = T.x + Math.sin(w.time * 0.7) * 0.25;
        const ty = T.y + Math.cos(w.time * 0.9) * 0.12;
        const dx = b.x - tx;
        const dy = b.y - ty;
        const d = Math.hypot(dx, dy) + 0.04;
        if (d > 0.6) return;
        const k = (0.32 / d) * fs * (1 - d / 0.6);
        b.vx += (-dy / d) * k * h - (dx / d) * k * 0.25 * h;
        b.vy += (dx / d) * k * h - (dy / d) * k * 0.25 * h;
      });
      const parts = [];
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06 + i * 0.07, 0.03 + i * 0.04, 0.25, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#c9d6e8', transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
        m.position.y = 0.13 + i * 0.22;
        parts.push(c.add(m));
      }
      c.on('frame', (dt) => {
        const w = c.world;
        const tx = T.x + Math.sin(w.time * 0.7) * 0.25;
        const ty = T.y + Math.cos(w.time * 0.9) * 0.12;
        parts.forEach((m, i) => {
          m.position.x = tx + Math.sin(c.time * 3 + i) * 0.02 * i;
          m.position.z = -ty;
          m.rotation.y += dt * (4 + i);
        });
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          const hgt = Math.random() * 0.9;
          const rr = 0.03 + hgt * 0.3;
          c.fx.emit({ x: tx + Math.cos(a) * rr, y: ty + Math.sin(a) * rr, z: hgt, dir: [-Math.sin(a), Math.cos(a)], spread: 0, color: ['#d8e2f0', '#9fb3c8'], count: 1, speed: 1.2, life: 0.35, size: 0.04, sizeEnd: 0.06, gravity: -0.5, drag: 0, additive: false, alpha: 0.35 });
        }
      });
      c.audio.rumble(1.2);
    },
  },
  {
    id: 'gravity_wells',
    name: 'Gravity Wells',
    icon: '🪐',
    rarity: 'rare',
    tags: [],
    desc: 'Three gravity wells bend ball paths into curves.',
    apply(c) {
      const wells = [];
      for (let i = 0; i < 3; i++) wells.push(c.randomSpot(0.06, 0.25));
      c.force((w, b, h, fs) => {
        for (const p of wells) pull(b, p.x, p.y, 0.014 * fs, h, { range: 0.45, soft: 0.006 });
      });
      wells.forEach((p) => {
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 24, 16), new THREE.MeshStandardMaterial({ color: '#6a2bff', emissive: '#8a4bff', emissiveIntensity: 2 }));
        orb.position.set(p.x, 0.12, -p.y);
        c.add(orb);
        const rings = [0, 1, 2].map((i) => c.add(at(ring(0.06 + i * 0.07, 0.064 + i * 0.07, glowT('#8a4bff', 1.4, 0.35), 0.002), p.x, p.y)));
        c.add(at(sprite('#8a4bff', 0.3, 0.5), p.x, p.y, 0.12));
        c.on('frame', () => {
          orb.position.y = 0.12 + Math.sin(c.time * 2 + p.x) * 0.02;
          rings.forEach((r, i) => (r.material.opacity = 0.2 + 0.2 * Math.sin(c.time * 3 - i)));
        });
      });
    },
  },
  {
    id: 'hungry_pockets',
    name: 'Hungry Pockets',
    icon: '😋',
    rarity: 'common',
    tags: [],
    desc: 'The pockets are starving. They suck in any ball that rolls close.',
    apply(c) {
      c.force((w, b, h, fs) => {
        for (const p of w.spec.pockets) {
          if (!p.open) continue;
          pull(b, p.x, p.y, 0.009 * fs, h, { range: 0.28, soft: 0.002 });
        }
      });
      for (const p of c.world.spec.pockets) c.add(at(sprite('#7dff7a', 0.15, 0.22), p.x, p.y, 0.02));
      c.on('frame', (dt) => {
        for (const p of c.world.spec.pockets) {
          if (Math.random() < dt * 8) {
            const a = Math.random() * Math.PI * 2;
            c.fx.emit({ x: p.x + Math.cos(a) * 0.22, y: p.y + Math.sin(a) * 0.22, z: 0.01, dir: [-Math.cos(a), -Math.sin(a)], spread: 0, color: '#7dff7a', count: 1, speed: 0.5, life: 0.45, size: 0.01, gravity: 0, drag: 0 });
          }
        }
      });
    },
  },
  {
    id: 'pinball',
    name: 'Pinball Wizard',
    icon: '🕹️',
    rarity: 'epic',
    tags: ['music'],
    desc: 'Pop bumpers rise from the table and KICK every ball that touches them.',
    apply(c) {
      const spots = [
        [-0.45, 0.18],
        [-0.45, -0.18],
        [0.15, 0],
        [0.55, 0.25],
        [0.55, -0.25],
      ];
      const meshes = [];
      spots.forEach(([x, y], i) => {
        if (!c.world.isFree(x, y, 0.06)) {
          const sp = c.randomSpot(0.07, 0.2);
          x = sp.x;
          y = sp.y;
        }
        const col = ['#ff2bd6', '#00e5ff', '#ffe600', '#7dff1a', '#ff6a00'][i];
        const m = bumperMesh(col);
        at(m, x, y, 0);
        c.add(m);
        meshes.push(m);
        c.circle({ x, y, r: 0.05, e: 0.9, kick: 1.1, h: 0.1, onHit: (w, b, cc, s) => {
          if (w.isSim) return;
          m.userData.hitT = c.time;
          c.audio.tone(880 + i * 110, 0.12, { type: 'square', vol: 0.08 });
          c.audio.tone(1320 + i * 110, 0.1, { type: 'square', vol: 0.06, delay: 0.05 });
          c.fx.burst(x, y, col, 18, 1);
          c.fx.text(x, y, '+100');
          c.match.stats[c.match.current].style += 10;
          void s;
        } });
      });
      c.music('retro');
      c.on('frame', () => {
        meshes.forEach((m) => {
          const k = Math.max(0, 1 - (c.time - (m.userData.hitT ?? -9)) * 4);
          m.userData.cap.material.emissiveIntensity = 1 + k * 4;
          m.scale.setScalar(1 + k * 0.15);
        });
      });
    },
  },
  {
    id: 'mini_golf',
    name: 'Mini Golf',
    icon: '⛳',
    rarity: 'epic',
    tags: [],
    desc: 'A spinning windmill guards the middle of the table. Time your shot!',
    apply(c) {
      const cx = 0;
      const cy = 0;
      const L = 0.3;
      const blades = [0, 1].map((i) => {
        const s = c.wall({ ax: 0, ay: 0, bx: 0, by: 0, e: 0.75, thick: 0.008, h: 0.2, px: cx, py: cy, kind: 'windmill' });
        s.update = (w, seg) => {
          const a = w.time * 1.4 + (i * Math.PI) / 2;
          seg.ax = cx - Math.cos(a) * L;
          seg.ay = cy - Math.sin(a) * L;
          seg.bx = cx + Math.cos(a) * L;
          seg.by = cy + Math.sin(a) * L;
          seg.angVel = 1.4;
        };
        s.update(c.world, s);
        return s;
      });
      c.circle({ x: cx, y: cy, r: 0.035, e: 0.6 });
      const g = new THREE.Group();
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.14, 24), physMat({ color: '#c0392b', roughness: 0.4 }));
      hub.position.y = 0.07;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.08, 4), physMat({ color: '#8e44ad', roughness: 0.4 }));
      roof.position.y = 0.18;
      roof.rotation.y = Math.PI / 4;
      g.add(hub, roof);
      at(g, cx, cy, 0);
      c.add(g);
      const bladeMeshes = blades.map(() => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(L * 2, 0.04, 0.012), physMat({ color: '#f5f0e1', roughness: 0.5 }));
        m.position.y = 0.025;
        m.castShadow = true;
        return c.add(m);
      });
      c.on('frame', () => {
        const w = c.world;
        blades.forEach((s, i) => {
          if (!w.shotActive) s.update(w, s);
          const m = bladeMeshes[i];
          m.position.x = (s.ax + s.bx) / 2;
          m.position.z = -(s.ay + s.by) / 2;
          m.rotation.y = Math.atan2(s.by - s.ay, s.bx - s.ax);
        });
      });
      c.on('obstacle', (b, id, s) => s > 0.3 && c.audio.tone(200, 0.1, { type: 'triangle', vol: 0.2 }));
    },
  },
  {
    id: 'bumper_cars',
    name: 'Bumper Cars',
    icon: '🚗',
    rarity: 'rare',
    tags: [],
    desc: 'Three bumper cars cruise around the table, smashing into balls.',
    apply(c) {
      const cars = [0, 1, 2].map((i) => {
        const ph = i * 2.1;
        const col = ['#ff3b3b', '#3fa9ff', '#ffd23f'][i];
        const circ = c.circle({ x: 0, y: 0, r: 0.055, e: 1, kick: 0.6, h: 0.12 });
        circ.update = (w, cc) => {
          const t = w.time * 0.55 + ph;
          const nx = Math.sin(t * 1.3) * 0.8;
          const ny = Math.sin(t * 0.9 + ph) * 0.35;
          cc.vx = (nx - cc.x) / 0.004;
          cc.vy = (ny - cc.y) / 0.004;
          const dt = 0.004;
          cc.vx = (Math.cos(t * 1.3) * 1.3 * 0.8 * 0.55) || 0;
          cc.vy = (Math.cos(t * 0.9 + ph) * 0.9 * 0.35 * 0.55) || 0;
          cc.x = nx;
          cc.y = ny;
          void dt;
        };
        circ.update(c.world, circ);
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.04, 24), physMat({ color: col, roughness: 0.2, clearcoat: 1, metalness: 0.2 }));
        body.position.y = 0.03;
        const bumper = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 10, 32), physMat({ color: '#111', roughness: 0.8 }));
        bumper.rotation.x = Math.PI / 2;
        bumper.position.y = 0.015;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.14), physMat({ color: '#ccc', metalness: 1, roughness: 0.2 }));
        pole.position.y = 0.11;
        const spark = sprite('#7fd3ff', 0.05, 0.9);
        spark.position.y = 0.18;
        g.add(body, bumper, pole, spark);
        c.add(g);
        return { circ, g };
      });
      c.on('frame', () => {
        const w = c.world;
        for (const car of cars) {
          if (!w.shotActive) car.circ.update(w, car.circ);
          car.g.position.set(car.circ.x, 0, -car.circ.y);
          car.g.rotation.y = Math.atan2(car.circ.vy, car.circ.vx);
        }
      });
      c.on('obstacle', (b, id, s) => s > 0.3 && c.audio.thud(0.3));
    },
  },
  {
    id: 'laser_fence',
    name: 'Laser Fence',
    icon: '🔴',
    rarity: 'rare',
    tags: [],
    desc: 'Laser barriers split the table. They reflect balls with a zap.',
    apply(c) {
      const lines = [
        [-0.4, -0.35, -0.4, 0.05],
        [0.4, 0.35, 0.4, -0.05],
      ];
      for (const [ax, ay, bx, by] of lines) {
        c.wall({ ax, ay, bx, by, e: 1.05, kick: 0.25, thick: 0.004, h: 0.12, onHit: (w, b) => {
          if (w.isSim) return;
          c.audio.zap();
          c.fx.sparks(b.x, b.y, '#ff4d4d', 16, 1.4);
        } });
        c.fx.beam(
          [
            { x: ax, y: ay, z: 0.03 },
            { x: bx, y: by, z: 0.03 },
          ],
          { color: '#ff2a2a', width: 0.012, life: -1, intensity: 3 }
        );
        for (const [x, y] of [
          [ax, ay],
          [bx, by],
        ]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.07, 16), physMat({ color: '#333', metalness: 0.9, roughness: 0.3 }));
          post.position.set(x, 0.035, -y);
          c.add(post);
          c.add(at(sprite('#ff2a2a', 0.08, 0.9), x, y, 0.06));
        }
      }
      c.onDispose(() => (c.fx.beams = c.fx.beams.filter((b) => b.life >= 0)));
    },
  },
  {
    id: 'shark',
    name: 'Shark Attack',
    icon: '🦈',
    rarity: 'epic',
    tags: ['felt', 'music'],
    desc: 'The felt is water and a SHARK is circling. It rams anything in its path.',
    apply(c) {
      const shark = c.circle({ x: 0, y: 0, r: 0.045, e: 1, kick: 1.2, h: 0.1 });
      shark.update = (w, s) => {
        const t = w.time * 0.6;
        s.x = Math.sin(t) * 0.75;
        s.y = Math.sin(t * 2) * 0.3;
        s.vx = Math.cos(t) * 0.75 * 0.6;
        s.vy = Math.cos(t * 2) * 0.3 * 1.2;
      };
      shark.update(c.world, shark);
      c.feltColor('#0d6a8a');
      const fin = new THREE.Mesh(
        new THREE.ConeGeometry(0.04, 0.12, 3),
        physMat({ color: '#5a6a7a', roughness: 0.4, clearcoat: 0.5 })
      );
      fin.scale.set(0.35, 1, 1);
      c.add(fin);
      c.music('spooky');
      c.on('frame', (dt) => {
        const w = c.world;
        if (!w.shotActive) shark.update(w, shark);
        fin.position.set(shark.x, 0.05, -shark.y);
        fin.rotation.y = Math.atan2(shark.vy, shark.vx) + Math.PI / 2;
        if (Math.random() < dt * 10) c.fx.shockwave(shark.x, shark.y, '#bfefff', 0.08, 0.8, 0.003);
      });
      c.on('obstacle', (b, id, s) => {
        if (s > 0.2) {
          c.audio.splash();
          c.fx.emit({ x: shark.x, y: shark.y, z: 0.02, color: '#dff6ff', count: 24, speed: 1, life: 0.6, size: 0.012, up: 1.5, gravity: 4, bounce: true });
        }
      });
    },
  },
  {
    id: 'mega_pockets',
    name: 'Mega Pockets',
    icon: '🕳️',
    rarity: 'common',
    tags: ['pockets'],
    desc: 'All pockets are HUGE. Pot-a-palooza!',
    apply(c) {
      c.match.setPocketScale(1.65);
      c.onDispose(() => c.match.setPocketScale(1));
      c.fx.flash('#7dff7a', 0.2);
    },
  },
  {
    id: 'needle_pockets',
    name: 'Eye of the Needle',
    icon: '🪡',
    rarity: 'common',
    tags: ['pockets'],
    desc: 'Pockets shrink to a tight squeeze. Only perfect shots drop.',
    apply(c) {
      c.match.setPocketScale(0.72);
      c.onDispose(() => c.match.setPocketScale(1));
    },
  },
  {
    id: 'golf_hole',
    name: 'Hole in One',
    icon: '🏌️',
    rarity: 'rare',
    tags: [],
    desc: 'A golf hole appears mid-table. Sink a ball in it for a bonus!',
    apply(c) {
      const sp = c.randomSpot(0.07, 0.3);
      const hole = c.pocket({ x: sp.x, y: sp.y, r: 0.058, hole: true, kind: 'golf' });
      const g = new THREE.Group();
      g.add(disc(0.058, new THREE.MeshBasicMaterial({ color: '#030303' }), 0.0015));
      g.add(ring(0.058, 0.064, physMat({ color: '#f0f0f0', roughness: 0.4 }), 0.0018));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.35), physMat({ color: '#f5f5f5', roughness: 0.3 }));
      pole.position.set(0.03, 0.175, 0);
      const flagGeo = new THREE.PlaneGeometry(0.12, 0.07, 12, 4);
      const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: '#ff2a2a', side: THREE.DoubleSide, roughness: 0.6 }));
      flag.position.set(0.09, 0.31, 0);
      g.add(pole, flag);
      at(g, sp.x, sp.y, 0);
      c.add(g);
      const base = flagGeo.attributes.position.array.slice();
      c.on('frame', () => {
        const pos = flagGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3];
          pos.setZ(i, Math.sin(x * 40 + c.time * 6) * 0.01 * (x + 0.06) * 8);
        }
        pos.needsUpdate = true;
      });
      c.on('pot', (b, pk) => {
        if (pk.id !== hole.id) return;
        c.fx.text(hole.x, hole.y, 'HOLE IN ONE! +80');
        c.fx.confetti(hole.x, hole.y, 50);
        c.match.stats[c.match.current].style += 80;
        c.audio.levelUp();
      });
    },
  },
  {
    id: 'wandering_hole',
    name: 'Wandering Hole',
    icon: '🫥',
    rarity: 'epic',
    tags: [],
    desc: 'A restless extra pocket roams around the table. Catch it if you can.',
    apply(c) {
      const hole = c.pocket({ x: 0, y: 0, r: 0.062, hole: true, kind: 'wander' });
      hole.update = (w, p) => {
        p.x = Math.sin(w.time * 0.45) * 0.65;
        p.y = Math.sin(w.time * 0.7 + 1) * 0.28;
      };
      hole.update(c.world, hole);
      const g = new THREE.Group();
      g.add(disc(0.062, new THREE.MeshBasicMaterial({ color: '#000' }), 0.0015));
      const r1 = ring(0.062, 0.072, glowT('#b388ff', 2, 0.8), 0.002);
      g.add(r1);
      c.add(g);
      c.on('frame', (dt) => {
        const w = c.world;
        if (!w.shotActive) hole.update(w, hole);
        g.position.set(hole.x, 0, -hole.y);
        r1.scale.setScalar(1 + 0.08 * Math.sin(c.time * 5));
        if (Math.random() < dt * 25) {
          const a = Math.random() * 6.28;
          c.fx.emit({ x: hole.x + Math.cos(a) * 0.09, y: hole.y + Math.sin(a) * 0.09, z: 0.005, dir: [-Math.sin(a), Math.cos(a)], spread: 0, color: '#b388ff', count: 1, speed: 0.3, life: 0.4, size: 0.01, gravity: 0 });
        }
      });
    },
  },
  {
    id: 'pocket_roulette',
    name: 'Pocket Roulette',
    icon: '🎰',
    rarity: 'rare',
    tags: ['pockets'],
    desc: 'Only TWO pockets are open each turn. The rest are sealed by force fields.',
    apply(c) {
      let walls = [];
      let meshes = [];
      const reroll = () => {
        for (const w of walls) c.match.world.walls = c.match.world.walls.filter((s) => s.id !== w.id);
        meshes.forEach((m) => {
          c.r.mutatorGroup.remove(m);
          m.geometry.dispose();
          m.material.dispose();
        });
        walls = [];
        meshes = [];
        const pk = c.world.spec.pockets;
        const ids = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5).slice(0, 2);
        pk.forEach((p, i) => {
          p.open = ids.includes(i);
          if (p.open) {
            c.fx.shockwave(p.x, p.y, '#7dff7a', 0.15, 0.5);
            return;
          }
          // seal across the mouth
          const { HX: hx, HY: hy } = { HX, HY };
          let a;
          let b;
          if (p.kind === 'corner') {
            const sx = Math.sign(p.x);
            const sy = Math.sign(p.y);
            a = { x: sx * (hx - 0.1), y: sy * (hy + 0.02) };
            b = { x: sx * (hx + 0.02), y: sy * (hy - 0.1) };
          } else {
            const sy = Math.sign(p.y);
            a = { x: -0.08, y: sy * (hy + 0.005) };
            b = { x: 0.08, y: sy * (hy + 0.005) };
          }
          const wall = { ax: a.x, ay: a.y, bx: b.x, by: b.y, e: 0.7, h: 0.1, thick: 0.004, id: `roul_${i}`, kind: 'barrier' };
          c.match.world.walls.push(wall);
          walls.push(wall);
          meshes.push(barrierMesh(c, a.x, a.y, b.x, b.y));
        });
        c.audio.alarm();
      };
      c.on('visitStart', reroll);
      reroll();
      c.onDispose(() => {
        for (const w of walls) c.match.world.walls = c.match.world.walls.filter((s) => s.id !== w.id);
        c.match.world.spec.pockets.forEach((p) => (p.open = true));
      });
    },
  },
  {
    id: 'cursed_pocket',
    name: 'Cursed Pocket',
    icon: '💀',
    rarity: 'rare',
    tags: [],
    desc: 'One pocket is cursed. Anything that falls in gets spat back out!',
    apply(c) {
      const pk = c.world.spec.pockets[Math.floor(c.rng.next() * 6)];
      c.hook('pot', (w, b, p) => {
        if (p.id !== pk.id) return;
        const s = Math.hypot(b.vx, b.vy) + 0.6;
        b.x = p.x - p.dirX * 0.12;
        b.y = p.y - p.dirY * 0.12;
        const sp = w.findFreeSpot(b.x - p.dirX * 0.05, b.y - p.dirY * 0.05, b.r, b.id);
        b.x = sp.x;
        b.y = sp.y;
        b.vx = -p.dirX * s * 0.8 + (w.rng.next() - 0.5) * 0.5;
        b.vy = -p.dirY * s * 0.8 + (w.rng.next() - 0.5) * 0.5;
        if (!w.isSim) {
          c.audio.tone(180, 0.4, { type: 'sawtooth', vol: 0.12, slide: 60, filter: { freq: 900 } });
          c.fx.emit({ x: b.x, y: b.y, color: ['#9b30ff', '#30ff6a'], count: 30, speed: 1, life: 0.6, size: 0.018 });
          c.fx.text(b.x, b.y, 'REJECTED!');
        }
        return false;
      });
      c.add(at(sprite('#9b30ff', 0.35, 0.8), pk.x, pk.y, 0.03));
      const skull = c.add(
        new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: makeCanvasTexture(128, 128, (g) => {
              g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
              g.textAlign = 'center';
              g.textBaseline = 'middle';
              g.fillText('💀', 64, 70);
            }),
            transparent: true,
          })
        )
      );
      skull.scale.setScalar(0.1);
      c.on('frame', (dt) => {
        skull.position.set(pk.x, 0.12 + Math.sin(c.time * 3) * 0.02, -pk.y);
        if (Math.random() < dt * 15) c.fx.emit({ x: pk.x, y: pk.y, z: 0.01, color: '#9b30ff', count: 1, speed: 0.1, life: 1, size: 0.03, sizeEnd: 0.06, gravity: -0.3, additive: false, alpha: 0.5 });
      });
    },
  },
  {
    id: 'golden_pocket',
    name: 'Golden Pocket',
    icon: '🏆',
    rarity: 'rare',
    tags: [],
    desc: 'One pocket is golden. Sink one of YOUR balls there and a bonus ball drops too!',
    apply(c) {
      const pk = c.world.spec.pockets[Math.floor(c.rng.next() * 6)];
      c.add(at(sprite('#ffd23f', 0.4, 0.9), pk.x, pk.y, 0.03));
      c.add(at(ring(pk.r, pk.r + 0.02, glowT('#ffd23f', 2.4, 0.9), RAIL_TOP_GUESS()), pk.x, pk.y));
      c.on('frame', (dt) => {
        if (Math.random() < dt * 20) c.fx.emit({ x: pk.x, y: pk.y, z: 0.05, color: ['#ffe27a', '#ffffff'], count: 1, speed: 0.3, life: 0.7, size: 0.012, gravity: -0.5, radius: 0.04 });
      });
      c.on('pot', (b, p) => {
        if (p.id !== pk.id || b.num <= 0 || b.num === 8) return;
        const m = c.match;
        const g = m.rules.groups[m.current];
        const solid = b.num <= 7;
        if (g && (g === 'solids') !== solid) return;
        const list = c.world.balls.filter((x) => x.onTable && x.num > 0 && x.num !== 8 && (x.num <= 7) === solid);
        if (!list.length) return;
        const bonus = list[Math.floor(Math.random() * list.length)];
        c.fx.lightning(pk.x, pk.y, 0.3, bonus.x, bonus.y, R, '#ffd23f', 10, 0.04, 0.4, 0.01);
        c.fx.text(bonus.x, bonus.y, 'GOLDEN BONUS!');
        c.audio.levelUp();
        setTimeout(() => c.match.forcePot(bonus, pk), 250);
      });
    },
  },
  {
    id: 'kraken',
    name: 'Release the Kraken',
    icon: '🐙',
    rarity: 'legendary',
    tags: ['music', 'mood'],
    desc: 'Giant tentacles burst from two pockets and swat at the balls!',
    apply(c) {
      const pks = [c.world.spec.pockets[0], c.world.spec.pockets[3]];
      const tents = pks.map((pk, i) => {
        const baseAng = Math.atan2(-pk.dirY, -pk.dirX);
        const len = 0.42;
        const seg = c.wall({ ax: pk.x, ay: pk.y, bx: pk.x, by: pk.y, e: 0.8, kick: 0.6, thick: 0.02, h: 0.2, px: pk.x, py: pk.y, kind: 'tentacle' });
        seg.update = (w, s) => {
          const a = baseAng + Math.sin(w.time * 1.6 + i * 2) * 0.75;
          s.ax = pk.x - pk.dirX * 0.02;
          s.ay = pk.y - pk.dirY * 0.02;
          s.bx = pk.x + Math.cos(a) * len;
          s.by = pk.y + Math.sin(a) * len;
          s.angVel = Math.cos(w.time * 1.6 + i * 2) * 0.75 * 1.6;
        };
        seg.update(c.world, seg);
        const mat = physMat({ color: '#7a1f5c', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2, sheen: 1, sheenColor: new THREE.Color('#ff7ad9') });
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
        mesh.castShadow = true;
        c.add(mesh);
        return { seg, mesh, pk };
      });
      c.mood({ color: '#b6d6ff', intensity: 0.8 });
      c.music('spooky');
      c.audio.rumble(1.5);
      c.on('frame', () => {
        const w = c.world;
        for (const t of tents) {
          if (!w.shotActive) t.seg.update(w, t.seg);
          const s = t.seg;
          const pts = [];
          for (let k = 0; k <= 12; k++) {
            const f = k / 12;
            const x = s.ax + (s.bx - s.ax) * f;
            const y = s.ay + (s.by - s.ay) * f;
            const wob = Math.sin(f * 8 - c.time * 5) * 0.015 * f;
            const z = 0.02 + Math.sin(f * Math.PI) * 0.06;
            pts.push(new THREE.Vector3(x + wob, z, -(y + wob)));
          }
          const curve = new THREE.CatmullRomCurve3(pts);
          const geo = new THREE.TubeGeometry(curve, 24, 0.018, 10, false);
          // taper
          const pos = geo.attributes.position;
          void pos;
          t.mesh.geometry.dispose();
          t.mesh.geometry = geo;
        }
      });
      c.on('obstacle', (b, id, s) => s > 0.3 && (c.audio.splash(), c.fx.shake(0.01)));
    },
  },
  {
    id: 'volcano',
    name: 'Volcano',
    icon: '🌋',
    rarity: 'legendary',
    tags: ['mood'],
    desc: 'A volcano erupts in the middle of the table, raining lava bombs on the balls!',
    apply(c) {
      c.circle({ x: 0, y: 0, r: 0.085, e: 0.6, h: 0.2 });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.13, 32, 1, true), physMat({ color: '#3a2016', roughness: 0.95 }));
      cone.position.y = 0.065;
      c.add(cone);
      const lava = new THREE.Mesh(new THREE.CircleGeometry(0.028, 24).rotateX(-Math.PI / 2), glow('#ff6a00', 4));
      lava.position.y = 0.128;
      c.add(lava);
      c.add(at(sprite('#ff5a00', 0.4, 0.7), 0, 0, 0.13));
      c.hook('strike', (w) => {
        const list = [];
        for (let i = 0; i < 8; i++) list.push({ t: 0.5 + i * 0.75 + w.rng.next() * 0.3, x: (w.rng.next() - 0.5) * 2 * (HX - 0.15), y: (w.rng.next() - 0.5) * 2 * (HY - 0.12), done: false });
        w.data.volc = list;
      });
      c.hook('step', (w) => {
        const list = w.data.volc;
        if (!list || !w.shotActive) return;
        for (const m of list) {
          if (m.done || w.shotTime < m.t) continue;
          m.done = true;
          radialImpulse(w, m.x, m.y, 0.3, 1.5, { up: 0.6 });
          if (!w.isSim) {
            c.fx.explosion(m.x, m.y, 0.6);
            c.audio.boom(0.5);
            c.fx.decal(m.x, m.y, 0.16, scorch(), { color: '#000', opacity: 0.6, life: 5 });
          }
        }
      });
      c.mood({ color: '#ffb080', intensity: 0.85 });
      c.on('frame', (dt) => {
        lava.material.color.setRGB(4 + Math.sin(c.time * 8), 1.2, 0.1);
        if (Math.random() < dt * 30) c.fx.emit({ x: 0, y: 0, z: 0.13, color: ['#ff6a00', '#ffd23f', '#ff2200'], count: 1, speed: 0.8, life: 0.8, size: 0.02, gravity: 3, up: 3, intensity: 2 });
        if (Math.random() < dt * 6) c.fx.smoke(0, 0, '#444', 2, 0.15, 0.15);
        // incoming bombs: arcs from the crater
        const list = c.world.data.volc;
        if (list && c.world.shotActive) {
          for (const m of list) {
            const dtm = m.t - c.world.shotTime;
            if (m.done || dtm > 0.6 || dtm < 0) continue;
            const k = 1 - dtm / 0.6;
            const x = m.x * k;
            const y = m.y * k;
            const z = 0.13 + Math.sin(k * Math.PI) * 0.5;
            c.fx.emit({ x, y, z, color: ['#ff6a00', '#ffd23f'], count: 2, speed: 0.05, life: 0.25, size: 0.035, sizeEnd: 0.005, gravity: 0, intensity: 2 });
          }
        }
      });
    },
  },
  {
    id: 'lava_floor',
    name: 'The Floor is Lava',
    icon: '🔥',
    rarity: 'epic',
    tags: ['felt', 'mood'],
    desc: 'The felt is volcanic rock. Lava pools erupt and launch any ball that touches them.',
    apply(c) {
      c.param('railCatch', true);
      const pools = [];
      for (let i = 0; i < 3; i++) {
        const sp = c.randomSpot(0.1, 0.2);
        pools.push({ x: sp.x, y: sp.y, r: 0.075 });
      }
      c.hook('step', (w) => {
        for (const b of w.balls) {
          if (!b.onTable || b.z > 0.001) continue;
          for (const p of pools) {
            if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < p.r * p.r) {
              const a = w.rng.next() * Math.PI * 2;
              b.vz = 1.3;
              b.vx += Math.cos(a) * 0.8;
              b.vy += Math.sin(a) * 0.8;
              if (!w.isSim) {
                c.fx.explosion(p.x, p.y, 0.4);
                c.audio.boom(0.3);
              }
            }
          }
        }
      });
      const tex = makeCanvasTexture(1024, 512, (g, w, h) => {
        g.fillStyle = '#1a0f0c';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#ff5a00';
        g.shadowColor = '#ff8a00';
        g.shadowBlur = 12;
        for (let i = 0; i < 26; i++) {
          g.lineWidth = 1 + Math.random() * 3;
          g.beginPath();
          let x = Math.random() * w;
          let y = Math.random() * h;
          g.moveTo(x, y);
          for (let k = 0; k < 8; k++) {
            x += (Math.random() - 0.5) * 120;
            y += (Math.random() - 0.5) * 80;
            g.lineTo(x, y);
          }
          g.stroke();
        }
      });
      const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 1, roughness: 0.9 });
      c.feltMaterial(m);
      for (const p of pools) {
        c.add(at(disc(p.r, glow('#ff4a00', 3), 0.0015), p.x, p.y));
        c.add(at(ring(p.r, p.r + 0.012, glow('#ffd23f', 3), 0.0018), p.x, p.y));
        c.add(at(sprite('#ff5a00', 0.35, 0.6), p.x, p.y, 0.02));
      }
      c.mood({ color: '#ffb38a', intensity: 0.75 });
      c.bloom(0.8, 1.15);
      c.on('frame', (dt) => {
        m.emissiveIntensity = 0.85 + 0.25 * Math.sin(c.time * 2.5);
        for (const p of pools) if (Math.random() < dt * 8) c.fx.emit({ x: p.x, y: p.y, z: 0.01, color: ['#ff6a00', '#ffd23f'], count: 1, speed: 0.4, life: 0.6, size: 0.015, up: 2, gravity: 2, radius: p.r * 0.7, intensity: 2 });
      });
    },
  },
  {
    id: 'rainbow_road',
    name: 'Rainbow Road',
    icon: '🌈',
    rarity: 'epic',
    tags: ['felt', 'mood'],
    desc: 'Race on the rainbow! Speed strips boost balls and everything leaves a rainbow trail.',
    apply(c) {
      const tex = makeCanvasTexture(1024, 512, (g, w, h) => {
        g.fillStyle = '#05020f';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 7; i++) {
          g.fillStyle = `hsla(${i * 50},100%,55%,0.85)`;
          g.fillRect(0, 70 + i * 54, w, 48);
        }
        for (let i = 0; i < 300; i++) {
          g.fillStyle = 'rgba(255,255,255,0.8)';
          g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
      });
      tex.wrapS = THREE.RepeatWrapping;
      c.feltMaterial(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.9 }));
      c.mood({ intensity: 0.55 });
      c.bloom(0.9, 1.1);
      c.force((w, b, h, fs) => {
        if (b.z > 0.001) return;
        if (Math.abs(b.y) < 0.05) {
          const s = Math.sign(b.vx) || 1;
          if (Math.abs(b.vx) < 3) b.vx += s * 8 * h * fs;
        }
      });
      for (const b of c.world.balls) c.trail(b.id, { rainbow: true, width: R * 1.5, length: 46 });
      c.on('frame', (dt) => (tex.offset.x += dt * 0.05));
      c.music('retro');
    },
  },
  {
    id: 'jelly_table',
    name: 'Jelly Table',
    icon: '🍮',
    rarity: 'epic',
    tags: ['felt'],
    desc: 'The table is wobbly jelly. Every impact sends ripples that push balls around.',
    apply(c) {
      c.hook('collide', (w, a, b, s) => {
        if (s < 0.6) return;
        (w.data.rip ||= []).push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, t: w.time, s: Math.min(3, s) });
        if (w.data.rip.length > 12) w.data.rip.shift();
      });
      c.hook('cushion', (w, b, s) => {
        if (s < 1) return;
        (w.data.rip ||= []).push({ x: b.x, y: b.y, t: w.time, s: Math.min(2, s) * 0.6 });
        if (w.data.rip.length > 12) w.data.rip.shift();
      });
      c.force((w, b, h, fs) => {
        const rip = w.data.rip;
        if (!rip) return;
        for (const r of rip) {
          const age = w.time - r.t;
          if (age > 1.2) continue;
          const front = age * 0.9;
          const dx = b.x - r.x;
          const dy = b.y - r.y;
          const d = Math.hypot(dx, dy) || 1e-4;
          const band = Math.abs(d - front);
          if (band < 0.06) {
            const k = (1 - band / 0.06) * r.s * 1.6 * (1 - age / 1.2) * fs;
            b.vx += (dx / d) * k * h;
            b.vy += (dy / d) * k * h;
            b.vz = Math.max(b.vz, 0.05 * k);
          }
        }
      });
      const m = c.feltColor('#ff5fa2');
      m.roughness = 0.2;
      m.clearcoat = 1;
      m.clearcoatRoughness = 0.05;
      m.sheen = 0;
      m.transmission = 0;
      c.cushionMaterial((cm) => cm.color.set('#ff86bd').multiplyScalar(1.6));
      c.on('collide', (a, b, s) => s > 0.6 && (c.fx.shockwave((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffd0e6', 0.6 + s * 0.1, 1.2, 0.003), c.audio.tone(140, 0.3, { type: 'sine', vol: 0.2, slide: 90 })));
    },
  },
  {
    id: 'tsunami',
    name: 'Tsunami',
    icon: '🌊',
    rarity: 'epic',
    tags: [],
    desc: 'A giant wave crashes across the table one second into every shot!',
    apply(c) {
      const dir = c.rng.next() < 0.5 ? 1 : -1;
      c.force((w, b, h, fs) => {
        if (!w.shotActive) return;
        const t = w.shotTime - 1;
        if (t < 0 || t > 1.6) return;
        const front = -dir * (HX + 0.2) + dir * t * 1.6;
        const d = (b.x - front) * dir;
        if (d > -0.18 && d < 0.02) {
          b.vx += dir * 6 * h * fs;
          b.vz = Math.max(b.vz, 0.12);
        }
      });
      const wave = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 2 * HY + 0.2, 24, 1, true, 0, Math.PI),
        physMat({ color: '#2fb4ff', roughness: 0.05, transmission: 0.5, thickness: 0.1, transparent: true, opacity: 0.7, clearcoat: 1, side: THREE.DoubleSide })
      );
      wave.rotation.x = Math.PI / 2;
      wave.rotation.y = dir > 0 ? Math.PI : 0;
      wave.visible = false;
      c.add(wave);
      c.on('frame', (dt) => {
        const w = c.world;
        const t = w.shotTime - 1;
        const on = w.shotActive && t > -0.3 && t < 1.8;
        wave.visible = on;
        if (!on) return;
        const front = -dir * (HX + 0.2) + dir * Math.max(0, t) * 1.6;
        wave.position.set(front - dir * 0.06, 0.02 + Math.min(1, (t + 0.3) * 3) * 0.04, 0);
        if (t > 0 && Math.random() < dt * 60) c.fx.emit({ x: front, y: (Math.random() - 0.5) * 2 * HY, z: 0.12, color: '#ffffff', count: 2, speed: 0.6, life: 0.6, size: 0.02, up: 1, gravity: 3, dir: [dir, 0], spread: 0.6, additive: false, alpha: 0.8 });
        if (t > 0 && t < 0.05) c.audio.splash();
      });
    },
  },
  {
    id: 'marbles',
    name: 'Marble Madness',
    icon: '🔮',
    rarity: 'epic',
    tags: [],
    desc: 'Thirty glass marbles spill across the table. Pure chaos.',
    apply(c) {
      const cols = ['#ff3b6b', '#3fd0ff', '#ffd23f', '#7dff7a', '#c77dff', '#ff8a1a'];
      for (let i = 0; i < 28; i++) {
        const sp = c.randomSpot(0.013, 0.05);
        const col = cols[i % cols.length];
        c.ball(-1, sp.x, sp.y, { r: 0.0125, m: 0.06, tag: 'marble', mat: physMat({ color: col, roughness: 0.02, transmission: 0.7, thickness: 0.02, clearcoat: 1, ior: 1.5 }), color: col });
      }
      c.audio.rumble(0.6);
      c.on('collide', (a, b, s) => (a.tag === 'marble' || b.tag === 'marble') && s > 0.3 && c.audio.tone(3500 + Math.random() * 1500, 0.03, { vol: 0.05 }));
    },
  },
  {
    id: 'bowling_pins',
    name: 'Strike!',
    icon: '🎳',
    rarity: 'rare',
    tags: [],
    desc: 'Ten bowling pins are set up on the table. Knock them down for bonus points!',
    apply(c) {
      const base = c.randomSpot(0.25, 0.32);
      const pins = [];
      const geo = new THREE.LatheGeometry(
        [
          [0.001, 0],
          [0.011, 0.002],
          [0.016, 0.025],
          [0.013, 0.045],
          [0.006, 0.06],
          [0.009, 0.075],
          [0.006, 0.088],
          [0.001, 0.09],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        20
      );
      const mat = physMat({ color: '#f8f6f0', roughness: 0.25, clearcoat: 1 });
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.006, 20), new THREE.MeshStandardMaterial({ color: '#d4161c' }));
      let down = 0;
      let k = 0;
      for (let row = 0; row < 4; row++)
        for (let i = 0; i <= row; i++) {
          const x = base.x + row * 0.045;
          const y = base.y + (i - row / 2) * 0.05;
          const id = `pin_${k++}`;
          const mesh = new THREE.Group();
          const body = new THREE.Mesh(geo, mat);
          body.castShadow = true;
          const st = stripe.clone();
          st.position.y = 0.066;
          mesh.add(body, st);
          at(mesh, x, y, 0);
          c.add(mesh);
          const pin = { mesh, x, y, fallen: false, vx: 0, vy: 0, t: 0 };
          pins.push(pin);
          c.circle({ id, x, y, r: 0.016, e: 0.3, h: 0.09, onHit: (w, b, cc, s) => {
            cc.enabled = false;
            if (w.isSim) return;
            if (pin.fallen) return;
            pin.fallen = true;
            const d = Math.hypot(b.vx, b.vy) || 1;
            pin.vx = (b.vx / d) * (0.6 + s * 0.5);
            pin.vy = (b.vy / d) * (0.6 + s * 0.5);
            down++;
            c.audio.tone(220 + Math.random() * 200, 0.12, { type: 'triangle', vol: 0.2 });
            c.match.stats[c.match.current].style += 10;
            if (down === 10) {
              c.fx.text(base.x, base.y, '🎳 STRIKE!!! +100');
              c.match.stats[c.match.current].style += 100;
              c.fx.confetti(base.x, base.y, 60);
              c.audio.levelUp();
            }
          } });
        }
      c.on('frame', (dt) => {
        for (const p of pins) {
          if (!p.fallen) continue;
          p.t += dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.z -= p.vy * dt;
          p.vx *= 0.97;
          p.vy *= 0.97;
          p.mesh.rotation.z = Math.min(Math.PI / 2, p.t * 8) * (p.vx > 0 ? -1 : 1);
          p.mesh.rotation.y += dt * 4;
          if (p.t > 1.5) p.mesh.visible = false;
        }
      });
    },
  },
  {
    id: 'coin_rush',
    name: 'Coin Rush',
    icon: '🪙',
    rarity: 'common',
    tags: [],
    desc: 'Gold coins are scattered on the felt. Roll over them to cash in!',
    apply(c) {
      const coinGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.005, 28).rotateX(Math.PI / 2);
      const coinMat = physMat({ color: '#ffcc33', metalness: 1, roughness: 0.25, emissive: '#5a3a00', emissiveIntensity: 0.4 });
      for (let i = 0; i < 14; i++) {
        const sp = c.randomSpot(0.02, 0.12);
        const m = new THREE.Mesh(coinGeo, coinMat);
        m.position.set(sp.x, 0.03, -sp.y);
        m.rotation.y = Math.random() * 6;
        m.castShadow = true;
        c.add(m);
        const gl = c.add(at(sprite('#ffd23f', 0.09, 0.45), sp.x, sp.y, 0.03));
        m.userData.glow = gl;
        const coin = c.circle({ x: sp.x, y: sp.y, r: 0.022, sensor: true, h: 0.1, onHit: (w) => {
          coin.enabled = false;
          if (w.isSim) return;
          m.userData.got = c.time;
          c.audio.coin(Math.floor(Math.random() * 4));
          c.fx.burst(sp.x, sp.y, '#ffd23f', 14, 0.7);
          c.fx.text(sp.x, sp.y, '+15 🪙');
          c.match.app.progression.addCoinsSilent?.(15);
          c.match.stats[c.match.current].style += 5;
        } });
      }
      c.hook('step', (w) => {
        for (const cc of w.circles) {
          if (!cc.sensor || cc.enabled === false) continue;
          for (const b of w.balls) {
            if (!b.onTable) continue;
            if ((b.x - cc.x) ** 2 + (b.y - cc.y) ** 2 < (b.r + cc.r) ** 2) {
              cc.onHit?.(w, b, cc, 0);
              break;
            }
          }
        }
      });
      c.on('frame', (dt) => {
        c.r.mutatorGroup.children.forEach((m) => {
          if (m.geometry !== coinGeo) return;
          if (m.userData.got != null) {
            const k = c.time - m.userData.got;
            m.position.y = 0.03 + k * 0.6;
            m.scale.setScalar(Math.max(0, 1 - k * 2));
            if (m.userData.glow) m.userData.glow.visible = false;
          } else {
            m.rotation.y += dt * 3;
            m.position.y = 0.032 + Math.sin(c.time * 3 + m.id) * 0.004;
          }
        });
      });
    },
  },
  {
    id: 'gem_hunt',
    name: 'Gem Hunt',
    icon: '💎',
    rarity: 'rare',
    tags: [],
    desc: 'Precious gems are hidden on the table. Only the CUE BALL can collect them.',
    apply(c) {
      const cols = ['#ff2d55', '#2dd4ff', '#7dff1a', '#c77dff', '#ffd23f'];
      for (let i = 0; i < 5; i++) {
        const sp = c.randomSpot(0.025, 0.15);
        const col = cols[i];
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), physMat({ color: col, roughness: 0, metalness: 0.1, transmission: 0.6, thickness: 0.02, clearcoat: 1, emissive: col, emissiveIntensity: 0.4 }));
        m.position.set(sp.x, 0.04, -sp.y);
        c.add(m);
        const glowS = c.add(at(sprite(col, 0.12, 0.6), sp.x, sp.y, 0.04));
        const gem = c.circle({ x: sp.x, y: sp.y, r: 0.02, sensor: true, h: 0.1 });
        c.on('frame', (dt) => {
          m.rotation.y += dt * 2;
          m.position.y = 0.04 + Math.sin(c.time * 3 + i) * 0.008;
          if (gem.enabled === false && m.visible) {
            m.visible = false;
            glowS.visible = false;
          }
        });
        c.hook('step', (w) => {
          const g = w.circles.find((x) => x.id === gem.id);
          if (!g || g.enabled === false) return;
          const cue = w.cue();
          if (cue && cue.onTable && (cue.x - g.x) ** 2 + (cue.y - g.y) ** 2 < (cue.r + g.r) ** 2) {
            g.enabled = false;
            if (!w.isSim) {
              c.audio.magic();
              c.fx.burst(g.x, g.y, col, 30, 1.2);
              c.fx.text(g.x, g.y, '💎 +40');
              c.match.stats[c.match.current].style += 40;
              c.match.app.progression.addCoinsSilent?.(25);
            }
          }
        });
      }
    },
  },
];

function RAIL_TOP_GUESS() {
  return 0.0025;
}

let scorchTex = null;
function scorch() {
  scorchTex ||= makeCanvasTexture(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(0.5, 'rgba(20,10,0,0.7)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }, false);
  scorchTex.userData.keep = true;
  return scorchTex;
}
export { scorch, CUSHION_H, inRect, MATS, rnd };
