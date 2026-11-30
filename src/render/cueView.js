// Cue stick model + pose, and the aiming guide overlays.
import * as THREE from 'three';
import { R } from '../physics/table.js';
import { makeCueTexture, cueProfile, CUE_LENGTH, CUE_STYLES, makeRadialSprite } from './textures.js';

export class CueView {
  constructor(scene) {
    this.scene = scene;
    const pts = cueProfile().map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(pts, 32);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / CUE_LENGTH);
    geo.computeVertexNormals();
    this.geo = geo;
    this.mat = new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.18, envMapIntensity: 0.6 });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.castShadow = true;
    this.group = new THREE.Group();
    this.group.add(this.mesh);
    scene.add(this.group);
    this.style = null;
    this.setStyle('classic');
    this.opacity = 1;
    this.wobble = 0;
  }

  setStyle(key) {
    if (this.style === key) return;
    this.style = key;
    const st = CUE_STYLES[key] || CUE_STYLES.classic;
    const tex = makeCueTexture(key);
    this.mat.map?.dispose();
    this.mat.map = tex;
    this.mat.metalness = st.metal ? 0.6 : 0;
    this.mat.roughness = st.metal ? 0.25 : 0.35;
    if (st.glow) {
      this.mat.emissiveMap = tex;
      this.mat.emissive = new THREE.Color(1, 1, 1);
      this.mat.emissiveIntensity = 0.35;
    } else {
      this.mat.emissiveMap = null;
      this.mat.emissive = new THREE.Color(0, 0, 0);
    }
    this.mat.needsUpdate = true;
  }

  // Pose the cue behind ball (physics coords) aiming along (dx, dy).
  pose(bx, by, bz, br, dx, dy, pull, side = 0, vert = 0, elevDeg = 5) {
    const e = (elevDeg * Math.PI) / 180;
    const gap = 0.004 + pull;
    const px = -dy;
    const py = dx;
    const so = side * br * 0.55;
    const vo = vert * br * 0.55;
    const ce = Math.cos(e);
    const se = Math.sin(e);
    const tipX = bx - dx * (br + gap) * ce + px * so;
    const tipY = by - dy * (br + gap) * ce + py * so;
    const tipZ = bz + br + vo + (br + gap) * se;
    this.group.position.set(tipX, tipZ, -tipY);
    const dir = new THREE.Vector3(-dx * ce, se, dy * ce).normalize();
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    if (this.wobble) {
      this.mesh.rotation.z = Math.sin(performance.now() / 90) * 0.01 * this.wobble;
    } else this.mesh.rotation.z = 0;
  }

  setVisible(v) {
    this.group.visible = v;
  }

  setOpacity(o) {
    this.opacity = o;
    this.mat.transparent = o < 1;
    this.mat.opacity = o;
    this.group.visible = o > 0.01;
  }
}

