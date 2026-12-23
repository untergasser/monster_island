/*
 * The guinea pigs live on the meadows, many of them, in five colors. Dandelions grow near them:
 * the player picks them up by walking over them. A guinea pig that she meets with a dandelion
 * eats it and follows her, and it fights the monsters first: they rather attack it than her
 * (see findEnemy() and playerOrPet() in shots.js). A guinea pig has one life: it is lost after
 * as many hits as would cost the player a heart (HIT_RULES in player.js). It does not go into
 * caves, it waits outside. The Flugsaurier snatch guinea pigs again and again, which cannot
 * fight them. Lost guinea pigs come back later, wild, at their homes.
 */
'use strict';

const DANDELION_COUNT = 40;
const DANDELION_BACK = 90;        // seconds until a picked dandelion grows there again
const MOST_DANDELIONS = 5;        // she can carry so many
const DANDELION_SEEN = 60;        // meters: farther away they are not drawn
const PET_RUN = 6;                // meters per second: so fast a guinea pig follows her
const PET_FIGHT = 12;             // meters from her: monsters so near are fought
const PET_BLOW = 1.5;             // seconds between two blows of a guinea pig
const GUINEA_BACK = 120;          // seconds until a lost guinea pig is back, wild
const SNATCH_PAUSE = [60, 120];   // seconds between two hunts of a Flugsaurier
const SNATCH_REACH = 400;         // meters: so far it sees a guinea pig
const CLAWS_BELOW = 0.92;         // meters: so far below it a guinea pig hangs in its claws ...
const CLAWS_BEHIND = 0.36;        // ... and so far behind its middle

const guineaRandom = createRandom(8383);

/** The shape of a dandelion: a rosette of leaves, a stem and a yellow flower. */
function dandelionShape() {
  const shapes = new Shapes();
  for (let leaf = 0; leaf < 6; leaf += 1) {
    const angle = (leaf / 6) * Math.PI * 2;
    shapes.flat(leafOutline(0.04, 0.22), 0.01, '#4f9a32',
      [Math.cos(angle) * 0.1, 0.01, Math.sin(angle) * 0.1], [-Math.PI / 2 + 0.2, 0,
        -angle + Math.PI / 2]);
  }
  shapes.limb(0.008, [0, 0, 0], [0, 0.22, 0], '#6aa83c');
  shapes.ball(0.045, '#ffd21f', [0, 0.23, 0], [1, 0.5, 1]);
  for (let petal = 0; petal < 10; petal += 1) {
    const angle = (petal / 10) * Math.PI * 2;
    shapes.ball(0.02, '#ffe14d', [Math.cos(angle) * 0.045, 0.235, Math.sin(angle) * 0.045],
      [1.4, 0.4, 0.7], [0, -angle, 0]);
  }
  return shapes.finish();
}

function buildDandelions() {
  const copies = new THREE.InstancedMesh(dandelionShape(), FIGURE_MATERIAL, DANDELION_COUNT);
  copies.frustumCulled = false;
  copies.count = 0;
  copies.name = 'dandelions';
  copies.userData.list = [];
  return copies;
}

const dandelions = buildDandelions();

/** Dandelions grow near the guinea pigs, on the meadows. */
function scatterDandelions() {
  const guineaPigs = creatures.filter((creature) => creature.kind.way === 'guinea');
  const list = dandelions.userData.list;
  for (let tries = 0; tries < 2000 && list.length < DANDELION_COUNT; tries += 1) {
    const pig = guineaPigs[tries % guineaPigs.length];
    const angle = guineaRandom() * Math.PI * 2;
    const distance = 3 + guineaRandom() * 12;
    const x = pig.homeX + Math.cos(angle) * distance;
    const z = pig.homeZ + Math.sin(angle) * distance;
    if (onLand(x, z)) {
      list.push({ x, z, y: groundHeight(x, z), turn: guineaRandom() * 6, backAt: 0 });
    }
  }
}

/** She has a dandelion more, if she can carry it. It grows there again later. */
function pickDandelion(flower, time) {
  if (time >= flower.backAt && player.dandelions < MOST_DANDELIONS) {
    player.dandelions += 1;
    flower.backAt = time + DANDELION_BACK;
  }
}

/** For every picture: she picks the dandelions that she walks over or hits with her sword (see
    fight.js), and those near her are drawn. */
