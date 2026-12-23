/*
 * The carnivorous plants are three times as large as a man and stand near the trees of the
 * jungle. Who comes near is swallowed: the plant bends down over the player, and then she sticks
 * in its stem. With a sword she cuts herself free from inside, that takes five strokes. Without
 * one, after ten seconds she loses a heart and is spat out. A guinea pig that follows her is
 * swallowed first, and it is lost after ten seconds (guinea.js). In both cases the plant lives on:
 * it dozes for half a minute and only then snaps again. The bodies of the plants are built in
 * monsters.js.
 */
'use strict';

const PLANT_SIZE = 3;             // times as large as built in monsters.js, see KINDS
const PLANT_REACH = 3.5;          // meters: so near it snaps
const HELD_TIME = 10;             // seconds inside, then it costs a heart
const CUTS_NEEDED = 5;            // so many strokes with the sword until she is free
const PLANT_PAUSE = 30;           // seconds it dozes after somebody was inside
const MISS_PAUSE = 1.5;           // seconds until it snaps again when it has missed somebody
const PLANT_TURN = [1.5, 3.5];    // radians per second: it turns toward who is far, who is in reach
const BEND_TIME = 0.5;            // seconds in which it bends down ...
const RISE_TIME = 0.9;            // ... and stands up again
const GULP_TIME = [0.3, 1.2];     // seconds: then she is in its throat, and then in its stem
const STEM_PLACE = 0.8;           // so high in the stem she sticks, see PLANT_STEM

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


// ----- Swallowing -----

/** How far whom a plant swallows has got: 0 while its head comes down over him, 1 in its stem. */
const gulpShare = (age) => clamp((age - GULP_TIME[0]) / (GULP_TIME[1] - GULP_TIME[0]), 0, 1);

/** How thick the stem is at a height: a lump slides down from the head, where somebody is inside.
    He does not keep still, and it quivers when her sword cuts it. */
function swellOf(creature, height, time) {
  if (!creature.mouthful) {
    return 0;
  }
  const lump = lerp(1.75, STEM_PLACE, gulpShare(time - creature.swallowedAt));
  const sinceCut = time - creature.cutAt;
  const wriggles = 1 + 0.07 * Math.sin(time * 7 + height * 9)
    + 0.22 * Math.sin(sinceCut * 34 + height * 5) * Math.exp(-6 * sinceCut);
  return creature.mouthful * wriggles * smoothstep(0.55, 0.1, Math.abs(height - lump));
}

/** Where the plant has whom it swallowed, tall in meters: first its jaws draw him up from where he
    stood, then he is in its stem. */
function placeInPlant(plant, { x, y, z }, age, tall) {
  if (age < GULP_TIME[0]) {
    return [x, groundHeight(x, z) + 0.9 * smoothstep(0.08, GULP_TIME[0], age), z];
  }
  const goal = pointOf(plant, 0.19, STEM_PLACE * PLANT_SIZE - tall / 2, 0);   // see lightning.js
  const share = smoothstep(0, 1, gulpShare(age));
  return [lerp(x, goal[0], share), lerp(y, goal[1], share), lerp(z, goal[2], share)];
}

/** Nobody sees her on the way from the jaws into the stem. */
function isInThroat() {
  const age = game.time - player.caughtAt;
  return player.caught !== null && age > GULP_TIME[0] && age < GULP_TIME[1];
}

/** The plant has somebody inside. mouthful: how thick that makes its stem. */
function swallow(plant, prey, time) {
  Object.assign(plant, { swallowedAt: time, isShut: true, cuts: 0, cutAt: -100, cutOpen: 0,
    mouthful: prey === player ? 1 : 0.45 });
  if (prey !== player) {
    Object.assign(prey, { heldBy: plant, heldAt: time });
    plant.heldPet = prey;
    return;
  }
  Object.assign(player, { caught: plant, caughtAt: time, speed: 0 });
  if (player.hasSword) {
    tellWhatToPress(`E: ${CUTS_NEEDED}-mal zuschlagen, dann bist du frei`,
      `Grauer Knopf: ${CUTS_NEEDED}-mal zuschlagen, dann bist du frei`,
      `${gamepad.strikeButton}: ${CUTS_NEEDED}-mal zuschlagen, dann bist du frei`);
  } else {
    showPlaceName('Ohne Schwert musst du warten, bis sie dich ausspuckt');
  }
}

/** Nobody is inside any more: it dozes. */
function emptyPlant(plant, time) {
  Object.assign(plant, { heldPet: null, mouthful: 0, state: 'waiting', isDozing: true,
    plantPause: time + PLANT_PAUSE });
}


// ----- What it does -----

/** Can it swallow the player just now? */
function canSwallowPlayer(plant) {
  const isFree = player.caught === null && player.flung === null && player.riding === null;
  return isPlayerThere() && isFree && Math.abs(player.y - plant.y) < 2;
}

/** Whom it snaps next: a guinea pig that follows her, or the player, or null. */
function preyOfPlant(plant) {
  const pet = isPlayerThere() ? nearestPet(PLANT_REACH, plant.x, plant.z) : null;
  if (pet !== null && Math.abs(pet.y - plant.y) < 2) {
    return pet;
  }
  const isInReach = Math.hypot(player.x - plant.x, player.z - plant.z) < PLANT_REACH;
  return isInReach && canSwallowPlayer(plant) ? player : null;
}

