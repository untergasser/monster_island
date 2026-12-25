/*
 * The volcano breaks out from time to time: the lava in the crater rises up to its rim and flows
 * down the slopes in streams, a column of ash stands above it, and glowing lumps fly in high arcs
 * onto the slopes around it. Streams and lumps glow for a while, cool down, and at last sink into
 * the ground. While the lumps lie there, one cannot walk through them. Between the eruptions a
 * little steam rises from the crater.
 * Lava burns the player: at once, and again every ten seconds. In the tunnel to the crater she is
 * safe, the lava does not flow into it, it only stands in its opening like a wall.
 */
'use strict';

const FIRST_ERUPTION = 50;            // seconds after the start
const ERUPTION_PAUSE = [100, 190];    // seconds between eruptions: from, to
const ERUPTION_LENGTH = 18;
const LUMP_GRAVITY = 9.81;
const MAX_LUMPS = 90;
const MAX_ASH = 130;                  // puffs in the column of ash above the crater
const MAX_SMOKE = 300;                // puffs of steam, behind the lumps and where they land
const MAX_FLAMES = 50;
const LUMP_GLOW = 14;                 // seconds that a lump glows after it has landed
const LUMP_LIFE = 75;                 // seconds until it has sunk into the ground
const LAVA_RISE = 9;                  // seconds until the lava has risen to the rim ...
const LAVA_FALL = 14;                 // ... and until it has sunk again after the eruption
const LAVA_TOP = 288;                 // meters: the rim is a little higher everywhere
const LAVA_DOME = 8;                  // so much higher it is in the middle: one sees it from below
const LAVA_WARNING = 6;               // seconds before an eruption the ground in the crater shakes
const BURN_PAUSE = 10;                // seconds: so often lava costs a heart while one touches it

// The streams of lava on the slopes
const STREAM_COUNT = 6;
const STREAM_LENGTH = 220;            // meters: so far one flows at most ...
const STREAM_SPEED = 16;              // ... so many meters in a second ...
const STREAM_STEP = 4;                // ... and so far apart are the places of its way
const STREAM_HOT = 10;                // seconds after the eruption it still burns
const STREAM_COOL = 15;               // seconds after the eruption it is dark all over
const STREAM_SINK = 22;               // then it sinks into the ground, as what was defeated does
const STREAM_SINK_TIME = 4;
/** Across a stream: how far to the side of its middle, as a share of its half width, how high
    above the ground, and how cold it is there. */
const STREAM_ACROSS = [[-1, 0.1, 0.8], [-0.6, 0.45, 0.25], [0, 0.65, 0.05], [0.6, 0.45, 0.25],
  [1, 0.1, 0.8]];

const volcanoRandom = createRandom(555);

/** Lava lumps glow by themselves: the hotter, the brighter and more orange. Their cracks glow
    longest. */
function makeLumpMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockPicture = { value: ROCK_PICTURE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float heat;
        varying float glow;
        varying vec3 lumpSpot;
        varying vec3 lumpFacing;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        glow = heat;
        lumpSpot = position;
        lumpFacing = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float glow;
        varying vec3 lumpSpot;
        varying vec3 lumpFacing;
        ${ROCK_SHADER}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float high = rockRelief(lumpSpot * 0.45, normalize(lumpFacing)).w;
        diffuseColor.rgb *= 0.5 + high;
        float heatHere = clamp(glow * 1.5 - 0.9 * high * (1.0 - glow * 0.6), 0.0, 1.0);
        totalEmissiveRadiance += vec3(1.0, 0.2, 0.02) * heatHere * 1.6
          + vec3(1.0, 0.75, 0.3) * max(heatHere - 0.55, 0.0) * 2.2;`);
  };
  return material;
}

/** A rough lump of dark rock, about radius 1. */
function buildLumpShape() {
  const surface = new Surface();
  addStone(surface, { place: [0, 0, 0], size: [1, 0.8, 1], detail: 2, rough: 0.6, seed: 61,
    color: '#5b5350', lowest: -1 });
  return surface.finish();
}

/** Smoke, steam and ash: squares that always face the camera, each with a soft cloud on it. A
    puff has a color, a turn, and a strength from 0 (invisible) to 1. */
function makeSmokeMaterial() {
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockPicture = { value: ROCK_PICTURE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 look;
        varying vec2 puffSpot;
        varying vec2 puffPart;
        varying float puffUp;
        varying float puffStrength;`)
      .replace('#include <project_vertex>', `
        float c = cos(look.x);
        float s = sin(look.x);
        vec2 corner = vec2(c * position.x - s * position.y, s * position.x + c * position.y);
        vec4 mvPosition = viewMatrix * modelMatrix * vec4(instanceMatrix[3].xyz, 1.0);
        mvPosition.xy += corner * length(instanceMatrix[0].xyz);
        gl_Position = projectionMatrix * mvPosition;
        puffSpot = position.xy;
        puffPart = position.xy * 0.2 + look.x * vec2(0.37, 0.61);
        puffUp = corner.y;
        puffStrength = look.y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D rockPicture;
        varying vec2 puffSpot;
        varying vec2 puffPart;
        varying float puffUp;
        varying float puffStrength;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float cloud = 0.6 * texture2D(rockPicture, puffPart).a
          + 0.4 * texture2D(rockPicture, puffPart * 2.9 + 0.4).a;
        // Soft and uneven at its edge, a little brighter above and on its humps
        float inside = 0.95 - length(puffSpot) + 1.9 * (cloud - 0.55);
        diffuseColor.a = puffStrength * smoothstep(0.02, 0.36, inside)
          * (1.0 - smoothstep(0.8, 1.0, length(puffSpot)));
        diffuseColor.rgb *= 0.76 + 0.2 * puffUp + 1.3 * (cloud - 0.5);`);
  };
  return material;
}

