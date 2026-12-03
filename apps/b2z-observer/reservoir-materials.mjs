import * as T from 'three';
import {reservoirMarbling} from './reservoir-art.mjs';
import {EXCAVATION_DEPTH} from './reservoir-occupancy.mjs';

export const reservoirMaskShader = `
uniform sampler2D reservoirMask;
uniform float reservoirAtlasWidth;
uniform float reservoirWrap;
float reservoirAt(vec2 cell, vec2 size) {
  if (reservoirWrap > .5) cell = mod(cell, size);
  else if (any(lessThan(cell, vec2(0.))) || any(greaterThanEqual(cell, size))) return 0.;
  vec4 packedCells = texture2D(reservoirMask, (vec2(floor(cell.x / 4.), cell.y) + .5) / vec2(reservoirAtlasWidth, size.y));
  return packedCells[int(mod(cell.x, 4.))];
}`;

export function reservoirMaterials(occupancy, atlas, terrain) {
  const {width, height, atlasWidth, torus} = occupancy;
  const {pixels, size} = reservoirMarbling();
  const marbling = new T.DataTexture(pixels, size, size);
  marbling.colorSpace = T.SRGBColorSpace;
  marbling.wrapS = marbling.wrapT = T.RepeatWrapping;
  marbling.magFilter = T.LinearFilter;
  marbling.minFilter = T.LinearMipmapLinearFilter;
  marbling.generateMipmaps = true;
  marbling.repeat.set(Math.max(1, Math.round(width / 7)), Math.max(1, Math.round(height / 7)));
  marbling.needsUpdate = true;
  const worldSize = new T.Vector2(width, height);
  const repeat = marbling.repeat;
  const wall = new T.ShaderMaterial({
    name: 'B2ZReservoirWall', toneMapped: false,
    uniforms: {worldSize: {value: worldSize}, ownership: terrain,
      depth: {value: EXCAVATION_DEPTH}, marbling:{value:marbling}, repeats:{value:repeat}, wrapWorld: {value: torus ? 1 : 0}},
    vertexShader: `
      varying vec3 wallPoint; varying vec2 outward;
      void main() {
        wallPoint = position; outward = -normal.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec2 worldSize,repeats; uniform sampler2D ownership,marbling; uniform float depth, wrapWorld;
      varying vec3 wallPoint; varying vec2 outward;
      void main() {
        vec2 dry = floor(wallPoint.xz + outward * .025);
        dry = wrapWorld > .5 ? mod(dry, worldSize) : clamp(dry, vec2(0.), worldSize - 1.);
        vec3 soil = vec3(.099,.125,.147) + texture2D(ownership, (dry + .5) / worldSize).rgb * .11;
        float level = clamp(-wallPoint.y / depth, 0., 1.);
        float gradient = smoothstep(.01, .57, level);
        float underRim = smoothstep(.015, .070, level) * (1. - smoothstep(.070, .21, level));
        vec3 ink = mix(soil, vec3(.026, .044, .070), gradient * .96);
        ink *= 1. - .31 * underRim;
        // Sample the same material at the inside edge. The static response
        // connects waterline and rim without a reflection or lighting pass.
        vec3 liquidTint = sqrt(texture2D(marbling,(wallPoint.xz-outward*.02)*repeats/worldSize).rgb);
        float rim = 1.-smoothstep(0., max(.038,fwidth(level)),level);
        ink += liquidTint * (.15*gradient+.08*rim);
        ink = mix(ink, vec3(.40,.49,.53),rim*.22);
        ink *= 1. - .047 * abs(outward.y) * gradient;
        gl_FragColor = vec4(ink, 1.);
      }`
  });
  const clock = {value: 0}, tier = {value: 0};
  const liquid = new T.ShaderMaterial({
    name: 'B2ZReservoirLiquid', toneMapped: false,
    uniforms: {worldSize: {value: worldSize}, marbling: {value: marbling}, repeats: {value: marbling.repeat},
      clock, tier, reservoirMask: {value: atlas}, reservoirAtlasWidth: {value: atlasWidth}, reservoirWrap: {value: torus ? 1 : 0}},
    vertexShader: `
      varying vec2 basinUV;
      void main() {
        basinUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D marbling; uniform vec2 worldSize, repeats;
      uniform float clock, tier;
      varying vec2 basinUV;
      ${reservoirMaskShader}
      const float TAU = 6.28318530718;

      // Bilinear neighbourhood coverage pins the flow at exterior walls and
      // stays continuous at an exact join or through the toroidal cut.
      float interior(vec2 pos) {
        vec2 tile = floor(pos - .5), f = fract(pos - .5);
        float a = mix(reservoirAt(tile, worldSize), reservoirAt(tile + vec2(1., 0.), worldSize), f.x);
        float b = mix(reservoirAt(tile + vec2(0., 1.), worldSize), reservoirAt(tile + 1., worldSize), f.x);
        return smoothstep(.52, .98, mix(a, b, f.y));
      }

      void main() {
        vec2 uv = basinUV * repeats;
        vec3 ink;
        if (tier > .5) {
          float inside = interior(basinUV * worldSize);
          vec2 phase = TAU * uv;
          vec2 flow = vec2(sin(phase.y + .6 * cos(phase.x) + clock * .16),
                           cos(phase.x - sin(phase.y) - clock * .13));
          vec2 ribbon = uv + .08 * inside * flow;
          if (tier > 1.5) {
            ribbon += inside * .036 * vec2(sin(phase.x + phase.y - clock * .37), cos(2. * phase.x - phase.y + clock * .29));
          }
          ink = texture2D(marbling, ribbon).rgb * mix(.64,.96,inside);
        } else ink = texture2D(marbling, uv).rgb;
        gl_FragColor = vec4(max(ink, vec3(0.)), 1.);
        #include <colorspace_fragment>
      }`
  });
  // Built-in shader, same authored texture, same geometry and waterline.
  const fallback = new T.MeshBasicMaterial({map: marbling, toneMapped: false});
  return {wall, liquid, fallback, clock, tier, dispose() {
    wall.dispose();
    liquid.dispose();
    fallback.dispose();
    marbling.dispose();
  }};
}
