/*
 * The water: the sea around the island, the lakes, the river with its waterfall and the pool on
 * the field at the start. Where the water is comes from island.js. Every water surface is lighter
 * where it is shallow, foams at the shore, mirrors the sky and glitters in the sun. The surfaces
 * are flat: their waves are a picture that moves over them in two directions at once.
 */
'use strict';

const WAVE_SIZE = 128;                // pixels along each side of the picture of the waves

/** The height of the waves in their picture. x, y and height from 0 to 1. */
function waveHeight(x, y) {
  return 0.45 * loopNoise(x * 5, y * 3, 5, 3, 91) + 0.28 * loopNoise(x * 9, y * 7, 9, 7, 92)
    + 0.17 * loopNoise(x * 19, y * 15, 19, 15, 93) + 0.1 * loopNoise(x * 37, y * 31, 37, 31, 94);
}

/** Waves. Red and green: how much they rise to the right and upward (128 is level). Blue: their
    height. */
function paintWaves() {
  const pixels = new Uint8Array(WAVE_SIZE * WAVE_SIZE * 4);
  const step = 1 / WAVE_SIZE;
  for (let row = 0; row < WAVE_SIZE; row += 1) {
    for (let column = 0; column < WAVE_SIZE; column += 1) {
      const x = column * step;
      const y = row * step;
      const right = waveHeight(x + step, y) - waveHeight(x - step, y);
      const up = waveHeight(x, y + step) - waveHeight(x, y - step);
      pixels.set([255 * clamp(0.5 + 3 * right, 0, 1), 255 * clamp(0.5 + 3 * up, 0, 1),
        255 * waveHeight(x, y), 255], (row * WAVE_SIZE + column) * 4);
    }
  }
  return makeReliefPicture(pixels, WAVE_SIZE);
}

/** The colors of the water, the waves, the foam, the mirrored sky and the glitter. depth: how
    far the ground is below the surface, negative on land. rush: white water in a fast river, 0 to
    1. flow: in a river how far across and along it, else 0. clear: 1 for the sea, through
    which one sees deep, 0 for the lakes. light: 1 by day, less at night. */
const WATER_COLOR_SHADER = `
  uniform float time;
  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform vec3 sun;
  uniform float light;
  uniform sampler2D wavePicture;
  vec4 waterColor(vec3 place, float depth, float rush, vec2 flow, float clear) {
    // Two layers of waves that move over each other; in a river they move along with it
    bool isRiver = abs(flow.y) + rush > 0.001;
    vec2 spot = isRiver ? vec2(flow.x, flow.y - time * (1.2 + 5.0 * rush)) : place.xz;
    vec3 large = texture2D(wavePicture, spot * 0.035 + time * vec2(0.011, 0.007)).xyz;
    vec3 small = texture2D(wavePicture, spot.yx * 0.11 + time * vec2(-0.02, 0.015)).xyz;
    // From far above one would see how their picture repeats: there they fade, and a third layer
    // of wide soft spots takes over
    float distance = length(cameraPosition - place);
    float near = isRiver ? 1.0 : 1.0 - 0.85 * smoothstep(60.0, 320.0, distance);
    vec2 turned = vec2(0.8 * place.x - 0.6 * place.z, 0.6 * place.x + 0.8 * place.z);
    float wide = texture2D(wavePicture, turned * 0.0047 + time * 0.0008).z - 0.5;
    large = mix(vec3(0.5, 0.5, 0.5 + wide), large, near);
    small = mix(vec3(0.5), small, near);
    vec2 slope = (large.xy - 0.5) * 0.55 + (small.yx - 0.5) * (0.6 + rush);
    vec3 facing = normalize(vec3(-slope.x, 1.0, -slope.y));

    vec3 shallow = vec3(0.3, 0.86, 0.84);
    vec3 deep = vec3(0.04, 0.33, 0.62);
    vec3 color = mix(shallow, deep, smoothstep(0.0, 22.0, depth));
    color *= 0.9 + 0.35 * (large.z - 0.5) + 0.3 * (small.z - 0.5);

    // In shallow water the sun draws a net of light on the ground
    float net = 1.0 - abs(large.z + small.z - 1.0) * 7.0;
    color += vec3(0.2, 0.2, 0.14) * smoothstep(0.2, 1.0, net)
      * (1.0 - smoothstep(0.6, 5.0, depth));

    // Lines of foam run toward the shore and break up
    float foamLine = sin(depth * 5.0 - time * 1.6 + 5.0 * large.z) * 0.5 + 0.5;
    float foam = (1.0 - smoothstep(0.0, 1.6, depth)) * smoothstep(0.6, 0.95, foamLine)
      * smoothstep(0.35, 0.6, small.z);
    float edge = (0.3 + 0.3 * small.z) * mix(0.45, 1.0, clear);
    foam = max(foam, 1.0 - smoothstep(-0.1, edge, depth));

    // White water in a fast river
    float streak = smoothstep(0.35, 0.75, 0.6 * large.z + 0.4 * small.z);
    foam = max(foam, min(1.0, 1.25 * rush * (0.55 + 0.6 * streak)));
    color = mix(color, vec3(0.95, 0.98, 1.0), foam) * light;

    // The sky is mirrored, more where one looks flat over the water
    vec3 view = (cameraPosition - place) / distance;
    float mirror = 0.03 + 0.5 * pow(1.0 - clamp(dot(view, facing), 0.0, 1.0), 4.0);
    vec3 above = mix(fogColor, fogColor * vec3(0.36, 0.62, 0.97),
      smoothstep(-0.1, 0.35, reflect(-view, facing).y));
    color = mix(color, above, mirror * (1.0 - foam));

    // Glitter in the direction of the sun or the moon
    float shine = max(dot(view, reflect(-sun, facing)), 0.0);
    color += vec3(1.0, 0.95, 0.8) * (0.9 * pow(shine, 220.0) + 0.12 * pow(shine, 14.0)) * light;

    // In shallow water one sees the corals, the fish and the ground, which is blue and green
    // itself there, see lookThroughWater() in world.js
    float alpha = mix(mix(0.22, 0.12, clear), 0.93,
      smoothstep(1.5, mix(9.0, 14.0, clear), depth));
    alpha = max(alpha, max(mirror, foam * 0.9));
    float fogAmount = 1.0 - exp(-fogDensity * fogDensity * distance * distance);
    return vec4(mix(color, fogColor, fogAmount), mix(alpha, 1.0, fogAmount));
  }`;

