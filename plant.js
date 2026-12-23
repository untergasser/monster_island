/*
 * The carnivorous plants are three times as large as a man and stand near the trees of the
 * jungle. Who comes near is snapped up: the plant holds the player in its jaws. With a sword
 * she can free herself (space or the jump button); without one, after ten seconds she loses a
 * heart and is spat out. A guinea pig that follows her is snapped up first, and it is lost
 * after ten seconds (guinea.js). Swords float at some places of the island and are picked up by
 * walking into them. The bodies of the plants are built in monsters.js.
 */
'use strict';

const PLANT_SIZE = 3;             // times as large as built in monsters.js, see KINDS
const PLANT_REACH = 3.5;          // meters: so near it snaps
const HELD_TIME = 10;             // seconds in the jaws, then it costs a heart
const PLANT_PAUSE = 8;            // seconds after letting go, before it snaps again
const SWORD_BACK = 180;           // seconds until a picked up sword floats there again

const plantRandom = createRandom(5353);

/** Places near the trees of the jungle, one for every plant, far apart from each other. */
function findPlantPlaces(count) {
  const trees = nature.userData.places.jungleTree.filter((tree) => jungleShare(tree.x, tree.z)
    > 0.5);
  const places = [];
  for (let tries = 0; tries < 4000 && places.length < count; tries += 1) {
    const tree = trees[Math.floor(plantRandom() * trees.length)];
    const angle = plantRandom() * Math.PI * 2;
    const out = 4 + plantRandom() * 2;
    const x = tree.x + Math.cos(angle) * out;
    const z = tree.z + Math.sin(angle) * out;
    if (onLand(x, z) && places.every((other) => Math.hypot(other.x - x, other.z - z) > 60)) {
      places.push({ x, z });
    }
  }
  return places;
}

let plantPlaces = null;

/** Every plant stands near a tree of the jungle. */
function plantNearTree(creature, number) {
  if (plantPlaces === null) {
    plantPlaces = findPlantPlaces(creature.kind.count);
  }
  const place = plantPlaces[number % plantPlaces.length];
  Object.assign(creature, { x: place.x, z: place.z, y: groundHeight(place.x, place.z) });
  creature.plantPause = 0;
}

/** Where its mouth is: in the head on top of the bent stem, see buildPlant(). */
const plantMouth = (creature) => pointOf(creature, 0, 2.05 * PLANT_SIZE, 0.3 * PLANT_SIZE);

/** A guinea pig in its jaws: after ten seconds it is lost, and the plant waits a while. */
function holdPet(plant, time) {
  const pet = plant.heldPet;
  if (pet.heldBy !== plant) {
    plant.heldPet = null;                        // carried away by a Flugsaurier
    return;
  }
  if (time - pet.heldAt >= HELD_TIME) {
    pet.heldBy = null;
    plant.heldPet = null;
    plant.plantPause = time + PLANT_PAUSE;
    hitTarget(pet, time, 'plant');
  }
}

/** For every update of a plant: it turns toward her and snaps when she comes near, or first a
    guinea pig that follows her. */
function movePlant(creature, seconds, time) {
  const dx = player.x - creature.x;
  const dz = player.z - creature.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 20 && player.caught !== creature) {
    turnToward(creature, Math.atan2(dx, dz), seconds * 1.5);
  }
  creature.heldPet = creature.heldPet ?? null;
  if (creature.heldPet !== null) {
    holdPet(creature, time);
  }
  creature.holding = player.caught === creature || creature.heldPet !== null;
  const canSnap = isPlayerThere() && time >= creature.plantPause && !creature.holding;
  const pet = canSnap ? nearestPet(PLANT_REACH, creature.x, creature.z) : null;
  if (pet !== null && Math.abs(pet.y - creature.y) < 2) {
    Object.assign(pet, { heldBy: creature, heldAt: time });
    creature.heldPet = pet;
    return;
  }
  const isFree = player.caught === null && player.flung === null && player.riding === null;
  if (isFree && canSnap && distance < PLANT_REACH && Math.abs(player.y - creature.y) < 2) {
    player.caught = creature;
    player.caughtAt = time;
  }
}

WAYS.plant = movePlant;
RETURNS.plant = (creature) => {
  creature.y = groundHeight(creature.x, creature.z);
  creature.plantPause = 0;
};

/** She is in its jaws: with a sword she frees herself, else after ten seconds it costs a heart.
    Either way she is thrown out. */
function holdInPlant(command, time) {
  const plant = player.caught;
  const [x, y, z] = plantMouth(plant);
  Object.assign(player, { x, y: y - 0.9, z, speed: 0, fallSpeed: 0, isOnGround: true,
    heading: plant.heading + Math.PI });
  const freesHerself = (command.wantsJump || command.wantsStrike) && player.hasSword;
  const isTooLong = time - player.caughtAt >= HELD_TIME;
  if (!freesHerself && !isTooLong) {
    return;
  }
  player.caught = null;
  if (isTooLong) {
    hitPlayer(time, 'plant');
    if (player.sleep !== null) {
      return;                                   // that was her last heart
    }
  } else {
    hurtCreature(plant, time, true);
  }
  plant.plantPause = time + PLANT_PAUSE;
  const outX = Math.sin(plant.heading) * 7;
  const outZ = Math.cos(plant.heading) * 7;
  flingPlayer(outX, outZ, false);
}

/** She picks up a floating sword when she walks into it. It floats there again after a
    while. */
function pickUpSword(creature, time) {
  if (creature.isHidden && time >= creature.swordBack) {
    creature.isHidden = false;
  }
  const isNear = Math.hypot(creature.x - player.x, creature.z - player.z) < 1.3
    && Math.abs(creature.y - player.y - 1) < 1.5;
  if (!creature.isHidden && isNear && !player.hasSword && player.plane === null) {
    player.hasSword = true;
    creature.isHidden = true;
    creature.swordBack = time + SWORD_BACK;
  }
}

/** For every picture: the swords on the island, and the one in its pen on the field. */
function pickUpSwords(time) {
  for (const list of [creatures, showcase.creatures]) {
    for (const creature of list) {
      if (creature.kind.way === 'item') {
        pickUpSword(creature, time);
      }
    }
  }
}