function buildSmoke() {
  const count = MAX_ASH + MAX_SMOKE;
  const smoke = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), makeSmokeMaterial(), count);
  smoke.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  smoke.geometry.setAttribute('look', new THREE.InstancedBufferAttribute(
    new Float32Array(count * 2), 2));
  smoke.frustumCulled = false;
  smoke.count = 0;
  smoke.renderOrder = 2;                  // after the water
  return smoke;
}

/** A tongue of fire, about 1 wide and 3 high: bright at the bottom, red at its tip. */
function buildFlameShape() {
  const surface = new Surface();
  const rings = [];
  for (const [up, wide, green, blue] of [[-0.8, 0.1, 1, 1], [-0.5, 0.75, 1, 1], [0, 1, 0.95, 0.8],
    [0.6, 0.78, 0.7, 0.3], [1.3, 0.42, 0.45, 0.1], [2.2, 0.02, 0.25, 0.05]]) {
    const ring = [];
    for (let side = 0; side < 9; side += 1) {
      const angle = (side / 9) * Math.PI * 2 + up * 0.7;               // twisted
      const out = wide * (0.85 + 0.3 * hash(side, 1, 3));
      ring.push(surface.addPoint([Math.cos(angle) * out + 0.12 * Math.sin(up * 2.5), up,
        Math.sin(angle) * out], UP, new THREE.Color(1, green, blue), SOLID));
    }
    rings.push(ring);
  }
  for (let row = 0; row < rings.length - 1; row += 1) {
    for (let side = 0; side < 9; side += 1) {
      const next = (side + 1) % 9;
      surface.addSquare(rings[row][side], rings[row + 1][side], rings[row + 1][next],
        rings[row][next]);
    }
  }
  return surface.finish();
}

// ----- The rising lava -----

/** Where the tunnel opens into the crater, under its arch of stones, and the direction outward. */
function tunnelMouth() {
  const { points } = CAVES.find((cave) => cave.name === 'Tunnel zum Vulkan');
  const [x, z] = points.at(-1);
  const [beforeX, beforeZ] = points.at(-2);
  const length = Math.hypot(x - beforeX, z - beforeZ);
  const [outX, outZ] = [(x - beforeX) / length, (z - beforeZ) / length];
  return { x: x + outX, z: z + outZ, outX, outZ };
}

const TUNNEL_MOUTH = tunnelMouth();

