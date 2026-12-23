/*
 * The volcano breaks out from time to time: a column of ash rises from the crater and glowing
 * lumps of lava fly in high arcs onto the slopes around it. There they glow for a while, cool
 * down, and at last sink into the ground. While they lie there, one cannot walk through them.
 * Between the eruptions a little steam rises from the crater.
 */
'use strict';

const FIRST_ERUPTION = 50;            // seconds after the start
const ERUPTION_PAUSE = [100, 190];    // seconds between eruptions: from, to
const ERUPTION_LENGTH = 18;
const LUMP_GRAVITY = 9.81;
const MAX_LUMPS = 90;
const MAX_PUFFS = 230;
const PUFFS_FINE = 900;               // meters: from farther away the puffs have a simpler shape
const MAX_FLAMES = 50;
const LUMP_GLOW = 14;                 // seconds that a lump glows after it has landed
const LUMP_LIFE = 75;                 // seconds until it has sunk into the ground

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

/** A puff of smoke, about radius 1: a ball of many round humps, like the head of a cauliflower.
    detail: how finely the ball is divided, see BALLS in stones.js. */
function buildPuffShape(detail) {
  const surface = new Surface();
  const humps = [];
  for (let k = 0; k < 13; k += 1) {
    // Spread evenly over the ball, each a little larger or smaller
    const up = 1 - (2 * k + 1) / 13;
    const out = Math.sqrt(1 - up * up);
    humps.push({ x: Math.cos(k * 2.4) * out * 0.6, y: up * 0.6, z: Math.sin(k * 2.4) * out * 0.6,
      radius: 0.38 + 0.2 * hash(k, 0, 23) });
  }
  const { points, corners } = BALLS[detail];
  const numbers = points.map(([x, y, z]) => {
    // How far out the outermost hump reaches in this direction
    let reach = 0.5;
    let best = { x: 0, y: 0, z: 0 };
    for (const hump of humps) {
      const along = x * hump.x + y * hump.y + z * hump.z;
      const aside = hump.x ** 2 + hump.y ** 2 + hump.z ** 2 - along ** 2;
      if (aside < hump.radius ** 2 && along + Math.sqrt(hump.radius ** 2 - aside) > reach) {
        reach = along + Math.sqrt(hump.radius ** 2 - aside);
        best = hump;
      }
    }
    const place = [x * reach, y * reach, z * reach];
    const normal = new THREE.Vector3(place[0] - best.x, place[1] - best.y, place[2] - best.z)
      .normalize();
    // Darker between the humps and below
    const shade = lerp(0.62, 1.06, smoothstep(0.7, 1.05, reach)) * lerp(0.8, 1, (y + 1) / 2);
    return surface.addPoint(place, normal.toArray(), new THREE.Color(shade, shade, shade), SOLID);
  });
  for (let k = 0; k < corners.length; k += 3) {
    surface.addTriangle(numbers[corners[k]], numbers[corners[k + 1]], numbers[corners[k + 2]]);
  }
  return surface.finish();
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

function buildVolcano() {
  const group = new THREE.Group();
  group.name = 'volcano';
  const lumps = new THREE.InstancedMesh(buildLumpShape(), makeLumpMaterial(), MAX_LUMPS);
  lumps.geometry.setAttribute('heat', new THREE.InstancedBufferAttribute(
    new Float32Array(MAX_LUMPS), 1));
  lumps.frustumCulled = false;
  lumps.count = 0;
  const puffShapes = { near: buildPuffShape(3), far: buildPuffShape(1) };
  const puffs = new THREE.InstancedMesh(puffShapes.near, new THREE.MeshLambertMaterial({
    vertexColors: true }), MAX_PUFFS);
  puffs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 3), 3);
  puffs.frustumCulled = false;
  puffs.count = 0;
  // Glowing fire above the crater during an eruption
  const flames = new THREE.InstancedMesh(buildFlameShape(), GLOW_MATERIAL, MAX_FLAMES);
  flames.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLAMES * 3), 3);
  flames.frustumCulled = false;
  flames.count = 0;
  group.add(lumps, puffs, flames);
  group.userData = {
    lumps, puffs, puffShapes, flames, lumpList: [], puffList: [], flameList: [],
    nextEruption: FIRST_ERUPTION, eruptionLeft: 0, eruptions: 0, nextLump: 0, nextPuff: 0,
    shake: 0,
  };
  return group;
}

/** The middle of the crater, a little above its rim: from here the lumps fly off. */
function craterTop() {
  return { x: VOLCANO.x, y: VOLCANO.rim + 8, z: VOLCANO.z };
}

const FIRE_GLOW = new THREE.Color('#ff7a2a');

