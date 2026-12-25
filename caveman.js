/*
 * The Neandertaler live in and around the caves and on the high plateau. A Neandertaler with
 * his spear throws it at the player when she comes near. It flies in an arc to where she stood,
 * so that she can easily dodge it by walking on; a hit costs a heart. Without his spear he is
 * harmless, until he has fetched a new one, which takes two minutes. Their bodies are built in
 * monsters.js.
 */
'use strict';

const SPEAR_RANGE = 24;           // meters: so far he throws
const SPEAR_AIM = 0.7;            // seconds he aims before he throws
const SPEAR_SPEED = 13;           // meters per second along the ground: easy to dodge
const NEW_SPEAR = 120;            // seconds until he has fetched a new spear
const SPEAR_HIT = 0.65;           // meters from her body: a spear so near hits her
const SPEAR_STUCK = 25;           // seconds a thrown spear sticks in the ground

const cavemanRandom = createRandom(4747);

/** Thrown spears: flying, or sticking in the ground for a while. */
function buildSpears() {
  const shapes = new Shapes();
  addSpear(shapes, 0, 0, -1, 1);                        // see monsters.js, it stands upright
  const spear = shapes.finish().rotateX(Math.PI / 2);   // now its tip points to +z
  const copies = new THREE.InstancedMesh(spear, FIGURE_MATERIAL, 16);
  copies.frustumCulled = false;
  copies.count = 0;
  copies.name = 'spears';
  copies.userData.list = [];
  return copies;
}

const spears = buildSpears();

const plateauHomes = [];

/** The first ones live at the caves, one at each, the others on the high plateau. */
function findCavemanHome(creature, number) {
  let home = null;
  if (number < WILD_CAVES.length) {
    const door = doorOf(WILD_CAVES[number]);
    home = { x: door.x, z: door.z, cave: WILD_CAVES[number], reach: 40 };
  } else {
    const area = [HIGHLAND.x, HIGHLAND.z, HIGHLAND.halfWidth];
    const place = findHome(cavemanRandom, onHighland, plateauHomes, 100, area);
    plateauHomes.push(place);
    home = { ...place, cave: null, reach: 70 };
  }
  creature.caveman = { home, spearBackAt: 0, aimLeft: 0, aim: null, goalX: home.x,
    goalZ: home.z, timer: 0, isInside: false, along: 0 };
  creature.hasSpear = true;
  creature.throwing = 0;
  Object.assign(creature, { x: home.x, z: home.z, y: groundHeight(home.x, home.z) });
}

/** Is he in the tunnel of his cave, not only on the flat place in front of it? */
const isInTunnel = (man) => man.isInside && man.along > 0;

/** Is she where he can throw at her: both outside, or both in the same cave? */
function isInHisPlace(creature) {
  const man = creature.caveman;
  if (isInTunnel(man)) {
    return player.cave !== null && player.cave.cave === man.home.cave;
  }
  return player.cave === null;
}

/** He turns toward where she stood, raises his spear, and then throws it. */
function aimAndThrow(creature, seconds, time) {
  const man = creature.caveman;
  man.aimLeft -= seconds;
  creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 8));
  const isFacing = turnToTarget(creature, man.aim, seconds, 6);
  if (man.aimLeft > 0 || !isFacing) {
    return;
  }
  throwSpear(creature, man.aim);
  man.aim = null;
  man.spearBackAt = time + NEW_SPEAR;
}

/** A spear flies from his raised hand toward a place. */
function throwSpear(creature, to) {
  const [x, y, z] = pointOf(creature, 0.5, 2.1, 0.2);
  const from = { x, y, z };
  const list = spears.userData.list;
  if (list.length >= 16) {
    list.shift();
  }
  const spear = { ...from, ...arcSpeeds(from, to, SPEAR_SPEED), stuck: -1,
    turn: new THREE.Quaternion() };
  pointSpear(spear);
  list.push(spear);
  creature.hasSpear = false;
  creature.throwing = 1;
}

/** A new place near his home to walk to: outside, or for those of a cave also in its tunnel. */
function chooseCavemanGoal(creature) {
  const man = creature.caveman;
  const { home } = man;
  man.timer = 6 + cavemanRandom() * 8;
  if (home.cave !== null && cavemanRandom() < 0.3) {
    man.goalAlong = 4 + cavemanRandom() * 26;          // into the cave
    man.wantsInside = true;
    return;
  }
  man.wantsInside = false;
  const angle = cavemanRandom() * Math.PI * 2;
  const distance = Math.sqrt(cavemanRandom()) * home.reach;
  const x = home.x + Math.cos(angle) * distance;
  const z = home.z + Math.sin(angle) * distance;
  if (nearCaves(x, z)) {
    man.goalX = x;
    man.goalZ = z;
  }
}

/** Along the tunnel of his cave: to the place he wants, where he waits, or back out to the flat
    place in front of the entrance. */
function followCave(creature, seconds) {
  const man = creature.caveman;
  const goal = man.wantsInside ? man.goalAlong : -DOOR_WAY;
  const left = goal - man.along;
  const wanted = Math.abs(left) < 0.2 ? 0 : creature.kind.speed;
  creature.speed = lerp(creature.speed, wanted, Math.min(1, seconds * 4));
  const step = Math.min(Math.abs(left), creature.speed * seconds) * Math.sign(left);
  const { x, y, z } = creature;
  man.along += step;
  const spot = caveSpot(man.home.cave, man.along);
  Object.assign(creature, { x: spot.x, z: spot.z, y: spot.floor, cave: man.home.cave });
  if (walksIntoPlayer(creature, x, z)) {
    man.along -= step;
    Object.assign(creature, { x, y, z, speed: 0 });
    return;
  }
  creature.stride += Math.abs(step);
  if (wanted > 0) {
    turnToward(creature, Math.atan2(spot.alongX * Math.sign(left), spot.alongZ * Math.sign(left)),
      seconds * 5);
  }
  if (!man.wantsInside && man.along < 0.2 - DOOR_WAY) {
    man.isInside = false;
    creature.cave = null;
  }
}

