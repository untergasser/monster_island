/*
 * The Blattmonster live in the leafy trees of the forests. When the player or another monster
 * comes by, they fall down like leaves, and once they are on the ground they spray acid (shots.js)
 * at them, at most every five seconds. When nobody is near any more, they walk back to their
 * tree and climb up again. Their bodies are built in monsters.js.
 */
'use strict';

const LEAF_NOTICE = 9;            // meters from its tree: who comes so near makes it fall down
const SPRAY_RANGE = 9;            // meters: so far its acid reaches
const SPRAY_PAUSE = 5;            // seconds between two sprays
const LEAF_CHASE = 22;            // it follows an enemy so far
const LEAF_FALL_SPEED = 2;        // meters per second down
const CLIMB_SPEED = 1.5;
const LONELY_TIME = 6;            // seconds without an enemy near, then it goes home

const leafRandom = createRandom(5151);
let leafTrees = null;             // the trees with a Blattmonster, see findLeafTrees()

/** Leafy trees in the forests, far apart from each other, one for every Blattmonster. */
function findLeafTrees(count) {
  const { leafTree, birch } = nature.userData.places;
  const candidates = [...leafTree, ...birch].filter((tree) => tree.size[1] > 6
    && forestShare(tree.x, tree.z) > 0.4);
  const chosen = [];
  for (let tries = 0; tries < 4000 && chosen.length < count; tries += 1) {
    const tree = candidates[Math.floor(leafRandom() * candidates.length)];
    if (chosen.every((other) => Math.hypot(other.x - tree.x, other.z - tree.z) > 90)) {
      chosen.push(tree);
    }
  }
  return chosen;
}

/** A place on a branch in the lower part of the crown, looking out of the tree. */
function seatIn(tree) {
  const [wide, tall] = tree.size;
  const angle = leafRandom() * Math.PI * 2;
  const out = wide * 0.11;
  return { x: tree.x + Math.cos(angle) * out, y: tree.y + tall * 0.5,
    z: tree.z + Math.sin(angle) * out, heading: Math.atan2(Math.cos(angle), Math.sin(angle)) };
}

/** Every Blattmonster begins in its tree. number: the how-manieth it is. */
function startInTree(creature, number) {
  if (leafTrees === null) {
    leafTrees = findLeafTrees(creature.kind.count);
  }
  const tree = leafTrees[number % leafTrees.length];
  creature.leaf = { state: 'inTree', tree, seat: seatIn(tree), target: null, nextSpray: 0,
    alone: 0, fallAge: 0, swaySide: 1, fromX: 0, fromZ: 0 };
  creature.heading = creature.leaf.seat.heading;
  sitDown(creature);
}

/** On its branch. */
function sitDown(creature) {
  const { seat } = creature.leaf;
  Object.assign(creature, { x: seat.x, y: seat.y, z: seat.z, speed: 0, tilt: 0 });
  creature.leaf.state = 'inTree';
}

/** In its tree it looks out of the leaves and waits until somebody comes by below. */
function waitInTree(creature, seconds) {
  if (!creature.isSeen) {
    return;
  }
  turnToward(creature, creature.leaf.seat.heading, seconds * 3);
  const { tree } = creature.leaf;
  const target = findEnemy(creature, LEAF_NOTICE, tree.x, tree.y, tree.z);
  if (target !== null) {
    const leaf = creature.leaf;
    leaf.state = 'falling';
    leaf.target = target;
    leaf.fallAge = 0;
    leaf.swaySide = leafRandom() < 0.5 ? -1 : 1;
    leaf.fromX = creature.x;
    leaf.fromZ = creature.z;
  }
}

/** Down like a leaf: it swings from side to side, rocks and turns slowly, and drifts a little
    toward its enemy. */
function fallLikeALeaf(creature, seconds) {
  const leaf = creature.leaf;
  leaf.fallAge += seconds;
  const place = placeOf(leaf.target);
  if (place !== null) {
    const dx = place.x - leaf.fromX;
    const dz = place.z - leaf.fromZ;
    const distance = Math.hypot(dx, dz);
    if (distance > 1) {
      leaf.fromX += (dx / distance) * 0.8 * seconds;
      leaf.fromZ += (dz / distance) * 0.8 * seconds;
    }
  }
  const swing = Math.sin(leaf.fallAge * 2.6);
  const sideX = Math.cos(leaf.seat.heading);
  const sideZ = -Math.sin(leaf.seat.heading);
  creature.x = leaf.fromX + sideX * swing * 1.2 * leaf.swaySide;
  creature.z = leaf.fromZ + sideZ * swing * 1.2 * leaf.swaySide;
  // Faster in the middle of a swing, slower at its ends, as a leaf falls
  const fastness = 0.6 + 0.8 * Math.abs(Math.cos(leaf.fallAge * 2.6));
  creature.y -= LEAF_FALL_SPEED * fastness * seconds;
  creature.tilt = -0.6 * Math.cos(leaf.fallAge * 2.6) * leaf.swaySide;
  creature.heading += seconds * 0.8;
  const ground = groundHeight(creature.x, creature.z);
  if (creature.y <= ground) {
    creature.y = ground;
    creature.tilt = 0;
    leaf.state = 'ground';
    leaf.nextSpray = 0.4;               // a moment to stand up, then it sprays
    leaf.alone = 0;
  }
}

/** A spray of acid from its mouth: small drops in a narrow fan that arrive one after the other.
    Only one drop of a spray can hit. */
