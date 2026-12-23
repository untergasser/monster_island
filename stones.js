/*
 * Stones and rocks: boulders on the meadows and in the mountains, rock walls on steep slopes and
 * in the sea, pebbles and things on the beach near the player, and glowing crystals in the caves.
 * A stone is a ball from which flat faces have been split off, with worn edges. It has the color
 * and the relief of the mountain around it, and on top of it lies what lies on the ground there:
 * moss, sand or snow.
 */
'use strict';

/** Smooth noise in space, from 0 to 1. Hills and valleys of the noise are about one unit apart. */
function spaceNoise(x, y, z, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const smooth = (t) => t * t * (3 - 2 * t);
  const sx = smooth(x - x0);
  const sy = smooth(y - y0);
  const sz = smooth(z - z0);
  let sum = 0;
  // A mix of the random numbers at the eight corners of the unit cube around the point
  for (let dz = 0; dz <= 1; dz += 1) {
    for (let dy = 0; dy <= 1; dy += 1) {
      for (let dx = 0; dx <= 1; dx += 1) {
        const weight = (dx === 1 ? sx : 1 - sx) * (dy === 1 ? sy : 1 - sy)
          * (dz === 1 ? sz : 1 - sz);
        sum += weight * hash(x0 + dx, y0 + dy, seed + Math.imul(z0 + dz, 1013));
      }
    }
  }
  return sum;
}


// ----- The material of all stones -----

/** What lies on top of the stones everywhere on the island, see paintGround() in world.js. */
const ON_STONES_PICTURE = new THREE.DataTexture(groundPaint.onStones, GRID_COUNT, GRID_COUNT);
ON_STONES_PICTURE.magFilter = THREE.LinearFilter;
ON_STONES_PICTURE.minFilter = THREE.LinearFilter;
ON_STONES_PICTURE.needsUpdate = true;

/** The relief of the rock on a stone, wet stones at the sea, and moss, sand or snow on top. */
const STONE_SURFACE = `
  #include <normal_fragment_maps>
  vec3 facing = inverseTransformDirection(normal, viewMatrix);
  vec4 large = rockRelief(stonePlace * 0.16, facing);
  vec4 small = rockRelief(stonePlace * 0.5 + 0.37, facing);
  facing = tiltBy(facing, 1.1 * large.xyz + 1.5 * small.xyz);
  diffuseColor.rgb *= 0.5 + 0.45 * large.w + 0.55 * small.w;
  float covered = stoneTop.a * smoothstep(0.62, 0.86, facing.y + 0.35 * (small.w - 0.5));
  diffuseColor.rgb = mix(diffuseColor.rgb, stoneTop.rgb * (0.75 + 0.4 * small.w), covered);
  diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.1, 0.9, stonePlace.y));
  normal = normalize((viewMatrix * vec4(facing, 0.0)).xyz);`;

