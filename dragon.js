/*
 * The Bossdrache lives in the crater of the volcano. Shortly before an eruption it flies out
 * with its purple wings and circles around the top of the volcano, and some time after the
 * eruption it lands in the crater again. It turns toward the player, in the air it hovers for
 * that, and shoots lava (shots.js) and lightning (lightning.js) at her. Lava costs a heart at once,
 * two of its bolts within half a minute as well (HIT_RULES in player.js). Its body is built in
 * reptiles.js.
 */
'use strict';

const BOSS_CIRCLE = { radius: VOLCANO.craterRadius + 55, height: VOLCANO.rim + 60, speed: 13 };
const BOSS_LEAVES = 15;           // seconds before an eruption it flies out of the crater
const BOSS_STAYS_OUT = 30;        // seconds after the eruption it circles on
const BOSS_RANGE = 130;           // meters: so far it shoots from the air ...
const CRATER_RANGE = 55;          // ... and so far in the crater
const BOSS_PAUSE = 3.5;           // seconds between two shots
const BOSS_AIM = 0.6;             // seconds of aiming before its bolt strikes
const BOSS_TURN = 1.7;            // radians per second: so fast it turns toward its target
const BOSS_ROAR = 0.7;            // seconds its mouth is open when it shoots
const BOSS_BOLT_HIT = 1.6;        // meters: its bolt hits who is so near to where it strikes

const bossRandom = createRandom(8181);

/** Where its mouth is: in front of its head, see buildBossDragon(). */
const mouthOf = (creature) => pointOf(creature, 0, 3.8, 4.5);

/** It attacks the player, if she is near and to be seen, or first a guinea pig that follows her:
    it turns toward her and shoots, lava and lightning in turn. Returns true while it does so. */
function bossAttacks(creature, seconds, time) {
  const boss = creature.boss;
  if (boss.aimLeft > 0) {
    boss.aimLeft -= seconds;
    if (boss.aimLeft <= 0) {
      addBolt(mouthOf(creature), boss.aim, 'big');
      const [x, y, z] = boss.aim;
      hitAround({ x, y, z }, BOSS_BOLT_HIT, time, 'dragonBolt');
    }
    return true;
  }
  const range = boss.state === 'crater' ? CRATER_RANGE : BOSS_RANGE;
  const isReady = time >= boss.nextShot && creature.isSeen;
  const target = isReady ? playerOrPet(creature, range) : null;
  if (target === null) {
    return false;
  }
  creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 5));
  if (!turnToTarget(creature, target, seconds, BOSS_TURN)) {
    return true;
  }
  creature.biting = 1;                                // it opens its mouth
  const middle = middleOf(target);
  if (boss.usesLava) {
    const [x, y, z] = mouthOf(creature);
    throwShot('lava', { x, y, z }, middle, creature, {});
  } else {
    boss.aimLeft = BOSS_AIM;
    boss.aim = [middle.x, middle.y, middle.z];
  }
  boss.usesLava = !boss.usesLava;
  boss.nextShot = time + BOSS_PAUSE;
  return true;
}

/** In the crater it walks around, until an eruption is near. */
function bossInCrater(creature, seconds, time) {
  walkAround(creature, seconds);
  const eruption = volcano.userData;
  if (eruption.eruptionLeft <= 0 && eruption.nextEruption - time < BOSS_LEAVES) {
    creature.boss.state = 'rising';
    creature.boss.angle = Math.atan2(creature.z - VOLCANO.z, creature.x - VOLCANO.x);
  }
}

/** Flying toward a point at a speed along the ground and up or down. Returns true when it is
    there. */
function flyToward(creature, seconds, x, y, z) {
  const dx = x - creature.x;
  const dz = z - creature.z;
  const distance = Math.hypot(dx, dz);
  const step = Math.min(distance, BOSS_CIRCLE.speed * seconds);
  if (distance > 0.01) {
    creature.x += (dx / distance) * step;
    creature.z += (dz / distance) * step;
    turnToward(creature, Math.atan2(dx, dz), seconds * 2);
  }
  creature.y = approach(creature.y, y, 12 * seconds);
  return distance < 3 && Math.abs(creature.y - y) < 2;
}

