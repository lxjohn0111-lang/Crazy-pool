// Builds the photoreal pool table meshes (felt bed, cushions, wooden rails, pockets, legs).
import * as THREE from 'three';
import { HX, HY, CUSHION_W, RAIL_W, RAIL_TOP, CUSHION_H, R } from '../physics/table.js';
import { makeFeltTextures, makeWoodTexture } from './textures.js';

// physics (x, y, z) -> three (x, z, -y)
export const P2T = (x, y, z = 0) => new THREE.Vector3(x, z, -y);

const BED_Y = 0; // felt surface (ball bottom touches 0)

export class TableModel {
  constructor(quality) {
    this.group = new THREE.Group();
    this.dynamic = new THREE.Group(); // rebuilt on pocket scale changes
    this.group.add(this.dynamic);
    this.quality = quality;
    this.feltColor = '#0f6b4a';
    const felt = makeFeltTextures(this.feltColor);
    this.feltTex = felt;
    this.feltMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: felt.map,
      normalMap: felt.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.93,
      metalness: 0,
      sheen: 0.35,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color('#5fd6a0'),
    });
    this.neutralFelt = makeFeltTextures('#8a8a8a', { logo: false });
    this.neutralFelt.map.userData.keep = true;
    this.neutralFelt.normalMap.userData.keep = true;
    this.cushionMat = this.feltMat.clone();
    this.cushionMat.map = felt.map;
    this.cushionMat.color = new THREE.Color(0.86, 0.86, 0.86);

    const woodTex = makeWoodTexture({ dark: '#2a1207', light: '#6a3016', accent: '#83401c', rings: 5 });
    woodTex.repeat.set(0.6, 1.2);
    this.woodTex = woodTex;
    this.woodMat = new THREE.MeshPhysicalMaterial({
      map: woodTex,
      roughness: 0.5,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
      metalness: 0,
    });
    this.apronMat = this.woodMat.clone();
    this.apronMat.color = new THREE.Color(0.75, 0.75, 0.75);
    this.chromeMat = new THREE.MeshPhysicalMaterial({ color: 0x9a9aa2, metalness: 1, roughness: 0.22 });
    this.capMat = new THREE.MeshPhysicalMaterial({ color: 0x0d0a08, roughness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.25 });
    this.leatherMat = new THREE.MeshPhysicalMaterial({ color: 0x120c09, roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.4 });
    this.holeMat = new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 1, side: THREE.DoubleSide });
    this.pearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xf3efe6,
      roughness: 0.2,
      iridescence: 1,
      iridescenceIOR: 1.6,
      iridescenceThicknessMinimum: 200,
      iridescenceThicknessMaximum: 600,
      clearcoat: 1,
    });

    this.buildStatic();
  }

  setFeltColor(hex) {
    if (hex === this.feltColor) return;
    this.feltColor = hex;
    const felt = makeFeltTextures(hex);
    this.feltTex.map.dispose();
    this.feltTex.normalMap.dispose();
    this.feltTex = felt;
    this.feltMat.map = felt.map;
    this.feltMat.normalMap = felt.normalMap;
    this.cushionMat.map = felt.map;
    this.cushionMat.normalMap = felt.normalMap;
    const c = new THREE.Color(hex);
    const hsl = {};
    c.getHSL(hsl);
    this.feltMat.sheenColor.setHSL(hsl.h, Math.min(1, hsl.s * 0.8), Math.min(0.75, hsl.l + 0.35));
    this.feltMat.needsUpdate = true;
    this.cushionMat.needsUpdate = true;
  }

  buildStatic() {
    const g = this.group;
    // Apron (table body) below the rails
    const outerX = HX + CUSHION_W + RAIL_W;
    const outerY = HY + CUSHION_W + RAIL_W;
    const apronShape = roundedRect(outerX - 0.012, outerY - 0.012, 0.06);
    const apronHole = roundedRect(outerX - 0.05, outerY - 0.05, 0.03);
    apronShape.holes.push(new THREE.Path(apronHole.getPoints(8).reverse()));
    const apronGeo = new THREE.ExtrudeGeometry(apronShape, { depth: 0.17, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 3, curveSegments: 12 });
    apronGeo.rotateX(Math.PI / 2);
    apronGeo.translate(0, RAIL_TOP - 0.075, 0);
    const apron = new THREE.Mesh(apronGeo, this.apronMat);
    apron.castShadow = true;
    apron.receiveShadow = true;
    g.add(apron);

    // Slate under felt (visible through pockets as dark)
    const slate = new THREE.Mesh(new THREE.BoxGeometry(2 * (HX + CUSHION_W), 0.04, 2 * (HY + CUSHION_W)), this.holeMat);
    slate.position.y = -0.14;
    g.add(slate);

    // Legs
    const legPts = [];
    const prof = [
      [0.075, 0],
      [0.09, 0.04],
      [0.07, 0.1],
      [0.055, 0.2],
      [0.075, 0.32],
      [0.06, 0.42],
      [0.045, 0.52],
      [0.06, 0.6],
      [0.085, 0.64],
      [0.08, 0.68],
    ];
    for (const [r, y] of prof) legPts.push(new THREE.Vector2(r, y));
    const legGeo = new THREE.LatheGeometry(legPts, 32);
    const legH = 0.68;
    const floorY = -0.79;
    for (const sx of [-1, 0, 1]) {
      for (const sy of [-1, 1]) {
        if (sx === 0) continue;
        const leg = new THREE.Mesh(legGeo, this.apronMat);
        leg.position.set(sx * (outerX - 0.14), floorY, sy * (outerY - 0.14));
        leg.scale.y = (Math.abs(floorY) - 0.12) / legH;
        leg.castShadow = true;
        g.add(leg);
      }
    }
    // Diamond sights (mother-of-pearl)
    const diaShape = new THREE.Shape();
    diaShape.moveTo(0, 0.011);
    diaShape.lineTo(0.006, 0);
    diaShape.lineTo(0, -0.011);
    diaShape.lineTo(-0.006, 0);
    diaShape.closePath();
    const diaGeo = new THREE.ShapeGeometry(diaShape);
    diaGeo.rotateX(-Math.PI / 2);
    const railMid = CUSHION_W + RAIL_W * 0.55;
    const addDia = (x, y, rot) => {
      const m = new THREE.Mesh(diaGeo, this.pearlMat);
      m.position.copy(P2T(x, y, RAIL_TOP + 0.0007));
      m.rotation.y = rot;
      g.add(m);
    };
    for (const sy of [-1, 1]) {
      for (const f of [1, 2, 3, 5, 6, 7]) {
        addDia(-HX + (f / 8) * 2 * HX, sy * (HY + railMid), 0);
      }
    }
    for (const sx of [-1, 1]) {
      for (const f of [1, 2, 3]) addDia(sx * (HX + railMid), -HY + (f / 4) * 2 * HY, Math.PI / 2);
    }
  }

  // (Re)build cushions, felt, rails and pockets for the given table spec.
  build(spec) {
    // dispose previous
    for (const ch of [...this.dynamic.children]) {
      this.dynamic.remove(ch);
      ch.geometry?.dispose();
    }
    this.spec = spec;
    const pockets = spec.pockets;
    const circles = pockets.map((p) => ({ x: p.x, y: p.y, r: p.visR }));

    // Felt bed: rectangle (to cushion back line) minus pocket circles
    const bx = HX + CUSHION_W * 0.9;
    const by = HY + CUSHION_W * 0.9;
    const feltContour = rectWithCircles(bx, by, circles, false);
    const feltShape = new THREE.Shape(feltContour.map(([x, y]) => new THREE.Vector2(x, y)));
    const feltGeo = new THREE.ExtrudeGeometry(feltShape, { depth: 0.02, bevelEnabled: false, curveSegments: 24 });
    // map UVs over the bed so the felt texture spans the whole table once
    remapPlanarUV(feltGeo, bx, by);
    feltGeo.rotateX(-Math.PI / 2);
    feltGeo.translate(0, BED_Y - 0.02, 0);
    const felt = new THREE.Mesh(feltGeo, this.feltMat);
    felt.receiveShadow = true;
    felt.name = 'felt';
    this.felt = felt;
    this.dynamic.add(felt);

    // Cushions: extrude plan polygons
    for (const cu of spec.cushions) {
      const pts = cu.poly.map(([x, y]) => new THREE.Vector2(x, y));
      // extend the back slightly under the rail so there is no gap
      const shape = new THREE.Shape(pts);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: RAIL_TOP - 0.006 - 0.006,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.0045,
        bevelOffset: -0.0045,
        bevelSegments: 4,
        curveSegments: 4,
      });
      remapPlanarUV(geo, bx, by);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0.006, 0);
      const m = new THREE.Mesh(geo, this.cushionMat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.cushion = cu;
      this.dynamic.add(m);
    }

    // Wooden rails: outer rounded rect with inner contour (rect ∪ pocket circles)
    const outerX = HX + CUSHION_W + RAIL_W;
    const outerY = HY + CUSHION_W + RAIL_W;
    const railShape = roundedRect(outerX, outerY, 0.05);
    const ix = HX + CUSHION_W - 0.002;
    const iy = HY + CUSHION_W - 0.002;
    const inner = rectWithCircles(ix, iy, circles.map((c) => ({ ...c, r: c.r + 0.004 })), true);
    railShape.holes.push(new THREE.Path(inner.map(([x, y]) => new THREE.Vector2(x, y)).reverse()));
    const railGeo = new THREE.ExtrudeGeometry(railShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 4,
      curveSegments: 32,
    });
    railGeo.rotateX(-Math.PI / 2);
    railGeo.translate(0, RAIL_TOP - 0.06 - 0.008, 0);
    // scale uv for wood
    const rail = new THREE.Mesh(railGeo, this.woodMat);
    rail.castShadow = true;
    rail.receiveShadow = true;
    this.dynamic.add(rail);

    // Pockets: hole cylinders + leather liners + chrome caps
    for (const p of pockets) {
      const pos = P2T(p.x, p.y, 0);
      const r = p.visR;
      const holeGeo = new THREE.CylinderGeometry(r * 0.98, r * 0.8, 0.16, 32, 1, true);
      const hole = new THREE.Mesh(holeGeo, this.holeMat);
      hole.position.set(pos.x, -0.08, pos.z);
      this.dynamic.add(hole);
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(r * 0.8, 24), this.holeMat);
      bottom.rotation.x = -Math.PI / 2;
      bottom.position.set(pos.x, -0.155, pos.z);
      this.dynamic.add(bottom);
      // cap: arc ring on rail top, only the half facing outwards
      const ang = Math.atan2(-p.dirY, p.dirX); // three-space angle (x, z)
      const span = p.kind === 'corner' ? Math.PI * 1.15 : Math.PI * 1.05;
      const capGeo = new THREE.RingGeometry(r + 0.002, r + 0.03, 40, 1, -span / 2, span);
      capGeo.rotateX(-Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, this.capMat);
      cap.rotation.y = -ang;
      cap.position.set(pos.x, RAIL_TOP + 0.0015, pos.z);
      cap.receiveShadow = true;
      this.dynamic.add(cap);
      const trimGeo = new THREE.RingGeometry(r + 0.027, r + 0.032, 40, 1, -span / 2, span);
      trimGeo.rotateX(-Math.PI / 2);
      const trim = new THREE.Mesh(trimGeo, this.chromeMat);
      trim.rotation.y = -ang;
      trim.position.set(pos.x, RAIL_TOP + 0.0022, pos.z);
      this.dynamic.add(trim);
      // inner leather lip
      const lipGeo = new THREE.CylinderGeometry(r + 0.003, r + 0.003, RAIL_TOP + 0.002, 40, 1, true, -span / 2 + Math.PI / 2, span);
      const lip = new THREE.Mesh(lipGeo, this.leatherMat);
      lip.rotation.y = -ang;
      lip.position.set(pos.x, (RAIL_TOP + 0.002) / 2 - 0.001, pos.z);
      this.dynamic.add(lip);
    }
    // extra pocket holes (felt cut-outs would need rebuild; mutators draw their own)
  }
}

