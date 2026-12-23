/*
 * The field at the start: a path to the north with pens on both sides. In every pen one kind of
 * creature walks, hops or flies to and fro, so that one can look at each of them from all sides.
 * Plants, swords and the glass case turn slowly. The creatures of the sea swim in the pool at
 * the end of the path. Every pen has a sign with its number and name. Where the field is comes
 * from island.js (SHOWCASE), the creatures from monsters.js and creatures.js.
 */
'use strict';

const PATH_HALF = 3.2;        // half the width of the gravel path
const PEN_DEPTH = 34;         // from the path to the back fence
const FENCE_HEIGHT = 1.0;     // low enough to jump over
const SHOWN_FROM = 50;        // creatures of the field farther from the camera are not drawn

/** Flying creatures fly at this height above the field. */
const FLIGHT_HEIGHTS = { Flugsaurier: 7, Rumpelvogel: 4, Fledermaus: 2.6, Schmetterling: 1.6 };

/** Length along its way, width and height of a figure, without its shadow. */
function measureFigure(figure) {
  const box = new THREE.Box3();
  figure.updateMatrixWorld(true);
  figure.traverse((part) => {
    if (part.isMesh && part.name !== 'shadow') {
      box.expandByObject(part);
    }
  });
  const size = box.getSize(new THREE.Vector3());
  return { length: Math.max(size.x, size.z), width: Math.min(size.x, size.z), height: size.y };
}

/** A creature of the field: the same fields as the creatures of the island (see makeCreatures
    in creatures.js), and its way to and fro. line: from and to along z, at x = fixed; or along
    x at z = fixed if isAcross. */
function makeParadeCreature(kind, figure, line) {
  const creature = {
    kind, figure, parts: [], seed: line.seed, x: 0, y: 0, z: 0, heading: 0,
    speed: 0, stride: 0, rest: 0, direction: 1, line, along: 0, turning: 0, waited: 0,
  };
  figure.traverse((part) => {
    if (part.userData.motion !== undefined) {
      creature.parts.push(part);
    }
  });
  return creature;
}

/** The pens: one for every kind of the land and the air, on both sides of the path. Larger
    creatures get wider pens. Returns [{ kind, side, from, to, figures }]. */
function planPens(kinds, buildAll) {
  const pens = [];
  const filled = { west: 0, east: 0 };
  const firstZ = SHOWCASE.z + SHOWCASE.halfLength - 22;     // the south end, near the start
  for (const kind of kinds) {
    const figures = buildAll(kind);
    const longest = (kind.size ?? 1) * Math.max(...figures.map((figure) =>
      measureFigure(figure).length));
    for (const figure of figures) {
      figure.scale.setScalar(kind.size ?? 1);
    }
    const width = clamp(longest * 2.8 + 10, 14, 42);
    const side = filled.west <= filled.east ? 'west' : 'east';
    const from = firstZ - filled[side];
    pens.push({ kind, side, from, to: from - width, longest, figures });
    filled[side] += width;
  }
  return pens;
}

/** The x of a line at this distance from the path, on one side. */
function besidePath(side, distance) {
  return side === 'west' ? SHOWCASE.x - PATH_HALF - distance : SHOWCASE.x + PATH_HALF + distance;
}

/** A fence from a to b: posts and two rails. Every 0.6 m it is an obstacle. */
function addFence(shapes, obstacleList, [ax, az], [bx, bz], gap = null) {
  const length = Math.hypot(bx - ax, bz - az);
  const posts = Math.max(1, Math.round(length / 2.5));
  const wood = '#a5774a';
  const isInGap = (part) => gap !== null && Math.abs(part - 0.5) * length < gap / 2;
  for (let k = 0; k <= posts; k += 1) {
    const part = k / posts;
    if (isInGap(part)) {
      continue;
    }
    const x = lerp(ax, bx, part);
    const z = lerp(az, bz, part);
    shapes.box(0.14, FENCE_HEIGHT + 0.1, 0.14, wood, [x, SHOWCASE.level + FENCE_HEIGHT / 2, z]);
  }
  const angle = Math.atan2(bx - ax, bz - az);
  const pieces = gap === null ? [[0, 1]] : [[0, 0.5 - gap / 2 / length], [0.5 + gap / 2 / length,
    1]];
  for (const [start, end] of pieces) {
    const middleX = lerp(ax, bx, (start + end) / 2);
    const middleZ = lerp(az, bz, (start + end) / 2);
    for (const height of [0.45, 0.85]) {
      shapes.box(0.06, 0.1, (end - start) * length, '#c08a55',
        [middleX, SHOWCASE.level + height, middleZ], [0, angle, 0]);
    }
  }
  for (let along = 0; along <= length; along += 0.6) {
    if (!isInGap(along / length)) {
      obstacleList.push({ x: lerp(ax, bx, along / length), z: lerp(az, bz, along / length),
        radius: 0.12, top: SHOWCASE.level + FENCE_HEIGHT });
    }
  }
}

