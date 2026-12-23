/*
 * The Bossdrache lives in the crater of the volcano. Shortly before an eruption it flies out
 * with its purple wings and circles around the top of the volcano, and some time after the
 * eruption it lands in the crater again. It shoots lava (shots.js) and lightning (lightning.js)
 * at the player, from the air and in the crater. Lava costs a heart at once, two of its bolts
 * within half a minute as well (HIT_RULES in player.js). Its body is built in reptiles.js.
 */
'use strict';

const BOSS_CIRCLE = { radius: VOLCANO.craterRadius + 55, height: VOLCANO.rim + 60, speed: 13 };
const BOSS_LEAVES = 15;           // seconds before an eruption it flies out of the crater
const BOSS_STAYS_OUT = 30;        // seconds after the eruption it circles on
const BOSS_RANGE = 130;           // meters: so far it shoots from the air ...
const CRATER_RANGE = 55;          // ... and so far in the crater
const BOSS_PAUSE = 3.5;           // seconds between two shots
const BOSS_AIM = 0.6;             // seconds of aiming before its bolt strikes
const BOSS_BOLT_HIT = 1.6;        // meters: its bolt hits who is so near to where it strikes

const bossRandom = createRandom(8181);

/** Where its mouth is: in front of its head, see buildBossDragon(). */
const mouthOf = (creature) => pointOf(creature, 0, 3.8, 4.5);

/** It shoots lava and lightning in turn at the player, if she is near and to be seen, or
    first at a guinea pig that follows her. */
function bossAttacks(creature, seconds, time) {
  const boss = creature.boss;
  if (boss.aimLeft > 0) {
    boss.aimLeft -= seconds;
    if (boss.aimLeft <= 0) {
      addBolt(mouthOf(creature), boss.aim, 'big');
      const [x, y, z] = boss.aim;
      hitAround({ x, y, z }, BOSS_BOLT_HIT, time, 'dragonBolt');
    }
    return;
  }
  const range = boss.state === 'crater' ? CRATER_RANGE : BOSS_RANGE;
  const target = playerOrPet(creature, range);
  if (time < boss.nextShot || target === null || !creature.isSeen) {
    return;
  }
  const middle = middleOf(target);
  if (boss.usesLava) {
    const [x, y, z] = mouthOf(creature);
    throwShot('lava', { x, y, z }, middle, creature, {}, false);
  } else {
    boss.aimLeft = BOSS_AIM;
    boss.aim = [middle.x, middle.y, middle.z];
  }
  boss.usesLava = !boss.usesLava;
  boss.nextShot = time + BOSS_PAUSE;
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
  boss.angle += (BOSS_CIRCLE.speed / BOSS_CIRCLE.radius) * seconds;
  creature.x = VOLCANO.x + Math.cos(boss.angle) * BOSS_CIRCLE.radius;
  creature.z = VOLCANO.z + Math.sin(boss.angle) * BOSS_CIRCLE.radius;
  creature.y = BOSS_CIRCLE.height + 8 * Math.sin(time * 0.4);
  // Its way goes along the circle: the heading is across the line to the middle
  creature.heading = Math.atan2(-Math.sin(boss.angle), Math.cos(boss.angle));
  creature.tilt = 0.25;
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
    creature.flying = 0;
  }
  const boss = creature.boss;
  creature.flying = approach(creature.flying, boss.state === 'crater' ? 0 : 1, seconds * 0.8);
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
  bossAttacks(creature, seconds, time);
}

WAYS.boss = moveBoss;
RETURNS.boss = (creature) => {
  returnHome(creature);
  Object.assign(creature.boss, { state: 'crater', aimLeft: 0 });
  creature.flying = 0;
};

/** The Bossdrache of the field shows its lava and its bolt, harmless, in turn every few
    seconds when it stands at the end of its way. */
function showBossShots(creature, time) {
  creature.lastShot = creature.lastShot ?? -Infinity;
  if (creature.speed > 0.3 || time - creature.lastShot < 6) {
    return;
  }
  const goal = pointOf(creature, 0, 0, 14);
  goal[1] = groundHeight(goal[0], goal[2]);
  const mouth = mouthOf(creature);
  if (creature.showsLava) {
    throwShot('lava', { x: mouth[0], y: mouth[1], z: mouth[2] },
      { x: goal[0], y: goal[1], z: goal[2] }, creature, {}, true);
  } else {
    addBolt(mouth, goal, 'big');
  }
  creature.showsLava = !creature.showsLava;
  creature.lastShot = time;
}
