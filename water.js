/*
 * The water: the sea around the island, the lakes, the river with its waterfall and the pool on
 * the field at the start. Where the water is comes from island.js. Every water surface is lighter
 * where it is shallow, foams at the shore and glitters in the sun.
 */
'use strict';

/** The colors of the water, the waves, the foam and the glitter. depth: how far the ground is
    below the surface, negative on land. rush: white water in a fast river, 0 to 1. */
const WATER_COLOR_SHADER = `
  uniform float time;
  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform vec3 sun;
  vec4 waterColor(vec3 place, float depth, float rush, vec2 flow) {
    vec3 shallow = vec3(0.35, 0.85, 0.82);
    vec3 deep = vec3(0.05, 0.36, 0.66);
    vec3 color = mix(shallow, deep, smoothstep(0.0, 22.0, depth));

    // Waves as moving lines, and foam where the water is shallow
    float wave = sin(place.x * 0.09 + time * 1.3) * sin(place.z * 0.07 - time * 0.9);
    color += 0.035 * wave;
    float foamLine = sin(depth * 5.0 - time * 2.2) * 0.5 + 0.5;
    float foam = smoothstep(1.6, 0.0, depth) * smoothstep(0.55, 0.95, foamLine);
    color = mix(color, vec3(0.97, 0.99, 1.0), foam + smoothstep(0.25, -0.2, depth));

    // A river flows: streaks move along it, white where it rushes
    float streak = sin(flow.y * 0.55 - time * (2.0 + 6.0 * rush) + 2.0 * sin(flow.x * 0.7));
    color += (0.04 + 0.1 * rush) * streak * step(0.001, abs(flow.y) + rush);
    color = mix(color, vec3(0.95, 0.98, 1.0), rush * (0.55 + 0.35 * streak));

    // Glitter in the direction of the sun
    vec3 view = normalize(cameraPosition - place);
    vec3 shine = reflect(-sun, vec3(0.03 * wave, 1.0, 0.03 * wave));
    color += 0.35 * pow(max(dot(view, shine), 0.0), 60.0);

    float alpha = mix(0.55, 0.92, smoothstep(0.0, 8.0, depth));
    alpha = max(alpha, rush * 0.9);
    float distance = length(cameraPosition - place);
    float fogAmount = 1.0 - exp(-fogDensity * fogDensity * distance * distance);
    return vec4(mix(color, fogColor, fogAmount), mix(alpha, 1.0, fogAmount));
  }`;

/** The settings that all water surfaces share. */
function waterUniforms(fog) {
  return {
    time: { value: 0 },
    fogColor: { value: fog.color.clone().convertLinearToSRGB() },     // the shader works in sRGB
    fogDensity: { value: fog.density },
    sun: { value: new THREE.Vector3(0.4, 0.75, 0.3).normalize() },
  };
}

/** A picture of the heights of the island, for the sea: there it gets lighter and foams. */
function buildHeightPicture() {
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const x = ((column + 0.5) / size - 0.5) * GROUND_SIZE;
      const z = ((row + 0.5) / size - 0.5) * GROUND_SIZE;
      const depth = clamp(-groundHeight(x, z), -10, 40);   // below the surface of the sea
      const value = Math.round(((depth + 10) / 50) * 255);
      data.set([value, value, value, 255], (row * size + column) * 4);
    }
  }
  const picture = new THREE.DataTexture(data, size, size);
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearFilter;
  picture.needsUpdate = true;
  return picture;
}

function buildSea(uniforms) {
  const shape = new THREE.PlaneGeometry(14000, 14000, 1, 1);
  shape.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...uniforms, heights: { value: buildHeightPicture() },
      groundSize: { value: GROUND_SIZE } },
    vertexShader: `
      varying vec3 seaPlace;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        seaPlace = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D heights;
      uniform float groundSize;
      varying vec3 seaPlace;
      ${WATER_COLOR_SHADER}
      void main() {
        vec2 spot = seaPlace.xz / groundSize + 0.5;
        float depth = 40.0;
        if (spot.x > 0.0 && spot.x < 1.0 && spot.y > 0.0 && spot.y < 1.0) {
          depth = texture2D(heights, spot).r * 50.0 - 10.0;
        }
        if (depth < -0.3) discard;                    // land
        gl_FragColor = waterColor(seaPlace, depth, 0.0, vec2(0.0));
      }`,
  });
  const sea = new THREE.Mesh(shape, material);
  sea.renderOrder = 1;          // after the ground and the creatures below the surface
  sea.name = 'sea';
  return sea;
}

/** The shader of lakes, the river and the pool: depth, rush and flow come with every point. */
function makeInlandWaterMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,               // the river band is turned either way
    uniforms,
    vertexShader: `
      attribute float depth;
      attribute float rush;
      attribute vec2 flow;
      varying vec3 waterPlace;
      varying float waterDepth;
      varying float waterRush;
      varying vec2 waterFlow;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        waterPlace = world.xyz;
        waterDepth = depth;
        waterRush = rush;
        waterFlow = flow;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 waterPlace;
      varying float waterDepth;
      varying float waterRush;
      varying vec2 waterFlow;
      ${WATER_COLOR_SHADER}
      void main() {
        if (waterDepth < -0.3) discard;               // land
        gl_FragColor = waterColor(waterPlace, waterDepth, waterRush, waterFlow);
      }`,
  });
}

/** A water surface from points [x, y, z] and their depth, rush and flow, and the triangles
    between them. Triangles that lie completely on land are left out. */
