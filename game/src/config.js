// SKYBRIDGE: Cantilever Challenge — config.js
// Every tunable number for the game lives here: materials, levels, tools,
// palette and physics tuning. No other file hard-codes a gameplay number.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GROUND_Y = 430;

export const MATERIALS = {
  // breakStrain is post-solve residual strain: verlet constraints are stiff,
  // so a loaded part stretches ~0.1–1% and a sound truss ~0.02%. Thresholds
  // are tuned from measured runs (see tuning probe): flat deck under a cart
  // hits ~0.008, the same deck in a truss ~0.0005.
  wood:  { label: 'Wood beam',  cost: 4,  breakStrain: 0.008, stiffness: 0.75, width: 7,  color: '#8a5a2b', grain: '#6b4218' },
  steel: { label: 'Steel beam', cost: 9,  breakStrain: 0.020, stiffness: 1.0,  width: 6,  color: '#9aa7b5', grain: '#5d6b7a' },
  cable: { label: 'Cable',      cost: 3,  breakStrain: 0.012, stiffness: 1.0,  width: 2,  color: '#2e2a26', grain: '#2e2a26', tensionOnly: true },
  deck:  { label: 'Road deck',  cost: 6,  breakStrain: 0.006, stiffness: 0.75, width: 9,  color: '#7d6a4f', grain: '#5d4c36', drivable: true },
};

export const TOOLS = [
  { id: 'wood',  key: '1', label: 'Wood',  cost: 4 },
  { id: 'steel', key: '2', label: 'Steel', cost: 9 },
  { id: 'cable', key: '3', label: 'Cable', cost: 3 },
  { id: 'deck',  key: '4', label: 'Deck',  cost: 6 },
  { id: 'erase', key: '5', label: 'Erase', cost: 0 },
  { id: 'ball',  key: '6', label: 'Wrecking ball', cost: 0, sandboxOnly: true },
  { id: 'bomb',  key: '7', label: 'Bomb',  cost: 0, sandboxOnly: true },
];

export const LEVELS = [
  {
    id: 'L1', name: 'L1 — First Span', sub: 'Narrow gap, light cart. Learn beams + deck.',
    leftEdge: 460, rightEdge: 740, budget: 170, cartMass: 1.0, wind: 0, tremor: 0,
    carts: 1, parTime: 14, seed: 1101,
  },
  {
    id: 'L2', name: 'L2 — Heavy Haul', sub: 'Wider gap, heavy ore cart, crosswind gusts.',
    leftEdge: 410, rightEdge: 790, budget: 200, cartMass: 1.9, wind: 55, tremor: 0,
    carts: 1, parTime: 18, seed: 2202,
  },
  {
    id: 'L3', name: 'L3 — Storm Pass', sub: 'Widest gap, two carts, tremor shakes the cliffs.',
    leftEdge: 360, rightEdge: 840, budget: 260, cartMass: 1.4, wind: 40, tremor: 3.2,
    carts: 2, parTime: 26, seed: 3303,
  },
  {
    id: 'SB', name: 'Sandbox', sub: 'Open cliff, unlimited parts, wrecking ball + bombs.',
    leftEdge: 390, rightEdge: 810, budget: Infinity, cartMass: 1.2, wind: 25, tremor: 0,
    carts: 1, parTime: 0, seed: 4404, sandbox: true,
  },
];

export const PHYSICS = {
  gravity: 2000,        // px / s^2
  substeps: 2,          // steps of 1/120 s per frame
  iterations: 5,        // constraint relaxation passes per substep
  cartSpeed: 150,       // target cart speed px / s
  cartAccel: 620,       // motor accel px / s^2
  wheelRadius: 13,
  wheelFriction: 0.985, // tangential velocity kept per contact substep
  snapDistance: 16,     // px: snap drag endpoint to an existing joint
  grid: 10,             // px: snap-to-grid step
  maxBeamLen: 260,      // px: a single part may not span further than this
  slowmoSeconds: 0.35,  // slow motion after the first catastrophic snap
};

export const PALETTE = {
  skyTop: '#1b1740', skyMid: '#4a2b5e', skyLow: '#c96f3f',
  sun: '#ffd9a0', ridgeFar: '#3a2a55', ridgeMid: '#2c2145', ridgeNear: '#241a38',
  rock: '#6e4a2f', rockDark: '#4c3018', rockLight: '#8a6238',
  rockTop: '#7d5a34', lantern: '#ffb347',
  hudBg: 'rgba(12, 10, 28, 0.82)', hudText: '#ffe9c4', hudDim: '#b9a8d8',
  accent: '#ffb347', danger: '#ff5346', ok: '#7be382',
};

export const STRAIN_COLORS = [
  [0.00, '#7be382'], // green — relaxed
  [0.45, '#d8e86a'], // yellow-green
  [0.65, '#ffcf4d'], // yellow
  [0.80, '#ff8a3d'], // orange
  [0.92, '#ff5346'], // red — about to snap
];

export function strainColor(ratio) {
  // ratio: strain / breakStrain, 0..1+. Returns the band colour.
  let c = STRAIN_COLORS[0][1];
  for (const [at, col] of STRAIN_COLORS) if (ratio >= at) c = col;
  return c;
}
