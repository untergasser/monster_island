/*
 * Stones and rocks: boulders on the meadows and in the mountains, rock walls on steep slopes and
 * in the sea, pebbles and things on the beach near the player, and glowing crystals in the caves.
 * Their surfaces are bent by noise, so that they look like real stones.
 */
'use strict';

const STONE_MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** Smooth noise in space, from 0 to 1. Hills and valleys of the noise are about one unit apart. */
function spaceNoise(x, y, z, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const smooth = (t) => t * t * (3 - 2 * t);
  const sx = smooth(x - x0);
  const sy = smooth(y - y0);
  const sz = smooth(z - z0);
  let sum = 0;
  // A mix of the random numbers at the eight corners of the unit cube around the point
  for (let dz = 0; dz <= 1; dz += 1) {
    for (let dy = 0; dy <= 1; dy += 1) {
      for (let dx = 0; dx <= 1; dx += 1) {
        const weight = (dx === 1 ? sx : 1 - sx) * (dy === 1 ? sy : 1 - sy)
          * (dz === 1 ? sz : 1 - sz);
        sum += weight * hash(x0 + dx, y0 + dy, seed + Math.imul(z0 + dz, 1013));
      }
    }
  }
  return sum;
}

/** Moves every point of a ball outward or inward by noise. All copies of a corner move alike,
    so that no gaps open. stretch: [x, y, z] after the noise. lowest: flat bottom at this y. */
function bendStone(shape, seed, roughness, stretch, lowest) {
  const points = shape.attributes.position;
  for (let i = 0; i < points.count; i += 1) {
    const x = points.getX(i);
    const y = points.getY(i);
    const z = points.getZ(i);
    const bump = 1 - roughness + roughness * 1.6 * spaceNoise(x * 1.3 + 7, y * 1.3, z * 1.3, seed)
      + roughness * 0.5 * spaceNoise(x * 3.7, y * 3.7, z * 3.7, seed + 1);
    points.setXYZ(i, x * bump * stretch[0], Math.max(lowest, y * bump * stretch[1]),
      z * bump * stretch[2]);
  }
  shape.computeVertexNormals();
  return shape;
}

const STONE_GREY = new THREE.Color('#a29d95');
const STONE_DARK = new THREE.Color('#6e6963');
const MOSS = new THREE.Color('#6f9440');

/** The color of a stone at a point: grey with lighter and darker spots, moss where it is flat on
    top, darker toward the ground. layers: stripes of rock, as in a rock wall. mossy: 0 to 1. */
function stoneColor(x, y, z, normal, seed, layers = 0, mossy = 1) {
  const color = STONE_GREY.clone();
  const spots = spaceNoise(x * 2.5, y * 2.5, z * 2.5, seed + 2);
  color.lerp(STONE_DARK, 0.6 * smoothstep(0.55, 0.2, spots));
  if (layers > 0) {
    const layer = hash(Math.floor(y * layers), 0, seed + 3);
    color.multiplyScalar(0.84 + 0.3 * layer);
  }
  const moss = smoothstep(0.55, 0.85, normal.y) * smoothstep(0.35, 0.6, spots);
  color.lerp(MOSS, moss * mossy);
  return color;
}

/** A boulder of about radius 1 with a flat bottom. detail: 0 to 2, more is rounder. */
function buildBoulder(detail) {
  const shape = bendStone(new THREE.IcosahedronGeometry(1, detail), 3, 0.32, [1, 0.78, 1], -0.3);
  const surface = new Surface();
  surface.addShape(shape, (x, y, z, normal) => stoneColor(x, y, z, normal, 3), SOLID);
  return surface.finish();
}

/** A rock wall of about 2.5 meters wide and 2.5 high: slabs of rock with sharp edges, as they
    break off a mountain, with stripes of rock and moss on the ledges. Near the player the slabs
    have more corners. */
function buildCliff(isNear) {
  // Every slab: [x, y, z, width, height, depth, tilt]. It stands on its lower half.
  const slabs = [
    [0, 0.85, 0, 1.5, 1.8, 1.2, 0.08], [0.6, 2.0, 0.1, 0.9, 0.9, 0.8, -0.12],
    [-0.8, 0.55, 0.25, 0.8, 1.2, 0.9, 0.15], [0.95, 0.45, -0.3, 0.7, 1.0, 0.8, -0.2],
    [-0.25, 1.9, -0.3, 0.8, 0.8, 0.7, 0.2],
  ];
  const corners = isNear ? 2 : 1;
  const surface = new Surface();
  slabs.forEach(([x, y, z, width, height, depth, tilt], number) => {
    const seed = 20 + number * 3;
    const shape = new THREE.BoxGeometry(width, height, depth, corners, corners, corners)
      .toNonIndexed();
    // Move every corner a little by noise: the same corner always moves the same way
    const points = shape.attributes.position;
    const amount = 0.34 * Math.min(width, height, depth);
    for (let i = 0; i < points.count; i += 1) {
      const px = points.getX(i);
      const py = points.getY(i);
      const pz = points.getZ(i);
      points.setXYZ(i,
        px + amount * (spaceNoise(px * 2, py * 2, pz * 2, seed) - 0.5),
        py + amount * (spaceNoise(px * 2, py * 2, pz * 2, seed + 1) - 0.5),
        pz + amount * (spaceNoise(px * 2, py * 2, pz * 2, seed + 2) - 0.5));
    }
    shape.rotateZ(tilt);
    shape.rotateY(number * 1.3);
    shape.translate(x, y, z);
    shape.computeVertexNormals();
    surface.addShape(shape, (px, py, pz, normal) => stoneColor(px, py, pz, normal, seed, 5, 0.6),
      SOLID);
  });
  return surface.finish();
}

