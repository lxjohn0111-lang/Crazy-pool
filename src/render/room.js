// Moody pool-hall environment: floor, walls, neon signs, billiard lamp, lighting & reflections.
import * as THREE from 'three';
import { makePlankTexture, makeBrickTexture, makeTextTexture, makeCanvasTexture } from './textures.js';
import { HX, HY } from '../physics/table.js';

export class Room {
  constructor(renderer, scene, quality) {
    this.scene = scene;
    this.renderer = renderer;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.quality = quality;
    this.spots = [];
    this.baseIntensity = 3.4;
    this.buildEnvironment();
    this.buildRoom();
    this.buildLamp();
    this.buildLights();
  }

  buildEnvironment() {
    const env = new THREE.Scene();
    const box = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), new THREE.MeshBasicMaterial({ color: 0x0a0807, side: THREE.BackSide }));
    box.position.y = 2;
    env.add(box);
    const emit = (w, h, color, intensity, x, y, z, rx = -Math.PI / 2) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.rotation.x = rx;
      env.add(m);
      return m;
    };
    // three lamp shades => three warm highlights
    for (const x of [-0.75, 0, 0.75]) emit(0.34, 0.34, '#fff1d6', 14, x, 1.25, 0);
    // big soft ceiling bounce
    emit(4, 2.5, '#3a2a1c', 0.6, 0, 3.2, 0);
    // neon accents on walls
    emit(2.4, 0.4, '#ff2bd6', 3, 0, 1.6, -5.5, 0);
    emit(0.4, 2.0, '#00e5ff', 2.5, 5.5, 1.4, 0, 0).rotation.y = -Math.PI / 2;
    emit(0.4, 2.0, '#ffb347', 2, -5.5, 1.4, 1, 0).rotation.y = Math.PI / 2;
    // warm floor bounce
    emit(5, 3, '#2a1608', 0.8, 0, -0.8, 0, -Math.PI / 2);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const rt = pmrem.fromScene(env, 0.035);
    this.envMap = rt.texture;
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.75;
    pmrem.dispose();
  }

  buildRoom() {
    const g = this.group;
    const floorY = -0.79;
    const plank = makePlankTexture();
    plank.repeat.set(5, 5);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshPhysicalMaterial({ map: plank, roughness: 0.55, clearcoat: 0.5, clearcoatRoughness: 0.25 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = floorY;
    floor.receiveShadow = true;
    g.add(floor);
    this.floor = floor;

    // rug under the table
    const rugTex = makeCanvasTexture(1024, 640, (c, w, h) => {
      c.fillStyle = '#3a0d12';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c9a24a';
      c.lineWidth = 10;
      c.strokeRect(30, 30, w - 60, h - 60);
      c.lineWidth = 3;
      c.strokeRect(55, 55, w - 110, h - 110);
      c.fillStyle = 'rgba(201,162,74,0.25)';
      for (let i = 0; i < 18; i++) {
        for (let j = 0; j < 11; j++) {
          c.save();
          c.translate(90 + i * 48, 90 + j * 48);
          c.rotate(Math.PI / 4);
          c.fillRect(-8, -8, 16, 16);
          c.restore();
        }
      }
      // fabric noise
      const img = c.getImageData(0, 0, w, h);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 26;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
      }
      c.putImageData(img, 0, 0);
    });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.2), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = floorY + 0.004;
    rug.receiveShadow = true;
    g.add(rug);

    // walls
    const brick = makeBrickTexture();
    brick.repeat.set(4, 2);
    const wallMat = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9, color: 0x8a7a72 });
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x15100d, roughness: 0.7 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), wallMat);
    back.position.set(0, floorY + 2.5, -4.2);
    back.receiveShadow = true;
    g.add(back);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), panelMat);
    front.position.set(0, floorY + 2.5, 4.2);
    front.rotation.y = Math.PI;
    g.add(front);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), wallMat);
    left.position.set(-5.5, floorY + 2.5, 0);
    left.rotation.y = Math.PI / 2;
    g.add(left);
    const right = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), wallMat);
    right.position.set(5.5, floorY + 2.5, 0);
    right.rotation.y = -Math.PI / 2;
    g.add(right);
    // wainscot panels
    for (const [w, x, z, ry] of [
      [14, 0, -4.19, 0],
      [9, -5.49, 0, Math.PI / 2],
      [9, 5.49, 0, -Math.PI / 2],
    ]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.1), panelMat);
      p.position.set(x, floorY + 0.55, z);
      p.rotation.y = ry;
      g.add(p);
    }

    // neon sign on back wall
    const neonTex = makeTextTexture('CRAZY POOL', { color: '#ffd6f6', glow: '#ff2bd6', blur: 40, stroke: '#ff2bd6', strokeWidth: 6, w: 1024, h: 256, font: '400 150px "Lilita One", Arial Black, sans-serif' });
    this.neonMat = new THREE.MeshBasicMaterial({ map: neonTex, transparent: true, color: new THREE.Color(2.2, 2.2, 2.2), depthWrite: false });
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), this.neonMat);
    neon.position.set(0, floorY + 2.6, -4.15);
    g.add(neon);
    this.neon = neon;
    const neonTex2 = makeTextTexture('8', { color: '#d6fbff', glow: '#00e5ff', blur: 40, stroke: '#00e5ff', strokeWidth: 8, w: 256, h: 256, font: '400 200px "Lilita One", Arial Black, sans-serif' });
    const neon2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: neonTex2, transparent: true, color: new THREE.Color(2, 2, 2), depthWrite: false }));
    neon2.position.set(5.45, floorY + 2.2, -1.2);
    neon2.rotation.y = -Math.PI / 2;
    g.add(neon2);
    const neon3 = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.55),
      new THREE.MeshBasicMaterial({
        map: makeTextTexture('OPEN 24/7', { color: '#fff3d1', glow: '#ffb347', blur: 30, stroke: '#ff8a00', strokeWidth: 5, w: 1024, h: 256, font: '400 140px "Lilita One", Arial Black, sans-serif' }),
        transparent: true,
        color: new THREE.Color(1.8, 1.8, 1.8),
        depthWrite: false,
      })
    );
    neon3.position.set(-5.45, floorY + 2.4, 0.8);
    neon3.rotation.y = Math.PI / 2;
    g.add(neon3);

    // LED strips along the floor edges for depth
    const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.25, 1.6) });
    for (const [w, x, z, ry] of [
      [14, 0, -4.18, 0],
      [9, -5.48, 0, Math.PI / 2],
      [9, 5.48, 0, -Math.PI / 2],
    ]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.025), stripMat);
      s.position.set(x, floorY + 1.12, z);
      s.rotation.y = ry;
      g.add(s);
    }
    this.stripMat = stripMat;

    // a few bar stools / props as silhouettes
    const stoolMat = new THREE.MeshPhysicalMaterial({ color: 0x1a1a1a, metalness: 0.9, roughness: 0.3 });
    const seatMat = new THREE.MeshPhysicalMaterial({ color: 0x5a0d12, roughness: 0.5, clearcoat: 0.6 });
    for (const [x, z] of [
      [-2.6, -3.2],
      [-1.6, -3.3],
      [2.2, -3.2],
      [3.2, -3.25],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.7, 12), stoolMat);
      leg.position.set(x, floorY + 0.35, z);
      g.add(leg);
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.08, 24), seatMat);
      seat.position.set(x, floorY + 0.74, z);
      seat.castShadow = true;
      g.add(seat);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.02, 24), stoolMat);
      base.position.set(x, floorY + 0.01, z);
      g.add(base);
    }
    // cue rack on the side wall
    const rackMat = new THREE.MeshPhysicalMaterial({ color: 0x3a1608, roughness: 0.5, clearcoat: 1 });
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 1.2), rackMat);
    rack.position.set(5.46, floorY + 1.5, 1.8);
    g.add(rack);
    const cueMat = new THREE.MeshPhysicalMaterial({ color: 0xd9b98a, roughness: 0.4, clearcoat: 1 });
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.014, 1.45, 8), cueMat);
      c.position.set(5.42, floorY + 1.4, 1.35 + i * 0.18);
      g.add(c);
    }
  }

  buildLamp() {
    const lamp = new THREE.Group();
    const brass = new THREE.MeshPhysicalMaterial({ color: 0xb08d57, metalness: 1, roughness: 0.25 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b4d2a, roughness: 0.15, metalness: 0.1, clearcoat: 1, side: THREE.DoubleSide, emissive: 0x062a16, emissiveIntensity: 0.6 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.03, 0.05), brass);
    lamp.add(bar);
    this.bulbs = [];
    for (const x of [-0.75, 0, 0.75]) {
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 0.2, 32, 1, true), glass);
      shade.position.set(x, -0.12, 0);
      lamp.add(shade);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 24), brass);
      cap.position.set(x, -0.02, 0);
      lamp.add(cap);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.2, 4) }));
      bulb.position.set(x, -0.15, 0);
      lamp.add(bulb);
      this.bulbs.push(bulb);
    }
    for (const x of [-0.9, 0.9]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 2.5, 6), brass);
      chain.position.set(x, 1.25, 0);
      lamp.add(chain);
    }
    lamp.position.set(0, 1.18, 0);
    this.lamp = lamp;
    this.group.add(lamp);
  }

  buildLights() {
    const scene = this.scene;
    const q = this.quality;
    const shadowCount = q.shadows;
    const xs = [-0.75, 0, 0.75];
    xs.forEach((x, i) => {
      const s = new THREE.SpotLight(0xfff0dc, this.baseIntensity, 4.5, 1.05, 0.85, 1.6);
      s.position.set(x, 1.05, 0);
      s.target.position.set(x * 0.9, 0, 0);
      const cast = shadowCount >= 3 || (shadowCount === 1 && i === 1) || (shadowCount === 2 && i !== 1);
      s.castShadow = cast;
      if (cast) {
        s.shadow.mapSize.set(q.shadowMap, q.shadowMap);
        s.shadow.bias = -0.00015;
        s.shadow.normalBias = 0.002;
        s.shadow.radius = 4;
        s.shadow.camera.near = 0.3;
        s.shadow.camera.far = 3;
      }
      scene.add(s);
      scene.add(s.target);
      this.spots.push(s);
    });
    // compensate for shadowless lights so the table brightness is constant
    this.hemi = new THREE.HemisphereLight(0x8a7a6a, 0x1a0f08, 0.35);
    scene.add(this.hemi);
    this.fill = new THREE.PointLight(0xff4fd8, 2.5, 9, 1.5);
    this.fill.position.set(0, 1.8, -3.6);
    scene.add(this.fill);
    this.fill2 = new THREE.PointLight(0x2fd8ff, 2, 9, 1.5);
    this.fill2.position.set(4.8, 1.6, -1);
    scene.add(this.fill2);
    this.mood = { intensity: 1, color: new THREE.Color(0xfff0dc) };
    this.baseFog = new THREE.FogExp2(0x0b0706, 0.06);
    scene.fog = this.baseFog;
    scene.background = new THREE.Color(0x060403);
  }

  setLampVisibleForCamera(camY) {
    this.lamp.visible = camY < 1.55;
  }

  // mood: { intensity, color, hemi, fog, background }
  applyMood(m = {}) {
    const k = m.intensity ?? 1;
    const color = new THREE.Color(m.color ?? 0xfff0dc);
    for (const s of this.spots) {
      s.intensity = this.baseIntensity * k;
      s.color.copy(color);
    }
    this.hemi.intensity = 0.35 * (m.hemi ?? 1);
    this.scene.environmentIntensity = 0.75 * (m.env ?? 1);
    this.fill.intensity = 2.5 * (m.fill ?? 1);
    this.fill2.intensity = 2 * (m.fill ?? 1);
    for (const b of this.bulbs) b.material.color.setRGB(6 * k, 5.2 * k, 4 * k);
  }

  update(t) {
    // gentle neon flicker
    const f = 2.2 * (0.92 + 0.08 * Math.sin(t * 37) * Math.sin(t * 3.1)) * (Math.sin(t * 0.7) > 0.995 ? 0.3 : 1);
    this.neonMat.color.setScalar(f);
  }
}

export const TABLE_EXTENTS = { hx: HX + 0.18, hy: HY + 0.18 };
