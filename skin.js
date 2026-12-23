/*
 * The surfaces of the figures and things: one material for all of them. Every point of a shape
 * knows how its surface feels: scales, hair, cloth or rough skin, how fine this pattern is and
 * how much it shines. The patterns come from one small picture that is laid on the shapes from
 * three sides, so it needs no unfolding, and it sticks to the skin when a figure moves.
 */
'use strict';

const PATTERN_SIZE = 256;

/** How surfaces feel. pattern: how strong scales, hair, cloth and rough skin are. repeats: how
    often the pattern repeats per meter. gloss: how much it shines, from 0 to 1. */
const FEELS = {
  smooth: { pattern: [0, 0, 0, 0], repeats: 1, gloss: 0.12 },
  wet: { pattern: [0, 0, 0, 0], repeats: 1, gloss: 1 },
  horn: { pattern: [0, 0.25, 0, 0.2], repeats: 4, gloss: 0.5 },
  skin: { pattern: [0, 0, 0, 0.35], repeats: 5, gloss: 0.14 },
  scales: { pattern: [0.85, 0, 0, 0.25], repeats: 1.5, gloss: 0.22 },
  coat: { pattern: [0, 0.8, 0, 0.3], repeats: 3, gloss: 0.1 },
  hair: { pattern: [0, 1, 0, 0], repeats: 4, gloss: 0.35 },
  cloth: { pattern: [0, 0, 1, 0.25], repeats: 5, gloss: 0.03 },
  leather: { pattern: [0, 0, 0, 0.8], repeats: 5, gloss: 0.25 },
  wood: { pattern: [0, 0.9, 0, 0.4], repeats: 1, gloss: 0.05 },
  metal: { pattern: [0, 0, 0, 0.08], repeats: 4, gloss: 0.9 },
  slime: { pattern: [0, 0, 0, 0.5], repeats: 1.6, gloss: 0.8 },
};


// ----- The picture with the patterns -----

/** Scales: round plates of different sizes with grooves between them. x, y from 0 to 1. */
function scaleHeight(x, y) {
  const across = 16;
  const column = Math.floor(x * across);
  const row = Math.floor(y * across);
  let nearest = 9;
  let second = 9;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const cellX = (column + dx + across) % across;
      const cellY = (row + dy + across) % across;
      const middleX = column + dx + 0.5 + 0.62 * (hash(cellX, cellY, 71) - 0.5);
      const middleY = row + dy + 0.5 + 0.62 * (hash(cellX, cellY, 72) - 0.5);
      const distance = Math.hypot(x * across - middleX, y * across - middleY);
      if (distance < nearest) {
        second = nearest;
        nearest = distance;
      } else if (distance < second) {
        second = distance;
      }
    }
  }
  return smoothstep(0, 0.32, second - nearest) * (1 - 0.35 * nearest);
}

/** Hair and wood: long fine lines along y. */
function hairHeight(x, y) {
  const wavy = x + 0.012 * Math.sin(y * Math.PI * 2);
  return 0.55 * loopNoise(wavy * 64, y * 4, 64, 4, 81)
    + 0.45 * loopNoise(wavy * 24, y * 2, 24, 2, 82);
}

/** Knitted cloth: rows of small slanted loops. */
function clothHeight(x, y) {
  const column = x * 16;
  const side = Math.abs((column % 1) - 0.5) * 2;              // 0 in the middle, 1 at the edge
  const along = (y * 16 + side * 0.55) % 1;
  return smoothstep(0, 0.35, along) * smoothstep(1, 0.65, along) * (1 - 0.55 * side ** 4);
}

/** Rough skin: soft bumps of several sizes. */
function roughHeight(x, y) {
  return 0.45 * loopNoise(x * 12, y * 12, 12, 12, 91)
    + 0.35 * loopNoise(x * 28, y * 28, 28, 28, 92) + 0.2 * loopNoise(x * 60, y * 60, 60, 60, 93);
}

/** The four patterns in the red, green, blue and see-through part of one picture. */
function paintPatterns() {
  const pixels = new Uint8Array(PATTERN_SIZE * PATTERN_SIZE * 4);
  let i = 0;
  for (let row = 0; row < PATTERN_SIZE; row += 1) {
    const y = (row + 0.5) / PATTERN_SIZE;
    for (let column = 0; column < PATTERN_SIZE; column += 1) {
      const x = (column + 0.5) / PATTERN_SIZE;
      pixels[i] = 255 * scaleHeight(x, y);
      pixels[i + 1] = 255 * hairHeight(x, y);
      pixels[i + 2] = 255 * clothHeight(x, y);
      pixels[i + 3] = 255 * roughHeight(x, y);
      i += 4;
    }
  }
  const picture = new THREE.DataTexture(pixels, PATTERN_SIZE, PATTERN_SIZE);
  picture.wrapS = THREE.RepeatWrapping;
  picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  return picture;
}

const PATTERNS = paintPatterns();


// ----- The material -----

