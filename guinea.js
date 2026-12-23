/*
 * The guinea pigs live on the meadows, many of them, in five colors. Dandelions grow near them:
 * the player picks them up by walking over them. A guinea pig that she meets with a dandelion
 * eats it and follows her, and it fights the monsters first: they rather attack it than her
 * (see findEnemy() and playerOrPet() in shots.js). A guinea pig has one life: it is lost after
 * as many hits as would cost the player a heart (HIT_RULES in player.js). It does not go into
 * caves, it waits outside. In the airplane those near her come along, nobody can hurt them there.
 * The Flugsaurier carry guinea pigs away to their nests (pterosaur.js). After some minutes such a
 * guinea pig crawls out of the ground where it was caught, and is wild.
 */
'use strict';

const DANDELIONS_PER_PIG = 2;     // so many grow around the home of every guinea pig ...
const DANDELIONS_AT_START = 14;   // ... and so many on the meadow at the start
const DANDELION_BACK = 60;        // seconds until a picked dandelion grows there again
const MOST_DANDELIONS = 5;        // she can carry so many
const DANDELION_SEEN = 75;        // meters: farther away they are not drawn
const MOST_DANDELIONS_SEEN = 60;
const PET_RUN = 6;                // meters per second: so fast a guinea pig follows her
const PET_FIGHT = 12;             // meters from her: monsters so near are fought
const PET_BLOW = 1.5;             // seconds between two blows of a guinea pig
const PET_BOARDING = 20;          // meters from her: so near guinea pigs get into the airplane too
const GUINEA_BACK = 180;          // seconds until a guinea pig that was carried away is back
const CRAWL_TIME = 2.5;           // seconds in which it crawls out of the ground
const DROP_SPEED = 13;            // meters per second: a guinea pig does not fall faster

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
    && !creature.snatchedBy && !creature.isAboard && !(creature.crawling > 0);
}

/** A Flugsaurier has it in its claws. */
function beCaught(creature, hunter) {
  Object.assign(creature, { snatchedBy: hunter, wasPet: creature.pet === true, pet: false,
    heldBy: null, caughtX: creature.x, caughtZ: creature.z });
}

/** The Flugsaurier lets it fall. It survives that, and follows the player again if it did so
    before. */
function dropGuineaPig(creature) {
  Object.assign(creature, { snatchedBy: null, pet: creature.wasPet });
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

/** Carried away to a nest: gone, until it crawls out of the ground again. */
function loseGuineaPig(creature, time) {
  Object.assign(creature, { isHidden: true, pet: false, snatchedBy: null, heldBy: null,
    lostAt: time, hits: {} });
}

/** It crawls out of the ground where the Flugsaurier has caught it, and lives there from now on. */
function crawlOut(creature, seconds) {
  if (creature.isHidden) {
    const { caughtX: x, caughtZ: z } = creature;
    Object.assign(creature, { x, z, isHidden: false, crawling: CRAWL_TIME, speed: 0 });
    if (onLand(x, z)) {
      Object.assign(creature, { homeX: x, homeZ: z });
    }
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

/** The monster nearest to her that a guinea pig should fight, on the ground, or null. */
function foeNearPlayer(pig) {
  let best = null;
  let bestDistance = PET_FIGHT;
  for (const other of creatures) {
    const isOnGround = Math.abs(other.y - groundHeight(other.x, other.z)) < 1;
    if (!isEnemy(pig, other) || !isOnGround) {
      continue;
    }
    const distance = Math.hypot(other.x - player.x, other.z - player.z);
    if (distance < bestDistance) {
      best = other;
      bestDistance = distance;
    }
  }
  return best;
}

/** A guinea pig that follows her: it fights monsters near her, else it runs behind her. While
    she is in a cave or in the plane, it waits. */
function followPlayer(creature, seconds, time) {
  if (player.cave !== null || player.plane !== null) {
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
    creature.rest = 1;
    return;
  }
  const distance = Math.hypot(player.x - creature.x, player.z - creature.z);
  if (distance > 80 && !creature.isSeen) {
    // Left far behind: it catches up where nobody sees it
    const place = placeNearPlayer(4, 8);
    if (place !== null) {
      Object.assign(creature, { x: place.x, z: place.z, y: groundHeight(place.x, place.z) });
    }
  }
  const foe = foeNearPlayer(creature);
  let goalX = player.x - Math.sin(player.heading) * (2 + (creature.index % 4) * 0.8);
  let goalZ = player.z - Math.cos(player.heading) * (2 + (creature.index % 4) * 0.8);
  let near = 1;
  if (foe !== null) {
    goalX = foe.x;
    goalZ = foe.z;
    near = Math.max(foe.box[0], foe.box[2]) / 2 + 0.5;
  }
  const dx = goalX - creature.x;
  const dz = goalZ - creature.z;
  if (Math.hypot(dx, dz) < near) {
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
    creature.rest = foe === null ? 1 : 0;
    if (foe !== null) {
      // It fights: it jumps at the monster again and again
      const isFacing = turnToTarget(creature, foe, seconds, 8);
      creature.y = groundHeight(creature.x, creature.z) + Math.abs(Math.sin(time * 9)) * 0.25;
      if (isFacing && time >= (creature.nextBlow ?? 0)) {
        creature.nextBlow = time + PET_BLOW;
        hurtCreature(foe, time, true);
      }
    }
    return;
  }
  turnToward(creature, Math.atan2(dx, dz), seconds * 8);
  creature.rest = 0;
  stepAhead(creature, seconds, PET_RUN, (x, z) => isDry(x, z));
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
    const [x, y, z] = plantMouth(creature.heldBy);
    Object.assign(creature, { x, y: y - 0.3, z, speed: 0 });
    return;
  }
  if (creature.crawling > 0 || creature.isHidden) {
    if (creature.crawling > 0 || time > creature.lostAt + GUINEA_BACK) {
      crawlOut(creature, seconds);
    }
    return;
  }
  if (creature.pet) {
    followPlayer(creature, seconds, time);
    return;
  }
  const isNear = Math.hypot(player.x - creature.x, player.z - creature.z) < 1.5
    && Math.abs(player.y - creature.y) < 2;
  if (isNear && player.dandelions > 0 && game.isRunning) {
    player.dandelions -= 1;
    creature.pet = true;                 // it eats the dandelion and follows her
    creature.hits = {};
    return;
  }
  walkAround(creature, seconds);
}

WAYS.guinea = moveGuinea;
RETURNS.guinea = (creature) => {
  returnHome(creature);
  Object.assign(creature, { pet: false, snatchedBy: null, heldBy: null, hits: {}, isAboard: false,
    crawling: 0 });
};
