// Visual spectacle + world event mutators (each with a gameplay twist).
import { THREE, R, HX, HY, glow, glowT, physMat, sprite, disc, ring, plane, at, radialImpulse, pull, isObj, isCue, MATS, tinted, starsTex, skySphere, planetTex, groupColor } from './helpers.js';
import { makeCanvasTexture } from '../render/textures.js';
import { scorch } from './list_table.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export default [
  {
    id: 'lights_out',
    name: 'Lights Out',
    icon: '🔦',
    rarity: 'epic',
    tags: ['mood', 'post'],
    desc: 'Total darkness. Only your flashlight and glowing balls light the way.',
    apply(c) {
      c.mood({ intensity: 0.02, hemi: 0.05, env: 0.08, fill: 0.1 });
      c.exposure(1.2);
      c.post('uVignette', 0.9);
      const torch = new THREE.SpotLight('#fff4dc', 9, 4, 0.32, 0.6, 1.4);
      torch.position.set(0, 1.4, 0.4);
      const tgt = new THREE.Object3D();
      torch.target = tgt;
      c.add(torch);
      c.add(tgt);
      c.skin(() => true, (b) => tinted(c.r, b, { emissive: '#ffffff', emissiveIntensity: 0.16, emissiveMap: c.r.balls.items.get(b.id)?.baseMat?.map }));
      c.on('frame', () => {
        const m = c.match;
        let x = 0;
        let y = 0;
        if (m.state === 'rolling') {
          const cue = c.world.cue();
          x = cue.x;
          y = cue.y;
        } else {
          const p = m.isHumanTurn ? m.app.input.pointer : null;
          const cue = c.world.cue();
          if (p) {
            x = p.x;
            y = p.y;
          } else if (cue) {
            x = cue.x + Math.cos(m.aim.angle) * 0.5;
            y = cue.y + Math.sin(m.aim.angle) * 0.5;
          }
        }
        tgt.position.lerp(new THREE.Vector3(x, 0, -y), 0.15);
        torch.position.set(tgt.position.x * 0.6, 1.4, tgt.position.z * 0.6 + 0.5);
      });
    },
  },
  {
    id: 'disco',
    name: 'Disco Fever',
    icon: '🪩',
    rarity: 'rare',
    tags: ['mood', 'felt', 'music'],
    desc: 'Saturday night fever! Balls hop to the beat under spinning disco lights.',
    apply(c) {
      c.music('disco');
      c.mood({ intensity: 0.35, env: 0.6 });
      c.bloom(0.9, 1.05);
      const ballGeo = new THREE.IcosahedronGeometry(0.16, 3);
      const disco = new THREE.Mesh(ballGeo, physMat({ color: '#ffffff', metalness: 1, roughness: 0.05, flatShading: true }));
      disco.position.set(0, 1.45, -1.25);
      c.add(disco);
      const lights = ['#ff2bd6', '#00e5ff', '#ffe600', '#7dff1a'].map((col) => {
        const l = new THREE.SpotLight(col, 1.8, 5, 0.22, 0.6, 1.2);
        l.position.set(0, 1.2, 0);
        const t = new THREE.Object3D();
        l.target = t;
        c.add(l);
        c.add(t);
        return { l, t };
      });
      const tex = makeCanvasTexture(1024, 512, (g, w, h) => {
        for (let x = 0; x < 16; x++)
          for (let y = 0; y < 8; y++) {
            g.fillStyle = `hsl(${(x * 37 + y * 71) % 360},80%,${(x + y) % 2 ? 22 : 35}%)`;
            g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
          }
      });
      const fm = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.6, roughness: 0.75, metalness: 0 });
      c.feltMaterial(fm);
      c.physicsEvery(0.5, (w) => {
        for (const b of w.balls) if (b.onTable && b.z < 0.001 && !b.frozen) b.vz = 0.32;
      });
      c.on('frame', (dt) => {
        disco.rotation.y += dt * 0.8;
        lights.forEach((o, i) => {
          const a = c.time * (0.9 + i * 0.25) + i * 1.6;
          o.t.position.set(Math.cos(a) * 0.9, 0, Math.sin(a * 1.3) * 0.45);
        });
        fm.emissiveIntensity = 0.45 + 0.35 * Math.max(0, Math.sin(c.time * Math.PI * 4));
      });
    },
  },
  {
    id: 'light_cycles',
    name: 'Light Cycles',
    icon: '🏍️',
    rarity: 'legendary',
    tags: ['felt', 'mood', 'music'],
    desc: 'Enter the grid. Your cue ball leaves a SOLID wall of light that other balls bounce off!',
    apply(c) {
      const tex = makeCanvasTexture(1024, 512, (g, w, h) => {
        g.fillStyle = '#02040a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#0aa8ff';
        g.lineWidth = 2;
        g.shadowColor = '#0af';
        g.shadowBlur = 8;
        for (let x = 0; x <= w; x += 32) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, h);
          g.stroke();
        }
        for (let y = 0; y <= h; y += 32) {
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(w, y);
          g.stroke();
        }
      });
      c.feltMaterial(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.5 }));
      c.cushionMaterial((m) => {
        m.color.set('#050a14');
        m.emissive.set('#00b3ff');
        m.emissiveIntensity = 1.2;
      });
      c.mood({ intensity: 0.25, env: 0.4 });
      c.bloom(1.1, 1.05);
      c.music('action');
      c.skin(isCue, () => MATS.neon('#00e5ff'));
      c.hook('strike', (w, b) => {
        if (b.num !== 0) return;
        w.walls = w.walls.filter((s) => s.kind !== 'light');
        w.data.lc = { x: b.x, y: b.y };
      });
      c.hook('step', (w) => {
        const cue = w.cue();
        const lc = w.data.lc;
        if (!lc || !cue || !cue.onTable || !w.shotActive) return;
        const d = Math.hypot(cue.x - lc.x, cue.y - lc.y);
        if (d > 0.05) {
          // lay wall slightly behind the ball so it doesn't hit itself
          w.walls.push({ ax: lc.x, ay: lc.y, bx: cue.x - ((cue.x - lc.x) / d) * cue.r * 1.6, by: cue.y - ((cue.y - lc.y) / d) * cue.r * 1.6, kind: 'light', e: 0.95, h: 0.1, thick: 0.002, id: `lc${w.time.toFixed(4)}`, filter: (ww, bb) => bb.num !== 0 });
          w.data.lc = { x: cue.x - ((cue.x - lc.x) / d) * cue.r * 1.6, y: cue.y - ((cue.y - lc.y) / d) * cue.r * 1.6 };
          if (w.walls.length > 400) w.walls.splice(0, 1);
        }
      });
      const clear = () => {
        const w = c.match.world;
        w.walls = w.walls.filter((s) => s.kind !== 'light');
        delete w.data.lc;
      };
      c.on('aimStart', clear);
      c.onDispose(clear);
      c.on('obstacle', (b, id, s) => s > 0.2 && (c.audio.zap(), c.fx.sparks(b.x, b.y, '#00e5ff', 10, 1)));
      c.on('frame', () => {
        const segs = c.world.walls.filter((s) => s.kind === 'light');
        if (!segs.length) return;
        // draw as one continuous beam strip
        const pts = [];
        for (const s of segs) {
          pts.push({ x: s.ax, y: s.ay, z: 0.012 });
        }
        const last = segs[segs.length - 1];
        pts.push({ x: last.bx, y: last.by, z: 0.012 });
        c.fx.beam(pts, { color: '#00e5ff', width: 0.022, life: 0.001, intensity: 2.2, flicker: false });
      });
    },
  },
  {
    id: 'paint_party',
    name: 'Paint Party',
    icon: '🎨',
    rarity: 'common',
    tags: ['felt'],
    desc: 'Balls are dipped in paint and leave colorful streaks. The paint is a little slippery!',
    apply(c) {
      c.param('roll', c.world.params.roll * 0.7);
      const W = 1024;
      const H = 512;
      const cv = document.createElement('canvas');
      cv.width = W;
      cv.height = H;
      const g = cv.getContext('2d');
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const m = plane(2 * HX, 2 * HY, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, depthWrite: false }), 0.0009);
      c.add(m);
      const toCv = (x, y) => [((x + HX) / (2 * HX)) * W, ((HY - y) / (2 * HY)) * H];
      const last = new Map();
      let acc = 0;
      c.on('frame', (dt) => {
        acc += dt;
        let dirty = false;
        for (const b of c.world.balls) {
          if (!b.onTable || b.z > 0.01) continue;
          const [px, py] = toCv(b.x, b.y);
          const l = last.get(b.id);
          if (l && Math.hypot(px - l[0], py - l[1]) > 1.5) {
            g.strokeStyle = b.num === 0 ? '#ffffff' : groupColor(b.num);
            g.globalAlpha = 0.8;
            g.lineWidth = (b.r / R) * 14;
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(l[0], l[1]);
            g.lineTo(px, py);
            g.stroke();
            dirty = true;
          }
          last.set(b.id, [px, py]);
        }
        if (dirty && acc > 0.05) {
          tex.needsUpdate = true;
          acc = 0;
        }
      });
      c.on('collide', (a, b, s) => {
        if (s < 0.6) return;
        const [px, py] = toCv((a.x + b.x) / 2, (a.y + b.y) / 2);
        for (let i = 0; i < 14; i++) {
          g.fillStyle = groupColor([a, b][i % 2].num || 1);
          g.globalAlpha = 0.85;
          g.beginPath();
          g.arc(px + (Math.random() - 0.5) * 60 * s * 0.4, py + (Math.random() - 0.5) * 60 * s * 0.4, Math.random() * 7 + 2, 0, Math.PI * 2);
          g.fill();
        }
        tex.needsUpdate = true;
        c.audio.splash();
      });
    },
  },
  {
    id: 'eight_bit',
    name: '8-Bit Mode',
    icon: '👾',
    rarity: 'rare',
    tags: ['post', 'music'],
    desc: 'Welcome to 1985. Chunky pixels, chiptunes — and balls can only move in 8 directions!',
    apply(c) {
      c.post('uPixel', Math.max(4, Math.round(c.r.height / 160)));
      c.post('uPoster', 7);
      c.post('uSat', 1.4);
      c.music('retro');
      const snap = (b) => {
        const s = Math.hypot(b.vx, b.vy);
        if (s < 0.01) return;
        const a = Math.round(Math.atan2(b.vy, b.vx) / (Math.PI / 4)) * (Math.PI / 4);
        b.vx = Math.cos(a) * s;
        b.vy = Math.sin(a) * s;
        b.wx = -b.vy / b.r;
        b.wy = b.vx / b.r;
      };
      c.hook('strike', (w, b) => snap(b));
      c.hook('collide', (w, a, b) => {
        snap(a);
        snap(b);
      });
      c.hook('cushion', (w, b) => snap(b));
      c.on('collide', () => c.audio.tone(660 + Math.random() * 440, 0.06, { type: 'square', vol: 0.05 }));
    },
  },
  {
    id: 'comic_book',
    name: 'Comic Book',
    icon: '💬',
    rarity: 'rare',
    tags: ['post'],
    desc: 'KAPOW! The world turns into a comic book. Every big hit gets a sound effect.',
    apply(c) {
      c.post('uHalftone', 1);
      c.post('uSat', 1.35);
      const words = ['POW!', 'BAM!', 'WHACK!', 'KAPOW!', 'ZOK!', 'BOOM!', 'THWACK!', 'CRACK!'];
      c.on('collide', (a, b, s) => {
        if (s < 1.2) return;
        c.match.hud.worldText((a.x + b.x) / 2, (a.y + b.y) / 2, words[Math.floor(Math.random() * words.length)], 'comic');
      });
      c.on('cushion', (b, s) => s > 2.5 && c.match.hud.worldText(b.x, b.y, 'THUD!', 'comic'));
    },
  },
  {
    id: 'film_noir',
    name: 'Film Noir',
    icon: '🎞️',
    rarity: 'common',
    tags: ['post', 'music', 'mood'],
    desc: 'A rainy night in 1947. Black & white only — can you remember which balls are yours?',
    apply(c) {
      c.post('uSat', 0);
      c.post('uGrain', 0.09);
      c.post('uContrast', 1.25);
      c.post('uVignette', 0.75);
      c.music('noir');
      const blinds = makeCanvasTexture(256, 256, (g) => {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, 256, 256);
        g.fillStyle = '#000';
        for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 256, 13);
      });
      const spot = c.r.room.spots.find((s) => s.castShadow) || c.r.room.spots[1];
      const oldMap = spot.map;
      spot.map = blinds;
      c.onDispose(() => (spot.map = oldMap));
      c.on('frame', (dt) => {
        for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) c.fx.emit({ x: rnd(-HX - 0.4, HX + 0.4), y: rnd(-HY - 0.4, HY + 0.4), z: 1.4, color: '#c8d4e0', count: 1, speed: 0.1, life: 0.6, size: 0.008, sizeEnd: 0.008, gravity: 6, drag: 0, alpha: 0.5, dir: [0, 0], dirZ: -1 });
      });
    },
  },
  {
    id: 'predator',
    name: 'Predator Vision',
    icon: '🌡️',
    rarity: 'rare',
    tags: ['post', 'skin'],
    desc: 'Thermal vision. Moving balls heat up and glow — still ones go cold.',
    apply(c) {
      c.post('uThermal', 1);
      const mats = new Map();
      c.skin(() => true, (b) => {
        const m = tinted(c.r, b, { emissive: '#ffffff', emissiveIntensity: 0 });
        mats.set(b.id, m);
        return m;
      });
      const heat = new Map();
      c.on('frame', (dt) => {
        for (const b of c.world.balls) {
          const m = mats.get(b.id);
          if (!m) continue;
          const s = Math.hypot(b.vx, b.vy);
          const h = Math.min(1.5, (heat.get(b.id) || 0) * Math.exp(-dt * 0.8) + s * dt * 2);
          heat.set(b.id, h);
          m.emissiveIntensity = h * 1.4;
        }
      });
    },
  },
  {
    id: 'upside_down',
    name: 'The Upside Down',
    icon: '🙃',
    rarity: 'common',
    tags: ['camera', 'mood'],
    desc: 'Reality flipped. The camera is upside down and strange spores fill the air.',
    apply(c) {
      c.cam({ roll: Math.PI });
      c.mood({ color: '#ffb0b0', intensity: 0.85 });
      c.post('uTint', new THREE.Vector3(1.1, 0.85, 0.9));
      c.on('frame', (dt) => {
        if (Math.random() < dt * 25) c.fx.emit({ x: rnd(-HX - 0.2, HX + 0.2), y: rnd(-HY - 0.2, HY + 0.2), z: rnd(0.02, 0.6), color: '#ffd0d0', count: 1, speed: 0.04, life: 4, size: 0.008, sizeEnd: 0.012, gravity: -0.02, drag: 0.2, additive: false, alpha: 0.7 });
      });
    },
  },
  {
    id: 'carousel',
    name: 'Carousel',
    icon: '🎠',
    rarity: 'rare',
    tags: ['camera'],
    desc: 'The whole room spins slowly around the table. Aim while it turns!',
    apply(c) {
      c.cam({ orbitSpeed: 0.22 });
      const bulbs = [];
      const geo = new THREE.SphereGeometry(0.008, 8, 6);
      for (let i = 0; i < 40; i++) {
        const t = i / 40;
        const per = 2 * (2 * HX + 0.3) + 2 * (2 * HY + 0.3);
        let d = t * per;
        let x;
        let y;
        const lx = 2 * HX + 0.3;
        const ly = 2 * HY + 0.3;
        if (d < lx) (x = -lx / 2 + d), (y = -ly / 2);
        else if ((d -= lx) < ly) (x = lx / 2), (y = -ly / 2 + d);
        else if ((d -= ly) < lx) (x = lx / 2 - d), (y = ly / 2);
        else (d -= lx), (x = -lx / 2), (y = ly / 2 - d);
        const m = new THREE.Mesh(geo, glow(i % 2 ? '#ffd23f' : '#ff4fd8', 3));
        m.position.set(x, 0.06, -y);
        bulbs.push(c.add(m));
      }
      c.on('frame', () => bulbs.forEach((b, i) => (b.visible = (Math.floor(c.time * 4) + i) % 3 !== 0)));
    },
  },
  {
    id: 'cue_cam',
    name: 'First Person',
    icon: '🎥',
    rarity: 'common',
    tags: ['camera'],
    desc: 'The camera drops down behind the cue ball. Aim like a pro on TV.',
    apply(c) {
      c.on('frame', () => {
        const m = c.match;
        const cue = c.world.cue();
        if (!cue) return;
        if (m.state === 'aim' || m.state === 'strike') {
          const a = m.aim.angle;
          c.r.setCueView(cue.x, cue.y, Math.cos(a), Math.sin(a), 0.75, 0.28);
        } else if (m.state === 'rolling' && c.r.rig.mode === 'cue') c.r.setTopView();
      });
      c.onDispose(() => c.r.setTopView());
    },
  },
  {
    id: 'fisheye',
    name: 'Fisheye Lens',
    icon: '🐟',
    rarity: 'common',
    tags: ['post'],
    desc: 'Someone swapped the camera lens. Everything bulges — judge angles carefully.',
    apply(c) {
      c.post('uFisheye', 0.85);
    },
  },
  {
    id: 'happy_hour',
    name: 'Happy Hour',
    icon: '🍺',
    rarity: 'rare',
    tags: ['post', 'camera', 'control'],
    desc: 'You had a few too many. Double vision, swaying camera and a wobbly aim. Hic!',
    apply(c) {
      c.post('uDouble', 0.7);
      c.post('uWobble', 0.7);
      c.cam({ sway: 1 });
      c.aim({ wobble: 0.025 });
      c.force((w, b, h, fs) => {
        b.vx += Math.sin(w.time * 5 + b.id) * 0.06 * h * fs;
        b.vy += Math.cos(w.time * 4 + b.id * 2) * 0.06 * h * fs;
      });
      let next = 2;
      c.on('frame', () => {
        if (c.time > next) {
          next = c.time + 3 + Math.random() * 4;
          c.audio.tone(320, 0.12, { type: 'sine', vol: 0.15, slide: 700 });
          c.match.hud.toast('*hic*', 'mut');
        }
      });
    },
  },
  {
    id: 'sniper',
    name: 'Sniper Mode',
    icon: '🎯',
    rarity: 'rare',
    tags: ['post', 'camera'],
    desc: 'Scope in. The camera zooms toward your target and your shots fly with extra power.',
    apply(c) {
      c.post('uScope', 1);
      c.aim({ powerMul: 1.35, longGuide: true });
      c.trail(0, { color: '#ff3a3a', width: R * 0.8, length: 40 });
      c.on('frame', () => {
        const m = c.match;
        const cue = c.world.cue();
        if (!cue) return;
        if (m.state === 'aim') {
          const a = m.aim.angle;
          const tx = cue.x + Math.cos(a) * 0.45;
          const ty = cue.y + Math.sin(a) * 0.45;
          c.r.focusOn(tx, ty, 1.1, 1.5, 30);
        } else if (c.r.rig.mode === 'focus' && m.state === 'rolling') c.r.setTopView();
      });
      c.onDispose(() => c.r.setTopView());
    },
  },
  {
    id: 'glitch',
    name: 'Glitch in the Matrix',
    icon: '📟',
    rarity: 'rare',
    tags: ['post'],
    desc: 'Reality is corrupted. The screen glitches and balls randomly skip through space.',
    apply(c) {
      c.post('uGlitch', 0.7);
      c.r.baseChroma = 0.6;
      c.onDispose(() => (c.r.baseChroma = 0));
      c.physicsEvery(0.6, (w) => {
        const list = w.balls.filter((b) => b.onTable && !b.frozen);
        if (!list.length) return;
        const b = list[Math.floor(w.rng.next() * list.length)];
        const nx = b.x + (w.rng.next() - 0.5) * 0.16;
        const ny = b.y + (w.rng.next() - 0.5) * 0.16;
        if (w.isFree(nx, ny, b.r, b.id)) {
          if (!w.isSim) c.fx.emit({ x: b.x, y: b.y, color: ['#00ff66', '#ff00aa'], count: 12, speed: 0.4, life: 0.3, size: 0.012 });
          b.x = nx;
          b.y = ny;
          if (!w.isSim) c.audio.tone(80 + Math.random() * 2000, 0.05, { type: 'square', vol: 0.06 });
        }
      });
    },
  },
  {
    id: 'blacklight',
    name: 'Blacklight',
    icon: '🟪',
    rarity: 'common',
    tags: ['mood', 'skin', 'felt'],
    desc: 'UV lights on! Everything glows neon — and the aim guide extends twice as far.',
    apply(c) {
      c.mood({ intensity: 0.12, color: '#8a4bff', env: 0.2, fill: 2 });
      c.feltColor('#2a0a5a');
      c.skin(() => true, (b) => {
        const base = c.r.balls.items.get(b.id)?.baseMat;
        return tinted(c.r, b, { emissive: '#ffffff', emissiveIntensity: 0.75, emissiveMap: base?.map });
      });
      c.bloom(1.0, 0.95);
      c.aim({ longGuide: true });
      for (const b of c.world.balls) c.trail(b.id, { color: b.num === 0 ? '#ffffff' : groupColor(b.num), width: R, length: 30 });
    },
  },
  {
    id: 'blizzard',
    name: 'Blizzard',
    icon: '🌨️',
    rarity: 'rare',
    tags: ['mood'],
    desc: 'A whiteout blizzard with gusting winds that shift every second.',
    apply(c) {
      c.fog('#cfdbe6', 0.18);
      c.mood({ color: '#e6f0ff', intensity: 0.9 });
      c.hook('strike', (w) => (w.data.gust = { x: 0, y: 0, t: 0 }));
      c.hook('step', (w, h) => {
        const g = w.data.gust;
        if (!g || !w.shotActive) return;
        g.t -= h;
        if (g.t <= 0) {
          const a = w.rng.next() * Math.PI * 2;
          g.x = Math.cos(a) * 0.4;
          g.y = Math.sin(a) * 0.4;
          g.t = 1;
        }
      });
      c.force((w, b, h, fs) => {
        const g = w.data.gust;
        if (!g) return;
        b.vx += g.x * h * fs;
        b.vy += g.y * h * fs;
      });
      c.on('frame', (dt) => {
        const g = c.world.data.gust || { x: 0.2, y: 0 };
        for (let i = 0; i < 4; i++) if (Math.random() < dt * 80) c.fx.emit({ x: rnd(-HX - 0.5, HX + 0.5), y: rnd(-HY - 0.5, HY + 0.5), z: rnd(0.1, 1.2), color: '#ffffff', count: 1, speed: 1.2, dir: [g.x || 0.1, g.y], spread: 0.3, dirZ: -0.3, life: 1.4, size: 0.014, gravity: 0.3, drag: 0, additive: false, alpha: 0.9 });
      });
    },
  },
  {
    id: 'thunderstorm',
    name: 'Thunderstorm',
    icon: '⛈️',
    rarity: 'epic',
    tags: ['mood'],
    desc: 'Lightning strikes random balls during every shot, blasting them across the table!',
    apply(c) {
      c.mood({ intensity: 0.45, color: '#b8c8ff', env: 0.4 });
      c.physicsEvery(1.05, (w) => {
        const list = w.balls.filter((b) => b.onTable && !b.frozen);
        if (!list.length) return;
        const b = list[Math.floor(w.rng.next() * list.length)];
        const a = w.rng.next() * Math.PI * 2;
        b.vx += Math.cos(a) * 1.3;
        b.vy += Math.sin(a) * 1.3;
        b.vz = 0.5;
        if (!w.isSim) {
          c.fx.lightning(b.x + rnd(-0.3, 0.3), b.y + rnd(-0.3, 0.3), 2.2, b.x, b.y, b.r, '#dbe8ff', 18, 0.18, 0.35, 0.02);
          c.fx.flash('#e8f0ff', 0.5);
          c.fx.burst(b.x, b.y, '#bfe0ff', 30, 1.4);
          c.fx.decal(b.x, b.y, 0.1, scorch(), { color: '#000', opacity: 0.5, life: 4 });
          c.audio.thunder();
          c.fx.shake(0.02);
        }
      }, -0.4);
      c.on('frame', (dt) => {
        for (let i = 0; i < 3; i++) if (Math.random() < dt * 90) c.fx.emit({ x: rnd(-HX - 0.4, HX + 0.4), y: rnd(-HY - 0.4, HY + 0.4), z: 1.3, color: '#a8b8d0', count: 1, speed: 0.1, life: 0.5, size: 0.006, sizeEnd: 0.006, gravity: 8, drag: 0, alpha: 0.5, dirZ: -1, dir: [0, 0] });
        if (Math.random() < dt * 0.15) {
          c.fx.flash('#ffffff', 0.25);
          c.audio.thunder();
        }
      });
    },
  },
  {
    id: 'meteor_shower',
    name: 'Meteor Shower',
    icon: '☄️',
    rarity: 'legendary',
    tags: ['mood'],
    desc: 'Meteors rain from the sky during your shot. Each impact sends balls flying!',
    apply(c) {
      c.mood({ intensity: 0.6, color: '#ffc8a8' });
      c.hook('strike', (w) => {
        const list = [];
        for (let i = 0; i < 9; i++) list.push({ t: 0.6 + i * 0.6 + w.rng.next() * 0.25, x: (w.rng.next() - 0.5) * 2 * (HX - 0.1), y: (w.rng.next() - 0.5) * 2 * (HY - 0.08), done: false });
        w.data.met = list;
      });
      c.hook('step', (w) => {
        if (!w.data.met || !w.shotActive) return;
        for (const m of w.data.met) {
          if (m.done || w.shotTime < m.t) continue;
          m.done = true;
          radialImpulse(w, m.x, m.y, 0.3, 1.7, { up: 0.7 });
          if (!w.isSim) {
            c.fx.explosion(m.x, m.y, 0.8);
            c.fx.decal(m.x, m.y, 0.18, scorch(), { color: '#000', opacity: 0.65, life: 6 });
            c.audio.boom(0.6);
          }
        }
      });
      c.on('frame', () => {
        const w = c.world;
        if (!w.data.met || !w.shotActive) return;
        for (const m of w.data.met) {
          const dt = m.t - w.shotTime;
          if (m.done || dt > 0.55 || dt < 0) continue;
          const k = dt / 0.55;
          const x = m.x + k * 0.8;
          const y = m.y + k * 0.4;
          const z = k * 1.8;
          c.fx.emit({ x, y, z, color: ['#fff0b0', '#ff8a00', '#ff3a00'], count: 4, speed: 0.1, life: 0.35, size: 0.06, sizeEnd: 0.01, gravity: 0, intensity: 2.2 });
          c.fx.glow(x, y, '#ffb060', 0.12, 0.05, z);
        }
      });
    },
  },
  {
    id: 'ufo',
    name: 'Alien Abduction',
    icon: '🛸',
    rarity: 'epic',
    tags: ['mood'],
    desc: 'A UFO patrols above the table. Its tractor beam lifts and drags any ball it catches.',
    apply(c) {
      const path = (t) => ({ x: Math.sin(t * 0.5) * 0.75, y: Math.sin(t * 0.8 + 1) * 0.3 });
      c.force((w, b, h, fs) => {
        const p = path(w.time);
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.12) return;
        b.vx += (dx / (d + 0.01)) * 1.2 * h * fs + (Math.cos(w.time * 0.5) * 0.375 - b.vx) * 3 * h;
        b.vy += (dy / (d + 0.01)) * 1.2 * h * fs + (Math.cos(w.time * 0.8 + 1) * 0.24 - b.vy) * 3 * h;
        if (b.z < 0.05) b.vz = Math.max(b.vz, 0.25 * fs);
      });
      const ufo = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.SphereGeometry(0.14, 40, 16), physMat({ color: '#b8c0cc', metalness: 1, roughness: 0.2 }));
      hull.scale.y = 0.22;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), physMat({ color: '#7df9ff', transmission: 0.6, roughness: 0, transparent: true, opacity: 0.8, emissive: '#2ad', emissiveIntensity: 0.5 }));
      dome.position.y = 0.02;
      ufo.add(hull, dome);
      const lightsArr = [];
      for (let i = 0; i < 10; i++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), glow(i % 2 ? '#ff3a3a' : '#7dff7a', 4));
        const a = (i / 10) * Math.PI * 2;
        l.position.set(Math.cos(a) * 0.12, -0.01, Math.sin(a) * 0.12);
        ufo.add(l);
        lightsArr.push(l);
      }
      c.add(ufo);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.12, 0.55, 32, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 1.2), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      c.add(beam);
      const spot = c.add(disc(0.12, glowT('#7dff7a', 1.2, 0.35), 0.002));
      c.music('space');
      c.on('frame', () => {
        const p = path(c.world.time);
        ufo.position.set(p.x, 0.62 + Math.sin(c.time * 2) * 0.02, -p.y);
        ufo.rotation.y += 0.02;
        beam.position.set(p.x, 0.32, -p.y);
        beam.material.opacity = 0.18 + 0.06 * Math.sin(c.time * 10);
        spot.position.set(p.x, 0.002, -p.y);
        lightsArr.forEach((l, i) => (l.visible = (Math.floor(c.time * 8) + i) % 2 === 0));
        if (Math.random() < 0.3) c.fx.emit({ x: p.x, y: p.y, z: 0.01, color: '#b8ffcf', count: 1, speed: 0.05, life: 0.8, size: 0.01, gravity: -0.6, radius: 0.1 });
      });
    },
  },
  {
    id: 'haunted',
    name: 'Haunted Table',
    icon: '👻',
    rarity: 'epic',
    tags: ['mood', 'music'],
    desc: 'Three restless ghosts drift across the felt, shoving any ball they pass through.',
    apply(c) {
      const gp = (i, t) => ({ x: Math.sin(t * (0.35 + i * 0.1) + i * 2) * 0.8, y: Math.cos(t * (0.5 + i * 0.07) + i) * 0.35 });
      c.force((w, b, h, fs) => {
        for (let i = 0; i < 3; i++) {
          const p = gp(i, w.time);
          const dx = b.x - p.x;
          const dy = b.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.14 || d < 1e-4) continue;
          const k = (1 - d / 0.14) * 2.4 * fs;
          b.vx += (dx / d) * k * h;
          b.vy += (dy / d) * k * h;
        }
      });
      c.mood({ intensity: 0.4, color: '#c9b0ff', env: 0.4 });
      c.fog('#120a1c', 0.12);
      c.music('spooky');
      const ghostTex = makeCanvasTexture(128, 128, (g) => {
        const grd = g.createRadialGradient(64, 54, 4, 64, 64, 60);
        grd.addColorStop(0, 'rgba(255,255,255,0.95)');
        grd.addColorStop(0.6, 'rgba(220,230,255,0.6)');
        grd.addColorStop(1, 'rgba(200,210,255,0)');
        g.fillStyle = grd;
        g.beginPath();
        g.arc(64, 54, 44, Math.PI, 0);
        g.lineTo(108, 110);
        for (let i = 0; i < 4; i++) g.quadraticCurveTo(97 - i * 22, 96, 86 - i * 22, 112);
        g.closePath();
        g.fill();
        g.fillStyle = '#1a1030';
        g.beginPath();
        g.ellipse(50, 52, 7, 10, 0, 0, Math.PI * 2);
        g.ellipse(78, 52, 7, 10, 0, 0, Math.PI * 2);
        g.fill();
      });
      const ghosts = [0, 1, 2].map(() => c.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: ghostTex, transparent: true, opacity: 0.8, depthWrite: false }))));
      c.on('frame', () => {
        ghosts.forEach((s, i) => {
          const p = gp(i, c.world.time);
          s.position.set(p.x, 0.1 + Math.sin(c.time * 2 + i) * 0.03, -p.y);
          s.scale.setScalar(0.16);
          s.material.opacity = 0.55 + 0.3 * Math.sin(c.time * 3 + i);
        });
      });
      c.on('collide', () => Math.random() < 0.1 && c.audio.tone(220, 0.8, { type: 'sine', vol: 0.05, slide: 180, rev: true }));
    },
  },
  {
    id: 'deep_space',
    name: 'Deep Space',
    icon: '🪐',
    rarity: 'legendary',
    tags: ['mood', 'felt', 'skin', 'gravity', 'music'],
    desc: 'The table drifts through space. The cue ball is a blazing star and every ball tugs on the others.',
    apply(c) {
      c.hideRoom();
      c.add(skySphere(starsTex(2600)));
      const planet = new THREE.Mesh(new THREE.SphereGeometry(2.2, 64, 32), physMat({ map: planetTex(3, ['#3a1a6a', '#8a3a8a', '#e08a5a', '#ffd0a0']), roughness: 0.9 }));
      planet.position.set(5, -3, -10);
      c.add(planet);
      const ringM = new THREE.Mesh(new THREE.RingGeometry(2.8, 4, 64), new THREE.MeshBasicMaterial({ color: '#d8c0ff', transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
      ringM.position.copy(planet.position);
      ringM.rotation.x = 1.2;
      c.add(ringM);
      c.feltMaterial(new THREE.MeshStandardMaterial({ map: starsTex(800, 1024, 512, '#05031a'), emissive: '#ffffff', emissiveMap: starsTex(800, 1024, 512, '#000000'), emissiveIntensity: 0.8, roughness: 0.9 }));
      c.mood({ intensity: 0.55, color: '#c8d0ff', fill: 0 });
      c.music('space');
      c.param('roll', 0.006);
      c.force((w, b, h, fs) => {
        for (const o of w.balls) {
          if (o === b || !o.onTable) continue;
          pull(b, o.x, o.y, 0.004 * o.m * fs, h, { range: 0.6, soft: 0.01 });
        }
      });
      const sun = new THREE.MeshStandardMaterial({ color: '#fff2c0', emissive: '#ffb030', emissiveIntensity: 2.5 });
      c.skin(isCue, () => sun);
      const sunLight = new THREE.PointLight('#ffcc66', 1.5, 1.2, 1.5);
      c.add(sunLight);
      c.bloom(1.1, 1.1);
      c.on('frame', () => {
        planet.rotation.y += 0.001;
        const cue = c.world.cue();
        if (cue) sunLight.position.set(cue.x, cue.r + 0.05, -cue.y);
      });
    },
  },
];
