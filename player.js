/*
 * How the player moves: she walks, runs, jumps and swims, bounces off trees and stones, and the
 * camera follows her. One can look around freely while she walks: her way only changes when the
 * keys or the stick change. Her figure is in girl.js; keys, mouse and fingers are read in
 * controls.js.
 */
'use strict';

const WALK_SPEED = 4.2;       // meters per second
const RUN_SPEED = 8;
const SWIM_SPEED = 2.6;
const JUMP_SPEED = 6.5;
const GRAVITY = 18;
const SWIM_DEPTH = 1.05;      // in deeper water she swims, her head above the surface
const STEEPEST = 1.25;        // she cannot walk up slopes that rise more than this per meter
const SEA_LIMIT = 2050;       // farther from the middle of the island the sea pushes her back
const BODY_RADIUS = 0.35;     // she keeps so far away from trees, stones and creatures
const WALL_ROOM = 0.8;        // meters: at least so far from a wall she ends up after a whip
/** How many hits of a kind cost one heart, and how many seconds a hit is remembered:
    fireballs, acid, lightning of the Blitzmenschen (never forgotten), lightning and lava of the
    Bossdrache. This is the medium game, see hitPlayer() for the easy and the hard one. */
const HIT_RULES = {
  fire: { hits: 3, memory: 30 }, acid: { hits: 2, memory: 30 },
  lightning: { hits: 2, memory: Infinity }, dragonBolt: { hits: 2, memory: 30 },
  lava: { hits: 1, memory: Infinity }, whip: { hits: 1, memory: Infinity },
  bite: { hits: 1, memory: Infinity }, spear: { hits: 1, memory: Infinity },
  claw: { hits: 5, memory: Infinity }, plant: { hits: 1, memory: Infinity },
  spiderBite: { hits: 3, memory: 20 }, sepia: { hits: 1, memory: Infinity },
  mummy: { hits: 1, memory: Infinity },
};
const RIVER_PULL = 1.3;       // meters per second: the river carries her when she swims in it


// ----- Moving -----

const player = {
  figure: null,
  x: START.x, y: 0, z: START.z,         // she starts at the south end of the meadow
  heading: START.heading,               // she looks to the north, toward the mountains
  fallSpeed: 0,
  isOnGround: true,
  isSwimming: false,
  cave: null,                           // the cave she is in, or null
  stride: 0,                            // for the steps of the legs
  speed: 0,
  hearts: 5,
  hits: { fire: [], acid: [], lightning: [], dragonBolt: [], lava: [], whip: [], bite: [],
    spear: [], claw: [], plant: [], spiderBite: [], sepia: [],
    mummy: [] },                                                // when she was hit, in seconds
  caught: null,                         // the carnivorous plant that holds her, see plant.js
  caughtAt: 0,
  hasSword: false,
  meat: 0,                              // legs of meat she carries, for the T-Rex (trex.js)
  dandelions: 0,                        // for the guinea pigs (guinea.js)
  riding: null,                         // the horse or the T-Rex she rides on, or null
  knowsHorses: false,                   // she was told how to get onto a horse, see ride.js
  flung: null,                          // flying after a whip: { speedX, speedZ }, see dino.js
  dizzy: 0,                             // seconds in which she cannot walk after a crash
  inkedUntil: 0,                        // so long she sees nothing but ink, see tinti.js
  burnsAgainAt: 0,                      // lava does not cost her a heart before, see volcano.js
  strikeAt: null,                       // when the stroke with her sword began, see fight.js
  hasStruck: false,                     // has the blade already hit in this stroke?
  sleep: null,                          // all hearts gone: until she wakes up, see fight.js
  boat: null,                           // the boat she sits in, see boats.js
  plane: null,                          // the plane she flies, see plane.js
  dive: null,                           // under water: { nose: how steeply she swims up or down }
  diveHintAt: 0,                        // then she is told again how to dive, see dive.js
  pushX: 0,                             // a short push to the side after she bumped into a tree
  pushZ: 0,
  bumped: 0,                            // seconds since the bump, for her little startle
  wayAngle: null,                       // the view when the keys or the stick were pressed
  wayKeys: '',
};

