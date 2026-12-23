/*
 * The monsters and animals of the island, built after the children's drawings in the folder
 * scanns. Every build function returns a figure that looks to +z and stands with its feet at
 * y = 0. Moving parts are marked with moves(); creatures.js lets the figures walk, fly and swim.
 * All shapes of one moving part are drawn at once, so details cost no extra drawing.
 */
'use strict';

const BLACK = '#1d1a1c';
const WHITE = '#ffffff';
const BLUSH = '#ff8fb3';

/** Marks a part as moving. type: 'walk' swings with the steps, 'flap' and 'wave' with the time,
    'pulse' makes it bigger and smaller. axis: 'x', 'y' or 'z'. */
function moves(part, type, axis, amount, phase = 0, speed = 1) {
  part.userData.motion = { type, axis, amount, phase, speed };
  part.userData.rest = [part.rotation.x, part.rotation.y, part.rotation.z];
  return part;
}

/** A figure from its parts, with a shadow below it if it walks on the ground. All parts are
    drawn at once, see mergeFigure() in shapes.js. */
function figureOf(parts, shadowRadius = 0) {
  const figure = new THREE.Group();
  for (const part of parts) {
    figure.add(part);
  }
  if (shadowRadius > 0) {
    const shadow = makeShadow(shadowRadius);
    shadow.position.y = 0.06;
    figure.add(shadow);
  }
  return mergeFigure(figure);
}

/** The front of a stretched ball (see Shapes.ball): z of its surface at x, y. */
function frontZ(center, radius, size, x, y) {
  const dx = (x - center[0]) / (radius * size[0]);
  const dy = (y - center[1]) / (radius * size[1]);
  return center[2] + radius * size[2] * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
}

/** Half the width of a drop of Shapes.drop() at the height y above its lowest point. */
function dropRadius(radius, height, y) {
  const t = clamp(y / height, 0, 1);
  return radius * 1.2 * Math.sin(Math.PI * t) * Math.pow(1 - t, 0.15) * (1 - 0.65 * t);
}

/** A lightning bolt pointing down. */
const BOLT = [[-0.06, 0.2], [0.1, 0.2], [0.02, 0.04], [0.12, 0.04], [-0.07, -0.24],
  [-0.01, -0.04], [-0.11, -0.04]];

/** The upper half of a ball, open at the bottom. */
function dome(radius) {
  return new THREE.SphereGeometry(radius, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2);
}

/** A round body with tufts of fur all over it. */
function addFur(shapes, radius, color, tufts, seed) {
  const random = createRandom(seed);
  shapes.ball(radius, color);
  for (let k = 0; k < tufts; k += 1) {
    // Evenly over the ball: a spiral from the bottom to the top
    const up = 1 - (2 * (k + 0.5)) / tufts;
    const around = k * 2.39996;
    const flat = Math.sqrt(1 - up * up);
    const direction = new THREE.Vector3(Math.cos(around) * flat, up, Math.sin(around) * flat);
    const size = radius * (0.26 + 0.1 * random());
    const place = direction.clone().multiplyScalar(radius * 0.94);
    shapes.add(new THREE.IcosahedronGeometry(size, 1), color, place.toArray());
  }
}

/** The outline of a heart with its point at the bottom, about size wide. */
function heartOutline(size) {
  const outline = [];
  for (let k = 0; k < 24; k += 1) {
    const t = (k / 24) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    outline.push([(x / 32) * size, (y / 32) * size]);
  }
  return outline;
}


// ----- Faces: big eyes with a shine, pink cheeks, a smile -----

/** Big round eyes with a shine, as in picture books: an eyeball, a large pupil and two small
    spots of light. middle: the point between both eyes. apart: from the middle to each eye.
    size: the radius of an eye. turn: how far the eyes look outward, for round heads. flat: how
    flat the eyes are toward the front. */
function addCuteEyes(shapes, middle, apart, size, options = {}) {
  const { pupil = BLACK, white = WHITE, turn = 0.25, flat = 0.6, pupilSize = 0.72 } = options;
  const [x, y, z] = middle;
  for (const side of [-1, 1]) {
    const angle = side * turn;
    const aheadX = Math.sin(angle);
    const aheadZ = Math.cos(angle);
    const eye = [x + side * apart, y, z];
    // A point on the eye: so far ahead, to the right and up from its middle
    const at = (ahead, right, up) => [eye[0] + aheadX * ahead + aheadZ * right, eye[1] + up,
      eye[2] + aheadZ * ahead - aheadX * right];
    const turned = [0, angle, 0];
    shapes.ball(size, white, eye, [1, 1.15, flat], turned).withoutStrokes();
    shapes.ball(size * pupilSize, pupil, at(size * flat * 0.4, 0, -size * 0.08),
      [1, 1.12, flat], turned).withoutStrokes();
    shapes.ball(size * 0.25, WHITE, at(size * flat * 0.98, -size * 0.24, size * 0.26),
      [1, 1, 0.6], turned).withoutStrokes();
    shapes.ball(size * 0.12, WHITE, at(size * flat * 0.96, size * 0.22, -size * 0.24),
      [1, 1, 0.6], turned).withoutStrokes();
  }
}

/** Pink cheeks: two flat ovals. */
function addBlush(shapes, [x, y, z], apart, size, turn = 0.35) {
  for (const side of [-1, 1]) {
    shapes.ball(size, BLUSH, [x + side * apart, y, z], [1.35, 0.75, 0.3], [0, side * turn, 0]);
  }
}

/** A smiling mouth: half a ring, open toward the top. */
function addSmile(shapes, place, width, color = BLACK) {
  const mouth = new THREE.TorusGeometry(width, width * 0.2, 6, 12, Math.PI);
  shapes.add(mouth, color, place, [Math.PI, 0, 0]);
}

/** A grumpy mouth: half a ring, open toward the bottom. */
function addFrown(shapes, place, width, color = BLACK) {
  const mouth = new THREE.TorusGeometry(width, width * 0.2, 6, 12, Math.PI);
  shapes.add(mouth, color, place);
}


// ----- Legs, arms and claws -----

/** Two legs that swing in turn, from the hips at height hip, apart from each other. */
function twoLegs(hip, apart, build, amount = 0.6) {
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = partAt(side < 0 ? 'leftLeg' : 'rightLeg', [side * apart, hip, 0],
      (shapes) => build(shapes, side));
    legs.push(moves(leg, 'walk', 'x', amount, side < 0 ? 0 : Math.PI));
  }
  return legs;
}

/** Two arms that swing against the legs. */
function twoArms(shoulder, apart, build, amount = 0.4, z = 0) {
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = partAt(side < 0 ? 'leftArm' : 'rightArm', [side * apart, shoulder, z],
      (shapes) => build(shapes, side));
    arms.push(moves(arm, 'walk', 'x', amount, side < 0 ? Math.PI : 0));
  }
  return arms;
}

/** Four legs: front left and back right step together. place: [apart, hip, front, back]. */
function fourLegs([apart, hip, front, back], build, amount = 0.5) {
  const legs = [];
  for (const z of [front, back]) {
    for (const side of [-1, 1]) {
      const leg = partAt('leg', [side * apart, hip, z], (shapes) => build(shapes, side, z > 0));
      const together = (side < 0) === (z > 0);
      legs.push(moves(leg, 'walk', 'x', amount, together ? 0 : Math.PI));
    }
  }
  return legs;
}

/** Small pointed claws that fan out forward, for feet and hands. */
function addClaws(shapes, [x, y, z], count, length, color = '#fff6e8', spread = 0.25) {
  for (let k = 0; k < count; k += 1) {
    const angle = (k - (count - 1) / 2) * spread;
    const base = [x + Math.sin(angle) * length * 0.6, y, z];
    const tip = [base[0] + Math.sin(angle) * length, y - length * 0.2,
      z + Math.cos(angle) * length];
    shapes.spike(length * 0.35, base, tip, color);
  }
}

/** Angles for Shapes: first tilted by tilt around the x axis, then turned around the up axis. */
function tiltThenTurn(tilt, angle) {
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, angle, 0, 'YXZ'));
  const angles = new THREE.Euler().setFromQuaternion(turn, 'XYZ');
  return [angles.x, angles.y, angles.z];
}


// ----- Monsters on the land -----

/** Flammenwesen: a burning flame with a face, as in the drawing: two black eyes, a zigzag mouth,
    thin black arms with a small fireball in each hand, and thin legs with big shoes. Its flame
    tongues flicker like a blazing fire, each in its own rhythm. The fire shines by itself. */
