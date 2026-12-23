/*
 * The pictures of the island: the ground, the caves with their rocky entrances and the sky.
 * Their shape comes from island.js, the water is in water.js. The ground is cut into squares,
 * and squares far from the camera are drawn with fewer and larger triangles.
 */
'use strict';

// ----- The colors of the ground -----

const COLORS = {
  sand: new THREE.Color('#f0dc9c'),
  wetSand: new THREE.Color('#cdb579'),
  seaFloor: new THREE.Color('#d9c48c'),
  gravel: new THREE.Color('#b3a58c'),
  mud: new THREE.Color('#7d7458'),
  water: new THREE.Color('#3fb0b4'),
  grass: new THREE.Color('#8ccf4d'),
  meadow: new THREE.Color('#a8d95b'),
  forest: new THREE.Color('#4f8f37'),
  jungle: new THREE.Color('#3d8a2a'),
  jungleDark: new THREE.Color('#2a5f1d'),
  alpine: new THREE.Color('#a3ac6c'),
  desert: new THREE.Color('#ecc985'),
  desertDark: new THREE.Color('#d8a463'),
  sandstone: new THREE.Color('#c8714a'),
  dirt: new THREE.Color('#b08353'),
  rock: new THREE.Color('#a39a91'),
  darkRock: new THREE.Color('#77716b'),
  rockBrown: new THREE.Color('#9a8169'),
  ash: new THREE.Color('#7d7370'),
  basalt: new THREE.Color('#4f4846'),
  crater: new THREE.Color('#6e4434'),
  snow: new THREE.Color('#f6f9ff'),
  lawn: new THREE.Color('#98d65a'),
  path: new THREE.Color('#dccca4'),
  asphalt: new THREE.Color('#5d6066'),
};

const RUNWAY_HALF = 8;          // half the width of the asphalt of the runway, in meters

/** How far a place is from the path that goes from the start to the runway. */
function distanceToPath(x, z) {
  return distanceToLine(x, z, START.x + 3, START.z, RUNWAY.x - RUNWAY.halfWidth + 4,
    RUNWAY.z - RUNWAY_HALF);
}

const rockColor = new THREE.Color();

/** The color of the rock at a place: sandstone in the desert, dark basalt at the volcano, grey
    elsewhere and darker high up. */
function colorOfRock(x, z, height, desert, nearVolcano, target) {
  target.copy(COLORS.rock).lerp(COLORS.darkRock, smoothstep(120, 380, height) * 0.7);
  // Some rocks are browner, some darker
  target.lerp(COLORS.rockBrown, 0.6 * smoothstep(0.5, 0.75, fractalNoise(x * 0.006, z * 0.006, 27,
    3)));
  target.multiplyScalar(0.88 + 0.24 * fractalNoise(x * 0.03, z * 0.03, 29, 2));
  target.lerp(COLORS.sandstone, desert);
  return target.lerp(COLORS.basalt, nearVolcano);
}

/** The same for a place of which only the height is known. */
function rockColorAt(x, z, height, target) {
  const toVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  return colorOfRock(x, z, height, desertShare(x, z),
    smoothstep(VOLCANO.foot * 0.85, VOLCANO.foot * 0.6, toVolcano), target);
}

/** What lies on top of the stones at the place that was last asked for with groundColor(): moss,
    sand, ash or snow. share: how much of it, from 0 to 1. */
const onStones = { color: new THREE.Color(), share: 0 };

/** Through water the ground looks blue and green, the deeper the more. */
function lookThroughWater(color, depth) {
  return color.lerp(COLORS.water, 0.75 * (1 - Math.exp(-0.4 * Math.max(depth, 0))));
}

/** The color of the ground at a place. steep: 0 flat, 1 vertical. */
function groundColor(x, z, height, steep, target) {
  const water = waterLevel(x, z);
  const aboveWater = height - water;
  const isSea = water === 0;
  const desert = desertShare(x, z);
  const jungle = jungleShare(x, z);
  const toVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  const nearVolcano = smoothstep(VOLCANO.foot * 0.85, VOLCANO.foot * 0.6, toVolcano);

  const color = target.copy(COLORS.grass);
  color.lerp(COLORS.meadow, smoothstep(0.4, 0.7, fractalNoise(x * 0.02, z * 0.02, 5, 2)));
  color.lerp(COLORS.forest, forestShare(x, z) * 0.85);
  if (jungle > 0) {
    color.lerp(COLORS.jungle, jungle * 0.9);
    color.lerp(COLORS.jungleDark, jungle * fractalNoise(x * 0.03, z * 0.03, 15, 2) * 0.6);
  }
  color.multiplyScalar(0.93 + 0.12 * fractalNoise(x * 0.07, z * 0.07, 9, 2));    // patches
  color.lerp(COLORS.alpine, smoothstep(TREE_LINE - 50, TREE_LINE + 30, height));
  if (desert > 0) {
    color.lerp(COLORS.desert, desert);
    color.lerp(COLORS.desertDark, desert * 0.6 * smoothstep(0.45, 0.75,
      fractalNoise(x * 0.012, z * 0.012, 17, 3)));
  }

  // Shores: sand at the sea, gravel at the lakes and the river, and below the water
  color.lerp(isSea ? COLORS.sand : COLORS.gravel, smoothstep(isSea ? 4 : 1.8, isSea ? 1.5 : 0.5,
    aboveWater));
  color.lerp(isSea ? COLORS.wetSand : COLORS.mud, smoothstep(0.6, -0.8, aboveWater));
  color.lerp(isSea ? COLORS.seaFloor : COLORS.mud, smoothstep(-2, -6, aboveWater));

  // Ash on the volcano. Snow high up, with a ragged border; not on the warm volcano
  color.lerp(COLORS.ash, nearVolcano * smoothstep(1, 8, aboveWater));
  let snow = 0;
  if (height > SNOW_LINE - 40) {
    const snowLine = SNOW_LINE + 50 * (fractalNoise(x * 0.008, z * 0.008, 19, 3) - 0.5);
    snow = smoothstep(snowLine - 12, snowLine + 12, height) * (1 - nearVolcano);
  }
  onStones.color.copy(color).lerp(COLORS.snow, snow);
  onStones.share = smoothstep(0.5, 3, aboveWater) * Math.max(snow, 0.75 - 0.4 * nearVolcano
    - 0.35 * smoothstep(0.4, 0.6, steep));

  // Rock where it is steep, there the snow slides off. High up rock comes through sooner
  const highUp = 0.12 * smoothstep(120, 220, height);
  const rocky = smoothstep(0.32 - highUp, 0.52 - highUp, steep)
    * smoothstep(0.5, lerp(4, 1.2, smoothstep(0.45, 0.6, steep)), aboveWater);
  if (rocky > 0) {
    color.lerp(colorOfRock(x, z, height, desert, nearVolcano, rockColor), rocky);
  }
  color.lerp(COLORS.snow, snow * smoothstep(0.42, 0.24, steep));
  color.lerp(COLORS.crater, smoothstep(VOLCANO.craterRadius - 10, VOLCANO.craterRadius - 30,
    toVolcano));

  // A path to the runway, and mown grass around it. Its picture lies on top, see runway.js
  color.lerp(COLORS.path, smoothstep(3.6, 2.2, distanceToPath(x, z)));
  const strip = outsideOfBox(x, z, RUNWAY, 4);
  if (strip < 12) {
    color.lerp(COLORS.lawn, smoothstep(12, 0, strip));
    if (strip < 0 && Math.abs(z - RUNWAY.z) < RUNWAY_HALF) {
      color.copy(COLORS.asphalt);
    }
  }
  // Trodden earth in front of the caves
  for (const flat of FLAT_PLACES) {
    const near = smoothstep(flat.radius + 10, flat.radius - 2, Math.hypot(x - flat.x, z - flat.z));
    color.lerp(COLORS.dirt, near * 0.8 * smoothstep(0.5, 0.3, steep));
  }
  return lookThroughWater(color, -aboveWater);
}

