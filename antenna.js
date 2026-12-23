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

/** Both hands throw a claw toward her. Every claw can hit on its own. isHarmless: on the
    field, they hit nobody. */
function throwClaws(creature, to, isHarmless) {
  for (const side of [-1, 1]) {
    const [x, y, z] = pointOf(creature, side * 0.6, 1.5, 0.2);
    throwShot('claw', { x, y, z }, to, creature, {}, isHarmless);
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
    turnToward(creature, Math.atan2(target.x - creature.x, target.z - creature.z), 10);
    throwClaws(creature, middleOf(target), false);
    creature.nextThrow = time + CLAW_PAUSE;
    return;
  }
  walkAround(creature, seconds);
}

WAYS.antenna = moveAntennaMonster;

/** The Antennenmonster of the field throws harmless claws at the end of its way. */
function showClaws(creature, time) {
  creature.nextThrow = creature.nextThrow ?? 0;
  if (time > creature.nextThrow - CLAW_PAUSE + CLAWS_GROW) {
    creature.hasClaws = true;
  }
  if (creature.speed < 0.3 && time >= creature.nextThrow) {
    const goal = pointOf(creature, 0, 0, 8);
    throwClaws(creature, { x: goal[0], y: groundHeight(goal[0], goal[2]), z: goal[2] }, true);
    creature.nextThrow = time + CLAW_PAUSE;
  }
}
