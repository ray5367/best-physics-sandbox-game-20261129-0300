// SKYBRIDGE — world.js
// Level state: anchors, parts, cart, particles, build/edit operations,
// test-run control, scoring and the break log. Owns the simulation loop
// step; rendering and input live in their own files.

import { MATERIALS, PHYSICS, GROUND_Y } from './config.js';
import { Point, Stick, verletStep, collideSegment, collideGround } from './physics.js';
import { mulberry32, gustAt } from './random.js';

export class World {
  constructor(level) {
    this.level = level;
    this.rng = mulberry32(level.seed);
    this.points = [];   // Point[]
    this.sticks = [];   // Stick[]
    this.particles = []; // {x,y,vx,vy,life,maxLife,size,color,shape,rot,vr}
    this.breakLog = [];  // {t, type, at:{x,y}}
    this.debris = 0;
    this.time = 0;
    this.mode = 'build'; // build | test | done
    this.result = null;  // {win, stars, cost, maxStrain, breaks, timeMs}
    this.cost = 0;
    this.testElapsed = 0;
    this.slowmo = 0;     // seconds of slow motion left
    this.firstSnapDone = false;
    this.shake = 0;
    this.carts = [];
    this.cartIndex = 0;  // which cart is currently driving
    this.spawnTimer = 0;
    this.finished = false;
    this.maxStrain = 0;
    this.windNow = 0;
    this.anchors = this.buildAnchors(level);
    this.tremorPhase = 0;
  }

  buildAnchors(level) {
    // Fixed points on the cliff rock the player may build from.
    const L = level.leftEdge, R = level.rightEdge, G = GROUND_Y;
    const defs = [
      { x: L - 4, y: G, label: 'cliff-top' },
      { x: L - 4, y: G - 64, label: 'cliff-face' },
      { x: L - 72, y: G, label: 'cliff-back' },
      { x: R + 4, y: G, label: 'cliff-top' },
      { x: R + 4, y: G - 64, label: 'cliff-face' },
      { x: R + 72, y: G, label: 'cliff-back' },
    ];
    const idxs = [];
    for (const d of defs) {
      this.points.push(new Point(d.x, d.y, 0));
      idxs.push(this.points.length - 1);
    }
    return idxs;
  }

  anchorPoints() { return this.anchors.map((i) => this.points[i]); }

  // Find a joint near (x,y) or create a free joint there (snapped to grid).
  jointAt(x, y) {
    let best = -1, bestD = 22;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      if (p.invMass === 0 && this.anchors.includes(i)) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    if (best >= 0) return best;
    for (let i = 0; i < this.points.length; i++) {
      if (this.anchors.includes(i)) continue;
      const p = this.points[i];
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < PHYSICS.snapDistance && d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0) return best;
    const gx = Math.round(x / PHYSICS.grid) * PHYSICS.grid;
    const gy = Math.round(y / PHYSICS.grid) * PHYSICS.grid;
    this.points.push(new Point(gx, gy, 1));
    return this.points.length - 1;
  }