/** Reads the pattern at a spot from three sides, more from the side that the surface faces. */
const READ_PATTERN = `
  uniform sampler2D patterns;
  varying vec4 vPattern;
  varying vec2 vFeel;
  varying vec3 vSpot;
  varying vec3 vFacing;
  float patternHeight() {
    vec3 share = pow(abs(normalize(vFacing)), vec3(4.0));
    share /= share.x + share.y + share.z;
    vec4 heights = texture2D(patterns, vSpot.zy) * share.x
      + texture2D(patterns, vSpot.xz) * share.y + texture2D(patterns, vSpot.xy) * share.z;
    return dot(heights - 0.5, vPattern);
  }`;

/** The bumps of the pattern tilt the surface, the grooves are a little darker. Far away, where a
    bump is smaller than a few pixels, the pattern fades, or it would flicker. */
const USE_PATTERN = `
  #include <normal_fragment_maps>
  float pixel = length(vec2(length(dFdx(vSpot)), length(dFdy(vSpot))));
  float bump = patternHeight() * (1.0 - smoothstep(0.006, 0.03, pixel));
  vec3 alongX = dFdx(vViewPosition);
  vec3 alongY = dFdy(vViewPosition);
  vec3 sideX = cross(alongY, normal);
  vec3 sideY = cross(normal, alongX);
  float area = dot(alongX, sideX) * faceDirection;
  vec3 slope = sign(area) * (dFdx(bump) * sideX + dFdy(bump) * sideY) * 0.011 / vFeel.x;
  normal = normalize(abs(area) * normal + slope);
  diffuseColor.rgb *= 1.0 + 0.45 * bump;`;

/** Light from the side makes the edge of a figure a little brighter, as on soft skin or fur. So
    dark figures stand out from a dark background. */
const EDGE_LIGHT = `
  #include <lights_fragment_end>
  float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  reflectedLight.indirectDiffuse += irradiance * edge * edge * edge
    * (0.16 * diffuseColor.rgb + 0.035);`;

