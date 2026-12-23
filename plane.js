/*
 * The airplane, only to look at the island from above. It stands on the runway beside the start
 * (runway.js). With space (or the jump button) the player gets in behind the pilot, and out again
 * when it stands still. W gives more gas, S less, and on the ground it brakes. A and D tilt it, so
 * that it flies a curve. Space lifts its nose, the shift key lowers it. Its wings carry it only
 * when it is fast enough. Nobody on the island notices it and nobody can hurt her in it. After a
 * crash she gets up where it came down and has lost nothing, and it stands on the runway again.
 * A game controller steers it like the stick of a real airplane, see flyWithGamepad() in
 * gamepad.js.
 * With E (or the strike button) it fires. Its shots hit only the Flugsaurier, which then drop their
 * guinea pig (pterosaur.js). The guinea pigs that follow her come along (guinea.js).
 */
'use strict';

const PLANE_RED = '#e2302c';
const PLANE_GREY = '#8b8d95';
const PLANE_SEAM = '#8e1a1c';
const PLANE_PAINT = { pattern: [0, 0, 0, 0.1], repeats: 3, gloss: 0.7 };
const PLANE_BOARDING = 4.5;       // meters from its middle: so near she can get in
const PLANE_SEAT = [0, 0.78, -0.42];      // from the middle of its wheels to where she sits
const PLANE_LOST = 180;           // seconds: left alone somewhere, it is then on its runway again
const PLANE_THRUST = 8;           // meters per second per second with full gas
const PLANE_DRAG = 0.0045;        // the air holds it back: with full gas it flies 42 m/s
const GAS_CHANGE = 0.7;           // share of the full gas per second while the key is pressed
const LIFT_SPEED = 16;            // meters per second: from this speed on it can fly
const PLANE_CLIMB = 0.45;         // radians: so far its nose goes up
const PLANE_DIVE = 0.5;           // and so far down
const PLANE_BANK = 0.9;           // radians: so far it leans into a curve
const PLANE_TURN = 13;            // how fast it then turns
const PLANE_CEILING = 650;        // meters: higher it does not climb
const PLANE_REACH = 2050;         // meters from the middle of the island: there it turns back
const SOFT_LANDING = 10;          // meters per second: whoever comes down faster crashes
const GRASS_SEEN = 45;            // meters above the ground: from higher up nobody sees the grass
const FIRE_PAUSE = 0.15;          // seconds between two shots
const FIRE_RANGE = 280;           // meters: so far its shots fly
const FIRE_HELP = 0.3;            // radians: a Flugsaurier so near to its way is aimed at
const FIRE_HIT = 3.5;             // meters: a shot that comes so near to a Flugsaurier hits it
const FIRE_HINT = 25;             // meters above the ground: here she is told how to fire


// ----- The airplane -----

/** The middle line of its body and how thick it is there: [height, z, radius]. */
const PLANE_BODY = [[1.62, -3.3, 0.13], [1.52, -2.4, 0.26], [1.42, -1.3, 0.46], [1.36, 0, 0.62],
  [1.33, 1.1, 0.66], [1.31, 1.75, 0.59]];

