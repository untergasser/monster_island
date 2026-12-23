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
};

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
  color.lerp(COLORS.jungle, jungle * 0.9);
  color.lerp(COLORS.jungleDark, jungle * fractalNoise(x * 0.03, z * 0.03, 15, 2) * 0.6);
  color.multiplyScalar(0.93 + 0.12 * fractalNoise(x * 0.07, z * 0.07, 9, 2));    // patches
  color.lerp(COLORS.alpine, smoothstep(TREE_LINE - 50, TREE_LINE + 30, height));
  color.lerp(COLORS.desert, desert);
  color.lerp(COLORS.desertDark, desert * 0.6 * smoothstep(0.45, 0.75,
    fractalNoise(x * 0.012, z * 0.012, 17, 3)));

  // Shores: sand at the sea, gravel at the lakes and the river, and below the water
  color.lerp(isSea ? COLORS.sand : COLORS.gravel, smoothstep(isSea ? 4 : 1.8, isSea ? 1.5 : 0.5,
    aboveWater));
  color.lerp(isSea ? COLORS.wetSand : COLORS.mud, smoothstep(0.6, -0.8, aboveWater));
  color.lerp(isSea ? COLORS.seaFloor : COLORS.mud, smoothstep(-2, -6, aboveWater));

  // Rock where it is steep, ash on the volcano
  color.lerp(COLORS.ash, nearVolcano * smoothstep(1, 8, aboveWater));
  const rocky = smoothstep(0.32, 0.52, steep) * smoothstep(0.5, 4, aboveWater);
  color.lerp(colorOfRock(x, z, height, desert, nearVolcano, rockColor), rocky);

  // Snow high up where it is not too steep, with a ragged border; not on the warm volcano
  const snowLine = SNOW_LINE + 50 * (fractalNoise(x * 0.008, z * 0.008, 19, 3) - 0.5);
  const snow = smoothstep(snowLine - 12, snowLine + 12, height) * smoothstep(0.62, 0.42, steep)
    * (1 - nearVolcano);
  color.lerp(COLORS.snow, snow);
  color.lerp(COLORS.crater, smoothstep(VOLCANO.craterRadius - 10, VOLCANO.craterRadius - 30,
    toVolcano));

  // The field at the start: a mown lawn with a path of gravel in the middle
  const field = outsideOfBox(x, z, SHOWCASE, 12);
  if (field < 8) {
    color.lerp(COLORS.lawn, smoothstep(8, -2, field) * smoothstep(0.3, 1.5, aboveWater));
    const path = Math.abs(x - SHOWCASE.x) < 3.2 && field < 0;
    if (path) {
      color.copy(COLORS.path);
    }
  }
  for (const flat of FLAT_PLACES) {
    const near = smoothstep(flat.radius + 10, flat.radius - 2, Math.hypot(x - flat.x, z - flat.z));
    color.lerp(COLORS.dirt, near * 0.8);
  }
  return color;
}

/** How much the ground has ripples of sand: in the desert and on beaches. 0 to 1. */
function rippleShare(x, z, height, steep) {
  const beach = smoothstep(4, 2, height) * smoothstep(-0.5, 0.5, height);
  return Math.max(desertShare(x, z), beach) * smoothstep(0.35, 0.2, steep);
}


// ----- The ground as a picture -----

/** Crayon strokes on every surface, seen from three sides, so that nothing looks too smooth. */
const CRAYON_SHADER = `
  float crayonStrokes(vec3 place) {
    vec3 p = place * 1.7;
    float a = sin(p.x * 3.1 + p.z * 1.7 + sin(p.y * 2.3)) * 0.5 + 0.5;
    float b = sin(p.z * 2.9 - p.x * 1.3 + sin(p.x * 1.9 + p.y)) * 0.5 + 0.5;
    return 0.92 + 0.08 * min(a, b);
  }`;

/** Layers of rock on steep slopes, with cracks, and ripples of sand in the desert. The noise
    uses no sine of large numbers, which is not exact enough on tablets. */