/** A round surface of lava, 1 high in its middle and 0 at its edge. */
function buildLavaDisc(radius) {
  const RINGS = 8;
  const SIDES = 64;
  const places = [];
  const cooling = [];
  const corners = [];
  for (let ring = 0; ring <= RINGS; ring += 1) {
    const out = ring / RINGS;
    for (let side = 0; side < SIDES; side += 1) {
      const around = (side / SIDES) * Math.PI * 2;
      places.push(Math.cos(around) * out * radius, 1 - out * out, Math.sin(around) * out * radius);
      cooling.push(0.5 * out);
      if (ring < RINGS) {
        const next = (side + 1) % SIDES;
        const [a, b] = [ring * SIDES + side, ring * SIDES + next];
        corners.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    }
  }
  const disc = new THREE.BufferGeometry();
  disc.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  disc.setAttribute('cooling', new THREE.Float32BufferAttribute(cooling, 1));
  disc.setIndex(corners);
  return disc;
}

/** The lava that rises in the crater, and the wall of lava in the opening of the tunnel. */
function buildRisingLava() {
  const material = makeLavaMaterial();                                       // see nature.js
  const surface = new THREE.Mesh(buildLavaDisc(VOLCANO.craterRadius), material);
  const wall = new THREE.Mesh(buildLavaDisc(8), material);
  wall.scale.y = 0.3;
  // It stands upright and looks into the tunnel
  wall.rotation.set(Math.PI / 2, Math.atan2(-TUNNEL_MOUTH.outX, -TUNNEL_MOUTH.outZ), 0, 'YXZ');
  surface.visible = false;
  wall.visible = false;
  return { surface, wall };
}

/** How far the crater reaches at a height: down there it is narrower. */
function craterWidth(height) {
  const share = clamp((height - VOLCANO.floor) / (VOLCANO.rim - VOLCANO.floor), 0, 1);
  const along = 0.5 - Math.sin(Math.asin(1 - 2 * share) / 3);                // smoothstep, backward
  return VOLCANO.craterRadius - 45 * (1 - along);
}

/** During an eruption the lava rises from the floor of the crater to its rim, then it sinks. */
function moveLava(data, seconds) {
  const isErupting = data.eruptionLeft > 0;
  data.lava = approach(data.lava, isErupting ? 1 : 0,
    seconds / (isErupting ? LAVA_RISE : LAVA_FALL));
  const { surface, wall } = data;
  surface.visible = data.lava > 0;
  wall.visible = data.lava > 0;
  if (data.lava === 0) {
    craterLava.level = -Infinity;
    return;
  }
  const height = lerp(VOLCANO.floor, LAVA_TOP, smoothstep(0, 1, data.lava));
  Object.assign(craterLava, { level: height, dome: LAVA_DOME * data.lava });
  const wide = (craterWidth(height) + 2) / VOLCANO.craterRadius;
  surface.scale.set(wide, craterLava.dome, wide);
  surface.position.set(VOLCANO.x, height, VOLCANO.z);
  // The wall in the tunnel comes up from the ground, until it fills the opening
  const { x, z } = TUNNEL_MOUTH;
  wall.position.set(x, Math.min(height, VOLCANO.floor + 7) - 8, z);
}

/** How many meters a place in the tunnel is beyond the wall of lava in its opening, negative
    before it. Without a wall it is never beyond it. */
function beyondLavaWall(x, z) {
  const dx = x - TUNNEL_MOUTH.x;
  const dz = z - TUNNEL_MOUTH.z;
  const isThere = craterLava.level > VOLCANO.floor + 0.3 && Math.hypot(dx, dz) < 12;
  return isThere ? dx * TUNNEL_MOUTH.outX + dz * TUNNEL_MOUTH.outZ : -Infinity;
}

/** Before an eruption the ground shakes, and who is in the crater or on the slopes is warned. */
function warnOfEruption(data, time) {
  const isSoon = data.eruptionLeft <= 0 && data.nextEruption - time < LAVA_WARNING;
  const distance = Math.hypot(player.x - VOLCANO.x, player.z - VOLCANO.z);
  const isNear = distance < VOLCANO.craterRadius + STREAM_LENGTH && player.cave === null
    && player.plane === null;
  if (!isSoon || !isNear || !game.isRunning) {
    return;
  }
  data.shake = Math.max(data.shake, 0.22);
  if (data.warnedOf !== data.eruptions) {
    data.warnedOf = data.eruptions;
    if (distance < VOLCANO.craterRadius) {
      showPlaceName('Der Vulkan bricht gleich aus: Schnell in den Tunnel!');
    } else {
      showPlaceName('Der Vulkan bricht gleich aus: Vorsicht, Lava am Hang!');
    }
  }
}


// ----- The streams of lava on the slopes -----

/** The way of a stream: over the rim of the crater at an angle, then always downhill, a little
    meandering, until the ground gets flat or it comes near one of the others. [[x, z], ...] */
function findStreamPath(angle, others) {
  const outX = Math.cos(angle);
  const outZ = Math.sin(angle);
  // It begins just inside of the rim, so that it comes out of the lava in the crater
  const path = [-8, -3, 2].map((beyond) => [VOLCANO.x + outX * (VOLCANO.craterRadius + beyond),
    VOLCANO.z + outZ * (VOLCANO.craterRadius + beyond)]);
  let wayX = outX;
  let wayZ = outZ;
  while (path.length * STREAM_STEP < STREAM_LENGTH) {
    const [x, z] = path.at(-1);
    const slopeX = (groundHeight(x + 3, z) - groundHeight(x - 3, z)) / 6;
    const slopeZ = (groundHeight(x, z + 3) - groundHeight(x, z - 3)) / 6;
    const steep = Math.hypot(slopeX, slopeZ);
    if (steep < 0.12) {
      break;
    }
    const bend = 0.25 * Math.sin(path.length * 0.6 + angle * 5);
    const nextWayX = 0.5 * wayX - 0.5 * (slopeX / steep) - bend * wayZ;
    const nextWayZ = 0.5 * wayZ - 0.5 * (slopeZ / steep) + bend * wayX;
    const long = Math.hypot(nextWayX, nextWayZ);
    wayX = nextWayX / long;
    wayZ = nextWayZ / long;
    const next = [x + wayX * STREAM_STEP, z + wayZ * STREAM_STEP];
    const isAtOther = others.some((other) => other.some(([otherX, otherZ]) =>
      Math.hypot(next[0] - otherX, next[1] - otherZ) < 11));
    if (isAtOther) {
      break;
    }
    path.push(next);
  }
  return path;
}

/** The ways of all streams, around the volcano. None comes near a cave, where it could flow in. */
function findStreamPaths() {
  const paths = [];
  for (let k = 0; k < STREAM_COUNT; k += 1) {
    for (const offset of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45]) {
      const angle = 0.35 + (k / STREAM_COUNT) * Math.PI * 2 + offset;
      const path = findStreamPath(angle, paths);
      const isAtCave = path.some(([x, z]) => FLAT_PLACES.some((flat) =>
        Math.hypot(x - flat.x, z - flat.z) < flat.radius + 40));
      if (!isAtCave && path.length * STREAM_STEP > 80) {
        paths.push(path);
        break;
      }
    }
  }
  return paths;
}

