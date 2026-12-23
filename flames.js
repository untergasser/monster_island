/*
 * The Flammenwesen. They live in the volcano: every eruption throws all of them out. Then they
 * run around on its slopes and throw small fireballs (shots.js) at the player and at other
 * monsters, but only after they have stood still for half a second, never while they run.
 * Before the next eruption they run back up to the crater and jump in. Their bodies are built in
 * monsters.js.
 */
'use strict';

const FIREBALL_RANGE = 22;        // meters: so far they throw
const AIM_TIME = 0.5;             // seconds of standing still before they throw
const THROW_PAUSE = 1.1;          // seconds between two fireballs
const FALL_GRAVITY = 9.81;

/** Where they run around: between these distances from the middle of the crater. */
const FLAME_RING = [VOLCANO.craterRadius + 50, VOLCANO.foot * 0.75];

const flameRandom = createRandom(4343);


// ----- The Flammenwesen -----

/** Ground where they may run around: dry, not too steep, on the slopes around the crater. */
function onFlameGround(x, z) {
  const distance = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  return distance > FLAME_RING[0] && distance < FLAME_RING[1] && onLand(x, z, 0.55);
}

/** Every Flammenwesen begins inside the volcano. number: the how-manieth it is. */
function startInVolcano(creature, number) {
  creature.flame = {
    state: 'inside', number, eruptionsSeen: 0, launchAt: Infinity, goalX: 0, goalZ: 0,
    timer: 0, isResting: true, attackLeft: 0, cooldown: 0, stillFor: 0, nextThrow: 0,
    target: null, speedX: 0, speedY: 0, speedZ: 0,
  };
  creature.throwing = 0;
  hideInVolcano(creature);
}

/** Below the lava in the crater, where nobody sees it. */
function hideInVolcano(creature) {
  creature.x = VOLCANO.x;
  creature.z = VOLCANO.z;
  creature.y = VOLCANO.floor - 8;
  creature.isHidden = true;
  creature.flame.state = 'inside';
  creature.flame.launchAt = Infinity;
}

/** The eruption throws it out of the crater in a high arc onto the slopes. */
function throwOutOfVolcano(creature) {
  const flame = creature.flame;
  let goalX = VOLCANO.x;
  let goalZ = VOLCANO.z + FLAME_RING[1] - 10;
  for (let tries = 0; tries < 20; tries += 1) {
    const angle = flameRandom() * Math.PI * 2;
    const distance = lerp(FLAME_RING[0] + 20, FLAME_RING[1], flameRandom());
    const x = VOLCANO.x + Math.cos(angle) * distance;
    const z = VOLCANO.z + Math.sin(angle) * distance;
    if (onFlameGround(x, z)) {
      goalX = x;
      goalZ = z;
      break;
    }
  }
  const flight = 6 + flameRandom() * 3;
  Object.assign(creature, { x: VOLCANO.x, y: VOLCANO.rim + 8, z: VOLCANO.z, isHidden: false,
    speed: creature.kind.speed });              // it waves arms and legs in the air
  flame.speedX = (goalX - creature.x) / flight;
  flame.speedZ = (goalZ - creature.z) / flight;
  flame.speedY = (groundHeight(goalX, goalZ) - creature.y
    + 0.5 * FALL_GRAVITY * flight * flight) / flight;
  flame.state = 'flying';
}

/** A jump from the rim in a high arc down into the lava. */
function jumpIntoCrater(creature) {
  const flame = creature.flame;
  const angle = flameRandom() * Math.PI * 2;
  const goalX = VOLCANO.x + Math.cos(angle) * 25;
  const goalZ = VOLCANO.z + Math.sin(angle) * 25;
  const flight = 6.5;
  flame.speedX = (goalX - creature.x) / flight;
  flame.speedZ = (goalZ - creature.z) / flight;
  flame.speedY = (VOLCANO.floor - creature.y + 0.5 * FALL_GRAVITY * flight * flight)
    / flight;
  flame.state = 'jumping';
  addSparks('fire', creature.x, creature.y + 0.5, creature.z, 6, 2);
}

