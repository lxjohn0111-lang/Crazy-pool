// Ball meshes: photoreal resin balls, rolling rotation, contact shadows, pocket drop animations, skins.
import * as THREE from 'three';
import { R } from '../physics/table.js';
import { makeBallTexture, makeShadowBlob, ballBaseColor } from './textures.js';
import { BALL_SETS } from '../meta/cosmetics.js';

const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const FLOOR_Y = -0.79;

export class BallsView {
  constructor(scene, quality) {
    this.scene = scene;
    this.quality = quality;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.geo = new THREE.SphereGeometry(R, quality.ballSeg, Math.round(quality.ballSeg * 0.66));
    this.shadowTex = makeShadowBlob();
    this.shadowGeo = new THREE.PlaneGeometry(R * 3.2, R * 3.2);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.ringGeo = new THREE.RingGeometry(R * 1.18, R * 1.42, 40);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.4, 1.4), transparent: true, opacity: 0.0, depthWrite: false });
    this.items = new Map();
    this.textures = new Map();
    this.mats = new Map();
    this.anims = [];
    this.ballSet = 'classic';
    this.hidden = new Set();
    this.extraFactory = null; // mutators can provide materials for extra balls
  }

  setBallSet(key) {
    if (this.ballSet === key && this.mats.size) return;
    this.ballSet = key;
    for (const m of this.mats.values()) {
      m.map?.dispose();
      m.dispose();
    }
    this.mats.clear();
    for (const it of this.items.values()) {
      if (it.num >= 0) {
        it.baseMat = this.materialFor(it.num);
        if (!it.override) it.mesh.material = it.baseMat;
      }
    }
  }

  materialFor(num) {
    if (this.mats.has(num)) return this.mats.get(num);
    const set = BALL_SETS[this.ballSet] || BALL_SETS.classic;
    const texOpts = set.tex ? set.tex(num) : {};
    const tex = makeBallTexture(num, this.quality.ballTex, texOpts);
    const params = {
      map: tex,
      roughness: 0.1,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.035,
      envMapIntensity: 0.55,
      ...(set.mat ? set.mat(num) : {}),
    };
    if (set.emissiveMap) params.emissiveMap = tex;
    const mat = new THREE.MeshPhysicalMaterial(params);
    this.mats.set(num, mat);
    return mat;
  }

  extraMaterial(color = '#cccccc') {
    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  }

  ensure(b) {
    let it = this.items.get(b.id);
    if (it) return it;
    const mat = b.num >= 0 ? this.materialFor(b.num) : b.mat || this.extraMaterial(b.color);
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    // random initial orientation so numbers are not all aligned
    mesh.quaternion.setFromEuler(new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28));
    if (b.num > 0) mesh.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2 + (Math.random() - 0.5) * 0.6, Math.random() * 6.28, 0));
    const shadow = new THREE.Mesh(this.shadowGeo, new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.85, color: 0x000000 }));
    shadow.renderOrder = 1;
    const ring = new THREE.Mesh(this.ringGeo, this.ringMat.clone());
    ring.visible = false;
    this.group.add(mesh, shadow, ring);
    it = { id: b.id, num: b.num, mesh, shadow, ring, baseMat: mat, override: null, state: 'table', dropT: 0, visible: true, scale: 1, squash: 0 };
    this.items.set(b.id, it);
    return it;
  }

  remove(id) {
    const it = this.items.get(id);
    if (!it) return;
    this.group.remove(it.mesh, it.shadow, it.ring);
    it.shadow.material.dispose();
    it.ring.material.dispose();
    if (it.num < 0 && it.baseMat && !this.mats.has(it.baseMat)) it.baseMat.dispose?.();
    this.items.delete(id);
  }

  clear() {
    for (const id of [...this.items.keys()]) this.remove(id);
    this.anims.length = 0;
  }

  setOverride(id, mat) {
    const it = this.items.get(id);
    if (!it) return;
    it.override = mat;
    it.mesh.material = mat || it.baseMat;
  }

  setGeometry(id, geo) {
    const it = this.items.get(id);
    if (!it) return;
    it.mesh.geometry = geo || this.geo;
  }

  setHighlights(ids, color = '#ffffff') {
    for (const it of this.items.values()) {
      const on = ids.includes(it.id);
      it.ring.visible = on;
      if (on) it.ring.material.color.set(color);
    }
  }

  startPocketAnim(b, pocket) {
    const it = this.items.get(b.id);
    if (!it) return;
    it.state = 'drop';
    it.dropT = 0;
    it.drop = {
      x0: b.x,
      y0: b.y,
      px: pocket.x,
      py: pocket.y,
      vx: b.vx,
      vy: b.vy,
    };
  }

  startOffTableAnim(b) {
    const it = this.items.get(b.id);
    if (!it) return;
    it.state = 'fly';
    it.fly = { x: b.x, y: b.y, z: b.z + R, vx: b.vx * 0.8, vy: b.vy * 0.8, vz: Math.max(b.vz, 1.2), t: 0 };
  }

  // Place a ball back on the table (respot) — ensures visible again
  revive(b) {
    const it = this.ensure(b);
    it.state = 'table';
    it.mesh.visible = true;
    it.shadow.visible = true;
  }

  update(world, dt, simDt, time) {
    const seen = new Set();
    for (const b of world.balls) {
      seen.add(b.id);
      const it = this.ensure(b);
      const sc = b.r / R;
      if (b.onTable) {
        if (it.state !== 'table') {
          it.state = 'table';
          it.mesh.visible = true;
        }
        it.mesh.position.set(b.x, b.z + b.r, -b.y);
        // rolling rotation from angular velocity
        const wx = b.wx;
        const wy = b.wz;
        const wz = -b.wy;
        const wl = Math.hypot(wx, wy, wz);
        if (wl > 1e-6 && simDt > 0) {
          _v.set(wx / wl, wy / wl, wz / wl);
          _q.setFromAxisAngle(_v, wl * simDt);
          it.mesh.quaternion.premultiply(_q);
        }
        // squash & stretch for juicy impacts (mutators set b.squash)
        if (it.squash > 0) it.squash = Math.max(0, it.squash - dt * 6);
        const sq = 1 - it.squash * 0.25;
        it.mesh.scale.set(sc / Math.sqrt(sq), sc * sq, sc / Math.sqrt(sq));
        it.shadow.visible = !this.hidden.has(b.id);
        it.shadow.position.set(b.x + 0.006, 0.0006, -b.y - 0.004);
        const lift = Math.min(1, b.z / 0.25);
        it.shadow.scale.setScalar(sc * (1 + lift * 0.8));
        it.shadow.material.opacity = 0.85 * (1 - lift * 0.8);
        it.ring.position.set(b.x, 0.0012, -b.y);
        it.ring.scale.setScalar(sc);
        if (it.ring.visible) it.ring.material.opacity = 0.45 + 0.25 * Math.sin(time * 5);
        it.mesh.visible = !this.hidden.has(b.id);
      } else if (it.state === 'table' && b.pocketed) {
        // pocket event missed? start the animation now
        const pk = world.pockets.find((p) => p.id === b.pocketId) || { x: b.x, y: b.y };
        this.startPocketAnim(b, pk);
      }
      if (it.state === 'drop') {
        it.dropT += dt;
        const d = it.drop;
        const t = it.dropT;
        // slide toward pocket centre while falling
        const k = Math.min(1, t / 0.18);
        const x = d.x0 + (d.px - d.x0) * k + d.vx * 0.02 * k;
        const y = d.y0 + (d.py - d.y0) * k + d.vy * 0.02 * k;
        const fall = Math.max(0, t - 0.06);
        const z = R - 4.9 * fall * fall * 1.4;
        it.mesh.position.set(x, Math.max(z, -0.14), -y);
        it.shadow.visible = false;
        it.ring.visible = false;
        if (t > 0.45) {
          it.state = 'gone';
          it.mesh.visible = false;
        }
      } else if (it.state === 'fly') {
        const f = it.fly;
        f.t += dt;
        f.vz -= 9.81 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.z += f.vz * dt;
        if (f.z < FLOOR_Y + R) {
          f.z = FLOOR_Y + R;
          f.vz = Math.abs(f.vz) * 0.45;
          f.vx *= 0.7;
          f.vy *= 0.7;
        }
        it.mesh.position.set(f.x, f.z, -f.y);
        it.shadow.visible = false;
        it.ring.visible = false;
        if (f.t > 2.2) {
          it.state = 'gone';
          it.mesh.visible = false;
        }
      } else if (!b.onTable && it.state === 'table') {
        it.mesh.visible = false;
        it.shadow.visible = false;
      }
    }
    for (const id of [...this.items.keys()]) if (!seen.has(id)) this.remove(id);
  }

  meshOf(id) {
    return this.items.get(id)?.mesh;
  }
}

export { ballBaseColor };
