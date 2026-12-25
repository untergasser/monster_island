/*
 * The T-Rexes live in the jungle. A wild T-Rex hunts the player and other monsters that come
 * near and bites them: its bite costs the player a heart. In the jungle lie legs of meat: the
 * player picks them up when she walks over them and throws them with F (or the meat button). What
 * nobody has eaten she can pick up again. A T-Rex that has eaten meat is tame for a while: she can
 * ride it (ride.js), and it bites the monsters it meets. Their bodies are in reptiles.js, the legs
 * of meat in animals.js.
 */
'use strict';

const TREX_CHASE = 14;            // meters: a wild T-Rex hunts who comes so near
const TREX_RUN = 4.5;             // meters per second when it hunts
const BITE_REACH = 3.3;           // meters from its middle: so far its jaws reach
const BITE_PAUSE = 3;             // seconds between two bites
const MEAT_NOTICE = 30;           // meters: so far a T-Rex smells thrown meat
const TAME_TIME = 180;            // seconds it stays tame after eating
const MEAT_COUNT = 16;            // legs of meat in the jungle
const MEAT_BACK = 120;            // seconds until a picked up leg of meat lies there again
const MOST_MEAT = 3;              // she can carry so many
const MEAT_SEEN = 120;            // meters: farther away it is not drawn
const TREX_LOST = 200;            // meters from its home: so far away it does not walk back
const TREX_AREA = 120;            // meters from its home: farther away it hunts nobody

const trexRandom = createRandom(3131);

/** Legs of meat: lying in the jungle, flying after a throw, and lying where they fell. */
function buildMeatPieces() {
  const copies = new THREE.InstancedMesh(meatShape(), FIGURE_MATERIAL, MEAT_COUNT + 12);
  copies.frustumCulled = false;
  copies.count = 0;
  copies.name = 'meat';
  copies.userData = { lying: [], flying: [], bait: [] };
  return copies;
}

const meatPieces = buildMeatPieces();

/** The legs of meat lie on dry ground in the jungle. */
function scatterMeat() {
  const lying = meatPieces.userData.lying;
  for (let tries = 0; tries < 3000 && lying.length < MEAT_COUNT; tries += 1) {
    const angle = trexRandom() * Math.PI * 2;
    const distance = Math.sqrt(trexRandom()) * JUNGLE.radius;
    const x = JUNGLE.x + Math.cos(angle) * distance;
    const z = JUNGLE.z + Math.sin(angle) * distance;
    if (inJungle(x, z)) {
      lying.push({ x, z, y: groundHeight(x, z), turn: trexRandom() * 6, backAt: 0 });
    }
  }
}

/** She throws a leg of meat ahead, where she looks. */
function throwMeat(angle) {
  if (player.meat <= 0 || player.riding !== null) {
    return;
  }
  player.meat -= 1;
  const from = { x: player.x + Math.sin(player.heading) * 0.4, y: player.y + 1.4,
    z: player.z + Math.cos(player.heading) * 0.4 };
  const to = { x: player.x + Math.sin(angle) * 10, y: player.y,
    z: player.z + Math.cos(angle) * 10 };
  meatPieces.userData.flying.push({ ...from, ...arcSpeeds(from, to, 9), turn: 0 });
}

/** Does she walk over this leg of meat, and can she carry one more? A T-Rex under her would eat
    it. */
function canTakeMeat({ x, y, z }) {
  const isNear = Math.hypot(x - player.x, z - player.z) < 1.3 && Math.abs(y - player.y) < 2;
  const isOnTrex = player.riding !== null && player.riding.kind.way === 'trex';
  return isNear && player.meat < MOST_MEAT && !isOnTrex && isPlayerThere();
}

/** For every picture: she picks up meat, thrown meat flies and lands, and all is drawn. */
function moveMeat(seconds, time) {
  const data = meatPieces.userData;
  for (const piece of data.lying) {
    if (time >= piece.backAt && canTakeMeat(piece)) {
      player.meat += 1;
      piece.backAt = time + MEAT_BACK;
    }
  }
  for (const bait of data.bait) {
    if (canTakeMeat(bait)) {
      player.meat += 1;
      bait.until = 0;                      // what she has thrown she can take back
    }
  }
  const flying = [];
  for (const piece of data.flying) {
    piece.speedY -= SHOT_GRAVITY * seconds;
    piece.x += piece.speedX * seconds;
    piece.y += piece.speedY * seconds;
    piece.z += piece.speedZ * seconds;
    piece.turn += seconds * 8;
    const ground = floorAt(piece.x, piece.y, piece.z).height;
    if (piece.y <= ground) {
      data.bait.push({ x: piece.x, y: ground, z: piece.z, turn: piece.turn, until: time + 60 });
    } else {
      flying.push(piece);
    }
  }
  data.flying = flying;
  data.bait = data.bait.filter((bait) => time < bait.until);
  // Draw the pieces near the camera: lying, flying and thrown
  let count = 0;
  const show = (piece) => {
    if (Math.hypot(piece.x - camera.position.x, piece.z - camera.position.z) > MEAT_SEEN) {
      return;
    }
    placeSpot.set(piece.x, piece.y, piece.z);
    placeTurn.setFromAxisAngle(UP_AXIS, piece.turn);
    placeSize.setScalar(1.3);
    meatPieces.setMatrixAt(count, placeMatrix.compose(placeSpot, placeTurn, placeSize));
    count += 1;
  };
  data.lying.filter((piece) => time >= piece.backAt).forEach(show);
  data.flying.forEach(show);
  data.bait.forEach(show);
  meatPieces.count = Math.min(count, MEAT_COUNT + 12);
  meatPieces.instanceMatrix.needsUpdate = true;
}


