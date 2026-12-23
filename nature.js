/*
 * Where plants and stones are on the island, and how they are drawn. Many copies of one shape are
 * drawn at once (InstancedMesh). Near the camera every tree, bush and stone has its detailed shape
 * from plants.js or stones.js. Farther away it has a simple one, grouped into squares of the
 * island, so that the graphics card can skip the squares outside of the picture. Small things like
 * grass, flowers and mushrooms are only put near the camera, anew whenever it has moved a few
 * meters; the same place always gets the same plants. In the crater: lava. In the sky: clouds.
 */
'use strict';

// ----- Where trees, bushes and stones are -----

/** Not in front of a cave, where the way must stay free, and not on the field at the start. */
function isFree(x, z) {
  for (const cave of CAVES) {
    const [entranceX, entranceZ] = cave.points[0];
    if (Math.hypot(x - entranceX, z - entranceZ) < 26) {
      return false;
    }
    if (cave.isOpenAtEnd) {
      const [exitX, exitZ] = cave.points.at(-1);
      if (Math.hypot(x - exitX, z - exitZ) < 22) {
        return false;
      }
    }
  }
  return outsideOfBox(x, z, SHOWCASE, 12) > 14;
}

/** The first of the kinds whose chances, added up, are larger than chance, or null.
    limits: [[kind, chance], ...]. */
function pickKind(limits, chance) {
  let sum = 0;
  for (const [kind, share] of limits) {
    sum += share;
    if (chance < sum) {
      return kind;
    }
  }
  return null;
}

/** What grows at a place, or null. chance: a random number from 0 to 1. */
function chooseKind(x, z, height, chance) {
  const water = waterLevel(x, z);
  const aboveWater = height - water;
  if (aboveWater < 0.6) {
    // A few rock towers in the shallow sea near the coast
    const isShallowSea = water === 0 && height < -1.5 && height > -7;
    return isShallowSea && chance < 0.004 ? 'seaCliff' : null;
  }
  if (water > 0 && aboveWater < 1.5) {
    return null;                          // the shores of lakes and the river stay free
  }
  const steep = steepness(x, z);
  const desert = desertShare(x, z);
  const jungle = jungleShare(x, z);
  if (water === 0 && height < 3.5 && steep < 0.3) {
    return pickKind([['palm', 0.045 * smoothstep(1.2, 1.6, height)], ['boulder', 0.01]], chance);
  }
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.foot * 0.85) {
    return pickKind([['lavaRock', 0.018], ['lavaCliff', 0.01 * smoothstep(0.2, 0.3, steep)]],
      chance);
  }
  if (steep > 0.5 && desert > 0.45) {
    return pickKind([['sandstoneCrag', 0.012], ['sandstone', 0.04]], chance);
  }
  if (steep > 0.5 || height > SNOW_LINE - 5) {
    return pickKind([['crag', 0.028 * smoothstep(0.42, 0.6, steep)],
      ['cliff', 0.012 * smoothstep(0.92, 0.85, steep)],
      ['boulder', 0.06 * smoothstep(0.78, 0.7, steep)]], chance);
  }
  if (desert > 0.45) {
    return pickKind([['cactus', 0.014 * desert], ['desertBush', 0.022 * desert],
      ['sandstone', 0.008 + 0.05 * smoothstep(0.3, 0.5, steep)]], chance);
  }
  if (jungle > 0.35) {
    return pickKind([['jungleTree', 0.11 * jungle], ['palm', 0.03 * jungle],
      ['bush', 0.07 * jungle], ['boulder', 0.006]], chance);
  }
  // The middle of the island: forests and meadows. Fewer and smaller trees high up, none above
  // the tree line, snow on the spruces near it.
  const forest = forestShare(x, z);
  const mountain = smoothstep(60, 180, height);
  const trees = smoothstep(TREE_LINE, TREE_LINE - 35, height);
  const snowy = smoothstep(150, 200, height);
  const spruces = (0.28 * forest + 0.035 + 0.12 * mountain) * trees;
  return pickKind([
    ['snowSpruce', spruces * snowy],
    ['spruce', spruces * (1 - snowy)],
    ['leafTree', (0.1 * forest * (1 - mountain) + 0.02) * trees],
    ['birch', 0.035 * (1 - mountain) * (1 - 0.6 * forest)],
    ['bush', 0.035 * trees],
    ['boulder', 0.012 + 0.03 * smoothstep(0.3, 0.5, steep) + 0.05 * (1 - trees)],
    ['cliff', 0.01 * smoothstep(0.35, 0.5, steep)],
    ['crag', 0.004 * smoothstep(0.4, 0.5, steep)],
  ], chance);
}