/** How much the ground has ripples of sand: in the desert and on beaches. 0 to 1. */
function rippleShare(x, z, height, steep) {
  const beach = smoothstep(4, 2, height) * smoothstep(-0.5, 0.5, height);
  return Math.max(desertShare(x, z), beach) * smoothstep(0.35, 0.2, steep);
}


// ----- The colors of the whole ground, computed once -----

/** The colors at the corners of the ground triangles. paint: the color of the ground and, as the
    fourth number, how much it has ripples of sand. onStones: what lies on top of the stones there,
    and how much of it. All from 0 to 255, colors as their square root, so that dark ones are
    exact enough. */
const groundPaint = {
  paint: new Uint8Array(GRID_COUNT * GRID_COUNT * 4),
  onStones: new Uint8Array(GRID_COUNT * GRID_COUNT * 4),
};

/** Deeper below the sea nobody sees the ground. */
const DEEP_SEA = -16;

/** The steepest of the four ways from a corner of the grid to its neighbors: 0 flat, 1 vertical.
    At the foot and at the top of a rock wall it is steep, although the ground beside it is flat. */
function steepestWay(column, row) {
  const at = (c, r) => heightGrid[clamp(r, 0, GRID_COUNT - 1) * GRID_COUNT
    + clamp(c, 0, GRID_COUNT - 1)];
  const here = at(column, row);
  const step = Math.max(Math.abs(at(column + 1, row) - here), Math.abs(at(column - 1, row) - here),
    Math.abs(at(column, row + 1) - here), Math.abs(at(column, row - 1) - here));
  return 1 - GROUND_CELL / Math.hypot(GROUND_CELL, step);
}

function paintGround() {
  const color = new THREE.Color();
  const toByte = (value) => Math.round(255 * Math.sqrt(clamp(value, 0, 1)));
  const seaFloor = [...lookThroughWater(color.copy(COLORS.seaFloor), -DEEP_SEA).toArray()
    .map(toByte), 0];
  for (let row = 0; row < GRID_COUNT; row += 1) {
    const z = GROUND_NORTH + row * GROUND_CELL;
    for (let column = 0; column < GRID_COUNT; column += 1) {
      const corner = row * GRID_COUNT + column;
      const i = corner * 4;
      const height = heightGrid[corner];
      if (height < DEEP_SEA) {
        groundPaint.paint.set(seaFloor, i);
        continue;
      }
      const x = GROUND_WEST + column * GROUND_CELL;
      const steep = Math.max(gridSteepness(column, row), 0.85 * steepestWay(column, row));
      groundColor(x, z, height, steep, color);
      groundPaint.paint[i] = toByte(color.r);
      groundPaint.paint[i + 1] = toByte(color.g);
      groundPaint.paint[i + 2] = toByte(color.b);
      groundPaint.paint[i + 3] = Math.round(255 * rippleShare(x, z, height, steep));
      groundPaint.onStones[i] = toByte(onStones.color.r);
      groundPaint.onStones[i + 1] = toByte(onStones.color.g);
      groundPaint.onStones[i + 2] = toByte(onStones.color.b);
      groundPaint.onStones[i + 3] = Math.round(255 * clamp(onStones.share, 0, 1));
    }
  }
}


// ----- The ground as a picture -----

/** Rock on steep slopes: layers that lie above each other, large and small split faces, dark
    cracks. Elsewhere soft spots and small bumps, and ripples of sand in the desert. */