/** Puts her on the ground at the start, with a leg of meat in her right hand that is only
    seen while she carries meat (see trex.js), and a sword in her left hand while she has one. */
function placePlayer(scene) {
  player.figure = buildPlayer();
  const meat = new THREE.Mesh(meatShape(), FIGURE_MATERIAL);
  meat.name = 'meatInHand';
  meat.position.set(0.03, -0.07, 0.1);
  meat.rotation.set(-0.5, 0, 0.62);
  player.figure.getObjectByName('rightHand').add(meat);
  // And a sword in her left hand, while she has one (see swords.js)
  const sword = new THREE.Mesh(swordShape(), FIGURE_MATERIAL);
  sword.name = 'swordInHand';
  sword.position.set(-0.035, -0.06, 0.02);
  sword.rotation.set(-1.75, 0, -0.62);
  player.figure.getObjectByName('leftHand').add(sword);
  player.y = groundHeight(player.x, player.z);
  scene.add(player.figure);
}

/** Can she go from here to there? Not up a wall, not through the wall of a cave. */
function canStep(fromX, fromZ, toX, toZ) {
  const before = floorAt(fromX, player.y, fromZ);
  const after = floorAt(toX, player.y, toZ);
  if (before.cave !== null && after.cave === null && player.y < groundHeight(toX, toZ) - 1.5) {
    return false;                       // the wall of a cave
  }
  if (before.cave !== null && beyondLavaWall(toX, toZ) > -0.5) {
    return false;                       // see volcano.js
  }
  const rise = after.height - before.height;
  const length = Math.hypot(toX - fromX, toZ - fromZ);
  const isInWater = after.cave === null && after.height < waterLevel(toX, toZ) - SWIM_DEPTH;
  return isInWater || rise <= STEEPEST * length + 0.05 || !player.isOnGround;
}

/** Moves her by stepX, stepZ if the ground allows it, else only along x or z: so she slides
    along walls. */
function stepAlong(stepX, stepZ) {
  const { x, z } = player;
  if (canStep(x, z, x + stepX, z + stepZ)) {
    player.x += stepX;
    player.z += stepZ;
  } else if (canStep(x, z, x + stepX, z)) {
    player.x += stepX;
  } else if (canStep(x, z, x, z + stepZ)) {
    player.z += stepZ;
  }
}

/** Would something solid push her away from this place? */
function isPushedAway(x, y, z) {
  const spot = { x, y, z };
  pushOutOfCreatures(spot, BODY_RADIUS);                         // see creatures.js
  pushOutOfObstacles(spot, BODY_RADIUS);                         // see obstacles.js
  return Math.hypot(spot.x - x, spot.z - z) > 0.05;
}

/** Has she just got into something solid, although she was free before? before: { x, z }. If she
    was in it before, it has moved into her, and she may go out of its way. */
function hasGotInto(before) {
  const { x, y, z } = player;
  if (isInStone(x, y, z)) {
    return !isInStone(before.x, y, before.z);
  }
  return isPushedAway(x, y, z) && !isPushedAway(before.x, y, before.z);
}

/** One step on foot or swimming. Nothing solid lets her through: trees, stones, creatures and the
    walls of caves push her back. Between two of them she stays where she was. */
function walkStep(stepX, stepZ) {
  // In short pieces, so that she does not jump over anything when the pictures come slowly
  const pieces = Math.max(1, Math.ceil(Math.hypot(stepX, stepZ) / 0.2));
  for (let k = 0; k < pieces; k += 1) {
    const before = { x: player.x, z: player.z };
    stepAlong(stepX / pieces, stepZ / pieces);
    pushOutOfCreatures(player, BODY_RADIUS);
    const hit = pushOutOfObstacles(player, BODY_RADIUS);
    if (hit.isHit) {
      bounceOff(hit);
    }
    keepInsideCave();
    if (hasGotInto(before)) {
      Object.assign(player, before);
    }
  }
}

