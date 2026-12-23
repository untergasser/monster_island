/*
 * The map of the island at the top right. A tap on it or the key M makes it large.
 */
'use strict';

const MAP_PIXELS = 512;
const mapState = { base: null, isLarge: false };

const MAP_COLORS = {
  deep: [47, 111, 179], shallow: [95, 201, 214], lake: [70, 150, 220], sand: [240, 220, 156],
  grass: [140, 207, 77], forest: [79, 143, 55], jungle: [45, 120, 45], desert: [236, 200, 133],
  rock: [163, 154, 145], snow: [250, 250, 255], ash: [107, 91, 88], lawn: [170, 225, 110],
};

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
  let color = mix(MAP_COLORS.grass, MAP_COLORS.forest, forestShare(x, z) * 0.9);
  color = mix(color, MAP_COLORS.jungle, jungleShare(x, z));
  color = mix(color, MAP_COLORS.desert, desertShare(x, z));
  color = mix(color, MAP_COLORS.sand, smoothstep(3.5, 1.5, height) * (water === 0 ? 1 : 0));
  color = mix(color, MAP_COLORS.rock, smoothstep(0.45, 0.6, steepness(x, z)) * 0.8);
  color = mix(color, MAP_COLORS.rock, smoothstep(TREE_LINE - 20, TREE_LINE + 30, height));
  color = mix(color, MAP_COLORS.snow, smoothstep(SNOW_LINE - 10, SNOW_LINE + 10, height));
  const nearVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  color = mix(color, MAP_COLORS.ash, smoothstep(VOLCANO.foot * 0.8, VOLCANO.craterRadius,
    nearVolcano));
  if (outsideOfBox(x, z, SHOWCASE, 12) < 0) {
    color = MAP_COLORS.lawn;
  }
  // A little shadow on slopes that face away from the light in the northwest
  const slope = groundHeight(x + 6, z + 6) - height;
  return color.map((value) => value * clamp(1 - slope * 0.03, 0.72, 1.2));
}

/** The picture of the island, painted once from the heights. */
function paintMapBase() {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_PIXELS;
  canvas.height = MAP_PIXELS;
  const pen = canvas.getContext('2d');
  const picture = pen.createImageData(MAP_PIXELS, MAP_PIXELS);
  for (let row = 0; row < MAP_PIXELS; row += 1) {
    for (let column = 0; column < MAP_PIXELS; column += 1) {
      const x = ((column + 0.5) / MAP_PIXELS - 0.5) * GROUND_SIZE;
      const z = ((row + 0.5) / MAP_PIXELS - 0.5) * GROUND_SIZE;
      const color = mapColor(x, z);
      picture.data.set([...color.map(Math.round), 255], (row * MAP_PIXELS + column) * 4);
    }
  }
  pen.putImageData(picture, 0, 0);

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
  return [(x / GROUND_SIZE + 0.5) * size, (z / GROUND_SIZE + 0.5) * size];
}

/** creatures: [{ x, z, color, isBig }] for the dots. */
function drawMap(creatures) {
  const canvas = document.getElementById('map');
  const pen = canvas.getContext('2d');
  const size = canvas.width;
  if (mapState.base === null) {
    mapState.base = paintMapBase();
  }
  pen.drawImage(mapState.base, 0, 0, size, size);
  for (const { x, z, color, isBig } of creatures) {
    const [px, py] = toMap(x, z, size);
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
