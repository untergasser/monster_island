/*
 * The shape of the island: how high the ground is everywhere, where the water is and where the
 * caves are. Only numbers, no pictures, so that tools can use it without a browser. North is -z,
 * east is +x. Lengths are in meters, the player is 1.7 m tall. The same seed always gives the
 * same island.
 */
'use strict';

const ISLAND_RADIUS = 1240;   // without the bays and capes of the coast
const GROUND_SIZE = 3328;     // the ground is a square of this size
const GROUND_WEST = -1664;    // x of its west edge
const GROUND_NORTH = -1964;   // z of its north edge: in the north the island reaches farther
const GROUND_CELL = 4;        // one triangle pair of the ground is so wide
const SEA_FLOOR = -40;
const SNOW_LINE = 262;        // above it, snow lies where the ground is not too steep
const TREE_LINE = 222;        // above it, no trees grow

/** The land in the north for the mountains: around a line from west to east at this z. */
const NORTH_LAND = { west: 0, east: 690, z: -1070, radius: 710 };
const ISLAND_MIDDLE = { x: 0, z: -310 };          // of the whole island, with that land

const VOLCANO = { x: -640, z: -560, rim: 300, floor: 150, foot: 520, craterRadius: 115 };

/** The peaks of the high mountains with snow: [x, z, height above the land]. From one to the next
    goes a ridge. Together they lie like a horseshoe around the high plateau, from the west over the
    north to the east. The south is open, there one walks up from the Bergsee. */
const SNOW_RANGE = [[-190, -860, 215], [-90, -1140, 270], [170, -1310, 300], [460, -1335, 320],
  [730, -1190, 300], [850, -910, 275], [915, -640, 225], [945, -410, 150]];

/** The high plateau in the middle of the mountains: a wide meadow, almost flat, on which the
    Neandertaler live. There is room for more monsters. */
const HIGHLAND = { x: 310, z: -895, halfWidth: 270, halfDepth: 155, level: 172 };

const DESERT = { x: -790, z: 330, radius: 470 };
const JUNGLE = { x: 820, z: 330, radius: 480 };
const CAVE_HILL = { x: -560, z: -60, radius: 160, height: 110 };

/** The pyramid in the desert: its middle, half its width, its height, and how high the ground
    around it is. The middle lies on a corner of the large triangles of the ground (see world.js),
    so that its sides are flat from far away too. Its stones and its door are in pyramid.js. */
const PYRAMID = { x: -704, z: 212, half: 48, height: 57.6, level: 12 };

/** Table mountains in the desert: flat on top, with steep walls of layered sandstone. */
const MESAS = [
  { x: -930, z: 210, radius: 70, height: 58 },
  { x: -700, z: 450, radius: 48, height: 40 },
  { x: -860, z: 560, radius: 34, height: 46 },
  { x: -560, z: 300, radius: 26, height: 30 },
];

/** Lakes: middle, radius of the shore and how deep they are. Their water is as high as the
    lowest land around them, see fillLakes(). */
const LAKES = [
  { name: 'Bergsee', x: 300, z: -470, radius: 105, depth: 11, seed: 3 },
  { name: 'Großer See', x: 200, z: 130, radius: 175, depth: 14, seed: 4 },
];

/** A high plain around the Bergsee: a wall of rock in the south and east, over which the river
    falls as a waterfall, and a gentle slope in the west, where one can walk up. */
const PLATEAU = { x: 300, z: -470, radius: 150, height: 26 };

/** The river: [x, z]. It begins in the Bergsee, falls as a waterfall down the wall of the high
    plain, flows through the Großer See and then through the jungle into the sea. The height of
    its water is computed in fillRiver(), its bends are rounded in roundRiver(). */
const RIVER = [
  [300, -440], [302, -385], [304, -360], [306, -352], [307, -344], [308, -336], [309, -328],
  [309, -320], [308, -312], [306, -290], [295, -240],
  [278, -190], [258, -140], [238, -95], [222, -48], [210, 0], [205, 60], [250, 150],
  [372, 190], [440, 222], [505, 210], [570, 250], [620, 320], [700, 340], [770, 300],
  [840, 300], [905, 350], [975, 345], [1045, 300], [1110, 300], [1190, 320], [1290, 340],
];

/** The flat meadow at the start. */
const START_FIELD = { x: 30, z: 1055, halfWidth: 46, halfLength: 48, level: 6 };

/** The runway beside the start, high above the beach: a flat strip from west to east, on which
    the airplane starts and lands (plane.js). */
const RUNWAY = { x: 190, z: 1143, halfWidth: 118, halfLength: 12, level: 14.4 };

/** Where the player begins: at the south end of the meadow, looking north. */
const START = { x: 30, z: 1095, heading: Math.PI };

const LAGOON = { x: 560, z: 920, radius: 80, depth: -4 };


// ----- Random numbers and noise -----

/** A number from 0 to 1 that only depends on the grid point and the seed. */
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Random numbers in a fixed order, from 0 to just below 1. */
function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (from, to, part) => from + (to - from) * part;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** 0 below edge0, 1 above edge1 and smooth in between. Works the other way round as well. */
function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Smooth noise from 0 to 1. Hills and valleys are about one unit apart. */
function valueNoise(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = lerp(hash(x0, y0, seed), hash(x0 + 1, y0, seed), sx);
  const bottom = lerp(hash(x0, y0 + 1, seed), hash(x0 + 1, y0 + 1, seed), sx);
  return lerp(top, bottom, sy);
}

/** Several layers of noise, each twice as fine and half as strong. From 0 to 1. */
function fractalNoise(x, y, seed, layers) {
  let sum = 0;
  let strength = 1;
  let total = 0;
  for (let layer = 0; layer < layers; layer += 1) {
    sum += strength * valueNoise(x, y, seed + layer * 17);
    total += strength;
    strength *= 0.5;
    x *= 2.03;
    y *= 2.03;
  }
  return sum / total;
}

