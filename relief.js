/*
 * The relief of rock and bark: painted pictures that say for every spot how high the surface is
 * there, and for rock also in which direction it rises. With them the light shows cracks and
 * furrows that the shapes themselves do not have. The ground, the caves and the stones use the
 * same rock, so a stone in the mountains looks as if it had broken off there.
 */
'use strict';

const RELIEF_SIZE = 256;            // pixels along each side of the pictures


// ----- Noise that fits together at the edges of a picture -----

/** Smooth noise from 0 to 1 that begins anew after columns and rows units, so that the picture
    fits together at its edges. */
function loopNoise(x, y, columns, rows, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (column, row) => hash(((column % columns) + columns) % columns,
    ((row % rows) + rows) % rows, seed);
  return lerp(lerp(at(x0, y0), at(x0 + 1, y0), sx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx),
    sy);
}

/** Split stone: faces around random points, each tilted in its own direction, with cracks
    between them. columns, rows: how many faces lie along each side of the picture. Returns a
    function that says how high the stone is at x, y. All from 0 to 1. */
function splitFaces(columns, rows, seed) {
  const faces = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const angle = hash(column, row, seed + 2) * Math.PI * 2;
      faces.push({ x: 0.15 + 0.7 * hash(column, row, seed), y: 0.15 + 0.7 * hash(column, row,
        seed + 1), high: 0.4 + 0.25 * hash(column, row, seed + 3), tiltX: 0.95 * Math.cos(angle),
      tiltY: 0.95 * Math.sin(angle) });
    }
  }
  return (x, y) => {
    const column = Math.floor(x * columns);
    const row = Math.floor(y * rows);
    let nearest = 9;
    let second = 9;
    let high = 0;
    for (let dy = -1; dy <= 1; dy += 1) {
      const faceRow = ((row + dy + 2 * rows) % rows) * columns;
      for (let dx = -1; dx <= 1; dx += 1) {
        const face = faces[faceRow + ((column + dx + 2 * columns) % columns)];
        const awayX = x * columns - column - dx - face.x;
        const awayY = y * rows - row - dy - face.y;
        const distance = awayX * awayX + awayY * awayY;
        if (distance < nearest) {
          second = nearest;
          nearest = distance;
          high = face.high + face.tiltX * awayX + face.tiltY * awayY;
        } else if (distance < second) {
          second = distance;
        }
      }
    }
    const crack = smoothstep(0, 0.13, Math.sqrt(second) - Math.sqrt(nearest));
    return clamp(high, 0, 1) * (0.5 + 0.5 * crack);
  };
}


// ----- The pictures -----

/** A picture that repeats in both directions. size: pixels along each side. */
function makeReliefPicture(pixels, size = RELIEF_SIZE) {
  const picture = new THREE.DataTexture(pixels, size, size);
  picture.wrapS = THREE.RepeatWrapping;
  picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  return picture;
}

const largeFaces = splitFaces(4, 4, 21);
const smallFaces = splitFaces(11, 11, 31);
const barkPlates = splitFaces(9, 3, 52);

/** The height of rock: large and small split faces, and grains. x, y and height from 0 to 1. */
function rockHeight(x, y) {
  // Bent a little, so that the cracks do not run straight
  const bentX = x + 0.1 * (loopNoise(x * 5, y * 5, 5, 5, 11) - 0.5);
  const bentY = y + 0.1 * (loopNoise(x * 5, y * 5, 5, 5, 12) - 0.5);
  return 0.52 * largeFaces(bentX, bentY) + 0.3 * smallFaces(bentX, bentY)
    + 0.18 * loopNoise(x * 60, y * 60, 60, 60, 13);
}

/** Rock. Red and green: how much it rises to the right and upward (128 is level). Blue: its
    height. See-through: soft noise, for spots and patches. */
function paintRock() {
  const size = RELIEF_SIZE;
  const heights = new Float32Array(size * size);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      heights[row * size + column] = rockHeight((column + 0.5) / size, (row + 0.5) / size);
    }
  }
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    const above = ((row + 1) % size) * size;
    const below = ((row + size - 1) % size) * size;
    for (let column = 0; column < size; column += 1) {
      const right = heights[row * size + ((column + 1) % size)];
      const left = heights[row * size + ((column + size - 1) % size)];
      const up = heights[above + column] - heights[below + column];
      const x = column / size;
      const y = row / size;
      const soft = 0.6 * loopNoise(x * 6, y * 6, 6, 6, 41) + 0.4 * loopNoise(x * 15, y * 15, 15,
        15, 42);
      const i = (row * size + column) * 4;
      pixels[i] = 255 * clamp(0.5 + 2.5 * (right - left), 0, 1);
      pixels[i + 1] = 255 * clamp(0.5 + 2.5 * up, 0, 1);
      pixels[i + 2] = 255 * heights[row * size + column];
      pixels[i + 3] = 255 * soft;
    }
  }
  return makeReliefPicture(pixels);
}