/** The direction in which she wants to walk, or null. The keys and the stick count from the view
    at the moment they were pressed: looking around later does not change her way. */
function wantedHeading(command, cameraAngle) {
  const { forward, right, wayKeys } = command;
  if (Math.hypot(forward, right) <= 0.05) {
    player.wayAngle = null;
    return null;
  }
  if (player.wayAngle === null || wayKeys !== player.wayKeys) {
    player.wayAngle = cameraAngle;
    player.wayKeys = wayKeys;
  }
  return player.wayAngle + Math.atan2(-right, forward);
}

/** After she ran into a tree or a stone: a little push back and to the side, so that she goes
    past it in the same direction. */
function bounceOff(hit) {
  const length = Math.hypot(hit.x, hit.z);
  if (length < 0.001 || player.speed < 1) {
    return;
  }
  const outX = hit.x / length;
  const outZ = hit.z / length;
  const wayX = Math.sin(player.heading);
  const wayZ = Math.cos(player.heading);
  if (wayX * outX + wayZ * outZ > -0.25) {
    return;                             // only grazed it: she just slides along
  }
  // To the side that is nearer to her way, to the right if she hit it right in the middle
  let sideX = -outZ;
  let sideZ = outX;
  if (sideX * wayX + sideZ * wayZ < -0.05) {
    sideX = -sideX;
    sideZ = -sideZ;
  }
  player.pushX = sideX * 2.6 + outX * 1.4;
  player.pushZ = sideZ * 2.6 + outZ * 1.4;
  player.bumped = 0;
}

/** She is thrown away, speedX and speedZ in meters per second, by the whip of a Dunkeldino
    (dino.js) or the bite of a Puschel (puschel.js). She flies until she crashes into something.
    costsHeart: false for the harmless Puschel. */
function flingPlayer(speedX, speedZ, costsHeart = true) {
  if (player.riding !== null) {
    mountOrDismount();                  // first down from what she rides
  }
  // safe: the last place of her way where she does not stick in a wall, see leaveWall()
  player.flung = { speedX, speedZ, costsHeart, safe: { x: player.x, z: player.z } };
  player.fallSpeed = 6;
  player.isOnGround = false;
  player.speed = 0;
}

/** Is a wall so near to her at x, y, z: the wall of a cave, or a slope that is as high? */
function isAtWall(x, y, z) {
  for (let k = 0; k < 8; k += 1) {
    const angle = (k / 8) * Math.PI * 2;
    const besideX = x + Math.sin(angle) * WALL_ROOM;
    const besideZ = z + Math.cos(angle) * WALL_ROOM;
    const inCave = player.cave === null ? null : findInCave(besideX, besideZ);
    if (inCave === null) {
      if (groundHeight(besideX, besideZ) > y + 0.9) {
        return true;
      }
    } else if (wallShare(inCave, besideX, besideZ, Math.max(0, y - inCave.floor) + 1) > 1) {
      return true;
    }
  }
  return false;
}

/** A short piece of her flight. She does not get into anything solid or into a slope: then she
    stays where she was, and this is a crash. Returns true for a crash. */
function flyPiece(stepX, stepZ) {
  const before = { x: player.x, z: player.z };
  stepAlong(stepX, stepZ);
  keepInsideCave();
  pushOutOfCreatures(player, BODY_RADIUS);
  let isCrash = pushOutOfObstacles(player, BODY_RADIUS).isHit;
  const ground = floorAt(player.x, player.y + 0.5, player.z);
  if (ground.height > player.y + 0.8 || hasGotInto(before)) {
    Object.assign(player, before);
    isCrash = true;
  }
  player.cave = floorAt(player.x, player.y + 0.5, player.z).cave;
  return isCrash;
}

/** At the end of her flight she must not stick in a wall: else she is at the last free place of
    her way, as if she had bounced off. */
function leaveWall(safe) {
  // She may still be in the air: what counts is where she comes down
  const below = floorAt(player.x, player.y + 0.5, player.z).height;
  if (!isAtWall(player.x, below, player.z)) {
    return;
  }
  Object.assign(player, safe);
  const ground = floorAt(player.x, player.y + 0.5, player.z);
  Object.assign(player, { y: ground.height, cave: ground.cave, fallSpeed: 0, isOnGround: true });
}

