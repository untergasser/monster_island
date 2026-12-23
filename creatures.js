/*
 * Where the monsters and animals live and how they move: on the land, in the caves, in the air
 * and in the sea. Their bodies are built in monsters.js. Creatures far from the player are not
 * drawn and move only now and then.
 */
'use strict';

const wander = createRandom(99);          // chance for the ways of the creatures


// ----- Where creatures can be -----

/** Not in front of a cave: there the ground has a hole. */
function isFarFromCaves(x, z) {
  for (const cave of CAVES) {
    const openings = cave.isOpenAtEnd ? [cave.points[0], cave.points.at(-1)] : [cave.points[0]];
    for (const [openX, openZ] of openings) {
      if (Math.hypot(x - openX, z - openZ) < 24) {
        return false;
      }
    }
  }
  return true;
}

const distanceToVolcano = (x, z) => Math.hypot(x - VOLCANO.x, z - VOLCANO.z);

/** Dry land that is not too steep, not in the crater and not on the field at the start. */
function onOpenLand(x, z, steepest) {
  return isDry(x, z, 0.5) && steepness(x, z) < steepest
    && distanceToVolcano(x, z) > VOLCANO.craterRadius && outsideOfBox(x, z, SHOWCASE, 12) > 10;
}

/** Such land, and not in front of a cave. */
function onLand(x, z, steepest = 0.42) {
  return onOpenLand(x, z, steepest) && isFarFromCaves(x, z);
}

/** Such land, also in front of a cave and in its entrance, only not on the mountain above its
    tunnel: for the Dunkeldinos and the Neandertaler, which come out of the caves (dino.js,
    caveman.js). */
function nearCaves(x, z) {
  const inCave = findInCave(x, z);
  const isAboveTunnel = inCave !== null && groundHeight(x, z) > inCave.floor + 0.5;
  return onOpenLand(x, z, 0.42) && !isAboveTunnel;
}

const onSteepLand = (x, z) => onLand(x, z, 0.62);
const onMeadow = (x, z) => onLand(x, z) && forestShare(x, z) < 0.35 && groundHeight(x, z) < 90
  && distanceToVolcano(x, z) > VOLCANO.foot && desertShare(x, z) < 0.3
  && jungleShare(x, z) < 0.3;
const inForest = (x, z) => onLand(x, z) && forestShare(x, z) > 0.55;
const inJungle = (x, z) => onLand(x, z) && jungleShare(x, z) > 0.5;
const inDesert = (x, z) => onLand(x, z) && desertShare(x, z) > 0.55;
const onMountain = (x, z) => onSteepLand(x, z) && groundHeight(x, z) > 120;
const inCrater = (x, z) => distanceToVolcano(x, z) < 60;
const inSea = (x, z) => groundHeight(x, z) < -2.5 && waterLevel(x, z) === 0
  && Math.hypot(x, z) < 1650;
const nearCoast = (x, z) => inSea(x, z) && groundHeight(x, z) < -3 && groundHeight(x, z) > -14
  && Math.hypot(x - LAGOON.x, z - LAGOON.z) > LAGOON.radius + 40;
const inShallowSea = (x, z) => inSea(x, z) && groundHeight(x, z) > -6;
const inLake = (x, z) => {
  const lake = lakeAt(x, z);
  return lake !== null && lake.level - groundHeight(x, z) > 0.6
    && lake.level - groundHeight(x, z) < 4;
};
const onBeach = (x, z) => groundHeight(x, z) > 1 && groundHeight(x, z) < 3
  && waterLevel(x, z) === 0 && steepness(x, z) < 0.2;


// ----- The kinds of creatures -----

const PUFF_COLORS = ['#ff7fc8', '#f7a8dc', '#e05ab0'];

/** Colors of the guinea pigs: fur and patch. */
const GUINEA_COLORS = [['#9b6235', '#f1e2c8'], ['#f6f1ea', '#e08a3a'], ['#2f2a2a', '#f3efe9'],
  ['#d9822b', '#f6f1ea'], ['#8f8a86', '#f6f1ea']];

/** Near the field at the start: here lives the first of the kinds with nearStart. */
const START_MEADOW = [START.x + 110, START.z - 90, 50];