/** A thing of a kind at a place. grow and stretch: random numbers for its size and shape. */
function makeThing(kind, x, z, height, grow, stretch, turn, shade) {
  const thing = { kind, x, y: height, z, turn, size: [1, 1, 1], shade, tint: null };
  const tallness = 1 - 0.35 * smoothstep(60, 220, height);      // smaller high up
  if (kind === 'spruce' || kind === 'snowSpruce') {
    const tall = lerp(8, 14, grow) * tallness;
    const wide = tall * lerp(0.85, 1.15, stretch);
    thing.size = [wide, tall, wide];
  } else if (kind === 'leafTree' || kind === 'birch') {
    const tall = (kind === 'birch' ? lerp(9, 14, grow) : lerp(7, 11, grow)) * tallness;
    const wide = tall * lerp(0.85, 1.2, stretch);
    thing.size = [wide, tall, wide];
  } else if (kind === 'jungleTree') {
    const tall = lerp(15, 26, grow);
    const wide = tall * lerp(0.9, 1.25, stretch);
    thing.size = [wide, tall, wide];
    thing.y -= 0.2;
  } else if (kind === 'cactus') {
    const tall = lerp(3, 7.5, grow * grow);
    thing.size = [tall, tall, tall];
    thing.y -= 0.1;
  } else if (kind === 'palm') {
    const size = lerp(0.8, 1.2, grow);
    thing.size = [size, size, size];
  } else if (kind === 'bush' || kind === 'desertBush') {
    const size = lerp(0.6, 1.15, grow) * (kind === 'desertBush' ? 0.75 : 1);
    thing.size = [size, size * lerp(0.8, 1.1, stretch), size];
  } else if (kind === 'boulder' || kind === 'lavaRock' || kind === 'sandstone') {
    const size = lerp(0.5, 1.7, grow * grow);
    thing.size = [size * lerp(0.9, 1.4, stretch), size * lerp(0.7, 1.1, grow), size];
    thing.y -= 0.1;
  } else if (kind === 'crag' || kind === 'sandstoneCrag') {
    // A large rock that sticks out of a steep slope
    const size = lerp(2, 5, grow);
    thing.size = [size * lerp(0.8, 1.3, stretch), size * lerp(0.9, 1.4, grow), size];
    thing.y -= 0.3 * size;
  } else {
    // Rock walls, also on the slopes of the volcano and in the sea
    const size = lerp(2, 5.5, grow);
    thing.size = [size * lerp(0.8, 1.3, stretch), size * lerp(1, 1.5, grow), size];
    thing.y -= 0.5;
  }
  return thing;
}

/** Colors that some kinds get on top of their own: [red, green, blue], multiplied. */
const TINTS = {
  lavaRock: [0.5, 0.48, 0.48], lavaCliff: [0.55, 0.5, 0.5], seaCliff: [0.95, 0.92, 0.88],
  sandstone: [1.25, 0.82, 0.6], sandstoneCrag: [1.25, 0.82, 0.6], desertBush: [0.95, 0.85, 0.5],
};

/** Into which crowd a kind goes: rocks of the volcano are boulders with another color, and so
    on. */
const CROWD_OF = {
  lavaRock: 'boulder', sandstone: 'boulder', lavaCliff: 'cliff', seaCliff: 'cliff',
  desertBush: 'bush', sandstoneCrag: 'crag',
};

/** Puts trees, bushes and stones where the rules allow: on a grid, each cell with some chance. */
function findPlaces() {
  const random = createRandom(77);
  const places = {
    spruce: [], snowSpruce: [], leafTree: [], birch: [], jungleTree: [], palm: [], cactus: [],
    bush: [], boulder: [], cliff: [], crag: [],
  };
  const cell = 5.5;
  for (let gridZ = -GROUND_SIZE / 2; gridZ < GROUND_SIZE / 2; gridZ += cell) {
    for (let gridX = -GROUND_SIZE / 2; gridX < GROUND_SIZE / 2; gridX += cell) {
      const x = gridX + random() * cell;
      const z = gridZ + random() * cell;
      const chance = random();
      const grow = random();
      const stretch = random();
      const turn = random() * Math.PI * 2;
      const shade = 0.85 + random() * 0.3;
      const height = groundHeight(x, z);
      if (height < -7 || !isFree(x, z)) {
        continue;
      }
      const kind = chooseKind(x, z, height, chance);
      if (kind === null) {
        continue;
      }
      const thing = makeThing(kind, x, z, height, grow, stretch, turn, shade);
      thing.tint = TINTS[kind] ?? null;
      places[CROWD_OF[kind] ?? kind].push(thing);
    }
  }
  places.boulder.push(...findEntranceRocks());
  return places;
}

/** A few large stones beside every cave opening and some smaller ones in front of it, as if they
    had fallen from the rock face. */
