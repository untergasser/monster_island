/*
 * The Mumie lives in the tomb of the pyramid (pyramid.js). It stands asleep in its coffin. When the
 * player comes near, its eyes begin to glow, it stretches its arms out and walks after her, slowly,
 * but through the whole tomb. Whom it reaches it strikes, that costs a heart. It never leaves the
 * pyramid. Here are also its figure and its coffin.
 */
'use strict';

const MUMMY_WAKES = 13;           // meters: so near she wakes it
const MUMMY_SEES = 45;            // meters: then it follows her through the whole tomb
const MUMMY_REACH = 1.7;          // meters: so far it strikes
const MUMMY_PAUSE = 2.6;          // seconds between two strokes
const MUMMY_STROKE = 0.45;        // seconds from the beginning of a stroke until it hits
const MUMMY_DOOR = 5;             // meters from the door: it does not go farther out


// ----- Its figure -----

/** Its color: strips of old linen, wound around it a little crooked, dark in between. */
function paintLinen(x, y, z, normal, color) {
  const around = Math.atan2(x, z);
  const tilt = 0.035 * Math.sin(around * 2 + y * 3) + 0.012 * Math.sin(around * 3 + y * 7);
  const strip = (y + tilt) / 0.125;
  const part = strip - Math.floor(strip);
  const number = Math.floor(strip);
  color.multiplyScalar(0.74 + 0.38 * hash(number, 0, 81));
  color.lerp(new THREE.Color('#8f7a52'), 0.55 * valueNoise(x * 7 + number, y * 7, 82));
  color.lerp(new THREE.Color('#2a2116'), 0.85 * smoothstep(0.3, 0.05, Math.min(part, 1 - part)));
}

/** A loose end of linen that hangs down from a place, with torn edges. */
function addLinenEnd(shapes, [x, y, z], long, wide, side) {
  shapes.sheet(9, 3, '#cbb98c', {
    at: (u, v) => [x + v * wide * (1 - 0.25 * u) + 0.03 * Math.sin(u * 5 + side), y - u * long,
      z + 0.05 * Math.sin(u * 3.4 + side * 2)],
    thick: () => 0.006,
    paint: (u, v, color) => {
      color.multiplyScalar(0.75 + 0.3 * hash(Math.round(u * 9), Math.round(v * 3), 83));
      color.lerp(new THREE.Color('#5b4a2c'), 0.6 * smoothstep(0.8, 1, u));
    },
  });
}

/** Thin, wrapped in linen from head to foot, with a skull like face and eyes that glow when it is
    awake. Its arms rise when it hunts. */