/** way: how it moves. speed in meters per second, step: swing of the legs per meter. home:
    where it may live, ground: where it may walk (onLand if not given), roam: how far from home.
    seen: up to this distance it is drawn. dot: its color on the map. */
const KINDS = [
  { name: 'Flammenwesen', build: buildFlame, count: 12, way: 'flame', speed: 5.5, step: 2.2,
    seen: 220, dot: '#ff8a1f', body: 0.5, throwsFire: true },
  { name: 'Blattmonster', build: buildLeaf, count: 18, way: 'leaf', speed: 1.3, step: 6,
    seen: 140, dot: '#6fbf4a', body: 0.35, spraysAcid: true },
  { name: 'Blitzmensch', build: buildLightningMan, count: 5, way: 'storm', speed: 3.5, step: 2.4,
    seen: 260, dot: '#ffd92e', body: 0.5, crackles: true },
  { name: 'Bossdrache', build: buildBossDragon, count: 1, way: 'boss', speed: 1.5, step: 1,
    home: inCrater, ground: inCrater, area: [VOLCANO.x, VOLCANO.z, 60], roam: 40, seen: 600,
    dot: '#ff2020', isBoss: true, body: 3 },
  { name: 'Dunkeldino', build: buildDarkDino, count: 8, way: 'dino', speed: 2.5, step: 1.9,
    seen: 220, dot: '#55505a', body: 0.7 },
  { name: 'T-Rex', build: buildTrex, count: 6, way: 'trex', speed: 2.4, step: 1.6,
    home: inJungle, roam: 100, seen: 240, dot: '#3f9e3a', body: 1.2, bites: true },
  { name: 'Sternmonster', build: buildStarMonster, count: 9, way: 'walk', speed: 1.5, step: 6,
    home: inDesert, roam: 60, seen: 140, dot: '#e8262d', body: 0.5 },
  { name: 'Antennenmonster', build: buildAntennaMonster, count: 7, way: 'antenna', speed: 1.5,
    step: 5, home: inForest, roam: 50, seen: 140, dot: '#5aa9f0', body: 0.6 },
  { name: 'Neandertaler', build: buildCaveman, count: 6, way: 'caveman', speed: 1.6, step: 2.4,
    seen: 180, dot: '#e8813a', body: 0.6 },
  { name: 'Puschel', build: (variant) => buildPuff(PUFF_COLORS[variant], variant + 1),
    variants: 3, count: 20, way: 'hop', speed: 1.6, step: 3.2, home: onMeadow, roam: 40,
    seen: 100, dot: '#ff7fc8', nearStart: true, body: 0.35 },
  { name: 'Fleischfressende Pflanze', variants: 2, count: 14, way: 'plant', size: 3,
    build: (variant) => (variant === 0 ? buildPlant('#e02a2a', WHITE)
      : buildPlant('#ff7fc8', '#c2185b')), seen: 200, dot: '#c2185b' },
  { name: 'Spinne', build: buildSpider, count: 12, way: 'spider', speed: 1.3, step: 9, seen: 80,
    dot: '#e02a2a' },
  { name: 'Fledermaus', build: buildBat, count: 12, way: 'caveFly', speed: 3.5, seen: 80,
    dot: '#2a2630' },
  { name: 'Flugsaurier', build: buildPterosaur, count: 5, way: 'pterosaur', speed: 11,
    height: 60, home: onMeadow, radius: 150, seen: 700, dot: '#f08a2a' },
  { name: 'Rumpelvogel', build: buildFlameBird, count: 8, way: 'fly', speed: 6, height: 24,
    home: onLand, radius: 60, seen: 260, dot: '#e8262d' },
  { name: 'Schmetterling', build: buildButterfly, count: 20, way: 'flutter', speed: 1.6,
    height: 1.8, home: onMeadow, radius: 7, seen: 70, dot: null, nearStart: true },
  { name: 'Flugzeugwesen', build: buildPlaneCreature, count: 8, way: 'walk', speed: 2, step: 2,
    home: onMeadow, roam: 90, seen: 220, dot: '#f27aa0', body: 0.9 },
  { name: 'Pferd', build: buildHorse, count: 8, way: 'walk', speed: 2.2, step: 2.1, rests: 0.5,
    home: onMeadow, roam: 110, seen: 240, dot: '#b5652b', nearStart: true, body: 0.9 },
  { name: 'Meerschweinchen', build: (variant) => buildGuineaPig(...GUINEA_COLORS[variant]),
    variants: 5, count: 40, way: 'guinea', speed: 0.9, step: 14, rests: 0.5, home: onMeadow,
    roam: 25, seen: 60, dot: null, nearStart: true, body: 0.25, middle: 0.2 },
  { name: 'Oktopus', build: buildOctopus, count: 6, way: 'swim', speed: 1.2, depth: -0.55,
    home: nearCoast, ground: inSea, roam: 80, seen: 220, dot: '#f48fd0' },
  { name: 'Tinti', build: buildSquid, count: 8, way: 'swim', speed: 2.2, depth: -0.2,
    home: nearCoast, ground: inSea, roam: 100, seen: 220, dot: '#f25ab4' },
  { name: 'Sepia', build: buildCuttlefish, count: 5, way: 'swim', speed: 1.6, depth: 0,
    home: nearCoast, ground: inSea, roam: 140, seen: 320, dot: '#7fd6ff' },
  { name: 'Koralle', build: (variant) => buildCoral(variant + 5), variants: 4, count: 24,
    way: 'stay', home: inShallowSea, apart: 35, seen: 150, dot: null },
  { name: 'Seerose', build: buildWaterLily, count: 14, way: 'stay', home: inLake, floats: true,
    area: [LAKES[1].x, LAKES[1].z, LAKES[1].radius * 1.2], apart: 10, seen: 200, dot: null },
  { name: 'Schwert', build: buildSword, count: 6, way: 'item', seen: 120, dot: '#ffd92e',
    spots: [onBeach, inForest, onMountain, onMeadow, inDesert, inJungle], apart: 150 },
  { name: 'Schwert in der Vitrine', build: buildSwordCase, count: 1, way: 'stay', seen: 60,
    dot: null, at: swordCaseSpot },
];