/** Directions of the slopes at the grid points of perlinNoise(). */
const SLOPE_X = [];
const SLOPE_Y = [];
for (let k = 0; k < 16; k += 1) {
  SLOPE_X.push(Math.cos((k / 16) * Math.PI * 2));
  SLOPE_Y.push(Math.sin((k / 16) * Math.PI * 2));
}

/** Smooth noise from about -1 to 1 without the square look of valueNoise(): every grid point
    has a slope instead of a height (Perlin noise). */
function perlinNoise(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = (hash(x0, y0, seed) * 16) | 0;
  const b = (hash(x0 + 1, y0, seed) * 16) | 0;
  const c = (hash(x0, y0 + 1, seed) * 16) | 0;
  const d = (hash(x0 + 1, y0 + 1, seed) * 16) | 0;
  const top = lerp(SLOPE_X[a] * fx + SLOPE_Y[a] * fy, SLOPE_X[b] * (fx - 1) + SLOPE_Y[b] * fy, u);
  const bottom = lerp(SLOPE_X[c] * fx + SLOPE_Y[c] * (fy - 1),
    SLOPE_X[d] * (fx - 1) + SLOPE_Y[d] * (fy - 1), u);
  return 1.4 * lerp(top, bottom, v);
}

/** Several layers of Perlin noise, each finer and weaker, turned against each other. About -1
    to 1. */
function perlinFractal(x, y, seed, layers) {
  let sum = 0;
  let strength = 1;
  let total = 0;
  for (let layer = 0; layer < layers; layer += 1) {
    sum += strength * perlinNoise(x, y, seed + layer * 19);
    total += strength;
    strength *= 0.5;
    const turnedX = 1.6 * x - 1.2 * y;
    y = 1.2 * x + 1.6 * y;
    x = turnedX;
  }
  return sum / total;
}

/** Mountain ridges: sharp crests that branch like the ridges of real mountains, smooth valleys
    between them. Finer layers count most on the crests (ridged noise after Musgrave). 0 to 1. */
function ridgedFractal(x, y, seed, layers) {
  let sum = 0;
  let strength = 1;
  let total = 0;
  let weight = 1;
  for (let layer = 0; layer < layers; layer += 1) {
    let signal = 1 - Math.abs(perlinNoise(x, y, seed + layer * 29));
    signal *= signal * weight;
    weight = clamp(signal * 2, 0, 1);
    sum += strength * signal;
    total += strength;
    strength *= 0.5;
    const turnedX = 1.6 * x - 1.2 * y;
    y = 1.2 * x + 1.6 * y;
    x = turnedX;
  }
  return sum / total;
}

/** Distance of a point from the line between a and b, all on the ground (x, z). */
function distanceToLine(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const part = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - ax - part * dx, z - az - part * dz);
}


// ----- Land, sea and the regions of the island -----

/** The smaller one of two numbers, but with a round corner where they are equal: it begins where
    they are so far apart. */
function softMin(a, b, round) {
  if (round <= 0) {
    return Math.min(a, b);
  }
  const share = clamp(0.5 + (0.5 * (b - a)) / round, 0, 1);
  return lerp(b, a, share) - round * share * (1 - share);
}

const softMax = (a, b, round) => -softMin(-a, -b, round);

/** How many meters a place is behind the coast, negative in the sea, with bays and capes. The land
    for the mountains is a second round piece in the north, which has grown together with the first
    one. */
function insideOfCoast(x, z) {
  const angle = Math.atan2(z, x);
  const shape = 90 * Math.sin(2 * angle + 0.6) + 60 * Math.sin(3 * angle + 2.1);
  const coast = 320 * (fractalNoise(x * 0.00175, z * 0.00175, 7, 3) - 0.5);
  const toMiddle = Math.hypot(x, z) - shape;
  const { west, east, z: northZ, radius } = NORTH_LAND;
  const toNorth = Math.hypot(x - clamp(x, west, east), z - northZ) + ISLAND_RADIUS - radius;
  return ISLAND_RADIUS - 150 - softMin(toMiddle, toNorth, 160) - coast;
}

/** 1 in the middle of a region, 0 outside, with a wavy border. */
function regionShare(region, x, z, seed) {
  const toMiddle = Math.hypot(x - region.x, z - region.z);
  if (toMiddle > region.radius * 1.2) {
    return 0;                             // so far out the waves of the border do not reach
  }
  const wave = 0.35 * region.radius * (fractalNoise(x * 0.004, z * 0.004, seed, 3) - 0.5);
  return smoothstep(region.radius, region.radius * 0.55, toMiddle + wave);
}

const desertShare = (x, z) => regionShare(DESERT, x, z, 81);
const jungleShare = (x, z) => regionShare(JUNGLE, x, z, 83);

/** Where the forest of the middle is: much in the west and north, patches elsewhere. Not in the
    desert or the jungle, which have their own plants. */
function forestShare(x, z) {
  const west = smoothstep(150, -450, x) * 0.75;
  const patches = smoothstep(0.52, 0.68, fractalNoise(x * 0.005, z * 0.005, 23, 3));
  const share = clamp(west + patches, 0, 1);
  return share * (1 - desertShare(x, z)) * (1 - jungleShare(x, z));
}


// ----- Height of the ground -----

/** The cone of the volcano with its crater and gullies, 0 far away. */
function volcanoHeight(x, z) {
  const dx = x - VOLCANO.x;
  const dz = z - VOLCANO.z;
  const distance = Math.hypot(dx, dz);
  if (distance > VOLCANO.foot) {
    return 0;
  }
  const { rim, floor, foot, craterRadius } = VOLCANO;
  const around = Math.atan2(dz, dx);
  // The rim is not equally high everywhere
  const rimHeight = rim * (0.94 + 0.12 * fractalNoise(Math.cos(around) * 2 + 5,
    Math.sin(around) * 2 + 5, 91, 2));
  const slope = 1 - smoothstep(craterRadius, foot, distance);
  // Gullies run down the slope, where lava and rain have flowed
  const gully = ridgedFractal(Math.cos(around) * 5 + distance * 0.004,
    Math.sin(around) * 5 + distance * 0.003, 93, 3);
  const outside = rimHeight * Math.pow(slope, 1.35) * (1 - 0.07 * (1 - gully) * slope);
  const inside = lerp(floor, rimHeight, smoothstep(craterRadius - 45, craterRadius, distance));
  return distance < craterRadius ? inside : outside;
}