function buildFlame() {
  const red = '#f2382b';
  const orange = '#ff8a1f';
  const yellow = '#ffd23a';
  const flat = [1, 1, 0.82];
  // How far the front of the flame is from its middle line, at the height y above its foot
  const frontAt = (y) => Math.max(dropRadius(0.5, 1.4, y) * 0.82,
    0.09 + dropRadius(0.42, 1.15, y - 0.04) * 0.82,
    0.15 + dropRadius(0.18, 1.0, y - 0.02) * 0.82);
  const body = partAt('body', [0, 0.4, 0], (shapes) => {
    shapes.drop(0.5, 1.4, orange, [0, 0, 0], flat);
    shapes.drop(0.42, 1.15, red, [0, 0.04, 0.09], flat);
    shapes.drop(0.18, 1.0, yellow, [0, 0.02, 0.15], flat);        // the hot middle
    addCuteEyes(shapes, [0, 0.78, frontAt(0.78) - 0.05], 0.14, 0.1,
      { white: BLACK, pupil: BLACK, turn: 0.4, flat: 0.55 });
    addBlush(shapes, [0, 0.63, frontAt(0.63) - 0.05], 0.22, 0.055, 0.6);
    shapes.flat(zigzagOutline(0.34, 0.09, 3, 0.045), 0.04, BLACK, [0, 0.52, frontAt(0.5) + 0.01]);
  }, GLOW_MATERIAL);
  moves(body, 'pulse', 'y', 0.03, 0, 6);

  // Flame tongues around the top and the sides: [x, y, z, radius, height, lean forward, lean to
  // the side, color, how it moves, speed, phase]. They hug the flame, so that none looks like
  // an ear.
  const tongues = [
    [0, 1.55, 0, 0.13, 0.6, 0, 0, yellow, 'pulse', 9, 0],
    [-0.13, 1.42, 0.02, 0.12, 0.5, 0, 0.34, orange, 'pulse', 11, 1.3],
    [0.14, 1.38, 0, 0.11, 0.44, 0, -0.36, red, 'pulse', 8, 2.1],
    [0.05, 1.45, 0.1, 0.08, 0.36, 0.3, -0.1, red, 'pulse', 12.5, 4.2],
    [-0.06, 1.3, -0.15, 0.13, 0.5, -0.35, 0.1, orange, 'wave', 6, 0.5],
    [-0.24, 1.15, -0.02, 0.1, 0.36, 0, 0.42, yellow, 'pulse', 10.5, 5.1],
    [0.22, 1.05, -0.12, 0.1, 0.38, -0.3, -0.35, red, 'wave', 7, 1.9],
    [-0.3, 0.7, 0.05, 0.08, 0.32, 0, 0.25, yellow, 'pulse', 13, 0.7],
    [0.3, 0.8, 0, 0.08, 0.3, 0, -0.25, orange, 'pulse', 12, 2.7],
  ];
  const flames = tongues.map(([x, y, z, radius, height, forward, side, color, way, speed,
    phase]) => {
    const tongue = partAt('tongue', [x, y, z], (shapes) => {
      shapes.drop(radius, height, color, [0, 0, 0], [1, 1, 0.8]);
      shapes.drop(radius * 0.5, height * 0.6, yellow, [0, 0.02, radius * 0.35], [1, 1, 0.8]);
    }, GLOW_MATERIAL);
    tongue.rotation.set(forward, 0, side);
    if (way === 'pulse') {
      return moves(tongue, 'pulse', 'y', 0.2, phase, speed);
    }
    return moves(tongue, 'wave', 'z', 0.18, phase, speed);
  });

  const legs = twoLegs(0.42, 0.15, (shapes) => {
    shapes.limb(0.04, [0, 0, 0], [0, -0.34, 0], BLACK);
    shapes.ball(0.1, BLACK, [0, -0.38, 0.06], [1.1, 0.55, 1.6]);
    shapes.ball(0.025, '#5a5a66', [0.03, -0.34, 0.17]);              // shine on the shoe
  }, 0.7);
  // Thin arms straight out to the sides, as in the drawing, with a fireball in each hand. They
  // swing forward and back while she runs, the right one throws.
  const arms = [-1, 1].map((side) => {
    const arm = partAt(side < 0 ? 'leftArm' : 'rightArm', [side * 0.33, 1.0, 0.05], (shapes) => {
      shapes.limb(0.022, [0, 0, 0], [side * 0.42, 0.03, 0.06], BLACK);
      shapes.ball(0.035, BLACK, [side * 0.44, 0.03, 0.06]);                // hand
      shapes.ball(0.09, orange, [side * 0.5, 0.06, 0.08]);
      shapes.ball(0.055, yellow, [side * 0.51, 0.07, 0.14]);
      shapes.drop(0.07, 0.2, '#ffb02e', [side * 0.5, 0.12, 0.08]);         // a little flame
    }, GLOW_MATERIAL);
    // Both with the same phase: the arms are mirrored, so they still swing in turn
    moves(arm, 'walk', 'y', 0.5, 0);
    arm.userData.motion.throws = side > 0;
    return arm;
  });
  return figureOf([body, ...flames, ...legs, ...arms], 0.45);
}

