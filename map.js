/*
 * The map of the island at the top right. A tap on it or the key M makes it large.
 */
'use strict';

const MAP_PIXELS = 512;
const mapState = { base: null, isLarge: false };

const MAP_COLORS = { deep: [47, 111, 179], shallow: [95, 201, 214], lake: [70, 150, 220] };

const mix = (a, b, share) => a.map((value, i) => value + (b[i] - value) * share);

/** The color of the map at a place on the island. */
function mapColor(x, z) {
  const height = groundHeight(x, z);
  const water = waterLevel(x, z);
  if (height < water) {
    if (water > 0) {
      return mix(MAP_COLORS.shallow, MAP_COLORS.lake, smoothstep(0, 6, water - height));
    }
    return mix(MAP_COLORS.shallow, MAP_COLORS.deep, smoothstep(0, 18, -height));
  }
  // The color of the ground at the nearest corner, see paintGround() in world.js
  const column = Math.round((x - GROUND_WEST) / GROUND_CELL);
  const row = Math.round((z - GROUND_NORTH) / GROUND_CELL);
  const corner = (row * GRID_COUNT + column) * 4;
  const color = Array.from(groundPaint.paint.subarray(corner, corner + 3));
  // A little shadow on slopes that face away from the light in the northwest
  const slope = groundHeight(x + 6, z + 6) - height;
  return color.map((value) => value * clamp(1 - slope * 0.03, 0.72, 1.2));
}

/** The picture of the island, painted once from the ground and the water. */
function paintMapBase() {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_PIXELS;
  canvas.height = MAP_PIXELS;
  const pen = canvas.getContext('2d');
  const picture = pen.createImageData(MAP_PIXELS, MAP_PIXELS);
  for (let row = 0; row < MAP_PIXELS; row += 1) {
    for (let column = 0; column < MAP_PIXELS; column += 1) {
      const x = GROUND_WEST + ((column + 0.5) / MAP_PIXELS) * GROUND_SIZE;
      const z = GROUND_NORTH + ((row + 0.5) / MAP_PIXELS) * GROUND_SIZE;
      const color = mapColor(x, z);
      picture.data.set([...color.map(Math.round), 255], (row * MAP_PIXELS + column) * 4);
    }
  }
  pen.putImageData(picture, 0, 0);

  // The runway: a grey line with a white edge
  const [west, middle] = toMap(RUNWAY.x - RUNWAY.halfWidth, RUNWAY.z, MAP_PIXELS);
  const [east] = toMap(RUNWAY.x + RUNWAY.halfWidth, RUNWAY.z, MAP_PIXELS);
  pen.fillStyle = '#ffffff';
  pen.fillRect(west - 1, middle - 3, east - west + 2, 6);
  pen.fillStyle = '#5d6066';
  pen.fillRect(west, middle - 2, east - west, 4);

  // The pyramid: a golden triangle
  const [pyramidX, pyramidY] = toMap(PYRAMID.x, PYRAMID.z, MAP_PIXELS);
  pen.fillStyle = '#f2c14e';
  pen.strokeStyle = '#6b4a1c';
  pen.lineWidth = 2;
  pen.beginPath();
  pen.moveTo(pyramidX, pyramidY - 13);
  pen.lineTo(pyramidX + 13, pyramidY + 8);
  pen.lineTo(pyramidX - 13, pyramidY + 8);
  pen.closePath();
  pen.fill();
  pen.stroke();

  // Cave entrances: dark arches
  for (const cave of CAVES) {
    const ends = cave.isOpenAtEnd ? [cave.points[0], cave.points.at(-1)] : [cave.points[0]];
    for (const [x, z] of ends) {
      const [px, py] = toMap(x, z, MAP_PIXELS);
      pen.fillStyle = '#2b1d14';
      pen.strokeStyle = '#ffffff';
      pen.lineWidth = 2;
      pen.beginPath();
      pen.arc(px, py + 3, 6, Math.PI, 0);
      pen.closePath();
      pen.fill();
      pen.stroke();
    }
  }
  return canvas;
}

