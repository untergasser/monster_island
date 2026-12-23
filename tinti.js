/*
 * Tinti, the squid. When the player swims in the sea or sits in a boat there, it comes swimming to
 * her, looks at her and squirts ink into her face: then the screen is black for three seconds. When
 * she can see again, Tinti has fled far away. That costs no heart, and it leaves her alone for a
 * while. Its body is built in sea.js.
 */
'use strict';

const TINTI_NOTICE = 70;          // meters: so far it sees her in the water
const TINTI_AREA = 170;           // meters from its home: farther away it does not follow her
const TINTI_COMES = 6.5;          // meters per second when it comes: faster than she swims
const TINTI_FLEES = 17;           // and when it flees
const TINTI_SQUIRTS = 2.6;        // meters from her: from here it squirts its ink
const TINTI_FLIGHT = 5;           // seconds it flees
const TINTI_PAUSE = [50, 90];     // seconds until it comes again
const INK_TIME = 3;               // seconds the screen stays black

const tintiRandom = createRandom(6464);

/** Is she where Tinti can come to her: swimming or in a boat, in the sea? */
function isPlayerInSea() {
  const isAfloat = player.isSwimming || player.boat !== null;
  return isPlayerThere() && isAfloat && waterLevel(player.x, player.z) === 0;
}

/** One step through the water, only where it is deep enough. Returns false if it was not. */
function swimStep(creature, seconds, speed) {
  creature.speed = lerp(creature.speed, speed, Math.min(1, seconds * 5));
  const x = creature.x + Math.sin(creature.heading) * creature.speed * seconds;
  const z = creature.z + Math.cos(creature.heading) * creature.speed * seconds;
  creature.y = creature.kind.depth;
  if (waterDepth(x, z) < 0.7) {
    return false;
  }
  Object.assign(creature, { x, z });
  creature.stride += creature.speed * seconds;
  return true;
}

/** Ink flies from its mouth into her face, and the screen gets black. */
function squirtInk(creature, time) {
  const [x, y, z] = pointOf(creature, 0, 0.15, 1);
  for (let part = 0; part <= 1; part += 0.2) {
    addSparks('ink', lerp(x, player.x, part), lerp(y, player.y + 1.4, part),
      lerp(z, player.z, part), 5, 0.8);
  }
  player.inkedUntil = time + INK_TIME;
  player.bumped = 0;                              // it startles her
}

/** The direction in which it can flee farthest from her through the sea. */
function bestEscape(creature) {
  const away = Math.atan2(creature.x - player.x, creature.z - player.z);
  let best = away;
  let farthest = 0;
  for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2]) {
    let free = 0;
    while (free < 90 && inSea(creature.x + Math.sin(away + turn) * free,
      creature.z + Math.cos(away + turn) * free)) {
      free += 6;
    }
    if (free > farthest + 6) {
      farthest = free;
      best = away + turn;
    }
  }
  return best;
}

/** For every update of a Tinti: it comes to her, squirts, flees, or swims around. */
WAYS.tinti = (creature, seconds, time) => {
  creature.tinti ??= { fleesUntil: 0, escape: 0, comesAgain: 0 };
  const { tinti } = creature;
  if (time < tinti.fleesUntil) {
    turnToward(creature, tinti.escape, seconds * 6);
    if (!swimStep(creature, seconds, TINTI_FLEES)) {
      tinti.escape = bestEscape(creature);
    }
    return;
  }
  const distance = Math.hypot(player.x - creature.x, player.z - creature.z);
  const wantsInk = isPlayerInSea() && creature.isSeen && time >= tinti.comesAgain;
  const target = wantsInk && distance < TINTI_NOTICE ? player : null;
  const area = { x: creature.homeX, z: creature.homeZ, reach: TINTI_AREA };
  if (!staysOnHunt(creature, target, seconds, time, area)) {
    walkAround(creature, seconds);
    return;
  }
  const isFacing = turnToTarget(creature, player, seconds, 4);
  if (distance > TINTI_SQUIRTS) {
    swimStep(creature, seconds, TINTI_COMES);
    return;
  }
  creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
  if (isFacing) {
    squirtInk(creature, time);
    creature.huntTime = 0;
    Object.assign(tinti, { fleesUntil: time + TINTI_FLIGHT, escape: bestEscape(creature),
      comesAgain: time + lerp(...TINTI_PAUSE, tintiRandom()) });
  }
};

RETURNS.tinti = (creature) => {
  returnHome(creature);
  creature.tinti = undefined;
};
