/*
 * What monsters throw or spray: fireballs of the Flammenwesen (flames.js) and acid of the
 * Blattmonster (leaves.js). Every shot flies in an arc and bursts when it hits the player, a
 * monster, the ground or the water. A hit costs the player a heart only after some hits within
 * half a minute, see hitPlayer() in player.js. Who attacks whom is decided here as well: the
 * monsters attack the guinea pigs that follow the player first (guinea.js).
 */
'use strict';

const SHOT_GRAVITY = 9.81;
const MAX_SHOTS = 80;
const CLAW_STUCK = 5;             // seconds that a claw sticks in the ground
const MAX_SPARKS = 320;

/** The kinds of shots: size, speed along the ground, color of the shot and of its sparks. */
const SHOT_KINDS = {
  fire: { size: 0.2, speed: 14, color: [1, 0.72, 0.22], sparkFrom: [1, 0.9, 0.4],
    sparkTo: [1, 0.3, 0.05] },
  acid: { size: 0.08, speed: 11, color: [0.62, 1, 0.25], sparkFrom: [0.75, 1, 0.4],
    sparkTo: [0.25, 0.55, 0.1] },
  lava: { size: 0.55, speed: 22, color: [1, 0.5, 0.12], sparkFrom: [1, 0.75, 0.3],
    sparkTo: [0.35, 0.12, 0.08] },
  claw: { size: 0.07, speed: 15, color: [1, 0.95, 0.45], sparkFrom: [1, 0.95, 0.5],
    sparkTo: [0.9, 0.7, 0.1] },
  plane: { size: 0.3, speed: 110, color: [1, 0.85, 0.35], sparkFrom: [1, 0.95, 0.6],
    sparkTo: [1, 0.45, 0.1] },
  water: { size: 0.1, speed: 1, color: [0.8, 0.95, 1], sparkFrom: [0.95, 1, 1],
    sparkTo: [0.35, 0.7, 0.85] },
  ink: { size: 0.1, speed: 1, color: [0.1, 0.05, 0.2], sparkFrom: [0.16, 0.08, 0.3],
    sparkTo: [0.03, 0.02, 0.06] },
  earth: { size: 0.1, speed: 1, color: [0.5, 0.35, 0.2], sparkFrom: [0.62, 0.45, 0.28],
    sparkTo: [0.3, 0.2, 0.12] },
};

/** Animals and things: no monster attacks them, but the guinea pigs that follow the player. */
const NOT_MONSTERS = ['Pferd', 'Meerschweinchen', 'Schmetterling', 'Flugzeug', 'Koralle',
  'Seerose', 'Schwert', 'Schwert in der Vitrine', 'Boot'];

const shotRandom = createRandom(4242);

/** Is a creature on the side of the player: a guinea pig that follows her (guinea.js) or a
    tame T-Rex (trex.js)? These do not fight each other. */
function isOnHerSide(creature) {
  const isTame = creature.trex !== undefined && game.time < creature.trex.tameUntil;
  return creature.pet === true || isTame;
}

/** Can a monster that bites or whips reach this creature? Not in the air and not in a cave, and
    the Bossdrache is too strong. */
function isInReach(other) {
  return Math.abs(other.y - groundHeight(other.x, other.z)) < 0.5 && !other.kind.isBoss;
}

/** Can a monster attack this creature? Other monsters that are to be seen, not its own kind,
    and the guinea pigs that follow the player. */
function isEnemy(attacker, other) {
  const isAnimal = NOT_MONSTERS.includes(other.kind.name) && other.pet !== true;
  const areFriends = isOnHerSide(attacker) && isOnHerSide(other);
  return other !== attacker && other.kind !== attacker.kind && !isAnimal && !areFriends
    && other.isHidden !== true && other.fallen === null && other.figure.visible && !other.isAboard
    && (!attacker.kind.huntsOnGround || isInReach(other));
}

/** The guinea pigs that follow the player and are not gone, nor in the airplane (guinea.js). */
function followingPets() {
  return creatures.filter((creature) => creature.pet === true && creature.isHidden !== true
    && !creature.isAboard);
}

/** The nearest guinea pig that follows the player, within range of a place along the ground, and
    in the same cave as who looks for it (cave: null outside). null if there is none. */
function nearestPet(range, x, z, cave = null) {
  let best = null;
  let bestDistance = range;
  for (const pet of followingPets()) {
    const distance = Math.hypot(pet.x - x, pet.z - z);
    if (pet.cave === cave && distance < bestDistance) {
      best = pet;
      bestDistance = distance;
    }
  }
  return best;
}

/** Whom a monster that attacks only the player aims at, within range along the ground: first a
    guinea pig that follows her, else she herself, if she is not in a cave. null if neither. */