/** Blattmonster: a slim green leaf with brown veins, round eyes and thin brown legs and arms. */
function buildLeaf() {
  const brown = '#7a4a2a';
  const body = partAt('body', [0, 0.82, 0], (shapes) => {
    shapes.flat(leafOutline(0.27, 1.3), 0.08, '#8fd16a', [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.03);
    // The veins as in the drawing: a grid of thin brown lines on both sides of the leaf
    for (const face of [-1, 1]) {
      const z = face * 0.072;
      shapes.box(0.022, 1.14, 0.02, brown, [0, -0.02, z]);
      for (const [y, width] of [[-0.3, 0.4], [0.0, 0.47], [0.28, 0.36]]) {
        shapes.box(width, 0.022, 0.02, brown, [0, y, z]);
      }
      for (const x of [-0.12, 0.12]) {
        shapes.box(0.022, 0.7, 0.02, brown, [x, -0.04, z]);
      }
    }
    // A curled stalk at the tip
    shapes.tube([[0, 0.62, 0], [0.02, 0.76, 0], [0.1, 0.84, 0], [0.16, 0.78, 0]], 0.022, brown,
      0.014);
    addCuteEyes(shapes, [0, 0.13, 0.07], 0.08, 0.065, { turn: 0.1, flat: 0.5 });
    addBlush(shapes, [0, 0.03, 0.08], 0.12, 0.038, 0.1);
    addSmile(shapes, [0, 0.0, 0.09], 0.04);
  });
  const legs = twoLegs(0.36, 0.08, (shapes, side) => {
    shapes.limb(0.022, [0, 0, 0], [side * 0.04, -0.31, 0], brown);
    shapes.ball(0.05, '#5a3418', [side * 0.04, -0.33, 0.04], [1, 0.6, 1.5]);
  });
  const arms = twoArms(0.9, 0.22, (shapes, side) => {
    shapes.limb(0.02, [0, 0, 0], [side * 0.28, -0.25, 0.05], brown);
    for (const finger of [-1, 0, 1]) {
      shapes.limb(0.011, [side * 0.28, -0.25, 0.05],
        [side * 0.34, -0.3 + finger * 0.05, 0.05 + finger * 0.02], brown);
    }
  }, 0.3);
  return figureOf([body, ...legs, ...arms], 0.3);
}

/** Blitzmensch: a pink man with yellow blocks on his head, shoulders, hands and feet, and a
    yellow lightning bolt on his chest. He is not so friendly: angry eyebrows, a grumpy mouth.
    His arms can rise to shoot lightning, see lightning.js. */
function buildLightningMan() {
  const pink = '#f58ad8';
  const yellow = '#ffd92e';
  const legs = twoLegs(0.95, 0.16, (shapes) => {
    shapes.limb(0.09, [0, 0, 0], [0, -0.76, 0], pink);
    shapes.softBox(0.25, 0.17, 0.34, 0.06, yellow, [0, -0.86, 0.04]);
  });
  const body = partAt('body', [0, 0.95, 0], (shapes) => {
    shapes.softBox(0.62, 0.78, 0.36, 0.12, pink, [0, 0.42, 0]);
    shapes.flat(BOLT, 0.03, yellow, [0, 0.44, 0.19], [0, 0, 0], [1.4, 1.4, 1], 0.012);
    shapes.softBox(0.6, 0.08, 0.38, 0.03, yellow, [0, 0.06, 0]);             // belt
    shapes.softBox(0.1, 0.1, 0.06, 0.02, '#ff9a2a', [0, 0.06, 0.2]);           // buckle
    for (const side of [-1, 1]) {
      shapes.softBox(0.27, 0.25, 0.33, 0.07, yellow, [side * 0.4, 0.76, 0]);
    }
    const head = [0, 1.07, 0];
    const round = [1, 1.04, 1];
    shapes.ball(0.25, pink, head, round);
    shapes.cylinder(0.24, 0.25, 0.14, yellow, [0, 1.27, 0], [0, 0, 0], 16);
    shapes.flat(BOLT, 0.02, '#ff9a2a', [0, 1.27, 0.25], [0, 0, 0], [0.45, 0.45, 1]);
    const eyeZ = frontZ(head, 0.25, round, 0.09, 1.1) - 0.03;
    addCuteEyes(shapes, [0, 1.1, eyeZ], 0.09, 0.065, { turn: 0.35 });
    for (const side of [-1, 1]) {
      // Angry eyebrows that go down toward the middle
      shapes.softBox(0.11, 0.025, 0.03, 0.01, '#7a1550', [side * 0.09, 1.19, eyeZ + 0.02],
        [0.2, -side * 0.3, side * 0.45]);
    }
    addFrown(shapes, [0, 0.97, frontZ(head, 0.25, round, 0, 0.97) + 0.005], 0.045);
  });
  const arms = twoArms(1.62, 0.42, (shapes, side) => {
    shapes.limb(0.075, [0, 0, 0], [side * 0.12, -0.56, 0], pink);
    shapes.softBox(0.25, 0.25, 0.25, 0.07, yellow, [side * 0.14, -0.72, 0]);
  });
  for (const arm of arms) {
    arm.userData.motion.aims = true;      // both arms rise to shoot, see animateCreature()
  }
  return figureOf([body, ...legs, ...arms], 0.45);
}

/** Bossdrache: a huge yellow dragon with pink spikes on its back, a long tail, four legs,
    purple wings and a mouth full of teeth. It lives in the crater of the volcano. */
function buildBossDragon() {
  const yellow = '#ffe04a';
  const pink = '#ff69b4';
  const body = partAt('body', [0, 2.6, 0], (shapes) => {
    shapes.ball(1.5, yellow, [0, 0, 0], [1, 0.85, 2.0]);
    shapes.ball(1.45, pink, [0, -0.3, 0], [0.95, 0.7, 1.9]);
    // Light plates on the belly
    for (let k = 0; k < 6; k += 1) {
      const z = -1.9 + k * 0.75;
      shapes.ball(0.5, '#ffc2e0', [0, -1.12 + 0.05 * Math.abs(k - 2.5), z], [1.6, 0.35, 0.85]);
    }
    // Spikes along the back, the middle ones are the largest
    for (let k = 0; k < 9; k += 1) {
      const z = -2.4 + k * 0.6;
      const top = frontZ([0, 0, 0], 1.5, [1, 2.0, 0.85], 0, z);         // height of the back
      const size = 1 - Math.abs(k - 4) * 0.12;
      shapes.cone(0.34 * size, 1.0 * size, pink, [0, top + 0.3 * size, z], [-0.35, 0, 0], 8);
    }
  });
  const legs = fourLegs([0.95, 2.0, 2.0, -1.8], (shapes) => {
    shapes.ball(0.55, yellow, [0, -0.1, 0], [1, 1.1, 1.1]);
    shapes.limb(0.4, [0, -0.3, 0], [0, -1.7, 0.1], yellow);
    shapes.ball(0.5, yellow, [0, -1.85, 0.25], [1, 0.45, 1.3]);
    addClaws(shapes, [0, -1.92, 0.72], 3, 0.28, WHITE, 0.45);
  }, 0.35);
  const head = partAt('head', [0, 3.2, 2.6], (shapes) => {
    shapes.limb(0.68, [0, -0.5, -0.6], [0, 0.4, 0.4], yellow);
    const skull = [0, 0.78, 1.15];
    const skullSize = [1, 0.8, 1.35];
    shapes.ball(0.85, yellow, skull, skullSize);
    shapes.ball(0.62, pink, [0, 0.3, 1.38], [0.98, 0.45, 1.45]);           // lower jaw
    shapes.ball(0.6, yellow, [0, 0.62, 1.85], [0.95, 0.62, 0.9]);          // snout
    for (let k = 0; k < 7; k += 1) {
      const angle = -0.9 + (k * 1.8) / 6;
      shapes.cone(0.08, 0.22, WHITE,
        [Math.sin(angle) * 0.5, 0.46, 1.4 + Math.cos(angle) * 0.85], [Math.PI, 0, 0], 6);
    }
    for (const side of [-1, 1]) {
      shapes.ball(0.06, '#a8661a', [side * 0.2, 0.78, 2.37], [1, 0.7, 0.6]);  // nostrils
      shapes.cone(0.15, 0.75, '#fff3d0', [side * 0.4, 1.5, 0.75], [-0.7, 0, side * -0.35], 8);
      // Angry, but still sweet: eyebrows that go down toward the middle
      shapes.softBox(0.36, 0.08, 0.1, 0.03, pink, [side * 0.42, 1.32, 1.95],
        [0.3, -side * 0.35, side * 0.3]);
    }
    const eyeZ = frontZ(skull, 0.85, skullSize, 0.42, 1.05) - 0.12;
    addCuteEyes(shapes, [0, 1.05, eyeZ], 0.42, 0.25, { turn: 0.45, flat: 0.6 });
    addBlush(shapes, [0, 0.74, eyeZ - 0.05], 0.62, 0.14, 0.7);
  });
  moves(head, 'wave', 'x', 0.06, 0, 1.3);
  const tail = partAt('tail', [0, 2.6, -2.6], (shapes) => {
    shapes.tube([[0, 0, 0], [0, -0.4, -1.8], [0, -1.1, -3.6], [0.4, -1.8, -5.4], [1.2, -2.1, -6.6]],
      0.75, yellow, 0.12);
    for (let k = 0; k < 6; k += 1) {
      const t = k / 6;
      shapes.cone(0.26 * (1 - t * 0.6), 0.7 * (1 - t * 0.5), pink,
        [0.2 * t, 0.55 - 2.2 * t * t, -0.6 - 5.0 * t], [-0.5, 0, 0], 6);
    }
    // A pink heart at the tip, for its 500 lives
    shapes.flat(heartOutline(0.6), 0.1, pink, [1.38, -2.12, -6.95], [0, -0.5, 0], [1, 1, 1],
      0.04);
  });
  moves(tail, 'wave', 'y', 0.18, 0, 1.4);
  // Big purple wings: folded up on the ground, strong beats in the air, see dragon.js
  const wings = [-1, 1].map((side) => {
    const outline = [[0, 0.5], [1.6, 1.1], [3.4, 1.0], [4.9, 0.6], [3.9, -0.8], [3.3, -0.35],
      [2.5, -1.5], [1.9, -0.95], [1.1, -1.85], [0, -1.5]];
    const wing = partAt('wing', [side * 1.05, 3.45, 0.8], (shapes) => {
      shapes.flat(side < 0 ? mirrored(outline) : outline, 0.06, '#9b4dff', [0, 0, 0],
        [Math.PI / 2, 0, 0], [1, 1, 1], 0.02);
      // The bones of the wing, from the shoulder to the points of its edge
      for (const [x, y] of [[4.9, 0.6], [3.9, -0.8], [2.5, -1.5], [1.1, -1.85]]) {
        shapes.limb(0.07, [0, 0.08, 0.3], [side * x, 0.08, y], '#6a2fb3');
      }
    });
    moves(wing, 'flap', 'z', 0.75, side < 0 ? Math.PI : 0, 2.6);
    wing.userData.motion.flight = true;
    wing.userData.motion.fold = side * 0.95;
    return wing;
  });
  return figureOf([body, ...legs, head, tail, ...wings], 3.2);
}

/** Dunkeldino: a black raptor, a small fast dinosaur: a long snout full of teeth and a pink
    tongue, strong legs with a sickle claw, small arms with claws, and a tail that rolls up into
    a spiral at its end. It whips with its tail, see dino.js. */
function buildDarkDino() {
  const dark = '#2b2930';
  const belly = '#46434e';
  const legs = twoLegs(1.12, 0.24, (shapes) => {
    shapes.ball(0.2, dark, [0, -0.05, 0], [1, 1.5, 1.3]);                 // thigh
    shapes.limb(0.09, [0, -0.1, 0.05], [0, -0.55, 0.2], dark);
    shapes.limb(0.06, [0, -0.55, 0.2], [0, -0.95, -0.08], dark);
    shapes.limb(0.05, [0, -0.95, -0.08], [0, -1.08, 0.04], dark);
    for (const toe of [-0.35, 0.35]) {
      shapes.spike(0.03, [0, -1.09, 0.05], [Math.sin(toe) * 0.18, -1.11, 0.24], '#d8d0c0');
    }
    shapes.spike(0.035, [0, -1.0, 0.06], [0, -0.92, 0.2], '#d8d0c0');    // the sickle claw
  }, 0.55);
  const body = partAt('body', [0, 1.15, 0], (shapes) => {
    shapes.ball(0.45, dark, [0, 0, 0], [0.75, 0.75, 1.55]);
    shapes.ball(0.36, belly, [0, -0.1, 0.12], [0.8, 0.7, 1.4]);           // lighter belly
    for (const side of [-1, 1]) {
      // Small arms with three claws
      shapes.limb(0.035, [side * 0.22, -0.05, 0.5], [side * 0.26, -0.28, 0.66], dark);
      for (const claw of [-1, 0, 1]) {
        shapes.spike(0.012, [side * 0.26, -0.28, 0.66],
          [side * (0.27 + claw * 0.03), -0.4, 0.72 + claw * 0.02], '#d8d0c0', 4);
      }
    }
    // Dark stripes on the back
    for (let k = 0; k < 4; k += 1) {
      shapes.ball(0.1, '#1b1a1f', [0, 0.3, -0.45 + k * 0.28], [2.2, 0.35, 0.5]);
    }
  });
  const head = partAt('head', [0, 1.35, 0.6], (shapes) => {
    shapes.tube([[0, -0.1, -0.1], [0, 0.15, 0.15], [0, 0.4, 0.3]], 0.17, dark, 0.13);  // neck
    const skull = [0, 0.48, 0.55];
    const skullSize = [0.75, 0.72, 1.55];
    shapes.ball(0.22, dark, skull, skullSize);
    shapes.ball(0.17, '#3b3842', [0, 0.36, 0.62], [0.72, 0.45, 1.6]);       // lower jaw
    shapes.ball(0.1, '#ff7aa8', [0, 0.4, 0.68], [0.8, 0.35, 2]);            // pink tongue
    for (let k = 0; k < 6; k += 1) {
      const z = 0.5 + k * 0.06;
      for (const side of [-1, 1]) {
        shapes.cone(0.016, 0.06, WHITE, [side * 0.075, 0.43, z], [Math.PI, 0, 0], 4);
      }
    }
    const eyeZ = frontZ(skull, 0.22, skullSize, 0.08, 0.56) - 0.12;
    addCuteEyes(shapes, [0, 0.56, eyeZ], 0.1, 0.055,
      { white: '#ffd23a', turn: 0.75, flat: 0.55 });
    for (const side of [-1, 1]) {
      shapes.softBox(0.08, 0.02, 0.03, 0.01, BLACK, [side * 0.11, 0.62, eyeZ + 0.01],
        [0, side * 0.75, side * 0.3]);                                   // eyebrows
    }
  });
  moves(head, 'walk', 'x', 0.08, 0, 2);
  // The tail: a chain of pieces, each one bent more than the one before, so that it rolls up
  // into a spiral. When the Dunkeldino whips, the tail unrolls with force, see dino.js.
  // Every piece: [length, radius at its start, how far it bends up from the piece before].
  const pieces = [[0.5, 0.24, 0.03], [0.5, 0.2, 0.05], [0.45, 0.17, 0.12], [0.36, 0.14, 0.5],
    [0.31, 0.12, 0.6], [0.27, 0.1, 0.68], [0.24, 0.085, 0.76], [0.21, 0.07, 0.84],
    [0.18, 0.06, 0.92], [0.15, 0.05, 1.0], [0.13, 0.04, 1.08]];
  let tail = null;
  let before = null;
  pieces.forEach(([length, radius, bend], k) => {
    const end = k + 1 < pieces.length ? pieces[k + 1][1] : radius * 0.6;
    const pivot = k === 0 ? [0, 1.15, -0.6] : [0, 0, -pieces[k - 1][0]];
    const piece = partAt('tail', pivot, (shapes) => {
      shapes.ball(radius, dark, [0, 0, 0]);
      shapes.cylinder(end, radius, length, dark, [0, 0, -length / 2], [-Math.PI / 2, 0, 0], 8);
    });
    piece.rotation.x = bend;
    if (k === 0) {
      moves(piece, 'wave', 'y', 0.12, 0, 1.6);               // the whole tail sways a little
      tail = piece;
    } else {
      moves(piece, 'wave', 'x', 0.03, k * 0.5, 1.6);
      piece.userData.motion.curls = true;
      before.add(piece);
    }
    before = piece;
  });
  return figureOf([body, ...legs, head, tail], 0.6);
}

/** T-Rex: green and upright as in the drawing: a thick body that flows into a long, heavy tail
    on the ground, a big square head with a jaw full of teeth that opens to bite (see trex.js),
    small arms and strong legs. */
function buildTrex() {
  const green = '#4fae47';
  const light = '#a5dc7a';
  const darkGreen = '#3a8a36';
  const legs = twoLegs(1.4, 0.45, (shapes) => {
    shapes.limb(0.3, [0, 0.05, -0.05], [0, -0.6, 0.15], green);             // thigh
    shapes.limb(0.16, [0, -0.6, 0.15], [0, -1.05, -0.12], green);
    shapes.limb(0.12, [0, -1.05, -0.12], [0, -1.3, 0.05], green);
    shapes.softBox(0.3, 0.12, 0.5, 0.05, green, [0, -1.36, 0.2]);
    addClaws(shapes, [0, -1.38, 0.44], 3, 0.12, WHITE, 0.4);
  }, 0.45);
  const body = partAt('body', [0, 0, 0], (shapes) => {
    // Neck, chest and belly, then the tail down to the ground: one bent body
    shapes.tube([[0, 3.0, 0.55], [0, 2.4, 0.35], [0, 1.8, -0.1], [0, 1.55, -0.7]], 0.42, green,
      0.72);
    shapes.tube([[0, 1.55, -0.7], [0, 1.25, -1.7], [0, 0.6, -2.8], [0.25, 0.18, -4.1]], 0.72,
      green, 0.08);
    shapes.tube([[0, 2.8, 0.75], [0, 2.3, 0.62], [0, 1.75, 0.25]], 0.3, light, 0.45);   // belly
    // A row of small plates along the back and the tail
    for (let k = 0; k < 7; k += 1) {
      const t = k / 6;
      shapes.cone(0.12 * (1 - 0.5 * t), 0.3 * (1 - 0.5 * t), darkGreen,
        [0, 2.95 - 1.9 * t * t - 0.6 * t, 0.2 - 3.4 * t], [-0.6 - 0.4 * t, 0, 0], 6);
    }
    for (const side of [-1, 1]) {
      // Small arms with two fingers
      shapes.limb(0.08, [side * 0.38, 2.35, 0.5], [side * 0.46, 2.05, 0.82], green);
      for (const finger of [-1, 1]) {
        shapes.limb(0.03, [side * 0.46, 2.05, 0.82],
          [side * (0.48 + finger * 0.03), 1.92, 0.95], green);
      }
    }
  });
  const head = partAt('head', [0, 3.15, 0.65], (shapes) => {
    shapes.softBox(0.66, 0.5, 1.05, 0.18, green, [0, 0.2, 0.42]);              // skull
    shapes.softBox(0.5, 0.16, 0.9, 0.06, light, [0, -0.04, 0.52]);             // upper teeth row
    for (let k = 0; k < 6; k += 1) {
      for (const side of [-1, 1]) {
        shapes.cone(0.03, 0.1, WHITE, [side * 0.21, -0.1, 0.18 + k * 0.13], [Math.PI, 0, 0], 5);
      }
    }
    for (const side of [-1, 1]) {
      shapes.ball(0.03, '#2a5a28', [side * 0.1, 0.32, 0.95]);                // nostrils
      shapes.softBox(0.2, 0.06, 0.12, 0.03, darkGreen, [side * 0.22, 0.47, 0.42],
        [0, 0, side * -0.3]);                                                 // brows
    }
    addCuteEyes(shapes, [0, 0.36, 0.66], 0.22, 0.09, { turn: 0.7, flat: 0.55 });
  });
  moves(head, 'walk', 'x', 0.06, 0, 2);
  const jaw = partAt('jaw', [0, -0.12, 0.05], (shapes) => {
    shapes.softBox(0.56, 0.18, 0.95, 0.07, light, [0, -0.06, 0.45]);
    for (let k = 0; k < 6; k += 1) {
      for (const side of [-1, 1]) {
        shapes.cone(0.028, 0.09, WHITE, [side * 0.19, 0.06, 0.15 + k * 0.13], [0, 0, 0], 5);
      }
    }
    shapes.ball(0.12, '#ff7aa8', [0, 0.02, 0.5], [1, 0.3, 2.2]);                // tongue
  });
  moves(jaw, 'wave', 'x', 0.04, 0, 1.5);
  jaw.userData.motion.bites = true;
  head.add(jaw);
  return figureOf([body, ...legs, head], 1.0);
}

/** A leg of meat with a white bone, about 40 cm long, for the T-Rex (trex.js). */
function buildMeat() {
  const meat = partAt('meat', [0, 0, 0], (shapes) => {
    shapes.ball(0.11, '#b5462f', [0, 0.11, 0.05], [1, 0.9, 1.4]);
    shapes.ball(0.08, '#d9705a', [0, 0.15, 0.12], [1, 0.6, 1.1]);
    shapes.limb(0.025, [0, 0.11, -0.08], [0, 0.11, -0.22], '#f4efe2');
    for (const side of [-1, 1]) {
      shapes.ball(0.035, '#f4efe2', [side * 0.025, 0.11, -0.24]);
    }
  });
  return figureOf([meat]);
}

/** Sternmonster: a striped star with a round white head, green legs and a red sombrero. */
function buildStarMonster() {
  const red = '#e8262d';
  const green = '#3fa34d';
  const yellow = '#ffd92e';
  const legs = twoLegs(0.4, 0.15, (shapes) => {
    shapes.limb(0.1, [0, 0, 0], [0, -0.3, 0], green);
    shapes.ball(0.12, green, [0, -0.36, 0.05], [1, 0.6, 1.4]);
  });
  const body = partAt('body', [0, 0.85, 0], (shapes) => {
    shapes.flat(starOutline(0.58, 0.26), 0.16, red, [0, 0, 0], [0, 0, 0], [1, 0.8, 1], 0.04);
    for (const [y, color] of [[0.08, WHITE], [-0.08, green], [-0.22, WHITE]]) {
      shapes.box(0.5, 0.06, 0.26, color, [0, y, 0]);
    }
    const head = [0, 0.56, 0];
    const headSize = [1, 1.12, 0.92];
    shapes.ball(0.26, WHITE, head, headSize);
    const eyeZ = frontZ(head, 0.26, headSize, 0.085, 0.61) - 0.03;
    addCuteEyes(shapes, [0, 0.61, eyeZ], 0.085, 0.06, { turn: 0.3 });
    addBlush(shapes, [0, 0.52, eyeZ - 0.02], 0.15, 0.04);
    addSmile(shapes, [0, 0.5, frontZ(head, 0.26, headSize, 0, 0.5) + 0.005], 0.05);
    // The sombrero: a wide brim with a rolled edge, a yellow band and little balls around it
    shapes.cylinder(0.42, 0.42, 0.03, red, [0, 0.82, 0], [0.15, 0, 0], 24);
    shapes.add(new THREE.TorusGeometry(0.42, 0.025, 6, 32), red, [0, 0.835, 0],
      [Math.PI / 2 + 0.15, 0, 0]);
    shapes.add(dome(0.18), red, [0, 0.83, -0.03], [0.15, 0, 0], [1, 1.25, 1]);
    shapes.cylinder(0.185, 0.185, 0.05, yellow, [0, 0.86, -0.025], [0.15, 0, 0], 16);
    for (let k = 0; k < 10; k += 1) {
      const angle = (k / 10) * Math.PI * 2;
      const x = Math.cos(angle) * 0.42;
      const z = Math.sin(angle) * 0.42;
      shapes.ball(0.03, yellow, [x, 0.79 - z * 0.15, z]);
    }
  });
  moves(body, 'walk', 'z', 0.08, 0, 1);
  return figureOf([body, ...legs], 0.4);
}

/** Antennenmonster: blue with yellow dots, two antennas, big black eyes and yellow claws at its
    hands, which it can throw (see antenna.js). */
function buildAntennaMonster() {
  const blue = '#5aa9f0';
  const legs = twoLegs(0.45, 0.14, (shapes) => {
    shapes.limb(0.08, [0, 0, 0], [0, -0.38, 0], blue);
    shapes.ball(0.11, blue, [0, -0.42, 0.06], [1, 0.55, 1.5]);
  });
  const body = partAt('body', [0, 0.45, 0], (shapes) => {
    shapes.limb(0.32, [0, 0.35, 0], [0, 0.85, 0], blue);
    shapes.ball(0.26, '#a6d4ff', [0, 0.42, 0.12], [0.9, 1.1, 0.8]);         // light belly
    const eyeZ = Math.sqrt(0.32 * 0.32 - 0.13 * 0.13) - 0.03;
    addCuteEyes(shapes, [0, 0.97, eyeZ], 0.13, 0.11, { pupilSize: 0.75, turn: 0.4 });
    addBlush(shapes, [0, 0.84, eyeZ - 0.02], 0.2, 0.05, 0.6);
    addSmile(shapes, [0, 0.8, 0.32], 0.05);
    for (const side of [-1, 1]) {
      shapes.limb(0.02, [side * 0.1, 1.15, 0], [side * 0.25, 1.6, 0.05], blue);
      shapes.ball(0.07, BLACK, [side * 0.26, 1.63, 0.05]);
      shapes.ball(0.018, WHITE, [side * 0.26 - 0.02, 1.66, 0.11]);
    }
    for (let k = 0; k < 5; k += 1) {
      shapes.box(0.02, 0.24, 0.02, '#2a5f9a', [-0.2 + k * 0.1, 0.48, 0.32]);
    }
    // Yellow dots all over its blue fur, but not on its face
    const dots = [[0.6, 0.3], [1.5, 0.55], [2.4, 0.3], [3.1, 0.75], [3.9, 0.45], [4.7, 0.7],
      [5.5, 0.35], [1.2, 0.85], [2.2, 0.95], [4.2, 0.95], [-0.7, 0.62], [5.0, 1.0]];
    for (const [angle, y] of dots) {
      shapes.ball(0.045, '#ffe14d', [Math.sin(angle) * 0.31, y, Math.cos(angle) * 0.31],
        [1, 1, 0.5], [0, angle, 0]);
    }
  });
  const arms = twoArms(1.05, 0.32, (shapes, side) => {
    shapes.limb(0.05, [0, 0, 0], [side * 0.35, 0.05, 0.1], blue);
    shapes.ball(0.06, blue, [side * 0.37, 0.05, 0.1]);
  }, 0.3);
  arms.forEach((arm, number) => {
    const side = number === 0 ? -1 : 1;
    // The yellow claws, as a part of their own, so that they can be thrown and grow again
    const claws = partAt('claws', [0, 0, 0], (shapes) => {
      for (let k = 0; k < 4; k += 1) {
        const angle = -0.9 + k * 0.6;
        shapes.box(0.2, 0.025, 0.025, '#ffe14d',
          [side * (0.55 + Math.cos(angle) * 0.08), 0.05 + Math.sin(angle) * 0.15, 0.1],
          [0, 0, angle * side]);
      }
    });
    moves(claws, 'wave', 'z', 0.03, number, 2);
    claws.userData.motion.isClaws = true;
    arm.add(claws);
    arm.userData.motion.throws = true;
  });
  return figureOf([body, ...legs, ...arms], 0.38);
}

/** Neandertaler: a big man in an orange fur dress with a spear. When he has thrown it, his
    hand is empty (see caveman.js). */
function buildCaveman() {
  const skin = '#f0c9a0';
  const fur = '#e8813a';
  const hair = '#6b4423';
  const legs = twoLegs(0.85, 0.17, (shapes) => {
    shapes.limb(0.12, [0, 0, 0], [0, -0.78, 0], skin);
    shapes.ball(0.14, '#a5683a', [0, -0.82, 0.08], [1, 0.55, 1.5]);        // sandals
  });
  const body = partAt('body', [0, 0.85, 0], (shapes) => {
    shapes.cylinder(0.36, 0.5, 0.95, fur, [0, 0.38, 0], [0, 0, 0], 14);
    shapes.ball(0.34, fur, [0, 0.85, 0], [1.15, 0.6, 0.85]);
    for (let k = 0; k < 9; k += 1) {
      const angle = (k / 9) * Math.PI * 2;
      shapes.cone(0.08, 0.18, '#c8652a', [Math.sin(angle) * 0.47, -0.12, Math.cos(angle) * 0.47],
        [Math.PI, 0, 0], 5);
    }
    // Dark spots on the fur
    const spots = [[0.4, 0.2], [-0.6, 0.5], [2.3, 0.3], [-2.2, 0.15], [1.4, 0.62], [-1.5, 0.35]];
    for (const [angle, y] of spots) {
      const radius = lerp(0.5, 0.36, (y + 0.1) / 0.95) + 0.005;
      shapes.ball(0.06, '#9a4a1e', [Math.sin(angle) * radius, y, Math.cos(angle) * radius],
        [1, 0.8, 0.3], [0, angle, 0]);
    }
    const head = [0, 1.27, 0.02];
    const headSize = [0.95, 1.05, 0.95];
    shapes.ball(0.31, skin, head, headSize);
    // Messy hair on top and at the back
    for (let k = 0; k < 8; k += 1) {
      const angle = (k / 8) * Math.PI * 2;
      shapes.ball(0.12, hair, [Math.sin(angle) * 0.2, 1.47 + 0.03 * (k % 2),
        Math.cos(angle) * 0.2 - 0.05]);
    }
    shapes.softBox(0.38, 0.07, 0.1, 0.03, hair, [0, 1.39, 0.27]);           // one long eyebrow
    const eyeZ = frontZ(head, 0.31, headSize, 0.1, 1.31) - 0.04;
    addCuteEyes(shapes, [0, 1.31, eyeZ], 0.1, 0.07, { turn: 0.3 });
    for (const side of [-1, 1]) {
      shapes.ball(0.07, skin, [side * 0.3, 1.27, 0], [0.5, 1, 0.8]);
    }
    shapes.ball(0.075, '#e5a77f', [0, 1.21, 0.31]);                          // nose
    addBlush(shapes, [0, 1.17, 0.24], 0.15, 0.045);
    addSmile(shapes, [0, 1.11, 0.28], 0.06, '#8a3b2a');
  });
  const arms = twoArms(1.6, 0.48, (shapes, side) => {
    shapes.limb(0.1, [0, 0, 0], [side * 0.1, -0.62, 0.05], skin);
    shapes.ball(0.11, skin, [side * 0.11, -0.7, 0.07]);
  }, 0.35);
  // The spear in his right hand: a long wooden shaft with a stone point, tied on
  const spear = partAt('spear', [0.11, -0.7, 0.07], (shapes) => {
    shapes.limb(0.03, [0, -0.6, 0], [0, 1.35, 0], '#8a5a32');
    shapes.spike(0.07, [0, 1.33, 0], [0, 1.62, 0], '#8d8a86', 5);
    shapes.cylinder(0.04, 0.04, 0.1, '#c9a36d', [0, 1.3, 0], [0, 0, 0], 6);
  });
  moves(spear, 'wave', 'z', 0.02, 0, 1);
  spear.userData.motion.isSpear = true;
  arms[1].add(spear);
  arms[1].userData.motion.throws = true;
  return figureOf([body, ...legs, ...arms], 0.55);
}

/** Puschel: a fluffy ball with yellow eyes. It hops. */
function buildPuff(color, seed) {
  const body = partAt('body', [0, 0.33, 0], (shapes) => {
    addFur(shapes, 0.28, color, 60, seed);
    for (let k = 0; k < 3; k += 1) {
      // A curl of fur on top
      shapes.ball(0.06 - k * 0.012, color, [0.02 * k, 0.3 + k * 0.05, -0.02 + 0.03 * k]);
    }
    addCuteEyes(shapes, [0, 0.07, 0.27], 0.11, 0.085,
      { white: '#ffd92e', pupilSize: 0.6, turn: 0.35 });
    addBlush(shapes, [0, -0.04, 0.27], 0.17, 0.045, 0.5);
    addSmile(shapes, [0, -0.04, 0.31], 0.03);
    for (const side of [-1, 1]) {
      shapes.ball(0.07, '#ff9fd0', [side * 0.13, -0.27, 0.12], [1, 0.6, 1.3]);   // feet
    }
  });
  return figureOf([body], 0.3);
}

/** Fleischfressende Pflanze: a green stem from a brown root, with a red head full of white
    spots that opens and shuts. */
function buildPlant(headColor, spotColor) {
  const green = '#4fae47';
  const lips = '#9a1020';
  const root = partAt('root', [0, 0, 0], (shapes) => {
    shapes.ball(0.36, '#8b5a2b', [0, 0.12, 0], [1, 0.55, 1]);
    for (let k = 0; k < 5; k += 1) {
      const angle = (k / 5) * Math.PI * 2;
      shapes.limb(0.04, [0, 0.05, 0], [Math.sin(angle) * 0.5, -0.02, Math.cos(angle) * 0.5],
        '#8b5a2b');
    }
    for (const side of [-1, 1]) {
      shapes.flat(leafOutline(0.14, 0.6), 0.03, green, [side * 0.3, 0.3, 0.05],
        [0, 0, side * -0.9], [1, 1, 1], 0.01);
    }
  });
  const stem = partAt('stem', [0, 0.2, 0], (shapes) => {
    shapes.tube([[0, 0, 0], [0.12, 0.7, 0], [0, 1.4, 0.05], [0, 1.85, 0.25]], 0.08, green, 0.07);
    for (const [y, side] of [[0.6, 1], [1.05, -1]]) {
      shapes.flat(leafOutline(0.09, 0.38), 0.02, '#6cc25a', [side * 0.2, y, 0.02],
        [0, 0, side * -1.1]);
    }
  });
  moves(stem, 'wave', 'z', 0.08, 0, 1.1);
  const lower = partAt('lowerJaw', [0, 1.9, 0.3], (shapes) => {
    shapes.add(dome(0.34), headColor, [0, 0, 0], [Math.PI, 0, 0], [1, 0.6, 1]);
    shapes.add(new THREE.TorusGeometry(0.33, 0.025, 6, 28), lips, [0, 0, 0], [Math.PI / 2, 0, 0]);
    shapes.ball(0.15, '#ff7aa8', [0, -0.03, 0.04], [1.1, 0.3, 1.5]);           // tongue
    for (let k = 0; k < 8; k += 1) {
      const angle = (k / 8) * Math.PI * 2;
      shapes.cone(0.035, 0.12, WHITE, [Math.sin(angle) * 0.3, 0.05, Math.cos(angle) * 0.3],
        [0, 0, 0], 5);
    }
  }, DOUBLE_MATERIAL);
  const upper = partAt('upperJaw', [0, 1.9, 0.0], (shapes) => {
    const top = [0, 0, 0.3];
    const topSize = [1, 0.7, 1];
    shapes.add(dome(0.34), headColor, top, [0, 0, 0], topSize);
    shapes.add(new THREE.TorusGeometry(0.33, 0.025, 6, 28), lips, top, [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 6; k += 1) {
      // The spots sit at the sides and at the back, the eyes are in front
      const angle = 1.1 + (k / 5) * (Math.PI * 2 - 2.2);
      const up = 0.08 + 0.06 * (k % 2);
      shapes.ball(0.045, spotColor,
        [Math.sin(angle) * 0.27, up + 0.03, 0.3 + Math.cos(angle) * 0.27], [1, 0.6, 1]);
    }
    for (let k = 0; k < 8; k += 1) {
      const angle = (k / 8 + 1 / 16) * Math.PI * 2;
      shapes.cone(0.035, 0.12, WHITE, [Math.sin(angle) * 0.3, -0.04, 0.3 + Math.cos(angle) * 0.3],
        [Math.PI, 0, 0], 5);
    }
    const eyeZ = frontZ(top, 0.34, topSize, 0.12, 0.13) - 0.03;
    addCuteEyes(shapes, [0, 0.13, eyeZ], 0.12, 0.085, { turn: 0.35, pupilSize: 0.75 });
  }, DOUBLE_MATERIAL);
  moves(upper, 'wave', 'x', 0.35, 0, 2.2);
  upper.userData.motion.isOpening = true;
  stem.add(lower, upper);                 // the head sways with the stem
  return figureOf([root, stem]);
}

/** Spinne: red, with a black cross on its back, green horns and four legs on each side. Its
    eyes are a part of their own that shines: when it attacks, all the rest vanishes (see
    spider.js). */
function buildSpider() {
  const red = '#e02a2a';
  const head = [0, 0.05, 0.36];
  const headSize = [1, 0.85, 1];
  const eyeZ = frontZ(head, 0.21, headSize, 0.075, 0.08) - 0.02;
  const body = partAt('body', [0, 0.42, 0], (shapes) => {
    shapes.ball(0.32, red, [0, 0.05, -0.12], [1, 0.7, 1.35]);
    shapes.softBox(0.06, 0.04, 0.55, 0.015, BLACK, [0, 0.27, -0.12]);
    shapes.softBox(0.42, 0.04, 0.06, 0.015, BLACK, [0, 0.27, -0.02]);
    shapes.ball(0.21, red, head, headSize);
    for (const side of [-1, 1]) {
      shapes.cone(0.04, 0.18, '#46c04a', [side * 0.09, 0.25, 0.4], [-0.3, 0, side * -0.35], 6);
      shapes.cone(0.012, 0.05, WHITE, [side * 0.035, -0.06, 0.55], [Math.PI, 0, 0], 4);  // fangs
    }
    addBlush(shapes, [0, 0.0, eyeZ - 0.03], 0.13, 0.03, 0.6);
  });
  moves(body, 'wave', 'y', 0, 0, 1);
  body.userData.motion.vanishes = true;
  const eyes = partAt('eyes', [0, 0.42, 0], (shapes) => {
    for (const side of [-1, 1]) {
      shapes.ball(0.03, '#ff3030', [side * 0.05, 0.19, 0.5]);              // two small eyes
    }
    addCuteEyes(shapes, [0, 0.08, eyeZ], 0.075, 0.06, { turn: 0.3 });
  }, GLOW_MATERIAL);
  const parts = [body, eyes];
  // Eight long legs, arched as in the drawing: up to a high knee, then down to the ground. The
  // front legs point forward, the back legs backward, the front ones are the longest.
  const arch = [[0, 0], [0.2, 0.25], [0.42, 0.35], [0.67, 0.2], [0.85, -0.16], [0.93, -0.44]];
  const fans = [0.75, 0.25, -0.25, -0.7];
  const reaches = [1.1, 1, 0.95, 1.05];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k += 1) {
      const points = arch.map(([x, y]) => [side * x * reaches[k], y, 0]);
      const leg = partAt('leg', [side * 0.22, 0.45, 0.24 - k * 0.14], (shapes) => {
        shapes.tube(points, 0.042, red, 0.016);
        shapes.ball(0.045, '#b81c1c', points[2]);                            // knee
        shapes.ball(0.024, '#8f1515', points[5]);                            // foot
      });
      leg.rotation.y = -side * fans[k];
      // Four legs step together, the other four in between: each foot is lifted while it
      // swings forward (see motion.steps in animateCreature()), and none slides on the ground
      parts.push(moves(leg, 'walk', 'y', 0.19 / Math.cos(fans[k]), (k % 2) * Math.PI));
      Object.assign(leg.userData.motion, { vanishes: true, steps: side, lift: 0.28 });
    }
  }
  return figureOf(parts, 0.62);
}


