/*
 * The Neandertaler live in and around the caves and in the icy mountains. A Neandertaler with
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

/** A snowy place in the mountains, not too steep, far enough from the others. */
function icyPlace(others) {
  for (let tries = 0; tries < 4000; tries += 1) {
    const [x0, z0] = SNOW_RANGE[Math.floor(cavemanRandom() * SNOW_RANGE.length)];
    const x = x0 + (cavemanRandom() - 0.5) * 500;
    const z = z0 + (cavemanRandom() - 0.5) * 500;
    const isSnowy = groundHeight(x, z) > SNOW_LINE - 30 && onLand(x, z, 0.4);
    if (isSnowy && others.every((other) => Math.hypot(other.x - x, other.z - z) > 150)) {
      return { x, z };
    }
  }
  return { x: SNOW_RANGE[2][0], z: SNOW_RANGE[2][1] + 200 };
}

const icyHomes = [];

/** The first ones live at the caves, one at each, the others in the icy mountains. */
function findCavemanHome(creature, number) {
  let home = null;
  if (number < CAVES.length) {
    const door = doorOf(CAVES[number]);
    home = { x: door.x, z: door.z, cave: CAVES[number], reach: 40 };
  } else {
    const place = icyPlace(icyHomes);
    icyHomes.push(place);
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

/** He raises his spear toward where she stood, and then throws it. */
function aimAndThrow(creature, seconds, time) {
  const man = creature.caveman;
  man.aimLeft -= seconds;
  creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 8));
  turnToward(creature, Math.atan2(man.aim.x - creature.x, man.aim.z - creature.z), seconds * 6);
  if (man.aimLeft > 0) {
    return;
  }
  throwSpear(creature, man.aim, false);
  man.spearBackAt = time + NEW_SPEAR;
}

/** A spear flies from his raised hand toward a place. isHarmless: on the field, it hits nobody. */
function throwSpear(creature, to, isHarmless) {
  const [x, y, z] = pointOf(creature, 0.5, 2.1, 0.2);
  const from = { x, y, z };
  const list = spears.userData.list;
  if (list.length >= 16) {
    list.shift();
  }
  const spear = { ...from, ...arcSpeeds(from, to, SPEAR_SPEED), stuck: -1, isHarmless,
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
  man.along += step;
  const spot = caveSpot(man.home.cave, man.along);
  Object.assign(creature, { x: spot.x, z: spot.z, y: spot.floor, cave: man.home.cave });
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

/** At whom he throws: outside first at a guinea pig that follows her (guinea.js), else at her,
    also in his cave. null if neither is near. */
function spearTarget(creature) {
  const pet = isInTunnel(creature.caveman) ? null
    : nearestPet(SPEAR_RANGE, creature.x, creature.z);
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
  if (man.aimLeft > 0) {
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
  Object.assign(creature.caveman, { isInside: false, wantsInside: false, aimLeft: 0, timer: 0 });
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
      const victim = spear.isHarmless ? null : hitBySpear(spear, from);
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

/** The Neandertaler of the field shows his throw at the end of his way: a harmless spear, and
    there he gets a new one soon, so that one can see it again. */
function showSpear(creature, seconds, time) {
  creature.throwing = Math.max(0, (creature.throwing ?? 0) - seconds / 0.4);
  creature.spearBackAt = creature.spearBackAt ?? 0;
  if (creature.hasSpear === false && time >= creature.spearBackAt) {
    creature.hasSpear = true;
  }
  if (creature.speed < 0.3 && creature.hasSpear !== false) {
    const goal = pointOf(creature, 0, 0, 10);
    throwSpear(creature, { x: goal[0], y: groundHeight(goal[0], goal[2]), z: goal[2] }, true);
    creature.spearBackAt = time + 12;
  }
}
