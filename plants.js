/*
 * The shapes of everything that grows: spruces, leafy trees, birches, palms and bushes, and near
 * the player grass, flowers, ferns, mushrooms and old wood. Leaves, needles and blades of grass are
 * small painted pictures with gaps. They are painted here, so that the game needs no picture files.
 * Trees and bushes have a detailed shape for near the player and a simple one for far away.
 * Where everything grows and which shape is drawn is decided in nature.js.
 */
'use strict';

// ----- Painted pictures with gaps -----

const PICTURE_SIZE = 256;

/** The corner of every picture is white and has no gaps. Trunks and stems use this spot of the
    picture, so that they can be drawn together with the leaves. Leaves keep away from it. */
const SOLID = [2 / PICTURE_SIZE, 2 / PICTURE_SIZE];

/** Leaves, needles and blades use the picture from this height upward, above the solid corner. */
const ABOVE_SOLID = 0.02;

/** Turns pixels into a picture for the graphics card. */
function finishPicture(pixels) {
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      pixels.set([255, 255, 255, 255], (row * PICTURE_SIZE + column) * 4);
    }
  }
  const picture = new THREE.DataTexture(pixels, PICTURE_SIZE, PICTURE_SIZE);
  picture.wrapS = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.needsUpdate = true;
  return picture;
}

/** A picture in shades of grey: paint(x, y) returns the brightness and the cover of a pixel. All
    numbers from 0 to 1, y = 0 is at the bottom. The colors come from the plants. */
function paintPicture(paint) {
  const pixels = new Uint8Array(PICTURE_SIZE * PICTURE_SIZE * 4);
  for (let row = 0; row < PICTURE_SIZE; row += 1) {
    for (let column = 0; column < PICTURE_SIZE; column += 1) {
      const [brightness, cover] = paint((column + 0.5) / PICTURE_SIZE, (row + 0.5) / PICTURE_SIZE);
      const value = Math.round(255 * brightness);
      const alpha = Math.round(255 * clamp(cover, 0, 1));
      pixels.set([value, value, value, alpha], (row * PICTURE_SIZE + column) * 4);
    }
  }
  return finishPicture(pixels);
}

/** Sharpness of the edges: how fast the cover rises from the edge inward, per unit of the
    picture. */
const EDGE = PICTURE_SIZE * 0.7;

/** A twig with many leaves. One half of every leaf is darker, as if it was folded. */
function paintLeaves() {
  const random = createRandom(21);
  const leaves = [];
  const count = 30;
  for (let i = 0; i < count; i += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 0.32 * Math.sqrt(random());
    const turn = angle + 1.6 * (random() - 0.5);
    leaves.push({
      x: 0.5 + distance * Math.cos(angle),
      y: 0.5 + distance * Math.sin(angle),
      cos: Math.cos(turn),
      sin: Math.sin(turn),
      length: 0.16 + 0.06 * random(),
      brightness: 0.6 + 0.4 * (i / count),        // the last ones lie on top and get more light
    });
  }
  return paintPicture((x, y) => {
    let result = [0.7, 0];
    for (const leaf of leaves) {
      const along = ((x - leaf.x) * leaf.cos + (y - leaf.y) * leaf.sin) / leaf.length;
      const across = ((y - leaf.y) * leaf.cos - (x - leaf.x) * leaf.sin) / leaf.length;
      if (along > 0 && along < 1) {
        const width = 0.36 * Math.sin(Math.PI * along ** 0.75);
        const cover = 0.5 + (width - Math.abs(across)) * leaf.length * EDGE;
        if (cover > 0.5) {
          result = [leaf.brightness * (across > 0 ? 1 : 0.84), cover];
        }
      }
    }
    return result;
  });
}

/** Many blades of grass, dark at the bottom. */
function paintGrass() {
  const random = createRandom(31);
  const blades = [];
  for (let i = 0; i < 30; i += 1) {
    blades.push({
      x: 0.1 + 0.8 * random(),
      lean: 0.3 * (random() - 0.5),
      height: 0.45 + 0.5 * random(),
      width: 0.012 + 0.01 * random(),
      brightness: 0.7 + 0.3 * random(),
    });
  }
  return paintPicture((x, y) => {
    let result = [0.75, 0];
    for (const blade of blades) {
      const part = y / blade.height;
      if (part < 1) {
        const distance = Math.abs(x - blade.x - blade.lean * part * part);
        const cover = 0.5 + (blade.width * (1 - part * part) - distance) * EDGE;
        if (cover > 0.5) {
          result = [blade.brightness * (0.7 + 0.3 * part), cover];
        }
      }
    }
    return result;
  });
}

/** A picture that consists of many thin lines: twigs, needles and the leaflets of fronds. */
class LinePicture {
  constructor() {
    this.pixels = new Uint8Array(PICTURE_SIZE * PICTURE_SIZE * 4).fill(150);
    for (let i = 3; i < this.pixels.length; i += 4) {
      this.pixels[i] = 0;                       // transparent
    }
  }