/** Its body: thick in the middle, thin at the tail, with two hollows to sit in. */
function addPlaneBody(figure, body) {
  const clay = figure.clay({ cell: 0.08, melt: 0.22, shade: 0.4, feel: PLANE_PAINT });
  clay.tube(body, PLANE_BODY.map(([y, z]) => [0, y, z]), PLANE_BODY.map((part) => part[2]),
    PLANE_RED);
  // Where the wings and the fins begin, the body gets a little wider
  for (const side of [-1, 1]) {
    clay.ball(body, [side * 0.5, 1.06, 0.6], [0.42, 0.15, 0.72], PLANE_RED);
    clay.ball(body, [side * 0.16, 1.64, -3.02], [0.2, 0.07, 0.36], PLANE_RED);
  }
  clay.ball(body, [0, 1.8, -3.02], [0.075, 0.24, 0.4], PLANE_RED);
  clay.ball(body, [0, 1.86, -1.05], [0.2, 0.2, 0.75], PLANE_RED);                // behind her head
  clay.hollow([0, 2.02, 1.02], [0.4, 0.42, 0.5], '#3a2024', { melt: 0.05 });
  clay.hollow([0, 1.98, -0.36], [0.4, 0.62, 0.46], '#3a2024', { melt: 0.05 });
  // Fine seams between the metal plates
  const seams = figure.shapes(body, 'metal');
  for (const place of [0.55, 1.35, 2.5, 4.6]) {
    const k = Math.floor(place);
    const [y, z, radius] = PLANE_BODY[k].map((value, i) => lerp(value, PLANE_BODY[k + 1][i],
      place - k));
    seams.add(new THREE.TorusGeometry(radius + 0.001, 0.008, 5, seams.corners(48, 20)),
      PLANE_SEAM, [0, y, z]);
  }
  // Leather around both hollows
  const rims = figure.shapes(body, 'leather');
  for (const [z, y, wide, long] of [[1.02, 1.93, 0.41, 0.51], [-0.36, 1.86, 0.41, 0.47]]) {
    rims.add(new THREE.TorusGeometry(1, 0.1, 8, rims.corners(36, 16)), '#6a3f22', [0, y, z],
      [Math.PI / 2, 0, 0], [wide, long, 0.5]);
  }
}

const FLAP = { from: 0.4, to: 0.88, across: 0.45 };      // which part of a wing is its flap

/** A wing or a fin as a sheet with a round end. from: the middle of its edge at the body, to: the
    middle of its end. long: how long it is at the body, thick: half its thickness there. flap:
    the bone that moves the flap at its back edge, or null if it has none. */
function addWing(figure, body, { from, to, long, thick, flap = null }) {
  const isFlat = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]);
  const halfAt = (u) => Math.max(0.01, (long / 2) * Math.sqrt(Math.max(0, 1 - u ** 3.2))
    * (1 - 0.12 * u));
  const at = (u, v) => [lerp(from[0], to[0], u), lerp(from[1], to[1], u),
    lerp(from[2], to[2], u) - v * halfAt(u)];
  // Thick a little behind its front edge, sharp at the back
  const thickAt = (u, v) => thick * (1 - 0.55 * u) * Math.sqrt(Math.max(0, 1 - v * v))
    * (1 - 0.3 * v) + 0.004;
  const isFlap = (x, y, z) => {
    const u = isFlat ? (x - from[0]) / (to[0] - from[0]) : (y - from[1]) / (to[1] - from[1]);
    const v = (lerp(from[2], to[2], u) - z) / halfAt(clamp(u, 0, 1));
    return u > FLAP.from && u < FLAP.to && v > FLAP.across ? 2 : 0;
  };
  const shapes = flap === null ? figure.shapes(body, PLANE_PAINT)
    : figure.bentShapes([body, flap], isFlap, PLANE_PAINT);
  shapes.sheet(28, 16, PLANE_RED, { at, thick: thickAt });
  // The edge of the flap as a fine line, on both sides of the wing
  const lines = figure.shapes(body, 'metal');
  for (const face of flap === null ? [] : [-1, 1]) {
    const edge = [[FLAP.from, 0.95], [FLAP.from, FLAP.across], [0.65, FLAP.across],
      [FLAP.to, FLAP.across], [FLAP.to, 0.95]];
    for (let k = 0; k < edge.length - 1; k += 1) {
      const points = [0, 0.33, 0.67, 1].map((part) => {
        const [u, v] = [0, 1].map((i) => lerp(edge[k][i], edge[k + 1][i], part));
        const [x, y, z] = at(u, v);
        const up = face * (thickAt(u, v) + 0.001);
        return isFlat ? [x, y + up, z] : [x + up, y, z];
      });
      lines.tube(points, 0.008, PLANE_SEAM, 0.008);
    }
  }
}

/** Both wings, the fins of the tail, and a lamp at the end of each wing: red on the left, green
    on the right, as on every airplane. Their flaps move when she steers. */
