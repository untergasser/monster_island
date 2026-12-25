/*
 * The Flugsaurier hunt guinea pigs. Two of them share each nest, on the highest peaks of the
 * mountains and on rock towers in the jungle. They circle over their meadow, swoop down on a
 * guinea pig, carry it to their nest and rest there, before they fly to the meadow again. Only the
 * shots of the airplane (plane.js) can drive one off: then it drops the guinea pig, which survives
 * the fall, and flees to its nest. A guinea pig that was brought to a nest vanishes there and
 * crawls out of the ground at its first home, see guinea.js. The body of the Flugsaurier is built
 * in flyers.js.
 */
'use strict';

const HUNT_EVERY = [130, 180];    // seconds from one hunt to the next, however far its nest is
const CIRCLE_FIRST = 8;           // seconds it circles at least before it dives
const NEST_REST = [8, 16];        // seconds it stays in its nest
const PER_NEST = 2;               // so many share a nest ...
const NEST_SEAT = 0.82;           // ... and sit so many meters beside its middle
const SNATCH_REACH = 400;         // meters: so far it sees a guinea pig
const DIVE_SPEED = 22;            // meters per second
const CARRY_SPEED = 18;
const HOMEWARD_SPEED = 26;        // without a guinea pig, and when it flees
const OVER_GROUND = 30;           // meters: on its way it does not fly lower over hills and trees
const CLAWS_BELOW = 0.92;         // meters: so far below it a guinea pig hangs in its claws ...
const CLAWS_BEHIND = 0.36;        // ... and so far behind its middle
const NEST_WIDTH = 2.3;           // meters from the middle of a nest to its edge
const NEST_HEIGHT = 1.5;          // so high it is above the tip of its mountain

/** Where the rock towers in the jungle stand, with a nest on top: [x, z]. */
const JUNGLE_NESTS = [[661, 379], [914, 515], [763, 563]];
/** The rocks of such a tower, one on the other: [so high above the ground, size]. */
const TOWER_ROCKS = [[0, 3.2], [8, 2.8], [15.5, 2.4], [22, 2]];
const TOWER_RADIUS = 3.5;         // meters: so near to its middle one cannot fly

/** Where they hunt, one meadow for each nest, all over the island and also at the start. The first
    five belong to the nests on the mountains, the others to those in the jungle. */
const HUNT_GROUNDS = [[750, -1500], [100, -1650], [150, 300], [600, -200], [1100, -900],
  [-100, 700], [450, 850], [30, 1055]];

const hunterRandom = createRandom(2727);


// ----- The nests -----

/** From a place uphill until it does not go higher any more: { x, z, y }. */
function climbToPeak(x, z) {
  let height = groundHeight(x, z);
  for (let steps = 0; steps < 200; steps += 1) {
    let best = null;
    for (let k = 0; k < 8; k += 1) {
      const angle = (k / 8) * Math.PI * 2;
      const nextX = x + Math.sin(angle) * GROUND_CELL;
      const nextZ = z + Math.cos(angle) * GROUND_CELL;
      if (groundHeight(nextX, nextZ) > height) {
        best = { x: nextX, z: nextZ };
        height = groundHeight(nextX, nextZ);
      }
    }
    if (best === null) {
      break;
    }
    ({ x, z } = best);
  }
  return { x, z, y: height };
}

/** The peaks of the mountains, the highest first, not two at the same place. */
function findPeaks() {
  const peaks = [];
  for (const [x, z] of SNOW_RANGE) {
    const peak = climbToPeak(x, z);
    if (peaks.every((other) => Math.hypot(other.x - peak.x, other.z - peak.z) > 80)) {
      peaks.push(peak);
    }
  }
  return peaks.sort((a, b) => b.y - a.y);
}

/** A nest of thick branches, round like a bowl, with two eggs. y = 0 is the tip of the mountain,
    its branches reach far down on all sides. */
function nestShape() {
  const BRANCHES = 84;
  const shapes = new Shapes('wood', 0.5);
  const colors = ['#7a5230', '#8f6a42', '#5f3f24', '#a07c50'];
  for (let k = 0; k < BRANCHES; k += 1) {
    const share = k / BRANCHES;
    const angle = k * 2.4;
    const out = NEST_WIDTH * lerp(0.98, 1.04, hash(k, 1, 27)) * (1 - 0.1 * share);
    const place = [Math.sin(angle) * out, lerp(-1.9, NEST_HEIGHT, share), Math.cos(angle) * out];
    // Every branch lies along the edge of the nest, a little crooked
    const thick = lerp(0.09, 0.16, hash(k, 5, 27));
    const turn = angle + 0.5 * (hash(k, 2, 27) - 0.5);
    shapes.cylinder(thick * 0.7, thick, lerp(1.8, 3, hash(k, 3, 27)), colors[k % 4], place,
      [0, turn, Math.PI / 2 + 0.35 * (hash(k, 4, 27) - 0.5)], 5);
  }
  // The bottom of the bowl, and the eggs on it
  shapes.feel = 'coat';
  const wide = NEST_WIDTH * 0.95;
  shapes.ball(1, '#8a6a40', [0, NEST_HEIGHT - 0.75, 0], [wide, 0.35, wide]);
  shapes.feel = 'horn';
  for (const [x, z] of [[0.03, 0.95], [-0.05, 0.3]]) {             // between the two that sit there
    shapes.ball(0.28, '#f3e6c8', [x, NEST_HEIGHT - 0.3, z], [1, 1.3, 1], [0.5, x * 9, 0.3]);
  }
  return shapes.finish();
}