function findEntranceRocks() {
  const random = createRandom(31);
  const things = [];
  for (const cave of CAVES) {
    const openings = [[cave.points[0], cave.points[1], cave.floors[0]]];
    if (cave.isOpenAtEnd) {
      openings.push([cave.points.at(-1), cave.points.at(-2), cave.floors.at(-1)]);
    }
    for (const [[x, z, width], [nextX, nextZ]] of openings) {
      const length = Math.hypot(nextX - x, nextZ - z);
      const inX = (nextX - x) / length;           // the direction into the cave
      const inZ = (nextZ - z) / length;
      const rocks = [
        [-1, width + 3.5, PORTAL - 1, 1.9], [1, width + 4, PORTAL - 0.5, 1.6],
        [-1, width + 7, PORTAL - 2.5, 1.2], [1, width + 2, PORTAL + 5, 0.6],
        [-1, width + 1, PORTAL + 7, 0.5], [1, width + 6, PORTAL + 3, 0.8],
      ];
      for (const [side, out, before, size] of rocks) {
        const rockX = x - inZ * side * out - inX * before;
        const rockZ = z + inX * side * out - inZ * before;
        const rockSize = size * (0.85 + 0.3 * random());
        things.push({
          x: rockX, z: rockZ, y: groundHeight(rockX, rockZ) - 0.15 * rockSize,
          turn: random() * 6, size: [1.3 * rockSize, rockSize, 1.05 * rockSize],
          shade: 0.7 + random() * 0.2, tint: null,
        });
      }
    }
  }
  return things;
}

/** How large the column is that one cannot walk through, and how high: [radius, height]. */
function obstacleSize(crowd, thing) {
  const [wide, tall, deep] = thing.size;
  if (crowd === 'spruce' || crowd === 'snowSpruce' || crowd === 'jungleTree') {
    return [0.06 * wide, tall];
  }
  if (crowd === 'leafTree' || crowd === 'birch') {
    return [0.045 * wide, tall];
  }
  if (crowd === 'cactus') {
    return [0.085 * tall, tall];
  }
  if (crowd === 'palm') {
    return [0.35 * wide, 7 * tall];
  }
  if (crowd === 'bush') {
    return [0.6 * wide, 0.9 * tall];
  }
  if (crowd === 'boulder') {
    return [0.85 * Math.max(wide, deep), 0.85 * tall];
  }
  if (crowd === 'crag') {
    return [1.1 * Math.max(wide, deep), 2.5 * tall];
  }
  return [1.05 * Math.max(wide, deep), 2.6 * tall];
}

/** All trees, cacti, stones and rocks become obstacles. */
function makeObstacles(places) {
  const list = [];
  for (const [crowd, things] of Object.entries(places)) {
    for (const thing of things) {
      const [radius, height] = obstacleSize(crowd, thing);
      list.push({ x: thing.x, z: thing.z, radius, top: thing.y + height });
    }
  }
  addObstacles(list);
}


// ----- Near and far -----

const NEAR_STEP = 8;          // after the camera has moved so far, near and far are sorted anew

const placeMatrix = new THREE.Matrix4();
const placeTurn = new THREE.Quaternion();
const placeSpot = new THREE.Vector3();
const placeSize = new THREE.Vector3();
const placeColor = new THREE.Color();
const UP_AXIS = new THREE.Vector3(0, 1, 0);

/** The numbers for the graphics card: place, turn and size, 16 numbers per thing. */
function matrixOf(thing) {
  placeTurn.setFromAxisAngle(UP_AXIS, thing.turn);
  placeSpot.set(thing.x, thing.y, thing.z);
  placeSize.set(...thing.size);
  return placeMatrix.compose(placeSpot, placeTurn, placeSize);
}

/** Many copies of a shape: InstancedMesh with room for count copies, and a color for each. */
function makeCopies(shape, material, count) {
  const copies = new THREE.InstancedMesh(shape, material, Math.max(1, count));
  copies.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * copies.count), 3);
  return copies;
}

/** Things of one kind. Near the camera they are drawn with the detailed shape near, farther away
    with the simple shape far, in squares x squares parts of the island. near can be null. Parts
    farther away than reach are not drawn at all. */
function makeCrowd(group, things, near, far, { nearDistance, squares, reach = Infinity, colorOf }) {
  const crowd = { things, nearDistance, reach, parts: [], nearCopies: null };
  crowd.matrices = new Float32Array(things.length * 16);
  crowd.colors = new Float32Array(things.length * 3);
  things.forEach((thing, i) => {
    matrixOf(thing).toArray(crowd.matrices, i * 16);
    colorOf(thing, placeColor).toArray(crowd.colors, i * 3);
  });
  if (near !== null) {
    crowd.nearCopies = makeCopies(near.shape, near.material, things.length);
    crowd.nearCopies.frustumCulled = false;
    crowd.nearCopies.visible = false;
    group.add(crowd.nearCopies);
  }
  // The far copies, one mesh for every part of the island
  const lists = Array.from({ length: squares * squares }, () => []);
  things.forEach((thing, i) => {
    const column = clamp(Math.floor((thing.x / GROUND_SIZE + 0.5) * squares), 0, squares - 1);
    const row = clamp(Math.floor((thing.z / GROUND_SIZE + 0.5) * squares), 0, squares - 1);
    lists[row * squares + column].push(i);
  });
  for (const list of lists) {
    if (list.length === 0) {
      continue;
    }
    const part = { list, copies: makeCopies(far.shape, far.material, list.length), isAllFar: false,
      left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const i of list) {
      part.left = Math.min(part.left, things[i].x);
      part.right = Math.max(part.right, things[i].x);
      part.top = Math.min(part.top, things[i].z);
      part.bottom = Math.max(part.bottom, things[i].z);
    }
    sortPart(crowd, part, -1, 0, 0);            // at first all far
    part.copies.computeBoundingSphere();
    group.add(part.copies);
    crowd.parts.push(part);
  }
  return crowd;
}

