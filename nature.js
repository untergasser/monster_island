/*
 * Where plants and stones are on the island, and how they are drawn. Many copies of one shape are
 * drawn at once (InstancedMesh). Near the camera every tree, bush and stone has its detailed shape
 * from plants.js or stones.js. Farther away it has a simple one, grouped into squares of the
 * island, so that the graphics card can skip the squares outside of the picture. Small things like
 * grass, flowers and mushrooms are only put near the camera, anew whenever it has moved a few
 * meters; the same place always gets the same plants. In the crater is lava.
 */
'use strict';

// ----- Where trees, bushes and stones are -----

/** Not in front of a cave, where the way must stay free, not on the meadow at the start, not on the
    runway, not at the nests of the Flugsaurier and not on the pyramid. */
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
  const isAtNest = nestPeaks.some((nest) =>
    Math.hypot(x - nest.x, z - nest.z) < (nest.room ?? 10));
  const isAtPyramid = Math.max(Math.abs(x - PYRAMID.x), Math.abs(z - PYRAMID.z))
    < PYRAMID.half + 12;
  return outsideOfBox(x, z, START_FIELD, 30) > 0 && !isInFlightWay(x, z) && !isAtNest
    && !isAtPyramid;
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
  const toVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (toVolcano < VOLCANO.craterRadius + 10 && steep > 0.3) {
    return null;                          // nothing hangs on the walls of the crater
  }
  if (toVolcano < VOLCANO.foot * 0.85) {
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
  const snowy = smoothstep(185, 215, height);
  const spruces = (0.25 * forest + 0.035 + 0.1 * mountain) * trees;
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
  const thing = { kind, x, y: height, z, turn, lean: 0, size: [1, 1, 1], shade, tint: null };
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
    thing.lean = 0.9 * (stretch - 0.5);
  } else if (kind === 'crag' || kind === 'sandstoneCrag') {
    // A large rock that sticks out of a steep slope
    const size = lerp(2, 5, grow);
    thing.size = [size * lerp(0.8, 1.3, stretch), size * lerp(0.9, 1.4, grow), size];
    thing.y -= 0.3 * size;
  } else {
    // Rock walls, also on the slopes of the volcano and in the sea
    const size = lerp(2, 5.5, grow);
    thing.size = [size * lerp(0.8, 1.3, stretch), size * lerp(1, 1.5, grow), size];
    thing.y -= 0.25 * size;
  }
  return thing;
}

/** Crowds of stones: they get the color of the rock where they are. */
const STONE_CROWDS = ['boulder', 'cliff', 'crag'];

/** Bushes in the desert are drier: [red, green, blue], multiplied with their own color. */
const DRY_BUSH = [0.95, 0.85, 0.5];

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
  for (let gridZ = GROUND_NORTH; gridZ < GROUND_NORTH + GROUND_SIZE; gridZ += cell) {
    for (let gridX = GROUND_WEST; gridX < GROUND_WEST + GROUND_SIZE; gridX += cell) {
      const x = gridX + random() * cell;
      const z = gridZ + random() * cell;
      const chance = random();
      const grow = random();
      const stretch = random();
      const turn = random() * Math.PI * 2;
      const shade = 0.85 + random() * 0.3;
      const height = groundHeight(x, z);
      if (height < -7 || !isFree(x, z) || isUnderGiantTree(x, z)) {
        continue;
      }
      const kind = chooseKind(x, z, height, chance);
      if (kind === null) {
        continue;
      }
      const thing = makeThing(kind, x, z, height, grow, stretch, turn, shade);
      const crowd = CROWD_OF[kind] ?? kind;
      if (STONE_CROWDS.includes(crowd)) {
        thing.tint = rockColorAt(x, z, height, placeColor).toArray();
      } else if (kind === 'desertBush') {
        thing.tint = DRY_BUSH;
      }
      places[crowd].push(thing);
    }
  }
  places.boulder.push(...findEntranceRocks());
  places.crag.push(...findTowerRocks());
  places.giantTree = GIANT_TREES.map(({ x, z, turn }) => ({ kind: 'giantTree', x, z,
    y: groundHeight(x, z) - 0.2, turn, lean: 0, size: [1, 1, 1], shade: 1, tint: null }));
  return places;
}

