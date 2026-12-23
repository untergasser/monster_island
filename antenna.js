/*
 * The Antennenmonster live in the forests. When the player comes near, they throw their yellow
 * claws at her, from both hands, at most every seven seconds; then the claws grow again. Five hits
 * cost a heart, and they are never forgotten (HIT_RULES in player.js). Their bodies are built in
 * monsters.js.
 */
'use strict';

const CLAW_RANGE = 18;            // meters: so far it throws
const CLAW_PAUSE = 7;             // seconds between two throws
const CLAWS_GROW = 2;             // seconds until its claws have grown again
const CLAW_TURN = 4;              // radians per second: so fast it turns toward her

/** Both hands throw a claw toward her. Every claw can hit on its own. */
function throwClaws(creature, to) {
  for (const side of [-1, 1]) {
    const [x, y, z] = pointOf(creature, side * 0.6, 1.5, 0.2);
    throwShot('claw', { x, y, z }, to, creature, {});
  }
  creature.hasClaws = false;
  creature.throwing = 1;
}

/** For every update of an Antennenmonster: it walks around, and throws its claws at her, or
    first at a guinea pig that follows her. */
function moveAntennaMonster(creature, seconds, time) {
  creature.throwing = Math.max(0, (creature.throwing ?? 0) - seconds / 0.4);
  creature.nextThrow = creature.nextThrow ?? 0;
  if (time > creature.nextThrow - CLAW_PAUSE + CLAWS_GROW) {
    creature.hasClaws = true;
  }
  const target = playerOrPet(creature, CLAW_RANGE);
  if (creature.isSeen && target !== null && time >= creature.nextThrow) {
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 8));
    if (turnToTarget(creature, target, seconds, CLAW_TURN)) {
      throwClaws(creature, middleOf(target));
      creature.nextThrow = time + CLAW_PAUSE;
    }
    return;
  }
  walkAround(creature, seconds);
}

WAYS.antenna = moveAntennaMonster;
