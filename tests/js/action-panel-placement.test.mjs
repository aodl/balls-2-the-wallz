import assert from 'node:assert/strict';
import test from 'node:test';
import { actionPanelPlacement } from '../../apps/b2z-observer/action-panel-placement.mjs';

const base = {
  bounds: { left: 8, right: 1000, top: 100, bottom: 690 },
  width: 360,
  height: 274,
  header: 54,
  preferred: { x: 400, y: 390 },
  previous: { x: 400, y: 390 },
  lanes: [{ x: 8, y: 120, dock: true }, { x: 8, y: 250 }],
  obstacles: []
};

test('retains a complete panel and translates within the same lane before changing sides', () => {
  let panel = actionPanelPlacement(base);
  assert.deepEqual([panel.x, panel.y, panel.visible], [400, 390, 274]);

  const obstacles = [{ left: 600, right: 960, top: 632.5, bottom: 688 }];
  panel = actionPanelPlacement({ ...base, obstacles });
  assert.deepEqual([panel.x, panel.y, panel.visible], [400, 352, 274]);
  assert.equal(panel.bottom, 626);
});

test('full attached and dock alternatives beat the best constrained prior lane', () => {
  const obstacles = [{ left: 390, right: 1000, top: 358, bottom: 690 }];
  const panel = actionPanelPlacement({ ...base, obstacles });
  assert.deepEqual([panel.x, panel.y, panel.visible], [8, 250, 274]);

  const dockOnly = actionPanelPlacement({ ...base, obstacles, lanes: base.lanes.slice(0, 1) });
  assert.deepEqual([dockOnly.x, dockOnly.y, dockOnly.visible], [8, 120, 274]);
});

test('fallback uses the largest real interval and grows back as space becomes available', () => {
  const obstacles = [{ left: 0, right: 1000, top: 332, bottom: 416 }];
  const constrained = { ...base, bounds: { ...base.bounds, bottom: 585 }, obstacles };
  const panel = actionPanelPlacement(constrained);
  assert.equal(panel.visible, 226);
  assert.equal(panel.bottom, 326);
  const grown = actionPanelPlacement({ ...constrained, bounds: base.bounds, previous: panel, obstacles: [] });
  assert.equal(grown.visible, 274);
});

test('an unreadable wallet reflows into the widest clear side interval', () => {
  const geometry = {
    ...base, bounds: { left: 10, right: 720, top: 40, bottom: 360 },
    previous: null, preferred: { x: 10, y: 40 },
    lanes: [{ x: 10, y: 40 }, { x: 350, y: 40 }],
    obstacles: [{ left: 314.5, right: 424.5, top: 40, bottom: 262 }],
  };
  const ordinary = actionPanelPlacement(geometry);
  assert.equal(ordinary.visible - geometry.header, 38);
  const reflow = { body: 96, minWidth: 224 };
  const side = actionPanelPlacement({ ...geometry, reflow });
  assert.deepEqual([side.x, side.width, side.visible], [10, 298, geometry.height]);
  const clear = { ...geometry, obstacles: [] };
  assert.deepEqual(actionPanelPlacement({ ...clear, reflow }), actionPanelPlacement(clear));
  assert.deepEqual(actionPanelPlacement({ ...geometry, reflow: { ...reflow, minWidth: 300 } }), ordinary);
});
