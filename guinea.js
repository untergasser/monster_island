/*
 * The guinea pigs live on the meadows, many of them, in five colors. Dandelions grow near them:
 * the player picks them up by walking over them. A guinea pig that she meets with a dandelion
 * eats it and follows her. At most seven do so, side by side in a group that runs behind her.
 * They do not attack on their own: only when she attacks a monster, with her sword or riding a
 * T-Rex, they help her against it. The monsters rather attack a guinea pig than her
 * (see findEnemy() and playerOrPet() in shots.js). A guinea pig has one life: it is lost after
 * as many hits as would cost the player a heart (HIT_RULES in player.js). It follows her into the
 * caves too, on their floor and between their walls. In the airplane those near her come along,
 * nobody can hurt them there. The Flugsaurier carry guinea pigs away to their nests
 * (pterosaur.js). There such a guinea pig vanishes, and it crawls out of the ground where it lived
 * at first, and is wild.
 */
'use strict';

const DANDELIONS_PER_PIG = 2;     // so many grow around the home of every guinea pig ...
const DANDELIONS_AT_START = 14;   // ... and so many on the meadow at the start
const DANDELION_BACK = 60;        // seconds until a picked dandelion grows there again
const MOST_DANDELIONS = 5;        // she can carry so many
const DANDELION_SEEN = 75;        // meters: farther away they are not drawn
const MOST_DANDELIONS_SEEN = 60;
const MOST_PETS = 7;              // so many guinea pigs follow her
const PET_RUN = 8.6;              // meters per second: so fast they can follow her
const PET_ROOM = 0.72;            // meters: so far apart they stay from each other
const GROUP_BEHIND = 2.3;         // meters from her to the middle of the group
const PET_FIGHT = 12;             // meters from her: a monster so near they can fight
const PET_HELP = 10;              // seconds after her attack: so long they help her
const PET_BLOW = 1.5;             // seconds between two blows of a guinea pig
const PET_BOARDING = 20;          // meters from her: so near guinea pigs get into the airplane too
const GUINEA_BACK = 3;            // seconds until one that vanished in a nest is at its home again
const CRAWL_TIME = 2.5;           // seconds in which it crawls out of the ground
const DROP_SPEED = 13;            // meters per second: a guinea pig does not fall faster
const PET_BODY = 0.25;            // meters: so near to the wall of a cave they come

const guineaRandom = createRandom(8383);

/** The shape of a dandelion: a rosette of leaves, a stem and a yellow flower. */
function dandelionShape() {
  const shapes = new Shapes();
  for (let leaf = 0; leaf < 6; leaf += 1) {
    const angle = (leaf / 6) * Math.PI * 2;
    shapes.flat(leafOutline(0.04, 0.22), 0.01, '#4f9a32',
      [Math.cos(angle) * 0.1, 0.01, Math.sin(angle) * 0.1], [-Math.PI / 2 + 0.2, 0,
        -angle + Math.PI / 2]);
  }
  shapes.limb(0.008, [0, 0, 0], [0, 0.22, 0], '#6aa83c');
  shapes.ball(0.045, '#ffd21f', [0, 0.23, 0], [1, 0.5, 1]);
  for (let petal = 0; petal < 10; petal += 1) {
    const angle = (petal / 10) * Math.PI * 2;
    shapes.ball(0.02, '#ffe14d', [Math.cos(angle) * 0.045, 0.235, Math.sin(angle) * 0.045],
      [1.4, 0.4, 0.7], [0, -angle, 0]);
  }
  return shapes.finish();
}

function buildDandelions() {
  const copies = new THREE.InstancedMesh(dandelionShape(), FIGURE_MATERIAL,
    MOST_DANDELIONS_SEEN);
  copies.frustumCulled = false;
  copies.count = 0;
  copies.name = 'dandelions';
  copies.userData.list = [];
  return copies;
}

const dandelions = buildDandelions();

/** So many dandelions grow around x, z, at most so far away. */
function growDandelions(count, x, z, reach) {
  let grown = 0;
  for (let tries = 0; tries < count * 20 && grown < count; tries += 1) {
    const angle = guineaRandom() * Math.PI * 2;
    const distance = 3 + guineaRandom() * (reach - 3);
    const placeX = x + Math.cos(angle) * distance;
    const placeZ = z + Math.sin(angle) * distance;
    if (onLand(placeX, placeZ)) {
      dandelions.userData.list.push({ x: placeX, z: placeZ, y: groundHeight(placeX, placeZ),
        turn: guineaRandom() * 6, backAt: 0 });
      grown += 1;
    }
  }
}

