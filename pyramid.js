/*
 * The pyramid in the desert. Its ground and the tomb inside are made in island.js and world.js like
 * the other caves. Here are the things one sees: steps of hewn stones with a golden top, a gate
 * with two obelisks, torches, and in the tomb the coffin of the Mumie (mummy.js) with its gold.
 */
'use strict';

const TOMB = CAVES.find((cave) => cave.isTomb);
const STEP_HIGH = 0.6;            // meters: the height of the stone steps
const BLOCK_ROWS = 8;             // rows of stones in their picture ...
const BLOCK_PICTURE = 25.6;       // ... which is so many meters wide
const GOLD_FROM = 50;             // meters above the ground: from here on the steps are of gold
const GATE = { front: 49.4, back: 40.6, half: 8.4, height: 8.8 };   // from the middle, in meters

/** Where the torches burn: [to the side, from the middle toward the door, above the floor]. */
const TORCHES = [[-2.6, 38, 2.5], [2.6, 38, 2.5], [-2.6, 27, 2.5], [2.6, 27, 2.5], [-6.6, 7, 2.8],
  [6.6, 7, 2.8], [-9, -2, 2.9], [9, -2, 2.9], [-6.8, -11, 2.9], [6.8, -11, 2.9],
  [-4.6, 50, 3], [4.6, 50, 3]].map(([side, ahead, up]) => ({ x: PYRAMID.x + side,
  y: PYRAMID.level - 0.03 * clamp(44 - ahead, 0, 60) + up, z: PYRAMID.z + ahead }));


// ----- Stones -----

/** A picture of rows of sandstone blocks, each with its own color, and dark joints between them. */
function paintBlocks() {
  const [wide, high] = [512, 256];
  const pixels = new Uint8Array(wide * high * 4);
  const rowHigh = high / BLOCK_ROWS;
  const sandstone = new THREE.Color('#e2bd7c');
  const color = new THREE.Color();
  for (let row = 0; row < BLOCK_ROWS; row += 1) {
    // Block after block, each about as wide as high
    let from = 0;
    while (from < wide) {
      const long = 26 + Math.floor(16 * hash(row, from, 72));
      const to = wide - from - long < 20 ? wide : from + long;
      const shade = 0.8 + 0.24 * hash(row, from, 73);
      for (let y = 0; y < rowHigh; y += 1) {
        for (let x = from; x < to; x += 1) {
          const toJoint = Math.min(x - from, to - x, y, rowHigh - y);
          const joint = smoothstep(0.3, 2.6, toJoint + 1.2 * hash(x, y, 75));
          const stain = 0.16 * (valueNoise(x * 0.12, (row * rowHigh + y) * 0.12, 74) - 0.5);
          color.copy(sandstone).multiplyScalar((shade + stain) * lerp(0.42, 1, joint));
          color.convertLinearToSRGB();
          pixels.set([color.r * 255, color.g * 255, color.b * 255, 255],
            ((row * rowHigh + y) * wide + x) * 4);
        }
      }
      from = to;
    }
  }
  const picture = new THREE.DataTexture(pixels, wide, high);
  Object.assign(picture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true, anisotropy: 4, colorSpace: THREE.SRGBColorSpace, needsUpdate: true });
  return picture;
}

/** Collects flat walls of stone. */
class StoneWalls {
  constructor() {
    this.places = [];
    this.spots = [];              // where each point is in the picture of the blocks
    this.colors = [];
    this.corners = [];
  }

  /** A wall with four corners [x, y, z], seen from the side from which they go around to the left.
      row: in which row of blocks it begins, high: how many rows it has. */
  add([a, b, c, d], row, high, color = '#ffffff') {
    const first = this.places.length / 3;
    const tint = new THREE.Color(color);
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / BLOCK_PICTURE;
    const from = (row * 0.37) % 1;
    for (const [place, u, v] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]]) {
      this.places.push(...place);
      this.spots.push(from + u * long, (row + v * high) / BLOCK_ROWS);
      this.colors.push(tint.r, tint.g, tint.b);
    }
    this.corners.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  finish() {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(this.places, 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(this.spots, 2));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    shape.setIndex(this.corners);
    shape.computeVertexNormals();
    return shape;
  }
}

/** The four sides of the pyramid, step by step, on top of the slope of its ground. In front the
    steps leave the door free. */
