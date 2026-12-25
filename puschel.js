/*
 * The Puschel hop around on the meadows. They are harmless: who comes too near is bitten and
 * thrown away, but it costs no heart (see flingPlayer() in player.js), only in the hard game.
 * Their bodies are built in monsters.js.
 */
'use strict';

const PUFF_REACH = 1.5;           // meters: so near it bites
const PUFF_PAUSE = 4;             // seconds between two bites
const PUFF_THROW = 8;             // meters per second: so fast she flies away
const PUFF_TURN = 7;              // radians per second: so fast it turns toward her

/** For every update of a Puschel: it hops around, and bites who comes too near. */
function movePuff(creature, seconds, time) {
  creature.nextBite = creature.nextBite ?? 0;
  const dx = player.x - creature.x;
  const dz = player.z - creature.z;
  const distance = Math.hypot(dx, dz);
  const isNear = distance < PUFF_REACH && Math.abs(player.y - creature.y) < 1.5;
  if (isNear && time >= creature.nextBite && player.flung === null && isPlayerThere()) {
    creature.speed = 0;
    if (turnToTarget(creature, player, seconds, PUFF_TURN)) {
      const away = Math.max(0.01, distance);
      flingPlayer((dx / away) * PUFF_THROW, (dz / away) * PUFF_THROW, false);
      creature.nextBite = time + PUFF_PAUSE;
      if (game.difficulty === 'hard') {
        hitPlayer(time, 'bite');                  // there every bite costs a heart
      }
    }
    return;
  }
  walkAround(creature, seconds);
}

WAYS.hop = movePuff;
