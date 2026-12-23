/*
 * The figure of the player: a girl as in the drawing "spieler_frau", with long brown hair, a
 * green sweater, yellow trousers and brown boots. Every piece of her clothes is clay of its own
 * (clay.js), so their edges are sharp, and they bend at her knees and elbows. Here is also how
 * she walks, runs, jumps, swims and rides. Where she goes is in player.js.
 */
'use strict';

const SKIN = '#f3c3a0';
const HAIR = '#8f4d22';
const TOP = '#46a344';
const TROUSERS = '#f0c92c';
const BOOTS = '#7a431f';

const HIP_HEIGHT = 0.88;      // of the joints between the body and the legs
const THIGH = 0.41;           // from the hip to the knee
const SHIN = 0.375;           // from the knee to the ankle
const ANKLE = 0.095;          // above the sole
/** Her arms are made spread out, so that the sleeves do not melt into the body. This turn lets
    them hang down. */
const ARMS_DOWN = 0.62;

function buildPlayer() {
  const figure = new Figure();
  const body = figure.bone('body', [0, HIP_HEIGHT, 0]);
  const chest = figure.bone('chest', [0, 1.08, 0], body);
  const head = figure.bone('head', [0, 1.4, -0.01], chest);
  const hair = figure.chain('hair', [[0, 1.48, -0.13], [0, 1.27, -0.16], [0, 1.0, -0.17]], head);
  hair.push(figure.bone('locks', [0, 1.47, 0.04], head));
  const legs = [];
  const arms = [];
  for (const side of [-1, 1]) {
    const word = side < 0 ? 'left' : 'right';
    const leg = figure.limb(`${word}Leg`, [side * 0.085, HIP_HEIGHT, 0], body);
    const shin = figure.bone(`${word}Shin`, [side * 0.098, HIP_HEIGHT - THIGH, 0.012], leg);
    const foot = figure.bone(`${word}Foot`, [side * 0.104, ANKLE, -0.012], shin);
    legs.push({ side, leg, shin, foot });
    const arm = figure.limb(`${word}Arm`, [side * 0.15, 1.335, 0], chest);
    const forearm = figure.bone(`${word}Forearm`, [side * 0.31, 1.12, -0.01], arm);
    const hand = figure.bone(`${word}Hand`, [side * 0.45, 0.94, 0.015], forearm);
    arms.push({ side, arm, forearm, hand });
  }

  sewClothes(figure, body, chest, legs, arms);
  makeBoots(figure, legs);
  makeHands(figure, arms);
  makeHead(figure, head);
  makeHair(figure, head, hair);
  return figure.finish(0.36);
}

/** The green sweater with a roll neck, and the yellow trousers. */
function sewClothes(figure, body, chest, legs, arms) {
  const trousers = figure.clay({ cell: 0.026, melt: 0.05, bend: 0.06, feel: 'cloth' });
  trousers.ball(body, [0, 0.925, 0], [0.118, 0.07, 0.084], TROUSERS);
  for (const { side, leg, shin } of legs) {
    const [x, knee] = [side * 0.098, HIP_HEIGHT - THIGH];
    trousers.tube([leg, leg, shin, shin], [[side * 0.066, 0.89, 0], [side * 0.088, 0.7, 0.008],
      [x, knee, 0.014], [side * 0.103, 0.4, -0.002], [side * 0.104, 0.34, -0.006]],
    [0.076, 0.085, 0.066, 0.074, 0.05], TROUSERS, { melt: 0.06, joint: 0.5 });
  }
  trousers.paint((x, y, z, normal, color) => {
    // A seam at the side of the legs and small folds above the boots
    const seam = smoothstep(0.93, 0.985, Math.abs(normal.x)) * smoothstep(0.9, 0.84, y);
    const folds = Math.sin(y * 95 + x * 22) * smoothstep(0.52, 0.4, y);
    color.multiplyScalar(1 - 0.16 * seam + 0.07 * folds);
  });

  const sweater = figure.clay({ cell: 0.025, melt: 0.07, bend: 0.07, feel: 'cloth' });
  sweater.ball(chest, [0, 1.235, -0.004], [0.142, 0.15, 0.1], TOP);
  sweater.ball(chest, [0, 1.07, 0], [0.118, 0.13, 0.088], TOP);
  sweater.ball(body, [0, 0.955, 0], [0.172, 0.08, 0.124], TOP, { melt: 0.1 });
  sweater.limb(chest, [-0.12, 1.32, -0.005], [0.12, 1.32, -0.005], 0.062, 0.062, TOP);
  for (const { side, arm, forearm } of arms) {
    sweater.tube([arm, forearm], [[side * 0.14, 1.33, -0.003], [side * 0.31, 1.12, -0.01],
      [side * 0.437, 0.955, 0.013]], [0.06, 0.049, 0.043], TOP, { joint: 0.3 });
    // The cuff at the wrist
    sweater.limb(forearm, [side * 0.418, 0.98, 0.01], [side * 0.44, 0.951, 0.013], 0.047, 0.047,
      '#3a8c3a', { melt: 0.006 });
  }
  // The roll neck and the hem: bands that stand out a little
  sweater.tube(chest, ringPoints([0, 1.4, -0.008], 0.049, 0.049), new Array(9).fill(0.024),
    '#3a8c3a', { melt: 0.012 });
  sweater.tube(body, ringPoints([0, 0.897, 0], 0.161, 0.115), new Array(9).fill(0.018),
    '#3a8c3a', { melt: 0.012 });
  sweater.paint((x, y, z, normal, color) => {
    const folds = Math.sin(y * 60 + Math.abs(x) * 30) * smoothstep(1.16, 1.02, y);
    color.multiplyScalar(1 + 0.05 * folds);
  });
}