/** Dandelions grow near the guinea pigs, on the meadows, and at the start. */
function scatterDandelions() {
  growDandelions(DANDELIONS_AT_START, START.x, START.z - 35, 45);
  for (const creature of creatures) {
    if (creature.kind.way === 'guinea') {
      growDandelions(DANDELIONS_PER_PIG, creature.homeX, creature.homeZ, 13);
    }
  }
}

/** She has a dandelion more, if she can carry it. It grows there again later. */
function pickDandelion(flower, time) {
  if (time >= flower.backAt && player.dandelions < MOST_DANDELIONS) {
    player.dandelions += 1;
    flower.backAt = time + DANDELION_BACK;
  }
}

/** For every picture: she picks the dandelions that she walks over or hits with her sword (see
    fight.js), and those near her are drawn. */
function moveDandelions(time) {
  let count = 0;
  for (const flower of dandelions.userData.list) {
    const distance = Math.hypot(flower.x - player.x, flower.z - player.z);
    if (time < flower.backAt || distance > DANDELION_SEEN || count >= MOST_DANDELIONS_SEEN) {
      continue;
    }
    if (distance < 1.2 && player.dandelions < MOST_DANDELIONS && player.plane === null) {
      pickDandelion(flower, time);
      continue;
    }
    placeSpot.set(flower.x, flower.y, flower.z);
    placeTurn.setFromAxisAngle(UP_AXIS, flower.turn);
    placeSize.setScalar(2.3);                  // its flower stands out of the grass
    dandelions.setMatrixAt(count, placeMatrix.compose(placeSpot, placeTurn, placeSize));
    count += 1;
  }
  dandelions.count = count;
  dandelions.instanceMatrix.needsUpdate = true;
}


// ----- Guinea pigs -----

/** A guinea pig that follows her was hit: after as many hits as would cost her a heart, it falls
    over (see fight.js). */
function hitPet(creature, time, type) {
  const rule = HIT_RULES[type];
  creature.hits = creature.hits ?? {};
  const recent = (creature.hits[type] ?? []).filter((hit) => time - hit < rule.memory);
  recent.push(time);
  creature.hits[type] = recent;
  addSparks('claw', creature.x, creature.y + 0.3, creature.z, 5, 1);
  if (recent.length >= rule.hits) {
    addSparks('claw', creature.x, creature.y + 0.3, creature.z, 16, 2);
    fallOver(creature);
  }
}

/** Can a Flugsaurier catch this guinea pig now? */
function canBeCaught(creature) {
  return creature.isHidden !== true && creature.fallen === null && !creature.flung
    && !creature.snatchedBy && !creature.isAboard && !(creature.crawling > 0)
    && creature.cave === null;
}

/** A Flugsaurier has it in its claws. If it drops the guinea pig somewhere else, that one may stay
    there: therefore its first home is remembered. */
function beCaught(creature, hunter) {
  creature.firstHome ??= { x: creature.homeX, z: creature.homeZ };
  Object.assign(creature, { snatchedBy: hunter, wasPet: creature.pet === true, pet: false,
    heldBy: null });
}

/** The Flugsaurier lets it fall. It survives that, and follows the player again if it did so
    before. */
function dropGuineaPig(creature) {
  const isWanted = creature.wasPet && followingPets().length < MOST_PETS;
  Object.assign(creature, { snatchedBy: null, pet: isWanted });
  flingCreature(creature, 0, 0);
  Object.assign(creature.flung, { speedY: 0, isDropped: true });
}

/** It lands after it was dropped by a Flugsaurier, or after a Dunkeldino has whipped it away: that
    hurts the ones that follow her, but not in water, like her. */
function landGuineaPig(creature, { isDropped }, time) {
  const { x, z } = creature;
  const isInWater = waterLevel(x, z) > groundHeight(x, z) + 0.3;
  addSparks(isInWater ? 'water' : 'earth', x, creature.y + 0.1, z, 8, 1.4);
  if (creature.pet && !isDropped && !isInWater) {
    hitTarget(creature, time, 'whip');
  }
  if (!creature.pet && isDropped && onLand(x, z)) {
    Object.assign(creature, { homeX: x, homeZ: z });              // from now on it lives here
  }
}

