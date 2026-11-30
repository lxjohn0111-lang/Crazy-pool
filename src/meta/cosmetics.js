// Cosmetic catalog: cues, felts, ball sets. Unlocked via levels or coins.

const PASTEL = { 1: '#ffd84d', 2: '#6ec6ff', 3: '#ff7a7a', 4: '#c79bff', 5: '#ffb36b', 6: '#7be3a4', 7: '#ff8fc7', 8: '#3a3550' };
const NEON = { 1: '#fff200', 2: '#00b3ff', 3: '#ff1744', 4: '#d500f9', 5: '#ff9100', 6: '#00e676', 7: '#ff4081', 8: '#111' };

function colorOf(map, num) {
  if (num === 8) return map[8];
  return map[((num - 1) % 8) + 1];
}

export const BALL_SETS = {
  classic: { name: 'Classic Resin', price: 0, level: 1 },
  tournament: {
    name: 'Tournament',
    price: 600,
    level: 3,
    tex: (n) => ({ circleR: n === 0 ? 0.13 : 0.4, dotColor: '#0b3fa6' }),
    mat: () => ({ roughness: 0.06, clearcoatRoughness: 0.02 }),
  },
  candy: {
    name: 'Candy Shop',
    price: 900,
    level: 4,
    tex: (n) => (n === 0 ? {} : { base: colorOf(PASTEL, n), white: '#fff6fb', numberColor: '#5a2a48' }),
    mat: () => ({ roughness: 0.25, clearcoatRoughness: 0.1, sheen: 0.6, sheenColor: 0xffffff }),
  },
  neon: {
    name: 'Neon Nights',
    price: 1500,
    level: 6,
    tex: (n) => (n === 0 ? { white: '#e8f7ff' } : { base: colorOf(NEON, n), white: '#101018', circle: '#101018', numberColor: colorOf(NEON, n) === '#111' ? '#fff' : colorOf(NEON, n) }),
    mat: () => ({ emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.05 }),
    emissiveMap: true,
  },
  marble: {
    name: 'Italian Marble',
    price: 2200,
    level: 8,
    tex: (n) => ({
      post: (g, W, H) => {
        g.globalAlpha = 0.25;
        g.strokeStyle = n === 8 ? '#cfcfcf' : '#ffffff';
        for (let i = 0; i < 26; i++) {
          g.lineWidth = Math.random() * 2 + 0.5;
          g.beginPath();
          let x = Math.random() * W;
          let y = Math.random() * H;
          g.moveTo(x, y);
          for (let k = 0; k < 10; k++) {
            x += (Math.random() - 0.5) * 60;
            y += (Math.random() - 0.5) * 30;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.globalAlpha = 1;
      },
    }),
    mat: () => ({ roughness: 0.08 }),
  },
  galaxy: {
    name: 'Galaxy',
    price: 3200,
    level: 10,
    tex: (n) => ({
      base: n === 0 ? '#e9e4ff' : n === 8 ? '#05030f' : colorOf({ 1: '#3a2a8a', 2: '#0a1e6a', 3: '#5a0a3a', 4: '#2a0a5a', 5: '#6a2a0a', 6: '#0a4a4a', 7: '#4a0a2a', 8: '#000' }, n),
      white: '#d8d0ff',
      post: (g, W, H) => {
        for (let i = 0; i < 400; i++) {
          g.fillStyle = `rgba(255,255,255,${Math.random() * 0.9})`;
          const s = Math.random() * 1.8;
          g.fillRect(Math.random() * W, Math.random() * H, s, s);
        }
        const grd = g.createRadialGradient(W * 0.3, H * 0.5, 0, W * 0.3, H * 0.5, W * 0.3);
        grd.addColorStop(0, 'rgba(255,80,200,0.25)');
        grd.addColorStop(1, 'rgba(255,80,200,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, W, H);
      },
    }),
    mat: () => ({ roughness: 0.05, iridescence: 0.4 }),
  },
  chrome: {
    name: 'Liquid Chrome',
    price: 4500,
    level: 13,
    mat: () => ({ metalness: 0.85, roughness: 0.12, clearcoat: 1 }),
  },
  gold: {
    name: '24K Gold',
    price: 8000,
    level: 16,
    tex: (n) => (n === 0 ? { base: '#fff8e0' } : { white: '#ffe9a0' }),
    mat: (n) => ({ metalness: n === 0 ? 0.2 : 0.75, roughness: 0.18, clearcoat: 1 }),
  },
};

export const FELTS = {
  green: { name: 'Championship Green', color: '#0f6b4a', price: 0, level: 1 },
  blue: { name: 'Tournament Blue', color: '#0f4c8a', price: 400, level: 2 },
  red: { name: 'Casino Red', color: '#8a1420', price: 700, level: 3 },
  purple: { name: 'Royal Purple', color: '#4a1f7a', price: 1000, level: 5 },
  black: { name: 'Stealth Black', color: '#1a1c20', price: 1400, level: 7 },
  teal: { name: 'Lagoon Teal', color: '#0b6e74', price: 1800, level: 9 },
  orange: { name: 'Sunset Orange', color: '#b0461a', price: 2400, level: 11 },
  pink: { name: 'Hot Pink', color: '#b02a6e', price: 3000, level: 14 },
  gold: { name: 'Gilded Gold', color: '#8a6a12', price: 6000, level: 18 },
};

export const CUES = {
  classic: { name: 'House Cue', price: 0, level: 1, stats: 'Reliable. Like your grandpa.' },
  ebony: { name: 'Ebony Elite', price: 500, level: 2, stats: 'Gold rings. Smooth stroke.' },
  royal: { name: 'Royal Flush', price: 900, level: 4, stats: 'Fit for a pool king.' },
  candy: { name: 'Candy Cane', price: 1200, level: 5, stats: 'Sweet shots only.' },
  neon: { name: 'Neon Runner', price: 1800, level: 7, stats: 'Glows in the dark.' },
  toxic: { name: 'Toxic Waste', price: 2600, level: 9, stats: 'Handle with gloves.' },
  inferno: { name: 'Inferno', price: 3500, level: 12, stats: 'Too hot to hold.' },
  galaxy: { name: 'Galaxy Brain', price: 5000, level: 15, stats: 'Cosmic accuracy.' },
  dragon: { name: 'Dragon Scale', price: 7000, level: 17, stats: 'Forged in dragonfire.' },
  gold: { name: 'Solid Gold', price: 12000, level: 20, stats: 'Flex on everyone.' },
};