/** Points on a flat ring around a place, closed: for collars, belts and hems. */
function ringPoints([x, y, z], halfWidth, halfDepth, count = 8) {
  const points = [];
  for (let k = 0; k <= count; k += 1) {
    const angle = (k / count) * Math.PI * 2;
    points.push([x + Math.sin(angle) * halfWidth, y, z + Math.cos(angle) * halfDepth]);
  }
  return points;
}

/** Brown leather boots with a rim, laces and a dark sole. */
function makeBoots(figure, legs) {
  const boots = figure.clay({ cell: 0.021, melt: 0.035, bend: 0.05, feel: 'leather' });
  const dark = '#5b3015';
  for (const { side, shin, foot } of legs) {
    const x = side * 0.104;
    boots.tube([shin, foot], [[x, 0.375, -0.004], [x, ANKLE + 0.01, -0.014],
      [side * 0.106, 0.055, 0.0]], [0.069, 0.052, 0.05], BOOTS, { joint: 0.3 });
    boots.tube(foot, [[x, 0.052, -0.045], [side * 0.107, 0.054, 0.04],
      [side * 0.112, 0.046, 0.115]], [0.043, 0.049, 0.045], BOOTS);
    boots.limb(foot, [side * 0.112, 0.045, 0.105], [side * 0.113, 0.042, 0.125], 0.047, 0.04, dark,
      { melt: 0.01 });
    boots.tube(shin, ringPoints([x, 0.383, -0.004], 0.066, 0.066), new Array(9).fill(0.014),
      '#a8683a', { melt: 0.008 });
    boots.hollow([x, -0.092, 0.04], [0.5, 0.1, 0.6], null, { melt: 0.004, limb: foot.limb });
    const details = figure.shapes(foot, 'leather');
    // The sole with a heel, and laces over the instep
    details.softBox(0.092, 0.022, 0.215, 0.011, '#33231a', [side * 0.109, 0.011, 0.047]);
    details.softBox(0.08, 0.026, 0.07, 0.01, '#33231a', [side * 0.106, 0.013, -0.052]);
    const laces = figure.shapes(foot, 'cloth');
    for (let k = 0; k < 3; k += 1) {
      laces.limb(0.0042, [side * 0.106 - 0.026, 0.1 - k * 0.006, 0.034 + k * 0.021],
        [side * 0.106 + 0.026, 0.1 - k * 0.006, 0.034 + k * 0.021], '#e9d9b8');
    }
  }
}

/** Hands with four fingers and a thumb, a little bent, as if they could hold something. */
function makeHands(figure, arms) {
  const skin = figure.clay({ cell: 0.0105, melt: 0.014, feel: 'skin' });
  for (const { side, hand } of arms) {
    // Along the arm, out of the back of the hand, and forward to the thumb
    const at = (along, back, ahead) => [side * (0.45 + along * 0.61 + back * 0.79),
      0.94 - along * 0.79 + back * 0.61, 0.015 + ahead];
    skin.limb(hand, at(-0.02, 0, 0), at(0.02, 0, 0), 0.026, 0.025, SKIN);
    skin.ball(hand, at(0.045, 0, 0), [0.024, 0.034, 0.034], SKIN, { melt: 0.02 });
    for (let k = 0; k < 4; k += 1) {
      const ahead = 0.026 - k * 0.0175;
      const long = [0.05, 0.058, 0.054, 0.042][k];
      skin.tube(hand, [at(0.062, 0, ahead), at(0.062 + long * 0.55, -0.004, ahead * 1.08),
        at(0.062 + long, -0.02, ahead * 1.05)], [0.0115, 0.0105, 0.0085], SKIN, { melt: 0.007 });
    }
    skin.tube(hand, [at(0.02, -0.004, 0.022), at(0.045, -0.014, 0.046), at(0.066, -0.022, 0.052)],
      [0.0135, 0.0115, 0.0092], SKIN, { melt: 0.014 });
  }
}