let nestPeaks = [];               // the peaks with a nest and how it is turned, see buildNests()

/** How high the top of a rock tower is above the ground. The rocks are those of nature.js. */
function towerHeight() {
  const rock = buildCrag(true);                                              // see stones.js
  rock.computeBoundingBox();
  const [height, size] = TOWER_ROCKS.at(-1);
  return height + size * rock.boundingBox.max.y;
}

/** The nests of the Flugsaurier, on the highest peaks and on rock towers in the jungle. */
function buildNests() {
  const count = KINDS.find((kind) => kind.way === 'pterosaur').count / PER_NEST;
  const peaks = findPeaks().slice(0, count - JUNGLE_NESTS.length);
  const top = towerHeight();
  const towers = JUNGLE_NESTS.map(([x, z]) => ({ x, z, y: groundHeight(x, z) + top - 0.4,
    room: 16 }));                        // so far around it no tree grows, see isFree()
  nestPeaks = [...peaks, ...towers].map((nest, i) => ({ ...nest, heading: i * 1.7 }));
  const copies = new THREE.InstancedMesh(nestShape(), FIGURE_MATERIAL, nestPeaks.length);
  copies.name = 'nests';
  nestPeaks.forEach(({ x, y, z, heading }, i) => {
    placeTurn.setFromAxisAngle(UP_AXIS, heading);
    copies.setMatrixAt(i, placeMatrix.compose(placeSpot.set(x, y, z), placeTurn,
      placeSize.setScalar(1)));
  });
  addObstacles(nestPeaks.map(({ x, y, z }) => ({ x, z, radius: NEST_WIDTH, bottom: y - 3,
    top: y + NEST_HEIGHT })));
  addObstacles(JUNGLE_NESTS.map(([x, z]) => ({ x, z, radius: TOWER_RADIUS,
    bottom: groundHeight(x, z) - 3, top: groundHeight(x, z) + top - 1 })));
  copies.computeBoundingSphere();
  return copies;
}

/** Where a Flugsaurier sits in its nest: side by side with the other one. */
function seatInNest({ nest, side }) {
  return pointOf(nest, side * NEST_SEAT, NEST_HEIGHT + 0.25, -0.2);         // see lightning.js
}


// ----- Flying -----