/** Adds the patterns, the gloss and the light at the edges to a material of Three.js. */
function addFeel(shader) {
  shader.uniforms.patterns = { value: PATTERNS };
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', `attribute vec4 pattern;
      attribute vec2 feel;
      varying vec4 vPattern;
      varying vec2 vFeel;
      varying vec3 vSpot;
      varying vec3 vFacing;
      void main() {
        vPattern = pattern;
        vFeel = feel;
        vSpot = position * feel.x;
        vFacing = normal;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${READ_PATTERN}\nvoid main() {`)
    .replace('#include <specularmap_fragment>', 'float specularStrength = vFeel.y;')
    .replace('#include <normal_fragment_maps>', USE_PATTERN)
    .replace('#include <lights_phong_fragment>', `#include <lights_phong_fragment>
      material.specularShininess = mix(8.0, 120.0, vFeel.y);`)
    .replace('#include <lights_fragment_end>', EDGE_LIGHT);
}

/** The material of all figures and of things made with Shapes. */
const FIGURE_MATERIAL = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#8a8a8a' });
FIGURE_MATERIAL.onBeforeCompile = addFeel;

/** For things that shine by themselves: fire, crystals, eyes in the dark. */
const GLOW_MATERIAL = new THREE.MeshBasicMaterial({ vertexColors: true });

/** Writes how a surface feels into the attributes of a shape, the same for all its points. */
function setFeel(shape, feel) {
  const { pattern, repeats, gloss } = typeof feel === 'string' ? FEELS[feel] : feel;
  const { count } = shape.attributes.position;
  const patterns = new Uint8Array(count * 4);
  const feels = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < 4; k += 1) {
      patterns[i * 4 + k] = pattern[k] * 255;
    }
    feels[i * 2] = repeats;
    feels[i * 2 + 1] = gloss;
  }
  shape.setAttribute('pattern', new THREE.BufferAttribute(patterns, 4, true));
  shape.setAttribute('feel', new THREE.BufferAttribute(feels, 2));
  return shape;
}


// ----- Fur and fire: many thin layers above the skin -----

/** The picture of the hairs, seen from above: a round dot for every hair, in its middle as
    bright as the hair is long. */
function paintHairs() {
  const size = 128;
  const across = 24;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const x = ((column + 0.5) / size) * across;
      const y = ((row + 0.5) / size) * across;
      let height = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const cellX = Math.floor(x) + dx;
          const cellY = Math.floor(y) + dy;
          const at = (seed) => hash((cellX + across) % across, (cellY + across) % across, seed);
          const away = Math.hypot(x - cellX - at(61), y - cellY - at(62));
          height = Math.max(height, (0.55 + 0.45 * at(63)) * (1 - (away / 0.72) ** 2));
        }
      }
      const i = (row * size + column) * 4;
      pixels[i] = 255 * height;
      pixels[i + 1] = 255 * height;
      pixels[i + 2] = 255 * height;
      pixels[i + 3] = 255;
    }
  }
  const picture = new THREE.DataTexture(pixels, size, size);
  picture.wrapS = THREE.RepeatWrapping;
  picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.needsUpdate = true;
  return picture;
}

/** For every point, root says where its hair grows out of the skin, and as the fourth number how
    high above the skin it is: 0 at the skin, 1 at the tips. */
const ROOT_TO_FRAGMENT = [['void main() {', `attribute vec4 root;
  attribute vec2 feel;
  varying vec4 vRoot;
  varying vec3 vFacing;
  void main() {
    vRoot = vec4(root.xyz * feel.x, root.w);
    vFacing = normal;`]];

function replaceAll(code, pairs) {
  let result = code;
  for (const [from, to] of pairs) {
    result = result.replace(from, to);
  }
  return result;
}

const HAIRS = paintHairs();

/** Fur: every layer shows only the hairs that are longer than the layer is high. Deep in the fur
    it is dark, the tips are light. */
const FUR_MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true });
FUR_MATERIAL.onBeforeCompile = (shader) => {
  shader.uniforms.hairs = { value: HAIRS };
  shader.vertexShader = replaceAll(shader.vertexShader, ROOT_TO_FRAGMENT);
  shader.fragmentShader = replaceAll(shader.fragmentShader, [
    ['void main() {', `uniform sampler2D hairs;
      varying vec4 vRoot;
      varying vec3 vFacing;
      void main() {
        vec3 side = abs(vFacing);
        vec2 spot = side.x > side.y && side.x > side.z ? vRoot.zy
          : side.y > side.z ? vRoot.xz : vRoot.xy;
        float pixel = length(vec2(length(dFdx(vRoot.xyz)), length(dFdy(vRoot.xyz))));
        float hair = textureLod(hairs, spot, log2(max(1.0, pixel * 90.0))).r;
        if (hair < vRoot.w) {
          discard;
        }`],
    ['#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= mix(0.5, 1.18, vRoot.w) * (0.85 + 0.3 * hair);`],
    ['#include <lights_fragment_end>', `#include <lights_fragment_end>
      float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      reflectedLight.indirectDiffuse += irradiance * edge * edge * diffuseColor.rgb * 0.3;`],
  ]);
};

/** The time for the fire, see drawFrame() in game.js. */
const fireTime = { value: 0 };

/** Moving noise in space from 0 to 1, for the fire. */
const FIRE_NOISE = `
  float fireHash(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  }
  float fireNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 up = vec2(0.0, 1.0);
    return mix(mix(mix(fireHash(i), fireHash(i + up.yxx), f.x),
      mix(fireHash(i + up.xyx), fireHash(i + up.yyx), f.x), f.y),
      mix(mix(fireHash(i + up.xxy), fireHash(i + up.yxy), f.x),
      mix(fireHash(i + up.xyy), fireHash(i + up.yyy), f.x), f.y), f.z);
  }`;

/** Fire: layers with moving holes. The noise rises, so flames lick upward and tear off. The
    lowest layer has no holes. The color of a point says how hot the fire is there: from 0, dark
    red, to 1, bright yellow. */
const FIRE_MATERIAL = new THREE.MeshBasicMaterial({ vertexColors: true });
FIRE_MATERIAL.onBeforeCompile = (shader) => {
  shader.uniforms.fireTime = fireTime;
  shader.vertexShader = replaceAll(shader.vertexShader, [
    ...ROOT_TO_FRAGMENT,
    ['void main() {', 'uniform float fireTime;\nvoid main() {'],
    ['#include <begin_vertex>', `#include <begin_vertex>
      // The higher above the skin, the more a flame sways
      transformed.x += root.w * 0.05 * sin(fireTime * 9.0 + root.y * 9.0 + root.z * 5.0);
      transformed.y += root.w * 0.05 * sin(fireTime * 11.0 + root.x * 12.0 + root.z * 7.0);`],
  ]);
  shader.fragmentShader = replaceAll(shader.fragmentShader, [
    ['void main() {', `uniform float fireTime;
      varying vec4 vRoot;
      varying vec3 vFacing;
      ${FIRE_NOISE}
      void main() {
        vec3 rising = vec3(vRoot.x, vRoot.y * 0.6 - fireTime * 2.4, vRoot.z);
        float flame = 0.65 * fireNoise(rising) + 0.35 * fireNoise(rising * 2.1 + 7.0);
        if (flame < 0.18 + vRoot.w * 0.62 && vRoot.w > 0.0) {
          discard;
        }`],
    ['#include <color_fragment>', `
      float heat = vColor.r + (flame - 0.5) * 0.9 - vRoot.w * 0.35;
      vec3 fire = mix(vec3(0.55, 0.02, 0.01), vec3(1.0, 0.12, 0.01), smoothstep(-0.1, 0.25, heat));
      fire = mix(fire, vec3(1.0, 0.42, 0.02), smoothstep(0.25, 0.6, heat));
      fire = mix(fire, vec3(1.0, 0.82, 0.22), smoothstep(0.6, 1.05, heat));
      diffuseColor.rgb = fire;`],
  ]);
};