  /** A line from x1, y1 to x2, y2 that gets thinner toward its end. All numbers from 0 to 1. */
  addLine(x1, y1, x2, y2, width, brightness) {
    const size = PICTURE_SIZE;
    const wayX = x2 - x1;
    const wayY = y2 - y1;
    const lengthSquared = wayX * wayX + wayY * wayY;
    const pixelAt = (value) => clamp(Math.floor(value * size), 0, size - 1);
    const firstColumn = pixelAt(Math.min(x1, x2) - width);
    const lastColumn = pixelAt(Math.max(x1, x2) + width);
    const firstRow = pixelAt(Math.min(y1, y2) - width);
    const lastRow = pixelAt(Math.max(y1, y2) + width);
    for (let row = firstRow; row <= lastRow; row += 1) {
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        const x = (column + 0.5) / size - x1;
        const y = (row + 0.5) / size - y1;
        const part = clamp((x * wayX + y * wayY) / lengthSquared, 0, 1);
        const distance = Math.hypot(x - part * wayX, y - part * wayY);
        const cover = 0.5 + (0.5 * width * (1 - 0.6 * part) - distance) * size;
        const pixel = (row * size + column) * 4;
        if (cover > 0.3 && 255 * Math.min(1, cover) >= this.pixels[pixel + 3]) {
          const value = 255 * brightness;
          this.pixels.set([value, value, value, 255 * Math.min(1, cover)], pixel);
        }
      }
    }
  }

  /** A twig with leaflets on both sides that point forward: needles, or the leaflets of a frond. */
  addTwig(random, [x1, y1, x2, y2], leafletLength, leafletWidth, gap) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    const alongX = (x2 - x1) / length;
    const alongY = (y2 - y1) / length;
    this.addLine(x1, y1, x2, y2, 0.011, 0.3);
    for (let way = 0; way < length; way += gap) {
      const part = way / length;
      const x = x1 + alongX * way;
      const y = y1 + alongY * way;
      for (const side of [1, -1]) {
        const reach = leafletLength * (0.75 + 0.5 * random()) * (1 - 0.45 * part);
        const spread = 0.62 + 0.3 * random();
        this.addLine(x, y,
          x + (alongX * 0.75 - side * alongY * spread) * reach,
          y + (alongY * 0.75 + side * alongX * spread) * reach,
          leafletWidth, 0.32 + 0.33 * part + 0.35 * random());
      }
    }
  }

  finish() {
    return finishPicture(this.pixels);
  }
}

/** A spruce branch that grows to the right: side twigs on both sides, short ones at the tip. */
function paintNeedles() {
  const random = createRandom(41);
  const picture = new LinePicture();
  for (let twig = 0; twig < 24; twig += 1) {
    const x = 0.05 + 0.82 * (twig / 23);
    const side = twig % 2 === 0 ? 1 : -1;
    const length = (0.4 * (1 - x) ** 0.6 + 0.07) * (0.8 + 0.35 * random());
    const angle = 0.95 - 0.35 * x + 0.15 * random();
    const endX = Math.min(0.98, x + Math.cos(angle) * length);
    const endY = 0.5 + side * Math.sin(angle) * length;
    picture.addTwig(random, [x, 0.5, endX, endY], 0.052, 0.0085, 0.0085);
  }
  picture.addTwig(random, [0, 0.5, 0.95, 0.5], 0.055, 0.0085, 0.0085);
  return picture.finish();
}

/** Hanging twigs side by side, for spruces far away. The picture fits to itself on both sides. */
function paintSkirt() {
  const random = createRandom(43);
  const picture = new LinePicture();
  for (let line = 0; line < 160; line += 1) {       // dense and dark at the top
    const x = (line + 0.5) / 160;
    picture.addLine(x, 1, x, 0.42 + 0.1 * random(), 0.012, 0.42 + 0.1 * random());
  }
  for (let twig = 0; twig < 15; twig += 1) {
    const x = (twig + 0.5 * random()) / 15;
    const bottom = 0.05 + 0.3 * random();
    const lean = 0.05 * (random() - 0.5);
    for (const shift of [-1, 0, 1]) {   // what drops out on the left comes in on the right
      picture.addTwig(createRandom(twig + 50), [x + shift, 0.95, x + shift + lean, bottom], 0.055,
        0.0085, 0.0085);
    }
  }
  return picture.finish();
}

/** A frond of a fern or a palm that grows to the right: long leaflets on both sides. */
function paintFrond() {
  const random = createRandom(47);
  const picture = new LinePicture();
  picture.addTwig(random, [0.02, 0.5, 0.98, 0.5], 0.46, 0.026, 0.022);
  return picture.finish();
}


// ----- Materials -----

/** The time for the wind, see moveNature() in nature.js. */
const windTime = { value: 0 };

/** Leaves have their light side outside, also when one sees their back. */
const BOTH_SIDES = `
  #include <normal_fragment_begin>
  normal = normalize(vNormal);`;

/** Far away the graphics card uses smaller pictures, in which thin leaves become see-through.
    This makes them cover again. */
const KEEP_LEAVES = `
  #include <map_fragment>
  #ifdef USE_MAP
    vec2 pixels = vec2(textureSize(map, 0));
    vec2 pixelX = dFdx(vMapUv) * pixels;
    vec2 pixelY = dFdy(vMapUv) * pixels;
    float smaller = 0.5 * log2(max(1.0, max(dot(pixelX, pixelX), dot(pixelY, pixelY))));
    diffuseColor.a *= 1.0 + 0.3 * smaller;
  #endif`;

/** Material for plants. picture: leaves, needles or blades with gaps, or null. sway: how far the
    wind moves a point, per unit of its height. */
function makePlantMaterial(picture, sway) {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, map: picture, alphaTest: picture === null ? 0 : 0.5,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float windTime;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 spot = instanceMatrix[3].xz;
          float push = sin(windTime * 1.3 + spot.x * 0.21 + spot.y * 0.13 + position.y * 0.5)
            + 0.5 * sin(windTime * 3.1 + spot.x + position.x * 2.0);
          transformed.xz += push * max(position.y, 0.0) * ${sway.toFixed(4)};
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', KEEP_LEAVES)
      .replace('#include <normal_fragment_begin>', BOTH_SIDES);
  };
  material.customProgramCacheKey = () => `plant ${picture === null} ${sway}`;
  return material;
}