/** Flying after a whip. She crashes into a tree, a stone, the wall of a cave or onto the
    ground, and that costs a heart. Into water she falls softly. */
function flyAfterWhip(seconds) {
  const { flung } = player;
  if (flung.face !== undefined) {
    // From the blow of a Dunkeldino on she looks back at where it struck, see dino.js
    player.heading = Math.atan2(flung.face.x - player.x, flung.face.z - player.z);
  }
  const stepX = flung.speedX * seconds;
  const stepZ = flung.speedZ * seconds;
  const wanted = Math.hypot(stepX, stepZ);
  const fromX = player.x;
  const fromZ = player.z;
  // In short pieces, so that she does not fly through anything
  const pieces = Math.max(1, Math.ceil(wanted / 0.2));
  let isCrash = false;
  for (let k = 0; k < pieces && !isCrash; k += 1) {
    isCrash = flyPiece(stepX / pieces, stepZ / pieces);
    const floor = floorAt(player.x, player.y + 0.5, player.z).height;
    if (!isAtWall(player.x, floor, player.z)) {
      flung.safe = { x: player.x, z: player.z };
    }
  }
  const moved = Math.hypot(player.x - fromX, player.z - fromZ);
  isCrash ||= moved < wanted * 0.5;
  player.fallSpeed -= GRAVITY * seconds;
  player.y += player.fallSpeed * seconds;
  const ground = floorAt(player.x, player.y + 0.5, player.z);
  const isInWater = ground.cave === null && ground.height < waterLevel(player.x, player.z) - 0.5;
  let isSoftLanding = false;
  if (player.y <= ground.height) {
    player.y = ground.height;
    isCrash = !isInWater;
    isSoftLanding = isInWater;
  }
  if (isCrash || isSoftLanding) {
    player.flung = null;
    leaveWall(flung.safe);
    // In the hard game the blow counts even if she falls softly
    if (flung.costsHeart && (isCrash || game.difficulty === 'hard')) {
      hitPlayer(game.time, 'whip');
    }
  }
  if (isCrash) {
    player.dizzy = 0.8;
    player.fallSpeed = Math.min(player.fallSpeed, 0);
  }
}

