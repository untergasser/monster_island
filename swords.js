/*
 * The swords. There are only a few, floating at places that one finds: near the start, at the
 * Großer See and the lagoon, in the desert, at the foot of the volcano and on the high plateau.
 * The map shows them all. She takes one by walking into it. One more is in a glass case at the end
 * of the crystal cave: when she stands before it, the case opens. Where a sword was taken there is
 * a new one after some minutes. In the hard game there is none near the start.
 */
'use strict';

const SWORD_BACK = 120;           // seconds until there is a new sword at a place
const SWORD_REACH = 1.4;          // meters: so near she takes a sword
const CASE_REACH = 1.9;           // the glass case is wider

/** Near these places floats a sword, [x, z]. The first one is not there in the hard game. KINDS
    in creatures.js counts one sword for each place. */
const SWORD_PLACES = [
  [START.x - 7, START.z - 24],                           // the meadow at the start
  [LAKES[1].x - 30, LAKES[1].z + 215],                   // the south shore of the Großer See
  [LAGOON.x - 125, LAGOON.z - 10],                       // the lagoon
  [DESERT.x + 300, DESERT.z + 170],                      // the desert, on the side of the start
  [VOLCANO.x + 330, VOLCANO.z + 480],                    // the foot of the volcano
  [HIGHLAND.x - 40, HIGHLAND.z + 40],                    // the high plateau
];

/** The nearest place to x, z that is flat and has nothing in the way: { x, z }, or null. */
function freePlaceNear(x, z) {
  for (let away = 0; away < 60; away += 1.5) {
    for (let k = 0; k < 16; k += 1) {
      const angle = (k / 16) * Math.PI * 2;
      const spot = { x: x + Math.sin(angle) * away, z: z + Math.cos(angle) * away };
      spot.y = groundHeight(spot.x, spot.z);
      const { x: freeX, z: freeZ } = spot;
      if (onOpenLand(freeX, freeZ, 0.15) && !pushOutOfObstacles(spot, 1.5).isHit) {
        return { x: freeX, z: freeZ };
      }
    }
  }
  return null;
}

/** Puts the sword with this number at its place. false if there is no free place there. */
function placeSword(creature, number) {
  const [x, z] = SWORD_PLACES[number];
  const place = freePlaceNear(x, z);
  if (place === null) {
    return false;
  }
  Object.assign(creature, { x: place.x, z: place.z, homeX: place.x, homeZ: place.z,
    isAtStart: number === 0 });
  return true;
}

/** A sword floats above the ground and turns, so that one sees it from far. */
WAYS.item = (creature, seconds, time) => {
  creature.y = groundHeight(creature.x, creature.z) + 1.4 + 0.15 * Math.sin(time * 2
    + creature.seed);
  creature.heading += seconds * 1.2;
};

/** The glass case is closed again when there is a new sword in it. */
WAYS.case = (creature) => {
  creature.figure.getObjectByName('glass').visible = !creature.isTaken;
};

/** She takes a sword if she is near it and has none. After a while there is a new one. */
function takeSword(creature, time) {
  if (creature.isTaken && time >= creature.swordBack) {
    creature.isTaken = false;
  }
  const isCased = creature.kind.way === 'case';
  const isLeftOut = creature.isAtStart === true && game.difficulty === 'hard';
  const distance = Math.hypot(creature.x - player.x, creature.z - player.z);
  const isNear = distance < (isCased ? CASE_REACH : SWORD_REACH)
    && Math.abs(creature.y - player.y) < 3;
  if (isNear && !creature.isTaken && !isLeftOut && !player.hasSword && isPlayerThere()) {
    player.hasSword = true;
    playFanfare();                                                            // see sounds.js
    Object.assign(creature, { isTaken: true, swordBack: time + SWORD_BACK });
    tellWhatToPress('Ein Schwert! E oder Klick: zuschlagen',
      'Ein Schwert! Grauer Knopf: zuschlagen',
      `Ein Schwert! ${gamepad.strikeButton}: zuschlagen`);
  }
  creature.isHidden = isLeftOut || (creature.isTaken === true && !isCased);
}

/** For every picture: all swords on the island. */
function takeSwords(time) {
  for (const creature of creatures) {
    if (creature.kind.way === 'item' || creature.kind.way === 'case') {
      takeSword(creature, time);
    }
  }
}
