/*
 * The player: a girl as in the drawing "spieler_frau", with long brown hair, a green top, yellow
 * trousers and brown boots. She walks, runs, jumps and swims, bounces off trees and stones, and
 * the camera follows her. One can look around freely while she walks: her way only changes when
 * the keys or the stick change. Keys, mouse and fingers are read in controls.js.
 */
'use strict';

const WALK_SPEED = 4.2;       // meters per second
const RUN_SPEED = 8;
const SWIM_SPEED = 2.6;
const JUMP_SPEED = 6.5;
const GRAVITY = 18;
const SWIM_DEPTH = 1.05;      // in deeper water she swims, her head above the surface
const STEEPEST = 1.25;        // she cannot walk up slopes that rise more than this per meter
const SEA_LIMIT = 1900;       // farther from the middle of the island the sea pushes her back
const BODY_RADIUS = 0.35;     // she keeps so far away from trees and stones
/** How many hits of a kind cost one heart, and how many seconds a hit is remembered:
    fireballs, acid, lightning of the Blitzmenschen (never forgotten), lightning and lava of the
    Bossdrache. */
const HIT_RULES = {
  fire: { hits: 3, memory: 30 }, acid: { hits: 2, memory: 30 },
  lightning: { hits: 2, memory: Infinity }, dragonBolt: { hits: 2, memory: 30 },
  lava: { hits: 1, memory: Infinity }, whip: { hits: 1, memory: Infinity },
  bite: { hits: 1, memory: Infinity }, spear: { hits: 1, memory: Infinity },
  claw: { hits: 5, memory: Infinity }, plant: { hits: 1, memory: Infinity },
  spiderBite: { hits: 3, memory: 20 },
};
const RIVER_PULL = 1.3;       // meters per second: the river carries her when she swims in it

const SKIN = '#f3c9a5';
const HAIR = '#a3521f';
const TOP = '#4fae47';
const TROUSERS = '#f2cf2d';
const BOOTS = '#8b4a1e';

function buildPlayer() {
  const figure = new THREE.Group();
  figure.name = 'player';

  // Legs: yellow trousers, brown boots. They turn at the hip.
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'leftLeg' : 'rightLeg';
    figure.add(partAt(name, [side * 0.11, 0.9, 0], (shapes) => {
      shapes.limb(0.085, [0, 0, 0], [0, -0.45, 0.02], TROUSERS);
      shapes.limb(0.08, [0, -0.47, 0.02], [0, -0.78, 0], BOOTS);
      shapes.box(0.14, 0.09, 0.24, BOOTS, [0, -0.85, 0.05]);
    }));
  }

  // Body: green top, a little wider at the shoulders
  figure.add(partAt('body', [0, 0.9, 0], (shapes) => {
    shapes.ball(0.17, TROUSERS, [0, 0.02, 0], [1.25, 0.6, 0.85]);
    shapes.limb(0.17, [0, 0.12, 0], [0, 0.42, 0], TOP);
    shapes.ball(0.2, TOP, [0, 0.46, 0], [1.25, 0.45, 0.8]);
  }));

  // Arms: long green sleeves, open hands
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'leftArm' : 'rightArm';
    figure.add(partAt(name, [side * 0.26, 1.36, 0], (shapes) => {
      shapes.limb(0.065, [0, 0, 0], [side * 0.06, -0.48, 0], TOP);
      shapes.ball(0.065, SKIN, [side * 0.07, -0.58, 0], [1, 1.1, 0.7]);
      for (const finger of [-1, 0, 1]) {
        shapes.limb(0.018, [side * 0.07, -0.6, finger * 0.03], [side * 0.08, -0.67, finger * 0.045],
          SKIN);
      }
    }));
  }

  // Head with long brown hair and a big smile
  figure.add(partAt('head', [0, 1.46, 0], (shapes) => {
    shapes.limb(0.05, [0, -0.02, 0], [0, 0.08, 0], SKIN);
    shapes.ball(0.15, SKIN, [0, 0.2, 0.01], [0.95, 1.08, 0.95]);
    shapes.ball(0.162, HAIR, [0, 0.24, -0.025], [1, 0.95, 1]);
    shapes.box(0.33, 0.48, 0.12, HAIR, [0, 0.03, -0.1]);              // long hair at the back
    for (const side of [-1, 1]) {
      shapes.box(0.07, 0.34, 0.1, HAIR, [side * 0.14, 0.08, 0.03], [0, 0, side * 0.05]);
      shapes.ball(0.022, '#2a1a12', [side * 0.055, 0.22, 0.137]);       // eyes
      shapes.ball(0.03, '#f29a9a', [side * 0.09, 0.15, 0.12], [1, 0.7, 0.5]);   // cheeks
    }
    const smile = new THREE.TorusGeometry(0.06, 0.013, 6, 12, Math.PI);
    shapes.add(smile, '#d62f3a', [0, 0.155, 0.135], [Math.PI, 0, 0], [1, 0.8, 1]);
  }));

  figure.add(makeShadow(0.38));
  return mergeFigure(figure);
}