function playerOrPet(attacker, range) {
  const pet = nearestPet(range, attacker.x, attacker.z, attacker.cave);
  if (pet !== null) {
    return pet;
  }
  const distance = Math.hypot(player.x - attacker.x, player.z - attacker.z);
  const isNear = distance < range && player.cave === null;
  return isPlayerThere() && isNear ? player : null;
}

/** The nearest one to attack within range of a place (where the attacker is, if not given):
    first a guinea pig that follows the player, else the player or another monster, not high
    above or below. Who is on her side attacks only monsters. null if there is nobody. */
function findEnemy(attacker, range, x = attacker.x, y = attacker.y, z = attacker.z) {
  const isFriend = isOnHerSide(attacker);
  const pet = isFriend ? null : nearestPet(range, x, z, attacker.cave);
  if (pet !== null && Math.abs(pet.y - y) < 6) {
    return pet;
  }
  let best = null;
  let bestDistance = range;
  if (!isFriend && isPlayerThere() && player.cave === null && Math.abs(player.y - y) < 8) {
    const distance = Math.hypot(player.x - x, player.z - z);
    if (distance < bestDistance) {
      best = player;
      bestDistance = distance;
    }
  }
  for (const other of creatures) {
    if (!isEnemy(attacker, other) || Math.abs(other.y - y) > 6) {
      continue;
    }
    const distance = Math.hypot(other.x - x, other.z - z);
    if (distance < bestDistance) {
      best = other;
      bestDistance = distance;
    }
  }
  return best;
}

/** Where a target is, at the height of its body. null if it is gone or in a cave. */
function placeOf(target) {
  if (target === player) {
    const isOutside = isPlayerThere() && player.cave === null;
    return isOutside ? { x: player.x, y: player.y + 1, z: player.z } : null;
  }
  if (target === null || target.isHidden === true || target.fallen !== null
      || !target.figure.visible) {
    return null;
  }
  return middleOf(target);
}

/** The middle of the body of the player or of a creature, where blows aim. */
function middleOf(target) {
  if (target === player) {
    return { x: player.x, y: player.y + 0.9, z: player.z };
  }
  return { x: target.x, y: target.y + (target.kind.middle ?? 1), z: target.z };
}

/** A blow from outside strikes at a point { x, y, z }: it hits the player and the guinea pigs
    that follow her, if they are not in a cave and the middle of the body is nearer than reach. */
function hitAround(point, reach, time, type) {
  const targets = followingPets().filter((pet) => pet.cave === null);
  if (isPlayerThere() && player.cave === null) {
    targets.push(player);
  }
  for (const target of targets) {
    const middle = middleOf(target);
    if (Math.hypot(middle.x - point.x, middle.y - point.y, middle.z - point.z) < reach) {
      hitTarget(target, time, type);
    }
  }
}

/** Only one shot of a volley can hit the same one: the player, a guinea pig that follows her or
    another monster (see hitTarget() in guinea.js). */
function hitOnce(shot, target, time) {
  const hitOnes = shot.volley.hitOnes ?? [];
  if (!hitOnes.includes(target)) {
    hitOnes.push(target);
    shot.volley.hitOnes = hitOnes;
    hitTarget(target, time, shot.type);
  }
}


// ----- Flying, hitting, bursting -----

/** Many copies of a glowing shape, each with its own color, all drawn at once. */
function makeGlowCopies(shape, count) {
  const copies = makeCopies(shape, new THREE.MeshBasicMaterial(), count);
  copies.frustumCulled = false;
  copies.count = 0;
  return copies;
}

/** A claw of the Antennenmonster flies like a small dagger: a straight yellow blade with a ridge
    in the middle, two sharp white edges and a pointed tip, which looks to +z. */
function clawShape() {
  const shapes = new Shapes('metal');
  shapes.sheet(16, 8, '#ffc81e', {
    at: (u, v) => {
      const wide = 0.046 * smoothstep(-0.12, 0.2, u) * Math.min(1, (1 - u) / 0.72);
      return [0, v * wide + 0.012 * Math.sin(u * Math.PI), -0.17 + 0.5 * u];
    },
    thick: (u, v) => 0.017 * (1 - Math.abs(v)) * (1 - 0.6 * u) + 0.0006,
    paint: (u, v, color) => {
      color.multiplyScalar(lerp(0.7, 1.1, u));
      color.lerp(new THREE.Color('#fffbe8'), 0.85 * Math.max(smoothstep(0.5, 0.95, Math.abs(v)),
        smoothstep(0.75, 1, u)));
    },
  });
  shapes.feel = 'horn';
  shapes.tube([[0, 0, -0.27], [0, 0, -0.22], [0, 0.002, -0.15]], [0.017, 0.023, 0.026], '#a8640f');
  return shapes.finish();
}