const GROUND_SHADER = `
  #include <normal_fragment_maps>
  vec3 facing = normalize(groundUp);
  // How steep the triangle itself is: beside a ledge the smooth normal does not say it. Only the
  // skirts of the squares are quite vertical: they look like the ground above them
  vec3 flatFacing = normalize(cross(dFdx(groundPlace), dFdy(groundPlace)) + vec3(0.0, 1e-12, 0.0));
  float flatness = abs(flatFacing.y);
  float wall = (1.0 - smoothstep(0.4, 0.55, flatness)) * step(0.08, flatness);
  float rocky = max(wall, smoothstep(0.24, 0.45, 1.0 - facing.y));
  vec4 large = rockRelief(groundPlace * vec3(0.05, 0.085, 0.05), facing);
  vec4 small = rockRelief(groundPlace * vec3(0.23, 0.36, 0.23) + 0.37, facing);
  float spots = texture2D(rockPicture, groundPlace.xz * 0.017).a;
  float patches = texture2D(rockPicture, groundPlace.xz * 0.14).a;
  float layers = texture2D(rockPicture, vec2((groundPlace.y + 16.0 * spots) * 0.11, 0.3)).a;
  float rock = (0.74 + 0.5 * layers) * (0.55 + 0.45 * large.w + 0.45 * small.w);
  float earth = 0.8 + 0.2 * spots + 0.24 * patches;
  // Grass does not grow on rock walls
  float green = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.28, 0.23),
    rocky * smoothstep(0.02, 0.16, green));
  diffuseColor.rgb *= mix(earth, rock, rocky);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.48, 0.6), shadeAt(groundPlace.xz));
  // Ripples of sand; far away, where they are finer than the pixels, they fade
  float wave = dot(groundPlace.xz, vec2(0.93, 0.37)) * 3.1
    + 2.2 * sin(groundPlace.z * 0.13 + groundPlace.x * 0.05) + 5.0 * spots;
  float fade = 1.0 - smoothstep(0.2, 1.2, fwidth(wave));
  vec3 rise = mix(0.2 * small.xyz, 2.6 * large.xyz + 1.7 * small.xyz, rocky)
    + vec3(0.93, 0.0, 0.37) * (cos(wave) * 0.24 * fade * groundRipples);
  normal = normalize((viewMatrix * vec4(tiltBy(facing, rise), 0.0)).xyz);`;

/** The ground is cut into squares like a map that is folded twice: 4 x 4 large squares of 832 m,
    each of them 2 x 2 small squares of 416 m. Near the camera the small squares are drawn with
    triangles of 4 or 8 m, farther away a large square with triangles of 16 m, and very far away
    a quarter of the ground with triangles of 32 m. So far parts need few triangles and few
    drawings. */
const SMALL_CELLS = (GRID_COUNT - 1) / 8;                 // grid cells along a small square
const NEAR_REACH = [260, 600, 1400];                      // up to here: 4 m, 8 m, 16 m triangles
const SKIRT = 14;             // the edges of the squares hang down so far: no gaps between them

/** The cave segments at the openings, for the ground: there it gets holes. Deeper inside, the
    rock is thick enough above the tunnels (see tools/caves.js), so no hole is needed there. */
function caveSegmentsForShader() {
  const starts = [];
  const ends = [];
  for (const cave of CAVES) {
    const { points, floors } = withPortals(cave);
    for (let i = 0; i < points.length - 1; i += 1) {
      const isAtStart = i <= 1;
      const isAtEnd = cave.isOpenAtEnd && i >= points.length - 3;
      if (!isAtStart && !isAtEnd) {
        continue;
      }
      const [ax, az, aWidth, aRoof] = points[i];
      const [bx, bz, bWidth, bRoof] = points[i + 1];
      starts.push(new THREE.Vector4(ax, floors[i], az, Math.max(aWidth, bWidth)));
      ends.push(new THREE.Vector4(bx, floors[i + 1], bz, Math.max(aRoof, bRoof)));
    }
  }
  return { starts, ends };
}

/** The direction straight away from the ground at a corner of the grid, from its neighbors so
    many cells away. */
function gridNormal(column, row, apart, target) {
  const at = (c, r) => heightGrid[clamp(r, 0, GRID_COUNT - 1) * GRID_COUNT
    + clamp(c, 0, GRID_COUNT - 1)];
  const dx = (at(column + apart, row) - at(column - apart, row)) / (2 * apart * GROUND_CELL);
  const dz = (at(column, row + apart) - at(column, row - apart)) / (2 * apart * GROUND_CELL);
  return target.set(-dx, 1, -dz).normalize();
}

/** Two triangles for every square of step x step points, from point number to point number. */
function addGroundSquares(corners, side, step) {
  for (let row = 0; row < side - 1; row += step) {
    for (let column = 0; column < side - 1; column += step) {
      const a = row * side + column;
      const b = a + step;
      const c = a + step * side;
      const d = c + step;
      corners.push(a, c, b, c, d, b);
    }
  }
}

/** The skirt of a square: a wall from each edge down, seen from both sides. edges[k]: numbers of
    the points along edge k and of the points below them. */
function addSkirt(corners, edges, step) {
  for (const { top, bottom } of edges) {
    for (let k = 0; k + step < top.length; k += step) {
      const a = top[k];
      const b = top[k + step];
      const c = bottom[k];
      const d = bottom[k + step];
      corners.push(a, c, b, b, c, d, a, b, c, b, d, c);
    }
  }
}

/** A square of the ground from the grid corner firstColumn, firstRow, cells wide, with a point
    at every stride-th corner. It gets one mesh for every step in steps (points per triangle),
    which share their points. null if it lies deep in the sea, where the water hides it. */