const FLANK = 2.1;            // the mountains are so many times as wide as they are high
const SADDLE = 55;            // meters: the ridge between two peaks is so much lower
const PEAK = 38;              // meters: so far the tip of a peak stands out of its ridge ...
const PEAK_WIDTH = 130;       // ... and so wide it is there, from its middle

/** The bare shape of the snowy mountains: from every ridge the flanks fall evenly, so that one can
    walk there almost everywhere. */
function mountainShape(x, z) {
  let height = 0;
  for (let i = 0; i < SNOW_RANGE.length - 1; i += 1) {
    const [ax, az, aTop] = SNOW_RANGE[i];
    const [bx, bz, bTop] = SNOW_RANGE[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const part = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const distance = Math.hypot(x - ax - part * dx, z - az - part * dz);
    const top = lerp(aTop, bTop, part) - SADDLE * Math.sin(Math.PI * part) ** 2;
    const share = 1 - distance / (FLANK * top);
    if (share > 0) {
      height = Math.max(height, top * Math.pow(share, 1.2));
    }
  }
  for (const [peakX, peakZ] of SNOW_RANGE) {
    const share = 1 - Math.hypot(x - peakX, z - peakZ) / PEAK_WIDTH;
    height += PEAK * Math.max(0, share) ** 1.2;
  }
  return height;
}

/** How many meters a place is outside of the edge of the high plateau, negative on it. */
function outsideOfHighland(x, z) {
  const dx = x - HIGHLAND.x;
  const dz = z - HIGHLAND.z;
  const reach = Math.hypot(dx / HIGHLAND.halfWidth, dz / HIGHLAND.halfDepth);     // 1 at its edge
  const wave = 0.16 * perlinNoise(x * 0.008, z * 0.008, 57);
  return (reach + wave - 1) * (Math.hypot(dx, dz) / Math.max(reach, 0.01));
}

/** The high plateau is almost flat. From its edge the land goes only gently up to the peaks and
    down to the Bergsee. outside: meters from its edge, 0 on it. */
function shapeHighland(height, x, z, outside) {
  const level = HIGHLAND.level + 5 * perlinFractal(x * 0.009, z * 0.009, 58, 2);
  const round = Math.min(40, outside * 0.4);
  const highest = softMin(height, level + 0.8 * outside, round);
  return softMax(highest, level - 0.45 * outside, round);
}

/** Puts the mountains with the high plateau on the land. inland: meters behind the coast. */
function addMountains(height, x, z, inland) {
  if (x < -720 || z > -60) {
    return height;                        // far away from them
  }
  // Bent coordinates, so that the ridges do not run straight
  const bentX = x + 80 * perlinFractal(x * 0.0024, z * 0.0024, 51, 2);
  const bentZ = z + 80 * perlinFractal(x * 0.0024, z * 0.0024, 52, 2);
  const mountain = mountainShape(bentX, bentZ);
  // Behind the coast they begin only gently
  const gentle = softMin(height + mountain, 4 + 0.8 * softMax(0, inland + 50, 90), 40);
  height = lerp(height, gentle, smoothstep(0, 50, mountain));
  const outside = Math.max(0, outsideOfHighland(x, z));
  if (outside < 500) {
    height = shapeHighland(height, x, z, outside);
  }
  // Small valleys and ribs run down the flanks, but not over the plateau
  const strength = smoothstep(0, 110, mountain) * smoothstep(0, 110, outside)
    * smoothstep(0, 250, inland);
  if (strength > 0) {
    const valleys = perlinFractal(bentX * 0.0048, bentZ * 0.0048, 3, 2);
    const ribs = ridgedFractal(bentX * 0.011, bentZ * 0.011, 7, 2) - 0.5;
    const bumps = perlinFractal(x * 0.032, z * 0.032, 9, 2);
    height += strength * (24 * valleys + 11 * ribs + 2.5 * bumps);
  }
  return height;
}

/** Dunes in the desert: long waves across the wind from the west, gentle on the side of the
    wind and steep on the other side. */
function duneHeight(x, z) {
  const bend = 70 * fractalNoise(x * 0.004, z * 0.004, 41, 2);
  const wave = (x * 0.93 + z * 0.37 + bend) / 42;
  const t = wave - Math.floor(wave);
  const profile = t < 0.78 ? smoothstep(0, 0.78, t) : smoothstep(1, 0.78, t);
  const size = 0.35 + 0.65 * fractalNoise(x * 0.007, z * 0.007, 43, 2);
  return 8 * profile * size;
}

/** The table mountains of the desert: steep walls, a ledge and loose stones at their foot. */
function mesaHeight(x, z) {
  let height = 0;
  for (const mesa of MESAS) {
    const dx = x - mesa.x;
    const dz = z - mesa.z;
    const reach = mesa.radius * 1.4 + 60;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) {
      continue;
    }
    const around = Math.atan2(dz, dx);
    const edge = mesa.radius * (0.75 + 0.5 * fractalNoise(Math.cos(around) * 1.8 + mesa.x,
      Math.sin(around) * 1.8, 97, 3));
    const distance = Math.hypot(dx, dz);
    const wall = smoothstep(edge + 7, edge - 1, distance);
    const ledge = 0.38 * smoothstep(edge + 26, edge + 16, distance);
    const scree = 0.22 * smoothstep(edge + 48, edge + 8, distance);
    height = Math.max(height, mesa.height * Math.max(wall, ledge, scree));
  }
  return height;
}