/** Carried away to a nest: there it vanishes, until it crawls out of the ground again. */
function loseGuineaPig(creature, time) {
  Object.assign(creature, { isHidden: true, pet: false, snatchedBy: null, heldBy: null,
    lostAt: time, hits: {}, cave: null });
}

/** It crawls out of the ground where it lived at first, and lives there again. */
function crawlOut(creature, seconds) {
  if (creature.isHidden) {
    const { x, z } = creature.firstHome;
    Object.assign(creature, { x, z, homeX: x, homeZ: z, isHidden: false, crawling: CRAWL_TIME,
      speed: 0 });
  }
  creature.crawling = Math.max(0, creature.crawling - seconds);
  const below = creature.crawling / CRAWL_TIME;
  const ground = groundHeight(creature.x, creature.z);
  creature.y = ground - 0.4 * below;
  creature.tilt = 0.25 * below * Math.sin(creature.crawling * 22);
  if (creature.isSeen && guineaRandom() < seconds * 14) {
    addSparks('earth', creature.x, ground + 0.05, creature.z, 3, 0.9);
  }
}


// ----- In the airplane -----

/** Where the guinea pigs sit in the airplane, from the middle of its wheels: [to the side, up,
    forward]. First on the rim around her, then on its back and on the wings. */
const PET_SEATS = [[0.36, 1.98, -0.05], [-0.36, 1.98, -0.05], [0, 2.02, -1.0], [0, 1.9, -1.55],
  [0, 1.79, -2.1], [1.1, 1.3, 0.55], [-1.1, 1.3, 0.55], [1.9, 1.37, 0.55], [-1.9, 1.37, 0.55],
  [2.7, 1.42, 0.55], [-2.7, 1.42, 0.55]];

/** The guinea pigs near her that follow her get into the airplane with her. */
function boardPets() {
  for (const pet of followingPets()) {
    const isNear = Math.hypot(pet.x - player.x, pet.z - player.z) < PET_BOARDING;
    if (isNear && !pet.snatchedBy && !pet.heldBy) {
      pet.isAboard = true;
      pet.flung = null;
      pet.cave = null;
    }
  }
}

/** All of them get out beside her. Nothing has happened to them, not even in a crash. */
function unboardPets() {
  const aboard = creatures.filter((creature) => creature.isAboard);
  aboard.forEach((pet, number) => {
    const angle = player.heading + Math.PI + (number - (aboard.length - 1) / 2) * 0.7;
    const x = player.x + Math.sin(angle) * 1.6;
    const z = player.z + Math.cos(angle) * 1.6;
    Object.assign(pet, { isAboard: false, x, z, heading: player.heading, speed: 0 });
    pet.y = standHeight(pet);
  });
}

/** It sits in the airplane and moves with it. */
function sitAboard(creature) {
  const aboard = creatures.filter((other) => other.isAboard);
  const [side, up, ahead] = PET_SEATS[aboard.indexOf(creature) % PET_SEATS.length];
  const { x, y, z, heading } = player.plane;
  planeSpot.set(side, up, ahead).applyEuler(planeTurn);                     // see plane.js
  Object.assign(creature, { x: x + planeSpot.x, y: y + planeSpot.y, z: z + planeSpot.z, heading,
    speed: 0, tilt: 0 });
}


// ----- Following her and living on the meadows -----

/** Hits for the player or for a guinea pig that follows her, see HIT_RULES in player.js. From
    another monster every hit takes a life, see fight.js. */
function hitTarget(target, time, type) {
  if (target === player) {
    hitPlayer(time, type);
  } else if (target.pet) {
    hitPet(target, time, type);
  } else {
    hurtCreature(target, time);
  }
}

/** Whom she attacks, and until when her guinea pigs help her against it. */
const petHelp = { foe: null, until: 0 };

/** She has attacked a monster: her guinea pigs help her against it for a while. */
function askPetsForHelp(monster, time) {
  petHelp.foe = monster;
  petHelp.until = time + PET_HELP;
}

