/*
 * Things one cannot walk through: trees, cacti, crystals, stones and rocks. Most of them are a
 * standing round column with a middle, a radius, a bottom and a top. Stones and rocks have all
 * kinds of shapes: they are as solid as one sees them, and one can stand on them after a jump. All
 * are sorted into squares of the island, so that only the obstacles near a place have to be
 * checked. Lava rocks of the volcano come and go, they are kept in a short extra list.
 */
'use strict';

const OBSTACLE_CELL = 8;      // meters: the side of a square
const OBSTACLE_CELLS = Math.ceil(GROUND_SIZE / OBSTACLE_CELL);
const STONE_SIDES = 28;       // in so many directions it is known how far a stone reaches
const STEP_UP = 0.35;         // meters: one simply steps onto lower stones
const HEAD_HEIGHT = 1.7;      // what hangs higher above the ground is in nobody's way

/** The obstacles, one number for each in every list. stones: the shape of a stone, see
    learnStone(), or null for a column. */
const obstacles = {
  x: new Float32Array(0), z: new Float32Array(0), radius: new Float32Array(0),
  bottom: new Float32Array(0), top: new Float32Array(0), stones: [],
  cellStart: new Int32Array(OBSTACLE_CELLS * OBSTACLE_CELLS + 1), cellItems: new Int32Array(0),
  moving: [],
};

/** Number of the square at x, z, or -1 outside of the ground. */
function obstacleCell(column, row) {
  if (column < 0 || row < 0 || column >= OBSTACLE_CELLS || row >= OBSTACLE_CELLS) {
    return -1;
  }
  return row * OBSTACLE_CELLS + column;
}

/** The squares that an obstacle touches: [first column, last column, first row, last row]. */
function cellsOf(x, z, radius) {
  const toCell = (value) => Math.floor(value / OBSTACLE_CELL);
  const alongX = x - GROUND_WEST;
  const alongZ = z - GROUND_NORTH;
  return [toCell(alongX - radius), toCell(alongX + radius), toCell(alongZ - radius),
    toCell(alongZ + radius)];
}

/** Calls job(cell) for every square that a circle touches. */
function forCells(x, z, radius, job) {
  const [left, right, first, last] = cellsOf(x, z, radius);
  for (let row = first; row <= last; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const cell = obstacleCell(column, row);
      if (cell >= 0) {
        job(cell);
      }
    }
  }
}

/** Adds obstacles and sorts all of them into the squares anew. list: [{ x, z, radius, bottom, top,
    stone }], stone: { thing, shape, floor } for a stone of nature.js, floor only in a cave. */
function addObstacles(more) {
  const list = [];
  for (let i = 0; i < obstacles.x.length; i += 1) {
    list.push({ x: obstacles.x[i], z: obstacles.z[i], radius: obstacles.radius[i],
      bottom: obstacles.bottom[i], top: obstacles.top[i], stone: obstacles.stones[i] });
  }
  for (const obstacle of more) {
    list.push(obstacle);                // no push(...more): Safari allows only 65536 arguments
  }
  for (const name of ['x', 'z', 'radius', 'bottom', 'top']) {
    obstacles[name] = Float32Array.from(list, (obstacle) => obstacle[name]);
  }
  obstacles.stones = list.map((obstacle) => obstacle.stone ?? null);
  // First count the obstacles of every square, then put their numbers in one long list
  const counts = new Int32Array(OBSTACLE_CELLS * OBSTACLE_CELLS);
  for (const { x, z, radius } of list) {
    forCells(x, z, radius, (cell) => { counts[cell] += 1; });
  }
  const starts = obstacles.cellStart;
  starts[0] = 0;
  for (let cell = 0; cell < counts.length; cell += 1) {
    starts[cell + 1] = starts[cell] + counts[cell];
  }
  const filled = new Int32Array(counts.length);
  obstacles.cellItems = new Int32Array(starts[counts.length]);
  list.forEach(({ x, z, radius }, i) => {
    forCells(x, z, radius, (cell) => {
      obstacles.cellItems[starts[cell] + filled[cell]] = i;
      filled[cell] += 1;
    });
  });
}


// ----- The shape of stones -----

/** Where all points of a stone are on the island, and its outline. This is computed when somebody
    comes near it for the first time. */