/** Her face: big eyes, a small nose, rosy cheeks and a wide red smile. */
function makeHead(figure, head) {
  const skin = figure.clay({ cell: 0.014, melt: 0.04, feel: 'skin', shade: 0.4 });
  skin.limb(head, [0, 1.36, -0.012], [0, 1.46, 0.0], 0.043, 0.041, SKIN);
  skin.ball(head, [0, 1.6, -0.008], [0.112, 0.118, 0.118], SKIN);
  skin.ball(head, [0, 1.53, 0.022], [0.092, 0.088, 0.088], SKIN);
  skin.ball(head, [0, 1.462, 0.056], [0.034, 0.026, 0.03], SKIN);                 // chin
  skin.limb(head, [0, 1.566, 0.108], [0, 1.543, 0.122], 0.0095, 0.0135, SKIN, { melt: 0.022 });
  for (const side of [-1, 1]) {
    skin.ball(head, [side * 0.05, 1.525, 0.07], [0.034, 0.03, 0.03], SKIN);
    skin.ball(head, [side * 0.112, 1.565, -0.012], [0.012, 0.031, 0.02], SKIN, { melt: 0.012 });
    skin.stain([side * 0.062, 1.52, 0.1], [0.024, 0.018, 0.03], '#f0857a', { edge: 0.02 });
  }
  skin.stain([0, 1.541, 0.136], [0.015, 0.012, 0.012], '#eba285', { edge: 0.012 });
  // The mouth: a smile with a dark corner on each side, and a row of teeth in it
  skin.hollow([0, 1.503, 0.123], [0.034, 0.0135, 0.03], '#a3262e', { melt: 0.003 });
  const face = figure.shapes(head, 'smooth');
  face.add(new THREE.SphereGeometry(1, 14, 8), '#fffaf4', [0, 1.5095, 0.0915], [0.1, 0, 0],
    [0.027, 0.0075, 0.014]);
  for (const [points, radius] of [
    [[[-0.043, 1.517, 0.0975], [0, 1.4875, 0.1155], [0.043, 1.517, 0.0975]], 0.0036],
    [[[-0.043, 1.517, 0.0975], [0, 1.5135, 0.112], [0.043, 1.517, 0.0975]], 0.0026]]) {
    face.tube(points, radius, '#cf3f49', radius * 0.75);
  }
  for (const side of [-1, 1]) {
    // Eyebrows
    face.tube([[side * 0.022, 1.629, 0.114], [side * 0.047, 1.6345, 0.109],
      [side * 0.073, 1.622, 0.092]], 0.004, '#6b3817', 0.0026);
  }
  addEyes(figure, head, { middle: [0, 1.578, 0.0775], apart: 0.0465, size: 0.034, turn: 0.17,
    look: [-0.1, 0], iris: '#4f8a3a', pupil: [0.82, 0.52], lid: SKIN, open: 0.78 });
  // Lashes along the upper eyelids
  const lashes = figure.shapes(figure.bones.at(-1), 'smooth');
  for (const side of [-1, 1]) {
    lashes.add(new THREE.TorusGeometry(0.0362, 0.0023, 5, 16, Math.PI), '#2a1710',
      [side * 0.0465, 1.578, 0.0775], [Math.PI / 2 - 0.78, 0, 0]);
  }
}

/** Long brown hair: a cap with a parting, locks beside her face and thick strands down her
    back, which sway when she moves. */