function roundedRect(hx, hy, r) {
  const s = new THREE.Shape();
  s.moveTo(-hx + r, -hy);
  s.lineTo(hx - r, -hy);
  s.quadraticCurveTo(hx, -hy, hx, -hy + r);
  s.lineTo(hx, hy - r);
  s.quadraticCurveTo(hx, hy, hx - r, hy);
  s.lineTo(-hx + r, hy);
  s.quadraticCurveTo(-hx, hy, -hx, hy - r);
  s.lineTo(-hx, -hy + r);
  s.quadraticCurveTo(-hx, -hy, -hx + r, -hy);
  return s;
}

// Contour of a rectangle (half sizes hx, hy) combined with circles:
// union=true  -> rectangle ∪ circles (bulges outward)
// union=false -> rectangle − circles (bites inward)
// Returns array of [x,y] in physics plane (counter-clockwise).
function rectWithCircles(hx, hy, circles, union) {
  const pts = [];
  const step = 0.004;
  const corners = [
    [-hx, -hy],
    [hx, -hy],
    [hx, hy],
    [-hx, hy],
  ];
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = corners[i];
    const [bx, by] = corners[(i + 1) % 4];
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.ceil(len / step);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      pts.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  }
  const inside = (p, c) => (p[0] - c.x) ** 2 + (p[1] - c.y) ** 2 < c.r * c.r;
  const out = [];
  let i = 0;
  const N = pts.length;
  // rotate start so we begin outside all circles
  let start = 0;
  while (start < N && circles.some((c) => inside(pts[start], c))) start++;
  const P = pts.slice(start).concat(pts.slice(0, start));
  while (i < N) {
    const p = P[i];
    const c = circles.find((cc) => inside(p, cc));
    if (!c) {
      out.push(p);
      i++;
      continue;
    }
    // run of points inside circle c
    const prev = P[(i - 1 + N) % N];
    let j = i;
    while (j < N && inside(P[j], c)) j++;
    const next = P[j % N];
    const a0 = Math.atan2(prev[1] - c.y, prev[0] - c.x);
    let a1 = Math.atan2(next[1] - c.y, next[0] - c.x);
    // choose direction: union -> arc outside rectangle; difference -> arc inside
    const midTest = (dir) => {
      let d = a1 - a0;
      if (dir > 0) {
        while (d <= 0) d += Math.PI * 2;
      } else {
        while (d >= 0) d -= Math.PI * 2;
      }
      const am = a0 + d / 2;
      const mx = c.x + Math.cos(am) * c.r;
      const my = c.y + Math.sin(am) * c.r;
      const inRect = Math.abs(mx) < hx && Math.abs(my) < hy;
      return { d, ok: union ? !inRect : inRect };
    };
    let res = midTest(1);
    if (!res.ok) res = midTest(-1);
    const steps = Math.max(6, Math.ceil(Math.abs(res.d) * c.r / step));
    for (let k = 0; k <= steps; k++) {
      const a = a0 + (res.d * k) / steps;
      out.push([c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r]);
    }
    i = j;
  }
  return out;
}

function remapPlanarUV(geo, hx, hy) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x + hx) / (2 * hx), (y + hy) / (2 * hy));
  }
  uv.needsUpdate = true;
}

export { R, CUSHION_H };
