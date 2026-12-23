/*
 * Boats lie at the shores of both lakes and along the coast. With space (or the jump button) the
 * player gets into a boat near her, and out of it again. It goes where one looks while W is
 * pressed, like the T-Rex when she rides it. The Sepia attacks boats that come too near: it holds
 * the boat with its arms and shakes it. After three blows the boat sinks, and that costs a heart.
 * She can drive the Sepia away with her sword or flee, it follows a boat only for a while.
 */
'use strict';

const BOAT_SPEED = [5, 7.5];      // meters per second: rowing, rowing fast
const BOARDING = 3.6;             // meters: so near she can get into a boat
const BOAT_DRAFT = 0.5;           // meters of water a boat needs
const SEAT_BELOW = 0.6;           // so far below the water line her feet would be if she stood
const BOAT_LOST = 180;            // seconds: a boat left somewhere is then back at its place
const SEPIA_NOTICE = 20;          // meters: a boat so near is attacked
const SEPIA_SPEED = 3.8;          // meters per second when it follows a boat
const SEPIA_PAUSE = 2;            // seconds between two blows
const BOAT_BLOWS = 3;             // so many blows a boat bears


// ----- The boat -----

/** A wooden boat like a half moon, as in the drawing of the Sepia: with planks, benches, a mast
    and a red flag that waves. */
function addBoat(figure, boat) {
  const wood = figure.shapes(boat, 'wood');
  const long = 1.35;
  const planks = 6;
  wood.sheet(28, 24, '#8a5530', {
    at: (u, v) => {
      const along = 2 * u - 1;
      const wide = 0.62 * Math.sqrt(Math.max(0, 1 - along ** 4)) + 0.015;
      const deep = 0.56 * (1 - 0.75 * along ** 2);
      const edge = 0.16 + 0.42 * along ** 2;              // both ends point up
      const round = v * Math.PI / 2;
      return [Math.sin(round) * wide, edge - deep * (Math.max(0, Math.cos(round)) ** 0.75),
        along * long];
    },
    thick: () => 0.022,
    paint: (u, v, color) => {
      const row = (v + 1) * planks;
      const seam = smoothstep(0.12, 0.04, Math.abs(row - Math.round(row)));
      color.multiplyScalar(0.8 + 0.35 * hash(Math.floor(row), Math.floor(u * 4), 6));
      color.multiplyScalar(1 - 0.5 * seam);
    },
  });
  const rim = (side) => {
    const points = [];
    for (let k = 0; k <= 12; k += 1) {
      const along = lerp(-1, 1, k / 12);
      const wide = 0.62 * Math.sqrt(Math.max(0, 1 - along ** 4)) + 0.015;
      points.push([side * wide, 0.17 + 0.42 * along ** 2, along * long]);
    }
    return points;
  };
  wood.tube(rim(-1), 0.035, '#5a3418', 0.035);
  wood.tube(rim(1), 0.035, '#5a3418', 0.035);
  for (const z of [-0.6, 0.62]) {
    wood.softBox(1.02, 0.04, 0.2, 0.015, '#a87444', [0, 0.1, z]);
  }
  wood.softBox(0.62, 0.03, 1.15, 0.01, '#9a6438', [0, -0.24, 0]);
  for (const end of [-1, 1]) {
    // The posts at both ends, where the planks meet
    wood.tube([[0, 0.36, end * (long - 0.03)], [0, 0.52, end * long],
      [0, 0.72, end * (long + 0.04)]], 0.045, '#5a3418', 0.03);
  }
  wood.tube([[0, -0.3, 0.1], [0.01, 0.7, 0.1], [0, 1.72, 0.1]], 0.045, '#6a4020', 0.03);
  wood.feel = 'metal';
  wood.ball(0.05, '#ffd23a', [0, 1.76, 0.1]);
  // The flag bends along two bones
  const flag = figure.bone('flag', [0, 1.5, 0.1], boat);
  const flagEnd = figure.bone('flagEnd', [0.34, 1.5, 0.1], flag);
  moves(flag, 'wave', 'y', 0.22, 0, 3.2);
  moves(flagEnd, 'wave', 'y', 0.4, -1.2, 3.2);
  const cloth = figure.bentShapes([flag, flagEnd], (x) => x / 0.34, 'cloth');
  cloth.sheet(12, 6, '#e8262d', {
    at: (u, v) => [0.03 + 0.68 * u, 1.49 + v * 0.2 * (1 - u), 0.1 + 0.02 * Math.sin(u * 7)],
    thick: () => 0.005,
    paint: (u, v, color) => {
      color.multiplyScalar(0.85 + 0.2 * Math.sin(u * 7));
    },
  });
}