function buildMummy(variant, isNear) {
  const figure = new Figure(isNear);
  const linen = '#dccb9c';
  const body = figure.bone('body', [0, 0.98, 0]);
  const chest = figure.bone('chest', [0, 1.2, 0], body);
  const head = figure.bone('head', [0, 1.72, 0.01], chest);
  moves(body, 'walk', 'z', 0.07, 0.8);                                         // it staggers
  moves(chest, 'wave', 'x', 0.03, 0, 1.3, { rest: [0.12, 0, 0] });
  moves(head, 'wave', 'z', 0.11, 0.7, 0.9, { rest: [-0.05, 0, 0] });

  const cloth = figure.clay({ cell: 0.036, melt: 0.07, feel: 'coat', shade: 0.65 });
  cloth.ball(body, [0, 0.99, 0], [0.19, 0.14, 0.135], linen);
  cloth.limb(body, [0, 1.0, 0], [0, 1.22, 0], 0.135, 0.15, linen);
  cloth.ball(chest, [0, 1.42, 0], [0.235, 0.22, 0.15], linen);
  cloth.limb(chest, [-0.2, 1.57, 0], [0.2, 1.57, 0], 0.085, 0.085, linen);
  cloth.limb(head, [0, 1.6, 0], [0, 1.74, 0.01], 0.075, 0.08, linen);
  cloth.ball(head, [0, 1.91, 0], [0.15, 0.185, 0.165], linen);
  cloth.ball(head, [0, 1.82, 0.055], [0.105, 0.09, 0.115], linen);
  for (const side of [-1, 1]) {
    const [leg, shin, foot] = figure.leg(side, [[side * 0.11, 0.95, 0], [side * 0.12, 0.52, 0.02],
      [side * 0.12, 0.09, 0]], body, { amount: 0.36, bend: 0.5 });
    cloth.tube([leg, shin], [[side * 0.11, 0.95, 0], [side * 0.12, 0.52, 0.02],
      [side * 0.12, 0.08, 0]], [0.1, 0.072, 0.062], linen);
    cloth.ball(foot, [side * 0.12, 0.055, 0.07], [0.062, 0.055, 0.14], linen);
    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.26, 1.57, 0], chest);
    const forearm = figure.bone('forearm', [side * 0.31, 1.28, 0], arm);
    moves(arm, 'wave', 'x', 0.07, side, 1.7, { aims: true });
    moves(forearm, 'wave', 'x', 0.09, side * 2, 2.1, { rest: [-0.18, 0, 0] });
    cloth.tube([arm, forearm], [[side * 0.25, 1.57, 0], [side * 0.31, 1.28, 0],
      [side * 0.32, 1.0, 0.02]], [0.072, 0.056, 0.048], linen);
    cloth.ball(forearm, [side * 0.32, 0.94, 0.03], [0.045, 0.07, 0.05], linen);
    // Bony fingers with dark nails
    const hand = figure.shapes(forearm, 'horn');
    for (let finger = -1; finger <= 2; finger += 1) {
      const z = 0.03 + (finger - 0.5) * 0.032;
      hand.tube([[side * 0.32, 0.9, z], [side * 0.325, 0.83, z + 0.012],
        [side * 0.315, 0.76, z + 0.035]], 0.0135, '#8a7348', 0.005);
    }
    const end = moves(figure.bone('linenEnd', [side * 0.31, 1.14, 0.03], forearm), 'wave', 'x',
      0.2, side, 2.3);
    addLinenEnd(figure.shapes(end, 'coat'), [side * 0.33, 1.15, -0.03], 0.42, 0.036, side);
    // Hollow eyes and cheeks
    cloth.hollow([side * 0.062, 1.93, 0.155], [0.045, 0.036, 0.055], '#120c07', { melt: 0.015 });
    cloth.hollow([side * 0.115, 1.83, 0.115], [0.03, 0.05, 0.04], '#4a3a22', { melt: 0.03 });
  }
  cloth.hollow([0, 1.875, 0.175], [0.016, 0.026, 0.03], '#1d140b', { melt: 0.01 });          // nose
  cloth.hollow([0, 1.79, 0.17], [0.066, 0.02, 0.05], '#140d07', { melt: 0.012 });           // mouth
  cloth.paint(paintLinen);
  const teeth = figure.shapes(head, 'horn');
  for (let k = 0; k < 5; k += 1) {
    const x = (k - 2) * 0.023;
    teeth.spike(0.0085, [x, 1.806, 0.158], [x, 1.782, 0.16], '#d9cda4', 5);
  }
  for (const [x, z, long, side] of [[0.12, -0.06, 0.5, 1], [-0.09, 0.13, 0.3, -1]]) {
    const end = moves(figure.bone('linenEnd', [x, 1.85, z], head), 'wave', 'x', 0.16, side, 1.9);
    addLinenEnd(figure.shapes(end, 'coat'), [x, 1.86, z], long, 0.034, side * 3);
  }
  const hips = moves(figure.bone('linenEnd', [0.05, 1, -0.13], body), 'wave', 'x', 0.18, 1, 1.6);
  addLinenEnd(figure.shapes(hips, 'coat'), [0.05, 1, -0.14], 0.62, 0.045, 2);

  const eyes = moves(figure.bone('eyes', [0, 1.93, 0.12], head), 'wave', 'x', 0, 0, 1,
    { isGlow: true });
  const glow = figure.shapes(eyes, 'smooth', GLOW_MATERIAL);
  for (const side of [-1, 1]) {
    glow.ball(0.021, '#c8ff3a', [side * 0.062, 1.93, 0.125]);
    glow.ball(0.011, '#ffffff', [side * 0.062, 1.93, 0.14]);
  }
  return figure.finish(0.42);
}


// ----- Its coffin -----

/** Gold with blue stripes, like the head cloth of a pharaoh. low, high: from where to where. */
function paintCoffin(low, high) {
  const blue = new THREE.Color('#1f4fa8');
  return (x, y, z, normal, color) => {
    const strip = Math.abs(((y * 7) % 1) - 0.5) * 2;
    const isStriped = y > low && y < high ? 1 : 0;
    color.lerp(blue, 0.9 * isStriped * smoothstep(0.45, 0.6, strip) * smoothstep(0.1, 0.4,
      Math.abs(x) + 0.1));
    color.multiplyScalar(0.85 + 0.2 * valueNoise(x * 9, y * 9, 84));
  };
}