/** Copies thing number i to place slot of the copies. */
function copyThing(crowd, i, copies, slot) {
  copies.instanceMatrix.array.set(crowd.matrices.subarray(i * 16, i * 16 + 16), slot * 16);
  copies.instanceColor.array.set(crowd.colors.subarray(i * 3, i * 3 + 3), slot * 3);
}

/** Things of a part that are nearer than nearDistance to x, z go to the near copies, starting at
    slot nearCount. Returns the new nearCount. */
function sortPart(crowd, part, nearDistance, x, z, nearCount = 0) {
  let farCount = 0;
  let count = nearCount;
  for (const i of part.list) {
    const thing = crowd.things[i];
    if (Math.hypot(thing.x - x, thing.z - z) < nearDistance) {
      copyThing(crowd, i, crowd.nearCopies, count);
      count += 1;
    } else {
      copyThing(crowd, i, part.copies, farCount);
      farCount += 1;
    }
  }
  part.copies.count = farCount;
  part.isAllFar = farCount === part.list.length;
  part.share = 1;
  part.copies.instanceMatrix.needsUpdate = true;
  part.copies.instanceColor.needsUpdate = true;
  return count;
}

/** Sorts the things anew for the camera at x, z. Only the parts near the camera need it. */
function sortCrowd(crowd, x, z) {
  if (crowd.nearCopies === null) {
    return;
  }
  let nearCount = 0;
  for (const part of crowd.parts) {
    // Distance from the camera to the rectangle around the things of this part
    const dx = Math.max(part.left - x, 0, x - part.right);
    const dz = Math.max(part.top - z, 0, z - part.bottom);
    const isClose = Math.hypot(dx, dz) < crowd.nearDistance;
    if (isClose || !part.isAllFar) {
      const distance = isClose ? crowd.nearDistance : 0;
      nearCount = sortPart(crowd, part, distance, x, z, nearCount);
    }
  }
  const copies = crowd.nearCopies;
  copies.count = nearCount;
  copies.visible = nearCount > 0;
  copies.instanceMatrix.needsUpdate = true;
  copies.instanceColor.needsUpdate = true;
}

/** How many of the things of a far part are drawn: all near the camera, fewer far away, where
    the haze hides them anyway. The ones that are drawn are a little larger instead. */
function shareShown(distance) {
  if (distance < 350) {
    return 1;
  }
  return distance < 800 ? 0.5 : 0.25;
}

/** Fills a far part with every thing whose rank is below share, a little larger. */
function thinPart(crowd, part, share) {
  const wider = Math.pow(1 / share, 0.35);
  const taller = Math.pow(1 / share, 0.15);
  const array = part.copies.instanceMatrix.array;
  let count = 0;
  for (const i of part.list) {
    if (hash(i, 7, 3) >= share) {
      continue;
    }
    copyThing(crowd, i, part.copies, count);
    for (const k of [0, 1, 2, 8, 9, 10]) {
      array[count * 16 + k] *= wider;
    }
    for (const k of [4, 5, 6]) {
      array[count * 16 + k] *= taller;
    }
    count += 1;
  }
  part.copies.count = count;
  part.share = share;
  part.copies.instanceMatrix.needsUpdate = true;
  part.copies.instanceColor.needsUpdate = true;
}

/** Far parts are only drawn if they have things and are not too far away, and far ones are
    thinned out. */
function showFarParts(crowd, place) {
  for (const part of crowd.parts) {
    const { copies } = part;
    const sphere = copies.boundingSphere;
    const distance = sphere.center.distanceTo(place) - sphere.radius;
    const share = shareShown(distance);
    if (part.isAllFar && share !== part.share) {
      thinPart(crowd, part, share);
    }
    copies.visible = copies.count > 0 && distance < crowd.reach;
  }
}


// ----- Small things near the camera -----

/** What the ground is like at the corners of its triangles, for small plants. Every corner is
    computed when it is first needed. The shares go from 0 to 255. */
const GROUND_SHARES = ['grass', 'forest', 'jungle', 'desert', 'beach', 'rocky', 'steep', 'alpine'];
const groundInfo = { isKnown: new Uint8Array(GRID_COUNT * GRID_COUNT),
  colors: new Uint8Array(GRID_COUNT * GRID_COUNT * 3) };