/** The nearest guinea pig that a Flugsaurier sees, or null. */
function guineaPigFor(hunter) {
  let best = null;
  let bestDistance = SNATCH_REACH;
  for (const creature of creatures) {
    if (creature.kind.way !== 'guinea' || !canBeCaught(creature)) {           // see guinea.js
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

/** Flying straight toward a point at a speed, over the mountains in between. It turns softly toward
    it. Returns true when it is there. */
function swoopTo(creature, seconds, [x, y, z], speed) {
  const dx = x - creature.x;
  const dy = y - creature.y;
  const dz = z - creature.z;
  const distance = Math.hypot(dx, dy, dz);
  const step = Math.min(distance, speed * seconds);
  if (Math.hypot(dx, dz) > 0.5) {
    turnToward(creature, Math.atan2(dx, dz), seconds * 2.5);
  }
  if (distance > 0.01) {
    creature.x += (dx / distance) * step;
    creature.y += (dy / distance) * step;
    creature.z += (dz / distance) * step;
  }
  if (Math.hypot(dx, dz) > 45) {
    creature.y = Math.max(creature.y, groundHeight(creature.x, creature.z) + OVER_GROUND);
  }
  creature.speed = creature.kind.speed;
  creature.stride += step;
  return distance < 1.5;
}

/** What the Flugsaurier does in each state. Returns the next state, or null to stay in it. */
const HUNT_STATES = {
  /** It circles over the meadows and looks for a guinea pig. */
  circling(creature, seconds, time) {
    const { hunt } = creature;
    flyAround(creature, seconds, time);
    if (time < hunt.nextHunt) {
      return null;
    }
    hunt.prey = guineaPigFor(creature);
    if (hunt.prey === null) {
      hunt.nextHunt = time + CIRCLE_FIRST;
      return null;
    }
    hunt.nextHunt = time + lerp(...HUNT_EVERY, hunterRandom());
    return 'diving';
  },

  /** Down to the guinea pig. */
  diving(creature, seconds) {
    const { prey } = creature.hunt;
    if (!canBeCaught(prey)) {
      return 'returning';
    }
    if (!swoopTo(creature, seconds, [prey.x, prey.y + CLAWS_BELOW, prey.z], DIVE_SPEED)) {
      return null;
    }
    beCaught(prey, creature);                                                 // see guinea.js
    return 'carrying';
  },

  /** With the guinea pig in its claws to its nest. */
  carrying(creature, seconds, time) {
    const { hunt } = creature;
    if (!swoopTo(creature, seconds, seatInNest(hunt), CARRY_SPEED)) {
      return null;
    }
    loseGuineaPig(hunt.prey, time);
    return 'nesting';
  },

  /** It was hit by the airplane: without a guinea pig to its nest, as fast as it can. */
  fleeing(creature, seconds) {
    const isThere = swoopTo(creature, seconds, seatInNest(creature.hunt), HOMEWARD_SPEED);
    return isThere ? 'nesting' : null;
  },

  /** It rests in its nest. */
  nesting(creature, seconds, time) {
    const { hunt } = creature;
    const [x, y, z] = seatInNest(hunt);
    const share = Math.min(1, seconds * 4);
    Object.assign(creature, { x: lerp(creature.x, x, share), y: lerp(creature.y, y, share),
      z: lerp(creature.z, z, share), speed: 0 });
    turnToward(creature, hunt.nest.heading, seconds * 2.5);
    hunt.leavesAt ??= time + lerp(...NEST_REST, hunterRandom());
    if (time < hunt.leavesAt) {
      return null;
    }
    hunt.leavesAt = null;
    return 'returning';
  },

  /** Back to its circle over the meadows, then on as before. */
  returning(creature, seconds, time) {
    const { x, z } = circlePlace(creature, time);
    const y = Math.max(0, groundHeight(x, z)) + creature.kind.height;
    if (!swoopTo(creature, seconds, [x, y, z], HOMEWARD_SPEED)) {
      return null;
    }
    creature.hunt.nextHunt = Math.max(creature.hunt.nextHunt, time + CIRCLE_FIRST);
    return 'circling';
  },
};

/** At the start it circles over the meadow that belongs to its nest. */
function startHunting(creature, time) {
  const number = creature.number % nestPeaks.length;
  [creature.homeX, creature.homeZ] = HUNT_GROUNDS[number];
  creature.hunt = { state: 'circling',
    nextHunt: time + lerp(CIRCLE_FIRST, HUNT_EVERY[1], hunterRandom()),
    prey: null, nest: nestPeaks[number], leavesAt: null,
    side: creature.number < nestPeaks.length ? -1 : 1 };
  const { x, z } = circlePlace(creature, time);
  Object.assign(creature, { x, z, y: groundHeight(x, z) + creature.kind.height, flying: 1 });
}

/** For every update of a Flugsaurier, see HUNT_STATES. */
function movePterosaur(creature, seconds, time) {
  if (creature.hunt === undefined) {
    startHunting(creature, time);
  }
  const { hunt } = creature;
  // It leans into the curve while it circles, and in its nest it folds its wings
  const lean = hunt.state === 'circling' ? 0.3 * creature.direction : 0;
  creature.tilt = approach(creature.tilt ?? 0, lean, seconds * 0.5);
  creature.flying = approach(creature.flying, hunt.state === 'nesting' ? 0 : 1, seconds * 1.2);
  const { x, y, z } = creature;
  hunt.state = HUNT_STATES[hunt.state](creature, seconds, time) ?? hunt.state;
  // So fast it flies, for who aims at it (plane.js)
  const each = 1 / Math.max(seconds, 0.001);
  creature.velocity = [(creature.x - x) * each, (creature.y - y) * each, (creature.z - z) * each];
}

/** A shot of the airplane has hit it: it drops its guinea pig and flees to its nest. From there it
    tries again later. */
function driveOff(creature, time) {
  const { hunt } = creature;
  creature.hurtAt = time;                                                     // it shakes
  if (hunt.state === 'carrying') {
    dropGuineaPig(hunt.prey);                                                 // see guinea.js
  }
  if (hunt.state !== 'nesting') {
    hunt.state = 'fleeing';
  }
}

WAYS.pterosaur = movePterosaur;
RETURNS.pterosaur = (creature) => {
  Object.assign(creature.hunt, { state: 'nesting', prey: null, leavesAt: null });
};
