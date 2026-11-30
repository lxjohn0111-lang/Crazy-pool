// Shared building blocks for mutators: materials, textures, meshes, physics helpers.
import * as THREE from 'three';
import { makeCanvasTexture, makeRadialSprite, noise2 } from '../render/textures.js';
import { R, HX, HY } from '../physics/table.js';

export { THREE, R, HX, HY };

export const glow = (color, k = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: true });
export const glowT = (color, k = 2, opacity = 0.8) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
export const physMat = (o) => new THREE.MeshPhysicalMaterial(o);

let spriteTex = null;
export function sprite(color = '#fff', size = 0.2, opacity = 1) {
  spriteTex ||= makeRadialSprite(128);
  spriteTex.userData.keep = true;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex, color: new THREE.Color(color).multiplyScalar(1.5), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

// flat disc lying on the felt
export function disc(radius, mat, y = 0.0015) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2), mat);
  m.position.y = y;
  m.renderOrder = 2;
  return m;
}
export function ring(r0, r1, mat, y = 0.002) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64).rotateX(-Math.PI / 2), mat);
  m.position.y = y;
  m.renderOrder = 3;
  return m;
}
export function plane(w, h, mat, y = 0.0015) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat);
  m.position.y = y;
  m.renderOrder = 2;
  return m;
}
export const at = (obj, x, y, z) => {
  obj.position.set(x, z ?? obj.position.y, -y);
  return obj;
};

// radial gradient texture for zone decals
export function zoneTex(inner, outer, edge = '#ffffff') {
  return makeCanvasTexture(256, 256, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, inner);
    grd.addColorStop(0.85, outer);
    grd.addColorStop(0.93, edge);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

export function chevronTex(color = '#00e5ff') {
  const t = makeCanvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,0)';
    g.clearRect(0, 0, w, h);
    g.strokeStyle = color;
    g.lineWidth = 28;
    g.lineCap = 'round';
    g.shadowColor = color;
    g.shadowBlur = 20;
    g.beginPath();
    g.moveTo(60, 40);
    g.lineTo(170, 128);
    g.lineTo(60, 216);
    g.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function starsTex(n = 1500, w = 2048, h = 1024, bg = '#020208') {
  return makeCanvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const grd = g.createRadialGradient(x, y, 0, x, y, 200 + Math.random() * 300);
      const hue = Math.floor(Math.random() * 360);
      grd.addColorStop(0, `hsla(${hue},80%,50%,0.18)`);
      grd.addColorStop(1, 'hsla(0,0%,0%,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < n; i++) {
      const s = Math.random() < 0.97 ? Math.random() * 1.6 : 2 + Math.random() * 2;
      g.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`;
      g.beginPath();
      g.arc(Math.random() * w, Math.random() * h, s, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export function skySphere(tex) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10;
  return m;
}

// procedural planet texture
export function planetTex(seed, palette) {
  return makeCanvasTexture(512, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    const d = img.data;
    const cols = palette.map((c) => new THREE.Color(c));
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = noise2.fbm(x / 60 + seed * 10, y / 14 + seed * 3, 4) * 1.6 + y / h - 0.5 + noise2(x / 12, y / 12) * 0.15;
        const t = Math.min(0.999, Math.max(0, v * 0.5 + 0.5));
        const f = t * (cols.length - 1);
        const i0 = Math.floor(f);
        const c = cols[i0].clone().lerp(cols[Math.min(cols.length - 1, i0 + 1)], f - i0);
        const k = (y * w + x) * 4;
        d[k] = c.r * 255;
        d[k + 1] = c.g * 255;
        d[k + 2] = c.b * 255;
        d[k + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  });
}

export function emojiTex(emoji, bg = '#ffd23f', size = 512) {
  return makeCanvasTexture(size, size / 2, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.font = `${h * 0.62}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(emoji, w * 0.25, h * 0.54);
    g.fillText(emoji, w * 0.75, h * 0.54);
  });
}