/** The monster she attacks, if a guinea pig can fight it: on the ground, near her, and not behind
    the wall of a cave. Else null: they do not attack on their own. */
function foeToHelpAgainst(pig, time) {
  const { foe, until } = petHelp;
  if (foe === null || time > until || !isEnemy(pig, foe)) {
    return null;
  }
  const ground = floorAt(foe.x, foe.y + 0.5, foe.z);
  const foeCave = ground.cave === null ? null : ground.cave.cave;
  const isOnGround = Math.abs(foe.y - ground.height) < 1;
  const isNear = Math.hypot(foe.x - player.x, foe.z - player.z) < PET_FIGHT;
  return isOnGround && isNear && foeCave === pig.cave ? foe : null;
}

/** The middle of the group that follows her. She drags it along like a cart: so the group does not
    swing around when she only turns. heading: the way from there to her. */
const petGroup = { x: 0, z: 0, heading: 0, time: -1, toldAt: -100 };

/** The places in the group from its middle: [to the side, ahead], in meters. */
const GROUP_PLACES = [[-0.4, 0.75], [0.4, 0.75], [0, 0], [-0.8, 0], [0.8, 0], [-0.4, -0.75],
  [0.4, -0.75]];

/** Once in every picture: she drags the group along. Behind a horse it keeps more distance. */
function dragGroup(time) {
  if (petGroup.time === time) {
    return;
  }
  petGroup.time = time;
  const behind = GROUP_BEHIND + (player.riding === null ? 0 : player.riding.box[2] / 2);
  const dx = player.x - petGroup.x;
  const dz = player.z - petGroup.z;
  const distance = Math.hypot(dx, dz);
  if (distance > behind) {
    petGroup.heading = Math.atan2(dx, dz);
    petGroup.x = player.x - (dx / distance) * behind;
    petGroup.z = player.z - (dz / distance) * behind;
  }
}


// ----- In and before the caves -----

/** Puts a guinea pig on the ground or on the floor of a cave, and notes in which cave it is. */
function settlePig(creature) {
  const { x, z } = creature;
  const ground = floorAt(x, creature.y + 0.5, z);
  if (ground.cave === null) {
    creature.cave = null;
    creature.y = Math.max(ground.height, waterLevel(x, z) - 0.6 * creature.box[1]);
  } else {
    creature.cave = ground.cave.cave;
    creature.y = ground.height;
  }
}

/** Like her, it keeps away from the walls of a cave (keepInsideCave() in player.js). */
function keepInWalls(creature) {
  const inCave = creature.cave === null ? null : findInCave(creature.x, creature.z);
  if (inCave === null) {
    return;
  }
  const most = 1 - (PET_BODY + 0.07) / inCave.width;
  const share = wallShare(inCave, creature.x, creature.z, 0.3);                // see world.js
  if (share > most) {
    creature.x = lerp(inCave.centerX, creature.x, most / share);
    creature.z = lerp(inCave.centerZ, creature.z, most / share);
  }
}

/** May a guinea pig go from where it is to x, z? Not into water, not up a steep wall and not
    through the wall of a cave, like her (canStep() in player.js). */
function canPigStep(creature, x, z) {
  const before = floorAt(creature.x, creature.y, creature.z);
  const after = floorAt(x, creature.y, z);
  if (before.cave !== null && after.cave === null && creature.y < groundHeight(x, z) - 1.5) {
    return false;                       // the wall of a cave
  }
  if (before.cave !== null && beyondLavaWall(x, z) > -0.5) {
    return false;                       // see volcano.js
  }
  if (after.cave === null && !isDry(x, z)) {
    return false;
  }
  const length = Math.hypot(x - creature.x, z - creature.z);
  return after.height - before.height <= STEEPEST * length + 0.05;
}

/** A step of a guinea pig that follows her. In the open as ever, in and before a cave on its floor,
    sliding along its walls. */