/** The open coffin stands upright, its lid with a golden face leans beside it, in front of it lie
    jars and gold. */
function buildCoffin(variant, isNear) {
  const figure = new Figure(isNear);
  const gold = '#e0a92e';
  const bone = figure.bone('coffin', [0, 0, 0]);
  const chest = figure.clay({ cell: 0.075, melt: 0.05, feel: 'smooth', shade: 0.5 });
  chest.block(bone, [0, 1.22, -0.1], [0.62, 1.24, 0.42], 0.22, gold);
  chest.ball(bone, [0, 1.95, -0.1], [0.74, 0.5, 0.42], gold, { melt: 0.2 });
  chest.hollow([0, 1.28, 0.32], [0.5, 1.12, 0.5], '#3a2412', { melt: 0.03 });
  chest.paint(paintCoffin(0.1, 0.9));
  const lid = figure.clay({ cell: 0.07, melt: 0.09, feel: 'smooth', shade: 0.5 });
  const lean = [-0.16, 0, -0.1];
  lid.ball(bone, [1.42, 1.1, -0.05], [0.44, 1.12, 0.17], gold, { turn: lean });
  lid.ball(bone, [1.36, 1.72, -0.12], [0.56, 0.46, 0.19], gold, { turn: lean });
  lid.ball(bone, [1.35, 1.8, 0.03], [0.21, 0.27, 0.16], '#f4c64a');
  lid.paint(paintCoffin(1.25, 2.3));
  const face = figure.shapes(bone, 'smooth');
  for (const side of [-1, 1]) {
    face.ball(0.036, WHITE, [1.35 + side * 0.085, 1.85, 0.165], [1.5, 0.75, 0.5]);
    face.ball(0.022, BLACK, [1.35 + side * 0.085, 1.85, 0.182]);
    face.limb(0.012, [1.35 + side * 0.03, 1.92, 0.17], [1.35 + side * 0.15, 1.92, 0.135], BLACK);
  }
  face.limb(0.014, [1.29, 1.7, 0.175], [1.41, 1.7, 0.175], '#8a3b1c');
  const jars = figure.shapes(bone, 'smooth');
  for (const [x, z, size, color] of [[-1.35, 0.1, 1, '#c8743a'], [-1.75, 0.55, 0.8, '#d9a441'],
    [-1.15, 0.7, 0.62, '#2f6fa8']]) {
    jars.lathe([[0, 0], [0.16, 0.01], [0.26, 0.24], [0.27, 0.42], [0.16, 0.6], [0.12, 0.66],
      [0.17, 0.72], [0.15, 0.73], [0.05, 0.66]], color, [x, 0, z], [0, 0, 0], [size, size, size],
    16);
  }
  for (let k = 0; k < 46; k += 1) {
    const angle = k * 2.4;
    const out = 0.075 * Math.sqrt(k);
    jars.cylinder(0.055, 0.055, 0.02, k % 3 === 0 ? '#ffd84a' : '#f0b92c',
      [1.5 + Math.cos(angle) * out, 0.02 + 0.2 * Math.max(0, 1 - out / 0.5),
        0.95 + Math.sin(angle) * out], [0.5 * Math.sin(k), 0, 0.5 * Math.cos(k * 1.7)], 9);
  }
  return figure.finish(0.9);
}

/** At the end of the tomb, looking toward the door. */
function coffinSpot() {
  const [x, z] = TOMB.points.at(-1);
  return { x, z: z - 3.4, y: TOMB.floors.at(-1), heading: 0 };
}


// ----- What it does -----

/** Asleep in its coffin. */
function sleepInCoffin(creature) {
  const { x, y, z } = coffinSpot();
  Object.assign(creature, { x, y: y + 0.08, z: z + 0.12, heading: 0, speed: 0, cave: TOMB,
    homeX: x, homeZ: z + 1.6, isDozing: true, aiming: 0, struckAt: null, nextStroke: 0 });
}