function finishWater(places, depths, rushes, flows, corners, material) {
  const kept = [];
  for (let k = 0; k < corners.length; k += 3) {
    const [a, b, c] = [corners[k], corners[k + 1], corners[k + 2]];
    if (Math.max(depths[a], depths[b], depths[c]) > -0.5) {
      kept.push(a, b, c);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.setAttribute('depth', new THREE.Float32BufferAttribute(depths, 1));
  shape.setAttribute('rush', new THREE.Float32BufferAttribute(rushes, 1));
  shape.setAttribute('flow', new THREE.Float32BufferAttribute(flows, 2));
  shape.setIndex(kept);
  shape.computeBoundingSphere();
  const mesh = new THREE.Mesh(shape, material);
  mesh.renderOrder = 1;
  return mesh;
}

/** A lake: rings around its middle out to beyond the shore, at the height of its water. */
function buildLake(lake, material) {
  const RINGS = 24;
  const AROUND = 72;
  const reach = lake.radius * 1.3 + 8;
  const places = [];
  const depths = [];
  const corners = [];
  for (let ring = 0; ring <= RINGS; ring += 1) {
    const distance = reach * Math.sqrt(ring / RINGS);
    const count = ring === 0 ? 1 : AROUND;
    for (let k = 0; k < count; k += 1) {
      const around = (k / AROUND) * Math.PI * 2;
      const x = lake.x + Math.cos(around) * distance;
      const z = lake.z + Math.sin(around) * distance;
      places.push(x, lake.level, z);
      depths.push(lake.level - groundHeight(x, z));
    }
  }
  const pointOf = (ring, k) => (ring === 0 ? 0 : 1 + (ring - 1) * AROUND + (k % AROUND));
  for (let ring = 0; ring < RINGS; ring += 1) {
    for (let k = 0; k < AROUND; k += 1) {
      if (ring === 0) {
        corners.push(0, pointOf(1, k + 1), pointOf(1, k));
      } else {
        const a = pointOf(ring, k);
        const b = pointOf(ring, k + 1);
        const c = pointOf(ring + 1, k);
        const d = pointOf(ring + 1, k + 1);
        corners.push(a, b, c, b, d, c);
      }
    }
  }
  const count = depths.length;
  return finishWater(places, depths, new Array(count).fill(0), new Array(count * 2).fill(0),
    corners, material);
}

/** The river as a band along its middle line, every few meters a row of points across it. It
    leaves out the parts in the lakes and ends where it meets the sea. */
function buildRiver(material) {
  const ACROSS = 7;
  const places = [];
  const depths = [];
  const rushes = [];
  const flows = [];
  const corners = [];
  let rows = 0;
  let along = 0;
  let isRowBefore = false;
  for (let i = 0; i < RIVER.length - 1; i += 1) {
    const [ax, az, aLevel] = RIVER[i];
    const [bx, bz, bLevel] = RIVER[i + 1];
    const length = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.round(length / 3));
    const fall = Math.abs(aLevel - bLevel) / length;
    for (let step = 0; step < steps; step += 1) {
      const part = step / steps;
      const x = lerp(ax, bx, part);
      const z = lerp(az, bz, part);
      const level = lerp(aLevel, bLevel, part);
      const river = riverAt(x, z);
      const isWater = lakeAt(x, z) === null && level > 0.15 && river !== null;
      if (!isWater) {
        isRowBefore = false;
        continue;
      }
      const half = river.width / 2 + 4;
      const sideX = -(bz - az) / length;
      const sideZ = (bx - ax) / length;
      for (let k = 0; k < ACROSS; k += 1) {
        const across = (k / (ACROSS - 1) - 0.5) * 2 * half;
        const px = x + sideX * across;
        const pz = z + sideZ * across;
        places.push(px, level, pz);
        depths.push(level - groundHeight(px, pz));
        rushes.push(smoothstep(0.08, 0.5, fall));
        flows.push(across, along + part * length);
      }
      if (isRowBefore) {
        const first = (rows - 1) * ACROSS;
        for (let k = 0; k < ACROSS - 1; k += 1) {
          const a = first + k;
          const b = a + ACROSS;
          corners.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      rows += 1;
      isRowBefore = true;
    }
    along += length;
  }
  const river = finishWater(places, depths, rushes, flows, corners, material);
  river.name = 'river';
  return river;
}

/** The pool on the field: a square of points at the height of its water. */
function buildPool(material) {
  const pool = SHOWCASE_POOL;
  const columns = Math.ceil((pool.halfWidth * 2 + 8) / 2);
  const rows = Math.ceil((pool.halfLength * 2 + 8) / 2);
  const places = [];
  const depths = [];
  const corners = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const x = pool.x - pool.halfWidth - 4 + column * 2;
      const z = pool.z - pool.halfLength - 4 + row * 2;
      places.push(x, pool.level, z);
      depths.push(pool.level - groundHeight(x, z));
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        corners.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const count = depths.length;
  return finishWater(places, depths, new Array(count).fill(0), new Array(count * 2).fill(0),
    corners, material);
}

/** All water together. Its uniforms are in userData, so that the waves can move. */
function buildWater(fog) {
  const uniforms = waterUniforms(fog);
  const group = new THREE.Group();
  group.name = 'water';
  const material = makeInlandWaterMaterial(uniforms);
  group.add(buildSea(uniforms));
  for (const lake of LAKES) {
    group.add(buildLake(lake, material));
  }
  group.add(buildRiver(material), buildPool(material));
  group.userData.uniforms = uniforms;
  return group;
}