function buildGroundPiece(firstColumn, firstRow, cells, stride, steps, materials) {
  const material = hasCaveOpening(firstColumn, firstRow, cells) ? materials.withHoles
    : materials.plain;
  const side = cells / stride + 1;
  let highest = -Infinity;
  let lowest = Infinity;
  for (let row = 0; row <= cells; row += 1) {
    for (let column = 0; column <= cells; column += 1) {
      const height = heightGrid[(firstRow + row) * GRID_COUNT + firstColumn + column];
      highest = Math.max(highest, height);
      lowest = Math.min(lowest, height);
    }
  }
  if (highest < DEEP_SEA) {
    return null;
  }
  const count = side * side + 4 * side;
  const places = new Float32Array(count * 3);
  const normals = new Int8Array(count * 3);
  const paint = new Uint8Array(count * 4);
  const normal = new THREE.Vector3();
  const setPoint = (point, column, row, drop) => {
    const gridColumn = firstColumn + column * stride;
    const gridRow = firstRow + row * stride;
    const corner = gridRow * GRID_COUNT + gridColumn;
    places[point * 3] = GROUND_WEST + gridColumn * GROUND_CELL;
    places[point * 3 + 1] = heightGrid[corner] - drop;
    places[point * 3 + 2] = GROUND_NORTH + gridRow * GROUND_CELL;
    gridNormal(gridColumn, gridRow, stride, normal);
    normals[point * 3] = Math.round(normal.x * 127);
    normals[point * 3 + 1] = Math.round(normal.y * 127);
    normals[point * 3 + 2] = Math.round(normal.z * 127);
    for (let k = 0; k < 4; k += 1) {
      paint[point * 4 + k] = groundPaint.paint[corner * 4 + k];
    }
  };
  for (let row = 0; row < side; row += 1) {
    for (let column = 0; column < side; column += 1) {
      setPoint(row * side + column, column, row, 0);
    }
  }
  // The points below the four edges, for the skirts
  const edges = [];
  const edgeCorners = [
    (k) => [k, 0], (k) => [k, side - 1], (k) => [0, k], (k) => [side - 1, k],
  ];
  edgeCorners.forEach((cornerOf, number) => {
    const top = [];
    const bottom = [];
    for (let k = 0; k < side; k += 1) {
      const [column, row] = cornerOf(k);
      const below = side * side + number * side + k;
      setPoint(below, column, row, SKIRT * stride);
      top.push(row * side + column);
      bottom.push(below);
    }
    edges.push({ top, bottom });
  });

  const placeAttribute = new THREE.BufferAttribute(places, 3);
  const normalAttribute = new THREE.BufferAttribute(normals, 3, true);
  const paintAttribute = new THREE.BufferAttribute(paint, 4, true);
  const size = cells * GROUND_CELL;
  const middle = new THREE.Vector3(GROUND_WEST + (firstColumn + cells / 2) * GROUND_CELL,
    (highest + lowest) / 2, GROUND_NORTH + (firstRow + cells / 2) * GROUND_CELL);
  const sphere = new THREE.Sphere(middle, Math.hypot(size / 2, size / 2,
    (highest - lowest) / 2 + SKIRT * stride));
  const meshes = steps.map((step) => {
    const corners = [];
    addGroundSquares(corners, side, step);
    addSkirt(corners, edges, step);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', placeAttribute);
    shape.setAttribute('normal', normalAttribute);
    shape.setAttribute('paint', paintAttribute);
    shape.setIndex(corners);
    shape.boundingSphere = sphere;
    const mesh = new THREE.Mesh(shape, material);
    mesh.visible = false;
    return mesh;
  });
  return { meshes, middle, size, lowest, highest, children: [] };
}

/** The material of the ground. withHoles: cut out where a cave tunnel comes out of the ground.
    Only the squares with a cave get it, because the holes make drawing slower. */