function makeHair(figure, head, hairBones) {
  const hair = figure.clay({ cell: 0.017, melt: 0.013, bend: 0.06, feel: 'hair', shade: 0.75,
    foldSize: 0.02 });
  const [upper, lower, locks] = hairBones;
  hair.ball(head, [0, 1.627, -0.02], [0.127, 0.128, 0.131], HAIR);
  hair.hollow([0, 1.54, 0.125], [0.089, 0.112, 0.085], null, { melt: 0.012 });
  for (const side of [-1, 1]) {
    // From the parting over the forehead, behind the ear and down in front of the shoulder
    hair.tube(head, [[side * 0.01, 1.736, 0.04], [side * 0.068, 1.694, 0.089],
      [side * 0.113, 1.61, 0.068], [side * 0.126, 1.5, 0.045]], [0.012, 0.031, 0.03, 0.026], HAIR);
    hair.tube([head, head, locks], [[side * 0.118, 1.6, 0.03], [side * 0.13, 1.48, 0.035],
      [side * 0.135, 1.33, 0.07], [side * 0.125, 1.18, 0.094]], [0.032, 0.03, 0.026, 0.009], HAIR);
    hair.tube(head, [[side * 0.006, 1.74, -0.01], [side * 0.082, 1.71, -0.03],
      [side * 0.13, 1.6, -0.05], [side * 0.132, 1.46, -0.07]], [0.012, 0.03, 0.03, 0.03], HAIR);
  }
  for (let k = 0; k < 7; k += 1) {
    // The strands on her back, the middle ones are the longest
    const part = (k - 3) / 3;
    const long = 1.0 + 0.09 * part * part + 0.02 * (k % 2);
    hair.tube([head, head, upper, lower], [[part * 0.055, 1.71, -0.075],
      [part * 0.11, 1.58, -0.12 + 0.035 * part * part],
      [part * 0.122, 1.42, -0.138 + 0.03 * part * part + 0.008 * (k % 2)],
      [part * 0.126, 1.24, -0.158 + 0.02 * part * part + 0.014 * (k % 2)],
      [part * 0.105 + 0.01 * Math.sin(k * 2), long, -0.16 + 0.02 * part * part]],
    [0.034, 0.036, 0.034, 0.03, 0.007], HAIR);
  }
  const light = new THREE.Color('#c07a3c');
  hair.paint((x, y, z, normal, color) => {
    // Lighter and darker strands, and a soft shine around the crown
    const strand = valueNoise(Math.atan2(x, z + 0.02) * 9, y * 3, 5);
    color.multiplyScalar(0.78 + 0.42 * strand);
    color.lerp(light, 0.35 * smoothstep(0.05, 0, Math.abs(y - 1.685 + z * 0.12)));
  });
}


// ----- How she moves -----

/** All angles of a pose, in radians. L and R are her two sides. hip: the leg forward (negative)
    or back, spread: to the side, knee and elbow: how far they are bent, foot: toes down. arm:
    forward (negative) or back, wide: away from the body. */
const STILL = {
  hipL: 0, hipR: 0, spreadL: 0, spreadR: 0, kneeL: 0.05, kneeR: 0.05, footL: -0.05, footR: -0.05,
  armL: 0, armR: 0, wideL: 0.1, wideR: 0.1, elbowL: 0.22, elbowR: 0.22, chestX: 0, chestY: 0,
  hipsY: 0, headX: 0, headY: 0, headZ: 0, hairX: 0,
};

/** What the animation has to remember from one picture to the next one. */
const girl = { parts: null, time: 0, phase: 0, stride: 0, walk: 0, run: 0, air: 0, swim: 0, ride: 0,
  row: 0, fly: 0, sleep: 0, squat: 0, fell: 0, heading: 0, sway: 0, blink: 2,
  mount: null };                        // what she rides or has ridden last

/** Standing: she breathes and looks around a little. */
function standPose(time) {
  const breath = Math.sin(time * 2.1);
  return { ...STILL, chestX: 0.012 * breath, armL: 0.03 * breath, armR: 0.03 * breath,
    headX: -0.01 * breath, headY: 0.32 * Math.sin(time * 0.37) * Math.sin(time * 0.83),
    headZ: 0.05 * Math.sin(time * 0.6), hairX: 0.02 * Math.sin(time * 1.3) };
}

/** One leg in a step. phase 0: the heel touches the ground in front. Until PI the foot stands and
    goes back, then the knee bends and the leg swings forward again. run: 0 walking, 1 running. */
function stepOfLeg(phase, run) {
  const forward = Math.cos(phase);
  const hip = -forward * lerp(0.56, 0.86, run) - 0.16 * run;
  const lifting = Math.max(0, -Math.sin(phase + 0.35));
  const knee = 0.1 + lerp(0.95, 1.75, run) * lifting * lifting + 0.25 * run;
  const stands = smoothstep(-0.25, 0.25, Math.sin(phase));
  const pushing = smoothstep(0.45, 1, -forward) * lerp(0.45, 0.7, run);
  return { hip, knee, foot: lerp(0.12, -(hip + knee) * 0.9, stands) + pushing };
}