/** At the end of the crystal cave, a few meters before its back wall. */
function swordCaseSpot() {
  const cave = CAVES.find((one) => one.name === 'Kristallhöhle');
  const [x, z] = cave.points.at(-1);
  const [beforeX, beforeZ] = cave.points.at(-2);
  const length = Math.hypot(x - beforeX, z - beforeZ);
  return { x: x - ((x - beforeX) / length) * 2, z: z - ((z - beforeZ) / length) * 2,
    y: cave.floors.at(-1), heading: Math.atan2(beforeX - x, beforeZ - z) };
}


// ----- Making the creatures -----

const creatures = [];

/** A random place where test() is true, not too close to the others. area: [x, z, radius] to
    search in a small circle, else on the whole island. */
function findHome(random, test, others, apart, area = [0, 0, ISLAND_RADIUS * 1.15]) {
  let best = null;
  const [middleX, middleZ, radius] = area;
  for (let tries = 0; tries < 1500; tries += 1) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * radius;
    const x = middleX + Math.cos(angle) * distance;
    const z = middleZ + Math.sin(angle) * distance;
    if (!test(x, z)) {
      continue;
    }
    best = { x, z };
    const isAlone = others.every((other) => Math.hypot(other.x - x, other.z - z) > apart);
    if (isAlone) {
      break;
    }
  }
  return best;
}

function makeCreatures(scene) {
  const random = createRandom(1234);
  const templates = new Map();
  for (const kind of KINDS) {
    const homes = [];
    for (let i = 0; i < kind.count; i += 1) {
      const variant = i % (kind.variants ?? 1);
      const key = kind.name + variant;
      if (!templates.has(key)) {
        templates.set(key, kind.build(variant));
      }
      const figure = cloneFigure(templates.get(key));
      const creature = {
        kind, figure, index: creatures.length, parts: [], seed: random() * 100,
        x: 0, y: 0, z: 0, heading: random() * Math.PI * 2, speed: 0, stride: random() * 10,
        homeX: 0, homeZ: 0, goalX: 0, goalZ: 0, timer: 0, isResting: false, rest: 0,
        angle: random() * Math.PI * 2, radius: 1, direction: random() < 0.5 ? -1 : 1,
        cave: null, along: 0, side: 0, waited: 0,
      };
      figure.traverse((part) => {
        if (part.userData.motion !== undefined) {
          creature.parts.push(part);
        }
      });
      if (placeCreature(creature, random, homes, i)) {
        scene.add(figure);
        creatures.push(creature);
      }
    }
  }
}