/** Two oars that lie on the rim and swing while the boat goes on. */
function addOars(figure, boat) {
  for (const side of [-1, 1]) {
    const oar = figure.bone('oar', [side * 0.6, 0.2, -0.12], boat);
    moves(oar, 'walk', 'y', 0.42 * side, 0);
    const wood = figure.shapes(oar, 'wood');
    wood.limb(0.022, [side * 0.16, 0.34, -0.12], [side * 1.42, -0.2, -0.12], '#b98450');
    wood.softBox(0.34, 0.015, 0.13, 0.007, '#d8a868', [side * 1.5, -0.235, -0.12],
      [0, 0, -side * 0.4]);
  }
}

/** An invisible lid on the boat. It is drawn after the boat and before the water, and hides the
    water behind it: so nobody sees the lake inside the boat. */
function buildLid() {
  const lid = new Shapes();
  lid.sheet(12, 4, BLACK, {
    at: (u, v) => {
      const along = 2 * u - 1;
      const wide = 0.6 * Math.sqrt(Math.max(0, 1 - along ** 4));
      return [v * wide, 0.12 + 0.4 * along ** 2, along * 1.33];
    },
    thick: () => 0.004,
  });
  const mesh = new THREE.Mesh(lid.finish(), new THREE.MeshBasicMaterial({ colorWrite: false }));
  mesh.renderOrder = 1;
  return mesh;
}

/** Looks to +z, y = 0 is the surface of the water. */
function buildBoat(variant, isNear) {
  const figure = new Figure(isNear);
  const boat = figure.bone('boat', [0, 0, 0]);
  moves(boat, 'wave', 'x', 0.03, 0, 1.2);
  addBoat(figure, boat);
  addOars(figure, boat);
  const group = figure.finish(0);
  group.add(buildLid());
  return group;
}

const waterDepth = (x, z) => waterLevel(x, z) - groundHeight(x, z);

/** The shores with a boat: from the middle x, z in this direction, for lakes from the inside, for
    the coast from the sea. The first one is the beach in the south of the start. */
const BOAT_SHORES = [
  { x: 30, z: 900, angle: Math.PI / 2, isSea: true },
  ...[0.9, 2.6, 5.2].map((angle) => ({ x: LAKES[1].x, z: LAKES[1].z, angle })),
  ...[0.6, 3.4].map((angle) => ({ x: LAKES[0].x, z: LAKES[0].z, angle })),
  ...[0.11, 0.51, 0.9, 1.96, 2.71, -3.12, -2.29].map((angle) => ({ x: 0, z: 0, angle,
    isSea: true })),
];

/** The shallow water at a shore, in a direction from the middle x, z: { x, z, heading }, or null
    if the land behind it is too steep to walk there. heading: to the open water. */
function shallowPlace({ x, z, isSea }, angle) {
  const [from, to, step] = isSea ? [1700, 300, -0.5] : [20, 300, 0.5];
  const at = (out) => [x + Math.cos(angle) * out, z + Math.sin(angle) * out];
  for (let out = from; out !== to; out += step) {
    if (waterDepth(...at(out)) < 0.9) {
      const [landX, landZ] = at(out + step * 24);
      const [placeX, placeZ] = at(out - step);
      const toWater = isSea ? angle : angle + Math.PI;
      const isFlat = isDry(landX, landZ) && steepness(landX, landZ) < 0.1;
      return isFlat ? { x: placeX, z: placeZ,
        heading: Math.atan2(Math.cos(toWater), Math.sin(toWater)) } : null;
    }
  }
  return null;
}

/** Where the boat with this number lies: at its shore, or a little beside it, where it is flat. */
function boatPlace(number) {
  const shore = BOAT_SHORES[number % BOAT_SHORES.length];
  for (let aside = 0; aside < 0.6; aside += 0.03) {
    const place = shallowPlace(shore, shore.angle + aside)
      ?? shallowPlace(shore, shore.angle - aside);
    if (place !== null) {
      return place;
    }
  }
  return null;
}

/** Every boat begins at its shore. false if there is no flat place for it. */
function moorBoat(creature, number) {
  const place = boatPlace(number);
  if (place === null) {
    return false;
  }
  Object.assign(creature, { homeX: place.x, homeZ: place.z, homeHeading: place.heading,
    usedAt: -Infinity, blows: 0, shaking: 0 });
  RETURNS.boat(creature);
  return true;
}

