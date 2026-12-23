/*
 * Lightning: small harmless sparks around the Blitzmenschen, their big bolts, the bolts of the
 * Bossdrache and the lightning of thunderstorms (weather.js). All bolts are drawn at once as
 * glowing bands that always face the camera.
 * The Blitzmenschen come only with the rain: then five of them run around near the player. In a
 * thunderstorm, lightning strikes each of them about every 20 seconds, and only after such a
 * strike can he shoot one big bolt. Two hits of his bolts cost the player one heart, and they are
 * never forgotten (HIT_RULES in player.js). Their bodies are built in monsters.js.
 */
'use strict';

const MAX_BOLT_PIECES = 900;      // pieces of bolts drawn at once
const BOLT_RANGE = 30;            // meters: so far a Blitzmensch shoots
const AIM_LIGHTNING = 0.8;        // seconds of aiming: who runs on is not hit
const CHARGE_PAUSE = 20;          // seconds between two shots, and between two strikes into him
const BOLT_HIT = 1.4;             // meters: the bolt hits who is so near to where it strikes
const STORM_MEN_NEAR = [40, 110];   // meters from the player where they come ...
const STORM_AREA = 100;             // ... and so far from there they run around

/** How bolts look: width of the bright middle and of the glow, their colors, how long they
    last in seconds and how rough they are. */
const BOLT_LOOKS = {
  crackle: { width: 0.025, glow: 0.1, color: [1, 0.95, 0.6], glowColor: [0.45, 0.4, 0.1],
    life: 0, pieces: 3, rough: 0.35 },
  big: { width: 0.12, glow: 0.7, color: [1, 0.97, 0.7], glowColor: [0.55, 0.45, 0.08],
    life: 0.35, pieces: 7, rough: 0.18 },
  sky: { width: 0.5, glow: 3, color: [0.95, 0.97, 1], glowColor: [0.25, 0.3, 0.55],
    life: 0.28, pieces: 14, rough: 0.12 },
};

const boltRandom = createRandom(6161);


// ----- Drawing bolts -----

/** Room for all bolts: four points and two triangles for every band. */
function buildBolts() {
  const bands = MAX_BOLT_PIECES * 2;
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bands * 12), 3));
  shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bands * 12), 3));
  const corners = new Uint16Array(bands * 6);
  for (let band = 0; band < bands; band += 1) {
    const first = band * 4;
    corners.set([first, first + 1, first + 2, first + 2, first + 1, first + 3], band * 6);
  }
  shape.setIndex(new THREE.BufferAttribute(corners, 1));
  shape.setDrawRange(0, 0);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(shape, material);
  mesh.name = 'bolts';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.userData.list = [];
  return mesh;
}

const bolts = buildBolts();

/** A jagged line from one point to another, [x, y, z] each: the points between move sideways
    at random, more on long lines. */
function jaggedLine(from, to, pieces, rough) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const points = [from];
  for (let k = 1; k < pieces; k += 1) {
    const part = k / pieces;
    const wobble = (rough * length) / Math.sqrt(pieces);
    points.push(from.map((value, axis) => lerp(value, to[axis], part)
      + (boltRandom() - 0.5) * wobble));
  }
  points.push(to);
  return points;
}

/** A new bolt from one point to another. look: one of BOLT_LOOKS. Long bolts get side
    branches. */
function addBolt(from, to, look) {
  const settings = BOLT_LOOKS[look];
  const main = jaggedLine(from, to, settings.pieces, settings.rough);
  const lines = [main];
  if (look === 'sky') {
    for (let branch = 0; branch < 3; branch += 1) {
      const start = main[2 + Math.floor(boltRandom() * (main.length - 5))];
      const end = [start[0] + (boltRandom() - 0.5) * 60, start[1] - 25 - boltRandom() * 50,
        start[2] + (boltRandom() - 0.5) * 60];
      lines.push(jaggedLine(start, end, 5, 0.25));
    }
  }
  bolts.userData.list.push({ lines, settings, age: 0 });
}

const bandSide = new THREE.Vector3();
const bandWay = new THREE.Vector3();
const bandEye = new THREE.Vector3();

