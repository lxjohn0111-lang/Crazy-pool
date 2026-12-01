// Visual effects engine: GPU point particles, shockwaves, ribbon trails, beams/lightning, decals.
import * as THREE from 'three';
import { makeRadialSprite } from './textures.js';
import { R } from '../physics/table.js';

const PVS = /* glsl */ `
attribute float size;
attribute float alpha;
attribute vec3 color;
varying vec3 vColor;
varying float vAlpha;
uniform float uScale;
void main(){
  vColor = color;
  vAlpha = alpha;
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  gl_PointSize = size * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const PFS = /* glsl */ `
uniform sampler2D uTex;
varying vec3 vColor;
varying float vAlpha;
void main(){
  vec4 t = texture2D(uTex, gl_PointCoord);
  gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
}`;

class ParticleSystem {
  constructor(scene, capacity, additive, tex) {
    this.cap = capacity;
    this.n = 0;
    const f = (k) => new Float32Array(capacity * k);
    this.p = f(3);
    this.v = f(3);
    this.c = f(3);
    this.life = f(1);
    this.max = f(1);
    this.s0 = f(1);
    this.s1 = f(1);
    this.grav = f(1);
    this.drag = f(1);
    this.a0 = f(1);
    this.floorBounce = new Uint8Array(capacity);
    this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(f(3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(f(3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(f(1), 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(f(1), 1).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.aPos);
    this.geo.setAttribute('color', this.aCol);
    this.geo.setAttribute('size', this.aSize);
    this.geo.setAttribute('alpha', this.aAlpha);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uScale: { value: 600 } },
      vertexShader: PVS,
      fragmentShader: PFS,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 10 : 9;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, r, g, b, life, s0, s1, grav, drag, alpha = 1, bounce = 0) {
    let i = this.n;
    if (i >= this.cap) {
      // overwrite a random old particle
      i = Math.floor(Math.random() * this.cap);
    } else this.n++;
    this.p[i * 3] = x;
    this.p[i * 3 + 1] = y;
    this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx;
    this.v[i * 3 + 1] = vy;
    this.v[i * 3 + 2] = vz;
    this.c[i * 3] = r;
    this.c[i * 3 + 1] = g;
    this.c[i * 3 + 2] = b;
    this.life[i] = 0;
    this.max[i] = life;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.a0[i] = alpha;
    this.floorBounce[i] = bounce;
  }

  update(dt) {
    let w = 0;
    const P = this.aPos.array;
    const C = this.aCol.array;
    const S = this.aSize.array;
    const A = this.aAlpha.array;
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt;
      if (this.life[i] >= this.max[i]) continue;
      // compact
      if (w !== i) {
        for (let k = 0; k < 3; k++) {
          this.p[w * 3 + k] = this.p[i * 3 + k];
          this.v[w * 3 + k] = this.v[i * 3 + k];
          this.c[w * 3 + k] = this.c[i * 3 + k];
        }
        this.life[w] = this.life[i];
        this.max[w] = this.max[i];
        this.s0[w] = this.s0[i];
        this.s1[w] = this.s1[i];
        this.grav[w] = this.grav[i];
        this.drag[w] = this.drag[i];
        this.a0[w] = this.a0[i];
        this.floorBounce[w] = this.floorBounce[i];
      }
      const dk = Math.max(0, 1 - this.drag[w] * dt);
      this.v[w * 3] *= dk;
      this.v[w * 3 + 1] = this.v[w * 3 + 1] * dk - this.grav[w] * dt;
      this.v[w * 3 + 2] *= dk;
      this.p[w * 3] += this.v[w * 3] * dt;
      this.p[w * 3 + 1] += this.v[w * 3 + 1] * dt;
      this.p[w * 3 + 2] += this.v[w * 3 + 2] * dt;
      if (this.floorBounce[w] && this.p[w * 3 + 1] < 0.002) {
        this.p[w * 3 + 1] = 0.002;
        this.v[w * 3 + 1] = Math.abs(this.v[w * 3 + 1]) * 0.35;
        this.v[w * 3] *= 0.6;
        this.v[w * 3 + 2] *= 0.6;
      }
      const t = this.life[w] / this.max[w];
      P[w * 3] = this.p[w * 3];
      P[w * 3 + 1] = this.p[w * 3 + 1];
      P[w * 3 + 2] = this.p[w * 3 + 2];
      C[w * 3] = this.c[w * 3];
      C[w * 3 + 1] = this.c[w * 3 + 1];
      C[w * 3 + 2] = this.c[w * 3 + 2];
      S[w] = this.s0[w] + (this.s1[w] - this.s0[w]) * t;
      A[w] = this.a0[w] * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9);
      w++;
    }
    this.n = w;
    this.geo.setDrawRange(0, w);
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
    this.aSize.needsUpdate = true;
    this.aAlpha.needsUpdate = true;
  }
}

const _col = new THREE.Color();

export class FX {
  constructor(scene, camera, quality) {
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.group = new THREE.Group();
    scene.add(this.group);
    const spark = makeRadialSprite(64);
    const soft = makeRadialSprite(128, [
      [0, 'rgba(255,255,255,0.9)'],
      [0.5, 'rgba(255,255,255,0.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    const capMul = quality.particles;
    this.add = new ParticleSystem(this.group, Math.floor(5000 * capMul), true, spark);
    this.norm = new ParticleSystem(this.group, Math.floor(2500 * capMul), false, soft);
    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 64);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.trails = new Map();
    this.beams = [];
    this.decals = [];
    this.beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.beamGeo = new THREE.BufferGeometry();
    this.beamMesh = new THREE.Mesh(this.beamGeo, this.beamMat);
    this.beamMesh.frustumCulled = false;
    this.beamMesh.renderOrder = 11;
    this.group.add(this.beamMesh);
    this.trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.trailMatNormal = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    // hooks set by renderer
    this.onShake = () => {};
    this.onFlash = () => {};
    this.onText = () => {};
    this.onChroma = () => {};
    this.onHitStop = () => {};
    this.timeScaleHook = () => {};
  }

  // ---- particles (physics coordinates: x, y on table, z up)
  emit(o) {
    const n = Math.max(1, Math.round((o.count ?? 20) * this.quality.particles));
    const sys = o.additive === false ? this.norm : this.add;
    const cols = Array.isArray(o.color) ? o.color : [o.color ?? '#ffffff'];
    const intensity = o.intensity ?? 1;
    for (let i = 0; i < n; i++) {
      _col.set(cols[Math.floor(Math.random() * cols.length)]);
      const a = Math.random() * Math.PI * 2;
      const up = o.up ?? 0.5;
      const sp = (o.speed ?? 1) * (0.3 + Math.random() * 0.7);
      let dx, dy, dz;
      if (o.dir) {
        const spread = o.spread ?? 0.5;
        const ang = Math.atan2(o.dir[1], o.dir[0]) + (Math.random() - 0.5) * spread * 2;
        dx = Math.cos(ang);
        dy = Math.sin(ang);
        dz = (o.dirZ ?? 0) + (Math.random() - 0.3) * up;
      } else {
        const el = (Math.random() * 0.5 + 0.5) * up;
        dx = Math.cos(a) * (1 - el * 0.5);
        dy = Math.sin(a) * (1 - el * 0.5);
        dz = el + (o.flat ? 0 : Math.random() * up);
      }
      const rad = o.radius ?? 0;
      const ox = o.x + (rad ? (Math.random() - 0.5) * 2 * rad : 0);
      const oy = o.y + (rad ? (Math.random() - 0.5) * 2 * rad : 0);
      const oz = (o.z ?? R) + (o.zJitter ? Math.random() * o.zJitter : 0);
      sys.spawn(
        ox,
        oz,
        -oy,
        dx * sp,
        dz * sp,
        -dy * sp,
        _col.r * intensity,
        _col.g * intensity,
        _col.b * intensity,
        (o.life ?? 0.8) * (0.6 + Math.random() * 0.8),
        (o.size ?? 0.03) * (0.6 + Math.random() * 0.8),
        (o.sizeEnd ?? o.size ?? 0.03) * (0.6 + Math.random() * 0.8),
        o.gravity ?? 2,
        o.drag ?? 1.5,
        o.alpha ?? 1,
        o.bounce ? 1 : 0
      );
    }
  }

  burst(x, y, color = '#fff', count = 30, speed = 1.2, z = R) {
    this.emit({ x, y, z, color, count, speed, life: 0.6, size: 0.025, sizeEnd: 0.005, gravity: 3, up: 0.8, bounce: true });
  }
  sparks(x, y, color = '#ffcc66', count = 24, speed = 2.2) {
    this.emit({ x, y, color, count, speed, life: 0.45, size: 0.015, sizeEnd: 0.002, gravity: 6, up: 0.9, drag: 2, bounce: true, intensity: 2 });
  }
  smoke(x, y, color = '#888', count = 12, size = 0.12, z = R) {
    this.emit({ x, y, z, color, count, speed: 0.25, life: 1.6, size: size * 0.5, sizeEnd: size * 1.6, gravity: -0.15, up: 1, additive: false, alpha: 0.5, drag: 1 });
  }
  glow(x, y, color = '#fff', size = 0.2, life = 0.4, z = R) {
    this.emit({ x, y, z, color, count: 1, speed: 0, life, size, sizeEnd: size * 1.6, gravity: 0, intensity: 1.5 });
  }
  confetti(x, y, count = 80) {
    this.emit({ x, y, z: 0.1, color: ['#ff2bd6', '#00e5ff', '#ffe600', '#7dff1a', '#ff6a00', '#ffffff'], count, speed: 2.4, life: 2.2, size: 0.02, sizeEnd: 0.016, gravity: 2.2, up: 2.5, drag: 1.2, bounce: true, intensity: 1.2 });
  }
  explosion(x, y, scale = 1) {
    this.emit({ x, y, color: ['#fff3b0', '#ffb000', '#ff5a00'], count: 60 * scale, speed: 2.2 * scale, life: 0.6, size: 0.06 * scale, sizeEnd: 0.01, gravity: 1, up: 1.2, intensity: 2.2 });
    this.emit({ x, y, color: ['#ff3d00', '#ff9100'], count: 30 * scale, speed: 3.5 * scale, life: 0.5, size: 0.015, sizeEnd: 0.002, gravity: 6, up: 1.5, bounce: true, intensity: 2.5 });
    this.smoke(x, y, '#333', 18 * scale, 0.22 * scale);
    this.shockwave(x, y, '#ffb347', 0.45 * scale, 0.5);
    this.shockwave(x, y, '#ffffff', 0.25 * scale, 0.3);
    this.glow(x, y, '#ffd28a', 0.6 * scale, 0.35);
    this.onShake(0.025 * scale);
    this.onFlash('#ffcc88', 0.35 * scale);
    this.onChroma(0.6 * scale);
  }

  // ---- shockwave rings
  shockwave(x, y, color = '#ffffff', radius = 0.4, dur = 0.5, z = 0.004) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.set(x, z, -y);
    m.renderOrder = 8;
    this.group.add(m);
    this.rings.push({ m, t: 0, dur, radius });
  }

  // ---- ribbon trails following a ball
  trail(id, opts = {}) {
    if (this.trails.has(id)) return this.trails.get(id);
    const n = opts.length ?? 40;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 2 * 4), 4));
    const idx = [];
    for (let i = 0; i < n - 1; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, opts.additive === false ? this.trailMatNormal : this.trailMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    this.group.add(mesh);
    const tr = { id, n, pts: [], mesh, geo, color: new THREE.Color(opts.color ?? '#ffffff'), width: opts.width ?? R * 1.6, rainbow: !!opts.rainbow, alpha: opts.alpha ?? 0.8, h: opts.h, minDist: opts.minDist ?? 0.01, vertical: !!opts.vertical };
    this.trails.set(id, tr);
    return tr;
  }
  removeTrail(id) {
    const tr = this.trails.get(id);
    if (!tr) return;
    this.group.remove(tr.mesh);
    tr.geo.dispose();
    this.trails.delete(id);
  }
  clearTrails() {
    for (const id of [...this.trails.keys()]) this.removeTrail(id);
  }
  feedTrails(world, time) {
    for (const tr of this.trails.values()) {
      const b = world.ball(tr.id);
      if (!b || !b.onTable) {
        if (tr.pts.length) tr.pts.shift();
      } else {
        const last = tr.pts[tr.pts.length - 1];
        const h = tr.h ?? b.z + 0.003;
        if (!last || Math.hypot(last.x - b.x, last.y - b.y) > tr.minDist) tr.pts.push({ x: b.x, y: b.y, z: h, t: time });
        else if (b.speed < 0.02 && tr.pts.length) tr.pts.shift();
        if (tr.pts.length > tr.n) tr.pts.shift();
      }
      const pos = tr.geo.attributes.position.array;
      const col = tr.geo.attributes.color.array;
      const m = tr.pts.length;
      for (let i = 0; i < tr.n; i++) {
        const p = tr.pts[Math.min(i, m - 1)] || { x: 0, y: 0, z: -10 };
        const q = tr.pts[Math.min(i + 1, m - 1)] || p;
        const pp = tr.pts[Math.max(i - 1, 0)] || p;
        let tx = q.x - pp.x;
        let ty = q.y - pp.y;
        const l = Math.hypot(tx, ty) || 1;
        tx /= l;
        ty /= l;
        const f = m > 1 ? Math.min(i, m - 1) / (m - 1) : 0;
        const w = tr.width * 0.5 * (0.2 + 0.8 * f);
        const nx = -ty * w;
        const ny = tx * w;
        if (tr.vertical) {
          pos.set([p.x, 0.001, -p.y, p.x, p.z + tr.width, -p.y], i * 6);
        } else {
          pos.set([p.x + nx, p.z, -(p.y + ny), p.x - nx, p.z, -(p.y - ny)], i * 6);
        }
        let c = tr.color;
        if (tr.rainbow) c = _col.setHSL((time * 0.5 + f * 0.8) % 1, 1, 0.55);
        const a = i < m ? f * tr.alpha : 0;
        col.set([c.r, c.g, c.b, a, c.r, c.g, c.b, a], i * 8);
      }
      tr.geo.attributes.position.needsUpdate = true;
      tr.geo.attributes.color.needsUpdate = true;
    }
  }

  // ---- beams: camera facing jagged/straight strips. pts in physics coords [{x,y,z}]
  beam(pts, opts = {}) {
    const b = { pts, color: new THREE.Color(opts.color ?? '#9fd8ff').multiplyScalar(opts.intensity ?? 2), width: opts.width ?? 0.01, life: opts.life ?? 0.2, t: 0, jitter: opts.jitter ?? 0, flicker: opts.flicker ?? true };
    this.beams.push(b);
    return b;
  }
  lightning(x0, y0, z0, x1, y1, z1, color = '#bfe6ff', segs = 14, jitter = 0.06, life = 0.25, width = 0.012) {
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const j = i === 0 || i === segs ? 0 : jitter;
      pts.push({ x: x0 + (x1 - x0) * t + (Math.random() - 0.5) * j, y: y0 + (y1 - y0) * t + (Math.random() - 0.5) * j, z: z0 + (z1 - z0) * t + (Math.random() - 0.5) * j * 0.5 });
    }
    return this.beam(pts, { color, life, width, jitter: jitter * 0.3 });
  }
  updateBeams(dt) {
    const cam = this.camera.position;
    const positions = [];
    const colors = [];
    const idx = [];
    let vi = 0;
    // draw every live beam at least once before ageing it (per-frame beams must not
    // vanish when a frame takes longer than their lifetime)
    const live = this.beams.filter((b) => b.t < b.life || b.life < 0);
    for (const b of live) {
      const fade = b.life < 0 ? 1 : Math.max(0.15, 1 - b.t / b.life);
      const fl = b.flicker ? 0.6 + Math.random() * 0.4 : 1;
      const pts = b.pts;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[Math.min(i + 1, pts.length - 1)];
        const o = pts[Math.max(i - 1, 0)];
        const px = p.x + (b.jitter ? (Math.random() - 0.5) * b.jitter : 0);
        const py = p.z + (b.jitter ? (Math.random() - 0.5) * b.jitter : 0);
        const pz = -p.y;
        const tx = q.x - o.x;
        const ty = q.z - o.z;
        const tz = -q.y + o.y;
        const vx = cam.x - px;
        const vy = cam.y - py;
        const vz = cam.z - pz;
        let nx = ty * vz - tz * vy;
        let ny = tz * vx - tx * vz;
        let nz = tx * vy - ty * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        const w = b.width * 0.5;
        nx = (nx / nl) * w;
        ny = (ny / nl) * w;
        nz = (nz / nl) * w;
        positions.push(px + nx, py + ny, pz + nz, px - nx, py - ny, pz - nz);
        const a = fade * fl;
        colors.push(b.color.r * a, b.color.g * a, b.color.b * a, b.color.r * a, b.color.g * a, b.color.b * a);
        if (i < pts.length - 1) idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
        vi += 2;
      }
    }
    for (const b of live) b.t += dt;
    this.beams = live;
    this.beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.beamGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.beamGeo.setIndex(idx);
    this.beamMesh.visible = positions.length > 0;
  }

  // ---- decals on felt (scorch marks, paint)
  decal(x, y, size, tex, opts = {}) {
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: new THREE.Color(opts.color ?? '#000'), opacity: opts.opacity ?? 0.7, blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
    m.position.set(x, 0.0008 + this.decals.length * 0.00001, -y);
    m.rotation.y = Math.random() * Math.PI * 2;
    m.renderOrder = 2;
    this.group.add(m);
    const d = { m, life: opts.life ?? 6, t: 0, op: mat.opacity };
    this.decals.push(d);
    if (this.decals.length > 60) this.removeDecal(this.decals[0]);
    return d;
  }
  removeDecal(d) {
    this.group.remove(d.m);
    d.m.geometry.dispose();
    d.m.material.dispose();
    this.decals.splice(this.decals.indexOf(d), 1);
  }
  clearDecals() {
    while (this.decals.length) this.removeDecal(this.decals[0]);
  }

  // ---- screen-level hooks
  shake(a) {
    this.onShake(a);
  }
  flash(color, a) {
    this.onFlash(color, a);
  }
  text(x, y, str, cls) {
    this.onText(x, y, str, cls);
  }
  chroma(a) {
    this.onChroma(a);
  }
  hitStop(t) {
    this.onHitStop(t);
  }

  update(dt) {
    this.add.update(dt);
    this.norm.update(dt);
    this.add.mat.uniforms.uScale.value = window.innerHeight * 0.9 * (this.quality.pixelRatio || 1);
    this.norm.mat.uniforms.uScale.value = this.add.mat.uniforms.uScale.value;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const t = r.t / r.dur;
      if (t >= 1) {
        this.group.remove(r.m);
        r.m.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const e = 1 - Math.pow(1 - t, 3);
      r.m.scale.setScalar(Math.max(0.001, r.radius * e));
      r.m.material.opacity = 1 - t;
    }
    this.updateBeams(dt);
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.t += dt;
      if (d.life > 0 && d.t > d.life) {
        d.m.material.opacity = d.op * Math.max(0, 1 - (d.t - d.life) / 1.5);
        if (d.t > d.life + 1.5) this.removeDecal(d);
      }
    }
  }

  clearAll() {
    this.clearTrails();
    this.clearDecals();
    this.beams.length = 0;
    for (const r of this.rings) {
      this.group.remove(r.m);
      r.m.material.dispose();
    }
    this.rings.length = 0;
    this.add.n = 0;
    this.norm.n = 0;
  }
}