function buildShots() {
  const group = new THREE.Group();
  group.name = 'shots';
  const balls = makeGlowCopies(new THREE.IcosahedronGeometry(1, 1), MAX_SHOTS);
  const sparks = makeGlowCopies(new THREE.IcosahedronGeometry(1, 0), MAX_SPARKS);
  const claws = new THREE.InstancedMesh(clawShape(), FIGURE_MATERIAL, MAX_SHOTS);
  claws.frustumCulled = false;
  claws.count = 0;
  group.add(balls, sparks, claws);
  group.userData = { balls, sparks, claws, shotList: [], sparkList: [], stuckClaws: [] };
  return group;
}

const shots = buildShots();

/** The speeds for a throw in an arc from one place { x, y, z } to another, with the given speed
    along the ground: { speedX, speedY, speedZ }. */
function arcSpeeds(from, to, speed) {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const flight = 0.2 + distance / speed;
  return { speedX: (to.x - from.x) / flight, speedZ: (to.z - from.z) / flight,
    speedY: (to.y - from.y + 0.5 * SHOT_GRAVITY * flight * flight) / flight };
}

/** A shot flies in an arc from one place to another. thrower: who threw it, it is never hit by
    it. volley: shots that belong together, of which only one can hit the player, for example
    the drops of one spray of acid. */
function throwShot(type, from, to, thrower, volley) {
  const list = shots.userData.shotList;
  if (list.length >= MAX_SHOTS) {
    list.shift();
  }
  list.push({ type, x: from.x, y: from.y, z: from.z, ...arcSpeeds(from, to, SHOT_KINDS[type].speed),
    age: 0, thrower, volley });
}

/** Sparks or drops fly from a place in all directions: behind a shot, and when it bursts. */
function addSparks(type, x, y, z, count, strength) {
  const list = shots.userData.sparkList;
  for (let k = 0; k < count; k += 1) {
    if (list.length >= MAX_SPARKS) {
      list.shift();
    }
    const angle = shotRandom() * Math.PI * 2;
    const out = strength * (0.3 + shotRandom());
    list.push({
      type, x, y, z, speedX: Math.cos(angle) * out, speedY: strength * (0.4 + shotRandom()),
      speedZ: Math.sin(angle) * out, age: 0, life: 0.35 + shotRandom() * 0.45,
      size: (0.05 + shotRandom() * 0.08) * (type === 'acid' ? 0.7 : 1),
    });
  }
}

/** How near a shot came to a point on its way since the last picture: the distance between
    the point and the line from where the shot was (fromX, fromY, fromZ) to where it is now. So
    a fast shot cannot jump over somebody between two pictures. */
function nearestOnWay(shot, fromX, fromY, fromZ, x, y, z) {
  const wayX = shot.x - fromX;
  const wayY = shot.y - fromY;
  const wayZ = shot.z - fromZ;
  const lengthSquared = wayX * wayX + wayY * wayY + wayZ * wayZ;
  let part = 0;
  if (lengthSquared > 0) {
    part = clamp(((x - fromX) * wayX + (y - fromY) * wayY + (z - fromZ) * wayZ)
      / lengthSquared, 0, 1);
  }
  return Math.hypot(fromX + wayX * part - x, fromY + wayY * part - y, fromZ + wayZ * part - z);
}

/** A claw that hits nobody sticks in the ground for a moment. */
function stickInGround(shot, ground, time) {
  shots.userData.stuckClaws.push({ ...shot, y: ground + 0.06, until: time + CLAW_STUCK });
}

/** Does a shot hit the player, a monster, the ground or the water on its way since the last
    picture? Then it bursts. */
function burstsNow(shot, time, fromX, fromY, fromZ) {
  if (shot.type === 'plane') {
    return planeShotEnds(shot, time, fromX, fromY, fromZ);              // see plane.js
  }
  let isHit = false;
  const bodyY = player.y + (player.isSwimming ? 1.1 : 0.9);
  const toPlayer = nearestOnWay(shot, fromX, fromY, fromZ, player.x, bodyY, player.z);
  const isReached = toPlayer < 0.75 + SHOT_KINDS[shot.type].size * 0.5;
  if (isPlayerThere() && player.cave === null && isReached) {
    hitOnce(shot, player, time);
    isHit = true;
  }
  for (const creature of creatures) {
    if (isHit || !isEnemy(shot.thrower, creature)) {
      continue;
    }
    const reach = (creature.kind.body ?? 0.5) + 0.6;
    const middle = middleOf(creature);
    if (nearestOnWay(shot, fromX, fromY, fromZ, middle.x, middle.y, middle.z) < reach) {
      hitOnce(shot, creature, time);
      isHit = true;
    }
  }
  const ground = groundHeight(shot.x, shot.z);
  const water = waterLevel(shot.x, shot.z);
  if (shot.type === 'claw' && !isHit && shot.y < ground + 0.1 && ground > water) {
    stickInGround(shot, ground, time);
    return true;
  }
  if (shot.y < ground + 0.1 || (water > ground && shot.y < water) || shot.age > 6) {
    isHit = true;
  }
  if (isHit) {
    const isAcid = shot.type === 'acid';
    addSparks(shot.type, shot.x, Math.max(shot.y, ground + 0.1), shot.z, isAcid ? 4 : 14,
      isAcid ? 1.5 : 3);
  }
  return isHit;
}