// ----- Flying monsters -----

/** Fledermaus: black, with pointed wings, red eyes and yellow teeth. */
function buildBat() {
  const body = partAt('body', [0, 0, 0], (shapes) => {
    shapes.ball(0.12, BLACK, [0, 0, 0], [1, 1.1, 1.2]);
    shapes.ball(0.08, '#4a4552', [0, -0.02, 0.07], [1, 1.2, 0.7]);          // fluffy belly
    const head = [0, 0.11, 0.12];
    shapes.ball(0.11, BLACK, head);
    for (const side of [-1, 1]) {
      shapes.cone(0.05, 0.15, BLACK, [side * 0.07, 0.23, 0.1], [0, 0, side * -0.35], 6);
      shapes.cone(0.028, 0.09, '#ff8fb3', [side * 0.068, 0.22, 0.125], [0, 0, side * -0.35], 6);
      shapes.cone(0.012, 0.04, '#ffe14d', [side * 0.02, 0.05, 0.22], [Math.PI, 0, 0], 4);
    }
    const eyeZ = frontZ(head, 0.11, [1, 1, 1], 0.045, 0.13) - 0.015;
    addCuteEyes(shapes, [0, 0.13, eyeZ], 0.045, 0.035,
      { pupil: '#e02020', pupilSize: 0.7, turn: 0.35 });
  });
  const outline = [[0, 0.02], [0.16, 0.1], [0.34, 0.14], [0.45, 0.04], [0.38, -0.04], [0.3, 0.0],
    [0.22, -0.07], [0.14, -0.02], [0.06, -0.06]];
  const parts = [body];
  for (const side of [-1, 1]) {
    const wing = partAt('wing', [side * 0.08, 0.02, 0], (shapes) => {
      const turn = [Math.PI / 2, 0, 0];
      shapes.flat(side < 0 ? mirrored(outline) : outline, 0.02, '#2a2630', [0, 0, 0], turn);
      // Thin bones from the shoulder to the points of the wing
      for (const [x, z] of [[0.42, 0.05], [0.32, 0.12], [0.21, -0.05]]) {
        shapes.limb(0.008, [0, 0.012, 0.02], [side * x, 0.012, z], '#4a4552');
      }
    });
    parts.push(moves(wing, 'flap', 'z', 0.8, side < 0 ? Math.PI : 0, 14));
  }
  return figureOf(parts);
}