function sprayAcid(creature, place, isHarmless) {
  const volley = {};
  const mouth = { x: creature.x + Math.sin(creature.heading) * 0.15, y: creature.y + 0.95,
    z: creature.z + Math.cos(creature.heading) * 0.15 };
  for (let drop = 0; drop < 14; drop += 1) {
    const farther = 0.85 + 0.3 * leafRandom();      // so they arrive one after the other
    const to = { x: mouth.x + (place.x - mouth.x) * farther + (leafRandom() - 0.5) * 0.6,
      y: place.y + (leafRandom() - 0.5) * 0.5,
      z: mouth.z + (place.z - mouth.z) * farther + (leafRandom() - 0.5) * 0.6 };
    throwShot('acid', mouth, to, creature, volley, isHarmless);
  }
}

/** On the ground it sprays acid at its enemy and follows it a little. When nobody is near for a
    while, it goes home to its tree. */
function fightOnGround(creature, seconds) {
  const leaf = creature.leaf;
  let place = placeOf(leaf.target);
  const isTooFar = place !== null
    && Math.hypot(place.x - creature.x, place.z - creature.z) > LEAF_CHASE;
  if (place === null || isTooFar) {
    leaf.target = creature.isSeen ? findEnemy(creature, LEAF_CHASE) : null;
    place = placeOf(leaf.target);
  }
  const area = { x: leaf.tree.x, z: leaf.tree.z, reach: LEAF_CHASE };
  const isNear = place !== null
    && Math.hypot(place.x - creature.x, place.z - creature.z) < SPRAY_RANGE;
  if (isNear) {
    creature.huntTime = 0;
  }
  if (place !== null && !staysOnHunt(creature, leaf.target, seconds, game.time, area)) {
    leaf.state = 'homeward';                          // they got away
    return;
  }
  if (place === null) {
    leaf.alone += seconds;
    creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 5));
    if (leaf.alone > LONELY_TIME) {
      leaf.state = 'homeward';
    }
    return;
  }
  leaf.alone = 0;
  const dx = place.x - creature.x;
  const dz = place.z - creature.z;
  const distance = Math.hypot(dx, dz);
  turnToward(creature, Math.atan2(dx, dz), seconds * 4);
  if (distance > SPRAY_RANGE * 0.8) {
    stepAhead(creature, seconds, creature.kind.speed, onLand);
    return;
  }
  creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 5));
  if (leaf.nextSpray <= 0) {
    sprayAcid(creature, place, false);
    leaf.nextSpray = SPRAY_PAUSE;
  }
}

/** Back to its tree; at the trunk it begins to climb. */
function walkToTree(creature, seconds) {
  const { tree } = creature.leaf;
  const dx = tree.x - creature.x;
  const dz = tree.z - creature.z;
  const trunk = 0.045 * tree.size[0] + creature.kind.body;
  turnToward(creature, Math.atan2(dx, dz), seconds * 4);
  if (Math.hypot(dx, dz) < trunk + 0.4) {
    creature.leaf.state = 'climbing';
    return;
  }
  stepAhead(creature, seconds, creature.kind.speed, onLand);
}

/** Up the trunk and around it, until it is at its branch. */
function climbUp(creature, seconds) {
  const { tree, seat } = creature.leaf;
  const step = CLIMB_SPEED * seconds;
  const left = seat.y - creature.y;
  if (left <= step) {
    sitDown(creature);
    return;
  }
  // Its angle around the trunk and its distance from it come nearer to those of the branch
  const share = step / left;
  const angle = Math.atan2(creature.z - tree.z, creature.x - tree.x);
  let turn = Math.atan2(seat.z - tree.z, seat.x - tree.x) - angle;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const out = lerp(Math.hypot(creature.x - tree.x, creature.z - tree.z),
    Math.hypot(seat.x - tree.x, seat.z - tree.z), share);
  creature.x = tree.x + Math.cos(angle + turn * share) * out;
  creature.z = tree.z + Math.sin(angle + turn * share) * out;
  creature.y += step;
  turnToward(creature, Math.atan2(tree.x - creature.x, tree.z - creature.z), seconds * 5);
  creature.stride += step;                          // arms and legs move while it climbs
  creature.speed = creature.kind.speed;
}

/** For every update of a Blattmonster: waiting in its tree, falling, fighting or going home. */
function moveLeaf(creature, seconds) {
  const leaf = creature.leaf;
  leaf.nextSpray -= seconds;
  if (leaf.state === 'inTree') {
    waitInTree(creature, seconds);
  } else if (leaf.state === 'falling') {
    fallLikeALeaf(creature, seconds);
  } else if (leaf.state === 'homeward') {
    walkToTree(creature, seconds);
  } else if (leaf.state === 'climbing') {
    climbUp(creature, seconds);
  } else {
    fightOnGround(creature, seconds);
  }
}

WAYS.leaf = moveLeaf;
RETURNS.leaf = sitDown;

/** The Blattmonster of the field shows how it sprays: when it stands at the end of its way,
    harmless acid flies a few meters ahead, at most every five seconds. */
function showSpraying(creature, seconds) {
  creature.nextSpray = (creature.nextSpray ?? 0) - seconds;
  if (creature.speed < 0.3 && creature.nextSpray <= 0) {
    const goal = { x: creature.x + Math.sin(creature.heading) * 6, y: SHOWCASE.level + 0.5,
      z: creature.z + Math.cos(creature.heading) * 6 };
    sprayAcid(creature, goal, true);
    creature.nextSpray = SPRAY_PAUSE;
  }
}