/** Flying in an arc: thrown out of the volcano, or jumping into it. */
function flyThroughAir(creature, seconds) {
  const flame = creature.flame;
  const steps = Math.ceil(seconds / 0.05);
  for (let k = 0; k < steps; k += 1) {
    const step = seconds / steps;
    flame.speedY -= FALL_GRAVITY * step;
    creature.x += flame.speedX * step;
    creature.y += flame.speedY * step;
    creature.z += flame.speedZ * step;
  }
  creature.heading += seconds * 4;                  // it tumbles
  creature.stride += creature.kind.speed * seconds;
  if (flame.state === 'jumping') {
    if (creature.y < VOLCANO.floor + 0.5) {
      addSparks('fire', creature.x, VOLCANO.floor + 0.5, creature.z, 12, 3);    // a splash of lava
      hideInVolcano(creature);
    }
    return;
  }
  const ground = groundHeight(creature.x, creature.z);
  if (creature.y <= ground && flame.speedY < 0) {
    creature.y = ground;
    creature.speed = 0;
    flame.state = 'roaming';
    flame.isResting = true;                          // it gets up first
    flame.timer = 0.8;
    addSparks('fire', creature.x, ground + 0.3, creature.z, 10, 2);
  }
}

/** Before the next eruption it must be back in the crater: it leaves in time to get there. */
function isTimeToGoHome(creature, time) {
  const data = volcano.userData;
  if (data.eruptionLeft > 0) {
    return false;                       // the eruption has just thrown it out
  }
  const toRim = Math.hypot(creature.x - VOLCANO.x, creature.z - VOLCANO.z)
    - VOLCANO.craterRadius;
  const needed = toRim / creature.kind.speed + 12 + creature.flame.number;
  return data.nextEruption - time < needed;
}

/** A new place to run to on the slopes, or a short rest. */
function chooseFlameGoal(creature) {
  const flame = creature.flame;
  flame.isResting = flameRandom() < 0.25;
  if (flame.isResting) {
    flame.timer = 0.6 + flameRandom() * 1.4;
    return;
  }
  const here = Math.atan2(creature.z - VOLCANO.z, creature.x - VOLCANO.x);
  for (let tries = 0; tries < 8; tries += 1) {
    const angle = here + (flameRandom() - 0.5) * 1.4;
    const distance = lerp(FLAME_RING[0], FLAME_RING[1], flameRandom());
    const x = VOLCANO.x + Math.cos(angle) * distance;
    const z = VOLCANO.z + Math.sin(angle) * distance;
    if (onFlameGround(x, z)) {
      flame.goalX = x;
      flame.goalZ = z;
      break;
    }
  }
  flame.timer = 3 + flameRandom() * 4;
}

/** Where the fireball in its right hand is, see buildFlame() in monsters.js. */
function handOf(creature) {
  const sideX = Math.cos(creature.heading);
  const sideZ = -Math.sin(creature.heading);
  const aheadX = Math.sin(creature.heading);
  const aheadZ = Math.cos(creature.heading);
  return { x: creature.x + sideX * 0.83 + aheadX * 0.13, y: creature.y + 1.06,
    z: creature.z + sideZ * 0.83 + aheadZ * 0.13 };
}

/** It stands still and throws: the first fireball after half a second of standing. */
function attackTarget(creature, seconds) {
  const flame = creature.flame;
  flame.attackLeft -= seconds;
  const place = placeOf(flame.target);
  let distance = Infinity;
  if (place !== null) {
    distance = Math.hypot(place.x - creature.x, place.z - creature.z);
    turnToward(creature, Math.atan2(place.x - creature.x, place.z - creature.z), seconds * 6);
  }
  if (distance > FIREBALL_RANGE + 4) {
    flame.attackLeft = 0;               // gone or too far away: it runs on
  }
  creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 10));
  flame.stillFor = creature.speed < 0.3 ? flame.stillFor + seconds : 0;
  flame.nextThrow -= seconds;
  if (flame.stillFor >= AIM_TIME && flame.nextThrow <= 0 && distance <= FIREBALL_RANGE) {
    throwShot('fire', handOf(creature), place, creature, {}, false);
    creature.throwing = 1;
    flame.nextThrow = THROW_PAUSE;
  }
  if (flame.attackLeft <= 0) {
    flame.cooldown = 2.5 + flameRandom() * 2;          // so that one can run away
    flame.timer = 0;
  }
}