// ----- The T-Rexes -----

/** It bites: the player loses a heart, so does a guinea pig that follows her, a monster loses a
    life and is pushed away. */
function bite(creature, prey, time) {
  creature.biting = 1;
  creature.trex.nextBite = time + BITE_PAUSE;
  if (prey === player || prey.pet) {
    hitTarget(prey, time, 'bite');
    return;
  }
  const dx = prey.x - creature.x;
  const dz = prey.z - creature.z;
  const distance = Math.max(0.01, Math.hypot(dx, dz));
  flingCreature(prey, (dx / distance) * 4, (dz / distance) * 4);
  hurtCreature(prey, time, isOnHerSide(creature));
}

/** After its prey, always turned toward it; it bites who is in front of its jaws. */
function huntOrBite(creature, prey, seconds, time) {
  const isFacing = turnToTarget(creature, prey, seconds, 4);
  if (Math.hypot(prey.x - creature.x, prey.z - creature.z) < BITE_REACH) {
    creature.huntTime = 0;
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
    if (isFacing && time >= creature.trex.nextBite) {
      bite(creature, prey, time);
    }
    return;
  }
  stepAhead(creature, seconds, TREX_RUN, onLand);
}

/** Thrown meat near it, which it has not eaten yet, or null. */
function nearestBait(creature) {
  let best = null;
  let bestDistance = MEAT_NOTICE;
  for (const bait of meatPieces.userData.bait) {
    const distance = Math.hypot(bait.x - creature.x, bait.z - creature.z);
    if (distance < bestDistance) {
      best = bait;
      bestDistance = distance;
    }
  }
  return best;
}

/** After a ride it can be far from the jungle. When it is wild again and nobody sees it, it is
    back at its home. */
function bringTrexHome(creature, time) {
  const fromHome = Math.hypot(creature.x - creature.homeX, creature.z - creature.homeZ);
  if (fromHome > TREX_LOST && !creature.isSeen && time > creature.trex.tameUntil) {
    creature.x = creature.homeX;
    creature.z = creature.homeZ;
  }
}

/** For every update of a T-Rex: it goes to meat and eats it, hunts and bites, or walks around.
    While she rides it, she steers it (see rideOn() in ride.js). */
function moveTrex(creature, seconds, time) {
  if (creature.trex === undefined) {
    creature.trex = { tameUntil: 0, nextBite: 0, eating: 0 };
  }
  const trex = creature.trex;
  creature.biting = Math.max(0, (creature.biting ?? 0) - seconds / 0.45);
  if (player.riding === creature) {
    return;
  }
  bringTrexHome(creature, time);
  if (trex.eating > 0) {
    trex.eating -= seconds;
    creature.speed = 0;
    if (creature.biting === 0) {
      creature.biting = 1;                // it chews
    }
    return;
  }
  const bait = creature.isSeen ? nearestBait(creature) : null;
  if (bait !== null) {
    const dx = bait.x - creature.x;
    const dz = bait.z - creature.z;
    if (Math.hypot(dx, dz) < BITE_REACH) {
      bait.until = 0;                      // eaten
      trex.eating = 2;
      trex.tameUntil = time + TAME_TIME;
    } else {
      turnToward(creature, Math.atan2(dx, dz), seconds * 4);
      stepAhead(creature, seconds, 3, onLand);
    }
    return;
  }
  // A wild one hunts her or a monster near it, a tame one only monsters (see shots.js)
  const prey = creature.isSeen ? findEnemy(creature, TREX_CHASE) : null;
  const area = { x: creature.homeX, z: creature.homeZ, reach: TREX_AREA };
  if (staysOnHunt(creature, prey, seconds, time, area)) {
    huntOrBite(creature, prey, seconds, time);
    return;
  }
  walkAround(creature, seconds);
}

WAYS.trex = moveTrex;
RETURNS.trex = (creature) => {
  returnHome(creature);
  creature.trex = { tameUntil: 0, nextBite: 0, eating: 0 };
};

/** While she rides it, it bites the monsters that come in front of its jaws, see ride.js. It stays
    tame as long as she sits on it. */
function biteWhileRidden(creature, time) {
  const { trex } = creature;
  trex.tameUntil = Math.max(trex.tameUntil, time + 60);
  const prey = findEnemy(creature, BITE_REACH);
  if (prey !== null && looksAt(creature, prey, 1) && time >= trex.nextBite) {
    bite(creature, prey, time);
    askPetsForHelp(prey, time);                // that is her attack, see guinea.js
  }
}