/** The settings that all water surfaces share. */
function waterUniforms(fog) {
  return {
    time: { value: 0 },
    fogColor: { value: fog.color.clone().convertLinearToSRGB() },     // the shader works in sRGB
    fogDensity: { value: fog.density },
    light: { value: 1 },
    wavePicture: { value: paintWaves() },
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

const SEA_REACH = 7000;               // meters of sea in every direction

/** The sea, a square whose middle is always below the camera, see moveWater(). There its
    triangles are small, so that the edge of the water at a boat or a beach is exact. */
function buildSea(uniforms) {
  const shape = new THREE.PlaneGeometry(2, 2, 16, 16);
  shape.rotateX(-Math.PI / 2);
  const points = shape.attributes.position;
  for (let i = 0; i < points.count; i += 1) {
    points.setX(i, SEA_REACH * points.getX(i) ** 3);
    points.setZ(i, SEA_REACH * points.getZ(i) ** 3);
  }
  shape.computeBoundingSphere();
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
        gl_FragColor = waterColor(seaPlace, depth, 0.0, vec2(0.0), 1.0);
      }`,
  });
  const sea = new THREE.Mesh(shape, material);
  sea.renderOrder = 1;          // after the ground and the creatures below the surface
  sea.name = 'sea';
  return sea;
}

/** The shader of lakes, the river and the pool: what it needs comes with every point, see
    addWaterPoint(). */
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
      attribute float shown;
      varying vec3 waterPlace;
      varying float waterDepth;
      varying float waterRush;
      varying vec2 waterFlow;
      varying float waterShown;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        waterPlace = world.xyz;
        waterDepth = depth;
        waterRush = rush;
        waterFlow = flow;
        waterShown = shown;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 waterPlace;
      varying float waterDepth;
      varying float waterRush;
      varying vec2 waterFlow;
      varying float waterShown;
      ${WATER_COLOR_SHADER}
      void main() {
        if (waterDepth < -0.3 || waterShown < 0.0) discard;
        gl_FragColor = waterColor(waterPlace, waterDepth, waterRush, waterFlow, 0.0);
        gl_FragColor.a *= smoothstep(0.0, 1.0, waterShown);
      }`,
  });
}

/** The points of a water surface, still empty. */
function newWaterPoints() {
  return { places: [], depths: [], rushes: [], flows: [], shown: [] };
}

/** Adds a point to a water surface. In the river, rush tells how fast and white the water is
    there, flow is [how far across, how far along the river], and shown is 0 where the river ends
    and lake or sea begin: from there to 1 it fades in. */
function addWaterPoint(points, x, level, z, { rush = 0, flow = [0, 0], shown = 1 } = {}) {
  points.places.push(x, level, z);
  points.depths.push(level - groundHeight(x, z));
  points.rushes.push(rush);
  points.flows.push(...flow);
  points.shown.push(shown);
}

/** A water surface from its points and the triangles between them. Triangles that lie completely
    on land are left out. */
function finishWater({ places, depths, rushes, flows, shown }, corners, material) {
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
  shape.setAttribute('shown', new THREE.Float32BufferAttribute(shown, 1));
  shape.setIndex(kept);
  shape.computeBoundingSphere();
  const mesh = new THREE.Mesh(shape, material);
  mesh.renderOrder = 1;
  return mesh;
}

