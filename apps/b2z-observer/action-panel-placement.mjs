// The workspace uses a few fixed-width lanes. Split each lane at the
// obstacles it crosses, then compare the usable vertical intervals.
const gap = 6;

function spaces({ left, right, top, bottom }, x, width, obstacles) {
  if (x < left || x + width > right) return [];
  const blockers = obstacles.filter(r => r.right > r.left && r.bottom > r.top &&
    x + width > r.left - gap && x < r.right + gap)
    .sort((a, b) => a.top - b.top);
  const intervals = [];
  for (const r of blockers) {
    const end = Math.min(bottom, Math.floor(r.top - gap));
    if (top < end) intervals.push([top, end]);
    top = Math.max(top, Math.ceil(r.bottom + gap));
    if (top >= bottom) break;
  }
  if (top < bottom) intervals.push([top, bottom]);
  return intervals;
}

export function actionPanelPlacement({ bounds, width, height, header, preferred, previous, lanes, obstacles }) {
  const candidates = [];
  function offer(lane, move) {
    const x = Math.round(lane.x);
    for (const [top, bottom] of spaces(bounds, x, width, obstacles)) {
      const visible = Math.min(height, bottom - top);
      if (visible < header) continue;
      const y = Math.max(top, Math.min(Math.round(lane.y), bottom - visible));
      const target = move === 0 ? previous : preferred;
      const distance = Math.hypot(x - target.x, y - target.y);
      candidates.push({ x, y, bottom, visible, move, distance });
    }
  }
  if (previous) offer(previous, 0);
  for (const lane of lanes) offer(lane, lane.dock ? 2 : 1);
  const full = candidates.filter(c => c.visible === height);
  if (full.length) return full.sort((a, b) => a.move - b.move || a.distance - b.distance)[0];
  return candidates.sort((a, b) => b.visible - a.visible || a.move - b.move || a.distance - b.distance)[0];
}