function addPlaneWings(figure, body) {
  const elevator = figure.bone('elevator', [0, 1.66, -3.28], body);
  moves(elevator, 'steer', 'x', 0.45, 0, 1, { part: 'elevator' });
  for (const side of [-1, 1]) {
    const aileron = figure.bone('aileron', [side * 2.8, 1.29, 0.3], body);
    moves(aileron, 'steer', 'x', side * 0.4, 0, 1, { part: 'ailerons' });
    addWing(figure, body, { from: [side * 0.35, 1.05, 0.62], to: [side * 4.2, 1.42, 0.5],
      long: 1.55, thick: 0.13, flap: aileron });
    addWing(figure, body, { from: [side * 0.05, 1.64, -3.0], to: [side * 1.5, 1.7, -3.12],
      long: 0.92, thick: 0.06, flap: elevator });
  }
  addWing(figure, body, { from: [0, 1.62, -2.98], to: [0, 2.92, -3.2], long: 1.02, thick: 0.065 });
  addWing(figure, body, { from: [0, 1.6, -2.98], to: [0, 0.98, -3.08], long: 0.7, thick: 0.05 });
  const lamps = figure.shapes(body, 'wet');
  for (const [side, color] of [[1, '#ff4136'], [-1, '#2ecc55']]) {
    lamps.ball(0.06, color, [side * 4.12, 1.44, 0.62], [1, 0.8, 1.4]);
  }
}

/** The grey legs of the drawing, with wheels: two in front and one at the back. */
function addPlaneWheels(figure, body) {
  const legs = figure.shapes(body, 'metal');
  const wheel = (x, y, z, radius, wide) => {
    legs.feel = 'leather';
    legs.add(new THREE.TorusGeometry(radius - wide / 2, wide / 2, legs.corners(12, 6),
      legs.corners(28, 12)), '#26242a', [x, y, z], [0, Math.PI / 2, 0]);
    legs.feel = 'metal';
    legs.cylinder(radius * 0.62, radius * 0.62, wide * 0.7, '#c9ccd4', [x, y, z],
      [0, 0, Math.PI / 2], legs.corners(20, 8));
    legs.ball(radius * 0.2, PLANE_RED, [x, y, z], [(wide / radius) * 2.4, 1, 1]);
  };
  for (const side of [-1, 1]) {
    legs.limb(0.085, [side * 0.42, 1.05, 1.05], [side * 0.98, 0.4, 1.2], PLANE_GREY);
    legs.limb(0.05, [side * 0.4, 1.02, 0.45], [side * 0.96, 0.42, 1.14], PLANE_GREY);
    wheel(side * 1.08, 0.36, 1.2, 0.36, 0.2);
  }
  legs.limb(0.075, [0, 1.35, -2.3], [0, 0.32, -2.62], PLANE_GREY);
  wheel(0, 0.2, -2.66, 0.2, 0.13);
}

/** The black engine at its nose with the propeller. */
function addPropeller(figure, body) {
  const engine = figure.shapes(body, 'metal');
  engine.lathe([[0.585, 0], [0.6, 0.06], [0.6, 0.42], [0.54, 0.58], [0.4, 0.68], [0.12, 0.72],
    [0, 0.72]], '#2f2d34', [0, 1.31, 1.96], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 6; k += 1) {
    // Holes for the air, and pipes for the smoke below them
    const angle = ((k + 0.5) / 6) * Math.PI * 2;
    engine.ball(0.075, '#121114', [Math.sin(angle) * 0.36, 1.31 + Math.cos(angle) * 0.36, 2.6],
      [1, 1, 0.5]);
  }
  for (const side of [-1, 1]) {
    engine.limb(0.055, [side * 0.5, 0.98, 2.1], [side * 0.62, 0.9, 1.62], '#6e7078');
  }
  const propeller = figure.bone('propeller', [0, 1.31, 2.7], body);
  moves(propeller, 'spin', 'z', 1);
  const blades = figure.shapes(propeller, 'metal');
  blades.lathe([[0.17, 0], [0.165, 0.1], [0.12, 0.24], [0.05, 0.33], [0, 0.35]], '#1f1d23',
    [0, 1.31, 2.68], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 3; k += 1) {
    const angle = (k / 3) * Math.PI * 2;
    const [side, up] = [Math.sin(angle), Math.cos(angle)];
    blades.sheet(16, 6, '#2a282e', {
      at: (u, v) => {
        const out = 0.1 + 0.88 * u;
        const wide = 0.11 * v * Math.sin(Math.PI * (0.18 + 0.72 * u)) ** 0.6;
        return [side * out + up * wide, 1.31 + up * out - side * wide,
          2.78 + wide * lerp(0.9, 0.35, u)];
      },
      thick: (u, v) => 0.016 * Math.sqrt(Math.max(0, 1 - v * v)) + 0.003,
      paint: (u, v, color) => {
        color.lerp(new THREE.Color('#ffd23a'), smoothstep(0.86, 0.89, u));
      },
    });
  }
}