/** The rings of points of a lake. First some in the middle, as shares of the way to the shore,
    then some along the shore, in meters from it: there they are close together, so that the foam
    follows the shore. */
const MIDDLE_RINGS = [0, 0.25, 0.45, 0.6, 0.72, 0.82];
const SHORE_RINGS = [-13, -9, -6, -4, -2.2, -0.8, 0.6, 2.5, LAKE_EDGE];

/** A lake: rings around its middle out to a little behind its shore. */
function buildLake(lake, material) {
  const AROUND = 108;
  const rings = MIDDLE_RINGS.length + SHORE_RINGS.length;
  const points = newWaterPoints();
  for (let ring = 0; ring < rings; ring += 1) {
    for (let k = 0; k < AROUND; k += 1) {
      const around = (k / AROUND) * Math.PI * 2;
      const shore = lakeShore(lake, Math.atan2(Math.sin(around), Math.cos(around)));
      const isMiddle = ring < MIDDLE_RINGS.length;
      const distance = isMiddle ? shore * MIDDLE_RINGS[ring]
        : shore + SHORE_RINGS[ring - MIDDLE_RINGS.length];
      addWaterPoint(points, lake.x + Math.cos(around) * distance, lake.level,
        lake.z + Math.sin(around) * distance);
    }
  }
  const corners = [];
  for (let ring = 0; ring < rings - 1; ring += 1) {
    for (let k = 0; k < AROUND; k += 1) {
      const a = ring * AROUND + k;
      const b = ring * AROUND + ((k + 1) % AROUND);
      corners.push(a, b, a + AROUND, b, b + AROUND, a + AROUND);
    }
  }
  return finishWater(points, corners, material);
}

/** The river as a band along its middle line, every few meters a row of points across it. It
    ends at the lakes and where it meets the sea. */
function buildRiver(material) {
  const points = newWaterPoints();
  const corners = [];
  let before = null;                          // the first point of the row before
  let along = 0;
  for (let i = 0; i < RIVER.length - 1; i += 1) {
    const [ax, az, aLevel] = RIVER[i];
    const [bx, bz, bLevel] = RIVER[i + 1];
    const length = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.round(length / 3));
    const rush = smoothstep(0.08, 0.5, Math.abs(aLevel - bLevel) / length);
    const sideX = -(bz - az) / length;
    const sideZ = (bx - ax) / length;
    for (let step = 0; step < steps; step += 1) {
      const part = step / steps;
      const x = lerp(ax, bx, part);
      const z = lerp(az, bz, part);
      const level = lerp(aLevel, bLevel, part);
      if (level < 0.1 || outsideOfLakes(x, z) < -12) {
        before = null;
        continue;
      }
      // Closer together near its two shores, so that the foam follows them
      const half = riverAt(x, z).width / 2;
      const places = [-half - 3, -half - 0.6, 1 - half, 2.5 - half, 0, half - 2.5, half - 1,
        half + 0.6, half + 3];
      const first = points.depths.length;
      for (const across of places) {
        const px = x + sideX * across;
        const pz = z + sideZ * across;
        const shown = Math.min(outsideOfLakes(px, pz) - LAKE_EDGE + 1, 1.5 * (level - 0.15));
        addWaterPoint(points, px, level, pz, { rush, flow: [across, along + part * length],
          shown });
      }
      for (let k = 0; k < places.length - 1 && before !== null; k += 1) {
        const a = before + k;
        const b = first + k;
        corners.push(a, b, a + 1, a + 1, b, b + 1);
      }
      before = first;
    }
    along += length;
  }
  const river = finishWater(points, corners, material);
  river.name = 'river';
  return river;
}

/** The pool on the field: a square of points at the height of its water. */
function buildPool(material) {
  const pool = SHOWCASE_POOL;
  const columns = Math.ceil((pool.halfWidth * 2 + 8) / 2);
  const rows = Math.ceil((pool.halfLength * 2 + 8) / 2);
  const points = newWaterPoints();
  const corners = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      addWaterPoint(points, pool.x - pool.halfWidth - 4 + column * 2, pool.level,
        pool.z - pool.halfLength - 4 + row * 2);
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        corners.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  return finishWater(points, corners, material);
}

/** All water together. Its uniforms and the sea are in userData, see moveWater(). */
function buildWater(fog) {
  const uniforms = waterUniforms(fog);
  const group = new THREE.Group();
  group.name = 'water';
  const material = makeInlandWaterMaterial(uniforms);
  const sea = buildSea(uniforms);
  group.add(sea);
  for (const lake of LAKES) {
    group.add(buildLake(lake, material));
  }
  group.add(buildRiver(material), buildPool(material));
  Object.assign(group.userData, { uniforms, sea });
  return group;
}

/** For every picture: the waves go on, and the sea stays below the camera. */
function moveWater(water, time, eye) {
  water.userData.uniforms.time.value = time;
  water.userData.sea.position.set(eye.x, 0, eye.z);
}