/** The high plain around the Bergsee, 0 outside of it. */
function plateauHeight(x, z) {
  const dx = x - PLATEAU.x;
  const dz = z - PLATEAU.z;
  const distance = Math.hypot(dx, dz);
  if (distance > PLATEAU.radius * 1.2 + 80) {
    return 0;
  }
  const around = Math.atan2(dz, dx);
  const edge = PLATEAU.radius * (0.9 + 0.2 * fractalNoise(Math.cos(around) * 2 + 3,
    Math.sin(around) * 2 + 3, 73, 3));
  const west = smoothstep(0.2, -0.9, Math.cos(around));
  const soft = lerp(5, 70, west);
  return PLATEAU.height * smoothstep(edge + soft, edge - soft, distance);
}

/** The natural ground, before lakes, the river, the runway and the caves change it. */
function naturalHeight(x, z) {
  const inland = insideOfCoast(x, z);
  const land = smoothstep(-250, 70, inland);
  if (land === 0 && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) > VOLCANO.foot) {
    return SEA_FLOOR;                     // far out in the sea
  }
  const desert = desertShare(x, z);
  const jungle = jungleShare(x, z);
  let height = lerp(SEA_FLOOR, 3, land);
  // The land rises slowly toward the mountains in the north, and behind them it falls to the sea
  height += land * 55 * smoothstep(500, -700, z) * smoothstep(-1800, -1150, z) * (1 - desert);
  const hills = 0.5 + 0.5 * perlinFractal(x * 0.0035, z * 0.0035, 11, 5);
  height += land * 34 * hills * (1 - 0.7 * desert) * (1 - 0.65 * jungle);
  if (desert > 0) {
    height += land * desert * (duneHeight(x, z) + mesaHeight(x, z));
  }
  height += land * plateauHeight(x, z);
  height = addMountains(height, x, z, inland);

  // A round hill in the west for a cave
  const hill = Math.hypot(x - CAVE_HILL.x, z - CAVE_HILL.z);
  height += land * CAVE_HILL.height * Math.pow(1 - smoothstep(0, CAVE_HILL.radius, hill), 1.6);

  // The volcano is higher than everything around it
  height = Math.max(height, volcanoHeight(x, z) + lerp(SEA_FLOOR, 0, land));

  // The lagoon and its channel to the sea
  const toLagoon = Math.hypot(x - LAGOON.x, z - LAGOON.z);
  const channel = distanceToLine(x, z, LAGOON.x, LAGOON.z, LAGOON.x + 120, LAGOON.z + 380);
  const water = Math.max(smoothstep(LAGOON.radius + 30, LAGOON.radius - 10, toLagoon),
    smoothstep(26, 8, channel));
  height = lerp(height, Math.min(height, LAGOON.depth), water);
  return height;
}


// ----- Lakes and the river -----

/** The shore of a lake: how far it is from the middle of the lake in a direction. */
function lakeShore(lake, around) {
  const wave = fractalNoise(Math.cos(around) * 1.7 + 10, Math.sin(around) * 1.7 + 10,
    lake.seed * 7, 3);
  return lake.radius * (0.78 + 0.44 * wave);
}

/** How far a place is from the shore of a lake: negative in the lake. */
function outsideOfLake(lake, x, z) {
  const dx = x - lake.x;
  const dz = z - lake.z;
  return Math.hypot(dx, dz) - lakeShore(lake, Math.atan2(dz, dx));
}

/** How far a place is from the nearest shore of all lakes: negative in a lake. */
function outsideOfLakes(x, z) {
  return Math.min(...LAKES.map((lake) => outsideOfLake(lake, x, z)));
}

/** How much a lake shapes the land: 1 in the lake and at its shore, 0 from 90 m on. */
function shareOfLake(outside) {
  return smoothstep(90, 8, outside);
}

/** How high the ground is above the water at a shore. It rises evenly through the edge of the
    water, so that the shoreline gets smooth. outside: meters from the edge, negative in the
    water. */
function shoreHeight(outside) {
  return 0.25 * clamp(outside, -2, 3);
}

/** Makes the bowls of the lakes: deep in the middle, a flat shore, then the land around. */
function shapeLakes(height, x, z) {
  for (const lake of LAKES) {
    const reach = lake.radius * 1.25 + 100;
    if (Math.abs(x - lake.x) > reach || Math.abs(z - lake.z) > reach) {
      continue;
    }
    const outside = outsideOfLake(lake, x, z);
    const toMiddle = Math.hypot(x - lake.x, z - lake.z);
    const inside = -outside / (toMiddle - outside);          // 0 at the shore, 1 in the middle
    const wanted = lake.level + shoreHeight(outside) + 0.06 * Math.max(outside - 3, 0)
      - lake.depth * smoothstep(0, 0.65, inside);
    height = lerp(height, wanted, shareOfLake(outside));
  }
  return height;
}

/** Every lake is filled up to just below the lowest land around it. */
function fillLakes() {
  for (const lake of LAKES) {
    let lowest = Infinity;
    for (let k = 0; k < 120; k += 1) {
      const around = (k / 120) * Math.PI * 2;
      const shore = lakeShore(lake, around) + 14;
      lowest = Math.min(lowest, naturalHeight(lake.x + Math.cos(around) * shore,
        lake.z + Math.sin(around) * shore));
    }
    lake.level = lowest - 1.2;
  }
}
fillLakes();

/** Rounds the bends of the river: every corner is cut off three times (Chaikin's way). */
function roundRiver() {
  for (let round = 0; round < 3; round += 1) {
    const rounder = [RIVER[0]];
    for (let i = 0; i < RIVER.length - 1; i += 1) {
      const a = RIVER[i];
      const b = RIVER[i + 1];
      rounder.push(a.map((value, k) => 0.75 * value + 0.25 * b[k]));
      rounder.push(a.map((value, k) => 0.25 * value + 0.75 * b[k]));
    }
    rounder.push(RIVER.at(-1));
    RIVER.splice(0, RIVER.length, ...rounder);
  }
}
roundRiver();

const LAKE_MOUTH = 10;        // so near to a lake the river is as high as the lake
const SEA_MOUTH = 100;        // the last meters of the river are as high as the sea

