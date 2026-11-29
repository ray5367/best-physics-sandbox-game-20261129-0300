// SKYBRIDGE — main.js
// Game loop, screen state machine, HUD sync. Wires input / render / audio /
// world together and exposes window.__skybridge for play-testing.

import { VIEW_W, VIEW_H, LEVELS, MATERIALS, TOOLS } from './config.js';
import { World } from './world.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const app = {
  canvas,
  levels: LEVELS,
  screen: 'title', // title | select | play | result
  world: new World(LEVELS[0]),
  tool: 'wood',
  ui: { drag: null, hover: null, flash: null, flashAt: 0 },
  audio: new SoundBank(),
  stars: loadStars(),
  shotMode: false,
};

function loadStars() {
  try {
    return JSON.parse(localStorage.getItem('skybridge-stars') || '{}');
  } catch { return {}; }
}
function saveStars() {
  try { localStorage.setItem('skybridge-stars', JSON.stringify(app.stars)); } catch { /* private mode */ }
}

app.showTitle = () => { app.screen = 'title'; app.syncHud(); };
app.showSelect = () => {
  app.screen = 'select';
  if (app.world.mode === 'test') app.world.backToBuild();
  app.syncHud();
};
app.startLevel = (i) => {
  app.world = new World(LEVELS[i]);
  app.screen = 'play';
  app.tool = 'wood';
  app.syncHud();
};
app.setTool = (tool) => {
  const def = TOOLS.find((t) => t.id === tool);
  if (!def) return;
  if (def.sandboxOnly && !app.world.level.sandbox) return;
  app.tool = tool;
  app.syncHud();
};
app.testBridge = () => {
  if (app.world.sticks.filter((s) => !s.broken && !s.isCart).length === 0) {
    app.flash('Build something first — drag between two joints.');
    return;
  }
  app.world.startTest();
  app.audio.startCreak();
  app.syncHud();
};
app.resultAction = (id) => {
  const res = app.world.result;
  if (id === 'retry') {
    const idx = app.levels.indexOf(app.world.level);
    app.startLevel(idx);
  } else if (id === 'next') {
    const idx = app.levels.indexOf(app.world.level);
    if (idx >= 0 && idx + 1 < app.levels.length) app.startLevel(idx + 1);
    else app.showSelect();
  } else {
    app.showSelect();
  }
  app.audio.click();
};
app.flash = (msg) => {
  app.ui.flash = msg;
  app.ui.flashAt = performance.now();
  const el = document.getElementById('flash');
  if (el) {
    el.textContent = msg;
    el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; }, 2200);
  }
};

app.syncHud = () => {
  const w = app.world;
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set('hud-level', w.level.name);
  set('hud-cost', w.level.budget === Infinity ? `Cost $${w.cost} / ∞` : `Cost $${w.cost} / $${w.level.budget}`);
  set('hud-integrity', `Integrity ${w.integrity()}%`);
  const stars = app.stars[w.level.id] ?? 0;
  set('hud-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars));
  set('btn-mute', app.audio.muted ? '🔇 Sound off' : '🔊 Sound on');
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    const def = TOOLS.find((t) => t.id === btn.dataset.tool);
    const hidden = def.sandboxOnly && !w.level.sandbox;
    btn.style.display = hidden ? 'none' : '';
    btn.classList.toggle('active', app.tool === btn.dataset.tool);
  });
  document.getElementById('btn-test').disabled = w.mode !== 'build';
};

attachInput(app);

// Deterministic screenshot mode: stage the scene synchronously, draw once,
// and never start the rAF loop (wall-clock time would make it non-repeatable).
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  app.shotMode = true;
  const staged = stageShot(app, shot);
  if (staged) {
    app.world = staged;
    app.syncHud();
    render(ctx, app);
    document.title = `SKYBRIDGE — shot ${shot}`;
  }
} else {
  // Live play: fixed-step accumulator, slow-mo scales dt after a big snap.
  let last = performance.now();
  let acc = 0;
  const step = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const scale = app.world.slowmo > 0 ? 0.35 : 1;
    acc += dt * scale;
    const fixed = 1 / 60;
    let n = 0;
    while (acc >= fixed && n < 5) {
      app.world.step(fixed);
      acc -= fixed;
      n++;
    }
    if (app.world.mode === 'test') app.audio.setCreak(app.world.maxStrain);
    if (app.world.mode === 'done' && app.screen === 'play') {
      const res = app.world.result;
      if (res && res.win) {
        app.stars[app.world.level.id] = Math.max(app.stars[app.world.level.id] ?? 0, res.stars);
        saveStars();
        app.audio.chime();
      } else if (res) {
        app.audio.fail();
      }
      app.audio.stopCreak();
      app.screen = 'result';
    }
    app.syncHud();
    render(ctx, app);
    requestAnimationFrame(step);
  };
  app.syncHud();
  requestAnimationFrame(step);
}

// Play-test hook: state, world, cart and level for the driver.
window.__skybridge = {
  get screen() { return app.screen; },
  get world() { return app.world; },
  get level() { return app.world.level; },
  get tool() { return app.tool; },
  get stars() { return app.stars; },
  app,
  startLevel: app.startLevel,
  testBridge: app.testBridge,
  showSelect: app.showSelect,
};