/** The places of a way with all that is needed to draw a stream there: how far along the stream
    they are, the direction across it, its half width, and the height of the ground. */
function findStreamPlaces(path, number) {
  let along = 0;
  return path.map(([x, z], i) => {
    const [beforeX, beforeZ] = path[Math.max(0, i - 1)];
    const [afterX, afterZ] = path[Math.min(path.length - 1, i + 1)];
    const long = Math.hypot(afterX - beforeX, afterZ - beforeZ);
    const sideX = -(afterZ - beforeZ) / long;
    const sideZ = (afterX - beforeX) / long;
    along += Math.hypot(x - beforeX, z - beforeZ);
    const half = lerp(2, 4.5, smoothstep(0, 60, along)) * (0.8 + 0.4 * hash(i, number, 5));
    const heights = STREAM_ACROSS.map(([side, lift]) =>
      surfaceHeight(x + sideX * side * half, z + sideZ * side * half) + lift);
    return { x, z, along, sideX, sideZ, half, heights, ground: surfaceHeight(x, z) };
  });
}

/** All streams in one shape, and their lava. They are not there until the volcano breaks out. */
function buildStreams() {
  const streams = findStreamPaths().map(findStreamPlaces);
  const count = streams.flat().length * STREAM_ACROSS.length;
  const places = new Float32Array(count * 3);
  const cooling = new Float32Array(count);
  const corners = [];
  let first = 0;
  for (const stream of streams) {
    for (let i = 0; i < stream.length; i += 1) {
      for (const [across, [side, lift, cold]] of STREAM_ACROSS.entries()) {
        const point = first + i * STREAM_ACROSS.length + across;
        const place = stream[i];
        places.set([place.x + place.sideX * side * place.half, place.heights[across],
          place.z + place.sideZ * side * place.half], point * 3);
        cooling[point] = cold;
        if (i + 1 < stream.length && across + 1 < STREAM_ACROSS.length) {
          corners.push(point, point + STREAM_ACROSS.length, point + 1, point + 1,
            point + STREAM_ACROSS.length, point + STREAM_ACROSS.length + 1);
        }
      }
    }
    first += stream.length * STREAM_ACROSS.length;
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(places, 3));
  shape.setAttribute('cooling', new THREE.BufferAttribute(cooling, 1));
  shape.setIndex(corners);
  shape.computeBoundingSphere();             // of the whole streams, later they are only shorter
  const material = makeLavaMaterial(true);                                   // see nature.js
  material.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(shape, material);
  mesh.visible = false;
  return { mesh, streams, flow: 0, after: 0 };
}