/** The height of the water at every point of the river. In a lake it is as high as the lake.
    From one lake to the next it flows a little below the land: over the wall of the high plain
    and down the slope to the Großer See it is a waterfall. From the last lake on it falls evenly
    to the sea. It never rises. */
function fillRiver() {
  const lakes = RIVER.map(([x, z]) =>
    LAKES.find((lake) => outsideOfLake(lake, x, z) < LAKE_MOUTH));
  const ways = [0];                       // how far it is along the river to every point
  for (let i = 1; i < RIVER.length; i += 1) {
    ways.push(ways[i - 1] + Math.hypot(RIVER[i][0] - RIVER[i - 1][0],
      RIVER[i][1] - RIVER[i - 1][1]));
  }
  const last = lakes.findLastIndex((lake) => lake !== undefined);
  const toSea = ways.at(-1) - SEA_MOUTH - ways[last];
  let level = Infinity;
  for (let i = 0; i < RIVER.length; i += 1) {
    const [x, z] = RIVER[i];
    if (lakes[i] !== undefined) {
      level = lakes[i].level;
    } else {
      const land = naturalHeight(x, z);
      level = Math.min(level, land - 2.5, shapeLakes(land, x, z) - 1.2);
      if (i > last) {
        level = Math.min(level, lerp(lakes[last].level, 0, (ways[i] - ways[last]) / toSea));
      }
      const nextLake = lakes.slice(i).find((lake) => lake !== undefined);
      level = Math.max(level, nextLake === undefined ? 0 : nextLake.level);
    }
    RIVER[i][2] = level;
  }
}
fillRiver();

/** The river cells: which segments of the river can be near which square of 32 m. */
const RIVER_CELL = 32;
const RIVER_REACH = 80;       // the valley of the river is so wide on each side
const riverIndex = new Map();
for (let i = 0; i < RIVER.length - 1; i += 1) {
  const [ax, az] = RIVER[i];
  const [bx, bz] = RIVER[i + 1];
  const reach = RIVER_REACH + RIVER_CELL;
  for (let cellZ = Math.floor((Math.min(az, bz) - reach) / RIVER_CELL);
    cellZ <= Math.floor((Math.max(az, bz) + reach) / RIVER_CELL); cellZ += 1) {
    for (let cellX = Math.floor((Math.min(ax, bx) - reach) / RIVER_CELL);
      cellX <= Math.floor((Math.max(ax, bx) + reach) / RIVER_CELL); cellX += 1) {
      // From the middle of a square to its corners it is 0.71 times its side
      const away = distanceToLine((cellX + 0.5) * RIVER_CELL, (cellZ + 0.5) * RIVER_CELL, ax, az,
        bx, bz);
      if (away > RIVER_REACH + 0.71 * RIVER_CELL) {
        continue;
      }
      const key = cellX * 1000 + cellZ;
      if (!riverIndex.has(key)) {
        riverIndex.set(key, []);
      }
      riverIndex.get(key).push(i);
    }
  }
}

/** The river at the point of it nearest to x, z: distance, height of the water, width, depth
    and the direction in which it flows. null if the river is far away. */
function riverAt(x, z) {
  const key = Math.floor(x / RIVER_CELL) * 1000 + Math.floor(z / RIVER_CELL);
  const segments = riverIndex.get(key);
  if (segments === undefined) {
    return null;
  }
  let i = -1;                             // the nearest segment
  let least = Infinity;
  for (const k of segments) {
    const from = RIVER[k];
    const to = RIVER[k + 1];
    const wayX = to[0] - from[0];
    const wayZ = to[1] - from[1];
    const share = clamp(((x - from[0]) * wayX + (z - from[1]) * wayZ)
      / (wayX * wayX + wayZ * wayZ), 0, 1);
    const awayX = x - from[0] - share * wayX;
    const awayZ = z - from[1] - share * wayZ;
    const squared = awayX * awayX + awayZ * awayZ;
    if (squared < least) {
      least = squared;
      i = k;
    }
  }
  const [ax, az] = RIVER[i];
  const dx = RIVER[i + 1][0] - ax;
  const dz = RIVER[i + 1][1] - az;
  const part = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  const distance = Math.hypot(x - ax - part * dx, z - az - part * dz);
  if (distance > RIVER_REACH) {
    return null;
  }
  const along = (i + part) / (RIVER.length - 1);
  const length = Math.sqrt(dx * dx + dz * dz);
  return {
    distance,
    level: lerp(RIVER[i][2], RIVER[i + 1][2], part),
    width: lerp(12, 24, along),
    depth: lerp(2.2, 3.2, along),
    flowX: dx / length,
    flowZ: dz / length,
    along,
  };
}

/** The ground of the river bed and its shores: deepest in the middle of the river. */
function riverBed(river) {
  const half = river.width / 2;
  const across = river.distance / half;
  return river.level + shoreHeight(river.distance - half)
    - river.depth * Math.max(0, 1 - across * across);
}

/** The valley of the river: banks a little above the water, then the land around. river: the
    river near this place, see riverAt(), or null. Near a lake, the lake shapes the land. At the
    coast the valley only goes down, or a wall of sand would close the mouth of the river. */
function shapeRiverValley(height, river, x, z) {
  if (river === null) {
    return height;
  }
  const half = river.width / 2;
  const bank = river.level + 0.7 + Math.max(river.distance - half, 0) * 0.12;
  const wanted = lerp(Math.min(height, bank), bank, smoothstep(0.5, 3, height));
  return lerp(height, wanted, smoothstep(half + 70, half + 5, river.distance)
    * (1 - shareOfLake(outsideOfLakes(x, z))));
}

/** The river cuts its bed into the land, also at the lakes, so that the water can flow in and
    out. */
function cutRiverBed(height, river) {
  if (river === null || river.distance > river.width / 2 + 3) {
    return height;
  }
  return Math.min(height, riverBed(river));
}


// ----- The meadow at the start and the runway -----