/** forward, right: from -1 to 1, relative to the view. cameraAngle: where the camera looks. */
function movePlayer(seconds, command, cameraAngle) {
  if (player.sleep !== null) {
    sleepAndWakeUp(seconds);                      // see fight.js
    return;
  }
  if (player.caught !== null) {
    holdInPlant(command, game.time);              // see plant.js
    return;
  }
  if (player.plane !== null) {
    flyPlane(seconds, command);                   // see plane.js
    return;
  }
  if (command.wantsStrike) {
    startStrike(game.time, cameraAngle);          // see fight.js
  }
  if (command.wantsThrow) {
    throwMeat(cameraAngle);                       // see trex.js
  }
  if (player.flung !== null) {
    flyAfterWhip(seconds);
    return;
  }
  if (player.boat !== null) {
    rowBoat(seconds, command, cameraAngle);       // see boats.js
    return;
  }
  // Jumping near a horse or a tame T-Rex gets her onto it, jumping again down from it. Near a boat
  // or the airplane she gets into it
  if (command.wantsBoard && player.isOnGround && player.dive === null
      && (mountOrDismount() || boardBoat() || boardPlane())) {
    return;
  }
  if (player.riding !== null) {
    rideOn(seconds, command, cameraAngle, game.time);           // see ride.js
    return;
  }
  if (player.dive !== null || mayDive(command, game.time)) {
    swimUnderWater(seconds, command);                           // see dive.js
    return;
  }
  player.dizzy = Math.max(0, player.dizzy - seconds);
  const isRunning = command.isRunning;
  const wantsJump = command.wantsJump && player.dizzy === 0;
  const goal = player.dizzy > 0 ? null : wantedHeading(command, cameraAngle);
  let speed = 0;
  if (goal !== null) {
    // Turn toward where she walks
    let turn = goal - player.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    player.heading += turn * Math.min(1, seconds * 10);
    const strength = Math.min(1, Math.hypot(command.forward, command.right));
    speed = (player.isSwimming ? SWIM_SPEED : isRunning ? RUN_SPEED : WALK_SPEED) * strength;
  }
  player.speed = lerp(player.speed, speed, Math.min(1, seconds * 8));

  // The step, a push after a bump, and in the river the water that carries her
  let stepX = (Math.sin(player.heading) * player.speed + player.pushX) * seconds;
  let stepZ = (Math.cos(player.heading) * player.speed + player.pushZ) * seconds;
  const fade = Math.exp(-seconds * 5);
  player.pushX *= fade;
  player.pushZ *= fade;
  player.bumped += seconds;
  if (player.isSwimming) {
    const river = riverAt(player.x, player.z);
    if (river !== null && river.distance < river.width / 2) {
      stepX += river.flowX * RIVER_PULL * seconds;
      stepZ += river.flowZ * RIVER_PULL * seconds;
    }
  }
  walkStep(stepX, stepZ);
  keepNearIsland(player);

  // Up and down: falling, jumping, swimming, standing on the ground or on a stone
  const ground = floorAt(player.x, player.y + 0.5, player.z);
  player.cave = ground.cave;
  const steps = ground.cave === null ? stepsBelow(player.x, player.z) : -Infinity;   // pyramid.js
  const floor = Math.max(ground.height, steps, stoneBelow(player.x, player.y, player.z));
  const water = waterLevel(player.x, player.z);
  const wasSwimming = player.isSwimming;
  player.isSwimming = floor < water - SWIM_DEPTH && player.cave === null;
  if (player.isSwimming && !wasSwimming && lavaLevel(player.x, player.z) <= 0) {
    playSplash(!player.isOnGround);                                           // see sounds.js
  }
  if (player.isSwimming) {
    const isInLava = lavaLevel(player.x, player.z) > 0;       // it carries her along at once
    player.y = lerp(player.y, water - SWIM_DEPTH, isInLava ? 1 : Math.min(1, seconds * 4));
    player.fallSpeed = 0;
    player.isOnGround = true;
  } else {
    if (wantsJump && player.isOnGround) {
      player.fallSpeed = JUMP_SPEED;
      player.isOnGround = false;
      playJump();                                                             // see sounds.js
    }
    player.fallSpeed -= GRAVITY * seconds;
    const rise = player.fallSpeed * seconds;
    if (rise > 0 && isInStone(player.x, player.y + rise, player.z)
        && !isInStone(player.x, player.y, player.z)) {
      player.fallSpeed = 0;             // her head bumps against an overhanging rock
    } else {
      player.y += rise;
    }
    if (player.y <= floor) {
      player.y = floor;
      player.fallSpeed = 0;
      player.isOnGround = true;
    } else if (player.y > floor + 0.3 && player.fallSpeed < 0) {
      player.isOnGround = false;
    }
    // Downhill she follows the ground instead of flying off
    if (player.isOnGround === false && player.fallSpeed <= 0 && player.y - floor < 0.35) {
      player.y = floor;
      player.isOnGround = true;
    }
  }
  player.stride += player.speed * seconds;
}

/** So many hits of a kind cost one heart in the game that was chosen at the start. */
function hitsForAHeart(type) {
  if (game.difficulty === 'hard') {
    return 1;
  }
  return HIT_RULES[type].hits;
}

/** Something hit her, a fireball, acid or lightning (type): she flinches, the hearts shake.
    Some hits of the same type cost one heart, see HIT_RULES, in the hard game every hit, in the
    easy game none. Without hearts she falls asleep and wakes up at the start, see fight.js. */