/** The pilot of the drawing: a round white head with a big smile, a leather cap and glasses that
    are pushed up. */
function addPilot(figure, body) {
  const head = figure.bone('head', [0, 1.86, 1.0], body);
  moves(head, 'wave', 'z', 0.07, 0, 1.7);
  const face = figure.clay({ cell: 0.045, melt: 0.05, feel: 'skin', shade: 0.35 });
  face.ball(head, [0, 1.72, 0.96], [0.3, 0.24, 0.2], '#7a4a28');                    // his jacket
  face.ball(head, [0, 2.12, 1.0], [0.29, 0.3, 0.28], '#fff8f2');
  face.ball(head, [0, 2.1, 1.28], [0.042, 0.037, 0.042], '#ffe0d6', { melt: 0.03 });
  for (const side of [-1, 1]) {
    face.stain([side * 0.18, 2.05, 1.21], [0.07, 0.05, 0.08], BLUSH, { edge: 0.035 });
  }
  addEyes(figure, head, { middle: [0, 2.18, 1.195], apart: 0.107, size: 0.083, turn: 0.3,
    iris: '#3a78c8', lid: '#fff0e6', open: 0.95 });
  const marks = figure.shapes(head, 'wet');
  addMouth(marks, (x, y) => face.front(x, y, 3), { middle: [0, 2.025], width: 0.23, smile: 0.5,
    open: 0.35, teeth: 0.32 });
  const cap = figure.shapes(head, 'leather');
  cap.lathe([[0.29, 0.05], [0.313, 0.085], [0.306, 0.15], [0.257, 0.235], [0.16, 0.305],
    [0, 0.332]], '#7a4a28', [0, 2.12, 0.98], [-0.2, 0, 0], [1, 1, 0.97]);
  for (const side of [-1, 1]) {
    const place = [side * 0.08, 2.35, 1.185];
    cap.add(new THREE.TorusGeometry(0.064, 0.018, 8, cap.corners(18, 10)), '#d9b04a', place,
      [-0.75, side * 0.15, 0]);
    cap.feel = 'wet';
    cap.ball(0.061, '#a8dcf5', place, [1, 1, 0.35], [-0.75, side * 0.15, 0]);
    cap.feel = 'leather';
    cap.limb(0.048, [side * 0.287, 2.16, 0.97], [side * 0.273, 2.01, 0.99], '#7a4a28');
  }
}

/** Thin metal bars around the glass of the dome and of the small screen. */
function addPlaneFrames(figure, body) {
  const frames = figure.shapes(body, 'metal');
  const dome = (turn, wide) => {
    frames.add(new THREE.TorusGeometry(1, 0.022, 6, frames.corners(28, 12), Math.PI), '#d3d6dc',
      [0, 1.9, 1.02], [0, turn, 0], [wide, 0.74, wide]);
  };
  dome(0, 0.44);
  dome(Math.PI / 2, 0.58);
  const rim = [];
  for (let k = 0; k <= 10; k += 1) {
    const around = (k / 10 - 0.5) * 2.2;
    rim.push([Math.sin(around) * 0.4, 2.16, -0.46 + Math.cos(around) * 0.5]);
  }
  frames.tube(rim, 0.013, '#d3d6dc', 0.013);
}