function makeGroundMaterial(withHoles) {
  const { starts, ends } = caveSegmentsForShader();
  const material = new THREE.MeshLambertMaterial();
  const holes = withHoles ? `
    for (int i = 0; i < ${starts.length}; i++) {
      vec2 a = caveStarts[i].xz;
      vec2 b = caveEnds[i].xz;
      vec2 way = b - a;
      float part = dot(groundPlace.xz - a, way) / dot(way, way);
      float side = length(groundPlace.xz - a - part * way) / caveStarts[i].w;
      float floorHeight = mix(caveStarts[i].y, caveEnds[i].y, part);
      float roof = caveEnds[i].w * sqrt(max(0.0, 1.0 - side * side));
      if (part >= 0.0 && part <= 1.0 && side < 1.0 && groundPlace.y > floorHeight - 0.4
          && groundPlace.y < floorHeight + roof) {
        discard;
      }
    }` : '';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.caveStarts = { value: starts };
    shader.uniforms.caveEnds = { value: ends };
    shader.uniforms.shadePicture = shade.picture;
    shader.uniforms.shadePlace = shade.place;
    shader.uniforms.rockPicture = { value: ROCK_PICTURE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 paint;
        varying vec3 groundPlace;
        varying vec3 groundUp;
        varying vec3 groundColor;
        varying float groundRipples;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        groundPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
        groundUp = normal;
        groundColor = paint.rgb * paint.rgb;
        groundRipples = paint.a;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 groundPlace;
        varying vec3 groundUp;
        varying vec3 groundColor;
        varying float groundRipples;
        uniform vec4 caveStarts[${starts.length}];
        uniform vec4 caveEnds[${ends.length}];
        ${ROCK_SHADER}
        ${SHADE_SHADER}`)
      .replace('#include <clipping_planes_fragment>', holes)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = groundColor;')
      .replace('#include <normal_fragment_maps>', GROUND_SHADER);
  };
  material.customProgramCacheKey = () => `ground ${withHoles}`;
  return material;
}

/** Is a cave opening in this square of the ground? */
function hasCaveOpening(firstColumn, firstRow, cells) {
  const left = GROUND_WEST + firstColumn * GROUND_CELL;
  const top = GROUND_NORTH + firstRow * GROUND_CELL;
  const size = cells * GROUND_CELL;
  const margin = 40;
  return FLAT_PLACES.some((flat) => flat.x > left - margin && flat.x < left + size + margin
    && flat.z > top - margin && flat.z < top + size + margin);
}

/** All squares of the ground: four quarters, each with 2 x 2 large squares, each with 2 x 2
    small squares. */
function buildGround() {
  paintGround();
  const materials = { plain: makeGroundMaterial(false), withHoles: makeGroundMaterial(true) };
  const ground = new THREE.Group();
  ground.name = 'ground';
  const quarters = [];
  for (let quarterRow = 0; quarterRow < 2; quarterRow += 1) {
    for (let quarterColumn = 0; quarterColumn < 2; quarterColumn += 1) {
      const quarter = buildGroundPiece(quarterColumn * 4 * SMALL_CELLS,
        quarterRow * 4 * SMALL_CELLS, 4 * SMALL_CELLS, 8, [1], materials);
      if (quarter === null) {
        continue;
      }
      for (let largeRow = 0; largeRow < 2; largeRow += 1) {
        for (let largeColumn = 0; largeColumn < 2; largeColumn += 1) {
          const largeFirstColumn = (quarterColumn * 4 + largeColumn * 2) * SMALL_CELLS;
          const largeFirstRow = (quarterRow * 4 + largeRow * 2) * SMALL_CELLS;
          const large = buildGroundPiece(largeFirstColumn, largeFirstRow, 2 * SMALL_CELLS, 4, [1],
            materials);
          if (large === null) {
            continue;
          }
          for (let smallRow = 0; smallRow < 2; smallRow += 1) {
            for (let smallColumn = 0; smallColumn < 2; smallColumn += 1) {
              const small = buildGroundPiece(largeFirstColumn + smallColumn * SMALL_CELLS,
                largeFirstRow + smallRow * SMALL_CELLS, SMALL_CELLS, 1, [1, 2], materials);
              if (small !== null) {
                large.children.push(small);
              }
            }
          }
          quarter.children.push(large);
        }
      }
      quarters.push(quarter);
    }
  }
  const addMeshes = (piece) => {
    ground.add(...piece.meshes);
    piece.children.forEach(addMeshes);
  };
  quarters.forEach(addMeshes);
  ground.userData.quarters = quarters;
  updateGround(ground, new THREE.Vector3(START.x, 20, START.z));
  return ground;
}

/** The distance from a place to the box around a piece of the ground. */
function distanceToPiece(piece, place) {
  const { middle, size, lowest, highest } = piece;
  const dx = Math.max(Math.abs(place.x - middle.x) - size / 2, 0);
  const dz = Math.max(Math.abs(place.z - middle.z) - size / 2, 0);
  const dy = Math.max(lowest - place.y, 0, place.y - highest);
  return Math.hypot(dx, dy, dz);
}

/** Shows only one mesh of a piece, or none (-1), and hides all pieces inside of it. */
function showOnly(piece, number) {
  piece.meshes.forEach((mesh, k) => {
    mesh.visible = k === number;
  });
  if (number >= 0) {
    for (const child of piece.children) {
      showOnly(child, -1);
    }
  }
}

/** Every piece of the ground gets the detail that fits its distance to the camera. */
function updateGround(ground, place) {
  for (const quarter of ground.userData.quarters) {
    if (distanceToPiece(quarter, place) > NEAR_REACH[2]) {
      showOnly(quarter, 0);
      continue;
    }
    showOnly(quarter, -1);
    for (const large of quarter.children) {
      if (distanceToPiece(large, place) > NEAR_REACH[1]) {
        showOnly(large, 0);
        continue;
      }
      showOnly(large, -1);
      for (const small of large.children) {
        showOnly(small, distanceToPiece(small, place) > NEAR_REACH[0] ? 1 : 0);
      }
    }
  }
}


// ----- The caves as pictures -----

/** How much daylight reaches a place in a cave, from its distance to the nearest opening. */
function daylightIn(cave, along) {
  const total = cave.lengths.at(-1);
  const fromOpening = cave.isOpenAtEnd ? Math.min(along, total - along) : along;
  return 1 - 0.92 * smoothstep(-5, 11, fromOpening);
}

/** A shape that is put together point by point. Every point knows how much daylight and how much
    colored light of the crystals reaches it. */
class CaveShape {
  /** rock and floor: the colors of the walls and the floor. */
  constructor({ rock, floor }) {
    this.rock = rock;
    this.floor = floor;
    this.places = [];
    this.colors = [];
    this.lights = [];
    this.crystalLights = [];
    this.corners = [];
  }

  /** Returns the number of the new point. */
  addPoint(x, y, z, color, brightness, light) {
    this.places.push(x, y, z);
    this.colors.push(color.r * brightness, color.g * brightness, color.b * brightness);
    this.lights.push(light);
    this.crystalLights.push(...addCrystalLight(x, y, z, crystalGlow.setRGB(0, 0, 0)).toArray());
    return this.lights.length - 1;
  }

  finish() {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(this.places, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    shape.setAttribute('daylight', new THREE.Float32BufferAttribute(this.lights, 1));
    shape.setAttribute('crystalLight', new THREE.Float32BufferAttribute(this.crystalLights, 3));
    shape.setIndex(this.corners);
    shape.computeVertexNormals();
    return shape;
  }
}

const crystalGlow = new THREE.Color();

const ENTRANCE_LENGTH = 5;    // meters: here the tunnel goes through the hole in the ground
const CAVE_SIDES = 20;        // squares along each ring
const DOME_ROWS = 4;          // rows of squares in the round back wall of a closed cave
const DOME_DEPTH = 0.7;       // how deep this back wall is, as a share of the width of the cave

/** The direction to the side at every point of a cave: at a bend halfway between those of both
    segments, so that the tunnel bends evenly. */
function sidesOfCave(points) {
  const ways = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const wayX = points[i + 1][0] - points[i][0];
    const wayZ = points[i + 1][1] - points[i][1];
    const length = Math.hypot(wayX, wayZ);
    ways.push([wayX / length, wayZ / length]);
  }
  return points.map((point, i) => {
    const before = ways[Math.max(0, i - 1)];
    const after = ways[Math.min(ways.length - 1, i)];
    const wayX = before[0] + after[0];
    const wayZ = before[1] + after[1];
    const length = Math.hypot(wayX, wayZ);
    return [-wayZ / length, wayX / length];
  });
}

/** The rings around the middle line of a cave, about every 2 m: place, how far along the cave,
    floor, width and roof, the direction to the side, how much daylight there is, and isEntrance:
    near an opening. */
function ringsOfCave(cave) {
  const rings = [];
  const { points, floors } = withPortals(cave);
  const sides = sidesOfCave(points);
  const total = cave.lengths.at(-1);
  let along = -PORTAL;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, az, aWidth, aRoof] = points[i];
    const [bx, bz, bWidth, bRoof] = points[i + 1];
    const length = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(length / 2);
    const last = i === points.length - 2 ? steps : steps - 1;
    for (let step = 0; step <= last; step += 1) {
      const part = step / steps;
      const here = along + part * length;
      const sideX = lerp(sides[i][0], sides[i + 1][0], part);
      const sideZ = lerp(sides[i][1], sides[i + 1][1], part);
      const long = Math.hypot(sideX, sideZ);
      rings.push({
        x: lerp(ax, bx, part), z: lerp(az, bz, part), along: here,
        floor: lerp(floors[i], floors[i + 1], part),
        width: lerp(aWidth, bWidth, part), roof: lerp(aRoof, bRoof, part),
        sideX: sideX / long, sideZ: sideZ / long, light: daylightIn(cave, here),
        isEntrance: here < ENTRANCE_LENGTH || (cave.isOpenAtEnd && here > total - ENTRANCE_LENGTH),
      });
    }
    along += length;
  }
  return rings;
}

const CAVE_COLORS = { rock: new THREE.Color('#84778e'), floor: new THREE.Color('#94806a') };
const TOMB_COLORS = { rock: new THREE.Color('#b99a68'), floor: new THREE.Color('#a48a5e') };

/** How far the wall of a cave stands out or back at a place, as a factor for its distance from
    the middle. */
function caveWall(x, y, z) {
  return 0.84 + 0.22 * spaceNoise(x * 0.3, y * 0.3, z * 0.3, 5)
    + 0.12 * spaceNoise(x * 0.9, y * 0.9, z * 0.9, 6);
}

/** The same for a ring, at an angle from 0 at the floor on one side over the roof to PI at the
    floor on the other side. */
function roughnessOf(ring, angle) {
  if (ring.isHewn) {
    return 0.96;                                               // the smooth walls of the tomb
  }
  const side = -Math.cos(angle) * ring.width;
  const up = Math.sin(angle) * ring.roof;
  const rough = caveWall(ring.x + ring.sideX * side, ring.floor + up, ring.z + ring.sideZ * side);
  return ring.isEntrance ? Math.min(rough, 0.97) : rough;      // it must fit through the hole there
}

/** The place on the wall of a cave at an angle. */
function onCaveWall(ring, angle) {
  const rough = roughnessOf(ring, angle);
  const side = -Math.cos(angle) * ring.width * rough;
  const up = Math.sin(angle) * ring.roof * rough;
  return [ring.x + ring.sideX * side, ring.floor + up, ring.z + ring.sideZ * side];
}

/** A dripstone from a point: it hangs from the roof (length below 0) or stands on the floor. */
function addDripstone(shape, [x, y, z], radius, length, light) {
  const SIDES = 7;
  const first = shape.lights.length;
  for (const [part, wide] of [[-0.15, 1.5], [0.05, 1], [0.35, 0.58], [0.7, 0.3], [1, 0.04]]) {
    for (let side = 0; side < SIDES; side += 1) {
      const angle = (side / SIDES) * Math.PI * 2;
      const out = radius * wide * (0.8 + 0.4 * hash(side, Math.round(x * 10), 8));
      shape.addPoint(x + Math.cos(angle) * out, y + part * length, z + Math.sin(angle) * out,
        shape.rock, 1.05 + 0.35 * part, light);
    }
  }
  for (let row = 0; row < 4; row += 1) {
    for (let side = 0; side < SIDES; side += 1) {
      const a = first + row * SIDES + side;
      const b = first + row * SIDES + ((side + 1) % SIDES);
      shape.corners.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
  }
}

/** Dripstones on the roof and at the foot of the walls. Those on the floor are in her way, they
    are added to the list solid for obstacles.js. */
function addDripstones(shape, rings, random, solid) {
  rings.forEach((ring, number) => {
    if (ring.isEntrance || number < 5 || number > rings.length - 4) {
      return;
    }
    for (let k = 0; k < 3; k += 1) {
      if (random() < 0.45) {
        const place = onCaveWall(ring, Math.PI * (0.22 + 0.56 * random()));
        const room = place[1] - ring.floor - 3.4;          // above her head
        const length = Math.min(room, 0.4 + 2.2 * random() ** 2);
        if (length > 0.3) {
          addDripstone(shape, place, 0.1 + 0.12 * length, -length, ring.light);
        }
      }
    }
    if (random() < 0.5) {
      const side = (random() < 0.5 ? -1 : 1) * ring.width * (0.8 + 0.1 * random());
      const length = 0.3 + 1.3 * random() ** 2;
      const [x, z] = [ring.x + ring.sideX * side, ring.z + ring.sideZ * side];
      const radius = 0.14 + 0.16 * length;
      addDripstone(shape, [x, ring.floor, z], radius, length, ring.light);
      solid.push({ x, z, radius, bottom: ring.floor - 0.5, top: ring.floor + length });
    }
  });
}

/** A tunnel: rings around the middle line of the cave, a flat floor and a rough round roof with
    dripstones. A closed cave ends in a round wall. */
function buildCave(cave, random, solid) {
  const rings = ringsOfCave(cave);
  cave.rings = rings;                     // for wallShare()
  const shape = new CaveShape(cave.isTomb ? TOMB_COLORS : CAVE_COLORS);
  for (const ring of rings) {
    ring.isHewn = cave.isTomb === true;
    ring.rough = [];
    for (let k = 0; k <= CAVE_SIDES; k += 1) {
      ring.rough.push(roughnessOf(ring, Math.PI * (k / CAVE_SIDES)));
      const [x, y, z] = onCaveWall(ring, Math.PI * (k / CAVE_SIDES));
      shape.addPoint(x, y, z, shape.rock, 0.7 + 0.6 * spaceNoise(x * 0.5, y * 0.5, z * 0.5, 9),
        ring.light);
    }
  }
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let k = 0; k < CAVE_SIDES; k += 1) {
      const a = r * (CAVE_SIDES + 1) + k;
      const b = a + CAVE_SIDES + 1;
      shape.corners.push(a, a + 1, b, a + 1, b + 1, b);       // seen from inside
    }
  }
  if (!cave.isOpenAtEnd) {
    closeCave(shape, rings);
  }
  addCaveFloor(shape, rings, cave.isOpenAtEnd);
  if (!cave.isTomb) {
    addDripstones(shape, rings, random, solid);
  }
  return shape.finish();
}

/** A ring a little farther out than an opening and below the ground: there the floor goes under
    the ground outside, so that there is no gap. */
function ringBelowGround(ring, next) {
  return { ...ring, x: ring.x + 0.3 * (ring.x - next.x), z: ring.z + 0.3 * (ring.z - next.z),
    floor: ring.floor - 0.25 };
}

const UNDER_WALL = 1.08;      // the floor reaches so far below the walls: no gap at their feet

/** The floor: a strip from wall to wall, darker at its edges. */
function addCaveFloor(shape, tunnelRings, isOpenAtEnd) {
  const PLACES = [-1, -0.6, 0, 0.6, 1];               // across the floor, 1 is below the wall
  const first = shape.lights.length;
  const rings = [ringBelowGround(tunnelRings[0], tunnelRings[1]), ...tunnelRings];
  if (isOpenAtEnd) {
    rings.push(ringBelowGround(tunnelRings.at(-1), tunnelRings.at(-2)));
  }
  for (const ring of rings) {
    for (const place of PLACES) {
      const isEdge = Math.abs(place) === 1;
      const wall = place < 0 ? ring.rough[0] : ring.rough[CAVE_SIDES];
      const across = place * ring.width * (isEdge ? wall * UNDER_WALL : 1);
      const x = ring.x + ring.sideX * across;
      const z = ring.z + ring.sideZ * across;
      const brightness = (isEdge ? 0.6 : 0.85) + 0.3 * spaceNoise(x * 0.4, 0, z * 0.4, 4);
      shape.addPoint(x, ring.floor + 0.02, z, shape.floor, brightness, ring.light);
    }
  }
  const across = PLACES.length;
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let k = 0; k < across - 1; k += 1) {
      const a = first + r * across + k;
      const b = a + across;
      shape.corners.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
}

/** How far the back wall of a closed cave is behind the last ring. row: from 0 at this ring to
    DOME_ROWS at its deepest place. k: the number of the point on the ring. */
function depthOfDome(last, row, k) {
  const turn = (row / DOME_ROWS) * (Math.PI / 2);
  return Math.sin(turn) * last.width * DOME_DEPTH * caveWall(last.x + k, row, last.z);
}

/** The back wall of a closed cave: a half dome from the last ring to a point behind it, and the
    floor below it. */
function closeCave(shape, rings) {
  const last = rings.at(-1);
  const inX = last.sideZ;                                 // the direction into the cave
  const inZ = -last.sideX;
  const placeAt = (side, up, back) => [last.x + last.sideX * side + inX * back, last.floor + up,
    last.z + last.sideZ * side + inZ * back];
  const addFloorPoint = (side, back) => shape.addPoint(...placeAt(side, 0.02, back), shape.floor,
    0.7, last.light);
  let before = (rings.length - 1) * (CAVE_SIDES + 1);
  let floorBefore = [addFloorPoint(-last.width * last.rough[0] * UNDER_WALL, 0),
    addFloorPoint(last.width * last.rough[CAVE_SIDES] * UNDER_WALL, 0)];
  for (let row = 1; row <= DOME_ROWS; row += 1) {
    const turn = (row / DOME_ROWS) * (Math.PI / 2);
    const first = shape.lights.length;
    for (let k = 0; k <= CAVE_SIDES; k += 1) {
      const angle = Math.PI * (k / CAVE_SIDES);
      const side = -Math.cos(angle) * last.width * Math.cos(turn);
      const up = Math.sin(angle) * last.roof * lerp(1, 0.35, row / DOME_ROWS)
        * Math.cos(turn * 0.8);
      const [x, y, z] = placeAt(side, up, depthOfDome(last, row, k));
      shape.addPoint(x, y, z, shape.rock, 0.7 + 0.6 * spaceNoise(x * 0.5, up * 0.5, z * 0.5, 9),
        last.light);
    }
    for (let k = 0; k < CAVE_SIDES; k += 1) {
      const a = before + k;
      const b = first + k;
      shape.corners.push(a, a + 1, b, a + 1, b + 1, b);
    }
    before = first;
    // The floor reaches a little below the foot of the wall on both sides
    const wide = last.width * Math.cos(turn) * UNDER_WALL;
    const floorHere = [addFloorPoint(-wide, depthOfDome(last, row, 0) * UNDER_WALL),
      addFloorPoint(wide, depthOfDome(last, row, CAVE_SIDES) * UNDER_WALL)];
    shape.corners.push(floorBefore[0], floorHere[0], floorBefore[1], floorBefore[1], floorHere[0],
      floorHere[1]);
    floorBefore = floorHere;
  }
}

/** Where a place in a cave is, seen from the middle of the floor: 0 there, 1 on the wall that one
    sees, more behind it. inCave: see findInCave(). up: meters above the floor. */
function wallShare(inCave, x, z, up) {
  const { cave, segment, part } = inCave;
  const { rings } = cave;
  const along = lerp(cave.lengths[segment], cave.lengths[segment + 1], part);
  // The two rings between which the place lies: ahead of the first one, not yet at the next one
  const aheadOf = (ring) => (x - ring.x) * ring.sideZ - (z - ring.z) * ring.sideX;
  let r = 0;
  while (r < rings.length - 2 && rings[r + 1].along < along) {
    r += 1;
  }
  while (r < rings.length - 2 && aheadOf(rings[r + 1]) > 0) {
    r += 1;
  }
  while (r > 0 && aheadOf(rings[r]) < 0) {
    r -= 1;
  }
  const [ring, next] = [rings[r], rings[r + 1]];
  const ahead = aheadOf(ring);
  const share = clamp(ahead / Math.max(0.001, ahead - aheadOf(next)), 0, 1);
  const sideIn = (one) => ((x - one.x) * one.sideX + (z - one.z) * one.sideZ) / one.width;
  const side = lerp(sideIn(ring), sideIn(next), share);
  const high = Math.max(0, up) / lerp(ring.roof, next.roof, share);
  // The wall in this direction, between the four points of the net around it
  const place = (Math.atan2(high, -side) / Math.PI) * CAVE_SIDES;
  const k = Math.min(CAVE_SIDES - 1, Math.floor(place));
  const wallOf = ({ rough }) => lerp(rough[k], rough[k + 1], place - k);
  const wall = lerp(wallOf(ring), wallOf(next), share);
  // Behind the last ring of a closed cave is its round back wall
  const behind = cave.isOpenAtEnd ? 0 : aheadOf(rings.at(-1));
  if (behind > 0) {
    return Math.hypot(side, high, behind / (0.84 * DOME_DEPTH * next.width)) / Math.min(wall, 1);
  }
  return Math.hypot(side, high) / wall;
}

/** The light of the lantern for the cave shader: where it is and how bright, see game.js. */
const caveLantern = { place: { value: new THREE.Vector3() }, strength: { value: 0 } };

/** Deep in a cave only the lantern gives light: the light of the sun is dimmed there. */
function makeCaveMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lanternPlace = caveLantern.place;
    shader.uniforms.lanternStrength = caveLantern.strength;
    shader.uniforms.rockPicture = { value: ROCK_PICTURE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float daylight;
        attribute vec3 crystalLight;
        varying vec3 cavePlace;
        varying vec3 caveCrystals;
        varying float caveDaylight;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        cavePlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
        caveDaylight = daylight;
        caveCrystals = crystalLight;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 lanternPlace;
        uniform float lanternStrength;
        varying vec3 cavePlace;
        varying vec3 caveCrystals;
        varying float caveDaylight;
        ${ROCK_SHADER}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 facing = inverseTransformDirection(normal, viewMatrix);
        vec4 large = rockRelief(cavePlace * 0.13, facing);
        vec4 small = rockRelief(cavePlace * 0.42 + 0.37, facing);
        // The floor is smoother than the walls
        float rough = mix(1.0, 0.35, smoothstep(0.7, 0.95, facing.y));
        diffuseColor.rgb *= mix(1.0, 0.45 + 0.55 * large.w + 0.55 * small.w, rough);
        facing = tiltBy(facing, rough * (2.0 * large.xyz + 1.6 * small.xyz));
        normal = normalize((viewMatrix * vec4(facing, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float glow = lanternStrength
          * (1.0 - smoothstep(6.0, 26.0, distance(cavePlace, lanternPlace)));
        gl_FragColor.rgb *= max(caveDaylight, glow);
        gl_FragColor.rgb += diffuseColor.rgb * caveCrystals;`);
  };
  return material;
}