/** What a plant does in each state. */
const PLANT_STATES = {
  /** It looks at the player when she is near, and dozes after a meal. */
  waiting(plant, seconds, time) {
    if (time < plant.plantPause) {
      return;
    }
    Object.assign(plant, { isDozing: false, isShut: false });
    const prey = preyOfPlant(plant);
    if (prey === null) {
      if (Math.hypot(player.x - plant.x, player.z - plant.z) < 20) {
        turnToTarget(plant, player, seconds, PLANT_TURN[0]);
      }
    } else if (turnToTarget(plant, prey, seconds, PLANT_TURN[1])) {
      Object.assign(plant, { state: 'bending', prey });
    }
  },

  /** It bends down over its prey. Who runs away meanwhile is not caught. */
  bending(plant, seconds, time) {
    const { prey } = plant;
    const distance = Math.hypot(prey.x - plant.x, prey.z - plant.z);
    turnToTarget(plant, prey, seconds, PLANT_TURN[1]);
    plant.bendFar = clamp((distance / PLANT_SIZE - 0.42) / (1.15 - 0.42), 0, 1);
    if (plant.bend < 1) {
      return;
    }
    const isThere = prey === player ? canSwallowPlayer(plant)
      : prey.pet === true && !prey.heldBy && !prey.isAboard;
    if (isThere && distance < PLANT_REACH + 0.5 && looksAt(plant, prey)) {
      plant.state = 'holding';
      swallow(plant, prey, time);
    } else {
      Object.assign(plant, { state: 'waiting', isShut: true, plantPause: time + MISS_PAUSE });
    }
  },

  /** It has somebody in its stem. A guinea pig is lost after some seconds, for the player see
      holdInPlant(). */
  holding(plant, seconds, time) {
    const { heldPet } = plant;
    if (heldPet !== null && heldPet.heldBy === plant && time - heldPet.heldAt >= HELD_TIME) {
      heldPet.heldBy = null;
      hitTarget(heldPet, time, 'plant');
      emptyPlant(plant, time);
    } else if (player.caught !== plant && heldPet?.heldBy !== plant) {
      emptyPlant(plant, time);                    // somebody else has freed whom it held
    }
  },
};

/** For every update of a plant: its state, and how far it is bent down and its jaws are open. */
function movePlant(plant, seconds, time) {
  if (plant.state === undefined) {
    Object.assign(plant, { state: 'waiting', prey: null, heldPet: null, bend: 0, gape: 0,
      mouthful: 0, cuts: 0, cutOpen: 0 });
  }
  PLANT_STATES[plant.state](plant, seconds, time);
  const isBending = plant.state === 'bending';
  plant.bend = approach(plant.bend, isBending ? 1 : plant.isDozing ? 0.35 : 0,
    seconds / (isBending ? BEND_TIME : RISE_TIME));
  plant.gape = approach(plant.gape, isBending || time < plant.spitsUntil ? 1 : 0, seconds * 7);
  // The slit grows with every stroke of her sword, and heals while the plant dozes
  const cut = plant.mouthful > 0 ? plant.cuts / CUTS_NEEDED : 0;
  plant.cutOpen = approach(plant.cutOpen, cut, seconds * (cut > 0 ? 6 : 0.05));
}

WAYS.plant = movePlant;
RETURNS.plant = (creature) => {
  Object.assign(creature, { y: groundHeight(creature.x, creature.z), plantPause: 0,
    state: undefined, isDozing: false, isShut: false });
};


// ----- The player inside -----

/** She is in the plant: with her sword she strikes, else after ten seconds it costs a heart, and
    she is spat out. */
function holdInPlant(command, time) {
  const plant = player.caught;
  const age = time - player.caughtAt;
  const [x, y, z] = placeInPlant(plant, player, age, 1.8);
  Object.assign(player, { x, y, z, speed: 0, fallSpeed: 0, isOnGround: true });
  if (age > GULP_TIME[0]) {
    player.heading = plant.heading;
  }
  if (command.wantsStrike && age > GULP_TIME[1]) {
    startStrike(time, player.heading);                    // see fight.js, there it cuts
  }
  if (age < HELD_TIME) {
    return;
  }
  hitPlayer(time, 'plant');
  if (player.sleep !== null) {
    return;                                     // that was her last heart
  }
  plant.spitsUntil = time + 0.6;
  leavePlant(plant, 1.9 * PLANT_SIZE, time);
}

/** Her blade cuts the stem from inside, see moveStrike() in fight.js. */
function cutPlant(time) {
  const plant = player.caught;
  plant.cuts += 1;
  plant.cutAt = time;
  plant.spitsUntil = time + 0.1;                          // that hurts: its jaws open for a moment
  addSparks('acid', ...pointOf(plant, 0.15, STEM_PLACE * PLANT_SIZE, 0.6), 14, 2.2);
  const left = CUTS_NEEDED - plant.cuts;
  if (left > 0) {
    showPlaceName(left === 1 ? 'Noch einmal zuschlagen' : `Noch ${left}-mal zuschlagen`);
    return;
  }
  showPlaceName('Du bist frei');
  leavePlant(plant, STEM_PLACE * PLANT_SIZE - 0.9, time);
}

/** She flies out of the plant in front of it, from a height. */
function leavePlant(plant, height, time) {
  const [x, y, z] = pointOf(plant, 0, height, 1.3);
  Object.assign(player, { caught: null, x, y, z });
  emptyPlant(plant, time);
  flingPlayer(Math.sin(plant.heading) * 7, Math.cos(plant.heading) * 7, false);
}