/** Puts a creature at its home. false if there is no place for it. */
function placeCreature(creature, random, homes, number) {
  const { kind } = creature;
  if (kind.way === 'flame') {
    startInVolcano(creature, number);           // see flames.js
    return true;
  }
  if (kind.way === 'leaf') {
    startInTree(creature, number);              // see leaves.js
    return true;
  }
  if (kind.way === 'storm') {
    waitForRain(creature);                      // see lightning.js
    return true;
  }
  if (kind.way === 'dino') {
    startInCave(creature, number);              // see dino.js
    return true;
  }
  if (kind.way === 'caveman') {
    findCavemanHome(creature, number);          // see caveman.js
    return true;
  }
  if (kind.way === 'plant') {
    plantNearTree(creature, number);            // see plant.js
    return true;
  }
  if (kind.way === 'spider') {
    spinWeb(creature, number);                  // see spider.js
    return true;
  }
  if (kind.way === 'cave' || kind.way === 'caveFly') {
    creature.cave = CAVES[number % CAVES.length];
    const total = creature.cave.lengths.at(-1);
    creature.along = 12 + random() * (total - 18);
    creature.side = (random() - 0.5) * 0.8;
    return true;
  }
  if (kind.at !== undefined) {
    const spot = kind.at();
    Object.assign(creature, { x: spot.x, y: spot.y, z: spot.z, heading: spot.heading });
    return true;
  }
  const test = kind.spots === undefined ? kind.home : kind.spots[number % kind.spots.length];
  const apart = kind.apart ?? kind.roam ?? kind.radius ?? 60;
  const area = number === 0 && kind.nearStart ? START_MEADOW : kind.area;
  const home = findHome(random, test, homes, apart, area);
  if (home === null) {
    return false;
  }
  homes.push(home);
  Object.assign(creature, { homeX: home.x, homeZ: home.z, x: home.x, z: home.z,
    goalX: home.x, goalZ: home.z });
  creature.radius = (kind.radius ?? 1) * (0.7 + 0.6 * random());
  creature.y = groundHeight(home.x, home.z) + (kind.height ?? 0);
  return true;
}


// ----- Moving -----

function turnToward(creature, goal, most) {
  let turn = goal - creature.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  creature.heading += clamp(turn, -most, most);
}

/** A new goal near home, or a little rest. */
function chooseGoal(creature) {
  const { kind } = creature;
  const ground = kind.ground ?? onLand;
  creature.isResting = wander() < (kind.rests ?? 0.25);
  if (creature.isResting) {
    creature.timer = 2 + wander() * 5;
    return;
  }
  for (let tries = 0; tries < 6; tries += 1) {
    const angle = wander() * Math.PI * 2;
    const distance = Math.sqrt(wander()) * (kind.roam ?? 30);
    const x = creature.homeX + Math.sin(angle) * distance;
    const z = creature.homeZ + Math.cos(angle) * distance;
    if (ground(x, z)) {
      creature.goalX = x;
      creature.goalZ = z;
      break;
    }
  }
  creature.timer = 8 + wander() * 10;
}

/** One step at the wanted speed where isGround(x, z) allows it, around trees and stones.
    Returns false if the ground did not allow the step. */
function stepAhead(creature, seconds, wanted, isGround) {
  creature.speed = lerp(creature.speed, wanted, Math.min(1, seconds * 4));
  const step = creature.speed * seconds;
  const x = creature.x + Math.sin(creature.heading) * step;
  const z = creature.z + Math.cos(creature.heading) * step;
  const isAllowed = isGround(x, z);
  if (isAllowed) {
    creature.x = x;
    creature.z = z;
    creature.stride += step;
  }
  creature.y = groundHeight(creature.x, creature.z);
  pushOutOfObstacles(creature, creature.kind.body ?? 0.5);
  creature.y = groundHeight(creature.x, creature.z);
  return isAllowed;
}