const CAVE_SEEN = 700;        // meters: from farther away nobody can look into a cave

/** For every picture: only the caves with an opening near the camera are drawn. */
function showCaves(group, place) {
  group.children.forEach((mesh, number) => {
    mesh.visible = FLAT_PLACES.some((flat) => flat.cave === CAVES[number]
      && Math.hypot(flat.x - place.x, flat.z - place.z) < CAVE_SEEN);
  });
}

function buildCaves() {
  const random = createRandom(42);
  const group = new THREE.Group();
  group.name = 'caves';
  const material = makeCaveMaterial();
  const solid = [];
  for (const cave of CAVES) {
    group.add(new THREE.Mesh(buildCave(cave, random, solid), material));
  }
  addObstacles(solid);
  return group;
}


// ----- The sky -----

/** White clouds that drift over the sky, as if they were painted on a flat ceiling high above.
    The side toward the sun is brighter. In rain they cover the whole sky. */
const CLOUD_SHADER = `
  uniform sampler2D rockPicture;
  uniform float drift;
  float cloudAt(vec2 spot) {
    return 0.6 * texture2D(rockPicture, spot).a + 0.27 * texture2D(rockPicture, spot * 2.7 + 0.3).a
      + 0.13 * texture2D(rockPicture, spot * 7.3 + 0.7).a;
  }
  vec3 addClouds(vec3 color, vec3 way) {
    vec2 spot = way.xz / (max(way.y, 0.0) + 0.16) * 0.085 + vec2(drift, drift * 0.3);
    float thick = cloudAt(spot);
    float towardSun = cloudAt(spot + normalize(sun.xz) * 0.016);
    float cover = smoothstep(0.54 - 0.3 * grey, 0.7 - 0.2 * grey, thick)
      * smoothstep(0.015, 0.16, way.y);
    float light = clamp(0.86 + 1.5 * (thick - towardSun) - 0.5 * max(thick - 0.62, 0.0), 0.0, 1.0);
    vec3 cloud = mix(vec3(0.7, 0.78, 0.9), vec3(1.0), light);
    cloud = mix(cloud, horizon * (0.75 + 0.35 * light), grey);
    cloud *= mix(vec3(1.0), vec3(0.06, 0.08, 0.15), night);
    return mix(color, cloud, 0.93 * cover);
  }`;