function petStep(creature, seconds, wanted) {
  if (creature.cave === null && player.cave === null) {
    stepAhead(creature, seconds, wanted, (x, z) => isDry(x, z));
    return;
  }
  creature.speed = lerp(creature.speed, wanted, Math.min(1, seconds * 4));
  const step = creature.speed * seconds;
  // In short pieces, so that it does not jump through a wall when the pictures come slowly
  const pieces = Math.max(1, Math.ceil(step / 0.4));
  const stepX = (Math.sin(creature.heading) * step) / pieces;
  const stepZ = (Math.cos(creature.heading) * step) / pieces;
  for (let k = 0; k < pieces; k += 1) {
    const { x, z } = creature;
    if (canPigStep(creature, x + stepX, z + stepZ)) {
      creature.x += stepX;
      creature.z += stepZ;
    } else if (canPigStep(creature, x + stepX, z)) {
      creature.x += stepX;
    } else if (canPigStep(creature, x, z + stepZ)) {
      creature.z += stepZ;
    }
    pushOutOfObstacles(creature, creature.kind.body);
    settlePig(creature);
    keepInWalls(creature);
  }
  creature.stride += step;
}

/** How far from the entrance a place is, along the tunnel of this cave. 0 if it is not in it. */
function alongCave(cave, x, z) {
  const inCave = findInCave(x, z);
  if (inCave === null || inCave.cave !== cave) {
    return 0;
  }
  const { segment, part } = inCave;
  return lerp(cave.lengths[segment], cave.lengths[segment + 1], part);
}

/** If the wall of a cave may be between it and her: the next place of its way to her, { x, z },
    along the middle of the tunnel and through the entrance. Else null. */
function wayThroughCave(creature) {
  const hers = player.cave === null ? null : player.cave.cave;
  const cave = creature.cave ?? hers;
  if (cave === null) {
    return null;                        // both are in the open
  }
  const along = alongCave(cave, creature.x, creature.z);
  if (creature.cave === hers) {
    // Both in the same cave: along the tunnel, if she is far ahead
    const herWay = alongCave(cave, player.x, player.z) - along;
    return Math.abs(herWay) < 6 ? null : caveSpot(cave, along + Math.sign(herWay) * 4);
  }
  if (creature.cave !== null) {
    return caveSpot(cave, Math.max(-DOOR_WAY, along - 4));      // out to the entrance
  }
  const door = doorOf(cave);
  if (Math.hypot(creature.x - door.x, creature.z - door.z) > door.radius) {
    return door;
  }
  // On the flat place in front of the entrance: in, unless she is close
  const away = Math.hypot(player.x - creature.x, player.y - creature.y, player.z - creature.z);
  return away < 5 ? null : caveSpot(cave, 3);
}

/** Left far behind, or on the wrong side of a cave wall, where nobody sees it: it catches up. */
function catchUp(creature) {
  if (player.cave === null) {
    const place = placeNearPlayer(4, 8);
    if (place !== null) {
      Object.assign(creature, { x: place.x, z: place.z, y: groundHeight(place.x, place.z),
        cave: null });
    }
    return;
  }
  // In her cave, a little behind her on the way from the entrance
  const { cave } = player.cave;
  const spot = caveSpot(cave, Math.max(1, alongCave(cave, player.x, player.z) - 4));
  Object.assign(creature, { x: spot.x, z: spot.z, y: spot.floor, cave });
}


// ----- Behind her as a group -----

/** No two of them stand inside each other: they push each other aside and make room for her. */
function keepApart(creature, pets) {
  for (const other of [player, ...pets]) {
    const dx = creature.x - other.x;
    const dz = creature.z - other.z;
    const distance = Math.hypot(dx, dz);
    const isInAir = other.heldBy || other.snatchedBy || other.flung;
    if (other === creature || distance >= PET_ROOM || isInAir) {
      continue;
    }
    const angle = distance > 0.01 ? Math.atan2(dx, dz) : creature.index;
    const push = (PET_ROOM - distance) * 0.5;
    creature.x += Math.sin(angle) * push;
    creature.z += Math.cos(angle) * push;
  }
  keepInWalls(creature);
  settlePig(creature);
}

/** A guinea pig that follows her: it helps her against the monster she attacks, else it runs to
    its place in the group behind her. While she is in the plane, it waits. */
