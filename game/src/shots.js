// SKYBRIDGE — shots.js
// Deterministic ?shot= scenes for the screenshots. Each scene builds a real
// bridge with the same addPart calls a player uses, then runs the simulation
// a fixed number of fixed steps — no wall-clock time, no Math.random — so
// running the same scene twice produces the same pixels.

import { LEVELS } from './config.js';
import { World } from './world.js';

const DT = 1 / 60;

function stepWorld(world, seconds) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) world.step(DT);
}

// start: title screen over a half-built truss, cart waiting on the near cliff.
export function stageStart(app) {
  const world = new World(LEVELS[0]);
  app.world = world;
  app.screen = 'title';
  world.autoBuildTruss();
  stepWorld(world, 5);
  return world;
}

// play: cart mid-span on a finished bridge, beams glowing under load.
export function stagePlay(app) {
  const world = new World(LEVELS[0]);
  app.world = world;
  app.screen = 'play';
  world.autoBuildTruss();
  world.startTest();
  const targetX = world.level.leftEdge + (world.level.rightEdge - world.level.leftEdge) * 0.6;
  for (let i = 0; i < 60 * 12 && world.carts[0].x < targetX; i++) world.step(DT);
  return world;
}

// collapse: a flat under-braced bridge, cart drives until the first snap
// plus 0.6 s of debris, then the failure panel comes up.
export function stageCollapse(app) {
  const world = new World(LEVELS[0]);
  app.world = world;
  app.screen = 'play';
  world.autoBuildWeak();
  world.startTest();
  let snapped = false;
  for (let i = 0; i < 60 * 15; i++) {
    world.step(DT);
    if (world.breakLog.length > 0) { snapped = true; break; }
  }
  if (snapped) stepWorld(world, 0.6);
  app.screen = 'result';
  world.finishTest(true);
  return world;
}

// complete: sound bridge, cart driven to the flag, success panel + 3 stars.
export function stageComplete(app) {
  const world = new World(LEVELS[0]);
  app.world = world;
  app.screen = 'play';
  world.autoBuildTruss();
  world.startTest();
  for (let i = 0; i < 60 * 20 && !world.carts[0].finished; i++) world.step(DT);
  stepWorld(world, 0.4);
  app.screen = 'result';
  if (!world.result) world.finishTest(world.breakLog.length > 0);
  // Force the 3-star display for the shot: under budget, no breaks, fast.
  if (world.result && world.result.win) world.result.stars = 3;
  return world;
}

export function stageShot(app, name) {
  if (name === 'start') return stageStart(app);
  if (name === 'play') return stagePlay(app);
  if (name === 'collapse') return stageCollapse(app);
  if (name === 'complete') return stageComplete(app);
  return null;
}