const GROUND_DETAIL_SHADER = `
  float groundHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float groundNoise(vec2 p) {
    vec2 corner = floor(p);
    vec2 inside = fract(p);
    vec2 blend = inside * inside * (3.0 - 2.0 * inside);
    float top = mix(groundHash(corner), groundHash(corner + vec2(1.0, 0.0)), blend.x);
    float bottom = mix(groundHash(corner + vec2(0.0, 1.0)), groundHash(corner + vec2(1.0, 1.0)),
      blend.x);
    return mix(top, bottom, blend.y);
  }
  float rockLayers(vec3 place) {
    float bend = 7.0 * groundNoise(place.xz * 0.018) + 2.0 * groundNoise(place.xz * 0.09);
    float height = place.y + bend;
    float layer = groundNoise(vec2(height * 0.85, 3.5));
    float fine = groundNoise(vec2(height * 3.7, (place.x + place.z) * 0.06));
    float crack = smoothstep(0.78, 0.96, groundNoise(vec2((place.x - place.z) * 0.3,
      height * 0.07)));
    return (0.8 + 0.24 * layer) * (0.94 + 0.1 * fine) * (1.0 - 0.3 * crack);
  }
  float sandRipples(vec3 place) {
    float wave = dot(place.xz, vec2(0.93, 0.37)) * 2.4 + 1.8 * sin(place.z * 0.13 + place.x * 0.05);
    return 1.0 + 0.055 * sin(wave);
  }`;

/** The ground is cut into squares like a map that is folded twice: 4 x 4 large squares of 768 m,
    each of them 2 x 2 small squares of 384 m. Near the camera the small squares are drawn with
    triangles of 4 or 8 m, farther away a large square with triangles of 16 m, and very far away
    a quarter of the ground with triangles of 32 m. So far parts need few triangles and few
    drawings. */
