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

/** Bark has its spot in the picture below zero, there are no leaves and no gaps. Far away the
    graphics card uses smaller pictures, in which thin leaves become see-through: this makes them
    cover again. */
const LEAVES_OR_BARK = `
  float isBark = step(plantSpot.y, -0.5);
  #ifdef USE_MAP
    vec2 pixels = vec2(textureSize(map, 0));
    vec2 pixelX = dFdx(vMapUv) * pixels;
    vec2 pixelY = dFdy(vMapUv) * pixels;
    float smaller = 0.5 * log2(max(1.0, max(dot(pixelX, pixelX), dot(pixelY, pixelY))));
    vec4 leaves = texture2D(map, vMapUv);
    leaves.a *= 1.0 + 0.3 * smaller;
    diffuseColor *= mix(leaves, vec4(1.0), isBark);
  #endif`;

/** The furrows of the bark are darker, and the light shows them. */
const SHOW_BARK = `
  #include <normal_fragment_maps>
  float bark = dot(texture2D(barkPicture, plantSpot), barkKind);
  diffuseColor.rgb *= mix(1.0, 0.45 + 0.75 * bark, isBark);
  float bump = bark * isBark * 0.035;
  vec3 alongX = dFdx(vViewPosition);
  vec3 alongY = dFdy(vViewPosition);
  vec3 sideX = cross(alongY, normal);
  vec3 sideY = cross(normal, alongX);
  float area = dot(alongX, sideX);
  normal = normalize(abs(area) * normal
    + sign(area) * (dFdx(bump) * sideX + dFdy(bump) * sideY));`;

/** Material for plants. picture: leaves, needles or blades with gaps, or null. sway: how far the
    wind moves a point, per unit of its height. bark: the kind of bark, see BARK_KINDS. isSmall:
    small plants near the ground stand in the shadows of the trees. */