const ROCK_PICTURE = paintRock();

/** Old bark: long plates with deep furrows between them. */
function furrowHeight(x, y) {
  const bentX = x + 0.05 * (loopNoise(x * 6, y * 3, 6, 3, 51) - 0.5);
  return 0.72 * barkPlates(bentX, y) + 0.28 * loopNoise(x * 48, y * 8, 48, 8, 56);
}

/** Bark of a birch: white with short dark lines across the trunk and some black spots. */
function birchHeight(x, y) {
  const row = Math.floor(y * 26);
  const column = Math.floor(x * 4);
  let line = 0;
  for (let dx = -1; dx <= 1; dx += 1) {
    const cell = (column + dx + 4) % 4;
    if (hash(cell, row, 61) < 0.62) {
      const middle = column + dx + hash(cell, row, 62);
      const reach = 0.12 + 0.3 * hash(cell, row, 63);
      line = Math.max(line, smoothstep(reach, reach * 0.6, Math.abs(x * 4 - middle)));
    }
  }
  const across = Math.abs((y * 26) % 1 - 0.5);
  const black = smoothstep(0.76, 0.86, loopNoise(x * 5, y * 4, 5, 4, 64));
  return (1 - 0.7 * line * smoothstep(0.3, 0.12, across)) * (1 - 0.8 * black)
    * (0.88 + 0.12 * loopNoise(x * 12, y * 30, 12, 30, 65));
}

/** The trunk of a palm: the scars of the old fronds lie around it like rings. */
function palmHeight(x, y) {
  const along = y * 8 + 0.25 * Math.sin(x * Math.PI * 2) + 0.2 * loopNoise(x * 8, y * 8, 8, 8, 71);
  const part = along - Math.floor(along);
  return (0.25 + 0.65 * part) * smoothstep(1, 0.9, part)
    + 0.2 * loopNoise(x * 40, y * 8, 40, 8, 72);
}

/** The smooth bark of a jungle tree: light spots, fine wrinkles across. */
function smoothBark(x, y) {
  return 0.55 * loopNoise(x * 5, y * 4, 5, 4, 73) + 0.3 * loopNoise(x * 8, y * 40, 8, 40, 74)
    + 0.15 * loopNoise(x * 40, y * 12, 40, 12, 75);
}

/** Which part of the picture belongs to which bark. */
const BARK_KINDS = { furrows: [1, 0, 0, 0], birch: [0, 1, 0, 0], palm: [0, 0, 1, 0],
  smooth: [0, 0, 0, 1] };

/** The four kinds of bark in the red, green, blue and see-through part of one picture. */
function paintBark() {
  const size = RELIEF_SIZE;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const x = (column + 0.5) / size;
      const y = (row + 0.5) / size;
      const i = (row * size + column) * 4;
      pixels[i] = 255 * furrowHeight(x, y);
      pixels[i + 1] = 255 * birchHeight(x, y);
      pixels[i + 2] = 255 * clamp(palmHeight(x, y), 0, 1);
      pixels[i + 3] = 255 * smoothBark(x, y);
    }
  }
  return makeReliefPicture(pixels);
}

const BARK_PICTURE = paintBark();


// ----- For the shaders -----

/** rockRelief() says for a spot in which direction the rock rises (x, y, z) and how high it is
    (w, from 0 to 1). The picture is laid on from three sides, more from the side that the surface
    faces. tiltBy() turns a surface by such a slope. */
const ROCK_SHADER = `
  uniform sampler2D rockPicture;
  vec4 rockRelief(vec3 spot, vec3 facing) {
    vec3 share = facing * facing;
    share *= share;
    share /= share.x + share.y + share.z;
    vec3 side = texture2D(rockPicture, spot.zy).xyz;
    vec3 top = texture2D(rockPicture, spot.xz).xyz;
    vec3 front = texture2D(rockPicture, spot.xy).xyz;
    vec3 rise = vec3(0.0, side.y - 0.5, side.x - 0.5) * share.x
      + vec3(top.x - 0.5, 0.0, top.y - 0.5) * share.y
      + vec3(front.x - 0.5, front.y - 0.5, 0.0) * share.z;
    return vec4(rise, side.z * share.x + top.z * share.y + front.z * share.z);
  }
  vec3 tiltBy(vec3 facing, vec3 rise) {
    return normalize(facing - rise + facing * dot(rise, facing));
  }`;