/** The streams as far as they have flowed: their tips are round, what is beyond them is folded
    away. Once the eruption is over, they get cold, and at last they sink into the ground. */
function shapeStreams({ mesh, streams, flow, after }) {
  const { position, cooling } = mesh.geometry.attributes;
  const sunk = clamp((after - STREAM_SINK) / STREAM_SINK_TIME, 0, 1);
  const colder = smoothstep(0, STREAM_COOL, after);
  let point = 0;
  for (const stream of streams) {
    let tip = stream[0];
    for (const place of stream) {
      const isThere = place.along <= flow;
      if (isThere) {
        tip = place;
      }
      const wide = isThere ? Math.sqrt(clamp((flow - place.along) / 10, 0.04, 1)) : 0;
      STREAM_ACROSS.forEach(([side, , cold], across) => {
        const from = isThere ? place : tip;
        position.setXYZ(point, from.x + from.sideX * side * from.half * wide,
          (isThere ? from.heights[across] : from.ground) - 2 * sunk,
          from.z + from.sideZ * side * from.half * wide);
        cooling.setX(point, lerp(cold, 1.15, colder));
        point += 1;
      });
    }
  }
  position.needsUpdate = true;
  cooling.needsUpdate = true;
}

/** While the lava stands at the rim, the streams flow. After the eruption they creep on for a
    moment, then they get cold and sink away. */
function moveStreams(data, seconds) {
  const { streams } = data;
  if (data.eruptionLeft > 0 && data.lava > 0.75) {
    if (streams.after > 0) {
      streams.flow = 0;                      // a new eruption while the old ones are still there
      streams.after = 0;
    }
    streams.flow += STREAM_SPEED * seconds;
  } else if (streams.flow > 0) {
    streams.after += seconds;
    if (streams.after < 3) {
      streams.flow += STREAM_SPEED * seconds;
    }
    if (streams.after > STREAM_SINK + STREAM_SINK_TIME) {
      streams.flow = 0;
      streams.after = 0;
    }
  }
  streams.mesh.visible = streams.flow > 0;
  if (streams.mesh.visible) {
    shapeStreams(streams);
  }
}