/** Map pixel of a place on the island. */
function toMap(x, z, size) {
  return [((x - GROUND_WEST) / GROUND_SIZE) * size, ((z - GROUND_NORTH) / GROUND_SIZE) * size];
}

/** The airplane from above: a body, two wings and a tail, in the direction in which it flies. */
function drawPlaneSign(pen, px, py, heading, size) {
  pen.save();
  pen.translate(px, py);
  pen.rotate(-heading + Math.PI);
  pen.scale(size / 40, size / 40);
  pen.lineCap = 'round';
  for (const [color, wider] of [['#ffffff', 0.16], ['#e2302c', 0]]) {
    pen.strokeStyle = color;
    for (const [fromX, fromY, toX, toY, width] of [[0, -0.8, 0, 0.8, 0.24], [-0.8, -0.2, 0.8, -0.2,
      0.28], [-0.32, 0.75, 0.32, 0.75, 0.18]]) {
      pen.lineWidth = width + 2 * wider;
      pen.beginPath();
      pen.moveTo(fromX, fromY);
      pen.lineTo(toX, toY);
      pen.stroke();
    }
  }
  pen.restore();
}

/** A small sword that stands upright: a dark blade and a yellow handle with a guard. */
function drawSwordSign(pen, px, py, size) {
  const unit = size / 130;
  pen.lineCap = 'round';
  for (const [color, fromX, fromY, toX, toY, width] of [['#ffffff', 0, -3, 0, 2.6, 2.6],
    ['#ffffff', -1.3, 1, 1.3, 1, 2.2], ['#26242c', 0, -3, 0, 0.6, 1.3],
    ['#f0a800', 0, 1, 0, 2.6, 1.1], ['#f0a800', -1.3, 1, 1.3, 1, 1.1]]) {
    pen.strokeStyle = color;
    pen.lineWidth = width * unit;
    pen.beginPath();
    pen.moveTo(px + fromX * unit, py + fromY * unit);
    pen.lineTo(px + toX * unit, py + toY * unit);
    pen.stroke();
  }
}

/** creatures: [{ x, z, color, isBig, isPlane, isSword, heading }] for the dots. */
function drawMap(creatures) {
  const canvas = document.getElementById('map');
  const pen = canvas.getContext('2d');
  const size = canvas.width;
  if (mapState.base === null) {
    mapState.base = paintMapBase();
  }
  pen.drawImage(mapState.base, 0, 0, size, size);
  for (const { x, z, color, isBig, isPlane, isSword, heading } of creatures) {
    const [px, py] = toMap(x, z, size);
    if (isPlane) {
      drawPlaneSign(pen, px, py, heading, size);
      continue;
    }
    if (isSword) {
      drawSwordSign(pen, px, py, size);
      continue;
    }
    pen.fillStyle = color;
    pen.strokeStyle = '#ffffff';
    pen.lineWidth = size / 400;
    pen.beginPath();
    pen.arc(px, py, size / (isBig ? 60 : 130), 0, Math.PI * 2);
    pen.fill();
    pen.stroke();
  }

  // The player: a red arrow in the direction she looks
  const [px, py] = toMap(player.x, player.z, size);
  const length = size / 26;
  pen.save();
  pen.translate(px, py);
  pen.rotate(-player.heading + Math.PI);
  pen.fillStyle = '#e8262d';
  pen.strokeStyle = '#ffffff';
  pen.lineWidth = size / 160;
  pen.beginPath();
  pen.moveTo(0, -length);
  pen.lineTo(length * 0.65, length * 0.7);
  pen.lineTo(0, length * 0.35);
  pen.lineTo(-length * 0.65, length * 0.7);
  pen.closePath();
  pen.fill();
  pen.stroke();
  pen.restore();
}

function toggleMap() {
  mapState.isLarge = !mapState.isLarge;
  const canvas = document.getElementById('map');
  canvas.classList.toggle('large', mapState.isLarge);
  canvas.width = mapState.isLarge ? 640 : 256;
  canvas.height = canvas.width;
}