function followPlayer(creature, seconds, time) {
  if (player.plane !== null) {
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
    creature.rest = 1;
    return;
  }
  const distance = Math.hypot(player.x - creature.x, player.z - creature.z);
  const hers = player.cave === null ? null : player.cave.cave;
  if (!creature.isSeen && (distance > 80 || creature.cave !== hers)) {
    catchUp(creature);
  }
  dragGroup(time);
  const pets = followingPets();
  keepApart(creature, pets);
  const foe = foeToHelpAgainst(creature, time);
  const [side, ahead] = GROUP_PLACES[pets.indexOf(creature) % GROUP_PLACES.length];
  const cos = Math.cos(petGroup.heading);
  const sin = Math.sin(petGroup.heading);
  let goalX = petGroup.x + cos * side + sin * ahead;
  let goalZ = petGroup.z - sin * side + cos * ahead;
  let near = 0.2;
  const way = foe === null ? wayThroughCave(creature) : null;
  if (foe !== null) {
    goalX = foe.x;
    goalZ = foe.z;
    near = Math.max(foe.box[0], foe.box[2]) / 2 + 0.5;
  } else if (way !== null) {
    goalX = way.x;
    goalZ = way.z;
  }
  const dx = goalX - creature.x;
  const dz = goalZ - creature.z;
  const away = Math.hypot(dx, dz);
  if (away < near) {
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
    creature.rest = foe === null ? 1 : 0;
    if (foe !== null) {
      // It fights: it jumps at the monster again and again
      const isFacing = turnToTarget(creature, foe, seconds, 8);
      settlePig(creature);
      creature.y += Math.abs(Math.sin(time * 9)) * 0.25;
      if (isFacing && time >= (creature.nextBlow ?? 0)) {
        creature.nextBlow = time + PET_BLOW;
        hurtCreature(foe, time, true);
      }
    }
    return;
  }
  turnToward(creature, Math.atan2(dx, dz), seconds * 10);
  creature.rest = 0;
  // Near its place it gets slower, so that it does not run past it
  const speed = foe === null && way === null ? Math.min(PET_RUN, away * 5) : PET_RUN;
  petStep(creature, seconds, speed);
}

/** She meets a wild guinea pig and has a dandelion: it eats that and follows her, if there are not
    enough already. */
function eatDandelion(creature, time) {
  if (followingPets().length >= MOST_PETS) {
    if (time > petGroup.toldAt + 20) {
      petGroup.toldAt = time;
      showPlaceName('Mehr als sieben Meerschweinchen folgen dir nicht');
    }
    return;
  }
  player.dandelions -= 1;
  creature.pet = true;
  creature.hits = {};
}

/** For every update of a guinea pig: in the airplane, carried away, in the jaws of a plant, lost,
    crawling out of the ground, following her, or wild. */
function moveGuinea(creature, seconds, time) {
  if (creature.isAboard) {
    sitAboard(creature);
    return;
  }
  if (creature.snatchedBy) {
    const hunter = creature.snatchedBy;
    const [x, y, z] = pointOf(hunter, 0, -CLAWS_BELOW, -CLAWS_BEHIND);
    Object.assign(creature, { x, y, z, heading: hunter.heading, speed: 0 });
    return;
  }
  if (creature.heldBy) {
    const [x, y, z] = placeInPlant(creature.heldBy, creature, time - creature.heldAt, 0.3);
    Object.assign(creature, { x, y, z, speed: 0 });
    return;
  }
  if (creature.crawling > 0 || creature.isHidden) {
    if (creature.crawling > 0 || time > creature.lostAt + GUINEA_BACK) {
      crawlOut(creature, seconds);
    }
    return;
  }
  if (time < (creature.startledUntil ?? 0)) {
    // A Flugsaurier comes down onto it (pterosaur.js): it freezes
    creature.speed = 0;
    creature.rest = 1;
    return;
  }
  if (creature.pet) {
    followPlayer(creature, seconds, time);
    return;
  }
  if (creature.cave !== null) {
    // Left in a cave, when she fell asleep there: it runs home
    returnHome(creature);
    creature.cave = null;
  }
  const isNear = Math.hypot(player.x - creature.x, player.z - creature.z) < 1.5
    && Math.abs(player.y - creature.y) < 2;
  if (isNear && player.dandelions > 0 && game.isRunning) {
    eatDandelion(creature, time);
  }
  walkAround(creature, seconds);
}

WAYS.guinea = moveGuinea;
RETURNS.guinea = (creature) => {
  returnHome(creature);
  Object.assign(creature, { pet: false, snatchedBy: null, heldBy: null, hits: {}, isAboard: false,
    crawling: 0, cave: null });
};