const PLANE_GLASS = GLASS_MATERIAL.clone();
PLANE_GLASS.opacity = 0.13;

/** The glass: a dome over the pilot and a small screen in front of her. */
function buildPlaneGlass() {
  const glass = new Shapes('wet');
  glass.add(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), WHITE,
    [0, 1.9, 1.02], [0, 0, 0], [0.44, 0.74, 0.58]);
  glass.sheet(12, 4, WHITE, {
    at: (u, v) => {
      const around = (u - 0.5) * 2.2;
      const up = (v + 1) / 2;
      return [Math.sin(around) * 0.4, 1.86 + 0.3 * up, -0.36 + Math.cos(around) * 0.5 - 0.1 * up];
    },
    thick: () => 0.006,
  });
  const mesh = new THREE.Mesh(glass.finish(), PLANE_GLASS);
  mesh.renderOrder = 2;
  return mesh;
}

/** The red airplane of the drawing. Looks to +z, y = 0 is the ground below its wheels. */
function buildPlane(variant, isNear) {
  const figure = new Figure(isNear);
  const body = figure.bone('body', [0, 1.3, 0]);
  addPlaneBody(figure, body);
  addPlaneWings(figure, body);
  addPlaneWheels(figure, body);
  addPropeller(figure, body);
  addPilot(figure, body);
  addPlaneFrames(figure, body);
  const group = figure.finish(2.4);
  group.add(buildPlaneGlass());
  return group;
}


// ----- On the runway -----

/** At the beginning of the runway, ready to start. */
RETURNS.plane = (creature) => {
  Object.assign(creature, { x: RUNWAY.x - RUNWAY.halfWidth + 9, y: RUNWAY.level, z: RUNWAY.z,
    heading: Math.PI / 2, speed: 0, gas: 0, nose: 0, tilt: 0, isRolling: true,
    usedAt: -Infinity, hasHint: false, nextShot: 0, turned: creature.turned ?? 0,
    steering: { elevator: 0, ailerons: 0 } });
};

/** For every update of the airplane. While she flies it, flyPlane() moves it. Left alone far away
    from her, it is on its runway again after a while. */
WAYS.plane = (creature, seconds, time) => {
  if (player.plane === creature) {
    creature.usedAt = time;
    return;
  }
  const isFar = Math.hypot(creature.x - player.x, creature.z - player.z) > 250;
  if (time - creature.usedAt > PLANE_LOST && isFar) {
    RETURNS.plane(creature);
  }
};


// ----- She gets in and out -----

const planeTurn = new THREE.Euler(0, 0, 0, 'YXZ');
const planeSpot = new THREE.Vector3();

/** She sits behind the pilot and moves with the airplane. */
function sitInPlane(plane) {
  planeTurn.set(-plane.nose, plane.heading, plane.tilt);
  planeSpot.set(...PLANE_SEAT).applyEuler(planeTurn);
  Object.assign(player, { x: plane.x + planeSpot.x, y: plane.y + planeSpot.y,
    z: plane.z + planeSpot.z, heading: plane.heading, speed: plane.speed, fallSpeed: 0,
    isOnGround: true, isSwimming: false, cave: null });
}

/** She gets into the airplane if it is near. Returns false if not. */
function boardPlane() {
  const plane = creatures.find((creature) => creature.kind.way === 'plane'
    && Math.hypot(creature.x - player.x, creature.z - player.z) < PLANE_BOARDING);
  if (plane === undefined) {
    return false;
  }
  boardPets();                                      // see guinea.js
  player.plane = plane;
  Object.assign(plane, { hasHint: false, hasFireHint: false });
  sitInPlane(plane);
  tellWhatToPress('W: Gas geben', 'Links nach oben wischen: Gas geben',
    `${gamepad.jumpButton}: schneller (festhalten)`);
  return true;
}

