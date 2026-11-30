// Procedural textures generated at load time (no external image assets needed).
import * as THREE from 'three';

export const BALL_COLORS = {
  1: '#f5c400',
  2: '#0b3fa6',
  3: '#d4161c',
  4: '#4a1a86',
  5: '#f26a00',
  6: '#0b7a3b',
  7: '#7c1414',
  8: '#0c0c0e',
};
export function ballBaseColor(num) {
  if (num === 0) return '#f6f1e6';
  if (num === 8) return BALL_COLORS[8];
  return BALL_COLORS[((num - 1) % 8) + 1] || '#888';
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// ---------------------------------------------------------------- noise
function makeNoise(seed = 1) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  let s = seed >>> 0;
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h, x, y) => {
    const g = h & 7;
    const u = g < 4 ? x : y;
    const v = g < 4 ? y : x;
    return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v);
  };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function noise(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = fade(x);
    const v = fade(y);
    const a = perm[X] + Y;
    const b = perm[X + 1] + Y;
    const l1 = grad(perm[a], x, y) + u * (grad(perm[b], x - 1, y) - grad(perm[a], x, y));
    const l2 = grad(perm[a + 1], x, y - 1) + u * (grad(perm[b + 1], x - 1, y - 1) - grad(perm[a + 1], x, y - 1));
    return (l1 + v * (l2 - l1)) * 0.25;
  }
  noise.fbm = (x, y, oct = 4) => {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    for (let i = 0; i < oct; i++) {
      sum += amp * noise(x * f, y * f);
      f *= 2;
      amp *= 0.5;
    }
    return sum;
  };
  return noise;
}
export const noise2 = makeNoise(1337);

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
}

// ---------------------------------------------------------------- balls
const numeralCache = new Map();
function numeralCanvas(text, font = '700 150px "Rajdhani", Arial, sans-serif', color = '#111') {
  const key = text + font + color;
  if (numeralCache.has(key)) return numeralCache.get(key);
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = font;
  g.fillText(text, 128, 138);
  if (text === '6' || text === '9') {
    g.fillRect(88, 205, 80, 12); // underline for 6/9
  }
  const data = g.getImageData(0, 0, 256, 256).data;
  const res = { c, data };
  numeralCache.set(key, res);
  return res;
}

/**
 * Equirectangular ball texture rendered per-pixel so circles & numbers are undistorted.
 * opts: { base, stripe (bool), number (string|null), white, ringColor, numberColor, emblem }
 */