for (const name of GROUND_SHARES) {
  groundInfo[name] = new Uint8Array(GRID_COUNT * GRID_COUNT);
}

/** Before the caves the ground is flat and brown, nothing grows there. */
function isOnFlatPlace(x, z) {
  return FLAT_PLACES.some((flat) => Math.hypot(x - flat.x, z - flat.z) < flat.radius + 6);
}

/** Computes the information for one corner of the ground, if not done yet. */
function learnCorner(column, row) {
  const index = row * GRID_COUNT + column;
  if (groundInfo.isKnown[index] === 1) {
    return;
  }
  const x = column * GROUND_CELL - GROUND_SIZE / 2;
  const z = row * GROUND_CELL - GROUND_SIZE / 2;
  const height = heightGrid[index];
  const water = waterLevel(x, z);
  const aboveWater = height - water;
  const steep = gridSteepness(column, row);
  const toVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  const isOpen = isFree(x, z) && !isOnFlatPlace(x, z) ? 1 : 0;
  const desert = desertShare(x, z);
  const shares = {
    grass: isOpen * smoothstep(2.4, 3.8, aboveWater) * smoothstep(0.42, 0.28, steep)
      * smoothstep(SNOW_LINE - 5, SNOW_LINE - 40, height) * (1 - desert)
      * smoothstep(VOLCANO.foot * 0.72, VOLCANO.foot * 0.9, toVolcano),
    forest: forestShare(x, z),
    jungle: jungleShare(x, z),
    desert: isOpen * desert * smoothstep(1, 3, aboveWater),
    beach: isOpen * (water === 0 ? 1 : 0) * smoothstep(0.4, 1.0, height)
      * smoothstep(3.4, 2.4, height) * smoothstep(0.3, 0.15, steep),
    rocky: isOpen * smoothstep(1, 6, aboveWater) * Math.max(smoothstep(0.32, 0.5, steep),
      smoothstep(VOLCANO.foot * 0.9, VOLCANO.foot * 0.75, toVolcano)),
    steep,
    alpine: isOpen * smoothstep(TREE_LINE - 30, TREE_LINE + 10, height)
      * smoothstep(0.55, 0.35, steep),
  };
  for (const name of GROUND_SHARES) {
    groundInfo[name][index] = Math.round(255 * clamp(shares[name], 0, 1));
  }
  groundColor(x, z, height, steep, placeColor);
  groundInfo.colors[index * 3] = Math.round(255 * clamp(placeColor.r, 0, 1));
  groundInfo.colors[index * 3 + 1] = Math.round(255 * clamp(placeColor.g, 0, 1));
  groundInfo.colors[index * 3 + 2] = Math.round(255 * clamp(placeColor.b, 0, 1));
  groundInfo.isKnown[index] = 1;
}

/** What the ground is like at x, z: mixed from the four corners around it. */
function describeGround(x, z, ground) {
  const gridX = (x + GROUND_SIZE / 2) / GROUND_CELL;
  const gridZ = (z + GROUND_SIZE / 2) / GROUND_CELL;
  const column = clamp(Math.floor(gridX), 0, GRID_COUNT - 2);
  const row = clamp(Math.floor(gridZ), 0, GRID_COUNT - 2);
  const across = gridX - column;
  const down = gridZ - row;
  const corners = [
    [column, row, (1 - across) * (1 - down)], [column + 1, row, across * (1 - down)],
    [column, row + 1, (1 - across) * down], [column + 1, row + 1, across * down],
  ];
  for (const name of GROUND_SHARES) {
    ground[name] = 0;
  }
  ground.color.setRGB(0, 0, 0);
  for (const [cornerColumn, cornerRow, weight] of corners) {
    learnCorner(cornerColumn, cornerRow);
    const index = cornerRow * GRID_COUNT + cornerColumn;
    for (const name of GROUND_SHARES) {
      ground[name] += (groundInfo[name][index] / 255) * weight;
    }
    ground.color.r += (groundInfo.colors[index * 3] / 255) * weight;
    ground.color.g += (groundInfo.colors[index * 3 + 1] / 255) * weight;
    ground.color.b += (groundInfo.colors[index * 3 + 2] / 255) * weight;
  }
  ground.height = surfaceHeight(x, z);
  return ground;
}

const keepShade = (ground, random, color) => color.setScalar(0.85 + 0.3 * random);

const DRY_GRASS = new THREE.Color('#d9c27a');

/** Small things near the camera. cell: in every square of this size at most one of them grows,
    grows(ground) is the chance for it. radius: how far from the camera they are drawn. */
