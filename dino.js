/*
 * The Dunkeldinos live in the caves. By day they walk to and fro in the tunnels; at night they
 * come out and hunt near their cave, and at dawn they go back in. Whoever comes near, the player
 * or another monster, is whipped away: the rolled-up tail unrolls with force, and the victim
 * flies through the air until it crashes into something. For the player that costs a heart (see
 * flyAfterWhip() in player.js). Their bodies are built in reptiles.js.
 */
'use strict';

const DINO_CHASE = 18;            // meters: it hunts who comes so near
const DINO_RUN = 5;               // meters per second when it hunts
const WHIP_REACH = 2.6;           // meters: so near it goes to its victim to whip it
const TAIL_REACH = 4;             // meters: so far its tail reaches, if it cannot get nearer
const WHIP_PAUSE = 3;             // seconds between two whips
const WHIRL_TIME = 1;             // seconds to whirl around after it has looked at its victim
const WHIP_SPEED = 11;            // meters per second: so fast its victim flies away
const DINO_ROAM = 110;            // meters around its cave where it hunts at night

const dinoRandom = createRandom(9292);

/** Is it night, so that the Dunkeldinos come out? */
const isDinoNight = () => weather.userData.daylight < 0.25;

const WHIP_TIME = 0.8;             // seconds: the tail unrolls and rolls up again

/** How far the tail is unrolled while it whips (whipping goes from 1 to 0): out in a flash,
    straight for a moment, then slowly rolled up again. 0 rolled up, 1 straight. */
function uncurlOf(whipping) {
  const part = 1 - whipping;
  return smoothstep(0, 0.18, part) * (1 - smoothstep(0.45, 1, part));
}

/** Every Dunkeldino begins in a cave, at some place along its tunnel. */
function startInCave(creature, number) {
  const cave = WILD_CAVES[number % WILD_CAVES.length];
  creature.dino = { state: 'cave', cave, along: 15 + dinoRandom() * (cave.lengths.at(-1) - 25),
    direction: dinoRandom() < 0.5 ? -1 : 1, nextWhip: 0, reach: WHIP_REACH, goalX: 0, goalZ: 0,
    timer: 0, facedAt: -Infinity };
  creature.cave = cave;
  creature.whipping = 0;
  followTunnel(creature, 0, 0);
}

/** Moves it along the middle line of its tunnel, so far forward (negative: back, and out to the
    flat place in front of the entrance). */
function followTunnel(creature, step, seconds) {
  const dino = creature.dino;
  const { along } = dino;
  const { x, y, z } = creature;
  const total = dino.cave.lengths.at(-1);
  dino.along = clamp(dino.along + step, -DOOR_WAY, total - 4);
  const spot = caveSpot(dino.cave, dino.along);
  creature.x = spot.x;
  creature.z = spot.z;
  creature.y = spot.floor;
  if (step !== 0 && walksIntoPlayer(creature, x, z)) {
    dino.along = along;
    Object.assign(creature, { x, y, z, speed: 0 });
    return;
  }
  const sign = step < 0 ? -1 : 1;
  turnToward(creature, Math.atan2(spot.alongX * sign, spot.alongZ * sign), seconds * 6 + 0.001);
  creature.speed = Math.abs(step) / Math.max(seconds, 0.001);
  creature.stride += Math.abs(step);
}

/** First it looks at its victim. Then it whirls around, so that its tail is toward the victim, and
    whips it away: the tail unrolls (see uncurlOf()). */
function whipAway(creature, target, seconds, time) {
  const { dino } = creature;
  const dx = target.x - creature.x;
  const dz = target.z - creature.z;
  creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 8));
  if (creature.whipping > 0) {
    return;                                       // its tail is still unrolled
  }
  if (time < dino.nextWhip || time - dino.facedAt > WHIRL_TIME) {
    if (turnToTarget(creature, target, seconds, 6)) {
      dino.facedAt = time;
    }
    return;
  }
  turnToward(creature, Math.atan2(-dx, -dz), seconds * 10);
  if (!looksAt(creature, { x: creature.x - dx, z: creature.z - dz }, 0.6)) {
    return;
  }
  creature.whipping = 1;
  // The victim flies the way the tail unrolls: backward from the Dunkeldino
  const speedX = -Math.sin(creature.heading) * WHIP_SPEED;
  const speedZ = -Math.cos(creature.heading) * WHIP_SPEED;
  if (target === player) {
    flingPlayer(speedX, speedZ);
    // From the blow on she looks at the Dunkeldino, the camera behind her: she flies back first
    player.flung.face = { x: creature.x, z: creature.z };
    player.heading = Math.atan2(creature.x - player.x, creature.z - player.z);
    player.wayAngle = null;
    swingBehind();
  } else {
    flingCreature(target, speedX, speedZ);
    if (target.pet !== true) {
      hurtCreature(target, time);                 // a guinea pig is hit when it lands
    }
  }
  dino.nextWhip = time + WHIP_PAUSE;
  dino.facedAt = -Infinity;
  dino.reach = WHIP_REACH;
  creature.huntTime = 0;
}