/** One band from a to b, width wide, turned toward the eye. Returns the next free band. */
function addBand(band, a, b, width, color, eye) {
  const places = bolts.geometry.attributes.position.array;
  const colors = bolts.geometry.attributes.color.array;
  bandWay.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  bandEye.set(eye.x - a[0], eye.y - a[1], eye.z - a[2]);
  bandSide.crossVectors(bandWay, bandEye).normalize().multiplyScalar(width / 2);
  // Four corners: a and b, each moved to both sides
  let index = band * 12;
  for (const point of [a, b]) {
    for (const side of [1, -1]) {
      places[index] = point[0] + side * bandSide.x;
      places[index + 1] = point[1] + side * bandSide.y;
      places[index + 2] = point[2] + side * bandSide.z;
      colors[index] = color[0];
      colors[index + 1] = color[1];
      colors[index + 2] = color[2];
      index += 3;
    }
  }
  return band + 1;
}

/** For every picture: all bolts as bands, flickering; old ones go out. */
function drawBolts(seconds, eye) {
  let band = 0;
  const lasting = [];
  for (const bolt of bolts.userData.list) {
    const { settings } = bolt;
    const flicker = 0.55 + 0.45 * boltRandom();
    const glowColor = settings.glowColor.map((value) => value * flicker);
    const color = settings.color.map((value) => value * flicker);
    for (const line of bolt.lines) {
      for (let k = 0; k + 1 < line.length && band + 2 <= MAX_BOLT_PIECES * 2; k += 1) {
        band = addBand(band, line[k], line[k + 1], settings.glow, glowColor, eye);
        band = addBand(band, line[k], line[k + 1], settings.width, color, eye);
      }
    }
    bolt.age += seconds;
    if (bolt.age < settings.life) {
      lasting.push(bolt);
    }
  }
  bolts.userData.list = lasting;
  const shape = bolts.geometry;
  shape.setDrawRange(0, band * 6);
  for (const name of ['position', 'color']) {
    const attribute = shape.attributes[name];
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, band * 12);
    attribute.needsUpdate = true;
  }
}

/** A point of a figure in the world: right, up and forward from its feet, turned with it. */
function pointOf(creature, right, up, forward) {
  const cos = Math.cos(creature.heading);
  const sin = Math.sin(creature.heading);
  return [creature.x + cos * right + sin * forward, creature.y + up,
    creature.z - sin * right + cos * forward];
}

/** Small harmless sparks jump from his hands, shoulders and head. */
function addCrackles(creature, count) {
  const spots = [[0.56, 0.9, 0], [-0.56, 0.9, 0], [0.4, 1.75, 0], [-0.4, 1.75, 0],
    [0, 2.25, 0]];
  for (let k = 0; k < count; k += 1) {
    const [right, up, forward] = spots[Math.floor(boltRandom() * spots.length)];
    const from = pointOf(creature, right, up, forward);
    const out = 0.3 + boltRandom() * 0.5;
    const to = [from[0] + (boltRandom() - 0.5) * 2 * out, from[1] + (boltRandom() - 0.3) * out,
      from[2] + (boltRandom() - 0.5) * 2 * out];
    addBolt(from, to, 'crackle');
  }
}

/** Lightning from the clouds down to a point, with a flash of the sky. */
function strikeFromSky(x, y, z) {
  addBolt([x + (boltRandom() - 0.5) * 40, y + 320, z + (boltRandom() - 0.5) * 40], [x, y, z],
    'sky');
  weather.userData.flash = 1;
}


// ----- The Blitzmenschen -----

/** A Blitzmensch is away until it rains. */
function waitForRain(creature) {
  creature.storm = { state: 'away', goalX: 0, goalZ: 0, timer: 0, isCharged: false,
    lastShot: -Infinity, nextStrike: Infinity, aimLeft: 0, aim: null };
  creature.isHidden = true;
  creature.aiming = 0;
}

/** Land near the player, where a Blitzmensch may run. */
function onStormGround(x, z) {
  return onLand(x, z, 0.5);
}

/** A place on land at a distance from x, z between near and far, or null. */
function placeOnLand(centerX, centerZ, near, far) {
  for (let tries = 0; tries < 30; tries += 1) {
    const angle = boltRandom() * Math.PI * 2;
    const distance = lerp(near, far, boltRandom());
    const x = centerX + Math.cos(angle) * distance;
    const z = centerZ + Math.sin(angle) * distance;
    if (onStormGround(x, z)) {
      return { x, z };
    }
  }
  return null;
}

const placeNearPlayer = (near, far) => placeOnLand(player.x, player.z, near, far);

/** With the rain he comes, somewhere near the player. */
function appearInRain(creature) {
  const place = placeNearPlayer(...STORM_MEN_NEAR);
  if (place === null) {
    return;
  }
  Object.assign(creature, { x: place.x, z: place.z, y: groundHeight(place.x, place.z),
    homeX: place.x, homeZ: place.z, isHidden: false, speed: 0 });
  Object.assign(creature.storm, { state: 'running', timer: 0, isCharged: false,
    nextStrike: Infinity });
}

