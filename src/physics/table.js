// Table dimensions & cushion/pocket geometry (physics space, metres).
// Physics plane: x along the length, y across the width, z up.

export const R = 0.0286; // ball radius (57.2mm ball)
export const L = 2.24; // playing length (cushion nose to nose)
export const W = 1.12; // playing width
export const HX = L / 2;
export const HY = W / 2;
export const CUSHION_W = 0.05; // depth of the cushion rubber
export const CUSHION_H = 0.037; // height of the cushion nose above the bed
export const RAIL_W = 0.13; // wooden rail width
export const RAIL_TOP = 0.047; // height of the wooden rail top
export const HEAD_X = -HX + L * 0.25; // head string (kitchen line)
export const FOOT_X = HX - L * 0.25; // foot spot

export function buildTableSpec(pocketScale = 1) {
  const s = pocketScale;
  const c = CUSHION_W;
  const mC = 0.094 * s; // corner mouth offset from corner along each rail
  const mS = 0.068 * s; // side mouth half width
  const jC = c * 1.25; // corner jaw recede (converging throat)
  const jS = c * 0.25; // side jaw recede
  const cornerD = 0.024 * Math.min(1.4, s); // pocket centre offset outward on the diagonal
  const sideD = 0.034 + 0.01 * (s - 1);
  const rC = 0.062 * s;
  const rS = 0.054 * s;

  const pockets = [];
  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  let id = 0;
  for (const [sx, sy] of corners) {
    pockets.push({
      id: id++,
      kind: 'corner',
      x: sx * (HX + cornerD),
      y: sy * (HY + cornerD),
      r: rC,
      dirX: sx * Math.SQRT1_2,
      dirY: sy * Math.SQRT1_2,
      open: true,
      visR: rC * 1.12,
    });
  }
  for (const sy of [-1, 1]) {
    pockets.push({
      id: id++,
      kind: 'side',
      x: 0,
      y: sy * (HY + sideD),
      r: rS,
      dirX: 0,
      dirY: sy,
      open: true,
      visR: rS * 1.2,
    });
  }

  // Cushion polygons (plan view) as [backStart, noseStart, noseEnd, backEnd]
  const cushions = [];
  // Long cushions (bottom-left template: y = -HY, x from -HX..0)
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 1]) {
      // template is the bottom-left cushion; mirror for the other three
      const poly = [
        [-HX + mC - jC, -HY - c],
        [-HX + mC, -HY],
        [-mS, -HY],
        [-mS + jS, -HY - c],
      ].map(([x, y]) => [sx < 0 ? x : -x, sy < 0 ? y : -y]);
      cushions.push({ poly, rail: sy < 0 ? 'bottom' : 'top', side: sx });
    }
  }
  // Short cushions (left template: x = -HX)
  for (const sx of [-1, 1]) {
    const poly = [
      [-HX - c, -HY + mC - jC],
      [-HX, -HY + mC],
      [-HX, HY - mC],
      [-HX - c, HY - mC + jC],
    ].map(([x, y]) => [sx < 0 ? x : -x, y]);
    cushions.push({ poly, rail: sx < 0 ? 'left' : 'right', side: 0 });
  }

  // Physics segments from cushion polygons: jaw, nose, jaw.
  const segments = [];
  for (const cu of cushions) {
    const [a, b, cc, d] = cu.poly;
    segments.push(seg(a, b, 'jaw'));
    segments.push(seg(b, cc, 'nose'));
    segments.push(seg(cc, d, 'jaw'));
  }

  return {
    L,
    W,
    HX,
    HY,
    R,
    pocketScale: s,
    pockets,
    cushions,
    segments,
    mouths: { mC, mS },
  };
}

function seg(a, b, kind) {
  return {
    ax: a[0],
    ay: a[1],
    bx: b[0],
    by: b[1],
    kind,
    e: null,
    h: CUSHION_H + R * 0.25,
    static: true,
  };
}

// Standard 8-ball rack positions (apex at foot spot, pointing to the head).
export function rackPositions(r = R) {
  const pos = [];
  const gap = r * 2 + 0.0004;
  const rowDx = gap * Math.cos(Math.PI / 6);
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      pos.push({
        x: FOOT_X + row * rowDx,
        y: (i - row / 2) * gap,
      });
    }
  }
  return pos;
}

// 8-ball rack order: 8 in the centre, one solid & one stripe at the back corners,
// rest random.
export function rackOrder(rng) {
  const solids = [1, 2, 3, 4, 5, 6, 7];
  const stripes = [9, 10, 11, 12, 13, 14, 15];
  const order = new Array(15).fill(0);
  // index 0 apex, index 4 centre of row 3 (8 ball), back corners 10 and 14
  order[4] = 8;
  const sCorner = solids.splice(Math.floor(rng.next() * solids.length), 1)[0];
  const tCorner = stripes.splice(Math.floor(rng.next() * stripes.length), 1)[0];
  if (rng.next() < 0.5) {
    order[10] = sCorner;
    order[14] = tCorner;
  } else {
    order[10] = tCorner;
    order[14] = sCorner;
  }
  const rest = [...solids, ...stripes];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  for (let i = 0; i < 15; i++) if (!order[i]) order[i] = rest.pop();
  return order;
}