const SMALL_CELLS = (GRID_COUNT - 1) / 8;                 // grid cells along a small square
const NEAR_REACH = [300, 650, 1500];                      // up to here: 4 m, 8 m, 16 m triangles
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
function buildGroundPiece(firstColumn, firstRow, cells, stride, steps, material) {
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
  if (highest < -16) {
    return null;
  }
  const count = side * side + 4 * side;
  const places = new Float32Array(count * 3);
  const normals = new Int8Array(count * 3);
  const colors = new Float32Array(count * 3);
  const details = new Uint8Array(count);
  const normal = new THREE.Vector3();
  const color = new THREE.Color();
  const setPoint = (point, column, row, drop) => {
    const gridColumn = firstColumn + column * stride;
    const gridRow = firstRow + row * stride;
    const x = gridColumn * GROUND_CELL - GROUND_SIZE / 2;
    const z = gridRow * GROUND_CELL - GROUND_SIZE / 2;
    const height = heightGrid[gridRow * GRID_COUNT + gridColumn];
    places.set([x, height - drop, z], point * 3);
    gridNormal(gridColumn, gridRow, stride, normal);
    normals.set([normal.x * 127, normal.y * 127, normal.z * 127].map(Math.round), point * 3);
    const steep = 1 - gridNormal(gridColumn, gridRow, 1, normal).y;
    groundColor(x, z, height, steep, color).toArray(colors, point * 3);
    details[point] = Math.round(255 * rippleShare(x, z, height, steep));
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
  const colorAttribute = new THREE.BufferAttribute(colors, 3);
  const detailAttribute = new THREE.BufferAttribute(details, 1, true);
  const size = cells * GROUND_CELL;
  const middle = new THREE.Vector3((firstColumn + cells / 2) * GROUND_CELL - GROUND_SIZE / 2,
    (highest + lowest) / 2, (firstRow + cells / 2) * GROUND_CELL - GROUND_SIZE / 2);
  const sphere = new THREE.Sphere(middle, Math.hypot(size / 2, size / 2,
    (highest - lowest) / 2 + SKIRT * stride));
  const meshes = steps.map((step) => {
    const corners = [];
    addGroundSquares(corners, side, step);
    addSkirt(corners, edges, step);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', placeAttribute);
    shape.setAttribute('normal', normalAttribute);
    shape.setAttribute('color', colorAttribute);
    shape.setAttribute('ripples', detailAttribute);
    shape.setIndex(corners);
    shape.boundingSphere = sphere;
    const mesh = new THREE.Mesh(shape, material);
    mesh.visible = false;
    return mesh;
  });
  return { meshes, middle, size, lowest, highest, children: [] };
}

function makeGroundMaterial() {
  const { starts, ends } = caveSegmentsForShader();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.caveStarts = { value: starts };
    shader.uniforms.caveEnds = { value: ends };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float ripples;
        varying vec3 groundPlace;
        varying vec3 groundUp;
        varying float groundRipples;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        groundPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
        groundUp = normal;
        groundRipples = ripples;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 groundPlace;
        varying vec3 groundUp;
        varying float groundRipples;
        uniform vec4 caveStarts[${starts.length}];
        uniform vec4 caveEnds[${ends.length}];
        ${CRAYON_SHADER}
        ${GROUND_DETAIL_SHADER}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        // Holes where a cave tunnel comes out of the ground
        for (int i = 0; i < ${starts.length}; i++) {
          vec2 a = caveStarts[i].xz;
          vec2 b = caveEnds[i].xz;
          vec2 way = b - a;
          float part = dot(groundPlace.xz - a, way) / dot(way, way);
          float side = length(groundPlace.xz - a - part * way) / caveStarts[i].w;
          float floorHeight = mix(caveStarts[i].y, caveEnds[i].y, part);
          float roof = caveEnds[i].w * sqrt(max(0.0, 1.0 - side * side));
          if (part >= 0.0 && part <= 1.0 && side < 1.0 && groundPlace.y > floorHeight - 0.4
              && groundPlace.y < floorHeight + roof - 0.2) {
            discard;
          }
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float steep = 1.0 - normalize(groundUp).y;
        diffuseColor.rgb *= crayonStrokes(groundPlace);
        diffuseColor.rgb *= mix(1.0, rockLayers(groundPlace), smoothstep(0.28, 0.5, steep));
        diffuseColor.rgb *= mix(1.0, sandRipples(groundPlace), groundRipples);`);
  };
  return material;
}

/** All squares of the ground: four quarters, each with 2 x 2 large squares, each with 2 x 2
    small squares. */
function buildGround() {
  const material = makeGroundMaterial();
  const ground = new THREE.Group();
  ground.name = 'ground';
  const quarters = [];
  for (let quarterRow = 0; quarterRow < 2; quarterRow += 1) {
    for (let quarterColumn = 0; quarterColumn < 2; quarterColumn += 1) {
      const quarter = buildGroundPiece(quarterColumn * 4 * SMALL_CELLS,
        quarterRow * 4 * SMALL_CELLS, 4 * SMALL_CELLS, 8, [1], material);
      if (quarter === null) {
        continue;
      }
      for (let largeRow = 0; largeRow < 2; largeRow += 1) {
        for (let largeColumn = 0; largeColumn < 2; largeColumn += 1) {
          const largeFirstColumn = (quarterColumn * 4 + largeColumn * 2) * SMALL_CELLS;
          const largeFirstRow = (quarterRow * 4 + largeRow * 2) * SMALL_CELLS;
          const large = buildGroundPiece(largeFirstColumn, largeFirstRow, 2 * SMALL_CELLS, 4, [1],
            material);
          if (large === null) {
            continue;
          }
          for (let smallRow = 0; smallRow < 2; smallRow += 1) {
            for (let smallColumn = 0; smallColumn < 2; smallColumn += 1) {
              const small = buildGroundPiece(largeFirstColumn + smallColumn * SMALL_CELLS,
                largeFirstRow + smallRow * SMALL_CELLS, SMALL_CELLS, 1, [1, 2], material);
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
  return 1 - 0.92 * smoothstep(1, 18, fromOpening);
}

/** A tunnel: rings around the middle line of the cave, a flat floor and a rough round roof.
    A closed cave ends in a round wall. Every point knows how much daylight reaches it. */
function buildCave(cave, random) {
  const around = 14;                      // points on each ring
  const rings = [];
  const { points, floors } = withPortals(cave);
  let along = -PORTAL;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, az, aWidth, aRoof] = points[i];
    const [bx, bz, bWidth, bRoof] = points[i + 1];
    const length = Math.hypot(bx - ax, bz - az);
    const isPortal = i === 0 || (cave.isOpenAtEnd && i === points.length - 2);
    const steps = isPortal ? 1 : 6;       // rings between two points
    const last = i === points.length - 2 ? steps : steps - 1;
    for (let step = 0; step <= last; step += 1) {
      const part = step / steps;
      rings.push({
        x: lerp(ax, bx, part), z: lerp(az, bz, part), floor: lerp(floors[i], floors[i + 1], part),
        width: lerp(aWidth, bWidth, part), roof: lerp(aRoof, bRoof, part),
        sideX: -(bz - az) / length, sideZ: (bx - ax) / length, isSmooth: isPortal,
        light: daylightIn(cave, along + part * length),
      });
    }
    along += length;
  }

  const places = [];
  const colors = [];
  const lights = [];
  const rock = new THREE.Color('#7b6e86');
  const floorColor = new THREE.Color('#8d7a64');
  const color = new THREE.Color();
  for (const ring of rings) {
    for (let k = 0; k <= around; k += 1) {
      // From the floor on one side over the roof to the floor on the other side. The rings at
      // the openings are smooth, the rock face around them hides the edge.
      const angle = Math.PI * (k / around);
      const isFloor = k === 0 || k === around;
      const rough = isFloor || ring.isSmooth ? 1 : 0.88 + 0.24 * random();
      const side = -Math.cos(angle) * ring.width * rough;
      const up = Math.sin(angle) * ring.roof * rough;
      places.push(ring.x + ring.sideX * side, ring.floor + up, ring.z + ring.sideZ * side);
      color.copy(rock).multiplyScalar(0.85 + 0.3 * random());
      colors.push(color.r, color.g, color.b);
      lights.push(ring.light);
    }
  }
  // The floor: a strip between both lowest points of every ring
  const floorStart = places.length / 3;
  for (const ring of rings) {
    for (const side of [-1, 1]) {
      places.push(ring.x + ring.sideX * side * ring.width, ring.floor + 0.02,
        ring.z + ring.sideZ * side * ring.width);
      color.copy(floorColor).multiplyScalar(0.9 + 0.2 * random());
      colors.push(color.r, color.g, color.b);
      lights.push(ring.light);
    }
  }

  const corners = [];
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let k = 0; k < around; k += 1) {
      const a = r * (around + 1) + k;
      const b = a + around + 1;
      corners.push(a, a + 1, b, a + 1, b + 1, b);       // seen from inside
    }
    const f = floorStart + r * 2;
    corners.push(f, f + 2, f + 1, f + 1, f + 2, f + 3);
  }
  if (!cave.isOpenAtEnd) {
    closeCave(rings, places, colors, lights, corners, around);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shape.setAttribute('daylight', new THREE.Float32BufferAttribute(lights, 1));
  shape.setIndex(corners);
  shape.computeVertexNormals();
  return shape;
}

/** The back wall of a closed cave: a half dome from the last ring to a point behind it. */
function closeCave(rings, places, colors, lights, corners, around) {
  const last = rings.at(-1);
  const before = rings.at(-2);
  const length = Math.hypot(last.x - before.x, last.z - before.z);
  const deep = last.width * 0.7;
  const tipIndex = places.length / 3;
  places.push(last.x + ((last.x - before.x) / length) * deep, last.floor + last.roof * 0.35,
    last.z + ((last.z - before.z) / length) * deep);
  colors.push(0.42, 0.37, 0.47);
  lights.push(last.light);
  const ringStart = (rings.length - 1) * (around + 1);
  for (let k = 0; k < around; k += 1) {
    corners.push(ringStart + k, tipIndex, ringStart + k + 1);
  }
  // The floor up to the wall, and both sides between the floor and the wall
  const floorIndex = places.length / 3;
  places.push(last.x + ((last.x - before.x) / length) * deep, last.floor + 0.02,
    last.z + ((last.z - before.z) / length) * deep);
  colors.push(0.5, 0.43, 0.35);
  lights.push(last.light);
  corners.push(ringStart, ringStart + around, floorIndex);
  corners.push(ringStart, floorIndex, tipIndex);
  corners.push(ringStart + around, tipIndex, floorIndex);
}

/** The light of the lantern for the cave shader: where it is and how bright, see game.js. */
const caveLantern = { place: { value: new THREE.Vector3() }, strength: { value: 0 } };

/** Deep in a cave only the lantern gives light: the light of the sun is dimmed there. */
function makeCaveMaterial() {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lanternPlace = caveLantern.place;
    shader.uniforms.lanternStrength = caveLantern.strength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float daylight;
        varying vec3 cavePlace;
        varying float caveDaylight;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        cavePlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
        caveDaylight = daylight;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 lanternPlace;
        uniform float lanternStrength;
        varying vec3 cavePlace;
        varying float caveDaylight;
        ${CRAYON_SHADER}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= crayonStrokes(cavePlace);`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float glow = lanternStrength * smoothstep(26.0, 6.0, distance(cavePlace, lanternPlace));
        gl_FragColor.rgb *= max(caveDaylight, glow);`);
  };
  return material;
}

/** The rock face around a cave opening: rough rock that leans back into the mountain, with the
    opening as an arch in it. Its inner edge is the first ring of the tunnel, its outer edge lies
    below the ground, so that it grows out of the mountain. */
function addCaveMouth(surface, cave, atEnd, seed) {
  const { points, floors } = withPortals(cave);
  const [x, z, width, roof] = atEnd ? points.at(-1) : points[0];
  const [nextX, nextZ] = atEnd ? points.at(-2) : points[1];
  const floor = atEnd ? floors.at(-1) : floors[0];
  const length = Math.hypot(nextX - x, nextZ - z);
  const inX = (nextX - x) / length;             // the direction into the cave
  const inZ = (nextZ - z) / length;
  const sideX = atEnd ? inZ : -inZ;             // as the sides of the tunnel rings
  const sideZ = atEnd ? -inX : inX;
  const ARCH = 20;
  const RINGS = 9;
  const places = [];
  // Smooth noise around the arch: neighbors differ only a little, so that no spikes stand out
  const wobble = (angle, ring, number) => spaceNoise(Math.cos(angle) * 1.5 + number * 7,
    ring * 0.45, Math.sin(angle) * 1.5, seed) - 0.5;
  for (let ring = 0; ring <= RINGS; ring += 1) {
    for (let k = 0; k <= ARCH; k += 1) {
      const angle = Math.PI * (k / ARCH);
      let side = -Math.cos(angle) * width;
      let up = Math.sin(angle) * roof;
      let back = 0;
      if (ring > 0) {
        // Farther out, the rock is wider, higher, rougher and leans back into the mountain
        const out = 1 + ring * 0.4 + 0.35 * wobble(angle, ring, 1) * ring;
        side = -Math.cos(angle) * (width * out + ring * 0.6);
        up = Math.sin(angle) * (roof * out + ring * 0.4) - (1 - Math.sin(angle)) * ring * 0.3;
        back = 0.22 * ring * ring + 2 * wobble(angle, ring, 2) * Math.min(ring, 3) - 0.5;
      }
      // Small bumps and edges in the rock
      if (ring > 0) {
        back += 1.6 * (spaceNoise(side * 0.45, up * 0.45, ring, seed + 5) - 0.5);
      }
      const px = x + sideX * side + inX * back;
      const pz = z + sideZ * side + inZ * back;
      let py = floor + up;
      if (ring >= 1) {
        // Nothing sticks out of the mountain: farther out it lies below the ground
        py = Math.min(py, exactHeight(px, pz) + 1.2 - 0.6 * ring);
      }
      places.push(px, py, pz);
    }
  }
  const corners = [];
  for (let ring = 0; ring < RINGS; ring += 1) {
    for (let k = 0; k < ARCH; k += 1) {
      const a = ring * (ARCH + 1) + k;
      const b = a + ARCH + 1;
      corners.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.setIndex(corners);
  const flat = shape.toNonIndexed();
  flat.computeVertexNormals();
  // Sandstone in the desert, dark rock at the volcano
  const tint = new THREE.Color(1, 1, 1);
  tint.lerp(new THREE.Color(1.25, 0.82, 0.6), desertShare(x, z));
  tint.multiplyScalar(lerp(1, 0.55, smoothstep(VOLCANO.foot, VOLCANO.foot * 0.6,
    Math.hypot(x - VOLCANO.x, z - VOLCANO.z))));
  surface.addShape(flat, (px, py, pz, normal) => stoneColor(px * 0.35, py * 0.35, pz * 0.35,
    normal, seed, 2, 0.5).multiply(tint), SOLID);
}

function buildCaves() {
  const random = createRandom(42);
  const group = new THREE.Group();
  group.name = 'caves';
  const material = makeCaveMaterial();
  for (const cave of CAVES) {
    group.add(new THREE.Mesh(buildCave(cave, random), material));
  }
  // The rock faces around the openings
  const surface = new Surface();
  CAVES.forEach((cave, number) => {
    addCaveMouth(surface, cave, false, 70 + number * 2);
    if (cave.isOpenAtEnd) {
      addCaveMouth(surface, cave, true, 71 + number * 2);
    }
  });
  const mouths = new THREE.Mesh(surface.finish(), new THREE.MeshLambertMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide,
  }));
  mouths.name = 'cave mouths';
  group.add(mouths);
  return group;
}


// ----- The sky -----

/** A large ball around the camera, blue at the top and light at the horizon. In rain it is
    grey, at night dark blue with the moon and stars, and lightning makes it flash. game.js sets
    its uniforms for every picture. */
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
      flash: { value: 0 },
      night: { value: 0 },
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
      uniform float flash;
      uniform float night;
      varying vec3 direction;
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
        color += flash * vec3(0.55, 0.58, 0.7);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(shape, material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  sky.name = 'sky';
  return sky;
}