export function eyeTex(iris = '#2b7bff') {
  return makeCanvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#f6f1ea';
    g.fillRect(0, 0, w, h);
    // veins
    g.strokeStyle = 'rgba(200,30,40,0.45)';
    for (let i = 0; i < 40; i++) {
      g.lineWidth = Math.random() * 1.6;
      g.beginPath();
      let x = w * 0.75 + (Math.random() - 0.5) * w * 0.4;
      let y = Math.random() * h;
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (Math.random() - 0.5) * 30;
        y += (Math.random() - 0.5) * 30;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // iris at u=0.25 (front: +z direction)
    const cx = w * 0.25;
    const cy = h / 2;
    const grd = g.createRadialGradient(cx, cy, 4, cx, cy, h * 0.24);
    grd.addColorStop(0, '#000');
    grd.addColorStop(0.35, '#000');
    grd.addColorStop(0.4, iris);
    grd.addColorStop(0.9, new THREE.Color(iris).multiplyScalar(0.4).getStyle());
    grd.addColorStop(1, '#111');
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(cx, cy, h * 0.2, h * 0.24, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.arc(cx - 10, cy - 14, 7, 0, Math.PI * 2);
    g.fill();
  });
}

// ---------------------------------------------------------------- physics helpers (safe in AI sims)
export function radialImpulse(w, x, y, radius, strength, opts = {}) {
  for (const b of w.balls) {
    if (!b.onTable || b.frozen || b.id === opts.except) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius || d < 1e-5) continue;
    const k = strength * (1 - d / radius) ** (opts.falloff ?? 1);
    b.vx += (dx / d) * k;
    b.vy += (dy / d) * k;
    if (opts.up) b.vz = Math.max(b.vz, opts.up * (1 - d / radius));
  }
}

export function pull(b, x, y, k, h, opts = {}) {
  const dx = x - b.x;
  const dy = y - b.y;
  const d2 = dx * dx + dy * dy + (opts.soft ?? 0.004);
  const d = Math.sqrt(d2);
  if (opts.range && d > opts.range) return;
  const a = (k / d2) * h;
  b.vx += (dx / d) * a;
  b.vy += (dy / d) * a;
}

export function inRect(b, x, y, w, h) {
  return Math.abs(b.x - x) < w / 2 && Math.abs(b.y - y) < h / 2;
}

export const isObj = (b) => b.num > 0;
export const isCue = (b) => b.num === 0;
export const isRule = (b) => b.num >= 0;

// common ball materials
export const MATS = {
  chrome: () => physMat({ color: 0xffffff, metalness: 1, roughness: 0.06 }),
  gold: () => physMat({ color: 0xffc94a, metalness: 1, roughness: 0.18, clearcoat: 1 }),
  glass: (tint = '#bfe8ff') => physMat({ color: tint, metalness: 0, roughness: 0.02, transmission: 0.95, thickness: 0.04, ior: 1.5, transparent: true, opacity: 0.9, clearcoat: 1 }),
  neon: (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.4 }),
  ice: () => physMat({ color: 0xd8f4ff, roughness: 0.05, transmission: 0.6, thickness: 0.03, clearcoat: 1, transparent: true }),
  ghost: (c = '#c8f0ff') => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, transparent: true, opacity: 0.35, depthWrite: false }),
  matte: (c) => physMat({ color: c, roughness: 0.85 }),
};

export function withMap(mat, map) {
  mat.map = map;
  return mat;
}

// render-tinted copy of a ball's own material
export function tinted(r, b, o = {}) {
  const base = r.balls.items.get(b.id)?.baseMat;
  const m = base ? base.clone() : physMat({ color: 0xffffff });
  Object.assign(m, o);
  if (o.emissive) m.emissive = new THREE.Color(o.emissive);
  if (o.color) m.color = new THREE.Color(o.color);
  m.userData = {};
  return m;
}

export function groupColor(num) {
  const COLORS = { 1: '#f5c400', 2: '#0b3fa6', 3: '#d4161c', 4: '#4a1a86', 5: '#f26a00', 6: '#0b7a3b', 7: '#7c1414', 8: '#222' };
  if (num === 0) return '#ffffff';
  if (num === 8) return '#222';
  return COLORS[((num - 1) % 8) + 1] || '#888';
}