/** How far a point is inside a rectangle with round corners: negative inside. */
function outsideOfBox(x, z, box, round) {
  const dx = Math.abs(x - box.x) - (box.halfWidth - round);
  const dz = Math.abs(z - box.z) - (box.halfLength - round);
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - round;
}

/** The runway is flat, and so is the grass beside it. */
function shapeRunway(height, x, z) {
  return lerp(height, RUNWAY.level, smoothstep(26, 2, outsideOfBox(x, z, RUNWAY, 4)));
}

/** On the runway, beside it and where the airplane comes down at both of its ends nothing may
    stand in the way. */
function isInFlightWay(x, z) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.halfWidth + 110 && Math.abs(z - RUNWAY.z) < 22;
}

/** The meadow at the start is flat. */
function shapeStartField(height, x, z) {
  return lerp(height, START_FIELD.level, smoothstep(60, 2, outsideOfBox(x, z, START_FIELD, 30)));
}


// ----- Water everywhere -----

const LAKE_EDGE = 6;          // the water of a lake ends so far behind its shore, below the land

/** The lake whose water is at x, z, or null. */
function lakeAt(x, z) {
  for (const lake of LAKES) {
    const isNear = Math.abs(x - lake.x) < lake.radius * 1.3
      && Math.abs(z - lake.z) < lake.radius * 1.3;
    if (isNear && outsideOfLake(lake, x, z) < LAKE_EDGE) {
      return lake;
    }
  }
  return null;
}

/** The lava in the crater of the volcano: how high it stands at the wall, and how much higher in
    the middle. It only rises during an eruption, see volcano.js. */
const craterLava = { level: -Infinity, dome: 0 };

function lavaLevel(x, z) {
  const share = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) / VOLCANO.craterRadius;
  return share < 1 ? craterLava.level + craterLava.dome * (1 - share * share) : -Infinity;
}

/** The height of the water surface at x, z: of a lake, the river or the sea. Where the ground is
    higher, there is no water. */
function waterLevel(x, z) {
  const lake = lakeAt(x, z);
  if (lake !== null) {
    return lake.level;
  }
  const river = riverAt(x, z);
  if (river !== null && river.distance < river.width / 2 + 3) {
    return river.level;
  }
  return Math.max(0, lavaLevel(x, z));                    // one floats on lava as on water
}

/** Dry land: the ground is above the water. */
function isDry(x, z, margin = 0.3) {
  return groundHeight(x, z) > waterLevel(x, z) + margin;
}


// ----- Caves: tunnels with a flat floor and a round roof -----

/** A cave is a chain of points: place on the ground, half the width and the height of the roof.
    The first point is the entrance. A cave that is open at its end comes out somewhere else.
    The ways were found by a search, so that there is always enough rock above them. */
const CAVES = [
  {
    name: 'Kristallhöhle',
    isOpenAtEnd: false,
    points: [
      [368, -580, 4, 6], [375, -594, 4, 6], [373, -609, 4.5, 6.5], [368, -625, 5, 7],
      [368, -640, 5, 7], [380, -650, 6, 8], [392, -659, 9, 10], [401, -672, 11, 12],
      [403, -687, 10, 11], [401, -695, 7, 8],
    ],
  },
  {
    name: 'Höhle im Hügel',
    isOpenAtEnd: false,
    points: [
      [-637, -91, 4, 5.5], [-622, -88, 4, 5.5], [-606, -85, 4.5, 6], [-590, -81, 6, 7],
      [-575, -76, 8, 9], [-560, -72, 8, 9], [-548, -65, 5, 6],
    ],
  },
  {
    name: 'Tunnel zum Vulkan',
    isOpenAtEnd: true,
    points: [
      [-460, -420, 4.5, 6], [-480, -440, 4.5, 6], [-500, -460, 4.5, 6], [-520, -480, 4.5, 6],
      [-540, -500, 5, 6.5], [-560, -515, 5, 6.5], [-575, -527, 5, 6.5], [-590, -538, 4.5, 6],
      [-600, -545, 4.5, 6],
    ],
  },
  {
    name: 'Grab der Mumie',
    isOpenAtEnd: false,
    isTomb: true,                         // hewn into the pyramid, only the Mumie lives there
    points: [
      [PYRAMID.x, PYRAMID.z + 44, 3, 5], [PYRAMID.x, PYRAMID.z + 34, 3, 5],
      [PYRAMID.x, PYRAMID.z + 24, 3, 5], [PYRAMID.x, PYRAMID.z + 15, 3.4, 5.5],
      [PYRAMID.x, PYRAMID.z + 8, 7.5, 8], [PYRAMID.x, PYRAMID.z, 10, 10.5],
      [PYRAMID.x, PYRAMID.z - 9, 9, 9.5],
    ],
  },
];

/** The caves in the mountains and hills, where monsters live: all but the tomb. */
const WILD_CAVES = CAVES.filter((cave) => !cave.isTomb);

const ROCK_LENGTH = 40;       // so far a rock wall covers the start of every cave
const PORTAL = 4;             // the tunnel reaches this far out of the rock, see withPortals()

/** The ground before the caves are dug: lakes, river, meadow and runway included. */
function landscapeHeight(x, z) {
  const river = riverAt(x, z);
  let height = shapeLakes(naturalHeight(x, z), x, z);
  height = shapeRiverValley(height, river, x, z);
  height = cutRiverBed(height, river);
  return shapePyramid(shapeRunway(shapeStartField(height, x, z), x, z), x, z);
}

/** The pyramid stands on flat ground, with four even sides. */
function shapePyramid(height, x, z) {
  const { half, level } = PYRAMID;
  const out = Math.max(Math.abs(x - PYRAMID.x), Math.abs(z - PYRAMID.z));
  if (out > half + 70) {
    return height;
  }
  return lerp(level, height, smoothstep(half + 14, half + 70, out))
    + PYRAMID.height * Math.max(0, 1 - out / half);
}