/** Walking and running: arms and legs swing in turn, the shoulders turn against the hips. */
function walkPose(run) {
  const left = stepOfLeg(girl.phase, run);
  const right = stepOfLeg(girl.phase + Math.PI, run);
  const swing = Math.cos(girl.phase);
  const armSwing = lerp(0.5, 0.95, run);
  return {
    ...STILL, hipL: left.hip, hipR: right.hip, kneeL: left.knee, kneeR: right.knee,
    footL: left.foot, footR: right.foot, armL: swing * armSwing + 0.1 * run,
    armR: -swing * armSwing + 0.1 * run, wideL: lerp(0.08, 0.16, run),
    wideR: lerp(0.08, 0.16, run),
    elbowL: lerp(0.35, 1.5, run) - 0.25 * swing, elbowR: lerp(0.35, 1.5, run) + 0.25 * swing,
    chestX: lerp(0.04, 0.24, run), chestY: swing * lerp(0.12, 0.2, run),
    hipsY: -swing * lerp(0.08, 0.12, run), headX: -lerp(0.03, 0.16, run), headY: -swing * 0.06,
    hairX: lerp(0.1, 0.62, run) + 0.06 * Math.sin(girl.phase * 2),
  };
}

/** Jumping up with one knee high, coming down with open arms. */
function airPose() {
  const rising = smoothstep(-3, 3, player.fallSpeed);
  return {
    ...STILL, hipL: lerp(-0.45, -1.15, rising), hipR: lerp(0.2, 0.35, rising),
    kneeL: lerp(0.7, 1.4, rising), kneeR: lerp(0.5, 0.35, rising), footL: 0.3, footR: 0.5,
    armL: lerp(-0.4, 0.7, rising), armR: lerp(-0.4, -2.3, rising), wideL: lerp(1.0, 0.35, rising),
    wideR: lerp(1.0, 0.3, rising), elbowL: 0.5, elbowR: 0.35, chestX: 0.06,
    headX: lerp(0.15, -0.2, rising), hairX: lerp(0.9, 0.3, rising),
  };
}

/** Swimming on her front: the arms pull through the water in turn, the legs kick. */
function swimPose(time) {
  const pull = time * lerp(1.6, 3.4, Math.min(1, player.speed / SWIM_SPEED));
  const kick = Math.sin(time * 9) * 0.28;
  const armAt = (phase) => ({ arm: -1.7 + 1.35 * Math.cos(phase),
    elbow: 0.25 + 0.7 * Math.max(0, Math.sin(phase)), wide: 0.25 + 0.35 * Math.sin(phase) });
  const left = armAt(pull);
  const right = armAt(pull + Math.PI);
  return {
    ...STILL, hipL: kick, hipR: -kick, kneeL: 0.2 + Math.max(0, kick), kneeR: 0.2 + Math.max(0,
      -kick), footL: 0.9, footR: 0.9, spreadL: 0.06, spreadR: 0.06, armL: left.arm,
    armR: right.arm, elbowL: left.elbow, elbowR: right.elbow, wideL: left.wide, wideR: right.wide,
    chestX: -0.18, chestY: 0.16 * Math.cos(pull), headX: -0.75,
    headY: 0.12 * Math.sin(pull), hairX: -0.55,
  };
}

/** Sitting on a horse, her legs hang down on both sides, her hands hold its mane. */
function rideHorsePose() {
  const horse = girl.mount;
  const gallop = clamp(horse.speed / 9, 0, 1);
  const rock = 0.09 * gallop * Math.sin(horse.steps * 2);
  return { ...STILL, hipL: -0.85, hipR: -0.85, spreadL: 0.62, spreadR: 0.62, kneeL: 1.0, kneeR: 1.0,
    footL: -0.25, footR: -0.25, armL: -0.95 + rock, armR: -0.95 + rock, wideL: 0.02, wideR: 0.02,
    elbowL: 0.45 - rock, elbowR: 0.45 - rock, chestX: 0.06 + 0.2 * gallop + rock,
    headX: -0.05 - 0.15 * gallop, hairX: 0.1 + 0.6 * gallop + rock };
}

/** Sitting on the broad back of the T-Rex, a leg on each side, the hands on its neck. */
function ridePose(time) {
  if (girl.mount?.kind.way === 'horse') {
    return rideHorsePose();
  }
  const rock = 0.05 * Math.sin(time * 3);
  return { ...STILL, hipL: -1.3, hipR: -1.3, spreadL: 1.3, spreadR: 1.3, kneeL: 1.35,
    kneeR: 1.35, footL: -0.1, footR: -0.1, armL: -0.95 + rock, armR: -0.95 + rock, wideL: 0.02,
    wideR: 0.02, elbowL: 0.35, elbowR: 0.35, chestX: 0.16 + rock, headX: -0.12,
    hairX: 0.12 + rock };
}

