// Split each proposed workspace lane at the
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

export function actionPanelPlacement({ bounds, width, height, header, preferred, previous, lanes, obstacles, reflow }) {
  const candidates = [];
  function offer(lane, move, paneWidth = width) {
    const x = Math.round(lane.x);
    for (const [top, bottom] of spaces(bounds, x, paneWidth, obstacles)) {
      const visible = Math.min(height, bottom - top);
      if (visible < header) continue;
      const y = Math.max(top, Math.min(Math.round(lane.y), bottom - visible));
      const target = move === 0 ? previous : preferred;
      const distance = Math.hypot(x - target.x, y - target.y);
      candidates.push({ x, y, width: paneWidth, bottom, visible, move, distance });
    }
  }
  if (previous) offer(previous, 0);
  for (const lane of lanes) offer(lane, lane.dock ? 2 : 1);
  // A docked wallet can reflow alongside an obstruction when all ordinary
  // lanes leave too little space for a payment row. Only obstacle boundaries
  // change the usable intervals, so no pixel search or camera move is needed.
  if (reflow && !candidates.some(c => c.visible >= Math.min(height, header + reflow.body))) {
    for (const r of obstacles.filter(r => r.right > r.left && r.bottom > r.top)) {
      const leftWidth = Math.floor(r.left - gap - bounds.left);
      const rightWidth = Math.floor(bounds.right - r.right - gap);
      if (leftWidth >= reflow.minWidth && leftWidth < width)
        offer({ x: bounds.left, y: preferred.y }, 2, leftWidth);
      if (rightWidth >= reflow.minWidth && rightWidth < width)
        offer({ x: bounds.right - rightWidth, y: preferred.y }, 2, rightWidth);
    }
  }
  return candidates.sort((a, b) => b.visible - a.visible || b.width - a.width || a.move - b.move || a.distance - b.distance)[0];
}