/** She gets out on the left side of the airplane. */
function leavePlane() {
  const { plane } = player;
  player.plane = null;
  const x = plane.x + Math.cos(plane.heading) * 1.9 - Math.sin(plane.heading) * 0.9;
  const z = plane.z - Math.sin(plane.heading) * 1.9 - Math.cos(plane.heading) * 0.9;
  Object.assign(player, { x, z, y: groundHeight(x, z), speed: 0 });
  unboardPets();
}

/** It came down too hard, or against a tree, a rock or the water. That does no harm: she stands or
    swims where it happened and keeps everything she has, and the airplane is on its runway
    again. */
function crashPlane(plane, x, z) {
  const isInWater = waterDepth(x, z) > 0.3;
  addSparks(isInWater ? 'water' : 'claw', x, Math.max(plane.y, waterLevel(x, z)) + 0.8, z, 40, 5);
  player.plane = null;
  Object.assign(player, { x, z, y: Math.max(plane.y, groundHeight(x, z)), speed: 0, fallSpeed: 0,
    isOnGround: false, dizzy: isInWater ? 0 : 1.5, bumped: 0 });
  pushOutOfObstacles(player, BODY_RADIUS);
  unboardPets();
  RETURNS.plane(plane);
  showPlaceName('Das Flugzeug steht wieder auf der Startbahn');
}


// ----- Flying -----

/** How high she flies above the ground, 0 if she does not fly. */
function flightHeight() {
  return player.plane === null ? 0 : player.y - Math.max(0, groundHeight(player.x, player.z));
}

/** For every picture while she sits in the airplane. */
function flyPlane(seconds, command) {
  const { plane } = player;
  const isStanding = plane.isRolling && plane.speed < 0.3 && plane.gas < 0.05;
  if (command.wantsBoard && isStanding) {
    leavePlane();
    return;
  }
  if (isStanding && plane.hasHint) {
    plane.hasHint = false;                            // the next start is explained again
    tellWhatToPress('Leertaste: aussteigen', 'Roter Pfeil: aussteigen',
      `${gamepad.throwButton}: aussteigen`);
  }
  plane.gas = clamp(plane.gas + command.forward * GAS_CHANGE * seconds, 0, 1);
  plane.turned += (5 + 40 * plane.gas) * seconds;             // the propeller
  const { lifts } = command;
  const fade = Math.min(1, seconds * 6);
  plane.steering.elevator = lerp(plane.steering.elevator, lifts, fade);
  plane.steering.ailerons = lerp(plane.steering.ailerons, command.right, fade);
  if (plane.isRolling) {
    rollPlane(plane, seconds, command);
  } else {
    glidePlane(plane, seconds, command, lifts);
  }
  if (player.plane === null) {
    return;                                                   // it crashed
  }
  sitInPlane(plane);
  if (command.isFiring && game.time >= plane.nextShot) {
    plane.nextShot = game.time + FIRE_PAUSE;
    fireFromPlane(plane);
  }
  if (!plane.hasFireHint && flightHeight() > FIRE_HINT) {
    plane.hasFireHint = true;
    tellWhatToPress('E festhalten: auf Flugsaurier feuern', 'Grauen Stern festhalten: feuern',
      `${gamepad.strikeButton}: feuern (festhalten)`);
  }
}

/** How much the ground rises per meter in a direction, seen from the airplane. */
function riseBelow(plane, heading) {
  const x = Math.sin(heading) * 1.6;
  const z = Math.cos(heading) * 1.6;
  return (groundHeight(plane.x + x, plane.z + z) - groundHeight(plane.x - x, plane.z - z)) / 3.2;
}

/** Is a tree or a rock in its way? Then it is pushed out of it. */
function hitsObstacle(plane) {
  const spot = { x: plane.x, y: plane.y + 1, z: plane.z };
  const { isHit } = pushOutOfObstacles(spot, 1.4);
  Object.assign(plane, { x: spot.x, z: spot.z });
  return isHit;
}