function addSteps(walls) {
  const { half, height } = PYRAMID;
  const count = Math.floor(height / STEP_HIGH);
  const outAt = (step) => Math.max(0, half * (1 - ((step - 0.05) * STEP_HIGH) / height));
  for (let step = 0; step < count; step += 1) {
    const [out, next] = [outAt(step), outAt(step + 1)];
    const [low, high] = [step * STEP_HIGH - (step === 0 ? 1 : 0), (step + 1) * STEP_HIGH];
    const isGold = low >= GOLD_FROM;
    const colors = isGold ? ['#ffd23c', '#ffe88a'] : ['#ffffff', '#fff3da'];
    for (let side = 0; side < 4; side += 1) {
      const [cos, sin] = [Math.round(Math.cos(side * Math.PI / 2)),
        Math.round(Math.sin(side * Math.PI / 2))];
      const place = (across, y, ahead) => [cos * across + sin * ahead, y,
        cos * ahead - sin * across];
      const hasDoor = side === 0 && out > GATE.back;
      const parts = hasDoor ? [[-1, -0.0001], [0.0001, 1]] : [[-1, 1]];
      for (const [from, to] of parts) {
        const left = hasDoor && from > 0 ? GATE.half - 0.6 : from * out;
        const right = hasDoor && to < 0 ? -GATE.half + 0.6 : to * out;
        const inner = (value) => (Math.abs(value) === out ? Math.sign(value) * next : value);
        walls.add([place(left, low, out), place(right, low, out), place(right, high, out),
          place(left, high, out)], step % BLOCK_ROWS, 1, colors[0]);
        walls.add([place(left, high, out), place(right, high, out),
          place(inner(right), high, next), place(inner(left), high, next)], step % BLOCK_ROWS, 0.8,
        colors[1]);
      }
    }
  }
}

/** On the steps of the pyramid she stands a little higher than its ground. */
function stepsBelow(x, z) {
  const out = Math.max(Math.abs(x - PYRAMID.x), Math.abs(z - PYRAMID.z));
  const isInFront = z > PYRAMID.z && Math.abs(x - PYRAMID.x) < GATE.half;
  if (out > PYRAMID.half || (isInFront && out > GATE.back)) {
    return -Infinity;
  }
  return PYRAMID.level + PYRAMID.height * (1 - out / PYRAMID.half) + STEP_HIGH / 2;
}

/** A block that gets narrower toward its top: its middle, its half sizes below and above. sides:
    which ones it has: 0 in front, 1 to the right, 2 behind, 3 to the left. */
function addTower(walls, [x, z], low, high, below, above, color, sides = [0, 1, 2, 3]) {
  const rows = Math.max(1, Math.round((high - low) / 1.1));
  const ring = ([wide, deep], y) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) =>
    [x + a * wide, y, z + b * deep]);
  const [bottom, top] = [ring(below, low), ring(above, high)];
  for (const side of sides) {
    const next = (side + 1) % 4;
    walls.add([bottom[side], bottom[next], top[next], top[side]], side, rows, color);
  }
  walls.add([top[0], top[1], top[2], top[3]], 1, 1, color);
}

/** The front of the gate: a wall with an arch, through which one walks into the tomb. */
function buildGateFront() {
  const { front, half, height } = GATE;
  const [wide, tall] = [TOMB.points[0][2] * 0.95, TOMB.points[0][3] * 0.95];
  const wall = new THREE.Shape();
  wall.moveTo(-half - 0.6, -1);
  wall.lineTo(half + 0.6, -1);
  wall.lineTo(half, height);
  wall.lineTo(-half, height);
  wall.closePath();
  const door = new THREE.Path();
  door.moveTo(wide, -0.6);
  door.lineTo(wide, 0);
  door.absellipse(0, 0, wide, tall, 0, Math.PI, false);
  door.lineTo(-wide, -0.6);
  door.closePath();
  wall.holes.push(door);
  const shape = new THREE.ExtrudeGeometry(wall, { depth: 1.5, bevelEnabled: false,
    curveSegments: 20 });
  shape.translate(0, 0, front - 1.5);
  const { uv } = shape.attributes;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) / BLOCK_PICTURE, uv.getY(i) / (1.1 * BLOCK_ROWS));
  }
  return shape;
}