/** It circles around the top of the volcano, leaning into the curve. After the eruption and a
    while longer, it flies down into the crater. */
function bossCircles(creature, seconds, time) {
  const boss = creature.boss;
  // Its way goes along the circle: the heading is across the line to the middle. After an attack it
  // first turns back to it
  const ahead = { x: creature.x - Math.sin(boss.angle), z: creature.z + Math.cos(boss.angle) };
  turnToTarget(creature, ahead, seconds, BOSS_TURN);
  if (looksAt(creature, ahead, 0.8)) {
    boss.angle += (BOSS_CIRCLE.speed / BOSS_CIRCLE.radius) * seconds;
    creature.tilt = approach(creature.tilt, 0.25, seconds * 0.6);
  }
  creature.x = VOLCANO.x + Math.cos(boss.angle) * BOSS_CIRCLE.radius;
  creature.z = VOLCANO.z + Math.sin(boss.angle) * BOSS_CIRCLE.radius;
  const eruption = volcano.userData;
  if (eruption.eruptionLeft > 0) {
    boss.sawEruption = true;
  } else if (boss.sawEruption) {
    boss.sawEruption = false;
    boss.landAt = time + BOSS_STAYS_OUT;
  }
  if (time > boss.landAt) {
    const angle = bossRandom() * Math.PI * 2;
    const distance = bossRandom() * 35;
    boss.landX = VOLCANO.x + Math.cos(angle) * distance;
    boss.landZ = VOLCANO.z + Math.sin(angle) * distance;
    boss.state = 'landing';
  }
}

/** For every update of the Bossdrache: in the crater, rising, circling or landing, and always
    ready to shoot. */
function moveBoss(creature, seconds, time) {
  if (creature.boss === undefined) {
    creature.boss = { state: 'crater', angle: 0, nextShot: 0, usesLava: true, aimLeft: 0,
      aim: null, sawEruption: false, landAt: Infinity, landX: 0, landZ: 0 };
    Object.assign(creature, { flying: 0, tilt: 0, biting: 0 });
  }
  const boss = creature.boss;
  creature.flying = approach(creature.flying, boss.state === 'crater' ? 0 : 1, seconds * 0.8);
  creature.biting = Math.max(0, creature.biting - seconds / BOSS_ROAR);
  if (boss.state === 'circling') {
    creature.y = BOSS_CIRCLE.height + 8 * Math.sin(time * 0.4);
  }
  const canAttack = boss.state === 'crater' || boss.state === 'circling';
  if (canAttack && bossAttacks(creature, seconds, time)) {
    creature.tilt = approach(creature.tilt, 0, seconds * 0.6);        // it stands or hovers
    return;
  }
  if (boss.state === 'crater') {
    creature.tilt = 0;
    bossInCrater(creature, seconds, time);
  } else if (boss.state === 'rising') {
    const x = VOLCANO.x + Math.cos(boss.angle) * BOSS_CIRCLE.radius;
    const z = VOLCANO.z + Math.sin(boss.angle) * BOSS_CIRCLE.radius;
    creature.speed = creature.kind.speed;
    if (flyToward(creature, seconds, x, BOSS_CIRCLE.height, z)) {
      boss.state = 'circling';
      boss.landAt = Infinity;
    }
  } else if (boss.state === 'circling') {
    bossCircles(creature, seconds, time);
  } else {
    creature.tilt = 0;
    const ground = groundHeight(boss.landX, boss.landZ);
    if (flyToward(creature, seconds, boss.landX, ground, boss.landZ)) {
      creature.y = ground;
      boss.state = 'crater';
      creature.timer = 0;               // a new goal in the crater
    }
  }
}

WAYS.boss = moveBoss;
RETURNS.boss = (creature) => {
  returnHome(creature);
  Object.assign(creature.boss, { state: 'crater', aimLeft: 0 });
  creature.flying = 0;
};