/** Fences around a pen, with a gate toward the path. */
function fencePen(shapes, obstacleList, pen) {
  const front = besidePath(pen.side, 0.4);
  const back = besidePath(pen.side, PEN_DEPTH);
  addFence(shapes, obstacleList, [front, pen.from], [back, pen.from]);
  addFence(shapes, obstacleList, [front, pen.to], [back, pen.to]);
  addFence(shapes, obstacleList, [back, pen.from], [back, pen.to]);
  addFence(shapes, obstacleList, [front, pen.from], [front, pen.to], 4);
}


// ----- Signs with names -----

const SIGN_SLOTS = [2, 16];               // columns and rows of names on the picture

/** One picture with all names, so that all signs are drawn at once. */
function paintSigns(texts) {
  const canvas = document.createElement('canvas');
  canvas.width = 512 * SIGN_SLOTS[0];
  canvas.height = 128 * SIGN_SLOTS[1];
  const pen = canvas.getContext('2d');
  texts.forEach((text, i) => {
    const left = (i % SIGN_SLOTS[0]) * 512;
    const top = Math.floor(i / SIGN_SLOTS[0]) * 128;
    pen.fillStyle = '#f7ecd2';
    pen.fillRect(left, top, 512, 128);
    pen.strokeStyle = '#8a5a32';
    pen.lineWidth = 10;
    pen.strokeRect(left + 5, top + 5, 502, 118);
    pen.fillStyle = '#3a2414';
    let size = 54;
    do {
      pen.font = `bold ${size}px "Comic Sans MS", "Chalkboard SE", "Comic Neue", sans-serif`;
      size -= 2;
    } while (pen.measureText(text).width > 470 && size > 20);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(text, left + 256, top + 66);
  });
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 4;
  return picture;
}

/** The boards of all signs: two sides each, with the part of the picture for their name. */
function buildSignBoards(signs, picture) {
  const places = [];
  const spots = [];
  const normals = [];
  const corners = [];
  signs.forEach(({ x, z, facing }, i) => {
    const left = (i % SIGN_SLOTS[0]) / SIGN_SLOTS[0];
    const right = left + 1 / SIGN_SLOTS[0];
    const top = 1 - Math.floor(i / SIGN_SLOTS[0]) / SIGN_SLOTS[1];
    const bottom = top - 1 / SIGN_SLOTS[1];
    const y = SHOWCASE.level + 1.75;
    for (const side of [1, -1]) {
      // The board faces the direction facing (an angle), the back side the other way
      const outX = Math.sin(facing) * side;
      const outZ = Math.cos(facing) * side;
      const alongX = -outZ;
      const alongZ = outX;
      const first = places.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        places.push(x + alongX * a * 1.5 + outX * 0.06, y + b * 0.38, z + alongZ * a * 1.5
          + outZ * 0.06);
        spots.push(a < 0 ? left : right, b < 0 ? bottom : top);
        normals.push(outX, 0, outZ);
      }
      corners.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  shape.setIndex(corners);
  const boards = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map: picture }));
  boards.name = 'signs';
  return boards;
}


// ----- The field together -----

/** Is a kind of creature at home in the water? Those swim in the pool. */
const livesInWater = (kind) => kind.way === 'swim' || kind.home === inShallowSea
  || kind.floats === true;

function buildShowcase(scene) {
  const group = new THREE.Group();
  group.name = 'showcase';
  const buildAll = (kind) => {
    const figures = [];
    const variants = kind.variants ?? 1;
    for (let variant = 0; variant < variants; variant += 1) {
      figures.push(kind.build(variant));
    }
    return figures;
  };
  const shapes = new Shapes();
  const obstacleList = [];
  const creatureList = [];
  const signs = [];
  const random = createRandom(808);

  // The pens of the land and the air
  const pens = planPens(KINDS.filter((kind) => !livesInWater(kind)), buildAll);
  for (const pen of pens) {
    fencePen(shapes, obstacleList, pen);
    signs.push({ text: pen.kind.name, x: besidePath(pen.side, -0.2), z: (pen.from + pen.to) / 2,
      facing: pen.side === 'west' ? Math.PI / 2 : -Math.PI / 2 });
    shapes.box(0.12, 1.5, 0.12, '#8a5a32', [besidePath(pen.side, -0.2), SHOWCASE.level + 0.75,
      (pen.from + pen.to) / 2]);
    pen.figures.forEach((figure, variant) => {
      const middle = Math.min(PEN_DEPTH / 2, pen.longest * 1.1 + 7);
      const distance = middle + (variant - (pen.figures.length - 1) / 2) * Math.max(4,
        pen.longest * 1.6);
      const margin = pen.longest / 2 + 2;
      const line = { fixed: besidePath(pen.side, distance), from: pen.from - margin,
        to: pen.to + margin, seed: random() * 100, height: FLIGHT_HEIGHTS[pen.kind.name] ?? 0,
        waterLevel: null, isAcross: false };
      group.add(figure);
      creatureList.push(makeParadeCreature(pen.kind, figure, line));
    });
  }

  // The pool: every creature of the water in its own part
  const waterKinds = KINDS.filter(livesInWater);
  const pool = SHOWCASE_POOL;
  const part = (pool.halfWidth * 2) / waterKinds.length;
  waterKinds.forEach((kind, number) => {
    const left = pool.x - pool.halfWidth + number * part;
    signs.push({ text: kind.name, x: left + part / 2, z: pool.z + pool.halfLength + 1.6,
      facing: 0 });
    shapes.box(0.12, 1.5, 0.12, '#8a5a32', [left + part / 2, SHOWCASE.level + 0.75,
      pool.z + pool.halfLength + 1.6]);
    buildAll(kind).forEach((figure, variant, all) => {
      const z = pool.z + (variant - (all.length - 1) / 2) * 5;
      // Along x, from the left to the right end of its part
      const line = { fixed: z, from: left + 3, to: left + part - 3, seed: random() * 100,
        height: 0, waterLevel: pool.level, isAcross: true };
      group.add(figure);
      creatureList.push(makeParadeCreature(kind, figure, line));
    });
  });

  const texts = signs.map((sign, i) => `${i + 1} ${sign.text}`);
  group.add(buildSignBoards(signs, paintSigns(texts)));
  const fences = new THREE.Mesh(shapes.finish(), FIGURE_MATERIAL);
  fences.name = 'fences';
  group.add(fences);
  addObstacles(obstacleList);
  scene.add(group);
  return { group, creatures: creatureList };
}

