// An original, authored colour ramp and periodic fold field, baked into a
// mipmapped texture once on demand. Nothing is sampled from the concept art.
const INKS = [
  [0, 12, 12, 39],
  [.18, 22, 20, 67],
  [.28, 22, 39, 108],
  [.35, 14, 62, 142],
  [.38, 38, 186, 219],
  [.425, 19, 47, 120],
  [.52, 29, 24, 91],
  [.63, 50, 25, 111],
  [.675, 146, 58, 164],
  [.70, 180, 77, 154],
  [.75, 58, 32, 91],
  [.86, 44, 30, 75],
  [.91, 109, 56, 72],
  [.945, 195, 116, 77],
  [.975, 87, 48, 75],
  [1, 44, 31, 79]
];
const TAU = 2 * Math.PI;
let marbling;

export function reservoirMarbling() {
  if (marbling) return marbling;
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  for (let z = 0; z < size; z++) {
    const v = TAU * (z + .5) / size;
    for (let x = 0; x < size; x++) {
      const u = TAU * (x + .5) / size;
      const fold = u + .74 * Math.sin(v + .53 * Math.sin(u - v)) + .33 * Math.cos(2 * v - u);
      const swirl = v + .65 * Math.sin(u + .42 * Math.cos(2 * v)) + .39 * Math.cos(u + 2 * v);
      const strata = .51 * Math.sin(2 * fold + 1.63 * Math.sin(swirl)) + .29 * Math.cos(2 * swirl - fold) + .20 * Math.sin(fold + swirl);
      const tone = Math.max(0, Math.min(1, .52 + .68 * strata));
      const t = Math.min(INKS.length - 2, INKS.findIndex((row, i) => i + 1 < INKS.length && tone <= INKS[i + 1][0]));
      const low = INKS[t], high = INKS[t + 1];
      const blend = (tone - low[0]) / (high[0] - low[0]);
      const vein = Math.pow(.5 + .5 * Math.cos(TAU * (tone * 3.8 + .09 * Math.sin(swirl))), 28);
      const gloss = vein * (.065 + .095 * (.5 + .5 * Math.sin(fold - swirl)));
      const offset = (z * size + x) * 4;
      for (let c = 0; c < 3; c++) {
        const pigment = low[c + 1] + blend * (high[c + 1] - low[c + 1]);
        pixels[offset + c] = Math.round(pigment + (255 - pigment) * gloss);
      }
      pixels[offset + 3] = 255;
    }
  }
  marbling = {pixels, size};
  return marbling;
}