/** A few large stones beside every cave opening and some smaller ones in front of it, as if they
    had fallen from the rock face. */
function findEntranceRocks() {
  const random = createRandom(31);
  const things = [];
  for (const cave of WILD_CAVES) {
    const openings = [[cave.points[0], cave.points[1], cave.floors[0]]];
    if (cave.isOpenAtEnd) {
      openings.push([cave.points.at(-1), cave.points.at(-2), cave.floors.at(-1)]);
    }
    for (const [[x, z, width, roof], [nextX, nextZ], floor] of openings) {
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
          turn: random() * 6, lean: 0.4 * (random() - 0.5),
          size: [1.3 * rockSize, rockSize, 1.05 * rockSize],
          shade: 0.8 + random() * 0.2, tint: rockColorAt(x, z, floor, placeColor).toArray(),
        });
      }
      // Rocks around the opening like an arch, in two rows. One walks through below them
      for (const [count, out, before, size] of [[9, 0.9, PORTAL - 1.3, 1.5],
        [8, 2.7, PORTAL - 3.4, 2.1]]) {
        for (let k = 0; k < count; k += 1) {
          const angle = Math.PI * ((k + 0.5) / count);
          const side = -Math.cos(angle) * (width + out);
          const rockSize = size * (0.85 + 0.3 * random());
          things.push({
            x: x - inZ * side - inX * before, z: z + inX * side - inZ * before,
            y: floor + Math.sin(angle) * (roof + out) - 0.3 * rockSize,
            turn: Math.atan2(inX, inZ) + 0.8 * (random() - 0.5), lean: 1.2 * (random() - 0.5),
            size: [rockSize, 0.95 * rockSize, 1.5 * rockSize], shade: 0.85 + random() * 0.25,
            tint: rockColorAt(x, z, floor, placeColor).toArray(), isOverhead: true, floor,
          });
        }
      }
    }
  }
  return things;
}


/** The rock towers in the jungle on which some nests of the Flugsaurier sit (pterosaur.js). */
function findTowerRocks() {
  return JUNGLE_NESTS.flatMap(([x, z], tower) => TOWER_ROCKS.map(([height, size], k) => {
    const y = groundHeight(x, z) + height;
    return { x, z, y, turn: 2 * tower + 1.3 * k, lean: 0, size: [size, size, size], shade: 0.95,
      tint: rockColorAt(x, z, y, placeColor).toArray(), isOverhead: k > 0 };
  }));
}


// ----- Stones lie on the ground, trees stand in it -----

/** The lowest points at the edge of a stone, one in each of 16 directions: [[x, y, z], ...]. */
function edgeOf(shape) {
  const { position } = shape.attributes;
  const edge = Array.from({ length: 16 }, () => ({ reach: 0, point: null }));
  const directionOf = (x, z) => Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * 16) % 16;
  for (let i = 0; i < position.count; i += 1) {
    const side = edge[directionOf(position.getX(i), position.getZ(i))];
    side.reach = Math.max(side.reach, Math.hypot(position.getX(i), position.getZ(i)));
  }
  for (let i = 0; i < position.count; i += 1) {
    const point = [position.getX(i), position.getY(i), position.getZ(i)];
    const side = edge[directionOf(point[0], point[2])];
    const isAtEdge = Math.hypot(point[0], point[2]) > 0.75 * side.reach;
    if (isAtEdge && (side.point === null || point[1] < side.point[1])) {
      side.point = point;
    }
  }
  return edge.filter((side) => side.point !== null).map((side) => side.point);
}

/** No stone may hang in the air: it leans with the slope, and it is sunk into the ground until
    its whole edge is below it. If it would have to sink too deep, it is made smaller. share: how
    much of the slope it leans, see upFromSlope(). Returns false if it fits in no size. */
function settleStone(thing, edge, share) {
  for (let tries = 0; tries < 4; tries += 1) {
    const [wide, tall, deep] = thing.size;
    thing.up = upFromSlope(thing.x, thing.z, 0.8 * Math.max(wide, deep), share,
      new THREE.Vector3());
    const matrix = matrixOf(thing);
    let hangs = -Infinity;
    for (const [x, y, z] of edge) {
      placeSpot.set(x, y, z).applyMatrix4(matrix);
      hangs = Math.max(hangs, placeSpot.y - groundHeight(placeSpot.x, placeSpot.z));
    }
    if (hangs < 0.7 * tall) {
      thing.y -= Math.max(0, hangs + 0.03);
      return true;
    }
    thing.size = thing.size.map((value) => value * 0.7);
  }
  return false;
}