// ----- Moving -----

const player = {
  figure: null,
  x: START.x, y: 0, z: START.z,         // she starts at the south end of the field
  heading: START.heading,               // she looks to the north, along the field
  fallSpeed: 0,
  isOnGround: true,
  isSwimming: false,
  cave: null,                           // the cave she is in, or null
  stride: 0,                            // for the steps of the legs
  speed: 0,
  hearts: 5,
  hits: { fire: [], acid: [], lightning: [], dragonBolt: [], lava: [], whip: [], bite: [],
    spear: [], claw: [], plant: [], spiderBite: [] },     // when she was hit, in seconds
  caught: null,                         // the carnivorous plant that holds her, see plant.js
  caughtAt: 0,
  hasSword: false,
  meat: 0,                              // legs of meat she carries, for the T-Rex (trex.js)
  dandelions: 0,                        // for the guinea pigs (guinea.js)
  riding: null,                         // the T-Rex she rides on, or null
  flung: null,                          // flying after a whip: { speedX, speedZ }, see dino.js
  dizzy: 0,                             // seconds in which she cannot walk after a crash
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
  meat.position.set(0.08, -0.64, 0.06);
  meat.rotation.set(-1.2, 0, 0);
  player.figure.getObjectByName('rightArm').add(meat);
  // And a sword in her left hand, while she has one (see plant.js)
  const sword = swordPart();
  sword.name = 'swordInHand';
  sword.position.set(-0.08, -0.62, 0.08);
  sword.rotation.set(1.4, 0, 0);
  player.figure.getObjectByName('leftArm').add(sword);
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
    mountOrDismount();                  // first down from the T-Rex
  }
  player.flung = { speedX, speedZ, costsHeart };
  player.fallSpeed = 6;
  player.isOnGround = false;
  player.speed = 0;
}

/** Flying after a whip. She crashes into a tree, a stone, the wall of a cave or onto the
    ground, and that costs a heart. Into water she falls softly. */
function flyAfterWhip(seconds) {
  const { flung } = player;
  const fromX = player.x;
  const fromZ = player.z;
  stepAlong(flung.speedX * seconds, flung.speedZ * seconds);
  keepInsideCave();
  const wanted = Math.hypot(flung.speedX, flung.speedZ) * seconds;
  const moved = Math.hypot(player.x - fromX, player.z - fromZ);
  let isCrash = moved < wanted * 0.5;
  if (player.cave === null && pushOutOfObstacles(player, BODY_RADIUS).isHit) {
    isCrash = true;
  }
  player.fallSpeed -= GRAVITY * seconds;
  player.y += player.fallSpeed * seconds;
  const ground = floorAt(player.x, player.y + 0.5, player.z);
  const isInWater = ground.cave === null && ground.height < waterLevel(player.x, player.z) - 0.5;
  if (player.y <= ground.height) {
    player.y = ground.height;
    isCrash = !isInWater;
    if (isInWater) {
      player.flung = null;
    }
  }
  if (isCrash) {
    if (flung.costsHeart) {
      hitPlayer(game.time, 'whip');
    }
    player.flung = null;
    player.dizzy = 0.8;
    player.fallSpeed = Math.min(player.fallSpeed, 0);
  }
}