/** Is there glowing lava of a stream at this place? Its cold edges and its tip do not count. */
function isOnStream(x, y, z) {
  const { streams, flow, after } = volcano.userData.streams;
  if (flow === 0 || after > STREAM_HOT) {
    return false;
  }
  return streams.some((stream) => stream.some((place, i) => {
    if (i === 0 || place.along > flow - 2) {
      return false;
    }
    const before = stream[i - 1];
    const dx = place.x - before.x;
    const dz = place.z - before.z;
    const part = clamp(((x - before.x) * dx + (z - before.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const away = Math.hypot(x - before.x - dx * part, z - before.z - dz * part);
    return away < 0.8 * place.half && y < lerp(before.ground, place.ground, part) + 1.2;
  }));
}

/** Does the player touch lava: the lava in the crater, the wall of it in the tunnel, a pool on the
    floor, a stream on the slopes or a lump that still glows? */
function touchesLava() {
  const { x, y, z } = player;
  if (player.cave !== null) {
    return beyondLavaWall(x, z) > -0.9;
  }
  if (y < lavaLevel(x, z) - 0.2 || (y < VOLCANO.floor + 0.6 && isOnLavaPool(x, z))
      || isOnStream(x, y, z)) {
    return true;
  }
  return volcano.userData.lumpList.some((lump) => lump.landed >= 0 && lump.landed < LUMP_GLOW
    && Math.hypot(x - lump.x, z - lump.z) < lump.size * 1.05 + BODY_RADIUS + 0.15
    && y < lump.y + lump.size * 0.8 + 0.2);
}

/** For every picture: lava costs a heart at once, and then one every ten seconds. */
function burnInLava(time) {
  if (!isPlayerThere() || time < player.burnsAgainAt || !touchesLava()) {
    return;
  }
  player.burnsAgainAt = time + BURN_PAUSE;
  addSparks('fire', player.x, player.y + 0.5, player.z, 18, 2.5);
  hitPlayer(time, 'lava');
}


// ----- The whole volcano -----

function buildVolcano() {
  const group = new THREE.Group();
  group.name = 'volcano';
  const lumps = new THREE.InstancedMesh(buildLumpShape(), makeLumpMaterial(), MAX_LUMPS);
  lumps.geometry.setAttribute('heat', new THREE.InstancedBufferAttribute(
    new Float32Array(MAX_LUMPS), 1));
  lumps.frustumCulled = false;
  lumps.count = 0;
  const smoke = buildSmoke();
  // Glowing fire above the crater during an eruption
  const flames = new THREE.InstancedMesh(buildFlameShape(), GLOW_MATERIAL, MAX_FLAMES);
  flames.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLAMES * 3), 3);
  flames.frustumCulled = false;
  flames.count = 0;
  const { surface, wall } = buildRisingLava();
  const streams = buildStreams();
  group.add(lumps, smoke, flames, surface, wall, streams.mesh);
  group.userData = {
    lumps, smoke, flames, surface, wall, streams, lumpList: [], ashList: [], smokeList: [],
    flameList: [], nextEruption: FIRST_ERUPTION, eruptionLeft: 0, eruptions: 0, nextLump: 0,
    nextPuff: 0, shake: 0, lava: 0, warnedOf: -1,
  };
  return group;
}

/** The middle of the crater, a little above its rim: from here the lumps fly off. */
function craterTop() {
  return { x: VOLCANO.x, y: VOLCANO.rim + 8, z: VOLCANO.z };
}

const FIRE_GLOW = new THREE.Color('#ff7a2a');

/** A new puff at x, y, z. rise: meters per second. size: its radius, it grows by grows per second.
    life: seconds. dark: 0 white steam, 1 black ash. strength: how thick it is, up to 1. isAsh: in
    the column above the crater, where the fire lights it. The puffs of the column have places of
    their own, so that the many small ones do not push them out. */
function addPuff(data, { x, y, z, rise, size, grows, life, dark, strength, isAsh = false }) {
  const list = isAsh ? data.ashList : data.smokeList;
  if (list.length >= (isAsh ? MAX_ASH : MAX_SMOKE)) {
    list.shift();
  }
  list.push({ x, y, z, rise, size, grows, life, age: 0, dark, strength, isAsh,
    turn: volcanoRandom() * 6, spin: (volcanoRandom() - 0.5) * 0.12,
    driftX: (volcanoRandom() - 0.5) * 3, driftZ: (volcanoRandom() - 0.5) * 3 });
}

/** A lump that has sunk away is no obstacle any more. */
function forgetLump(lump) {
  if (lump.obstacle !== null) {
    obstacles.moving.splice(obstacles.moving.indexOf(lump.obstacle), 1);
    lump.obstacle = null;
  }
}

/** A lump flies off toward a place on the slopes, so that it lands there after a few seconds. */
function throwLump(data) {
  if (data.lumpList.length >= MAX_LUMPS) {
    forgetLump(data.lumpList.shift());
  }
  const top = craterTop();
  const angle = volcanoRandom() * Math.PI * 2;
  const distance = VOLCANO.craterRadius + 30 + volcanoRandom() * 520;
  const goalX = VOLCANO.x + Math.cos(angle) * distance;
  const goalZ = VOLCANO.z + Math.sin(angle) * distance;
  const flight = 8 + volcanoRandom() * 5;
  const goalY = groundHeight(goalX, goalZ);
  data.lumpList.push({
    x: top.x, y: top.y, z: top.z,
    speedX: (goalX - top.x) / flight, speedZ: (goalZ - top.z) / flight,
    speedY: (goalY - top.y + 0.5 * LUMP_GRAVITY * flight * flight) / flight,
    size: 1 + 2.4 * volcanoRandom() ** 2, turn: volcanoRandom() * 6, spin: volcanoRandom() * 3,
    landed: -1, obstacle: null,
  });
}

/** Lumps fly, land, cool down and sink into the ground. */
function moveLumps(data, seconds) {
  const kept = [];
  for (const lump of data.lumpList) {
    if (lump.landed < 0) {
      lump.speedY -= LUMP_GRAVITY * seconds;
      lump.x += lump.speedX * seconds;
      lump.y += lump.speedY * seconds;
      lump.z += lump.speedZ * seconds;
      lump.turn += lump.spin * seconds;
      // A trail of smoke behind it
      if (volcanoRandom() < seconds * 5) {
        addPuff(data, { x: lump.x, y: lump.y, z: lump.z, rise: 1, size: lump.size * 1.1, grows: 2.2,
          life: 1.6, dark: 0.55, strength: 0.4 });
      }
      const ground = groundHeight(lump.x, lump.z);
      if (lump.y < ground + lump.size * 0.4 && lump.speedY < 0) {
        landLump(data, lump, ground);
      }
    } else {
      lump.landed += seconds;
      if (lump.landed > LUMP_LIFE - 8) {
        lump.y -= seconds * lump.size * 0.2;           // sinks into the ground
        forgetLump(lump);
      }
    }
    if (lump.landed < LUMP_LIFE) {
      kept.push(lump);
    } else {
      forgetLump(lump);
    }
  }
  data.lumpList = kept;
}

/** A lump hits the ground: dust flies up, and near the player the ground shakes. */
function landLump(data, lump, ground) {
  lump.landed = 0;
  lump.y = ground + lump.size * 0.35;
  for (let k = 0; k < 3; k += 1) {
    addPuff(data, { x: lump.x, y: ground + 1, z: lump.z, rise: 2, size: lump.size * 1.6, grows: 1.8,
      life: 3, dark: 0.45, strength: 0.5 });
  }
  lump.obstacle = { x: lump.x, z: lump.z, radius: lump.size * 1.05,
    top: lump.y + lump.size * 0.8 };
  obstacles.moving.push(lump.obstacle);
  const distance = Math.hypot(lump.x - player.x, lump.z - player.z);
  data.shake = Math.max(data.shake, 0.5 * smoothstep(120, 10, distance) * lump.size);
}

/** A glowing flame that shoots up out of the crater. */
function addFlame(data) {
  if (data.flameList.length >= MAX_FLAMES) {
    data.flameList.shift();
  }
  const top = craterTop();
  data.flameList.push({
    x: top.x + (volcanoRandom() - 0.5) * 50, y: VOLCANO.rim - 30,
    z: top.z + (volcanoRandom() - 0.5) * 50, rise: 55 + volcanoRandom() * 40,
    size: 8 + volcanoRandom() * 9, turn: volcanoRandom() * 6, age: 0,
    life: 3 + volcanoRandom() * 1.5,
  });
}

/** Flames rise fast, get smaller and turn from yellow to red. */
function moveFlames(data, seconds) {
  data.flameList = data.flameList.filter((flame) => {
    flame.age += seconds;
    flame.y += flame.rise * seconds;
    flame.rise -= LUMP_GRAVITY * 2 * seconds;
    return flame.age < flame.life;
  });
  const { flames } = data;
  data.flameList.forEach((flame, i) => {
    const part = flame.age / flame.life;
    placeSpot.set(flame.x, flame.y, flame.z);
    placeSize.setScalar(flame.size * (1 - part * 0.7));
    placeTurn.setFromAxisAngle(UP_AXIS, flame.turn + flame.age);
    flames.setMatrixAt(i, placeMatrix.compose(placeSpot, placeTurn, placeSize));
    flames.setColorAt(i, placeColor.setRGB(1, lerp(0.85, 0.25, part), lerp(0.3, 0.05, part)));
  });
  flames.count = data.flameList.length;
  flames.instanceMatrix.needsUpdate = true;
  if (flames.instanceColor !== null) {
    flames.instanceColor.needsUpdate = true;
  }
}

/** Puffs rise, grow, turn slowly and drift with the wind. Returns those that are not old yet. */
function movePuffs(list, seconds) {
  const kept = [];
  for (const puff of list) {
    puff.age += seconds;
    puff.y += puff.rise * seconds;
    puff.rise *= Math.exp(-seconds * 0.12);
    puff.x += (puff.driftX + 3) * seconds;
    puff.z += puff.driftZ * seconds;
    puff.turn += puff.spin * seconds;
    puff.size += puff.grows * seconds;
    if (puff.age < puff.life) {
      kept.push(puff);
    }
  }
  return kept;
}

const lumpTurn = new THREE.Quaternion();
const lumpEuler = new THREE.Euler();

/** The new places of all lumps for the graphics card. */
function showLumps({ lumps, lumpList }) {
  const heat = lumps.geometry.attributes.heat;
  lumpList.forEach((lump, i) => {
    lumpEuler.set(lump.turn, lump.turn * 0.7, 0);
    lumpTurn.setFromEuler(lumpEuler);
    placeSpot.set(lump.x, lump.y, lump.z);
    placeSize.setScalar(lump.size);
    lumps.setMatrixAt(i, placeMatrix.compose(placeSpot, lumpTurn, placeSize));
    const cooling = lump.landed < 0 ? 0 : lump.landed / LUMP_GLOW;
    heat.array[i] = clamp(1 - cooling, 0, 1);
  });
  lumps.count = lumpList.length;
  lumps.instanceMatrix.needsUpdate = true;
  heat.needsUpdate = true;
}

/** The new places, colors and strengths of all puffs. The farthest are drawn first, because one
    looks through them. */
function showSmoke({ smoke, ashList, smokeList }) {
  const { look } = smoke.geometry.attributes;
  const { x, y, z } = camera.position;
  const puffs = [...ashList, ...smokeList];
  for (const puff of puffs) {
    puff.away = Math.hypot(puff.x - x, puff.y - y, puff.z - z);
  }
  puffs.sort((a, b) => b.away - a.away);
  const light = lerp(0.22, 1, weather.userData.daylight);
  placeTurn.identity();
  puffs.forEach((puff, i) => {
    placeSpot.set(puff.x, puff.y, puff.z);
    placeSize.setScalar(puff.size);
    smoke.setMatrixAt(i, placeMatrix.compose(placeSpot, placeTurn, placeSize));
    const grey = lerp(0.95, 0.2, puff.dark) * light;
    placeColor.setRGB(grey, grey * 0.97, grey * 0.95, THREE.SRGBColorSpace);
    if (puff.isAsh) {
      placeColor.lerp(FIRE_GLOW, 0.75 * smoothstep(5, 0, puff.age));   // the fire below lights it
    }
    smoke.setColorAt(i, placeColor);
    // It comes and goes slowly
    const share = smoothstep(0, 0.12, puff.age / puff.life)
      * smoothstep(1, 0.5, puff.age / puff.life);
    look.setXY(i, puff.turn, puff.strength * share);
  });
  smoke.count = puffs.length;
  smoke.instanceMatrix.needsUpdate = true;
  smoke.instanceColor.needsUpdate = true;
  look.needsUpdate = true;
}

/** For every picture: steam or an eruption, flying lumps and the ash cloud. */
function moveVolcano(group, seconds, time) {
  const data = group.userData;
  const top = craterTop();
  if (data.eruptionLeft <= 0 && time > data.nextEruption) {
    data.eruptionLeft = ERUPTION_LENGTH;
    data.eruptions += 1;                // the Flammenwesen inside count it, see flames.js
    const distance = Math.hypot(player.x - VOLCANO.x, player.z - VOLCANO.z);
    data.shake = Math.max(data.shake, 0.8 * smoothstep(1500, 300, distance));
  }
  if (data.eruptionLeft > 0) {
    data.eruptionLeft -= seconds;
    data.nextLump -= seconds;
    if (data.nextLump <= 0) {
      throwLump(data);
      data.nextLump = 0.15 + volcanoRandom() * 0.3;
    }
    // A thick column of dark ash, and fire at its foot
    if (volcanoRandom() < seconds * 6) {
      addPuff(data, { x: top.x + (volcanoRandom() - 0.5) * 40, y: top.y - 15,
        z: top.z + (volcanoRandom() - 0.5) * 40, rise: 32 + volcanoRandom() * 18,
        size: 18 + volcanoRandom() * 16, grows: 5, life: 18 + volcanoRandom() * 6,
        dark: 0.75 + 0.2 * volcanoRandom(), strength: 0.92, isAsh: true });
    }
    if (volcanoRandom() < seconds * 14) {
      addFlame(data);
    }
    if (data.eruptionLeft <= 0) {
      const [shortest, longest] = ERUPTION_PAUSE;
      data.nextEruption = time + shortest + volcanoRandom() * (longest - shortest);
    }
  } else {
    // Between eruptions only a little white steam
    data.nextPuff -= seconds;
    if (data.nextPuff <= 0) {
      addPuff(data, { x: top.x + (volcanoRandom() - 0.5) * 40, y: VOLCANO.floor + 12,
        z: top.z + (volcanoRandom() - 0.5) * 40, rise: 9, size: 9, grows: 2.8, life: 16, dark: 0.1,
        strength: 0.3 });
      data.nextPuff = 1.2 + volcanoRandom();
    }
  }
  warnOfEruption(data, time);
  moveLava(data, seconds);
  moveStreams(data, seconds);
  burnInLava(time);
  moveLumps(data, seconds);
  data.ashList = movePuffs(data.ashList, seconds);
  data.smokeList = movePuffs(data.smokeList, seconds);
  moveFlames(data, seconds);
  showLumps(data);
  showSmoke(data);
  data.shake *= Math.exp(-seconds * 2.5);
}

/** The ground shakes: the camera wobbles a little. */
function shakeCamera(camera, group) {
  const { shake } = group.userData;
  if (shake < 0.01) {
    return;
  }
  camera.position.x += (volcanoRandom() - 0.5) * shake;
  camera.position.y += (volcanoRandom() - 0.5) * shake;
  camera.position.z += (volcanoRandom() - 0.5) * shake;
}