/** Walking, hopping and swimming: to a goal, then to the next one. */
function walkAround(creature, seconds) {
  const { kind } = creature;
  creature.timer -= seconds;
  if (creature.timer <= 0) {
    chooseGoal(creature);
  }
  let wanted = 0;
  if (!creature.isResting) {
    const toX = creature.goalX - creature.x;
    const toZ = creature.goalZ - creature.z;
    if (Math.hypot(toX, toZ) < 1.5) {
      creature.timer = 0;
    } else {
      turnToward(creature, Math.atan2(toX, toZ), seconds * 2);
      wanted = kind.speed;
    }
  }
  creature.speed = lerp(creature.speed, wanted, Math.min(1, seconds * 3));
  creature.rest = lerp(creature.rest, creature.isResting ? 1 : 0, Math.min(1, seconds * 2));
  const step = creature.speed * seconds;
  const x = creature.x + Math.sin(creature.heading) * step;
  const z = creature.z + Math.cos(creature.heading) * step;
  const ground = kind.ground ?? onLand;
  const isNearHome = Math.hypot(x - creature.homeX, z - creature.homeZ) < (kind.roam ?? 30) * 1.1;
  if (isNearHome && ground(x, z)) {
    creature.x = x;
    creature.z = z;
    creature.stride += step;
    if (kind.body !== undefined) {
      // Around trees and stones, as the player
      creature.y = groundHeight(x, z);
      pushOutOfObstacles(creature, kind.body);
    }
  } else {
    creature.speed = 0;
    creature.timer = 0;
  }
  creature.y = kind.way === 'swim' ? kind.depth : groundHeight(creature.x, creature.z);
}

/** Where a flyer is on its wide circle at a time, along the ground: { x, z }. */
function circlePlace(creature, time) {
  const wobble = 1 + 0.25 * Math.sin(time * 0.13 + creature.seed);
  return {
    x: creature.homeX + Math.cos(creature.angle) * creature.radius * wobble,
    z: creature.homeZ + Math.sin(creature.angle) * creature.radius * wobble,
  };
}

/** Flying in wide circles high above the ground. */
function flyAround(creature, seconds, time) {
  const { kind } = creature;
  creature.angle += (kind.speed / creature.radius) * seconds * creature.direction;
  const { x, z } = circlePlace(creature, time);
  if (Math.hypot(x - creature.x, z - creature.z) > 0.001) {
    creature.heading = Math.atan2(x - creature.x, z - creature.z);
  }
  creature.x = x;
  creature.z = z;
  const ground = Math.max(0, groundHeight(x, z));
  let wanted = ground + kind.height * (0.85 + 0.3 * Math.sin(time * 0.2 + creature.seed));
  if (kind.way === 'flutter') {
    wanted = ground + kind.height + 0.5 * Math.sin(time * 2.3 + creature.seed);
  }
  creature.y = Math.max(ground + 1, lerp(creature.y, wanted, Math.min(1, seconds * 0.8)));
  creature.speed = kind.speed;
  creature.stride += kind.speed * seconds;
}

/** The middle line of a cave at a distance along it from the entrance. */
function caveSpot(cave, along) {
  let i = 0;
  while (i < cave.points.length - 2 && cave.lengths[i + 1] < along) {
    i += 1;
  }
  const [ax, az, aWidth, aRoof] = cave.points[i];
  const [bx, bz, bWidth, bRoof] = cave.points[i + 1];
  const length = cave.lengths[i + 1] - cave.lengths[i];
  const part = clamp((along - cave.lengths[i]) / length, 0, 1);
  return {
    x: lerp(ax, bx, part), z: lerp(az, bz, part),
    floor: lerp(cave.floors[i], cave.floors[i + 1], part),
    width: lerp(aWidth, bWidth, part), roof: lerp(aRoof, bRoof, part),
    alongX: (bx - ax) / length, alongZ: (bz - az) / length,
  };
}