const LEAF_PICTURE = paintLeaves();
const FROND_PICTURE = paintFrond();
const LEAF_MATERIAL = makePlantMaterial(LEAF_PICTURE, 0.01);
const NEEDLE_MATERIAL = makePlantMaterial(paintNeedles(), 0.006);
const SKIRT_MATERIAL = makePlantMaterial(paintSkirt(), 0.004);
const PALM_MATERIAL = makePlantMaterial(FROND_PICTURE, 0.012);
const FERN_MATERIAL = makePlantMaterial(FROND_PICTURE, 0.06);
const GRASS_MATERIAL = makePlantMaterial(paintGrass(), 0.12);
const FLOWER_MATERIAL = makePlantMaterial(null, 0.1);
const CACTUS_MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true });


// ----- Helpers for shapes -----

const UP = [0, 1, 0];
const stickTurn = new THREE.Quaternion();
const stickAngles = new THREE.Euler();

/** Bark with stripes from the bottom to the top: every corner of the trunk a little lighter or
    darker. */
function barkColor(color) {
  const base = new THREE.Color(color);
  return (x, y, z) => {
    const side = Math.round((Math.atan2(z, x) + Math.PI) * 3);
    return base.clone().multiplyScalar(0.75 + 0.4 * hash(side, Math.round(y * 9), 3));
  };
}

/** A round stick from one point to another, for trunks, branches and stems. */
function addStick(surface, from, to, radius, color, sides = 5, endRadius = radius) {
  const way = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const length = way.length();
  stickTurn.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
  stickAngles.setFromQuaternion(stickTurn);
  const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
  const shape = new THREE.CylinderGeometry(endRadius, radius, length, sides, 1, true);
  surface.addShape(shape, color, SOLID, middle, [1, 1, 1], stickAngles.toArray());
}

/** Pictures of leafy twigs in some balls [x, y, z, radius]: the crown of a tree or a bush. Most
    lie near the surface of the balls, some deeper inside. Twigs below and inside are darker.
    size: half the width of a picture. */
