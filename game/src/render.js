// SKYBRIDGE — render.js
// All canvas drawing: dusk-canyon scene, cliffs, strain-coloured parts,
// cart, particles, HUD text and the title / level-select / result screens.
// No simulation here — it only reads world state.

import { VIEW_W, VIEW_H, GROUND_Y, MATERIALS, PALETTE, strainColor } from './config.js';
import { mulberry32, range } from './random.js';

// Layout shared with input.js (click targets must match what is drawn).
export function levelCardRects() {
  const w = 270, h = 150, gap = 20, y = 250;
  const total = 4 * w + 3 * gap;
  const x0 = (VIEW_W - total) / 2;
  return [0, 1, 2, 3].map((i) => ({ x: x0 + i * (w + gap), y, w, h }));
}

export function resultButtonRects(win) {
  const y = 470, w = 170, h = 52, gap = 20;
  if (win) {
    const total = 3 * w + 2 * gap;
    const x0 = (VIEW_W - total) / 2;
    return [
      { id: 'retry', x: x0, y, w, h, label: 'RETRY' },
      { id: 'next', x: x0 + w + gap, y, w, h, label: 'NEXT LEVEL' },
      { id: 'menu', x: x0 + 2 * (w + gap), y, w, h, label: 'MENU' },
    ];
  }
  const total = 2 * w + gap;
  const x0 = (VIEW_W - total) / 2;
  return [
    { id: 'retry', x: x0, y, w, h, label: 'RETRY' },
    { id: 'menu', x: x0 + w + gap, y, w, h, label: 'MENU' },
  ];
}

// Deterministic ridge line for a layer, cached per level seed.
const ridgeCache = new Map();
function ridgePoints(seed, baseY, amp, step) {
  const key = `${seed}:${baseY}:${amp}`;
  if (ridgeCache.has(key)) return ridgeCache.get(key);
  const rng = mulberry32(seed);
  const pts = [];
  for (let x = -20; x <= VIEW_W + 20; x += step) {
    pts.push([x, baseY + range(rng, -amp, amp)]);
  }
  ridgeCache.set(key, pts);
  return pts;
}

function drawSky(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(0.8, PALETTE.skyLow);
  g.addColorStop(1, '#2a1c33');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Low sun + glow.
  const sx = 980, sy = 300;
  const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 220);
  glow.addColorStop(0, 'rgba(255, 217, 160, 0.9)');
  glow.addColorStop(1, 'rgba(255, 217, 160, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 220, sy - 220, 440, 440);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath(); ctx.arc(sx, sy, 42, 0, Math.PI * 2); ctx.fill();
  // Canyon ridges, far to near.
  const layers = [
    { seed: world.level.seed + 11, baseY: 330, amp: 26, step: 46, color: PALETTE.ridgeFar },
    { seed: world.level.seed + 22, baseY: 380, amp: 34, step: 38, color: PALETTE.ridgeMid },
    { seed: world.level.seed + 33, baseY: 415, amp: 22, step: 30, color: PALETTE.ridgeNear },
  ];
  for (const L of layers) {
    ctx.fillStyle = L.color;
    ctx.beginPath();
    ctx.moveTo(-20, VIEW_H);
    for (const [x, y] of ridgePoints(L.seed, L.baseY, L.amp, L.step)) ctx.lineTo(x, y);
    ctx.lineTo(VIEW_W + 20, VIEW_H);
    ctx.closePath(); ctx.fill();
  }
}