/** Running around on the slopes, and attacking whoever comes near. */
function runAround(creature, seconds, time) {
  const flame = creature.flame;
  if (isTimeToGoHome(creature, time)) {
    flame.state = 'returning';
    flame.attackLeft = 0;
    return;
  }
  if (flame.attackLeft > 0) {
    attackTarget(creature, seconds);
    return;
  }
  flame.cooldown -= seconds;
  let target = null;
  if (flame.cooldown <= 0 && creature.isSeen) {
    target = findEnemy(creature, FIREBALL_RANGE);
  }
  if (target !== null) {
    flame.target = target;
    flame.attackLeft = 2.4 + flameRandom() * 1.6;
    flame.stillFor = 0;
    flame.nextThrow = 0;
    return;
  }
  flame.timer -= seconds;
  if (flame.timer <= 0) {
    chooseFlameGoal(creature);
  }
  let wanted = 0;
  if (!flame.isResting) {
    const toX = flame.goalX - creature.x;
    const toZ = flame.goalZ - creature.z;
    if (Math.hypot(toX, toZ) < 2) {
      flame.timer = 0;
    } else {
      turnToward(creature, Math.atan2(toX, toZ), seconds * 5);
      wanted = creature.kind.speed;
    }
  }
  if (!stepAhead(creature, seconds, wanted, onFlameGround)) {
    flame.timer = 0;                    // another goal next time
  }
}

/** Back up to the crater, straight over the slope. At its rim it jumps in. */
function runHome(creature, seconds) {
  const dx = VOLCANO.x - creature.x;
  const dz = VOLCANO.z - creature.z;
  if (Math.hypot(dx, dz) < VOLCANO.craterRadius + 2) {
    jumpIntoCrater(creature);
    return;
  }
  turnToward(creature, Math.atan2(dx, dz), seconds * 5);
  stepAhead(creature, seconds, creature.kind.speed, (x, z) => isDry(x, z));
}

/** For every update of a Flammenwesen: inside, thrown out, running around or going home. */
function moveFlame(creature, seconds, time) {
  const flame = creature.flame;
  const eruption = volcano.userData;
  creature.throwing = Math.max(0, creature.throwing - seconds / 0.35);
  if (eruption.eruptions !== flame.eruptionsSeen) {
    flame.eruptionsSeen = eruption.eruptions;
    if (flame.state === 'inside') {
      flame.launchAt = time + 1 + flame.number * 0.45;      // one after the other
    }
  }
  if (flame.state === 'inside') {
    if (time >= flame.launchAt) {
      throwOutOfVolcano(creature);
    }
    return;
  }
  if (flame.state === 'flying' || flame.state === 'jumping') {
    flyThroughAir(creature, seconds);
    return;
  }
  if (flame.state === 'returning') {
    runHome(creature, seconds);
    return;
  }
  runAround(creature, seconds, time);
}

WAYS.flame = moveFlame;
RETURNS.flame = hideInVolcano;

/** The Flammenwesen of the field shows how it throws: when it has stood still for half a second
    at the end of its way, a harmless fireball flies a few meters ahead. */
function showThrowing(creature, seconds) {
  creature.throwing = Math.max(0, (creature.throwing ?? 0) - seconds / 0.35);
  if (creature.speed > 0.3) {
    creature.stillFor = 0;
    creature.hasThrown = false;
    return;
  }
  creature.stillFor = (creature.stillFor ?? 0) + seconds;
  if (creature.stillFor >= AIM_TIME && !creature.hasThrown) {
    const goal = { x: creature.x + Math.sin(creature.heading) * 8, y: SHOWCASE.level,
      z: creature.z + Math.cos(creature.heading) * 8 };
    throwShot('fire', handOf(creature), goal, creature, {}, true);
    creature.hasThrown = true;
    creature.throwing = 1;
  }
}