/** On its wheels: gas makes it faster, S brakes, without gas it soon stands still. */
function rollPlane(plane, seconds, command) {
  const { x, z, speed } = plane;
  const push = plane.gas * PLANE_THRUST * 0.8 - PLANE_DRAG * speed * speed
    - 9.8 * riseBelow(plane, plane.heading);
  const brake = (command.forward < -0.1 ? 10 : 0) + (plane.gas < 0.05 ? 2.5 : 0.4);
  plane.speed = Math.max(0, speed + push * seconds - brake * seconds);
  plane.heading -= command.right * Math.min(1, speed / 4) * (1.2 / (1 + speed / 14)) * seconds;
  plane.x += Math.sin(plane.heading) * plane.speed * seconds;
  plane.z += Math.cos(plane.heading) * plane.speed * seconds;
  plane.stride += plane.speed * seconds;
  if (hitsObstacle(plane)) {
    if (speed > 7) {
      crashPlane(plane, x, z);
      return;
    }
    plane.speed = 0;
  }
  if (waterDepth(plane.x, plane.z) > 0.3) {
    crashPlane(plane, plane.x, plane.z);
    return;
  }
  const ground = groundHeight(plane.x, plane.z);
  const isFast = plane.speed > LIFT_SPEED;
  if (isFast && !plane.hasHint) {
    plane.hasHint = true;
    tellWhatToPress('Leertaste festhalten: abheben', 'Roten Pfeil festhalten: abheben',
      'Nach hinten drücken: abheben');
  }
  if (isFast && (command.lifts > 0 || ground < plane.y - 0.3)) {
    plane.isRolling = false;                       // it flies, or the ground fell away below it
    return;
  }
  // It stands on the slope with all its wheels
  const share = Math.min(1, seconds * 8);
  plane.y = ground;
  plane.nose = lerp(plane.nose, Math.atan(riseBelow(plane, plane.heading)), share);
  plane.tilt = lerp(plane.tilt, Math.atan(riseBelow(plane, plane.heading + Math.PI / 2)), share);
}

/** Far outside over the sea it turns back to the island: how it must lean for that, or null. */
function leanToIsland(plane) {
  if (fromIslandMiddle(plane.x, plane.z) < PLANE_REACH) {
    return null;
  }
  let turn = Math.atan2(ISLAND_MIDDLE.x - plane.x, ISLAND_MIDDLE.z - plane.z) - plane.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  return clamp(-turn, -1, 1) * PLANE_BANK;
}

/** In the air. lifts: from 1, nose up, to -1, nose down. 0 is straight on. */
function glidePlane(plane, seconds, command, lifts) {
  const { x, z, speed } = plane;
  // Too slow, its wings do not carry it: the nose goes down, until it is faster again
  const carries = smoothstep(LIFT_SPEED * 0.85, LIFT_SPEED * 1.25, speed);
  let nose = lifts > 0 ? PLANE_CLIMB * carries * lifts : PLANE_DIVE * lifts;
  nose -= 0.35 * (1 - carries);
  if (plane.y > PLANE_CEILING) {
    nose = Math.min(nose, -0.05);
  }
  const tilt = leanToIsland(plane) ?? command.right * PLANE_BANK;
  plane.nose = lerp(plane.nose, nose, Math.min(1, seconds * 1.8));
  plane.tilt = lerp(plane.tilt, tilt, Math.min(1, seconds * 2.4));
  plane.heading -= (Math.tan(plane.tilt) * PLANE_TURN * seconds) / Math.max(speed, LIFT_SPEED);
  const push = plane.gas * PLANE_THRUST - PLANE_DRAG * speed * speed - 9.8 * Math.sin(plane.nose);
  plane.speed = Math.max(7, speed + push * seconds);
  const falls = Math.max(0, LIFT_SPEED * 0.85 - plane.speed);
  const along = plane.speed * Math.cos(plane.nose) * seconds;
  plane.x += Math.sin(plane.heading) * along;
  plane.z += Math.cos(plane.heading) * along;
  plane.y += (plane.speed * Math.sin(plane.nose) - falls) * seconds;
  if (hitsObstacle(plane)) {
    crashPlane(plane, x, z);
    return;
  }
  const ground = groundHeight(plane.x, plane.z);
  if (plane.y > Math.max(ground, waterLevel(plane.x, plane.z))) {
    return;
  }
  touchDown(plane, falls, { x, z });
}