function makePlantMaterial(picture, sway, bark = 'furrows', isSmall = false) {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, map: picture, alphaTest: picture === null ? 0 : 0.5,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime;
    shader.uniforms.barkPicture = { value: BARK_PICTURE };
    shader.uniforms.barkKind = { value: new THREE.Vector4(...BARK_KINDS[bark]) };
    shader.uniforms.shadePicture = shade.picture;
    shader.uniforms.shadePlace = shade.place;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `uniform float windTime;
        varying vec2 plantSpot;
        void main() {
          plantSpot = uv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 spot = instanceMatrix[3].xz;
          float push = sin(windTime * 1.3 + spot.x * 0.21 + spot.y * 0.13 + position.y * 0.5)
            + 0.5 * sin(windTime * 3.1 + spot.x + position.x * 2.0);
          transformed.xz += push * max(position.y, 0.0) * ${sway.toFixed(4)};
          ${isSmall ? 'vColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.48, 0.6), shadeAt(spot));' : ''}
        #endif`);
    if (isSmall) {
      shader.vertexShader = shader.vertexShader.replace('void main() {',
        `${SHADE_SHADER}\nvoid main() {`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform sampler2D barkPicture;
        uniform vec4 barkKind;
        varying vec2 plantSpot;
        void main() {`)
      .replace('#include <map_fragment>', LEAVES_OR_BARK)
      .replace('#include <normal_fragment_begin>', BOTH_SIDES)
      .replace('#include <normal_fragment_maps>', SHOW_BARK);
  };
  material.customProgramCacheKey = () => `plant ${picture === null} ${sway} ${isSmall}`;
  return material;
}

const LEAF_PICTURE = paintLeaves();
const FROND_PICTURE = paintFrond();
const LEAF_MATERIAL = makePlantMaterial(LEAF_PICTURE, 0.01);
const BIRCH_MATERIAL = makePlantMaterial(LEAF_PICTURE, 0.01, 'birch');
const JUNGLE_MATERIAL = makePlantMaterial(LEAF_PICTURE, 0.01, 'smooth');
const NEEDLE_MATERIAL = makePlantMaterial(paintNeedles(), 0.006);
const SKIRT_MATERIAL = makePlantMaterial(paintSkirt(), 0.004);
const PALM_MATERIAL = makePlantMaterial(FROND_PICTURE, 0.012, 'palm');
const FERN_MATERIAL = makePlantMaterial(FROND_PICTURE, 0.06, 'furrows', true);
const GRASS_MATERIAL = makePlantMaterial(paintGrass(), 0.12, 'furrows', true);
const FLOWER_MATERIAL = makePlantMaterial(null, 0.1, 'palm', true);
const WOOD_MATERIAL = makePlantMaterial(null, 0, 'furrows', true);
const CACTUS_MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true,
  side: THREE.DoubleSide });


// ----- Helpers for shapes -----

const UP = [0, 1, 0];
const stickTurn = new THREE.Quaternion();
const stickAngles = new THREE.Euler();

/** The rings of a tube through some places [x, y, z, radius]: their middle and radius, the way
    along the tube, two directions across it, how fast it gets wider, and how far along the tube
    they are, from 0 to 1. */
function ringsAlong(path) {
  const places = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const last = path.length - 1;
  const whole = places[last].clone().sub(places[0]).normalize();
  // A direction that is never along the tube
  const aside = Math.abs(whole.y) > 0.6 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  return places.map((middle, number) => {
    const before = Math.max(0, number - 1);
    const after = Math.min(last, number + 1);
    const way = places[after].clone().sub(places[before]);
    const widening = (path[after][3] - path[before][3]) / way.length();
    way.normalize();
    const across = way.clone().cross(aside).normalize();
    return { middle, radius: path[number][3], way, across, forward: across.clone().cross(way),
      widening, along: number / last };
  });
}

/** A trunk, a branch or a root: a tube with bark through some places [x, y, z, radius]. sides: how
    many corners it has around it. repeats: how often the picture of the bark fits around it.
    roots: at its foot it spreads into so many roots. color: a color, or a function of the normal
    and the place along the tube, from 0 to 1. */
function addTrunk(surface, path, sides, color, repeats = 2, roots = 0) {
  const plain = typeof color === 'function' ? null : new THREE.Color(color);
  const normal = new THREE.Vector3();
  const place = new THREE.Vector3();
  let bark = -1;                          // where in the picture of the bark, downward
  let previous = null;
  ringsAlong(path).forEach(({ middle, radius, way, across, forward, widening, along }, number) => {
    if (number > 0) {
      const length = middle.distanceTo(new THREE.Vector3(...path[number - 1]));
      bark -= (repeats * length) / (2 * Math.PI * Math.max(radius, path[number - 1][3]));
    }
    const spread = roots > 0 ? Math.max(0, 0.45 - 0.22 * number) : 0;
    const ring = [];
    for (let side = 0; side <= sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      normal.copy(across).multiplyScalar(Math.cos(angle)).addScaledVector(forward, Math.sin(angle));
      place.copy(middle).addScaledVector(normal, radius * (1 + spread * Math.cos(angle * roots)));
      normal.addScaledVector(way, -widening).normalize();
      ring.push(surface.addPoint(place.toArray(), normal.toArray(), plain ?? color(normal, along),
        [(side / sides) * repeats, bark]));
    }
    if (previous !== null) {
      for (let side = 0; side < sides; side += 1) {
        surface.addSquare(previous[side], previous[side + 1], ring[side + 1], ring[side]);
      }
    }
    previous = ring;
  });
}

/** The cut end of a trunk: light wood with rings, one for every few years. */
function addCutWood(surface, [x, y, z], radius, sides, facing) {
  const out = new THREE.Vector3(...facing);
  const across = new THREE.Vector3(out.y, out.z, out.x).cross(out).normalize();
  const forward = across.clone().cross(out);
  const dark = new THREE.Color('#a9793f');
  const light = new THREE.Color('#e0bd84');
  let previous = null;
  for (const [part, isDark] of [[0.12, true], [0.3, false], [0.42, true], [0.62, false],
    [0.74, true], [0.95, false], [1, true]]) {
    const ring = [];
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const wide = radius * part * (1 + 0.05 * Math.sin(angle * 3 + part * 4));
      ring.push(surface.addPoint([
        x + (across.x * Math.cos(angle) + forward.x * Math.sin(angle)) * wide,
        y + (across.y * Math.cos(angle) + forward.y * Math.sin(angle)) * wide,
        z + (across.z * Math.cos(angle) + forward.z * Math.sin(angle)) * wide,
      ], facing, isDark ? dark : light, SOLID));
    }
    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides;
      if (previous === null) {
        surface.addTriangle(ring[0], ring[side], ring[next]);
      } else {
        surface.addSquare(previous[side], ring[side], ring[next], previous[next]);
      }
    }
    previous = ring;
  }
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
    direction: angle around the plant. length and width in meters. rise and droop shape the bow.
    isFolded: its leaflets hang down on both sides like a roof. */
function addFrond(surface, start, direction, length, width, rise, droop, colors, segments,
  isFolded = false) {
  const [dark, light] = colors.map((color) => new THREE.Color(color));
  const outX = Math.cos(direction);
  const outZ = Math.sin(direction);
  const edges = isFolded ? [-1, 0, 1] : [-1, 1];
  let previous = null;
  for (let step = 0; step <= segments; step += 1) {
    const along = step / segments;
    const out = along * length;
    const up = rise * along * length - droop * along * along * length;
    const color = dark.clone().lerp(light, 0.3 + 0.7 * along);
    const row = edges.map((edge) => {
      const sideways = edge * width * (isFolded ? 0.42 : 0.5);
      const place = [start[0] + outX * out - outZ * sideways,
        start[1] + up - Math.abs(sideways) * (isFolded ? 0.75 : 0.35),
        start[2] + outZ * out + outX * sideways];
      const aside = isFolded ? edge * 0.7 : 0;
      return surface.addPoint(place, [outX * 0.3 - outZ * aside, 1, outZ * 0.3 + outX * aside],
        color, [ABOVE_SOLID + along * (1 - ABOVE_SOLID), 0.51 + edge * 0.49]);
    });
    if (previous !== null) {
      for (let k = 0; k < edges.length - 1; k += 1) {
        surface.addSquare(previous[k], row[k], row[k + 1], previous[k + 1]);
      }
    }
    previous = row;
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
  addTrunk(surface, [[0, -0.03, 0, 0.034], [0, 0.012, 0, 0.022], [0, 0.07, 0, 0.018],
    [0, 0.4, 0, 0.012], [0, 0.95, 0, 0.003]], 8, '#8a6c55', 2, 5);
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

/** A spruce of height 1 for far away: skirts of hanging twigs, one above the other. skirts,
    sides: how many, fewer for the distance. */
function buildFarSpruce(snow = 0, skirts = 5, sides = 6) {
  const random = createRandom(5);
  const surface = new Surface();
  const tips = new THREE.Color('#6aa64f').lerp(SNOW_WHITE, snow * 0.75);
  const inner = new THREE.Color('#23492b');
  surface.addShape(new THREE.CylinderGeometry(0.4, 1, 1, 3, 1, true), '#5b4534', SOLID,
    [0, 0.11, 0], [0.025, 0.26, 0.025]);
  for (let skirt = 0; skirt < skirts; skirt += 1) {
    const part = skirt / skirts;
    const bottom = 0.05 + 0.83 * part ** 0.9;
    const radius = 0.22 * (1 - part) ** 0.85 + 0.02;
    const top = Math.min(1, bottom + 0.33);
    const shift = random();
    const turn = 0.5 * (skirt % 2);
    for (let side = 0; side < sides; side += 1) {
      // Every side is a triangle of its own, so that the picture runs around the tree
      const corner = (number) => {
        const angle = ((number % sides) / sides + turn) * Math.PI * 2;
        return surface.addPoint([Math.cos(angle) * radius, bottom, Math.sin(angle) * radius],
          [Math.cos(angle) * 0.8, 0.6, Math.sin(angle) * 0.8], tips,
          [shift + number * 0.5, ABOVE_SOLID]);
      };
      const middle = ((side + 0.5) / sides + turn) * Math.PI * 2;
      const apex = surface.addPoint([0, top, 0],
        [Math.cos(middle) * 0.5, 0.8, Math.sin(middle) * 0.5], inner,
        [shift + (side + 0.5) * 0.5, 1]);
      surface.addTriangle(apex, corner(side + 1), corner(side));
    }
  }
  return surface.finish();
}

/** How detailed a tree is: DISTANT for the haze far away, FAR, and NEAR for around the player. */
const DISTANT = 0;
const FAR = 1;
const NEAR = 2;

/** The crown of a leafy tree: a dark ball inside, around it pictures of twigs in some balls. */
function addCrown(surface, inner, balls, { twigs, size, dark, light, seed }) {
  const [x, y, z, wide, tall] = inner;
  surface.addShape(new THREE.IcosahedronGeometry(1, 0), new THREE.Color(dark).lerp(
    new THREE.Color(light), 0.2), SOLID, [x, y, z], [wide, tall, wide]);
  addTwigs(surface, balls, twigs, size, dark, light, seed);
}

/** A leafy tree of height 1: a trunk with branches and a round crown of leafy twigs. Near the
    player it has many small twigs, far away a few large ones. */
function buildLeafTree(level) {
  const surface = new Surface();
  const bark = '#94775e';
  const crown = [
    [0, 0.68, 0, 0.21], [0.16, 0.6, 0.04, 0.16], [-0.14, 0.62, 0.08, 0.16],
    [-0.03, 0.6, -0.15, 0.16], [0.04, 0.83, 0.02, 0.15], [0.09, 0.5, -0.1, 0.13],
    [-0.1, 0.5, -0.05, 0.13],
  ];
  if (level === NEAR) {
    addTrunk(surface, [[0, -0.03, 0, 0.066], [0, 0.015, 0, 0.044], [0.003, 0.07, 0, 0.034],
      [0.006, 0.22, 0.004, 0.029], [0, 0.42, 0, 0.022], [0.01, 0.66, 0, 0.01]], 10, bark, 3, 5);
    for (const [x, y, z] of crown.slice(1)) {
      const start = 0.25 + 0.2 * Math.abs(x);
      addTrunk(surface, [[0, start, 0, 0.015], [x * 0.45, lerp(start, y, 0.55), z * 0.45, 0.01],
        [x * 0.9, y, z * 0.9, 0.004]], 5, bark, 1);
    }
  } else {
    addTrunk(surface, [[0, -0.02, 0, 0.045], [0, 0.6, 0, 0.025]], level === FAR ? 4 : 3, bark);
  }
  addCrown(surface, [0, 0.65, 0, 0.15, 0.13], crown, { twigs: [8, 22, 130][level],
    size: [0.24, 0.165, 0.085][level], dark: '#2c6326', light: '#a3d65e', seed: 11 });
  return surface.finish();
}

/** A birch of height 1: a slim white trunk with black marks and a light green crown. */
function buildBirch(level) {
  const surface = new Surface();
  const bark = '#fffcf2';
  const crown = [
    [0, 0.72, 0, 0.16], [0.1, 0.6, 0.04, 0.14], [-0.09, 0.58, 0.06, 0.14],
    [0, 0.55, -0.1, 0.14], [0.02, 0.87, 0, 0.11], [0.07, 0.45, 0.04, 0.11],
    [-0.06, 0.44, -0.05, 0.11],
  ];
  if (level === NEAR) {
    addTrunk(surface, [[0, -0.03, 0, 0.032], [0, 0.012, 0, 0.022], [0.004, 0.15, 0.002, 0.018],
      [-0.004, 0.4, 0.004, 0.014], [0.006, 0.66, 0, 0.009], [0.01, 0.9, 0, 0.003]], 8, bark, 1, 4);
    for (const [x, y, z] of crown.slice(1)) {
      addTrunk(surface, [[0, y - 0.16, 0, 0.006], [x * 0.9, y + 0.02, z * 0.9, 0.002]], 4, bark, 1);
    }
  } else {
    addTrunk(surface, [[0, -0.02, 0, 0.022], [0, 0.8, 0, 0.012]], 3, bark, 1);
  }
  addCrown(surface, [0, 0.66, 0, 0.09, 0.17], crown, { twigs: [8, 22, 125][level],
    size: [0.19, 0.125, 0.065][level], dark: '#4a7a2a', light: '#cfe683', seed: 13 });
  return surface.finish();
}

/** A palm, in meters: a bent trunk with the scars of old fronds, green fronds that hang down in
    a bow, a few dry ones below them, and coconuts. */
function buildPalm(level) {
  const surface = new Surface();
  const curve = new THREE.CatmullRomCurve3([[0, -0.3, 0], [0.3, 2.4, 0], [1.0, 4.9, 0],
    [2.0, 7.0, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const isNear = level === NEAR;
  const rings = isNear ? 9 : 3;
  const path = [];
  for (let ring = 0; ring <= rings; ring += 1) {
    const part = ring / rings;
    const foot = 0.16 * (1 - part) ** 8;                  // a little thicker at the ground
    path.push([...curve.getPoint(part).toArray(), lerp(0.24, 0.16, part) + foot]);
  }
  addTrunk(surface, path, isNear ? 9 : 4, '#c39b72', 1);
  const top = curve.getPoint(1).toArray();
  if (isNear) {
    // The bulb out of which the fronds grow, dry fronds and coconuts
    addTrunk(surface, [[top[0] - 0.1, top[1] - 0.45, top[2], 0.17],
      [top[0] - 0.03, top[1] - 0.15, top[2], 0.27], [top[0] + 0.03, top[1] + 0.12, top[2], 0.2],
      [top[0] + 0.06, top[1] + 0.35, top[2], 0.03]], 8, '#8b6a45', 1);
    for (let frond = 0; frond < 4; frond += 1) {
      addFrond(surface, [top[0], top[1] - 0.15, top[2]], frond * 1.6 + 0.9, 2.3, 1.3, -0.35, 0.95,
        ['#7a5c30', '#c2a062'], 3, true);
    }
    for (const [x, z] of [[0.3, 0.1], [-0.12, 0.3], [0.02, -0.3], [-0.3, -0.08]]) {
      surface.addShape(new THREE.IcosahedronGeometry(0.17, 1), '#6b4423', SOLID,
        [top[0] + x, top[1] - 0.32, top[2] + z], [1, 1.2, 1]);
    }
  }
  const fronds = [6, 7, 12][level];
  for (let frond = 0; frond < fronds; frond += 1) {
    const direction = (frond / fronds) * Math.PI * 2 + 0.3;
    // Every second one stands more upright
    const isInner = isNear && frond % 2 === 1;
    addFrond(surface, top, direction, isInner ? 3.1 : 3.7, 1.75, isInner ? 0.95 : 0.5,
      isInner ? 1.35 : 1.2, ['#2f7a2a', '#8fd055'], isNear ? 5 : 2, isNear);
  }
  return surface.finish();
}

/** A bush, in meters: a dark ball inside and leafy twigs around it. */
function buildBush(level) {
  const surface = new Surface();
  const balls = [
    [0, 0.9, 0, 0.75], [0.7, 0.55, 0.25, 0.55], [-0.6, 0.6, 0.5, 0.55], [-0.5, 0.5, -0.6, 0.6],
    [0.4, 0.5, -0.7, 0.55], [0.25, 0.45, 0.75, 0.5], [0, 0.35, 0, 1.0],
  ];
  addCrown(surface, [0, 0.5, 0, 0.62, 0.42], balls, { twigs: [7, 17, 100][level],
    size: [0.95, 0.8, 0.42][level], dark: '#2b6226', light: '#a8d862', seed: 17 });
  return surface.finish();
}

/** A root like a standing board, from the trunk down to the ground, as many trees of the jungle
    have them. length: how far it reaches, height: where it leaves the trunk. */
function addBoardRoot(surface, angle, length, height, color) {
  const STEPS = 4;
  const outX = Math.cos(angle);
  const outZ = Math.sin(angle);
  const tint = new THREE.Color(color);
  for (const side of [-1, 1]) {
    const normal = [-outZ * side + outX * 0.2, 0.35, outX * side + outZ * 0.2];
    let previous = null;
    for (let step = 0; step <= STEPS; step += 1) {
      const part = step / STEPS;
      const out = lerp(0.012, length, part);
      const thick = lerp(0.006, 0.002, part) * side;
      const top = height * (1 - part) ** 2.4;
      const point = (y, wide) => surface.addPoint(
        [outX * out - outZ * wide, y, outZ * out + outX * wide], normal, tint,
        [part * 0.7, -1 - y * 9]);
      const pair = [point(top, 0), point(-0.01, thick * 1.8)];
      if (previous !== null) {
        surface.addSquare(previous[0], pair[0], pair[1], previous[1]);
      }
      previous = pair;
    }
  }
}

/** A trunk that grows straight up, with branches and a wide flat crown at its top: a tree of the
    jungle, of height 1. Roots like boards hold it at the bottom, lianas hang from the crown. */
function buildJungleTree(level) {
  const surface = new Surface();
  const bark = '#b7a78c';
  const crown = [
    [0, 0.82, 0, 0.13], [0.15, 0.79, 0.06, 0.11], [-0.14, 0.8, 0.08, 0.11],
    [-0.05, 0.79, -0.16, 0.11], [0.1, 0.78, -0.12, 0.1], [0.02, 0.88, 0.02, 0.09],
  ];
  if (level === NEAR) {
    addTrunk(surface, [[0, -0.02, 0, 0.026], [0, 0.05, 0, 0.022], [0.003, 0.2, 0.002, 0.019],
      [-0.002, 0.45, 0.003, 0.017], [0, 0.68, 0, 0.014], [0, 0.82, 0, 0.006]], 9, bark, 2);
    for (let root = 0; root < 6; root += 1) {
      addBoardRoot(surface, (root / 6) * Math.PI * 2 + 0.4 * hash(root, 0, 5),
        0.06 + 0.035 * hash(root, 1, 5), 0.07 + 0.06 * hash(root, 2, 5), bark);
    }
    for (const [x, y, z] of crown.slice(1)) {
      addTrunk(surface, [[0, 0.62, 0, 0.011], [x * 0.5, 0.71, z * 0.5, 0.007],
        [x * 0.95, y, z * 0.95, 0.003]], 5, bark, 1);
    }
    // Lianas: green ropes that hang in a bow from the branches
    for (const [x, z, bottom] of [[0.16, 0.05, 0.25], [-0.12, 0.13, 0.4], [0.02, -0.18, 0.15],
      [0.09, -0.08, 0.33]]) {
      addTrunk(surface, [[x, 0.78, z, 0.003], [x * 0.86 + 0.01, 0.6, z * 0.86, 0.003],
        [x * 0.8, (0.6 + bottom) / 2, z * 0.8 + 0.012, 0.003], [x * 0.74, bottom, z * 0.74, 0.002]],
      3, '#6f8f3c', 1);
    }
  } else {
    addTrunk(surface, [[0, -0.01, 0, 0.024], [0, 0.76, 0, 0.014]], level === FAR ? 4 : 3, bark);
  }
  addCrown(surface, [0, 0.8, 0, 0.2, 0.06], crown, { twigs: [9, 24, 150][level],
    size: [0.19, 0.135, 0.07][level], dark: '#1f5a1c', light: '#8fca4e', seed: 19 });
  return surface.finish();
}


// ----- Cacti -----

const SPINE_COLOR = new THREE.Color('#f6ecc8');

/** A tube with ribs and a round end through some places [x, y, z, radius]: a cactus or one of its
    arms. */
function addRibbedTube(surface, path, ribs, color) {
  const normal = new THREE.Vector3();
  const place = new THREE.Vector3();
  const mixed = new THREE.Color();
  let previous = null;
  for (const { middle, radius, way, across, forward, widening, along } of ringsAlong(path)) {
    const ring = [];
    for (let side = 0; side < ribs * 2; side += 1) {
      const angle = (side / ribs) * Math.PI;
      const isRib = side % 2 === 0;
      normal.copy(across).multiplyScalar(Math.cos(angle)).addScaledVector(forward, Math.sin(angle));
      place.copy(middle).addScaledVector(normal, radius * (isRib ? 1.13 : 0.87));
      normal.addScaledVector(way, -widening).normalize();
      mixed.set(color).multiplyScalar((isRib ? 1.15 : 0.62) * lerp(0.85, 1.08, along));
      ring.push(surface.addPoint(place.toArray(), normal.toArray(), mixed, SOLID));
    }
    if (previous !== null) {
      for (let side = 0; side < ring.length; side += 1) {
        const next = (side + 1) % ring.length;
        surface.addSquare(previous[side], previous[next], ring[next], ring[side]);
      }
    }
    previous = ring;
  }
}

/** Tufts of spines on the ribs of such a tube, one every gap: two thin triangles each, which
    point outward, up and down. */
function addSpines(surface, path, ribs, length, gap) {
  const rings = ringsAlong(path);
  const normal = new THREE.Vector3();
  for (let number = 1; number < rings.length - 1; number += 1) {
    const from = rings[number - 1];
    const to = rings[number];
    const count = Math.max(1, Math.round(from.middle.distanceTo(to.middle) / gap));
    for (let k = 0; k < count; k += 1) {
      const middle = from.middle.clone().lerp(to.middle, (k + 0.5) / count);
      const radius = lerp(from.radius, to.radius, (k + 0.5) / count) * 1.12;
      for (let rib = 0; rib < ribs; rib += 1) {
        const angle = (rib / ribs) * Math.PI * 2;
        normal.copy(to.across).multiplyScalar(Math.cos(angle))
          .addScaledVector(to.forward, Math.sin(angle));
        for (const lean of [-0.6, 0.6]) {
          const point = (out, up) => surface.addPoint(middle.clone().addScaledVector(normal,
            radius + out).addScaledVector(to.way, up).toArray(), normal.toArray(), SPINE_COLOR,
          SOLID);
          surface.addTriangle(point(0, -length * 0.13), point(0, length * 0.13),
            point(length, lean * length));
        }
      }
    }
  }
}

/** The arms of the tall cactus: direction, where they leave the trunk, how far out they reach and
    how high they grow. */
const CACTUS_ARMS = [[0.3, 0.36, 0.17, 0.3], [3.5, 0.48, 0.15, 0.24]];

/** A tall cactus with arms (saguaro), of height 1. Far away it has a few corners only. */
function buildCactus(level) {
  const surface = new Surface();
  const green = '#6d9a49';
  const isNear = level === NEAR;
  const trunk = [[0, -0.1, 0, 0.062], [0, 0.08, 0, 0.073], [0, 0.4, 0, 0.08], [0, 0.7, 0, 0.074],
    [0, 0.86, 0, 0.064], [0, 0.93, 0, 0.044], [0, 0.965, 0, 0.004]];
  if (isNear) {
    addRibbedTube(surface, trunk, 12, green);
    addSpines(surface, trunk, 12, 0.017, 0.062);
  } else {
    addRibbedTube(surface, [trunk[0], trunk[2], trunk[4], trunk[6]], 3, green);
  }
  for (const [angle, low, out, tall] of CACTUS_ARMS) {
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    // Out to the side, in a bow, then up
    const at = (far, up, radius) => [x * far, low + up, z * far, radius];
    const arm = [at(0.05, 0, 0.036), at(out * 0.75, 0.015, 0.044), at(out, 0.07, 0.048),
      at(out * 1.03, tall * 0.6, 0.047), at(out * 1.03, tall * 0.92, 0.034),
      at(out * 1.03, tall, 0.003)];
    if (isNear) {
      addRibbedTube(surface, arm, 9, green);
      addSpines(surface, arm, 9, 0.014, 0.05);
    } else {
      addRibbedTube(surface, [arm[0], arm[2], arm[3], arm[5]], 2, green);
    }
  }
  if (isNear) {
    for (let k = 0; k < 4; k += 1) {                          // white flowers around the top
      const angle = k * 1.6;
      addBlossom(surface, [Math.cos(angle) * 0.045, 0.95, Math.sin(angle) * 0.045], 7, 0.024, 0.4,
        0.008, '#fff6e6', '#f3c33c');
    }
  }
  return surface.finish();
}

/** Small cacti, in meters: a round barrel cactus with a flower and a prickly pear with flat
    pads and red fruits. */
function buildSmallCacti() {
  const surface = new Surface();
  const barrel = [[0, -0.05, 0, 0.19], [0, 0.06, 0, 0.24], [0, 0.19, 0, 0.225],
    [0, 0.28, 0, 0.15], [0, 0.31, 0, 0.02]];
  addRibbedTube(surface, barrel, 14, '#5d9a45');
  addSpines(surface, barrel, 14, 0.045, 0.07);
  addBlossom(surface, [0, 0.33, 0], 9, 0.075, 0.3, 0.035, '#ff6f9f', '#ffd84a');
  const pads = [[0.55, 0.22, 0, 0, 0.2], [0.68, 0.53, 0.04, -0.5, 0.16], [0.42, 0.5, -0.05, 0.4,
    0.15], [0.62, 0.77, 0.02, 0.1, 0.12]];
  for (const [x, y, z, lean, size] of pads) {
    surface.addShape(new THREE.SphereGeometry(1, 12, 8), (px, py) => new THREE.Color('#7fae4c')
      .multiplyScalar(0.8 + 0.35 * clamp((py - y) / size, -1, 1)), SOLID, [x, y, z],
    [size * 0.85, size * 1.15, size * 0.2], [0, 0, lean]);
    // Tufts of spines on both sides, and fruits on the upper edge
    for (let k = 0; k < 9; k += 1) {
      const angle = k * 2.4;
      const out = size * 0.24 * Math.sqrt(k);
      const px = x + Math.cos(angle) * out;
      const py = y + Math.sin(angle) * out * 1.2;
      for (const side of [-1, 1]) {
        const pz = z + side * size * 0.17 * Math.sqrt(Math.max(0, 1 - (out / size) ** 2));
        const points = [[px - 0.004, py, pz], [px + 0.004, py, pz],
          [px + 0.01, py + 0.012, pz + side * 0.032]].map((place) => surface.addPoint(place,
          [0, 0, side], SPINE_COLOR, SOLID));
        surface.addTriangle(...points);
      }
    }
    if (size < 0.18) {
      for (const angle of [-0.5, 0.05, 0.6]) {
        surface.addShape(new THREE.IcosahedronGeometry(0.026, 1), '#d8344f', SOLID,
          [x + Math.sin(angle - lean) * size * 0.92, y + Math.cos(angle - lean) * size * 1.15, z],
          [0.8, 1.3, 0.8]);
      }
    }
  }
  return surface.finish();
}


// ----- Plants with big leaves -----

/** A big leaf on a stem that rises and bends down, like that of a banana: a band of squares, wide
    in the middle, with a light line along its middle and veins to its wavy edges. */
function addBigLeaf(surface, direction, length, width, rise, droop, colors) {
  const [dark, light] = colors.map((color) => new THREE.Color(color));
  const outX = Math.cos(direction);
  const outZ = Math.sin(direction);
  const stemLength = 0.35 * length;
  const stemTop = [outX * stemLength * 0.3, stemLength, outZ * stemLength * 0.3];
  addStick(surface, [0, 0, 0], stemTop, 0.02, light, 5, 0.012);
  let previous = null;
  const segments = 9;
  for (let step = 0; step <= segments; step += 1) {
    const along = step / segments;
    const out = along * length;
    const up = rise * along * length - droop * along * along * length;
    const wavy = 1 + 0.09 * Math.cos(step * 2.6 + direction);
    const half = width * 0.5 * Math.sin(Math.PI * along ** 0.8) * wavy + 0.005;
    const color = dark.clone().lerp(light, 0.35 + 0.5 * along);
    const middle = color.clone().lerp(new THREE.Color('#e6f7b4'), 0.55);
    // The veins come from the picture with the rings of a palm
    const row = [-1, 0, 1].map((edge) => surface.addPoint(
      [stemTop[0] + outX * out - outZ * edge * half,
        stemTop[1] + up + Math.abs(edge) * half * lerp(0.5, -0.35, along),
        stemTop[2] + outZ * out + outX * edge * half],
      [outX * 0.2 + outZ * edge * 0.35, 1, outZ * 0.2 - outX * edge * 0.35],
      edge === 0 ? middle : color, [edge * 0.25, -1 - along * 2.6 - Math.abs(edge) * 0.12]));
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

/** The outline of half a petal: how far to the side, how far out, how high. Pointed or round. */
const POINTED_PETAL = [[1, 0.6, 0.6], [0, 1, 1]];
const ROUND_PETAL = [[0.75, 0.4, 0.3], [1, 0.75, 0.75], [0.5, 1, 1]];

/** A blossom as a ring of petals around a middle, facing up. petals: their number. width: half
    the width of a petal as an angle. cup: how much they rise toward their tips. */
function addBlossom(surface, [x, y, z], petals, length, width, cup, petalColor, middleColor,
  outline = POINTED_PETAL) {
  const petal = new THREE.Color(petalColor);
  const inner = petal.clone().multiplyScalar(0.72);
  const middle = new THREE.Color(middleColor);
  for (let k = 0; k < petals; k += 1) {
    const angle = (k / petals) * Math.PI * 2;
    const lift = (k % 2) * length * 0.03;                  // so that neighbors do not touch
    const point = (turn, distance, rise, color) => surface.addPoint(
      [x + Math.cos(angle + turn) * distance, y + rise + lift,
        z + Math.sin(angle + turn) * distance], UP, color, SOLID);
    const base = point(0, length * 0.12, 0, inner);
    const around = [];
    for (const [side, out, high] of outline) {
      around.push(point(-side * width, out * length, high * cup, petal));
    }
    for (const [side, out, high] of [...outline].reverse()) {
      if (side > 0) {
        around.push(point(side * width, out * length, high * cup, petal));
      }
    }
    for (let i = 0; i < around.length - 1; i += 1) {
      surface.addTriangle(base, around[i], around[i + 1]);
    }
  }
  // The middle: a small fan of triangles, a little higher
  const center = surface.addPoint([x, y + length * 0.2, z], UP, middle, SOLID);
  const ring = [];
  for (let k = 0; k < 6; k += 1) {
    const angle = (k / 6) * Math.PI * 2;
    ring.push(surface.addPoint([x + Math.cos(angle) * length * 0.22, y + length * 0.09,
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
      addBlossom(surface, top, 4, 0.11, 0.72, 0.06, '#e8262d', '#2a1a1a', ROUND_PETAL);  // poppy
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
  const shapes = new Shapes('skin');
  const stem = [[0.001, -0.02], [0.05, -0.01], [0.052, 0.03], [0.034, 0.06], [0.03, 0.12],
    [0.052, 0.115], [0.03, 0.135], [0.027, 0.2]];
  const cap = [[0.028, 0.158], [0.075, 0.15], [0.107, 0.152], [0.112, 0.165], [0.1, 0.2],
    [0.07, 0.232], [0.035, 0.248], [0.001, 0.252]];
  for (const [x, z, size, lean] of [[0, 0, 1, 0.1], [0.17, 0.07, 0.7, -0.15],
    [-0.1, 0.14, 0.5, 0.2]]) {
    shapes.feel = 'skin';
    shapes.lathe(stem, '#f6f0e0', [x, 0, z], [0, 0, lean], [size, size, size], 9);
    shapes.feel = { ...FEELS.skin, gloss: 0.5 };
    shapes.lathe(cap, '#e2262b', [x, 0, z], [0, 0, lean], [size, size, size], 14);
    shapes.tint((px, py, pz, color) => {
      if (py < 0.157 * size && Math.hypot(px - x, pz - z) < 0.09 * size) {
        color.set('#efe2c4');                                          // the gills below the cap
      }
    });
    // Eight dots, one of them on the top. Everything leans to the side by the same angle
    for (let dot = 0; dot < 8; dot += 1) {
      const angle = dot * 2.4 + size * 3;
      const [out, up] = [[0.05, 0.243], [0.092, 0.21]][dot % 2];
      const side = dot === 0 ? 0 : out * Math.cos(angle);
      const front = dot === 0 ? 0 : out * Math.sin(angle);
      const high = dot === 0 ? 0.253 : up;
      shapes.add(new THREE.IcosahedronGeometry(0.011 + 0.004 * (dot % 3), 0), '#ffffff',
        [x + size * (side * Math.cos(lean) - high * Math.sin(lean)),
          size * (side * Math.sin(lean) + high * Math.cos(lean)), z + size * front],
        [0, 0, lean], [size, size * 0.5, size]);
    }
  }
  return shapes.finish();
}

/** Moss grows on wood where rain falls on it: green on top, bark below. */
function mossyBark(color, moss) {
  const bark = new THREE.Color(color);
  const green = new THREE.Color('#86b544');
  return (normal, along) => bark.clone().lerp(green, moss * smoothstep(0.35, 0.85, normal.y
    + 0.25 * Math.sin(along * 19)));
}

/** A shelf of tree fungus: half a disk that sticks out of the wood. */
function addFungus(surface, [x, y, z], angle, size) {
  const colors = ['#8a5a34', '#c98d52', '#f0dcb4'].map((color) => new THREE.Color(color));
  const middle = surface.addPoint([x, y + size * 0.3, z], UP, colors[0], SOLID);
  const below = surface.addPoint([x, y - size * 0.25, z], [0, -1, 0], colors[2], SOLID);
  let previous = null;
  for (let k = 0; k <= 6; k += 1) {
    const turn = angle - Math.PI / 2 + (k / 6) * Math.PI;
    const at = (out, up, color) => surface.addPoint([x + Math.cos(turn) * out, y + up,
      z + Math.sin(turn) * out], [Math.cos(turn) * 0.5, 0.8, Math.sin(turn) * 0.5], color, SOLID);
    const row = [at(size * 0.62, size * 0.16, colors[1]), at(size, 0, colors[2])];
    if (previous !== null) {
      surface.addTriangle(middle, row[0], previous[0]);
      surface.addSquare(previous[0], row[0], row[1], previous[1]);
      surface.addTriangle(below, previous[1], row[1]);
    }
    previous = row;
  }
}

/** An old tree stump with rings on top, roots, moss and tree fungus, in meters. */
function buildStump() {
  const surface = new Surface();
  addTrunk(surface, [[0, -0.1, 0, 0.5], [0, 0.03, 0, 0.36], [0, 0.18, 0, 0.29],
    [0.01, 0.5, 0, 0.27]], 15, mossyBark('#8d6a4c', 0.7), 4, 5);
  addCutWood(surface, [0.01, 0.5, 0], 0.27, 15, [0, 1, 0]);
  addFungus(surface, [0.24, 0.3, 0.12], 0.45, 0.13);
  addFungus(surface, [0.27, 0.18, 0.04], 0.15, 0.1);
  addFungus(surface, [0.2, 0.41, 0.18], 0.75, 0.08);
  return surface.finish();
}

/** A fallen tree trunk with moss on top and the stubs of two branches, 3 meters long. */
function buildLog() {
  const surface = new Surface();
  const bark = mossyBark('#8d6a4c', 0.9);
  addTrunk(surface, [[-1.5, 0.24, 0, 0.3], [-0.8, 0.22, 0.03, 0.27], [0, 0.23, 0.05, 0.27],
    [0.8, 0.21, 0.02, 0.25], [1.5, 0.2, -0.03, 0.24]], 12, bark, 4);
  addCutWood(surface, [-1.5, 0.24, 0], 0.3, 12, [-1, 0, 0]);
  addCutWood(surface, [1.5, 0.2, -0.03], 0.24, 12, [1, 0, 0]);
  addTrunk(surface, [[0.5, 0.3, 0.05, 0.09], [0.62, 0.52, 0.2, 0.06], [0.66, 0.62, 0.27, 0.045]], 7,
    bark, 1);
  addCutWood(surface, [0.66, 0.62, 0.27], 0.045, 7, [0.31, 0.78, 0.54]);
  addTrunk(surface, [[-0.6, 0.25, 0.1, 0.07], [-0.72, 0.33, 0.42, 0.045]], 6, bark, 1);
  for (const [x, y, z, size] of [[-0.2, 0.33, 0.27, 0.12], [-0.05, 0.24, 0.31, 0.1],
    [0.1, 0.35, 0.25, 0.08]]) {
    addFungus(surface, [x, y, z], Math.PI / 2, size);
  }
  return surface.finish();
}