/** A new puff of ash or steam. dark: 0 white steam, 1 black ash. isAsh: in the column above the
    crater, where the fire lights it. */
function addPuff(data, x, y, z, rise, size, grows, life, dark, isAsh = false) {
  if (data.puffList.length >= MAX_PUFFS) {
    data.puffList.shift();
  }
  data.puffList.push({ x, y, z, rise, size, grows, life, age: 0, dark, isAsh,
    turn: volcanoRandom() * 6,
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
      if (volcanoRandom() < seconds * 8) {
        addPuff(data, lump.x, lump.y, lump.z, 1, lump.size * 1.2, 1.2, 3, 0.8);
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
    addPuff(data, lump.x, ground + 1, lump.z, 3, lump.size * 1.5, 1.5, 4, 0.6);
  }
  lump.obstacle = { x: lump.x, z: lump.z, radius: lump.size * 0.9, top: lump.y + lump.size * 0.6 };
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

/** Puffs rise, grow, drift with the wind and at last shrink away. */
function movePuffs(data, seconds) {
  const kept = [];
  for (const puff of data.puffList) {
    puff.age += seconds;
    puff.y += puff.rise * seconds;
    puff.rise *= Math.exp(-seconds * 0.12);
    puff.x += (puff.driftX + 3) * seconds;
    puff.z += puff.driftZ * seconds;
    puff.size += puff.grows * seconds;
    if (puff.age < puff.life) {
      kept.push(puff);
    }
  }
  data.puffList = kept;
}

const lumpTurn = new THREE.Quaternion();
const lumpEuler = new THREE.Euler();

/** The new places of all lumps and puffs for the graphics card. */
function showVolcano(data) {
  const { lumps, puffs } = data;
  const heat = lumps.geometry.attributes.heat;
  data.lumpList.forEach((lump, i) => {
    lumpEuler.set(lump.turn, lump.turn * 0.7, 0);
    lumpTurn.setFromEuler(lumpEuler);
    placeSpot.set(lump.x, lump.y, lump.z);
    placeSize.setScalar(lump.size);
    lumps.setMatrixAt(i, placeMatrix.compose(placeSpot, lumpTurn, placeSize));
    const cooling = lump.landed < 0 ? 0 : lump.landed / LUMP_GLOW;
    heat.array[i] = clamp(1 - cooling, 0, 1);
  });
  lumps.count = data.lumpList.length;
  lumps.instanceMatrix.needsUpdate = true;
  heat.needsUpdate = true;

  data.puffList.forEach((puff, i) => {
    const shrink = smoothstep(puff.life, puff.life * 0.6, puff.age)
      * smoothstep(0, 0.6, puff.age);
    placeSpot.set(puff.x, puff.y, puff.z);
    placeSize.set(puff.size, puff.size * 0.85, puff.size).multiplyScalar(Math.max(0.01, shrink));
    placeTurn.setFromAxisAngle(UP_AXIS, puff.turn);
    puffs.setMatrixAt(i, placeMatrix.compose(placeSpot, placeTurn, placeSize));
    const grey = lerp(1, 0.36, puff.dark);
    placeColor.setRGB(grey, grey * 0.97, grey * 0.95, THREE.SRGBColorSpace);
    if (puff.isAsh) {
      placeColor.lerp(FIRE_GLOW, 0.75 * smoothstep(5, 0, puff.age));   // the fire below lights it
    }
    puffs.setColorAt(i, placeColor);
  });
  puffs.count = data.puffList.length;
  const isNear = distanceToVolcano(camera.position.x, camera.position.z) < PUFFS_FINE;
  puffs.geometry = isNear ? data.puffShapes.near : data.puffShapes.far;
  puffs.instanceMatrix.needsUpdate = true;
  if (puffs.instanceColor !== null) {
    puffs.instanceColor.needsUpdate = true;
  }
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
    if (volcanoRandom() < seconds * 11) {
      addPuff(data, top.x + (volcanoRandom() - 0.5) * 40, top.y - 15,
        top.z + (volcanoRandom() - 0.5) * 40, 32 + volcanoRandom() * 18,
        14 + volcanoRandom() * 10, 6, 18 + volcanoRandom() * 6, 0.8 + 0.2 * volcanoRandom(), true);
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
      addPuff(data, top.x + (volcanoRandom() - 0.5) * 40, VOLCANO.floor + 20,
        top.z + (volcanoRandom() - 0.5) * 40, 9, 8, 2.5, 16, 0.1);
      data.nextPuff = 1.2 + volcanoRandom();
    }
  }
  moveLumps(data, seconds);
  movePuffs(data, seconds);
  moveFlames(data, seconds);
  showVolcano(data);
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