/** A large ball around the camera, blue at the top and light at the horizon, with clouds. In rain
    it is grey, at night dark blue with the moon and stars, and lightning makes it flash. game.js
    sets its uniforms for every picture. */
function buildSky(fog) {
  const shape = new THREE.SphereGeometry(4000, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: fog.color.clone().convertLinearToSRGB() },
      sun: { value: new THREE.Vector3(0.4, 0.75, 0.3).normalize() },
      moon: { value: new THREE.Vector3(-0.45, 0.6, -0.55).normalize() },
      grey: { value: 0 },
      haze: { value: 0 },                         // 1: nothing is seen of it, see storms.js
      flash: { value: 0 },
      night: { value: 0 },
      drift: { value: 0 },
      rockPicture: { value: ROCK_PICTURE },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        vec4 place = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * place;
        gl_Position.z = gl_Position.w;            // always behind everything
      }`,
    fragmentShader: `
      uniform vec3 horizon;
      uniform vec3 sun;
      uniform vec3 moon;
      uniform float grey;
      uniform float haze;
      uniform float flash;
      uniform float night;
      varying vec3 direction;
      ${CLOUD_SHADER}
      float starHash(vec3 place) {
        vec3 q = fract(place * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      void main() {
        float up = max(direction.y, 0.0);
        vec3 top = mix(vec3(0.28, 0.56, 0.95), vec3(0.02, 0.04, 0.12), night);
        vec3 color = mix(horizon, top, pow(up, 0.6));
        color = mix(color, horizon * 0.9, grey);
        float clear = (1.0 - grey);
        float toSun = max(dot(direction, sun), 0.0);
        float glow = 0.35 * pow(toSun, 20.0) + 0.8 * smoothstep(0.9985, 0.999, toSun);
        color += vec3(1.0, 0.92, 0.7) * glow * clear * (1.0 - night);
        // At night the moon and the stars
        float toMoon = max(dot(direction, moon), 0.0);
        color += night * clear * (vec3(0.9, 0.93, 1.0) * smoothstep(0.9993, 0.9996, toMoon)
          + vec3(0.1, 0.12, 0.18) * pow(toMoon, 30.0));
        float star = step(0.9993, starHash(floor(direction * 600.0)));
        color += night * clear * star * smoothstep(0.0, 0.2, direction.y) * vec3(0.85);
        color = addClouds(color, normalize(direction));
        color += flash * vec3(0.55, 0.58, 0.7);
        gl_FragColor = vec4(mix(color, horizon, haze), 1.0);
      }`,
  });
  const sky = new THREE.Mesh(shape, material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  sky.name = 'sky';
  return sky;
}