function hitPlayer(time, type) {
  if (!isPlayerThere()) {
    return;
  }
  player.bumped = 0;
  shakeHearts();
  if (game.difficulty === 'easy') {
    return;                                       // she survives everything
  }
  const rule = HIT_RULES[type];
  const recent = player.hits[type].filter((hit) => time - hit < rule.memory);
  recent.push(time);
  player.hits[type] = recent;
  if (recent.length >= hitsForAHeart(type)) {
    player.hearts -= 1;
    player.hits[type] = [];
    showHearts();
    if (player.hearts === 0) {
      fallAsleep();
    }
  }
}

/** In a cave she cannot walk into its walls, neither with her feet nor with her head. */
function keepInsideCave() {
  const inCave = player.cave === null ? null : findInCave(player.x, player.z);
  if (inCave === null) {
    return;
  }
  const most = 1 - (BODY_RADIUS + 0.07) / inCave.width;
  const share = Math.max(wallShare(inCave, player.x, player.z, 0.4),
    wallShare(inCave, player.x, player.z, 1.5));                         // see world.js
  if (share > most) {
    player.x = lerp(inCave.centerX, player.x, most / share);
    player.z = lerp(inCave.centerZ, player.z, most / share);
  }
}

/** Far out in the sea, the water pushes her or her boat back. */
function keepNearIsland(body) {
  const distance = fromIslandMiddle(body.x, body.z);
  if (distance > SEA_LIMIT) {
    body.x = lerp(ISLAND_MIDDLE.x, body.x, SEA_LIMIT / distance);
    body.z = lerp(ISLAND_MIDDLE.z, body.z, SEA_LIMIT / distance);
  }
}


// ----- The camera behind her -----

const LOOK_PAUSE = 1.5;       // seconds after looking around by hand, before the camera follows
const VIEW_PITCH = 0.3;       // so far the camera looks down while nobody tilts it
const SWING_SPEED = 9;        // so fast it swings behind her when it is wanted ...
const SWING_TIME = 0.7;       // ... and after so many seconds it is there

const view = {
  angle: START.heading,         // where the camera looks, around the vertical axis
  pitch: VIEW_PITCH,            // how far it looks down; below 0 it looks up
  distance: 7.5,
  wanted: 7.5,                  // the distance chosen with the mouse wheel or two fingers
  lift: 0,                      // the camera goes higher if a slope is behind her
  place: new THREE.Vector3(),
  lookPause: LOOK_PAUSE,        // seconds since one last looked around by hand
  swingTime: 0,                 // so many seconds it still swings behind her ...
  swingTo: 0,                   // ... and meanwhile her way counts from here
  under: 0,                     // how far it is pulled under water while she dives, up to 1
};

/** The direction from her head to the camera. */
function cameraDirection(angle, pitch) {
  return new THREE.Vector3(-Math.sin(angle) * Math.cos(pitch), Math.sin(pitch),
    -Math.cos(angle) * Math.cos(pitch));
}

/** How far the camera can be from her head in a direction before a hill or a cave roof. */
function freeDistance(target, direction, wanted) {
  for (let step = 0.5; step <= wanted; step += 0.5) {
    const x = target.x + direction.x * step;
    const y = target.y + direction.y * step;
    const z = target.z + direction.z * step;
    if (isBlocked(x, y, z)) {
      return Math.max(0.5, step - 0.6);
    }
  }
  return wanted;
}

/** From now on the camera swings behind her, see moveCamera(). */
function swingBehind() {
  Object.assign(view, { swingTime: SWING_TIME, swingTo: player.heading, lookPause: LOOK_PAUSE });
}

/** From where her way counts: from the view. While the camera swings behind her, already from
    where it will be. */
function viewForWalking() {
  return view.swingTime > 0 ? view.swingTo : view.angle;
}

/** turnX, turnY: how far the view was turned by hand. zoom: change of the distance. One can look
    in every direction, also up into the sky; while one does, the camera does not follow her. */