/** Sitting in a boat: her arms move the oars, in time with them. */
function rowPose() {
  const pull = player.boat === null ? 0 : Math.sin(player.boat.steps);
  const moving = player.boat === null ? 0 : Math.min(1, player.boat.speed / 2);
  return { ...STILL, hipL: -1.42, hipR: -1.42, spreadL: 0.12, spreadR: 0.12, kneeL: 1.05,
    kneeR: 1.05, footL: 0.25, footR: 0.25, armL: -0.95 - 0.3 * pull * moving,
    armR: -0.95 - 0.3 * pull * moving, wideL: 0.12, wideR: 0.12, elbowL: 0.75 + 0.4 * pull * moving,
    elbowR: 0.75 + 0.4 * pull * moving, chestX: 0.1 - 0.12 * pull * moving, headX: -0.05,
    hairX: 0.15 };
}

/** Sitting in the airplane, her hands on the rim in front of her. She leans into the curves. */
function flyPose(time) {
  const lean = player.plane === null ? 0 : player.plane.tilt;
  return { ...STILL, hipL: -1.45, hipR: -1.45, spreadL: 0.08, spreadR: 0.08, kneeL: 1.2,
    kneeR: 1.2, footL: 0.2, footR: 0.2, armL: -1.05, armR: -1.05, wideL: 0.08, wideR: 0.08,
    elbowL: 0.8, elbowR: 0.8, headX: -0.06, headY: 0.25 * Math.sin(time * 0.5) - 0.35 * lean,
    headZ: -0.25 * lean, hairX: 0.35 + 0.05 * Math.sin(time * 11) };
}

/** The stroke with the sword in her left hand: the arm goes up and back, then the blade sweeps
    across in front of her. Changes the pose. part: 0 at its beginning, 1 at its end. */
function strikeInPose(pose, part) {
  const weight = smoothstep(0, 0.14, part) * (1 - smoothstep(0.78, 1, part));
  const through = smoothstep(0.26, 0.6, part);                 // 0 behind her, 1 across
  const stroke = { armL: lerp(-2.5, -1.05, through), wideL: lerp(0.95, -0.5, through),
    elbowL: lerp(1.0, 0.15, through), chestY: lerp(-0.55, 0.6, through),
    chestX: lerp(-0.08, 0.2, through), armR: lerp(-0.5, 0.45, through), wideR: 0.4,
    elbowR: 0.7 };
  for (const [joint, angle] of Object.entries(stroke)) {
    pose[joint] = lerp(pose[joint], angle, weight);
  }
}

/** Asleep on her back, arms and legs spread out. */
function sleepPose() {
  return { ...STILL, spreadL: 0.25, spreadR: 0.3, kneeL: 0.35, kneeR: 0.1, footL: 0.6, footR: 0.6,
    wideL: 1.15, wideR: 0.9, elbowL: 0.5, elbowR: 0.9, headY: 0.5, headX: -0.1, hairX: 0.3 };
}

/** Mixes poses: [[weight, pose], ...]. */
function mixPoses(list) {
  const mixed = {};
  let total = 0;
  for (const [weight] of list) {
    total += weight;
  }
  for (const joint of Object.keys(STILL)) {
    let angle = 0;
    for (const [weight, pose] of list) {
      angle += pose[joint] * weight;
    }
    mixed[joint] = angle / total;
  }
  return mixed;
}

/** The bones by their names, looked up only once. */
function findGirlParts(figure) {
  const names = ['body', 'chest', 'head', 'hair', 'locks', 'lids', 'leftLeg', 'rightLeg',
    'leftShin', 'rightShin', 'leftFoot', 'rightFoot', 'leftArm', 'rightArm', 'leftForearm',
    'rightForearm', 'meatInHand', 'swordInHand'];
  const parts = {};
  for (const name of names) {
    parts[name] = figure.getObjectByName(name);
  }
  [parts.tips] = parts.hair.children.filter((bone) => bone.isBone);
  return parts;
}

/** The elbows bend forward: around an axis across the spread out arms. */
const ELBOW_AXES = { left: new THREE.Vector3(-0.8, 0.6, 0),
  right: new THREE.Vector3(-0.8, -0.6, 0) };