/** It reaches the ground: on flat ground, not too fast and not leaning, it rolls on. */
function touchDown(plane, falls, before) {
  const rises = riseBelow(plane, plane.heading);
  const hardness = falls + plane.speed * (rises - Math.sin(plane.nose));
  const isFlat = steepness(plane.x, plane.z) < 0.12 && waterDepth(plane.x, plane.z) < 0.3;
  if (!isFlat || hardness > SOFT_LANDING || Math.abs(plane.tilt) > 0.7) {
    crashPlane(plane, before.x, before.z);
    return;
  }
  plane.isRolling = true;
  plane.hasHint = true;
  plane.y = groundHeight(plane.x, plane.z);
  addSparks('claw', plane.x, plane.y + 0.1, plane.z, 6, 1);
}


// ----- Firing at the Flugsaurier -----

const fireWay = new THREE.Vector3();
const toHunter = new THREE.Vector3();

/** Turns fireWay from the way of the nose toward the Flugsaurier nearest to this way, if there is
    one, and a little ahead of it, because it flies on until the shot is there. */
function helpToAim(plane) {
  let best = null;
  let bestAngle = FIRE_HELP;
  for (const creature of creatures) {
    if (creature.kind.way !== 'pterosaur' || creature.fallen !== null || creature.isHidden) {
      continue;
    }
    toHunter.set(creature.x - plane.x, creature.y - plane.y - 1.3, creature.z - plane.z);
    const distance = toHunter.length();
    if (distance < FIRE_RANGE && toHunter.angleTo(fireWay) < bestAngle) {
      const flight = distance / (SHOT_KINDS.plane.speed + plane.speed);
      const [speedX, speedY, speedZ] = creature.velocity ?? [0, 0, 0];
      bestAngle = toHunter.angleTo(fireWay);
      best = [toHunter.x + speedX * flight, toHunter.y + speedY * flight,
        toHunter.z + speedZ * flight];
    }
  }
  if (best !== null) {
    fireWay.set(...best).normalize();
  }
}

/** From both wings in turn a glowing shot flies straight ahead. */
function fireFromPlane(plane) {
  const { shotList } = shots.userData;
  if (shotList.length >= MAX_SHOTS) {
    return;
  }
  fireWay.set(Math.sin(plane.heading) * Math.cos(plane.nose), Math.sin(plane.nose),
    Math.cos(plane.heading) * Math.cos(plane.nose));
  helpToAim(plane);
  plane.firesLeft = !plane.firesLeft;
  planeSpot.set(plane.firesLeft ? 1.6 : -1.6, 1.3, 1.6).applyEuler(planeTurn);
  const speed = SHOT_KINDS.plane.speed + plane.speed;
  shotList.push({ type: 'plane', x: plane.x + planeSpot.x, y: plane.y + planeSpot.y,
    z: plane.z + planeSpot.z, speedX: fireWay.x * speed, speedY: fireWay.y * speed,
    speedZ: fireWay.z * speed, age: 0, thrower: plane, volley: {} });
}

/** Does a shot of the airplane end now, on its way from fromX, fromY, fromZ? It hits only
    Flugsaurier, all others do not even notice it. */
function planeShotEnds(shot, time, fromX, fromY, fromZ) {
  for (const creature of creatures) {
    const isHunter = creature.kind.way === 'pterosaur' && creature.fallen === null
      && creature.isHidden !== true;
    if (isHunter && nearestOnWay(shot, fromX, fromY, fromZ, creature.x, creature.y, creature.z)
        < FIRE_HIT) {
      addSparks('plane', creature.x, creature.y, creature.z, 24, 6);
      driveOff(creature, time);                               // see pterosaur.js
      return true;
    }
  }
  const surface = Math.max(groundHeight(shot.x, shot.z), waterLevel(shot.x, shot.z));
  if (shot.y < surface) {
    addSparks('plane', shot.x, surface + 0.1, shot.z, 4, 2);
    return true;
  }
  return shot.age * SHOT_KINDS.plane.speed > FIRE_RANGE;
}