function moveDandelions(time) {
  let count = 0;
  for (const flower of dandelions.userData.list) {
    const distance = Math.hypot(flower.x - player.x, flower.z - player.z);
    if (time < flower.backAt || distance > DANDELION_SEEN) {
      continue;
    }
    if (distance < 1.2 && player.dandelions < MOST_DANDELIONS && player.plane === null) {
      pickDandelion(flower, time);
      continue;
    }
    placeSpot.set(flower.x, flower.y, flower.z);
    placeTurn.setFromAxisAngle(UP_AXIS, flower.turn);
    placeSize.setScalar(1.6);
    dandelions.setMatrixAt(count, placeMatrix.compose(placeSpot, placeTurn, placeSize));
    count += 1;
  }
  dandelions.count = count;
  dandelions.instanceMatrix.needsUpdate = true;
}


// ----- Guinea pigs -----

/** A guinea pig that follows her was hit: after as many hits as would cost her a heart, it falls
    over (see fight.js). */
function hitPet(creature, time, type) {
  const rule = HIT_RULES[type];
  creature.hits = creature.hits ?? {};
  const recent = (creature.hits[type] ?? []).filter((hit) => time - hit < rule.memory);
  recent.push(time);
  creature.hits[type] = recent;
  addSparks('claw', creature.x, creature.y + 0.3, creature.z, 5, 1);
  if (recent.length >= rule.hits) {
    addSparks('claw', creature.x, creature.y + 0.3, creature.z, 16, 2);
    fallOver(creature);
  }
}

/** Carried away. It comes back later, wild, at its home. */
function loseGuineaPig(creature, time) {
  Object.assign(creature, { isHidden: true, pet: false, snatchedBy: null, heldBy: null,
    lostAt: time, hits: {} });
}

/** Hits for the player or for a guinea pig that follows her, see HIT_RULES in player.js. From
    another monster every hit takes a life, see fight.js. */
function hitTarget(target, time, type) {
  if (target === player) {
    hitPlayer(time, type);
  } else if (target.pet) {
    hitPet(target, time, type);
  } else {
    hurtCreature(target, time);
  }
}

/** The monster nearest to her that a guinea pig should fight, on the ground, or null. */
function foeNearPlayer(pig) {
  let best = null;
  let bestDistance = PET_FIGHT;
  for (const other of creatures) {
    const isOnGround = Math.abs(other.y - groundHeight(other.x, other.z)) < 1;
    if (!isEnemy(pig, other) || !isOnGround) {
      continue;
    }
    const distance = Math.hypot(other.x - player.x, other.z - player.z);
    if (distance < bestDistance) {
      best = other;
      bestDistance = distance;
    }
  }
  return best;
}

/** A guinea pig that follows her: it fights monsters near her, else it runs behind her. While
    she is in a cave or in the plane, it waits. */
function followPlayer(creature, seconds, time) {
  if (player.cave !== null || player.plane !== null) {
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
    creature.rest = 1;
    return;
  }
  const distance = Math.hypot(player.x - creature.x, player.z - creature.z);
  if (distance > 80 && !creature.isSeen) {
    // Left far behind: it catches up where nobody sees it
    const place = placeNearPlayer(4, 8);
    if (place !== null) {
      Object.assign(creature, { x: place.x, z: place.z, y: groundHeight(place.x, place.z) });
    }
  }
  const foe = foeNearPlayer(creature);
  let goalX = player.x - Math.sin(player.heading) * (2 + (creature.index % 4) * 0.8);
  let goalZ = player.z - Math.cos(player.heading) * (2 + (creature.index % 4) * 0.8);
  let near = 1;
  if (foe !== null) {
    goalX = foe.x;
    goalZ = foe.z;
    near = Math.max(foe.box[0], foe.box[2]) / 2 + 0.5;
  }
  const dx = goalX - creature.x;
  const dz = goalZ - creature.z;
  if (Math.hypot(dx, dz) < near) {
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
    creature.rest = foe === null ? 1 : 0;
    if (foe !== null) {
      // It fights: it jumps at the monster again and again
      turnToward(creature, Math.atan2(dx, dz), seconds * 8);
      creature.y = groundHeight(creature.x, creature.z) + Math.abs(Math.sin(time * 9)) * 0.25;
      if (time >= (creature.nextBlow ?? 0)) {
        creature.nextBlow = time + PET_BLOW;
        hurtCreature(foe, time, true);
      }
    }
    return;
  }
  turnToward(creature, Math.atan2(dx, dz), seconds * 8);
  creature.rest = 0;
  stepAhead(creature, seconds, PET_RUN, (x, z) => isDry(x, z));
}

/** For every update of a guinea pig: carried away, in the jaws of a plant, lost, following her,
    or wild. */