function drawCliffs(ctx, world) {
  const L = world.level.leftEdge, R = world.level.rightEdge, G = GROUND_Y;
  ctx.fillStyle = PALETTE.rock;
  // Left cliff.
  ctx.beginPath();
  ctx.moveTo(0, G); ctx.lineTo(L, G);
  ctx.lineTo(L - 14, G + 60); ctx.lineTo(L + 6, G + 150);
  ctx.lineTo(L - 30, G + 290); ctx.lineTo(0, VIEW_H);
  ctx.closePath(); ctx.fill();
  // Right cliff.
  ctx.beginPath();
  ctx.moveTo(R, G); ctx.lineTo(VIEW_W, G);
  ctx.lineTo(VIEW_W, VIEW_H); ctx.lineTo(R + 34, G + 290);
  ctx.lineTo(R - 8, G + 150); ctx.lineTo(R + 16, G + 60);
  ctx.closePath(); ctx.fill();
  // Strata lines.
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 3;
  for (const [x0, x1, y] of [[0, L, G + 70], [0, L, G + 150], [R, VIEW_W, G + 70], [R, VIEW_W, G + 150]]) {
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y + 8); ctx.stroke();
  }
  // Grassy top edge.
  ctx.fillStyle = PALETTE.rockTop;
  ctx.fillRect(0, G - 6, L, 8);
  ctx.fillRect(R, G - 6, VIEW_W - R, 8);
  ctx.fillStyle = '#5d7a3a';
  ctx.fillRect(0, G - 10, L, 5);
  ctx.fillRect(R, G - 10, VIEW_W - R, 5);
  // Lanterns on posts near each cliff edge.
  drawLantern(ctx, L - 46, G - 34, world.time);
  drawLantern(ctx, R + 46, G - 34, world.time);
  // Finish flag on the far cliff.
  const fx = R + 96, fy = G;
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 64); ctx.stroke();
  ctx.fillStyle = '#ff5346';
  ctx.beginPath();
  ctx.moveTo(fx, fy - 64); ctx.lineTo(fx + 44, fy - 52); ctx.lineTo(fx, fy - 40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('FINISH', fx + 6, fy - 70);
}

function drawLantern(ctx, x, y, t) {
  const flick = 0.85 + 0.15 * Math.sin(t * 7 + x);
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 60 * flick);
  glow.addColorStop(0, 'rgba(255, 179, 71, 0.55)');
  glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 60, y - 60, 120, 120);
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y + 34); ctx.lineTo(x, y + 6); ctx.stroke();
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a12';
  ctx.fillRect(x - 4, y - 13, 8, 4);
}