/** In its cave: to and fro, or after the player if she is in the same cave; at night out. */
function walkInCave(creature, seconds, time) {
  const dino = creature.dino;
  const total = dino.cave.lengths.at(-1);
  const inCave = isPlayerThere() ? player.cave : null;
  if (inCave !== null && inCave.cave === dino.cave) {
    // She is in its cave: it runs along the tunnel toward her
    const herAlong = dino.cave.lengths[inCave.segment] + inCave.part
      * (dino.cave.lengths[inCave.segment + 1] - dino.cave.lengths[inCave.segment]);
    const toHer = herAlong - dino.along;
    const target = Math.abs(toHer) < DINO_CHASE ? player : null;
    if (staysOnHunt(creature, target, seconds, time, { x: player.x, z: player.z, reach: 1 })) {
      // A guinea pig that follows her is whipped first (guinea.js)
      const pet = nearestPet(WHIP_REACH, creature.x, creature.z, dino.cave);
      if (pet !== null) {
        whipAway(creature, pet, seconds, time);
      } else if (Math.hypot(player.x - creature.x, player.z - creature.z) < WHIP_REACH) {
        whipAway(creature, player, seconds, time);
      } else {
        followTunnel(creature, Math.sign(toHer) * DINO_RUN * seconds, seconds);
      }
      return;
    }
  }
  if (isDinoNight()) {
    dino.state = 'leaving';
    return;
  }
  if (dino.along > total - 6) {
    dino.direction = -1;
  } else if (dino.along < 10) {
    dino.direction = 1;
  }
  followTunnel(creature, dino.direction * creature.kind.speed * 0.5 * seconds, seconds);
}

/** At night it walks out of its cave, to the flat place in front of the entrance. */
function leaveCave(creature, seconds) {
  const dino = creature.dino;
  followTunnel(creature, -creature.kind.speed * seconds, seconds);
  if (dino.along <= -DOOR_WAY) {
    creature.cave = null;
    dino.state = 'outside';
    dino.timer = 0;
  }
}

/** At night outside: it hunts who comes near, else it roams around its cave. At dawn back. */
function huntOutside(creature, seconds, time) {
  const dino = creature.dino;
  const door = doorOf(dino.cave);
  if (!isDinoNight()) {
    dino.state = 'returning';
    return;
  }
  const victim = creature.isSeen ? findEnemy(creature, DINO_CHASE) : null;
  const area = { x: door.x, z: door.z, reach: DINO_ROAM * 1.15 };
  if (staysOnHunt(creature, victim, seconds, time, area)) {
    const dx = victim.x - creature.x;
    const dz = victim.z - creature.z;
    if (Math.hypot(dx, dz) < dino.reach) {
      whipAway(creature, victim, seconds, time);
      return;
    }
    turnToward(creature, Math.atan2(dx, dz), seconds * 6);
    if (!stepAhead(creature, seconds, DINO_RUN, nearCaves)) {
      dino.reach = TAIL_REACH;            // it cannot get nearer, so it whips from here
    }
    return;
  }
  dino.timer -= seconds;
  const toX = dino.goalX - creature.x;
  const toZ = dino.goalZ - creature.z;
  if (dino.timer <= 0 || Math.hypot(toX, toZ) < 2) {
    const angle = dinoRandom() * Math.PI * 2;
    const distance = dinoRandom() * DINO_ROAM;
    const x = door.x + Math.cos(angle) * distance;
    const z = door.z + Math.sin(angle) * distance;
    if (nearCaves(x, z)) {
      dino.goalX = x;
      dino.goalZ = z;
    }
    dino.timer = 6 + dinoRandom() * 6;
    return;
  }
  turnToward(creature, Math.atan2(toX, toZ), seconds * 3);
  if (!stepAhead(creature, seconds, creature.kind.speed, nearCaves)) {
    dino.timer = 0;
  }
}

/** At dawn it walks back to its cave and in. */
function returnToCave(creature, seconds) {
  const dino = creature.dino;
  const door = doorOf(dino.cave);
  const dx = door.x - creature.x;
  const dz = door.z - creature.z;
  if (Math.hypot(dx, dz) < 1) {
    dino.along = -DOOR_WAY;
    dino.direction = 1;
    creature.cave = dino.cave;
    dino.state = 'cave';
    return;
  }
  turnToward(creature, Math.atan2(dx, dz), seconds * 4);
  stepAhead(creature, seconds, creature.kind.speed, () => true);
}

/** For every update of a Dunkeldino: in the cave, going out, hunting at night or going home. */
function moveDino(creature, seconds, time) {
  creature.whipping = Math.max(0, creature.whipping - seconds / WHIP_TIME);
  creature.uncurl = uncurlOf(creature.whipping);
  const { state } = creature.dino;
  if (state === 'cave') {
    walkInCave(creature, seconds, time);
  } else if (state === 'leaving') {
    leaveCave(creature, seconds);
  } else if (state === 'outside') {
    huntOutside(creature, seconds, time);
  } else {
    returnToCave(creature, seconds);
  }
}

WAYS.dino = moveDino;
RETURNS.dino = (creature) => {
  creature.cave = creature.dino.cave;
  Object.assign(creature.dino, { state: 'cave', along: 15, direction: 1 });
  creature.whipping = 0;
  followTunnel(creature, 0, 0);
};