/** Flugsaurier: an orange flying lizard with huge wings, a black zigzag on them and a small
    round head with a beak. */
function buildPterosaur() {
  const orange = '#f08a2a';
  const darkOrange = '#d9701a';
  const body = partAt('body', [0, 0, 0], (shapes) => {
    shapes.limb(0.28, [0, 0, -0.7], [0, 0, 0.6], orange);
    shapes.ball(0.22, '#ffc27a', [0, -0.1, 0.05], [1, 0.7, 2.4]);           // light belly
    const head = [0, 0.15, 0.95];
    shapes.ball(0.3, orange, head);
    shapes.cone(0.1, 0.6, darkOrange, [0, 0.1, 1.45], [Math.PI / 2, 0, 0], 8);
    shapes.cone(0.08, 0.45, darkOrange, [0, 0.45, 0.82], [-0.7, 0, 0], 6);
    const eyeZ = frontZ(head, 0.3, [1, 1, 1], 0.17, 0.24) - 0.04;
    addCuteEyes(shapes, [0, 0.24, eyeZ], 0.17, 0.08, { turn: 0.6 });
    addBlush(shapes, [0, 0.1, 1.17], 0.18, 0.04, 0.8);
    shapes.cone(0.12, 0.7, orange, [0, -0.05, -1.1], [-Math.PI / 2, 0, 0], 8);
    for (const side of [-1, 1]) {
      shapes.limb(0.05, [side * 0.12, -0.2, -0.4], [side * 0.15, -0.5, -0.6], '#c76a1d');
    }
  });
  const outline = [[0, 0.5], [1.2, 0.55], [2.4, 0.4], [3.4, 0.1], [2.6, -0.2], [1.6, -0.35],
    [0.7, -0.5], [0, -0.45]];
  const parts = [body];
  for (const side of [-1, 1]) {
    const wing = partAt('wing', [side * 0.2, 0.05, 0.1], (shapes) => {
      const turn = [Math.PI / 2, 0, 0];
      shapes.flat(side < 0 ? mirrored(outline) : outline, 0.05, orange, [0, 0, 0], turn);
      const zigzag = zigzagOutline(2.6, 0.18, 6, 0.06);
      shapes.flat(side < 0 ? mirrored(zigzag) : zigzag, 0.07, BLACK, [side * 1.5, 0, 0.1], turn);
      // The long finger bone along the front edge of the wing
      shapes.limb(0.04, [0, 0.03, -0.5], [side * 3.3, 0.03, -0.1], darkOrange);
    });
    parts.push(moves(wing, 'flap', 'z', 0.45, side < 0 ? Math.PI : 0, 3));
  }
  return figureOf(parts);
}