  addPart(type, ax, ay, bx, by) {
    const mat = MATERIALS[type];
    if (!mat) return { ok: false, why: 'unknown material' };
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 12) return { ok: false, why: 'too short' };
    if (len > PHYSICS.maxBeamLen) return { ok: false, why: 'too long — split it' };
    if (this.cost + mat.cost > this.level.budget) return { ok: false, why: 'over budget' };
    const a = this.jointAt(ax, ay);
    const b = this.jointAt(bx, by);
    if (a === b) return { ok: false, why: 'same joint' };
    for (const s of this.sticks) {
      if (!s.broken && ((s.a === a && s.b === b) || (s.a === b && s.b === a))) {
        return { ok: false, why: 'already built' };
      }
    }
    const rest = Math.hypot(this.points[b].x - this.points[a].x, this.points[b].y - this.points[a].y);
    this.sticks.push(new Stick(a, b, type, rest, mat.breakStrain, {
      stiffness: mat.stiffness, tensionOnly: !!mat.tensionOnly, drivable: !!mat.drivable,
    }));
    this.cost += mat.cost;
    return { ok: true, cost: this.cost };
  }

  eraseAt(x, y) {
    let best = -1, bestD = 18;
    for (let i = 0; i < this.sticks.length; i++) {
      const s = this.sticks[i];
      if (s.broken) continue;
      const A = this.points[s.a], B = this.points[s.b];
      const d = distToSegment(x, y, A.x, A.y, B.x, B.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) return false;
    const s = this.sticks[best];
    this.sticks.splice(best, 1);
    this.cost -= MATERIALS[s.type].cost;
    this.pruneOrphans();
    return true;
  }

  pruneOrphans() {
    // Drop free joints nothing references (anchors and the wrecking-ball
    // pivot stay). Rebuilds the point array with an index remap so every
    // stick keeps pointing at the right joint.
    const used = new Set(this.anchors);
    for (const s of this.sticks) { used.add(s.a); used.add(s.b); }
    if (this.ball) { used.add(this.ball.pivot); used.add(this.ball.ball); }
    const remap = new Map();
    const kept = [];
    for (let i = 0; i < this.points.length; i++) {
      if (used.has(i) || this.points[i].invMass === 0) {
        remap.set(i, kept.length);
        kept.push(this.points[i]);
      }
    }
    if (kept.length === this.points.length) return;
    this.points = kept;
    this.anchors = this.anchors.map((i) => remap.get(i));
    for (const s of this.sticks) { s.a = remap.get(s.a); s.b = remap.get(s.b); }
    for (const c of this.carts) {
      c.wheels = c.wheels.map((i) => remap.get(i));
      c.body = c.body.map((i) => remap.get(i));
    }
    if (this.ball) {
      this.ball.pivot = remap.get(this.ball.pivot);
      this.ball.ball = remap.get(this.ball.ball);
    }
  }

  // --- cart ---------------------------------------------------------------
  spawnCart(mass) {
    const L = this.level.leftEdge, G = GROUND_Y;
    const startX = L - 110;
    const r = PHYSICS.wheelRadius;
    const base = this.points.length;
    const inv = 1 / mass;
    const w1 = new Point(startX - 24, G - r, inv);
    const w2 = new Point(startX + 24, G - r, inv);
    const b1 = new Point(startX - 22, G - r - 26, inv * 0.8);
    const b2 = new Point(startX + 22, G - r - 26, inv * 0.8);
    for (const p of [w1, w2, b1, b2]) p.isCartPoint = true;
    this.points.push(w1, w2, b1, b2);
    const cartSticks = [];
    const link = (a, b, rest) => {
      const s = new Stick(base + a, base + b, 'steel', rest, 999, { stiffness: 1 });
      s.isCart = true;
      this.sticks.push(s);
      cartSticks.push(s);
      return s;
    };
    link(0, 1, 48); link(2, 3, 44); link(0, 2, 26.1); link(1, 3, 26.1);
    link(0, 3, 52.8); link(1, 2, 52.8);
    const cart = {
      wheels: [base, base + 1], body: [base + 2, base + 3],
      sticks: cartSticks, grounded: false, x: startX, finished: false, fell: false,
    };
    this.carts.push(cart);
    return cart;
  }

  startTest() {
    if (this.mode === 'test') return;
    this.mode = 'test';
    this.result = null;
    this.testElapsed = 0;
    this.cartIndex = 0;
    this.spawnTimer = 0;
    this.finished = false;
    this.carts = [];
    this.spawnCart(this.level.cartMass);
  }

  backToBuild() {
    // Remove carts + their sticks (breaks stay — rebuild it). Cart points
    // are dropped with the same index remap pruneOrphans uses.
    this.mode = 'build';
    this.result = null;
    this.sticks = this.sticks.filter((s) => !s.isCart);
    this.carts = [];
    const remap = new Map();
    const kept = [];
    for (let i = 0; i < this.points.length; i++) {
      if (!this.points[i].isCartPoint) {
        remap.set(i, kept.length);
        kept.push(this.points[i]);
      }
    }
    this.points = kept;
    this.anchors = this.anchors.map((i) => remap.get(i));
    for (const s of this.sticks) { s.a = remap.get(s.a); s.b = remap.get(s.b); }
    if (this.ball) {
      this.ball.pivot = remap.get(this.ball.pivot);
      this.ball.ball = remap.get(this.ball.ball);
    }
  }

  // --- simulation ---------------------------------------------------------
  step(dt) {
    this.time += dt;
    const lvl = this.level;
    // Tremor (L3): a global horizontal shake acceleration, not anchor
    // displacement — moving the anchors themselves would stretch every
    // attached stick past its break limit in one step. Shaking the whole
    // world sways the bridge without tearing it at the joints.
    if (lvl.tremor > 0) {
      this.tremorPhase += dt * 7;
      this.shakeAccel = Math.sin(this.tremorPhase) * lvl.tremor * 70;
    } else {
      this.shakeAccel = 0;
    }
    this.windNow = lvl.wind * gustAt(lvl.seed, this.time);
    const wind = this.windNow;

    const onBreak = (s, A, B) => {
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
      this.breakLog.push({ t: +this.time.toFixed(2), type: s.type, at: { x: Math.round(mx), y: Math.round(my) } });
      this.spawnDebris(mx, my, s.type);
      this.shake = Math.min(14, this.shake + 6);
      if (!this.firstSnapDone) {
        this.firstSnapDone = true;
        this.slowmo = PHYSICS.slowmoSeconds;
      }
    };

    const sub = dt / PHYSICS.substeps;
    for (let k = 0; k < PHYSICS.substeps; k++) {
      verletStep(this.points, this.sticks, sub, (p) => {
        p.fx += wind * p.invMass * 0.4;
        if (this.shakeAccel && p.invMass > 0) p.fx += this.shakeAccel / p.invMass;
      }, this.time, onBreak);
      this.collideCart(sub);
    }

    // Motor: drive the active cart forward while it is grounded.
    for (const cart of this.carts) {
      if (cart.finished || cart.fell) continue;
      const w1 = this.points[cart.wheels[0]];
      const w2 = this.points[cart.wheels[1]];
      if (cart.grounded) {
        const target = PHYSICS.cartSpeed;
        const v = (w1.vx + w2.vx) / 2;
        if (v < target) {
          const push = Math.min(PHYSICS.cartAccel * dt, target - v);
          for (const wi of cart.wheels) {
            const w = this.points[wi];
            // Verlet: gaining dv means shifting prev back by dv * substep dt.
            w.px -= push / 120;
          }
        }
      }
      cart.x = (w1.x + w2.x) / 2;
      const gy = GROUND_Y;
      if (w1.y > gy + 90 || w2.y > gy + 90) cart.fell = true;
      if (cart.x > lvl.rightEdge + 60 && !cart.finished) {
        cart.finished = true;
        this.spawnConfetti(w1.x, gy - 40);
      }
    }

    // Second cart (L3) spawns 1.4 s after the first starts moving.
    if (lvl.carts === 2 && this.carts.length === 1 && this.testElapsed > 1.4 && this.mode === 'test') {
      this.spawnCart(lvl.cartMass);
    }

    if (this.mode === 'test') {
      this.testElapsed += dt;
      const done = this.carts.length > 0 && this.carts.every((c) => c.finished || c.fell);
      const anyBroke = this.breakLog.length > 0;
      if (done) this.finishTest(anyBroke);
      else if (this.testElapsed > 40) this.finishTest(true); // timed out: counts as fail
    }

    // Particles + shake decay.
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += 900 * dt; pt.rot += pt.vr * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.shake = Math.max(0, this.shake - dt * 26);
    if (this.slowmo > 0) this.slowmo -= dt;
    let m = 0;
    for (const s of this.sticks) if (!s.broken && !s.isCart) m = Math.max(m, s.ratio());
    this.maxStrain = m;
  }

  collideCart() {
    const lvl = this.level;
    for (const cart of this.carts) {
      cart.grounded = false;
      for (const wi of cart.wheels) {
        const w = this.points[wi];
        let hit = collideGround(w, lvl.leftEdge, lvl.rightEdge, GROUND_Y, PHYSICS.wheelRadius);
        for (const s of this.sticks) {
          if (s.broken || !s.drivable || s.isCart) continue;
          const A = this.points[s.a], B = this.points[s.b];
          if (collideSegment(w, A.x, A.y, B.x, B.y, PHYSICS.wheelRadius)) hit = true;
        }
        if (hit) {
          cart.grounded = true;
          if (Math.abs(w.vy) > 120) this.spawnDust(w.x, w.y + PHYSICS.wheelRadius - 2);
        }
      }
    }
  }

  finishTest(anyBroke) {
    this.mode = 'done';
    const allFinished = this.carts.every((c) => c.finished);
    const win = allFinished && !anyBroke;
    const brokeFirst = this.breakLog[0]?.type ?? null;
    let stars = 0;
    if (win) {
      stars = 1;
      if (this.cost <= this.level.budget * 0.8) stars++;
      if (this.testElapsed <= this.level.parTime) stars++;
      if (this.level.sandbox) stars = 3;
    }
    this.result = {
      win, stars, cost: this.cost, budget: this.level.budget,
      maxStrain: +this.maxStrain.toFixed(2), breaks: this.breakLog.length,
      timeMs: Math.round(this.testElapsed * 1000),
      brokeFirst, fell: this.carts.some((c) => c.fell),
    };
  }

  // --- particles ----------------------------------------------------------
  spawnDebris(x, y, type) {
    const colors = type === 'wood' ? ['#8a5a2b', '#6b4218', '#a87c46']
      : type === 'steel' ? ['#9aa7b5', '#5d6b7a', '#c7d2dd']
      : ['#7d6a4f', '#5d4c36', '#a8906a'];
    for (let i = 0; i < 10; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 60 + this.rng() * 220;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        life: 0.5 + this.rng() * 0.7, maxLife: 1.2, size: 3 + this.rng() * 6,
        color: colors[Math.floor(this.rng() * colors.length)],
        shape: 'rect', rot: this.rng() * 3, vr: (this.rng() - 0.5) * 12,
      });
    }
    this.debris += 10;
  }

  spawnDust(x, y) {
    if (this.particles.length > 240) return;
    this.particles.push({
      x, y, vx: (this.rng() - 0.5) * 40, vy: -20 - this.rng() * 30,
      life: 0.4 + this.rng() * 0.3, maxLife: 0.7, size: 3 + this.rng() * 4,
      color: 'rgba(214, 190, 150, 0.7)', shape: 'circle', rot: 0, vr: 0,
    });
  }

  spawnConfetti(x, y) {
    const colors = ['#ffb347', '#7be382', '#ff5346', '#6ab8ff', '#e86ad8'];
    for (let i = 0; i < 46; i++) {
      const a = -Math.PI / 2 + (this.rng() - 0.5) * 2.2;
      const sp = 120 + this.rng() * 260;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.9 + this.rng() * 0.9, maxLife: 1.8, size: 3 + this.rng() * 4,
        color: colors[Math.floor(this.rng() * colors.length)],
        shape: 'rect', rot: this.rng() * 3, vr: (this.rng() - 0.5) * 14,
      });
    }
  }

  spawnBomb(x, y) {
    // Sandbox toy: blast radius breaks nearby sticks, throws debris.
    for (const s of this.sticks) {
      if (s.broken || s.isCart) continue;
      const A = this.points[s.a], B = this.points[s.b];
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
      if (Math.hypot(mx - x, my - y) < 120) {
        s.broken = true;
        this.breakLog.push({ t: +this.time.toFixed(2), type: s.type + '+bomb', at: { x: Math.round(mx), y: Math.round(my) } });
        this.spawnDebris(mx, my, s.type);
      }
    }
    this.shake = 16;
    for (let i = 0; i < 24; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 150 + this.rng() * 300;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: 0.5 + this.rng() * 0.5, maxLife: 1, size: 4 + this.rng() * 7,
        color: i % 3 === 0 ? '#ff8a3d' : i % 3 === 1 ? '#ff5346' : '#ffd9a0',
        shape: 'circle', rot: 0, vr: 0,
      });
    }
  }

  wreckingBall(x, y) {
    // Sandbox toy: a heavy ball on a chain, dropped from above the click.
    const base = this.points.length;
    const ball = new Point(x, y - 220, 1 / 6);
    const pivot = new Point(x, y - 220 - 0, 0); // fixed pivot in the sky
    pivot.x = x; pivot.y = 40;
    ball.x = x; ball.y = 240;
    ball.px = x - 90; ball.py = 240; // give it a swing
    this.points.push(pivot, ball);
    const s = new Stick(base, base + 1, 'cable', 200, 999, { stiffness: 1, tensionOnly: true });
    s.isBall = true;
    this.sticks.push(s);
    this.ball = { pivot: base, ball: base + 1, stick: s };
    return this.ball;
  }

  // --- autopilot builders (used by the ?shot= scenes and the demo) -------
  // A sound truss: deck chord across the gap, triangulated top chord, and
  // cables from the high anchors. Same addPart calls the player uses.
  autoBuildTruss() {
    const L = this.level.leftEdge, R = this.level.rightEdge, G = GROUND_Y;
    const gap = R - L;
    const n = Math.max(3, Math.round(gap / 62));
    const stepX = gap / n;
    const deckY = G;
    // Deeper truss for wider gaps: chord force scales ~1/depth, so a long
    // span needs a taller truss or it cannot hold its own weight.
    const depth = Math.min(130, Math.max(74, Math.round(gap * 0.24)));
    const topY = G - depth;
    const deckJoints = [];
    for (let i = 0; i <= n; i++) deckJoints.push({ x: L + stepX * i, y: deckY });
    const topJoints = [];
    for (let i = 0; i <= n; i++) topJoints.push({ x: L + stepX * i, y: topY });
    // Deck chord.
    for (let i = 0; i < n; i++) this.addPart('deck', deckJoints[i].x, deckJoints[i].y, deckJoints[i + 1].x, deckJoints[i + 1].y);
    // Top chord (steel) + diagonals (wood) forming triangles.
    for (let i = 0; i < n; i++) {
      this.addPart('steel', topJoints[i].x, topJoints[i].y, topJoints[i + 1].x, topJoints[i + 1].y);
      this.addPart('wood', deckJoints[i].x, deckJoints[i].y, topJoints[i + 1].x, topJoints[i + 1].y);
      this.addPart('wood', topJoints[i].x, topJoints[i].y, deckJoints[i + 1].x, deckJoints[i + 1].y);
    }
    // Verticals.
    for (let i = 1; i < n; i++) this.addPart('wood', deckJoints[i].x, deckJoints[i].y, topJoints[i].x, topJoints[i].y);
    // Cables from the high cliff-face anchors to the top chord.
    this.addPart('cable', L - 4, G - 64, topJoints[1].x, topJoints[1].y);
    this.addPart('cable', R + 4, G - 64, topJoints[n - 1].x, topJoints[n - 1].y);
    // End posts down to the cliff tops.
    this.addPart('wood', L - 4, G, deckJoints[0].x, deckJoints[0].y);
    this.addPart('wood', R + 4, G, deckJoints[n].x, deckJoints[n].y);
    return this.cost;
  }

  // A deliberately flat, under-braced bridge: deck only, no triangles.
  autoBuildWeak() {
    const L = this.level.leftEdge, R = this.level.rightEdge, G = GROUND_Y;
    const gap = R - L;
    const n = Math.max(3, Math.round(gap / 62));
    const stepX = gap / n;
    for (let i = 0; i < n; i++) {
      this.addPart('deck', L + stepX * i, G, L + stepX * (i + 1), G);
    }
    return this.cost;
  }

  integrity() {
    // 100% while nothing has broken; drops with each break.
    if (this.breakLog.length === 0) return 100;
    return Math.max(0, 100 - this.breakLog.length * 18 - Math.round(this.maxStrain * 10));
  }
}

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 0.0001;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