/** A large rock that sticks out of a mountain slope, about 2.5 m wide and 3 m high: a few rough
    lumps with layers and little moss. Near the player it has more corners. */
function buildCrag(isNear) {
  const lumps = [
    [0, 1.0, 0, 1.25, 1.6, 1.0], [0.95, 0.55, 0.35, 0.8, 1.05, 0.75],
    [-0.85, 0.5, -0.25, 0.9, 0.95, 0.8], [0.15, 2.05, -0.15, 0.7, 0.95, 0.6],
  ];
  const surface = new Surface();
  lumps.forEach(([x, y, z, wide, tall, deep], number) => {
    const shape = bendStone(new THREE.IcosahedronGeometry(1, isNear ? 2 : 0), 90 + number, 0.5,
      [wide, tall, deep], -tall * 0.55);
    shape.translate(x, y, z);
    surface.addShape(shape, (px, py, pz, normal) => stoneColor(px, py, pz, normal, 90 + number,
      4, 0.25), SOLID);
  });
  return surface.finish();
}

/** A few small stones together, in meters. */
function buildPebbles() {
  const surface = new Surface();
  const stones = [[0, 0, 0.13], [0.22, 0.1, 0.08], [-0.15, 0.16, 0.1], [0.05, -0.2, 0.07]];
  stones.forEach(([x, z, radius], number) => {
    const shape = bendStone(new THREE.IcosahedronGeometry(1, 0), 40 + number, 0.3,
      [radius, radius * 0.7, radius], -radius * 0.2);
    shape.translate(x, 0, z);
    surface.addShape(shape, (px, py, pz, normal) => stoneColor(px * 8, py * 8, pz * 8, normal,
      40 + number), SOLID);
  });
  return surface.finish();
}

/** Loose stones on a mountain slope, in meters: sharp pieces that have broken off the rock. */
function buildScree() {
  const random = createRandom(83);
  const surface = new Surface();
  for (let number = 0; number < 9; number += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 1.3 * Math.sqrt(random());
    const radius = 0.12 + 0.3 * random() * random();
    const shape = bendStone(new THREE.IcosahedronGeometry(1, 0), 50 + number, 0.45,
      [radius * (1 + random() * 0.5), radius * 0.6, radius], -radius * 0.25);
    shape.rotateY(random() * Math.PI);
    shape.translate(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
    surface.addShape(shape, (px, py, pz, normal) => stoneColor(px * 6, py * 6, pz * 6, normal,
      50 + number), SOLID);
  }
  return surface.finish();
}

/** A starfish and two shells, in meters, for the beach. */
function buildBeachFinds() {
  const shapes = new Shapes();
  shapes.flat(starOutline(0.16, 0.06), 0.03, '#ff8a3d', [0, 0.015, 0], [-Math.PI / 2, 0, 0]);
  shapes.add(new THREE.IcosahedronGeometry(0.018, 0), '#ffb37a', [0, 0.035, 0]);
  for (const [x, z, turn, color] of [[0.35, 0.1, 0.4, '#fbe3d0'], [-0.25, 0.3, 2.2, '#f7b8c8']]) {
    // A shell: a fan of ribs, half open like a flat cone
    const shell = new THREE.ConeGeometry(0.09, 0.03, 7, 1, false, 0, Math.PI);
    shapes.add(shell, color, [x, 0.015, z], [0, turn, 0], [1, 1, 1.2]);
  }
  return shapes.finish();
}


// ----- Crystals in the caves -----

function buildCrystal() {
  const shapes = new Shapes();
  shapes.add(new THREE.OctahedronGeometry(0.5, 0), '#ffffff', [0, 0.8, 0], [0, 0, 0],
    [0.6, 1.8, 0.6]);
  shapes.add(new THREE.OctahedronGeometry(0.3, 0), '#ffffff', [0.35, 0.5, 0.1], [0, 0, -0.5],
    [0.6, 1.6, 0.6]);
  shapes.add(new THREE.OctahedronGeometry(0.22, 0), '#ffffff', [-0.3, 0.4, -0.1], [0.3, 0, 0.6],
    [0.6, 1.5, 0.6]);
  return shapes.finish();
}

const CRYSTAL_COLORS = ['#8ff3ff', '#d38cff', '#ff8fd8', '#a5ffb5'].map((c) => new THREE.Color(c));

/** Glowing crystals along the walls: many in the crystal cave, some in the others. */
function findCrystals() {
  const random = createRandom(9);
  const things = [];
  for (const cave of CAVES) {
    const isCrystalCave = cave.name === 'Kristallhöhle';
    for (let i = 0; i < cave.points.length - 1; i += 1) {
      const [ax, az, width] = cave.points[i];
      const [bx, bz] = cave.points[i + 1];
      const length = Math.hypot(bx - ax, bz - az);
      const count = Math.round((isCrystalCave ? 0.45 : 0.08) * length);
      for (let k = 0; k < count; k += 1) {
        const part = random();
        if (cave.lengths[i] + part * length < 6) {
          continue;                     // not right at the entrance
        }
        const side = (random() < 0.5 ? -1 : 1) * width * (0.72 + 0.2 * random());
        const x = lerp(ax, bx, part) - ((bz - az) / length) * side;
        const z = lerp(az, bz, part) + ((bx - ax) / length) * side;
        const size = 0.6 + random() * 0.9;
        things.push({ x, y: lerp(cave.floors[i], cave.floors[i + 1], part), z,
          turn: random() * 6, size: [size, size, size], shade: random() });
      }
    }
  }
  return things;
}