// ------------------------------------------------------------------ aim guide
export class AimView {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.renderOrder = 5;
    scene.add(this.group);
    const lineTex = makeLineTexture();
    this.lineMat = new THREE.MeshBasicMaterial({ map: lineTex, transparent: true, depthWrite: false, depthTest: false, color: new THREE.Color(1.6, 1.6, 1.6), opacity: 0.9, blending: THREE.AdditiveBlending });
    this.subMat = this.lineMat.clone();
    this.subMat.opacity = 0.55;
    this.pathMat = this.lineMat.clone();
    this.pathMat.color = new THREE.Color(0.5, 1.6, 2.2);
    this.pathMat2 = this.lineMat.clone();
    this.pathMat2.color = new THREE.Color(2.2, 1.6, 0.4);
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.planeGeo.rotateX(-Math.PI / 2);
    this.planeGeo.translate(0.5, 0, 0);
    this.cueLine = this.makeRibbon(this.lineMat);
    this.objLine = this.makeRibbon(this.subMat);
    this.defLine = this.makeRibbon(this.subMat);
    this.bankLine = this.makeRibbon(this.subMat);
    const ringGeo = new THREE.RingGeometry(R * 0.93, R * 1.02, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.ghost = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 2), transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
    this.ghost.renderOrder = 6;
    this.group.add(this.ghost);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeRadialSprite(64), color: 0xffffff, transparent: true, opacity: 0.25, depthTest: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(R * 4);
    this.ghostGlow = glow;
    this.group.add(glow);
    this.wrong = new THREE.Mesh(
      new THREE.RingGeometry(R * 0.6, R * 0.75, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3344, transparent: true, depthTest: false })
    );
    this.group.add(this.wrong);
    this.paths = [];
    this.visible = true;
    this.group.visible = false;
  }

  makeRibbon(mat) {
    const m = new THREE.Mesh(this.planeGeo, mat);
    m.visible = false;
    m.renderOrder = 5;
    this.group.add(m);
    return m;
  }

  setRibbon(m, x0, y0, x1, y1, width, h = R) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-4) {
      m.visible = false;
      return;
    }
    m.visible = true;
    m.position.set(x0, h, -y0);
    m.rotation.y = Math.atan2(y1 - y0, x1 - x0);
    m.scale.set(len, 1, width);
  }

  hide() {
    this.group.visible = false;
  }

  /**
   * info: { cue:{x,y,r}, cast: result of world.castBall, dx, dy, legal: bool, lengthMul }
   */
  show(info) {
    this.group.visible = true;
    const { cue, cast, dx, dy } = info;
    const k = info.lengthMul ?? 1;
    this.setRibbon(this.cueLine, cue.x, cue.y, cast.x, cast.y, 0.006);
    this.ghost.visible = true;
    this.ghost.position.set(cast.x, cue.z + cue.r, -cast.y);
    this.ghost.scale.setScalar(cue.r / R);
    this.ghostGlow.position.copy(this.ghost.position);
    this.ghostGlow.visible = true;
    this.objLine.visible = false;
    this.defLine.visible = false;
    this.bankLine.visible = false;
    this.wrong.visible = false;
    if (cast.kind === 'ball' || cast.kind === 'circle') {
      const nx = cast.nx;
      const ny = cast.ny;
      const cut = Math.max(0, dx * nx + dy * ny); // cos of cut angle
      if (cast.kind === 'ball') {
        const tb = cast.target;
        const objLen = (0.12 + 0.5 * cut) * k;
        this.setRibbon(this.objLine, tb.x, tb.y, tb.x + nx * objLen, tb.y + ny * objLen, 0.005);
        // cue ball tangent line
        let tx = dx - nx * cut;
        let ty = dy - ny * cut;
        const tl = Math.hypot(tx, ty);
        if (tl > 1e-3) {
          tx /= tl;
          ty /= tl;
          const defLen = (0.05 + 0.3 * (1 - cut)) * k;
          this.setRibbon(this.defLine, cast.x, cast.y, cast.x + tx * defLen, cast.y + ty * defLen, 0.004);
        }
        if (info.legal === false) {
          this.wrong.visible = true;
          this.wrong.position.set(tb.x, tb.z + tb.r * 2.2, -tb.y);
        }
      }
    } else if (cast.kind === 'cushion' && cast.nx !== undefined) {
      // reflected path preview
      const dot = dx * cast.nx + dy * cast.ny;
      const rx = dx - 2 * dot * cast.nx;
      const ry = dy - 2 * dot * cast.ny;
      this.setRibbon(this.bankLine, cast.x, cast.y, cast.x + rx * 0.25 * k, cast.y + ry * 0.25 * k, 0.004);
    }
    this.ghost.material.color.setScalar(info.legal === false ? 1 : 2);
    if (info.legal === false) this.ghost.material.color.setRGB(2, 0.4, 0.4);
  }

  // Draw predicted trajectories (array of arrays of {x,y})
  showPaths(paths) {
    for (const p of this.paths) {
      this.group.remove(p);
      p.geometry.dispose();
    }
    this.paths = [];
    if (!paths) return;
    paths.forEach((pts, idx) => {
      if (pts.length < 2) return;
      const positions = [];
      const indices = [];
      const w = 0.005;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        let tx = b.x - a.x;
        let ty = b.y - a.y;
        const l = Math.hypot(tx, ty) || 1;
        tx /= l;
        ty /= l;
        const nx = -ty * w;
        const ny = tx * w;
        positions.push(pts[i].x + nx, R, -(pts[i].y + ny), pts[i].x - nx, R, -(pts[i].y - ny));
        if (i < pts.length - 1) {
          const k = i * 2;
          indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      const m = new THREE.Mesh(geo, idx === 0 ? this.pathMat : this.pathMat2);
      m.renderOrder = 4;
      m.frustumCulled = false;
      this.group.add(m);
      this.paths.push(m);
    });
  }
}

function makeLineTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  grd.addColorStop(0.5, 'rgba(255,255,255,1)');
  grd.addColorStop(0.65, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
}