/** Floor heights: closed caves go down a little, the tunnel rises evenly to its other end. */
function placeCaves() {
  for (const cave of CAVES) {
    const lengths = [0];
    for (let i = 1; i < cave.points.length; i += 1) {
      const [ax, az] = cave.points[i - 1];
      const [bx, bz] = cave.points[i];
      lengths.push(lengths[i - 1] + Math.hypot(bx - ax, bz - az));
    }
    const total = lengths.at(-1);
    const [x, z] = cave.points[0];
    const entrance = cave.isTomb ? PYRAMID.level : landscapeHeight(x, z);
    const [ex, ez] = cave.points.at(-1);
    const exit = cave.isOpenAtEnd ? landscapeHeight(ex, ez) : entrance - 0.03 * total;
    cave.lengths = lengths;
    cave.floors = lengths.map((length) => lerp(entrance, exit, length / total));
    // A box around the cave, so that far places can skip it quickly
    const xs = cave.points.map((point) => point[0]);
    const zs = cave.points.map((point) => point[1]);
    cave.box = [Math.min(...xs) - 70, Math.max(...xs) + 70, Math.min(...zs) - 70,
      Math.max(...zs) + 70];
  }
}
placeCaves();

/** Is x, z near this cave? */
const isNearCave = (cave, x, z) => x > cave.box[0] && x < cave.box[1] && z > cave.box[2]
  && z < cave.box[3];

// Flat places in front of the cave entrances, so that one can walk in
const DOOR_WAY = 7;           // meters from the entrance to the middle of its flat place
const FLAT_PLACES = [];
for (const cave of CAVES) {
  const openings = [[cave.points[0], cave.points[1], cave.floors[0]]];
  if (cave.isOpenAtEnd) {
    openings.push([cave.points.at(-1), cave.points.at(-2), cave.floors.at(-1)]);
  }
  for (const [[x, z], [nextX, nextZ], floor] of openings) {
    const way = Math.hypot(nextX - x, nextZ - z);
    FLAT_PLACES.push({ x: x - (DOOR_WAY * (nextX - x)) / way,
      z: z - (DOOR_WAY * (nextZ - z)) / way,
      radius: 8, height: floor, cave });
  }
}

/** Raises the ground over the first meters of every cave, so that its entrance is in a wall.
    The same at the other end of a cave that is open there. */