/** He runs across the land around the place where he came, to one place after the other. */
function runAcross(creature, seconds) {
  const storm = creature.storm;
  storm.timer -= seconds;
  const toX = storm.goalX - creature.x;
  const toZ = storm.goalZ - creature.z;
  if (storm.timer <= 0 || Math.hypot(toX, toZ) < 3) {
    const place = placeOnLand(creature.homeX, creature.homeZ, 20, STORM_AREA);
    if (place !== null) {
      storm.goalX = place.x;
      storm.goalZ = place.z;
    }
    storm.timer = 25;
    return;
  }
  turnToward(creature, Math.atan2(toX, toZ), seconds * 3);
  if (!stepAhead(creature, seconds, creature.kind.speed, onStormGround)) {
    storm.timer = 0;
  }
}

/** He stands, raises his arms toward where she was, and then the bolt strikes there. */
function aimAndShoot(creature, seconds, time) {
  const storm = creature.storm;
  storm.aimLeft -= seconds;
  creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 8));
  turnToward(creature, Math.atan2(storm.aim[0] - creature.x, storm.aim[2] - creature.z),
    seconds * 6);
  if (creature.isSeen) {
    addCrackles(creature, 6);
  }
  if (storm.aimLeft > 0) {
    return;
  }
  addBolt(pointOf(creature, 0, 1.75, 0.7), storm.aim, 'big');
  const [x, y, z] = storm.aim;
  hitAround({ x, y, z }, BOLT_HIT, time, 'lightning');
  storm.lastShot = time;
  storm.isCharged = false;
  storm.state = 'running';
}

/** For every update of a Blitzmensch: away, or running in the rain, charged by lightning,
    aiming and shooting. */
function moveStormMan(creature, seconds, time) {
  const storm = creature.storm;
  const sky = weather.userData;
  const wanted = storm.state === 'aiming' ? 1 : 0;
  creature.aiming = lerp(creature.aiming, wanted, Math.min(1, seconds * 6));
  if (storm.state === 'away') {
    if (sky.wetness > 0.5) {
      appearInRain(creature);
    }
    return;
  }
  const isFar = Math.hypot(creature.x - player.x, creature.z - player.z) > 700;
  if (sky.wetness < 0.15 || isFar) {
    // The rain is over, or she went far away: he goes, and comes again near her while it rains
    creature.isHidden = true;
    storm.state = 'away';
    return;
  }
  // In a thunderstorm, lightning strikes into him from time to time, and charges him
  if (!sky.isStorm) {
    storm.nextStrike = Infinity;
  } else if (storm.nextStrike === Infinity) {
    storm.nextStrike = time + 2 + boltRandom() * 10;
  } else if (time >= storm.nextStrike) {
    strikeFromSky(creature.x, creature.y + 2.3, creature.z);
    storm.isCharged = true;
    storm.nextStrike = time + CHARGE_PAUSE + (boltRandom() - 0.5) * 6;
  }
  if (storm.state === 'aiming') {
    aimAndShoot(creature, seconds, time);
    return;
  }
  const target = playerOrPet(creature, BOLT_RANGE);
  const canShoot = storm.isCharged && time - storm.lastShot >= CHARGE_PAUSE;
  if (canShoot && target !== null && creature.isSeen) {
    const middle = middleOf(target);
    storm.state = 'aiming';
    storm.aimLeft = AIM_LIGHTNING;
    storm.aim = [middle.x, middle.y, middle.z];
    return;
  }
  runAcross(creature, seconds);
  if (creature.isSeen) {
    addCrackles(creature, storm.isCharged ? 4 : 2);
  }
}

WAYS.storm = moveStormMan;
RETURNS.storm = (creature) => {
  creature.isHidden = true;
  creature.storm.state = 'away';               // he comes again when it rains
};

/** The Blitzmensch of the field crackles and shows his bolt every 20 seconds, harmless, at
    the end of his way. */
function showLightning(creature, seconds, time) {
  creature.aiming = Math.max(0, (creature.aiming ?? 0) - seconds * 1.5);
  addCrackles(creature, 2);
  creature.lastShot = creature.lastShot ?? -Infinity;
  if (creature.speed < 0.3 && time - creature.lastShot >= CHARGE_PAUSE) {
    const goal = pointOf(creature, 0, 0, 7);
    goal[1] = groundHeight(goal[0], goal[2]);
    addBolt(pointOf(creature, 0, 1.75, 0.7), goal, 'big');
    creature.lastShot = time;
    creature.aiming = 1;
  }
}
