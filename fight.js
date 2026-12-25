/*
 * Fighting. The player strikes with her sword (E, a click or the sword button). Every blow takes a
 * life from a monster or an animal, no matter whether it comes from her, from a guinea pig, from a
 * T-Rex or from another monster. Without lives it falls over, sinks into the ground, and two
 * minutes later it is back at its home. An animal that she or her friends have killed gives her
 * meat. How many lives each kind has is written in KINDS (creatures.js).
 * When she has lost all her hearts, she falls asleep and wakes up on the meadow at the start,
 * with all hearts, but without everything she had.
 */
'use strict';

const STRIKE_TIME = 0.45;         // seconds of one stroke
const STRIKE_MOMENT = 0.16;       // after so many seconds the blade hits
const STRIKE_REACH = 2.2;         // meters from her to the body of a creature
const STRIKE_WIDTH = 1.2;         // radians to both sides of the direction she looks in
const FALL_TIME = 0.7;            // seconds until a creature lies on its side
const LIE_TIME = 3;               // seconds it lies there
const SINK_TIME = 2.5;            // seconds until it has sunk into the ground
const COMES_BACK = 120;           // seconds until it is back at its home
const SLEEP_FALL = 1.6;           // seconds she lies there until it gets dark
const SLEEP_DARK = 2.8;           // after so many seconds she is on the meadow
const SLEEP_END = 3.6;            // and after so many she gets up


// ----- Blows, falling over, coming back -----

/** A blow hits a monster or an animal. isByHer: she or one of her friends struck. */
function hurtCreature(creature, time, isByHer = false) {
  const { lives, isAnimal } = creature.kind;
  if (lives === undefined || creature.fallen !== null || creature.isHidden === true) {
    return;
  }
  creature.wounds += 1;
  creature.hurtAt = time;
  const { x, y, z } = middleOf(creature);
  addSparks('claw', x, y, z, 9, 1.8);
  cryOut(creature);                                                           // see voices.js
  if (creature.wounds < lives) {
    return;
  }
  fallOver(creature);
  if (isByHer && isAnimal) {
    player.meat = Math.min(MOST_MEAT, player.meat + 1);
  }
}

/** It has no lives left: it lets go of whom it holds and falls onto its side. */
function fallOver(creature) {
  letGo(creature);
  creature.fallen = { age: 0, side: creature.seed % 2 < 1 ? 1 : -1, speedY: 0, lies: 0,
    isGone: false };
  Object.assign(creature, { speed: 0, tilt: 0, flung: null, pet: false, isInvisible: false,
    wounds: 0, mouthful: 0 });
}

/** Whom a creature holds or carries is free: the player in a plant, on a T-Rex or in a boat, a
    boat in the arms of a Sepia, a guinea pig in a plant or in the claws of a Flugsaurier. */
function letGo(creature) {
  if (player.riding === creature) {
    mountOrDismount();
  }
  if (player.boat === creature) {
    leaveBoat();
  }
  if (creature.held) {
    letBoatGo(creature);                                 // a Sepia, see boats.js
  }
  if (player.caught === creature) {
    player.caught = null;
    player.isOnGround = false;
  }
  for (const pig of creatures) {
    if (pig.snatchedBy === creature) {
      dropGuineaPig(pig);                                // see guinea.js
    } else if (pig.heldBy === creature) {
      pig.heldBy = null;
      flingCreature(pig, 0, 0);
    }
  }
  creature.heldPet = null;
}

/** How high a creature lies: on the ground, on the floor of its cave, or on the water. */
function bottomBelow(creature) {
  const { x, y, z, kind } = creature;
  if (kind.depth !== undefined) {
    return kind.depth;                                   // it swims in the sea
  }
  if (creature.cave !== null) {
    return floorAt(x, y + 0.5, z).height;
  }
  return Math.max(groundHeight(x, z), waterLevel(x, z) - 0.3);
}

/** For every update of a creature that has fallen: down to the ground, lying, sinking, away, and
    at last back at its home. */
function lieAndSink(creature, seconds) {
  const { fallen } = creature;
  fallen.age += seconds;
  if (fallen.isGone) {
    if (fallen.age > COMES_BACK) {
      comeBack(creature);
    }
    return;
  }
  const bottom = bottomBelow(creature);
  if (fallen.lies === 0 && creature.y > bottom + 0.02) {
    fallen.speedY += GRAVITY * seconds;                  // it flew or sat in a tree
    creature.y = Math.max(bottom, creature.y - fallen.speedY * seconds);
    return;
  }
  fallen.lies += seconds;
  const [wide, tall] = creature.box;
  const sunk = clamp((fallen.lies - LIE_TIME) / SINK_TIME, 0, 1);
  creature.y = bottom - sunk * (Math.min(wide, tall) + 0.4);
  if (sunk === 1) {
    creature.isHidden = true;
    fallen.isGone = true;
    fallen.age = 0;
  }
}

/** Alive again at its home, see RETURNS in creatures.js. */
function comeBack(creature) {
  Object.assign(creature, { fallen: null, isHidden: false, speed: 0, tilt: 0, huntTime: 0,
    restUntil: 0 });
  const goHome = RETURNS[creature.kind.way] ?? returnHome;
  goHome(creature);
}


// ----- Her sword -----

/** She begins a stroke. Is something to hit near her, she turns toward it, else toward where one
    looks. */