function learnStone(stone) {
  const { thing, shape } = stone;
  const { position } = shape.attributes;
  const matrix = matrixOf(thing).elements;                     // see nature.js
  const places = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    for (let axis = 0; axis < 3; axis += 1) {
      places[i * 3 + axis] = matrix[axis] * x + matrix[4 + axis] * y + matrix[8 + axis] * z
        + matrix[12 + axis];
    }
  }
  stone.places = places;
  stone.corners = shape.index.array;
  stone.lowest = Infinity;
  stone.reach = 0;                      // how far its farthest point is from its middle
  for (const corner of stone.corners) {
    stone.lowest = Math.min(stone.lowest, places[corner * 3 + 1]);
    stone.reach = Math.max(stone.reach, Math.hypot(places[corner * 3] - thing.x,
      places[corner * 3 + 2] - thing.z));
  }
  stone.outline = outlineOf(stone);
}

/** How far a stone reaches from its middle in STONE_SIDES directions, only between the knees and
    the head of somebody who stands beside it. 0 where nothing of it is so high. */
function outlineOf({ places, corners, thing, floor }) {
  const outline = new Float32Array(STONE_SIDES);
  const addPoint = (x, y, z) => {
    const ground = floor ?? Math.max(groundHeight(x, z), waterLevel(x, z) - 1);
    if (y < ground + STEP_UP || y > ground + HEAD_HEIGHT) {
      return;
    }
    const dx = x - thing.x;
    const dz = z - thing.z;
    const side = Math.floor((Math.atan2(dx, dz) / (Math.PI * 2) + 1) * STONE_SIDES) % STONE_SIDES;
    outline[side] = Math.max(outline[side], Math.hypot(dx, dz));
  };
  // Points along the edges of all its triangles, close together
  for (let k = 0; k < corners.length; k += 3) {
    for (let edge = 0; edge < 3; edge += 1) {
      const a = corners[k + edge] * 3;
      const b = corners[k + ((edge + 1) % 3)] * 3;
      const [ax, ay, az] = [places[a], places[a + 1], places[a + 2]];
      const [bx, by, bz] = [places[b], places[b + 1], places[b + 2]];
      const pieces = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 0.3);
      for (let piece = 0; piece < pieces; piece += 1) {
        const part = piece / pieces;
        addPoint(lerp(ax, bx, part), lerp(ay, by, part), lerp(az, bz, part));
      }
    }
  }
  return outline;
}

/** Calls job(y, isTop) for every triangle of a stone that lies above or below x, z: y is its height
    there, isTop tells whether it looks up. */
function forSurfaces({ places, corners }, x, z, job) {
  for (let k = 0; k < corners.length; k += 3) {
    const a = corners[k] * 3;
    const b = corners[k + 1] * 3;
    const c = corners[k + 2] * 3;
    const dx = x - places[a];
    const dz = z - places[a + 2];
    const ux = places[b] - places[a];
    const uz = places[b + 2] - places[a + 2];
    const vx = places[c] - places[a];
    const vz = places[c + 2] - places[a + 2];
    const area = ux * vz - uz * vx;             // negative if the triangle looks up
    if (Math.abs(area) < 0.00001) {
      continue;
    }
    // How far from a toward b and toward c, seen from above
    const toB = (dx * vz - dz * vx) / area;
    const toC = (ux * dz - uz * dx) / area;
    if (toB >= 0 && toC >= 0 && toB + toC <= 1) {
      job(places[a + 1] + toB * (places[b + 1] - places[a + 1])
        + toC * (places[c + 1] - places[a + 1]), area < 0);
    }
  }
}

/** The highest place of a stone at x, z that is not above highest. -Infinity if there is none. */
function topOfStone(stone, x, z, highest) {
  let top = -Infinity;
  forSurfaces(stone, x, z, (y, isTop) => {
    if (isTop && y <= highest) {
      top = Math.max(top, y);
    }
  });
  return top;
}

/** Calls job(stone) for every stone that somebody at x, y, z could touch. */
function forStonesNear(x, y, z, job) {
  forCells(x, z, 0, (cell) => {
    for (let k = obstacles.cellStart[cell]; k < obstacles.cellStart[cell + 1]; k += 1) {
      const i = obstacles.cellItems[k];
      const stone = obstacles.stones[i];
      const distance = Math.hypot(x - obstacles.x[i], z - obstacles.z[i]);
      const isBeside = y + HEAD_HEIGHT > obstacles.bottom[i] && y < obstacles.top[i] + 3;
      if (stone === null || distance > obstacles.radius[i] || !isBeside) {
        continue;
      }
      if (stone.places === undefined) {
        learnStone(stone);
      }
      if (distance < stone.reach + 0.3) {
        job(stone);
      }
    }
  });
}

/** The height of the stone on which somebody at x, y, z can stand, or -Infinity. */
function stoneBelow(x, y, z) {
  let top = -Infinity;
  forStonesNear(x, y, z, (stone) => {
    top = Math.max(top, topOfStone(stone, x, z, y + STEP_UP));
  });
  return top;
}

/** Somebody at x, y, z is looked at in these places, [to the side, ahead], and at these heights:
    the knees, the chest and the head. */
