/*
 * Where the monsters and animals live and how they move: on the land, in the caves, in the air
 * and in the sea. Their bodies are built in monsters.js, reptiles.js, flyers.js, animals.js and
 * sea.js. Creatures far from the player are not drawn and move only now and then.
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
const fromIslandMiddle = (x, z) => Math.hypot(x - ISLAND_MIDDLE.x, z - ISLAND_MIDDLE.z);

/** Dry land that is not too steep, not in the crater and not on the runway. */
function onOpenLand(x, z, steepest) {
  return isDry(x, z, 0.5) && steepness(x, z) < steepest
    && distanceToVolcano(x, z) > VOLCANO.craterRadius && outsideOfBox(x, z, RUNWAY, 4) > 6;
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

const onMeadow = (x, z) => onLand(x, z) && forestShare(x, z) < 0.35 && groundHeight(x, z) < 90
  && distanceToVolcano(x, z) > VOLCANO.foot && desertShare(x, z) < 0.3
  && jungleShare(x, z) < 0.3;
const inForest = (x, z) => onLand(x, z) && forestShare(x, z) > 0.55;
const inJungle = (x, z) => onLand(x, z) && jungleShare(x, z) > 0.5;
const inDesert = (x, z) => onLand(x, z) && desertShare(x, z) > 0.55;
const onHighland = (x, z) => onLand(x, z) && outsideOfHighland(x, z) < 0;
const inCrater = (x, z) => distanceToVolcano(x, z) < 60;
const inSea = (x, z) => groundHeight(x, z) < -2.5 && waterLevel(x, z) === 0
  && fromIslandMiddle(x, z) < 1850;
const nearCoast = (x, z) => inSea(x, z) && groundHeight(x, z) < -3 && groundHeight(x, z) > -14
  && Math.hypot(x - LAGOON.x, z - LAGOON.z) > LAGOON.radius + 40;
const inShallowSea = (x, z) => inSea(x, z) && groundHeight(x, z) > -6;
const inLake = (x, z) => {
  const lake = lakeAt(x, z);
  return lake !== null && lake.level - groundHeight(x, z) > 0.6
    && lake.level - groundHeight(x, z) < 4;
};


// ----- The kinds of creatures -----

const PUFF_COLORS = ['#ff7fc8', '#f7a8dc', '#e05ab0'];

/** Colors of the carnivorous plants: head and spots. */
const PLANT_COLORS = [['#e02a2a', WHITE], ['#ff7fc8', '#c2185b']];

/** Colors of the guinea pigs: fur and patch. */
const GUINEA_COLORS = [['#9b6235', '#f1e2c8'], ['#f6f1ea', '#e08a3a'], ['#2f2a2a', '#f3efe9'],
  ['#d9822b', '#f6f1ea'], ['#8f8a86', '#f6f1ea']];

/** Around the start: here live the first ones of the kinds with nearStart. */
const START_MEADOW = [START.x, START.z - 80, 95];
const START_BAY = [START.x, START.z + 200, 130];         // the sea before the beach there

/** build(variant, isNear): makes its figure, with the fine skin for near the camera or with the
    coarse one for far away. way: how it moves. speed in meters per second, step: how fast its
    parts swing per meter if it has no legs that walk. home: where it may live, ground: where it
    may walk (onLand if not given), roam: how far from home. nearStart: so many live at the start,
    or in the startArea. leans: on a slope it stands on all
    its feet. huntsOnGround: it cannot reach who flies. seen: up to this distance it is drawn.
    dot: its color on the map. body: how far it stays away from trees and stones. widest: see
    bodyOfFigure(). lives: so many blows it bears (see fight.js), isAnimal: then it gives meat.
    isThing: nothing alive, and the map always shows it. isSolid: one cannot walk through it, like
    through everything with lives. */
const KINDS = [
  { name: 'Flammenwesen', build: buildFlame, count: 12, way: 'flame', speed: 5.5, lives: 3,
    seen: 340, dot: '#ff8a1f', body: 0.5 },
  { name: 'Blattmonster', build: buildLeaf, count: 16, way: 'leaf', speed: 1.3, lives: 3,
    seen: 240, dot: '#6fbf4a', body: 0.35 },
  { name: 'Blitzmensch', build: buildLightningMan, count: 5, way: 'storm', speed: 3.5, lives: 3,
    seen: 380, dot: '#ffd92e', body: 0.5 },
  { name: 'Bossdrache', build: buildBossDragon, count: 1, way: 'boss', speed: 1.5, lives: 12,
    home: inCrater, ground: inCrater, area: [VOLCANO.x, VOLCANO.z, 60], roam: 40, seen: 900,
    dot: '#ff2020', isBoss: true, body: 3 },
  { name: 'Dunkeldino', build: buildDarkDino, count: 8, way: 'dino', speed: 2.5, lives: 6,
    seen: 340, dot: '#55505a', body: 0.7, huntsOnGround: true },
  { name: 'T-Rex', build: buildTrex, count: 6, way: 'trex', speed: 2.4, lives: 6,
    home: inJungle, roam: 100, seen: 380, dot: '#3f9e3a', body: 1.2, huntsOnGround: true },
  { name: 'Sternmonster', build: buildStarMonster, count: 9, way: 'walk', speed: 1.5, lives: 3,
    home: inDesert, roam: 60, seen: 280, dot: '#e8262d', body: 0.5 },
  { name: 'Antennenmonster', build: buildAntennaMonster, count: 7, way: 'antenna', speed: 1.5,
    lives: 3, home: inForest, roam: 50, seen: 280, dot: '#5aa9f0', body: 0.6 },
  { name: 'Neandertaler', build: buildCaveman, count: 8, way: 'caveman', speed: 1.6, lives: 3,
    seen: 320, dot: '#e8813a', body: 0.6 },
  { name: 'Puschel', build: (variant, isNear) => buildPuff(PUFF_COLORS[variant], isNear),
    variants: 3, count: 20, way: 'hop', speed: 1.6, step: 3.2, lives: 3, home: onMeadow,
    roam: 40, seen: 180, dot: '#ff7fc8', nearStart: 2, body: 0.35 },
  { name: 'Fleischfressende Pflanze', variants: 2, count: 14, way: 'plant', size: 3, lives: 3,
    body: 0.9,
    build: (variant, isNear) => buildPlant(...PLANT_COLORS[variant], isNear), seen: 320,
    dot: '#c2185b' },
  { name: 'Spinne', build: buildSpider, count: 12, way: 'spider', speed: 1.3, step: 9, seen: 120,
    dot: '#e02a2a', lives: 3, body: 0.45 },
  { name: 'Fledermaus', build: buildBat, count: 12, way: 'caveFly', speed: 3.5, seen: 130,
    dot: '#2a2630', lives: 1, isAnimal: true, middle: 0, widest: 0.15 },
  { name: 'Flugsaurier', build: buildPterosaur, count: 16, way: 'pterosaur', speed: 11,
    height: 80, home: onMeadow, radius: 150, seen: 1100, dot: '#f08a2a', lives: 3,
    isAnimal: true, widest: 0.4 },
  { name: 'Rumpelvogel', build: buildFlameBird, count: 8, way: 'fly', speed: 6, height: 24,
    home: onLand, radius: 60, seen: 400, dot: '#e8262d', lives: 3, widest: 0.35 },
  { name: 'Schmetterling', build: buildButterfly, count: 20, way: 'flutter', speed: 1.6,
    height: 1.8, home: onMeadow, radius: 7, seen: 110, dot: null, nearStart: 4 },
  { name: 'Flugzeug', build: (variant, isNear) => buildPlane(variant, isNear), count: 1,
    way: 'plane', seen: 1200, dot: '#e2302c', body: 0.8, widest: 0.8, isThing: true,
    isSolid: true },
  { name: 'Pferd', build: buildHorse, count: 9, way: 'horse', speed: 2.2, rests: 0.5, lives: 3,
    isAnimal: true, home: onMeadow, roam: 110, seen: 380, dot: '#b5652b', nearStart: 2,
    body: 0.9, leans: true },
  { name: 'Meerschweinchen', build: (variant, isNear) => buildGuineaPig(GUINEA_COLORS[variant],
    isNear), variants: 5, count: 90, way: 'guinea', speed: 0.9, step: 14, rests: 0.5, lives: 1,
    isAnimal: true, home: onMeadow, roam: 25, seen: 110, dot: null, nearStart: 10, body: 0.25,
    middle: 0.2, leans: true },
  { name: 'Oktopus', build: buildOctopus, count: 6, way: 'swim', speed: 1.2, depth: -0.55, lives: 3,
    isAnimal: true, body: 0.6,
    home: nearCoast, ground: inSea, roam: 80, seen: 300, dot: '#f48fd0' },
  { name: 'Tinti', build: buildSquid, count: 14, way: 'tinti', speed: 2.2, depth: -0.2, lives: 3,
    isAnimal: true, body: 0.35, nearStart: 2, startArea: START_BAY,
    home: nearCoast, ground: inSea, roam: 100, seen: 300, dot: '#f25ab4' },
  { name: 'Sepia', build: buildCuttlefish, count: 5, way: 'swim', speed: 1.6, depth: 0.62,
    lives: 3, isAnimal: true, body: 0.8, size: 1.25, home: nearCoast, ground: inSea, roam: 140,
    seen: 400, dot: '#7fd6ff', attacksBoats: true },
  { name: 'Koralle', build: (variant, isNear) => buildCoral(variant + 5, isNear), variants: 4,
    count: 24, way: 'stay', home: inShallowSea, apart: 35, seen: 200, dot: null },
  { name: 'Seerose', build: buildWaterLily, count: 14, way: 'stay', home: inLake, floats: true,
    area: [LAKES[1].x, LAKES[1].z, LAKES[1].radius * 1.2], apart: 10, seen: 260, dot: null },
  { name: 'Schwert', build: buildSword, count: 6, way: 'item', size: 1.4, seen: 260,
    dot: '#ffd92e', isThing: true },
  { name: 'Schwert in der Vitrine', build: buildSwordCase, count: 1, way: 'case', seen: 60,
    dot: null, at: swordCaseSpot, isSolid: true },
  { name: 'Boot', build: (variant, isNear) => buildBoat(variant, isNear), count: 15, way: 'boat',
    speed: 5, step: 0.62, size: 1.25, seen: 400, dot: '#8a5530', isThing: true },
  { name: 'Mumie', build: (variant, isNear) => buildMummy(variant, isNear), count: 1, way: 'mummy',
    speed: 2.3, lives: 5, seen: 90, dot: '#f3e7c0', body: 0.4 },
  { name: 'Sarkophag', build: (variant, isNear) => buildCoffin(variant, isNear), count: 1,
    way: 'stay', seen: 90, dot: null, at: () => coffinSpot(), isSolid: true },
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

const WHOLE_ISLAND = [ISLAND_MIDDLE.x, ISLAND_MIDDLE.z, 1720];

/** A random place where test() is true, not too close to the others. area: [x, z, radius] to
    search in a small circle, else on the whole island. */
function findHome(random, test, others, apart, area = WHOLE_ISLAND) {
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

const templates = new Map();
const coarseTemplates = [];       // those that still wait for their fine skins

/** How wide, how tall and how long a figure is, in meters: [x, y, z]. */
function sizeOfFigure(figure) {
  const box = new THREE.Box3();
  for (const part of figure.children) {
    if (part.isSkinnedMesh) {
      part.geometry.computeBoundingBox();
      box.union(part.geometry.boundingBox);
    }
  }
  return box.getSize(new THREE.Vector3()).toArray();
}

/** Turns the bones of a figure as they are when it stands, for example with its tail curled.
    sway: how far its tail swings to a side, from -1 to 1. */
function poseFigure(figure, sway) {
  figure.traverse((part) => {
    const { motion, rest } = part.userData;
    if (part.isBone && rest !== undefined) {
      part.rotation.set(...rest);
      if (motion.type === 'wave' && motion.axis === 'y') {
        part.rotation.y += sway * motion.amount;
      }
    }
  });
  figure.updateMatrixWorld(true);
}

const BODY_SLICES = 11;           // a body is cut into so many slices from its back to its front

/** The body of a figure as seen from above, for bumping into it: where its back and its front are,
    and how far each of its slices reaches to the sides, all in meters. Of a figure that stands only
    what is between the knees and the head of the player. widest: at most so wide, because wings are
    in nobody's way. */
function bodyOfFigure(figure, scale, widest = Infinity) {
  const points = [];
  const spot = new THREE.Vector3();
  let [lowest, highest] = [Infinity, -Infinity];
  for (const sway of [-0.5, 0.5]) {                         // a long tail sways to both sides
    poseFigure(figure, sway);
    for (const part of figure.children.filter((child) => child.isSkinnedMesh)) {
      for (let i = 0; i < part.geometry.attributes.position.count; i += 3) {
        part.getVertexPosition(i, spot).multiplyScalar(scale);
        points.push(spot.toArray());
        lowest = Math.min(lowest, spot.y);
        highest = Math.max(highest, spot.y);
      }
    }
  }
  const isStanding = lowest > -0.1;                         // what flies or swims is met anywhere
  const from = isStanding ? Math.min(0.3, 0.2 * highest) : lowest;
  const to = isStanding ? 1.6 : highest;
  const inTheWay = points.filter(([, y]) => y >= from && y <= to);
  const ends = inTheWay.map(([, , z]) => z);
  const [back, front] = ends.reduce(([low, high], z) => [Math.min(low, z), Math.max(high, z)],
    [Infinity, -Infinity]);
  const widths = new Array(BODY_SLICES).fill(0);
  for (const [x, , z] of inTheWay) {
    const slice = Math.min(BODY_SLICES - 1,
      Math.floor(((z - back) / (front - back)) * BODY_SLICES));
    widths[slice] = Math.min(widest, Math.max(widths[slice], Math.abs(x)));
  }
  return { back, front, widths };
}

/** A new figure of a kind: a copy of the template for this kind and variant, which is built only
    once. At first it has only its coarse skin. */
function makeFigure(kind, variant) {
  const key = kind.name + variant;
  if (!templates.has(key)) {
    const template = { kind, variant, figure: kind.build(variant, false), copies: [] };
    template.figure.userData.box = sizeOfFigure(template.figure);
    template.figure.userData.body = bodyOfFigure(template.figure, kind.size ?? 1, kind.widest);
    templates.set(key, template);
    coarseTemplates.push(template);
  }
  const { figure: original, copies } = templates.get(key);
  const figure = cloneFigure(original);
  copies.push(figure);
  // First it leans to the side, then forward, and only then it turns to its heading
  figure.rotation.order = 'YXZ';
  figure.scale.setScalar(kind.size ?? 1);
  return figure;
}

/** Building the fine skins takes longest. So that the game starts sooner, they come after the
    start, one of them with every picture. */
function buildNextFineSkin() {
  const template = coarseTemplates.shift();
  if (template === undefined) {
    return;
  }
  const fine = template.kind.build(template.variant, true);
  for (const figure of template.copies) {
    addFineSkin(figure, fine);
  }
}

/** What every creature needs to be moved. */
function makeCreature(kind, figure, seed) {
  const creature = {
    kind, figure, parts: [], seed, x: 0, y: 0, z: 0, heading: 0, speed: 0, stride: 0,
    walked: 0, steps: seed, lift: 0, rest: 0, waited: 0, isNear: false, isInScene: false,
    box: figure.userData.box.map((size) => size * figure.scale.x), body: figure.userData.body,
    fallen: null, wounds: 0,
    hurtAt: -100, huntTime: 0, restUntil: 0,
  };
  figure.traverse((part) => {
    if (part.userData.motion !== undefined) {
      creature.parts.push(part);
    }
  });
  return creature;
}

function makeCreatures() {
  const random = createRandom(1234);
  for (const kind of KINDS) {
    const homes = [];
    for (let i = 0; i < kind.count; i += 1) {
      const figure = makeFigure(kind, i % (kind.variants ?? 1));
      const creature = Object.assign(makeCreature(kind, figure, random() * 100), {
        index: creatures.length, number: i, heading: random() * Math.PI * 2, steps: random() * 10,
        homeX: 0, homeZ: 0, goalX: 0, goalZ: 0, timer: 0, isResting: false,
        angle: random() * Math.PI * 2, radius: 1, direction: random() < 0.5 ? -1 : 1,
        cave: null, along: 0, side: 0,
      });
      if (placeCreature(creature, random, homes, i)) {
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
  if (kind.way === 'mummy') {
    sleepInCoffin(creature);                    // see mummy.js
    return true;
  }
  if (kind.way === 'boat') {
    return moorBoat(creature, number);          // see boats.js
  }
  if (kind.way === 'plane') {
    RETURNS.plane(creature);                    // see plane.js
    return true;
  }
  if (kind.way === 'item') {
    return placeSword(creature, number);        // see swords.js
  }
  if (kind.way === 'caveFly') {
    creature.cave = WILD_CAVES[number % WILD_CAVES.length];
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
  const apart = kind.apart ?? kind.roam ?? kind.radius ?? 60;
  const isNearStart = number < (kind.nearStart ?? 0);
  const area = isNearStart ? kind.startArea ?? START_MEADOW : kind.area;
  const home = findHome(random, kind.home, homes, apart, area);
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

const FACING = 0.35;              // radians: who looks so nearly at somebody faces him

/** Does a creature look toward a place { x, z }? most: so far beside it, in radians. */
function looksAt(creature, { x, z }, most = FACING) {
  const away = Math.atan2(x - creature.x, z - creature.z) - creature.heading;
  return Math.abs(Math.atan2(Math.sin(away), Math.cos(away))) < most;
}

/** Before every attack a monster turns toward its target, at most so many radians per second.
    Returns true when it faces the target: only then it may attack. */
function turnToTarget(creature, target, seconds, fast) {
  const goal = Math.atan2(target.x - creature.x, target.z - creature.z);
  turnToward(creature, goal, seconds * fast);
  return looksAt(creature, target);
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

// ----- Nobody walks through a creature -----

const nearBody = { x: 0, z: 0 };

/** How wide a creature is for others of its size, from its middle line to its side. */
const halfWidthOf = (creature) => Math.min(creature.kind.body ?? 1, creature.box[0] / 2);

/** How far a place is from the body of a creature: 0 at its edge, negative inside. The body is as
    one sees it from above, with its tail and its arms, see bodyOfFigure(). nearBody is then its
    nearest place, for somebody inside of it the one in its middle. */
function distanceToBody(creature, x, z) {
  const { back, front, widths } = creature.body;
  const aheadX = Math.sin(creature.heading);
  const aheadZ = Math.cos(creature.heading);
  // Seen from the creature: so far ahead of it and so far to its side
  const ahead = (x - creature.x) * aheadX + (z - creature.z) * aheadZ;
  const side = (x - creature.x) * aheadZ - (z - creature.z) * aheadX;
  const long = (front - back) / BODY_SLICES;
  let least = Infinity;
  let nearAhead = 0;
  let nearSide = 0;
  widths.forEach((width, slice) => {
    const onAhead = clamp(ahead, back + slice * long, back + (slice + 1) * long);
    const onSide = clamp(side, -width, width);
    let distance = Math.hypot(ahead - onAhead, side - onSide);
    if (distance === 0) {
      distance = Math.abs(side) - width;                    // inside of this slice
    }
    if (distance < least) {
      least = distance;
      nearAhead = onAhead;
      nearSide = distance > 0 ? onSide : 0;
    }
  });
  nearBody.x = creature.x + aheadX * nearAhead + aheadZ * nearSide;
  nearBody.z = creature.z + aheadZ * nearAhead - aheadX * nearSide;
  return least;
}

/** Pushes the player or a creature { x, y, z } with this radius out of all creatures that are near
    it. The guinea pigs that follow her and the animal she rides are never in the way. */
function pushOutOfCreatures(body, radius) {
  for (const other of creatures) {
    const isFar = Math.abs(other.x - body.x) > 11 || Math.abs(other.z - body.z) > 11;
    const isBody = other.kind.lives !== undefined || other.kind.isSolid === true;
    if (isFar || other === body || !isBody || other.fallen !== null
        || other.isHidden === true || other.pet === true || other === player.riding) {
      continue;
    }
    const isAbove = body.y > other.y + other.box[1] || body.y + 1.6 < other.y;
    // Twice, because in a corner it can be pushed from one part of the body to another one
    for (let k = 0; k < 2 && !isAbove; k += 1) {
      const missing = radius - distanceToBody(other, body.x, body.z);
      if (missing > 0) {
        const dx = body.x - nearBody.x;
        const dz = body.z - nearBody.z;
        const length = Math.max(0.001, Math.hypot(dx, dz));
        body.x += (dx / length) * missing;
        body.z += (dz / length) * missing;
      }
    }
  }
}

/** A creature does not walk into the player either: it stops in front of her and does not push
    her along. */
function stopAtPlayer(creature) {
  const isAbove = Math.abs(player.y - creature.y) > 2.5;
  if (isAbove || !isPlayerThere() || creature === player.riding || creature.pet === true) {
    return;
  }
  const missing = BODY_RADIUS - distanceToBody(creature, player.x, player.z);
  if (missing > 0) {
    const dx = nearBody.x - player.x;
    const dz = nearBody.z - player.z;
    const length = Math.max(0.001, Math.hypot(dx, dz));
    creature.x += (dx / length) * missing;
    creature.z += (dz / length) * missing;
  }
}

/** In a cave creatures go along its middle line. Has this one just walked into the player, coming
    from x, z? Then it has to wait there. */
function walksIntoPlayer(creature, x, z) {
  const isBeside = isPlayerThere() && Math.abs(player.y - creature.y) < 2.5;
  const before = Math.hypot(x - player.x, z - player.z);
  const after = Math.hypot(creature.x - player.x, creature.z - player.z);
  return isBeside && after < before && distanceToBody(creature, player.x, player.z) < BODY_RADIUS;
}


// ----- Hunting -----

const HUNT_TIME = 9;              // seconds a monster runs after somebody, then it gives up
const HUNT_REST = 8;              // seconds it then leaves everybody alone

/** Does a monster still run after its target? It gives up after a while, and at the edge of its
    area: so many meters around x, z. Then it rests and leaves everybody alone. */
function staysOnHunt(creature, target, seconds, time, { x, z, reach }) {
  if (time < creature.restUntil) {
    return false;
  }
  if (target === null) {
    creature.huntTime = Math.max(0, creature.huntTime - seconds);
    return false;
  }
  creature.huntTime += seconds;
  const isOutside = Math.hypot(target.x - x, target.z - z) > reach;
  if (isOutside || creature.huntTime > HUNT_TIME) {
    creature.huntTime = 0;
    creature.restUntil = time + HUNT_REST;
    return false;
  }
  return true;
}


// ----- Walking, swimming, flying -----

/** How high a creature stands at its place: on the ground, or in deep water up to its neck. */
function standHeight({ x, z, box }) {
  return Math.max(groundHeight(x, z), waterLevel(x, z) - 0.6 * box[1]);
}

/** One step at the wanted speed where isGround(x, z) allows it, around trees and stones. Who was
    thrown to a place where it may not be can walk away from there.
    Returns false if the ground did not allow the step. */
function stepAhead(creature, seconds, wanted, isGround) {
  creature.speed = lerp(creature.speed, wanted, Math.min(1, seconds * 4));
  const step = creature.speed * seconds;
  const x = creature.x + Math.sin(creature.heading) * step;
  const z = creature.z + Math.cos(creature.heading) * step;
  const isAllowed = isGround(x, z) || !isGround(creature.x, creature.z);
  if (isAllowed) {
    creature.x = x;
    creature.z = z;
    creature.stride += step;
  } else {
    creature.speed = 0;
  }
  creature.y = standHeight(creature);
  if (creature.isSeen && creature.pet !== true) {
    pushOutOfCreatures(creature, halfWidthOf(creature));
    stopAtPlayer(creature);
  }
  pushOutOfObstacles(creature, creature.kind.body ?? 0.5);
  creature.y = standHeight(creature);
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
  // Not farther from home than it may go; who was thrown or ridden away comes back
  const fromHome = Math.hypot(x - creature.homeX, z - creature.homeZ);
  const isNearHome = fromHome < (kind.roam ?? 30) * 1.1
    || fromHome < Math.hypot(creature.x - creature.homeX, creature.z - creature.homeZ);
  if (isNearHome && (ground(x, z) || !ground(creature.x, creature.z))) {
    creature.x = x;
    creature.z = z;
    creature.stride += step;
    if (kind.body !== undefined) {
      // Around other creatures, trees and stones, as the player
      creature.y = kind.depth ?? groundHeight(x, z);
      if (creature.isSeen) {
        pushOutOfCreatures(creature, halfWidthOf(creature));
        stopAtPlayer(creature);
      }
      pushOutOfObstacles(creature, kind.body);
    }
  } else {
    creature.speed = 0;
    creature.timer = 0;
  }
  creature.y = kind.depth ?? standHeight(creature);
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

/** The flat place in front of the entrance of a cave. */
const doorOf = (cave) => FLAT_PLACES.find((flat) => flat.cave === cave);

/** The middle line of a cave at a distance along it from the entrance. From -DOOR_WAY to 0 it is
    the way over the flat place in front of it. */
function caveSpot(cave, along) {
  let i = 0;
  while (i < cave.points.length - 2 && cave.lengths[i + 1] < along) {
    i += 1;
  }
  const [ax, az, aWidth, aRoof] = cave.points[i];
  const [bx, bz, bWidth, bRoof] = cave.points[i + 1];
  const length = cave.lengths[i + 1] - cave.lengths[i];
  const way = Math.min(1, (along - cave.lengths[i]) / length);
  const part = Math.max(0, way);
  return {
    x: lerp(ax, bx, way), z: lerp(az, bz, way),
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

/** Back at its home, as in the beginning. */
function returnHome(creature) {
  const { kind, homeX, homeZ } = creature;
  Object.assign(creature, { x: homeX, z: homeZ, timer: 0,
    y: kind.depth ?? groundHeight(homeX, homeZ) + (kind.height ?? 0) });
}

/** How the creatures of every way come back after they were defeated, see comeBack() in
    fight.js. Those that need more than returnHome() add theirs in their files. */
const RETURNS = {};

/** What moves the creatures of every way. Those with a speciality add theirs in their files. */
const WAYS = {
  walk: walkAround, swim: walkAround, fly: flyAround, flutter: flyAround, stay: stayThere,
};


// ----- Drawing -----

const NEAR_SKIN = 48;             // a figure has its fine skin up to so many times its own size ...
const NEAR_SKIN_RANGE = [42, 200];    // ... but at least and at most up to so many meters
const FINE_TRIANGLES = 120000;    // so many triangles all fine skins together may have
const HOP_HEIGHT = 0.35;

/** Swinging to and fro like a sine, but with an even speed in between: so a foot stays where it
    stands while the body goes on. */
function evenSwing(phase) {
  return Math.asin(0.96 * Math.sin(phase)) / Math.asin(0.96);
}

/** How much a creature runs instead of walking: 0 to 1. Large ones walk faster than small ones. */
function runningOf(creature) {
  const { legs } = creature.figure.userData;
  if (legs === undefined) {
    return 0;
  }
  return clamp(creature.speed / (3 * Math.sqrt(legs.length)) - 1, 0, 1);
}

/** Its legs swing on with the way it went since the last picture, just so far that the feet do
    not slide. When it runs, it flies a little from one step to the next: the steps are longer. */
function swingLegs(creature) {
  const { legs } = creature.figure.userData;
  const way = creature.stride - creature.walked;
  creature.walked = creature.stride;
  if (legs === undefined) {
    creature.steps += way * (creature.kind.step ?? 2);
    return;
  }
  const oneStep = 2 * legs.length * Math.sin(legs.amount);
  creature.steps += ((way * Math.PI) / oneStep) / (1 + 1.3 * runningOf(creature));
}

/** The angle of a moving bone at this moment, see moves() in figures.js. moving: 0 when the
    creature stands, 1 when it walks. */
function swingOf(creature, motion, moving, time) {
  const phase = creature.steps * motion.speed + motion.phase;
  if (motion.type === 'walk') {
    return evenSwing(phase) * motion.amount * moving;
  }
  if (motion.type === 'knee') {
    // Bent while the leg swings forward, straight while its foot stands on the ground
    return Math.max(0, -Math.cos(phase)) * motion.amount * moving;
  }
  if (motion.type === 'blink' && (creature.fallen !== null || creature.isDozing)) {
    return motion.amount;                                    // its eyes are closed
  }
  if (motion.type === 'blink') {
    const moment = (time + creature.seed) % 4.3;
    return moment < 0.16 ? Math.sin((moment / 0.16) * Math.PI) * motion.amount : 0;
  }
  if (motion.type === 'spin') {
    return creature.turned;                                  // a propeller, see plane.js
  }
  if (motion.type === 'steer') {
    return creature.steering[motion.part] * motion.amount;   // the flaps of the airplane
  }
  return Math.sin(time * motion.speed + motion.phase + creature.seed) * motion.amount;
}

/** Changes the angle of a bone for what its creature does just now: biting, throwing, ... */
function actionAngle(creature, motion, angle) {
  if (motion.opens) {
    // The jaws of a plant: wide open when it snaps, shut while it has somebody inside
    const idle = creature.isShut ? 0.05 * Math.sign(-motion.opens) : -Math.abs(angle);
    return lerp(idle, motion.opens, creature.gape ?? 0);
  }
  if (motion.grazes) {
    return angle + creature.rest * motion.grazes;            // the head goes down to the grass
  }
  if (motion.throws) {
    // A quick swing forward when it throws, see creature.throwing in flames.js
    return angle - 1.2 * Math.sin(Math.PI * clamp(creature.throwing ?? 0, 0, 1));
  }
  if (motion.aims) {
    return angle - 1.7 * (creature.aiming ?? 0);             // the arms rise, see lightning.js
  }
  if (motion.flight) {
    // Wings beat strongly in the air and are folded up on the ground, see dragon.js
    const flying = creature.flying ?? 0;
    return angle * lerp(0.1, 1, flying) + (1 - flying) * motion.fold;
  }
  if (motion.spreads) {
    return angle + motion.spreads * (1 - (creature.grabbing ?? 0));      // see boats.js
  }
  if (motion.bites) {
    return angle + 0.65 * Math.sin(Math.PI * clamp(creature.biting ?? 0, 0, 1));  // see trex.js
  }
  return angle;
}

/** Things a creature can lose for a while: its spear (caveman.js), its claws (antenna.js), the
    sword in the glass case (swords.js), the light in the eyes of the Mumie while it sleeps, and
    the whole body of a spider that attacks (spider.js). */
function isGone(creature, motion) {
  return (motion.isSpear && creature.hasSpear === false)
    || (motion.isClaws && creature.hasClaws === false)
    || (motion.isCased && creature.isTaken === true)
    || (motion.isGlow && creature.isDozing === true)
    || (motion.vanishes && creature.isInvisible === true);
}

/** Turns all moving bones: legs, wings, arms, tails. */
function moveBones(creature, moving, time) {
  for (const part of creature.parts) {
    const { motion, rest } = part.userData;
    if (motion.type === 'pulse') {
      // It breathes. A hopping one is pressed flat on the ground and stretched in the air.
      const breath = Math.sin(time * motion.speed + motion.phase + creature.seed) * motion.amount;
      part.scale.y = 1 + breath + 0.3 * (creature.hop ?? 0);
      continue;
    }
    if (motion.type === 'swell') {
      const wide = 1 + motion.amount * swellOf(creature, motion.height, time);   // see plant.js
      part.scale.set(wide, 1, wide);
      continue;
    }
    if (motion.type === 'cut') {
      part.scale.setScalar(Math.max(0.001, creature.cutOpen ?? 0));       // the slit in its stem
      continue;
    }
    const angle = actionAngle(creature, motion, swingOf(creature, motion, moving, time));
    part.rotation.set(rest[0], rest[1], rest[2]);
    part.rotation[motion.axis] += angle;
    if (motion.steps !== undefined) {
      // A spider leg is lifted while it swings forward, see buildSpider() in monsters.js
      const forward = -motion.steps * Math.cos(creature.steps * motion.speed + motion.phase);
      part.rotation.z += motion.steps * motion.lift * Math.max(0, forward) * moving;
    }
    if (motion.curls) {
      part.rotation.x -= rest[0] * (creature.uncurl ?? 0);    // the tail unrolls, see dino.js
    }
    if (motion.bends) {
      // The stem of a plant bends down, see plant.js
      part.rotation.x += lerp(...motion.bends, creature.bendFar ?? 0)
        * smoothstep(0, 1, creature.bend ?? 0);
    }
    if (motion.isSpear || motion.isClaws || motion.isCased || motion.isGlow || motion.vanishes) {
      part.scale.setScalar(isGone(creature, motion) ? 0.001 : 1);
    }
    if (motion.isOpen || motion.isFolded) {
      // Wings in the air and at rest are two different ones, see addFoldedWing() in flyers.js
      const open = smoothstep(0.3, 0.7, creature.flying ?? 1);
      part.scale.setScalar(Math.max(0.001, motion.isOpen ? open : 1 - open));
    }
  }
}

/** How high the figure is above its place: walking, it sinks a little when its legs are spread,
    so that the feet stay on the ground, running it jumps from step to step, hopping it flies. */
function liftOf(creature, moving) {
  const { legs } = creature.figure.userData;
  creature.hop = 0;
  if (creature.kind.way === 'hop') {
    const height = Math.abs(Math.sin(creature.steps * 0.5));
    creature.hop = (height - 0.45) * moving;
    return height * HOP_HEIGHT * moving;
  }
  if (legs === undefined) {
    return 0;
  }
  const spread = evenSwing(creature.steps);
  const sinks = legs.length * (1 - Math.cos(spread * legs.amount * moving));
  const jumps = 0.13 * legs.length * spread * spread * moving;
  return lerp(-sinks, jumps, runningOf(creature));
}

/** Four-legged creatures lean with the slope they stand on: the angle, down to the front. */
function leanOf(creature) {
  const reach = creature.figure.userData.radius * 0.5;
  const aheadX = Math.sin(creature.heading) * reach;
  const aheadZ = Math.cos(creature.heading) * reach;
  const front = groundHeight(creature.x + aheadX, creature.z + aheadZ);
  const back = groundHeight(creature.x - aheadX, creature.z - aheadZ);
  return Math.atan2(back - front, 2 * reach);
}

/** Moves the figure of a creature: its place, its heading and all its moving bones. */
function animateCreature(creature, time) {
  const { kind, figure } = creature;
  const moving = Math.min(1, creature.speed / Math.max(0.1, kind.speed ?? 1));
  swingLegs(creature);
  creature.lift = liftOf(creature, moving);
  moveBones(creature, moving, time);
  figure.position.set(creature.x, creature.y + creature.lift, creature.z);
  let tilt = creature.tilt ?? 0;                          // a falling leaf rocks
  if (kind.way === 'fly') {
    tilt = 0.3 * creature.direction;                      // it leans into the curve
  }
  if (creature.fallen !== null) {
    // Defeated, it falls onto its side, see fight.js
    const share = Math.min(1, creature.fallen.age / FALL_TIME) ** 2;
    tilt = share * creature.fallen.side * Math.PI * 0.47;
    figure.position.y += share * halfWidthOf(creature) * 0.6;
  } else {
    // After a blow it shakes for a moment
    const sinceBlow = time - creature.hurtAt;
    tilt += 0.4 * Math.sin(sinceBlow * 28) * Math.max(0, 1 - sinceBlow * 2.5);
  }
  if (kind.way === 'plane') {
    figure.rotation.set(-creature.nose, creature.heading, creature.tilt);
    return;
  }
  if (creature.isAboard) {
    figure.rotation.copy(planeTurn);                      // with the airplane, see guinea.js
    return;
  }
  // pitch: a Flugsaurier holds its nose up or down, see pterosaur.js
  const lean = kind.leans && !creature.flung ? leanOf(creature) : creature.pitch ?? 0;
  creature.lean = lerp(creature.lean ?? lean, lean, 0.2);
  figure.rotation.set(creature.lean, creature.heading, tilt);
}

/** How far away a creature is, as a share of the distance up to which it has its fine skin. */
function skinDistance(creature) {
  const { figure } = creature;
  const size = figure.userData.radius * figure.scale.x;
  return figure.position.distanceTo(camera.position)
    / clamp(size * NEAR_SKIN, ...NEAR_SKIN_RANGE);
}

/** How many triangles the fine skin of a figure has. */
function fineTriangles({ children }) {
  let sum = 0;
  for (const part of children) {
    sum += part.userData.isFine === true ? part.geometry.index.count / 3 : 0;
  }
  return sum;
}

/** For every picture: the fine skin for the creatures nearest to the camera, the coarse one for the
    others. The nearest one always has it. */
function chooseSkins() {
  const near = [];
  for (const creature of creatures) {
    if (creature.isInScene && creature.figure.userData.hasFineSkin) {
      // A little farther away until it changes back, so that it does not change all the time
      const distance = skinDistance(creature) / (creature.isNear ? 1.1 : 1);
      near.push({ creature, distance });
    }
  }
  near.sort((a, b) => a.distance - b.distance);
  let triangles = 0;
  near.forEach(({ creature, distance }, number) => {
    let isNear = distance < 1;
    if (isNear) {
      triangles += fineTriangles(creature.figure);
      isNear = number === 0 || triangles < FINE_TRIANGLES;
    }
    if (isNear === creature.isNear) {
      return;
    }
    creature.isNear = isNear;
    for (const part of creature.figure.children) {
      if (part.isSkinnedMesh) {
        part.visible = (part.userData.isFine === true) === isNear;
      }
    }
  });
}

/** Draws a creature in this picture, or takes it out of the scene: so the many creatures nobody
    sees cost no time. */
function drawCreature(creature, isVisible, time) {
  const { figure } = creature;
  figure.visible = isVisible;
  if (creature.isInScene !== isVisible) {
    creature.isInScene = isVisible;
    if (isVisible) {
      scene.add(figure);
    } else {
      scene.remove(figure);
    }
  }
  if (!isVisible) {
    return;
  }
  // Who has fallen does not move any more
  animateCreature(creature, creature.fallen === null ? time : 0);
  if (creature.isInvisible !== true && !creature.isAboard && !(creature.fallen?.lies > LIE_TIME)) {
    addShadow(creature.x, creature.y, creature.z, figure.userData.shadow * figure.scale.x);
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
    const isAtOpening = FLAT_PLACES.some((flat) => flat.cave === creature.cave
      && Math.hypot(player.x - flat.x, player.z - flat.z) < 40);
    return playerCave === creature.cave || isAtOpening;
  }
  return playerCave === null || depthInCave(player.cave) < 25 || creature.kind.at !== undefined;
}

/** A Dunkeldino whipped a creature away: it flies, speedX and speedZ in meters per second. */
function flingCreature(creature, speedX, speedZ) {
  creature.flung = { speedX, speedY: 5, speedZ };
}

/** Flying after a whip, until it hits a tree or a stone, or lands. */
function flyAway(creature, seconds, time) {
  const { flung } = creature;
  creature.x += flung.speedX * seconds;
  creature.z += flung.speedZ * seconds;
  flung.speedY = Math.max(flung.speedY - 18 * seconds, flung.isDropped ? -DROP_SPEED : -Infinity);
  creature.y += flung.speedY * seconds;
  if (pushOutOfObstacles(creature, creature.kind.body ?? 0.5).isHit) {
    flung.speedX = 0;
    flung.speedZ = 0;
  }
  let ground = standHeight(creature);
  if (creature.cave !== null) {
    // In a cave it stays on its floor and between its walls, see guinea.js
    keepInWalls(creature);
    ground = floorAt(creature.x, creature.y + 0.5, creature.z).height;
  }
  if (creature.y <= ground) {
    creature.y = ground;
    creature.flung = null;
    if (creature.kind.way === 'guinea') {
      landGuineaPig(creature, flung, time);                       // see guinea.js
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
      drawCreature(creature, false, time);
      continue;
    }
    if (creature.fallen !== null) {
      lieAndSink(creature, Math.min(1, creature.waited));          // see fight.js
    } else if (creature.flung) {
      flyAway(creature, Math.min(1, creature.waited), time);
    } else {
      WAYS[creature.kind.way](creature, Math.min(1, creature.waited), time);
    }
    creature.waited = 0;
    drawCreature(creature, isSeen && creature.isHidden !== true, time);
  }
  chooseSkins();
}

/** Dots for the map: creatures near the player, and always the boss, the boats, the swords and the
    airplane, unless she sits in it. While she flies, also all Flugsaurier, so that she finds
    them. In the hard game it shows no monsters, only things and horses. */
function creatureDots() {
  const dots = [];
  for (const creature of creatures) {
    const { kind } = creature;
    const distance = Math.hypot(creature.x - player.x, creature.z - player.z);
    const isThere = creature.isHidden !== true && creature.fallen === null
      && creature !== player.plane;
    const isWanted = kind.way === 'pterosaur' && player.plane !== null;
    const isShown = distance < 400 || kind.isBoss || kind.isThing || isWanted;
    const isMonster = !kind.isThing && kind.way !== 'horse';
    const isSecret = game.difficulty === 'hard' && isMonster;
    if (kind.dot !== null && isThere && isShown && !isSecret) {
      dots.push({ x: creature.x, z: creature.z, color: kind.dot, isBig: kind.isBoss === true,
        isPlane: kind.way === 'plane', isSword: kind.way === 'item', heading: creature.heading });
    }
  }
  return dots;
}