const COVER_KINDS = [
  {
    name: 'grass', build: buildGrassTuft, material: GRASS_MATERIAL, cell: 0.95, radius: 40,
    size: [0.8, 1.4], grows: (ground) => ground.grass * (1 - 0.4 * ground.forest),
    colorOf: (ground, random, color) => color.copy(ground.color)
      .multiplyScalar(0.95 + 0.25 * random),
  },
  {
    name: 'dry grass', build: buildGrassTuft, material: GRASS_MATERIAL, cell: 2.2, radius: 40,
    size: [0.6, 1.1], grows: (ground) => 0.35 * ground.desert * smoothstep(0.3, 0.15, ground.steep),
    colorOf: (ground, random, color) => color.copy(DRY_GRASS).multiplyScalar(0.8 + 0.3 * random),
  },
  {
    name: 'meadow flowers', build: buildMeadowFlowers, material: FLOWER_MATERIAL, cell: 5,
    radius: 55, size: [0.9, 1.4], colorOf: keepShade,
    grows: (ground) => 0.5 * ground.grass * smoothstep(0.45, 0.1, ground.forest)
      * smoothstep(0.25, 0.1, ground.steep) * (1 - ground.jungle),
  },
  {
    name: 'wild flowers', build: buildWildFlowers, material: FLOWER_MATERIAL, cell: 7,
    radius: 55, size: [0.9, 1.4], colorOf: keepShade,
    grows: (ground) => 0.35 * ground.grass * smoothstep(0.5, 0.15, ground.forest)
      * smoothstep(0.25, 0.1, ground.steep) * (1 - ground.jungle),
  },
  {
    name: 'ferns', build: buildFern, material: FERN_MATERIAL, cell: 3, radius: 45,
    size: [0.7, 1.4], colorOf: keepShade,
    grows: (ground) => (0.5 * smoothstep(0.3, 0.7, ground.forest) + 0.45 * ground.jungle)
      * smoothstep(0.2, 0.5, ground.grass),
  },
  {
    name: 'big leaves', build: buildBigLeaves, material: FLOWER_MATERIAL, cell: 4, radius: 55,
    size: [0.8, 1.5], colorOf: keepShade,
    grows: (ground) => 0.55 * smoothstep(0.35, 0.7, ground.jungle)
      * smoothstep(0.2, 0.5, ground.grass),
  },
  {
    name: 'toadstools', build: buildMushrooms, material: FIGURE_MATERIAL, cell: 7, radius: 35,
    size: [0.9, 1.4], colorOf: keepShade,
    grows: (ground) => 0.25 * smoothstep(0.45, 0.8, ground.forest) * ground.grass,
  },
  {
    name: 'stumps', build: buildStump, material: FIGURE_MATERIAL, cell: 13, radius: 60,
    size: [0.8, 1.3], colorOf: keepShade,
    grows: (ground) => 0.3 * smoothstep(0.35, 0.7, ground.forest) * ground.grass,
  },
  {
    name: 'logs', build: buildLog, material: FIGURE_MATERIAL, cell: 16, radius: 60,
    size: [0.8, 1.2], colorOf: keepShade,
    grows: (ground) => 0.3 * (smoothstep(0.4, 0.8, ground.forest) + 0.6 * ground.jungle)
      * ground.grass * smoothstep(0.15, 0.06, ground.steep),
  },
  {
    name: 'small cacti', build: buildSmallCacti, material: CACTUS_MATERIAL, cell: 9, radius: 60,
    size: [0.7, 1.3], colorOf: keepShade,
    grows: (ground) => 0.18 * ground.desert * smoothstep(0.3, 0.15, ground.steep),
  },
  {
    name: 'scree', build: buildScree, material: STONE_MATERIAL, cell: 5, radius: 60,
    size: [0.7, 1.5], colorOf: keepShade,
    grows: (ground) => 0.45 * ground.rocky * smoothstep(0.75, 0.6, ground.steep)
      + 0.3 * ground.alpine,
  },
  {
    name: 'pebbles', build: buildPebbles, material: STONE_MATERIAL, cell: 3, radius: 40,
    size: [0.7, 1.6], colorOf: keepShade,
    grows: (ground) => 0.2 * ground.beach + 0.3 * ground.rocky,
  },
  {
    name: 'beach finds', build: buildBeachFinds, material: FIGURE_MATERIAL, cell: 7, radius: 40,
    size: [0.9, 1.3], colorOf: keepShade, grows: (ground) => 0.22 * ground.beach,
  },
];

/** The InstancedMesh of a kind of small things, with room for all squares around the camera. */
function makeCover(group, kind) {
  const across = Math.ceil((2 * kind.radius) / kind.cell) + 2;
  const cover = { ...kind, copies: makeCopies(kind.build(), kind.material, across * across) };
  cover.copies.frustumCulled = false;
  cover.copies.visible = false;
  cover.seed = 100 + COVER_KINDS.indexOf(kind) * 10;
  group.add(cover.copies);
  return cover;
}

const coverGround = { color: new THREE.Color() };