/** Stones look the same as the ground: their relief depends on their place on the island. */
function makeStoneMaterial(settings = {}) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...settings });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockPicture = { value: ROCK_PICTURE };
    shader.uniforms.onStones = { value: ON_STONES_PICTURE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D onStones;
        varying vec3 stonePlace;
        varying vec4 stoneTop;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 stoneSpot = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          stoneSpot = instanceMatrix * stoneSpot;
        #endif
        stonePlace = (modelMatrix * stoneSpot).xyz;
        vec2 corner = (stonePlace.xz - vec2(${GROUND_WEST.toFixed(1)}, ${GROUND_NORTH.toFixed(1)}))
          / ${GROUND_CELL.toFixed(1)} + 0.5;
        stoneTop = texture2D(onStones, corner / ${GRID_COUNT.toFixed(1)});
        stoneTop.rgb *= stoneTop.rgb;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 stonePlace;
        varying vec4 stoneTop;
        ${ROCK_SHADER}`)
      .replace('#include <normal_fragment_maps>', STONE_SURFACE);
  };
  return material;
}

const STONE_MATERIAL = makeStoneMaterial();


// ----- The shape of a stone -----

/** The points and triangles of a ball of radius 1, evenly spread. detail: 0 for 20 triangles,
    1 for 80, 2 for 180, 3 for 320. */
function buildBall(detail) {
  const { position } = new THREE.IcosahedronGeometry(1, detail).attributes;
  const points = [];
  const corners = [];
  const known = new Map();
  for (let i = 0; i < position.count; i += 1) {
    const point = [position.getX(i), position.getY(i), position.getZ(i)];
    const key = point.map((value) => Math.round(value * 1000)).join(' ');
    if (!known.has(key)) {
      known.set(key, points.length);
      points.push(point);
    }
    corners.push(known.get(key));
  }
  return { points, corners };
}

const BALLS = [0, 1, 2, 3].map(buildBall);

/** The faces that were split off a stone: their directions, and how far each is from the middle.
    upright: 0 for a boulder with faces on all sides, 1 for a block with steep walls. */
function splitOff(count, seed, upright) {
  const random = createRandom(seed);
  const faces = [];
  for (let k = 0; k < count; k += 1) {
    // Spread evenly over the ball, each one turned a little further than the last
    const up = 1 - (2 * k + 1) / count + 0.3 * (random() - 0.5);
    const angle = k * 2.4 + random();
    const isWall = Math.abs(up) < 0.7;
    const y = isWall ? up * (1 - 0.8 * upright) : up;
    const face = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
      .multiplyScalar(Math.sqrt(Math.max(0.02, 1 - y * y))).setY(y).normalize();
    faces.push({ face, away: 0.7 + 0.3 * random() });
  }
  return faces;
}

const EDGE_SHARPNESS = 14;            // more: sharper edges between the faces

/** Moves a direction to the surface of a stone. Returns how flat it is there: 1 in the middle
    of a face, about 0.5 on an edge. */
function toStone(point, faces, rough, seed) {
  point.normalize();
  let sum = 0;
  let largest = 0;
  for (const { face, away } of faces) {
    const share = Math.max(0, face.dot(point) / away) ** EDGE_SHARPNESS;
    sum += share;
    largest = Math.max(largest, share);
  }
  const bump = spaceNoise(point.x * 2.1 + 5, point.y * 2.1, point.z * 2.1, seed) - 0.5
    + 0.5 * (spaceNoise(point.x * 5, point.y * 5 + 3, point.z * 5, seed + 1) - 0.5);
  point.multiplyScalar(sum ** (-1 / EDGE_SHARPNESS) * (1 + rough * bump));
  return largest / sum;
}

/** The lower half of a rock on a slope becomes a column, root times as long, which reaches into
    the ground: it must not end in the air like a tooth. */
function toColumn(point, root) {
  if (root > 0 && point.y < 0) {
    const wider = Math.min(3, 1 / Math.max(0.01, Math.hypot(point.x, point.z)));
    const share = 0.85 * smoothstep(0, -0.4, point.y);
    point.x *= lerp(1, wider, share);
    point.z *= lerp(1, wider, share);
    point.y *= root;
  }
}

/** Adds a stone to a surface. size: half its width, height and depth. turn, lean: angles around
    the upright axis and to the side. color: a color, or null for shades of white, which get the
    color of the rock later. Triangles below lowest are left out, they are in the ground. root:
    how far it reaches into a slope, see toColumn(), 0 for a round stone. */
function addStone(surface, { place, size, turn = 0, lean = 0, detail, faces = 13, upright = 0,
  rough = 0.3, seed, color = null, lowest = -0.3, root = 0 }) {
  const { points, corners } = BALLS[detail];
  const sides = splitOff(faces, seed, upright);
  const stretch = new THREE.Vector3(...size);
  const rotation = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, turn, lean, 'YXZ'));
  const middle = new THREE.Vector3(...place);
  const mixed = new THREE.Color();
  const numbers = [];
  const heights = [];
  for (const point of points) {
    const here = new THREE.Vector3(...point);
    // Two neighbors on the surface say how it is tilted
    const axis = Math.abs(here.y) < 0.8 ? [0, 1, 0] : [1, 0, 0];
    const along = new THREE.Vector3(...axis).cross(here).normalize();
    const across = along.clone().cross(here);
    const next = here.clone().addScaledVector(along, 0.08);
    const beside = here.clone().addScaledVector(across, 0.08);
    const flatness = toStone(here, sides, rough, seed);
    toStone(next, sides, rough, seed);
    toStone(beside, sides, rough, seed);
    toColumn(here, root);
    toColumn(next, root);
    toColumn(beside, root);
    here.multiply(stretch);
    const normal = next.multiply(stretch).sub(here).cross(beside.multiply(stretch).sub(here));
    if (normal.dot(here) < 0) {
      normal.negate();
    }
    normal.normalize().transformDirection(rotation);
    here.applyMatrix4(rotation).add(middle);
    // Worn edges are lighter, near the ground it is darker: of a rock on a slope much less,
    // because there one sees its root
    const shade = lerp(1.16, 0.96, smoothstep(0.5, 0.95, flatness))
      * lerp(root > 0 ? 0.9 : 0.6, 1, smoothstep(-0.1, 0.5, here.y / Math.max(size[1], 0.3)));
    mixed.set(color ?? '#ffffff').multiplyScalar(shade);
    numbers.push(surface.addPoint(here.toArray(), normal.toArray(), mixed, SOLID));
    heights.push(here.y);
  }
  for (let k = 0; k < corners.length; k += 3) {
    const [a, b, c] = [corners[k], corners[k + 1], corners[k + 2]];
    if (Math.max(heights[a], heights[b], heights[c]) > lowest) {
      surface.addTriangle(numbers[a], numbers[b], numbers[c]);
    }
  }
}


// ----- Stones of all sizes. Their color comes from the place where they lie -----

/** A boulder of about radius 1. */
function buildBoulder(isNear) {
  const surface = new Surface();
  addStone(surface, { place: [0, 0.18, 0], size: [1.08, 0.86, 1], detail: isNear ? 3 : 0, seed: 3,
    lowest: -0.4 });
  return surface.finish();
}

/** Blocks that together make a large rock: [x, y, z], half of the width, height and depth, turn
    and lean of each. */
const CLIFF_BLOCKS = [
  [[0, 0.75, 0], [0.92, 1.25, 0.72], 0.1, 0.05],
  [[0.55, 1.75, -0.05], [0.6, 0.85, 0.52], 0.7, -0.08],
  [[-0.85, 0.45, 0.2], [0.55, 0.95, 0.5], 1.4, 0.12],
  [[1.05, 0.35, 0.15], [0.5, 0.8, 0.5], 2.3, -0.16],
  [[-0.35, 1.95, -0.1], [0.5, 0.65, 0.45], 3.2, 0.1],
  [[0.3, 0.2, 0.7], [0.62, 0.55, 0.42], 4, 0.05],
];
const CRAG_BLOCKS = [
  [[0, 1, 0], [1.1, 1.75, 0.95], 0.3, 0.1],
  [[0.95, 0.5, 0.35], [0.8, 1.15, 0.7], 1.2, -0.18],
  [[-0.9, 0.45, -0.2], [0.85, 1.05, 0.75], 2.4, 0.2],
  [[0.2, 2.15, -0.1], [0.62, 1.05, 0.55], 3.6, -0.06],
  [[-0.35, 0.3, 0.85], [0.6, 0.75, 0.5], 5, 0.12],
];

/** A large rock: a rock wall about 2.5 m wide and high, or a crag that sticks out of a mountain
    slope, about 3 m high. Near the player its blocks have more corners. */
function buildRock(blocks, isNear, seed) {
  const surface = new Surface();
  blocks.forEach(([place, size, turn, lean], number) => {
    const isLarge = size[0] > 0.8;
    let detail = isLarge ? 1 : 0;
    if (isNear) {
      detail = isLarge ? 3 : 2;
    }
    addStone(surface, { place, size, turn, lean, detail, faces: 11, upright: 0.8, rough: 0.24,
      seed: seed + number * 3, root: 2, lowest: -1.6 });
  });
  return surface.finish();
}

const buildCliff = (isNear) => buildRock(CLIFF_BLOCKS, isNear, 20);
const buildCrag = (isNear) => buildRock(CRAG_BLOCKS, isNear, 90);

/** A few small round stones together, in meters. */
function buildPebbles() {
  const surface = new Surface();
  const stones = [[0, 0, 0.13], [0.22, 0.1, 0.08], [-0.15, 0.16, 0.1], [0.05, -0.2, 0.07]];
  stones.forEach(([x, z, radius], number) => {
    addStone(surface, { place: [x, radius * 0.3, z], size: [radius, radius * 0.68, radius * 0.85],
      turn: number * 1.7, detail: number === 0 ? 1 : 0, faces: 20, rough: 0.2, seed: 40 + number });
  });
  return surface.finish();
}

/** Loose stones on a mountain slope, in meters: sharp pieces that have broken off the rock. */
function buildScree() {
  const random = createRandom(83);
  const surface = new Surface();
  for (let number = 0; number < 9; number += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 1.3 * Math.sqrt(random());
    const radius = 0.13 + 0.3 * random() * random();
    addStone(surface, { place: [Math.cos(angle) * distance, radius * 0.22,
      Math.sin(angle) * distance], size: [radius * (1 + random() * 0.6), radius * 0.62, radius],
    turn: random() * 6, lean: 0.5 * (random() - 0.5), detail: radius > 0.22 ? 1 : 0, faces: 9,
    seed: 50 + number });
  }
  return surface.finish();
}

/** A starfish and two shells, in meters, for the beach. */
function buildBeachFinds() {
  const shapes = new Shapes('leather');
  // The starfish: five arms that get thinner, with a row of light knobs on each
  shapes.ball(0.052, '#ff8a3d', [0, 0.014, 0], [1, 0.5, 1]);
  for (let arm = 0; arm < 5; arm += 1) {
    const angle = (arm / 5) * Math.PI * 2 + 0.3;
    const at = (distance, height) => [Math.cos(angle) * distance, height,
      Math.sin(angle) * distance];
    shapes.tube([at(0.02, 0.016), at(0.09, 0.018), at(0.165, 0.006), at(0.172, 0.005)],
      [0.042, 0.034, 0.014, 0.001], '#ff7d33');
    for (const distance of [0.045, 0.085, 0.125]) {
      shapes.add(new THREE.IcosahedronGeometry(0.008, 0), '#ffd2a8', at(distance, 0.056
        - distance * 0.18));
    }
  }
  shapes.feel = 'horn';
  for (const [x, z, turn, color] of [[0.35, 0.1, 0.4, '#fbe3d0'], [-0.25, 0.3, 2.2, '#f7b8c8']]) {
    // A shell: a fan with ribs, arched like a bowl that lies on its edge
    const at = (u, v) => {
      const reach = 0.1 * u ** 0.8;
      const across = v * 1.15 * (0.35 + 0.65 * u);
      const out = Math.cos(across) * reach;
      const side = Math.sin(across) * reach;
      return [x + Math.cos(turn) * side + Math.sin(turn) * out,
        0.012 + 0.036 * Math.sin(Math.PI * u * 0.8) * Math.cos(v * 1.4)
          + 0.005 * u * Math.cos(v * 28),
        z - Math.sin(turn) * side + Math.cos(turn) * out];
    };
    shapes.sheet(7, 18, color, { at, thick: () => 0.003,
      paint: (u, v, mixed) => mixed.multiplyScalar(0.82 + 0.2 * Math.cos(v * 28) + 0.1 * u) });
  }
  return shapes.finish();
}


// ----- Crystals in the caves -----

/** A crystal: a column with six sides and a slanted point. It grows from the ground, leans by lean
    toward the direction turn, and is brighter toward its tip. */
function addCrystal(surface, x, z, radius, length, turn, lean) {
  const SIDES = 6;
  const rotation = new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(0, turn, -lean, 'YXZ'));
  const point = (side, out, up) => {
    const angle = (side / SIDES) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle) * out, up, Math.sin(angle) * out)
      .applyMatrix4(rotation).add(new THREE.Vector3(x, 0, z)).toArray();
  };
  const tip = new THREE.Vector3(radius * 0.25, length, 0).applyMatrix4(rotation)
    .add(new THREE.Vector3(x, 0, z)).toArray();
  for (let side = 0; side < SIDES; side += 1) {
    // Every side has its own brightness, so that one sees the edges
    const shine = 0.62 + 0.38 * Math.abs(Math.cos(side * 1.9 + turn));
    const add = (place, brightness) => surface.addPoint(place, UP,
      new THREE.Color(brightness, brightness, brightness), SOLID);
    const shoulder = [0, 1].map((k) => 0.74 + 0.05 * Math.cos(((side + k) % SIDES) * 2.1));
    const low = [add(point(side, radius * 0.8, -0.1), 0.16),
      add(point(side + 1, radius * 0.8, -0.1), 0.16)];
    const high = [add(point(side, radius, length * shoulder[0]), 0.85 * shine),
      add(point(side + 1, radius, length * shoulder[1]), 0.85 * shine)];
    surface.addSquare(low[0], high[0], high[1], low[1]);
    const top = [add(point(side, radius, length * shoulder[0]), 0.7 * shine + 0.3),
      add(point(side + 1, radius, length * shoulder[1]), 0.7 * shine + 0.3)];
    surface.addTriangle(top[0], add(tip, 1.25), top[1]);
  }
}

/** A group of crystals: a tall one in the middle, smaller ones that lean outward around it. */
function buildCrystal() {
  const surface = new Surface();
  addCrystal(surface, 0, 0, 0.19, 1.75, 0.4, 0.06);
  for (const [turn, away, radius, length, lean] of [[0.3, 0.2, 0.13, 1.15, 0.35],
    [1.7, 0.22, 0.1, 0.8, 0.55], [2.9, 0.2, 0.14, 1.25, 0.3], [4.1, 0.24, 0.09, 0.65, 0.7],
    [5.2, 0.2, 0.11, 0.95, 0.45]]) {
    addCrystal(surface, Math.cos(turn) * away, -Math.sin(turn) * away, radius, length, turn, lean);
  }
  return surface.finish();
}

const CRYSTAL_COLORS = ['#8ff3ff', '#d38cff', '#ff8fd8', '#a5ffb5'].map((c) => new THREE.Color(c));

const colorOfCrystal = (crystal) => CRYSTAL_COLORS[Math.floor(crystal.shade
  * CRYSTAL_COLORS.length)];

/** Glowing crystals along the walls: many in the crystal cave, some in the others. */
function findCrystals() {
  const random = createRandom(9);
  const things = [];
  for (const cave of WILD_CAVES) {
    const isCrystalCave = cave.name === 'Kristallhöhle';
    for (let i = 0; i < cave.points.length - 1; i += 1) {
      const [ax, az, width] = cave.points[i];
      const [bx, bz] = cave.points[i + 1];
      const length = Math.hypot(bx - ax, bz - az);
      const count = Math.round((isCrystalCave ? 0.45 : 0.08) * length);
      for (let k = 0; k < count; k += 1) {
        const part = random();
        if (cave.lengths[i] + part * length < 6) {
          continue;                     // not right at the entrance
        }
        const side = (random() < 0.5 ? -1 : 1) * width * (0.72 + 0.2 * random());
        const x = lerp(ax, bx, part) - ((bz - az) / length) * side;
        const z = lerp(az, bz, part) + ((bx - ax) / length) * side;
        const size = 0.6 + random() * 0.9;
        things.push({ x, y: lerp(cave.floors[i], cave.floors[i + 1], part), z,
          turn: random() * 6, size: [size, size, size], shade: random() });
      }
    }
  }
  return things;
}

const CRYSTALS = findCrystals();

/** The light of all crystals at a place in a cave, added to a color. */
function addCrystalLight(x, y, z, color) {
  for (const crystal of CRYSTALS) {
    const distance = Math.hypot(crystal.x - x, crystal.y + 0.7 - y, crystal.z - z);
    if (distance < 7) {
      const light = (0.5 * crystal.size[0] * (1 - distance / 7) ** 2) / (0.6 + distance * 0.25);
      const { r, g, b } = colorOfCrystal(crystal);
      color.r += r * light;
      color.g += g * light;
      color.b += b * light;
    }
  }
  for (const torch of TORCHES) {                                    // in the tomb, see pyramid.js
    const distance = Math.hypot(torch.x - x, torch.y - y, torch.z - z);
    if (distance < 11) {
      const light = (0.95 * (1 - distance / 11) ** 2) / (0.7 + distance * 0.2);
      color.r += light;
      color.g += 0.62 * light;
      color.b += 0.25 * light;
    }
  }
  return color;
}