/** The gold and blue things at the gate: a sun with two wings above the door. */
function buildGateSun() {
  const shapes = new Shapes('smooth');
  const front = GATE.front + 0.06;
  shapes.ball(0.75, '#ffcf33', [0, 6.75, front], [1, 1, 0.3]);
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row += 1) {
      const long = 4.6 - row * 1.05;
      shapes.ball(1, ['#2f6fd0', '#e8b93a', '#c8402f'][row],
        [side * (0.6 + long * 0.5), 6.95 - row * 0.38, front], [long * 0.5, 0.21, 0.1]);
    }
  }
  return shapes.finish();
}

/** The holders of the torches, all in one shape, and the flames, one copy for each. */
function buildTorches() {
  const holders = new Shapes('wood');
  for (const { x, y, z } of TORCHES) {
    holders.limb(0.07, [x, y - 0.75, z], [x, y - 0.12, z], '#5b3a1e');
    holders.cylinder(0.17, 0.1, 0.24, '#3a3430', [x, y - 0.12, z], [0, 0, 0], 10);
  }
  const flames = new THREE.InstancedMesh(buildFlameShape(), GLOW_MATERIAL, TORCHES.length);
  flames.name = 'torches';
  return { holders: new THREE.Mesh(holders.finish(), FIGURE_MATERIAL), flames };
}

let torchFlames = null;

/** For every picture: the flames of the torches flicker. */
function moveTorches(time) {
  const isNear = Math.hypot(player.x - PYRAMID.x, player.z - PYRAMID.z) < 260;
  torchFlames.visible = isNear;
  if (!isNear) {
    return;
  }
  TORCHES.forEach(({ x, y, z }, i) => {
    const flicker = 1 + 0.16 * Math.sin(time * 11 + i * 2.3) + 0.1 * Math.sin(time * 23 + i);
    placeTurn.setFromAxisAngle(UP_AXIS, time * 2 + i);
    placeSpot.set(x, y + 0.12, z);
    placeSize.set(0.15, 0.17 * flicker, 0.15);
    torchFlames.setMatrixAt(i, placeMatrix.compose(placeSpot, placeTurn, placeSize));
  });
  torchFlames.instanceMatrix.needsUpdate = true;
}

/** The pyramid with its gate. Who walks against the gate or an obelisk is stopped by columns. */
function buildPyramid() {
  const { x, z, level } = PYRAMID;
  const { front, back, half, height } = GATE;
  const walls = new StoneWalls();
  addSteps(walls);
  // The sides and the roof of the gate, and a ledge above its front
  const middle = [0, (front + back) / 2 - 1];
  addTower(walls, middle, -1, height - 0.4, [half + 0.5, (front - back) / 2],
    [half - 0.1, (front - back) / 2], '#fff6e4', [1, 3]);
  addTower(walls, [0, front - 0.9], height, height + 0.9, [half + 0.3, 1.2], [half + 0.8, 1.7],
    '#ffeccb');
  const solid = [];
  for (const side of [-1, 1]) {
    // An obelisk with a golden tip
    const [obeliskX, obeliskZ] = [side * 11.5, front + 5];
    addTower(walls, [obeliskX, obeliskZ], -1, 0.7, [1.15, 1.15], [1.05, 1.05]);
    addTower(walls, [obeliskX, obeliskZ], 0.7, 9.4, [0.72, 0.72], [0.45, 0.45], '#ffe2b0');
    addTower(walls, [obeliskX, obeliskZ], 9.4, 10.4, [0.45, 0.45], [0.02, 0.02], '#ffd23c');
    solid.push({ x: x + obeliskX, z: z + obeliskZ, radius: 1.15, bottom: level - 1,
      top: level + 10 });
    for (let wide = TOMB.points[0][2] + 1.05; wide < half + 0.4; wide += 1.35) {
      for (const ahead of [front - 0.75, front - 2.5]) {
        solid.push({ x: x + side * wide, z: z + ahead, radius: 0.85, bottom: level - 1,
          top: level + height });
      }
    }
  }
  addObstacles(solid);
  const material = new THREE.MeshLambertMaterial({ map: paintBlocks(), vertexColors: true });
  const gateMaterial = new THREE.MeshLambertMaterial({ map: material.map });
  const { holders, flames } = buildTorches();
  torchFlames = flames;
  const stones = new THREE.Group();
  stones.position.set(x, level, z);
  stones.add(new THREE.Mesh(walls.finish(), material), new THREE.Mesh(buildGateFront(),
    gateMaterial), new THREE.Mesh(buildGateSun(), FIGURE_MATERIAL));
  const group = new THREE.Group();
  group.name = 'pyramid';
  group.add(stones, holders, flames);
  return group;
}