/** How far a place in the tomb is from its door, along its middle, or null outside of it. */
function alongTomb(x, z) {
  const inCave = findInCave(x, z);
  if (inCave === null || inCave.cave !== TOMB) {
    return null;
  }
  const { segment, part } = inCave;
  return lerp(TOMB.lengths[segment], TOMB.lengths[segment + 1], part);
}

/** Can the Mumie stand here? Inside of the tomb, not at its walls and not at its door. */
function isMummyGround(x, z) {
  const along = alongTomb(x, z);
  return along !== null && along > MUMMY_DOOR && wallShare(findInCave(x, z), x, z, 1) < 0.86;
}

/** A step ahead in the tomb, slowly and with a limp. */
function stepInTomb(creature, seconds, wanted) {
  creature.speed = lerp(creature.speed, wanted, Math.min(1, seconds * 3));
  const limp = 0.75 + 0.45 * Math.sin(creature.steps * 2);
  const step = creature.speed * limp * seconds;
  const x = creature.x + Math.sin(creature.heading) * step;
  const z = creature.z + Math.cos(creature.heading) * step;
  if (isMummyGround(x, z) || !isMummyGround(creature.x, creature.z)) {
    Object.assign(creature, { x, z });
    creature.stride += step;
  } else {
    creature.speed = 0;
  }
  creature.y = floorAt(creature.x, creature.y + 0.5, creature.z).height;
  stopAtPlayer(creature);
}

/** It strikes with both arms: after a moment that costs a heart, if she is still there. target:
    she or a guinea pig that follows her. */
function strikeLikeMummy(creature, target, time) {
  if (creature.struckAt === null) {
    if (time >= creature.nextStroke) {
      Object.assign(creature, { struckAt: time, nextStroke: time + MUMMY_PAUSE });
    }
    return;
  }
  if (time - creature.struckAt < MUMMY_STROKE) {
    return;
  }
  creature.struckAt = null;
  const distance = Math.hypot(target.x - creature.x, target.z - creature.z);
  if (distance < MUMMY_REACH + 0.4 && looksAt(creature, target, 0.7)) {
    hitTarget(target, time, 'mummy');                                        // see guinea.js
  }
}

/** For every update of the Mumie: it sleeps, follows her through the tomb, or walks back. */
function moveMummy(creature, seconds, time) {
  const isHere = isPlayerThere() && player.cave !== null && player.cave.cave === TOMB;
  const distance = Math.hypot(player.x - creature.x, player.z - creature.z);
  const sees = isHere && distance < (creature.isDozing ? MUMMY_WAKES : MUMMY_SEES);
  // Once it sees her, it goes for a guinea pig that follows her first (guinea.js)
  const pet = sees ? nearestPet(MUMMY_SEES, creature.x, creature.z, TOMB) : null;
  const target = sees ? pet ?? player : null;
  const isHunting = staysOnHunt(creature, target, seconds, time,
    { x: creature.homeX, z: creature.homeZ, reach: 60 });
  const isStriking = creature.struckAt !== null;
  creature.aiming = approach(creature.aiming, isHunting ? (isStriking ? 0.45 : 0.82) : 0,
    seconds * (isStriking ? 3.4 : 1.6));
  if (isHunting) {
    if (creature.isDozing) {
      creature.isDozing = false;
      showPlaceName('Die Mumie ist aufgewacht!');
    }
    const isFacing = turnToTarget(creature, target, seconds, 2.2);
    const reach = Math.hypot(target.x - creature.x, target.z - creature.z);
    if (isStriking || (isFacing && reach < MUMMY_REACH)) {
      creature.speed = lerp(creature.speed, 0, Math.min(1, seconds * 6));
      strikeLikeMummy(creature, target, time);
    } else {
      stepInTomb(creature, seconds, creature.kind.speed);
    }
    return;
  }
  creature.struckAt = null;
  if (creature.isDozing) {
    return;
  }
  // Back into its coffin, and there it falls asleep again
  const toHome = Math.hypot(creature.homeX - creature.x, creature.homeZ - creature.z);
  if (toHome < 0.4) {
    sleepInCoffin(creature);
    return;
  }
  turnToward(creature, Math.atan2(creature.homeX - creature.x, creature.homeZ - creature.z),
    seconds * 2.2);
  stepInTomb(creature, seconds, creature.kind.speed * 0.7);
}

WAYS.mummy = moveMummy;
RETURNS.mummy = sleepInCoffin;