/** forward, right: from -1 to 1, relative to the view. cameraAngle: where the camera looks. */
function movePlayer(seconds, command, cameraAngle) {
  if (player.caught !== null) {
    holdInPlant(command, game.time);              // see plant.js
    return;
  }
  if (command.wantsThrow) {
    throwMeat(cameraAngle);                       // see trex.js
  }
  if (player.flung !== null) {
    flyAfterWhip(seconds);
    return;
  }
  // Jumping near a tame T-Rex gets her onto it, jumping again down from it
  if (command.wantsJump && player.isOnGround && mountOrDismount()) {
    return;
  }
  if (player.riding !== null) {
    rideTrex(seconds, command, cameraAngle, game.time);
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
  stepAlong(stepX, stepZ);
  if (player.cave === null) {
    const hit = pushOutOfObstacles(player, BODY_RADIUS);
    if (hit.isHit) {
      bounceOff(hit);
    }
  }
  keepInsideCave();
  keepNearIsland();

  // Up and down: falling, jumping, swimming
  const ground = floorAt(player.x, player.y + 0.5, player.z);
  player.cave = ground.cave;
  const water = waterLevel(player.x, player.z);
  player.isSwimming = ground.height < water - SWIM_DEPTH && player.cave === null;
  if (player.isSwimming) {
    player.y = lerp(player.y, water - SWIM_DEPTH, Math.min(1, seconds * 4));
    player.fallSpeed = 0;
    player.isOnGround = true;
  } else {
    if (wantsJump && player.isOnGround) {
      player.fallSpeed = JUMP_SPEED;
      player.isOnGround = false;
    }
    player.fallSpeed -= GRAVITY * seconds;
    player.y += player.fallSpeed * seconds;
    if (player.y <= ground.height) {
      player.y = ground.height;
      player.fallSpeed = 0;
      player.isOnGround = true;
    } else if (player.y > ground.height + 0.3 && player.fallSpeed < 0) {
      player.isOnGround = false;
    }
    // Downhill she follows the ground instead of flying off
    if (player.isOnGround === false && player.fallSpeed <= 0 && player.y - ground.height < 0.35) {
      player.y = ground.height;
      player.isOnGround = true;
    }
  }
  player.stride += player.speed * seconds;
}

/** Something hit her, a fireball, acid or lightning (type): she flinches, the hearts shake.
    Some hits of the same type cost one heart, see HIT_RULES. */
function hitPlayer(time, type) {
  const rule = HIT_RULES[type];
  const recent = player.hits[type].filter((hit) => time - hit < rule.memory);
  recent.push(time);
  player.hits[type] = recent;
  player.bumped = 0;
  shakeHearts();
  if (recent.length >= rule.hits && player.hearts > 0) {
    player.hearts -= 1;
    player.hits[type] = [];
    showHearts();
  }
}

/** In a cave she cannot leave the tunnel through its walls. */
function keepInsideCave() {
  const inCave = player.cave === null ? null : findInCave(player.x, player.z);
  if (inCave === null || player.cave === null) {
    return;
  }
  const room = inCave.width - 0.45;
  if (inCave.side > room) {
    const share = room / inCave.side;
    player.x = inCave.centerX + (player.x - inCave.centerX) * share;
    player.z = inCave.centerZ + (player.z - inCave.centerZ) * share;
  }
}

/** Far out in the sea, the water pushes her back. */
function keepNearIsland() {
  const distance = Math.hypot(player.x, player.z);
  if (distance > SEA_LIMIT) {
    player.x *= SEA_LIMIT / distance;
    player.z *= SEA_LIMIT / distance;
  }
}

/** Legs and arms swing while she walks, she paddles while she swims. */
function animatePlayer(time) {
  const { figure } = player;
  const parts = figure.userData.parts ?? (figure.userData.parts = {
    leftLeg: figure.getObjectByName('leftLeg'),
    rightLeg: figure.getObjectByName('rightLeg'),
    leftArm: figure.getObjectByName('leftArm'),
    rightArm: figure.getObjectByName('rightArm'),
    body: figure.getObjectByName('body'),
    head: figure.getObjectByName('head'),
    shadow: figure.getObjectByName('shadow'),
    meat: figure.getObjectByName('meatInHand'),
    sword: figure.getObjectByName('swordInHand'),
  });
  parts.meat.visible = player.meat > 0;
  parts.sword.visible = player.hasSword;
  const isRunning = player.speed > WALK_SPEED * 1.2;
  const swing = Math.min(1, player.speed / WALK_SPEED) * (isRunning ? 0.9 : 0.6);
  const phase = player.stride * 2.1;
  let legSwing = Math.sin(phase) * swing;
  let armSwing = -Math.sin(phase) * swing * 0.9;
  let otherArmSwing = -armSwing;
  let armSpread = 0.12;
  if (player.isSwimming) {
    legSwing = Math.sin(time * 6) * 0.35;
    armSwing = Math.sin(time * 3) * 1.2 - 1.3;
    otherArmSwing = Math.sin(time * 3 + Math.PI) * 1.2 - 1.3;
    armSpread = 0.5;
  } else if (!player.isOnGround) {
    legSwing = 0.5;
    armSwing = -1.5;
    otherArmSwing = 1.5;
    armSpread = 0.4;
  }
  parts.leftLeg.rotation.x = legSwing;
  parts.rightLeg.rotation.x = -legSwing;
  parts.leftArm.rotation.x = armSwing;
  parts.rightArm.rotation.x = otherArmSwing;
  parts.leftArm.rotation.z = -armSpread;
  parts.rightArm.rotation.z = armSpread;
  let bob = 0;
  if (player.isOnGround && !player.isSwimming) {
    bob = Math.abs(Math.sin(phase)) * 0.04 * swing;
  }
  const breath = Math.sin(time * 2.2) * 0.008;
  parts.body.position.y = 0.9 + bob + breath;
  parts.head.position.y = 1.46 + bob + breath;
  parts.head.rotation.z = Math.sin(time * 0.9) * 0.04;

  figure.position.set(player.x, player.y, player.z);
  figure.rotation.y = player.heading;
  if (player.isSwimming) {
    figure.rotation.x = 0.5;            // she lies in the water
    parts.shadow.visible = false;
  } else {
    // After a bump into a tree she leans back for a moment, flying after a whip even more
    figure.rotation.x = -0.28 * smoothstep(0.45, 0, player.bumped);
    if (player.flung !== null) {
      figure.rotation.x = -1.1;
    }
    const ground = floorAt(player.x, player.y + 0.5, player.z).height;
    parts.shadow.visible = true;
    parts.shadow.position.y = ground - player.y + 0.04;
    parts.shadow.scale.setScalar(1 / (1 + Math.max(0, player.y - ground) * 0.4));
  }
}


// ----- The camera behind her -----

const LOOK_PAUSE = 1.5;       // seconds after looking around by hand, before the camera follows

const view = {
  angle: START.heading,         // where the camera looks, around the vertical axis
  pitch: 0.3,                   // how far it looks down; below 0 it looks up
  distance: 7.5,
  wanted: 7.5,                  // the distance chosen with the mouse wheel or two fingers
  lift: 0,                      // the camera goes higher if a slope is behind her
  place: new THREE.Vector3(),
  lookPause: LOOK_PAUSE,        // seconds since one last looked around by hand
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

/** turnX, turnY: how far the view was turned by hand. zoom: change of the distance. One can look
    in every direction, also up into the sky; while one does, the camera does not follow her. */
function moveCamera(camera, seconds, command) {
  view.angle -= command.turnX;
  view.pitch = clamp(view.pitch + command.turnY, -1.1, 1.4);
  view.wanted = clamp(view.wanted * Math.exp(command.zoom), 0.5, 22);
  const isLooking = command.isLooking || command.turnX !== 0 || command.turnY !== 0;
  view.lookPause = isLooking ? 0 : view.lookPause + seconds;
  // While she walks and nobody looks around by hand, the camera slowly turns behind her
  if (player.speed > 0.5 && view.lookPause > LOOK_PAUSE) {
    let behind = player.heading - view.angle;
    behind = Math.atan2(Math.sin(behind), Math.cos(behind));
    const pull = Math.min(1, seconds * 1.2) * Math.min(1, player.speed / WALK_SPEED);
    view.angle += behind * pull;
    if (view.pitch < 0.1) {
      view.pitch = lerp(view.pitch, 0.1, pull);         // from looking up back to her
    }
  }

  const target = new THREE.Vector3(player.x, player.y + (player.isSwimming ? 1.2 : 1.45), player.z);
  let wanted = player.cave === null ? view.wanted : Math.min(view.wanted, 4);
  if (player.riding !== null) {
    wanted = Math.max(wanted, 11);                // the T-Rex is big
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

  // Then closer, if a hill or the roof of a cave is still in between
  const distance = freeDistance(target, toCamera, wanted);
  if (distance < view.distance) {
    view.distance = distance;
  } else {
    view.distance = lerp(view.distance, distance, Math.min(1, seconds * 3));
  }
  view.place.copy(target).addScaledVector(toCamera, view.distance);
  camera.position.copy(view.place);
  camera.lookAt(target);
  // Very close behind her head, she would fill the picture: then one sees through her eyes
  player.figure.visible = view.distance > 1.3;
}

/** Is this place inside the rock? Outside the caves: below the ground. In a cave: outside the
    tunnel. */
function isBlocked(x, y, z) {
  if (player.cave === null) {
    return y < groundHeight(x, z) + 0.6 && floorAt(x, y, z).cave === null;
  }
  const inCave = findInCave(x, z);
  if (inCave === null) {
    return y < groundHeight(x, z) + 0.6;
  }
  return y > inCave.floor + inCave.roof - 0.5 || y < inCave.floor + 0.3;
}