/** Boulders lie flat on a slope, large rocks stand almost upright. */
const LEANS_WITH_SLOPE = { boulder: 1, cliff: 0.25, crag: 0.25 };

/** How wide the foot of a trunk is from its middle, as a share of the width of the tree. */
const TREE_FEET = { spruce: 0.05, snowSpruce: 0.05, leafTree: 0.1, birch: 0.05 };

/** On a slope a tree stands deeper, so that no side of its foot hangs in the air. */
function settleTree(thing, foot) {
  const reach = foot * thing.size[0];
  let lowest = Infinity;
  for (let k = 0; k < 8; k += 1) {
    const angle = (k / 8) * Math.PI * 2;
    lowest = Math.min(lowest, groundHeight(thing.x + Math.cos(angle) * reach,
      thing.z + Math.sin(angle) * reach));
  }
  // The trunk begins a little below the place of the tree
  thing.y = Math.min(thing.y, lowest + 0.018 * thing.size[1]);
}

/** Sets all stones and trees on the ground. shapes: the shape for every crowd of stones. */
function settleThings(places, shapes) {
  for (const [crowd, foot] of Object.entries(TREE_FEET)) {
    for (const thing of places[crowd]) {
      settleTree(thing, foot);
    }
  }
  for (const [crowd, share] of Object.entries(LEANS_WITH_SLOPE)) {
    const edge = edgeOf(shapes[crowd]);
    places[crowd] = places[crowd].filter((thing) => thing.isOverhead === true
      || settleStone(thing, edge, share));
  }
}


// ----- Things in the way -----

/** How large the column is that one cannot walk through, and how high: [radius, height]. */
function columnSize(crowd, thing) {
  const [wide, tall] = thing.size;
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
  if (crowd === 'giantTree') {
    return [GIANT_TRUNK, GIANT_TRUNK_TOP];                     // see giants.js
  }
  return [0.6 * wide, 0.9 * tall];                             // a bush
}

/** All trees, cacti, bushes, stones and rocks become obstacles, and the crystals in the caves.
    shapes: the shape for every crowd of stones, they are as solid as one sees them. */
function makeObstacles(places, shapes) {
  const list = [];
  for (const [crowd, things] of Object.entries(places)) {
    const shape = shapes[crowd];
    for (const thing of things) {
      if (shape === undefined) {
        const [radius, height] = columnSize(crowd, thing);
        list.push({ x: thing.x, z: thing.z, radius, bottom: thing.y - 2, top: thing.y + height });
        continue;
      }
      // Room for the whole stone, no matter how it is turned
      const reach = shape.boundingSphere.radius * 1.2 * Math.max(...thing.size);
      list.push({ x: thing.x, z: thing.z, radius: reach, bottom: thing.y - reach,
        top: thing.y + reach, stone: { thing, shape, floor: thing.floor } });
    }
  }
  for (const { x, y, z, size } of CRYSTALS) {
    list.push({ x, z, radius: 0.42 * size[0], bottom: y - 0.5, top: y + 1.4 * size[1] });
  }
  addObstacles(list);
}


// ----- Near and far -----

const NEAR_STEP = 8;          // after the camera has moved so far, near and far are sorted anew
const WORK_SHARE = 0.1;       // this share of the time between two pictures is used for it
const ROWS_AT_ONCE = 6;       // so many rows of small plants are planted in one go

const placeMatrix = new THREE.Matrix4();
const placeTurn = new THREE.Quaternion();
const placeSpot = new THREE.Vector3();
const placeSize = new THREE.Vector3();
const placeColor = new THREE.Color();
const placeAngles = new THREE.Euler(0, 0, 0, 'YXZ');
const placeTilt = new THREE.Quaternion();
const placeUp = new THREE.Vector3();
const UP_AXIS = new THREE.Vector3(0, 1, 0);

/** The direction straight away from the ground at x, z, measured so many meters around it.
    share: 1 for the whole slope, less for a direction that is nearer to straight up. */