RETURNS.boat = (creature) => {
  const { homeX, homeZ, homeHeading } = creature;
  Object.assign(creature, { x: homeX, z: homeZ, y: waterLevel(homeX, homeZ), heading: homeHeading,
    blows: 0, shaking: 0 });
};

/** For every update of a boat: it rocks on the water. A boat that she left somewhere is back at
    its shore after a while, when nobody sees it. */
function rockBoat(creature, seconds, time) {
  creature.shaking = Math.max(0, creature.shaking - seconds);
  const rough = 0.03 + 0.3 * Math.min(1, creature.shaking);
  creature.y = waterLevel(creature.x, creature.z) + 0.03 * Math.sin(time * 1.6 + creature.seed);
  creature.tilt = rough * Math.sin(time * lerp(1.3, 9, Math.min(1, creature.shaking)));
  if (player.boat === creature) {
    creature.usedAt = time;
    return;
  }
  creature.speed = 0;
  if (time - creature.usedAt > BOAT_LOST && !creature.isSeen) {
    RETURNS.boat(creature);
  }
}

WAYS.boat = rockBoat;


// ----- She gets in, rows and gets out -----

/** The nearest boat that she can get into, or null. */
function boatNear() {
  let best = null;
  let bestDistance = BOARDING;
  for (const creature of creatures) {
    const distance = Math.hypot(creature.x - player.x, creature.z - player.z);
    if (creature.kind.way === 'boat' && creature.fallen === null && distance < bestDistance) {
      best = creature;
      bestDistance = distance;
    }
  }
  return best;
}

/** She gets into a boat near her. Returns false if there is none. */
function boardBoat() {
  const boat = boatNear();
  if (boat === null) {
    return false;
  }
  player.boat = boat;
  sitInBoat(boat);
  return true;
}

/** She sits on the bench in the back of the boat. */
function sitInBoat(boat) {
  Object.assign(player, { x: boat.x - Math.sin(boat.heading) * 0.78,
    z: boat.z - Math.cos(boat.heading) * 0.78, y: boat.y - SEAT_BELOW, heading: boat.heading,
    speed: 0, fallSpeed: 0, isOnGround: true, isSwimming: false, cave: null });
}

/** She gets out: onto the shore if it is near, else into the water beside the boat. */
function leaveBoat() {
  const { boat } = player;
  player.boat = null;
  let place = { x: boat.x + Math.cos(boat.heading) * 1.7,
    z: boat.z - Math.sin(boat.heading) * 1.7 };
  let shallowest = Infinity;
  for (let k = 0; k < 16; k += 1) {
    const angle = (k / 16) * Math.PI * 2;
    const x = boat.x + Math.cos(angle) * 4.5;
    const z = boat.z + Math.sin(angle) * 4.5;
    const depth = waterDepth(x, z);
    if (depth < 0.8 && depth > -1.5 && Math.abs(depth) < shallowest) {
      shallowest = Math.abs(depth);
      place = { x, z };
    }
  }
  Object.assign(player, place, { y: Math.max(groundHeight(place.x, place.z),
    waterLevel(place.x, place.z) - SWIM_DEPTH), isOnGround: true, fallSpeed: 0 });
}

/** Can the boat go there? Only where the water is deep enough, and not up a waterfall. */
function canFloat(boat, x, z) {
  const way = Math.hypot(x - boat.x, z - boat.z);
  const isUphill = waterLevel(x, z) - waterLevel(boat.x, boat.z) > 0.25 * way + 0.02;
  return waterDepth(x, z) > BOAT_DRAFT && !isUphill;
}

/** For every picture while she sits in a boat: her keys or the stick steer it, the river carries
    it along, and rocks and creatures are in its way. */
function rowBoat(seconds, command, cameraAngle) {
  const { boat } = player;
  if (command.wantsBoard) {
    leaveBoat();
    return;
  }
  const goal = wantedHeading(command, cameraAngle);
  let wanted = 0;
  if (goal !== null) {
    turnToward(boat, goal, seconds * 1.7);
    const strength = Math.min(1, Math.hypot(command.forward, command.right));
    wanted = (command.isRunning ? BOAT_SPEED[1] : BOAT_SPEED[0]) * strength;
  }
  if (boat.heldBy) {
    wanted *= 0.2;                                      // the Sepia holds it
  }
  boat.speed = lerp(boat.speed, wanted, Math.min(1, seconds * 1.6));
  let stepX = Math.sin(boat.heading) * boat.speed * seconds;
  let stepZ = Math.cos(boat.heading) * boat.speed * seconds;
  const river = riverAt(boat.x, boat.z);
  if (river !== null && river.distance < river.width / 2 && lakeAt(boat.x, boat.z) === null) {
    stepX += river.flowX * RIVER_PULL * 1.6 * seconds;
    stepZ += river.flowZ * RIVER_PULL * 1.6 * seconds;
  }
  // Along the shore it slides on
  const { x, z } = boat;
  if (canFloat(boat, x + stepX, z + stepZ)) {
    Object.assign(boat, { x: x + stepX, z: z + stepZ });
  } else if (canFloat(boat, x + stepX, z)) {
    boat.x = x + stepX;
  } else if (canFloat(boat, x, z + stepZ)) {
    boat.z = z + stepZ;
  } else {
    boat.speed *= 0.8;
  }
  pushOutOfObstacles(boat, 0.9);
  const distance = Math.hypot(boat.x, boat.z);
  if (distance > SEA_LIMIT) {
    boat.x *= SEA_LIMIT / distance;
    boat.z *= SEA_LIMIT / distance;
  }
  boat.stride += boat.speed * seconds;
  sitInBoat(boat);
}