/** Puts the small things of a kind around the camera at x, z. Every square of the size cell gets
    its own random numbers from hash(), so the same place always gets the same plants. */
function placeCover(cover, x, z) {
  const { copies, cell, radius, seed } = cover;
  const firstColumn = Math.floor((x - radius) / cell);
  const lastColumn = Math.floor((x + radius) / cell);
  const firstRow = Math.floor((z - radius) / cell);
  const lastRow = Math.floor((z + radius) / cell);
  let count = 0;
  for (let row = firstRow; row <= lastRow; row += 1) {
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const spotX = (column + hash(column, row, seed + 1)) * cell;
      const spotZ = (row + hash(column, row, seed + 2)) * cell;
      const distance = Math.hypot(spotX - x, spotZ - z);
      if (distance > radius || Math.max(Math.abs(spotX), Math.abs(spotZ)) > GROUND_SIZE / 2 - 8) {
        continue;
      }
      const ground = describeGround(spotX, spotZ, coverGround);
      if (hash(column, row, seed) >= cover.grows(ground)) {
        continue;
      }
      // Smaller toward the edge, so that they grow slowly instead of popping up
      const grow = lerp(cover.size[0], cover.size[1], hash(column, row, seed + 3))
        * smoothstep(radius, radius * 0.75, distance);
      placeTurn.setFromAxisAngle(UP_AXIS, hash(column, row, seed + 4) * Math.PI * 2);
      placeSpot.set(spotX, ground.height - 0.04, spotZ);
      placeSize.setScalar(grow);
      copies.setMatrixAt(count, placeMatrix.compose(placeSpot, placeTurn, placeSize));
      copies.setColorAt(count, cover.colorOf(ground, hash(column, row, seed + 5), placeColor));
      count += 1;
    }
  }
  copies.count = count;
  copies.visible = count > 0;
  copies.instanceMatrix.needsUpdate = true;
  copies.instanceColor.needsUpdate = true;
}


// ----- Lava and clouds -----

/** Repeats the crayon strokes on a large shape, so that they are as fine as on small ones. */
function finerStrokes(geometry, repeats) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * repeats * 0.4, uv.getY(i) * repeats * 0.4);
  }
  return geometry;
}

/** Pools of glowing lava on the floor of the crater. */
function buildLava() {
  const random = createRandom(13);
  const shapes = new Shapes();
  for (let k = 0; k < 5; k += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 8 + random() * 45;
    const x = VOLCANO.x + distance * Math.cos(angle);
    const z = VOLCANO.z + distance * Math.sin(angle);
    const radius = 5 + random() * 8;
    shapes.add(finerStrokes(new THREE.CircleGeometry(radius, 18), radius), '#ff7a1a',
      [x, VOLCANO.floor + 0.08, z], [-Math.PI / 2, 0, 0], [1, 0.75 + random() * 0.5, 1]);
    shapes.add(finerStrokes(new THREE.CircleGeometry(radius * 0.55, 14), radius), '#ffd34a',
      [x, VOLCANO.floor + 0.12, z], [-Math.PI / 2, 0, 0]);
  }
  const lava = new THREE.Mesh(shapes.finish(), GLOW_MATERIAL);
  lava.name = 'lava';
  return lava;
}

/** White clouds high above the island: one shape of a few balls, stretched differently for every
    cloud. They drift slowly with the wind, see driftClouds(). */
function buildClouds() {
  const random = createRandom(21);
  const shapes = new Shapes();
  for (let puff = 0; puff < 5; puff += 1) {
    const size = 10 + random() * 12;
    shapes.add(new THREE.IcosahedronGeometry(size, 1), '#ffffff',
      [puff * 13 - 26, random() * 6, (random() - 0.5) * 14], [0, 0, 0], [1, 0.6, 0.9]);
  }
  const material = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true,
    emissive: '#c8d8e8' });
  const clouds = new THREE.InstancedMesh(shapes.finish(), material, 48);
  clouds.name = 'clouds';
  clouds.frustumCulled = false;
  clouds.userData.places = [];
  for (let k = 0; k < clouds.count; k += 1) {
    clouds.userData.places.push({
      x: (random() - 0.5) * 5000, y: 560 + random() * 160, z: (random() - 0.5) * 5000,
      turn: random() * Math.PI * 2,
      size: [0.7 + random() * 0.9, 0.7 + random() * 0.5, 0.7 + random() * 0.7],
    });
  }
  driftClouds(clouds, 0);
  return clouds;
}

function driftClouds(clouds, seconds) {
  clouds.userData.places.forEach((cloud, i) => {
    cloud.x += seconds * 3;
    if (cloud.x > 2500) {
      cloud.x -= 5000;
    }
    clouds.setMatrixAt(i, matrixOf(cloud));
  });
  clouds.instanceMatrix.needsUpdate = true;
}


// ----- Everything together -----