/** Walking around his home: outside on land, or along the tunnel of his cave. */
function cavemanWalks(creature, seconds) {
  const man = creature.caveman;
  man.timer -= seconds;
  if (man.timer <= 0) {
    chooseCavemanGoal(creature);
  }
  if (man.isInside) {
    followCave(creature, seconds);
    return;
  }
  // Outside: into the cave from the flat place in front of it, else to the goal
  let toX = man.goalX - creature.x;
  let toZ = man.goalZ - creature.z;
  if (man.wantsInside) {
    toX = man.home.x - creature.x;
    toZ = man.home.z - creature.z;
    if (Math.hypot(toX, toZ) < 1) {
      man.isInside = true;
      man.along = -DOOR_WAY;
      return;
    }
  } else if (Math.hypot(toX, toZ) < 2) {
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 4));
    return;
  }
  turnToward(creature, Math.atan2(toX, toZ), seconds * 3);
  if (!stepAhead(creature, seconds, creature.kind.speed, nearCaves)) {
    man.timer = 0;
  }
}

/** At whom he throws: first at a guinea pig that follows her (guinea.js), else at her, outside or
    in his cave. null if neither is near. */
function spearTarget(creature) {
  const man = creature.caveman;
  const cave = isInTunnel(man) ? man.home.cave : null;
  const pet = nearestPet(SPEAR_RANGE, creature.x, creature.z, cave);
  if (pet !== null) {
    return pet;
  }
  const distance = Math.hypot(player.x - creature.x, player.z - creature.z);
  return isPlayerThere() && distance < SPEAR_RANGE ? player : null;
}

/** For every update of a Neandertaler: fetching a new spear, aiming and throwing, or walking
    around his home. */
function moveCaveman(creature, seconds, time) {
  const man = creature.caveman;
  creature.throwing = Math.max(0, creature.throwing - seconds / 0.4);
  if (!creature.hasSpear && time >= man.spearBackAt) {
    creature.hasSpear = true;                        // he has fetched a new one
  }
  if (man.aim !== null) {
    aimAndThrow(creature, seconds, time);
    return;
  }
  const target = spearTarget(creature);
  const canThrow = creature.hasSpear && creature.isSeen && game.isRunning;
  if (canThrow && target !== null && isInHisPlace(creature)) {
    man.aimLeft = SPEAR_AIM;
    man.aim = middleOf(target);
    return;
  }
  cavemanWalks(creature, seconds);
}

WAYS.caveman = moveCaveman;
RETURNS.caveman = (creature) => {
  const { home } = creature.caveman;
  Object.assign(creature.caveman, { isInside: false, wantsInside: false, aim: null, timer: 0 });
  Object.assign(creature, { x: home.x, z: home.z, y: groundHeight(home.x, home.z), cave: null,
    hasSpear: true });
};

const SPEAR_FORWARD = new THREE.Vector3(0, 0, 1);
const spearWay = new THREE.Vector3();

/** A flying spear points the way it flies. */
function pointSpear(spear) {
  spearWay.set(spear.speedX, spear.speedY, spear.speedZ).normalize();
  spear.turn.setFromUnitVectors(SPEAR_FORWARD, spearWay);
}

/** Whom a flying spear hits on its way since the last picture: the player or a guinea pig
    that follows her. null if nobody. */
function hitBySpear(spear, from) {
  const targets = isPlayerThere() ? [player, ...followingPets()] : followingPets();
  for (const target of targets) {
    const middle = middleOf(target);
    if (nearestOnWay(spear, from.x, from.y, from.z, middle.x, middle.y, middle.z) < SPEAR_HIT) {
      return target;
    }
  }
  return null;
}

/** For every picture: spears fly and hit, or stick in the ground and are gone after a while. */
function moveSpears(seconds, time) {
  const list = spears.userData.list;
  const kept = [];
  for (const spear of list) {
    if (spear.stuck < 0) {
      const from = { x: spear.x, y: spear.y, z: spear.z };
      spear.speedY -= SHOT_GRAVITY * seconds;
      spear.x += spear.speedX * seconds;
      spear.y += spear.speedY * seconds;
      spear.z += spear.speedZ * seconds;
      const victim = hitBySpear(spear, from);
      if (victim !== null) {
        hitTarget(victim, time, 'spear');
        continue;
      }
      if (spear.y <= floorAt(spear.x, spear.y, spear.z).height) {
        spear.stuck = time;                           // it sticks in the ground
      }
    }
    if (spear.stuck < 0 || time - spear.stuck < SPEAR_STUCK) {
      kept.push(spear);
    }
  }
  spears.userData.list = kept;
  kept.forEach((spear, i) => {
    if (spear.stuck < 0) {
      pointSpear(spear);
    }
    placeSpot.set(spear.x, spear.y, spear.z);
    placeSize.setScalar(1);
    spears.setMatrixAt(i, placeMatrix.compose(placeSpot, spear.turn, placeSize));
  });
  spears.count = kept.length;
  spears.instanceMatrix.needsUpdate = true;
}