// ----- The Sepia attacks boats -----

/** For every update of a creature that swims around: the Sepia looks for boats. */
function swimAround(creature, seconds, time) {
  if (creature.kind.attacksBoats) {
    const isNear = isPlayerThere() && player.boat !== null && creature.isSeen
      && Math.hypot(player.boat.x - creature.x, player.boat.z - creature.z) < SEPIA_NOTICE;
    const boat = isNear ? player.boat : null;
    const area = { x: creature.homeX, z: creature.homeZ, reach: creature.kind.roam * 1.3 };
    if (staysOnHunt(creature, boat, seconds, time, area)) {
      attackBoat(creature, boat, seconds, time);
      return;
    }
    letBoatGo(creature);
    creature.grabbing = approach(creature.grabbing ?? 0, 0, seconds * 1.5);
  }
  walkAround(creature, seconds);
}

WAYS.swim = swimAround;

function letBoatGo(creature) {
  if (creature.held) {
    creature.held.heldBy = null;
    creature.held = null;
  }
}

/** It swims to the boat, dives below it, holds it with its arms and shakes it. */
function attackBoat(creature, boat, seconds, time) {
  const dx = boat.x - creature.x;
  const dz = boat.z - creature.z;
  const distance = Math.hypot(dx, dz);
  const isStruck = time - creature.hurtAt < 2;          // her sword drives it off for a moment
  if (isStruck || distance > 1.4) {
    letBoatGo(creature);
    creature.grabbing = approach(creature.grabbing ?? 0, 0, seconds * 2);
    creature.y = approach(creature.y, creature.kind.depth, seconds);
    const speed = isStruck ? -1.5 : SEPIA_SPEED;
    turnToward(creature, Math.atan2(dx, dz), seconds * 3);
    const step = Math.min(distance, speed * seconds) / Math.max(0.01, distance);
    if (waterDepth(creature.x + dx * step, creature.z + dz * step) > 1.6) {
      creature.x += dx * step;
      creature.z += dz * step;
    }
    creature.speed = SEPIA_SPEED;
    creature.stride += SEPIA_SPEED * seconds;
    return;
  }
  // Below the boat, its arms close around the rim
  if (creature.held !== boat) {
    creature.held = boat;
    boat.heldBy = creature;
    creature.nextBlow = time + SEPIA_PAUSE;
  }
  creature.huntTime = 0;
  creature.speed = 0;
  creature.grabbing = approach(creature.grabbing ?? 0, 1, seconds * 1.6);
  creature.x = lerp(creature.x, boat.x, Math.min(1, seconds * 5));
  creature.z = lerp(creature.z, boat.z, Math.min(1, seconds * 5));
  creature.y = approach(creature.y, -0.1, seconds * 1.5);
  turnToward(creature, boat.heading, seconds * 4);
  if (time >= creature.nextBlow) {
    creature.nextBlow = time + SEPIA_PAUSE;
    shakeBoat(creature, boat, time);
  }
}

/** One blow: water splashes. The third one sinks the boat, and that costs a heart. */
function shakeBoat(creature, boat, time) {
  boat.blows += 1;
  boat.shaking = 1.2;
  player.bumped = 0;
  for (const side of [-1, 1]) {
    addSparks('water', boat.x + Math.cos(boat.heading) * side, boat.y + 0.3,
      boat.z - Math.sin(boat.heading) * side, 12, 2.6);
  }
  if (boat.blows >= BOAT_BLOWS) {
    letBoatGo(creature);
    creature.restUntil = time + HUNT_REST;
    fallOver(boat);                                // she falls into the water, see fight.js
    hitPlayer(time, 'sepia');
  }
}