/** The color of a thing: its shade, and its tint if it has one. */
function colorOfThing(thing, color) {
  color.setScalar(thing.shade);
  if (thing.tint !== null) {
    color.r *= thing.tint[0];
    color.g *= thing.tint[1];
    color.b *= thing.tint[2];
  }
  return color;
}

function buildNature() {
  const group = new THREE.Group();
  group.name = 'nature';
  const places = findPlaces();
  makeObstacles(places);
  const crystalColor = (thing, color) => color.copy(
    CRYSTAL_COLORS[Math.floor(thing.shade * CRYSTAL_COLORS.length)]);
  const crowd = (things, near, far, settings) => makeCrowd(group, things, near, far,
    { colorOf: colorOfThing, ...settings });
  const crowds = [
    crowd(places.spruce, { shape: buildSpruce(), material: NEEDLE_MATERIAL },
      { shape: buildFarSpruce(), material: SKIRT_MATERIAL },
      { nearDistance: 95, squares: 6, reach: 1700 }),
    crowd(places.snowSpruce, { shape: buildSpruce(0.8), material: NEEDLE_MATERIAL },
      { shape: buildFarSpruce(0.8), material: SKIRT_MATERIAL },
      { nearDistance: 95, squares: 4, reach: 1700 }),
    crowd(places.leafTree, { shape: buildLeafTree(true), material: LEAF_MATERIAL },
      { shape: buildLeafTree(false), material: LEAF_MATERIAL },
      { nearDistance: 95, squares: 5, reach: 1500 }),
    crowd(places.birch, { shape: buildBirch(true), material: LEAF_MATERIAL },
      { shape: buildBirch(false), material: LEAF_MATERIAL },
      { nearDistance: 85, squares: 4, reach: 1300 }),
    crowd(places.jungleTree, { shape: buildJungleTree(true), material: LEAF_MATERIAL },
      { shape: buildJungleTree(false), material: LEAF_MATERIAL },
      { nearDistance: 110, squares: 4, reach: 1700 }),
    crowd(places.palm, { shape: buildPalm(true), material: PALM_MATERIAL },
      { shape: buildPalm(false), material: PALM_MATERIAL },
      { nearDistance: 120, squares: 3, reach: 1500 }),
    crowd(places.cactus, { shape: buildCactus(true), material: CACTUS_MATERIAL },
      { shape: buildCactus(false), material: CACTUS_MATERIAL },
      { nearDistance: 90, squares: 3, reach: 1000 }),
    crowd(places.bush, { shape: buildBush(true), material: LEAF_MATERIAL },
      { shape: buildBush(false), material: LEAF_MATERIAL },
      { nearDistance: 70, squares: 5, reach: 450 }),
    crowd(places.boulder, { shape: buildBoulder(2), material: STONE_MATERIAL },
      { shape: buildBoulder(0), material: STONE_MATERIAL },
      { nearDistance: 80, squares: 6, reach: 700 }),
    crowd(places.cliff, { shape: buildCliff(true), material: STONE_MATERIAL },
      { shape: buildCliff(false), material: STONE_MATERIAL },
      { nearDistance: 160, squares: 5, reach: 1800 }),
    crowd(places.crag, { shape: buildCrag(true), material: STONE_MATERIAL },
      { shape: buildCrag(false), material: STONE_MATERIAL },
      { nearDistance: 180, squares: 4, reach: 2200 }),
    makeCrowd(group, findCrystals(), null, { shape: buildCrystal(), material: GLOW_MATERIAL },
      { squares: 4, reach: 200, colorOf: crystalColor }),
  ];
  const covers = COVER_KINDS.map((kind) => makeCover(group, kind));
  const clouds = buildClouds();
  group.add(buildLava(), clouds);
  const counts = {};
  for (const [name, list] of Object.entries(places)) {
    counts[name] = list.length;
  }
  group.userData = { crowds, covers, clouds, counts, places, sortedAt: null, work: [] };
  return group;
}

/** For every picture: the wind blows and the clouds drift. When the camera has moved a few
    meters, the things near it are sorted anew and the small plants are put around it: one kind
    per picture, so that no picture takes too long. At the start everything at once. */
function moveNature(group, seconds, place) {
  const data = group.userData;
  windTime.value += seconds;
  driftClouds(data.clouds, seconds);
  const isFirst = data.sortedAt === null;
  if (isFirst || Math.hypot(place.x - data.sortedAt.x, place.z - data.sortedAt.z) > NEAR_STEP) {
    const { x, z } = place;
    data.work = [
      ...data.crowds.map((crowd) => () => sortCrowd(crowd, x, z)),
      ...data.covers.map((cover) => () => placeCover(cover, x, z)),
    ];
    data.sortedAt = { x, z };
  }
  while (data.work.length > 0) {
    data.work.shift()();
    if (!isFirst) {
      break;
    }
  }
  for (const crowd of data.crowds) {
    showFarParts(crowd, place);
  }
}