/** Turns all bones into a pose. */
function takePose(parts, pose) {
  for (const [word, letter, side] of [['left', 'L', -1], ['right', 'R', 1]]) {
    parts[`${word}Leg`].rotation.set(pose[`hip${letter}`], 0, side * pose[`spread${letter}`]);
    parts[`${word}Shin`].rotation.x = pose[`knee${letter}`];
    parts[`${word}Foot`].rotation.x = pose[`foot${letter}`];
    parts[`${word}Arm`].rotation.set(pose[`arm${letter}`], 0,
      side * (pose[`wide${letter}`] - ARMS_DOWN));
    parts[`${word}Forearm`].quaternion.setFromAxisAngle(ELBOW_AXES[word], pose[`elbow${letter}`]);
  }
  parts.body.rotation.y = pose.hipsY;
  parts.chest.rotation.set(pose.chestX, pose.chestY - pose.hipsY, 0);
  parts.head.rotation.set(pose.headX, pose.headY - pose.chestY, pose.headZ);
  parts.hair.rotation.set(pose.hairX - pose.chestX * 0.7, 0, girl.sway);
  parts.tips.rotation.set(pose.hairX * 0.6, 0, girl.sway * 0.8);
  parts.locks.rotation.set(pose.hairX * 0.3 - pose.chestX, 0, girl.sway * 0.7);
}

/** How high her hips are above the ground, so that the lower foot stands on it. */
function hipHeight(pose) {
  const below = (hip, knee, foot) => {
    const sole = hip + knee + foot;
    return THIGH * Math.cos(hip) + SHIN * Math.cos(hip + knee) + ANKLE * Math.cos(sole)
      + Math.max(0.12 * Math.sin(sole), -0.05 * Math.sin(sole));
  };
  return Math.max(below(pose.hipL, pose.kneeL, pose.footL),
    below(pose.hipR, pose.kneeR, pose.footR));
}

/** Follows what she does: the weights of the poses change softly from one to the next. */
function updateWeights(seconds) {
  const fade = Math.min(1, seconds * 9);
  const speed = player.speed;
  const isInAir = !player.isOnGround && !player.isSwimming && player.riding === null;
  girl.walk = lerp(girl.walk, smoothstep(0.1, 1.6, speed), fade);
  girl.run = lerp(girl.run, smoothstep(WALK_SPEED * 1.05, RUN_SPEED * 0.92, speed), fade);
  girl.air = lerp(girl.air, isInAir ? 1 : 0, Math.min(1, seconds * 14));
  girl.swim = lerp(girl.swim, player.isSwimming ? 1 : 0, Math.min(1, seconds * 5));
  girl.ride = lerp(girl.ride, player.riding === null ? 0 : 1, Math.min(1, seconds * 8));
  girl.mount = player.riding ?? girl.mount;
  girl.row = lerp(girl.row, player.boat === null ? 0 : 1, Math.min(1, seconds * 8));
  girl.fly = lerp(girl.fly, player.plane === null ? 0 : 1, Math.min(1, seconds * 8));
  const isLying = player.sleep !== null && !player.sleep.isMoved;
  girl.sleep = isLying ? Math.min(1, girl.sleep + seconds * 2.2) : 0;
  // The steps are longer when she runs
  girl.phase += Math.abs(player.stride - girl.stride) * lerp(2.65, 1.75, girl.run);
  girl.stride = player.stride;
  // After a fall she goes down on her knees for a moment
  if (isInAir) {
    girl.fell = Math.min(girl.fell, player.fallSpeed);
  } else {
    if (girl.fell < -4) {
      girl.squat = clamp(-girl.fell / 14, 0, 1);
    }
    girl.fell = 0;
  }
  girl.squat = Math.max(0, girl.squat - seconds * 3.2);
  // The hair swings to the side when she turns
  let turn = player.heading - girl.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  girl.heading = player.heading;
  const wanted = clamp((-turn / Math.max(seconds, 0.001)) * 0.09, -0.5, 0.5);
  girl.sway = lerp(girl.sway, wanted, Math.min(1, seconds * 6));
}

