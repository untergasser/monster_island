/*
 * Riding. With space (or the jump button) she jumps onto a horse or onto a tame T-Rex beside her,
 * and down again. The horses are peaceful and always let her. The keys or the stick steer the
 * animal, with the shift key it runs. The horse is the fastest one on the island. It stays where
 * she gets off. The T-Rex bites the monsters that it meets, see trex.js.
 */
'use strict';

/** The animals that one can ride, by their way (see KINDS). speeds in meters per second: walking
    and running. turn: how fast it turns. seat: how high her feet would be above its feet if she
    stood there, and how far behind its middle she sits. reach: so near she can jump onto it.
    beside: so far beside its middle she gets down. camera: at least so far away is the camera. */
const MOUNTS = {
  trex: { speeds: [6, 10], turn: 4, seat: [1.74, 0.15], reach: 3.5, beside: 2.5, camera: 11 },
  horse: { speeds: [5.5, 13], turn: 3.4, seat: [0.92, 0.02], reach: 2.8, beside: 1.4, camera: 8.5 },
};
const HORSE_WAITS = 60;           // seconds a horse stands still after she got off
const RIDE_HINT = 4;              // meters: near the first horse she is told how to get onto it


// ----- On and off -----

/** The nearest animal that she can jump onto, or null. */
function mountNear() {
  let best = null;
  let bestDistance = Infinity;
  for (const creature of creatures) {
    const mount = MOUNTS[creature.kind.way];
    if (mount === undefined || creature.fallen !== null || creature.isHidden === true) {
      continue;
    }
    const isWilling = creature.kind.way === 'horse' || isOnHerSide(creature);
    const distance = Math.hypot(creature.x - player.x, creature.z - player.z);
    if (isWilling && distance < mount.reach && distance < bestDistance) {
      best = creature;
      bestDistance = distance;
    }
  }
  return best;
}

/** Onto the back of an animal near her, or down from it. Returns false if there is none. */
function mountOrDismount() {
  if (player.riding !== null) {
    getDown(player.riding);
    return true;
  }
  player.riding = mountNear();
  return player.riding !== null;
}

/** She gets down on the left side, or on the right one if something is in the way there. */
function getDown(animal) {
  const { beside } = MOUNTS[animal.kind.way];
  player.riding = null;
  if (animal.kind.way === 'trex') {
    animal.trex.tameUntil = Math.max(animal.trex.tameUntil, game.time + 60);
  } else {
    leaveHorse(animal);
  }
  for (const side of [beside, -beside]) {
    const x = animal.x + Math.cos(animal.heading) * side;
    const z = animal.z - Math.sin(animal.heading) * side;
    Object.assign(player, { x, z, y: groundHeight(x, z), fallSpeed: 0 });
    if (!isPushedAway(x, player.y, z)) {
      return;
    }
  }
}

/** The horse waits here for her, and from now on it lives here. */
function leaveHorse(horse) {
  Object.assign(horse, { isResting: true, timer: HORSE_WAITS });
  if (onLand(horse.x, horse.z)) {
    Object.assign(horse, { homeX: horse.x, homeZ: horse.z });
  }
}


// ----- Riding -----

/** Can the animal go from where it is to there? Not up too steep a slope, not into deep water. */
function canRideTo(animal, toX, toZ) {
  const rise = groundHeight(toX, toZ) - groundHeight(animal.x, animal.z);
  const length = Math.hypot(toX - animal.x, toZ - animal.z);
  return rise <= STEEPEST * length + 0.05 && isDry(toX, toZ, -0.8);
}

/** For every picture while she rides: her keys or the stick steer the animal, and she sits on its
    back. */
function rideOn(seconds, command, cameraAngle, time) {
  const animal = player.riding;
  const { speeds, turn, seat: [up, back] } = MOUNTS[animal.kind.way];
  const goal = wantedHeading(command, cameraAngle);
  let speed = 0;
  if (goal !== null) {
    let away = goal - animal.heading;
    away = Math.atan2(Math.sin(away), Math.cos(away));
    animal.heading += away * Math.min(1, seconds * turn);
    const strength = Math.min(1, Math.hypot(command.forward, command.right));
    speed = (command.isRunning ? speeds[1] : speeds[0]) * strength;
  }
  stepAhead(animal, seconds, speed, (x, z) => canRideTo(animal, x, z));
  if (animal.kind.way === 'trex') {
    biteWhileRidden(animal, time);                             // see trex.js
  }
  // She goes up and down with its steps
  Object.assign(player, { heading: animal.heading, x: animal.x - Math.sin(animal.heading) * back,
    z: animal.z - Math.cos(animal.heading) * back, y: animal.y + up + animal.lift, speed: 0,
    isOnGround: true, isSwimming: false, cave: null });
}

/** For every update of a horse: she rides it, or it walks around and grazes. */
WAYS.horse = (creature, seconds) => {
  if (player.riding === creature) {
    creature.rest = 0;
    return;
  }
  walkAround(creature, seconds);
  const distance = Math.hypot(creature.x - player.x, creature.z - player.z);
  const isOnFoot = player.riding === null && player.boat === null && isPlayerThere();
  if (distance < RIDE_HINT && isOnFoot && !player.knowsHorses) {
    player.knowsHorses = true;
    tellWhatToPress('Leertaste: auf das Pferd steigen', 'Roter Pfeil: auf das Pferd steigen',
      `${gamepad.jumpButton}: auf das Pferd steigen`);
  }
};