function upFromSlope(x, z, reach, share, target) {
  const slopeX = (groundHeight(x + reach, z) - groundHeight(x - reach, z)) / (2 * reach);
  const slopeZ = (groundHeight(x, z + reach) - groundHeight(x, z - reach)) / (2 * reach);
  return target.set(-slopeX * share, 1, -slopeZ * share).normalize();
}

/** The numbers for the graphics card: place, turn and size, 16 numbers per thing. up: the
    direction in which a stone on a slope stands, see settleStone(). */
function matrixOf(thing) {
  placeTurn.setFromEuler(placeAngles.set(0, thing.turn, thing.lean ?? 0));
  if (thing.up !== undefined) {
    placeTurn.premultiply(placeTilt.setFromUnitVectors(UP_AXIS, thing.up));
  }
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
    with the simple shape far, in squares x squares parts of the island, and in the distance with
    the shape distant, if there is one. near can be null. Parts farther away than reach are not
    drawn at all. keepsAll: they are never thinned out in the distance. */
function makeCrowd(group, things, [near, far, distant = far],
  { name, nearDistance, squares, reach = Infinity, colorOf, keepsAll = false }) {
  const crowd = { name, things, nearDistance, reach, parts: [], nearCopies: null, far, distant,
    keepsAll };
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
    const column = Math.floor(((thing.x - GROUND_WEST) / GROUND_SIZE) * squares);
    const row = Math.floor(((thing.z - GROUND_NORTH) / GROUND_SIZE) * squares);
    lists[clamp(row, 0, squares - 1) * squares + clamp(column, 0, squares - 1)].push(i);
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
    sortPart(crowd, part, -1, group.position);  // at first all far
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

/** Things of a part that are nearer than nearDistance to the camera at eye go to the near copies,
    starting at slot nearCount. Returns the new nearCount. */
function sortPart(crowd, part, nearDistance, eye, nearCount = 0) {
  let farCount = 0;
  let count = nearCount;
  for (const i of part.list) {
    const thing = crowd.things[i];
    if (Math.hypot(thing.x - eye.x, thing.y - eye.y, thing.z - eye.z) < nearDistance) {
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

/** Sorts the things anew for the camera at eye. Only the parts near the camera need it. */
function sortCrowd(crowd, eye) {
  if (crowd.nearCopies === null) {
    return;
  }
  let nearCount = 0;
  for (const part of crowd.parts) {
    // Distance from the camera to the rectangle around the things of this part
    const dx = Math.max(part.left - eye.x, 0, eye.x - part.right);
    const dz = Math.max(part.top - eye.z, 0, eye.z - part.bottom);
    const isClose = Math.hypot(dx, dz) < crowd.nearDistance;
    if (isClose || !part.isAllFar) {
      const distance = isClose ? crowd.nearDistance : 0;
      nearCount = sortPart(crowd, part, distance, eye, nearCount);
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
  if (distance < 270) {
    return 1;
  }
  return distance < 650 ? 0.5 : 0.25;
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

/** Far parts are only drawn if they have things and are not too far away. In the distance they
    are thinned out and get the simplest shape. */
function showFarParts(crowd, place) {
  for (const part of crowd.parts) {
    const { copies } = part;
    const sphere = copies.boundingSphere;
    const distance = sphere.center.distanceTo(place) - sphere.radius;
    const share = crowd.keepsAll ? 1 : shareShown(distance);
    if (part.isAllFar && share !== part.share) {
      thinPart(crowd, part, share);
    }
    copies.geometry = share < 1 ? crowd.distant.shape : crowd.far.shape;
    copies.visible = copies.count > 0 && distance < crowd.reach;
  }
}


// ----- Small things near the camera -----

/** What the ground is like at the corners of its triangles, for small plants. Every corner is
    computed when it is first needed. The shares go from 0 to 255. */
const GROUND_SHARES = ['grass', 'forest', 'jungle', 'desert', 'beach', 'rocky', 'steep', 'alpine'];
const groundInfo = { isKnown: new Uint8Array(GRID_COUNT * GRID_COUNT),
  rockColors: new Uint8Array(GRID_COUNT * GRID_COUNT * 3) };
for (const name of GROUND_SHARES) {
  groundInfo[name] = new Uint8Array(GRID_COUNT * GRID_COUNT);
}

/** On the meadow at the start only grass and flowers grow, beside the path to the runway. */
function isOnStartMeadow(x, z) {
  return outsideOfBox(x, z, START_FIELD, 30) <= 0 && distanceToPath(x, z) > 4;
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
  const x = GROUND_WEST + column * GROUND_CELL;
  const z = GROUND_NORTH + row * GROUND_CELL;
  const height = heightGrid[index];
  const water = waterLevel(x, z);
  const aboveWater = height - water;
  const steep = gridSteepness(column, row);
  const toVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  const isGreen = isFree(x, z) || isOnStartMeadow(x, z);
  const isOpen = isGreen && !isOnFlatPlace(x, z) ? 1 : 0;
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
  if (shares.rocky > 0 || shares.alpine > 0 || shares.beach > 0) {
    rockColorAt(x, z, height, placeColor);
    groundInfo.rockColors[index * 3] = Math.round(255 * clamp(placeColor.r, 0, 1));
    groundInfo.rockColors[index * 3 + 1] = Math.round(255 * clamp(placeColor.g, 0, 1));
    groundInfo.rockColors[index * 3 + 2] = Math.round(255 * clamp(placeColor.b, 0, 1));
  }
  groundInfo.isKnown[index] = 1;
}

/** What the ground is like at x, z: mixed from the four corners around it. */
function describeGround(x, z, ground) {
  const gridX = (x - GROUND_WEST) / GROUND_CELL;
  const gridZ = (z - GROUND_NORTH) / GROUND_CELL;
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
  ground.rockColor.setRGB(0, 0, 0);
  for (const [cornerColumn, cornerRow, weight] of corners) {
    learnCorner(cornerColumn, cornerRow);
    const index = cornerRow * GRID_COUNT + cornerColumn;
    for (const name of GROUND_SHARES) {
      ground[name] += (groundInfo[name][index] / 255) * weight;
    }
    ground.color.r += (groundPaint.paint[index * 4] / 255) ** 2 * weight;
    ground.color.g += (groundPaint.paint[index * 4 + 1] / 255) ** 2 * weight;
    ground.color.b += (groundPaint.paint[index * 4 + 2] / 255) ** 2 * weight;
    ground.rockColor.r += (groundInfo.rockColors[index * 3] / 255) * weight;
    ground.rockColor.g += (groundInfo.rockColors[index * 3 + 1] / 255) * weight;
    ground.rockColor.b += (groundInfo.rockColors[index * 3 + 2] / 255) * weight;
  }
  ground.height = surfaceHeight(x, z);
  return ground;
}

const keepShade = (ground, random, color) => color.setScalar(0.85 + 0.3 * random);

/** Small stones have the color of the rock around them. */
const likeRock = (ground, random, color) => color.copy(ground.rockColor)
  .multiplyScalar(0.8 + 0.5 * random);

const DRY_GRASS = new THREE.Color('#d9c27a');

/** Small things near the camera. cell: in every square of this size at most one of them grows,
    grows(ground) is the chance for it. radius: how far from the camera they are drawn. sinks: how
    deep they reach into the ground, in meters. */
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
    name: 'stumps', build: buildStump, material: WOOD_MATERIAL, cell: 13, radius: 60,
    size: [0.8, 1.3], colorOf: keepShade, liesFlat: true, sinks: 0.1,
    grows: (ground) => 0.3 * smoothstep(0.35, 0.7, ground.forest) * ground.grass,
  },
  {
    name: 'logs', build: buildLog, material: WOOD_MATERIAL, cell: 16, radius: 60,
    size: [0.8, 1.2], colorOf: keepShade, liesFlat: true, sinks: 0.12,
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
    size: [0.7, 1.5], colorOf: likeRock, liesFlat: true,
    grows: (ground) => 0.45 * ground.rocky * smoothstep(0.75, 0.6, ground.steep)
      + 0.3 * ground.alpine,
  },
  {
    name: 'pebbles', build: buildPebbles, material: STONE_MATERIAL, cell: 3, radius: 40,
    size: [0.7, 1.6], colorOf: likeRock, liesFlat: true,
    grows: (ground) => 0.2 * ground.beach + 0.3 * ground.rocky,
  },
  {
    name: 'beach finds', build: buildBeachFinds, material: FIGURE_MATERIAL, cell: 7, radius: 40,
    size: [0.9, 1.3], colorOf: keepShade, liesFlat: true, grows: (ground) => 0.22 * ground.beach,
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

const coverGround = { color: new THREE.Color(), rockColor: new THREE.Color() };

/** The pieces of work for putting the small things of a kind around the camera at x, z: a few
    rows of squares at a time, and at the end all of them are shown. */
function coverWork(cover, x, z) {
  const firstRow = Math.floor((z - cover.radius) / cover.cell);
  const lastRow = Math.floor((z + cover.radius) / cover.cell);
  const work = [() => { cover.count = 0; }];
  for (let row = firstRow; row <= lastRow; row += ROWS_AT_ONCE) {
    const end = Math.min(row + ROWS_AT_ONCE - 1, lastRow);
    work.push(() => placeRows(cover, x, z, row, end));
  }
  work.push(() => showCover(cover));
  return work;
}

/** Is this place on the square of the ground, and not right at its edge? */
function isOnGrid(x, z) {
  return Math.min(x - GROUND_WEST, z - GROUND_NORTH) > 8
    && Math.max(x - GROUND_WEST, z - GROUND_NORTH) < GROUND_SIZE - 8;
}

/** Puts small things on some rows of squares around x, z. Every square of the size cell gets its
    own random numbers from hash(), so the same place always gets the same plants. */
function placeRows(cover, x, z, firstRow, lastRow) {
  const { copies, cell, radius, seed } = cover;
  const firstColumn = Math.floor((x - radius) / cell);
  const lastColumn = Math.floor((x + radius) / cell);
  for (let row = firstRow; row <= lastRow; row += 1) {
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const spotX = (column + hash(column, row, seed + 1)) * cell;
      const spotZ = (row + hash(column, row, seed + 2)) * cell;
      const distance = Math.hypot(spotX - x, spotZ - z);
      if (distance > radius || !isOnGrid(spotX, spotZ)) {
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
      if (cover.liesFlat) {
        upFromSlope(spotX, spotZ, 1.2, 1, placeUp);
        placeTurn.premultiply(placeTilt.setFromUnitVectors(UP_AXIS, placeUp));
      }
      placeSpot.set(spotX, ground.height - (cover.sinks ?? 0.04), spotZ);
      placeSize.setScalar(grow);
      copies.setMatrixAt(cover.count, placeMatrix.compose(placeSpot, placeTurn, placeSize));
      copies.setColorAt(cover.count, cover.colorOf(ground, hash(column, row, seed + 5),
        placeColor));
      cover.count += 1;
    }
  }
}

function hideCover({ copies }) {
  copies.visible = false;
}

/** The new places of the small things go to the graphics card. */
function showCover({ copies, count }) {
  copies.count = count;
  copies.visible = count > 0;
  copies.instanceMatrix.needsUpdate = true;
  copies.instanceColor.needsUpdate = true;
}


// ----- Lava -----

/** Lava: dark plates of crust drift on the melt, between them it glows. At the edge of a pool,
    where cooling goes from 0 to 1, it is cold. liftsFar: far away, where the ground is drawn with
    large triangles, it is lifted, so that it does not sink into them. */
function makeLavaMaterial(liftsFar = false) {
  const material = new THREE.MeshBasicMaterial();
  material.customProgramCacheKey = () => `lava ${liftsFar}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fireTime = fireTime;
    shader.uniforms.rockPicture = { value: ROCK_PICTURE };
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `attribute float cooling;
        varying float lavaCooling;
        varying vec2 lavaSpot;
        void main() {
          lavaCooling = cooling;
          lavaSpot = position.xz;`);
    if (liftsFar) {
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.y += max(0.0, distance(position.xz, cameraPosition.xz) - 240.0) * 0.006;`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float fireTime;
        uniform sampler2D rockPicture;
        varying float lavaCooling;
        varying vec2 lavaSpot;
        void main() {`)
      .replace('#include <color_fragment>', `
        vec2 flow = vec2(texture2D(rockPicture, lavaSpot * 0.02 + fireTime * 0.004).a,
          texture2D(rockPicture, lavaSpot * 0.02 - fireTime * 0.003 + 0.5).a);
        vec4 crust = texture2D(rockPicture, lavaSpot * 0.055 + flow * 0.35);
        vec4 fine = texture2D(rockPicture, lavaSpot * 0.17 + flow * 0.6);
        float pulse = 0.5 + 0.5 * sin(fireTime * 0.9 + 12.0 * flow.x);
        float heat = 1.25 - 1.0 * crust.b - 0.35 * fine.b + 0.35 * (flow.y - 0.4) + 0.12 * pulse;
        heat -= 0.9 * smoothstep(0.55, 1.0, lavaCooling + 0.25 * (fine.a - 0.5));
        vec3 lava = mix(vec3(0.035, 0.012, 0.01), vec3(0.5, 0.03, 0.005),
          smoothstep(0.28, 0.5, heat));
        lava = mix(lava, vec3(1.0, 0.25, 0.02), smoothstep(0.46, 0.68, heat));
        lava = mix(lava, vec3(1.0, 0.72, 0.18), smoothstep(0.68, 0.98, heat));
        diffuseColor.rgb = lava;`);
  };
  return material;
}

/** The pools of lava on the floor of the crater: their middle, their radius, how long they are
    along z, and a number for their wavy edge. */
function findLavaPools() {
  const random = createRandom(13);
  const pools = [];
  for (let number = 0; number < 5; number += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 8 + random() * 45;
    pools.push({ number, x: VOLCANO.x + distance * Math.cos(angle),
      z: VOLCANO.z + distance * Math.sin(angle), radius: 5 + random() * 8,
      long: 0.75 + random() * 0.5 });
  }
  return pools;
}

const LAVA_POOLS = findLavaPools();

/** How far the edge of a pool is from its middle in a direction, as a share of its radius. */
function poolWave({ number }, around) {
  return 0.85 + 0.5 * (spaceNoise(Math.cos(around) * 1.6 + 9, number,
    Math.sin(around) * 1.6 + 9, 14) - 0.35);
}

/** Is there a pool of lava at this place? Its cold edge does not count. */
function isOnLavaPool(x, z) {
  return LAVA_POOLS.some((pool) => {
    const dx = x - pool.x;
    const dz = (z - pool.z) / pool.long;
    return Math.hypot(dx, dz) < 0.88 * pool.radius * poolWave(pool, Math.atan2(dz, dx));
  });
}

/** Pools of glowing lava on the floor of the crater, each with a wavy edge. */
function buildLava() {
  const SIDES = 36;
  const RINGS = [0, 0.55, 0.85, 1];
  const places = [];
  const cooling = [];
  const corners = [];
  for (const pool of LAVA_POOLS) {
    const { x, z, radius, long } = pool;
    const first = places.length / 3;
    for (const ring of RINGS) {
      for (let side = 0; side < SIDES; side += 1) {
        const around = (side / SIDES) * Math.PI * 2;
        const wave = poolWave(pool, around);
        places.push(x + Math.cos(around) * radius * ring * wave, VOLCANO.floor + 0.1,
          z + Math.sin(around) * radius * ring * wave * long);
        cooling.push(ring);
      }
    }
    for (let ring = 0; ring < RINGS.length - 1; ring += 1) {
      for (let side = 0; side < SIDES; side += 1) {
        const a = first + ring * SIDES + side;
        const b = first + ring * SIDES + ((side + 1) % SIDES);
        corners.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.setAttribute('cooling', new THREE.Float32BufferAttribute(cooling, 1));
  shape.setIndex(corners);
  const lava = new THREE.Mesh(shape, makeLavaMaterial());
  lava.name = 'lava';
  return lava;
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
  const stoneShapes = { boulder: [buildBoulder(true), buildBoulder(false)],
    cliff: [buildCliff(true), buildCliff(false)], crag: [buildCrag(true), buildCrag(false)] };
  const solidShapes = { boulder: stoneShapes.boulder[0], cliff: stoneShapes.cliff[0],
    crag: stoneShapes.crag[0] };
  settleThings(places, solidShapes);
  makeObstacles(places, solidShapes);
  const crystalColor = (thing, color) => color.copy(colorOfCrystal(thing));
  const crowd = (name, shapes, settings) => makeCrowd(group, places[name], shapes,
    { name, colorOf: colorOfThing, ...settings });
  const asStone = (shape) => ({ shape, material: STONE_MATERIAL });
  const treeShapes = (build, material) => [build(NEAR), build(FAR), build(DISTANT)]
    .map((shape) => ({ shape, material }));
  const crowds = [
    crowd('spruce', [{ shape: buildSpruce(), material: NEEDLE_MATERIAL },
      { shape: buildFarSpruce(0, 4), material: SKIRT_MATERIAL },
      { shape: buildFarSpruce(0, 3, 5), material: SKIRT_MATERIAL }],
    { nearDistance: 90, squares: 7, reach: 1700 }),
    crowd('snowSpruce', [{ shape: buildSpruce(0.8), material: NEEDLE_MATERIAL },
      { shape: buildFarSpruce(0.8, 4), material: SKIRT_MATERIAL },
      { shape: buildFarSpruce(0.8, 3, 5), material: SKIRT_MATERIAL }],
    { nearDistance: 90, squares: 4, reach: 1700 }),
    crowd('leafTree', treeShapes(buildLeafTree, LEAF_MATERIAL),
      { nearDistance: 90, squares: 7, reach: 1500 }),
    crowd('birch', treeShapes(buildBirch, BIRCH_MATERIAL),
      { nearDistance: 85, squares: 5, reach: 1300 }),
    crowd('jungleTree', treeShapes(buildJungleTree, JUNGLE_MATERIAL),
      { nearDistance: 105, squares: 5, reach: 1700 }),
    crowd('palm', treeShapes(buildPalm, PALM_MATERIAL),
      { nearDistance: 100, squares: 4, reach: 1500 }),
    crowd('cactus', treeShapes(buildCactus, CACTUS_MATERIAL),
      { nearDistance: 80, squares: 3, reach: 1000 }),
    crowd('bush', treeShapes(buildBush, LEAF_MATERIAL),
      { nearDistance: 60, squares: 6, reach: 280 }),
    crowd('boulder', stoneShapes.boulder.map(asStone),
      { nearDistance: 80, squares: 6, reach: 700 }),
    crowd('cliff', stoneShapes.cliff.map(asStone),
      { nearDistance: 150, squares: 5, reach: 1800 }),
    crowd('crag', stoneShapes.crag.map(asStone),
      { nearDistance: 160, squares: 4, reach: 2200 }),
    makeCrowd(group, CRYSTALS, [null, { shape: buildCrystal(), material: GLOW_MATERIAL }],
      { name: 'crystals', squares: 4, reach: 200, colorOf: crystalColor }),
    crowd('giantTree', [buildGiantTree(NEAR), buildGiantTree(FAR)].map((shape) => ({ shape,
      material: GIANT_MATERIAL })), { nearDistance: 160, squares: 1, keepsAll: true }),
  ];
  const covers = COVER_KINDS.map((kind) => makeCover(group, kind));
  group.add(buildLava());
  const counts = {};
  for (const [name, list] of Object.entries(places)) {
    counts[name] = list.length;
  }
  group.userData = { crowds, covers, counts, places, sortedAt: null, work: [] };
  return group;
}

/** For every picture: the wind blows. When the camera has moved a few meters, the things near it
    are sorted anew, the small plants are put around it, and the shadows are painted: a little of
    it in every picture, so that none of them comes late. At the start everything at once.
    isHighUp: in the airplane so high that nobody sees the small plants. */
function moveNature(group, seconds, place, isHighUp = false) {
  const data = group.userData;
  windTime.value += seconds;
  const isFirst = data.sortedAt === null;
  const way = isFirst ? Infinity : place.distanceTo(data.sortedAt);
  // The work of the last time is finished first, but not if the camera is somewhere else by now
  if ((way > NEAR_STEP && data.work.length === 0) || way > 5 * NEAR_STEP) {
    const eye = place.clone();
    const plants = isHighUp ? data.covers.map((cover) => () => hideCover(cover))
      : data.covers.flatMap((cover) => coverWork(cover, eye.x, eye.z));
    data.work = [...data.crowds.map((crowd) => () => sortCrowd(crowd, eye)), ...plants,
      ...shadeWork(data.crowds, eye.x, eye.z)];
    data.sortedAt = eye;
  }
  const start = performance.now();
  const longest = WORK_SHARE * seconds * 1000;
  while (data.work.length > 0 && (isFirst || performance.now() - start <= longest)) {
    data.work.shift()();
  }
  for (const crowd of data.crowds) {
    showFarParts(crowd, place);
  }
}