/** Rumpelvogel: a red bird with a yellow flame on its head, one blue and one pink wing and
    thin black legs. */
function buildFlameBird() {
  const red = '#e8262d';
  const body = partAt('body', [0, 0, 0], (shapes) => {
    const shape = [0.85, 1.2, 0.8];
    shapes.ball(0.42, red, [0, 0, 0], shape);
    shapes.ball(0.3, '#ff6b4a', [0, -0.12, 0.12], [0.85, 1.1, 0.75]);        // lighter belly
    for (const [x, tilt, height] of [[-0.12, 0.4, 0.38], [0, 0, 0.5], [0.12, -0.4, 0.36]]) {
      shapes.drop(0.1, height, '#ffd92e', [x, 0.46, 0], [1, 1, 0.6], [0, 0, tilt]);
    }
    shapes.drop(0.05, 0.28, '#ff9a2a', [0, 0.5, 0.03], [1, 1, 0.6]);
    const eyeZ = frontZ([0, 0, 0], 0.42, shape, 0.13, 0.22) - 0.03;
    addCuteEyes(shapes, [0, 0.22, eyeZ], 0.13, 0.075, { turn: 0.45 });
    addBlush(shapes, [0, 0.1, eyeZ - 0.02], 0.2, 0.045, 0.6);
    shapes.cone(0.05, 0.12, '#ff9a2a', [0, 0.12, 0.37], [Math.PI / 2, 0, 0], 6);
    for (const side of [-1, 1]) {
      shapes.limb(0.02, [side * 0.12, -0.45, 0], [side * 0.14, -0.85, 0.02], BLACK);
      for (const toe of [-0.5, 0, 0.5]) {
        shapes.limb(0.012, [side * 0.14, -0.86, 0.02],
          [side * 0.14 + Math.sin(toe) * 0.12, -0.88, 0.02 + Math.cos(toe) * 0.12], BLACK);
      }
    }
    for (const [x, turn] of [[-0.08, 0.35], [0, 0], [0.08, -0.35]]) {
      // Tail feathers
      shapes.flat(leafOutline(0.06, 0.4), 0.02, red, [x, -0.2, -0.38], [-1.1, 0, turn]);
    }
  });
  const parts = [body];
  for (const side of [-1, 1]) {
    const feathers = [];
    for (let k = 0; k <= 10; k += 1) {
      const angle = -1.2 + (k / 10) * 2.4;
      const length = k % 2 === 0 ? 0.75 : 0.55;
      feathers.push([Math.cos(angle) * length * 0.9 + 0.15, Math.sin(angle) * length * 0.5]);
    }
    const outline = [[0, 0.12], ...feathers.reverse(), [0, -0.12]];
    const wing = partAt('wing', [side * 0.3, 0.1, 0], (shapes) => {
      shapes.flat(side < 0 ? mirrored(outline) : outline, 0.04, side < 0 ? '#7fd0ff' : '#ff8fd0',
        [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 0.01);
    });
    parts.push(moves(wing, 'flap', 'z', 0.6, side < 0 ? Math.PI : 0, 8));
  }
  return figureOf(parts);
}

/** Schmetterling: pink wings with black stripes, a black spiky body. */
function buildButterfly() {
  const body = partAt('body', [0, 0, 0], (shapes) => {
    shapes.limb(0.05, [0, 0, -0.18], [0, 0, 0.14], BLACK);
    shapes.ball(0.065, BLACK, [0, 0.02, 0.2]);
    addCuteEyes(shapes, [0, 0.03, 0.245], 0.03, 0.022, { turn: 0.5 });
    for (const side of [-1, 1]) {
      shapes.limb(0.008, [side * 0.02, 0.07, 0.22], [side * 0.09, 0.18, 0.33], BLACK);
      shapes.ball(0.018, BLACK, [side * 0.09, 0.18, 0.33]);
      for (let k = 0; k < 3; k += 1) {
        shapes.cone(0.02, 0.07, BLACK, [side * 0.05, 0, -0.1 + k * 0.1], [0, 0, side * -1.3], 4);
      }
    }
  });
  const parts = [body];
  for (const side of [-1, 1]) {
    const wing = partAt('wing', [side * 0.04, 0, 0], (shapes) => {
      const turn = [Math.PI / 2, 0, 0];
      const front = roundWing(0.45, 0.34);
      const back = roundWing(0.36, 0.28);
      shapes.flat(side < 0 ? mirrored(front) : front, 0.012, '#e58cf0', [0, 0, 0.1], turn,
        [1, 1, 1]);
      shapes.flat(side < 0 ? mirrored(back) : back, 0.012, '#c870e0', [0, 0, -0.14], turn);
      for (let k = 0; k < 3; k += 1) {
        shapes.box(0.018, 0.02, 0.24, BLACK, [side * (0.1 + k * 0.1), 0, 0.02]);
      }
      shapes.ball(0.04, '#fff0ff', [side * 0.36, 0.01, 0.12], [1, 0.3, 1]);    // light spots
      shapes.ball(0.03, '#fff0ff', [side * 0.27, 0.01, -0.2], [1, 0.3, 1]);
    });
    parts.push(moves(wing, 'flap', 'z', 0.9, side < 0 ? Math.PI : 0, 11));
  }
  return figureOf(parts);
}


// ----- Peaceful animals and strange walkers -----

/** Flugzeugwesen: a pink airplane body with a smiling white head, walking on four grey legs. */
function buildPlaneCreature() {
  const pink = '#f27aa0';
  const grey = '#8d8d92';
  const legs = fourLegs([0.25, 1.05, 0.55, -0.55], (shapes) => {
    shapes.limb(0.07, [0, 0, 0], [0, -0.95, 0], grey);
    shapes.ball(0.1, '#5c5c60', [0, -1.0, 0.04], [1, 0.6, 1.3]);
  });
  const body = partAt('body', [0, 1.2, 0], (shapes) => {
    shapes.limb(0.3, [0, 0, -1.0], [0, 0.05, 0.85], pink);
    shapes.softBox(2.1, 0.08, 0.5, 0.035, pink, [0, 0.1, 0.05]);
    shapes.softBox(0.9, 0.07, 0.3, 0.03, pink, [0, 0.12, -1.15]);
    shapes.flat([[0, 0], [0.45, 0], [0.1, 0.65], [-0.1, 0.62]], 0.06, pink, [0, 0.15, -1.15],
      [0, Math.PI / 2, 0], [1, 1, 1], 0.015);
    for (const side of [-1, 1]) {
      // Round windows along both sides
      for (let k = 0; k < 3; k += 1) {
        shapes.ball(0.06, '#bfe8ff', [side * 0.28, 0.1, -0.55 + k * 0.3], [0.3, 1, 1]);
      }
      shapes.ball(0.05, '#e8262d', [side * 1.05, 0.1, 0.05], [0.4, 0.8, 1]);   // lights
    }
    const head = [0, 0.3, 1.05];
    const headSize = [1, 1.05, 0.95];
    shapes.ball(0.33, WHITE, head, headSize);
    const eyeZ = frontZ(head, 0.33, headSize, 0.11, 0.4) - 0.03;
    addCuteEyes(shapes, [0, 0.4, eyeZ], 0.11, 0.07, { turn: 0.3 });
    addBlush(shapes, [0, 0.28, eyeZ - 0.02], 0.18, 0.045);
    addSmile(shapes, [0, 0.27, frontZ(head, 0.33, headSize, 0, 0.27) + 0.005], 0.07);
    shapes.cone(0.05, 0.1, BLACK, [0, 0.12, 1.38], [Math.PI / 2, 0, 0], 8);          // nose
  });
  return figureOf([body, ...legs], 0.8);
}

/** Pferd: brown, with a black mane and tail and grey hooves. */
function buildHorse() {
  const brown = '#b5652b';
  const light = '#c98a55';
  const black = '#22191a';
  const legs = fourLegs([0.22, 1.0, 0.72, -0.72], (shapes, side, isFront) => {
    const knee = [0, -0.48, isFront ? 0.04 : -0.06];
    shapes.limb(isFront ? 0.11 : 0.13, [0, 0, 0], knee, brown);
    shapes.ball(0.08, brown, knee);
    shapes.limb(0.065, knee, [0, -0.86, 0], brown);
    shapes.ball(0.075, brown, [0, -0.86, 0.01]);                             // fetlock
    shapes.cylinder(0.085, 0.11, 0.12, '#8a8a8a', [0, -0.94, 0.01], [0, 0, 0], 10);
  }, 0.45);
  const body = partAt('body', [0, 1.22, 0], (shapes) => {
    shapes.ball(0.42, brown, [0, 0, 0], [0.85, 0.85, 2.0]);
    shapes.ball(0.4, brown, [0, 0.05, 0.55], [0.95, 0.95, 1.05]);             // chest
    shapes.ball(0.4, brown, [0, 0.06, -0.55], [0.98, 0.95, 1.05]);            // hind
    shapes.ball(0.32, light, [0, -0.15, 0.1], [0.9, 0.6, 2.0]);               // light belly
  });
  const neck = partAt('neck', [0, 1.4, 0.72], (shapes) => {
    shapes.limb(0.21, [0, 0, 0], [0, 0.52, 0.32], brown);
    const head = [0, 0.66, 0.52];
    const headSize = [0.8, 0.9, 1.5];
    shapes.ball(0.2, brown, head, headSize);
    shapes.ball(0.16, light, [0, 0.56, 0.8], [0.85, 0.8, 1]);                // muzzle
    shapes.ball(0.05, WHITE, [0, 0.72, 0.8], [0.6, 1.6, 0.4], [-0.5, 0, 0]);  // white blaze
    for (const side of [-1, 1]) {
      shapes.ball(0.025, '#3a2418', [side * 0.07, 0.56, 0.95], [1, 0.7, 0.5]);  // nostrils
      shapes.cone(0.055, 0.16, brown, [side * 0.08, 0.92, 0.42], [-0.2, 0, side * -0.25], 8);
      shapes.cone(0.03, 0.1, '#e0a48a', [side * 0.08, 0.91, 0.45], [-0.2, 0, side * -0.25], 6);
    }
    const eyeZ = frontZ(head, 0.2, headSize, 0.13, 0.72) - 0.05;
    addCuteEyes(shapes, [0, 0.72, eyeZ], 0.13, 0.045, { pupil: '#3a2418', turn: 0.8 });
    // Mane: strands along the top of the neck, and a tuft on the forehead
    for (let k = 0; k < 7; k += 1) {
      const t = k / 6;
      shapes.drop(0.07, 0.3, black, [0.03 * (k % 2), 0.1 + t * 0.62, -0.14 + t * 0.42],
        [1, 1, 0.6], [-1.9 + t * 0.3, 0, (k % 2 === 0 ? 1 : -1) * 0.25]);
    }
    shapes.drop(0.05, 0.2, black, [0, 0.86, 0.48], [1, 1, 0.6], [2.0, 0, 0]);    // forelock
  });
  moves(neck, 'walk', 'x', 0.06, 0, 2);
  neck.userData.motion.grazes = true;
  const tail = partAt('tail', [0, 1.38, -0.9], (shapes) => {
    shapes.limb(0.06, [0, 0, 0], [0, -0.15, -0.2], black);
    for (const [x, turn, length] of [[-0.05, -0.15, 0.75], [0, 0, 0.85], [0.05, 0.15, 0.7]]) {
      shapes.drop(0.1, length, black, [x, -0.15, -0.22], [1, 1, 0.7],
        [-Math.PI * 0.82, 0, turn]);
    }
  });
  moves(tail, 'wave', 'z', 0.2, 0, 2.5);
  return figureOf([body, ...legs, neck, tail], 0.75);
}

/** Meerschweinchen: a small furry animal, brown with a cream patch, or in other colors: fur and
    patch. */
function buildGuineaPig(brown = '#9b6235', cream = '#f1e2c8') {
  const body = partAt('body', [0, 0.16, 0], (shapes) => {
    shapes.ball(0.18, brown, [0, 0, 0], [0.9, 0.85, 1.3]);
    shapes.ball(0.12, cream, [0, 0.08, -0.1], [1.1, 0.75, 1.1]);              // white patch
    for (let k = 0; k < 7; k += 1) {
      shapes.cone(0.05, 0.12, brown, [0, 0.1 + 0.02 * (k % 2), -0.18 + k * 0.05], [-1.1, 0, 0], 5);
    }
    shapes.ball(0.12, cream, [0, 0.02, 0.18], [0.9, 0.8, 0.8]);
    addCuteEyes(shapes, [0, 0.07, 0.235], 0.07, 0.035, { turn: 0.6 });
    for (const side of [-1, 1]) {
      shapes.ball(0.045, '#d49a8a', [side * 0.1, 0.15, 0.13], [1, 0.6, 0.4]);    // ears
      shapes.ball(0.035, cream, [side * 0.09, -0.14, 0.12], [1, 0.5, 1.3]);       // feet
      for (const tilt of [-0.15, 0.15]) {
        shapes.limb(0.003, [side * 0.045, 0.01, 0.29],
          [side * 0.11, 0.01 + tilt * 0.2, 0.28], '#8a7060');                     // whiskers
      }
    }
    shapes.ball(0.022, '#e07a8a', [0, 0.02, 0.3]);
    addBlush(shapes, [0, -0.01, 0.24], 0.09, 0.022, 0.6);
  });
  moves(body, 'walk', 'z', 0.06, 0, 1);
  return figureOf([body], 0.2);
}


// ----- In the sea and in the lagoon -----

/** Oktopus: a pink head with big black eyes and eight curly arms. */
function buildOctopus() {
  const pink = '#f48fd0';
  const head = partAt('head', [0, 0.3, 0], (shapes) => {
    const top = [0, 0.55, -0.05];
    const topSize = [1, 1.15, 1];
    shapes.ball(0.6, pink, top, topSize);
    const spots = [[-0.3, 0.95, 0.07], [0.22, 1.05, 0.05], [0.38, 0.8, 0.06], [-0.12, 1.15, 0.045]];
    for (const [x, y, size] of spots) {
      shapes.ball(size, '#e070b8', [x, y, frontZ(top, 0.6, topSize, x, y)], [1, 1, 0.4]);
    }
    addCuteEyes(shapes, [0, 0.45, 0.42], 0.22, 0.17,
      { white: BLACK, pupil: BLACK, turn: 0.3, flat: 0.6 });
    addBlush(shapes, [0, 0.26, 0.46], 0.36, 0.07, 0.5);
    addSmile(shapes, [0, 0.27, 0.53], 0.07);
  });
  const parts = [head];
  for (let k = 0; k < 8; k += 1) {
    const angle = (k / 8) * Math.PI * 2;
    const arm = partAt('arm', [Math.sin(angle) * 0.35, 0.2, Math.cos(angle) * 0.35], (shapes) => {
      shapes.tube([[0, 0, 0], [0.45, -0.3, 0], [0.85, -0.25, 0], [1.05, 0.0, 0], [0.92, 0.15, 0],
        [0.82, 0.05, 0]], 0.1, pink, 0.03);
      for (const [x, y] of [[0.25, -0.26], [0.5, -0.38], [0.75, -0.34]]) {
        shapes.ball(0.03, '#ffd0ec', [x, y, 0]);                               // suckers
      }
    });
    arm.rotation.y = angle - Math.PI / 2;
    parts.push(moves(arm, 'wave', 'z', 0.25, k * 0.8, 2));
  }
  return figureOf(parts);
}

/** Tinti: a pink squid with purple stripes, a white eye and black and blue striped arms. */
function buildSquid() {
  const pink = '#f25ab4';
  const body = partAt('body', [0, 0, 0], (shapes) => {
    shapes.ball(0.42, pink, [0, 0, 0.05], [0.9, 0.85, 1.75]);
    for (const x of [-0.18, 0, 0.18]) {
      const top = frontZ([0, 0, 0], 0.42, [0.9, 1.75, 0.85], x, 0);
      shapes.softBox(0.05, 0.06, 0.8, 0.02, '#7a3fc0', [x, top - 0.01, 0.05]);
    }
    for (const side of [-1, 1]) {
      // Two fins at the back
      shapes.flat([[0, 0], [0.3, -0.12], [0.05, -0.42]], 0.03, '#d84aa0',
        [side * 0.25, 0.05, -0.45], [Math.PI / 2, 0, side * 0.25], [side, 1, 1], 0.01);
    }
    addCuteEyes(shapes, [0, 0.12, 0.62], 0.22, 0.1, { turn: 0.55 });
    addBlush(shapes, [0, -0.04, 0.68], 0.22, 0.04, 0.5);
    shapes.ball(0.09, '#5a2a9a', [0, -0.08, 0.78], [1.3, 0.8, 0.6]);
  });
  const parts = [body];
  for (let k = 0; k < 6; k += 1) {
    const angle = (k / 6) * Math.PI * 2;
    const arm = partAt('arm', [Math.cos(angle) * 0.18, Math.sin(angle) * 0.18, -0.5], (shapes) => {
      for (let piece = 0; piece < 5; piece += 1) {
        const color = piece % 2 === 0 ? BLACK : '#2a9aa8';
        shapes.limb(0.06 - piece * 0.008, [0, 0, -piece * 0.22], [0, 0, -(piece + 1) * 0.22],
          color);
      }
    });
    parts.push(moves(arm, 'wave', 'x', 0.25, k * 1.1, 4));
  }
  return figureOf(parts);
}

/** Sepia: a round light blue animal with big eyes that carries a brown boat with a red flag. */
function buildCuttlefish() {
  const blue = '#7fd6ff';
  const brown = '#7a4a2a';
  const body = partAt('body', [0, -1.15, 0], (shapes) => {
    shapes.ball(0.55, blue, [0, 0, 0], [1, 0.9, 1.1]);
    for (const side of [-1, 1]) {
      shapes.limb(0.06, [side * 0.25, 0.35, 0], [side * 0.3, 0.9, 0], blue);
      shapes.flat(leafOutline(0.12, 0.5), 0.03, blue, [side * 0.35, -0.5, 0], [0, 0, side * 0.8],
        [1, 1, 1], 0.01);
    }
    addCuteEyes(shapes, [0, 0.1, 0.48], 0.24, 0.13, { turn: 0.5 });
    addBlush(shapes, [0, -0.07, 0.5], 0.33, 0.06, 0.6);
    addSmile(shapes, [0, -0.12, 0.6], 0.06);
    shapes.limb(0.06, [0, 0.4, 0.1], [0, 0.9, 0.1], blue);
    for (let k = 0; k < 5; k += 1) {
      shapes.box(0.03, 0.6, 0.03, '#4fb2e0', [-0.3 + k * 0.15, 0, -0.58]);
    }
  });
  moves(body, 'wave', 'z', 0.08, 0, 1.5);
  const boat = partAt('boat', [0, 0, 0], (shapes) => {
    shapes.add(dome(0.6), brown, [0, 0.05, 0], [Math.PI, 0, 0], [1, 0.55, 2.0]);
    for (const y of [-0.08, -0.18]) {
      shapes.add(new THREE.TorusGeometry(0.6, 0.012, 4, 32), '#5a3a20', [0, y, 0],
        [Math.PI / 2, 0, 0], [1, 2.0, 1]);                                        // planks
    }
    shapes.box(1.15, 0.06, 2.3, '#a8784a', [0, 0.05, 0]);
    shapes.add(new THREE.TorusGeometry(0.6, 0.035, 5, 32), '#8a5a30', [0, 0.09, 0],
      [Math.PI / 2, 0, 0], [0.97, 1.95, 1]);                                      // rim
    shapes.cylinder(0.04, 0.05, 1.5, '#5a3a20', [0, 0.8, 0.2], [0, 0, 0], 8);
    shapes.flat([[0, 0], [0.55, -0.18], [0, -0.38]], 0.02, '#e8262d', [0.03, 1.5, 0.2]);
    shapes.ball(0.05, '#ffd92e', [0, 1.57, 0.2]);
  });
  moves(boat, 'wave', 'x', 0.05, 0, 1.2);
  return figureOf([body, boat]);
}

/** Koralle: orange branches with purple and green spots, on the sea floor. */
function buildCoral(seed) {
  const random = createRandom(seed);
  const orange = '#e8742a';
  const tip = '#f08a3a';
  const coral = partAt('coral', [0, 0, 0], (shapes) => {
    shapes.ball(0.45, '#d9641f', [0, 0.1, 0], [1, 0.5, 1]);
    for (let k = 0; k < 7; k += 1) {
      const angle = (k / 7) * Math.PI * 2 + random();
      const lean = 0.1 + random() * 0.3;
      const height = 1.2 + random() * 1.6;
      const top = [Math.sin(angle) * lean * height, height, Math.cos(angle) * lean * height];
      const bend = [top[0] * 0.2 + Math.sin(angle) * 0.25, height * 0.55,
        top[2] * 0.2 + Math.cos(angle) * 0.25];
      shapes.tube([[0, 0, 0], bend, top], 0.18, orange, 0.11);
      shapes.ball(0.1, tip, top);                                             // round tip
      // A small side branch
      const end = [bend[0] + Math.cos(angle) * 0.35, bend[1] + 0.45,
        bend[2] - Math.sin(angle) * 0.35];
      const middle = [lerp(bend[0], end[0], 0.5), bend[1] + 0.15, lerp(bend[2], end[2], 0.5)];
      shapes.tube([bend, middle, end], 0.09, orange, 0.07);
      shapes.ball(0.065, tip, end);
      for (let spot = 0; spot < 6; spot += 1) {
        const t = 0.15 + spot * 0.14;
        const along = [lerp(0, top[0], t), lerp(0, height, t), lerp(0, top[2], t)];
        const color = spot % 2 === 0 ? '#6a3fc0' : '#2e9e4a';
        const around = random() * Math.PI * 2;
        shapes.ball(0.07, color, [along[0] + Math.sin(around) * 0.15, along[1],
          along[2] + Math.cos(around) * 0.15], [1, 1.3, 1]);
      }
    }
  });
  moves(coral, 'wave', 'z', 0.03, seed, 0.8);
  return figureOf([coral]);
}

/** Seerose: a green leaf on the water with a pink flower with yellow curls and purple stems. */
function buildWaterLily() {
  const lily = partAt('lily', [0, 0, 0], (shapes) => {
    // The round leaf with a notch, as water lilies have
    const leaf = new THREE.CylinderGeometry(0.75, 0.75, 0.04, 28, 1, false, 0.25,
      Math.PI * 2 - 0.5);
    shapes.add(leaf, '#3fa34d', [0, 0.02, 0]);
    for (let k = 0; k < 6; k += 1) {
      const angle = 0.6 + (k / 6) * (Math.PI * 2 - 1.2);
      shapes.box(0.62, 0.012, 0.015, '#5cc066',
        [Math.sin(angle) * 0.36, 0.045, Math.cos(angle) * 0.36], [0, angle - Math.PI / 2, 0]);
    }
    // Two rings of pointed petals that open like a bowl
    const rings = [[8, 0.95, 0.5, '#ff4fa3', 0], [6, 0.45, 0.42, '#e02a7a', 0.5]];
    for (const [count, tilt, length, color, shift] of rings) {
      const out = 0.05 + Math.sin(tilt) * length * 0.5;
      const up = 0.06 + Math.cos(tilt) * length * 0.5;
      for (let k = 0; k < count; k += 1) {
        const angle = ((k + shift) / count) * Math.PI * 2;
        shapes.flat(leafOutline(0.1, length), 0.02, color,
          [Math.sin(angle) * out, up, Math.cos(angle) * out], tiltThenTurn(tilt, angle));
      }
    }
    for (let k = 0; k < 5; k += 1) {
      const angle = (k / 5) * Math.PI * 2;
      const x = Math.sin(angle) * 0.06;
      const z = Math.cos(angle) * 0.06;
      shapes.tube([[x, 0.2, z], [x * 1.5, 0.55, z * 1.5], [x * 2.5, 0.65, z * 2.5]], 0.012,
        '#ffd92e', 0.01);
      shapes.ball(0.035, '#ffd92e', [x * 2.6, 0.66, z * 2.6]);
    }
    for (let k = 0; k < 3; k += 1) {
      const angle = (k / 3) * Math.PI * 2;
      shapes.limb(0.03, [Math.sin(angle) * 0.2, 0, Math.cos(angle) * 0.2],
        [Math.sin(angle) * 0.6, -2.2, Math.cos(angle) * 0.6], '#6a3fc0');
    }
  });
  moves(lily, 'wave', 'z', 0.04, 0, 0.9);
  return figureOf([lily]);
}


// ----- Swords -----

/** A sword as in the drawing: a yellow handle and cross guard and a black blade. */
function buildSword() {
  return figureOf([swordPart()]);
}

/** The sword as one moving part, also for the glass case. */
function swordPart() {
  const gold = '#ffd92e';
  return partAt('sword', [0, 0, 0], (shapes) => {
    shapes.cylinder(0.035, 0.035, 0.28, gold, [0, 0.15, 0], [0, 0, 0], 10);
    for (let k = 0; k < 4; k += 1) {
      shapes.cylinder(0.039, 0.039, 0.02, '#e0a81a', [0, 0.05 + k * 0.065, 0], [0, 0, 0], 10);
    }
    shapes.ball(0.055, gold, [0, 0.31, 0]);
    shapes.ball(0.025, '#e8262d', [0, 0.31, 0.045], [1, 1, 0.6]);
    shapes.softBox(0.44, 0.07, 0.09, 0.03, gold, [0, 0, 0]);
    for (const side of [-1, 1]) {
      shapes.ball(0.035, '#e8262d', [0, 0, side * 0.045], [1, 1, 0.5]);      // gems
    }
    const blade = [[-0.06, 0], [0.06, 0], [0.07, -0.65], [0.04, -0.82], [0, -0.86],
      [-0.04, -0.82], [-0.07, -0.65]];
    shapes.flat(blade, 0.02, '#26262b', [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.008);
    shapes.box(0.012, 0.7, 0.04, '#55555e', [0, -0.4, 0]);                    // the ridge
  });
}

/** A glass box with a golden frame on a stone foot, with a sword inside. */
function buildSwordCase() {
  const gold = '#e0b02a';
  const stand = partAt('stand', [0, 0, 0], (shapes) => {
    shapes.softBox(1.0, 0.7, 0.7, 0.06, '#8d8590', [0, 0.35, 0]);
    shapes.softBox(1.12, 0.08, 0.82, 0.03, '#a39aa6', [0, 0.72, 0]);
    shapes.softBox(1.06, 0.06, 0.76, 0.02, '#77707b', [0, 0.04, 0]);
    // The frame around the glass: four posts and the edges at the top
    for (const x of [-0.45, 0.45]) {
      for (const z of [-0.3, 0.3]) {
        shapes.box(0.035, 1.36, 0.035, gold, [x, 1.44, z]);
      }
    }
    for (const z of [-0.3, 0.3]) {
      shapes.box(0.935, 0.035, 0.035, gold, [0, 2.12, z]);
    }
    for (const x of [-0.45, 0.45]) {
      shapes.box(0.035, 0.035, 0.635, gold, [x, 2.12, 0]);
    }
  });
  const sword = swordPart();
  sword.position.set(0, 1.68, 0);
  moves(sword, 'wave', 'y', Math.PI, 0, 0.6);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.36, 0.6),
    new THREE.MeshLambertMaterial({ color: '#cfefff', transparent: true, opacity: 0.25,
      depthWrite: false }));
  glass.position.set(0, 1.44, 0);
  glass.renderOrder = 2;
  return figureOf([stand, sword, glass]);
}
