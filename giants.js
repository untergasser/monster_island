/*
 * Four very tall trees, on whose lowest boughs the Blattmonster sit (leaves.js). One stands near
 * the start, one in the jungle, one in the west and one in the north-east. Only their trunks are in
 * the way. All sizes are in meters.
 */
'use strict';

/** Where they stand, and how each one is turned around. */
const GIANT_TREES = [
  { x: 55, z: 972, turn: 0 }, { x: 800, z: 430, turn: 1.7 }, { x: -300, z: 300, turn: 3.5 },
  { x: 560, z: -250, turn: 5.1 },
];
const GIANT_ROOM = 20;        // so far around a giant tree nothing else grows
const GIANT_TRUNK = 2.5;      // so far from the middle of the trunk one bumps into it ...
const GIANT_TRUNK_TOP = 46;   // ... up to this height

/** The lowest boughs: their direction around the trunk, and how high they leave the trunk and how
    high they end. */
const GIANT_BOUGHS = [
  { angle: 0.3, from: 8.5, to: 11.5 }, { angle: 1.9, from: 9.5, to: 13 },
  { angle: 3.4, from: 8, to: 11 }, { angle: 4.9, from: 10, to: 13 },
];
const BOUGH_BEGIN = 1.5;      // so far from the middle of the trunk a bough begins ...
const BOUGH_END = 11;         // ... and so far out it ends
const BOUGH_SEAT = 7;         // so far out sits a Blattmonster
const BOUGH_FOOT = 2.35;      // there it climbs from the trunk onto the bough

/** The crown: balls of leaves [x, y, z, radius]. */
const GIANT_CROWN = [
  [0, 46, 0, 12], [11, 37, 4, 9], [-10, 36, 7, 9], [-3, 34, -12, 9], [2, 55, 0, 8.5],
  [10, 27, -7, 6.5], [-10, 28, -3, 6.5], [1, 27, 11, 6.5], [11, 45, -7, 7], [-11, 46, -4, 7],
];

/** It sways less than the small trees, for it is measured in meters. */
const GIANT_MATERIAL = makePlantMaterial(LEAF_PICTURE, 0.0015);

/** A point in the middle of a bough, so far out from the middle of the trunk, seen from the foot
    of the tree. */
function boughPoint({ angle, from, to }, out) {
  const along = (out - BOUGH_BEGIN) / (BOUGH_END - BOUGH_BEGIN);
  return [Math.sin(angle) * out, lerp(from, to, along), Math.cos(angle) * out];
}

function boughRadius(out) {
  return lerp(0.6, 0.18, (out - BOUGH_BEGIN) / (BOUGH_END - BOUGH_BEGIN));
}

/** The place on top of a bough of a tree on the island, so far out from the trunk, and the
    direction there, away from the trunk: { x, y, z, heading }. */
function placeOnBough(tree, bough, out) {
  const heading = bough.angle + tree.turn;
  const height = boughPoint(bough, out)[1] + boughRadius(out);
  return { x: tree.x + Math.sin(heading) * out, y: tree.y + height,
    z: tree.z + Math.cos(heading) * out, heading };
}

/** Is this place so near to a giant tree that nothing else may grow there? */
function isUnderGiantTree(x, z) {
  return GIANT_TREES.some((tree) => Math.hypot(x - tree.x, z - tree.z) < GIANT_ROOM);
}

/** How far the camera can be from her head in a direction before the trunk of a giant tree. */
function freeOfTrunks(target, direction, wanted) {
  for (let step = 0.5; step <= wanted; step += 0.5) {
    const x = target.x + direction.x * step;
    const y = target.y + direction.y * step;
    const z = target.z + direction.z * step;
    const isInTrunk = GIANT_TREES.some((tree) => Math.hypot(x - tree.x, z - tree.z)
      < GIANT_TRUNK + 0.3 && y < groundHeight(tree.x, tree.z) + GIANT_TRUNK_TOP);
    if (isInTrunk) {
      return Math.max(0.5, step - 0.6);
    }
  }
  return wanted;
}


// ----- Their shape -----

/** The trunk, with roots near the player. */
function addGiantTrunk(surface, level) {
  const bark = '#8d735a';
  if (level !== NEAR) {
    addTrunk(surface, [[0, -0.5, 0, 2.7], [0, 12, 0, 1.75], [0, 36, 0, 1], [0, 55, 0, 0.1]], 7,
      bark, 6);
    return;
  }
  addTrunk(surface, [[0, -0.6, 0, 2.9], [0, 0.8, 0, 2.45], [0.1, 3, 0.05, 2.15],
    [0, 12, 0.1, 1.75], [-0.1, 25, 0, 1.4], [0.1, 36, -0.1, 1], [0, 48, 0, 0.5], [0, 55, 0, 0.1]],
  16, bark, 9);
  for (let root = 0; root < 7; root += 1) {
    const angle = (root / 7) * Math.PI * 2 + 0.5 * hash(root, 0, 23);
    const at = (out, height, radius) => [Math.sin(angle) * out, height, Math.cos(angle) * out,
      radius];
    addTrunk(surface, [at(1.2, 3.6, 1), at(2.6, 0.9, 0.6), at(4, -0.6, 0.2)], 8, bark, 3);
  }
}

/** The boughs on which the Blattmonster sit, with a few leaves at their ends. */
function addGiantBoughs(surface, level) {
  const sides = level === NEAR ? 9 : 4;
  let outs = [BOUGH_BEGIN, BOUGH_END];
  if (level === NEAR) {
    outs = [BOUGH_BEGIN, 4, BOUGH_SEAT, BOUGH_END];
  }
  for (const [number, bough] of GIANT_BOUGHS.entries()) {
    const path = outs.map((out) => [...boughPoint(bough, out), boughRadius(out)]);
    addTrunk(surface, path, sides, '#8d735a', 3);
    const [x, y, z] = boughPoint(bough, BOUGH_END);
    addTwigs(surface, [[x, y + 0.3, z, 2.2]], level === NEAR ? 70 : 6,
      level === NEAR ? 0.8 : 1.8, '#24561f', '#9ad35a', 29 + number);
  }
}

/** The branches to the balls of the crown, dark balls inside them and leafy twigs around them. */
function addGiantCrown(surface, level) {
  const dark = new THREE.Color('#24561f');
  const light = new THREE.Color('#9ad35a');
  for (const [x, y, z, radius] of GIANT_CROWN) {
    if (Math.hypot(x, z) > 1) {
      addTrunk(surface, [[0, y - 9, 0, 0.8], [x * 0.5, y - 3.5, z * 0.5, 0.5],
        [x * 0.9, y, z * 0.9, 0.2]], level === NEAR ? 7 : 3, '#8d735a', 3);
    }
    surface.addShape(new THREE.IcosahedronGeometry(1, 0), dark.clone().lerp(light, 0.2), SOLID,
      [x, y, z], [0.62 * radius, 0.55 * radius, 0.62 * radius]);
  }
  addTwigs(surface, GIANT_CROWN, level === NEAR ? 2400 : 340, level === NEAR ? 1.25 : 3.1, dark,
    light, 27);
}

/** A giant tree: NEAR in every detail, FAR with a few large twigs. */
function buildGiantTree(level) {
  const surface = new Surface();
  addGiantTrunk(surface, level);
  addGiantBoughs(surface, level);
  addGiantCrown(surface, level);
  return surface.finish();
}