function startStrike(time, cameraAngle) {
  const isBusy = player.strikeAt !== null || player.flung !== null || player.dizzy > 0;
  if (!player.hasSword || isBusy) {
    return;
  }
  player.strikeAt = time;
  player.hasStruck = false;
  if (player.riding !== null || player.boat !== null || player.caught !== null) {
    return;                                    // there she cannot turn on her own
  }
  const target = nearestToStrike();
  if (target !== null) {
    player.heading = Math.atan2(target.x - player.x, target.z - player.z);
  } else if (player.speed < 0.5) {
    player.heading = cameraAngle;
  }
}

/** Can her sword hit this creature? Not her friends, and not who is far above her. */
function canStrike(creature) {
  const isThere = creature.isHidden !== true && creature.fallen === null && creature.isSeen;
  const isAbove = creature.y > player.y + 3 || creature.y + creature.box[1] < player.y - 1.5;
  return creature.kind.lives !== undefined && isThere && !isAbove && !isOnHerSide(creature);
}

/** The nearest creature or dandelion that her sword could reach from here, or null. */
function nearestToStrike() {
  let best = null;
  let bestDistance = STRIKE_REACH;
  for (const creature of creatures) {
    if (canStrike(creature) && distanceToBody(creature, player.x, player.z) < bestDistance) {
      best = creature;
      bestDistance = distanceToBody(creature, player.x, player.z);
    }
  }
  for (const flower of dandelions.userData.list) {
    const distance = Math.hypot(flower.x - player.x, flower.z - player.z);
    if (game.time >= flower.backAt && distance < bestDistance) {
      best = flower;
      bestDistance = distance;
    }
  }
  return best;
}

/** Is a place in front of her, where the blade passes? What is very near is always hit. */
function isInFront(x, z) {
  let side = Math.atan2(x - player.x, z - player.z) - player.heading;
  side = Math.atan2(Math.sin(side), Math.cos(side));
  return Math.abs(side) < STRIKE_WIDTH || Math.hypot(x - player.x, z - player.z) < 0.8;
}

/** For every picture: in the middle of the stroke the blade hits all that is in front of her. */
function moveStrike(time) {
  if (player.strikeAt === null) {
    return;
  }
  const age = time - player.strikeAt;
  if (age > STRIKE_TIME) {
    player.strikeAt = null;
    return;
  }
  if (age < STRIKE_MOMENT || player.hasStruck) {
    return;
  }
  player.hasStruck = true;
  if (player.caught !== null) {
    askPetsForHelp(player.caught, time);       // see guinea.js
    cutPlant(time);                            // from inside, see plant.js
    return;
  }
  for (const creature of creatures) {
    const isNear = distanceToBody(creature, player.x, player.z) < STRIKE_REACH;
    if (isNear && canStrike(creature) && isInFront(nearBody.x, nearBody.z)) {
      hurtCreature(creature, time, true);
      askPetsForHelp(creature, time);
    }
  }
  for (const flower of dandelions.userData.list) {
    const distance = Math.hypot(flower.x - player.x, flower.z - player.z);
    if (distance < STRIKE_REACH && isInFront(flower.x, flower.z)) {
      pickDandelion(flower, time);
    }
  }
}


// ----- No hearts left -----

/** Can monsters reach the player just now? Not before the game begins, not while she sleeps, and
    not in the plane, which they do not even notice. */
function isPlayerThere() {
  return game.isRunning && player.sleep === null && player.plane === null;
}

/** All her hearts are gone: whoever holds or carries her lets go, and she falls asleep. */
function fallAsleep() {
  if (player.riding !== null) {
    mountOrDismount();
  }
  if (player.boat !== null) {
    leaveBoat();
  }
  Object.assign(player, { sleep: { age: 0, isMoved: false }, caught: null, flung: null, speed: 0,
    dive: null,
    strikeAt: null, isOnGround: false });
}

/** For every picture while she sleeps: she lies there, it gets dark, and on the meadow at the
    start it gets light again. */
function sleepAndWakeUp(seconds) {
  const { sleep } = player;
  sleep.age += seconds;
  // Down to the ground, or floating on the water
  const ground = floorAt(player.x, player.y + 0.5, player.z);
  const water = ground.cave === null ? waterLevel(player.x, player.z) - 0.4 : -Infinity;
  player.fallSpeed -= GRAVITY * seconds;
  player.y = Math.max(ground.height, water, player.y + player.fallSpeed * seconds);
  if (player.y === ground.height || player.y === water) {
    player.fallSpeed = 0;
  }
  document.body.classList.toggle('asleep', sleep.age > SLEEP_FALL && !sleep.isMoved);
  if (sleep.age > SLEEP_DARK && !sleep.isMoved) {
    sleep.isMoved = true;
    wakeUpAtStart();
  }
  if (sleep.age > SLEEP_END) {
    player.sleep = null;
  }
}

/** On the meadow at the start: all hearts, but her sword, meat, dandelions and guinea pigs are
    gone. The guinea pigs are wild again. */
function wakeUpAtStart() {
  for (const pig of followingPets()) {
    pig.pet = false;
  }
  Object.assign(player, { x: START.x, y: groundHeight(START.x, START.z), z: START.z,
    heading: START.heading, hearts: 5, hasSword: false, meat: 0, dandelions: 0, fallSpeed: 0,
    isOnGround: true, isSwimming: false, cave: null });
  for (const type of Object.keys(player.hits)) {
    player.hits[type] = [];
  }
  view.angle = START.heading;
  showHearts();
  showPlaceName('Du wachst auf der Startwiese auf');
}