/** Spiders and bats go to and fro in their cave. */
function moveInCave(creature, seconds, time) {
  const { kind, cave } = creature;
  const total = cave.lengths.at(-1);
  creature.along += creature.direction * kind.speed * seconds;
  if (creature.along > total - 5) {
    creature.direction = -1;
  } else if (creature.along < 10) {
    creature.direction = 1;
  } else if (wander() < seconds * 0.05) {
    creature.direction *= -1;
  }
  creature.side = clamp(creature.side + (wander() - 0.5) * seconds * 0.8, -0.6, 0.6);
  const spot = caveSpot(cave, creature.along);
  const side = creature.side * spot.width;
  creature.x = spot.x - spot.alongZ * side;
  creature.z = spot.z + spot.alongX * side;
  creature.heading = Math.atan2(spot.alongX * creature.direction, spot.alongZ * creature.direction);
  creature.y = spot.floor;
  if (kind.way === 'caveFly') {
    creature.y += spot.roof * (0.5 + 0.12 * Math.sin(time * 1.7 + creature.seed));
  }
  creature.speed = kind.speed;
  creature.stride += kind.speed * seconds;
}

/** Things that stay where they are: on the ground, on the sea floor or on the water. */
function stayThere(creature) {
  if (creature.kind.at !== undefined) {
    return;
  }
  if (creature.kind.floats) {
    creature.y = waterLevel(creature.x, creature.z);
  } else {
    creature.y = groundHeight(creature.x, creature.z);
  }
}

/** A sword floats above the ground and turns, so that one sees it from far. */
function floatThere(creature, seconds, time) {
  creature.y = groundHeight(creature.x, creature.z) + 1 + 0.15 * Math.sin(time * 2 + creature.seed);
  creature.heading += seconds * 1.2;
}

const WAYS = {
  walk: walkAround, hop: walkAround, swim: walkAround, fly: flyAround, flutter: flyAround,
  cave: moveInCave, caveFly: moveInCave, stay: stayThere, item: floatThere,
};


// ----- Drawing -----

/** Legs, wings and arms move, see moves() in monsters.js. */
function animateCreature(creature, time) {
  const { kind } = creature;
  const moving = Math.min(1, creature.speed / Math.max(0.1, kind.speed ?? 1));
  const phase = creature.stride * (kind.step ?? 2);
  for (const part of creature.parts) {
    const { motion, rest } = part.userData;
    if (motion.type === 'pulse') {
      part.scale.y = 1 + Math.sin(time * motion.speed + motion.phase + creature.seed)
        * motion.amount;
      continue;
    }
    let angle = 0;
    if (motion.type === 'walk') {
      angle = Math.sin(phase * motion.speed + motion.phase) * motion.amount * moving;
    } else {
      angle = Math.sin(time * motion.speed + motion.phase + creature.seed) * motion.amount;
    }
    if (motion.isOpening) {
      angle = creature.holding ? 0.05 : -Math.abs(angle);     // shut while it holds her
    }
    if (motion.grazes) {
      angle += creature.rest * 0.9;               // the head goes down to the grass
    }
    if (motion.throws) {
      // A quick swing forward when it throws, see creature.throwing in flames.js
      angle -= 1.2 * Math.sin(Math.PI * clamp(creature.throwing ?? 0, 0, 1));
    }
    if (motion.aims) {
      angle -= 1.7 * (creature.aiming ?? 0);      // the arms rise forward, see lightning.js
    }
    if (motion.flight) {
      // Wings beat strongly in the air and are folded up on the ground, see dragon.js
      const flying = creature.flying ?? 0;
      angle = angle * lerp(0.1, 1, flying) + (1 - flying) * motion.fold;
    }
    if (motion.bites) {
      angle += 0.65 * Math.sin(Math.PI * clamp(creature.biting ?? 0, 0, 1));   // see trex.js
    }
    part.rotation.set(rest[0], rest[1], rest[2]);
    part.rotation[motion.axis] += angle;
    if (motion.steps !== undefined) {
      // A spider leg is lifted while it swings forward, see buildSpider() in monsters.js
      const forward = -motion.steps * Math.cos(phase * motion.speed + motion.phase);
      part.rotation.z += motion.steps * motion.lift * Math.max(0, forward) * moving;
    }
    if (motion.curls) {
      part.rotation.x -= rest[0] * (creature.uncurl ?? 0);    // the tail unrolls, see dino.js
    }
    if (motion.isSpear) {
      part.scale.setScalar(creature.hasSpear === false ? 0.001 : 1);    // see caveman.js
    }
    if (motion.isClaws) {
      part.scale.setScalar(creature.hasClaws === false ? 0.001 : 1);    // see antenna.js
    }
    if (motion.vanishes) {
      part.scale.setScalar(creature.isInvisible ? 0.001 : 1);           // see spider.js
    }
  }
  let lift = 0;
  if (kind.way === 'hop') {
    lift = Math.abs(Math.sin(phase * 0.5)) * 0.35 * moving;
  }
  creature.figure.position.set(creature.x, creature.y + lift, creature.z);
  creature.figure.rotation.y = creature.heading;
  creature.figure.rotation.z = creature.tilt ?? 0;         // a falling leaf rocks
  if (kind.way === 'fly') {
    creature.figure.rotation.z = -0.3 * creature.direction;      // it leans into the curve
  }
}

