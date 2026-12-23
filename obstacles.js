/*
 * Things one cannot walk through: trees, cacti, stones, rocks and fences. Every obstacle is a
 * standing round column with a middle, a radius and a top. They are sorted into squares of the
 * island, so that only the obstacles near a place have to be checked. Lava rocks of the volcano
 * come and go, they are kept in a short extra list.
 */
'use strict';

const OBSTACLE_CELL = 8;      // meters: the side of a square
const OBSTACLE_CELLS = Math.ceil(GROUND_SIZE / OBSTACLE_CELL);

const obstacles = {
  x: new Float32Array(0), z: new Float32Array(0), radius: new Float32Array(0),
  top: new Float32Array(0), cellStart: new Int32Array(OBSTACLE_CELLS * OBSTACLE_CELLS + 1),
  cellItems: new Int32Array(0), moving: [],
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
  const toCell = (value) => Math.floor((value + GROUND_SIZE / 2) / OBSTACLE_CELL);
  return [toCell(x - radius), toCell(x + radius), toCell(z - radius), toCell(z + radius)];
}

/** Adds obstacles and sorts all of them into the squares anew. list: [{ x, z, radius, top }]. */
function addObstacles(more) {
  const list = [];
  for (let i = 0; i < obstacles.x.length; i += 1) {
    list.push({ x: obstacles.x[i], z: obstacles.z[i], radius: obstacles.radius[i],
      top: obstacles.top[i] });
  }
  for (const obstacle of more) {
    list.push(obstacle);                // no push(...more): Safari allows only 65536 arguments
  }
  const count = list.length;
  obstacles.x = new Float32Array(count);
  obstacles.z = new Float32Array(count);
  obstacles.radius = new Float32Array(count);
  obstacles.top = new Float32Array(count);
  // First count the obstacles of every square, then put their numbers in one long list
  const counts = new Int32Array(OBSTACLE_CELLS * OBSTACLE_CELLS);
  list.forEach(({ x, z, radius, top }, i) => {
    obstacles.x[i] = x;
    obstacles.z[i] = z;
    obstacles.radius[i] = radius;
    obstacles.top[i] = top;
    const [left, right, first, last] = cellsOf(x, z, radius);
    for (let row = first; row <= last; row += 1) {
      for (let column = left; column <= right; column += 1) {
        const cell = obstacleCell(column, row);
        if (cell >= 0) {
          counts[cell] += 1;
        }
      }
    }
  });
  const starts = obstacles.cellStart;
  starts[0] = 0;
  for (let cell = 0; cell < counts.length; cell += 1) {
    starts[cell + 1] = starts[cell] + counts[cell];
  }
  const filled = new Int32Array(counts.length);
  obstacles.cellItems = new Int32Array(starts[counts.length]);
  list.forEach(({ x, z, radius }, i) => {
    const [left, right, first, last] = cellsOf(x, z, radius);
    for (let row = first; row <= last; row += 1) {
      for (let column = left; column <= right; column += 1) {
        const cell = obstacleCell(column, row);
        if (cell >= 0) {
          obstacles.cellItems[starts[cell] + filled[cell]] = i;
          filled[cell] += 1;
        }
      }
    }
  });
}

const bump = { x: 0, z: 0, isHit: false };

/** Pushes a body out of one obstacle. Returns true if it was inside. */
function pushOutOf(body, radius, x, z, size, top) {
  if (body.y > top) {
    return false;                       // above a low stone, after a jump
  }
  const dx = body.x - x;
  const dz = body.z - z;
  const distance = Math.hypot(dx, dz);
  const least = size + radius;
  if (distance >= least) {
    return false;
  }
  // Exactly in the middle: out toward any side
  const outX = distance > 0.0001 ? dx / distance : 1;
  const outZ = distance > 0.0001 ? dz / distance : 0;
  body.x = x + outX * least;
  body.z = z + outZ * least;
  bump.x += outX;
  bump.z += outZ;
  bump.isHit = true;
  return true;
}

/** Pushes a body { x, y, z } of the given radius out of all obstacles near it. Returns bump:
    isHit, and x, z the direction in which it was pushed. */
function pushOutOfObstacles(body, radius) {
  bump.x = 0;
  bump.z = 0;
  bump.isHit = false;
  const [left, right, first, last] = cellsOf(body.x, body.z, radius);
  for (let row = first; row <= last; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const cell = obstacleCell(column, row);
      if (cell < 0) {
        continue;
      }
      for (let k = obstacles.cellStart[cell]; k < obstacles.cellStart[cell + 1]; k += 1) {
        const i = obstacles.cellItems[k];
        pushOutOf(body, radius, obstacles.x[i], obstacles.z[i], obstacles.radius[i],
          obstacles.top[i]);
      }
    }
  }
  for (const stone of obstacles.moving) {
    pushOutOf(body, radius, stone.x, stone.z, stone.radius, stone.top);
  }
  return bump;
}