/** Where a creature of the field is on its way: along its line, turning at both ends. */
function paradeStep(creature, seconds) {
  const { kind, line } = creature;
  const length = Math.abs(line.to - line.from);
  const speed = kind.speed ?? 0;
  if (speed === 0 || length < 0.5) {
    return;
  }
  if (creature.turning > 0) {
    // At the end of its way it stops and turns around
    creature.turning -= seconds;
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 5));
  } else {
    creature.speed = lerp(creature.speed, speed, Math.min(1, seconds * 3));
    creature.along += creature.direction * creature.speed * seconds;
    creature.stride += creature.speed * seconds;
    if (creature.along > length || creature.along < 0) {
      creature.along = clamp(creature.along, 0, length);
      creature.direction *= -1;
      creature.turning = 1.4;
    }
  }
  // The heading turns smoothly toward the way it goes next
  const goesUp = Math.sign(line.to - line.from) * creature.direction > 0;
  let wanted = goesUp ? 0 : Math.PI;                          // along z
  if (line.isAcross) {
    wanted = goesUp ? Math.PI / 2 : -Math.PI / 2;             // along x
  }
  let turn = wanted - creature.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  creature.heading += turn * Math.min(1, seconds * 3);
}

/** The height of a creature of the field: in the air, on the grass, on the floor of the pool,
    swimming in it or floating on it. */
function paradeHeight(creature) {
  const { kind, line } = creature;
  if (line.waterLevel === null) {
    return SHOWCASE.level + line.height;
  }
  if (kind.floats) {
    return line.waterLevel;
  }
  if (kind.way === 'swim') {
    return line.waterLevel + kind.depth;
  }
  return groundHeight(creature.x, creature.z);
}

/** For every picture: the creatures near the camera move, the others are not drawn. */
function moveShowcase(showcase, seconds, time) {
  for (const creature of showcase.creatures) {
    const { kind, line } = creature;
    const middle = lerp(line.from, line.to, 0.5);
    const middleX = line.isAcross ? middle : line.fixed;
    const middleZ = line.isAcross ? line.fixed : middle;
    const distance = Math.hypot(middleX - camera.position.x, middleZ - camera.position.z);
    creature.figure.visible = distance < SHOWN_FROM;
    if (!creature.figure.visible) {
      continue;
    }
    paradeStep(creature, seconds);
    if (kind.throwsFire) {
      showThrowing(creature, seconds);              // see flames.js
    }
    if (kind.spraysAcid) {
      showSpraying(creature, seconds);              // see leaves.js
    }
    if (kind.crackles) {
      showLightning(creature, seconds, time);       // see lightning.js
    }
    if (kind.isBoss) {
      showBossShots(creature, time);                // see dragon.js
    }
    if (kind.way === 'dino') {
      showWhip(creature, seconds);                  // see dino.js
    }
    if (kind.way === 'trex' && creature.speed < 0.3 && (creature.biting ?? 0) === 0) {
      creature.biting = 1;                          // it snaps at the end of its way
    }
    creature.biting = Math.max(0, (creature.biting ?? 0) - seconds / 0.45);
    if (kind.way === 'caveman') {
      showSpear(creature, seconds, time);           // see caveman.js
    }
    if (kind.way === 'antenna') {
      showClaws(creature, time);                    // see antenna.js
    }
    const along = line.from + Math.sign(line.to - line.from) * creature.along;
    creature.x = line.isAcross ? along : line.fixed;
    creature.z = line.isAcross ? line.fixed : along;
    creature.y = paradeHeight(creature);
    if (kind.way === 'stay' || kind.way === 'item' || kind.way === 'plant') {
      creature.heading += seconds * 0.4;             // turns slowly, to be seen from all sides
    }
    if (kind.way === 'item') {
      creature.y += 1 + 0.15 * Math.sin(time * 2 + creature.seed);
    }
    animateCreature(creature, time);
  }
}