/** For every picture: shots fly and burst, sparks and drops fly and fade. */
function moveShots(seconds, time) {
  const data = shots.userData;
  const flying = [];
  for (const shot of data.shotList) {
    const { x, y, z } = shot;
    shot.age += seconds;
    shot.speedY -= shot.type === 'plane' ? 0 : SHOT_GRAVITY * seconds;
    shot.x += shot.speedX * seconds;
    shot.y += shot.speedY * seconds;
    shot.z += shot.speedZ * seconds;
    const hasTail = shot.type === 'fire' || shot.type === 'lava';
    if (hasTail && shotRandom() < seconds * 30) {
      addSparks(shot.type, shot.x, shot.y, shot.z, 1, 0.4);      // a tail of sparks
    }
    if (!burstsNow(shot, time, x, y, z)) {
      flying.push(shot);
    }
  }
  data.shotList = flying;
  data.stuckClaws = data.stuckClaws.filter((claw) => time < claw.until);
  const glowing = [];
  for (const spark of data.sparkList) {
    spark.age += seconds;
    spark.speedY -= 4 * seconds;
    spark.x += spark.speedX * seconds;
    spark.y += spark.speedY * seconds;
    spark.z += spark.speedZ * seconds;
    if (spark.age < spark.life) {
      glowing.push(spark);
    }
  }
  data.sparkList = glowing;
  showShots(data, time);
}

const clawWay = new THREE.Vector3();
const CLAW_FORWARD = new THREE.Vector3(0, 0, 1);

/** Claws fly with their tips ahead, or stick in the ground. */
function showClawShots({ claws, shotList, stuckClaws }) {
  const all = [...shotList.filter((shot) => shot.type === 'claw'), ...stuckClaws];
  claws.count = Math.min(all.length, MAX_SHOTS);
  for (let i = 0; i < claws.count; i += 1) {
    const claw = all[i];
    clawWay.set(claw.speedX, claw.speedY, claw.speedZ).normalize();
    placeSpot.set(claw.x, claw.y, claw.z);
    placeTurn.setFromUnitVectors(CLAW_FORWARD, clawWay);
    claws.setMatrixAt(i, placeMatrix.compose(placeSpot, placeTurn, placeSize.setScalar(1.25)));
  }
  claws.instanceMatrix.needsUpdate = true;
}

/** The new places, sizes and colors for the graphics card. */
function showShots(data, time) {
  const { balls, sparks } = data;
  const round = data.shotList.filter((shot) => shot.type !== 'claw');
  round.forEach((shot, i) => {
    const kind = SHOT_KINDS[shot.type];
    placeSpot.set(shot.x, shot.y, shot.z);
    placeSize.setScalar(kind.size * (1 + 0.15 * Math.sin(time * 30 + i)));        // it flickers
    placeTurn.setFromAxisAngle(UP_AXIS, time * 5 + i);
    balls.setMatrixAt(i, placeMatrix.compose(placeSpot, placeTurn, placeSize));
    balls.setColorAt(i, placeColor.setRGB(...kind.color, THREE.SRGBColorSpace));
  });
  showClawShots(data);
  data.sparkList.forEach((spark, i) => {
    const kind = SHOT_KINDS[spark.type];
    const part = spark.age / spark.life;              // fading to another color, and smaller
    placeSpot.set(spark.x, spark.y, spark.z);
    placeSize.setScalar(spark.size * (1 - part * 0.7));
    placeTurn.setFromAxisAngle(UP_AXIS, i);
    sparks.setMatrixAt(i, placeMatrix.compose(placeSpot, placeTurn, placeSize));
    sparks.setColorAt(i, placeColor.setRGB(lerp(kind.sparkFrom[0], kind.sparkTo[0], part),
      lerp(kind.sparkFrom[1], kind.sparkTo[1], part), lerp(kind.sparkFrom[2], kind.sparkTo[2],
        part), THREE.SRGBColorSpace));
  });
  for (const [copies, count] of [[balls, round.length], [sparks, data.sparkList.length]]) {
    copies.count = count;
    copies.instanceMatrix.needsUpdate = true;
    if (copies.instanceColor !== null) {
      copies.instanceColor.needsUpdate = true;
    }
  }
}