export function makeBallTexture(num, size = 512, opts = {}) {
  const W = size;
  const H = size / 2;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data;
  const isStripe = opts.stripe ?? (num >= 9 && num <= 15);
  const base = hexToRgb(opts.base || ballBaseColor(num));
  const white = hexToRgb(opts.white || '#f7f2e8');
  const circleCol = hexToRgb(opts.circle || opts.white || '#f7f2e8');
  const showNum = opts.number !== undefined ? opts.number : num > 0 ? String(num) : null;
  const numeral = showNum ? numeralCanvas(showNum, undefined, opts.numberColor || '#141414') : null;
  const circR = opts.circleR ?? (num === 0 ? 0.11 : 0.43);
  const stripeH = opts.stripeH ?? 0.52;
  const cueDot = num === 0 && opts.cueDots !== false;
  const centers = [
    [0, 0, 1],
    [0, 0, -1],
  ];
  if (cueDot) {
    centers.push([1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]);
  }
  const tanR = Math.tan(circR);
  const aa = (2 * Math.PI) / W; // ~1px in angle units
  for (let py = 0; py < H; py++) {
    const theta = ((py + 0.5) / H) * Math.PI;
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    for (let px = 0; px < W; px++) {
      const phi = ((px + 0.5) / W) * Math.PI * 2;
      const dx = -Math.cos(phi) * st;
      const dy = ct;
      const dz = Math.sin(phi) * st;
      let col;
      if (num === 0) col = base;
      else if (isStripe) {
        const band = Math.abs(dy);
        const t = Math.min(1, Math.max(0, (band - stripeH) / (aa * 1.2) + 0.5));
        col = mix(base, white, t);
      } else col = base;
      // circles
      for (const cc of centers) {
        const dot = dx * cc[0] + dy * cc[1] + dz * cc[2];
        if (dot <= 0) continue;
        const ang = Math.acos(Math.min(1, dot));
        const edge = cueDot ? circR : circR;
        if (ang < edge + aa) {
          const tEdge = Math.min(1, Math.max(0, (edge - ang) / aa + 0.5));
          let inner = cueDot ? hexToRgb(opts.dotColor || '#c0121a') : circleCol;
          if (!cueDot && numeral && ang < edge) {
            // tangent frame
            let e1x = cc[2], e1y = 0, e1z = -cc[0]; // up x c, up=(0,1,0)
            const l1 = Math.hypot(e1x, e1y, e1z) || 1;
            e1x /= l1;
            e1z /= l1;
            // e2 = c x e1
            const e2x = cc[1] * e1z - cc[2] * e1y;
            const e2y = cc[2] * e1x - cc[0] * e1z;
            const e2z = cc[0] * e1y - cc[1] * e1x;
            const lx = (dx * e1x + dy * e1y + dz * e1z) / dot;
            const ly = (dx * e2x + dy * e2y + dz * e2z) / dot;
            const u = 0.5 + lx / (2 * tanR) * 0.92;
            const v = 0.5 - ly / (2 * tanR) * 0.92;
            const a = sampleAlpha(numeral.data, u, v);
            if (a > 0) inner = mix(inner, hexToRgb(opts.numberColor || '#141414'), a);
          }
          col = mix(col, inner, tEdge);
        }
      }
      const i = (py * W + px) * 4;
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  if (opts.post) opts.post(g, W, H);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function sampleAlpha(data, u, v) {
  const x = u * 255;
  const y = v * 255;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 >= 255 || y0 >= 255) return 0;
  const fx = x - x0;
  const fy = y - y0;
  const a = (xx, yy) => data[(yy * 256 + xx) * 4 + 3] / 255;
  return (a(x0, y0) * (1 - fx) + a(x0 + 1, y0) * fx) * (1 - fy) + (a(x0, y0 + 1) * (1 - fx) + a(x0 + 1, y0 + 1) * fx) * fy;
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// ---------------------------------------------------------------- felt
export function makeFeltTextures(colorHex = '#0f6b4a', opts = {}) {
  const W = 1024;
  const H = 512;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data;
  const base = new THREE.Color(colorHex);
  const n = makeNoise(77);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = n.fbm(x / 90, y / 90, 4) * 0.06 + n(x / 6, y / 6) * 0.025 + (Math.random() - 0.5) * 0.03;
      // subtle light vignette towards the rails (dust/wear in the middle)
      const cx = (x / W - 0.5) * 2;
      const cy = (y / H - 0.5) * 2;
      const wear = Math.exp(-(cx * cx * 2 + cy * cy * 3)) * 0.035;
      const k = 1 + v + wear;
      const i = (y * W + x) * 4;
      d[i] = Math.min(255, base.r * 255 * k);
      d[i + 1] = Math.min(255, base.g * 255 * k);
      d[i + 2] = Math.min(255, base.b * 255 * k);
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // printed spots and a faint logo
  if (opts.logo !== false) {
    g.save();
    g.globalAlpha = 0.045;
    g.fillStyle = '#000';
    g.font = '900 64px "Lilita One", Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.translate(W / 2, H / 2);
    g.fillText('CRAZY POOL', 0, 0);
    g.globalAlpha = 0.05;
    g.lineWidth = 3;
    g.strokeStyle = '#000';
    g.beginPath();
    g.arc(0, 0, 120, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
  // spot markers (head string & foot spot) — felt covers L+2c by W+2c, approx
  g.fillStyle = 'rgba(255,255,255,0.35)';
  const spot = (fx) => {
    g.beginPath();
    g.arc(fx * W, H / 2, 3.2, 0, Math.PI * 2);
    g.fill();
  };
  spot(0.273);
  spot(0.727);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  // fibre normal map (tiling)
  const nm = makeNormalFromHeight(512, 512, (x, y) => {
    return n(x / 3.1, y / 3.1) * 0.6 + n(x / 1.3 + 50, y / 1.3) * 0.4 + (Math.random() - 0.5) * 0.35;
  }, 1.4);
  nm.wrapS = nm.wrapT = THREE.RepeatWrapping;
  nm.repeat.set(10, 5);
  return { map, normalMap: nm };
}

export function makeNormalFromHeight(W, H, hf, strength = 1) {
  const hgt = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) hgt[y * W + x] = hf(x, y);
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const l = hgt[y * W + ((x - 1 + W) % W)];
      const r = hgt[y * W + ((x + 1) % W)];
      const u = hgt[((y - 1 + H) % H) * W + x];
      const dn = hgt[((y + 1) % H) * W + x];
      let nx = (l - r) * strength;
      let ny = (u - dn) * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * W + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * 0.5 + 0.5) * 255;
      d[i + 2] = (nz * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// ---------------------------------------------------------------- wood
export function makeWoodTexture(opts = {}) {
  const W = opts.w || 1024;
  const H = opts.h || 256;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data;
  const n = makeNoise(opts.seed || 5);
  const dark = new THREE.Color(opts.dark || '#2a0f06');
  const light = new THREE.Color(opts.light || '#6b2a12');
  const accent = new THREE.Color(opts.accent || '#8a3a18');
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const warp = n.fbm(x / 300, y / 40, 3) * 6;
      const ring = Math.sin((y / H) * Math.PI * (opts.rings || 14) + warp + n(x / 50, y / 8) * 1.5);
      let t = ring * 0.5 + 0.5;
      t = Math.pow(t, 1.6) * 0.55 + 0.25;
      const fine = n(x / 2.5, y / 0.8) * 0.12 + n(x / 400, y / 30) * 0.2;
      const cc = new THREE.Color().copy(dark).lerp(light, Math.min(1, Math.max(0, t * 0.85 + fine + 0.1)));
      if (t > 0.92) cc.lerp(accent, 0.3);
      const i = (y * W + x) * 4;
      d[i] = cc.r * 255;
      d[i + 1] = cc.g * 255;
      d[i + 2] = cc.b * 255;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function makePlankTexture() {
  const W = 1024;
  const H = 1024;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const n = makeNoise(99);
  const img = g.createImageData(W, H);
  const d = img.data;
  const plankH = 128;
  for (let y = 0; y < H; y++) {
    const row = Math.floor(y / plankH);
    const off = (row * 397) % W;
    const tone = 0.75 + ((row * 37) % 7) / 20;
    for (let x = 0; x < W; x++) {
      const xx = (x + off) % W;
      const plankEnd = xx % 512 < 3;
      const gap = y % plankH < 3 || plankEnd;
      const grain = Math.sin(y / 3 + n.fbm(xx / 200, y / 30 + row * 10, 3) * 8) * 0.5 + 0.5;
      let v = (0.16 + grain * 0.09 + n(xx / 20, y / 3) * 0.03) * tone;
      if (gap) v *= 0.35;
      const i = (y * W + x) * 4;
      d[i] = v * 255 * 1.25;
      d[i + 1] = v * 255 * 0.82;
      d[i + 2] = v * 255 * 0.55;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function makeBrickTexture() {
  const W = 1024;
  const H = 512;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#1b1210';
  g.fillRect(0, 0, W, H);
  const bh = 32;
  const bw = 96;
  for (let row = 0; row < H / bh; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < W + bw; x += bw) {
      const v = 0.6 + Math.random() * 0.4;
      g.fillStyle = `rgb(${Math.floor(78 * v)},${Math.floor(36 * v)},${Math.floor(28 * v)})`;
      g.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------- cue stick
export const CUE_STYLES = {
  classic: { shaft: '#e9d2a6', fore: '#2a140a', inlay: '#f2e6c8', wrap: '#141414', butt: '#2a140a', ring: '#c9c9c9', tip: '#2b6fd6' },
  ebony: { shaft: '#e5cfa0', fore: '#0d0d0f', inlay: '#c9a24a', wrap: '#7a0f12', butt: '#0d0d0f', ring: '#d4af37', tip: '#2b6fd6' },
  neon: { shaft: '#f0f0f0', fore: '#120a30', inlay: '#ff2bd6', wrap: '#00e5ff', butt: '#120a30', ring: '#00e5ff', tip: '#ff2bd6', glow: true },
  royal: { shaft: '#efdcb4', fore: '#16224f', inlay: '#f5d76e', wrap: '#f5d76e', butt: '#16224f', ring: '#f5d76e', tip: '#1e57c8' },
  inferno: { shaft: '#f1d9a8', fore: '#2a0000', inlay: '#ff6a00', wrap: '#ff2a00', butt: '#160000', ring: '#ffb000', tip: '#ff4400', glow: true },
  toxic: { shaft: '#eaf5d0', fore: '#0e1a05', inlay: '#7dff1a', wrap: '#1f3a0a', butt: '#0e1a05', ring: '#7dff1a', tip: '#7dff1a', glow: true },
  galaxy: { shaft: '#e8e2ff', fore: '#0b0420', inlay: '#a77bff', wrap: '#2a0f5a', butt: '#0b0420', ring: '#ffffff', tip: '#a77bff', stars: true },
  candy: { shaft: '#fff4f8', fore: '#ff5fa2', inlay: '#ffffff', wrap: '#ff5fa2', butt: '#ffffff', ring: '#ff9cc8', tip: '#ff5fa2', stripes: true },
  gold: { shaft: '#f3e2b0', fore: '#8a6512', inlay: '#fff1b0', wrap: '#2b2108', butt: '#c99a2e', ring: '#fff1b0', tip: '#2b6fd6', metal: true },
  dragon: { shaft: '#ecd6a6', fore: '#0a2a1a', inlay: '#3dff9a', wrap: '#06140c', butt: '#0a2a1a', ring: '#c0ffd8', tip: '#3dff9a', glow: true, scales: true },
};

// Lathe profile (radius, y) from tip (y=0) to butt; texture v runs along it.
export const CUE_LENGTH = 1.45;
export function makeCueTexture(styleKey = 'classic') {
  const st = CUE_STYLES[styleKey] || CUE_STYLES.classic;
  const W = 64;
  const H = 2048;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  // v=0 at the butt (canvas bottom), v=1 at the tip (canvas top) because of flipY;
  // we paint in "length fraction from tip" f: canvas y = f*H
  const band = (f0, f1, col) => {
    g.fillStyle = col;
    g.fillRect(0, f0 * H, W, (f1 - f0) * H + 1);
  };
  const n = makeNoise(3);
  // shaft with wood grain
  const shaft = new THREE.Color(st.shaft);
  for (let y = 0; y < H * 0.52; y++) {
    for (let x = 0; x < W; x += 2) {
      const v = 1 + n(x / 8, y / 120) * 0.08 + n(x / 2, y / 30) * 0.03;
      g.fillStyle = `rgb(${(shaft.r * 255 * v) | 0},${(shaft.g * 255 * v) | 0},${(shaft.b * 255 * v) | 0})`;
      g.fillRect(x, y, 2, 1);
    }
  }
  if (st.stripes) {
    for (let i = 0; i < 40; i++) {
      g.fillStyle = i % 2 ? st.fore : st.inlay;
      g.save();
      g.globalAlpha = 0.18;
      g.fillRect(0, i * 26, W, 13);
      g.restore();
    }
  }
  band(0, 0.008, st.tip); // tip
  band(0.008, 0.022, '#f4f0e6'); // ferrule
  band(0.5, 0.515, st.ring); // joint
  band(0.515, 0.52, '#111');
  // forearm with inlay points
  band(0.52, 0.72, st.fore);
  g.fillStyle = st.inlay;
  for (let k = 0; k < 4; k++) {
    const x0 = (k / 4) * W;
    g.beginPath();
    g.moveTo(x0, 0.72 * H);
    g.lineTo(x0 + W / 8, 0.56 * H);
    g.lineTo(x0 + W / 4, 0.72 * H);
    g.fill();
    g.beginPath();
    g.arc(x0 + W / 8, 0.6 * H, 3, 0, Math.PI * 2);
    g.fill();
  }
  if (st.stars) {
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random()})`;
      g.fillRect(Math.random() * W, (0.52 + Math.random() * 0.48) * H, 1.5, 1.5);
    }
  }
  if (st.scales) {
    g.strokeStyle = st.inlay;
    g.globalAlpha = 0.5;
    for (let y = 0.52 * H; y < 0.72 * H; y += 10)
      for (let x = 0; x < W; x += 10) {
        g.beginPath();
        g.arc(x + ((y / 10) % 2) * 5, y, 5, 0, Math.PI);
        g.stroke();
      }
    g.globalAlpha = 1;
  }
  band(0.72, 0.725, st.ring);
  // wrap with linen pattern
  band(0.725, 0.86, st.wrap);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0.725 * H; y < 0.86 * H; y += 4) g.fillRect(0, y, W, 1);
  band(0.86, 0.865, st.ring);
  band(0.865, 0.985, st.butt);
  g.fillStyle = st.inlay;
  for (let k = 0; k < 6; k++) {
    g.beginPath();
    const x0 = (k / 6) * W + 5;
    const y0 = 0.93 * H;
    g.moveTo(x0, y0 - 14);
    g.lineTo(x0 + 5, y0);
    g.lineTo(x0, y0 + 14);
    g.lineTo(x0 - 5, y0);
    g.fill();
  }
  band(0.985, 1, '#0a0a0a'); // bumper
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // canvas y=0 => v=0 => tip
  t.anisotropy = 4;
  return t;
}

export function cueProfile() {
  // [radius, distance from tip]
  const L = CUE_LENGTH;
  const pts = [
    [0.0001, 0],
    [0.0058, 0.0005],
    [0.0062, 0.003],
    [0.0062, 0.012],
    [0.0064, 0.032],
    [0.0075, 0.3],
    [0.0098, 0.72],
    [0.0102, 0.745],
    [0.0104, 0.76],
    [0.0118, 1.05],
    [0.0128, 1.25],
    [0.0142, 1.42],
    [0.0144, 1.428],
    [0.0144, L - 0.012],
    [0.0128, L],
    [0.0001, L],
  ];
  return pts;
}

// ---------------------------------------------------------------- sprites & misc
export function makeRadialSprite(size = 128, stops = [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export function makeShadowBlob() {
  return makeRadialSprite(128, [
    [0, 'rgba(0,0,0,0.85)'],
    [0.35, 'rgba(0,0,0,0.55)'],
    [0.7, 'rgba(0,0,0,0.12)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
}

export function makeTextTexture(text, opts = {}) {
  const font = opts.font || '900 120px "Lilita One", Arial Black, sans-serif';
  const c = canvas(opts.w || 1024, opts.h || 256);
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = font;
  if (opts.glow) {
    g.shadowColor = opts.glow;
    g.shadowBlur = opts.blur ?? 30;
  }
  if (opts.stroke) {
    g.lineWidth = opts.strokeWidth || 8;
    g.strokeStyle = opts.stroke;
    g.strokeText(text, c.width / 2, c.height / 2);
  }
  g.fillStyle = opts.color || '#fff';
  g.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Animated caustics-like pattern rendered once (tiling), scrolled by shader/offset.
export function makeCausticsTexture() {
  const W = 512;
  const c = canvas(W, W);
  const g = c.getContext('2d');
  const img = g.createImageData(W, W);
  const d = img.data;
  const n = makeNoise(11);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x / W) * 8;
      const v = (y / W) * 8;
      const a = Math.abs(n(u, v) + n(u * 2 + 3, v * 2 + 7) * 0.5);
      const val = Math.pow(Math.max(0, 1 - a * 3.2), 6);
      const i = (y * W + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = Math.min(255, val * 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function makeHexTexture(color = '#00e5ff') {
  const W = 512;
  const c = canvas(W, W);
  const g = c.getContext('2d');
  g.strokeStyle = color;
  g.lineWidth = 2;
  const s = 32;
  const h = s * Math.sqrt(3);
  for (let y = -1; y < W / h + 1; y++) {
    for (let x = -1; x < W / (s * 1.5) + 1; x++) {
      const cx = x * s * 1.5;
      const cy = y * h + (x % 2 ? h / 2 : 0);
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = cx + Math.cos(a) * s * 0.95;
        const py = cy + Math.sin(a) * s * 0.95;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeCanvasTexture(w, h, draw, srgb = true) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
