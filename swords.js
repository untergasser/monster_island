/*
 * The swords. They float at places that one finds: near the start, in front of every cave, at the
 * lakes and the lagoon, in the desert, at the jungle, at the foot of the volcano and on the high
 * plateau. The map shows them all. She takes one by walking into it. One more is in a glass case at
 * the end of the crystal cave: when she stands before it, the case opens. Where a sword was taken
 * there is a new one after some minutes.
 */
'use strict';

const SWORD_BACK = 120;           // seconds until there is a new sword at a place
const SWORD_REACH = 1.4;          // meters: so near she takes a sword
const CASE_REACH = 1.9;           // the glass case is wider

/** Near these places floats a sword, [x, z], and one more in front of every cave. */
const SWORD_PLACES = [
  [START.x - 7, START.z - 24],                           // the meadow at the start
  [LAKES[1].x - 30, LAKES[1].z + 215],                   // the south shore of the Großer See
  [LAGOON.x - 125, LAGOON.z - 10],                       // the lagoon
  [JUNGLE.x - 300, JUNGLE.z + 330],                      // the jungle, on the side of the start
  [DESERT.x + 300, DESERT.z + 170],                      // the desert, on the side of the start
  [DESERT.x - 20, DESERT.z - 10],                        // the desert between the table mountains
  [VOLCANO.x + 330, VOLCANO.z + 480],                    // the foot of the volcano
  [LAKES[0].x - 150, LAKES[0].z + 60],                   // the Bergsee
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

/** Puts the sword with this number at its place. false if there is none for it. */
function placeSword(creature, number) {
  let [x, z] = SWORD_PLACES[number] ?? [];
  const cave = CAVES[number - SWORD_PLACES.length];
  if (cave !== undefined) {
    // In front of the entrance, on the side of the flat place
    const door = doorOf(cave);
    const [entranceX, entranceZ] = cave.points[0];
    x = door.x + (door.x - entranceX) + (door.z - entranceZ) * 0.7;
    z = door.z + (door.z - entranceZ) - (door.x - entranceX) * 0.7;
  }
  const place = x === undefined ? null : freePlaceNear(x, z);
  if (place === null) {
    return false;
  }
  Object.assign(creature, { x: place.x, z: place.z, homeX: place.x, homeZ: place.z });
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
  const distance = Math.hypot(creature.x - player.x, creature.z - player.z);
  const isNear = distance < (isCased ? CASE_REACH : SWORD_REACH)
    && Math.abs(creature.y - player.y) < 3;
  if (isNear && !creature.isTaken && !player.hasSword && isPlayerThere()) {
    player.hasSword = true;
    Object.assign(creature, { isTaken: true, swordBack: time + SWORD_BACK });
    tellWhatToPress('Ein Schwert! E oder Klick: zuschlagen',
      'Ein Schwert! Grauer Knopf: zuschlagen',
      `Ein Schwert! ${gamepad.strikeButton}: zuschlagen`);
  }
  creature.isHidden = creature.isTaken === true && !isCased;
}

/** For every picture: all swords on the island. */
function takeSwords(time) {
  for (const creature of creatures) {
    if (creature.kind.way === 'item' || creature.kind.way === 'case') {
      takeSword(creature, time);
    }
  }
}