function addTwigs(surface, balls, count, size, darkColor, lightColor, seed) {
  const random = createRandom(seed);
  const dark = new THREE.Color(darkColor);
  const light = new THREE.Color(lightColor);
  let lowest = Infinity;
  let highest = -Infinity;
  for (const [, y, , radius] of balls) {
    lowest = Math.min(lowest, y - radius);
    highest = Math.max(highest, y + radius);
  }
  const outward = new THREE.Vector3();
  const along = new THREE.Vector3();
  const across = new THREE.Vector3();
  for (let twig = 0; twig < count; twig += 1) {
    const [x0, y0, z0, radius] = balls[twig % balls.length];
    outward.set(random() - 0.5, random() - 0.4, random() - 0.5).normalize();
    const depth = 0.55 + 0.45 * Math.sqrt(random());        // 1 at the surface
    const x = x0 + outward.x * radius * depth;
    const y = y0 + outward.y * radius * depth;
    const z = z0 + outward.z * radius * depth;
    // The picture stands across the direction outward, but not exactly
    along.set(random() - 0.5, random() - 0.5, random() - 0.5).cross(outward).normalize();
    across.copy(along).cross(outward);
    along.addScaledVector(outward, 0.9 * (random() - 0.5)).normalize();
    const height = (y - lowest) / (highest - lowest);
    const brightness = (0.25 + 0.75 * height) * (0.7 + 0.3 * random()) * (0.4 + 0.6 * depth);
    const color = dark.clone().lerp(light, brightness);
    const normal = [outward.x, outward.y + 0.4, outward.z];
    const corner = (a, b) => surface.addPoint(
      [x + (along.x * a + across.x * b) * size, y + (along.y * a + across.y * b) * size,
        z + (along.z * a + across.z * b) * size],
      normal, color, [0.51 + a * 0.49, 0.51 + b * 0.49]);
    surface.addSquare(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
  }
}

/** A frond that rises from the middle and bends down: a band of squares with the frond picture.
    direction: angle around the plant. length and width in meters. rise and droop shape the bow. */
function addFrond(surface, start, direction, length, width, rise, droop, colors, segments) {
  const [dark, light] = colors.map((color) => new THREE.Color(color));
  const outX = Math.cos(direction);
  const outZ = Math.sin(direction);
  let previous = null;
  for (let step = 0; step <= segments; step += 1) {
    const along = step / segments;
    const out = along * length;
    const up = rise * along * length - droop * along * along * length;
    const color = dark.clone().lerp(light, 0.3 + 0.7 * along);
    const pair = [-1, 1].map((edge) => {
      const sideways = edge * width * 0.5;
      // The leaflets hang down a little on both sides, like a roof
      const place = [start[0] + outX * out - outZ * sideways,
        start[1] + up - Math.abs(sideways) * 0.35,
        start[2] + outZ * out + outX * sideways];
      return surface.addPoint(place, [outX * 0.3, 1, outZ * 0.3], color,
        [ABOVE_SOLID + along * (1 - ABOVE_SOLID), 0.51 + edge * 0.49]);
    });
    if (previous !== null) {
      surface.addSquare(previous[0], pair[0], pair[1], previous[1]);
    }
    previous = pair;
  }
}


// ----- Trees -----

const SNOW_WHITE = new THREE.Color('#f4f8ff');

/** A spruce of height 1: every branch is a picture of a twig with needles that hangs down in a
    bow. Inside is a dark cone, so that one cannot look through the tree. snow: 0 to 1, how much
    snow lies on the branches. */
function buildSpruce(snow = 0) {
  const LEVELS = 12;
  const random = createRandom(6);
  const surface = new Surface();
  const dark = new THREE.Color('#1f4d2b');
  const light = new THREE.Color('#7fb85c');
  surface.addShape(new THREE.CylinderGeometry(0.4, 1, 1, 6, 1, true), barkColor('#5b4636'), SOLID,
    [0, 0.46, 0], [0.02, 0.95, 0.02]);
  surface.addShape(new THREE.ConeGeometry(1, 1, 8, 1, true), '#356638', SOLID, [0, 0.52, 0],
    [0.075, 0.8, 0.075]);
  const outward = new THREE.Vector3();
  const sideways = new THREE.Vector3();
  for (let level = 0; level < LEVELS; level += 1) {
    const part = level / (LEVELS - 1);            // 0 at the bottom, 1 at the top
    const length = 0.21 * (1 - part) ** 0.8 + 0.04;
    const branches = 8 - Math.floor(part * 3.5);
    for (let branch = 0; branch < branches; branch += 1) {
      const angle = ((branch + 0.7 * random() + 0.5 * (level % 2)) / branches) * Math.PI * 2;
      const tilt = (branch % 2 === 0 ? 1 : -1) * (0.35 + 0.45 * random());
      const reach = length * (0.85 + 0.3 * random());
      const width = 0.7 * reach;
      const rise = lerp(-0.12, 0.75, part ** 2) + 0.1 * random();
      const bottom = 0.1 + 0.83 * part + 0.025 * random();
      const shade = random();
      outward.set(Math.cos(angle), 0, Math.sin(angle));
      sideways.set(-outward.z, 0, outward.x);
      // Three pairs of points from the trunk to the tip of the branch
      const rows = [0, 0.55, 1].map((along) => {
        const bow = (rise * along - 0.45 * (1 - part) * along * along) * reach;
        const color = dark.clone().lerp(light, along * (0.45 + 0.55 * shade));
        color.lerp(SNOW_WHITE, snow * (0.3 + 0.55 * along));
        return [-1, 1].map((edge) => surface.addPoint(
          [outward.x * along * reach + sideways.x * edge * width * Math.cos(tilt),
            bottom + bow + edge * width * Math.sin(tilt),
            outward.z * along * reach + sideways.z * edge * width * Math.cos(tilt)],
          [outward.x * 0.65, 0.75, outward.z * 0.65], color,
          [ABOVE_SOLID + along * (1 - ABOVE_SOLID), 0.51 + edge * 0.49]));
      });
      for (const row of [0, 1]) {
        surface.addSquare(rows[row][0], rows[row + 1][0], rows[row + 1][1], rows[row][1]);
      }
    }
  }
  return surface.finish();
}

/** A spruce of height 1 for far away: skirts of hanging twigs, one above the other. */
function buildFarSpruce(snow = 0) {
  const SKIRTS = 5;
  const SIDES = 6;
  const random = createRandom(5);
  const surface = new Surface();
  const tips = new THREE.Color('#6aa64f').lerp(SNOW_WHITE, snow * 0.75);
  const inner = new THREE.Color('#23492b');
  surface.addShape(new THREE.CylinderGeometry(0.4, 1, 1, 3, 1, true), '#5b4534', SOLID,
    [0, 0.11, 0], [0.025, 0.26, 0.025]);
  for (let skirt = 0; skirt < SKIRTS; skirt += 1) {
    const part = skirt / SKIRTS;
    const bottom = 0.05 + 0.83 * part ** 0.9;
    const radius = 0.22 * (1 - part) ** 0.85 + 0.02;
    const top = Math.min(1, bottom + 0.33);
    const shift = random();
    const turn = 0.5 * (skirt % 2);
    for (let side = 0; side < SIDES; side += 1) {
      // Every side is a triangle of its own, so that the picture runs around the tree
      const corner = (number) => {
        const angle = ((number % SIDES) / SIDES + turn) * Math.PI * 2;
        return surface.addPoint([Math.cos(angle) * radius, bottom, Math.sin(angle) * radius],
          [Math.cos(angle) * 0.8, 0.6, Math.sin(angle) * 0.8], tips,
          [shift + number * 0.5, ABOVE_SOLID]);
      };
      const middle = ((side + 0.5) / SIDES + turn) * Math.PI * 2;
      const apex = surface.addPoint([0, top, 0],
        [Math.cos(middle) * 0.5, 0.8, Math.sin(middle) * 0.5], inner,
        [shift + (side + 0.5) * 0.5, 1]);
      surface.addTriangle(apex, corner(side + 1), corner(side));
    }
  }
  return surface.finish();
}

/** A leafy tree of height 1: a trunk with branches and a round crown of leafy twigs. Near the
    player it has many small twigs, far away a few large ones. */
function buildLeafTree(isNear) {
  const surface = new Surface();
  const bark = barkColor('#5e4b3c');
  surface.addShape(new THREE.CylinderGeometry(0.6, 1, 1, isNear ? 7 : 4, 1, true), bark, SOLID,
    [0, 0.3, 0], [0.035, 0.6, 0.035]);
  const crown = [
    [0, 0.68, 0, 0.21], [0.16, 0.6, 0.04, 0.16], [-0.14, 0.62, 0.08, 0.16],
    [-0.03, 0.6, -0.15, 0.16], [0.04, 0.83, 0.02, 0.15], [0.09, 0.5, -0.1, 0.13],
    [-0.1, 0.5, -0.05, 0.13],
  ];
  if (isNear) {
    for (const [x, y, z] of crown.slice(1, 5)) {
      addStick(surface, [0, 0.42, 0], [x * 0.8, y, z * 0.8], 0.016, bark, 4, 0.006);
    }
  }
  surface.addShape(new THREE.IcosahedronGeometry(1, isNear ? 1 : 0), '#3d6a2e', SOLID,
    [0, 0.65, 0], [0.15, 0.13, 0.15]);
  addTwigs(surface, crown, isNear ? 130 : 24, isNear ? 0.085 : 0.16, '#2c6326', '#a3d65e', 11);
  return surface.finish();
}

/** A birch of height 1: a slim white trunk with black marks and a light green crown. */
function buildBirch(isNear) {
  const surface = new Surface();
  const white = new THREE.Color('#f1eee4');
  const mark = new THREE.Color('#33302c');
  const trunk = new THREE.CylinderGeometry(0.65, 1, 1, isNear ? 6 : 4, isNear ? 10 : 1, true);
  const barkColor = (x, y, z) => {
    if (!isNear || y < 0.03) {
      return white;
    }
    const band = Math.round(y * 50);
    const side = Math.round((Math.atan2(z, x) + Math.PI) * 2);
    return hash(band, side, 7) < 0.3 ? mark : white;
  };
  surface.addShape(trunk, barkColor, SOLID, [0, 0.4, 0], [0.022, 0.8, 0.022]);
  const crown = [
    [0, 0.72, 0, 0.16], [0.1, 0.6, 0.04, 0.14], [-0.09, 0.58, 0.06, 0.14],
    [0, 0.55, -0.1, 0.14], [0.02, 0.87, 0, 0.11], [0.07, 0.45, 0.04, 0.11],
    [-0.06, 0.44, -0.05, 0.11],
  ];
  addTwigs(surface, crown, isNear ? 125 : 24, isNear ? 0.065 : 0.12, '#4a7a2a', '#cfe683', 13);
  return surface.finish();
}

/** A palm, in meters: a bent trunk of rings, hanging fronds and coconuts. */
function buildPalm(isNear) {
  const surface = new Surface();
  const path = new THREE.CatmullRomCurve3([[0, 0, 0], [0.3, 2.4, 0], [1.0, 4.9, 0],
    [2.0, 7.0, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const rings = isNear ? 12 : 4;
  const light = new THREE.Color('#b08458');
  const dark = new THREE.Color('#7d5634');
  for (let ring = 0; ring < rings; ring += 1) {
    // Every ring is a short cone, a little wider at its top, like the scales of a palm
    const from = path.getPoint(ring / rings).toArray();
    const to = path.getPoint((ring + 1) / rings).toArray();
    const radius = lerp(0.3, 0.17, ring / rings);
    addStick(surface, from, to, radius * 0.85, ring % 2 === 0 ? light : dark, isNear ? 7 : 4,
      radius);
  }
  const top = path.getPoint(1).toArray();
  const fronds = isNear ? 9 : 6;
  for (let frond = 0; frond < fronds; frond += 1) {
    const direction = (frond / fronds) * Math.PI * 2 + 0.3;
    addFrond(surface, top, direction, 3.6, 1.7, 0.55, 1.25, ['#2f7a2a', '#8fd055'],
      isNear ? 5 : 2);
  }
  if (isNear) {
    for (const [x, z] of [[0.25, 0.1], [-0.1, 0.25], [0, -0.25]]) {
      surface.addShape(new THREE.IcosahedronGeometry(0.2, 1), '#6b4423', SOLID,
        [top[0] + x, top[1] - 0.3, top[2] + z]);
    }
  }
  return surface.finish();
}

/** A bush, in meters: a dark ball inside and leafy twigs around it. */
function buildBush(isNear) {
  const surface = new Surface();
  surface.addShape(new THREE.IcosahedronGeometry(1, isNear ? 1 : 0), '#3a6a2c', SOLID,
    [0, 0.5, 0], [0.62, 0.42, 0.62]);
  const balls = [
    [0, 0.9, 0, 0.75], [0.7, 0.55, 0.25, 0.55], [-0.6, 0.6, 0.5, 0.55], [-0.5, 0.5, -0.6, 0.6],
    [0.4, 0.5, -0.7, 0.55], [0.25, 0.45, 0.75, 0.5], [0, 0.35, 0, 1.0],
  ];
  addTwigs(surface, balls, isNear ? 100 : 20, isNear ? 0.42 : 0.75, '#2b6226', '#a8d862', 17);
  return surface.finish();
}


/** A trunk that grows straight up, with long leaves of a big crown at its top: a tree of the
    jungle, of height 1. Thin roots like boards hold it at the bottom, lianas hang from the crown.
    Near the player it has many small twigs, far away a few large ones. */
function buildJungleTree(isNear) {
  const surface = new Surface();
  const bark = barkColor('#7a6a55');
  surface.addShape(new THREE.CylinderGeometry(0.6, 1, 1, isNear ? 8 : 4, 1, true), bark, SOLID,
    [0, 0.37, 0], [0.022, 0.74, 0.022]);
  if (isNear) {
    // Board roots: narrow wedges from the trunk down to the ground
    const root = new THREE.Color('#76644f');
    for (let number = 0; number < 5; number += 1) {
      const angle = (number / 5) * Math.PI * 2 + 0.4;
      const outX = Math.cos(angle);
      const outZ = Math.sin(angle);
      const sideX = -outZ * 0.006;
      const sideZ = outX * 0.006;
      const top = surface.addPoint([outX * 0.012, 0.06, outZ * 0.012], [outX, 0.5, outZ], root,
        SOLID);
      const foot = [outX * 0.07, -0.005, outZ * 0.07];
      const left = surface.addPoint([foot[0] + sideX, foot[1], foot[2] + sideZ],
        [outX + sideX * 100, 0.3, outZ + sideZ * 100], root, SOLID);
      const right = surface.addPoint([foot[0] - sideX, foot[1], foot[2] - sideZ],
        [outX - sideX * 100, 0.3, outZ - sideZ * 100], root, SOLID);
      const inner = surface.addPoint([outX * 0.012, -0.005, outZ * 0.012], [outX, 0, outZ],
        root, SOLID);
      surface.addTriangle(top, left, right);
      surface.addTriangle(top, inner, left);
      surface.addTriangle(top, right, inner);
    }
    // Branches that carry the crown
    for (let branch = 0; branch < 5; branch += 1) {
      const angle = (branch / 5) * Math.PI * 2 + 1.1;
      addStick(surface, [0, 0.66, 0], [Math.cos(angle) * 0.2, 0.8, Math.sin(angle) * 0.2],
        0.012, bark, 4, 0.006);
    }
    // Lianas: thin dark green ropes from the crown down
    const liana = new THREE.Color('#3f5f26');
    for (const [x, z, bottom] of [[0.16, 0.05, 0.25], [-0.12, 0.13, 0.4], [0.02, -0.18, 0.15]]) {
      addStick(surface, [x, 0.78, z], [x * 0.8, (0.78 + bottom) / 2, z * 0.8 + 0.01], 0.004,
        liana, 3);
      addStick(surface, [x * 0.8, (0.78 + bottom) / 2, z * 0.8 + 0.01], [x * 0.7, bottom, z * 0.7],
        0.004, liana, 3);
    }
  }
  // A wide, flat crown: many leafy twigs in flat balls around the top
  const crown = [
    [0, 0.82, 0, 0.13], [0.15, 0.79, 0.06, 0.11], [-0.14, 0.8, 0.08, 0.11],
    [-0.05, 0.79, -0.16, 0.11], [0.1, 0.78, -0.12, 0.1], [0.02, 0.88, 0.02, 0.09],
  ];
  surface.addShape(new THREE.IcosahedronGeometry(1, isNear ? 1 : 0), '#2f5a22', SOLID,
    [0, 0.8, 0], [0.2, 0.06, 0.2]);
  addTwigs(surface, crown, isNear ? 150 : 26, isNear ? 0.07 : 0.13, '#1f5a1c', '#8fca4e', 19);
  return surface.finish();
}

/** A ribbed column of a cactus from y = 0 to height, with a round top. */
function addCactusColumn(surface, place, radius, height, color, ribs = 10) {
  const shape = new THREE.CylinderGeometry(radius, radius * 1.05, height, ribs * 2, 4, true);
  const points = shape.attributes.position;
  for (let i = 0; i < points.count; i += 1) {
    const x = points.getX(i);
    const z = points.getZ(i);
    const around = Math.atan2(z, x);
    const rib = 1 + 0.1 * Math.cos(around * ribs);           // the ribs stand out
    points.setXYZ(i, x * rib, points.getY(i), z * rib);
  }
  shape.computeVertexNormals();
  const green = new THREE.Color(color);
  const ribColor = (x, y, z) => green.clone().multiplyScalar(
    0.85 + 0.25 * Math.cos(Math.atan2(z - place[2], x - place[0]) * ribs));
  surface.addShape(shape, ribColor, SOLID, [place[0], place[1] + height / 2, place[2]]);
  const top = new THREE.SphereGeometry(radius * 1.05, ribs * 2, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  surface.addShape(top, ribColor, SOLID, [place[0], place[1] + height, place[2]], [1, 0.8, 1]);
}

/** A tall cactus with arms (saguaro), of height 1. Far away it is made of a few corners. */
function buildCactus(isNear) {
  const surface = new Surface();
  const green = '#5e8c3c';
  if (!isNear) {
    addStick(surface, [0, -0.02, 0], [0, 0.95, 0], 0.075, green, 5, 0.06);
    for (const [angle, low, out, up] of [[0.3, 0.38, 0.15, 0.24], [3.5, 0.5, 0.13, 0.2]]) {
      const x = Math.cos(angle) * out;
      const z = Math.sin(angle) * out;
      addStick(surface, [0, low, 0], [x, low + 0.04, z], 0.05, green, 4);
      addStick(surface, [x, low + 0.04, z], [x, low + 0.04 + up, z], 0.05, green, 4, 0.04);
    }
    return surface.finish();
  }
  const ribs = 10;
  addCactusColumn(surface, [0, -0.02, 0], 0.075, 0.9, green, ribs);
  // Arms: out to the side, then up
  for (const [angle, low, out, up] of [[0.3, 0.38, 0.15, 0.24], [3.5, 0.5, 0.13, 0.2]]) {
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    addStick(surface, [x * 0.04, low, z * 0.04], [x * out, low + 0.04, z * out], 0.05,
      green, 8);
    surface.addShape(new THREE.SphereGeometry(0.05, 8, 6), green, SOLID,
      [x * out, low + 0.04, z * out]);
    addCactusColumn(surface, [x * out, low + 0.04, z * out], 0.05, up, green, ribs);
  }
  // White flowers on the top
  for (let k = 0; k < 3; k += 1) {
    const angle = k * 2.1;
    surface.addShape(new THREE.IcosahedronGeometry(0.018, 0), '#fff4e0', SOLID,
      [Math.cos(angle) * 0.04, 0.95, Math.sin(angle) * 0.04]);
  }
  return surface.finish();
}

/** Small cacti, in meters: a round barrel cactus and a prickly pear with flat pads. */
function buildSmallCacti() {
  const surface = new Surface();
  addCactusColumn(surface, [0, -0.05, 0], 0.22, 0.25, '#4f8a3a', 12);
  surface.addShape(new THREE.IcosahedronGeometry(0.04, 0), '#ff6f8f', SOLID, [0, 0.42, 0]);
  const pads = [[0.55, 0.25, 0, 0, 0.2], [0.68, 0.55, 0.05, 0.5, 0.16], [0.42, 0.52, -0.06, -0.4,
    0.15], [0.6, 0.8, 0, 0.1, 0.12]];
  for (const [x, y, z, tilt, size] of pads) {
    surface.addShape(new THREE.SphereGeometry(1, 10, 6), '#6c9a3e', SOLID, [x, y, z],
      [size * 0.9, size * 1.2, size * 0.25], [0, 0.3, tilt]);
  }
  return surface.finish();
}

/** A big leaf on a stem that rises and bends down: a band of squares, wide in the middle, with
    a light line along its middle. */
function addBigLeaf(surface, direction, length, width, rise, droop, colors) {
  const [dark, light] = colors.map((color) => new THREE.Color(color));
  const outX = Math.cos(direction);
  const outZ = Math.sin(direction);
  const stemLength = 0.35 * length;
  const stemTop = [outX * stemLength * 0.3, stemLength, outZ * stemLength * 0.3];
  addStick(surface, [0, 0, 0], stemTop, 0.015, dark, 4, 0.01);
  let previous = null;
  const segments = 6;
  for (let step = 0; step <= segments; step += 1) {
    const along = step / segments;
    const out = along * length;
    const up = rise * along * length - droop * along * along * length;
    const half = width * 0.5 * Math.sin(Math.PI * Math.pow(along, 0.8)) + 0.005;
    const color = dark.clone().lerp(light, 0.35 + 0.5 * along);
    const middle = color.clone().lerp(new THREE.Color('#d8f0a0'), 0.45);
    const row = [-1, 0, 1].map((edge) => surface.addPoint(
      [stemTop[0] + outX * out - outZ * edge * half,
        stemTop[1] + up - Math.abs(edge) * half * 0.25,
        stemTop[2] + outZ * out + outX * edge * half],
      [outX * 0.2, 1, outZ * 0.2], edge === 0 ? middle : color, SOLID));
    if (previous !== null) {
      surface.addSquare(previous[0], row[0], row[1], previous[1]);
      surface.addSquare(previous[1], row[1], row[2], previous[2]);
    }
    previous = row;
  }
}

/** A plant of the jungle with big leaves, in meters, like a young banana. */
function buildBigLeaves() {
  const random = createRandom(73);
  const surface = new Surface();
  for (let leaf = 0; leaf < 6; leaf += 1) {
    const direction = (leaf / 6) * Math.PI * 2 + random() * 0.6;
    addBigLeaf(surface, direction, 1.1 + 0.5 * random(), 0.5 + 0.15 * random(), 0.7, 0.9,
      ['#2f6b25', '#7cc14a']);
  }
  return surface.finish();
}


// ----- Small plants near the player -----

/** Three pictures of grass blades that cross each other, in meters. White: the color comes from
    the ground, see nature.js. */
function buildGrassTuft() {
  const surface = new Surface();
  const white = new THREE.Color('#ffffff');
  for (let card = 0; card < 3; card += 1) {
    const angle = (card / 3) * Math.PI + 0.3;
    const corner = (x, y) => surface.addPoint(
      [Math.cos(angle) * (x - 0.5) * 0.7, y * 0.5, Math.sin(angle) * (x - 0.5) * 0.7], UP, white,
      [0.02 + x * 0.96, ABOVE_SOLID + y * (1 - ABOVE_SOLID)]);
    surface.addSquare(corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1));
  }
  return surface.finish();
}

/** A stem from the ground with two small leaves. */
function addStem(surface, x, z, height, lean) {
  const green = new THREE.Color('#4f8f30');
  const top = [x + lean, height, z];
  for (const angle of [0, Math.PI / 2]) {
    const dx = Math.cos(angle) * 0.012;
    const dz = Math.sin(angle) * 0.012;
    const a = surface.addPoint([x - dx, 0, z - dz], UP, green, SOLID);
    const b = surface.addPoint([x + dx, 0, z + dz], UP, green, SOLID);
    const c = surface.addPoint(top, UP, green, SOLID);
    surface.addTriangle(a, b, c);
  }
  for (const side of [-1, 1]) {
    const a = surface.addPoint([x, 0.02, z], UP, green, SOLID);
    const b = surface.addPoint([x + side * 0.09, 0.1, z + 0.03], UP, green, SOLID);
    const c = surface.addPoint([x + side * 0.03, 0.14, z - 0.02], UP, green, SOLID);
    surface.addTriangle(a, b, c);
  }
  return top;
}

/** A blossom as a ring of petals around a middle, facing up. petals: their number. cup: how much
    they rise toward their tips. */
function addBlossom(surface, [x, y, z], petals, length, width, cup, petalColor, middleColor) {
  const petal = new THREE.Color(petalColor);
  const middle = new THREE.Color(middleColor);
  for (let k = 0; k < petals; k += 1) {
    const angle = (k / petals) * Math.PI * 2;
    const point = (turn, distance, rise, color) => surface.addPoint(
      [x + Math.cos(angle + turn) * distance, y + rise, z + Math.sin(angle + turn) * distance],
      UP, color, SOLID);
    const base = point(0, length * 0.15, 0, petal);
    const left = point(-width, length * 0.6, cup * 0.6, petal);
    const tip = point(0, length, cup, petal);
    const right = point(width, length * 0.6, cup * 0.6, petal);
    surface.addSquare(base, left, tip, right);
  }
  // The middle: a small fan of triangles, a little higher
  const center = surface.addPoint([x, y + 0.012, z], UP, middle, SOLID);
  const ring = [];
  for (let k = 0; k < 6; k += 1) {
    const angle = (k / 6) * Math.PI * 2;
    ring.push(surface.addPoint([x + Math.cos(angle) * length * 0.22, y + 0.006,
      z + Math.sin(angle) * length * 0.22], UP, middle, SOLID));
  }
  for (let k = 0; k < 6; k += 1) {
    surface.addTriangle(center, ring[(k + 1) % 6], ring[k]);
  }
}

/** A blue bellflower: a bent stem with three hanging bells. */
function addBellflower(surface, x, z, height) {
  const top = addStem(surface, x, z, height, 0.04);
  const blue = new THREE.Color('#6f7fe8');
  for (let k = 0; k < 3; k += 1) {
    const y = top[1] - k * 0.07;
    const bellX = top[0] + (k % 2 === 0 ? 0.03 : -0.02);
    // A bell: an open cone with its point up
    const tip = surface.addPoint([bellX, y, z], UP, blue, SOLID);
    const rim = [];
    for (let side = 0; side < 5; side += 1) {
      const angle = (side / 5) * Math.PI * 2;
      rim.push(surface.addPoint([bellX + Math.cos(angle) * 0.035, y - 0.06,
        z + Math.sin(angle) * 0.035], UP, blue, SOLID));
    }
    for (let side = 0; side < 5; side += 1) {
      surface.addTriangle(tip, rim[side], rim[(side + 1) % 5]);
    }
  }
}

/** A clump of meadow flowers, in meters: daisies, dandelions and pink clover. */
function buildMeadowFlowers() {
  const random = createRandom(61);
  const surface = new Surface();
  for (let k = 0; k < 9; k += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 0.6 * Math.sqrt(random());
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const height = 0.18 + 0.2 * random();
    const top = addStem(surface, x, z, height, 0.04 * (random() - 0.5));
    if (k % 3 === 0) {
      addBlossom(surface, top, 12, 0.09, 0.12, 0.01, '#ffe03a', '#ffb61e');       // dandelion
    } else if (k % 3 === 1) {
      addBlossom(surface, top, 10, 0.08, 0.13, 0.012, '#ffffff', '#ffd23a');      // daisy
    } else {
      addBlossom(surface, top, 7, 0.045, 0.35, 0.05, '#f08ac8', '#d9579f');       // clover
    }
  }
  return surface.finish();
}

/** A clump of bright wild flowers, in meters: red poppies, blue cornflowers and bellflowers. */
function buildWildFlowers() {
  const random = createRandom(67);
  const surface = new Surface();
  for (let k = 0; k < 8; k += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 0.6 * Math.sqrt(random());
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const height = 0.3 + 0.25 * random();
    if (k % 3 === 2) {
      addBellflower(surface, x, z, height);
      continue;
    }
    const top = addStem(surface, x, z, height, 0.05 * (random() - 0.5));
    if (k % 3 === 0) {
      addBlossom(surface, top, 4, 0.12, 0.5, 0.06, '#e8262d', '#2a1a1a');         // poppy
    } else {
      addBlossom(surface, top, 8, 0.08, 0.22, 0.02, '#4f7ff0', '#2c3f9a');        // cornflower
    }
  }
  return surface.finish();
}

/** A fern, in meters: fronds that rise from the middle and bend outward. */
function buildFern() {
  const random = createRandom(71);
  const surface = new Surface();
  for (let frond = 0; frond < 7; frond += 1) {
    const direction = (frond / 7) * Math.PI * 2 + random() * 0.5;
    addFrond(surface, [0, 0.03, 0], direction, 0.85 + 0.3 * random(), 0.42, 1.1, 1.0,
      ['#2a6a2a', '#86c95a'], 3);
  }
  return surface.finish();
}

/** Toadstools, in meters: red caps with white dots on white stems. Cute and poisonous. */
function buildMushrooms() {
  const shapes = new Shapes();
  for (const [x, z, size] of [[0, 0, 1], [0.16, 0.07, 0.7], [-0.09, 0.13, 0.55]]) {
    const stemHeight = 0.16 * size;
    shapes.cylinder(0.03 * size, 0.04 * size, stemHeight, '#f4efe2', [x, stemHeight / 2, z],
      [0, 0, 0], 7);
    const cap = new THREE.SphereGeometry(0.09 * size, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    shapes.add(cap, '#e2262b', [x, stemHeight * 0.92, z], [0, 0, 0], [1, 0.75, 1]);
    for (let dot = 0; dot < 5; dot += 1) {
      const angle = (dot / 5) * Math.PI * 2 + size;
      const out = dot === 0 ? 0 : 0.055 * size;
      const rise = dot === 0 ? 0.068 * size : 0.047 * size;
      shapes.add(new THREE.IcosahedronGeometry(0.014 * size, 0), '#ffffff',
        [x + Math.cos(angle) * out, stemHeight * 0.92 + rise, z + Math.sin(angle) * out],
        [0, 0, 0], [1, 0.5, 1]);
    }
  }
  return shapes.finish();
}

/** An old tree stump with rings on top and roots, in meters. */
function buildStump() {
  const shapes = new Shapes();
  shapes.cylinder(0.3, 0.36, 0.5, '#6e4a2e', [0, 0.25, 0], [0, 0, 0], 9);
  shapes.cylinder(0.27, 0.27, 0.02, '#d7b27a', [0, 0.505, 0], [0, 0, 0], 9);
  shapes.cylinder(0.14, 0.14, 0.022, '#b98b54', [0, 0.51, 0], [0, 0, 0], 9);
  for (let root = 0; root < 4; root += 1) {
    const angle = (root / 4) * Math.PI * 2 + 0.4;
    shapes.cone(0.09, 0.5, '#6e4a2e', [Math.cos(angle) * 0.38, 0.05, Math.sin(angle) * 0.38],
      [Math.sin(angle) * 1.3, 0, -Math.cos(angle) * 1.3], 5);
  }
  shapes.add(new THREE.IcosahedronGeometry(0.12, 1), '#5e8f34', [0.18, 0.42, 0.18], [0, 0, 0],
    [1, 0.4, 1]);                                                         // a little moss
  return shapes.finish();
}

/** A fallen tree trunk with moss on top, 3 meters long. */
function buildLog() {
  const shapes = new Shapes();
  shapes.cylinder(0.26, 0.3, 3, '#6a4a30', [0, 0.26, 0], [0, 0, Math.PI / 2], 9);
  for (const side of [-1, 1]) {
    shapes.cylinder(0.24, 0.24, 0.02, '#c9a36d', [side * 1.505, 0.26, 0], [0, 0, Math.PI / 2], 9);
  }
  shapes.add(new THREE.SphereGeometry(1, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), '#5f9636',
    [0.2, 0.44, 0], [0, 0, 0], [1.1, 0.12, 0.2]);
  shapes.add(new THREE.IcosahedronGeometry(0.07, 0), '#e2262b', [-0.9, 0.5, 0.08], [0, 0, 0],
    [1, 0.6, 1]);                                                         // a small toadstool
  return shapes.finish();
}