function rockOverEntrance(x, z, height) {
  for (const cave of WILD_CAVES) {
    if (!isNearCave(cave, x, z)) {
      continue;
    }
    const total = cave.lengths.at(-1);
    for (let i = 0; i < cave.points.length - 1; i += 1) {
      const [ax, az, width, roof] = cave.points[i];
      const [bx, bz] = cave.points[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      const part = ((x - ax) * dx + (z - az) * dz) / (length * length);
      if (part < -0.3 || part > 1.3) {
        continue;
      }
      const along = cave.lengths[i] + part * length;
      const fromOpening = cave.isOpenAtEnd ? Math.min(along, total - along) : along;
      if (fromOpening > ROCK_LENGTH + 10) {
        continue;
      }
      const side = Math.hypot(x - ax - clamp(part, 0, 1) * dx, z - az - clamp(part, 0, 1) * dz);
      // A crag, highest above the tunnel, with an uneven outline
      const wider = 14 * fractalNoise(x * 0.09, z * 0.09, 61, 2);
      const higher = 7 * smoothstep(width + 14, 0, side)
        + 16 * Math.max(0, fractalNoise(x * 0.1, z * 0.1, 62, 2) - 0.35);
      const needed = lerp(cave.floors[i], cave.floors[i + 1], clamp(part, 0, 1)) + roof + 6
        + higher;
      const weight = smoothstep(0, 3, fromOpening)
        * smoothstep(width + 16 + wider, width + 5 + wider, side)
        * smoothstep(ROCK_LENGTH + 10, ROCK_LENGTH, fromOpening);
      height = Math.max(height, lerp(height, needed, weight));
    }
  }
  return height;
}

/** The points of a cave for its picture: at every opening the tunnel reaches PORTAL meters out
    of the rock, so that no slope hangs in front of the opening. Returns points and floors. */
function withPortals(cave) {
  const points = [...cave.points];
  const floors = [...cave.floors];
  const ends = cave.isOpenAtEnd ? ['start', 'end'] : ['start'];
  for (const end of ends) {
    const [x, z, width, roof] = end === 'start' ? points[0] : points.at(-1);
    const [nextX, nextZ] = end === 'start' ? points[1] : points.at(-2);
    const length = Math.hypot(nextX - x, nextZ - z);
    const portal = [x - ((nextX - x) / length) * PORTAL, z - ((nextZ - z) / length) * PORTAL,
      width, roof];
    if (end === 'start') {
      points.unshift(portal);
      floors.unshift(floors[0]);
    } else {
      points.push(portal);
      floors.push(floors.at(-1));
    }
  }
  return { points, floors };
}

/** The way through the side of the pyramid, up to where its tomb begins. */
function isInTombDoor(x, z) {
  return Math.abs(x - PYRAMID.x) < 5 && z > PYRAMID.z + PYRAMID.half - 4.1
    && z < PYRAMID.z + PYRAMID.half + 1;
}

/** The ground everywhere, computed exactly: flat places before the caves and rock walls around
    their entrances included. The game uses the faster groundHeight(). */
function exactHeight(x, z) {
  let height = landscapeHeight(x, z);
  if (isInTombDoor(x, z)) {
    height = PYRAMID.level;
  }
  for (const flat of FLAT_PLACES) {
    const dx = x - flat.x;
    const dz = z - flat.z;
    const isFar = Math.abs(dx) > flat.radius + 14 || Math.abs(dz) > flat.radius + 14;
    if (isFar || flat.cave.isTomb) {
      continue;
    }
    const share = smoothstep(flat.radius + 14, flat.radius, Math.hypot(dx, dz));
    height = lerp(height, flat.height, share);
  }
  return rockOverEntrance(x, z, height);
}


// ----- The heights on a grid, computed once -----

const GRID_COUNT = GROUND_SIZE / GROUND_CELL + 1;     // corners along each side of the ground
let heightGrid = null;

/** Computes the height at every corner of the ground triangles. After this, groundHeight()
    reads the heights from the grid, which is much faster. */
function measureGround() {
  const heights = new Float32Array(GRID_COUNT * GRID_COUNT);
  for (let row = 0; row < GRID_COUNT; row += 1) {
    for (let column = 0; column < GRID_COUNT; column += 1) {
      const x = GROUND_WEST + column * GROUND_CELL;
      const z = GROUND_NORTH + row * GROUND_CELL;
      heights[row * GRID_COUNT + column] = exactHeight(x, z);
    }
  }
  heightGrid = heights;
  return heights;
}

/** The height of the ground as it is drawn: on the triangle between the corners around x, z. */
function surfaceHeight(x, z) {
  const gridX = (x - GROUND_WEST) / GROUND_CELL;
  const gridZ = (z - GROUND_NORTH) / GROUND_CELL;
  const column = clamp(Math.floor(gridX), 0, GRID_COUNT - 2);
  const row = clamp(Math.floor(gridZ), 0, GRID_COUNT - 2);
  const across = clamp(gridX - column, 0, 1);       // from 0 to 1 inside the square
  const down = clamp(gridZ - row, 0, 1);
  const corner = row * GRID_COUNT + column;
  const here = heightGrid[corner];
  const right = heightGrid[corner + 1];
  const below = heightGrid[corner + GRID_COUNT];
  const rightBelow = heightGrid[corner + GRID_COUNT + 1];
  // Every square is cut into two triangles by the line from its right to its lower corner
  if (across + down <= 1) {
    return here + (right - here) * across + (below - here) * down;
  }
  return rightBelow + (below - rightBelow) * (1 - across) + (right - rightBelow) * (1 - down);
}

/** The ground everywhere. Before measureGround() it is computed exactly, afterwards it is read
    from the grid, the same as it is drawn. */
function groundHeight(x, z) {
  return heightGrid === null ? exactHeight(x, z) : surfaceHeight(x, z);
}

/** How steep the ground is at a corner of the grid: 0 flat, 1 vertical. */
function gridSteepness(column, row) {
  const at = (c, r) => heightGrid[clamp(r, 0, GRID_COUNT - 1) * GRID_COUNT
    + clamp(c, 0, GRID_COUNT - 1)];
  const dx = at(column + 1, row) - at(column - 1, row);
  const dz = at(column, row + 1) - at(column, row - 1);
  const across = 2 * GROUND_CELL;
  return 1 - across / Math.hypot(dx, across, dz);
}

/** How steep the ground is: 0 flat, 1 vertical. */
function steepness(x, z) {
  const step = 2;
  const dx = groundHeight(x + step, z) - groundHeight(x - step, z);
  const dz = groundHeight(x, z + step) - groundHeight(x, z - step);
  const up = 2 * step;
  return 1 - up / Math.hypot(dx, up, dz);
}


// ----- Where one is in a cave -----

/** Where a place is in a cave: the cave, the segment, the floor height, the distance from the
    middle line and how high the roof is there. null if the place is not below any cave roof. */
function findInCave(x, z) {
  let best = null;
  for (const cave of CAVES) {
    if (!isNearCave(cave, x, z)) {
      continue;
    }
    for (let i = 0; i < cave.points.length - 1; i += 1) {
      const [ax, az, aWidth, aRoof] = cave.points[i];
      const [bx, bz, bWidth, bRoof] = cave.points[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const part = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const side = Math.hypot(x - ax - part * dx, z - az - part * dz);
      const width = lerp(aWidth, bWidth, part);
      if (side < width && (best === null || side / width < best.side / best.width)) {
        const floor = lerp(cave.floors[i], cave.floors[i + 1], part);
        const roof = lerp(aRoof, bRoof, part) * Math.sqrt(1 - (side / width) ** 2);
        best = { cave, segment: i, part, floor, side, width, roof, centerX: ax + part * dx,
          centerZ: az + part * dz };
      }
    }
  }
  return best;
}

/** The ground under a creature at x, y, z: the cave floor if it is inside a cave, else the
    ground of the island. y decides between both where a cave lies under a mountain. */
function floorAt(x, y, z) {
  const outside = groundHeight(x, z);
  const inCave = findInCave(x, z);
  if (inCave === null || y < inCave.floor - 3) {
    return { height: outside, cave: null };
  }
  // Below the mountain, or at the entrance, where the rock wall begins just above the floor
  const isBelow = y < outside - 1.5;
  const isAtEntrance = y < inCave.floor + 1.2 && outside > inCave.floor + 0.2;
  if (isBelow || isAtEntrance) {
    return { height: inCave.floor, cave: inCave };
  }
  // Right where the rock begins there is no sill to stumble over
  const isSill = y < inCave.floor + 1.2 && outside > inCave.floor;
  return { height: isSill ? inCave.floor : outside, cave: null };
}


// For the tools, which run with Node.js and not in a browser
if (typeof module !== 'undefined') {
  module.exports = {
    ISLAND_RADIUS, ISLAND_MIDDLE, GROUND_SIZE, GROUND_WEST, GROUND_NORTH, GROUND_CELL, VOLCANO,
    LAGOON, CAVE_HILL, CAVES, PORTAL, LAKES, PLATEAU, HIGHLAND, RIVER, RUNWAY, START_FIELD, START,
    DESERT, JUNGLE, PYRAMID, SNOW_RANGE, MESAS, SNOW_LINE, TREE_LINE, groundHeight, exactHeight,
    naturalHeight, landscapeHeight, steepness, findInCave, floorAt, withPortals, insideOfCoast,
    outsideOfHighland, forestShare, desertShare, jungleShare, waterLevel, riverAt, lakeAt,
    measureGround, surfaceHeight, createRandom, smoothstep, clamp, lerp, fractalNoise, hash,
  };
}