const BODY_SPOTS = [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]];
const BODY_HEIGHTS = [0.5, 1, 1.5];

/** Is a point inside of a stone? Then straight above it one comes out of the stone once more than
    one goes into it. Below the stone it is the same, because a stone has no underside. */
function isPointInStone(stone, x, y, z) {
  if (y < stone.lowest) {
    return false;
  }
  let comesOut = 0;
  forSurfaces(stone, x, z, (height, isTop) => {
    if (height > y) {
      comesOut += isTop ? 1 : -1;
    }
  });
  return comesOut > 0;
}

/** Is some part of somebody who stands at x, y, z inside of a stone? */
function isInStone(x, y, z) {
  let isInside = false;
  forStonesNear(x, y, z, (stone) => {
    for (const [side, ahead] of BODY_SPOTS) {
      for (const height of BODY_HEIGHTS) {
        isInside ||= isPointInStone(stone, x + side, y + height, z + ahead);
      }
    }
  });
  return isInside;
}


// ----- Pushing somebody out of them -----

const bump = { x: 0, z: 0, isHit: false };

/** Moves a body so many meters away in a direction, and remembers it in bump. */
function pushBody(body, outX, outZ, meters) {
  body.x += outX * meters;
  body.z += outZ * meters;
  bump.x += outX;
  bump.z += outZ;
  bump.isHit = true;
}

/** Pushes a body out of a round column. */
function pushOutOfColumn(body, radius, { x, z, size }) {
  const dx = body.x - x;
  const dz = body.z - z;
  const distance = Math.hypot(dx, dz);
  const missing = size + radius - distance;
  if (missing <= 0) {
    return;
  }
  if (distance > 0.0001) {
    pushBody(body, dx / distance, dz / distance, missing);
  } else {
    pushBody(body, 1, 0, missing);      // exactly in the middle: out toward any side
  }
}

/** Pushes a body out of a stone, straight away from its surface. */
function pushOutOfStone(body, radius, x, z, stone) {
  if (stone.places === undefined) {
    learnStone(stone);
  }
  const { outline } = stone;
  const dx = body.x - x;
  const dz = body.z - z;
  const distance = Math.max(0.001, Math.hypot(dx, dz));
  const outX = dx / distance;
  const outZ = dz / distance;
  // How far the stone reaches in this direction: between the two nearest known directions
  const place = (Math.atan2(dx, dz) / (Math.PI * 2) + 1) * STONE_SIDES - 0.5;
  const k = Math.floor(place);
  const before = outline[k % STONE_SIDES];
  const after = outline[(k + 1) % STONE_SIDES];
  const reach = lerp(before, after, place - k);
  const missing = reach + radius - distance;
  if (reach === 0 || missing <= 0) {
    return;
  }
  // Who stands on top of it or jumps over it is free
  const inward = Math.min(radius, distance);
  const top = topOfStone(stone, body.x - outX * inward, body.z - outZ * inward, Infinity);
  if (body.y > top - STEP_UP && top > -Infinity) {
    return;
  }
  // Its surface is not at right angles to the way from its middle
  const slope = clamp(((after - before) * STONE_SIDES) / (Math.PI * 2) / Math.max(reach, 0.1), -1,
    1);
  const long = Math.hypot(1, slope);
  pushBody(body, (outX - slope * outZ) / long, (outZ + slope * outX) / long, missing / long);
}

/** Pushes a body { x, y, z } of the given radius out of all obstacles near it. Returns bump:
    isHit, and x, z the direction in which it was pushed. */
function pushOutOfObstacles(body, radius) {
  bump.x = 0;
  bump.z = 0;
  bump.isHit = false;
  forCells(body.x, body.z, radius, (cell) => {
    for (let k = obstacles.cellStart[cell]; k < obstacles.cellStart[cell + 1]; k += 1) {
      const i = obstacles.cellItems[k];
      if (body.y > obstacles.top[i] || body.y + HEAD_HEIGHT < obstacles.bottom[i]) {
        continue;                       // above a low stone, or in a cave below it
      }
      const x = obstacles.x[i];
      const z = obstacles.z[i];
      if (obstacles.stones[i] === null) {
        pushOutOfColumn(body, radius, { x, z, size: obstacles.radius[i] });
      } else if (Math.hypot(body.x - x, body.z - z) < obstacles.radius[i] + radius) {
        pushOutOfStone(body, radius, x, z, obstacles.stones[i]);
      }
    }
  });
  for (const lump of obstacles.moving) {
    if (body.y <= lump.top) {
      pushOutOfColumn(body, radius, { x: lump.x, z: lump.z, size: lump.radius });
    }
  }
  return bump;
}
