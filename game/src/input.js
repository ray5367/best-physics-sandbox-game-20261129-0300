// SKYBRIDGE — input.js
// Mouse (drag-to-build with snap), keyboard shortcuts, toolbar clicks and
// a basic touch fallback. Converts screen pixels to canvas coordinates and
// hands build/test actions to the app object; it never simulates physics.

import { PHYSICS } from './config.js';
import { levelCardRects, resultButtonRects } from './render.js';

function canvasPos(canvas, ev) {
  const r = canvas.getBoundingClientRect();
  const x = ((ev.clientX - r.left) / r.width) * 1280;
  const y = ((ev.clientY - r.top) / r.height) * 720;
  return { x, y };
}

function snapPoint(world, x, y) {
  // Snap to an existing joint first, else to the grid.
  let best = null, bestD = PHYSICS.snapDistance;
  for (let i = 0; i < world.points.length; i++) {
    const p = world.points[i];
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = { x: p.x, y: p.y }; }
  }
  if (best) return best;
  return {
    x: Math.round(x / PHYSICS.grid) * PHYSICS.grid,
    y: Math.round(y / PHYSICS.grid) * PHYSICS.grid,
  };
}

export function attachInput(app) {
  const canvas = app.canvas;
  const ui = app.ui;

  canvas.addEventListener('mousedown', (ev) => {
    app.audio.resume();
    const p = canvasPos(canvas, ev);
    if (ev.button === 2) { ui.drag = null; return; } // right-click cancels
    if (app.screen === 'title') { app.showSelect(); return; }
    if (app.screen === 'select') {
      const rects = levelCardRects();
      const i = rects.findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
      if (i >= 0) {
        const locked = i > 0 && !(app.stars[app.levels[i - 1].id] > 0);
        if (!locked) { app.startLevel(i); app.audio.click(); }
      }
      return;
    }
    if (app.screen === 'result') {
      const res = app.world.result;
      const btns = resultButtonRects(res.win);
      const b = btns.find((bb) => p.x >= bb.x && p.x <= bb.x + bb.w && p.y >= bb.y && p.y <= bb.y + bb.h);
      if (b) app.resultAction(b.id);
      return;
    }
    if (app.screen !== 'play') return;
    if (app.world.mode !== 'build') return;
    const tool = app.tool;
    if (tool === 'erase') { if (app.world.eraseAt(p.x, p.y)) app.audio.click(); return; }
    if (tool === 'ball') { app.world.wreckingBall(p.x, p.y); app.audio.thud(); return; }
    if (tool === 'bomb') { app.world.spawnBomb(p.x, p.y); app.audio.snap(); return; }
    const start = snapPoint(app.world, p.x, p.y);
    ui.drag = { start, current: { ...start } };
  });

  canvas.addEventListener('mousemove', (ev) => {
    const p = canvasPos(canvas, ev);
    ui.hover = p;
    if (ui.drag) ui.drag.current = snapPoint(app.world, p.x, p.y);
  });

  canvas.addEventListener('mouseup', (ev) => {
    if (!ui.drag) return;
    const drag = ui.drag;
    ui.drag = null;
    if (app.screen !== 'play' || app.world.mode !== 'build') return;
    const a = drag.start, b = snapPoint(app.world, ev ? canvasPos(canvas, ev).x : drag.current.x, ev ? canvasPos(canvas, ev).y : drag.current.y);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 12) return; // a click, not a drag
    const res = app.world.addPart(app.tool, a.x, a.y, b.x, b.y);
    if (res.ok) app.audio.click();
    else app.flash(res.why);
  });

  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  // Basic touch: one finger drags like the mouse.
  canvas.addEventListener('touchstart', (ev) => {
    ev.preventDefault();
    const t = ev.touches[0];
    canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: t.clientX, clientY: t.clientY, button: 0 }));
  }, { passive: false });
  canvas.addEventListener('touchmove', (ev) => {
    ev.preventDefault();
    const t = ev.touches[0];
    canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: t.clientX, clientY: t.clientY }));
  }, { passive: false });
  canvas.addEventListener('touchend', (ev) => {
    ev.preventDefault();
    const t = ev.changedTouches[0];
    canvas.dispatchEvent(new MouseEvent('mouseup', { clientX: t.clientX, clientY: t.clientY }));
  }, { passive: false });

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    const k = ev.key.toLowerCase();
    if (k === 'm') { app.audio.toggleMute(); app.syncHud(); return; }
    if (k === 'escape') {
      ui.drag = null;
      if (app.screen === 'play') app.showSelect();
      else if (app.screen === 'select') app.showTitle();
      return;
    }
    if (app.screen === 'title' && (k === 'enter' || k === ' ')) { app.showSelect(); return; }
    if (app.screen !== 'play') return;
    if (k === ' ') {
      ev.preventDefault();
      if (app.world.mode === 'build') app.testBridge();
      return;
    }
    if (k === 'r') { app.world.backToBuild(); app.screen = 'play'; app.syncHud(); return; }
    const toolKeys = { 1: 'wood', 2: 'steel', 3: 'cable', 4: 'deck', 5: 'erase', 6: 'ball', 7: 'bomb' };
    if (toolKeys[ev.key]) { app.setTool(toolKeys[ev.key]); return; }
  });

  // Toolbar buttons (DOM, below the canvas).
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.audio.resume();
      app.setTool(btn.dataset.tool);
    });
  });
  document.getElementById('btn-test').addEventListener('click', () => {
    app.audio.resume();
    if (app.screen === 'play' && app.world.mode === 'build') app.testBridge();
  });
  document.getElementById('btn-menu').addEventListener('click', () => app.showSelect());
  document.getElementById('btn-mute').addEventListener('click', () => {
    app.audio.toggleMute(); app.syncHud();
  });
}