/** The way of the blade: a white arc in front of her that is seen for a moment. */
function buildSwoosh() {
  const arc = new THREE.RingGeometry(0.75, 1.75, 28, 1, 0, 1.9);
  arc.rotateX(-Math.PI / 2);
  // Clear at its beginning, white where the blade is
  const { position } = arc.attributes;
  const colors = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i += 1) {
    const angle = Math.atan2(-position.getZ(i), position.getX(i));
    const isInside = Math.hypot(position.getX(i), position.getZ(i)) < 1.2;
    colors.set([1, 1, 1, isInside ? 0 : clamp(1 - angle / 1.9, 0, 1) * 0.75], i * 4);
  }
  arc.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const swoosh = new THREE.Mesh(arc, new THREE.MeshBasicMaterial({ vertexColors: true,
    transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  swoosh.position.y = 1.12;
  swoosh.visible = false;
  return swoosh;
}

/** part: how far the stroke is, from 0 to 1. */
function showSwoosh(part) {
  girl.swoosh ??= buildSwoosh();
  const { swoosh } = girl;
  if (swoosh.parent === null) {
    player.figure.add(swoosh);
  }
  swoosh.visible = part > 0.26 && part < 0.72;
  // The blade goes from her left side over her front to the right one
  const angle = lerp(Math.PI * 0.95, -0.15, smoothstep(0.22, 0.62, part));
  swoosh.rotation.set(0.12, -Math.PI + angle, 0.1);
  swoosh.material.opacity = 1 - smoothstep(0.5, 0.72, part);
}

/** Her eyelids close for a moment every few seconds. */
function blinkEyes(lids, seconds) {
  girl.blink -= seconds;
  if (girl.blink < 0) {
    girl.blink = 1.8 + 3.5 * wander();
  }
  lids.rotation.x = girl.blink < 0.16 ? 1.7 * Math.sin((girl.blink / 0.16) * Math.PI) : 0;
}

/** Puts her where the player is and moves her limbs: standing, walking, running, jumping,
    swimming or riding. */
function animatePlayer(time) {
  const { figure } = player;
  girl.parts ??= findGirlParts(figure);
  const { parts } = girl;
  const seconds = clamp(time - girl.time, 0, 0.1);
  girl.time = time;
  updateWeights(seconds);
  const pose = mixPoses([
    [(1 - girl.walk) * (1 - girl.air) + 0.001, standPose(time)],
    [girl.walk * (1 - girl.air), walkPose(girl.run)],
    [girl.air * (1 - girl.swim), airPose()],
    [girl.swim * 6, swimPose(time)],
    [girl.ride * 30, ridePose(time)],
    [girl.row * 30, rowPose()],
    [girl.fly * 60, flyPose(time)],
    [girl.sleep * 200, sleepPose()],
  ]);
  const squat = Math.sin(girl.squat * Math.PI * 0.5) * 0.9;
  pose.hipL -= squat * 0.75;
  pose.hipR -= squat * 0.75;
  pose.kneeL += squat * 1.45;
  pose.kneeR += squat * 1.45;
  pose.footL -= squat * 0.7;
  pose.footR -= squat * 0.7;
  pose.chestX += squat * 0.4;
  if (player.dizzy > 0) {
    pose.headZ += 0.3 * Math.sin(time * 9);                 // she sees stars after a crash
    pose.headX += 0.25 * Math.cos(time * 9);
  }
  const strike = player.strikeAt === null ? 0 : (time - player.strikeAt) / STRIKE_TIME;
  if (strike > 0) {
    strikeInPose(pose, strike);
  }
  showSwoosh(strike);
  takePose(parts, pose);
  const floats = Math.max(girl.air, girl.swim, girl.ride, girl.row, girl.fly, girl.sleep);
  const hop = 0.075 * girl.run * girl.walk * Math.cos(girl.phase) ** 2;
  parts.body.position.y = lerp(hipHeight(pose) + hop, HIP_HEIGHT, floats);
  blinkEyes(parts.lids, seconds);
  if (girl.sleep > 0.5) {
    parts.lids.rotation.x = 1.7;                          // her eyes are closed
  }
  parts.meatInHand.visible = player.meat > 0;
  parts.swordInHand.visible = player.hasSword;
  placeGirl(figure);
}

/** Her place and how far the whole figure leans. */
function placeGirl(figure) {
  if (player.plane !== null) {
    figure.position.set(player.x, player.y, player.z);
    figure.rotation.copy(planeTurn);                      // with the airplane, see plane.js
    return;
  }
  // In the water she lies on her front. After a bump into a tree she leans back for a moment,
  // flying after a whip even more.
  let lean = -0.28 * smoothstep(0.45, 0, player.bumped) * (1 - girl.swim);
  if (player.flung !== null) {
    lean = -1.1;
  }
  // Under water she swims with her head up or down
  const lying = (1.2 - (player.dive === null ? 0 : player.dive.nose)) * girl.swim;
  lean += lying;
  lean = lerp(lean, -Math.PI / 2, girl.sleep);
  // The figure leans around her feet: move it, so that her chest stays where she is
  const aside = -1.15 * Math.sin(lying);
  const rise = 1.117 * girl.swim - 1.15 * (Math.cos(lying) - 1 + girl.swim);
  figure.position.set(player.x + Math.sin(player.heading) * aside,
    player.y + rise + 0.13 * girl.sleep, player.z + Math.cos(player.heading) * aside);
  figure.rotation.set(lean, player.heading, 0, 'YXZ');
  if (!player.isSwimming && player.riding === null && player.boat === null) {
    addShadow(player.x, player.y, player.z, 0.36);
  }
}