function drawSticks(ctx, world) {
  for (const s of world.sticks) {
    if (s.broken || s.isCart) continue;
    const A = world.points[s.a], B = world.points[s.b];
    const mat = MATERIALS[s.type];
    const ratio = s.ratio();
    const len = Math.hypot(B.x - A.x, B.y - A.y);
    // Strain glow under the part. The glow is a magnified heat map (x2.2):
    // a sound truss at 20% of its break limit already reads as warm, a
    // heavy cart pushes it orange, and anything near the limit burns red.
    const glowRatio = Math.min(1, ratio * 2.2);
    if (ratio > 0.15) {
      ctx.strokeStyle = strainColor(glowRatio);
      ctx.globalAlpha = 0.30 + glowRatio * 0.45;
      ctx.lineWidth = mat.width + 7;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (s.type === 'cable') {
      // Sag when slack, straight when taut.
      const sag = s.strain <= 0 ? Math.min(14, len * 0.05) : 0;
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 + sag;
      ctx.strokeStyle = mat.color;
      ctx.lineWidth = mat.width;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(mx, my, B.x, B.y); ctx.stroke();
      continue;
    }
    ctx.strokeStyle = mat.color;
    ctx.lineWidth = mat.width;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    // Grain / rivets along the part.
    ctx.strokeStyle = mat.grain;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    if (s.type === 'deck') {
      // Plank ticks across the deck.
      const n = Math.max(2, Math.floor(len / 22));
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t;
        const nx = -(B.y - A.y) / len, ny = (B.x - A.x) / len;
        ctx.beginPath();
        ctx.moveTo(x - nx * 5, y - ny * 5);
        ctx.lineTo(x + nx * 5, y + ny * 5);
        ctx.stroke();
      }
    }
    if (s.type === 'steel') {
      ctx.fillStyle = '#d7e0ea';
      for (const [px, py] of [[A.x, A.y], [B.x, B.y]]) {
        ctx.beginPath(); ctx.arc(px, py, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Joint bolts.
    ctx.fillStyle = '#2e2118';
    for (const [px, py] of [[A.x, A.y], [B.x, B.y]]) {
      ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Anchors: concrete blocks with cracks.
  for (const i of world.anchors) {
    const p = world.points[i];
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(p.x - 9, p.y - 9, 18, 18);
    ctx.strokeStyle = '#5d564a'; ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 9, p.y - 9, 18, 18);
    ctx.beginPath();
    ctx.moveTo(p.x - 6, p.y - 6); ctx.lineTo(p.x, p.y + 2); ctx.lineTo(p.x + 5, p.y + 6);
    ctx.stroke();
  }
}

function drawCart(ctx, world) {
  for (const cart of world.carts) {
    const w1 = world.points[cart.wheels[0]];
    const w2 = world.points[cart.wheels[1]];
    const b1 = world.points[cart.body[0]];
    const b2 = world.points[cart.body[1]];
    // Chassis sticks.
    ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w1.x, w1.y); ctx.lineTo(b1.x, b1.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w2.x, w2.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
    // Cargo bed.
    ctx.fillStyle = '#c96f3f';
    ctx.beginPath();
    ctx.moveTo(b1.x - 6, b1.y - 4); ctx.lineTo(b2.x + 6, b2.y - 4);
    ctx.lineTo(b2.x + 2, b2.y - 26); ctx.lineTo(b1.x - 2, b1.y - 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a4a12';
    ctx.beginPath();
    ctx.moveTo(b1.x - 2, b1.y - 26); ctx.lineTo(b2.x + 2, b2.y - 26);
    ctx.lineTo(b2.x - 2, b2.y - 34); ctx.lineTo(b1.x + 2, b1.y - 34);
    ctx.closePath(); ctx.fill();
    // Wheels with spokes.
    for (const w of [w1, w2]) {
      ctx.fillStyle = '#22242c';
      ctx.beginPath(); ctx.arc(w.x, w.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8d939e';
      ctx.beginPath(); ctx.arc(w.x, w.y, 5, 0, Math.PI * 2); ctx.fill();
      const rot = cart.x * 0.08;
      ctx.strokeStyle = '#c7ccd6'; ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.lineTo(w.x + Math.cos(a) * 11, w.y + Math.sin(a) * 11);
        ctx.stroke();
      }
    }
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.shape === 'rect') {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, app) {
  const ui = app.ui;
  if (!ui.drag || app.screen !== 'play' || app.world.mode !== 'build') return;
  const tool = app.tool;
  if (tool === 'erase' || tool === 'ball' || tool === 'bomb') return;
  const mat = MATERIALS[tool];
  const a = ui.drag.start, b = ui.drag.current;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const ok = len >= 12 && len <= 260 && app.world.cost + mat.cost <= app.world.level.budget;
  ctx.strokeStyle = ok ? mat.color : '#ff5346';
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = mat.width;
  ctx.lineCap = 'round';
  ctx.setLineDash([8, 6]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Cost tag at the midpoint.
  ctx.fillStyle = ok ? '#ffe9c4' : '#ff5346';
  ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${mat.label}  $${mat.cost}  ${Math.round(len)}px`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 12);
  // Snap ring on the hovered joint.
  ctx.strokeStyle = '#ffe9c4'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, Math.PI * 2); ctx.stroke();
}

function drawWind(ctx, world) {
  if (world.level.wind === 0) return;
  const w = world.windNow;
  const dir = w >= 0 ? 1 : -1;
  const strength = Math.min(1, Math.abs(w) / world.level.wind);
  ctx.fillStyle = 'rgba(255, 233, 196, 0.85)';
  ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left';
  const x = 20, y = 92;
  ctx.fillText(`WIND ${dir > 0 ? '→' : '←'} ${'▮'.repeat(1 + Math.round(strength * 4))}`, x, y);
}

function drawBanner(ctx, text, sub, color) {
  ctx.fillStyle = 'rgba(12, 10, 28, 0.78)';
  ctx.fillRect(0, 250, VIEW_W, 130);
  ctx.fillStyle = color;
  ctx.font = 'bold 54px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(text, VIEW_W / 2, 310);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '20px sans-serif';
  ctx.fillText(sub, VIEW_W / 2, 350);
}

function drawTitle(ctx, app) {
  ctx.fillStyle = 'rgba(12, 10, 28, 0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 96px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('SKYBRIDGE', VIEW_W / 2, 250);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('CANTILEVER CHALLENGE', VIEW_W / 2, 296);
  ctx.font = '19px sans-serif';
  ctx.fillStyle = '#d8c9ee';
  ctx.fillText('Build a bridge. Drive the cart across. Watch it hold — or snap.', VIEW_W / 2, 340);
  ctx.fillStyle = '#7be382';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('▶  CLICK TO PLAY', VIEW_W / 2, 420);
  ctx.fillStyle = '#b9a8d8';
  ctx.font = '16px sans-serif';
  ctx.fillText('Drag between joints to build  •  SPACE tests the bridge  •  1–7 tools  •  M mute', VIEW_W / 2, 470);
  ctx.fillText('3 challenge levels + free sandbox  •  beams flex, glow, and SNAP under load', VIEW_W / 2, 496);
}

function drawSelect(ctx, app) {
  ctx.fillStyle = 'rgba(12, 10, 28, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('CHOOSE YOUR SPAN', VIEW_W / 2, 170);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#b9a8d8';
  ctx.fillText('Beat a level to unlock the next. Stars: under budget · no breaks · fast crossing.', VIEW_W / 2, 205);
  const rects = levelCardRects();
  app.levels.forEach((lvl, i) => {
    const r = rects[i];
    const locked = i > 0 && !(app.stars[app.levels[i - 1].id] > 0);
    ctx.fillStyle = locked ? 'rgba(30, 26, 52, 0.9)' : 'rgba(46, 38, 78, 0.92)';
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = locked ? '#8d7fb0' : '#ffe9c4';
    ctx.font = 'bold 21px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(lvl.name, r.x + 16, r.y + 34);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = locked ? '#6d5f96' : '#d8c9ee';
    wrapText(ctx, lvl.sub, r.x + 16, r.y + 60, r.w - 32, 19);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 15px sans-serif';
    const budget = lvl.budget === Infinity ? 'Budget: ∞' : `Budget: $${lvl.budget}`;
    ctx.fillText(budget, r.x + 16, r.y + 118);
    const stars = app.stars[lvl.id] ?? 0;
    ctx.fillStyle = stars > 0 ? '#ffd94d' : '#5d5478';
    ctx.font = '22px sans-serif';
    ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), r.x + 16, r.y + 142);
    if (locked) {
      ctx.fillStyle = '#8d7fb0';
      ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🔒 BEAT ' + app.levels[i - 1].id + ' FIRST', r.x + r.w / 2, r.y + 88);
      ctx.textAlign = 'left';
    }
  });
  ctx.fillStyle = '#b9a8d8';
  ctx.font = '16px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Click a card to play. Esc returns to the title.', VIEW_W / 2, 460);
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      ctx.fillText(line, x, yy); yy += lh; line = '';
    }
    line += w + ' ';
  }
  ctx.fillText(line, x, yy);
}

function drawResult(ctx, app) {
  const res = app.world.result;
  if (!res) return;
  ctx.fillStyle = 'rgba(12, 10, 28, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const color = res.win ? '#7be382' : '#ff5346';
  ctx.fillStyle = color;
  ctx.font = 'bold 52px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(res.win ? 'BRIDGE HOLDS!' : 'BRIDGE FAILED', VIEW_W / 2, 210);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '22px sans-serif';
  if (res.win) {
    ctx.fillText('★'.repeat(res.stars) + '☆'.repeat(3 - res.stars), VIEW_W / 2, 258);
    ctx.fillText(`The cart made it across in ${(res.timeMs / 1000).toFixed(1)}s.`, VIEW_W / 2, 296);
  } else {
    const why = res.fell ? 'The cart fell into the canyon.'
      : res.breaks > 0 ? `First to snap: ${res.brokeFirst} — brace that joint with triangles.`
      : 'The cart never made it across.';
    ctx.fillText(why, VIEW_W / 2, 258);
    ctx.fillText('Failure is the lesson: find the weakest link and rebuild it stronger.', VIEW_W / 2, 296);
  }
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#d8c9ee';
  ctx.fillText(
    `Cost $${res.cost} / $${res.budget === Infinity ? '∞' : res.budget}   ·   Max strain ${Math.round(res.maxStrain * 100)}%   ·   Breaks ${res.breaks}`,
    VIEW_W / 2, 336,
  );
  if (res.breaks > 0) {
    ctx.fillStyle = '#ffb347';
    ctx.font = '16px sans-serif';
    const log = app.world.breakLog.slice(0, 4).map((b) => `${b.type} @ ${b.t}s`).join('  ·  ');
    ctx.fillText('Break log: ' + log, VIEW_W / 2, 366);
  }
  for (const b of resultButtonRects(res.win)) {
    ctx.fillStyle = b.id === 'next' ? '#ffb347' : 'rgba(46, 38, 78, 0.95)';
    ctx.strokeStyle = '#ffe9c4'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = b.id === 'next' ? '#241a38' : '#ffe9c4';
    ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 32);
  }
}

function drawBuildHint(ctx, app) {
  if (app.world.mode !== 'build') return;
  ctx.fillStyle = 'rgba(255, 233, 196, 0.9)';
  ctx.font = '15px sans-serif'; ctx.textAlign = 'left';
  const tool = app.tool;
  const hint = tool === 'erase' ? 'Click a part to remove it (full refund).'
    : tool === 'ball' ? 'Click to drop a wrecking ball on your bridge.'
    : tool === 'bomb' ? 'Click to detonate a bomb (120px blast).'
    : 'Drag from a joint or anchor to a new point to build. SPACE tests the bridge.';
  ctx.fillText(hint, 20, 648);
}

export function render(ctx, app) {
  const world = app.world;
  ctx.save();
  if (world.shake > 0.5) {
    // Deterministic shake: seeded by world time, so ?shot= replays match.
    const sx = Math.sin(world.time * 47.3) * world.shake * 0.5;
    const sy = Math.cos(world.time * 39.1) * world.shake * 0.5;
    ctx.translate(sx, sy);
  }
  drawSky(ctx, world);
  drawCliffs(ctx, world);
  drawSticks(ctx, world);
  drawCart(ctx, world);
  drawParticles(ctx, world);
  drawGhost(ctx, app);
  drawWind(ctx, world);
  ctx.restore();
  // Slow-mo vignette.
  if (world.slowmo > 0) {
    ctx.fillStyle = `rgba(255, 83, 70, ${0.08 + world.slowmo * 0.1})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (world.mode === 'test') {
    ctx.fillStyle = 'rgba(255, 233, 196, 0.9)';
    ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`TESTING…  ${world.testElapsed.toFixed(1)}s   ·   R to rebuild`, VIEW_W / 2, 92);
  }
  drawBuildHint(ctx, app);
  if (app.screen === 'title') drawTitle(ctx, app);
  if (app.screen === 'select') drawSelect(ctx, app);
  if (app.screen === 'result') drawResult(ctx, app);
}