/** How far into its cave the player is, from the nearest opening. */
function depthInCave(inCave) {
  const { cave, segment, part } = inCave;
  const along = lerp(cave.lengths[segment], cave.lengths[segment + 1], part);
  return cave.isOpenAtEnd ? Math.min(along, cave.lengths.at(-1) - along) : along;
}

/** Can the player see this creature? Only near her, and cave creatures only from their cave.
    Deep in a cave she sees nothing outside. */
function isInSight(creature, distance) {
  if (distance > creature.kind.seen) {
    return false;
  }
  const playerCave = player.cave === null ? null : player.cave.cave;
  if (creature.cave !== null) {
    const [x, z] = creature.cave.points[0];
    return playerCave === creature.cave || Math.hypot(player.x - x, player.z - z) < 40;
  }
  return playerCave === null || depthInCave(player.cave) < 25 || creature.kind.at !== undefined;
}

/** A Dunkeldino whipped a creature away: it flies, speedX and speedZ in meters per second. */
function flingCreature(creature, speedX, speedZ) {
  creature.flung = { speedX, speedY: 5, speedZ };
}

/** Flying after a whip, until it hits a tree or a stone, or lands. A guinea pig that follows
    the player is hit then, like her (guinea.js), but not when it lands in water. */
function flyAway(creature, seconds, time) {
  const { flung } = creature;
  creature.x += flung.speedX * seconds;
  creature.z += flung.speedZ * seconds;
  flung.speedY -= 18 * seconds;
  creature.y += flung.speedY * seconds;
  if (pushOutOfObstacles(creature, creature.kind.body ?? 0.5).isHit) {
    flung.speedX = 0;
    flung.speedZ = 0;
  }
  const ground = groundHeight(creature.x, creature.z);
  if (creature.y <= ground) {
    creature.y = ground;
    creature.flung = null;
    if (creature.pet && waterLevel(creature.x, creature.z) < ground + 0.3) {
      hitTarget(creature, time, 'whip');
    }
  }
}

/** Moves all creatures. Far from the player only every tenth picture, nobody sees it. */
function moveCreatures(seconds, time, frame) {
  for (const creature of creatures) {
    const distance = Math.hypot(creature.x - player.x, creature.z - player.z);
    const isSeen = isInSight(creature, distance);
    creature.isSeen = isSeen;
    creature.waited += seconds;
    if (!isSeen && (frame + creature.index) % 10 !== 0) {
      creature.figure.visible = false;
      continue;
    }
    if (creature.flung) {
      flyAway(creature, Math.min(1, creature.waited), time);
    } else {
      WAYS[creature.kind.way](creature, Math.min(1, creature.waited), time);
    }
    creature.waited = 0;
    creature.figure.visible = isSeen && creature.isHidden !== true;
    if (creature.figure.visible) {
      animateCreature(creature, time);
    }
  }
}

/** Dots for the map: creatures near the player, and always the boss. */
function creatureDots() {
  const dots = [];
  for (const creature of creatures) {
    const { kind } = creature;
    const distance = Math.hypot(creature.x - player.x, creature.z - player.z);
    if (kind.dot !== null && creature.isHidden !== true && (distance < 400 || kind.isBoss)) {
      dots.push({ x: creature.x, z: creature.z, color: kind.dot, isBig: kind.isBoss === true });
    }
  }
  return dots;
}