function moveCamera(camera, seconds, command) {
  view.angle -= command.turnX;
  view.pitch = clamp(view.pitch + command.turnY, -1.1, 1.4);
  view.wanted = clamp(view.wanted * Math.exp(command.zoom), 0.5, 22);
  const isTurned = command.turnX !== 0 || command.turnY !== 0;
  view.lookPause = command.isLooking || isTurned ? 0 : view.lookPause + seconds;
  view.swingTime = isTurned ? 0 : Math.max(0, view.swingTime - seconds);
  // The camera turns behind her: slowly while she walks and nobody looks around by hand, and
  // quickly if one wants it there
  let pull = 0;
  let pitch = Math.max(view.pitch, 0.1);                // from looking up back to her
  if (view.swingTime > 0) {
    pull = Math.min(1, seconds * SWING_SPEED);
    pitch = VIEW_PITCH;
  } else if (player.speed > 0.5 && view.lookPause > LOOK_PAUSE) {
    pull = Math.min(1, seconds * 1.2) * Math.min(1, player.speed / WALK_SPEED);
  }
  let behind = player.heading - view.angle;
  behind = Math.atan2(Math.sin(behind), Math.cos(behind));
  view.angle += behind * pull;
  view.pitch = lerp(view.pitch, pitch, pull);

  const target = new THREE.Vector3(player.x, player.y + (player.isSwimming ? 1.2 : 1.45), player.z);
  let wanted = player.cave === null ? view.wanted : Math.min(view.wanted, 4);
  if (player.plane !== null) {
    wanted = Math.max(wanted, 14);
  } else if (player.riding !== null) {
    wanted = Math.max(wanted, MOUNTS[player.riding.kind.way].camera);
  } else if (player.boat !== null) {
    wanted = Math.max(wanted, 8.5);
  } else if (player.caught !== null) {
    wanted = Math.max(wanted, 11);                      // so that one sees the whole plant
  }

  // A slope behind her: first the camera goes higher, outside of the caves and only if one does
  // not look up on purpose
  let lift = 0;
  if (player.cave === null && view.pitch > 0) {
    for (const extra of [0, 0.25, 0.5, 0.75]) {
      lift = extra;
      const direction = cameraDirection(view.angle, Math.min(1.4, view.pitch + extra));
      if (freeDistance(target, direction, wanted) >= wanted * 0.75) {
        break;
      }
    }
  }
  view.lift = lerp(view.lift, lift, Math.min(1, seconds * 3));
  const toCamera = cameraDirection(view.angle, Math.min(1.4, view.pitch + view.lift));

  // Then closer, if a hill, the roof of a cave or a giant tree is still in between
  const distance = freeOfTrunks(target, toCamera, freeDistance(target, toCamera, wanted));
  if (distance < view.distance) {
    view.distance = distance;
  } else {
    view.distance = lerp(view.distance, distance, Math.min(1, seconds * 3));
  }
  view.place.copy(target).addScaledVector(toCamera, view.distance);
  sinkCamera(seconds);                                  // under water, see dive.js
  camera.position.copy(view.place);
  camera.lookAt(target);
  setNearest(camera);
  // Very close behind her head, she would fill the picture: then one sees through her eyes
  player.figure.visible = view.distance > 1.3 && !isInThroat();
}

/** Nearer than this the camera shows nothing. The graphics card can tell far things apart only if
    this is not too small: else shores and other far edges flicker, most of all seen from the
    airplane. But no hole may open in the ground in front of the camera or in a cave. */
function setNearest(camera) {
  const { x, y, z } = camera.position;
  const free = player.cave === null ? 0.45 * (y - groundHeight(x, z)) : 0;
  const near = clamp(Math.min(view.distance * 0.14, free), 0.1, 2);
  if (Math.abs(camera.near - near) > 0.02) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
}

/** Is this place inside the rock, or so near to it that the camera would look into it? Outside the
    caves: below the ground. In a cave: behind its floor or its walls. */
function isBlocked(x, y, z) {
  const inCave = player.cave === null ? floorAt(x, y, z).cave : findInCave(x, z);
  if (inCave === null) {
    return y < groundHeight(x, z) + 0.6;
  }
  const above = y - inCave.floor;
  return above < 0.3 || wallShare(inCave, x, z, above) > 1 - 0.45 / inCave.width;
}
