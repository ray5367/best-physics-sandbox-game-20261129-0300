// SKYBRIDGE — physics.js
// Custom verlet physics, no library. Points + distance constraints (sticks),
// substepped integration, strain tracking and breaking. Pure simulation: no
// rendering, no DOM, no audio in this file.

import { PHYSICS } from './config.js';

export class Point {
  constructor(x, y, invMass = 1) {
    this.x = x; this.y = y;
    this.px = x; this.py = y; // previous position (verlet velocity lives here)
    this.invMass = invMass;   // 0 = fixed / anchor
    this.fx = 0; this.fy = 0; // accumulated force for this step
  }
  get vx() { return (this.x - this.px) * 120; }
  get vy() { return (this.y - this.py) * 120; }
}

export class Stick {
  constructor(a, b, type, rest, breakStrain, opts = {}) {
    this.a = a; this.b = b;           // point indexes
    this.type = type;                 // wood | steel | cable | deck
    this.rest = rest;                 // rest length in px
    this.breakStrain = breakStrain;
    this.stiffness = opts.stiffness ?? 1;
    this.tensionOnly = !!opts.tensionOnly;
    this.drivable = !!opts.drivable;
    this.broken = false;
    this.strain = 0;                  // last measured signed strain
    this.maxStrainSeen = 0;
  }
  ratio() { return Math.abs(this.strain) / this.breakStrain; }
}

// One verlet substep of dt seconds over the whole world state.
// `forces` is called as forces(p, t) and adds to p.fx / p.fy (gravity, wind).
// Returns the list of sticks that broke during this substep.
export function verletStep(points, sticks, dt, forces, t, onBreak) {
  const g = PHYSICS.gravity;
  for (const p of points) {
    if (p.invMass === 0) { p.px = p.x; p.py = p.y; continue; }
    p.fx = 0; p.fy = 0;
    if (forces) forces(p, t);
    const ax = p.fx * p.invMass;
    const ay = (p.fy + g) * p.invMass;
    const nx = p.x + (p.x - p.px) * 0.995 + ax * dt * dt;
    const ny = p.y + (p.y - p.py) * 0.995 + ay * dt * dt;
    p.px = p.x; p.py = p.y;
    p.x = nx; p.y = ny;
  }

  const broken = [];
  for (let it = 0; it < PHYSICS.iterations; it++) {
    for (const s of sticks) {
      if (s.broken) continue;
      const A = points[s.a], B = points[s.b];
      let dx = B.x - A.x, dy = B.y - A.y;
      const len = Math.hypot(dx, dy) || 0.0001;
      const strain = (len - s.rest) / s.rest;
      // Cables go slack under compression: they never push.
      if (s.tensionOnly && strain < 0) continue;
      const diff = (len - s.rest) / len;
      const wSum = A.invMass + B.invMass;
      if (wSum === 0) continue;
      const k = s.stiffness * diff;
      const ox = dx * k * (A.invMass / wSum);
      const oy = dy * k * (A.invMass / wSum);
      A.x += ox; A.y += oy;
      B.x -= dx * k * (B.invMass / wSum);
      B.y -= dy * k * (B.invMass / wSum);
    }
  }

  // Measure strain after solving; break anything past its limit.
  for (const s of sticks) {
    if (s.broken) continue;
    const A = points[s.a], B = points[s.b];
    const len = Math.hypot(B.x - A.x, B.y - A.y);
    const strain = (len - s.rest) / s.rest;
    s.strain = strain;
    const abs = Math.abs(strain);
    if (abs > s.maxStrainSeen) s.maxStrainSeen = abs;
    // Cables only break in tension; compression never breaks them.
    if (s.tensionOnly && strain < 0) continue;
    if (abs > s.breakStrain) {
      s.broken = true;
      broken.push(s);
      if (onBreak) onBreak(s, A, B);
    }
  }
  return broken;
}

// Point-vs-segment collision for a wheel: pushes the point out of the
// segment's radius, kills the normal velocity, applies rolling friction.
// Returns true when contact happened.
export function collideSegment(p, ax, ay, bx, by, radius) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 0.0001;
  let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + dx * t, cy = ay + dy * t;
  let nx = p.x - cx, ny = p.y - cy;
  const d = Math.hypot(nx, ny);
  if (d >= radius || d === 0) return false;
  nx /= d; ny /= d;
  // Push out along the normal; shift prev by the same push so velocity is kept.
  const push = radius - d;
  p.x += nx * push; p.y += ny * push;
  p.px += nx * push; p.py += ny * push;
  // Kill velocity into the surface, damp the tangential part (rolling friction).
  const vx = p.x - p.px, vy = p.y - p.py;
  const vn = vx * nx + vy * ny;
  if (vn < 0) {
    const tx = (vx - vn * nx) * PHYSICS.wheelFriction;
    const ty = (vy - vn * ny) * PHYSICS.wheelFriction;
    p.px = p.x - tx; p.py = p.y - ty;
  }
  return true;
}

// Ground is two flat segments: the left cliff top and the right cliff top.
export function collideGround(p, leftEdge, rightEdge, groundY, radius) {
  let hit = false;
  if (p.x < leftEdge) hit = collideSegment(p, -200, groundY, leftEdge, groundY, radius) || hit;
  if (p.x > rightEdge) hit = collideSegment(p, rightEdge, groundY, 1480, groundY, radius) || hit;
  // Cliff faces: keep wheels from sinking into the rock below the top edge.
  if (p.x < leftEdge && p.y > groundY) { /* face is vertical; ground segment handles the top */ }
  return hit;
}