function moveGuinea(creature, seconds, time) {
  if (creature.snatchedBy) {
    const hunter = creature.snatchedBy;
    const [x, y, z] = pointOf(hunter, 0, -CLAWS_BELOW, -CLAWS_BEHIND);
    Object.assign(creature, { x, y, z, heading: hunter.heading, speed: 0 });
    return;
  }
  if (creature.heldBy) {
    const [x, y, z] = plantMouth(creature.heldBy);
    Object.assign(creature, { x, y: y - 0.3, z, speed: 0 });
    return;
  }
  if (creature.isHidden) {
    if (time > creature.lostAt + GUINEA_BACK) {
      Object.assign(creature, { isHidden: false, x: creature.homeX, z: creature.homeZ,
        y: groundHeight(creature.homeX, creature.homeZ) });
    }
    return;
  }
  if (creature.pet) {
    followPlayer(creature, seconds, time);
    return;
  }
  const isNear = Math.hypot(player.x - creature.x, player.z - creature.z) < 1.5;
  if (isNear && player.dandelions > 0 && game.isRunning) {
    player.dandelions -= 1;
    creature.pet = true;                 // it eats the dandelion and follows her
    creature.hits = {};
    return;
  }
  walkAround(creature, seconds);
}

WAYS.guinea = moveGuinea;
RETURNS.guinea = (creature) => {
  returnHome(creature);
  Object.assign(creature, { pet: false, snatchedBy: null, heldBy: null, hits: {} });
};


// ----- The Flugsaurier hunt guinea pigs -----

/** The nearest guinea pig that a Flugsaurier sees, or null. */
function guineaPigFor(hunter) {
  let best = null;
  let bestDistance = SNATCH_REACH;
  for (const creature of creatures) {
    if (creature.kind.way !== 'guinea' || creature.isHidden || creature.snatchedBy) {
      continue;
    }
    const distance = Math.hypot(creature.x - hunter.x, creature.z - hunter.z);
    if (distance < bestDistance) {
      best = creature;
      bestDistance = distance;
    }
  }
  return best;
}

/** Flying straight toward a point at a speed. Returns true when it is there. */
function swoopTo(creature, seconds, x, y, z, speed) {
  const dx = x - creature.x;
  const dy = y - creature.y;
  const dz = z - creature.z;
  const distance = Math.hypot(dx, dy, dz);
  const step = Math.min(distance, speed * seconds);
  if (distance > 0.01) {
    creature.x += (dx / distance) * step;
    creature.y += (dy / distance) * step;
    creature.z += (dz / distance) * step;
    creature.heading = Math.atan2(dx, dz);
  }
  creature.speed = creature.kind.speed;
  creature.stride += step;
  return distance < 1.5;
}

/** For every update of a Flugsaurier: it circles, and from time to time it swoops down on a
    guinea pig and carries it away. */
function movePterosaur(creature, seconds, time) {
  if (creature.hunt === undefined) {
    creature.hunt = { state: 'circling', nextHunt: time + lerp(...SNATCH_PAUSE, guineaRandom()),
      prey: null, carryLeft: 0 };
  }
  const hunt = creature.hunt;
  // It leans into the curve while it circles
  const lean = hunt.state === 'circling' ? 0.3 * creature.direction : 0;
  creature.tilt = approach(creature.tilt ?? 0, lean, seconds * 0.5);
  if (hunt.state === 'circling') {
    flyAround(creature, seconds, time);
    if (time >= hunt.nextHunt) {
      hunt.prey = guineaPigFor(creature);
      hunt.state = hunt.prey === null ? 'circling' : 'diving';
      hunt.nextHunt = time + lerp(...SNATCH_PAUSE, guineaRandom());
    }
    return;
  }
  const { prey } = hunt;
  if (hunt.state === 'diving') {
    if (prey.isHidden || prey.snatchedBy) {
      hunt.state = 'returning';
      return;
    }
    if (swoopTo(creature, seconds, prey.x, prey.y + CLAWS_BELOW, prey.z, 20)) {
      Object.assign(prey, { snatchedBy: creature, pet: false, heldBy: null });
      hunt.state = 'carrying';
      hunt.carryLeft = 8;
    }
    return;
  }
  if (hunt.state === 'carrying') {
    hunt.carryLeft -= seconds;
    swoopTo(creature, seconds, creature.homeX, groundHeight(creature.homeX, creature.homeZ)
      + creature.kind.height, creature.homeZ, 12);
    if (hunt.carryLeft <= 0) {
      loseGuineaPig(prey, time);
      hunt.state = 'returning';
    }
    return;
  }
  // Back to its circle, then on as before
  const { x, z } = circlePlace(creature, time);
  const y = Math.max(0, groundHeight(x, z)) + creature.kind.height;
  if (swoopTo(creature, seconds, x, y, z, 14)) {
    hunt.state = 'circling';
  }
}

WAYS.pterosaur = movePterosaur;
RETURNS.pterosaur = (creature) => {
  returnHome(creature);
  Object.assign(creature.hunt, { state: 'circling', prey: null });
};
